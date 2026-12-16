"use strict";
// SR13 orphan tag photos (ROADMAP lines 251-253): a tag photo that no red tag / hazard report points to is deleted, but
// ONLY when it is older than 90 days ("never delete a file younger than 90 days").
//
// What is checked (Claude, technical, from storage.rules and 60-safety.rules):
//   - Only job tag files: companies/{cid}/jobs/{jobId}/tagfiles/{uid}/{fileId}. Normal job "files", the record copies
//     (companies/{cid}/hazards|hzreports/...) and anything else are never touched.
//   - "Points to" = the file's path appears anywhere in a record of the SAME company: hazards/{id}, hazards/{id}/updates/*,
//     hzreports/{id}, hzreports/{id}/updates/* (attachments, removalAttachments, restored.*.attachments, edits in
//     change{}, ... - every text value is searched, see paths.js).
//   - Age = the file's creation time in Storage (timeCreated). A file with no readable creation time is kept.
//   - If the records of a company cannot be read, NOTHING of that company is deleted (fail safe).
//
// planOrphanDeletes is the pure decision (tested with a fake clock). cleanupOrphanTagFiles does the reads and deletes;
// the scheduled function in index.js only calls it.

const { FieldPath } = require("firebase-admin/firestore");
const { parseTagFileName, findTagFileRefs } = require("./paths");
const { makeDeadline, NEVER, cycleFrom } = require("./sweepState");

// Thrown inside a company's work when the run's time budget is used up (caught by cleanupOrphanTagFiles).
class TimeUp extends Error {}

const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_AGE_DAYS = 90;

// files: [{ name, timeCreated }]; referencedByCompany: Map cid -> Set of paths (a company missing from the map = its
// records could not be read: keep all its files). nowMs: the clock. Returns { del: [names], keep: [{name, why}] }.
function planOrphanDeletes({ files, referencedByCompany, nowMs, minAgeDays = MIN_AGE_DAYS }) {
  if (!Number.isFinite(nowMs)) throw new Error("planOrphanDeletes: nowMs must be a number");
  if (!Number.isFinite(minAgeDays) || minAgeDays < MIN_AGE_DAYS) {
    throw new Error(`planOrphanDeletes: minAgeDays must be at least ${MIN_AGE_DAYS}`);
  }
  const minAgeMs = minAgeDays * DAY_MS;
  const del = [];
  const keep = [];
  for (const f of files) {
    const p = parseTagFileName(f && f.name);
    if (!p) { keep.push({ name: f && f.name, why: "not a job tag file" }); continue; }
    const refs = referencedByCompany.get(p.cid);
    if (!refs) { keep.push({ name: f.name, why: "company records not read" }); continue; }
    if (refs.has(f.name)) { keep.push({ name: f.name, why: "a record points to it" }); continue; }
    const created = Date.parse(f.timeCreated);
    if (!Number.isFinite(created)) { keep.push({ name: f.name, why: "no creation time" }); continue; }
    // Strictly OLDER than 90 days. A creation time in the future (clock problem) gives a negative age: kept.
    if (nowMs - created > minAgeMs) del.push(f.name);
    else keep.push({ name: f.name, why: "younger than " + minAgeDays + " days" });
  }
  return { del, keep };
}

// Every job tag-file path the records of company cid point to (same company only). The records of each kind are
// streamed; ALL their updates are read with ONE collection-group query per company (not one query per record).
// The query range is wider than the company (a document-id range can not stop exactly at "companies/{cid}/"), so every
// update is checked against the exact path companies/{cid}/(hazards|hzreports)/{id}/updates/{id} (company separation).
// deadline (optional): checked while reading; throws TimeUp when the run's time budget is used up.
async function referencedTagFiles(db, cid, deadline = NEVER) {
  const refs = new Set();
  const add = (data) => {
    for (const r of findTagFileRefs(data).values()) if (r.cid === cid) refs.add(r.path);
  };
  for (const kind of ["hazards", "hzreports"]) {
    for await (const rec of db.collection(`companies/${cid}/${kind}`).stream()) {
      if (deadline.timeUp()) throw new TimeUp();
      add(rec.data());
    }
  }
  const exact = new RegExp(`^companies/${escapeRe(cid)}/(hazards|hzreports)/[^/]+/updates/[^/]+$`);
  const q = db.collectionGroup("updates")
    .orderBy(FieldPath.documentId())
    .startAt(`companies/${cid}`)
    .endAt(`companies/${cid}\uf8ff`);
  for await (const u of q.stream()) {
    if (deadline.timeUp()) throw new TimeUp();
    if (exact.test(u.ref.path)) add(u.data());
  }
  return refs;
}
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

// The order key of a company = its folder name, because Cloud Storage lists the folders in byte order of
// "companies/{cid}/", NOT of the bare id: "A-B" comes BEFORE "A" ('-' 0x2D < '/' 0x2F). Every cursor compare of
// company ids must use this key (review round 4).
const companyKey = (cid) => `companies/${cid}/`;

// Company ids that have files, in Storage order (one page of "folders" at a time, never the whole bucket in memory).
// startKey (optional): a companyKey; Cloud Storage starts the list there (startOffset; the Storage emulator ignores
// it, cycleCompanies then skips the earlier ids itself).
async function* companyIdsInBucket(bucket, pageSize, startKey) {
  let pageToken;
  do {
    const opts = { prefix: "companies/", delimiter: "/", maxResults: pageSize, pageToken, autoPaginate: false };
    if (startKey) opts.startOffset = startKey;
    const [, next, resp] = await bucket.getFiles(opts);
    for (const p of (resp && resp.prefixes) || []) {
      const m = /^companies\/([^/]+)\/$/.exec(p);
      if (m) yield m[1];
    }
    pageToken = next && next.pageToken;
  } while (pageToken);
}

