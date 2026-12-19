// Copy tag photos to the record's own folder (functions copyTagFiles*, lib/copyTagFiles.js), and the storage.rules read
// rule of that folder (= who may read the record's address, safety_contactReadData, SR25).
// Records are written with the Admin SDK (rules off); the REAL Firestore triggers on the Functions emulator make the copies.
"use strict";
const { test, describe, before, after } = require("node:test");
const assert = require("assert");
const { initializeTestEnvironment } = require("@firebase/rules-unit-testing");
const { ref, getMetadata, getBytes, uploadBytes, deleteObject, listAll } = require("firebase/storage");
const { PROJECT, BUCKET, admin, waitFor, sleep, seedDocs, rulesText, hostPort } = require("./helpers");
const { copyRecordTagFiles, catchUpCompanyCopies, catchUpAllCopies } = require("../lib/copyTagFiles");
const { makeDeadline, memoryStore } = require("../lib/sweepState");

const CID = "copyA";
const C = `companies/${CID}`;
const H = 3600000;
const iso = (ms) => new Date(Date.now() + ms).toISOString();
const quiet = { error() {}, warn() {}, info() {} };
const TAG = (job, uid, f, cid) => `companies/${cid || CID}/jobs/${job}/tagfiles/${uid}/${f}`;
const COPY = (kind, rec, job, uid, f) => `${C}/${kind}/${rec}/tagfiles/${job}/${uid}/${f}`;

const job = (extra) => Object.assign({ refNumber: "JOB-1", status: "assigned", customerId: "c1", scheduledAt: iso(10 * H),
  tz: "America/Toronto", technicianId: "techA", teamId: "t1" }, extra || {});

let db, bucket, env;

