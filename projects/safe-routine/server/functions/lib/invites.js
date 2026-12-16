"use strict";
// Invite codes, step A3 (A2-A5-PLAN "Owner answers" 2-4, 13; ROADMAP "App to server, steps A2-A5"; owner answer (c),
// Dec 16 2026: an invite never gives the owner role). Callables: createInvite, redeemInvite, cancelInvite, listInvites.
//
// Where: top-level invites/{inviteId} (random id). The app cannot read or write it: no rule matches it, so
// 90-deny-all.rules refuses it. Fields: codeHash (SHA-256 hex, lib/inviteCode.js; never the code), cid, email
// (lower case), name, role, status ("open" | "used" | "canceled"), createdAt, expiresAt (Firestore Timestamps),
// createdById, createdBy; when used: usedAt, usedByUid; when canceled: canceledAt, canceledById.
//
// Error codes are the ones the app maps (src/server/js/late/03-auth-ui.js redeemMsg / createMsg):
//   redeemInvite: not-found (no such code), failed-precondition (used, canceled or expired), permission-denied (another
//   email), already-exists (an account with this email exists: sign in), invalid-argument (bad form),
//   resource-exhausted (too many failed tries).
//   createInvite: permission-denied (not an owner working as owner, or email not verified), already-exists (already a
//   member of this company, or an open invite for this email), invalid-argument, resource-exhausted (50 open invites).
// Audit lines (companies/{cid}/auditlog, read by the owner only, 80-roles.rules) name the person, the email and the role;
// never a code, a code hash or a password.
const { HttpsError } = require("firebase-functions/v2/https");
const { Timestamp, FieldValue } = require("firebase-admin/firestore");
const { newCode, formatCode, normalizeCode, codeHash } = require("./inviteCode");
const { INVITE_ROLES, verifiedCaller, checkCid, cleanEmail, cleanName, ownerMember, addAudit, ID_RE } = require("./callers");
const rate = require("./rateLimit");

const INVITE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_OPEN = 50; // open (not used, not canceled, not expired) invites per company
const MIN_PW = 10, MAX_PW = 128; // owner answer 13; the app's form allows at most 128

const invitesCol = (db) => db.collection("invites");
const isOpen = (d, nowMs) => d.status === "open" && d.expiresAt.toMillis() > nowMs;

// ---- createInvite ----
// data {cid, email, name, role} -> {code, expiresAt (ISO)}. The code is returned ONCE and never stored.
async function createInvite(db, auth, { caller, data, nowMs = Date.now() }) {
  const { uid } = verifiedCaller(caller);
  const d = data || {};
  const cid = checkCid(d.cid);
  const email = cleanEmail(d.email);
  const name = cleanName(d.name);
  if (typeof d.role !== "string" || !INVITE_ROLES.includes(d.role)) {
    throw new HttpsError("invalid-argument", "Bad role (an invite never gives the owner role).");
  }
  const role = d.role;

  // Already a member of THIS company (by the Auth account of that email). An account in another company is not
  // refused here (that would tell the owner the person uses SafeRoutine elsewhere); see the report.
  const existingUid = await uidByEmail(auth, email);

  const raw = newCode();
  const hash = codeHash(raw);
  const expiresMs = nowMs + INVITE_DAYS * DAY_MS;
  const ref = invitesCol(db).doc();
  await db.runTransaction(async (tx) => {
    const me = await ownerMember(tx, db, cid, uid);
    if (existingUid != null) {
      const m = await tx.get(db.doc(`companies/${cid}/members/${existingUid}`));
      if (m.exists) throw new HttpsError("already-exists", "This person is already in the company.");
    }
    const open = await tx.get(invitesCol(db).where("cid", "==", cid).where("status", "==", "open"));
    const live = open.docs.map((s) => s.data()).filter((x) => isOpen(x, nowMs));
    if (live.some((x) => x.email === email)) throw new HttpsError("already-exists", "There is an open invite for this email.");
    if (live.length >= MAX_OPEN) throw new HttpsError("resource-exhausted", `At most ${MAX_OPEN} open invites per company.`);
    tx.create(ref, {
      codeHash: hash, cid, email, name, role, status: "open",
      createdAt: Timestamp.fromMillis(nowMs), expiresAt: Timestamp.fromMillis(expiresMs),
      createdById: uid, createdBy: typeof me.name === "string" ? me.name.slice(0, 100) : "",
    });
    addAudit(tx, db, cid, { by: me.name, byId: uid, type: "invite", nowMs,
      what: `Invite made: ${name} (${email}) as ${role}, valid ${INVITE_DAYS} days. Invite ${ref.id}.` });
  });
  return { code: formatCode(raw), expiresAt: new Date(expiresMs).toISOString(), inviteId: ref.id };
}

