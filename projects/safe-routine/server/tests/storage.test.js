// Step S9 tests: Cloud Storage rules (storage.rules). SR13 (photos and files kept per company and job; upload limits
// from the app's fileProblem), SR25 (tag photos follow the customer-address window), SR1 (company separation).
// Every rule has at least one "allowed" and one "refused" case.
// Run with: npm test (local Firestore + Storage emulators, no Firebase account). Own emulator project id.
// The Storage rules read Firestore (firestore.get / exists), so the member, job and team docs are seeded in Firestore.
"use strict";
const { test, describe, before, after, beforeEach } = require("node:test");
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const { initializeTestEnvironment, assertSucceeds } = require("@firebase/rules-unit-testing");
const { doc, setDoc } = require("firebase/firestore");
const { ref, uploadBytes, getMetadata, getBytes, deleteObject, listAll, updateMetadata } = require("firebase/storage");

const PROJECT = "demo-saferoutine-storage";
// firebase emulators:exec sets these from firebase.json.
const FS = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
const ST = (process.env.FIREBASE_STORAGE_EMULATOR_HOST || "127.0.0.1:9199").split(":");
let env;

const H = 3600000;
const MB = 1024 * 1024;
const iso = (ms) => new Date(Date.now() + ms).toISOString();
const A = "companies/A";

const job = (extra) => Object.assign({
  refNumber: "JOB-1001", status: "assigned", customerId: "c1", scheduledAt: iso(10 * H), tz: "America/Toronto",
  technicianId: "techA", teamId: "t1",
}, extra || {});

const SEED = {
  "companies/A": { name: "Company A", ownerUid: "ownerA" },
  "companies/B": { name: "Company B", ownerUid: "ownerB" },
  "companies/A/config/main": { companyName: "Company A", companyRules: { unassigned: "team" } },
  "companies/A/members/ownerA": { name: "Olga", role: "owner", active: true },
  "companies/A/members/dispA": { name: "Dina", role: "dispatcher", active: true },
  "companies/A/members/supA": { name: "Sami", role: "supervisor", active: true },
  "companies/A/members/dispOther": { name: "Dora", role: "dispatcher", active: true },
  "companies/A/members/techA": { name: "Tariq", role: "technician", active: true },
  "companies/A/members/tech2A": { name: "Tom", role: "technician", active: true },
  "companies/A/members/supTechA": { name: "Gus", role: "technician", active: true },
  "companies/A/members/acctA": { name: "Ann", role: "accountant", active: true },
  "companies/A/members/soloA": { name: "Sol", role: "solo", active: true },
  "companies/A/members/offTechA": { name: "Off", role: "technician", active: false },
  // Owner working in his extra role "technician" (SR15): no owner powers now.
  "companies/A/members/ownerTechA": { name: "Otto", role: "owner", roles: ["technician"], activeRole: "technician", active: true },
  // A stored activeRole he does not hold: no role at all.
  "companies/A/members/badRoleA": { name: "Bad", role: "technician", activeRole: "owner", active: true },
  "companies/A/teams/t1": { name: "North", managerIds: ["dispA", "supA"], memberIds: ["techA", "tech2A", "supTechA"], active: true },
  "companies/A/teams/t2": { name: "South", managerIds: ["dispOther"], memberIds: ["techB"], active: true },
  "companies/A/members/techB": { name: "Ben", role: "technician", active: true },
  // techA's job, visit in 10 h (window open).
  "companies/A/jobs/jA": job(),
  // techA's job, visit in 60 h (window closed).
  "companies/A/jobs/jFar": job({ refNumber: "JOB-1002", scheduledAt: iso(60 * H) }),
  // techA's job, in review (window closed).
  "companies/A/jobs/jRev": job({ refNumber: "JOB-1003", status: "completion_review" }),
  // techA's job, working (window open whatever the visit time).
  "companies/A/jobs/jWork": job({ refNumber: "JOB-1004", status: "working", scheduledAt: iso(-30 * 24 * H) }),
  // Closed job.
  "companies/A/jobs/jClosed": job({ refNumber: "JOB-1005", status: "completed" }),
  // Another team's job.
  "companies/A/jobs/jOther": job({ refNumber: "JOB-1006", technicianId: "techB", teamId: "t2" }),
  // Named supervisor supTechA (technician role), visit in 60 h.
  "companies/A/jobs/jSup": job({ refNumber: "JOB-1007", technicianId: "tech2A", supervisorId: "supTechA", scheduledAt: iso(60 * H) }),
  // Named supervisor supTechA, visit in 10 h.
  "companies/A/jobs/jSupNear": job({ refNumber: "JOB-1008", technicianId: "tech2A", supervisorId: "supTechA" }),
  // Unassigned, team t1.
  "companies/A/jobs/jUn": job({ refNumber: "JOB-1009", technicianId: null }),
  // Solo's own job, long ago, still open.
  "companies/A/jobs/jSolo": job({ refNumber: "JOB-1010", technicianId: "soloA", teamId: null, scheduledAt: iso(-30 * 24 * H) }),
  // Office cancel waiting for techA's answer; unassigned now, techA had it last (R39g).
  "companies/A/jobs/jOcxLast": job({ refNumber: "JOB-1011", technicianId: null, lastTechId: "techA",
    canceled: { office: true, op: "op5", at: iso(-5 * 60000), techId: "techA", state: "awaiting_tech" } }),
  "companies/B/members/ownerB": { name: "Bob", role: "owner", active: true },
  "companies/B/jobs/j9": job({ technicianId: "techA" }),
};

