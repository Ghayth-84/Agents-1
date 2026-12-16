"use strict";
// Invite codes, step A3 (A2-A5-PLAN "Owner answers" 2-4, 13; ROADMAP "App to server, steps A2-A5"; owner answer (c),
// Dec 16 2026: an invite never gives the owner role; owner decisions of Dec 16 2026 after the A3 part 2 review: an
// existing account joins signed in, the typed name is kept with the owner's name for him to confirm, no "solo" invite).
// Callables: createInvite, redeemInvite, cancelInvite, listInvites; daily job cleanupStaleRedeems.
//
// Where: top-level invites/{inviteId} (random id). The app cannot read or write it: no rule matches it, so
// 90-deny-all.rules refuses it. Fields: codeHash (SHA-256 hex, lib/inviteCode.js; never the code), cid, email
// (lower case), name (what the owner typed), role, status, createdAt, expiresAt (Firestore Timestamps), createdById,
// createdBy; when used: usedAt, usedByUid; when canceled: canceledAt, canceledById.
// status: "open" -> "redeeming" (a redeem is running: redeemToken, redeemStartedAt, redeemUid, redeemMode) -> "used";
// or "open" -> "canceled". A "redeeming" lock older than STALE_MS may be taken over by a new try; one older than
// 24 h is undone by cleanupStaleRedeems (review W3).
//
// Error codes are the ones the app maps (src/server/js/late/03-auth-ui.js redeemMsg / createMsg):
//   redeemInvite: not-found (no such code), failed-precondition (used, canceled, expired, or being redeemed right
//   now), permission-denied (another email; signed in with another email or an unverified email), already-exists (an
//   account with this email exists and the call is not signed in with it: sign in first; or already a member),
//   invalid-argument (bad form), resource-exhausted (too many failed tries, lib/rateLimit.js).
//   createInvite: permission-denied (not an owner working as owner, or email not verified), already-exists (already a
//   member of this company, or an open invite for this email), invalid-argument, resource-exhausted (50 open invites).
// Audit lines (companies/{cid}/auditlog, read by the owner only, 80-roles.rules) name the person, the email and the role;
// never a code, a code hash or a password.
const crypto = require("crypto");
const { HttpsError } = require("firebase-functions/v2/https");
const { Timestamp, FieldValue } = require("firebase-admin/firestore");
const { newCode, formatCode, normalizeCode, codeHash } = require("./inviteCode");
const { INVITE_ROLES, verifiedCaller, checkCid, cleanEmail, cleanName, ownerMember, addAudit, ID_RE } = require("./callers");
const rate = require("./rateLimit");
const { NEVER } = require("./sweepState");

const INVITE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_OPEN = 50; // open (not used, not canceled, not expired) invites per company
const MIN_PW = 10, MAX_PW = 128; // owner answer 13; the app's form allows at most 128

const invitesCol = (db) => db.collection("invites");
// Not used, not canceled, not expired ("redeeming" = a redeem is running: still counts as open).
const isOpen = (d, nowMs) => (d.status === "open" || d.status === "redeeming") && d.expiresAt.toMillis() > nowMs;

