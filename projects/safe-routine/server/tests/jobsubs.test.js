// Step S13 tests: job sub-collections media, materials (expenses), help and statements (rules/45-jobsubs.rules).
// SR1, SR12 (statements are add-only, D1), SR21 (no field records on a closed / office-canceled job), owner decision S7 (d)
// (the accountant reads no safety records), D2 (server time), D3 (*Id fields), and the write rules derived from the app
// (src/js/04-job-detail/03-addbar-notes-media-leak-materials.js, 07-checklist-reminders-timeline-help.js, 05-equipment.js,
// 03-dashboards.js, 07-tasks-work-done/01-tasks-work-done.js). Every rule has an "allowed" and a "refused" case.
// Run with: npm test (local emulator, no Firebase account). Own emulator project id, so other files cannot wipe this data.
"use strict";
const { test, describe, before, after, beforeEach } = require("node:test");
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { initializeTestEnvironment, assertSucceeds } = require("@firebase/rules-unit-testing");
const {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, serverTimestamp, writeBatch, Timestamp,
} = require("firebase/firestore");

const PROJECT = "demo-saferoutine-jobsubs";
const EMU = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
let env;

const H = 3600000;
const iso = (ms) => new Date(Date.now() + (ms || 0)).toISOString();
const A = "companies/A";

const job = (extra) => Object.assign({
  refNumber: "JOB-1001", status: "working", customerId: "c1", siteShort: "Elm St, London", scheduledAt: iso(-H),
  tz: "America/Toronto", createdAt: iso(-24 * H), createdBy: "Olga", createdById: "ownerA", technicianId: "techA",
  teamId: "t1", supervisorId: "supTechA", priority: "normal", requiredTrade: "hvac", jobType: "repair",
  leakTest: { status: "not_set" },
}, extra || {});

