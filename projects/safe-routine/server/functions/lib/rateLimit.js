"use strict";
// Failure counters for redeemInvite (step A3; fix round 1 W4, W5, W6). Fixed one-hour windows.
// Docs: ops/rateLimits/redeem/{key} = { kind, count, windowStartMs, expireAt }, key = SHA-256 of "email:<email>" or
// "ip:<ip>" (the raw email / IP is not stored). expireAt = last write + 2 days: a Firestore TTL policy on the
// collection group "redeem", field "expireAt", deletes old counters (must be set on the real project, README).
// The app cannot read or write ops/** (no rule allows it: 90-deny-all.rules).
//
// What counts (review W4, so nobody can lock another person out by typing junk codes with his email):
//   - a code that matches NO invite: counts only for the IP;
//   - a REAL invite's code with the wrong email, or a used / canceled / expired invite: counts for the IP and the
//     typed email.
// What is refused: a try that would FAIL, while the IP (30) or the email (10) is over its limit, gets
// "resource-exhausted" instead of its real answer (no more information for a guesser). A correct, usable code with
// its own email is never refused by a counter (Claude, technical: the codes have 140 bits, so guessing one is not the
// risk; refusing good codes would let anyone behind the same IP, or anyone who knows the email, block a real person).
// The read, the decision and the count happen in the caller's Firestore transaction (W6).
const { Timestamp } = require("firebase-admin/firestore");
const { sha256Hex } = require("./inviteCode");

const WINDOW_MS = 60 * 60 * 1000;
const TTL_MS = 2 * 24 * 60 * 60 * 1000;
const LIMITS = { email: 10, ip: 30 };
const COLLECTION = "ops/rateLimits/redeem";

const keyOf = (kind, value) => sha256Hex(`${kind}:${value}`);

// A call with no IP at all (should not happen behind Google's front end) is counted under one shared IP key (fix
// round 2): unknown-code guesses are still counted. Sharing it only changes which error message a FAILING try
// gets; a correct code always works.
const NO_IP = "(no ip)";
// The counters of one call, read in the transaction tx: [{kind, ref, data|null}].
async function read(tx, db, email, ip) {
  const subs = [{ kind: "email", value: email }, { kind: "ip", value: typeof ip === "string" && ip !== "" ? ip : NO_IP }];
  const out = subs.map((s) => ({ kind: s.kind, ref: db.collection(COLLECTION).doc(keyOf(s.kind, s.value)) }));
  const snaps = await Promise.all(out.map((c) => tx.get(c.ref)));
  out.forEach((c, i) => { c.data = snaps[i].exists ? snaps[i].data() : null; });
  return out;
}
const live = (c, nowMs) => c.data != null && nowMs - c.data.windowStartMs < WINDOW_MS;
// true when any counter is at its limit in its current window.
function over(counters, nowMs, limits = LIMITS) {
  return counters.some((c) => live(c, nowMs) && c.data.count >= limits[c.kind]);
}
// Count one failure (writes in tx). countEmail false: only the IP counter.
function bump(tx, counters, { countEmail }, nowMs) {
  const expireAt = Timestamp.fromMillis(nowMs + TTL_MS);
  for (const c of counters) {
    if (c.kind === "email" && !countEmail) continue;
    if (live(c, nowMs)) tx.update(c.ref, { count: c.data.count + 1, expireAt });
    else tx.set(c.ref, { kind: c.kind, count: 1, windowStartMs: nowMs, expireAt });
  }
}

module.exports = { WINDOW_MS, TTL_MS, LIMITS, COLLECTION, NO_IP, keyOf, read, over, bump };
