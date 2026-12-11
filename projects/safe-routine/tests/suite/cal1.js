// cal1: calendar colours fix (ROADMAP "Calendar colours are not clear"). Phone 375 + desktop 1280.
// Checks: one unique colour per status (computed styles), "● word" in each box, no box text overflow at phone width,
// key lists every status with the same colour as the boxes, key hide/show persists across reload (and works with
// localStorage blocked), tapping a box opens details, no page errors. Screenshots at deviceScaleFactor 2.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(require('./paths').APP, 'utf8').replace('const WRITE_TIMEOUT = 20000;', 'const WRITE_TIMEOUT = 1500;');
const OUT = require('./paths').OUT;
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 300) }; } };
async function open(browser, vp, opts) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 600, isMobile: vp.width < 600, deviceScaleFactor: 2 });
  if (opts && opts.noLS) await ctx.addInitScript(() => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('localStorage blocked (test)'); } }); });
  const page = await ctx.newPage();
  const log = [];
  page.on('console', m => { if (m.type() === 'error') log.push('console.error: ' + m.text()); });
  page.on('pageerror', e => log.push('pageerror: ' + e.message));
  await page.route('**/*', r => {
    const u = r.request().url();
    if (u.startsWith('http://sr.test')) return r.fulfill({ status: 200, contentType: 'text/html', body: html });
    if (/qrcode\.min\.js/.test(u)) return r.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    return r.abort();
  });
  await page.goto('http://sr.test/', { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  return { ctx, page, log };
}
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 250); };
// make a job for Jordan (u_tech1) today at hour h with a status
const mk = (p, id, ref, h, status, extra) => safe(p, async ([i, r, hh, st, x]) => {
  const b = Object.assign({}, jobById('j10')); delete b.id;
  ['canceled', 'cancelReq', 'paused', 'lastPause', 'readings', 'review', 'closedAt'].forEach(k => delete b[k]);
  const d = new Date(); d.setHours(Math.floor(hh), Math.round((hh % 1) * 60), 0, 0);
  Object.assign(b, { refNumber: r, status: st, technicianId: 'u_tech1', supervisorId: null, supervisionType: null, tasks: [], scheduledAt: d.toISOString(), durationMin: 60, createdAt: new Date().toISOString() }, st === 'completed' ? { closedAt: new Date().toISOString() } : {}, x);
  await db.doc('jobs/' + i).set(b); await loadAll(); render(); return true;
}, [id, ref, h, status, extra || {}]);
const cal = (p, view, tech) => safe(p, ([v, t]) => { const c = calState(); c.view = v; c.date = dKey(new Date()); c.tech = t; c.path = ''; c.scroll = {}; go('calendar'); }, [view, tech]);
// read every box: status, dot colour, word, overflow
const boxes = p => safe(p, () => [...document.querySelectorAll('#main .cev')].map(e => {
  const j = jobById(e.dataset.id), r = e.getBoundingClientRect(), dot = e.querySelector('.cst .cdot'), w = e.querySelector('.cst');
  const kids = [...e.children].filter(k => !k.matches('.crs')).map(k => k.getBoundingClientRect());
  const wr = w ? w.getBoundingClientRect() : null, hr = e.querySelector('.cevh')?.getBoundingClientRect();
  return { id: e.dataset.id, ref: j?.refNumber, st: j?.status, sup: e.classList.contains('sup'), closed: e.classList.contains('closed'), flag: e.classList.contains('flag'),
    dot: dot ? getComputedStyle(dot).backgroundColor : null, word: w ? w.textContent.trim() : null, label: STATUS[j?.status]?.label,
    sw: e.scrollWidth, cw: e.clientWidth, kidsIn: kids.every(k => k.left >= r.left - 1 && k.right <= r.right + 1),
    wordStart: wr ? Math.round(wr.left - r.left) : null, wordVisible: wr && hr ? Math.round(Math.min(wr.right, hr.right) - wr.left) : null, boxW: Math.round(r.width),
    bg: getComputedStyle(e).backgroundColor, color: w ? getComputedStyle(w).color : null, colBg: getComputedStyle(e.parentElement).backgroundColor, op: getComputedStyle(e).opacity };
}));
const keyRead = p => safe(p, () => { const k = document.querySelector('#main [data-calkey]'); if (!k) return null;
  return { off: k.classList.contains('off'), hidden: document.querySelector('#calKeyBody')?.hidden, exp: k.querySelector('[data-calkeyt]')?.getAttribute('aria-expanded'),
    st: Object.fromEntries([...k.querySelectorAll('[data-ckst]')].map(x => [x.dataset.ckst, { word: x.textContent.trim(), dot: getComputedStyle(x.querySelector('.cdot')).backgroundColor }])),
    marks: [...k.querySelectorAll('[data-ckm]')].map(x => x.dataset.ckm + ':' + x.textContent.trim()), above: (() => { const g = document.querySelector('#main .calmain'); return !!g && (k.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING) > 0; })() }; });
