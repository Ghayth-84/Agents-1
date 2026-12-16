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
// Returns { copied: [dest], skipped: [{path, why}] }.
async function copyRecordTagFiles({ db, bucket, cid, kind, recId, record, doc, existing, log = console }) {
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
  for (const s of skipped) {
    if (s.why !== "copy already there") log.warn(`tag photo copy: ${s.path} not copied to ${kind}/${recId}: ${s.why}`);
  }
  return { copied, skipped };
}

// Catch-up (daily): make every copy that is still missing for the records of company cid (e.g. the file was not there
// yet when the record was saved, or a trigger failed). Same checks as the trigger (copyRecordTagFiles). The existing
// copies are listed once (paged), so a record whose copies are all there costs no Storage call.
async function catchUpCompanyCopies({ db, bucket, cid, log = console, pageSize = 1000 }) {
  const existing = new Set();
  for (const kind of RECORD_KINDS) {
    let pageToken;
    do {
      const [files, next] = await bucket.getFiles({ prefix: `companies/${cid}/${kind}/`, maxResults: pageSize, pageToken,
        autoPaginate: false });
      for (const f of files) existing.add(f.name);
      pageToken = next && next.pageToken;
    } while (pageToken);
  }
  const copied = [];
  for (const kind of RECORD_KINDS) {
    for await (const rec of db.collection(`companies/${cid}/${kind}`).stream()) { // streamed, not all in memory
      const record = rec.data();
      const docs = [record];
      const ups = await rec.ref.collection("updates").get();
      for (const u of ups.docs) docs.push(u.data());
      for (const d of docs) {
        // Cheap pre-check without Storage calls: does this doc name a file whose copy is missing?
        const missing = refsOf(d, cid).some((r) => !existing.has(recordCopyPath(cid, kind, rec.id, r)));
        if (!missing) continue;
        const res = await copyRecordTagFiles({ db, bucket, cid, kind, recId: rec.id, record, doc: d, existing, log });
        for (const c of res.copied) { existing.add(c); copied.push(c); }
      }
    }
  }
  return { copied };
}

// Every company that has files (paged). One company failing is logged and does not stop the others.
async function catchUpAllCopies({ db, bucket, log = console, pageSize = 1000 }) {
  const { companyIdsInBucket } = require("./orphans");
  let companies = 0;
  const copied = [];
  const failed = [];
  for await (const cid of companyIdsInBucket(bucket, pageSize)) {
    companies += 1;
    try {
      const r = await catchUpCompanyCopies({ db, bucket, cid, log, pageSize });
      copied.push(...r.copied);
    } catch (e) {
      failed.push(cid);
      log.error(`tag photo copy catch-up: company ${cid} failed`, e);
    }
  }
  log.info(`tag photo copy catch-up summary: ${companies} company(ies), ${copied.length} missing copy(ies) made, `
    + `${failed.length} company(ies) failed`);
  return { companies, copied, failed };
}

module.exports = { copyRecordTagFiles, catchUpCompanyCopies, catchUpAllCopies };
