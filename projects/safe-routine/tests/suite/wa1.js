// wa1: Watermark + Access log (ROADMAP "Screenshots and confidentiality" -> "Decisions", owner Dec 2026).
// W1-W8: the watermark (name + local date as a CSS mask on <html>; #wm aria-hidden, no taps, above forms, below toasts; per role;
// person switch / date change; light + dark; print; a hard name; no sideways scroll). A1-A9: the access log (once per person per
// customer / job per day, technician only inside the visit window, project id, retry + offline queue, silent failures, the owner's
// Access log screen + CSV, ids only, Archive CSV export record, the one-time notice + Help line).
// M1-M6: mutation proofs — the built page is changed by string replacement and the matching check must FAIL.
// Phone (390x844) + desktop (1280x800).
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = fs.readFileSync(require('./paths').APP, 'utf8').replace('const WRITE_TIMEOUT = 20000;', 'const WRITE_TIMEOUT = 1500;');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 200) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 200); };
const closeAll = p => safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });

async function open(browser, vp, html) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 600, isMobile: vp.width < 600, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const log = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') log.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => log.push('pageerror: ' + e.message));
  page.on('dialog', d => d.accept().catch(() => {}));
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

// The watermark state now.
const wm = p => safe(p, () => {
  const w = document.getElementById('wm'), cs = getComputedStyle(w), v = getComputedStyle(document.documentElement).getPropertyValue('--wm').trim();
  return { shown: cs.display !== 'none', aria: w.getAttribute('aria-hidden'), pe: cs.pointerEvents, op: +cs.opacity, z: +cs.zIndex, bg: cs.backgroundColor,
    mask: cs.maskImage || cs.webkitMaskImage || '', v, empty: w.innerHTML === '' && w.textContent === '', attrs: [...w.attributes].map(a => a.name + '=' + a.value).join(' ') };
});
const ax = p => safe(p, async () => (await db.collection('accesslog').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));
const today = p => safe(p, () => dKey(new Date()));

