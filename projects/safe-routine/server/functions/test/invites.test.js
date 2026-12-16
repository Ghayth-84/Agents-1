// Step A3: invite codes (lib/invites.js, lib/inviteCode.js, lib/rateLimit.js) and their callables (index.js).
// The core is called directly with the Admin SDK (Auth + Firestore emulators); some cases go through the real
// callable on the Functions emulator. Each test uses its own company id and emails.
"use strict";
const { test, describe, before, after } = require("node:test");
const assert = require("assert");
const { initializeTestEnvironment } = require("@firebase/rules-unit-testing");
const { doc, getDoc, updateDoc, collection, getDocs } = require("firebase/firestore");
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

  test("every non-owner role is allowed; owner and manager are refused (invalid-argument)", async () => {
    const { cid } = await company();
    for (const role of ["dispatcher", "supervisor", "technician", "accountant", "solo"]) {
      const r = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: mail(role), name: "P", role } });
      assert.match(r.code, CODE_RE, role);
    }
    for (const role of ["owner", "manager", "", null, "Owner"]) {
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
    assert.strictEqual(await errCode(inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: email.toUpperCase(), name: "P", role: "solo" } })), "already-exists");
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

describe("redeemInvite", () => {
  async function invite(role = "technician", opts = {}) {
    const co = opts.co || await company();
    const email = opts.email || mail("join");
    const r = await inv.createInvite(db, auth, { caller: owner("owner2"), data: { cid: co.cid, email, name: "Invited Name", role }, nowMs: opts.nowMs });
    return { ...co, email, code: r.code, inviteId: r.inviteId };
  }
  const redeem = (data, extra = {}) => inv.redeemInvite(db, auth, { data, ip: extra.ip || uniq("ip-"), nowMs: extra.nowMs, log: { error() {} } });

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
    assert.deepStrictEqual(Object.keys(m).sort(), ["active", "createdAt", "name", "role", "roleLogId"]);
    assert.deepStrictEqual({ name: m.name, role: m.role, active: m.active, createdAt: m.createdAt },
      { name: "Nina Newbie", role: "dispatcher", active: true, createdAt: new Date(t0).toISOString() });
    const log = (await db.doc(`${I.C}/members/${u.uid}/roleLog/${m.roleLogId}`).get()).data();
    assert.deepStrictEqual({ byId: log.byId, role: log.role, change: log.change }, { byId: "owner2", role: "dispatcher", change: "create" });
    assert.ok(log.at && typeof log.at.toMillis === "function", "roleLog at = server time");
    assert.deepStrictEqual((await db.doc(`${I.C}/members/${u.uid}/private/main`).get()).data(), { email: I.email.toLowerCase() });
    assert.deepStrictEqual((await db.doc(`userCompanies/${u.uid}`).get()).data(), { companies: { [I.cid]: { role: "dispatcher", active: true } } });
    const v = (await db.doc(`invites/${I.inviteId}`).get()).data();
    assert.strictEqual(v.status, "used");
    assert.strictEqual(v.usedByUid, u.uid);
    const audit = await auditOf(I.cid);
    assert.ok(audit.some((a) => a.type === "invite" && a.byId === u.uid && /Invite used/.test(a.what)));
    assert.ok(!audit.some((a) => texts(a).some((x) => x.includes(PW) || x.includes(normalizeCode(I.code)))), "no password or code in the audit log");
    // The rules accept what was written: the person reads his own docs; the owner edits his public card.
    const as = (uid) => env.authenticatedContext(uid, { email_verified: true }).firestore();
    assert.ok((await getDoc(doc(as(u.uid), `${I.C}/members/${u.uid}`))).exists());
    assert.ok((await getDoc(doc(as(u.uid), `userCompanies/${u.uid}`))).exists());
    assert.ok((await getDoc(doc(as(u.uid), `${I.C}/members/${u.uid}/private/main`))).exists());
    assert.strictEqual((await getDocs(collection(as(u.uid), `${I.C}/members`))).size >= 2, true, "an active member lists the team");
    await updateDoc(doc(as("mainO"), `${I.C}/members/${u.uid}`), { name: "Nina N.", phone: "555" });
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
    await inv.cancelInvite(db, { caller: owner("mainO"), data: { cid: canceled.cid, inviteId: canceled.inviteId } });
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

  test("already-exists: an Auth account with this email exists (the person signs in); invite stays open", async () => {
    const I = await invite();
    await auth.createUser({ email: I.email, password: PW });
    assert.strictEqual(await errCode(redeem({ code: I.code, email: I.email, name: "P", password: PW })), "already-exists");
    assert.strictEqual((await db.doc(`invites/${I.inviteId}`).get()).data().status, "open");
  });

  test("race: two redeems of one code at the same moment - exactly one wins", async () => {
    const I = await invite();
    const res = await Promise.allSettled([1, 2].map(() => redeem({ code: I.code, email: I.email, name: "P", password: PW })));
    const ok = res.filter((r) => r.status === "fulfilled");
    const bad = res.filter((r) => r.status === "rejected").map((r) => r.reason.code);
    assert.strictEqual(ok.length, 1, JSON.stringify(bad));
    assert.ok(["already-exists", "failed-precondition"].includes(bad[0]), bad[0]);
    const members = (await db.collection(`${I.C}/members`).get()).docs.filter((d) => !["mainO", "owner2", "ownerAsTech", "ownerOff", "tech1", "disp1"].includes(d.id));
    assert.strictEqual(members.length, 1);
  });

  test("race at the transaction: two different new accounts, one code - one member, the loser's account deleted", async () => {
    // A stand-in Auth that never finds an account and makes a new uid each time, so both calls reach the transaction.
    const I = await invite();
    const deleted = [];
    let n = 0;
    const fakeAuth = {
      getUserByEmail: async () => { const e = new Error("none"); e.code = "auth/user-not-found"; throw e; },
      createUser: async () => ({ uid: uniq(`race${n++}x`) }),
      deleteUser: async (uid) => { deleted.push(uid); },
    };
    const res = await Promise.allSettled([1, 2].map(() => inv.redeemInvite(db, fakeAuth, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip") })));
    assert.strictEqual(res.filter((r) => r.status === "fulfilled").length, 1);
    assert.strictEqual(res.find((r) => r.status === "rejected").reason.code, "failed-precondition");
    assert.strictEqual(deleted.length, 1, "the loser's new account is deleted");
    const members = (await db.collection(`${I.C}/members`).get()).docs.map((d) => d.id);
    assert.ok(!members.includes(deleted[0]));
    assert.strictEqual((await db.doc(`userCompanies/${deleted[0]}`).get()).exists, false);
  });

  test("a failed save deletes the new account again", async () => {
    const I = await invite();
    const uid = uniq("taken");
    await seedDocs(db, { [`${I.C}/members/${uid}`]: { name: "Already", role: "technician", active: true } });
    const deleted = [];
    const fakeAuth = {
      getUserByEmail: async () => { const e = new Error("none"); e.code = "auth/user-not-found"; throw e; },
      createUser: async () => ({ uid }),
      deleteUser: async (u) => { deleted.push(u); },
    };
    assert.strictEqual(await errCode(inv.redeemInvite(db, fakeAuth, { data: { code: I.code, email: I.email, name: "P", password: PW }, ip: uniq("ip") })), "already-exists");
    assert.deepStrictEqual(deleted, [uid]);
    assert.strictEqual((await db.doc(`invites/${I.inviteId}`).get()).data().status, "open");
    // Real Auth: the account made by a redeem whose save fails is gone.
    const J = await invite();
    const realUid = uniq("pre");
    const wrapAuth = { // the real Auth emulator, with the new account's uid chosen here
      createUser: (p) => auth.createUser({ ...p, uid: realUid }),
      getUserByEmail: (e) => auth.getUserByEmail(e), deleteUser: (u) => auth.deleteUser(u),
    };
    await seedDocs(db, { [`${J.C}/members/${realUid}`]: { name: "Already", role: "technician", active: true } });
    assert.strictEqual(await errCode(inv.redeemInvite(db, wrapAuth, { data: { code: J.code, email: J.email, name: "P", password: PW }, ip: uniq("ip"), log: { error() {} } })), "already-exists");
    assert.ok(await noAccount(J.email), "the real account was deleted");
  });

  test("rate limit: 10 failures per email per hour, then resource-exhausted even with the right code; ends after the hour", async () => {
    const I = await invite();
    const t0 = Date.now();
    const bad = { code: "ABCD-EFGH-JKMN-PQRS-TVWX-YZ01-2345", email: I.email, name: "P", password: PW };
    for (let i = 0; i < 10; i++) {
      assert.strictEqual(await errCode(redeem(bad, { nowMs: t0 + i })), "not-found", `try ${i + 1}`);
    }
    assert.strictEqual(await errCode(redeem({ ...bad, code: I.code }, { nowMs: t0 + 20 })), "resource-exhausted");
    assert.ok(await noAccount(I.email));
    assert.strictEqual(await errCode(redeem({ ...bad, code: I.code, email: I.email.toUpperCase() }, { nowMs: t0 + 21 })), "resource-exhausted", "same email in capitals");
    // After the hour: allowed again.
    assert.deepStrictEqual(await redeem({ ...bad, code: I.code }, { nowMs: t0 + rate.WINDOW_MS + 1 }), { ok: true });
  });

  test("rate limit: 30 failures per IP per hour (many emails), then resource-exhausted for that IP only", async () => {
    const I = await invite();
    const ip = uniq("10.0.0.");
    const t0 = Date.now();
    for (let i = 0; i < 30; i++) {
      assert.strictEqual(await errCode(redeem({ code: "ABCD-EFGH-JKMN-PQRS-TVWX-YZ01-2345", email: mail(`ipx${i}`), name: "P", password: PW }, { ip, nowMs: t0 })), "not-found");
    }
    assert.strictEqual(await errCode(redeem({ code: I.code, email: I.email, name: "P", password: PW }, { ip, nowMs: t0 })), "resource-exhausted");
    assert.deepStrictEqual(await redeem({ code: I.code, email: I.email, name: "P", password: PW }, { ip: uniq("10.0.1."), nowMs: t0 }), { ok: true });
  });

  test("wrong-email, used and expired tries count as failures; the counters hold no email or IP", async () => {
    const I = await invite();
    const email = mail("count");
    const ip = uniq("ip-count-");
    await errCode(redeem({ code: I.code, email, name: "P", password: PW }, { ip })); // permission-denied
    const snap = await db.doc(`ops/rateLimits/redeem/${rate.keyOf("email", email)}`).get();
    assert.strictEqual(snap.data().count, 1);
    assert.ok(!texts(snap.data()).some((x) => x.includes(email)));
    const ipSnap = await db.doc(`ops/rateLimits/redeem/${rate.keyOf("ip", ip)}`).get();
    assert.strictEqual(ipSnap.data().count, 1);
  });
});

describe("cancelInvite and listInvites", () => {
  test("cancel: owner only, same company only, once; audit line", async () => {
    const { cid } = await company();
    const other = await company();
    const r = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: mail("c"), name: "Cara", role: "technician" } });
    for (const uid of ["tech1", "ownerAsTech", "ownerOff"]) {
      assert.strictEqual(await errCode(inv.cancelInvite(db, { caller: owner(uid), data: { cid, inviteId: r.inviteId } })), "permission-denied", uid);
    }
    assert.strictEqual(await errCode(inv.cancelInvite(db, { caller: { uid: "mainO", token: { email_verified: false } }, data: { cid, inviteId: r.inviteId } })), "permission-denied");
    // The other company's owner, naming his own company: the invite is not his -> not-found.
    assert.strictEqual(await errCode(inv.cancelInvite(db, { caller: owner("mainO"), data: { cid: other.cid, inviteId: r.inviteId } })), "not-found");
    assert.strictEqual(await errCode(inv.cancelInvite(db, { caller: owner("mainO"), data: { cid, inviteId: "nope" } })), "not-found");
    assert.strictEqual(await errCode(inv.cancelInvite(db, { caller: owner("mainO"), data: { cid, inviteId: "a/b" } })), "invalid-argument");
    assert.deepStrictEqual(await inv.cancelInvite(db, { caller: owner("owner2"), data: { cid, inviteId: r.inviteId } }), { canceled: true });
    const v = (await db.doc(`invites/${r.inviteId}`).get()).data();
    assert.deepStrictEqual([v.status, v.canceledById], ["canceled", "owner2"]);
    assert.strictEqual(await errCode(inv.cancelInvite(db, { caller: owner("mainO"), data: { cid, inviteId: r.inviteId } })), "failed-precondition");
    assert.ok((await auditOf(cid)).some((a) => /Invite canceled: Cara/.test(a.what) && a.byId === "owner2"));
  });

  test("list: owner only, this company only, statuses, never a code or a hash", async () => {
    const { cid } = await company();
    const other = await company();
    const t0 = Date.now();
    const a = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: mail("la"), name: "A", role: "technician" }, nowMs: t0 - 8 * DAY });
    const b = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: mail("lb"), name: "B", role: "solo" }, nowMs: t0 - 1000 });
    const c = await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid, email: mail("lc"), name: "C", role: "accountant" }, nowMs: t0 });
    await inv.cancelInvite(db, { caller: owner("mainO"), data: { cid, inviteId: b.inviteId } });
    await inv.createInvite(db, auth, { caller: owner("mainO"), data: { cid: other.cid, email: mail("ld"), name: "D", role: "technician" } });
    const r = await inv.listInvites(db, { caller: owner("owner2"), data: { cid }, nowMs: t0 });
    assert.deepStrictEqual(r.invites.map((x) => [x.id, x.status]), [[c.inviteId, "open"], [b.inviteId, "canceled"], [a.inviteId, "expired"]]);
    const json = JSON.stringify(r);
    assert.ok(!/codeHash/.test(json));
    for (const x of [a, b, c]) {
      assert.ok(!json.includes(codeHash(normalizeCode(x.code))) && !json.includes(normalizeCode(x.code)));
    }
    assert.deepStrictEqual(Object.keys(r.invites[0]).sort(), ["canceledAt", "createdAt", "createdBy", "createdById", "email", "expiresAt", "id", "name", "role", "status", "usedAt", "usedByUid"]);
    for (const uid of ["tech1", "disp1", "ownerAsTech", "ownerOff"]) {
      assert.strictEqual(await errCode(inv.listInvites(db, { caller: owner(uid), data: { cid } })), "permission-denied", uid);
    }
    assert.strictEqual(await errCode(inv.listInvites(db, { caller: { uid: "mainO", token: {} }, data: { cid } })), "permission-denied");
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

  test("unverified or signed-out callers are refused by every signed-in callable", async () => {
    const { cid } = await company();
    for (const [name, data] of [["createInvite", { cid, email: mail("u"), name: "U", role: "technician" }], ["listInvites", { cid }],
      ["cancelInvite", { cid, inviteId: "x" }], ["signOutMember", { cid, uid: "tech1" }], ["closeProject", { companyId: cid, projectId: "p1" }]]) {
      const r = await callFn(name, data, "mainO", { email_verified: false });
      assert.strictEqual(r.body.error && r.body.error.status, "PERMISSION_DENIED", name + " unverified");
      const r2 = await callFn(name, data, null);
      assert.strictEqual(r2.body.error && r2.body.error.status, "UNAUTHENTICATED", name + " signed out");
    }
    const r = await callFn("createInvite", { cid, email: mail("own"), name: "O", role: "owner" }, "mainO");
    assert.strictEqual(r.body.error.status, "INVALID_ARGUMENT");
    const t = await callFn("createInvite", { cid, email: mail("own"), name: "O", role: "technician" }, "tech1");
    assert.strictEqual(t.body.error.status, "PERMISSION_DENIED");
  });
});