// A server time 1 minute ago (red tag serverAt / update at, D2): "recorded just now" for W1 (round 2).
const FRESH = Timestamp.fromMillis(Date.now() - 60000);
const SEED = {
  "companies/A": { name: "Company A", ownerUid: "ownerA" },
  "companies/B": { name: "Company B", ownerUid: "ownerB" },
  "companies/A/config/main": { companyName: "Company A", companyRules: { unassigned: "team" } },
  "companies/A/members/ownerA": { name: "Olga", role: "owner", active: true },
  "companies/A/members/dispA": { name: "Dina", role: "dispatcher", active: true },
  "companies/A/members/supA": { name: "Sami", role: "supervisor", active: true },
  "companies/A/members/supOther": { name: "Sue", role: "supervisor", active: true },
  "companies/A/members/techA": { name: "Tariq", role: "technician", active: true },
  "companies/A/members/tech2A": { name: "Tom", role: "technician", active: true },
  "companies/A/members/supTechA": { name: "Gus", role: "technician", active: true },
  "companies/A/members/techB": { name: "Ben", role: "technician", active: true },
  "companies/A/members/acctA": { name: "Ann", role: "accountant", active: true },
  "companies/A/members/soloA": { name: "Sol", role: "solo", active: true },
  "companies/A/members/offTechA": { name: "Off", role: "technician", active: false },
  // Licence levels for the gas-trade clear (W6 (a)): G2 active, G2 turned off. Others have no gasLicence ("none").
  "companies/A/members/techG2": { name: "Gina", role: "technician", active: true, gasLicence: "G2" },
  "companies/A/members/techG2off": { name: "Gil", role: "technician", active: false, gasLicence: "G2" },
  "companies/A/teams/t1": { name: "North", managerIds: ["dispA", "supA"], memberIds: ["techA", "tech2A", "supTechA", "offTechA"], active: true },
  "companies/A/teams/t2": { name: "South", managerIds: ["supOther"], memberIds: ["techB"], active: true },
  "companies/A/jobs/jA": job({ equipmentId: "e1" }),
  // Another technician's open job on the same appliance e1 (red tag clear, D3), and a job on another appliance.
  "companies/A/jobs/jSame": job({ refNumber: "JOB-1010", technicianId: "tech2A", equipmentId: "e1" }),
  "companies/A/jobs/jE2": job({ refNumber: "JOB-1011", technicianId: "tech2A", equipmentId: "e2" }),
  "companies/A/jobs/jSameClosed": job({ refNumber: "JOB-1012", technicianId: "tech2A", equipmentId: "e1", status: "completed" }),
  // A plumbing job (not gas): the job form may switch it to a gas trade (W6 (a)).
  "companies/A/jobs/jP": job({ refNumber: "JOB-1013", requiredTrade: "plumbing" }),
  "companies/A/jobs/jP/statements/sNone": { kind: "leftSafe", value: true, at: iso(-H), by: "Tariq", byId: "techA", lic: "" },
  "companies/A/jobs/jP/statements/sG2": { kind: "leftSafe", value: true, at: iso(-H), by: "Gina", byId: "techG2", lic: "G2" },
  "companies/A/jobs/jP/statements/sG2off": { kind: "leftSafe", value: true, at: iso(-H), by: "Gil", byId: "techG2off", lic: "G2" },
  "companies/A/jobs/jP/statements/sGhost": { kind: "leftSafe", value: true, at: iso(-H), by: "Gone", byId: "ghost", lic: "G2" },
  // Statements already written (W6 (b)).
  "companies/A/jobs/jA/statements/sT": { kind: "leftSafe", value: true, at: iso(-H), by: "Tariq", byId: "techA", lic: "G2" },
  "companies/A/jobs/jA/statements/sOff": { kind: "leftSafe", value: false, at: iso(-H), by: "Tariq", byId: "techA", lic: "G2" },
  "companies/A/jobs/jCx/statements/sNW": { kind: "noWork", value: true, at: iso(-H), by: "Tariq", byId: "techA", lic: "G2" },
  "companies/A/jobs/jOcx/statements/sO": { kind: "leftSafe", value: true, at: iso(-2 * H), by: "Tariq", byId: "techA", lic: "G2" },
  "companies/A/jobs/jClosed/statements/sC": { kind: "leftSafe", value: true, at: iso(-2 * H), by: "Tariq", byId: "techA", lic: "G2" },
  // Red tags (D3), as stored (only the fields the statement rule reads matter here).
  "companies/A/hazards/hzI": { jobId: "jA", equipmentId: "e1", customerId: "c1", status: "open", hazardLevel: "immediate", byId: "techA", by: "Tariq", at: iso(-H), serverAt: FRESH },
  "companies/A/hazards/hzN": { jobId: "jA", equipmentId: "e1", customerId: "c1", status: "open", hazardLevel: "unsafe", byId: "techA", by: "Tariq", at: iso(-H), serverAt: FRESH },
  "companies/A/hazards/hzO": { jobId: "jA", equipmentId: "e1", customerId: "c1", status: "open", hazardLevel: "immediate", byId: "tech2A", by: "Tom", at: iso(-H), serverAt: FRESH },
  "companies/A/hazards/hzNoTag": { jobId: "jA", equipmentId: "e1", customerId: "c1", status: "no_tag", hazardLevel: "", byId: "techA", by: "Tariq", at: iso(-H), serverAt: FRESH },
  "companies/A/hazards/hzNoTag/updates/reopen": { at: FRESH, by: "Tariq", byId: "techA", change: { status: "open", tagOutcome: "attached", hazardLevel: "immediate" } },
  "companies/A/hazards/hzUp": { jobId: "jSame", equipmentId: "e1", customerId: "c1", status: "open", hazardLevel: "unsafe", byId: "tech2A", by: "Tom", at: iso(-H), serverAt: FRESH },
  "companies/A/hazards/hzUp/updates/u1": { at: FRESH, by: "Tariq", byId: "techA", change: { hazardLevel: "immediate" } },
  "companies/A/hazards/hzUp/updates/u2": { at: FRESH, by: "Tom", byId: "tech2A", change: { hazardLevel: "immediate" } },
  "companies/A/hazards/hzUp/updates/u3": { at: FRESH, by: "Tariq", byId: "techA", change: { description: "x" } },
  "companies/A/jobs/jRev": job({ refNumber: "JOB-1002", status: "completion_review" }),
  "companies/A/jobs/jClosed": job({ refNumber: "JOB-1003", status: "completed", closedAt: iso(-H) }),
  // Office cancel waiting for the technician's answer (SR21: no field records).
  "companies/A/jobs/jOcx": job({ refNumber: "JOB-1004", canceled: { office: true, state: "awaiting_tech", at: iso(-H), byId: "dispA", techId: "techA" } }),
  // Canceled on site by the technician (statements noWork / leftOff).
  "companies/A/jobs/jCx": job({ refNumber: "JOB-1005", canceled: { at: iso(-H), by: "Tariq", byId: "techA", reason: "no access", leave: { state: "off" } } }),
  // Canceled "as reported by the technician (by phone)" by the dispatcher.
  "companies/A/jobs/jCxRep": job({ refNumber: "JOB-1006", canceled: { at: iso(-H), by: "Dina", byId: "dispA",
    asReported: { techId: "techA", tech: "Tariq", byId: "dispA" }, leave: { state: "off" } } }),
  "companies/A/jobs/jT2": job({ refNumber: "JOB-1007", technicianId: "techB", teamId: "t2", supervisorId: null }),
  "companies/A/jobs/jSolo": job({ refNumber: "JOB-1008", technicianId: "soloA", teamId: null, supervisorId: null }),
  "companies/B/members/ownerB": { name: "Bob", role: "owner", active: true },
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
// A red tag as the red tag page writes it (same as tests/safety.test.js hzRec): immediate, on appliance e1.
const at0 = iso(-2 * H);
const hzRec = (by, jobId, extra) => Object.assign({
  rtv: 2, tagOutcome: "attached", noTagReason: "", noTagNote: "", equipmentId: "e1", hazardLevel: "immediate",
  description: "Flue disconnected at the draft hood.", codeRef: "", tssaNotified: false,
  shutoff: { appliance: true, at: at0 }, told: { copyLeft: true, utilityVerbal: { done: true, at: at0, method: "phone" } },
  gasShutOff: true, gasShutOffAt: at0, customerInformedAt: null, distributorNotifiedAt: at0, writtenNoticeSentAt: null,
  tagAffixed: true, userNoticeGiven: true, jobId, customerId: "c1", attachments: [], status: "open", by: "Name", byId: by,
  at: at0, createdAt: at0, history: [], gasShutOffBy: "Name", gasShutOffRecordedAt: at0,
  distributorNotifiedRecordedBy: "Name", distributorNotifiedRecordedAt: at0, writtenNoticeDueAt: iso(14 * 24 * H),
  incomplete: false, missingAtSave: [], serverAt: serverTimestamp(),
}, extra || {});
const SUB = (db, jobId, kind, id) => doc(db, `${A}/jobs/${jobId}/${kind}/${id}`);
const filePath = (jobId, uid, id) => `companies/A/jobs/${jobId}/files/${uid}/${id || "f_abcdef12"}`;

// ---------------------------------------------------------------- media
const media = (jobId, uid, extra) => Object.assign({ url: filePath(jobId, uid), assetId: "as_1", category: "Before",
  caption: "Nameplate", contentType: "image/jpeg", at: serverTimestamp(), by: "X", byId: uid }, extra || {});
describe("media (photos and video)", () => {
  test("allowed: the technician on the job, the named supervisor, the owner and the Team Leader in scope add a photo record", async () => {
    await assertSucceeds(setDoc(SUB(as("techA"), "jA", "media", "m1"), media("jA", "techA")));
    await assertSucceeds(setDoc(SUB(as("supTechA"), "jA", "media", "m2"), media("jA", "supTechA")));
    await assertSucceeds(setDoc(SUB(as("ownerA"), "jA", "media", "m3"), media("jA", "ownerA")));
    await assertSucceeds(setDoc(SUB(as("supA"), "jA", "media", "m4"), media("jA", "supA")));
  });
  test("refused: dispatcher (no field work), accountant, a technician not on the job, the Team Leader out of scope", async () => {
    await deny(setDoc(SUB(as("dispA"), "jA", "media", "m5"), media("jA", "dispA")));
    await deny(setDoc(SUB(as("acctA"), "jA", "media", "m6"), media("jA", "acctA")));
    await deny(setDoc(SUB(as("tech2A"), "jA", "media", "m7"), media("jA", "tech2A")));
    await deny(setDoc(SUB(as("supOther"), "jA", "media", "m8"), media("jA", "supOther")));
  });
  test("refused (SR21): a closed job, a job the office canceled", async () => {
    await deny(setDoc(SUB(as("techA"), "jClosed", "media", "m9"), media("jClosed", "techA")));
    await deny(setDoc(SUB(as("techA"), "jOcx", "media", "m10"), media("jOcx", "techA")));
  });
  test("refused: a URL / data: picture / another job's or another person's storage path, byId of someone else, a phone time", async () => {
    await deny(setDoc(SUB(as("techA"), "jA", "media", "m11"), media("jA", "techA", { url: "https://example.com/a.jpg" })));
    await deny(setDoc(SUB(as("techA"), "jA", "media", "m12"), media("jA", "techA", { url: "data:image/png;base64,AAAA" })));
    await deny(setDoc(SUB(as("techA"), "jA", "media", "m13"), media("jA", "techA", { url: filePath("jT2", "techA") })));
    await deny(setDoc(SUB(as("techA"), "jA", "media", "m14"), media("jA", "techA", { url: filePath("jA", "tech2A") })));
    await deny(setDoc(SUB(as("techA"), "jA", "media", "m15"), media("jA", "techA", { byId: "tech2A" })));
    await deny(setDoc(SUB(as("techA"), "jA", "media", "m16"), media("jA", "techA", { at: iso() })));
    await deny(setDoc(SUB(as("techA"), "jA", "media", "m17"), media("jA", "techA", { gps: "43.1,-81.2" })));
  });
  test("allowed read: whoever may read the job, the accountant too; refused: a technician not on the job, another company", async () => {
    await seed(`${A}/jobs/jA/media/m1`, media("jA", "techA", { at: iso() }));
    await assertSucceeds(getDoc(SUB(as("acctA"), "jA", "media", "m1")));
    await assertSucceeds(getDocs(collection(as("techA"), `${A}/jobs/jA/media`)));
    await deny(getDoc(SUB(as("techB"), "jA", "media", "m1")));
    await deny(getDocs(collection(as("ownerB"), `${A}/jobs/jA/media`)));
  });
  test("refused: nobody changes or deletes a photo record", async () => {
    await seed(`${A}/jobs/jA/media/m1`, media("jA", "techA", { at: iso() }));
    await deny(updateDoc(SUB(as("techA"), "jA", "media", "m1"), { caption: "x" }));
    await deny(deleteDoc(SUB(as("ownerA"), "jA", "media", "m1")));
  });
});

// ---------------------------------------------------------------- materials
const mat = (jobId, uid, extra) => Object.assign({ description: "Flame sensor", qty: 1, unitCost: 24.5, source: "Van stock",
  receiptUrl: filePath(jobId, uid, "r_abcdef12"), receiptAssetId: "as_2", receiptType: "image/jpeg", status: "pending",
  by: "X", byId: uid, at: serverTimestamp() }, extra || {});
const matSeed = (uid, extra) => mat("jA", uid, Object.assign({ at: iso(-H) }, extra || {}));
const decide = (uid, status, extra) => Object.assign({ status, decidedBy: "Ann", decidedById: uid, decidedAt: serverTimestamp() }, extra || {});
describe("materials (expenses): create", () => {
  test("allowed: the technician on the job (receipt path of his own), the owner, without a receipt", async () => {
    await assertSucceeds(setDoc(SUB(as("techA"), "jA", "materials", "x1"), mat("jA", "techA")));
    await assertSucceeds(setDoc(SUB(as("ownerA"), "jA", "materials", "x2"), mat("jA", "ownerA", { receiptUrl: null, receiptAssetId: null, receiptType: null })));
  });
  test("refused: accountant, dispatcher, a closed job, a decided status at create, a data: receipt, a negative cost", async () => {
    await deny(setDoc(SUB(as("acctA"), "jA", "materials", "x3"), mat("jA", "acctA")));
    await deny(setDoc(SUB(as("dispA"), "jA", "materials", "x4"), mat("jA", "dispA")));
    await deny(setDoc(SUB(as("techA"), "jClosed", "materials", "x5"), mat("jClosed", "techA")));
    await deny(setDoc(SUB(as("techA"), "jA", "materials", "x6"), mat("jA", "techA", { status: "approved" })));
    await deny(setDoc(SUB(as("techA"), "jA", "materials", "x7"), mat("jA", "techA", { receiptUrl: "data:application/pdf;base64,AAAA" })));
    await deny(setDoc(SUB(as("techA"), "jA", "materials", "x8"), mat("jA", "techA", { unitCost: -1 })));
    await deny(setDoc(SUB(as("techA"), "jA", "materials", "x9"), mat("jA", "techA", { qty: "1" })));
  });
  test("allowed read: accountant, the technician on the job; refused: a technician not on it", async () => {
    await seed(`${A}/jobs/jA/materials/x1`, matSeed("techA"));
    await assertSucceeds(getDocs(collection(as("acctA"), `${A}/jobs/jA/materials`)));
    await assertSucceeds(getDoc(SUB(as("techA"), "jA", "materials", "x1")));
    await deny(getDoc(SUB(as("tech2A"), "jA", "materials", "x1")));
  });
});

describe("materials: decide (can.expenses)", () => {
  test("allowed: the accountant approves, the owner asks a question, also on a closed job", async () => {
    await seed(`${A}/jobs/jA/materials/x1`, matSeed("techA"));
    await seed(`${A}/jobs/jClosed/materials/x2`, mat("jClosed", "techA", { at: iso(-H) }));
    await assertSucceeds(updateDoc(SUB(as("acctA"), "jA", "materials", "x1"), decide("acctA", "approved")));
    await assertSucceeds(updateDoc(SUB(as("ownerA"), "jClosed", "materials", "x2"), decide("ownerA", "clarify", { clarifyMsg: "Receipt?" })));
  });
  test("allowed: Solo decides on his own job; refused on another job", async () => {
    await seed(`${A}/jobs/jSolo/materials/x1`, mat("jSolo", "soloA", { at: iso(-H) }));
    await seed(`${A}/jobs/jA/materials/x1`, matSeed("techA"));
    await assertSucceeds(updateDoc(SUB(as("soloA"), "jSolo", "materials", "x1"), decide("soloA", "approved")));
    await deny(updateDoc(SUB(as("soloA"), "jA", "materials", "x1"), decide("soloA", "approved")));
  });
  test("refused: technician / dispatcher / Team Leader decide; a question with no text; an already decided expense; phone time; another decidedById", async () => {
    await seed(`${A}/jobs/jA/materials/x1`, matSeed("techA"));
    await deny(updateDoc(SUB(as("techA"), "jA", "materials", "x1"), decide("techA", "approved")));
    await deny(updateDoc(SUB(as("dispA"), "jA", "materials", "x1"), decide("dispA", "approved")));
    await deny(updateDoc(SUB(as("supA"), "jA", "materials", "x1"), decide("supA", "rejected")));
    await deny(updateDoc(SUB(as("acctA"), "jA", "materials", "x1"), decide("acctA", "clarify")));
    await deny(updateDoc(SUB(as("acctA"), "jA", "materials", "x1"), decide("acctA", "approved", { decidedAt: iso() })));
    await deny(updateDoc(SUB(as("acctA"), "jA", "materials", "x1"), decide("ownerA", "approved")));
    await deny(updateDoc(SUB(as("acctA"), "jA", "materials", "x1"), decide("acctA", "approved", { unitCost: 1 })));
    await seed(`${A}/jobs/jA/materials/x2`, matSeed("techA", { status: "approved" }));
    await deny(updateDoc(SUB(as("acctA"), "jA", "materials", "x2"), decide("acctA", "rejected")));
  });
});

describe("materials: reply to the accountant's question", () => {
  const reply = (uid) => ({ status: "pending", reply: "Receipt added", repliedAt: serverTimestamp(), repliedById: uid });
  test("allowed: the technician on the job and the owner answer a question (also on a closed job)", async () => {
    await seed(`${A}/jobs/jA/materials/x1`, matSeed("techA", { status: "clarify", clarifyMsg: "Receipt?" }));
    await seed(`${A}/jobs/jClosed/materials/x2`, mat("jClosed", "techA", { at: iso(-H), status: "clarify", clarifyMsg: "?" }));
    await assertSucceeds(updateDoc(SUB(as("techA"), "jA", "materials", "x1"), reply("techA")));
    await assertSucceeds(updateDoc(SUB(as("ownerA"), "jClosed", "materials", "x2"), reply("ownerA")));
  });
  test("refused: accountant, the named supervisor, another technician; a reply on a pending expense; a reply that also changes the cost", async () => {
    await seed(`${A}/jobs/jA/materials/x1`, matSeed("techA", { status: "clarify", clarifyMsg: "Receipt?" }));
    await deny(updateDoc(SUB(as("acctA"), "jA", "materials", "x1"), reply("acctA")));
    await deny(updateDoc(SUB(as("supTechA"), "jA", "materials", "x1"), reply("supTechA")));
    await deny(updateDoc(SUB(as("tech2A"), "jA", "materials", "x1"), reply("tech2A")));
    await deny(updateDoc(SUB(as("techA"), "jA", "materials", "x1"), Object.assign(reply("techA"), { unitCost: 99 })));
    await seed(`${A}/jobs/jA/materials/x2`, matSeed("techA"));
    await deny(updateDoc(SUB(as("techA"), "jA", "materials", "x2"), reply("techA")));
  });
});

describe("materials: replace an earlier try (W6)", () => {
  const old = () => matSeed("techA");
  const replaced = (o) => ({ description: o.description, qty: o.qty, unitCost: o.unitCost, source: o.source, receiptUrl: o.receiptUrl,
    receiptAssetId: o.receiptAssetId, receiptType: o.receiptType, attachments: null });
  const patch = (uid, o, extra) => Object.assign({ description: "Flame sensor x2", qty: 2, unitCost: 24.5, source: "Van stock",
    receiptUrl: o.receiptUrl, receiptAssetId: o.receiptAssetId, receiptType: o.receiptType, attachments: null,
    history: [{ at: iso(), by: "Tariq", byId: uid, replaced: replaced(o) }], updatedAt: serverTimestamp(), updatedBy: "Tariq",
    updatedById: uid }, extra || {});
  test("allowed: the writer replaces his own pending expense; the old values go to history exactly", async () => {
    await seed(`${A}/jobs/jA/materials/x1`, old());
    await assertSucceeds(updateDoc(SUB(as("techA"), "jA", "materials", "x1"), patch("techA", old())));
  });
  test("refused: history that does not hold the old values; someone else's expense; a decided expense; a closed job; status change", async () => {
    await seed(`${A}/jobs/jA/materials/x1`, old());
    const bad = patch("techA", old()); bad.history[0].replaced.unitCost = 1;
    await deny(updateDoc(SUB(as("techA"), "jA", "materials", "x1"), bad));
    await deny(updateDoc(SUB(as("ownerA"), "jA", "materials", "x1"), patch("ownerA", old())));
    await deny(updateDoc(SUB(as("techA"), "jA", "materials", "x1"), patch("techA", old(), { history: [] })));
    await seed(`${A}/jobs/jA/materials/x2`, matSeed("techA", { status: "approved" }));
    await deny(updateDoc(SUB(as("techA"), "jA", "materials", "x2"), patch("techA", old(), { status: "pending" })));
    await seed(`${A}/jobs/jClosed/materials/x3`, mat("jClosed", "techA", { at: iso(-H) }));
    await deny(updateDoc(SUB(as("techA"), "jClosed", "materials", "x3"), patch("techA", mat("jClosed", "techA"))));
  });
  test("S9 refused: a history entry whose name is not text or is over 200 characters", async () => {
    await seed(`${A}/jobs/jA/materials/x1`, old());
    const bad = patch("techA", old()); bad.history[0].by = "x".repeat(201);
    await deny(updateDoc(SUB(as("techA"), "jA", "materials", "x1"), bad));
    const bad2 = patch("techA", old()); bad2.history[0].by = 5;
    await deny(updateDoc(SUB(as("techA"), "jA", "materials", "x1"), bad2));
  });
  test("refused: nobody deletes an expense", async () => {
    await seed(`${A}/jobs/jA/materials/x1`, old());
    await deny(deleteDoc(SUB(as("ownerA"), "jA", "materials", "x1")));
    await deny(deleteDoc(SUB(as("acctA"), "jA", "materials", "x1")));
  });
});

// ---------------------------------------------------------------- help
const help = (uid, extra) => Object.assign({ message: "Pilot will not light", by: "X", byId: uid, at: serverTimestamp(), status: "open" }, extra || {});
const answer = (uid, extra) => Object.assign({ status: "resolved", response: "Check the thermocouple", resolvedBy: "Sami",
  resolvedAt: serverTimestamp(), resolvedById: uid }, extra || {});
describe("help requests", () => {
  test("allowed: the technician / Solo on his own job asks for help (also in review)", async () => {
    await assertSucceeds(setDoc(SUB(as("techA"), "jA", "help", "h1"), help("techA", { attachments: [] })));
    await assertSucceeds(setDoc(SUB(as("soloA"), "jSolo", "help", "h2"), help("soloA")));
    await assertSucceeds(setDoc(SUB(as("techA"), "jRev", "help", "h3"), help("techA")));
  });
  test("refused: owner / Team Leader / named supervisor ask; a closed job; another person's byId; status resolved at create", async () => {
    await deny(setDoc(SUB(as("ownerA"), "jA", "help", "h4"), help("ownerA")));
    await deny(setDoc(SUB(as("supA"), "jA", "help", "h5"), help("supA")));
    await deny(setDoc(SUB(as("supTechA"), "jA", "help", "h6"), help("supTechA")));
    await deny(setDoc(SUB(as("techA"), "jClosed", "help", "h7"), help("techA")));
    await deny(setDoc(SUB(as("techA"), "jA", "help", "h8"), help("tech2A")));
    await deny(setDoc(SUB(as("techA"), "jA", "help", "h9"), help("techA", { status: "resolved" })));
  });
  test("allowed: the Team Leader in scope and the owner answer an open request", async () => {
    await seed(`${A}/jobs/jA/help/h1`, help("techA", { at: iso(-H) }));
    await seed(`${A}/jobs/jT2/help/h2`, help("techB", { at: iso(-H) }));
    await assertSucceeds(updateDoc(SUB(as("supA"), "jA", "help", "h1"), answer("supA")));
    await assertSucceeds(updateDoc(SUB(as("ownerA"), "jT2", "help", "h2"), answer("ownerA")));
  });
  test("refused: dispatcher, technician, a Team Leader out of scope answer; a second answer; an answer that changes the question", async () => {
    await seed(`${A}/jobs/jA/help/h1`, help("techA", { at: iso(-H) }));
    await deny(updateDoc(SUB(as("dispA"), "jA", "help", "h1"), answer("dispA")));
    await deny(updateDoc(SUB(as("techA"), "jA", "help", "h1"), answer("techA")));
    await deny(updateDoc(SUB(as("supOther"), "jA", "help", "h1"), answer("supOther")));
    await deny(updateDoc(SUB(as("supA"), "jA", "help", "h1"), answer("supA", { message: "changed" })));
    await deny(updateDoc(SUB(as("supA"), "jA", "help", "h1"), answer("supA", { resolvedAt: iso() })));
    await seed(`${A}/jobs/jA/help/h2`, help("techA", { at: iso(-H), status: "resolved", response: "x" }));
    await deny(updateDoc(SUB(as("supA"), "jA", "help", "h2"), answer("supA")));
  });
  test("allowed read: who may read the job; refused: a technician not on it; delete refused", async () => {
    await seed(`${A}/jobs/jA/help/h1`, help("techA", { at: iso(-H) }));
    await assertSucceeds(getDocs(collection(as("supA"), `${A}/jobs/jA/help`)));
    await assertSucceeds(getDoc(SUB(as("techA"), "jA", "help", "h1")));
    await deny(getDoc(SUB(as("techB"), "jA", "help", "h1")));
    await deny(deleteDoc(SUB(as("ownerA"), "jA", "help", "h1")));
  });
});

// ---------------------------------------------------------------- statements (SR12)
const st = (uid, kind, value, extra) => Object.assign({ kind, value, at: serverTimestamp(), by: "X", byId: uid, lic: "G2" }, extra || {});
describe("SR12 statements: add-only", () => {
  test("allowed: 'left in safe operating condition' by the technician, the named supervisor, the Team Leader in scope", async () => {
    await assertSucceeds(setDoc(SUB(as("techA"), "jA", "statements", "s1"), st("techA", "leftSafe", true)));
    await assertSucceeds(setDoc(SUB(as("supTechA"), "jA", "statements", "s2"), st("supTechA", "leftSafe", true)));
    await assertSucceeds(setDoc(SUB(as("supA"), "jA", "statements", "s3"), st("supA", "leftSafe", true)));
  });
  test("refused: leftSafe by dispatcher / accountant / another technician; on a job in review, closed, office-canceled", async () => {
    await deny(setDoc(SUB(as("dispA"), "jA", "statements", "s4"), st("dispA", "leftSafe", true)));
    await deny(setDoc(SUB(as("acctA"), "jA", "statements", "s5"), st("acctA", "leftSafe", true)));
    await deny(setDoc(SUB(as("tech2A"), "jA", "statements", "s6"), st("tech2A", "leftSafe", true)));
    await deny(setDoc(SUB(as("techA"), "jRev", "statements", "s7"), st("techA", "leftSafe", true)));
    await deny(setDoc(SUB(as("techA"), "jClosed", "statements", "s8"), st("techA", "leftSafe", true)));
    await deny(setDoc(SUB(as("techA"), "jOcx", "statements", "s9"), st("techA", "leftSafe", true)));
  });
  test("W6 refused (probe): nobody clears at will: the dispatcher in scope, the owner, the Team Leader, no clearsId / viaTagId", async () => {
    await deny(setDoc(SUB(as("dispA"), "jA", "statements", "s10"), st("dispA", "leftSafe", false)));
    await deny(setDoc(SUB(as("dispA"), "jA", "statements", "s10b"), st("dispA", "leftSafe", false, { clearsId: "sT" })));
    await deny(setDoc(SUB(as("ownerA"), "jA", "statements", "s10c"), st("ownerA", "leftSafe", false, { clearsId: "sT" })));
    await deny(setDoc(SUB(as("supA"), "jA", "statements", "s10d"), st("supA", "leftSafe", false, { clearsId: "sT" })));
    await deny(setDoc(SUB(as("dispA"), "jCx", "statements", "s12"), st("dispA", "noWork", false, { clearsId: "sNW" })));
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "s10e"), st("techA", "leftSafe", false)));
  });
  test("refused: a clear on a closed job, by the accountant, by a dispatcher out of scope (another team's job)", async () => {
    await deny(setDoc(SUB(as("techA"), "jClosed", "statements", "s13"), st("techA", "leftSafe", false, { clearsId: "sC" })));
    await deny(setDoc(SUB(as("acctA"), "jA", "statements", "s14"), st("acctA", "leftSafe", false, { clearsId: "sT" })));
    await deny(setDoc(SUB(as("dispA"), "jT2", "statements", "s15"), st("dispA", "leftSafe", false)));
  });
  test("allowed: 'did not work on it' / 'left OFF' by the person who recorded the on-site cancel, the named supervisor, the technician it was reported for", async () => {
    await assertSucceeds(setDoc(SUB(as("techA"), "jCx", "statements", "s16"), st("techA", "noWork", true)));
    await assertSucceeds(setDoc(SUB(as("supTechA"), "jCx", "statements", "s17"), st("supTechA", "leftOff", true)));
    await assertSucceeds(setDoc(SUB(as("techA"), "jCxRep", "statements", "s18"), st("techA", "leftOff", true)));
  });
  test("refused: cancel statements by the office person who recorded it 'as reported', another technician, on a job not canceled, an office cancel, closed", async () => {
    await deny(setDoc(SUB(as("dispA"), "jCxRep", "statements", "s19"), st("dispA", "noWork", true)));
    await deny(setDoc(SUB(as("tech2A"), "jCx", "statements", "s20"), st("tech2A", "noWork", true)));
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "s21"), st("techA", "noWork", true)));
    await deny(setDoc(SUB(as("techA"), "jOcx", "statements", "s22"), st("techA", "leftOff", true)));
    await seed(`${A}/jobs/jCxC`, job({ status: "completed", canceled: { at: iso(-H), byId: "techA" } }));
    await deny(setDoc(SUB(as("techA"), "jCxC", "statements", "s23"), st("techA", "noWork", true)));
  });
  test("refused: unknown kind, value not true/false, phone time, another person's byId, extra field", async () => {
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "s24"), st("techA", "allGood", true)));
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "s25"), st("techA", "leftSafe", "yes")));
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "s26"), st("techA", "leftSafe", true, { at: iso() })));
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "s27"), st("supTechA", "leftSafe", true)));
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "s28"), st("techA", "leftSafe", true, { note: "x" })));
  });
  test("SR12 refused: nobody changes or deletes a statement, not even the owner or the writer", async () => {
    await seed(`${A}/jobs/jA/statements/s1`, st("techA", "leftSafe", true, { at: iso(-H) }));
    await deny(updateDoc(SUB(as("techA"), "jA", "statements", "s1"), { value: false }));
    await deny(updateDoc(SUB(as("ownerA"), "jA", "statements", "s1"), { value: false }));
    await deny(deleteDoc(SUB(as("ownerA"), "jA", "statements", "s1")));
    await deny(deleteDoc(SUB(as("techA"), "jA", "statements", "s1")));
    // overwrite with set() = an update: refused
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "s1"), st("techA", "leftSafe", false)));
  });
  test("read: the technician on the job and the office in scope; refused: the accountant (no safety records), another technician", async () => {
    await seed(`${A}/jobs/jA/statements/s1`, st("techA", "leftSafe", true, { at: iso(-H) }));
    await assertSucceeds(getDoc(SUB(as("techA"), "jA", "statements", "s1")));
    await assertSucceeds(getDocs(collection(as("dispA"), `${A}/jobs/jA/statements`)));
    await deny(getDoc(SUB(as("acctA"), "jA", "statements", "s1")));
    await deny(getDocs(collection(as("acctA"), `${A}/jobs/jA/statements`)));
    await deny(getDoc(SUB(as("techB"), "jA", "statements", "s1")));
  });
});

