// wa1: Watermark + Access log (ROADMAP "Screenshots and confidentiality" -> "Decisions", owner Dec 2026).
// W1-W8: the watermark (name + local date as a CSS mask on <html>; #wm aria-hidden, no taps, above forms, below toasts; per role;
// person switch / date change; light + dark; print; a hard name; no sideways scroll). A1-A9: the access log (once per person per
// customer / job per day, technician only inside the visit window, project id, retry + offline queue, silent failures, the owner's
// Access log screen + CSV, ids only, Archive CSV export record, the one-time notice + Help line).
// Review round (wa fix): W9 a 40-character name fits the tile; A10 a refused line never blocks the others, dropped after 5 refusals
// with a "dropped" record (no loops); A11 storage that refuses writes loses nothing; A12 the notice (info, 9 s, close button, keeps
// error toasts); A13 the menu clears the customer filter; A14 the 1000-line hint; A15 Expenses CSV logged; A16 live boot drops
// preview queue lines.
// A17 a downloadFile with no promise throws nothing (CI r39e).
// Round 2: A12 notice kept its full time (trimming, focus, form open); A18 one counted refusal per 30 s; A19 no-code
// failures never block or get dropped; A20 every id carries the writer id.
// Round 3: A18 new line sent at once; A19 'net' stop + move-to-end; A21 no-code refusals spaced/counted/dropped; A22 queue
// full -> first-made line dropped with a record; A23 storage-event merge; A24 live->preview fall-back; A25 Undo toast kept.
// Round 4: A20 export ids end in 8 a-z0-9; A22 clock back + drop-record cap; A23 no save when nothing new; A25 Undo + 3 errors;
// A26 auth / HTTP 503 never dropped; A27 next-try clamp; A24 as a function; A28 seed throws -> access log still starts.
// Round 5: A10 a refused "dropped" record is never dropped; A26 split (each temporary pattern alone); A29 unrelated numbers /
// plain "unavailable" / code "unknown" are dropped after 5; A30 "dropped" records never dropped (any kind, 30 s spacing);
// A31 the cap never takes the line being sent; A32 live merge skips preview lines.
// Round 6: A26 + common real temporary texts and code "unknown" with "HTTP 503"; A29 + exit code 500 / zip code 512; A33 the 50
// cap counts lost "dropped" records (lostNotes, lowered on acceptance) + the owner warning; A34 code "unknown" offline -> never counted.
// Round 7: A33 lostNotes = this many MORE (rows add up), warning for everyone with the cause named; A35 two tabs (two pages).
// Round 8: A33 the warning once per PERSON per page load, Solo gets the details; A36 two-tab race (a late storage event never
// loses a line); A37 a tab keeps its own lines the other tab never saw + the other tab's "tried" mark and lostNotes are
// copied; A38 the "tried" mark is stored before the send answers.
// Round 9: removals between tabs only through the gone list "sr_accq_gone" (no guessing from old value vs new value): A39 three
// tabs, A40 two tabs + reload (the reviewer's race3.js) never lose a line; A41 a line sent by one tab leaves the other tab (also
// when the merge gave identical text, no queue event) and tabs merge the gone list (a tab that boots later drops both
// tabs' sent lines); A38 + the "tried" mark is stored only when it is new (review C3).
// M1-M60: mutation proofs — the built page is changed by string replacement (one or more [from, to] pairs) and the matching
// check must FAIL. M49 and M50 (round-8 AX_SEEN code) are retired: that code is gone; M55-M57 put the old guessing back.
// Phone (390x844) + desktop (1280x800).
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = fs.readFileSync(require('./paths').APP, 'utf8').replace('const WRITE_TIMEOUT = 20000;', 'const WRITE_TIMEOUT = 1500;');
const W = (p, ms) => p.waitForTimeout(ms);
let CUR_HTML = null;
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
  // The tile (svg+xml), the encoded name, or the watermark text itself (name · date, plain) is in no attribute in <body>, and the
  // plain watermark text is not in the body text. (The plain name alone is shown on purpose, e.g. the sidebar / an avatar title.)
  const leak = await safe(p, ([enc, plain]) => [...document.body.querySelectorAll('*')].some(e => [...e.attributes].some(a => /svg\+xml/.test(a.value) || a.value.includes(enc) || a.value.includes(plain)))
    || document.body.textContent.includes(plain), [encodeURIComponent(name), name + ' · ' + d]);
  const nameAttrs = await safe(p, nm => [...document.body.querySelectorAll('*')].filter(e => [...e.attributes].some(a => a.value.includes(nm))).map(e => e.tagName + '.' + (e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className)).slice(0, 6), name);
  const ok = w.shown && w.aria === 'true' && w.pe === 'none' && w.op > 0 && w.op <= 0.1 && w.z > 120 && w.z < 200 && w.empty
    && w.v.includes(encodeURIComponent(name)) && w.v.includes(d) && !w.attrs.includes(name) && leak === false;
  if (vn !== 'MUT') console.log(`  (info) ${vn} W1 elements with the plain name in an attribute (not the watermark): ${JSON.stringify(nameAttrs)}`);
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
  // The other lock card: "This job is outside your teams" (an office person with team scope, a job of another team).
  const ts = await safe(p, () => { const keep = [S.userId, S.role]; let out = null;
    for (const u of activeUsers().filter(x => ['dispatcher', 'supervisor'].includes(x.role))) { S.userId = u.id; S.role = u.role;
      const j = S.jobs.find(x => !jobInScope(x) && (!isField() || x.technicianId === u.id || supOnJob(x))); if (j) { out = { u: u.id, j: j.id }; break; } }
    S.userId = keep[0]; S.role = keep[1]; return out; });
  let tsr = null;
  if (ts) { await as(p, ts.u); await safe(p, id => openJob(id), ts.j); await W(p, 400);
    tsr = { card: await safe(p, () => /outside your teams/.test(document.querySelector('#main').innerText)), recs: (await ax(p)).filter(r => r.byId === ts.u && r.jobId === ts.j).length }; }
  const ok3 = !!ts && !!tsr && tsr.card === true && tsr.recs === 0;
  check(`${vn} A2 technician: own job inside the window -> kind job, view window; outside the window -> nothing; lock card (another technician's job, in its window) -> nothing; G3 own job -> view window; "outside your teams" lock card -> nothing`, ok && ok2 && ok3, { t, docs: docs.map(r => r.jobId + ':' + r.view), shot, g3, g3r: g3r && g3r.view, ts, tsr });
  return ok && ok2 && ok3;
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

// Waits until no flush is running, then runs one flush pass (force) and waits for it.
const flush = (p, n) => safe(p, async n => { for (let i = 0; i < (n || 1); i++) { while (AX_RUN) await new Promise(r => setTimeout(r, 30)); await axFlush(true); } }, n || 1);
// The same, but each pass as if 30 s had passed since the last refusal (the next-try time of every line is cleared first).
const flushLate = (p, n) => safe(p, async n => { for (let i = 0; i < (n || 1); i++) { while (AX_RUN) await new Promise(r => setTimeout(r, 30)); axQ().forEach(e => { e.nt = 0; }); await axFlush(true); } }, n || 1);
// Empties the queue in memory (and its stored copy): a check starts from a known queue.
const clearQ = p => safe(p, async () => { while (AX_RUN) await new Promise(r => setTimeout(r, 30)); axQ().forEach(e => AX_GONE.add(e.id)); axQ().splice(0); axQSave(); AX_LOST = {}; axLostSave(); });
// db.doc stub: get() of these access-log ids is refused for good (permission-denied); everything else is normal.
const refuse = (p, test) => safe(p, src => { window.__origDoc = window.__origDoc || db.doc.bind(db); const t = new Function('id', 'return ' + src);
  db.doc = path => { const r = window.__origDoc(path); const m = /^accesslog\/(.+)$/.exec(String(path)); if (m && t(m[1])) { r.get = async () => { const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; throw e; }; } return r; }; }, test);
