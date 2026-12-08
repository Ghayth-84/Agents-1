// Round 1n tests: W1 (actor = who caused the event), W2 (stored entry wins as one whole record), W3 (eventAt), S1 (old per-person keys moved), S2 (unknown user name), S3 (no phone read when no copy can exist). Harness copied from t15.
// W3 (auth then refused: one refused toast), S2 (no put after a refusal), S3 (Reset vs a running retry), S1 (memory-only note).
const h = require('./h3');
const fs = require('fs');
// VERIFY_TIMEOUT shortened to 400 ms here (WRITE_TIMEOUT 1500 ms as in h3), so the shorter re-read limit can be measured.
const html = fs.readFileSync(require('./paths').APP, 'utf8').replace('const WRITE_TIMEOUT = 20000;', 'const WRITE_TIMEOUT = 1500;').replace('const VERIFY_TIMEOUT = 8000;', 'const VERIFY_TIMEOUT = 400;');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info).slice(0, 900) : '')); };
const toasts = p => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(t => (t.classList.contains('bad') ? '[bad] ' : '[ok] ') + t.textContent.trim()));
const clearToasts = p => p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
const ago = s => new Date(Date.now() - s * 1000).toISOString();
async function open(browser, vp){
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 600, isMobile: vp.width < 600, deviceScaleFactor: 1 });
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
// hooks: per-path behaviour (setErr {code,message}; setDelayOnce ms; getHang), call counters, fake clock, toast log, collection add failure
const hooks = p => p.evaluate(() => {
  window.__beh = {}; window.__cnt = {}; window.__off = 0;
  const realNow = Date.now.bind(Date); Date.now = () => realNow() + window.__off;
  const inc = k => { window.__cnt[k] = (window.__cnt[k] || 0) + 1; };
  const mkErr = e => Object.assign(new Error(e.message), e.code ? { code: e.code } : {});
  const od = MemDB.prototype.doc;
  MemDB.prototype.doc = function(path){ const d = od.call(this, path); const g = d.get, s = d.set;
    d.get = () => { inc(path + ':get'); for (const [re, b] of Object.entries(window.__beh)){ if (!new RegExp(re).test(path)) continue;
        if (b.getHang) return new Promise(() => {}); }
      return g(); };
    d.set = data => { inc(path + ':set'); for (const [re, b] of Object.entries(window.__beh)){ if (!new RegExp(re).test(path)) continue;
        if (b.setErr) return Promise.reject(mkErr(b.setErr));
        if (b.setDelayOnce){ const ms = b.setDelayOnce; delete b.setDelayOnce; return new Promise((res, rej) => setTimeout(() => s(data).then(res, rej), ms)); } }
      return s(data); };
    return d; };
  const oc = MemDB.prototype.collection;
  MemDB.prototype.collection = function(path){ const q = oc.call(this, path); const a = q.add;
    q.add = data => { for (const [re, b] of Object.entries(window.__beh)){ if (new RegExp(re).test(path) && b.addFail) return Promise.reject(new Error(b.addFail)); } return a(data); };
    return q; };
  window.__toastLog = []; const ot = toast; toast = (m, k, ms) => { window.__toastLog.push(m); return ot(m, k, ms); };
});
const beh = (p, B) => p.evaluate(B => { window.__beh = B || {}; }, B);
const cnt = (p, k) => p.evaluate(k => window.__cnt[k] || 0, k);
const setOff = (p, s) => p.evaluate(s => { window.__off = s * 1000; }, s);
const reset = p => p.evaluate(() => { [NOTE_OK, NOTE_MINE, NOTE_LOGGED, NOTE_RETRY, NOTE_AT, NOTE_TRIED, HZ_RECHECK, HZ_UNTOLD, HZ_IMMLOG, HZ_LATELOG].forEach(m => m.clear()); window.__beh = {}; window.__cnt = {}; window.__off = 0; window.__toastLog = []; delete db.runTransaction; NET.bad = false; try{ renderTop(); }catch(e){} });
const seedRep = (p, id, extra) => p.evaluate(async ([id, extra]) => {
  const base = { jobId: 'j2', equipmentId: 'e4', customerId: 'c4', siteAddress: jobById('j2').siteAddress, immediate: false, attachments: [], status: 'open', by: 'Alex Kim', byId: 'u_appr', byLic: 'G3', supervisorId: null, notifiedIds: [], notifiedRoles: ['managers'] };
  const r = Object.assign(base, extra); await db.doc('hzreports/' + id).set(r);
  const i = S.hzreports.findIndex(x => x.id === id); if (i >= 0) S.hzreports[i] = Object.assign({ id }, r); else S.hzreports.push(Object.assign({ id }, r)); }, [id, extra]);