before(async () => {
  ({ db, bucket } = admin());
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: rulesText("firestore.rules"), ...hostPort("FIRESTORE_EMULATOR_HOST") },
    storage: { rules: rulesText("storage.rules"), ...hostPort("FIREBASE_STORAGE_EMULATOR_HOST") },
  });
  await seedDocs(db, {
    [C]: { name: "Copy Co", ownerUid: "ownerA" },
    [`${C}/config/main`]: { companyRules: { unassigned: "team" } },
    [`${C}/members/ownerA`]: { name: "Olga", role: "owner", active: true },
    [`${C}/members/dispA`]: { name: "Dina", role: "dispatcher", active: true },
    [`${C}/members/dispOther`]: { name: "Dora", role: "dispatcher", active: true },
    [`${C}/members/techA`]: { name: "Tariq", role: "technician", active: true },
    [`${C}/members/techB`]: { name: "Ben", role: "technician", active: true },
    [`${C}/members/techR`]: { name: "Rita (G3)", role: "technician", active: true },
    [`${C}/members/acctA`]: { name: "Ann", role: "accountant", active: true },
    [`${C}/members/soloA`]: { name: "Sol", role: "solo", active: true },
    [`${C}/teams/t1`]: { name: "North", managerIds: ["dispA"], memberIds: ["techA"] },
    [`${C}/teams/t2`]: { name: "South", managerIds: ["dispOther"], memberIds: ["techB"] },
    // jA: techA, team t1, visit in 10 h (window open). jFar: techA, visit in 60 h (window closed).
    [`${C}/jobs/jA`]: job(),
    [`${C}/jobs/jFar`]: job({ refNumber: "JOB-2", scheduledAt: iso(60 * H) }),
    // jB: techB, team t2, same appliance later (the "returning technician" of another team).
    [`${C}/jobs/jB`]: job({ refNumber: "JOB-3", technicianId: "techB", teamId: "t2" }),
    [`${C}/jobs/jSolo`]: job({ refNumber: "JOB-4", technicianId: "soloA", teamId: null, scheduledAt: iso(-30 * 24 * H) }),
    "companies/otherCo/members/ownerO": { name: "O", role: "owner", active: true },
  });
  // The uploaded originals (as the app would upload them, under the uploader's CURRENT job).
  for (const p of [
    TAG("jA", "techA", "photo001"), TAG("jA", "techA", "photo002"), TAG("jA", "techA", "photo003"),
    TAG("jB", "techB", "remove01"), TAG("jA", "techB", "notmine1"), TAG("jA", "techR", "report01"),
    TAG("jFar", "techA", "farrep01"), TAG("jFar", "techA", "farphot1"), TAG("jSolo", "soloA", "solo0001"),
    TAG("jA", "techA", "otherco1", "otherCo"), `${C}/jobs/jA/files/techA/normal01`,
    TAG("jA", "techB", "notmine2"), TAG("jA", "techB", "notmine3"), TAG("jA", "techR", "rep2own1"), TAG("jA", "techA", "late0002"),
  ]) await bucket.file(p).save(Buffer.from("img:" + p), { contentType: "image/jpeg" });
  // One original WITH a download token (the copy step runs the token strip on the copy; tokens.test.js shows what the
  // emulator can and cannot prove about tokens).
  await bucket.file(TAG("jA", "techA", "tokened1")).save(Buffer.from("t"), {
    contentType: "image/jpeg", metadata: { metadata: { firebaseStorageDownloadTokens: "tok-1" } } });
  await sleep(1500);

  // Records (written with rules off; the triggers do the copying).
  await seedDocs(db, {
    [`${C}/hzreports/rep1`]: { jobId: "jA", byId: "techR", attachments: [{ path: TAG("jA", "techR", "report01") }] },
    // rep2 (techR) names a file uploaded by ANOTHER person (techB), in the report and in its update. A red tag made
    // from rep2 must not copy it (CRITICAL 1: only the report writer's own uploads count).
    [`${C}/hzreports/rep2`]: { jobId: "jA", byId: "techR",
      attachments: [{ path: TAG("jA", "techR", "rep2own1") }, { path: TAG("jA", "techB", "notmine2") }] },
    [`${C}/hzreports/repFar`]: { jobId: "jFar", byId: "techA", attachments: [{ path: TAG("jFar", "techA", "farrep01") }] },
  });
  await seedDocs(db, {
    [`${C}/hazards/hz1`]: {
      jobId: "jA", equipmentId: "e1", byId: "techA", fromReportId: "rep1",
      attachments: [
        { path: TAG("jA", "techA", "photo001") },
        { url: "https://x/o/" + encodeURIComponent(TAG("jA", "techA", "photo002")) + "?alt=media" },
        { path: TAG("jA", "techB", "notmine1") },          // another person's upload: not copied
        { path: TAG("jA", "techA", "otherco1", "otherCo") }, // another company: not copied
        { path: `${C}/jobs/jA/files/techA/normal01` },     // a normal job file: not a tag file
        { path: TAG("jA", "techR", "report01") },          // uploaded by the reporter techR, from the report on the same job: copied
        { path: TAG("jA", "techA", "missing1") },          // not uploaded: skipped
        { path: TAG("jA", "techA", "tokened1") },
      ],
    },
    // A red tag on jA made "from" a report on ANOTHER job: the report's file is not copied.
    [`${C}/hazards/hzFarRep`]: { jobId: "jA", byId: "techB", fromReportId: "repFar",
      attachments: [{ path: TAG("jFar", "techA", "farrep01") }] },
    [`${C}/hazards/hzFromRep2`]: { jobId: "jA", byId: "techA", fromReportId: "rep2",
      attachments: [{ path: TAG("jA", "techR", "rep2own1") }, { path: TAG("jA", "techB", "notmine2") },
        { path: TAG("jA", "techB", "notmine3") }] },
    // Saved BEFORE its photo late0001 is uploaded (late0002 is there): the trigger can only copy late0002.
    [`${C}/hazards/hzLate`]: { jobId: "jA", byId: "techA",
      attachments: [{ path: TAG("jA", "techA", "late0002") }, { path: TAG("jA", "techA", "late0001") }] },
    [`${C}/hazards/hzSolo`]: { jobId: "jSolo", byId: "soloA", attachments: [{ path: TAG("jSolo", "soloA", "solo0001") }] },
    [`${C}/hazards/hzFar`]: { jobId: "jFar", byId: "techA", attachments: [{ path: TAG("jFar", "techA", "farphot1") }] },
  });
  // The returning technician of another team records the removal on HIS job jB (update of the old red tag).
  await seedDocs(db, {
    [`${C}/hazards/hz1/updates/up1`]: { byId: "techB", change: { status: "removed" },
      removalAttachments: [{ path: TAG("jB", "techB", "remove01") }] },
    [`${C}/hzreports/rep2/updates/up1`]: { byId: "techR", change: { attachments: [{ path: TAG("jA", "techB", "notmine3") }] } },
    [`${C}/hzreports/rep1/updates/up1`]: { byId: "techA", change: { attachments: [{ path: TAG("jA", "techA", "photo003") }] } },
  });
});
after(async () => { if (env) await env.cleanup(); });

