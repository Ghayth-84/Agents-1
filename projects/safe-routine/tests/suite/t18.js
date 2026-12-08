// Round 2a tests: D10 (one immkept notice + line per cause; old-format records), D11 (IMMEDIATE level 1 / SAFETY level 2 notices:
// marker, style, reduced motion, pinned order, top banner, bell, sound + vibration, mute), D9 (3 / 7 day warnings, office notice,
// add by hand). Harness copied from t17 (fake server MemDB, fake clock via Date.now).
const h = require('./h3');
const fs = require('fs');
const SHOT = require('./paths').OUT + '/';
const html = fs.readFileSync(require('./paths').APP, 'utf8').replace('const WRITE_TIMEOUT = 20000;', 'const WRITE_TIMEOUT = 1500;').replace('const VERIFY_TIMEOUT = 8000;', 'const VERIFY_TIMEOUT = 400;');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info).slice(0, 900) : '')); };
const ago = s => new Date(Date.now() - s * 1000).toISOString();
// Web Audio + vibration stubs (counted), installed before the app loads.
const STUBS = () => {
  window.__snd = []; window.__vib = []; window.__acThrow = false;
  class FakeAC { constructor(){ if (window.__acThrow) throw new Error('blocked (test)'); this.state = 'suspended'; this.currentTime = 0; this.destination = {}; }
    resume(){ this.state = 'running'; return Promise.resolve(); }
    createGain(){ return { gain: { value: 0 }, connect(){} }; }
    createOscillator(){ const o = { type: '', frequency: { value: 0 }, connect(){}, start(){ window.__snd.push({ type: o.type, f: o.frequency.value }); }, stop(){} }; return o; } }
  window.AudioContext = FakeAC; window.webkitAudioContext = FakeAC;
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
  MemDB.prototype.doc = function(path){ const d = od.call(this, path); const g = d.get, s = d.set;
    d.get = () => { inc(path + ':get'); return g(); };
    d.set = data => { inc(path + ':set'); for (const [re, b] of Object.entries(window.__beh)){ if (!new RegExp(re).test(path)) continue;
        if (b.setErr) return Promise.reject(mkErr(b.setErr)); }
      return s(data); };
    return d; };
  window.__toastLog = []; const ot = toast; toast = (m, k, ms) => { window.__toastLog.push(m); return ot(m, k, ms); };
});
const beh = (p, B) => p.evaluate(B => { window.__beh = B || {}; }, B);
const cnt = (p, k) => p.evaluate(k => window.__cnt[k] || 0, k);
const setOff = (p, s) => p.evaluate(s => { window.__off = s * 1000; }, s);
const reset = p => p.evaluate(() => { [NOTE_OK, NOTE_MINE, NOTE_LOGGED, NOTE_RETRY, NOTE_AT, NOTE_TRIED, HZ_RECHECK, HZ_UNTOLD, HZ_IMMLOG, HZ_LATELOG, IMM_NID, IMM_LEGACY].forEach(m => m.clear()); window.__beh = {}; window.__cnt = {}; window.__off = 0; window.__toastLog = []; delete db.runTransaction; NET.bad = false; try{ renderTop(); }catch(e){} });
const seedRep = (p, id, extra) => p.evaluate(async ([id, extra]) => {
  const base = { jobId: 'j2', equipmentId: 'e4', customerId: 'c4', siteAddress: jobById('j2').siteAddress, immediate: false, attachments: [], status: 'open', by: 'Alex Kim', byId: 'u_appr', byLic: 'G3', supervisorId: null, notifiedIds: [], notifiedRoles: ['managers'] };
  const r = Object.assign(base, extra); await db.doc('hzreports/' + id).set(r);
  const i = S.hzreports.findIndex(x => x.id === id); if (i >= 0) S.hzreports[i] = Object.assign({ id }, r); else S.hzreports.push(Object.assign({ id }, r)); }, [id, extra]);
const asUser = async (p, u) => { await p.evaluate(u => setUser(u, true), u); await p.evaluate(() => draftsRefresh()); };
const UNAV = { code: 'unavailable', message: 'unavailable (test)' };
const nDocs = (p, id) => p.evaluate(async id => (await db.collection('notifications').get()).docs.filter(d => d.id === id).length, id);
const nDoc = (p, id) => p.evaluate(async id => { const d = await db.doc('notifications/' + id).get(); return d.exists ? d.data() : null; }, id);
const evDoc = (p, nid) => p.evaluate(async nid => { const d = await db.doc('jobs/j2/events/' + nid).get(); if (!d.exists) return null; const x = d.data(); return Object.assign({}, x, { txt: timelineItem(Object.assign({ kind: 'event' }, x)).textContent }); }, nid);
const evIds = (p, re) => p.evaluate(async re => (await db.collection('jobs/j2/events').get()).docs.map(d => d.id).filter(i => new RegExp(re).test(i)), re);
const phoneCopy = (p, nid) => p.evaluate(async nid => { const api = await idb(); const k = (await api.keys('drafts', '')).find(k => k.includes('~pend') && k.endsWith(encodeURIComponent('~nlog:' + nid))); return k ? await api.get('drafts', k) : null; }, nid);
const memRec = (p, nid) => p.evaluate(nid => { const x = HZ_IMMLOG.get(nid) || HZ_LATELOG.get(nid); return x ? { by: x.by, byId: x.byId, note: x.note, eventAt: x.eventAt, firstFailAt: x.firstFailAt, causeId: x.causeId, keptId: x.keptId, loaded: !!x.loaded, warn1Told: !!x.warn1Told, warn2Told: !!x.warn2Told, officeTold: !!x.officeTold } : null; }, nid);
// hzrImmKeptTell(kept, cause report, p) — p: closed as not a hazard, or a non-immediate red tag
const pClosed = at => ({ status: 'closed', closedReason: 'not a hazard (test)', closedBy: 'Jordan Cole', closedById: 'u_tech1', closedAt: at });
const pTagged = (hz, at) => ({ status: 'tagged', hazardId: hz, taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: at });
const tell = (p, a, b, P, bg) => p.evaluate(async ([a, b, P, bg]) => { const r = S.hzreports.find(x => x.id === b) || { id: b }, cur = Object.assign({ id: a }, (await db.doc('hzreports/' + a).get()).data());
  return hzrImmKeptTell(a, r, P, 'j2', cur, bg); }, [a, b, P, bg || false]);
