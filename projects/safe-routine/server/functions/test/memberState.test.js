// Pause / Resume / Remove a worker (lib/memberState.js, callable setMemberState in index.js) and the rejoin of a removed
// worker with a new invite code (lib/invites.js). Owner decisions, ROADMAP "Removing a worker", Dec 19 2026.
"use strict";
const { test, before, after } = require("node:test");
const assert = require("assert");
const { initializeTestEnvironment } = require("@firebase/rules-unit-testing");
const { doc, getDoc, updateDoc } = require("firebase/firestore");
const { PROJECT, admin, adminAuth, callFn, seedDocs, rulesText, hostPort } = require("./helpers");
const { setMemberState } = require("../lib/memberState");
const { confirmMemberName } = require("../lib/confirmMemberName");
const { signOutMember } = require("../lib/signOutMember");
const { closeProject } = require("../lib/closeProject");
const inv = require("../lib/invites");

let db, auth, env;
let seq = 0;
const uniq = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
const owner = (uid) => ({ uid, token: { email_verified: true } });
const signed = (uid, email) => ({ uid, token: { email_verified: true, email } });
const PW = "a-long-pass-123";
async function errOf(p) {
  try { await p; } catch (e) { return { code: e.code || String(e), reason: e.details && e.details.reason }; }
  return { code: "no error" };
}
const errCode = async (p) => (await errOf(p)).code;
const AUTH = () => `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`;
async function signInRest(email, password) {
  const r = await fetch(`${AUTH()}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`,
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }) });
  return r.json();
}
const call = (by, cid, uid, action) => setMemberState(db, auth, { caller: owner(by), data: { cid, uid, action } });

// A company whose technician has a real Auth account and a job, a private doc, and a userCompanies entry.
async function company() {
  const cid = uniq("ms");
  const C = `companies/${cid}`;
  const email = `${uniq("tech")}@example.test`;
  const u = await auth.createUser({ email, password: PW, emailVerified: true, displayName: "Tariq Tech" });
  const tech = { uid: u.uid, email };
  await seedDocs(db, {
    [C]: { name: "MS Co", ownerUid: "mainO" },
    [`${C}/config/main`]: { companyName: "MS Co" },
    [`${C}/members/mainO`]: { name: "Olga Main", role: "owner", active: true },
    [`${C}/members/owner2`]: { name: "Omar Second", role: "owner", active: true },
    [`${C}/members/ownerTech`]: { name: "Otto", role: "owner", roles: ["technician"], activeRole: "technician", active: true },
    [`${C}/members/${tech.uid}`]: { name: "Tariq Tech", role: "technician", roles: ["accountant"], activeRole: "technician", active: true,
      createdAt: "2026-12-01T00:00:00.000Z", roleLogId: "first", teamId: "t1" },
    [`${C}/members/${tech.uid}/private/main`]: { email, address: "9 Home St", tssaCertNumber: "TEST-77" },
    [`${C}/members/disp1`]: { name: "Dina", role: "dispatcher", active: true },
    [`${C}/members/offOld`]: { name: "Old Off", role: "technician", active: false, setupDuplicateOf: "x" },
    [`${C}/jobs/j1`]: { status: "assigned", technicianId: tech.uid, refNumber: "J-1" },
    [`userCompanies/${tech.uid}`]: { companies: { [cid]: { role: "technician", active: true }, otherCo: { role: "solo", active: true } } },
  });
  return { cid, C, tech };
}
const member = async (co, uid) => (await db.doc(`${co.C}/members/${uid}`).get()).data();
const ucOf = async (uid) => (await db.doc(`userCompanies/${uid}`).get()).data().companies;
const audit = async (co) => (await db.collection(`${co.C}/auditlog`).get()).docs.map((d) => d.data());

before(async () => {
  ({ db } = admin());
  auth = adminAuth();
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: rulesText("firestore.rules"), ...hostPort("FIRESTORE_EMULATOR_HOST") },
  });
});
after(async () => { if (env) await env.cleanup(); });

