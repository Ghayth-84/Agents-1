"use strict";
// A simple failure counter for redeemInvite (step A3): failed tries per email and per IP address, in fixed one-hour
// windows. Docs: ops/rateLimits/redeem/{key} = { count, windowStartMs, kind }, key = SHA-256 of "email:<email>" or
// "ip:<ip>" (the raw email / IP is not stored). The app cannot read or write ops/** (no rule allows it:
// 90-deny-all.rules). Claude, technical (owner asked "e.g. 10 failures per hour").
//   - email: 10 failures per hour, then "resource-exhausted" for the rest of that hour.
//   - IP: 30 failures per hour (higher: several people of one office can share one IP).
// A failure = a code that is not found, used, expired or for another email. A refused call (over the limit) is not
// counted again, so the window ends one hour after its first failure.
const { sha256Hex } = require("./inviteCode");

const WINDOW_MS = 60 * 60 * 1000;
const LIMITS = { email: 10, ip: 30 };

const keyOf = (kind, value) => sha256Hex(`${kind}:${value}`);
const refOf = (db, kind, value) => db.doc(`ops/rateLimits/redeem/${keyOf(kind, value)}`);

// The counters to use for one call: [{kind, value}] (an empty IP is skipped).
function subjects(email, ip) {
  const out = [{ kind: "email", value: email }];
  if (typeof ip === "string" && ip !== "") out.push({ kind: "ip", value: ip });
  return out;
}

// true when any counter is at its limit in the current window.
async function overLimit(db, email, ip, nowMs, limits = LIMITS) {
  const snaps = await Promise.all(subjects(email, ip).map((s) => refOf(db, s.kind, s.value).get()));
  return subjects(email, ip).some((s, i) => {
    const d = snaps[i].exists ? snaps[i].data() : null;
    return d != null && nowMs - d.windowStartMs < WINDOW_MS && d.count >= limits[s.kind];
  });
}

// Count one failure on each counter (a transaction each, so two failures at the same moment both count).
async function recordFailure(db, email, ip, nowMs) {
  await Promise.all(subjects(email, ip).map((s) => db.runTransaction(async (tx) => {
    const ref = refOf(db, s.kind, s.value);
    const snap = await tx.get(ref);
    const d = snap.exists ? snap.data() : null;
    if (d == null || !(nowMs - d.windowStartMs < WINDOW_MS)) tx.set(ref, { kind: s.kind, count: 1, windowStartMs: nowMs });
    else tx.update(ref, { count: d.count + 1 });
  })));
}

module.exports = { WINDOW_MS, LIMITS, overLimit, recordFailure, keyOf };
