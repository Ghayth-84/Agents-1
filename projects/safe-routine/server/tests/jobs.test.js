// Step S3 tests: jobs (companies/{cid}/jobs/{jobId}), the contact split (jobs/{jobId}/contact/main) and the job-number
// counter (counters/jobNumber). SR6, SR7, SR18, SR20, SR21, SR23, SR26, plus the role write rules derived from the app.
// Every rule has at least one "allowed" and one "refused" case.
// Run with: npm test (local emulator, no Firebase account). Own emulator project id, so other files cannot wipe this data.
"use strict";
const { test, describe, before, after, beforeEach } = require("node:test");
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const {
  initializeTestEnvironment,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where, writeBatch, runTransaction,
  serverTimestamp, Timestamp,
} = require("firebase/firestore");

const PROJECT = "demo-saferoutine-jobs";
// firebase emulators:exec sets FIRESTORE_EMULATOR_HOST to the port in firebase.json.
const EMU = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
let env;

const H = 3600000;
const iso = (ms) => new Date(Date.now() + ms).toISOString();
const A = "companies/A";

// Base job: techA's, team t1, visit in 10 h (inside the 24 h window).
const job = (extra) => Object.assign({
  refNumber: "JOB-1001", status: "assigned", customerId: "c1", siteShort: "Elm St, London", scheduledAt: iso(10 * H),
  tz: "America/Toronto", createdAt: iso(-24 * H), createdBy: "Olga", createdById: "ownerA", technicianId: "techA",
  teamId: "t1", priority: "normal", requiredTrade: "hvac", jobType: "repair", leakTest: { status: "not_set" },
}, extra || {});
// Owner decision (ROADMAP "Server rules, step S3 jobs"): names + address in contact/main, phone + access notes in contact/phone.
const CONTACT = { siteAddress: "12 Elm St, Unit 3, London, ON N6A 1A1", residentName: "Jane Doe" };
const PHONE = { residentPhone: "519-555-0100", accessNotes: "Gate 1234" };
const ocx = (extra) => Object.assign({
  office: true, op: "op1", reason: "Canceled by the office", details: "Customer called", by: "Olga", byId: "ownerA",
  at: iso(-40 * 60000), status: "assigned", techId: "techA", state: "awaiting_tech", ack: null, leave: {},
}, extra || {});

const SEED = {
  "companies/A": { name: "Company A", ownerUid: "ownerA" },
  "companies/B": { name: "Company B", ownerUid: "ownerB" },
  "companies/A/config/main": { companyName: "Company A", companyRules: { unassigned: "team" } },
  "companies/A/members/ownerA": { name: "Olga", role: "owner", active: true },
  "companies/A/members/dispA": { name: "Dina", role: "dispatcher", active: true },
  "companies/A/members/supA": { name: "Sami", role: "supervisor", active: true },
  "companies/A/members/dispOther": { name: "Dora", role: "dispatcher", active: true },
  "companies/A/members/techA": { name: "Tariq", role: "technician", active: true },
  "companies/A/members/tech2A": { name: "Tom", role: "technician", active: true },
  "companies/A/members/supTechA": { name: "Gus", role: "technician", active: true },
  "companies/A/members/acctA": { name: "Ann", role: "accountant", active: true },
  "companies/A/members/soloA": { name: "Sol", role: "solo", active: true },
  "companies/A/members/offTechA": { name: "Off", role: "technician", active: false },
  // Owner working in his extra role "technician" (SR15): no owner powers now.
  "companies/A/members/ownerTechA": { name: "Otto", role: "owner", roles: ["technician"], activeRole: "technician", active: true },
  "companies/A/teams/t1": { name: "North", managerIds: ["dispA", "supA"], memberIds: ["techA", "tech2A", "supTechA"], active: true },
  "companies/A/teams/t2": { name: "South", managerIds: ["dispOther"], memberIds: ["techB"], active: true },
  "companies/A/counters/jobNumber": { next: 1005 },
  "companies/A/jobs/jA": job(),
  "companies/A/jobs/jA/contact/main": CONTACT,
  "companies/A/jobs/jB": job({ refNumber: "JOB-1002", technicianId: "tech2A", status: "working" }),
  "companies/A/jobs/jB/contact/main": CONTACT,
  "companies/A/jobs/jOther": job({ refNumber: "JOB-1003", technicianId: "techB", teamId: "t2" }),
  "companies/A/jobs/jUn": job({ refNumber: "JOB-1004", technicianId: null }),
  "companies/A/jobs/jUnNoTeam": job({ refNumber: "JOB-1006", technicianId: null, teamId: null }),
  // Named supervisor supTechA (role technician); visit in 60 h (window closed).
  "companies/A/jobs/jSup": job({ refNumber: "JOB-1007", technicianId: "tech2A", supervisorId: "supTechA", scheduledAt: iso(60 * H) }),
  "companies/A/jobs/jSup/contact/main": CONTACT,
  "companies/A/jobs/jSupRev": job({ refNumber: "JOB-1008", technicianId: "tech2A", supervisorId: "supTechA", status: "completion_review" }),
  "companies/A/jobs/jClosed": job({ refNumber: "JOB-1009", status: "completed", closedAt: iso(-H) }),
  "companies/A/jobs/jClosed/contact/main": CONTACT,
  // Office cancel waiting 40 min (server time 31 min ago): the wait is over.
  "companies/A/jobs/jOcx": job({ refNumber: "JOB-1010", canceled: ocx({ serverAt: Timestamp.fromMillis(Date.now() - 31 * 60000) }) }),
  "companies/A/jobs/jOcx/contact/main": CONTACT,
  // Office cancel waiting 5 min (server time).
  "companies/A/jobs/jOcxNew": job({ refNumber: "JOB-1011", canceled: ocx({ op: "op2", at: iso(-5 * 60000), serverAt: Timestamp.fromMillis(Date.now() - 5 * 60000) }) }),
  // Same, but the phone time says 2 h ago (a wrong phone clock must not end the wait).
  "companies/A/jobs/jOcxClock": job({ refNumber: "JOB-1012", canceled: ocx({ op: "op3", at: iso(-2 * H), serverAt: Timestamp.fromMillis(Date.now() - 5 * 60000) }) }),
  // Unassigned now, last technician offTechA (account off), waiting 5 min.
  "companies/A/jobs/jOcxOff": job({ refNumber: "JOB-1013", technicianId: null, lastTechId: "offTechA", canceled: ocx({ op: "op4", techId: "offTechA", serverAt: Timestamp.fromMillis(Date.now() - 5 * 60000) }) }),
  // Unassigned now, last technician techA: he must still read and answer it (R39g).
  "companies/A/jobs/jOcxLast": job({ refNumber: "JOB-1014", technicianId: null, lastTechId: "techA", canceled: ocx({ op: "op5", serverAt: Timestamp.fromMillis(Date.now() - 5 * 60000) }) }),
  // Older R39d record: closed at once, no state, ack missing.
  "companies/A/jobs/jOldOcx": job({ refNumber: "JOB-1015", status: "completed", closedAt: iso(-H), canceled: { office: true, op: "op6", by: "Olga", byId: "ownerA", at: iso(-H), techId: "techA", ack: null } }),
  // In review with closing reminders.
  "companies/A/jobs/jRev": job({ refNumber: "JOB-1016", status: "completion_review",
    closeRem: { r1: { skipped: true, reason: "no ladder", by: "Tariq", byId: "techA" }, r2: { done: true } },
    closeRemSnap: [{ id: "r1", text: "Clean up", mode: "optional" }] }),
  "companies/A/jobs/jWork": job({ refNumber: "JOB-1017", status: "working", closeRem: { r1: { done: true } } }),
  "companies/A/jobs/jPaused": job({ refNumber: "JOB-1018", status: "working", paused: { at: iso(-H), by: "Tariq", byId: "techA", reason: "parts", schedAt: null } }),
  "companies/A/jobs/jSolo": job({ refNumber: "JOB-1019", technicianId: "soloA", teamId: null, status: "working", scheduledAt: iso(-30 * 24 * H) }),
  "companies/A/jobs/jSolo/contact/main": CONTACT,
  "companies/B/members/ownerB": { name: "Bob", role: "owner", active: true },
  // --- review S3 fix round ---
  "companies/A/members/techB": { name: "Ben", role: "technician", active: true },
  // Canceled on site 1 h ago by techA, now in review.
  "companies/A/jobs/jCx": job({ refNumber: "JOB-1020", status: "completion_review", submittedById: "techA",
    canceled: { at: iso(-H), by: "Tariq", byId: "techA", reason: "Customer not home", status: "working" } }),
  // An open office cancel request on techA's job.
  "companies/A/jobs/jCr": job({ refNumber: "JOB-1021", status: "working",
    cancelReq: { op: "q1", by: "Dina", byId: "dispA", at: iso(-H), reason: "Customer called", techId: "techA", status: "open" } }),
  // The owner is the assigned technician (office cancel closes at once for him).
  "companies/A/jobs/jMine": job({ refNumber: "JOB-1022", technicianId: "ownerA", teamId: null }),
  // Unassigned, but techA had it last (office cancel must wait for him).
  "companies/A/jobs/jUnLast": job({ refNumber: "JOB-1023", technicianId: null, lastTechId: "techA" }),
  "companies/A/jobs/jSoloA": job({ refNumber: "JOB-1024", technicianId: "soloA", teamId: null, status: "assigned" }),
  // Paused job of tech2A, named supervisor supTechA.
  "companies/A/jobs/jSupP": job({ refNumber: "JOB-1025", technicianId: "tech2A", supervisorId: "supTechA", status: "working",
    paused: { at: iso(-H), by: "Tom", byId: "tech2A", reason: "parts", schedAt: null } }),
  "companies/B/jobs/j9": job({ technicianId: "techA" }),
};
// Every seeded contact/main gets its contact/phone twin.
for (const k of Object.keys(SEED)) if (k.endsWith("/contact/main")) SEED[k.replace(/main$/, "phone")] = PHONE;
// jPaused: paused.schedAt must equal the visit time for the pause window.
SEED["companies/A/jobs/jPaused"].paused.schedAt = SEED["companies/A/jobs/jPaused"].scheduledAt;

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
after(async () => { if (env) await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [p, data] of Object.entries(SEED)) await setDoc(doc(db, p), data);
  });
});

