// SR8 close part: the closeProject server step (lib/closeProject.js) and its callable wrapper (index.js).
// The core is called directly with the Admin SDK (Firestore emulator); two cases go through the real callable on the
// Functions emulator. The Firestore rule that refuses a close from the app stays (checked at the end).
"use strict";
const { test, describe, before, beforeEach, after } = require("node:test");
const assert = require("assert");
const { initializeTestEnvironment } = require("@firebase/rules-unit-testing");
const { doc, updateDoc } = require("firebase/firestore");
const { PROJECT, admin, callFn, seedDocs, rulesText, hostPort } = require("./helpers");
const { closeProject } = require("../lib/closeProject");

const C = "companies/closeA";
const CID = "closeA";
const NOW_ISO = "2026-12-16T12:00:00.000Z";
let db, env;

const job = (pid, status, extra) => Object.assign({ refNumber: "JOB-X", status, projectId: pid, customerId: "c1",
  technicianId: "techA", teamId: "t1", tz: "America/Toronto" }, extra || {});
const project = (extra) => Object.assign({ name: "P", customerId: "c1", status: "open", active: true, teamId: "t1",
  createdById: "dispA", createdAt: "2026-12-01T10:00:00.000Z" }, extra || {});

const SEED = {
  [C]: { name: "Close Co", ownerUid: "ownerA" },
  [`${C}/config/main`]: { companyRules: { unassigned: "team" } },
  [`${C}/members/ownerA`]: { name: "Olga Owner", role: "owner", active: true },
  [`${C}/members/dispA`]: { name: "Dina", role: "dispatcher", active: true },
  [`${C}/members/supA`]: { name: "Sami", role: "supervisor", active: true },
  [`${C}/members/dispOther`]: { name: "Dora", role: "dispatcher", active: true },
  [`${C}/members/techA`]: { name: "Tariq", role: "technician", active: true },
  [`${C}/members/acctA`]: { name: "Ann", role: "accountant", active: true },
  [`${C}/members/soloA`]: { name: "Sol", role: "solo", active: true },
  [`${C}/members/offDisp`]: { name: "Off", role: "dispatcher", active: false },
  [`${C}/members/badRole`]: { name: "Bad", role: "dispatcher", activeRole: "owner", active: true },
  [`${C}/members/ownerAsTech`]: { name: "Otto", role: "owner", roles: ["technician"], activeRole: "technician", active: true },
  [`${C}/members/techAsDisp`]: { name: "Tess", role: "technician", roles: ["dispatcher"], activeRole: "dispatcher", active: true },
  [`${C}/teams/t1`]: { name: "North", managerIds: ["dispA", "supA", "techAsDisp"], memberIds: ["techA"] },
  [`${C}/teams/t2`]: { name: "South", managerIds: ["dispOther"], memberIds: ["techB"] },
  // Projects
  [`${C}/projects/pDone`]: project(),
  [`${C}/projects/pEmpty`]: project(),
  [`${C}/projects/pOpenJobs`]: project(),
  [`${C}/projects/pOcx`]: project(),
  [`${C}/projects/pNoTeamDisp`]: project({ teamId: null, createdById: "dispA" }),
  [`${C}/projects/pNoTeamOther`]: project({ teamId: null, createdById: "dispOther" }),
  [`${C}/projects/pT2`]: project({ teamId: "t2", createdById: "dispOther" }),
  [`${C}/projects/pSolo`]: project({ teamId: null, createdById: "soloA" }),
  [`${C}/projects/pInactive`]: project({ active: false }),
  [`${C}/projects/pClosed`]: project({ status: "closed", lastOp: "op-1", closedById: "ownerA" }),
  [`${C}/projects/pMissingTeam`]: project({ teamId: "tGone" }),
  [`${C}/projects/pNoStatus`]: (() => { const p = project(); delete p.status; return p; })(),
  // Jobs
  [`${C}/jobs/d1`]: job("pDone", "completed", { refNumber: "JOB-101" }),
  [`${C}/jobs/d2`]: job("pDone", "completed", { refNumber: "JOB-102", canceled: { office: true, state: "closed" } }),
  [`${C}/jobs/o1`]: job("pOpenJobs", "completed", { refNumber: "JOB-201" }),
  [`${C}/jobs/o2`]: job("pOpenJobs", "working", { refNumber: "JOB-202" }),
  [`${C}/jobs/o3`]: job("pOpenJobs", "assigned", { refNumber: "JOB-203" }),
  [`${C}/jobs/o4`]: job("pOpenJobs", "completion_review", { refNumber: "JOB-204", technicianId: "techB", teamId: "t2" }),
  [`${C}/jobs/o5`]: job("pOpenJobs", "assigned", { refNumber: "" }), // no number: its id is shown
  [`${C}/jobs/x1`]: job("pOcx", "working", { refNumber: "JOB-301",
    canceled: { office: true, state: "awaiting_tech", techId: "techA" } }),
  [`${C}/jobs/s1`]: job("pSolo", "completed", { technicianId: "soloA", teamId: null }),
  [`${C}/jobs/i1`]: job("pInactive", "completed"),
  [`${C}/jobs/other`]: job("pSomethingElse", "assigned"),
  // A job of ANOTHER company naming the same project id: never counted.
  ["companies/closeB/jobs/b1"]: job("pDone", "assigned"),
};

