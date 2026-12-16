// Step S8 tests: confidentiality pledge (SR14) and the helper pledge_accepted(cid) for owner decision 10
// ("The app is blocked until the pledge is accepted"; other parts call the helper later).
// Every rule has at least one "allowed" and one "refused" case.
// Run with: npm test (local emulator, no Firebase account).
//
// This file uses its own emulator project ids (demo-saferoutine-pledge, and demo-saferoutine-pledge-probe
// for the helper test), so other test files that clear their data cannot wipe this file's data.
"use strict";
const { test, describe, before, after, beforeEach } = require("node:test");
const fs = require("fs");
const path = require("path");
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where,
  serverTimestamp, Timestamp,
} = require("firebase/firestore");

const PROJECT = "demo-saferoutine-pledge";
const PROBE_PROJECT = "demo-saferoutine-pledge-probe";
// The emulator address: firebase emulators:exec sets FIRESTORE_EMULATOR_HOST; default 127.0.0.1:8080.
const [HOST, PORT] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
const RULES = fs.readFileSync(path.join(__dirname, "..", "firestore.rules"), "utf8");

// Helper test only: the built rules plus one test-only path that answers pledge_accepted(cid).
// This path is NOT in the real rules; it is added to a copy used by the probe project.
function probeRules() {
  const tail = "  }\n}\n";
  if (!RULES.endsWith(tail)) throw new Error("firestore.rules does not end with the expected two closing braces");
  return RULES.slice(0, -tail.length)
    + "    match /pledgeProbe/{cid} {\n      allow get: if pledge_accepted(cid);\n    }\n" + tail;
}

// Text hashes (any text; the rules compare them with config/main). Version 1 = H1, 2 = H2 (current), 3 = H3.
const H1 = "a".repeat(64);
const H2 = "b".repeat(64);
const H3 = "c".repeat(64);
const OLD = Timestamp.fromDate(new Date("2026-12-01T10:00:00Z"));

const SEED = {
  "companies/A": { name: "Company A", ownerUid: "ownerA" },
  "companies/B": { name: "Company B", ownerUid: "ownerB" },
  "companies/N": { name: "Company N (no pledge version set)", ownerUid: "ownerN" },
  "companies/A/config/main": { companyName: "Company A", pledgeVersion: 2, pledgeTextHash: H2 },
  "companies/B/config/main": { companyName: "Company B", pledgeVersion: 2, pledgeTextHash: H2 },
  "companies/N/config/main": { companyName: "Company N" },
  "companies/A/members/ownerA": { name: "Olga", role: "owner", active: true },
  "companies/A/members/owner2A": { name: "Omar", role: "owner", active: true },
  "companies/A/members/techA": { name: "Tariq", role: "technician", active: true },
  "companies/A/members/dispA": { name: "Dina", role: "dispatcher", active: true },
  "companies/A/members/offA": { name: "Old", role: "technician", active: false },
  // A sign-in id with "_" (should never happen; the rule refuses it so create and get agree).
  "companies/A/members/bad_uid": { name: "Bad", role: "technician", active: true },
  // Owner who switched to his extra role "technician": no owner powers until he switches back (SR15).
  "companies/A/members/ownerTechA": { name: "Otto", role: "owner", roles: ["technician"], activeRole: "technician", active: true },
  "companies/B/members/ownerB": { name: "Bob", role: "owner", active: true },
  "companies/N/members/ownerN": { name: "Nora", role: "owner", active: true },
  "companies/N/members/techN": { name: "Ned", role: "technician", active: true },
  // Existing acceptances (written with rules off, as if accepted earlier).
  "companies/A/pledges/dispA_2": { uid: "dispA", version: 2, acceptedAt: OLD, textHash: H2 },
  "companies/A/pledges/offA_2": { uid: "offA", version: 2, acceptedAt: OLD, textHash: H2 },
  "companies/A/pledges/techA_1": { uid: "techA", version: 1, acceptedAt: OLD, textHash: H1 },
};

let env;
let probe;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: RULES, host: HOST, port: Number(PORT) },
  });
  probe = await initializeTestEnvironment({
    projectId: PROBE_PROJECT,
    firestore: { rules: probeRules(), host: HOST, port: Number(PORT) },
  });
});

after(async () => {
  if (env) await env.cleanup();
  if (probe) await probe.cleanup();
});

async function seed(e) {
  await e.clearFirestore();
  await e.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [p, data] of Object.entries(SEED)) await setDoc(doc(db, p), data);
  });
}

beforeEach(async () => {
  await seed(env);
  await seed(probe);
});

