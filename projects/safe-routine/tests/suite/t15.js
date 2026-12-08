// (harness copied from t14) Round 1m tests: W1 new actor design (a)-(g). Old header:: W1 (pending entry kept when the job is done), W2 (entries tied to a person),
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

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const { page, log } = await open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hooks(page);
    await asUser(page, 'u_tech1'); await W(page, 300);
    const P = vn[0];

    // (a) A's entry pending, switch to B on the same page -> B's device writes it once, by = A, recordedBy = B
    await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
    { const A = P + 'a_a', B = P + 'a_b', nid = 'immkept_' + A + '_' + B;
      await pair(page, A, B, P + 'a'); await failEntry(page, nid);
      await setOff(page, 0); await bg(page);
      const pre = { list: await inList(page, nid), sk: (await stored(page)).filter(k => k.includes(nid)) };
      await beh(page, null); await asUser(page, 'u_super');
      const kept = await inList(page, nid);
      await setOff(page, 40); await bg(page);
      const a1 = await ACT(page, 'j2', nid), n1 = await sets(page, nid);
      await setOff(page, 2000); await bg(page); await asUser(page, 'u_tech1'); await setOff(page, 4000); await bg(page);
      const n2 = await sets(page, nid), sk = (await stored(page)).filter(k => k.includes(nid)), l2 = await inList(page, nid);
      check(vn + ' (a) phone copy key has no person in it (mode|workspace|~pend|job|...)', pre.list && pre.sk.length === 1 && pre.sk[0].startsWith('preview|legacy|~pend|') && !pre.sk[0].includes('u_tech1'), pre);
      check(vn + ' (a) switch to B: entry kept, written by B\'s device with by = A (Jordan Cole/u_tech1), recordedBy = B (Priya Nandan/u_super)', kept && A_OK(a1) && a1.rb === 'Priya Nandan' && a1.rbId === 'u_super', { kept, a1 });
      check(vn + ' (a) timeline shows "recorded by Priya Nandan\'s device"', a1 && /^Jordan Cole \(recorded by Priya Nandan's device\) · /.test(a1.meta), a1 && a1.meta);
      check(vn + ' (a) written ONCE (1 failed + 1 good write, none later), list + phone copy removed', n1 === 2 && n2 === 2 && !l2 && sk.length === 0, { n1, n2, l2, sk });
      await closeReps(page, [A, B]); }

    // (a2) the person changes WHILE the tell runs -> the entry still gets the actor who started it
    await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
    { const A = P + 'a2_a', B = P + 'a2_b', nid = 'immkept_' + A + '_' + B;
      await pair(page, A, B, P + 'a2');
      await beh(page, { ['^notifications/' + nid + '$']: { setDelayOnce: 500 } });
      await page.evaluate(([A, B]) => { const r = S.hzreports.find(x => x.id === B); window.__t = (async () => { const cur = Object.assign({ id: A }, (await db.doc('hzreports/' + A).get()).data()); return hzrImmKeptTell(A, r, { status: 'tagged', hazardId: 'hz' }, 'j2', cur, false); })(); }, [A, B]);
      await W(page, 100); await page.evaluate(() => setUser('u_super', true));
      const res = await page.evaluate(() => window.__t); const a = await ACT(page, 'j2', nid);
      check(vn + ' (a2) switch during the tell: written with the starting actor A, recordedBy B', res === 'told' && A_OK(a) && a.rbId === 'u_super', { res, a });
      await beh(page, null); await closeReps(page, [A, B]); }

    // (b) A's entry pending, A turned off, page reloaded as B -> loaded, written once with by = A
    await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
    { const A = P + 'b_a', B = P + 'b_b', nid = 'immkept_' + A + '_' + B;
      await pair(page, A, B, P + 'b'); await failEntry(page, nid);
      await setOff(page, 0); await bg(page); await beh(page, null);
      await setActive(page, 'u_tech1', false);
      await reloadKeep(page, 'u_super');
      const ld = await page.evaluate(nid => { const x = HZ_IMMLOG.get(nid); return x ? { loaded: !!x.loaded, by: x.by, byId: x.byId, me: me()?.id } : null; }, nid);
      await bg(page); await setOff(page, 2000); await bg(page);
      const a = await ACT(page, 'j2', nid), n = await sets(page, nid), sk = (await stored(page)).filter(k => k.includes(nid));
      check(vn + ' (b) A turned off + reload as B: entry loaded with actor A', ld && ld.loaded && ld.by === 'Jordan Cole' && ld.byId === 'u_tech1' && ld.me === 'u_super', ld);
      check(vn + ' (b) written ONCE with by = A, recordedBy = B; phone copy removed', A_OK(a) && a.rbId === 'u_super' && n === 1 && sk.length === 0, { a, n, sk });
      await setActive(page, 'u_tech1', true); await closeReps(page, [A, B]); }

    // (b2) reload as B, the phone copy not loaded into the list yet, the general chain re-check writes it -> still by = A
    await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
    { const A = P + 'b2_a', B = P + 'b2_b', nid = 'immkept_' + A + '_' + B;
      await pair(page, A, B, P + 'b2'); await failEntry(page, nid);
      await setOff(page, 0); await bg(page); await beh(page, null);
      await reloadKeep(page, 'u_super');
      await page.evaluate(nid => HZ_IMMLOG.delete(nid), nid); // as if the load had not run yet
      const ph = (await stored(page)).filter(k => k.includes(nid)).length;
      await bg(page);
      const a = await ACT(page, 'j2', nid), n = await sets(page, nid);
      check(vn + ' (b2) not loaded yet: the chain re-check reads the phone copy and writes by = A (once)', ph === 1 && A_OK(a) && a.rbId === 'u_super' && n === 1, { ph, a, n });
      await page.evaluate(() => draftsRefresh()); await W(page, 200);
      const sk = (await stored(page)).filter(k => k.includes(nid)), l = await inList(page, nid);
      check(vn + ' (b2) the leftover phone copy is removed on the next load (already written)', sk.length === 0 && !l, { sk, l });
      await closeReps(page, [A, B]); }

    // (c) after the trigger report is handled (both reports closed) -> still written (also after a reload as B)
    for (const kind of ['immkept', 'lateupd']){
      await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
      const A = P + 'c' + kind[0] + '_a', B = P + 'c' + kind[0] + '_b'; let nid;
      if (kind === 'immkept'){ nid = 'immkept_' + A + '_' + B; await pair(page, A, B, P + 'c' + kind[0]); }
      else { nid = 'lateupd_' + B;
        await seedRep(page, A, { description: 'C handled A', at: ago(300), status: 'tagged', hazardId: 'hz_cl', taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: ago(200) });
        await seedRep(page, B, { description: 'C update', at: ago(100), followUpOf: A }); }
      await failEntry(page, nid); await setOff(page, 0); await bg(page); await beh(page, null);
      await mgrClose(page, A); await mgrClose(page, B);
      await reloadKeep(page, 'u_super'); await bg(page);
      const a = await ACT(page, 'j2', nid), n = await sets(page, nid);
      check(`${vn} (c) ${kind}: trigger report handled + reload as B: still written once, by = ${kind === 'lateupd' ? 'the update author (Alex Kim/u_appr, round 1n W1)' : 'A'}`, (kind === 'lateupd' ? (a && a.by === 'Alex Kim' && a.byId === 'u_appr') : A_OK(a)) && a.rbId === 'u_super' && n === 1, { a, n });
      await closeReps(page, [A, B]); }

    // (d) the notice is never blocked by another person's pending entry
    await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
    { const A = P + 'd_a', B = P + 'd_b', nid = 'lateupd_' + B;
      await seedRep(page, A, { description: 'D handled A', at: ago(300), status: 'tagged', hazardId: 'hz_d', taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: ago(200) });
      await seedRep(page, B, { description: 'D update', at: ago(100), followUpOf: A });
      await failEntry(page, nid); await setOff(page, 0); await bg(page); await beh(page, null);
      const n0 = await nNotes(page, nid);
      await asUser(page, 'u_super');
      const r = await page.evaluate(B => hzrLateUpdateTell(S.hzreports.find(x => x.id === B), new Map(), false), B);
      const A2 = P + 'd2_a', B2 = P + 'd2_b', nid2 = 'immkept_' + A2 + '_' + B2;
      await pair(page, A2, B2, P + 'd2'); await setOff(page, 2000); await bg(page);
      const n2 = await nNotes(page, nid2), a2 = await ACT(page, 'j2', nid2), a = await ACT(page, 'j2', nid);
      check(vn + ' (d) as B with A\'s entry pending: the tell is not blocked ("done", entry by = the update author Alex Kim/u_appr — round 1n W1)', n0 === 1 && r === 'done' && a && a.by === 'Alex Kim' && a.byId === 'u_appr', { n0, r, a });
      check(vn + ' (d) a new notice by B is sent at once (its entry by B)', n2 === 1 && a2 && a2.byId === 'u_super' && a2.rbId === 'u_super', { n2, a2 });
      await closeReps(page, [A, B, A2, B2]); }

    // (e) memory-only store: the note and the leave warning show for A's entry while B is in use
    { const ctx2 = await b.newContext({ viewport: vp, hasTouch: vp.width < 600, isMobile: vp.width < 600, deviceScaleFactor: 1 });
      await ctx2.addInitScript(() => { try{ Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true }); }catch(e){}
        try{ Storage.prototype.setItem = function(){ throw new Error('blocked (test)'); }; }catch(e){} });
      const p2 = await ctx2.newPage(); const log2 = []; p2.on('pageerror', e => log2.push(e.message));
      await p2.route('**/*', r => { const u = r.request().url();
        if (u.startsWith('http://sr.test')) return r.fulfill({ status: 200, contentType: 'text/html', body: html });
        if (/qrcode\.min\.js/.test(u)) return r.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
        return r.abort(); });
      await p2.goto('http://sr.test/', { waitUntil: 'load' }); await p2.waitForTimeout(1500);
      await hooks(p2); await asUser(p2, 'u_tech1'); await W(p2, 300);
      const A = P + 'e_a', B = P + 'e_b', nid = 'immkept_' + A + '_' + B;
      await pair(p2, A, B, P + 'e');
      await failEntry(p2, nid); await setOff(p2, 0); await bg(p2);
      await asUser(p2, 'u_super'); await p2.evaluate(() => render());
      const k1 = await p2.evaluate(() => ({ kind: OFF_KIND, me: me().id, hidden: document.getElementById('pendNote').hidden, unsaved: draftsUnsaved() }));
      await p2.screenshot({ path: require('./paths').OUT + '/t15_e_note_' + vn + '.png' });
      await beh(p2, null); await setOff(p2, 200); await bg(p2);
      const k2 = await p2.evaluate(() => ({ hidden: document.getElementById('pendNote').hidden, unsaved: draftsUnsaved() }));
      const a = await ACT(p2, 'j2', nid);
      check(vn + ' (e) memory-only: note shown and leave warning on for A\'s entry while B is in use', k1.kind === 'memory' && k1.me === 'u_super' && !k1.hidden && k1.unsaved, k1);
      check(vn + ' (e) once written (by = A): note gone, no leave warning', k2.hidden && !k2.unsaved && A_OK(a), { k2, a });
      check(vn + ' (e) no page errors (memory-only page)', log2.length === 0, log2);
      await ctx2.close(); }

    // (f) S3: "Reset example data" while pendLogLoad is reading -> nothing put back
    await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
    { const r = await page.evaluate(async () => {
        const c = pendCtx(); await pendLogPut('immkept_f3', Object.assign({ jid: 'j2', note: 'f', keptId: 'f3' }, c));
        HZ_IMMLOG.clear();
        const api = await idb(); const ks = await api.keys('drafts', pendPrefix()); const d = await api.get('drafts', ks.find(k => k.includes('f3')));
        const slow = { keys: api.keys.bind(api), del: api.del.bind(api), get: async () => { await new Promise(r => setTimeout(r, 400)); return d; } };
        const pr = pendLogLoad(slow, draftPrefix(draftScope()), []);
        await new Promise(r => setTimeout(r, 100));
        const cb = confirmBox; confirmBox = async () => true; let ok; try{ ok = await resetExampleData(); } finally{ confirmBox = cb; }
        await pr;
        return { had: !!d, ok, list: HZ_IMMLOG.has('immkept_f3'), ks: (await api.keys('drafts', '')).filter(k => k.includes('f3')) }; });
      check(vn + ' (f) S3 Reset during a pending-entry load: entry not put back (list + phone empty)', r.had && r.ok && !r.list && r.ks.length === 0, r);
      const r2 = await page.evaluate(async () => { // control: the same slow load without a Reset does load it
        const c = pendCtx(); await pendLogPut('immkept_f4', Object.assign({ jid: 'j2', note: 'f', keptId: 'f4' }, c)); HZ_IMMLOG.clear();
        const api = await idb(); await pendLogLoad(api, draftPrefix(draftScope()), []); const x = HZ_IMMLOG.get('immkept_f4');
        const out = { list: !!x, by: x && x.byId }; await pendLogDel('immkept_f4'); return out; });
      check(vn + ' (f) control: without a Reset the load does put it back (actor kept)', r2.list && r2.by === 'u_tech1', r2); }
    await asUser(page, 'u_tech1');

    // (g) general chain re-check, no stored entry -> written once with the current person (no "recorded by")
    await reset(page); await clearToasts(page); await asUser(page, 'u_super');
    { const A = P + 'g_a', B = P + 'g_b', nid = 'immkept_' + A + '_' + B;
      await pair(page, A, B, P + 'g'); await setOff(page, 0); await bg(page);
      await setOff(page, 2000); await bg(page);
      const a = await ACT(page, 'j2', nid), n = await sets(page, nid);
      check(vn + ' (g) no stored entry: written once by the current person (Priya Nandan/u_super), no "recorded by" shown', a && a.by === 'Priya Nandan' && a.byId === 'u_super' && a.rbId === 'u_super' && !/recorded by/.test(a.meta) && n === 1, { a, n });
      await closeReps(page, [A, B]); }

    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
