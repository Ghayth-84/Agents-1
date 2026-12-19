// Review round 3: the time budget + resume cursor of the daily jobs (lib/sweepState.js, used by tokens.js, orphans.js,
// copyTagFiles.js) and the event-age guard of the event triggers (lib/events.js). Time is always a fake clock here:
// nothing waits for real time. orphans.test.js and copyTagFiles.test.js test the resume of those two jobs.
"use strict";
const { test, describe, before, after } = require("node:test");
const assert = require("assert");
const { initializeTestEnvironment } = require("@firebase/rules-unit-testing");
const { doc, getDoc, setDoc, collection, getDocs } = require("firebase/firestore");
const { PROJECT, admin, rulesText, hostPort } = require("./helpers");
const { makeDeadline, cycleFrom, memoryStore, firestoreStore, STATE_COLLECTION } = require("../lib/sweepState");
const { eventTooOld, withEventAgeGuard, MAX_EVENT_AGE_MS } = require("../lib/events");
const { TOKEN_KEY, sweepDownloadTokens } = require("../lib/tokens");
const { companyKey, cycleCompanies, companyIdsInBucket, cleanupOrphanTagFiles } = require("../lib/orphans");
const { catchUpAllCopies } = require("../lib/copyTagFiles");

const quiet = { error() {}, warn() {}, info() {}, debug() {} };
// A fake clock that moves 1 ms each time it is read: makeDeadline reads it once, so timeUp() is false for the first
// budget-1 checks and true from check number `budget` on.
const ticking = (budget) => { let t = 0; return makeDeadline({ now: () => t++, budgetMs: budget }); };

describe("A. deadline and cycle (pure)", () => {
  test("makeDeadline uses the injected clock", () => {
    let t = 1000;
    const d = makeDeadline({ now: () => t, budgetMs: 480 });
    assert.equal(d.timeUp(), false);
    t = 1479;
    assert.equal(d.timeUp(), false);
    t = 1480;
    assert.equal(d.timeUp(), true);
  });
  const keys = ["a", "b", "c", "d", "e"];
  // honorsStart = false: like the Storage emulator, which ignores startOffset and lists from the start.
  const lister = (honorsStart) => async function* (start) {
    for (const k of keys) if (!honorsStart || start == null || k >= start) yield k;
  };
  const all = async (it) => { const out = []; for await (const x of it) out.push(x); return out; };
  for (const honors of [true, false]) {
    test(`cycleFrom: from a key to the end, then wraps to the start (list ${honors ? "honors" : "ignores"} the start)`, async () => {
      assert.deepEqual(await all(cycleFrom(lister(honors), null)), keys);
      assert.deepEqual(await all(cycleFrom(lister(honors), "c")), ["c", "d", "e", "a", "b"]);
      assert.deepEqual(await all(cycleFrom(lister(honors), "c", { skipFrom: true })), ["d", "e", "a", "b"]);
      // the cursor key itself is gone (e.g. that company has no files any more): starts at the next one
      assert.deepEqual(await all(cycleFrom(lister(honors), "bb")), ["c", "d", "e", "a", "b"]);
    });
  }
});

