// Step A3 operator tool: server/tools/create-company.js (lib/createCompany.js) against the emulators. The tool is run
// as a child process, the way the operator runs it.
"use strict";
const { test, before, after } = require("node:test");
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");
const { initializeTestEnvironment } = require("@firebase/rules-unit-testing");
const { doc, getDoc, updateDoc, setDoc, serverTimestamp, writeBatch } = require("firebase/firestore");
const { PROJECT, admin, adminAuth, rulesText, hostPort } = require("./helpers");
const { parseArgs, chooseTarget } = require("../../tools/create-company");

const TOOL = path.join(__dirname, "..", "..", "tools", "create-company.js");
let db, auth, env, pledgeFile;
let seq = 0;
const uniq = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;

function run(args, envOver = {}) {
  const e = Object.assign({}, process.env, { GCLOUD_PROJECT: PROJECT }, envOver);
  for (const [k, v] of Object.entries(envOver)) if (v === undefined) delete e[k];
  return new Promise((resolve) => {
    execFile(process.execPath, [TOOL, ...args], { env: e, timeout: 60000 }, (err, stdout, stderr) => {
      resolve({ code: err ? (typeof err.code === "number" ? err.code : 1) : 0, stdout, stderr });
    });
  });
}
// --json prints one line per step: {step:"company", ...} first, then {step:"links", ...}. Merged here.
function outOf(stdout) {
  const lines = stdout.trim().split("\n").filter((l) => l.startsWith("{")).map((l) => JSON.parse(l));
  return Object.assign({}, ...lines, { steps: lines.map((l) => l.step) });
}
const base = (email, extra = []) => ["--company-name", "Acme Heating", "--owner-email", email, "--owner-name", "Ann Owner", ...extra];

before(async () => {
  ({ db } = admin());
  auth = adminAuth();
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: rulesText("firestore.rules"), ...hostPort("FIRESTORE_EMULATOR_HOST") },
  });
  pledgeFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sr-pledge-")), "pledge.txt");
  fs.writeFileSync(pledgeFile, "I keep customer data private. (test pledge)\n");
});
after(async () => { if (env) await env.cleanup(); });