const as = (uid) => env.authenticatedContext(uid, { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const P = (uid, version, textHash) => ({ uid, version, acceptedAt: serverTimestamp(), textHash });
const pledge = (db, cid, id) => doc(db, `companies/${cid}/pledges/${id}`);
const cfg = (db, cid) => doc(db, `companies/${cid}/config/main`);

describe("SR14 pledge: create (who, when, which version)", () => {
  test("allowed: a technician accepts the current version (own uid, id <uid>_<n>, server time, text hash)", async () => {
    await assertSucceeds(setDoc(pledge(as("techA"), "A", "techA_2"), P("techA", 2, H2)));
  });
  test("allowed: the owner accepts his own pledge", async () => {
    await assertSucceeds(setDoc(pledge(as("ownerA"), "A", "ownerA_2"), P("ownerA", 2, H2)));
  });
  test("refused: accepting for another person (uid and id of dispA, or own id with dispA's uid)", async () => {
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(pledge(ctx.firestore(), "A", "dispA_2")));
    await assertFails(setDoc(pledge(as("techA"), "A", "dispA_2"), P("dispA", 2, H2)));
    await assertFails(setDoc(pledge(as("techA"), "A", "techA_2"), P("dispA", 2, H2)));
    await assertFails(setDoc(pledge(as("ownerA"), "A", "dispA_2"), P("dispA", 2, H2)));
  });
  test("refused: the doc id does not match <uid>_<version>", async () => {
    await assertFails(setDoc(pledge(as("techA"), "A", "techA_3"), P("techA", 2, H2)));
    await assertFails(setDoc(pledge(as("techA"), "A", "techA"), P("techA", 2, H2)));
    await assertFails(setDoc(pledge(as("techA"), "A", "x"), P("techA", 2, H2)));
  });
  test("refused: an old or unknown version, or the version as text (the company requires 2)", async () => {
    await assertFails(setDoc(pledge(as("dispA"), "A", "dispA_1"), P("dispA", 1, H1)));
    await assertFails(setDoc(pledge(as("techA"), "A", "techA_3"), P("techA", 3, H2)));
    await assertFails(setDoc(pledge(as("techA"), "A", "techA_2"), P("techA", "2", H2)));
  });
  test("refused: a text hash that is not the current text's hash", async () => {
    await assertFails(setDoc(pledge(as("techA"), "A", "techA_2"), P("techA", 2, H1)));
  });
  test("refused: acceptedAt chosen by the phone (backdated Timestamp, ISO text, missing)", async () => {
    const ref = pledge(as("techA"), "A", "techA_2");
    await assertFails(setDoc(ref, { uid: "techA", version: 2, textHash: H2, acceptedAt: Timestamp.fromDate(new Date("2026-01-01T00:00:00Z")) }));
    await assertFails(setDoc(ref, { uid: "techA", version: 2, textHash: H2, acceptedAt: "2026-12-11T10:00:00.000Z" }));
    await assertFails(setDoc(ref, { uid: "techA", version: 2, textHash: H2 }));
  });
  test("refused: extra or missing fields", async () => {
    const ref = pledge(as("techA"), "A", "techA_2");
    await assertFails(setDoc(ref, Object.assign(P("techA", 2, H2), { role: "technician" })));
    await assertFails(setDoc(ref, { uid: "techA", version: 2, acceptedAt: serverTimestamp() }));
  });
  test("refused: a sign-in id that contains \"_\" (create and get must agree)", async () => {
    await assertFails(setDoc(pledge(as("bad_uid"), "A", "bad_uid_2"), P("bad_uid", 2, H2)));
  });
  test("refused: a turned-off member, a non-member, not signed in", async () => {
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(pledge(ctx.firestore(), "A", "offA_2")));
    await assertFails(setDoc(pledge(as("offA"), "A", "offA_2"), P("offA", 2, H2)));
    await assertFails(setDoc(pledge(as("stranger"), "A", "stranger_2"), P("stranger", 2, H2)));
    await assertFails(setDoc(pledge(anon(), "A", "x_2"), P("x", 2, H2)));
  });
  test("refused: the owner of B writes a pledge in company A (SR1)", async () => {
    await assertFails(setDoc(pledge(as("ownerB"), "A", "ownerB_2"), P("ownerB", 2, H2)));
  });
  test("refused: no required version in the company settings (nobody can accept)", async () => {
    await assertFails(setDoc(pledge(as("techN"), "N", "techN_1"), P("techN", 1, H1)));
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(cfg(ctx.firestore(), "A")));
    await assertFails(setDoc(pledge(as("techA"), "A", "techA_2"), P("techA", 2, H2)));
  });
});