async function uidByEmail(auth, email) {
  try {
    return (await auth.getUserByEmail(email)).uid;
  } catch (e) {
    if (e && e.code === "auth/user-not-found") return null;
    throw e;
  }
}

// ---- redeemInvite ----
// data {code, email, name, password}; no sign-in. Makes the Auth account (email not verified; the app sends the
// verify email after signing in, 03-auth-ui.js SRS.justRedeemed) and, in ONE transaction, the member doc, its roleLog
// "create" entry, private/main, userCompanies, the invite marked used, and the audit line. Returns {ok: true}.
// ip: the caller's address for the failure counter (lib/rateLimit.js); may be "".
async function redeemInvite(db, auth, { data, ip = "", nowMs = Date.now(), log = console }) {
  const d = data || {};
  if (typeof d.code !== "string" || d.code.length > 200) throw new HttpsError("invalid-argument", "Bad code.");
  const email = cleanEmail(d.email);
  const name = cleanName(d.name);
  if (typeof d.password !== "string" || d.password.length < MIN_PW || d.password.length > MAX_PW) {
    throw new HttpsError("invalid-argument", `The password needs ${MIN_PW}-${MAX_PW} characters.`);
  }
  if (await rate.overLimit(db, email, ip, nowMs)) {
    throw new HttpsError("resource-exhausted", "Too many tries. Wait a while, then try again.");
  }
  const fail = async (code, text) => {
    await rate.recordFailure(db, email, ip, nowMs);
    return new HttpsError(code, text);
  };

  // 1. The invite (read outside a transaction first, so no account is made for a bad code).
  const raw = normalizeCode(d.code);
  if (raw == null) throw await fail("not-found", "This invite code is not valid.");
  const hash = codeHash(raw);
  const found = await invitesCol(db).where("codeHash", "==", hash).limit(2).get();
  if (found.empty) throw await fail("not-found", "This invite code is not valid.");
  const inviteRef = found.docs[0].ref;
  const why = inviteProblem(found.docs[0].data(), email, nowMs);
  if (why) throw await fail(why.code, why.text);

  // 2. The Auth account. An account with this email already: the person signs in (not counted as a failed try).
  if ((await uidByEmail(auth, email)) != null) throw new HttpsError("already-exists", "An account with this email exists.");
  let user;
  try {
    user = await auth.createUser({ email, password: d.password, displayName: name, emailVerified: false });
  } catch (e) {
    if (e && e.code === "auth/email-already-exists") throw new HttpsError("already-exists", "An account with this email exists.");
    if (e && (e.code === "auth/invalid-password" || e.code === "auth/invalid-email" || e.code === "auth/invalid-display-name")) {
      throw new HttpsError("invalid-argument", "The server did not accept the form.");
    }
    throw e;
  }
  const uid = user.uid;

  // 3. Everything else in ONE transaction, with the invite checked again: of two redeems of one code only one wins.
  try {
    await db.runTransaction(async (tx) => {
      const inv = await tx.get(inviteRef);
      if (!inv.exists) throw new HttpsError("not-found", "This invite code is not valid.");
      const v = inv.data();
      const p = inviteProblem(v, email, nowMs);
      if (p) throw new HttpsError(p.code, p.text);
      const memberRef = db.doc(`companies/${v.cid}/members/${uid}`);
      const ucRef = db.doc(`userCompanies/${uid}`);
      const [m, uc] = await Promise.all([tx.get(memberRef), tx.get(ucRef)]);
      if (m.exists) throw new HttpsError("already-exists", "This account is already a member.");
      const logRef = memberRef.collection("roleLog").doc();
      const nowIso = new Date(nowMs).toISOString();
      // Member doc: public fields only (publicMemberFields, 05-helpers.rules), shapes of memberShapeOk (10-company.rules).
      tx.create(memberRef, { name, role: v.role, active: true, createdAt: nowIso, roleLogId: logRef.id });
      // roleLog "create" entry (roleLogOk shape: at, byId, role, change). byId = the owner who made the invite.
      tx.create(logRef, { at: FieldValue.serverTimestamp(), byId: v.createdById, role: v.role, change: "create" });
      // Personal details (privateMemberFields): the login email only. Never the code.
      tx.create(memberRef.collection("private").doc("main"), { email });
      // userCompanies (DATA-MODEL: companies: {<cid>: {role, active}}); keeps other companies if the doc exists.
      const companies = Object.assign({}, uc.exists && uc.data().companies && typeof uc.data().companies === "object"
        ? uc.data().companies : {}, { [v.cid]: { role: v.role, active: true } });
      tx.set(ucRef, { companies }, { merge: true });
      tx.update(inviteRef, { status: "used", usedAt: Timestamp.fromMillis(nowMs), usedByUid: uid });
      addAudit(tx, db, v.cid, { by: name, byId: uid, type: "invite", nowMs,
        what: `Invite used: ${name} (${email}) joined as ${v.role}. Invite ${inviteRef.id}.` });
    });
  } catch (e) {
    // No half-made person: the account made above goes again (the person may try the code again).
    try { await auth.deleteUser(uid); } catch (e2) { log.error("redeemInvite: could not delete the new account after a failed save", { uid, err: String(e2) }); }
    if (e instanceof HttpsError) {
      if (["not-found", "failed-precondition", "permission-denied"].includes(e.code)) await rate.recordFailure(db, email, ip, nowMs);
      throw e;
    }
    throw e;
  }
  return { ok: true };
}