const FILE = (jobId, uid, id, kind) => `${A}/jobs/${jobId}/${kind || "files"}/${uid}/${id || "f_00000001"}`;
const TAG = (jobId, uid, id) => FILE(jobId, uid, id, "tagfiles");
const bytes = (n) => new Uint8Array(n || 16);
const JPG = { contentType: "image/jpeg" };

before(async () => {
  // The Storage emulator's firestore.get() reads the Firestore data of the EMULATOR's project, not of this test's
  // project id. So this file only works when the emulators run with --project demo-saferoutine-storage (npm test).
  if (process.env.GCLOUD_PROJECT && process.env.GCLOUD_PROJECT !== PROJECT) {
    throw new Error(`storage.test.js needs the emulators started with --project ${PROJECT} (now: ${process.env.GCLOUD_PROJECT})`);
  }
  if (!process.env.FIREBASE_STORAGE_EMULATOR_HOST) throw new Error("storage.test.js needs the Storage emulator (--only firestore,storage)");
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: {
      rules: fs.readFileSync(path.join(__dirname, "..", "firestore.rules"), "utf8"),
      host: FS[0],
      port: Number(FS[1]),
    },
    storage: {
      rules: fs.readFileSync(path.join(__dirname, "..", "storage.rules"), "utf8"),
      host: ST[0],
      port: Number(ST[1]),
    },
  });
});
after(async () => { if (env) await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await clearAllFiles();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [p, data] of Object.entries(SEED)) await setDoc(doc(db, p), data);
  });
});

// env.clearStorage() deletes only files at the top level (it does not go into folders), so every folder is emptied here.
async function clearAllFiles() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const walk = async (r) => {
      const { items, prefixes } = await listAll(r);
      await Promise.all(items.map((it) => deleteObject(it)));
      for (const p of prefixes) await walk(p);
    };
    await walk(ref(ctx.storage()));
  });
}
const st = (uid) => (uid ? env.authenticatedContext(uid, { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }) : env.unauthenticatedContext()).storage();
const R = (uid, p) => ref(st(uid), p);
const put = (uid, p, n, meta) => uploadBytes(R(uid, p), bytes(n), meta || JPG);
// A file already stored (written with the rules off), e.g. by its uploader.
const seedFile = (p, meta) => env.withSecurityRulesDisabled((ctx) => uploadBytes(ref(ctx.storage(), p), bytes(16), meta || JPG));
const seedDoc = (p, data) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), p), data));
const read = (uid, p) => getMetadata(R(uid, p));

// Every "refused" test must be refused by a RULE (not by an error of the test or a rules-cost limit).
async function deny(p) {
  try { await p; } catch (e) {
    const m = String((e && e.message) || e);
    if (/maximum of 1000/.test(m)) throw new Error("refused by the 1000-expression limit, not by a rule: " + m.slice(0, 300));
    if (/Service call error/.test(m)) throw new Error("refused by the document-read limit (10 per write, 20 per batch), not by a rule: " + m.slice(0, 300));
    if ((e && e.code) === "storage/unauthorized" || /permission|unauthorized/i.test(m)) return;
    throw e;
  }
  throw new Error("Expected request to fail, but it succeeded.");
}

