// The emulators of server/firebase.apptest.json (project demo-saferoutine-app): seeding with the rules turned off
// (@firebase/rules-unit-testing), sign-in accounts through the auth emulator's REST API, and admin reads for checks.
// One company id per test (no test clears another test's data).
'use strict';
const fs = require('fs');
const path = require('path');
const { ROOT, serverRequire } = require('./req');

const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'server', 'config', 'emu.json'), 'utf8'));
const PROJECT = CFG.projectId;
const HOSTS = { firestore: CFG.emu.firestore, auth: CFG.emu.auth, storage: CFG.emu.storage, functions: CFG.emu.functions };
const FN_REGION = 'northamerica-northeast2'; /* = setGlobalOptions in server/functions/index.js */

/* The emulators must be the ones of firebase.apptest.json (emulators:exec sets these variables). */
function checkEnv() {
  const want = { FIRESTORE_EMULATOR_HOST: HOSTS.firestore, FIREBASE_AUTH_EMULATOR_HOST: HOSTS.auth, FIREBASE_STORAGE_EMULATOR_HOST: HOSTS.storage };
  const bad = Object.entries(want).filter(([k, v]) => process.env[k] !== v && process.env[k] !== v.replace('127.0.0.1', 'localhost'));
  if (bad.length) {
    throw new Error('Run inside the app-test emulators (from server/):\n  npx firebase emulators:exec --config firebase.apptest.json --only auth,firestore,storage,functions --project ' + PROJECT +
      ' "node ../tests/server/run.js"\nMissing or different: ' + bad.map(([k, v]) => k + '=' + v + ' (now ' + process.env[k] + ')').join(', '));
  }
}

/* The Functions emulator of firebase.apptest.json is running on HOSTS.functions (asked from the emulator hub). */
async function functionsReady() {
  const hub = process.env.FIREBASE_EMULATOR_HUB;
  if (!hub) throw new Error('FIREBASE_EMULATOR_HUB is not set (run inside emulators:exec)');
  const j = await (await fetch('http://' + hub + '/emulators')).json();
  const f = j.functions;
  if (!f || f.host + ':' + f.port !== HOSTS.functions) {
    throw new Error('the Functions emulator is not running on ' + HOSTS.functions + ' (add "functions" to --only): ' + JSON.stringify(f || null));
  }
}
/* Call a callable function on the Functions emulator as the app does ({data} in; {result} or {error} out).
   acc: an account from account() (its ID token is sent), or null for no sign-in. Returns {status, body}. */
async function callFn(name, data, acc) {
  const headers = { 'content-type': 'application/json' };
  if (acc) {
    const r = await fetch('http://' + HOSTS.auth + '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + CFG.apiKey, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: acc.email, password: acc.password, returnSecureToken: true }) });
    const j = await r.json();
    if (!j.idToken) throw new Error('sign-in for callFn failed: ' + JSON.stringify(j));
    headers.authorization = 'Bearer ' + j.idToken;
  }
  const r = await fetch('http://' + HOSTS.functions + '/' + PROJECT + '/' + FN_REGION + '/' + name, { method: 'POST', headers, body: JSON.stringify({ data }) });
  return { status: r.status, body: await r.json() };
}

let envP = null;
function env() {
  if (!envP) {
    const { initializeTestEnvironment } = serverRequire('@firebase/rules-unit-testing');
    const [fh, fp] = HOSTS.firestore.split(':'), [sh, sp] = HOSTS.storage.split(':');
    // No rules given: the emulator keeps the rules of firebase.apptest.json (server/firestore.rules, storage.rules).
    envP = initializeTestEnvironment({ projectId: PROJECT, firestore: { host: fh, port: +fp }, storage: { host: sh, port: +sp } });
  }
  return envP;
}
const fsMod = () => serverRequire('firebase/firestore');

/* Write docs {path: data} with the rules off. A value {$ts: iso} becomes a Firestore Timestamp. */
async function seed(docs) {
  const e = await env();
  const F = fsMod();
  const conv = (v) => v && typeof v === 'object' && !Array.isArray(v)
    ? ('$ts' in v ? F.Timestamp.fromDate(new Date(v.$ts)) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, conv(x)])))
    : Array.isArray(v) ? v.map(conv) : v;
  await e.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [p, d] of Object.entries(docs)) await F.setDoc(F.doc(db, p), conv(d));
  });
}
/* Read docs with the rules off: path -> data (null when missing). Timestamps -> {$ts: iso}. */
async function read(p) {
  const e = await env();
  const F = fsMod();
  let out;
  await e.withSecurityRulesDisabled(async (ctx) => {
    const s = await F.getDoc(F.doc(ctx.firestore(), p));
    out = s.exists() ? s.data() : null;
  });
  return plainTs(out, F);
}
async function list(colPath) {
  const e = await env();
  const F = fsMod();
  let out;
  await e.withSecurityRulesDisabled(async (ctx) => {
    const s = await F.getDocs(F.collection(ctx.firestore(), colPath));
    out = s.docs.map((d) => ({ id: d.id, data: plainTs(d.data(), F) }));
  });
  return out;
}
function plainTs(v, F) {
  if (v instanceof F.Timestamp) return { $ts: v.toDate().toISOString() };
  if (Array.isArray(v)) return v.map((x) => plainTs(x, F));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plainTs(x, F)]));
  return v;
}

