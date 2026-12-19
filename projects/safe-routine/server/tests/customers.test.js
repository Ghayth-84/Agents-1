// Step S11 tests: customers, equipment and teams (rules/25-customers.rules).
// SR1 (company separation), SR25 (technicians never read customers/*; the homeowner's signed name on an equipment record
// only inside the visit window), owner decision S3 (the accountant never reads the customer's phone), and the write rules
// derived from the app (src/js/05-equipment.js, 04-job-detail/02-job-form-readings.js,
// 11-calendar-teams/03-move-form-supervision-settings.js). Every rule has at least one "allowed" and one "refused" case.
// Run with: npm test (local emulator, no Firebase account). Own emulator project id, so other files cannot wipe this data.
"use strict";
const { test, describe, before, after, beforeEach } = require("node:test");
const fs = require("fs");
const path = require("path");
const { initializeTestEnvironment, assertSucceeds } = require("@firebase/rules-unit-testing");
const {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where, writeBatch, serverTimestamp, Timestamp,
} = require("firebase/firestore");

const PROJECT = "demo-saferoutine-customers";
const EMU = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
let env;

const H = 3600000;
const iso = (ms) => new Date(Date.now() + (ms || 0)).toISOString();
const A = "companies/A";

const job = (extra) => Object.assign({
  refNumber: "JOB-1001", status: "assigned", customerId: "c1", siteShort: "Elm St, London", scheduledAt: iso(10 * H),
  tz: "America/Toronto", createdAt: iso(-24 * H), createdBy: "Olga", createdById: "ownerA", technicianId: "techA",
  teamId: "t1", priority: "normal", requiredTrade: "hvac", jobType: "repair", leakTest: { status: "not_set" },
}, extra || {});
// One fixed creation time, so a full-record update (the form writes every field) does not change createdAt.
const CREATED = iso(-48 * H);
// equipmentForm record (05-equipment.js:100-112, :140).
const eq = (extra) => Object.assign({
  manufacturer: "Lennox", model: "EL296", serial: "SN-1", type: "Furnace", fuel: "Natural gas", refrigerant: "",
  filterSize: "16x25x1", installDate: "2015-05-01", warrantyUntil: "", notes: "Basement", siteCustomerId: "c1",
  inputBtuh: 60000, qrStatus: "not_active", createdAt: CREATED,
}, extra || {});
const cust = (extra) => Object.assign({
  name: "Jane Doe", address: "12 Elm St, London", phone: "555-0101", email: "jane@example.com", notes: "pays cash",
  accessNotes: "dog", createdAt: CREATED,
}, extra || {});
const SIG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
// OLD shape (before owner decision D5): the signed name and signature inside the equipment record. Only seeded (legacy).
const consent = () => ({ result: "approved", method: "Signature", policyVersion: "qr-v1", signedName: "Jane Doe",
  signatureImage: SIG, at: iso(-H), requestedBy: "Tariq" });
// NEW shape (D5): the equipment record keeps result, date, names, qrConsentById, consentId; the signature goes to consent/*.
const pCons = (uid, extra) => Object.assign({ result: "approved", method: "Signature", policyVersion: "qr-v1", at: iso(),
  requestedBy: "X", qrConsentById: uid }, extra || {});
const TOKEN = "abcdefabcdefabcdefabcdefabcdef12";
// consent/{id} record (saveQr, 05-equipment.js:198) + byId, serverAt, signatureImage (D5).
// siteCustomerId (S4): the appliance's customer (e2 is at c2, the others at c1).
const signRec = (uid, eqId, extra) => Object.assign({ type: "qr_activation", equipmentId: eqId,
  siteCustomerId: eqId === "e2" ? "c2" : "c1", policyVersion: "qr-v1",
  at: iso(), by: "X", byId: uid, serverAt: serverTimestamp(), method: "Signature", result: "approved", signedName: "Jane Doe",
  signatureImage: SIG }, extra || {});
const storedSign = (uid, eqId, extra) => Object.assign(signRec(uid, eqId), { serverAt: Timestamp.fromMillis(Date.now() - 60000) }, extra || {});
const activePatch = (uid, conId, extra) => Object.assign({ qrStatus: "active", qrToken: TOKEN,
  qrConsent: pCons(uid, { consentId: conId }) }, extra || {});
const withdrawPatch = (uid, st) => ({ qrStatus: st, qrToken: null, qrConsent: { result: st, method: "Signature",
  policyVersion: "qr-v1", at: iso(), recordedBy: "X", qrConsentById: uid } });

