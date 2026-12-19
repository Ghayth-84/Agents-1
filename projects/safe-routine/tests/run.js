#!/usr/bin/env node
// SafeRoutine browser test runner.
//   node run.js                 run every test, one after another
//   node run.js t5 cr1e         run only these tests (names without .js)
//   node run.js --shard 2/4     run part 2 of 4 (the parts have about the same run time)
//   node run.js --list          print the test names (with --shard: only that part) and stop
//   --timeout <seconds>         time limit per test (default 900)
// Each test's full output goes to out/logs/<name>.txt. The runner exits 1 if any test fails, times out or crashes.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

// Order = the order of the old full run. The number is the run time in seconds measured on the build machine
// (only used to split the tests into shards of about the same length).
const TESTS = [
  ['t1', 120], ['t2', 21], ['t3', 155], ['t4', 5], ['t5', 183], ['t6', 100], ['t7', 104], ['t8', 79], ['t9b', 77],
  ['t10', 29], ['t11', 36], ['t12', 13], ['t13', 12], ['t14', 21], ['t15', 26], ['t16', 9], ['t17', 5], ['t18', 23],
  ['t19', 50], ['t20', 47], ['t21', 11], ['t22', 12], ['t23', 15], ['t24', 16], ['tp1', 15], ['tp2', 13], ['tp3', 16],
  ['rt1', 187], ['pz1', 132], ['pz2', 204], ['pz3', 198], ['pz4', 147], ['pz5', 200], ['r39', 134], ['r39b', 80],
  ['r39c', 94], ['r39d', 149], ['r39e', 231], ['r39f', 198], ['r39g', 167], ['r39h', 135], ['r39i', 155], ['r39j', 51],
  ['cal1', 33], ['cal1b', 43], ['cal1d', 58], ['cr1', 76], ['cr1e', 355], ['home2', 32], ['trade', 54], ['pj1', 60], ['pj2', 60], ['pj3', 120], ['pj4', 150], ['pj5', 110], ['pj6', 90], ['wa1', 180], ['ex1', 60], ['att1', 40],
];

const SUITE = path.join(__dirname, 'suite');
const OUT = path.resolve(process.env.SR_OUT || path.join(__dirname, 'out'));
const LOGS = path.join(OUT, 'logs');

function usage(msg) {
  if (msg) console.error('Error: ' + msg);
  console.error('Usage: node run.js [--shard i/n] [--timeout seconds] [--list] [test ...]');
  process.exit(2);
}

// Split into n parts: longest test first, each into the part with the least time so far. Inside a part the
// original order is kept.
function shard(list, i, n) {
  const loads = Array.from({ length: n }, () => 0);
  const part = new Map();
  [...list].sort((a, b) => b[1] - a[1] || list.indexOf(a) - list.indexOf(b)).forEach(t => {
    let k = 0;
    for (let j = 1; j < n; j++) if (loads[j] < loads[k]) k = j;
    loads[k] += t[1];
    part.set(t[0], k);
  });
  return list.filter(t => part.get(t[0]) === i - 1);
}

// "TOTAL 93, FAILED 0" or "167/167 passed" -> { pass, total }
function counts(text) {
  let m, last = null;
  const re = /TOTAL (\d+), FAILED (\d+)|(\d+)\/(\d+) passed/g;
  while ((m = re.exec(text))) last = m[1] ? { total: +m[1], pass: +m[1] - +m[2] } : { pass: +m[3], total: +m[4] };
  if (last) return last;
  // t4 and home2 have no total line: count their PASS / FAIL lines.
  const p = (text.match(/^PASS |=> PASS$/gm) || []).length, f = (text.match(/^FAIL |=> FAIL$/gm) || []).length;
  return p + f ? { pass: p, total: p + f } : null;
}