/* Admin calls to the auth emulator ("Bearer owner" = admin on the emulator only). */
async function authAdmin(pathPart, body) {
  const r = await fetch('http://' + HOSTS.auth + '/identitytoolkit.googleapis.com/v1/projects/' + PROJECT + pathPart, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer owner' }, body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error('auth emulator ' + pathPart + ' failed: ' + JSON.stringify(j));
  return j;
}
const setVerified = (uid, v = true) => authAdmin('/accounts:update', { localId: uid, emailVerified: v });
/* The emulator's out-of-band codes (verify email, password reset) for one email. */
async function oobCodes(email) {
  const r = await fetch('http://' + HOSTS.auth + '/emulator/v1/projects/' + PROJECT + '/oobCodes');
  const j = await r.json();
  return (j.oobCodes || []).filter((c) => !email || c.email === email);
}
/* A sign-in account on the auth emulator. Returns {uid, email, password}. opts.verified (default true): the email
   is verified (the server build loads nothing for an unverified email). */
async function account(name, opts = {}) {
  const email = name.toLowerCase().replace(/[^a-z0-9]/g, '') + '.' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + '@example.test';
  const password = 'pw-' + Math.random().toString(36).slice(2) + '-X9';
  const r = await fetch('http://' + HOSTS.auth + '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + CFG.apiKey, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const j = await r.json();
  if (!r.ok || !j.localId) throw new Error('auth emulator signUp failed: ' + JSON.stringify(j));
  if (opts.verified !== false) await setVerified(j.localId, true);
  return { uid: j.localId, email, password, name };
}

const iso = (dayOffset = 0, hour = 9) => { const d = new Date(); d.setUTCHours(hour, 0, 0, 0); d.setUTCDate(d.getUTCDate() + dayOffset); return d.toISOString(); };

/* A company with an owner and a technician (both with a sign-in account), settings and one job.
   Returns {cid, owner, tech, jobId, docs}. Field shapes follow server/rules/10-company.rules (memberShapeOk). */
async function company(tag, opts = {}) {
  const cid = 'c_' + tag + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const owner = await account('Olga Owner ' + tag), tech = await account('Tariq Tech ' + tag);
  owner.name = 'Olga Owner'; tech.name = 'Tariq Tech';
  const jobId = 'job_' + tag + '1';
  const docs = {
    ['companies/' + cid]: { name: 'Test Co ' + tag, ownerUid: owner.uid, createdAt: iso(-30), region: 'northamerica-northeast2', status: 'active' },
    ['companies/' + cid + '/config/main']: Object.assign({ companyName: 'Test Co ' + tag, activeTheme: 'hvac', trades: ['hvac'], paths: ['gas'], theme: 'system',
      pledgeVersion: 1, pledgeTextHash: 'seed-hash', closeReminders: [] }, opts.config || {}),
    ['companies/' + cid + '/members/' + owner.uid]: { name: owner.name, role: 'owner', active: true, trade: 'hvac', gasLicence: 'G2', tssaOnFile: true, createdAt: iso(-30), roleLogId: 'seed' },
    ['companies/' + cid + '/members/' + owner.uid + '/private/main']: { email: owner.email, address: '1 Owner Street', tssaCertNumber: 'T-OWN-1', credentials: [] },
    ['companies/' + cid + '/members/' + tech.uid]: { name: tech.name, role: 'technician', active: true, trade: 'hvac', gasLicence: 'G2', tssaOnFile: true, createdAt: iso(-20), roleLogId: 'seed' },
    ['companies/' + cid + '/members/' + tech.uid + '/private/main']: { email: tech.email, address: '2 Tech Street', tssaCertNumber: 'T-TECH-1', credentials: [] },
    ['userCompanies/' + owner.uid]: { companies: { [cid]: { role: 'owner', active: true } } },
    ['userCompanies/' + tech.uid]: { companies: { [cid]: { role: 'technician', active: true } } },
    ['companies/' + cid + '/jobs/' + jobId]: { refNumber: 'JOB-77' + tag.length, status: 'assigned', customerId: 'cust1', siteShort: '5 Seed Road, Testville',
      scheduledAt: iso(0, 15), durationMin: 60, tz: 'America/Toronto', createdAt: iso(-1), createdBy: owner.name, technicianId: tech.uid,
      priority: 'normal', requiredTrade: 'hvac', jobType: 'maintenance', leakTest: { status: 'not_set' } },
  };
  Object.assign(docs, opts.extra ? opts.extra({ cid, owner, tech }) : {});
  await seed(docs);
  return { cid, owner, tech, jobId, docs };
}

module.exports = { CFG, PROJECT, HOSTS, FN_REGION, functionsReady, callFn, checkEnv, env, seed, read, list, account, company, iso, setVerified, oobCodes, authAdmin };
