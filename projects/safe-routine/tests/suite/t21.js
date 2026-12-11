// Round 2d tests: bell = home tile (poll, pinned read, markRead; in place, focus kept), W1 read-mark backoff + refused,
// W2 pinned read started when the person is set (cold boot order) + gen guard, W3 ordered where() + fallback + full-page warning,
// W4 D12 role notice shown when the own copy is missing / refused, S2 no silence-end timer. Harness from t20.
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
const tileBell = p => p.evaluate(() => { const t = document.querySelector('#main .hometiles .tile[data-go="notifications"]'); const d = document.querySelector('#bellBtn .dot');
  return { tile: t ? Number((t.querySelector('.count') || { textContent: '0' }).textContent) : null, bell: d ? Number(d.textContent) : 0, count: unreadCount(), hasTile: !!t }; });
const fill = (p, tag, n) => p.evaluate(async ([tag, n]) => { for (let i = 0; i < n; i++) await db.doc('notifications/' + tag + i).set({ message: 'filler ' + i, at: new Date(Date.now() - i * 1000).toISOString(), readBy: [], fromId: null, toRole: 'dispatcher', level: 'none' }); }, [tag, n]);
const unfill = (p, tag) => p.evaluate(tag => { Object.keys(db.cols.notifications || {}).filter(k => k.startsWith(tag)).forEach(k => delete db.cols.notifications[k]); S.notifications = S.notifications.filter(n => !String(n.id).startsWith(tag)); }, tag);

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const P = vn[0] + '2d';
    const { page, log } = await open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hooks(page);
    await asUser(page, 'u_tech1'); await W(page, 300);
    await key(page);

    // ===================== Bell / tile: the home tile count = the bell count =====================
    await reset2(page);
    { await page.evaluate(() => { go('dashboard'); }); await W(page, 200);
      const t0 = await tileBell(page);
      check(vn + ' TILE the technician home has the Notifications tile; tile = bell at the start', t0.hasTile && t0.tile === t0.bell && t0.bell === t0.count, t0);
      // focus the tile (and remember the main element) — the update must not redraw the main view
      await page.evaluate(() => { window.__mainEl = document.querySelector('#main .hometiles'); document.querySelector('#main .tile[data-go="notifications"]').focus(); });
      // (1) poll: a new notice for the technician on the server only
      await page.evaluate(async P => { await db.doc('notifications/' + P + 'tile1').set({ message: 'Note for tile test 1', at: new Date().toISOString(), readBy: [], fromId: null, toUser: 'u_tech1', level: 'none' }); }, P);
      await poll(page); await W(page, 100);
      const t1 = await tileBell(page);
      const kept = await page.evaluate(() => ({ same: document.querySelector('#main .hometiles') === window.__mainEl, focus: document.activeElement && document.activeElement.dataset && document.activeElement.dataset.go }));
      check(vn + ' TILE after a poll: tile count = bell count (one more than before)', t1.tile === t1.bell && t1.bell === t0.bell + 1, { t0, t1 });
      check(vn + ' TILE ... updated in place: the home view is not redrawn and focus stays on the tile', kept.same && kept.focus === 'notifications', kept);
      // (2) deferred pinned read: an unread IMMEDIATE notice for the technician outside the newest 100 (pinned on this phone)
      const pid = P + 'tilepin';
      await page.evaluate(async pid => { await db.doc('notifications/' + pid).set({ message: 'IMMEDIATE hazard (tile pinned test) on JOB-1002', at: new Date(Date.now() - 3 * 3600e3).toISOString(), readBy: [], fromId: null, toUser: 'u_tech1', jobId: 'j2', level: 'immediate' });
        lsSet(NOTE_PIN_KEY(), JSON.stringify([pid])); NOTE_PIN_FOR = ''; }, pid);
      /* 105 fillers (1 h old, for the dispatcher): the pinned one (3 h old) is outside the newest 100; tile1 (now) is inside */
      await page.evaluate(async P => { for (let i = 0; i < 105; i++) await db.doc('notifications/' + P + 'tf' + i).set({ message: 'filler ' + i, at: new Date(Date.now() - 3600e3 - i * 1000).toISOString(), readBy: [], fromId: null, toRole: 'dispatcher', level: 'none' }); }, P);
      /* its by-id read is slow (300 ms), so the count before it arrives can be seen */
      await page.evaluate(pid => { const od = MemDB.prototype.doc; window.__odT = od; MemDB.prototype.doc = function(path){ const d = od.call(this, path); if (path === 'notifications/' + pid){ const g = d.get; d.get = async () => { await new Promise(r => setTimeout(r, 300)); return g(); }; } return d; }; }, pid);
      const t2 = await page.evaluate(async pid => { await loadAll(); renderTop(); const mid = { has: S.notifications.some(n => n.id === pid), count: unreadCount() }; await NOTE_PIN_LOAD; return Object.assign(mid, { after: S.notifications.some(n => n.id === pid) }); }, pid);
      await page.evaluate(() => { MemDB.prototype.doc = window.__odT; }); await W(page, 100);
      const t2b = await tileBell(page);
      check(vn + ' TILE after the deferred pinned read: the pinned notice was added; tile = bell = count (one more than before it came)', !t2.has && t2.after && t2b.tile === t2b.bell && t2b.bell === t2b.count && t2b.count === t2.count + 1, { t2, t2b });
      await page.screenshot({ path: SHOT + 't21_tile_bell_' + vn + '.png' });
      // (3) markRead: open one (as the drawer would) — tile and bell go down together
      await page.evaluate(P => markRead(S.notifications.filter(n => n.id === P + 'tile1')), P); await W(page, 300);
      const t3 = await tileBell(page);
      check(vn + ' TILE after markRead: tile = bell (one less)', t3.tile === t3.bell && t3.bell === t2b.bell - 1, { t2b, t3 });
      await page.evaluate(pid => markRead(S.notifications.filter(n => n.id === pid)), pid); await W(page, 300);
      const t4 = await tileBell(page);
      check(vn + ' TILE all read: no count on the tile and none on the bell', t4.tile === t4.bell && t4.bell === t3.bell - 1, t4);
      await unfill(page, P + 'tf');
    }

    // ===================== W2: cold boot order — loadAll BEFORE the person is set (restoreUser) =====================
    await reset2(page);
    { const pid = P + 'bootpin';
      await page.evaluate(async pid => { await db.doc('notifications/' + pid).set({ message: 'IMMEDIATE hazard (boot pinned test) on JOB-1002', at: new Date(Date.now() - 3 * 3600e3).toISOString(), readBy: [], fromId: null, toUser: 'u_tech1', jobId: 'j2', level: 'immediate' });
        lsSet('sr_pinned_' + mode + '_u_tech1', JSON.stringify([pid])); lsSet('sr_user', 'u_tech1'); }, pid);
      await fill(page, P + 'bf', 105);
      const r = await page.evaluate(async pid => {
        S.notifications = S.notifications.filter(n => n.id !== pid); NOTE_PIN.clear(); NOTE_PIN_FOR = '';
        draftFlushAll(); S.userId = null; S.role = 'technician'; /* as at boot: nobody set yet */
        await loadAll(); const first = await NOTE_PIN_LOAD; /* returns at once: no person yet */
        const before = S.notifications.some(n => n.id === pid);
        restoreUser(); /* boot: the person is set after loadAll */
        await NOTE_PIN_LOAD; await new Promise(r => setTimeout(r, 50));
        const n = S.notifications.find(x => x.id === pid);
        return { first, before, user: S.userId, has: !!n, unread: n && !isRead(n), ring: alertRinging().some(x => x.id === pid), ban: !document.getElementById('immBan').hidden };
      }, pid);
      check(vn + ' W2 cold boot (loadAll, then restoreUser): the pinned unread IMMEDIATE notice outside the newest 100 shows and rings without waiting for a poll', r.first === false && !r.before && r.user === 'u_tech1' && r.has && r.unread && r.ring && r.ban, r);
      // gen guard: a run overtaken by a newer start adds nothing (checked just before adding)
      const g = await page.evaluate(async pid => {
        S.notifications = S.notifications.filter(n => n.id !== pid);
        const od = MemDB.prototype.doc; window.__odG = od;
        MemDB.prototype.doc = function(path){ const d = od.call(this, path); if (path === 'notifications/' + pid){ const gg = d.get; d.get = async () => { await new Promise(r => setTimeout(r, 400)); return gg(); }; } return d; };
        const a = noticePinStart(); await new Promise(r => setTimeout(r, 100));
        NOTE_LOAD_GEN++; /* a newer load started meanwhile (e.g. Reset example data) */
        const ra = await a; const has = S.notifications.some(n => n.id === pid);
        MemDB.prototype.doc = od; return { ra, has };
      }, pid);
      check(vn + ' S1 gen guard: an older pinned read overtaken by a newer start adds nothing', g.ra === false && !g.has, g);
      await page.evaluate(pid => { delete db.cols.notifications[pid]; S.notifications = S.notifications.filter(n => n.id !== pid); }, pid);
      await unfill(page, P + 'bf');
      await asUser(page, 'u_tech1');
    }

    // ===================== W1: read-mark retries wait (30 s / 2 min / 10 min), stop after "refused", no freshMe when none due =====================
    await reset2(page);
    { const id = P + 'bo';
      await seedN(page, mk(id, 'IMMEDIATE hazard (backoff test) on JOB-1002', 'immediate', 0, { toRole: undefined, toUser: 'u_tech1' }));
      await page.evaluate(id => { window.__rErr = { code: 'unavailable', message: 'unavailable (test)' }; const od = MemDB.prototype.doc; window.__odB = od; window.__bTries = 0;
        MemDB.prototype.doc = function(path){ const d = od.call(this, path);
          if (path === 'notifications/' + id){ const bad = () => { window.__bTries++; return Promise.reject(Object.assign(new Error(window.__rErr.message), { code: window.__rErr.code })); }; d.get = bad; d.update = bad; d.set = bad; } return d; }; }, id);
      await page.evaluate(id => markRead(S.notifications.filter(n => n.id === id)), id); await W(page, 300);
      const t0 = await page.evaluate(() => window.__bTries);
      const fm0 = await cnt(page, 'users/u_tech1:get');
      for (let i = 0; i < 5; i++){ await page.evaluate(() => openedRetry()); }
      const a = await page.evaluate(() => window.__bTries), fm1 = await cnt(page, 'users/u_tech1:get');
      check(vn + ' W1 a failed read mark is NOT tried again right away (5 polls / syncs in a row: no tries, no freshMe read)', t0 === 1 && a === 1 && fm1 === fm0, { t0, a, fm0, fm1 });
      await setOff(page, 31); await page.evaluate(() => openedRetry()); await W(page, 50);
      const b1 = await page.evaluate(() => window.__bTries);
      await page.evaluate(() => openedRetry()); const b2 = await page.evaluate(() => window.__bTries);
      await setOff(page, 31 + 60); await page.evaluate(() => openedRetry()); const b3 = await page.evaluate(() => window.__bTries);
      await setOff(page, 31 + 125); await page.evaluate(() => openedRetry()); await W(page, 50); const b4 = await page.evaluate(() => window.__bTries);
      check(vn + ' W1 backoff: tried again after 30 s, then not before 2 min more', b1 === 2 && b2 === 2 && b3 === 2 && b4 === 3, { b1, b2, b3, b4 });
      await setOff(page, 31 + 125 + 9 * 60); await page.evaluate(() => openedRetry()); const b5 = await page.evaluate(() => window.__bTries);
      await setOff(page, 31 + 125 + 10 * 60 + 5); await page.evaluate(() => openedRetry()); await W(page, 50); const b6 = await page.evaluate(() => window.__bTries);
      check(vn + ' W1 ... then every 10 minutes', b5 === 3 && b6 === 4, { b5, b6 });
      // refused (permission): no more tries; the id stays opened on the phone; the alarm stays stopped
      await page.evaluate(() => { window.__rErr = { code: 'permission-denied', message: 'permission denied (test)' }; });
      await setOff(page, 31 + 125 + 21 * 60); await page.evaluate(() => openedRetry()); await W(page, 50); const c1 = await page.evaluate(() => window.__bTries);
      const fmA = await cnt(page, 'users/u_tech1:get');
      for (const s of [2 * 3600, 5 * 3600]){ await setOff(page, s); await page.evaluate(() => openedRetry()); await W(page, 50); }
      const c2 = await page.evaluate(() => window.__bTries), fmB = await cnt(page, 'users/u_tech1:get');
      const st = await page.evaluate(id => ({ opened: openedSet().has(id), ls: JSON.parse(lsGet(OPENED_KEY()) || '[]').includes(id), ring: alertRinging().length, read: isRead(S.notifications.find(n => n.id === id)), toasts: window.__toastLog.filter(m => /read mark/i.test(m)).length }), id);
      check(vn + ' W1 "refused" (permission): tried once, then never again on this page (and no freshMe read for it)', c1 === 5 && c2 === 5 && fmB === fmA, { c1, c2, fmA, fmB });
      check(vn + ' W1 ... the id stays in the opened list on the phone, so its alarm stays stopped', st.opened && st.ls && st.read && st.ring === 0, st);
      await page.evaluate(() => { MemDB.prototype.doc = window.__odB; }); await setOff(page, 0);
      await page.evaluate(id => { delete db.cols.notifications[id]; S.notifications = S.notifications.filter(n => n.id !== id); const s = openedSet(); s.delete(id); openedSave(); OPENED_RETRY.clear(); }, id);
    }

    // ===================== W3: pendwarn where() query: ordered newest first, fallback, full-page warning =====================
    await reset2(page);
    { await asUser(page, 'u_owner');
      const res = {};
      for (const kind of ['order', 'throws', 'none']){
        const r = await page.evaluate(async kind => {
          const oc = MemDB.prototype.collection; window.__ocW = oc; window.__q = [];
          for (let i = 0; i < 205; i++) await db.doc('notifications/pendwarn_immkept_w3q' + i).set({ message: 'SAFETY: missing line ' + i, at: new Date(Date.now() - 86400e3 - i * 60e3).toISOString(), readBy: [], fromId: null, toRole: 'owner', jobId: 'j2', level: 'safety', kind: 'pendwarn', pend: { jid: 'j2', eid: 'immkept_w3q' + i, note: 'l', by: 'Jordan Cole', byId: 'u_tech1', type: 'hazard' } });
          MemDB.prototype.collection = function(path){ const q = oc.call(this, path); const self = this;
            if (path === 'notifications') q.where = (f, op, v) => { let lim = null, ord = null; window.__q.push('where');
              const w = { limit(n){ lim = n; window.__q.push('limit:' + n); return w; },
                async get(){ const all = await oc.call(self, path).get(); let docs = all.docs.filter(d => d._d[f] === v);
                  if (ord) docs.sort((a, c) => (a._d[ord[0]] > c._d[ord[0]] ? 1 : -1) * (ord[1] === 'desc' ? -1 : 1));
                  if (lim) docs = docs.slice(0, lim); return { docs }; } };
              if (kind === 'order') w.orderBy = (fo, dir) => { ord = [fo, dir]; window.__q.push('orderBy:' + fo + ':' + dir); return w; };
              if (kind === 'throws') w.orderBy = () => { window.__q.push('orderBy-throws'); throw Object.assign(new Error('index needed (test)'), { code: 'failed-precondition' }); };
              return w; };
            return q; };
          const ch = await noticePinRead([], true);
          const got = S.notifications.filter(n => /^pendwarn_immkept_w3q/.test(n.id)).map(n => Number(n.id.replace('pendwarn_immkept_w3q', '')));
          MemDB.prototype.collection = oc;
          Object.keys(db.cols.notifications).filter(k => /w3q/.test(k)).forEach(k => delete db.cols.notifications[k]);
          S.notifications = S.notifications.filter(n => !/w3q/.test(n.id)); NOTE_PIN.clear(); notePinSave();
          return { q: window.__q, n: got.length, newest: got.includes(0), oldest: got.includes(204) };
        }, kind);
        res[kind] = r;
      }
      const warns = log.filter(l => /pinned notices query/.test(l));
      check(vn + ' W3 the pendwarn query is ordered newest first (orderBy at desc) with the limit; over the limit the NEWEST are kept', res.order.q.includes('orderBy:at:desc') && res.order.q.includes('limit:200') && res.order.n === 200 && res.order.newest && !res.order.oldest, res.order);
      check(vn + ' W3 orderBy not possible (error): the plain query is used (as before) and the notices still come', res.throws.q.includes('orderBy-throws') && res.throws.n === 200, res.throws);
      check(vn + ' W3 no orderBy at all: the plain query is used', !res.none.q.some(x => /orderBy/.test(x)) && res.none.n === 200, res.none);
      check(vn + ' W3 a full page (200) gives a quiet console warning only (no toast)', warns.some(l => /200 came back/.test(l)) && warns.some(l => /ordered query not possible/.test(l)) && (await toastHas(page, 'pinned|came back')) === 0, warns.slice(0, 3));
    }

    // ===================== W4: D12 role notice and notTo =====================
    await reset2(page);
    { await asUser(page, 'u_super');
      const base = 'cohigh_j2_' + P + 'w4';
      const r0 = await page.evaluate(base => { const role = { id: base + '__r-managers', message: 'SAFETY: high CO (W4 test)', at: new Date().toISOString(), readBy: [], fromId: null, toRole: 'managers', notTo: ['u_super'], jobId: 'j2', level: 'safety', kind: 'd12' };
        S.notifications.unshift(role); const a = myNotifs().some(n => n.id === role.id);
        S.notifications.unshift({ id: base + '__u_super', message: role.message, at: role.at, readBy: [], fromId: null, toUser: 'u_super', jobId: 'j2', level: 'safety', kind: 'd12' });
        const mine = myNotifs().filter(n => n.id.startsWith(base)).map(n => n.id);
        S.notifications = S.notifications.filter(n => !n.id.startsWith(base)); return { a, mine }; }, base);
      check(vn + ' W4 the role notice is shown to a person in notTo when their own copy is NOT there (never nothing)', r0.a, r0);
      check(vn + ' W4 ... and hidden when their own copy is there (one notice per event)', r0.mine.length === 1 && r0.mine[0] === base + '__u_super', r0.mine);
      // real flow: the supervisor's own copy is REFUSED by the server, the role copy is accepted
      const base2 = 'cohigh_j4_' + P + 'w4b'; /* JOB-1004: the supervisor's own copy + the managers' role copy */
      await beh(page, { ['notifications/' + base2 + '__u_super$']: { setErr: { code: 'permission-denied', message: 'permission denied (test)' } } });
      await asUser(page, 'u_tech1');
      await page.evaluate(base2 => d12Send(base2, 'SAFETY: high flue CO on JOB-1004 (W4 refused test).', jobById('j4')), base2); await W(page, 300);
      await page.evaluate(() => d12Flush()); await beh(page, {});
      const ids = await nIds(page, base2);
      const per = await page.evaluate(async base2 => { await loadAll(); setUser('u_super', true); return myNotifs().filter(n => n.id.startsWith(base2)).map(n => n.id); }, base2);
      check(vn + ' W4 own copy refused, role copy saved: the supervisor still gets the role notice', !ids.includes(base2 + '__u_super') && ids.includes(base2 + '__r-managers') && per.length === 1 && per[0] === base2 + '__r-managers', { ids, per });
      await page.evaluate(base2 => { Object.keys(db.cols.notifications).filter(k => k.startsWith(base2)).forEach(k => delete db.cols.notifications[k]); S.notifications = S.notifications.filter(n => !n.id.startsWith(base2)); lsSet(D12_KEY(), '[]'); }, base2);
      await page.evaluate(() => closeOverlay());
    }

    // ===================== S2: no 15-minute silence-end timer (the 5 s check does it) =====================
    await reset2(page);
    { await asUser(page, 'u_tech1');
      const id = P + 'sil';
      await seedN(page, mk(id, 'IMMEDIATE hazard (silence timer test) on JOB-1002', 'immediate', 0, { toRole: undefined, toUser: 'u_tech1' }));
      const r = await page.evaluate(async id => { const st = window.setTimeout, long = []; window.setTimeout = (f, ms, ...a) => { if (ms >= 60000) long.push(ms); return st(f, ms, ...a); };
        try{ await alertSilence(S.notifications.find(n => n.id === id)); } finally{ window.setTimeout = st; } return long; }, id);
      check(vn + ' S2 "Silence 15 min" starts no long timer (the 5 s check redraws when the silence ends)', r.length === 0, r);
      await page.evaluate(id => markRead(S.notifications.filter(n => n.id === id)), id); await W(page, 300);
    }

    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