// ---- createInvite ----
// data {cid, email, name, role} -> {code, expiresAt (ISO)}. The code is returned ONCE and never stored.
async function createInvite(db, auth, { caller, data, nowMs = Date.now() }) {
  const { uid } = verifiedCaller(caller);
  const d = data || {};
  const cid = checkCid(d.cid);
  const email = cleanEmail(d.email);
  const name = cleanName(d.name);
  if (typeof d.role !== "string" || !INVITE_ROLES.includes(d.role)) {
    throw new HttpsError("invalid-argument", "Bad role (an invite never gives the owner or solo role).");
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
    const open = await tx.get(invitesCol(db).where("cid", "==", cid).where("status", "in", ["open", "redeeming"]));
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


// ---- redeemInvite ----
// Two ways in (owner decision 1, Dec 16 2026):
//   - NOT signed in, data {code, email, name, password}: makes a NEW Auth account (email not verified; the app sends
//     the verify email after signing in, 03-auth-ui.js SRS.justRedeemed). An email that already has an account gets
//     already-exists ("sign in first, then use the code").
//   - SIGNED IN with a verified email, data {code, email?, name?}: the person's EXISTING account joins (e.g. he works for
//     another company too). token.email must be the invite's email (data.email, when sent, must be the same). No new
//     account, no password. name missing: the account's display name, else the owner's name.
// Steps (review W3: no orphan account, no account deleted under a live member):
//   A. one transaction: the failure counters (lib/rateLimit.js, W6) + the invite; a usable invite is LOCKED
//      (status "redeeming", a fresh redeemToken, redeemStartedAt, redeemUid = the uid the account will have, chosen
//      HERE so every account a redeem makes is named on the invite before it exists);
//   B. the Auth account: made with that uid; or, when an account with that email exists and IS that uid (an earlier try
//      of this same redeem made it and then stopped), reused with the new password;
//   C. one transaction: the lock is still ours -> member, roleLog "create", private/main, userCompanies, invite "used",
//      audit line.
//   On an error after B: if the member doc exists, the save happened (answer lost): success. Else a NEW-account
//   redeem deletes the account (only when it is in no company) and unlocks the invite. If that delete fails, the invite
//   stays "redeeming" with redeemUid: a try after STALE_MS reuses the account; cleanupStaleRedeems deletes it after 24 h.
// hooks (tests only): afterAccount(uid), afterCommit() - async functions that may throw.
const STALE_MS = 2 * 60 * 1000; // > the redeemInvite timeout (60 s, index.js), so a lock this old has no live call
const CLEANUP_AFTER_MS = 24 * 60 * 60 * 1000;

const newUid = () => {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let u = "";
  for (let i = 0; i < 28; i++) u += A[crypto.randomInt(A.length)];
  return u;
};

async function userByEmail(auth, email) {
  try {
    return await auth.getUserByEmail(email);
  } catch (e) {
    if (e && e.code === "auth/user-not-found") return null;
    throw e;
  }
}
const uidByEmail = async (auth, email) => { const u = await userByEmail(auth, email); return u ? u.uid : null; };

async function redeemInvite(db, auth, { data, caller = null, ip = "", nowMs = Date.now(), log = console, hooks = {} }) {
  const d = data || {};
  if (typeof d.code !== "string" || d.code.length > 200) throw new HttpsError("invalid-argument", "Bad code.");
  let signedIn = null;
  if (caller) {
    const c = verifiedCaller(caller); // email_verified must be true
    const tEmail = typeof c.token.email === "string" ? c.token.email.trim().toLowerCase() : "";
    if (tEmail === "") throw new HttpsError("permission-denied", "This account has no email.");
    if (d.email != null && cleanEmail(d.email) !== tEmail) {
      throw new HttpsError("permission-denied", "You are signed in with another email.");
    }
    signedIn = { uid: c.uid, email: tEmail };
  }
  const email = signedIn ? signedIn.email : cleanEmail(d.email);
  const typedName = d.name == null && signedIn ? null : cleanName(d.name);
  if (!signedIn && (typeof d.password !== "string" || d.password.length < MIN_PW || d.password.length > MAX_PW)) {
    throw new HttpsError("invalid-argument", `The password needs ${MIN_PW}-${MAX_PW} characters.`);
  }
  const raw = normalizeCode(d.code);
  const hash = raw == null ? null : codeHash(raw);
  const token = crypto.randomBytes(16).toString("hex");

  // A. counters + invite + lock, in one transaction.
  const a = await db.runTransaction(async (tx) => {
    const counters = await rate.read(tx, db, email, ip);
    let snap = null;
    if (hash != null) {
      const q = await tx.get(invitesCol(db).where("codeHash", "==", hash).limit(1));
      snap = q.empty ? null : q.docs[0];
    }
    let fail = null;
    if (snap == null) fail = { code: "not-found", text: "This invite code is not valid.", countEmail: false };
    else {
      const v = snap.data();
      const p = inviteProblem(v, email, nowMs);
      if (p) fail = { ...p, countEmail: true };
      else if (v.status === "redeeming" && nowMs - v.redeemStartedAt.toMillis() < STALE_MS) {
        fail = { code: "failed-precondition", text: "This invite is being used right now.", noCount: true };
      }
    }
    if (fail) {
      if (fail.noCount) return { error: fail }; // a live lock: the right code, someone is using it this minute
      if (rate.over(counters, nowMs)) return { error: { code: "resource-exhausted", text: "Too many tries. Wait a while, then try again." } };
      rate.bump(tx, counters, { countEmail: fail.countEmail }, nowMs);
      return { error: fail };
    }
    const v = snap.data();
    // A NEW-account try keeps the uid an earlier (stopped) new-account try chose: that account may exist already.
    const uid = signedIn ? signedIn.uid : (v.status === "redeeming" && v.redeemMode === "new" && v.redeemUid ? v.redeemUid : newUid());
    tx.update(snap.ref, { status: "redeeming", redeemToken: token, redeemStartedAt: Timestamp.fromMillis(nowMs),
      redeemUid: uid, redeemMode: signedIn ? "signedIn" : "new" });
    return { ref: snap.ref, v, uid };
  });
  if (a.error) throw new HttpsError(a.error.code, a.error.text);
  const { ref, v, uid } = a;
  const memberRef = db.doc(`companies/${v.cid}/members/${uid}`);

  // B. The Auth account.
  let name = typedName;
  if (signedIn) {
    if (name == null) {
      const u = await auth.getUser(uid).catch(() => null);
      name = u && typeof u.displayName === "string" && u.displayName.trim() ? cleanNameOr(u.displayName, v.name) : v.name;
    }
  } else {
    let existing;
    try { existing = await userByEmail(auth, email); } catch (e) { await unlock(db, ref, token, true); throw e; }
    // An account with this email that this redeem did not make, or one that joined a company meanwhile (it is a
    // real account now: a new password must not be set through a code), means: sign in first.
    if (existing && (existing.uid !== uid || inAnyCompany(await db.doc(`userCompanies/${uid}`).get()))) {
      await unlock(db, ref, token, true);
      throw new HttpsError("already-exists", "An account with this email exists. Sign in first, then use the code.");
    }
    try {
      if (existing) await auth.updateUser(uid, { password: d.password, displayName: name }); // made by an earlier try of this redeem
      else await auth.createUser({ uid, email, password: d.password, displayName: name, emailVerified: false });
    } catch (e) {
      const known = e && e.code;
      // Not made: unlock. (uid-already-exists would be an account with this uid and ANOTHER email: never deleted.)
      if (known === "auth/email-already-exists") { await unlock(db, ref, token, true); throw new HttpsError("already-exists", "An account with this email exists."); }
      if (["auth/invalid-password", "auth/invalid-email", "auth/invalid-display-name"].includes(known)) {
        await unlock(db, ref, token, !existing);
        throw new HttpsError("invalid-argument", "The server did not accept the form.");
      }
      if (known === "auth/uid-already-exists") { await unlock(db, ref, token, true); }
      throw e; // anything else: the invite stays locked with redeemUid (a later try or the daily job sorts it out)
    }
  }

  // C. The membership, in one transaction with the invite.
  try {
    if (hooks.afterAccount) await hooks.afterAccount(uid);
    await db.runTransaction(async (tx) => {
      const s = await tx.get(ref);
      const cur = s.exists ? s.data() : null;
      if (!cur || cur.status !== "redeeming" || cur.redeemToken !== token) {
        throw new HttpsError("failed-precondition", "This invite was used or changed meanwhile.");
      }
      const p = inviteProblem(cur, email, nowMs);
      if (p) throw new HttpsError(p.code, p.text);
      const ucRef = db.doc(`userCompanies/${uid}`);
      const [m, uc] = await Promise.all([tx.get(memberRef), tx.get(ucRef)]);
      if (m.exists) throw new HttpsError("already-exists", "This account is already a member of this company.");
      const logRef = memberRef.collection("roleLog").doc();
      // Member doc (owner decision 3, Dec 16 2026): name = what the person typed; inviteName = what the owner typed;
      // nameConfirmed false until the owner confirms (confirmMemberName). NOTE: inviteName / nameConfirmed are not in
      // publicMemberFields() yet (rules change needed, see the report).
      tx.create(memberRef, { name, role: cur.role, active: true, createdAt: new Date(nowMs).toISOString(), roleLogId: logRef.id,
        inviteName: typeof cur.name === "string" ? cur.name : "", nameConfirmed: false });
      // roleLog "create" entry (roleLogOk shape: at, byId, role, change). byId = the owner who made the invite.
      tx.create(logRef, { at: FieldValue.serverTimestamp(), byId: cur.createdById, role: cur.role, change: "create" });
      // Personal details (privateMemberFields): the login email only. Never the code.
      tx.set(memberRef.collection("private").doc("main"), { email });
      // userCompanies (DATA-MODEL: companies: {<cid>: {role, active}}); other companies are kept.
      const companies = Object.assign({}, uc.exists && uc.data().companies && typeof uc.data().companies === "object"
        ? uc.data().companies : {}, { [cur.cid]: { role: cur.role, active: true } });
      tx.set(ucRef, { companies }, { merge: true });
      tx.update(ref, { status: "used", usedAt: Timestamp.fromMillis(nowMs), usedByUid: uid,
        redeemToken: FieldValue.delete(), redeemStartedAt: FieldValue.delete() });
      addAudit(tx, db, cur.cid, { by: name, byId: uid, type: "invite", nowMs,
        what: `Invite used: ${name} (${email}) joined as ${cur.role}${signedIn ? " with an existing account" : ""}`
          + `${name !== cur.name ? ` (the owner wrote "${cur.name}")` : ""}. Invite ${ref.id}.` });
    });
    if (hooks.afterCommit) await hooks.afterCommit();
  } catch (e) {
    // Did the save happen after all (commit done, answer lost)? Then it is a success: never delete that account.
    let saved = false;
    let memberExists = true; // unknown counts as "exists": never delete an account we are not sure about
    try {
      const [m, s] = await Promise.all([memberRef.get(), ref.get()]);
      memberExists = m.exists;
      saved = m.exists && s.exists && s.data().status === "used" && s.data().usedByUid === uid;
    } catch (e2) { saved = false; }
    if (saved) return { ok: true };
    if (!signedIn) {
      try {
        const [uc, s] = await Promise.all([db.doc(`userCompanies/${uid}`).get(), ref.get()]);
        // A newer try took over our stale lock and reuses this same account: leave it to that try.
        const cur = s.exists ? s.data() : null;
        const takenOver = cur != null && cur.status === "redeeming" && cur.redeemToken !== token && cur.redeemUid === uid;
        if (memberExists || inAnyCompany(uc) || takenOver) {
          // Not deleted. The invite stays locked with redeemUid (unless taken over): cleanupStaleRedeems sorts it out.
          log.error("redeemInvite: failed save; the account was kept (member doc, other company or a newer try)",
            { uid, invite: ref.id, memberExists, takenOver });
        } else {
          await auth.deleteUser(uid);
          await unlock(db, ref, token, true);
        }
      } catch (e3) {
        log.error("redeemInvite: the new account could not be removed after a failed save; the invite stays locked "
          + "(a later try reuses the account, cleanupStaleRedeems removes it after 24 h)", { uid, invite: ref.id, err: String(e3) });
      }
    } else {
      await unlock(db, ref, token, true).catch(() => null);
    }
    throw e;
  }
  return { ok: true };
}

function inAnyCompany(ucSnap) {
  const c = ucSnap && ucSnap.exists ? ucSnap.data().companies : null;
  return c != null && typeof c === "object" && Object.keys(c).length > 0;
}

function cleanNameOr(n, dflt) { try { return cleanName(n); } catch (e) { return dflt; } }

// Undo our lock (only while it is still ours). clearUid: also forget redeemUid / redeemMode (no account of ours left).
async function unlock(db, ref, token, clearUid) {
  await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists || s.data().status !== "redeeming" || s.data().redeemToken !== token) return;
    const patch = { status: "open", redeemToken: FieldValue.delete(), redeemStartedAt: FieldValue.delete() };
    if (clearUid) Object.assign(patch, { redeemUid: FieldValue.delete(), redeemMode: FieldValue.delete() });
    tx.update(ref, patch);
  });
}

