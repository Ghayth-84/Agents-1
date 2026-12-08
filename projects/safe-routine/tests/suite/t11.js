// Round 1i fix tests: W1 (timeline entry with a fixed id: timeout + late landing + retry = one entry; two devices = one entry; quiet),
// W2 (refused / temporary decided by error code; failed-precondition in a transaction = busy), and the four suggestions.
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
const reset = p => p.evaluate(() => { [NOTE_OK, NOTE_MINE, NOTE_LOGGED, NOTE_RETRY, NOTE_AT, NOTE_TRIED, HZ_RECHECK, HZ_UNTOLD].forEach(m => m.clear()); window.__beh = {}; window.__cnt = {}; window.__off = 0; window.__toastLog = []; delete db.runTransaction; });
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

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const { page, log } = await open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hooks(page);
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);
    const P = vn[0];

    // ================= W1 =================
    for (const mode of ['no-tx', 'tx']){
      await reset(page); if (mode === 'tx') await txOn(page);
      const A = P + 'w1' + mode.replace('-', '') + '_a', B = P + 'w1' + mode.replace('-', '') + '_b';
      await seedRep(page, A, { description: 'W1 A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'W1 B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_w1' + mode });
      const RE = `IMMEDIATE hazard report ${A} left OPEN`;
      if (mode === 'tx') await page.evaluate(() => { window.__txHangEntry = 2600; });
      else await beh(page, { ['^jobs/j2/events/immkept_']: { setDelayOnce: 2600 } });
      const t1 = await tell(page, A, B, 'hz_w1' + mode, true);
      const st1 = await page.evaluate(a => ({ logged: NOTE_LOGGED.has('immkept_' + a), retry: !!NOTE_RETRY.get('immkept_' + a), refused: !!NOTE_RETRY.get('immkept_' + a)?.refused }), A + '_' + B);
      const e1 = (await events(page, 'j2', RE)).length, f1 = (await rep(page, A)).immKeptToldAt;
      await W(page, 1500); // the first try lands late
      const eLate = (await events(page, 'j2', RE)).length;
      await page.evaluate(() => { NOTE_RETRY.clear(); }); // time passed
      const t2 = await tell(page, A, B, 'hz_w1' + mode, true);
      const e2 = (await events(page, 'j2', RE)).length, f2 = (await rep(page, A)).immKeptToldAt;
      const tl = await page.evaluate(() => window.__toastLog.slice());
      check(`${vn} W1 [${mode}] entry timed out (not written yet, no flag, retry wait set, not refused), landed late, retry -> exactly ONE entry, flag written`,
        t1 === 'told' && !st1.logged && st1.retry && !st1.refused && e1 === 0 && !f1 && eLate === 1 && e2 === 1 && !!f2 && t2 === 'before', { t1, st1, e1, f1, eLate, e2, f2, t2 });
      check(`${vn} W1 [${mode}] background retries are quiet (no "No answer from the server" toast)`, !tl.some(m => NOANS.test(m)), { tl });
      // a third call adds nothing
      await tell(page, A, B, 'hz_w1' + mode, true);
      check(`${vn} W1 [${mode}] a later call adds nothing`, (await events(page, 'j2', RE)).length === 1);
      // two devices: device 2 (fresh page state, flag removed) finds the fixed-id entry; nothing added
      await page.evaluate(async a => { await db.doc('hzreports/' + a).update({ immKeptToldAt: null }); [NOTE_OK, NOTE_MINE, NOTE_LOGGED, NOTE_AT, NOTE_TRIED, NOTE_RETRY].forEach(m => m.clear()); }, A);
      const t3 = await tell(page, A, B, 'hz_w1' + mode, true);
      check(`${vn} W1 [${mode}] second device, flag missing: entry found by its fixed id -> still ONE entry, flag written again`, t3 === 'before' && (await events(page, 'j2', RE)).length === 1 && !!(await rep(page, A)).immKeptToldAt, { t3 });
      // two devices at the same moment, entry missing: both write -> ONE entry
      const two = await page.evaluate(async ([jid]) => { const RE2 = 'Two devices entry';
        const r = await Promise.all([logEventOnce(jid, 'w1two_' + (db.runTransaction ? 'tx' : 'n'), 'hazard', { note: RE2 + ' (device 1)' }, true), logEventOnce(jid, 'w1two_' + (db.runTransaction ? 'tx' : 'n'), 'hazard', { note: RE2 + ' (device 2)' }, true)]);
        const n = (await db.collection('jobs/' + jid + '/events').get()).docs.filter(d => /Two devices entry/.test(d.data().note || '') && d.id.startsWith('w1two_' + (db.runTransaction ? 'tx' : 'n'))).length; return { r, n }; }, ['j2']);
      check(`${vn} W1 [${mode}] two devices write the same entry at once -> both ok, ONE entry`, two.r.every(Boolean) && two.n === 1, two);
      await beh(page, null); await closeReps(page, [A, B]);
    }
    // the timeline readers still show fixed-id entries: SAFE_ID filter, order by time, rendered text
    const rd = await page.evaluate(async () => { await loadJobSub('j2'); const ev = sub('j2').events, ix = ev.findIndex(e => /^immkept_/.test(e.id));
      const sorted = ev.every((e, i) => !i || String(ev[i - 1].at) <= String(e.at)); const txt = ix >= 0 ? timelineItem(Object.assign({ kind: 'event' }, ev[ix])).textContent : '';
      return { found: ix >= 0, n: ev.filter(e => /^immkept_/.test(e.id)).length, sorted, txt: txt.slice(0, 120) }; });
    check(vn + ' W1 timeline readers: fixed-id entries loaded (SAFE_ID ok), in time order, rendered with their text', rd.found && rd.sorted && /left OPEN/.test(rd.txt), rd);
    // foreground (not bg) failure shows one honest toast, without "No answer from the server"
    await reset(page); await clearToasts(page);
    await beh(page, { ['^jobs/j2/events/fg_']: { setErr: { code: 'unavailable', message: 'unavailable (test)' } } });
    const fg = await page.evaluate(() => logEventOnce('j2', 'fg_1', 'hazard', { note: 'fg entry' }, false));
    const tfg = await page.evaluate(() => window.__toastLog.slice()); await beh(page, null);
    check(vn + ' W1 foreground entry failure: one toast "timeline entry couldn\'t be recorded yet — it is tried again later"', fg === false && tfg.filter(m => /timeline entry couldn't be recorded yet/.test(m)).length === 1 && !tfg.some(m => NOANS.test(m)), { fg, tfg });

    // ================= W2 =================
    await reset(page);
    const wk = await page.evaluate(() => { const E = (code, message) => Object.assign(new Error(message), code ? { code } : {});
      return {
        deadline: writeFailKind(E('deadline-exceeded', 'Deadline exceeded')), unavailable: writeFailKind(E('unavailable', 'The service is currently unavailable')),
        unauth: writeFailKind(E('unauthenticated', 'The request does not have valid authentication credentials')), internal: writeFailKind(E('internal', 'Internal error')),
        exhausted: writeFailKind(E('resource-exhausted', 'Quota exceeded')), cancelled: writeFailKind(E('cancelled', 'Cancelled')), unknown: writeFailKind(E('unknown', 'Unknown')),
        aborted: writeFailKind(E('aborted', 'aborted')), perm: writeFailKind(E('permission-denied', 'network says no')), permPrefix: writeFailKind(E('firestore/permission-denied', 'Missing or insufficient permissions')),
        invalid: writeFailKind(E('invalid-argument', 'Document exceeds maximum size')), notFound: writeFailKind(E('not-found', 'No document to update')),
        noCodeNet: writeFailKind(E(null, 'Failed to fetch')), noCodeRef: writeFailKind(E(null, 'Missing or insufficient permissions')), otherCode: writeFailKind(E('ECONNRESET', 'socket hang up')),
        busyFp: txBusy(E('failed-precondition', 'the stored version does not match the required base version')), busyAb: txBusy(E('aborted', 'Transaction aborted')),
        busyMsg: txBusy(E(null, 'The transaction stored version does not match')), notBusyDl: txBusy(E('deadline-exceeded', 'Deadline exceeded (aborted?)')), notBusyPerm: txBusy(E('permission-denied', 'aborted by rules')) }; });
    const net = ['deadline', 'unavailable', 'internal', 'exhausted', 'cancelled', 'unknown', 'aborted', 'noCodeNet', 'otherCode'], ref = ['perm', 'permPrefix', 'invalid', 'notFound', 'noCodeRef'];
    check(vn + ' W2 writeFailKind by code: temporary codes = network, refusal codes = refused (code wins over message); no code = message', net.every(k => wk[k] === 'network') && ref.every(k => wk[k] === 'refused') && wk.unauth === 'auth' /* round 1j S2 */, wk);
    check(vn + ' W2 txBusy: aborted / failed-precondition (and "does not match" with no code) = busy; deadline-exceeded / permission-denied are not', wk.busyFp && wk.busyAb && wk.busyMsg && !wk.notBusyDl && !wk.notBusyPerm, wk);
    // background retries with backoff for temporary codes (message would have been taken for a refusal before)
    for (const [code, msg] of [['deadline-exceeded', 'Deadline exceeded'], ['unavailable', 'The service is currently unavailable']]){ /* round 1j S2: unauthenticated is no longer retried (t12) */
      await reset(page);
      const A = P + 'w2' + code.slice(0, 4) + '_a', B = P + 'w2' + code.slice(0, 4) + '_b';
      await seedRep(page, A, { description: 'W2 A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'W2 B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_' + code });
      await beh(page, { ['^notifications/immkept_' + A + '_' + B + '$']: { setErr: { code, message: msg } } });
      const k = 'notifications/immkept_' + A + '_' + B + ':set', seen = [];
      for (const s of [0, 10, 31, 100, 152]){ await setOff(page, s); await page.evaluate(() => hzRelinkPending()); seen.push(await cnt(page, k)); }
      const st = await page.evaluate(a => NOTE_RETRY.get('immkept_' + a), A + '_' + B), tl = await page.evaluate(() => window.__toastLog.slice());
      check(`${vn} W2 code ${code}: retried with the wait (tries at 0, 31, 152 s), not refused, no "call them now" toast`, JSON.stringify(seen) === JSON.stringify([1, 1, 2, 2, 3]) && st && !st.refused && !tl.some(m => /call them now/.test(m)), { seen, st, tl });
      await beh(page, null); await closeReps(page, [A, B]);
    }
    // permission-denied: refused once, one toast, no more tries
    await reset(page);
    { const A = P + 'w2perm_a', B = P + 'w2perm_b';
      await seedRep(page, A, { description: 'W2p A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'W2p B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_perm' });
      await beh(page, { ['^notifications/immkept_' + A + '_' + B + '$']: { setErr: { code: 'permission-denied', message: 'network-looking message (test)' } } });
      for (const s of [0, 31, 200, 700, 1300]){ await setOff(page, s); await page.evaluate(() => hzRelinkPending()); }
      const tl = await page.evaluate(() => window.__toastLog.slice());
      check(vn + ' W2 permission-denied (even with a network-looking message): tried once, refused, exactly ONE "call them now" toast', (await cnt(page, 'notifications/immkept_' + A + '_' + B + ':set')) === 1 && tl.filter(m => m === `Managers' notice for report ${A} could not be sent — call them now.`).length === 1, { n: await cnt(page, 'notifications/immkept_' + A + '_' + B + ':set'), tl });
      await beh(page, null); await closeReps(page, [A, B]); }
    // failed-precondition inside a transaction -> busy (retried), not refused
    await reset(page);
    const fp = await page.evaluate(async () => { db.runTransaction = () => Promise.reject(Object.assign(new Error('the stored version does not match the required base version'), { code: 'failed-precondition' }));
      const r = await notifyOnce('w2_fp', 'W2 fp', { toRole: 'managers' }); const st = NOTE_RETRY.get('w2_fp'); delete db.runTransaction; return { r, st, chip: NET.bad }; });
    check(vn + ' W2 transaction failed-precondition -> kind busy, retried later, not refused', !fp.r.ok && fp.r.kind === 'busy' && fp.st && !fp.st.refused, fp);
    // transaction with a temporary code that is not a lost race -> network (retried), not refused
    const dl = await page.evaluate(async () => { db.runTransaction = () => Promise.reject(Object.assign(new Error('Deadline exceeded'), { code: 'deadline-exceeded' }));
      const r = await notifyOnce('w2_dl', 'W2 dl', { toRole: 'managers' }); const st = NOTE_RETRY.get('w2_dl'); delete db.runTransaction; return { r, st }; });
    check(vn + ' W2 transaction deadline-exceeded -> network (retried), not refused', !dl.r.ok && dl.r.kind === 'network' && !dl.st.refused, dl);

    // ================= Suggestion 1: no contradicting messages =================
    // 1a: chain close, notice refused -> chain toast says refused / call them now, never "it will be retried"
    await reset(page); await clearToasts(page);
    { const A = P + 's1_a', B = P + 's1_b';
      await seedRep(page, A, { description: 'S1 A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'S1 B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_s1' });
      await beh(page, { ['^notifications/immkept_' + A + '_' + B + '$']: { setErr: { code: 'permission-denied', message: 'Missing or insufficient permissions' } } });
      await page.evaluate(([a, b]) => hzrCloseChain(S.hzreports.find(x => x.id === b), { status: 'tagged', hazardId: 'hz_s1' }, 'j2', {}), [A, B]);
      const tl = await page.evaluate(() => window.__toastLog.slice());
      check(vn + ' S1a refused chain notice: toast says "server refused … call them now", never "it will be retried"', tl.some(m => /server refused the managers' notice.*call them now/.test(m)) && !tl.some(m => /will be retried/.test(m)), { tl });
      await beh(page, null); await closeReps(page, [A, B]); }
    // 1b: network failure still says "it will be retried; call them now"
    await reset(page);
    { const A = P + 's1n_a', B = P + 's1n_b';
      await seedRep(page, A, { description: 'S1n A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'S1n B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_s1n' });
      await beh(page, { ['^notifications/immkept_' + A + '_' + B + '$']: { setErr: { code: 'unavailable', message: 'unavailable' } } });
      await page.evaluate(([a, b]) => hzrCloseChain(S.hzreports.find(x => x.id === b), { status: 'tagged', hazardId: 'hz_s1n' }, 'j2', {}), [A, B]);
      const tl = await page.evaluate(() => window.__toastLog.slice()), un = await page.evaluate(b => HZ_UNTOLD.get(b), B);
      check(vn + ' S1b network failure: "could NOT be told yet — it will be retried; call them now" and the id is queued for the retry', tl.some(m => /could NOT be told yet.*will be retried; call them now/.test(m)) && !tl.some(m => /refused/.test(m)) && Array.isArray(un) && un.includes(A), { tl, un });
      await beh(page, null); await closeReps(page, [A, B]); }
    // 1c/1d: late update sent from the report form, "needs review" notice refused
    for (const mgrOk of [true, false]){
      await reset(page); await clearToasts(page);
      const A = P + 's1f' + (mgrOk ? 'y' : 'n') + '_a';
      await seedRep(page, A, { description: 'S1f handled A', at: ago(300), status: 'tagged', hazardId: 'hz_s1f', taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: ago(200) });
      await page.evaluate(() => setUser('u_appr', true)); await W(page, 300);
      await page.evaluate(() => { window.__toastLog = []; });
      const B0 = { ['^notifications/lateupd_']: { setErr: { code: 'permission-denied', message: 'Missing or insufficient permissions' } } };
      if (!mgrOk) B0['^notifications$'] = { addFail: 'network unavailable (test)' };
      await beh(page, B0);
      await page.evaluate(id => hazardReportForm(jobById('j2'), { followUpOf: id, description: 'S1f update via form', immediate: false, at: now(), byId: 'u_appr', jobId: 'j2' }), A); await W(page, 600);
      await page.evaluate(() => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.querySelector('input[name=imm][value=no]').checked = true; f.requestSubmit(); }); await W(page, 2500);
      const tl = await page.evaluate(() => window.__toastLog.slice());
      const mgrNote = await page.evaluate(async () => (await db.collection('notifications').get()).docs.map(d => d.data()).filter(n => (n.toRole === 'managers' || n.toRole === 'owner') && /HAZARD REPORT UPDATED/.test(n.message || '') && /S1f update via form/.test(n.message || '')).length);
      if (mgrOk) check(vn + ' S1c form: needs-review notice refused, normal managers\' notice sent -> says "office got the normal notice … tell them it needs review", NOT "could not be sent — call them now"',
        mgrNote >= 1 && tl.some(m => /office got the normal notice about this update, but the server refused/.test(m)) && !tl.some(m => /could not be sent — call them now/.test(m)), { mgrNote, tl });
      else check(vn + ' S1d form: needs-review notice refused AND the normal managers\' notice failed -> "Managers\' notice for report … could not be sent — call them now"',
        tl.some(m => /^Managers' notice for report .* could not be sent — call them now\.$/.test(m)) && !tl.some(m => /(managers|office) got the normal notice/.test(m)), { mgrNote, tl });
      await beh(page, null);
      await page.evaluate(() => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
      await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);
      const ids = await page.evaluate(a => S.hzreports.filter(r => r.id === a || r.followUpOf === a).map(r => r.id), A); await closeReps(page, ids);
    }

    // ================= Suggestion 2: entry not written -> HZ_UNTOLD, retried with the wait (not only at the 10-min check) =================
    await reset(page);
    { const A = P + 's2_a', B = P + 's2_b';
      await seedRep(page, A, { description: 'S2 A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'S2 B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_s2' });
      await beh(page, { ['^jobs/j2/events/immkept_' + A + '_' + B + '$']: { setErr: { code: 'unavailable', message: 'unavailable' } } });
      const k = 'jobs/j2/events/immkept_' + A + '_' + B + ':set', seen = [];
      for (const s of [0, 10, 31, 100, 152]){ await setOff(page, s); await page.evaluate(() => hzRelinkPending()); seen.push(await cnt(page, k)); }
      const mid = await page.evaluate(([a, b]) => ({ untold: HZ_UNTOLD.get(b), notices: null }), [A, B]);
      await beh(page, null); await setOff(page, 760); await page.evaluate(() => hzRelinkPending());
      const end = await page.evaluate(([a, b]) => ({ untold: HZ_UNTOLD.has(b), logged: NOTE_LOGGED.has('immkept_' + a + '_' + b) }), [A, B]);
      const ev = (await events(page, 'j2', `IMMEDIATE hazard report ${A} left OPEN`)).length;
      check(vn + ' S2 entry failed: queued in HZ_UNTOLD; entry retried at 0, 31, 152 s (the wait), then written ONCE; queue cleared; notice sent once',
        JSON.stringify(seen) === JSON.stringify([1, 1, 2, 2, 3]) && mid.untold && mid.untold.includes(A) && !end.untold && end.logged && ev === 1 && (await nNotes(page, 'immkept_' + A + '_' + B)) === 1 && !!(await rep(page, A)).immKeptToldAt, { seen, mid, end, ev });
      await closeReps(page, [A, B]); }
    // late update: entry missing, the report is handled meanwhile -> entry still written; counted only when written
    await reset(page);
    { const A = P + 's2l_a', B = P + 's2l_b';
      await seedRep(page, A, { description: 'S2l handled A', at: ago(300), status: 'tagged', hazardId: 'hz_s2l', taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: ago(200) });
      await seedRep(page, B, { description: 'S2l late update B', at: ago(100), followUpOf: A });
      await beh(page, { ['^jobs/j2/events/lateupd_' + B + '$']: { setErr: { code: 'unavailable', message: 'unavailable' } } });
      const n0 = await page.evaluate(() => hzRelinkPending());
      const s0 = await page.evaluate(b => ({ ok: NOTE_OK.has('lateupd_' + b), logged: NOTE_LOGGED.has('lateupd_' + b) }), B);
      await beh(page, null);
      await page.evaluate(async b => { await db.doc('hzreports/' + b).update({ status: 'closed', closedReason: 'handled meanwhile' }); S.hzreports.find(x => x.id === b).status = 'closed'; }, B);
      await setOff(page, 10); const n1 = await page.evaluate(() => hzRelinkPending()); const e1 = (await events(page, 'j2', `report ${B}\\) — left open`)).length;
      await setOff(page, 31); const n2 = await page.evaluate(() => hzRelinkPending()); const e2 = (await events(page, 'j2', `report ${B}\\) — left open`)).length;
      await setOff(page, 200); const n3 = await page.evaluate(() => hzRelinkPending()); const e3 = (await events(page, 'j2', `report ${B}\\) — left open`)).length;
      check(vn + ' S2/S4 late update: entry failed -> not counted (n=0); report handled meanwhile -> entry still written after the wait (once), counted then; nothing more later',
        n0 === 0 && s0.ok && !s0.logged && n1 === 0 && e1 === 0 && n2 === 1 && e2 === 1 && n3 === 0 && e3 === 1 && (await nNotes(page, 'lateupd_' + B)) === 1, { n0, s0, n1, e1, n2, e2, n3, e3 });
      await closeReps(page, [A, B]); }
    // HZ_UNTOLD pruning: an entry for a report that is no longer handled with older open reports is dropped
    await reset(page);
    const pr = await page.evaluate(async () => { HZ_UNTOLD.set('no_such_report', ['x1']); const hz0 = S.hzreports.find(r => r.status === 'open'); if (hz0) HZ_UNTOLD.set(hz0.id, ['x2']);
      await hzRelinkPending(); return { a: HZ_UNTOLD.has('no_such_report'), b: hz0 ? HZ_UNTOLD.has(hz0.id) : false }; });
    check(vn + ' S4 HZ_UNTOLD entries no longer relevant are pruned', !pr.a && !pr.b, pr);

    // ================= Suggestion 3: transaction timeout re-read uses the short VERIFY limit =================
    await reset(page);
    const s3 = await page.evaluate(async () => { db.runTransaction = () => new Promise(() => {}); window.__beh = { '^notifications/s3_x$': { getHang: true } };
      const t0 = performance.now(); const r = await notifyOnce('s3_x', 'S3', { toRole: 'managers' }); const ms = performance.now() - t0; window.__beh = {}; delete db.runTransaction; return { r, ms: Math.round(ms) }; });
    check(vn + ' S3 timed-out transaction: the re-read waits VERIFY_TIMEOUT (400 ms in this test), not the write limit again (1500 ms): total < 2.4 s', !s3.r.ok && s3.r.kind === 'network' && s3.ms < 2400 && s3.ms >= 1800, s3);

    await reset(page);
    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