// ---------------- checks that the mutation proofs run again ----------------
async function chkW1(p, vn) {
  await as(p, 'u_owner'); await safe(p, () => openJob('j2')); await W(p, 400);
  const w = await wm(p), d = await today(p);
  const name = await safe(p, () => me().name);
  const leak = await safe(p, ([enc]) => [...document.body.querySelectorAll('*')].some(e => [...e.attributes].some(a => /svg\+xml/.test(a.value) || a.value.includes(enc))), [encodeURIComponent(name)]);
  const ok = w.shown && w.aria === 'true' && w.pe === 'none' && w.op > 0 && w.op <= 0.1 && w.z > 120 && w.z < 200 && w.empty
    && w.v.includes(encodeURIComponent(name)) && w.v.includes(d) && !w.attrs.includes(name) && leak === false;
  check(`${vn} W1 #wm on the owner's job page: shown, aria-hidden, pointer-events none, faint (<=0.1), above forms (z>120) and below toasts (z<200); no text; --wm on <html> has the encoded name + today; the name / tile is in no attribute in <body>`, ok, { w: Object.assign({}, w, { v: w.v.slice(0, 60) }), d, leak });
  return ok;
}
async function chkW2(p, vn) {
  await as(p, 'u_owner'); await safe(p, () => openJob('j2')); await W(p, 400);
  const hits = await safe(p, () => ['#main .jhnav', '#main #headActions button', '#main [data-call]'].map(s => { const b = document.querySelector(s); if (!b) return s + ':missing';
    const r = b.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return b.contains(h) ? 'ok' : s + ':' + (h ? h.id || h.className : 'null'); }));
  let clicked = false;
  try { await p.click('#main #headActions button', { timeout: 3000 }); await W(p, 300); clicked = await safe(p, () => !!document.querySelector('#overlays .overlay form')); } catch (e) { clicked = 'err ' + String(e.message).slice(0, 80); }
  await closeAll(p);
  // Calendar drag (desktop: mouse drags at once): a job box is lifted and has a drop target under the pointer.
  let drag = 'skipped (phone)';
  if (vn === 'desktop') {
    await safe(p, () => go('calendar')); await W(p, 500);
    const box = await safe(p, () => { const e = [...document.querySelectorAll('#main .cev[data-drag]')].find(x => { const r = x.getBoundingClientRect(); return r.height > 12 && r.top > 80 && r.bottom < innerHeight - 40; });
      if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 6 }; });
    if (!box) drag = 'no draggable box';
    else {
      await p.mouse.move(box.x, box.y); await p.mouse.down(); for (let i = 1; i <= 6; i++) { await p.mouse.move(box.x, box.y + i * 8); await W(p, 30); }
      drag = await safe(p, () => !!(CAL_DRAG && CAL_DRAG.tgt && CAL_DRAG.tgt.col));
      await p.keyboard.press('Escape'); await p.mouse.up(); await W(p, 200); await closeAll(p);
    }
  }
  const ok = Array.isArray(hits) && hits.every(x => x === 'ok') && clicked === true && (drag === true || drag === 'skipped (phone)');
  check(`${vn} W2 elementFromPoint on Navigate / Edit / Call returns the button; a real click on Edit opens the form; calendar drag finds its drop target`, ok, { hits, clicked, drag });
  return ok;
}
async function chkA1(p, vn) {
  await as(p, 'u_owner');
  await safe(p, () => openCustomer('c1')); await W(p, 200);
  await safe(p, () => { for (let i = 0; i < 5; i++) render(); }); await W(p, 400);
  const d = await today(p), id = `ax_${d.replace(/-/g, '')}_u_owner_customer_c1`;
  const docs = (await ax(p)).filter(r => r.kind === 'customer' && r.customerId === 'c1' && r.byId === 'u_owner');
  const KEYS = 'at,byId,by,customerId,day,jobId,kind,n,projectId,role,teamId,v,view,what';
  const one = docs.length === 1 && docs[0].id === id && Object.keys(docs[0]).filter(k => k !== 'id').sort().join() === KEYS.split(',').sort().join()
    && Object.values(docs[0]).every(v => v === null || typeof v !== 'object') && docs[0].day === d && docs[0].view === 'full' && docs[0].role === 'owner' && docs[0].v === 1;
  // Next local day: a second line.
  await safe(p, () => { window.__realNow = Date.now; const n0 = Date.now(); Date.now = () => n0 + 86400000; render(); }); await W(p, 400);
  const d2 = await safe(p, () => dKey(new Date(Date.now())));
  await safe(p, () => { Date.now = window.__realNow; render(); }); await W(p, 200);
  const docs2 = (await ax(p)).filter(r => r.kind === 'customer' && r.customerId === 'c1' && r.byId === 'u_owner');
  const two = docs2.length === 2 && docs2.some(r => r.id === `ax_${d2.replace(/-/g, '')}_u_owner_customer_c1`);
  check(`${vn} A1 owner opens customer c1, 5 re-renders -> exactly one record (id ${id}, flat, ids only); next day -> a second record`, one && two, { n: docs.length, ids: docs2.map(r => r.id), keys: docs[0] && Object.keys(docs[0]).join() });
  return one && two;
}
async function chkA2(p, vn) {
  const t = await safe(p, () => {
    S.role = 'technician'; S.userId = 'u_tech1'; CUST_OPEN_C = null;
    const mine = S.jobs.filter(j => j.technicianId === 'u_tech1' && jobInScope(j));
    const inW = mine.find(j => custWindowOpen(j)), outW = mine.find(j => !custWindowOpen(j) && !isClosed(j)) || mine.find(j => !custWindowOpen(j));
    const lock = S.jobs.find(j => j.technicianId && j.technicianId !== 'u_tech1' && j.supervisorId !== 'u_tech1' && custWindowOpen(j));
    return { inW: inW && inW.id, outW: outW && outW.id, lock: lock && lock.id };
  });
  await as(p, 'u_tech1');
  const before = (await ax(p)).filter(r => r.byId === 'u_tech1' && r.kind === 'job').map(r => r.jobId);
  const shot = {};
  for (const k of ['inW', 'outW', 'lock']) { if (!t[k]) continue; await safe(p, id => openJob(id), t[k]); await W(p, 400); shot[k] = await safe(p, () => document.querySelector('#main').innerText.slice(0, 60).replace(/\s+/g, ' ')); }
  const docs = (await ax(p)).filter(r => r.byId === 'u_tech1' && r.kind === 'job' && !before.includes(r.jobId));
  const inRec = docs.find(r => r.jobId === t.inW);
  const ok = !!t.inW && !!t.outW && !!t.lock && !!inRec && inRec.view === 'window' && inRec.role === 'technician' && !docs.some(r => r.jobId === t.outW || r.jobId === t.lock)
    && /assigned to another technician/.test(shot.lock || '');
  // A G3 technician (example data: Sam Reyes; Alex Kim has no job inside the window): own job inside the window -> view "window".
  const g3 = await safe(p, () => { const keep = [S.userId, S.role]; let out = null;
    for (const u of activeUsers().filter(x => x.role === 'technician' && licOf(x) === 'G3')) { S.userId = u.id; S.role = u.role; CUST_OPEN_C = null;
      const j = S.jobs.find(x => x.technicianId === u.id && custWindowOpen(x) && jobInScope(x)); if (j) { out = { u: u.id, j: j.id }; break; } }
    S.userId = keep[0]; S.role = keep[1]; return out; });
  let g3r = null;
  if (g3) { await as(p, g3.u); await safe(p, id => openJob(id), g3.j); await W(p, 400); g3r = (await ax(p)).find(r => r.byId === g3.u && r.jobId === g3.j) || null; }
  const ok2 = !!g3 && !!g3r && g3r.view === 'window' && g3r.role === 'technician';
  check(`${vn} A2 technician: own job inside the window -> kind job, view window; outside the window -> nothing; lock card (another technician's job, in its window) -> nothing; G3 own job -> view window`, ok && ok2, { t, docs: docs.map(r => r.jobId + ':' + r.view), shot, g3, g3r: g3r && g3r.view });
  return ok && ok2;
}
async function chkA4(p, vn, ctx) {
  // (a) The first set() hangs (it still arrives); the retry reads first, finds it and does not write again.
  await as(p, 'u_super');
  await safe(p, () => { window.__sets = 0; window.__origDoc = db.doc.bind(db);
    db.doc = path => { const r = window.__origDoc(path); if (String(path).startsWith('accesslog/')) { const s0 = r.set.bind(r); r.set = d => { window.__sets++; if (window.__sets === 1) { s0(d); return new Promise(() => {}); } return s0(d); }; } return r; }; });
  await safe(p, () => openCustomer('c2')); await W(p, 2600); // WRITE_TIMEOUT 1500 in this test
  const q1 = await safe(p, () => axQ().map(e => e.id));
  await safe(p, () => axFlush(true)); await W(p, 400);
  const q2 = await safe(p, () => axQ().length), sets = await safe(p, () => window.__sets);
  await safe(p, () => { db.doc = window.__origDoc; });
  const docs = (await ax(p)).filter(r => r.byId === 'u_super' && r.customerId === 'c2' && r.kind === 'customer');
  const okA = Array.isArray(q1) && q1.length === 1 && q2 === 0 && sets === 1 && docs.length === 1;
  // (b) Offline: queued (ids only), sent once when the signal is back.
  await as(p, 'u_dispatch');
  await ctx.setOffline(true); await W(p, 200);
  await safe(p, () => { openCustomer('c3'); }); await W(p, 300);
  await safe(p, () => { const j = S.jobs.find(x => x.customerId === 'c3') || S.jobs[0]; openJob(j.id); }); await W(p, 400);
  const off = await safe(p, () => { const raw = localStorage.getItem('sr_accq') || ''; const bad = [];
    S.customers.forEach(c => [c.name, c.address, c.phone, c.email].filter(Boolean).forEach(v => { if (raw.includes(String(v))) bad.push(v); }));
    S.jobs.forEach(j => [j.residentName, j.residentPhone, j.siteAddress].filter(Boolean).forEach(v => { if (raw.includes(String(v))) bad.push(v); }));
    return { n: axQ().filter(e => e.rec.byId === 'u_dispatch').length, bad }; });
  const offDocs = (await ax(p)).filter(r => r.byId === 'u_dispatch').length;
  await ctx.setOffline(false); await W(p, 800);
  const after = (await ax(p)).filter(r => r.byId === 'u_dispatch'), qn = await safe(p, () => axQ().length);
  const okB = off.n === 2 && off.bad.length === 0 && offDocs === 0 && after.length === 2 && new Set(after.map(r => r.id)).size === 2 && qn === 0;
  check(`${vn} A4 retry: a hanging first write stays queued; the retry reads first and finds it -> one record, one set(); offline: 2 lines queued with no customer name / address / phone / resident data, back online -> sent once, queue empty`, okA && okB, { q1, q2, sets, docs: docs.length, off, offDocs, after: after.map(r => r.kind), qn });
  return okA && okB;
}
async function chkA6(p, vn) {
  await as(p, 'u_owner');
  const own = await safe(p, () => ({ last: navFor('owner').slice(-1)[0][0], side: [...document.querySelectorAll('#side .navlist button')].some(b => b.textContent.trim() === 'Access log') }));
  await safe(p, () => { downloadsApi = { save: async o => { window.__dl = o; } }; window.__dl = null; S.ui.axF = null; go('access'); }); await W(p, 500);
  const scr = await safe(p, async () => { const all = (await db.collection('accesslog').get()).docs.length;
    return { h1: document.querySelector('#main h1')?.textContent, rows: document.querySelectorAll('#main [data-axrow]').length, all, warn: !!document.querySelector('#main .callout.warn') }; });
  const filt = await safe(p, async () => { const s = document.querySelector('#axK'); s.value = 'customer'; s.dispatchEvent(new Event('change'));
    const want = (await db.collection('accesslog').get()).docs.filter(d => d.data().kind === 'customer').length; return { got: document.querySelectorAll('#main [data-axrow]').length, want }; });
  const filtC = await safe(p, async () => { const s = document.querySelector('#axC'); s.value = 'c1'; s.dispatchEvent(new Event('change'));
    const want = (await db.collection('accesslog').get()).docs.filter(d => d.data().kind === 'customer' && d.data().customerId === 'c1').length; return { got: document.querySelectorAll('#main [data-axrow]').length, want }; });
  await safe(p, () => document.querySelector('#csv').click()); await W(p, 500);
  const csv = await safe(p, async () => { const d = window.__dl; const ex = (await db.collection('accesslog').get()).docs.map(x => x.data()).filter(x => x.kind === 'export' && x.what === 'access');
    return { file: d && d.filename, lines: d ? d.data.split('\n').length : 0, ex: ex.map(x => x.n) }; });
  const okOwner = own.last === 'access' && own.side && scr.h1 === 'Access log' && scr.rows === scr.all && scr.rows > 0 && scr.warn && filt.got === filt.want && filtC.got === filtC.want && filtC.got >= 1
    && /access-log/.test(csv.file || '') && csv.lines === filtC.got + 1 && csv.ex.includes(filtC.got);
  // Everyone else: no menu item, go('access') falls back to Home, no list read of the access log.
  const others = {};
  for (const u of ['u_dispatch', 'u_tech1', 'u_acct', 'u_solo']) {
    await as(p, u);
    others[u] = await safe(p, async () => { let reads = 0; const oc = db.collection.bind(db); db.collection = n => { if (n === 'accesslog') reads++; return oc(n); };
      try { go('access'); await new Promise(r => setTimeout(r, 300)); const more = navFor(S.role).map(x => x[0]);
        return { menu: more.includes('access') || [...document.querySelectorAll('#side .navlist button, #tabbar button')].some(b => /Access log/.test(b.textContent)), h1: document.querySelector('#main h1')?.textContent || '', title: pageTitle(), reads };
      } finally { db.collection = oc; } });
  }
  // "Who opened this customer": owner only; opens the screen filtered to that customer.
  const who = {};
  for (const u of ['u_dispatch', 'u_super', 'u_owner']) { await as(p, u); await safe(p, () => openCustomer('c1')); await W(p, 200); who[u] = await safe(p, () => !!document.querySelector('#main #axWho')); }
  await safe(p, () => document.querySelector('#main #axWho').click()); await W(p, 500);
  who.after = await safe(p, () => ({ tab: S.view.tab, f: S.ui.axF.customer, sel: document.querySelector('#axC')?.value, rows: [...document.querySelectorAll('#main [data-axrow]')].length }));
  const okWho = who.u_owner === true && who.u_dispatch === false && who.u_super === false && who.after.tab === 'access' && who.after.f === 'c1' && who.after.sel === 'c1' && who.after.rows >= 1;
  const okOthers = okWho && Object.values(others).every(o => o.menu === false && o.h1 !== 'Access log' && o.title !== 'Access log' && o.reads === 0);
  check(`${vn} A6 owner: "Access log" last in the owner menu, all rows, kind + customer filters, CSV (header + rows) logged as an export with n; "Who opened this customer" (owner only) opens it filtered; dispatcher / technician / accountant / Solo: no menu item, go('access') falls back, zero access-log list reads`, okOwner && okOthers, { own, scr, filt, filtC, csv, others, who });
  return okOwner && okOthers;
}

