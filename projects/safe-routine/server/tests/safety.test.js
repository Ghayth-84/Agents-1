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
// The removal update as the app writes it (05-safety-notices-hazard-cards-removal.js:750-752), without removerAddress
// and removerTssaCert (owner decision (c)).
const rmChange = (uid, extra) => Object.assign({ status: "resolved", removedByType: "technician", removerName: "Tariq",
  removerUserId: uid, correctiveAction: "Fixed the flue", clearedAt: iso(0), distributorClearNoticeAt: iso(-H), clearRecordedBy: "Tariq",
  clearRecordedById: uid, resolution: "Fixed the flue", safeReason: "Tested, no spillage", resolvedBy: "Tariq", resolvedAt: iso(0) }, extra || {});
// One restore entry (06-redtag-page.js:1003-1004).
const rstRec = (uid, extra) => Object.assign({ at: iso(-H), who: "Tariq", ref: "", checked: "Leak test ok", by: "Tariq", byId: uid,
  recordedAt: iso(0) }, extra || {});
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
  "companies/A/members/soloA": { name: "Sol", role: "solo", active: true },
  // Appliances (equipment/{eqId}.siteCustomerId, 05-equipment.js:101): e1, e2 of customer c1; e9 of customer c2.
  "companies/A/equipment/e1": { type: "furnace", siteCustomerId: "c1" },
  "companies/A/equipment/e2": { type: "water heater", siteCustomerId: "c1" },
  "companies/A/equipment/e9": { type: "boiler", siteCustomerId: "c2" },
  "companies/B/members/ownerB": { name: "Bob", role: "owner", active: true },
  "companies/A/teams/t1": { name: "North", managerIds: ["dispA", "supA"], memberIds: ["techA", "tech2A", "supTechA"], active: true },
  "companies/A/teams/t2": { name: "South", managerIds: ["dispOther"], memberIds: ["techB"], active: true },
  "companies/A/config/main": { companyName: "Company A", companyRules: { unassigned: "team" } },
  "companies/A/jobs/jA": job(),
  // An unassigned job of team t1 (the office scope reads config/main, then the team).
  "companies/A/jobs/jU": job({ refNumber: "JOB-1017", technicianId: null }),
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
  "companies/A/jobs/jLastOff": job({ refNumber: "JOB-1010", technicianId: "tech2A", lastTechId: "offTechA" }),
  "companies/A/jobs/jLastGone": job({ refNumber: "JOB-1011", technicianId: "tech2A", lastTechId: "goneTech" }),
  // P1: a job pointed at another customer's appliance (e9 is c2's), or at an appliance with no equipment record.
  "companies/A/jobs/jEX": job({ refNumber: "JOB-1012", equipmentId: "e9" }),
  "companies/A/jobs/jGhost": job({ refNumber: "JOB-1013", equipmentId: "eGhost" }),
  "companies/A/jobs/jSolo": job({ refNumber: "JOB-1014", technicianId: "soloA", equipmentId: "e1", teamId: null }),
  // On e1: techA's job with the ACCOUNTANT as named supervisor; tech2A's job with supTechA as named supervisor.
  "companies/A/jobs/jEAcct": job({ refNumber: "JOB-1015", equipmentId: "e1", supervisorId: "acctA" }),
  "companies/A/jobs/jESup": job({ refNumber: "JOB-1016", technicianId: "tech2A", equipmentId: "e1", supervisorId: "supTechA" }),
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
  // "No red tag needed" (06-redtag-page.js:683), recorded by techA on jA.
  "companies/A/hazards/hzNoTag": stored(hzRec("techA", "jA", { status: "no_tag", tagOutcome: "none_needed", equipmentId: null })),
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