const closeReps = (p, ids) => p.evaluate(async ids => { for (const id of ids){ await db.doc('hzreports/' + id).set({ status: 'closed', closedReason: 'test end' }); const x = S.hzreports.find(r => r.id === id); if (x){ x.status = 'closed'; delete x.followUpOf; } } }, ids);
const events = (p, jid, re) => p.evaluate(async ([jid, re]) => (await db.collection('jobs/' + jid + '/events').get()).docs.map(d => d.data().note || '').filter(n => new RegExp(re).test(n)), [jid, re]);
const rep = (p, id) => p.evaluate(async id => (await db.doc('hzreports/' + id).get()).data(), id);
const nNotes = (p, id) => p.evaluate(async id => (await db.collection('notifications').get()).docs.filter(d => d.id === id).length, id);
// transaction mock (one at a time, like the real one). __txHangEntry: the next transaction that writes a timeline entry (has `type`)
// never answers, and its write lands after __txHangEntry ms.
const txOn = p => p.evaluate(() => { let chain = Promise.resolve(); window.__txN = 0;
  db.runTransaction = fn => { const run = async () => { window.__txN++; const ops = []; const t = { get: ref => ref.get(), set: (ref, d) => { ops.push([() => ref.set(d), d]); return t; }, update: (ref, d) => { ops.push([() => ref.update(d), d]); return t; } };
    const res = await fn(t);
    if (window.__txHangEntry && ops.some(o => o[1] && o[1].type)){ const ms = window.__txHangEntry; window.__txHangEntry = 0; setTimeout(() => ops.forEach(o => o[0]()), ms); return new Promise(() => {}); }
    for (const o of ops) await o[0](); return res; }; const pr = chain.then(run); chain = Promise.race([pr.catch(() => {}), new Promise(r => setTimeout(r, 3000))]); return pr; }; });
const tell = (p, a, b, hz, bg) => p.evaluate(async ([a, b, hz, bg]) => { const r = S.hzreports.find(x => x.id === b), cur = Object.assign({ id: a }, (await db.doc('hzreports/' + a).get()).data());
  return hzrImmKeptTell(a, r, { status: 'tagged', hazardId: hz }, 'j2', cur, bg); }, [a, b, hz, bg]);
const NOANS = /No answer from the server/;

const mgrClose = (p, id) => p.evaluate(async id => { const pt = { status: 'closed', closedReason: 'manager closed it (test)', closedBy: 'Morgan Lee', closedAt: new Date().toISOString() };
  await db.doc('hzreports/' + id).update(pt); const x = S.hzreports.find(r => r.id === id); if (x) Object.assign(x, pt); }, id);
const chipTxt = p => p.evaluate(() => document.querySelector('#netChip')?.textContent.trim() || '');


