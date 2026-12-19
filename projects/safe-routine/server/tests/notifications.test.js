// Step S8b tests: the pause / 3-day / Forward notices (companies/{cid}/notifications/{nid}, kinds "pause", "pause3d",
// "forward"). SR19 second part: their team scope is enforced by the server (rules/85-notices.rules).
// Owner decision (ROADMAP "App to server, steps A2-A5"): one notice per recipient; the scope is checked on write.
// App sources: src/js/08-pause-resume.js:262-291, :470-485, :538-551 (writes), src/js/01-core-data/
// 05-redtag-hazard-records-notifications.js:256-296 (who sees them), src/js/02-navigation.js:614-619 (mark as read).
// Every rule has at least one "allowed" and one "refused" case.
// Run with: npm test (local emulator, no Firebase account). Own emulator project id, so other files cannot wipe this data.
"use strict";
const { test, describe, before, after, beforeEach } = require("node:test");
const fs = require("fs");
const path = require("path");
const { initializeTestEnvironment, assertSucceeds } = require("@firebase/rules-unit-testing");
const {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where,
} = require("firebase/firestore");

const PROJECT = "demo-saferoutine-notices";
const EMU = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
let env;

const H = 3600000;
const iso = (ms) => new Date(Date.now() + (ms || 0)).toISOString();
// tsId of the app (05-safety-notices-hazard-cards-removal.js:124).
const tsId = (s) => Math.floor(Date.parse(s)).toString(36);
const A = "companies/A";
const KINDS = ["pause", "pause3d", "forward"];

const AT_P = iso(-H);          // jP paused 1 hour ago
const AT_P3 = iso(-96 * H);    // jP3 / jU paused 4 days ago
const AT_F = iso(-2 * H);      // jF forwarded 2 hours ago

const job = (extra) => Object.assign({
  refNumber: "JOB-1001", status: "working", customerId: "c1", siteShort: "Elm St, London", scheduledAt: iso(-2 * H),
  tz: "America/Toronto", createdAt: iso(-24 * H), createdBy: "Olga", createdById: "ownerA", technicianId: "techA",
  teamId: "t1", priority: "normal", requiredTrade: "hvac", jobType: "repair", leakTest: { status: "not_set" },
}, extra || {});
const paused = (at, byId) => ({ at, op: "op1", by: "Tariq", byId, reason: "parts", schedAt: null, handAt: null, nv: 4, st: "working" });

// One notice for one person (owner decision). writer = byId; fromId = the person who caused it (null for 3-day).
const note = (kind, jobId, toUser, writer, extra) => Object.assign({
  message: "JOB-1001 paused by Tariq (Waiting for parts).", at: iso(0), readBy: [],
  fromId: kind === "pause3d" ? null : writer, byId: writer, toUser, jobId, kind, level: "none",
}, extra || {});

const BP = `pause_jP_${tsId(AT_P)}`;
const BP3 = `pause3d_jP3_${tsId(AT_P3)}`;
const BF = `fwd_jF_${tsId(AT_F)}`;
const BU = `pause3d_jU_${tsId(AT_P3)}`;

