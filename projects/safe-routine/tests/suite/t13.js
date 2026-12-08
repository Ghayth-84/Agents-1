// (harness copied from t12) Round 1j fix tests: W1 (immkept_ entry kept on its own retry list after the report is closed), S1 (already-exists = re-read),
// S2 (unauthenticated = own kind "auth"), S3 (decideExpense: offline first, busy by code), S4 (refused timeline entry).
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

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const { page, log } = await open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hooks(page);
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);
    const P = vn[0];
    const AUTH = { code: 'unauthenticated', message: 'The request does not have valid authentication credentials' };
    const DENY = { code: 'permission-denied', message: 'Missing or insufficient permissions' };
    const UNAV = { code: 'unavailable', message: 'unavailable (test)' };

    // ===== W1a: background managers' notice, sign-in expired -> retried at the 10-min pace, sent once when auth works, ONE toast =====
    await reset(page); await clearToasts(page);
    { const A = P + 'w1a_a', B = P + 'w1a_b', nid = 'immkept_' + A + '_' + B;
      await seedRep(page, A, { description: 'W1a A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'W1a B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_w1a' });
      await beh(page, { ['^notifications/' + nid + '$']: { setErr: AUTH } });
      const seen = [];
      for (const s of [0, 31, 200, 599, 601, 900, 1199]){ await setOff(page, s); await bg(page); seen.push(await cnt(page, 'notifications/' + nid + ':set')); }
      const s1 = await st(page, nid);
      await beh(page, null);
      for (const s of [1202, 1900, 2600]){ await setOff(page, s); await bg(page); }
      const tl = await page.evaluate(() => window.__toastLog.slice()), notes = await nNotes(page, nid), ev = (await events(page, 'j2', `IMMEDIATE hazard report ${A} left OPEN`)).length;
      check(vn + ' W1 notice auth (background): not refused, tries only every 10 min (0, 601, 1202 s), sent ONCE when sign-in works, ONE toast',
        JSON.stringify(seen) === JSON.stringify([1, 1, 1, 1, 2, 2, 2]) && s1 && !s1.refused && s1.auth && notes === 1 && ev === 1
          && tl.length === 1 && /sign-in has expired.*every 10 minutes.*call them now/.test(tl[0]), { seen, s1, notes, ev, tl });
      await closeReps(page, [A, B]); }

    // ===== W1b: timeline entry, sign-in expired -> kept on the list, 10-min retry, written once; ONE entry toast =====
    await reset(page); await clearToasts(page);
    { const A = P + 'w1b_a', B = P + 'w1b_b', nid = 'immkept_' + A + '_' + B;
      await seedRep(page, A, { description: 'W1b A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'W1b B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_w1b' });
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: AUTH } });
      const k = 'jobs/j2/events/' + nid + ':set', seen = [];
      for (const s of [0, 31, 152, 599, 601, 1100]){ await setOff(page, s); await bg(page); seen.push(await cnt(page, k)); }
      const mid = await page.evaluate(nid => ({ list: HZ_IMMLOG.has(nid), refused: !!NOTE_RETRY.get(nid)?.refused }), nid);
      const sk = await stored(page);
      await mgrClose(page, A); await beh(page, null);
      await setOff(page, 1300); await bg(page); await setOff(page, 2000); await bg(page);
      const ev = (await events(page, 'j2', `IMMEDIATE hazard report ${A} left OPEN`)).length, tl = await page.evaluate(() => window.__toastLog.slice());
      const end = await page.evaluate(nid => HZ_IMMLOG.has(nid), nid), sk2 = await stored(page);
      check(vn + ' W1 entry auth (background): kept on the list (not refused), tries 0, 601 s only, written ONCE after sign-in works, ONE toast',
        JSON.stringify(seen) === JSON.stringify([1, 1, 1, 1, 2, 2]) && mid.list && !mid.refused && ev === 1 && !end
          && tl.length === 1 && /WAS sent, but its job timeline entry couldn't be recorded yet — your sign-in has expired.*every 10 minutes/.test(tl[0]), { seen, mid, ev, end, tl });
      check(vn + ' W2 the pending entry was kept on this phone while missing, and removed after it was written', sk.some(x => x.includes(nid)) && !sk2.some(x => x.includes(nid)), { sk, sk2 });
      await closeReps(page, [A, B]); }

    // ===== W2a: immkept_ entry survives a reload; the report was closed meanwhile; written exactly once =====
    await reset(page); await clearToasts(page);
    { const A = P + 'w2a_a', B = P + 'w2a_b', nid = 'immkept_' + A + '_' + B;
      await seedRep(page, A, { description: 'W2a A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'W2a B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_w2a' });
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: UNAV } });
      await setOff(page, 0); await bg(page);
      const sk = await stored(page), rec = await page.evaluate(async k => (await (await idb()).get('drafts', k)), sk.find(x => x.includes(nid)));
      await beh(page, null); await mgrClose(page, A);
      await reloadKeep(page, 'u_tech1');
      const after = await page.evaluate(nid => ({ has: HZ_IMMLOG.has(nid), loaded: !!HZ_IMMLOG.get(nid)?.loaded, ok: NOTE_OK.has(nid) }), nid);
      await bg(page); await bg(page);
      const ev = (await events(page, 'j2', `IMMEDIATE hazard report ${A} left OPEN`)).length, notes = await nNotes(page, nid), flag = !!(await rep(page, A)).immKeptToldAt;
      const sk2 = await stored(page), gone = await page.evaluate(nid => !HZ_IMMLOG.has(nid), nid);
      const recKeys = rec ? Object.keys(rec).sort() : [];
      // Round 1m W1: the copy is keyed by mode + workspace only (no person in the key) and carries the actor (by / byId).
      const skKey = sk.find(x => x.includes(nid)) || '';
      check(vn + ' W2 immkept_ pending entry stored with ids + app text + actor only (mode/ws tags, key without the person)', !!rec && JSON.stringify(recKeys) === JSON.stringify(['at', 'by', 'byId', 'causeId', 'eventAt', 'firstFailAt', 'jid', 'keptId', 'mode', 'nid', 'note', 'ws']) /* round 1n W3: + eventAt; round 2a: + causeId (D10), firstFailAt (D9) */ && rec.mode === 'preview' && rec.by === 'Jordan Cole' && rec.byId === 'u_tech1' && rec.jid === 'j2' && skKey.startsWith('preview|legacy|~pend|') && !skKey.includes('u_tech1'), { rec, skKey });
      check(vn + ' W2 after a reload (report closed meanwhile): loaded back, entry written exactly ONCE, notice not sent again, flag written, phone copy removed',
        after.has && after.loaded && !after.ok && ev === 1 && notes === 1 && flag && !sk2.some(x => x.includes(nid)) && gone, { after, ev, notes, flag, sk2 });
      await closeReps(page, [A, B]); }

    // ===== W2b: lateupd_ entry survives a reload after the update was handled; written exactly once =====
    await reset(page); await clearToasts(page);
    { const A = P + 'w2b_a', U = P + 'w2b_u', nid = 'lateupd_' + U;
      await seedRep(page, A, { description: 'W2b handled A', at: ago(300), status: 'tagged', hazardId: 'hz_w2b', taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: ago(200) });
      await seedRep(page, U, { description: 'W2b update', at: ago(100), followUpOf: A });
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: UNAV } });
      await setOff(page, 0); await bg(page);
      const pre = await page.evaluate(nid => ({ ok: NOTE_OK.has(nid), list: HZ_LATELOG.has(nid) }), nid), sk = await stored(page);
      await beh(page, null); await mgrClose(page, U);
      await reloadKeep(page, 'u_tech1');
      const after = await page.evaluate(nid => ({ has: HZ_LATELOG.has(nid), loaded: !!HZ_LATELOG.get(nid)?.loaded }), nid);
      await bg(page); await bg(page);
      const ev = (await events(page, 'j2', `Update to an already handled hazard report \\(report ${U}\\)`)).length, notes = await nNotes(page, nid), flag = !!(await rep(page, U)).handledChainToldAt;
      const sk2 = await stored(page);
      check(vn + ' W2 lateupd_ entry: stored, loaded after a reload (update handled meanwhile), written exactly ONCE, notice not sent again, phone copy removed',
        pre.ok && pre.list && sk.some(x => x.includes(nid)) && after.has && after.loaded && ev === 1 && notes === 1 && flag && !sk2.some(x => x.includes(nid)), { pre, sk, after, ev, notes, flag, sk2 });
      await closeReps(page, [A, U]); }

    // ===== W2c: removed on a real refusal (S4 wording) =====
    await reset(page); await clearToasts(page);
    { const A = P + 'w2c_a', B = P + 'w2c_b', nid = 'immkept_' + A + '_' + B;
      await seedRep(page, A, { description: 'W2c A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'W2c B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_w2c' });
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: UNAV } });
      await setOff(page, 0); await bg(page); const sk = await stored(page);
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: DENY } });
      for (const s of [40, 200, 900, 1600]){ await setOff(page, s); await bg(page); }
      const sk2 = await stored(page), m = await page.evaluate(nid => HZ_IMMLOG.has(nid), nid), tl = await page.evaluate(() => window.__toastLog.slice()), n = await cnt(page, 'jobs/j2/events/' + nid + ':set');
      const lr = await page.evaluate(nid => !!HZ_IMMLOG.get(nid)?.refused, nid);
      const pw = await page.evaluate(async nid => { const d = await db.doc('notifications/pendwarn_' + nid).get(); return d.exists ? d.data() : null; }, nid); /* r2g S5 */
      check(vn + ' W2 refused entry (r2f W3): KEPT on the list and the phone, marked refused, not written again', sk.some(x => x.includes(nid)) && sk2.some(x => x.includes(nid)) && m && lr && n === 2, { sk, sk2, m, lr, n });
      check(vn + ' S4 wording (r2f W3, r2g W1): ONE toast "The managers\' notice about report … WAS sent, but its job timeline entry couldn\'t be recorded — … The office is being told and will add the line by hand."; r2g S5: the office pendwarn notice was created',
        tl.filter(t => t === `The managers' notice about report ${A} WAS sent, but its job timeline entry couldn't be recorded — the server refused it (permission or settings). The office is being told and will add the line by hand. Your work is not blocked.`).length === 1 && tl.length === 1
          && !!pw && pw.kind === 'pendwarn' && pw.pend && pw.pend.eid === nid, { tl, pw: !!pw });
      await beh(page, null); await page.evaluate(nid => pendLogDel(nid), nid); await closeReps(page, [A, B]); }

    // ===== W2d (changed in round 1l, owner decision W1): NOT removed when the job is done; ordinary drafts still are =====
    await reset(page); await clearToasts(page);
    { const A = P + 'w2d_a', B = P + 'w2d_b', nid = 'immkept_' + A + '_' + B;
      await seedRep(page, A, { description: 'W2d A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'W2d B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_w2d' });
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: UNAV } });
      await setOff(page, 0); await bg(page); const sk = await stored(page);
      // an ordinary draft of the same job, so we can see only the draft goes
      const dk = await page.evaluate(async () => { const k = draftKeyOf(draftScope(), 'j2', 'w2dtest'); await (await idb()).put('drafts', k, Object.assign(draftScope(), { at: now(), v: {} })); return k; });
      const prevStatus = await page.evaluate(() => { const j = jobById('j2'); const s = j.status; j.status = 'completed'; return s; });
      await page.evaluate(() => draftsRefresh());
      const sk2 = await stored(page), m = await page.evaluate(nid => HZ_IMMLOG.has(nid), nid), dGone = await page.evaluate(async k => (await (await idb()).get('drafts', k)) === undefined, dk);
      check(vn + ' W2 job done (completed): the ordinary draft is deleted, the pending entry is KEPT (phone copy and list) — round 1l W1', sk.some(x => x.includes(nid)) && sk2.some(x => x.includes(nid)) && m && dGone, { sk, sk2, m, dGone });
      // the background retry keeps trying it while the job is done, and writes it once
      await setOff(page, 40); await bg(page);
      const m2 = await page.evaluate(nid => HZ_IMMLOG.has(nid), nid);
      await beh(page, null); await setOff(page, 200); await bg(page); await setOff(page, 400); await bg(page);
      const m3 = await page.evaluate(nid => HZ_IMMLOG.has(nid), nid), sk3 = await stored(page), ev = (await events(page, 'j2', `IMMEDIATE hazard report ${A} left OPEN`)).length;
      await page.evaluate(s => { jobById('j2').status = s; }, prevStatus);
      check(vn + ' W2 background retry keeps a pending entry of a completed job, then writes it ONCE (list + phone cleared)', m2 && !m3 && !sk3.some(x => x.includes(nid)) && ev === 1, { m2, m3, sk3, ev });
      await beh(page, null); await closeReps(page, [A, B]); }

    // ===== W2e: not deleted when a field job is reassigned (only "done" deletes it) =====
    await reset(page); await clearToasts(page);
    { const A = P + 'w2e_a', B = P + 'w2e_b', nid = 'immkept_' + A + '_' + B;
      await seedRep(page, A, { description: 'W2e A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'W2e B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_w2e' });
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: UNAV } });
      await setOff(page, 0); await bg(page);
      const prev = await page.evaluate(() => { const j = jobById('j2'); const t = j.technicianId; j.technicianId = 'u_tech2'; return t; });
      await page.evaluate(() => draftsRefresh());
      const sk = await stored(page);
      await page.evaluate(t => { jobById('j2').technicianId = t; }, prev);
      check(vn + ' W2 job reassigned (not done): the pending entry is kept', sk.some(x => x.includes(nid)), { sk });
      await beh(page, null); await setOff(page, 100); await bg(page); await closeReps(page, [A, B]); }

    // ===== S: already-exists in createDocR: LAST_WRITE kind and toast agree ("network") =====
    await reset(page); await clearToasts(page);
    { const r = await page.evaluate(async () => {
        window.__beh = { '^hzreports/s13_cd$': { setErr: { code: 'already-exists', message: 'Document already exists' } } };
        const x = await createDocR('hzreports/s13_cd', { description: 'x' }, false, false); window.__beh = {};
        return { kind: x.kind, lw: LAST_WRITE && LAST_WRITE.kind, path: LAST_WRITE && LAST_WRITE.path, tl: window.__toastLog.slice(), bad: NET.bad }; });
      check(vn + ' S already-exists not found on re-read: result kind, LAST_WRITE kind and toast all say network (no "refused")',
        r.kind === 'network' && r.lw === 'network' && r.path === 'hzreports/s13_cd' && r.tl.length === 1 && /check your connection/.test(r.tl[0]) && !/refus/.test(r.tl[0]), r); }

    // ===== S: foreground chain close -> exactly ONE "call them now" toast (refused / auth); no later second toast =====
    for (const [kn, E] of [['refused', DENY], ['auth', AUTH]]){
      await reset(page); await clearToasts(page);
      const A = P + 'fg' + kn + '_a', B = P + 'fg' + kn + '_b', nid = 'immkept_' + A + '_' + B;
      await seedRep(page, A, { description: 'FG A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'FG B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_fg' + kn });
      await beh(page, { ['^notifications/' + nid + '$']: { setErr: E } });
      await page.evaluate(([a, b, hz]) => hzrCloseChain(S.hzreports.find(x => x.id === b), { status: 'tagged', hazardId: hz }, 'j2', {}), [A, B, 'hz_fg' + kn]);
      const tl1 = await page.evaluate(() => window.__toastLog.slice());
      // background retries while it still fails: no second toast
      for (const s of [40, 700, 1400]){ await setOff(page, s); await bg(page); }
      const tl2 = await page.evaluate(() => window.__toastLog.slice());
      const call = tl2.filter(t => /call them now/.test(t));
      let sentLater = null;
      if (kn === 'auth'){ await beh(page, null); await setOff(page, 2100); await bg(page); sentLater = await nNotes(page, nid); }
      check(`${vn} S foreground chain close, notice ${kn}: exactly ONE toast (the summary, "call them now"), none later` + (kn === 'auth' ? '; sent once when sign-in works' : ''),
        tl1.length === 1 && /^Report .* was marked IMMEDIATE/.test(tl1[0]) && /call them now/.test(tl1[0]) && tl2.length === 1 && call.length === 1 && (kn !== 'auth' || sentLater === 1), { tl1, tl2, sentLater });
      await beh(page, null); await closeReps(page, [A, B]); }

    // ===== W2f: "Reset example data" removes stored pending entries and the lists =====
    await reset(page); await clearToasts(page);
    { const A = P + 'w2f_a', B = P + 'w2f_b', nid = 'immkept_' + A + '_' + B;
      await seedRep(page, A, { description: 'W2f A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'W2f B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_w2f' });
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: UNAV } });
      await setOff(page, 0); await bg(page);
      await page.evaluate(() => HZ_LATELOG.set('lateupd_x', { jid: 'j2', note: 'x', repId: 'x' }));
      const sk = await stored(page);
      await beh(page, null);
      const ok = await page.evaluate(async () => { const cb = confirmBox; confirmBox = async () => true; try{ return await resetExampleData(); } finally{ confirmBox = cb; } });
      const sk2 = await stored(page), m = await page.evaluate(() => HZ_IMMLOG.size + HZ_LATELOG.size);
      check(vn + ' W2 Reset example data: stored pending entries and both lists are cleared', ok && sk.some(x => x.includes(nid)) && sk2.length === 0 && m === 0, { ok, sk, sk2, m }); }

    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