// ===== Round 1k tests (t13) =====
const stored = p => p.evaluate(async () => { const api = await idb(); return (await api.keys('drafts', '')).filter(k => k.includes('~nlog')); });
const bg = p => p.evaluate(() => hzRelinkPending());
const st = (p, nid) => p.evaluate(nid => { const s = NOTE_RETRY.get(nid); return s ? { refused: !!s.refused, auth: !!s.auth, told: !!s.told } : null; }, nid);
// "Reload": keep the fake server (MemDB) data, reload the page (the browser keeps IndexedDB / localStorage), put the data back.
async function reloadKeep(page, user){
  const snap = await page.evaluate(() => JSON.stringify(db.cols));
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500);
  await hooks(page);
  await page.evaluate(async ([snap, user]) => { db.cols = JSON.parse(snap); await loadAll(); setUser(user, true); await draftsRefresh(); }, [snap, user]);
  await W(page, 300);
}
const evDoc = (p, jid, nid) => p.evaluate(async ([jid, nid]) => { const d = await db.doc('jobs/' + jid + '/events/' + nid).get(); return d.exists ? d.data() : null; }, [jid, nid]);
const AUTH = { code: 'unauthenticated', message: 'The request does not have valid authentication credentials' };
const DENY = { code: 'permission-denied', message: 'Missing or insufficient permissions' };
const UNAV = { code: 'unavailable', message: 'unavailable (test)' };
const pair = async (page, A, B, tag) => { await seedRep(page, A, { description: tag + ' A IMMEDIATE', at: ago(300), immediate: true });
  await seedRep(page, B, { description: tag + ' B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_' + tag }); };
const setJob = (p, st) => p.evaluate(async st => { const j = jobById('j2'); const old = j.status; j.status = st; await db.doc('jobs/j2').update({ status: st }); return old; }, st);


const ACT = (p, jid, nid) => p.evaluate(async ([jid, nid]) => { const d = await db.doc('jobs/' + jid + '/events/' + nid).get(); if (!d.exists) return null; const x = d.data(); return { by: x.by, byId: x.byId, rb: x.recordedBy, rbId: x.recordedById, meta: timelineItem(Object.assign({ kind: 'event' }, x)).querySelector('.meta').textContent }; }, [jid, nid]);
const sets = (p, nid) => cnt(p, 'jobs/j2/events/' + nid + ':set');
const inList = (p, nid) => p.evaluate(nid => HZ_IMMLOG.has(nid) || HZ_LATELOG.has(nid), nid);
const asUser = async (p, u) => { await p.evaluate(u => setUser(u, true), u); await p.evaluate(() => draftsRefresh()); };
const failEntry = (p, nid) => beh(p, { ['^jobs/j2/events/' + nid + '$']: { setErr: UNAV } });
const setActive = (p, u, v) => p.evaluate(async ([u, v]) => { await db.doc('users/' + u).update({ active: v }); const x = userById(u); if (x) x.active = v; }, [u, v]);
const A_OK = a => a && a.by === 'Jordan Cole' && a.byId === 'u_tech1';

const EV = (p, jid, nid) => p.evaluate(async ([jid, nid]) => { const d = await db.doc('jobs/' + jid + '/events/' + nid).get(); if (!d.exists) return null; const x = d.data(); return Object.assign({}, x, { meta: timelineItem(Object.assign({ kind: 'event' }, x)).querySelector('.meta').textContent }); }, [jid, nid]);
const phoneCopy = (p, nid) => p.evaluate(async nid => { const api = await idb(); const k = (await api.keys('drafts', '')).find(k => k.includes('~pend') && k.includes(encodeURIComponent('~nlog:' + nid))); return k ? await api.get('drafts', k) : null; }, nid);
const memRec = (p, nid) => p.evaluate(nid => { const x = HZ_IMMLOG.get(nid) || HZ_LATELOG.get(nid); return x ? { by: x.by, byId: x.byId, note: x.note, eventAt: x.eventAt, loaded: !!x.loaded } : null; }, nid);
// a tagged trigger report whose red tag was written by Alex Kim (u_appr) at tagAt
const pairT = async (page, A, B, tag, tagAt) => { await seedRep(page, A, { description: tag + ' A IMMEDIATE', at: ago(9000), immediate: true });
  await seedRep(page, B, { description: tag + ' B', at: ago(8000), followUpOf: A, status: 'tagged', hazardId: 'hz_' + tag, taggedBy: 'Alex Kim', taggedById: 'u_appr', taggedAt: tagAt }); };