describe("B. event-age guard (S1, fake clock)", () => {
  const NOW = Date.parse("2026-12-16T12:00:00.000Z");
  const at = (msAgo) => ({ id: "ev1", time: new Date(NOW - msAgo).toISOString() });
  test("eventTooOld: older than 1 h only; no or bad time = not too old (the event runs)", () => {
    assert.equal(MAX_EVENT_AGE_MS, 3600000);
    assert.equal(eventTooOld(at(MAX_EVENT_AGE_MS + 1), NOW), true);
    assert.equal(eventTooOld(at(MAX_EVENT_AGE_MS), NOW), false);
    assert.equal(eventTooOld(at(5000), NOW), false);
    assert.equal(eventTooOld({ id: "x" }, NOW), false);
    assert.equal(eventTooOld({ time: "not a time" }, NOW), false);
    assert.equal(eventTooOld(null, NOW), false);
  });
  test("a fresh event runs the handler (its error is thrown, so the trigger retries); an old one is dropped with ONE warning", async () => {
    const warns = [];
    const calls = [];
    const log = { warn: (...a) => warns.push(a) };
    const h = withEventAgeGuard("copyTagFilesHazard", async (ev) => { calls.push(ev.id); if (ev.fail) throw new Error("boom"); return "ran"; },
      { log, now: () => NOW });
    assert.equal(await h(at(1000)), "ran");
    await assert.rejects(h(Object.assign(at(1000), { fail: true })), /boom/);
    assert.deepEqual(calls, ["ev1", "ev1"]);
    assert.equal(warns.length, 0);
    // The same failing event, retried 2 hours later: not run, one warning, no error (so no more retries).
    assert.equal(await h(Object.assign(at(2 * MAX_EVENT_AGE_MS), { fail: true })), undefined);
    assert.equal(calls.length, 2);
    assert.equal(warns.length, 1);
    assert.match(warns[0][0], /^copyTagFilesHazard: event older than 60 min, dropped/);
    assert.equal(warns[0][1].eventId, "ev1");
  });
});

describe("C. token sweep: time budget, resume cursor and wrap-around (fake bucket)", () => {
  // Fake files that behave like real Cloud Storage (a metadata key set to null is deleted).
  function fakeFile(name, md) {
    const st = { metadata: Object.assign({}, md), metageneration: 1, patches: 0 };
    return {
      name, st,
      async getMetadata() { return [{ metadata: Object.assign({}, st.metadata), metageneration: String(st.metageneration) }]; },
      async setMetadata(patch) {
        st.patches += 1;
        for (const [k, v] of Object.entries(patch.metadata || {})) { if (v === null) delete st.metadata[k]; else st.metadata[k] = v; }
        st.metageneration += 1;
        return [{}];
      },
    };
  }
  // honorsStart: real Cloud Storage starts at startOffset; the emulator ignores it.
  function fakeBucket(files, honorsStart) {
    const calls = [];
    return {
      calls,
      async getFiles({ maxResults, pageToken, startOffset }) {
        calls.push({ pageToken, startOffset });
        const list = files.filter((f) => !honorsStart || !startOffset || f.name >= startOffset);
        const start = pageToken ? Number(pageToken) : 0;
        const page = list.slice(start, start + maxResults);
        for (const f of page) f.metadata = { metadata: Object.assign({}, f.st.metadata), metageneration: String(f.st.metageneration) };
        return [page, start + maxResults < list.length ? { pageToken: String(start + maxResults) } : null, {}];
      },
    };
  }
  for (const honors of [true, false]) {
    test(`a run stopped by the budget saves the next file; the next run goes on from there and wraps around (${honors ? "real Storage" : "emulator-like list"})`, async () => {
      const names = ["companies/A/f0", "companies/A/f1", "companies/B/f2", "companies/B/f3", "companies/C/f4", "companies/C/f5"];
      const files = names.map((n) => fakeFile(n, { [TOKEN_KEY]: "t-" + n }));
      const b = fakeBucket(files, honors);
      const store = memoryStore();
      const patched = () => files.filter((f) => f.st.patches > 0).map((f) => f.name);

      // Run 1: budget for 2 files.
      const n1 = await sweepDownloadTokens({ bucket: b, pageSize: 4, log: quiet, store, deadline: ticking(3) });
      assert.deepEqual(n1, { checked: 2, withToken: 2, removed: 2, keptByStorage: 0 });
      assert.deepEqual(store.st.cursor, { from: "companies/B/f2" });
      assert.deepEqual(patched(), names.slice(0, 2));

      // Run 2: budget for 3 files, starts at f2 (startOffset sent to Storage).
      b.calls.length = 0;
      const n2 = await sweepDownloadTokens({ bucket: b, pageSize: 4, log: quiet, store, deadline: ticking(4) });
      assert.equal(b.calls[0].startOffset, "companies/B/f2");
      assert.deepEqual(n2, { checked: 3, withToken: 3, removed: 3, keptByStorage: 0 });
      assert.deepEqual(store.st.cursor, { from: "companies/C/f5" });
      assert.deepEqual(patched(), names.slice(0, 5));

      // Run 3: enough time. f5, then wraps to f0..f4 (no token left there: only checked); the cycle is done.
      const lines = [];
      const n3 = await sweepDownloadTokens({ bucket: b, pageSize: 4, log: { info: (l) => lines.push(l), error: assert.fail }, store,
        deadline: ticking(1000) });
      assert.deepEqual(n3, { checked: 6, withToken: 1, removed: 1, keptByStorage: 0 });
      assert.equal(store.st.cursor, null);
      assert.deepEqual(patched(), names);
      assert.ok(files.every((f) => f.st.patches === 1), "every file patched exactly once over the 3 runs");
      assert.doesNotMatch(lines[0], /time budget used up/);

      // Run 4: a new cycle from the start.
      b.calls.length = 0;
      const n4 = await sweepDownloadTokens({ bucket: b, pageSize: 4, log: quiet, store, deadline: ticking(1000) });
      assert.equal(b.calls[0].startOffset, undefined);
      assert.equal(n4.checked, 6);
    });
  }
  test("the summary line says where the next run starts", async () => {
    const b = fakeBucket([fakeFile("x/a", {}), fakeFile("x/b", {})], true);
    const lines = [];
    await sweepDownloadTokens({ bucket: b, log: { info: (l) => lines.push(l), error: assert.fail }, store: memoryStore(),
      deadline: ticking(2) });
    assert.match(lines[0], /1 file\(s\) checked.*time budget used up: the next run starts at x\/b/);
  });
});