const SEED = {
  "companies/A": { name: "Company A", ownerUid: "ownerA" },
  "companies/B": { name: "Company B", ownerUid: "ownerB" },
  "companies/A/config/main": { companyName: "Company A", companyRules: { unassigned: "team" } },
  "companies/A/members/ownerA": { name: "Olga", role: "owner", active: true },
  "companies/A/members/dispA": { name: "Dina", role: "dispatcher", active: true },
  "companies/A/members/supA": { name: "Sami", role: "supervisor", active: true },
  "companies/A/members/techA": { name: "Tariq", role: "technician", active: true },
  "companies/A/members/tech2A": { name: "Tom", role: "technician", active: true },
  "companies/A/members/acctA": { name: "Ann", role: "accountant", active: true },
  "companies/A/members/soloA": { name: "Sol", role: "solo", active: true },
  "companies/A/members/offDispA": { name: "Off", role: "dispatcher", active: false },
  // Owner working in his extra role "technician" (SR15): no owner powers now.
  "companies/A/members/ownerTechA": { name: "Otto", role: "owner", roles: ["technician"], activeRole: "technician", active: true },
  "companies/A/teams/t1": { name: "North", managerIds: ["dispA", "supA"], memberIds: ["techA", "tech2A"], active: true },
  "companies/A/customers/c1": cust(),
  "companies/A/customers/c2": cust({ name: "John Roe", address: "9 Oak Ave" }),
  "companies/A/equipment/e1": eq(),
  "companies/A/equipment/e2": eq({ serial: "SN-2", siteCustomerId: "c2" }),
  // A second appliance of customer c1 (D2: not on any of techA's jobs).
  "companies/A/equipment/e3": eq({ serial: "SN-4" }),
  // A record with the homeowner's signature (QR approved): its appliance is on jFar (visit in 5 days: window closed).
  "companies/A/equipment/eCons": eq({ serial: "SN-3", qrStatus: "active", qrToken: "0123456789abcdef0123456789abcdef",
    qrConsent: consent() }),
  "companies/A/jobs/jA": job({ equipmentId: "e1" }),
  "companies/A/jobs/jFar": job({ refNumber: "JOB-1002", equipmentId: "eCons", scheduledAt: iso(5 * 24 * H) }),
  "companies/A/jobs/jOther": job({ refNumber: "JOB-1003", technicianId: "tech2A", equipmentId: "e2", customerId: "c2" }),
  // Equipment passes (60-safety.rules (a)): written by the technician himself.
  "companies/A/safetyEqPass/techA/equipment/e1": { jobId: "jA" },
  "companies/A/safetyEqPass/techA/equipment/eCons": { jobId: "jFar" },
  "companies/A/safetyEqPass/techA/equipment/e2": { jobId: "jOther" },
  "companies/A/safetyEqPass/techA/equipment/e3": { jobId: "jA" },
  // A consent record (D5) of e1 (approved, signed).
  "companies/A/consent/k1": Object.assign(signRec("dispA", "e1"), { serverAt: Timestamp.fromMillis(Date.now() - 24 * H) }),
  "companies/B/members/ownerB": { name: "Bob", role: "owner", active: true },
  "companies/B/customers/cB": cust({ name: "Other Co customer" }),
};

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: fs.readFileSync(path.join(__dirname, "..", "firestore.rules"), "utf8"), host: EMU[0], port: Number(EMU[1]) },
  });
});
after(async () => { if (env) await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [p, data] of Object.entries(SEED)) await setDoc(doc(db, p), data);
  });
});

const as = (uid) => env.authenticatedContext(uid, { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore();
// Every "refused" test must be refused by a RULE, never by Firestore's 1000-expression limit or the document-read limit.
async function deny(p) {
  try { await p; } catch (e) {
    const m = String((e && e.message) || e);
    if (/maximum of 1000/.test(m)) throw new Error("refused by the 1000-expression limit, not by a rule: " + m.slice(0, 300));
    if (/Service call error/.test(m)) throw new Error("refused by the document-read limit (10 per write, 20 per batch), not by a rule: " + m.slice(0, 300));
    if ((e && e.code) === "permission-denied" || /PERMISSION_DENIED|permission-denied/i.test(m)) return;
    throw e;
  }
  throw new Error("Expected request to fail, but it succeeded.");
}
const seed = (p, data) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), p), data));
const C = (db, id) => doc(db, `${A}/customers/${id}`);
const E = (db, id) => doc(db, `${A}/equipment/${id}`);
const T = (db, id) => doc(db, `${A}/teams/${id}`);
const rating = (by, toRaw, extra) => Object.assign({ from: "60,000 BTU/h", to: "80,000 BTU/h", fromRaw: "60000", toRaw, by: "X",
  byId: by, at: iso() }, extra || {});
const K = (db, id) => doc(db, `${A}/consent/${id}`);
// The QR approval as ONE batch (the app writes the consent record first, then the equipment: both orders pass).
const approveBatch = (uid, eqId, conId, signExtra, eqExtra) => {
  const db = as(uid); const b = writeBatch(db);
  b.set(K(db, conId), signRec(uid, eqId, signExtra));
  b.update(E(db, eqId), activePatch(uid, conId, eqExtra));
  return b.commit();
};

// ---------------------------------------------------------------- customers
describe("customers: who reads (SR1, SR25, owner decision S3)", () => {
  test("allowed: owner, dispatcher, Team Leader and Solo read one customer and the list", async () => {
    for (const u of ["ownerA", "dispA", "supA", "soloA"]) {
      await assertSucceeds(getDoc(C(as(u), "c1")));
      await assertSucceeds(getDocs(collection(as(u), `${A}/customers`)));
    }
  });
  test("allowed: a get of a missing id (createCheck before a create) for those roles", async () => {
    await assertSucceeds(getDoc(C(as("dispA"), "cust_new1")));
  });
  test("refused: a technician never reads customers/* (SR25), not even an owner working as technician", async () => {
    await deny(getDoc(C(as("techA"), "c1")));
    await deny(getDocs(collection(as("techA"), `${A}/customers`)));
    await deny(getDoc(C(as("ownerTechA"), "c1")));
  });
  test("refused: the accountant (the record holds the phone; he reads jobs/{jobId}/contact/main)", async () => {
    await deny(getDoc(C(as("acctA"), "c1")));
    await deny(getDocs(collection(as("acctA"), `${A}/customers`)));
  });
  test("refused: another company's owner, a turned-off member, a signed-out user (SR1)", async () => {
    await deny(getDoc(C(as("ownerB"), "c1")));
    await deny(getDoc(C(as("offDispA"), "c1")));
    await deny(getDoc(C(env.unauthenticatedContext().firestore(), "c1")));
    await deny(getDoc(doc(as("ownerA"), "companies/B/customers/cB")));
  });
});