function runOne(name, timeoutSec) {
  return new Promise(resolve => {
    const t0 = Date.now();
    const logFile = path.join(LOGS, name + '.txt');
    const chunks = [];
    const child = spawn(process.execPath, [path.join(SUITE, name + '.js')], { cwd: SUITE, env: process.env });
    child.stdout.on('data', d => chunks.push(d));
    child.stderr.on('data', d => chunks.push(d));
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeoutSec * 1000);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      const text = Buffer.concat(chunks).toString('utf8');
      fs.writeFileSync(logFile, text);
      resolve({ name, code, signal, timedOut, secs: Math.round((Date.now() - t0) / 1000), counts: counts(text), text });
    });
  });
}

(async () => {
  const args = process.argv.slice(2);
  let shardArg = null, timeoutSec = 900, list = false;
  const names = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--shard') shardArg = args[++i];
    else if (a.startsWith('--shard=')) shardArg = a.slice(8);
    else if (a === '--timeout') timeoutSec = +args[++i];
    else if (a.startsWith('--timeout=')) timeoutSec = +a.slice(10);
    else if (a === '--list') list = true;
    else if (a === '-h' || a === '--help') usage();
    else if (a.startsWith('-')) usage('unknown option ' + a);
    else names.push(a.replace(/\.js$/, ''));
  }
  if (!(timeoutSec > 0)) usage('bad --timeout');

  let tests = TESTS;
  if (names.length) {
    const unknown = names.filter(n => !TESTS.some(t => t[0] === n));
    if (unknown.length) usage('unknown test(s): ' + unknown.join(', ') + ' (see --list)');
    tests = TESTS.filter(t => names.includes(t[0]));
  }
  if (shardArg) {
    const m = /^(\d+)\/(\d+)$/.exec(shardArg);
    if (!m || +m[1] < 1 || +m[1] > +m[2]) usage('bad --shard, use i/n, for example 1/4');
    tests = shard(tests, +m[1], +m[2]);
  }
  if (list) {
    tests.forEach(t => console.log(t[0]));
    console.log(`(${tests.length} tests, about ${Math.round(tests.reduce((s, t) => s + t[1], 0) / 60)} min)`);
    return;
  }
  if (!tests.length) { console.log('No tests to run.'); return; }

  fs.mkdirSync(LOGS, { recursive: true });
  console.log(`Running ${tests.length} test(s)${shardArg ? ' (shard ' + shardArg + ')' : ''}. App: ${process.env.SR_APP ? path.resolve(process.env.SR_APP) : path.resolve(__dirname, '..', 'index.html')}`);
  const t0 = Date.now();
  const results = [];
  for (const [name] of tests) {
    const r = await runOne(name, timeoutSec);
    results.push(r);
    const ok = r.code === 0 && !r.timedOut;
    const c = r.counts ? `${r.counts.pass}/${r.counts.total} checks` : 'no count';
    const why = r.timedOut ? ` TIMEOUT after ${timeoutSec}s` : r.code !== 0 ? ` exit ${r.code === null ? r.signal : r.code}` : '';
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name.padEnd(6)} ${c.padEnd(16)} ${String(r.secs).padStart(4)}s${why}`);
    if (!ok) {
      const fails = r.text.split('\n').filter(l => /^\s*FAIL\b/.test(l)).slice(0, 15);
      const tail = fails.length ? fails : r.text.trim().split('\n').slice(-15);
      tail.forEach(l => console.log('    | ' + l.slice(0, 300)));
      console.log('    full output: ' + path.join(LOGS, name + '.txt'));
    }
  }
  const bad = results.filter(r => r.code !== 0 || r.timedOut);
  const checks = results.reduce((s, r) => s + (r.counts ? r.counts.pass : 0), 0);
  const total = results.reduce((s, r) => s + (r.counts ? r.counts.total : 0), 0);
  console.log(`\n${results.length - bad.length}/${results.length} tests passed, ${checks}/${total} checks passed, ${Math.round((Date.now() - t0) / 60000)} min.`);
  if (bad.length) { console.log('Failed: ' + bad.map(r => r.name).join(', ')); process.exitCode = 1; }
})().catch(e => { console.error(e); process.exit(2); });