const there = async (p) => (await bucket.file(p).exists())[0];
const waitCopy = (p) => waitFor(() => there(p), { what: "copy " + p });

describe("the copy (real triggers)", () => {
  test("red tag: the writer's own files are copied, by path or inside an old URL; same content and type", async () => {
    for (const f of ["photo001", "photo002"]) {
      const dest = COPY("hazards", "hz1", "jA", "techA", f);
      await waitCopy(dest);
      const [buf] = await bucket.file(dest).download();
      assert.equal(buf.toString(), "img:" + TAG("jA", "techA", f));
      const [md] = await bucket.file(dest).getMetadata();
      assert.equal(md.contentType, "image/jpeg");
    }
  });
  test("red tag made from a hazard report on the SAME job: the report's file is copied too", async () => {
    await waitCopy(COPY("hazards", "hz1", "jA", "techR", "report01"));
  });
  test("removal photo of a returning technician (update on his own job jB) goes to the red tag's folder", async () => {
    await waitCopy(COPY("hazards", "hz1", "jB", "techB", "remove01"));
  });
  test("hazard report and its update: copied to the report's folder", async () => {
    await waitCopy(COPY("hzreports", "rep1", "jA", "techR", "report01"));
    await waitCopy(COPY("hzreports", "rep1", "jA", "techA", "photo003"));
  });
  test("NOT copied: another person's upload, another company's file, a normal job file, a missing file, a report on another job", async () => {
    await waitCopy(COPY("hazards", "hz1", "jA", "techA", "tokened1")); // the last one in the list: the run is done
    await sleep(1000);
    assert.equal(await there(COPY("hazards", "hz1", "jA", "techB", "notmine1")), false);
    assert.equal(await there(COPY("hazards", "hz1", "jA", "techA", "otherco1")), false);
    assert.equal(await there(COPY("hazards", "hz1", "jA", "techA", "missing1")), false);
    const [inFolder] = await bucket.getFiles({ prefix: `${C}/hazards/hz1/` });
    assert.equal(inFolder.some((f) => f.name.includes("normal01")), false);
    assert.equal(await there(COPY("hazards", "hzFarRep", "jFar", "techA", "farrep01")), false);
  });
  test("the original stays where it is", async () => {
    assert.equal(await there(TAG("jA", "techA", "photo001")), true);
  });
  test("running the copy again does nothing (copy already there)", async () => {
    const rec = (await db.doc(`${C}/hazards/hz1`).get()).data();
    const res = await copyRecordTagFiles({ db, bucket, cid: CID, kind: "hazards", recId: "hz1", record: rec, doc: rec, log: quiet });
    assert.deepEqual(res.copied, []);
    assert.ok(res.skipped.some((s) => s.why === "copy already there"));
  });
  test("CRITICAL 1: a report that names ANOTHER person's file: the red tag made from it does not copy it", async () => {
    await waitCopy(COPY("hazards", "hzFromRep2", "jA", "techR", "rep2own1")); // the report writer's own file: copied
    await waitCopy(COPY("hzreports", "rep2", "jA", "techR", "rep2own1"));
    await sleep(1500);
    for (const f of ["notmine2", "notmine3"]) {
      assert.equal(await there(COPY("hazards", "hzFromRep2", "jA", "techB", f)), false, "red tag " + f);
      assert.equal(await there(COPY("hzreports", "rep2", "jA", "techB", f)), false, "report " + f);
    }
    // The same answer when the step is called directly.
    const rec = (await db.doc(`${C}/hazards/hzFromRep2`).get()).data();
    const res = await copyRecordTagFiles({ db, bucket, cid: CID, kind: "hazards", recId: "hzFromRep2", record: rec, doc: rec, log: quiet });
    assert.equal(res.copied.some((c) => c.includes("notmine")), false);
    for (const f of ["notmine2", "notmine3"]) {
      assert.ok(res.skipped.some((s) => s.path === TAG("jA", "techB", f) && s.why === "not uploaded by the writer"), f);
    }
  });
  test("atomic copy (fake files): a 412 from Storage = copy already there; another error is thrown (the trigger retries)", async () => {
    // The Storage EMULATOR ignores ifGenerationMatch on a copy (it overwrites), so the 412 answer of real Cloud Storage
    // is shown with fake files. What is checked: the precondition is sent, 412 is "already there", other errors throw.
    const rec = { jobId: "jA", byId: "techA", attachments: [{ path: TAG("jA", "techA", "photo001") }] };
    const mk = (copyErr) => {
      const sent = [];
      const fb = {
        file: (name) => ({
          name,
          async exists() { return [name.includes("/jobs/")]; }, // source there, copy "not there" at the check
          async copy(dest, opts) { sent.push(opts); if (copyErr) throw copyErr; return [dest]; },
          async getMetadata() { return [{ metadata: {}, metageneration: "1" }]; },
          async setMetadata() { return [{}]; },
        }),
      };
      return { fb, sent };
    };
    const e412 = Object.assign(new Error("Precondition Failed"), { code: 412 });
    const a = mk(e412);
    const r = await copyRecordTagFiles({ db, bucket: a.fb, cid: CID, kind: "hazards", recId: "hzX", record: rec, doc: rec, log: quiet });
    assert.deepEqual(r.copied, []);
    assert.deepEqual(r.skipped.map((s) => s.why), ["copy already there"]);
    assert.deepEqual(a.sent, [{ preconditionOpts: { ifGenerationMatch: 0 } }]);
    const b = mk(Object.assign(new Error("backend error"), { code: 503 }));
    await assert.rejects(copyRecordTagFiles({ db, bucket: b.fb, cid: CID, kind: "hazards", recId: "hzX", record: rec, doc: rec, log: quiet }), /backend error/);
    const c = mk(null);
    const r3 = await copyRecordTagFiles({ db, bucket: c.fb, cid: CID, kind: "hazards", recId: "hzX", record: rec, doc: rec, log: quiet });
    assert.deepEqual(r3.copied, [COPY("hazards", "hzX", "jA", "techA", "photo001")]);
  });
  test("emulator note: a second copy onto an existing copy with ifGenerationMatch 0", async (t) => {
    const dest = COPY("hazards", "hz1", "jA", "techA", "photo001");
    await waitCopy(dest);
    let refused = false;
    try {
      await bucket.file(TAG("jA", "techA", "photo001")).copy(bucket.file(dest), { preconditionOpts: { ifGenerationMatch: 0 } });
    } catch (e) { refused = e.code === 412; }
    t.diagnostic(refused ? "emulator refused the copy (412), like real Cloud Storage"
      : "emulator IGNORED ifGenerationMatch on the copy and overwrote it (emulator limit; same content, so harmless here)");
    const [buf] = await bucket.file(dest).download();
    assert.equal(buf.toString(), "img:" + TAG("jA", "techA", "photo001")); // same source: content unchanged either way
  });
  test("catch-up: a photo uploaded AFTER its record was saved is copied by the daily catch-up, once", async () => {
    const late = COPY("hazards", "hzLate", "jA", "techA", "late0001");
    await waitCopy(COPY("hazards", "hzLate", "jA", "techA", "late0002")); // the trigger ran
    await sleep(1000);
    assert.equal(await there(late), false); // the file was not there at record time
    await bucket.file(TAG("jA", "techA", "late0001")).save(Buffer.from("late"), { contentType: "image/jpeg" });
    const r1 = await catchUpAllCopies({ db, bucket, log: quiet, pageSize: 2 });
    assert.ok(r1.copied.includes(late), "copied by the catch-up");
    assert.equal(r1.failed.includes(CID), false);
    assert.equal(r1.copied.some((c) => c.includes("notmine")), false); // the CRITICAL 1 rule holds in the catch-up too
    const [buf] = await bucket.file(late).download();
    assert.equal(buf.toString(), "late");
    const r2 = await catchUpCompanyCopies({ db, bucket, cid: CID, log: quiet, pageSize: 2 });
    assert.deepEqual(r2.copied, []); // second run: nothing new
  });
  test("a bad record kind is refused", async () => {
    await assert.rejects(copyRecordTagFiles({ db, bucket, cid: CID, kind: "jobs", recId: "x", record: {}, doc: {} }));
  });
});

