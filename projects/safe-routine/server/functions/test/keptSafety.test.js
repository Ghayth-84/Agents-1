// Kept safety work for a job that is no longer his -> the office (owner decision (h), Dec 19 2026; lib/keptSafety.js,
// callables sendKeptSafety / keptSafetyOffice in index.js).
"use strict";
const { test, before, after } = require("node:test");
const assert = require("assert");
const { initializeTestEnvironment } = require("@firebase/rules-unit-testing");
const { doc, getDoc, collection, getDocs } = require("firebase/firestore");
const { FieldValue } = require("firebase-admin/firestore");
const { PROJECT, admin, callFn, seedDocs, rulesText, hostPort } = require("./helpers");
const { sendKeptSafety, keptSafetyOffice, LIMITS } = require("../lib/keptSafety");

let db, env;
let seq = 0;
const uniq = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
const who = (uid, extra) => ({ uid, token: Object.assign({ email_verified: true }, extra || {}) });
async function errOf(p) {
  try { await p; } catch (e) { return { code: e.code || String(e), reason: e.details && e.details.reason }; }
  return { code: "no error" };
}
const errCode = async (p) => (await errOf(p)).code;
// A tiny real PNG (1x1) as the phone keeps it.
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

async function company() {
  const cid = uniq("ks");
  const C = `companies/${cid}`;
  await seedDocs(db, {
    [C]: { name: "KS Co", ownerUid: "own1" },
    [`${C}/config/main`]: { companyName: "KS Co" },
    [`${C}/members/own1`]: { name: "Olga Owner", role: "owner", active: true },
    [`${C}/members/tech1`]: { name: "Tariq Tech", role: "technician", active: true },
    [`${C}/members/tech2`]: { name: "Nadia New", role: "technician", active: true },
    [`${C}/members/dispIn`]: { name: "Dana In", role: "dispatcher", active: true },
    [`${C}/members/dispOut`]: { name: "Omar Out", role: "dispatcher", active: true },
    [`${C}/members/tlIn`]: { name: "Tom Lead", role: "supervisor", active: true },
    [`${C}/members/acct`]: { name: "Ada Acct", role: "accountant", active: true },
    [`${C}/members/paused`]: { name: "Pat Paused", role: "technician", active: false, memberState: "paused" },
    [`${C}/teams/tN`]: { name: "North", memberIds: ["tech2"], managerIds: ["dispIn", "tlIn"], active: true },
    [`${C}/teams/tS`]: { name: "South", memberIds: ["tech1"], managerIds: ["dispOut"], active: true },
    // The job was his; the office gave it to tech2 (North) meanwhile.
    [`${C}/jobs/jGone`]: { status: "assigned", technicianId: "tech2", lastTechId: "tech1", teamId: "tN", refNumber: "JOB-9" },
  });
  return { cid, C };
}
const draft = (extra) => Object.assign({ jobId: "jGone", at: "2026-12-18T15:04:05.123Z", by: "spoofed", byId: "spoofed", mode: "live",
  r: { rtv: 2, description: "Cracked heat exchanger", hazardLevel: "immediate", tagOutcome: "attached", shutoff: { appliance: true, at: "2026-12-18T15:00:00.000Z" } },
  leave: null, items: [{ kind: "photo", url: PNG, type: "image/png", name: "tag.png", label: "Tag front", note: "" },
    { kind: "text", text: "CO 410 ppm in the flue", label: "Reading", note: "" }], itemsDropped: 1 }, extra || {});
const audit = async (cid) => (await db.collection(`companies/${cid}/auditlog`).get()).docs.map((d) => d.data());

before(async () => {
  ({ db } = admin());
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: rulesText("firestore.rules"), ...hostPort("FIRESTORE_EMULATOR_HOST") },
  });
});
after(async () => { if (env) await env.cleanup(); });

test("send: the item, its file and an audit line are written; by / byId are the caller; a retry finds it", async () => {
  const co = await company();
  const key = "sr_rtdraft_d1abc";
  const r = await sendKeptSafety(db, { caller: who("tech1"), data: { cid: co.cid, key, draft: draft() } });
  assert.deepStrictEqual(r, { sent: true, id: `tech1__${key}` });
  const k = (await db.doc(`${co.C}/keptSafety/${r.id}`).get()).data();
  assert.deepStrictEqual([k.byId, k.by, k.jobId, k.jobRef, k.kind, k.status, k.draftAt, k.itemsDropped],
    ["tech1", "Tariq Tech", "jGone", "JOB-9", "redtag", "open", "2026-12-18T15:04:05.123Z", 1]);
  assert.strictEqual(JSON.parse(k.recordJson).description, "Cracked heat exchanger");
  assert.deepStrictEqual(k.texts, [{ text: "CO 410 ppm in the flue", label: "Reading", note: "" }]);
  assert.deepStrictEqual(k.files.map((f) => [f.n, f.kind, f.type, f.name, f.label]), [[0, "photo", "image/png", "tag.png", "Tag front"]]);
  assert.strictEqual((await db.doc(`${co.C}/keptSafety/${r.id}/files/0`).get()).data().url, PNG);
  assert.ok((await audit(co.cid)).some((a) => a.byId === "tech1" && /sent to the office/.test(a.what)));
  const again = await sendKeptSafety(db, { caller: who("tech1"), data: { cid: co.cid, key, draft: draft() } });
  assert.deepStrictEqual(again, { sent: true, id: r.id, already: true });
  assert.strictEqual((await audit(co.cid)).length, 1, "a retry writes nothing");
  // A hazard report draft (sr_hzdraft_), no record.
  const h = await sendKeptSafety(db, { caller: who("tech1"), data: { cid: co.cid, key: "sr_hzdraft_h1", draft: { kind: "hzreport", jobId: "jGone", at: "2026-12-18T16:00:00.000Z", description: "gas smell", immediate: true, items: [] } } });
  const hk = (await db.doc(`${co.C}/keptSafety/${h.id}`).get()).data();
  assert.deepStrictEqual([hk.kind, hk.description, hk.immediate, hk.recordJson, hk.files.length], ["hzreport", "gas smell", true, "", 0]);
});