before(async () => {
  ({ db } = admin());
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: rulesText("firestore.rules"), ...hostPort("FIRESTORE_EMULATOR_HOST") },
  });
});
after(async () => { if (env) await env.cleanup(); });
beforeEach(async () => { await seedDocs(db, SEED); });

const close = (uid, projectId, op) => closeProject(db, { uid, companyId: CID, projectId, op, nowIso: NOW_ISO });
const proj = async (pid) => (await db.doc(`${C}/projects/${pid}`).get()).data();
// An allowed close: the call answers "closed" AND the project doc really is closed by this caller.
async function closeOk(uid, pid, op) {
  assert.deepEqual(await close(uid, pid, op), { closed: true });
  const p = await proj(pid);
  assert.equal(p.status, "closed");
  assert.equal(p.closedById, uid);
  assert.equal(p.active, true);
}
async function refused(p, code, re) {
  await assert.rejects(p, (e) => {
    assert.equal(e.code, code, e.message);
    if (re) assert.match(e.message, re);
    return true;
  });
}

describe("who may close (= projects_editAs with projects_roleOf, 30-projects.rules)", () => {
  test("owner closes a project whose jobs are all closed: the app's close fields are written", async () => {
    assert.deepEqual(await close("ownerA", "pDone", "op-a"), { closed: true });
    const p = await proj("pDone");
    assert.equal(p.status, "closed");
    assert.equal(p.active, true);
    assert.equal(p.closedAt, NOW_ISO);
    assert.equal(p.closedBy, "Olga Owner");
    assert.equal(p.closedById, "ownerA");
    assert.equal(p.lastOp, "op-a");
  });
  test("a project with no jobs closes (no op: no lastOp written)", async () => {
    await closeOk("ownerA", "pEmpty");
    const p = await proj("pEmpty");
    assert.equal("lastOp" in p, false);
  });
  test("dispatcher of the project's team: allowed", async () => { await closeOk("dispA", "pDone"); });
  test("Team Leader (supervisor) of the project's team: allowed", async () => { await closeOk("supA", "pDone"); });
  test("a person working in an EXTRA role dispatcher (held, active) managing the team: allowed", async () => {
    await closeOk("techAsDisp", "pDone");
  });
  test("dispatcher of another team: refused", async () => {
    await refused(close("dispOther", "pDone"), "permission-denied");
    assert.equal((await proj("pDone")).status, "open");
  });
  test("no-team project: its creator (dispatcher) allowed, another dispatcher refused", async () => {
    await closeOk("dispA", "pNoTeamDisp");
    await refused(close("dispA", "pNoTeamOther"), "permission-denied");
  });
  test("a project whose team doc is missing: only the owner", async () => {
    await refused(close("dispA", "pMissingTeam"), "permission-denied");
    await closeOk("ownerA", "pMissingTeam");
  });
  test("Solo: own project allowed, another's refused", async () => {
    await closeOk("soloA", "pSolo");
    await refused(close("soloA", "pNoTeamDisp"), "permission-denied");
  });
  test("technician, accountant: refused", async () => {
    await refused(close("techA", "pDone"), "permission-denied");
    await refused(close("acctA", "pDone"), "permission-denied");
  });
  test("turned-off member, stored activeRole not held, owner working as technician, no member doc: refused", async () => {
    await refused(close("offDisp", "pDone"), "permission-denied");
    await refused(close("badRole", "pDone"), "permission-denied");
    await refused(close("ownerAsTech", "pDone"), "permission-denied");
    await refused(close("nobody", "pDone"), "permission-denied");
    assert.equal((await proj("pDone")).status, "open");
  });
});

