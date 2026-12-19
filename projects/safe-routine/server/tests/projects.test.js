// Step S4 tests: projects (companies/{cid}/projects/{pid}), project cards (companies/{cid}/projectCards/{pid}) and the SR8
// job hooks (20-jobs.rules jobs_projectHookOk / jobs_projectMoveHookOk -> 30-projects.rules).
// SR2, SR3, SR8, SR9, SR10 (who part), plus the project write rules derived from the app (src/js/12-projects.js,
// src/js/12c-project-actions.js). Every rule has at least one "allowed" and one "refused" case.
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
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where, writeBatch, serverTimestamp,
} = require("firebase/firestore");

const PROJECT = "demo-saferoutine-projects";
const EMU = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
let env;

const H = 3600000;
const iso = (ms) => new Date(Date.now() + (ms || 0)).toISOString();
const A = "companies/A";

// A job like the app writes it (same base as tests/jobs.test.js).
const job = (extra) => Object.assign({
  refNumber: "JOB-1001", status: "assigned", customerId: "c1", siteShort: "Elm St, London", scheduledAt: iso(10 * H),
  tz: "America/Toronto", createdAt: iso(-24 * H), createdBy: "Olga", createdById: "ownerA", technicianId: "techA",
  teamId: "t1", priority: "normal", requiredTrade: "hvac", jobType: "repair", leakTest: { status: "not_set" },
}, extra || {});
// A project like "New project" writes it (12-projects.js:299-300).
const proj = (extra) => Object.assign({
  name: "Maple Condos", customerId: "c1", siteAddress: null, status: "open", active: true, billing: "project",
  billingAt: null, billingBy: null, billingById: null, notes: "Price agreed", teamId: "t1", createdAt: iso(-48 * H),
  createdBy: "Olga", createdById: "ownerA", closedAt: null, closedBy: null, closedById: null,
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
  "companies/A/members/techB": { name: "Ben", role: "technician", active: true },
  "companies/A/members/acctA": { name: "Ann", role: "accountant", active: true },
  "companies/A/members/soloA": { name: "Sol", role: "solo", active: true },
  "companies/A/members/offDispA": { name: "Off", role: "dispatcher", active: false },
  // Owner working in his extra role "technician" (SR15): no owner powers now.
  "companies/A/members/ownerTechA": { name: "Otto", role: "owner", roles: ["technician"], activeRole: "technician", active: true },
  "companies/A/teams/t1": { name: "North", managerIds: ["dispA", "supA", "offDispA"], memberIds: ["techA", "tech2A", "supTechA"], active: true },
  "companies/A/teams/t2": { name: "South", managerIds: ["dispOther"], memberIds: ["techB"], active: true },
  "companies/A/customers/c1": { name: "Maple Condo Corp" },
  "companies/A/customers/c2": { name: "Jane Doe" },
  "companies/A/counters/jobNumber": { next: 1005 },
  "companies/A/projects/pOpen": proj(),
  "companies/A/projectCards/pOpen": { name: "Maple Condos", techIds: ["techA"], lastJobId: "jA" },
  "companies/A/projects/pClosed": proj({ name: "Done Tower", status: "closed", closedAt: iso(-H), closedBy: "Olga", closedById: "ownerA" }),
  "companies/A/projects/pInact": proj({ name: "Paused Site", active: false, inactiveAt: iso(-H), inactiveById: "ownerA", inactiveReason: "on hold" }),
  "companies/A/projects/pNoTeam": proj({ name: "Loose Units", teamId: null, createdById: "dispA", createdBy: "Dina" }),
  "companies/A/projects/pSolo": proj({ name: "Sol's Duplex", teamId: null, createdById: "soloA", createdBy: "Sol" }),
  "companies/A/projects/pT2": proj({ name: "South Block", teamId: "t2", createdById: "dispOther" }),
  // Reopened by a dispatcher, not seen yet by the owner (D7).
  "companies/A/projects/pReop": proj({ name: "Reopened", reopenedAt: iso(-H), reopenedBy: "Dina", reopenedById: "dispA",
    reopenReason: "two more units", reopenRole: "dispatcher", reopenSeenAt: null, reopenSeenById: null }),
  "companies/A/jobs/jA": job({ projectId: "pOpen" }),
  "companies/A/jobs/jFree": job({ refNumber: "JOB-1002" }),
  "companies/A/jobs/jFreeC2": job({ refNumber: "JOB-1003", customerId: "c2" }),
  "companies/A/jobs/jInInact": job({ refNumber: "JOB-1004", projectId: "pInact" }),
  "companies/A/jobs/jInClosed": job({ refNumber: "JOB-1006", projectId: "pClosed" }),
  "companies/B/members/ownerB": { name: "Bob", role: "owner", active: true },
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
after(async () => { if (env) await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [p, data] of Object.entries(SEED)) await setDoc(doc(db, p), data);
  });
});