const isAlex = a => a && a.by === 'Alex Kim' && a.byId === 'u_appr';

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const { page, log } = await open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hooks(page);
    await asUser(page, 'u_tech1'); await W(page, 300);
    const P = vn[0];

    // W1-a: the managers' notice failed (device person Jordan), tablet handed to Priya, retry -> by = red tag author Alex, recordedBy = Priya
    await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
    { const A = P + 'w1a_a', B = P + 'w1a_b', nid = 'immkept_' + A + '_' + B, tagAt = ago(3 * 3600);
      await pairT(page, A, B, P + 'w1a', tagAt);
      await beh(page, { ['^notifications/' + nid + '$']: { setErr: UNAV } });
      await setOff(page, 0); await bg(page);
      const n0 = await nNotes(page, nid), e0 = await EV(page, 'j2', nid);
      await beh(page, null); await asUser(page, 'u_super');
      for (const s of [700, 1400, 2800, 5600]){ await setOff(page, s); await bg(page); }
      const e = await EV(page, 'j2', nid), n1 = await nNotes(page, nid);
      check(vn + ' W1-a notice failed first (no notice, no entry)', n0 === 0 && !e0, { n0, e0 });
      check(vn + ' W1-a retry on Priya\'s tablet: by = red tag author Alex Kim/u_appr, recordedBy = Priya Nandan/u_super', n1 === 1 && isAlex(e) && e.recordedBy === 'Priya Nandan' && e.recordedById === 'u_super', e && { by: e.by, byId: e.byId, rb: e.recordedBy, n1 });
      check(vn + ' W1-a timeline shows "Alex Kim (recorded by Priya Nandan\'s device)"', e && /^Alex Kim \(recorded by Priya Nandan's device\) · /.test(e.meta), e && e.meta);
      await closeReps(page, [A, B]); }

    // W1-a2: entry write failed (pending), handed to Priya, retry -> by = Alex (stored from p), recordedBy = Priya
    await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
    { const A = P + 'w1p_a', B = P + 'w1p_b', nid = 'immkept_' + A + '_' + B;
      await pairT(page, A, B, P + 'w1p', ago(3600)); await failEntry(page, nid);
      await setOff(page, 0); await bg(page);
      const m = await memRec(page, nid), pc = await phoneCopy(page, nid);
      await beh(page, null); await asUser(page, 'u_super'); await setOff(page, 40); await bg(page);
      const e = await EV(page, 'j2', nid);
      check(vn + ' W1-a2 pending entry stored with actor Alex (from p), not the device person Jordan', isAlex(m) && pc && pc.by === 'Alex Kim' && pc.byId === 'u_appr', { m, pc });
      check(vn + ' W1-a2 written on Priya\'s tablet: by = Alex, recordedBy = Priya, note shown', isAlex(e) && e.recordedById === 'u_super' && /recorded by Priya Nandan's device/.test(e.meta), e && { by: e.by, rb: e.recordedBy, meta: e.meta });
      await closeReps(page, [A, B]); }

    // W1-b: another device with no copy (nothing pending, Priya runs the check) -> by = Alex from p
    await reset(page); await clearToasts(page); await asUser(page, 'u_super');
    { const A = P + 'w1b_a', B = P + 'w1b_b', nid = 'immkept_' + A + '_' + B;
      await pairT(page, A, B, P + 'w1b', ago(3600));
      const pc0 = await phoneCopy(page, nid);
      await setOff(page, 0); await bg(page);
      const e = await EV(page, 'j2', nid);
      check(vn + ' W1-b no copy on this device: by = Alex Kim from the report (p), recordedBy = Priya', !pc0 && isAlex(e) && e.recordedById === 'u_super', e && { by: e.by, rb: e.recordedBy });
      await closeReps(page, [A, B]); }

    // W1-c: closed as not a hazard by a manager -> by = the closer (from p)
    await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
    { const A = P + 'w1c_a', B = P + 'w1c_b', nid = 'immkept_' + A + '_' + B, cAt = ago(1800);
      await seedRep(page, A, { description: 'w1c A IMMEDIATE', at: ago(9000), immediate: true });
      await seedRep(page, B, { description: 'w1c B', at: ago(8000), followUpOf: A, status: 'closed', closedReason: 'no hazard', closedBy: 'Priya Nandan', closedById: 'u_super', closedAt: cAt });
      await setOff(page, 0); await bg(page);
      const e = await EV(page, 'j2', nid);
      check(vn + ' W1-c chain closed as not a hazard: by = the closer Priya/u_super (device person Jordan), eventAt = closedAt', e && e.by === 'Priya Nandan' && e.byId === 'u_super' && e.recordedById === 'u_tech1' && e.eventAt === cAt, e && { by: e.by, rb: e.recordedBy, eventAt: e.eventAt, cAt });
      await closeReps(page, [A, B]); }

    // W1-d: lateupd -> by = the update's author (Alex Kim, seedRep default), eventAt = the update's creation time; device person Priya
    await reset(page); await clearToasts(page); await asUser(page, 'u_super');
    { const A = P + 'w1d_a', B = P + 'w1d_b', nid = 'lateupd_' + B, upAt = ago(5400);
      await seedRep(page, A, { description: 'w1d handled A', at: ago(9000), status: 'tagged', hazardId: 'hz_w1d', taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: ago(8000) });
      await seedRep(page, B, { description: 'w1d update', at: upAt, followUpOf: A });
      await setOff(page, 0); await bg(page);
      const e = await EV(page, 'j2', nid);
      check(vn + ' W1-d lateupd: by = the update author Alex Kim/u_appr, recordedBy = Priya, eventAt = update created', isAlex(e) && e.recordedById === 'u_super' && e.eventAt === upAt, e && { by: e.by, rb: e.recordedBy, eventAt: e.eventAt, upAt });
      await closeReps(page, [A, B]); }

    // W1-e: fallback — p has no person -> the person using the app (and eventAt = the tell start)
    await reset(page); await clearToasts(page); await asUser(page, 'u_super');
    { const A = P + 'w1e_a', B = P + 'w1e_b', nid = 'immkept_' + A + '_' + B;
      await pair(page, A, B, P + 'w1e');
      const t0 = await page.evaluate(() => Date.now());
      const r = await tell(page, A, B, 'hz', false);
      const t1 = await page.evaluate(() => Date.now());
      const e = await EV(page, 'j2', nid), ea = e && Date.parse(e.eventAt);
      check(vn + ' W1-e p without a person: by = the person using the app (Priya), eventAt = the tell start', r === 'told' && e && e.byId === 'u_super' && ea >= t0 - 1000 && ea <= t1 + 1000 && !/recorded by|saved/.test(e.meta), e && { r, by: e.by, eventAt: e.eventAt, meta: e.meta });
      await closeReps(page, [A, B]); }

    // W2: A's entry pending for K (note about report r1, by Jordan), then Priya closes r2 -> the written entry is A's stored record
    for (const variant of ['memory', 'phone']){
      await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
      const K = P + 'w2' + variant[0] + '_k', R1 = P + 'w2' + variant[0] + '_r1', R2 = P + 'w2' + variant[0] + '_r2', nid = 'immkept_' + K + '_' + R1; /* round 2a (D10): one id per cause */
      await seedRep(page, K, { description: 'w2 K IMMEDIATE', at: ago(9000), immediate: true });
      await seedRep(page, R1, { description: 'w2 r1', at: ago(8000), followUpOf: K });
      await seedRep(page, R2, { description: 'w2 r2', at: ago(7000), followUpOf: K });
      await failEntry(page, nid);
      const r1 = await tell(page, K, R1, 'hz', false);
      const m1 = await memRec(page, nid), pc1 = await phoneCopy(page, nid);
      // B (Priya) closes r2 as not a hazard; the entry fails again -> the stored record must stay A's whole record
      await asUser(page, 'u_super');
      const pClose = { status: 'closed', closedReason: 'no hazard', closedBy: 'Priya Nandan', closedById: 'u_super', closedAt: new Date().toISOString() };
      /* round 2a (D10): a second tell for the SAME id (same cause r1) by another person with another note — the stored record wins whole */
      const tellC = (cause) => page.evaluate(async ([K, R2, pc]) => { const r = S.hzreports.find(x => x.id === R2), cur = Object.assign({ id: K }, (await db.doc('hzreports/' + K).get()).data()); return hzrImmKeptTell(K, r, pc, 'j2', cur, false); }, [K, cause || R1, pClose]);
      await tellC();
      const m2 = await memRec(page, nid), pc2 = await phoneCopy(page, nid);
      if (variant === 'phone') await page.evaluate(nid => HZ_IMMLOG.delete(nid), nid); // only the phone copy is left
      await beh(page, null); await page.evaluate(nid => { NOTE_FLW && NOTE_FLW.delete && NOTE_FLW.delete(nid); }, nid);
      const r3 = await tellC();
      const e = await EV(page, 'j2', nid);
      const aNote = new RegExp('red tag written from report ' + R1);
      check(`${vn} W2 (${variant}) first tell by Jordan pending with his note (r1)`, r1 === 'told' && m1 && m1.byId === 'u_tech1' && aNote.test(m1.note) && pc1 && aNote.test(pc1.note), { r1, m1, pc1 });
      check(`${vn} W2 (${variant}) Priya's failed close of r2: stored record still Jordan's whole record (note r1, by Jordan, same eventAt)`, m2 && m2.byId === 'u_tech1' && aNote.test(m2.note) && m2.eventAt === m1.eventAt && pc2 && pc2.byId === 'u_tech1' && aNote.test(pc2.note) && pc2.eventAt === pc1.eventAt, { m2, pc2 });
      check(`${vn} W2 (${variant}) entry written = Jordan's stored note + actor + eventAt (not Priya's note), recordedBy Priya`, e && aNote.test(e.note) && !/closed as not a hazard/.test(e.note) && e.byId === 'u_tech1' && e.recordedById === 'u_super' && e.eventAt === m1.eventAt, e && { r3, note: e.note, by: e.by, rb: e.recordedBy, eventAt: e.eventAt });
      /* round 2a (D10): a different cause (r2, closed by Priya) gets its own notice and its own line, with Priya as the actor */
      const r4 = await tellC(R2); const e4 = await EV(page, 'j2', 'immkept_' + K + '_' + R2);
      check(`${vn} W2 (${variant}) D10: the other cause r2 gets its own line (Priya, "closed as not a hazard")`, r4 === 'told' && e4 && e4.byId === 'u_super' && /closed as not a hazard/.test(e4.note) && e4.causeReportId === R2, e4 && { r4, note: e4.note, by: e4.by });
      await closeReps(page, [K, R1, R2]); }

    // W3: eventAt kept across retries and a reload; timeline order uses eventAt; "saved ... later" shown
    await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
    { const A = P + 'w3_a', B = P + 'w3_b', nid = 'immkept_' + A + '_' + B, tagAt = ago(2 * 3600);
      await pairT(page, A, B, P + 'w3', tagAt); await failEntry(page, nid);
      await setOff(page, 0); await bg(page); const e1 = (await memRec(page, nid))?.eventAt;
      await setOff(page, 40); await bg(page); await setOff(page, 200); await bg(page);
      const e2 = (await memRec(page, nid))?.eventAt, pc = await phoneCopy(page, nid);
      await reloadKeep(page, 'u_super');
      const e3 = await memRec(page, nid);
      await failEntry(page, nid); await bg(page); await beh(page, null);
      await setOff(page, 3000); await bg(page);
      const e = await EV(page, 'j2', nid);
      check(vn + ' W3 eventAt = the red tag time, kept over 3 failed retries + phone copy + reload', e1 === tagAt && e2 === tagAt && pc && pc.eventAt === tagAt && e3 && e3.loaded && e3.eventAt === tagAt, { e1, e2, pc: pc && pc.eventAt, e3, tagAt });
      check(vn + ' W3 written entry has eventAt (event) and at (write time, later)', e && e.eventAt === tagAt && Date.parse(e.at) - Date.parse(tagAt) > 2 * 3600 * 1000 - 5000, e && { eventAt: e.eventAt, at: e.at });
      const gapH = e ? Math.round(Math.round((Date.parse(e.at) - Date.parse(e.eventAt)) / 60000) / 60) : -1;
      check(vn + ' W3 timeline shows the event time (red tag time) and "saved N h later" (N from at - eventAt)', e && gapH >= 2 && e.meta.endsWith('· saved ' + gapH + ' h later'), e && { meta: e.meta, gapH });
      // order: a marker event recorded 1 h ago (between the red tag time and the write time) must come AFTER this entry
      const ord = await page.evaluate(([nid]) => { const s = S.jobSub.j2 = S.jobSub.j2 || emptySub();
        s.events.push({ id: 'mark_w3', type: 'note', note: 'MARKER W3', at: new Date(Date.now() - 3600 * 1000).toISOString(), by: 'x' });
        const w = jobTimeline(jobById('j2'), s); const t = [...w.querySelectorAll('.ev')].map(x => x.textContent);
        const iE = t.findIndex(x => x.includes('left OPEN') && /saved \d+ h later/.test(x)), iM = t.findIndex(x => x.includes('MARKER W3'));
        s.events = s.events.filter(e => e.id !== 'mark_w3'); return { iE, iM }; }, [nid]);
      check(vn + ' W3 timeline order uses eventAt (entry before a marker saved 1 h ago)', ord.iE >= 0 && ord.iM >= 0 && ord.iE < ord.iM, ord);
      await closeReps(page, [A, B]); }
    await asUser(page, 'u_tech1');

    // S1 + S2: old per-person (1k/1l) copies of ANY person moved once to the ~pend keys
    await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
    { const r = await page.evaluate(async P => {
        const api = await idb(); const mk = (u, id) => 'preview|legacy|' + encodeURIComponent(u) + '|j2|' + encodeURIComponent('~nlog:immkept_' + id);
        const at0 = new Date(Date.now() - 4 * 3600 * 1000).toISOString();
        const old = (u, id) => ({ mode: 'preview', ws: 'legacy', user: u, at: at0, nid: 'immkept_' + id, jid: 'j2', note: 'old note ' + id, keptId: id });
        await api.put('drafts', mk('u_appr', P + 's1'), old('u_appr', P + 's1'));
        await api.put('drafts', mk('u_gone', P + 's2'), old('u_gone', P + 's2'));
        const liveK = 'live|legacy|u_appr|j2|' + encodeURIComponent('~nlog:immkept_' + P + 's1l');
        await api.put('drafts', liveK, Object.assign(old('u_appr', P + 's1l'), { mode: 'live' }));
        PEND_MOVED = ''; // round 1o S6: the move runs once per page; old copies exist before a page loads, so act as a fresh page
        await draftsRefresh(); await new Promise(r => setTimeout(r, 200));
        const ks = await api.keys('drafts', '');
        const nk = id => ks.find(k => k.startsWith('preview|legacy|~pend|') && k.includes(encodeURIComponent('~nlog:immkept_' + id)));
        const g = async id => { const k = nk(id); return k ? await api.get('drafts', k) : null; };
        const out = { s1: await g(P + 's1'), s2: await g(P + 's2'), oldLeft: ks.filter(k => k === mk('u_appr', P + 's1') || k === mk('u_gone', P + 's2')), liveLeft: ks.includes(liveK),
          m1: HZ_IMMLOG.get('immkept_' + P + 's1'), m2: HZ_IMMLOG.get('immkept_' + P + 's2') };
        out.m1 = out.m1 && { by: out.m1.by, byId: out.m1.byId, loaded: out.m1.loaded, eventAt: out.m1.eventAt }; out.m2 = out.m2 && { by: out.m2.by, byId: out.m2.byId };
        await api.del('drafts', liveK); out.at0 = at0; return out; }, P);
      check(vn + ' S1 old key of another person (Alex, u_appr) moved to the ~pend key, actor kept, old key removed', r.s1 && r.s1.by === 'Alex Kim' && r.s1.byId === 'u_appr' && r.s1.note === 'old note ' + P + 's1' && r.oldLeft.length === 0 && r.m1 && r.m1.loaded && r.m1.byId === 'u_appr', r);
      check(vn + ' S1 old key of the other mode (live) is not touched', r.liveLeft, r.liveLeft);
      // round 1o S2: a pre-1n copy has no real event time -> NO eventAt (was: eventAt = the old copy time)
      check(vn + ' S1 moved copy has NO eventAt (no event time was stored then; round 1o S2)', r.s1 && !('eventAt' in r.s1) && r.m1 && !r.m1.eventAt, { s1: r.s1 && r.s1.eventAt, m1: r.m1 && r.m1.eventAt, at0: r.at0 });
      check(vn + ' S2 unknown person: by = "Unknown user (u_gone)", never empty', r.s2 && r.s2.by === 'Unknown user (u_gone)' && r.s2.byId === 'u_gone' && r.m2 && r.m2.by === 'Unknown user (u_gone)', { s2: r.s2, m2: r.m2 });
      // the moved entry is written by the next retry with the stored actor (pendActor/pendStored sees it)
      await setOff(page, 0); await bg(page);
      const e = await EV(page, 'j2', 'immkept_' + P + 's1'), e2 = await EV(page, 'j2', 'immkept_' + P + 's2');
      check(vn + ' S1 the moved entries are written with their stored actor (Alex / Unknown user), recordedBy Jordan', e && e.by === 'Alex Kim' && e.byId === 'u_appr' && e.recordedById === 'u_tech1' && e.note === 'old note ' + P + 's1' && e2 && e2.by === 'Unknown user (u_gone)', { e: e && { by: e.by, rb: e.recordedBy, note: e.note }, e2: e2 && e2.by });
      const again = await page.evaluate(async () => { await draftsRefresh(); const api = await idb(); return (await api.keys('drafts', '')).filter(k => k.includes('~nlog') && !k.includes('~pend')); });
      check(vn + ' S1 one-time: nothing left under old keys after another load', again.length === 0, again); }

    // S3: no phone-store read in pendStored when no copy can exist; a read when one does
    await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
    { const r = await page.evaluate(async P => {
        /* round 2a: wait for a person-switch draft refresh still running (its pendLogLoad reads every copy — not the read measured here) */
        for (let i = 0; i < 50 && DRAFT_REFRESH; i++){ try{ await DRAFT_REFRESH; }catch(e){} await new Promise(r => setTimeout(r, 20)); }
        const api = await idb(); const og = api.get; const seen = []; api.get = function(st, k){ seen.push(k); return og.apply(this, arguments); };
        try{
          const listed = PEND_LISTED.has(pendPrefix());
          const a = await pendStored('j2', 'immkept_' + P + 's3none'); const nNone = seen.filter(k => k.includes('s3none')).length;
          const c = pendCtx(); await pendLogPut('immkept_' + P + 's3have', Object.assign({ jid: 'j2', note: 'n', keptId: P + 's3have' }, c));
          HZ_IMMLOG.delete('immkept_' + P + 's3have'); seen.length = 0;
          const b = await pendStored('j2', 'immkept_' + P + 's3have'); const nHave = seen.filter(k => k.includes('s3have')).length;
          await pendLogDel('immkept_' + P + 's3have'); { const ks = await api.keys('drafts', pendPrefix()); for (const k of ks) if (k.includes('s3have')) await api.del('drafts', k); }
          return { listed, a, nNone, b: b && b.byId, nHave };
        } finally { api.get = og; } }, P);
      check(vn + ' S3 prefix listed at start; no copy possible -> no phone read, null', r.listed && r.a === null && r.nNone === 0, r);
      check(vn + ' S3 control: a copy that exists (not in memory) is read from the phone', r.b === 'u_tech1' && r.nHave === 1, r); }

    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
