// Opens the SERVER build in Chromium at http://localhost:8765/ (served from memory through page.route; localhost is
// a secure context). Requests to the app-test emulators pass through; everything else is aborted (fonts, the qrcode
// script gets an empty file), as in the default tests (tests/suite/h.js).
'use strict';
const fs = require('fs');
const { playwright } = require('./req');
const { HOSTS } = require('./emu');

const ORIGIN = 'http://localhost:8765';
const EMU = new Set(Object.values(HOSTS));
const PHONE = { width: 390, height: 844 }, DESK = { width: 1280, height: 860 };

function app() {
  const f = process.env.SR_SERVER_APP;
  if (!f || !fs.existsSync(f)) throw new Error('SR_SERVER_APP is not set to the server build (run.js builds it)');
  return fs.readFileSync(f, 'utf8');
}
let browserP = null;
const browser = () => (browserP = browserP || playwright().chromium.launch({ args: ['--disable-features=BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,LocalNetworkAccessChecks'] }));

/* opts.block(url) -> true to abort an emulator request too (e.g. "server can't be reached"). */
async function open(vp = DESK, opts = {}) {
  const html = app();
  const b = await browser();
  const ctx = await b.newContext({ viewport: vp, hasTouch: vp.width < 600, isMobile: vp.width < 600, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const log = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => log.push('pageerror: ' + e.message));
  // Emulator requests are NOT routed (an intercepted request loses its CORS preflight in Chromium), unless opts.block
  // wants them aborted.
  const isEmu = (u) => u.protocol === 'http:' && EMU.has(u.host);
  await page.route((u) => !isEmu(u) || !!(opts.block && opts.block(u)), (r) => {
    const u = new URL(r.request().url());
    if (u.origin === ORIGIN) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    if (/qrcode\.min\.js/.test(u.href)) return r.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    return r.abort(isEmu(u) ? 'connectionrefused' : 'failed');
  });
  await page.goto(ORIGIN + '/', { waitUntil: 'load' });
  return { ctx, page, log };
}
const bootState = (page) => page.evaluate(() => (window.SRS && window.SRS.bootState) || null);
/* Wait until the boot stops on a state other than "connecting" (and other than signedOut, unless allowed). */
async function waitBoot(page, ms = 30000, allowSignedOut = false) {
  await page.waitForFunction((a) => window.SRS && SRS.bootState && SRS.bootState !== 'connecting' && (a || SRS.bootState !== 'signedOut'), allowSignedOut, { timeout: ms });
  return bootState(page);
}
async function signIn(page, acc) {
  return page.evaluate(([e, p]) => SRS.auth().signInWithEmailAndPassword(e, p).then((c) => c.user.uid), [acc.email, acc.password]);
}
/* Open, sign in, and wait for the boot. */
async function openAs(acc, vp = DESK, opts = {}) {
  const o = await open(vp, opts);
  await waitBoot(o.page, 30000, true);
  await signIn(o.page, acc);
  o.state = await waitBoot(o.page, 45000);
  return o;
}
const toasts = (page) => page.evaluate(() => [...document.querySelectorAll('#toasts > *')].map((t) => t.textContent.trim()).filter(Boolean));
async function close() { if (browserP) { const b = await browserP; browserP = null; await b.close(); } }

module.exports = { ORIGIN, PHONE, DESK, open, openAs, waitBoot, signIn, bootState, toasts, close };