const unrefuse = p => safe(p, () => { if (window.__origDoc) db.doc = window.__origDoc; window.__origDoc = null; });
// A10 (review W2 + owner decision): a refused line never blocks the lines behind it; after 5 refusals it is dropped and a
// "dropped" record (ids only) is written; a refused "dropped" record is never dropped (owner, round 5): not counted, no further
// record, sent once the server accepts it; time-outs never count.
async function chkA10(p, vn) {
  await as(p, 'u_owner'); await clearQ(p);
  const day = (await today(p)).replace(/-/g, ''), idOf = j => `ax_${day}_u_owner_job_${j}`;
  // Jobs the owner has not opened yet today on this page (fresh ids; the example data has only 4 customers).
  const cs = await safe(p, day => S.jobs.filter(j => jobInScope(j)).map(j => j.id).filter(id => !AX_DONE.has(`ax_${day}_u_owner_job_${id}`)).slice(0, 4), day);
  const openHeld = async ids => { await safe(p, () => { AX_RUN = true; }); for (const id of ids) { await safe(p, id => openJob(id), id); await W(p, 150); } await safe(p, () => { AX_RUN = false; }); };
  const bad = idOf(cs[0]);
  await refuse(p, `id === ${JSON.stringify(bad)}`);
  // Three lines queued while no flush runs: the refused one first, then two good ones.
  await openHeld(cs.slice(0, 3));
  const q0 = await safe(p, () => axQ().map(e => e.id));
  await flushLate(p, 1);
  const pass1 = await safe(p, async ([bad, ids]) => { const on = (await db.collection('accesslog').get()).docs.map(d => d.id); const e = axQ().find(x => x.id === bad);
    return { sent: ids.filter(id => on.includes(id)), badT: e ? e.t : null, inQ: axQ().map(x => x.id) }; }, [bad, cs.slice(1, 3).map(idOf)]);
  const okPass = cs.length === 4 && q0.length === 3 && q0[0] === bad && pass1.sent.length === 2 && pass1.badT === 1;
  await flushLate(p, 3);
  const t4 = await safe(p, bad => (axQ().find(x => x.id === bad) || {}).t, bad);
  await flushLate(p, 1);
  const dropId = 'ax_drop_u_owner_' + bad.slice(3);
  const after5 = await safe(p, async ([bad, dropId]) => { const d = (await db.collection('accesslog').get()).docs.find(x => x.id === dropId);
    return { inQ: axQ().some(x => x.id === bad), onServer: (await db.collection('accesslog').get()).docs.some(x => x.id === bad), rec: d ? d.data() : null }; }, [bad, dropId]);
  const r = after5.rec;
  const okDrop = t4 === 4 && !after5.inQ && !after5.onServer && !!r && r.kind === 'dropped' && r.lineId === bad && r.what === 'job' && r.byId === 'u_owner' && typeof r.lineAt === 'string' && r.lineDay === (await today(p))
    && r.customerId === null && r.jobId === null && r.teamId === null && r.by === null && Object.values(r).every(v => v === null || typeof v !== 'object');
  // A refused "dropped" record (owner, round 5): never counted or dropped, no further record; sent once the server accepts it.
  const bad2 = idOf(cs[3]), drop2 = 'ax_drop_u_owner_' + bad2.slice(3);
  await refuse(p, `id === ${JSON.stringify(bad2)} || id.startsWith('ax_drop_')`);
  await openHeld([cs[3]]);
  await flushLate(p, 12);
  const loop = await safe(p, async ([bad2, drop2]) => { const on = (await db.collection('accesslog').get()).docs.map(d => d.id);
    return { q: axQ().map(x => x.id).filter(id => id === bad2 || id.startsWith('ax_drop_')), t: (axQ().find(x => x.id === drop2) || {}).t || 0, on: on.filter(id => id === bad2 || id === drop2 || (id.startsWith('ax_drop_') && id.slice(8).includes('drop_'))) }; }, [bad2, drop2]);
  await unrefuse(p); await flushLate(p, 1);
  const sent2 = await safe(p, async drop2 => ({ on: (await db.collection('accesslog').get()).docs.some(x => x.id === drop2), inQ: axQ().some(x => x.id.startsWith('ax_drop_')) }), drop2);
  const okLoop = loop.q.length === 1 && loop.q[0] === drop2 && loop.t === 0 && loop.on.length === 0 && sent2.on === true && sent2.inQ === false;
  const ok = okPass && okDrop && okLoop;
  check(`${vn} A10 a refused line never blocks the others (same pass: the 2 good lines behind it are sent, it has 1 try); after 5 refusals it is dropped and a "dropped" record (ids only: lineId, kind, byId, day, time) is written; a refused "dropped" record is never dropped (12 tries: still queued, not counted, no further record) and is sent once the server accepts it`, ok, { q0, pass1, t4, after5, loop, sent2 });
  return ok;
}
// A11 (review W3): localStorage refuses every write: lines are still kept (in memory) and sent; offline lines wait in memory; the
// one-time notice is shown once, not on every render.
async function chkA11(p, vn, ctx) {
  await as(p, 'u_super'); await safe(p, async () => { while (AX_RUN) await new Promise(r => setTimeout(r, 30)); });
  const c = await safe(p, () => { const day = dKey(new Date()).replace(/-/g, ''); const x = S.customers.find(c => !AX_DONE.has(`ax_${day}_u_super_customer_${c.id}`)); return x && x.id; });
  await safe(p, () => { window.__setItem = Storage.prototype.setItem; Storage.prototype.setItem = function (k) { if (/^sr_acc|^sr_axnote/.test(k)) throw new DOMException('quota', 'QuotaExceededError'); return window.__setItem.apply(this, arguments); }; });
  await safe(p, id => openCustomer(id), c); await W(p, 600);
  const sent = (await ax(p)).filter(r => r.byId === 'u_super' && r.customerId === c && r.kind === 'customer').length;
  // Offline: a job line waits in memory (the stored queue cannot hold it), sent when back online.
  await ctx.setOffline(true); await W(p, 150);
  const j = await safe(p, () => { const day = dKey(new Date()).replace(/-/g, ''); const x = S.jobs.find(j => jobInScope(j) && !AX_DONE.has(`ax_${day}_u_super_job_${j.id}`)); openJob(x.id); return x.id; }); await W(p, 400);
  const offQ = await safe(p, id => ({ mem: axQ().filter(e => e.rec.jobId === id).length, stored: (localStorage.getItem('sr_accq') || '').includes(id) }), j);
  await ctx.setOffline(false); await W(p, 900);
  const late = (await ax(p)).filter(r => r.byId === 'u_super' && r.jobId === j).length;
  // The notice when storage fails: a person who has not seen it yet -> shown once, not again on 5 re-renders.
  await safe(p, () => { localStorage.removeItem('sr_axnote_' + mode + '_u_acct'); AX_NOTED.delete('sr_axnote_' + mode + '_u_acct'); window.__axN2 = 0;
    window.__mo2 = new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.textContent && n.textContent.includes(AX_NOTE)) window.__axN2++; })));
    window.__mo2.observe(document.getElementById('toasts'), { childList: true }); });
  await as(p, 'u_acct'); await W(p, 150);
  await safe(p, () => { for (let i = 0; i < 5; i++) render(); }); await W(p, 300);
  const notes = await safe(p, () => { window.__mo2.disconnect(); return window.__axN2; });
  await safe(p, () => { Storage.prototype.setItem = window.__setItem; });
  const ok = !!c && sent === 1 && offQ.mem === 1 && offQ.stored === false && late === 1 && notes === 1;
  check(`${vn} A11 storage refuses writes: the customer line is still sent once; an offline job line waits in memory (not stored) and is sent when back online; the one-time notice shows once, not on every render`, ok, { c, sent, offQ, late, notes });
  return ok;
}
// A12 (owner decision): the one-time notice is an information notice (info icon, not the check icon) with a close button
// (aria-label, >= 40 px), shown for its full 9 s; it never removes error toasts, and later toasts never remove it.
// The add time is taken in the page (MutationObserver), so the 7 s / 10 s checks have room on a slow runner.
const noteAge = p => safe(p, () => { const n = [...document.querySelectorAll('#toasts .toast')].find(t => t.textContent.includes(AX_NOTE)); return { shown: !!n, age: window.__noteAt ? performance.now() - window.__noteAt : null }; });
async function chkA12(p, vn) {
  await as(p, 'u_owner'); await p.mouse.move(0, 0); // the pointer never rests where the close button appears (it would pause the timer)
  await safe(p, () => { document.querySelectorAll('#toasts .toast').forEach(t => t.remove()); window.__noteAt = 0;
    if (window.__noteMo) window.__noteMo.disconnect();
    window.__noteMo = new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.textContent && n.textContent.includes(AX_NOTE)) window.__noteAt = performance.now(); })));
    window.__noteMo.observe(document.getElementById('toasts'), { childList: true });
    toast('First error (test)', 'bad'); toast('Second error (test)', 'bad'); ACTION_START = TOAST_N; /* a new action started: a success would clear them */
    localStorage.removeItem('sr_axnote_' + mode + '_u_tech1'); AX_NOTED.delete('sr_axnote_' + mode + '_u_tech1'); });
  await as(p, 'u_tech1'); await W(p, 200);
  const st = await safe(p, () => { const all = [...document.querySelectorAll('#toasts .toast')]; const n = all.find(t => t.textContent.includes(AX_NOTE));
    const b = n && n.querySelector('button.toastx'), r = b && b.getBoundingClientRect();
    return { errs: all.filter(t => t.classList.contains('bad')).map(t => t.textContent), info: !!n && n.classList.contains('info'), check: !!n && n.querySelector('svg').outerHTML === el(icon('check', 'sm')).outerHTML, infoIcon: !!n && n.querySelector('svg').outerHTML === el(icon('info', 'sm')).outerHTML,
      btn: !!b, label: b ? b.getAttribute('aria-label') : null, tap: r ? [Math.round(r.width), Math.round(r.height)] : null, live: document.getElementById('toasts').getAttribute('aria-live') }; });
  // Later toasts while it shows: 3 quick success toasts and one more error; the notice stays, the errors stay.
  await W(p, 1000);
  await safe(p, () => { toast('Saved (test 1).'); toast('Saved (test 2).'); toast('Saved (test 3).'); toastAction('Moved (test).', 'Undo', async () => {}); toast('Third error (test)', 'bad'); });
  await W(p, 200);
  const trim = await safe(p, () => { const all = [...document.querySelectorAll('#toasts .toast')]; return { note: all.some(t => t.textContent.includes(AX_NOTE)), third: all.some(t => t.textContent.includes('Third error (test)')), n: all.length }; });
  // Full time: still there at about 7 s after it was added, gone by about 10 s.
  let a7 = await noteAge(p); while (a7.shown && a7.age !== null && a7.age < 7000) { await W(p, 250); a7 = await noteAge(p); }
  let a10 = await noteAge(p); while (a10.shown && a10.age !== null && a10.age < 10000) { await W(p, 250); a10 = await noteAge(p); }
  await safe(p, () => window.__noteMo.disconnect());
  // The close button closes it sooner, and gives the focus back to where it was; its timer waits while it has the focus.
  await safe(p, () => { document.querySelectorAll('#toasts .toast').forEach(t => t.remove()); go('dashboard'); }); await W(p, 400);
  const fb = await safe(p, () => {
    const back = [...document.querySelectorAll('#main button')].find(b => b.offsetParent); back.setAttribute('data-wafocus', '1'); back.focus(); toast(AX_NOTE, 'info', 1200);
    document.querySelector('#toasts .toast.info button.toastx').focus(); return !!back; });
  await W(p, 2000);
  const held = await safe(p, () => !!document.querySelector('#toasts .toast.info'));
  await p.keyboard.press('Enter'); await W(p, 150);
  const fc = await safe(p, () => ({ gone: !document.querySelector('#toasts .toast.info'), focus: document.activeElement && document.activeElement.getAttribute('data-wafocus') === '1' }));
  await safe(p, () => { const b = document.querySelector('[data-wafocus]'); if (b) b.removeAttribute('data-wafocus'); toast(AX_NOTE, 'info', 9000); }); await W(p, 100);
  let closed = null;
  try { await p.click('#toasts .toast.info button.toastx', { timeout: 2000 }); await W(p, 150); closed = await safe(p, () => !document.querySelector('#toasts .toast.info')); } catch (e) { closed = 'err ' + String(e.message).slice(0, 60); }
  // A form open (phone: only the newest toast shows): an error after the notice does not hide the notice.
  await safe(p, () => { document.querySelectorAll('#toasts .toast').forEach(t => t.remove()); go('feedback'); });
  await W(p, 250); await safe(p, () => document.querySelector('#main #add').click()); await W(p, 250);
  const form = await safe(p, () => { toast(AX_NOTE, 'info', 9000); toast('An error (test)', 'bad');
    const vis = x => !!x && getComputedStyle(x).display !== 'none' && x.getBoundingClientRect().height > 0;
    return { open: !!document.querySelector('#overlays form'), note: vis(document.querySelector('#toasts .toast.info')), err: vis(document.querySelector('#toasts .toast.bad')) }; });
  await closeAll(p); await safe(p, () => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
  const ok = st.errs.length === 2 && st.info && !st.check && st.infoIcon && st.btn && !!st.label && /close/i.test(st.label) && st.live === 'polite' && st.tap && st.tap[0] >= 40 && st.tap[1] >= 40
    && trim.note === true && trim.third === true && trim.n <= 3 && a7.shown === true && a7.age >= 7000 && a10.shown === false && a10.age !== null && a10.age <= 10500
    && fb === true && held === true && fc.gone && fc.focus && closed === true && form.open && form.note && form.err;
  check(`${vn} A12 one-time notice: information toast (info icon, no check icon), close button with aria-label (>= 40 px), in the aria-live area; 2 error toasts showing are NOT removed; 3 success toasts + an Undo toast + a new error later do not remove it (the new error shows too, 3 toasts at most); still shown at 7 s, gone by 10 s; its timer waits while the close button has the focus; Enter closes it and the focus goes back; a click closes it; with a form open both the notice and an error show`, ok, { st, trim, a7, a10, held, fc, closed, form });
  return ok;
}
// W9 (review S5): a 40-character name + date fits the 320x200 tile: the tile's SVG is drawn in the page and the corners of the
// text box (turned -30°) are measured against the tile (same fonts as the page, whatever this machine has).
async function chkW9(p, vn) {
  await as(p, 'u_owner');
  const r = await safe(p, () => {
    const names = ['Maximilian Alexander Wolfeschlegelsteiner'.slice(0, 40), 'W'.repeat(40), 'Ann Lee'];
    const u = me(), old = u.name, out = [];
    const fits = svgSrc => { const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden'; host.innerHTML = svgSrc; document.body.appendChild(host);
      const t = host.querySelector('text'), b = t.getBBox(), a = -30 * Math.PI / 180, cx = 160, cy = 100;
      const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
      host.remove(); const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
      return { w: Math.round(b.width), minX: Math.round(Math.min(...xs)), maxX: Math.round(Math.max(...xs)), minY: Math.round(Math.min(...ys)), maxY: Math.round(Math.max(...ys)), ok: Math.min(...xs) >= 0 && Math.max(...xs) <= 320 && Math.min(...ys) >= 0 && Math.max(...ys) <= 200 }; };
    for (const n of names) {
      u.name = n; WM_KEY = null; renderWm();
      const v = getComputedStyle(document.documentElement).getPropertyValue('--wm').trim(), mm = /^url\("data:image\/svg\+xml,([^"]*)"\)$/.exec(v);
      const src = mm ? decodeURIComponent(mm[1]) : '';
      out.push({ len: Array.from(n).length, size: (/font-size='([\d.]+)'/.exec(src) || [])[1], fit: fits(src) });
    }
    u.name = old; WM_KEY = null; renderWm(); return out; });
  const ok = Array.isArray(r) && r.every(x => x.fit.ok) && r[2].size === '14' && +r[0].size >= 9 && +r[1].size >= 9;
  check(`${vn} W9 a 40-character name + date fits inside the 320x200 tile (text box corners measured after the -30° turn); a short name keeps 14 px`, ok, r);
  return ok;
}
// A17 (CI r39e): a downloadFile that gives back no promise (a test stub) -> the Archive / Audit / Expenses CSV buttons throw no
// page error and log no export (nothing confirmed the download).
async function chkA17(p, vn) {
  const errs = []; const on = e => errs.push(String(e.message).slice(0, 120)); p.on('pageerror', on);
  const x0 = (await ax(p)).filter(r => r.kind === 'export').length;
  for (const [u, tab] of [['u_owner', 'archive'], ['u_owner', 'audit'], ['u_acct', 'expenses']]) { await as(p, u); await safe(p, t => { window.__d0 = downloadFile; downloadFile = () => undefined; go(t); }, tab); await W(p, 250);
    await safe(p, () => document.querySelector('#main #csv').click()); await W(p, 300); await safe(p, () => { downloadFile = window.__d0; }); }
  p.off('pageerror', on);
  const x = (await ax(p)).filter(r => r.kind === 'export').length - x0;
  const ok = errs.length === 0 && x === 0;
  check(`${vn} A17 Archive / Audit / Expenses CSV with a downloadFile that returns no promise: no page error, no export logged`, ok, { errs, x });
  return ok;
}
// A18 (round 2, finding 1): forced passes (a new event every second) count at most one refusal per line per 30 s.
async function chkA18(p, vn) {
  await as(p, 'u_super'); await clearQ(p);
  const day = (await today(p)).replace(/-/g, '');
  const js = await safe(p, day => S.jobs.filter(j => jobInScope(j)).map(j => j.id).filter(id => !AX_DONE.has(`ax_${day}_u_super_job_${id}`)).slice(0, 2), day);
  const bad = `ax_${day}_u_super_job_${js[0]}`, good = `ax_${day}_u_super_job_${js[1]}`;
  await refuse(p, `id === ${JSON.stringify(bad)}`);
  await safe(p, id => openJob(id), js[0]); await W(p, 400);
  await flush(p, 4); // 4 more forced passes at once (new events)
  const t1 = await safe(p, bad => (axQ().find(x => x.id === bad) || {}).t, bad);
  // A new line while the refused one waits: sent at once (its own forced pass).
  await safe(p, id => openJob(id), js[1]); await W(p, 500);
  const goodSent = (await ax(p)).some(r => r.id === good), t1b = await safe(p, bad => (axQ().find(x => x.id === bad) || {}).t, bad);
  await flushLate(p, 1); // 30 s later
  const t2 = await safe(p, bad => (axQ().find(x => x.id === bad) || {}).t, bad);
  await unrefuse(p); await flushLate(p, 1);
  const sent = (await ax(p)).some(r => r.id === bad);
  const ok = js.length === 2 && t1 === 1 && goodSent && t1b === 1 && t2 === 2 && sent;
  check(`${vn} A18 a refused line: 5 forced passes within 30 s count 1 refusal; a new line meanwhile is sent at once (the refused one still 1); 30 s later the next counts (2); sent once the server accepts it`, ok, { js, t1, goodSent, t1b, t2, sent });
  return ok;
}
// db.doc stub: get() of these access-log ids fails with an error of this kind ('net' = a temporary database code, 'other' =
// a plain-text error with no known code).
const failIds = (p, ids, kind) => safe(p, ([ids, kind]) => { window.__origDoc = window.__origDoc || db.doc.bind(db);
  db.doc = path => { const r = window.__origDoc(path); const m = /^accesslog\/(.+)$/.exec(String(path));
    if (m && ids.includes(m[1])) r.get = async () => {
      if (kind === 'net') { const e = new Error('The service is currently unavailable.'); e.code = 'unavailable'; throw e; }
      if (kind === 'auth') { const e = new Error('The sign-in has expired.'); e.code = 'unauthenticated'; throw e; }
      if (kind === '503') throw new Error('HTTP 503 Service Unavailable');
      throw new Error('Something odd happened (test)'); /* no code, no recognizable reason */ };
    return r; }; }, [ids, kind]);
