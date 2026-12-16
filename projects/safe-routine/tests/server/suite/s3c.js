// s3c: Face ID / fingerprint for the app lock (WebAuthn), with Chromium's virtual authenticator (CDP WebAuthn domain:
// an "internal" platform authenticator with user verification). Turn on after the passcode; unlock with it after the
// app opens again; when the check fails (user not verified, or the key is gone) the passcode still works.
// This is a software authenticator: it shows the page's WebAuthn calls are right, not how a real phone's Face ID acts.
'use strict';
const { check, main } = require('../lib/check');
const E = require('../lib/emu');
const B = require('../lib/browser');

const lockMsg = (page) => page.evaluate(() => { const m = document.querySelector('#srlock [data-msg]'); return m && !m.hidden ? m.textContent.trim() : ''; });
const lockRec = (page, k) => page.evaluate((key) => new Promise((res) => {
  const r = indexedDB.open('sr_lock', 1);
  r.onsuccess = () => { const g = r.result.transaction('locks').objectStore('locks').get(key); g.onsuccess = () => { r.result.close(); res(g.result || null); }; };
  r.onerror = () => res('err');
}), k);
async function enterWrong(page) {
  await B.lockSubmit(page, { srPin: '000001' });
  await page.waitForFunction(() => { const m = document.querySelector('#srlock [data-msg]'); return m && !m.hidden && /Wrong passcode/.test(m.textContent); }, null, { timeout: 30000 });
}
async function bioClick(page) {
  await page.click('#srlock [data-bio]');
  await page.waitForFunction(() => { const o = document.getElementById('srlock'); if (!o) return true; const b = o.querySelector('[data-bio]'); return b && !b.disabled; }, null, { timeout: 30000 });
}
/* Leave the app and come back (grace time 0 through the emu-only hook: always locks). bio: wait for the Face ID button. */
async function lockByHide(page, bio = true) {
  await page.evaluate(() => {
    SRS.testHooks.graceMs = 0;
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction((b) => SRS.lockState === 'locked' && document.querySelector('#srlock form[data-lockform]') && (!b || document.querySelector('#srlock [data-bio]')), bio, { timeout: 15000 });
}
const lockView = (page) => page.evaluate(() => { const o = document.getElementById('srlock'); const w = o && o.querySelector('[data-pinwhy]');
  return { st: SRS.lockState, bio: !!(o && o.querySelector('[data-bio]')), why: w ? w.textContent.trim() : '' }; });
async function pinOpen(page) {
  await B.lockSubmit(page, { srPin: B.PIN });
  await page.waitForFunction(() => SRS.lockState === 'open', null, { timeout: 30000 });
}
/* Fake clock (emu-only hook) so that "now" is the given local time; returns that time in ms. */
const setClock = (page, y, mo, d, h, mi) => page.evaluate(([a, b, c, e, f]) => { const t = new Date(a, b, c, e, f).getTime(); SRS.testHooks.clockOffsetMs = t - Date.now(); return t; }, [y, mo, d, h, mi]);
const setLastPin = (page, k, t) => page.evaluate(([key, v]) => new Promise((res) => {
  const r = indexedDB.open('sr_lock', 1);
  r.onsuccess = () => { const tx = r.result.transaction('locks', 'readwrite'), st = tx.objectStore('locks'); const g = st.get(key);
    g.onsuccess = () => { st.put(Object.assign({}, g.result, { lastPinAt: v, maxSeenAt: v }), key); }; tx.oncomplete = () => { r.result.close(); res(true); }; };
}), [k, t]);

main('s3c app lock with a virtual platform authenticator', async () => {
  const co = await E.company('s3c');
  const O = co.owner, key = O.uid + '|' + co.cid;
  const { page, ctx, log } = await B.open(B.PHONE);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: {
    protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await B.waitBoot(page, 30000, true);
  check('the page sees a platform authenticator', await page.evaluate(() => PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()));
  await B.signIn(page, O);
  check('fresh sign-in: lock setup', (await B.waitBoot(page)) === 'lockSetup');
  await B.lockSubmit(page, { srPin1: B.PIN, srPin2: B.PIN });
  await page.waitForFunction(() => SRS.bootState !== 'lockSetup', null, { timeout: 60000 });
  check('after the passcode: "Face ID / fingerprint" offered', (await B.bootState(page)) === 'lockBio');
  await page.click('#srlock [data-bio]');
  await page.waitForFunction(() => SRS.bootState !== 'lockBio', null, { timeout: 60000 });
  const st = await B.waitBoot(page, 60000);
  const rec = await lockRec(page, key);
  const creds = (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials;
  check('"Turn on": one key made on the authenticator, its id stored with the lock', st === 'ready' && rec && rec.cred && rec.cred.id && creds.length === 1
    && Buffer.from(rec.cred.id, 'base64').equals(Buffer.from(creds[0].credentialId, 'base64')), { st, rec, n: creds.length });
  check('the key is not tied to a readable user id (SHA-256 of uid|cid, not the uid)', creds[0] && Buffer.from(creds[0].userHandle || '', 'base64').length === 32 && !Buffer.from(creds[0].userHandle || '', 'base64').toString('utf8').includes(O.uid), creds[0] && creds[0].userHandle);

  // The app opens again: locked; Face ID / fingerprint unlocks.
  await page.reload({ waitUntil: 'load' });
  check('app opened again: locked, with the Face ID / fingerprint button', (await B.waitBoot(page, 60000)) === 'locked' && await page.locator('#srlock [data-bio]').count() === 1);
  await page.click('#srlock [data-bio]');
  const okBio = await page.waitForFunction(() => SRS.bootState === 'ready', null, { timeout: 60000 }).then(() => true, () => false);
  check('Face ID / fingerprint: unlocks and the app loads', okBio && (await page.evaluate(() => S.jobs.length)) === 1, await B.bootState(page));

  // The check fails (person not verified): message, still locked; the passcode works.
  await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: false });
  await lockByHide(page);
  await bioClick(page);
  const m1 = await lockMsg(page);
  check('not verified: "didn\'t work. Use your passcode", still locked', /didn't work/.test(m1) && (await page.evaluate(() => SRS.lockState)) === 'locked', m1);
  await B.lockSubmit(page, { srPin: B.PIN });
  await page.waitForFunction(() => SRS.lockState === 'open', null, { timeout: 30000 });
  check('not verified: the passcode opens it', true);
  await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: true });

  // Owner decision (Dec 16 2026): the passcode is needed for the first unlock of each local day and 8 h after the last
  // correct passcode; in between Face ID may unlock, and a Face ID unlock never changes lastPinAt.
  const r0 = await lockRec(page, key);
  check('a correct passcode stores lastPinAt (and fails 0)', r0 && Number.isFinite(r0.lastPinAt) && Math.abs(r0.lastPinAt - Date.now()) < 120000 && r0.fails === 0, r0);
  await lockByHide(page);
  await enterWrong(page);
  await bioClick(page);
  const r1 = await lockRec(page, key);
  check('Face ID unlock: open; lastPinAt NOT changed; the wrong-passcode count NOT reset', (await page.evaluate(() => SRS.lockState)) === 'open' && r1.lastPinAt === r0.lastPinAt && r1.fails === 1, { r0, r1 });
  const today = await page.evaluate(() => { const d = new Date(); return [d.getFullYear(), d.getMonth(), d.getDate()]; });
  const [Y, M, D] = today;
  // 8 hours: last passcode at 01:00, now 09:01 the same day.
  const t1 = await page.evaluate(([a, b, c]) => new Date(a, b, c, 1, 0).getTime(), today);
  await setLastPin(page, key, t1);
  await setClock(page, Y, M, D, 9, 1);
  await lockByHide(page, false);
  const v8 = await lockView(page);
  check('8 hours after the last passcode (fake clock): no Face ID button, "Enter your passcode (needed once a day)"', v8.st === 'locked' && !v8.bio && /needed once a day/.test(v8.why), v8);
  await pinOpen(page);
  const r2 = await lockRec(page, key);
  check('the passcode opens it; lastPinAt = the (fake) time of that passcode; fails back to 0', r2.fails === 0 && Math.abs(r2.lastPinAt - (await page.evaluate(() => Date.now() + SRS.testHooks.clockOffsetMs))) < 60000, r2);
  // 7 hours after it, the same day: Face ID again.
  await setClock(page, Y, M, D, 16, 0);
  await lockByHide(page, false);
  const v7 = await lockView(page);
  check('7 hours later, same day: Face ID offered again', v7.st === 'locked' && v7.bio && !v7.why, v7);
  await bioClick(page);
  check('Face ID opens it (lastPinAt stays 09:01; the device has now seen 16:00)', (await page.evaluate(() => SRS.lockState)) === 'open');
  // Fix round 2 W2: the clock set back within the same day (to 10:00, after 16:00 was seen): the passcode is needed.
  await setClock(page, Y, M, D, 10, 0);
  await lockByHide(page, false);
  const vc = await lockView(page);
  check('clock set back the same day (16:00 seen, now 10:00, 1 h after the last passcode): no Face ID, "The time on this phone changed"', vc.st === 'locked' && !vc.bio && /time on this phone changed/.test(vc.why), vc);
  await pinOpen(page);
  check('after the passcode: not signed out, open', (await page.evaluate(() => SRS.lockState + '/' + !!SRS.auth().currentUser)) === 'open/true');
  // The 8-hour limit through the emu-only hook.
  await page.evaluate(() => { SRS.testHooks.pinMaxMs = 1000; });
  await page.waitForTimeout(1500);
  await lockByHide(page, false);
  const vh = await lockView(page);
  check('the limit is configurable (emu hook pinMaxMs = 1 s): passcode needed after it', vh.st === 'locked' && !vh.bio && /needed once a day/.test(vh.why), vh);
  await pinOpen(page);
  await page.evaluate(() => { SRS.testHooks.pinMaxMs = null; });
  check('the limit is 8 hours in the app', (await page.evaluate(() => SRS.lock.PIN_MAX_MS)) === 8 * 3600 * 1000);
  // Day change: last passcode 23:30, now 00:30 the next day (1 hour later).
  const t2 = await page.evaluate(([a, b, c]) => new Date(a, b, c, 23, 30).getTime(), today);
  await setLastPin(page, key, t2);
  await setClock(page, Y, M, D + 1, 0, 30);
  await lockByHide(page, false);
  const vd = await lockView(page);
  check('a new day (1 hour after the last passcode): passcode needed, no Face ID button', vd.st === 'locked' && !vd.bio && /needed once a day/.test(vd.why), vd);
  await pinOpen(page);
  // Back to the real clock: the last passcode is now "in the future" (clock moved back): the passcode is needed.
  await page.evaluate(() => { SRS.testHooks.clockOffsetMs = null; });
  await lockByHide(page, false);
  const vb = await lockView(page);
  check('last passcode time in the future (clock moved back): passcode needed ("The time on this phone changed")', vb.st === 'locked' && !vb.bio && /time on this phone changed/.test(vb.why), vb);
  await pinOpen(page);

  // The key is gone from the device: the same, passcode still works.
  await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: true });
  await cdp.send('WebAuthn.clearCredentials', { authenticatorId });
  await lockByHide(page);
  await bioClick(page);
  const m2 = await lockMsg(page);
  check('key gone: "didn\'t work", still locked', /didn't work/.test(m2) && (await page.evaluate(() => SRS.lockState)) === 'locked', m2);
  await B.lockSubmit(page, { srPin: B.PIN });
  await page.waitForFunction(() => SRS.lockState === 'open', null, { timeout: 30000 });
  check('key gone: the passcode opens it', true);

  // The company switch: config/main.allowBiometric. The owner turns it off in Settings → Company.
  await page.evaluate(() => { S.ui.settingsTab = 'company'; go('settings'); });
  await page.waitForSelector('[data-biocard]', { timeout: 15000 }).catch(() => null);
  const card = await page.evaluate(() => { const c = document.querySelector('[data-biocard]'); return c ? { text: c.textContent, btn: (c.querySelector('[data-biotoggle]') || {}).textContent } : null; });
  check('Settings → Company: the owner sees "Face ID / fingerprint for the app lock" (On)', card && /Face ID \/ fingerprint for the app lock/.test(card.text) && card.btn === 'On', card);
  await page.click('[data-biotoggle]');
  await page.waitForFunction(() => S.config.allowBiometric === false, null, { timeout: 15000 }).catch(() => null);
  const cfg = await E.read('companies/' + co.cid + '/config/main');
  check('the switch writes config/main.allowBiometric = false (the rules accept it)', cfg && cfg.allowBiometric === false && cfg.companyName, cfg);
  // A working key again, then the next lock deletes the stored id and offers no button.
  await page.evaluate((k) => new Promise((res) => { const r = indexedDB.open('sr_lock', 1); r.onsuccess = () => { const tx = r.result.transaction('locks', 'readwrite'), st = tx.objectStore('locks'); const g = st.get(k);
    g.onsuccess = () => { st.put(Object.assign({}, g.result, { cred: { id: 'AAAA' } }), k); }; tx.oncomplete = () => { r.result.close(); res(true); }; }; }), key);
  await lockByHide(page, false);
  const vf = await lockView(page), rf = await lockRec(page, key);
  check('switch off: no Face ID button at the lock; the stored credential id is deleted', vf.st === 'locked' && !vf.bio && rf.cred === null && rf.allowBio === false, { vf, rf });
  await pinOpen(page);
  // A new page load reads the switch before the company loads.
  await page.reload({ waitUntil: 'load' });
  check('switch off, app opened again: locked, no Face ID button', (await B.waitBoot(page, 60000)) === 'locked' && !(await lockView(page)).bio);
  await pinOpen(page);
  await page.waitForFunction(() => SRS.bootState === 'ready', null, { timeout: 60000 });
  // A fresh password sign-in with an old record on the device (the sign-in ended without the app's sign-out): the old
  // record goes and a new passcode is set; with the switch off no Face ID is offered and no key is made.
  await page.evaluate(() => SRS.signOut());
  await page.waitForFunction(() => window.SRS && SRS.bootState === 'signedOut', null, { timeout: 60000 }).catch(() => null);
  check('signed out without the app sign-out: the old lock record is still on the device', !!(await lockRec(page, key)));
  const nCred0 = (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials.length;
  await B.signIn(page, O);
  const sf = await B.waitBoot(page, 60000);
  check('fresh sign-in: the old record is deleted, a new passcode is asked for', sf === 'lockSetup' && (await lockRec(page, key)) === null, sf);
  await B.lockSubmit(page, { srPin1: '135790', srPin2: '135790' });
  await page.waitForFunction(() => SRS.bootState !== 'lockSetup', null, { timeout: 60000 });
  const sf2 = await B.waitBoot(page, 60000), rn = await lockRec(page, key);
  const nCred1 = (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials.length;
  check('switch off at setup: no "Face ID / fingerprint" step, no new key, record without a key', sf2 === 'ready' && rn && rn.cred === null && rn.allowBio === false && nCred1 === nCred0, { sf2, rn, nCred0, nCred1 });


  // Fix round 2: the owner turns the switch back on; the person turns Face ID on again from "Signed in as" (passcode first).
  const bioBtn = () => page.evaluate(() => !!document.querySelector('[data-bioonbtn]'));
  await page.waitForTimeout(1000);
  check('switch off: no "Turn on Face ID" button', !(await bioBtn()));
  await page.evaluate(() => { S.ui.settingsTab = 'company'; go('settings'); });
  await page.waitForSelector('[data-biotoggle]', { timeout: 15000 });
  await page.click('[data-biotoggle]');
  await page.waitForFunction(() => S.config.allowBiometric === true, null, { timeout: 15000 }).catch(() => null);
  const on = await page.waitForFunction(() => !!document.querySelector('[data-bioonbtn]'), null, { timeout: 15000 }).then(() => true, () => false);
  check('switch on again, no key here: "Turn on Face ID / fingerprint" offered', on);
  await page.evaluate(() => document.querySelector('[data-bioonbtn]').click());
  await page.waitForSelector('form[data-bioon]', { timeout: 10000 });
  const bioForm = async (pin) => {
    await page.evaluate((p) => { const f = document.querySelector('form[data-bioon]'); f.querySelector('[data-msg]').hidden = true; f.srBioPin.value = p; f.requestSubmit(); }, pin);
    await page.waitForFunction(() => { const f = document.querySelector('form[data-bioon]'); if (!f) return true; const m = f.querySelector('[data-msg]'); return m && !m.hidden; }, null, { timeout: 30000 });
  };
  const nC0 = (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials.length;
  await bioForm('000001');
  const wm = await page.evaluate(() => { const f = document.querySelector('form[data-bioon]'); return f ? f.querySelector('[data-msg]').textContent : ''; });
  check('turn on: a wrong passcode is refused and counted; no key made', /Wrong passcode\. 4 tries left/.test(wm) && (await lockRec(page, key)).fails === 1
    && (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials.length === nC0, wm);
  await bioForm('135790');
  const rOn = await lockRec(page, key), nC1 = (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials.length;
  check('turn on: after the right passcode a key is made and stored; the count is 0', rOn.cred && rOn.cred.id && rOn.fails === 0 && nC1 === nC0 + 1 && !(await page.evaluate(() => !!document.querySelector('form[data-bioon]'))), { rOn, nC0, nC1 });
  await page.waitForTimeout(800);
  check('a key here: the button is gone', !(await bioBtn()));
  await lockByHide(page);
  await bioClick(page);
  check('Face ID opens the lock again', (await page.evaluate(() => SRS.lockState)) === 'open', { st: await page.evaluate(() => SRS.lockState), msg: await lockMsg(page), rec: await lockRec(page, key), log: log.slice(-6) });

  check('no page errors', !log.some((l) => l.startsWith('pageerror')), log.filter((l) => l.startsWith('pageerror')));
  await ctx.close();
});