describe("storage.rules: who reads the record's copies (= the record's address, SR25)", () => {
  const st = (uid) => env.authenticatedContext(uid, { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).storage(`gs://${BUCKET}`);
  const read = (uid, p) => getMetadata(ref(st(uid), p));
  const P1 = COPY("hazards", "hz1", "jA", "techA", "photo001");
  const PRM = COPY("hazards", "hz1", "jB", "techB", "remove01");
  const PREP = COPY("hzreports", "rep1", "jA", "techR", "report01");
  const PSOLO = COPY("hazards", "hzSolo", "jSolo", "soloA", "solo0001");
  const PFAR = COPY("hazards", "hzFar", "jFar", "techA", "farphot1");
  async function deny(p) {
    await assert.rejects(p, (e) => (e && e.code) === "storage/unauthorized" || /unauthorized|permission/i.test(String(e && e.message)));
  }
  before(async () => { for (const p of [P1, PRM, PREP, PSOLO, PFAR]) await waitCopy(p); });

  test("owner reads", async () => { await read("ownerA", P1); await read("ownerA", PRM); });
  test("dispatcher in scope of the record's job reads, also the removal photo taken on another team's job (the known gap is closed)", async () => {
    await read("dispA", P1);
    await read("dispA", PRM);
    await read("dispA", PREP);
  });
  test("dispatcher of another team: refused (also for the photo taken on his own team's job jB)", async () => {
    await deny(read("dispOther", P1));
    await deny(read("dispOther", PRM));
  });
  test("technician of the record's job inside the visit window reads; outside the window refused", async () => {
    await read("techA", P1);
    await deny(read("techA", PFAR));
  });
  test("the returning technician of another job (techB) does NOT read the record's copies (tag only, S7 (a))", async () => {
    await deny(read("techB", PRM));
    await deny(read("techB", P1));
  });
  test("Solo reads the copies of his own job's record", async () => { await read("soloA", PSOLO); });
  test("accountant: never (S7 (d))", async () => { await deny(read("acctA", P1)); });
  test("another company's owner and a signed-out user: refused", async () => {
    await deny(read("ownerO", P1));
    await deny(getMetadata(ref(env.unauthenticatedContext().storage(`gs://${BUCKET}`), P1)));
  });
  test("a copy path whose record does not exist: refused even for an active technician", async () => {
    await bucket.file(COPY("hazards", "nope", "jA", "techA", "photo001")).save(Buffer.from("x"), { contentType: "image/jpeg" });
    await deny(read("techA", COPY("hazards", "nope", "jA", "techA", "photo001")));
    await read("ownerA", COPY("hazards", "nope", "jA", "techA", "photo001")); // owner: no record read needed
  });
  test("nobody writes, overwrites, deletes or lists the record folder from the app (owner neither)", async () => {
    await deny(uploadBytes(ref(st("ownerA"), COPY("hazards", "hz1", "jA", "ownerA", "newfile1")), new Uint8Array(4), { contentType: "image/jpeg" }));
    await deny(uploadBytes(ref(st("techA"), COPY("hazards", "hz1", "jA", "techA", "newfile2")), new Uint8Array(4), { contentType: "image/jpeg" }));
    await deny(deleteObject(ref(st("ownerA"), P1)));
    await deny(listAll(ref(st("ownerA"), `${C}/hazards/hz1/tagfiles`)));
    await read("ownerA", P1);
  });
  test("the content can be read with getBytes (the app's way to show a file)", async () => {
    const b = await getBytes(ref(st("dispA"), P1));
    assert.equal(Buffer.from(b).toString(), "img:" + TAG("jA", "techA", "photo001"));
  });
});

// Review round 3 (W1, W2, S2): the daily catch-up reads the updates with ONE collection-group query per company (exact
// path check), stops cleanly when its time budget is used up, and the next run goes on from the saved place, then wraps
// around. Company "cuPreX" starts with the id of company "cuPre" (the collection-group range of cuPre also covers it).
describe("catch-up: collection-group read, resume cursor, quiet skips (fake clock)", () => {
  const P = "cuPre", Q = "cuPreX";
  const T = (cid, jb, uid, f) => `companies/${cid}/jobs/${jb}/tagfiles/${uid}/${f}`;
  const CP = (cid, kind, rec, jb, uid, f) => `companies/${cid}/${kind}/${rec}/tagfiles/${jb}/${uid}/${f}`;
  // The fake clock moves 1 ms per read: timeUp() is false for the first budget-1 checks.
  const ticking = (budget) => { let t = 0; return makeDeadline({ now: () => t++, budgetMs: budget }); };
  const logs = { warn: [], debug: [], error: [] };
  const log = { info() {}, warn: (m) => logs.warn.push(String(m)), debug: (m) => logs.debug.push(String(m)),
    error: (m, e) => logs.error.push(String(m) + " " + (e && e.message)) };
  let groupCalls = 0;
  let spyDb;

  before(async () => {
    // A db that refuses the old way (one "updates" query per record) and counts the collection-group reads.
    spyDb = {
      collection: (p) => { if (/\/updates$/.test(p)) throw new Error("per-record updates query: " + p); return db.collection(p); },
      collectionGroup: (n) => { groupCalls += 1; return db.collectionGroup(n); },
      doc: (p) => db.doc(p),
    };
    // Records FIRST (their triggers find no file and copy nothing), the files after.
    await seedDocs(db, {
      [`companies/${P}/hazards/h1`]: { jobId: "j1", byId: "u1", attachments: [{ path: T(P, "j1", "u1", "a1") }] },
      [`companies/${P}/hazards/h2`]: { jobId: "j1", byId: "u1",
        attachments: [{ path: T(P, "j1", "u1", "a2") }, { path: T(P, "j1", "u1", "miss01") }] }, // miss01: never uploaded
      [`companies/${P}/hzreports/r1`]: { jobId: "j1", byId: "u1",
        attachments: [{ path: T(P, "j1", "u1", "a3") }, { path: T(P, "j1", "u9", "nm01") }] }, // nm01: another person's
      [`companies/${Q}/hazards/hq`]: { jobId: "j1", byId: "u1", attachments: [{ path: T(Q, "j1", "u1", "b1") }] },
    });
    await seedDocs(db, {
      [`companies/${P}/hazards/h1/updates/up1`]: { byId: "u2", removalAttachments: [{ path: T(P, "j2", "u2", "a4") }] },
      [`companies/${P}/hzreports/r1/updates/up2`]: { byId: "u1", change: { attachments: [{ path: T(P, "j1", "u1", "a5") }] } },
      // Company cuPreX's update names its own file AND a file of company cuPre (by the same writer id). Read as if it
      // were cuPre's, cuPre would get a copy under companies/cuPre/hazards/hq/.
      [`companies/${Q}/hazards/hq/updates/uq`]: { byId: "u1",
        removalAttachments: [{ path: T(Q, "j1", "u1", "b2") }, { path: T(P, "j1", "u1", "a1") }] },
    });
    await sleep(2000); // let the record triggers finish (they skip: no file yet)
    for (const p of [T(P, "j1", "u1", "a1"), T(P, "j1", "u1", "a2"), T(P, "j1", "u1", "a3"), T(P, "j2", "u2", "a4"),
      T(P, "j1", "u1", "a5"), T(P, "j1", "u9", "nm01"), T(Q, "j1", "u1", "b1"), T(Q, "j1", "u1", "b2")]) {
      await bucket.file(p).save(Buffer.from("img:" + p), { contentType: "image/jpeg" });
    }
  });

  // pageSize 1000: each copy list (hazards, hzreports) is ONE page, so it costs exactly 2 deadline checks per company.
  const run = (store, deadline) => catchUpAllCopies({ db: spyDb, bucket, log, pageSize: 1000, store, deadline, onlyCompanies: [P, Q] });

  test("each run stops when its budget is used up and the next run starts exactly there; the last one wraps around", async () => {
    const store = memoryStore();
    // Checks: 1 = before company cuPre, 2-3 = its two copy lists (one page each), then one per doc.
    const r1 = await run(store, ticking(5)); // cuPre: h1, then out of time at h2
    assert.deepEqual(store.st.cursor, { cid: P, inner: { phase: "hazards", key: "h2" } });
    assert.ok(r1.next);
    const r2 = await run(store, ticking(5)); // cuPre from h2: h2, then out of time at r1
    assert.deepEqual(store.st.cursor, { cid: P, inner: { phase: "hzreports", key: "r1" } });
    const r3 = await run(store, ticking(6)); // cuPre from r1: r1, update up1, out of time at update up2
    assert.deepEqual(store.st.cursor, { cid: P, inner: { phase: "updates", key: `companies/${P}/hzreports/r1/updates/up2` } });
    // up2 (cuPreX's update in the range is not cuPre's: no check), then cuPreX (before + 2 lists): out at hq
    const r4 = await run(store, ticking(8));
    assert.deepEqual(store.st.cursor, { cid: Q, inner: { phase: "hazards", key: "hq" } });
    const r5 = await run(store, ticking(1000)); // cuPreX from hq to the end, then wraps around to cuPre: all done
    assert.equal(store.st.cursor, null, "full cycle: cursor cleared");
    assert.equal(r5.next, null);
    for (const r of [r1, r2, r3, r4, r5]) assert.deepEqual(r.failed, [], "no company failed");
    assert.deepEqual(logs.error, []);
    assert.ok(groupCalls >= 2, "updates read with the collection-group query");
    // What each run copied (a trigger may also have made one, so only "not twice" and the final state are checked).
    const all = [r1, r2, r3, r4, r5].flatMap((r) => r.copied);
    assert.equal(new Set(all).size, all.length, "no copy made twice");
  });

  test("the copies are all there; nothing crossed between cuPre and cuPreX; another person's file is not copied", async () => {
    for (const p of [CP(P, "hazards", "h1", "j1", "u1", "a1"), CP(P, "hazards", "h2", "j1", "u1", "a2"),
      CP(P, "hzreports", "r1", "j1", "u1", "a3"), CP(P, "hazards", "h1", "j2", "u2", "a4"), CP(P, "hzreports", "r1", "j1", "u1", "a5"),
      CP(Q, "hazards", "hq", "j1", "u1", "b1"), CP(Q, "hazards", "hq", "j1", "u1", "b2")]) {
      assert.equal(await there(p), true, p);
    }
    assert.equal(await there(CP(P, "hazards", "hq", "j1", "u1", "a1")), false, "cuPreX's update made no copy for cuPre");
    assert.equal(await there(CP(P, "hzreports", "r1", "j1", "u9", "nm01")), false);
  });

  test("S2: never-copyable paths are not logged as warnings by the catch-up (a file never uploaded goes to debug)", async () => {
    assert.deepEqual(logs.warn, []);
    assert.ok(logs.debug.some((m) => m.includes("miss01") && /file not found/.test(m)));
    const r = await run(memoryStore(), ticking(1000)); // a second full cycle: nothing to copy, still no warning
    assert.deepEqual(r.copied, []);
    assert.ok(r.quietSkips >= 2, "nm01 and miss01 left out quietly");
    assert.deepEqual(logs.warn, []);
  });

  test("catchUpCompanyCopies on cuPre alone: same answer, only cuPre's update paths count", async () => {
    const r = await catchUpCompanyCopies({ db: spyDb, bucket, cid: P, log, pageSize: 2, deadline: ticking(1000) });
    assert.deepEqual(r.copied, []);
    assert.equal(r.next, null);
  });
});