test("creates the company, config, owner account (unverified, no password), member, private, roleLog, userCompanies, audit", async () => {
  const email = `${uniq("ann")}@Example.test`;
  const r = await run([...base(email, ["--paths", "gas,nolicence", "--pledge-file", pledgeFile]), "--json"]);
  assert.strictEqual(r.code, 0, r.stderr + r.stdout);
  const out = outOf(r.stdout);
  assert.deepStrictEqual(out.steps, ["company", "links"], "the company id is printed before the links are made");
  assert.strictEqual(out.projectId, PROJECT);
  assert.strictEqual(out.emulator, true);
  assert.strictEqual(out.createdAccount, true);
  assert.ok(!/password"\s*:/i.test(r.stdout), "no password printed");
  assert.match(out.resetLink, /oobCode=/);
  assert.match(out.verifyLink, /oobCode=/);
  const { cid, ownerUid: uid } = out;
  const u = await auth.getUser(uid);
  assert.strictEqual(u.email, email.toLowerCase());
  assert.strictEqual(u.emailVerified, false);
  assert.ok(!u.providerData.some((p) => p.providerId === "password") || !u.passwordHash, "no password set");
  const C = `companies/${cid}`;
  const co = (await db.doc(C).get()).data();
  assert.deepStrictEqual({ name: co.name, ownerUid: co.ownerUid, status: co.status, region: co.region },
    { name: "Acme Heating", ownerUid: uid, status: "active", region: "northamerica-northeast2" });
  const cfg = (await db.doc(`${C}/config/main`).get()).data();
  assert.deepStrictEqual(cfg, { companyName: "Acme Heating", paths: ["gas", "nolicence"], activeTheme: "hvac", trades: ["hvac"], theme: "system",
    closeReminders: [], pledgeVersion: 1, pledgeTextHash: crypto.createHash("sha256").update(fs.readFileSync(pledgeFile, "utf8")).digest("hex") });
  const m = (await db.doc(`${C}/members/${uid}`).get()).data();
  assert.deepStrictEqual(Object.keys(m).sort(), ["active", "createdAt", "name", "role", "roleLogId", "trade"]);
  assert.deepStrictEqual([m.name, m.role, m.active, m.trade], ["Ann Owner", "owner", true, "hvac"]);
  const log = (await db.doc(`${C}/members/${uid}/roleLog/${m.roleLogId}`).get()).data();
  assert.deepStrictEqual([log.change, log.role, log.byId], ["create", "owner", "operator"]);
  assert.deepStrictEqual((await db.doc(`${C}/members/${uid}/private/main`).get()).data(), { email: email.toLowerCase() });
  assert.deepStrictEqual((await db.doc(`userCompanies/${uid}`).get()).data(), { companies: { [cid]: { role: "owner", active: true } } });
  const audit = (await db.collection(`${C}/auditlog`).get()).docs.map((d) => d.data());
  assert.strictEqual(audit.length, 1);
  assert.strictEqual(audit[0].type, "company");

  // The rules accept these docs: the owner reads them and works as owner (Settings write, add a person).
  const me = env.authenticatedContext(uid, { email_verified: true }).firestore();
  assert.ok((await getDoc(doc(me, C))).exists());
  assert.ok((await getDoc(doc(me, `userCompanies/${uid}`))).exists());
  assert.ok((await getDoc(doc(me, `${C}/members/${uid}/private/main`))).exists());
  await updateDoc(doc(me, `${C}/config/main`), { companyName: "Acme Heating Ltd" });
  await updateDoc(doc(me, `${C}/config/main`), { pledgeVersion: 2, pledgeTextHash: "b".repeat(64) });
  const b = writeBatch(me);
  b.set(doc(me, `${C}/members/newTech`), { name: "New Tech", role: "technician", active: true, roleLogId: "rl1" });
  b.set(doc(me, `${C}/members/newTech/roleLog/rl1`), { at: serverTimestamp(), byId: uid, role: "technician", change: "create" });
  await b.commit();
  // The pledge (SR14): the owner accepts version 2.
  await setDoc(doc(me, `${C}/pledges/${uid}_2`), { uid, version: 2, textHash: "b".repeat(64), acceptedAt: serverTimestamp() });
});

test("an existing account (by email) is used, not made again; its other companies are kept; no reset link", async () => {
  const email = `${uniq("multi")}@example.test`;
  const first = outOf((await run([...base(email, ["--no-pledge"]), "--json"])).stdout);
  await auth.updateUser(first.ownerUid, { emailVerified: true });
  const r = await run([...base(email, ["--no-pledge", "--paths", "electrical"]), "--json"]);
  assert.strictEqual(r.code, 0, r.stderr);
  const second = outOf(r.stdout);
  assert.strictEqual(second.ownerUid, first.ownerUid);
  assert.strictEqual(second.createdAccount, false);
  assert.strictEqual(second.resetLink, undefined);
  assert.strictEqual(second.verifyLink, undefined);
  const uc = (await db.doc(`userCompanies/${first.ownerUid}`).get()).data();
  assert.deepStrictEqual(Object.keys(uc.companies).sort(), [first.cid, second.cid].sort());
  const cfg = (await db.doc(`companies/${second.cid}/config/main`).get()).data();
  assert.deepStrictEqual([cfg.activeTheme, cfg.pledgeVersion], ["electrical", undefined]);
});

test("a company id that exists is refused, nothing changed, and an account made for it is deleted again", async () => {
  const cid = uniq("fixed");
  const r1 = await run([...base(`${uniq("a")}@example.test`, ["--no-pledge", "--cid", cid]), "--json"]);
  assert.strictEqual(r1.code, 0, r1.stderr);
  const before = (await db.doc(`companies/${cid}`).get()).data();
  const email2 = `${uniq("b")}@example.test`;
  const r2 = await run(base(email2, ["--no-pledge", "--cid", cid]));
  assert.notStrictEqual(r2.code, 0);
  assert.match(r2.stderr, /already exists/);
  assert.deepStrictEqual((await db.doc(`companies/${cid}`).get()).data(), before);
  await assert.rejects(auth.getUserByEmail(email2), (e) => e.code === "auth/user-not-found");
});

test("refusals before anything is written: real project without --yes, real project with emulator variables, bad input", async () => {
  const email = `${uniq("refuse")}@example.test`;
  const a = await run(base(email, ["--no-pledge", "--project", "saferoutine-prod"]));
  assert.notStrictEqual(a.code, 0);
  assert.match(a.stderr, /REAL project "saferoutine-prod" without --yes/);
  const b = await run(base(email, ["--no-pledge", "--project", "saferoutine-prod", "--yes"]));
  assert.notStrictEqual(b.code, 0);
  assert.match(b.stderr, /is set \(unset it\)/);
  const c = await run(base(email, ["--no-pledge", "--yes"]));
  assert.match(c.stderr, /--yes is only for a real project/);
  const d = await run(base(email, []));
  assert.match(d.stderr, /exactly one of --pledge-file/);
  const e = await run(base(email, ["--no-pledge", "--paths", "gas,space"]));
  assert.match(e.stderr, /unknown path "space"/);
  const f = await run(["--company-name", "X", "--owner-email", "nope", "--owner-name", "A", "--no-pledge"]);
  assert.match(f.stderr, /not a valid email/);
  await assert.rejects(auth.getUserByEmail(email), (er) => er.code === "auth/user-not-found");
});

test("target choice (unit): default = emulator demo project; real only with --project + --yes", () => {
  const e1 = {};
  assert.deepStrictEqual(chooseTarget({}, e1), { projectId: "demo-saferoutine-app", emulator: true });
  assert.deepStrictEqual([e1.FIRESTORE_EMULATOR_HOST, e1.FIREBASE_AUTH_EMULATOR_HOST], ["127.0.0.1:8180", "127.0.0.1:9299"]);
  assert.deepStrictEqual(chooseTarget({}, { GCLOUD_PROJECT: "demo-x", FIRESTORE_EMULATOR_HOST: "h:1" }).projectId, "demo-x");
  assert.deepStrictEqual(chooseTarget({}, { GCLOUD_PROJECT: "real-x" }).projectId, "demo-saferoutine-app", "a real GCLOUD_PROJECT is never picked up");
  assert.deepStrictEqual(chooseTarget({ project: "demo-y" }, {}), { projectId: "demo-y", emulator: true });
  assert.deepStrictEqual(chooseTarget({ project: "real-x", yes: true }, {}), { projectId: "real-x", emulator: false });
  assert.throws(() => chooseTarget({ project: "real-x" }, {}), /without --yes/);
  assert.throws(() => parseArgs(["--project"]), /needs a value/);
  assert.throws(() => parseArgs(["--bogus", "1"]), /unknown option/);
});

test("--links-only makes the links again for an existing owner (after a failed link step); unknown email refused", async () => {
  const email = `${uniq("links")}@example.test`;
  const first = outOf((await run([...base(email, ["--no-pledge"]), "--json"])).stdout);
  const r = await run(["--links-only", "--owner-email", email, "--reset-link", "--json"]);
  assert.strictEqual(r.code, 0, r.stderr + r.stdout);
  const l = outOf(r.stdout);
  assert.deepStrictEqual(l.steps, ["links"]);
  assert.match(l.resetLink, /oobCode=/);
  assert.match(l.verifyLink, /oobCode=/);
  // Nothing new was made.
  assert.strictEqual((await auth.getUserByEmail(email)).uid, first.ownerUid);
  const noReset = outOf((await run(["--links-only", "--owner-email", email, "--json"])).stdout);
  assert.strictEqual(noReset.resetLink, undefined);
  assert.match(noReset.verifyLink, /oobCode=/);
  const bad = await run(["--links-only", "--owner-email", `${uniq("nobody")}@example.test`, "--json"]);
  assert.notStrictEqual(bad.code, 0);
});
