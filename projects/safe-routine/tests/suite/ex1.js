// ex1: "Export all data" (ARCH2-PLAN step A1, ROADMAP "Architecture step": a tested export of every collection).
// E1 owner: the Settings card + button; the click downloads ONE JSON file (Blob link when there is no downloads service);
//    format / version / exportedAt / exportedById; every collection in the preview db is in the file with the same count and
//    the same data (deep equal), every job sub-collection too (also the old "extractions" one), no collection the app stores
//    is missing; plain data only; the success message; one access-log line (ax_exp_<writer>_<8 a-z0-9>, what "all", n).
// E2 the claude.ai downloads service is used when it is there (file name + same JSON).
// E3 non-plain values (Date, Timestamp-like) become ISO text and are counted in "converted".
// E4 a failed read: nothing is downloaded, a clear message, no access-log line.
// E5 technician (and every other non-owner role): no button, the function refuses (no file, no access-log line).
// E6 phone: the card fits (no sideways scroll).
// E7 the save step: no downloads service in the claude.ai frame (live / PREVIEW_FALLBACK / window.claude.use there) -> stop
//    before any read, never a Blob link there; declined / rate_limited / other save errors; downloadFile's messages; a failed
//    service look-up (not stored as null, tried again); access-log line only after a real save.
// M1-M14: mutation proofs (the built page is changed; the matching check must FAIL).
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = fs.readFileSync(require('./paths').APP, 'utf8');
const SHOT = require('./paths').OUT + '/';
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info).slice(0, 900) : '')); };
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 200) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 200); };

async function open(browser, vp, html) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 600, isMobile: vp.width < 600, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  const log = [];
  page.on('console', m => { if (m.type() === 'error') log.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => log.push('pageerror: ' + e.message));
  await page.route('**/*', r => {
    const u = r.request().url();
    if (u.startsWith('http://sr.test')) return r.fulfill({ status: 200, contentType: 'text/html', body: html || BASE });
    if (/qrcode\.min\.js/.test(u)) return r.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    return r.abort();
  });
  await page.goto('http://sr.test/', { waitUntil: 'load' });
  await W(page, 1500);
  return { ctx, page, log };
}
// Put at least one record in every collection the seed leaves empty, an old "extractions" doc and an id the screens skip.
const fill = p => safe(p, async () => {
  const t = new Date().toISOString();
  const add = (path, d) => db.doc(path).set(d);
  if (!Object.keys(db._col('customers')).length) await add('customers/cx1', { name: 'Test Customer', phone: '519-555-0000', createdAt: t });
  if (!Object.keys(db._col('equipment')).length) await add('equipment/ex1', { manufacturer: 'Test', model: 'M1', createdAt: t });
  if (!Object.keys(db._col('consent')).length) await add('consent/cs1', { type: 'qr_activation', equipmentId: 'e1', at: t, by: 'Dana Whitfield' });
  if (!Object.keys(db._col('hzreports')).length) await add('hzreports/hr1', { jobId: 'j2', description: 'Test report', status: 'open', at: t, byId: 'u_tech1' });
  if (!Object.keys(db._col('accesslog')).length) await add('accesslog/ax_exp_u_owner_abcdefgh', { at: t, byId: 'u_owner', kind: 'export', what: 'archive', n: 1, v: 1 });
  await add('jobs/j1/extractions/xo1', { value: 12.5, at: t, nested: { list: [1, 'a', null, true] } });
  await add('feedback/bad id with spaces', { text: 'An id the screens skip', at: t });
  return Object.keys(db.cols).length;
});
// What the preview db holds now: {top:{name:count}, sub:{"jobs/<id>/<sub>":count}, raw}
const dbState = p => safe(p, () => {
  const top = {}, sub = {}, other = [];
  for (const [path, docs] of Object.entries(db.cols)) {
    const parts = path.split('/'), n = Object.keys(docs).length;
    if (parts.length === 1) top[path] = n;
    else if (parts.length === 3) sub[path] = n;
    else other.push(path);
  }
  return { top, sub, other, raw: JSON.parse(JSON.stringify(db.cols)) };
});
const isPlain = (v, path, bad) => {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return;
  if (typeof v === 'number') { if (!Number.isFinite(v)) bad.push(path); return; }
  if (Array.isArray(v)) { v.forEach((x, i) => isPlain(x, path + '[' + i + ']', bad)); return; }
  if (typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) { Object.keys(v).forEach(k => isPlain(v[k], path + '.' + k, bad)); return; }
  bad.push(path);
};
const same = (a, b) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
const sortKeys = v => Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.keys(v).sort().reduce((o, k) => (o[k] = sortKeys(v[k]), o), {}) : v;
const axLines = p => safe(p, async () => (await db.collection('accesslog').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));