describe("customers: create / update / delete (can.customers, job form new customer)", () => {
  test("allowed: owner, dispatcher and Solo add a customer (customerForm)", async () => {
    await assertSucceeds(setDoc(C(as("ownerA"), "cN1"), cust({ createdAt: iso() })));
    await assertSucceeds(setDoc(C(as("dispA"), "cN2"), cust({ createdAt: iso() })));
    await assertSucceeds(setDoc(C(as("soloA"), "cN3"), cust({ createdAt: iso() })));
  });
  test("allowed: the Team Leader adds one through the job form (name, phone, email, address, createdAt)", async () => {
    await assertSucceeds(setDoc(C(as("supA"), "cN4"), { name: "New Person", phone: "555", email: "", address: "1 Main St", createdAt: iso() }));
  });
  test("refused: technician and accountant cannot add a customer", async () => {
    await deny(setDoc(C(as("techA"), "cN5"), cust({ createdAt: iso() })));
    await deny(setDoc(C(as("acctA"), "cN6"), cust({ createdAt: iso() })));
  });
  test("refused: bad shapes (no name, unknown field, address over 300, createdAt not ISO text)", async () => {
    await deny(setDoc(C(as("ownerA"), "cN7"), cust({ name: "" })));
    await deny(setDoc(C(as("ownerA"), "cN8"), cust({ ssn: "123" })));
    await deny(setDoc(C(as("ownerA"), "cN9"), cust({ address: "x".repeat(301) })));
    await deny(setDoc(C(as("ownerA"), "cN10"), cust({ createdAt: 12345 })));
  });
  test("allowed: owner, dispatcher, Solo edit a customer (customerForm patch)", async () => {
    for (const u of ["ownerA", "dispA", "soloA"]) {
      await assertSucceeds(updateDoc(C(as(u), "c1"), { name: "Jane D.", address: "12 Elm St", phone: "555", email: "", notes: "", accessNotes: "gate 12" }));
    }
  });
  test("refused: the Team Leader (read-only Customers screen), technician, accountant edit a customer", async () => {
    await deny(updateDoc(C(as("supA"), "c1"), { accessNotes: "x" }));
    await deny(updateDoc(C(as("techA"), "c1"), { accessNotes: "x" }));
    await deny(updateDoc(C(as("acctA"), "c1"), { accessNotes: "x" }));
  });
  test("refused: changing createdAt, adding an unknown field, emptying the name", async () => {
    await deny(updateDoc(C(as("ownerA"), "c1"), { createdAt: iso() }));
    await deny(updateDoc(C(as("ownerA"), "c1"), { vip: true }));
    await deny(updateDoc(C(as("ownerA"), "c1"), { name: "" }));
  });
  test("refused: nobody deletes a customer (no delete in the app)", async () => {
    await deny(deleteDoc(C(as("ownerA"), "c1")));
  });
});

// ---------------------------------------------------------------- equipment
describe("equipment: who reads", () => {
  test("allowed: owner, dispatcher, Team Leader, accountant, Solo read any record and the list", async () => {
    for (const u of ["ownerA", "dispA", "supA", "acctA", "soloA"]) {
      await assertSucceeds(getDoc(E(as(u), "e2")));
      await assertSucceeds(getDocs(collection(as(u), `${A}/equipment`)));
    }
  });
  test("allowed: a technician gets the appliance of his own job through his equipment pass", async () => {
    await assertSucceeds(getDoc(E(as("techA"), "e1")));
  });
  test("refused: a technician lists equipment, or gets a record with no pass / a pass naming a job that is not his", async () => {
    await deny(getDocs(collection(as("techA"), `${A}/equipment`)));
    await deny(getDoc(E(as("tech2A"), "e1")));      // no pass
    await deny(getDoc(E(as("techA"), "e2")));       // pass names jOther (tech2A's job)
    await deny(getDoc(E(as("techA"), "eMissing"))); // missing record
  });
  test("refused: a pass whose job carries another appliance, or whose customer is not the record's site customer", async () => {
    await seed(`${A}/safetyEqPass/techA/equipment/e2`, { jobId: "jA" });   // jA has e1
    await deny(getDoc(E(as("techA"), "e2")));
    await seed(`${A}/jobs/jA`, job({ equipmentId: "e1", customerId: "c2" })); // record e1 is at c1
    await deny(getDoc(E(as("techA"), "e1")));
  });
  test("D2 refused: a technician gets ANOTHER appliance of the same customer (pass naming his job, or no pass)", async () => {
    await deny(getDoc(E(as("techA"), "e3")));          // pass names jA, whose appliance is e1
    await deny(getDoc(E(as("tech2A"), "e3")));
    await assertSucceeds(getDoc(E(as("dispA"), "e3")));
  });
  test("SR25 refused: a record with the homeowner's signed name, outside the visit window of the pass job", async () => {
    await deny(getDoc(E(as("techA"), "eCons")));
  });
  test("SR25 allowed: the same record inside the window (visit in 10 h)", async () => {
    await seed(`${A}/jobs/jFar`, job({ refNumber: "JOB-1002", equipmentId: "eCons", scheduledAt: iso(10 * H) }));
    await assertSucceeds(getDoc(E(as("techA"), "eCons")));
  });
  test("refused: another company, a turned-off member", async () => {
    await deny(getDoc(E(as("ownerB"), "e1")));
    await deny(getDoc(E(as("offDispA"), "e1")));
  });
});