describe("W6 statement clears (owner decision Dec 16 2026): only the app's three cases", () => {
  test("(b) allowed: the writer unticks his own statement on a writable job (readings), also 'did not work on it'", async () => {
    await assertSucceeds(setDoc(SUB(as("techA"), "jA", "statements", "c1"), st("techA", "leftSafe", false, { clearsId: "sT" })));
    await assertSucceeds(setDoc(SUB(as("techA"), "jCx", "statements", "c2"), st("techA", "noWork", false, { clearsId: "sNW" })));
  });
  test("(b) refused: on an office-canceled or closed job; a statement of another kind, a clear (value false), a missing one, a bad id; extra via fields", async () => {
    await deny(setDoc(SUB(as("techA"), "jOcx", "statements", "c3"), st("techA", "leftSafe", false, { clearsId: "sO" })));
    await deny(setDoc(SUB(as("techA"), "jClosed", "statements", "c4"), st("techA", "leftSafe", false, { clearsId: "sC" })));
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "c5"), st("techA", "noWork", false, { clearsId: "sT" })));
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "c6"), st("techA", "leftSafe", false, { clearsId: "sOff" })));
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "c7"), st("techA", "leftSafe", false, { clearsId: "sNope" })));
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "c8"), st("techA", "leftSafe", false, { clearsId: "../jP/statements/sNone" })));
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "c9"), st("techA", "leftSafe", false, { clearsId: "sT", viaUpdId: "u1" })));
    await deny(setDoc(SUB(as("tech2A"), "jA", "statements", "c10"), st("tech2A", "leftSafe", false, { clearsId: "sT" })));
  });
  test("refused: a NEW statement (value true) with clearsId / viaTagId", async () => {
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "c11"), st("techA", "leftSafe", true, { clearsId: "sT" })));
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "c12"), st("techA", "leftSafe", true, { viaTagId: "hzI" })));
  });
  // (a): the job form switches a non-gas job to a gas trade in the SAME batch.
  const gasBatch = (uid, jobId, stId, clearsId, trade, extra) => {
    const db = as(uid); const b = writeBatch(db);
    if (trade) b.update(doc(db, `${A}/jobs/${jobId}`), { requiredTrade: trade });
    b.set(SUB(db, jobId, "statements", stId), st(uid, "leftSafe", false, Object.assign({ clearsId }, extra || {})));
    return b.commit();
  };
  test("(a) allowed: the office in scope switches the trade to gas and clears a statement by someone below G2 (none, turned-off G2, missing member)", async () => {
    await assertSucceeds(gasBatch("dispA", "jP", "g1", "sNone", "hvac"));
    await seed(`${A}/jobs/jP`, job({ refNumber: "JOB-1013", requiredTrade: "plumbing" }));
    await assertSucceeds(gasBatch("supA", "jP", "g2", "sG2off", "hvac"));
    await seed(`${A}/jobs/jP`, job({ refNumber: "JOB-1013", requiredTrade: "plumbing" }));
    await assertSucceeds(gasBatch("ownerA", "jP", "g3", "sGhost", "hvac"));
  });
  test("(a) refused: no trade change in the batch, a switch to a non-gas trade, the writer is an active G2, a technician, out of scope", async () => {
    await deny(gasBatch("dispA", "jP", "g4", "sNone", null));
    await deny(gasBatch("dispA", "jP", "g5", "sNone", "electrical"));
    await deny(gasBatch("dispA", "jP", "g6", "sG2", "hvac"));
    await deny(gasBatch("techA", "jP", "g7", "sG2", "hvac"));
    await deny(gasBatch("supOther", "jP", "g8", "sNone", "hvac"));
    // a gas job already: a trade change between gas trades is not a switch to gas
    await seed(`${A}/jobs/jP`, job({ refNumber: "JOB-1013", requiredTrade: "hvac" }));
    await deny(gasBatch("dispA", "jP", "g9", "sNone", "plumbing"));
  });
  // (c) owner decision D3: an IMMEDIATE red tag clears "left safe" on its job and other jobs of the same appliance.
  const viaTag = (uid, jobId, stId, extra) => setDoc(SUB(as(uid), jobId, "statements", stId), st(uid, "leftSafe", false, extra));
  test("(c) allowed: the writer of an immediate red tag clears on the tag's job and on another open job of the same appliance", async () => {
    await assertSucceeds(viaTag("techA", "jA", "t1", { viaTagId: "hzI" }));
    await assertSucceeds(viaTag("techA", "jSame", "t2", { viaTagId: "hzI" }));
  });
  test("(c) allowed: through the update that made it immediate (upgrade on an open tag; reopen on the tag's own job)", async () => {
    await assertSucceeds(viaTag("techA", "jSame", "t3", { viaTagId: "hzUp", viaUpdId: "u1" }));
    await assertSucceeds(viaTag("techA", "jA", "t4", { viaTagId: "hzNoTag", viaUpdId: "reopen" }));
  });
  test("(c) allowed: the red tag and the clear in ONE batch (getAfter)", async () => {
    const db = as("techA"); const b = writeBatch(db);
    b.set(doc(db, `${A}/hazards/hzNew1`), hzRec("techA", "jA"));
    b.set(SUB(db, "jSame", "statements", "t5"), st("techA", "leftSafe", false, { viaTagId: "hzNew1" }));
    await assertSucceeds(b.commit());
  });
  test("(c) refused: a tag that is not immediate, written by someone else, a no-tag record without its reopen, another appliance, a closed job, kind not leftSafe, a missing tag", async () => {
    await deny(viaTag("techA", "jA", "t6", { viaTagId: "hzN" }));
    await deny(viaTag("techA", "jA", "t7", { viaTagId: "hzO" }));
    await deny(viaTag("techA", "jA", "t8", { viaTagId: "hzNoTag" }));
    await deny(viaTag("techA", "jSame", "t9", { viaTagId: "hzNoTag", viaUpdId: "reopen" }));   // reopened record: own job only
    await deny(viaTag("techA", "jE2", "t10", { viaTagId: "hzI" }));
    await deny(viaTag("techA", "jSameClosed", "t11", { viaTagId: "hzI" }));
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "t12"), st("techA", "noWork", false, { viaTagId: "hzI" })));
    await deny(viaTag("techA", "jA", "t13", { viaTagId: "hzMissing" }));
    await deny(viaTag("techA", "jA", "t14", { viaTagId: "hzI", clearsId: "sT" }));
  });
  test("(c) refused: an update written by someone else, an update that did not make it immediate, a bad update id", async () => {
    await deny(viaTag("techA", "jSame", "t15", { viaTagId: "hzUp", viaUpdId: "u2" }));
    await deny(viaTag("techA", "jSame", "t16", { viaTagId: "hzUp", viaUpdId: "u3" }));
    await deny(viaTag("techA", "jSame", "t17", { viaTagId: "hzUp", viaUpdId: "u1/x" }));
    await deny(viaTag("tech2A", "jSame", "t18", { viaTagId: "hzUp", viaUpdId: "u1" }));
  });
});