const as = (uid) => env.authenticatedContext(uid, { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore();
// Every "refused" test must be refused by a RULE: a refusal caused by Firestore's 1000-expression limit fails the test
// (review S3 round 2), so a rule that is too costly can never look like a working "deny".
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
const J = (db, id) => doc(db, `${A}/jobs/${id}`);
const C = (db, id) => doc(db, `${A}/jobs/${id}/contact/main`);
const P = (db, id) => doc(db, `${A}/jobs/${id}/contact/phone`);
const LOG = (db, id, lid) => doc(db, `${A}/jobs/${id}/statusLog/${lid}`);
// "Work still on <name>'s phone": one doc per person and device (review round 5), id "<uid>__<dev>".
const U = (db, id, eid) => doc(db, `${A}/jobs/${id}/unsent/${eid}`);
const UREC = (uid, dev, extra) => Object.assign({ byId: uid, by: "N", dev, at: serverTimestamp(), what: ["readings"] }, extra || {});

// A status change and its statusLog entry in ONE batch (owner decision: every status step is stored with server time).
// opts: logId, log (fields that replace the log entry's), noLog (job write only), noLink (log written, job does not name it).
let LOGN = 0;
function stepAs(uid, id, from, patch, opts) {
  const o = opts || {};
  const db = as(uid);
  const lid = o.logId || "L" + (++LOGN);
  const b = writeBatch(db);
  b.update(J(db, id), Object.assign({}, patch, (o.noLog || o.noLink) ? {} : { statusLogId: lid }));
  if (!o.noLog) b.set(LOG(db, id, lid), Object.assign({ at: serverTimestamp(), byId: uid, from, to: patch.status }, o.log || {}));
  return b.commit();
}

// A new job + the counter step in one batch (SR6). n = the counter's next number before the write.
function createBatch(db, id, n, data, opts) {
  const o = opts || {};
  const b = writeBatch(db);
  b.set(J(db, id), Object.assign(job({ refNumber: "JOB-" + n, createdById: o.by || "ownerA" }), data || {}));
  if (!o.noCounter) b.set(doc(db, `${A}/counters/jobNumber`), { next: o.next || n + 1, updatedAt: serverTimestamp(), lastJobId: o.lastJobId || id });
  if (o.contact) b.set(C(db, id), o.contact);
  return b.commit();
}

describe("SR26 who reads a job", () => {
  test("allowed: a technician reads his own job", async () => {
    await assertSucceeds(getDoc(J(as("techA"), "jA")));
  });
  test("refused: a technician reads another technician's job", async () => {
    await deny(getDoc(J(as("techA"), "jB")));
  });
  test("allowed: a technician lists his own jobs (where technicianId == me)", async () => {
    await assertSucceeds(getDocs(query(collection(as("techA"), `${A}/jobs`), where("technicianId", "==", "techA"))));
  });
  test("refused: a technician lists all jobs", async () => {
    await deny(getDocs(collection(as("techA"), `${A}/jobs`)));
  });
  test("allowed: the named supervisor (technician role) reads the job he supervises", async () => {
    await assertSucceeds(getDoc(J(as("supTechA"), "jSup")));
  });
  test("allowed: owner and accountant read every job (also another team's)", async () => {
    await assertSucceeds(getDoc(J(as("ownerA"), "jOther")));
    await assertSucceeds(getDoc(J(as("acctA"), "jOther")));
    await assertSucceeds(getDocs(collection(as("acctA"), `${A}/jobs`)));
  });
  test("allowed: a dispatcher / Team Leader reads jobs of his team, also unassigned ones of the team", async () => {
    await assertSucceeds(getDoc(J(as("dispA"), "jA")));
    await assertSucceeds(getDoc(J(as("supA"), "jB")));
    await assertSucceeds(getDoc(J(as("dispA"), "jUn")));
    await assertSucceeds(getDocs(query(collection(as("dispA"), `${A}/jobs`), where("teamId", "==", "t1"))));
  });
  test("refused: a dispatcher reads a job of a team he does not manage", async () => {
    await deny(getDoc(J(as("dispA"), "jOther")));
    await deny(getDoc(J(as("dispOther"), "jA")));
    await deny(getDocs(query(collection(as("dispA"), `${A}/jobs`), where("teamId", "==", "t2"))));
  });
  test("refused (gap, open question): an unassigned job with no team, company rule 'team'", async () => {
    await deny(getDoc(J(as("dispA"), "jUnNoTeam")));
  });
  test("allowed: company rule 'unassigned: office' lets every dispatcher read unassigned jobs", async () => {
    await seed(`${A}/config/main`, { companyName: "Company A", companyRules: { unassigned: "office" } });
    await assertSucceeds(getDoc(J(as("dispOther"), "jUnNoTeam")));
  });
  test("allowed: the LAST technician reads an unassigned job while the office cancel waits for him (R39g)", async () => {
    await assertSucceeds(getDoc(J(as("techA"), "jOcxLast")));
  });
  test("refused: another technician reads that job", async () => {
    await deny(getDoc(J(as("tech2A"), "jOcxLast")));
  });
  test("allowed: Solo reads his own job; refused: Solo reads someone else's", async () => {
    await assertSucceeds(getDoc(J(as("soloA"), "jSolo")));
    await deny(getDoc(J(as("soloA"), "jA")));
  });
  test("refused: owner working in his extra technician role reads a job that is not his (SR15)", async () => {
    await deny(getDoc(J(as("ownerTechA"), "jA")));
  });
  test("refused: a turned-off member, and another company's owner", async () => {
    await seed(`${A}/members/techA`, { name: "Tariq", role: "technician", active: false });
    await deny(getDoc(J(as("techA"), "jA")));
    await deny(getDoc(J(as("ownerB"), "jA")));
  });
  test("refused: nobody deletes a job", async () => {
    await deny(deleteDoc(J(as("ownerA"), "jA")));
  });
});

describe("SR18 contact split and visit window", () => {
  const win = async (extra) => { await seed(`${A}/jobs/jW`, job(extra)); await seed(`${A}/jobs/jW/contact/main`, CONTACT); await seed(`${A}/jobs/jW/contact/phone`, PHONE); };
  test("allowed: office roles read the contact doc (owner, dispatcher in scope)", async () => {
    await assertSucceeds(getDoc(C(as("ownerA"), "jA")));
    await assertSucceeds(getDoc(C(as("dispA"), "jA")));
  });
  test("refused: a dispatcher out of scope reads either contact doc", async () => {
    await deny(getDoc(C(as("dispOther"), "jA")));
    await deny(getDoc(P(as("dispOther"), "jA")));
  });
  test("owner decision: the accountant reads name + address (contact/main), never phone / access notes (contact/phone)", async () => {
    await assertSucceeds(getDoc(C(as("acctA"), "jA")));
    await assertSucceeds(getDoc(C(as("acctA"), "jOther")));
    await deny(getDoc(P(as("acctA"), "jA")));
  });
  test("contact/phone: office in scope and Solo read it; technician only inside the window (D5 outside it)", async () => {
    await assertSucceeds(getDoc(P(as("dispA"), "jA")));
    await assertSucceeds(getDoc(P(as("soloA"), "jSolo")));
    await assertSucceeds(getDoc(P(as("techA"), "jA")));
    await deny(getDoc(P(as("supTechA"), "jSup")));
    await deny(getDoc(C(as("supTechA"), "jSup")));
  });
  test("allowed: technician, visit in 10 h (inside 24 h)", async () => {
    await assertSucceeds(getDoc(C(as("techA"), "jA")));
  });
  test("refused: technician, visit in 30 h", async () => {
    await win({ scheduledAt: iso(30 * H) });
    await deny(getDoc(C(as("techA"), "jW")));
  });
  test("allowed: technician, visit was 2 h ago (not started)", async () => {
    await win({ scheduledAt: iso(-2 * H) });
    await assertSucceeds(getDoc(C(as("techA"), "jW")));
  });
  test("refused: technician, visit 3 days ago, never started", async () => {
    await win({ scheduledAt: iso(-72 * H) });
    await deny(getDoc(C(as("techA"), "jW")));
  });
  test("allowed: technician, active job (working), any visit time", async () => {
    await win({ scheduledAt: iso(-72 * H), status: "working" });
    await assertSucceeds(getDoc(C(as("techA"), "jW")));
  });
  test("refused: technician, closed job / in review / office cancel waiting", async () => {
    await deny(getDoc(C(as("techA"), "jClosed")));
    await win({ status: "completion_review" });
    await deny(getDoc(C(as("techA"), "jW")));
    await deny(getDoc(C(as("techA"), "jOcx")));
  });
  test("allowed: canceled on site 1 h ago; refused: 3 h ago, and a cancel time far in the future", async () => {
    await win({ scheduledAt: iso(-72 * H), canceled: { at: iso(-H), by: "Tariq", byId: "techA" } });
    await assertSucceeds(getDoc(C(as("techA"), "jW")));
    await win({ scheduledAt: iso(-72 * H), canceled: { at: iso(-3 * H), by: "Tariq", byId: "techA" } });
    await deny(getDoc(C(as("techA"), "jW")));
    await win({ scheduledAt: iso(-72 * H), canceled: { at: iso(H), by: "Tariq", byId: "techA" } });
    await deny(getDoc(C(as("techA"), "jW")));
  });
  test("allowed: paused 1 h ago (same visit); refused: paused 4 days ago", async () => {
    const s = iso(-H);
    await win({ status: "working", scheduledAt: s, paused: { at: iso(-H), schedAt: s } });
    await assertSucceeds(getDoc(C(as("techA"), "jW")));
    const s2 = iso(-96 * H);
    await win({ status: "working", scheduledAt: s2, paused: { at: iso(-96 * H), schedAt: s2 } });
    await deny(getDoc(C(as("techA"), "jW")));
  });
  test("allowed: paused long ago but the office gave a new visit time in 5 h (normal window)", async () => {
    await win({ status: "working", scheduledAt: iso(5 * H), paused: { at: iso(-96 * H), schedAt: iso(-96 * H) } });
    await assertSucceeds(getDoc(C(as("techA"), "jW")));
  });
  test("refused: another time zone than America/Toronto (fails closed)", async () => {
    await win({ tz: "America/Vancouver" });
    await deny(getDoc(C(as("techA"), "jW")));
  });
  test("named supervisor (technician role): refused outside the window, allowed inside", async () => {
    await deny(getDoc(C(as("supTechA"), "jSup")));
    await seed(`${A}/jobs/jSup`, job({ refNumber: "JOB-1007", technicianId: "tech2A", supervisorId: "supTechA", scheduledAt: iso(3 * H) }));
    await assertSucceeds(getDoc(C(as("supTechA"), "jSup")));
  });
  test("allowed: Solo reads the contact of his own job outside any window", async () => {
    await assertSucceeds(getDoc(C(as("soloA"), "jSolo")));
  });
  test("refused: a technician reads the contact of a job that is not his", async () => {
    await deny(getDoc(C(as("techA"), "jB")));
  });
  test("refused: the job doc may not hold the full address / resident (create and update)", async () => {
    await deny(createBatch(as("ownerA"), "jN", 1005, { siteAddress: "12 Elm St" }));
    await deny(updateDoc(J(as("ownerA"), "jA"), { residentPhone: "519-555-0100" }));
  });
  test("allowed: owner writes a new job and its contact doc in one batch; dispatcher edits it", async () => {
    await assertSucceeds(createBatch(as("ownerA"), "jN", 1005, {}, { contact: CONTACT }));
    await assertSucceeds(updateDoc(P(as("dispA"), "jA"), { accessNotes: "Gate 9" }));
  });
  test("refused: technician writes the contact doc; unknown field; contact of a closed job", async () => {
    await deny(updateDoc(P(as("techA"), "jA"), { residentPhone: "1" }));
    await deny(updateDoc(C(as("ownerA"), "jA"), { residentPhone: "1" }));
    await deny(updateDoc(P(as("ownerA"), "jA"), { residentName: "x" }));
    await deny(updateDoc(C(as("ownerA"), "jA"), { email: "x@y.z" }));
    await deny(updateDoc(P(as("ownerA"), "jClosed"), { accessNotes: "x" }));
  });
});

describe("SR6 job number from the counter / SR7 create-only", () => {
  test("allowed: owner creates JOB-1005 with the counter going 1005 -> 1006 in the same batch", async () => {
    await assertSucceeds(createBatch(as("ownerA"), "jN", 1005));
  });
  test("allowed: the same in a transaction", async () => {
    const db = as("ownerA");
    await assertSucceeds(runTransaction(db, async (tx) => {
      const c = await tx.get(doc(db, `${A}/counters/jobNumber`));
      const n = c.data().next;
      tx.set(J(db, "jT"), job({ refNumber: "JOB-" + n, createdById: "ownerA" }));
      tx.set(doc(db, `${A}/counters/jobNumber`), { next: n + 1, updatedAt: serverTimestamp(), lastJobId: "jT" });
    }));
  });
  test("refused: a number that is not the counter's", async () => {
    await deny(createBatch(as("ownerA"), "jN", 1005, { refNumber: "JOB-2000" }));
  });
  test("refused: no counter step, a jump of 2, or the counter naming another job", async () => {
    await deny(createBatch(as("ownerA"), "jN", 1005, {}, { noCounter: true }));
    await deny(createBatch(as("ownerA"), "jN", 1005, {}, { next: 1007 }));
    await deny(createBatch(as("ownerA"), "jN", 1005, {}, { lastJobId: "jX" }));
  });
  test("refused: the counter changed on its own (no new job)", async () => {
    await deny(setDoc(doc(as("ownerA"), `${A}/counters/jobNumber`), { next: 1006, updatedAt: serverTimestamp(), lastJobId: "jA" }));
  });
  test("refused: a second job with the same number (duplicate)", async () => {
    await assertSucceeds(createBatch(as("ownerA"), "jN", 1005));
    await deny(createBatch(as("dispA"), "jN2", 1005, { createdById: "dispA" }, { by: "dispA" }));
  });
  test("SR7 refused: writing a 'new' job over an existing id (it is an update; number and createdAt are fixed)", async () => {
    await deny(createBatch(as("ownerA"), "jA", 1005));
    await deny(setDoc(J(as("ownerA"), "jA"), job({ createdAt: iso(0) })));
    await deny(updateDoc(J(as("ownerA"), "jA"), { refNumber: "JOB-9999" }));
  });
  test("allowed: dispatcher creates a job for a technician in his team; Solo for himself", async () => {
    await assertSucceeds(createBatch(as("dispA"), "jN", 1005, { createdById: "dispA" }, { by: "dispA" }));
    await assertSucceeds(createBatch(as("soloA"), "jS", 1006, { createdById: "soloA", technicianId: "soloA", teamId: null }, { by: "soloA" }));
  });
  test("refused: technician / accountant create; dispatcher for another team; Solo for someone else; wrong createdById", async () => {
    await deny(createBatch(as("techA"), "jN", 1005, { createdById: "techA" }));
    await deny(createBatch(as("acctA"), "jN", 1005, { createdById: "acctA" }));
    await deny(createBatch(as("dispA"), "jN", 1005, { createdById: "dispA", technicianId: "techB", teamId: "t2" }));
    await deny(createBatch(as("soloA"), "jN", 1005, { createdById: "soloA", technicianId: "techA" }));
    await deny(createBatch(as("ownerA"), "jN", 1005, { createdById: "dispA" }));
  });
  test("refused: a new job that is already closed / canceled / has extra fields", async () => {
    await deny(createBatch(as("ownerA"), "jN", 1005, { status: "completed" }));
    await deny(createBatch(as("ownerA"), "jN", 1005, { canceled: { office: true } }));
    await deny(createBatch(as("ownerA"), "jN", 1005, { closeRemSnap: [] }));
  });
  test("refused (SR8 hook, projects step): a new job in a project", async () => {
    await deny(createBatch(as("ownerA"), "jN", 1005, { projectId: "p1" }));
  });
  test("counter read: allowed for owner / dispatcher / solo; refused for technician", async () => {
    await assertSucceeds(getDoc(doc(as("dispA"), `${A}/counters/jobNumber`)));
    await deny(getDoc(doc(as("techA"), `${A}/counters/jobNumber`)));
  });
});

describe("Role write rules (from the app)", () => {
  test("allowed: dispatcher edits the form fields of a job in his team (time, reassign in the team)", async () => {
    await assertSucceeds(updateDoc(J(as("dispA"), "jA"), { scheduledAt: iso(20 * H), technicianId: "tech2A", lastTechId: "techA" }));
  });
  test("refused: dispatcher reassigns to a technician outside his teams", async () => {
    await deny(updateDoc(J(as("dispA"), "jA"), { technicianId: "techB" }));
  });
  test("allowed: technician steps his job (assigned -> en_route) and saves readings", async () => {
    await assertSucceeds(stepAs("techA", "jA", "assigned", { status: "en_route" }));
    await assertSucceeds(updateDoc(J(as("techA"), "jA"), { readings: { leftSafe: true } }));
  });
  test("refused: technician changes office fields (customer, time) or reassigns", async () => {
    await deny(updateDoc(J(as("techA"), "jA"), { customerId: "c2" }));
    await deny(updateDoc(J(as("techA"), "jA"), { scheduledAt: iso(H) }));
    await deny(updateDoc(J(as("techA"), "jA"), { technicianId: "tech2A" }));
  });
  test("refused: dispatcher moves the status (can.advance is owner / Team Leader / field)", async () => {
    await deny(updateDoc(J(as("dispA"), "jA"), { status: "en_route" }));
  });
  test("refused: technician approves (closes) a job; writes a review without a status change", async () => {
    await deny(updateDoc(J(as("tech2A"), "jSupRev"), { status: "completed", review: { decision: "approved", byId: "tech2A" } }));
    await deny(updateDoc(J(as("techA"), "jA"), { review: { decision: "approved", byId: "techA" } }));
  });
  test("allowed: the named supervisor approves; owner sends back", async () => {
    await assertSucceeds(stepAs("supTechA", "jSupRev", "completion_review", { status: "completed", closedAt: iso(0), review: { decision: "approved", by: "Gus", byId: "supTechA", at: iso(0) } }));
    await seed(`${A}/jobs/jSupRev`, job({ refNumber: "JOB-1008", technicianId: "tech2A", supervisorId: "supTechA", status: "completion_review" }));
    await assertSucceeds(stepAs("ownerA", "jSupRev", "completion_review", { status: "working", review: { decision: "sent_back", reason: "photo" }, sendBacks: 1 }));
  });
  test("allowed: Solo finishes and closes his own job", async () => {
    await assertSucceeds(stepAs("soloA", "jSolo", "working", { status: "completed", closedAt: iso(0), review: { decision: "approved", solo: true, byId: "soloA" } }));
  });
  test("refused: the accountant writes a job", async () => {
    await deny(updateDoc(J(as("acctA"), "jA"), { priority: "high" }));
  });
  test("allowed: technician forwards his PAUSED job to a technician colleague", async () => {
    await assertSucceeds(updateDoc(J(as("techA"), "jPaused"), { technicianId: "tech2A", lastTechId: "techA",
      forwarded: { by: "Tariq", byId: "techA", toId: "tech2A", to: "Tom", at: iso(0), op: "f1", fromId: "techA" } }));
  });
  test("refused: forward to the accountant, to a turned-off person, or a job that is not paused", async () => {
    const fw = (to) => ({ technicianId: to, lastTechId: "techA", forwarded: { byId: "techA", toId: to, fromId: "techA", at: iso(0) } });
    await deny(updateDoc(J(as("techA"), "jPaused"), fw("acctA")));
    await deny(updateDoc(J(as("techA"), "jPaused"), fw("offTechA")));
    await deny(updateDoc(J(as("techA"), "jA"), fw("tech2A")));
  });
  test("refused: technician writes an OFFICE cancel; allowed: his own on-site cancel to review", async () => {
    await deny(updateDoc(J(as("techA"), "jA"), { canceled: { office: true, op: "x", byId: "techA" } }));
    await assertSucceeds(stepAs("techA", "jA", "assigned", { canceled: { at: iso(0), by: "Tariq", byId: "techA", reason: "Customer not home" },
      status: "completion_review", submittedAt: iso(0), submittedById: "techA", submittedBy: "Tariq" }));
  });
  test("refused (SR8 hook): moving a job into a project", async () => {
    await deny(updateDoc(J(as("ownerA"), "jA"), { projectId: "p1" }));
  });
});

describe("SR21 no writes to a closed or office-canceled job (except the cancel answers)", () => {
  test("refused: technician / owner edit a closed job", async () => {
    await deny(updateDoc(J(as("techA"), "jClosed"), { readings: { leftSafe: false } }));
    await deny(updateDoc(J(as("ownerA"), "jClosed"), { priority: "high" }));
    await deny(updateDoc(J(as("ownerA"), "jClosed"), { status: "working" }));
  });
  test("refused: field work, status step, or an office edit while the office cancel waits", async () => {
    await deny(updateDoc(J(as("techA"), "jOcx"), { readings: { leftSafe: true } }));
    await deny(updateDoc(J(as("techA"), "jOcx"), { status: "en_route" }));
    await deny(updateDoc(J(as("ownerA"), "jOcx"), { priority: "high" }));
  });
  test("allowed: the technician answers 'OK, I did not work on it' (closes it)", async () => {
    const c = SEED[`${A}/jobs/jOcx`].canceled;
    await assertSucceeds(stepAs("techA", "jOcx", "assigned", { status: "completed", closedAt: iso(0),
      canceled: Object.assign({}, c, { state: "closed", ack: { by: "Tariq", byId: "techA", at: iso(0), noWork: true } }) }));
  });
  test("allowed: the LAST technician answers an unassigned job's cancel", async () => {
    const c = SEED[`${A}/jobs/jOcxLast`].canceled;
    await assertSucceeds(stepAs("techA", "jOcxLast", "assigned", { status: "completed", closedAt: iso(0),
      canceled: Object.assign({}, c, { state: "closed", ack: { by: "Tariq", byId: "techA", at: iso(0), noWork: true } }) }));
  });
  test("refused: another technician answers; the answer also changes other fields", async () => {
    const c = SEED[`${A}/jobs/jOcx`].canceled;
    const ans = { status: "completed", closedAt: iso(0), canceled: Object.assign({}, c, { state: "closed", ack: { byId: "tech2A", noWork: true } }) };
    await deny(stepAs("tech2A", "jOcx", "assigned", ans));
    await deny(stepAs("techA", "jOcx", "assigned", { status: "completed", priority: "low",
      canceled: Object.assign({}, c, { state: "closed", ack: { byId: "techA", noWork: true } }) }));
  });
  test("allowed: the technician answers 'I already worked on it' (becomes a cancel request)", async () => {
    await assertSucceeds(updateDoc(J(as("techA"), "jOcx"), { canceled: null, ocxHist: [{ op: "op1", state: "tech_worked" }],
      cancelReq: { op: "op1", byId: "ownerA", at: iso(0), techId: "techA", status: "open", fromOffice: true, worked: { byId: "techA", what: "checked burner" } } }));
  });
  test("allowed: older record, the technician's 'OK, received' on a closed job; refused for someone else", async () => {
    const c = SEED[`${A}/jobs/jOldOcx`].canceled;
    await deny(updateDoc(J(as("ownerA"), "jOldOcx"), { canceled: Object.assign({}, c, { ack: { byId: "ownerA" } }) }));
    await assertSucceeds(updateDoc(J(as("techA"), "jOldOcx"), { canceled: Object.assign({}, c, { ack: { by: "Tariq", byId: "techA", at: iso(0) } }) }));
  });
  test("allowed: the office withdraws a waiting cancel; refused: a technician withdraws it", async () => {
    await deny(updateDoc(J(as("techA"), "jOcx"), { canceled: null, ocxHist: [] }));
    await assertSucceeds(updateDoc(J(as("dispA"), "jOcx"), { canceled: null, ocxHist: [{ op: "op1", state: "withdrawn" }] }));
  });
});

describe("SR20 30-minute wait before 'Confirm for the technician' uses server time", () => {
  const forTech = (job0, by) => Object.assign({}, SEED[`${A}/jobs/${job0}`].canceled, { state: "closed",
    ack: { by: "x", byId: by, at: iso(0), noWork: true, forTech: true, techId: "techA", how: "phoned" } });
  test("allowed: 31 minutes after the cancel (server time)", async () => {
    await assertSucceeds(stepAs("ownerA", "jOcx", "assigned", { status: "completed", closedAt: iso(0), canceled: forTech("jOcx", "ownerA") }));
  });
  test("refused: 5 minutes after the cancel", async () => {
    await deny(stepAs("ownerA", "jOcxNew", "assigned", { status: "completed", closedAt: iso(0), canceled: forTech("jOcxNew", "ownerA") }));
  });
  test("refused: the phone time says 2 h ago but the server time is 5 minutes", async () => {
    await deny(stepAs("ownerA", "jOcxClock", "assigned", { status: "completed", closedAt: iso(0), canceled: forTech("jOcxClock", "ownerA") }));
  });
  test("allowed at once: the technician's account is turned off", async () => {
    await assertSucceeds(stepAs("ownerA", "jOcxOff", "assigned", { status: "completed", closedAt: iso(0), canceled: forTech("jOcxOff", "ownerA") }));
  });
  test("refused: a dispatcher out of scope confirms", async () => {
    await deny(stepAs("dispOther", "jOcx", "assigned", { status: "completed", closedAt: iso(0), canceled: forTech("jOcx", "dispOther") }));
  });
  test("allowed: a new office cancel carries serverAt = server time; refused: a phone time or none", async () => {
    const c = { office: true, op: "n1", reason: "Canceled by the office", details: "x", by: "Dina", byId: "dispA", at: iso(0), status: "assigned", techId: "techA", state: "awaiting_tech", ack: null, leave: {} };
    await deny(updateDoc(J(as("dispA"), "jA"), { canceled: c }));
    await deny(updateDoc(J(as("dispA"), "jA"), { canceled: Object.assign({}, c, { serverAt: Timestamp.fromMillis(Date.now() - 60 * 60000) }) }));
    await assertSucceeds(updateDoc(J(as("dispA"), "jA"), { canceled: Object.assign({}, c, { serverAt: serverTimestamp() }) }));
  });
  test("allowed: office cancel of an unassigned job closes it at once (with serverAt)", async () => {
    await assertSucceeds(stepAs("dispA", "jUn", "assigned", { status: "completed", closedAt: iso(0),
      canceled: { office: true, op: "n2", byId: "dispA", at: iso(0), state: "closed", techId: null, serverAt: serverTimestamp() } }));
  });
});

describe("SR23 closing reminders", () => {
  test("allowed: technician ticks a reminder on his open job", async () => {
    await assertSucceeds(updateDoc(J(as("techA"), "jWork"), { closeRem: { r1: { done: true }, r2: { done: true, byId: "techA" } } }));
  });
  test("refused: dispatcher writes closeRem; technician writes it while the job is in review", async () => {
    await deny(updateDoc(J(as("dispA"), "jWork"), { closeRem: { r1: { done: false } } }));
    await deny(updateDoc(J(as("techA"), "jRev"), { closeRem: { r1: { done: true } } }));
  });
  test("refused: technician writes closeRem on a job canceled on site", async () => {
    await seed(`${A}/jobs/jWork`, job({ refNumber: "JOB-1017", status: "working", canceled: { at: iso(0), byId: "techA" }, closeRem: {} }));
    await deny(updateDoc(J(as("techA"), "jWork"), { closeRem: { r1: { done: true } } }));
  });
  test("allowed: closeRemSnap written with the submit (working -> review)", async () => {
    await assertSucceeds(stepAs("techA", "jWork", "working", { status: "completion_review", submittedAt: iso(0), submittedById: "techA", submittedBy: "Tariq",
      closeRemSnap: [{ id: "r1", text: "Clean up", mode: "optional" }] }));
  });
  test("refused: closeRemSnap on its own (open job), or changed later (in review, by the owner)", async () => {
    await deny(updateDoc(J(as("techA"), "jWork"), { closeRemSnap: [] }));
    await deny(updateDoc(J(as("ownerA"), "jWork"), { closeRemSnap: [] }));
    await deny(updateDoc(J(as("ownerA"), "jRev"), { closeRemSnap: [] }));
  });
  test("allowed: send-back marks an existing skipped entry sentBack", async () => {
    await assertSucceeds(stepAs("ownerA", "jRev", "completion_review", { status: "working", review: { decision: "sent_back", reason: "x" }, sendBacks: 1,
      closeRem: { r1: { skipped: true, reason: "no ladder", by: "Tariq", byId: "techA", sentBack: true }, r2: { done: true } } }));
  });
  test("refused: send-back adds or removes a closeRem entry", async () => {
    await deny(stepAs("ownerA", "jRev", "completion_review", { status: "working", review: { decision: "sent_back" }, sendBacks: 1,
      closeRem: { r1: { skipped: true }, r2: { done: true }, r3: { done: true } } }));
    await deny(stepAs("ownerA", "jRev", "completion_review", { status: "working", review: { decision: "sent_back" }, sendBacks: 1, closeRem: { r2: { done: true } } }));
  });
});

// ---------------------------------------------------------------------------------------------
// Review S3 fix round: one test (attack refused + normal app path allowed) per finding, and the owner decisions.
// ---------------------------------------------------------------------------------------------
describe("Review S3 Critical 1: a job's team always contains its technician (list leak)", () => {
  test("refused: owner assigns techB but keeps team t1 (techB is not in t1); a team that does not exist", async () => {
    await deny(updateDoc(J(as("ownerA"), "jB"), { technicianId: "techB", lastTechId: "tech2A" }));
    await deny(updateDoc(J(as("ownerA"), "jB"), { technicianId: "techB", lastTechId: "tech2A", teamId: "tNone" }));
    await deny(createBatch(as("ownerA"), "jN", 1005, { technicianId: "techB", teamId: "t1" }));
  });
  test("allowed: owner assigns techB with techB's team t2 (or no team); dispA's t1 list then has no techB job", async () => {
    await assertSucceeds(updateDoc(J(as("ownerA"), "jB"), { technicianId: "techB", lastTechId: "tech2A", teamId: "t2" }));
    await assertSucceeds(updateDoc(J(as("ownerA"), "jA"), { technicianId: "techB", lastTechId: "techA", teamId: null }));
    const snap = await getDocs(query(collection(as("dispA"), `${A}/jobs`), where("teamId", "==", "t1")));
    assert.ok(!snap.docs.some((x) => x.data().technicianId === "techB"));
  });
});

describe("Review S3 Critical 2: a Forward moves the job to a team of the new technician", () => {
  const fw = (team) => Object.assign({ technicianId: "techB", lastTechId: "techA",
    forwarded: { by: "Tariq", byId: "techA", toId: "techB", to: "Ben", at: iso(0), op: "f2", fromId: "techA" } }, team === undefined ? {} : { teamId: team });
  test("refused: forward to techB (team t2) keeping team t1", async () => {
    await deny(updateDoc(J(as("techA"), "jPaused"), fw()));
  });
  test("allowed: forward to techB with team t2", async () => {
    await assertSucceeds(updateDoc(J(as("techA"), "jPaused"), fw("t2")));
  });
});

describe("Review S3 Critical 3: the office closes a cancel at once only with no last technician or when it is me", () => {
  const closeNow = (by, tech) => ({ status: "completed", closedAt: iso(0),
    canceled: { office: true, op: "n9", byId: by, at: iso(0), status: "assigned", techId: tech, state: "closed", ack: null, leave: {}, serverAt: serverTimestamp() } });
  test("refused: dispA closes techA's job at once (also when techA is only the LAST technician)", async () => {
    await deny(stepAs("dispA", "jA", "assigned", closeNow("dispA", "techA")));
    await deny(stepAs("dispA", "jA", "assigned", closeNow("dispA", null)));
    await deny(stepAs("dispA", "jUnLast", "assigned", closeNow("dispA", "techA")));
  });
  test("allowed: the owner closes his OWN job at once; dispA's cancel of techA's job waits for techA", async () => {
    await assertSucceeds(stepAs("ownerA", "jMine", "assigned", closeNow("ownerA", "ownerA")));
    await assertSucceeds(updateDoc(J(as("dispA"), "jUnLast"), { canceled: { office: true, op: "n8", byId: "dispA", at: iso(0),
      status: "assigned", techId: "techA", state: "awaiting_tech", ack: null, leave: {}, serverAt: serverTimestamp() } }));
  });
});

describe("Review S3 Critical 4 / W5: a cancel is never cleared or re-dated; an office cancel never gets stuck", () => {
  const site = (at) => ({ at, by: "Tariq", byId: "techA", reason: "Customer not home", status: "assigned" });
  test("refused: technician writes a cancel without going to review (to open the 2 h window), or with a false time", async () => {
    await deny(updateDoc(J(as("techA"), "jA"), { canceled: site(iso(0)) }));
    const sub = { status: "completion_review", submittedAt: iso(0), submittedById: "techA", submittedBy: "Tariq" };
    await deny(stepAs("techA", "jA", "assigned", Object.assign({ canceled: site(iso(-3 * H)) }, sub)));
    await deny(stepAs("techA", "jA", "assigned", Object.assign({ canceled: site(iso(3 * H)) }, sub)));
  });
  test("refused: technician (or owner) clears a cancel, or changes its time / author", async () => {
    await deny(updateDoc(J(as("techA"), "jCx"), { canceled: null }));
    await deny(updateDoc(J(as("ownerA"), "jCx"), { canceled: null }));
    const c = SEED[`${A}/jobs/jCx`].canceled;
    await deny(updateDoc(J(as("techA"), "jCx"), { canceled: Object.assign({}, c, { at: iso(0) }) }));
    await deny(updateDoc(J(as("techA"), "jCx"), { canceled: Object.assign({}, c, { byId: "tech2A" }) }));
  });
  test("allowed: edit the cancel details (same time and author); Solo cancels on site without review", async () => {
    const c = SEED[`${A}/jobs/jCx`].canceled;
    await assertSucceeds(updateDoc(J(as("techA"), "jCx"), { canceled: Object.assign({}, c, { reason: "Other", editedById: "techA", history: [c] }) }));
    await assertSucceeds(updateDoc(J(as("soloA"), "jSolo"), { canceled: { at: iso(0), by: "Sol", byId: "soloA", reason: "Customer not home", status: "working" } }));
  });
  test("refused (W5): an office cancel 'closed' without closing the job; a technician writes an office cancel", async () => {
    await deny(updateDoc(J(as("dispA"), "jUn"), { canceled: { office: true, op: "n7", byId: "dispA", at: iso(0), techId: null,
      state: "closed", serverAt: serverTimestamp() } }));
    await deny(updateDoc(J(as("techA"), "jA"), { canceled: { office: true, op: "n6", byId: "techA", at: iso(0), techId: "techA",
      state: "awaiting_tech", ack: null, serverAt: serverTimestamp() } }));
  });
});

describe("Review S3 W1: no field work while the job is in review", () => {
  test("refused: technician changes readings / gas records / leak test / tasks on a job in review", async () => {
    await deny(updateDoc(J(as("techA"), "jRev"), { readings: { fake: 1 } }));
    await deny(updateDoc(J(as("techA"), "jRev"), { gasRecords: true }));
    await deny(updateDoc(J(as("techA"), "jRev"), { leakTest: { status: "completed", result: "pass" } }));
    await deny(updateDoc(J(as("techA"), "jRev"), { tasks: [] }));
  });
  test("allowed: the same on an open (working) job", async () => {
    await assertSucceeds(updateDoc(J(as("techA"), "jWork"), { readings: { leftSafe: true }, gasRecords: true, tasks: [] }));
    await assertSucceeds(updateDoc(J(as("techA"), "jWork"), { leakTest: { status: "completed", result: "pass" }, leakHistory: [] }));
  });
});

describe("Review S3 W2: the dispatcher does no field work and wipes no history", () => {
  test("refused: dispatcher rewrites readings / gas records / leak test, or wipes leakHistory / ocxHist / cancelReqHist", async () => {
    await deny(updateDoc(J(as("dispA"), "jWork"), { readings: { fake: 1 } }));
    await deny(updateDoc(J(as("dispA"), "jWork"), { gasRecords: true }));
    await deny(updateDoc(J(as("dispA"), "jWork"), { leakTest: { status: "completed", result: "pass" } }));
    await seed(`${A}/jobs/jH`, job({ refNumber: "JOB-1030", status: "working", leakHistory: [{ result: "fail" }], ocxHist: [{ op: "o" }], cancelReqHist: [{ op: "q" }] }));
    await deny(updateDoc(J(as("dispA"), "jH"), { leakHistory: [] }));
    await deny(updateDoc(J(as("dispA"), "jH"), { ocxHist: [] }));
    await deny(updateDoc(J(as("dispA"), "jH"), { cancelReqHist: [] }));
    await deny(updateDoc(J(as("ownerA"), "jH"), { leakHistory: [] }));
  });
  test("allowed: Team Leader and owner do field work; the leak history grows by one entry", async () => {
    await assertSucceeds(updateDoc(J(as("supA"), "jWork"), { readings: { leftSafe: true } }));
    await seed(`${A}/jobs/jH`, job({ refNumber: "JOB-1030", status: "working", leakHistory: [{ result: "fail" }] }));
    await assertSucceeds(updateDoc(J(as("ownerA"), "jH"), { leakTest: { status: "completed", result: "pass" }, leakHistory: [{ result: "fail" }, { result: "inconclusive" }] }));
  });
});

describe("Review S3 W3: field fields only with their own step", () => {
  test("refused: technician resets sendBacks, sets closedAt, names another submitter, approves a cancel request", async () => {
    await deny(updateDoc(J(as("techA"), "jWork"), { sendBacks: 0 }));
    await deny(updateDoc(J(as("techA"), "jWork"), { closedAt: iso(0) }));
    await deny(updateDoc(J(as("techA"), "jWork"), { submittedById: "tech2A" }));
    await deny(stepAs("techA", "jWork", "working", { status: "completion_review", submittedAt: iso(0), submittedById: "tech2A", submittedBy: "Tom" }));
    const q = SEED[`${A}/jobs/jCr`].cancelReq;
    await deny(updateDoc(J(as("techA"), "jCr"), { cancelReq: Object.assign({}, q, { status: "approved", answer: { byId: "techA" } }) }));
    await deny(updateDoc(J(as("techA"), "jCr"), { cancelReq: Object.assign({}, q, { status: "rejected", answer: { byId: "ownerA" } }) }));
    await deny(updateDoc(J(as("techA"), "jWork"), { cancelReq: { status: "approved", byId: "ownerA" } }));
  });
  test("refused: the 'I already worked on it' answer wipes cancelReqHist", async () => {
    await seed(`${A}/jobs/jOcx`, Object.assign({}, SEED[`${A}/jobs/jOcx`], { cancelReqHist: [{ op: "old", status: "rejected" }] }));
    await deny(updateDoc(J(as("techA"), "jOcx"), { canceled: null, ocxHist: [{ op: "op1", state: "tech_worked" }], cancelReqHist: [],
      cancelReq: { op: "op1", byId: "ownerA", at: iso(0), techId: "techA", status: "open", fromOffice: true, worked: { byId: "techA", what: "x" } } }));
  });
  test("allowed: technician rejects the open cancel request (answer by him); office sends a new one", async () => {
    const q = SEED[`${A}/jobs/jCr`].cancelReq;
    await assertSucceeds(updateDoc(J(as("techA"), "jCr"), { cancelReq: Object.assign({}, q, { status: "rejected", answer: { by: "Tariq", byId: "techA", at: iso(0), reason: "still working" } }) }));
    await assertSucceeds(updateDoc(J(as("dispA"), "jWork"), { cancelReq: { op: "q2", by: "Dina", byId: "dispA", at: iso(0), reason: "x", techId: "techA", status: "open" }, cancelReqHist: [] }));
  });
});

describe("Review S3 W4: the named supervisor must be a possible supervisor", () => {
  test("refused: owner names the accountant, a Solo, a turned-off person, or the technician himself", async () => {
    await deny(updateDoc(J(as("ownerA"), "jA"), { supervisorId: "acctA" }));
    await deny(updateDoc(J(as("ownerA"), "jA"), { supervisorId: "soloA" }));
    await deny(updateDoc(J(as("ownerA"), "jA"), { supervisorId: "offTechA" }));
    await deny(updateDoc(J(as("ownerA"), "jA"), { supervisorId: "techA" }));
  });
  test("allowed: owner names supTechA (the G2 / TSSA part is a licence check: not in the rules, owner decision)", async () => {
    await assertSucceeds(updateDoc(J(as("ownerA"), "jA"), { supervisorId: "supTechA", supervisionType: "direct" }));
  });
});

describe("Review S3 W6 / W7: Forward to himself; Solo close from any status", () => {
  const fw = (to) => ({ technicianId: to, lastTechId: "tech2A", forwarded: { by: "Gus", byId: "supTechA", toId: to, fromId: "tech2A", at: iso(0), op: "f3" } });
  test("refused: the named supervisor forwards the job to himself", async () => {
    await deny(updateDoc(J(as("supTechA"), "jSupP"), fw("supTechA")));
  });
  test("allowed: the named supervisor forwards it to another technician of the team", async () => {
    await assertSucceeds(updateDoc(J(as("supTechA"), "jSupP"), fw("techA")));
  });
  test("refused: Solo closes a job straight from 'assigned'; allowed from 'working' (other test) and after an on-site cancel", async () => {
    const close = { status: "completed", closedAt: iso(0), review: { decision: "approved", solo: true, byId: "soloA" } };
    await deny(stepAs("soloA", "jSoloA", "assigned", close));
    await seed(`${A}/jobs/jSoloA`, Object.assign({}, SEED[`${A}/jobs/jSoloA`], { canceled: { at: iso(-60000), byId: "soloA", reason: "x" } }));
    await assertSucceeds(stepAs("soloA", "jSoloA", "assigned", close));
  });
});

describe("Owner decision: every status step is logged with server time (statusLog, create-only)", () => {
  test("allowed: step and Undo, each with its log entry", async () => {
    await assertSucceeds(stepAs("techA", "jA", "assigned", { status: "en_route" }));
    await assertSucceeds(stepAs("techA", "jA", "en_route", { status: "assigned" }));
  });
  test("refused: a status step without a log entry, or a log entry the job does not name", async () => {
    await deny(stepAs("techA", "jA", "assigned", { status: "en_route" }, { noLog: true }));
    await deny(stepAs("techA", "jA", "assigned", { status: "en_route" }, { noLink: true }));
  });
  test("refused: wrong from / to, a phone time, another author, extra fields", async () => {
    await deny(stepAs("techA", "jA", "assigned", { status: "en_route" }, { log: { from: "working" } }));
    await deny(stepAs("techA", "jA", "assigned", { status: "en_route" }, { log: { to: "arrived" } }));
    await deny(stepAs("techA", "jA", "assigned", { status: "en_route" }, { log: { at: Timestamp.fromMillis(Date.now() - H) } }));
    await deny(stepAs("techA", "jA", "assigned", { status: "en_route" }, { log: { byId: "ownerA" } }));
    await deny(stepAs("techA", "jA", "assigned", { status: "en_route" }, { log: { note: "x" } }));
  });
  test("refused: a log entry on its own, statusLogId changed without a status change, re-using an old entry id", async () => {
    await deny(setDoc(LOG(as("techA"), "jA", "x1"), { at: serverTimestamp(), byId: "techA", from: "assigned", to: "en_route" }));
    await deny(updateDoc(J(as("techA"), "jA"), { statusLogId: "x2" }));
    await assertSucceeds(stepAs("techA", "jA", "assigned", { status: "en_route" }, { logId: "same" }));
    await deny(stepAs("techA", "jA", "en_route", { status: "assigned" }, { logId: "same" }));
  });
  test("never changed or deleted; read by the office in scope only", async () => {
    await assertSucceeds(stepAs("techA", "jA", "assigned", { status: "en_route" }, { logId: "k1" }));
    await deny(updateDoc(LOG(as("ownerA"), "jA", "k1"), { to: "working" }));
    await deny(deleteDoc(LOG(as("ownerA"), "jA", "k1")));
    await assertSucceeds(getDoc(LOG(as("ownerA"), "jA", "k1")));
    await assertSucceeds(getDoc(LOG(as("dispA"), "jA", "k1")));
    await assertSucceeds(getDocs(collection(as("supA"), `${A}/jobs/jA/statusLog`)));
    await deny(getDoc(LOG(as("dispOther"), "jA", "k1")));
    await deny(getDoc(LOG(as("techA"), "jA", "k1")));
    await deny(getDoc(LOG(as("acctA"), "jA", "k1")));
  });
});

describe("Owner decision: on a closed / office-canceled job the office may only withdraw its cancel or confirm for the technician", () => {
  test("refused: withdraw by a dispatcher out of scope who did not send it; withdraw on a closed job; edits while waiting", async () => {
    await deny(updateDoc(J(as("dispOther"), "jOcx"), { canceled: null, ocxHist: [{ op: "op1", state: "withdrawn" }] }));
    await deny(updateDoc(J(as("ownerA"), "jOldOcx"), { canceled: null, ocxHist: [{ op: "op6", state: "withdrawn" }] }));
    await deny(updateDoc(J(as("dispA"), "jOcx"), { canceled: null, ocxHist: [] , priority: "high" }));
    await deny(updateDoc(J(as("dispA"), "jOcx"), { canceled: null }));
  });
  test("allowed: the sender withdraws (ownerA sent jOcx) and confirm-for-technician after 30 min (other tests)", async () => {
    await assertSucceeds(updateDoc(J(as("ownerA"), "jOcx"), { canceled: null, ocxHist: [{ op: "op1", state: "withdrawn" }] }));
  });
});

// ---------------------------------------------------------------------------------------------
// Review S3 round 2 (probes zprobe2): each proved attack refused by a rule, and the normal app path allowed.
// ---------------------------------------------------------------------------------------------
const closeNow2 = (by, tech, st) => ({ status: "completed", closedAt: iso(0),
  canceled: { office: true, op: "nz", byId: by, at: iso(0), status: st || "assigned", techId: tech, state: "closed", ack: null, leave: {}, serverAt: serverTimestamp() } });
const Q = { op: "q1", by: "Dina", byId: "dispA", at: iso(-H), reason: "x", techId: "techA", status: "open" };
const site = (by) => ({ canceled: { at: iso(0), by: "S", byId: by, reason: "x", status: "working" },
  status: "completion_review", submittedAt: iso(0), submittedById: by, submittedBy: "S" });
const accept = (by) => Object.assign(site(by), { cancelReq: Object.assign({}, Q, { status: "accepted", answer: { by: "S", byId: by, at: iso(0) } }) });

describe("Round 2 Critical 1: lastTechId always names the technician the job was taken from", () => {
  test("refused (P1): unassign with lastTechId cleared / clear it alone / set it to myself", async () => {
    await deny(updateDoc(J(as("dispA"), "jA"), { technicianId: null, lastTechId: null }));
    await deny(updateDoc(J(as("dispA"), "jUnLast"), { lastTechId: null }));
    await deny(updateDoc(J(as("dispA"), "jUnLast"), { lastTechId: "dispA" }));
    await deny(updateDoc(J(as("dispA"), "jA"), { technicianId: "tech2A", lastTechId: "dispA" }));
  });
  test("allowed: unassign with lastTechId = the old technician; then the office cancel waits for him (no close at once)", async () => {
    await assertSucceeds(updateDoc(J(as("dispA"), "jA"), { technicianId: null, lastTechId: "techA" }));
    await deny(stepAs("dispA", "jA", "assigned", closeNow2("dispA", null)));
    await deny(stepAs("dispA", "jA", "assigned", closeNow2("dispA", "techA")));
  });
  test("refused (P11): assign the accountant or a turned-off technician; allowed: an active technician", async () => {
    await seed(`${A}/teams/t1`, { name: "North", managerIds: ["dispA", "supA"], memberIds: ["techA", "tech2A", "supTechA", "acctA", "offTechA"], active: true });
    await deny(updateDoc(J(as("dispA"), "jA"), { technicianId: "acctA", lastTechId: "techA" }));
    await deny(updateDoc(J(as("ownerA"), "jA"), { technicianId: "offTechA", lastTechId: "techA", teamId: null }));
    await deny(createBatch(as("ownerA"), "jN", 1005, { technicianId: "acctA" }));
    await assertSucceeds(updateDoc(J(as("dispA"), "jA"), { technicianId: "tech2A", lastTechId: "techA" }));
  });
});

describe("Round 2 W5: no office cancel on a started job (a cancel REQUEST instead)", () => {
  test("refused (P2): close at once / wait-for-technician cancel on a working job, or one that reached the site", async () => {
    await seed(`${A}/jobs/jB`, job({ refNumber: "JOB-1002", technicianId: "tech2A", status: "working", readings: { co: 5 } }));
    await deny(stepAs("ownerA", "jB", "working", closeNow2("ownerA", "tech2A", "working")));
    await deny(updateDoc(J(as("dispA"), "jB"), { canceled: { office: true, op: "w1", byId: "dispA", at: iso(0), status: "working",
      techId: "tech2A", state: "awaiting_tech", ack: null, leave: {}, serverAt: serverTimestamp() } }));
    await seed(`${A}/jobs/jW`, job({ refNumber: "JOB-1040", status: "en_route", onSiteAt: iso(-H) }));
    await deny(updateDoc(J(as("dispA"), "jW"), { canceled: { office: true, op: "w2", byId: "dispA", at: iso(0), status: "en_route",
      techId: "techA", state: "awaiting_tech", ack: null, leave: {}, serverAt: serverTimestamp() } }));
  });
  test("allowed: the same cancel on an 'en route' job that has not reached the site", async () => {
    await seed(`${A}/jobs/jW`, job({ refNumber: "JOB-1040", status: "en_route" }));
    await assertSucceeds(updateDoc(J(as("dispA"), "jW"), { canceled: { office: true, op: "w2", byId: "dispA", at: iso(0), status: "en_route",
      techId: "techA", state: "awaiting_tech", ack: null, leave: {}, serverAt: serverTimestamp() } }));
  });
});

describe("Round 2 Critical 2: accepting the office's cancel request (cheap own branch)", () => {
  test("allowed: the technician, the Team Leader, the named supervisor (technician role) and the owner accept", async () => {
    for (const u of ["techA", "supA", "ownerA"]) {
      await seed(`${A}/jobs/jH`, job({ refNumber: "JOB-1030", status: "working", cancelReq: Q }));
      await assertSucceeds(stepAs(u, "jH", "working", accept(u)));
    }
    await seed(`${A}/jobs/jH`, job({ refNumber: "JOB-1030", status: "working", supervisorId: "supTechA", cancelReq: Q }));
    await assertSucceeds(stepAs("supTechA", "jH", "working", accept("supTechA")));
  });
  test("allowed: accept from a paused job (pause cleared); Solo accepts without review", async () => {
    await seed(`${A}/jobs/jH`, job({ refNumber: "JOB-1030", status: "working", cancelReq: Q, cancelReqHist: [{ op: "q0" }],
      paused: { at: iso(-H), byId: "techA", schedAt: null } }));
    await assertSucceeds(stepAs("techA", "jH", "working", Object.assign(accept("techA"), { paused: null, lastPause: { at: iso(-H), clearedWhy: "canceled" } })));
    await seed(`${A}/jobs/jH2`, job({ refNumber: "JOB-1031", technicianId: "soloA", teamId: null, status: "working", cancelReq: Object.assign({}, Q, { techId: "soloA" }) }));
    await assertSucceeds(updateDoc(J(as("soloA"), "jH2"), { canceled: { at: iso(0), byId: "soloA", reason: "x" },
      cancelReq: Object.assign({}, Q, { techId: "soloA", status: "accepted", answer: { byId: "soloA" } }) }));
  });
  test("refused: accept by the sender, by another technician, without the cancel, or with a reassign / supervisor change (P15c/d, P7a)", async () => {
    await seed(`${A}/jobs/jH`, job({ refNumber: "JOB-1030", status: "working", cancelReq: Q, leakHistory: [{ r: 1 }], closeRem: { r1: { done: true } } }));
    await deny(stepAs("dispA", "jH", "working", accept("dispA")));
    await deny(stepAs("tech2A", "jH", "working", accept("tech2A")));
    await deny(updateDoc(J(as("techA"), "jH"), { cancelReq: Object.assign({}, Q, { status: "accepted", answer: { byId: "techA" } }) }));
    await deny(stepAs("supA", "jH", "working", Object.assign(accept("supA"), { technicianId: "tech2A", lastTechId: "techA" })));
    await deny(stepAs("supA", "jH", "working", Object.assign(accept("supA"), { supervisorId: "supTechA" })));
    await deny(stepAs("supA", "jH", "working", Object.assign(accept("supA"), { technicianId: "tech2A", lastTechId: "techA", teamId: "t1",
      closeRem: { r1: { done: true }, r2: { done: true } }, closeRemSnap: [{ id: "r1" }], leakHistory: [{ r: 1 }, { r: 2 }], supervisorId: "supTechA" })));
  });
});

describe("Round 2: heavy normal writes stay under the 1000-expression limit", () => {
  test("allowed: Team Leader reassign + supervisor, site cancel, reject, submit with reminders, send back, approve", async () => {
    const base = job({ refNumber: "JOB-1030", status: "working", leakHistory: [{ r: 1 }], closeRem: { r1: { done: true } }, cancelReq: Q, cancelReqHist: [{ op: "q0" }] });
    await seed(`${A}/jobs/jH`, base);
    await assertSucceeds(updateDoc(J(as("supA"), "jH"), { technicianId: "tech2A", lastTechId: "techA", supervisorId: "supTechA", priority: "high" }));
    await seed(`${A}/jobs/jH`, job({ refNumber: "JOB-1030", status: "working" }));
    await assertSucceeds(stepAs("supA", "jH", "working", site("supA")));
    await seed(`${A}/jobs/jH`, base);
    await assertSucceeds(updateDoc(J(as("supA"), "jH"), { cancelReq: Object.assign({}, Q, { status: "rejected", answer: { byId: "supA" } }) }));
    await seed(`${A}/jobs/jH`, job({ refNumber: "JOB-1030", status: "working" }));
    await assertSucceeds(stepAs("supA", "jH", "working", { status: "completion_review", submittedAt: iso(0), submittedById: "supA", closeRem: { r1: { done: true } }, closeRemSnap: [{ id: "r1" }] }));
    await seed(`${A}/jobs/jH`, Object.assign({}, base, { status: "completion_review" }));
    await assertSucceeds(stepAs("supA", "jH", "completion_review", { status: "working", review: { decision: "sent_back" }, sendBacks: 1, closeRem: { r1: { done: true, sentBack: true } } }));
    await seed(`${A}/jobs/jH`, Object.assign({}, base, { status: "completion_review" }));
    await assertSucceeds(stepAs("supA", "jH", "completion_review", { status: "completed", closedAt: iso(0), review: { decision: "approved", byId: "supA" } }));
  });
  test("allowed: submit while a request is open (request marked submitted) by technician, Team Leader, named supervisor, owner", async () => {
    const base = job({ refNumber: "JOB-1030", status: "working", supervisorId: "supTechA", cancelReq: Q, closeRem: { r1: { done: true } } });
    for (const u of ["techA", "supA", "supTechA", "ownerA"]) {
      await seed(`${A}/jobs/jH`, base);
      await assertSucceeds(stepAs(u, "jH", "working", { status: "completion_review", submittedAt: iso(0), submittedById: u, submittedBy: "S",
        closeRem: { r1: { done: true }, r2: { skipped: true } }, closeRemSnap: [{ id: "r1" }, { id: "r2" }],
        cancelReq: Object.assign({}, Q, { status: "submitted", answer: { byId: u, submitted: true } }) }));
    }
  });
  test("allowed: named supervisor forward (keeps team t1); office confirm for a turned-off technician; owner reassign + supervisor + request", async () => {
    await assertSucceeds(updateDoc(J(as("supTechA"), "jSupP"), { technicianId: "techA", lastTechId: "tech2A", teamId: "t1", paused: Object.assign({}, SEED[`${A}/jobs/jSupP`].paused, { handAt: iso(0) }),
      forwarded: { by: "Gus", byId: "supTechA", toId: "techA", fromId: "tech2A", at: iso(0), op: "f3" } }));
    await assertSucceeds(stepAs("dispA", "jOcxOff", "assigned", { status: "completed", closedAt: iso(0), paused: null,
      canceled: Object.assign({}, SEED[`${A}/jobs/jOcxOff`].canceled, { state: "closed", ack: { byId: "dispA", noWork: true, forTech: true } }) }));
    await assertSucceeds(updateDoc(J(as("ownerA"), "jWork"), { technicianId: "techB", lastTechId: "techA", teamId: "t2", supervisorId: "supTechA",
      cancelReq: { op: "qq", byId: "ownerA", status: "open" }, cancelReqHist: [] }));
  });
});

describe("Round 2 W3: a Forward keeps the team when the new technician is in it", () => {
  const fw = (extra) => Object.assign({ technicianId: "tech2A", lastTechId: "techA",
    forwarded: { by: "Tariq", byId: "techA", toId: "tech2A", to: "Tom", at: iso(0), op: "f1", fromId: "techA" } }, extra);
  test("refused (P4): forward to tech2A (in t1) with team null", async () => {
    await deny(updateDoc(J(as("techA"), "jPaused"), fw({ teamId: null })));
  });
  test("allowed: forward to tech2A keeping t1", async () => {
    await assertSucceeds(updateDoc(J(as("techA"), "jPaused"), fw({})));
  });
});

describe("Round 2 W4: history lists are not cut (leakHistory never; ocxHist / cancelReqHist only at exactly 20)", () => {
  const h = Array.from({ length: 25 }, (_, i) => ({ n: i, result: i === 0 ? "fail" : "pass" }));
  test("refused (P18): drop 6 old leak entries; drop the oldest leak entry at 20", async () => {
    await seed(`${A}/jobs/jH`, job({ refNumber: "JOB-1030", status: "working", leakHistory: h }));
    await deny(updateDoc(J(as("techA"), "jH"), { leakHistory: h.slice(6).concat([{ n: 99 }]) }));
    await seed(`${A}/jobs/jH`, job({ refNumber: "JOB-1030", status: "working", leakHistory: h.slice(0, 20) }));
    await deny(updateDoc(J(as("techA"), "jH"), { leakHistory: h.slice(1, 20).concat([{ n: 99 }]) }));
  });
  test("allowed: ocxHist with 20 entries drops its oldest on a withdraw; refused with 25 entries cut to 20", async () => {
    await seed(`${A}/jobs/jOcx`, Object.assign({}, SEED[`${A}/jobs/jOcx`], { ocxHist: h.slice(0, 20) }));
    await assertSucceeds(updateDoc(J(as("dispA"), "jOcx"), { canceled: null, ocxHist: h.slice(1, 20).concat([{ op: "op1", state: "withdrawn" }]) }));
    await seed(`${A}/jobs/jOcx`, Object.assign({}, SEED[`${A}/jobs/jOcx`], { ocxHist: h }));
    await deny(updateDoc(J(as("dispA"), "jOcx"), { canceled: null, ocxHist: h.slice(6).concat([{ op: "op1", state: "withdrawn" }]) }));
  });
});

describe("Round 2 W6 / suggestions: review only with review steps; teams that exist", () => {
  test("refused (P5): a review written with an ordinary step", async () => {
    await deny(stepAs("techA", "jA", "assigned", { status: "en_route", review: { decision: "approved", byId: "ownerA" } }));
    await deny(stepAs("techA", "jWork", "working", { status: "completion_review", submittedAt: iso(0), submittedById: "techA", review: { decision: "approved", byId: "techA" } }));
  });
  test("refused (P8b): with company rule 'office' a dispatcher sets a team that does not exist; allowed: an existing team", async () => {
    await seed(`${A}/config/main`, { companyName: "Company A", companyRules: { unassigned: "office" } });
    await deny(updateDoc(J(as("dispOther"), "jUn"), { teamId: "t9" }));
    await assertSucceeds(updateDoc(J(as("dispOther"), "jUn"), { teamId: "t2" }));
  });
});

describe("Owner decision round 2: pause and resume are logged with server time (statusLog kind pause / resume)", () => {
  // Pause / resume write + its log entry {at, byId, from, to, kind} (from == to == the status) in one batch.
  function pzAs(uid, id, st, patch, kind, opts) {
    const o = opts || {};
    const db = as(uid);
    const lid = "P" + (++LOGN);
    const b = writeBatch(db);
    b.update(J(db, id), Object.assign({}, patch, o.noLog ? {} : { statusLogId: lid }));
    if (!o.noLog) b.set(LOG(db, id, lid), Object.assign({ at: serverTimestamp(), byId: uid, from: st, to: st, kind }, o.log || {}));
    return b.commit();
  }
  const pause = { paused: { at: iso(0), op: "p1", by: "Tariq", byId: "techA", reason: "parts", schedAt: null, st: "working" } };
  const resume = { paused: null, lastPause: { at: iso(-H), resumedAt: iso(0), resumedById: "techA" } };
  test("allowed: pause with a 'pause' entry; resume with a 'resume' entry", async () => {
    await assertSucceeds(pzAs("techA", "jWork", "working", pause, "pause"));
    await assertSucceeds(pzAs("techA", "jPaused", "working", resume, "resume"));
  });
  test("refused (S8b S4): a new pause that names someone else (or nobody) as the person who paused", async () => {
    await deny(pzAs("techA", "jWork", "working", { paused: Object.assign({}, pause.paused, { byId: "tech2A" }) }, "pause"));
    const noBy = Object.assign({}, pause.paused); delete noBy.byId;
    await deny(pzAs("techA", "jWork", "working", { paused: noBy }, "pause"));
    await deny(pzAs("techA", "jWork", "working", { paused: Object.assign({}, pause.paused, { byId: null }) }, "pause"));
    await assertSucceeds(pzAs("techA", "jWork", "working", pause, "pause"));
  });
  test("refused: pause or resume without an entry, with the wrong kind, or with from != to", async () => {
    await deny(pzAs("techA", "jWork", "working", pause, "pause", { noLog: true }));
    await deny(pzAs("techA", "jPaused", "working", resume, "resume", { noLog: true }));
    await deny(pzAs("techA", "jWork", "working", pause, "resume"));
    await deny(pzAs("techA", "jPaused", "working", resume, "pause"));
    await deny(pzAs("techA", "jWork", "working", pause, "pause", { log: { to: "arrived" } }));
    await deny(pzAs("techA", "jWork", "working", pause, "other"));
  });
  test("not logged: hand-over / Forward (paused stays set); a pause cleared together with a Solo's on-site cancel", async () => {
    await assertSucceeds(updateDoc(J(as("techA"), "jPaused"), { technicianId: "tech2A", lastTechId: "techA",
      paused: Object.assign({}, SEED[`${A}/jobs/jPaused`].paused, { handAt: iso(0) }),
      forwarded: { by: "Tariq", byId: "techA", toId: "tech2A", to: "Tom", at: iso(0), op: "f9", fromId: "techA" } }));
    await seed(`${A}/jobs/jSolo`, Object.assign({}, SEED[`${A}/jobs/jSolo`], { paused: { at: iso(-H), byId: "soloA" } }));
    await assertSucceeds(updateDoc(J(as("soloA"), "jSolo"), { canceled: { at: iso(0), byId: "soloA", reason: "x" }, paused: null, lastPause: { at: iso(-H), clearedWhy: "canceled" } }));
  });
});

// ---------------------------------------------------------------------------------------------
// Review S3 round 3 (probes zprobe3: N1, Z2, Z4, Z6/Z7).
// ---------------------------------------------------------------------------------------------
describe("Round 3 Critical 1: the pause map is never rewritten without a log (only the hand-over time)", () => {
  const s2 = iso(-96 * H);
  const old = () => seed(`${A}/jobs/jW`, job({ refNumber: "JOB-1041", status: "working", scheduledAt: s2, paused: { at: s2, schedAt: s2, byId: "techA" } }))
    .then(() => seed(`${A}/jobs/jW/contact/main`, CONTACT));
  test("refused (N1): technician sets handAt / changes schedAt / moves paused.at to now; the contact stays closed", async () => {
    await old();
    await deny(getDoc(C(as("techA"), "jW")));
    await deny(updateDoc(J(as("techA"), "jW"), { paused: { at: s2, schedAt: s2, byId: "techA", handAt: iso(0) } }));
    await deny(updateDoc(J(as("techA"), "jW"), { paused: { at: s2, schedAt: null, byId: "techA" } }));
    await deny(updateDoc(J(as("techA"), "jW"), { paused: { at: iso(0), schedAt: s2, byId: "techA" } }));
    await deny(getDoc(C(as("techA"), "jW")));
  });
  test("refused (Z1, Z2): paused set to false or {} with no log; a new pause dated in the past", async () => {
    await deny(updateDoc(J(as("techA"), "jPaused"), { paused: false }));
    await deny(updateDoc(J(as("techA"), "jPaused"), { paused: {} }));
    const db = as("techA"); const b = writeBatch(db);
    b.update(J(db, "jWork"), { paused: { at: iso(-50 * H), byId: "techA" }, statusLogId: "pz1" });
    b.set(LOG(db, "jWork", "pz1"), { at: serverTimestamp(), byId: "techA", from: "working", to: "working", kind: "pause" });
    await deny(b.commit());
  });
  test("refused: the office changes anything but handAt, or sets handAt to another time", async () => {
    const p0 = SEED[`${A}/jobs/jPaused`].paused;
    await deny(updateDoc(J(as("dispA"), "jPaused"), { paused: Object.assign({}, p0, { at: iso(0) }) }));
    await deny(updateDoc(J(as("dispA"), "jPaused"), { paused: Object.assign({}, p0, { handAt: iso(-50 * H) }) }));
  });
  test("allowed (H1): the office hand-over sets handAt = now", async () => {
    await assertSucceeds(updateDoc(J(as("dispA"), "jPaused"), { paused: Object.assign({}, SEED[`${A}/jobs/jPaused`].paused, { handAt: iso(0) }) }));
  });
});

describe("Round 3 W1: a waiting office cancel keeps the pause", () => {
  const ocxW = { office: true, op: "zz", byId: "dispA", at: iso(0), status: "en_route", techId: "techA", state: "awaiting_tech", ack: null, leave: {}, serverAt: serverTimestamp() };
  test("refused (Z6/Z7): office cancel (waiting) that clears the pause", async () => {
    await seed(`${A}/jobs/jP2`, job({ refNumber: "JOB-1042", status: "en_route", paused: { at: iso(-96 * H), schedAt: null } }));
    await deny(updateDoc(J(as("dispA"), "jP2"), { paused: null, canceled: ocxW }));
    await deny(updateDoc(J(as("dispA"), "jP2"), { lastPause: { at: iso(-H) }, canceled: ocxW }));
  });
  test("allowed: the same cancel keeping the pause; withdraw then keeps it too", async () => {
    await seed(`${A}/jobs/jP2`, job({ refNumber: "JOB-1042", status: "en_route", paused: { at: iso(-96 * H), schedAt: null } }));
    await assertSucceeds(updateDoc(J(as("dispA"), "jP2"), { canceled: ocxW }));
    await assertSucceeds(updateDoc(J(as("dispA"), "jP2"), { canceled: null, ocxHist: [{ op: "zz", state: "withdrawn" }] }));
  });
  test("allowed (H7): the office closes a paused unassigned job at once and clears the pause (status change, logged)", async () => {
    await seed(`${A}/jobs/jUn`, job({ refNumber: "JOB-1004", technicianId: null, status: "en_route", paused: { at: iso(-H) } }));
    await assertSucceeds(stepAs("dispA", "jUn", "en_route", { status: "completed", closedAt: iso(0), paused: null, lastPause: { at: iso(-H) },
      canceled: { office: true, op: "nz", byId: "dispA", at: iso(0), status: "en_route", techId: null, state: "closed", ack: null, leave: {}, serverAt: serverTimestamp() } }));
  });
});

describe("Round 3 W2: no status step while paused (Resume first)", () => {
  test("refused (Z4): step or submit on a paused job", async () => {
    await deny(stepAs("techA", "jPaused", "working", { status: "arrived" }));
    await deny(stepAs("techA", "jPaused", "working", { status: "completion_review", submittedAt: iso(0), submittedById: "techA" }));
    await deny(stepAs("ownerA", "jPaused", "working", { status: "arrived" }));
  });
  test("allowed: on-site cancel from a paused job (clears the pause); a step after Resume", async () => {
    await assertSucceeds(stepAs("techA", "jPaused", "working", { canceled: { at: iso(0), by: "T", byId: "techA", reason: "x", status: "working" },
      status: "completion_review", submittedAt: iso(0), submittedById: "techA", submittedBy: "T", paused: null, lastPause: { at: iso(-H), clearedWhy: "canceled" } }));
    await seed(`${A}/jobs/jPaused`, SEED[`${A}/jobs/jPaused`]);
    const db = as("techA"); const b = writeBatch(db);
    b.update(J(db, "jPaused"), { paused: null, lastPause: { at: iso(-H) }, statusLogId: "rs1" });
    b.set(LOG(db, "jPaused", "rs1"), { at: serverTimestamp(), byId: "techA", from: "working", to: "working", kind: "resume" });
    await assertSucceeds(b.commit());
    await assertSucceeds(stepAs("techA", "jPaused", "working", { status: "arrived" }));
  });
});

// Review round 4 (cost): a Forward is forward-only. The app's Forward writes technicianId, forwarded, paused (handAt),
// lastTechId, teamId (when jobTeamFor changes it) (08-pause-resume.js:466-469); unsent work: its own doc (round 5).
describe("Round 4: a Forward write carries only the Forward's own fields", () => {
  const pz = () => Object.assign({}, SEED[`${A}/jobs/jSupP`].paused, { handAt: iso(0) });
  const fw = (by, extra) => Object.assign({ technicianId: "techA", lastTechId: "tech2A", paused: pz(),
    forwarded: { by: "G", byId: by, toId: "techA", fromId: "tech2A", at: iso(0), op: "f4", note: "" } }, extra || {});
  test("refused: a Forward plus field work (readings / tasks / gasRecords / closeRem / leakTest) or a statusLogId", async () => {
    await deny(updateDoc(J(as("supTechA"), "jSupP"), fw("supTechA", { readings: { a: 1 } })));
    await deny(updateDoc(J(as("supTechA"), "jSupP"), fw("supTechA", { tasks: [] })));
    await deny(updateDoc(J(as("supTechA"), "jSupP"), fw("supTechA", { gasRecords: true })));
    await deny(updateDoc(J(as("supTechA"), "jSupP"), fw("supTechA", { closeRem: { r1: { done: true } } })));
    await deny(updateDoc(J(as("supTechA"), "jSupP"), fw("supTechA", { leakTest: { status: "pass" } })));
    await deny(updateDoc(J(as("supTechA"), "jSupP"), fw("supTechA", { statusLogId: "x1" })));
  });
  test("refused: the owner's own Forward plus an office field; an owner Forward of a job in review", async () => {
    await deny(updateDoc(J(as("ownerA"), "jSupP"), fw("ownerA", { priority: "high" })));
    await seed(`${A}/jobs/jRvP`, Object.assign({}, SEED[`${A}/jobs/jSupP`], { refNumber: "JOB-1043", status: "completion_review" }));
    await deny(updateDoc(J(as("ownerA"), "jRvP"), fw("ownerA")));
  });
  test("refused: a reassign that reuses the old forwarded record AND adds field work", async () => {
    await seed(`${A}/jobs/jRe`, job({ refNumber: "JOB-1044", status: "working", paused: { at: iso(-H), byId: "techA", schedAt: null },
      forwarded: { byId: "techA", toId: "tech2A", fromId: "techA", at: iso(-48 * H), op: "old" } }));
    await deny(updateDoc(J(as("techA"), "jRe"), { technicianId: "tech2A", lastTechId: "techA", readings: { a: 1 } }));
  });
  test("refused: a Forward that also moves paused.at; a Forward to the job's named supervisor", async () => {
    await deny(updateDoc(J(as("supTechA"), "jSupP"), fw("supTechA", { paused: Object.assign(pz(), { at: iso(0) }) })));
    await deny(updateDoc(J(as("tech2A"), "jSupP"), { technicianId: "supTechA", lastTechId: "tech2A", paused: pz(),
      forwarded: { byId: "tech2A", toId: "supTechA", fromId: "tech2A", at: iso(0), op: "f5" } }));
  });
  test("refused (S8b S4): a Forward whose forwarded.at is not now (5 minutes for the phone clock) or names another sender", async () => {
    const at = (v) => { const x = fw("supTechA"); x.forwarded = Object.assign({}, x.forwarded, { at: v }); return x; };
    await deny(updateDoc(J(as("supTechA"), "jSupP"), at("2099-01-01T00:00:00.000Z")));
    await deny(updateDoc(J(as("supTechA"), "jSupP"), at(iso(-6 * 60000))));
    await deny(updateDoc(J(as("supTechA"), "jSupP"), at(iso(6 * 60000))));
    await deny(updateDoc(J(as("supTechA"), "jSupP"), at("yesterday")));
    await deny(updateDoc(J(as("supTechA"), "jSupP"), at(null)));
    await deny(updateDoc(J(as("supTechA"), "jSupP"), fw("tech2A")));
    await deny(updateDoc(J(as("ownerA"), "jSupP"), at("2099-01-01T00:00:00.000Z")));   // office side (owner's own Forward)
    await assertSucceeds(updateDoc(J(as("supTechA"), "jSupP"), at(iso(-4 * 60000))));
  });
  test("refused: a Forward with a wrong lastTechId (not the technician it is taken from) or without it", async () => {
    await deny(updateDoc(J(as("supTechA"), "jSupP"), fw("supTechA", { lastTechId: "techA" })));
    const noLast = fw("supTechA"); delete noLast.lastTechId;
    await deny(updateDoc(J(as("supTechA"), "jSupP"), noLast));
  });
  test("allowed: the real Forward with its unsent-work doc in the same batch (named supervisor); the owner's own Forward", async () => {
    const db = as("supTechA"); const b = writeBatch(db);
    b.update(J(db, "jSupP"), fw("supTechA"));
    b.set(U(db, "jSupP", "supTechA__dev_s1"), UREC("supTechA", "dev_s1"));
    await assertSucceeds(b.commit());
    await seed(`${A}/jobs/jSupP`, SEED[`${A}/jobs/jSupP`]);
    await assertSucceeds(updateDoc(J(as("ownerA"), "jSupP"), fw("ownerA")));
  });
});

// COST GUARD (review round 4 (c)): the HEAVIEST real app write of each update route, one test each. Firestore stops a
// request after 1000 expressions; a later step (S4 ...) that makes one of these routes too costly fails HERE.
// Measured margin (extra expressions added before the write fails), round 5: status ~120, accept ~300, open chain
// ~200, Forward ~140 (with its unsent-work doc in the same batch; ~200 in round 4 without it), cancel flow ~175.
// S8b fix round 1 (forwarded.at = now, paused.byId = me on a new pause), in pad units (a function of ten "1 == 1"):
// Forward 1 unit spare (before: 2), Forward of a project job + card 3 (before: 4), new pause 5 (unchanged).
describe("COST GUARD: heaviest real app write per route stays under the 1000-expression limit", () => {
  // Worst case (S-auth): every member of company A was signed out once before (signOutAt older than the sign-in), so
  // authFresh takes its dearer branch on every member read (review of 5363019).
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore(); const s = await getDocs(collection(db, `${A}/members`));
      for (const d of s.docs) await updateDoc(d.ref, { signOutAt: String(Math.floor(Date.now() / 1000) - 3600) });
    });
  });
  test("COST GUARD status route: the office closes a paused unassigned job at once (H7, 02-office-cancel.js:221-231)", async () => {
    await seed(`${A}/jobs/jUn`, job({ refNumber: "JOB-1004", technicianId: null, status: "en_route", paused: { at: iso(-H) } }));
    await assertSucceeds(stepAs("dispA", "jUn", "en_route", { status: "completed", closedAt: iso(0), paused: null, lastPause: { at: iso(-H) },
      canceled: { office: true, op: "nz", byId: "dispA", at: iso(0), status: "en_route", techId: null, state: "closed", ack: null, leave: {}, serverAt: serverTimestamp() } }));
  });
  test("COST GUARD accept route: the Team Leader accepts the cancel request on a paused job (01-tasks-work-done.js:494-508)", async () => {
    await seed(`${A}/jobs/jH`, job({ refNumber: "JOB-1030", status: "working", supervisorId: "supTechA", leakHistory: [{ r: 1 }], closeRem: { r1: { done: true } },
      cancelReq: Q, cancelReqHist: [{ op: "q0" }], paused: { at: iso(-H), byId: "techA", schedAt: null } }));
    await assertSucceeds(stepAs("supA", "jH", "working", Object.assign(accept("supA"), { paused: null, lastPause: { at: iso(-H), clearedWhy: "canceled" } })));
  });
  test("COST GUARD open-chain route: the owner reassigns to another team + supervisor + a cancel request (job form)", async () => {
    await assertSucceeds(updateDoc(J(as("ownerA"), "jWork"), { technicianId: "techB", lastTechId: "techA", teamId: "t2", supervisorId: "supTechA",
      cancelReq: { op: "qq", byId: "ownerA", status: "open" }, cancelReqHist: [] }));
  });
  test("COST GUARD Forward: the technician forwards to a technician of another team, with unsent work (08-pause-resume.js:466-469)", async () => {
    const db = as("techA"); const b = writeBatch(db);
    b.update(J(db, "jPaused"), { technicianId: "techB", lastTechId: "techA", teamId: "t2",
      paused: Object.assign({}, SEED[`${A}/jobs/jPaused`].paused, { handAt: iso(0) }),
      forwarded: { by: "Tariq", byId: "techA", toId: "techB", to: "Ben", at: iso(0), op: "f2", fromId: "techA", note: "" } });
    b.set(U(db, "jPaused", "techA__dev_a1"), UREC("techA", "dev_a1", { what: ["readings", "leak test", "tasks", "gas records", "red tag", "photos"] }));
    await assertSucceeds(b.commit());
  });
  test("COST GUARD cancel-flow route: the office confirms for a turned-off technician (02-office-cancel.js)", async () => {
    await assertSucceeds(stepAs("dispA", "jOcxOff", "assigned", { status: "completed", closedAt: iso(0), paused: null,
      canceled: Object.assign({}, SEED[`${A}/jobs/jOcxOff`].canceled, { state: "closed", ack: { byId: "dispA", noWork: true, forTech: true } }) }));
  });
});

