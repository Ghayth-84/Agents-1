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

const { parseTagFileName, findTagFileRefs } = require("./paths");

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

// Every job tag-file path the records of company cid point to (same company only).
async function referencedTagFiles(db, cid) {
  const refs = new Set();
  const add = (data) => {
    for (const r of findTagFileRefs(data).values()) if (r.cid === cid) refs.add(r.path);
  };
  for (const kind of ["hazards", "hzreports"]) {
    const recs = await db.collection(`companies/${cid}/${kind}`).get();
    for (const rec of recs.docs) {
      add(rec.data());
      const ups = await rec.ref.collection("updates").get();
      for (const u of ups.docs) add(u.data());
    }
  }
  return refs;
}

// db = Admin Firestore, bucket = Admin Storage bucket. nowMs: the clock (tests pass a fake one; default: now, read after
// the records). dryRun: decide but delete nothing. Returns a summary.
async function cleanupOrphanTagFiles({ db, bucket, nowMs, dryRun = false, log = console }) {
  const [all] = await bucket.getFiles({ prefix: "companies/" });
  const files = [];
  for (const f of all) {
    if (parseTagFileName(f.name)) files.push({ name: f.name, timeCreated: f.metadata && f.metadata.timeCreated, file: f });
  }
  const cids = [...new Set(files.map((f) => parseTagFileName(f.name).cid))];
  const referencedByCompany = new Map();
  const failed = [];
  for (const cid of cids) {
    try {
      referencedByCompany.set(cid, await referencedTagFiles(db, cid));
    } catch (e) {
      failed.push(cid);
      log.error(`orphan cleanup: records of company ${cid} could not be read; none of its files are deleted`, e);
    }
  }
  // The clock is read once, AFTER the records were read: a record written during the reads is the only race left
  // (a record that points to a file older than 90 days, written between the read and the delete).
  const plan = planOrphanDeletes({ files, referencedByCompany, nowMs: nowMs == null ? Date.now() : nowMs });
  const deleted = [];
  if (!dryRun) {
    const byName = new Map(files.map((f) => [f.name, f.file]));
    for (const name of plan.del) {
      try {
        await byName.get(name).delete({ ignoreNotFound: true });
        deleted.push(name);
      } catch (e) {
        log.error("orphan cleanup: delete failed for " + name, e);
      }
    }
  }
  log.info(`orphan cleanup: ${files.length} tag file(s) checked, ${plan.del.length} orphan(s) older than ${MIN_AGE_DAYS} days, `
    + `${deleted.length} deleted${dryRun ? " (dry run)" : ""}, ${failed.length} company(ies) skipped`);
  return { checked: files.length, planned: plan.del, deleted, keep: plan.keep, skippedCompanies: failed };
}

module.exports = { DAY_MS, MIN_AGE_DAYS, planOrphanDeletes, referencedTagFiles, cleanupOrphanTagFiles };
