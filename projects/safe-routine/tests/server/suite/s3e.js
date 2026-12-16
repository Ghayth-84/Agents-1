// s3e: app lock fix round 1 (A3). Several tabs guessing at once (the count is never lost), a record already at 5 =
// signed out at once, the Calendar with no input locks (a scroll / mouse move is not use), the keyboard stays in the
// lock (Tab, Escape never reaches the form behind), the boot card is gone under the lock, leaving the app during the
// load covers it, a damaged lock record can still sign out, a turned-off person sees no team list, and an access-log
// "dropped" note with no writer is written as the signed-in person.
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
const patchRec = (page, k, patch) => page.evaluate(([key, p]) => new Promise((res) => {
  const r = indexedDB.open('sr_lock', 1);
  r.onsuccess = () => { const tx = r.result.transaction('locks', 'readwrite'), st = tx.objectStore('locks'); const g = st.get(key);
    g.onsuccess = () => { st.put(Object.assign({}, g.result, p), key); }; tx.oncomplete = () => { r.result.close(); res(true); }; };
}), [k, patch]);
async function setHidden(page, h) {
  await page.evaluate((x) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (x ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, h);
}
async function lockByHide(page) {
  await page.evaluate(() => { SRS.testHooks.graceMs = 0; });
  await setHidden(page, true); await setHidden(page, false);
  await page.waitForFunction(() => SRS.lockState === 'locked' && document.querySelector('#srlock form[data-lockform]'), null, { timeout: 15000 });
}
async function pinOpen(page) {
  await B.lockSubmit(page, { srPin: B.PIN });
  await page.waitForFunction(() => SRS.lockState === 'open', null, { timeout: 30000 });
}
/* Focus the passcode field and wait until the focus really is there (the lock screen also moves it there after 30 ms). */
async function pinFocused(page) {
  await page.waitForFunction(() => { const p = document.getElementById('srPin'); if (!p) return false; if (document.activeElement !== p) p.focus(); return document.activeElement === p; }, null, { timeout: 10000, polling: 50 });
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'srPin', null, { timeout: 10000, polling: 'raf' });
}
async function waitReloaded(page, state, ms = 60000) {
  const t0 = Date.now();
  for (;;) {
    try { await page.waitForFunction((s) => window.SRS && SRS.bootState === s, state, { timeout: 5000 }); return true; }
    catch (e) { if (Date.now() - t0 > ms) return false; }
  }
}
const note = (page) => page.evaluate(() => { const n = document.querySelector('[data-note]'); return n ? n.textContent.trim() : ''; });
const focusInfo = (page) => page.evaluate(() => { const a = document.activeElement; const o = document.getElementById('srlock');
  return { inLock: !!(o && a && o.contains(a)), what: a ? (a.id || a.getAttribute('data-bio') !== null && 'bio' || a.getAttribute('data-signout') !== null && 'signout' || a.className || a.tagName) : null }; });