// One cycle over the companies that have files (sweepState.cycleFrom), starting at company fromCid (left out when
// skipFrom), in Storage order (companyKey).
function cycleCompanies(bucket, pageSize, fromCid, { skipFrom = false } = {}) {
  const from = typeof fromCid === "string" && fromCid !== "" ? companyKey(fromCid) : null;
  return cycleFrom((start) => companyIdsInBucket(bucket, pageSize, start), from, { skipFrom, key: companyKey });
}

// The company's job tag files that are already older than 90 days by the start clock (paged; only these are kept in
// memory). A file younger at the start is left for the next run (safe side).
async function oldTagFilesOf(bucket, cid, startMs, pageSize, deadline = NEVER) {
  const out = [];
  let pageToken;
  do {
    if (deadline.timeUp()) throw new TimeUp();
    const [files, next] = await bucket.getFiles({ prefix: `companies/${cid}/jobs/`, maxResults: pageSize, pageToken,
      autoPaginate: false });
    for (const f of files) {
      const p = parseTagFileName(f.name);
      if (!p || p.cid !== cid) continue;
      const tc = f.metadata && f.metadata.timeCreated;
      const created = Date.parse(tc);
      if (Number.isFinite(created) && startMs - created > MIN_AGE_DAYS * DAY_MS) out.push({ name: f.name, timeCreated: tc, file: f });
    }
    pageToken = next && next.pageToken;
  } while (pageToken);
  return out;
}

// db = Admin Firestore, bucket = Admin Storage bucket. nowMs: the clock for the 90-day age (tests pass a fake one;
// default: now). The decision is still made by planOrphanDeletes with the clock read AFTER the company's records were
// read. Works one company at a time. dryRun: decide but delete nothing. Returns a summary.
// onlyCompanies (optional): limit the run to these company ids (tests on a shared emulator, or a manual run).
// Time budget + resume (review round 3, W2; lib/sweepState.js): deadline is checked before each company and inside it.
// When the time is up the run stops cleanly and saves { from: cid } in `store` (cid = the company it was working on or
// about to start); the next run starts again at that company (its work is redone from its start: the record read must
// be complete before anything is deleted), goes on to the last company, then wraps around to the first.
// A company that does not finish even with a WHOLE run's budget (it was the first company of the run) would block the
// cycle every day, so it is logged as an error and the next run starts AFTER it ({ from: cid, skip: true }); none of
// its remaining files are deleted (safe side), and it is tried again in the next cycle.
async function cleanupOrphanTagFiles({ db, bucket, nowMs, dryRun = false, log = console, pageSize = 1000, onlyCompanies,
  store = null, deadline = makeDeadline() }) {
  const clock = () => (nowMs == null ? Date.now() : nowMs);
  const cur = store ? ((await store.load()) || {}) : {};
  let checked = 0;
  let companies = 0;
  const planned = [];
  const deleted = [];
  const failed = [];
  let next = null;
  let startedInRun = 0;
  for await (const cid of cycleCompanies(bucket, pageSize, cur.from, { skipFrom: !!cur.skip })) {
    if (onlyCompanies && !onlyCompanies.includes(cid)) continue;
    if (deadline.timeUp()) { next = { from: cid }; break; }
    startedInRun += 1;
    companies += 1;
    try {
      const files = await oldTagFilesOf(bucket, cid, clock(), pageSize, deadline);
      checked += files.length;
      if (!files.length) continue; // nothing old enough: no record reads needed
      let refs;
      try {
        refs = await referencedTagFiles(db, cid, deadline);
      } catch (e) {
        if (e instanceof TimeUp) throw e;
        failed.push(cid);
        log.error(`orphan cleanup: records of company ${cid} could not be read; none of its files are deleted`, e);
        continue;
      }
      // The same pure decision as before (90 days strict, tag files only, referenced kept), clock read now.
      const plan = planOrphanDeletes({ files, referencedByCompany: new Map([[cid, refs]]), nowMs: clock() });
      planned.push(...plan.del);
      if (dryRun) continue;
      const byName = new Map(files.map((f) => [f.name, f.file]));
      for (const name of plan.del) {
        if (deadline.timeUp()) throw new TimeUp(); // the rest of this company's orphans: next run
        try {
          await byName.get(name).delete({ ignoreNotFound: true });
          deleted.push(name);
        } catch (e) {
          log.error("orphan cleanup: delete failed for " + name, e);
        }
      }
    } catch (e) {
      if (!(e instanceof TimeUp)) throw e;
      if (startedInRun === 1) {
        log.error(`orphan cleanup: company ${cid} did not finish within one whole run's time budget; it is skipped `
          + "for this cycle (none of its remaining files deleted)");
        next = { from: cid, skip: true };
      } else {
        next = { from: cid };
      }
      break;
    }
  }
  const summary = { companies, checked, planned: planned.length, deleted: deleted.length, skippedCompanies: failed.length };
  if (store) await store.save(next, summary);
  log.info(`orphan cleanup summary: ${companies} company(ies), ${checked} tag file(s) older than ${MIN_AGE_DAYS} days `
    + `checked, ${planned.length} orphan(s), ${deleted.length} deleted${dryRun ? " (dry run)" : ""}, `
    + `${failed.length} company(ies) skipped (records not readable)`
    + (next ? ` (time budget used up: the next run starts ${next.skip ? "after" : "at"} company ${next.from})` : ""));
  return { companies, checked, planned, deleted, skippedCompanies: failed, next };
}

module.exports = { DAY_MS, MIN_AGE_DAYS, planOrphanDeletes, referencedTagFiles, cleanupOrphanTagFiles, companyIdsInBucket,
  companyKey, cycleCompanies, escapeRe };
