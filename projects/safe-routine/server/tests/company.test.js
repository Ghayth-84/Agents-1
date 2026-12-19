// Step S2 tests: company separation (SR1), members, roles and role log (SR15), company owner never
// locked out (SR16), company settings (SR22), and two owner decisions (ROADMAP "Server rules, step S2
// (owner, Dec 2026)"): private member details, and every role change logged / only the main owner
// gives or removes "owner". Every rule has at least one "allowed" and one "refused" case.
// Run with: npm test (local emulator, no Firebase account).
//
// This file uses its own emulator project id, so other test files that clear their data cannot
// wipe this file's data while both run at the same time (node --test runs files in parallel).
"use strict";
const assert = require("assert");
const { test, describe, before, after, beforeEach } = require("node:test");
const fs = require("fs");
const path = require("path");
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, collectionGroup, getDocs, query, where, writeBatch,
  serverTimestamp, Timestamp, deleteField,
} = require("firebase/firestore");

const PROJECT = "demo-saferoutine-company";
let env;
// The emulator address: firebase emulators:exec sets FIRESTORE_EMULATOR_HOST; default 127.0.0.1:8080.
const [EMU_HOST, EMU_PORT_TEXT] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
const EMU_PORT = Number(EMU_PORT_TEXT);

// People. "techA" works in company A AND in company B (the "works elsewhere" case of SR1).
const SEED = {
  "companies/A": { name: "Company A", ownerUid: "ownerA" },
  "companies/B": { name: "Company B", ownerUid: "ownerB" },
  "companies/A/config/main": { companyName: "Company A", closeReminders: [] },
  "companies/B/config/main": { companyName: "Company B", closeReminders: [] },
  "companies/A/members/ownerA": { name: "Olga", role: "owner", active: true },
  "companies/A/members/owner2A": { name: "Omar", role: "owner", active: true },
  "companies/A/members/techA": { name: "Tariq", role: "technician", active: true },
  "companies/A/members/dispA": { name: "Dina", role: "dispatcher", active: true },
  "companies/A/members/offA": { name: "Old", role: "technician", active: false },
  // Two roles: main dispatcher, extra accountant, works as dispatcher now.
  "companies/A/members/multiA": { name: "Mona", role: "dispatcher", roles: ["accountant"], activeRole: "dispatcher", active: true },
  // Owner who switched to his extra role "technician": no owner powers until he switches back (SR15).
  "companies/A/members/ownerTechA": { name: "Otto", role: "owner", roles: ["technician"], activeRole: "technician", active: true },
  // A stored activeRole the person does not hold (bad data): gives no power.
  "companies/A/members/fakeA": { name: "Fake", role: "technician", activeRole: "owner", active: true },
  // Private details (owner decision): only the owner(s) and the person himself read them.
  "companies/A/members/techA/private/main": { address: "1 Home St", tssaCertNumber: "TEST-1" },
  "companies/A/members/dispA/private/main": { address: "2 Home St" },
  "companies/A/members/offA/private/main": { address: "3 Home St" },
  "companies/A/jobs/j1": { status: "assigned", technicianId: "techA" },
  "companies/B/members/ownerB": { name: "Bob", role: "owner", active: true },
  "companies/B/members/techA": { name: "Tariq", role: "solo", active: true },
  "companies/B/jobs/j9": { status: "assigned", technicianId: "techA" },
  "userCompanies/techA": { companies: { A: { role: "technician", active: true }, B: { role: "solo", active: true } } },
  // Company G: the main owner "ghost" has no member doc yet (server code creates it, README open question 1).
  "companies/G": { name: "Company G", ownerUid: "ghost" },
  "companies/G/members/owner2G": { name: "Gus", role: "owner", active: true },
  "userCompanies/ownerA": { companies: { A: { role: "owner", active: true } } },
};

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: {
      rules: fs.readFileSync(path.join(__dirname, "..", "firestore.rules"), "utf8"),
      host: EMU_HOST,
      port: EMU_PORT,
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

// Every refusal must come from the rule itself, never from the rules cost limit (1000 expressions per request):
// a refusal caused by the limit would prove nothing about the rule. deny() fails the test in that case.
async function deny(p) {
  const e = await assertFails(p);
  const msg = String((e && e.message) || "");
  if (msg.includes("maximum of 1000")) throw new Error("refused only by the 1000-expression cost limit, not by the rule: " + msg);
  if (/Service call error/.test(msg)) throw new Error("refused only by the document-read limit (10 per write, 20 per batch), not by the rule: " + msg);
  return e;
}

const as = (uid) => env.authenticatedContext(uid, { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore();
const anon = () => env.unauthenticatedContext().firestore();
// roleLog.at must be server time (README open question 7, decided).
const LOG = (byId, role, change) => ({ at: serverTimestamp(), byId, role, change });

const MAINLOG = (byId, role, from) => ({ at: serverTimestamp(), byId, role, change: "main", from });

const CLOG = (byId, role) => ({ at: serverTimestamp(), byId, role, change: "create" });

// Owner adds a person: member doc (with roleLogId) + roleLog entry ("create") in one batch; optional private doc.
function createBatch(db, path, data, logId, log, priv) {
  const b = writeBatch(db);
  b.set(doc(db, path), Object.assign({ roleLogId: logId }, data));
  b.set(doc(db, `${path}/roleLog/${logId}`), log);
  if (priv) b.set(doc(db, `${path}/private/main`), priv);
  return b.commit();
}

// Owner changes the MAIN role: member update + roleLog entry ("main") in one batch.
function mainBatch(db, cid, uid, role, logId, log, extra) {
  const b = writeBatch(db);
  b.update(doc(db, `companies/${cid}/members/${uid}`), Object.assign({ role, roleLogId: logId }, extra || {}));
  b.set(doc(db, `companies/${cid}/members/${uid}/roleLog/${logId}`), log);
  return b.commit();
}

// Owner gives / takes an extra role: member update + roleLog entry in one batch.
function roleBatch(db, cid, uid, roles, logId, log, extra) {
  const b = writeBatch(db);
  b.update(doc(db, `companies/${cid}/members/${uid}`), Object.assign({ roles, roleLogId: logId }, extra || {}));
  b.set(doc(db, `companies/${cid}/members/${uid}/roleLog/${logId}`), log);
  return b.commit();
}

describe("SR1 userCompanies (outside any company)", () => {
  test("allowed: a person reads his own userCompanies doc", async () => {
    await assertSucceeds(getDoc(doc(as("techA"), "userCompanies/techA")));
  });
  test("refused: the owner of A reads his technician's userCompanies doc (would show he works elsewhere)", async () => {
    await deny(getDoc(doc(as("ownerA"), "userCompanies/techA")));
  });
  test("refused: not signed in", async () => {
    await deny(getDoc(doc(anon(), "userCompanies/techA")));
  });
  test("refused: listing userCompanies", async () => {
    await deny(getDocs(collection(as("techA"), "userCompanies")));
  });
  test("refused: a person writes his own userCompanies doc (adds a company)", async () => {
    await deny(setDoc(doc(as("techA"), "userCompanies/techA"), { companies: { C: { role: "owner", active: true } } }));
  });
});

describe("SR1 company doc and separation", () => {
  test("allowed: an active member reads his company doc", async () => {
    await assertSucceeds(getDoc(doc(as("techA"), "companies/A")));
  });
  test("refused: the owner of A reads company B", async () => {
    await deny(getDoc(doc(as("ownerA"), "companies/B")));
  });
  test("refused: a signed-in non-member reads anything in A", async () => {
    const db = as("stranger");
    await deny(getDoc(doc(db, "companies/A")));
    await deny(getDoc(doc(db, "companies/A/config/main")));
    await deny(getDoc(doc(db, "companies/A/members/ownerA")));
    await deny(getDocs(collection(db, "companies/A/members")));
    await deny(getDoc(doc(db, "companies/A/jobs/j1")));
  });
  test("refused: not signed in reads anything", async () => {
    const db = anon();
    await deny(getDoc(doc(db, "companies/A")));
    await deny(getDocs(collection(db, "companies/A/members")));
    await deny(getDoc(doc(db, "companies/A/config/main")));
  });
  test("refused: a turned-off member reads the company, its settings or its member list", async () => {
    const db = as("offA");
    await deny(getDoc(doc(db, "companies/A")));
    await deny(getDoc(doc(db, "companies/A/config/main")));
    await deny(getDocs(collection(db, "companies/A/members")));
  });
  test("refused: listing all companies", async () => {
    await deny(getDocs(collection(as("ownerA"), "companies")));
  });
  test("refused: the owner changes the company doc (ownerUid) from the app", async () => {
    await deny(updateDoc(doc(as("ownerA"), "companies/A"), { ownerUid: "techA" }));
  });
  test("refused: a member creates a new company", async () => {
    await deny(setDoc(doc(as("techA"), "companies/C"), { name: "C", ownerUid: "techA" }));
  });
  test("refused: a member of A reads or writes any path in B (jobs, members, settings)", async () => {
    const db = as("ownerA");
    await deny(getDoc(doc(db, "companies/B/jobs/j9")));
    await deny(setDoc(doc(db, "companies/B/jobs/x"), { status: "assigned" }));
    await deny(getDocs(collection(db, "companies/B/members")));
    await deny(setDoc(doc(db, "companies/B/config/main"), { companyName: "hacked" }));
  });
  test("refused: the owner of A reads techA's member doc in B (would show he works elsewhere)", async () => {
    await deny(getDoc(doc(as("ownerA"), "companies/B/members/techA")));
  });
  test("refused: collection-group query over every company's members", async () => {
    await deny(getDocs(query(collectionGroup(as("ownerA"), "members"), where("name", "==", "Tariq"))));
  });
  test("refused: paths no part allows yet (deny-all default), even for the owner", async () => {
    await deny(getDoc(doc(as("ownerA"), "companies/A/notAPath/j1")));
    await deny(setDoc(doc(as("ownerA"), "companies/A/anything/x"), { a: 1 }));
  });
});

describe("SR22 company settings (config/main)", () => {
  test("allowed: a technician reads his company settings", async () => {
    await assertSucceeds(getDoc(doc(as("techA"), "companies/A/config/main")));
  });
  test("refused: the owner of A reads B's settings", async () => {
    await deny(getDoc(doc(as("ownerA"), "companies/B/config/main")));
  });
  test("allowed: the owner writes closeReminders", async () => {
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/config/main"), { closeReminders: [{ id: "r1", text: "Check vent" }] }));
  });
  test("refused: a dispatcher or a technician writes the settings", async () => {
    await deny(updateDoc(doc(as("dispA"), "companies/A/config/main"), { closeReminders: [] }));
    await deny(updateDoc(doc(as("techA"), "companies/A/config/main"), { companyName: "x" }));
  });
  test("allowed: the owner creates the settings doc when it is missing", async () => {
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), "companies/A/config/main")));
    await assertSucceeds(setDoc(doc(as("ownerA"), "companies/A/config/main"), { companyName: "Company A", closeReminders: [] }));
  });
  test("refused: a technician creates the missing settings doc", async () => {
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), "companies/A/config/main")));
    await deny(setDoc(doc(as("techA"), "companies/A/config/main"), { companyName: "x" }));
  });
  test("refused: deleting the settings, even by the owner", async () => {
    await deny(deleteDoc(doc(as("ownerA"), "companies/A/config/main")));
  });
});