describe("equipment: create (can.equipment; technician only through an open job of his, D1)", () => {
  test("allowed: owner, dispatcher, Team Leader, Solo add a record (with or without a customer)", async () => {
    await assertSucceeds(setDoc(E(as("ownerA"), "eN1"), eq({ createdAt: iso() })));
    await assertSucceeds(setDoc(E(as("dispA"), "eN2"), eq({ createdAt: iso(), siteCustomerId: null, inputBtuh: null })));
    await assertSucceeds(setDoc(E(as("supA"), "eN3"), eq({ createdAt: iso() })));
    await assertSucceeds(setDoc(E(as("soloA"), "eN4"), eq({ createdAt: iso() })));
  });
  test("refused: technician without a job link, accountant", async () => {
    await deny(setDoc(E(as("techA"), "eN5"), eq({ createdAt: iso() })));
    await deny(setDoc(E(as("acctA"), "eN6"), eq({ createdAt: iso() })));
  });
  test("refused: unknown customer, active QR at create, rating log at create, rating under 1000, decimal rating, no serial, unknown field", async () => {
    await deny(setDoc(E(as("ownerA"), "eN7"), eq({ siteCustomerId: "cNope" })));
    await deny(setDoc(E(as("ownerA"), "eN8"), eq({ qrStatus: "active", qrToken: "0123456789abcdef0123456789abcdef" })));
    await deny(setDoc(E(as("ownerA"), "eN9"), eq({ ratingChanges: [] })));
    await deny(setDoc(E(as("ownerA"), "eN10"), eq({ inputBtuh: 500 })));
    await deny(setDoc(E(as("ownerA"), "eN11"), eq({ inputBtuh: 60000.5 })));
    await deny(setDoc(E(as("ownerA"), "eN12"), eq({ serial: "" })));
    await deny(setDoc(E(as("ownerA"), "eN13"), eq({ ownerPhone: "555" })));
    await deny(setDoc(E(as("ownerA"), "eN14"), eq({ installDate: "May 2015" })));
  });
  test("D1 allowed: the technician adds an appliance for the customer of his open job, inside the visit window (viaJobId)", async () => {
    await assertSucceeds(setDoc(E(as("techA"), "eT1"), eq({ createdAt: iso(), viaJobId: "jA" })));
  });
  test("D1 refused: another technician's job, another customer, a closed / office-canceled job, outside the window, a bad id, the office with viaJobId", async () => {
    await deny(setDoc(E(as("techA"), "eT2"), eq({ createdAt: iso(), viaJobId: "jOther", siteCustomerId: "c2" })));
    await deny(setDoc(E(as("techA"), "eT3"), eq({ createdAt: iso(), viaJobId: "jA", siteCustomerId: "c2" })));
    await deny(setDoc(E(as("techA"), "eT4"), eq({ createdAt: iso(), viaJobId: "jA", siteCustomerId: null })));
    await deny(setDoc(E(as("techA"), "eT5"), eq({ createdAt: iso(), viaJobId: "jFar" })));         // visit in 5 days
    await deny(setDoc(E(as("techA"), "eT6"), eq({ createdAt: iso(), viaJobId: "jNope" })));
    await deny(setDoc(E(as("techA"), "eT7"), eq({ createdAt: iso(), viaJobId: "j/../jA" })));
    await deny(setDoc(E(as("dispA"), "eT8"), eq({ createdAt: iso(), viaJobId: "jA" })));
    await deny(setDoc(E(as("ownerTechA"), "eT9"), eq({ createdAt: iso(), viaJobId: "jA" })));      // not his job
    await seed(`${A}/jobs/jA`, job({ equipmentId: "e1", status: "completed" }));
    await deny(setDoc(E(as("techA"), "eT10"), eq({ createdAt: iso(), viaJobId: "jA" })));
    await seed(`${A}/jobs/jA`, job({ equipmentId: "e1", canceled: { office: true, state: "closed", at: iso(-H), byId: "dispA" } }));
    await deny(setDoc(E(as("techA"), "eT11"), eq({ createdAt: iso(), viaJobId: "jA" })));
  });
  test("D1 refused: nobody changes viaJobId later", async () => {
    await seed(`${A}/equipment/eT1`, eq({ viaJobId: "jA" }));
    await deny(updateDoc(E(as("ownerA"), "eT1"), { viaJobId: "jOther" }));
    await deny(updateDoc(E(as("ownerA"), "eT1"), { viaJobId: null }));
  });
});

describe("equipment: update", () => {
  test("allowed: office edit of the form fields (no rating change)", async () => {
    await assertSucceeds(updateDoc(E(as("dispA"), "e1"), { notes: "Attic", filterSize: "20x25x1", siteCustomerId: "c2" }));
  });
  test("allowed: a rating change with exactly one new ratingChanges entry (05-equipment.js:119-127)", async () => {
    const first = rating("ownerA", 80000);
    await assertSucceeds(updateDoc(E(as("ownerA"), "e1"), { inputBtuh: 80000, ratingChanges: [first] }));
    const second = rating("supA", 90000, { fromRaw: "80000" });
    await assertSucceeds(updateDoc(E(as("supA"), "e1"), { inputBtuh: 90000, ratingChanges: [first, second] }));
    await assertSucceeds(updateDoc(E(as("supA"), "e1"), { inputBtuh: null,
      ratingChanges: [first, second, rating("supA", null, { fromRaw: "90000" })] }));
  });
  test("refused: a rating change with no entry, a wrong entry, or a rewritten history", async () => {
    await deny(updateDoc(E(as("ownerA"), "e1"), { inputBtuh: 80000 }));
    await deny(updateDoc(E(as("ownerA"), "e1"), { inputBtuh: 80000, ratingChanges: [rating("dispA", 80000)] }));
    await deny(updateDoc(E(as("ownerA"), "e1"), { inputBtuh: 80000, ratingChanges: [rating("ownerA", 70000)] }));
    await seed(`${A}/equipment/e1`, eq({ ratingChanges: [rating("dispA", 60000)] }));
    await deny(updateDoc(E(as("ownerA"), "e1"), { inputBtuh: 80000, ratingChanges: [rating("ownerA", 60000), rating("ownerA", 80000)] }));
    await deny(updateDoc(E(as("ownerA"), "e1"), { ratingChanges: [] }));
  });
  test("W3 refused: the log lies about the old value (fromRaw), its type, or the time (back-dated / in the future)", async () => {
    await deny(updateDoc(E(as("ownerA"), "e2"), { inputBtuh: 80000, ratingChanges: [rating("ownerA", 80000, { fromRaw: "400000" })] }));
    await deny(updateDoc(E(as("ownerA"), "e2"), { inputBtuh: 80000, ratingChanges: [rating("ownerA", 80000, { fromRaw: { any: "thing" } })] }));
    await deny(updateDoc(E(as("ownerA"), "e2"), { inputBtuh: 80000, ratingChanges: [rating("ownerA", 80000, { fromRaw: 60000 })] }));
    await deny(updateDoc(E(as("ownerA"), "e2"), { inputBtuh: 80000, ratingChanges: [rating("ownerA", 80000, { fromRaw: null })] }));
    await deny(updateDoc(E(as("ownerA"), "e2"), { inputBtuh: 80000, ratingChanges: [rating("ownerA", 80000, { at: iso(-365 * 24 * H) })] }));
    await deny(updateDoc(E(as("ownerA"), "e2"), { inputBtuh: 80000, ratingChanges: [rating("ownerA", 80000, { at: iso(H) })] }));
    await deny(updateDoc(E(as("ownerA"), "e2"), { inputBtuh: 80000, ratingChanges: [rating("ownerA", 80000, { toRaw: "80000" })] }));
  });
  test("W3 allowed: an old record with only the text 'input' (fromRaw = that text, trimmed) or no rating at all (fromRaw = '')", async () => {
    await seed(`${A}/equipment/eOld`, (() => { const x = eq({ input: "  60 MBH " }); delete x.inputBtuh; return x; })());
    await deny(updateDoc(E(as("ownerA"), "eOld"), { inputBtuh: 60000, ratingChanges: [rating("ownerA", 60000, { fromRaw: "60000" })] }));
    await assertSucceeds(updateDoc(E(as("ownerA"), "eOld"), { inputBtuh: 60000, ratingChanges: [rating("ownerA", 60000, { fromRaw: "60 MBH" })] }));
    await seed(`${A}/equipment/eNone`, eq({ inputBtuh: null }));
    await deny(updateDoc(E(as("ownerA"), "eNone"), { inputBtuh: 70000, ratingChanges: [rating("ownerA", 70000, { fromRaw: "60000" })] }));
    await assertSucceeds(updateDoc(E(as("ownerA"), "eNone"), { inputBtuh: 70000, ratingChanges: [rating("ownerA", 70000, { fromRaw: "" })] }));
  });
  test("refused: accountant edits; office moves it to an unknown customer; createdAt change; legacy input change; delete", async () => {
    await deny(updateDoc(E(as("acctA"), "e1"), { notes: "x" }));
    await deny(updateDoc(E(as("ownerA"), "e1"), { siteCustomerId: "cNope" }));
    await deny(updateDoc(E(as("ownerA"), "e1"), { createdAt: iso() }));
    await seed(`${A}/equipment/eOld`, eq({ input: "60 MBH", inputBtuh: null }));
    await assertSucceeds(updateDoc(E(as("ownerA"), "eOld"), { notes: "old record still editable" }));
    await deny(updateDoc(E(as("ownerA"), "eOld"), { input: "80 MBH" }));
    await deny(deleteDoc(E(as("ownerA"), "e1")));
  });
});

