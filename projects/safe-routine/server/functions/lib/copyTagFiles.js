"use strict";
// Copy tag photos into the record's own folder (ROADMAP "Server step to build (Claude, Dec 2026)", server README known
// gap "S7 / S9 tag photos"). The app uploads tag photos under the uploader's CURRENT job:
//   companies/{cid}/jobs/{jobId}/tagfiles/{uid}/{fileId}
// This step copies each one that a red tag / hazard report (or one of its updates) points to, to:
//   companies/{cid}/{hazards|hzreports}/{recId}/tagfiles/{jobId}/{uid}/{fileId}
// The original stays (the record still points to it; records never change, SR12). The copy path is built from the
// original path, so the app finds the copy without a new field. storage.rules decides who reads the copy.
//
// Which files are copied (Claude, technical: a record writer must not be able to pull files he could not read into a
// folder that he or others can read):
//   - only files of the SAME company;
//   - only files uploaded by the writer of that record / update (the {uid} in the path == byId; storage.rules makes the
//     uploader the signed-in user, 60-safety.rules makes byId the writer);
//   - for a red tag made from a hazard report (fromReportId): also the files that report (or its updates) points to,
//     but only when the report is on the SAME job as the red tag (then the same people read both records' photos), and
//     only the files uploaded by the writer of that report doc / update doc (path {uid} == its byId: the same test as
//     the report's own copy). Otherwise a report naming someone else's photo path would pull it in (review C1).
//     The app adds the report's photos to the red tag (06-redtag-page.js:516-517, :683).
//   Files skipped for these reasons are logged and stay where they are (still readable through their job, as today).
//   A file that is not there yet (upload still running or failed) is skipped; catchUpCompanyCopies (daily) copies it
//   once it is there. The copy asks Cloud Storage for "create only if the copy does not exist" (ifGenerationMatch 0);
//   a 412 answer means "already there". The Storage EMULATOR ignores this precondition on a copy, so the emulator
//   tests cannot prove it; a fake-file test checks the 412 handling (real Cloud Storage not tested).

const { FieldPath } = require("firebase-admin/firestore");
const { findTagFileRefs, recordCopyPath, RECORD_KINDS } = require("./paths");
const { stripDownloadTokens } = require("./tokens");
const { cycleCompanies, escapeRe } = require("./orphans");
const { makeDeadline } = require("./sweepState");

const REPORT_ID_RE = /^[A-Za-z0-9_-]{1,100}$/;

function refsOf(data, cid) {
  return [...findTagFileRefs(data).values()].filter((r) => r.cid === cid);
}

// Paths that the hazard report fromReportId (and its updates) points to, if it is on the same job as the red tag.
async function reportPaths(db, cid, record) {
  const repId = record && record.fromReportId;
  if (typeof repId !== "string" || !REPORT_ID_RE.test(repId)) return new Set();
  const repRef = db.doc(`companies/${cid}/hzreports/${repId}`);
  const rep = await repRef.get();
  if (!rep.exists) return new Set();
  const rd = rep.data();
  if (typeof rd.jobId !== "string" || rd.jobId !== record.jobId) return new Set();
  const out = new Set();
  const addOwn = (d) => {   // only files uploaded by the writer of THAT doc
    for (const r of refsOf(d, cid)) if (typeof d.byId === "string" && d.byId !== "" && r.uid === d.byId) out.add(r.path);
  };
  addOwn(rd);
  const ups = await repRef.collection("updates").get();
  for (const u of ups.docs) addOwn(u.data());
  return out;
}

function isPrecondition(e) {
  return !!e && (e.code === 412 || e.code === "412" || /precondition/i.test(String(e.message)));
}