// A19 (round 2 finding 2; round 3 S2): 3 lines at the head with NO ANSWER ("net"): the first pass stops after them (3 in a row),
// they move to the end, so the next pass sends lines 4 and 5; "net" lines are never counted or dropped.
async function chkA19(p, vn) {
  await as(p, 'u_dispatch'); await clearQ(p);
  const day = (await today(p)).replace(/-/g, '');
  const js = await safe(p, day => S.jobs.filter(j => jobInScope(j)).map(j => j.id).filter(id => !AX_DONE.has(`ax_${day}_u_dispatch_job_${id}`)).slice(0, 5), day);
  const ids = js.map(j => `ax_${day}_u_dispatch_job_${j}`), bad = ids.slice(0, 3);
  await failIds(p, bad, 'net');
  await safe(p, () => { AX_RUN = true; }); for (const j of js) { await safe(p, id => openJob(id), j); await W(p, 150); } await W(p, 600); await safe(p, () => { AX_RUN = false; });
  const q0 = await safe(p, () => axQ().map(e => e.id));
  await flush(p, 1);
  const on1 = (await ax(p)).map(r => r.id);
  await flush(p, 1);
  const on2 = (await ax(p)).map(r => r.id);
  await flush(p, 6);
  const q2 = await safe(p, () => axQ().map(e => ({ id: e.id, t: e.t || 0, nt: e.nt || 0 })));
  await unrefuse(p); await flush(p, 1);
  const on3 = (await ax(p)).map(r => r.id);
  const ok = js.length === 5 && q0.join() === ids.join() && ids.every(id => !on1.includes(id))
    && ids.slice(3).every(id => on2.includes(id)) && bad.every(id => !on2.includes(id))
    && q2.length === 3 && q2.every(e => e.t === 0 && e.nt === 0) && bad.every(id => on3.includes(id));
  check(`${vn} A19 3 lines with no answer at the head: the first pass stops after them (lines 4 and 5 not tried yet); they move to the end, so the next pass sends lines 4 and 5; 6 more passes: never counted or dropped; sent when the server answers`, ok, { q0, on1: ids.map(id => on1.includes(id)), on2: ids.map(id => on2.includes(id)), q2, on3: ids.map(id => on3.includes(id)) });
  return ok;
}
// A21 (owner decision, round 3): a line refused with NO recognizable reason (no code, an unknown message) is treated like a refusal for good:
// tried once per 30 s (forced passes do not count again), counted, and after 5 tries dropped with a "dropped" record (why refused).
async function chkA21(p, vn) {
  await as(p, 'u_owner'); await clearQ(p);
  const day = (await today(p)).replace(/-/g, '');
  const js = await safe(p, day => S.jobs.filter(j => jobInScope(j)).map(j => j.id).filter(id => !AX_DONE.has(`ax_${day}_u_owner_job_${id}`)).slice(0, 1), day);
  const bad = `ax_${day}_u_owner_job_${js[0]}`, dropId = 'ax_drop_u_owner_' + bad.slice(3);
  await failIds(p, [bad], 'other');
  await safe(p, id => openJob(id), js[0]); await W(p, 400);
  await flush(p, 4);
  const t1 = await safe(p, bad => (axQ().find(x => x.id === bad) || {}).t, bad);
  await flushLate(p, 3);
  const t4 = await safe(p, bad => (axQ().find(x => x.id === bad) || {}).t, bad);
  await flushLate(p, 1);
  const end = await safe(p, async ([bad, dropId]) => { const d = (await db.collection('accesslog').get()).docs.find(x => x.id === dropId);
    return { inQ: axQ().some(x => x.id === bad), rec: d ? d.data() : null }; }, [bad, dropId]);
  await unrefuse(p);
  const ok = js.length === 1 && t1 === 1 && t4 === 4 && !end.inQ && !!end.rec && end.rec.kind === 'dropped' && end.rec.why === 'refused' && end.rec.lineId === bad;
  check(`${vn} A21 a line refused with no recognizable reason: 5 forced passes within 30 s count 1; counted every 30 s (4); the 5th try drops it with a "dropped" record (why refused)`, ok, { t1, t4, end });
  return ok;
}
// A22 (owner decision, round 3): the queue is full (300 lines): the line made FIRST goes (not the first in queue order), and a
// "dropped" record (why full) takes note of it; no other line goes.
async function chkA22(p, vn) {
  await as(p, 'u_owner'); await clearQ(p);
  const r = await safe(p, () => {
    AX_RUN = true; const t = Date.now() - 3600000;
    const rec = i => ({ at: new Date(t + i * 1000).toISOString(), day: '2099-01-01', byId: 'u_owner', by: 'Dana Whitfield', role: 'owner', kind: 'customer', view: 'full', customerId: 'c1', jobId: null, projectId: null, teamId: null, what: null, n: null, v: 1 });
    const q = axQ();
    // 300 lines; the one made first (i = 0) is at the END of the queue (it failed and moved there).
    for (let i = 1; i < AX_Q_MAX; i++) q.push({ id: `ax_20990101_u_owner_customer_cap${i}`, rec: rec(i), m: mode, c: t + i * 1000 });
    q.push({ id: 'ax_20990101_u_owner_customer_cap0', rec: rec(0), m: mode, c: t });
    axQAdd('ax_20990101_u_owner_customer_capnew', rec(999));
    const ids = axQ().map(e => e.id), drops = axQ().filter(e => e.rec.kind === 'dropped');
    const out = { n: ids.length, lines: ids.filter(id => !id.startsWith('ax_drop_')).length, gone0: !ids.includes('ax_20990101_u_owner_customer_cap0'), has1: ids.includes('ax_20990101_u_owner_customer_cap1'), hasNew: ids.includes('ax_20990101_u_owner_customer_capnew'),
      drops: drops.map(e => ({ id: e.id, why: e.rec.why, lineId: e.rec.lineId, cust: e.rec.customerId })) };
    axQ().forEach(e => AX_GONE.add(e.id)); axQ().splice(0); axQSave(); AX_RUN = false; return out; });
  // The phone clock moved back 1 hour, the queue full: the new line still counts as the newest (the first-made line goes).
  const back = await safe(p, () => {
    AX_RUN = true; const t = Date.now() - 600000, real = Date.now;
    const rec = i => ({ at: new Date(t + i * 1000).toISOString(), day: '2099-01-01', byId: 'u_owner', by: 'Dana Whitfield', role: 'owner', kind: 'customer', view: 'full', customerId: 'c1', jobId: null, projectId: null, teamId: null, what: null, n: null, v: 1 });
    const q = axQ();
    for (let i = 0; i < AX_Q_MAX; i++) q.push({ id: `ax_20990101_u_owner_customer_bk${i}`, rec: rec(i), m: mode, c: t + i * 1000 });
    q.forEach(axStampSeen);
    const n0 = real() - 3600000; Date.now = () => n0;
    try { axQAdd('ax_20990101_u_owner_customer_bknew', rec(999)); } finally { Date.now = real; }
    const ids = axQ().map(e => e.id);
    const out = { hasNew: ids.includes('ax_20990101_u_owner_customer_bknew'), gone0: !ids.includes('ax_20990101_u_owner_customer_bk0'), lines: ids.filter(id => !id.startsWith('ax_drop_')).length };
    axQ().forEach(e => AX_GONE.add(e.id)); axQ().splice(0); axQSave(); AX_RUN = false; return out; });
  // 300 lines + 50 waiting "dropped" records, one more line: the line made first goes with a "full" record, and the first-made
  // "dropped" record goes with NO new record (50 stay).
  const dc = await safe(p, () => {
    AX_RUN = true; const t = Date.now() - 7200000;
    const rec = i => ({ at: new Date(t + i * 1000).toISOString(), day: '2099-01-01', byId: 'u_owner', by: 'Dana Whitfield', role: 'owner', kind: 'customer', view: 'full', customerId: 'c1', jobId: null, projectId: null, teamId: null, what: null, n: null, v: 1 });
    const drec = i => ({ at: new Date(t + i * 1000).toISOString(), day: '2099-01-01', byId: 'u_owner', by: null, role: null, kind: 'dropped', view: null, customerId: null, jobId: null, projectId: null, teamId: null, what: 'customer', n: null, lineId: 'ax_x' + i, lineAt: null, lineDay: null, why: 'refused', v: 1 });
    const q = axQ();
    for (let i = 0; i < AX_DROP_MAX; i++) q.push({ id: `ax_drop_u_owner_old${i}`, rec: drec(i), m: mode, c: t + i * 1000 });
    for (let i = 0; i < AX_Q_MAX; i++) q.push({ id: `ax_20990101_u_owner_customer_dc${i}`, rec: rec(100 + i), m: mode, c: t + (100 + i) * 1000 });
    q.forEach(axStampSeen);
    axQAdd('ax_20990101_u_owner_customer_dcnew', rec(999));
    const drops = axQ().filter(e => e.rec.kind === 'dropped');
    const out = { lines: axQ().filter(e => e.rec.kind !== 'dropped').length, drops: drops.length, old0: drops.some(e => e.id === 'ax_drop_u_owner_old0'), full: drops.filter(e => e.rec.why === 'full').map(e => e.rec.lineId) };
    axQ().forEach(e => AX_GONE.add(e.id)); axQ().splice(0); axQSave(); AX_LOST = {}; axLostSave(); AX_RUN = false; return out; });
  const ok = r.n === 301 && r.lines === 300 && r.gone0 && r.has1 && r.hasNew && r.drops.length === 1 && r.drops[0].why === 'full' && r.drops[0].lineId === 'ax_20990101_u_owner_customer_cap0' && r.drops[0].cust === null
    && back.hasNew && back.gone0 && back.lines === 300
    && dc.lines === 300 && dc.drops === 50 && !dc.old0 && dc.full.length === 1 && dc.full[0] === 'ax_20990101_u_owner_customer_dc0';
  check(`${vn} A22 queue full (300): the line made first goes even though it is last in the queue; a "dropped" record (why full, ids only) is queued; 300 lines stay; with the clock moved back 1 h the new line still stays; 50 waiting "dropped" records + one more: the first-made "dropped" record goes with no new record`, ok, { r, back, dc });
  return ok;
}
// A23 (round 3, W2): another tab's queue (storage event): its new line is merged from the event's value, even when this
// tab's own newer copy is already in storage.
async function chkA23(p, vn) {
  await as(p, 'u_owner'); await clearQ(p);
  const r = await safe(p, () => {
    AX_RUN = true;
    const line = { id: 'ax_20990101_u_tech1_customer_tab2', rec: { at: new Date().toISOString(), day: '2099-01-01', byId: 'u_tech1', by: 'Jordan', role: 'technician', kind: 'customer', view: 'full', customerId: 'c2', jobId: null, projectId: null, teamId: null, what: null, n: null, v: 1 }, m: mode, c: Date.now() };
    axQSave(); /* this tab's copy (without the other tab's line) is what storage holds now */
    window.dispatchEvent(new StorageEvent('storage', { key: 'sr_accq', newValue: JSON.stringify([line]), oldValue: '[]' }));
    const out = { mem: axQ().some(e => e.id === line.id), stored: (localStorage.getItem('sr_accq') || '').includes(line.id) };
    // The same event again (nothing new) and a line already sent here (AX_GONE): nothing is stored.
    let saves = 0; const si = Storage.prototype.setItem; Storage.prototype.setItem = function (k) { if (k === 'sr_accq') saves++; return si.apply(this, arguments); };
    try { AX_GONE.add('ax_20990101_u_tech1_customer_gone');
      const gone = Object.assign({}, line, { id: 'ax_20990101_u_tech1_customer_gone' });
      window.dispatchEvent(new StorageEvent('storage', { key: 'sr_accq', newValue: JSON.stringify([line, gone]), oldValue: '[]' })); } finally { Storage.prototype.setItem = si; }
    out.savesWhenNothingNew = saves; out.goneBack = axQ().some(e => e.id === 'ax_20990101_u_tech1_customer_gone');
    axQ().forEach(e => AX_GONE.add(e.id)); axQ().splice(0); axQSave(); AX_RUN = false; return out; });
  const ok = r.mem === true && r.stored === true && r.savesWhenNothingNew === 0 && r.goneBack === false;
  check(`${vn} A23 another tab's new line (storage event) is merged from the event's value and stored again; nothing new (or a line already sent) -> not stored again`, ok, r);
  return ok;
}
// A25 (round 3, S3): a toast with an action button (Undo) is not removed by later success toasts or by the notice.
async function chkA25(p, vn) {
  await as(p, 'u_owner');
  const r = await safe(p, () => {
    document.querySelectorAll('#toasts .toast').forEach(t => t.remove());
    toastAction('Moved (test).', 'Undo', async () => {});
    toast('Saved (test A).'); toast('Saved (test B).');
    const a = !!document.querySelector('#toasts .toastbtn');
    toast(AX_NOTE, 'info', 9000);
    const all = [...document.querySelectorAll('#toasts .toast')];
    const out = { afterSuccess: a, afterNote: !!document.querySelector('#toasts .toastbtn'), note: all.some(t => t.classList.contains('info')), n: all.length };
    all.forEach(t => t.remove());
    // An Undo toast, then 3 different errors within its 6 s: the Undo toast stays.
    toastAction('Moved (test 2).', 'Undo', async () => {});
    toast('Error one (test)', 'bad'); toast('Error two (test)', 'bad'); toast('Error three (test)', 'bad');
    out.afterErrors = !!document.querySelector('#toasts .toastbtn'); out.n2 = document.querySelectorAll('#toasts .toast').length;
    document.querySelectorAll('#toasts .toast').forEach(t => t.remove()); return out; });
  const ok = r.afterSuccess && r.afterNote && r.note && r.n <= 3 && r.afterErrors && r.n2 <= 5;
  check(`${vn} A25 an Undo toast stays when 2 success toasts and then the notice follow (3 toasts at most), and when 3 different errors follow`, ok, r);
  return ok;
}
// db.doc stub (round 5): get() of each listed access-log id fails with its own error [message, code or null]; tries are counted
// in window.__tries.
const failMap = (p, map) => safe(p, map => { window.__origDoc = window.__origDoc || db.doc.bind(db); window.__tries = {};
  db.doc = path => { const r = window.__origDoc(path); const m = /^accesslog\/(.+)$/.exec(String(path));
    if (m && map[m[1]]) r.get = async () => { window.__tries[m[1]] = (window.__tries[m[1]] || 0) + 1; const e = new Error(map[m[1]][0]); if (map[m[1]][1]) e.code = map[m[1]][1]; throw e; };
    return r; }; }, map);
// Queues one test line per message (no flush runs meanwhile); returns the ids in the same order.
const queueLines = (p, tag, n) => safe(p, ([tag, n]) => { AX_RUN = true; const ids = [];
  for (let i = 0; i < n; i++) { const id = `ax_20990105_${S.userId}_customer_${tag}${i}`; ids.push(id);
    axQAdd(id, { at: new Date().toISOString(), day: '2099-01-05', byId: S.userId, by: 'Test', role: S.role, kind: 'customer', view: 'full', customerId: 'c' + i, jobId: null, projectId: null, teamId: null, what: null, n: null, v: 1 }); }
  AX_RUN = false; return ids; }, [tag, n]);
// A26 (round 4; split in round 5): failures with a KNOWN temporary reason are never counted or dropped: an expired sign-in
// (code "unauthenticated") and each temporary server answer named only in the message, each pattern on its own line.
const A26_TEMP = [['The sign-in has expired.', 'unauthenticated'], ['HTTP 503', null], ['HTTP/1.1 500 (test)', null], ['Request failed, status: 502', null],
  ['code=429', null], ['Service Unavailable', null], ['Too Many Requests', null], ['UNAVAILABLE', null], ['RESOURCE_EXHAUSTED: quota (test)', null],
  ['DEADLINE_EXCEEDED', null], ['resource-exhausted', null], ['deadline-exceeded', null],
  // Round 6 (review W1): common real server texts.
  ['502 Bad Gateway', null], ['500 Internal Server Error', null], ['HTTP Error 503: Service Temporarily Unavailable', null], ['Service Temporarily Unavailable', null],
  ['The service is currently unavailable.', null], ['Deadline exceeded', null], ['resource exhausted', null], ['Quota exceeded.', null], ['HTTP error 503', null],
  ['statusCode: 503', null], ['{"status":503}', null], ['{"error":{"code":503}}', null], ['HTTP/2 502', null], ['Request failed with status code 503', null],
  ['14 UNAVAILABLE: x', null],
  // Round 6 (review W2): the code "unknown" with a temporary message is temporary too.
  ['HTTP 503', 'unknown']];
async function chkA26(p, vn) {
  await as(p, 'u_acct'); await clearQ(p);
  const ids = await queueLines(p, 'tmp', A26_TEMP.length);
  await failMap(p, Object.fromEntries(ids.map((id, i) => [id, A26_TEMP[i]])));
  await flushLate(p, 100); // at most 3 lines with no answer per pass: 100 passes give each of the 29 lines 8 tries or more
  const res = await safe(p, ids => ids.map(id => { const e = axQ().find(x => x.id === id); return { inQ: !!e, t: e ? (e.t || 0) : null, tries: window.__tries[id] || 0 }; }), ids);
  const drops = await safe(p, () => axQ().filter(x => x.id.startsWith('ax_drop_')).length);
  await unrefuse(p); await flushLate(p, 12);
  const on = (await ax(p)).map(r => r.id), onDrops = on.filter(id => id.startsWith('ax_drop_u_acct_'));
  const per = A26_TEMP.map((m, i) => ({ msg: m[0], ok: !!res[i] && res[i].inQ && res[i].t === 0 && res[i].tries >= 8 && on.includes(ids[i]) }));
  const ok = ids.length === A26_TEMP.length && per.every(x => x.ok) && drops === 0 && onDrops.length === 0;
  check(`${vn} A26 an expired sign-in and each temporary answer alone (${A26_TEMP.slice(1).map(m => m[0] + (m[1] ? ' [code ' + m[1] + ']' : '')).join(' | ')}): 8+ tries each, never counted, never dropped, no "dropped" record; sent once the server accepts`, ok, { bad: per.filter(x => !x.ok).map(x => x.msg), res, drops, onDrops });
  return ok;
}
// A29 (round 5): refusals with NO recognizable reason are dropped after 5 tries with a "dropped" record, also when the message
// holds an unrelated number or the plain word "unavailable", and the database code "unknown".
const A29_OTHER = [['Rule failed at line 512', null], ['field n must be <= 500', null], ['Write denied (request 9f2-503-a1)', null],
  ['Not allowed: the access log is unavailable to technicians', null], ['Record too large: 1,048,576 bytes max', null], ['An unknown error occurred (test)', 'unknown'],
  ['<= 500', null], ['Process ended with exit code 500', null], ['zip code 512 invalid', null]];
