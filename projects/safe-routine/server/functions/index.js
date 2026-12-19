"use strict";
// SafeRoutine server steps (Cloud Functions, 2nd gen). Tested only on the local emulators (demo-* project ids).
// Each function is a thin wrapper; the logic is in lib/ and is tested directly (functions/test/).
//   stripTokensOnUpload / stripTokensOnMetadata  launch gate 7 (b): remove download tokens from every file.
//   sweepDownloadTokens                          launch gate 7 (b) backstop: daily, strip any token still left.
//   cleanupOrphanTagFiles                        SR13: daily, delete job tag photos no record points to, older than 90 days.
//   closeProject                                 SR8 close part: callable; closes a project only when no job of it is open.
//   copyTagFiles*                                README known gap S7 / S9: copy tag photos into the record's own folder.
//   catchUpTagFileCopies                         daily: make record copies that are still missing.
//   createInvite / redeemInvite / cancelInvite / listInvites   step A3: invite codes (lib/invites.js).
//   signOutMember                                step A3: lost-phone sign-out (lib/signOutMember.js).
//   confirmMemberName                            step A3: the owner confirms a joined person's typed name.
//   setMemberState                               pause / resume / remove a worker (lib/memberState.js, Dec 19 2026).
//   sendKeptSafety / keptSafetyOffice            kept safety work for a job no longer his -> the office (lib/keptSafety.js).
//   cleanupStaleRedeems                          daily: undo invite redeems that stopped half-way (lib/invites.js).
// Every callable with a signed-in caller needs a verified email (request.auth.token.email_verified, owner answer 4).

const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const { getAuth } = require("firebase-admin/auth");
const { setGlobalOptions, logger } = require("firebase-functions/v2");
const { onObjectFinalized, onObjectMetadataUpdated } = require("firebase-functions/v2/storage");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onCall } = require("firebase-functions/v2/https");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");

const { stripDownloadTokens, sweepDownloadTokens } = require("./lib/tokens");
const { cleanupOrphanTagFiles } = require("./lib/orphans");
const { closeProject } = require("./lib/closeProject");
const { copyRecordTagFiles, catchUpAllCopies } = require("./lib/copyTagFiles");
const { firestoreStore, makeDeadline } = require("./lib/sweepState");
const { withEventAgeGuard } = require("./lib/events");
const { createInvite, redeemInvite, cancelInvite, listInvites, cleanupStaleRedeems } = require("./lib/invites");
const { confirmMemberName } = require("./lib/confirmMemberName");
const { signOutMember } = require("./lib/signOutMember");
const { setMemberState } = require("./lib/memberState");
const { sendKeptSafety, keptSafetyOffice } = require("./lib/keptSafety");
const { verifiedCaller, clientIp } = require("./lib/callers");

initializeApp();
// Region: Toronto (northamerica-northeast2), ARCH2-PLAN. Emulator only for now.
setGlobalOptions({ region: "northamerica-northeast2", maxInstances: 10 });
// The daily jobs walk the whole bucket / all records: the 2nd-gen maximum for a scheduled function is 540 s. Each job
// stops by itself after 480 s, saves where it stopped (Firestore ops/sweeps/jobs/{name}, no app access) and the next
// run goes on from there (lib/sweepState.js).
const DAILY = { timeZone: "America/Toronto", timeoutSeconds: 540, memory: "512MiB" };

const db = () => getFirestore();
const bucketOf = (name) => getStorage().bucket(name);
// Event triggers with retry: true drop an event older than 1 hour with one warning (a permanent error is not retried
// for the whole retry window); the daily jobs do that work (lib/events.js).
const guarded = (name, fn) => withEventAgeGuard(name, fn, { log: logger });

// ---- 1. Download-token strip (launch gate 7) ----
// Runs for EVERY new file and every metadata change in the default bucket (a token can also be added later by a
// metadata update). Our own removal fires one more metadata event, which finds no token and stops (loop guard: lib/tokens.js).
async function strip(event, why) {
  const res = await stripDownloadTokens(bucketOf(event.data.bucket).file(event.data.name), logger);
  if (res === "removed") logger.info(`download token delete sent (${why})`, { name: event.data.name });
}
// retry: true - a failed run is tried again (the strip is idempotent: it reads the current metadata first).
exports.stripTokensOnUpload = onObjectFinalized({ retry: true },
  guarded("stripTokensOnUpload", (event) => strip(event, "upload")));
exports.stripTokensOnMetadata = onObjectMetadataUpdated({ retry: true },
  guarded("stripTokensOnMetadata", (event) => strip(event, "metadata change")));
// Backstop (review W3): files uploaded before these functions existed, or whose strip failed for good.
exports.sweepDownloadTokens = onSchedule({ schedule: "57 3 * * *", ...DAILY }, async () => {
  await sweepDownloadTokens({ bucket: bucketOf(), log: logger, store: firestoreStore(db(), "sweepDownloadTokens") });
});