const as = (uid) => env.authenticatedContext(uid, { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore();
// Every "refused" test must be refused by a RULE, never by Firestore's 1000-expression limit (see tests/jobs.test.js).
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
const PR = (db, id) => doc(db, `${A}/projects/${id}`);
const CARD = (db, id) => doc(db, `${A}/projectCards/${id}`);
const J = (db, id) => doc(db, `${A}/jobs/${id}`);

// A new job + the counter step (SR6) + optionally the project card, in one batch. n = the counter's next number.
function createJob(uid, id, data, card) {
  const db = as(uid);
  const b = writeBatch(db);
  b.set(J(db, id), Object.assign(job({ refNumber: "JOB-1005", createdById: uid }), data || {}));
  b.set(doc(db, `${A}/counters/jobNumber`), { next: 1006, updatedAt: serverTimestamp(), lastJobId: id });
  if (card) b.set(CARD(db, card.pid), card.data);
  return b.commit();
}
// A job write + a card write in one batch.
function jobAndCard(uid, jobId, patch, pid, cardData) {
  const db = as(uid);
  const b = writeBatch(db);
  b.update(J(db, jobId), patch);
  if (pid) b.set(CARD(db, pid), cardData);
  return b.commit();
}
const newProj = (uid, id, extra) => setDoc(PR(as(uid), id), proj(Object.assign({ createdById: uid, createdAt: iso() }, extra || {})));

describe("SR3 who reads a project", () => {
  test("allowed: owner and accountant (notes included) read any project", async () => {
    await assertSucceeds(getDoc(PR(as("ownerA"), "pT2")));
    await assertSucceeds(getDoc(PR(as("acctA"), "pOpen")));
  });
  test("allowed: dispatcher / Team Leader read a project of their team; dispatcher his own no-team project; Solo own", async () => {
    await assertSucceeds(getDoc(PR(as("dispA"), "pOpen")));
    await assertSucceeds(getDoc(PR(as("supA"), "pOpen")));
    await assertSucceeds(getDoc(PR(as("dispA"), "pNoTeam")));
    await assertSucceeds(getDoc(PR(as("soloA"), "pSolo")));
  });
  test("refused: a technician reads a project (also one holding his job); the owner in his technician role", async () => {
    await deny(getDoc(PR(as("techA"), "pOpen")));
    await deny(getDoc(PR(as("ownerTechA"), "pOpen")));
    await deny(getDocs(query(collection(as("techA"), `${A}/projects`), where("teamId", "==", "t1"))));
  });
  test("refused: another team's dispatcher; Solo reads a company project; a turned-off dispatcher; other company", async () => {
    await deny(getDoc(PR(as("dispOther"), "pOpen")));
    await deny(getDoc(PR(as("soloA"), "pOpen")));
    await deny(getDoc(PR(as("offDispA"), "pOpen")));
    await deny(getDoc(PR(as("ownerB"), "pOpen")));
  });
  test("no-team project: company rule 'team' -> other dispatcher refused; rule 'office' -> allowed, but never a Solo's project", async () => {
    await deny(getDoc(PR(as("dispOther"), "pNoTeam")));
    await seed(`${A}/config/main`, { companyName: "Company A", companyRules: { unassigned: "office" } });
    await assertSucceeds(getDoc(PR(as("dispOther"), "pNoTeam")));
    await deny(getDoc(PR(as("dispOther"), "pSolo")));
  });
  test("list: dispatcher lists his team's projects (where teamId == t1); refused: lists all", async () => {
    await assertSucceeds(getDocs(query(collection(as("dispA"), `${A}/projects`), where("teamId", "==", "t1"))));
    await deny(getDocs(collection(as("dispA"), `${A}/projects`)));
    await assertSucceeds(getDocs(collection(as("ownerA"), `${A}/projects`)));
  });
});

describe("SR2 project cards: a technician gets only {name} of projects holding his jobs", () => {
  test("allowed: the technician on the card reads it and lists his cards", async () => {
    await assertSucceeds(getDoc(CARD(as("techA"), "pOpen")));
    await assertSucceeds(getDocs(query(collection(as("techA"), `${A}/projectCards`), where("techIds", "array-contains", "techA"))));
  });
  test("refused: a technician not on the card reads it or lists all cards", async () => {
    await deny(getDoc(CARD(as("tech2A"), "pOpen")));
    await deny(getDocs(collection(as("techA"), `${A}/projectCards`)));
  });
  test("allowed (D4): reassign a project job and add the new technician to the card in the same batch", async () => {
    await assertSucceeds(jobAndCard("dispA", "jA", { technicianId: "tech2A", lastTechId: "techA" }, "pOpen",
      { name: "Maple Condos", techIds: ["techA", "tech2A"], lastJobId: "jA" }));
    await assertSucceeds(getDoc(CARD(as("tech2A"), "pOpen")));
  });
  test("refused: add a technician who is on no job of the project, or name a job of another project", async () => {
    await deny(setDoc(CARD(as("dispA"), "pOpen"), { name: "Maple Condos", techIds: ["techA", "tech2A"], lastJobId: "jA" }));
    await deny(setDoc(CARD(as("techA"), "pOpen"), { name: "Maple Condos", techIds: ["techA", "tech2A"], lastJobId: "jFree" }));
    await deny(setDoc(CARD(as("dispA"), "pOpen"), { name: "Maple Condos", techIds: ["techA", "tech2A"] }));
    // A job that is NOT new and did not change in this batch: only a project editor may add its people (repair).
    await seed(`${A}/projectCards/pOpen`, { name: "Maple Condos", techIds: [], lastJobId: "jA" });
    await deny(setDoc(CARD(as("techA"), "pOpen"), { name: "Maple Condos", techIds: ["techA"], lastJobId: "jA" }));
    await assertSucceeds(setDoc(CARD(as("ownerA"), "pOpen"), { name: "Maple Condos", techIds: ["techA"], lastJobId: "jA" }));
  });
  test("refused: card name not the project's name; extra fields; other company; add + remove in one write", async () => {
    await deny(setDoc(CARD(as("ownerA"), "pOpen"), { name: "Other", techIds: ["techA"] }));
    await deny(setDoc(CARD(as("ownerA"), "pOpen"), { name: "Maple Condos", techIds: ["techA"], notes: "x" }));
    await deny(setDoc(doc(as("ownerB"), `${A}/projectCards/pOpen`), { name: "Maple Condos", techIds: [] }));
    await deny(jobAndCard("dispA", "jA", { technicianId: "tech2A", lastTechId: "techA" }, "pOpen",
      { name: "Maple Condos", techIds: ["tech2A"], lastJobId: "jA" }));
  });
  test("remove: the project editor removes anyone, a person removes himself; refused: a technician removes another", async () => {
    await seed(`${A}/projectCards/pOpen`, { name: "Maple Condos", techIds: ["techA", "tech2A"], lastJobId: "jA" });
    await deny(updateDoc(CARD(as("techA"), "pOpen"), { techIds: ["techA"] }));
    await assertSucceeds(updateDoc(CARD(as("techA"), "pOpen"), { techIds: ["tech2A"] }));
    await assertSucceeds(updateDoc(CARD(as("dispA"), "pOpen"), { techIds: [] }));
  });
  test("refused: delete a card (even the owner)", async () => {
    await deny(deleteDoc(CARD(as("ownerA"), "pOpen")));
  });
});

describe("Create a project (Q1)", () => {
  test("allowed: owner (any team), dispatcher (his team or no team), Team Leader (his team), Solo (no team)", async () => {
    await assertSucceeds(newProj("ownerA", "pn1", { teamId: "t2" }));
    await assertSucceeds(newProj("dispA", "pn2"));
    await assertSucceeds(newProj("dispA", "pn3", { teamId: null }));
    await assertSucceeds(newProj("supA", "pn4"));
    await assertSucceeds(newProj("soloA", "pn5", { teamId: null }));
  });
  test("refused: technician / accountant create; dispatcher for another team; Solo with a team; owner with a missing team", async () => {
    await deny(newProj("techA", "pn1"));
    await deny(newProj("acctA", "pn1", { teamId: null }));
    await deny(newProj("dispA", "pn1", { teamId: "t2" }));
    await deny(newProj("soloA", "pn1"));
    await deny(newProj("ownerA", "pn1", { teamId: "tX" }));
  });
  test("refused: not open / inactive / billing 'job' / closed fields / someone else's createdById / unknown customer / extra field / no name", async () => {
    await deny(newProj("ownerA", "pn1", { status: "closed" }));
    await deny(newProj("ownerA", "pn1", { active: false }));
    await deny(newProj("ownerA", "pn1", { billing: "job" }));
    await deny(newProj("ownerA", "pn1", { closedById: "ownerA" }));
    await deny(setDoc(PR(as("ownerA"), "pn1"), proj({ createdById: "dispA", createdAt: iso() })));
    await deny(newProj("ownerA", "pn1", { customerId: "cX" }));
    await deny(newProj("ownerA", "pn1", { reopenSeenAt: iso() }));
    await deny(newProj("ownerA", "pn1", { name: "" }));
  });
});

describe("Edit a project (name, site, team, notes)", () => {
  test("allowed: dispatcher edits notes; renames with the card name copied in the same batch; owner sets 'No team'", async () => {
    await assertSucceeds(updateDoc(PR(as("dispA"), "pOpen"), { notes: "New price" }));
    const db = as("dispA"); const b = writeBatch(db);
    b.update(PR(db, "pOpen"), { name: "Maple Condos II" });
    b.update(CARD(db, "pOpen"), { name: "Maple Condos II" });
    await assertSucceeds(b.commit());
    await assertSucceeds(updateDoc(PR(as("ownerA"), "pOpen"), { teamId: null }));
  });
  test("refused: rename without the card; dispatcher sets 'No team' or another team's id; another team's dispatcher edits", async () => {
    await deny(updateDoc(PR(as("dispA"), "pOpen"), { name: "Maple Condos II" }));
    await deny(updateDoc(PR(as("dispA"), "pOpen"), { teamId: null }));
    await deny(updateDoc(PR(as("dispA"), "pOpen"), { teamId: "t2" }));
    await deny(updateDoc(PR(as("dispOther"), "pOpen"), { notes: "x" }));
  });
  test("refused: technician / accountant edit; edit a closed or inactive project; the paying customer; createdById", async () => {
    await deny(updateDoc(PR(as("techA"), "pOpen"), { notes: "x" }));
    await deny(updateDoc(PR(as("acctA"), "pOpen"), { notes: "x" }));
    await deny(updateDoc(PR(as("ownerA"), "pClosed"), { notes: "x" }));
    await deny(updateDoc(PR(as("ownerA"), "pInact"), { notes: "x" }));
    await deny(updateDoc(PR(as("ownerA"), "pOpen"), { customerId: "c2" }));
    await deny(updateDoc(PR(as("ownerA"), "pOpen"), { createdById: "dispA" }));
  });
  test("'Seeing is not editing': a dispatcher who sees a no-team project only by the company rule may not edit it", async () => {
    await seed(`${A}/config/main`, { companyName: "Company A", companyRules: { unassigned: "office" } });
    await assertSucceeds(getDoc(PR(as("dispOther"), "pNoTeam")));
    await deny(updateDoc(PR(as("dispOther"), "pNoTeam"), { notes: "x" }));
    await assertSucceeds(updateDoc(PR(as("dispA"), "pNoTeam"), { notes: "x" }));
  });
  test("refused: delete a project (owner Q3)", async () => {
    await deny(deleteDoc(PR(as("ownerA"), "pOpen")));
  });
});

describe("SR8 no new / moved job into a closed or inactive project", () => {
  const add2 = { pid: "pOpen", data: { name: "Maple Condos", techIds: ["techA", "tech2A"], lastJobId: "jN" } };
  // The card write that names the new job (S4 cost fix: every new project job writes the card in the same batch).
  const NAMES = { pOpen: "Maple Condos", pClosed: "Done Tower", pInact: "Paused Site", pNone: "None", pT2: "South Block", pSolo: "Sol's Duplex" };
  const cardOf = (pid, ids) => ({ pid, data: { name: NAMES[pid], techIds: ids, lastJobId: "jN" } });
  test("allowed: dispatcher creates a project job for a new technician with the card update in the same batch", async () => {
    await assertSucceeds(createJob("dispA", "jN", { projectId: "pOpen", technicianId: "tech2A" }, add2));
  });
  test("allowed: an unassigned unit (card written, nobody added); a job for a technician already on the card (card names the job)", async () => {
    await assertSucceeds(createJob("ownerA", "jN", { projectId: "pOpen", technicianId: null }, cardOf("pOpen", ["techA"])));
    await seed(`${A}/counters/jobNumber`, { next: 1005 });
    await assertSucceeds(createJob("ownerA", "jN2", { projectId: "pOpen" },
      { pid: "pOpen", data: { name: "Maple Condos", techIds: ["techA"], lastJobId: "jN2" } }));
  });
  test("refused (S4 cost fix): a new project job (even unassigned) needs the card in the same batch naming THIS job, even if he is on it", async () => {
    await deny(createJob("ownerA", "jN", { projectId: "pOpen" }));
    await deny(createJob("ownerA", "jN", { projectId: "pOpen", technicianId: null }));
    // The card names another (older) job: refused, the card checks did not run for jN.
    await deny(createJob("ownerA", "jN", { projectId: "pOpen" },
      { pid: "pOpen", data: { name: "Maple Condos", techIds: ["techA"], lastJobId: "jA" } }));
  });
  test("refused: the card-side SR8 checks for a new job (closed, inactive, other customer, card of another project)", async () => {
    await deny(createJob("ownerA", "jN", { projectId: "pClosed" },
      { pid: "pClosed", data: { name: "Done Tower", techIds: ["techA"], lastJobId: "jN" } }));
    await deny(createJob("ownerA", "jN", { projectId: "pInact" },
      { pid: "pInact", data: { name: "Paused Site", techIds: ["techA"], lastJobId: "jN" } }));
    await deny(createJob("ownerA", "jN", { projectId: "pOpen", customerId: "c2" },
      { pid: "pOpen", data: { name: "Maple Condos", techIds: ["techA"], lastJobId: "jN" } }));
  });
  test("refused: a card write whose new lastJobId is a job outside this project, or no job", async () => {
    await deny(setDoc(CARD(as("ownerA"), "pOpen"), { name: "Maple Condos", techIds: ["techA"], lastJobId: "jFree" }));
    await deny(setDoc(CARD(as("ownerA"), "pOpen"), { name: "Maple Condos", techIds: ["techA"], lastJobId: "jNone" }));
    await assertSucceeds(setDoc(CARD(as("ownerA"), "pOpen"), { name: "Maple Condos", techIds: ["techA"], lastJobId: "jA" }));
  });
  test("refused: a new job in a closed / inactive / missing project", async () => {
    await deny(createJob("ownerA", "jN", { projectId: "pClosed", technicianId: null }, cardOf("pClosed", [])));
    await deny(createJob("ownerA", "jN", { projectId: "pInact", technicianId: null }, cardOf("pInact", [])));
    await deny(createJob("ownerA", "jN", { projectId: "pNone", technicianId: null }, cardOf("pNone", [])));
  });
  test("refused: another customer than the project's; new technician without the card; card added but missing him", async () => {
    await deny(createJob("ownerA", "jN", { projectId: "pOpen", technicianId: null, customerId: "c2" }, cardOf("pOpen", ["techA"])));
    await deny(createJob("dispA", "jN", { projectId: "pOpen", technicianId: "tech2A" }));
    await deny(createJob("dispA", "jN", { projectId: "pOpen", technicianId: "tech2A", supervisorId: "supTechA" }, add2));
  });
  test("refused: a dispatcher adds a job to another team's project; the owner adds to a Solo's project", async () => {
    await deny(createJob("dispA", "jN", { projectId: "pT2", technicianId: null }, cardOf("pT2", [])));
    // Assigned job of HIS team into another team's project (the fast path needs the project in the job's team).
    await deny(createJob("dispA", "jN", { projectId: "pT2" }, { pid: "pT2", data: { name: "South Block", techIds: ["techA"], lastJobId: "jN" } }));
    await deny(createJob("ownerA", "jN", { projectId: "pSolo", technicianId: null, teamId: null }, cardOf("pSolo", [])));
  });
  test("allowed: Solo adds his own job to his own project (card in the same batch)", async () => {
    await assertSucceeds(createJob("soloA", "jN", { projectId: "pSolo", technicianId: "soloA", teamId: null },
      { pid: "pSolo", data: { name: "Sol's Duplex", techIds: ["soloA"], lastJobId: "jN" } }));
  });
  test("allowed: move a single job into an open project (same customer); with the customer switch (D1)", async () => {
    await assertSucceeds(updateDoc(J(as("dispA"), "jFree"), { projectId: "pOpen" }));
    await assertSucceeds(updateDoc(J(as("ownerA"), "jFreeC2"), { projectId: "pOpen", customerId: "c1" }));
  });
  test("refused: move into a closed / inactive project; into a project with another customer and no switch", async () => {
    await deny(updateDoc(J(as("ownerA"), "jFree"), { projectId: "pClosed" }));
    await deny(updateDoc(J(as("ownerA"), "jFree"), { projectId: "pInact" }));
    await deny(updateDoc(J(as("ownerA"), "jFreeC2"), { projectId: "pOpen" }));
  });
  test("refused: move a job into a project for a technician who is not on its card", async () => {
    await seed(`${A}/jobs/jFree`, job({ refNumber: "JOB-1002", technicianId: "tech2A" }));
    await deny(updateDoc(J(as("ownerA"), "jFree"), { projectId: "pOpen" }));
    await assertSucceeds(jobAndCard("ownerA", "jFree", { projectId: "pOpen" }, "pOpen",
      { name: "Maple Condos", techIds: ["techA", "tech2A"], lastJobId: "jFree" }));
  });
  test("D9: allowed: move a job OUT of an inactive project; refused: out of a closed project", async () => {
    await assertSucceeds(updateDoc(J(as("ownerA"), "jInInact"), { projectId: null }));
    await deny(updateDoc(J(as("ownerA"), "jInClosed"), { projectId: null }));
  });
  test("refused: move between projects when I may not edit the source (another team's project)", async () => {
    await seed(`${A}/jobs/jT2`, job({ refNumber: "JOB-1007", projectId: "pT2" }));
    await deny(updateDoc(J(as("dispA"), "jT2"), { projectId: "pOpen" }));
  });
  test("SR8 close part NOT BUILT: every close is refused (even the owner on a project with no open jobs)", async () => {
    await deny(updateDoc(PR(as("ownerA"), "pNoTeam"), { status: "closed", closedAt: iso(), closedBy: "Olga", closedById: "ownerA" }));
    await deny(updateDoc(PR(as("techA"), "pOpen"), { status: "closed", closedAt: iso(), closedBy: "T", closedById: "techA" }));
  });
});

describe("Reopen (Q4, D4) and SR9 'Seen'", () => {
  const reopen = (uid, role, extra) => Object.assign({ status: "open", closedAt: null, closedBy: null, closedById: null,
    reopenedAt: iso(), reopenedBy: "X", reopenedById: uid, reopenReason: "two more units", reopenRole: role,
    reopenSeenAt: null, reopenSeenById: null, lastOp: "op_abc12345" }, extra || {});
  test("allowed: owner and the team's dispatcher reopen with a reason; Solo his own", async () => {
    await assertSucceeds(updateDoc(PR(as("ownerA"), "pClosed"), reopen("ownerA", "owner")));
    await seed(`${A}/projects/pClosed`, SEED[`${A}/projects/pClosed`]);
    await assertSucceeds(updateDoc(PR(as("dispA"), "pClosed"), reopen("dispA", "dispatcher")));
    await seed(`${A}/projects/pSolo`, proj({ name: "Sol's Duplex", teamId: null, createdById: "soloA", status: "closed" }));
    await assertSucceeds(updateDoc(PR(as("soloA"), "pSolo"), reopen("soloA", "solo")));
  });
  test("refused: the Team Leader; no reason; wrong reopenRole; another team's dispatcher; a reopen that sets 'Seen'", async () => {
    await deny(updateDoc(PR(as("supA"), "pClosed"), reopen("supA", "supervisor")));
    await deny(updateDoc(PR(as("dispA"), "pClosed"), reopen("dispA", "dispatcher", { reopenReason: "" })));
    await deny(updateDoc(PR(as("dispA"), "pClosed"), reopen("dispA", "owner")));
    await deny(updateDoc(PR(as("dispOther"), "pClosed"), reopen("dispOther", "dispatcher")));
    await deny(updateDoc(PR(as("dispA"), "pClosed"), reopen("dispA", "dispatcher", { reopenSeenAt: iso(), reopenSeenById: "dispA" })));
  });
  test("SR9 allowed: the owner marks a dispatcher's reopen as seen", async () => {
    await assertSucceeds(updateDoc(PR(as("ownerA"), "pReop"), { reopenSeenAt: iso(), reopenSeenById: "ownerA", lastOp: "op_s1" }));
  });
  test("SR9 refused: dispatcher / accountant set reopenSeenAt; owner names someone else; no mark to see; owner in tech role", async () => {
    await deny(updateDoc(PR(as("dispA"), "pReop"), { reopenSeenAt: iso(), reopenSeenById: "dispA" }));
    await deny(updateDoc(PR(as("acctA"), "pReop"), { reopenSeenAt: iso(), reopenSeenById: "acctA" }));
    await deny(updateDoc(PR(as("ownerA"), "pReop"), { reopenSeenAt: iso(), reopenSeenById: "dispA" }));
    await deny(updateDoc(PR(as("ownerA"), "pOpen"), { reopenSeenAt: iso(), reopenSeenById: "ownerA" }));
    await deny(updateDoc(PR(as("ownerTechA"), "pReop"), { reopenSeenAt: iso(), reopenSeenById: "ownerTechA" }));
  });
});

describe("SR10 billing (who part; the lock once invoiced is Deferred)", () => {
  const bill = (uid, v) => ({ billing: v || "job", billingAt: iso(), billingBy: "X", billingById: uid, lastOp: "op_b1" });
  test("allowed: owner, accountant (any status, also a closed project), Solo on his own project", async () => {
    await assertSucceeds(updateDoc(PR(as("ownerA"), "pOpen"), bill("ownerA")));
    await assertSucceeds(updateDoc(PR(as("acctA"), "pClosed"), bill("acctA")));
    await assertSucceeds(updateDoc(PR(as("soloA"), "pSolo"), bill("soloA")));
  });
  test("refused: dispatcher, Team Leader, technician; Solo on a company project; bad value; someone else's billingById", async () => {
    await deny(updateDoc(PR(as("dispA"), "pOpen"), bill("dispA")));
    await deny(updateDoc(PR(as("supA"), "pOpen"), bill("supA")));
    await deny(updateDoc(PR(as("techA"), "pOpen"), bill("techA")));
    await deny(updateDoc(PR(as("soloA"), "pOpen"), bill("soloA")));
    await deny(updateDoc(PR(as("ownerA"), "pOpen"), bill("ownerA", "monthly")));
    await deny(updateDoc(PR(as("ownerA"), "pOpen"), bill("acctA")));
  });
  test("refused: billing changed together with another field (one action per write)", async () => {
    await deny(updateDoc(PR(as("ownerA"), "pOpen"), Object.assign(bill("ownerA"), { notes: "x" })));
  });
});

describe("Inactive / reactivate (Q3, D3)", () => {
  const off = (uid, extra) => Object.assign({ active: false, inactiveAt: iso(), inactiveBy: "X", inactiveById: uid, inactiveReason: "on hold" }, extra || {});
  const on = (uid, extra) => Object.assign({ active: true, reactivatedAt: iso(), reactivatedBy: "X", reactivatedById: uid, reactivateReason: "back" }, extra || {});
  test("allowed: the team's dispatcher makes an open project inactive; the owner reactivates", async () => {
    await assertSucceeds(updateDoc(PR(as("dispA"), "pOpen"), off("dispA")));
    await assertSucceeds(updateDoc(PR(as("ownerA"), "pInact"), on("ownerA")));
  });
  test("refused: no reason; a closed project; the accountant; another team's dispatcher; reactivate an active one", async () => {
    await deny(updateDoc(PR(as("dispA"), "pOpen"), off("dispA", { inactiveReason: "" })));
    await deny(updateDoc(PR(as("ownerA"), "pClosed"), off("ownerA")));
    await deny(updateDoc(PR(as("acctA"), "pOpen"), off("acctA")));
    await deny(updateDoc(PR(as("dispOther"), "pOpen"), off("dispOther")));
    await deny(updateDoc(PR(as("ownerA"), "pOpen"), on("ownerA")));
  });
});

// S4 fix round (review of bd32193, W1-W4).
describe("S4 fix round: W1 customer, W2 pjMoveOp, W3 new person on the card, W4 card writes", () => {
  const paused = () => ({ at: iso(-H), by: "Tariq", byId: "techA", reason: "parts", schedAt: null });
  const fwd = (to) => ({ technicianId: to, lastTechId: "techA",
    forwarded: { by: "Tariq", byId: "techA", toId: to, to: "X", at: iso(0), op: "f1", fromId: "techA" } });
  test("W1 refused: change the customer of a job in a project without a move (02-job-form-readings.js:232)", async () => {
    await deny(updateDoc(J(as("ownerA"), "jA"), { customerId: "c2" }));
    await deny(updateDoc(J(as("dispA"), "jA"), { customerId: "c2", priority: "high" }));
  });
  test("W1 allowed: the customer of a job in no project; the customer with a move (D1)", async () => {
    await assertSucceeds(updateDoc(J(as("ownerA"), "jFree"), { customerId: "c2" }));
    await assertSucceeds(updateDoc(J(as("ownerA"), "jFreeC2"), { projectId: "pOpen", customerId: "c1", pjMoveOp: "op_a1b2c3d4" }));
  });
  test("W2 allowed: the app's move patch {projectId, pjMoveOp} (12c-project-actions.js:360); move out with pjMoveOp", async () => {
    await assertSucceeds(updateDoc(J(as("dispA"), "jFree"), { projectId: "pOpen", pjMoveOp: "op_k3j4h5g6" }));
    await assertSucceeds(updateDoc(J(as("ownerA"), "jInInact"), { projectId: null, pjMoveOp: "op_z9y8x7w6" }));
  });
  test("W2 refused: pjMoveOp without a move; pjMoveOp not a string or too long; pjMoveOp on a new job", async () => {
    await deny(updateDoc(J(as("ownerA"), "jA"), { pjMoveOp: "op_k3j4h5g6" }));
    await deny(updateDoc(J(as("dispA"), "jFree"), { projectId: "pOpen", pjMoveOp: 7 }));
    await deny(updateDoc(J(as("dispA"), "jFree"), { projectId: "pOpen", pjMoveOp: "x".repeat(101) }));
    await deny(createJob("ownerA", "jN", { projectId: null, technicianId: null, pjMoveOp: "op_1" }));
  });
  test("W3 refused: reassign / new named supervisor of a project job without the new person on the card", async () => {
    await deny(updateDoc(J(as("dispA"), "jA"), { technicianId: "tech2A", lastTechId: "techA" }));
    await deny(updateDoc(J(as("ownerA"), "jA"), { supervisorId: "supTechA" }));
  });
  test("W3 allowed: the new person added to the card in the same batch; a person already on the card; no project", async () => {
    await assertSucceeds(jobAndCard("ownerA", "jA", { supervisorId: "supTechA" }, "pOpen",
      { name: "Maple Condos", techIds: ["techA", "supTechA"], lastJobId: "jA" }));
    await seed(`${A}/projectCards/pOpen`, { name: "Maple Condos", techIds: ["techA", "tech2A", "supTechA"], lastJobId: "jA" });
    await assertSucceeds(updateDoc(J(as("dispA"), "jA"), { technicianId: "tech2A", lastTechId: "techA" }));
    await assertSucceeds(updateDoc(J(as("dispA"), "jFree"), { technicianId: "tech2A", lastTechId: "techA" }));
  });
  test("W3 Forward: refused without the new technician on the card; allowed with the card in the same batch", async () => {
    await seed(`${A}/jobs/jP`, job({ refNumber: "JOB-1009", status: "working", projectId: "pOpen", paused: paused() }));
    await deny(updateDoc(J(as("techA"), "jP"), fwd("tech2A")));
    await assertSucceeds(jobAndCard("techA", "jP", fwd("tech2A"), "pOpen",
      { name: "Maple Condos", techIds: ["techA", "tech2A"], lastJobId: "jP" }));
  });
  test("W4 refused: a card write that changes nothing, or only points lastJobId at an unchanged job, by a non-editor", async () => {
    await seed(`${A}/jobs/jA2`, job({ refNumber: "JOB-1010", projectId: "pOpen" }));
    const same = { name: "Maple Condos", techIds: ["techA"], lastJobId: "jA" };
    await deny(setDoc(CARD(as("techA"), "pOpen"), same));
    await deny(setDoc(CARD(as("acctA"), "pOpen"), same));
    await deny(setDoc(CARD(as("soloA"), "pOpen"), same));
    await deny(setDoc(CARD(as("techA"), "pOpen"), { name: "Maple Condos", techIds: ["techA"], lastJobId: "jA2" }));
    await deny(setDoc(CARD(as("dispOther"), "pOpen"), { name: "Maple Condos", techIds: ["techA"], lastJobId: "jA2" }));
  });
  test("W4 allowed: the project editor's same writes; a person removes himself", async () => {
    await seed(`${A}/jobs/jA2`, job({ refNumber: "JOB-1010", projectId: "pOpen" }));
    await assertSucceeds(setDoc(CARD(as("dispA"), "pOpen"), { name: "Maple Condos", techIds: ["techA"], lastJobId: "jA" }));
    await assertSucceeds(setDoc(CARD(as("ownerA"), "pOpen"), { name: "Maple Condos", techIds: ["techA"], lastJobId: "jA2" }));
    await assertSucceeds(updateDoc(CARD(as("techA"), "pOpen"), { techIds: [] }));
  });
});

// S4 cost-cut round: the cheaper forms of shared job checks (jobs_updShapeOk in two groups, jobs_teamScope after the
// write, jobs_projectChOk) still refuse what they refused before. Each test failed when its check was replaced by true.
describe("S4 cost-cut round: the cheaper checks still refuse", () => {
  test("refused: a bad customerId / siteShort / tz, also together with a new time; allowed: the valid values", async () => {
    await deny(updateDoc(J(as("ownerA"), "jFree"), { siteShort: "x".repeat(301) }));
    await deny(updateDoc(J(as("ownerA"), "jFree"), { tz: 5 }));
    await deny(updateDoc(J(as("ownerA"), "jFree"), { customerId: 7, scheduledAt: iso(20 * H) }));
    await assertSucceeds(updateDoc(J(as("ownerA"), "jFree"), { siteShort: "Oak St", scheduledAt: iso(20 * H) }));
  });
  test("refused: a time that is not an ISO time, also together with a customer change; allowed: an ISO time / none", async () => {
    await deny(updateDoc(J(as("ownerA"), "jFree"), { scheduledAt: "tomorrow" }));
    await deny(updateDoc(J(as("ownerA"), "jFree"), { scheduledAt: 5, siteShort: "Oak St" }));
    await assertSucceeds(updateDoc(J(as("ownerA"), "jFree"), { scheduledAt: iso(20 * H) }));
    await assertSucceeds(updateDoc(J(as("ownerA"), "jFree"), { scheduledAt: null }));
  });
  test("refused: a dispatcher moves a job to a team he does not manage, or to a technician not in the job's team", async () => {
    await deny(updateDoc(J(as("dispA"), "jFree"), { technicianId: "techB", lastTechId: "techA", teamId: "t2" }));
    await deny(updateDoc(J(as("dispA"), "jFree"), { technicianId: "techB", lastTechId: "techA" }));
    await assertSucceeds(updateDoc(J(as("dispA"), "jFree"), { technicianId: "tech2A", lastTechId: "techA" }));
  });
  test("refused: pjMoveOp on a job in no project without a move", async () => {
    await deny(updateDoc(J(as("ownerA"), "jFree"), { pjMoveOp: "op_x1" }));
    await deny(updateDoc(J(as("ownerA"), "jFree"), { pjMoveOp: "op_x1", priority: "high" }));
  });
});

describe("S-auth: a token signed in before the member's signOutAt gets no project power", () => {
  test("refused before signOutAt, allowed after it (owner and dispatcher read; dispatcher create)", async () => {
    const now = Math.floor(Date.now() / 1000);
    await seed(`${A}/members/dispA`, { name: "Dina", role: "dispatcher", active: true, signOutAt: String(now + 3600) });
    await seed(`${A}/members/ownerA`, { name: "Olga", role: "owner", active: true, signOutAt: String(now + 3600) });
    await deny(getDoc(PR(as("dispA"), "pOpen")));
    await deny(getDoc(PR(as("ownerA"), "pT2")));
    await seed(`${A}/members/dispA`, { name: "Dina", role: "dispatcher", active: true, signOutAt: String(now - 3600) });
    await seed(`${A}/members/ownerA`, { name: "Olga", role: "owner", active: true, signOutAt: String(now - 3600) });
    await assertSucceeds(getDoc(PR(as("dispA"), "pOpen")));
    await assertSucceeds(getDoc(PR(as("ownerA"), "pT2")));
  });
});

// COST GUARD: the heaviest real app writes that run the project rules, one test each. Firestore stops a write after
// 1000 expressions AND after 10 document reads (get / exists / getAfter; a batch: 20 in all). Over the read limit the
// emulator says "Service call error" (it hit the job create at random when the hook read project + card).
// Spare measured in the S4 fix round (pad unit = a function of ten "1 == 1" joined by &&; extra reads = exists() of
// docs that do not exist), on the job write: see the S4 report; the numbers are also in 30-projects.rules
// "COST and DOCUMENT READS".
// Not covered on purpose: a reassign AND a move in ONE write (review probe P-D6) is refused by the 1000-expression
// limit. The app never sends that (the move is its own write, 12c-project-actions.js:360-361), and the limit fails closed.
describe("COST GUARD: heaviest project writes stay under the 1000-expression limit", () => {
  // Worst case (S-auth): every member of company A was signed out once before (signOutAt older than the sign-in), so
  // authFresh takes its dearer branch on every member read.
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore(); const s = await getDocs(collection(db, `${A}/members`));
      for (const d of s.docs) await updateDoc(d.ref, { signOutAt: String(Math.floor(Date.now() / 1000) - 3600) });
    });
  });
  test("COST GUARD job create: a Team Leader adds a unit with technician + named supervisor + card (job form / add units)", async () => {
    // A big project: 297 people already on the card (the card allows 300).
    const many = Array.from({ length: 297 }, (_, i) => "u" + i);
    await seed(`${A}/projectCards/pOpen`, { name: "Maple Condos", techIds: many, lastJobId: "jA" });
    await assertSucceeds(createJob("supA", "jN", { projectId: "pOpen", technicianId: "tech2A", supervisorId: "supTechA",
      tasks: [{ id: "t1", text: "Check vent" }] },
      { pid: "pOpen", data: { name: "Maple Condos", techIds: many.concat(["tech2A", "supTechA"]), lastJobId: "jN" } }));
  });
  test("COST GUARD move: the Team Leader moves a job between projects, the app's patch with the customer switch + card (12c :356-361)", async () => {
    await seed(`${A}/projects/pOld`, proj({ name: "Old", customerId: "c2" }));
    await seed(`${A}/jobs/jM`, job({ refNumber: "JOB-1008", customerId: "c2", projectId: "pOld", technicianId: "tech2A", supervisorId: "supTechA" }));
    await assertSucceeds(jobAndCard("supA", "jM", { projectId: "pOpen", pjMoveOp: "op_m1n2b3v4", customerId: "c1" }, "pOpen",
      { name: "Maple Condos", techIds: ["techA", "tech2A", "supTechA"], lastJobId: "jM" }));
  });
  test("COST GUARD reassign: the owner reassigns a project job to another technician + a new named supervisor + card (job form)", async () => {
    await assertSucceeds(jobAndCard("ownerA", "jA", { technicianId: "tech2A", lastTechId: "techA", supervisorId: "supTechA",
      cancelReq: { op: "qq", byId: "ownerA", status: "open" }, cancelReqHist: [] }, "pOpen",
      { name: "Maple Condos", techIds: ["techA", "tech2A", "supTechA"], lastJobId: "jA" }));
  });
  // The job form's full office edit of a project job (02-job-form-readings.js:267-270, :369-371): new technician of
  // another team + team + named supervisor + supervision type + time + priority + duration + trade + type + equipment +
  // licence + first activation, with the card in the same batch. Before the S4 cost-cut round it had 0 pad units spare.
  const fullEdit = () => ({ technicianId: "techB", teamId: "t2", lastTechId: "techA", supervisorId: "supTechA",
    supervisionType: "direct", scheduledAt: iso(30 * H), priority: "high", durationMin: 120, requiredTrade: "gas",
    jobType: "install", equipmentId: "e1", requiredLicence: "G2", firstActivation: true, g3Task: null });
  test("COST GUARD full edit: the dispatcher edits every job-form field of a project job (other team) + card", async () => {
    await seed(`${A}/teams/t2`, { name: "South", managerIds: ["dispOther", "dispA"], memberIds: ["techB"], active: true });
    await assertSucceeds(jobAndCard("dispA", "jA", fullEdit(), "pOpen",
      { name: "Maple Condos", techIds: ["techA", "techB", "supTechA"], lastJobId: "jA" }));
  });
  test("COST GUARD full edit: the Team Leader edits every job-form field of a project job (other team) + card", async () => {
    await seed(`${A}/teams/t2`, { name: "South", managerIds: ["dispOther", "supA"], memberIds: ["techB"], active: true });
    await assertSucceeds(jobAndCard("supA", "jA", fullEdit(), "pOpen",
      { name: "Maple Condos", techIds: ["techA", "techB", "supTechA"], lastJobId: "jA" }));
  });
  test("COST GUARD Forward: the technician forwards a paused project job to a technician of another team + card", async () => {
    await seed(`${A}/jobs/jP`, job({ refNumber: "JOB-1009", status: "working", projectId: "pOpen",
      paused: { at: iso(-H), by: "Tariq", byId: "techA", reason: "parts", schedAt: null } }));
    await assertSucceeds(jobAndCard("techA", "jP", { technicianId: "techB", lastTechId: "techA", teamId: "t2",
      forwarded: { by: "Tariq", byId: "techA", toId: "techB", to: "Ben", at: iso(0), op: "f2", fromId: "techA", note: "" } }, "pOpen",
      { name: "Maple Condos", techIds: ["techA", "techB"], lastJobId: "jP" }));
  });
  test("COST GUARD project edit: the Team Leader renames (card in batch), changes team, site and notes", async () => {
    await seed(`${A}/teams/t3`, { name: "East", managerIds: ["supA"], memberIds: [], active: true });
    const db = as("supA"); const b = writeBatch(db);
    b.update(PR(db, "pOpen"), { name: "Maple II", teamId: "t3", siteAddress: "1 Maple Way", notes: "n", lastOp: "op_e1" });
    b.update(CARD(db, "pOpen"), { name: "Maple II" });
    await assertSucceeds(b.commit());
  });
});
