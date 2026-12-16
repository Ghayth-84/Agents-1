// Owner decision 3 (Dec 16 2026): the owner confirms (or corrects) the name a person typed when he joined by invite
// (lib/confirmMemberName.js, callable confirmMemberName in index.js). Also: clientIp (lib/callers.js, review W5).
"use strict";
const { test, before } = require("node:test");
const assert = require("assert");
const { admin, callFn, seedDocs } = require("./helpers");
const { confirmMemberName } = require("../lib/confirmMemberName");
const { clientIp, holdsOwner } = require("../lib/callers");

let db;
let seq = 0;
const uniq = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
const owner = (uid) => ({ uid, token: { email_verified: true } });
async function errCode(p) {
  try { await p; } catch (e) { return e.code || String(e); }
  return "no error";
}
async function company() {
  const cid = uniq("cmn");
  const C = `companies/${cid}`;
  await seedDocs(db, {
    [C]: { name: "CMN Co", ownerUid: "mainO" },
    [`${C}/members/mainO`]: { name: "Olga Main", role: "owner", active: true },
    [`${C}/members/owner2`]: { name: "Omar Second", role: "owner", active: true },
    [`${C}/members/ownerAsTech`]: { name: "Otto", role: "owner", roles: ["technician"], activeRole: "technician", active: true },
    [`${C}/members/tech1`]: { name: "Tariq", role: "technician", active: true },
    [`${C}/members/newbie`]: { name: "nina n", role: "technician", active: true, inviteName: "Nina Newbie", nameConfirmed: false },
  });
  return { cid, C };
}
const audit = async (cid) => (await db.collection(`companies/${cid}/auditlog`).get()).docs.map((d) => d.data());

before(() => { ({ db } = admin()); });

test("owner confirms the typed name as it is: nameConfirmed true, name kept, audit line", async () => {
  const { cid, C } = await company();
  assert.deepStrictEqual(await confirmMemberName(db, { caller: owner("owner2"), data: { cid, uid: "newbie" } }), { confirmed: true, name: "nina n" });
  const m = (await db.doc(`${C}/members/newbie`).get()).data();
  assert.deepStrictEqual([m.name, m.nameConfirmed, m.inviteName], ["nina n", true, "Nina Newbie"]);
  assert.ok((await audit(cid)).some((a) => a.byId === "owner2" && a.type === "member" && /Name confirmed: "nina n"/.test(a.what)));
});

test("owner confirms with a corrected name (trimmed); audit names both", async () => {
  const { cid, C } = await company();
  assert.deepStrictEqual(await confirmMemberName(db, { caller: owner("mainO"), data: { cid, uid: "newbie", name: "  Nina Newbie " } }),
    { confirmed: true, name: "Nina Newbie" });
  const m = (await db.doc(`${C}/members/newbie`).get()).data();
  assert.deepStrictEqual([m.name, m.nameConfirmed], ["Nina Newbie", true]);
  assert.ok((await audit(cid)).some((a) => /"nina n" -> "Nina Newbie"/.test(a.what)));
});

test("refused: not an owner, owner working as technician, unverified, signed out, no such member, bad input", async () => {
  const { cid, C } = await company();
  for (const uid of ["tech1", "ownerAsTech", "stranger"]) {
    assert.strictEqual(await errCode(confirmMemberName(db, { caller: owner(uid), data: { cid, uid: "newbie" } })), "permission-denied", uid);
  }
  assert.strictEqual(await errCode(confirmMemberName(db, { caller: { uid: "mainO", token: { email_verified: false } }, data: { cid, uid: "newbie" } })), "permission-denied");
  assert.strictEqual(await errCode(confirmMemberName(db, { caller: null, data: { cid, uid: "newbie" } })), "unauthenticated");
  assert.strictEqual(await errCode(confirmMemberName(db, { caller: owner("mainO"), data: { cid, uid: "nobody" } })), "not-found");
  for (const data of [{ cid, uid: "a/b" }, { cid, uid: "" }, { cid, uid: "newbie", name: "" }, { cid, uid: "newbie", name: "x".repeat(101) },
    { cid: "", uid: "newbie" }]) {
    assert.strictEqual(await errCode(confirmMemberName(db, { caller: owner("mainO"), data })), "invalid-argument", JSON.stringify(data));
  }
  const m = (await db.doc(`${C}/members/newbie`).get()).data();
  assert.deepStrictEqual([m.name, m.nameConfirmed], ["nina n", false], "nothing changed");
});

test("through the Functions emulator: owner OK, technician refused", async () => {
  const { cid, C } = await company();
  const t = await callFn("confirmMemberName", { cid, uid: "newbie", name: "Nina" }, "tech1");
  assert.strictEqual(t.body.error.status, "PERMISSION_DENIED");
  const r = await callFn("confirmMemberName", { cid, uid: "newbie", name: "Nina" }, "mainO");
  assert.deepStrictEqual([r.status, r.body.result], [200, { confirmed: true, name: "Nina" }], JSON.stringify(r.body));
  assert.strictEqual((await db.doc(`${C}/members/newbie`).get()).data().nameConfirmed, true);
});

test("clientIp (unit): right-most X-Forwarded-For hop, else the socket IP; never the client-written left-most entry", () => {
  assert.strictEqual(clientIp({ headers: { "x-forwarded-for": "6.6.6.6, 10.1.1.1, 35.2.2.2" }, ip: "127.0.0.1" }), "35.2.2.2");
  assert.strictEqual(clientIp({ headers: { "x-forwarded-for": "35.2.2.2" }, ip: "127.0.0.1" }), "35.2.2.2");
  assert.strictEqual(clientIp({ headers: { "x-forwarded-for": ["1.1.1.1", "2.2.2.2"] } }), "2.2.2.2");
  assert.strictEqual(clientIp({ headers: { "x-forwarded-for": " , " }, ip: "9.9.9.9" }), "9.9.9.9");
  assert.strictEqual(clientIp({ headers: {}, ip: "9.9.9.9" }), "9.9.9.9");
  assert.strictEqual(clientIp(null), "");
  assert.strictEqual(clientIp({ ip: "x".repeat(300) }).length, 100);
});

test("holdsOwner (unit): main role or extra role", () => {
  assert.strictEqual(holdsOwner({ role: "owner" }), true);
  assert.strictEqual(holdsOwner({ role: "technician", roles: ["technician", "owner"] }), true);
  assert.strictEqual(holdsOwner({ role: "technician", roles: ["technician"] }), false);
  assert.strictEqual(holdsOwner(null), false);
});
