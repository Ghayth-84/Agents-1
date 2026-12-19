"use strict";
// Shared checks for the callable functions of step A3 (invites, lost-phone sign-out) and the audit-log line.
//   - signed in: request.auth with a uid; else "unauthenticated".
//   - email verified (owner answer 4, ROADMAP "App to server, steps A2-A5"): request.auth.token.email_verified must be
//     exactly true; else "permission-denied".
//   - owner: an ACTIVE member of the company whose ACTIVE role is "owner" (roleOf = projects_roleOf, the same test as
//     isOwner(cid) in 05-helpers.rules: SR15, an owner working in another role has no owner power); else
//     "permission-denied" (also for a company that does not exist, so a call never tells which company ids exist).
const { HttpsError } = require("firebase-functions/v2/https");
const { roleOf } = require("./access");

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// The roles an invite may give: every app role (05-helpers.rules allRoles()) except "owner" (owner answer (c), Dec 16
// 2026) and "solo" (owner's technical decision, Dec 16 2026: a Solo is a one-person company made by the operator tool).
// There is no "manager" role yet.
const INVITE_ROLES = ["dispatcher", "supervisor", "technician", "accountant"];

// The member holds the role "owner" (main role or an extra role): holdsRole(m, 'owner') in 05-helpers.rules.
const holdsOwner = (m) => m != null && (m.role === "owner" || (Array.isArray(m.roles) && m.roles.includes("owner")));

// The caller's IP for the failure counters (review W5). NOT the left-most X-Forwarded-For entry (the client can write
// it). The RIGHT-most entry is the one the last proxy (Google's front end) added; else the socket address. Which hop
// that really is on Cloud Functions / Cloud Run must be checked on a real project (README "check on real Firebase").
function clientIp(rawRequest) {
  const r = rawRequest || {};
  const h = r.headers && r.headers["x-forwarded-for"];
  const xff = Array.isArray(h) ? h.join(",") : h;
  if (typeof xff === "string") {
    const parts = xff.split(",").map((x) => x.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1].slice(0, 100);
  }
  return typeof r.ip === "string" ? r.ip.slice(0, 100) : "";
}

// auth = request.auth of a callable (or null). Returns { uid, token }.
function verifiedCaller(auth) {
  if (!auth || typeof auth.uid !== "string" || auth.uid === "") throw new HttpsError("unauthenticated", "Sign in first.");
  const token = auth.token || {};
  if (token.email_verified !== true) throw new HttpsError("permission-denied", "Verify your email first.");
  return { uid: auth.uid, token };
}

function checkCid(cid) {
  if (typeof cid !== "string" || !ID_RE.test(cid)) throw new HttpsError("invalid-argument", "Bad company id.");
  return cid;
}
// Trimmed, lower-case email, or invalid-argument.
function cleanEmail(email) {
  if (typeof email !== "string") throw new HttpsError("invalid-argument", "Bad email.");
  const e = email.trim().toLowerCase();
  if (e.length > 254 || !EMAIL_RE.test(e)) throw new HttpsError("invalid-argument", "Bad email.");
  return e;
}
// Trimmed name, 1-100 characters (the member rule: name max 100, 10-company.rules memberFieldsOk), no control characters.
function cleanName(name) {
  if (typeof name !== "string") throw new HttpsError("invalid-argument", "Bad name.");
  const n = name.trim();
  // eslint-disable-next-line no-control-regex
  if (n.length < 1 || n.length > 100 || /[\u0000-\u001f\u007f]/.test(n)) throw new HttpsError("invalid-argument", "Bad name.");
  return n;
}

// Reads the caller's member doc in the transaction; returns its data when the caller works as owner, else throws.
// token = the caller's verified ID token claims (verifiedCaller). An owner signed out on every device ("lost phone",
// signOutMember / setMemberState: members/{uid}.signOutAt) is refused with a token from before that sign-out, as the
// rules refuse it (authFresh: auth_time >= int(signOutAt)). Callables do not check token revocation themselves, so
// without this an old token kept working here for up to 1 hour. A token with no auth_time counts as old.
// Refused: permission-denied with details {reason: "signedOut"} ("Sign in again.").
function signedOutBefore(m, token) {
  const so = m && m.signOutAt;
  if (so == null || so === "") return false;
  const at = Number(token && token.auth_time), cut = Number.parseInt(String(so), 10);
  if (!Number.isFinite(cut)) return true; // a bad mark never lets an old token through
  return !(Number.isFinite(at) && at >= cut);
}
async function ownerMember(tx, db, cid, uid, token) {
  const snap = await tx.get(db.doc(`companies/${cid}/members/${uid}`));
  if (!snap.exists || roleOf(snap.data()) !== "owner") {
    throw new HttpsError("permission-denied", "Only an owner can do this.");
  }
  if (signedOutBefore(snap.data(), token)) {
    throw new HttpsError("permission-denied", "You were signed out on every device. Sign in again.", { reason: "signedOut" });
  }
  return snap.data();
}

// One audit-log line (companies/{cid}/auditlog, the app's record shape: at, by, byId, type, what - DATA-MODEL.md;
// auditAdd, src/js/11-calendar-teams/01-scheduling-rules-save.js:290). at = the SERVER's clock as ISO text, like the
// app's `now()` (the Audit log screen sorts and shows that text). Never a code, a code hash or a password.
function addAudit(tx, db, cid, { by, byId, type, what, nowMs }) {
  const ref = db.collection(`companies/${cid}/auditlog`).doc();
  tx.create(ref, {
    at: new Date(nowMs).toISOString(),
    by: typeof by === "string" ? by.slice(0, 100) : "",
    byId: byId == null ? null : String(byId),
    type,
    what: String(what).slice(0, 500),
  });
  return ref.id;
}

module.exports = { ID_RE, INVITE_ROLES, holdsOwner, clientIp, verifiedCaller, checkCid, cleanEmail, cleanName, ownerMember, signedOutBefore, addAudit };
