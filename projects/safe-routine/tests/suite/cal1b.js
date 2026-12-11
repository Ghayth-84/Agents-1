// cal1b: fixes after review of CAL1 (W1-W4, S5-S9, owner request: greyed-out next step on an office-canceled job).
// Phone 375 + desktop 1280, light + dark. CDNs blocked: the page is served from the file; other requests are aborted
// (qrcode served empty), the same way cal1.js / t*.js do (this app does not load three.js).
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
  page.on('dialog', d => d.accept().catch(() => {}));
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
const mk = (p, id, ref, h, status, extra) => safe(p, async ([i, r, hh, st, x]) => {
  const b = Object.assign({}, jobById('j10')); delete b.id;
  ['canceled', 'cancelReq', 'paused', 'lastPause', 'readings', 'review', 'closedAt'].forEach(k => delete b[k]);
  const d = new Date(); d.setHours(Math.floor(hh), Math.round((hh % 1) * 60), 0, 0);
  Object.assign(b, { refNumber: r, status: st, technicianId: 'u_tech1', supervisorId: null, supervisionType: null, tasks: [], scheduledAt: d.toISOString(), durationMin: 60, createdAt: new Date().toISOString() }, st === 'completed' ? { closedAt: new Date().toISOString() } : {}, x);
  if (x.daysAhead) { const e = new Date(d.getTime() + x.daysAhead * 864e5); b.scheduledAt = e.toISOString(); delete b.daysAhead; }
  await db.doc('jobs/' + i).set(b); await loadAll(); render(); return true;
}, [id, ref, h, status, extra || {}]);
const cal = (p, view, tech) => safe(p, ([v, t]) => { const c = calState(); c.view = v; c.date = dKey(new Date()); c.tech = t; c.path = ''; c.scroll = {}; go('calendar'); }, [view, tech]);
const varC = (p, v) => safe(p, n => { const x = document.createElement('i'); x.style.color = `var(--${n})`; document.body.appendChild(x); const c = getComputedStyle(x).color; x.remove(); return c; }, v);
const keyRead = p => safe(p, () => { const k = document.querySelector('#main [data-calkey]'); if (!k) return null;
  return { off: k.classList.contains('off'), hidden: document.querySelector('#calKeyBody')?.hidden,
    st: Object.fromEntries([...k.querySelectorAll('[data-ckst]')].map(x => [x.dataset.ckst, getComputedStyle(x.querySelector('.cdot')).backgroundColor])),
    marks: [...k.querySelectorAll('[data-ckm]')].map(x => x.dataset.ckm + ':' + x.textContent.trim()),
    cxDot: k.querySelector('[data-ckm="canceled"] .cdot') ? getComputedStyle(k.querySelector('[data-ckm="canceled"] .cdot')).backgroundColor : null,
    sup: (() => { const s = k.querySelector('.ckbox.dash'); if (!s) return null; const cs = getComputedStyle(s); return { style: cs.borderTopStyle, color: cs.borderTopColor, bgImg: cs.backgroundImage.slice(0, 40), text: getComputedStyle(k.querySelector('.ck')).color }; })(),
    un: (() => { const s = k.querySelector('.ckbox.un'); if (!s) return null; const cs = getComputedStyle(s); return { style: cs.borderLeftStyle, color: cs.borderLeftColor }; })() }; });
const box = (p, ref) => safe(p, r => { const e = [...document.querySelectorAll('#main .cev')].find(x => x.querySelector('b')?.textContent.startsWith(r)); if (!e) return null;
  const w = e.querySelector('.cst'), dot = w?.querySelector('.cdot'), br = e.getBoundingClientRect(), dr = dot?.getBoundingClientRect(), b = e.querySelector('.cevh b')?.getBoundingClientRect();
  return { word: w?.textContent.trim(), cst: w?.dataset.cst, dot: dot ? getComputedStyle(dot).backgroundColor : null, left: getComputedStyle(e).borderLeftColor, aria: e.getAttribute('aria-label'), title: e.title, style: e.getAttribute('style'),
    op: getComputedStyle(e).opacity, outline: getComputedStyle(e).outlineStyle, cls: e.className, boxW: Math.round(br.width),
    dotIn: dr ? dr.left >= br.left && dr.right <= br.right - 1 && dr.width >= 6 : false, dotBeforeRef: dr && b ? dr.right <= b.left + 0.5 : null }; }, ref);