// Compares an export file with the db state taken just before it. Returns {ok, info}.
function compare(file, st) {
  const info = {}; let ok = true;
  const cols = file && file.collections || {};
  // every top-level collection in the db is in the file with the same count + data
  info.missingTop = Object.keys(st.top).filter(c => !cols[c]);
  info.countTop = Object.keys(st.top).filter(c => cols[c] && cols[c].length !== st.top[c]);
  info.dataTop = [];
  for (const c of Object.keys(st.top)) for (const d of (cols[c] || [])) { if (!same(d.data, st.raw[c][d.id])) info.dataTop.push(c + '/' + d.id); }
  // every sub-collection path in the db (jobs/<id>/<sub>) is in the file
  info.missingSub = []; info.dataSub = [];
  for (const [path, n] of Object.entries(st.sub)) {
    if (!n) continue;
    const [c, id, s] = path.split('/');
    const doc = (cols[c] || []).find(x => x.id === id);
    const list = doc && doc.sub && doc.sub[s];
    if (!list || list.length !== n) { info.missingSub.push(path + ' want ' + n + ' got ' + (list ? list.length : 'none')); continue; }
    for (const x of list) if (!same(x.data, st.raw[path][x.id])) info.dataSub.push(path + '/' + x.id);
  }
  info.other = st.other;
  const bad = []; isPlain(file, 'file', bad); info.notPlain = bad.slice(0, 5);
  ok = !info.missingTop.length && !info.countTop.length && !info.dataTop.length && !info.missingSub.length && !info.dataSub.length && !st.other.length && !bad.length;
  return { ok, info };
}

