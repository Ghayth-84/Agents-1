// cal1d: = cal1c (copied) + CAL1d: hint matches ocxBox (technician / confirm-for / account off / waiting), .hero .hint and the
// hero Canceled pill contrast (worst gradient stop AND real screen pixels), light + dark.
// cal1c: fixes after review of CAL1b (W1 hero hint contrast, W2 hint by person, W3 Unassigned key entry, label by status, advBase).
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
const CX = { office: true, reason: 'Canceled by the office', details: 'Customer called to cancel', state: 'awaiting_tech', by: 'Dana Whitfield', at: new Date().toISOString(), techId: 'u_tech1', status: 'en_route' };
const ROLES = ['u_owner', 'u_super', 'u_dispatch', 'u_acct', 'u_tech1', 'u_tech2', 'u_appr'];
const ANSWER_JOB = 'The office canceled this job. Answer the cancel above.';
const ANSWER_HOME = 'The office canceled this job. Open it to answer.';
const WAITING = 'The office canceled this job. Waiting for the technician to confirm.';
const theme = (p, t) => safe(p, x => { lsSet('sr_display', x); if (typeof applyTheme === 'function') applyTheme(); render(); }, t);
const home = async p => { await safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); go('home'); }); await W(p, 500); };
const job = async (p, id) => { await safe(p, i => { while (document.querySelector('#overlays').children.length) closeOverlay(); openJob(i); }, id); await W(p, 400); };
const noRead = p => safe(p, () => { const w = document.querySelector('[data-ocxadvno]'); if (!w) return null; return { label: w.querySelector('button').textContent.trim(), hint: w.querySelector('.hint').textContent, disabled: w.querySelector('button').disabled, inUpnext: !!w.closest('.upnext'), upName: document.querySelector('.upnext .nxname')?.textContent }; });
// Real background of the hint / button: semi-transparent layers composed over every stop of the hero gradient (worst stop counts).
const heroContrast = p => safe(p, () => {
  const w = document.querySelector('.upnext [data-ocxadvno]'); if (!w) return null;
  const layers = (n) => { const out = []; let grad = null; for (let m = n; m; m = m.parentElement) { const cs = getComputedStyle(m);
    if (/gradient/.test(cs.backgroundImage)) { grad = cs.backgroundImage; break; }
    if (!/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor)) { out.push(cs.backgroundColor); if (!/rgba/.test(cs.backgroundColor) || /,\s*1\)$/.test(cs.backgroundColor)) break; } }
    return { out, grad }; };
  const h = w.querySelector('.hint'), b = w.querySelector('button');
  return { hintColor: getComputedStyle(h).color, hint: layers(h), btnColor: getComputedStyle(b).color, btn: layers(b) };
});
const worst = (fg, L) => { // L.out: inner→outer layers; L.grad: gradient on the hero (null if an opaque layer was reached first)
  const stops = L.grad ? (L.grad.match(/rgba?\([^)]+\)/g) || []) : [];
  const bases = stops.length ? stops.map(parse) : [parse(L.out[L.out.length - 1])];
  const layers = stops.length ? L.out.slice() : L.out.slice(0, -1);
  let min = Infinity;
  for (const base of bases) { let c = base.slice(0, 3); for (const l of layers.slice().reverse()) { const x = parse(l); c = mix(x, c, x[3]); }
    let f = parse(fg); if (f[3] < 1) f = mix(f, c, f[3]); min = Math.min(min, ratio(f, c)); }
  return { min: Number(min.toFixed(2)), stops: stops.length, layers: layers.length };
};


const CONFIRM_JOB = 'The office canceled this job. You can confirm for the technician above.';
const CONFIRM_HOME = 'The office canceled this job. Open it to confirm for the technician.';
const TECHOFF = "The office canceled this job. The technician can't answer.";
// What ocxBox shows to the same reader on the same job page.
const boxRead = p => safe(p, () => { const b = document.querySelector('#main [data-ocxbox]');
  return { ask: !!b?.querySelector('[data-ocxask]'), wait: !!b?.querySelector('[data-ocxwait]'), forBtn: !!b?.querySelector('[data-ocxfor]'), techOff: b?.querySelector('[data-ocxtechoff]')?.textContent || null }; });