describe("SR14 pledge: never changed or deleted", () => {
  test("refused: accepting the same version again (overwrite of an existing acceptance)", async () => {
    await assertFails(setDoc(pledge(as("dispA"), "A", "dispA_2"), P("dispA", 2, H2)));
  });
  test("refused: the person or the owner updates an acceptance", async () => {
    await assertFails(updateDoc(pledge(as("dispA"), "A", "dispA_2"), { acceptedAt: serverTimestamp() }));
    await assertFails(updateDoc(pledge(as("ownerA"), "A", "dispA_2"), { textHash: H3 }));
  });
  test("refused: the person or the owner deletes an acceptance", async () => {
    await assertFails(deleteDoc(pledge(as("dispA"), "A", "dispA_2")));
    await assertFails(deleteDoc(pledge(as("ownerA"), "A", "dispA_2")));
  });
});

describe("SR14 pledge: the required version (config/main, written by the owner)", () => {
  test("allowed: version bump 2 -> 3 with a new hash; the person accepts 3 again; his 2 stays", async () => {
    await assertSucceeds(updateDoc(cfg(as("ownerA"), "A"), { pledgeVersion: 3, pledgeTextHash: H3 }));
    await assertFails(setDoc(pledge(as("techA"), "A", "techA_2"), P("techA", 2, H2)));
    await assertSucceeds(setDoc(pledge(as("dispA"), "A", "dispA_3"), P("dispA", 3, H3)));
    const snap = await assertSucceeds(getDoc(pledge(as("dispA"), "A", "dispA_2")));
    if (!snap.exists()) throw new Error("the version 2 acceptance must stay");
  });
  test("allowed: first value on a config without a version; other settings edits keep the pledge fields", async () => {
    await assertSucceeds(updateDoc(cfg(as("ownerN"), "N"), { pledgeVersion: 1, pledgeTextHash: H1 }));
    await assertSucceeds(updateDoc(cfg(as("ownerA"), "A"), { companyName: "Company A Ltd" }));
  });
  test("refused (P3): the owner changes the text hash but keeps the version", async () => {
    await assertFails(updateDoc(cfg(as("ownerA"), "A"), { pledgeTextHash: H3 }));
  });
  test("refused (P4): the owner sets the version back to an old number, or keeps it equal with the bump hash", async () => {
    await assertFails(updateDoc(cfg(as("ownerA"), "A"), { pledgeVersion: 1, pledgeTextHash: H3 }));
    await assertFails(updateDoc(cfg(as("ownerA"), "A"), { pledgeVersion: 1, pledgeTextHash: H1 }));
  });
  test("refused: a text version, a version 0, or removing the fields", async () => {
    await assertFails(updateDoc(cfg(as("ownerA"), "A"), { pledgeVersion: "3", pledgeTextHash: H3 }));
    await assertFails(updateDoc(cfg(as("ownerN"), "N"), { pledgeVersion: 0, pledgeTextHash: H1 }));
    await assertFails(setDoc(cfg(as("ownerA"), "A"), { companyName: "Company A" }));
  });
  test("allowed (owner decision): a new version with the SAME text, so everyone signs again", async () => {
    // Data is reset before each test, so company N first gets version 1 here.
    await assertSucceeds(updateDoc(cfg(as("ownerN"), "N"), { pledgeVersion: 1, pledgeTextHash: H1 }));
    await assertSucceeds(updateDoc(cfg(as("ownerN"), "N"), { pledgeVersion: 2 }));
    // A person who accepted version 1 must accept again: version 2 is required now.
    const c = await assertSucceeds(getDoc(cfg(as("ownerN"), "N")));
    if (c.data().pledgeVersion !== 2 || c.data().pledgeTextHash !== H1) throw new Error("version 2 with the same text expected");
  });
  test("refused: a dispatcher or a technician changes the required version", async () => {
    await assertFails(updateDoc(cfg(as("dispA"), "A"), { pledgeVersion: 3, pledgeTextHash: H3 }));
    await assertFails(updateDoc(cfg(as("techA"), "A"), { pledgeVersion: 3, pledgeTextHash: H3 }));
  });
});

