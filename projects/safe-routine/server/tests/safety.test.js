// Step S7 tests: add-only safety records. Red tags companies/{cid}/hazards/{hzId}, hazard reports hzreports/{repId},
// their updates sub-collections (DATA-MODEL D1) and the address split .../contact/main (SR25, DATA-MODEL 2.4).
// SR12, SR25, the SR21 note (allowed on closed jobs), D2 (server time), D3 (*Id fields). Licence checks are NOT tested
// (owner decision: only after CODE-RULES approval). Every rule has at least one "allowed" and one "refused" case.
// Run with: npm test (local emulator, no Firebase account). Own emulator project id, so other files cannot wipe this data.
"use strict";
const { test, describe, before, after, beforeEach } = require("node:test");
const fs = require("fs");
const path = require("path");
const {
  initializeTestEnvironment,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where, writeBatch, serverTimestamp, Timestamp,
} = require("firebase/firestore");

const PROJECT = "demo-saferoutine-safety";
const EMU = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
let env;

const H = 3600000;
const iso = (ms) => new Date(Date.now() + ms).toISOString();
const A = "companies/A";

const job = (extra) => Object.assign({
  refNumber: "JOB-1001", status: "assigned", customerId: "c1", siteShort: "Elm St, London", scheduledAt: iso(10 * H),
  tz: "America/Toronto", createdAt: iso(-24 * H), createdBy: "Olga", createdById: "ownerA", technicianId: "techA",
  teamId: "t1", priority: "normal", requiredTrade: "hvac", jobType: "repair",
}, extra || {});

// A red tag as the red tag page writes it (06-redtag-page.js:682-697), without siteAddress (SR25), + serverAt (D2).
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
// A hazard report (04-redtag-drafts-hazard-reports.js:256-262), without siteAddress, + serverAt.
const repRec = (by, jobId, extra) => Object.assign({
  jobId, equipmentId: "e1", customerId: "c1", description: "Smell of gas near the furnace.", immediate: true,
  attachments: [], status: "open", by: "Name", byId: by, byLic: "G3", at: iso(0), supervisorId: null,
  notifiedIds: ["supA"], notifiedRoles: ["managers"], serverAt: serverTimestamp(),
}, extra || {});
const upd = (by, change, extra) => Object.assign({ at: serverTimestamp(), by: "Name", byId: by, change }, extra || {});
// Seeded (stored) versions: a fixed Timestamp instead of serverTimestamp().
const stored = (r) => Object.assign({}, r, { serverAt: Timestamp.fromMillis(Date.now() - 2 * H) });

