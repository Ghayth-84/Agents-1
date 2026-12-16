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
async function bioClick(page) {
  await page.click('#srlock [data-bio]');
  await page.waitForFunction(() => { const o = document.getElementById('srlock'); if (!o) return true; const b = o.querySelector('[data-bio]'); return b && !b.disabled; }, null, { timeout: 30000 });
}
async function lockByHide(page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  });
  await page.waitForFunction(() => SRS.lockState === 'locked' && document.querySelector('#srlock [data-bio]'), null, { timeout: 15000 });
}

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

  check('no page errors', !log.some((l) => l.startsWith('pageerror')), log.filter((l) => l.startsWith('pageerror')));
  await ctx.close();
});