const as = (uid) => env.authenticatedContext(uid, { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore();
// Every refusal must come from a RULE, never from the 1000-expression limit (lesson from S3).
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
    await assertSucceeds(setDoc(HU(as("techA"), "hz1", "uN2"), upd("techA", { restored: { meter: rstRec("techA") } })));
  });
  test("allowed: the removal by a technician on the job, on a closed job too", async () => {
    await seed(`${A}/hazards/hzC`, stored(hzRec("ownerA", "jClosed")));
    await assertSucceeds(setDoc(HU(as("techA"), "hzC", "uN3"), upd("techA", rmChange("techA"))));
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
    const rec = hzRec("supA", "jB", { equipmentId: "e2", fromReportId: "r1", fromReportBy: "Tariq",
      leftSite: { at: iso(0), reason: "other", note: "n", by: "Sami", byId: "supA" },
      ratingMark: { equipmentId: "e1", n: 0 }, uploadFailedCount: 1, writtenNoticeLate: false, customerInformedBy: "S",
      customerInformedRecordedAt: iso(0), writtenNoticeSentBy: "S", writtenNoticeSentRecordedAt: iso(0),
      history: [{ at: iso(0), startedBy: "T", startedById: "techA" }] });
    await assertSucceeds(withContact(db, HZ(db, "hzG1"), HC(db, "hzG1"), rec));
  });
  test("COST GUARD red tag EDIT update by the Team Leader (step + edit fields)", async () => {
    await assertSucceeds(setDoc(HU(as("supA"), "hzB", "uG1"), upd("supA",
      { description: "d", shutoff: {}, attachments: [], gasShutOffAt: iso(-H), incomplete: false, missingAtSave: [] }, { reason: "r" })));
  });
  test("COST GUARD removal update by the Team Leader (every removal field + attachments) + private TSSA doc in one batch", async () => {
    const db = as("supA"); const b = writeBatch(db);
    b.set(HU(db, "hzB", "uG2"), upd("supA", rmChange("supA", { removalAttachments: [{ id: "a1" }] }), { reason: "r" }));
    b.set(PV(db, "hzB", "uG2"), { removerTssaCert: "000111222" });
    await assertSucceeds(b.commit());
  });
  test("COST GUARD restore update by the Team Leader (both kinds, with attachments, as the app sends them)", async () => {
    await assertSucceeds(setDoc(HU(as("supA"), "hzB", "uG4"), upd("supA",
      { restored: { meter: rstRec("supA", { attachments: [{ id: "a1" }] }), utility: rstRec("tech2A", { ref: "T-1", attachments: [{ id: "a2" }] }) } })));
  });
  test("COST GUARD returning technician: removal on an old red tag through his equipment pass (all checks fail first)", async () => {
    await seed(`${A}/safetyEqPass/techA/equipment/e1`, { jobId: "jE" });
    const db = as("techA"); const b = writeBatch(db);
    b.set(HU(db, "hzB", "uG5"), upd("techA", rmChange("techA", { removalAttachments: [{ id: "a1" }] }), { reason: "r" }));
    b.set(PV(db, "hzB", "uG5"), { removerTssaCert: "000111222" });
    await assertSucceeds(b.commit());
  });
  test("COST GUARD unassigned job (config + team read): red tag create by the Team Leader with every field + contact/main", async () => {
    const db = as("supA");
    const rec = hzRec("supA", "jU", { equipmentId: "e2", fromReportId: "r1", fromReportBy: "Tariq",
      leftSite: { at: iso(0), reason: "other", note: "n", by: "Sami", byId: "supA" },
      ratingMark: { equipmentId: "e1", n: 0 }, uploadFailedCount: 1, writtenNoticeLate: false, customerInformedBy: "S",
      customerInformedRecordedAt: iso(0), writtenNoticeSentBy: "S", writtenNoticeSentRecordedAt: iso(0),
      history: [{ at: iso(0), startedBy: "T", startedById: "techA" }] });
    await assertSucceeds(withContact(db, HZ(db, "hzG7"), HC(db, "hzG7"), rec));
  });
  test("COST GUARD unassigned job: hazard report by a dispatcher; removal + TSSA doc by the Team Leader", async () => {
    const d = as("dispA");
    await assertSucceeds(withContact(d, RP(d, "rG7"), RC(d, "rG7"), repRec("dispA", "jU", { followUpOf: "r1", savedOnPhoneAt: iso(-H),
      reporterNoTssa: true, fromRedTagDraft: true, notifiedIds: Array.from({ length: 50 }, (_, i) => "u" + i), notifiedRoles: ["managers", "owner"] })));
    await seed(`${A}/hazards/hzU`, stored(hzRec("techA", "jU", { status: "no_tag", tagOutcome: "none_needed", equipmentId: null })));
    await seed(`${A}/hazards/hzU/updates/reopen`, { at: Timestamp.now(), by: "T", byId: "techA", change: { status: "open", tagOutcome: "attached" } });
    const db = as("supA"); const b = writeBatch(db);
    b.set(HU(db, "hzU", "uG7"), upd("supA", rmChange("supA", { removalAttachments: [{ id: "a1" }] }), { reason: "r" }));
    b.set(PV(db, "hzU", "uG7"), { removerTssaCert: "000111222" });
    await assertSucceeds(b.commit());
  });
  test("COST GUARD last technician: red tag create with every field + contact/main; removal of his own tag + TSSA doc", async () => {
    const db = as("techA");
    const rec = hzRec("techA", "jLast", { equipmentId: "e2", fromReportId: "r1", fromReportBy: "Tariq",
      leftSite: { at: iso(0), reason: "other", note: "n", by: "Tariq", byId: "techA" },
      ratingMark: { equipmentId: "e1", n: 0 }, uploadFailedCount: 1, writtenNoticeLate: false, customerInformedBy: "S",
      customerInformedRecordedAt: iso(0), writtenNoticeSentBy: "S", writtenNoticeSentRecordedAt: iso(0),
      history: [{ at: iso(0), startedBy: "T", startedById: "techA" }] });
    await assertSucceeds(withContact(db, HZ(db, "hzG8"), HC(db, "hzG8"), rec));
    await seed(`${A}/hazards/hzLM`, stored(hzRec("techA", "jLast")));
    const b = writeBatch(db);
    b.set(HU(db, "hzLM", "uG8"), upd("techA", rmChange("techA", { removalAttachments: [{ id: "a1" }] }), { reason: "r" }));
    b.set(PV(db, "hzLM", "uG8"), { removerTssaCert: "000111222" });
    await assertSucceeds(b.commit());
  });
  test("COST GUARD red tag EDIT on a no_tag record before its reopen: appliance change (reopen + equipment read) + lock keys", async () => {
    await assertSucceeds(setDoc(HU(as("supA"), "hzNoTag", "uG9"), upd("supA", { equipmentId: "e2", hazardLevel: "not_immediate",
      tagOutcome: "none_needed", noTagNote: "n", description: "d", leftSite: { at: iso(0), reason: "other", note: "n", by: "S", byId: "supA" } }, { reason: "r" })));
  });
  test("COST GUARD red tag EDIT: reopen a no_tag record with a new appliance (equipment read) + leftSite", async () => {
    await assertSucceeds(setDoc(HU(as("supA"), "hzNoTag", "reopen"), upd("supA", { status: "open", tagOutcome: "attached", equipmentId: "e2",
      hazardLevel: "immediate", writtenNoticeDueAt: iso(0), ratingMark: { equipmentId: "e2", n: 0 },
      leftSite: { at: iso(0), reason: "other", note: "n", by: "S", byId: "supA" } }, { reason: "r" })));
  });
  test("COST GUARD a technician reads a red tag of his appliance through the equipment pass", async () => {
    await seed(`${A}/safetyEqPass/techA/equipment/e1`, { jobId: "jE" });
    await assertSucceeds(getDoc(HZ(as("techA"), "hzB")));
  });
  test("COST GUARD hazard report create by a dispatcher in scope + contact/main", async () => {
    const db = as("dispA");
    await assertSucceeds(withContact(db, RP(db, "rG1"), RC(db, "rG1"), repRec("dispA", "jB", { followUpOf: "r1", savedOnPhoneAt: iso(-H),
      reporterNoTssa: true, fromRedTagDraft: true, notifiedIds: Array.from({ length: 50 }, (_, i) => "u" + i), notifiedRoles: ["managers", "owner"] })));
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
  test("allowed: techA (lastTechId) saves a red tag with its address doc, a hazard report, and updates on HIS OWN records", async () => {
    const db = as("techA");
    await assertSucceeds(withContact(db, HZ(db, "hzL1"), HC(db, "hzL1"), hzRec("techA", "jLast")));
    await assertSucceeds(setDoc(RP(db, "rL1"), repRec("techA", "jLast")));
    await seed(`${A}/hazards/hzLMine`, stored(hzRec("techA", "jLast")));
    await assertSucceeds(setDoc(HU(db, "hzLMine", "uL1"), upd("techA", { gasShutOffAt: iso(-H) })));
    await assertSucceeds(setDoc(HU(db, "hzLMine", "uL1b"), upd("techA", rmChange("techA"))));
    await seed(`${A}/hzreports/rLMine`, stored(repRec("techA", "jLast")));
    await assertSucceeds(setDoc(RU(db, "rLMine", "vL1"), upd("techA", { status: "closed", closedReason: "Not a hazard", closedBy: "Tariq", closedById: "techA", closedAt: iso(0) })));
  });
  test("refused (P3): the last technician on someone else's tag / report on that job: step, removal, restore, close, link", async () => {
    const db = as("techA");
    await deny(setDoc(HU(db, "hzLast", "uL5"), upd("techA", { gasShutOffAt: iso(-H) })));
    await deny(setDoc(HU(db, "hzLast", "uL6"), upd("techA", rmChange("techA"))));
    await deny(setDoc(HU(db, "hzLast", "uL7"), upd("techA", { restored: { meter: rstRec("techA") } })));
    await seed(`${A}/hzreports/rLOther`, stored(repRec("tech2A", "jLast")));
    await deny(setDoc(RU(db, "rLOther", "vL2"), upd("techA", { status: "closed", closedById: "techA" })));
    await deny(setDoc(RU(db, "rLOther", "vL3"), upd("techA", { status: "tagged", hazardId: "hzLast", taggedById: "techA" })));
    await deny(getDoc(HZ(db, "hzLast")));   // he cannot read it either
  });
  test("refused (P3b): a turned-off or removed member as lastTechId", async () => {
    await deny(setDoc(HZ(as("offTechA"), "hzL5"), hzRec("offTechA", "jLastOff")));
    await deny(setDoc(RP(as("offTechA"), "rL5"), repRec("offTechA", "jLastOff")));
    await deny(setDoc(HZ(as("goneTech"), "hzL6"), hzRec("goneTech", "jLastGone")));
    await seed(`${A}/hazards/hzLOff`, stored(hzRec("offTechA", "jLastOff")));
    await deny(setDoc(HU(as("offTechA"), "hzLOff", "uL8"), upd("offTechA", { gasShutOffAt: iso(-H) })));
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
  const removal = rmChange("techA");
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
    const rec = rstRec("techA");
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

// ---- S7 fix round 2 (review): P1-P7 ----
describe("P1 the equipment pass: only the job's technician / Solo, and only a real appliance of the job's customer", () => {
  test("allowed: the Solo on his own job (jSolo, e1) writes a pass and reads the e1 red tag of another job", async () => {
    const db = as("soloA");
    await assertSucceeds(setDoc(PASS(db, "soloA", "e1"), { jobId: "jSolo" }));
    await assertSucceeds(getDoc(HZ(db, "hzB")));
  });
  test("refused: the job's named supervisor (pass write, and a pass seeded for him gives no read)", async () => {
    await deny(setDoc(PASS(as("supTechA"), "supTechA", "e1"), { jobId: "jESup" }));
    await seed(`${A}/safetyEqPass/supTechA/equipment/e1`, { jobId: "jESup" });
    await deny(getDoc(HZ(as("supTechA"), "hz1")));
  });
  test("refused: the ACCOUNTANT as named supervisor of the pass job (write, and a seeded pass gives no read)", async () => {
    await deny(setDoc(PASS(as("acctA"), "acctA", "e1"), { jobId: "jEAcct" }));
    await seed(`${A}/safetyEqPass/acctA/equipment/e1`, { jobId: "jEAcct" });
    await deny(getDoc(HZ(as("acctA"), "hzB")));
  });
  test("refused: a dispatcher; a job pointed at another customer's appliance; an appliance with no equipment record", async () => {
    await deny(setDoc(PASS(as("dispA"), "dispA", "e1"), { jobId: "jE" }));
    await deny(setDoc(PASS(as("techA"), "techA", "e9"), { jobId: "jEX" }));
    await deny(setDoc(PASS(as("techA"), "techA", "eGhost"), { jobId: "jGhost" }));
    await seed(`${A}/hazards/hz9`, stored(hzRec("ownerA", "jB", { equipmentId: "e9", customerId: "c2" })));
    await seed(`${A}/safetyEqPass/techA/equipment/e9`, { jobId: "jEX" });
    await deny(getDoc(HZ(as("techA"), "hz9")));
  });
});

describe("FIX S7 review: the person's own equipment pass get / delete need an active member", () => {
  test("allowed: an active technician reads and deletes his own pass", async () => {
    await seed(`${A}/safetyEqPass/techA/equipment/e1`, { jobId: "jE" });
    await assertSucceeds(getDoc(PASS(as("techA"), "techA", "e1")));
    await assertSucceeds(deleteDoc(PASS(as("techA"), "techA", "e1")));
  });
  test("refused: a turned-off member, a removed member (no member doc), a stored activeRole he does not hold", async () => {
    await seed(`${A}/safetyEqPass/offTechA/equipment/e1`, { jobId: "jE" });
    await seed(`${A}/safetyEqPass/goneTech/equipment/e1`, { jobId: "jE" });
    await seed(`${A}/members/badRoleA`, { name: "Bad", role: "technician", activeRole: "owner", active: true });
    await seed(`${A}/safetyEqPass/badRoleA/equipment/e1`, { jobId: "jE" });
    for (const uid of ["offTechA", "goneTech", "badRoleA"]) {
      await deny(getDoc(PASS(as(uid), uid, "e1")));
      await deny(deleteDoc(PASS(as(uid), uid, "e1")));
    }
  });
  test("refused: someone else's pass, also for the owner", async () => {
    await seed(`${A}/safetyEqPass/techA/equipment/e1`, { jobId: "jE" });
    await deny(getDoc(PASS(as("ownerA"), "techA", "e1")));
    await deny(deleteDoc(PASS(as("tech2A"), "techA", "e1")));
  });
});

describe("P6 / P7 the appliance of a red tag", () => {
  test("allowed at create: none, the job's own appliance, or an appliance of the job's customer (06-redtag-page.js:164-166)", async () => {
    await assertSucceeds(setDoc(HZ(as("techA"), "hzQ1"), hzRec("techA", "jA", { equipmentId: null })));
    await assertSucceeds(setDoc(HZ(as("techA"), "hzQ2"), hzRec("techA", "jE", { equipmentId: "e1" })));
    await assertSucceeds(setDoc(HZ(as("techA"), "hzQ3"), hzRec("techA", "jA", { equipmentId: "e2" })));
  });
  test("refused at create: another customer's appliance; an id with no equipment record; not text", async () => {
    await deny(setDoc(HZ(as("techA"), "hzQ4"), hzRec("techA", "jA", { equipmentId: "e9" })));
    await deny(setDoc(HZ(as("techA"), "hzQ5"), hzRec("techA", "jA", { equipmentId: "eGhost" })));
    await deny(setDoc(HZ(as("techA"), "hzQ6"), hzRec("techA", "jA", { equipmentId: 5 })));
    await deny(setDoc(HZ(as("techA"), "hzQ7"), hzRec("techA", "jA", { equipmentId: { id: "e1" } })));
  });
  test("refused: an edit that changes the appliance of a recorded red tag (lockCore), even by the owner", async () => {
    await deny(setDoc(HU(as("ownerA"), "hz1", "uQ1"), upd("ownerA", { equipmentId: "e2" })));
    await deny(setDoc(HU(as("techA"), "hz1", "uQ2"), upd("techA", { equipmentId: null })));
    await deny(setDoc(HU(as("techA"), "hz1", "uQ3"), upd("techA", { equipmentId: "e1", description: "same appliance" })));
  });
  test("Q2: the reopen may set the appliance (none or the customer's appliance; not another customer's / no record)", async () => {
    const ro = (eq) => upd("techA", { status: "open", tagOutcome: "attached", equipmentId: eq });
    await deny(setDoc(HU(as("techA"), "hzNoTag", "reopen"), ro("e9")));
    await deny(setDoc(HU(as("techA"), "hzNoTag", "reopen"), ro("eGhost")));
    await assertSucceeds(setDoc(HU(as("techA"), "hzNoTag", "reopen"), ro("e2")));
  });
  test("Q2: allowed reopen with no appliance", async () => {
    await assertSucceeds(setDoc(HU(as("techA"), "hzNoTag", "reopen"), upd("techA", { status: "open", tagOutcome: "attached", equipmentId: null })));
  });
});

describe("P3 / P5 change.status", () => {
  test("refused: any status other than the full removal, in a step update", async () => {
    for (const st of ["open", "no_tag", "closed", "tagged", "", null]) await deny(setDoc(HU(as("techA"), "hz1", "uS1"), upd("techA", { status: st })));
  });
  test("refused: status resolved without a required removal key, or removal keys without status resolved", async () => {
    for (const k of ["removedByType", "removerName", "removerUserId", "correctiveAction", "clearedAt", "distributorClearNoticeAt",
      "clearRecordedBy", "clearRecordedById", "resolution", "safeReason", "resolvedBy", "resolvedAt"]) {
      const c = rmChange("techA"); delete c[k];
      await deny(setDoc(HU(as("techA"), "hz1", "uS2"), upd("techA", c)));
    }
    const c = rmChange("techA"); delete c.status;
    await deny(setDoc(HU(as("techA"), "hz1", "uS3"), upd("techA", c)));
    await deny(setDoc(HU(as("techA"), "hz1", "uS4"), upd("techA", { safeReason: "x", resolvedAt: iso(0) })));
  });
  test("allowed: the edit page's reopen (no_tag -> open with a tag outcome, 06-redtag-page.js:777-779) by the recorder", async () => {
    await assertSucceeds(setDoc(HU(as("techA"), "hzNoTag", "reopen"), upd("techA", { status: "open", tagOutcome: "attached", writtenNoticeDueAt: iso(0) })));
  });
  test("refused: reopen on a record stored as open; status open without tagOutcome; open with removal keys", async () => {
    await deny(setDoc(HU(as("techA"), "hz1", "reopen"), upd("techA", { status: "open", tagOutcome: "attached" })));
    await deny(setDoc(HU(as("techA"), "hzNoTag", "reopen"), upd("techA", { status: "open", description: "x" })));
    await deny(setDoc(HU(as("techA"), "hzNoTag", "reopen"), upd("techA", { status: "open", tagOutcome: "attached", resolvedAt: iso(0) })));
  });
});

describe("P4 types of the removal, restore, leftSite and notifiedIds values", () => {
  test("allowed: a removal recorded for a TSSA inspector (removerUserId null)", async () => {
    await assertSucceeds(setDoc(HU(as("techA"), "hz1", "uP1"), upd("techA",
      rmChange("techA", { removedByType: "tssa_inspector", removerUserId: null, removerName: "I. Spector", resolvedBy: "TSSA inspector I. Spector" }))));
  });
  test("refused: wrong removal value types / sizes / ids", async () => {
    const bad = [{ removerName: 5 }, { removerName: "" }, { correctiveAction: "x".repeat(2001) }, { safeReason: "" }, { resolution: ["x"] },
      { removedByType: "boss" }, { removerUserId: "tech2A" }, { clearRecordedById: "tech2A" }, { clearedAt: 5 },
      { resolvedAt: 5 }, { distributorClearNoticeAt: null }, { removalAttachments: "a" }, { resolvedBy: "" },
      { removedByType: "tssa_inspector" }];   // inspector but removerUserId = the writer
    for (const x of bad) await deny(setDoc(HU(as("techA"), "hz1", "uP2"), upd("techA", rmChange("techA", x))));
  });
  test("refused: wrong restore value types / sizes (who, ref, checked, attachments) or a missing field; an empty restored", async () => {
    const bad = [{ who: 5 }, { who: "x".repeat(101) }, { ref: 7 }, { checked: ["x"] }, { checked: "x".repeat(2001) }, { attachments: "a" }];
    for (const x of bad) await deny(setDoc(HU(as("techA"), "hz1", "uP3"), upd("techA", { restored: { meter: rstRec("techA", x) } })));
    const r = rstRec("techA"); delete r.checked;
    await deny(setDoc(HU(as("techA"), "hz1", "uP4"), upd("techA", { restored: { meter: r } })));
    await deny(setDoc(HU(as("techA"), "hz1", "uP5"), upd("techA", { restored: {} })));
  });
  // leftSite: keys only (its values are not type-checked: red tag create cost).
  test("leftSite: allowed with the app's keys (create and edit); refused with another key or when not a map", async () => {
    const ls = { at: iso(0), reason: "fire", note: "", by: "Tariq", byId: "techA" };
    await assertSucceeds(setDoc(HZ(as("techA"), "hzP1"), hzRec("techA", "jA", { leftSite: ls })));
    await assertSucceeds(setDoc(HU(as("techA"), "hz1", "uP6"), upd("techA", { leftSite: ls })));
    await deny(setDoc(HZ(as("techA"), "hzP2"), hzRec("techA", "jA", { leftSite: Object.assign({ address: "1 Home St" }, ls) })));
    await deny(setDoc(HU(as("techA"), "hz1", "uP7"), upd("techA", { leftSite: Object.assign({ homeAddress: "1 Home St" }, ls) })));
    await deny(setDoc(HU(as("techA"), "hz1", "uP8"), upd("techA", { leftSite: "left" })));
  });
  // LIMIT (documented, not enforced): rules cannot check that EACH list item is a string (no loops; join() turns
  // numbers into text). Only "is a list" and its length are checked.
  test("notifiedIds / notifiedRoles: refused when not a list or too long", async () => {
    await deny(setDoc(RP(as("techA"), "rP1"), repRec("techA", "jA", { notifiedIds: "supA" })));
    await deny(setDoc(RP(as("techA"), "rP2"), repRec("techA", "jA", { notifiedRoles: Array(11).fill("managers") })));
    await assertSucceeds(setDoc(RP(as("techA"), "rP3"), repRec("techA", "jA", { notifiedIds: [] })));
  });
});

describe("P2 a technician back on a NEW job on the same appliance, on the OLD red tag (checked pass)", () => {
  test("allowed: steps, removal (+ private TSSA doc) and restore on hzB (tech2A's job jB, e1) from his job jE (e1)", async () => {
    await seed(`${A}/safetyEqPass/techA/equipment/e1`, { jobId: "jE" });
    const db = as("techA");
    await assertSucceeds(setDoc(HU(db, "hzB", "uW1"), upd("techA", { gasShutOffAt: iso(-H), gasShutOffBy: "Tariq", gasShutOffRecordedAt: iso(0) })));
    await assertSucceeds(setDoc(HU(db, "hzB", "uW2"), upd("techA", { restored: { meter: rstRec("techA") } })));
    const b = writeBatch(db);
    b.set(HU(db, "hzB", "uW3"), upd("techA", rmChange("techA"))); b.set(PV(db, "hzB", "uW3"), { removerTssaCert: "000111222" });
    await assertSucceeds(b.commit());
  });
  test("refused: without a pass; an EDIT through the pass; a pass whose job lost him; a hazard REPORT update through the pass", async () => {
    await deny(setDoc(HU(as("techA"), "hzB", "uW4"), upd("techA", { gasShutOffAt: iso(-H) })));
    await seed(`${A}/safetyEqPass/techA/equipment/e1`, { jobId: "jE" });
    await deny(setDoc(HU(as("techA"), "hzB", "uW5"), upd("techA", { description: "changed" })));
    await seed(`${A}/hzreports/rB`, stored(repRec("tech2A", "jB")));
    await deny(setDoc(RU(as("techA"), "rB", "vW1"), upd("techA", { status: "closed", closedById: "techA" })));
    await seed(`${A}/jobs/jE`, job({ refNumber: "JOB-1006", equipmentId: "e1", technicianId: "tech2A" }));
    await deny(setDoc(HU(as("techA"), "hzB", "uW6"), upd("techA", { gasShutOffAt: iso(-H) })));
  });
  test("refused: the named supervisor or the accountant through a seeded pass", async () => {
    await seed(`${A}/safetyEqPass/supTechA/equipment/e1`, { jobId: "jESup" });
    await deny(setDoc(HU(as("supTechA"), "hz1", "uW7"), upd("supTechA", { gasShutOffAt: iso(-H) })));
    await seed(`${A}/safetyEqPass/acctA/equipment/e1`, { jobId: "jEAcct" });
    await deny(setDoc(HU(as("acctA"), "hz1", "uW8"), upd("acctA", { gasShutOffAt: iso(-H) })));
  });
});

describe("review extras: list by byId; the told flag by a non-reporter", () => {
  test("allowed: a technician lists his own records (where byId == me); refused: someone else's", async () => {
    await assertSucceeds(getDocs(query(collection(as("techA"), `${A}/hazards`), where("byId", "==", "techA"))));
    await assertSucceeds(getDocs(query(collection(as("techA"), `${A}/hzreports`), where("byId", "==", "techA"))));
    await deny(getDocs(query(collection(as("techA"), `${A}/hazards`), where("byId", "==", "tech2A"))));
  });
  test("refused: the 'told' flag on a hazard report by someone who is not the reporter and not in scope", async () => {
    await deny(setDoc(RU(as("tech2A"), "r1", "vT1"), upd("tech2A", { handledChainToldAt: iso(0) })));
    await deny(setDoc(RU(as("dispOther"), "r1", "vT2"), upd("dispOther", { immKeptToldAt: iso(0) })));
    await assertSucceeds(setDoc(RU(as("techA"), "r1", "vT3"), upd("techA", { immKeptToldAt: iso(0) })));
  });
});

// ---- S7 fix round 3 (re-review): Q1-Q3, P6, P8 ----
const REOPEN = (uid, extra) => upd(uid, Object.assign({ status: "open", tagOutcome: "attached", writtenNoticeDueAt: iso(0) }, extra || {}));
describe("Q1 the reopen happens once only (fixed id updates/reopen); status open nowhere else", () => {
  test("refused: a second reopen; 'open' under another id; 'open' after no_tag -> reopen -> removal (removal not undone)", async () => {
    const db = as("techA");
    await assertSucceeds(setDoc(HU(db, "hzNoTag", "reopen"), REOPEN("techA")));
    await deny(setDoc(HU(as("ownerA"), "hzNoTag", "reopen"), REOPEN("ownerA")));
    await assertSucceeds(setDoc(HU(db, "hzNoTag", "uR1"), upd("techA", rmChange("techA"))));
    await deny(setDoc(HU(db, "hzNoTag", "uR2"), REOPEN("techA")));
    await deny(setDoc(HU(as("ownerA"), "hzNoTag", "uR3"), upd("ownerA", { status: "open", tagOutcome: "attached" })));
  });
  test("refused: the reopen id used for anything else (a step, an edit)", async () => {
    await deny(setDoc(HU(as("techA"), "hzNoTag", "reopen"), upd("techA", { gasShutOffAt: iso(-H) })));
    await deny(setDoc(HU(as("techA"), "hzNoTag", "reopen"), upd("techA", { description: "x" })));
  });
  test("Q3b refused: a reopen with tagOutcome 'none_needed', without tagOutcome, or by someone outside rtCanEdit", async () => {
    await deny(setDoc(HU(as("techA"), "hzNoTag", "reopen"), REOPEN("techA", { tagOutcome: "none_needed" })));
    await deny(setDoc(HU(as("techA"), "hzNoTag", "reopen"), upd("techA", { status: "open", writtenNoticeDueAt: iso(0) })));
    await deny(setDoc(HU(as("tech2A"), "hzNoTag", "reopen"), REOPEN("tech2A")));
  });
});
describe("Q3 the lock once the tag is open (R38, lockCore)", () => {
  test("stored open: hazardLevel only to 'immediate'; tagOutcome never 'none_needed'", async () => {
    await deny(setDoc(HU(as("techA"), "hz1", "uL1"), upd("techA", { hazardLevel: "not_immediate" })));
    await deny(setDoc(HU(as("ownerA"), "hz1", "uL2"), upd("ownerA", { tagOutcome: "none_needed" })));
    await assertSucceeds(setDoc(HU(as("techA"), "hz1", "uL3"), upd("techA", { hazardLevel: "immediate", tagOutcome: "attached" })));
  });
  test("stored no_tag, never reopened: free; after the reopen: locked like an open tag", async () => {
    await assertSucceeds(setDoc(HU(as("techA"), "hzNoTag", "uL4"), upd("techA", { hazardLevel: "not_immediate", tagOutcome: "none_needed" })));
    await assertSucceeds(setDoc(HU(as("techA"), "hzNoTag", "reopen"), REOPEN("techA")));
    await deny(setDoc(HU(as("techA"), "hzNoTag", "uL5"), upd("techA", { hazardLevel: "not_immediate" })));
    await deny(setDoc(HU(as("techA"), "hzNoTag", "uL6"), upd("techA", { tagOutcome: "none_needed" })));
  });
});
describe("P6 / P8 removal limits", () => {
  test("P6 refused: a removal on a no_tag record that was never reopened; allowed after the reopen", async () => {
    await deny(setDoc(HU(as("techA"), "hzNoTag", "uM1"), upd("techA", rmChange("techA"))));
    await deny(setDoc(HU(as("ownerA"), "hzNoTag", "uM2"), upd("ownerA", rmChange("ownerA"))));
    await assertSucceeds(setDoc(HU(as("techA"), "hzNoTag", "reopen"), REOPEN("techA")));
    await assertSucceeds(setDoc(HU(as("techA"), "hzNoTag", "uM3"), upd("techA", rmChange("techA"))));
  });
  test("P8 refused: the private TSSA doc on a removal recorded for a TSSA inspector", async () => {
    const db = as("techA"); const b = writeBatch(db);
    b.set(HU(db, "hz1", "uM4"), upd("techA", rmChange("techA", { removedByType: "tssa_inspector", removerUserId: null, resolvedBy: "TSSA inspector X" })));
    b.set(PV(db, "hz1", "uM4"), { removerTssaCert: "000111222" });
    await deny(b.commit());
  });
});

describe("Q4 / Q5 a no_tag record before its reopen (lockCore off, 06-redtag-page.js:159, :768, :776-778)", () => {
  test("Q5 allowed: a normal edit changes the appliance to the customer's appliance or none", async () => {
    await assertSucceeds(setDoc(HU(as("techA"), "hzNoTag", "uV1"), upd("techA", { equipmentId: "e2" })));
    await assertSucceeds(setDoc(HU(as("techA"), "hzNoTag", "uV2"), upd("techA", { equipmentId: null, description: "x" })));
  });
  test("Q5 refused: another customer's appliance / no record; any appliance change once reopened or on an open tag", async () => {
    await deny(setDoc(HU(as("techA"), "hzNoTag", "uV3"), upd("techA", { equipmentId: "e9" })));
    await deny(setDoc(HU(as("techA"), "hzNoTag", "uV4"), upd("techA", { equipmentId: "eGhost" })));
    await deny(setDoc(HU(as("ownerA"), "hz1", "uV5"), upd("ownerA", { equipmentId: "e2" })));
    await assertSucceeds(setDoc(HU(as("techA"), "hzNoTag", "reopen"), REOPEN("techA")));
    await deny(setDoc(HU(as("techA"), "hzNoTag", "uV6"), upd("techA", { equipmentId: "e2" })));
  });
  test("Q4 refused: a real tag outcome by a normal edit before the reopen; allowed: none_needed, or after the reopen", async () => {
    await deny(setDoc(HU(as("techA"), "hzNoTag", "uV7"), upd("techA", { tagOutcome: "attached" })));
    await deny(setDoc(HU(as("ownerA"), "hzNoTag", "uV8"), upd("ownerA", { tagOutcome: "attached", hazardLevel: "immediate" })));
    await assertSucceeds(setDoc(HU(as("techA"), "hzNoTag", "uV9"), upd("techA", { tagOutcome: "none_needed", noTagNote: "x" })));
    await assertSucceeds(setDoc(HU(as("techA"), "hzNoTag", "reopen"), REOPEN("techA")));
    await assertSucceeds(setDoc(HU(as("techA"), "hzNoTag", "uV10"), upd("techA", { tagOutcome: "attached" })));
  });
  test("refused: the reopen and a removal in ONE batch (the removal needs a stored reopen)", async () => {
    const db = as("techA"); const b = writeBatch(db);
    b.set(HU(db, "hzNoTag", "reopen"), REOPEN("techA"));
    b.set(HU(db, "hzNoTag", "uV11"), upd("techA", rmChange("techA")));
    await deny(b.commit());
  });
});

describe("R4 a reopen and a normal edit in ONE batch: the edit is locked like a reopened tag", () => {
  test("refused: reopen + edit with none_needed / lowered hazardLevel / appliance change in one batch", async () => {
    for (const c of [{ tagOutcome: "none_needed" }, { hazardLevel: "not_immediate" }, { equipmentId: "e2" }]) {
      const db = as("techA"); const b = writeBatch(db);
      b.set(HU(db, "hzNoTag", "reopen"), REOPEN("techA"));
      b.set(HU(db, "hzNoTag", "uR4"), upd("techA", c));
      await deny(b.commit());
    }
  });
  test("allowed (control): reopen + an edit that keeps the lock, in one batch", async () => {
    const db = as("techA"); const b = writeBatch(db);
    b.set(HU(db, "hzNoTag", "reopen"), REOPEN("techA"));
    b.set(HU(db, "hzNoTag", "uR5"), upd("techA", { hazardLevel: "immediate", description: "x" }));
    await assertSucceeds(b.commit());
  });
});