describe("SR13 upload: who may upload a job file", () => {
  test("allowed: the job's technician, owner, Team Leader / dispatcher in scope, named supervisor, Solo", async () => {
    await assertSucceeds(put("techA", FILE("jA", "techA")));
    await assertSucceeds(put("ownerA", FILE("jOther", "ownerA")));
    await assertSucceeds(put("supA", FILE("jA", "supA")));
    await assertSucceeds(put("dispA", FILE("jUn", "dispA")));
    await assertSucceeds(put("supTechA", FILE("jSup", "supTechA")));
    await assertSucceeds(put("soloA", FILE("jSolo", "soloA")));
    // The last technician while an office cancel waits for his answer (he may read the job).
    await assertSucceeds(put("techA", FILE("jOcxLast", "techA")));
  });
  test("allowed: a tag photo (red tag / hazard report) by the job's technician, also outside the visit window", async () => {
    await assertSucceeds(put("techA", TAG("jFar", "techA")));
  });
  test("allowed: a dispatcher in scope uploads (note attachments, can.note); refused: a dispatcher out of scope", async () => {
    await assertSucceeds(put("dispA", FILE("jA", "dispA")));
    await assertSucceeds(put("dispA", TAG("jA", "dispA")));
    await deny(put("dispOther", FILE("jA", "dispOther", "f_00000002")));
    await deny(put("dispOther", TAG("jA", "dispOther", "f_00000003")));
    await assertSucceeds(put("dispOther", FILE("jOther", "dispOther")));
  });
  test("refused: the accountant (the app never lets him upload)", async () => {
    await deny(put("acctA", FILE("jA", "acctA")));
    await deny(put("acctA", TAG("jA", "acctA")));
  });
  test("refused: a technician on another technician's job; a dispatcher out of scope", async () => {
    await deny(put("tech2A", FILE("jA", "tech2A")));
    await deny(put("dispOther", FILE("jA", "dispOther")));
    await deny(put("techB", TAG("jA", "techB")));
  });
  test("refused: the owner working as technician (SR15) on a job not his; a bad stored activeRole", async () => {
    await deny(put("ownerTechA", FILE("jA", "ownerTechA")));
    await deny(put("badRoleA", FILE("jA", "badRoleA")));
  });
  test("refused: signed out; a turned-off member; a member of another company (SR1)", async () => {
    await deny(put(null, FILE("jA", "techA")));
    await deny(put("offTechA", FILE("jA", "offTechA")));
    await deny(put("ownerB", FILE("jA", "ownerB")));
    await deny(put("techA", `companies/B/jobs/j9/files/techA/f_00000001`));
  });
  test("refused: in another person's folder; a job that does not exist", async () => {
    await deny(put("techA", FILE("jA", "tech2A")));
    await deny(put("ownerA", FILE("jNone", "ownerA")));
  });
  test("custom metadata on upload: none allowed; any custom key refused", async () => {
    await assertSucceeds(put("techA", FILE("jA", "techA", "f_meta_ok1"), 64, { contentType: "image/jpeg" }));
    await assertSucceeds(put("techA", TAG("jA", "techA", "f_meta_ok2"), 64, { contentType: "image/jpeg", customMetadata: {} }));
    await deny(put("techA", FILE("jA", "techA", "f_meta_oth"), 64, { contentType: "image/jpeg", customMetadata: { note: "x" } }));
    await deny(put("techA", TAG("jA", "techA", "f_meta_ot2"), 64, { contentType: "image/jpeg", customMetadata: { firebaseStorageDownloadTokens: "abc", note: "x" } }));
    await deny(put("ownerA", FILE("jA", "ownerA", "f_meta_own"), 64, { contentType: "application/pdf", customMetadata: { a: "" } }));
  });
  // KNOWN LIMIT (cannot be fixed in rules): Storage takes the key firebaseStorageDownloadTokens OUT of the custom
  // metadata before the rules run (request.resource.metadata is then {}), so st_noCustomMeta cannot see it. The upload
  // is allowed and the chosen token opens the file with no sign-in. Only the planned server token-strip step closes
  // this (see storage.rules header). This test records today's behaviour: if it starts failing, Storage changed and
  // this note and the header must be updated.
  test("KNOWN LIMIT: an uploader-chosen download token (firebaseStorageDownloadTokens alone) is not visible to the rules", async () => {
    await assertSucceeds(put("techA", FILE("jA", "techA", "f_meta_tok"), 64,
      { contentType: "image/jpeg", customMetadata: { firebaseStorageDownloadTokens: "abc" } }));
    const [h, p] = ST;
    const url = `http://${h}:${p}/v0/b/${PROJECT}/o/${encodeURIComponent(FILE("jA", "techA", "f_meta_tok"))}?alt=media`;
    assert.strictEqual((await fetch(url + "&token=abc")).status, 200);
    assert.strictEqual((await fetch(url)).status, 403);
  });
  test("file id length: 64 characters allowed, 65 refused", async () => {
    await assertSucceeds(put("techA", FILE("jA", "techA", "a".repeat(64))));
    await deny(put("techA", FILE("jA", "techA", "b".repeat(65))));
  });
  test("refused: a nested path; company B's job id inside company A's path; company A's owner in company B's path", async () => {
    await deny(put("techA", `${FILE("jA", "techA")}/f_00000002`));
    await deny(put("ownerA", `${A}/jobs/jA/files/ownerA/sub/f_00000001`));
    await deny(put("techA", FILE("j9", "techA")));
    await deny(put("ownerA", FILE("j9", "ownerA")));
    await deny(put("ownerA", `companies/B/jobs/j9/files/ownerA/f_00000001`));
    await deny(put("ownerA", `companies/B/jobs/j9/tagfiles/ownerA/f_00000001`));
  });
  test("refused: a bad file id; another folder kind; a path outside the job layout", async () => {
    await deny(put("techA", FILE("jA", "techA", "short")));
    await deny(put("techA", FILE("jA", "techA", "photo.of.tag.jpg")));
    await deny(put("techA", FILE("jA", "techA", "f_00000001", "other")));
    await deny(put("ownerA", `companies/A/files/ownerA/f_00000001`));
    await deny(put("ownerA", `f_00000001`));
  });
});

