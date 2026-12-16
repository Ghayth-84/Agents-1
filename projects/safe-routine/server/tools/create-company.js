#!/usr/bin/env node
// Operator tool (step A3, owner answer 2): create a company and its first (main) owner.
// Logic: server/functions/lib/createCompany.js (Admin SDK from server/functions/node_modules; run
// `npm run functions:install` in server/ first).
//
// Target:
//   - DEFAULT: the local emulators. Project id = --project (must start with "demo-"), else $GCLOUD_PROJECT (when it
//     starts with "demo-"), else demo-saferoutine-app. Emulator hosts from $FIRESTORE_EMULATOR_HOST /
//     $FIREBASE_AUTH_EMULATOR_HOST, else the app-test emulators (127.0.0.1:8180 / 127.0.0.1:9299,
//     server/firebase.apptest.json).
//   - A REAL Firebase project only with BOTH --project <id> (not "demo-...") AND --yes, and with no *_EMULATOR_HOST
//     variable set. Credentials: Application Default Credentials (e.g. GOOGLE_APPLICATION_CREDENTIALS).
//
// Usage (from server/):
//   node tools/create-company.js --company-name "Acme Heating" --owner-email owner@acme.ca --owner-name "Ann Owner" \
//     [--paths gas,nolicence] [--cid <id>] (--pledge-file <file> | --no-pledge) [--continue-url <https url>] \
//     [--project <id> --yes] [--json]
// Prints the company id and the owner's uid FIRST, then the links to send to the owner (set a password / verify the
// email). Never prints or sets a password. If making the links fails, the company is already made: make the links
// again with
//   node tools/create-company.js --links-only --owner-email <email> [--reset-link] [--project <id> --yes]
// (never run the full command again: it would make a second company, unless you pass the same --cid, which is refused).
// --json: one JSON object PER LINE (JSON Lines), not one document: first {"step":"company", projectId, emulator, cid,
// ownerUid, ownerEmail, createdAccount, emailVerified, pledgeSet}, then {"step":"links", resetLink?, verifyLink?}; when
// the links failed, {"step":"links", error, retry} and exit code 3. --links-only --json prints only the "links" line.
// Read it line by line (e.g. jq -c 'select(.step=="company")').
"use strict";
const fs = require("fs");
const path = require("path");
const { createRequire } = require("module");

const USAGE = `Usage: node tools/create-company.js --company-name <name> --owner-email <email> --owner-name <name>
  (--pledge-file <file> | --no-pledge) [--paths gas,electrical,plumbing,nolicence] [--cid <id>]
  [--continue-url <url>] [--project <id> [--yes]] [--json]
   or: node tools/create-company.js --links-only --owner-email <email> [--reset-link] [--continue-url <url>]
  [--project <id> [--yes]] [--json]
Default target: the local emulators (demo-* project). A real project needs --project <id> AND --yes.
--json prints JSON Lines (one object per line): {"step":"company",...} then {"step":"links",...}
  (on a links failure: {"step":"links","error":...,"retry":<command>} and exit code 3).`;

function parseArgs(argv) {
  const flags = new Set(["--yes", "--no-pledge", "--json", "--help", "--links-only", "--reset-link"]);
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (!k.startsWith("--")) throw new Error(`unexpected argument "${k}"`);
    if (flags.has(k)) { a[k.slice(2)] = true; continue; }
    if (i + 1 >= argv.length || argv[i + 1].startsWith("--")) throw new Error(`${k} needs a value`);
    a[k.slice(2)] = argv[++i];
  }
  const known = ["company-name", "owner-email", "owner-name", "paths", "cid", "pledge-file", "no-pledge", "continue-url",
    "project", "yes", "json", "help", "links-only", "reset-link"];
  const bad = Object.keys(a).filter((k) => !known.includes(k));
  if (bad.length) throw new Error(`unknown option(s): ${bad.map((k) => "--" + k).join(", ")}`);
  return a;
}

// Decides the target and sets the environment for the Admin SDK. Returns {projectId, emulator}.
function chooseTarget(a, env) {
  const isDemo = (p) => typeof p === "string" && p.startsWith("demo-");
  const emuVars = ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST", "FIREBASE_STORAGE_EMULATOR_HOST"];
  if (a.project && !isDemo(a.project)) {
    if (!a.yes) throw new Error(`refusing to write to the REAL project "${a.project}" without --yes`);
    const set = emuVars.filter((v) => env[v]);
    if (set.length) throw new Error(`refusing: --project "${a.project}" is a real project but ${set.join(", ")} is set (unset it)`);
    return { projectId: a.project, emulator: false };
  }
  if (a.yes && !a.project) throw new Error("--yes is only for a real project (with --project)");
  const projectId = a.project || (isDemo(env.GCLOUD_PROJECT) ? env.GCLOUD_PROJECT : "demo-saferoutine-app");
  if (!env.FIRESTORE_EMULATOR_HOST) env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8180";
  if (!env.FIREBASE_AUTH_EMULATOR_HOST) env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9299";
  return { projectId, emulator: true };
}