describe("members: read", () => {
  test("allowed: an active technician lists his company's members", async () => {
    await assertSucceeds(getDocs(collection(as("techA"), "companies/A/members")));
  });
  test("allowed: a turned-off person reads his OWN member doc", async () => {
    await assertSucceeds(getDoc(doc(as("offA"), "companies/A/members/offA")));
  });
  test("refused: a turned-off person reads another member's doc", async () => {
    await deny(getDoc(doc(as("offA"), "companies/A/members/ownerA")));
  });
});

describe("members: create (owner only)", () => {
  test("allowed: the owner adds a person", async () => {
    await assertSucceeds(createBatch(as("ownerA"), "companies/A/members/newA", { name: "New", role: "technician", active: true }, "c1", CLOG("ownerA", "technician")));
  });
  test("refused: a dispatcher adds a person", async () => {
    await deny(createBatch(as("dispA"), "companies/A/members/newA", { name: "New", role: "technician", active: true }, "c1", CLOG("dispA", "technician")));
  });
  test("refused: a stranger adds himself to A", async () => {
    await deny(createBatch(as("stranger"), "companies/A/members/stranger", { name: "S", role: "owner", active: true }, "c1", CLOG("stranger", "owner")));
  });
  test("refused: the owner of A adds a person to B", async () => {
    await deny(createBatch(as("ownerA"), "companies/B/members/newB", { name: "New", role: "technician", active: true }, "c1", CLOG("ownerA", "technician")));
  });
  test("refused: a role the app does not know", async () => {
    await deny(createBatch(as("ownerA"), "companies/A/members/newA", { name: "New", role: "god", active: true }, "c1", CLOG("ownerA", "god")));
  });
  test("refused: extra roles at create (must come later with a roleLog entry)", async () => {
    await deny(createBatch(as("ownerA"), "companies/A/members/newA", { name: "New", role: "technician", roles: ["accountant"], active: true }, "c1", CLOG("ownerA", "technician")));
  });
});