// ---------------- checks (each returns true / false; the mutation proofs run them again) ----------------
async function chkE1(p, vn) {
  await as(p, 'u_owner');
  await fill(p);
  await safe(p, () => { S.ui.settingsTab = 'company'; go('settings'); }); await W(p, 300);
  const btn = await safe(p, () => { const b = document.querySelector('#exportCard #exportBtn'); return { there: !!b, text: b ? b.textContent.trim() : '', dl: downloadsApi === undefined ? 'undef' : downloadsApi === null ? 'null' : 'obj', card: (document.querySelector('#exportCard') || {}).textContent || '' }; });
  const st = await dbState(p);
  const ax0 = (await axLines(p)).length;
  let file = null, name = '', err = '';
  try {
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }), p.click('#exportBtn')]);
    name = dl.suggestedFilename();
    const fp = await dl.path(); file = JSON.parse(fs.readFileSync(fp, 'utf8'));
    fs.writeFileSync(SHOT + vn + '-export.json', JSON.stringify(file, null, 1));
  } catch (e) { err = String(e.message || e).slice(0, 200); }
  await W(p, 600);
  const cmp = compare(file, st);
  const meta = file ? { format: file.format, version: file.version, at: file.exportedAt, by: file.exportedById, mode: file.mode, ex: file.exampleData, converted: file.converted, keys: Object.keys(file.collections || {}) } : null;
  const metaOk = !!file && file.format === 'saferoutine-export' && file.version === 1 && typeof file.exportedAt === 'string' && new Date(file.exportedAt).toISOString() === file.exportedAt
    && Math.abs(Date.now() - Date.parse(file.exportedAt)) < 120000 && file.exportedById === 'u_owner' && file.mode === 'preview' && file.exampleData === true && file.converted === 0;
  // every collection the app stores today is in the file (also when empty), and every doc has {id, data, sub}
  const want = ['app', 'users', 'customers', 'equipment', 'jobs', 'feedback', 'consent', 'hazards', 'hzreports', 'teams', 'auditlog', 'projects', 'notifications', 'vanstock', 'accesslog'];
  const allCols = !!file && want.every(c => Array.isArray(file.collections[c]) && file.collections[c].length > 0);
  const shapeOk = !!file && Object.values(file.collections).every(l => l.every(d => typeof d.id === 'string' && d.data && typeof d.data === 'object' && d.sub && typeof d.sub === 'object'));
  const cfg = file && (file.collections.app || []).find(x => x.id === 'config');
  const jobSubs = file ? file.collections.jobs.every(j => ['notes', 'media', 'materials', 'events', 'help', 'extractions'].every(s => Array.isArray(j.sub[s]))) : false;
  const extr = file ? ((file.collections.jobs.find(j => j.id === 'j1') || { sub: {} }).sub.extractions || []).length : -1;
  const badId = file ? file.collections.feedback.some(x => x.id === 'bad id with spaces') : false;
  // the counts in the file match what is in it
  let countsOk = !!file;
  if (file) { for (const c of Object.keys(file.collections)) if (file.counts[c] !== file.collections[c].length) countsOk = false;
    const sums = {}; file.collections.jobs.forEach(j => Object.entries(j.sub).forEach(([s, l]) => { sums[s] = (sums[s] || 0) + l.length; }));
    Object.entries(sums).forEach(([s, n]) => { if (file.counts['jobs/*/' + s] !== n) countsOk = false; }); }
  const total = file ? Object.values(file.collections).reduce((n, l) => n + l.length + l.reduce((m, d) => m + Object.values(d.sub).reduce((k, x) => k + x.length, 0), 0), 0) : -1;
  const ax = await axLines(p), mine = ax.filter(r => r.kind === 'export' && r.what === 'all');
  const axOk = ax.length === ax0 + 1 && mine.length === 1 && /^ax_exp_u_owner_[a-z0-9]{8}$/.test(mine[0].id) && mine[0].byId === 'u_owner' && mine[0].n === total;
  const label = await safe(p, () => AX_WHAT.all);
  const toast = await safe(p, () => [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent.trim()));
  const toastOk = Array.isArray(toast) && toast.some(t => /^Export done: \d+ records saved in saferoutine-all-data-.*\.json\. This is example data/.test(t));
  const ok = btn.there && /Export all data/.test(btn.text) && /Photo files/.test(btn.card) && !err && /^saferoutine-all-data-\d{4}-\d{2}-\d{2}-\d{4}-example\.json$/.test(name)
    && metaOk && allCols && shapeOk && !!cfg && cfg.data.companyName && cmp.ok && jobSubs && extr === 1 && badId && countsOk && axOk && label === 'All data (JSON)' && toastOk;
  check(`${vn} E1 owner: Settings card, one JSON file by a Blob link, meta, every collection + job sub-collection (incl. extractions) with the same counts and data as the db, plain data, counts, one access-log line (ax_exp_u_owner_<8>, what all, n=${total}), success message`, ok,
    { btn: { there: btn.there, dl: btn.dl }, err, name, meta, allCols, shapeOk, cfg: !!cfg, cmp: cmp.info, jobSubs, extr, badId, countsOk, total, ax: { before: ax0, after: ax.length, mine: mine.map(r => [r.id, r.n]) }, label, toast });
  return ok;
}
async function chkE2(p, vn) {
  await as(p, 'u_owner');
  const r = await safe(p, async () => {
    const old = downloadsApi; downloadsApi = { save: async o => { window.__dl = o; } }; window.__dl = null;
    let ok, d; try { ok = await exportAllData(); d = window.__dl; } finally { downloadsApi = old; }
    let j = null; try { j = JSON.parse(d.data); } catch (e) {}
    return { ok, file: d && d.filename, fmt: j && j.format, jobs: j && j.collections.jobs.length, n: S.jobs.length };
  });
  const ok = r.ok === true && /^saferoutine-all-data-.*\.json$/.test(r.file || '') && r.fmt === 'saferoutine-export' && r.jobs >= r.n && r.n > 0;
  check(`${vn} E2 the claude.ai downloads service is used when it is there (file name + JSON)`, ok, r);
  return ok;
}
async function chkE3(p, vn) {
  await as(p, 'u_owner');
  const r = await safe(p, async () => {
    const oc = db.collection.bind(db);
    db.collection = path => { const q = oc(path); if (path !== 'feedback') return q; const g = q.get;
      q.get = async () => { const s = await g(); s.docs.push({ id: 'fx_conv', data: () => ({ when: new Date('2026-12-01T10:00:00.000Z'), ts: { toDate: () => new Date('2026-12-02T10:00:00.000Z') }, n: NaN, ok: 'text', list: [new Date('2026-12-03T10:00:00.000Z')] }) }); return s; };
      return q; };
    try { const c = await exportCollect(); const d = c.ok ? c.file.collections.feedback.find(x => x.id === 'fx_conv') : null; return { ok: c.ok, conv: c.ok && c.file.converted, d: d && d.data, json: c.ok && JSON.stringify(c.file).length > 0 }; }
    finally { db.collection = oc; }
  });
  const ok = r.ok === true && r.conv === 4 && r.d && r.d.when === '2026-12-01T10:00:00.000Z' && r.d.ts === '2026-12-02T10:00:00.000Z' && r.d.n === null && r.d.ok === 'text' && r.d.list[0] === '2026-12-03T10:00:00.000Z';
  check(`${vn} E3 non-plain values: Date and Timestamp-like -> ISO text, NaN -> null, counted in "converted"`, ok, r);
  return ok;
}
async function chkE4(p, vn) {
  await as(p, 'u_owner');
  const ax0 = (await axLines(p)).length;
  const r = await safe(p, async () => {
    const oc = db.collection.bind(db);
    db.collection = path => { const q = oc(path); if (path === 'jobs/j2/notes') q.get = () => Promise.reject(Object.assign(new Error('unavailable (test)'), { code: 'unavailable' })); return q; };
    const old = downloadsApi; downloadsApi = { save: async o => { window.__dl = o; } }; window.__dl = null;
    try { const ok = await exportAllData(); return { ok, dl: window.__dl, toast: [...document.querySelectorAll('#toasts .toast.bad')].map(t => t.textContent.trim()) }; }
    finally { db.collection = oc; downloadsApi = old; }
  });
  await W(p, 300);
  const ax1 = (await axLines(p)).length;
  const ok = r.ok === false && r.dl === null && Array.isArray(r.toast) && r.toast.some(t => /Export stopped: some data couldn't be read \(jobs\/j2\/notes\)\. Nothing was downloaded\./.test(t)) && ax1 === ax0;
  check(`${vn} E4 a failed read: nothing downloaded, a clear message naming what failed, no access-log line`, ok, { r, ax0, ax1 });
  return ok;
}
async function chkE5(p, vn) {
  const out = {}; let ok = true;
  for (const u of ['u_tech1', 'u_dispatch', 'u_super', 'u_acct', 'u_solo']) {
    await as(p, u);
    await safe(p, () => { S.ui.settingsTab = 'company'; go('settings'); }); await W(p, 200);
    const ax0 = (await axLines(p)).length;
    const r = await safe(p, async () => {
      const btn = !!document.querySelector('#exportBtn') || !!document.querySelector('#exportCard');
      const card = exportCard();
      const old = downloadsApi; downloadsApi = { save: async o => { window.__dl = o; } }; window.__dl = null;
      let blob = 0; const ocu = URL.createObjectURL; URL.createObjectURL = b => { blob++; return ocu.call(URL, b); };
      try { const res = await exportAllData(); const col = await exportCollect();
        return { role: S.role, btn, card: card === null, res, refused: col.ok === false && col.refused === true && !col.file, dl: window.__dl, blob, toast: [...document.querySelectorAll('#toasts .toast.bad')].map(t => t.textContent.trim()).includes('Only the owner can export all data.') };
      } finally { URL.createObjectURL = ocu; downloadsApi = old; }
    });
    await W(p, 300);
    const ax1 = (await axLines(p)).length;
    out[u] = Object.assign({ ax0, ax1 }, r);
    if (!(r.btn === false && r.card && r.res === false && r.refused && r.dl === null && r.blob === 0 && r.toast && ax1 === ax0)) ok = false;
  }
  check(`${vn} E5 technician, dispatcher, Team Leader, accountant, Solo: no export button, exportCard() gives nothing, exportAllData() / exportCollect() refuse (no file, no access-log line)`, ok, out);
  return ok;
}
async function chkE6(p, vn) {
  await as(p, 'u_owner');
  await safe(p, () => { S.ui.settingsTab = 'company'; go('settings'); }); await W(p, 300);
  await safe(p, () => document.querySelector('#exportCard').scrollIntoView({ block: 'center' })); await W(p, 200);
  const r = await safe(p, () => { const c = document.querySelector('#exportCard').getBoundingClientRect(), b = document.querySelector('#exportBtn').getBoundingClientRect();
    return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, cr: Math.round(c.right), br: Math.round(b.right), bh: Math.round(b.height) }; });
  await p.screenshot({ path: SHOT + vn + '-settings.png' });
  const ok = r.sw <= r.cw && r.cr <= r.cw && r.br <= r.cw && r.bh >= 32;
  check(`${vn} E6 the card and button fit the screen (no sideways scroll)`, ok, r);
  return ok;
}