describe("equipment: technician writes (finding 1, D4)", () => {
  test("allowed: the technician (pass, job writable and in its window) edits the form, the rating, and approves the QR", async () => {
    await assertSucceeds(updateDoc(E(as("techA"), "e1"), { notes: "Behind the stairs" }));
    await assertSucceeds(updateDoc(E(as("techA"), "e1"), { inputBtuh: 70000, ratingChanges: [rating("techA", 70000)] }));
    await assertSucceeds(approveBatch("techA", "e1", "kT1"));
  });
  test("allowed: the app's order, two writes: the consent record first, then the equipment record", async () => {
    await assertSucceeds(setDoc(K(as("techA"), "kT2"), signRec("techA", "e1")));
    await assertSucceeds(updateDoc(E(as("techA"), "e1"), activePatch("techA", "kT2")));
  });
  test("refused: the technician moves the appliance to another customer, or edits one with no valid pass", async () => {
    await deny(updateDoc(E(as("techA"), "e1"), { siteCustomerId: "c2" }));
    await deny(updateDoc(E(as("techA"), "e2"), { notes: "x" }));
    await deny(updateDoc(E(as("tech2A"), "e1"), { notes: "x" }));
  });
  test("finding 1 refused: any technician write when the pass job is completed or office-canceled", async () => {
    await seed(`${A}/jobs/jA`, job({ equipmentId: "e1", status: "completed", scheduledAt: iso(-90 * 24 * H) }));
    await deny(updateDoc(E(as("techA"), "e1"), { notes: "x" }));
    await seed(`${A}/jobs/jA`, job({ equipmentId: "e1", canceled: { office: true, state: "closed", at: iso(-H), byId: "dispA" } }));
    await deny(updateDoc(E(as("techA"), "e1"), { notes: "x" }));
  });
  test("finding 1 / D4: outside the visit window the technician may edit notes, but not the rating or the QR", async () => {
    await seed(`${A}/jobs/jA`, job({ equipmentId: "e1", scheduledAt: iso(5 * 24 * H) }));
    await assertSucceeds(updateDoc(E(as("techA"), "e1"), { notes: "x" }));
    await deny(updateDoc(E(as("techA"), "e1"), { inputBtuh: 70000, ratingChanges: [rating("techA", 70000)] }));
    await seed(`${A}/consent/kOut`, storedSign("techA", "e1"));
    await deny(updateDoc(E(as("techA"), "e1"), activePatch("techA", "kOut")));
    await deny(updateDoc(E(as("techA"), "e1"), withdrawPatch("techA", "declined")));
    await deny(setDoc(K(as("techA"), "kOut2"), signRec("techA", "e1")));
    // the office keeps its powers outside the window (D4)
    await assertSucceeds(updateDoc(E(as("dispA"), "e1"), { inputBtuh: 70000, ratingChanges: [rating("dispA", 70000)] }));
  });
  test("finding 1 refused (probe P2): forging the signature inside the record, or wiping the QR / consent", async () => {
    await seed(`${A}/jobs/jFar`, job({ refNumber: "JOB-1002", equipmentId: "eCons", scheduledAt: iso(10 * H) }));
    await deny(updateDoc(E(as("techA"), "eCons"), { qrStatus: "active", qrToken: "ffffffffffffffffffffffffffffffff",
      qrConsent: { result: "approved", signedName: "Fake", signatureImage: "data:image/png;base64,AAAA" } }));
    await deny(updateDoc(E(as("techA"), "eCons"), { qrStatus: "not_active", qrToken: null, qrConsent: null }));
    await deny(updateDoc(E(as("ownerA"), "eCons"), { qrStatus: "not_active", qrToken: null, qrConsent: null }));
  });
});