describe("members: owner edits and SR16 company owner never locked out", () => {
  test("allowed: the owner changes a technician's licence number (private doc) and level (member doc)", async () => {
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/members/techA/private/main"), { tssaCertNumber: "TEST-9" }));
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { gasLicence: "G1", trade: "hvac" }));
  });
  // Dec 19 2026 (Pause / Remove a worker): the active flag is changed ONLY by the callable setMemberState.
  test("refused: the owner changes the active flag from the app (off or back on); only setMemberState does it", async () => {
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { active: false }));
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/offA"), { active: true }));
  });
  test("allowed: the main owner demotes a second owner (not the company owner), with a roleLog entry", async () => {
    await assertSucceeds(mainBatch(as("ownerA"), "A", "owner2A", "dispatcher", "log1", MAINLOG("ownerA", "dispatcher", "owner")));
  });
  test("refused: the company owner demotes himself (also with a roleLog entry)", async () => {
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/ownerA"), { role: "technician" }));
    await deny(mainBatch(as("ownerA"), "A", "ownerA", "technician", "log1", MAINLOG("ownerA", "technician", "owner")));
  });
  test("refused: the company owner turns himself off", async () => {
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/ownerA"), { active: false }));
  });
  test("refused: a second owner demotes or turns off the company owner", async () => {
    await deny(updateDoc(doc(as("owner2A"), "companies/A/members/ownerA"), { role: "dispatcher" }));
    await deny(mainBatch(as("owner2A"), "A", "ownerA", "dispatcher", "log1", MAINLOG("owner2A", "dispatcher", "owner")));
    await deny(updateDoc(doc(as("owner2A"), "companies/A/members/ownerA"), { active: false }));
  });
  test("allowed: the company owner edits his own name", async () => {
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/members/ownerA"), { name: "Olga K." }));
  });
  test("refused: a second owner gives the company owner an extra role AND switches his active role to it (soft lock-out)", async () => {
    await deny(roleBatch(as("owner2A"), "A", "ownerA", ["technician"], "log1", LOG("owner2A", "technician", "given"), { activeRole: "technician" }));
    // The company owner keeps his owner power.
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/config/main"), { companyName: "still mine" }));
  });
  test("refused: a second owner switches the company owner's active role (role already held)", async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "companies/A/members/ownerA"), { roles: ["technician"] }));
    await deny(updateDoc(doc(as("owner2A"), "companies/A/members/ownerA"), { activeRole: "technician" }));
  });
  test("allowed: a second owner gives the company owner an extra role, leaving his active role alone", async () => {
    await assertSucceeds(roleBatch(as("owner2A"), "A", "ownerA", ["technician"], "log1", LOG("owner2A", "technician", "given")));
  });
  test("allowed: the company owner switches his own active role, and back", async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "companies/A/members/ownerA"), { roles: ["technician"] }));
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/members/ownerA"), { activeRole: "technician" }));
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/members/ownerA"), { activeRole: "owner" }));
  });
  test("refused: anyone deletes a member doc (also the company owner's)", async () => {
    await deny(deleteDoc(doc(as("owner2A"), "companies/A/members/ownerA")));
    await deny(deleteDoc(doc(as("ownerA"), "companies/A/members/techA")));
  });
  test("refused: a technician changes his own role", async () => {
    await deny(updateDoc(doc(as("techA"), "companies/A/members/techA"), { role: "owner" }));
  });
  test("refused: a technician changes his own name or active flag", async () => {
    await deny(updateDoc(doc(as("techA"), "companies/A/members/techA"), { name: "T" }));
    await deny(updateDoc(doc(as("offA"), "companies/A/members/offA"), { active: true }));
  });
  test("refused: a dispatcher changes another member", async () => {
    await deny(updateDoc(doc(as("dispA"), "companies/A/members/techA"), { name: "T2" }));
  });
});

describe("SR15 extra roles and roleLog", () => {
  test("allowed: the owner gives an extra role with a roleLog entry in the same batch", async () => {
    await assertSucceeds(roleBatch(as("ownerA"), "A", "techA", ["dispatcher"], "log1", LOG("ownerA", "dispatcher", "given")));
  });
  test("refused: the owner gives an extra role with no roleLog entry", async () => {
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { roles: ["dispatcher"] }));
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { roles: ["dispatcher"], roleLogId: "log1" }));
  });
  test("refused: roleLog entry with someone else as byId", async () => {
    await deny(roleBatch(as("ownerA"), "A", "techA", ["dispatcher"], "log1", LOG("owner2A", "dispatcher", "given")));
  });
  test("refused: roleLog entry that names another role than the one given", async () => {
    await deny(roleBatch(as("ownerA"), "A", "techA", ["dispatcher"], "log1", LOG("ownerA", "accountant", "given")));
  });
  test("refused: roleLog says taken while a role is given", async () => {
    await deny(roleBatch(as("ownerA"), "A", "techA", ["dispatcher"], "log1", LOG("ownerA", "dispatcher", "taken")));
  });
  test("refused: two roles given in one change", async () => {
    await deny(roleBatch(as("ownerA"), "A", "techA", ["dispatcher", "accountant"], "log1", LOG("ownerA", "dispatcher", "given")));
  });
  test("refused: a dispatcher gives a role, even with a roleLog entry", async () => {
    await deny(roleBatch(as("dispA"), "A", "techA", ["accountant"], "log1", LOG("dispA", "accountant", "given")));
  });
  test("refused: a technician gives himself a role, even with a roleLog entry", async () => {
    await deny(roleBatch(as("techA"), "A", "techA", ["dispatcher"], "log1", LOG("techA", "dispatcher", "given")));
  });
  test("refused: 'owner' given as an extra role", async () => {
    await deny(roleBatch(as("ownerA"), "A", "techA", ["owner"], "log1", LOG("ownerA", "owner", "given")));
  });
  test("refused: a roleLog entry alone, with no role change", async () => {
    await deny(setDoc(doc(as("ownerA"), "companies/A/members/techA/roleLog/log1"), LOG("ownerA", "dispatcher", "given")));
  });
  test("allowed: the owner takes an extra role back (logged as taken, activeRole reset in the same write)", async () => {
    await assertSucceeds(roleBatch(as("ownerA"), "A", "multiA", [], "log2", LOG("ownerA", "accountant", "taken"), { activeRole: "dispatcher" }));
  });
  test("refused: taking a role while the person still works in it (activeRole left on a role he no longer holds)", async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "companies/A/members/multiA"), { activeRole: "accountant" }));
    await deny(roleBatch(as("ownerA"), "A", "multiA", [], "log2", LOG("ownerA", "accountant", "taken")));
  });
  test("roleLog is add-only and read by the owner only", async () => {
    await assertSucceeds(roleBatch(as("ownerA"), "A", "techA", ["dispatcher"], "log1", LOG("ownerA", "dispatcher", "given")));
    await assertSucceeds(getDoc(doc(as("ownerA"), "companies/A/members/techA/roleLog/log1")));
    await deny(getDoc(doc(as("techA"), "companies/A/members/techA/roleLog/log1")));
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/techA/roleLog/log1"), { role: "accountant" }));
    await deny(deleteDoc(doc(as("ownerA"), "companies/A/members/techA/roleLog/log1")));
  });
  test("allowed: the owner lists a member's roleLog; refused: a technician lists it", async () => {
    await assertSucceeds(roleBatch(as("ownerA"), "A", "techA", ["dispatcher"], "log1", LOG("ownerA", "dispatcher", "given")));
    await assertSucceeds(getDocs(collection(as("ownerA"), "companies/A/members/techA/roleLog")));
    await deny(getDocs(collection(as("techA"), "companies/A/members/techA/roleLog")));
  });
  test("refused: a member update alone that points roleLogId at an OLD existing entry that matches the change", async () => {
    // log1 = "dispatcher given", log2 = "dispatcher taken". Now roleLogId is log2 and roles is empty.
    await assertSucceeds(roleBatch(as("ownerA"), "A", "techA", ["dispatcher"], "log1", LOG("ownerA", "dispatcher", "given")));
    await assertSucceeds(roleBatch(as("ownerA"), "A", "techA", [], "log2", LOG("ownerA", "dispatcher", "taken")));
    // Giving "dispatcher" again, re-using log1 (it exists and matches): only the "entry must be NEW" check refuses it.
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { roles: ["dispatcher"], roleLogId: "log1" }));
  });
  test("refused: re-using an old roleLog id for a new change", async () => {
    await assertSucceeds(roleBatch(as("ownerA"), "A", "techA", ["dispatcher"], "log1", LOG("ownerA", "dispatcher", "given")));
    await deny(roleBatch(as("ownerA"), "A", "techA", ["dispatcher", "accountant"], "log1", LOG("ownerA", "accountant", "given")));
  });
  test("refused: the owner points roleLogId at a new entry with no role change (also with other fields)", async () => {
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { roleLogId: "log9" }));
    const db = as("ownerA");
    const b = writeBatch(db);
    b.update(doc(db, "companies/A/members/techA"), { roleLogId: "log9", name: "T9" });
    b.set(doc(db, "companies/A/members/techA/roleLog/log9"), LOG("ownerA", "dispatcher", "given"));
    await deny(b.commit());
  });
});