const SEED = {
  "companies/A": { name: "Company A", ownerUid: "ownerA" },
  "companies/B": { name: "Company B", ownerUid: "ownerB" },
  "companies/A/config/main": { companyName: "Company A", companyRules: { unassigned: "team" } },
  "companies/A/members/ownerA": { name: "Olga", role: "owner", active: true },
  "companies/A/members/ownerTechA": { name: "Otto", role: "owner", roles: ["technician"], activeRole: "technician", active: true },
  "companies/A/members/dispA": { name: "Dina", role: "dispatcher", active: true },
  // Owner working in the extra role dispatcher (SR15: no owner power while in it).
  "companies/A/members/ownerDispA": { name: "Oren", role: "owner", roles: ["dispatcher"], activeRole: "dispatcher", active: true },
  "companies/A/members/supA": { name: "Sami", role: "supervisor", active: true },
  "companies/A/members/dispB": { name: "Dora", role: "dispatcher", active: true },
  "companies/A/members/dispC": { name: "Cleo", role: "dispatcher", active: true },
  "companies/A/members/dispOff": { name: "Odo", role: "dispatcher", active: true },
  "companies/A/members/dispNone": { name: "Nell", role: "dispatcher", active: true },
  "companies/A/members/supOff": { name: "Sven", role: "dispatcher", active: true },
  "companies/A/members/offDisp": { name: "Gone", role: "dispatcher", active: false },
  "companies/A/members/acctA": { name: "Ann", role: "accountant", active: true },
  // Main role technician, extra role dispatcher: a team manager who holds an office role.
  "companies/A/members/multiA": { name: "Mona", role: "technician", roles: ["dispatcher"], activeRole: "technician", active: true },
  "companies/A/members/techA": { name: "Tariq", role: "technician", active: true },
  "companies/A/members/techB": { name: "Ben", role: "technician", active: true },
  "companies/A/members/supTech": { name: "Gus", role: "technician", active: true },
  "companies/A/teams/t1": { name: "North", managerIds: ["dispA", "supA", "offDisp", "acctA", "techB"], memberIds: ["techA"], active: true },
  "companies/A/teams/t2": { name: "South", managerIds: ["dispB"], memberIds: ["techB"], active: true },
  "companies/A/teams/t3": { name: "East", managerIds: ["dispC", "multiA"], memberIds: ["techA"], active: true },
  "companies/A/teams/tOff": { name: "Old", managerIds: ["dispOff"], memberIds: ["techA"], active: false },
  "companies/A/teams/tX": { name: "Far", managerIds: ["dispNone"], memberIds: ["supTech"], active: true },
  "companies/A/jobs/jP": job({ supervisorId: "supTech", paused: paused(AT_P, "techA") }),
  "companies/A/jobs/jP3": job({ refNumber: "JOB-1002", supervisorId: "supOff", paused: paused(AT_P3, "techA") }),
  "companies/A/jobs/jF": job({ refNumber: "JOB-1003", technicianId: "techB", lastTechId: "techA", teamId: "t2",
    supervisorId: "supTech", paused: paused(AT_P, "techA"),
    forwarded: { by: "Tariq", byId: "techA", toId: "techB", to: "Ben", at: AT_F, op: "f1", fromId: "techA" } }),
  "companies/A/jobs/jU": job({ refNumber: "JOB-1004", technicianId: null, lastTechId: "techA", teamId: "t1",
    paused: paused(AT_P3, "techA") }),
  // Notices already on the server (one per person).
  [`companies/A/notifications/${BP}__dispA`]: note("pause", "jP", "dispA", "techA", { teamId: "t1" }),
  [`companies/A/notifications/${BP}__supTech`]: note("pause", "jP", "supTech", "techA"),
  [`companies/A/notifications/${BP}__ownerA`]: note("pause", "jP", "ownerA", "techA"),
  "companies/A/notifications/other__dispA": { message: "Other", at: iso(0), readBy: [], toUser: "dispA", kind: "d12", level: "none" },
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
const N = (db, id) => doc(db, `${A}/notifications/${id}`);
const read = (uid, id) => getDoc(N(as(uid), id));
// Write notice <base>__<to> as uid.
const send = (uid, base, data) => setDoc(N(as(uid), `${base}__${data.toUser}`), data);
// Remove a seeded notice (so the next write is a create).
const unseed = (id) => env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), `${A}/notifications/${id}`)));

