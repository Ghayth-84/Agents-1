// Step S8b tests: SR16 "owner-only items, never given away" (ROADMAP lines 517-521) on the paths that exist today
// (rules/80-roles.rules, 10-company.rules, 05-helpers.rules). NOT here (not built): the manager role and the owner's
// on/off switches for manager powers - the app has neither yet (see the S8b report). SR15 "each record keeps the role it
// was done in" is a later step.
// Every rule has at least one "allowed" and one "refused" case.
// Run with: npm test (local emulator, no Firebase account). Own emulator project id, so other files cannot wipe this data.
"use strict";
const { test, describe, before, after, beforeEach } = require("node:test");
const fs = require("fs");
const path = require("path");
const { initializeTestEnvironment, assertSucceeds } = require("@firebase/rules-unit-testing");
const {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, writeBatch, serverTimestamp,
} = require("firebase/firestore");

const PROJECT = "demo-saferoutine-roles";
const EMU = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
let env;

const SEED = {
  "companies/A": { name: "Company A", ownerUid: "ownerA" },
  "companies/B": { name: "Company B", ownerUid: "ownerB" },
  "companies/A/config/main": { companyName: "Company A" },
  "companies/A/members/ownerA": { name: "Olga", role: "owner", active: true },
  "companies/A/members/owner2A": { name: "Omar", role: "owner", active: true },
  "companies/A/members/ownerTechA": { name: "Otto", role: "owner", roles: ["technician"], activeRole: "technician", active: true },
  "companies/A/members/dispA": { name: "Dina", role: "dispatcher", active: true },
  "companies/A/members/supA": { name: "Sami", role: "supervisor", active: true },
  "companies/A/members/acctA": { name: "Ann", role: "accountant", active: true },
  "companies/A/members/techA": { name: "Tariq", role: "technician", active: true },
  "companies/A/members/soloA": { name: "Sol", role: "solo", active: true },
  // Two roles (dispatcher + extra accountant), works as dispatcher now.
  "companies/A/members/multiA": { name: "Mona", role: "dispatcher", roles: ["accountant"], activeRole: "dispatcher", active: true },
  "companies/A/auditlog/a1": { at: "2026-12-01T10:00:00.000Z", by: "Olga", byId: "ownerA", type: "project", projectId: "p1", what: "Project created" },
  "companies/B/members/ownerB": { name: "Bob", role: "owner", active: true },
  "companies/B/auditlog/b1": { at: "2026-12-01T10:00:00.000Z", by: "Bob", byId: "ownerB", type: "project", what: "x" },
};
const NON_OWNERS = ["ownerTechA", "dispA", "supA", "acctA", "techA", "soloA", "multiA"];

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

describe("SR16 owner-only: reading the full audit log", () => {
  test("the owner(s) in the owner role read and list the audit log", async () => {
    await assertSucceeds(getDoc(doc(as("ownerA"), "companies/A/auditlog/a1")));
    await assertSucceeds(getDocs(collection(as("ownerA"), "companies/A/auditlog")));
    await assertSucceeds(getDoc(doc(as("owner2A"), "companies/A/auditlog/a1")));
  });
  test("every other role is refused (also an owner working in another role), and another company's owner", async () => {
    for (const u of NON_OWNERS) {
      await deny(getDoc(doc(as(u), "companies/A/auditlog/a1")));
      await deny(getDocs(collection(as(u), "companies/A/auditlog")));
    }
    await deny(getDoc(doc(as("ownerB"), "companies/A/auditlog/a1")));
    await deny(getDocs(collection(as("ownerA"), "companies/B/auditlog")));
  });
  test("audit log writes are not built yet: refused for everyone, the owner too", async () => {
    const rec = { at: "2026-12-02T10:00:00.000Z", by: "Olga", byId: "ownerA", type: "project", what: "x" };
    await deny(setDoc(doc(as("ownerA"), "companies/A/auditlog/a2"), rec));
    await deny(updateDoc(doc(as("ownerA"), "companies/A/auditlog/a1"), { what: "changed" }));
    await deny(deleteDoc(doc(as("ownerA"), "companies/A/auditlog/a1")));
    await deny(setDoc(doc(as("dispA"), "companies/A/auditlog/a3"), Object.assign({}, rec, { byId: "dispA" })));
  });
});