describe("SR15 one active role at a time", () => {
  test("allowed: a person switches his own active role to an extra role he holds", async () => {
    await assertSucceeds(updateDoc(doc(as("multiA"), "companies/A/members/multiA"), { activeRole: "accountant" }));
  });
  test("refused: switching to a role he does not hold", async () => {
    await deny(updateDoc(doc(as("multiA"), "companies/A/members/multiA"), { activeRole: "owner" }));
  });
  test("refused: switching and changing another field at once", async () => {
    await deny(updateDoc(doc(as("multiA"), "companies/A/members/multiA"), { activeRole: "accountant", roles: ["accountant", "supervisor"] }));
  });
  test("refused: a turned-off member switches his own active role", async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "companies/A/members/offA"), { roles: ["dispatcher"] }));
    await deny(updateDoc(doc(as("offA"), "companies/A/members/offA"), { activeRole: "dispatcher" }));
  });
  test("refused: switching another person's active role (not owner)", async () => {
    await deny(updateDoc(doc(as("techA"), "companies/A/members/multiA"), { activeRole: "accountant" }));
  });
  test("an owner working in his extra role has no owner power until he switches back", async () => {
    await deny(updateDoc(doc(as("ownerTechA"), "companies/A/config/main"), { companyName: "x" }));
    await assertSucceeds(updateDoc(doc(as("ownerTechA"), "companies/A/members/ownerTechA"), { activeRole: "owner" }));
    await assertSucceeds(updateDoc(doc(as("ownerTechA"), "companies/A/config/main"), { companyName: "x" }));
  });
  test("refused: a stored activeRole the person does not hold gives no power", async () => {
    await deny(updateDoc(doc(as("fakeA"), "companies/A/config/main"), { companyName: "x" }));
  });
});

describe("owner decision: private member details (private/main)", () => {
  test("allowed: a technician reads a coworker's member doc (public card)", async () => {
    await assertSucceeds(getDoc(doc(as("techA"), "companies/A/members/dispA")));
  });
  test("refused: a technician reads a coworker's private doc", async () => {
    await deny(getDoc(doc(as("techA"), "companies/A/members/dispA/private/main")));
  });
  test("refused: a dispatcher reads a technician's private doc; a stranger and another company's owner too", async () => {
    await deny(getDoc(doc(as("dispA"), "companies/A/members/techA/private/main")));
    await deny(getDoc(doc(as("stranger"), "companies/A/members/techA/private/main")));
    await deny(getDoc(doc(as("ownerB"), "companies/A/members/techA/private/main")));
  });
  test("refused: a technician lists a coworker's private collection", async () => {
    await deny(getDocs(collection(as("techA"), "companies/A/members/dispA/private")));
  });
  test("allowed: a person reads his own private doc (also when turned off)", async () => {
    await assertSucceeds(getDoc(doc(as("techA"), "companies/A/members/techA/private/main")));
    await assertSucceeds(getDoc(doc(as("offA"), "companies/A/members/offA/private/main")));
  });
  test("allowed: the main owner and a second owner read anyone's private doc", async () => {
    await assertSucceeds(getDoc(doc(as("ownerA"), "companies/A/members/techA/private/main")));
    await assertSucceeds(getDoc(doc(as("owner2A"), "companies/A/members/dispA/private/main")));
  });
  test("refused: an owner working in his extra role (technician) reads a private doc", async () => {
    await deny(getDoc(doc(as("ownerTechA"), "companies/A/members/techA/private/main")));
  });
  test("refused: a member doc write that contains a private field (create and update)", async () => {
    await deny(createBatch(as("ownerA"), "companies/A/members/newA", { name: "New", role: "technician", active: true, address: "9 Home St" }, "c1", CLOG("ownerA", "technician")));
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { tssaCertNumber: "TEST-2" }));
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { credentials: [] }));
  });
  test("allowed: the owner adds a person with public card + private doc in one batch (phone stays public)", async () => {
    await assertSucceeds(createBatch(as("ownerA"), "companies/A/members/newA",
      { name: "New", role: "technician", active: true, phone: "555-0100", gasLicence: "G3", trade: "hvac" }, "c1", CLOG("ownerA", "technician"),
      { address: "9 Home St", tssaCertNumber: "TEST-3", email: "new@example.com" }));
  });
  test("refused: a member doc write with a field name not on the public list (whitelist)", async () => {
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { homeAddress2: "x" }));
    await deny(createBatch(as("ownerA"), "companies/A/members/newA", { name: "New", role: "technician", active: true, homeAddress2: "x" }, "c1", CLOG("ownerA", "technician")));
  });
  test("tssaOnFile (public flag): refused for a technician on himself; allowed for the owner; must be true/false", async () => {
    await deny(updateDoc(doc(as("techA"), "companies/A/members/techA"), { tssaOnFile: true }));
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { tssaOnFile: true }));
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { tssaOnFile: "yes" }));
  });
  test("refused: a private doc for a person who has no member doc", async () => {
    await deny(setDoc(doc(as("ownerA"), "companies/A/members/ghost/private/main"), { address: "x" }));
  });
  test("refused: a person edits his own private doc; a dispatcher edits another's", async () => {
    await deny(updateDoc(doc(as("techA"), "companies/A/members/techA/private/main"), { address: "new" }));
    await deny(updateDoc(doc(as("dispA"), "companies/A/members/techA/private/main"), { address: "new" }));
  });
  test("refused: role fields in the private doc", async () => {
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/techA/private/main"), { role: "owner" }));
  });
  test("refused: deleting a private doc, even by the owner", async () => {
    await deny(deleteDoc(doc(as("ownerA"), "companies/A/members/techA/private/main")));
  });
});

