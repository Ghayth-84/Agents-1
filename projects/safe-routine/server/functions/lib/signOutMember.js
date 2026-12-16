"use strict";
// Lost-phone sign-out, step A3 (owner answer 5: "works at once"). Callable signOutMember, data {cid, uid}.
//   - caller: email verified, active member of cid working as owner (lib/callers.js);
//   - target: a member of cid (doc exists; turned-off members too), not the caller himself and not the company's main
//     owner (companies/{cid}.ownerUid); else permission-denied / not-found;
//   - a target who holds the role "owner" (main or extra role) only by the MAIN owner (owner decision 2, Dec 16 2026);
//     a second owner signs out non-owners only;
//   - revokes the target's refresh tokens (Auth: every device of that account must sign in again; this is for the whole
//     account, so also in other companies), then writes members/{uid}.signOutAt and an audit line in one transaction.
// signOutAt = the revoke time as Firebase Auth recorded it (tokensValidAfterTime), in WHOLE SECONDS since 1970, stored
// as decimal TEXT (e.g. "1765900000"). Why text: the member rule (10-company.rules memberFieldsOk) accepts signOutAt
// only as null or text up to 40 characters, and checks it again on every later owner edit of that person's details; a
// Timestamp would make those edits refused. Whole seconds: the same unit as request.auth.token.auth_time, so a rule can
// later refuse a token signed in before the sign-out with `request.auth.token.auth_time >= int(m.signOutAt)` (Firebase
// itself treats a token with auth_time < tokensValidAfterTime as revoked). Claude, technical.
// A member with no Auth account (e.g. imported, not signed in yet): nothing to revoke; signOutAt is still written.
const { HttpsError } = require("firebase-functions/v2/https");
const { verifiedCaller, checkCid, ownerMember, addAudit, holdsOwner, ID_RE } = require("./callers");

async function signOutMember(db, auth, { caller, data, nowMs = Date.now() }) {
  const { uid } = verifiedCaller(caller);
  const d = data || {};
  const cid = checkCid(d.cid);
  if (typeof d.uid !== "string" || !ID_RE.test(d.uid)) throw new HttpsError("invalid-argument", "Bad member id.");
  const target = d.uid;
  if (target === uid) throw new HttpsError("permission-denied", "You can't sign yourself out this way.");

  // Checks first (read only), so nothing is revoked for a refused call.
  const checkTarget = async (tx) => {
    const me = await ownerMember(tx, db, cid, uid);
    const [co, m] = await Promise.all([tx.get(db.doc(`companies/${cid}`)), tx.get(db.doc(`companies/${cid}/members/${target}`))]);
    if (co.exists && co.data().ownerUid === target) throw new HttpsError("permission-denied", "The company's main owner can't be signed out this way.");
    if (!m.exists) throw new HttpsError("not-found", "No such member.");
    if (holdsOwner(m.data()) && !(co.exists && co.data().ownerUid === uid)) {
      throw new HttpsError("permission-denied", "Only the company's main owner can sign out an owner.");
    }
    return { me, m: m.data() };
  };
  await db.runTransaction(checkTarget, { readOnly: true });

  let sec = Math.floor(nowMs / 1000);
  try {
    await auth.revokeRefreshTokens(target);
    const u = await auth.getUser(target);
    const t = Date.parse(u.tokensValidAfterTime);
    if (Number.isFinite(t)) sec = Math.floor(t / 1000);
  } catch (e) {
    if (!(e && e.code === "auth/user-not-found")) throw e;
  }
  const signOutAt = String(sec);
  await db.runTransaction(async (tx) => {
    const { me, m } = await checkTarget(tx);
    tx.update(db.doc(`companies/${cid}/members/${target}`), { signOutAt });
    addAudit(tx, db, cid, { by: me.name, byId: uid, type: "member", nowMs,
      what: `Signed out on every device (lost phone): ${typeof m.name === "string" ? m.name.slice(0, 100) : target}.` });
  });
  return { signedOut: true, signOutAt };
}

module.exports = { signOutMember };