// E7 the save step: in the claude.ai frame (live / example data after the live data failed (PREVIEW_FALLBACK) / example
// data after the db service failed, window.claude.use there) with no downloads service: stop before any read, no Blob link;
// expSave itself never uses a Blob link there; declined / rate_limited / other save errors; downloadFile's own messages
// (no service / look-up throws); a failed look-up is not stored (not null) and is tried again; access-log line only after
// a real save.
async function chkE7(p, vn) {
  await as(p, 'u_owner');
  const r = await safe(p, async () => {
    const o = { mode, pf: PREVIEW_FALLBACK, claude: window.claude, ax: axExport, ocu: URL.createObjectURL, dl: downloadsApi, col: db.collection, doc: db.doc };
    let order = [], blob = 0, reads = 0;
    axExport = (w, n) => { order.push('ax:' + w); };
    URL.createObjectURL = b => { blob++; return o.ocu.call(URL, b); };
    db.collection = function (path) { reads++; return o.col.call(db, path); };
    db.doc = function (path) { reads++; return o.doc.call(db, path); };
    const toasts = () => [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent.trim());
    const reset = () => { order = []; blob = 0; reads = 0; const t = document.querySelector('#toasts'); if (t) t.innerHTML = ''; };
    const svc = (fn) => ({ save: async x => { order.push('save'); if (fn) fn(x); } });
    const run = async () => ({ res: await exportAllData(), blob, reads, order: order.slice(), toast: toasts() });
    const out = { online: navigator.onLine };
    try {
      // A: no downloads service in the claude.ai frame -> stop before reading, "unavailable", no Blob link, no access-log line
      reset(); mode = 'live'; PREVIEW_FALLBACK = false; delete window.claude; downloadsApi = undefined;
      out.liveNone = await run();
      reset(); mode = 'preview'; PREVIEW_FALLBACK = true; downloadsApi = undefined;
      out.fallbackNone = await run();
      reset(); mode = 'preview'; PREVIEW_FALLBACK = false; window.claude = { use: async () => null }; downloadsApi = undefined;
      out.frameNone = await run();
      // A2: expSave itself (no Blob link in the frame; a Blob link in plain preview)
      const es = async () => { reset(); const res = await expSave('t.json', '{}'); return { res, blob }; };
      out.saveFrame = await es();
      delete window.claude; mode = 'live'; out.saveLive = await es();
      mode = 'preview'; PREVIEW_FALLBACK = true; out.saveFallback = await es();
      PREVIEW_FALLBACK = false; out.savePlain = await es();
      mode = 'live';
      // B/C/D: the service refuses
      for (const [k, err] of [['declined', { code: 'declined' }], ['rate', { code: 'rate_limited' }], ['other', Object.assign(new Error('disk full (test)'), { code: 'x' })]]) {
        reset(); downloadsApi = svc(() => { throw err; });
        out[k] = await run();
      }
      // A3: the service is there at the start but gone at save time (exportAllData's own "unavailable" branch)
      reset(); downloadsApi = svc(); let lost = false;
      db.collection = function (path) { reads++; if (!lost) { lost = true; downloadsApi = undefined; window.claude = { use: async () => null }; } return o.col.call(db, path); };
      out.lostAtSave = await run();
      db.collection = function (path) { reads++; return o.col.call(db, path); };
      delete window.claude;
      // downloadFile's own messages (the CSV buttons): no service / the look-up throws
      reset(); downloadsApi = undefined; window.claude = { use: async () => null };
      out.dfNull = { res: await downloadFile('t.csv', 'a'), toast: toasts() };
      reset(); window.claude = { use: async () => { throw new Error('not ready (test)'); } };
      out.dfThrow = { res: await downloadFile('t.csv', 'a'), toast: toasts() };
      // E: a failed look-up is not stored; the next look-up is tried again
      reset(); downloadsApi = undefined; window.claude = { use: async () => null };
      const f1 = await downloadFile('t.csv', 'a'); const afterNull = downloadsApi;
      window.claude = { use: async () => { throw new Error('not ready (test)'); } };
      const f2 = await exportAllData(); const afterThrow = downloadsApi;
      let got = null; window.claude = { use: async n => n === 'downloads' ? svc(x => { got = x.filename; }) : null };
      order = [];
      const f3 = await exportAllData();
      out.lookup = { f1, afterNull: afterNull === null ? 'null' : typeof afterNull, f2, afterThrow: afterThrow === null ? 'null' : typeof afterThrow, f3, got, kept: !!(downloadsApi && downloadsApi.save), order: order.slice() };
      // E2: a null left in downloadsApi (old state) does not block the look-up
      reset(); downloadsApi = null; window.claude = { use: async () => svc() };
      out.fromNull = await run();
      // F: the access-log line comes only after the save worked
      reset(); downloadsApi = svc();
      out.gate = await run();
    } finally {
      mode = o.mode; PREVIEW_FALLBACK = o.pf; if (o.claude === undefined) delete window.claude; else window.claude = o.claude;
      axExport = o.ax; URL.createObjectURL = o.ocu; downloadsApi = o.dl; db.collection = o.col; db.doc = o.doc;
    }
    return out;
  });
  const NA = "Downloads aren't available in this view.";
  const none = (x, msg) => !!x && x.res === false && x.blob === 0 && !x.order.includes('ax:all') && x.toast.some(t => t.includes(msg));
  const early = x => none(x, NA) && x.reads === 0;
  const parts = {
    // isOffline() is a const (navigator.onLine===false), so it can't be stubbed: the live-mode cases need an online browser
    browserOnline: r.online === true,
    liveNone: early(r.liveNone), fallbackNone: early(r.fallbackNone), frameNone: early(r.frameNone),
    lostAtSave: none(r.lostAtSave, NA) && r.lostAtSave.reads > 0 && !r.lostAtSave.order.includes('save'),
    saveFrame: !!r.saveFrame && r.saveFrame.res === 'unavailable' && r.saveFrame.blob === 0,
    saveLive: !!r.saveLive && r.saveLive.res === 'unavailable' && r.saveLive.blob === 0,
    saveFallback: !!r.saveFallback && r.saveFallback.res === 'unavailable' && r.saveFallback.blob === 0,
    savePlain: !!r.savePlain && r.savePlain.res === true && r.savePlain.blob === 1,
    declined: none(r.declined, 'Export cancelled. Nothing was downloaded.'),
    rate: none(r.rate, 'A download is already waiting for your OK. Nothing new was downloaded.'),
    other: none(r.other, "Export failed: the file couldn't be saved. Try again."),
    dfNull: !!r.dfNull && r.dfNull.res === false && r.dfNull.toast.includes(NA) && !r.dfNull.toast.includes("Couldn't save the file."),
    dfThrow: !!r.dfThrow && r.dfThrow.res === false && r.dfThrow.toast.includes("Couldn't save the file.") && !r.dfThrow.toast.includes(NA),
    lookup: !!r.lookup && r.lookup.f1 === false && r.lookup.afterNull === 'undefined' && r.lookup.f2 === false && r.lookup.afterThrow === 'undefined'
      && r.lookup.f3 === true && /^saferoutine-all-data-.*\.json$/.test(r.lookup.got || '') && r.lookup.kept && r.lookup.order.join() === 'save,ax:all',
    fromNull: !!r.fromNull && r.fromNull.res === true && r.fromNull.order.join() === 'save,ax:all',
    gate: !!r.gate && r.gate.res === true && r.gate.order.join() === 'save,ax:all' && r.gate.reads > 0,
  };
  const ok = Object.values(parts).every(Boolean);
  check(`${vn} E7 save step: in the claude.ai frame (live / PREVIEW_FALLBACK / window.claude there) with no downloads service -> "${NA}" before any read, no Blob link, no access-log line; expSave uses a Blob link only outside the frame; declined / rate_limited / other error -> own message, no access-log line; downloadFile: no service -> "${NA}", look-up throws -> "Couldn't save the file."; a failed look-up is not stored (not null) and is tried again; access-log line only after the save` + (r.online === false ? ' [the browser reports offline: the live-mode cases cannot run]' : ''), ok, { parts, r });
  return ok;
}

