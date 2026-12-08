// Round 1o tests: W1 (lateupd event time = later of update created / older report handled), W2 (audit columns + CSV), S2 (pre-1n copies: no eventAt), S3 (clock sanity sort guard), S5 (pendLogPut race: first wins), S6 (legacy move once per page). Harness copied from t16.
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

const tlOrder = (p, extra) => p.evaluate(async extra => {
  const evs = (await db.collection('jobs/j2/events').get()).docs.map(d => Object.assign({ id: d.id }, d.data())).concat(extra || []);
  const s = Object.assign(emptySub(), { events: evs });
  return [...jobTimeline(jobById('j2'), s).querySelectorAll('.ev')].map(x => x.textContent); }, extra);
const DAYMS = 24 * 3600 * 1000;

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const { page, log } = await open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hooks(page);
    await asUser(page, 'u_super'); await W(page, 300);
    const P = vn[0];

    // W1 (real flow): update B created 15 min before the older report A is red-tagged -> lateupd eventAt = taggedAt, line after the red tag line
    await reset(page); await clearToasts(page); await asUser(page, 'u_super');
    { const A = P + 'w1_a', B = P + 'w1_b', nid = 'lateupd_' + B, upAt = ago(900);
      await seedRep(page, A, { description: 'w1 older A', at: ago(3600) });
      await seedRep(page, B, { description: 'w1 update B', at: upAt, followUpOf: A });
      const ok = await page.evaluate(async A => hzReportLink(A, { id: 'hz_w1' + A, by: 'Priya Nandan', byId: 'u_super', at: new Date().toISOString() }, 'j2'), A);
      const ra = await rep(page, A), rb = await rep(page, B);
      await setOff(page, 0); await bg(page);
      const e = await EV(page, 'j2', nid);
      check(vn + ' W1 setup: A red-tagged now (15 min after B was created), B still open', ok === true && ra.status === 'tagged' && rb.status === 'open', { ok, a: ra.status, b: rb.status });
      check(vn + ' W1 lateupd eventAt = A.taggedAt (later than B.at), not B.at', e && e.eventAt === ra.taggedAt && Date.parse(e.eventAt) > Date.parse(upAt), e && { eventAt: e.eventAt, taggedAt: ra.taggedAt, upAt });
      const t = await tlOrder(page);
      const iR = t.findIndex(x => x.includes('Red tag written from the hazard report')), iL = t.findIndex(x => x.includes('Update to an already handled hazard report (report ' + B + ')'));
      check(vn + ' W1 timeline: the "Update to an already handled report" line sorts AFTER the red tag line', iR >= 0 && iL >= 0 && iL > iR, { iR, iL, t: t.slice(-4) });
      await closeReps(page, [A, B]); }

    // W1-b: handled report with no known handled time -> eventAt = the tell start
    await reset(page); await clearToasts(page); await asUser(page, 'u_super');
    { const A = P + 'w1u_a', B = P + 'w1u_b', nid = 'lateupd_' + B;
      await seedRep(page, A, { description: 'w1u A', at: ago(9000), status: 'tagged', hazardId: 'hz_w1u' });
      await seedRep(page, B, { description: 'w1u B', at: ago(5400), followUpOf: A });
      const t0 = await page.evaluate(() => Date.now()); await bg(page); const t1 = await page.evaluate(() => Date.now());
      const e = await EV(page, 'j2', nid), ea = e && Date.parse(e.eventAt);
      check(vn + ' W1-b handled time unknown -> eventAt = the tell start (not B.at)', e && ea >= t0 - 1000 && ea <= t1 + 1000, e && { eventAt: e.eventAt });
      await closeReps(page, [A, B]); }

    // W1-c: update created AFTER the older report was handled -> eventAt = the update time (unchanged behaviour)
    await reset(page); await clearToasts(page); await asUser(page, 'u_super');
    { const A = P + 'w1c_a', B = P + 'w1c_b', nid = 'lateupd_' + B, upAt = ago(3000);
      await seedRep(page, A, { description: 'w1c A', at: ago(9000), status: 'closed', closedReason: 'x', closedBy: 'Priya Nandan', closedById: 'u_super', closedAt: ago(6000) });
      await seedRep(page, B, { description: 'w1c B', at: upAt, followUpOf: A });
      await bg(page); const e = await EV(page, 'j2', nid);
      check(vn + ' W1-c update after the close -> eventAt = update created', e && e.eventAt === upAt, e && { eventAt: e.eventAt, upAt });
      await closeReps(page, [A, B]); }

    // W2 + S3: audit rows / table / CSV; sort agrees with the timeline; clock guard
    await reset(page); await clearToasts(page); await asUser(page, 'u_super');
    { const r = await page.evaluate(() => {
        const n = Date.now(), I = ms => new Date(n - ms).toISOString(), H = 3600 * 1000;
        const s = S.jobSub.j2 = S.jobSub.j2 || emptySub();
        const add = [
          { id: 'w2_a', type: 'note', note: 'AUDIT W2 ok', eventAt: I(3 * H), at: I(60 * 1000), by: 'Alex Kim', byId: 'u_appr', recordedBy: 'Priya Nandan', recordedById: 'u_super' },
          { id: 'w2_m1', type: 'note', note: 'MARK W2 2h', at: I(2 * H), by: 'x' },
          { id: 'w2_year', type: 'note', note: 'CLOCK YEAR BACK', eventAt: I(365 * 24 * H + 1800 * 1000), at: I(1800 * 1000), by: 'Jordan Cole', byId: 'u_tech1' },
          { id: 'w2_m2', type: 'note', note: 'MARK W2 45m', at: I(45 * 60 * 1000), by: 'x' },
          { id: 'w2_fut', type: 'note', note: 'CLOCK AHEAD', eventAt: new Date(n + 2 * H).toISOString(), at: I(50 * 60 * 1000), by: 'Jordan Cole', byId: 'u_tech1', recordedBy: 'Jordan Cole', recordedById: 'u_tech1' },
        ];
        s.events.push(...add);
        const rows = auditRows(); const ix = k => rows.findIndex(x => x.what.includes(k));
        const ra = rows[ix('AUDIT W2 ok')], ry = rows[ix('CLOCK YEAR BACK')], rf = rows[ix('CLOCK AHEAD')];
        const tl = [...jobTimeline(jobById('j2'), s).querySelectorAll('.ev')].map(x => x.textContent);
        const tx = k => tl.findIndex(x => x.includes(k));
        const keys = ['AUDIT W2 ok', 'MARK W2 2h', 'CLOCK AHEAD', 'MARK W2 45m', 'CLOCK YEAR BACK'];
        const tlOrd = keys.slice().sort((a, b) => tx(a) - tx(b)), auOrd = keys.slice().sort((a, b) => ix(b) - ix(a));
        const ymeta = tl[tx('CLOCK YEAR BACK')], fmeta = tl[tx('CLOCK AHEAD')];
        // on-screen table + CSV
        S.ui.auditQ = ''; const w = renderAudit(); document.body.appendChild(w);
        const head = [...w.querySelectorAll('thead th')].map(x => x.textContent);
        const tr = [...w.querySelectorAll('tbody tr')].find(x => x.textContent.includes('AUDIT W2 ok'));
        const cells = tr ? [...tr.children].map(x => x.textContent) : null;
        const trF = [...w.querySelectorAll('tbody tr')].find(x => x.textContent.includes('CLOCK AHEAD'));
        let csv = null; const od = downloadFile; downloadFile = async (nm, t) => { csv = t; }; w.querySelector('#csv').click(); downloadFile = od;
        w.remove(); s.events = s.events.filter(e => !add.some(a => a.id === e.id));
        return { ra, ry, rf, a: add, tlOrd, auOrd, ymeta, fmeta, head, cells, fcells: trF ? [...trF.children].map(x => x.textContent) : null, csv, fd: [fmtDate(add[0].eventAt), fmtDate(add[0].at), fmtDate(add[2].eventAt), fmtDate(add[2].at), fmtDate(add[4].eventAt), fmtDate(add[4].at)],
          unit: { y: tlSortAt(add[2]) === add[2].at, f: tlSortAt(add[4]) === add[4].at, ok: tlSortAt(add[0]) === add[0].eventAt,
            d29: tlSortAt({ at: I(0), eventAt: I(29 * 24 * H) }) !== undefined && tlSortAt({ at: add[1].at, eventAt: new Date(Date.parse(add[1].at) - 29 * 24 * H).toISOString() }) !== add[1].at,
            d31: tlSortAt({ at: add[1].at, eventAt: new Date(Date.parse(add[1].at) - 31 * 24 * H).toISOString() }) === add[1].at, noEv: tlSortAt({ at: add[1].at }) === add[1].at } };
      });
      check(vn + ' W2 audit row: event time = eventAt, saved = at, by = actor, recorded by = Priya', r.ra && r.ra.at === r.a[0].eventAt && r.ra.saved === r.a[0].at && r.ra.by === 'Alex Kim' && r.ra.rec === 'Priya Nandan', r.ra);
      check(vn + ' W2 recorded by empty when the actor wrote it on their own device', r.rf && r.rf.rec === '', r.rf);
      check(vn + ' W2 table header: Event time | Saved | What | By | Recorded by', JSON.stringify(r.head) === JSON.stringify(['Event time', 'Saved', 'What', 'By', 'Recorded by']), r.head);
      check(vn + ' W2 table row shows both times and recorded by', r.cells && r.cells[0] === r.fd[0] && r.cells[1] === r.fd[1] && r.cells[3] === 'Alex Kim' && r.cells[4] === 'Priya Nandan', { cells: r.cells, fd: r.fd });
      const csvL = (r.csv || '').split('\n'), cl = csvL.find(l => l.includes('AUDIT W2 ok'));
      check(vn + ' W2 CSV header + row with both ISO times and recorded by', csvL[0] === 'Event time,Saved,What,By,Recorded by' && cl && cl.startsWith(r.a[0].eventAt + ',' + r.a[0].at + ',') && cl.endsWith(',Alex Kim,Priya Nandan'), { h: csvL[0], cl });
      check(vn + ' W2/S3 audit order (newest first, reversed) = timeline order', JSON.stringify(r.tlOrd) === JSON.stringify(r.auOrd), { tl: r.tlOrd, au: r.auOrd });
      check(vn + ' S3 expected order: eventAt used when sane; bad clocks sorted by at', JSON.stringify(r.tlOrd) === JSON.stringify(['AUDIT W2 ok', 'MARK W2 2h', 'CLOCK AHEAD', 'MARK W2 45m', 'CLOCK YEAR BACK']), r.tlOrd);
      check(vn + ' S3 phone clock 1 year back: shown with its event time AND "saved 365 days later"', r.ymeta && r.ymeta.includes(r.fd[2]) && /saved 36[56] days later/.test(r.ymeta), r.ymeta);
      check(vn + ' S3 eventAt later than at: shown with event time AND "saved <at>"', r.fmeta && r.fmeta.includes(r.fd[4]) && r.fmeta.includes('saved ' + r.fd[5]), r.fmeta);
      check(vn + ' S3 audit row of the bad clock keeps both times', r.ry && r.ry.at === r.a[2].eventAt && r.ry.saved === r.a[2].at && r.fcells && r.fcells[0] === r.fd[4] && r.fcells[1] === r.fd[5], { ry: r.ry, fcells: r.fcells });
      check(vn + ' S3 helper: 1 year back -> at; ahead -> at; sane -> eventAt; 29 d -> eventAt; 31 d -> at; none -> at', Object.values(r.unit).every(Boolean), r.unit); }

    // S2: a pre-1n phone copy (no eventAt) -> memory path and direct-read path both give no eventAt; the entry falls back to at
    await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
    { const r = await page.evaluate(async P => {
        const api = await idb(); const nidL = 'immkept_' + P + 's2l', nidD = 'immkept_' + P + 's2d', nidP = 'immkept_' + P + 's2p';
        const old = (nid, id) => ({ mode: 'preview', ws: 'legacy', at: new Date(Date.now() - 4 * 3600 * 1000).toISOString(), nid, jid: 'j2', note: 'pre-1n ' + id, by: 'Alex Kim', byId: 'u_appr', keptId: id });
        await api.put('drafts', pendKey('j2', nidL), old(nidL, P + 's2l'));
        await draftsRefresh(); await new Promise(r => setTimeout(r, 100));
        const mL = HZ_IMMLOG.get(nidL);
        await api.put('drafts', pendKey('j2', nidD), old(nidD, P + 's2d')); PEND_HAS.add(pendKey('j2', nidD));
        const d = await pendStored('j2', nidD);
        await api.put('drafts', pendKey('j2', nidP), old(nidP, P + 's2p')); PEND_HAS.add(pendKey('j2', nidP));
        await pendLogPut(nidP, Object.assign({ jid: 'j2', note: 'new note', keptId: P + 's2p' }, pendCtx({ by: 'Priya Nandan', byId: 'u_super' }, new Date().toISOString())));
        const mP = HZ_IMMLOG.get(nidP), cP = await api.get('drafts', pendKey('j2', nidP));
        return { mL: mL && { eventAt: mL.eventAt, loaded: mL.loaded }, d: d && { eventAt: d.eventAt, by: d.by }, mP: mP && { eventAt: mP.eventAt, note: mP.note, byId: mP.byId }, cP: cP && { hasEv: 'eventAt' in cP, note: cP.note, byId: cP.byId }, nidL };
      }, P);
      check(vn + ' S2 memory path (load after reload): pre-1n copy -> eventAt empty (not the copy time)', r.mL && r.mL.loaded && r.mL.eventAt === '', r.mL);
      check(vn + ' S2 direct-read path (pendStored): pre-1n copy -> eventAt empty', r.d && r.d.eventAt === '' && r.d.by === 'Alex Kim', r.d);
      check(vn + ' S2 pendLogPut over a pre-1n copy: stored record wins whole (no new eventAt mixed in)', r.mP && r.mP.eventAt === '' && r.mP.note === 'pre-1n ' + P + 's2p' && r.mP.byId === 'u_appr' && r.cP && !r.cP.hasEv && r.cP.byId === 'u_appr', { mP: r.mP, cP: r.cP });
      await setOff(page, 0); await bg(page);
      const e = await EV(page, 'j2', r.nidL);
      check(vn + ' S2 written entry has no eventAt -> timeline uses at, no "saved" text', e && !('eventAt' in e) && e.by === 'Alex Kim' && !/saved/.test(e.meta), e && { eventAt: e.eventAt, meta: e.meta }); }

    // S5: two pendLogPut for the same notice at the same time -> the first record wins (memory and phone)
    await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
    { const r = await page.evaluate(async P => {
        const nid = 'immkept_' + P + 's5';
        const x1 = Object.assign({ jid: 'j2', note: 'FIRST note', keptId: P + 's5' }, pendCtx({ by: 'Alex Kim', byId: 'u_appr' }, new Date(Date.now() - 3600 * 1000).toISOString()));
        const x2 = Object.assign({ jid: 'j2', note: 'SECOND note', keptId: P + 's5' }, pendCtx({ by: 'Priya Nandan', byId: 'u_super' }, new Date().toISOString()));
        await Promise.all([pendLogPut(nid, x1), pendLogPut(nid, x2)]);
        const m = HZ_IMMLOG.get(nid), api = await idb(), c = await api.get('drafts', pendKey('j2', nid));
        const ks = (await api.keys('drafts', '')).filter(k => k.includes(encodeURIComponent('~nlog:' + nid)));
        const out = { m: m && { note: m.note, byId: m.byId, eventAt: m.eventAt }, c: c && { note: c.note, byId: c.byId, eventAt: c.eventAt }, nk: ks.length, e1: x1.eventAt };
        await pendLogDel(nid); return out; }, P);
      check(vn + ' S5 race: memory keeps the FIRST record whole (note, actor, eventAt)', r.m && r.m.note === 'FIRST note' && r.m.byId === 'u_appr' && r.m.eventAt === r.e1, r);
      check(vn + ' S5 race: phone copy = the first record, one key', r.c && r.c.note === 'FIRST note' && r.c.byId === 'u_appr' && r.c.eventAt === r.e1 && r.nk === 1, r); }

    // S6: the old-key move lists the store once per page (after a clean pass); again after an error, a Reset, another mode
    await reset(page); await clearToasts(page); await asUser(page, 'u_tech1');
    { const r = await page.evaluate(async P => {
        const api = await idb(); const ok = api.keys, og = api.get; let n = 0, failK = null;
        api.keys = function(st, pre){ if (pre === 'preview|legacy|') n++; return ok.apply(this, arguments); };
        api.get = function(st, k){ if (failK && k === failK) return Promise.reject(new Error('get fail (test)')); return og.apply(this, arguments); };
        const out = {};
        // one full refresh of its own (waits for a refresh already running, so calls are never merged)
        const R = async () => { while (DRAFT_REFRESH) await DRAFT_REFRESH; await draftsRefresh(); while (DRAFT_REFRESH) await DRAFT_REFRESH; };
        try{
          await R(); PEND_MOVED = ''; n = 0;
          await R(); await R(); await R();
          out.clean3 = n; out.mark = PEND_MOVED;
          // an error during the pass: not marked done, so it runs again
          const mk = id => 'preview|legacy|' + encodeURIComponent('u_appr') + '|j2|' + encodeURIComponent('~nlog:immkept_' + id);
          failK = mk(P + 's6'); await api.put('drafts', failK, { mode: 'preview', ws: 'legacy', user: 'u_appr', at: new Date().toISOString(), nid: 'immkept_' + P + 's6', jid: 'j2', note: 'old s6', keptId: P + 's6' });
          PEND_MOVED = ''; n = 0; await R(); out.errMark = PEND_MOVED; await R(); out.errRuns = n;
          failK = null; n = 0; await R(); await R(); out.afterFix = n; out.oldLeft = (await ok.call(api, 'drafts', 'preview|legacy|')).includes(mk(P + 's6'));
          // another mode's base was done -> this mode still runs once
          PEND_MOVED = 'live|legacy|'; n = 0; await R(); await R(); out.otherMode = n;
          await pendLogDel('immkept_' + P + 's6');
        } finally { api.keys = ok; api.get = og; }
        // Reset example data clears the flag
        const oc = confirmBox; confirmBox = async () => true; try{ await resetExampleData(); } finally { confirmBox = oc; }
        out.afterReset = PEND_MOVED;
        return out; }, P);
      check(vn + ' S6 three refreshes -> the old keys are listed once, then marked done', r.clean3 === 1 && r.mark === 'preview|legacy|', r);
      check(vn + ' S6 a pass with an error is not marked done (runs again), then once after it works', r.errMark === '' && r.errRuns === 2 && r.afterFix === 1 && r.oldLeft === false, r);
      check(vn + ' S6 another mode done -> this mode runs once', r.otherMode === 1, r);
      check(vn + ' S6 "Reset example data" clears the done flag', r.afterReset === '', r); }

    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