// ---- 2. Orphan tag-photo cleanup (SR13) ----
// Once a day at 03:17 Toronto time (a quiet hour). Deletes only job tag files older than 90 days that no record names.
exports.cleanupOrphanTagFiles = onSchedule({ schedule: "17 3 * * *", ...DAILY }, async () => {
  await cleanupOrphanTagFiles({ db: db(), bucket: bucketOf(), log: logger, store: firestoreStore(db(), "cleanupOrphanTagFiles") });
});

// ---- 3. Project close (SR8 close part) ----
// Called by the app with { companyId, projectId, op? }. The caller is the signed-in user (request.auth.uid).
exports.closeProject = onCall(async (request) => {
  verifiedCaller(request.auth); // signed in AND email verified (step A3)
  const data = request.data || {};
  return closeProject(db(), {
    uid: request.auth.uid,
    token: request.auth.token || {},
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
// retry: true - a failed run is tried again; the copy is "create only" (ifGenerationMatch 0) after an exists check,
// so a retry skips copies that are already there.
const onCreated = (name, path) => (fn) => onDocumentCreated({ document: path, retry: true }, guarded(name, fn));
exports.copyTagFilesHazard = onCreated("copyTagFilesHazard", "companies/{cid}/hazards/{recId}")((event) =>
  event.data && copyFor("hazards", event.params.cid, event.params.recId, event.data.data(), false));
exports.copyTagFilesHazardUpdate = onCreated("copyTagFilesHazardUpdate", "companies/{cid}/hazards/{recId}/updates/{upId}")((event) =>
  event.data && copyFor("hazards", event.params.cid, event.params.recId, event.data.data(), true));
exports.copyTagFilesReport = onCreated("copyTagFilesReport", "companies/{cid}/hzreports/{recId}")((event) =>
  event.data && copyFor("hzreports", event.params.cid, event.params.recId, event.data.data(), false));
exports.copyTagFilesReportUpdate = onCreated("copyTagFilesReportUpdate", "companies/{cid}/hzreports/{recId}/updates/{upId}")((event) =>
  event.data && copyFor("hzreports", event.params.cid, event.params.recId, event.data.data(), true));
// Catch-up (review W6): a file that was not there yet when the record was saved, or a copy whose runs all failed.
exports.catchUpTagFileCopies = onSchedule({ schedule: "37 3 * * *", ...DAILY }, async () => {
  await catchUpAllCopies({ db: db(), bucket: bucketOf(), log: logger, store: firestoreStore(db(), "catchUpTagFileCopies") });
});

// ---- 5. Invite codes and lost-phone sign-out (step A3) ----
// The caller is request.auth (never an id from the data). redeemInvite needs no sign-in (the person has no account yet).
exports.createInvite = onCall((request) => createInvite(db(), getAuth(), { caller: request.auth, data: request.data }));
exports.cancelInvite = onCall((request) => cancelInvite(db(), getAuth(), { caller: request.auth, data: request.data }));
exports.listInvites = onCall((request) => listInvites(db(), { caller: request.auth, data: request.data }));
exports.signOutMember = onCall((request) => signOutMember(db(), getAuth(), { caller: request.auth, data: request.data }));
exports.confirmMemberName = onCall((request) => confirmMemberName(db(), { caller: request.auth, data: request.data }));
exports.setMemberState = onCall((request) => setMemberState(db(), getAuth(), { caller: request.auth, data: request.data }));
// Owner decision (h), Dec 19 2026: a red tag / hazard report kept on a worker's phone for a job that is no longer his goes
// to the office (lib/keptSafety.js). The draft may hold photos (up to 8,000,000 characters in all): 512 MiB memory.
exports.sendKeptSafety = onCall({ memory: "512MiB" }, (request) => sendKeptSafety(db(), { caller: request.auth, data: request.data }));
exports.keptSafetyOffice = onCall({ memory: "512MiB" }, (request) => keptSafetyOffice(db(), { caller: request.auth, data: request.data }));
// redeemInvite: with no sign-in (a new account) or signed in with the invited, verified email (an existing account).
// timeoutSeconds 60: lib/invites.js STALE_MS (2 min) must stay longer than this.
// The IP for the failure counters: lib/callers.js clientIp (right-most X-Forwarded-For hop, else the socket address).
// NOT PROVEN on real Firebase which address that is (README "check on real Firebase").
exports.redeemInvite = onCall({ timeoutSeconds: 60 }, (request) => redeemInvite(db(), getAuth(), {
  data: request.data, caller: request.auth || null, ip: clientIp(request.rawRequest), log: logger }));
// Daily at 03:47 Toronto time: redeems that stopped half-way more than 24 h ago (their new account goes, the invite
// opens again).
exports.cleanupStaleRedeems = onSchedule({ schedule: "47 3 * * *", ...DAILY }, async () => {
  await cleanupStaleRedeems({ db: db(), auth: getAuth(), log: logger, store: firestoreStore(db(), "cleanupStaleRedeems"),
    deadline: makeDeadline() });
});