describe("D. the cursor doc in Firestore (emulator)", () => {
  let db, env;
  before(async () => {
    ({ db } = admin());
    env = await initializeTestEnvironment({
      projectId: PROJECT,
      firestore: { rules: rulesText("firestore.rules"), ...hostPort("FIRESTORE_EMULATOR_HOST") },
    });
  });
  after(async () => { if (env) await env.cleanup(); });

  test("firestoreStore saves and loads the cursor at ops/sweeps/jobs/{job}", async () => {
    const s = firestoreStore(db, "testStoreRoundTrip");
    assert.equal(s.ref.path, `${STATE_COLLECTION}/testStoreRoundTrip`);
    await s.save({ cid: "A", inner: { phase: "updates", key: "companies/A/hazards/h/updates/u" } }, { companies: 1 });
    assert.deepEqual(await s.load(), { cid: "A", inner: { phase: "updates", key: "companies/A/hazards/h/updates/u" } });
    const snap = await s.ref.get();
    assert.deepEqual(snap.data().lastRun, { companies: 1 });
    assert.ok(snap.data().updatedAt);
    await s.save(null, null);
    assert.equal(await s.load(), null);
    assert.equal(await firestoreStore(db, "testStoreNeverSaved").load(), null);
  });

  test("firestore.rules: no app user (signed in or not) reads, lists or writes the cursor docs", async () => {
    await firestoreStore(db, "testStoreRules").save({ from: "x" });
    const p = `${STATE_COLLECTION}/testStoreRules`;
    for (const ctx of [env.authenticatedContext("anyUser", { email_verified: true }), env.unauthenticatedContext()]) {
      const fs = ctx.firestore();
      await assert.rejects(getDoc(doc(fs, p)), /PERMISSION_DENIED|permission/i);
      await assert.rejects(getDocs(collection(fs, STATE_COLLECTION)), /PERMISSION_DENIED|permission/i);
      await assert.rejects(setDoc(doc(fs, p), { cursor: null }), /PERMISSION_DENIED|permission/i);
      await assert.rejects(setDoc(doc(fs, `${STATE_COLLECTION}/newJob`), { cursor: null }), /PERMISSION_DENIED|permission/i);
    }
  });
});

