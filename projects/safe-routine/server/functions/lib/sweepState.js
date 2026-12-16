"use strict";
// Daily jobs (token sweep, orphan cleanup, copy catch-up): a TIME BUDGET and a RESUME CURSOR (review round 3, W1/W2).
// A scheduled 2nd-gen function is stopped at 540 s. Each job stops by itself when its budget is used up (default 480 s,
// so there is time left to save), saves where it stopped, and the next run starts there. When a run reaches the end
// of the list it wraps around to the start and stops where it began (one full "cycle"), then the cursor is cleared.
//
// Where the cursor is kept: Firestore doc ops/sweeps/jobs/{jobName}. NOT under companies/: firestore.rules has no
// "allow" for ops/..., so the default rule (match /{document=**} { allow read, write: if false; }) refuses every app
// read and write. Only the Admin SDK (rules do not apply) uses it. functions/test/sweepState.test.js checks the refusal.

const { FieldValue } = require("firebase-admin/firestore");

const STATE_COLLECTION = "ops/sweeps/jobs";
const DEFAULT_BUDGET_MS = 480 * 1000;

// now: the clock (tests pass a fake one). timeUp() is true once budgetMs have passed since makeDeadline was called.
function makeDeadline({ now = Date.now, budgetMs = DEFAULT_BUDGET_MS } = {}) {
  const end = now() + budgetMs;
  return { timeUp: () => now() >= end };
}
const NEVER = { timeUp: () => false };

// The cursor store of one job in Firestore. load() -> cursor or null; save(cursor or null, summary).
function firestoreStore(db, jobName) {
  const ref = db.collection(STATE_COLLECTION).doc(jobName);
  return {
    ref,
    async load() {
      const s = await ref.get();
      return s.exists ? (s.data().cursor || null) : null;
    },
    async save(cursor, summary) {
      await ref.set({ cursor: cursor || null, lastRun: summary || null, updatedAt: FieldValue.serverTimestamp() });
    },
  };
}

// The same in memory (tests, manual runs).
function memoryStore(initial = null) {
  const st = { cursor: initial, saves: 0, lastRun: null };
  return {
    st,
    async load() { return st.cursor; },
    async save(cursor, summary) { st.cursor = cursor || null; st.lastRun = summary || null; st.saves += 1; },
  };
}

// One cycle over a sorted list of keys, starting at `from`.
// list(startKey): async iterable of items in ascending key order, starting at startKey or later (it MAY also give
// earlier items: Storage emulator ignores startOffset; they are skipped here). key(item): the item's key (a string).
// Pass 1: from `from` to the end (`from` itself is left out when skipFrom). Pass 2 (wrap): from the start up to, not
// including, `from`. from == null: one pass from the start.
async function* cycleFrom(list, from, { skipFrom = false, key = (x) => x } = {}) {
  const hasFrom = typeof from === "string" && from !== "";
  for await (const item of list(hasFrom ? from : null)) {
    const k = key(item);
    if (hasFrom && (k < from || (skipFrom && k === from))) continue;
    yield item;
  }
  if (!hasFrom) return;
  for await (const item of list(null)) {
    if (key(item) >= from) break;
    yield item;
  }
}

module.exports = { STATE_COLLECTION, DEFAULT_BUDGET_MS, makeDeadline, NEVER, firestoreStore, memoryStore, cycleFrom };
