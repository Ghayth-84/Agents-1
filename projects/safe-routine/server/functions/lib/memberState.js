"use strict";
// Pause / Resume / Remove a worker (owner decisions, ROADMAP "Removing a worker", Dec 19 2026).
// Callable setMemberState, data {cid, uid, action: "pause" | "resume" | "remove"}.
//   - caller: exactly as signOutMember (lib/callers.js): email verified, active member of cid working as owner; not
//     himself; never the company's main owner (companies/{cid}.ownerUid); a member who holds the role "owner" (main or
//     extra role) only by the MAIN owner. Else permission-denied; no such member: not-found.
//   - "pause" (leave, vacation, suspension): active false, memberState "paused". The owner can "resume" (no code).
//   - "remove" (he left the company): active false, memberState "left". Coming back needs a NEW invite code
//     (lib/invites.js re-activates the SAME uid, so his old records stay connected). A removed member is never resumed.
//   - "resume": only from "paused" (or an old turned-off member with no memberState, e.g. turned off before this step):
//     active true, memberState removed. signOutAt stays (his old tokens stay refused; he signs in again).
//   - pause and remove sign him out on every device at once, the same way as signOutMember: revokeRefreshTokens, then
//     members/{uid}.signOutAt (the rules refuse an older token: authFresh / st_authFresh).
//   - userCompanies/{uid}.companies[cid] follows: {role, active: false, state: "paused" | "left", at, name (the company
//     name, for the screen on his phone)} or, on resume, {role, active: true}. The boot then no longer opens that company
//     (src/server/js/late/01-boot.js) and the phone deletes the app's own saved data of that company and person.
//   - every action writes an audit line (companies/{cid}/auditlog, add-only: who, whom, when). History is never deleted:
//     the member doc stays, with his name, so old records keep showing it.
// Member doc fields written here (server-only, 10-company.rules memberServerFields): memberState ("paused" | "left"),
// memberStateAt (ISO text, server clock), memberStateBy (the owner's uid). Claude, technical.
// Errors (the app maps them, src/server/js/late/07-member-state.js): invalid-argument, permission-denied, not-found,
// failed-precondition with details.reason: "paused" (already paused), "left" (removed: resume / pause refused, and a
// second remove), "active" (resume of a member who is not paused).
const { HttpsError } = require("firebase-functions/v2/https");
const { FieldValue } = require("firebase-admin/firestore");
const { verifiedCaller, checkCid, ownerMember, addAudit, holdsOwner, ID_RE } = require("./callers");

const ACTIONS = ["pause", "resume", "remove"];
const nameOf = (m, dflt) => (typeof m.name === "string" && m.name ? m.name.slice(0, 100) : dflt);

// The state check for one action on member data m. Returns null (allowed) or throws failed-precondition.
function stateProblem(action, m) {
  const st = m.memberState;
  if (st === "left") {
    throw new HttpsError("failed-precondition", action === "remove" ? "This person was already removed." :
      "This person was removed. A new invite code is needed to come back.", { reason: "left" });
  }
  if (action === "pause" && st === "paused") throw new HttpsError("failed-precondition", "This person is already paused.", { reason: "paused" });
  if (action === "resume" && st !== "paused" && m.active === true) {
    throw new HttpsError("failed-precondition", "This person is not paused.", { reason: "active" });
  }
  return null;
}

async function setMemberState(db, auth, { caller, data, nowMs = Date.now() }) {
  const { uid } = verifiedCaller(caller);
  const d = data || {};
  const cid = checkCid(d.cid);
  if (typeof d.uid !== "string" || !ID_RE.test(d.uid)) throw new HttpsError("invalid-argument", "Bad member id.");
  if (typeof d.action !== "string" || !ACTIONS.includes(d.action)) throw new HttpsError("invalid-argument", "Bad action.");
  const target = d.uid, action = d.action;
  if (target === uid) throw new HttpsError("permission-denied", "You can't pause or remove yourself.");

  // Checks first (read only), so nothing is revoked for a refused call. Repeated inside the write transaction.
  const checkTarget = async (tx) => {
    const me = await ownerMember(tx, db, cid, uid);
    const [co, m] = await Promise.all([tx.get(db.doc(`companies/${cid}`)), tx.get(db.doc(`companies/${cid}/members/${target}`))]);
    if (co.exists && co.data().ownerUid === target) throw new HttpsError("permission-denied", "The company's main owner can't be paused or removed.");
    if (!m.exists) throw new HttpsError("not-found", "No such member.");
    if (holdsOwner(m.data()) && !(co.exists && co.data().ownerUid === uid)) {
      throw new HttpsError("permission-denied", "Only the company's main owner can pause or remove an owner.");
    }
    stateProblem(action, m.data());
    return { me, m: m.data(), coName: co.exists && typeof co.data().name === "string" ? co.data().name.slice(0, 100) : "" };
  };
  await db.runTransaction(checkTarget, { readOnly: true });

  // pause / remove: sign out on every device first (as signOutMember). A member with no Auth account: nothing to revoke.
  let signOutAt = null;
  if (action !== "resume") {
    let sec = Math.floor(nowMs / 1000);
    try {
      await auth.revokeRefreshTokens(target);
      const u = await auth.getUser(target);
      const t = Date.parse(u.tokensValidAfterTime);
      if (Number.isFinite(t)) sec = Math.floor(t / 1000);
    } catch (e) {
      if (!(e && e.code === "auth/user-not-found")) throw e;
    }
    signOutAt = String(sec);
  }

  const at = new Date(nowMs).toISOString();
  const state = action === "pause" ? "paused" : action === "remove" ? "left" : null;
  await db.runTransaction(async (tx) => {
    const ucRef = db.doc(`userCompanies/${target}`);
    const { me, m, coName } = await checkTarget(tx);
    const uc = await tx.get(ucRef);
    const memberRef = db.doc(`companies/${cid}/members/${target}`);
    const who = nameOf(m, target);
    if (state) {
      tx.update(memberRef, { active: false, memberState: state, memberStateAt: at, memberStateBy: uid, signOutAt });
    } else {
      const patch = { active: true, memberState: FieldValue.delete(), memberStateAt: FieldValue.delete(), memberStateBy: FieldValue.delete() };
      // As the app's Team form when a person is turned back on (src/js/05-equipment.js "Turning an account back on").
      if (m.setupDuplicateOf != null) patch.setupDuplicateOf = null;
      tx.update(memberRef, patch);
    }
    // userCompanies: this company's entry replaced; other companies kept (mergeFields: the whole companies map is written).
    const old = uc.exists && uc.data().companies && typeof uc.data().companies === "object" ? uc.data().companies : {};
    const entry = state ? { role: m.role, active: false, state, at, name: coName } : { role: m.role, active: true };
    tx.set(ucRef, { companies: Object.assign({}, old, { [cid]: entry }) }, { mergeFields: ["companies"] });
    const what = action === "pause" ? `Paused (access stopped, signed out on every device): ${who}.`
      : action === "remove" ? `Removed from the company (access stopped, signed out on every device; coming back needs a new invite code): ${who}.`
      : `Resumed (access back on): ${who}.`;
    addAudit(tx, db, cid, { by: me.name, byId: uid, type: "member", nowMs, what });
  });
  return state ? { ok: true, state, signOutAt } : { ok: true, state: "active" };
}

module.exports = { setMemberState, ACTIONS };