describe("owner decision: every role change logged; only the main owner gives or removes 'owner'", () => {
  test("refused: the owner changes a main role with no roleLog entry", async () => {
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { role: "dispatcher" }));
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { role: "dispatcher", roleLogId: "log1" }));
  });
  test("allowed: a second owner changes a non-owner main role, with a roleLog entry", async () => {
    await assertSucceeds(mainBatch(as("owner2A"), "A", "techA", "dispatcher", "log1", MAINLOG("owner2A", "dispatcher", "technician")));
  });
  test("refused: main-role log that does not match (wrong new role, wrong old role, change 'given', other byId)", async () => {
    await deny(mainBatch(as("ownerA"), "A", "techA", "dispatcher", "log1", MAINLOG("ownerA", "supervisor", "technician")));
    await deny(mainBatch(as("ownerA"), "A", "techA", "dispatcher", "log1", MAINLOG("ownerA", "dispatcher", "solo")));
    await deny(mainBatch(as("ownerA"), "A", "techA", "dispatcher", "log1", LOG("ownerA", "dispatcher", "given")));
    await deny(mainBatch(as("ownerA"), "A", "techA", "dispatcher", "log1", MAINLOG("owner2A", "dispatcher", "technician")));
  });
  test("refused: main role and extra roles changed in one write", async () => {
    await deny(mainBatch(as("ownerA"), "A", "techA", "dispatcher", "log1", MAINLOG("ownerA", "dispatcher", "technician"), { roles: ["accountant"] }));
  });
  test("refused: a second owner makes someone an owner (also with a roleLog entry)", async () => {
    await deny(mainBatch(as("owner2A"), "A", "techA", "owner", "log1", MAINLOG("owner2A", "owner", "technician")));
  });
  test("allowed: the main owner makes someone an owner, with a roleLog entry", async () => {
    await assertSucceeds(mainBatch(as("ownerA"), "A", "techA", "owner", "log1", MAINLOG("ownerA", "owner", "technician")));
  });
  test("refused: the main owner makes someone an owner with no roleLog entry", async () => {
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { role: "owner" }));
  });
  test("refused: a second owner removes the owner role from another owner (with a roleLog entry)", async () => {
    await deny(mainBatch(as("owner2A"), "A", "ownerTechA", "supervisor", "log1", MAINLOG("owner2A", "supervisor", "owner")));
  });
  test("allowed: the main owner removes the owner role from a second owner", async () => {
    await assertSucceeds(mainBatch(as("ownerA"), "A", "ownerTechA", "supervisor", "log1", MAINLOG("ownerA", "supervisor", "owner")));
  });
  test("refused: a second owner creates a member with the role 'owner'; allowed: the main owner does", async () => {
    await deny(createBatch(as("owner2A"), "companies/A/members/newA", { name: "New", role: "owner", active: true }, "c1", CLOG("owner2A", "owner")));
    await assertSucceeds(createBatch(as("ownerA"), "companies/A/members/newA", { name: "New", role: "owner", active: true }, "c1", CLOG("ownerA", "owner")));
  });
  test("allowed: a second owner creates a non-owner member", async () => {
    await assertSucceeds(createBatch(as("owner2A"), "companies/A/members/newA", { name: "New", role: "technician", active: true }, "c1", CLOG("owner2A", "technician")));
  });
  test("refused: creating a member with no roleLog entry, or with a log that does not match", async () => {
    await deny(setDoc(doc(as("ownerA"), "companies/A/members/newA"), { name: "New", role: "technician", active: true }));
    await deny(setDoc(doc(as("ownerA"), "companies/A/members/newA"), { name: "New", role: "technician", active: true, roleLogId: "c1" }));
    await deny(createBatch(as("ownerA"), "companies/A/members/newA", { name: "New", role: "technician", active: true }, "c1", CLOG("ownerA", "dispatcher")));
    await deny(createBatch(as("ownerA"), "companies/A/members/newA", { name: "New", role: "technician", active: true }, "c1", CLOG("owner2A", "technician")));
    await deny(createBatch(as("ownerA"), "companies/A/members/newA", { name: "New", role: "technician", active: true }, "c1", LOG("ownerA", "technician", "given")));
  });
  test("refused: a 'create' roleLog entry on an existing member (fake create)", async () => {
    await deny(setDoc(doc(as("ownerA"), "companies/A/members/techA/roleLog/c1"), CLOG("ownerA", "technician")));
    await deny(roleBatch(as("ownerA"), "A", "techA", ["dispatcher"], "c1", CLOG("ownerA", "dispatcher")));
  });
  test("refused: a main-role roleLog entry alone, with no member change", async () => {
    await deny(setDoc(doc(as("ownerA"), "companies/A/members/techA/roleLog/log1"), MAINLOG("ownerA", "dispatcher", "technician")));
  });
});

describe("review fixes: owner doc create, roleLog server time, field types, private whitelist", () => {
  const NEW = { name: "New", role: "technician", active: true };
  test("refused: a second owner creates the missing main-owner doc as a technician (lock-out) or as an owner", async () => {
    await deny(createBatch(as("owner2G"), "companies/G/members/ghost", { name: "Ghost", role: "technician", active: true }, "c1", CLOG("owner2G", "technician")));
    await deny(createBatch(as("owner2G"), "companies/G/members/ghost", { name: "Ghost", role: "owner", active: true }, "c1", CLOG("owner2G", "owner")));
  });
  test("allowed: the same second owner creates an ordinary member", async () => {
    await assertSucceeds(createBatch(as("owner2G"), "companies/G/members/newG", NEW, "c1", CLOG("owner2G", "technician")));
  });
  test("refused: roleLog.at chosen by the phone (backdated Timestamp, ISO text, a map)", async () => {
    const old = Timestamp.fromDate(new Date("2020-01-01T00:00:00Z"));
    await deny(createBatch(as("ownerA"), "companies/A/members/newA", NEW, "c1", Object.assign(CLOG("ownerA", "technician"), { at: old })));
    await deny(roleBatch(as("ownerA"), "A", "techA", ["dispatcher"], "log1", Object.assign(LOG("ownerA", "dispatcher", "given"), { at: "2026-12-11T10:00:00.000Z" })));
    await deny(mainBatch(as("ownerA"), "A", "techA", "dispatcher", "log1", Object.assign(MAINLOG("ownerA", "dispatcher", "technician"), { at: { seconds: 1 } })));
  });
  test("refused: wrong types or sizes on the member doc (one case each)", async () => {
    const bad = [
      { name: 5 }, { name: "x".repeat(101) }, { phone: "1".repeat(41) }, { teamId: 7 }, { teamIds: "t1" },
      { teamIds: Array(21).fill("t") }, { trade: "x".repeat(41) }, { gasLicence: "G2-123456" }, { gasLicence: "x".repeat(11) },
      { supervisorId: 3 }, { skillsSignOffs: { a: 1 } }, { skillsSignOffs: [{ taskType: "vent", address: "1 Home St" }] },
      { skillsSignOffs: Array(5).fill({ taskType: "vent" }) }, { skillsSignOffs: ["x"] },
      { createdAt: 5 }, { signOutAt: true }, { setupOwner: "yes" }, { setupDuplicateOf: 9 }, { roleLogId: 1 },
    ];
    for (const b of bad) await deny(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), b));
    await deny(createBatch(as("ownerA"), "companies/A/members/newA", Object.assign({}, NEW, { active: "true" }), "c1", CLOG("ownerA", "technician")));
    await deny(createBatch(as("ownerA"), "companies/A/members/newA", Object.assign({}, NEW, { name: ["x"] }), "c1", CLOG("ownerA", "technician")));
  });
  test("allowed: real app values pass the type checks", async () => {
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), {
      gasLicence: "none", supervisorId: null, setupDuplicateOf: null, setupOwner: true, createdAt: "2026-12-11T14:03:00.000Z",
      skillsSignOffs: [{ taskType: "vent", at: "2026-12-01", byId: "ownerA", byName: "Olga" }],
    }));
    for (const g of ["G1", "G2", "G3"]) await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { gasLicence: g }));
  });
  test("private/main: unknown field and wrong types refused; real fields allowed", async () => {
    const p = "companies/A/members/techA/private/main";
    await deny(updateDoc(doc(as("ownerA"), p), { favouriteColour: "red" }));
    await deny(updateDoc(doc(as("ownerA"), p), { email: 5 }));
    await deny(updateDoc(doc(as("ownerA"), p), { credentials: "x" }));
    await deny(updateDoc(doc(as("ownerA"), p), { electricalLicence: { type: "309A", ssn: "1" } }));
    await assertSucceeds(updateDoc(doc(as("ownerA"), p), {
      email: "t@example.com", credentials: [], electricalLicence: { type: "309A", number: "TEST-1", expires: "" }, plumbingLicence: null,
      contractorProvince: "Ontario", contractorRegNumber: "TEST-REG", inviteCode: "abc",
    }));
  });
});