const parse = s => { let m = /rgba?\(([^)]+)\)/.exec(s); if (m) { const a = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [a[0] / 255, a[1] / 255, a[2] / 255, a[3] === undefined ? 1 : a[3]]; }
  m = /color\(srgb ([^)]+)\)/.exec(s); if (m) { const a = m[1].split(/[ /]+/).filter(Boolean).map(Number); return [a[0], a[1], a[2], a[3] === undefined ? 1 : a[3]]; } return null; };
const lum = c => { const f = v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const mix = (a, b, t) => [0, 1, 2].map(i => a[i] * t + b[i] * (1 - t));
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const contrastOf = (fg, bg, under) => { let f = parse(fg), b = parse(bg), u = parse(under || 'rgb(255,255,255)'); if (!f || !b) return null; if (b[3] < 1) b = mix(b, u, b[3]); if (f[3] < 1) f = mix(f, b, f[3]); return Number(ratio(f, b).toFixed(2)); };
const tapOrClick = (p, vn, sel) => vn === 'phone' ? p.tap(sel) : p.click(sel);
const CX = { office: true, reason: 'Canceled by the office', details: 'Customer called to cancel', state: 'awaiting_tech', by: 'Dana Whitfield', at: new Date().toISOString(), techId: 'u_tech1', status: 'en_route' };

(async () => {
  const b = await chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 375, height: 812 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const { page: p, log, ctx } = await open(b, vp);
    await safe(p, () => { try { localStorage.removeItem('sr_calkey_hidden'); } catch (e) {} });
    await as(p, 'u_owner');
    await mk(p, 'k1', 'JOB-8801', 8, 'working');
    await mk(p, 'k2', 'JOB-8802', 9, 'assigned', { technicianId: null, daysAhead: 3 });
    await mk(p, 'k7', 'JOB-8807', 10, 'working', { daysAhead: 3 });
    await mk(p, 'k3', 'JOB-8803', 10, 'on_hold');
    await mk(p, 'k4', 'JOB-8804', 11, '');
    await mk(p, 'k5', 'JOB-8805', 12, 'constructor');
    await mk(p, 'k6', 'JOB-8806', 13, 'en_route', { canceled: CX });
    await mk(p, 'k8', 'JOB-8808', 15, 'completion_review');
    await mk(p, 'k9', 'JOB-8809', 17, 'completed');
    await mk(p, 'k10', 'JOB-8810', 7, 'arrived', { canceled: Object.assign({}, CX, { status: 'arrived' }), daysAhead: 5 }); // alone on its day (Month shows max 2-3 lines)
    await as(p, 'u_owner');
    for (const theme of ['light', 'dark']) {
      await safe(p, t => { lsSet('sr_display', t); render(); }, theme);
      const bad = await varC(p, 'bad'), teal = await varC(p, 'teal'), faint = await varC(p, 'text-faint'), text = await varC(p, 'text');
      // ---- Day view (Jordan): canceled box, unknown statuses, key
      await cal(p, 'day', 'u_tech1'); await W(p, 400);
      const k = await keyRead(p);
      const c6 = await box(p, 'JOB-8806');
      check(`${vn} ${theme} W2: canceled (not closed) job box shows "Canceled" in red, aria-label says Canceled (not En route)`,
        c6 && c6.word === 'Canceled' && c6.cst === 'canceled' && c6.dot === bad && c6.left === bad && /, Canceled, /.test(c6.aria) && !/En route/.test(c6.aria), c6);
      check(`${vn} ${theme} W2: key has "Canceled" with the same red as the box`, k && k.marks.includes('canceled:Canceled') && k.cxDot === bad, k && { marks: k.marks, cxDot: k.cxDot, bad });
      const statusCols = k ? Object.values(k.st) : [];
      for (const r of ['JOB-8803', 'JOB-8804', 'JOB-8805']) {
        const x = await box(p, r);
        const parts = x && x.aria ? x.aria.split(', ') : [];
        check(`${vn} ${theme} W4: ${r} (status ${({ 'JOB-8803': 'on_hold', 'JOB-8804': 'empty', 'JOB-8805': 'constructor' })[r]}) shows "Unknown status", slate, aria has no empty part`,
          x && x.word === 'Unknown status' && /--c:var\(--slate\)/.test(x.style) && parts.length > 3 && parts.every(s => s.trim().length > 0) && /Unknown status/.test(x.aria) && !/function/.test(x.style), x && { word: x.word, style: x.style.slice(0, 30), aria: x.aria });
      }
      check(`${vn} ${theme} W3: key wording for dashed boxes is neutral`, k && k.marks.includes(vn === 'phone' ? 'sup:Dashed = supervised' : "sup:Dashed = supervised job (can't be moved)") && !k.marks.some(m => /you supervise/.test(m)), k && k.marks);
      check(`${vn} ${theme} S7: supervised swatch = dashed border in the text colour on stripes (not violet)`, k && k.sup && k.sup.style === 'dashed' && k.sup.color === text && /repeating-linear-gradient/.test(k.sup.bgImg), k && k.sup);
      // ---- S8 pending vs closed
      const pend = await safe(p, () => { const j = jobById('k1'); CAL_PENDING.set('k1', { scheduledAt: j.scheduledAt, technicianId: j.technicianId }); render(); return true; }); await W(p, 300);
      const pb = await box(p, 'JOB-8801'), cb = await box(p, 'JOB-8809');
      await safe(p, () => { CAL_PENDING.delete('k1'); render(); }); await W(p, 200);
      check(`${vn} ${theme} S8: pending box is not faded (closed is), keeps its dashed outline, aria says saving`, pb && cb && Number(pb.op) === 1 && pb.outline === 'dashed' && /saving/.test(pb.aria) && Number(cb.op) < 1 && cb.outline !== 'dashed', { pb: pb && { op: pb.op, outline: pb.outline }, cb: cb && { op: cb.op, outline: cb.outline } });
      // ---- Month
      await cal(p, 'month', vn === 'phone' ? 'u_tech1' : ''); await W(p, 400);
      const mo = await safe(p, () => [...document.querySelectorAll('#main .mch')].filter(m => /JOB-88/.test(m.textContent)).map(m => ({ t: m.textContent.trim(), mst: m.dataset.mst, title: m.title, c: getComputedStyle(m).borderLeftColor, s: getComputedStyle(m).borderLeftStyle })));
      const km = await keyRead(p);
      const un = Array.isArray(mo) ? mo.find(m => /JOB-8802/.test(m.t)) : null, wk = Array.isArray(mo) ? mo.find(m => /JOB-8807/.test(m.t)) : null, cx = Array.isArray(mo) ? mo.find(m => /JOB-8810/.test(m.t)) : null;
      if (vn === 'desktop') {
        check(`desktop ${theme} W1: Month (all) unassigned line is grey dotted, not any status colour, title "Unassigned"`,
          un && wk && un.c !== wk.c && !statusCols.includes(un.c) && un.c === faint && un.s === 'dotted' && un.title === 'Unassigned' && un.mst === 'unassigned', { un, wk, statusCols });
        check(`desktop ${theme} W1: key shows "Unassigned (no technician)" (dotted grey) in Month (all)`, km && km.marks.includes('un:Unassigned (no technician)') && km.un && km.un.style === 'dotted' && km.un.color === faint, km && { marks: km.marks, un: km.un });
        await cal(p, 'month', 'u_tech1'); await W(p, 300);
        const km2 = await keyRead(p);
        check(`desktop ${theme} W1: no unassigned key entry when Month is filtered to one technician`, km2 && !km2.marks.some(m => /^un:/.test(m)), km2 && km2.marks);
        await cal(p, 'month', ''); await W(p, 300);
      } else {
        check(`phone ${theme} W1: phone Month (one technician) has no unassigned lines and no unassigned key entry`, !un && km && !km.marks.some(m => /^un:/.test(m)), km && km.marks);
      }
      check(`${vn} ${theme} W2: Month line of the canceled job is red, title "Canceled"`, cx && cx.c === bad && cx.title === 'Canceled' && cx.mst === 'canceled', cx);
      // ---- Week view (phone: dot before the ref)
      await cal(p, 'week', 'u_tech1'); await W(p, 400);
      const w6 = await box(p, 'JOB-8806'), w1 = await box(p, 'JOB-8801');
      if (vn === 'phone') check(`phone ${theme} S6: Week view — coloured dot comes before the ref and is fully inside the narrow box`, w6 && w1 && w6.dotBeforeRef && w6.dotIn && w1.dotBeforeRef && w1.dotIn && w6.dot === bad, { w6: w6 && { boxW: w6.boxW, dotIn: w6.dotIn, before: w6.dotBeforeRef }, w1: w1 && { dotIn: w1.dotIn, before: w1.dotBeforeRef } });
      else check(`desktop ${theme} S6: desktop Week unchanged — word after the ref ("Canceled" visible)`, w6 && w6.word === 'Canceled' && w6.dotBeforeRef === false, w6 && { word: w6.word, before: w6.dotBeforeRef });
      // ---- S9 In review = teal on the job sheet / pills
      await safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); openJob('k8'); }); await W(p, 600);
      const rv = await safe(p, () => [...document.querySelectorAll('.pill')].filter(x => x.offsetParent && x.textContent.trim() === 'In review').map(x => { let bg = null, n = x.parentElement; while (n && (!bg || /rgba\(0, 0, 0, 0\)|transparent/.test(bg))) { bg = getComputedStyle(n).backgroundColor; n = n.parentElement; } return { color: getComputedStyle(x).color, bg: getComputedStyle(x).backgroundColor, under: bg }; }));
      const surf = await varC(p, 'surface');
      check(`${vn} ${theme} S9: "In review" pill on the job details is teal (same as the calendar)`, Array.isArray(rv) && rv.length > 0 && rv.every(x => x.color === teal), { rv, teal });
      if (Array.isArray(rv) && rv[0]) console.log(`  INFO ${vn} ${theme} In review pill text contrast ≈ ${contrastOf(rv[0].color, rv[0].bg, /rgba\(0, 0, 0, 0\)/.test(rv[0].under || '') ? surf : rv[0].under)}:1 (under ${rv[0].under})`);
      await safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); go('home'); }); await W(p, 200);
    }
    await safe(p, () => { lsSet('sr_display', 'light'); render(); });
    // ---- Screenshot: calendar showing the new markers
    if (vn === 'desktop') { await cal(p, 'month', ''); await W(p, 500); await p.screenshot({ path: path.join(OUT, 'cal1b_desktop.png') }); }
    else { await cal(p, 'day', 'u_tech1'); await W(p, 500); await safe(p, () => { const s = document.querySelector('#calScroll'); if (s) s.scrollTop = 7.5 * calPph(); }); await W(p, 300); await p.screenshot({ path: path.join(OUT, 'cal1b_phone.png') }); }
    // ---- Owner request: greyed-out next step on an office-canceled job
    for (const theme of ['light', 'dark']) {
      await safe(p, t => { lsSet('sr_display', t); render(); }, theme);
      await as(p, 'u_tech1');
      await safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); openJob('k6'); }); await W(p, 700);
      const d = await safe(p, () => { const w = document.querySelector('[data-ocxadvno]'); if (!w) return null; const b = w.querySelector('button'); const cs = getComputedStyle(b);
        const goBtns = [...document.querySelectorAll('.jobbar .btn')].filter(x => /Start driving|arrived|Start work|Submit for review/.test(x.textContent));
        return { text: b.textContent.trim(), disabled: b.disabled, aria: b.getAttribute('aria-disabled'), hint: w.querySelector('.hint')?.textContent, color: cs.color, bg: cs.backgroundColor, border: cs.borderTopColor, cursor: cs.cursor, op: cs.opacity, inBar: !!w.closest('.jobbar'), goBtns: goBtns.length,
          ask: !!document.querySelector('[data-ocxask]'), r: (() => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })(), hintColor: getComputedStyle(w.querySelector('.hint')).color }; });
      const bad = await varC(p, 'bad');
      const cr = d && contrastOf(d.color, d.bg), hr = d && contrastOf(d.hintColor, await safe(p, () => { const w = document.querySelector('[data-ocxadvno]'); let n = w, bg = null; while (n && (!bg || /rgba\(0, 0, 0, 0\)|transparent/.test(bg))) { bg = getComputedStyle(n).backgroundColor; n = n.parentElement; } return bg; }), await varC(p, 'bg'));
      check(`${vn} ${theme} owner request: assigned technician sees a disabled "Canceled — don't start" button + hint in the job bar, no live next-step button`,
        d && /Canceled — don't start/.test(d.text) && d.disabled === true && d.aria === 'true' && d.inBar && d.goBtns === 0 && /office canceled this job/i.test(d.hint || '') && d.ask && d.color === bad && d.border === bad && d.cursor === 'not-allowed' && Number(d.op) === 1, d);
      check(`${vn} ${theme} owner request: button text >= 4.5:1 on its grey background, hint >= 4.5:1`, cr >= 4.5 && hr >= 4.5, { button: cr, hint: hr });
      if (theme === 'light') {
        const ev0 = await safe(p, async () => (await db.collection('jobs/k6/events').get()).docs.length);
        if (d && d.r) { if (vn === 'phone') await p.touchscreen.tap(d.r.x, d.r.y); else await p.mouse.click(d.r.x, d.r.y); }
        await safe(p, () => document.querySelector('[data-ocxadvno] button')?.click()); await W(p, 800);
        const after = await safe(p, async () => ({ st: jobById('k6').status, ev: (await db.collection('jobs/k6/events').get()).docs.length, toasts: document.querySelector('#toasts')?.textContent || '' }));
        check(`${vn} owner request: tapping the disabled button does nothing (status still en_route, no new event, no toast)`, after && after.st === 'en_route' && after.ev === ev0 && !/Status:|Nothing was saved/.test(after.toasts), { ev0, after });
        if (vn === 'phone') { await safe(p, () => { document.querySelector('[data-ocxadvno]')?.scrollIntoView({ block: 'center' }); }); await W(p, 300); await p.screenshot({ path: path.join(OUT, 'cal1b_canceled_btn.png') }); }
      }
      // Up next on Home (the canceled job is first in the day)
      await safe(p, async () => { const d = new Date(); d.setHours(0, 5, 0, 0); await db.doc('jobs/k6').update({ scheduledAt: new Date(d.getTime() - 40 * 864e5).toISOString() }); await loadAll(); while (document.querySelector('#overlays').children.length) closeOverlay(); go('home'); }); await W(p, 600);
      const un = await safe(p, () => { const n = document.querySelector('.upnext'); if (!n) return null; const w = n.querySelector('[data-ocxadvno]'); return { name: n.querySelector('.nxname')?.textContent, canceledPill: /Canceled/.test(n.textContent), adv: !!n.querySelector('#nxAdv'), no: !!w, dis: w?.querySelector('button')?.disabled, aria: w?.querySelector('button')?.getAttribute('aria-disabled'), hint: w?.querySelector('.hint')?.textContent,
        fits: (() => { if (!w) return null; const r = w.getBoundingClientRect(), nr = n.getBoundingClientRect(); return r.right <= nr.right + 0.5 && r.left >= nr.left - 0.5; })() }; });
      check(`${vn} ${theme} owner request: Up next card of the canceled job shows the same disabled button, no live advance button`, un && un.canceledPill && !un.adv && un.no && un.dis === true && un.aria === 'true' && /Open it to answer/.test(un.hint || '') && un.fits, un);
      await safe(p, async () => { const d = new Date(); d.setHours(13, 0, 0, 0); await db.doc('jobs/k6').update({ scheduledAt: d.toISOString() }); await loadAll(); render(); }); await W(p, 300);
      // Not shown to a dispatcher (no advance button for that role)
      await as(p, 'u_dispatch');
      await safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); openJob('k6'); }); await W(p, 600);
      const ds = await safe(p, () => ({ no: !!document.querySelector('[data-ocxadvno]'), wait: !!document.querySelector('[data-ocxwait]'), ref: /JOB-8806/.test(document.body.textContent) }));
      check(`${vn} ${theme} owner request: a dispatcher does not see the disabled button`, ds && ds.ref && !ds.no, ds);
      // Control: same job not canceled → the normal advance button, no disabled one (unchanged behaviour)
      await as(p, 'u_tech1');
      await safe(p, async () => { await db.doc('jobs/k6').update({ canceled: null }); await loadAll(); while (document.querySelector('#overlays').children.length) closeOverlay(); openJob('k6'); }); await W(p, 600);
      const ctl = await safe(p, () => ({ no: !!document.querySelector('[data-ocxadvno]'), adv: [...document.querySelectorAll('.jobbar .btn')].some(x => /I've arrived/.test(x.textContent) && !x.disabled) }));
      check(`${vn} ${theme} control: not canceled → live "I've arrived" button, no disabled one`, ctl && !ctl.no && ctl.adv, ctl);
      await safe(p, async (cx) => { await db.doc('jobs/k6').update({ canceled: cx, status: 'en_route' }); await loadAll(); while (document.querySelector('#overlays').children.length) closeOverlay(); render(); }, CX); await W(p, 300);
    }
    await safe(p, () => { lsSet('sr_display', 'light'); render(); });
    const errs = log.filter(l => !/Failed to load resource: net::ERR_FAILED/.test(l));
    check(`${vn}: no page errors`, errs.length === 0, errs.slice(0, 10));
    await ctx.close();
    // ---- S5: localStorage blocked — hiding the key survives re-renders
    const z = await open(b, vp, { noLS: true });
    await as(z.page, 'u_super'); await cal(z.page, 'day', 'u_tech1'); await W(z.page, 400);
    const z0 = await keyRead(z.page);
    await tapOrClick(z.page, vn, '#main [data-calkeyt]'); await W(z.page, 300);
    const z1 = await keyRead(z.page);
    await safe(z.page, () => document.querySelector('#main [data-next]').click()); await W(z.page, 300);
    const z2 = await keyRead(z.page);
    await cal(z.page, 'week', 'u_tech1'); await W(z.page, 300);
    const z3 = await keyRead(z.page);
    await safe(z.page, () => render()); await W(z.page, 200);
    const z4 = await keyRead(z.page);
    await tapOrClick(z.page, vn, '#main [data-calkeyt]'); await W(z.page, 300);
    await safe(z.page, () => render()); await W(z.page, 200);
    const z5 = await keyRead(z.page);
    const zp = z.log.filter(l => /pageerror/.test(l));
    check(`${vn} S5: localStorage blocked — hidden key stays hidden after Next day, view switch and re-render; shown again stays shown`,
      z0 && !z0.off && z1 && z1.off && z2 && z2.off && z2.hidden === true && z3 && z3.off && z4 && z4.off && z5 && !z5.off && z5.hidden === false && zp.length === 0, { z0: z0 && z0.off, z1: z1 && z1.off, z2: z2 && z2.off, z3: z3 && z3.off, z4: z4 && z4.off, z5: z5 && z5.off, zp });
    await z.ctx.close();
  }
  await b.close();
  const f = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - f}/${results.length} passed`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
