// (harness copied from t13) Round 1l fix tests: W1 (pending entry kept when the job is done), W2 (entries tied to a person),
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

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const { page, log } = await open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hooks(page);
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);
    const P = vn[0];

    // ===== W1: job done while an entry is pending -> kept (also over a reload), retried, written ONCE; ordinary draft deleted =====
    await reset(page); await clearToasts(page);
    { const A = P + 'w1_a', B = P + 'w1_b', nid = 'immkept_' + A + '_' + B;
      await pair(page, A, B, P + 'w1');
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: UNAV } });
      await setOff(page, 0); await bg(page);
      const dk = await page.evaluate(async () => { const k = draftKeyOf(draftScope(), 'j2', 'w1test'); await (await idb()).put('drafts', k, Object.assign(draftScope(), { at: now(), v: {} })); draftKeyAdd(k); return k; });
      const old = await setJob(page, 'completed');
      await page.evaluate(() => draftsRefresh());
      const sk1 = await stored(page), dGone = await page.evaluate(async k => (await (await idb()).get('drafts', k)) === undefined, dk);
      await setOff(page, 40); await bg(page); // still failing: retried, kept
      const n1 = await cnt(page, 'jobs/j2/events/' + nid + ':set'), m1 = await page.evaluate(nid => HZ_IMMLOG.has(nid), nid);
      await reloadKeep(page, 'u_tech1'); // job still done after the reload
      const sk2 = await stored(page), m2 = await page.evaluate(nid => ({ has: HZ_IMMLOG.has(nid), loaded: !!HZ_IMMLOG.get(nid)?.loaded, done: isClosed(jobById('j2')) }), nid);
      await bg(page); await bg(page);
      const ev = (await events(page, 'j2', `IMMEDIATE hazard report ${A} left OPEN`)).length, sk3 = await stored(page), m3 = await page.evaluate(nid => HZ_IMMLOG.has(nid), nid);
      check(vn + ' W1 job done: ordinary draft deleted, pending entry kept (phone + list)', dGone && sk1.some(x => x.includes(nid)) && m1, { dGone, sk1, m1 });
      check(vn + ' W1 job done: entry still retried in the background (2 tries so far)', n1 === 2, { n1 });
      check(vn + ' W1 job done + reload: loaded back, written exactly ONCE, then removed (list + phone)', sk2.some(x => x.includes(nid)) && m2.has && m2.loaded && m2.done && ev === 1 && !m3 && !sk3.some(x => x.includes(nid)), { sk2, m2, ev, m3, sk3 });
      await setJob(page, old); await closeReps(page, [A, B]); }

    // ===== W1 + W3: job done, entry refused for good -> ONE refused toast, entry removed =====
    await reset(page); await clearToasts(page);
    { const A = P + 'w1r_a', B = P + 'w1r_b', nid = 'immkept_' + A + '_' + B;
      await pair(page, A, B, P + 'w1r');
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: UNAV } });
      await setOff(page, 0); await bg(page);
      const old = await setJob(page, 'completed'); await page.evaluate(() => draftsRefresh());
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: DENY } });
      for (const s of [40, 200, 900]){ await setOff(page, s); await bg(page); }
      const tl = await page.evaluate(() => window.__toastLog.slice()), sk = await stored(page), m = await page.evaluate(nid => HZ_IMMLOG.has(nid), nid);
      const pw = await page.evaluate(async nid => { const d = await db.doc('notifications/pendwarn_' + nid).get(); return d.exists ? d.data() : null; }, nid), ot = await page.evaluate(nid => !!HZ_IMMLOG.get(nid)?.officeTold, nid); /* r2g S5 */
      check(vn + ' W1 job done, entry refused: ONE refused toast; r2f W3: KEPT on the list and phone (refused), office told (r2g S5: pendwarn notice created, officeTold)',
        tl.filter(t => /server refused it/.test(t) && /office is being told/.test(t)).length === 1 && tl.length === 1 && m && sk.some(x => x.includes(nid)) && !!pw && pw.kind === 'pendwarn' && pw.pend && pw.pend.eid === nid && ot, { tl, m, sk, pw: !!pw, ot });
      await beh(page, null); await page.evaluate(nid => pendLogDel(nid), nid); await setJob(page, old); await closeReps(page, [A, B]); }

    // ===== W2: person switch -> A's entry never written as B; written with A's name after switching back =====
    for (const kind of ['immkept', 'lateupd']){
      await reset(page); await clearToasts(page);
      await page.evaluate(() => setUser('u_tech1', true)); await page.evaluate(() => draftsRefresh());
      const A = P + 'w2' + kind[0] + '_a', B = P + 'w2' + kind[0] + '_b';
      let nid;
      if (kind === 'immkept'){ nid = 'immkept_' + A + '_' + B; await pair(page, A, B, P + 'w2i'); }
      else { nid = 'lateupd_' + B;
        await seedRep(page, A, { description: 'W2l handled A', at: ago(300), status: 'tagged', hazardId: 'hz_w2l', taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: ago(200) });
        await seedRep(page, B, { description: 'W2l update', at: ago(100), followUpOf: A }); }
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: UNAV } });
      await setOff(page, 0); await bg(page);
      const pre = await page.evaluate(nid => ({ ok: NOTE_OK.has(nid), list: HZ_IMMLOG.has(nid) || HZ_LATELOG.has(nid) }), nid);
      await beh(page, null);
      await page.evaluate(() => setUser('u_super', true)); await page.evaluate(() => draftsRefresh());
      const asB = await page.evaluate(nid => ({ list: HZ_IMMLOG.has(nid) || HZ_LATELOG.has(nid), me: me().id }), nid);
      for (const s of [40, 200, 700, 1300]){ await setOff(page, s); await bg(page); }
      const evB = await evDoc(page, 'j2', nid), skB = await stored(page), nB = await cnt(page, 'jobs/j2/events/' + nid + ':set');
      const listB = await page.evaluate(nid => HZ_IMMLOG.has(nid) || HZ_LATELOG.has(nid), nid);
      await page.evaluate(() => setUser('u_tech1', true)); await page.evaluate(() => draftsRefresh());
      await setOff(page, 2000); await bg(page);
      const evA = await evDoc(page, 'j2', nid), nA = await cnt(page, 'jobs/j2/events/' + nid + ':set');
      // Round 1m W1 (new design): the entry is kept over the switch and B's device writes it at once, with A as the actor.
      // Round 1n W1: for lateupd the actor is the update's author (seedRep default: Alex Kim / u_appr), not the device person.
      const AN = kind === 'lateupd' ? 'Alex Kim' : 'Jordan Cole', AI = kind === 'lateupd' ? 'u_appr' : 'u_tech1';
      check(`${vn} W2 ${kind}: after switching to another person the entry is kept and written ONCE by B's device with by = ${AN} / ${AI}, recordedBy = B (Priya Nandan / u_super); list + phone copy removed`,
        pre.ok && pre.list && asB.list && asB.me === 'u_super' && evB && evB.by === AN && evB.byId === AI && evB.recordedBy === 'Priya Nandan' && evB.recordedById === 'u_super' && !listB && !skB.some(x => x.includes(nid)), { pre, asB, evB: evB && { by: evB.by, byId: evB.byId, rb: evB.recordedBy, rbId: evB.recordedById }, skB, listB, nB });
      check(`${vn} W2 ${kind}: back to A -> nothing written again (one entry, actor still A)`,
        evA && evA.by === AN && evA.byId === AI && nA === nB, { evA: evA && { by: evA.by, byId: evA.byId }, nA, nB });
      await closeReps(page, [A, B]); }
    await page.evaluate(() => setUser('u_tech1', true));

    // ===== W3: auth first, then refused -> one auth toast, then ONE refused toast (entry and notice) =====
    await reset(page); await clearToasts(page);
    { const A = P + 'w3e_a', B = P + 'w3e_b', nid = 'immkept_' + A + '_' + B;
      await pair(page, A, B, P + 'w3e');
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: AUTH } });
      await setOff(page, 0); await bg(page);
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: DENY } });
      for (const s of [601, 1300, 2000]){ await setOff(page, s); await bg(page); }
      const tl = await page.evaluate(() => window.__toastLog.slice());
      check(vn + ' W3 entry: auth then refused -> one sign-in toast and ONE refused toast',
        tl.length === 2 && /sign-in has expired/.test(tl[0]) && /server refused it/.test(tl[1]), { tl });
      await beh(page, null); await closeReps(page, [A, B]); }
    await reset(page); await clearToasts(page);
    { const A = P + 'w3n_a', B = P + 'w3n_b', nid = 'immkept_' + A + '_' + B;
      await pair(page, A, B, P + 'w3n');
      await beh(page, { ['^notifications/' + nid + '$']: { setErr: AUTH } });
      await setOff(page, 0); await bg(page);
      await beh(page, { ['^notifications/' + nid + '$']: { setErr: DENY } });
      for (const s of [601, 1300, 2000]){ await setOff(page, s); await bg(page); }
      const tl = await page.evaluate(() => window.__toastLog.slice());
      check(vn + ' W3 notice: auth then refused -> one sign-in toast and ONE "call them now" refused toast',
        tl.length === 2 && /sign-in has expired/.test(tl[0]) && /could not be sent — call them now/.test(tl[1]), { tl });
      await beh(page, null); await closeReps(page, [A, B]); }

    // ===== S2: a refused entry is never put back on the list / phone (tell path + a put racing the refusal) =====
    await reset(page); await clearToasts(page);
    { const A = P + 's2_a', B = P + 's2_b', nid = 'immkept_' + A + '_' + B;
      await pair(page, A, B, P + 's2');
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: DENY } });
      await setOff(page, 0); await bg(page);
      const r1 = await page.evaluate(nid => ({ list: HZ_IMMLOG.has(nid), refused: !!NOTE_RETRY.get(nid)?.refused, lineRefused: !!HZ_IMMLOG.get(nid)?.refused }), nid), sk1 = await stored(page);
      check(vn + ' S2 entry refused inside the tell (r2f W3): put on the list and the phone MARKED refused (kept for the office), not NOTE_RETRY-refused', !r1.refused && r1.list && r1.lineRefused && sk1.some(x => x.includes(nid)), { r1, sk1 });
      await page.evaluate(nid => pendLogDel(nid), nid);
      const nid2 = 'immkept_' + P + 's2race';
      const r2 = await page.evaluate(async nid => { NOTE_RETRY.delete(nid);
        const pr = pendLogPut(nid, Object.assign({ jid: 'j2', note: 'race', keptId: 'x' }, pendCtx())); // not awaited
        noteFail(nid, 'refused', 'x', true, true); /* r2e W1: hard = real code */ await pr; await new Promise(r => setTimeout(r, 200));
        const api = await idb(); const ks = (await api.keys('drafts', '')).filter(k => k.includes(nid));
        const later = await pendLogPut(nid, Object.assign({ jid: 'j2', note: 'late', keptId: 'x' }, pendCtx()));
        const ks2 = (await api.keys('drafts', '')).filter(k => k.includes(nid));
        return { ks, ks2, list: HZ_IMMLOG.has(nid) }; }, nid2);
      check(vn + ' S2 a put racing a refusal leaves nothing behind; a later put after the refusal is ignored', r2.ks.length === 0 && r2.ks2.length === 0 && !r2.list, r2);
      await beh(page, null); await closeReps(page, [A, B]); }

    // ===== S1: memory-only store -> note on the page while an entry waits; leave warning kept =====
    { const ctx2 = await b.newContext({ viewport: vp, hasTouch: vp.width < 600, isMobile: vp.width < 600, deviceScaleFactor: 1 });
      await ctx2.addInitScript(() => { try{ Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true }); }catch(e){}
        try{ Storage.prototype.setItem = function(){ throw new Error('blocked (test)'); }; }catch(e){} });
      const p2 = await ctx2.newPage(); const log2 = []; p2.on('pageerror', e => log2.push(e.message));
      await p2.route('**/*', r => { const u = r.request().url();
        if (u.startsWith('http://sr.test')) return r.fulfill({ status: 200, contentType: 'text/html', body: html });
        if (/qrcode\.min\.js/.test(u)) return r.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
        return r.abort(); });
      await p2.goto('http://sr.test/', { waitUntil: 'load' }); await p2.waitForTimeout(1500);
      await hooks(p2); await p2.evaluate(() => setUser('u_tech1', true)); await W(p2, 300);
      const A = P + 's1_a', B = P + 's1_b', nid = 'immkept_' + A + '_' + B;
      await pair(p2, A, B, P + 's1');
      const k0 = await p2.evaluate(async () => { await idb(); return { kind: OFF_KIND, hidden: document.getElementById('pendNote').hidden, unsaved: draftsUnsaved() }; });
      await beh(p2, { ['^jobs/j2/events/' + nid + '$']: { setErr: UNAV } });
      await setOff(p2, 0); await bg(p2); await p2.evaluate(() => render());
      const k1 = await p2.evaluate(() => { const n = document.getElementById('pendNote'); const r = n.getBoundingClientRect(); return { hidden: n.hidden, text: n.textContent.trim(), h: r.height, w: r.width, vw: innerWidth, unsaved: draftsUnsaved() }; });
      await p2.screenshot({ path: require('./paths').OUT + '/t14_s1_note_' + vn + '.png' });
      const old = await setJob(p2, 'completed');
      const k2 = await p2.evaluate(() => ({ unsaved: draftsUnsaved(), hidden: document.getElementById('pendNote').hidden }));
      await beh(p2, null); await setOff(p2, 200); await bg(p2);
      const k3 = await p2.evaluate(() => ({ hidden: document.getElementById('pendNote').hidden, unsaved: draftsUnsaved() }));
      await setJob(p2, old);
      check(vn + ' S1 memory-only store: no note before; note "A safety timeline entry is waiting to be saved — don\'t close this page." shown while the entry waits (visible, fits the screen)',
        k0.kind === 'memory' && k0.hidden && !k1.hidden && k1.text === "A safety timeline entry is waiting to be saved — don't close this page." && k1.h > 10 && k1.w <= k1.vw, { k0, k1 });
      check(vn + ' S1 leave warning kept while the entry waits (also when its job is done); note and warning gone once written',
        k1.unsaved && k2.unsaved && !k2.hidden && k3.hidden && !k3.unsaved, { k1u: k1.unsaved, k2, k3 });
      check(vn + ' S1 no page errors (memory-only page)', log2.length === 0, log2);
      await ctx2.close(); }
    // normal store: note never shown
    { await reset(page); const A = P + 's1n_a', B = P + 's1n_b', nid = 'immkept_' + A + '_' + B; await pair(page, A, B, P + 's1n');
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { setErr: UNAV } }); await setOff(page, 0); await bg(page); await page.evaluate(() => render());
      const k = await page.evaluate(nid => ({ kind: OFF_KIND, list: HZ_IMMLOG.has(nid), hidden: document.getElementById('pendNote').hidden }), nid);
      check(vn + ' S1 normal store (IndexedDB): no note even with an entry waiting', k.kind !== 'memory' && k.list && k.hidden, k);
      await beh(page, null); await setOff(page, 200); await bg(page); await closeReps(page, [A, B]); }

    // ===== S3: "Reset example data" while a retry is running -> nothing is put back =====
    await reset(page); await clearToasts(page);
    { const A = P + 's3_a', B = P + 's3_b', nid = 'immkept_' + A + '_' + B;
      await pair(page, A, B, P + 's3');
      await beh(page, { ['^jobs/j2/events/' + nid + '$']: { getHang: true } }); // the entry write never answers (times out at 1.5 s)
      await setOff(page, 0);
      await page.evaluate(() => { window.__rl = hzRelinkPending(); });
      await W(page, 400);
      const ok = await page.evaluate(async () => { const cb = confirmBox; confirmBox = async () => true; try{ return await resetExampleData(); } finally{ confirmBox = cb; } });
      await page.evaluate(() => window.__rl); await W(page, 2500);
      const sk = await stored(page), m = await page.evaluate(() => HZ_IMMLOG.size + HZ_LATELOG.size);
      const r2 = await page.evaluate(async () => { const c = pendCtx(); PEND_GEN++; await pendLogPut('immkept_s3direct', Object.assign({ jid: 'j2', note: 'x', keptId: 'x' }, c));
        const api = await idb(); return { ks: (await api.keys('drafts', '')).filter(k => k.includes('s3direct')), list: HZ_IMMLOG.has('immkept_s3direct') }; });
      check(vn + ' S3 Reset during a running retry: no pending entry put back (list and phone empty)', ok && sk.length === 0 && m === 0, { ok, sk, m });
      check(vn + ' S3 a put started before a Reset (old generation) is ignored', r2.ks.length === 0 && !r2.list, r2);
      await beh(page, null); }

    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