describe("SR19 notices: read (one notice per person)", () => {
  test("the recipient reads his own notice; the writer reads it back (retry check)", async () => {
    await assertSucceeds(read("dispA", `${BP}__dispA`));
    await assertSucceeds(read("supTech", `${BP}__supTech`));
    await assertSucceeds(read("ownerA", `${BP}__ownerA`));
    await assertSucceeds(read("techA", `${BP}__dispA`));
  });
  test("refused: anyone else, the owner too; a turned-off recipient; another company; other notice kinds", async () => {
    await deny(read("supA", `${BP}__dispA`));
    await deny(read("ownerA", `${BP}__dispA`));
    await deny(read("techB", `${BP}__supTech`));
    await deny(read("ownerB", `${BP}__ownerA`));
    // Other kinds: refused even for the notice's own (active) recipient (the kind guard itself).
    await deny(read("dispA", "other__dispA"));
    await seed(`${A}/members/dispA`, { name: "Dina", role: "dispatcher", active: false });
    await deny(read("dispA", `${BP}__dispA`));
  });
  test("a missing id may be checked by an active member (the 'is it there?' step), not by an outsider", async () => {
    await assertSucceeds(read("techB", "pause_jX_zzz__dispA"));
    await deny(read("ownerB", "pause_jX_zzz__dispA"));
    await deny(read("offDisp", "pause_jX_zzz__dispA"));
  });
  test("list: only my own notices (toUser == me, kind in the three kinds)", async () => {
    const col = (db) => collection(db, `${A}/notifications`);
    const s = await assertSucceeds(getDocs(query(col(as("dispA")), where("toUser", "==", "dispA"), where("kind", "in", KINDS))));
    if (s.size !== 1) throw new Error("expected 1 notice, got " + s.size);
    await deny(getDocs(query(col(as("techA")), where("toUser", "==", "dispA"), where("kind", "in", KINDS))));
    await deny(getDocs(query(col(as("dispA")), where("toUser", "==", "dispA"))));
    await deny(getDocs(col(as("ownerA"))));
  });
});

describe("SR19 notices: mark as read", () => {
  test("the recipient adds his own id to readBy", async () => {
    await assertSucceeds(updateDoc(N(as("dispA"), `${BP}__dispA`), { readBy: ["dispA"] }));
  });
  test("refused: adding someone else, removing someone, other fields, not the recipient, delete", async () => {
    await deny(updateDoc(N(as("dispA"), `${BP}__dispA`), { readBy: ["dispA", "dispB"] }));
    await deny(updateDoc(N(as("dispA"), `${BP}__dispA`), { readBy: ["dispA"], message: "changed" }));
    await deny(updateDoc(N(as("dispA"), `${BP}__dispA`), { readBy: ["dispA"], toUser: "dispB" }));
    await deny(updateDoc(N(as("techA"), `${BP}__dispA`), { readBy: ["techA"] }));
    await deny(updateDoc(N(as("supA"), `${BP}__dispA`), { readBy: ["supA"] }));
    await deny(deleteDoc(N(as("ownerA"), `${BP}__dispA`)));
    await seed(`${A}/notifications/${BP}__dispA`, note("pause", "jP", "dispA", "techA", { readBy: ["x"] }));
    await deny(updateDoc(N(as("dispA"), `${BP}__dispA`), { readBy: ["dispA"] }));
    await assertSucceeds(updateDoc(N(as("dispA"), `${BP}__dispA`), { readBy: ["x", "dispA"] }));
  });
});

