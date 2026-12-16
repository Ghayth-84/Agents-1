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
    for (const ctx of [env.authenticatedContext("anyUser"), env.unauthenticatedContext()]) {
      const fs = ctx.firestore();
      await assert.rejects(getDoc(doc(fs, p)), /PERMISSION_DENIED|permission/i);
      await assert.rejects(getDocs(collection(fs, STATE_COLLECTION)), /PERMISSION_DENIED|permission/i);
      await assert.rejects(setDoc(doc(fs, p), { cursor: null }), /PERMISSION_DENIED|permission/i);
      await assert.rejects(setDoc(doc(fs, `${STATE_COLLECTION}/newJob`), { cursor: null }), /PERMISSION_DENIED|permission/i);
    }
  });
});