describe("Round 3: the cheaper Forward check keeps its limits", () => {
  const pz = { at: iso(-H), by: "X", reason: "parts", schedAt: null };
  test("refused: a Solo forwards his paused job; a Forward of an 'assigned' job that still has a pause map", async () => {
    await seed(`${A}/jobs/jSoloP`, job({ refNumber: "JOB-1040", technicianId: "soloA", teamId: null, status: "working", paused: Object.assign({}, pz, { byId: "soloA" }) }));
    await deny(updateDoc(J(as("soloA"), "jSoloP"), { technicianId: "techA", lastTechId: "soloA",
      forwarded: { byId: "soloA", toId: "techA", fromId: "soloA", at: iso(0), op: "f9" } }));
    await seed(`${A}/jobs/jAsgP`, job({ refNumber: "JOB-1041", status: "assigned", paused: Object.assign({}, pz, { byId: "techA" }) }));
    await deny(updateDoc(J(as("techA"), "jAsgP"), { technicianId: "tech2A", lastTechId: "techA",
      forwarded: { byId: "techA", toId: "tech2A", fromId: "techA", at: iso(0), op: "f9" } }));
  });
  test("allowed: the same Forward by a technician on a paused working job", async () => {
    await seed(`${A}/jobs/jAsgP`, job({ refNumber: "JOB-1041", status: "working", paused: Object.assign({}, pz, { byId: "techA" }) }));
    await assertSucceeds(updateDoc(J(as("techA"), "jAsgP"), { technicianId: "tech2A", lastTechId: "techA",
      forwarded: { byId: "techA", toId: "tech2A", fromId: "techA", at: iso(0), op: "f9" } }));
  });
});

