// Step S6 tests: access log. SR11 (the owner-APPROVED text, ROADMAP lines 587-600, SERVER-RULES.md
// "SR11 - approved text") and SR24 (byId = the signed-in user; the 4 planned cases in SERVER-RULES.md).
// Record fields and id forms: src/js/14-watermark-access.js (axRec :87-90, axLog :278, axRnd8 :268-273,
// axDropEntry :343-351). Every rule has at least one "allowed" and one "refused" case.
// Run with: npm test (local emulator, no Firebase account).
//
// Own emulator project id, so another test file's clearFirestore() never wipes this file's data.
"use strict";
const { test, describe, before, after, beforeEach } = require("node:test");
const fs = require("fs");
const path = require("path");
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where,
  serverTimestamp, Timestamp,
} = require("firebase/firestore");

const PROJECT = "demo-saferoutine-accesslog";
// emulators:exec sets FIRESTORE_EMULATOR_HOST; npm test uses port 8080 (firebase.json).
const EMU = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
let env;

// The rule wants the line's day near the server time (UTC D-1 .. D+1), so the tests use today's UTC date.
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const DAY = dayOf(Date.now());
const D8 = DAY.replace(/-/g, "");
const ax = (id) => "companies/A/accesslog/" + id;

// Existing records (written by server code in the seed, rules off).
const OLD_AT = Timestamp.fromDate(new Date("2026-12-10T10:00:00Z"));
const SEED = {
  "companies/A": { name: "Company A", ownerUid: "ownerA" },
  "companies/B": { name: "Company B", ownerUid: "ownerB" },
  "companies/A/members/ownerA": { name: "Olga", role: "owner", active: true },
  "companies/A/members/techA": { name: "Tariq", role: "technician", active: true },
  "companies/A/members/dispA": { name: "Dina", role: "dispatcher", active: true },
  // Main role dispatcher, extra role accountant, working as dispatcher now.
  "companies/A/members/multiA": { name: "Mona", role: "dispatcher", roles: ["accountant"], activeRole: "dispatcher", active: true },
  "companies/A/members/offA": { name: "Old", role: "technician", active: false },
  // Owner working in his extra role "technician": no owner powers until he switches back (SR15).
  "companies/A/members/ownerTechA": { name: "Otto", role: "owner", roles: ["technician"], activeRole: "technician", active: true },
  "companies/B/members/ownerB": { name: "Bob", role: "owner", active: true },
  "companies/B/members/techB": { name: "Ben", role: "technician", active: true },
  // techA's own line, dispA's line.
  ["companies/A/accesslog/ax_" + D8 + "_techA_customer_c1"]: {
    at: OLD_AT, day: DAY, byId: "techA", by: "Tariq", role: "technician", kind: "customer", view: "full",
    customerId: "c1", jobId: null, projectId: null, teamId: null, what: null, n: null, v: 1,
  },
  ["companies/A/accesslog/ax_" + D8 + "_dispA_customer_c1"]: {
    at: OLD_AT, day: DAY, byId: "dispA", by: "Dina", role: "dispatcher", kind: "customer", view: "full",
    customerId: "c1", jobId: null, projectId: null, teamId: null, what: null, n: null, v: 1,
  },
  // Bad data put in by server code: techA's writer place but someone else's byId.
  ["companies/A/accesslog/ax_" + D8 + "_techA_customer_c9"]: {
    at: OLD_AT, day: DAY, byId: "dispA", by: "Dina", role: "dispatcher", kind: "customer", view: "full",
    customerId: "c9", v: 1,
  },
  // A record whose id holds "techA" but NOT in the writer place.
  ["companies/A/accesslog/ax_" + D8 + "_dispA_customer_techA"]: {
    at: OLD_AT, day: DAY, byId: "dispA", by: "Dina", role: "dispatcher", kind: "customer", view: "full",
    customerId: "techA", v: 1,
  },
};

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: {
      rules: fs.readFileSync(path.join(__dirname, "..", "firestore.rules"), "utf8"),
      host: EMU[0],
      port: Number(EMU[1]),
    },
  });
});

