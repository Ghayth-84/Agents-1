"use strict";
// Operator step (owner answer 2, A2-A5-PLAN: "We create each company and its first owner with the operator tool
// (pilot)"). Used by server/tools/create-company.js (Admin SDK; never called by the app; no callable).
// Writes, in ONE Firestore transaction (all or nothing), with the shapes the rules accept (10-company.rules,
// 70-pledge.rules; the same shapes as tests/server/lib/emu.js company()):
//   companies/{cid}                   {name, ownerUid, createdAt (ISO), region, status: "active"}
//   companies/{cid}/config/main       {companyName, paths, activeTheme, trades, theme, closeReminders,
//                                      pledgeVersion: 1 + pledgeTextHash (SHA-256 hex of the pledge text) when given}
//   companies/{cid}/members/{uid}     {name, role: "owner", active: true, createdAt, roleLogId, trade}  (memberShapeOk)
//   .../members/{uid}/roleLog/{id}    {at: server time, byId: "operator", role: "owner", change: "create"}
//   .../members/{uid}/private/main    {email}                                                  (privateShapeOk)
//   userCompanies/{uid}               {companies: {<cid>: {role: "owner", active: true}}} (other companies kept)
//   companies/{cid}/auditlog/{id}     one line "Company created by the operator"
// The owner's Auth account is made first (email not verified, NO password) or an existing account with that email is
// used. The result carries a password-reset link (new account) and a verify-email link (not verified yet); never a
// password. If the transaction fails, an account made here is deleted again.
const crypto = require("crypto");
const { FieldValue } = require("firebase-admin/firestore");
const { ID_RE, cleanEmail, cleanName } = require("./callers");

const PATHS = ["gas", "electrical", "plumbing", "nolicence"]; // PATHS, src/js/01-core-data/01-icons-constants-util.js:92
// THEMES order with each trade's path (TRADE_PATH, same file :101; refrigeration has no path).
const TRADES = [["hvac", "gas"], ["electrical", "electrical"], ["plumbing", "plumbing"], ["handyman", "nolicence"],
  ["gc", "nolicence"], ["painting", "nolicence"], ["carpentry", "nolicence"]];
const REGION = "northamerica-northeast2";

function fail(msg) { const e = new Error(msg); e.userError = true; return e; }

async function createCompany(db, auth, opts) {
  const o = opts || {};
  const nowMs = o.nowMs || Date.now();
  let email, ownerName;
  try { email = cleanEmail(o.ownerEmail); } catch (e) { throw fail("--owner-email: not a valid email"); }
  try { ownerName = cleanName(o.ownerName); } catch (e) { throw fail("--owner-name: 1-100 characters"); }
  if (typeof o.companyName !== "string" || o.companyName.trim() === "" || o.companyName.trim().length > 100) {
    throw fail("--company-name: 1-100 characters");
  }
  const companyName = o.companyName.trim();
  const paths = Array.isArray(o.paths) && o.paths.length ? [...new Set(o.paths)] : ["gas"];
  const badPath = paths.find((p) => !PATHS.includes(p));
  if (badPath) throw fail(`--paths: unknown path "${badPath}" (known: ${PATHS.join(", ")})`);
  const activeTheme = TRADES.find(([, p]) => paths.includes(p))[0];
  if (o.cid != null && (typeof o.cid !== "string" || !ID_RE.test(o.cid))) throw fail("--cid: letters, digits, _ and - only (1-128)");
  const cid = o.cid || db.collection("companies").doc().id;
  if (o.pledgeText != null && (typeof o.pledgeText !== "string" || o.pledgeText.trim() === "")) throw fail("the pledge text is empty");

  // 1. The owner's Auth account.
  let user = null, created = false;
  try { user = await auth.getUserByEmail(email); } catch (e) { if (!(e && e.code === "auth/user-not-found")) throw e; }
  if (!user) {
    user = await auth.createUser({ email, displayName: ownerName, emailVerified: false });
    created = true;
  }
  const uid = user.uid;

  // 2. The docs, all or nothing.
  const co = db.doc(`companies/${cid}`);
  const memberRef = co.collection("members").doc(uid);
  const ucRef = db.doc(`userCompanies/${uid}`);
  const nowIso = new Date(nowMs).toISOString();
  try {
    await db.runTransaction(async (tx) => {
      const [c, cfg, m, uc] = await Promise.all([tx.get(co), tx.get(co.collection("config").doc("main")), tx.get(memberRef), tx.get(ucRef)]);
      if (c.exists || cfg.exists || m.exists) throw fail(`company ${cid} already exists (nothing was changed)`);
      tx.create(co, { name: companyName, ownerUid: uid, createdAt: nowIso, region: REGION, status: "active" });
      const config = { companyName, paths, activeTheme, trades: [activeTheme], theme: "system", closeReminders: [] };
      if (o.pledgeText != null) {
        config.pledgeVersion = 1;
        config.pledgeTextHash = crypto.createHash("sha256").update(o.pledgeText, "utf8").digest("hex");
      }
      tx.create(co.collection("config").doc("main"), config);
      const logRef = memberRef.collection("roleLog").doc();
      tx.create(memberRef, { name: ownerName, role: "owner", active: true, createdAt: nowIso, roleLogId: logRef.id, trade: activeTheme });
      tx.create(logRef, { at: FieldValue.serverTimestamp(), byId: "operator", role: "owner", change: "create" });
      tx.create(memberRef.collection("private").doc("main"), { email });
      const companies = Object.assign({}, uc.exists && uc.data().companies && typeof uc.data().companies === "object"
        ? uc.data().companies : {}, { [cid]: { role: "owner", active: true } });
      tx.set(ucRef, { companies }, { merge: true });
      tx.create(co.collection("auditlog").doc(), { at: nowIso, by: "SafeRoutine operator", byId: null, type: "company",
        what: `Company created by the operator; main owner ${ownerName} (${email}).` });
    });
  } catch (e) {
    if (created) { try { await auth.deleteUser(uid); } catch (e2) { /* reported below */ e.message += ` (and the new account ${uid} could not be deleted: ${e2.message})`; } }
    throw e;
  }

  // 3. Links for the owner (sent by the operator; never a password).
  const out = { cid, ownerUid: uid, createdAccount: created, emailVerified: !!user.emailVerified, pledgeSet: o.pledgeText != null };
  const settings = o.continueUrl ? { url: o.continueUrl } : undefined;
  if (created) out.resetLink = await auth.generatePasswordResetLink(email, settings);
  if (!user.emailVerified) out.verifyLink = await auth.generateEmailVerificationLink(email, settings);
  return out;
}

module.exports = { createCompany, PATHS };