test("pause: active false, memberState paused, signed out on every device, userCompanies entry off, audit; resume turns him back on", async () => {
  const co = await company();
  const s = await signInRest(co.tech.email, PW);
  await new Promise((r) => setTimeout(r, 1100)); // the revoke second is after the sign-in second
  const t0 = Date.now();
  const r = await setMemberState(db, auth, { caller: owner("owner2"), data: { cid: co.cid, uid: co.tech.uid, action: "pause" }, nowMs: t0 });
  assert.strictEqual(r.state, "paused");
  assert.match(r.signOutAt, /^\d{10}$/);
  const m = await member(co, co.tech.uid);
  assert.deepStrictEqual([m.active, m.memberState, m.memberStateBy, m.memberStateAt, m.signOutAt],
    [false, "paused", "owner2", new Date(t0).toISOString(), r.signOutAt]);
  assert.strictEqual(m.name, "Tariq Tech", "the name stays (history)");
  await assert.rejects(auth.verifyIdToken(s.idToken, true), (e) => e.code === "auth/id-token-revoked", "old ID token revoked");
  const uc = await ucOf(co.tech.uid);
  assert.deepStrictEqual(uc[co.cid], { role: "technician", active: false, state: "paused", at: new Date(t0).toISOString(), name: "MS Co" });
  assert.deepStrictEqual(uc.otherCo, { role: "solo", active: true }, "other companies kept");
  assert.ok((await audit(co)).some((a) => a.byId === "owner2" && a.type === "member" && /^Paused.*Tariq Tech/.test(a.what)));
  // The job stays his (history is never changed).
  assert.strictEqual((await db.doc(`${co.C}/jobs/j1`).get()).data().technicianId, co.tech.uid);

  // A fresh sign-in after the pause still gets nothing (not active), but reads his own member doc (the phone learns why).
  await new Promise((r2) => setTimeout(r2, 1100));
  const fresh = env.authenticatedContext(co.tech.uid, { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore();
  await assert.rejects(getDoc(doc(fresh, `${co.C}/jobs/j1`)));
  assert.strictEqual((await getDoc(doc(fresh, `${co.C}/members/${co.tech.uid}`))).data().memberState, "paused");

  // Resume: active, memberState gone, userCompanies active (state fields gone), signOutAt kept, audit.
  const r2 = await call("owner2", co.cid, co.tech.uid, "resume");
  assert.deepStrictEqual(r2, { ok: true, state: "active" });
  const m2 = await member(co, co.tech.uid);
  assert.deepStrictEqual([m2.active, m2.memberState, m2.memberStateAt, m2.memberStateBy, m2.signOutAt], [true, undefined, undefined, undefined, r.signOutAt]);
  assert.deepStrictEqual((await ucOf(co.tech.uid))[co.cid], { role: "technician", active: true });
  assert.ok((await audit(co)).some((a) => /^Resumed.*Tariq Tech/.test(a.what)));
  await getDoc(doc(fresh, `${co.C}/jobs/j1`)); // reads again
});

test("state rules: no double pause; resume only from paused; a removed member is never paused or resumed; old turned-off member resumes", async () => {
  const co = await company();
  assert.deepStrictEqual(await errOf(call("mainO", co.cid, co.tech.uid, "resume")), { code: "failed-precondition", reason: "active" });
  await call("mainO", co.cid, co.tech.uid, "pause");
  assert.deepStrictEqual(await errOf(call("mainO", co.cid, co.tech.uid, "pause")), { code: "failed-precondition", reason: "paused" });
  // Paused -> removed is allowed.
  const r = await call("mainO", co.cid, co.tech.uid, "remove");
  assert.strictEqual(r.state, "left");
  for (const a of ["pause", "resume", "remove"]) {
    assert.deepStrictEqual(await errOf(call("mainO", co.cid, co.tech.uid, a)), { code: "failed-precondition", reason: "left" }, a);
  }
  // A member turned off before this step (active false, no memberState): resume works and clears setupDuplicateOf.
  await call("mainO", co.cid, "offOld", "resume");
  const m = await member(co, "offOld");
  assert.deepStrictEqual([m.active, m.setupDuplicateOf], [true, null]);
  // A member with no Auth account can be paused (nothing to revoke; signOutAt still written).
  const p = await call("mainO", co.cid, "disp1", "pause");
  assert.strictEqual((await member(co, "disp1")).signOutAt, p.signOutAt);
});

test("refused: himself, the main owner, an owner by a second owner, not an owner / owner in another role, unverified, bad data, another company", async () => {
  const co = await company();
  const data = (uid, action = "pause") => ({ cid: co.cid, uid, action });
  assert.strictEqual(await errCode(call("owner2", co.cid, "mainO", "pause")), "permission-denied");
  assert.strictEqual(await errCode(call("owner2", co.cid, "mainO", "remove")), "permission-denied");
  assert.strictEqual(await errCode(call("mainO", co.cid, "mainO", "pause")), "permission-denied");
  assert.strictEqual(await errCode(call("owner2", co.cid, "owner2", "remove")), "permission-denied");
  assert.strictEqual(await errCode(call("owner2", co.cid, "ownerTech", "pause")), "permission-denied", "a second owner may not pause an owner");
  for (const by of ["disp1", "ownerTech", "nobody", co.tech.uid]) {
    assert.strictEqual(await errCode(setMemberState(db, auth, { caller: owner(by), data: data("disp1") })), "permission-denied", by);
  }
  assert.strictEqual(await errCode(setMemberState(db, auth, { caller: { uid: "mainO", token: { email_verified: false } }, data: data("disp1") })), "permission-denied");
  assert.strictEqual(await errCode(setMemberState(db, auth, { caller: null, data: data("disp1") })), "unauthenticated");
  assert.strictEqual(await errCode(call("mainO", co.cid, "notAMember", "pause")), "not-found");
  for (const bad of [{ cid: co.cid, uid: "disp1", action: "delete" }, { cid: co.cid, uid: "disp1" }, { cid: co.cid, uid: "a/b", action: "pause" },
    { cid: "x/y", uid: "disp1", action: "pause" }]) {
    assert.strictEqual(await errCode(setMemberState(db, auth, { caller: owner("mainO"), data: bad })), "invalid-argument", JSON.stringify(bad));
  }
  const other = await company();
  assert.strictEqual(await errCode(call("owner2", other.cid, co.tech.uid, "pause")), "not-found");
  // Nothing was written or revoked by the refused calls.
  const m = await member(co, co.tech.uid);
  assert.deepStrictEqual([m.active, m.memberState, m.signOutAt], [true, undefined, undefined]);
  const u = await auth.getUser(co.tech.uid);
  assert.ok(Date.parse(u.tokensValidAfterTime) <= Date.parse(u.metadata.creationTime) + 1000, "tokens not revoked");
  assert.strictEqual((await audit(co)).length, 0);
  // The MAIN owner may pause an owner (owner decision 2, as signOutMember).
  assert.strictEqual((await call("mainO", co.cid, "ownerTech", "pause")).state, "paused");
});

test("remove -> new invite -> the SAME account rejoins (signed in): same uid, role from the invite, old job still his, private details kept", async () => {
  const co = await company();
  await call("mainO", co.cid, co.tech.uid, "remove");
  let m = await member(co, co.tech.uid);
  assert.deepStrictEqual([m.active, m.memberState], [false, "left"]);
  assert.deepStrictEqual((await ucOf(co.tech.uid))[co.cid].state, "left");
  assert.ok((await audit(co)).some((a) => /^Removed from the company.*Tariq Tech/.test(a.what)));

  // A paused person can not get an invite (the owner resumes him instead); a removed one can.
  const co2 = await company();
  await call("mainO", co2.cid, co2.tech.uid, "pause");
  assert.deepStrictEqual(await errOf(inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid: co2.cid, email: co2.tech.email, name: "T", role: "technician" } })),
    { code: "failed-precondition", reason: "paused" });
  // An active member: still "already in the company".
  const co3 = await company();
  assert.strictEqual(await errCode(inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid: co3.cid, email: co3.tech.email, name: "T", role: "technician" } })), "already-exists");

  const r = await inv.createInvite(db, auth, { caller: owner("owner2"), data: { cid: co.cid, email: co.tech.email, name: "Tariq (back)", role: "dispatcher" } });
  // Not signed in: his account exists, so "sign in first" (nothing changes).
  assert.strictEqual(await errCode(inv.redeemInvite(db, auth, { data: { code: r.code, email: co.tech.email, name: "T", password: "x".repeat(12) }, ip: uniq("ip") })), "already-exists");
  assert.ok((await signInRest(co.tech.email, PW)).idToken, "password not changed");
  // Signed in: rejoins with the same uid.
  assert.deepStrictEqual(await inv.redeemInvite(db, auth, { data: { code: r.code }, caller: signed(co.tech.uid, co.tech.email), ip: uniq("ip") }), { ok: true });
  m = await member(co, co.tech.uid);
  // teamId: cleared (owner decision (g), Dec 19 2026: a rejoin starts clean).
  assert.deepStrictEqual([m.active, m.role, m.roles, m.activeRole, m.memberState, m.memberStateAt, m.memberStateBy, m.inviteName, m.nameConfirmed, m.createdAt, m.teamId],
    [true, "dispatcher", undefined, undefined, undefined, undefined, undefined, "Tariq (back)", false, "2026-12-01T00:00:00.000Z", undefined]);
  assert.match(m.rejoinedAt, /^\d{4}-\d\d-\d\dT/, "rejoinedAt set (the 'check again' note)");
  assert.strictEqual(m.name, "Tariq Tech", "name = the account's display name (as for a signed-in join)");
  assert.ok(typeof m.signOutAt === "string", "signOutAt stays");
  const log = (await db.doc(`${co.C}/members/${co.tech.uid}/roleLog/${m.roleLogId}`).get()).data();
  assert.deepStrictEqual([log.change, log.role, log.from, log.byId], ["rejoin", "dispatcher", "technician", "owner2"]);
  assert.deepStrictEqual((await db.doc(`${co.C}/members/${co.tech.uid}/private/main`).get()).data(),
    { email: co.tech.email, address: "9 Home St", tssaCertNumber: "TEST-77" }, "private details kept, email written");
  assert.deepStrictEqual((await ucOf(co.tech.uid))[co.cid], { role: "dispatcher", active: true }, "state / at / name gone");
  assert.strictEqual((await db.doc(`${co.C}/jobs/j1`).get()).data().technicianId, co.tech.uid, "his old job is still his");
  assert.ok((await audit(co)).some((a) => /rejoined/.test(a.what)));
  const v = (await db.doc(`invites/${r.inviteId}`).get()).data();
  assert.deepStrictEqual([v.status, v.usedByUid], ["used", co.tech.uid]);
  // The rules accept him again as an active member with a token signed in after the removal (company doc: isMember).
  // (Not the job: he is a dispatcher now, and a dispatcher reads a job through its team; the seeded job has none.)
  await new Promise((x) => setTimeout(x, 1100));
  const fresh = env.authenticatedContext(co.tech.uid, { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore();
  assert.strictEqual((await getDoc(doc(fresh, co.C))).data().name, "MS Co");
  // The owner can still edit him afterwards through the rules (the doc passes the member shape checks).
  const as = (uid) => env.authenticatedContext(uid, { email_verified: true }).firestore();
  await updateDoc(doc(as("mainO"), `${co.C}/members/${co.tech.uid}`), { phone: "555-2" });
});

