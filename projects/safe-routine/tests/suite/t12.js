// Round 1j fix tests: W1 (immkept_ entry kept on its own retry list after the report is closed), S1 (already-exists = re-read),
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

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const { page, log } = await open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hooks(page);
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);
    const P = vn[0];

    // ================= W1: notice confirmed, entry fails, the kept IMMEDIATE report is closed by a manager =================
    for (const mode of ['no-tx', 'tx']){
      await reset(page); if (mode === 'tx') await txOn(page);
      const m = mode.replace('-', ''), A = P + 'w1' + m + '_a', B = P + 'w1' + m + '_b';
      await seedRep(page, A, { description: 'W1 A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'W1 B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_w1' + m });
      const RE = `IMMEDIATE hazard report ${A} left OPEN`;
      await beh(page, { ['^jobs/j2/events/immkept_' + A + '_' + B + '$']: { setErr: { code: 'unavailable', message: 'unavailable (test)' } } });
      await setOff(page, 0); await page.evaluate(() => hzRelinkPending());
      const s0 = await page.evaluate(a => ({ ok: NOTE_OK.has('immkept_' + a), logged: NOTE_LOGGED.has('immkept_' + a), list: HZ_IMMLOG.has('immkept_' + a) }), A + '_' + B);
      await beh(page, null);
      await mgrClose(page, A); // a manager closes the kept report before the retry
      const seen = [];
      for (const s of [10, 31, 200, 800, 1500]){ await setOff(page, s); await page.evaluate(() => hzRelinkPending()); seen.push((await events(page, 'j2', RE)).length); }
      const end = await page.evaluate(([a, b]) => ({ logged: NOTE_LOGGED.has('immkept_' + a + '_' + b), list: HZ_IMMLOG.has('immkept_' + a + '_' + b), untold: HZ_UNTOLD.has(b) }), [A, B]);
      check(`${vn} W1 [${mode}] notice confirmed, entry failed, report closed by a manager -> entry still written on a later sync (after the wait), exactly once`,
        s0.ok && !s0.logged && s0.list && JSON.stringify(seen) === JSON.stringify([0, 1, 1, 1, 1]) && end.logged && !end.list && (await nNotes(page, 'immkept_' + A + '_' + B)) === 1, { s0, seen, end });
      check(`${vn} W1 [${mode}] the flag is written too, and the closed report stays closed`, !!(await rep(page, A)).immKeptToldAt && (await rep(page, A)).status === 'closed');
      await closeReps(page, [A, B]);
    }
    // W1 keeps retrying with the wait while the entry still fails (report closed), and nothing is dropped
    await reset(page);
    { const A = P + 'w1k_a', B = P + 'w1k_b';
      await seedRep(page, A, { description: 'W1k A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'W1k B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_w1k' });
      await beh(page, { ['^jobs/j2/events/immkept_' + A + '_' + B + '$']: { setErr: { code: 'unavailable', message: 'unavailable (test)' } } });
      await setOff(page, 0); await page.evaluate(() => hzRelinkPending());
      await mgrClose(page, A);
      const k = 'jobs/j2/events/immkept_' + A + '_' + B + ':set', seen = [];
      for (const s of [10, 31, 100, 152, 400, 753]){ await setOff(page, s); await page.evaluate(() => hzRelinkPending()); seen.push(await cnt(page, k)); }
      const still = await page.evaluate(a => HZ_IMMLOG.has('immkept_' + a), A + '_' + B);
      await beh(page, null); await setOff(page, 1400); await page.evaluate(() => hzRelinkPending());
      const ev = (await events(page, 'j2', `IMMEDIATE hazard report ${A} left OPEN`)).length;
      check(vn + ' W1 entry keeps failing after the close: retried with the wait (tries at 0, 31, 152, 753 s), never dropped; written once when the server works',
        JSON.stringify(seen) === JSON.stringify([1, 2, 2, 3, 3, 4]) && still && ev === 1, { seen, still, ev });
      await closeReps(page, [A, B]); }

    // ================= S4: entry refused -> honest wording, no more background tries =================
    await reset(page); await clearToasts(page);
    { const A = P + 's4_a', B = P + 's4_b';
      await seedRep(page, A, { description: 'S4 A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'S4 B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_s4' });
      await beh(page, { ['^jobs/j2/events/immkept_' + A + '_' + B + '$']: { setErr: { code: 'permission-denied', message: 'Missing or insufficient permissions' } } });
      const k = 'jobs/j2/events/immkept_' + A + '_' + B + ':set';
      for (const s of [0, 31, 200, 700, 1300]){ await setOff(page, s); await page.evaluate(() => hzRelinkPending()); }
      const n = await cnt(page, k), tl = await page.evaluate(() => window.__toastLog.slice()), st = await page.evaluate(a => ({ list: HZ_IMMLOG.has('immkept_' + a), refused: !!NOTE_RETRY.get('immkept_' + a)?.refused, lineRefused: !!HZ_IMMLOG.get('immkept_' + a)?.refused }), A + '_' + B), pw = await page.evaluate(async a => (await db.doc('notifications/pendwarn_immkept_' + a).get()).exists, A + '_' + B);
      check(vn + ' S4 background entry refused: tried once, ONE toast "timeline entry for report … couldn\'t be recorded — the server refused it … office is told", never "tried again later"; r2f W3: line KEPT (marked refused, not written again), office pendwarn notice sent',
        n === 1 && tl.filter(m => m === `The managers' notice about report ${A} WAS sent, but its job timeline entry couldn't be recorded — the server refused it (permission or settings). The office is being told and will add the line by hand. Your work is not blocked.`).length === 1 /* r1k S4 wording, r2f W3, r2g W1 wording */
          && !tl.some(m => /tried again later/.test(m)) && !tl.some(m => /could not be sent — call them now/.test(m)) && !st.refused && st.list && st.lineRefused && pw, { n, tl, st, pw });
      await page.evaluate(a => pendLogDel('immkept_' + a), A + '_' + B);
      await beh(page, null); await closeReps(page, [A, B]); }
    // foreground: refused -> refused wording; network -> the old wording
    await reset(page);
    { await beh(page, { '^jobs/j2/events/s4fg_r$': { setErr: { code: 'permission-denied', message: 'Missing or insufficient permissions' } }, '^jobs/j2/events/s4fg_n$': { setErr: { code: 'unavailable', message: 'unavailable' } } });
      const r = await page.evaluate(async () => { const a = await logEventOnce('j2', 's4fg_r', 'hazard', { note: 'x' }, false); const ta = window.__toastLog.slice(); window.__toastLog = [];
        const b = await logEventOnce('j2', 's4fg_n', 'hazard', { note: 'y' }, false); return { a, ta, b, tb: window.__toastLog.slice(), stR: !!NOTE_RETRY.get('s4fg_r')?.refused, stN: !!NOTE_RETRY.get('s4fg_n') }; });
      check(vn + ' S4 foreground: refused -> "couldn\'t be recorded — the server refused it", no "tried again later"; network -> "it is tried again later" (unchanged)',
        r.a === false && r.ta.length === 1 && /server refused it/.test(r.ta[0]) && !/tried again later/.test(r.ta[0]) && r.stR && r.b === false && r.tb.length === 1 && /couldn't be recorded yet — it is tried again later/.test(r.tb[0]) && !r.stN, r);
      await beh(page, null); }

    // ================= S1: already-exists from a fixed-id create = re-read =================
    for (const mode of ['no-tx', 'tx']){
      await reset(page); await clearToasts(page);
      const m = mode.replace('-', '');
      const r = await page.evaluate(async ([m, tx]) => {
        const E = () => Object.assign(new Error('Document already exists'), { code: 'already-exists' });
        if (tx) db.runTransaction = () => Promise.reject(E());
        const out = {};
        // notice that is really there (an earlier try arrived)
        await db.doc('notifications/s1_' + m + '_yes').set({ message: 'S1 earlier try', at: now(), readBy: [], fromId: null, toRole: 'managers' });
        if (!tx) window.__beh = { ['^notifications/s1_' + m + '_']: { setErr: { code: 'already-exists', message: 'Document already exists' } } };
        out.yes = await notifyOnce('s1_' + m + '_yes', 'S1 msg', { toRole: 'managers' }, { bg: true, rep: 'S1Y' });
        out.yesSt = NOTE_RETRY.get('s1_' + m + '_yes') || null;
        // "already exists" but the re-read finds nothing: try again later (network), never refused
        out.no = await notifyOnce('s1_' + m + '_no', 'S1 msg', { toRole: 'managers' }, { bg: true, rep: 'S1N' });
        out.noSt = NOTE_RETRY.get('s1_' + m + '_no') || null;
        out.tl = window.__toastLog.slice(); out.chip = NET.bad;
        window.__beh = {}; delete db.runTransaction; return out; }, [m, mode === 'tx']);
      check(`${vn} S1 [${mode}] already-exists on a fixed-id notice: re-read -> found = ok (no refusal, no "call them now")`, r.yes.ok && !r.yesSt && !r.tl.some(t => /call them now|refused/.test(t)), r);
      check(`${vn} S1 [${mode}] already-exists but not found on re-read: not ok, kind network, retried later (not refused)`, !r.no.ok && r.no.kind === 'network' && r.noSt && !r.noSt.refused, r);
    }
    // createDocR (the form path): already-exists on the first write, the record is there -> ok/existed, no toast
    await reset(page); await clearToasts(page);
    { const r = await page.evaluate(async () => { await db.doc('hzreports/s1_cd').set({ description: 'earlier try', status: 'open' });
        window.__beh = { '^hzreports/s1_cd': { setErr: { code: 'already-exists', message: 'Document already exists' } } };
        const a = await createDocR('hzreports/s1_cd', { description: 'earlier try', status: 'open' }, false, false); const ta = window.__toastLog.slice(); window.__toastLog = [];
        const b = await createDocR('hzreports/s1_cd2', { description: 'x' }, false, false); const tb = window.__toastLog.slice();
        window.__beh = {}; await db.doc('hzreports/s1_cd').set({ status: 'closed' }); return { a: { ok: a.ok, existed: a.existed }, ta, b: { ok: b.ok, kind: b.kind }, tb }; });
      check(vn + ' S1 createDocR: already-exists + record there -> ok (existed), no toast; record not there -> network, "check your connection", not refused',
        r.a.ok && r.a.existed && r.ta.length === 0 && !r.b.ok && r.b.kind === 'network' && r.tb.length === 1 && /check your connection/.test(r.tb[0]), r); }

    // ================= S2: unauthenticated = "auth" =================
    await reset(page); await clearToasts(page);
    { const r = await page.evaluate(async () => { const E = (code, m) => Object.assign(new Error(m), { code });
        const k1 = writeFailKind(E('unauthenticated', 'The request does not have valid authentication credentials')), k2 = writeFailKind(E('firestore/unauthenticated', 'x'));
        window.__beh = { '^jobs/j2/notes/s2_w$': { setErr: { code: 'unauthenticated', message: 'The request does not have valid authentication credentials' } } };
        const w = await writeDocR('jobs/j2/notes/s2_w', { text: 'x' }, false, false); window.__beh = {};
        return { k1, k2, wk: w.kind, chip: NET.bad, tl: window.__toastLog.slice() }; });
      const chip = await chipTxt(page);
      check(vn + ' S2 unauthenticated -> kind "auth"; no Weak signal chip; toast says sign in again (reload)', r.k1 === 'auth' && r.k2 === 'auth' && r.wk === 'auth' && !r.chip && !/Weak signal/.test(chip)
        && r.tl.length === 1 && /sign-in has expired.*Sign in again \(reload the page\)/.test(r.tl[0]) && !/check your connection/.test(r.tl[0]), Object.assign(r, { chip }));
    }
    // background managers' notice: unauthenticated -> stopped, ONE toast, no chip
    await reset(page); await clearToasts(page);
    { const A = P + 's2a_a', B = P + 's2a_b';
      await seedRep(page, A, { description: 'S2a A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'S2a B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_s2a' });
      await beh(page, { ['^notifications/immkept_' + A + '_' + B + '$']: { setErr: { code: 'unauthenticated', message: 'The request does not have valid authentication credentials' } } });
      for (const s of [0, 31, 200, 700, 1300]){ await setOff(page, s); await page.evaluate(() => hzRelinkPending()); }
      const n = await cnt(page, 'notifications/immkept_' + A + '_' + B + ':set'), tl = await page.evaluate(() => window.__toastLog.slice()), chip = await chipTxt(page), nb = await page.evaluate(() => NET.bad);
      // r1k W1: auth is no longer a stop — retried at the 10-min pace (tries at 0, 700, 1300 s), still ONE toast
      check(vn + ' S2 background notice unauthenticated: retried every 10 min (3 tries in 0..1300 s), exactly ONE toast "… sign-in has expired … call them now.", no Weak signal chip',
        n === 3 && tl.filter(m => m === `Managers' notice for report ${A} could not be sent — your sign-in has expired; sign in again (it is tried again every 10 minutes), and call them now.`).length === 1 && tl.length === 1 && !nb && !/Weak signal/.test(chip), { n, tl, chip, nb });
      await beh(page, null); await closeReps(page, [A, B]); }
    // chain close in the foreground: unauthenticated -> sign-in wording, not "it will be retried", not "server refused"
    await reset(page); await clearToasts(page);
    { const A = P + 's2c_a', B = P + 's2c_b';
      await seedRep(page, A, { description: 'S2c A IMMEDIATE', at: ago(300), immediate: true });
      await seedRep(page, B, { description: 'S2c B', at: ago(100), followUpOf: A, status: 'tagged', hazardId: 'hz_s2c' });
      await beh(page, { ['^notifications/immkept_' + A + '_' + B + '$']: { setErr: { code: 'unauthenticated', message: 'unauthenticated' } } });
      await page.evaluate(([a, b]) => hzrCloseChain(S.hzreports.find(x => x.id === b), { status: 'tagged', hazardId: 'hz_s2c' }, 'j2', {}), [A, B]);
      const tl = await page.evaluate(() => window.__toastLog.slice());
      // r1k: new wording (retried every 10 min) and the summary is the ONLY toast (no second noteFail toast)
      check(vn + ' S2 chain close, notice unauthenticated: ONE toast "sign-in has expired. Sign in again (… every 10 minutes), and call them now", not "will be retried" / "server refused"',
        tl.length === 1 && tl.some(m => /couldn't be sent yet — your sign-in has expired\. Sign in again \(it is tried again every 10 minutes\), and call them now\./.test(m)) && !tl.some(m => /will be retried|server refused/.test(m)), { tl });
      await beh(page, null); await closeReps(page, [A, B]); }

    // ================= S3: decideExpense — offline first, busy by code only =================
    await reset(page);
    await page.evaluate(() => setUser('u_acct', true)); await W(page, 300);
    const s3 = await page.evaluate(async () => {
      const out = {}; let i = 0;
      const run = async (err, offlineDuring) => { const id = 'm_s3_' + (i++); const m = { description: 'Exp ' + id, qty: 1, unitCost: 10, source: 'Supplier', by: 'Jordan Cole', byId: 'u_tech1', at: now(), status: 'pending' };
        await db.doc('jobs/j2/materials/' + id).set(m); const it = Object.assign({ id }, m); sub('j2').materials.unshift(it);
        db.runTransaction = () => { if (offlineDuring) Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true }); return Promise.reject(err); };
        document.querySelectorAll('#toasts .toast').forEach(t => t.remove());
        const r = await decideExpense(jobById('j2'), it, 'approved'); const t = [...document.querySelectorAll('#toasts .toast')].map(x => x.textContent.trim());
        delete navigator.onLine; delete db.runTransaction; return { r, t }; };
      const E = (code, m) => Object.assign(new Error(m), code ? { code } : {});
      out.offline = await run(E('aborted', 'Transaction aborted (connection lost)'), true);
      out.otherCode = await run(E('ECONNRESET', 'stored version does not match (socket)'), false);
      out.noCode = await run(E(null, 'Transaction failed: aborted due to contention'), false);
      out.code = await run(E('aborted', 'aborted'), false);
      out.auth = await run(E('unauthenticated', 'The request does not have valid authentication credentials'), false);
      out.onLineBack = navigator.onLine;
      return out; });
    const busyRe = /Someone else was changing this expense/;
    check(vn + ' S3 decideExpense offline during the step: "Couldn\'t reach the server", not "Someone else was changing"', s3.offline.r === false && s3.offline.t.some(t => /Couldn't reach the server/.test(t)) && !s3.offline.t.some(t => busyRe.test(t)), s3.offline);
    check(vn + ' S3 decideExpense error with an unknown code + "does not match" message: NOT busy (message ignored when a code is there)', s3.otherCode.r === false && !s3.otherCode.t.some(t => busyRe.test(t)), s3.otherCode);
    check(vn + ' S3 decideExpense no code + "aborted due to contention": busy; code aborted: busy', s3.noCode.t.some(t => busyRe.test(t)) && s3.code.t.some(t => busyRe.test(t)), { noCode: s3.noCode, code: s3.code });
    check(vn + ' S2/S3 decideExpense unauthenticated: "sign-in has expired … Sign in again", not "refused"', s3.auth.t.some(t => /sign-in has expired.*Sign in again \(reload the page\)/.test(t)) && !s3.auth.t.some(t => /refused/.test(t)) && s3.onLineBack !== false, s3.auth);
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);

    // ================= wording: the form toast names "the office" =================
    await reset(page); await clearToasts(page);
    { const A = P + 'wd_a';
      await seedRep(page, A, { description: 'WD handled A', at: ago(300), status: 'tagged', hazardId: 'hz_wd', taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: ago(200) });
      await page.evaluate(() => setUser('u_appr', true)); await W(page, 300);
      await page.evaluate(() => { window.__toastLog = []; });
      await beh(page, { ['^notifications/lateupd_']: { setErr: { code: 'permission-denied', message: 'Missing or insufficient permissions' } } });
      await page.evaluate(id => hazardReportForm(jobById('j2'), { followUpOf: id, description: 'WD update via form', immediate: false, at: now(), byId: 'u_appr', jobId: 'j2' }), A); await W(page, 600);
      await page.evaluate(() => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.querySelector('input[name=imm][value=no]').checked = true; f.requestSubmit(); }); await W(page, 2500);
      const tl = await page.evaluate(() => window.__toastLog.slice());
      check(vn + ' wording: form toast says "The office got the normal notice …" (correct with or without a supervisor), not "The managers got"', tl.some(m => /^The office got the normal notice about this update, but the server refused/.test(m)) && !tl.some(m => /managers got the normal notice/.test(m)), { tl });
      await beh(page, null);
      await page.evaluate(() => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
      await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);
      const ids = await page.evaluate(a => S.hzreports.filter(r => r.id === a || r.followUpOf === a).map(r => r.id), A); await closeReps(page, ids); }

    await reset(page);
    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
