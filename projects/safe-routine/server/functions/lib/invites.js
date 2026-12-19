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
// 24 h is undone by cleanupStaleRedeems (review W3); an owner may cancel one older than CANCEL_STUCK_MS (10 min).
// "Deleting" (fix round 2, W-a): status stays "redeeming" with redeemDeleting true and deletingAt: the holder of the
// lock is deleting the half-made account redeemUid. A redeem try NEVER takes such a lock over (failed-precondition,
// not counted); only cleanupStaleRedeems (24 h) or an owner cancel (10 min) may, and they check again that the account
// is in no company and has no member doc before deleting it.
//
// Error codes are the ones the app maps (src/server/js/late/03-auth-ui.js redeemMsg / createMsg):
//   redeemInvite: not-found (no such code), failed-precondition (used, canceled, expired, or being redeemed right
//   now: that one has details {reason: "busy"}), permission-denied (another email; signed in with another email or an unverified email), already-exists (an
//   account with this email exists and the call is not signed in with it: sign in first; or already a member),
//   invalid-argument (bad form), resource-exhausted (too many failed tries, lib/rateLimit.js).
//   unavailable (a paused earlier try of this redeem made the account meanwhile: try again in a few minutes).
//   cancelInvite: unavailable (the half-made account could not be removed: try again in 10 minutes).
//   createInvite: permission-denied (not an owner working as owner, or email not verified), already-exists (already a
//   member of this company, or an open invite for this email), invalid-argument, resource-exhausted (50 open invites),
//   failed-precondition {reason: "paused"} (the person is paused: the owner resumes him, no code).
//   redeemInvite also: failed-precondition {reason: "paused"} (signed in, and paused in that company).
// Rejoin (owner decision, ROADMAP "Removing a worker", Dec 19 2026): a member REMOVED by setMemberState (memberState
// "left", lib/memberState.js) may get a new invite; redeeming it (signed in: he already has an account) re-activates the
// SAME member doc and uid, so his old records stay his.
// Audit lines (companies/{cid}/auditlog, read by the owner only, 80-roles.rules) name the person, the email and the role;
// never a code, a code hash or a password.
const crypto = require("crypto");
const { HttpsError } = require("firebase-functions/v2/https");
const { Timestamp, FieldValue } = require("firebase-admin/firestore");
const { newCode, formatCode, normalizeCode, codeHash } = require("./inviteCode");
const { INVITE_ROLES, verifiedCaller, checkCid, cleanEmail, cleanName, ownerMember, addAudit, ID_RE } = require("./callers");
const rate = require("./rateLimit");
const { NEVER } = require("./sweepState");
const { teamsOf, dropFromTeams } = require("./memberState");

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
  const { uid, token } = verifiedCaller(caller);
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
    const me = await ownerMember(tx, db, cid, uid, token);
    if (existingUid != null) {
      const m = await tx.get(db.doc(`companies/${cid}/members/${existingUid}`));
      // A removed member ("left") may be invited again; a paused one is resumed by the owner instead (no code).
      if (m.exists && m.data().memberState === "paused") {
        throw new HttpsError("failed-precondition", "This person is paused. Resume them instead.", { reason: "paused" });
      }
      if (m.exists && m.data().memberState !== "left") throw new HttpsError("already-exists", "This person is already in the company.");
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
//      audit line. A member doc that exists with memberState "left" (removed, lib/memberState.js) is RE-ACTIVATED (the
//      same doc: role from the invite, extra roles and activeRole cleared, memberState cleared, inviteName +
//      nameConfirmed false as for a new join; roleLog "rejoin" with from = his old role; private/main merged, never
//      replaced). A rejoin starts clean (owner decision (g), Dec 19 2026): teamId, teamIds, supervisorId,
//      skillsSignOffs and setupDuplicateOf are cleared, his uid leaves every team's memberIds / managerIds, and
//      rejoinedAt (server-only, ISO) is set until the owner presses "Licence, TSSA and teams checked" (the "check again"
//      note; confirmMemberName {rejoinChecked: true}).
//      A paused member: failed-precondition {reason: "paused"}; any other member: already-exists.
//   On an error after B: if the member doc exists, the save happened (answer lost): success. Else a NEW-account
//   redeem runs settleLock (W-a): one transaction checks the lock is still ours, no member doc, the account in no
//   company, and marks the lock "deleting"; then the delete; then the invite opens again. A lock taken over by a newer
//   try is left alone (that try may be using the same account). If the delete fails, the mark comes off and the invite
//   stays "redeeming" with redeemUid: a try after STALE_MS reuses the account; cleanupStaleRedeems deletes it after
//   24 h; an owner may cancel it after 10 min.
// hooks (tests only): afterAccount(uid), afterCommit(), beforeUndo(uid) - async functions that may throw.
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
      else if (v.status === "redeeming" && (v.redeemDeleting === true || nowMs - lockMs(v) < STALE_MS)) {
        // A live lock, or a half-made account being deleted (W-a: never taken over by a redeem try).
        // details.reason "busy": the app tells this apart from "used / canceled / expired" (same code).
        fail = { code: "failed-precondition", text: "This invite is being used right now.", noCount: true, details: { reason: "busy" } };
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
  if (a.error) throw new HttpsError(a.error.code, a.error.text, a.error.details);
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
    // An unknown error here (W-b): the invite stays locked WITH redeemUid (an account of an earlier try may exist; a
    // later try reuses it, cleanupStaleRedeems or an owner cancel removes it). Never "open" without redeemUid.
    const existing = await userByEmail(auth, email);
    // An account with this email that this redeem did not make, or one that joined a company meanwhile (it is a
    // real account now: a new password must not be set through a code), means: sign in first.
    // Not re-checked after updateUser (suggestion, round 2): to join a company between this read and updateUser (a few
    // ms) the account would need a verified email and a signed-in redeem of ANOTHER invite at that very moment; and only
    // the holder of this invite's code for this same email can set the password here. Low impact; left as is.
    if (existing && (existing.uid !== uid || inAnyCompany(await db.doc(`userCompanies/${uid}`).get()))) {
      await unlock(db, ref, token, true);
      throw new HttpsError("already-exists", "An account with this email exists. Sign in first, then use the code.");
    }
    try {
      if (existing) await auth.updateUser(uid, { password: d.password, displayName: name }); // made by an earlier try of this redeem
      else await auth.createUser({ uid, email, password: d.password, displayName: name, emailVerified: false });
    } catch (e) {
      const known = e && e.code;
      // email- / uid-already-exists (review of round 2): a PAUSED earlier try of this same redeem (same redeemUid) may
      // have made the account between our lookup and createUser. Look again: if the email now belongs to our uid, or
      // the lookup fails (unknown = it may), keep the lock WITH redeemUid so a later try reuses that account (or the
      // cleanup / an owner cancel removes it). Otherwise it is someone else's account: unlock as before (never deleted).
      if (known === "auth/email-already-exists" || known === "auth/uid-already-exists") {
        const again = await userByEmail(auth, email).catch(() => undefined);
        if (again === undefined || (again && again.uid === uid)) {
          log.error("redeemInvite: createUser raced with an earlier try; lock kept", { invite: ref.id, code: known, lookup: again === undefined ? "failed" : "ours" });
          throw new HttpsError("unavailable", "The invite is busy. Try again in a few minutes.");
        }
        await unlock(db, ref, token, true);
        throw new HttpsError("already-exists", "An account with this email exists.");
      }
      if (["auth/invalid-password", "auth/invalid-email", "auth/invalid-display-name"].includes(known)) {
        // No account was made: unlock. An account of an earlier try exists (updateUser refused): the lock stays as it
        // is, with redeemUid (W-c), so that account is reused by a later try or removed by the cleanup / an owner cancel.
        if (!existing) await unlock(db, ref, token, true);
        throw new HttpsError("invalid-argument", "The server did not accept the form.");
      }
      throw e; // anything else: the invite stays locked with redeemUid (a later try or the daily job sorts it out)
    }
  }

  // C. The membership, in one transaction with the invite.
  let rejoin = false;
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
      const old = m.exists ? m.data() : null;
      // Rejoin starts clean (owner decision (g), Dec 19 2026): the teams that still list him (a person removed before
      // Remove took him off the teams; lib/memberState.js teamsOf) are read here, before any write.
      const oldTeams = old && old.memberState === "left" ? await teamsOf(tx, db, cur.cid, uid) : [];
      if (old && old.memberState === "paused") {
        throw new HttpsError("failed-precondition", "You are paused in this company. Ask the owner to resume you.", { reason: "paused" });
      }
      if (old && old.memberState !== "left") throw new HttpsError("already-exists", "This account is already a member of this company.");
      rejoin = !!old;
      const logRef = memberRef.collection("roleLog").doc();
      const inviteName = typeof cur.name === "string" ? cur.name : "";
      if (old) {
        // Rejoin: the same member doc (his old records point to this uid). createdAt stays (first join).
        // Starts clean (owner decision (g), Dec 19 2026): teams, team-manager power, supervisor and skills sign-offs are
        // cleared (the owner sets them again); setupDuplicateOf too. Licence / TSSA details (gasLicence, tssaOnFile,
        // trade, private/main) are KEPT, but rejoinedAt (server-only) makes the Team card say "Rejoined — check licence,
        // TSSA and teams" until the owner's separate rejoin check (lib/confirmMemberName.js rejoinChecked clears it).
        tx.update(memberRef, { name, role: cur.role, active: true, roleLogId: logRef.id, inviteName, nameConfirmed: false,
          roles: FieldValue.delete(), activeRole: FieldValue.delete(), memberState: FieldValue.delete(),
          memberStateAt: FieldValue.delete(), memberStateBy: FieldValue.delete(),
          teamId: FieldValue.delete(), teamIds: FieldValue.delete(), supervisorId: FieldValue.delete(),
          skillsSignOffs: FieldValue.delete(), setupDuplicateOf: FieldValue.delete(), rejoinedAt: new Date(nowMs).toISOString() });
        dropFromTeams(tx, oldTeams, uid);
        // roleLog "rejoin" (server-written; the rules' roleLogOk is for app writes and never sees it). from = the old role.
        tx.create(logRef, { at: FieldValue.serverTimestamp(), byId: cur.createdById, role: cur.role, change: "rejoin",
          from: typeof old.role === "string" ? old.role : null });
        // His private details stay (address, licences ...); the login email is written again.
        tx.set(memberRef.collection("private").doc("main"), { email }, { merge: true });
      } else {
        // Member doc (owner decision 3, Dec 16 2026): name = what the person typed; inviteName = what the owner typed;
        // nameConfirmed false until the owner confirms (confirmMemberName). Both are in publicMemberFields() and are
        // server-only (10-company.rules memberServerFields: the app can never set or change them).
        tx.create(memberRef, { name, role: cur.role, active: true, createdAt: new Date(nowMs).toISOString(), roleLogId: logRef.id,
          inviteName, nameConfirmed: false });
        // roleLog "create" entry (roleLogOk shape: at, byId, role, change). byId = the owner who made the invite.
        tx.create(logRef, { at: FieldValue.serverTimestamp(), byId: cur.createdById, role: cur.role, change: "create" });
        // Personal details (privateMemberFields): the login email only. Never the code.
        tx.set(memberRef.collection("private").doc("main"), { email });
      }
      // userCompanies (DATA-MODEL: companies: {<cid>: {role, active}}); other companies are kept. mergeFields: the whole
      // companies map is written, so a removed entry's state / at / name go.
      const companies = Object.assign({}, uc.exists && uc.data().companies && typeof uc.data().companies === "object"
        ? uc.data().companies : {}, { [cur.cid]: { role: cur.role, active: true } });
      tx.set(ucRef, { companies }, { mergeFields: ["companies"] });
      tx.update(ref, { status: "used", usedAt: Timestamp.fromMillis(nowMs), usedByUid: uid,
        redeemToken: FieldValue.delete(), redeemStartedAt: FieldValue.delete() });
      addAudit(tx, db, cur.cid, { by: name, byId: uid, type: "invite", nowMs,
        what: `Invite used: ${name} (${email}) ${rejoin ? "rejoined (removed earlier; same account, old records kept)" : "joined"} as ${cur.role}${signedIn && !rejoin ? " with an existing account" : ""}`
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
        if (hooks.beforeUndo) await hooks.beforeUndo(uid);
        // W-a: ONE transaction checks that the lock is still ours, that there is no member doc and that the account is
        // in no company, and marks the lock "deleting" (no redeem try takes it over); only then the delete; then the
        // invite opens again (only while the mark is still ours). A try that took our stale lock over keeps the account.
        const res = memberExists ? { r: "member" } : await settleLock(db, auth, { ref, token, nowMs, onMember: "keep", onKept: "keep",
          end: (tx) => tx.update(ref, { status: "open", ...CLEAR_LOCK }) });
        if (res.r !== "deleted") {
          // Not deleted. The invite stays locked with redeemUid (unless taken over): a later try, cleanupStaleRedeems
          // or an owner cancel sorts it out.
          log.error("redeemInvite: failed save; the account was kept or the invite left locked (member doc, other company, "
            + "a newer try, or the lock taken by the cleanup / an owner cancel)",
            { uid, invite: ref.id, result: res.r });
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

// The time of the newest lock event (a try's start or the "deleting" mark), in ms.
function lockMs(v) {
  const a = v.redeemStartedAt && typeof v.redeemStartedAt.toMillis === "function" ? v.redeemStartedAt.toMillis() : 0;
  const b = v.deletingAt && typeof v.deletingAt.toMillis === "function" ? v.deletingAt.toMillis() : 0;
  return Math.max(a, b);
}
// Every lock field (for an invite that leaves "redeeming" with no account of a redeem left).
const CLEAR_LOCK = { redeemToken: FieldValue.delete(), redeemStartedAt: FieldValue.delete(), redeemUid: FieldValue.delete(),
  redeemMode: FieldValue.delete(), redeemDeleting: FieldValue.delete(), deletingAt: FieldValue.delete() };

// settleLock: what happens to the half-made account of a lock WE hold (token). Shared by the failed-save path of
// redeemInvite, cleanupStaleRedeems and cancelInvite (W-a). Steps:
//   1. one transaction: the lock is still ours (else "lost": someone took it over; nothing is touched). Then:
//      - a member doc of redeemUid exists in the invite's company: onMember "used" -> the invite is marked used
//        ("markedUsed"); onMember "keep" -> nothing changes ("member");
//      - redeemMode "new" and the account is in no company: the lock is marked "deleting" (redeemDeleting, deletingAt);
//      - else (signed-in mode, no uid, or the account is in a company): onKept "end" -> end(tx, cur) ("ended" / "kept");
//        onKept "keep" -> nothing changes ("kept").
//   2. "deleting": the account is deleted (a missing account is fine). A failed delete takes the mark back off (the lock
//      stays ours, so a later redeem try may reuse the account after STALE_MS) and throws.
//   3. one transaction: the mark is still ours -> end(tx, cur) ("deleted"); else "deletedLost".
// end(tx, cur) writes the end state of the invite (it must remove the lock fields).
async function settleLock(db, auth, { ref, token, nowMs, onMember, onKept, end }) {
  const ours = (s) => { const c = s.exists ? s.data() : null; return c && c.status === "redeeming" && c.redeemToken === token ? c : null; };
  const step = await db.runTransaction(async (tx) => {
    const cur = ours(await tx.get(ref));
    if (!cur) return { r: "lost" };
    const uid = typeof cur.redeemUid === "string" && cur.redeemUid ? cur.redeemUid : null;
    const [m, uc] = uid ? await Promise.all([tx.get(db.doc(`companies/${cur.cid}/members/${uid}`)), tx.get(db.doc(`userCompanies/${uid}`))])
      : [null, null];
    // A removed member's doc ("left") is not a join by this invite (a signed-in rejoin that stopped half-way).
    if (m && m.exists && m.data().memberState !== "left") {
      if (onMember !== "used") return { r: "member", uid };
      tx.update(ref, { status: "used", usedAt: Timestamp.fromMillis(nowMs), usedByUid: uid, redeemToken: FieldValue.delete(),
        redeemStartedAt: FieldValue.delete(), redeemDeleting: FieldValue.delete(), deletingAt: FieldValue.delete() });
      return { r: "markedUsed", uid };
    }
    const isNew = uid != null && cur.redeemMode === "new";
    const inCo = isNew && inAnyCompany(uc); // only a NEW account's companies matter (a signed-in one is never deleted)
    if (isNew && !inCo) {
      tx.update(ref, { redeemDeleting: true, deletingAt: Timestamp.fromMillis(nowMs) });
      return { r: "delete", uid };
    }
    if (onKept !== "end") return { r: "kept", uid, inCompany: inCo };
    end(tx, cur);
    return { r: inCo ? "kept" : "ended", uid, inCompany: inCo, ended: true };
  });
  if (step.r !== "delete") return step;
  let accountDeleted = true;
  try {
    await auth.deleteUser(step.uid);
  } catch (e) {
    if (e && e.code === "auth/user-not-found") accountDeleted = false;
    else {
      await db.runTransaction(async (tx) => {
        const cur = ours(await tx.get(ref));
        if (cur && cur.redeemDeleting === true) tx.update(ref, { redeemDeleting: FieldValue.delete(), deletingAt: FieldValue.delete() });
      }).catch(() => null); // if this fails too, the lock stays "deleting": the cleanup or an owner cancel handles it
      throw e;
    }
  }
  const ended = await db.runTransaction(async (tx) => {
    const cur = ours(await tx.get(ref));
    if (!cur || cur.redeemDeleting !== true) return false;
    end(tx, cur);
    return true;
  });
  return { r: ended ? "deleted" : "deletedLost", uid: step.uid, accountDeleted, ended };
}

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
// A redeem that stopped after its lock and never finished (crash, timeout, a failed account delete): after 24 h (from
// its newest lock event) the job takes the lock itself (a fresh token), then settleLock: a member doc of redeemUid in
// that company -> the invite is marked "used"; a NEW account (redeemMode "new") in no company -> the lock is marked
// "deleting", the account deleted, the invite "open" again (an expired one stays unusable by its date); a signed-in
// account (redeemMode "signedIn") or an account in a company is never deleted (invite "open" again).
// Time budget: lib/sweepState.js (no cursor needed: every handled invite leaves the "redeeming" list).
async function cleanupStaleRedeems({ db, auth, log = console, now = Date.now, store = null, deadline = NEVER }) {
  const nowMs = now();
  const snap = await invitesCol(db).where("status", "==", "redeeming").get();
  const summary = { checked: 0, reopened: 0, accountsDeleted: 0, markedUsed: 0, kept: 0, stoppedEarly: false };
  for (const doc of snap.docs) {
    if (deadline.timeUp()) { summary.stoppedEarly = true; break; }
    summary.checked += 1;
    const v0 = doc.data();
    if (nowMs - lockMs(v0) < CLEANUP_AFTER_MS) continue;
    const myToken = "cleanup-" + crypto.randomBytes(12).toString("hex");
    const took = await takeLock(db, doc.ref, v0.redeemToken, myToken, nowMs);
    if (!took) continue;
    try {
      const res = await settleLock(db, auth, { ref: doc.ref, token: myToken, nowMs, onMember: "used", onKept: "end",
        end: (tx) => tx.update(doc.ref, { status: "open", ...CLEAR_LOCK }) });
      tallyCleanup(summary, res, log, doc.id);
    } catch (e) {
      log.error("cleanupStaleRedeems: one invite failed; tried again after 24 h", { invite: doc.id, err: String(e) });
    }
  }
  if (store) await store.save(null, summary);
  return summary;
}

// Takes a "redeeming" lock over (only while its token is still oldToken): a fresh token and redeemStartedAt. A
// "deleting" mark stays (no redeem try takes the lock while the account question is open). Returns the invite or null.
async function takeLock(db, ref, oldToken, myToken, nowMs) {
  return db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const v = s.exists ? s.data() : null;
    if (!v || v.status !== "redeeming" || v.redeemToken !== oldToken) return null;
    tx.update(ref, { redeemToken: myToken, redeemStartedAt: Timestamp.fromMillis(nowMs) });
    return v;
  });
}

function tallyCleanup(summary, res, log, id) {
  if (res.r === "markedUsed") summary.markedUsed += 1;
  if (res.accountDeleted) summary.accountsDeleted += 1;
  if (res.inCompany) {
    summary.kept += 1;
    log.warn("cleanupStaleRedeems: the redeem account is in a company; not deleted", { uid: res.uid, invite: id });
  }
  if (res.ended) summary.reopened += 1;
}

// ---- cancelInvite ----
// data {cid, inviteId} -> {canceled: true}; or {canceled: false, used: true} when a stuck invite turns out to be used
// (the person's member doc exists: the invite is marked "used", not canceled). Owner (working as owner) of that company.
// An "open" invite (also an expired one) is canceled at once. A "redeeming" one ("joining", also "deleting") only when
// its lock is older than CANCEL_STUCK_MS (owner decision, Dec 16 2026); younger: failed-precondition with details
// {reason: "busy"} (the other failed-precondition answers have no details). The stuck cancel
// takes the lock first (one transaction, with the owner check), then settleLock exactly like cleanupStaleRedeems: a new
// account in no company and with no member doc is deleted; a signed-in account or one in a company is kept.
const CANCEL_STUCK_MS = 10 * 60 * 1000;
async function cancelInvite(db, auth, { caller, data, nowMs = Date.now(), log = console }) {
  const { uid, token } = verifiedCaller(caller);
  const d = data || {};
  const cid = checkCid(d.cid);
  if (typeof d.inviteId !== "string" || !ID_RE.test(d.inviteId)) throw new HttpsError("invalid-argument", "Bad invite id.");
  const ref = invitesCol(db).doc(d.inviteId);
  const myToken = "cancel-" + crypto.randomBytes(12).toString("hex");
  const cancelPatch = { status: "canceled", canceledAt: Timestamp.fromMillis(nowMs), canceledById: uid };
  const auditLine = (tx, me, v) => addAudit(tx, db, cid, { by: me.name, byId: uid, type: "invite", nowMs,
    what: `Invite canceled: ${v.name} (${v.email}) as ${v.role}. Invite ${ref.id}.` });
  const first = await db.runTransaction(async (tx) => {
    const me = await ownerMember(tx, db, cid, uid, token);
    const s = await tx.get(ref);
    // An invite of another company answers the same as a missing one.
    if (!s.exists || s.data().cid !== cid) throw new HttpsError("not-found", "No such invite.");
    const v = s.data();
    if (v.status === "open") {
      tx.update(ref, cancelPatch);
      auditLine(tx, me, v);
      return { done: true };
    }
    if (v.status !== "redeeming") throw new HttpsError("failed-precondition", "This invite was already used or canceled.");
    if (nowMs - lockMs(v) < CANCEL_STUCK_MS) {
      // details.reason "busy" (same as redeemInvite): the app tells this apart from "already used / changed" (same code).
      throw new HttpsError("failed-precondition", "Someone is joining with this invite right now. Try again in a few minutes.", { reason: "busy" });
    }
    tx.update(ref, { redeemToken: myToken, redeemStartedAt: Timestamp.fromMillis(nowMs) });
    return { done: false, me };
  });
  if (first.done) return { canceled: true };
  let res;
  try {
    res = await settleLock(db, auth, { ref, token: myToken, nowMs, onMember: "used", onKept: "end",
      end: (tx, cur) => { tx.update(ref, { ...cancelPatch, ...CLEAR_LOCK }); auditLine(tx, first.me, cur); } });
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    log.error("cancelInvite: settle failed", { invite: ref.id, err: String(e) });
    // The half-made account could not be removed (an Auth or Firestore error; logged above): the lock is ours again with a fresh time, so a new
    // cancel is possible CANCEL_STUCK_MS later. Say so instead of a bare INTERNAL error (review of round 2).
    throw new HttpsError("unavailable", "Could not finish the cancel. Try again in 10 minutes.");
  }
  if (res.r === "markedUsed") return { canceled: false, used: true };
  if (!res.ended) throw new HttpsError("failed-precondition", "This invite changed meanwhile. Load the list again.");
  return { canceled: true };
}

// ---- listInvites ----
// data {cid} -> {invites: [{id, email, name, role, status, createdAt, expiresAt, createdById, createdBy, usedAt,
// usedByUid, canceledAt, joiningSince}]}, newest first, at most 200. status "expired" = open but past its time;
// "joining" = a redeem holds the lock (also when past its time: it may need a cancel, owner decision Dec 16 2026),
// joiningSince = the ISO time of the newest lock event (an owner may cancel it CANCEL_STUCK_MS after that; else null).
// Never the code hash or the lock fields.
async function listInvites(db, { caller, data, nowMs = Date.now() }) {
  const { uid, token } = verifiedCaller(caller);
  const cid = checkCid((data || {}).cid);
  await db.runTransaction(async (tx) => { await ownerMember(tx, db, cid, uid, token); }, { readOnly: true });
  // Needs a composite index (invites: cid ASC, createdAt DESC) on the real project (README).
  const snap = await invitesCol(db).where("cid", "==", cid).orderBy("createdAt", "desc").limit(200).get();
  const iso = (t) => (t && typeof t.toMillis === "function" ? new Date(t.toMillis()).toISOString() : null);
  const invites = snap.docs.map((s) => {
    const v = s.data();
    return {
      id: s.id, email: v.email, name: v.name, role: v.role,
      status: v.status === "redeeming" ? "joining" : v.status === "open" ? (isOpen(v, nowMs) ? "open" : "expired") : v.status,
      createdAt: iso(v.createdAt), expiresAt: iso(v.expiresAt), createdById: v.createdById || null, createdBy: v.createdBy || "",
      usedAt: iso(v.usedAt), usedByUid: v.usedByUid || null, canceledAt: iso(v.canceledAt),
      joiningSince: v.status === "redeeming" ? new Date(lockMs(v)).toISOString() : null,
    };
  });
  return { invites };
}

module.exports = { createInvite, redeemInvite, cancelInvite, listInvites, cleanupStaleRedeems, INVITE_DAYS, MAX_OPEN, MIN_PW,
  STALE_MS, CLEANUP_AFTER_MS, CANCEL_STUCK_MS };