test("signed-in redeem by a PAUSED member (an invite made before the pause): refused with reason paused, invite open again", async () => {
  const co = await company();
  // createInvite refuses a paused member, so the case is made by hand: an invite made while he was removed, then his
  // state set to "paused" by server code before he uses it (the redeem must check the state again).
  await call("mainO", co.cid, co.tech.uid, "remove");
  const r = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid: co.cid, email: co.tech.email, name: "T", role: "technician" } });
  await db.doc(`${co.C}/members/${co.tech.uid}`).update({ memberState: "paused" });
  assert.deepStrictEqual(await errOf(inv.redeemInvite(db, auth, { data: { code: r.code }, caller: signed(co.tech.uid, co.tech.email), ip: uniq("ip") })),
    { code: "failed-precondition", reason: "paused" });
  assert.strictEqual((await db.doc(`invites/${r.inviteId}`).get()).data().status, "open");
  assert.strictEqual((await member(co, co.tech.uid)).active, false);
});

test("a stuck signed-in rejoin (lock kept, no save) is reopened by cancelInvite, never marked used because the old member doc exists", async () => {
  const co = await company();
  await call("mainO", co.cid, co.tech.uid, "remove");
  const r = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid: co.cid, email: co.tech.email, name: "T", role: "technician" } });
  const old = Date.now() - 11 * 60 * 1000;
  const { Timestamp } = require("firebase-admin/firestore");
  await db.doc(`invites/${r.inviteId}`).update({ status: "redeeming", redeemToken: "t-old", redeemStartedAt: Timestamp.fromMillis(old),
    redeemUid: co.tech.uid, redeemMode: "signedIn" });
  const res = await inv.cancelInvite(db, auth, { caller: owner("mainO"), data: { cid: co.cid, inviteId: r.inviteId } });
  assert.deepStrictEqual(res, { canceled: true });
  assert.strictEqual((await db.doc(`invites/${r.inviteId}`).get()).data().status, "canceled");
  await auth.getUser(co.tech.uid); // his account is never deleted
  assert.strictEqual((await member(co, co.tech.uid)).memberState, "left");
});

