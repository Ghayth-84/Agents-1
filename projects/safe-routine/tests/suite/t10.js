// Round 1h fix tests: W1 (retry wait + stop on refused), W2 (transaction create), W3 (stale copy named), S1, S2, S3, S4, S5b.
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info).slice(0, 900) : '')); };
const toasts = p => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(t => (t.classList.contains('bad') ? '[bad] ' : '[ok] ') + t.textContent.trim()));
const clearToasts = p => p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
const ago = s => new Date(Date.now() - s * 1000).toISOString();

// hooks: per-path behaviour + call counters; fake clock (Date.now offset); toast counter; collection add failure
const hooks = p => p.evaluate(() => {
  window.__beh = {}; window.__cnt = {}; window.__off = 0;
  const realNow = Date.now.bind(Date); Date.now = () => realNow() + window.__off;
  const inc = k => { window.__cnt[k] = (window.__cnt[k] || 0) + 1; };
  const od = MemDB.prototype.doc;
  MemDB.prototype.doc = function(path){ const d = od.call(this, path);
    const g = d.get, s = d.set, u = d.update;
    d.get = () => { inc(path + ':get'); for (const [re, b] of Object.entries(window.__beh)){ if (!new RegExp(re).test(path)) continue;
        if (b.getHang) return new Promise(() => {}); if (b.getFail) return Promise.reject(new Error(b.getFail));
        if (b.getMeta) return g().then(sn => Object.assign({}, sn, { metadata: b.getMeta })); }
      return g(); };
    d.set = data => { inc(path + ':set'); for (const [re, b] of Object.entries(window.__beh)){ if (new RegExp(re).test(path) && b.setFail) return Promise.reject(Object.assign(new Error(b.setFail), b.setFailCode ? { code: b.setFailCode } : {})); } return s(data); }; // r2e: optional real code
    d.update = data => { inc(path + ':update'); for (const [re, b] of Object.entries(window.__beh)){ if (new RegExp(re).test(path) && b.updFail) return Promise.reject(new Error(b.updFail)); } return u(data); };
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
const reset = p => p.evaluate(() => { [NOTE_OK, NOTE_MINE, NOTE_LOGGED, NOTE_RETRY, NOTE_AT, NOTE_TRIED, HZ_RECHECK, HZ_UNTOLD].forEach(m => m.clear()); window.__beh = {}; window.__cnt = {}; window.__off = 0; window.__toastLog = []; delete db.runTransaction; });
const seedRep = (p, id, extra) => p.evaluate(async ([id, extra]) => {
  const base = { jobId: 'j2', equipmentId: 'e4', customerId: 'c4', siteAddress: jobById('j2').siteAddress, immediate: false, attachments: [], status: 'open', by: 'Alex Kim', byId: 'u_appr', byLic: 'G3', supervisorId: null, notifiedIds: [], notifiedRoles: ['managers'] };
  const r = Object.assign(base, extra); await db.doc('hzreports/' + id).set(r);
  const i = S.hzreports.findIndex(x => x.id === id); if (i >= 0) S.hzreports[i] = Object.assign({ id }, r); else S.hzreports.push(Object.assign({ id }, r)); }, [id, extra]);
const closeReps = (p, ids) => p.evaluate(async ids => { for (const id of ids){ await db.doc('hzreports/' + id).set({ status: 'closed', closedReason: 'test end' }); const x = S.hzreports.find(r => r.id === id); if (x){ x.status = 'closed'; delete x.followUpOf; } } }, ids);
const notesById = (p, id) => p.evaluate(async id => (await db.collection('notifications').get()).docs.filter(d => d.id === id).map(d => d.data()), id);
const events = (p, jid, re) => p.evaluate(async ([jid, re]) => (await db.collection('jobs/' + jid + '/events').get()).docs.map(d => d.data().note || '').filter(n => new RegExp(re).test(n)), [jid, re]);
const rep = (p, id) => p.evaluate(async id => (await db.doc('hzreports/' + id).get()).data(), id);
// a transaction mock like the real one: one at a time (conflicting transactions are retried by the real database)
const txOn = p => p.evaluate(() => { let chain = Promise.resolve(); window.__txN = 0;
  db.runTransaction = fn => { const run = async () => { window.__txN++; const ops = []; const t = { get: ref => ref.get(), set: (ref, d) => { ops.push(() => ref.set(d)); return t; }, update: (ref, d) => { ops.push(() => ref.update(d)); return t; } };
    const res = await fn(t); for (const o of ops) await o(); return res; }; const pr = chain.then(run); chain = pr.catch(() => {}); return pr; }; });

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const { page, log } = await h.open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hooks(page);
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);
    const P = vn[0];

    // ---------- W1a: notice retry wait 30 s, 2 min, 10 min, 10 min (cap); the failed close write keeps its 10-minute pace ----------
    await reset(page);
    const A = P + 'w1_a', C = P + 'w1_c', B = P + 'w1_b';
    await seedRep(page, A, { description: 'W1 A IMMEDIATE', at: ago(300), immediate: true });
    await seedRep(page, C, { description: 'W1 C', at: ago(200), followUpOf: A });
    await seedRep(page, B, { description: 'W1 B handled', at: ago(100), followUpOf: C, status: 'tagged', hazardId: 'hz_none_' + P, taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: ago(90) });
    await beh(page, { ['^notifications/immkept_' + A + '_' + B + '$']: { setFail: 'network unavailable (test)' }, ['^hzreports/' + C + '$']: { updFail: 'network unavailable (test)' } });
    const nk = 'notifications/immkept_' + A + '_' + B + ':set', ck = 'hzreports/' + C + ':update';
    const timeline = [0, 10, 31, 100, 152, 500, 601, 700, 753, 1000, 1354, 1400];
    const seen = [];
    for (const s of timeline){ await setOff(page, s); await page.evaluate(() => hzRelinkPending()); seen.push({ s, n: await cnt(page, nk), c: await cnt(page, ck) }); }
    const nAt = seen.filter((x, i) => x.n > (i ? seen[i - 1].n : 0)).map(x => x.s), cAt = seen.filter((x, i) => x.c > (i ? seen[i - 1].c : 0)).map(x => x.s);
    check(vn + ' W1a notice retries at 0, 31, 152, 753, 1354 s (waits 30 s, 2 min, 10 min, 10 min cap) — not every sync', JSON.stringify(nAt) === JSON.stringify([0, 31, 152, 753, 1354]), { nAt, seen });
    check(vn + ' W1a failed close write of the older report only at the 10-minute re-checks (0, 601, 1354 s)', JSON.stringify(cAt) === JSON.stringify([0, 601, 1354]), { cAt });
    // success clears the state
    await beh(page, null); await setOff(page, 2000); await page.evaluate(() => hzRelinkPending());
    const w1s = await page.evaluate(([a, b]) => ({ retry: NOTE_RETRY.has('immkept_' + a + '_' + b), untold: HZ_UNTOLD.has(b) }), [A, B]);
    check(vn + ' W1a after the network is back the notice is sent once and the retry state is cleared', (await notesById(page, 'immkept_' + A + '_' + B)).length === 1 && !w1s.retry && !w1s.untold, w1s);
    await closeReps(page, [A, B, C]);

    // ---------- W1b: refused (permission) -> stop on this page, ONE toast; a later successful notice clears it ----------
    await reset(page); await clearToasts(page);
    const A2 = P + 'w1r_a', B2 = P + 'w1r_b';
    await seedRep(page, A2, { description: 'W1r A IMMEDIATE', at: ago(300), immediate: true });
    await seedRep(page, B2, { description: 'W1r B handled', at: ago(100), followUpOf: A2, status: 'tagged', hazardId: 'hz_none2_' + P, taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: ago(90) });
    await beh(page, { ['^notifications/immkept_' + A2 + '_' + B2 + '$']: { setFail: 'Missing or insufficient permissions (test)', setFailCode: 'permission-denied' } }); // r2e W1: a real refusal needs the code
    const nk2 = 'notifications/immkept_' + A2 + '_' + B2 + ':set';
    for (const s of [0, 31, 200, 700, 1300, 3700]){ await setOff(page, s); await page.evaluate(() => hzRelinkPending()); }
    const tl = await page.evaluate(() => window.__toastLog.slice()), vis = await toasts(page);
    const want = `Managers' notice for report ${A2} could not be sent — call them now.`;
    check(vn + ' W1b refused: tried once, never again on this page (1 h of syncs)', (await cnt(page, nk2)) === 1, { n: await cnt(page, nk2) });
    check(vn + ' W1b refused: exactly ONE toast "Managers\' notice for report X could not be sent — call them now", visible', tl.filter(m => m === want).length === 1 && vis.some(t => t.includes(want)), { tl, vis });
    await beh(page, null);
    const w1b = await page.evaluate(async ([a, b]) => { const r = S.hzreports.find(x => x.id === b), cur = Object.assign({ id: a }, (await db.doc('hzreports/' + a).get()).data());
      const t = await hzrImmKeptTell(a, r, { status: 'tagged', hazardId: r.hazardId }, 'j2', cur, false); return { t, retry: NOTE_RETRY.has('immkept_' + a + '_' + b) }; }, [A2, B2]);
    check(vn + ' W1b a later notice sent by hand succeeds and clears the refused state', w1b.t === 'told' && !w1b.retry && (await notesById(page, 'immkept_' + A2 + '_' + B2)).length === 1, w1b);
    await closeReps(page, [A2, B2]);

    // ---------- W1c: the late-update notice also waits between retries ----------
    await reset(page);
    const A3 = P + 'w1l_a', B3 = P + 'w1l_b';
    await seedRep(page, A3, { description: 'W1l A handled', at: ago(300), status: 'tagged', hazardId: 'hz_x3', taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: ago(200) });
    await seedRep(page, B3, { description: 'W1l B late update', at: ago(100), followUpOf: A3 });
    await beh(page, { ['^notifications/lateupd_' + B3 + '$']: { setFail: 'network unavailable (test)' } });
    const lk = 'notifications/lateupd_' + B3 + ':set', ls = [];
    for (const s of [0, 5, 20, 31, 60, 152]){ await setOff(page, s); await page.evaluate(() => hzRelinkPending()); ls.push(await cnt(page, lk)); }
    check(vn + ' W1c late-update notice: tries at 0, 31, 152 s only', JSON.stringify(ls) === JSON.stringify([1, 1, 1, 2, 2, 3]), { ls });
    await beh(page, null); await closeReps(page, [A3, B3]);

    // ---------- W2: two concurrent notifyOnce with transactions -> one created, one notice; one timeline entry ----------
    await reset(page); await txOn(page);
    const w2 = await page.evaluate(async () => { const r = await Promise.all([notifyOnce('w2_x', 'W2 notice', { toRole: 'managers' }), notifyOnce('w2_x', 'W2 notice', { toRole: 'managers' })]);
      const d = (await db.collection('notifications').get()).docs.filter(x => x.id === 'w2_x'); return { created: r.map(x => x.created), ok: r.map(x => x.ok), docs: d.length, tx: window.__txN }; });
    check(vn + ' W2 transaction: two at once -> ok both, exactly one created:true, one record, transactions used', w2.ok.every(Boolean) && w2.created.filter(Boolean).length === 1 && w2.docs === 1 && w2.tx === 2, w2);
    // two concurrent hzrImmKeptTell on the same kept report (flag missing) -> one timeline entry
    const A4 = P + 'w2_a', B4 = P + 'w2_b';
    await seedRep(page, A4, { description: 'W2 A IMMEDIATE', at: ago(300), immediate: true });
    await seedRep(page, B4, { description: 'W2 B', at: ago(100), followUpOf: A4, status: 'tagged', hazardId: 'hz_n4' });
    const w2b = await page.evaluate(async ([a, b]) => { const r = S.hzreports.find(x => x.id === b), cur = Object.assign({ id: a }, (await db.doc('hzreports/' + a).get()).data());
      return Promise.all([hzrImmKeptTell(a, r, { status: 'tagged', hazardId: 'hz_n4' }, 'j2', Object.assign({}, cur), true), hzrImmKeptTell(a, r, { status: 'tagged', hazardId: 'hz_n4' }, 'j2', Object.assign({}, cur), true)]); }, [A4, B4]);
    const e2 = await events(page, 'j2', `IMMEDIATE hazard report ${A4} left OPEN`);
    check(vn + ' W2 two hzrImmKeptTell at once: one "told", one "before", ONE timeline entry, flag set', w2b.filter(x => x === 'told').length === 1 && w2b.filter(x => x === 'before').length === 1 && e2.length === 1 && !!(await rep(page, A4)).immKeptToldAt, { w2b, e: e2.length });
    // a second device (fresh page state): notice + flag there -> nothing added
    await page.evaluate(() => { [NOTE_OK, NOTE_MINE, NOTE_LOGGED, NOTE_AT, NOTE_TRIED].forEach(m => m.clear()); });
    const w2c = await page.evaluate(async ([a, b]) => { const r = S.hzreports.find(x => x.id === b), cur = Object.assign({ id: a }, (await db.doc('hzreports/' + a).get()).data());
      return hzrImmKeptTell(a, r, { status: 'tagged', hazardId: 'hz_n4' }, 'j2', cur, true); }, [A4, B4]);
    check(vn + ' W2 second device: "before", still one timeline entry', w2c === 'before' && (await events(page, 'j2', `IMMEDIATE hazard report ${A4} left OPEN`)).length === 1, { w2c });
    // second device while the first one's timeline entry is not written yet (fresh notice, no flag): waits; after 2 min it writes it once
    await page.evaluate(async a => { await db.doc('hzreports/' + a).update({ immKeptToldAt: null }); [NOTE_OK, NOTE_MINE, NOTE_LOGGED, NOTE_AT, NOTE_TRIED].forEach(m => m.clear()); }, A4);
    const evs0 = (await events(page, 'j2', `IMMEDIATE hazard report ${A4} left OPEN`)).length;
    const tellB = () => page.evaluate(async ([a, b]) => { const r = S.hzreports.find(x => x.id === b), cur = Object.assign({ id: a }, (await db.doc('hzreports/' + a).get()).data());
      return hzrImmKeptTell(a, r, { status: 'tagged', hazardId: 'hz_n4' }, 'j2', cur, true); }, [A4, B4]);
    await tellB(); const evs1 = (await events(page, 'j2', `IMMEDIATE hazard report ${A4} left OPEN`)).length;
    // round 1i: fixed-id entry -> found, not doubled; when it is really missing, the other device writes it at once (no 2-min wait)
    await page.evaluate(async ([a, b]) => { delete db.cols['jobs/j2/events']['immkept_' + a + '_' + b]; await db.doc('hzreports/' + a).update({ immKeptToldAt: null }); [NOTE_OK, NOTE_MINE, NOTE_LOGGED, NOTE_AT, NOTE_TRIED].forEach(m => m.clear()); }, [A4, B4]);
    await tellB(); const evs2 = (await events(page, 'j2', `IMMEDIATE hazard report ${A4} left OPEN`)).length;
    check(vn + ' W2 other device, flag missing: fixed-id entry found (not doubled); when missing it is written at once, exactly one', evs0 === 1 && evs1 === 1 && evs2 === 1 && !!(await rep(page, A4)).immKeptToldAt, { evs0, evs1, evs2 });
    await closeReps(page, [A4, B4]);
    // timeout handling inside the transaction path
    await reset(page);
    const w2t = await page.evaluate(async () => {
      const out = {};
      db.runTransaction = fn => new Promise(() => { const ops = []; fn({ get: ref => ref.get(), set: (ref, d) => ops.push(() => ref.set(d)) }).then(() => setTimeout(() => ops.forEach(o => o()), 200)); });
      out.a = await notifyOnce('w2_t1', 'W2 timeout landed', { toRole: 'managers' });
      db.runTransaction = () => new Promise(() => {});
      out.b = await notifyOnce('w2_t2', 'W2 timeout never', { toRole: 'managers' });
      out.bDocs = (await db.collection('notifications').get()).docs.filter(x => x.id === 'w2_t2').length;
      db.runTransaction = () => Promise.reject(Object.assign(new Error('Transaction aborted (too much contention)'), { code: 'aborted' }));
      out.c = await notifyOnce('w2_t3', 'W2 busy', { toRole: 'managers' }); out.cRetry = NOTE_RETRY.get('w2_t3');
      delete db.runTransaction; return out; });
    check(vn + ' W2 transaction timed out but landed -> server re-read finds ours: ok, created:true', w2t.a.ok && w2t.a.created === true, w2t.a);
    check(vn + ' W2 transaction timed out, never landed -> not ok (unknown), nothing written', !w2t.b.ok && w2t.b.kind === 'network' && w2t.bDocs === 0, { b: w2t.b, docs: w2t.bDocs });
    check(vn + ' W2 transaction lost a race (aborted) -> retried later, NOT treated as refused', !w2t.c.ok && w2t.c.kind === 'busy' && w2t.cRetry && !w2t.cRetry.refused, { c: w2t.c, r: w2t.cRetry });
    // fallback (no transactions): read-then-write still used
    await reset(page);
    const w2f = await page.evaluate(async () => { const s1 = await notifyOnce('w2_f1', 'W2 fallback', { toRole: 'managers' }); NOTE_OK.clear(); const s2 = await notifyOnce('w2_f1', 'W2 fallback', { toRole: 'managers' });
      NOTE_OK.clear(); const r = await Promise.all([notifyOnce('w2_f2', 'W2 fb race', { toRole: 'managers' }), notifyOnce('w2_f2', 'W2 fb race', { toRole: 'managers' })]);
      const docs = (await db.collection('notifications').get()).docs.filter(x => x.id === 'w2_f1' || x.id === 'w2_f2').length; return { s1: s1.created, s2: s2.created, race: r.map(x => x.created), docs }; });
    check(vn + ' W2 fallback (no transactions): created then found; fixed id -> one record each (race created flags: ' + JSON.stringify(w2f.race) + ' — known limit without transactions)', w2f.s1 === true && w2f.s2 === false && w2f.docs === 2, w2f);

    // ---------- W3: local copy WITHOUT the tick (stale), server has it, read times out -> job named, nothing written ----------
    await reset(page); await clearToasts(page);
    const jid = P + 'w3_j';
    await page.evaluate(async jid => { const j = Object.assign({}, jobById('j2'), { refNumber: 'JOB-W3' + jid, status: 'assigned', readings: { leftSafe: true, srv: 'w3' } }); delete j.id;
      await db.doc('jobs/' + jid).set(j); const loc = Object.assign({ id: jid }, j, { readings: { srv: 'stale' } }); S.jobs.push(loc); S.jobSub[jid] = emptySub(); }, jid);
    await beh(page, { ['^jobs/' + jid + '$']: { getHang: true } });
    const w3 = await page.evaluate(() => clearLeftSafeImm('j2', 'e4', null, 'test'));
    await beh(page, null);
    const t3 = await toasts(page), d3 = (await page.evaluate(async jid => (await db.doc('jobs/' + jid).get()).data(), jid)).readings;
    check(vn + ' W3 stale copy (no tick) + timed-out read: job IS named in the toast; server copy not written', w3.failed.includes('JOB-W3' + jid) && t3.some(t => t.includes('JOB-W3' + jid) && /check Readings/.test(t)) && d3.leftSafe === true && d3.srv === 'w3', { w3, t3, d3 });
    await beh(page, { ['^jobs/' + jid + '$']: { getFail: 'unavailable (test)' } }); await clearToasts(page);
    const w3b = await page.evaluate(() => clearLeftSafeImm('j2', 'e4', null, 'test')); await beh(page, null);
    check(vn + ' W3 failed read (error): job named too', w3b.failed.includes('JOB-W3' + jid), w3b);
    await page.evaluate(jid => { S.jobs = S.jobs.filter(x => x.id !== jid); }, jid);

    // ---------- S1: notifyOnce notice has fromId null and is listed for the manager who sent it ----------
    await reset(page);
    await page.evaluate(() => setUser('u_owner', true)); await W(page, 300);
    const s1 = await page.evaluate(async () => { await notifyOnce('s1_x', 'S1 notice from a background retry', { toRole: 'managers' }); const d = (await db.doc('notifications/s1_x').get()).data();
      return { fromId: d.fromId, listed: myNotifs().some(n => n.id === 's1_x') }; });
    check(vn + ' S1 notifyOnce: fromId null, shown to the manager on the sending device', s1.fromId === null && s1.listed, s1);
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);

    // ---------- S2: timeline entry fails -> flag NOT written; next try writes the entry once, then the flag ----------
    await reset(page);
    const A5 = P + 's2_a', B5 = P + 's2_b';
    await seedRep(page, A5, { description: 'S2 A IMMEDIATE', at: ago(300), immediate: true });
    await seedRep(page, B5, { description: 'S2 B', at: ago(100), followUpOf: A5, status: 'tagged', hazardId: 'hz_n5' });
    await beh(page, { ['^jobs/j2/events/']: { setFail: 'network unavailable (test)' } });
    const tellS2 = () => page.evaluate(async ([a, b]) => { const r = S.hzreports.find(x => x.id === b), cur = Object.assign({ id: a }, (await db.doc('hzreports/' + a).get()).data());
      return hzrImmKeptTell(a, r, { status: 'tagged', hazardId: 'hz_n5' }, 'j2', cur, true); }, [A5, B5]);
    const s2a = await tellS2(); const f1 = (await rep(page, A5)).immKeptToldAt, e1 = (await events(page, 'j2', `IMMEDIATE hazard report ${A5} left OPEN`)).length;
    await beh(page, null);
    const s2b = await tellS2(); const f2 = (await rep(page, A5)).immKeptToldAt, e2b = (await events(page, 'j2', `IMMEDIATE hazard report ${A5} left OPEN`)).length;
    const s2c = await tellS2(); const e2c = (await events(page, 'j2', `IMMEDIATE hazard report ${A5} left OPEN`)).length;
    check(vn + ' S2 entry failed: no flag; next try: entry once + flag; later: nothing more', s2a === 'told' && !f1 && e1 === 0 && !!f2 && e2b === 1 && e2c === 1 && s2c === 'before' && s2b === 'before', { s2a, f1, e1, s2b, f2, e2b, e2c, s2c });
    await closeReps(page, [A5, B5]);

    // ---------- S3: notice already there for a new kept-open event -> "already told ... earlier", not "were told" ----------
    await reset(page);
    const A6 = P + 's3_a', B6 = P + 's3_b';
    await seedRep(page, A6, { description: 'S3 A IMMEDIATE', at: ago(300), immediate: true, immKeptToldAt: ago(1000) });
    await seedRep(page, B6, { description: 'S3 B', at: ago(100), followUpOf: A6, status: 'tagged', hazardId: 'hz_n6' });
    await page.evaluate(async a => { await db.doc('notifications/immkept_' + a).set({ message: 'earlier', at: new Date(Date.now() - 3600e3).toISOString(), readBy: [], toRole: 'managers', fromId: null }); }, A6);
    await clearToasts(page);
    const s3 = await page.evaluate(([a, b]) => hzrCloseChain(S.hzreports.find(x => x.id === b), { status: 'tagged', hazardId: 'hz_n6' }, 'j2', {}), [A6, B6]);
    const t6 = await toasts(page);
    check(vn + ' S3 notice existed: toast "already told about report X earlier", NOT "The managers were told."', s3.before.includes(A6) && t6.some(t => t.includes(`The managers were already told about report ${A6} earlier.`)) && !t6.some(t => /The managers were told\./.test(t)), { s3, t6 });
    await closeReps(page, [A6, B6]);
    // fresh case still says "were told"
    await reset(page);
    const A7 = P + 's3n_a', B7 = P + 's3n_b';
    await seedRep(page, A7, { description: 'S3n A IMMEDIATE', at: ago(300), immediate: true });
    await seedRep(page, B7, { description: 'S3n B', at: ago(100), followUpOf: A7, status: 'tagged', hazardId: 'hz_n7' });
    await clearToasts(page);
    await page.evaluate(([a, b]) => hzrCloseChain(S.hzreports.find(x => x.id === b), { status: 'tagged', hazardId: 'hz_n7' }, 'j2', {}), [A7, B7]);
    const t7 = await toasts(page);
    check(vn + ' S3 new notice: toast "The managers were told."', t7.some(t => /The managers were told\./.test(t)) && !t7.some(t => /already told/.test(t)), { t7 });
    await closeReps(page, [A7, B7]);

    // ---------- S4: createCheck with hasPendingWrites -> unknown (network kind), not ok ----------
    await reset(page);
    const s4 = await page.evaluate(async () => { await db.doc('notifications/s4_x').set({ message: 'x' }); window.__beh = { '^notifications/s4_x$': { getMeta: { fromCache: false, hasPendingWrites: true } } };
      const c = await createCheck('notifications/s4_x'); const n = await notifyOnce('s4_x', 'S4', { toRole: 'managers' }); window.__beh = {};
      return { state: c.state, kind: writeFailKind(c.error), nOk: n.ok, nKind: n.kind }; });
    check(vn + ' S4 pending-writes copy: createCheck "unknown" (network, not refused); notifyOnce not ok', s4.state === 'unknown' && s4.kind === 'network' && s4.nOk === false && s4.nKind === 'network', s4);

    // ---------- S5b: decideExpense transaction aborted (contention) -> "try again", not "refused" ----------
    await reset(page);
    await page.evaluate(() => setUser('u_acct', true)); await W(page, 300);
    const s5 = await page.evaluate(async () => { const m = { description: 'Exp s5', qty: 1, unitCost: 10, source: 'Supplier', by: 'Jordan Cole', byId: 'u_tech1', at: now(), status: 'pending' };
      await db.doc('jobs/j2/materials/m_s5').set(m); const it = Object.assign({ id: 'm_s5' }, m); sub('j2').materials.unshift(it);
      db.runTransaction = () => Promise.reject(Object.assign(new Error('Transaction failed: aborted due to contention'), { code: 'aborted' }));
      document.querySelectorAll('#toasts .toast').forEach(t => t.remove());
      const r = await decideExpense(jobById('j2'), it, 'approved'); const t = [...document.querySelectorAll('#toasts .toast')].map(x => x.textContent.trim());
      delete db.runTransaction; return { r, t, st: (await db.doc('jobs/j2/materials/m_s5').get()).data().status }; });
    check(vn + ' S5b aborted transaction: "Someone else was changing this expense … Try again", not "refused"', s5.r === false && s5.st === 'pending' && s5.t.some(t => /Someone else was changing this expense.*Try again/.test(t)) && !s5.t.some(t => /refused/.test(t)), s5);
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);

    await reset(page);
    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