describe("owner decision: only the main owner turns off or switches another owner", () => {
  test("refused: a second owner turns off another owner", async () => {
    await deny(updateDoc(doc(as("owner2A"), "companies/A/members/ownerTechA"), { active: false }));
  });
  test("refused: a second owner switches another owner's active role to technician", async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "companies/A/members/ownerTechA"), { activeRole: "owner" }));
    await deny(updateDoc(doc(as("owner2A"), "companies/A/members/ownerTechA"), { activeRole: "technician" }));
  });
  test("allowed: the main owner switches another owner's active role; turning off is refused for both owners (setMemberState only)", async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "companies/A/members/ownerTechA"), { activeRole: "owner" }));
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/members/ownerTechA"), { activeRole: "technician" }));
    // Dec 19 2026: the active flag is changed only by the callable setMemberState (before: allowed here).
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/owner2A"), { active: false }));
    await assertSucceeds(updateDoc(doc(as("ownerTechA"), "companies/A/members/ownerTechA"), { activeRole: "owner" }));
    await deny(updateDoc(doc(as("ownerTechA"), "companies/A/members/techA"), { active: false }));
  });
  test("allowed: the main owner gives another owner an extra role and switches him to it (with roleLog)", async () => {
    await assertSucceeds(roleBatch(as("ownerA"), "A", "owner2A", ["technician"], "log1", LOG("ownerA", "technician", "given"), { activeRole: "technician" }));
  });
  test("refused: a second owner gives another owner an extra role and switches him to it in one batch", async () => {
    await deny(roleBatch(as("owner2A"), "A", "ownerTechA", ["technician", "dispatcher"], "log1", LOG("owner2A", "dispatcher", "given"), { activeRole: "dispatcher" }));
  });
});

// S-auth (Dec 2026): only a verified e-mail counts as signed in; a token signed in before the member's last sign-out
// (members/{uid}.signOutAt, whole seconds as text, written only by server code) gets no power. W2: no client writes
// signOutAt.
describe("S-auth: verified e-mail, sign-out time (signOutAt) and W2 server-only signOutAt", () => {
  const NOW = Math.floor(Date.now() / 1000);
  const tok = (uid, claims) => env.authenticatedContext(uid, claims).firestore();
  const setSignOut = (uid, v) => env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `companies/A/members/${uid}`), { signOutAt: v }));
  test("refused: an unverified e-mail (claim false or missing) reads and writes nothing; the same person verified is allowed", async () => {
    for (const claims of [{ email_verified: false, auth_time: NOW }, { auth_time: NOW }]) {
      await deny(getDoc(doc(tok("techA", claims), "companies/A")));
      await deny(getDoc(doc(tok("techA", claims), "companies/A/members/techA")));
      await deny(getDoc(doc(tok("techA", claims), "userCompanies/techA")));
      await deny(getDocs(collection(tok("ownerA", claims), "companies/A/members")));
      await deny(updateDoc(doc(tok("ownerA", claims), "companies/A/members/techA"), { name: "T2" }));
      await deny(updateDoc(doc(tok("multiA", claims), "companies/A/members/multiA"), { activeRole: "accountant" }));
      await deny(getDoc(doc(tok("techA", claims), "companies/A/jobs/j1")));
    }
    await assertSucceeds(getDoc(doc(as("techA"), "companies/A")));
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { name: "T2" }));
  });
  test("refused: a token signed in BEFORE signOutAt (read and write, own doc too); allowed: signed in at / after it, or null", async () => {
    await setSignOut("techA", String(NOW + 3600));              // signed out an hour after this token's sign-in
    await deny(getDoc(doc(as("techA"), "companies/A")));
    await deny(getDoc(doc(as("techA"), "companies/A/members/techA")));
    await deny(getDocs(collection(as("techA"), "companies/A/members")));
    await deny(getDoc(doc(as("techA"), "companies/A/jobs/j1")));
    await setSignOut("ownerA", String(NOW + 3600));
    await deny(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { name: "T2" }));
    await deny(getDoc(doc(as("ownerA"), "companies/A/members/techA/private/main")));
    await assertSucceeds(updateDoc(doc(tok("ownerA", { email_verified: true, auth_time: NOW + 3600 }), "companies/A/members/techA"), { name: "T3" }));
    await setSignOut("techA", String(NOW - 3600));              // signed out before this sign-in
    await assertSucceeds(getDoc(doc(as("techA"), "companies/A")));
    await assertSucceeds(getDoc(doc(as("techA"), "companies/A/members/techA")));
    await setSignOut("techA", null);
    await assertSucceeds(getDoc(doc(as("techA"), "companies/A")));
    await assertSucceeds(getDoc(doc(as("techA"), "companies/A/jobs/j1")));
  });
  test("refused (fail safe): a signOutAt that int() cannot read, or not text ('x', ISO text, a number)", async () => {
    for (const v of ["x", "2026-02-01T10:00:00Z", 5]) {
      await setSignOut("techA", v);
      await deny(getDoc(doc(as("techA"), "companies/A")));
      await deny(getDoc(doc(as("techA"), "companies/A/members/techA")));
    }
  });
  test("W2 refused: the main owner and a second owner set, change or null signOutAt (others' and their own); no create with it", async () => {
    await setSignOut("dispA", String(NOW - 3600));
    for (const o of ["ownerA", "owner2A"]) {
      await deny(updateDoc(doc(as(o), "companies/A/members/techA"), { signOutAt: "9999999999" }));
      await deny(updateDoc(doc(as(o), "companies/A/members/techA"), { signOutAt: null }));
      await deny(updateDoc(doc(as(o), "companies/A/members/dispA"), { signOutAt: String(NOW + 60) }));
      await deny(updateDoc(doc(as(o), "companies/A/members/dispA"), { signOutAt: null }));
      await deny(updateDoc(doc(as(o), "companies/A/members/ownerA"), { signOutAt: "x" }));
      await deny(updateDoc(doc(as(o), `companies/A/members/${o}`), { signOutAt: null }));
    }
    for (const v of [null, String(NOW)]) {
      await deny(createBatch(as("ownerA"), "companies/A/members/newA", { name: "N", role: "technician", active: true, signOutAt: v },
        "c1", CLOG("ownerA", "technician")));
    }
    await assertSucceeds(createBatch(as("ownerA"), "companies/A/members/newA", { name: "N", role: "technician", active: true },
      "c1", CLOG("ownerA", "technician")));
  });
  test("W2 allowed: owner edits of other fields on a doc that has signOutAt (unchanged); the person's own role switch", async () => {
    await setSignOut("dispA", String(NOW - 3600));
    await assertSucceeds(updateDoc(doc(as("owner2A"), "companies/A/members/dispA"), { name: "Dina 2" }));
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/members/dispA"), { name: "Dina 3", phone: "1" }));
    await setSignOut("multiA", String(NOW - 3600));
    await assertSucceeds(updateDoc(doc(as("multiA"), "companies/A/members/multiA"), { activeRole: "accountant" }));
    await deny(updateDoc(doc(as("multiA"), "companies/A/members/multiA"), { activeRole: "dispatcher", signOutAt: null }));
  });
});