// Review round 5 (probes zprobe5 S4, S8-S11, S14).
describe("Round 5: unsent-work marks are their own docs (S8, S9, S9c, S10)", () => {
  const other = () => seed(`${A}/jobs/jPaused/unsent/tech2A__dev_b`, { byId: "tech2A", by: "Tom", dev: "dev_b", at: Timestamp.now(), what: ["x"] });
  const mine = (id) => seed(`${A}/jobs/${id}/unsent/techA__dev_a`, { byId: "techA", by: "Tariq", dev: "dev_a", at: Timestamp.now(), what: ["x"] });
  test("refused (S8, S9, S9c, S10): unsentOn is no longer a job field (add, wipe, with a Forward, on a job in review)", async () => {
    await deny(updateDoc(J(as("techA"), "jPaused"), { unsentOn: { "tech2A__d1": { byId: "tech2A", what: ["fake"] } } }));
    await seed(`${A}/jobs/jU`, job({ refNumber: "JOB-1050", status: "working", unsentOn: { "tech2A__d1": { byId: "tech2A", what: ["x"] } } }));
    await deny(updateDoc(J(as("techA"), "jU"), { unsentOn: null }));
    await deny(updateDoc(J(as("ownerA"), "jU"), { unsentOn: null }));
    await seed(`${A}/jobs/jRv`, job({ refNumber: "JOB-1051", status: "completion_review", unsentOn: { "techA__d1": { byId: "techA" } } }));
    await deny(updateDoc(J(as("techA"), "jRv"), { unsentOn: null }));
    await deny(updateDoc(J(as("techA"), "jPaused"), { technicianId: "tech2A", lastTechId: "techA",
      paused: Object.assign({}, SEED[`${A}/jobs/jPaused`].paused, { handAt: iso(0) }), forwarded: { byId: "techA", toId: "tech2A", fromId: "techA", at: iso(0) }, unsentOn: { "x__y": { byId: "ownerA" } } }));
  });
  test("refused (S8, S9): a doc for someone else; deleting or changing someone else's doc", async () => {
    await deny(setDoc(U(as("techA"), "jPaused", "tech2A__dev_b"), UREC("tech2A", "dev_b")));
    await deny(setDoc(U(as("techA"), "jPaused", "tech2A__dev_b"), UREC("techA", "dev_b")));
    await other();
    await deny(deleteDoc(U(as("techA"), "jPaused", "tech2A__dev_b")));
    await deny(setDoc(U(as("techA"), "jPaused", "tech2A__dev_b"), UREC("tech2A", "dev_b", { what: [] })));
  });
  test("refused: bad shape (id / dev mismatch, phone time, extra key, missing key, 7 or non-text items, long name)", async () => {
    const t = (eid, rec) => deny(setDoc(U(as("techA"), "jPaused", eid), rec));
    await t("techA__dev_x", UREC("techA", "dev_a"));
    await t("techA__dev_a", UREC("tech2A", "dev_a"));
    await t("techA__dev_a", UREC("techA", "dev_a", { at: iso(0) }));
    await t("techA__dev_a", UREC("techA", "dev_a", { note: "x" }));
    const r = UREC("techA", "dev_a"); delete r.what; await t("techA__dev_a", r);
    await t("techA__dev_a", UREC("techA", "dev_a", { what: ["1", "2", "3", "4", "5", "6", "7"] }));
    await t("techA__dev_a", UREC("techA", "dev_a", { what: ["ok", 5] }));
    await t("techA__dev_a", UREC("techA", "dev_a", { what: "readings" }));
    await t("techA__dev_a", UREC("techA", "dev_a", { by: "x".repeat(101) }));
    await t("techA__dev a", UREC("techA", "dev a"));
  });
  test("refused: a person not (or no longer) on the job writes his own doc; the accountant; a Solo on another's job", async () => {
    await deny(setDoc(U(as("tech2A"), "jA", "tech2A__dev_b"), UREC("tech2A", "dev_b")));
    await deny(setDoc(U(as("acctA"), "jA", "acctA__dev_c"), UREC("acctA", "dev_c")));
    await deny(setDoc(U(as("soloA"), "jA", "soloA__dev_c"), UREC("soloA", "dev_c")));
    await mine("jOther");
    await deny(setDoc(U(as("techA"), "jOther", "techA__dev_a"), UREC("techA", "dev_a", { what: [] })));
  });
  test("allowed: the technician and the named supervisor write their own doc; update it while on the job", async () => {
    await assertSucceeds(setDoc(U(as("techA"), "jPaused", "techA__dev_a"), UREC("techA", "dev_a")));
    await assertSucceeds(setDoc(U(as("techA"), "jPaused", "techA__dev_a"), UREC("techA", "dev_a", { what: ["readings", "tasks"] })));
    await assertSucceeds(setDoc(U(as("supTechA"), "jSupP", "supTechA__dev_s"), UREC("supTechA", "dev_s")));
    await assertSucceeds(setDoc(U(as("soloA"), "jSolo", "soloA__dev_c"), UREC("soloA", "dev_c")));
  });
  test("delete: allowed for the writer (also after he left the job) and the office in scope / owner (Mark as lost)", async () => {
    await mine("jOther");
    await assertSucceeds(deleteDoc(U(as("techA"), "jOther", "techA__dev_a")));
    await other();
    await assertSucceeds(deleteDoc(U(as("dispA"), "jPaused", "tech2A__dev_b")));
    await other();
    await assertSucceeds(deleteDoc(U(as("supA"), "jPaused", "tech2A__dev_b")));
    await other();
    await assertSucceeds(deleteDoc(U(as("ownerA"), "jPaused", "tech2A__dev_b")));
  });
  test("delete refused: office out of scope, the accountant, another technician, the office on a closed job", async () => {
    await other();
    await deny(deleteDoc(U(as("dispOther"), "jPaused", "tech2A__dev_b")));
    await deny(deleteDoc(U(as("acctA"), "jPaused", "tech2A__dev_b")));
    await deny(deleteDoc(U(as("supTechA"), "jPaused", "tech2A__dev_b")));
    await seed(`${A}/jobs/jDone`, job({ refNumber: "JOB-1052", status: "completed" }));
    await seed(`${A}/jobs/jDone/unsent/tech2A__dev_b`, { byId: "tech2A", by: "Tom", dev: "dev_b", at: Timestamp.now(), what: [] });
    await deny(deleteDoc(U(as("dispA"), "jDone", "tech2A__dev_b")));
  });
  test("read: whoever may read the job (technician on it, office in scope, accountant); refused for others", async () => {
    await other();
    await assertSucceeds(getDoc(U(as("techA"), "jPaused", "tech2A__dev_b")));
    await assertSucceeds(getDocs(collection(as("dispA"), `${A}/jobs/jPaused/unsent`)));
    await assertSucceeds(getDoc(U(as("acctA"), "jPaused", "tech2A__dev_b")));
    await deny(getDoc(U(as("tech2A"), "jPaused", "tech2A__dev_b")));
    await deny(getDocs(collection(as("dispOther"), `${A}/jobs/jPaused/unsent`)));
  });
});

