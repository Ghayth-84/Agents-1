// SR13: orphan tag-photo cleanup (lib/orphans.js; the scheduled wrapper cleanupOrphanTagFiles in index.js only calls it).
// Part A: the pure decision with a fake clock. Part B: the real reads and deletes on the emulators, with a fake clock
// (the files are new, so "now" is moved forward instead of making old files).
"use strict";
const { test, describe, before, beforeEach } = require("node:test");
const assert = require("assert");
const { admin, seedDocs, sleep } = require("./helpers");
const { DAY_MS, planOrphanDeletes, cleanupOrphanTagFiles, referencedTagFiles } = require("../lib/orphans");
const { findTagFileRefs, parseTagFileName } = require("../lib/paths");
const { memoryStore } = require("../lib/sweepState");

const quiet = { error() {}, warn() {}, info() {} };
const NOW = Date.parse("2026-12-16T12:00:00.000Z");
const ago = (ms) => new Date(NOW - ms).toISOString();
const T = (cid, job, uid, f) => `companies/${cid}/jobs/${job}/tagfiles/${uid}/${f}`;

describe("A1. finding file paths in records (paths.js)", () => {
  test("a path in any field, any depth, also inside a URL-encoded download URL or a gs:// URL", () => {
    const rec = {
      attachments: [{ path: T("A", "j1", "u1", "file0001") }, { url: "https://x/v0/b/bk/o/" + encodeURIComponent(T("A", "j1", "u1", "file0002")) + "?alt=media&token=1" }],
      change: { restored: { meter: { attachments: [{ p: "gs://bk/" + T("A", "j2", "u2", "file0003") }] } } },
      removalAttachments: [[{ deep: { deeper: T("A", "j3", "u3", "file0004") } }]],
      note: "see companies/A/jobs/j9/files/u1/file0005 (a normal file, not a tag file)",
    };
    assert.deepEqual([...findTagFileRefs(rec).keys()].sort(), [
      T("A", "j1", "u1", "file0001"), T("A", "j1", "u1", "file0002"), T("A", "j2", "u2", "file0003"), T("A", "j3", "u3", "file0004"),
    ].sort());
  });
  test("no partial matches: a longer name, a sub-folder or a prefix is not the file", () => {
    assert.equal(findTagFileRefs({ a: T("A", "j1", "u1", "file0001") + ".jpg" }).size, 0);
    assert.equal(findTagFileRefs({ a: T("A", "j1", "u1", "file0001") + "/x" }).size, 0);
    assert.equal(findTagFileRefs({ a: "x" + T("A", "j1", "u1", "file0001") }).size, 0);
    assert.equal(parseTagFileName(T("A", "j1", "u1", "file0001") + "/x"), null);
    assert.equal(parseTagFileName("companies/A/jobs/j1/files/u1/file0001"), null);
  });
});

describe("A2. planOrphanDeletes (fake clock)", () => {
  const ref = T("A", "j1", "u1", "refd0001");
  const base = (files, refs) => planOrphanDeletes({
    files, referencedByCompany: new Map([["A", new Set(refs || [ref])]]), nowMs: NOW,
  });

  test("an orphan older than 90 days is deleted", () => {
    const f = T("A", "j1", "u1", "old00001");
    assert.deepEqual(base([{ name: f, timeCreated: ago(91 * DAY_MS) }]).del, [f]);
  });
  test("90 days + 1 ms: deleted; exactly 90 days: kept; 89 days: kept (never younger than 90 days)", () => {
    const a = T("A", "j1", "u1", "edge0001"), b = T("A", "j1", "u1", "edge0002"), c = T("A", "j1", "u1", "edge0003");
    const p = base([
      { name: a, timeCreated: ago(90 * DAY_MS + 1) },
      { name: b, timeCreated: ago(90 * DAY_MS) },
      { name: c, timeCreated: ago(89 * DAY_MS) },
    ]);
    assert.deepEqual(p.del, [a]);
  });
  test("a file a record points to is kept, however old", () => {
    assert.deepEqual(base([{ name: ref, timeCreated: ago(3000 * DAY_MS) }]).del, []);
  });
  test("normal job files and other paths are never deleted, however old", () => {
    const p = base([
      { name: "companies/A/jobs/j1/files/u1/old00001", timeCreated: ago(999 * DAY_MS) },
      { name: "companies/A/hazards/h1/tagfiles/j1/u1/old00001", timeCreated: ago(999 * DAY_MS) },
      { name: "other/thing", timeCreated: ago(999 * DAY_MS) },
    ]);
    assert.deepEqual(p.del, []);
  });
  test("a company whose records could not be read: none of its files are deleted", () => {
    const p = planOrphanDeletes({
      files: [{ name: T("B", "j1", "u1", "old00001"), timeCreated: ago(400 * DAY_MS) }],
      referencedByCompany: new Map([["A", new Set()]]), nowMs: NOW,
    });
    assert.deepEqual(p.del, []);
  });
  test("a record of company A does not keep company B's file", () => {
    const fb = T("B", "j1", "u1", "old00001");
    const p = planOrphanDeletes({
      files: [{ name: fb, timeCreated: ago(400 * DAY_MS) }],
      referencedByCompany: new Map([["A", new Set([fb])], ["B", new Set()]]), nowMs: NOW,
    });
    assert.deepEqual(p.del, [fb]);
  });
  test("no or bad creation time, or a time in the future: kept", () => {
    const p = base([
      { name: T("A", "j1", "u1", "nott0001") },
      { name: T("A", "j1", "u1", "nott0002"), timeCreated: "yesterday" },
      { name: T("A", "j1", "u1", "nott0003"), timeCreated: new Date(NOW + 5 * DAY_MS).toISOString() },
    ]);
    assert.deepEqual(p.del, []);
  });
  test("the 90-day limit cannot be lowered; the clock must be a number", () => {
    assert.throws(() => planOrphanDeletes({ files: [], referencedByCompany: new Map(), nowMs: NOW, minAgeDays: 30 }));
    assert.throws(() => planOrphanDeletes({ files: [], referencedByCompany: new Map(), nowMs: undefined }));
  });
});

