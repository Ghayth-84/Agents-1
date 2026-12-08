// Round 2g tests: W1 a refused line whose office notice is ALSO refused (told once, banner "could not be told"), also in the 7-day
// loop; W2 refused-line clean-up (line found / office notice solved) and the quiet state (both reads refused, hourly, W1 wins);
// suggestions S1 (new cause not silenced by the old-format line), S2 (D12 send first, then tell), S3/S4 wording + hard-refused
// overdue toast, Reset. Harness from t23.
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

const reset4 = async p => { await reset3(p); await p.evaluate(() => { if (typeof PEND_QUIET !== 'undefined') [PEND_OFFICE_FAIL, PEND_QUIET].forEach(m => m.clear()); for (const m of [HZ_IMMLOG, HZ_LATELOG]) for (const k of [...m.keys()]) pendLogDel(k); }); await unFailP(p); };
const banFull = p => p.evaluate(() => { const b = document.getElementById('pendWarn'); return { hidden: b.hidden, stage: b.dataset.stage, text: b.textContent, bad: b.classList.contains('bad'), role: b.getAttribute('role'), anim: getComputedStyle(b).animationName }; });
const pTries = p => p.evaluate(() => window.__pTries || 0);
const custInfo = p => p.evaluate(() => { const j = jobById('j2'), c = j && customerById(j.customerId); return { ref: j.refNumber, name: c ? String(c.name || '') : '', addr: c ? String(c.address || '') : '' }; });
const refuseLine = (p, eid) => p.evaluate(eid => { const x = pendLogMap(eid).get(eid); return logEventOnce('j2', eid, 'hazard', { note: x.note, hzReportId: x.keptId || x.repId }, true, x); }, eid);

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const P = vn[0] + '2g';
    const { page, log } = await open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hooks(page);
    await asUser(page, 'u_tech1'); await W(page, 300);
    await key(page);
    const ci = await custInfo(page);

    // ===================== W1: refused line, and the office notice is refused too =====================
    await reset4(page);
    { const eid = 'immkept_' + P + 'w1k_' + P + 'w1c', path = 'jobs/j2/events/' + eid;
      await putLine(page, eid, { keptId: P + 'w1k', causeId: P + 'w1c' });
      await beh(page, { ['^' + path + '$']: { setErr: PERM } });
      await failPath(page, '^notifications/pendwarn_' + eid + '$', PERM);
      await refuseLine(page, eid); await W(page, 400);
      const st = await lineSt(page, eid), ban = await banFull(page);
      const tl = await page.evaluate(() => window.__toastLog.slice());
      const want = `The office could NOT be told that a safety timeline line is missing (job ${ci.ref}) — the server refused it. Call the office now and ask them to add this line by hand: “r2f kept line ${eid}”`;
      const kept = await page.evaluate(() => [...document.querySelectorAll('.toast')].some(t => /could NOT be told/.test(t.textContent)));
      check(vn + ' W1 office notice refused (real code): ONE sticky toast with the job ref and the app\'s line text', tl.filter(m => m === want).length === 1 && st.held && st.refused && !st.officeTold, { tl, st });
      check(vn + ' W1 ... the toast is on screen (sticky)', kept, kept);
      check(vn + ' W1 ... no customer name or address in it', !tl.some(m => (ci.name && m.includes(ci.name)) || (ci.addr && m.includes(ci.addr))), ci);
      check(vn + ' W1 ... banner: "The office could not be told — call them", never "being sent" / "was told"; stage 2', !ban.hidden && ban.stage === '2' && /The office could not be told — call them/.test(ban.text) && !/being sent|was told/.test(ban.text) && ban.bad && ban.role === 'alert', ban);
      for (const s of [60, 400, 900, 3600]){ await setOff(page, s); await page.evaluate(() => pendWarnCheck()); await W(page, 50); }
      const n2 = await toastHas(page, 'could NOT be told');
      check(vn + ' W1 ... not told again on later checks', n2 === 1, { n2 });
      // W1 wins over the quiet state: both reads also refused, office never told → stays stage 2 "could not be told"
      await failPath(page, '^(jobs/j2/events/' + eid + '|notifications/pendwarn_' + eid + ')$', PERM);
      await setOff(page, 2 * 3600); await page.evaluate(() => pendWarnCheck()); await W(page, 100);
      const ban2 = await banFull(page), q = await page.evaluate(eid => typeof PEND_QUIET !== 'undefined' && PEND_QUIET.has(eid), eid);
      check(vn + ' W1 wins: both reads refused but the office was NOT told → no quiet state, banner still "could not be told" (stage 2)', !q && ban2.stage === '2' && /could not be told/.test(ban2.text) && !/nothing more this phone can do/.test(ban2.text), { q, ban2 });
      await unFailP(page); await beh(page, {}); await setOff(page, 0);
    }
    // ===================== W1: the same in the 7-day loop =====================
    await reset4(page);
    { const eid = 'lateupd_' + P + 'w1s';
      await putLine(page, eid, { repId: P + 'w1r', firstFailAt: ago(8 * DAY) });
      await failPath(page, '^notifications/pendwarn_' + eid + '$', PERM);
      await page.evaluate(() => pendWarnCheck()); await W(page, 200);
      await setOff(page, 600); await page.evaluate(() => pendWarnCheck()); await W(page, 100);
      const tl = await page.evaluate(() => window.__toastLog.slice()), ban = await banFull(page), st = await lineSt(page, eid);
      check(vn + ' W1 7-day loop: office notice refused → ONE "could NOT be told … (job <ref>) … “<line>”" toast',
        tl.filter(m => m.startsWith(`The office could NOT be told that a safety timeline line is missing (job ${ci.ref}) — the server refused it.`) && m.includes(`“r2f kept line ${eid}”`)).length === 1 && !st.officeTold, { tl, st });
      check(vn + ' W1 7-day loop: the 7-day toast says "being told" (not "is told"), the banner says "could not be told — call them"',
        tl.some(m => /after 7 days\. The office is being told/.test(m)) && !ban.hidden && ban.stage === '2' && /could not be told — call them/.test(ban.text) && !/The office was told/.test(ban.text), { tl, ban });
      await unFailP(page); await setOff(page, 0);
    }

    // ===================== round 2g follow-up: 7-day line, office notice fails with a NETWORK error (not refused) =====================
    await reset4(page);
    { const eid = 'lateupd_' + P + 'w1n';
      await putLine(page, eid, { repId: P + 'w1n', firstFailAt: ago(8 * DAY) });
      await failPath(page, '^notifications/pendwarn_' + eid + '$', { message: 'Failed to fetch (network)' });
      await page.evaluate(() => pendWarnCheck()); await W(page, 200);
      const ban = await banFull(page), st = await lineSt(page, eid);
      check(vn + ' 7-day line, office notice failed (network): banner never says "was told", says "being told"',
        !st.officeTold && !ban.hidden && ban.stage === '2' && !/The office was told/.test(ban.text) && /The office is being told/.test(ban.text) && !/could not be told/.test(ban.text), { st, ban });
      await unFailP(page); await setOff(page, 0);
    }

    // ===================== W2 (a): line found on the server =====================
    await reset4(page);
    { const eid = 'immkept_' + P + 'w2a_' + P + 'w2b', path = 'jobs/j2/events/' + eid;
      await putLine(page, eid, { keptId: P + 'w2a', causeId: P + 'w2b' });
      await beh(page, { ['^' + path + '$']: { setErr: PERM } });
      await refuseLine(page, eid); await W(page, 300);
      await beh(page, {});
      await page.evaluate(async path => { await db.doc(path).set({ type: 'hazard', at: new Date().toISOString(), note: 'r2g by hand', addedByHand: true }); }, path);
      await setOff(page, 6 * 60); await page.evaluate(() => pendWarnCheck()); await W(page, 200);
      const st = await lineSt(page, eid), ban = await banFull(page), ev = await page.evaluate(eid => (S.jobSub.j2?.events || []).some(e => e && e.id === eid), eid);
      check(vn + ' W2 (a) line found on the server → cleaned up (kept copy gone, logged, banner hidden, event in the timeline)', !st.held && st.logged && ban.hidden && ev, { st, ban, ev });
      await beh(page, {}); await setOff(page, 0);
    }
    // ===================== W2 (b): office notice can be read and is solved =====================
    await reset4(page);
    { const eid = 'immkept_' + P + 'w2c_' + P + 'w2d', path = 'jobs/j2/events/' + eid;
      await putLine(page, eid, { keptId: P + 'w2c', causeId: P + 'w2d' });
      await beh(page, { ['^' + path + '$']: { setErr: PERM } });
      await refuseLine(page, eid); await W(page, 300);
      const st0 = await lineSt(page, eid);
      // the line read is refused (this phone may not read it); the office notice is readable
      await failPath(page, '^' + path + '$', PERM);
      await setOff(page, 6 * 60); await page.evaluate(() => pendWarnCheck()); await W(page, 200);
      const st1 = await lineSt(page, eid);
      await page.evaluate(async eid => { await db.doc('notifications/pendwarn_' + eid).update({ resolvedAt: new Date().toISOString(), resolvedBy: 'Sam Owner', resolvedHow: 'byHand' }); }, eid);
      await setOff(page, 12 * 60); await page.evaluate(() => pendWarnCheck()); await W(page, 200);
      const st2 = await lineSt(page, eid), ban = await banFull(page);
      check(vn + ' W2 (b) office notice not solved yet → kept (refused, office told)', st0.officeTold && st1.held && st1.refused, { st0, st1 });
      check(vn + ' W2 (b) office notice solved (resolvedAt) while the line itself can\'t be read → cleaned up, banner hidden', !st2.held && st2.logged && ban.hidden, { st2, ban });
      await unFailP(page); await beh(page, {}); await setOff(page, 0);
    }
    // ===================== W2 quiet state =====================
    await reset4(page);
    { const eid = 'immkept_' + P + 'w2q_' + P + 'w2r', path = 'jobs/j2/events/' + eid;
      await putLine(page, eid, { keptId: P + 'w2q', causeId: P + 'w2r' });
      await beh(page, { ['^' + path + '$']: { setErr: PERM } });
      await refuseLine(page, eid); await W(page, 300);
      const st0 = await lineSt(page, eid);
      await failPath(page, '^(' + path + '|notifications/pendwarn_' + eid + ')$', PERM);
      await setOff(page, 6 * 60); await page.evaluate(() => pendWarnCheck()); await W(page, 200);
      const ban = await banFull(page), t0 = await pTries(page), st1 = await lineSt(page, eid);
      const nx = await page.evaluate(eid => (PEND_CHK.get(eid) || 0) - Date.now(), eid);
      check(vn + ' W2 quiet: office told + both reads refused (real code) → banner "Office told — nothing more this phone can do", info colour, role status, no pulse, no stage 2',
        st0.officeTold && !ban.hidden && ban.stage === 'q' && /Office told — nothing more this phone can do/.test(ban.text) && !ban.bad && ban.role === 'status' && ban.anim === 'none' && !/could not be told|being sent/.test(ban.text), ban);
      check(vn + ' W2 quiet: the line is kept on the phone; next read in ~1 hour', st1.held && st1.refused && nx > 55 * 60e3 && nx <= 60 * 60e3, { st1, nx });
      for (const m of [12, 30, 50]){ await setOff(page, 6 * 60 + m * 60); await page.evaluate(() => pendWarnCheck()); await W(page, 30); }
      const t1 = await pTries(page);
      await setOff(page, 6 * 60 + 61 * 60); await page.evaluate(() => pendWarnCheck()); await W(page, 100);
      const t2 = await pTries(page);
      check(vn + ' W2 quiet: no reads in between; read again after the hour', t1 === t0 && t2 === t0 + 2, { t0, t1, t2 });
      // a read works again but not solved yet → quiet state ends (back to stage 2), every 5 minutes
      await failPath(page, '^' + path + '$', PERM);
      await setOff(page, 6 * 60 + 122 * 60); await page.evaluate(() => pendWarnCheck()); await W(page, 100);
      const ban2 = await banFull(page), nx2 = await page.evaluate(eid => (PEND_CHK.get(eid) || 0) - Date.now(), eid), st2 = await lineSt(page, eid);
      check(vn + ' W2 quiet ends when a read works again (office notice readable, not solved): stage 2, checked every 5 minutes, line kept', st2.held && ban2.stage === '2' && ban2.bad && /The office was told/.test(ban2.text) && nx2 > 4 * 60e3 && nx2 <= 5 * 60e3, { ban2, nx2, st2 });
      // back to quiet, then a later solved notice cleans it up
      await failPath(page, '^(' + path + '|notifications/pendwarn_' + eid + ')$', PERM);
      await setOff(page, 6 * 60 + 130 * 60); await page.evaluate(() => pendWarnCheck()); await W(page, 100);
      const q2 = await page.evaluate(eid => typeof PEND_QUIET !== 'undefined' && PEND_QUIET.has(eid), eid);
      await unFailP(page);
      await page.evaluate(async eid => { await db.doc('notifications/pendwarn_' + eid).update({ resolvedAt: new Date().toISOString(), resolvedHow: 'byHand' }); }, eid);
      await setOff(page, 6 * 60 + 150 * 60); await page.evaluate(() => pendWarnCheck()); await W(page, 50);
      const st3a = await lineSt(page, eid);
      await setOff(page, 6 * 60 + 192 * 60); await page.evaluate(() => pendWarnCheck()); await W(page, 200);
      const st3 = await lineSt(page, eid), ban3 = await banFull(page), q3 = await page.evaluate(eid => typeof PEND_QUIET !== 'undefined' && PEND_QUIET.has(eid), eid);
      check(vn + ' W2 quiet: kept until the hourly read; then the solved office notice cleans it up (banner hidden, quiet cleared)', q2 && st3a.held && !st3.held && st3.logged && ban3.hidden && !q3, { q2, st3a, st3, ban3, q3 });
      // network failures never start the quiet state
      await beh(page, {}); await setOff(page, 0);
    }
    await reset4(page);
    { const eid = 'immkept_' + P + 'w2n_' + P + 'w2m', path = 'jobs/j2/events/' + eid;
      await putLine(page, eid, { keptId: P + 'w2n', causeId: P + 'w2m' });
      await beh(page, { ['^' + path + '$']: { setErr: PERM } });
      await refuseLine(page, eid); await W(page, 300);
      await failPath(page, '^(' + path + '|notifications/pendwarn_' + eid + ')$', UNAV);
      await setOff(page, 6 * 60); await page.evaluate(() => pendWarnCheck()); await W(page, 200);
      const ban = await banFull(page), q = await page.evaluate(eid => typeof PEND_QUIET !== 'undefined' && PEND_QUIET.has(eid), eid);
      check(vn + ' W2 reads failing with a network error: never quiet (stage 2)', !q && ban.stage === '2' && ban.bad, { q, ban });
      await unFailP(page); await beh(page, {}); await setOff(page, 0);
    }

    // ===================== S1: a new cause is not silenced by the old-format line of the first cause =====================
    await reset4(page);
    { const K = P + 's1k', C1 = P + 's1a', C2 = P + 's1b', old = 'immkept_' + K, nNew = 'immkept_' + K + '_' + C2;
      await putLine(page, old, { keptId: K, causeId: C1 });
      await failPath(page, '^notifications/immkept_' + K + '$', PERM);
      const p = { status: 'closed', closedBy: 'Jordan Cole', closedById: 'u_tech1', closedAt: new Date().toISOString() };
      const r2 = await page.evaluate(([K, C2, p]) => hzrImmKeptTell(K, { id: C2 }, p, 'j2', { jobId: 'j2' }, true), [K, C2, p]);
      const s2 = await page.evaluate(n => { const s = NOTE_RETRY.get(n); return s ? { n: s.n, softTold: !!s.softTold, refused: !!s.refused } : null; }, nNew);
      const t2 = await toastHas(page, `^Managers' notice for report ${K} not sent yet`);
      check(vn + ' S1 new cause, old-record read refused, old-format line of the FIRST cause waiting → NOT silenced (retry state + one "not sent yet — call them now" toast)', r2 === false && s2 && s2.n === 1 && s2.softTold && !s2.refused && t2 === 1, { r2, s2, t2 });
      await page.evaluate(() => { window.__toastLog = []; });
      const r1 = await page.evaluate(([K, C1, p]) => hzrImmKeptTell(K, { id: C1 }, p, 'j2', { jobId: 'j2' }, true), [K, C1, p]);
      const so = await page.evaluate(n => NOTE_RETRY.get(n) || null, old), stOld = await lineSt(page, old);
      const s1 = await page.evaluate(n => { const s = NOTE_RETRY.get(n); return s ? { softTold: !!s.softTold, refused: !!s.refused } : null; }, 'immkept_' + K + '_' + C1);
      const t1 = await page.evaluate(() => window.__toastLog.filter(m => /could not be sent|not sent yet/.test(m)).length);
      check(vn + ' S1 ... the first cause (covered by the old-format line): still silent, line kept, old line\'s retry state untouched', r1 === false && t1 === 0 && stOld.held && !stOld.nRefused && !so && s1 && !s1.softTold && !s1.refused, { r1, t1, stOld, so, s1 });
      await unFailP(page);
    }

    // ===================== S2 + S3: D12 send first (online), then tell; offline unchanged; device wording =====================
    await reset4(page);
    { const base = 'cohigh_j4_' + P + 's2';
      await page.evaluate(base => { const its = d12Items(base, 'SAFETY: high flue CO on JOB-1004 (r2g s2).', jobById('j4'), { byId: 'u_tech1' }).map(it => Object.assign(it, { at: new Date(Date.now() - 31 * 60e3).toISOString() })); d12Store(its); }, base);
      await page.evaluate(() => d12Flush()); await W(page, 200);
      const q = await page.evaluate(base => d12Load().filter(x => x.nid.startsWith(base)).length, base), ids = await nIds(page, '^' + base), t = await toastHas(page, 'not sent yet');
      check(vn + ' S2 online: a 31-minute-old queued notice sent on this flush → NO "not sent yet" toast', q === 0 && ids.length >= 2 && t === 0, { q, ids, t });
      const base2 = 'leakskip_j4_' + P + 's2b';
      await beh(page, { ['^notifications/' + base2 + '__']: { setErr: UNAV } });
      await page.evaluate(base2 => { const its = d12Items(base2, 'SAFETY: leak test SKIPPED on JOB-1004 (r2g s2b).', jobById('j4'), { byId: 'u_tech1' }).map(it => Object.assign(it, { at: new Date(Date.now() - 31 * 60e3).toISOString() })); d12Store(its); }, base2);
      await page.evaluate(() => d12Flush()); await W(page, 200);
      const t2 = await toastHas(page, '^A safety notice from this device to the office was not sent yet — it will be tried again\\. Call them now: SAFETY: leak test SKIPPED on JOB-1004 \\(r2g s2b\\)');
      const tries2 = await page.evaluate(base2 => window.__cnt, base2);
      const triedFirst = Object.keys(tries2).some(k => k.startsWith('notifications/' + base2) && /:(get|set)$/.test(k));
      check(vn + ' S2/S3 online: still unsent after the send loop → ONE toast, device wording "A safety notice from this device to the office was not sent yet — … Call them now: <text>"', t2 === 1 && triedFirst, { t2, triedFirst });
      await beh(page, {}); await page.evaluate(() => { lsSet(D12_KEY(), '[]'); D12_TOLD.clear(); window.__toastLog = []; });
      const base3 = 'leftunsafe_j4_' + P + 's2c';
      await page.evaluate(base3 => { const its = d12Items(base3, 'SAFETY: JOB-1004 left unsafe (r2g s2c).', jobById('j4'), { byId: 'u_tech1' }).map(it => Object.assign(it, { at: new Date(Date.now() - 31 * 60e3).toISOString() })); d12Store(its); }, base3);
      await setNet(page, true);
      await page.evaluate(() => { window.__cnt = {}; }); await page.evaluate(() => d12Flush()); await W(page, 100);
      const t3 = await toastHas(page, '^A safety notice from this device to the office was not sent yet.*left unsafe \\(r2g s2c\\)'), c3 = await page.evaluate(() => Object.keys(window.__cnt).filter(k => k.startsWith('notifications/')).length);
      check(vn + ' S2 offline: told at once (before any send), nothing sent', t3 === 1 && c3 === 0, { t3, c3 });
      await setNet(page, false); await page.evaluate(() => d12Flush()); await W(page, 100);
      await page.evaluate(() => lsSet(D12_KEY(), '[]'));
    }

    // ===================== S4: overdue wording; hard-refused overdue toast once =====================
    await reset4(page);
    { await asUser(page, 'u_owner');
      const hz = P + 'od4';
      await page.evaluate(hz => { S.hazards.push({ id: hz, jobId: 'j2', equipmentId: 'e4', customerId: 'c4', hazardLevel: 'not_immediate', description: 'overdue r2g', status: 'open', by: 'Jordan Cole', byId: 'u_tech1', at: new Date(Date.now() - 20 * 864e5).toISOString(), writtenNoticeDueAt: new Date(Date.now() - 864e5).toISOString() }); }, hz);
      await beh(page, { ['^notifications/overdue_' + hz + '__']: { setErr: PERM } });
      await page.evaluate(() => d12OverdueCheck()); await W(page, 200);
      const n = await page.evaluate(hz => d12Items('overdue_' + hz, 'x', jobById('j2'), {}).length, hz);
      for (const s of [31, 200, 900, 40 * 60]){ await setOff(page, s); await page.evaluate(() => d12OverdueCheck()); await W(page, 50); }
      const t1 = await toastHas(page, '^Overdue-notice alert to the managers could not be sent — the server refused it — tell the managers directly\\. The alert: SAFETY: the written notice for the red tag on ' + ci.ref.replace(/[-]/g, '\\-') + ' is OVERDUE');
      const t2 = await toastHas(page, 'Overdue-notice alert'), tn = await toastHas(page, 'not sent yet');
      check(vn + ' S4 overdue notice truly refused (real code) on an office device: ONE "could not be sent — the server refused it — tell the managers directly" toast per red tag (' + n + ' recipients), never repeated, no "not sent yet"', n >= 2 && t1 === 1 && t2 === 1 && tn === 0, { n, t1, t2, tn });
      // soft: the new wording
      const hz2 = P + 'od5';
      await page.evaluate(hz2 => { window.__toastLog = []; S.hazards.push({ id: hz2, jobId: 'j3', equipmentId: 'e4', customerId: 'c4', hazardLevel: 'not_immediate', description: 'overdue r2g soft', status: 'open', by: 'Jordan Cole', byId: 'u_tech1', at: new Date(Date.now() - 20 * 864e5).toISOString(), writtenNoticeDueAt: new Date(Date.now() - 864e5).toISOString() }); }, hz2);
      await beh(page, { ['^notifications/overdue_' + hz + '__']: { setErr: PERM }, ['^notifications/overdue_' + hz2 + '__']: { setErr: { message: 'HTTP 503 Service Unavailable' } } });
      await page.evaluate(() => d12OverdueCheck()); await W(page, 200);
      const t3 = await toastHas(page, '^Overdue-notice alert to the managers not sent yet — it will be tried again\\. The alert: SAFETY: the written notice'), t4 = await toastHas(page, 'Safety notice to the office|from this device');
      check(vn + ' S4 overdue notice not sent yet (soft): "Overdue-notice alert to the managers not sent yet — it will be tried again." (once)', t3 === 1 && t4 === 0, { t3, t4 });
      await beh(page, {}); await setOff(page, 0);
      await page.evaluate(([hz, hz2]) => { S.hazards = S.hazards.filter(h => h.id !== hz && h.id !== hz2); }, [hz, hz2]);
      await asUser(page, 'u_tech1');
    }

    // ===================== Reset clears the new sets =====================
    { const r = await page.evaluate(async () => { if (typeof PEND_QUIET === 'undefined') return { missing: true }; PEND_OFFICE_FAIL.add('immkept_x'); PEND_QUIET.add('immkept_x');
        const orig = confirmBox; confirmBox = async () => true; try{ await resetExampleData(); } finally{ confirmBox = orig; }
        return { f: PEND_OFFICE_FAIL.size, q: PEND_QUIET.size }; });
      check(vn + ' Reset example data clears PEND_OFFICE_FAIL and PEND_QUIET', r.f === 0 && r.q === 0, r);
    }

    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