async function chkA29(p, vn) {
  await as(p, 'u_acct'); await clearQ(p);
  const ids = await queueLines(p, 'oth', A29_OTHER.length);
  await failMap(p, Object.fromEntries(ids.map((id, i) => [id, A29_OTHER[i]])));
  await flushLate(p, 5);
  const res = await safe(p, async ids => { const on = (await db.collection('accesslog').get()).docs.map(d => d.id);
    return ids.map(id => ({ inQ: axQ().some(x => x.id === id), tries: window.__tries[id] || 0, rec: on.includes('ax_drop_u_acct_' + id.slice(3)) })); }, ids);
  await unrefuse(p);
  const per = A29_OTHER.map((m, i) => ({ msg: m[0], ok: !!res[i] && !res[i].inQ && res[i].tries === 5 && res[i].rec }));
  const ok = ids.length === A29_OTHER.length && per.every(x => x.ok);
  check(`${vn} A29 no recognizable reason (line 512, <= 500, an id with 503, "unavailable to technicians", 1,048,576 bytes, code "unknown" online, exit code 500, zip code 512): each dropped after 5 tries with a "dropped" record`, ok, { bad: per.filter(x => !x.ok).map(x => x.msg), res });
  return ok;
}
// A30 (owner decision, round 5): a "dropped" record is never dropped, whatever the failure kind: refused for good
// (permission-denied), refused with no known reason, no answer. Not counted, no further record, tried once per 30 s (forced passes
// in between do not try the refused ones again), sent once the server accepts.
async function chkA30(p, vn) {
  await as(p, 'u_acct'); await clearQ(p);
  const kinds = [['Missing or insufficient permissions.', 'permission-denied'], ['Something odd happened (test)', null], ['The service is currently unavailable.', 'unavailable']];
  const ids = await safe(p, n => { AX_RUN = true; const out = [];
    for (let i = 0; i < n; i++) { const id = `ax_drop_u_acct_20990106_u_acct_customer_d${i}`; out.push(id);
      axQ().push({ id, rec: { at: new Date().toISOString(), day: '2099-01-06', byId: 'u_acct', by: null, role: null, kind: 'dropped', view: null, customerId: null, jobId: null, projectId: null, teamId: null, what: 'customer', n: null, lineId: 'ax_20990106_u_acct_customer_d' + i, lineAt: null, lineDay: null, why: 'refused', v: 1 }, m: mode, c: axStamp() }); }
    axQSave(); AX_RUN = false; return out; }, kinds.length);
  await failMap(p, Object.fromEntries(ids.map((id, i) => [id, kinds[i]])));
  await flushLate(p, 10);
  const mid = await safe(p, ids => ({ q: axQ().map(x => x.id), t: ids.map(id => (axQ().find(x => x.id === id) || {}).t || 0), tries: ids.map(id => window.__tries[id] || 0) }), ids);
  await flush(p, 3); // forced passes within 30 s: the refused ones are not tried again
  const tries2 = await safe(p, ids => ids.map(id => window.__tries[id] || 0), ids);
  await unrefuse(p); await flushLate(p, 1);
  const on = (await ax(p)).map(r => r.id), left = await safe(p, () => axQ().length);
  const ok = ids.length === 3 && mid.q.length === 3 && ids.every(id => mid.q.includes(id)) && mid.t.every(t => t === 0) && mid.tries.every(n => n >= 10)
    && tries2[0] === mid.tries[0] && tries2[1] === mid.tries[1] && ids.every(id => on.includes(id)) && !on.some(id => id.startsWith('ax_drop_') && id.slice(8).includes('drop_')) && left === 0;
  check(`${vn} A30 a "dropped" record refused for good, refused with no known reason, or with no answer: 10 tries each, never counted or dropped, no further record, refused ones not tried again by forced passes within 30 s; sent once the server accepts`, ok, { mid, tries2, left });
  return ok;
}
// A31 (round 5, review S3): the line being sent now (AX_SENDING) is never the one the cap drops: the first-made line is being
// sent, so the second-made line goes (with a "full" record).
async function chkA31(p, vn) {
  await as(p, 'u_owner'); await clearQ(p);
  const r = await safe(p, () => {
    AX_RUN = true; const t = Date.now() - 3600000;
    const rec = i => ({ at: new Date(t + i * 1000).toISOString(), day: '2099-01-07', byId: 'u_owner', by: 'Dana Whitfield', role: 'owner', kind: 'customer', view: 'full', customerId: 'c1', jobId: null, projectId: null, teamId: null, what: null, n: null, v: 1 });
    const q = axQ();
    for (let i = 0; i < AX_Q_MAX; i++) q.push({ id: `ax_20990107_u_owner_customer_snd${i}`, rec: rec(i), m: mode, c: t + i * 1000 });
    q.forEach(axStampSeen);
    AX_SENDING = 'ax_20990107_u_owner_customer_snd0';
    try { axQAdd('ax_20990107_u_owner_customer_sndnew', rec(999)); } finally { AX_SENDING = null; }
    const ids = axQ().map(e => e.id), full = axQ().filter(e => e.rec.kind === 'dropped').map(e => e.rec.lineId);
    const out = { has0: ids.includes('ax_20990107_u_owner_customer_snd0'), gone1: !ids.includes('ax_20990107_u_owner_customer_snd1'), hasNew: ids.includes('ax_20990107_u_owner_customer_sndnew'), full };
    axQ().forEach(e => AX_GONE.add(e.id)); axQ().splice(0); axQSave(); AX_RUN = false; return out; });
  const ok = r.has0 === true && r.gone1 === true && r.hasNew === true && r.full.length === 1 && r.full[0] === 'ax_20990107_u_owner_customer_snd1';
  check(`${vn} A31 queue full while the first-made line is being sent: that line stays, the second-made line goes (one "full" record for it)`, ok, r);
  return ok;
}
// A32 (round 5, review S4): live mode: another tab's line made in the example data (preview) is not merged; its live line is.
async function chkA32(p, vn) {
  await as(p, 'u_owner'); await clearQ(p);
  const r = await safe(p, () => {
    AX_RUN = true; const m0 = mode;
    const line = (id, m) => ({ id, rec: { at: new Date().toISOString(), day: '2099-01-08', byId: 'u_tech1', by: 'Jordan', role: 'technician', kind: 'customer', view: 'full', customerId: 'c2', jobId: null, projectId: null, teamId: null, what: null, n: null, v: 1 }, m, c: Date.now() });
    let out;
    try { mode = 'live';
      window.dispatchEvent(new StorageEvent('storage', { key: 'sr_accq', newValue: JSON.stringify([line('ax_20990108_u_tech1_customer_pv', 'preview'), line('ax_20990108_u_tech1_customer_lv', 'live')]), oldValue: '[]' }));
      out = { pv: axQ().some(e => e.id === 'ax_20990108_u_tech1_customer_pv'), lv: axQ().some(e => e.id === 'ax_20990108_u_tech1_customer_lv') };
    } finally { axQ().forEach(e => AX_GONE.add(e.id)); axQ().splice(0); axQSave(); mode = m0; AX_RUN = false; }
    return out; });
  const ok = !!r && r.pv === false && r.lv === true;
  check(`${vn} A32 live mode: another tab's preview line (storage event) is not merged; its live line is`, ok, r);
  return ok;
}
// A33 (owner decision, round 6: "counter + warning"): a "dropped" record the 50 cap removes is counted (AX_LOST, stored in
// sr_accq_lost); the newest waiting "dropped" record never tried carries the count (lostNotes); when a carrier is accepted the
// count goes DOWN by what it carried (not to 0); the owner sees a warning once per page load and on the Access log
// screen; a "dropped" record refused for 10+ minutes also warns.
// Round 7: lostNotes = "this many MORE were lost": a new carrier gets the count minus what tried carriers still hold, so the
// accepted rows add up to the number lost (review W1); technicians and office staff see a short warning (owner decision);
// the cause is named (refused -> server rules, only lost -> connection).
const A33_WARN = 'Some access-log notes could not reach the server from this device';
const A33_OTHER = 'Some access-log notes could not reach the server from this device. Please tell the owner.';
async function chkA33(p, vn) {
  await as(p, 'u_owner'); await clearQ(p);
  const cap = await safe(p, () => {
    AX_RUN = true; const t = Date.now() - 7200000;
    const drec = i => ({ at: new Date(t + i * 1000).toISOString(), day: '2099-01-09', byId: 'u_owner', by: null, role: null, kind: 'dropped', view: null, customerId: null, jobId: null, projectId: null, teamId: null, what: 'customer', n: null, lineId: 'ax_y' + i, lineAt: null, lineDay: null, why: 'refused', v: 1 });
    const q = axQ(), id = i => `ax_drop_u_owner_lost${i}`;
    for (let i = 0; i < AX_DROP_MAX; i++) q.push({ id: id(i), rec: drec(i), m: mode, c: t + i * 1000, tr: 1 });
    q.forEach(axStampSeen);
    const lostOf = () => ({ mem: axLostN(AX_LOST, mode), stored: axLostN(axLostStored(), mode) });
    const notes = () => Object.fromEntries(axQ().filter(e => e.rec.lostNotes).map(e => [e.id, e.rec.lostNotes]));
    // One more (never tried): the first-made record goes, the count is 1 and rides on the new one.
    q.push({ id: id(50), rec: drec(50), m: mode, c: axStamp() }); axCap(q); axQSave();
    const a = { lost: lostOf(), notes: notes(), gone0: !axQ().some(e => e.id === id(0)), n: axQ().length };
    // Another one: count 2, only the newest untried record carries it.
    q.push({ id: id(51), rec: drec(51), m: mode, c: axStamp() }); axCap(q); axQSave();
    const b = { lost: lostOf(), notes: notes() };
    // lost51 was tried with 2 (may have arrived with it); one more is lost: the count is 3, lost51 keeps 2 and the new record
    // carries only its own share, 3 - 2 = 1 (round 7).
    axQ().find(e => e.id === id(51)).tr = 1;
    q.push({ id: id(52), rec: drec(52), m: mode, c: axStamp() }); axCap(q); axQSave();
    const c = { lost: lostOf(), notes: notes() };
    AX_RUN = false; return { a, b, c };
  });
  // The server accepts only lost51 (carried 2): the count goes from 3 to 1 (not 0). Refused "dropped" records get r0.
  await refuse(p, `id !== 'ax_drop_u_owner_lost51'`);
  await flush(p, 1);
  // lost52 still carries 1; a new untried record gets nothing (the tried lost52 already holds the whole count 1).
  const d = await safe(p, () => { AX_RUN = true; const q = axQ(), n52 = (q.find(e => e.id === 'ax_drop_u_owner_lost52') || { rec: {} }).rec.lostNotes;
    const r = Object.assign({}, q[0].rec, { lineId: 'ax_y53' }); delete r.lostNotes;
    q.push({ id: 'ax_drop_u_owner_lost53', rec: r, m: mode, c: axStamp() }); axCap(q); axQSave(); AX_RUN = false;
    return { lost: axLostN(AX_LOST, mode), stored: axLostN(axLostStored(), mode), r0: axQ().filter(e => Number.isFinite(e.r0)).length, n: axQ().length, n52,
      n53: 'lostNotes' in axQ().find(e => e.id === 'ax_drop_u_owner_lost53').rec }; });
  // Then lost52 (carried 1): 1 - 1 -> 0.
  await refuse(p, `id !== 'ax_drop_u_owner_lost52'`);
  await flushLate(p, 1);
  const e = await safe(p, () => ({ lost: axLostN(AX_LOST, mode), storedKey: mode in axLostStored() }));
  // The rows the server accepted add up to the number lost (3): lost51 (2) + lost52 (1).
  const rows = (await ax(p)).filter(x => /^ax_drop_u_owner_lost\d+$/.test(x.id));
  const sum = rows.reduce((t, x) => t + (Number.isInteger(x.lostNotes) ? x.lostNotes : 0), 0);
  await unrefuse(p); await clearQ(p);
  // The warning (round 7): everyone sees it on this device, once per page load. A technician and an office person get the
  // short text; the owner gets the details, and the callout on the Access log screen.
  await safe(p, () => { document.querySelectorAll('#toasts .toast').forEach(t => t.remove()); AX_WARNED.clear(); axLostAdd(mode, 2);
    window.__axW = 0; window.__moW = new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.textContent && n.textContent.includes('could not reach the server from this device')) window.__axW++; })));
    window.__moW.observe(document.getElementById('toasts'), { childList: true }); });
  await as(p, 'u_tech1'); await W(p, 300);
  const tech = await safe(p, () => ({ n: window.__axW, text: [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent).find(t => t.includes('could not reach')) || null }));
  // Round 8: once per PERSON per page load: nothing is reset between the people below.
  await safe(p, () => { document.querySelectorAll('#toasts .toast').forEach(t => t.remove()); });
  await as(p, 'u_dispatch'); await W(p, 300);
  const office = await safe(p, () => ({ n: window.__axW, text: [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent).find(t => t.includes('could not reach')) || null }));
  await safe(p, () => { document.querySelectorAll('#toasts .toast').forEach(t => t.remove()); });
  await as(p, 'u_owner'); await W(p, 300);
  const own = await safe(p, () => ({ n: window.__axW, text: [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent).find(t => t.includes('could not reach')) || null }));
  await safe(p, () => { for (let i = 0; i < 3; i++) render(); }); await safe(p, () => axFlush(true)); await W(p, 300);
  const again = await safe(p, () => window.__axW);
  // The technician signs in again on this page load: no second toast. A Solo user (their own owner) gets the details.
  await as(p, 'u_tech1'); await W(p, 300);
  const techAgain = await safe(p, () => window.__axW);
  await safe(p, () => { document.querySelectorAll('#toasts .toast').forEach(t => t.remove()); });
  await as(p, 'u_solo'); await W(p, 300);
  const solo = await safe(p, () => ({ n: window.__axW, text: [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent).find(t => t.includes('could not reach')) || null }));
  await as(p, 'u_owner'); await W(p, 300);
  await safe(p, () => { S.ui.axF = null; go('access'); }); await W(p, 500);
  const screen = await safe(p, () => document.querySelector('#main #axLost')?.textContent || '');
  // Stuck: a "dropped" record refused 1 minute ago -> no warning; refused 11 minutes ago -> the warning (count 0).
  await safe(p, () => { AX_LOST = {}; axLostSave(); AX_WARNED.clear(); window.__axW = 0; document.querySelectorAll('#toasts .toast').forEach(t => t.remove()); go('dashboard'); });
  const stuck = await safe(p, async () => {
    AX_RUN = true; const out = {};
    axQ().push({ id: 'ax_drop_u_owner_stuck0', rec: { at: new Date().toISOString(), day: '2099-01-09', byId: 'u_owner', by: null, role: null, kind: 'dropped', view: null, customerId: null, jobId: null, projectId: null, teamId: null, what: 'customer', n: null, lineId: 'ax_z0', lineAt: null, lineDay: null, why: 'refused', v: 1 }, m: mode, c: axStamp(), tr: 1, r0: Date.now() - 60000, nt: Date.now() + 30000 });
    render(); await new Promise(r => setTimeout(r, 200)); out.early = window.__axW;
    axQ().find(e => e.id === 'ax_drop_u_owner_stuck0').r0 = Date.now() - 11 * 60000;
    render(); await new Promise(r => setTimeout(r, 200)); out.late = window.__axW;
    out.text = [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent).find(t => t.includes('could not reach')) || null;
    AX_RUN = false; return out; });
  await safe(p, () => { window.__moW.disconnect(); document.querySelectorAll('#toasts .toast').forEach(t => t.remove()); S.users.forEach(u => AX_WARNED.add(u.id)); });
  await clearQ(p);
  const r = { cap, d, e, sum, nRows: rows.length, tech, office, own, again, techAgain, solo, screen, stuck };
  const ok = !!cap && cap.a.lost.mem === 1 && cap.a.lost.stored === 1 && cap.a.gone0 && cap.a.n === 50 && JSON.stringify(cap.a.notes) === JSON.stringify({ ax_drop_u_owner_lost50: 1 })
    && cap.b.lost.mem === 2 && JSON.stringify(cap.b.notes) === JSON.stringify({ ax_drop_u_owner_lost51: 2 })
    && cap.c.lost.mem === 3 && cap.c.notes.ax_drop_u_owner_lost51 === 2 && cap.c.notes.ax_drop_u_owner_lost52 === 1 && Object.keys(cap.c.notes).length === 2
    && d.lost === 1 && d.stored === 1 && d.r0 >= 40 && d.n52 === 1 && d.n53 === false && e.lost === 0 && e.storedKey === false
    && rows.length === 2 && sum === cap.c.lost.mem
    && tech.n === 1 && !!tech.text && tech.text.includes(A33_OTHER) && !tech.text.includes('lost') && office.n === 2 && !!office.text && office.text.includes(A33_OTHER)
    && own.n === 3 && !!own.text && own.text.includes('(2 lost). Check the connection.') && !own.text.includes('server rules') && !own.text.includes('Please tell')
    && again === 3 && techAgain === 3 && solo.n === 4 && !!solo.text && solo.text.includes('(2 lost). Check the connection.') && !solo.text.includes('Please tell')
    && screen.includes(A33_WARN) && screen.includes('(2 lost)')
    && stuck.early === 0 && stuck.late === 1 && !!stuck.text && stuck.text.includes('(1 refused for more than 10 minutes). The server refused them — check the server rules.') && !stuck.text.includes('connection');
  check(`${vn} A33 the 50 cap: a "dropped" record it removes is counted (memory + sr_accq_lost); the newest untried record carries the count minus what tried carriers hold (lostNotes = this many MORE); accepted carriers lower the count by what they carried (3 -> 1 -> 0) and the accepted rows add up to the number lost; the warning: a technician and an office person get the short text, the owner and a Solo user the details (once per person per page load: an owner signing in after a technician still sees it; on the Access log screen), refused records name the server rules, only lost notes the connection`, ok, r);
  return ok;
}
// A34 (round 6, review W2): the code "unknown" while the phone is offline is not a refusal: never counted or dropped.
async function chkA34(p, vn) {
  await as(p, 'u_acct'); await clearQ(p);
  const ids = await queueLines(p, 'unk', 1);
  await safe(p, id => { window.__origDoc = window.__origDoc || db.doc.bind(db); window.__tries = {}; window.__off = false;
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => !window.__off });
    db.doc = path => { const r = window.__origDoc(path); if (String(path) === 'accesslog/' + id) r.get = async () => { window.__tries[id] = (window.__tries[id] || 0) + 1; window.__off = true; const e = new Error('An unknown error occurred (test)'); e.code = 'unknown'; throw e; }; return r; }; }, ids[0]);
  const runs = [];
  for (let i = 0; i < 7; i++) { await safe(p, () => { window.__off = false; }); await flushLate(p, 1); runs.push(await safe(p, id => { const e = axQ().find(x => x.id === id); return e ? (e.t || 0) : 'gone'; }, ids[0])); }
  const tries = await safe(p, id => window.__tries[id] || 0, ids[0]);
  await safe(p, () => { window.__off = false; delete navigator.onLine; });
  await unrefuse(p); await flushLate(p, 1);
  const on = (await ax(p)).map(r => r.id);
  await clearQ(p);
  const ok = tries === 7 && runs.every(t => t === 0) && on.includes(ids[0]) && !on.includes('ax_drop_u_acct_' + ids[0].slice(3));
  check(`${vn} A34 code "unknown" while the phone is offline: 7 tries, never counted, never dropped, no "dropped" record; sent once back`, ok, { tries, runs });
  return ok;
}
// A35 (round 7, review W2): two tabs (two pages of the same browser context share localStorage and get real "storage"
// events). Tab 1 holds 50 tried "dropped" records and makes one more: its cap removes the first-made one and counts it (1).
// Tab 2 must take that removal from the gone list (round 9) and must not remove and count the same record again:
// both tabs end with the count 1, and tab 2's new record carries 1. Then another tab's count (storage event for
// sr_accq_lost) updates the waiting carrier in tab 2.
async function chkA35(p, vn, ctx) {
  await as(p, 'u_owner'); await clearQ(p);
  await safe(p, () => { AX_RUN = true; });
  const p2 = await ctx.newPage();
  let r = null;
  try {
    await p2.route('**/*', rt => { const u = rt.request().url(); if (u.startsWith('http://sr.test')) return rt.fulfill({ status: 200, contentType: 'text/html', body: CUR_HTML || BASE }); if (/qrcode\.min\.js/.test(u)) return rt.fulfill({ status: 200, contentType: 'application/javascript', body: '' }); return rt.abort(); });
    await p2.goto('http://sr.test/', { waitUntil: 'load' }); await W(p2, 1500);
    await safe(p2, async () => { while (AX_RUN) await new Promise(r => setTimeout(r, 30)); AX_RUN = true; });
    const t = Date.now() - 7200000;
    await safe(p, t => {
      const drec = i => ({ at: new Date(t + i * 1000).toISOString(), day: '2099-01-09', byId: 'u_owner', by: null, role: null, kind: 'dropped', view: null, customerId: null, jobId: null, projectId: null, teamId: null, what: 'customer', n: null, lineId: 'ax_t' + i, lineAt: null, lineDay: null, why: 'refused', v: 1 });
      const q = axQ(); for (let i = 0; i < AX_DROP_MAX; i++) q.push({ id: 'ax_drop_u_owner_tab' + i, rec: drec(i), m: mode, c: t + i * 1000, tr: 1 });
      q.forEach(axStampSeen); axQSave(); window.__drec = drec; }, t);
    await W(p2, 400);
    const before = await safe(p2, () => ({ n: axQ().length, mode }));
    await safe(p, () => { const q = axQ(); q.push({ id: 'ax_drop_u_owner_tab50', rec: window.__drec(50), m: mode, c: axStamp() }); axCap(q); axQSave(); });
    await W(p2, 600);
    const one = await safe(p, () => ({ lost: axLostN(AX_LOST, mode), n: axQ().length }));
    const two = await safe(p2, () => { const x = axQ().find(e => e.id === 'ax_drop_u_owner_tab50');
      return { lost: axLostN(AX_LOST, mode), stored: axLostN(axLostStored(), mode), n: axQ().length, has0: axQ().some(e => e.id === 'ax_drop_u_owner_tab0'), notes: x ? x.rec.lostNotes : 'missing' }; });
    // Another tab's count (4) arrives: tab 2's waiting carrier gets 4 (nothing is held by tried records).
    const cnt = await safe(p2, () => { window.dispatchEvent(new StorageEvent('storage', { key: 'sr_accq_lost', oldValue: JSON.stringify({ [mode]: 1 }), newValue: JSON.stringify({ [mode]: 4 }) }));
      const x = axQ().find(e => e.id === 'ax_drop_u_owner_tab50'); return { lost: axLostN(AX_LOST, mode), notes: x ? x.rec.lostNotes : 'missing' }; });
    r = { before, one, two, cnt };
  } finally {
    await p2.close();
    await safe(p, () => { AX_RUN = false; }); await clearQ(p);
  }
  const ok = !!r && r.before.n === 50 && r.one.lost === 1 && r.one.n === 50 && r.two.lost === 1 && r.two.stored === 1 && r.two.n === 50 && r.two.has0 === false && r.two.notes === 1
    && r.cnt.lost === 4 && r.cnt.notes === 4;
  check(`${vn} A35 two tabs (two pages, real storage events): a record the other tab's cap removed is removed here too and not counted again (count 1 in both tabs, the new record carries 1); another tab's count updates the waiting carrier`, ok, r);
  return ok;
}
// A second page (tab) in the same browser context: same localStorage, real "storage" events. Its own flushes are held.
// noSend: the page starts with its sender held (AX_RUN true from the start), so its boot never sends lines found in storage.
async function page2(ctx, noSend) {
  const p2 = await ctx.newPage();
  const html = noSend ? (CUR_HTML || BASE).replace('let AX_RUN = false,', 'let AX_RUN = true,') : (CUR_HTML || BASE);
  await p2.route('**/*', rt => { const u = rt.request().url(); if (u.startsWith('http://sr.test')) return rt.fulfill({ status: 200, contentType: 'text/html', body: html }); if (/qrcode\.min\.js/.test(u)) return rt.fulfill({ status: 200, contentType: 'application/javascript', body: '' }); return rt.abort(); });
  await p2.goto('http://sr.test/', { waitUntil: 'load' }); await W(p2, 1500);
  if (!noSend) await safe(p2, async () => { while (AX_RUN) await new Promise(r => setTimeout(r, 30)); AX_RUN = true; });
  return p2;
}
const A3X_REC = c => ({ at: new Date().toISOString(), day: '2099-01-10', byId: 'u_owner', by: 'Test', role: 'owner', kind: 'customer', view: 'full', customerId: c, jobId: null, projectId: null, teamId: null, what: null, n: null, v: 1 });
// A36 (round 8, review C1): two tabs, the race the reviewer reproduced (rv7/race.js). Tab B logs line L (W1). Tab A gets that
// storage event LATE: before it handles it, A stores its own queue (W2, without L). Then A handles W1 and B writes again.
// L must survive in at least one tab and in storage, and it is finally sent.
async function chkA36(p, vn, ctx) {
  await as(p, 'u_owner'); await clearQ(p);
  await safe(p, async () => { while (AX_RUN) await new Promise(r => setTimeout(r, 30)); AX_RUN = true; });
  const L = 'ax_20990110_u_owner_customer_raceL';
  let r = null, p2 = null;
  try {
    p2 = await page2(ctx);
    // Tab A (p) holds the next queue event; its own handler ignores it (AX_BOOTED off): the event is "late".
    await safe(p, () => { window.__held = null; window.__hold = ev => { if (!window.__held && ev.key === 'sr_accq') window.__held = { key: ev.key, oldValue: ev.oldValue, newValue: ev.newValue }; };
      window.addEventListener('storage', window.__hold, true); AX_BOOTED = false; });
    await safe(p2, ([L, rec]) => { axQAdd(L, rec); }, [L, A3X_REC('raceL')]); // W1 (tab B)
    await W(p, 300);
    await safe(p, rec => { AX_BOOTED = true; axQAdd('ax_20990110_u_owner_customer_raceA', rec); }, A3X_REC('raceA')); // W2 (tab A, before W1)
    await W(p2, 300);
    await safe(p, () => { window.removeEventListener('storage', window.__hold, true); const h = window.__held; if (h) window.dispatchEvent(new StorageEvent('storage', h)); }); // A handles W1 now
    await W(p, 300);
    await safe(p2, rec => { axQAdd('ax_20990110_u_owner_customer_raceM', rec); }, A3X_REC('raceM')); // W5 (tab B, any write)
    await W(p, 400);
    const st = q => safe(q, L => ({ q: axQ().some(e => e.id === L), stored: JSON.parse(localStorage.getItem('sr_accq') || '[]').some(e => e.id === L) }), L);
    const a = await st(p), b = await st(p2);
    // Both tabs send.
    await safe(p, () => { AX_RUN = false; }); await safe(p2, () => { AX_RUN = false; });
    await flush(p, 1); await flush(p2, 1);
    const sentA = (await ax(p)).some(x => x.id === L), sentB = (await ax(p2)).some(x => x.id === L);
    r = { a, b, sentA, sentB };
  } finally {
    if (p2) await p2.close();
    await safe(p, () => { AX_BOOTED = true; AX_RUN = false; }); await clearQ(p);
  }
  const ok = !!r && (r.a.q || r.b.q) && (r.a.stored || r.b.stored) && (r.sentA || r.sentB);
  check(`${vn} A36 two tabs, a late storage event (tab A stores its queue before it handles tab B's new line L): L is still in a tab and in storage, and it is sent`, ok, r);
  return ok;
}
// A37 (round 8, review C1 + W1 + W2): (1) tab A's queue cannot be stored (storage full), so tab B never sees A's line X; B
// stores its own queue: A keeps X (only lines the other tab really had can be "removed there") and sends it. (2) Both tabs
// hold the same "dropped" record D; tab A tries it with lostNotes 2: tab B takes the "tried" mark and lostNotes 2.
async function chkA37(p, vn, ctx) {
  await as(p, 'u_owner'); await clearQ(p);
  await safe(p, async () => { while (AX_RUN) await new Promise(r => setTimeout(r, 30)); AX_RUN = true; });
  const X = 'ax_20990110_u_owner_customer_ownX', D = 'ax_drop_u_owner_20990110_u_owner_customer_wtwo';
  let r = null, p2 = null;
  try {
    p2 = await page2(ctx);
    await safe(p, ([X, rec]) => { window.__lsSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) { if (k === 'sr_accq') throw new Error('QuotaExceededError (test)'); return window.__lsSet.call(this, k, v); };
      axQAdd(X, rec); }, [X, A3X_REC('ownX')]);
    await safe(p2, rec => { axQAdd('ax_20990110_u_owner_customer_ownY', rec); }, A3X_REC('ownY'));
    await W(p, 500);
    const own = await safe(p, X => ({ x: axQ().some(e => e.id === X), y: axQ().some(e => e.id === 'ax_20990110_u_owner_customer_ownY') }), X);
    const twoSaw = await safe(p2, X => axQ().some(e => e.id === X), X);
    await safe(p, () => { Storage.prototype.setItem = window.__lsSet; AX_RUN = false; });
    await flush(p, 1);
    const sent = (await ax(p)).some(x => x.id === X);
    // (2) the same "dropped" record in both tabs; tab A tries it with lostNotes 2.
    await safe(p, async D => { while (AX_RUN) await new Promise(r => setTimeout(r, 30)); AX_RUN = true;
      axQ().push({ id: D, rec: { at: new Date().toISOString(), day: '2099-01-10', byId: 'u_owner', by: null, role: null, kind: 'dropped', view: null, customerId: null, jobId: null, projectId: null, teamId: null, what: 'customer', n: null, lineId: 'ax_w2', lineAt: null, lineDay: null, why: 'refused', v: 1 }, m: mode, c: axStamp() }); axQSave(); }, D);
    await W(p2, 400);
    const before = await safe(p2, D => { const x = axQ().find(e => e.id === D); return x ? { tr: !!x.tr, ln: x.rec.lostNotes } : 'missing'; }, D);
    await safe(p, D => { const x = axQ().find(e => e.id === D); x.tr = 1; x.rec.lostNotes = 2; axQSave(); }, D);
    await W(p2, 400);
    const after = await safe(p2, D => { const x = axQ().find(e => e.id === D); return x ? { tr: x.tr, ln: x.rec.lostNotes } : 'missing'; }, D);
    r = { own, twoSaw, sent, before, after };
  } finally {
    await safe(p, () => { if (window.__lsSet) Storage.prototype.setItem = window.__lsSet; AX_RUN = false; });
    if (p2) await p2.close();
    await clearQ(p);
  }
  const ok = !!r && r.own.x === true && r.own.y === true && r.twoSaw === false && r.sent === true
    && r.before.tr === false && r.after.tr === 1 && r.after.ln === 2;
  check(`${vn} A37 two tabs: a line the other tab never saw (this tab's storage full) is kept here when the other tab stores its queue, and sent; the other tab's "tried" mark and its lostNotes are copied to this tab's copy of the same record`, ok, r);
  return ok;
}
// A38 (round 8, review S1): the "tried" mark is stored before the send answers (a page closed during the send keeps it).
async function chkA38(p, vn) {
  await as(p, 'u_owner'); await clearQ(p);
  const id = 'ax_20990110_u_owner_customer_trS';
  const r = await safe(p, async ([id, rec]) => {
    while (AX_RUN) await new Promise(r => setTimeout(r, 30)); AX_RUN = true; axQAdd(id, rec);
    const od = db.doc.bind(db); db.doc = path => { const d = od(path); if (String(path) === 'accesslog/' + id) d.get = () => new Promise((_, rej) => { window.__rel = () => { const e = new Error('Failed to fetch (test)'); rej(e); }; }); return d; };
    AX_RUN = false; const run = axFlush(true);
    await new Promise(r => setTimeout(r, 150));
    const e = JSON.parse(localStorage.getItem('sr_accq') || '[]').find(x => x.id === id);
    if (window.__rel) window.__rel(); await run;
    // Round 9 (review C3): a second try of the same line (already marked) does not store the queue before the answer.
    window.__rel = null; let saves = 0; const si = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k) { if (k === 'sr_accq') saves++; return si.apply(this, arguments); };
    let again = -1;
    try { const run2 = axFlush(true); await new Promise(r => setTimeout(r, 150)); again = saves; if (window.__rel) window.__rel(); await run2; }
    finally { Storage.prototype.setItem = si; db.doc = od; }
    return { stored: !!e, tr: e ? e.tr : null, again };
  }, [id, A3X_REC('trS')]);
  await clearQ(p);
  const ok = !!r && r.stored === true && r.tr === 1 && r.again === 0;
  check(`${vn} A38 the "tried" mark is stored before the send answers; a second try of a marked line does not store the queue again before the answer`, ok, r);
  return ok;
}
// Round 9 (review round 8, M1 / C1): helpers for the three-tab / reload races. The main page (p) is kept out of them (its
// handler is off), so only the extra tabs hold the lines. hold(q): the tab records its queue events instead of handling them
// (it is "slow"); release(q): it handles them now, in order.
const A39_ID = t => 'ax_20990111_u_owner_customer_' + t;
const tabAdd = (q, t) => safe(q, ([id, rec]) => { const hb = AX_BOOTED; AX_BOOTED = true; axQAdd(id, rec); AX_BOOTED = hb; }, [A39_ID(t), A3X_REC(t)]);
const hold = q => safe(q, () => { window.__held = []; window.__hold = ev => { if (ev.key === 'sr_accq') window.__held.push({ key: ev.key, oldValue: ev.oldValue, newValue: ev.newValue }); };
  window.addEventListener('storage', window.__hold, true); AX_BOOTED = false; });