describe("B. cleanupOrphanTagFiles on the emulators (fake clock)", () => {
  let db, bucket;
  const C = "orphA", D = "orphB";
  const files = {
    orphan: T(C, "j1", "techO", "orphan01"),
    byHazard: T(C, "j1", "techO", "hazard01"),
    byHzUpdate: T(C, "j2", "tech2O", "hzupd001"),
    byReport: T(C, "j1", "techO", "report01"),
    byRepUpdate: T(C, "j1", "techO", "repupd01"),
    byRestore: T(C, "j1", "techO", "restor01"),
    byOldUrl: T(C, "j1", "techO", "oldurl01"),
    jobFile: `companies/${C}/jobs/j1/files/techO/normal01`,
    copy: `companies/${C}/hazards/hzX/tagfiles/j1/techO/copy0001`,
    otherCoOrphan: T(D, "j1", "techD", "orphan02"),
    otherCoPointedFromC: T(D, "j1", "techD", "crossco1"),
  };

  before(async () => { ({ db, bucket } = admin()); });
  const MINE = [C, D, `${C}X`];
  const run = (o) => cleanupOrphanTagFiles(Object.assign({ db, bucket, log: quiet, onlyCompanies: MINE, pageSize: 2 }, o));
  beforeEach(async () => {
    // Only this file's own companies (other test files' data stays).
    for (const cid of MINE) {
      const [own] = await bucket.getFiles({ prefix: `companies/${cid}/` });
      await Promise.all(own.map((f) => f.delete({ ignoreNotFound: true })));
    }
    for (const name of Object.values(files)) await bucket.file(name).save(Buffer.from("x"), { contentType: "image/jpeg" });
    await seedDocs(db, {
      // Records only for company C. (byId differs from the uploaders on purpose: the copy step skips those, the
      // cleanup must still keep them because a record points to them.)
      [`companies/${C}/hazards/hz1`]: { jobId: "j1", byId: "someone", attachments: [{ path: files.byHazard }],
        note: "x " + files.otherCoPointedFromC },
      [`companies/${C}/hazards/hz1/updates/u1`]: { byId: "tech2O", change: {}, removalAttachments: [{ path: files.byHzUpdate }] },
      [`companies/${C}/hazards/hz1/updates/u2`]: { byId: "techO", change: { restored: { meter: { attachments: [{ path: files.byRestore }] } } } },
      [`companies/${C}/hzreports/r1`]: { jobId: "j1", byId: "techO", attachments: [{ path: files.byReport }] },
      [`companies/${C}/hzreports/r1/updates/u1`]: { byId: "techO", change: { attachments: [{ path: files.byRepUpdate }] } },
      // Company "orphAX" (its id starts with "orphA"): its update names C's orphan file. It must NOT keep it (exact
      // company separation of the collection-group read of the updates).
      [`companies/${C}X/hazards/hq/updates/uq`]: { byId: "x", change: {}, removalAttachments: [{ path: files.orphan }] },
      [`companies/${C}/hzreports/r2`]: { jobId: "j1", byId: "techO",
        attachments: [{ url: "https://h/v0/b/bk/o/" + encodeURIComponent(files.byOldUrl) + "?alt=media" }] },
    });
    await sleep(1500); // let the upload / copy triggers finish
  });

  const exists = async (name) => (await bucket.file(name).exists())[0];

  test("now + 89 days: nothing is deleted (every file is younger than 90 days)", async () => {
    const res = await run({ nowMs: Date.now() + 89 * DAY_MS });
    assert.deepEqual(res.deleted, []);
    for (const name of Object.values(files)) assert.equal(await exists(name), true, name);
  });

  test("now + 91 days: only the orphan job tag files are deleted", async () => {
    const res = await run({ nowMs: Date.now() + 91 * DAY_MS });
    assert.deepEqual(res.deleted.sort(), [files.orphan, files.otherCoOrphan, files.otherCoPointedFromC].sort());
    for (const [k, name] of Object.entries(files)) {
      const gone = ["orphan", "otherCoOrphan", "otherCoPointedFromC"].includes(k);
      assert.equal(await exists(name), !gone, k);
    }
  });

  test("the updates are read with one collection-group query per company, exactly that company", async () => {
    const refs = await referencedTagFiles(db, C);
    assert.equal(refs.has(files.byHzUpdate), true);
    assert.equal(refs.has(files.byRepUpdate), true);
    assert.equal(refs.has(files.byRestore), true);
    assert.equal(refs.has(files.orphan), false); // named only by company orphAX
  });

  test("dry run: decides but deletes nothing", async () => {
    const res = await run({ nowMs: Date.now() + 91 * DAY_MS, dryRun: true });
    assert.equal(res.planned.length, 3);
    assert.deepEqual(res.deleted, []);
    assert.equal(await exists(files.orphan), true);
  });

  // Review round 3, W2: time budget + resume cursor. Company order in the bucket: orphA < orphB ("orphAX" has no files).
  const notYet = { timeUp: () => false };
  test("resume: a run stopped by the time budget inside the 2nd company saves it; the next run starts there and wraps around", async () => {
    let stop = false;
    // The budget runs out while company orphB is being worked on (its file list is the signal; no real time used).
    const spyBucket = {
      getFiles: (o) => { if (o.prefix === `companies/${D}/jobs/`) stop = true; return bucket.getFiles(o); },
    };
    const store = memoryStore();
    const r1 = await run({ bucket: spyBucket, store, deadline: { timeUp: () => stop }, nowMs: Date.now() + 91 * DAY_MS });
    assert.deepEqual(r1.deleted, [files.orphan]);
    assert.deepEqual(store.st.cursor, { from: D });
    assert.equal(await exists(files.otherCoOrphan), true);
    const r2 = await run({ store, deadline: notYet, nowMs: Date.now() + 91 * DAY_MS });
    // orphB first (where run 1 stopped), then the wrap-around to orphA (nothing left there).
    assert.deepEqual(r2.deleted.sort(), [files.otherCoOrphan, files.otherCoPointedFromC].sort());
    assert.equal(r2.companies, 2);
    assert.equal(store.st.cursor, null, "one full cycle done: cursor cleared");
  });

  test("resume order: a saved cursor at orphB does orphB first, then wraps around to orphA", async () => {
    const store = memoryStore({ from: D });
    const r = await run({ store, deadline: notYet, nowMs: Date.now() + 91 * DAY_MS });
    assert.equal(r.deleted.length, 3);
    assert.deepEqual(r.deleted.slice(0, 2).sort(), [files.otherCoOrphan, files.otherCoPointedFromC].sort());
    assert.equal(r.deleted[2], files.orphan);
    assert.equal(store.st.cursor, null);
  });

  test("no time at all: nothing is done, the cursor points at the first company", async () => {
    const store = memoryStore();
    const r = await run({ store, deadline: { timeUp: () => true }, nowMs: Date.now() + 91 * DAY_MS });
    assert.deepEqual(r.deleted, []);
    assert.equal(r.companies, 0);
    assert.deepEqual(store.st.cursor, { from: C });
  });

  test("a company that does not finish within a WHOLE run is logged and skipped for this cycle (it cannot block the others)", async () => {
    let n = 0;
    const errors = [];
    const log = { error: (m) => errors.push(m), warn() {}, info() {} };
    const store = memoryStore();
    // 1st check (before orphA) passes; the budget is gone at the next check, inside orphA (the run's first company).
    const r1 = await run({ store, log, deadline: { timeUp: () => ++n > 1 }, nowMs: Date.now() + 91 * DAY_MS });
    assert.deepEqual(r1.deleted, []);
    assert.deepEqual(store.st.cursor, { from: C, skip: true });
    assert.ok(errors.some((m) => /company orphA did not finish within one whole run/.test(m)));
    const r2 = await run({ store, deadline: notYet, nowMs: Date.now() + 91 * DAY_MS });
    assert.deepEqual(r2.deleted.sort(), [files.otherCoOrphan, files.otherCoPointedFromC].sort()); // orphA left out
    assert.equal(await exists(files.orphan), true);
    assert.equal(store.st.cursor, null);
    const r3 = await run({ store, deadline: notYet, nowMs: Date.now() + 91 * DAY_MS }); // next cycle: orphA again
    assert.deepEqual(r3.deleted, [files.orphan]);
  });

  test("when a company's records cannot be read, none of its files are deleted (other companies still are)", async () => {
    const fail = async function* () { throw new Error("read failed"); };
    const broken = {
      collection: (p) => (p.startsWith(`companies/${C}/`) ? { stream: fail, get: fail } : db.collection(p)),
      collectionGroup: (n) => db.collectionGroup(n),
    };
    const res = await run({ db: broken, nowMs: Date.now() + 91 * DAY_MS });
    assert.deepEqual(res.skippedCompanies, [C]);
    assert.equal(await exists(files.orphan), true);
    assert.deepEqual(res.deleted.sort(), [files.otherCoOrphan, files.otherCoPointedFromC].sort());
  });
});
