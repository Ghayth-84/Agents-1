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
//     but only when the report is on the SAME job as the red tag (then the same people read both records' photos).
//     The app adds the report's photos to the red tag (06-redtag-page.js:516-517, :683).
//   Files skipped for these reasons are logged and stay where they are (still readable through their job, as today).
//   A file that is not there (yet) is skipped and logged (no retry).

const { findTagFileRefs, recordCopyPath, RECORD_KINDS } = require("./paths");
const { stripDownloadTokens } = require("./tokens");

function refsOf(data, cid) {
  return [...findTagFileRefs(data).values()].filter((r) => r.cid === cid);
}

// Paths that the hazard report fromReportId (and its updates) points to, if it is on the same job as the red tag.
async function reportPaths(db, cid, record) {
  const repId = record && record.fromReportId;
  if (typeof repId !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(repId)) return new Set();
  const repRef = db.doc(`companies/${cid}/hzreports/${repId}`);
  const rep = await repRef.get();
  if (!rep.exists) return new Set();
  const rd = rep.data();
  if (typeof rd.jobId !== "string" || rd.jobId !== record.jobId) return new Set();
  const out = new Set(refsOf(rd, cid).map((r) => r.path));
  const ups = await repRef.collection("updates").get();
  for (const u of ups.docs) for (const r of refsOf(u.data(), cid)) out.add(r.path);
  return out;
}

// kind: "hazards" | "hzreports"; record = the record's first doc (data); doc = the doc just created (the record itself
// or one of its updates). Returns { copied: [dest], skipped: [{path, why}] }.
async function copyRecordTagFiles({ db, bucket, cid, kind, recId, record, doc, log = console }) {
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
    const [destThere] = await dest.exists();
    if (destThere) { skipped.push({ path: ref.path, why: "copy already there" }); continue; }
    const src = bucket.file(ref.path);
    const [srcThere] = await src.exists();
    if (!srcThere) { skipped.push({ path: ref.path, why: "file not found" }); continue; }
    await src.copy(dest);
    // A copy keeps the custom metadata; never keep a download token on the copy (launch gate 7). The upload trigger
    // removes it too; this makes it sure without waiting for it.
    await stripDownloadTokens(dest, log);
    copied.push(dest.name);
  }
  for (const s of skipped) {
    if (s.why !== "copy already there") log.warn(`tag photo copy: ${s.path} not copied to ${kind}/${recId}: ${s.why}`);
  }
  return { copied, skipped };
}

module.exports = { copyRecordTagFiles };