const MUTS = [
  ['M1 remove pointer-events:none from #wm -> W2 fails', '#wm{position:fixed; inset:0; z-index:130; pointer-events:none;', '#wm{position:fixed; inset:0; z-index:130;', chkW2],
  ['M2 remove aria-hidden from #wm -> W1 fails', '<div id="wm" aria-hidden="true" data-off data-nobody></div>', '<div id="wm" data-off data-nobody></div>', chkW1],
  ['M3 record id without the day -> A1 fails', 'const id = once ? `ax_${axDay().replace(/-/g,"")}_${u.id}_', 'const id = once ? `ax_${u.id}_', chkA1],
  ['M4 job hook above the scope checks -> A2 fails', '  if (!j){ S.view.jobId = null; return renderDashboard(); }\n  if (isField() && j.technicianId!==S.userId', '  if (!j){ S.view.jobId = null; return renderDashboard(); }\n  axJob(j, custView(j));\n  if (isField() && j.technicianId!==S.userId', chkA2],
  ['M5 skip the read-first check -> A4 fails', '  const chk = await createCheck(path);\n  if (chk.state==="yes") return "ok";\n  if (chk.state!=="no") return "fail";\n  try{ await writeLimit(db.doc(path).set(rec));', '  try{ await writeLimit(db.doc(path).set(rec));', chkA4],
  ['M6 "Access log" in the dispatcher menu -> A6 fails', '["feedback","Feedback","message"]],\n    supervisor:', '["feedback","Feedback","message"],["access","Access log","eye"]],\n    supervisor:', chkA6],
];

