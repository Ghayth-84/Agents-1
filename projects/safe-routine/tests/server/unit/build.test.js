// Unit tests: build.js --server (slots, vendor version / hash, target guard, @overrides) on a TEMP COPY of
// build.js + src/ + index.html (server/node_modules/firebase is linked, not copied). Nothing in the project changes.
'use strict';
const test = require('node:test');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { ROOT } = require('../lib/req');

const made = [];
test.after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });
function copyProject() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sr-build-'));
  made.push(d);
  fs.copyFileSync(path.join(ROOT, 'build.js'), path.join(d, 'build.js'));
  fs.copyFileSync(path.join(ROOT, 'index.html'), path.join(d, 'index.html'));
  fs.cpSync(path.join(ROOT, 'src'), path.join(d, 'src'), { recursive: true });
  fs.mkdirSync(path.join(d, 'server', 'node_modules'), { recursive: true });
  fs.symlinkSync(path.join(ROOT, 'server', 'node_modules', 'firebase'), path.join(d, 'server', 'node_modules', 'firebase'));
  return d;
}
const run = (d, args) => spawnSync(process.execPath, [path.join(d, 'build.js'), ...args], { cwd: d, encoding: 'utf8' });
const okRun = (d, args) => { const r = run(d, args); assert.strictEqual(r.status, 0, r.stderr + r.stdout); return r; };
const badRun = (d, args, rx) => { const r = run(d, args); assert.notStrictEqual(r.status, 0, 'should fail: ' + args.join(' ')); assert.match(r.stderr, rx); return r; };
const edit = (d, rel, fn) => { const f = path.join(d, rel); fs.writeFileSync(f, fn(fs.readFileSync(f, 'utf8'))); };
const PROD = { apiKey: 'AIzaFAKE', authDomain: 'sr-prod.firebaseapp.com', projectId: 'sr-prod-123', storageBucket: 'sr-prod-123.appspot.com', appId: '1:2:web:3' };
const writeCfg = (d, t, c) => fs.writeFileSync(path.join(d, 'src', 'server', 'config', t + '.json'), JSON.stringify(c));