test("send: refused for a paused member, an old token, the accountant, a missing job, bad keys, bad files and sizes", async () => {
  const co = await company();
  const send = (caller, data) => sendKeptSafety(db, { caller, data: Object.assign({ cid: co.cid, key: "sr_rtdraft_x1", draft: draft() }, data || {}) });
  assert.strictEqual(await errCode(send(who("paused"))), "permission-denied", "paused");
  assert.strictEqual(await errCode(send(who("acct"))), "permission-denied", "accountant");
  assert.strictEqual(await errCode(send(who("nobody"))), "permission-denied", "not a member");
  assert.strictEqual(await errCode(send({ uid: "tech1", token: {} })), "permission-denied", "email not verified");
  await db.doc(`${co.C}/members/tech1`).update({ signOutAt: String(Math.floor(Date.now() / 1000)) });
  assert.deepStrictEqual(await errOf(send(who("tech1", { auth_time: Math.floor(Date.now() / 1000) - 60 }))), { code: "permission-denied", reason: "signedOut" }, "old token");
  await db.doc(`${co.C}/members/tech1`).update({ signOutAt: FieldValue.delete() });
  assert.strictEqual(await errCode(send(who("tech1"), { draft: draft({ jobId: "noSuchJob" }) })), "not-found");
  assert.strictEqual(await errCode(send(who("tech1"), { key: "sr_other_x" })), "invalid-argument", "bad key");
  assert.strictEqual(await errCode(send(who("tech1"), { key: "sr_hzdraft_x1" })), "invalid-argument", "key kind does not match the draft");
  assert.strictEqual(await errCode(send(who("tech1"), { draft: draft({ items: [{ kind: "photo", url: "data:text/html;base64,PHNjcmlwdD4=" }] }) })), "invalid-argument", "html refused");
  assert.strictEqual(await errCode(send(who("tech1"), { draft: draft({ items: [{ kind: "photo", url: "data:image/svg+xml;base64,PHN2Zz4=" }] }) })), "invalid-argument", "svg refused");
  const big = "data:image/jpeg;base64," + "A".repeat(LIMITS.fileChars);
  assert.deepStrictEqual(await errOf(send(who("tech1"), { draft: draft({ items: [{ kind: "photo", url: big }] }) })), { code: "invalid-argument", reason: "tooBig" }, "one file too big");
  const nine = "data:image/jpeg;base64," + "A".repeat(1000000);
  assert.deepStrictEqual(await errOf(send(who("tech1"), { draft: draft({ items: Array.from({ length: 9 }, () => ({ kind: "photo", url: nine })) }) })), { code: "invalid-argument", reason: "tooBig" }, "all together too big");
  assert.deepStrictEqual(await errOf(send(who("tech1"), { draft: draft({ r: { description: "x".repeat(LIMITS.record) } }) })), { code: "invalid-argument", reason: "tooBig" }, "record too big");
  assert.strictEqual((await db.collection(`${co.C}/keptSafety`).get()).size, 0, "nothing written by refused calls");
  assert.strictEqual((await audit(co.cid)).length, 0);
});