const release = q => safe(q, () => { window.removeEventListener('storage', window.__hold, true); AX_BOOTED = true; const h = window.__held || []; window.__held = []; h.forEach(e => window.dispatchEvent(new StorageEvent('storage', e))); });
const where = (qs, ids) => Promise.all(qs.map(q => safe(q, ids => { const st = localStorage.getItem('sr_accq') || ''; const r = {}; ids.forEach(id => { r[id.slice(-3)] = (axQ().some(e => e.id === id) ? 'q' : '') + (st.includes(id) ? 's' : ''); }); return r; }, ids)));
const sentIn = async (qs, id) => { for (const q of qs) if ((await ax(q)).some(x => x.id === id)) return true; return false; };
const mainOff = p => safe(p, async () => { while (AX_RUN) await new Promise(r => setTimeout(r, 30)); AX_RUN = true; AX_BOOTED = false; });
const mainOn = async p => { await safe(p, () => { AX_BOOTED = true; AX_RUN = false; }); await clearQ(p); };
const flushAll = async qs => { for (const q of qs) { await safe(q, () => { AX_RUN = false; }); await flush(q, 1); await W(q, 300); } };
// A39: three tabs. A logs L, B merges it and logs B2; C is slow: it stores its own line C1 before it has handled A's and B's
// events, then handles them late; then A writes again. L and B2 must stay in a tab, and every line is finally sent.
async function chkA39(p, vn, ctx) {
  await as(p, 'u_owner'); await clearQ(p); await mainOff(p);
  let r = null; const tabs = [];
  try {
    const A = await page2(ctx, true), B = await page2(ctx, true), C = await page2(ctx, true); tabs.push(A, B, C);
    await hold(C);
    await tabAdd(A, 't3L'); await W(A, 400);
    await tabAdd(B, 't3B'); await W(A, 400);
    await tabAdd(C, 't3C'); await W(A, 400);
    await release(C); await W(C, 400);
    await tabAdd(A, 't3A'); await W(A, 500);
    const ids = ['t3L', 't3B', 't3C', 't3A'].map(A39_ID);
    const mid = await where(tabs, ids);
    await flushAll(tabs);
    const sent = {}; for (const id of ids) sent[id.slice(-3)] = await sentIn(tabs, id);
    const left = await where(tabs, ids);
    r = { mid, sent, left };
  } finally { for (const q of tabs) await q.close(); await mainOn(p); }
  const live = k => r.mid.some(x => x[k].includes('q'));
  const ok = !!r && live('t3L') && live('t3B') && Object.values(r.sent).every(Boolean);
  check(`${vn} A39 three tabs (a slow tab stores its queue before it handles the others' events): lines L and B2 stay in a tab, and every line is finally sent (a second send is allowed, a lost line is not)`, ok, r);
  return ok;
}
// A40: two tabs + reload. A logs L and reloads at once; B is slow (still holds that event); new A boots and reads [L]; B stores
// its own line B1, then handles the late event; new A writes again. L must stay in a tab and be sent.
async function chkA40(p, vn, ctx) {
  await as(p, 'u_owner'); await clearQ(p); await mainOff(p);
  let r = null; const tabs = [];
  try {
    const A = await page2(ctx, true), B = await page2(ctx, true); tabs.push(A, B);
    await hold(B);
    await tabAdd(A, 'rlL'); await W(A, 150);
    await A.close(); tabs.shift();
    const A2 = await page2(ctx, true); tabs.push(A2);
    await tabAdd(B, 'rlB'); await W(B, 400);
    await release(B); await W(B, 400);
    await tabAdd(A2, 'rlA'); await W(A2, 500);
    const ids = ['rlL', 'rlB', 'rlA'].map(A39_ID);
    const mid = await where(tabs, ids);
    await flushAll(tabs);
    const sent = {}; for (const id of ids) sent[id.slice(-3)] = await sentIn(tabs, id);
    r = { mid, sent };
  } finally { for (const q of tabs) await q.close(); await mainOn(p); }
  const ok = !!r && r.mid.some(x => x.rlL.includes('q')) && Object.values(r.sent).every(Boolean);
  check(`${vn} A40 two tabs + reload (the reloaded tab reads line L at boot, the other tab is slow): L stays in a tab and every line is finally sent`, ok, r);
  return ok;
}
// A41: (1) tab B sends a line that tab A made (B's merge gave the same text as storage: no queue event for A, review C2):
// A drops it, from the gone list. (2) Tabs A and B each send a line; a tab that boots later with a stale stored queue holding
// both lines drops both (each tab merged the stored gone list before writing it, no tab overwrote the other's entry).
async function chkA41(p, vn, ctx) {
  await as(p, 'u_owner'); await clearQ(p); await mainOff(p);
  let r = null; const tabs = [];
  try {
    const A = await page2(ctx, true), B = await page2(ctx, true); tabs.push(A, B);
    const G = A39_ID('g1G'), X = A39_ID('g1X'), Y = A39_ID('g1Y');
    await tabAdd(A, 'g1G'); await W(B, 400);
    const bHas = await safe(B, G => axQ().some(e => e.id === G), G);
    await safe(B, () => { AX_RUN = false; }); await flush(B, 1); await W(A, 400);
    const sentB = (await ax(B)).some(x => x.id === G);
    const a1 = await safe(A, G => ({ q: axQ().some(e => e.id === G), gone: AX_GONE.has(G) }), G);
    // (2) A sends X, B sends Y (each only in its own queue: the other tab's handler is off while it is made).
    await safe(B, async () => { while (AX_RUN) await new Promise(r => setTimeout(r, 30)); AX_RUN = true; AX_BOOTED = false; });
    await tabAdd(A, 'g1X'); await W(A, 300);
    await safe(B, () => { AX_BOOTED = true; });
    await safe(A, () => { AX_BOOTED = false; }); /* A's sender is held (noSend) */
    await tabAdd(B, 'g1Y'); await W(B, 300);
    await safe(A, () => { AX_BOOTED = true; AX_RUN = false; }); await flush(A, 1);
    await safe(B, () => { AX_RUN = false; }); await flush(B, 1); await W(B, 300);
    const stored = await safe(A, () => JSON.parse(localStorage.getItem('sr_accq_gone') || '[]').map(g => g.id));
    // A stale copy of the queue (both lines) is in storage when a new tab boots.
    await safe(A, ([X, Y, rx, ry]) => { localStorage.setItem('sr_accq', JSON.stringify([{ id: X, rec: rx, m: mode, c: 1 }, { id: Y, rec: ry, m: mode, c: 2 }])); }, [X, Y, A3X_REC('g1X'), A3X_REC('g1Y')]);
    const D = await page2(ctx, true); tabs.push(D);
    const d = await safe(D, ([X, Y]) => ({ x: axQ().some(e => e.id === X), y: axQ().some(e => e.id === Y) }), [X, Y]);
    r = { bHas, sentB, a1, stored: { x: stored.includes(X), y: stored.includes(Y), g: stored.includes(G) }, d };
  } finally { for (const q of tabs) await q.close(); await mainOn(p); }
  const ok = !!r && r.bHas === true && r.sentB === true && r.a1.q === false && r.a1.gone === true
    && r.stored.x && r.stored.y && r.stored.g && r.d.x === false && r.d.y === false;
  check(`${vn} A41 a line another tab sent leaves this tab (gone list, also with no queue event); both tabs' sent lines are in the stored gone list and a tab that boots later with a stale queue drops both`, ok, r);
  return ok;
}