after(async () => {
  if (env) await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [p, data] of Object.entries(SEED)) await setDoc(doc(db, p), data);
  });
});

const as = (uid) => env.authenticatedContext(uid, { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore();

// What the app writes (axRec / axDropEntry), with at = serverTimestamp() (the adapter, DATA-MODEL D2).
function custRec(uid, name, role, customerId, extra) {
  return Object.assign({
    at: serverTimestamp(), day: DAY, byId: uid, by: name, role, kind: "customer", view: "full",
    customerId, jobId: null, projectId: null, teamId: null, what: null, n: null, v: 1,
  }, extra || {});
}
function jobRec(uid, name, role, jobId, view, extra) {
  return Object.assign({
    at: serverTimestamp(), day: DAY, byId: uid, by: name, role, kind: "job", view,
    customerId: "c1", jobId, projectId: "p1", teamId: "t1", what: null, n: null, v: 1,
  }, extra || {});
}
function expRec(uid, name, role, what, n, extra) {
  return Object.assign({
    at: serverTimestamp(), day: DAY, byId: uid, by: name, role, kind: "export", view: null,
    customerId: null, jobId: null, projectId: null, teamId: null, what, n, v: 1,
  }, extra || {});
}
function dropRec(byId, lineId, what, extra) {
  return Object.assign({
    at: serverTimestamp(), day: DAY, byId, by: null, role: null, kind: "dropped", view: null,
    customerId: null, jobId: null, projectId: null, teamId: null, what, n: null,
    lineId, lineAt: "2026-12-11T09:00:00.000Z", lineDay: DAY, why: "refused", v: 1,
  }, extra || {});
}

describe("SR24: create only with byId = the signed-in user (the 4 planned cases)", () => {
  test("(1) own line with own byId: allowed", async () => {
    await assertSucceeds(setDoc(doc(as("techA"), ax(`ax_${D8}_techA_customer_c2`)), custRec("techA", "Tariq", "technician", "c2")));
  });
  test("(2) line with another user's byId: refused (own writer place, and the other's writer place)", async () => {
    await assertFails(setDoc(doc(as("techA"), ax(`ax_${D8}_techA_customer_c2`)), custRec("dispA", "Dina", "dispatcher", "c2")));
    await assertFails(setDoc(doc(as("techA"), ax(`ax_${D8}_dispA_customer_c2`)), custRec("dispA", "Dina", "dispatcher", "c2")));
  });
  test("(3) a queued line of an EARLIER user of the phone, sent while someone else is signed in: refused", async () => {
    // dispA's queued line (id and record both his) sent while techA is signed in.
    await assertFails(setDoc(doc(as("techA"), ax(`ax_${D8}_dispA_job_j1`)), jobRec("dispA", "Dina", "dispatcher", "j1", "full")));
    // ... and his queued export line.
    await assertFails(setDoc(doc(as("techA"), ax("ax_exp_dispA_abcd1234")), expRec("dispA", "Dina", "dispatcher", "archive", 3)));
    // The same line sent by dispA himself: allowed.
    await assertSucceeds(setDoc(doc(as("dispA"), ax(`ax_${D8}_dispA_job_j1`)), jobRec("dispA", "Dina", "dispatcher", "j1", "full")));
  });
  test("(4) a 'dropped' record with byId null: refused; with own byId: allowed", async () => {
    const line = `ax_${D8}_techA_customer_c2`;
    const id = `ax_drop_techA_${line.slice(3)}`;
    await assertFails(setDoc(doc(as("techA"), ax(id)), dropRec(null, line, "customer")));
    await assertSucceeds(setDoc(doc(as("techA"), ax(id)), dropRec("techA", line, "customer")));
  });
});

describe("SR11: create-only, server time, never changed or deleted", () => {
  test("job line (view window) and export line: allowed for a member", async () => {
    await assertSucceeds(setDoc(doc(as("techA"), ax(`ax_${D8}_techA_job_j-1_x`)), jobRec("techA", "Tariq", "technician", "j-1_x", "window")));
    await assertSucceeds(setDoc(doc(as("ownerA"), ax("ax_exp_ownerA_0a1b2c3d")), expRec("ownerA", "Olga", "owner", "access", 12)));
  });
  test("at must be server time: a phone time, a backdated time, ISO text or no at are refused", async () => {
    const id = ax(`ax_${D8}_techA_customer_c2`);
    await assertFails(setDoc(doc(as("techA"), id), custRec("techA", "Tariq", "technician", "c2", { at: Timestamp.now() })));
    await assertFails(setDoc(doc(as("techA"), id), custRec("techA", "Tariq", "technician", "c2", { at: OLD_AT })));
    await assertFails(setDoc(doc(as("techA"), id), custRec("techA", "Tariq", "technician", "c2", { at: "2026-12-11T09:00:00.000Z" })));
    const r = custRec("techA", "Tariq", "technician", "c2"); delete r.at;
    await assertFails(setDoc(doc(as("techA"), id), r));
  });
  test("a record that exists already cannot be written again (create-only), changed or deleted - not even by the owner", async () => {
    const id = ax(`ax_${D8}_techA_customer_c1`);
    await assertFails(setDoc(doc(as("techA"), id), custRec("techA", "Tariq", "technician", "c1")));
    await assertFails(updateDoc(doc(as("techA"), id), { view: "window" }));
    await assertFails(updateDoc(doc(as("ownerA"), id), { view: "window" }));
    await assertFails(deleteDoc(doc(as("techA"), id)));
    await assertFails(deleteDoc(doc(as("ownerA"), id)));
  });
  test("not an active member of the company: refused (turned off; other company)", async () => {
    await assertFails(setDoc(doc(as("offA"), ax(`ax_${D8}_offA_customer_c2`)), custRec("offA", "Old", "technician", "c2")));
    await assertFails(setDoc(doc(as("techB"), ax(`ax_${D8}_techB_customer_c2`)), custRec("techB", "Ben", "technician", "c2")));
    await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), ax(`ax_${D8}_x_customer_c2`)), custRec("x", "X", "technician", "c2")));
  });
  test("the writer place is a fixed part of the id: the uid somewhere else is not enough", async () => {
    // techA's uid as the TARGET, writer place = dispA: refused.
    await assertFails(setDoc(doc(as("techA"), ax(`ax_${D8}_dispA_customer_techA`)), custRec("techA", "Tariq", "technician", "techA")));
    // uid at the end of an export id.
    await assertFails(setDoc(doc(as("techA"), ax("ax_exp_dispA_techA123")), expRec("techA", "Tariq", "technician", "audit", 1)));
  });
  test("the id must be built from the record: kind and target must match", async () => {
    // id says customer c2, record is customer c3.
    await assertFails(setDoc(doc(as("techA"), ax(`ax_${D8}_techA_customer_c2`)), custRec("techA", "Tariq", "technician", "c3")));
    // id says customer, record says job.
    await assertFails(setDoc(doc(as("techA"), ax(`ax_${D8}_techA_customer_j1`)), jobRec("techA", "Tariq", "technician", "j1", "full")));
    // a job id with a customer-style kind word missing / wrong day part.
    await assertFails(setDoc(doc(as("techA"), ax(`ax_2026121_techA_job_j1`)), jobRec("techA", "Tariq", "technician", "j1", "full")));
    // export record under a day-form id.
    await assertFails(setDoc(doc(as("techA"), ax(`ax_${D8}_techA_customer_c2`)), expRec("techA", "Tariq", "technician", "audit", 1)));
  });
  test("export ids: the random part is exactly 8 of [a-z0-9]", async () => {
    const r = expRec("techA", "Tariq", "technician", "expenses", 4);
    await assertSucceeds(setDoc(doc(as("techA"), ax("ax_exp_techA_zz99aa00")), r));
    await assertFails(setDoc(doc(as("techA"), ax("ax_exp_techA_abc1234")), r));      // 7
    await assertFails(setDoc(doc(as("techA"), ax("ax_exp_techA_abc123456")), r));    // 9
    await assertFails(setDoc(doc(as("techA"), ax("ax_exp_techA_ABCD1234")), r));     // capitals
    await assertFails(setDoc(doc(as("techA"), ax("ax_exp_techA_abcd-234")), r));     // "-"
    await assertFails(setDoc(doc(as("techA"), ax("ax_exp_techA_abcd1234_x")), r));   // extra part
  });
  test("field whitelist and types", async () => {
    const id = ax(`ax_${D8}_techA_customer_c2`);
    const ok = () => custRec("techA", "Tariq", "technician", "c2");
    await assertFails(setDoc(doc(as("techA"), id), Object.assign(ok(), { address: "1 Main St" })));   // not a log field
    await assertFails(setDoc(doc(as("techA"), id), Object.assign(ok(), { lostNotes: 2 })));            // only on "dropped"
    await assertFails(setDoc(doc(as("techA"), id), Object.assign(ok(), { v: 2 })));
    await assertFails(setDoc(doc(as("techA"), id), Object.assign(ok(), { day: "11/12/2026" })));
    await assertFails(setDoc(doc(as("techA"), id), Object.assign(ok(), { role: "boss" })));
    await assertFails(setDoc(doc(as("techA"), id), Object.assign(ok(), { view: "window" })));          // customer page is "full"
    await assertFails(setDoc(doc(as("techA"), id), Object.assign(ok(), { by: "x".repeat(101) })));
    await assertFails(setDoc(doc(as("techA"), id), Object.assign(ok(), { kind: "other" })));
    const j = ax(`ax_${D8}_techA_job_j1`);
    await assertFails(setDoc(doc(as("techA"), j), jobRec("techA", "Tariq", "technician", "j1", "peek")));
    const e = ax("ax_exp_techA_abcd1234");
    await assertFails(setDoc(doc(as("techA"), e), expRec("techA", "Tariq", "technician", "customers", 1)));  // unknown export
    await assertFails(setDoc(doc(as("techA"), e), expRec("techA", "Tariq", "technician", "audit", -1)));
    await assertFails(setDoc(doc(as("techA"), e), expRec("techA", "Tariq", "technician", "audit", "3")));
  });
});

