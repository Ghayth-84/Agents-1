// Step A3: the lost-phone sign-out (lib/signOutMember.js, callable signOutMember in index.js).
"use strict";
const { test, before, after } = require("node:test");
const assert = require("assert");
const { initializeTestEnvironment } = require("@firebase/rules-unit-testing");
const { doc, updateDoc } = require("firebase/firestore");
const { PROJECT, admin, adminAuth, callFn, seedDocs, rulesText, hostPort } = require("./helpers");
const { signOutMember } = require("../lib/signOutMember");

let db, auth, env;
let seq = 0;
const uniq = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
const owner = (uid) => ({ uid, token: { email_verified: true } });
const PW = "a-long-pass-123";
async function errCode(p) {
  try { await p; } catch (e) { return e.code || String(e); }
  return "no error";
}
const AUTH = () => `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`;
async function signInRest(email, password) {
  const r = await fetch(`${AUTH()}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`,
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }) });
  return r.json();
}

// A company whose technician (and second owners) have real Auth accounts.
async function company() {
  const cid = uniq("so");
  const C = `companies/${cid}`;
  const acc = {};
  for (const k of ["tech", "owner3"]) {
    const email = `${uniq(k)}@example.test`;
    const u = await auth.createUser({ email, password: PW, emailVerified: true });
    acc[k] = { uid: u.uid, email };
  }
  await seedDocs(db, {
    [C]: { name: "SO Co", ownerUid: "mainO" },
    [`${C}/members/mainO`]: { name: "Olga Main", role: "owner", active: true },
    [`${C}/members/owner2`]: { name: "Omar Second", role: "owner", active: true },
    [`${C}/members/${acc.owner3.uid}`]: { name: "Ola Third", role: "owner", active: true },
    [`${C}/members/ownerAsTech`]: { name: "Otto", role: "owner", roles: ["technician"], activeRole: "technician", active: true },
    [`${C}/members/${acc.tech.uid}`]: { name: "Tariq Tech", role: "technician", active: true, createdAt: "2026-12-01T00:00:00.000Z" },
    [`${C}/members/disp1`]: { name: "Dina", role: "dispatcher", active: true },
    [`${C}/members/noAccount`]: { name: "Imported", role: "technician", active: false },
  });
  return { cid, C, ...acc };
}

before(async () => {
  ({ db } = admin());
  auth = adminAuth();
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: rulesText("firestore.rules"), ...hostPort("FIRESTORE_EMULATOR_HOST") },
  });
});
after(async () => { if (env) await env.cleanup(); });

test("owner signs out a technician: tokens revoked, signOutAt = revoke second (text), audit line", async () => {
  const co = await company();
  const s = await signInRest(co.tech.email, PW);
  assert.ok(s.refreshToken, JSON.stringify(s));
  await auth.verifyIdToken(s.idToken, true); // valid before
  await new Promise((r) => setTimeout(r, 1100)); // the revoke time is in whole seconds, after the sign-in second
  const t0 = Date.now();
  const r = await signOutMember(db, auth, { caller: owner("owner2"), data: { cid: co.cid, uid: co.tech.uid }, nowMs: t0 });
  assert.strictEqual(r.signedOut, true);
  assert.match(r.signOutAt, /^\d{10}$/);
  const u = await auth.getUser(co.tech.uid);
  assert.strictEqual(r.signOutAt, String(Math.floor(Date.parse(u.tokensValidAfterTime) / 1000)), "same second as Auth's tokensValidAfterTime");
  assert.ok(Math.abs(Number(r.signOutAt) - t0 / 1000) < 5);
  const m = (await db.doc(`${co.C}/members/${co.tech.uid}`).get()).data();
  assert.strictEqual(m.signOutAt, r.signOutAt);
  assert.strictEqual(m.active, true, "the person stays a member (only signed out)");
  assert.ok(Number(m.signOutAt) > Number(JSON.parse(Buffer.from(s.idToken.split(".")[1], "base64url")).auth_time), "old token's auth_time is before signOutAt");
  // The old ID token counts as revoked for Firebase (checkRevoked compares its auth_time with tokensValidAfterTime).
  // (The Auth EMULATOR still accepts the old refresh token: its refresh tokens are not real; not provable here.)
  await assert.rejects(auth.verifyIdToken(s.idToken, true), (e) => e.code === "auth/id-token-revoked", "old ID token revoked");
  const audit = (await db.collection(`${co.C}/auditlog`).get()).docs.map((d) => d.data());
  assert.ok(audit.some((a) => a.byId === "owner2" && a.type === "member" && /Signed out.*Tariq Tech/.test(a.what)));
  // A fresh sign-in after the sign-out has auth_time >= signOutAt (what a later rule would compare) and is not revoked.
  await new Promise((r2) => setTimeout(r2, 1100));
  const s2 = await signInRest(co.tech.email, PW);
  assert.ok(JSON.parse(Buffer.from(s2.idToken.split(".")[1], "base64url")).auth_time >= Number(m.signOutAt));
  await auth.verifyIdToken(s2.idToken, true);
  // The current rules accept the text value: the owner can still edit this person's details afterwards.
  const as = (uid) => env.authenticatedContext(uid, { email_verified: true }).firestore();
  await updateDoc(doc(as("mainO"), `${co.C}/members/${co.tech.uid}`), { name: "Tariq T.", phone: "555-1" });
});