describe("S8 / S9: ids in the file pattern, history names", () => {
  test("S8 refused: a job id with regex characters cannot widen the storage path pattern", async () => {
    // "|" splits the pattern; "\x2f" is "/" inside the pattern (a doc id cannot hold "/" itself).
    const evil = "jX|.*files\\x2ftechB\\x2f.*|y";
    const evil2 = "jX|.*";
    await seed(`${A}/jobs/${evil}`, job({ refNumber: "JOB-9" }));
    await seed(`${A}/jobs/${evil2}`, job({ refNumber: "JOB-9b" }));
    // another person's file on another job
    await deny(setDoc(SUB(as("techA"), evil, "media", "m1"), media(evil, "techA", { url: "companies/A/jobs/jT2/files/techB/f_abcdef12" })));
    // my own file, but under another job
    await deny(setDoc(SUB(as("techA"), evil2, "media", "m2"), media(evil2, "techA", { url: filePath("jT2", "techA") })));
    await seed(`${A}/jobs/jX`, job({ refNumber: "JOB-10" }));
    await assertSucceeds(setDoc(SUB(as("techA"), "jX", "media", "m3"), media("jX", "techA")));
  });
});

describe("round 2: W1 red tag clear only right after the tag / update is recorded, S3, W4 attachments", () => {
  const viaTag = (uid, jobId, stId, extra) => setDoc(SUB(as(uid), jobId, "statements", stId), st(uid, "leftSafe", false, extra));
  const oldTag = (ms) => Object.assign({ jobId: "jT2", equipmentId: "e1", customerId: "c1", status: "open", hazardLevel: "immediate",
    byId: "techB", by: "Ben", at: iso(-H) }, ms === null ? {} : { serverAt: Timestamp.fromMillis(Date.now() - ms) });
  test("W1 refused (probe): an immediate tag written a year ago clears 'left safe' on another team's job", async () => {
    await seed(`${A}/hazards/hzOld`, oldTag(365 * 24 * H));
    await deny(viaTag("techB", "jSame", "w1", { viaTagId: "hzOld" }));
    await seed(`${A}/hazards/hzOld`, oldTag(null));             // no server time (old data)
    await deny(viaTag("techB", "jSame", "w2", { viaTagId: "hzOld" }));
    await seed(`${A}/hazards/hzOld`, oldTag(11 * 60000));       // 11 minutes old
    await deny(viaTag("techB", "jSame", "w3", { viaTagId: "hzOld" }));
    await seed(`${A}/hazards/hzOld`, oldTag(60000));            // 1 minute old: the app's case (same appliance)
    await assertSucceeds(viaTag("techB", "jSame", "w4", { viaTagId: "hzOld" }));
  });
  test("W1 refused: an old upgrade / reopen update", async () => {
    await seed(`${A}/hazards/hzUp/updates/u1`, { at: Timestamp.fromMillis(Date.now() - 2 * H), by: "Tariq", byId: "techA", change: { hazardLevel: "immediate" } });
    await deny(viaTag("techA", "jSame", "w5", { viaTagId: "hzUp", viaUpdId: "u1" }));
    await seed(`${A}/hazards/hzNoTag/updates/reopen`, { at: Timestamp.fromMillis(Date.now() - 2 * H), by: "Tariq", byId: "techA",
      change: { status: "open", tagOutcome: "attached", hazardLevel: "immediate" } });
    await deny(viaTag("techA", "jA", "w6", { viaTagId: "hzNoTag", viaUpdId: "reopen" }));
  });
  test("S3 refused (probe): I untick my own statement after the job was given to another technician", async () => {
    await seed(`${A}/jobs/jA`, job({ technicianId: "tech2A", equipmentId: "e1" }));
    await deny(setDoc(SUB(as("techA"), "jA", "statements", "w7"), st("techA", "leftSafe", false, { clearsId: "sT" })));
  });
  // W4 (owner, Dec 16 2026): at most 7 attachments on an expense, 20 on a help request; each url my own path under this job.
  const fileAtt = (jobId, uid, i) => ({ id: "att_" + i, kind: "photo", label: "", note: "", at: iso(), by: "X", byId: uid,
    url: filePath(jobId, uid, "f_abcdef" + String(i).padStart(2, "0")), assetId: "as_" + i, contentType: "image/jpeg", name: "p.jpg" });
  const textAtt = (uid, i) => ({ id: "att_t" + i, kind: "text", label: "", note: "", at: iso(), by: "X", byId: uid, text: "note " + i });
  const atts = (jobId, uid, n) => Array.from({ length: n }, (_, i) => (i % 4 === 3 ? textAtt(uid, i) : fileAtt(jobId, uid, i)));
  test("W4 allowed: 7 attachments on an expense, 20 on a help request (files of mine under this job + text items)", async () => {
    await assertSucceeds(setDoc(SUB(as("techA"), "jA", "materials", "a1"), mat("jA", "techA", { attachments: atts("jA", "techA", 7) })));
    await assertSucceeds(setDoc(SUB(as("techA"), "jA", "help", "a2"), help("techA", { attachments: atts("jA", "techA", 20) })));
  });
  test("W4 refused: 8 items on an expense / 21 on a help request; another person's path; another job's path; a data: picture; a web link; an item that is not a map", async () => {
    for (const kind of ["materials", "help"]) {
      const max = kind === "materials" ? 7 : 20;
      const last = (v) => { const l = atts("jA", "techA", max); l[max - 1] = Object.assign({}, fileAtt("jA", "techA", max - 1), { url: v }); return l; };
      const rec = (l) => kind === "materials" ? mat("jA", "techA", { attachments: l }) : help("techA", { attachments: l });
      await deny(setDoc(SUB(as("techA"), "jA", kind, "b1"), rec(atts("jA", "techA", max + 1))));
      await assertSucceeds(setDoc(SUB(as("techA"), "jA", kind, "b0"), rec(atts("jA", "techA", max))));
      await deny(setDoc(SUB(as("techA"), "jA", kind, "b2"), rec(last(filePath("jA", "tech2A", "f_zzzzzz99")))));
      await deny(setDoc(SUB(as("techA"), "jA", kind, "b3"), rec(last(filePath("jT2", "techA", "f_zzzzzz99")))));
      await deny(setDoc(SUB(as("techA"), "jA", kind, "b4"), rec(last("data:image/png;base64,AAAA"))));
      await deny(setDoc(SUB(as("techA"), "jA", kind, "b5"), rec(last("https://example.com/a.jpg"))));
      await deny(setDoc(SUB(as("techA"), "jA", kind, "b6"), rec(["data:image/png;base64,AAAA"])));
      const first = atts("jA", "techA", 3); first[0].url = filePath("jA", "tech2A", "f_zzzzzz99");
      await deny(setDoc(SUB(as("techA"), "jA", kind, "b7"), rec(first)));
      await assertSucceeds(setDoc(SUB(as("techA"), "jA", kind, "b8"), rec(atts("jA", "techA", 3))));
    }
  });
});