// Review round 4 (W): Cloud Storage lists the company folders in byte order of "companies/{cid}/", so "A-B" comes
// BEFORE "A" ('-' 0x2D < '/' 0x2F). The cursor must use that order, or a cycle that starts at "A-B" misses "A".
// A fake bucket: the folder list in Storage byte order (startOffset honored or, like the emulator, ignored), and
// copy / tag-file lists of `files` by prefix, paged.
function companyBucket(cids, files = [], honorsStart = true) {
  const calls = [];
  const prefixes = cids.map(companyKey).sort(); // ASCII ids: JS order = byte order
  return {
    calls,
    async getFiles(o) {
      calls.push(o);
      if (o.delimiter) return [[], null, { prefixes: prefixes.filter((p) => !honorsStart || !o.startOffset || p >= o.startOffset) }];
      const names = files.filter((n) => n.startsWith(o.prefix));
      const start = o.pageToken ? Number(o.pageToken) : 0;
      const page = names.slice(start, start + o.maxResults).map((name) => ({ name, metadata: {} }));
      return [page, start + o.maxResults < names.length ? { pageToken: String(start + o.maxResults) } : null, {}];
    },
  };
}
// A Firestore with no records (the catch-up then only lists copies).
const emptyQuery = () => { const q = { orderBy: () => q, startAt: () => q, endAt: () => q, async* stream() {} }; return q; };
const emptyDb = { collection: () => emptyQuery(), collectionGroup: () => emptyQuery(), doc: () => ({ get: async () => ({ exists: false }) }) };
// The companies a run worked on, in order (its first list call of each company).
const visited = (b, suffix) => b.calls.filter((o) => !o.delimiter && o.prefix.endsWith(suffix) && !o.pageToken)
  .map((o) => o.prefix.slice("companies/".length, -suffix.length));
const all = async (it) => { const out = []; for await (const x of it) out.push(x); return out; };

describe("E. company order = Storage order (round 4, ids A and A-B)", () => {
  const CIDS = ["A", "A-B", "B", "Z"];
  for (const honors of [true, false]) {
    const tag = honors ? "real Storage" : "emulator-like list";
    test(`cycleCompanies from A-B and from A: every company once (${tag})`, async () => {
      const b = companyBucket(CIDS, [], honors);
      assert.deepEqual(await all(companyIdsInBucket(b, 10)), ["A-B", "A", "B", "Z"]); // the listing order
      assert.deepEqual(await all(cycleCompanies(b, 10, "A-B")), ["A-B", "A", "B", "Z"]);
      assert.deepEqual(await all(cycleCompanies(b, 10, "A")), ["A", "B", "Z", "A-B"]);
      assert.deepEqual(await all(cycleCompanies(b, 10, "A-B", { skipFrom: true })), ["A", "B", "Z"]);
      assert.deepEqual(await all(cycleCompanies(b, 10, "A", { skipFrom: true })), ["B", "Z", "A-B"]);
      const st = b.calls.filter((o) => o.delimiter && o.startOffset).map((o) => o.startOffset);
      assert.ok(st.includes("companies/A-B/") && st.includes("companies/A/"), "startOffset is the folder key");
    });
    test(`catch-up and orphan cleanup resumed at A-B or at A visit every company once (${tag})`, async () => {
      for (const [cur, order] of [["A-B", ["A-B", "A", "B", "Z"]], ["A", ["A", "B", "Z", "A-B"]]]) {
        const b1 = companyBucket(CIDS, [], honors);
        const s1 = memoryStore({ cid: cur, inner: null });
        await catchUpAllCopies({ db: emptyDb, bucket: b1, log: quiet, store: s1, deadline: ticking(1000) });
        assert.deepEqual(visited(b1, "/hazards/"), order, "catch-up from " + cur);
        assert.equal(s1.st.cursor, null);
        const b2 = companyBucket(CIDS, [], honors);
        const s2 = memoryStore({ from: cur });
        await cleanupOrphanTagFiles({ db: emptyDb, bucket: b2, log: quiet, store: s2, deadline: ticking(1000) });
        assert.deepEqual(visited(b2, "/jobs/"), order, "orphans from " + cur);
        assert.equal(s2.st.cursor, null);
      }
    });
  }
  test("the Storage EMULATOR lists the folders the same way (ordT-b before ordT)", async () => {
    const { bucket } = admin();
    for (const c of ["ordT", "ordT-b"]) await bucket.file(`companies/${c}/misc/x`).save(Buffer.from("x"));
    const mine = (await all(companyIdsInBucket(bucket, 1000))).filter((c) => c === "ordT" || c === "ordT-b");
    assert.deepEqual(mine, ["ordT-b", "ordT"]);
    for (const from of ["ordT", "ordT-b"]) {
      const seen = (await all(cycleCompanies(bucket, 1000, from))).filter((c) => c === "ordT" || c === "ordT-b");
      assert.deepEqual(seen.sort(), ["ordT", "ordT-b"], "both visited from " + from);
    }
  });
});