async function main(argv) {
  const a = parseArgs(argv);
  if (a.help) { console.log(USAGE); return 0; }
  const linksOnly = !!a["links-only"];
  if (linksOnly) {
    if (!a["owner-email"]) throw new Error("--links-only needs --owner-email");
  } else {
    for (const k of ["company-name", "owner-email", "owner-name"]) if (!a[k]) throw new Error(`--${k} is required\n${USAGE}`);
    if (!!a["pledge-file"] === !!a["no-pledge"]) throw new Error("give exactly one of --pledge-file <file> or --no-pledge");
  }
  const pledgeText = !linksOnly && a["pledge-file"] ? fs.readFileSync(path.resolve(a["pledge-file"]), "utf8") : null;
  const target = chooseTarget(a, process.env);

  const fnDir = path.join(__dirname, "..", "functions");
  const fnRequire = createRequire(path.join(fnDir, "index.js"));
  const { initializeApp } = fnRequire("firebase-admin/app");
  const { getFirestore } = fnRequire("firebase-admin/firestore");
  const { getAuth } = fnRequire("firebase-admin/auth");
  const { createCompany, makeOwnerLinks } = require(path.join(fnDir, "lib", "createCompany"));
  const app = initializeApp({ projectId: target.projectId }, "create-company");
  const where = target.emulator
    ? `EMULATOR project ${target.projectId} (Firestore ${process.env.FIRESTORE_EMULATOR_HOST}, Auth ${process.env.FIREBASE_AUTH_EMULATOR_HOST})`
    : `REAL project ${target.projectId}`;
  if (!a.json) console.log(`Target: ${where}`);

  const auth = getAuth(app);
  const say = (o, text) => console.log(a.json ? JSON.stringify(o) : text);
  const again = `node tools/create-company.js --links-only --owner-email ${a["owner-email"]}`
    + (target.emulator ? "" : ` --project ${target.projectId} --yes`);
  if (linksOnly) {
    const l = await makeOwnerLinks(auth, a["owner-email"].trim().toLowerCase(), { createdAccount: !!a["reset-link"], continueUrl: a["continue-url"] });
    say(Object.assign({ step: "links" }, l), linkText(l));
    return 0;
  }
  const r = await createCompany(getFirestore(app), auth, {
    cid: a.cid, companyName: a["company-name"], ownerEmail: a["owner-email"], ownerName: a["owner-name"],
    paths: a.paths ? a.paths.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
    pledgeText,
  });
  // FIRST the company id (it exists now), THEN the links.
  say(Object.assign({ step: "company", projectId: target.projectId, emulator: target.emulator }, r),
    `Company created: ${r.cid}\nMain owner uid: ${r.ownerUid} (${r.createdAccount ? "new account, no password yet" : "existing account used"})`
    + (r.pledgeSet ? "" : "\nWARNING: no pledge set (pledgeVersion missing): nobody can accept the pledge until the owner sets it."));
  let l;
  try {
    l = await makeOwnerLinks(auth, r.ownerEmail, { createdAccount: r.createdAccount, continueUrl: a["continue-url"] });
  } catch (e) {
    const cmd = again + (r.createdAccount ? " --reset-link" : "");
    say({ step: "links", error: String(e && e.message || e), retry: cmd },
      `The company IS made, but the links failed (${e && e.message}). Do NOT run the full command again. Make the links with:\n  ${cmd}`);
    return 3;
  }
  say(Object.assign({ step: "links" }, l), linkText(l));
  return 0;
}

function linkText(l) {
  const lines = [];
  if (l.resetLink) lines.push(`Send to the owner - set a password:\n  ${l.resetLink}`);
  if (l.verifyLink) lines.push(`Send to the owner - verify the email:\n  ${l.verifyLink}`);
  return lines.length ? lines.join("\n") : "No link needed (the account has a password and a verified email).";
}

if (require.main === module) {
  main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => {
    console.error("create-company: " + (e && e.message ? e.message : e));
    process.exitCode = 1;
  });
}
module.exports = { parseArgs, chooseTarget, main };