describe("S-auth in Storage: verified e-mail and signOutAt (copy of signedIn / authFresh)", () => {
  const now = () => Math.floor(Date.now() / 1000);
  const stAs = (uid, claims) => env.authenticatedContext(uid, claims).storage();
  const putAs = (uid, claims, p) => uploadBytes(ref(stAs(uid, claims), p), bytes(16), JPG);
  const readAs = (uid, claims, p) => getMetadata(ref(stAs(uid, claims), p));
  test("refused: an unverified account (claim false or missing) uploads or reads; the same account verified: allowed", async () => {
    await seedFile(FILE("jA", "techA"));
    await deny(putAs("techA", { email_verified: false, auth_time: now() }, FILE("jA", "techA", "f_unver001")));
    await deny(putAs("techA", { auth_time: now() }, FILE("jA", "techA", "f_unver002")));
    await deny(readAs("ownerA", { email_verified: false, auth_time: now() }, FILE("jA", "techA")));
    await deny(readAs("techA", { auth_time: now() }, FILE("jA", "techA")));
    await assertSucceeds(putAs("techA", { email_verified: true, auth_time: now() }, FILE("jA", "techA", "f_unver003")));
    await assertSucceeds(readAs("ownerA", { email_verified: true, auth_time: now() }, FILE("jA", "techA")));
  });
  test("signOutAt: a token signed in before it is refused (upload, read by technician and owner); after it allowed; null allowed; a bad value refused", async () => {
    await seedFile(FILE("jA", "techA"));
    const t = now();
    await seedDoc("companies/A/members/techA", { name: "Tariq", role: "technician", active: true, signOutAt: String(t - 60) });
    await seedDoc("companies/A/members/ownerA", { name: "Olga", role: "owner", active: true, signOutAt: String(t - 60) });
    const old = { email_verified: true, auth_time: t - 3600 }, fresh = { email_verified: true, auth_time: t };
    await deny(putAs("techA", old, FILE("jA", "techA", "f_sout0001")));
    await deny(readAs("techA", old, FILE("jA", "techA")));
    await deny(readAs("ownerA", old, FILE("jA", "techA")));
    await deny(readAs("ownerA", { email_verified: true }, FILE("jA", "techA")));
    await assertSucceeds(putAs("techA", fresh, FILE("jA", "techA", "f_sout0002")));
    await assertSucceeds(readAs("ownerA", fresh, FILE("jA", "techA")));
    await seedDoc("companies/A/members/techA", { name: "Tariq", role: "technician", active: true, signOutAt: null });
    await assertSucceeds(putAs("techA", old, FILE("jA", "techA", "f_sout0003")));
    for (const bad of [12345, "x", "2026-12-01T00:00:00Z"]) {
      await seedDoc("companies/A/members/techA", { name: "Tariq", role: "technician", active: true, signOutAt: bad });
      await deny(putAs("techA", fresh, FILE("jA", "techA", "f_sout0004")));
    }
  });
});