describe("F. catch-up copy list: deadline inside the list, a company that cannot progress is skipped (round 4, S)", () => {
  // Company X has 5 copies (pageSize 1 = 5 pages of its hazards copy list); company Y has none.
  const copies = [1, 2, 3, 4, 5].map((i) => `companies/X/hazards/h${i}/tagfiles/j/u/f`);
  test("time runs out while listing the FIRST company of the run: error, skipped for this cycle, the others go on", async () => {
    const b = companyBucket(["X", "Y"], copies);
    const store = memoryStore();
    const errors = [];
    const log = { info() {}, warn() {}, debug() {}, error: (m) => errors.push(String(m)) };
    // checks: 1 = before X, 2 = list page 1, 3 = page 2: time up inside the list.
    const r1 = await catchUpAllCopies({ db: emptyDb, bucket: b, log, pageSize: 1, store, deadline: ticking(3) });
    assert.equal(b.calls.filter((o) => o.prefix === "companies/X/hazards/").length, 1, "the list stopped at the deadline");
    assert.deepEqual(store.st.cursor, { cid: "X", skip: true });
    assert.ok(errors.some((m) => /company X made no progress within one whole run/.test(m)));
    assert.ok(r1.next);
    b.calls.length = 0;
    await catchUpAllCopies({ db: emptyDb, bucket: b, log: quiet, pageSize: 1, store, deadline: ticking(1000) });
    assert.deepEqual(visited(b, "/hazards/"), ["Y"], "X left out for this cycle");
    assert.equal(store.st.cursor, null);
    b.calls.length = 0;
    await catchUpAllCopies({ db: emptyDb, bucket: b, log: quiet, pageSize: 1, store, deadline: ticking(1000) });
    assert.deepEqual(visited(b, "/hazards/"), ["X", "Y"], "next cycle: X again");
  });
  test("time runs out while listing a LATER company: no skip, the next run starts at that company", async () => {
    const b = companyBucket(["W", "X"], copies); // W first, no copies
    const store = memoryStore();
    const errors = [];
    const log = { info() {}, warn() {}, debug() {}, error: (m) => errors.push(String(m)) };
    // checks: 1 before W, 2-3 W's two lists, 4 before X, 5 X page 1, 6 X page 2: time up.
    await catchUpAllCopies({ db: emptyDb, bucket: b, log, pageSize: 1, store, deadline: ticking(6) });
    assert.deepEqual(store.st.cursor, { cid: "X", inner: { phase: "hazards", key: null } });
    assert.deepEqual(errors, []);
    b.calls.length = 0;
    await catchUpAllCopies({ db: emptyDb, bucket: b, log: quiet, pageSize: 1, store, deadline: ticking(1000) });
    assert.deepEqual(visited(b, "/hazards/"), ["X", "W"], "X first (resume), then the wrap-around to W");
    assert.equal(b.calls.filter((o) => o.prefix === "companies/X/hazards/").length, 5, "X's whole copy list read");
    assert.equal(store.st.cursor, null);
  });
});