describe("Round 5: every Forward record names me, the old and the new technician (S11, S14); S4 reuse in review", () => {
  test("refused (S11): the owner writes a Forward record that names the technician as sender", async () => {
    await deny(updateDoc(J(as("ownerA"), "jPaused"), { technicianId: "tech2A", lastTechId: "techA",
      forwarded: { byId: "techA", toId: "tech2A", fromId: "techA", at: iso(0) } }));
  });
  test("refused (S14): a Forward record with no reassign; wrong from / to on the office side", async () => {
    await deny(updateDoc(J(as("ownerA"), "jPaused"), { forwarded: { byId: "techA", toId: "x", at: iso(0) } }));
    await deny(updateDoc(J(as("ownerA"), "jPaused"), { forwarded: { byId: "ownerA", toId: "techA", fromId: "techA", at: iso(0) } }));
    await deny(updateDoc(J(as("supA"), "jPaused"), { technicianId: "tech2A", lastTechId: "techA", forwarded: { byId: "supA", toId: "tech2A", fromId: "tech2A", at: iso(0) } }));
    await deny(updateDoc(J(as("supA"), "jPaused"), { technicianId: "tech2A", lastTechId: "techA", forwarded: { byId: "supA", toId: "techB", fromId: "techA", at: iso(0) } }));
  });
  test("allowed: the Team Leader's own correct Forward record", async () => {
    await assertSucceeds(updateDoc(J(as("supA"), "jPaused"), { technicianId: "tech2A", lastTechId: "techA",
      paused: Object.assign({}, SEED[`${A}/jobs/jPaused`].paused, { handAt: iso(0) }), forwarded: { byId: "supA", toId: "tech2A", fromId: "techA", at: iso(0) } }));
  });
  test("refused (S4): a reassign that reuses the old forwarded record on a job in review with a paused map", async () => {
    await seed(`${A}/jobs/jPaused`, Object.assign({}, SEED[`${A}/jobs/jPaused`], { status: "completion_review",
      forwarded: { by: "Tariq", byId: "techA", toId: "tech2A", fromId: "techA", at: iso(-H), op: "old" } }));
    await deny(updateDoc(J(as("techA"), "jPaused"), { technicianId: "tech2A", lastTechId: "techA" }));
  });
});