const SEED = {
  "companies/A": { name: "Company A", ownerUid: "ownerA" },
  "companies/B": { name: "Company B", ownerUid: "ownerB" },
  "companies/A/members/ownerA": { name: "Olga", role: "owner", active: true },
  "companies/A/members/dispA": { name: "Dina", role: "dispatcher", active: true },
  "companies/A/members/dispOther": { name: "Dora", role: "dispatcher", active: true },
  "companies/A/members/supA": { name: "Sami", role: "supervisor", active: true },
  "companies/A/members/techA": { name: "Tariq", role: "technician", active: true },
  "companies/A/members/tech2A": { name: "Tom", role: "technician", active: true },
  "companies/A/members/supTechA": { name: "Gus", role: "technician", active: true },
  "companies/A/members/acctA": { name: "Ann", role: "accountant", active: true },
  "companies/A/members/offTechA": { name: "Off", role: "technician", active: false },
  "companies/B/members/ownerB": { name: "Bob", role: "owner", active: true },
  "companies/A/teams/t1": { name: "North", managerIds: ["dispA", "supA"], memberIds: ["techA", "tech2A", "supTechA"], active: true },
  "companies/A/teams/t2": { name: "South", managerIds: ["dispOther"], memberIds: ["techB"], active: true },
  "companies/A/jobs/jA": job(),
  "companies/A/jobs/jA/contact/main": { siteAddress: "12 Elm St, London" },
  "companies/A/jobs/jFar": job({ refNumber: "JOB-1002", scheduledAt: iso(60 * H) }),
  "companies/A/jobs/jB": job({ refNumber: "JOB-1003", technicianId: "tech2A" }),
  "companies/A/jobs/jSup": job({ refNumber: "JOB-1004", technicianId: "tech2A", supervisorId: "supTechA" }),
  "companies/A/jobs/jClosed": job({ refNumber: "JOB-1005", status: "completed", closedAt: iso(-H) }),
  // (a) techA's job on appliance e1 (the red tags hzB / hzOwn were recorded on e1 on tech2A's job jB).
  "companies/A/jobs/jE": job({ refNumber: "JOB-1006", equipmentId: "e1" }),
  "companies/A/jobs/jE2": job({ refNumber: "JOB-1007", equipmentId: "e2" }),
  // (b) the office reassigned it from techA to tech2A.
  "companies/A/jobs/jLast": job({ refNumber: "JOB-1008", technicianId: "tech2A", lastTechId: "techA" }),
  "companies/A/jobs/jLastAcct": job({ refNumber: "JOB-1009", technicianId: "tech2A", lastTechId: "acctA" }),
  "companies/A/hazards/hz1": stored(hzRec("techA", "jA")),
  "companies/A/hazards/hz1/contact/main": { siteAddress: "12 Elm St, London" },
  "companies/A/hazards/hz1/updates/u1": { at: Timestamp.fromMillis(Date.now() - H), by: "Tariq", byId: "techA", change: { customerInformedAt: at0 } },
  "companies/A/hazards/hzFar": stored(hzRec("techA", "jFar")),
  "companies/A/hazards/hzFar/contact/main": { siteAddress: "99 Far Rd, London" },
  "companies/A/hazards/hzB": stored(hzRec("tech2A", "jB")),
  "companies/A/hazards/hzB/contact/main": { siteAddress: "7 Oak Ave, London" },
  "companies/A/hazards/hzB/updates/u1": { at: Timestamp.fromMillis(Date.now() - H), by: "Tom", byId: "tech2A", change: { customerInformedAt: at0 } },
  "companies/A/hazards/hzLast": stored(hzRec("tech2A", "jLast")),
  // techA recorded it, but jB is tech2A's job now (his own record).
  "companies/A/hazards/hzOwn": stored(hzRec("techA", "jB")),
  // Old example data: a red tag with no job (13-preview-seed.js:150).
  "companies/A/hazards/hzNoJob": stored(hzRec("supA", null)),
  "companies/A/hzreports/r1": stored(repRec("techA", "jA")),
  "companies/A/hzreports/r1/contact/main": { siteAddress: "12 Elm St, London" },
  "companies/A/hzreports/rOld": stored(repRec("techA", "jB")),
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

const as = (uid) => env.authenticatedContext(uid).firestore();
// Every refusal must come from a RULE, never from the 1000-expression limit (lesson from S3).
async function deny(p) {
  try { await p; } catch (e) {
    const m = String((e && e.message) || e);
    if (/maximum of 1000/.test(m)) throw new Error("refused by the 1000-expression limit, not by a rule: " + m.slice(0, 300));
    if ((e && e.code) === "permission-denied" || /PERMISSION_DENIED|permission-denied/i.test(m)) return;
    throw e;
  }
  throw new Error("Expected request to fail, but it succeeded.");
}
const HZ = (db, id) => doc(db, `${A}/hazards/${id}`);
const RP = (db, id) => doc(db, `${A}/hzreports/${id}`);
const HC = (db, id) => doc(db, `${A}/hazards/${id}/contact/main`);
const RC = (db, id) => doc(db, `${A}/hzreports/${id}/contact/main`);
const HU = (db, id, u) => doc(db, `${A}/hazards/${id}/updates/${u}`);
const RU = (db, id, u) => doc(db, `${A}/hzreports/${id}/updates/${u}`);
const PV = (db, id, u) => doc(db, `${A}/hazards/${id}/updates/${u}/private/main`);
const PASS = (db, uid, eq) => doc(db, `${A}/safetyEqPass/${uid}/equipment/${eq}`);
// A record and its address doc in one batch (SR25: the address goes to contact/main).
function withContact(db, ref, cref, rec, contact) {
  const b = writeBatch(db);
  b.set(ref, rec);
  b.set(cref, contact || { siteAddress: "12 Elm St, London" });
  return b.commit();
}

describe("SR12 red tag create (create-only first record)", () => {
  test("allowed: the technician records a red tag on his own job, with its address doc in the same batch", async () => {
    const db = as("techA");
    await assertSucceeds(withContact(db, HZ(db, "hzN1"), HC(db, "hzN1"), hzRec("techA", "jA")));
  });
  test("allowed: on a CLOSED job (SR21 note: red tags are never blocked by the job status)", async () => {
    const db = as("techA");
    await assertSucceeds(setDoc(HZ(db, "hzN2"), hzRec("techA", "jClosed")));
  });
  test("allowed: the job's named supervisor (technician role), the owner, the Team Leader in scope", async () => {
    await assertSucceeds(setDoc(HZ(as("supTechA"), "hzN3"), hzRec("supTechA", "jSup")));
    await assertSucceeds(setDoc(HZ(as("ownerA"), "hzN4"), hzRec("ownerA", "jB")));
    await assertSucceeds(setDoc(HZ(as("supA"), "hzN5"), hzRec("supA", "jB")));
  });
  test("refused: accountant; another technician's job; a dispatcher (no red tag role scope, rtScope); turned-off member; other company", async () => {
    await deny(setDoc(HZ(as("acctA"), "hzX1"), hzRec("acctA", "jA")));
    await deny(setDoc(HZ(as("tech2A"), "hzX2"), hzRec("tech2A", "jA")));
    await deny(setDoc(HZ(as("dispA"), "hzX3"), hzRec("dispA", "jA")));
    await deny(setDoc(HZ(as("offTechA"), "hzX4"), hzRec("offTechA", "jA")));
    await deny(setDoc(HZ(as("ownerB"), "hzX5"), hzRec("ownerB", "jA")));
  });
  test("refused: the full address or a customer name inside the record (SR25: they live in contact/main)", async () => {
    await deny(setDoc(HZ(as("techA"), "hzX6"), hzRec("techA", "jA", { siteAddress: "12 Elm St" })));
    await deny(setDoc(HZ(as("techA"), "hzX7"), hzRec("techA", "jA", { customerName: "Jane Doe" })));
  });
  test("refused: byId of someone else (D3); a phone time instead of server time in serverAt (D2); no serverAt", async () => {
    await deny(setDoc(HZ(as("techA"), "hzX8"), hzRec("tech2A", "jA")));
    await deny(setDoc(HZ(as("techA"), "hzX9"), hzRec("techA", "jA", { serverAt: Timestamp.fromMillis(Date.now() - H) })));
    const r = hzRec("techA", "jA"); delete r.serverAt;
    await deny(setDoc(HZ(as("techA"), "hzX10"), r));
  });
  test("refused: a customer that is not the job's; an unknown status; no job; a missing job; history lines at create", async () => {
    await deny(setDoc(HZ(as("techA"), "hzX11"), hzRec("techA", "jA", { customerId: "c9" })));
    await deny(setDoc(HZ(as("techA"), "hzX12"), hzRec("techA", "jA", { status: "resolved" })));
    await deny(setDoc(HZ(as("ownerA"), "hzX13"), hzRec("ownerA", null)));
    await deny(setDoc(HZ(as("ownerA"), "hzX14"), hzRec("ownerA", "jNone")));
    await deny(setDoc(HZ(as("techA"), "hzX15"), hzRec("techA", "jA", { history: [{ a: 1 }, { b: 2 }] })));
  });
  test("refused: a field the record does not have (whitelist); a bad id", async () => {
    await deny(setDoc(HZ(as("techA"), "hzX16"), hzRec("techA", "jA", { anything: 1 })));
    await deny(setDoc(HZ(as("techA"), "bad.id"), hzRec("techA", "jA")));
  });
  test("refused (D1): changing, overwriting or deleting a stored red tag — even the owner, even the recorder", async () => {
    await deny(updateDoc(HZ(as("techA"), "hz1"), { status: "resolved" }));
    await deny(updateDoc(HZ(as("ownerA"), "hz1"), { description: "changed" }));
    await deny(setDoc(HZ(as("techA"), "hz1"), hzRec("techA", "jA")));
    await deny(deleteDoc(HZ(as("ownerA"), "hz1")));
  });
});

describe("SR12 hazard report create", () => {
  test("allowed: the technician on his job; a dispatcher in team scope (owner decision); on a closed job", async () => {
    const db = as("techA");
    await assertSucceeds(withContact(db, RP(db, "rN1"), RC(db, "rN1"), repRec("techA", "jA")));
    await assertSucceeds(setDoc(RP(as("dispA"), "rN2"), repRec("dispA", "jA")));
    await assertSucceeds(setDoc(RP(as("techA"), "rN3"), repRec("techA", "jClosed")));
  });
  test("refused: accountant; another technician's job; a dispatcher of another team", async () => {
    await deny(setDoc(RP(as("acctA"), "rX1"), repRec("acctA", "jA")));
    await deny(setDoc(RP(as("tech2A"), "rX2"), repRec("tech2A", "jA")));
    await deny(setDoc(RP(as("dispOther"), "rX3"), repRec("dispOther", "jA")));
  });
  test("refused: siteAddress inside; status not open; empty description; supervisorId not the job's; immediate not yes/no", async () => {
    await deny(setDoc(RP(as("techA"), "rX4"), repRec("techA", "jA", { siteAddress: "12 Elm St" })));
    await deny(setDoc(RP(as("techA"), "rX5"), repRec("techA", "jA", { status: "tagged" })));
    await deny(setDoc(RP(as("techA"), "rX6"), repRec("techA", "jA", { description: "" })));
    await deny(setDoc(RP(as("techA"), "rX7"), repRec("techA", "jA", { supervisorId: "supTechA" })));
    await deny(setDoc(RP(as("techA"), "rX8"), repRec("techA", "jA", { immediate: "yes" })));
  });
  test("refused (D1): changing or deleting a stored hazard report", async () => {
    await deny(updateDoc(RP(as("techA"), "r1"), { status: "closed" }));
    await deny(deleteDoc(RP(as("ownerA"), "r1")));
  });
});

describe("SR12 updates (later changes are new docs)", () => {
  test("allowed: a dispatcher in scope records the written notice step (paperworkRole); a technician on the job records a step", async () => {
    await assertSucceeds(setDoc(HU(as("dispA"), "hz1", "uN1"), upd("dispA",
      { writtenNoticeSentAt: iso(-H), writtenNoticeSentBy: "Dina", writtenNoticeSentRecordedAt: iso(0), writtenNoticeOffice: true, writtenNoticeById: "dispA", writtenNoticeByRole: "dispatcher" })));
    await assertSucceeds(setDoc(HU(as("techA"), "hz1", "uN2"), upd("techA", { restored: { meter: { at: iso(-H) } } })));
  });
  test("allowed: the removal by a technician on the job, on a closed job too", async () => {
    await seed(`${A}/hazards/hzC`, stored(hzRec("ownerA", "jClosed")));
    await assertSucceeds(setDoc(HU(as("techA"), "hzC", "uN3"), upd("techA",
      { status: "resolved", clearedAt: iso(0), correctiveAction: "Fixed", clearRecordedBy: "Tariq", clearRecordedById: "techA" })));
  });
  test("allowed: an EDIT by the recorder, the Team Leader in scope, the named supervisor, the owner (rtCanEdit)", async () => {
    await assertSucceeds(setDoc(HU(as("techA"), "hz1", "uE1"), upd("techA", { description: "More detail", incomplete: false }, { reason: "detail" })));
    await assertSucceeds(setDoc(HU(as("supA"), "hzB", "uE2"), upd("supA", { codeRef: "x" })));
    await seed(`${A}/hazards/hzS`, stored(hzRec("tech2A", "jSup")));
    await assertSucceeds(setDoc(HU(as("supTechA"), "hzS", "uE3"), upd("supTechA", { description: "y" })));
    await assertSucceeds(setDoc(HU(as("ownerA"), "hzNoJob", "uE4"), upd("ownerA", { description: "z" })));
  });
  test("refused: an EDIT by a technician on the job who did not record it; by a dispatcher (step fields only)", async () => {
    await assertSucceeds(setDoc(HU(as("tech2A"), "hzOwn", "uS"), upd("tech2A", { gasShutOffAt: iso(-H) })));  // step: ok
    await deny(setDoc(HU(as("tech2A"), "hzOwn", "uE5"), upd("tech2A", { description: "changed" })));
    await deny(setDoc(HU(as("dispA"), "hz1", "uE6"), upd("dispA", { description: "changed" })));
  });
  test("refused: a technician not on the job; the accountant; turned off; another company", async () => {
    await deny(setDoc(HU(as("tech2A"), "hz1", "uX1"), upd("tech2A", { gasShutOffAt: iso(-H) })));
    await deny(setDoc(HU(as("acctA"), "hz1", "uX2"), upd("acctA", { writtenNoticeSentAt: iso(-H) })));
    await deny(setDoc(HU(as("offTechA"), "hz1", "uX3"), upd("offTechA", { gasShutOffAt: iso(-H) })));
    await deny(setDoc(HU(as("ownerB"), "hz1", "uX4"), upd("ownerB", { gasShutOffAt: iso(-H) })));
  });
  test("refused: changing who / when / where of the first record (jobId, byId, at, serverAt, history) or an unknown field", async () => {
    for (const c of [{ jobId: "jB" }, { byId: "ownerA" }, { at: iso(0) }, { serverAt: iso(0) }, { history: [] }, { siteAddress: "x" }, { other: 1 }]) {
      await deny(setDoc(HU(as("ownerA"), "hz1", "uX5"), upd("ownerA", c)));
    }
  });
  test("refused: byId of someone else; at not server time; empty change; extra field; an update for a missing record", async () => {
    await deny(setDoc(HU(as("techA"), "hz1", "uX6"), upd("ownerA", { gasShutOffAt: iso(-H) })));
    await deny(setDoc(HU(as("techA"), "hz1", "uX7"), upd("techA", { gasShutOffAt: iso(-H) }, { at: iso(0) })));
    await deny(setDoc(HU(as("techA"), "hz1", "uX8"), upd("techA", {})));
    await deny(setDoc(HU(as("techA"), "hz1", "uX9"), upd("techA", { gasShutOffAt: iso(-H) }, { extra: 1 })));
    await deny(setDoc(HU(as("ownerA"), "hzNone", "uX10"), upd("ownerA", { gasShutOffAt: iso(-H) })));
  });
  test("refused (D1): an update doc is never changed or deleted", async () => {
    await deny(updateDoc(HU(as("techA"), "hz1", "u1"), { change: { customerInformedAt: iso(0) } }));
    await deny(deleteDoc(HU(as("ownerA"), "hz1", "u1")));
  });
  test("hazard report: allowed link / close by someone in scope; told flag by the reporter after the job left him", async () => {
    await assertSucceeds(setDoc(RU(as("supA"), "r1", "v1"), upd("supA", { status: "tagged", hazardId: "hz1", taggedBy: "Sami", taggedById: "supA", taggedAt: iso(0) })));
    await assertSucceeds(setDoc(RU(as("dispA"), "r1", "v2"), upd("dispA", { status: "closed", closedReason: "Not a hazard", closedBy: "Dina", closedById: "dispA", closedAt: iso(0) })));
    await assertSucceeds(setDoc(RU(as("techA"), "rOld", "v3"), upd("techA", { handledChainToldAt: iso(0) })));
  });
  test("hazard report: refused status change by the reporter off the job; closedById of another; status open; accountant; unknown field", async () => {
    await deny(setDoc(RU(as("techA"), "rOld", "vX1"), upd("techA", { status: "closed", closedById: "techA" })));
    await deny(setDoc(RU(as("supA"), "r1", "vX2"), upd("supA", { status: "closed", closedById: "dispA" })));
    await deny(setDoc(RU(as("supA"), "r1", "vX3"), upd("supA", { status: "open" })));
    await deny(setDoc(RU(as("acctA"), "r1", "vX4"), upd("acctA", { immKeptToldAt: iso(0) })));
    await deny(setDoc(RU(as("supA"), "r1", "vX5"), upd("supA", { description: "changed" })));
  });
});

describe("SR25 / SR26 reads", () => {
  test("allowed: a technician reads the red tag and the report of his own job, and their updates", async () => {
    await assertSucceeds(getDoc(HZ(as("techA"), "hz1")));
    await assertSucceeds(getDoc(RP(as("techA"), "r1")));
    await assertSucceeds(getDocs(collection(as("techA"), `${A}/hazards/hz1/updates`)));
  });
  test("refused: a technician reads a red tag / its updates on another technician's job", async () => {
    await deny(getDoc(HZ(as("techA"), "hzB")));
    await deny(getDocs(collection(as("techA"), `${A}/hazards/hzB/updates`)));
  });
  test("allowed: the writer reads his own record after the job left him (late-write check); the owner reads all", async () => {
    await assertSucceeds(getDoc(HZ(as("techA"), "hzOwn")));
    await assertSucceeds(getDoc(HZ(as("ownerA"), "hzNoJob")));
    await assertSucceeds(getDocs(collection(as("ownerA"), `${A}/hazards`)));
  });
  test("allowed: a get of a missing id by a member (createCheck); refused for an outsider", async () => {
    await assertSucceeds(getDoc(HZ(as("techA"), "hzMissing")));
    await assertSucceeds(getDoc(RP(as("techA"), "rMissing")));
    await deny(getDoc(HZ(as("ownerB"), "hzMissing")));
  });
  test("allowed: a technician lists the red tags of his job (where jobId ==); refused: lists all, or another job's", async () => {
    await assertSucceeds(getDocs(query(collection(as("techA"), `${A}/hazards`), where("jobId", "==", "jA"))));
    await deny(getDocs(collection(as("techA"), `${A}/hazards`)));
    await deny(getDocs(query(collection(as("techA"), `${A}/hazards`), where("jobId", "==", "jB"))));
  });
  test("refused: another company reads", async () => {
    await deny(getDoc(HZ(as("ownerB"), "hz1")));
  });
});

describe("SR25 the address doc (contact/main)", () => {
  test("allowed: the technician inside the visit window; the owner; the Team Leader in scope", async () => {
    await assertSucceeds(getDoc(HC(as("techA"), "hz1")));
    await assertSucceeds(getDoc(RC(as("techA"), "r1")));
    await assertSucceeds(getDoc(HC(as("ownerA"), "hz1")));
    await assertSucceeds(getDoc(HC(as("supA"), "hz1")));
  });
  test("refused: the technician outside the window (visit in 60 h), though he reads the record itself", async () => {
    await assertSucceeds(getDoc(HZ(as("techA"), "hzFar")));
    await deny(getDoc(HC(as("techA"), "hzFar")));
  });
  test("refused: another technician; another company", async () => {
    await deny(getDoc(HC(as("tech2A"), "hz1")));
    await deny(getDoc(HC(as("ownerB"), "hz1")));
  });
  test("refused: the address doc alone after the record exists; changed; deleted; with a customer name; by another person", async () => {
    await deny(setDoc(HC(as("techA"), "hzB"), { siteAddress: "x" }));
    await deny(updateDoc(HC(as("techA"), "hz1"), { siteAddress: "x" }));
    await deny(deleteDoc(HC(as("ownerA"), "hz1")));
    const db = as("techA");
    await deny(withContact(db, HZ(db, "hzN9"), HC(db, "hzN9"), hzRec("techA", "jA"), { siteAddress: "x", customerName: "Jane" }));
    await deny(withContact(db, HZ(db, "hzN9"), HC(db, "hzN9"), hzRec("techA", "jA"), { siteAddress: "x".repeat(301) }));
  });
});

// COST GUARD: the heaviest real app writes of this part. Firestore stops a write after 1000 expressions.
// Margin (extra expressions added before the write fails), measured Dec 2026 (S7): see server/README.md.
describe("COST GUARD: heaviest safety writes stay under the 1000-expression limit", () => {
  test("COST GUARD red tag create by the Team Leader (team-scope read) with every field + contact/main in one batch", async () => {
    const db = as("supA");
    const rec = hzRec("supA", "jB", { fromReportId: "r1", fromReportBy: "Tariq", leftSite: { at: iso(0), reason: "x" },
      ratingMark: { equipmentId: "e1", n: 0 }, uploadFailedCount: 1, writtenNoticeLate: false, customerInformedBy: "S",
      customerInformedRecordedAt: iso(0), writtenNoticeSentBy: "S", writtenNoticeSentRecordedAt: iso(0),
      history: [{ at: iso(0), startedBy: "T", startedById: "techA" }] });
    await assertSucceeds(withContact(db, HZ(db, "hzG1"), HC(db, "hzG1"), rec));
  });
  test("COST GUARD red tag EDIT update by the Team Leader (step + edit fields)", async () => {
    await assertSucceeds(setDoc(HU(as("supA"), "hzB", "uG1"), upd("supA",
      { description: "d", shutoff: {}, attachments: [], gasShutOffAt: iso(-H), incomplete: false, missingAtSave: [] }, { reason: "r" })));
  });
  test("COST GUARD removal update by the Team Leader with restore + private TSSA doc in one batch", async () => {
    const db = as("supA"); const b = writeBatch(db);
    const rec = { at: iso(-H), who: "S", ref: "r", checked: "c", by: "S", byId: "supA", recordedAt: iso(0), attachments: [] };
    b.set(HU(db, "hzB", "uG2"), upd("supA", { status: "resolved", removedByType: "technician", removerName: "Sami", removerUserId: "supA",
      clearedAt: iso(0), correctiveAction: "Fixed", clearRecordedBy: "Sami", clearRecordedById: "supA", resolution: "Fixed", safeReason: "ok",
      resolvedBy: "Sami", resolvedAt: iso(0), distributorClearNoticeAt: iso(0), removalAttachments: [], restored: { meter: rec, utility: rec } }, { reason: "r" }));
    b.set(PV(db, "hzB", "uG2"), { removerTssaCert: "000111222" });
    await assertSucceeds(b.commit());
  });
  test("COST GUARD a technician reads a red tag of his appliance through the equipment pass", async () => {
    await seed(`${A}/safetyEqPass/techA/equipment/e1`, { jobId: "jE" });
    await assertSucceeds(getDoc(HZ(as("techA"), "hzB")));
  });
  test("COST GUARD hazard report create by a dispatcher in scope + contact/main", async () => {
    const db = as("dispA");
    await assertSucceeds(withContact(db, RP(db, "rG1"), RC(db, "rG1"), repRec("dispA", "jB", { followUpOf: "r1", savedOnPhoneAt: iso(-H), reporterNoTssa: true, fromRedTagDraft: true })));
  });
});

const seed = (p, data) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), p), data));