// Analytic: semi-transparent layers of any element inside the hero, composed over every hero gradient stop (worst stop counts).
const heroLayers = (p, sel) => safe(p, s => { const e = document.querySelector(s); if (!e) return null;
  const out = []; let grad = null; for (let m = e; m; m = m.parentElement) { const cs = getComputedStyle(m);
    if (/gradient/.test(cs.backgroundImage)) { grad = cs.backgroundImage; break; }
    if (!/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor)) { out.push(cs.backgroundColor); if (!/rgba|color\(srgb/.test(cs.backgroundColor) || /,\s*1\)$/.test(cs.backgroundColor)) break; } }
  return { color: getComputedStyle(e).color, L: { out, grad } }; }, sel);
// Real pixels: hide the text (color transparent), screenshot the element box, and measure the text colour against EVERY pixel
// behind it (glows included). Animations are stopped while measuring. Only the text's own box is measured.
async function pixContrast(p, sel) {
  const info = await safe(p, s => { const e = document.querySelector(s); if (!e) return null;
    const st = document.createElement('style'); st.id = 'cal1dfreeze'; st.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}'; document.head.appendChild(st);
    const color = getComputedStyle(e).color; e.dataset.cal1dHide = '1'; e.style.setProperty('color', 'transparent', 'important');
    // the box of the text itself (Range over the element's text), so padding / rounded border pixels are not counted
    const rg = document.createRange(); rg.selectNodeContents(e); const r = rg.getBoundingClientRect();
    return { color, x: r.left, y: r.top, w: Math.max(1, r.width), h: Math.max(1, r.height) }; }, sel);
  if (!info || info.err) return info;
  const buf = await p.screenshot({ clip: { x: info.x, y: info.y, width: info.w, height: info.h } });
  const res = await safe(p, async ([b64, fg]) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    const m = /rgba?\(([^)]+)\)/.exec(fg) || /color\(srgb ([^)]+)\)/.exec(fg); const a = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    const f = /color\(srgb/.test(fg) ? a.slice(0, 3) : a.slice(0, 3).map(v => v / 255);
    const L = c3 => { const g = v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); return 0.2126 * g(c3[0]) + 0.7152 * g(c3[1]) + 0.0722 * g(c3[2]); };
    const lf = L(f); let min = Infinity, at = null, max = 0;
    for (let i = 0; i < d.length; i += 4) { const bg = [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255], lb = L(bg); const r = (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05);
      if (r < min) { min = r; at = [d[i], d[i + 1], d[i + 2]]; } if (r > max) max = r; }
    return { min: Number(min.toFixed(2)), max: Number(max.toFixed(2)), worstBg: at, px: d.length / 4 };
  }, [buf.toString('base64'), info.color]);
  await safe(p, s => { const e = document.querySelector(s); if (e) { e.style.removeProperty('color'); delete e.dataset.cal1dHide; } document.getElementById('cal1dfreeze')?.remove(); }, sel);
  return Object.assign({ color: info.color }, res);
}
(async () => {
  const b = await chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 375, height: 812 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const { page: p, log, ctx } = await open(b, vp);
    await as(p, 'u_owner');
    // test data
    await mk(p, 'k6', 'JOB-8806', 0.1, 'en_route', { canceled: CX });                                        // u_tech1 must answer; Up next for u_tech1
    await mk(p, 'kS', 'JOB-8807', 0.2, 'arrived', { canceled: Object.assign({}, CX, { status: 'arrived', techId: 'u_appr' }), technicianId: 'u_appr', supervisorId: 'u_super', supervisionType: 'direct' });
    await mk(p, 'kU', 'JOB-8811', 0.15, 'en_route', { canceled: Object.assign({}, CX, { techId: 'u_tech2' }), technicianId: 'u_tech2', supervisorId: 'u_tech1', supervisionType: 'direct' }); // u_tech1 supervises (the only field user with a licence for supOnJob)
    await mk(p, 'k10', 'JOB-8810', 7, 'arrived', { canceled: Object.assign({}, CX, { status: 'arrived' }), daysAhead: 5 }); // arrived + office cancel, set directly
    await mk(p, 'kN', 'JOB-8820', 9, 'en_route', { daysAhead: 2 });                                           // normal
    await mk(p, 'kP', 'JOB-8821', 10, 'en_route', { daysAhead: 2, paused: { at: new Date().toISOString(), byId: 'u_tech1', by: 'Test' } }); // paused
    await mk(p, 'kR', 'JOB-8822', 11, 'completion_review', { daysAhead: 2 });                                 // review
    const LATE = new Date(Date.now() - 40 * 60000).toISOString();
    await mk(p, 'kL', 'JOB-8830', 13, 'en_route', { canceled: Object.assign({}, CX, { at: LATE }), daysAhead: 3 });              // 40 min, no answer: owner/supervisor may confirm for the technician
    await mk(p, 'kOff', 'JOB-8831', 14, 'en_route', { canceled: Object.assign({}, CX, { techId: 'u_handy' }), technicianId: 'u_handy', supervisorId: 'u_tech1', supervisionType: 'direct', daysAhead: 3 }); // u_handy's account is turned off below; u_tech1 supervises (non-gas job: may not confirm for them)
    await safe(p, async () => { await db.doc('users/u_handy').set(Object.assign({}, userById('u_handy'), { active: false })); await loadAll(); render(); return true; });
    await mk(p, 'kNS', 'JOB-8823', 12, 'working', { daysAhead: 2, technicianId: 'u_appr', supervisorId: 'u_super', supervisionType: 'direct' }); // normal supervised

    // S: can.advance / ocxAdvBlocked give the same results as the CAL1b code (old formulas copied here word for word).
    if (vn === 'phone') {
      let same = true, rows = [], trues = 0, btrues = 0;
      for (const u of ROLES) {
        await as(p, u);
        const r = await safe(p, ids => ids.map(i => { const j = jobById(i);
          const OLD = !isClosed(j) && j.status!=="completion_review" && !isPaused(j) && !ocxIsOffice(j) && fieldOk(me(), j) && soloJobOk(j) && (((S.role==="owner" || S.role==="supervisor") && jobInScope(j)) || (isField() && j.technicianId===S.userId) || supOnJob(j));
          const OLDB = ocxIsOffice(j) && !isClosed(j) && j.status!=="completion_review" && !isPaused(j) && fieldOk(me(), j) && soloJobOk(j) && (((S.role==="owner" || S.role==="supervisor") && jobInScope(j)) || (isField() && j.technicianId===S.userId) || supOnJob(j));
          return { i, paused: isPaused(j), adv: can.advance(j), OLD, blk: ocxAdvBlocked(j), OLDB }; }), ['kN', 'kP', 'kR', 'k6', 'kS', 'kNS', 'kU']);
        if (r.err) { same = false; rows.push({ u, err: r.err }); continue; }
        for (const x of r) { if (x.adv !== x.OLD || x.blk !== x.OLDB) same = false; if (x.adv) trues++; if (x.blk) btrues++; }
        rows.push(u + ': ' + r.map(x => `${x.i}${x.paused ? '(p)' : ''}=${x.adv ? 'A' : '-'}${x.blk ? 'B' : '-'}`).join(' '));
      }
      rows.forEach(x => console.log('  ' + (typeof x === 'string' ? x : JSON.stringify(x))));
      check(`S5: can.advance and ocxAdvBlocked match the CAL1b formulas for 7 roles × normal/paused/review/canceled jobs (A=${trues} true, B=${btrues} true)`, same && trues > 0 && btrues > 0, { trues, btrues });
      const pz = await safe(p, () => isPaused(jobById('kP'))); check('test data: kP really is paused', pz === true, pz);
    }

    for (const th of ['light', 'dark']) {
      await theme(p, th);
      // W1: Up next hint and disabled button on the hero, as the technician
      await as(p, 'u_tech1'); await theme(p, th); await home(p);
      const un = await noRead(p), hc = await heroContrast(p);
      const hr = hc && !hc.err && worst(hc.hintColor, hc.hint), br = hc && !hc.err && worst(hc.btnColor, hc.btn);
      check(`${vn} ${th} W1: Up next hint on the hero >= 4.5:1 (worst gradient stop, real layers)`, un && un.inUpnext && hr && hr.stops >= 2 && hr.min >= 4.5, { hr, color: hc && hc.hintColor });
      check(`${vn} ${th} W1: disabled button text on its own background >= 4.5:1`, br && br.min >= 4.5, { br, color: hc && hc.btnColor });
      // W2 + label: technician
      check(`${vn} ${th} W2: technician Up next hint = "${ANSWER_HOME}"; label for en_route = "Canceled — don't start"`, un && un.hint === ANSWER_HOME && un.label === "Canceled — don't start" && un.disabled, un);
      if (vn === 'phone' && th === 'light') { await safe(p, () => window.scrollTo(0, 0)); await W(p, 200); await p.screenshot({ path: path.join(OUT, 'cal1d_home_phone.png') }); }
      await job(p, 'k6'); const tj = await noRead(p);
      check(`${vn} ${th} W2: technician job details hint = "${ANSWER_JOB}", label "Canceled — don't start"`, tj && tj.hint === ANSWER_JOB && tj.label === "Canceled — don't start", tj);
      await job(p, 'k10'); const ta = await noRead(p);
      check(`${vn} ${th} label: arrived job with an office cancel = "Canceled — no next step"`, ta && ta.label === 'Canceled — no next step' && ta.hint === ANSWER_JOB && ta.disabled, ta);
      // W2: others
      await as(p, 'u_owner'); await theme(p, th);
      await job(p, 'k6'); const oj = await noRead(p);
      check(`${vn} ${th} W2: owner on the technician's job gets the waiting hint`, oj && oj.hint === WAITING && oj.label === "Canceled — don't start", oj);
      await job(p, 'kS'); const os = await noRead(p);
      check(`${vn} ${th} W2: owner on an arrived job: waiting hint, "no next step"`, os && os.hint === WAITING && os.label === 'Canceled — no next step', os);
      await as(p, 'u_super'); await theme(p, th);
      for (const id of ['k6', 'kS']) { await job(p, id); const s = await noRead(p);
        check(`${vn} ${th} W2: supervisor on ${id} gets the waiting hint (not "answer")`, s && s.hint === WAITING, s); }
      await as(p, 'u_appr'); await theme(p, th);
      await job(p, 'kS'); const aj = await noRead(p);
      check(`${vn} ${th} W2: u_appr on own canceled job (must answer) gets "${ANSWER_JOB}"`, aj && aj.hint === ANSWER_JOB && aj.label === 'Canceled — no next step', aj);
      await as(p, 'u_tech1'); await theme(p, th);
      await job(p, 'kU'); const sj = await noRead(p);
      check(`${vn} ${th} W2: u_tech1 as supervisor on the job (supOnJob) gets the waiting hint`, sj && sj.hint === WAITING && sj.label === "Canceled — don't start", sj);
      // A field user's Up next comes from visibleJobs(), which (today) does not list a job they only supervise, so the Up next
      // card cannot show kU to u_tech1. The Up next wording for that case is checked through the same helper the card uses.
      const su = await safe(p, () => ({ inMine: visibleJobs().some(j => j.id === 'kU'), home: ocxAdvNoHint(jobById('kU'), true), own: ocxAdvNoHint(jobById('k6'), true) }));
      check(`${vn} ${th} W2: Up next wording — supervisor-on-job gets the waiting hint, own job gets "Open it to answer" (kU not in u_tech1's Up next list: ${su && su.inMine === false})`, su && su.home === WAITING && su.own === ANSWER_HOME, su);
      await as(p, 'u_tech2'); await theme(p, th);
      await job(p, 'kU'); const t2 = await noRead(p);
      check(`${vn} ${th} W2: u_tech2 on own canceled job gets "${ANSWER_JOB}"`, t2 && t2.hint === ANSWER_JOB, t2);

      // ===== CAL1d: hint matches ocxBox, case by case (job page: hint + ocxBox on the same screen; Up next wording through the same helper)
      {
        const pre = await safe(p, () => ({ handyOff: userById('u_handy')?.active === false, kLlate: ocxPendLate(jobById('kL')), kLgas: gasRules(jobById('kL')), kOffGas: gasRules(jobById('kOff')) }));
        check(`${vn} ${th} CAL1d test data: u_handy account off, kL past 30 min, both non-gas`, pre && pre.handyOff && pre.kLlate && pre.kLgas === false && pre.kOffGas === false, pre);
        // 1. technician who must answer (k6, u_tech1): ocxBox shows the answer box
        await as(p, 'u_tech1'); await theme(p, th); await job(p, 'k6');
        let h = await noRead(p), bx = await boxRead(p);
        check(`${vn} ${th} CAL1d tech: hint "${ANSWER_JOB}" and ocxBox shows the answer box`, h && h.hint === ANSWER_JOB && bx.ask && !bx.forBtn, { h, bx });
        // 2. owner, 30 min late: ocxBox has "Confirm for the technician"
        await as(p, 'u_owner'); await theme(p, th); await job(p, 'kL');
        h = await noRead(p); bx = await boxRead(p);
        let hh = await safe(p, () => ocxAdvNoHint(jobById('kL'), true));
        check(`${vn} ${th} CAL1d owner late: hint "${CONFIRM_JOB}" + ocxBox has the Confirm-for button; Up next wording "${CONFIRM_HOME}"`, h && h.hint === CONFIRM_JOB && bx.wait && bx.forBtn && hh === CONFIRM_HOME, { h, bx, hh });
        await as(p, 'u_super'); await theme(p, th); await job(p, 'kL');
        h = await noRead(p); bx = await boxRead(p);
        check(`${vn} ${th} CAL1d supervisor late: hint "${CONFIRM_JOB}" + ocxBox Confirm-for button`, h && h.hint === CONFIRM_JOB && bx.forBtn, { h, bx });
        // 2b. owner on the account-off job: may confirm now (ocxForOk through ocxTechOff)
        await as(p, 'u_owner'); await theme(p, th); await job(p, 'kOff');
        h = await noRead(p); bx = await boxRead(p);
        check(`${vn} ${th} CAL1d owner, technician account off: hint "${CONFIRM_JOB}" + Confirm-for button + "can't answer" line`, h && h.hint === CONFIRM_JOB && bx.forBtn && /can't answer/.test(bx.techOff || ''), { h, bx });
        // 3. account off, reader may NOT confirm (u_tech1 supervises the non-gas job: ocxForWho needs office)
        await as(p, 'u_tech1'); await theme(p, th); await job(p, 'kOff');
        h = await noRead(p); bx = await boxRead(p);
        hh = await safe(p, () => ({ home: ocxAdvNoHint(jobById('kOff'), true), forOk: ocxForOk(jobById('kOff')) }));
        check(`${vn} ${th} CAL1d tech account off, reader can't confirm: hint "${TECHOFF}" (not "Waiting"), ocxBox says "can't answer", no Confirm-for button`, h && h.hint === TECHOFF && !bx.forBtn && /can't answer/.test(bx.techOff || '') && hh.home === TECHOFF && hh.forOk === false, { h, bx, hh });
        // 4. plain waiting (owner, fresh cancel, technician active): waiting hint, no Confirm-for button
        await as(p, 'u_owner'); await theme(p, th); await job(p, 'k6');
        h = await noRead(p); bx = await boxRead(p);
        check(`${vn} ${th} CAL1d plain waiting: hint "${WAITING}", ocxBox waits, no Confirm-for button, no "can't answer"`, h && h.hint === WAITING && bx.wait && !bx.forBtn && !bx.techOff, { h, bx });
      }
      // ===== CAL1d: contrast on the hero (Up next of u_tech1 = k6, canceled, with the data-custwhy line)
      {
        await as(p, 'u_tech1'); await theme(p, th); await home(p);
        const has = await safe(p, () => ({ why: !!document.querySelector('.hero [data-custwhy]'), pill: !!document.querySelector('.hero .upnext .pill.bad'), whyTxt: document.querySelector('.hero [data-custwhy]')?.textContent }));
        check(`${vn} ${th} CAL1d Up next card has the data-custwhy line and the Canceled pill`, has && has.why && has.pill, has);
        for (const [nm, sel] of [['data-custwhy hint', '.hero [data-custwhy]'], ['ocxadv hint', '.hero [data-ocxadvno] .hint'], ['Canceled pill', '.hero .upnext .pill.bad']]) {
          const a = await heroLayers(p, sel), wa = a && !a.err && worst(a.color, a.L), px = await pixContrast(p, sel);
          check(`${vn} ${th} CAL1d ${nm}: >= 4.5:1 (worst gradient stop / opaque bg ${wa && wa.min}, worst real pixel ${px && px.min})`, wa && (wa.stops >= 2 || (a.L.grad === null && a.L.out.length >= 1)) && wa.min >= 4.5 && px && px.min >= 4.5, { color: a && a.color, wa, px });
        }
        const pc = await safe(p, () => getComputedStyle(document.querySelector('.hero .upnext .pill.bad')).color);
        check(`${vn} ${th} CAL1d hero pill is the hero override (white text)`, pc === 'rgb(255, 255, 255)', pc);
      }
      // ===== CAL1d: pills and hints outside the hero are unchanged (job page Canceled pill uses var(--bad); a job-page hint uses var(--text-dim))
      {
        await as(p, 'u_owner'); await theme(p, th); await job(p, 'k6');
        const r = await safe(p, () => { const pl = document.querySelector('#main .pill.bad'), hi = document.querySelector('#main [data-ocxbox] .hint');
          const v = n => { const x = document.createElement('i'); x.style.color = `var(--${n})`; document.body.appendChild(x); const c = getComputedStyle(x).color; x.remove(); return c; };
          return { pill: pl && getComputedStyle(pl).color, bad: v('bad'), hint: hi && getComputedStyle(hi).color, dim: v('text-dim'), inHero: !!pl?.closest('.hero') }; });
        check(`${vn} ${th} CAL1d outside the hero: pill.bad = var(--bad), .hint = var(--text-dim)`, r && r.pill === r.bad && r.hint === r.dim && !r.inHero, r);
      }

      // W3: Unassigned key entry (desktop Month only)
      if (vn === 'desktop') {
        for (const [u, tech, want] of [['u_owner', '', true], ['u_tech1', '', false], ['u_appr', '', false], ['u_appr', 'u_tech1', false]]) {
          await as(p, u); await theme(p, th); await cal(p, 'month', tech); await W(p, 500);
          const r = await safe(p, () => ({ seesUn: seesUnassigned(), key: !!document.querySelector('#main [data-calkey]'), un: !!document.querySelector('#main [data-ckm="un"]'), unLines: calUnassigned().length }));
          check(`desktop ${th} W3: ${u} Month (tech "${tech}") — Unassigned key entry ${want ? 'shown' : 'hidden'}`, r && r.key && r.un === want && (want ? r.seesUn : !r.seesUn), r);
        }
        await safe(p, () => { const c = calState(); c.tech = ''; c.view = 'week'; });
      }
    }
    const pe = log.filter(l => /pageerror/.test(l));
    check(`${vn}: no page errors`, pe.length === 0, pe);
    await ctx.close();
  }
  await b.close();
  const f = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - f}/${results.length} passed`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