// PART 3 (functions d413e62): redeemInvite writes inviteName (what the owner typed) and nameConfirmed (false until
// confirmMemberName). Both are SERVER-ONLY, like signOutAt.
describe("PART 3: inviteName / nameConfirmed are server-only member fields", () => {
  const seedInv = () => env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "companies/A/members/techA"),
    { inviteName: "Tariq K", nameConfirmed: false }));
  test("allowed: the owners edit the name, phone, extra role and active role of a member who has inviteName + nameConfirmed false", async () => {
    await seedInv();
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { name: "Tariq Khan", phone: "1" }));
    await assertSucceeds(roleBatch(as("owner2A"), "A", "techA", ["dispatcher"], "log1", LOG("owner2A", "dispatcher", "given")));
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { activeRole: "dispatcher" }));
  });
  test("refused: an owner (main or second) or the person sets nameConfirmed true, changes or removes inviteName", async () => {
    await seedInv();
    for (const o of ["ownerA", "owner2A"]) {
      await deny(updateDoc(doc(as(o), "companies/A/members/techA"), { nameConfirmed: true }));
      await deny(updateDoc(doc(as(o), "companies/A/members/techA"), { inviteName: "Someone Else" }));
      await deny(updateDoc(doc(as(o), "companies/A/members/techA"), { inviteName: deleteField() }));
      await deny(updateDoc(doc(as(o), "companies/A/members/dispA"), { inviteName: "D", nameConfirmed: true }));
    }
    await deny(updateDoc(doc(as("techA"), "companies/A/members/techA"), { nameConfirmed: true }));
  });
  test("refused: a client create with inviteName or nameConfirmed", async () => {
    for (const extra of [{ inviteName: "N" }, { nameConfirmed: false }, { nameConfirmed: true }]) {
      await deny(createBatch(as("ownerA"), "companies/A/members/newA", Object.assign({ name: "N", role: "technician", active: true }, extra),
        "c1", CLOG("ownerA", "technician")));
    }
  });
});

// Pause / Remove a worker (owner decisions, ROADMAP "Removing a worker", Dec 19 2026): the callable setMemberState
// (functions/lib/memberState.js) writes active, memberState, memberStateAt, memberStateBy and signOutAt. The app can
// never write memberState*, and never change `active` (so a paused or removed person can't be turned back on by the app,
// and nobody can be turned off without the sign-out and the audit line).
describe("Pause / Remove: memberState fields are server-only; active changes only through setMemberState", () => {
  const NOW = Math.floor(Date.now() / 1000);
  const seedStates = () => env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await updateDoc(doc(db, "companies/A/members/techA"), { active: false, memberState: "paused", memberStateAt: "2026-12-19T10:00:00.000Z",
      memberStateBy: "ownerA", signOutAt: String(NOW - 60) });
    await updateDoc(doc(db, "companies/A/members/dispA"), { active: false, memberState: "left", memberStateAt: "2026-12-19T10:00:00.000Z",
      memberStateBy: "ownerA", signOutAt: String(NOW - 60) });
  });
  test("refused: the main owner and a second owner turn a paused or removed member back on (also with memberState removed)", async () => {
    await seedStates();
    for (const o of ["ownerA", "owner2A"]) {
      for (const who of ["techA", "dispA"]) {
        await deny(updateDoc(doc(as(o), `companies/A/members/${who}`), { active: true }));
        await deny(updateDoc(doc(as(o), `companies/A/members/${who}`), { active: true, memberState: deleteField() }));
        await deny(updateDoc(doc(as(o), `companies/A/members/${who}`), { active: true, memberState: deleteField(), memberStateAt: deleteField(), memberStateBy: deleteField() }));
      }
    }
  });
  test("refused: an owner sets, changes or removes memberState / memberStateAt / memberStateBy", async () => {
    await seedStates();
    for (const o of ["ownerA", "owner2A"]) {
      await deny(updateDoc(doc(as(o), "companies/A/members/techA"), { memberState: "left" }));
      await deny(updateDoc(doc(as(o), "companies/A/members/dispA"), { memberState: "paused" }));
      await deny(updateDoc(doc(as(o), "companies/A/members/techA"), { memberState: deleteField() }));
      await deny(updateDoc(doc(as(o), "companies/A/members/techA"), { memberStateAt: "2027-01-01T00:00:00.000Z" }));
      await deny(updateDoc(doc(as(o), "companies/A/members/techA"), { memberStateBy: "owner2A-x" }));
      // on an active member: no "pause" from the app (with or without turning him off)
      await deny(updateDoc(doc(as(o), "companies/A/members/multiA"), { memberState: "paused" }));
      await deny(updateDoc(doc(as(o), "companies/A/members/multiA"), { active: false, memberState: "paused" }));
    }
  });
  test("refused: the paused or removed person turns himself back on, or clears memberState (fresh token)", async () => {
    await seedStates();
    for (const who of ["techA", "dispA"]) {
      await deny(updateDoc(doc(as(who), `companies/A/members/${who}`), { active: true }));
      await deny(updateDoc(doc(as(who), `companies/A/members/${who}`), { memberState: deleteField() }));
    }
  });
  test("rejoinedAt (rejoin 'check again' note) is server-only: an owner can't set, change or remove it; a create can't carry it", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), "companies/A/members/multiA"), { rejoinedAt: "2026-12-19T10:00:00.000Z" });
    });
    for (const o of ["ownerA", "owner2A"]) {
      await deny(updateDoc(doc(as(o), "companies/A/members/multiA"), { rejoinedAt: deleteField() }));
      await deny(updateDoc(doc(as(o), "companies/A/members/multiA"), { rejoinedAt: "2027-01-01T00:00:00.000Z" }));
      await deny(updateDoc(doc(as(o), "companies/A/members/techA"), { rejoinedAt: "2027-01-01T00:00:00.000Z" }));
    }
    await deny(createBatch(as("ownerA"), "companies/A/members/newA", { name: "N", role: "technician", active: true, rejoinedAt: "2026-12-19T10:00:00.000Z" },
      "c1", CLOG("ownerA", "technician")));
    // The other fields of that member can still be edited by the owner (the marker does not lock the card).
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/members/multiA"), { trade: "gas" }));
  });
  test("refused: a client create with memberState, memberStateAt or memberStateBy", async () => {
    for (const extra of [{ memberState: "left" }, { memberState: "paused" }, { memberStateAt: "2026-12-19T10:00:00.000Z" }, { memberStateBy: "ownerA" }]) {
      await deny(createBatch(as("ownerA"), "companies/A/members/newA", Object.assign({ name: "N", role: "technician", active: true }, extra),
        "c1", CLOG("ownerA", "technician")));
    }
  });
  test("refused: a paused or removed person reads the company, the member list or a job (fresh token); allowed: his own member doc", async () => {
    await seedStates();
    for (const who of ["techA", "dispA"]) {
      await deny(getDoc(doc(as(who), "companies/A")));
      await deny(getDocs(collection(as(who), "companies/A/members")));
      await deny(getDoc(doc(as(who), "companies/A/jobs/j1")));
      // The boot reads his own doc to tell "paused / removed" from "no connection" (src/server/js/late/01-boot.js).
      await assertSucceeds(getDoc(doc(as(who), `companies/A/members/${who}`)));
    }
  });
  test("allowed: owners still edit the name / phone of a paused or removed member (his card and history stay); members list them", async () => {
    await seedStates();
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/members/techA"), { name: "Tariq K.", phone: "2" }));
    await assertSucceeds(updateDoc(doc(as("owner2A"), "companies/A/members/dispA"), { name: "Dina K." }));
    await assertSucceeds(getDocs(collection(as("multiA"), "companies/A/members")));
  });
});