// A42 (round 10, review round 9 W1): storage full for "sr_accq" only ("sr_accq_gone" still fits). A removed line's gone entry is
// written only after the queue without it was stored, so a line whose "dropped"/"full" record could not be stored is never
// removed elsewhere: (1) one tab drops X (5 refusals), reload: X (or its record) is still there and is sent; (2) the cap
// removes the first-made line F, reload: F (or its "full" record) is still there and is sent; (3) two tabs, B drops X with its
// queue not storable and closes: A keeps X and sends it.
const A42_FULL = q => safe(q, () => { window.__lsSet = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) { if (k === 'sr_accq') throw new DOMException('full (test)', 'QuotaExceededError'); return window.__lsSet.call(this, k, v); }; });
const A42_DROP = (q, X) => safe(q, X => { const e = axQ().find(x => x.id === X); axDrop(e); }, X);
const A42_HAS = (q, id) => safe(q, id => { const d = 'ax_drop_u_owner_' + id.slice(3), st = localStorage.getItem('sr_accq_gone') || '';
  return { line: axQ().some(e => e.id === id), rec: axQ().some(e => e.id === d), gone: st.includes(id) }; }, id);
const A42_SEND = async (q, id) => { await safe(q, id => { const d = 'ax_drop_u_owner_' + id.slice(3); axQ().forEach(e => { if (e.id !== id && e.id !== d) e.nt = Date.now() + 30000; }); AX_RUN = false; }, id);
  await flush(q, 1); const on = await ax(q); return on.some(x => x.id === id || x.id === 'ax_drop_u_owner_' + id.slice(3)); };
async function chkA42(p, vn, ctx) {
  await as(p, 'u_owner'); await clearQ(p); await mainOff(p);
  let r = {}; const tabs = [];
  const X = A39_ID('q1X'), F = A39_ID('q2F000'), X3 = A39_ID('q3X');
  const clearSt = () => safe(p, () => localStorage.setItem('sr_accq', '[]')); /* p is held (mainOff): clearQ would wait */
  try {
    // (1) drop + reload
    const A = await page2(ctx, true); tabs.push(A);
    await tabAdd(A, 'q1X'); await A42_FULL(A); await A42_DROP(A, X);
    r.d1mem = await A42_HAS(A, X);
    await A.close(); tabs.splice(tabs.indexOf(A), 1);
    const A2 = await page2(ctx, true); tabs.push(A2);
    r.d1 = await A42_HAS(A2, X); r.d1sent = await A42_SEND(A2, X);
    await A2.close(); tabs.splice(tabs.indexOf(A2), 1); await clearSt();
    // (2) cap + reload: 300 stored lines (F made first), then one more while the queue cannot be stored
    const C = await page2(ctx, true); tabs.push(C);
    await safe(C, ([F, recF]) => { const q = axQ(); q.push({ id: F, rec: recF, m: mode, c: axStamp() });
      for (let i = 1; i < 300; i++) { const t = 'q2F' + String(i).padStart(3, '0'), rec = JSON.parse(JSON.stringify(recF)); rec.customerId = t; q.push({ id: F.slice(0, -6) + t, rec, m: mode, c: axStamp() }); }
      axQSave(); }, [F, A3X_REC('q2F000')]);
    await A42_FULL(C); await tabAdd(C, 'q2NEW');
    r.c1mem = await A42_HAS(C, F);
    await C.close(); tabs.splice(tabs.indexOf(C), 1);
    const C2 = await page2(ctx, true); tabs.push(C2);
    r.c1 = await A42_HAS(C2, F); r.c1sent = await A42_SEND(C2, F);
    await C2.close(); tabs.splice(tabs.indexOf(C2), 1); await clearSt();
    // (3) two tabs: B drops X (its queue not storable) and closes
    const TA = await page2(ctx, true), TB = await page2(ctx, true); tabs.push(TA, TB);
    await tabAdd(TA, 'q3X'); await W(TB, 400);
    r.d2b = await A42_HAS(TB, X3);
    await A42_FULL(TB); await A42_DROP(TB, X3); await W(TA, 400);
    await TB.close(); tabs.splice(tabs.indexOf(TB), 1); await W(TA, 200);
    r.d2 = await A42_HAS(TA, X3); r.d2sent = await A42_SEND(TA, X3);
  } finally { for (const q of tabs) await q.close(); await mainOn(p); }
  const kept = o => !!o && (o.line || o.rec);
  const ok = r.d1mem && r.d1mem.rec === true && r.d1mem.gone === false && kept(r.d1) && r.d1sent === true
    && r.c1mem && r.c1mem.rec === true && r.c1mem.gone === false && kept(r.c1) && r.c1sent === true
    && r.d2b && r.d2b.line === true && kept(r.d2) && r.d2sent === true;
  check(`${vn} A42 storage full for the queue only: a line dropped (5 refusals) or removed by the cap whose queue could not be stored is not written to the gone list; after a reload (or when the other tab closes) the line is still there and is sent`, ok, r);
  return ok;
}
// A43 (round 10, review round 9 W2): capping 600 lines writes the gone list once (one write per queue save, not one per cap step).
async function chkA43(p, vn) {
  await as(p, 'u_owner'); await clearQ(p);
  const r = await safe(p, async rec => {
    while (AX_RUN) await new Promise(r => setTimeout(r, 30)); AX_RUN = true;
    const q = axQ(), first = 'ax_20990112_u_owner_customer_wc000';
    for (let i = 0; i < 600; i++) { const t = 'wc' + String(i).padStart(3, '0'), x = JSON.parse(JSON.stringify(rec)); x.customerId = t; q.push({ id: 'ax_20990112_u_owner_customer_' + t, rec: x, m: mode, c: axStamp() }); }
    let gw = 0, qw = 0; const si = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k) { if (k === 'sr_accq_gone') gw++; if (k === 'sr_accq') qw++; return si.apply(this, arguments); };
    const t0 = performance.now();
    try { axCap(q); axQSave(); } finally { Storage.prototype.setItem = si; }
    const ms = Math.round(performance.now() - t0);
    const gone = localStorage.getItem('sr_accq_gone') || '';
    return { gw, qw, ms, n: axQ().length, firstGone: gone.includes(first) };
  }, A3X_REC('wc'));
  await safe(p, () => { AX_RUN = false; }); await clearQ(p);
  const ok = !!r && r.gw === 1 && r.qw === 1 && r.firstGone === true && r.n <= 350;
  check(`${vn} A43 capping 600 lines writes the gone list once (after the one queue save), not once per removed line`, ok, r);
  return ok;
}

