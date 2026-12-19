#!/usr/bin/env node
// SafeRoutine SERVER-build tests (steps A2, A3).
//   node run.js --unit           unit tests only (no emulators): 02-paths, 03-values, 06-view-members, build.js --server
//   node run.js                  unit tests + the browser suites s2a-s2f, s3a-s3f on the app-test emulators
//   (s3d calls the real redeemInvite / createInvite callables on the Functions emulator)
//   node run.js s2b s2c          only these browser suites (and the unit tests)
// The browser suites need the emulators of server/firebase.apptest.json. From server/ (or `npm run test:app`):
//   npx firebase emulators:exec --config firebase.apptest.json --only auth,firestore,storage,functions \
//       --project demo-saferoutine-app "node ../tests/server/run.js"
// The server build is made first: node build.js --server --target emu --out tests/server/out/saferoutine-server.html
// Each suite's output goes to tests/server/out/logs/<name>.txt. Exit 1 when anything fails.
'use strict';
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { ROOT } = require('./lib/req');

const SUITES = ['s2a', 's2b', 's2c', 's2d', 's2e', 's2f', 's3a', 's3b', 's3c', 's3d', 's3e', 's3f'];
const OUT = path.join(__dirname, 'out');
const LOGS = path.join(OUT, 'logs');
const APP = path.join(OUT, 'saferoutine-server.html');

function runNode(args, env, logFile, timeoutSec) {
  return new Promise((resolve) => {
    const t0 = Date.now(), chunks = [];
    const child = spawn(process.execPath, args, { cwd: __dirname, env });
    child.stdout.on('data', (d) => chunks.push(d));
    child.stderr.on('data', (d) => chunks.push(d));
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeoutSec * 1000);
    child.on('close', (code) => {
      clearTimeout(timer);
      const text = Buffer.concat(chunks).toString('utf8');
      if (logFile) fs.writeFileSync(logFile, text);
      resolve({ code, timedOut, text, secs: Math.round((Date.now() - t0) / 1000) });
    });
  });
}

(async () => {
  const args = process.argv.slice(2);
  const unitOnly = args.includes('--unit');
  const names = args.filter((a) => !a.startsWith('-'));
  const bad = names.filter((n) => !SUITES.includes(n));
  if (bad.length) { console.error('unknown suite(s): ' + bad.join(', ') + ' (known: ' + SUITES.join(', ') + ')'); process.exit(2); }
  fs.mkdirSync(LOGS, { recursive: true });
  let failed = 0;

  // 1. Unit tests (node:test).
  const unitFiles = fs.readdirSync(path.join(__dirname, 'unit')).filter((f) => f.endsWith('.test.js')).map((f) => path.join('unit', f));
  const u = await runNode(['--test', ...unitFiles], process.env, path.join(LOGS, 'unit.txt'), 600);
  const up = +((/^# pass (\d+)/m.exec(u.text) || [])[1] || 0), uf = +((/^# fail (\d+)/m.exec(u.text) || [])[1] || 0);
  const uok = u.code === 0 && !u.timedOut;
  console.log(`${uok ? 'PASS' : 'FAIL'} unit   ${up}/${up + uf} tests   ${u.secs}s`);
  if (!uok) { failed++; u.text.split('\n').filter((l) => /^not ok/.test(l)).slice(0, 15).forEach((l) => console.log('    | ' + l)); }
  if (unitOnly) { process.exitCode = failed ? 1 : 0; return; }

  // 2. The server build for the browser suites.
  require('./lib/emu').checkEnv();
  const b = spawnSync(process.execPath, [path.join(ROOT, 'build.js'), '--server', '--target', 'emu', '--out', APP], { encoding: 'utf8' });
  if (b.status !== 0) { console.log('FAIL build ' + b.stderr); process.exit(1); }
  console.log(b.stdout.trim());

  // 3. Browser suites, one after another.
  const env = Object.assign({}, process.env, { SR_SERVER_APP: APP });
  let checks = 0, total = 0;
  for (const s of (names.length ? names : SUITES)) {
    const r = await runNode([path.join('suite', s + '.js')], env, path.join(LOGS, s + '.txt'), 600);
    const m = /TOTAL (\d+), FAILED (\d+)/.exec(r.text);
    const ok = r.code === 0 && !r.timedOut;
    if (m) { total += +m[1]; checks += +m[1] - +m[2]; }
    console.log(`${ok ? 'PASS' : 'FAIL'} ${s.padEnd(6)} ${m ? (+m[1] - +m[2]) + '/' + m[1] + ' checks' : 'no count'}   ${r.secs}s${r.timedOut ? ' TIMEOUT' : ''}`);
    if (!ok) {
      failed++;
      const fl = r.text.split('\n').filter((l) => /^FAIL /.test(l)).slice(0, 15);
      (fl.length ? fl : r.text.trim().split('\n').slice(-15)).forEach((l) => console.log('    | ' + l.slice(0, 400)));
      console.log('    full output: ' + path.join(LOGS, s + '.txt'));
    }
  }
  console.log(`\nBrowser checks: ${checks}/${total} passed. ${failed ? 'FAILED' : 'All passed.'}`);
  process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(2); });