describe("equipment: QR and consent (W2, D5)", () => {
  test("allowed: office approval (batch), withdrawal and decline (saveQr)", async () => {
    await assertSucceeds(approveBatch("supA", "e1", "kS1"));
    await assertSucceeds(updateDoc(E(as("supA"), "e1"), withdrawPatch("supA", "withdrawn")));
    await assertSucceeds(updateDoc(E(as("dispA"), "e2"), withdrawPatch("dispA", "declined")));
    const dec = signRec("dispA", "e2", { result: "declined" }); delete dec.signedName; delete dec.signatureImage;
    await assertSucceeds(setDoc(K(as("dispA"), "kS2"), dec));
  });
  test("W2 refused (probe P3): an active QR with no consent / no consent record", async () => {
    await deny(updateDoc(E(as("dispA"), "e2"), { qrStatus: "active", qrToken: TOKEN }));
    await deny(updateDoc(E(as("dispA"), "e2"), activePatch("dispA", "kMissing")));
    await deny(updateDoc(E(as("dispA"), "e2"), activePatch("dispA", "kS1", { qrConsent: pCons("dispA") })));
  });
  test("W2 refused: the consent result does not match the status, another person's qrConsentById, a back-dated time", async () => {
    await seed(`${A}/consent/kD`, storedSign("dispA", "e2"));
    await deny(updateDoc(E(as("dispA"), "e2"), activePatch("dispA", "kD", { qrConsent: pCons("dispA", { consentId: "kD", result: "declined" }) })));
    await deny(updateDoc(E(as("dispA"), "e2"), { qrStatus: "declined", qrToken: null, qrConsent: pCons("dispA", { result: "approved" }) }));
    await deny(updateDoc(E(as("dispA"), "e2"), { qrStatus: "withdrawn", qrToken: null, qrConsent: pCons("dispA", { result: "declined" }) }));
    await deny(updateDoc(E(as("dispA"), "e2"), activePatch("dispA", "kD", { qrConsent: pCons("ownerA", { consentId: "kD" }) })));
    await deny(updateDoc(E(as("dispA"), "e2"), activePatch("dispA", "kD", { qrConsent: pCons("dispA", { consentId: "kD", at: iso(-48 * H) }) })));
    await deny(updateDoc(E(as("dispA"), "e2"), { qrStatus: "declined", qrToken: null, qrConsent: null }));
    await assertSucceeds(updateDoc(E(as("dispA"), "e2"), activePatch("dispA", "kD")));
  });
  test("W2 / D5 refused: the consent record is for another appliance, a decline, by someone else, or old (reused)", async () => {
    await seed(`${A}/consent/kE1`, storedSign("dispA", "e1"));
    await seed(`${A}/consent/kDec`, storedSign("dispA", "e2", { result: "declined" }));
    await seed(`${A}/consent/kOwn`, storedSign("ownerA", "e2"));
    await seed(`${A}/consent/kOld`, storedSign("dispA", "e2", { serverAt: Timestamp.fromMillis(Date.now() - 2 * H) }));
    for (const k of ["kE1", "kDec", "kOwn", "kOld", "k/1"]) await deny(updateDoc(E(as("dispA"), "e2"), activePatch("dispA", k)));
  });
  test("refused: an active QR with no token, a token on a declined QR, the signed name or picture in the equipment record (D5)", async () => {
    await seed(`${A}/consent/kD`, storedSign("supA", "e1"));
    await deny(updateDoc(E(as("supA"), "e1"), activePatch("supA", "kD", { qrToken: null })));
    await deny(updateDoc(E(as("supA"), "e1"), Object.assign(withdrawPatch("supA", "declined"), { qrToken: TOKEN })));
    await deny(updateDoc(E(as("supA"), "e1"), activePatch("supA", "kD", { qrConsent: pCons("supA", { consentId: "kD", signedName: "Jane Doe" }) })));
    await deny(updateDoc(E(as("supA"), "e1"), activePatch("supA", "kD", { qrConsent: pCons("supA", { consentId: "kD", signatureImage: SIG }) })));
  });
  test("D5 consent record create refused: accountant, no signed name / picture on an approval, a name on a decline, a URL picture, another byId, phone serverAt, unknown appliance, extra field", async () => {
    await deny(setDoc(K(as("acctA"), "c1"), signRec("acctA", "e1")));
    const noName = signRec("dispA", "e1"); delete noName.signedName;
    await deny(setDoc(K(as("dispA"), "c2"), noName));
    const noSig = signRec("dispA", "e1"); delete noSig.signatureImage;
    await deny(setDoc(K(as("dispA"), "c3"), noSig));
    const dec = signRec("dispA", "e1", { result: "declined" }); delete dec.signatureImage;
    await deny(setDoc(K(as("dispA"), "c4"), dec));
    await deny(setDoc(K(as("dispA"), "c5"), signRec("dispA", "e1", { signatureImage: "https://evil.example/x.png" })));
    await deny(setDoc(K(as("dispA"), "c6"), signRec("ownerA", "e1")));
    await deny(setDoc(K(as("dispA"), "c7"), signRec("dispA", "e1", { serverAt: Timestamp.now() })));
    await deny(setDoc(K(as("dispA"), "c8"), signRec("dispA", "eNope")));
    await deny(setDoc(K(as("dispA"), "c9"), signRec("dispA", "e1", { phone: "555" })));
    await deny(setDoc(K(as("dispA"), "c10"), signRec("dispA", "e1", { type: "other" })));
    await deny(setDoc(K(as("tech2A"), "c11"), signRec("tech2A", "e1")));   // no pass
  });
  test("D5 consent record create allowed: owner, dispatcher, Team Leader, Solo; a decline / withdrawal record with no name", async () => {
    for (const u of ["ownerA", "dispA", "supA", "soloA"]) await assertSucceeds(setDoc(K(as(u), "kc" + u), signRec(u, "e1")));
    const dec = signRec("dispA", "e1", { result: "withdrawn" }); delete dec.signatureImage; delete dec.signedName;
    await assertSucceeds(setDoc(K(as("dispA"), "kw1"), dec));
  });
  test("D5 read: office roles and Solo read consent records; the accountant never (not even one); the technician gets one through his pass in the window, never a list", async () => {
    for (const u of ["ownerA", "dispA", "supA", "soloA"]) {
      await assertSucceeds(getDoc(K(as(u), "k1")));
      await assertSucceeds(getDocs(collection(as(u), `${A}/consent`)));
    }
    await deny(getDoc(K(as("acctA"), "k1")));
    await deny(getDocs(collection(as("acctA"), `${A}/consent`)));
    await assertSucceeds(getDoc(K(as("techA"), "k1")));
    await deny(getDocs(collection(as("techA"), `${A}/consent`)));
    await deny(getDoc(K(as("tech2A"), "k1")));
    await seed(`${A}/jobs/jA`, job({ equipmentId: "e1", scheduledAt: iso(5 * 24 * H) }));
    await deny(getDoc(K(as("techA"), "k1")));
  });
  test("D5 allowed: the accountant reads the equipment record with the consent result and date (no name, no picture in it)", async () => {
    await assertSucceeds(approveBatch("dispA", "e1", "kA1"));
    const snap = await assertSucceeds(getDoc(E(as("acctA"), "e1")));
    const c = snap.data().qrConsent;
    if (c.result !== "approved" || !c.at || "signedName" in c || "signatureImage" in c) throw new Error("unexpected consent shape");
  });
  test("D5 refused: nobody changes or deletes a consent record", async () => {
    await deny(updateDoc(K(as("ownerA"), "k1"), { signedName: "x" }));
    await deny(deleteDoc(K(as("ownerA"), "k1")));
    await deny(setDoc(K(as("dispA"), "k1"), signRec("dispA", "e1")));
  });
});