describe("SR13 upload limits (fileProblem, 03-offline-drafts.js:390-396)", () => {
  test("allowed: photo up to 10 MiB, PDF, audio, video; type in capitals", async () => {
    await assertSucceeds(put("techA", FILE("jA", "techA", "f_photo_10"), 10 * MB, { contentType: "image/png" }));
    await assertSucceeds(put("techA", FILE("jA", "techA", "f_pdf_0001"), 64, { contentType: "application/pdf" }));
    await assertSucceeds(put("techA", FILE("jA", "techA", "f_audio_01"), 64, { contentType: "audio/webm" }));
    await assertSucceeds(put("techA", FILE("jA", "techA", "f_video_21"), 21 * MB, { contentType: "video/mp4" }));
    await assertSucceeds(put("techA", FILE("jA", "techA", "f_caps_001"), 64, { contentType: "IMAGE/JPEG" }));
  });
  test("refused: photo over 10 MiB; PDF over 10 MiB; audio over 20 MiB", async () => {
    await deny(put("techA", FILE("jA", "techA", "f_photo_11"), 10 * MB + 1, JPG));
    await deny(put("techA", FILE("jA", "techA", "f_pdf_0011"), 10 * MB + 1, { contentType: "application/pdf" }));
    await deny(put("techA", FILE("jA", "techA", "f_audio_21"), 20 * MB + 1, { contentType: "audio/mpeg" }));
  });
  test("refused: video over 50 MiB", async () => {
    await deny(put("techA", FILE("jA", "techA", "f_video_51"), 50 * MB + 1, { contentType: "video/mp4" }));
  });
  test("refused: other types (HTML, text, zip, other application/*)", async () => {
    await deny(put("techA", FILE("jA", "techA", "f_html_001"), 64, { contentType: "text/html" }));
    await deny(put("techA", FILE("jA", "techA", "f_text_001"), 64, { contentType: "text/plain" }));
    await deny(put("techA", FILE("jA", "techA", "f_zip_0001"), 64, { contentType: "application/zip" }));
    await deny(put("techA", FILE("jA", "techA", "f_pdfx_001"), 64, { contentType: "application/pdfx" }));
    await deny(put("techA", FILE("jA", "techA", "f_imag_001"), 64, { contentType: "image/" }));
  });
  test("allowed: each image type on the allow-list (jpeg, png, webp, gif, heic, heif, bmp), also as a tag photo", async () => {
    const types = ["jpeg", "png", "webp", "gif", "heic", "heif", "bmp"];
    for (const [i, t] of types.entries()) {
      await assertSucceeds(put("techA", FILE("jA", "techA", `f_img_ok_${i}`), 64, { contentType: `image/${t}` }));
    }
    await assertSucceeds(put("techA", TAG("jA", "techA", "f_tag_heic"), 64, { contentType: "image/heic" }));
  });
  test("allowed: usual video and audio types (camera, phone recorder, MediaRecorder after the app drops ';codecs')", async () => {
    const types = ["video/mp4", "video/quicktime", "video/webm", "video/3gpp", "video/x-matroska",
      "audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg", "audio/x-m4a", "audio/aac", "audio/wav"];
    for (const [i, t] of types.entries()) {
      await assertSucceeds(put("techA", FILE("jA", "techA", `f_av_ok_${i}`), 64, { contentType: t }));
    }
  });
  test("refused: image types not on the allow-list (tiff, avif, x-icon)", async () => {
    await deny(put("techA", FILE("jA", "techA", "f_img_no_1"), 64, { contentType: "image/tiff" }));
    await deny(put("techA", FILE("jA", "techA", "f_img_no_2"), 64, { contentType: "image/avif" }));
    await deny(put("techA", FILE("jA", "techA", "f_img_no_3"), 64, { contentType: "image/x-icon" }));
  });
  test("refused: SVG and type tricks (parameters, trailing space, a second type after a comma)", async () => {
    await deny(put("techA", FILE("jA", "techA", "f_svg_trk1"), 64, { contentType: "image/svg+xml; charset=utf-8" }));
    await deny(put("techA", FILE("jA", "techA", "f_svg_trk2"), 64, { contentType: "image/svg+xml " }));
    await deny(put("techA", FILE("jA", "techA", "f_svg_trk3"), 64, { contentType: "image/x, text/html" }));
    await deny(put("techA", FILE("jA", "techA", "f_jpg_trk1"), 64, { contentType: "image/jpeg; x=1" }));
    await deny(put("techA", FILE("jA", "techA", "f_vid_trk1"), 64, { contentType: "video/mp4; codecs=avc1" }));
    await deny(put("techA", FILE("jA", "techA", "f_vid_trk2"), 64, { contentType: "video/mp4, text/html" }));
    await deny(put("techA", FILE("jA", "techA", "f_vid_trk3"), 64, { contentType: "video/mp4 " }));
    await deny(put("techA", FILE("jA", "techA", "f_aud_trk1"), 64, { contentType: "audio/webm;codecs=opus" }));
    await deny(put("techA", FILE("jA", "techA", "f_aud_trk2"), 64, { contentType: "audio/x, text/html" }));
    await deny(put("techA", FILE("jA", "techA", "f_vid_trk4"), 64, { contentType: "video/" }));
  });
  test("refused: PDF with a parameter; no content type given (the SDK then sends application/octet-stream); empty type", async () => {
    await deny(put("techA", FILE("jA", "techA", "f_pdf_trk1"), 64, { contentType: "application/pdf; x=1" }));
    await deny(uploadBytes(R("techA", FILE("jA", "techA", "f_no_type1")), bytes(64)));
    await deny(uploadBytes(R("techA", FILE("jA", "techA", "f_no_type2")), bytes(64), {}));
    await deny(put("techA", FILE("jA", "techA", "f_no_type3"), 64, { contentType: "" }));
  });
  test("size limits at the edge: audio 20 MiB, video 50 MiB, PDF 10 MiB allowed; one byte more refused", async () => {
    await assertSucceeds(put("techA", FILE("jA", "techA", "f_aud_edge"), 20 * MB, { contentType: "audio/webm" }));
    await deny(put("techA", FILE("jA", "techA", "f_aud_over"), 20 * MB + 1, { contentType: "audio/webm" }));
    await assertSucceeds(put("techA", FILE("jA", "techA", "f_vid_edge"), 50 * MB, { contentType: "video/mp4" }));
    await deny(put("techA", FILE("jA", "techA", "f_vid_over"), 50 * MB + 1, { contentType: "video/mp4" }));
    await assertSucceeds(put("techA", FILE("jA", "techA", "f_pdf_edge"), 10 * MB, { contentType: "application/pdf" }));
    await deny(put("techA", FILE("jA", "techA", "f_pdf_over"), 10 * MB + 1, { contentType: "application/pdf" }));
    await assertSucceeds(put("techA", FILE("jA", "techA", "f_img_edge"), 10 * MB, { contentType: "image/webp" }));
    await deny(put("techA", FILE("jA", "techA", "f_img_over"), 10 * MB + 1, { contentType: "image/webp" }));
  });
  test("refused: SVG images (can carry scripts; decision S9), also in capitals and as a tag photo", async () => {
    await deny(put("techA", FILE("jA", "techA", "f_svg_0001"), 64, { contentType: "image/svg+xml" }));
    await deny(put("techA", FILE("jA", "techA", "f_svg_0002"), 64, { contentType: "IMAGE/SVG+XML" }));
    await deny(put("techA", TAG("jA", "techA", "f_svg_0003"), 64, { contentType: "image/svg+xml" }));
  });
});