describe("SR19 notices: pause (written by the person who paused, to people in team scope)", () => {
  test("allowed recipients: the owner, the managers of every live team of the technician, the named supervisor", async () => {
    await unseed(`${BP}__ownerA`);
    await assertSucceeds(send("techA", BP, note("pause", "jP", "ownerA", "techA")));
    await assertSucceeds(send("techA", BP, note("pause", "jP", "supA", "techA", { teamId: "t1" })));
    await assertSucceeds(send("techA", BP, note("pause", "jP", "dispC", "techA", { teamId: "t3" })));
    await assertSucceeds(send("techA", BP, note("pause", "jP", "multiA", "techA", { teamId: "t3" }))); // extra role dispatcher
    await assertSucceeds(send("techA", BP, note("pause", "jP", "ownerTechA", "techA"))); // holds owner
  });
  test("refused recipients: other team, turned-off team, a team without the technician, no team, accountant, technician", async () => {
    await deny(send("techA", BP, note("pause", "jP", "dispB", "techA", { teamId: "t2" })));
    await deny(send("techA", BP, note("pause", "jP", "dispB", "techA", { teamId: "t1" })));   // not a manager of t1
    await deny(send("techA", BP, note("pause", "jP", "dispOff", "techA", { teamId: "tOff" })));
    await deny(send("techA", BP, note("pause", "jP", "dispNone", "techA", { teamId: "tX" })));
    await deny(send("techA", BP, note("pause", "jP", "dispA", "techA")));                     // no teamId
    await deny(send("techA", BP, note("pause", "jP", "dispA", "techA", { teamId: "nope" })));
    await deny(send("techA", BP, note("pause", "jP", "offDisp", "techA", { teamId: "t1" }))); // turned off
    await deny(send("techA", BP, note("pause", "jP", "acctA", "techA", { teamId: "t1" })));   // manages t1 but accountant
    await deny(send("techA", BP, note("pause", "jP", "techB", "techA", { teamId: "t1" })));   // technician
    await deny(send("techA", BP, note("pause", "jP", "techA", "techA", { teamId: "t1" })));   // himself
  });
  test("refused writers and ids: not the person who paused, wrong time in the id, wrong recipient in the id", async () => {
    await unseed(`${BP}__ownerA`);   // so these are new notices (create), not overwrites
    await deny(send("techB", BP, note("pause", "jP", "ownerA", "techB")));
    await deny(send("dispA", BP, note("pause", "jP", "ownerA", "dispA")));
    await deny(setDoc(N(as("techA"), `pause_jP_${tsId(iso(-2 * H))}__ownerA`), note("pause", "jP", "ownerA", "techA")));
    await deny(setDoc(N(as("techA"), `${BP}__supA`), note("pause", "jP", "ownerA", "techA")));
    await deny(setDoc(N(as("techA"), `${BP}_ownerA`), note("pause", "jP", "ownerA", "techA")));
  });
  test("refused shapes: fromId, byId, extra fields (office broadcast fields too), level, readBy, long text, time", async () => {
    await unseed(`${BP}__ownerA`);   // so these are new notices (create), not overwrites
    const b = (x) => send("techA", BP, note("pause", "jP", "ownerA", "techA", x));
    await deny(b({ fromId: "techB" }));
    await deny(b({ byId: "techB" }));
    await deny(b({ customerName: "Jane" }));
    await deny(b({ toRole: "office" }));
    await deny(b({ teamIds: ["t1"] }));
    await deny(b({ notTo: ["supTech"] }));
    await deny(b({ level: "safety" }));
    await deny(b({ readBy: ["ownerA"] }));
    await deny(b({ message: "x".repeat(601) }));
    await deny(b({ at: "yesterday" }));
    // Every required field must be there (the rule reads each one; a missing field is refused).
    for (const k of ["message", "at", "readBy", "fromId", "byId", "toUser", "jobId", "level"]) {
      const x = note("pause", "jP", "ownerA", "techA"); delete x[k];
      await deny(setDoc(N(as("techA"), `${BP}__ownerA`), x));
    }
    const x3 = note("pause3d", "jP3", "ownerA", "ownerA"); delete x3.fromId;
    await deny(send("ownerA", BP3, x3));
    // W2: the notice time must be server time (5 minutes allowed for the phone clock).
    await deny(b({ at: "2099-01-01T00:00:00.000Z" }));
    await deny(b({ at: iso(6 * 60000) }));
    await deny(b({ at: iso(-6 * 60000) }));
    await assertSucceeds(b({ at: iso(4 * 60000) }));
    await unseed(`${BP}__ownerA`);
    await assertSucceeds(b({ at: iso(-4 * 60000) }));
    await unseed(`${BP}__ownerA`);
    // S1: teamId is a text, also when the recipient (here the owner) does not need it.
    await deny(b({ teamId: { a: 1 } }));
    await deny(b({ teamId: 7 }));
    await assertSucceeds(b({ teamId: "t1" }));
    await unseed(`${BP}__ownerA`);
    await deny(send("techA", BP, note("pause3d", "jP", "ownerA", "techA")));
    await deny(send("techA", BP, note("other", "jP", "ownerA", "techA")));
    await assertSucceeds(b({}));   // the same notice without the bad field is accepted
  });
  test("the named supervisor gets his copy, but not when he paused it himself", async () => {
    await unseed(`${BP}__supTech`);
    await assertSucceeds(send("techA", BP, note("pause", "jP", "supTech", "techA")));
    await seed(`${A}/jobs/jPs`, job({ refNumber: "JOB-1009", supervisorId: "supTech", paused: paused(AT_P, "supTech") }));
    const bs = `pause_jPs_${tsId(AT_P)}`;
    await deny(send("supTech", bs, note("pause", "jPs", "supTech", "supTech")));
    await assertSucceeds(send("supTech", bs, note("pause", "jPs", "dispA", "supTech", { teamId: "t1" })));
  });
  test("refused: a pause notice after the Resume (the job is no longer paused)", async () => {
    await unseed(`${BP}__ownerA`);
    await seed(`${A}/jobs/jP`, job({ supervisorId: "supTech", paused: null, lastPause: Object.assign(paused(AT_P, "techA"), { resumedAt: iso(0), resumedById: "techA" }) }));
    await deny(send("techA", BP, note("pause", "jP", "ownerA", "techA")));
    await deny(send("techA", BP, note("pause", "jP", "dispA", "techA", { teamId: "t1" })));
    // A waiting office cancel keeps the pause map (20-jobs.rules), but the job no longer counts as paused (isPaused).
    await seed(`${A}/jobs/jP`, job({ supervisorId: "supTech", status: "en_route", paused: paused(AT_P, "techA"),
      canceled: { office: true, op: "zz", byId: "dispA", at: iso(0), status: "en_route", techId: "techA", state: "awaiting_tech", ack: null } }));
    await deny(send("techA", BP, note("pause", "jP", "ownerA", "techA")));
  });
  test("leading-zero milliseconds in the event time: the id is still the app's tsId", async () => {
    const base = new Date(Date.now() - H);
    for (const ms of [0, 7, 90, 999]) {
      base.setUTCMilliseconds(ms);
      const at = base.toISOString();
      await seed(`${A}/jobs/jZ`, job({ refNumber: "JOB-1011", supervisorId: "supTech", paused: paused(at, "techA") }));
      const t = Date.parse(at);
      await deny(setDoc(N(as("techA"), `pause_jZ_${(t + 1).toString(36)}__ownerA`), note("pause", "jZ", "ownerA", "techA")));
      await deny(setDoc(N(as("techA"), `pause_jZ_${(t - 1).toString(36)}__ownerA`), note("pause", "jZ", "ownerA", "techA")));
      await assertSucceeds(send("techA", `pause_jZ_${tsId(at)}`, note("pause", "jZ", "ownerA", "techA")));
    }
  });
  test("an existing notice cannot be overwritten", async () => {
    await deny(send("techA", BP, note("pause", "jP", "dispA", "techA", { teamId: "t1", message: "again" })));
  });
});

