#!/usr/bin/env node
/* SafeRoutine rules build: joins server/rules/*.rules into server/firestore.rules.
 *
 *   node build-rules.js           write firestore.rules
 *   node build-rules.js --check   build in memory only; exit 1 if firestore.rules is different
 *
 * Parts are joined in name order (00-head.rules first, 99-tail.rules last), byte for byte,
 * after one header line. Each part must start with a two-digit number and a dash
 * (e.g. 20-jobs.rules), must not be empty and must end with a newline.
 * 00-head.rules opens the blocks, 99-tail.rules closes them, everything between is a body.
 * Never edit firestore.rules by hand. No npm packages are needed.
 */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const RULES_DIR = path.join(ROOT, "rules");
const TARGET = path.join(ROOT, "firestore.rules");
const HEADER = "// BUILT FILE - do not edit. Made by build-rules.js from rules/*.rules.\n";
const NAME = /^\d\d-[a-z0-9-]+\.rules$/;

function fail(msg, code = 2) {
  console.error("build-rules.js: " + msg);
  process.exit(code);
}

const args = process.argv.slice(2);
let check = false;
for (const a of args) {
  if (a === "--check") check = true;
  else fail("unknown option: " + a);
}

let all;
try {
  all = fs.readdirSync(RULES_DIR).sort();
} catch (e) {
  fail("cannot read the rules folder: " + e.message);
}
for (const n of all) {
  if (!NAME.test(n)) fail("not a rule part (want NN-name.rules, lower case): " + n);
}
const names = all;
if (names[0] !== "00-head.rules") fail("the first part must be 00-head.rules");
if (names[names.length - 1] !== "99-tail.rules") fail("the last part must be 99-tail.rules");
const seen = new Set();
let out = HEADER;
for (const n of names) {
  if (!NAME.test(n)) fail("bad part name (want NN-name.rules, lower case): " + n);
  const num = n.slice(0, 2);
  if (seen.has(num)) fail("two parts use the number " + num);
  seen.add(num);
  const text = fs.readFileSync(path.join(RULES_DIR, n), "utf8");
  if (text.trim() === "") fail("empty part: " + n);
  if (!text.endsWith("\n")) fail("part does not end with a newline: " + n);
  out += text;
}

if (check) {
  const now = fs.existsSync(TARGET) ? fs.readFileSync(TARGET, "utf8") : null;
  if (now !== out) {
    console.error("build-rules.js: firestore.rules is out of date. Run: node build-rules.js");
    process.exit(1);
  }
  console.log("build-rules.js: firestore.rules is up to date (" + names.length + " parts).");
} else {
  fs.writeFileSync(TARGET, out);
  console.log("build-rules.js: wrote firestore.rules from " + names.length + " parts.");
}
