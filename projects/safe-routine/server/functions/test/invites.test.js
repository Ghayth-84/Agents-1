// Step A3: invite codes (lib/invites.js, lib/inviteCode.js, lib/rateLimit.js) and their callables (index.js).
// The core is called directly with the Admin SDK (Auth + Firestore emulators); some cases go through the real
// callable on the Functions emulator. Each test uses its own company id and emails.
"use strict";
const { test, describe, before, after } = require("node:test");
const assert = require("assert");
const { initializeTestEnvironment } = require("@firebase/rules-unit-testing");
const { doc, getDoc, collection, getDocs } = require("firebase/firestore");
const { Timestamp } = require("firebase-admin/firestore");
const { PROJECT, admin, adminAuth, callFn, seedDocs, rulesText, hostPort } = require("./helpers");
const inv = require("../lib/invites");
const { normalizeCode, codeHash, ALPHABET } = require("../lib/inviteCode");
const rate = require("../lib/rateLimit");

let db, auth, env;
let seq = 0;
const uniq = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
const PW = "a-long-pass-123";
const DAY = 24 * 3600 * 1000;
const owner = (uid) => ({ uid, token: { email_verified: true } });
const CODE_RE = new RegExp(`^([${ALPHABET}]{4}-){6}[${ALPHABET}]{4}$`);