describe("S6 review: role must be held by the writer; the id day = day, near the server time", () => {
  test("role is a label (owner decision): any known role is allowed so a queued line survives a role change; an unknown role is refused", async () => {
    await assertSucceeds(setDoc(doc(as("multiA"), ax(`ax_${D8}_multiA_customer_c2`)), custRec("multiA", "Mona", "accountant", "c2")));
    await assertSucceeds(setDoc(doc(as("techA"), ax(`ax_${D8}_techA_customer_c2`)), custRec("techA", "Tariq", "dispatcher", "c2")));
    await assertFails(setDoc(doc(as("multiA"), ax(`ax_${D8}_multiA_customer_c4`)), custRec("multiA", "Mona", "boss", "c4")));
    await assertFails(setDoc(doc(as("techA"), ax("ax_exp_techA_abcd1234")), expRec("techA", "Tariq", 7, "audit", 1)));
  });
  test("the day in the id must equal the record's day", async () => {
    const y = dayOf(Date.now() - 86400000);
    // id = today, record day = yesterday (yesterday itself is inside the window).
    await assertFails(setDoc(doc(as("techA"), ax(`ax_${D8}_techA_customer_c2`)), custRec("techA", "Tariq", "technician", "c2", { day: y })));
    await assertFails(setDoc(doc(as("techA"), ax(`ax_${D8}_techA_job_j1`)), jobRec("techA", "Tariq", "technician", "j1", "full", { day: y })));
    // both yesterday: allowed.
    await assertSucceeds(setDoc(doc(as("techA"), ax(`ax_${y.replace(/-/g, "")}_techA_customer_c2`)), custRec("techA", "Tariq", "technician", "c2", { day: y })));
  });
  test("day not in the future: today, tomorrow (UTC) and 10 days old allowed; 2+ days ahead and a bad date refused", async () => {
    for (const [off, n] of [[0, "c5"], [1, "c6"], [-10, "c7"]]) {
      const d = dayOf(Date.now() + off * 86400000);
      await assertSucceeds(setDoc(doc(as("techA"), ax(`ax_${d.replace(/-/g, "")}_techA_customer_${n}`)), custRec("techA", "Tariq", "technician", n, { day: d })));
    }
    for (const off of [2, 3, 400]) {
      const d = dayOf(Date.now() + off * 86400000);
      await assertFails(setDoc(doc(as("techA"), ax(`ax_${d.replace(/-/g, "")}_techA_customer_c8`)), custRec("techA", "Tariq", "technician", "c8", { day: d })));
    }
    const fut = dayOf(Date.now() + 2 * 86400000);
    await assertFails(setDoc(doc(as("techA"), ax("ax_exp_techA_abcd1234")), expRec("techA", "Tariq", "technician", "audit", 1, { day: fut })));
    await assertFails(setDoc(doc(as("techA"), ax("ax_20261340_techA_customer_c9")), custRec("techA", "Tariq", "technician", "c9", { day: "2026-13-40" })));
  });
});