// ---- S7 fix round: owner decisions (a)-(d) ----
describe("(a) owner decision: red tags of the SAME appliance from other jobs, through an equipment pass", () => {
  test("allowed: techA (on jE, appliance e1) writes his pass and reads the red tag of e1 from tech2A's job, and its updates", async () => {
    const db = as("techA");
    await assertSucceeds(setDoc(PASS(db, "techA", "e1"), { jobId: "jE" }));
    await assertSucceeds(getDoc(HZ(db, "hzB")));
    await assertSucceeds(getDocs(collection(db, `${A}/hazards/hzB/updates`)));
    await assertSucceeds(getDocs(query(collection(db, `${A}/hazards`), where("equipmentId", "==", "e1"))));
  });
  test("refused: without a pass; its address doc (contact/main) even with the pass; hazard REPORTS of that appliance", async () => {
    await deny(getDoc(HZ(as("techA"), "hzB")));
    await deny(getDocs(query(collection(as("techA"), `${A}/hazards`), where("equipmentId", "==", "e1"))));
    await seed(`${A}/safetyEqPass/techA/equipment/e1`, { jobId: "jE" });
    await deny(getDoc(HC(as("techA"), "hzB")));
    await seed(`${A}/hzreports/rB`, stored(repRec("tech2A", "jB")));
    await deny(getDoc(RP(as("techA"), "rB")));
  });
  test("refused: a pass for a job that is not his, for another appliance, for another person, or an extra field", async () => {
    await deny(setDoc(PASS(as("techA"), "techA", "e1"), { jobId: "jB" }));
    await deny(setDoc(PASS(as("techA"), "techA", "e1"), { jobId: "jE2" }));
    await deny(setDoc(PASS(as("techA"), "tech2A", "e1"), { jobId: "jE" }));
    await deny(setDoc(PASS(as("techA"), "techA", "e1"), { jobId: "jE", x: 1 }));
    await deny(getDoc(PASS(as("tech2A"), "techA", "e1")));
  });
  test("refused: a stale pass (the job was reassigned, or its appliance changed) gives nothing", async () => {
    await seed(`${A}/safetyEqPass/techA/equipment/e1`, { jobId: "jE" });
    await seed(`${A}/jobs/jE`, job({ refNumber: "JOB-1006", equipmentId: "e1", technicianId: "tech2A" }));
    await deny(getDoc(HZ(as("techA"), "hzB")));
    await seed(`${A}/jobs/jE`, job({ refNumber: "JOB-1006", equipmentId: "e2" }));
    await deny(getDoc(HZ(as("techA"), "hzB")));
  });
  test("refused: the accountant with a pass written for him", async () => {
    await seed(`${A}/safetyEqPass/acctA/equipment/e1`, { jobId: "jE" });
    await deny(getDoc(HZ(as("acctA"), "hzB")));
  });
});