describe("SR16 owner-only: company ownership and deleting the company", () => {
  test("refused for every app user, the main owner too (no flow designed, README open question 3)", async () => {
    for (const u of ["ownerA", "owner2A", "dispA", "supA", "acctA"]) {
      await deny(updateDoc(doc(as(u), "companies/A"), { ownerUid: u }));
      await deny(deleteDoc(doc(as(u), "companies/A")));
    }
  });
  test("members still read the company doc (allowed case)", async () => {
    await assertSucceeds(getDoc(doc(as("dispA"), "companies/A")));
  });
});

describe("SR16 owner-only: adding / removing the manager (no manager role exists yet)", () => {
  const LOG = (byId, role, change, extra) => Object.assign({ at: serverTimestamp(), byId, role, change }, extra || {});
  test("allowed (control): the main owner adds a dispatcher with its roleLog entry", async () => {
    const db = as("ownerA");
    const b = writeBatch(db);
    b.set(doc(db, "companies/A/members/newA"), { name: "New", role: "dispatcher", active: true, roleLogId: "l1" });
    b.set(doc(db, "companies/A/members/newA/roleLog/l1"), LOG("ownerA", "dispatcher", "create"));
    await assertSucceeds(b.commit());
  });
  test("refused: a member created with the role 'manager', even by the main owner", async () => {
    const db = as("ownerA");
    const b = writeBatch(db);
    b.set(doc(db, "companies/A/members/newM"), { name: "Mgr", role: "manager", active: true, roleLogId: "l1" });
    b.set(doc(db, "companies/A/members/newM/roleLog/l1"), LOG("ownerA", "manager", "create"));
    await deny(b.commit());
  });
  test("allowed (control): the same 'main' / 'given' batches with a real role (dispatcher -> Team Leader)", async () => {
    const db = as("ownerA");
    const b1 = writeBatch(db);
    b1.update(doc(db, "companies/A/members/dispA"), { role: "supervisor", roleLogId: "l2" });
    b1.set(doc(db, "companies/A/members/dispA/roleLog/l2"), LOG("ownerA", "supervisor", "main", { from: "dispatcher" }));
    await assertSucceeds(b1.commit());
    // dispA back to the seed (a dispatcher), then the "given" batch on the same person.
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "companies/A/members/dispA"), SEED["companies/A/members/dispA"]));
    const b2 = writeBatch(db);
    b2.update(doc(db, "companies/A/members/dispA"), { roles: ["supervisor"], roleLogId: "l3" });
    b2.set(doc(db, "companies/A/members/dispA/roleLog/l3"), LOG("ownerA", "supervisor", "given"));
    await assertSucceeds(b2.commit());
  });
  test("refused: 'manager' as main role, extra role or active role", async () => {
    const db = as("ownerA");
    const b1 = writeBatch(db);
    b1.update(doc(db, "companies/A/members/dispA"), { role: "manager", roleLogId: "l2" });
    b1.set(doc(db, "companies/A/members/dispA/roleLog/l2"), LOG("ownerA", "manager", "main", { from: "dispatcher" }));
    await deny(b1.commit());
    const b2 = writeBatch(db);
    b2.update(doc(db, "companies/A/members/dispA"), { roles: ["manager"], roleLogId: "l3" });
    b2.set(doc(db, "companies/A/members/dispA/roleLog/l3"), LOG("ownerA", "manager", "given"));
    await deny(b2.commit());
    await deny(updateDoc(doc(as("dispA"), "companies/A/members/dispA"), { activeRole: "manager" }));
  });
});

describe("SR16 switches: config/main (where DATA-MODEL plans managerPowers) is written by the owner only", () => {
  test("allowed: the owner writes config/main", async () => {
    await assertSucceeds(updateDoc(doc(as("ownerA"), "companies/A/config/main"), { companyName: "Company A Ltd" }));
  });
  test("refused: any other role, also an owner working in another role, turns a power on", async () => {
    for (const u of NON_OWNERS) {
      await deny(updateDoc(doc(as(u), "companies/A/config/main"), { managerPowers: { billing: true } }));
    }
  });
});