describe("SR11: 'dropped' records (ax_drop_<writer>_<line>) and lostNotes", () => {
  const line = `ax_${D8}_techA_job_j1`;
  const id = ax(`ax_drop_techA_${line.slice(3)}`);
  test("lostNotes: a whole number of 1 or more is allowed; 0, a fraction, text or null are refused", async () => {
    await assertFails(setDoc(doc(as("techA"), id), dropRec("techA", line, "job", { lostNotes: 0 })));
    await assertFails(setDoc(doc(as("techA"), id), dropRec("techA", line, "job", { lostNotes: 1.5 })));
    await assertFails(setDoc(doc(as("techA"), id), dropRec("techA", line, "job", { lostNotes: "2" })));
    await assertFails(setDoc(doc(as("techA"), id), dropRec("techA", line, "job", { lostNotes: null })));
    await assertSucceeds(setDoc(doc(as("techA"), id), dropRec("techA", line, "job", { lostNotes: 1 })));
  });
  test("a dropped export line, why 'full', no lostNotes: allowed", async () => {
    const l = "ax_exp_techA_abcd1234";
    await assertSucceeds(setDoc(doc(as("techA"), ax(`ax_drop_techA_${l.slice(3)}`)), dropRec("techA", l, "export", { why: "full", lostNotes: 37 })));
  });
  test("a 'dropped' record that waited days on the phone is still accepted (no day window: it is never dropped)", async () => {
    const old = dayOf(Date.now() - 5 * 86400000);
    await assertSucceeds(setDoc(doc(as("techA"), id), dropRec("techA", line, "job", { day: old, lineDay: old })));
  });
  test("the dropped line must be the writer's own line, and lineId must match the id", async () => {
    // a line of dispA, dropped record "by techA".
    const other = `ax_${D8}_dispA_job_j1`;
    await assertFails(setDoc(doc(as("techA"), ax(`ax_drop_techA_${other.slice(3)}`)), dropRec("techA", other, "job")));
    // lineId does not match the id.
    await assertFails(setDoc(doc(as("techA"), id), dropRec("techA", `ax_${D8}_techA_job_j2`, "job")));
    // what does not match the line's kind.
    await assertFails(setDoc(doc(as("techA"), id), dropRec("techA", line, "customer")));
    // a bad why; customer data on a dropped record; a dropped record of a dropped record.
    await assertFails(setDoc(doc(as("techA"), id), dropRec("techA", line, "job", { why: "bored" })));
    await assertFails(setDoc(doc(as("techA"), id), dropRec("techA", line, "job", { customerId: "c1" })));
    const dd = `ax_drop_techA_${line.slice(3)}`;
    await assertFails(setDoc(doc(as("techA"), ax(`ax_drop_techA_${dd.slice(3)}`)), dropRec("techA", dd, null)));
    // kind "dropped" under a normal line id, and a normal line under a drop id.
    await assertFails(setDoc(doc(as("techA"), ax(line)), dropRec("techA", line, "job")));
    await assertFails(setDoc(doc(as("techA"), id), jobRec("techA", "Tariq", "technician", "j1", "full")));
  });
});