describe("SR19 notices: 3-day notice (an office person who sees the job, pause older than 3 days)", () => {
  test("allowed: dispatcher of the job's team, the owner, the named supervisor (also to himself)", async () => {
    await assertSucceeds(send("dispA", BP3, note("pause3d", "jP3", "dispC", "dispA", { teamId: "t3" })));
    await assertSucceeds(send("dispA", BP3, note("pause3d", "jP3", "dispA", "dispA", { teamId: "t1" })));
    await assertSucceeds(send("ownerA", BP3, note("pause3d", "jP3", "ownerA", "ownerA")));
    await assertSucceeds(send("supOff", BP3, note("pause3d", "jP3", "supOff", "supOff")));
  });
  test("refused: too early, a technician or accountant writer, an office writer out of scope, a fromId, out-of-scope recipient", async () => {
    await deny(send("dispA", `pause3d_jP_${tsId(AT_P)}`, note("pause3d", "jP", "ownerA", "dispA")));
    await deny(send("techA", BP3, note("pause3d", "jP3", "ownerA", "techA")));
    await deny(send("acctA", BP3, note("pause3d", "jP3", "ownerA", "acctA")));
    await deny(send("dispB", BP3, note("pause3d", "jP3", "ownerA", "dispB")));
    await deny(send("dispA", BP3, note("pause3d", "jP3", "ownerA", "dispA", { fromId: "dispA" })));
    await deny(send("dispA", BP3, note("pause3d", "jP3", "dispB", "dispA", { teamId: "t2" })));
    // A named supervisor who works as a technician: the app sends 3-day notices from office roles only
    // (OFFICE_ROLES, 08-pause-resume.js:541).
    await seed(`${A}/jobs/jT`, job({ refNumber: "JOB-1009", supervisorId: "supTech", paused: paused(AT_P3, "techA") }));
    await deny(send("supTech", `pause3d_jT_${tsId(AT_P3)}`, note("pause3d", "jT", "supTech", "supTech")));
    await deny(send("supTech", `pause3d_jT_${tsId(AT_P3)}`, note("pause3d", "jT", "ownerA", "supTech")));
  });
  test("the 5-minute clock edge: paused 3 days minus 4 minutes is allowed, minus 6 minutes is refused", async () => {
    const at4 = iso(-(72 * H - 4 * 60000)), at6 = iso(-(72 * H - 6 * 60000));
    await seed(`${A}/jobs/jE4`, job({ refNumber: "JOB-1012", paused: paused(at4, "techA") }));
    await seed(`${A}/jobs/jE6`, job({ refNumber: "JOB-1013", paused: paused(at6, "techA") }));
    await assertSucceeds(send("ownerA", `pause3d_jE4_${tsId(at4)}`, note("pause3d", "jE4", "ownerA", "ownerA")));
    await deny(send("ownerA", `pause3d_jE6_${tsId(at6)}`, note("pause3d", "jE6", "ownerA", "ownerA")));
  });
  test("an owner working in another active role writes as that role (SR15)", async () => {
    // Owner working as technician: no 3-day notice (the app sends them from office roles only, 08-pause-resume.js:541).
    await deny(send("ownerTechA", BP3, note("pause3d", "jP3", "ownerA", "ownerTechA")));
    // Owner working as dispatcher: only in his dispatcher team scope (not the owner's whole company).
    await deny(send("ownerDispA", BP3, note("pause3d", "jP3", "ownerA", "ownerDispA")));
    await seed(`${A}/teams/t1`, { name: "North", managerIds: ["dispA", "supA", "offDisp", "acctA", "techB", "ownerDispA"], memberIds: ["techA"], active: true });
    await assertSucceeds(send("ownerDispA", BP3, note("pause3d", "jP3", "ownerA", "ownerDispA")));
  });
  test("W2 / S1: the 3-day notice time is server time; teamId is a text", async () => {
    await deny(send("ownerA", BP3, note("pause3d", "jP3", "ownerA", "ownerA", { at: "2099-01-01T00:00:00.000Z" })));
    await deny(send("ownerA", BP3, note("pause3d", "jP3", "ownerA", "ownerA", { teamId: ["t1"] })));
    await assertSucceeds(send("ownerA", BP3, note("pause3d", "jP3", "ownerA", "ownerA", { teamId: "t1" })));
  });
  test("unassigned job: only the job's own team; with the company rule 'office', every dispatcher / Team Leader", async () => {
    await assertSucceeds(send("dispA", BU, note("pause3d", "jU", "supA", "dispA", { teamId: "t1" })));
    await deny(send("dispA", BU, note("pause3d", "jU", "dispC", "dispA", { teamId: "t3" })));
    await deny(send("dispA", BU, note("pause3d", "jU", "dispB", "dispA")));
    await seed(`${A}/config/main`, { companyName: "Company A", companyRules: { unassigned: "office" } });
    await assertSucceeds(send("dispB", BU, note("pause3d", "jU", "dispB", "dispB")));
    await assertSucceeds(send("dispA", BU, note("pause3d", "jU", "dispNone", "dispA")));
    await deny(send("dispA", BU, note("pause3d", "jU", "acctA", "dispA")));
  });
});