// kind: "hazards" | "hzreports"; record = the record's first doc (data); doc = the doc just created (the record itself
// or one of its updates). existing (optional): a Set of copy names known to exist (the catch-up lists them once).
// skipLogLevel: the log level of "not copied" lines ("warn" for the triggers; the daily catch-up uses "debug", because
// it meets the same never-copyable paths every day, review round 3 S2).
// Returns { copied: [dest], skipped: [{path, why}] }.
async function copyRecordTagFiles({ db, bucket, cid, kind, recId, record, doc, existing, log = console, skipLogLevel = "warn" }) {
  if (!RECORD_KINDS.includes(kind)) throw new Error("unknown record kind " + kind);
  const copied = [];
  const skipped = [];
  const writer = doc && doc.byId;
  const refs = refsOf(doc, cid);
  if (!refs.length) return { copied, skipped };
  let fromReport = null; // read only when needed
  for (const ref of refs) {
    let ok = typeof writer === "string" && writer !== "" && ref.uid === writer;
    if (!ok && kind === "hazards") {
      if (fromReport == null) fromReport = await reportPaths(db, cid, record);
      ok = fromReport.has(ref.path);
    }
    if (!ok) { skipped.push({ path: ref.path, why: "not uploaded by the writer" }); continue; }
    const dest = bucket.file(recordCopyPath(cid, kind, recId, ref));
    if (existing && existing.has(dest.name)) { skipped.push({ path: ref.path, why: "copy already there" }); continue; }
    // Fast path: the copy is already there (the Storage emulator ignores ifGenerationMatch on a copy, so this check
    // is what stops a re-copy there; on real Cloud Storage the precondition below also closes the race between two runs).
    if (!existing) {
      const [destThere] = await dest.exists();
      if (destThere) { skipped.push({ path: ref.path, why: "copy already there" }); continue; }
    }
    const src = bucket.file(ref.path);
    const [srcThere] = await src.exists();
    if (!srcThere) { skipped.push({ path: ref.path, why: "file not found" }); continue; }
    try {
      // Atomic: only if no copy exists yet (generation 0). A retry or a second run gets 412 = already there.
      await src.copy(dest, { preconditionOpts: { ifGenerationMatch: 0 } });
    } catch (e) {
      if (isPrecondition(e)) { skipped.push({ path: ref.path, why: "copy already there" }); continue; }
      throw e; // a real error: the trigger retries (retry: true)
    }
    // A copy keeps the custom metadata; never keep a download token on the copy (launch gate 7). The upload trigger
    // removes it too; this makes it sure without waiting for it.
    await stripDownloadTokens(dest, log);
    copied.push(dest.name);
  }
  const skipLog = typeof log[skipLogLevel] === "function" ? log[skipLogLevel].bind(log) : () => {};
  for (const s of skipped) {
    if (s.why !== "copy already there") skipLog(`tag photo copy: ${s.path} not copied to ${kind}/${recId}: ${s.why}`);
  }
  return { copied, skipped };
}

// ---- Catch-up (daily) ----
// Makes every copy that is still missing (e.g. the file was not there yet when the record was saved, or every run of a
// trigger failed). Same checks as the trigger (copyRecordTagFiles). Review round 3, W1 / W2 / S2:
//   - The existing copies of the company are listed once (paged), so a doc whose copies are all there costs no
//     Storage call and no extra read.
//   - The updates are read with ONE collection-group query per company plus an exact-path check (as orphans.js), not
//     one query per record. The query range is wider than the company (company "A" also matches "AB"), so every
//     update path must be exactly companies/{cid}/(hazards|hzreports)/{id}/updates/{id}.
//   - A path that can never be copied from this doc is left out WITHOUT any Storage call or read: another person's
//     upload, unless the doc is a red tag (or its update) whose record has a fromReportId (then the report decides,
//     in copyRecordTagFiles). The skip lines of the remaining cases ("file not found", a report file of another
//     person) are logged at debug level, not warn, so the daily logs are not filled with the same lines.
//   - Time budget + resume: the deadline is checked before each doc and before each page of the copy list. When the
//     time is up the position is returned ({ phase, key } = the next doc to look at) and the next run starts there
//     inside the same company. The copy list is made again on each resume; the deadline also bounds its memory (it
//     can not grow past what one run lists). A company that makes NO progress although it had a whole run's budget
//     (the first company of the run) is logged as an error and skipped for this cycle (as orphans.js), so it can not
//     block the others every day (review round 4).
// Order inside a company: phase "hazards" (records by id), "hzreports" (records by id), "updates" (by full path).
const PHASES = ["hazards", "hzreports", "updates"];

// The names of the company's existing copies, or null when the time is up while listing.
async function existingCopiesOf(bucket, cid, pageSize, deadline) {
  const existing = new Set();
  for (const kind of RECORD_KINDS) {
    let pageToken;
    do {
      if (deadline.timeUp()) return null;
      const [files, next] = await bucket.getFiles({ prefix: `companies/${cid}/${kind}/`, maxResults: pageSize, pageToken,
        autoPaginate: false });
      for (const f of files) existing.add(f.name);
      pageToken = next && next.pageToken;
    } while (pageToken);
  }
  return existing;
}