(async () => {
  const b = await chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const { ctx, page: p, log } = await open(b, vp);
    await chkW1(p, vn);
    await chkW2(p, vn);
    // W3: per role.
    const roles = { owner: 'u_owner', dispatcher: 'u_dispatch', supervisor: 'u_super', accountant: 'u_acct', technician: 'u_tech1', G3: 'u_appr', solo: 'u_solo' };
    const w3 = {};
    for (const [rn, u] of Object.entries(roles)) {
      await as(p, u);
      const r = {};
      await safe(p, () => go('dashboard')); await W(p, 150); r.home = (await wm(p)).shown;
      await safe(p, () => go('settings')); await W(p, 150); r.settings = (await wm(p)).shown; // only the owner has Settings; others fall back to Home
      await safe(p, () => go('knowledge')); await W(p, 150); r.knowledge = (await wm(p)).shown;
      await safe(p, () => openPalette()); await W(p, 150); r.palette = (await wm(p)).shown; await closeAll(p);
      await safe(p, () => go('feedback')); await W(p, 250); await safe(p, () => document.querySelector('#main #add').click()); await W(p, 200); r.form = (await wm(p)).shown && await safe(p, () => !!document.querySelector('#overlays form')); await closeAll(p);
      if (u === 'u_owner') { await safe(p, () => go('settings')); await W(p, 250); await safe(p, () => openPalette()); await W(p, 150); r.settingsPalette = (await wm(p)).shown; await closeAll(p); }
      w3[rn] = r;
    }
    const w3ok = Object.entries(w3).every(([rn, r]) => rn === 'solo' ? Object.values(r).every(v => v === false)
      : r.home && r.knowledge === false && r.palette && r.form && (rn === 'owner' ? r.settings === false && r.settingsPalette === true : r.settings === true));
    check(`${vn} W3 per role: shown on data screens for owner / dispatcher / supervisor / accountant / technician / G3, off on Settings (owner) and Knowledge; the search box or a form on an off screen turns it on; Solo: never`, w3ok, w3);
    // W4: person switch + date change.
    await as(p, 'u_owner'); await safe(p, () => openJob('j2')); await W(p, 200);
    const a = (await wm(p)).v; await as(p, 'u_dispatch'); await safe(p, () => go('dashboard')); await W(p, 200); const bb = (await wm(p)).v;
    const nd = await safe(p, () => { window.__realNow = Date.now; const n0 = Date.now(); Date.now = () => n0 + 86400000; wmTick(); const v = getComputedStyle(document.documentElement).getPropertyValue('--wm'); const k = dKey(new Date(Date.now())); Date.now = window.__realNow; wmTick(); return { has: v.includes(k), k }; });
    const back = (await wm(p)).v.includes(await today(p));
    check(`${vn} W4 switching person changes the name (Dana Whitfield -> Marcus Ibe); a new day (mocked clock) changes the date, and back`,
      a.includes('Dana%20Whitfield') && !bb.includes('Dana%20Whitfield') && bb.includes('Marcus%20Ibe') && nd.has && back, { nd, back });
    // W5: light + dark: the mask colour is the text colour.
    const th = {};
    for (const t of ['light', 'dark']) {
      await safe(p, t => { lsSet('sr_display', t); applyTheme(); }, t); await W(p, 100);
      th[t] = await safe(p, () => ({ bg: getComputedStyle(document.getElementById('wm')).backgroundColor, text: getComputedStyle(document.body).color, op: +getComputedStyle(document.getElementById('wm')).opacity }));
    }
    await safe(p, () => { localStorage.removeItem('sr_display'); applyTheme(); });
    check(`${vn} W5 the watermark colour follows --text in light and dark (dark slightly fainter)`, th.light.bg === th.light.text && th.dark.bg === th.dark.text && th.light.bg !== th.dark.bg && th.dark.op < th.light.op, th);
    await p.screenshot({ path: require('./paths').OUT + `/${vn}-dispatch-home.png` });
    // W6: print.
    await as(p, 'u_owner'); await safe(p, () => openJob('j2')); await W(p, 200);
    await p.emulateMedia({ media: 'print' }); const pr = await wm(p); await p.emulateMedia({ media: 'screen' });
    check(`${vn} W6 print: the watermark is printed (shown, opacity about 0.12)`, pr.shown && Math.abs(pr.op - 0.12) < 0.001, { shown: pr.shown, op: pr.op });
    // W7: a hard name.
    const hard = `A"<>&')% B`;
    const w7 = await safe(p, hard => { const u = me(), old = u.name; u.name = hard; WM_KEY = null; renderWm();
      const v = getComputedStyle(document.documentElement).getPropertyValue('--wm').trim(), m = getComputedStyle(document.getElementById('wm'));
      const mm = /^url\("data:image\/svg\+xml,([^"]*)"\)$/.exec(v); let txt = null, perr = true;
      if (mm) { const doc = new DOMParser().parseFromString(decodeURIComponent(mm[1]), 'image/svg+xml'); perr = !!doc.querySelector('parsererror'); txt = doc.querySelector('text')?.textContent || null; }
      const r = { ok: !!mm, perr, txt, mask: (m.maskImage || m.webkitMaskImage || '').slice(0, 30) };
      u.name = old; WM_KEY = null; renderWm(); return r; }, hard);
    const d0 = await today(p);
    check(`${vn} W7 name A"<>&')% B -> a valid mask (SVG parses, text = the name + date), no page error`, w7.ok && !w7.perr && w7.txt === `${hard} · ${d0}` && /^url\(/.test(w7.mask) && !log.some(l => /pageerror/.test(l)), w7);
    // W8: no sideways scroll.
    const hs = await safe(p, () => document.documentElement.scrollWidth <= document.documentElement.clientWidth && document.body.scrollWidth <= document.documentElement.clientWidth);
    check(`${vn} W8 no horizontal scroll with the watermark (owner job page)`, hs === true, hs);

    // ---------------- Access log ----------------
    await chkA1(p, vn);
    await chkA2(p, vn);
    // A3: project job -> projectId (owner; and a technician inside the window when the example data has one).
    await as(p, 'u_owner');
    const pj = await safe(p, () => { const j = S.jobs.find(x => x.projectId && jobInScope(x)); return j && { id: j.id, pid: j.projectId }; });
    await safe(p, id => openJob(id), pj.id); await W(p, 400);
    const pjr = (await ax(p)).find(r => r.byId === 'u_owner' && r.jobId === pj.id);
    const tpj = await safe(p, () => { S.role = 'technician'; S.userId = 'u_tech1'; CUST_OPEN_C = null; const j = S.jobs.find(x => x.projectId && x.technicianId && custWindowOpen(x) && userById(x.technicianId)?.role === 'technician'); return j && { id: j.id, pid: j.projectId, t: j.technicianId }; });
    let tpr = null;
    if (tpj) { await as(p, tpj.t); await safe(p, id => openJob(id), tpj.id); await W(p, 400); tpr = (await ax(p)).find(r => r.byId === tpj.t && r.jobId === tpj.id) || 'none'; }
    check(`${vn} A3 project job -> projectId on the record (owner${tpj ? ' + technician inside the window' : ''})`, !!pjr && pjr.projectId === pj.pid && pjr.view === 'full' && (!tpj || (tpr && tpr.projectId === tpj.pid && tpr.view === 'window')), { pj, pjr: pjr && pjr.projectId, tpj, tpr: tpr && (tpr.projectId || tpr) });
    await chkA4(p, vn, ctx);
    // A5: failures are silent: no toast, LAST_WRITE and NET.bad unchanged; the line stays queued.
    await as(p, 'u_acct'); await W(p, 300);
    await safe(p, () => { window.__origDoc = db.doc.bind(db); db.doc = path => { const r = window.__origDoc(path); if (String(path).startsWith('accesslog/')) { r.get = async () => { const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; throw e; }; } return r; };
      window.__lw = JSON.stringify(LAST_WRITE); window.__nb = NET.bad; window.__t0 = [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent).join('|'); });
    const a5j = await safe(p, () => { const j = S.jobs.find(x => !isClosed(x) && jobInScope(x)) || S.jobs[0]; openJob(j.id); return j.id; }); await W(p, 600);
    const a5 = await safe(p, id => ({ lw: JSON.stringify(LAST_WRITE) === window.__lw, nb: NET.bad === window.__nb, toasts: [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent).filter(t => !window.__t0.includes(t)), chip: !!document.querySelector('#netChip'), q: axQ().filter(e => e.rec.jobId === id).length }), a5j);
    await safe(p, () => { db.doc = window.__origDoc; axFlush(true); }); await W(p, 400);
    const a5q = await safe(p, () => axQ().length);
    check(`${vn} A5 a refused access-log write: no toast, LAST_WRITE and NET.bad unchanged, no network chip; the line stays queued (sent later)`, a5.lw && a5.nb && a5.toasts.length === 0 && !a5.chip && a5.q === 1 && a5q === 0, { a5, a5q });
    await chkA6(p, vn);
    // A7: ids only.
    const a7 = await safe(p, async () => { const recs = (await db.collection('accesslog').get()).docs.map(d => d.data()); const bad = new Set();
      S.customers.forEach(c => [c.name, c.address, c.phone, c.email].filter(Boolean).forEach(v => bad.add(String(v))));
      S.jobs.forEach(j => [j.residentName, j.residentPhone, j.siteAddress, j.unitLabel].filter(Boolean).forEach(v => bad.add(String(v))));
      const hit = []; recs.forEach(r => Object.values(r).forEach(v => { if (typeof v === 'string' && bad.has(v)) hit.push(v); }));
      return { n: recs.length, hit }; });
    check(`${vn} A7 no access-log value equals a customer name / address / phone / email or a resident name / phone / site address / unit`, a7.n > 0 && a7.hit.length === 0, a7);
    // A8: Archive CSV -> one export record with n.
    await as(p, 'u_owner');
    await safe(p, () => { downloadsApi = { save: async o => { window.__dl = o; } }; go('archive'); }); await W(p, 300);
    const a8b = (await ax(p)).filter(r => r.kind === 'export' && r.what === 'archive').length;
    const cnt = await safe(p, () => parseInt(document.querySelector('#main #cnt').textContent, 10));
    await safe(p, () => document.querySelector('#main #csv').click()); await W(p, 500);
    const a8 = (await ax(p)).filter(r => r.kind === 'export' && r.what === 'archive');
    check(`${vn} A8 Archive CSV -> exactly one new export record (what archive, n = ${cnt} rows, owner)`, a8.length === a8b + 1 && a8.some(r => r.n === cnt && r.byId === 'u_owner' && r.customerId === null && r.jobId === null), { a8b, n: a8.map(r => r.n), cnt });
    await p.screenshot({ path: require('./paths').OUT + `/${vn}-access-screen.png` });
    const errs = log.filter(l => /pageerror/.test(l));
    check(`${vn} Z1 no page errors`, errs.length === 0, errs.slice(0, 5));
    await ctx.close();
    // A9: the one-time notice (fresh device).
    {
      const { ctx: c2, page: q, log: log2 } = await open(b, vp);
      const NOTE = 'Opening customer details is recorded (who and when).';
      const first = await safe(q, NOTE => ({ u: S.userId, role: S.role, shown: [...document.querySelectorAll('#toasts .toast')].some(t => t.textContent.includes(NOTE)) }), NOTE);
      await safe(q, NOTE => { window.__axN = 0; new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.textContent && n.textContent.includes(NOTE)) window.__axN++; }))).observe(document.getElementById('toasts'), { childList: true }); }, NOTE);
      const seq = [];
      const other = first.u === 'u_tech1' ? 'u_appr' : 'u_tech1';
      for (const u of [other, first.u, other, 'u_solo', 'u_dispatch']) { await as(q, u); await W(q, 150); seq.push(u + ':' + await safe(q, () => window.__axN)); }
      await q.reload({ waitUntil: 'load' }); await W(q, 1500);
      await safe(q, NOTE => { window.__axN = 0; new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.textContent && n.textContent.includes(NOTE)) window.__axN++; }))).observe(document.getElementById('toasts'), { childList: true }); }, NOTE);
      const afterReload = await safe(q, NOTE => [...document.querySelectorAll('#toasts .toast')].some(t => t.textContent.includes(NOTE)), NOTE);
      for (const u of [other, 'u_dispatch']) { await as(q, u); await W(q, 150); }
      const n2 = await safe(q, () => window.__axN);
      await as(q, 'u_tech1'); await safe(q, () => go('knowledge')); await W(q, 150);
      const help = await safe(q, () => document.querySelector('#main [data-axhelp]')?.textContent || '');
      await as(q, 'u_solo'); await safe(q, () => go('knowledge')); await W(q, 150);
      const helpSolo = await safe(q, () => !!document.querySelector('#main [data-axhelp]'));
      const ok = first.shown && first.role !== 'solo' && seq.join() === `${other}:1,${first.u}:1,${other}:1,u_solo:1,u_dispatch:2` && !afterReload && n2 === 0 && help.includes(NOTE) && !helpSolo;
      check(`${vn} A9 one-time notice: once per person (first person on load, then each new person; not Solo; not again after switching back or reload); Help line on Knowledge (not for Solo)`, ok, { first, seq, afterReload, n2, help, helpSolo, errs: log2.filter(l => /pageerror/.test(l)) });
      await c2.close();
    }
  }
  // ---------------- Mutation proofs (desktop): each check must FAIL on the changed page ----------------
  console.log('==== mutations (each check below must FAIL)');
  for (const [name, from, to, fn] of MUTS) {
    if (!BASE.includes(from)) { check(`${name} (mutation text found in the built page)`, false, from.slice(0, 60)); continue; }
    const { ctx, page: p } = await open(b, { width: 1280, height: 800 }, BASE.replace(from, to));
    const n0 = results.length;
    const r = await fn(p, 'MUT', ctx);
    results.splice(n0); // the inner check's PASS / FAIL line above is the mutated run, not a result of this suite
    check(`${name}: the check failed as expected`, r === false);
    await ctx.close();
  }
  await b.close();
  const f = results.filter(r => !r.ok).length;
  console.log(`\nTOTAL ${results.length}, FAILED ${f}`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