describe("SR19 notices: Forward (written by the person who forwarded, old and new teams)", () => {
  test("allowed: the old team's and the new team's managers, the owner, the named supervisor", async () => {
    await assertSucceeds(send("techA", BF, note("forward", "jF", "dispA", "techA", { teamId: "t1" })));
    await assertSucceeds(send("techA", BF, note("forward", "jF", "dispC", "techA", { teamId: "t3" })));
    await assertSucceeds(send("techA", BF, note("forward", "jF", "dispB", "techA", { teamId: "t2" })));
    await assertSucceeds(send("techA", BF, note("forward", "jF", "ownerA", "techA")));
    await assertSucceeds(send("techA", BF, note("forward", "jF", "supTech", "techA")));
  });
  test("refused: another writer, a team of neither technician, wrong time in the id", async () => {
    await deny(send("techB", BF, note("forward", "jF", "dispB", "techB", { teamId: "t2" })));
    await deny(send("dispB", BF, note("forward", "jF", "ownerA", "dispB")));
    await deny(send("techA", BF, note("forward", "jF", "dispNone", "techA", { teamId: "tX" })));
    await deny(send("techA", `fwd_jF_${tsId(AT_P)}`, note("forward", "jF", "dispB", "techA", { teamId: "t2" })));
    // W2 / S1 on the Forward notice.
    await deny(send("techA", BF, note("forward", "jF", "ownerA", "techA", { at: "2099-01-01T00:00:00.000Z" })));
    await deny(send("techA", BF, note("forward", "jF", "ownerA", "techA", { teamId: { x: "t1" } })));
  });
  test("SR1: no notice in another company's space", async () => {
    await deny(setDoc(doc(as("techA"), `companies/B/notifications/${BP}__ownerB`), note("pause", "jP", "ownerB", "techA")));
  });
});