describe("SR13 no overwrite, no metadata change, no delete, no list", () => {
  test("refused: the uploader overwrites his own file; changes its metadata; deletes it", async () => {
    await assertSucceeds(put("techA", FILE("jA", "techA")));
    await deny(put("techA", FILE("jA", "techA")));
    await deny(updateMetadata(R("techA", FILE("jA", "techA")), { contentType: "image/png" }));
    await deny(deleteObject(R("techA", FILE("jA", "techA"))));
  });
  test("refused: the owner uploads into a technician's folder (wrong uid); the owner overwrites his own file (no overwrite)", async () => {
    await seedFile(FILE("jA", "techA"));
    await deny(put("ownerA", FILE("jA", "techA")));
    await seedFile(FILE("jA", "ownerA"));
    await deny(put("ownerA", FILE("jA", "ownerA")));
  });
  test("refused: a customMetadata change; the owner deletes a technician's file", async () => {
    await seedFile(FILE("jA", "techA"));
    await deny(updateMetadata(R("ownerA", FILE("jA", "techA")), { customMetadata: { note: "x" } }));
    await deny(updateMetadata(R("techA", FILE("jA", "techA")), { customMetadata: { note: "x" } }));
    await deny(deleteObject(R("ownerA", FILE("jA", "techA"))));
  });
  test("refused: a technician lists his own folder", async () => {
    await seedFile(FILE("jA", "techA"));
    await deny(listAll(R("techA", `${A}/jobs/jA/files/techA`)));
  });
  test("refused: the owner deletes or lists files", async () => {
    await seedFile(FILE("jA", "techA"));
    await deny(deleteObject(R("ownerA", FILE("jA", "techA"))));
    await deny(listAll(R("ownerA", `${A}/jobs/jA/files/techA`)));
    await deny(listAll(R("ownerA", `${A}/jobs/jA/files`)));
  });
});

describe("SR13 read: job files follow the job's readers (SR26 + office scope)", () => {
  test("allowed: owner, accountant, the job's technician, Team Leader in scope, named supervisor, Solo, last tech of a waiting office cancel", async () => {
    await seedFile(FILE("jA", "techA"));
    await seedFile(FILE("jSup", "tech2A"));
    await seedFile(FILE("jSolo", "soloA"));
    await seedFile(FILE("jOcxLast", "dispA"));
    await assertSucceeds(read("ownerA", FILE("jA", "techA")));
    await assertSucceeds(read("acctA", FILE("jA", "techA")));
    await assertSucceeds(read("techA", FILE("jA", "techA")));
    await assertSucceeds(read("supA", FILE("jA", "techA")));
    await assertSucceeds(read("dispA", FILE("jA", "techA")));
    await assertSucceeds(read("supTechA", FILE("jSup", "tech2A")));
    await assertSucceeds(read("soloA", FILE("jSolo", "soloA")));
    await assertSucceeds(read("techA", FILE("jOcxLast", "dispA")));
    // The file content too, not only its metadata.
    await assertSucceeds(getBytes(R("techA", FILE("jA", "techA"))));
  });
  test("allowed: an unassigned job for the dispatcher who manages its team", async () => {
    await seedFile(FILE("jUn", "ownerA"));
    await assertSucceeds(read("dispA", FILE("jUn", "ownerA")));
  });
  test("refused: another technician; a dispatcher out of scope; owner working as technician; signed out; other company", async () => {
    await seedFile(FILE("jA", "techA"));
    await deny(read("tech2A", FILE("jA", "techA")));
    await deny(read("dispOther", FILE("jA", "techA")));
    await deny(read("ownerTechA", FILE("jA", "techA")));
    await deny(read(null, FILE("jA", "techA")));
    await deny(read("ownerB", FILE("jA", "techA")));
    await deny(read("offTechA", FILE("jA", "techA")));
    await deny(getBytes(R("tech2A", FILE("jA", "techA"))));
  });
  test("refused: the technician after the job was forwarded to someone else (he loses the job, SR26)", async () => {
    await seedFile(FILE("jA", "techA"));
    await seedDoc(`${A}/jobs/jA`, job({ technicianId: "tech2A" }));
    await deny(read("techA", FILE("jA", "techA")));
    await assertSucceeds(read("tech2A", FILE("jA", "techA")));
  });
  test("refused: a file of a job that does not exist (not owner / accountant)", async () => {
    await seedFile(FILE("jGone", "techA"));
    await deny(read("techA", FILE("jGone", "techA")));
  });
});

