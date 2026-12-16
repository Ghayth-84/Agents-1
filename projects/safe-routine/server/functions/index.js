"use strict";
// SafeRoutine server steps (Cloud Functions, 2nd gen). Tested only on the local emulators (demo-* project ids).
// Each function is a thin wrapper; the logic is in lib/ and is tested directly (functions/test/).
//   stripTokensOnUpload / stripTokensOnMetadata  launch gate 7 (b): remove download tokens from every file.
//   cleanupOrphanTagFiles                        SR13: daily, delete job tag photos no record points to, older than 90 days.
//   closeProject                                 SR8 close part: callable; closes a project only when no job of it is open.
//   copyTagFiles*                                README known gap S7 / S9: copy tag photos into the record's own folder.

const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const { setGlobalOptions, logger } = require("firebase-functions/v2");
const { onObjectFinalized, onObjectMetadataUpdated } = require("firebase-functions/v2/storage");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");

const { stripDownloadTokens } = require("./lib/tokens");
const { cleanupOrphanTagFiles } = require("./lib/orphans");
const { closeProject } = require("./lib/closeProject");
const { copyRecordTagFiles } = require("./lib/copyTagFiles");

initializeApp();
// Region: not decided yet (Canadian data location is a lawyer / owner question before launch). Emulator only for now.
setGlobalOptions({ maxInstances: 10 });

const db = () => getFirestore();
const bucketOf = (name) => getStorage().bucket(name);

// ---- 1. Download-token strip (launch gate 7) ----
// Runs for EVERY new file and every metadata change in the default bucket (a token can also be added later by a
// metadata update). Our own removal fires one more metadata event, which finds no token and stops (loop guard: lib/tokens.js).
async function strip(event, why) {
  const res = await stripDownloadTokens(bucketOf(event.data.bucket).file(event.data.name), logger);
  if (res === "removed") logger.info(`download token delete sent (${why})`, { name: event.data.name });
}
exports.stripTokensOnUpload = onObjectFinalized((event) => strip(event, "upload"));
exports.stripTokensOnMetadata = onObjectMetadataUpdated((event) => strip(event, "metadata change"));

// ---- 2. Orphan tag-photo cleanup (SR13) ----
// Once a day at 03:17 Toronto time (a quiet hour). Deletes only job tag files older than 90 days that no record names.
exports.cleanupOrphanTagFiles = onSchedule({ schedule: "17 3 * * *", timeZone: "America/Toronto" }, async () => {
  await cleanupOrphanTagFiles({ db: db(), bucket: bucketOf(), log: logger });
});

// ---- 3. Project close (SR8 close part) ----
// Called by the app with { companyId, projectId, op? }. The caller is the signed-in user (request.auth.uid).
exports.closeProject = onCall(async (request) => {
  if (!request.auth || typeof request.auth.uid !== "string") throw new HttpsError("unauthenticated", "Sign in first.");
  const data = request.data || {};
  return closeProject(db(), {
    uid: request.auth.uid,
    companyId: data.companyId,
    projectId: data.projectId,
    op: data.op == null ? null : data.op,
  });
});

// ---- 4. Copy tag photos to the record's own folder ----
// Records and updates are create-only (SR12), so "created" covers every way a record can point to a file.
async function copyFor(kind, cid, recId, docData, isUpdate) {
  let record = docData;
  if (isUpdate) {
    const snap = await db().doc(`companies/${cid}/${kind}/${recId}`).get();
    if (!snap.exists) { logger.warn("tag photo copy: parent record missing", { kind, cid, recId }); return; }
    record = snap.data();
  }
  const res = await copyRecordTagFiles({ db: db(), bucket: bucketOf(), cid, kind, recId, record, doc: docData, log: logger });
  if (res.copied.length) logger.info("tag photos copied", { kind, cid, recId, count: res.copied.length });
}
exports.copyTagFilesHazard = onDocumentCreated("companies/{cid}/hazards/{recId}", (event) =>
  event.data && copyFor("hazards", event.params.cid, event.params.recId, event.data.data(), false));
exports.copyTagFilesHazardUpdate = onDocumentCreated("companies/{cid}/hazards/{recId}/updates/{upId}", (event) =>
  event.data && copyFor("hazards", event.params.cid, event.params.recId, event.data.data(), true));
exports.copyTagFilesReport = onDocumentCreated("companies/{cid}/hzreports/{recId}", (event) =>
  event.data && copyFor("hzreports", event.params.cid, event.params.recId, event.data.data(), false));
exports.copyTagFilesReportUpdate = onDocumentCreated("companies/{cid}/hzreports/{recId}/updates/{upId}", (event) =>
  event.data && copyFor("hzreports", event.params.cid, event.params.recId, event.data.data(), true));