test("callable on the Functions emulator: setMemberState pauses (main owner), refuses a non-owner", async () => {
  const co = await company();
  const ok = await callFn("setMemberState", { cid: co.cid, uid: co.tech.uid, action: "pause" }, "mainO");
  assert.strictEqual(ok.status, 200, JSON.stringify(ok.body));
  assert.strictEqual(ok.body.result.state, "paused");
  const no = await callFn("setMemberState", { cid: co.cid, uid: "disp1", action: "pause" }, co.tech.uid);
  assert.strictEqual(no.body.error.status, "PERMISSION_DENIED");
  const left = await callFn("setMemberState", { cid: co.cid, uid: co.tech.uid, action: "remove" }, "mainO");
  assert.strictEqual(left.body.result.state, "left");
  const again = await callFn("setMemberState", { cid: co.cid, uid: co.tech.uid, action: "resume" }, "mainO");
  assert.strictEqual(again.body.error.status, "FAILED_PRECONDITION");
  assert.deepStrictEqual(again.body.error.details, { reason: "left" });
});

// Owner decision (g), Dec 19 2026: Remove takes him off every team (memberIds / managerIds); a rejoin starts clean
// (teams, supervisor, skills sign-offs, setupDuplicateOf cleared; licence / TSSA kept with rejoinedAt until the owner's
// separate rejoin check, owner decision (i)).
test("remove takes him off every team; rejoin starts clean (fields cleared, teams cleaned again, licence kept, rejoinedAt); only the rejoin check clears rejoinedAt", async () => {
  const co = await company();
  const T = `${co.C}/teams`;
  const signOffs = [{ taskType: "install", at: "2026-12-02T00:00:00.000Z", byId: "mainO", byName: "Olga Main" }];
  await seedDocs(db, {
    [`${T}/tA`]: { name: "A", memberIds: [co.tech.uid, "disp1"], managerIds: [co.tech.uid], active: true },
    [`${T}/tB`]: { name: "B", memberIds: ["disp1"], managerIds: [co.tech.uid, "mainO"], active: true },
    [`${T}/tC`]: { name: "C", memberIds: ["disp1"], managerIds: ["mainO"], active: true },
  });
  await db.doc(`${co.C}/members/${co.tech.uid}`).update({ teamIds: ["tA"], supervisorId: "disp1", skillsSignOffs: signOffs,
    setupDuplicateOf: "dupX", gasLicence: "G2", tssaOnFile: true, trade: "gas" });
  // Pause keeps his teams.
  await call("mainO", co.cid, co.tech.uid, "pause");
  assert.deepStrictEqual((await db.doc(`${T}/tA`).get()).data().memberIds, [co.tech.uid, "disp1"], "pause keeps teams");
  // Remove: off every team (member and manager lists), other people and teams untouched.
  await call("mainO", co.cid, co.tech.uid, "remove");
  const team = async (id) => (await db.doc(`${T}/${id}`).get()).data();
  assert.deepStrictEqual([(await team("tA")).memberIds, (await team("tA")).managerIds], [["disp1"], []]);
  assert.deepStrictEqual([(await team("tB")).memberIds, (await team("tB")).managerIds], [["disp1"], ["mainO"]]);
  assert.deepStrictEqual([(await team("tC")).memberIds, (await team("tC")).managerIds], [["disp1"], ["mainO"]]);
  assert.ok((await audit(co)).some((a) => /^Removed from the company.*taken off 2 team\(s\).*Tariq Tech/.test(a.what)));
  // A team that lists him again while removed (e.g. removed before this step): the rejoin cleans it too.
  await db.doc(`${T}/tC`).update({ memberIds: ["disp1", co.tech.uid] });

  const r = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid: co.cid, email: co.tech.email, name: "Tariq", role: "technician" } });
  await inv.redeemInvite(db, auth, { data: { code: r.code }, caller: signed(co.tech.uid, co.tech.email), ip: uniq("ip") });
  const m = await member(co, co.tech.uid);
  assert.deepStrictEqual([m.teamId, m.teamIds, m.supervisorId, m.skillsSignOffs, m.setupDuplicateOf], [undefined, undefined, undefined, undefined, undefined],
    "teams, supervisor, sign-offs, duplicate mark cleared");
  assert.deepStrictEqual([m.gasLicence, m.tssaOnFile, m.trade], ["G2", true, "gas"], "licence / TSSA kept");
  assert.strictEqual((await db.doc(`${co.C}/members/${co.tech.uid}/private/main`).get()).data().tssaCertNumber, "TEST-77");
  assert.match(m.rejoinedAt, /^\d{4}-\d\d-\d\dT/);
  assert.deepStrictEqual((await team("tC")).memberIds, ["disp1"], "rejoin cleaned the team that still listed him");
  // The owner can edit the rejoined member through the rules (the doc passes the shape checks with rejoinedAt).
  const as = (uid) => env.authenticatedContext(uid, { email_verified: true }).firestore();
  await updateDoc(doc(as("mainO"), `${co.C}/members/${co.tech.uid}`), { phone: "555-3" });
  // A fresh sign-in of the rejoined person reads his member doc (with rejoinedAt) and the company.
  await new Promise((x) => setTimeout(x, 1100));
  const fresh = env.authenticatedContext(co.tech.uid, { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore();
  assert.ok((await getDoc(doc(fresh, `${co.C}/members/${co.tech.uid}`))).data().rejoinedAt);
  // Owner decision (i): Confirm name does NOT end the note; the separate rejoin check does (and only that).
  await confirmMemberName(db, { caller: owner("mainO"), data: { cid: co.cid, uid: co.tech.uid } });
  const m2 = await member(co, co.tech.uid);
  assert.deepStrictEqual([m2.nameConfirmed, typeof m2.rejoinedAt], [true, "string"], "Confirm name keeps rejoinedAt");
  assert.strictEqual(await errCode(confirmMemberName(db, { caller: owner("mainO"), data: { cid: co.cid, uid: co.tech.uid, rejoinChecked: true, name: "X" } })),
    "invalid-argument", "rejoin check with a name: refused");
  assert.strictEqual(await errCode(confirmMemberName(db, { caller: owner("mainO"), data: { cid: co.cid, uid: co.tech.uid, rejoinChecked: "yes" } })), "invalid-argument");
  assert.strictEqual(await errCode(confirmMemberName(db, { caller: owner("disp1"), data: { cid: co.cid, uid: co.tech.uid, rejoinChecked: true } })),
    "permission-denied", "only an owner");
  assert.strictEqual(typeof (await member(co, co.tech.uid)).rejoinedAt, "string", "refused calls changed nothing");
  assert.deepStrictEqual(await confirmMemberName(db, { caller: owner("mainO"), data: { cid: co.cid, uid: co.tech.uid, rejoinChecked: true } }), { checked: true });
  const m3 = await member(co, co.tech.uid);
  assert.deepStrictEqual([m3.rejoinedAt, m3.nameConfirmed, m3.name], [undefined, true, m2.name], "rejoin check: rejoinedAt removed, name untouched");
  assert.ok((await audit(co)).some((a) => a.byId === "mainO" && /^Rejoin checked \(licence, TSSA and teams\)/.test(a.what)), "audit line");
  assert.deepStrictEqual(await confirmMemberName(db, { caller: owner("mainO"), data: { cid: co.cid, uid: co.tech.uid, rejoinChecked: true } }),
    { checked: true, already: true }, "a second press: nothing to do");
  // A plain join (never removed) has no rejoinedAt.
  const e2 = `${uniq("new")}@example.test`;
  const r2 = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid: co.cid, email: e2, name: "New One", role: "technician" } });
  await inv.redeemInvite(db, auth, { data: { code: r2.code, email: e2, name: "New One", password: PW }, ip: uniq("ip") });
  const nu = await auth.getUserByEmail(e2);
  assert.strictEqual((await member(co, nu.uid)).rejoinedAt, undefined);
});