const MUTS = [
  ['M1 access log left out of the export list', '"notifications","vanstock","accesslog"];', '"notifications","vanstock"];', chkE1],
  ['M2 the owner check removed from exportCollect (the reading part)', 'if (!can.manage()) return {ok:false, refused:true, failed:[]};', '', chkE5],
  ['M3 the owner check removed from exportCard (the button)', 'if (!can.manage()) return null;', '', chkE5],
  ['M4 the "no Blob link in the claude.ai frame" guard removed from expSave', 'if (expInFrame()) return "unavailable";', '', chkE7],
  ['M5 the frame test misses PREVIEW_FALLBACK', 'mode==="live" || PREVIEW_FALLBACK || !!(window.claude && window.claude.use)', 'mode==="live" || !!(window.claude && window.claude.use)', chkE7],
  ['M5b the frame test misses "window.claude.use is there" (the db service failed)', 'mode==="live" || PREVIEW_FALLBACK || !!(window.claude && window.claude.use)', 'mode==="live" || PREVIEW_FALLBACK', chkE7],
  ['M6 a failed look-up is stored in downloadsApi', 'if (api && typeof api==="object"){ downloadsApi = api; return api; }', 'downloadsApi = api; if (api && typeof api==="object") return api;', chkE7],
  ['M7 the old "look up only while undefined" check', 'if (downloadsApi && typeof downloadsApi==="object") return downloadsApi;', 'if (downloadsApi!==undefined) return downloadsApi;', chkE7],
  ['M8 the "declined" branch removed', 'if (ok==="declined"){ toast("Export cancelled. Nothing was downloaded."); return false; }', '', chkE7],
  ['M9 the "rate_limited" branch removed', 'if (ok==="rate_limited"){ toast("A download is already waiting for your OK. Nothing new was downloaded.", "bad"); return false; }', '', chkE7],
  ['M10 the "unavailable" branch removed', 'if (ok==="unavailable"){ toast(EXP_NA, "bad"); return false; }', '', chkE7],
  ['M12 the early "no downloads service" stop (before reading) removed', 'if (expInFrame() && !(await getDownloadsApi())){ toast(EXP_NA, "bad"); return false; }', '', chkE7],
  ['M13 downloadFile: a look-up that throws no longer passes the error on', 'const api = await getDownloadsApi(true);', 'const api = await getDownloadsApi();', chkE7],
  ['M14 downloadFile: the "no service" message removed', 'if (!api){ toast("Downloads aren\'t available in this view.", "bad"); return false; }', '', chkE7],
  ['M11 the access-log line written before the save', 'const ok = await expSave(name, text);', 'axExport("all", r.n); const ok = await expSave(name, text);', chkE7],
];

