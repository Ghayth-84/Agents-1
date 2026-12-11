// Round 2f tests: W1 unsent D12 notices told once (soft refusal / 30 min), noteFail soft toast; W2 a refused READ never deletes a kept
// line; W3 a truly refused line is kept, the office is told at once, cleaned up when found; suggestions (not-found = gone, markRead
// skips refused, overdue toast, Reset). Harness from t22.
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

// any doc path matching re: get / set / update fail with err (window.__pErr can change)
const failPath = (p, re, err) => p.evaluate(([re, err]) => { window.__pErr = err; const od = window.__odP || MemDB.prototype.doc; window.__odP = od; window.__pTries = 0;
  MemDB.prototype.doc = function(path){ const d = od.call(this, path);
    if (new RegExp(re).test(path)){ const bad = () => { window.__pTries++; return Promise.reject(Object.assign(new Error(window.__pErr.message), window.__pErr.code ? { code: window.__pErr.code } : {})); }; d.get = bad; d.update = bad; d.set = bad; } return d; }; }, [re, err]);
const unFailP = p => p.evaluate(() => { if (window.__odP) MemDB.prototype.doc = window.__odP; });
const PERM = { code: 'permission-denied', message: 'Missing or insufficient permissions' };
const reset3 = async p => { await reset2(p); await p.evaluate(() => { [D12_TOLD, D12_OD_FIRST, LINE_REFUSED, PEND_CHK].forEach(m => m.clear()); }); };
const putLine = (p, nid, extra) => p.evaluate(async ([nid, extra]) => { await pendLogPut(nid, Object.assign({ jid: 'j2', note: 'r2f kept line ' + nid }, nid.startsWith('lateupd_') ? { repId: 'rpX' } : { keptId: 'hzK', causeId: 'hzC' }, pendCtx(), extra || {})); }, [nid, extra]);
const lineSt = (p, nid) => p.evaluate(async nid => { const x = pendLogMap(nid).get(nid); const sto = x ? await pendStored(x.jid, nid) : null;
  return { held: !!x, refused: !!x?.refused, officeTold: !!x?.officeTold, stoRefused: !!sto?.refused, nRefused: !!NOTE_RETRY.get(nid)?.refused, logged: NOTE_LOGGED.has(nid), waiting: pendWaiting().some(([n]) => n === nid) }; }, nid);