describe("(b) owner decision: the job's last technician after the office reassigned it", () => {
  test("allowed: techA (lastTechId) saves a red tag with its address doc, a hazard report and a step update on jLast", async () => {
    const db = as("techA");
    await assertSucceeds(withContact(db, HZ(db, "hzL1"), HC(db, "hzL1"), hzRec("techA", "jLast")));
    await assertSucceeds(setDoc(RP(db, "rL1"), repRec("techA", "jLast")));
    await assertSucceeds(setDoc(HU(db, "hzLast", "uL1"), upd("techA", { gasShutOffAt: iso(-H) })));
  });
  test("allowed: the office still reads it (Team Leader in scope, owner)", async () => {
    await seed(`${A}/hazards/hzL2`, stored(hzRec("techA", "jLast")));
    await assertSucceeds(getDoc(HZ(as("supA"), "hzL2")));
    await assertSucceeds(getDoc(HZ(as("ownerA"), "hzL2")));
  });
  test("refused: a technician who never had the job; an EDIT of someone else's tag by the last technician; an accountant as lastTechId", async () => {
    await deny(setDoc(HZ(as("techA"), "hzL3"), hzRec("techA", "jB")));
    await deny(setDoc(HU(as("techA"), "hzLast", "uL2"), upd("techA", { description: "changed" })));
    await deny(setDoc(RP(as("acctA"), "rL2"), repRec("acctA", "jLastAcct")));
    await deny(setDoc(HZ(as("acctA"), "hzL4"), hzRec("acctA", "jLastAcct")));
  });
});