// Review W3 (Dec 19 2026): an owner signed out on every device ("lost phone") is refused by every owner callable with a
// token from before the sign-out (callers.js ownerMember), as the rules refuse it. A token signed in after it works.
test("owner signed out on every device: every owner callable refuses his OLD token (reason signedOut); a token after the sign-out works", async () => {
  const co = await company();
  const so = Math.floor(Date.now() / 1000);
  await db.doc(`${co.C}/members/owner2`).update({ signOutAt: String(so) });
  const tok = (authTime) => ({ uid: "owner2", token: authTime == null ? { email_verified: true } : { email_verified: true, auth_time: authTime } });
  const calls = (caller) => ({
    createInvite: () => inv.createInvite(db, auth, { caller, data: { cid: co.cid, email: `${uniq("x")}@example.test`, name: "X", role: "technician" } }),
    cancelInvite: () => inv.cancelInvite(db, auth, { caller, data: { cid: co.cid, inviteId: "noSuchInvite" } }),
    listInvites: () => inv.listInvites(db, { caller, data: { cid: co.cid } }),
    signOutMember: () => signOutMember(db, auth, { caller, data: { cid: co.cid, uid: "disp1" } }),
    confirmMemberName: () => confirmMemberName(db, { caller, data: { cid: co.cid, uid: "disp1" } }),
    setMemberState: () => setMemberState(db, auth, { caller, data: { cid: co.cid, uid: "disp1", action: "pause" } }),
    // Review W3 (Dec 19 2026, second round): closeProject is not owner-only, but checks signOutAt the same way.
    closeProject: () => closeProject(db, { uid: caller.uid, token: caller.token, companyId: co.cid, projectId: "noSuchProject" }),
  });
  for (const [name, fn] of Object.entries(calls(tok(so - 5)))) {
    assert.deepStrictEqual(await errOf(fn()), { code: "permission-denied", reason: "signedOut" }, name + " (old token)");
  }
  for (const [name, fn] of Object.entries(calls(tok(null)))) {
    assert.deepStrictEqual(await errOf(fn()), { code: "permission-denied", reason: "signedOut" }, name + " (no auth_time)");
  }
  // Nothing was written by the refused calls.
  assert.deepStrictEqual([(await member(co, "disp1")).active, (await member(co, "disp1")).signOutAt, (await audit(co)).length], [true, undefined, 0]);
  // Signed in again (auth_time >= signOutAt): allowed.
  const ok = calls(tok(so));
  assert.ok(Array.isArray((await ok.listInvites()).invites));
  assert.strictEqual(await errCode(ok.cancelInvite()), "not-found", "past the owner check");
  assert.deepStrictEqual(await ok.confirmMemberName(), { confirmed: true, name: "Dina" });
  assert.strictEqual((await ok.setMemberState()).state, "paused");
  assert.deepStrictEqual(await errOf(ok.closeProject()), { code: "permission-denied", reason: undefined }, "closeProject: past the signed-out check (no such project)");
  // Through the Functions emulator (real request.auth): old token refused.
  await db.doc(`${co.C}/members/owner2`).update({ signOutAt: String(so + 3600) });
  const no = await callFn("listInvites", { cid: co.cid }, "owner2");
  assert.strictEqual(no.body.error && no.body.error.status, "PERMISSION_DENIED", JSON.stringify(no.body));
  assert.deepStrictEqual(no.body.error.details, { reason: "signedOut" });
  const noCp = await callFn("closeProject", { companyId: co.cid, projectId: "noSuchProject" }, "owner2");
  assert.strictEqual(noCp.body.error && noCp.body.error.status, "PERMISSION_DENIED", JSON.stringify(noCp.body));
  assert.deepStrictEqual(noCp.body.error.details, { reason: "signedOut" }, "closeProject through the emulator: old token refused");
});

