// Opens the SERVER build in Chromium at http://localhost:8765/ (served from memory through page.route; localhost is
// a secure context). Requests to the app-test emulators (Firestore, Auth, Storage, Functions) pass through; everything else is aborted (fonts, the qrcode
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

/* opts.block(url) -> true to abort an emulator request too (e.g. "server can't be reached").
   opts.fulfil(url, request) -> a Playwright fulfil object to answer that request here (e.g. a stub answer of a callable
   function for a case the real server can not give on purpose, such as "internal"), or null. An EMULATOR request
   reaches fulfil only when opts.block(url) is true for it. */
async function open(vp = DESK, opts = {}) {
  const b = await browser();
  const ctx = await b.newContext({ viewport: vp, hasTouch: vp.width < 600, isMobile: vp.width < 600, deviceScaleFactor: 1 });
  const { page, log } = await newPage(ctx, opts);
  return { ctx, page, log };
}
/* One more tab in the same browser context (same IndexedDB, same kept sign-in), with the same routes. */
async function newPage(ctx, opts = {}) {
  const html = app();
  const page = await ctx.newPage();
  const log = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => log.push('pageerror: ' + e.message));
  // Emulator requests are NOT routed (an intercepted request loses its CORS preflight in Chromium), unless opts.block
  // wants them aborted.
  const isEmu = (u) => u.protocol === 'http:' && EMU.has(u.host);
  await page.route((u) => !isEmu(u) || !!(opts.block && opts.block(u)), async (r) => {
    const u = new URL(r.request().url());
    if (opts.fulfil) { const f = await opts.fulfil(u, r.request()); if (f) return r.fulfill(f); }
    if (u.origin === ORIGIN) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    if (/qrcode\.min\.js/.test(u.href)) return r.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    return r.abort(isEmu(u) ? 'connectionrefused' : 'failed');
  });
  await page.goto(ORIGIN + '/', { waitUntil: 'load' });
  return { page, log };
}
const bootState = (page) => page.evaluate(() => (window.SRS && window.SRS.bootState) || null);
/* Wait until the boot stops on a state other than "connecting" (and other than signedOut, unless allowed). */
async function waitBoot(page, ms = 30000, allowSignedOut = false) {
  await page.waitForFunction((a) => window.SRS && SRS.bootState && SRS.bootState !== 'connecting' && (a || SRS.bootState !== 'signedOut'), allowSignedOut, { timeout: ms });
  return bootState(page);
}
/* Sign in through the page's own sign-in form (a "fresh" sign-in of this page). Resolves with the uid. */
async function signIn(page, acc) {
  await page.waitForSelector('form[data-srsauth=signin]', { timeout: 30000 });
  await page.evaluate(([e, p]) => { const f = document.querySelector('form[data-srsauth=signin]'); f.email.value = e; f.password.value = p; f.requestSubmit(); }, [acc.email, acc.password]);
  await page.waitForFunction(() => SRS.auth().currentUser, null, { timeout: 30000 });
  return page.evaluate(() => SRS.auth().currentUser.uid);
}
/* The app lock passcode the tests use. */
const PIN = '246810';
/* Fill a field by name inside the lock overlay and submit its form. */
async function lockSubmit(page, values) {
  await page.evaluate((v) => {
    const o = document.getElementById('srlock'); const f = o.querySelector('form');
    for (const [k, x] of Object.entries(v)) f.querySelector('[name=' + k + ']').value = x;
    f.requestSubmit();
  }, values);
}
/* After a sign-in: wait for the boot; set the lock up when asked (passcode, then "Not now" for biometrics). */
async function afterSignIn(page, ms = 60000) {
  let st = await waitBoot(page, ms);
  if (st === 'lockSetup') {
    await lockSubmit(page, { srPin1: PIN, srPin2: PIN });
    await page.waitForFunction(() => SRS.bootState !== 'lockSetup', null, { timeout: ms });
    st = await bootState(page);
    if (st === 'lockBio') { await page.click('#srlock [data-skip]'); await page.waitForFunction(() => SRS.bootState !== 'lockBio', null, { timeout: ms }); }
    st = await waitBoot(page, ms);
  }
  return st;
}
/* Open, sign in, set up the lock, and wait for the boot. */
async function openAs(acc, vp = DESK, opts = {}) {
  const o = await open(vp, opts);
  await waitBoot(o.page, 30000, true);
  await signIn(o.page, acc);
  o.state = await afterSignIn(o.page);
  return o;
}
const toasts = (page) => page.evaluate(() => [...document.querySelectorAll('#toasts > *')].map((t) => t.textContent.trim()).filter(Boolean));
async function close() { if (browserP) { const b = await browserP; browserP = null; await b.close(); } }

module.exports = { ORIGIN, PHONE, DESK, PIN, open, newPage, openAs, afterSignIn, lockSubmit, waitBoot, signIn, bootState, toasts, close };