// ---------------------------------------------------------------- teams
const team = (by, extra) => Object.assign({ name: "East", memberIds: ["techA"], managerIds: ["dispA"], active: true,
  createdAt: iso(), createdBy: "Olga", createdById: by }, extra || {});
describe("teams", () => {
  test("allowed: every active member reads teams (one and the list), the technician too (hazard report targets)", async () => {
    for (const u of ["ownerA", "techA", "acctA", "soloA"]) {
      await assertSucceeds(getDoc(T(as(u), "t1")));
      await assertSucceeds(getDocs(collection(as(u), `${A}/teams`)));
    }
  });
  test("refused: another company, a turned-off member, signed out", async () => {
    await deny(getDoc(T(as("ownerB"), "t1")));
    await deny(getDoc(T(as("offDispA"), "t1")));
    await deny(getDocs(collection(env.unauthenticatedContext().firestore(), `${A}/teams`)));
  });
  test("allowed: the owner creates a team (createdById = him) and edits name, lists, active", async () => {
    await assertSucceeds(setDoc(T(as("ownerA"), "t9"), team("ownerA")));
    await assertSucceeds(updateDoc(T(as("ownerA"), "t1"), { name: "North 2", memberIds: ["techA"], managerIds: ["supA"], active: false }));
  });
  test("refused: dispatcher / Team Leader / owner-as-technician create or edit a team", async () => {
    await deny(setDoc(T(as("dispA"), "t8"), team("dispA")));
    await deny(updateDoc(T(as("supA"), "t1"), { memberIds: ["techA", "tech2A", "supA"] }));
    await deny(updateDoc(T(as("ownerTechA"), "t1"), { name: "x" }));
  });
  test("refused: create without createdById / with another id, inactive at create, name over 60, unknown field", async () => {
    await deny(setDoc(T(as("ownerA"), "t7"), team("ownerA", { createdById: null })));
    await deny(setDoc(T(as("ownerA"), "t7"), team("dispA")));
    await deny(setDoc(T(as("ownerA"), "t7"), team("ownerA", { active: false })));
    await deny(setDoc(T(as("ownerA"), "t7"), team("ownerA", { name: "x".repeat(61) })));
    await deny(setDoc(T(as("ownerA"), "t7"), team("ownerA", { color: "red" })));
  });
  test("refused: changing createdAt / createdBy, a list that is not a list, delete", async () => {
    await deny(updateDoc(T(as("ownerA"), "t1"), { createdBy: "Someone" }));
    await deny(updateDoc(T(as("ownerA"), "t1"), { memberIds: "techA" }));
    await deny(deleteDoc(T(as("ownerA"), "t1")));
  });
});