// A company with: main owner, a second owner, an owner working as technician, a turned-off owner, a technician.
async function company() {
  const cid = uniq("inv");
  const C = `companies/${cid}`;
  await seedDocs(db, {
    [C]: { name: "Inv Co", ownerUid: "mainO" },
    [`${C}/config/main`]: { companyName: "Inv Co" },
    [`${C}/members/mainO`]: { name: "Olga Main", role: "owner", active: true },
    [`${C}/members/owner2`]: { name: "Omar Second", role: "owner", active: true },
    [`${C}/members/ownerAsTech`]: { name: "Otto", role: "owner", roles: ["technician"], activeRole: "technician", active: true },
    [`${C}/members/ownerOff`]: { name: "Oona Off", role: "owner", active: false },
    [`${C}/members/tech1`]: { name: "Tariq", role: "technician", active: true },
    [`${C}/members/disp1`]: { name: "Dina", role: "dispatcher", active: true },
  });
  return { cid, C };
}
const mail = (p) => `${uniq(p)}@example.test`;
async function errCode(p) {
  try { await p; } catch (e) { return e.code || String(e); }
  return "no error";
}
async function noAccount(email) {
  try { await auth.getUserByEmail(email); return false; } catch (e) { return e.code === "auth/user-not-found"; }
}
async function auditOf(cid) {
  return (await db.collection(`companies/${cid}/auditlog`).get()).docs.map((d) => d.data());
}
async function signInRest(email, password) {
  const r = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`,
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }) });
  return { ok: r.ok, body: await r.json() };
}
// The real Auth emulator with some methods replaced (to make one step fail).
const authWith = (over) => ({ getUser: (u) => auth.getUser(u), getUserByEmail: (e) => auth.getUserByEmail(e), createUser: (p) => auth.createUser(p),
  updateUser: (u, p) => auth.updateUser(u, p), deleteUser: (u) => auth.deleteUser(u), ...over });
// Every text value anywhere in v (deep).
function texts(v, out = []) {
  if (typeof v === "string") out.push(v);
  else if (v && typeof v === "object" && typeof v.toMillis !== "function") for (const x of Object.values(v)) texts(x, out);
  return out;
}

before(async () => {
  ({ db } = admin());
  auth = adminAuth();
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: rulesText("firestore.rules"), ...hostPort("FIRESTORE_EMULATOR_HOST") },
  });
  // Fresh failure counters (the callable tests share 127.0.0.1).
  const refs = await db.collection("ops/rateLimits/redeem").listDocuments();
  await Promise.all(refs.map((r) => r.delete()));
});
after(async () => { if (env) await env.cleanup(); });

describe("createInvite", () => {
  test("owner (working as owner, verified) makes a code: 140-bit, shown in groups, 7 days, only a hash stored", async () => {
    const { cid } = await company();
    const email = mail("Nina.");
    const t0 = Date.now();
    const r = await inv.createInvite(db, auth, { caller: owner("owner2"), data: { cid, email: "  " + email.toUpperCase() + " ", name: " Nina New ", role: "dispatcher" }, nowMs: t0 });
    assert.match(r.code, CODE_RE);
    assert.strictEqual(r.expiresAt, new Date(t0 + 7 * DAY).toISOString());
    const s = await db.doc(`invites/${r.inviteId}`).get();
    const v = s.data();
    assert.strictEqual(v.codeHash, codeHash(normalizeCode(r.code)));
    assert.match(v.codeHash, /^[0-9a-f]{64}$/);
    assert.deepStrictEqual({ cid: v.cid, email: v.email, name: v.name, role: v.role, status: v.status, createdById: v.createdById },
      { cid, email: email.toLowerCase(), name: "Nina New", role: "dispatcher", status: "open", createdById: "owner2" });
    assert.strictEqual(v.expiresAt.toMillis() - v.createdAt.toMillis(), 7 * DAY);
    const raw = normalizeCode(r.code);
    assert.ok(!texts(v).some((x) => x.includes(raw) || x.includes(r.code)), "the code itself is not stored");
    const audit = await auditOf(cid);
    assert.strictEqual(audit.length, 1);
    assert.strictEqual(audit[0].byId, "owner2");
    assert.strictEqual(audit[0].type, "invite");
    assert.ok(audit[0].what.includes(email.toLowerCase()) && audit[0].what.includes("dispatcher"));
    assert.ok(!texts(audit[0]).some((x) => x.includes(raw) || x.includes(v.codeHash)), "no code or hash in the audit line");
    const r2 = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: mail("other."), name: "X", role: "technician" } });
    assert.notStrictEqual(r2.code, r.code);
  });

  test("every non-owner role is allowed; owner, manager and solo are refused (invalid-argument)", async () => {
    const { cid } = await company();
    for (const role of ["dispatcher", "supervisor", "technician", "accountant"]) {
      const r = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: mail(role), name: "P", role } });
      assert.match(r.code, CODE_RE, role);
    }
    for (const role of ["owner", "manager", "solo", "", null, "Owner"]) {
      assert.strictEqual(await errCode(inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: mail("r"), name: "P", role } })), "invalid-argument", String(role));
    }
  });

  test("refused callers: not owner, owner in another role, turned-off owner, other company, unverified, signed out", async () => {
    const { cid } = await company();
    const other = await company();
    const data = { cid, email: mail("x"), name: "P", role: "technician" };
    for (const uid of ["tech1", "disp1", "ownerAsTech", "ownerOff", "nobody"]) {
      assert.strictEqual(await errCode(inv.createInvite(db, auth, { caller: owner(uid), data })), "permission-denied", uid);
    }
    assert.strictEqual(await errCode(inv.createInvite(db, auth, { caller: owner("mainO"), data: { ...data, cid: uniq("nocompany") } })), "permission-denied");
    // The other company's main owner is "mainO" there too, but as a different company: use a uid only there.
    await seedDocs(db, { [`${other.C}/members/onlyThere`]: { name: "O", role: "owner", active: true } });
    assert.strictEqual(await errCode(inv.createInvite(db, auth, { caller: owner("onlyThere"), data })), "permission-denied");
    assert.strictEqual(await errCode(inv.createInvite(db, auth, { caller: { uid: "mainO", token: { email_verified: false } }, data })), "permission-denied");
    assert.strictEqual(await errCode(inv.createInvite(db, auth, { caller: { uid: "mainO", token: {} }, data })), "permission-denied");
    assert.strictEqual(await errCode(inv.createInvite(db, auth, { caller: { uid: "mainO", token: { email_verified: "true" } }, data })), "permission-denied");
    assert.strictEqual(await errCode(inv.createInvite(db, auth, { caller: null, data })), "unauthenticated");
    assert.strictEqual((await db.collection("invites").where("cid", "==", cid).get()).size, 0);
    assert.strictEqual((await auditOf(cid)).length, 0);
  });

  test("bad input: invalid-argument", async () => {
    const { cid } = await company();
    const ok = { cid, email: mail("b"), name: "P", role: "technician" };
    for (const chg of [{ cid: "bad/id" }, { cid: "" }, { email: "nope" }, { email: "a@b" }, { email: 5 }, { name: "" }, { name: "   " },
      { name: "x".repeat(101) }, { name: "a\nb" }, { name: 3 }]) {
      assert.strictEqual(await errCode(inv.createInvite(db, auth, { caller: owner("mainO"), data: { ...ok, ...chg } })), "invalid-argument", JSON.stringify(chg));
    }
    assert.strictEqual(await errCode(inv.createInvite(db, auth, { caller: owner("mainO"), data: null })), "invalid-argument");
  });

  test("already-exists: an open invite for the same email (any case), or the email is already a member here", async () => {
    const { cid, C } = await company();
    const email = mail("dup");
    await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email, name: "P", role: "technician" } });
    assert.strictEqual(await errCode(inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: email.toUpperCase(), name: "P", role: "dispatcher" } })), "already-exists");
    // A member of this company with an Auth account for that email.
    const m = mail("member");
    const u = await auth.createUser({ email: m, password: PW });
    await seedDocs(db, { [`${C}/members/${u.uid}`]: { name: "M", role: "technician", active: true } });
    assert.strictEqual(await errCode(inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: m, name: "M", role: "technician" } })), "already-exists");
    // The same account is NOT refused for another company (that would tell this owner he is elsewhere).
    const other = await company();
    const r = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid: other.cid, email: m, name: "M", role: "technician" } });
    assert.match(r.code, CODE_RE);
  });

  test("an expired, used or canceled invite for the email does not block a new one", async () => {
    const { cid } = await company();
    const email = mail("again");
    const t0 = Date.now();
    await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email, name: "P", role: "technician" }, nowMs: t0 - 8 * DAY });
    const r = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email, name: "P", role: "technician" }, nowMs: t0 });
    assert.match(r.code, CODE_RE);
  });

  test("at most 50 open invites per company (resource-exhausted); expired / used ones do not count", async () => {
    const { cid } = await company();
    const now = Date.now();
    const docs = {};
    for (let i = 0; i < 49; i++) {
      docs[`invites/${cid}_open${i}`] = { cid, codeHash: `h${cid}${i}`, email: `o${i}@example.test`, name: "P", role: "technician", status: "open",
        createdAt: Timestamp.fromMillis(now), expiresAt: Timestamp.fromMillis(now + DAY), createdById: "mainO" };
    }
    for (let i = 0; i < 5; i++) {
      docs[`invites/${cid}_old${i}`] = { cid, codeHash: `x${cid}${i}`, email: `x${i}@example.test`, name: "P", role: "technician", status: "open",
        createdAt: Timestamp.fromMillis(now - 9 * DAY), expiresAt: Timestamp.fromMillis(now - 2 * DAY), createdById: "mainO" };
      docs[`invites/${cid}_used${i}`] = { ...docs[`invites/${cid}_old${i}`], expiresAt: Timestamp.fromMillis(now + DAY), status: "used" };
    }
    await seedDocs(db, docs);
    await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: mail("fiftieth"), name: "P", role: "technician" } });
    assert.strictEqual(await errCode(inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: mail("fiftyfirst"), name: "P", role: "technician" } })), "resource-exhausted");
  });
});

// An open invite made by owner2 (a new company unless opts.co).
async function invite(role = "technician", opts = {}) {
  const co = opts.co || await company();
  const email = opts.email || mail("join");
  const r = await inv.createInvite(db, auth, { caller: owner("owner2"), data: { cid: co.cid, email, name: "Invited Name", role }, nowMs: opts.nowMs });
  return { ...co, email, code: r.code, inviteId: r.inviteId };
}
const redeem = (data, extra = {}) => inv.redeemInvite(db, auth, { data, ip: extra.ip || uniq("ip-"), nowMs: extra.nowMs, log: { error() {} } });

describe("redeemInvite", () => {

  test("success: account (not verified, password set), member + roleLog + private + userCompanies + invite used + audit", async () => {
    const I = await invite("dispatcher");
    const t0 = Date.now();
    const r = await redeem({ code: I.code, email: I.email.toUpperCase(), name: "  Nina Newbie ", password: PW }, { nowMs: t0 });
    assert.deepStrictEqual(r, { ok: true });
    const u = await auth.getUserByEmail(I.email);
    assert.strictEqual(u.emailVerified, false);
    assert.strictEqual(u.displayName, "Nina Newbie");
    assert.ok((await signInRest(I.email, PW)).ok, "the new password works");
    const m = (await db.doc(`${I.C}/members/${u.uid}`).get()).data();
    assert.deepStrictEqual(Object.keys(m).sort(), ["active", "createdAt", "inviteName", "name", "nameConfirmed", "role", "roleLogId"]);
    assert.deepStrictEqual({ name: m.name, role: m.role, active: m.active, createdAt: m.createdAt, inviteName: m.inviteName, nameConfirmed: m.nameConfirmed },
      { name: "Nina Newbie", role: "dispatcher", active: true, createdAt: new Date(t0).toISOString(), inviteName: "Invited Name", nameConfirmed: false });
    const log = (await db.doc(`${I.C}/members/${u.uid}/roleLog/${m.roleLogId}`).get()).data();
    assert.deepStrictEqual({ byId: log.byId, role: log.role, change: log.change }, { byId: "owner2", role: "dispatcher", change: "create" });
    assert.ok(log.at && typeof log.at.toMillis === "function", "roleLog at = server time");
    assert.deepStrictEqual((await db.doc(`${I.C}/members/${u.uid}/private/main`).get()).data(), { email: I.email.toLowerCase() });
    assert.deepStrictEqual((await db.doc(`userCompanies/${u.uid}`).get()).data(), { companies: { [I.cid]: { role: "dispatcher", active: true } } });
    const v = (await db.doc(`invites/${I.inviteId}`).get()).data();
    assert.strictEqual(v.status, "used");
    assert.strictEqual(v.usedByUid, u.uid);
    assert.ok(!("redeemToken" in v) && !("redeemStartedAt" in v), "the lock fields are gone");
    const audit = await auditOf(I.cid);
    assert.ok(audit.some((a) => a.type === "invite" && a.byId === u.uid && /Invite used: Nina Newbie .*the owner wrote "Invited Name"/.test(a.what)));
    assert.ok(!audit.some((a) => texts(a).some((x) => x.includes(PW) || x.includes(normalizeCode(I.code)))), "no password or code in the audit log");
    // The rules let the person read his own docs. (Owner edits of this member card need the rules change for
    // inviteName / nameConfirmed: not tested here, see the report.)
    const as = (uid) => env.authenticatedContext(uid, { email_verified: true }).firestore();
    assert.ok((await getDoc(doc(as(u.uid), `${I.C}/members/${u.uid}`))).exists());
    assert.ok((await getDoc(doc(as(u.uid), `userCompanies/${u.uid}`))).exists());
    assert.ok((await getDoc(doc(as(u.uid), `${I.C}/members/${u.uid}/private/main`))).exists());
    assert.strictEqual((await getDocs(collection(as(u.uid), `${I.C}/members`))).size >= 2, true, "an active member lists the team");
    // The invite collection is closed to the app (no rule): not even the new member or the owner reads it.
    await assert.rejects(getDoc(doc(as("mainO"), `invites/${I.inviteId}`)));
    await assert.rejects(getDocs(collection(as("mainO"), "invites")));
  });

  test("typing help: lower case, spaces, no dashes, O for 0 and I/L for 1 all work", async () => {
    const I = await invite();
    const typed = I.code.toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l");
    assert.deepStrictEqual(await redeem({ code: typed, email: I.email, name: "P", password: PW }), { ok: true });
  });

  test("not-found: unknown or malformed code; no account made", async () => {
    const I = await invite();
    const email = I.email;
    const flip = (c) => (c[0] === "A" ? "B" : "A") + c.slice(1);
    for (const code of [flip(I.code), "ABCD-2345", "", "x".repeat(64), I.code + "A"]) {
      assert.strictEqual(await errCode(redeem({ code, email, name: "P", password: PW })), "not-found", code);
    }
    assert.ok(await noAccount(email));
  });

  test("failed-precondition: used, canceled or expired; permission-denied: another email; no account made", async () => {
    const used = await invite();
    await redeem({ code: used.code, email: used.email, name: "P", password: PW });
    assert.strictEqual(await errCode(redeem({ code: used.code, email: used.email, name: "P", password: PW })), "failed-precondition");
    assert.strictEqual(await errCode(redeem({ code: used.code, email: mail("late"), name: "P", password: PW })), "failed-precondition");

    const canceled = await invite();
    await inv.cancelInvite(db, auth, { caller: owner("mainO"), data: { cid: canceled.cid, inviteId: canceled.inviteId } });
    assert.strictEqual(await errCode(redeem({ code: canceled.code, email: canceled.email, name: "P", password: PW })), "failed-precondition");
    assert.ok(await noAccount(canceled.email));

    const t0 = Date.now();
    const exp = await invite("technician", { nowMs: t0 - 7 * DAY - 1000 });
    assert.strictEqual(await errCode(redeem({ code: exp.code, email: exp.email, name: "P", password: PW }, { nowMs: t0 })), "failed-precondition");
    assert.ok(await noAccount(exp.email));
    // Just inside the 7 days it still works.
    const fresh = await invite("technician", { nowMs: t0 - 7 * DAY + 60000 });
    assert.deepStrictEqual(await redeem({ code: fresh.code, email: fresh.email, name: "P", password: PW }, { nowMs: t0 }), { ok: true });

    const wrong = await invite();
    const other = mail("wrong");
    assert.strictEqual(await errCode(redeem({ code: wrong.code, email: other, name: "P", password: PW })), "permission-denied");
    assert.ok(await noAccount(other));
    assert.strictEqual((await db.doc(`invites/${wrong.inviteId}`).get()).data().status, "open", "a wrong-email try does not use the invite");
  });

  test("invalid-argument: password under 10 or over 128, bad email, bad name, no code", async () => {
    const I = await invite();
    const ok = { code: I.code, email: I.email, name: "P", password: PW };
    for (const chg of [{ password: "123456789" }, { password: "x".repeat(129) }, { password: 1234567890 }, { email: "nope" }, { name: "" },
      { name: "x".repeat(101) }, { code: 5 }, { code: null }]) {
      assert.strictEqual(await errCode(redeem({ ...ok, ...chg })), "invalid-argument", JSON.stringify(chg));
    }
    assert.ok(await noAccount(I.email));
    assert.deepStrictEqual(await redeem({ ...ok, password: "x".repeat(10) }), { ok: true }, "exactly 10 is enough");
  });

  test("already-exists: an account with this email exists and the call is not signed in; the invite is open again", async () => {
    const I = await invite();
    await auth.createUser({ email: I.email, password: PW });
    assert.strictEqual(await errCode(redeem({ code: I.code, email: I.email, name: "P", password: PW })), "already-exists");
    const v = (await db.doc(`invites/${I.inviteId}`).get()).data();
    assert.strictEqual(v.status, "open");
    assert.ok(!("redeemUid" in v) && !("redeemToken" in v) && !("redeemMode" in v));
  });

  test("lock: two redeems of one code at the same moment - exactly one wins, the other gets failed-precondition", async () => {
    const I = await invite();
    const res = await Promise.allSettled([1, 2].map(() => redeem({ code: I.code, email: I.email, name: "P", password: PW })));
    const bad = res.filter((r) => r.status === "rejected").map((r) => r.reason.code);
    assert.strictEqual(res.filter((r) => r.status === "fulfilled").length, 1, JSON.stringify(bad));
    assert.deepStrictEqual(bad, ["failed-precondition"]);
    const members = (await db.collection(`${I.C}/members`).get()).docs.filter((d) => !["mainO", "owner2", "ownerAsTech", "ownerOff", "tech1", "disp1"].includes(d.id));
    assert.strictEqual(members.length, 1);
    assert.strictEqual(members[0].id, (await auth.getUserByEmail(I.email)).uid);
  });

  test("lock: a fresh lock refuses others (not counted); after STALE_MS a new try takes it over with the same uid", async () => {
    const I = await invite();
    const t0 = Date.now();
    const ghost = uniq("ghost");
    await db.doc(`invites/${I.inviteId}`).update({ status: "redeeming", redeemToken: "old", redeemStartedAt: Timestamp.fromMillis(t0),
      redeemUid: ghost, redeemMode: "new" });
    const email = I.email;
    assert.strictEqual(await errCode(redeem({ code: I.code, email, name: "P", password: PW }, { nowMs: t0 + 1000 })), "failed-precondition");
    assert.strictEqual((await db.doc(`ops/rateLimits/redeem/${rate.keyOf("email", email)}`).get()).exists, false, "not counted");
    assert.deepStrictEqual(await redeem({ code: I.code, email, name: "P", password: PW }, { nowMs: t0 + inv.STALE_MS + 1 }), { ok: true });
    assert.strictEqual((await auth.getUserByEmail(email)).uid, ghost, "the uid named on the invite is the account's uid");
    assert.ok((await db.doc(`${I.C}/members/${ghost}`).get()).exists);
  });

  test("busy (owner Dec 19 2026): a live lock answers failed-precondition with details.reason \"busy\"; a used invite has no such detail", async () => {
    const details = async (p) => { try { await p; } catch (e) { return { code: e.code, details: e.details }; } return { code: "no error" }; };
    const I = await invite();
    const t0 = Date.now();
    await db.doc(`invites/${I.inviteId}`).update({ status: "redeeming", redeemToken: "old", redeemStartedAt: Timestamp.fromMillis(t0),
      redeemUid: uniq("ghost"), redeemMode: "new" });
    const live = await details(redeem({ code: I.code, email: I.email, name: "P", password: PW }, { nowMs: t0 + 1000 }));
    assert.strictEqual(live.code, "failed-precondition");
    assert.deepStrictEqual(live.details, { reason: "busy" });
    const U = await invite();
    await redeem({ code: U.code, email: U.email, name: "P", password: PW });
    const used = await details(redeem({ code: U.code, email: U.email, name: "P", password: PW }));
    assert.strictEqual(used.code, "failed-precondition");
    assert.ok(!(used.details && used.details.reason === "busy"), JSON.stringify(used.details));
  });

  test("orphan (W3): a try that made its account and then stopped is finished by the next try; no second account", async () => {
    const I = await invite();
    const t0 = Date.now();
    const errors = [];
    const crash = Object.assign(new Error("crash"), { code: "test-crash" });
    // Try 1: the account is made, then the save fails AND the clean-up delete fails (server trouble).
    const broken = authWith({ deleteUser: async () => { throw new Error("auth down"); } });
    assert.strictEqual(await errCode(inv.redeemInvite(db, broken, { data: { code: I.code, email: I.email, name: "First", password: PW },
      ip: uniq("ip"), nowMs: t0, log: { error: (...a) => errors.push(a) }, hooks: { afterAccount: async () => { throw crash; } } })), "test-crash");
    const u1 = await auth.getUserByEmail(I.email);
    let v = (await db.doc(`invites/${I.inviteId}`).get()).data();
    assert.deepStrictEqual([v.status, v.redeemUid, v.redeemMode], ["redeeming", u1.uid, "new"], "the invite names the account");
    assert.strictEqual(errors.length, 1, "logged");
    // Inside STALE_MS: refused (the first call might still be running).
    assert.strictEqual(await errCode(redeem({ code: I.code, email: I.email, name: "Second", password: "another-pass-456" }, { nowMs: t0 + 1000 })), "failed-precondition");
    // Later: the same account is reused with the new password and joins.
    assert.deepStrictEqual(await redeem({ code: I.code, email: I.email, name: "Second", password: "another-pass-456" }, { nowMs: t0 + inv.STALE_MS + 1 }), { ok: true });
    const u2 = await auth.getUserByEmail(I.email);
    assert.strictEqual(u2.uid, u1.uid);
    assert.strictEqual(u2.displayName, "Second");
    assert.ok((await signInRest(I.email, "another-pass-456")).ok, "the new password works");
    assert.ok(!(await signInRest(I.email, PW)).ok, "the first password does not");
    assert.ok((await db.doc(`${I.C}/members/${u1.uid}`).get()).exists);
    v = (await db.doc(`invites/${I.inviteId}`).get()).data();
    assert.deepStrictEqual([v.status, v.usedByUid], ["used", u1.uid]);
  });

  test("orphan (W3): the stale account of an invite is NOT reused once it has joined a company (sign in first)", async () => {
    const I = await invite();
    const t0 = Date.now();
    const uid = uniq("joined");
    await auth.createUser({ uid, email: I.email, password: PW });
    await seedDocs(db, { [`userCompanies/${uid}`]: { companies: { otherCo: { role: "technician", active: true } } } });
    await db.doc(`invites/${I.inviteId}`).update({ status: "redeeming", redeemToken: "old", redeemStartedAt: Timestamp.fromMillis(t0 - inv.STALE_MS - 1),
      redeemUid: uid, redeemMode: "new" });
    assert.strictEqual(await errCode(redeem({ code: I.code, email: I.email, name: "P", password: "another-pass-456" }, { nowMs: t0 })), "already-exists");
    assert.ok((await signInRest(I.email, PW)).ok, "password not changed");
    assert.strictEqual((await db.doc(`invites/${I.inviteId}`).get()).data().status, "open");
  });

  test("a failed save deletes the new account and reopens the invite; then a normal redeem works", async () => {
    const I = await invite();
    const boom = Object.assign(new Error("boom"), { code: "test-boom" });
    assert.strictEqual(await errCode(inv.redeemInvite(db, auth, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip"),
      log: { error() {} }, hooks: { afterAccount: async () => { throw boom; } } })), "test-boom");
    assert.ok(await noAccount(I.email), "the account was deleted");
    const v = (await db.doc(`invites/${I.inviteId}`).get()).data();
    assert.strictEqual(v.status, "open");
    assert.ok(!("redeemUid" in v) && !("redeemToken" in v));
    assert.deepStrictEqual(await redeem({ code: I.code, email: I.email, name: "P", password: PW }), { ok: true });
  });

  test("a failed save where a member doc exists for that uid: the account is kept, the invite stays locked", async () => {
    const I = await invite();
    const errors = [];
    // The hook writes a member doc with the new uid before the save (stands for 'somehow there').
    const r = await errCode(inv.redeemInvite(db, auth, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip"),
      log: { error: (...a) => errors.push(a) },
      hooks: { afterAccount: async (uid) => seedDocs(db, { [`${I.C}/members/${uid}`]: { name: "Already", role: "technician", active: true } }) } }));
    assert.strictEqual(r, "already-exists");
    const u = await auth.getUserByEmail(I.email);
    assert.ok(u, "not deleted");
    const v = (await db.doc(`invites/${I.inviteId}`).get()).data();
    assert.deepStrictEqual([v.status, v.redeemUid], ["redeeming", u.uid]);
    assert.strictEqual(errors.length, 1);
  });

  test("the answer lost after the save (commit done): success, the account is kept", async () => {
    const I = await invite();
    const lost = Object.assign(new Error("lost"), { code: "test-lost" });
    assert.deepStrictEqual(await inv.redeemInvite(db, auth, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip"),
      log: { error() {} }, hooks: { afterCommit: async () => { throw lost; } } }), { ok: true });
    const u = await auth.getUserByEmail(I.email);
    assert.ok((await db.doc(`${I.C}/members/${u.uid}`).get()).exists);
    assert.strictEqual((await db.doc(`invites/${I.inviteId}`).get()).data().status, "used");
  });

  test("lock-out fix (W4): 12 junk codes with someone's email do not lock him out; only the IP counts them", async () => {
    const I = await invite();
    const ip = uniq("ip-junk-");
    for (let i = 0; i < 12; i++) {
      assert.strictEqual(await errCode(redeem({ code: `ABCD-EFGH-JKMN-PQRS-TVWX-YZ01-23${ALPHABET[i]}${ALPHABET[i]}`, email: I.email, name: "P", password: PW }, { ip })), "not-found", `try ${i + 1}`);
    }
    assert.strictEqual((await db.doc(`ops/rateLimits/redeem/${rate.keyOf("email", I.email)}`).get()).exists, false, "the email is not counted");
    assert.strictEqual((await db.doc(`ops/rateLimits/redeem/${rate.keyOf("ip", ip)}`).get()).data().count, 12);
    assert.deepStrictEqual(await redeem({ code: I.code, email: I.email, name: "P", password: PW }, { ip }), { ok: true }, "the real code still works");
  });

  test("rate limit: wrong-email tries on a real code count for the typed email; at 10 the answer is resource-exhausted; "
    + "the right code for that email still works; the window ends after the hour", async () => {
    const someone = await invite();
    const victimEmail = mail("victim");
    const mine = await invite("technician", { co: { cid: someone.cid, C: someone.C }, email: victimEmail });
    const t0 = Date.now();
    for (let i = 0; i < 10; i++) {
      assert.strictEqual(await errCode(redeem({ code: someone.code, email: victimEmail, name: "P", password: PW }, { nowMs: t0 + i })), "permission-denied", `try ${i + 1}`);
    }
    assert.strictEqual(await errCode(redeem({ code: someone.code, email: victimEmail, name: "P", password: PW }, { nowMs: t0 + 20 })), "resource-exhausted");
    assert.strictEqual(await errCode(redeem({ code: someone.code, email: victimEmail.toUpperCase(), name: "P", password: PW }, { nowMs: t0 + 21 })), "resource-exhausted", "same email in capitals");
    assert.strictEqual(await errCode(redeem({ code: "ABCD-EFGH-JKMN-PQRS-TVWX-YZ01-2345", email: victimEmail, name: "P", password: PW }, { nowMs: t0 + 22 })), "resource-exhausted", "any failing try");
    // After the hour the real answer comes back.
    assert.strictEqual(await errCode(redeem({ code: someone.code, email: victimEmail, name: "P", password: PW }, { nowMs: t0 + rate.WINDOW_MS + 30 })), "permission-denied");
    // The right code for the victim's email works even while his counter is full.
    assert.deepStrictEqual(await redeem({ code: mine.code, email: victimEmail, name: "P", password: PW }, { nowMs: t0 + 23 }), { ok: true });
  });

  test("rate limit: 30 failures per IP per hour hide later failures for that IP; a right code from that IP still works", async () => {
    const I = await invite();
    const ip = uniq("10.0.0.");
    const t0 = Date.now();
    for (let i = 0; i < 30; i++) {
      assert.strictEqual(await errCode(redeem({ code: "ABCD-EFGH-JKMN-PQRS-TVWX-YZ01-2345", email: mail(`ipx${i}`), name: "P", password: PW }, { ip, nowMs: t0 })), "not-found");
    }
    assert.strictEqual(await errCode(redeem({ code: "ABCD-EFGH-JKMN-PQRS-TVWX-YZ01-2345", email: mail("ipy"), name: "P", password: PW }, { ip, nowMs: t0 })), "resource-exhausted");
    assert.strictEqual(await errCode(redeem({ code: "ABCD-EFGH-JKMN-PQRS-TVWX-YZ01-2345", email: mail("ipz"), name: "P", password: PW }, { ip: uniq("10.0.1."), nowMs: t0 })), "not-found", "another IP");
    assert.deepStrictEqual(await redeem({ code: I.code, email: I.email, name: "P", password: PW }, { ip, nowMs: t0 }), { ok: true });
  });

  test("used and expired tries count for the email; counters: kind, count, windowStartMs, expireAt = now + 2 days; no email or IP", async () => {
    const t0 = Date.now();
    const used = await invite();
    await redeem({ code: used.code, email: used.email, name: "P", password: PW });
    const ip = uniq("ip-count-");
    assert.strictEqual(await errCode(redeem({ code: used.code, email: used.email, name: "P", password: PW }, { ip, nowMs: t0 })), "failed-precondition");
    const exp = await invite("technician", { nowMs: t0 - 8 * DAY });
    assert.strictEqual(await errCode(redeem({ code: exp.code, email: exp.email, name: "P", password: PW }, { ip, nowMs: t0 })), "failed-precondition");
    const snap = await db.doc(`ops/rateLimits/redeem/${rate.keyOf("email", used.email)}`).get();
    assert.deepStrictEqual(Object.keys(snap.data()).sort(), ["count", "expireAt", "kind", "windowStartMs"]);
    assert.deepStrictEqual([snap.data().kind, snap.data().count, snap.data().windowStartMs], ["email", 1, t0]);
    assert.strictEqual(snap.data().expireAt.toMillis(), t0 + rate.TTL_MS);
    assert.strictEqual(rate.TTL_MS, 2 * DAY);
    assert.ok(!texts(snap.data()).some((x) => x.includes(used.email)));
    assert.strictEqual((await db.doc(`ops/rateLimits/redeem/${rate.keyOf("email", exp.email)}`).get()).data().count, 1);
    const ipSnap = await db.doc(`ops/rateLimits/redeem/${rate.keyOf("ip", ip)}`).get();
    assert.strictEqual(ipSnap.data().count, 2);
    assert.ok(!texts(ipSnap.data()).some((x) => x.includes(ip)));
  });
});

describe("redeemInvite signed in (an existing account joins another company)", () => {
  const signed = (uid, email, extra = {}) => ({ uid, token: { email_verified: true, email, ...extra } });
  async function personInCompany1() {
    const co1 = await company();
    const email = mail("multi");
    const r = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid: co1.cid, email, name: "Multi", role: "technician" } });
    await inv.redeemInvite(db, auth, { data: { code: r.code, email, name: "Mo Multi", password: PW }, ip: uniq("ip") });
    const u = await auth.getUserByEmail(email);
    return { co1, email, uid: u.uid };
  }

  test("joins with the SAME account: no new account, password unchanged, both companies in userCompanies", async () => {
    const P = await personInCompany1();
    const co2 = await company();
    const r = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid: co2.cid, email: P.email, name: "Mo (owner typed)", role: "dispatcher" } });
    assert.deepStrictEqual(await inv.redeemInvite(db, auth, { data: { code: r.code }, caller: signed(P.uid, P.email.toUpperCase()), ip: uniq("ip") }), { ok: true });
    assert.strictEqual((await auth.getUserByEmail(P.email)).uid, P.uid);
    assert.ok((await signInRest(P.email, PW)).ok, "same password");
    const m = (await db.doc(`${co2.C}/members/${P.uid}`).get()).data();
    assert.deepStrictEqual([m.name, m.role, m.inviteName, m.nameConfirmed], ["Mo Multi", "dispatcher", "Mo (owner typed)", false], "name = the account's display name");
    assert.deepStrictEqual((await db.doc(`${co2.C}/members/${P.uid}/private/main`).get()).data(), { email: P.email });
    const uc = (await db.doc(`userCompanies/${P.uid}`).get()).data().companies;
    assert.deepStrictEqual(Object.keys(uc).sort(), [P.co1.cid, co2.cid].sort());
    assert.deepStrictEqual(uc[co2.cid], { role: "dispatcher", active: true });
    assert.ok((await auditOf(co2.cid)).some((a) => /with an existing account/.test(a.what)));
    const v = (await db.doc(`invites/${r.inviteId}`).get()).data();
    assert.deepStrictEqual([v.status, v.usedByUid, v.redeemMode], ["used", P.uid, "signedIn"]);
  });

  test("a typed name is used when sent; the unsigned way with that email gets already-exists (sign in first)", async () => {
    const P = await personInCompany1();
    const co2 = await company();
    const r = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid: co2.cid, email: P.email, name: "Mo", role: "technician" } });
    assert.strictEqual(await errCode(inv.redeemInvite(db, auth, { data: { code: r.code, email: P.email, name: "Mo", password: "x".repeat(12) }, ip: uniq("ip") })), "already-exists");
    assert.ok((await signInRest(P.email, PW)).ok, "password not changed");
    assert.deepStrictEqual(await inv.redeemInvite(db, auth, { data: { code: r.code, email: P.email, name: " Mohammed M " }, caller: signed(P.uid, P.email), ip: uniq("ip") }), { ok: true });
    assert.strictEqual((await db.doc(`${co2.C}/members/${P.uid}`).get()).data().name, "Mohammed M");
  });

  test("refused: unverified email, another email in the token or in data, no email, already a member (invite open again)", async () => {
    const P = await personInCompany1();
    const co2 = await company();
    const r = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid: co2.cid, email: P.email, name: "Mo", role: "technician" } });
    const call = (caller, data = { code: r.code }) => errCode(inv.redeemInvite(db, auth, { data, caller, ip: uniq("ip") }));
    assert.strictEqual(await call({ uid: P.uid, token: { email_verified: false, email: P.email } }), "permission-denied");
    assert.strictEqual(await call(signed(P.uid, mail("other"))), "permission-denied");
    assert.strictEqual(await call(signed(P.uid, P.email), { code: r.code, email: mail("other2") }), "permission-denied");
    assert.strictEqual(await call({ uid: P.uid, token: { email_verified: true } }), "permission-denied");
    assert.strictEqual((await db.doc(`invites/${r.inviteId}`).get()).data().status, "open");
    // Already a member of co2 (added another way meanwhile): already-exists, the invite is open again.
    await seedDocs(db, { [`${co2.C}/members/${P.uid}`]: { name: "Mo", role: "technician", active: true } });
    assert.strictEqual(await call(signed(P.uid, P.email)), "already-exists");
    const v = (await db.doc(`invites/${r.inviteId}`).get()).data();
    assert.strictEqual(v.status, "open");
    assert.ok(!("redeemUid" in v));
    assert.ok((await auth.getUserByEmail(P.email)), "the account is never deleted on the signed-in way");
  });
});

describe("cleanupStaleRedeems (daily)", () => {
  test("after 24 h: a never-joined new account is deleted and the invite reopened; a saved member marks it used; "
    + "a signed-in account and an account in a company are kept; a lock under 24 h is left alone", async () => {
    const t0 = Date.now();
    const old = Timestamp.fromMillis(t0 - inv.CLEANUP_AFTER_MS - 1000);
    const lock = async (I, extra) => db.doc(`invites/${I.inviteId}`).update({ status: "redeeming", redeemToken: uniq("tok"), redeemStartedAt: old, redeemMode: "new", ...extra });
    // a) orphan account
    const a = await invite();
    const ua = await auth.createUser({ uid: uniq("orph"), email: a.email, password: PW });
    await lock(a, { redeemUid: ua.uid });
    // b) member saved, answer lost
    const b = await invite();
    const ub = uniq("saved");
    await seedDocs(db, { [`${b.C}/members/${ub}`]: { name: "B", role: "technician", active: true } });
    await lock(b, { redeemUid: ub });
    // c) signed-in mode: never deleted
    const c = await invite();
    const uc = await auth.createUser({ uid: uniq("sgn"), email: c.email, password: PW });
    await lock(c, { redeemUid: uc.uid, redeemMode: "signedIn" });
    // d) new account that is in a company
    const d = await invite();
    const ud = await auth.createUser({ uid: uniq("inco"), email: d.email, password: PW });
    await seedDocs(db, { [`userCompanies/${ud.uid}`]: { companies: { x: { role: "technician", active: true } } } });
    await lock(d, { redeemUid: ud.uid });
    // e) under 24 h
    const e = await invite();
    const ue = await auth.createUser({ uid: uniq("young"), email: e.email, password: PW });
    await lock(e, { redeemUid: ue.uid, redeemStartedAt: Timestamp.fromMillis(t0 - inv.CLEANUP_AFTER_MS + 60000) });
    // f) account already gone
    const f = await invite();
    await lock(f, { redeemUid: uniq("gone") });

    let saved = null;
    const warns = [];
    const summary = await inv.cleanupStaleRedeems({ db, auth, now: () => t0, log: { warn: (...x) => warns.push(x), error() {} },
      store: { save: async (cursor, s) => { saved = s; } } });
    const st = async (I) => (await db.doc(`invites/${I.inviteId}`).get()).data();
    assert.ok(await noAccount(a.email), "a: deleted");
    assert.strictEqual((await st(a)).status, "open");
    assert.ok(!("redeemUid" in (await st(a))) && !("redeemToken" in (await st(a))));
    assert.deepStrictEqual([(await st(b)).status, (await st(b)).usedByUid], ["used", ub]);
    assert.ok(!(await noAccount(c.email)), "c: kept");
    assert.strictEqual((await st(c)).status, "open");
    assert.ok(!(await noAccount(d.email)), "d: kept");
    assert.strictEqual((await st(d)).status, "open");
    assert.ok(warns.length >= 1);
    assert.strictEqual((await st(e)).status, "redeeming", "e: under 24 h, untouched");
    assert.ok(!(await noAccount(e.email)));
    assert.strictEqual((await st(f)).status, "open", "f: no account to delete, reopened");
    assert.ok(summary.accountsDeleted >= 1 && summary.markedUsed >= 1 && summary.reopened >= 4 && summary.kept >= 1, JSON.stringify(summary));
    assert.deepStrictEqual(saved, summary);
    // a's invite can be used again now.
    assert.deepStrictEqual(await redeem({ code: a.code, email: a.email, name: "P", password: PW }, { nowMs: t0 }), { ok: true });
  });

  test("stops early when the time budget is up", async () => {
    const s = await inv.cleanupStaleRedeems({ db, auth, deadline: { timeUp: () => true }, log: { warn() {}, error() {} } });
    const any = !(await db.collection("invites").where("status", "==", "redeeming").limit(1).get()).empty;
    assert.strictEqual(s.stoppedEarly, any);
    assert.strictEqual(s.checked, 0);
  });
});

describe("cancelInvite and listInvites", () => {
  test("cancel: owner only, same company only, once; audit line", async () => {
    const { cid } = await company();
    const other = await company();
    const r = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: mail("c"), name: "Cara", role: "technician" } });
    for (const uid of ["tech1", "ownerAsTech", "ownerOff"]) {
      assert.strictEqual(await errCode(inv.cancelInvite(db, auth, { caller: owner(uid), data: { cid, inviteId: r.inviteId } })), "permission-denied", uid);
    }
    assert.strictEqual(await errCode(inv.cancelInvite(db, auth, { caller: { uid: "mainO", token: { email_verified: false } }, data: { cid, inviteId: r.inviteId } })), "permission-denied");
    // The other company's owner, naming his own company: the invite is not his -> not-found.
    assert.strictEqual(await errCode(inv.cancelInvite(db, auth, { caller: owner("mainO"), data: { cid: other.cid, inviteId: r.inviteId } })), "not-found");
    assert.strictEqual(await errCode(inv.cancelInvite(db, auth, { caller: owner("mainO"), data: { cid, inviteId: "nope" } })), "not-found");
    assert.strictEqual(await errCode(inv.cancelInvite(db, auth, { caller: owner("mainO"), data: { cid, inviteId: "a/b" } })), "invalid-argument");
    assert.deepStrictEqual(await inv.cancelInvite(db, auth, { caller: owner("owner2"), data: { cid, inviteId: r.inviteId } }), { canceled: true });
    const v = (await db.doc(`invites/${r.inviteId}`).get()).data();
    assert.deepStrictEqual([v.status, v.canceledById], ["canceled", "owner2"]);
    let again = null;
    try { await inv.cancelInvite(db, auth, { caller: owner("mainO"), data: { cid, inviteId: r.inviteId } }); } catch (e) { again = e; }
    assert.strictEqual(again && again.code, "failed-precondition");
    assert.ok(!(again.details && again.details.reason === "busy"), "an already canceled invite is not 'busy': " + JSON.stringify(again.details));
    assert.ok((await auditOf(cid)).some((a) => /Invite canceled: Cara/.test(a.what) && a.byId === "owner2"));
    // An invite being redeemed this minute (status "redeeming", lock under 10 min) is not canceled.
    const busy = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: mail("busy"), name: "Bea", role: "technician" } });
    await db.doc(`invites/${busy.inviteId}`).update({ status: "redeeming", redeemToken: "t", redeemStartedAt: Timestamp.now(), redeemUid: "u1", redeemMode: "new" });
    assert.strictEqual(await errCode(inv.cancelInvite(db, auth, { caller: owner("mainO"), data: { cid, inviteId: busy.inviteId } })), "failed-precondition");
    assert.strictEqual((await db.doc(`invites/${busy.inviteId}`).get()).data().redeemToken, "t", "the lock is untouched");
  });

  test("list: owner only, this company only, statuses, never a code or a hash", async () => {
    const { cid } = await company();
    const other = await company();
    const t0 = Date.now();
    const a = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: mail("la"), name: "A", role: "technician" }, nowMs: t0 - 8 * DAY });
    const b = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: mail("lb"), name: "B", role: "dispatcher" }, nowMs: t0 - 1000 });
    const c = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: mail("lc"), name: "C", role: "accountant" }, nowMs: t0 });
    await inv.cancelInvite(db, auth, { caller: owner("mainO"), data: { cid, inviteId: b.inviteId } });
    await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid: other.cid, email: mail("ld"), name: "D", role: "technician" } });
    // A running redeem shows as "joining" with since-when (and never shows its lock fields).
    await db.doc(`invites/${c.inviteId}`).update({ status: "redeeming", redeemToken: "t", redeemStartedAt: Timestamp.fromMillis(t0 - 5000), redeemUid: "u1", redeemMode: "new" });
    const r = await inv.listInvites(db, { caller: owner("owner2"), data: { cid }, nowMs: t0 });
    assert.deepStrictEqual(r.invites.map((x) => [x.id, x.status, x.joiningSince]), [[c.inviteId, "joining", new Date(t0 - 5000).toISOString()],
      [b.inviteId, "canceled", null], [a.inviteId, "expired", null]]);
    const json = JSON.stringify(r);
    assert.ok(!/codeHash|redeemToken|redeemUid|redeemDeleting|deletingAt/.test(json));
    for (const x of [a, b, c]) {
      assert.ok(!json.includes(codeHash(normalizeCode(x.code))) && !json.includes(normalizeCode(x.code)));
    }
    assert.deepStrictEqual(Object.keys(r.invites[0]).sort(), ["canceledAt", "createdAt", "createdBy", "createdById", "email", "expiresAt", "id", "joiningSince", "name", "role", "status", "usedAt", "usedByUid"]);
    for (const uid of ["tech1", "disp1", "ownerAsTech", "ownerOff"]) {
      assert.strictEqual(await errCode(inv.listInvites(db, { caller: owner(uid), data: { cid } })), "permission-denied", uid);
    }
    assert.strictEqual(await errCode(inv.listInvites(db, { caller: { uid: "mainO", token: {} }, data: { cid } })), "permission-denied");
  });
});

// Fix round 2: W-a (mark "deleting" before a delete; a zombie try never deletes an account a newer try uses), W-b, W-c,
// empty IP, owner cancel of a stuck invite (owner decision, Dec 16 2026).
const inviteDoc = async (I) => (await db.doc(`invites/${I.inviteId}`).get()).data();
const KNOWN = ["mainO", "owner2", "ownerAsTech", "ownerOff", "tech1", "disp1"];
const newMembers = async (C) => (await db.collection(`${C}/members`).get()).docs.filter((d) => !KNOWN.includes(d.id)).map((d) => d.id);

describe("redeemInvite fix round 2 (W-a, W-b, W-c, empty IP)", () => {
  test("W-a zombie: try 1 fails its save; before its clean-up, try 2 takes the stale lock over, reuses the account and "
    + "commits; try 1 then does NOT delete the account", async () => {
    const I = await invite();
    const t0 = Date.now();
    const errors = [];
    const crash = Object.assign(new Error("crash"), { code: "test-crash" });
    let try2 = null;
    const r1 = await errCode(inv.redeemInvite(db, auth, { data: { code: I.code, email: I.email, name: "First", password: PW }, ip: uniq("ip"),
      nowMs: t0, log: { error: (...a) => errors.push(a) }, hooks: {
        afterAccount: async () => { throw crash; },
        // Try 1 "pauses" here; meanwhile (after STALE_MS) try 2 runs to the end.
        beforeUndo: async () => { try2 = await redeem({ code: I.code, email: I.email, name: "Second", password: "another-pass-456" }, { nowMs: t0 + inv.STALE_MS + 1 }); },
      } }));
    assert.strictEqual(r1, "test-crash");
    assert.deepStrictEqual(try2, { ok: true });
    const u = await auth.getUserByEmail(I.email); // throws if deleted
    assert.ok((await db.doc(`${I.C}/members/${u.uid}`).get()).exists, "the member points to a live account");
    const v = await inviteDoc(I);
    assert.deepStrictEqual([v.status, v.usedByUid], ["used", u.uid]);
    assert.ok(!("redeemDeleting" in v));
    assert.strictEqual(errors.length, 1);
    assert.strictEqual(errors[0][1].result, "lost");
    assert.ok((await signInRest(I.email, "another-pass-456")).ok);
  });

  test("W-a takenOver: a newer try holds the lock (not finished yet) when try 1 cleans up: account kept, lock untouched", async () => {
    const I = await invite();
    const errors = [];
    let uidSeen = null;
    await errCode(inv.redeemInvite(db, auth, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip"),
      log: { error: (...a) => errors.push(a) }, hooks: {
        afterAccount: async (uid) => { uidSeen = uid; throw new Error("crash"); },
        beforeUndo: async () => db.doc(`invites/${I.inviteId}`).update({ redeemToken: "newer-try" }),
      } }));
    assert.strictEqual((await auth.getUserByEmail(I.email)).uid, uidSeen, "not deleted");
    const v = await inviteDoc(I);
    assert.deepStrictEqual([v.status, v.redeemToken, v.redeemUid, "redeemDeleting" in v], ["redeeming", "newer-try", uidSeen, false]);
    assert.strictEqual(errors[0][1].result, "lost");
  });

  test("W-a: the lock is marked 'deleting' while the account is deleted; a redeem try then is refused (not counted) "
    + "even long after; the invite opens when done", async () => {
    const I = await invite();
    const t0 = Date.now();
    let during = null, tryDuring = null;
    const watchDelete = authWith({ deleteUser: async (u) => {
      during = await inviteDoc(I);
      tryDuring = await errCode(redeem({ code: I.code, email: I.email, name: "P", password: PW }, { nowMs: t0 + 3600 * 1000 }));
      return auth.deleteUser(u);
    } });
    await errCode(inv.redeemInvite(db, watchDelete, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip"), nowMs: t0,
      log: { error() {} }, hooks: { afterAccount: async () => { throw new Error("crash"); } } }));
    assert.deepStrictEqual([during.status, during.redeemDeleting, during.deletingAt.toMillis()], ["redeeming", true, t0]);
    assert.strictEqual(tryDuring, "failed-precondition");
    assert.strictEqual((await db.doc(`ops/rateLimits/redeem/${rate.keyOf("email", I.email)}`).get()).exists, false, "not counted");
    assert.ok(await noAccount(I.email));
    const v = await inviteDoc(I);
    assert.strictEqual(v.status, "open");
    assert.ok(!["redeemUid", "redeemToken", "redeemMode", "redeemDeleting", "deletingAt"].some((k) => k in v));
  });

  test("W-a: a failed delete takes the 'deleting' mark off: the next try (after STALE_MS) reuses the account", async () => {
    const I = await invite();
    const t0 = Date.now();
    const broken = authWith({ deleteUser: async () => { throw new Error("auth down"); } });
    await errCode(inv.redeemInvite(db, broken, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip"), nowMs: t0,
      log: { error() {} }, hooks: { afterAccount: async () => { throw new Error("crash"); } } }));
    const u = await auth.getUserByEmail(I.email);
    const v = await inviteDoc(I);
    assert.deepStrictEqual([v.status, v.redeemUid, "redeemDeleting" in v, "deletingAt" in v], ["redeeming", u.uid, false, false]);
    assert.deepStrictEqual(await redeem({ code: I.code, email: I.email, name: "P", password: PW }, { nowMs: t0 + inv.STALE_MS + 1 }), { ok: true });
    assert.strictEqual((await auth.getUserByEmail(I.email)).uid, u.uid);
  });

  test("unknown = exists: the read after a failed save fails -> the account is kept, the invite stays locked", async () => {
    const I = await invite();
    const errors = [];
    // A Firestore whose member-doc reads fail (only used after the failed save: step C never runs here).
    const flaky = new Proxy(db, { get(t, k) {
      if (k === "doc") return (p) => (p.includes("/members/") ? { get: async () => { throw new Error("read failed"); } } : t.doc(p));
      const x = t[k]; return typeof x === "function" ? x.bind(t) : x;
    } });
    assert.strictEqual(await errCode(inv.redeemInvite(flaky, auth, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip"),
      log: { error: (...a) => errors.push(a) }, hooks: { afterAccount: async () => { throw Object.assign(new Error("x"), { code: "test-x" }); } } })), "test-x");
    const u = await auth.getUserByEmail(I.email);
    const v = await inviteDoc(I);
    assert.deepStrictEqual([v.status, v.redeemUid], ["redeeming", u.uid]);
    assert.strictEqual(errors.length, 1);
    // The clean-up itself failing (beforeUndo stands for any error there): also kept.
    const J = await invite();
    const errs2 = [];
    await errCode(inv.redeemInvite(db, auth, { data: { code: J.code, email: J.email, name: "P", password: PW }, ip: uniq("ip"),
      log: { error: (...a) => errs2.push(a) }, hooks: { afterAccount: async () => { throw new Error("x"); }, beforeUndo: async () => { throw new Error("down"); } } }));
    assert.ok(await auth.getUserByEmail(J.email));
    assert.strictEqual((await inviteDoc(J)).status, "redeeming");
    assert.strictEqual(errs2.length, 1);
  });

  test("W-b: an error looking up the email keeps the lock WITH redeemUid (not 'open'); a later try works", async () => {
    const I = await invite();
    const t0 = Date.now();
    const down = authWith({ getUserByEmail: async () => { throw Object.assign(new Error("auth down"), { code: "auth/internal-error" }); } });
    assert.strictEqual(await errCode(inv.redeemInvite(db, down, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip"), nowMs: t0,
      log: { error() {} } })), "auth/internal-error");
    const v = await inviteDoc(I);
    assert.strictEqual(v.status, "redeeming");
    assert.ok(typeof v.redeemUid === "string" && v.redeemUid.length === 28);
    assert.strictEqual(v.redeemMode, "new");
    // The reuse path: an account of an earlier try exists (made here by hand with that uid); the lookup fails again.
    await auth.createUser({ uid: v.redeemUid, email: I.email, password: PW });
    assert.strictEqual(await errCode(inv.redeemInvite(db, down, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip"),
      nowMs: t0 + inv.STALE_MS + 1, log: { error() {} } })), "auth/internal-error");
    const v2 = await inviteDoc(I);
    assert.deepStrictEqual([v2.status, v2.redeemUid], ["redeeming", v.redeemUid], "the account stays named on the invite");
    assert.deepStrictEqual(await redeem({ code: I.code, email: I.email, name: "P", password: "another-pass-456" }, { nowMs: t0 + 2 * inv.STALE_MS + 2 }), { ok: true });
    assert.strictEqual((await auth.getUserByEmail(I.email)).uid, v.redeemUid);
  });

  test("W-c: updateUser refusing the form on the reuse path keeps the lock with redeemUid; with no account the invite opens", async () => {
    // (Not reachable with the real Auth: the password and name are checked before. Tested with a stub.)
    const I = await invite();
    const t0 = Date.now();
    const uid = uniq("reuse").padEnd(28, "x").slice(0, 28);
    await auth.createUser({ uid, email: I.email, password: PW });
    await db.doc(`invites/${I.inviteId}`).update({ status: "redeeming", redeemToken: "old", redeemStartedAt: Timestamp.fromMillis(t0 - inv.STALE_MS - 1),
      redeemUid: uid, redeemMode: "new" });
    const refuse = authWith({ updateUser: async () => { throw Object.assign(new Error("bad"), { code: "auth/invalid-password" }); },
      createUser: async () => { throw Object.assign(new Error("bad"), { code: "auth/invalid-display-name" }); } });
    assert.strictEqual(await errCode(inv.redeemInvite(db, refuse, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip"), nowMs: t0 })), "invalid-argument");
    const v = await inviteDoc(I);
    assert.deepStrictEqual([v.status, v.redeemUid, v.redeemMode], ["redeeming", uid, "new"]);
    assert.ok((await auth.getUser(uid)), "kept");
    // No account yet (createUser refuses): the invite opens again, no redeemUid.
    const J = await invite();
    assert.strictEqual(await errCode(inv.redeemInvite(db, refuse, { data: { code: J.code, email: J.email, name: "P", password: PW }, ip: uniq("ip") })), "invalid-argument");
    const w = await inviteDoc(J);
    assert.strictEqual(w.status, "open");
    assert.ok(!("redeemUid" in w));
  });

  test("a signed-in try takes over a stale 'new' lock (no account was made); a new-account try takes over a stale "
    + "'signedIn' lock and gets already-exists, the signed-in account untouched", async () => {
    const co1 = await company();
    const email = mail("swap");
    const r1 = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid: co1.cid, email, name: "S", role: "technician" } });
    await inv.redeemInvite(db, auth, { data: { code: r1.code, email, name: "Sam", password: PW }, ip: uniq("ip") });
    const P = await auth.getUserByEmail(email);
    const signed = { uid: P.uid, token: { email_verified: true, email } };
    const t0 = Date.now();
    // a) stale "new" lock with a uid that never got an account
    const I = await invite("dispatcher", { email });
    const ghost = uniq("ghost");
    await db.doc(`invites/${I.inviteId}`).update({ status: "redeeming", redeemToken: "old", redeemStartedAt: Timestamp.fromMillis(t0 - inv.STALE_MS - 1),
      redeemUid: ghost, redeemMode: "new" });
    assert.deepStrictEqual(await inv.redeemInvite(db, auth, { data: { code: I.code }, caller: signed, ip: uniq("ip"), nowMs: t0 }), { ok: true });
    assert.deepStrictEqual(await newMembers(I.C), [P.uid]);
    const v = await inviteDoc(I);
    assert.deepStrictEqual([v.status, v.usedByUid, v.redeemMode], ["used", P.uid, "signedIn"]);
    // b) stale "signedIn" lock of P; a new-account try with P's email
    const J = await invite("technician", { email });
    await db.doc(`invites/${J.inviteId}`).update({ status: "redeeming", redeemToken: "old", redeemStartedAt: Timestamp.fromMillis(t0 - inv.STALE_MS - 1),
      redeemUid: P.uid, redeemMode: "signedIn" });
    assert.strictEqual(await errCode(redeem({ code: J.code, email, name: "X", password: "another-pass-456" }, { nowMs: t0 })), "already-exists");
    assert.ok((await signInRest(email, PW)).ok, "password unchanged");
    const w = await inviteDoc(J);
    assert.strictEqual(w.status, "open");
    assert.ok(!("redeemUid" in w));
    assert.deepStrictEqual(await newMembers(J.C), []);
  });

  test("empty IP: failed tries are counted under one shared 'no IP' key", async () => {
    const key = rate.keyOf("ip", rate.NO_IP);
    await db.doc(`ops/rateLimits/redeem/${key}`).delete();
    for (let i = 0; i < 2; i++) {
      assert.strictEqual(await errCode(inv.redeemInvite(db, auth, { data: { code: "ABCD-2345", email: mail("noip"), name: "P", password: PW }, ip: "" })), "not-found");
    }
    assert.strictEqual((await db.doc(`ops/rateLimits/redeem/${key}`).get()).data().count, 2);
    await db.doc(`ops/rateLimits/redeem/${key}`).delete();
  });
});

describe("stuck invites: cleanup of 'deleting' locks and the owner's cancel (owner decision, Dec 16 2026)", () => {
  const lockIt = (I, extra) => db.doc(`invites/${I.inviteId}`).update({ status: "redeeming", redeemToken: uniq("tok"), redeemMode: "new", ...extra });
  const cancel = (I, nowMs, uid = "mainO") => inv.cancelInvite(db, auth, { caller: owner(uid), data: { cid: I.cid, inviteId: I.inviteId }, nowMs });

  test("cleanup: a 'deleting' lock older than 24 h is finished (account deleted, invite open); a younger one is left; "
    + "markedUsed counts only real changes", async () => {
    const t0 = Date.now();
    const a = await invite();
    const ua = await auth.createUser({ uid: uniq("del"), email: a.email, password: PW });
    await lockIt(a, { redeemUid: ua.uid, redeemStartedAt: Timestamp.fromMillis(t0 - inv.CLEANUP_AFTER_MS - 5000), redeemDeleting: true,
      deletingAt: Timestamp.fromMillis(t0 - inv.CLEANUP_AFTER_MS - 1000) });
    const b = await invite();
    const ub = await auth.createUser({ uid: uniq("dely"), email: b.email, password: PW });
    // started long ago, but marked "deleting" only an hour ago: under 24 h from the newest lock event
    await lockIt(b, { redeemUid: ub.uid, redeemStartedAt: Timestamp.fromMillis(t0 - 3 * inv.CLEANUP_AFTER_MS), redeemDeleting: true,
      deletingAt: Timestamp.fromMillis(t0 - 3600 * 1000) });
    const s = await inv.cleanupStaleRedeems({ db, auth, now: () => t0, log: { warn() {}, error() {} } });
    assert.ok(await noAccount(a.email));
    const va = await inviteDoc(a);
    assert.strictEqual(va.status, "open");
    assert.ok(!["redeemDeleting", "deletingAt", "redeemUid"].some((k) => k in va));
    assert.ok(!(await noAccount(b.email)));
    assert.strictEqual((await inviteDoc(b)).status, "redeeming");
    assert.ok(s.accountsDeleted >= 1, JSON.stringify(s));
    // markedUsed: counted when the job marks the invite used; a second run does not count it again.
    const c = await invite();
    const uc = uniq("mem");
    await seedDocs(db, { [`${c.C}/members/${uc}`]: { name: "C", role: "technician", active: true } });
    await lockIt(c, { redeemUid: uc, redeemStartedAt: Timestamp.fromMillis(t0 - inv.CLEANUP_AFTER_MS - 1000) });
    const before = await inv.cleanupStaleRedeems({ db, auth, now: () => t0, log: { warn() {}, error() {} } });
    assert.strictEqual((await inviteDoc(c)).status, "used");
    assert.ok(before.markedUsed >= 1);
    const again = await inv.cleanupStaleRedeems({ db, auth, now: () => t0, log: { warn() {}, error() {} } });
    assert.strictEqual((await inviteDoc(c)).status, "used");
    assert.ok(again.markedUsed <= before.markedUsed - 1, "the used invite is not counted again");
  });

  test("cancel: a lock under 10 min -> failed-precondition with the 'someone is joining' text; the lock is untouched", async () => {
    const I = await invite();
    const t0 = Date.now();
    await lockIt(I, { redeemUid: uniq("u"), redeemStartedAt: Timestamp.fromMillis(t0 - inv.CANCEL_STUCK_MS + 1000) });
    let err = null;
    try { await cancel(I, t0); } catch (e) { err = e; }
    assert.strictEqual(err && err.code, "failed-precondition");
    assert.strictEqual(err.message, "Someone is joining with this invite right now. Try again in a few minutes.");
    assert.deepStrictEqual(err.details, { reason: "busy" }, "the app tells 'busy' apart from 'already used / changed'");
    assert.strictEqual((await inviteDoc(I)).status, "redeeming");
    // A 'deleting' mark 5 min old (started long ago): still too young.
    const J = await invite();
    await lockIt(J, { redeemUid: uniq("u"), redeemStartedAt: Timestamp.fromMillis(t0 - DAY), redeemDeleting: true, deletingAt: Timestamp.fromMillis(t0 - 5 * 60000) });
    assert.strictEqual(await errCode(cancel(J, t0)), "failed-precondition");
    assert.strictEqual(inv.CANCEL_STUCK_MS, 10 * 60 * 1000);
  });

  test("cancel after 10 min: a new account in no company is deleted, the invite canceled, an audit line; then a new "
    + "invite for that email can be made and used", async () => {
    const I = await invite();
    const t0 = Date.now();
    const u = await auth.createUser({ uid: uniq("half"), email: I.email, password: PW });
    await lockIt(I, { redeemUid: u.uid, redeemStartedAt: Timestamp.fromMillis(t0 - inv.CANCEL_STUCK_MS - 1) });
    const listed = (await inv.listInvites(db, { caller: owner("mainO"), data: { cid: I.cid }, nowMs: t0 })).invites.find((x) => x.id === I.inviteId);
    assert.deepStrictEqual([listed.status, listed.joiningSince], ["joining", new Date(t0 - inv.CANCEL_STUCK_MS - 1).toISOString()]);
    assert.deepStrictEqual(await cancel(I, t0, "owner2"), { canceled: true });
    assert.ok(await noAccount(I.email));
    const v = await inviteDoc(I);
    assert.deepStrictEqual([v.status, v.canceledById], ["canceled", "owner2"]);
    assert.ok(!["redeemUid", "redeemToken", "redeemMode", "redeemDeleting", "deletingAt", "redeemStartedAt"].some((k) => k in v));
    assert.ok((await auditOf(I.cid)).some((a) => a.byId === "owner2" && a.what === `Invite canceled: Invited Name (${I.email}) as technician. Invite ${I.inviteId}.`));
    assert.strictEqual(await errCode(redeem({ code: I.code, email: I.email, name: "P", password: PW })), "failed-precondition");
    const again = await invite("technician", { co: { cid: I.cid, C: I.C }, email: I.email });
    assert.deepStrictEqual(await redeem({ code: again.code, email: I.email, name: "P", password: PW }), { ok: true });
  });

  test("cancel after 10 min: a member doc exists -> marked used, not canceled; signed-in mode or an account in a "
    + "company -> kept, canceled; a stuck 'deleting' lock -> finished and canceled", async () => {
    const t0 = Date.now();
    const old = Timestamp.fromMillis(t0 - inv.CANCEL_STUCK_MS - 1);
    // member doc exists
    const a = await invite();
    const ua = uniq("mem");
    await seedDocs(db, { [`${a.C}/members/${ua}`]: { name: "A", role: "technician", active: true } });
    await lockIt(a, { redeemUid: ua, redeemStartedAt: old });
    assert.deepStrictEqual(await cancel(a, t0), { canceled: false, used: true });
    assert.deepStrictEqual([(await inviteDoc(a)).status, (await inviteDoc(a)).usedByUid], ["used", ua]);
    // signed-in mode
    const b = await invite();
    const ub = await auth.createUser({ uid: uniq("sgn"), email: b.email, password: PW });
    await lockIt(b, { redeemUid: ub.uid, redeemMode: "signedIn", redeemStartedAt: old });
    assert.deepStrictEqual(await cancel(b, t0), { canceled: true });
    assert.ok(!(await noAccount(b.email)), "signed-in account kept");
    assert.strictEqual((await inviteDoc(b)).status, "canceled");
    // new account that is in a company
    const c = await invite();
    const uc = await auth.createUser({ uid: uniq("inco"), email: c.email, password: PW });
    await seedDocs(db, { [`userCompanies/${uc.uid}`]: { companies: { x: { role: "technician", active: true } } } });
    await lockIt(c, { redeemUid: uc.uid, redeemStartedAt: old });
    assert.deepStrictEqual(await cancel(c, t0), { canceled: true });
    assert.ok(!(await noAccount(c.email)), "account in a company kept");
    assert.strictEqual((await inviteDoc(c)).status, "canceled");
    // a "deleting" lock left by a stopped redeem (its mark 11 min old)
    const d = await invite();
    const ud = await auth.createUser({ uid: uniq("deld"), email: d.email, password: PW });
    await lockIt(d, { redeemUid: ud.uid, redeemStartedAt: old, redeemDeleting: true, deletingAt: old });
    assert.deepStrictEqual(await cancel(d, t0), { canceled: true });
    assert.ok(await noAccount(d.email));
    assert.strictEqual((await inviteDoc(d)).status, "canceled");
  });

  test("cancel vs a zombie redeem: the owner cancels a stuck lock; the old try resumes and changes nothing", async () => {
    const I = await invite();
    const t0 = Date.now();
    const errors = [];
    let cancelRes = null;
    await errCode(inv.redeemInvite(db, auth, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip"), nowMs: t0,
      log: { error: (...a) => errors.push(a) }, hooks: {
        afterAccount: async () => { throw new Error("crash"); },
        beforeUndo: async () => { cancelRes = await cancel(I, t0 + inv.CANCEL_STUCK_MS + 1); },
      } }));
    assert.deepStrictEqual(cancelRes, { canceled: true });
    assert.ok(await noAccount(I.email), "the cancel removed the half-made account");
    assert.strictEqual((await inviteDoc(I)).status, "canceled", "the old try did not reopen it");
    assert.strictEqual(errors[0][1].result, "lost");
  });
});

describe("through the Functions emulator (callables)", () => {
  test("createInvite -> redeemInvite (no sign-in) -> listInvites; error statuses as the app maps them", async () => {
    const { cid, C } = await company();
    const email = mail("callable");
    const c = await callFn("createInvite", { cid, email, name: "Cal", role: "technician" }, "mainO");
    assert.strictEqual(c.status, 200, JSON.stringify(c.body));
    assert.match(c.body.result.code, CODE_RE);
    const bad = await callFn("redeemInvite", { code: c.body.result.code, email: mail("other"), name: "Cal", password: PW }, null);
    assert.deepStrictEqual([bad.status, bad.body.error.status], [403, "PERMISSION_DENIED"]);
    const nf = await callFn("redeemInvite", { code: "ABCD-2345", email, name: "Cal", password: PW }, null);
    assert.strictEqual(nf.body.error.status, "NOT_FOUND");
    const ia = await callFn("redeemInvite", { code: c.body.result.code, email, name: "Cal", password: "short" }, null);
    assert.strictEqual(ia.body.error.status, "INVALID_ARGUMENT");
    const ok = await callFn("redeemInvite", { code: c.body.result.code, email, name: "Cal", password: PW }, null);
    assert.deepStrictEqual([ok.status, ok.body.result], [200, { ok: true }], JSON.stringify(ok.body));
    const u = await auth.getUserByEmail(email);
    assert.ok((await db.doc(`${C}/members/${u.uid}`).get()).exists);
    const again = await callFn("redeemInvite", { code: c.body.result.code, email, name: "Cal", password: PW }, null);
    assert.ok(["ALREADY_EXISTS", "FAILED_PRECONDITION"].includes(again.body.error.status));
    const list = await callFn("listInvites", { cid }, "owner2");
    assert.strictEqual(list.body.result.invites[0].status, "used");
    assert.ok(!JSON.stringify(list.body).includes("codeHash"));
  });

  test("redeemInvite passes the request to clientIp: the right-most X-Forwarded-For entry is the counted IP; a stuck "
    + "invite canceled through the callable", async () => {
    const hub = await (await fetch(`http://${process.env.FIREBASE_EMULATOR_HUB}/emulators`)).json();
    const ip = `198.51.100.${Math.floor(Math.random() * 200) + 1}-${uniq("x")}`;
    const res = await fetch(`http://${hub.functions.host}:${hub.functions.port}/${PROJECT}/northamerica-northeast2/redeemInvite`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": `203.0.113.9, ${ip}` },
      body: JSON.stringify({ data: { code: "ABCD-2345", email: mail("xff"), name: "X", password: PW } }) });
    const body = await res.json();
    assert.strictEqual(body.error && body.error.status, "NOT_FOUND", JSON.stringify(body));
    const snap = await db.doc(`ops/rateLimits/redeem/${rate.keyOf("ip", ip)}`).get();
    assert.ok(snap.exists && snap.data().count === 1, "counted under the right-most X-Forwarded-For entry");
    assert.strictEqual((await db.doc(`ops/rateLimits/redeem/${rate.keyOf("ip", "203.0.113.9")}`).get()).exists, false, "not the left-most");
    // cancelInvite through the callable (index.js passes getAuth()): a stuck new-account lock older than 10 min.
    const I = await invite();
    const u = await auth.createUser({ uid: uniq("cstk"), email: I.email, password: PW });
    await db.doc(`invites/${I.inviteId}`).update({ status: "redeeming", redeemToken: "t", redeemMode: "new", redeemUid: u.uid,
      redeemStartedAt: Timestamp.fromMillis(Date.now() - inv.CANCEL_STUCK_MS - 60000) });
    const cx = await callFn("cancelInvite", { cid: I.cid, inviteId: I.inviteId }, "mainO");
    assert.deepStrictEqual(cx.body.result, { canceled: true }, JSON.stringify(cx.body));
    assert.ok(await noAccount(I.email));
  });

  test("unverified or signed-out callers are refused by every signed-in callable", async () => {
    const { cid } = await company();
    for (const [name, data] of [["createInvite", { cid, email: mail("u"), name: "U", role: "technician" }], ["listInvites", { cid }],
      ["cancelInvite", { cid, inviteId: "x" }], ["signOutMember", { cid, uid: "tech1" }], ["confirmMemberName", { cid, uid: "tech1" }],
      ["closeProject", { companyId: cid, projectId: "p1" }]]) {
      const r = await callFn(name, data, "mainO", { email_verified: false });
      assert.strictEqual(r.body.error && r.body.error.status, "PERMISSION_DENIED", name + " unverified");
      const r2 = await callFn(name, data, null);
      assert.strictEqual(r2.body.error && r2.body.error.status, "UNAUTHENTICATED", name + " signed out");
    }
    const r = await callFn("createInvite", { cid, email: mail("own"), name: "O", role: "owner" }, "mainO");
    assert.strictEqual(r.body.error.status, "INVALID_ARGUMENT");
    const t = await callFn("createInvite", { cid, email: mail("own"), name: "O", role: "technician" }, "tech1");
    assert.strictEqual(t.body.error.status, "PERMISSION_DENIED");
    const solo = await callFn("createInvite", { cid, email: mail("solo"), name: "S", role: "solo" }, "mainO");
    assert.strictEqual(solo.body.error.status, "INVALID_ARGUMENT");
  });

  test("redeemInvite signed in through the callable: an existing account joins a second company with {code} only", async () => {
    const co1 = await company();
    const co2 = await company();
    const email = mail("calljoin");
    const c1 = await callFn("createInvite", { cid: co1.cid, email, name: "Jo", role: "technician" }, "mainO");
    assert.strictEqual((await callFn("redeemInvite", { code: c1.body.result.code, email, name: "Jo", password: PW }, null)).status, 200);
    const u = await auth.getUserByEmail(email);
    const c2 = await callFn("createInvite", { cid: co2.cid, email, name: "Jo", role: "dispatcher" }, "mainO");
    // Not verified yet (a new account's email starts unverified): refused.
    const unv = await callFn("redeemInvite", { code: c2.body.result.code }, u.uid, { email, email_verified: false });
    assert.strictEqual(unv.body.error.status, "PERMISSION_DENIED");
    // Not signed in, no password: invalid-argument; with a password: already-exists (sign in first).
    assert.strictEqual((await callFn("redeemInvite", { code: c2.body.result.code, email, name: "Jo" }, null)).body.error.status, "INVALID_ARGUMENT");
    assert.strictEqual((await callFn("redeemInvite", { code: c2.body.result.code, email, name: "Jo", password: PW }, null)).body.error.status, "ALREADY_EXISTS");
    const ok = await callFn("redeemInvite", { code: c2.body.result.code }, u.uid, { email });
    assert.deepStrictEqual([ok.status, ok.body.result], [200, { ok: true }], JSON.stringify(ok.body));
    const uc = (await db.doc(`userCompanies/${u.uid}`).get()).data().companies;
    assert.deepStrictEqual(Object.keys(uc).sort(), [co1.cid, co2.cid].sort());
  });
});

