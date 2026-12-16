// Where the test tools come from: the server's own node_modules (pinned in server/package.json) and the
// Playwright that is already installed on the machine (tests/package.json pins the same tool for the default tests).
'use strict';
const path = require('path');
const { createRequire } = require('module');

const ROOT = path.resolve(__dirname, '..', '..', '..');          // projects/safe-routine
const SERVER = path.join(ROOT, 'server');
const serverRequire = createRequire(path.join(SERVER, 'package.json'));

function playwright() {
  try { return require('playwright'); } catch (e) { /* not next to the tests */ }
  for (const p of [path.join(ROOT, 'tests', 'node_modules', 'playwright'), '/opt/node22/lib/node_modules/playwright']) {
    try { return require(p); } catch (e) { /* try the next one */ }
  }
  throw new Error('Playwright not found: run "npm install" in tests/, or set NODE_PATH to the global node_modules');
}

module.exports = { ROOT, SERVER, serverRequire, playwright };