// The problem with an invite for this email now, or null. "redeeming" is not a problem here (the lock is checked apart).
function inviteProblem(v, email, nowMs) {
  if (v.status !== "open" && v.status !== "redeeming") return { code: "failed-precondition", text: "This invite was already used or canceled." };
  if (!(v.expiresAt && v.expiresAt.toMillis() > nowMs)) return { code: "failed-precondition", text: "This invite has expired." };
  if (v.email !== email) return { code: "permission-denied", text: "This invite is for another email address." };
  return null;
}

// ---- cleanupStaleRedeems (daily) ----
// A redeem that stopped after its lock and never finished (crash, timeout, a failed account delete): after 24 h its
// NEW account (redeemMode "new", named by redeemUid) is deleted when it has no member doc in that company and is in no
// company at all, and the invite goes back to "open" (an expired one stays unusable by its date). If the member doc does
// exist, the invite is marked "used". An account that joined signed in (redeemMode "signedIn") is never deleted.
// The job first takes the lock itself (a fresh token), so a redeem starting at the same moment is refused for STALE_MS
// instead of using an account that is being deleted. Time budget: lib/sweepState.js (no cursor needed: every handled
// invite leaves the "redeeming" list).
async function cleanupStaleRedeems({ db, auth, log = console, now = Date.now, store = null, deadline = NEVER }) {
  const nowMs = now();
  const snap = await invitesCol(db).where("status", "==", "redeeming").get();
  const summary = { checked: 0, reopened: 0, accountsDeleted: 0, markedUsed: 0, kept: 0, stoppedEarly: false };
  for (const doc of snap.docs) {
    if (deadline.timeUp()) { summary.stoppedEarly = true; break; }
    summary.checked += 1;
    const v0 = doc.data();
    if (!(v0.redeemStartedAt && nowMs - v0.redeemStartedAt.toMillis() >= CLEANUP_AFTER_MS)) continue;
    const myToken = "cleanup-" + crypto.randomBytes(12).toString("hex");
    const took = await db.runTransaction(async (tx) => {
      const s = await tx.get(doc.ref);
      const v = s.exists ? s.data() : null;
      if (!v || v.status !== "redeeming" || v.redeemToken !== v0.redeemToken) return null;
      tx.update(doc.ref, { redeemToken: myToken, redeemStartedAt: Timestamp.fromMillis(nowMs) });
      return v;
    });
    if (!took) continue;
    try {
      const uid = took.redeemUid;
      const m = uid ? await db.doc(`companies/${took.cid}/members/${uid}`).get() : null;
      if (m && m.exists) {
        await db.runTransaction(async (tx) => {
          const s = await tx.get(doc.ref);
          if (s.data().redeemToken !== myToken) return;
          tx.update(doc.ref, { status: "used", usedAt: Timestamp.fromMillis(nowMs), usedByUid: uid,
            redeemToken: FieldValue.delete(), redeemStartedAt: FieldValue.delete() });
        });
        summary.markedUsed += 1;
        continue;
      }
      if (uid && took.redeemMode === "new") {
        if (inAnyCompany(await db.doc(`userCompanies/${uid}`).get())) {
          summary.kept += 1;
          log.warn("cleanupStaleRedeems: the redeem account is in a company; not deleted", { uid, invite: doc.id });
        } else {
          try { await auth.deleteUser(uid); summary.accountsDeleted += 1; } catch (e) { if (!(e && e.code === "auth/user-not-found")) throw e; }
        }
      }
      await unlock(db, doc.ref, myToken, true);
      summary.reopened += 1;
    } catch (e) {
      log.error("cleanupStaleRedeems: one invite failed; tried again after 24 h", { invite: doc.id, err: String(e) });
    }
  }
  if (store) await store.save(null, summary);
  return summary;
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
    // "redeeming": a redeem is running or stopped half-way (its account is sorted out by the next try or the daily
    // job): not canceled now.
    if (v.status !== "open") throw new HttpsError("failed-precondition", "This invite was already used or canceled, or is being used.");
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
  // Needs a composite index (invites: cid ASC, createdAt DESC) on the real project (README).
  const snap = await invitesCol(db).where("cid", "==", cid).orderBy("createdAt", "desc").limit(200).get();
  const iso = (t) => (t && typeof t.toMillis === "function" ? new Date(t.toMillis()).toISOString() : null);
  const invites = snap.docs.map((s) => {
    const v = s.data();
    return {
      id: s.id, email: v.email, name: v.name, role: v.role,
      status: v.status === "open" || v.status === "redeeming" ? (isOpen(v, nowMs) ? "open" : "expired") : v.status,
      createdAt: iso(v.createdAt), expiresAt: iso(v.expiresAt), createdById: v.createdById || null, createdBy: v.createdBy || "",
      usedAt: iso(v.usedAt), usedByUid: v.usedByUid || null, canceledAt: iso(v.canceledAt),
    };
  });
  return { invites };
}

module.exports = { createInvite, redeemInvite, cancelInvite, listInvites, cleanupStaleRedeems, INVITE_DAYS, MAX_OPEN, MIN_PW,
  STALE_MS, CLEANUP_AFTER_MS };