// Review of fix round 2 (Dec 19 2026): the paused-earlier-try race at createUser, and a cancel whose account delete fails.
describe("review of round 2: createUser race and cancel with a failing delete", () => {
  test("createUser says email-already-exists because a paused earlier try made OUR uid meanwhile: the lock stays with "
    + "redeemUid (unavailable); a later try reuses that account", async () => {
    const I = await invite();
    const t0 = Date.now();
    let made = null;
    // The lookup before createUser finds nothing; then the "paused try" makes the account with our uid; createUser fails.
    let lookups = 0;
    const racing = authWith({
      getUserByEmail: async (e) => { lookups += 1; if (lookups === 1) throw Object.assign(new Error("none"), { code: "auth/user-not-found" }); return auth.getUserByEmail(e); },
      createUser: async (p) => { made = await auth.createUser(p); throw Object.assign(new Error("exists"), { code: "auth/email-already-exists" }); } });
    assert.strictEqual(await errCode(inv.redeemInvite(db, racing, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip"), nowMs: t0, log: { error() {} } })), "unavailable");
    const v = await inviteDoc(I);
    assert.deepStrictEqual([v.status, v.redeemUid], ["redeeming", made.uid], "the account stays named on the invite");
    assert.deepStrictEqual(await redeem({ code: I.code, email: I.email, name: "P", password: "another-pass-456" }, { nowMs: t0 + inv.STALE_MS + 1 }), { ok: true });
    assert.strictEqual((await auth.getUserByEmail(I.email)).uid, made.uid);
  });

  test("createUser says email-already-exists for SOMEONE ELSE's account (another uid): unlocked, already-exists, that account kept", async () => {
    const I = await invite();
    let other = null;
    let lookups = 0;
    const racing = authWith({
      getUserByEmail: async (e) => { lookups += 1; if (lookups === 1) throw Object.assign(new Error("none"), { code: "auth/user-not-found" }); return auth.getUserByEmail(e); },
      createUser: async () => { other = await auth.createUser({ uid: uniq("other"), email: I.email, password: PW }); throw Object.assign(new Error("exists"), { code: "auth/email-already-exists" }); } });
    assert.strictEqual(await errCode(inv.redeemInvite(db, racing, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip"), log: { error() {} } })), "already-exists");
    const v = await inviteDoc(I);
    assert.strictEqual(v.status, "open");
    assert.ok(!("redeemUid" in v));
    assert.ok(await auth.getUser(other.uid), "kept");
  });

  test("createUser says uid-already-exists and the email belongs to ANOTHER uid: unlocked, already-exists (not internal), that account kept", async () => {
    const I = await invite();
    let other = null;
    let lookups = 0;
    const racing = authWith({
      getUserByEmail: async (e) => { lookups += 1; if (lookups === 1) throw Object.assign(new Error("none"), { code: "auth/user-not-found" }); return auth.getUserByEmail(e); },
      createUser: async () => { other = await auth.createUser({ uid: uniq("oth2"), email: I.email, password: PW }); throw Object.assign(new Error("exists"), { code: "auth/uid-already-exists" }); } });
    assert.strictEqual(await errCode(inv.redeemInvite(db, racing, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip"), log: { error() {} } })), "already-exists");
    const v = await inviteDoc(I);
    assert.strictEqual(v.status, "open");
    assert.ok(!("redeemUid" in v));
    assert.ok(await auth.getUser(other.uid), "kept");
  });

  test("the lookup after createUser fails too (unknown): the lock stays (unavailable), never opened without redeemUid", async () => {
    const I = await invite();
    let lookups = 0;
    const racing = authWith({
      getUserByEmail: async () => { lookups += 1; if (lookups === 1) throw Object.assign(new Error("none"), { code: "auth/user-not-found" }); throw Object.assign(new Error("down"), { code: "auth/internal-error" }); },
      createUser: async () => { throw Object.assign(new Error("exists"), { code: "auth/uid-already-exists" }); } });
    assert.strictEqual(await errCode(inv.redeemInvite(db, racing, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip"), log: { error() {} } })), "unavailable");
    const v = await inviteDoc(I);
    assert.strictEqual(v.status, "redeeming");
    assert.ok(typeof v.redeemUid === "string" && v.redeemUid.length > 0);
  });

  test("cancel after 10 min whose account delete fails: unavailable with a clear message; the invite stays locked (not "
    + "canceled, account kept); a cancel 10 min later works", async () => {
    const I = await invite();
    const t0 = Date.now();
    const u = await auth.createUser({ uid: uniq("half"), email: I.email, password: PW });
    await db.doc(`invites/${I.inviteId}`).update({ status: "redeeming", redeemToken: uniq("tok"), redeemMode: "new", redeemUid: u.uid,
      redeemStartedAt: Timestamp.fromMillis(t0 - inv.CANCEL_STUCK_MS - 1) });
    const failing = authWith({ deleteUser: async () => { throw Object.assign(new Error("down"), { code: "auth/internal-error" }); } });
    let msg = "";
    const code = await inv.cancelInvite(db, failing, { caller: owner("mainO"), data: { cid: I.cid, inviteId: I.inviteId }, nowMs: t0, log: { error() {} } })
      .then(() => "ok", (e) => { msg = e.message; return e.code; });
    assert.strictEqual(code, "unavailable");
    assert.match(msg, /Try again in 10 minutes/);
    const v = await inviteDoc(I);
    assert.deepStrictEqual([v.status, v.redeemUid, !!v.redeemDeleting], ["redeeming", u.uid, false]);
    assert.ok(await auth.getUser(u.uid), "kept");
    assert.strictEqual(await errCode(inv.cancelInvite(db, auth, { caller: owner("mainO"), data: { cid: I.cid, inviteId: I.inviteId }, nowMs: t0 + 1000 })), "failed-precondition", "too soon");
    assert.deepStrictEqual(await inv.cancelInvite(db, auth, { caller: owner("mainO"), data: { cid: I.cid, inviteId: I.inviteId }, nowMs: t0 + inv.CANCEL_STUCK_MS + 1 }), { canceled: true });
    assert.ok(await noAccount(I.email));
  });
});