// A27 (round 3 S5): a next-try time more than 60 s ahead (the phone clock was moved back) counts as due; one 20 s ahead waits.
async function chkA27(p, vn) {
  await as(p, 'u_owner'); await clearQ(p);
  const r = await safe(p, async () => {
    AX_RUN = true; const n = Date.now();
    const rec = c => ({ at: new Date(n).toISOString(), day: '2099-01-02', byId: 'u_owner', by: 'Dana Whitfield', role: 'owner', kind: 'customer', view: 'full', customerId: c, jobId: null, projectId: null, teamId: null, what: null, n: null, v: 1 });
    const q = axQ();
    q.push({ id: 'ax_20990102_u_owner_customer_far', rec: rec('c1'), m: mode, c: n, nt: n + 600000, t: 1 });
    q.push({ id: 'ax_20990102_u_owner_customer_near', rec: rec('c2'), m: mode, c: n + 1, nt: n + 20000, t: 1 });
    AX_RUN = false; await axFlush(true);
    const on = (await db.collection('accesslog').get()).docs.map(d => d.id);
    const out = { far: on.includes('ax_20990102_u_owner_customer_far'), near: on.includes('ax_20990102_u_owner_customer_near') };
    axQ().forEach(e => AX_GONE.add(e.id)); axQ().splice(0); axQSave(); return out; });
  const ok = r.far === true && r.near === false;
  check(`${vn} A27 next try 10 min ahead (clock moved back) -> tried now and sent; 20 s ahead -> still waits`, ok, r);
  return ok;
}
// Opens a page in a new context of the same browser with an init script and (optionally) a changed page.
async function bootPage(p, init, html) {
  const ctx = await p.context().browser().newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(init);
  const q = await ctx.newPage(); const log = [];
  q.on('pageerror', e => log.push('pageerror: ' + e.message));
  await q.route('**/*', r => { const u = r.request().url(); if (u.startsWith('http://sr.test')) return r.fulfill({ status: 200, contentType: 'text/html', body: html || CUR_HTML || BASE }); if (/qrcode\.min\.js/.test(u)) return r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }); return r.abort(); });
  await q.goto('http://sr.test/', { waitUntil: 'load' }); await W(q, 2000);
  return { ctx, q, log };
}
// A24 (round 3, S2): a live boot whose data cannot load falls back to the example data (preview): the preview lines stay
// (sent to the example database), the live line stays queued (never sent to the example data).
async function chkA24(p, vn) {
  const { ctx, q, log } = await bootPage(p, () => {
    const rec = c => ({ at: '2099-01-01T00:00:00.000Z', day: '2099-01-01', byId: 'u_owner', by: 'Dana Whitfield', role: 'owner', kind: 'customer', view: 'full', customerId: c, jobId: null, projectId: null, teamId: null, what: null, n: null, v: 1 });
    if (!sessionStorage.getItem('__a24')) { sessionStorage.setItem('__a24', '1');
      localStorage.setItem('sr_accq', JSON.stringify([{ id: 'ax_20990101_u_owner_customer_c1', rec: rec('c1'), m: 'preview' }, { id: 'ax_20990101_u_owner_customer_c2', rec: rec('c2'), m: 'live' }]));
      localStorage.setItem('sr_user', 'u_owner'); localStorage.setItem('sr_role', 'owner'); }
    const broken = () => { throw new Error('live database not reachable (test)'); };
    window.claude = { use: async n => { if (n !== 'db') throw new Error('not in this test: ' + n); return { collection: broken, doc: broken }; } };
  });
  const a24 = await safe(q, async () => { const on = (await db.collection('accesslog').get()).docs.map(d => d.id);
    return { mode, fb: PREVIEW_FALLBACK, booted: AX_BOOTED, mem: axQ().map(e => e.id + ':' + e.m), pvSent: on.includes('ax_20990101_u_owner_customer_c1'), liveSent: on.includes('ax_20990101_u_owner_customer_c2') }; });
  await ctx.close();
  const ok = a24.mode === 'preview' && a24.fb === true && a24.booted === true && a24.pvSent === true && a24.liveSent === false && a24.mem.includes('ax_20990101_u_owner_customer_c2:live') && !log.length;
  check(`${vn} A24 live boot that falls back to the example data: the preview line is kept (sent to the example database), the live line stays queued and is not sent`, ok, { a24, log: log.slice(0, 3) });
  return ok;
}
// A28 (round 3 S6 / round 4 item 8): the example data throws while it is made -> the access log still starts (AX_BOOTED), on
// the plain preview path and on the live fall-back path; the error is not hidden (boot still stops with it).
async function chkA28(p, vn) {
  const html = BASE.replace('async function seedPreview(){', 'async function seedPreview(){ if (window.__seedThrow) throw new Error("seed failed (test)");');
  const out = {};
  for (const path of ['preview', 'fallback']) {
    const { ctx, q, log } = await bootPage(p, path === 'preview' ? () => { window.__seedThrow = true; }
      : () => { window.__seedThrow = true; const broken = () => { throw new Error('live database not reachable (test)'); }; window.claude = { use: async n => { if (n !== 'db') throw new Error('x'); return { collection: broken, doc: broken }; } }; }, html);
    out[path] = { booted: await safe(q, () => AX_BOOTED), mode: await safe(q, () => mode), errShown: log.some(l => /seed failed \(test\)/.test(l)) };
    await ctx.close();
  }
  const ok = html !== BASE && out.preview.booted === true && out.preview.errShown && out.fallback.booted === true && out.fallback.errShown;
  check(`${vn} A28 the example data throws while it is made (plain preview and live fall-back): the access log still starts; the error is still reported`, ok, out);
  return ok;
}
// For the mutation run: make a customer, a job and an export line first, then check the ids.
async function chkA20x(p, vn) {
  await as(p, 'u_owner'); await safe(p, () => openCustomer('c1')); await W(p, 300); await safe(p, () => openJob('j2')); await W(p, 300);
  await safe(p, () => { downloadsApi = { save: async o => {} }; go('archive'); }); await W(p, 300); await safe(p, () => document.querySelector('#main #csv').click()); await W(p, 600);
  return chkA20(p, vn);
}
// A20 (round 2, finding 3): every access-log id carries the writer's own user id (once-per-day lines, exports, dropped records),
// so the server's get rule can allow a non-owner to read only their own ids.
async function chkA20(p, vn) {
  const recs = await ax(p);
  const bad = recs.filter(r => { const by = r.byId; if (!by) return true;
    const re = new RegExp('^ax_(exp_|drop_)?(\\d{8}_)?' + by.replace(/[^\w-]/g, '') + '_'); return !re.test(r.id); }).map(r => r.id + ' by ' + r.byId);
  recs.filter(r => r.kind === 'export').forEach(r => { if (!new RegExp('^ax_exp_' + r.byId + '_[a-z0-9]{8}$').test(r.id)) bad.push('export id ' + r.id); });
  const kinds = [...new Set(recs.map(r => r.kind))].sort();
  const ok = recs.length > 0 && bad.length === 0 && kinds.includes('export') && kinds.includes('customer') && kinds.includes('job');
  check(`${vn} A20 every access-log id carries the writer's user id (ax_<day>_<uid>_…, ax_exp_<uid>_<8 a-z0-9>, ax_drop_<uid>_…): ${recs.length} records, kinds ${kinds.join('/')}`, ok, { bad: bad.slice(0, 5), kinds });
  return ok;
}

// The removal guesses of rounds 7 and 8 (review round 8, M1), put back on top of the gone list for M55-M57.
const R7_HEAD = ' /* removed in that same write (round 10) */\n'; /* round 10: the guess goes after the carried gone ids */
const R7_FROM = R7_HEAD + '  const mine = new Map(';
const R7_TO = seen => R7_HEAD + '  { let old = []; try{ old = JSON.parse(ev.oldValue||"[]"); }catch(e){ old = []; } const SEEN = window.__AXS = window.__AXS || new Set(); const kept = new Set(a.filter(axQOk).map(e=>e.id));\n'
  + '    if (Array.isArray(old)) old.filter(axQOk).forEach(e=>{ if (kept.has(e.id) || e.id===AX_SENDING' + (seen ? ' || !SEEN.has(e.id)' : '') + ') return; AX_GONE.add(e.id); SEEN.delete(e.id); const k = AX_Q.findIndex(x=>x.id===e.id); if (k>=0) AX_Q.splice(k, 1); });\n'
  + '    kept.forEach(id=>SEEN.add(id)); }\n  const mine = new Map(';