describe("(c) owner decision: no remover address; the TSSA number only in a private sub-record (owner reads)", () => {
  const removal = { status: "resolved", removedByType: "technician", removerName: "Tariq", removerUserId: "techA", clearedAt: iso(0),
    correctiveAction: "Fixed", clearRecordedBy: "Tariq", clearRecordedById: "techA" };
  function removeWith(uid, upId, tssa, extra) {
    const db = as(uid); const b = writeBatch(db);
    b.set(HU(db, "hz1", upId), upd(uid, Object.assign({}, removal, extra || {})));
    if (tssa !== undefined) b.set(PV(db, "hz1", upId), tssa);
    return b.commit();
  }
  test("allowed: the removal update + private/main {removerTssaCert} in one batch; only the owner reads it", async () => {
    await assertSucceeds(removeWith("techA", "uR1", { removerTssaCert: "000111222" }));
    await assertSucceeds(getDoc(PV(as("ownerA"), "hz1", "uR1")));
  });
  test("refused: the TSSA number read by the writer himself, a Team Leader, a dispatcher, a coworker, the accountant", async () => {
    await assertSucceeds(removeWith("techA", "uR2", { removerTssaCert: "000111222" }));
    for (const u of ["techA", "supA", "dispA", "tech2A", "acctA"]) await deny(getDoc(PV(as(u), "hz1", "uR2")));
  });
  test("refused: removerAddress or removerTssaCert (or any address) inside the shared update", async () => {
    await deny(removeWith("techA", "uR3", undefined, { removerAddress: "1 Home St" }));
    await deny(removeWith("techA", "uR4", undefined, { removerTssaCert: "000111222" }));
    await deny(removeWith("techA", "uR5", undefined, { address: "1 Home St" }));
  });
  test("refused: private/main alone (update already stored), on a non-removal update, by another person, extra field", async () => {
    await assertSucceeds(removeWith("techA", "uR6"));
    await deny(setDoc(PV(as("techA"), "hz1", "uR6"), { removerTssaCert: "1" }));
    const db = as("techA"); const b = writeBatch(db);
    b.set(HU(db, "hz1", "uR7"), upd("techA", { gasShutOffAt: iso(-H) })); b.set(PV(db, "hz1", "uR7"), { removerTssaCert: "1" });
    await deny(b.commit());
    await deny(removeWith("techA", "uR8", { removerTssaCert: "1", removerAddress: "x" }));
    const db2 = as("supA"); const b2 = writeBatch(db2);
    b2.set(HU(db2, "hz1", "uR9"), upd("techA", removal)); b2.set(PV(db2, "hz1", "uR9"), { removerTssaCert: "1" });
    await deny(b2.commit());
  });
  test("restore: allowed with the app's fields; refused with an address field or an unknown kind", async () => {
    const rec = { at: iso(-H), who: "Tariq", ref: "", checked: "ok", by: "Tariq", byId: "techA", recordedAt: iso(0) };
    await assertSucceeds(setDoc(HU(as("techA"), "hz1", "uT1"), upd("techA", { restored: { meter: rec } })));
    await deny(setDoc(HU(as("techA"), "hz1", "uT2"), upd("techA", { restored: { meter: Object.assign({ address: "1 Home St" }, rec) } })));
    await deny(setDoc(HU(as("techA"), "hz1", "uT3"), upd("techA", { restored: { home: rec } })));
  });
});

describe("(d) owner decision: the accountant reads no safety records", () => {
  test("refused: hazards (get, list, missing id), hazard reports, updates, contact docs", async () => {
    const db = as("acctA");
    await deny(getDoc(HZ(db, "hz1")));
    await deny(getDocs(collection(db, `${A}/hazards`)));
    await deny(getDoc(HZ(db, "hzMissing")));
    await deny(getDoc(RP(db, "r1")));
    await deny(getDocs(collection(db, `${A}/hazards/hz1/updates`)));
    await deny(getDoc(HC(db, "hz1")));
    await deny(getDoc(RC(db, "r1")));
  });
  test("allowed (control): the owner reads the same docs", async () => {
    const db = as("ownerA");
    await assertSucceeds(getDoc(HZ(db, "hz1")));
    await assertSucceeds(getDoc(RP(db, "r1")));
    await assertSucceeds(getDocs(collection(db, `${A}/hazards/hz1/updates`)));
    await assertSucceeds(getDoc(RC(db, "r1")));
  });
});