const pwBan = p => p.evaluate(() => { const b = document.getElementById('pendWarn'); return { hidden: b.hidden, stage: b.dataset.stage, text: b.textContent }; });

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const P = vn[0] + '2f';
    const { page, log } = await open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hooks(page);
    await asUser(page, 'u_tech1'); await W(page, 300);
    await key(page);

    // ===================== W1: D12 — soft refusal told once, item stays queued =====================
    await reset3(page);
    { const base = 'cohigh_j4_' + P + 'soft';
      await beh(page, { ['^notifications/' + base + '__']: { setErr: { message: 'HTTP 503 Service Unavailable' } } });
      await page.evaluate(base => d12Send(base, 'SAFETY: high flue CO on JOB-1004 (r2f soft test).', jobById('j4')), base); await W(page, 300);
      const q1 = await page.evaluate(base => d12Load().filter(x => x.nid.startsWith(base)).length, base);
      const t1 = await toastHas(page, '^A safety notice from this device to the office was not sent yet — it will be tried again\\. Call them now: SAFETY: high flue CO on JOB-1004 \\(r2f soft test\\)');
      for (const s of [31, 200, 900]){ await setOff(page, s); await page.evaluate(() => d12Flush()); await W(page, 50); }
      const t2 = await toastHas(page, 'not sent yet');
      const q2 = await page.evaluate(base => d12Load().filter(x => x.nid.startsWith(base)).length, base);
      const sr = await toastHas(page, 'server refused it');
      check(vn + ' W1 D12 "refused" without a code: ONE "not sent yet — it will be tried again. Call them now: <text>" toast (one per event, not per recipient)', q1 >= 2 && t1 === 1 && sr === 0, { q1, t1, sr });
      check(vn + ' W1 ... not repeated on later retries; the notices stay queued', t2 === 1 && q2 === q1, { t2, q2 });
      await beh(page, {}); await setOff(page, 3000); await page.evaluate(() => d12Flush()); await W(page, 100);
      const q3 = await page.evaluate(base => d12Load().filter(x => x.nid.startsWith(base)).length, base);
      const ids = await nIds(page, '^' + base);
      check(vn + ' W1 ... sent once the server works (queue empty, one notice per recipient)', q3 === 0 && ids.length === q1, { q3, ids });
      await setOff(page, 0);
    }
    // ===================== W1: D12 — still unsent after 30 minutes (network / no signal) =====================
    await reset3(page);
    { const base = 'leakskip_j4_' + P + 'late';
      await beh(page, { ['^notifications/' + base + '__']: { setErr: UNAV } });
      await page.evaluate(base => d12Send(base, 'SAFETY: leak test SKIPPED on JOB-1004 (r2f late test).', jobById('j4')), base); await W(page, 300);
      await setOff(page, 29 * 60); await page.evaluate(() => d12Flush()); await W(page, 50);
      const t0 = await toastHas(page, 'not sent yet');
      await setNet(page, true);
      await setOff(page, 31 * 60); await page.evaluate(() => d12Flush()); await W(page, 50);
      const t1 = await toastHas(page, '^A safety notice from this device to the office was not sent yet — it will be tried again\\. Call them now: SAFETY: leak test SKIPPED on JOB-1004');
      await setNet(page, false);
      for (const s of [40, 60, 120]){ await setOff(page, s * 60); await page.evaluate(() => d12Flush()); await W(page, 50); }
      const t2 = await toastHas(page, 'not sent yet');
      const q = await page.evaluate(base => d12Load().filter(x => x.nid.startsWith(base)).length, base);
      check(vn + ' W1 D12 network failure: no toast before 30 minutes', t0 === 0, { t0 });
      check(vn + ' W1 ... ONE "not sent yet — call them now" toast once it is 30 minutes old (also with no signal)', t1 === 1, { t1 });
      check(vn + ' W1 ... never repeated, and still queued (retried)', t2 === 1 && q >= 2, { t2, q });
      await beh(page, {}); await setOff(page, 200 * 60); await page.evaluate(() => d12Flush()); await setOff(page, 0);
      const q2 = await page.evaluate(base => d12Load().filter(x => x.nid.startsWith(base)).length, base);
      check(vn + ' W1 ... and sent when the server works', q2 === 0, { q2 });
    }
    // ===================== W1: hard refusal unchanged =====================
    await reset3(page);
    { const base = 'leftunsafe_j4_' + P + 'hard';
      await beh(page, { ['^notifications/' + base + '__']: { setErr: PERM } });
      await page.evaluate(base => d12Send(base, 'SAFETY: JOB-1004 was recorded "Left unsafe" (r2f hard test).', jobById('j4')), base); await W(page, 300);
      const q = await page.evaluate(base => d12Load().filter(x => x.nid.startsWith(base)).length, base);
      const t1 = await toastHas(page, 'server refused it\\. Call them'), t2 = await toastHas(page, 'not sent yet');
      check(vn + ' W1 D12 hard refusal (real code): unchanged — dropped with the "server refused it. Call them" toast, no "not sent yet" toast', q === 0 && t1 >= 1 && t2 === 0, { q, t1, t2 });
      await beh(page, {});
    }
    // ===================== W1: noteFail soft refusal (background managers' notices) =====================
    await reset3(page);
    { const r = await page.evaluate(P => { const a = 'immkept_' + P + 'nfA', c = 'immkept_' + P + 'nfC';
        noteFail(a, 'refused', 'rA', false, false); noteFail(a, 'refused', 'rA', false, false);
        noteFail(c, 'refused', 'rC', true, false);
        return { a: NOTE_RETRY.get(a), c: NOTE_RETRY.get(c) }; }, P);
      const tA = await toastHas(page, '^Managers\' notice for report rA not sent yet — it will be tried again\\. Call them now\\.$');
      const tC = await toastHas(page, 'report rC');
      check(vn + ' W1 noteFail soft refusal (no noToast): ONE "not sent yet — call them now" toast, not refused (retried)', tA === 1 && !r.a.refused && r.a.softTold, { tA, r });
      check(vn + ' W1 ... with noToast: no toast', tC === 0 && !r.c.refused, { tC });
    }

    // ===================== W2: a refused READ of another record never deletes a kept line =====================
    await reset3(page);
    { // lateupd: report read refused, kept line waiting (after a reload: notice not in NOTE_OK)
      const A = P + 'w2a', B = P + 'w2b', nid = 'lateupd_' + B;
      await page.evaluate(([A, B]) => { const t = Date.now();
        S.hzreports.push({ id: A, jobId: 'j2', status: 'closed', closedReason: 'r2f', closedAt: new Date(t - 7200e3).toISOString(), at: new Date(t - 9000e3).toISOString(), by: 'Jordan Cole', byId: 'u_tech1', description: 'w2 old' });
        S.hzreports.push({ id: B, jobId: 'j2', status: 'open', followUpOf: A, at: new Date(t - 3600e3).toISOString(), by: 'Jordan Cole', byId: 'u_tech1', description: 'w2 new' }); }, [A, B]);
      await putLine(page, nid, { repId: B });
      await failPath(page, '^hzreports/' + B + '$', PERM);
      const res = await page.evaluate(B => hzrLateUpdateTell(S.hzreports.find(x => x.id === B), null, true), B);
      const st = await lineSt(page, nid);
      const tb = await page.evaluate(() => window.__toastLog.filter(m => /could not be sent|not sent yet/.test(m)));
      check(vn + ' W2 lateupd: hzreports read permission-denied with a kept line waiting → line KEPT, not refused, no "could not be sent" toast',
        res === false && st.held && !st.refused && !st.nRefused && st.waiting && tb.length === 0, { res, st, tb });
      // no line waiting: the read refusal is retried (soft), never "refused"
      await page.evaluate(nid => pendLogDel(nid), nid); await page.evaluate(nid => NOTE_RETRY.delete(nid), nid);
      await page.evaluate(B => hzrLateUpdateTell(S.hzreports.find(x => x.id === B), null, true), B);
      const st2 = await page.evaluate(nid => ({ r: NOTE_RETRY.get(nid) }), nid);
      check(vn + ' W2 ... with no kept line: not marked refused (retried with the backoff)', st2.r && !st2.r.refused, st2);
      await unFailP(page);
      await page.evaluate(([A, B]) => { S.hzreports = S.hzreports.filter(x => x.id !== A && x.id !== B); }, [A, B]);
    }
    await reset3(page);
    { // immkept: old-record read (notifications/immkept_<kept>) refused, kept line waiting
      const K = P + 'w2k', C = P + 'w2c', nid = 'immkept_' + K + '_' + C;
      await putLine(page, nid, { keptId: K, causeId: C });
      await failPath(page, '^notifications/immkept_' + K + '$', PERM);
      const res = await page.evaluate(([K, C]) => hzrImmKeptTell(K, { id: C }, { status: 'closed', closedBy: 'Jordan Cole', closedById: 'u_tech1', closedAt: new Date().toISOString() }, 'j2', { jobId: 'j2' }, true), [K, C]);
      const st = await lineSt(page, nid);
      const tb = await page.evaluate(() => window.__toastLog.filter(m => /could not be sent|not sent yet/.test(m)));
      check(vn + ' W2 immkept: old-record read permission-denied with a kept line waiting → line KEPT, not refused, no misleading toast',
        res === false && st.held && !st.refused && !st.nRefused && st.waiting && tb.length === 0, { res, st, tb });
      // noteFail itself: a hard "refused" for a held id never deletes the line
      await page.evaluate(nid => noteFail(nid, 'refused', 'x', false, true), nid); await W(page, 100);
      const st2 = await lineSt(page, nid);
      const tb2 = await page.evaluate(() => window.__toastLog.filter(m => /could not be sent|not sent yet/.test(m)));
      check(vn + ' W2 noteFail(hard refused) on an id with a kept line: line kept, not refused, no toast (only the line write refusal counts)', st2.held && !st2.nRefused && tb2.length === 0, { st2, tb2 });
      await unFailP(page); await page.evaluate(nid => pendLogDel(nid), nid);
    }

    // ===================== W3: a truly refused line: kept, office told at once, added by hand, cleaned up =====================
    await reset3(page);
    { const eid = 'immkept_' + P + 'w3k_' + P + 'w3c', path = 'jobs/j2/events/' + eid;
      await putLine(page, eid, { keptId: P + 'w3k', causeId: P + 'w3c' });
      await beh(page, { ['^' + path + '$']: { setErr: PERM } });
      const ok = await page.evaluate(eid => { const x = pendLogMap(eid).get(eid); return logEventOnce('j2', eid, 'hazard', { note: x.note, hzReportId: x.keptId }, true, x); }, eid);
      await W(page, 400);
      const st = await lineSt(page, eid);
      const pw = await nDoc(page, 'pendwarn_' + eid);
      const tt = await page.evaluate(() => window.__toastLog.slice());
      const ban = await pwBan(page);
      check(vn + ' W3 line write permission-denied: the line is NOT deleted; marked refused (also in the phone copy); not on the NOTE_RETRY refused list', !ok && st.held && st.refused && st.stoRefused && !st.nRefused, st);
      check(vn + ' W3 ... the office "missing line" notice (pendwarn_<id>, kind pendwarn, level safety, add-by-hand data) is sent AT ONCE',
        !!pw && pw.kind === 'pendwarn' && pw.level === 'safety' && pw.pend && pw.pend.eid === eid && /server refused to save it/.test(pw.message) && st.officeTold, pw);
      check(vn + ' W3 ... the technician\'s toast says the office is told and will add the line by hand', tt.some(m => /server refused it/.test(m) && /office is being told and will add the line by hand/.test(m)) && !tt.some(m => /Add a note to the job timeline by hand/.test(m)), tt);
      check(vn + ' W3 ... the D9 banner shows at once (stage 2, "refused by the server", office told)', !ban.hidden && ban.stage === '2' && /refused by the server/.test(ban.text) && /The office was told/.test(ban.text), ban);
      // no more automatic writes; no duplicate notice; no 3-/7-day toasts for it
      const s0 = await cnt(page, path + ':set');
      await page.evaluate(eid => { const x = pendLogMap(eid).get(eid); return logEventOnce('j2', eid, 'hazard', { note: x.note }, true, x); }, eid);
      await setOff(page, 8 * DAY); await page.evaluate(() => pendWarnCheck()); await W(page, 200);
      const s1 = await cnt(page, path + ':set');
      const pws = await nIds(page, '^pendwarn_' + eid);
      const t7 = await toastHas(page, 'after 7 days|for 3 days');
      check(vn + ' W3 ... never written again (only read), one office notice only, no 3-/7-day toast for it', s1 === s0 && pws.length === 1 && t7 === 0, { s0, s1, pws, t7 });
      // the office adds it by hand → the device finds it (read every 5 minutes) and cleans up
      await beh(page, {});
      await page.evaluate(async path => { await db.doc(path).set({ type: 'hazard', at: new Date().toISOString(), note: 'added by hand (r2f)', addedByHand: true, addedBy: 'Sam Owner', addedById: 'u_owner' }); }, path);
      await setOff(page, 8 * DAY + 6 * 60); await page.evaluate(() => pendWarnCheck()); await W(page, 300);
      const st2 = await lineSt(page, eid); const ban2 = await pwBan(page);
      check(vn + ' W3 ... once the line is on the server (added by hand) the phone copy is cleaned up and the banner goes', !st2.held && st2.logged && ban2.hidden, { st2, ban2 });
      await setOff(page, 0);
    }
    await reset3(page);
    { // first failure in the foreground: the line is not kept yet when logEventOnce is refused (callers put it after)
      const eid = 'lateupd_' + P + 'w3f', path = 'jobs/j2/events/' + eid;
      await beh(page, { ['^' + path + '$']: { setErr: PERM } });
      const ok = await page.evaluate(eid => logEventOnce('j2', eid, 'hazard', { note: 'r2f first fail', hzReportId: 'rpF' }, false), eid);
      await page.evaluate(eid => { noteFail(eid, null, 'rpF'); if (!NOTE_RETRY.get(eid)?.refused) return pendLogPut(eid, Object.assign({ jid: 'j2', note: 'r2f first fail', repId: 'rpF' }, pendCtx())); }, eid);
      await W(page, 400);
      const st = await lineSt(page, eid); const pw = await nDoc(page, 'pendwarn_' + eid);
      check(vn + ' W3 foreground first refusal: the caller keeps the line (refused) and the office notice goes at once', !ok && st.held && st.refused && st.officeTold && !!pw, { st, pw: !!pw });
      // the pendwarn send itself fails → backoff, retried by the minute check
      await beh(page, {}); await page.evaluate(eid => pendLogDel(eid), eid);
    }
    await reset3(page);
    { const eid = 'immkept_' + P + 'w3b_' + P + 'w3d', path = 'jobs/j2/events/' + eid;
      await putLine(page, eid, { keptId: P + 'w3b', causeId: P + 'w3d' });
      await beh(page, { ['^' + path + '$']: { setErr: PERM }, ['^notifications/pendwarn_']: { setErr: UNAV } });
      await page.evaluate(eid => { const x = pendLogMap(eid).get(eid); return logEventOnce('j2', eid, 'hazard', { note: x.note }, true, x); }, eid); await W(page, 300);
      const st = await lineSt(page, eid); const ban = await pwBan(page);
      const nr = await page.evaluate(eid => { const s = NOTE_RETRY.get('pendwarn_' + eid); return s ? { refused: s.refused, next: s.next - Date.now() } : null; }, eid);
      check(vn + ' W3 office notice send fails (network): kept, backoff (30 s), banner says it is being sent', st.held && st.refused && !st.officeTold && nr && !nr.refused && nr.next > 25000 && !ban.hidden && /being sent/.test(ban.text), { st, nr, ban });
      await beh(page, { ['^' + path + '$']: { setErr: PERM } });
      await setOff(page, 10); await page.evaluate(() => pendWarnCheck()); await W(page, 100);
      const pw0 = await nDoc(page, 'pendwarn_' + eid);
      await setOff(page, 31); await page.evaluate(() => pendWarnCheck()); await W(page, 200);
      const pw1 = await nDoc(page, 'pendwarn_' + eid); const st2 = await lineSt(page, eid);
      check(vn + ' W3 ... not before its backoff; sent on the next minute check after it', !pw0 && !!pw1 && st2.officeTold, { pw0: !!pw0, pw1: !!pw1, st2 });
      await beh(page, {}); await page.evaluate(eid => pendLogDel(eid), eid); await setOff(page, 0);
    }

    // ===================== Suggestions =====================
    await reset3(page);
    { // noticeMergeWrite: not-found on the update = gone (no transaction path)
      const id = P + 'nf1';
      await seedN(page, mk(id, 'IMMEDIATE hazard (not-found test) on JOB-1002', 'immediate', 0, { toRole: undefined, toUser: 'u_tech1' }));
      await page.evaluate(id => { const od = MemDB.prototype.doc; window.__odN = od; MemDB.prototype.doc = function(path){ const d = od.call(this, path); if (path === 'notifications/' + id) d.update = () => Promise.reject(Object.assign(new Error('No document to update'), { code: 'not-found' })); return d; }; }, id);
      const r = await page.evaluate(id => noticeMergeWrite(id, cur => ({ readBy: ['u_tech1'] })), id);
      await page.evaluate(id => markRead(S.notifications.filter(n => n.id === id)), id); await W(page, 200);
      const t = await toastHas(page, 'refused');
      const st = await page.evaluate(id => OPENED_RETRY.get(S.userId + '|' + id) || null, id);
      check(vn + ' S noticeMergeWrite: a not-found on the update is "gone" (no "server refused" toast, no retry entry)', r.gone && !r.ok && t === 0 && !st, { r, t, st });
      await page.evaluate(() => { MemDB.prototype.doc = window.__odN; });
      await page.evaluate(id => { delete db.cols.notifications[id]; S.notifications = S.notifications.filter(n => n.id !== id); const s = openedSet(); s.delete(id); openedSave(); }, id);
    }
    await reset3(page);
    { // markRead: a read mark refused before is not sent again, sticky toast not shown again
      const id = P + 'mr1';
      await seedN(page, mk(id, 'IMMEDIATE hazard (markRead refused) on JOB-1002', 'immediate', 0, { toRole: undefined, toUser: 'u_tech1' }));
      await failNotice(page, id, PERM);
      await page.evaluate(id => markRead(S.notifications.filter(n => n.id === id)), id); await W(page, 200);
      const a = await tries(page), ta = await toastHas(page, 'refused to save the read mark');
      await page.evaluate(id => markRead(S.notifications.filter(n => n.id === id)), id); await W(page, 200);
      const b2 = await tries(page), tb = await toastHas(page, 'refused to save the read mark');
      check(vn + ' S markRead: a read mark refused before (real code) is not sent again and its sticky toast is not shown again', a === 1 && ta === 1 && b2 === 1 && tb === 1, { a, ta, b2, tb });
      await unFail(page);
      await page.evaluate(id => { delete db.cols.notifications[id]; S.notifications = S.notifications.filter(n => n.id !== id); const s = openedSet(); s.delete(id); openedSave(); OPENED_RETRY.clear(); }, id);
    }
    // overdue notices (d): soft refusal → one toast on the office device; 30 minutes unsent → one toast
    await reset3(page);
    { await asUser(page, 'u_owner');
      const hz = P + 'od1';
      await page.evaluate(hz => { S.hazards.push({ id: hz, jobId: 'j2', equipmentId: 'e4', customerId: 'c4', hazardLevel: 'not_immediate', description: 'overdue r2f', status: 'open', by: 'Jordan Cole', byId: 'u_tech1', at: new Date(Date.now() - 20 * 864e5).toISOString(), writtenNoticeDueAt: new Date(Date.now() - 864e5).toISOString() }); }, hz);
      await beh(page, { ['^notifications/overdue_' + hz + '__']: { setErr: { message: 'HTTP 503 Service Unavailable' } } });
      await page.evaluate(() => d12OverdueCheck()); await W(page, 200);
      const t1 = await toastHas(page, '^Overdue-notice alert to the managers not sent yet — it will be tried again\\. The alert: SAFETY: the written notice for the red tag on JOB-1002 is OVERDUE');
      for (const s of [31, 200, 900]){ await setOff(page, s); await page.evaluate(() => d12OverdueCheck()); await W(page, 50); }
      const t2 = await toastHas(page, 'not sent yet');
      check(vn + ' S(d) overdue notice "refused" without a code on an office device: ONE "not sent yet — call them now" toast (one per event, not per recipient), never repeated', t1 === 1 && t2 === 1, { t1, t2 });
      await setOff(page, 0);
      // network: told once after 30 minutes
      const hz2 = P + 'od2';
      await page.evaluate(hz2 => { D12_TOLD.clear(); window.__toastLog = []; S.hazards = S.hazards.filter(h => !String(h.id).startsWith('x')); S.hazards.push({ id: hz2, jobId: 'j3', equipmentId: 'e4', customerId: 'c4', hazardLevel: 'not_immediate', description: 'overdue r2f net', status: 'open', by: 'Jordan Cole', byId: 'u_tech1', at: new Date(Date.now() - 20 * 864e5).toISOString(), writtenNoticeDueAt: new Date(Date.now() - 864e5).toISOString() }); }, hz2);
      await beh(page, { ['^notifications/overdue_' + hz + '__']: { setErr: UNAV }, ['^notifications/overdue_' + hz2 + '__']: { setErr: UNAV } });
      await page.evaluate(() => d12OverdueCheck()); await W(page, 100);
      const n0 = await page.evaluate(hz2 => window.__toastLog.filter(m => /not sent yet/.test(m) && m.includes('OVERDUE')).length, hz2);
      await setOff(page, 31 * 60); await page.evaluate(() => d12OverdueCheck()); await W(page, 100);
      await setOff(page, 45 * 60); await page.evaluate(() => d12OverdueCheck()); await W(page, 100);
      const n1 = await page.evaluate(() => window.__toastLog.filter(m => /not sent yet/.test(m)).length);
      check(vn + ' S(d) overdue notice unsent (network): no toast at first; told once per red tag 30 minutes after the first try, never repeated', n0 === 0 && n1 === 2, { n0, n1 });
      await beh(page, {}); await setOff(page, 0);
      await page.evaluate(([hz, hz2]) => { S.hazards = S.hazards.filter(h => h.id !== hz && h.id !== hz2); }, [hz, hz2]);
      await asUser(page, 'u_tech1');
    }
    // Reset example data clears the new told sets and NOTE_PIN_Q
    { const r = await page.evaluate(async () => { D12_TOLD.add('x'); D12_OD_FIRST.set('x', 'y'); LINE_REFUSED.add('immkept_x'); PEND_CHK.set('immkept_x', 1); NOTE_PIN_Q = Date.now();
        const orig = confirmBox; confirmBox = async () => true; try{ await resetExampleData(); } finally{ confirmBox = orig; }
        return { t: D12_TOLD.size, f: D12_OD_FIRST.size, l: LINE_REFUSED.size, c: PEND_CHK.size, q: NOTE_PIN_Q }; });
      check(vn + ' S Reset example data clears the told sets (D12_TOLD, D12_OD_FIRST, LINE_REFUSED, PEND_CHK); NOTE_PIN_Q is 0 or a fresh query time', r.t === 0 && r.f === 0 && r.l === 0 && r.c === 0, r);
    }

    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