describe("SR25 read: tag photos follow the customer-address window", () => {
  test("allowed: owner, Team Leader in scope, Solo on his own job", async () => {
    await seedFile(TAG("jFar", "techA"));
    await seedFile(TAG("jSolo", "soloA"));
    await assertSucceeds(read("ownerA", TAG("jFar", "techA")));
    await assertSucceeds(read("supA", TAG("jFar", "techA")));
    await assertSucceeds(read("dispA", TAG("jFar", "techA")));
    await assertSucceeds(read("soloA", TAG("jSolo", "soloA")));
  });
  test("allowed: the job's technician inside the window (24 h before the visit; active job)", async () => {
    await seedFile(TAG("jA", "techA"));
    await seedFile(TAG("jWork", "techA"));
    await seedFile(TAG("jSupNear", "tech2A"));
    await assertSucceeds(read("techA", TAG("jA", "techA")));
    await assertSucceeds(read("techA", TAG("jWork", "techA")));
    await assertSucceeds(read("supTechA", TAG("jSupNear", "tech2A")));
  });
  test("refused: the job's technician outside the window (60 h before; in review; closed), also his own upload", async () => {
    await seedFile(TAG("jFar", "techA"));
    await seedFile(TAG("jRev", "techA"));
    await seedFile(TAG("jClosed", "techA"));
    await seedFile(TAG("jSup", "tech2A"));
    await deny(read("techA", TAG("jFar", "techA")));
    await deny(read("techA", TAG("jRev", "techA")));
    await deny(read("techA", TAG("jClosed", "techA")));
    await deny(read("supTechA", TAG("jSup", "tech2A")));
    // The same jobs' plain files stay readable for him (only tag photos follow the window).
    await seedFile(FILE("jFar", "techA"));
    await assertSucceeds(read("techA", FILE("jFar", "techA")));
  });
  test("refused: the accountant reads no tag photos (owner decision S7 (d)); his read of the same job's files stays", async () => {
    await seedFile(TAG("jFar", "techA"));
    await seedFile(TAG("jA", "techA"));
    await seedFile(FILE("jFar", "techA"));
    await deny(read("acctA", TAG("jFar", "techA")));
    await deny(read("acctA", TAG("jA", "techA")));
    await deny(getBytes(R("acctA", TAG("jFar", "techA"))));
    await assertSucceeds(read("acctA", FILE("jFar", "techA")));   // control: job files are still allowed
  });
  test("refused: the last technician of a waiting office cancel (window hidden); other technician; dispatcher out of scope", async () => {
    await seedFile(TAG("jOcxLast", "dispA"));
    await seedFile(TAG("jA", "techA"));
    await deny(read("techA", TAG("jOcxLast", "dispA")));
    await deny(read("tech2A", TAG("jA", "techA")));
    await deny(read("dispOther", TAG("jA", "techA")));
  });
});