main('s3e app lock fix round 1', async () => {
  const co = await E.company('s3e');
  const T = co.tech, O = co.owner, key = T.uid + '|' + co.cid;

  // 1. Four tabs, four wrong passcodes at the same moment: the stored count is 4.
  {
    const { page, ctx, log } = await B.openAs(T, B.PHONE);
    check('tab 1: ready', (await B.bootState(page)) === 'ready');
    const tabs = [page];
    for (let i = 0; i < 3; i++) { const t = await B.newPage(ctx); tabs.push(t.page); }
    for (const t of tabs.slice(1)) await B.waitBoot(t, 60000);
    await lockByHide(page);
    const states = await Promise.all(tabs.map((t) => B.bootState(t).then((b) => t.evaluate(() => SRS.lockState).then((l) => b + '/' + l))));
    check('four tabs: each shows the lock', states.every((s) => /locked/.test(s)), states);
    await Promise.all(tabs.map((t, i) => B.lockSubmit(t, { srPin: '00000' + (i + 1) })));
    await Promise.all(tabs.map((t) => t.waitForFunction(() => { const m = document.querySelector('#srlock [data-msg]'); return m && !m.hidden && /Wrong passcode/.test(m.textContent); }, null, { timeout: 60000 }).catch(() => null)));
    const r4 = await lockRec(page, key);
    const msgs = await Promise.all(tabs.map(lockMsg));
    check('four wrong passcodes at once in four tabs: the stored count is 4 (none lost)', r4 && r4.fails === 4, { fails: r4 && r4.fails, msgs });
    check('the four tabs told 4, 3, 2, 1 tries left (each try counted once)', msgs.map((m) => +((/(\d) tr/.exec(m) || [])[1])).sort().join() === '1,2,3,4', msgs);
    // A page closed between "fails = 5" and the sign-out: the next page load signs out at once.
    await patchRec(page, key, { fails: 5 });
    for (const t of tabs.slice(1)) await t.close();
    await page.reload({ waitUntil: 'load' });
    const out = await waitReloaded(page, 'signedOut');
    check('a record already at 5 wrong passcodes: signed out at the boot, before any guess', out && /5 wrong passcodes/.test(await note(page)) && await page.evaluate(() => !SRS.auth().currentUser), await note(page));
    check('tabs: no page errors', !log.some((l) => l.startsWith('pageerror')), log.filter((l) => l.startsWith('pageerror')));
    await ctx.close();
  }

  // 2. The Calendar with scrolls and mouse moves but no real input locks after the idle time.
  const { page, ctx, log } = await B.openAs(O, B.DESK);
  const okey = O.uid + '|' + co.cid;
  check('owner: ready', (await B.bootState(page)) === 'ready');
  await page.evaluate(() => go('calendar'));
  await page.waitForTimeout(500);
  await page.evaluate(() => { SRS.testHooks.idleMs = 2500; window.__scr = setInterval(() => {
    document.querySelectorAll('#main, #main *').forEach((n) => { if (n.scrollHeight > n.clientHeight + 4) n.scrollTop = n.scrollTop > 0 ? 0 : 40; });
    document.dispatchEvent(new Event('scroll')); }, 200); });
  const moves = (async () => { for (let i = 0; i < 60; i++) { try { await page.mouse.move(100 + (i % 10) * 20, 300 + (i % 7) * 10); } catch (e) { return; } await page.waitForTimeout(250); } })();
  const idleLocked = await page.waitForFunction(() => SRS.lockState === 'locked', null, { timeout: 25000 }).then(() => true, () => false);
  await moves;
  await page.evaluate(() => { clearInterval(window.__scr); SRS.testHooks.idleMs = null; });
  check('Calendar, scrolls + mouse moves, no tap or key: locks after the idle time (why "idle")', idleLocked && (await page.evaluate(() => SRS.lastLockWhy)) === 'idle', await page.evaluate(() => [SRS.lockState, S.view.tab]));
  await pinOpen(page);

  // 3. The keyboard stays in the lock: a changed form behind, Tab cycles in the lock, Escape doesn't touch the form.
  await page.evaluate(() => go('users'));
  await page.evaluate(() => SRS.authUi.inviteForm());
  await page.fill('form[data-srsauth=invite] [name=name]', 'Half typed');
  await lockByHide(page);
  await pinFocused(page); /* the lock screen moves the focus to the passcode field after 30 ms: wait for it to settle */
  const seen = [];
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); seen.push(await focusInfo(page)); }
  check('Tab: focus stays in the lock screen and goes round', seen.every((x) => x.inLock) && new Set(seen.map((x) => x.what)).size >= 3, seen);
  await pinFocused(page);
  await page.keyboard.press('Shift+Tab');
  const back = await focusInfo(page);
  check('Shift+Tab from the passcode field: to the last button of the lock', back.inLock && back.what === 'signout', back);
  await pinFocused(page);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(400);
  const behind = await page.evaluate(() => ({ form: !!document.querySelector('form[data-srsauth=invite]'), name: (document.querySelector('form[data-srsauth=invite] [name=name]') || {}).value,
    layers: document.getElementById('overlays').children.length, discard: /Discard changes/.test(document.getElementById('overlays').textContent), lock: SRS.lockState }));
  check('Escape / Ctrl+K in the lock: the form behind is untouched (still open, no "Discard changes?")', behind.form && behind.name === 'Half typed' && behind.layers === 1 && !behind.discard && behind.lock === 'locked', behind);
  await pinOpen(page);
  check('after unlocking, the form is still there with its typing', await page.evaluate(() => (document.querySelector('form[data-srsauth=invite] [name=name]') || {}).value === 'Half typed'));
  await page.evaluate(() => closeOverlay());

  // 4. At the boot: the lock has no boot card (#setup) behind it; Tab works there.
  await page.reload({ waitUntil: 'load' });
  check('reload: locked', (await B.waitBoot(page, 60000)) === 'locked');
  const bootCard = await page.evaluate(() => !!document.querySelector('#setup[data-srsboot]'));
  await pinFocused(page);
  await page.keyboard.press('Tab');
  const f1 = await focusInfo(page);
  check('boot lock: the boot card is off the page while the lock shows; Tab moves inside the lock', !bootCard && f1.inLock && f1.what !== 'srPin', { bootCard, f1 });

  // 5. Leaving the app while the company loads: covered at once, the data never shows uncovered.
  await page.evaluate(() => { const orig = window.loadAll; window.loadAll = async function () { await new Promise((r) => setTimeout(r, 2500)); return orig.apply(this, arguments); }; });
  await B.lockSubmit(page, { srPin: B.PIN });
  await page.waitForFunction(() => SRS.bootState === 'connecting' && SRS.lockState === 'open', null, { timeout: 30000 });
  const midBack = await page.evaluate(() => { SRS.testHooks.graceMs = null;
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange'));
    const covered = SRS.lockState === 'veil' && !!document.getElementById('srlock');
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange'));
    return { covered, after: SRS.lockState, card: (document.querySelector('#setup[data-srsboot]') || {}).dataset?.srsboot || null, boot: SRS.bootState }; });
  check('during the load, leave and come back at once: covered, then the "Connecting" card is back (no passcode)', midBack.covered && midBack.after === 'open' && midBack.card === 'connecting' && midBack.boot === 'connecting', midBack);
  await page.evaluate(() => { SRS.testHooks.graceMs = 0; Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  check('during the load, page hidden: covered at once', (await page.evaluate(() => SRS.lockState)) === 'veil');
  await page.waitForFunction(() => SRS.bootState === 'ready', null, { timeout: 60000 });
  const whileHidden = await page.evaluate(() => ({ st: SRS.lockState, cover: !!document.getElementById('srlock'), inert: !!document.getElementById('main').closest('[inert]') }));
  check('the load ends while hidden: still covered, the app behind inert', whileHidden.st === 'veil' && whileHidden.cover && whileHidden.inert, whileHidden);
  await setHidden(page, false);
  await page.waitForFunction(() => SRS.lockState === 'locked', null, { timeout: 15000 });
  check('back after the grace time: the passcode is needed', (await page.evaluate(() => SRS.lastLockWhy)) === 'hidden');
  await pinOpen(page);
  check('passcode: the app is usable, loaded', await page.evaluate(() => SRS.bootState === 'ready' && !document.getElementById('main').closest('[inert]') && S.users.length > 0));

  // 5b. Fix round 2 C1: the phone clock set back while away: locked (fail closed), never opened by the grace time.
  await page.evaluate(() => { SRS.testHooks.graceMs = null; });
  await setHidden(page, true);
  await page.evaluate(() => { window.__realNow = Date.now.bind(Date); Date.now = () => window.__realNow() - 86400000; });
  await setHidden(page, false);
  const cb = await page.waitForFunction(() => SRS.lockState === 'locked', null, { timeout: 10000 }).then(() => true, () => false);
  await page.evaluate(() => { Date.now = window.__realNow; });
  check('clock set back 1 day while away (back after 0 s): locked, the passcode is needed', cb && (await page.evaluate(() => SRS.lastLockWhy)) === 'hidden', await page.evaluate(() => SRS.lockState));
  await pinOpen(page);
  // The same with a small step back (2 minutes): the wall clock and performance.now disagree: locked.
  await setHidden(page, true);
  await page.evaluate(() => { Date.now = () => window.__realNow() - 120000; });
  await setHidden(page, false);
  const cb2 = await page.waitForFunction(() => SRS.lockState === 'locked', null, { timeout: 10000 }).then(() => true, () => false);
  await page.evaluate(() => { Date.now = window.__realNow; });
  check('clock set back 2 minutes while away: locked', cb2, await page.evaluate(() => SRS.lockState));
  await pinOpen(page);
  // The idle lock still works with the clock set back (it is measured with performance.now too).
  await page.evaluate(() => { SRS.testHooks.idleMs = 1500; Date.now = () => window.__realNow() - 3600000; });
  const ci = await page.waitForFunction(() => SRS.lockState === 'locked', null, { timeout: 20000 }).then(() => true, () => false);
  await page.evaluate(() => { Date.now = window.__realNow; SRS.testHooks.idleMs = null; });
  check('clock set back 1 hour while open: the idle lock still fires (why "idle")', ci && (await page.evaluate(() => SRS.lastLockWhy)) === 'idle', await page.evaluate(() => SRS.lockState));
  await pinOpen(page);
  // Fix round 2 W4: back from the back-forward cache with only a "pageshow" (no visible event): handled.
  await setHidden(page, true);
  const ps = await page.evaluate(() => { const v = SRS.lockState;
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    return { veil: v, after: SRS.lockState, cover: !!document.getElementById('srlock') }; });
  check('pageshow (from the back-forward cache) within the grace time: the cover goes, not stuck on the veil', ps.veil === 'veil' && ps.after === 'open' && !ps.cover, ps);

  // 6. Access log: a "dropped" note for a line with no writer is made as the signed-in person.
  const dz = await page.evaluate(() => { const d = axDropEntry({ id: 'ax_v_nowriter_abcd1234', m: 'live', rec: { kind: 'job', byId: null, at: new Date().toISOString(), day: '2026-12-16' } }, 'full');
    return d ? { id: d.id, byId: d.rec.byId, uid: SRS.session.uid } : null; });
  check('access log: a "dropped" note for a line with no writer: byId and id = the signed-in person', dz && dz.byId === dz.uid && dz.id.startsWith('ax_drop_' + dz.uid + '_'), dz);

  // 7. A damaged lock record: a message, the buttons work again, Sign out works.
  await patchRec(page, okey, { salt: '%%%not base64%%%' });
  await lockByHide(page);
  await B.lockSubmit(page, { srPin: B.PIN });
  await page.waitForFunction(() => { const m = document.querySelector('#srlock [data-msg]'); return m && !m.hidden; }, null, { timeout: 30000 });
  const dm = await lockMsg(page);
  const btns = await page.evaluate(() => [...document.querySelectorAll('#srlock button')].map((b) => b.disabled));
  check('damaged record: "damaged… Sign out", every button usable again', /damaged/.test(dm) && btns.length >= 2 && btns.every((d) => !d), { dm, btns });
  await page.click('#srlock [data-signout]');
  check('damaged record: Sign out works', await waitReloaded(page, 'signedOut'));
  check('owner page: no page errors', !log.some((l) => l.startsWith('pageerror')), log.filter((l) => l.startsWith('pageerror')));
  await ctx.close();

  // 8. A turned-off person: "Your access was turned off" + Sign out; never a team list (also not in a person picker).
  {
    const { page: p, ctx: c, log: l2 } = await B.openAs(T, B.PHONE);
    check('tech again: ready', (await B.bootState(p)) === 'ready');
    const only = await p.evaluate(() => { const d = document.createElement('select'); d.innerHTML = userOptions(false); return [...d.options].map((o) => o.value).filter(Boolean); });
    check('person picker lists only the signed-in person', only.length === 1 && only[0] === T.uid, only);
    const whoBox = () => p.evaluate(() => { const w = document.createElement('div'); w.innerHTML = '<div class="field"><select data-whosel></select></div>'; whoPickerExtra(w); return !!w.querySelector('[data-whosignout] [data-signoutbtn]'); });
    check('red tag "who" box, active person: no extra Sign out', !(await whoBox()));
    await E.seed({ ['companies/' + co.cid + '/members/' + T.uid]: { name: T.name, role: 'technician', active: false, trade: 'hvac', gasLicence: 'G2', tssaOnFile: true, createdAt: E.iso(-20), roleLogId: 'seed' } });
    await p.evaluate(() => freshMe(null, {}));
    await p.waitForFunction(() => !!document.querySelector('#main [data-accessoff]'), null, { timeout: 20000 }).catch(() => null);
    const off = await p.evaluate(() => ({ card: !!document.querySelector('#main [data-accessoff]'), picker: !!document.querySelector('#pickSel'), text: document.getElementById('main').textContent, signout: !!document.querySelector('#main [data-accessoff] [data-signoutbtn]'), user: S.userId }));
    check('turned off: "Your access was turned off" + Sign out; no person picker, no team names', off.card && off.signout && !off.picker && !/Olga Owner/.test(off.text) && off.user === null, off);
    const only2 = await p.evaluate(() => { const d = document.createElement('select'); d.innerHTML = userOptions(false); return [...d.options].map((o) => o.textContent); });
    check('turned off: the person picker offers nobody', only2.length === 1 && /turned off/.test(only2[0]), only2);
    check('turned off: the red tag "who" box gets a Sign out button', await whoBox());
    await p.click('#main [data-accessoff] [data-signoutbtn]');
    check('turned off: Sign out works', await waitReloaded(p, 'signedOut'));
    check('tech page: no page errors', !l2.some((l) => l.startsWith('pageerror')), l2.filter((l) => l.startsWith('pageerror')));
    await c.close();
  }

  // 9. Fix round 2 W3: two tabs on the sign-in screen; the person signs in in tab B. Tab A is NOT a fresh sign-in: no
  //    lock setup there, no record deleted, nobody signed out.
  {
    const { page: A, ctx: c, log: l3 } = await B.open(B.PHONE);
    const { page: Bp } = await B.newPage(c);
    await B.waitBoot(A, 30000, true); await B.waitBoot(Bp, 30000, true);
    check('two tabs: both on the sign-in screen', (await B.bootState(A)) === 'signedOut' && (await B.bootState(Bp)) === 'signedOut');
    await B.signIn(Bp, O);
    const sb = await B.afterSignIn(Bp);
    const recB = await lockRec(Bp, okey);
    await A.waitForFunction(() => SRS.bootState && !['signedOut', 'connecting'].includes(SRS.bootState), null, { timeout: 30000 }).catch(() => null);
    await Bp.waitForTimeout(1500);
    const sa = await B.bootState(A), recB2 = await lockRec(Bp, okey);
    const stillIn = await Bp.evaluate(() => !!SRS.auth().currentUser && SRS.bootState === 'ready');
    check('tab B (signed in by its own form): lock setup, then ready', sb === 'ready' && recB && recB.setAt, { sb, recB });
    check('tab A (sign-in came from tab B): no lock setup there ("other tab" or the lock), nobody signed out, B\'s record kept',
      ['otherTab', 'locked'].includes(sa) && stillIn && recB2 && recB2.setAt === recB.setAt && recB2.salt === recB.salt, { sa, stillIn, recB2 });
    await A.reload({ waitUntil: 'load' });
    check('tab A reloaded: locked (passcode), not a new setup', (await B.waitBoot(A, 60000)) === 'locked');
    check('two tabs: no page errors', !l3.some((l) => l.startsWith('pageerror')), l3.filter((l) => l.startsWith('pageerror')));
    await c.close();
  }
});
