// Round 2c tests: W1 opened offline (alarm stops, reload offline quiet, read sent later), W2 load not waiting for pinned reads
// (parallel, cap), W3/W4 where() dedupe + solved merge, W5 overdue office-only/once/offline, W6 one safety notice for left unsafe,
// W7 own level-2 quiet + 'Your action', W8 no banner rebuild, W9 silence = sound + vibration, suggestions S1-S8, banner wording.
// Harness from t18 (fake server MemDB, fake clock via Date.now, Web Audio + vibration stubs).
const h = require('./h3');
const fs = require('fs');
const SHOT = require('./paths').OUT + '/';
const html = fs.readFileSync(require('./paths').APP, 'utf8').replace('const WRITE_TIMEOUT = 20000;', 'const WRITE_TIMEOUT = 1500;').replace('const VERIFY_TIMEOUT = 8000;', 'const VERIFY_TIMEOUT = 400;');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info).slice(0, 900) : '')); };
const ago = s => new Date(Date.now() - s * 1000).toISOString();
// Stubs: every oscillator start is recorded with its type, frequency, the gain of its output node and its length.
const STUBS = () => {
  window.__snd = []; window.__vib = []; window.__noResume = false;
  class FakeAC { constructor(){ this.state = 'suspended'; this.currentTime = 0; this.destination = {}; window.__acs = (window.__acs || 0) + 1; }
    /* like a real browser: resume works only after the user tapped / pressed a key on the page (sticky user activation) */
    resume(){ if (!window.__noResume && window.__gest) this.state = 'running'; return Promise.resolve(); }
    createGain(){ return { gain: { value: 0 }, connect(){} }; }
    createOscillator(){ const o = { type: '', frequency: { value: 0 }, connect(x){ o._out = x; }, start(t){ o._rec = { type: o.type, f: o.frequency.value, gain: o._out ? o._out.gain.value : null, t0: t }; window.__snd.push(o._rec); }, stop(t){ if (o._rec) o._rec.end = t; } }; return o; } }
  window.AudioContext = FakeAC; window.webkitAudioContext = FakeAC;
  window.__gest = false; ['pointerdown', 'keydown'].forEach(t => window.addEventListener(t, e => { if (e.isTrusted) window.__gest = true; }, true));
  try{ Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: function(p){ window.__vib.push(p); return true; } }); }catch(e){}
};
async function open(browser, vp, extra){
  const ctx = await browser.newContext(Object.assign({ viewport: vp, hasTouch: vp.width < 600, isMobile: vp.width < 600, deviceScaleFactor: 1 }, extra || {}));
  await ctx.addInitScript(STUBS);
  const page = await ctx.newPage(); const log = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') log.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => log.push('pageerror: ' + e.message));
  await page.route('**/*', r => { const u = r.request().url();
    if (u.startsWith('http://sr.test')) return r.fulfill({ status: 200, contentType: 'text/html', body: html });
    if (/qrcode\.min\.js/.test(u)) return r.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    return r.abort(); });
  await page.goto('http://sr.test/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
  return { page, log };
}
const hooks = p => p.evaluate(() => {
  window.__beh = {}; window.__cnt = {}; window.__off = 0;
  const realNow = Date.now.bind(Date); Date.now = () => realNow() + window.__off;
  const inc = k => { window.__cnt[k] = (window.__cnt[k] || 0) + 1; };
  const mkErr = e => Object.assign(new Error(e.message), e.code ? { code: e.code } : {});
  const od = MemDB.prototype.doc;
  MemDB.prototype.doc = function(path){ const d = od.call(this, path); const g = d.get, s = d.set, u = d.update;
    d.get = () => { inc(path + ':get'); return g(); };
    d.set = data => { inc(path + ':set'); for (const [re, b] of Object.entries(window.__beh)){ if (!new RegExp(re).test(path)) continue;
        if (b.setErr) return Promise.reject(mkErr(b.setErr)); }
      return s(data); };
    d.update = data => { inc(path + ':update'); return u(data); };
    return d; };
  window.__toastLog = []; const ot = toast; toast = (m, k, ms) => { window.__toastLog.push(m); return ot(m, k, ms); };
});
const beh = (p, B) => p.evaluate(B => { window.__beh = B || {}; }, B);
const cnt = (p, k) => p.evaluate(k => window.__cnt[k] || 0, k);
const setOff = (p, s) => p.evaluate(s => { window.__off = s * 1000; }, s);
const reset = p => p.evaluate(() => { [NOTE_OK, NOTE_MINE, NOTE_LOGGED, NOTE_RETRY, NOTE_AT, NOTE_TRIED, HZ_RECHECK, HZ_UNTOLD, HZ_IMMLOG, HZ_LATELOG, IMM_NID, IMM_LEGACY, ALERT_SIL, D12_REFUSED].forEach(m => m.clear());
  window.__beh = {}; window.__cnt = {}; window.__off = 0; window.__toastLog = []; window.__snd = []; window.__vib = []; delete db.runTransaction; NET.bad = false;
  lsSet(D12_KEY(), '[]'); try{ closeOverlay(); clearOverlays(); }catch(e){} try{ renderTop(); }catch(e){} });
const asUser = async (p, u) => { await p.evaluate(u => setUser(u, true), u); await p.evaluate(() => draftsRefresh()); };
const UNAV = { code: 'unavailable', message: 'unavailable (test)' };
const nDoc = (p, id) => p.evaluate(async id => { const d = await db.doc('notifications/' + id).get(); return d.exists ? d.data() : null; }, id);
const nIds = (p, re) => p.evaluate(async re => (await db.collection('notifications').get()).docs.map(d => d.id).filter(i => new RegExp(re).test(i)).sort(), re);
const toastHas = (p, re) => p.evaluate(re => window.__toastLog.filter(m => new RegExp(re).test(m)).length, re);
const mk = (id, msg, lv, secs, extra) => Object.assign({ id, message: msg, at: new Date(Date.now() - secs * 1000).toISOString(), readBy: [], fromId: null, toRole: 'managers', jobId: 'j2' }, lv ? { level: lv } : {}, extra || {});
// put a notice on the fake server AND on the page (as if loaded)
const seedN = (p, n) => p.evaluate(async n => { const d = Object.assign({}, n); delete d.id; await db.doc('notifications/' + n.id).set(d); const i = S.notifications.findIndex(x => x.id === n.id); if (i >= 0) S.notifications.splice(i, 1); S.notifications.unshift(Object.assign({}, n)); renderTop(); }, n);
const poll = p => p.evaluate(async () => { const m0 = mode; mode = 'live'; try{ await pollNotifications(); } finally{ mode = m0; } });
const banner = p => p.evaluate(() => { const b = document.getElementById('immBan'); return { hidden: b.hidden, aria: b.getAttribute('aria-label'), open: (b.querySelector('[data-open]') || {}).textContent || '', name: ((b.querySelector('[data-open]') || { getAttribute(){ return ''; } }).getAttribute('aria-label')) || '', sil: (b.querySelector('[data-silence]') || {}).textContent || '', bell: document.getElementById('bellBtn').className }; });
async function reloadKeep(page, user){
  const snap = await page.evaluate(() => JSON.stringify(db.cols));
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500);
  await hooks(page);
  await page.evaluate(async ([snap, user]) => { db.cols = JSON.parse(snap); await loadAll(); setUser(user, true); await draftsRefresh(); }, [snap, user]);
  await W(page, 300);
}
const DAY = 24 * 3600;
// WCAG contrast of two "rgb(r, g, b)" colours
const contrast = (a, b) => { const L = c => { const v = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const key = async p => { await p.keyboard.press('Shift'); await W(p, 120); };

const setNet = async (p, off) => { await p.context().setOffline(!!off); await W(p, 100); };
const reset2 = async p => { await reset(p); await p.evaluate(() => { [...Object.keys(localStorage)].filter(k => /^sr_(opened|pinned|d12od)_/.test(k)).forEach(k => localStorage.removeItem(k)); OPENED = new Set(); OPENED_FOR = ''; NOTE_PIN.clear(); NOTE_PIN_FOR = ''; NOTE_PIN_Q = 0; renderTop(); }); };

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const P = vn[0] + '2c';
    // ===================== iPhone audio unlock: touchend and click also unlock =====================
    for (const ev of ['touchend', 'click']){
      const { page } = await open(b, vp);
      const r = await page.evaluate(ev => { const before = !!audioCtx; document.dispatchEvent(new Event(ev, { bubbles: true })); return { before, after: !!audioCtx }; }, ev);
      check(vn + ' S7 audio is unlocked on "' + ev + '" too (iPhone)', !r.before && r.after, r);
      await page.context().close();
    }

    const { page, log } = await open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hooks(page);
    await asUser(page, 'u_super'); await W(page, 200);
    await key(page);
    await page.evaluate(() => lsSet('sr_safety_sound', 'on'));

    // ===================== W1: opening offline stops the alarm at once; reload offline does not ring; read sent later =====================
    await reset2(page);
    { await page.evaluate(() => { S.notifications = S.notifications.filter(n => !noticeLevel(n)); alertPrime(); ALERT_LAST_RING = 0; window.__snd = []; window.__vib = []; });
      await seedN(page, mk(P + 'off_imm', 'IMMEDIATE hazard report off on JOB-1002 is still OPEN — offline open test.', 'immediate', 0));
      const rang = await page.evaluate(() => window.__snd.length);
      await setNet(page, true);
      await page.evaluate(P => openNotice(S.notifications.find(n => n.id === P + 'off_imm')), P); await W(page, 400);
      await page.evaluate(() => { window.__snd = []; window.__vib = []; });
      for (const s of [31, 62, 93]){ await setOff(page, s); await page.evaluate(() => safetyAlertTick()); }
      const st = await page.evaluate(P => ({ off: isOffline(), read: isRead(S.notifications.find(n => n.id === P + 'off_imm')), srv: isReadSrv(S.notifications.find(n => n.id === P + 'off_imm')), ring: alertRinging().length, ban: document.getElementById('immBan').hidden, bell: document.getElementById('bellBtn').className, snd: window.__snd.length, vib: window.__vib.length, ls: JSON.parse(lsGet(OPENED_KEY()) || '[]') }), P);
      const srv0 = await nDoc(page, P + 'off_imm');
      check(vn + ' W1 opened with NO signal: alarm stops at once (no chime / vibration for 90 s), banner + IMMEDIATE bell gone', rang > 0 && st.off && st.read && st.ring === 0 && st.ban && !/bell-imm/.test(st.bell) && st.snd === 0 && st.vib === 0, st);
      check(vn + ' W1 ... the server read mark is NOT written yet; the id (only) is kept on the phone', !st.srv && !(srv0.readBy || []).includes('u_super') && JSON.stringify(st.ls) === JSON.stringify([P + 'off_imm']), { st, srv0 });
      const lsAll = await page.evaluate(() => Object.keys(localStorage).filter(k => /^sr_opened_/.test(k)).map(k => localStorage.getItem(k)).join(' '));
      check(vn + ' W1 the opened list holds ids only (no message text, no customer data)', !/JOB-|OPEN|Leila|Hyde/.test(lsAll), lsAll);
      // "reload" with no signal: page memory lost, server copy still unread
      await setOff(page, 0);
      await reloadKeep(page, 'u_super');
      await setNet(page, true);
      await page.evaluate(() => { ALERT_LAST_RING = 0; window.__snd = []; window.__vib = []; renderTop(); });
      await key(page); await W(page, 200);
      for (const s of [31, 62]){ await setOff(page, s); await page.evaluate(() => safetyAlertTick()); }
      const rl = await page.evaluate(P => ({ read: isRead(S.notifications.find(n => n.id === P + 'off_imm')), ring: alertRinging().length, ban: document.getElementById('immBan').hidden, snd: window.__snd.length, vib: window.__vib.length }), P);
      check(vn + ' W1 after a reload with no signal: the opened notice does NOT ring again (no banner, no sound, no vibration)', rl.read && rl.ring === 0 && rl.ban && rl.snd === 0 && rl.vib === 0, rl);
      // signal back -> the read mark is sent (retry), the id leaves the phone list
      await setNet(page, false); await setOff(page, 0);
      await page.evaluate(() => openedRetry());
      const srv1 = await nDoc(page, P + 'off_imm'), ls1 = await page.evaluate(() => lsGet(OPENED_KEY()));
      check(vn + ' W1 signal back: the read mark is sent (retried automatically) and the id is removed from the phone', (srv1.readBy || []).includes('u_super') && !ls1, { r: srv1.readBy, ls1 });
      // retry keeps going while the server write fails, and never toasts
      await seedN(page, mk(P + 'off_imm2', 'IMMEDIATE hazard report off2 on JOB-1002 — server write fails.', 'immediate', 0));
      await page.evaluate(id => { const od = MemDB.prototype.doc; window.__odF = od; MemDB.prototype.doc = function(path){ const d = od.call(this, path);
        if (path === 'notifications/' + id){ const bad = () => Promise.reject(Object.assign(new Error('unavailable (test)'), { code: 'unavailable' })); d.get = bad; d.set = bad; d.update = bad; } return d; }; }, P + 'off_imm2');
      await page.evaluate(P => openNotice(S.notifications.find(n => n.id === P + 'off_imm2')), P); await W(page, 400);
      await page.evaluate(() => openedRetry()); await W(page, 100);
      const f1 = await page.evaluate(P => ({ ring: alertRinging().length, ls: JSON.parse(lsGet(OPENED_KEY()) || '[]') }), P);
      await page.evaluate(() => { MemDB.prototype.doc = window.__odF; });
      const d1 = await nDoc(page, P + 'off_imm2');
      /* round 2d W1: failed read marks now wait (30 s, 2 min, 10 min) — the clock is moved past the wait before the retry */
      await setOff(page, 11 * 60); await page.evaluate(() => openedRetry()); await W(page, 100); await setOff(page, 0);
      const d2 = await nDoc(page, P + 'off_imm2'), ls2 = await page.evaluate(() => lsGet(OPENED_KEY()));
      check(vn + ' W1 the server refuses / fails: alarm still stopped, id kept, tried again until it works', f1.ring === 0 && f1.ls.includes(P + 'off_imm2') && !(d1.readBy || []).includes('u_super') && (d2.readBy || []).includes('u_super') && !ls2, { f1, d1: d1.readBy, d2: d2.readBy, ls2 });
      await page.evaluate(() => closeOverlay());
    }

    // ===================== W2: loading does not wait for the pinned read; by-id reads in parallel (cap) =====================
    await reset2(page);
    { await asUser(page, 'u_owner');
      const pend = { jid: 'j2', eid: 'immkept_' + P + 'w2x', note: 'w2 line', by: 'Jordan Cole', byId: 'u_tech1', type: 'hazard', firstFailAt: ago(8 * DAY) };
      const ids = await page.evaluate(async ([P, pend]) => { const ids = [];
        for (let i = 0; i < 6; i++){ const id = 'pendwarn_immkept_' + P + 'w2_' + i; ids.push(id); await db.doc('notifications/' + id).set({ message: 'SAFETY: missing line ' + i, at: new Date(Date.now() - 7200e3 - i * 1000).toISOString(), readBy: [], fromId: null, toRole: 'owner', jobId: 'j2', level: 'safety', kind: 'pendwarn', pend: Object.assign({}, pend, { eid: pend.eid + i }) }); }
        for (let i = 0; i < 105; i++) await db.doc('notifications/w2fill_' + i).set({ message: 'filler ' + i, at: new Date(Date.now() - i * 1000).toISOString(), readBy: [], fromId: null, toRole: 'dispatcher', level: 'none' });
        lsSet(NOTE_PIN_KEY(), JSON.stringify(ids)); NOTE_PIN_FOR = ''; return ids; }, [P, pend]);
      // slow server: every by-id read of these takes 600 ms; count how many run at the same time
      await page.evaluate(() => { window.__par = 0; window.__parMax = 0; const od = MemDB.prototype.doc;
        MemDB.prototype.doc = function(path){ const d = od.call(this, path); if (/notifications\/pendwarn_immkept_/.test(path)){ const g = d.get; d.get = async () => { window.__par++; window.__parMax = Math.max(window.__parMax, window.__par); await new Promise(r => setTimeout(r, 600)); window.__par--; return g(); }; } return d; };
        window.__odSlow = od; });
      const t = await page.evaluate(async () => { const t0 = performance.now(); await loadAll(); const tl = performance.now() - t0; const n0 = S.notifications.filter(n => n.kind === 'pendwarn').length; const t1 = performance.now(); await NOTE_PIN_LOAD; return { load: tl, pins: performance.now() - t1, n0, n1: S.notifications.filter(n => n.kind === 'pendwarn').length, parMax: window.__parMax }; });
      check(vn + ' W2 loadAll does not wait for the pinned notices (6 slow reads): it returns before them', t.load < 600 && t.n0 === 0 && t.n1 === 6, t);
      check(vn + ' W2 pinned by-id reads run in parallel with a cap (max 4 at once, not one after another)', t.parMax > 1 && t.parMax <= 4 && t.pins < 6 * 600, t);
      const drawn = await page.evaluate(() => unreadCount());
      check(vn + ' W2 ... then the screen is redrawn with them (bell count)', drawn >= 6, drawn);
      await page.evaluate(() => { MemDB.prototype.doc = window.__odSlow; });
      await page.evaluate(async ids => { ids.forEach(i => delete db.cols.notifications[i]); for (let i = 0; i < 105; i++) delete db.cols.notifications['w2fill_' + i]; await loadAll(); await NOTE_PIN_LOAD; }, ids);
      await asUser(page, 'u_super');
    }

    // ===================== W3 + W4: where() pass — no duplicate rows; a solved one is merged and unpinned =====================
    await reset2(page);
    { await asUser(page, 'u_owner');
      const pw = 'pendwarn_immkept_' + P + 'w3';
      const pend = { jid: 'j2', eid: 'immkept_' + P + 'w3', note: 'w3 line', by: 'Jordan Cole', byId: 'u_tech1', type: 'hazard', firstFailAt: ago(8 * DAY) };
      // the database can filter: a where() that returns the pendwarn notices (with a limit)
      await page.evaluate(() => { window.__lim = null; const oc = MemDB.prototype.collection; window.__oc = oc;
        MemDB.prototype.collection = function(path){ const q = oc.call(this, path); if (path === 'notifications') q.where = (f, op, v) => { let lim = null; const w = { limit(n){ lim = n; window.__lim = n; return w; }, async get(){ const all = await oc.call(this, path).get(); let docs = all.docs.filter(d => d._d[f] === v); if (lim) docs = docs.slice(0, lim); return { docs }; } }; w.get = w.get.bind(this); return w; }; return q; }; });
      await page.evaluate(async ([pw, pend]) => { await db.doc('notifications/' + pw).set({ message: 'SAFETY: missing line (w3).', at: new Date().toISOString(), readBy: [], fromId: null, toRole: 'owner', jobId: 'j2', level: 'safety', kind: 'pendwarn', pend }); NOTE_PIN_Q = 0; }, [pw, pend]);
      await poll(page);
      const d = await page.evaluate(pw => ({ n: S.notifications.filter(n => n.id === pw).length, ids: S.notifications.length, uniq: new Set(S.notifications.map(n => n.id)).size, lim: window.__lim }), pw);
      check(vn + ' W3 a new notice returned by BOTH the poll and the where() pass is listed once (no duplicate ids)', d.n === 1 && d.ids === d.uniq, d);
      check(vn + ' S4 the where() query has a limit', typeof d.lim === 'number' && d.lim > 0 && d.lim <= 500, d.lim);
      const pinned = await page.evaluate(pw => NOTE_PIN.has(pw), pw);
      // solved on another device; the where() pass (not the poll) sees it
      await page.evaluate(async pw => { const x = (await db.doc('notifications/' + pw).get()).data(); x.resolvedAt = new Date().toISOString(); x.resolvedBy = 'Marcus Ibe'; x.resolvedHow = 'byHand'; await db.doc('notifications/' + pw).set(x); NOTE_PIN_Q = 0; await noticePinRead([]); }, pw);
      const s = await page.evaluate(pw => { const n = S.notifications.find(x => x.id === pw); return { res: !!n.resolvedAt, by: n.resolvedBy, pin: NOTE_PIN.has(pw), ls: JSON.parse(lsGet(NOTE_PIN_KEY()) || '[]').includes(pw) }; }, pw);
      check(vn + ' W4 a pinned D9 notice solved on another device is solved here from the where() pass and unpinned', pinned && s.res && s.by === 'Marcus Ibe' && !s.pin && !s.ls, { pinned, s });
      await page.evaluate(() => { MemDB.prototype.collection = window.__oc; });
      await asUser(page, 'u_super');
    }

    // ===================== S4: only my notices are pinned; S5: unread IMMEDIATE pinned, kept past 100, unpinned once opened =====================
    await reset2(page);
    { const pw = 'pendwarn_immkept_' + P + 's4';
      await seedN(page, mk(pw, 'SAFETY: missing line (s4, to the owner).', 'safety', 60, { toRole: 'owner', kind: 'pendwarn', pend: { jid: 'j2', eid: 'immkept_' + P + 's4', note: 'x', by: 'J', byId: 'u_tech1', type: 'hazard' } }));
      await seedN(page, mk(P + 's5_imm', 'IMMEDIATE hazard report s5 on JOB-1002 is still OPEN — old.', 'immediate', 3600));
      await page.evaluate(() => noticePinNote());
      const p1 = await page.evaluate(([pw, id]) => ({ pw: NOTE_PIN.has(pw), imm: NOTE_PIN.has(id), ls: JSON.parse(lsGet(NOTE_PIN_KEY()) || '[]') }), [pw, P + 's5_imm']);
      check(vn + ' S4 a pendwarn notice NOT addressed to this person (supervisor; it is to the owner) is not pinned here', !p1.pw, p1);
      check(vn + ' S5 an unread IMMEDIATE notice addressed to me is pinned (ids only)', p1.imm && p1.ls.every(x => /^[\w-]+$/.test(x)), p1);
      await page.evaluate(async () => { for (let i = 0; i < 105; i++) await db.doc('notifications/s5fill_' + i).set({ message: 'filler ' + i, at: new Date(Date.now() - i * 1000).toISOString(), readBy: [], fromId: null, toRole: 'dispatcher', level: 'none' }); });
      /* reload: the test's reload first boots on the example db (where this notice does not exist), so the phone's pin list
         is put back as it was before the reload, then the saved server data is loaded */
      const pinLs = await page.evaluate(() => [NOTE_PIN_KEY(), lsGet(NOTE_PIN_KEY())]);
      const snap = await page.evaluate(() => JSON.stringify(db.cols));
      await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500); await hooks(page);
      await page.evaluate(async ([snap, pinLs]) => { db.cols = JSON.parse(snap); setUser('u_super', true); lsSet(pinLs[0], pinLs[1]); NOTE_PIN_FOR = ''; NOTE_PIN.clear(); await loadAll(); await NOTE_PIN_LOAD; renderTop(); }, [snap, pinLs]);
      await key(page); await page.evaluate(() => lsSet('sr_safety_sound', 'on'));
      const p2 = await page.evaluate(id => ({ held: S.notifications.some(n => n.id === id), ban: !document.getElementById('immBan').hidden }), P + 's5_imm');
      check(vn + ' S5 after a reload with 105 newer notices: the unread IMMEDIATE notice is still loaded (read by id) and its banner shows', p2.held && p2.ban, p2);
      await page.evaluate(id => { const n = S.notifications.find(n => n.id === id); if (n) openNotice(n); }, P + 's5_imm'); await W(page, 400);
      const p3 = await page.evaluate(id => ({ pin: NOTE_PIN.has(id), ls: JSON.parse(lsGet(NOTE_PIN_KEY()) || '[]').includes(id) }), P + 's5_imm');
      check(vn + ' S5 once opened it is unpinned', !p3.pin && !p3.ls, p3);
      await page.evaluate(async () => { for (let i = 0; i < 105; i++) delete db.cols.notifications['s5fill_' + i]; await loadAll(); await NOTE_PIN_LOAD; });
      await page.evaluate(() => closeOverlay());
    }

    // ===================== W5: overdue check only on office devices, once per red tag (kept on the phone), never offline =====================
    await reset2(page);
    { const hz = P + 'odhz', hz2 = P + 'odhz2', hz3 = P + 'odhz3';
      await page.evaluate(async ([hz, hz2, hz3]) => { const mkh = (jobId) => ({ jobId, equipmentId: 'e4', customerId: 'c4', hazardLevel: 'not_immediate', description: 'overdue r2c', status: 'open', by: 'Jordan Cole', byId: 'u_tech1', at: new Date(Date.now() - 20 * 864e5).toISOString(), writtenNoticeDueAt: new Date(Date.now() - 864e5).toISOString() });
        for (const [id, j] of [[hz, 'j2'], [hz2, 'zz_gone'], [hz3, null]]){ const r = mkh(j); await db.doc('hazards/' + id).set(r); S.hazards.push(Object.assign({ id }, r)); } }, [hz, hz2, hz3]);
      for (const u of ['u_tech1', 'u_appr']){ await asUser(page, u); await page.evaluate(() => { window.__cnt = {}; }); await page.evaluate(() => d12OverdueCheck());
        const reads = await page.evaluate(() => Object.entries(window.__cnt).filter(([k]) => /notifications\/overdue_/.test(k)).length);
        check(vn + ' W5 not an office device (' + u + '): no overdue check at all (no reads, no notice)', reads === 0 && (await nIds(page, '^overdue_' + P)).length === 0, reads); }
      await asUser(page, 'u_dispatch');
      await setNet(page, true);
      await page.evaluate(() => { window.__cnt = {}; }); await page.evaluate(() => d12OverdueCheck());
      check(vn + ' W5 office device but offline: skipped (no reads)', (await page.evaluate(() => Object.keys(window.__cnt).filter(k => /overdue_/.test(k)).length)) === 0);
      await setNet(page, false);
      await page.evaluate(() => d12OverdueCheck());
      const ids1 = await nIds(page, '^overdue_' + P);
      const ls = await page.evaluate(() => JSON.parse(lsGet(D12_OD_KEY()) || '[]'));
      check(vn + ' W5 office device (dispatcher): sent, and the confirmed ids (only) are kept on the phone', ids1.length >= 3 && ids1.every(i => ls.includes(i)) && ls.every(x => /^[\w-]+$/.test(x)), { ids1, ls });
      const msgs = await page.evaluate(async hzs => { const out = {}; for (const h of hzs){ const d = (await db.collection('notifications').get()).docs.find(x => x.id.startsWith('overdue_' + h + '__')); out[h] = d ? d.data().message : ''; } return out; }, [hz2, hz3]);
      check(vn + ' S8 overdue text: "(job not found)" when the job id is set but missing; "(no job linked)" when there is none', /\(job not found\)/.test(msgs[hz2]) && !/no job linked/.test(msgs[hz2]) && /\(no job linked\)/.test(msgs[hz3]), msgs);
      // "reload" (memory lost) on an office device: nothing read or written again for these tags
      await page.evaluate(() => { NOTE_OK.clear(); NOTE_RETRY.clear(); window.__cnt = {}; }); await page.evaluate(() => d12OverdueCheck());
      const again = await page.evaluate(() => Object.keys(window.__cnt).filter(k => /notifications\/overdue_/.test(k)).length);
      check(vn + ' W5 after a reload each red tag is not checked again (no transaction reads / writes)', again === 0 && (await nIds(page, '^overdue_' + P)).length === ids1.length, again);
      await page.evaluate(hzs => { S.hazards.filter(h => hzs.includes(h.id)).forEach(h => { h.writtenNoticeSentAt = new Date().toISOString(); }); }, [hz, hz2, hz3]);
      await asUser(page, 'u_super');
    }

    // ===================== W6: "Left unsafe" -> ONE safety notice per person; S2: supervisor gets one notice per event =====================
    await reset2(page);
    // PZ3: "Left unsafe" in the cancel form needs G2 or higher — the G3 (u_appr) who was j4's technician here can no longer
    // choose it, so a G2 (u_tech1) is the technician for this check (same supervisor, same team).
    { await page.evaluate(async () => { const j = jobById('j4'); j.status = 'working'; j.technicianId = 'u_tech1'; delete j.canceled; const d = Object.assign({}, j); delete d.id; await db.doc('jobs/j4').set(d); });
      const tech = await page.evaluate(() => jobById('j4').technicianId);
      await asUser(page, tech);
      await page.evaluate(() => cancelJobForm(jobById('j4'))); await W(page, 200);
      await page.evaluate(() => { const f = document.querySelector('#overlays form'); f.r.value = 'Customer canceled on site'; f.querySelector('input[name=ap][value=partial]').checked = true; f.dispatchEvent(new Event('change'));
        f.did.value = 'Opened the burner compartment (r2c)'; const st = f.querySelector('input[name=st][value=unsafe]'); st.checked = true; f.dispatchEvent(new Event('change')); f.d.value = 'Stop (r2c)'; f.requestSubmit(); });
      await W(page, 2000); await page.evaluate(() => d12Flush());
      const all = await page.evaluate(async () => (await db.collection('notifications').get()).docs.map(d => Object.assign({ id: d.id }, d.data())).filter(n => n.jobId === 'j4' && (/JOB-1004 was recorded "Left unsafe"/.test(n.message) || /marked JOB-1004 as canceled/.test(n.message))));
      const per = await page.evaluate(all => { const out = {}; for (const u of ['u_super', 'u_owner']){ setUser(u, true); const mine = myNotifs().map(n => n.id); out[u] = all.filter(n => mine.includes(n.id)).map(n => ({ id: n.id, lv: noticeLevel(n) })); } return out; }, all);
      const one = u => per[u].filter(x => x.lv === 'safety').length === 1 && per[u].filter(x => x.lv).length === 1;
      check(vn + ' W6 "Left unsafe": each manager gets exactly ONE safety notice (the D12 one); the cancel notice is an ordinary one', one('u_super') && one('u_owner') && all.filter(n => /as canceled/.test(n.message)).every(n => n.level === 'none'), { per, lv: all.map(n => n.id + ':' + n.level) });
      check(vn + ' S2 the supervisor (also one of the managers) gets ONE notice for the event, not two', per.u_super.filter(x => /leftunsafe_/.test(x.id)).length === 1, per.u_super);
      const tg = await page.evaluate(() => d12Targets(jobById('j4')));
      check(vn + ' S2 the role notice lists the people who got their own copy (notTo)', tg.some(x => x.target.toRole === 'managers' && (x.target.notTo || []).includes('u_super')), tg);
      await page.evaluate(() => closeOverlay());
      await asUser(page, 'u_super');
    }

    // ===================== W7: own level-2 SAFETY notice: listed, marked "Your action", no ring / vibration / pulse =====================
    await reset2(page);
    { await asUser(page, 'u_tech1');
      await page.evaluate(() => { S.notifications = S.notifications.filter(n => !noticeLevel(n)); alertPrime(); renderTop(); window.__snd = []; window.__vib = []; });
      await page.evaluate(() => d12Send('leakskip_j2_' + Date.now().toString(36), 'SAFETY: leak test SKIPPED on JOB-1002 by Jordan Cole. Open the job to see the reason.', jobById('j2')));
      await page.evaluate(() => d12Flush()); await page.evaluate(() => { renderTop(); safetyAlertTick(); });
      const o = await page.evaluate(() => { const n = myNotifs().find(x => x.kind === 'd12'); return { has: !!n, byId: n && n.byId, own: n && ownSafe(n), read: n && isRead(n), snd: window.__snd.length, vib: window.__vib.length, bell: document.getElementById('bellBtn').className, id: n && n.id }; });
      check(vn + ' W7 own level-2 notice (byId = me): listed and unread, but NO chime and NO vibration', o.has && o.byId === 'u_tech1' && o.own && !o.read && o.snd === 0 && o.vib === 0, o);
      check(vn + ' W7 ... the bell does not light / pulse for it', !/bell-safe|bell-imm/.test(o.bell), o.bell);
      await page.evaluate(() => openNotifications()); await W(page, 300);
      const row = await page.evaluate(id => { const r = document.querySelector(`.drawer .notif[data-nid="${id}"]`); return { tag: (r.querySelector('.owntag') || {}).textContent || '', cls: r.className, anim: getComputedStyle(r).animationName, role: r.getAttribute('role') }; }, o.id);
      check(vn + ' W7 drawer row marked "Your action", no pulse (SAFETY colour stays)', row.tag === 'Your action' && /lv-safe/.test(row.cls) && /own/.test(row.cls) && row.anim === 'none', row);
      const roles = await page.evaluate(() => [...document.querySelectorAll('.drawer .notif')].every(r => r.getAttribute('role') === 'button' && r.tabIndex === 0));
      check(vn + ' S6 every drawer row has role="button" (and tabindex 0)', roles);
      await page.evaluate(() => closeOverlay());
      // own IMMEDIATE still rings (D13)
      await page.evaluate(() => { window.__snd = []; window.__vib = []; ALERT_LAST_RING = 0; });
      await page.evaluate(() => notify('Red tag on JOB-1002: own immediate (r2c) · MAIN GAS OFF', { toUser: 'u_tech1', jobId: 'j2', level: 'immediate' }));
      await page.evaluate(() => renderTop());
      const oi = await page.evaluate(() => ({ snd: window.__snd.length, vib: window.__vib.length, ban: !document.getElementById('immBan').hidden }));
      check(vn + ' W7 own IMMEDIATE notice still rings + vibrates + banner (as decided)', oi.snd > 0 && oi.vib > 0 && oi.ban, oi);
      // another person's level-2 still rings once
      await page.evaluate(() => { window.__snd = []; window.__vib = []; });
      await seedN(page, Object.assign(mk(P + 'w7_other', 'Leak test FAILED on JOB-1002 (r2c other).', 'safety', 0), { toRole: undefined, toUser: 'u_tech1', fromId: 'u_super', byId: 'u_super' }));
      await page.evaluate(() => { ALERT_LAST_RING = Date.now(); safetyAlertTick(); });
      const ot = await page.evaluate(() => ({ snd: window.__snd.slice(), vib: window.__vib.length }));
      check(vn + ' W7 a level-2 notice caused by someone else still gives one soft chime + short vibration', ot.snd.length === 1 && ot.vib === 1, ot);
      // screenshots: drawer with IMMEDIATE + own SAFETY + other SAFETY, then banner (light + dark)
      for (const theme of ['light', 'dark']){
        await page.evaluate(t => { lsSet('sr_display', t); applyTheme(); document.querySelectorAll('#toasts .toast').forEach(x => x.remove()); }, theme);
        await page.evaluate(() => openNotifications()); await W(page, 450);
        await page.screenshot({ path: SHOT + 't20_drawer_' + theme + '_' + vn + '.png' });
        await page.evaluate(() => closeOverlay()); await W(page, 150);
        await page.screenshot({ path: SHOT + 't20_banner_' + theme + '_' + vn + '.png' });
      }
      await page.evaluate(() => { lsSet('sr_display', 'light'); applyTheme(); });
      await page.evaluate(() => markRead(myNotifs())); await W(page, 300);
      await asUser(page, 'u_super');
    }

    // ===================== W8: the banner (and the D9 warning) are not rebuilt when nothing changed =====================
    await reset2(page);
    { await seedN(page, mk(P + 'w8', 'IMMEDIATE hazard report w8 on JOB-1002 is still OPEN — focus test.', 'immediate', 0));
      await page.focus('#immBan [data-open]');
      const el0 = await page.evaluateHandle(() => document.querySelector('#immBan [data-open]'));
      await page.evaluate(() => { renderTop(); renderTop(); renderImmBanner(); });
      const same = await page.evaluate(e => e === document.querySelector('#immBan [data-open]') && document.activeElement === e && e.isConnected, el0);
      check(vn + ' W8 renderTop does not rebuild the banner (same button, keyboard focus kept)', same);
      const bn = await banner(page);
      check(vn + ' Extra banner: chip, message, "Open"; no leading dash; name "Open IMMEDIATE hazard: <message>"', /^IMMEDIATE HAZARD/.test(bn.open.trim()) && /Open$/.test(bn.open.trim()) && !/^\s*—/.test(bn.open.replace('IMMEDIATE HAZARD', '')) && bn.name.startsWith('Open IMMEDIATE hazard: IMMEDIATE hazard report w8'), bn);
      await page.evaluate(() => { HZ_IMMLOG.set('pw_r2c_test', Object.assign({ jid: 'j2', firstFailAt: new Date(Date.now() - 8 * 864e5).toISOString(), note: 'x' }, draftScope(), { gen: PEND_GEN })); pendWarnBanner(); });
      const pw0 = await page.evaluateHandle(() => document.querySelector('#pendWarn div'));
      await page.evaluate(() => { pendWarnBanner(); pendWarnBanner(); });
      const pwSame = await page.evaluate(e => e === document.querySelector('#pendWarn div') && e.isConnected && !document.getElementById('pendWarn').hidden, pw0);
      check(vn + ' W8 the D9 warning banner is not rebuilt when nothing changed', pwSame);
      await page.evaluate(() => { HZ_IMMLOG.delete('pw_r2c_test'); pendWarnBanner(); });
    }

    // ===================== W9: "Silence 15 min" stops sound AND vibration; colour/banner stay; button comes back (offline too) =====================
    { await page.evaluate(() => { window.__snd = []; window.__vib = []; ALERT_LAST_RING = 0; ALERT_SIL.clear(); });
      const bn = await banner(page);
      const title = await page.evaluate(() => document.querySelector('#immBan [data-silence]').title);
      check(vn + ' W9 button "Silence 15 min", hint "stops sound and vibration for 15 minutes"', bn.sil === 'Silence 15 min' && /sound and vibration for 15 minutes/i.test(title), { bn, title });
      await page.evaluate(() => document.querySelector('#immBan [data-silence]').click()); await W(page, 300);
      await setNet(page, true);
      await page.evaluate(() => { window.__snd = []; window.__vib = []; });
      for (const s of [40, 300, 600, 890]){ await setOff(page, s); await page.evaluate(() => safetyAlertTick()); }
      const q = await page.evaluate(() => ({ snd: window.__snd.length, vib: window.__vib.length, ban: !document.getElementById('immBan').hidden, sil: document.querySelector('#immBan [data-silence]').textContent, anim: getComputedStyle(document.getElementById('immBan')).animationName }));
      check(vn + ' W9 silenced: no sound AND no vibration for 15 min; banner, colour and moving border stay', q.snd === 0 && q.vib === 0 && q.ban && /immsheen/.test(q.anim) && q.sil === 'Silenced', q);
      check(vn + ' W9 the toast says sound and vibration', (await toastHas(page, 'no sound or vibration for 15 minutes')) === 1);
      await setOff(page, 15 * 60 + 30); await W(page, 5600); /* the 5 s check redraws the banner (no sync runs offline) */
      const back = await page.evaluate(() => ({ sil: document.querySelector('#immBan [data-silence]').textContent, dis: document.querySelector('#immBan [data-silence]').disabled }));
      await page.evaluate(() => { window.__snd = []; window.__vib = []; ALERT_LAST_RING = 0; safetyAlertTick(); });
      const rv = await page.evaluate(() => ({ snd: window.__snd.length, vib: window.__vib.length }));
      check(vn + ' S1 offline, after the silence ends: the banner button is "Silence 15 min" again; sound + vibration return', back.sil === 'Silence 15 min' && !back.dis && rv.snd > 0 && rv.vib > 0, { back, rv });
      await setNet(page, false); await setOff(page, 0);
      await page.evaluate(P => markRead(S.notifications.filter(n => n.id === P + 'w8')), P); await W(page, 300);
    }

    // ===================== S3: "Reset example data" clears the notice lists on the phone =====================
    { await page.evaluate(() => { lsSet('sr_d12q_preview', '[{"nid":"x__y","msg":"m","target":{}}]'); lsSet('sr_d12od_preview', '["overdue_x__y"]'); lsSet('sr_pinned_preview_u_super', '["a1"]'); lsSet('sr_opened_preview_u_super', '["a2"]'); lsSet('sr_opened_preview_u_owner', '["a3"]'); lsSet('sr_pinned_pendwarn_preview', '["a4"]'); NOTE_OK.add('zz_test'); NOTE_PIN.add('a1'); });
      await page.evaluate(() => { window.__rs = resetExampleData(); }); await page.waitForSelector('#overlays [data-yes]'); await page.click('#overlays [data-yes]');
      const ok = await page.evaluate(async () => { const r = await window.__rs; return { r, keys: Object.keys(localStorage).filter(k => /^sr_(d12q|d12od|pinned|opened)_preview/.test(k)).map(k => k + '=' + localStorage.getItem(k)), ok: NOTE_OK.has('zz_test'), pin: NOTE_PIN.has('a1') }; });
      check(vn + ' S3 "Reset example data" clears the D12 queue, overdue list, pinned + opened ids and NOTE_OK', ok.r === true && ok.keys.length === 0 && !ok.ok && !ok.pin, ok);
    }

    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