// start: { phase, key } from a previous run (null = from the start of the company). deadline: see sweepState.js.
// Returns { copied: [dest], quietSkips: number of paths left out, docs: docs looked at,
//   next: null (company done) or { phase, key } (where to go on) }.
async function catchUpCompanyCopies({ db, bucket, cid, log = console, pageSize = 1000, deadline = makeDeadline(), start = null }) {
  const copied = [];
  let quietSkips = 0;
  let docs = 0;
  const existing = await existingCopiesOf(bucket, cid, pageSize, deadline);
  if (!existing) {
    return { copied, quietSkips, docs, next: start && PHASES.includes(start.phase) ? start : { phase: PHASES[0], key: null } };
  }
  const own = (d, r) => typeof d.byId === "string" && d.byId !== "" && r.uid === d.byId;
  const debug = typeof log.debug === "function" ? log.debug.bind(log) : () => {};
  const hasReport = (rec) => !!rec && typeof rec.fromReportId === "string" && REPORT_ID_RE.test(rec.fromReportId);

  // d = the doc (record or update); getRecord() = the record's first doc (read only when needed).
  async function handle(kind, recId, d, getRecord) {
    const missing = refsOf(d, cid).filter((r) => !existing.has(recordCopyPath(cid, kind, recId, r)));
    if (!missing.length) return;
    const needRecord = kind === "hazards" && missing.some((r) => !own(d, r));
    const record = needRecord ? await getRecord() : null;
    if (needRecord && !record) debug(`tag photo copy catch-up: record ${kind}/${recId} of company ${cid} not found`);
    const viaReport = kind === "hazards" && hasReport(record);
    const candidates = missing.filter((r) => own(d, r) || viaReport);
    quietSkips += missing.length - candidates.length;
    if (!candidates.length) return;
    const res = await copyRecordTagFiles({ db, bucket, cid, kind, recId, record, doc: d, existing, log, skipLogLevel: "debug" });
    for (const c of res.copied) { existing.add(c); copied.push(c); }
    const cand = new Set(candidates.map((r) => r.path)); // the others are already counted above
    quietSkips += res.skipped.filter((x) => x.why !== "copy already there" && cand.has(x.path)).length;
  }

  let i = start ? Math.max(0, PHASES.indexOf(start.phase)) : 0;
  let key = start && PHASES.includes(start.phase) && typeof start.key === "string" ? start.key : null;
  for (; i < PHASES.length; i += 1, key = null) {
    const phase = PHASES[i];
    if (phase !== "updates") {
      let q = db.collection(`companies/${cid}/${phase}`).orderBy(FieldPath.documentId());
      if (key) q = q.startAt(key);
      for await (const rec of q.stream()) { // streamed, not all in memory
        if (deadline.timeUp()) return { copied, quietSkips, docs, next: { phase, key: rec.id } };
        docs += 1;
        const d = rec.data();
        await handle(phase, rec.id, d, async () => d);
      }
      continue;
    }
    const exact = new RegExp(`^companies/${escapeRe(cid)}/(hazards|hzreports)/([^/]+)/updates/[^/]+$`);
    const q = db.collectionGroup("updates").orderBy(FieldPath.documentId())
      .startAt(key || `companies/${cid}`)
      .endAt(`companies/${cid}\uf8ff`);
    let parent = { path: null, data: null }; // updates come sorted by path: those of one record are together
    for await (const u of q.stream()) {
      const m = exact.exec(u.ref.path);
      if (!m) continue; // another company whose id starts with cid
      if (deadline.timeUp()) return { copied, quietSkips, docs, next: { phase, key: u.ref.path } };
      docs += 1;
      const [, kind, recId] = m;
      const recPath = `companies/${cid}/${kind}/${recId}`;
      await handle(kind, recId, u.data(), async () => {
        if (parent.path !== recPath) {
          const snap = await db.doc(recPath).get();
          parent = { path: recPath, data: snap.exists ? snap.data() : null };
        }
        return parent.data;
      });
    }
  }
  return { copied, quietSkips, docs, next: null };
}

// Every company that has files, one cycle (lib/sweepState.js): starts where the last run stopped ({ cid, inner } in
// `store`; { cid, skip: true } = start AFTER cid), goes to the last company in Storage order (orphans.cycleCompanies),
// then wraps around to the first. One company failing is logged and does not
// stop the others. onlyCompanies (optional): limit the run to these company ids (tests on a shared emulator).
async function catchUpAllCopies({ db, bucket, log = console, pageSize = 1000, store = null, deadline = makeDeadline(), onlyCompanies }) {
  const cur = store ? ((await store.load()) || {}) : {};
  let companies = 0;
  let quietSkips = 0;
  const copied = [];
  const failed = [];
  let next = null;
  for await (const cid of cycleCompanies(bucket, pageSize, cur.cid, { skipFrom: !!cur.skip })) {
    if (onlyCompanies && !onlyCompanies.includes(cid)) continue;
    if (deadline.timeUp()) { next = { cid, inner: null }; break; }
    companies += 1;
    try {
      const r = await catchUpCompanyCopies({ db, bucket, cid, log, pageSize, deadline,
        start: cur.cid === cid && !cur.skip ? (cur.inner || null) : null });
      copied.push(...r.copied);
      quietSkips += r.quietSkips;
      if (r.next) {
        if (companies === 1 && r.docs === 0) {
          log.error(`tag photo copy catch-up: company ${cid} made no progress within one whole run's time budget; `
            + "it is skipped for this cycle");
          next = { cid, skip: true };
        } else {
          next = { cid, inner: r.next };
        }
        break;
      }
    } catch (e) {
      failed.push(cid);
      log.error(`tag photo copy catch-up: company ${cid} failed`, e);
    }
  }
  if (store) await store.save(next, { companies, copied: copied.length, failed: failed.length, quietSkips });
  log.info(`tag photo copy catch-up summary: ${companies} company(ies), ${copied.length} missing copy(ies) made, `
    + `${failed.length} company(ies) failed, ${quietSkips} path(s) that cannot be copied left out (debug log)`
    + (next ? ` (time budget used up: the next run starts ${next.skip ? "after" : "at"} company ${next.cid})` : ""));
  return { companies, copied, failed, quietSkips, next };
}

module.exports = { copyRecordTagFiles, catchUpCompanyCopies, catchUpAllCopies };