describe("owner decision S7 (b): the job's last technician may still UPLOAD a tag photo after the office moved the job", () => {
  // jMoved: the office moved the job from techA (lastTechId) to tech2A; a closed job too (no job-status check, SR21).
  const moved = (extra) => job(Object.assign({ refNumber: "JOB-1020", technicianId: "tech2A", lastTechId: "techA" }, extra || {}));
  test("allowed: the last technician uploads a tag photo (also on a closed job, as the record write allows)", async () => {
    await seedDoc(`${A}/jobs/jMoved`, moved());
    await seedDoc(`${A}/jobs/jMovedDone`, moved({ status: "completed" }));
    await assertSucceeds(put("techA", TAG("jMoved", "techA", "tag_last_01")));
    await assertSucceeds(put("techA", TAG("jMovedDone", "techA", "tag_last_02"), 64, { contentType: "application/pdf" }));
  });
  test("allowed: a Solo as the last technician", async () => {
    await seedDoc(`${A}/jobs/jMovedSolo`, moved({ lastTechId: "soloA" }));
    await assertSucceeds(put("soloA", TAG("jMovedSolo", "soloA", "tag_last_03")));
  });
  test("refused: the last technician uploads a normal job file", async () => {
    await seedDoc(`${A}/jobs/jMoved`, moved());
    await deny(put("techA", FILE("jMoved", "techA", "file_last_1")));
  });
  test("refused: the last technician reads tag photos (his own too) or files of that job; overwrite; delete", async () => {
    await seedDoc(`${A}/jobs/jMoved`, moved());
    await seedFile(TAG("jMoved", "techA", "tag_mine_01"));
    await seedFile(TAG("jMoved", "tech2A", "tag_other_1"));
    await seedFile(FILE("jMoved", "tech2A", "file_othr_1"));
    await deny(read("techA", TAG("jMoved", "techA", "tag_mine_01")));
    await deny(read("techA", TAG("jMoved", "tech2A", "tag_other_1")));
    await deny(read("techA", FILE("jMoved", "tech2A", "file_othr_1")));
    await deny(put("techA", TAG("jMoved", "techA", "tag_mine_01")));
    await deny(deleteObject(R("techA", TAG("jMoved", "techA", "tag_mine_01"))));
  });
  test("refused: the same type / size / metadata limits; and under another person's uid", async () => {
    await seedDoc(`${A}/jobs/jMoved`, moved());
    await deny(put("techA", TAG("jMoved", "techA", "tag_svg_001"), 16, { contentType: "image/svg+xml" }));
    await deny(put("techA", TAG("jMoved", "techA", "tag_big_001"), 10 * MB + 1));
    await deny(put("techA", TAG("jMoved", "techA", "tag_meta_01"), 16, { contentType: "image/jpeg", customMetadata: { job: "jMoved" } }));
    await deny(put("techA", TAG("jMoved", "tech2A", "tag_uid_001")));
  });
  test("refused: a technician who is not the last technician; turned-off / accountant / dispatcher as lastTechId", async () => {
    await seedDoc(`${A}/jobs/jMoved`, moved());
    await deny(put("supTechA", TAG("jMoved", "supTechA", "tag_nope_01")));
    await deny(put("techB", TAG("jMoved", "techB", "tag_nope_02")));
    await seedDoc(`${A}/jobs/jMovedOff`, moved({ lastTechId: "offTechA" }));
    await deny(put("offTechA", TAG("jMovedOff", "offTechA", "tag_nope_03")));
    await seedDoc(`${A}/jobs/jMovedAcct`, moved({ lastTechId: "acctA" }));
    await deny(put("acctA", TAG("jMovedAcct", "acctA", "tag_nope_04")));
    await seedDoc(`${A}/jobs/jMovedDisp`, moved({ lastTechId: "dispOther" }));
    await deny(put("dispOther", TAG("jMovedDisp", "dispOther", "tag_nope_05")));
  });
  test("refused: a member of another company named as lastTechId (SR1)", async () => {
    await seedDoc("companies/B/members/techBB", { name: "Bea", role: "technician", active: true });
    await seedDoc(`${A}/jobs/jMovedB`, moved({ lastTechId: "techBB" }));
    await deny(put("techBB", TAG("jMovedB", "techBB", "tag_nope_06")));
  });
});

describe("COST GUARD: heaviest read and upload", () => {
  // Worst case (S-auth): every seeded member was signed out once before (signOutAt older than the sign-in).
  beforeEach(async () => {
    for (const [p, d] of Object.entries(SEED)) {
      if (/\/members\/[^/]+$/.test(p)) await seedDoc(p, Object.assign({}, d, { signOutAt: String(Math.floor(Date.now() / 1000) - 3600) }));
    }
  });
  // Heaviest route: a dispatcher in scope reading an UNASSIGNED job's file with the company rule "team"
  // (member doc + job doc + config/main + team doc). And a named supervisor reading a tag photo (window work).
  test("COST GUARD read: dispatcher, unassigned job via the team (4 docs); named supervisor tag photo inside window", async () => {
    await seedFile(FILE("jUn", "ownerA"));
    await seedFile(TAG("jSupNear", "tech2A"));
    await assertSucceeds(read("dispA", FILE("jUn", "ownerA")));
    await assertSucceeds(read("supTechA", TAG("jSupNear", "tech2A")));
  });
  test("COST GUARD upload: dispatcher on an unassigned job (4 docs) (file size does not change the rule work)", async () => {
    await assertSucceeds(put("dispA", FILE("jUn", "dispA", "f_video_02"), 64, { contentType: "video/mp4" }));
  });
});