test("office: owner and in-scope dispatcher / Team Leader see it; out-of-scope dispatcher, technicians and the accountant never", async () => {
  const co = await company();
  const { id } = await sendKeptSafety(db, { caller: who("tech1"), data: { cid: co.cid, key: "sr_rtdraft_o1", draft: draft() } });
  const list = (uid) => keptSafetyOffice(db, { caller: who(uid), data: { cid: co.cid, op: "list" } });
  const ids = async (uid) => (await list(uid)).items.map((x) => x.id);
  assert.deepStrictEqual(await ids("own1"), [id]);
  assert.deepStrictEqual(await ids("dispIn"), [id], "dispatcher managing the job's team");
  assert.deepStrictEqual(await ids("tlIn"), [id], "Team Leader managing the job's team");
  assert.deepStrictEqual(await ids("dispOut"), [], "dispatcher of another team: not listed");
  for (const u of ["tech1", "tech2", "acct", "paused"]) assert.strictEqual(await errCode(list(u)), "permission-denied", u);
  const item = (await list("own1")).items[0];
  assert.strictEqual(item.files[0].url, undefined, "the list has no file data");
  assert.strictEqual(item.by, "Tariq Tech");
  // Files: the photo for the office; not-found for someone who may not see the item.
  const f = await keptSafetyOffice(db, { caller: who("dispIn"), data: { cid: co.cid, op: "files", id } });
  assert.deepStrictEqual(f.files.map((x) => [x.n, x.url, x.label]), [[0, PNG, "Tag front"]]);
  assert.strictEqual(await errCode(keptSafetyOffice(db, { caller: who("dispOut"), data: { cid: co.cid, op: "files", id } })), "not-found");
  assert.strictEqual(await errCode(keptSafetyOffice(db, { caller: who("tech2"), data: { cid: co.cid, op: "files", id } })), "permission-denied");
  assert.strictEqual(await errCode(keptSafetyOffice(db, { caller: who("own1"), data: { cid: co.cid, op: "files", id: "nope" } })), "not-found");
  assert.strictEqual(await errCode(keptSafetyOffice(db, { caller: who("own1"), data: { cid: co.cid, op: "drop" } })), "invalid-argument");
  // The app (rules) can never read it, not even the owner: only through the callable.
  const as = (uid) => env.authenticatedContext(uid, { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore();
  for (const u of ["own1", "tech1"]) {
    assert.strictEqual(await errCode(getDoc(doc(as(u), `${co.C}/keptSafety/${id}`))), "permission-denied", u + " get");
    assert.strictEqual(await errCode(getDocs(collection(as(u), `${co.C}/keptSafety`))), "permission-denied", u + " list");
  }
});

test("office resolve: a timeline line on the job (the worker as actor, the office person as recorder), status attached, audit; once only", async () => {
  const co = await company();
  const { id } = await sendKeptSafety(db, { caller: who("tech1"), data: { cid: co.cid, key: "sr_rtdraft_r1", draft: draft() } });
  assert.strictEqual(await errCode(keptSafetyOffice(db, { caller: who("dispOut"), data: { cid: co.cid, op: "resolve", id } })), "not-found", "out of scope");
  assert.strictEqual(await errCode(keptSafetyOffice(db, { caller: who("tech2"), data: { cid: co.cid, op: "resolve", id } })), "permission-denied", "the new technician");
  assert.deepStrictEqual(await keptSafetyOffice(db, { caller: who("dispIn"), data: { cid: co.cid, op: "resolve", id } }), { resolved: true });
  const ev = (await db.doc(`${co.C}/jobs/jGone/events/keptsafety_${id}`).get()).data();
  assert.deepStrictEqual([ev.type, ev.by, ev.byId, ev.recordedBy, ev.recordedById, ev.eventAt], ["hazard", "Tariq Tech", "tech1", "Dana In", "dispIn", "2026-12-18T15:04:05.123Z"]);
  assert.ok(ev.at && typeof ev.at.toDate === "function", "at = server time");
  assert.match(ev.note, /What was found: Cracked heat exchanger/);
  assert.match(ev.note, /CO 410 ppm in the flue/);
  assert.match(ev.note, /1 photo\(s\) \/ file\(s\)/);
  const k = (await db.doc(`${co.C}/keptSafety/${id}`).get()).data();
  assert.deepStrictEqual([k.status, k.resolvedBy, k.resolvedById], ["attached", "Dana In", "dispIn"]);
  assert.ok((await audit(co.cid)).some((a) => a.byId === "dispIn" && /added it to job JOB-9/.test(a.what)));
  assert.deepStrictEqual(await keptSafetyOffice(db, { caller: who("own1"), data: { cid: co.cid, op: "resolve", id } }), { resolved: true, already: true });
  // The new technician reads the line through the rules (a job timeline line, like any other).
  const tech2 = env.authenticatedContext("tech2", { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore();
  assert.match((await getDoc(doc(tech2, `${co.C}/jobs/jGone/events/keptsafety_${id}`))).data().note, /Cracked heat exchanger/);
});

test("through the Functions emulator: send and list (real request.auth)", async () => {
  const co = await company();
  const s = await callFn("sendKeptSafety", { cid: co.cid, key: "sr_rtdraft_e1", draft: draft() }, "tech1");
  assert.deepStrictEqual(s.body.result, { sent: true, id: "tech1__sr_rtdraft_e1" }, JSON.stringify(s.body));
  const l = await callFn("keptSafetyOffice", { cid: co.cid, op: "list" }, "own1");
  assert.deepStrictEqual(l.body.result.items.map((x) => x.id), ["tech1__sr_rtdraft_e1"], JSON.stringify(l.body));
  const t = await callFn("keptSafetyOffice", { cid: co.cid, op: "list" }, "tech2");
  assert.strictEqual(t.body.error && t.body.error.status, "PERMISSION_DENIED");
});