const R8_BOOT = 'axGoneApply(axGoneStored()); AX_LOST = axLostStored();', R8_BOOT_TO = 'axGoneApply(axGoneStored()); window.__AXS = new Set(AX_Q.map(e=>e.id)); AX_LOST = axLostStored();';
const MUTS = [
  ['M1 remove pointer-events:none from #wm -> W2 fails', '#wm{position:fixed; inset:0; z-index:130; pointer-events:none;', '#wm{position:fixed; inset:0; z-index:130;', chkW2],
  ['M2 remove aria-hidden from #wm -> W1 fails', '<div id="wm" aria-hidden="true" data-off data-nobody></div>', '<div id="wm" data-off data-nobody></div>', chkW1],
  ['M3 record id without the day -> A1 fails', 'const id = once ? `ax_${axDay().replace(/-/g,"")}_${u.id}_', 'const id = once ? `ax_${u.id}_', chkA1],
  ['M4 job hook above the scope checks -> A2 fails', '  if (!j){ S.view.jobId = null; return renderDashboard(); }\n  if (isField() && j.technicianId!==S.userId', '  if (!j){ S.view.jobId = null; return renderDashboard(); }\n  axJob(j, custView(j));\n  if (isField() && j.technicianId!==S.userId', chkA2],
  ['M5 skip the read-first check -> A4 fails', '  const chk = await createCheck(path);\n  if (chk.state==="yes") return "ok";\n  if (chk.state!=="no") return axFailKind(chk.error);\n  try{ await writeLimit(db.doc(path).set(rec));', '  try{ await writeLimit(db.doc(path).set(rec));', chkA4],
  ['M7 flush stops at the first failure -> A10 fails', '      failed = true;\n      if (r==="hard" || r==="other"){', '      failed = true; break;\n      if (r==="hard" || r==="other"){', chkA10],
  ['M8 no "dropped" record after 5 refusals -> A10 fails', '  if (d){ AX_Q.push(d); AX_DONE.add(d.id); axCap(AX_Q); }\n', '', chkA10],
  ['M9 the notice as a normal success toast (removes earlier error toasts, no close button) -> A12 fails', 'toast(AX_NOTE, "info", 9000);', 'toast(AX_NOTE, "", 9000);', chkA12],
  ['M10 job hook above the team check -> A2 fails ("outside your teams" lock card logs)', "  /* Team privacy (A-3): a job outside this person's teams is not shown. */\n  if (!jobInScope(j))", "  axJob(j, custView(j));\n  /* Team privacy (A-3): a job outside this person's teams is not shown. */\n  if (!jobInScope(j))", chkA2],
  ['M11 Archive CSV calls .then on downloadFile() directly (the CI r39e crash) -> A17 fails', 'Promise.resolve(downloadFile(`saferoutine-archive-${new Date().toISOString().slice(0,10)}.csv`, toCSV(rows))).then(', 'downloadFile(`saferoutine-archive-${new Date().toISOString().slice(0,10)}.csv`, toCSV(rows)).then(', chkA17],
  ['M12 forced passes ignore the next-try time (count every forced retry) -> A18 fails', '!tried.has(x.id) && due(x)', '!tried.has(x.id)', chkA18],
  ['M13 a failed line is not moved to the end (3 lines with no answer at the head block the rest every pass) -> A19 fails', 'const q = axQ(), k = q.indexOf(e); if (k>=0){ q.splice(k, 1); q.push(e); }', '', chkA19],
  ['M16 a refusal with no known code is not counted or spaced (round-2 behaviour) -> A21 fails', 'if (r==="hard" || r==="other"){', 'if (r==="hard"){', chkA21],
  ['M17 the storage merge reads storage again instead of the event value -> A23 fails', 'try{ a = JSON.parse(ev.newValue||"[]"); }catch(e){ a = []; }', 'a = axQStored();', chkA23],
  ['M18 trimming may drop a toast with an action button (Undo) -> A25 fails', 'const ok = rest.filter(x=>!isInfoToast(x) && !hasToastAction(x)), plain', 'const ok = rest.filter(x=>!isInfoToast(x)), plain', chkA25],
  ['M14 the too-many-toasts trimming may drop the notice -> A12 fails', 'const ok = rest.filter(x=>!isInfoToast(x) && !hasToastAction(x)), plain', 'const ok = rest.filter(x=>!hasToastAction(x)), plain', chkA12],
  ['M15 export ids without the writer id (uid("ax")) -> A20 fails', '`ax_exp_${u.id}_${axRnd8()}`', 'uid("ax")', chkA20x],
  ['M19 an expired sign-in ("auth") counted like an unknown refusal -> A26 fails', 'if (k==="network" || k==="auth") return "net";', 'if (k==="network") return "net";', chkA26],
  ['M20 a temporary server answer in the message not recognized -> A26 fails', 'return temp ? "net" : "other";', 'return "other";', chkA26],
  ['M24 a refused "dropped" record is counted and dropped like a line (round-4 behaviour) -> A30 fails', 'if (!(e.rec && e.rec.kind==="dropped")){', 'if (true){', chkA30],
  ['M25 the same, checked by A10 (refused "dropped" record never dropped) -> A10 fails', 'if (!(e.rec && e.rec.kind==="dropped")){', 'if (true){', chkA10],
  ['M26 the round-4 broad message pattern (any 5xx number, any "unavailable") -> A29 fails', String.raw`/\b(?:HTTP(?:\/[\d.]+)?(?: error)?|status(?: ?code)?)["' :=]*(?:5\d\d|429)\b|\bcode["']?\s*[:=]\s*["']?(?:5\d\d|429)\b|`, String.raw`/\b(?:5\d\d|429)\b|unavailable|`, chkA29],
  ['M27 no HTTP-number / code-field pattern -> A26 fails (HTTP 503, HTTP/1.1 500, status: 502, code=429, HTTP error 503, statusCode: 503, {"status":503}, {"code":503} ...)', String.raw`/\b(?:HTTP(?:\/[\d.]+)?(?: error)?|status(?: ?code)?)["' :=]*(?:5\d\d|429)\b|\bcode["']?\s*[:=]\s*["']?(?:5\d\d|429)\b|too many requests|`, '/too many requests|', chkA26],
  ['M28 no "too many requests" -> A26 fails', '|too many requests|service (?:temporarily )?unavailable|', '|service (?:temporarily )?unavailable|', chkA26],
  ['M29 no "service (temporarily) unavailable" -> A26 fails', '|too many requests|service (?:temporarily )?unavailable|', '|too many requests|', chkA26],
  ['M30 no capital code words (UNAVAILABLE, RESOURCE_EXHAUSTED, DEADLINE_EXCEEDED) -> A26 fails', 'temp = AX_TEMP_RX.test(m) || AX_TEMP_CODE_RX.test(m);', 'temp = AX_TEMP_RX.test(m);', chkA26],
  ['M31 resource / deadline words only with "-" (round 5) -> A26 fails (resource exhausted, Deadline exceeded)', String.raw`|\bresource[-_ ]exhausted\b|\bdeadline[-_ ]exceeded\b/i;`, String.raw`|\bresource-exhausted\b|\bdeadline-exceeded\b/i;`, chkA26],
  ['M35 no new temporary phrases (bad gateway, internal server error, currently unavailable, quota exceeded ...) -> A26 fails', '|currently unavailable|bad gateway|internal server error|gateway time-?out|quota exceeded|', '|', chkA26],
  ['M36 "code" before any number counts (round-5 pattern, review W3) -> A29 fails (exit code 500, zip code 512)', String.raw`|\bcode["']?\s*[:=]\s*["']?(?:5\d\d|429)\b|`, String.raw`|\bcode[ :=]*(?:5\d\d|429)\b|`, chkA29],
  ['M32 the code "unknown" treated as temporary (writeFailKind as is) -> A29 fails', 'if (fsCode(e)==="unknown" && !isOffline() && !e?.srTimeout && !e?.srUnsure && !temp && !NET_RX.test(m)) return "other";', '', chkA29],
  ['M37 code "unknown" is "other" even when offline (round 5) -> A34 fails', 'if (fsCode(e)==="unknown" && !isOffline() && ', 'if (fsCode(e)==="unknown" && ', chkA34],
  ['M38 code "unknown" is "other" even with a temporary message (round 5) -> A26 fails', ' && !temp && !NET_RX.test(m)) return "other";', ') return "other";', chkA26],
  ['M39 a "dropped" record lost at the cap is not counted -> A33 fails', 'else axLostAdd(x.m, 1);', 'else {}', chkA33],
  ['M40 the warning is not shown -> A33 fails', '  AX_WARNED.add(S.userId);\n  toast(S.role==="owner" || S.role==="solo" ? t : AX_WARN_OTHER, "info", 15000);', '  AX_WARNED.add(S.userId);', chkA33],
  ['M41 an accepted carrier resets the count to 0 (not lowered by what it carried) -> A33 fails', 'axLostAdd(e.m, -n);', 'axLostAdd(e.m, -Infinity);', chkA33],
  ['M42 the warning hidden for technicians and office (owner only, round 6) -> A33 fails', 'if (!S.userId || !me() || AX_WARNED.has(S.userId)) return;', 'if (!S.userId || !me() || AX_WARNED.has(S.userId) || S.role!=="owner") return;', chkA33],
  ['M44 a new carrier gets the whole count (what tried carriers hold not taken off, review W1) -> A33 fails', 'const n = axLostN(AX_LOST, m) - held;', 'const n = axLostN(AX_LOST, m);', chkA33],
  ['M45 the cause is not named (round-6 text for every case) -> A33 fails', '${stuck ? "The server refused them — check the server rules." : "Check the connection."}', 'Check the connection or the server rules.', chkA33],
  ['M46 technicians and office get the owner text -> A33 fails', 'toast(S.role==="owner" || S.role==="solo" ? t : AX_WARN_OTHER, "info", 15000);', 'toast(t, "info", 15000);', chkA33],
  ['M51 the warning once per page load, not per person (round 7) -> A33 fails', 'if (!S.userId || !me() || AX_WARNED.has(S.userId)) return;', 'if (!S.userId || !me() || AX_WARNED.size) return;', chkA33],
  ['M52 a Solo user gets "Please tell the owner" (round 7) -> A33 fails', 'toast(S.role==="owner" || S.role==="solo" ? t : AX_WARN_OTHER', 'toast(S.role==="owner" ? t : AX_WARN_OTHER', chkA33],
  ['M47 the cap\'s removals are not written to the gone list (the other tab removes and counts the same record again, review W2) -> A35 fails', 'AX_GONE.add(x.id); AX_GONE_PEND.push({id:x.id, m:x.m});', 'AX_GONE.add(x.id);', chkA35],
  /* M49, M50 retired (round 9): they changed the round-8 AX_SEEN code, which is gone. M55-M57 put the old guessing back. */
  ['M53 the other tab\'s "tried" mark and lostNotes are not copied (review W2) -> A37 fails', 'if (e.tr && !x.tr && x.rec){', 'if (false){', chkA37],
  ['M54 the "tried" mark is stored only after the answer (review S1) -> A38 fails', '        e.tr = 1; axQSave(); /* stored before the send', '        e.tr = 1; /* stored before the send', chkA38],
  ['M55 round-7 removal guess put back (old value vs new value, no guard) -> A40 fails', [[R7_FROM, R7_TO(false)]], null, chkA40],
  ['M56 round-8 removal guess put back (with the AX_SEEN guard) -> A39 fails (three tabs)', [[R7_FROM, R7_TO(true)], [R8_BOOT, R8_BOOT_TO]], null, chkA39],
  ['M57 round-8 removal guess put back (with the AX_SEEN guard) -> A40 fails (reload)', [[R7_FROM, R7_TO(true)], [R8_BOOT, R8_BOOT_TO]], null, chkA40],
  ['M58 a sent line is not written to the gone list -> A41 fails', 'if (x) AX_GONE_PEND.push({id, m:x.m}); ', '', chkA41],
  ['M59 the gone list is overwritten (not read and merged first) -> A41 fails', 'all = new Map(axGoneStored().map(g=>[g.id, g]));', 'all = new Map();', chkA41],
  ['M60 the queue is stored on every try, not only when the mark is new (review C3 reverted) -> A38 fails', '      if (!e.tr){ /* tried once', '      if (true){ /* tried once', chkA38],
  ['M61 gone entries written before (regardless of) the queue save (round 9 order, review W1) -> A42 fails', 'const pend = AX_GONE_PEND.slice(); /* round 10', 'const pend = AX_GONE_PEND.slice(); axGoneAdd(pend); /* round 10', chkA42],
  ['M62 the cap writes the gone list on every step (review W2) -> A43 fails', 'AX_GONE.add(x.id); AX_GONE_PEND.push({id:x.id, m:x.m});', 'AX_GONE.add(x.id); axGoneAdd([{id:x.id, m:x.m}]);', chkA43],
  ['M63 the ids removed in a queue write are not applied from that write (only from the later gone-list event) -> A35 fails (the cap counts the record again)', 'if (cg) axGoneApply(cg.gone.filter(axGoneIdOk));', '', chkA35],
  ['M48 another tab\'s count does not update the waiting carrier -> A35 fails', 'if (AX_Q!==null && axLostAttach(AX_Q, mode)) axQSave();', '', chkA35],
  ['M43 a refused "dropped" record never marked (no 10-minute warning) -> A33 fails', 'if (e.rec && e.rec.kind==="dropped" && !Number.isFinite(e.r0)) e.r0 = Date.now();', '', chkA33],
  ['M33 the cap may drop the line being sent (no AX_SENDING filter) -> A31 fails', 'const list = all.filter(e=>e.id!==AX_SENDING).length ? all.filter(e=>e.id!==AX_SENDING) : all;', 'const list = all;', chkA31],
  ['M34 live mode merges another tab\'s preview lines -> A32 fails', ' && !(mode==="live" && e.m!==mode)', '', chkA32],
  ['M21 a next-try time far ahead is not treated as due -> A27 fails', ' || x.nt > t0+2*AX_RETRY_MS;', ';', chkA27],
  ['M22 the cap drops the first line in queue order (not the first made) -> A22 fails', 'const x = list.reduce((a, b)=> axMade(b) < axMade(a) ? b : a);', 'const x = list[0];', chkA22],
  ['M23 preview lines are cleaned out in any mode (also after a fall-back) -> A24 fails', 'if (mode==="live" && AX_Q.some(e=>e.m==="preview"))', 'if (AX_Q.some(e=>e.m==="preview"))', chkA24],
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
    await safe(p, () => { db.doc = window.__origDoc; axQ().forEach(e => { e.nt = 0; }); /* 30 s later */ axFlush(true); }); await W(p, 400);
    const a5q = await safe(p, () => axQ().length);
    // A hanging read (no answer: the time-out path, WRITE_TIMEOUT 1500 here): also silent; the line stays queued, not counted as a refusal.
    await safe(p, () => { window.__origDoc = db.doc.bind(db); db.doc = path => { const r = window.__origDoc(path); if (String(path).startsWith('accesslog/')) r.get = () => new Promise(() => {}); return r; };
      window.__lw = JSON.stringify(LAST_WRITE); window.__nb = NET.bad; window.__t0 = [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent).join('|'); });
    const a5h = await safe(p, () => { const j = S.jobs.find(x => !isClosed(x) && jobInScope(x) && !axQ().some(e => e.rec.jobId === x.id) && !AX_DONE.has(`ax_${dKey(new Date()).replace(/-/g, '')}_${S.userId}_job_${x.id}`)); openJob(j.id); return j.id; }); await W(p, 2600);
    const a5b = await safe(p, id => { const e = axQ().find(x => x.rec.jobId === id); return { lw: JSON.stringify(LAST_WRITE) === window.__lw, nb: NET.bad === window.__nb, toasts: [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent).filter(t => !window.__t0.includes(t)), chip: !!document.querySelector('#netChip'), q: e ? 1 : 0, t: e ? (e.t || 0) : null, run: AX_RUN }; }, a5h);
    await safe(p, () => { db.doc = window.__origDoc; }); await safe(p, async () => { while (AX_RUN) await new Promise(r => setTimeout(r, 50)); await axFlush(true); });
    const a5hq = await safe(p, id => axQ().filter(e => e.rec.jobId === id).length, a5h), a5hd = (await ax(p)).filter(r => r.jobId === a5h && r.byId === 'u_acct').length;
    check(`${vn} A5 a refused access-log write: no toast, LAST_WRITE and NET.bad unchanged, no network chip; the line stays queued (sent later); a hanging read (time-out): the same, not counted as a refusal (tries 0), sent later once`,
      a5.lw && a5.nb && a5.toasts.length === 0 && !a5.chip && a5.q === 1 && a5q === 0 && a5b.lw && a5b.nb && a5b.toasts.length === 0 && !a5b.chip && a5b.q === 1 && a5b.t === 0 && a5hq === 0 && a5hd === 1, { a5, a5q, a5b, a5hq, a5hd });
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
    // A13 (review S6): "Who opened this customer" filters; opening Access log again from the menu clears that filter.
    await as(p, 'u_owner'); await safe(p, () => openCustomer('c1')); await W(p, 200);
    await safe(p, () => document.querySelector('#main #axWho').click()); await W(p, 400);
    const a13a = await safe(p, () => ({ f: S.ui.axF.customer, sel: document.querySelector('#axC')?.value }));
    await safe(p, () => { const b = [...document.querySelectorAll('#side .navlist button')].find(x => x.textContent.trim() === 'Access log' && x.offsetParent); if (b) b.click(); else go('access'); }); await W(p, 400);
    const a13b = await safe(p, () => ({ f: S.ui.axF.customer, sel: document.querySelector('#axC')?.value, rows: document.querySelectorAll('#main [data-axrow]').length }));
    const a13all = (await ax(p)).length;
    check(`${vn} A13 "Who opened this customer" -> filtered to c1; Access log from the menu again -> no customer filter, all lines`, a13a.f === 'c1' && a13a.sel === 'c1' && a13b.f === '' && a13b.sel === '' && a13b.rows === a13all, { a13a, a13b, a13all });
    // A14 (review S7): under 1000 lines -> no hint; 1000 lines came back -> "Showing the newest 1000 records."
    const a14a = await safe(p, () => document.querySelector('#main #cnt')?.textContent || '');
    await safe(p, () => { window.__oc = db.collection.bind(db); db.collection = n => n !== 'accesslog' ? window.__oc(n) : { orderBy: () => ({ limit: k => ({ get: async () => ({ docs: Array.from({ length: k }, (_, i) => ({ id: 'ax_t' + i, data: () => ({ at: new Date(Date.now() - i * 60000).toISOString(), day: dKey(new Date()), byId: 'u_owner', by: 'Dana Whitfield', role: 'owner', kind: 'customer', customerId: 'c1', view: 'full', v: 1 }) })) }) }) }) }; go('access'); });
    await W(p, 600);
    const a14b = await safe(p, () => ({ cnt: document.querySelector('#main #cnt')?.textContent || '', rows: document.querySelectorAll('#main [data-axrow]').length }));
    await safe(p, () => { db.collection = window.__oc; go('dashboard'); });
    check(`${vn} A14 fewer than 1000 lines -> no hint; 1000 lines -> "Showing the newest 1000 records."`, !/newest 1000/.test(a14a) && a14b.rows === 1000 && a14b.cnt.includes('Showing the newest 1000 records.'), { a14a, a14b });
    // A15 (owner: every CSV export): the Expenses CSV is logged (what expenses, n rows).
    await as(p, 'u_acct'); await safe(p, () => { downloadsApi = { save: async o => { window.__dl = o; } }; window.__dl = null; S.ui.expenseFilter = 'all'; go('expenses'); }); await W(p, 300);
    const e0 = (await ax(p)).filter(r => r.kind === 'export' && r.what === 'expenses').length;
    await safe(p, () => document.querySelector('#main #csv').click()); await W(p, 500);
    const a15 = await safe(p, () => ({ lines: window.__dl ? window.__dl.data.split('\n').length - 1 : -1, file: window.__dl && window.__dl.filename }));
    const e1 = (await ax(p)).filter(r => r.kind === 'export' && r.what === 'expenses');
    await as(p, 'u_owner');
    const a15lab = await safe(p, () => { S.ui.axF = null; go('access'); return new Promise(r => setTimeout(() => r([...document.querySelectorAll('#main [data-axrow]')].some(t => /Export: Expenses CSV/.test(t.textContent))), 500)); });
    check(`${vn} A15 Expenses CSV -> one export record (what expenses, n = rows without the header, accountant); shown as "Export: Expenses CSV" on the Access log`, e1.length === e0 + 1 && e1.some(r => r.n === a15.lines && r.byId === 'u_acct' && r.role === 'accountant') && a15.lines > 0 && a15lab === true, { e0, n: e1.map(r => r.n), a15, a15lab });
    await chkA17(p, vn);
    await chkA18(p, vn);
    await chkA19(p, vn);
    await chkA21(p, vn);
    await chkA22(p, vn);
    await chkA23(p, vn);
    await chkA25(p, vn);
    await chkA26(p, vn);
    await chkA27(p, vn);
    await chkA29(p, vn);
    await chkA30(p, vn);
    await chkA31(p, vn);
    await chkA32(p, vn);
    await chkA33(p, vn);
    await chkA34(p, vn);
    await chkA35(p, vn, ctx);
    await chkA36(p, vn, ctx);
    await chkA37(p, vn, ctx);
    await chkA38(p, vn);
    await chkA39(p, vn, ctx);
    await chkA40(p, vn, ctx);
    await chkA41(p, vn, ctx);
    await chkA42(p, vn, ctx);
    await chkA43(p, vn);
    await chkW9(p, vn);
    await chkA10(p, vn);
    await chkA11(p, vn, ctx);
    await chkA12(p, vn);
    await chkA20(p, vn);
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
  // A16 (review S8): a real boot in live mode (window.claude.use("db") gives a database with the example team) removes the lines
  // made in the example data (preview) from the stored queue; the live line is sent.
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(() => {
      const rec = c => ({ at: '2099-01-01T00:00:00.000Z', day: '2099-01-01', byId: 'u_owner', by: 'Dana Whitfield', role: 'owner', kind: 'customer', view: 'full', customerId: c, jobId: null, projectId: null, teamId: null, what: null, n: null, v: 1 });
      if (!sessionStorage.getItem('__a16')) { sessionStorage.setItem('__a16', '1');
        localStorage.setItem('sr_accq', JSON.stringify([{ id: 'ax_20990101_u_owner_customer_c1', rec: rec('c1'), m: 'preview' }, { id: 'ax_20990101_u_owner_customer_c2', rec: rec('c2'), m: 'live' }]));
        localStorage.setItem('sr_user', 'u_owner'); localStorage.setItem('sr_role', 'owner'); }
      window.claude = { use: async n => { if (n !== 'db') throw new Error('not in this test: ' + n); const m = new MemDB(); const keep = db; db = m; try { await seedPreview(); } finally { db = keep; } return m; } };
    });
    const p = await ctx.newPage(); const log = [];
    p.on('pageerror', e => log.push('pageerror: ' + e.message));
    await p.route('**/*', r => { const u = r.request().url(); if (u.startsWith('http://sr.test')) return r.fulfill({ status: 200, contentType: 'text/html', body: BASE }); if (/qrcode\.min\.js/.test(u)) return r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }); return r.abort(); });
    await p.goto('http://sr.test/', { waitUntil: 'load' }); await W(p, 2000);
    const a16 = await safe(p, async () => { const on = (await db.collection('accesslog').get()).docs.map(d => d.id);
      return { mode, user: S.userId, stored: localStorage.getItem('sr_accq'), mem: axQ().map(e => e.id), pv: on.includes('ax_20990101_u_owner_customer_c1'), live: on.includes('ax_20990101_u_owner_customer_c2') }; });
    const ok = a16.mode === 'live' && a16.user === 'u_owner' && !String(a16.stored).includes('customer_c1') && !a16.mem.includes('ax_20990101_u_owner_customer_c1') && a16.pv === false && a16.live === true && !log.length;
    check(`desktop A16 boot in live mode: the preview line is removed from the stored queue (never sent); the live line is sent`, ok, { a16, log: log.slice(0, 3) });
    await ctx.close();
  }
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const p = await ctx.newPage();
    await chkA24(p, 'desktop');
    await chkA28(p, 'desktop');
    await ctx.close();
  }
  // ---------------- Mutation proofs (desktop): each check must FAIL on the changed page ----------------
  console.log('==== mutations (each check below must FAIL)');
  for (const [name, from, to, fn] of MUTS) {
    const pairs = Array.isArray(from) ? from : [[from, to]];
    const miss = pairs.find(([f]) => !BASE.includes(f));
    if (miss) { check(`${name} (mutation text found in the built page)`, false, miss[0].slice(0, 60)); continue; }
    CUR_HTML = pairs.reduce((h, [f, t]) => h.replace(f, t), BASE); /* a check that opens its own pages (bootPage) uses the changed page too */
    const { ctx, page: p } = await open(b, { width: 1280, height: 800 }, CUR_HTML);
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