describe("COST GUARD: heaviest job sub-collection writes stay under the limits", () => {
  const replaceN = async (n) => {
    // Worst case (S-auth): the writer was signed out once before (signOutAt set, older than his sign-in).
    await seed(`${A}/members/supA`, { name: "Sami", role: "supervisor", active: true, signOutAt: String(Math.floor(Date.now() / 1000) - 3600) });
    const hist = Array.from({ length: 49 }, (_, i) => ({ at: iso(-H), by: "Sami", byId: "supA", replaced: { description: "d" + i } }));
    const o = mat("jA", "supA", { at: iso(-H), history: hist, attachments: [{ kind: "text", text: "a" }] });
    await seed(`${A}/jobs/jA/materials/x1`, o);
    return updateDoc(SUB(as("supA"), "jA", "materials", "x1"), {
      description: "New", qty: 3, unitCost: 10, source: "Supplier purchase", receiptUrl: filePath("jA", "supA", "r_zzzzzz99"),
      receiptAssetId: "as_9", receiptType: "application/pdf",
      attachments: Array.from({ length: n }, (_, i) => ({ id: "a" + i, kind: "photo", label: "", note: "", at: iso(), by: "Sami",
        byId: "supA", url: filePath("jA", "supA", "f_abcdef" + String(i).padStart(2, "0")), assetId: "as" + i,
        contentType: "image/jpeg", name: "p.jpg" })),
      history: hist.concat([{ at: iso(), by: "Sami", byId: "supA", replaced: { description: o.description, qty: o.qty,
        unitCost: o.unitCost, source: o.source, receiptUrl: o.receiptUrl, receiptAssetId: o.receiptAssetId,
        receiptType: o.receiptType, attachments: o.attachments } }]),
      updatedAt: serverTimestamp(), updatedBy: "Sami", updatedById: "supA" });
  };
  // W4 COST: the Team Leader's expense replace has room for 7 attachments only (measured in round 2: 7 fits, 8 does not,
  // with signOutAt set). Owner decision (Dec 16 2026): expenses are capped at 7 attachments (create AND replace), so a
  // replace never reaches the 1000-expression limit; 8 is refused by the rule itself.
  test("COST GUARD materials replace: the Team Leader (team scope, signed out once) replaces his own expense with a 49-entry history and 7 attachments", async () => {
    await assertSucceeds(replaceN(7));
  });
  test("cap: the same replace with 8 attachments is refused by the rule (not by the expression limit)", async () => {
    let msg = "";
    try { await replaceN(8); } catch (e) { msg = String(e.message); }
    assert.match(msg, /PERMISSION_DENIED|permission/i);
    assert.doesNotMatch(msg, /maximum of 1000/);
  });
  test("COST GUARD materials create: the Team Leader adds an expense with 7 file attachments", async () => {
    const l = Array.from({ length: 7 }, (_, i) => ({ id: "a" + i, kind: "photo", url: filePath("jA", "supA", "f_abcdef" + String(i).padStart(2, "0")) }));
    await assertSucceeds(setDoc(SUB(as("supA"), "jA", "materials", "xc"), mat("jA", "supA", { attachments: l })));
  });
  test("COST GUARD help: the technician asks for help with 20 file attachments", async () => {
    const l = Array.from({ length: 20 }, (_, i) => ({ id: "a" + i, kind: "photo", url: filePath("jA", "techA", "f_abcdef" + String(i).padStart(2, "0")) }));
    await assertSucceeds(setDoc(SUB(as("techA"), "jA", "help", "hc"), help("techA", { attachments: l })));
  });
  test("COST GUARD statement clear (a): the Team Leader in team scope switches the trade to gas and clears in one batch", async () => {
    const db = as("supA"); const b = writeBatch(db);
    b.update(doc(db, `${A}/jobs/jP`), { requiredTrade: "hvac" });
    b.set(SUB(db, "jP", "statements", "s1"), st("supA", "leftSafe", false, { clearsId: "sG2off" }));
    await assertSucceeds(b.commit());
  });
  test("COST GUARD statement clear (b): the writer unticks his own statement", async () => {
    await assertSucceeds(setDoc(SUB(as("techA"), "jA", "statements", "s2"), st("techA", "leftSafe", false, { clearsId: "sT" })));
  });
  test("COST GUARD statement clear (c): through the upgrade update, on another job of the same appliance", async () => {
    await assertSucceeds(setDoc(SUB(as("techA"), "jSame", "statements", "s3"), st("techA", "leftSafe", false, { viaTagId: "hzUp", viaUpdId: "u1" })));
  });
  test("COST GUARD statement clear (c): a new immediate red tag + the clear on another job in ONE batch", async () => {
    const db = as("techA"); const b = writeBatch(db);
    b.set(doc(db, `${A}/hazards/hzNew2`), hzRec("techA", "jA"));
    b.set(SUB(db, "jSame", "statements", "s4"), st("techA", "leftSafe", false, { viaTagId: "hzNew2" }));
    b.set(SUB(db, "jA", "statements", "s5"), st("techA", "leftSafe", false, { viaTagId: "hzNew2" }));
    await assertSucceeds(b.commit());
  });
  test("COST GUARD media: the Team Leader in team scope adds a photo record", async () => {
    await assertSucceeds(setDoc(SUB(as("supA"), "jA", "media", "m1"), media("jA", "supA")));
  });
});
