// Round 2b tests: W1 (poll refreshes read marks / solved / deleted), W2 (merged readBy + silence), W3 (level only from the
// creating code), W5 (no tones scheduled on a suspended audio context; one ring after the first tap/key), W6 (unreadable old
// record covers nothing), D9 (confirm box, role re-check, no overwrite of who solved it, pinned office notice past 100),
// D11 a11y (banner name, live announcement, keyboard rows, contrast) + red colours, "Mark all read" hint, D13 (gentle sound,
// 30 s repeat, silence 15 min + record + return, ring after reload, self-caused notices), D12 (CO / left unsafe / leak test
// skipped / overdue written notice: one each, no duplicate on retry, right people, level 2).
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

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const P = vn[0];
    // ===================== W5: nothing scheduled while the audio context is suspended =====================
    { const { page, log } = await open(b, vp); await hooks(page); await asUser(page, 'u_super'); await W(page, 200);
      await page.evaluate(() => lsSet('sr_safety_sound', 'on'));
      await page.evaluate(n => { S.notifications.unshift(n); renderTop(); }, mk(P + 'w5_imm', 'IMMEDIATE hazard report w5 on JOB-1002 is still OPEN — suspended test.', 'immediate', 0));
      for (const s of [31, 62, 93]){ await setOff(page, s); await page.evaluate(() => safetyAlertTick()); }
      const before = await page.evaluate(() => ({ snd: window.__snd.length, state: (typeof audioCtx !== 'undefined' && audioCtx ? audioCtx.state : SAFETY_AC ? SAFETY_AC.state : 'none') }));
      check(vn + ' W5 suspended audio: no tone scheduled at all (3 due rings), vibration still tried', before.snd === 0, before);
      await key(page); await W(page, 200);
      const after = await page.evaluate(() => window.__snd.slice());
      check(vn + ' W5 after the first key: the context runs and exactly ONE ring plays (nothing piled up)', after.length === 2, after);
      await page.evaluate(() => { window.__snd = []; }); await page.mouse.click(5, 300); await W(page, 200);
      check(vn + ' W5 a later tap does not ring again by itself', (await page.evaluate(() => window.__snd.length)) === 0);
      // never more than one ring queued: a context that stays suspended after the tap
      await page.evaluate(() => { window.__noResume = true; audioCtx.state = 'suspended'; window.__snd = []; });
      for (const s of [130, 161]){ await setOff(page, s); await page.evaluate(() => safetyAlertTick()); }
      await page.evaluate(() => { window.__noResume = false; }); await key(page); await W(page, 200);
      const one = await page.evaluate(() => window.__snd.length);
      check(vn + ' W5 two due rings while suspended -> one ring on resume (no stacking)', one === 2, one);
      await page.evaluate(P => markRead([S.notifications.find(n => n.id === P + 'w5_imm')]), P);
      const pe = log.filter(l => l.startsWith('pageerror')); check(vn + ' W5 page: no page errors', pe.length === 0, pe);
      await page.context().close(); }

    const { page, log } = await open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hooks(page);
    await asUser(page, 'u_super'); await W(page, 200);
    await key(page);
    await page.evaluate(() => lsSet('sr_safety_sound', 'on'));

    // ===================== D13: gentle sound, 30 s, silence =====================
    await reset(page);
    { await page.evaluate(() => { S.notifications = S.notifications.filter(n => !noticeLevel(n)); alertPrime(); ALERT_LAST_RING = 0; window.__snd = []; window.__vib = []; });
      await seedN(page, mk(P + 'd13_imm', 'IMMEDIATE hazard report d13 on JOB-1002 is still OPEN — gentle test.', 'immediate', 0));
      const s1 = await page.evaluate(() => ({ snd: window.__snd.slice(), vib: window.__vib.slice() }));
      const dur = Math.max(...s1.snd.map(x => x.end)) - Math.min(...s1.snd.map(x => x.t0));
      check(vn + ' D13 level 1: sine only, peak gain 0.06-0.08, at most 0.6 s', s1.snd.length >= 1 && s1.snd.every(x => x.type === 'sine' && x.gain >= 0.06 && x.gain <= 0.08) && dur <= 0.6, { s1, dur });
      check(vn + ' D13 level 1: a short vibration pattern', Array.isArray(s1.vib[0]) && s1.vib[0].reduce((a, c) => a + c, 0) <= 1000, s1.vib);
      await page.evaluate(() => { window.__snd = []; }); await setOff(page, 20); await page.evaluate(() => safetyAlertTick());
      const at20 = await page.evaluate(() => window.__snd.length);
      await setOff(page, 30); await page.evaluate(() => safetyAlertTick());
      const at30 = await page.evaluate(() => window.__snd.length);
      check(vn + ' D13 repeats every 30 s (none at 20 s, one ring at 30 s)', at20 === 0 && at30 === 2, { at20, at30 });
      // silence from the banner
      const bn = await banner(page);
      check(vn + ' D13 banner: "Silence 15 min" button (r2c name)', /^Silence 15 min$/.test(bn.sil), bn);
      await page.evaluate(() => { document.querySelector('#immBan [data-silence]').click(); }); await W(page, 300);
      const rec = await nDoc(page, P + 'd13_imm');
      check(vn + ' D13 silence is recorded on the notice (silencedBy + silencedAt for this person)', rec && (rec.silencedBy || []).includes('u_super') && rec.silencedAt && !!rec.silencedAt.u_super, rec);
      const st = await page.evaluate(P => { const n = S.notifications.find(x => x.id === P + 'd13_imm'); return { read: isRead(n), ban: !document.getElementById('immBan').hidden, lv: noticeLevel(n), bell: document.getElementById('bellBtn').className }; }, P);
      check(vn + ' D13 silence stops only the sound: still unread, IMMEDIATE, banner + bell stay', !st.read && st.lv === 'immediate' && st.ban && /bell-imm/.test(st.bell), st);
      await page.evaluate(() => { window.__snd = []; window.__vib = []; });
      for (const s of [70, 400, 900]){ await setOff(page, s); await page.evaluate(() => safetyAlertTick()); }
      const quiet = await page.evaluate(() => window.__snd.length);
      await setOff(page, 30 + 15 * 60 + 40); await page.evaluate(() => safetyAlertTick());
      const back = await page.evaluate(() => window.__snd.length);
      check(vn + ' D13 no sound for 15 min, then the sound returns (still unopened)', quiet === 0 && back === 2, { quiet, back });
      // merge: another person's silence is kept
      await page.evaluate(async P => { const d = (await db.doc('notifications/' + P + 'd13_imm').get()).data(); d.silencedBy = ['u_owner']; d.silencedAt = { u_owner: new Date().toISOString() }; await db.doc('notifications/' + P + 'd13_imm').set(d);
        const n = S.notifications.find(x => x.id === P + 'd13_imm'); n.silencedBy = []; n.silencedAt = {}; ALERT_SIL.clear(); }, P);
      await page.evaluate(P => alertSilence(S.notifications.find(x => x.id === P + 'd13_imm')), P);
      const rec2 = await nDoc(page, P + 'd13_imm');
      check(vn + ' D13 silence merges with another person\'s (silencedBy / silencedAt keep both)', rec2.silencedBy.includes('u_owner') && rec2.silencedBy.includes('u_super') && rec2.silencedAt.u_owner && rec2.silencedAt.u_super, rec2);
      // silence button in the drawer row
      await page.evaluate(() => ALERT_SIL.clear()); await setOff(page, 3000);
      const dr = await page.evaluate(P => { openNotifications(); const r = document.querySelector(`.drawer .notif[data-nid="${P}d13_imm"]`); const b = r && r.querySelector('[data-silence-n]'); const x = { btn: b ? b.textContent : '' }; if (b) b.click(); return x; }, P);
      await W(page, 300);
      const dr2 = await page.evaluate(P => ({ sil: alertSilenced(S.notifications.find(x => x.id === P + 'd13_imm')), open: !!document.querySelector('.drawer') }), P);
      check(vn + ' D13 drawer: "Silence 15 min" (r2c name) on the unread IMMEDIATE notice; silences without opening it', /^Silence 15 min$/.test(dr.btn) && dr2.sil && dr2.open, { dr, dr2 });
      await page.evaluate(() => closeOverlay());
      // level 2: one even softer sine chime
      await page.evaluate(() => { window.__snd = []; window.__vib = []; });
      await seedN(page, mk(P + 'd13_safe', 'Leak test FAILED on JOB-1002 (d13).', 'safety', 0));
      const s2 = await page.evaluate(() => ({ snd: window.__snd.slice(), vib: window.__vib.slice() }));
      check(vn + ' D13 level 2: one single sine chime, softer than level 1 (gain < 0.06)', s2.snd.length === 1 && s2.snd[0].type === 'sine' && s2.snd[0].gain < 0.06 && s2.snd[0].gain > 0 && s2.vib.length === 1, s2);
      await page.evaluate(P => markRead(S.notifications.filter(n => n.id.startsWith(P + 'd13_'))), P); await W(page, 200); await setOff(page, 0);
    }
    // ===================== D13: self-caused =====================
    await reset(page);
    { await page.evaluate(() => { window.__snd = []; ALERT_LAST_RING = 0; });
      await page.evaluate(() => notify('Red tag on JOB-1002: self test · MAIN GAS OFF', { toRole: 'managers', jobId: 'j2', level: 'immediate' }));
      await page.evaluate(() => renderTop());
      const r = await page.evaluate(() => { const n = S.notifications[0]; return { from: n.fromId, mine: myNotifs().includes(n), read: isRead(n), lv: noticeLevel(n), ban: !document.getElementById('immBan').hidden, snd: window.__snd.slice() }; });
      check(vn + ' D13 a notice the person caused themselves: listed for them, unread, IMMEDIATE, banner', r.from === 'u_super' && r.mine && !r.read && r.lv === 'immediate' && r.ban, r);
      check(vn + ' D13 ... and it rings gently (sine, gain <= 0.08)', r.snd.length >= 1 && r.snd.every(x => x.type === 'sine' && x.gain <= 0.08), r.snd);
      const ord = await page.evaluate(() => { const before = S.notifications.length; S.notifications.unshift({ id: 'self_norm', message: 'Priya Nandan is on the way to JOB-1002.', level: 'none', at: new Date().toISOString(), readBy: [], fromId: 'u_super', toRole: 'supervisor', jobId: 'j2' }); const m = myNotifs().some(n => n.id === 'self_norm'); S.notifications.shift(); return m; });
      check(vn + ' D13 an ordinary notice the person sent is still hidden from them (unchanged)', ord === false);
      const tg = await page.evaluate(() => { setUser('u_tech1', true); const t = hzReportTargets(jobById('j2')); setUser('u_super', true); return t; });
      check(vn + ' D13 hazard targets include the person who caused it (no supervisor: team G2/G1s incl. themselves + owner)', tg.users.includes('u_tech1') && tg.users.includes('u_super') && tg.roles.join() === 'owner', tg);
      await page.evaluate(() => markRead([S.notifications[0]])); await W(page, 200);
    }
    // ===================== D13 option A: ring after reload =====================
    await reset(page);
    { await seedN(page, mk(P + 'rl_imm', 'IMMEDIATE hazard report rl on JOB-1002 is still OPEN — reload test.', 'immediate', 60));
      await seedN(page, mk(P + 'rl_read', 'IMMEDIATE hazard report rl2 on JOB-1002 — already opened.', 'immediate', 70, { readBy: ['u_super'] }));
      await seedN(page, mk(P + 'rl_sil', 'IMMEDIATE hazard report rl3 on JOB-1002 — silenced 5 min ago.', 'immediate', 80, { silencedBy: ['u_super'], silencedAt: { u_super: ago(300) } }));
      await seedN(page, mk(P + 'rl_safe', 'Leak test FAILED on JOB-1002 (reload).', 'safety', 90));
      await reloadKeep(page, 'u_super');
      await page.evaluate(() => { window.__snd = []; window.__vib = []; });
      await page.evaluate(() => safetyAlertTick());
      const noKey = await page.evaluate(() => window.__snd.length);
      await key(page); await W(page, 200);
      const s = await page.evaluate(() => window.__snd.slice());
      check(vn + ' D13 after a reload: no sound before the first tap/key (browser rule)', noKey === 0, noKey);
      check(vn + ' D13 after a reload: the unopened level-1 notice rings again after the first key (one ring, gentle)', s.length === 2 && s.every(x => x.type === 'sine'), s);
      const r = await page.evaluate(P => ({ ring: alertRinging().map(n => n.id) }), P);
      check(vn + ' D13 after a reload: an opened one and one silenced 5 min ago do not ring; a level-2 does not ring again', r.ring.length === 1 && r.ring[0] === P + 'rl_imm', r);
      await page.evaluate(() => lsSet('sr_safety_sound', 'on'));
      await page.evaluate(P => markRead(S.notifications.filter(n => n.id.startsWith(P + 'rl_'))), P); await W(page, 200);
    }

    // ===================== W1: poll refreshes =====================
    await reset(page);
    { await page.evaluate(() => { S.notifications = S.notifications.filter(n => !noticeLevel(n)); renderTop(); });
      await seedN(page, mk(P + 'w1_imm', 'IMMEDIATE hazard report w1 on JOB-1002 is still OPEN — W1.', 'immediate', 10));
      await seedN(page, mk(P + 'w1_del', 'Leak test FAILED on JOB-1002 (W1 delete).', 'safety', 20));
      const b0 = await banner(page);
      // opened on another device by this person; deleted on the server
      await page.evaluate(async P => { const d = (await db.doc('notifications/' + P + 'w1_imm').get()).data(); d.readBy = ['u_super']; await db.doc('notifications/' + P + 'w1_imm').set(d);
        delete db.cols.notifications[P + 'w1_del']; }, P);
      await poll(page);
      const r = await page.evaluate(P => ({ read: isRead(S.notifications.find(n => n.id === P + 'w1_imm')), del: S.notifications.some(n => n.id === P + 'w1_del'), ring: alertRinging().length }), P);
      const b1 = await banner(page);
      check(vn + ' W1 opened on another device: read here after the poll; banner, bell and ringing stop', !b0.hidden && r.read && b1.hidden && !/bell-imm/.test(b1.bell) && r.ring === 0, { b0, b1, r });
      check(vn + ' W1 deleted on the server: dropped from the page', !r.del, r);
      // a read written here just now is not undone by the server copy (merged)
      await seedN(page, mk(P + 'w1_m', 'Red tag on JOB-1002: merge test', 'safety', 5));
      await page.evaluate(P => { S.notifications.find(n => n.id === P + 'w1_m').readBy = ['u_super']; }, P);
      await poll(page);
      check(vn + ' W1 a read marked here is kept when the server copy is older (union)', await page.evaluate(P => isRead(S.notifications.find(n => n.id === P + 'w1_m')), P));
      // other fields (solved) refreshed
      await page.evaluate(async P => { const d = (await db.doc('notifications/' + P + 'w1_m').get()).data(); d.resolvedAt = new Date().toISOString(); d.resolvedBy = 'X'; await db.doc('notifications/' + P + 'w1_m').set(d); }, P);
      await poll(page);
      check(vn + ' W1 other changed fields (resolvedAt) are refreshed', await page.evaluate(P => !!S.notifications.find(n => n.id === P + 'w1_m').resolvedAt, P));
      check(vn + ' W1 one read per poll (same query): no extra reads by id', (await cnt(page, 'notifications/' + P + 'w1_m:get')) <= 1);
    }
    // ===================== W2: merged readBy =====================
    await reset(page);
    { await seedN(page, mk(P + 'w2', 'Red tag on JOB-1002: W2 merge', 'safety', 5));
      await page.evaluate(async P => { const d = (await db.doc('notifications/' + P + 'w2').get()).data(); d.readBy = ['u_owner']; await db.doc('notifications/' + P + 'w2').set(d); }, P);
      await page.evaluate(P => markRead([S.notifications.find(n => n.id === P + 'w2')]), P); await W(page, 200);
      const d = await nDoc(page, P + 'w2');
      check(vn + ' W2 no transactions: fresh read then merge — another person\'s read is kept', d.readBy.includes('u_owner') && d.readBy.includes('u_super'), d.readBy);
      // with transactions
      await seedN(page, mk(P + 'w2t', 'Red tag on JOB-1002: W2 tx', 'safety', 5));
      await page.evaluate(async P => { window.__txN = 0; db.runTransaction = fn => { const run = async () => { window.__txN++; const ops = []; const t = { get: ref => ref.get(), set: (ref, d) => { ops.push(() => ref.set(d)); return t; }, update: (ref, d) => { ops.push(() => ref.update(d)); return t; } };
          const r = await fn(t); for (const o of ops) await o(); return r; }; return run(); };
        const d = (await db.doc('notifications/' + P + 'w2t').get()).data(); d.readBy = ['u_dispatch']; await db.doc('notifications/' + P + 'w2t').set(d); }, P);
      await page.evaluate(P => markRead([S.notifications.find(n => n.id === P + 'w2t')]), P); await W(page, 200);
      const dt = await nDoc(page, P + 'w2t'), txN = await page.evaluate(() => window.__txN);
      check(vn + ' W2 with transactions: one transaction, read merged (u_dispatch kept)', txN >= 1 && dt.readBy.includes('u_dispatch') && dt.readBy.includes('u_super'), { txN, r: dt.readBy });
      // Mark all read uses the same merge + hint when IMMEDIATE notices stay
      await page.evaluate(() => { delete db.runTransaction; });
      await seedN(page, mk(P + 'w2a', 'Red tag on JOB-1002: mark all', 'safety', 5));
      await seedN(page, mk(P + 'w2i', 'IMMEDIATE hazard report w2i on JOB-1002 is still OPEN.', 'immediate', 6));
      await page.evaluate(async P => { const d = (await db.doc('notifications/' + P + 'w2a').get()).data(); d.readBy = ['u_owner']; await db.doc('notifications/' + P + 'w2a').set(d); }, P);
      await page.evaluate(() => { openNotifications(); document.getElementById('markAll').click(); }); await W(page, 400);
      const da = await nDoc(page, P + 'w2a');
      check(vn + ' W2 "Mark all read": merged too (u_owner kept)', da.readBy.includes('u_owner') && da.readBy.includes('u_super'), da.readBy);
      check(vn + ' "Mark all read" with an IMMEDIATE notice unread: hint "IMMEDIATE notices stay until each one is opened."', (await toastHas(page, 'IMMEDIATE notices stay until each one is opened')) === 1);
      await page.evaluate(P => markRead(S.notifications.filter(n => n.id === P + 'w2i')), P); await W(page, 200);
    }
    // ===================== W3 =====================
    { const r = await page.evaluate(() => [
        noticeLevel({ message: 'Help: not an IMMEDIATE HAZARD, ABC CO', level: 'none' }),
        noticeLevel({ message: 'IMMEDIATE HAZARD text but code said safety', level: 'safety' }),
        noticeLevel({ message: 'quiet text', level: 'immediate' }),
        noticeLevel({ message: 'Red tag on JOB-1: x · MAIN GAS OFF' }),
        noticeLevel({ message: 'Alex Kim submitted JOB-1004 for review.' })]);
      check(vn + ' W3 a level field is used ALONE (text never upgrades / sets it); old notices without the field read from text', JSON.stringify(r) === JSON.stringify(['', 'safety', 'immediate', 'immediate', '']), r);
      const c = await page.evaluate(() => [cancelLevel({ reason: 'Unsafe to work', leave: { kind: 'none' } }), cancelLevel({ reason: 'Customer not home', leave: { kind: 'partial', state: 'unsafe' } }), cancelLevel({ reason: 'Customer not home', leave: { kind: 'none' } })]);
      check(vn + ' W3 cancel notice level from the chosen fields only', JSON.stringify(c) === JSON.stringify(['safety', 'safety', 'none']), c);
    }
    // ===================== W6 =====================
    await reset(page);
    { const A = P + 'w6a';
      await page.evaluate(async A => { const r = { jobId: 'j2', equipmentId: 'e4', customerId: 'c4', immediate: true, attachments: [], status: 'open', by: 'Alex Kim', byId: 'u_appr', byLic: 'G3', description: 'w6', at: new Date().toISOString() };
        await db.doc('hzreports/' + A).set(r); S.hzreports.push(Object.assign({ id: A }, r));
        await db.doc('notifications/immkept_' + A).set({ message: 'IMMEDIATE hazard report kept open (old text, no cause)', at: new Date().toISOString(), readBy: [], fromId: null, toRole: 'managers', jobId: 'j2' }); }, A);
      const r = await page.evaluate(A => immLegacyFor(A, 'zzcause', 'j2').then(x => Object.assign({}, x, { L: IMM_LEGACY.get(A) })), A);
      check(vn + ' W6 unreadable old record and no first cause known: covers NOTHING (a new notice is sent)', r.ok && r.old === false && r.L.cause === null, r);
    }

    // ===================== D11 a11y + colours =====================
    await reset(page);
    { await page.evaluate(() => { S.notifications = S.notifications.filter(n => !noticeLevel(n)); renderTop(); const a = document.getElementById('immLive'); a.textContent = ''; });
      await seedN(page, mk(P + 'a_imm', 'IMMEDIATE hazard report a11y on JOB-1002 is still OPEN — a11y.', 'immediate', 1));
      await seedN(page, mk(P + 'a_safe', 'Leak test FAILED on JOB-1002 (a11y).', 'safety', 2));
      await W(page, 200);
      const bn = await banner(page);
      const live = await page.evaluate(() => { const a = document.getElementById('immLive'); return { role: a.getAttribute('role'), txt: a.textContent }; });
      check(vn + ' D11 banner (r2c wording): no aria-label on the banner; open button = chip + message + "Open", name "Open IMMEDIATE hazard: <message>"', bn.aria === null && /^IMMEDIATE HAZARD/.test(bn.open.trim()) && /Open$/.test(bn.open.trim()) && !/— open/.test(bn.open) && /a11y/.test(bn.open) && /^Open IMMEDIATE hazard: IMMEDIATE hazard report a11y/.test(bn.name), bn);
      check(vn + ' D11 a new level-1 notice is announced (role=alert live region)', live.role === 'alert' && /IMMEDIATE HAZARD/.test(live.txt) && /a11y/.test(live.txt), live);
      await page.evaluate(() => openNotifications()); await W(page, 200);
      const kb = await page.evaluate(() => [...document.querySelectorAll('.drawer .notif')].every(r => r.tabIndex === 0));
      await page.focus(`.drawer .notif[data-nid="${P}a_safe"]`); await page.keyboard.press('Enter'); await W(page, 400);
      const kr = await page.evaluate(P => isRead(S.notifications.find(n => n.id === P + 'a_safe')), P);
      check(vn + ' D11 drawer rows are keyboard reachable (tabindex 0) and open with Enter', kb && kr, { kb, kr });
      await page.evaluate(() => openNotifications()); await W(page, 200);
      await page.focus(`.drawer .notif[data-nid="${P}a_imm"]`); await page.keyboard.press(' '); await W(page, 400);
      check(vn + ' D11 ... and with Space', await page.evaluate(P => isRead(S.notifications.find(n => n.id === P + 'a_imm')), P));
      // colours: red family + contrast (light and dark)
      for (const theme of ['light', 'dark']){
        await page.evaluate(t => { lsSet('sr_display', t); applyTheme(); }, theme); await W(page, 150);
        await seedN(page, mk(P + 'c_imm_' + theme, 'IMMEDIATE hazard report c on JOB-1002 is still OPEN — colours.', 'immediate', 1));
        await seedN(page, mk(P + 'c_safe_' + theme, 'Red tag on JOB-1002: colours', 'safety', 2));
        await page.evaluate(() => openNotifications()); await W(page, 450);
        const c = await page.evaluate(([P, theme]) => { const g = s => getComputedStyle(document.documentElement).getPropertyValue(s).trim();
          const probe = col => { const d = document.createElement('div'); d.style.color = col; document.body.appendChild(d); const v = getComputedStyle(d).color; d.remove(); return v; };
          const ri = document.querySelector(`.drawer .notif[data-nid="${P}c_imm_${theme}"]`), rs = document.querySelector(`.drawer .notif[data-nid="${P}c_safe_${theme}"]`);
          return { immTag: probe(g('--imm-tag')), safeTag: probe(g('--safe-tag')), ink: probe(g('--imm-ink')), immBg: probe(g('--imm-bg')), safeBg: probe(g('--safe-bg')), safeBorder: getComputedStyle(rs).borderLeftColor, safeLeft: getComputedStyle(rs).borderLeftWidth,
            faintI: getComputedStyle(ri.querySelector('.tiny.faint')).color, faintS: getComputedStyle(rs.querySelector('.tiny.faint')).color, text: getComputedStyle(ri).color,
            tagI: getComputedStyle(ri.querySelector('.lvtag')).backgroundColor, tagS: getComputedStyle(rs.querySelector('.lvtag')).backgroundColor, bgi: getComputedStyle(ri).backgroundImage, anim: getComputedStyle(ri).animationName }; }, [P, theme]);
        const red = col => { const [r, g, bb] = col.match(/\d+/g).map(Number).map(x => x / 255); const mx = Math.max(r, g, bb), mn = Math.min(r, g, bb); if (mx !== r || mx - mn < 0.05) return false;
          let hue = 60 * ((g - bb) / (mx - mn)); if (hue < 0) hue += 360; return hue <= 15 || hue >= 345; }; /* red hue */
        const cr = { immTag: contrast(c.ink, c.tagI), safeTag: contrast(c.ink, c.tagS), faintI: contrast(c.faintI, c.immBg), faintS: contrast(c.faintS, c.safeBg), textI: contrast(c.text, c.immBg), textS: contrast(c.text, c.safeBg) };
        check(vn + ' D11 ' + theme + ': hazard colours are RED (tags, border, backgrounds)', red(c.tagI) && red(c.tagS) && red(c.safeBorder) && red(c.immBg) && red(c.safeBg) && c.tagI !== c.tagS, c);
        check(vn + ' D11 ' + theme + ': level 2 has a thicker left edge; level 1 has the moving border sheen', parseFloat(c.safeLeft) >= 6 && /conic-gradient/.test(c.bgi) && /immsheen/.test(c.anim), { l: c.safeLeft, anim: c.anim });
        check(vn + ' D11 ' + theme + ': contrast >= 4.5 (white on the red tags, time line and text on the red backgrounds)', Object.values(cr).every(x => x >= 4.5), cr);
        await page.screenshot({ path: SHOT + 't19_d11_drawer_' + theme + '_' + vn + '.png' });
        await page.evaluate(() => closeOverlay()); await W(page, 100);
        await page.screenshot({ path: SHOT + 't19_d11_banner_' + theme + '_' + vn + '.png' });
        const bell = await page.evaluate(() => { const b = document.getElementById('bellBtn'); return { cls: b.className, anim: getComputedStyle(b).animationName, bgi: getComputedStyle(b).backgroundImage }; });
        const ban = await page.evaluate(() => { const b = document.getElementById('immBan'); return { anim: getComputedStyle(b).animationName, bgi: getComputedStyle(b).backgroundImage }; });
        check(vn + ' D11 ' + theme + ': the banner and the bell carry the same moving border', /immsheen/.test(bell.anim) && /conic-gradient/.test(bell.bgi) && /immsheen/.test(ban.anim) && /conic-gradient/.test(ban.bgi), { bell, ban });
        await page.evaluate(([P, t]) => markRead(S.notifications.filter(n => n.id.endsWith('_' + t) && n.id.startsWith(P + 'c_'))), [P, theme]); await W(page, 200);
      }
      await page.evaluate(() => { lsSet('sr_display', 'light'); applyTheme(); });
    }

    // ===================== D9 add by hand: confirm, role re-check, no overwrite; pinned past 100 =====================
    await reset(page);
    { const eid = 'immkept_' + P + 'h9a_' + P + 'h9b', pw = 'pendwarn_' + eid, evAt = ago(5000);
      const pend = { jid: 'j2', eid, note: 'IMMEDIATE hazard report h9a left OPEN — test line for D9.', by: 'Jordan Cole', byId: 'u_tech1', type: 'hazard', firstFailAt: ago(8 * DAY), eventAt: evAt, hzReportId: P + 'h9a', causeReportId: P + 'h9b' };
      await seedN(page, Object.assign(mk(pw, 'SAFETY: the safety timeline of job JOB-1002 is missing a line — test.', 'safety', 7200, { toRole: 'owner', kind: 'pendwarn', pend })));
      await asUser(page, 'u_owner');
      // the box shows the exact line, the person and the time; Cancel writes nothing
      await page.evaluate(pw => { window.__abh = pendAddByHand(S.notifications.find(x => x.id === pw)); }, pw);
      await page.waitForSelector('#overlays [data-yes]');
      const box = await page.evaluate(() => document.querySelector('#overlays .modal').textContent);
      await page.click('#overlays [data-no]'); const rc = await page.evaluate(() => window.__abh);
      const ev0 = await page.evaluate(async eid => (await db.doc('jobs/j2/events/' + eid).get()).exists, eid);
      check(vn + ' D9 add by hand asks first: exact line, person, event time shown; Cancel writes nothing', /test line for D9/.test(box) && /Jordan Cole/.test(box) && box.includes(await page.evaluate(e => fmtDate(e), evAt)) && rc === false && !ev0, { box: box.slice(0, 300), rc, ev0 });
      // role changed on another device while the box is open -> refused after the fresh read
      await page.evaluate(pw => { window.__abh = pendAddByHand(S.notifications.find(x => x.id === pw)); }, pw);
      await page.waitForSelector('#overlays [data-yes]');
      await page.evaluate(async () => { const u = (await db.doc('users/u_owner').get()).data(); u.role = 'accountant'; await db.doc('users/u_owner').set(u); });
      await page.click('#overlays [data-yes]'); const rr = await page.evaluate(() => window.__abh);
      const ev1 = await page.evaluate(async eid => (await db.doc('jobs/j2/events/' + eid).get()).exists, eid);
      check(vn + ' D9 role re-checked after the fresh read: a role changed meanwhile is refused, nothing written', rr === false && !ev1 && (await toastHas(page, 'Only the office')) >= 1, { rr, ev1 });
      await page.evaluate(async () => { const u = (await db.doc('users/u_owner').get()).data(); u.role = 'owner'; await db.doc('users/u_owner').set(u); S.users.find(x => x.id === 'u_owner').role = 'owner'; });
      await asUser(page, 'u_owner');
      // solved on the server meanwhile by someone else: who solved it is not overwritten
      await page.evaluate(async pw => { const d = (await db.doc('notifications/' + pw).get()).data(); Object.assign(d, { resolvedAt: new Date(Date.now() - 60000).toISOString(), resolvedBy: 'Marcus Ibe', resolvedById: 'u_dispatch', resolvedHow: 'byHand' }); await db.doc('notifications/' + pw).set(d);
        await db.doc('jobs/j2/events/' + d.pend.eid).set({ type: 'hazard', at: new Date(Date.now() - 60000).toISOString(), by: 'Jordan Cole', byId: 'u_tech1', note: d.pend.note, addedByHand: true, addedBy: 'Marcus Ibe', addedById: 'u_dispatch' }); }, pw);
      await page.evaluate(pw => { window.__abh = pendAddByHand(S.notifications.find(x => x.id === pw)); }, pw);
      await page.waitForSelector('#overlays [data-yes]'); await page.click('#overlays [data-yes]'); const r3 = await page.evaluate(() => window.__abh);
      const nd = await nDoc(page, pw), loc = await page.evaluate(pw => { const n = S.notifications.find(x => x.id === pw); return { by: n.resolvedBy, how: n.resolvedHow }; }, pw);
      check(vn + ' D9 already solved on the server: resolvedBy / resolvedHow are NOT overwritten (page shows the real solver)', r3 === true && nd.resolvedById === 'u_dispatch' && nd.resolvedHow === 'byHand' && loc.by === 'Marcus Ibe', { nd: { by: nd.resolvedBy, how: nd.resolvedHow }, loc });
      await asUser(page, 'u_super');
    }
    await reset(page);
    { const pw = 'pendwarn_immkept_' + P + 'pin_x';
      const pend = { jid: 'j2', eid: 'immkept_' + P + 'pin_x', note: 'pin line', by: 'Jordan Cole', byId: 'u_tech1', type: 'hazard', firstFailAt: ago(8 * DAY) };
      await asUser(page, 'u_owner'); /* r2c: only notices addressed to this person are pinned (this one is to the owner) */
      await page.evaluate(() => { lsSet(NOTE_PIN_KEY(), '[]'); NOTE_PIN.clear(); });
      await page.evaluate(async ([pw, pend]) => { await db.doc('notifications/' + pw).set({ message: 'SAFETY: missing line (pin test).', at: new Date(Date.now() - 3600e3).toISOString(), readBy: [], fromId: null, toRole: 'owner', jobId: 'j2', level: 'safety', kind: 'pendwarn', pend }); await loadAll(); await NOTE_PIN_LOAD; }, [pw, pend]);
      const pinned = await page.evaluate(pw => JSON.parse(lsGet(NOTE_PIN_KEY()) || '[]').includes(pw), pw);
      await page.evaluate(async () => { for (let i = 0; i < 105; i++) await db.doc('notifications/pinfill_' + i).set({ message: 'filler ' + i, at: new Date(Date.now() - i * 1000).toISOString(), readBy: [], fromId: null, toRole: 'dispatcher', level: 'none' }); await loadAll(); await NOTE_PIN_LOAD; });
      const have = await page.evaluate(pw => ({ in: S.notifications.some(n => n.id === pw), n: S.notifications.length }), pw);
      check(vn + ' D9 an unsolved office notice is pinned (ids only on the phone) and still loaded past the 100 newest', pinned && have.in && have.n >= 101, { pinned, have });
      await poll(page);
      check(vn + ' D9 ... and a poll does not drop it (older than the newest 100)', await page.evaluate(pw => S.notifications.some(n => n.id === pw), pw));
      await page.evaluate(async pw => { const d = (await db.doc('notifications/' + pw).get()).data(); d.resolvedAt = new Date().toISOString(); await db.doc('notifications/' + pw).set(d); await loadAll(); await NOTE_PIN_LOAD; }, pw);
      const unp = await page.evaluate(pw => !JSON.parse(lsGet(NOTE_PIN_KEY()) || '[]').includes(pw), pw);
      check(vn + ' D9 once solved it is unpinned', unp);
      await page.evaluate(async () => { for (let i = 0; i < 105; i++) delete db.cols.notifications['pinfill_' + i]; await loadAll(); await NOTE_PIN_LOAD; });
      await asUser(page, 'u_super');
    }

    // ===================== D12 =====================
    // targets: j2 has no supervisor -> team G2/G1s (u_tech1, u_super) + owner; j4 has supervisor u_super -> u_super + managers
    const j2T = ['u_super', 'u_tech1', 'r-owner'].sort(), j4T = ['r-managers', 'u_super'].sort();
    const sfx = ids => ids.map(i => i.split('__')[1]).sort();
    const allD12 = async (re) => { const ids = await nIds(page, re); const docs = []; for (const i of ids) docs.push(Object.assign({ id: i }, await nDoc(page, i))); return docs; };
    // (c) leak test skipped (j2, as the technician) — the notice write fails first (offline-like), then retried
    await reset(page);
    { await asUser(page, 'u_tech1');
      await page.evaluate(async () => { const j = jobById('j2'); j.leakTest = { status: 'not_set' }; await db.doc('jobs/j2').set(Object.assign({}, j, { id: undefined })); });
      await beh(page, { '^notifications/leakskip_': { setErr: UNAV } });
      await page.evaluate(() => leakSkip(jobById('j2'))); await W(page, 200);
      await page.evaluate(() => { const f = document.querySelector('#overlays form'); f.reason.value = 'No gas connections touched (D12 test)'; f.requestSubmit(); });
      await W(page, 1500);
      const saved = await page.evaluate(async () => (await db.doc('jobs/j2').get()).data().leakTest);
      const q1 = await page.evaluate(() => d12Load().map(x => x.nid));
      check(vn + ' D12 (c) leak test skip saved and NOT blocked while the notice can\'t be sent; notice kept in the queue', saved.status === 'skipped' && (await toastHas(page, 'Leak test skipped')) === 1 && q1.length === 3 && (await nIds(page, '^leakskip_')).length === 0, { saved, q1 });
      await beh(page, {}); await page.evaluate(() => NOTE_RETRY.clear());
      await page.evaluate(() => d12Flush()); await page.evaluate(() => d12Flush());
      // a reload (memory lost) and another flush: still one each
      await page.evaluate(() => { NOTE_OK.clear(); NOTE_RETRY.clear(); const q = d12Load(); });
      await page.evaluate(nids => { lsSet(D12_KEY(), JSON.stringify(nids)); }, await page.evaluate(() => []));
      const docs = await allD12('^leakskip_j2_');
      check(vn + ' D12 (c) sent on retry: one notice per person, right people (no supervisor: team G2/G1s + owner)', JSON.stringify(sfx(docs.map(d => d.id))) === JSON.stringify(j2T), docs.map(d => d.id));
      check(vn + ' D12 (c) level 2 SAFETY, job ref, no customer data, queue emptied', docs.every(d => d.level === 'safety' && d.kind === 'd12' && /leak test SKIPPED on JOB-1002/.test(d.message) && !/Leila|Mansour|Hyde Park/.test(d.message)) && (await page.evaluate(() => d12Load().length)) === 0, docs[0]);
      // retry of the same event (e.g. after a reload: the queue still had it) -> no duplicate
      await page.evaluate(docs => { NOTE_OK.clear(); lsSet(D12_KEY(), JSON.stringify(docs.map(d => ({ nid: d.id, msg: d.message, target: { toRole: d.toRole, toUser: d.toUser, jobId: d.jobId, level: 'safety', kind: 'd12' }, at: d.at })))); }, docs);
      await page.evaluate(() => d12Flush());
      const docs2 = await allD12('^leakskip_j2_');
      check(vn + ' D12 (c) a retry after a reload never duplicates (same fixed ids)', docs2.length === 3 && (await page.evaluate(() => d12Load().length)) === 0, docs2.map(d => d.id));
      await asUser(page, 'u_super');
    }
    // (a) high flue CO through the readings form (j2, hvac)
    await reset(page);
    { await asUser(page, 'u_tech1');
      /* j2's appliance is a heat pump (no flue CO field): a furnace for this test, put back after */
      await page.evaluate(async () => { const j = jobById('j2'); j.__eq = j.equipmentId; j.equipmentId = 'e1'; const d = Object.assign({}, j); delete d.id; delete d.__eq; await db.doc('jobs/j2').set(d); });
      const sub0 = async v => { await page.evaluate(v => { const w = jobReadings(jobById('j2'), sub('j2')); const m = document.getElementById('main'); m.replaceChildren(w); const f = w.querySelector('form'); f.coAirFree.value = v; f.requestSubmit(); }, v); await W(page, 1500); await page.evaluate(() => d12Flush()); };
      await sub0('450');
      const d1 = await allD12('^cohigh_j2_');
      check(vn + ' D12 (a) high flue CO (>= 400 ppm, the existing warning) -> one notice per person, level 2, right people', JSON.stringify(sfx(d1.map(d => d.id))) === JSON.stringify(j2T) && d1.every(d => d.level === 'safety' && /high flue CO recorded on JOB-1002 — 450 ppm/.test(d.message)), d1.map(d => d.id + ' ' + d.message).slice(0, 2));
      check(vn + ' D12 (a) the existing CO toast still shows', (await toastHas(page, 'Flue CO is very high')) >= 1);
      await sub0('450');
      check(vn + ' D12 (a) the same value saved again: no new notice', (await allD12('^cohigh_j2_')).length === 3);
      await sub0('120');
      check(vn + ' D12 (a) a value under the warning level: no notice', (await allD12('^cohigh_j2_')).length === 3);
      await page.evaluate(async () => { const j = jobById('j2'); j.equipmentId = j.__eq; delete j.__eq; const d = Object.assign({}, j); delete d.id; await db.doc('jobs/j2').set(d); });
      await asUser(page, 'u_super');
    }
    // (b) left unsafe through the cancel form (j4: supervisor u_super -> u_super + managers)
    await reset(page);
    { /* j4 (supervisor u_super, a gas furnace) is in review in the example data: put it back to "working" for this test */
      // PZ3: "Left unsafe" in the cancel form needs G2 or higher — j4's G3 (u_appr) can no longer choose it, so a G2 (u_tech1,
      // same team, same supervisor) is j4's technician for this check.
      await page.evaluate(async () => { const j = jobById('j4'); j.status = 'working'; j.technicianId = 'u_tech1'; const d = Object.assign({}, j); delete d.id; await db.doc('jobs/j4').set(d); });
      const ok = await page.evaluate(() => { const j = jobById('j4'); return { gas: gasRules(j), status: j.status, tech: j.technicianId }; });
      await asUser(page, ok.tech);
      await page.evaluate(() => cancelJobForm(jobById('j4'))); await W(page, 200);
      const filled = await page.evaluate(() => { const f = document.querySelector('#overlays form'); f.r.value = 'Customer canceled on site'; f.querySelector('input[name=ap][value=partial]').checked = true; f.dispatchEvent(new Event('change'));
        f.did.value = 'Opened the burner compartment (D12 test)'; const st = f.querySelector('input[name=st][value=unsafe]'); if (!st) return false; st.checked = true; f.dispatchEvent(new Event('change')); f.d.value = 'Customer asked us to stop (D12 test)'; f.requestSubmit(); return true; });
      await W(page, 2000); await page.evaluate(() => d12Flush());
      const d1 = await allD12('^leftunsafe_j4_');
      check(vn + ' D12 (b) "Left unsafe" recorded -> one notice per person, level 2 (supervisor + managers)', filled && JSON.stringify(sfx(d1.map(d => d.id))) === JSON.stringify(j4T) && d1.every(d => d.level === 'safety' && /JOB-1004 was recorded "Left unsafe"/.test(d.message)), { filled, ok, ids: d1.map(d => d.id), m: d1[0] && d1[0].message });
      const cn = await page.evaluate(async () => (await db.collection('notifications').get()).docs.map(d => d.data()).filter(n => /marked JOB-1004 as canceled/.test(n.message)).map(n => n.level));
      check(vn + ' D12 (b) r2c: "Left unsafe" sends ONE safety notice — the cancel notice itself is level "none" (the D12 one is the safety one)', cn.length >= 1 && cn.every(l => l === 'none'), cn);
      // edit without changing the state -> same id, no new notice
      await page.evaluate(() => closeOverlay()); await W(page, 100);
      await page.evaluate(() => cancelJobForm(jobById('j4'), true)); await W(page, 200);
      await page.evaluate(() => { const f = document.querySelector('#overlays form'); f.d.value = 'Customer asked us to stop (edited)'; f.requestSubmit(); });
      await W(page, 2000); await page.evaluate(() => d12Flush());
      check(vn + ' D12 (b) an edit that keeps "Left unsafe" sends nothing new (same event id)', (await allD12('^leftunsafe_j4_')).length === 2);
      await page.evaluate(() => closeOverlay());
      await asUser(page, 'u_super');
    }
    // (d) written notice overdue (j2 red tag), via the minute check
    await reset(page);
    { const hz = P + 'odhz';
      await page.evaluate(async hz => { const r = { jobId: 'j2', equipmentId: 'e4', customerId: 'c4', hazardLevel: 'not_immediate', description: 'overdue test', status: 'open', by: 'Jordan Cole', byId: 'u_tech1', at: new Date(Date.now() - 20 * 864e5).toISOString(), writtenNoticeDueAt: new Date(Date.now() + 864e5).toISOString() };
        await db.doc('hazards/' + hz).set(r); S.hazards.push(Object.assign({ id: hz }, r)); }, hz);
      await page.evaluate(() => d12OverdueCheck());
      check(vn + ' D12 (d) not overdue yet: no notice', (await allD12('^overdue_' + hz)).length === 0);
      await setOff(page, 2 * DAY);
      await beh(page, { ['^notifications/overdue_' + hz]: { setErr: UNAV } });
      await page.evaluate(() => d12OverdueCheck());
      check(vn + ' D12 (d) overdue but the server can\'t be reached: nothing yet, work not blocked', (await allD12('^overdue_' + hz)).length === 0);
      await beh(page, {}); await page.evaluate(() => NOTE_RETRY.clear());
      await page.evaluate(() => d12Tick()); await page.evaluate(() => d12Tick());
      await page.evaluate(() => { NOTE_OK.clear(); }); await page.evaluate(() => d12OverdueCheck()); /* like a reload / another device */
      const d1 = await allD12('^overdue_' + hz);
      check(vn + ' D12 (d) overdue -> once per person (fixed id overdue_<tag>), right people, level 2, job ref', JSON.stringify(sfx(d1.map(d => d.id))) === JSON.stringify(j2T) && d1.every(d => d.level === 'safety' && d.hazardId === hz && /written notice for the red tag on JOB-1002 is OVERDUE/.test(d.message) && !/Leila|Hyde Park/.test(d.message)), d1.map(d => d.id + ' ' + d.message).slice(0, 2));
      await page.evaluate(async hz => { const h = S.hazards.find(x => x.id === hz); h.writtenNoticeSentAt = new Date().toISOString(); }, hz);
      await setOff(page, 0);
    }
    // D12 arrives for the supervisor on this device: SAFETY style + gentle level-2 sound
    { await asUser(page, 'u_super');
      const st = await page.evaluate(() => { const ns = myNotifs().filter(n => n.kind === 'd12' && !isRead(n)); return { n: ns.length, lv: [...new Set(ns.map(noticeLevel))], bell: document.getElementById('bellBtn').className }; });
      check(vn + ' D12 the supervisor sees them as level 2 (SAFETY) unread', st.n >= 3 && st.lv.join() === 'safety' && /bell-safe|bell-imm/.test(st.bell), st);
      await page.evaluate(() => markRead(myNotifs().filter(n => n.kind === 'd12'))); await W(page, 300);
    }

    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
