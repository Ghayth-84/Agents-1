// s3b: the app lock of step A3 (owner decision 14). Setup refusals, what is stored (a salted PBKDF2 hash only), lock
// when the page is hidden, lock after no use (short time through the emu-only test hook), lock when the app opens
// again, wrong passcodes counted, 5 wrong = signed out with the drafts kept for the same person only, and a kept
// sign-in with no lock record on this device = sign in again.
'use strict';
const { check, main } = require('../lib/check');
const E = require('../lib/emu');
const B = require('../lib/browser');

const lockMsg = (page) => page.evaluate(() => { const m = document.querySelector('#srlock [data-msg]'); return m && !m.hidden ? m.textContent.trim() : ''; });
const lockRec = (page, k) => page.evaluate((key) => new Promise((res) => {
  const r = indexedDB.open('sr_lock', 1);
  r.onsuccess = () => { const g = r.result.transaction('locks').objectStore('locks').get(key); g.onsuccess = () => { r.result.close(); res(g.result || null); }; g.onerror = () => res('err'); };
  r.onerror = () => res('err');
}), k);
const delLockRec = (page, k) => page.evaluate((key) => new Promise((res) => {
  const r = indexedDB.open('sr_lock', 1);
  r.onsuccess = () => { const t = r.result.transaction('locks', 'readwrite'); t.objectStore('locks').delete(key); t.oncomplete = () => { r.result.close(); res(true); }; };
}), k);
const rawDraft = (page, k) => page.evaluate((key) => new Promise((res) => {
  const r = indexedDB.open('sr_offline');
  r.onsuccess = () => { const g = r.result.transaction('drafts').objectStore('drafts').get(key); g.onsuccess = () => { r.result.close(); res(g.result || null); }; g.onerror = () => res('err'); };
  r.onerror = () => res('err');
}), k);
/* Submit a passcode on the lock screen and wait until the screen has answered. */
async function enterPin(page, pin) {
  await B.lockSubmit(page, { srPin: pin });
  await page.waitForFunction(() => { const o = document.getElementById('srlock'); if (!o) return true; const b = o.querySelector('form button.primary'); return !b || !b.disabled || /Signing out/.test(o.textContent); }, null, { timeout: 30000 });
}
async function hide(page, hidden) {
  await page.evaluate((h) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}
/* After a page reload caused by the app (sign-out), wait for the new page's boot. */
async function waitReloaded(page, state, ms = 60000) {
  const t0 = Date.now();
  for (;;) {
    try { await page.waitForFunction((s) => window.SRS && SRS.bootState === s, state, { timeout: 5000 }); return true; }
    catch (e) { if (Date.now() - t0 > ms) return false; }
  }
}

main('s3b app lock', async () => {
  const co = await E.company('s3b');
  const T = co.tech, key = T.uid + '|' + co.cid;
  const { page, ctx, log } = await B.open(B.PHONE);
  await B.waitBoot(page, 30000, true);
  await B.signIn(page, T);

  // 1. First-time setup: refusals, then a good passcode.
  const st0 = await B.waitBoot(page);
  const l0 = await page.evaluate(() => ({ jobs: S.jobs.length, users: S.users.length, mainInert: document.getElementById('main') ? !!document.getElementById('main').closest('[inert]') : null }));
  check('fresh sign-in: "Set up the app lock" first, no data loaded yet', st0 === 'lockSetup' && !l0.jobs && !l0.users, { st0, l0 });
  const tries = [['12345', '12345', /exactly 6 digits/], ['12a456', '12a456', /exactly 6 digits/], ['111111', '111111', /too easy/], ['123456', '123456', /too easy/], ['987654', '987654', /too easy/], ['246810', '246811', /not the same/]];
  for (const [a, b, rx] of tries) {
    await B.lockSubmit(page, { srPin1: a, srPin2: b });
    const m = await lockMsg(page);
    check('setup refuses ' + a + '/' + b + ' (' + rx.source + ')', rx.test(m) && (await B.bootState(page)) === 'lockSetup', m);
  }
  check('setup: nothing stored before a good passcode', (await lockRec(page, key)) === null);
  const st1 = await B.afterSignIn(page);
  const j1 = await page.evaluate(() => ({ jobs: S.jobs.map((j) => j.id), mode, userId: S.userId }));
  // (A technician's job list stays empty until the jobs rules allow a technician's list query: that is the rules'
  // work, not the lock's. The team list loads, so the boot is "ready".)
  check('setup: good passcode, then the app opens (live, the signed-in person)', st1 === 'ready' && j1.mode === 'live' && j1.userId === T.uid, { st1, j1 });
  const rec = await lockRec(page, key);
  check('stored: a salted PBKDF2 hash only (600000 rounds, 16-byte salt, 32-byte hash, no passcode)',
    rec && rec.iter === 600000 && atobLen(rec.salt) === 16 && atobLen(rec.hash) === 32 && !JSON.stringify(rec).includes(B.PIN) && rec.cred === null && rec.fails === 0 && rec.uid === T.uid && rec.cid === co.cid,
    rec);
  const hp = await page.evaluate(async (pin) => {
    const s = new Uint8Array(16), b = (u) => btoa(String.fromCharCode(...u));
    const a = await SRS.lock._hashPin(pin, s, 1000), a2 = await SRS.lock._hashPin(pin, s, 1000), c = await SRS.lock._hashPin('135790', s, 1000);
    const s2 = new Uint8Array(16); s2[0] = 1; const d = await SRS.lock._hashPin(pin, s2, 1000);
    return { same: b(a) === b(a2), otherPin: b(a) !== b(c), otherSalt: b(a) !== b(d), weak: ['000000', '999999', '012345', '345678', '543210', '876543', '121212', '909090', '123123', '857857'].map(SRS.lock._weakPin), ok: ['246810', '135790', '120934', '112233', '121213'].map(SRS.lock._weakPin) };
  }, B.PIN);
  check('hash: same passcode + salt = same hash; another passcode or salt = another hash', hp.same && hp.otherPin && hp.otherSalt, hp);
  check('weak passcodes: all-same, straight runs, repeated pairs / triples refused; others (112233) allowed', hp.weak.every(Boolean) && !hp.ok.some(Boolean), hp);

  // 2. Leaving the app: covered AT ONCE (same task as the event); back within the 30 s grace: open with no passcode.
  const g0 = await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    const o = document.getElementById('srlock');
    return { st: SRS.lockState, cover: !!o, form: !!(o && o.querySelector('form')), inert: !!document.getElementById('main').closest('[inert]'), text: o ? o.textContent : '' };
  });
  check('page hidden: covered at once (synchronously), no form, the app behind inert', g0.st === 'veil' && g0.cover && !g0.form && g0.inert && !/JOB-|Tariq|Olga/.test(g0.text), g0);
  await hide(page, false);
  const g1 = await page.evaluate(() => ({ st: SRS.lockState, cover: !!document.getElementById('srlock'), inert: !!document.getElementById('main').closest('[inert]') }));
  check('back within the grace time: open again, no passcode', g1.st === 'open' && !g1.cover && !g1.inert, g1);
  check('grace time is 30 s in the app', (await page.evaluate(() => SRS.lock.GRACE_MS)) === 30000);
  // Away longer than the grace time (short through the emu-only hook): locked, the passcode is needed.
  await page.evaluate(() => { SRS.testHooks.graceMs = 300; });
  await hide(page, true);
  await page.waitForTimeout(500);
  await hide(page, false);
  await page.waitForFunction(() => SRS.lockState === 'locked', null, { timeout: 15000 });
  await page.evaluate(() => { SRS.testHooks.graceMs = null; });
  const lk = await page.evaluate(() => ({ why: SRS.lastLockWhy, inert: !!document.getElementById('main').closest('[inert]'), boot: SRS.bootState, overlay: !!document.querySelector('#srlock form[data-lockform]') }));
  check('away longer than the grace time: locked (why "hidden"), the app behind is inert', lk.why === 'hidden' && lk.inert === true && lk.overlay && lk.boot === 'ready', lk);
  await enterPin(page, '000001');
  const m1 = await lockMsg(page), r1 = await lockRec(page, key);
  check('wrong passcode: "4 tries left", counted on the device', /Wrong passcode\. 4 tries left/.test(m1) && r1.fails === 1, { m1, fails: r1.fails });
  await enterPin(page, B.PIN);
  const un = await page.evaluate(() => ({ st: SRS.lockState, overlay: !!document.getElementById('srlock'), inert: !!document.getElementById('main').closest('[inert]') }));
  check('right passcode: unlocked, the app usable again; the count goes back to 0', un.st === 'open' && !un.overlay && un.inert === false && (await lockRec(page, key)).fails === 0, un);

  // 3. No use for a while locks (short time through the emu-only hook; the real time is 5 minutes).
  check('idle time is 5 minutes in the app', (await page.evaluate(() => SRS.lock.IDLE_MS)) === 300000);
  await page.evaluate(() => { SRS.testHooks.idleMs = 1200; });
  await page.waitForFunction(() => SRS.lockState === 'locked', null, { timeout: 30000 });
  check('no use: locks (why "idle")', (await page.evaluate(() => SRS.lastLockWhy)) === 'idle');
  await page.evaluate(() => { SRS.testHooks.idleMs = null; });
  await enterPin(page, B.PIN);
  check('idle lock: the passcode opens it', (await page.evaluate(() => SRS.lockState)) === 'open');

  // 4. A draft of this person's job, kept on the phone (raw record, as autoDraft stores it).
  const dk = await page.evaluate(async (jobId) => {
    const sc = draftScope(), k = draftKeyOf(sc, jobId, 'lockTestForm');
    await (await idb()).put('drafts', k, Object.assign({}, sc, { jobId, name: 'lockTestForm', at: new Date().toISOString(), base: { note: '' }, vals: { note: 'typed before the lock' }, stamp: null, cids: {} }));
    await draftsRefresh();
    return { k, has: DRAFT_KEYS.has(k) };
  }, co.jobId);
  check('draft stored under this company + person', dk.has && dk.k.includes(encodeURIComponent('c:' + co.cid + ':' + T.uid)), dk);

  // 5. The app opens again (reload): locked before anything loads.
  await page.reload({ waitUntil: 'load' });
  const st2 = await B.waitBoot(page, 60000);
  const l2 = await page.evaluate(() => ({ jobs: S.jobs.length, users: S.users.length, mode }));
  check('app opened again: locked first, nothing loaded', st2 === 'locked' && !l2.jobs && !l2.users && l2.mode !== 'live', { st2, l2 });

  // 6. 5 wrong passcodes = signed out; lock record gone; the draft kept.
  for (let i = 1; i <= 4; i++) await enterPin(page, '00000' + i);
  check('4 wrong: "1 try left"', /1 try left/.test(await lockMsg(page)) && (await lockRec(page, key)).fails === 4);
  await B.lockSubmit(page, { srPin: '000005' });
  const out = await waitReloaded(page, 'signedOut');
  const note = await page.evaluate(() => { const n = document.querySelector('[data-note]'); return n ? n.textContent.trim() : ''; });
  check('5 wrong: signed out, the sign-in form says why', out && /5 wrong passcodes/.test(note), note);
  check('5 wrong: no user signed in, nothing loaded', await page.evaluate(() => !SRS.auth().currentUser && !S.jobs.length && !S.users.length));
  check('5 wrong: the lock record on this device is gone', (await lockRec(page, key)) === null);
  const kept = await rawDraft(page, dk.k);
  check('5 wrong: the draft is still on this phone', kept && kept.vals && kept.vals.note === 'typed before the lock', kept);

  // 7. Another person on this phone does not get it; the same person signing in again does.
  await B.signIn(page, co.owner);
  check('another person: boot ready after lock setup', (await B.afterSignIn(page)) === 'ready');
  await page.waitForTimeout(1500);
  check('another person: an ordinary typing draft of another person gives NO warning (safety work only)', await page.evaluate(() => !document.querySelector('[data-otherwork]')));
  // A waiting safety timeline entry of the technician (phone store, key part "~pend" under his company + person).
  const pk = await page.evaluate(async ([cid, uid, jid]) => {
    const k = 'live|' + encodeURIComponent('c:' + cid + ':' + uid) + '|~pend|' + encodeURIComponent(jid) + '|' + encodeURIComponent('~nlog:s3btest');
    await (await idb()).put('drafts', k, { mode: 'live', ws: 'c:' + cid + ':' + uid, at: new Date().toISOString(), nid: 's3btest', jid, note: 'x', by: 'Tariq Tech', byId: uid });
    return k;
  }, [co.cid, T.uid, co.jobId]);
  check('another person: a waiting safety entry of the technician is found', await page.evaluate(() => SRS.otherWork()));
  await page.evaluate(() => SRS.otherWorkWarn());
  await page.waitForFunction(() => !!document.querySelector('[data-otherwork]'), null, { timeout: 15000 }).catch(() => null);
  const ow = await page.evaluate(() => { const b = document.querySelector('[data-otherwork]'); return b ? b.textContent.replace(/\s+/g, ' ').trim() : ''; });
  check('another person of the company: plain warning, "tell the office" first (review S3), no names or details',
    /Tell the office: this phone has unsent safety work of another person\. Only that person can send it, by signing in on this phone\./.test(ow) && !/Tariq|lockTestForm|typed before|s3btest/.test(ow), ow);
  await page.evaluate(() => closeOverlay());
  // Review S3: at most once per app start.
  const again = await page.evaluate(async () => { const r = await SRS.otherWorkWarn(); return { r, shown: !!document.querySelector('[data-otherwork]') }; });
  check('another person: the warning shows at most once per app start (a second call shows nothing)', again.r === false && !again.shown, again);
  await page.evaluate(async (k) => { await (await idb()).del('drafts', k); }, pk);
  // A red tag kept on the phone by the technician (localStorage), then nothing.
  const rtk = await page.evaluate((uid) => { localStorage.setItem('sr_rtdraft_s3btest', JSON.stringify({ mode: 'live', at: new Date().toISOString(), by: 'Tariq Tech', byId: uid, jobId: 'job_not_loaded', items: [] })); return SRS.otherWork(); }, T.uid);
  const none = await page.evaluate(() => { localStorage.removeItem('sr_rtdraft_s3btest'); return SRS.otherWork(); });
  check('another person: a red tag kept by the technician is found; without it (only a typing draft) nothing', rtk === true && none === false, { rtk, none });
  const other = await page.evaluate(async (k) => { await draftsRefresh(); return { has: DRAFT_KEYS.has(k), prefixMine: k.startsWith(draftPrefix(draftScope())) }; }, dk.k);
  check('another person: the draft is not theirs (not listed, other key)', !other.has && !other.prefixMine, other);
  check('another person: the draft is still kept on the phone', !!(await rawDraft(page, dk.k)));
  await page.evaluate(() => SRS.signOutNow());
  await waitReloaded(page, 'signedOut');
  await B.signIn(page, T);
  check('same person again: new lock setup, then ready', (await B.afterSignIn(page)) === 'ready');
  await page.waitForTimeout(1500);
  check('same person again: no "another person" warning (the work is their own)', await page.evaluate(() => !document.querySelector('[data-otherwork]')));
  const mine = await page.evaluate(async (k) => { await draftsRefresh(); return { has: DRAFT_KEYS.has(k), prefixMine: k.startsWith(draftPrefix(draftScope())) }; }, dk.k);
  check('same person again: the draft is theirs again', mine.has && mine.prefixMine, mine);

  // 8. A kept sign-in with no lock record on this device: sign in again (never opens without a lock).
  await delLockRec(page, key);
  await page.reload({ waitUntil: 'load' });
  const out2 = await waitReloaded(page, 'signedOut');
  const note2 = await page.evaluate(() => { const n = document.querySelector('[data-note]'); return n ? n.textContent.trim() : ''; });
  check('kept sign-in, no lock record: signed out, "Sign in again to set up the app lock"', out2 && /set up the app lock/.test(note2) && await page.evaluate(() => !SRS.auth().currentUser && !S.jobs.length), note2);

  check('no page errors', !log.some((l) => l.startsWith('pageerror')), log.filter((l) => l.startsWith('pageerror')));
  await ctx.close();
});

function atobLen(s) { try { return Buffer.from(String(s), 'base64').length; } catch (e) { return -1; } }