// COST: Firestore evaluates at most 1000 expressions per write. These are the heaviest ALLOWED member writes (every
// public field filled, 4 skills sign-off rows, roleLog batch): they must pass (no refusal from the limit). Measured margin
// is in the 10-company.rules COST note / the S2 report.
describe("cost: the heaviest allowed member writes stay under the 1000-expression limit", () => {
  const ROWS = (by, name, at) => ["vent", "gas_line", "appliance", "meter"].map((t) => ({ taskType: t, at, byId: by, byName: name }));
  const FULL = {
    name: "Full Person", phone: "519-555-0199", teamId: "t1", teamIds: ["t1", "t2"], trade: "hvac", gasLicence: "G3",
    supervisorId: "ownerA", tssaOnFile: true, createdAt: "2026-01-01T10:00:00Z", signOutAt: null, setupOwner: false,
    setupDuplicateOf: null, skillsSignOffs: ROWS("ownerA", "Olga", "2026-01-02"),
  };
  const PRIV = {
    email: "full@example.com", address: "9 Long Street, London, ON", tssaCertNumber: "TEST-123", credentials: [{ name: "x" }],
    electricalLicence: { type: "309A", number: "E-1", expires: "2027-01-01" }, plumbingLicence: { type: "306A", number: "P-1", expires: "2027-01-01" },
    contractorProvince: "ON", contractorRegNumber: "R-1", inviteCode: "INV-1",
  };
  const seedFull = () => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "companies/A/members/fullA"),
    Object.assign({ role: "technician", roles: ["dispatcher", "accountant"], activeRole: "technician", active: true, roleLogId: "old" }, FULL,
      // server-only fields as server code writes them (S-auth signOutAt, PART 3 invite fields): the worst case for owner edits
      { signOutAt: String(Math.floor(Date.now() / 1000) - 3600), inviteName: "Full P", nameConfirmed: false })));

  test("allowed: create a person with every public field, 4 sign-off rows, every private field and the roleLog entry", async () => {
    // signOutAt is server-only (W2, S-auth): never in a client create.
    const { signOutAt, ...noSignOut } = FULL;
    await assertSucceeds(createBatch(as("ownerA"), "companies/A/members/fullNew",
      Object.assign({ role: "technician", active: true }, noSignOut), "c1", CLOG("ownerA", "technician"), PRIV));
  });
  test("allowed: on a fully filled person, the owner gives an extra role (roleLog) and changes the name", async () => {
    await seedFull();
    await assertSucceeds(roleBatch(as("owner2A"), "A", "fullA", ["dispatcher", "accountant", "supervisor"], "log1",
      LOG("owner2A", "supervisor", "given"), { name: "Full Person 2" }));
  });
  test("allowed: on a fully filled person, the owner changes the main role (roleLog), the active role and the phone", async () => {
    await seedFull();
    await assertSucceeds(mainBatch(as("owner2A"), "A", "fullA", "solo", "log1", MAINLOG("owner2A", "solo", "technician"),
      { activeRole: "solo", phone: "1" }));
  });
  test("allowed: on a fully filled person, the owner rewrites all 4 sign-off rows and every other detail field", async () => {
    await seedFull();
    await assertSucceeds(updateDoc(doc(as("owner2A"), "companies/A/members/fullA"), {
      name: "N2", phone: "2", teamId: "t2", teamIds: ["t2"], trade: "gas", gasLicence: "G2", supervisorId: "owner2A", tssaOnFile: false,
      createdAt: "2026-01-03T10:00:00Z", setupOwner: true, setupDuplicateOf: "x",
      skillsSignOffs: ROWS("owner2A", "Omar", "2026-03-01") }));
  });
  test("allowed: a fully filled person with 2 extra roles switches his own active role", async () => {
    await seedFull();
    await assertSucceeds(updateDoc(doc(as("fullA"), "companies/A/members/fullA"), { activeRole: "accountant" }));
  });
  // Boundary: a role-group change (here: activeRole; before Dec 19 2026 it was `active`, which the app may no longer
  // change) with detail fields and 2 sign-off rows still fits.
  test("allowed (boundary): the owner switches a fully filled person's active role, changes the name and sets 2 sign-off rows", async () => {
    await seedFull();
    await assertSucceeds(updateDoc(doc(as("owner2A"), "companies/A/members/fullA"), {
      activeRole: "dispatcher", name: "Full Person Off", skillsSignOffs: ROWS("owner2A", "Omar", "2026-04-01").slice(0, 2) }));
  });
  // KNOWN LIMIT (documented on purpose): a change to the role group (role, roles, active, activeRole) together with the
  // detail fields AND 4 full sign-off rows costs more than 1000 expressions, so Firestore refuses it BY THE COST LIMIT,
  // not by a rule. Step A5 must save role / roles / active / activeRole changes as their own write (server/README.md).
  // This test asserts the limit message: if a later step makes the rules cheaper (or the A5 split lands), it fails -
  // then update or remove it.
  // Dec 19 2026: the app may no longer change `active` (setMemberState only), so the role-group change here is activeRole
  // (before: turning a person back on).
  test("known limit: switching the active role + setupDuplicateOf null + name + 4 sign-off rows in ONE write hits the cost limit", async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "companies/A/members/fullA"),
      Object.assign({ role: "technician", roles: ["dispatcher", "accountant"], activeRole: "technician", roleLogId: "old" },
        FULL, { active: true, setupDuplicateOf: "dupOf1" })));
    const e = await assertFails(updateDoc(doc(as("owner2A"), "companies/A/members/fullA"), {
      activeRole: "dispatcher", setupDuplicateOf: null, name: "Full Person Back", skillsSignOffs: ROWS("owner2A", "Omar", "2026-05-01") }));
    assert.ok(String((e && e.message) || "").includes("maximum of 1000"),
      "expected a refusal by the 1000-expression cost limit (see the comment above); got: " + (e && e.message));
  });
});