// Review W4: the sign-out happens first; when the state write then fails, the error is logged for the operator.
test("pause: signed out but the state write fails -> log.error for the operator, error to the owner, no audit line", async () => {
  const co = await company();
  const logged = [];
  const log = { error: (...a) => logged.push(a) };
  // The caller loses the owner role between the checks and the write (here: during the sign-out).
  const auth2 = {
    revokeRefreshTokens: async (u) => { await auth.revokeRefreshTokens(u); await db.doc(`${co.C}/members/owner2`).update({ role: "dispatcher" }); },
    getUser: (u) => auth.getUser(u),
  };
  const e = await errOf(setMemberState(db, auth2, { caller: owner("owner2"), data: { cid: co.cid, uid: co.tech.uid, action: "pause" }, log }));
  assert.strictEqual(e.code, "permission-denied");
  assert.strictEqual(logged.length, 1);
  assert.match(String(logged[0][0]), /signed out on every device, but the state was NOT saved/);
  assert.deepStrictEqual([logged[0][1].cid, logged[0][1].uid, logged[0][1].action], [co.cid, co.tech.uid, "pause"]);
  const m = await member(co, co.tech.uid);
  assert.deepStrictEqual([m.active, m.memberState], [true, undefined], "still active (the known limit)");
  assert.strictEqual((await audit(co)).length, 0);
  // A refused call before the sign-out logs nothing.
  logged.length = 0;
  await errOf(setMemberState(db, auth, { caller: owner("disp1"), data: { cid: co.cid, uid: co.tech.uid, action: "pause" }, log }));
  assert.strictEqual(logged.length, 0);
});