// Review round 6 (probes zprobe6 U16, U13b).
describe("Round 6 U16: only the office writes the 'Mark as lost' record (unsentLostLast), as itself", () => {
  const lost = (by, extra) => Object.assign({ key: "tech2A__dev_b", at: Timestamp.now(), byId: by, markedAt: iso(0) }, extra || {});
  test("refused (U16): a technician / named supervisor writes unsentLostLast (fake 'marked by the owner', or as himself)", async () => {
    await deny(updateDoc(J(as("techA"), "jPaused"), { unsentLostLast: { key: "x", byId: "ownerA" } }));
    await deny(updateDoc(J(as("techA"), "jPaused"), { unsentLostLast: lost("techA") }));
    await deny(updateDoc(J(as("supTechA"), "jSupP"), { unsentLostLast: lost("supTechA") }));
  });
  test("refused: the office writes it in another name, with a bad shape, or out of scope", async () => {
    await deny(updateDoc(J(as("dispA"), "jPaused"), { unsentLostLast: lost("ownerA") }));
    await deny(updateDoc(J(as("dispA"), "jPaused"), { unsentLostLast: lost("dispA", { reason: "x" }) }));
    await deny(updateDoc(J(as("dispA"), "jPaused"), { unsentLostLast: lost("dispA", { key: "nokey" }) }));
    await deny(updateDoc(J(as("dispA"), "jPaused"), { unsentLostLast: lost("dispA", { at: "yesterday" }) }));
    await deny(updateDoc(J(as("dispA"), "jPaused"), { unsentLostLast: lost("dispA", { markedAt: "now" }) }));
    await deny(updateDoc(J(as("dispA"), "jPaused"), { unsentLostLast: "lost" }));
    await deny(updateDoc(J(as("dispOther"), "jPaused"), { unsentLostLast: lost("dispOther") }));
  });
  test("allowed: Mark as lost by the dispatcher (doc delete + record in one batch); owner and Team Leader with at = null", async () => {
    await seed(`${A}/jobs/jPaused/unsent/tech2A__dev_b`, { byId: "tech2A", by: "Tom", dev: "dev_b", at: Timestamp.now(), what: ["x"] });
    const db = as("dispA"); const b = writeBatch(db);
    b.delete(U(db, "jPaused", "tech2A__dev_b"));
    b.update(J(db, "jPaused"), { unsentLostLast: lost("dispA") });
    await assertSucceeds(b.commit());
    await assertSucceeds(updateDoc(J(as("ownerA"), "jPaused"), { unsentLostLast: lost("ownerA", { at: null }) }));
    await assertSucceeds(updateDoc(J(as("supA"), "jPaused"), { unsentLostLast: lost("supA", { at: null }) }));
  });
});