// COST GUARD: Firestore stops a write after 1000 expressions and after 10 document reads (a batch: 20). Heaviest
// notice writes: the 3-day notice on an unassigned job by a Team Leader (office scope + config + team + recipient) and a
// Forward notice to an old-team manager. Margins (pad unit = a function of ten "1 == 1"; spare reads = extra exists() of
// missing docs), after S8b fix round 1 (notice time checked against server time): 3-day 1 unit / 2 reads spare
// (before: 2 / 2); Forward notice 5 units / 5 reads (before: 6 / 5).
describe("COST GUARD: heaviest notice writes stay under the limits", () => {
  // Worst case (S-auth): every member of company A was signed out once before (signOutAt older than the sign-in), so
  // authFresh takes its dearer branch on every member read (review of 5363019).
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore(); const s = await getDocs(collection(db, `${A}/members`));
      for (const d of s.docs) await updateDoc(d.ref, { signOutAt: String(Math.floor(Date.now() / 1000) - 3600) });
    });
  });
  test("COST GUARD 3-day notice, unassigned job, Team Leader writer, team recipient", async () => {
    await assertSucceeds(send("supA", BU, note("pause3d", "jU", "dispA", "supA", { teamId: "t1", message: "x".repeat(600) })));
  });
  test("COST GUARD Forward notice to an old-team manager", async () => {
    await assertSucceeds(send("techA", BF, note("forward", "jF", "dispC", "techA", { teamId: "t3", message: "x".repeat(600) })));
  });
});