describe("SR14 pledge: read", () => {
  test("allowed: the person reads his own acceptance, and checks a version he has not accepted yet", async () => {
    await assertSucceeds(getDoc(pledge(as("dispA"), "A", "dispA_2")));
    await assertSucceeds(getDoc(pledge(as("techA"), "A", "techA_2"))); // does not exist yet
  });
  test("allowed: the person lists his own acceptances (filtered on his uid)", async () => {
    await assertSucceeds(getDocs(query(collection(as("techA"), "companies/A/pledges"), where("uid", "==", "techA"))));
  });
  test("refused: a person reads or lists another person's acceptance", async () => {
    await assertFails(getDoc(pledge(as("techA"), "A", "dispA_2")));
    await assertFails(getDocs(collection(as("techA"), "companies/A/pledges")));
    await assertFails(getDocs(query(collection(as("techA"), "companies/A/pledges"), where("uid", "==", "dispA"))));
    await assertFails(getDocs(collection(as("dispA"), "companies/A/pledges")));
  });
  test("allowed: the owner(s) read and list every acceptance of the company", async () => {
    await assertSucceeds(getDoc(pledge(as("ownerA"), "A", "dispA_2")));
    await assertSucceeds(getDocs(collection(as("ownerA"), "companies/A/pledges")));
    await assertSucceeds(getDocs(collection(as("owner2A"), "companies/A/pledges")));
  });
  test("refused: an owner working in his extra role (technician) lists every acceptance (SR15)", async () => {
    await assertFails(getDocs(collection(as("ownerTechA"), "companies/A/pledges")));
    await assertFails(getDoc(pledge(as("ownerTechA"), "A", "dispA_2")));
  });
  test("refused: the owner of B, a turned-off member (even his own), not signed in", async () => {
    await assertFails(getDocs(collection(as("ownerB"), "companies/A/pledges")));
    await assertFails(getDoc(pledge(as("ownerB"), "A", "dispA_2")));
    await assertFails(getDoc(pledge(as("offA"), "A", "offA_2")));
    await assertFails(getDoc(pledge(anon(), "A", "dispA_2")));
  });
});

describe("pledge_accepted(cid) helper for other parts (owner decision 10)", () => {
  const pdb = (uid) => (uid ? probe.authenticatedContext(uid, { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore() : probe.unauthenticatedContext().firestore());
  const ask = (uid, cid) => getDoc(doc(pdb(uid), `pledgeProbe/${cid}`));
  test("true: a member who accepted the current version", async () => {
    await assertSucceeds(ask("dispA", "A"));
  });
  test("false: a member who has not accepted (only an old version 1)", async () => {
    await assertFails(ask("techA", "A"));
  });
  test("true after accepting; false again after a version bump; true after re-accepting", async () => {
    await assertSucceeds(setDoc(doc(pdb("techA"), "companies/A/pledges/techA_2"), P("techA", 2, H2)));
    await assertSucceeds(ask("techA", "A"));
    await assertSucceeds(updateDoc(doc(pdb("ownerA"), "companies/A/config/main"), { pledgeVersion: 3, pledgeTextHash: H3 }));
    await assertFails(ask("techA", "A"));
    await assertFails(ask("dispA", "A"));
    await assertSucceeds(setDoc(doc(pdb("techA"), "companies/A/pledges/techA_3"), P("techA", 3, H3)));
    await assertSucceeds(ask("techA", "A"));
  });
  test("false: the stored hash is not the current text's hash (e.g. old data)", async () => {
    await probe.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "companies/A/pledges/dispA_2"),
      { uid: "dispA", version: 2, acceptedAt: OLD, textHash: H1 }));
    await assertFails(ask("dispA", "A"));
  });
  test("false: a turned-off member with an acceptance, a member of another company, not signed in", async () => {
    await assertFails(ask("offA", "A"));
    await assertFails(ask("ownerB", "A"));
    await assertFails(ask(null, "A"));
  });
  test("false: the company has no required version (or no settings doc)", async () => {
    await assertFails(ask("techN", "N"));
    await probe.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), "companies/A/config/main")));
    await assertFails(ask("dispA", "A"));
  });
});

test("cap: version above 1000000 refused, repair of non-int version allowed", async () => {
  const { initializeTestEnvironment, assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
  const fs = require("fs");
  const [h, p] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
  const env = await initializeTestEnvironment({ projectId: "demo-cap", firestore: { host: h, port: +p, rules: fs.readFileSync("firestore.rules", "utf8") } });
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await db.doc("companies/c1").set({ ownerUid: "o1" });
    await db.doc("companies/c1/members/o1").set({ role: "owner", active: true, name: "O" });
    await db.doc("companies/c1/config/main").set({ pledgeVersion: "1", pledgeTextHash: "h1" });
  });
  const o = env.authenticatedContext("o1", { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore();
  await assertFails(o.doc("companies/c1/config/main").update({ pledgeVersion: 2000000, pledgeTextHash: "h2" }));
  await assertSucceeds(o.doc("companies/c1/config/main").update({ pledgeVersion: 2, pledgeTextHash: "h2" }));
  await env.cleanup();
});