describe("Round 6 U13b: no new unsent mark on a closed or office-canceled job (own delete still allowed)", () => {
  test("refused (U13b): the technician writes / updates his own mark on a completed or an office-canceled job", async () => {
    await seed(`${A}/jobs/jClosed`, job({ refNumber: "JOB-1060", status: "completed" }));
    await deny(setDoc(U(as("techA"), "jClosed", "techA__d2"), UREC("techA", "d2")));
    await seed(`${A}/jobs/jClosed/unsent/techA__d2`, { byId: "techA", by: "T", dev: "d2", at: Timestamp.now(), what: ["x"] });
    await deny(setDoc(U(as("techA"), "jClosed", "techA__d2"), UREC("techA", "d2", { what: [] })));
    await deny(setDoc(U(as("techA"), "jOcx", "techA__d2"), UREC("techA", "d2")));
  });
  test("allowed: his own delete on the closed job; a mark on an open job and on a job with an on-site cancel in review", async () => {
    await seed(`${A}/jobs/jClosed`, job({ refNumber: "JOB-1060", status: "completed" }));
    await seed(`${A}/jobs/jClosed/unsent/techA__d2`, { byId: "techA", by: "T", dev: "d2", at: Timestamp.now(), what: ["x"] });
    await assertSucceeds(deleteDoc(U(as("techA"), "jClosed", "techA__d2")));
    await assertSucceeds(setDoc(U(as("techA"), "jA", "techA__d2"), UREC("techA", "d2")));
    await assertSucceeds(setDoc(U(as("techA"), "jCx", "techA__d2"), UREC("techA", "d2")));
  });
});
