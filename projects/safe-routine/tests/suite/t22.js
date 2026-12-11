// Round 2e tests: W1 only a real database code stops retries for good (read marks, managers' / D12 notices, kept timeline lines,
// timeline entries) + markRead toast; W2 setUser keeps the 5-minute query limit, stale run gives the query time back; suggestions:
// D12 role suffix cut exactly, W3 no plain fallback on network/timeout, OPENED_RETRY cleanup, gen check before pin changes. Harness from t21.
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
// a where() stub on the notifications collection: counts calls; opt.slow (ms) delays get; opt.ordErr makes the ordered get reject
const whereStub = (p, opt) => p.evaluate(opt => {
  const oc = window.__ocW || MemDB.prototype.collection; window.__ocW = oc; window.__wq = [];
  MemDB.prototype.collection = function(path){ const q = oc.call(this, path); const self = this;
    if (path === 'notifications') q.where = (f, op, v) => { let ord = null, lim = null; window.__wq.push('where');
      const w = { limit(n){ lim = n; return w; }, orderBy(fo, dir){ ord = [fo, dir]; window.__wq.push('orderBy'); return w; },
        async get(){ window.__wq.push(ord ? 'get:ordered' : 'get:plain');
          if (opt && opt.slow) await new Promise(r => setTimeout(r, opt.slow));
          if (ord && opt && opt.ordErr) throw Object.assign(new Error(opt.ordErr.message), opt.ordErr.code ? { code: opt.ordErr.code } : {});
          const all = await oc.call(self, path).get(); let docs = all.docs.filter(d => d._d[f] === v); if (lim) docs = docs.slice(0, lim); return { docs }; } };
      return w; };
    return q; };
}, opt || null);
const unStub = p => p.evaluate(() => { if (window.__ocW) MemDB.prototype.collection = window.__ocW; });
const wq = p => p.evaluate(() => window.__wq.slice());
// make every read / write of one notice fail with err (by reference to window.__rErr so it can change)
const failNotice = (p, id, err) => p.evaluate(([id, err]) => { window.__rErr = err; const od = window.__odF || MemDB.prototype.doc; window.__odF = od; window.__fTries = 0;
  MemDB.prototype.doc = function(path){ const d = od.call(this, path);
    if (path === 'notifications/' + id){ const bad = () => { window.__fTries++; return Promise.reject(Object.assign(new Error(window.__rErr.message), window.__rErr.code ? { code: window.__rErr.code } : {})); }; d.get = bad; d.update = bad; d.set = bad; } return d; }; }, [id, err]);
