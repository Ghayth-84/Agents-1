"use strict";
// Shared test helpers. The tests run inside `npm run test:functions` (server/package.json): firebase emulators:exec starts
// the Functions, Firestore and Storage emulators with --project demo-saferoutine-fns and sets the *_EMULATOR_HOST
// variables. A "demo-" project needs no Firebase account and never reaches a real Firebase project.
const fs = require("fs");
const path = require("path");
const { initializeApp, getApps } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");

const PROJECT = "demo-saferoutine-fns";
const BUCKET = `${PROJECT}.appspot.com`; // the default bucket the functions watch
const REGION = "northamerica-northeast2"; // = setGlobalOptions in index.js
const SERVER = path.join(__dirname, "..", "..");

function checkEnv() {
  if (process.env.GCLOUD_PROJECT !== PROJECT) {
    throw new Error(`functions tests need the emulators started with --project ${PROJECT} (now: ${process.env.GCLOUD_PROJECT})`);
  }
  for (const v of ["FIRESTORE_EMULATOR_HOST", "FIREBASE_STORAGE_EMULATOR_HOST", "FIREBASE_EMULATOR_HUB"]) {
    if (!process.env[v]) throw new Error(`functions tests need ${v} (run: npm run test:functions)`);
  }
}

function admin() {
  checkEnv();
  const app = getApps()[0] || initializeApp({ projectId: PROJECT, storageBucket: BUCKET });
  return { db: getFirestore(app), bucket: getStorage(app).bucket(BUCKET) };
}

// The Functions emulator's address, from the emulator hub.
async function functionsOrigin() {
  const res = await fetch(`http://${process.env.FIREBASE_EMULATOR_HUB}/emulators`);
  const j = await res.json();
  if (!j.functions) throw new Error("the Functions emulator is not running");
  return `http://${j.functions.host}:${j.functions.port}`;
}

// An emulator ID token (not signed; the emulators accept it, real Firebase never does).
function fakeIdToken(uid) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({
    iss: `https://securetoken.google.com/${PROJECT}`, aud: PROJECT, auth_time: now, user_id: uid, sub: uid,
    iat: now, exp: now + 3600, firebase: { sign_in_provider: "custom", identities: {} },
  })}.`;
}

// Calls a callable function the way the client SDK does (POST {data}).
async function callFn(name, data, uid) {
  const headers = { "Content-Type": "application/json" };
  if (uid) headers.Authorization = `Bearer ${fakeIdToken(uid)}`;
  const res = await fetch(`${await functionsOrigin()}/${PROJECT}/${REGION}/${name}`, {
    method: "POST", headers, body: JSON.stringify({ data }),
  });
  const body = await res.json();
  return { status: res.status, body };
}

async function waitFor(check, { timeoutMs = 20000, stepMs = 200, what = "condition" } = {}) {
  const end = Date.now() + timeoutMs;
  let last;
  while (Date.now() < end) {
    last = await check();
    if (last) return last;
    await new Promise((r) => setTimeout(r, stepMs));
  }
  throw new Error(`timed out waiting for ${what}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function seedDocs(db, docs) {
  for (const [p, d] of Object.entries(docs)) await db.doc(p).set(d);
}

const rulesText = (name) => fs.readFileSync(path.join(SERVER, name), "utf8");
const hostPort = (v) => { const [h, p] = process.env[v].split(":"); return { host: h, port: Number(p) }; };

module.exports = { PROJECT, BUCKET, checkEnv, admin, callFn, waitFor, sleep, seedDocs, rulesText, hostPort, fakeIdToken };