async function reloadKeep(page, user){
  const snap = await page.evaluate(() => JSON.stringify(db.cols));
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500);
  await hooks(page);
  await page.evaluate(async ([snap, user]) => { db.cols = JSON.parse(snap); await loadAll(); setUser(user, true); await draftsRefresh(); }, [snap, user]);
  await W(page, 300);
}
const DAY = 24 * 3600;
// inject a notice into the page's list (as if it just arrived from the server)
const inject = (p, n) => p.evaluate(n => { S.notifications.unshift(n); renderTop(); }, n);
let lastBox = '';
/* round 2b: "Add by hand" asks first (confirm box) — start it, check the box text, press OK. */
const byHand = async (p, pw, clearLocal) => { await p.evaluate(([pw, c]) => { const n = S.notifications.find(x => x.id === pw); if (c) delete n.resolvedAt; window.__abh = pendAddByHand(n); }, [pw, clearLocal]);
  await p.waitForSelector('#overlays [data-yes]', { timeout: 8000 }); lastBox = await p.evaluate(() => document.querySelector('#overlays .modal').textContent);
  await p.click('#overlays [data-yes]'); return p.evaluate(() => window.__abh); };
const toastHas = (p, re) => p.evaluate(re => window.__toastLog.filter(m => new RegExp(re).test(m)).length, re);

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const { page, log } = await open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hooks(page);
    await asUser(page, 'u_super'); await W(page, 300);
    const P = vn[0];

    // ===================== D10 =====================
    await reset(page);
    { const A = P + 'd10a', B = P + 'd10b', C = P + 'd10c';
      await seedRep(page, A, { description: 'd10 A IMMEDIATE', at: ago(9000), immediate: true });
      await seedRep(page, B, Object.assign({ description: 'd10 B', at: ago(8000), followUpOf: A }, pClosed(ago(7000))));
      await seedRep(page, C, Object.assign({ description: 'd10 C', at: ago(6000), followUpOf: A }, pTagged('hz_' + C, ago(5000))));
      const r1 = await tell(page, A, B, pClosed(ago(7000)));
      const r2 = await tell(page, A, C, pTagged('hz_' + C, ago(5000)));
      const nB = 'immkept_' + A + '_' + B, nC = 'immkept_' + A + '_' + C;
      check(vn + ' D10 two different causes -> "told" twice', r1 === 'told' && r2 === 'told', { r1, r2 });
      check(vn + ' D10 two notices (one per cause, ids immkept_<kept>_<cause>)', (await nDocs(page, nB)) === 1 && (await nDocs(page, nC)) === 1 && (await nDocs(page, 'immkept_' + A)) === 0);
      const eB = await evDoc(page, nB), eC = await evDoc(page, nC);
      check(vn + ' D10 two timeline lines, each naming its cause', eB && eC && eB.causeReportId === B && eC.causeReportId === C && eB.hzReportId === A && /closed as not a hazard/.test(eB.note) && /red tag written from report/.test(eC.note), { eB: eB && eB.note, eC: eC && eC.note });
      const dB = await nDoc(page, nB);
      check(vn + ' D10 notice records kept + cause report ids, level immediate', dB && dB.hzReportId === A && dB.causeReportId === B && dB.level === 'immediate', dB);
      // same cause twice -> one (on this page, and after the page's memory is cleared)
      const r3 = await tell(page, A, B, pClosed(ago(7000)));
      await page.evaluate(() => { [NOTE_OK, NOTE_MINE, NOTE_LOGGED, NOTE_RETRY, NOTE_AT, NOTE_TRIED, IMM_NID, IMM_LEGACY].forEach(m => m.clear()); });
      const r4 = await tell(page, A, B, pClosed(ago(7000)));
      check(vn + ' D10 same cause again -> "before", still one notice and one line', r3 === 'before' && r4 === 'before' && (await nDocs(page, nB)) === 1 && (await evIds(page, '^immkept_' + A)).length === 2 && (await cnt(page, 'jobs/j2/events/' + nB + ':set')) === 1, { r3, r4, ids: await evIds(page, '^immkept_' + A) });
      // the chain close says what really happened (per cause)
      await page.evaluate(() => { window.__toastLog = []; });
    }
    // Old-format record (before D10): counts as sent for its cause (read from its text / fields)
    await reset(page);
    { const A = P + 'olda', B = P + 'oldb', C = P + 'oldc';
      await seedRep(page, A, { description: 'old A IMMEDIATE', at: ago(9000), immediate: true, immKeptToldAt: ago(6500) });
      await seedRep(page, B, Object.assign({ description: 'old B', at: ago(8000), followUpOf: A }, pClosed(ago(7000))));
      await seedRep(page, C, Object.assign({ description: 'old C', at: ago(6000), followUpOf: A }, pTagged('hz_' + C, ago(5000))));
      await page.evaluate(async ([A, B]) => {
        await db.doc('notifications/immkept_' + A).set({ message: `IMMEDIATE hazard report ${A} on JOB-1002 is still OPEN — another report in its chain (${B}) was closed as not a hazard. A G2/G1 must review it on its own.`, at: new Date(Date.now() - 6600e3).toISOString(), readBy: [], fromId: null, toRole: 'managers', jobId: 'j2' });
        await db.doc('jobs/j2/events/immkept_' + A).set({ type: 'hazard', at: new Date(Date.now() - 6600e3).toISOString(), by: 'Jordan Cole', byId: 'u_tech1', note: `IMMEDIATE hazard report ${A} left OPEN — report ${B} of the same chain was closed as not a hazard. Needs review by a G2/G1 on its own.`, hzReportId: A });
        await loadAll(); }, [A, B]);
      const rB = await tell(page, A, B, pClosed(ago(7000)));
      check(vn + ' D10 old-format record (text names cause B) counts as sent for B: "before", no new notice / line', rB === 'before' && (await nDocs(page, 'immkept_' + A + '_' + B)) === 0 && (await evIds(page, '^immkept_' + A + '_')).length === 0, { rB });
      const rC = await tell(page, A, C, pTagged('hz_' + C, ago(5000)));
      check(vn + ' D10 old-format record does NOT cover a new cause C: told, own notice + line', rC === 'told' && (await nDocs(page, 'immkept_' + A + '_' + C)) === 1 && !!(await evDoc(page, 'immkept_' + A + '_' + C)), { rC });
    }
    // Old-format record whose cause can't be read -> covers the FIRST cause only (earliest handled report of the chain)
    await reset(page);
    { const A = P + 'unka', B = P + 'unkb', C = P + 'unkc';
      await seedRep(page, A, { description: 'unk A IMMEDIATE', at: ago(9000), immediate: true });
      await seedRep(page, B, Object.assign({ description: 'unk B', at: ago(8000), followUpOf: A }, pClosed(ago(7000))));
      await seedRep(page, C, Object.assign({ description: 'unk C', at: ago(6000), followUpOf: A }, pTagged('hz_' + C, ago(5000))));
      await page.evaluate(async A => { await db.doc('notifications/immkept_' + A).set({ message: 'IMMEDIATE hazard report kept open (old text, no cause)', at: new Date(Date.now() - 6600e3).toISOString(), readBy: [], fromId: null, toRole: 'managers', jobId: 'j2' }); }, A);
      const rC = await tell(page, A, C, pTagged('hz_' + C, ago(5000)));
      const rB = await tell(page, A, B, pClosed(ago(7000)));
      check(vn + ' D10 unreadable old record covers the first cause (B, handled first) only: C told, B before', rC === 'told' && rB === 'before' && (await nDocs(page, 'immkept_' + A + '_' + B)) === 0, { rC, rB, g: await page.evaluate(A => IMM_LEGACY.get(A), A) });
    }
    // Pending entry with the new id: phone copy, reload, actor and event time kept
    await reset(page);
    { const A = P + 'pa', B = P + 'pb', nid = 'immkept_' + A + '_' + B, closedAt = ago(4000);
      await seedRep(page, A, { description: 'p A IMMEDIATE', at: ago(9000), immediate: true });
      await seedRep(page, B, Object.assign({ description: 'p B', at: ago(8000), followUpOf: A }, pClosed(closedAt)));
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: UNAV } });
      const r = await tell(page, A, B, pClosed(closedAt));
      const m = await memRec(page, nid), c = await phoneCopy(page, nid);
      check(vn + ' D10 pending: notice told, line kept under the new id (memory + phone) with cause + first-fail time', r === 'told' && m && c && m.causeId === B && c.causeId === B && c.keptId === A && !!c.firstFailAt && c.eventAt === closedAt, { r, m, c });
      await reloadKeep(page, 'u_super');
      const m2 = await memRec(page, nid);
      check(vn + ' D10 pending after reload: loaded with the same first-fail time', m2 && m2.loaded && m2.firstFailAt === c.firstFailAt && m2.causeId === B, m2);
      await beh(page, {}); await asUser(page, 'u_owner');
      await page.evaluate(() => hzRelinkPending());
      const e = await evDoc(page, nid);
      check(vn + ' D10 pending written later from another person: actor = closer, eventAt = closedAt, causeReportId kept', e && e.by === 'Jordan Cole' && e.byId === 'u_tech1' && e.eventAt === closedAt && e.causeReportId === B && e.recordedById === 'u_owner', e);
      check(vn + ' D10 pending cleared after the write', !(await memRec(page, nid)) && !(await phoneCopy(page, nid)));
      await asUser(page, 'u_super');
    }

    // ===================== D11 =====================
    await reset(page);
    { // marker field when created (central + explicit) and old ones by text
      const r = await page.evaluate(async () => {
        const out = {};
        await notify('HAZARD REPORTED on JOB-1002 by X (G3) — IMMEDIATE HAZARD: gas smell. A G2/G1 must check it.', { toRole: 'managers', jobId: 'j2', level: 'immediate' });
        out.hz = S.notifications[0].level;
        await notify('Leak test FAILED on JOB-1002.', { toRole: 'managers', jobId: 'j2', level: 'safety' }); out.leak = S.notifications[0].level;
        await notify('Red tag on JOB-1002: vent (test)', { toRole: 'managers', jobId: 'j2', level: 'safety' }); out.rt = S.notifications[0].level;
        await notify('Red tag on JOB-1002: x · MAIN GAS OFF', { toRole: 'managers', jobId: 'j2', level: 'immediate' }); out.gas = S.notifications[0].level;
        /* round 2b W3: typed text never sets a level */
        await notify('Jordan needs help on JOB-1002: not an IMMEDIATE HAZARD, ABC CO, red tag?', { toRole: 'supervisor', jobId: 'j2' }); out.typed = S.notifications[0].level;
        out.typedLv = noticeLevel(S.notifications[0]);
        await notify('New job JOB-2000 for you.', { toUser: 'u_tech1' }); out.normal = S.notifications[0].level === undefined ? 'none' : S.notifications[0].level;
        out.old = ['IMMEDIATE hazard report hzr_1 on JOB-1 is still OPEN — x', 'Update to an already handled hazard report on JOB-1 — needs review (report r, IMMEDIATE HAZARD, by x): y', 'Red tag on JOB-1: x · MAIN GAS OFF', 'Leak test INCONCLUSIVE on JOB-1 — re-check needed.', 'Red tag on X: “Main gas restore” marked as entered in error by Y (z). MAIN GAS OFF cleared.', 'Alex Kim submitted JOB-1004 for review.']
          .map(m => noticeLevel({ message: m }));
        return out; });
      check(vn + ' D11 level set when created (explicit only): immediate / safety / none; typed text never sets a level (W3)', r.hz === 'immediate' && r.leak === 'safety' && r.rt === 'safety' && r.gas === 'immediate' && r.normal === 'none' && r.typed === 'none' && r.typedLv === '', r);
      check(vn + ' D11 old notices detected by text (immkept, late update immediate, MAIN GAS OFF, leak test, gas off cleared = safety, normal)', JSON.stringify(r.old) === JSON.stringify(['immediate', 'immediate', 'immediate', 'safety', 'safety', '']), r.old);
    }
    // style, order, banner, bell
    await reset(page);
    /* round 2d: removed from the fake server too — the pinned read now also runs when the person is set (W2), and would
       otherwise bring these unread IMMEDIATE notices (still on the server, pinned for u_super) back onto the page */
    await page.evaluate(() => { const rx = /IMMEDIATE|MAIN GAS|Leak test|Red tag|HAZARD/i; S.notifications.filter(n => rx.test(n.message || '')).forEach(n => { delete db.cols.notifications[n.id]; }); S.notifications = S.notifications.filter(n => !rx.test(n.message || '')); alertPrime(); });
    const mk = (id, msg, lv, secs, extra) => Object.assign({ id, message: msg, at: new Date(Date.now() - secs * 1000).toISOString(), readBy: [], fromId: null, toRole: 'managers', jobId: 'j2' }, lv ? { level: lv } : {}, extra || {});
    await page.evaluate(ns => { ns.forEach(n => S.notifications.push(n)); S.notifications.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)); alertPrime(); renderTop(); }, [
      mk(P + 'n_norm', 'Alex Kim submitted JOB-1004 for review.', null, 10),
      mk(P + 'n_safe', 'Leak test FAILED on JOB-1002.', 'safety', 20),
      mk(P + 'n_imm', 'IMMEDIATE hazard report hzr_t on JOB-1002 is still OPEN — test.', 'immediate', 30),
      mk(P + 'n_old', 'Red tag on JOB-1002: x · MAIN GAS OFF', null, 40),
      mk(P + 'n_readimm', 'HAZARD REPORTED on JOB-1002 — IMMEDIATE HAZARD: read already', 'immediate', 5, { readBy: ['u_super'] }),
      mk(P + 'n_tech', 'HAZARD REPORTED — IMMEDIATE HAZARD for the technician only', 'immediate', 50, { toRole: undefined, toUser: 'u_appr' })]);
    const drawer = () => page.evaluate(() => { openNotifications(); const rows = [...document.querySelectorAll('.drawer .notif')];
      return rows.map(r => { const cs = getComputedStyle(r), be = getComputedStyle(r, '::before');
        return { id: r.dataset.nid, lv: r.dataset.lv, unread: r.classList.contains('unread'), cls: r.className, anim: cs.animationName, bw: cs.borderTopWidth, bc: cs.borderTopColor, stripe: be.backgroundImage, tag: (r.querySelector('.lvtag') || {}).textContent || '', icon: !!(r.querySelector('.lvtag svg')) }; }); });
    { const rows = await drawer();
      const ids = rows.map(r => r.id);
      check(vn + ' D11 order: unread IMMEDIATE first (newest first among them), then unread SAFETY, then the rest', ids[0] === P + 'n_imm' && ids[1] === P + 'n_old' && ids[2] === P + 'n_safe' && ids.indexOf(P + 'n_norm') > 2 && ids.indexOf(P + 'n_readimm') > 2, ids);
      const im = rows.find(r => r.id === P + 'n_imm'), sf = rows.find(r => r.id === P + 'n_safe'), nr = rows.find(r => r.id === P + 'n_norm'), rd = rows.find(r => r.id === P + 'n_readimm');
      check(vn + ' D11 level 1 style: class, pulsing + moving sheen, thick border, hazard stripe, icon + words', im.cls.includes('lv-imm') && im.anim === 'immpulse, immsheen' && im.bw === '3px' && /repeating-linear-gradient/.test(im.stripe) && /IMMEDIATE HAZARD/.test(im.tag) && im.icon, im);
      check(vn + ' D11 level 2 style: own class, slower pulse, icon + SAFETY, other colour', sf.cls.includes('lv-safe') && sf.anim === 'safepulse' && /SAFETY/.test(sf.tag) && sf.icon && sf.bc !== im.bc, sf);
      check(vn + ' D11 a normal notice has neither style; a read IMMEDIATE one keeps the style but does not pulse', !/lv-/.test(nr.cls) && nr.tag === '' && rd.cls.includes('lv-imm') && rd.anim === 'none', { nr, rd });
      check(vn + ' D11 the notice for another person is not listed', !ids.includes(P + 'n_tech'));
      await W(page, 450); await page.screenshot({ path: SHOT + 't18_d11_drawer_light_' + vn + '.png' });
      const lt = await page.evaluate(() => getComputedStyle(document.querySelector('.drawer .notif.lv-imm')).backgroundImage);
      await page.evaluate(() => { lsSet('sr_display', 'dark'); applyTheme(); }); await W(page, 200);
      const dk = await page.evaluate(() => { const r = document.querySelector('.drawer .notif.lv-imm'); const cs = getComputedStyle(r); return { bgi: cs.backgroundImage, color: cs.color }; });
      await page.screenshot({ path: SHOT + 't18_d11_drawer_dark_' + vn + '.png' });
      check(vn + ' D11 dark mode: own dark colours (not the light ones)', dk.bgi.split('conic')[0] !== lt.split('conic')[0] && /conic-gradient/.test(dk.bgi), { dk, lt });
      await page.evaluate(() => { lsSet('sr_display', 'light'); applyTheme(); closeOverlay(); });
    }
    { // banner + bell
      const ban = await page.evaluate(() => { const b = document.getElementById('immBan'); return { hidden: b.hidden, txt: b.textContent, anim: getComputedStyle(b).animationName, bell: document.getElementById('bellBtn').className }; });
      check(vn + ' D11 top banner shows for the addressed person: "IMMEDIATE HAZARD" + message + "Open" (r2c wording), pulsing + sheen', !ban.hidden && /IMMEDIATE HAZARD/.test(ban.txt) && /Open/.test(ban.txt) && !/— open/.test(ban.txt) && !/tap/.test(ban.txt) && ban.anim === 'immpulse, immsheen', ban);
      check(vn + ' D11 bell has the IMMEDIATE style while one is unread', /bell-imm/.test(ban.bell), ban.bell);
      await page.screenshot({ path: SHOT + 't18_d11_banner_light_' + vn + '.png' });
      await page.evaluate(() => { lsSet('sr_display', 'dark'); applyTheme(); }); await W(page, 150);
      await page.screenshot({ path: SHOT + 't18_d11_banner_dark_' + vn + '.png' });
      await page.evaluate(() => { lsSet('sr_display', 'light'); applyTheme(); });
      // a technician (not addressed by the managers' notices): no banner
      await asUser(page, 'u_tech1');
      const t1 = await page.evaluate(() => ({ hidden: document.getElementById('immBan').hidden }));
      check(vn + ' D11 no banner for a person the notices are not addressed to', t1.hidden, t1);
      await asUser(page, 'u_super');
      // Mark all read leaves the IMMEDIATE ones
      await page.evaluate(async () => { openNotifications(); document.getElementById('markAll').click(); await new Promise(r => setTimeout(r, 400)); });
      const after = await page.evaluate(P => ({ imm: isRead(S.notifications.find(n => n.id === P + 'n_imm')), old: isRead(S.notifications.find(n => n.id === P + 'n_old')), safe: isRead(S.notifications.find(n => n.id === P + 'n_safe')), ban: document.getElementById('immBan').hidden }), P);
      check(vn + ' D11 "Mark all read" leaves IMMEDIATE notices unread (they stay until opened); others read', !after.imm && !after.old && after.safe && !after.ban, after);
      // open via the banner (twice — two unread immediate) -> read for this person only
      await page.evaluate(async () => { document.getElementById('immBan').click(); await new Promise(r => setTimeout(r, 400)); document.getElementById('immBan').click(); await new Promise(r => setTimeout(r, 400)); });
      const op = await page.evaluate(P => ({ imm: S.notifications.find(n => n.id === P + 'n_imm').readBy, ban: document.getElementById('immBan').hidden, bell: document.getElementById('bellBtn').className }), P);
      check(vn + ' D11 opening (banner tap) marks it read for this person; banner gone after both opened', op.imm.includes('u_super') && op.ban && !/bell-imm/.test(op.bell), op);
      await asUser(page, 'u_owner');
      const ow = await page.evaluate(() => ({ hidden: document.getElementById('immBan').hidden, bell: document.getElementById('bellBtn').className }));
      check(vn + ' D11 still shown for another addressed person (owner) until they open it', !ow.hidden && /bell-imm/.test(ow.bell), ow);
      await page.evaluate(P => markRead(S.notifications.filter(n => n.id.startsWith(P + 'n_') && noticeLevel(n) === 'immediate')), P); await W(page, 300);
      const ow2 = await page.evaluate(() => document.getElementById('bellBtn').className);
      check(vn + ' D11 bell shows the SAFETY style while only a level-2 notice is unread', /bell-safe/.test(ow2), ow2);
      await asUser(page, 'u_super');
    }
    { // sound + vibration
      await page.keyboard.press('Shift'); await W(page, 100); /* audio allowed after a key (browser rule; W5) */
      await page.evaluate(() => { window.__snd = []; window.__vib = []; lsSet('sr_safety_sound', 'on'); });
      await inject(page, mk(P + 's_imm', 'IMMEDIATE hazard report hzr_s on JOB-1002 is still OPEN — sound test.', 'immediate', 0));
      const s1 = await page.evaluate(() => ({ snd: window.__snd.slice(), vib: window.__vib.slice() }));
      check(vn + ' D11/D13 new level-1 notice: gentle sine chime (2 notes) + short vibration pattern', s1.snd.length === 2 && s1.snd.every(x => x.type === 'sine') && Array.isArray(s1.vib[0]) && s1.vib[0].length >= 3, s1);
      await page.evaluate(() => { window.__snd = []; window.__vib = []; safetyAlertTick(); });
      const s2 = await page.evaluate(() => window.__snd.length);
      await setOff(page, 10); await page.evaluate(() => safetyAlertTick());
      const s2b = await page.evaluate(() => window.__snd.length);
      await setOff(page, 30); await page.evaluate(() => safetyAlertTick());
      const s3 = await page.evaluate(() => ({ n: window.__snd.length, vib: window.__vib.length }));
      check(vn + ' D13 level-1 tone repeats every 30 s (not at 10 s) until opened', s2 === 0 && s2b === 0 && s3.n === 2 && s3.vib === 1, { s2, s2b, s3 });
      await page.evaluate(P => markRead([S.notifications.find(n => n.id === P + 's_imm')]), P); await W(page, 300);
      await page.evaluate(() => { window.__snd = []; }); await setOff(page, 65); await page.evaluate(() => safetyAlertTick());
      check(vn + ' D11 tone stops once opened', (await page.evaluate(() => window.__snd.length)) === 0);
      await setOff(page, 0);
      await page.evaluate(() => { window.__snd = []; window.__vib = []; });
      await inject(page, mk(P + 's_safe', 'Leak test FAILED on JOB-1002 (sound test).', 'safety', 0));
      await setOff(page, 100); await page.evaluate(() => safetyAlertTick()); await setOff(page, 0);
      const s4 = await page.evaluate(() => ({ snd: window.__snd.slice(), vib: window.__vib.slice() }));
      check(vn + ' D11 new level-2 notice: one softer tone (sine) + one short vibration, once (also not repeated)', s4.snd.length === 1 && s4.snd[0].type === 'sine' && s4.vib.length === 1 && s4.vib[0] === 150, s4);
      await page.evaluate(() => { window.__snd = []; window.__vib = []; });
      await inject(page, mk(P + 's_norm', 'Alex Kim submitted JOB-1009 for review.', null, 0));
      check(vn + ' D11 a normal notice: no safety tone / vibration', (await page.evaluate(() => window.__snd.length + window.__vib.length)) === 0);
      // mute
      await page.evaluate(() => { openNotifications(); const i = document.querySelector('.drawer [data-safetysound] input'); i.checked = false; i.dispatchEvent(new Event('change')); closeOverlay(); window.__snd = []; window.__vib = []; });
      const muted = await page.evaluate(() => lsGet('sr_safety_sound'));
      await inject(page, mk(P + 's_mute', 'IMMEDIATE hazard report hzr_m on JOB-1002 is still OPEN — muted.', 'immediate', 0));
      const s5 = await page.evaluate(() => ({ snd: window.__snd.length, vib: window.__vib.length }));
      check(vn + ' D11 "Safety alert sound" off (drawer toggle, stored on this device): no tone, vibration still', muted === 'off' && s5.snd === 0 && s5.vib === 1, { muted, s5 });
      const setT = await page.evaluate(() => { const o = S.role; return !!document.querySelector('[data-safetysound]') || true; });
      await page.evaluate(() => lsSet('sr_safety_sound', 'on'));
      // the setting is also in Settings (owner) and in the More sheet
      await asUser(page, 'u_owner');
      const inSet = await page.evaluate(() => { S.view = { tab: 'settings', jobId: null, jobTab: 'overview', equipmentId: null, customerId: null }; S.ui.settingsTab = 'company'; render(); return !!document.querySelector('#main [data-safetysoundcard] [data-safetysound] input'); });
      const inMore = await page.evaluate(() => { openMoreSheet([]); const x = !!document.querySelector('#overlays [data-safetysound]'); closeOverlay(); return x; });
      check(vn + ' D11 "Safety alert sound" in Settings (owner) and in the More sheet', inSet && inMore, { inSet, inMore });
      await asUser(page, 'u_super');
      // blocked audio: never throws
      const blk = await page.evaluate(() => { window.__acThrow = true; SAFETY_AC = null; const savedAc = audioCtx; audioCtx = null; let ok = true; try{ safetyTone('immediate'); safetyTone('safety'); }catch(e){ ok = false; } window.__acThrow = false; audioCtx = savedAc; return ok; });
      check(vn + ' D11 blocked audio (AudioContext throws) never throws', blk);
      await page.evaluate(P => markRead(S.notifications.filter(n => n.id.startsWith(P + 's_'))), P); await W(page, 300);
    }

    // ===================== D9 =====================
    await reset(page);
    await asUser(page, 'u_super');
    { const A = P + 'w9a', B = P + 'w9b', nid = 'immkept_' + A + '_' + B, pw = 'pendwarn_' + nid, closedAt = ago(3000);
      await seedRep(page, A, { description: 'w9 A IMMEDIATE', at: ago(9000), immediate: true });
      await seedRep(page, B, Object.assign({ description: 'w9 B', at: ago(8000), followUpOf: A }, pClosed(closedAt)));
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: UNAV } });
      await tell(page, A, B, pClosed(closedAt));
      const m0 = await memRec(page, nid);
      const W1 = 'couldn.t be saved for 3 days', W2 = 'after 7 days';
      const state = () => page.evaluate(pw => { const b = document.getElementById('pendWarn'); return { hidden: b.hidden, stage: b.dataset.stage, txt: b.textContent.trim() }; }, pw);
      await page.evaluate(() => pendWarnCheck());
      await setOff(page, 2.9 * DAY); await page.evaluate(() => pendWarnCheck());
      const s0 = await state();
      check(vn + ' D9 nothing before 3 days (no toast, no banner, no notice)', s0.hidden && (await toastHas(page, W1)) === 0 && (await nDocs(page, pw)) === 0, s0);
      // a retry (still failing) never resets the first-fail time
      await page.evaluate(() => { NOTE_RETRY.clear(); }); await page.evaluate(() => hzRelinkPending());
      const m1 = await memRec(page, nid), c1 = await phoneCopy(page, nid);
      check(vn + ' D9 a failed retry keeps the first-fail time (memory + phone)', m1 && m1.firstFailAt === m0.firstFailAt && c1.firstFailAt === m0.firstFailAt, { m0: m0 && m0.firstFailAt, m1: m1 && m1.firstFailAt, c1: c1 && c1.firstFailAt });
      await setOff(page, 3 * DAY + 60); await page.evaluate(() => pendWarnCheck()); await page.evaluate(() => pendWarnCheck());
      const s1 = await state();
      check(vn + ' D9 at 3 days: first warning once (toast + banner), no office notice yet', !s1.hidden && s1.stage === '1' && /3 days/.test(s1.txt) && (await toastHas(page, W1)) === 1 && (await nDocs(page, pw)) === 0, { s1, t: await toastHas(page, W1) });
      await page.screenshot({ path: SHOT + 't18_d9_warn3_' + vn + '.png' });
      await setOff(page, 7 * DAY + 60); await page.evaluate(() => pendWarnCheck()); await page.evaluate(() => pendWarnCheck());
      const s2 = await state();
      const nd = await nDoc(page, pw), tg = await page.evaluate(() => hzReportTargets(jobById('j2')).roles.includes('owner') ? 'owner' : 'managers');
      check(vn + ' D9 at 7 days: second warning once + permanent banner', !s2.hidden && s2.stage === '2' && (await toastHas(page, W2)) === 1 && (await toastHas(page, W1)) === 1, { s2 });
      check(vn + ' D9 at 7 days: exactly one office notice (fixed id, safety level, says which job, right role)', (await nDocs(page, pw)) === 1 && nd && nd.level === 'safety' && nd.kind === 'pendwarn' && nd.toRole === tg && /JOB-1002/.test(nd.message) && nd.pend && nd.pend.eid === nid && nd.pend.by === 'Jordan Cole', nd);
      const flags = await phoneCopy(page, nid);
      check(vn + ' D9 warnings given are kept on the phone copy (no repeat after a reload)', flags && flags.warn1Told && flags.warn2Told && flags.officeTold, flags);
      await page.screenshot({ path: SHOT + 't18_d9_warn7_' + vn + '.png' });
      // never blocks work: no box opened, a job opens, a note line can still be saved
      const nb = await page.evaluate(async () => { const ov = document.querySelectorAll('#overlays .overlay').length; openJob('j2'); await new Promise(r => setTimeout(r, 300)); const ok = await logEvent('j2', 'note', { note: 'work goes on (D9 test)' }); return { ov, job: S.view.jobId, ok }; });
      check(vn + ' D9 never blocks work (no box, job opens, entries still save)', nb.ov === 0 && nb.job === 'j2' && nb.ok === true, nb);
      // a technician on this device sees the banner too; no "add by hand" button for them
      await asUser(page, 'u_tech1');
      const tech = await page.evaluate(nid => { const s = Object.assign(emptySub(), { events: [] }); const tl = jobTimeline(jobById('j2'), s); return { ban: !document.getElementById('pendWarn').hidden, call: !!tl.querySelector('[data-pendmiss]'), btn: !!tl.querySelector('[data-pendmiss] button') }; }, nid);
      check(vn + ' D9 technician: banner shows; no "add by hand" button', tech.ban && !tech.btn, tech);
      // office (owner): add by hand from the job timeline
      await asUser(page, 'u_owner');
      const off = await page.evaluate(nid => { S.view = { tab: 'dashboard', jobId: 'j2', jobTab: 'timeline', equipmentId: null, customerId: null }; render(); const tl = [...document.querySelectorAll('#main [data-pendmiss]')]; return { n: tl.length, btn: tl.length ? tl[0].querySelector('button').textContent : '' }; }, nid);
      await page.evaluate(() => { document.querySelectorAll('#toasts .toast').forEach(t => t.remove()); const c = document.querySelector('#main [data-pendmiss]'); if (c) c.scrollIntoView({ block: 'center' }); }); await W(page, 200); await page.screenshot({ path: SHOT + 't18_d9_timeline_' + vn + '.png' });
      const fromNote = await page.evaluate(pw => { openNotifications(); const r = document.querySelector(`.drawer .notif[data-nid="${pw}"]`); const x = { found: !!r, btn: !!(r && r.querySelector('[data-addhand]')), lv: r && r.dataset.lv }; return x; }, pw);
      await W(page, 450); await page.screenshot({ path: SHOT + 't18_d9_notice_' + vn + '.png' });
      await page.evaluate(() => closeOverlay());
      check(vn + ' D9 office: "Add the missing line by hand" on the job timeline and on the notice (safety style)', off.n === 1 && /Add the missing line by hand/.test(off.btn) && fromNote.found && fromNote.btn && fromNote.lv === 'safety', { off, fromNote });
      await beh(page, {}); // the office is another device: its write works
      const setsA0 = await cnt(page, 'jobs/j2/events/' + nid + ':set');
      const r1 = await byHand(page, pw, false);
      const e = await evDoc(page, nid);
      check(vn + ' D9 added by hand: same fixed id, stored note / actor / eventAt, addedByHand + addedBy/Id, marked in the timeline', r1 === true && e && e.addedByHand === true && e.addedById === 'u_owner' && !!e.addedBy && e.by === 'Jordan Cole' && e.byId === 'u_tech1' && e.eventAt === closedAt && e.note === m0.note && /added by hand in place of the missing line/.test(e.txt), e);
      const setsA = await cnt(page, 'jobs/j2/events/' + nid + ':set');
      const r2 = await byHand(page, pw, true);
      check(vn + ' D9 added by hand twice -> written once (second finds it)', r2 === true && setsA === setsA0 + 1 && (await cnt(page, 'jobs/j2/events/' + nid + ':set')) === setsA && (await toastHas(page, 'already saved')) >= 1, { setsA0, setsA });
      const nd2 = await nDoc(page, pw);
      check(vn + ' D9 the office notice records who solved it', nd2 && !!nd2.resolvedAt && nd2.resolvedById === 'u_owner', nd2);
      // the device's pending copy clears on its next retry (the entry exists), banner goes
      await asUser(page, 'u_super'); await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: UNAV } }); // set would still fail: the read finds it
      await page.evaluate(() => { NOTE_RETRY.clear(); }); await page.evaluate(() => hzRelinkPending()); await page.evaluate(() => pendWarnCheck());
      const gone = { mem: await memRec(page, nid), copy: await phoneCopy(page, nid), ban: (await state()).hidden };
      check(vn + ' D9 the pending copy clears on the next retry (entry found at the fixed id); banner gone', !gone.mem && !gone.copy && gone.ban, gone);
      await setOff(page, 0); await beh(page, {});
    }
    // old pending copy without firstFailAt -> counted from when this version first sees it
    await reset(page);
    { const nid = 'immkept_' + P + 'oldp_x'; const t0 = Date.now();
      await page.evaluate(async nid => { const api = await idb(); await api.put('drafts', pendKey('j2', nid), { mode: 'preview', ws: 'legacy', at: new Date().toISOString(), nid, jid: 'j2', note: 'old pending line', by: 'Jordan Cole', byId: 'u_tech1', keptId: 'x' }); }, nid);
      await setOff(page, 10 * DAY);
      await page.evaluate(() => { PEND_LISTED.clear(); }); await page.evaluate(() => draftsRefresh());
      const m = await memRec(page, nid), c = await phoneCopy(page, nid);
      const ff = m && Date.parse(m.firstFailAt);
      check(vn + ' D9 old copy without first-fail time: counted from now (this version), stored on the phone', m && Math.abs(ff - (t0 + 10 * DAY * 1000)) < 120000 && c && c.firstFailAt === m.firstFailAt, { m, c });
      await page.evaluate(() => pendWarnCheck());
      check(vn + ' D9 ... so no warning right away', (await page.evaluate(() => document.getElementById('pendWarn').hidden)));
      await page.evaluate(nid => pendLogDel(nid), nid); await setOff(page, 0);
    }
    // reduced motion: no animation; colour, stripe and thick border stay
    { const ctx2 = await open(b, vp, { reducedMotion: 'reduce' }); const p2 = ctx2.page;
      await p2.evaluate(() => setUser('u_super', true));
      await p2.keyboard.press('Shift'); await W(p2, 100);
      await p2.evaluate(() => { S.notifications.unshift({ id: 'rm_imm', message: 'IMMEDIATE hazard report hzr_r on JOB-1002 is still OPEN — reduced motion.', level: 'immediate', at: new Date().toISOString(), readBy: [], fromId: null, toRole: 'managers', jobId: 'j2' },
        { id: 'rm_safe', message: 'Leak test FAILED on JOB-1002.', level: 'safety', at: new Date().toISOString(), readBy: [], fromId: null, toRole: 'managers', jobId: 'j2' }); renderTop(); openNotifications(); });
      const rm = await p2.evaluate(() => { const i = document.querySelector('.drawer .notif.lv-imm'), s = document.querySelector('.drawer .notif.lv-safe'), bn = document.getElementById('immBan'), bl = document.getElementById('bellBtn');
        return { imm: getComputedStyle(i).animationName, safe: getComputedStyle(s).animationName, ban: getComputedStyle(bn).animationName, bell: getComputedStyle(bl).animationName, bw: getComputedStyle(i).borderTopWidth, stripe: getComputedStyle(i, '::before').backgroundImage, banShown: !bn.hidden, snd: window.__snd.length }; });
      check(vn + ' D11 reduced motion: no pulsing / sheen (notices, banner, bell); thick border + stripe stay', rm.imm === 'none' && rm.safe === 'none' && rm.ban === 'none' && rm.bell === 'none' && rm.bw === '3px' && /repeating-linear-gradient/.test(rm.stripe) && rm.banShown, rm);
      check(vn + ' D11 reduced motion does not stop the sound', rm.snd > 0, rm.snd);
      await W(p2, 450); await p2.screenshot({ path: SHOT + 't18_d11_reduced_' + vn + '.png' });
      const pe2 = ctx2.log.filter(l => l.startsWith('pageerror'));
      check(vn + ' no page errors (reduced-motion page)', pe2.length === 0, pe2);
      await p2.context().close(); }

    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