(async () => {
  const b = await chromium.launch();
  for (const [vn, vp] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
    const { ctx, page: p, log } = await open(b, vp);
    await chkE1(p, vn);
    if (vn === 'desktop') { await chkE2(p, vn); await chkE3(p, vn); await chkE4(p, vn); await chkE5(p, vn); await chkE7(p, vn); }
    await chkE6(p, vn);
    // blocked CDN loads (fonts / scripts) are expected in this test setup (all outside requests are aborted)
    const errs = log.filter(l => !/export read failed|unavailable \(test\)|downloads service look-up failed|export save failed|Failed to load resource: net::ERR_FAILED/.test(l));
    check(`${vn} no page errors`, !errs.length, errs.slice(0, 5));
    await ctx.close();
  }
  console.log('==== mutations (each check below must FAIL)');
  for (const [name, from, to, fn] of MUTS) {
    if (!BASE.includes(from)) { check(`${name} (mutation text found in the built page)`, false, from.slice(0, 60)); continue; }
    const { ctx, page: p } = await open(b, { width: 1280, height: 800 }, BASE.replace(from, to));
    const n0 = results.length;
    const r = await fn(p, 'MUT');
    results.splice(n0);
    check(`${name}: the check failed as expected`, r === false);
    await ctx.close();
  }
  await b.close();
  const f = results.filter(r => !r.ok).length;
  console.log(`\nTOTAL ${results.length}, FAILED ${f}`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