const unFail = p => p.evaluate(() => { if (window.__odF) MemDB.prototype.doc = window.__odF; });
const tries = p => p.evaluate(() => window.__fTries);

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const P = vn[0] + '2e';
    const { page, log } = await open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hooks(page);
    await asUser(page, 'u_tech1'); await W(page, 300);
    await key(page);

    // ===================== W1 unit: hardRefused =====================
    { const r = await page.evaluate(() => { const E = (c, m) => Object.assign(new Error(m), c ? { code: c } : {});
        const hk = e => { const k = writeFailKind(e); return [k, typeof hardRefused === 'function' ? hardRefused(k, e) : 'missing']; };
        return { perm: hk(E('permission-denied', 'x')), nf: hk(E('firestore/not-found', 'x')), s503: hk(E(null, 'HTTP 503 Service Unavailable')), tmr: hk(E(null, 'Too Many Requests')),
          oddCode: hk(E('weird-code', 'blocked')), unav: hk(E('unavailable', 'x')), net: hk(E(null, 'Failed to fetch')) }; });
      check(vn + ' W1 hardRefused: only a real FS_REFUSED code is a hard refusal; text-only "refused" (503, Too Many Requests, unknown code) is not',
        r.perm[0] === 'refused' && r.perm[1] && r.nf[1] && r.s503[0] === 'refused' && !r.s503[1] && r.tmr[0] === 'refused' && !r.tmr[1] && !r.oddCode[1] && !r.unav[1] && !r.net[1], r); }

    // ===================== W1: read marks — text-only "refused" keeps the backoff; a real code stops =====================
    await reset2(page);
    { const id = P + 'rm503';
      await seedN(page, mk(id, 'IMMEDIATE hazard (503 test) on JOB-1002', 'immediate', 0, { toRole: undefined, toUser: 'u_tech1' }));
      await failNotice(page, id, { message: 'HTTP 503 Service Unavailable' });
      await page.evaluate(id => markRead(S.notifications.filter(n => n.id === id)), id); await W(page, 300);
      const t0 = await tries(page);
      const st0 = await page.evaluate(id => OPENED_RETRY.get(S.userId + '|' + id), id);
      const tst = await page.evaluate(() => window.__toastLog.slice());
      check(vn + ' W1 read mark "HTTP 503" (no code): not marked refused; toast says it is sent again automatically (no "refused" toast)',
        t0 === 1 && st0 && !st0.refused && tst.some(m => /sent again automatically/.test(m)) && !tst.some(m => /refused to save the read mark/.test(m)), { t0, st0, tst });
      await setOff(page, 31); await page.evaluate(() => openedRetry()); await W(page, 50); const a1 = await tries(page);
      await setOff(page, 31 + 125); await page.evaluate(() => openedRetry()); await W(page, 50); const a2 = await tries(page);
      await setOff(page, 31 + 125 + 605); await page.evaluate(() => openedRetry()); await W(page, 50); const a3 = await tries(page);
      await page.evaluate(() => { window.__rErr = { message: 'Too Many Requests' }; });
      await setOff(page, 31 + 125 + 1210); await page.evaluate(() => openedRetry()); await W(page, 50);
      await setOff(page, 31 + 125 + 1815); await page.evaluate(() => openedRetry()); await W(page, 50); const a4 = await tries(page);
      check(vn + ' W1 ... retried with the normal backoff (30 s, 2 min, 10 min, 10 min …) — never stopped for good by message text', a1 === 2 && a2 === 3 && a3 === 4 && a4 === 6, { a1, a2, a3, a4 });
      // the server comes back: the read mark arrives
      await unFail(page); await setOff(page, 31 + 125 + 2420); await page.evaluate(() => openedRetry()); await W(page, 100);
      const fin = await page.evaluate(async id => { const d = await db.doc('notifications/' + id).get(); return { readBy: d.data().readBy, opened: openedSet().has(id), st: OPENED_RETRY.has(S.userId + '|' + id) }; }, id);
      check(vn + ' W1 ... and once the server works the read mark reaches it (readBy), the opened id and its backoff entry go', fin.readBy.includes('u_tech1') && !fin.opened && !fin.st, fin);
      await setOff(page, 0);
    }
    await reset2(page);
    { const id = P + 'rmperm';
      await seedN(page, mk(id, 'IMMEDIATE hazard (permission test) on JOB-1002', 'immediate', 0, { toRole: undefined, toUser: 'u_tech1' }));
      await failNotice(page, id, { code: 'permission-denied', message: 'Missing or insufficient permissions' });
      await page.evaluate(id => markRead(S.notifications.filter(n => n.id === id)), id); await W(page, 300);
      const tst = await page.evaluate(() => window.__toastLog.slice());
      const st = await page.evaluate(id => ({ r: OPENED_RETRY.get(S.userId + '|' + id), ring: alertRinging().length, opened: openedSet().has(id) }), id);
      for (const s of [3600, 7200]){ await setOff(page, s); await page.evaluate(() => openedRetry()); await W(page, 50); }
      const t1 = await tries(page);
      check(vn + ' W1 read mark permission-denied (real code): stopped for good (1 try), alarm stays stopped, id stays opened', st.r && st.r.refused && t1 === 1 && st.ring === 0 && st.opened, { st, t1 });
      check(vn + ' W1 ... the toast says the server refused to save the read mark, the alarm is stopped on this phone, tell the office — NOT "sent again automatically"',
        tst.some(m => /server refused to save the read mark/.test(m) && /alarm is stopped on this phone/.test(m) && /tell the office/i.test(m)) && !tst.some(m => /sent again automatically/.test(m)), tst);
      await unFail(page); await setOff(page, 0);
      await page.evaluate(id => { delete db.cols.notifications[id]; S.notifications = S.notifications.filter(n => n.id !== id); const s = openedSet(); s.delete(id); openedSave(); OPENED_RETRY.clear(); }, id);
    }

    // ===================== W1: managers' notices (NOTE_RETRY) and kept timeline lines =====================
    await reset2(page);
    { const nid = 'immkept_' + P + 'k1';
      await beh(page, { ['^notifications/' + nid + '$']: { setErr: { message: 'HTTP 503 Service Unavailable' } } });
      const r1 = await page.evaluate(async nid => { const r = await notifyOnce(nid, 'IMMEDIATE hazard report X is still OPEN (r2e test)', { toRole: 'managers', level: 'immediate' }, { noToast: true }); const st = NOTE_RETRY.get(nid); return { ok: r.ok, refused: !!st?.refused, due: noteDue(nid), next: st && st.next - Date.now() }; }, nid);
      check(vn + ' W1 managers\' notice "HTTP 503" (no code): NOT refused — retried with the normal backoff (30 s)', !r1.ok && !r1.refused && !r1.due && r1.next > 25000 && r1.next <= 30500, r1);
      await setOff(page, 31);
      const r2 = await page.evaluate(nid => noteDue(nid), nid);
      await beh(page, {});
      const r3 = await page.evaluate(async nid => { const r = await notifyOnce(nid, 'IMMEDIATE hazard report X is still OPEN (r2e test)', { toRole: 'managers', level: 'immediate' }, { bg: true, noToast: true }); return { ok: r.ok, st: NOTE_RETRY.has(nid) }; }, nid);
      check(vn + ' W1 ... due again after 30 s and sent once the server works', r2 && r3.ok && !r3.st, { r2, r3 });
      await setOff(page, 0);
      // a kept timeline line: text-only refusal keeps it; a real code removes it (as before)
      const k = await page.evaluate(async P => {
        const a = 'immkept_' + P + 'kl1', c = 'immkept_' + P + 'kl2';
        await pendLogPut(a, Object.assign({ jid: 'j2', note: 'kept line a', keptId: 'hzA', causeId: 'hzB' }, pendCtx()));
        await pendLogPut(c, Object.assign({ jid: 'j2', note: 'kept line c', keptId: 'hzC', causeId: 'hzD' }, pendCtx()));
        const before = [HZ_IMMLOG.has(a), HZ_IMMLOG.has(c)];
        noteFail(a, 'refused', 'hzA', true); /* text only (no hard) */
        noteFail(c, 'refused', 'hzC', true, true); /* real code */
        await new Promise(r => setTimeout(r, 200));
        return { before, softKept: HZ_IMMLOG.has(a), softRefused: !!NOTE_RETRY.get(a)?.refused, softWaiting: pendWaiting().some(([n]) => n === a), hardKept: HZ_IMMLOG.has(c), hardRefused: !!NOTE_RETRY.get(c)?.refused };
      }, P);
      check(vn + ' W1 kept timeline line: a text-only refusal keeps it on the retry list (not refused); r2f W2: a real-code noteFail refusal keeps it too',
        k.before[0] && k.before[1] && k.softKept && !k.softRefused && k.softWaiting && k.hardKept && !k.hardRefused, k); /* r2f W2: noteFail never deletes a kept line (only the line write refusal counts) */
      await page.evaluate(P => { for (const n of ['immkept_' + P + 'kl1', 'immkept_' + P + 'kl2']) pendLogDel(n); }, P);
    }
    // timeline entry (logEventOnce): text-only refusal goes the network way (no "refused … add it by hand" toast)
    await reset2(page);
    { const eid = 'immkept_' + P + 'ev1';
      await beh(page, { ['^jobs/j2/events/' + eid + '$']: { setErr: { message: 'Too Many Requests' } } });
      const r = await page.evaluate(async eid => { const ok = await logEventOnce('j2', eid, 'hazard', { note: 'r2e entry' }, true); return { ok, st: NOTE_RETRY.get(eid) || null }; }, eid);
      const t1 = await toastHas(page, 'refused it \\(permission or settings\\)');
      await beh(page, { ['^jobs/j2/events/' + eid + '$']: { setErr: { code: 'permission-denied', message: 'Missing or insufficient permissions' } } });
      const r2 = await page.evaluate(async eid => { const ok = await logEventOnce('j2', eid, 'hazard', { note: 'r2e entry' }, true); return { ok, refused: LINE_REFUSED.has(eid) }; }, eid); /* r2f W3: a refused line is marked LINE_REFUSED, not NOTE_RETRY-refused */
      const t2 = await toastHas(page, 'refused it \\(permission or settings\\)');
      check(vn + ' W1 timeline entry: "Too Many Requests" (no code) is not a refusal (no "add by hand" toast, not refused); permission-denied still is (one toast)',
        !r.ok && !(r.st && r.st.refused) && t1 === 0 && !r2.ok && r2.refused && t2 === 1, { r, t1, r2, t2 });
      await beh(page, {});
    }
    // D12 queue: text-only refusal keeps the item queued (no "server refused" toast); a real code drops it with the toast
    await reset2(page);
    { const base = 'cohigh_j4_' + P + 'd12';
      await beh(page, { ['^notifications/' + base + '__']: { setErr: { message: 'HTTP 503 Service Unavailable' } } });
      await page.evaluate(base => d12Send(base, 'SAFETY: high flue CO on JOB-1004 (r2e 503 test).', jobById('j4')), base); await W(page, 300);
      const q1 = await page.evaluate(base => d12Load().filter(x => x.nid.startsWith(base)).map(x => x.nid), base);
      const t1 = await toastHas(page, 'server refused it');
      const ref1 = await page.evaluate(base => d12Load().filter(x => x.nid.startsWith(base)).some(x => NOTE_RETRY.get(x.nid)?.refused), base);
      check(vn + ' D12 "HTTP 503" (no code): the safety notices stay queued and are retried (not refused, no "server refused" toast)', q1.length >= 2 && !ref1 && t1 === 0, { q1, t1, ref1 });
      await beh(page, { ['^notifications/' + base + '__']: { setErr: { code: 'permission-denied', message: 'Missing or insufficient permissions' } } });
      await setOff(page, 31); await page.evaluate(() => d12Flush()); await W(page, 100);
      const q2 = await page.evaluate(base => d12Load().filter(x => x.nid.startsWith(base)).length, base);
      const t2 = await toastHas(page, 'server refused it');
      check(vn + ' D12 permission-denied (real code): dropped from the queue with the "server refused … call them" toast (unchanged)', q2 === 0 && t2 >= 1, { q2, t2 });
      await beh(page, {}); await setOff(page, 0);
      await page.evaluate(base => { Object.keys(db.cols.notifications).filter(k => k.startsWith(base)).forEach(k => delete db.cols.notifications[k]); lsSet(D12_KEY(), '[]'); }, base);
    }

    // ===================== W2: setUser keeps the 5-minute where() limit; by-id reads always =====================
    await reset2(page);
    { await whereStub(page);
      const pid = P + 'pinS';
      await page.evaluate(async pid => { await db.doc('notifications/' + pid).set({ message: 'IMMEDIATE hazard (pin for supervisor) on JOB-1002', at: new Date(Date.now() - 5 * 3600e3).toISOString(), readBy: [], fromId: null, toUser: 'u_super', jobId: 'j2', level: 'immediate' });
        S.notifications = S.notifications.filter(n => n.id !== pid); lsSet('sr_pinned_' + mode + '_u_super', JSON.stringify([pid])); NOTE_PIN_Q = 0; }, pid);
      await page.evaluate(async () => { setUser('u_owner', true); await NOTE_PIN_LOAD; });
      const q1 = (await wq(page)).filter(x => x === 'where').length;
      const g0 = await cnt(page, 'notifications/' + pid + ':get');
      await page.evaluate(async () => { setUser('u_super', true); await NOTE_PIN_LOAD; });
      const q2 = (await wq(page)).filter(x => x === 'where').length;
      const g1 = await cnt(page, 'notifications/' + pid + ':get');
      const has = await page.evaluate(pid => S.notifications.some(n => n.id === pid), pid);
      check(vn + ' W2 first setUser (no query yet) runs the where() query; a second switch within 5 min does NOT', q1 >= 1 && q2 === q1, { q1, q2 });
      check(vn + ' W2 ... but the new person\'s pinned by-id reads always run (the supervisor\'s pinned notice is read and shown)', g1 === g0 + 1 && has, { g0, g1, has });
      // quick switches: no pile-up of queries
      await page.evaluate(async () => { for (const u of ['u_owner', 'u_tech1', 'u_super', 'u_owner', 'u_super']) setUser(u, true); await NOTE_PIN_LOAD; await new Promise(r => setTimeout(r, 100)); });
      const q3 = (await wq(page)).filter(x => x === 'where').length;
      check(vn + ' W2 five quick "Viewing as" switches send no extra where() query', q3 === q2, { q2, q3 });
      await setOff(page, 301);
      await page.evaluate(async () => { setUser('u_owner', true); await NOTE_PIN_LOAD; });
      const q4 = (await wq(page)).filter(x => x === 'where').length;
      check(vn + ' W2 after 5 minutes a switch runs the query again', q4 === q3 + 1, { q3, q4 });
      await page.evaluate(async () => { await loadAll(); await NOTE_PIN_LOAD; });
      const q5 = (await wq(page)).filter(x => x === 'where').length;
      check(vn + ' W2 loadAll (load) still runs the query at once (not limited)', q5 === q4 + 1, { q4, q5 });
      await setOff(page, 0);
      // a stale run that SET NOTE_PIN_Q gives it back (0); the newer switch had skipped its query
      await whereStub(page, { slow: 300 });
      const s1 = await page.evaluate(async () => { NOTE_PIN_Q = 0; setUser('u_super', true); const a = NOTE_PIN_LOAD; await new Promise(r => setTimeout(r, 80));
        const qA = NOTE_PIN_Q; setUser('u_owner', true); const b = NOTE_PIN_LOAD; const ra = await a; await b; return { qA, ra, q: NOTE_PIN_Q }; });
      check(vn + ' W2 a run thrown away by the generation check resets NOTE_PIN_Q to 0 when it was the one that set it (the query is not lost for 5 min)', s1.qA > 0 && s1.ra === false && s1.q === 0, s1);
      const s1b = (await wq(page)).length;
      await poll(page); await W(page, 400);
      const s1c = (await wq(page)).slice(s1b).filter(x => x === 'where').length;
      check(vn + ' W2 ... so the next poll runs the query', s1c === 1, { s1c });
      // a stale run that did NOT set it leaves a newer run's time alone (order)
      const s2 = await page.evaluate(async () => { NOTE_PIN_Q = 0; setUser('u_super', true); const a = NOTE_PIN_LOAD; await new Promise(r => setTimeout(r, 80));
        const qA = NOTE_PIN_Q; const b = noticePinStart(); /* newer load (load=true): its own query sets a newer time */ await new Promise(r => setTimeout(r, 80)); const qB = NOTE_PIN_Q;
        const ra = await a; await b; return { qA, qB, ra, q: NOTE_PIN_Q }; });
      check(vn + ' W2 ... a stale run never resets a time set by a newer run', s2.qA > 0 && s2.qB > s2.qA && s2.ra === false && s2.q === s2.qB, s2);
      const s3 = await page.evaluate(async () => { const T = Date.now() - 1000; NOTE_PIN_Q = T; setUser('u_super', true); const a = NOTE_PIN_LOAD; await new Promise(r => setTimeout(r, 10)); NOTE_LOAD_GEN++; const ra = await a; return { ra, same: NOTE_PIN_Q === T }; });
      check(vn + ' W2 ... and a stale run that ran no query leaves NOTE_PIN_Q alone', s3.ra === false && s3.same, s3);
      await unStub(page);
      await page.evaluate(pid => { delete db.cols.notifications[pid]; S.notifications = S.notifications.filter(n => n.id !== pid); lsRemove('sr_pinned_' + mode + '_u_super'); }, pid);
      await asUser(page, 'u_tech1');
    }

    // ===================== S: generation check BEFORE the pin list is changed =====================
    await reset2(page);
    { const r = await page.evaluate(async P => {
        const gone = P + 'pinGone';
        lsSet('sr_pinned_' + mode + '_u_tech1', JSON.stringify([gone])); NOTE_PIN.clear(); NOTE_PIN_FOR = '';
        const od = MemDB.prototype.doc; MemDB.prototype.doc = function(path){ const d = od.call(this, path); if (path === 'notifications/' + gone){ const g = d.get; d.get = async () => { await new Promise(r => setTimeout(r, 300)); return g(); }; } return d; };
        const a = noticePinStart(false); await new Promise(r => setTimeout(r, 80)); NOTE_LOAD_GEN++; const ra = await a;
        const staleKeeps = NOTE_PIN.has(gone) && JSON.parse(lsGet('sr_pinned_' + mode + '_u_tech1') || '[]').includes(gone);
        const b = noticePinStart(false); await b;
        const freshDrops = !NOTE_PIN.has(gone) && !JSON.parse(lsGet('sr_pinned_' + mode + '_u_tech1') || '[]').includes(gone);
        MemDB.prototype.doc = od; return { ra, staleKeeps, freshDrops };
      }, P);
      check(vn + ' S a stale pinned run never changes the pin list (a deleted pinned notice is unpinned only by the current run)', r.ra === false && r.staleKeeps && r.freshDrops, r);
    }

    // ===================== S: W3 fallback only on errors that are not network / timeout =====================
    await reset2(page);
    { await asUser(page, 'u_owner');
      const res = {};
      for (const [k, e] of Object.entries({ net: { message: 'Failed to fetch' }, tout: { message: 'timed out' }, idx: { code: 'failed-precondition', message: 'The query requires an index (test)' } })){
        await whereStub(page, { ordErr: e });
        await page.evaluate(() => noticePinRead([], true));
        res[k] = await wq(page);
      }
      await unStub(page);
      check(vn + ' S W3 ordered query fails with a network error: no plain query on this run', res.net.includes('get:ordered') && !res.net.includes('get:plain'), res.net);
      check(vn + ' S W3 ordered query times out: no plain query on this run', res.tout.includes('get:ordered') && !res.tout.includes('get:plain'), res.tout);
      check(vn + ' S W3 ordered query refused for another reason (index): the plain query is used (unchanged)', res.idx.includes('get:ordered') && res.idx.includes('get:plain'), res.idx);
    }

    // ===================== S: D12 role id — cut exactly "__r-"+toRole =====================
    await reset2(page);
    { await asUser(page, 'u_super');
      const r = await page.evaluate(P => {
        const base = 'cohigh_j2_' + P + '__r-ab'; /* an event id that holds "__r-" itself */
        const role = { id: base + '__r-managers', message: 'SAFETY: high CO (r2e role test)', at: new Date().toISOString(), readBy: [], fromId: null, toRole: 'managers', notTo: ['u_super'], jobId: 'j2', level: 'safety', kind: 'd12' };
        const own = { id: base + '__u_super', message: role.message, at: role.at, readBy: [], fromId: null, toUser: 'u_super', jobId: 'j2', level: 'safety', kind: 'd12' };
        S.notifications.unshift(role, own);
        const both = myNotifs().filter(n => n.id.startsWith(base)).map(n => n.id);
        S.notifications = S.notifications.filter(n => n.id !== own.id);
        const noOwn = myNotifs().filter(n => n.id.startsWith(base)).map(n => n.id);
        /* fallback: no toRole on the record — the old pattern */
        const base2 = 'cohigh_j2_' + P + 'fb';
        const role2 = Object.assign({}, role, { id: base2 + '__r-managers' }); delete role2.toRole; role2.toRole = undefined;
        const own2 = Object.assign({}, own, { id: base2 + '__u_super' });
        S.notifications.unshift(role2, own2);
        const fb = myNotifs().filter(n => n.id.startsWith(base2)).map(n => n.id);
        S.notifications = S.notifications.filter(n => !n.id.startsWith(base) && !n.id.startsWith(base2));
        return { both, noOwn, fb };
      }, P);
      check(vn + ' S D12 an event id holding "__r-": with the own copy held, only the own copy is shown (role ending cut exactly)', r.both.length === 1 && r.both[0].endsWith('__u_super'), r.both);
      check(vn + ' S D12 ... without the own copy the role notice is shown (never nothing)', r.noOwn.length === 1 && r.noOwn[0].endsWith('__r-managers'), r.noOwn);
      check(vn + ' S D12 ... no toRole on the record: the old pattern is the fallback (own copy shown, role hidden)', r.fb.length === 1 && r.fb[0].endsWith('__u_super'), r.fb);
      await asUser(page, 'u_tech1');
    }

    // ===================== S: OPENED_RETRY entries are removed when the id leaves the opened set =====================
    await reset2(page);
    { const r = await page.evaluate(async P => {
        const uid = S.userId, id = P + 'orx';
        const n = { id, message: 'IMMEDIATE hazard (opened cleanup) on JOB-1002', at: new Date().toISOString(), readBy: [uid], fromId: null, toUser: uid, jobId: 'j2', level: 'immediate' };
        S.notifications.unshift(n);
        const s = openedSet(); s.add(id); openedSave();
        openedNote(uid, id, { ok: false, kind: 'refused', hard: true });
        const before = OPENED_RETRY.has(uid + '|' + id);
        await openedRetry(); /* the server copy already has the read mark (another route): the id leaves the set */
        const after = OPENED_RETRY.has(uid + '|' + id), inSet = openedSet().has(id);
        S.notifications = S.notifications.filter(x => x.id !== id);
        /* trimmed over OPENED_MAX (oldest first): its entry goes too */
        const old = P + 'old0'; s.add(old); openedNote(uid, old, { ok: false, kind: 'refused', hard: true });
        for (let i = 0; i < OPENED_MAX; i++) s.add(P + 'fill' + i);
        const tb = OPENED_RETRY.has(uid + '|' + old); openedSave();
        const ta = OPENED_RETRY.has(uid + '|' + old), oldIn = openedSet().has(old);
        [...s].filter(x => x.startsWith(P)).forEach(x => s.delete(x)); openedSave();
        return { before, after, inSet, tb, ta, oldIn };
      }, P);
      check(vn + ' S OPENED_RETRY: a refused entry is deleted when its id leaves the opened set (read on the server by another route)', r.before && !r.after && !r.inSet, r);
      check(vn + ' S OPENED_RETRY: ... and when its id is trimmed from the opened set (over the limit)', r.tb && !r.ta && !r.oldIn, r);
    }

    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