// contrast
const parse = s => { let m = /rgba?\(([^)]+)\)/.exec(s); if (m) { const a = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [a[0] / 255, a[1] / 255, a[2] / 255, a[3] === undefined ? 1 : a[3]]; }
  m = /color\(srgb ([^)]+)\)/.exec(s); if (m) { const a = m[1].split(/[ /]+/).filter(Boolean).map(Number); return [a[0], a[1], a[2], a[3] === undefined ? 1 : a[3]]; } return null; };
const lum = c => { const f = v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const mix = (a, b, t) => [0, 1, 2].map(i => a[i] * t + b[i] * (1 - t));
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const hex = c => '#' + c.slice(0, 3).map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
function contrast(b) { // word on box background (box opacity applied over the column background)
  let fg = parse(b.color), bg = parse(b.bg), col = parse(b.colBg), dot = parse(b.dot); if (!fg || !bg || !col) return null;
  if (bg[3] < 1) bg = mix(bg, col, bg[3]);
  const op = Number(b.op) || 1; const fgE = mix(fg, bg, fg[3]); const f2 = mix(fgE, col, op), b2 = mix(bg, col, op), d2 = mix(dot, col, op);
  return { word: ratio(f2, b2).toFixed(2), dot: ratio(d2, b2).toFixed(2), wordHex: hex(f2), bgHex: hex(b2), dotHex: hex(dot) };
}
const table = {};
(async () => {
  const b = await chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 375, height: 812 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const { page: p, log, ctx } = await open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
    await safe(p, () => { try { localStorage.removeItem('sr_calkey_hidden'); } catch (e) {} });
    await as(p, 'u_super');
    await mk(p, 'cj1', 'JOB-7701', 6, 'assigned');
    await mk(p, 'cj2', 'JOB-7702', 7, 'en_route');
    await mk(p, 'cj3', 'JOB-7703', 10.5, 'arrived');
    await mk(p, 'cj4', 'JOB-7704', 11.75, 'working');
    await mk(p, 'cj5', 'JOB-7705', 15, 'completion_review');
    await mk(p, 'cj6', 'JOB-7706', 16.5, 'completed');
    await mk(p, 'cj7', 'JOB-7707', 18, 'en_route', { supervisorId: 'u_super', supervisionType: 'general' }); // shown dashed in "You — supervising"
    await as(p, 'u_super');
    for (const theme of ['light', 'dark']) {
      await safe(p, t => { lsSet('sr_display', t); render(); }, theme);
      await cal(p, 'day', 'u_tech1'); await W(p, 500);
      const bx = await boxes(p);
      const mine = Array.isArray(bx) ? bx.filter(x => !x.sup) : [];
      const byStatus = {}; mine.forEach(x => { (byStatus[x.st] = byStatus[x.st] || new Set()).add(x.dot); });
      const sts = ['assigned', 'en_route', 'arrived', 'working', 'completion_review', 'completed'];
      const cols = sts.map(s => byStatus[s] ? [...byStatus[s]] : []);
      check(`${vn} ${theme}: all 6 statuses present in Day view, each status one colour, all 6 colours different`,
        cols.every(c => c.length === 1) && new Set(cols.map(c => c[0])).size === 6, Object.fromEntries(sts.map((s, i) => [s, cols[i]])));
      check(`${vn} ${theme}: every box shows "● <status word>" with the app's STATUS label`, Array.isArray(bx) && bx.length >= 7 && bx.every(x => x.word === x.label && !!x.dot), Array.isArray(bx) ? bx.map(x => x.ref + ':' + x.word) : bx);
      check(`${vn} ${theme}: no box text overflows its box (Day view)`, Array.isArray(bx) && bx.every(x => x.sw <= x.cw + 1 && x.kidsIn), Array.isArray(bx) ? bx.filter(x => !(x.sw <= x.cw + 1 && x.kidsIn)) : bx);
      if (vn === 'phone') check(`phone ${theme}: Day view status word fully readable (not cut) in every box`, Array.isArray(bx) && bx.every(x => x.wordVisible > 30), Array.isArray(bx) ? bx.map(x => x.ref + ' w' + x.wordVisible + ' box' + x.boxW) : bx);
      check(`${vn} ${theme}: closed box is faded, dashed box for the supervised job`, mine.some(x => x.st === 'completed' && x.closed && Number(x.op) < 1) && (vn === 'phone' || bx.some(x => x.sup && x.ref === 'JOB-7707')), mine.filter(x => x.st === 'completed'));
      const k = await keyRead(p);
      check(`${vn} ${theme}: key above the calendar lists every status with the same colour as the boxes`,
        k && k.above && sts.every((s, i) => k.st[s] && k.st[s].dot === cols[i][0]) && sts.every(s => k.st[s].word === ({ assigned: 'Assigned', en_route: 'En route', arrived: 'On site', working: 'Working', completion_review: 'In review', completed: 'Closed' })[s]), k);
      // CAL1b: + "Canceled" entry (W2), neutral dashed wording (W3; short on phone)
      check(`${vn} ${theme}: key markers = canceled, "!" needs attention, dashed = supervised, faded = closed`, k && k.marks.join('|') === 'canceled:Canceled|flag:!Needs attention|sup:' + (vn === 'phone' ? 'Dashed = supervised' : "Dashed = supervised job (can't be moved)") + '|closed:Faded = closed', k && k.marks);
      // contrast table
      mine.forEach(x => { if (!table[theme + ':' + x.st] && vn === 'desktop') table[theme + ':' + x.st] = Object.assign({ label: x.label }, contrast(x)); });
      // week view (phone: 7 narrow day columns)
      await cal(p, 'week', 'u_tech1'); await W(p, 400);
      const wk = await boxes(p);
      check(`${vn} ${theme}: Week view — word+dot in every box, no overflow (ellipsis allowed)`, Array.isArray(wk) && wk.length >= 7 && wk.every(x => x.word === x.label && x.sw <= x.cw + 1 && x.kidsIn), Array.isArray(wk) ? wk.filter(x => !(x.word === x.label && x.sw <= x.cw + 1 && x.kidsIn)).map(x => ({ ref: x.ref, sw: x.sw, cw: x.cw, kidsIn: x.kidsIn })) : wk);
      // month: line colours from the same map, supervised line dashed
      await cal(p, 'month', vn === 'phone' ? 'u_tech1' : ''); await W(p, 400);
      const mo = await safe(p, () => [...document.querySelectorAll('#main .mch')].map(m => ({ t: m.textContent.trim(), title: m.title, c: getComputedStyle(m).borderLeftColor, dash: getComputedStyle(m).borderLeftStyle })));
      const km = await keyRead(p);
      // CAL1b: unassigned lines (desktop, all technicians) are grey dotted "Unassigned" (W1), checked in cal1b.js; canceled = red "Canceled"
      const okMonth = Array.isArray(mo) && mo.length > 0 && mo.every(m => { if (m.title === 'Unassigned' || m.title.startsWith('Canceled')) return true; const s = Object.keys(km.st).find(s => m.title.startsWith(km.st[s].word)); return s && m.c === km.st[s].dot; });
      const hasUn = vn === 'desktop'; // the key entry is shown whenever unassigned lines can appear (desktop Month, all technicians)
      const wantMarks = ['canceled:Canceled'].concat(hasUn ? ['un:Unassigned (no technician)'] : []).concat(['sup:' + (vn === 'phone' ? 'Dashed = supervised' : "Dashed = supervised job (can't be moved)")]).join('|');
      check(`${vn} ${theme}: Month view lines use the same colours as the key; key shows only markers used there (canceled, unassigned when shown, dashed)`, okMonth && km.marks.join('|') === wantMarks, { mo: Array.isArray(mo) ? mo.slice(0, 8) : mo, marks: km && km.marks });
      await cal(p, 'month', 'u_super'); await W(p, 400);
      const ms = await safe(p, () => [...document.querySelectorAll('#main .mch')].map(m => ({ t: m.textContent.trim(), sup: m.classList.contains('sup'), dash: getComputedStyle(m).borderLeftStyle, c: getComputedStyle(m).borderLeftColor })));
      check(`${vn} ${theme}: Month view, "You — supervising": supervised job line is dashed and keeps its status colour (En route)`, Array.isArray(ms) && ms.some(m => /JOB-7707/.test(m.t)) && ms.every(m => m.sup && m.dash === 'dashed') && ms.filter(m => /JOB-7707/.test(m.t)).every(m => m.c === km.st.en_route.dot), ms);
      await cal(p, 'list', ''); await W(p, 300);
      check(`${vn} ${theme}: List view (no colours) has no key`, !(await safe(p, () => !!document.querySelector('#main [data-calkey]'))));
    }
    await safe(p, () => { lsSet('sr_display', 'light'); render(); });
    // screenshot
    await cal(p, 'day', 'u_tech1'); await W(p, 500);
    await safe(p, () => { const s = document.querySelector('#calScroll'); if (s) s.scrollTop = 6 * calPph(); }); await W(p, 300);
    await p.screenshot({ path: path.join(OUT, vn === 'phone' ? 'cal1_phone.png' : 'cal1_desktop.png') });
    // tap a box → details (same sheet as before: calJobSheet)
    await safe(p, () => document.querySelector('#main .cev[data-id="cj3"]')?.scrollIntoView({ block: 'center' })); await W(p, 300);
    if (vn === 'phone') await p.tap('#main .cev[data-id="cj3"]'); else await p.click('#main .cev[data-id="cj3"]');
    await W(p, 600);
    const sheet = await safe(p, () => { const o = document.querySelector('#overlays'); return o ? o.textContent.replace(/\s+/g, ' ').slice(0, 300) : ''; });
    check(`${vn}: tapping a box opens its details (JOB-7703 sheet)`, /JOB-7703/.test(sheet || '') && /Details|Open job|min\)/.test(sheet || ''), sheet);
    await safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
    // key hide / show, persists across reload
    await cal(p, 'day', 'u_tech1'); await W(p, 300);
    const k0 = await keyRead(p);
    const h0 = await safe(p, () => document.querySelector('#calScroll').getBoundingClientRect().height);
    if (vn === 'phone') await p.tap('#main [data-calkeyt]'); else await p.click('#main [data-calkeyt]');
    await W(p, 300);
    const k1 = await keyRead(p), ls1 = await safe(p, () => localStorage.getItem('sr_calkey_hidden'));
    const h1 = await safe(p, () => document.querySelector('#calScroll').getBoundingClientRect().height);
    check(`${vn}: tapping the key header hides the key (saved on this device; grid gets the space)`, k0 && !k0.off && k0.exp === 'true' && k1 && k1.off && k1.hidden === true && k1.exp === 'false' && ls1 === '1' && h1 >= h0, { k0: k0 && k0.off, k1, ls1, h0, h1 });
    await p.reload({ waitUntil: 'load' }); await W(p, 1500); await as(p, 'u_super'); await cal(p, 'day', 'u_tech1'); await W(p, 400);
    const k2 = await keyRead(p);
    check(`${vn}: key stays hidden after reload`, k2 && k2.off && k2.hidden === true, k2);
    if (vn === 'phone') await p.tap('#main [data-calkeyt]'); else await p.click('#main [data-calkeyt]');
    await W(p, 300);
    const k3 = await keyRead(p), ls3 = await safe(p, () => localStorage.getItem('sr_calkey_hidden'));
    await p.reload({ waitUntil: 'load' }); await W(p, 1500); await as(p, 'u_super'); await cal(p, 'day', 'u_tech1'); await W(p, 400);
    const k4 = await keyRead(p);
    check(`${vn}: tapping again shows it; still shown after reload`, k3 && !k3.off && k3.hidden === false && ls3 === null && k4 && !k4.off && k4.hidden === false, { k3: k3 && k3.off, ls3, k4: k4 && k4.off });
    const errs = log.filter(l => !/Failed to load resource: net::ERR_FAILED/.test(l)); // blocked CDN/fonts in this sandbox (same filter as t1.js)
    check(`${vn}: no page errors`, errs.length === 0, errs.slice(0, 10));
    await ctx.close();
    // localStorage blocked: calendar + key still work
    const z = await open(b, vp, { noLS: true });
    await as(z.page, 'u_super'); await cal(z.page, 'day', 'u_tech1'); await W(z.page, 400);
    const z0 = await keyRead(z.page);
    if (vn === 'phone') await z.page.tap('#main [data-calkeyt]'); else await z.page.click('#main [data-calkeyt]');
    await W(z.page, 300);
    const z1 = await keyRead(z.page);
    const zp = z.log.filter(l => /pageerror/.test(l));
    check(`${vn}: localStorage blocked — key shows, hides on tap, no page errors`, z0 && !z0.off && Object.keys(z0.st).length === 6 && z1 && z1.off && zp.length === 0, { z0: z0 && z0.off, z1: z1 && z1.off, zp, log: z.log.slice(0, 5) });
    await z.ctx.close();
  }
  const low = Object.entries(table).filter(([k, v]) => !(Number(v.word) >= 4.5));
  check('status word on its box background >= 4.5:1 for every status, light + dark (closed box with its fade)', Object.keys(table).length === 12 && !low.length, low);
  console.log('CONTRAST'); Object.entries(table).forEach(([k, v]) => console.log('  ' + k + ' ' + JSON.stringify(v)));
  await b.close();
  const f = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - f}/${results.length} passed`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