describe("SR11: reads - owner lists; a non-owner gets only his own line by id; nobody can probe", () => {
  const own = ax(`ax_${D8}_techA_customer_c1`);
  const ownMissing = ax(`ax_${D8}_techA_customer_c5`);
  const others = ax(`ax_${D8}_dispA_customer_c1`);
  const othersMissing = ax(`ax_${D8}_dispA_customer_c5`);
  test("the owner gets any record and lists the log", async () => {
    await assertSucceeds(getDoc(doc(as("ownerA"), others)));
    await assertSucceeds(getDocs(collection(as("ownerA"), "companies/A/accesslog")));
  });
  test("lists are owner-only: technician, dispatcher, owner working as technician, other company refused", async () => {
    await assertFails(getDocs(collection(as("techA"), "companies/A/accesslog")));
    await assertFails(getDocs(query(collection(as("techA"), "companies/A/accesslog"), where("byId", "==", "techA"))));
    await assertFails(getDocs(collection(as("dispA"), "companies/A/accesslog")));
    await assertFails(getDocs(collection(as("ownerTechA"), "companies/A/accesslog")));
    await assertFails(getDocs(collection(as("ownerB"), "companies/A/accesslog")));
  });
  test("a non-owner gets his OWN line by id (it exists, or not yet)", async () => {
    await assertSucceeds(getDoc(doc(as("techA"), own)));
    await assertSucceeds(getDoc(doc(as("techA"), ownMissing)));
    await assertSucceeds(getDoc(doc(as("techA"), ax("ax_exp_techA_abcd1234"))));
    await assertSucceeds(getDoc(doc(as("techA"), ax(`ax_drop_techA_${D8}_techA_job_j1`))));
    await assertSucceeds(getDoc(doc(as("ownerTechA"), ax(`ax_${D8}_ownerTechA_job_j1`))));
  });
  test("no probing: a get on another writer's id is refused whether the record exists or not", async () => {
    await assertFails(getDoc(doc(as("techA"), others)));
    await assertFails(getDoc(doc(as("techA"), othersMissing)));
    await assertFails(getDoc(doc(as("techA"), ax("ax_exp_dispA_abcd1234"))));
    await assertFails(getDoc(doc(as("techA"), ax(`ax_drop_dispA_${D8}_dispA_job_j1`))));
    // the owner switched to technician has no owner reads (SR15).
    await assertFails(getDoc(doc(as("ownerTechA"), others)));
  });
  test("'the id contains my uid' is not enough: uid outside the writer place, or a bad id form, is refused", async () => {
    await assertFails(getDoc(doc(as("techA"), ax(`ax_${D8}_dispA_customer_techA`))));       // exists
    await assertFails(getDoc(doc(as("techA"), ax(`ax_${D8}_dispA_job_techA`))));            // missing
    await assertFails(getDoc(doc(as("techA"), ax("ax_2026121_techA_customer_c1"))));        // 7-digit day
    await assertFails(getDoc(doc(as("techA"), ax("ax_x_techA"))));
    await assertFails(getDoc(doc(as("techA"), ax("ax_exp_techA_abc"))));                     // random not 8
    await assertFails(getDoc(doc(as("techA"), ax(`ax_${D8}_techA_note_c1`))));               // unknown kind
    await assertFails(getDoc(doc(as("techA"), ax(`zz_${D8}_techA_customer_c1`))));
  });
  test("own writer place but the stored record is someone else's: refused", async () => {
    await assertFails(getDoc(doc(as("techA"), ax(`ax_${D8}_techA_customer_c9`))));
  });
  test("not an active member: the exception does not apply", async () => {
    await assertFails(getDoc(doc(as("offA"), ax(`ax_${D8}_offA_customer_c1`))));
    await assertFails(getDoc(doc(as("techB"), ax(`ax_${D8}_techB_customer_c1`))));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), own)));
  });
});