test('default build: slot lines removed, byte-identical to index.html; --server never overwrites index.html', () => {
  const d = copyProject();
  okRun(d, ['--check']);
  okRun(d, []);
  assert.ok(fs.readFileSync(path.join(d, 'index.html')).equals(fs.readFileSync(path.join(ROOT, 'index.html'))));
  badRun(d, ['--server', '--out', path.join(d, 'index.html')], /never overwrite index\.html/);
  // also not through another letter case, a symlink, a hard link, or into src/
  badRun(d, ['--server', '--out', path.join(d, 'INDEX.html')], /never overwrite index\.html/);
  fs.mkdirSync(path.join(d, 'dist'), { recursive: true });
  fs.symlinkSync(path.join(d, 'index.html'), path.join(d, 'dist', 'link.html'));
  badRun(d, ['--server', '--out', path.join(d, 'dist', 'link.html')], /never overwrite index\.html/);
  fs.symlinkSync(d, path.join(d, 'dist', 'up'));
  badRun(d, ['--server', '--out', path.join(d, 'dist', 'up', 'src', 'x.html')], /inside src/);
  fs.linkSync(path.join(d, 'index.html'), path.join(d, 'dist', 'hard.html'));
  badRun(d, ['--server', '--out', path.join(d, 'dist', 'hard.html')], /same file/);
  badRun(d, ['--server', '--out', path.join(d, 'src', 'server', 'x.html')], /inside src/);
  assert.ok(fs.readFileSync(path.join(d, 'index.html')).equals(fs.readFileSync(path.join(ROOT, 'index.html'))), 'index.html untouched');
  badRun(d, ['--server', '--check'], /only for the default build/);
  badRun(d, ['--target', 'emu'], /only for --server/);
  badRun(d, ['--server', '--target', 'dev'], /unknown --target/);
});
test('server build (emu): vendor + config + head before the app scripts, late before 13-preview-seed', () => {
  const d = copyProject();
  okRun(d, ['--server']);
  const h = fs.readFileSync(path.join(d, 'dist', 'saferoutine-server.html'), 'utf8');
  const iVendor = h.indexOf('firebase-firestore-compat.js - be sure'), iCfg = h.indexOf('const SR_FIREBASE = {');
  const iApp = h.indexOf('/* ------------------------------ DATA LAYER');
  const iLate = h.indexOf('/* ------------------------- SERVER BOOT'), iSeed = h.indexOf('async function seedPreview(');
  assert.ok(iVendor > 0 && iVendor < iCfg && iCfg < iApp && iApp < iLate && iLate < iSeed, [iVendor, iCfg, iApp, iLate, iSeed].join());
  assert.ok(!/sourceMappingURL/.test(h));
  assert.ok(!/@server-slot/.test(h));
  assert.match(h, /"target": "emu"/);
});
test('target guard: only emu may hold emulator hosts; emu must hold them and a demo- project', () => {
  const d = copyProject();
  badRun(d, ['--server', '--target', 'prod'], /no config for target 'prod'/);
  writeCfg(d, 'prod', Object.assign({}, PROD, { emu: { firestore: '127.0.0.1:8180', auth: '127.0.0.1:9299', storage: '127.0.0.1:9399' } }));
  badRun(d, ['--server', '--target', 'prod'], /only the emu target may name emulator hosts/);
  writeCfg(d, 'prod', Object.assign({}, PROD, { authDomain: 'localhost:9099' }));
  badRun(d, ['--server', '--target', 'prod'], /looks like an emulator/);
  writeCfg(d, 'prod', Object.assign({}, PROD, { projectId: 'demo-x' }));
  badRun(d, ['--server', '--target', 'prod'], /must not use a demo- project/);
  writeCfg(d, 'prod', Object.assign({}, PROD, { extra: 1 }));
  badRun(d, ['--server', '--target', 'prod'], /unknown key 'extra'/);
  writeCfg(d, 'staging', PROD);
  okRun(d, ['--server', '--target', 'staging', '--out', path.join(d, 'dist', 's.html')]);
  const h = fs.readFileSync(path.join(d, 'dist', 's.html'), 'utf8');
  assert.match(h, /"target": "staging"/);
  assert.ok(!/127\.0\.0\.1:(8180|9299|9399|5101)/.test(h.slice(h.indexOf('const SR_FIREBASE'), h.indexOf('const SR_FIREBASE') + 600)));
  // A3: the test-only hooks (src/server/js/emu/) are in the emu build only.
  assert.ok(!/SRS\.testHooks\s*=/.test(h) && !/TEST-ONLY HOOKS/.test(h), 'staging build holds the test-only hooks');
  const he = (okRun(d, ['--server', '--out', path.join(d, 'dist', 'e.html')]), fs.readFileSync(path.join(d, 'dist', 'e.html'), 'utf8'));
  assert.match(he, /SRS\.testHooks = \{idleMs:null, graceMs:null, pinMaxMs:null, clockOffsetMs:null\};/);
  writeCfg(d, 'staging', Object.assign({}, PROD, { emu: { functions: '127.0.0.1:5101' } }));
  badRun(d, ['--server', '--target', 'staging'], /only the emu target may name emulator hosts/);
  writeCfg(d, 'emu', Object.assign({}, PROD, { projectId: 'demo-x' }));
  badRun(d, ['--server'], /emu target needs/);
  writeCfg(d, 'emu', Object.assign({}, PROD, { emu: { firestore: '127.0.0.1:8180', auth: '127.0.0.1:9299', storage: '127.0.0.1:9399' } }));
  badRun(d, ['--server'], /demo- project id/);
  writeCfg(d, 'emu', Object.assign({}, PROD, { projectId: 'demo-x', emu: { firestore: 'example.com:8180', auth: '127.0.0.1:9299', storage: '127.0.0.1:9399' } }));
  badRun(d, ['--server'], /emu\.firestore must be/);
});
test('vendor: wrong hash, wrong version or a missing file stops the build', () => {
  const d = copyProject();
  edit(d, 'src/server/vendor.json', (s) => s.replace(/"sha256": "d3f9/, '"sha256": "a3f9'));
  badRun(d, ['--server'], /has SHA-256 .* but src\/server\/vendor\.json expects/);
  const d2 = copyProject();
  edit(d2, 'src/server/vendor.json', (s) => s.replace('"13.5.0"', '"13.5.1"'));
  badRun(d2, ['--server'], /is version 13\.5\.0, but src\/server\/vendor\.json pins 13\.5\.1/);
  const d3 = copyProject();
  edit(d3, 'src/server/vendor.json', (s) => s.replace('firebase-app-compat.js', 'firebase-nope-compat.js'));
  badRun(d3, ['--server'], /vendor file not found/);
});
test('server files: @overrides must name an app function; no </script, <!-- ; NN-name.js; LF', () => {
  const d = copyProject();
  edit(d, 'src/server/js/late/01-boot.js', (s) => s.replace('// @overrides: boot, seedPreview', '// @overrides: boot, noSuchFunction'));
  badRun(d, ['--server'], /overrides noSuchFunction\(\), but the app no longer has/);
  const d2 = copyProject();
  edit(d2, 'src/server/js/head/03-values.js', (s) => s + '// </script>\n');
  badRun(d2, ['--server'], /03-values\.js contains <\/script/);
  const d3 = copyProject();
  fs.writeFileSync(path.join(d3, 'src', 'server', 'js', 'head', 'x.js'), '1;\n');
  badRun(d3, ['--server'], /server files are named NN-name\.js/);
  const d4 = copyProject();
  edit(d4, 'src/server/js/head/03-values.js', (s) => s.replace(/\n/g, '\r\n'));
  badRun(d4, ['--server'], /LF line endings/);
});
test('slot lines: missing, twice, unknown or inside a block stops every build', () => {
  const cases = [
    [(s) => s.replace('<!-- @server-slot late -->\n', ''), /no '<!-- @server-slot late -->' line/],
    [(s) => s.replace('<!-- @server-slot late -->\n', '<!-- @server-slot late -->\n<!-- @server-slot late -->\n'), /is there twice/],
    [(s) => s.replace('<!-- @server-slot late -->\n', '<!-- @server-slot later -->\n'), /unknown server slot 'later'/],
    [(s) => s.replace('<!-- @server-slot late -->\n', '<!-- @server-slot  late -->\n'), /wrong format/],
    [(s) => s.replace('<!-- @server-slot late -->\n<script>\n', '<script>\n<!-- @server-slot late -->\n'), /outside every <script>/],
  ];
  for (const [fn, rx] of cases) {
    const d = copyProject();
    edit(d, 'src/template.html', fn);
    badRun(d, ['--check'], rx);
    badRun(d, ['--server'], rx);
  }
});