describe("the job check (SR8)", () => {
  test("open jobs: refused, the open job numbers I may read are listed, others only counted; nothing saved", async () => {
    await refused(close("dispA", "pOpenJobs"), "failed-precondition", /4 job\(s\) of this project are not closed yet: JOB-202, JOB-203, o5 and 1 outside your teams/);
    try { await close("dispA", "pOpenJobs"); assert.fail("should refuse"); } catch (e) {
      assert.equal(e.code, "failed-precondition");
      assert.deepEqual(e.details, { reason: "open-jobs", openCount: 4, jobNumbers: ["JOB-202", "JOB-203", "o5"], outsideCount: 1 });
    }
    assert.equal((await proj("pOpenJobs")).status, "open");
  });
  test("the owner sees every open job number", async () => {
    try { await close("ownerA", "pOpenJobs"); assert.fail("should refuse"); } catch (e) {
      assert.equal(e.code, "failed-precondition");
      assert.deepEqual(e.details.jobNumbers, ["JOB-202", "JOB-203", "JOB-204", "o5"]);
      assert.equal(e.details.outsideCount, 0);
    }
  });
  test("a canceled job waiting for the technician's answer is still open (as the app)", async () => {
    await refused(close("ownerA", "pOcx"), "failed-precondition", /JOB-301/);
  });
  test("a closed cancel (status completed) does not block; a job of another company with the same project id does not count", async () => {
    await closeOk("ownerA", "pDone");
  });
  test("a job that becomes closed lets the project close", async () => {
    for (const id of ["o2", "o3", "o4", "o5"]) await db.doc(`${C}/jobs/${id}`).update({ status: "completed" });
    await closeOk("ownerA", "pOpenJobs");
  });
});

describe("project state", () => {
  test("an inactive project closes and becomes active (W6)", async () => {
    await closeOk("dispA", "pInactive");
    const p = await proj("pInactive");
    assert.equal(p.status, "closed");
    assert.equal(p.active, true);
  });
  test("a project with no status counts as open (as the rules)", async () => {
    await closeOk("ownerA", "pNoStatus");
    assert.equal((await proj("pNoStatus")).status, "closed");
  });
  test("already closed: refused; a retry with the SAME op is answered as done and writes nothing", async () => {
    await refused(close("ownerA", "pClosed"), "failed-precondition", /already closed/);
    await refused(close("ownerA", "pClosed", "op-2"), "failed-precondition");
    assert.deepEqual(await close("ownerA", "pClosed", "op-1"), { closed: true, already: true });
  });
  test("missing project: the same permission-denied as a project I may not edit (ids are not leaked); bad ids and ops: invalid-argument", async () => {
    await refused(close("ownerA", "pNope"), "permission-denied", /You can't close this project/);
    await refused(close("dispOther", "pDone"), "permission-denied", /You can't close this project/);
    await refused(closeProject(db, { uid: "ownerA", companyId: "a/b", projectId: "pDone" }), "invalid-argument");
    await refused(closeProject(db, { uid: "ownerA", companyId: CID, projectId: "" }), "invalid-argument");
    await refused(close("ownerA", "pDone", "x".repeat(101)), "invalid-argument");
    await refused(closeProject(db, { uid: "", companyId: CID, projectId: "pDone" }), "unauthenticated");
  });
});

describe("through the callable on the Functions emulator", () => {
  test("not signed in: unauthenticated", async () => {
    const r = await callFn("closeProject", { companyId: CID, projectId: "pDone" }, null);
    assert.equal(r.body.error && r.body.error.status, "UNAUTHENTICATED");
    assert.equal((await proj("pDone")).status, "open");
  });
  test("the caller is the signed-in user, never a uid in the data", async () => {
    const r = await callFn("closeProject", { companyId: CID, projectId: "pDone", uid: "ownerA" }, "techA");
    assert.equal(r.body.error && r.body.error.status, "PERMISSION_DENIED");
  });
  test("open jobs: FAILED_PRECONDITION with the job numbers", async () => {
    const r = await callFn("closeProject", { companyId: CID, projectId: "pOpenJobs" }, "ownerA");
    assert.equal(r.body.error.status, "FAILED_PRECONDITION");
    assert.deepEqual(r.body.error.details.jobNumbers, ["JOB-202", "JOB-203", "JOB-204", "o5"]);
  });
  test("owner closes through the callable", async () => {
    const r = await callFn("closeProject", { companyId: CID, projectId: "pDone", op: "op-c" }, "ownerA");
    assert.deepEqual(r.body, { result: { closed: true } });
    const p = await proj("pDone");
    assert.equal(p.status, "closed");
    assert.equal(p.closedById, "ownerA");
  });
});

describe("the Firestore rule still refuses a close from the app", () => {
  test("owner, all jobs closed, client write status 'closed': refused by the rules", async () => {
    const cdb = env.authenticatedContext("ownerA", { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore();
    await assert.rejects(updateDoc(doc(cdb, `${C}/projects/pEmpty`), {
      status: "closed", active: true, closedAt: NOW_ISO, closedBy: "Olga", closedById: "ownerA",
    }), (e) => /permission|PERMISSION_DENIED/i.test(String(e.code || e.message)));
  });
});