test("refused: main owner, himself, not an owner (or owner in another role), unverified, not a member", async () => {
  const co = await company();
  const data = (uid) => ({ cid: co.cid, uid });
  assert.strictEqual(await errCode(signOutMember(db, auth, { caller: owner("owner2"), data: data("mainO") })), "permission-denied");
  assert.strictEqual(await errCode(signOutMember(db, auth, { caller: owner("mainO"), data: data("mainO") })), "permission-denied");
  assert.strictEqual(await errCode(signOutMember(db, auth, { caller: owner("owner2"), data: data("owner2") })), "permission-denied");
  for (const uid of ["disp1", "ownerAsTech", "nobody"]) {
    assert.strictEqual(await errCode(signOutMember(db, auth, { caller: owner(uid), data: data(co.tech.uid) })), "permission-denied", uid);
  }
  assert.strictEqual(await errCode(signOutMember(db, auth, { caller: { uid: "mainO", token: { email_verified: false } }, data: data(co.tech.uid) })), "permission-denied");
  assert.strictEqual(await errCode(signOutMember(db, auth, { caller: null, data: data(co.tech.uid) })), "unauthenticated");
  assert.strictEqual(await errCode(signOutMember(db, auth, { caller: owner("mainO"), data: data("notAMember") })), "not-found");
  assert.strictEqual(await errCode(signOutMember(db, auth, { caller: owner("mainO"), data: { cid: co.cid, uid: "a/b" } })), "invalid-argument");
  assert.strictEqual(await errCode(signOutMember(db, auth, { caller: owner("mainO"), data: { cid: "x/y", uid: co.tech.uid } })), "invalid-argument");
  // An owner of ANOTHER company can not sign out this company's member.
  const other = await company();
  assert.strictEqual(await errCode(signOutMember(db, auth, { caller: owner("owner2"), data: { cid: other.cid, uid: co.tech.uid } })), "not-found");
  // Nothing was revoked or written by the refused calls.
  const u = await auth.getUser(co.tech.uid);
  const m = (await db.doc(`${co.C}/members/${co.tech.uid}`).get()).data();
  assert.strictEqual(m.signOutAt, undefined);
  assert.ok(Date.parse(u.tokensValidAfterTime) <= Date.parse(u.metadata.creationTime) + 1000, "tokens not revoked");
  assert.strictEqual((await db.collection(`${co.C}/auditlog`).get()).size, 0);
});

test("owners (owner decision 2): only the MAIN owner signs out an owner; a second owner is refused for any owner", async () => {
  const co = await company();
  // A second owner -> another second owner: refused, nothing revoked or written.
  assert.strictEqual(await errCode(signOutMember(db, auth, { caller: owner("owner2"), data: { cid: co.cid, uid: co.owner3.uid } })), "permission-denied");
  // ... also an owner who works as technician just now (holds the owner role).
  assert.strictEqual(await errCode(signOutMember(db, auth, { caller: owner("owner2"), data: { cid: co.cid, uid: "ownerAsTech" } })), "permission-denied");
  const u = await auth.getUser(co.owner3.uid);
  assert.ok(Date.parse(u.tokensValidAfterTime) <= Date.parse(u.metadata.creationTime) + 1000, "tokens not revoked");
  assert.strictEqual((await db.doc(`${co.C}/members/${co.owner3.uid}`).get()).data().signOutAt, undefined);
  // A second owner still signs out a non-owner.
  assert.strictEqual((await signOutMember(db, auth, { caller: owner("owner2"), data: { cid: co.cid, uid: "disp1" } })).signedOut, true);
  // The main owner signs out a second owner.
  const r2 = await signOutMember(db, auth, { caller: owner("mainO"), data: { cid: co.cid, uid: co.owner3.uid } });
  assert.strictEqual(r2.signedOut, true);
  assert.strictEqual((await db.doc(`${co.C}/members/${co.owner3.uid}`).get()).data().signOutAt, r2.signOutAt);
});

test("a member with no Auth account (e.g. imported, turned off): signOutAt still written", async () => {
  const co = await company();
  const r = await signOutMember(db, auth, { caller: owner("mainO"), data: { cid: co.cid, uid: "noAccount" } });
  assert.match(r.signOutAt, /^\d{10}$/);
  assert.strictEqual((await db.doc(`${co.C}/members/noAccount`).get()).data().signOutAt, r.signOutAt);
});

test("through the Functions emulator: owner OK, technician refused", async () => {
  const co = await company();
  const ok = await callFn("signOutMember", { cid: co.cid, uid: co.tech.uid }, "mainO");
  assert.strictEqual(ok.status, 200, JSON.stringify(ok.body));
  assert.match(ok.body.result.signOutAt, /^\d{10}$/);
  const no = await callFn("signOutMember", { cid: co.cid, uid: co.owner3.uid }, co.tech.uid);
  assert.strictEqual(no.body.error.status, "PERMISSION_DENIED");
});