describe("round 2: paused job (owner), consent customer (S4)", () => {
  const paused = (extra) => job(Object.assign({ equipmentId: "e1", status: "working", scheduledAt: iso(2 * H),
    paused: { at: iso(-30 * 60000), by: "Tariq", byId: "techA", schedAt: iso(2 * H) } }, extra || {}));
  test("OWNER refused: no rating or QR change by the technician while the job is paused (inside its pause window)", async () => {
    await seed(`${A}/jobs/jA`, paused());
    await assertSucceeds(updateDoc(E(as("techA"), "e1"), { notes: "paused, notes are fine" }));
    await deny(updateDoc(E(as("techA"), "e1"), { inputBtuh: 70000, ratingChanges: [rating("techA", 70000)] }));
    await deny(setDoc(K(as("techA"), "kP1"), signRec("techA", "e1")));
    await seed(`${A}/consent/kP2`, storedSign("techA", "e1"));
    await deny(updateDoc(E(as("techA"), "e1"), activePatch("techA", "kP2")));
    await deny(updateDoc(E(as("techA"), "e1"), withdrawPatch("techA", "declined")));
    // the same job not paused: allowed (control)
    await seed(`${A}/jobs/jA`, paused({ paused: null }));
    await assertSucceeds(updateDoc(E(as("techA"), "e1"), { inputBtuh: 70000, ratingChanges: [rating("techA", 70000)] }));
  });
  test("S4 refused: a consent record without siteCustomerId, or with another customer than the appliance's", async () => {
    const noC = signRec("dispA", "e1"); delete noC.siteCustomerId;
    await deny(setDoc(K(as("dispA"), "s1"), noC));
    await deny(setDoc(K(as("dispA"), "s2"), signRec("dispA", "e1", { siteCustomerId: "c2" })));
    await deny(setDoc(K(as("dispA"), "s3"), signRec("dispA", "e1", { siteCustomerId: null })));
    await deny(setDoc(K(as("techA"), "s4"), signRec("techA", "e1", { siteCustomerId: "c2" })));
    await assertSucceeds(setDoc(K(as("dispA"), "s5"), signRec("dispA", "e1")));
    await assertSucceeds(setDoc(K(as("techA"), "s6"), signRec("techA", "e1")));
  });
  test("S4 refused: the technician reads a consent record of the appliance's FORMER customer", async () => {
    await seed(`${A}/consent/kOldCust`, Object.assign(storedSign("dispA", "e1"), { siteCustomerId: "c2" }));
    await deny(getDoc(K(as("techA"), "kOldCust")));
    await assertSucceeds(getDoc(K(as("dispA"), "kOldCust")));
    await seed(`${A}/consent/kNoCust`, (() => { const x = storedSign("dispA", "e1"); delete x.siteCustomerId; return x; })());
    await deny(getDoc(K(as("techA"), "kNoCust")));
    await assertSucceeds(getDoc(K(as("techA"), "k1")));
  });
});

// COST GUARD: the heaviest writes of 25-customers.rules. Spare measured with pad units (a function of ten "1 == 1" joined
// by &&) added to the rule in a scratch copy: the numbers are in the COST note at the top of 25-customers.rules.
describe("COST GUARD: heaviest customer / equipment / team writes stay under the limits", () => {
  // Worst case (S-auth): every member of company A was signed out once before (signOutAt older than the sign-in), so
  // authFresh takes its dearer branch on every member read (review of 5363019).
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore(); const s = await getDocs(collection(db, `${A}/members`));
      for (const d of s.docs) await updateDoc(d.ref, { signOutAt: String(Math.floor(Date.now() / 1000) - 3600) });
    });
  });
  // The app writes the equipment form (05-equipment.js:128) and the QR (saveQr, :224 / :227) as SEPARATE writes.
  const allForm = (extra) => Object.assign({ manufacturer: "Carrier", model: "59TP6", serial: "SN-9", type: "Boiler",
    fuel: "Propane", refrigerant: "R-410A", filterSize: "20x25x1", installDate: "2016-06-02", warrantyUntil: "2030-01-01",
    notes: "Moved to the attic" }, extra || {});
  const bigSig = "data:image/png;base64," + "A".repeat(60000);
  // 499 old entries; the last one leaves the rating at 60000 (fromRaw of the new entry = "60000").
  const many = Array.from({ length: 499 }, (_, i) => rating("dispA", 60000 + i));
  test("COST GUARD equipment: the technician (pass, window) saves the form: every field changed + a rating change on a 500-entry log, the record has an active QR", async () => {
    await seed(`${A}/equipment/e1`, eq({ ratingChanges: many, qrStatus: "active", qrToken: TOKEN,
      qrConsent: pCons("dispA", { consentId: "k1" }) }));
    await assertSucceeds(updateDoc(E(as("techA"), "e1"), allForm({ siteCustomerId: "c1", inputBtuh: 75000,
      ratingChanges: many.concat([rating("techA", 75000)]) })));
  });
  // S5: an old record with no inputBtuh and the old text field "input" takes the legacy branch (cust_rawOld).
  test("COST GUARD equipment (legacy record): the technician saves the form + rating on a 500-entry log, no inputBtuh, old text 'input'", async () => {
    const o = eq({ ratingChanges: many, qrStatus: "active", qrToken: TOKEN, qrConsent: pCons("dispA", { consentId: "k1" }), input: " 60000 " });
    delete o.inputBtuh;
    await seed(`${A}/equipment/e1`, o);
    await assertSucceeds(updateDoc(E(as("techA"), "e1"), allForm({ siteCustomerId: "c1", inputBtuh: 75000,
      ratingChanges: many.concat([rating("techA", 75000)]) })));
  });
  test("COST GUARD equipment: the technician (pass, window) approves the QR with a large signature (consent record + equipment in one batch)", async () => {
    await seed(`${A}/equipment/e1`, eq({ ratingChanges: many }));
    await assertSucceeds(approveBatch("techA", "e1", "kBig", { signatureImage: bigSig }, { qrConsent: pCons("techA", { consentId: "kBig", recordedBy: "Tariq" }) }));
  });
  test("COST GUARD equipment: the technician adds an appliance through his job (D1)", async () => {
    await seed(`${A}/jobs/jA`, job({ equipmentId: "e1", status: "working", paused: null }));
    await assertSucceeds(setDoc(E(as("techA"), "eT1"), eq({ createdAt: iso(), viaJobId: "jA", refrigerant: "R-410A",
      warrantyUntil: "2030-01-01" })));
  });
  test("COST GUARD equipment: the dispatcher moves an appliance to another customer + every form field + rating", async () => {
    await assertSucceeds(updateDoc(E(as("dispA"), "e1"), allForm({ siteCustomerId: "c2", inputBtuh: 75000,
      ratingChanges: [rating("dispA", 75000)] })));
  });
  test("COST GUARD technician get of a signed record inside the window", async () => {
    await seed(`${A}/jobs/jFar`, job({ refNumber: "JOB-1002", equipmentId: "eCons", status: "assigned", scheduledAt: iso(10 * H),
      paused: null }));
    await assertSucceeds(getDoc(E(as("techA"), "eCons")));
  });
  test("COST GUARD technician get of a consent record (D5) inside the window", async () => {
    await assertSucceeds(getDoc(K(as("techA"), "k1")));
  });
});