// The problem with an invite for this email now, or null.
function inviteProblem(v, email, nowMs) {
  if (v.status !== "open") return { code: "failed-precondition", text: "This invite was already used or canceled." };
  if (!(v.expiresAt && v.expiresAt.toMillis() > nowMs)) return { code: "failed-precondition", text: "This invite has expired." };
  if (v.email !== email) return { code: "permission-denied", text: "This invite is for another email address." };
  return null;
}

// ---- cancelInvite ----
// data {cid, inviteId} -> {canceled: true}. Owner (working as owner) of that company only.
async function cancelInvite(db, { caller, data, nowMs = Date.now() }) {
  const { uid } = verifiedCaller(caller);
  const d = data || {};
  const cid = checkCid(d.cid);
  if (typeof d.inviteId !== "string" || !ID_RE.test(d.inviteId)) throw new HttpsError("invalid-argument", "Bad invite id.");
  const ref = invitesCol(db).doc(d.inviteId);
  await db.runTransaction(async (tx) => {
    const me = await ownerMember(tx, db, cid, uid);
    const s = await tx.get(ref);
    // An invite of another company answers the same as a missing one.
    if (!s.exists || s.data().cid !== cid) throw new HttpsError("not-found", "No such invite.");
    const v = s.data();
    if (v.status !== "open") throw new HttpsError("failed-precondition", "This invite was already used or canceled.");
    tx.update(ref, { status: "canceled", canceledAt: Timestamp.fromMillis(nowMs), canceledById: uid });
    addAudit(tx, db, cid, { by: me.name, byId: uid, type: "invite", nowMs,
      what: `Invite canceled: ${v.name} (${v.email}) as ${v.role}. Invite ${ref.id}.` });
  });
  return { canceled: true };
}

// ---- listInvites ----
// data {cid} -> {invites: [{id, email, name, role, status, createdAt, expiresAt, createdById, createdBy, usedAt,
// usedByUid, canceledAt}]}, newest first, at most 200. status "expired" = open but past its time. Never the code hash.
async function listInvites(db, { caller, data, nowMs = Date.now() }) {
  const { uid } = verifiedCaller(caller);
  const cid = checkCid((data || {}).cid);
  await db.runTransaction(async (tx) => { await ownerMember(tx, db, cid, uid); }, { readOnly: true });
  const snap = await invitesCol(db).where("cid", "==", cid).get();
  const iso = (t) => (t && typeof t.toMillis === "function" ? new Date(t.toMillis()).toISOString() : null);
  const invites = snap.docs.map((s) => {
    const v = s.data();
    return {
      id: s.id, email: v.email, name: v.name, role: v.role,
      status: v.status === "open" && !isOpen(v, nowMs) ? "expired" : v.status,
      createdAt: iso(v.createdAt), expiresAt: iso(v.expiresAt), createdById: v.createdById || null, createdBy: v.createdBy || "",
      usedAt: iso(v.usedAt), usedByUid: v.usedByUid || null, canceledAt: iso(v.canceledAt),
    };
  }).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 200);
  return { invites };
}

module.exports = { createInvite, redeemInvite, cancelInvite, listInvites, INVITE_DAYS, MAX_OPEN, MIN_PW };
