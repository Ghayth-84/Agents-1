// rt1: red tag quick screen (new red tag): photos of the paper tag + note, learning tip, 4 quick questions, tick list,
// everything else under "More details". Phone (390x844) + desktop (1280x800).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const png = n => ({ name: n, mimeType: 'image/png', buffer: PNG });
const DESC = '(no description typed — see tag photo)';
// RT3: the owner-approved ROADMAP tip text (4 questions)
const TIP = "The app can't read handwriting. Your answers let it: (1) link the tag to the right appliance, (2) start the red IMMEDIATE alarm if it is an immediate hazard (the office is told about every red tag), (3) show MAIN GAS OFF to everyone who goes to this address when the main gas or the utility shut it off, (4) know if the tag is on the appliance or needs a follow-up. Your photo stays the official record.";

const F = '#overlays form.rtpage';
const openNew = async (p, job) => { await p.evaluate(j => { while (document.querySelector('#overlays').children.length) closeOverlay(); redTagPage(jobById(j), null); }, job || 'j2'); await W(p, 400); };
const closeAll = p => p.evaluate(() => { const ov = document.querySelector('#overlays .overlay'); if (ov) ov._keep = false; while (document.querySelector('#overlays').children.length) closeOverlay(); });
const hzIds = p => p.evaluate(async () => (await db.collection('hazards').get()).docs.map(d => d.id));
const newHz = async (p, before) => p.evaluate(async b => (await db.collection('hazards').get()).docs.map(d => Object.assign({ id: d.id }, d.data())).filter(x => !b.includes(x.id)), before);
const review = async p => { await p.click('#overlays [data-review]'); await W(p, 300); };
const missing = p => p.evaluate(() => [...document.querySelectorAll('#overlays [data-confirm] .callout.bad b')].map(x => x.parentElement.textContent).join(' '));
const confirmSave = async p => { await p.click('#overlays [data-mfc]:not([hidden]) button:visible >> text=/Save as incomplete|I confirm/'); await p.waitForFunction(() => !document.querySelector('#overlays form.rtpage'), null, { timeout: 8000 }).catch(() => {}); await W(p, 500); };
const openMore = p => p.evaluate(() => { const d = document.querySelector('#overlays details[data-more]'); d.open = true; });
// Stored record without what differs between two saves (id, save time, upload ids / urls).
const norm = r => { const o = JSON.parse(JSON.stringify(r)); const at = o.at; delete o.id;
  // writtenNoticeDueAt is the save time + 14 days (set by the save itself)
  if (o.writtenNoticeDueAt === new Date(new Date(at).getTime() + 14 * 864e5).toISOString()) o.writtenNoticeDueAt = '<SAVE-TIME+14d>';
  const walk = x => { if (Array.isArray(x)) return x.map(walk); if (x && typeof x === 'object'){ for (const k of Object.keys(x)) x[k] = walk(x[k]); return x; } return x === at ? '<SAVE-TIME>' : x; };
  o.attachments = (o.attachments || []).map(a => ({ kind: a.kind, label: a.label, note: a.note, name: a.name, contentType: a.contentType }));
  return walk(o); };
const diff = (a, b) => { const ks = new Set(Object.keys(a).concat(Object.keys(b))); return [...ks].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => ({ k, quick: a[k], more: b[k] })); };
const qClick = (p, sel) => p.click('#overlays ' + sel);
const fs = require('fs');

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const { page: p, log, ctx } = await h.open(b, vp);
    p.on('dialog', d => d.accept().catch(() => {}));
    await p.evaluate(() => setUser('u_tech1', true)); await W(p, 300);
    await p.evaluate(() => { for (let i = localStorage.length - 1; i >= 0; i--){ const k = localStorage.key(i); if (k && k.startsWith('sr_rttip_')) localStorage.removeItem(k); } });

    // ---------- 1. quick screen + tip (open the first 3 times, then folded) ----------
    const tips = [];
    for (let i = 0; i < 4; i++){
      await openNew(p);
      tips.push(await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); const t = f.querySelector('details[data-tip]');
        return { open: t.open, sum: t.querySelector('summary').textContent.trim(), body: t.querySelector('p').textContent.trim() }; }));
    }
    const vis = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); const v = x => !!x && x.getClientRects().length > 0 && (!x.checkVisibility || x.checkVisibility());
      return { quick: v(f.querySelector('[data-quick]')), moreOpen: f.querySelector('details[data-more]').open, sec: [...f.querySelectorAll('.rtsec')].some(v),
        eqBtns: [...f.querySelectorAll('[data-qeq] [data-eq]')].map(x => x.dataset.eq + '=' + x.textContent), photoF: v(f.querySelector('[data-barF] [data-k=photo]')), photoB: v(f.querySelector('[data-barB] [data-k=photo]')),
        otherKinds: [...f.querySelectorAll('[data-barF] [data-k]')].filter(x => x.dataset.k !== 'photo').some(v), ticks: [...f.querySelectorAll('[data-qtick]')].map(x => x.closest('label').textContent.trim()),
        heads: [...f.querySelectorAll('[data-quick] .rtq > h4')].map(x => x.textContent.trim()),
        lvl: f.level.value, lvlOpts: [...f.level.options].map(o => o.value + '=' + o.textContent), lvlPressed: [...f.querySelectorAll('[data-qlvl] [aria-pressed=true]')].length,
        attPressed: [...f.querySelectorAll('[data-qatt] [aria-pressed=true]')].length, out: f.querySelector('input[name=outcome]:checked')?.value || '',
        aria: [f.querySelector('[data-barF] [data-k=photo]').getAttribute('aria-label'), f.querySelector('[data-barB] [data-k=photo]').getAttribute('aria-label')] }; });
    check(vn + ' quick screen shows for a new red tag; More details folded; only the Photo button in the tag bars; appliance list + Not linked', vis.quick && !vis.moreOpen && !vis.sec && vis.photoF && vis.photoB && !vis.otherKinds && vis.eqBtns.length === 2 && vis.eqBtns[0] === '=Not linked' && /^e4=/.test(vis.eqBtns[1]) && vis.ticks.join('|') === 'Customer told|Gas utility called|Written notice given to the customer', vis);
    check(vn + ' RT2 IMMEDIATE starts EMPTY (no Q2 button pressed; More details level = "Choose…"); Q4 "Tag attached" starts empty; questions numbered 1–4', vis.lvl === '' && vis.lvlPressed === 0 && vis.lvlOpts.join('|') === '=Choose…|immediate=Immediate hazard|not_immediate=No immediate hazard' && vis.attPressed === 0 && vis.out === ''
      && vis.heads.join('|') === 'Photos of the paper red tag|1. Which appliance?|2. IMMEDIATE hazard?|3. Gas shut off?|4. Tag attached to the appliance?|Tick what you did', vis);
    check(vn + ' RT2 the two quick Photo buttons are named "Photo of tag front" / "Photo of tag back"', vis.aria[0] === 'Photo of tag front' && vis.aria[1] === 'Photo of tag back', vis.aria);
    check(vn + ' RT3 tip: open the first 3 times, folded the 4th; new ROADMAP text exactly ("ⓘ Why these 4 questions?")', tips[0].open && tips[1].open && tips[2].open && !tips[3].open && tips.every(t => t.sum === 'ⓘ Why these 4 questions?' && t.body === TIP), tips.map(t => t.open));
    await closeAll(p);
    // tip per user: another user still sees it open
    await p.evaluate(() => setUser('u_super', true)); await W(p, 200);
    await openNew(p);
    const tipOther = await p.evaluate(() => document.querySelector('#overlays details[data-tip]').open);
    await closeAll(p); await p.evaluate(() => setUser('u_tech1', true)); await W(p, 200);
    // storage blocked -> open
    await openNew(p);
    const tipBlocked = await p.evaluate(() => { const o = Storage.prototype.getItem; Storage.prototype.getItem = () => { throw new Error('blocked'); };
      try { while (document.querySelector('#overlays').children.length) closeOverlay(); redTagPage(jobById('j2'), null); return document.querySelector('#overlays details[data-tip]').open; } finally { Storage.prototype.getItem = o; } });
    check(vn + ' tip: counted per user (another user: open); storage blocked: open', tipOther && tipBlocked, { tipOther, tipBlocked });
    await closeAll(p);

    // ---------- 2. no horizontal scroll at this width, touch targets >= 44 px ----------
    await openNew(p);
    if (vn === 'phone') await p.screenshot({ path: h.DIR + '/rt1_phone_top.png', fullPage: false });
    await qClick(p, '[data-qgas] [data-v=yes]'); await W(p, 100);
    const lay = async () => p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); const m = f.closest('.modal') || f;
      const small = [...f.querySelectorAll('[data-quick] .qbtns .btn, [data-quick] .qtick, [data-quick] [data-qchg], [data-barF] [data-k=photo], [data-barB] [data-k=photo], details[data-tip] > summary, details[data-more] > summary')].filter(x => x.getClientRects().length && x.getBoundingClientRect().height < 44).map(x => x.textContent.trim().slice(0, 30));
      return { docW: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, mW: m.scrollWidth, mCw: m.clientWidth, small }; });
    const l1 = await lay();
    await openMore(p); await W(p, 100);
    const l2 = await lay();
    check(vn + ' no horizontal scroll (quick screen and with More details open); quick touch targets >= 44 px', l1.docW <= l1.cw && l1.mW <= l1.mCw && l2.docW <= l2.cw && l2.mW <= l2.mCw && !l1.small.length, { l1, l2 });
    if (vn === 'phone') await p.screenshot({ path: h.DIR + '/rt1_phone_quick.png', fullPage: false });
    await closeAll(p);
    // RT2: 320 px wide (smallest phones): no horizontal scroll with every new quick part shown (times, warnings, Q4 reason)
    if (vn === 'phone') {
      await p.setViewportSize({ width: 320, height: 640 }); await W(p, 200);
      await openNew(p);
      await p.click('#overlays [data-review]'); await W(p, 200); // Q2 warning shown
      await qClick(p, '[data-qgas] [data-v=yes]'); // gas warning shown
      const n0 = await lay();
      await qClick(p, '[data-qso=appliance]'); await qClick(p, '[data-qso=meter]'); await qClick(p, '[data-qso=utility]');
      await p.click('#overlays [data-qtick=customerVerbal]'); await p.click('#overlays [data-qtick=utilityVerbal]'); await p.click('#overlays [data-qtick=copyLeft]');
      await qClick(p, '[data-qatt] [data-v=not_attached]');
      await p.setInputFiles('#overlays [data-barF] label[data-k=photo] input', [png('a-very-long-file-name-for-the-tag-front-photo-taken-on-site.png')]); await W(p, 200);
      const n1 = await lay();
      await openMore(p); await W(p, 100);
      const n2 = await lay();
      check(vn + ' RT2 320 px: no horizontal scroll (warnings, times, Q4 reason, a photo; More details closed and open); quick touch targets >= 44 px', [n0, n1, n2].every(l => l.docW <= l.cw && l.mW <= l.mCw) && !n0.small.length && !n1.small.length, { n0, n1, n2 });
      if (vn === 'phone') await p.screenshot({ path: h.DIR + '/rt2_phone320.png', fullPage: false });
      await closeAll(p);
      await p.setViewportSize(vp); await W(p, 200);
    }

    // ---------- 3. each quick answer sets the right fields (live, both ways) ----------
    await openNew(p);
    await qClick(p, '[data-qeq] [data-eq=""]'); await qClick(p, '[data-qlvl] [data-v=not_immediate]');
    let f1 = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); return { eq: f.equipmentId.value, lvl: f.level.value, pr: [...f.querySelectorAll('[data-qeq] [aria-pressed=true],[data-qlvl] [aria-pressed=true]')].map(x => x.textContent) }; });
    await qClick(p, '[data-qeq] [data-eq=e4]'); await qClick(p, '[data-qlvl] [data-v=immediate]');
    let f2 = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); return { eq: f.equipmentId.value, lvl: f.level.value }; });
    // More details -> quick
    await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.level.value = 'not_immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true })); f.equipmentId.value = ''; f.equipmentId.dispatchEvent(new Event('change', { bubbles: true })); });
    let f3 = await p.evaluate(() => [...document.querySelectorAll('#overlays [data-qeq] [aria-pressed=true],#overlays [data-qlvl] [aria-pressed=true]')].map(x => x.textContent));
    check(vn + ' Q1/Q2 buttons set equipmentId / level, and More details changes show on the buttons', f1.eq === '' && f1.lvl === 'not_immediate' && f1.pr.join() === 'Not linked,No' && f2.eq === 'e4' && f2.lvl === 'immediate' && f3.join() === 'Not linked,No', { f1, f2, f3 });
    // Q3 gas
    await qClick(p, '[data-qgas] [data-v=yes]');
    const g0 = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); return { kinds: !f.querySelector('[data-qkinds]').hidden, any: f.so_appliance.checked || f.so_meter.checked || f.so_utility.checked, none: f.so_none.checked }; });
    await qClick(p, '[data-qso=appliance]'); await qClick(p, '[data-qso=utility]');
    const g1 = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); const n = Date.now(); const near = v => !!v && Math.abs(new Date(v).getTime() - n) < 120000;
      return { app: f.so_appliance.checked, util: f.so_utility.checked, meter: f.so_meter.checked, at: near(f.so_at.value), uat: near(f.so_uat.value), atV: f.so_at.value }; });
    // a time already there stays
    await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.so_at.value = toLocalInput(new Date(Date.now() - 30 * 60000).toISOString()); });
    const keepAt = await p.evaluate(() => document.querySelector('#overlays form.rtpage').so_at.value);
    await qClick(p, '[data-qso=meter]');
    const g2 = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); return { meter: f.so_meter.checked, at: f.so_at.value }; });
    await qClick(p, '[data-qso=utility]');
    const g3 = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); return { util: f.so_utility.checked, uat: f.so_uat.value }; });
    check(vn + ' Q3 Yes: shows places; each place ticks so_appliance/so_meter/so_utility with time now (unless a time is there); unticking utility clears the time it set', g0.kinds && !g0.any && !g0.none && g1.app && g1.util && !g1.meter && g1.at && g1.uat && g2.meter && g2.at === keepAt && !g3.util && g3.uat === '', { g0, g1, g2, g3 });
    // No -> so_none, places cleared, reason field shown, mirrors so_noneReason
    await qClick(p, '[data-qgas] [data-v=no]');
    const n1 = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); return { none: f.so_none.checked, any: f.so_appliance.checked || f.so_meter.checked || f.so_utility.checked, reason: !f.querySelector('[data-qnone]').hidden, kinds: !f.querySelector('[data-qkinds]').hidden }; });
    await p.fill('#overlays textarea[name=q_noneReason]', 'Customer refused access to the meter');
    const n2 = await p.evaluate(() => document.querySelector('#overlays form.rtpage').so_noneReason.value);
    await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.so_noneReason.value = 'Typed in More details'; f.so_noneReason.dispatchEvent(new Event('input', { bubbles: true })); });
    const n3 = await p.evaluate(() => document.querySelector('#overlays form.rtpage').q_noneReason.value);
    check(vn + ' Q3 No: so_none ticked, places cleared, reason field shown and kept in sync both ways', n1.none && !n1.any && n1.reason && !n1.kinds && n2 === 'Customer refused access to the meter' && n3 === 'Typed in More details', { n1, n2, n3 });
    await closeAll(p);

    // ---------- 4. ticks set / clear ----------
    await openNew(p);
    const tk = k => p.click(`#overlays [data-qtick=${k}]`);
    await tk('customerVerbal'); await tk('utilityVerbal'); await tk('copyLeft');
    const t1 = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); const r = n => f.querySelector(`input[name="${n}"]:checked`)?.value || null; const n = Date.now(); const near = v => !!v && Math.abs(new Date(v).getTime() - n) < 120000;
      return { cv: r('t_customerVerbal'), cvAt: near(f.t_customerVerbal_at.value), cvM: f.t_customerVerbal_m.value, uv: r('t_utilityVerbal'), uvAt: near(f.t_utilityVerbal_at.value), uvM: f.t_utilityVerbal_m.value, cl: r('t_copyLeft'), uw: r('t_utilityWritten') }; });
    await tk('customerVerbal'); await tk('utilityVerbal'); await tk('copyLeft');
    const t2 = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); const r = n => f.querySelector(`input[name="${n}"]:checked`)?.value || null;
      return { cv: r('t_customerVerbal'), cvAt: f.t_customerVerbal_at.value, uv: r('t_utilityVerbal'), uvAt: f.t_utilityVerbal_at.value, uvM: f.t_utilityVerbal_m.value, cl: r('t_copyLeft') }; });
    check(vn + ' ticks: set Yes + time now (utility: how = Phone, customer: how empty; written notice: Yes); untick clears them', t1.cv === 'yes' && t1.cvAt && t1.cvM === '' && t1.uv === 'yes' && t1.uvAt && t1.uvM === 'Phone' && t1.cl === 'yes' && t1.uw === null
      && t2.cv === null && t2.cvAt === '' && t2.uv === null && t2.uvAt === '' && t2.uvM === '' && t2.cl === null, { t1, t2 });
    // time / how typed in More details are kept by tick + untick; More details Yes shows ticked
    await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.t_customerVerbal_at.value = toLocalInput(new Date(Date.now() - 20 * 60000).toISOString()); f.t_utilityVerbal_m.value = 'Email';
      const y = f.querySelector('input[name=t_copyLeft][value=yes]'); y.checked = true; y.dispatchEvent(new Event('change', { bubbles: true })); });
    const own = await p.evaluate(() => document.querySelector('#overlays form.rtpage').t_customerVerbal_at.value);
    await tk('customerVerbal'); await tk('utilityVerbal');
    const t3 = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); return { at: f.t_customerVerbal_at.value, m: f.t_utilityVerbal_m.value, clTick: f.querySelector('[data-qtick=copyLeft]').checked }; });
    await tk('customerVerbal'); await tk('utilityVerbal');
    const t4 = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); return { at: f.t_customerVerbal_at.value, m: f.t_utilityVerbal_m.value }; });
    check(vn + ' ticks keep a time / how typed under More details; More details "Yes" shows as ticked', t3.at === own && t3.m === 'Email' && t3.clTick && t4.at === own && t4.m === 'Email', { own, t3, t4 });
    await closeAll(p);

    // ---------- 5. description: Tag front photo makes it optional; no photo keeps it required ----------
    await openNew(p);
    await qClick(p, '[data-qlvl] [data-v=not_immediate]'); // RT2: the level must be answered before Review
    await review(p);
    const d0 = await missing(p);
    await p.click('#overlays [data-back]'); await W(p, 200);
    await p.setInputFiles('#overlays [data-barB] label[data-k=photo] input', [png('back.png')]); await W(p, 200);
    await review(p);
    const d1 = await missing(p);
    await p.click('#overlays [data-back]'); await W(p, 200);
    const outB = await p.evaluate(() => document.querySelector('#overlays input[name=outcome]:checked')?.value || '');
    await p.setInputFiles('#overlays [data-barF] label[data-k=photo] input', [png('front.png')]); await W(p, 200);
    const d2s = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); return { out: f.querySelector('input[name=outcome]:checked')?.value, opt: !f.querySelector('[data-descopt]').hidden, label: f.querySelector('[data-barF] select[data-label]').value }; });
    await review(p);
    const d2 = await missing(p);
    const sum2 = await p.evaluate(() => document.querySelector('#overlays [data-sum=hazard]')?.textContent || '');
    check(vn + ' no tag photo (or only Tag back): "hazard description" missing; Tag front photo: not missing, "' + DESC + '" shown in the review; a photo never sets What happened (RT2)', /hazard description/.test(d0) && /hazard description/.test(d1) && !/hazard description/.test(d2) && sum2.includes(DESC) && outB === '' && d2s.out === undefined && d2s.opt && d2s.label === 'Tag front', { d0, d1, d2, sum2, outB, d2s });
    await p.click('#overlays [data-back]'); await W(p, 200);
    // another outcome already chosen stays
    await closeAll(p); await openNew(p);
    await p.evaluate(() => { const o = document.querySelector('#overlays input[name=outcome][value=not_attached]'); o.checked = true; o.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.setInputFiles('#overlays [data-barF] label[data-k=photo] input', [png('front.png')]); await W(p, 200);
    const outKeep = await p.evaluate(() => document.querySelector('#overlays input[name=outcome]:checked')?.value);
    check(vn + ' Tag front photo does not change an outcome already chosen', outKeep === 'not_attached', outKeep);
    await closeAll(p);

    // ---------- 6. gas No needs a reason ----------
    await openNew(p);
    await qClick(p, '[data-qlvl] [data-v=immediate]'); // RT2: the level must be answered before Review
    await qClick(p, '[data-qgas] [data-v=no]');
    await review(p);
    const r0 = await missing(p);
    await p.click('#overlays [data-back]'); await W(p, 200);
    await p.fill('#overlays textarea[name=q_noneReason]', 'Customer refused');
    await review(p);
    const r1 = await missing(p);
    check(vn + ' gas No: "reason the gas was not shut off" missing until the reason is typed in the quick screen', /reason the gas was not shut off/.test(r0) && !/reason the gas was not shut off/.test(r1), { r0, r1 });
    await closeAll(p);

    // ---------- 7. same answers -> same stored record (quick screen vs More details) ----------
    // A: immediate, appliance e4, gas off at appliance valve + main at meter, all 3 ticks, Tag front photo, no note.
    let before = await hzIds(p);
    await openNew(p);
    await p.setInputFiles('#overlays [data-barF] label[data-k=photo] input', [png('tagfront.png')]); await W(p, 200);
    await qClick(p, '[data-qeq] [data-eq=e4]'); await qClick(p, '[data-qlvl] [data-v=immediate]'); await qClick(p, '[data-qatt] [data-v=attached]');
    await qClick(p, '[data-qgas] [data-v=yes]'); await qClick(p, '[data-qso=appliance]'); await qClick(p, '[data-qso=meter]');
    await p.click('#overlays [data-qtick=customerVerbal]'); await p.click('#overlays [data-qtick=utilityVerbal]'); await p.click('#overlays [data-qtick=copyLeft]');
    await review(p);
    const mA = await missing(p);
    await confirmSave(p);
    const qa = (await newHz(p, before))[0];
    before = await hzIds(p);
    await openNew(p);
    await openMore(p);
    await p.evaluate(a => { const f = document.querySelector('#overlays form.rtpage'); const fire = (x, e) => x.dispatchEvent(new Event(e || 'change', { bubbles: true }));
      const o = f.querySelector('input[name=outcome][value=attached]'); o.checked = true; fire(o);
      f.equipmentId.value = 'e4'; fire(f.equipmentId); f.level.value = 'immediate'; fire(f.level);
      // RT2: the description is NOT typed here (the stored record adds the text itself, as on the quick screen)
      f.so_appliance.checked = true; fire(f.so_appliance); f.so_meter.checked = true; fire(f.so_meter); f.so_at.value = toLocalInput(a.shutoff.at);
      for (const [k, fld] of [['customerVerbal', 'customerInformedAt'], ['utilityVerbal', 'distributorNotifiedAt']]){ const y = f.querySelector(`input[name=t_${k}][value=yes]`); y.checked = true; fire(y); f.elements[`t_${k}_at`].value = toLocalInput(a[fld]); }
      f.t_utilityVerbal_m.value = 'Phone';
      const c = f.querySelector('input[name=t_copyLeft][value=yes]'); c.checked = true; fire(c); }, qa);
    await p.setInputFiles('#overlays [data-bar1] label[data-k=photo] input', [png('tagfront.png')]); await W(p, 200);
    await p.selectOption('#overlays [data-bar1] select[data-label]', 'Tag front');
    await review(p);
    await confirmSave(p);
    const ma = (await newHz(p, before))[0];
    const dA = qa && ma ? diff(norm(qa), norm(ma)) : ['missing record'];
    check(vn + ' A (immediate, appliance + meter off, all ticks, Tag front, no note): saved complete; quick record == More details record', !mA && qa && ma && !dA.length && qa.description === DESC && ma.description === DESC && qa.shutoff.appliance && qa.shutoff.meter && qa.gasShutOff && qa.tagAffixed && qa.userNoticeGiven && qa.told.utilityVerbal.method === 'Phone' && qa.told.customerVerbal.method === '', { mA, dA, desc: qa?.description });
    fs.writeFileSync(h.DIR + `/rt1_${vn}_recA.json`, JSON.stringify({ quick: qa, more: ma }, null, 1));
    // B: no immediate hazard, Not linked, gas NOT shut off + reason, note typed, utility confirmed? no; no ticks, no photo -> incomplete
    before = await hzIds(p);
    await openNew(p);
    await qClick(p, '[data-qeq] [data-eq=""]'); await qClick(p, '[data-qlvl] [data-v=not_immediate]'); await qClick(p, '[data-qgas] [data-v=no]');
    await p.fill('#overlays textarea[name=q_noneReason]', 'Customer refused');
    await p.fill('#overlays textarea[name=q_note]', 'Flue pipe disconnected at the draft hood');
    await review(p);
    const mB = await missing(p);
    await confirmSave(p);
    const qb = (await newHz(p, before))[0];
    before = await hzIds(p);
    await openNew(p); await openMore(p);
    await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); const fire = (x, e) => x.dispatchEvent(new Event(e || 'change', { bubbles: true }));
      f.equipmentId.value = ''; fire(f.equipmentId); f.level.value = 'not_immediate'; fire(f.level);
      f.description.value = 'Flue pipe disconnected at the draft hood'; fire(f.description, 'input');
      f.so_none.checked = true; fire(f.so_none); f.so_noneReason.value = 'Customer refused'; fire(f.so_noneReason, 'input'); });
    await review(p);
    await confirmSave(p);
    const mb = (await newHz(p, before))[0];
    const dB = qb && mb ? diff(norm(qb), norm(mb)) : ['missing record'];
    check(vn + ' B (not immediate, not linked, gas NOT off + reason, note, no ticks): saved INCOMPLETE; quick record == More details record', /Missing/.test(mB) && qb && mb && !dB.length && qb.description === 'Flue pipe disconnected at the draft hood' && qb.shutoff.none && qb.shutoff.noneReason === 'Customer refused' && qb.hazardLevel === 'not_immediate' && !qb.equipmentId, { mB, dB });
    // C: utility confirmed off only + customer tick only
    before = await hzIds(p);
    await openNew(p);
    await p.fill('#overlays textarea[name=q_note]', 'Gas leak at the valve');
    await qClick(p, '[data-qlvl] [data-v=immediate]'); // RT2: was the default before
    await qClick(p, '[data-qgas] [data-v=yes]'); await qClick(p, '[data-qso=utility]'); await p.click('#overlays [data-qtick=customerVerbal]');
    await review(p); await confirmSave(p);
    const qc = (await newHz(p, before))[0];
    before = await hzIds(p);
    await openNew(p); await openMore(p);
    await p.evaluate(a => { const f = document.querySelector('#overlays form.rtpage'); const fire = (x, e) => x.dispatchEvent(new Event(e || 'change', { bubbles: true }));
      f.description.value = 'Gas leak at the valve'; fire(f.description, 'input'); f.level.value = 'immediate'; fire(f.level); // RT2: was the default before
      f.so_utility.checked = true; fire(f.so_utility); f.so_uat.value = toLocalInput(a.shutoff.utilityAt);
      const y = f.querySelector('input[name=t_customerVerbal][value=yes]'); y.checked = true; fire(y); f.t_customerVerbal_at.value = toLocalInput(a.customerInformedAt); }, qc);
    await review(p); await confirmSave(p);
    const mc = (await newHz(p, before))[0];
    const dC = qc && mc ? diff(norm(qc), norm(mc)) : ['missing record'];
    check(vn + ' C (utility confirmed off, customer told): quick record == More details record; MAIN GAS OFF', qc && mc && !dC.length && qc.shutoff.utility && !qc.shutoff.appliance && qc.gasShutOff && (await p.evaluate(id => mainGasOff(S.hazards.find(x => x.id === id) || {}), qc.id)), { dC });

    // ---------- 8. R12: immediate + missing R1–R3 still blocks job close ----------
    before = await hzIds(p);
    await openNew(p);
    await p.setInputFiles('#overlays [data-barF] label[data-k=photo] input', [png('f.png')]); await W(p, 200);
    await qClick(p, '[data-qlvl] [data-v=immediate]'); await qClick(p, '[data-qgas] [data-v=yes]'); await qClick(p, '[data-qso=appliance]');
    await p.click('#overlays [data-qtick=utilityVerbal]'); // customer NOT told
    await review(p); await confirmSave(p);
    const r12 = (await newHz(p, before))[0];
    await W(p, 500);
    const blk = await p.evaluate(id => { const hz = S.hazards.find(x => x.id === id); const it = completionItems(jobById('j2')).find(x => /red tag steps 1–3/.test(x.label));
      return { inS: !!hz, miss: hz ? immStepsMissing(hz) : null, item: it ? { ok: it.ok, safety: it.safety } : null, inc: hz ? missingText(hz) : '' }; }, r12?.id);
    check(vn + ' R12: immediate red tag from the quick screen with customer not told -> job close blocked (steps 1–3 item not ok, safety)', r12 && blk.inS && blk.miss && blk.item && blk.item.ok === false && blk.item.safety === true && /customer told/.test(blk.inc), blk);

    // ---------- 9. "I had to leave the site" from the quick screen ----------
    before = await hzIds(p);
    await openNew(p);
    await qClick(p, '[data-qlvl] [data-v=immediate]'); await qClick(p, '[data-qgas] [data-v=yes]'); await qClick(p, '[data-qso=meter]');
    await p.click('#overlays [data-leave]'); await W(p, 300);
    await p.check('#overlays input[name=why][value=fire]');
    await p.click('#overlays button:has-text("Save now")');
    await p.waitForFunction(() => !document.querySelector('#overlays form.rtpage'), null, { timeout: 8000 }).catch(() => {}); await W(p, 500);
    const lv = (await newHz(p, before))[0];
    check(vn + ' had to leave: saved at once, INCOMPLETE, with the quick answers (main gas at meter + time, immediate)', lv && lv.leftSite && lv.leftSite.reason === 'fire' && lv.shutoff.meter && !!lv.shutoff.at && lv.hazardLevel === 'immediate' && (await p.evaluate(id => { const hz = S.hazards.find(x => x.id === id); return !!hz && rtMissing(hz).length > 0 && mainGasOff(hz); }, lv?.id)), lv && { leftSite: lv.leftSite, so: lv.shutoff });

    // ---------- 10. draft put back: Tag front / Tag back photos go back to the quick screen ----------
    const dr = await p.evaluate(() => { while (document.querySelector('#overlays').children.length) closeOverlay();
      const url = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
      redTagPage(jobById('j2'), null, { at: new Date().toISOString(), by: 'Jordan Cole', byId: 'u_tech1', jobId: 'j2', r: Object.assign(rtFormState(null), { hazardLevel: 'not_immediate', tagOutcome: 'attached' }),
        items: [{ kind: 'photo', label: 'Tag front', note: '', url, name: 'f.png', type: 'image/png' }, { kind: 'photo', label: 'Tag back', note: '', url, name: 'b.png', type: 'image/png' }, { kind: 'photo', label: 'Close-up', note: '', url, name: 'c.png', type: 'image/png' }] });
      const f = document.querySelector('#overlays form.rtpage');
      return { F: f.querySelectorAll('[data-barF] .attitem').length, B: f.querySelectorAll('[data-barB] .attitem').length, one: f.querySelectorAll('[data-bar1] .attitem').length, lvl: [...f.querySelectorAll('[data-qlvl] [aria-pressed=true]')].map(x => x.textContent).join() }; });
    check(vn + ' draft put back: Tag front / Tag back in the quick screen, Close-up in section 3; answers shown on the buttons', dr.F === 1 && dr.B === 1 && dr.one === 1 && dr.lvl === 'No', dr);
    await closeAll(p);

    // ---------- 11. editing a saved red tag: today's form (no quick screen, no More details fold) ----------
    const ed = await p.evaluate(id => { while (document.querySelector('#overlays').children.length) closeOverlay(); const hz = S.hazards.find(x => x.id === id); redTagPage(jobById('j2'), hz);
      const f = document.querySelector('#overlays form.rtpage'); const v = x => !!x && x.getClientRects().length > 0 && (!x.checkVisibility || x.checkVisibility());
      return { quick: !!f.querySelector('[data-quick]'), more: !!f.querySelector('details[data-more]'), tip: !!f.querySelector('[data-tip]'), secs: [...f.querySelectorAll('.rtsec')].filter(v).length, title: f.querySelector('.mh, h2, h3')?.textContent || '' }; }, qa?.id);
    check(vn + ' editing a saved red tag shows today\'s form (5 sections visible, no quick screen / tip / fold)', !ed.quick && !ed.more && !ed.tip && ed.secs === 5, ed);
    await closeAll(p);
    const g3f = await p.evaluate(() => { while (document.querySelector('#overlays').children.length) closeOverlay(); hazardReportForm(jobById('j2')); const o = document.querySelector('#overlays'); const r = { quick: !!o.querySelector('[data-quick]'), form: !!o.querySelector('form') }; while (o.children.length) closeOverlay(); return r; });
    check(vn + ' G3 hazard report form unchanged (no quick screen)', g3f.form && !g3f.quick, g3f);

    // ================= RT2 =================
    const toastsT = () => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent.trim()));
    const clearT = () => p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
    const fst = () => p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); if (!f) return null; const sec = f.querySelector('[data-qsec="lvl"]'); const r = sec.getBoundingClientRect();
      return { open: true, confirm: !f.querySelector('[data-confirm]').hidden, warn: !f.querySelector('[data-qlvlwarn]').hidden, miss: sec.classList.contains('miss'), inView: r.bottom > 0 && r.top < innerHeight, focusQ2: !!document.activeElement?.closest('[data-qlvl]'), focusGroup: !!document.activeElement?.matches('[data-qlvl]'), leaveBox: !!document.querySelector('#overlays input[name=why]') }; });
    const blockedOk = (s, tt) => !!s && s.warn && s.miss && s.inView && s.focusQ2 && !s.confirm && !s.leaveBox && tt.some(t => /Tap IMMEDIATE Yes or No to save\./.test(t));

    // ---------- 13a. empty level: Review and save + I had to leave are blocked (only the level is asked for) ----------
    before = await hzIds(p);
    await openNew(p); await clearT();
    await p.evaluate(() => document.querySelector('#overlays form.rtpage').closest('.modal, .overlay')?.scrollTo?.(0, 99999));
    await p.click('#overlays [data-review]'); await W(p, 300);
    const bl1 = await fst(), tt1 = await toastsT();
    await clearT();
    await p.click('#overlays [data-leave]'); await W(p, 400);
    const bl2 = await fst(), tt2 = await toastsT();
    const n13a = (await newHz(p, before)).length;
    check(vn + ' RT2 empty IMMEDIATE: "Review and save" blocked (no review screen; "Tap IMMEDIATE Yes or No to save."; Q2 highlighted, in view, focused)', blockedOk(bl1, tt1), { bl1, tt1 });
    check(vn + ' RT2 empty IMMEDIATE: "I had to leave the site" blocked with the one prompt (no leave box), nothing saved', blockedOk(bl2, tt2) && n13a === 0, { bl2, tt2, n13a });
    check(vn + ' RT3 the blocked save focuses the Q2 group itself, not its Yes button (an Enter can\'t record IMMEDIATE)', bl1.focusGroup && bl2.focusGroup, { bl1, bl2 });
    { // RT3: Enter on the focused group records nothing
      await p.keyboard.press('Enter'); await W(p, 150);
      const lvE = await p.evaluate(() => document.querySelector('#overlays form.rtpage').level.value);
      check(vn + ' RT3 Enter on the focused Q2 group leaves IMMEDIATE unanswered', lvE === '', { lvE }); }
    // answering only the level is enough for "I had to leave"
    await qClick(p, '[data-qlvl] [data-v=not_immediate]');
    const after13 = await fst();
    await p.click('#overlays [data-leave]'); await W(p, 300);
    await p.check('#overlays input[name=why][value=fire]');
    await p.click('#overlays button:has-text("Save now")');
    await p.waitForFunction(() => !document.querySelector('#overlays form.rtpage'), null, { timeout: 8000 }).catch(() => {}); await W(p, 500);
    const lv2 = (await newHz(p, before));
    check(vn + ' RT2 after tapping No: warning gone; "I had to leave" then saves with nothing else answered (level not_immediate)', !after13.warn && !after13.miss && lv2.length === 1 && lv2[0].hazardLevel === 'not_immediate' && !!lv2[0].leftSite, { after13, n: lv2.length, lvl: lv2[0]?.hazardLevel });

    // ---------- 13b. level cleared on the review screen: "Save as incomplete" and "I confirm" are blocked ----------
    before = await hzIds(p);
    await openNew(p);
    await qClick(p, '[data-qlvl] [data-v=immediate]'); await review(p);
    const incVis = await p.evaluate(() => !document.querySelector('#overlays [data-inc]').hidden);
    await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.level.value = ''; f.level.dispatchEvent(new Event('change', { bubbles: true })); });
    await clearT(); await p.click('#overlays [data-inc]'); await W(p, 500);
    const bl3 = await fst(), tt3 = await toastsT();
    await qClick(p, '[data-qlvl] [data-v=immediate]');
    await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.level.value = ''; f.level.dispatchEvent(new Event('change', { bubbles: true })); });
    await clearT(); await p.evaluate(() => { const x = document.querySelector('#overlays [data-ok]'); x.hidden = false; x.click(); }); await W(p, 500);
    const bl4 = await fst(), tt4 = await toastsT();
    check(vn + ' RT2 empty IMMEDIATE: "Save as incomplete" and "I confirm — save" are blocked too (nothing saved, never mapped to immediate)', incVis && blockedOk(bl3, tt3) && blockedOk(bl4, tt4) && (await newHz(p, before)).length === 0, { incVis, bl3, tt3, bl4, tt4 });
    await closeAll(p);

    // ---------- 13c. a draft with no level: put back empty; sending it is blocked until answered ----------
    before = await hzIds(p);
    const tipK = await p.evaluate(() => localStorage.getItem('sr_rttip_' + mode + '_' + S.userId));
    await p.evaluate(() => { while (document.querySelector('#overlays').children.length) closeOverlay();
      redTagPage(jobById('j2'), null, { at: new Date().toISOString(), by: 'Jordan Cole', byId: 'u_tech1', jobId: 'j2', newHzId: 'hz_rt2draft' + Math.random().toString(36).slice(2, 7), newHzTried: false,
        r: Object.assign(rtFormState(null), { hazardLevel: '', description: 'Draft no level', tagOutcome: 'attached' }), items: [] }); });
    await W(p, 300);
    const dl = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); return { lvl: f.level.value, pr: f.querySelectorAll('[data-qlvl] [aria-pressed=true]').length }; });
    await clearT(); await p.click('#overlays [data-review]'); await W(p, 300);
    const bl5 = await fst(), tt5 = await toastsT();
    await clearT(); await p.click('#overlays [data-leave]'); await W(p, 300);
    const bl6 = await fst(), tt6 = await toastsT();
    const tipK2 = await p.evaluate(() => localStorage.getItem('sr_rttip_' + mode + '_' + S.userId));
    await qClick(p, '[data-qlvl] [data-v=immediate]'); await review(p); await confirmSave(p);
    const sent = await newHz(p, before);
    check(vn + ' RT2 draft with no level: put back EMPTY (not immediate); Review and "I had to leave" blocked; sent after tapping Yes', dl.lvl === '' && dl.pr === 0 && blockedOk(bl5, tt5) && blockedOk(bl6, tt6) && sent.length === 1 && sent[0].hazardLevel === 'immediate', { dl, bl5, bl6, n: sent.length });
    check(vn + ' RT2 tip counter: a draft put back is not counted', tipK === tipK2, { tipK, tipK2 });

    // ---------- 13d. editing a saved red tag: level select unchanged (no empty option, value kept) ----------
    const edl = await p.evaluate(id => { while (document.querySelector('#overlays').children.length) closeOverlay(); redTagPage(jobById('j2'), S.hazards.find(x => x.id === id));
      const f = document.querySelector('#overlays form.rtpage'); const r = { v: f.level.value, opts: [...f.level.options].map(o => o.value) }; while (document.querySelector('#overlays').children.length) closeOverlay(); return r; }, sent[0]?.id);
    check(vn + ' RT2 editing a saved red tag: level kept, no empty "Choose…" option', edl.v === 'immediate' && edl.opts.join() === 'immediate,not_immediate', edl);

    // ---------- 13e. Tag attached: Yes / No both ways; reason + note shown on the quick screen ----------
    await openNew(p);
    const outOf = () => p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); return { out: f.querySelector('input[name=outcome]:checked')?.value || '', pr: [...f.querySelectorAll('[data-qatt] [aria-pressed=true]')].map(x => x.dataset.v).join(),
      notag: !f.querySelector('[data-qnotag]').hidden, none: !f.querySelector('[data-qattnone]').hidden, r: f.noTagReason.value, qr: f.q_noTagReason.value, n: f.noTagNote.value, qn: f.q_noTagNote.value }; });
    await qClick(p, '[data-qatt] [data-v=attached]'); const a1 = await outOf();
    await qClick(p, '[data-qatt] [data-v=not_attached]'); const a2 = await outOf();
    await p.selectOption('#overlays select[name=q_noTagReason]', 'other'); await p.fill('#overlays input[name=q_noTagNote]', 'Customer took it off'); const a3 = await outOf();
    await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.noTagReason.value = 'refused_entry'; f.noTagReason.dispatchEvent(new Event('change', { bubbles: true })); f.noTagNote.value = 'typed below'; f.noTagNote.dispatchEvent(new Event('input', { bubbles: true })); });
    const a4 = await outOf();
    await p.evaluate(() => { const o = document.querySelector('#overlays input[name=outcome][value=none_needed]'); o.checked = true; o.dispatchEvent(new Event('change', { bubbles: true })); }); const a5 = await outOf();
    await p.evaluate(() => { const o = document.querySelector('#overlays input[name=outcome][value=attached]'); o.checked = true; o.dispatchEvent(new Event('change', { bubbles: true })); }); const a6 = await outOf();
    check(vn + ' RT2 Q4 Yes -> "attached"; No -> "not_attached" with reason + note on the quick screen (synced both ways); More details "none needed" / "attached" shown on Q4',
      a1.out === 'attached' && a1.pr === 'attached' && !a1.notag && a2.out === 'not_attached' && a2.pr === 'not_attached' && a2.notag && a3.r === 'other' && a3.n === 'Customer took it off' && a4.qr === 'refused_entry' && a4.qn === 'typed below'
      && a5.out === 'none_needed' && a5.pr === '' && a5.none && !a5.notag && a6.pr === 'attached' && !a6.none, { a1, a2, a3, a4, a5, a6 });
    await closeAll(p);
    // a photo never sets the outcome; removing it changes nothing either
    await openNew(p);
    await p.setInputFiles('#overlays [data-barF] label[data-k=photo] input', [png('front.png')]); await W(p, 200);
    await p.setInputFiles('#overlays [data-barB] label[data-k=photo] input', [png('back.png')]); await W(p, 200);
    const ph = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); return { out: f.querySelector('input[name=outcome]:checked')?.value || '', pr: f.querySelectorAll('[data-qatt] [aria-pressed=true]').length }; });
    check(vn + ' RT2 a Tag front / Tag back photo never sets "What happened" / Q4', ph.out === '' && ph.pr === 0, ph);
    await closeAll(p);

    // ---------- 13f. description fallback: only in the stored record, only with an uploaded Tag front photo ----------
    // f1: "had to leave" with the Tag front upload failing -> record has NO fallback text, "hazard description" missing
    before = await hzIds(p);
    await openNew(p);
    await p.setInputFiles('#overlays [data-barF] label[data-k=photo] input', [png('front.png')]); await W(p, 200);
    await qClick(p, '[data-qlvl] [data-v=immediate]'); await qClick(p, '[data-qatt] [data-v=attached]');
    await p.evaluate(() => { window.__upOrig = uploadFile; uploadFile = async () => null; });
    await p.click('#overlays [data-leave]'); await W(p, 300); await p.check('#overlays input[name=why][value=fire]'); await p.click('#overlays button:has-text("Save now")');
    await p.waitForFunction(() => !document.querySelector('#overlays form.rtpage'), null, { timeout: 8000 }).catch(() => {}); await W(p, 600);
    await p.evaluate(() => { uploadFile = window.__upOrig; });
    const uf = (await newHz(p, before))[0];
    const ufMiss = uf ? await p.evaluate(id => missingText(S.hazards.find(x => x.id === id) || {}), uf.id) : '';
    check(vn + ' RT2 fallback: upload failed on "had to leave" -> stored description EMPTY, "hazard description" missing (photo not in the record)', uf && uf.description === '' && !(uf.attachments || []).length && /hazard description/.test(ufMiss), uf && { d: uf.description, atts: (uf.attachments || []).length, ufMiss });
    await p.evaluate(() => { for (let i = localStorage.length - 1; i >= 0; i--){ const k = localStorage.key(i); if (k && k.startsWith('sr_rtdraft_')) localStorage.removeItem(k); } });
    // f2: a real draft kept on the phone ("had to leave", no signal) with a Tag front photo and no note -> draft description empty
    await openNew(p);
    await p.setInputFiles('#overlays [data-barF] label[data-k=photo] input', [png('front.png')]); await W(p, 200);
    await qClick(p, '[data-qlvl] [data-v=immediate]');
    await p.evaluate(() => { window.__rmOrig = requireMe; requireMe = async () => { ME_NET_FAIL = true; return false; }; });
    await p.click('#overlays [data-leave]'); await W(p, 300); await p.check('#overlays input[name=why][value=fire]'); await p.click('#overlays button:has-text("Save now")');
    await p.waitForFunction(() => !document.querySelector('#overlays form.rtpage'), null, { timeout: 8000 }).catch(() => {}); await W(p, 500);
    await p.evaluate(() => { requireMe = window.__rmOrig; });
    const dft = await p.evaluate(() => rtDrafts(d => d.jobId === 'j2' && !d.hazardId).map(d => ({ key: d.key, desc: d.r?.description, lvl: d.r?.hazardLevel, items: (d.items || []).map(i => i.label) })));
    check(vn + ' RT2 fallback never in a draft: a real draft (Tag front photo, no note) keeps the description EMPTY', dft.length === 1 && dft[0].desc === '' && dft[0].lvl === 'immediate' && dft[0].items.join() === 'Tag front', dft);
    await p.evaluate(() => { for (let i = localStorage.length - 1; i >= 0; i--){ const k = localStorage.key(i); if (k && k.startsWith('sr_rtdraft_')) localStorage.removeItem(k); } });
    // f3: a draft whose photos were dropped and whose description is the old / new fallback text -> put back EMPTY, "hazard description" missing
    const dd = [];
    for (const txt of ['See photo of the paper tag.', DESC]) {
      await p.evaluate(t => { while (document.querySelector('#overlays').children.length) closeOverlay();
        redTagPage(jobById('j2'), null, { at: new Date().toISOString(), by: 'Jordan Cole', byId: 'u_tech1', jobId: 'j2', r: Object.assign(rtFormState(null), { hazardLevel: 'immediate', description: t, tagOutcome: 'attached' }), items: [], itemsDropped: 1 }); }, txt);
      await W(p, 200);
      const v = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); return { d: f.description.value, q: f.q_note.value }; });
      await review(p); v.miss = await missing(p); dd.push(v); await closeAll(p);
    }
    // RT4: the old test wording never reached real records (ROADMAP "History wording"): it is ordinary typed text now
    check(vn + ' RT4 draft put back with dropped photos: the new "see tag photo" text -> EMPTY description, "hazard description" missing; the OLD test wording is kept as typed text (not missing)',
      dd[1].d === '' && dd[1].q === '' && /hazard description/.test(dd[1].miss) && dd[0].d === 'See photo of the paper tag.' && dd[0].q === 'See photo of the paper tag.' && !/hazard description/.test(dd[0].miss), dd);
    // f4: typed text is kept as typed (no fallback over it); Tag back alone -> no fallback in the record
    before = await hzIds(p);
    await openNew(p);
    await p.setInputFiles('#overlays [data-barB] label[data-k=photo] input', [png('back.png')]); await W(p, 200);
    await qClick(p, '[data-qlvl] [data-v=immediate]'); await qClick(p, '[data-qatt] [data-v=attached]');
    await review(p); await confirmSave(p);
    const tb = (await newHz(p, before))[0];
    check(vn + ' RT2 Tag back photo only: stored description stays empty (fallback needs a Tag front photo in the record)', tb && tb.description === '' && tb.incomplete === true, tb && { d: tb.description, inc: tb.incomplete });
    // f5: the alert to the managers and the job log show the fallback text (record A)
    const al = await p.evaluate(async id => { const n = (await db.collection('notifications').get()).docs.map(d => d.data()).filter(m => m.toRole === 'managers' && /^Red tag on JOB-/.test(m.message || '')).map(m => m.message);
      const ev = ((typeof sub === 'function' ? sub('j2') : {}).events || []).concat(((typeof sub === 'function' ? sub('j2') : {}).timeline || [])).map(e => e.note || '').filter(t => t.includes('(no description typed — see tag photo)'));
      return { n: n.filter(m => m.includes('(no description typed — see tag photo)')).length, ev: ev.length }; }, qa?.id);
    check(vn + ' RT2 managers\' alert shows "' + DESC + '" (record A)', al.n >= 1, al);

    // ---------- 13g. gas "Yes" with no place: warning ----------
    await openNew(p);
    const gw = () => p.evaluate(() => { const w = document.querySelector('#overlays [data-qgaswarn]'); return w.hidden ? '' : w.textContent.trim(); });
    const w0 = await gw(); await qClick(p, '[data-qgas] [data-v=yes]'); const w1 = await gw();
    await qClick(p, '[data-qso=appliance]'); const w2 = await gw(); await qClick(p, '[data-qso=appliance]'); const w3 = await gw();
    await qClick(p, '[data-qgas] [data-v=no]'); const w4 = await gw();
    check(vn + ' RT2 gas Yes with no place: "Choose where the gas was shut off — nothing is recorded yet" shown; hidden once a place is chosen or on No', w0 === '' && w1 === 'Choose where the gas was shut off — nothing is recorded yet' && w2 === '' && w3 === w1 && w4 === '', { w0, w1, w2, w3, w4 });
    await closeAll(p);

    // ---------- 13h. times shown next to ticks and gas places; "change" opens More details at the field ----------
    await openNew(p);
    await qClick(p, '[data-qgas] [data-v=yes]'); await qClick(p, '[data-qso=appliance]'); await qClick(p, '[data-qso=utility]');
    await p.click('#overlays [data-qtick=customerVerbal]'); await p.click('#overlays [data-qtick=copyLeft]');
    const tm = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); const t = sel => f.querySelector(sel)?.textContent.replace(/\s+/g, ' ').trim() || '';
      return { app: t('[data-qsotime=appliance]'), util: t('[data-qsotime=utility]'), meter: t('[data-qsotime=meter]'), cv: t('[data-qtime=customerVerbal]'), uv: t('[data-qtime=utilityVerbal]'),
        at: f.so_at.value.slice(11, 16), uat: f.so_uat.value.slice(11, 16), cvAt: f.t_customerVerbal_at.value.slice(11, 16), more: f.querySelector('details[data-more]').open }; });
    await p.click('#overlays [data-qtime=customerVerbal] [data-qchg]'); await W(p, 200);
    const ch1 = await p.evaluate(() => ({ more: document.querySelector('#overlays details[data-more]').open, foc: document.activeElement?.name }));
    await p.evaluate(() => { document.querySelector('#overlays details[data-more]').open = false; });
    await p.click('#overlays [data-qsotime=appliance] [data-qchg]'); await W(p, 200);
    const ch2 = await p.evaluate(() => ({ more: document.querySelector('#overlays details[data-more]').open, foc: document.activeElement?.name }));
    // a time changed under More details shows on the quick screen
    await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); const d = new Date(); d.setHours(d.getHours() >= 1 ? d.getHours() - 1 : 0, 7); f.so_at.value = toLocalInput(d.toISOString()); f.so_at.dispatchEvent(new Event('change', { bubbles: true })); });
    const tm2 = await p.evaluate(() => ({ app: document.querySelector('#overlays [data-qsotime=appliance]').textContent, v: document.querySelector('#overlays form.rtpage').so_at.value.slice(11, 16) }));
    check(vn + ' RT2 times shown: "Appliance valve: HH:MM · change", utility, customer told; none for meter (not chosen) / utility called (not ticked)',
      tm.app === `Appliance valve: ${tm.at} · change` && tm.util === `Gas utility confirmed off: ${tm.uat} · change` && tm.cv === `${tm.cvAt} · change` && tm.meter === '' && tm.uv === '' && !tm.more, tm);
    check(vn + ' RT2 "change" opens More details at that field (customer told time / shut-off time); a changed time shows on the quick screen', ch1.more && ch1.foc === 't_customerVerbal_at' && ch2.more && ch2.foc === 'so_at' && tm2.app.includes(tm2.v + ' · change'), { ch1, ch2, tm2 });
    await closeAll(p);

    // ---------- 13i. "Go back and fix" for a missing tag photo goes to the quick Tag front bar ----------
    await openNew(p);
    await qClick(p, '[data-qlvl] [data-v=immediate]'); await qClick(p, '[data-qatt] [data-v=attached]'); await p.fill('#overlays textarea[name=q_note]', 'Vent disconnected');
    await review(p); const gm = await missing(p);
    await p.click('#overlays [data-back]'); await W(p, 300);
    const gb = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); const a = document.activeElement; const tq = f.querySelector('[data-qsec="tag"]'); const r = tq.getBoundingClientRect();
      return { inF: !!a?.closest('[data-barF]'), k: a?.dataset?.k, aria: a?.getAttribute('aria-label'), more: f.querySelector('details[data-more]').open, miss: tq.classList.contains('miss'), inView: r.bottom > 0 && r.top < innerHeight }; });
    check(vn + ' RT2 "Go back and fix" for a missing photo of the tag: quick Tag front bar (focused, highlighted, in view), More details stays folded', /photo of the tag/.test(gm) && gb.inF && gb.k === 'photo' && gb.aria === 'Photo of tag front' && !gb.more && gb.miss && gb.inView, { gm, gb });
    // keyboard: the Photo button is reachable and Enter opens the file chooser
    await p.evaluate(() => { window.__kd = 0; const l = document.querySelector('#overlays [data-barF] [data-k=photo]'); l.querySelector('input').addEventListener('click', () => window.__kd++); });
    // RT4: the file-chooser listener is set up (and given a moment to switch on interception) BEFORE Enter is pressed — the old
    // Promise.all raced (Enter could reach the page before interception was on: kd 1 but no event). Same assertion.
    const fcP = p.waitForEvent('filechooser', { timeout: 3000 }).then(() => true).catch(() => false); await W(p, 150);
    await p.keyboard.press('Enter'); const fc = [await fcP];
    const tab = await p.evaluate(() => ({ t: document.querySelector('#overlays [data-barF] [data-k=photo]').tabIndex, kd: window.__kd, a: document.activeElement?.outerHTML.slice(0, 90) }));
    check(vn + ' RT2 Photo button reachable with the keyboard (tabIndex 0) and Enter opens the file chooser', fc[0] && tab.t === 0 && tab.kd === 1, { fc: fc[0], tab });
    const rpt = await p.evaluate(() => { const l = document.querySelector('#overlays [data-barF] [data-k=photo]'); const k0 = window.__kd;
      const e = new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true }); l.dispatchEvent(e); return { d: window.__kd - k0, prevented: e.defaultPrevented }; });
    check(vn + ' RT3 a held key (keydown repeat) does not open the file chooser again', rpt.d === 0 && rpt.prevented, rpt);
    await closeAll(p);

    // ---------- 13j. a real validation error opens More details (rtErr / openMore) ----------
    await openNew(p);
    await qClick(p, '[data-qlvl] [data-v=immediate]'); await qClick(p, '[data-qgas] [data-v=yes]'); await qClick(p, '[data-qso=appliance]');
    await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.so_at.value = toLocalInput(new Date(Date.now() + 3 * 3600e3).toISOString()); });
    await clearT(); await p.click('#overlays [data-review]'); await W(p, 300);
    const ve = await p.evaluate(() => ({ more: document.querySelector('#overlays details[data-more]').open, foc: document.activeElement?.name, confirm: !document.querySelector('#overlays [data-confirm]').hidden }));
    const vt = await toastsT();
    check(vn + ' RT2 a real time error (future shut-off time) opens More details and focuses the field', ve.more && ve.foc === 'so_at' && !ve.confirm && vt.some(t => /in the future/.test(t)), { ve, vt });
    await closeAll(p);

    // ---------- 13k. draft attachment ids: kept on resend; late path makes no duplicates ----------
    const URL1 = 'data:image/png;base64,' + PNG.toString('base64');
    const hzX = 'hz_rt2att' + vn;
    const dObj = tried => ({ at: new Date().toISOString(), by: 'Jordan Cole', byId: 'u_tech1', jobId: 'j2', newHzId: hzX, newHzTried: tried,
      r: Object.assign({}, { rtv: 2, tagOutcome: 'attached', noTagReason: '', noTagNote: '', equipmentId: 'e4', hazardLevel: 'not_immediate', description: '', codeRef: '', tssaNotified: false, shutoff: { none: true, noneReason: 'test' }, told: { utilityVerbal: {}, utilityWritten: {}, customerVerbal: {}, copyLeft: null } }),
      items: [{ kind: 'photo', label: 'Tag front', note: '', url: URL1, name: 'image.jpg', type: 'image/png', attId: 'att_rt2a' }, { kind: 'photo', label: 'Tag front', note: '', url: URL1, name: 'image.jpg', type: 'image/png', attId: 'att_rt2b' }] });
    const openD = d => p.evaluate(d => { while (document.querySelector('#overlays').children.length) closeOverlay(); redTagPage(jobById('j2'), null, d); }, d);
    await openD(dObj(false)); await W(p, 300);
    const ids0 = await p.evaluate(() => [...document.querySelectorAll('#overlays [data-barF] .attitem')].length);
    await review(p); await confirmSave(p);
    const s1 = await p.evaluate(async id => { const d = (await db.doc('hazards/' + id).get()).data(); return d ? (d.attachments || []).map(a => a.id) : null; }, hzX);
    const s1d = await p.evaluate(async id => (await db.doc('hazards/' + id).get()).data()?.description, hzX);
    // the same draft again, as if this phone did not know the first send arrived (newHzTried): matched by id, nothing added
    await clearT();
    await openD(dObj(true)); await W(p, 300);
    await review(p); await confirmSave(p); await W(p, 400);
    const s2 = await p.evaluate(async id => { const d = (await db.doc('hazards/' + id).get()).data(); return (d.attachments || []).map(a => a.id); }, hzX);
    const s2d = await p.evaluate(async id => ({ d: (await db.doc('hazards/' + id).get()).data().description, n: (await db.collection('hazards').get()).docs.filter(x => x.id === id).length }), hzX);
    const lateTxt = await p.evaluate(() => document.querySelector('#overlays [data-latemsg]')?.textContent || '');
    const tt7 = await toastsT();
    check(vn + ' RT2 draft attachment ids round trip: the resend stores the SAME ids (att_rt2a, att_rt2b); no note + uploaded Tag front -> "' + DESC + '"', ids0 === 2 && s1 && s1.join() === 'att_rt2a,att_rt2b' && s1d === DESC, { ids0, s1, s1d });
    check(vn + ' RT2 late path (two identical "image.jpg" Tag front photos, empty note): matched by id, no duplicate attachments, nothing "newer" offered (description = stored fallback), "not saved twice"',
      s2.join() === 'att_rt2a,att_rt2b' && s2d.d === DESC && s2d.n === 1 && !lateTxt && !tt7.some(t => /new attachment|NOT saved yet/.test(t)) && tt7.some(t => /not saved twice/.test(t)), { s2, s2d, lateTxt, tt7 });
    await closeAll(p);
    // edit save: clearing the fallback text with the Tag front photo still in the record writes nothing new (rule applies on edit too)
    await p.evaluate(id => { while (document.querySelector('#overlays').children.length) closeOverlay(); redTagPage(jobById('j2'), S.hazards.find(x => x.id === id)); }, hzX); await W(p, 300);
    const edD = await p.evaluate(() => document.querySelector('#overlays form.rtpage').description.value);
    await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.description.value = ''; f.description.dispatchEvent(new Event('input', { bubbles: true })); f.codeRef.value = 'B149.1 rt2'; f.codeRef.dispatchEvent(new Event('input', { bubbles: true })); });
    await review(p); await confirmSave(p);
    const edS = await p.evaluate(async id => { const d = (await db.doc('hazards/' + id).get()).data(); const hh = (d.history || []).slice(-1)[0] || {}; return { d: d.description, code: d.codeRef, ch: Object.keys(hh.changes || {}) }; }, hzX);
    check(vn + ' RT2/RT3 edit: the stored "' + DESC + '" opens EMPTY; saved with only the code clause changed and the Tag front photo in the record: description stays "' + DESC + '" (not written as a change)', edD === '' && edS.d === DESC && edS.code === 'B149.1 rt2' && !edS.ch.includes('description'), { edD, edS });
    await closeAll(p);
    { // ================= RT3 (own scope) =================
    const recOf = id => p.evaluate(async id => { const d = (await db.doc('hazards/' + id).get()).data(); return d ? Object.assign({ id }, d) : null; }, id);
    const openEd = (id, d) => p.evaluate(([id, d]) => { while (document.querySelector('#overlays').children.length) closeOverlay(); redTagPage(jobById('j2'), S.hazards.find(x => x.id === id), d || null); }, [id, d || null]);
    const evNotes = () => p.evaluate(() => ((S.jobSub.j2 || {}).events || []).map(e => e.note || ''));
    const histTxt = id => p.evaluate(id => rtHistoryEl(S.hazards.find(x => x.id === id)).textContent.replace(/\s+/g, ' '), id);
    const missOf = id => p.evaluate(id => missingText(S.hazards.find(x => x.id === id) || {}), id);
    const oldRows = () => p.evaluate(() => [...document.querySelectorAll('#overlays [data-oldatt] .attitem')].map(r => r.querySelector('select').value));
    const relabel = (from, to) => p.evaluate(([from, to]) => { const r = [...document.querySelectorAll('#overlays [data-oldatt] .attitem')].find(r => r.querySelector('select').value === from); const s = r.querySelector('select'); s.value = to; s.dispatchEvent(new Event('change', { bubbles: true })); }, [from, to]);

    // ---------- R3a. rtFormState(null): no default level ----------
    const fsN = await p.evaluate(() => rtFormState(null).hazardLevel);
    check(vn + ' RT3 rtFormState(null) has NO default level ("")', fsN === '', { fsN });

    // ---------- R3b. W3: edit save of a resend whose item id is already in the record -> not added twice ----------
    await clearT();
    await openEd(hzX, { at: new Date().toISOString(), by: 'Jordan Cole', byId: 'u_tech1', jobId: 'j2', hazardId: hzX, late: true,
      items: [{ kind: 'photo', label: 'Tag front', note: '', url: URL1, name: 'image.jpg', type: 'image/png', attId: 'att_rt2a' }, { kind: 'photo', label: 'Close-up', note: '', url: URL1, name: 'c.jpg', type: 'image/png', attId: 'att_rt3c' }] });
    await W(p, 300);
    await review(p); await confirmSave(p);
    const rw3 = await recOf(hzX), w3ids = (rw3.attachments || []).map(a => a.id);
    check(vn + ' RT3 edit save (late path): an item whose id is already in the record is skipped (no duplicate ids); the new item is added once', w3ids.join() === 'att_rt2a,att_rt2b,att_rt3c' && new Set(w3ids).size === w3ids.length, { w3ids });

    // ---------- R3c. photo decides: a save that changes nothing stays "Nothing was changed" ----------
    await clearT(); await openEd(hzX); await W(p, 300);
    const hn0 = ((await recOf(hzX)).history || []).length;
    const ed0 = await p.evaluate(() => ({ d: document.querySelector('#overlays form.rtpage').description.value, hint: document.querySelector('#overlays [data-desctag]')?.textContent || '' }));
    await review(p); await confirmSave(p);
    const tN = await toastsT(), r0 = await recOf(hzX);
    check(vn + ' RT3 photo decides: stored "' + DESC + '" + Tag front photo opens EMPTY (with a hint); a save that changes nothing says "Nothing was changed" (no history entry, text kept)',
      ed0.d === '' && /Saved as/.test(ed0.hint) && tN.some(t => /Nothing was changed/.test(t)) && (r0.history || []).length === hn0 && r0.description === DESC, { ed0, tN, h: [hn0, (r0.history || []).length], d: r0.description });

    // ---------- R3d. Tag front photos removed on edit -> text removed, "hazard description" missing again ----------
    await clearT(); await openEd(hzX); await W(p, 300);
    const rows1 = await oldRows();
    await p.evaluate(() => { [...document.querySelectorAll('#overlays [data-oldatt] .attitem')].forEach(r => { if (r.querySelector('select').value === 'Tag front'){ const c = r.querySelector('input[type=checkbox]'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); } }); });
    await review(p); const rmMiss = await missing(p); await confirmSave(p);
    const r1 = await recOf(hzX), hh1 = (r1.history || []).slice(-1)[0] || {}, ms1 = await missOf(hzX), hv1 = await histTxt(hzX), ev1 = await evNotes();
    check(vn + ' RT3 photo decides: Tag front photos removed -> stored description EMPTY; "hazard description" missing again (review + record)',
      rows1.join() === 'Tag front,Tag front,Close-up' && /hazard description/.test(rmMiss) && r1.description === '' && /hazard description/.test(ms1) && r1.incomplete === true, { rows1, rmMiss, d: r1.description, ms1 });
    check(vn + ' RT3 history + timeline say the removal was automatic ("description removed automatically"), not typed',
      hh1.changes?.description?.auto === true && hh1.changes.description.from === DESC && hh1.changes.description.to === '' && /description removed automatically: no Tag front photo/.test(hv1) && ev1.some(t => /description removed automatically: no Tag front photo/.test(t)), { ch: hh1.changes, ev: ev1.slice(-2) });

    // ---------- R3e. relabel: Close-up -> Tag front adds the text (automatic); Tag front -> Other removes it ----------
    await clearT(); await openEd(hzX); await W(p, 300);
    const rows2 = await oldRows(); await relabel('Close-up', 'Tag front'); await review(p); await confirmSave(p);
    const r2 = await recOf(hzX), hh2 = (r2.history || []).slice(-1)[0] || {}, hv2 = await histTxt(hzX), ev2 = await evNotes();
    check(vn + ' RT3 photo decides: a photo relabelled to Tag front -> "' + DESC + '" added; history + timeline say "description set automatically: see tag photo"',
      rows2.join() === 'Close-up' && r2.description === DESC && hh2.changes?.description?.auto === true && hh2.changes.description.to === DESC && /description set automatically: see tag photo/.test(hv2) && ev2.some(t => /description set automatically: see tag photo/.test(t)), { rows2, d: r2.description, ch: hh2.changes, ev: ev2.slice(-2) });
    await clearT(); await openEd(hzX); await W(p, 300);
    await relabel('Tag front', 'Other'); await review(p); const rlMiss = await missing(p); await confirmSave(p);
    const r3 = await recOf(hzX), hh3 = (r3.history || []).slice(-1)[0] || {};
    check(vn + ' RT3 photo decides: the Tag front photo relabelled to Other -> text removed, "hazard description" missing again (automatic in history)',
      r3.description === '' && /hazard description/.test(rlMiss) && /hazard description/.test(await missOf(hzX)) && hh3.changes?.description?.auto === true, { d: r3.description, rlMiss, ch: hh3.changes });
    // typed text is never replaced: typed + Tag front again -> stored as typed, not marked automatic
    await clearT(); await openEd(hzX); await W(p, 300);
    await relabel('Other', 'Tag front'); await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.description.value = 'Flue pipe disconnected'; f.description.dispatchEvent(new Event('input', { bubbles: true })); });
    await review(p); await confirmSave(p);
    const r4 = await recOf(hzX), hh4 = (r4.history || []).slice(-1)[0] || {};
    check(vn + ' RT3 a typed description is kept as typed with a Tag front photo (history: typed change, not automatic)', r4.description === 'Flue pipe disconnected' && hh4.changes?.description?.to === 'Flue pipe disconnected' && !hh4.changes.description.auto, { d: r4.description, ch: hh4.changes });

    // ================= RT4 =================
    // the newest history entry, one row per line (" | ")
    const lastHist = id => p.evaluate(id => [...rtHistoryEl(S.hazards.find(x => x.id === id)).firstElementChild.children].map(x => x.textContent.replace(/\s+/g, ' ').trim()).join(' | '), id);
    const setDesc = v => p.evaluate(v => { const f = document.querySelector('#overlays form.rtpage'); f.description.value = v; f.description.dispatchEvent(new Event('input', { bubbles: true })); }, v);
    const clickConfirm = async () => { await p.click('#overlays [data-mfc]:not([hidden]) button:visible >> text=/Save as incomplete|I confirm/'); await W(p, 900); };
    const formOpen = () => p.evaluate(() => !!document.querySelector('#overlays form.rtpage'));
    // ---------- R4a. W1 scenario B: the editor deletes a typed description while a Tag front photo is in the record ----------
    await clearT(); await openEd(hzX); await W(p, 300);
    const bOpen = await p.evaluate(() => document.querySelector('#overlays form.rtpage').description.value);
    await setDesc(''); await review(p); await confirmSave(p);
    const rB = await recOf(hzX), hB = (rB.history || []).slice(-1)[0] || {}, hvB = await lastHist(hzX), evB = (await evNotes()).slice(-1)[0] || '';
    check(vn + ' RT4 W1 scenario B: editor deletes a typed description (Tag front in the record) -> history + timeline name the EDITOR deleting it (normal change) and a SEPARATE "set automatically: see tag photo" note; never "removed automatically"',
      bOpen === 'Flue pipe disconnected' && rB.description === DESC && hB.by === 'Jordan Cole' && hB.changes?.description?.from === 'Flue pipe disconnected' && hB.changes.description.to === '' && !hB.changes.description.auto
      && hB.descAuto?.auto === true && hB.descAuto.from === '' && hB.descAuto.to === DESC && /\| description: Flue pipe disconnected → — \|/.test(hvB) && /\| description: — → \(no description typed — see tag photo\) \(description set automatically: see tag photo\)$/.test(hvB) && !/removed automatically/.test(hvB)
      && /^Red tag details changed by Jordan Cole: description, description set automatically: see tag photo/.test(evB) && !/removed automatically/.test(evB), { bOpen, d: rB.description, h: hB, hvB, evB });
    // ---------- R4b. W1 scenario A: no Tag front photo in the record; the editor deletes a typed description ----------
    await clearT(); await openEd(hzX); await W(p, 300);
    await relabel('Tag front', 'Other'); await setDesc('Gas smell at the valve'); await review(p); await confirmSave(p);
    const rA0 = await recOf(hzX);
    await clearT(); await openEd(hzX); await W(p, 300);
    await setDesc(''); await review(p); const aMiss = await missing(p); await confirmSave(p);
    const rA = await recOf(hzX), hA = (rA.history || []).slice(-1)[0] || {}, hvA = await lastHist(hzX), evA = (await evNotes()).slice(-1)[0] || '';
    check(vn + ' RT4 W1 scenario A: no Tag front photo, editor deletes a typed description -> stored EMPTY, "hazard description" missing; history + timeline: a normal change by the editor, nothing "automatic"',
      rA0.description === 'Gas smell at the valve' && rA.description === '' && hA.by === 'Jordan Cole' && hA.changes?.description?.from === 'Gas smell at the valve' && hA.changes.description.to === '' && !hA.changes.description.auto && !hA.descAuto
      && /\| description: Gas smell at the valve → —$/.test(hvA) && !/automatically/.test(hvA) && /^Red tag details changed by Jordan Cole: description · /.test(evA) && !/automatically/.test(evA) && /hazard description/.test(aMiss) && /hazard description/.test(await missOf(hzX)),
      { d0: rA0.description, d: rA.description, h: hA, hvA, evA, aMiss });
    // ---------- R4c. a skipped duplicate item whose label differs: the record keeps its own label + a toast ----------
    const lblBefore = (rA.attachments || []).find(a => a.id === 'att_rt3c')?.label;
    await clearT();
    await openEd(hzX, { at: new Date().toISOString(), by: 'Jordan Cole', byId: 'u_tech1', jobId: 'j2', hazardId: hzX, late: true,
      items: [{ kind: 'photo', label: 'Tag front', note: 'from phone', url: URL1, name: 'c.jpg', type: 'image/png', attId: 'att_rt3c' }] });
    await W(p, 300); await review(p); await confirmSave(p);
    const rDp = await recOf(hzX), tDp = await toastsT(), aDp = (rDp.attachments || []).filter(a => a.id === 'att_rt3c');
    check(vn + ' RT4 a skipped duplicate item with another label/note: the stored attachment keeps its own label (never overwritten by the phone copy), a toast says it was already in the record; no duplicate id',
      lblBefore === 'Other' && aDp.length === 1 && aDp[0].label === 'Other' && aDp[0].note === '' && tDp.some(t => /already in the record, with another label or note/.test(t)) && rDp.attachments.length === new Set(rDp.attachments.map(a => a.id)).size, { lblBefore, aDp, tDp });
    await closeAll(p);

    // ---------- R3f. an OLD record (empty description + Tag front photo) gets the text on its next save, marked automatic ----------
    const hzO = 'hz_rt3old' + vn;
    await p.evaluate(async ([src, id, url]) => { const d = JSON.parse(JSON.stringify((await db.doc('hazards/' + src).get()).data()));
      Object.assign(d, { description: '', history: [], attachments: [{ id: 'att_old1', kind: 'photo', label: 'Tag front', note: '', url, name: 'old.png', contentType: 'image/png', at: d.at, by: d.by }] });
      await db.doc('hazards/' + id).set(d); S.hazards.push(Object.assign({ id }, d)); }, [hzX, hzO, URL1]);
    await clearT(); await openEd(hzO); await W(p, 300);
    await review(p); await confirmSave(p);
    const o1 = await recOf(hzO), oh = (o1.history || []).slice(-1)[0] || {}, ohv = await histTxt(hzO), oev = await evNotes(), tO = await toastsT();
    check(vn + ' RT3 old record with an empty description + Tag front photo: a save with no other change adds "' + DESC + '"; history + timeline say it was set automatically',
      o1.description === DESC && (o1.history || []).length === 1 && oh.changes?.description?.auto === true && Object.keys(oh.changes).join() === 'description' && /description set automatically: see tag photo/.test(ohv)
      && oev.some(t => /details changed by .*description set automatically: see tag photo/.test(t)) && !tO.some(t => /Nothing was changed/.test(t)), { d: o1.description, ch: oh.changes, ev: oev.slice(-1), tO });
    await clearT(); await openEd(hzO); await W(p, 300); await review(p); await confirmSave(p);
    const o2 = await recOf(hzO), tO2 = await toastsT();
    check(vn + ' RT3 the same old record saved again with no change: "Nothing was changed"', (o2.history || []).length === 1 && tO2.some(t => /Nothing was changed/.test(t)), { n: (o2.history || []).length, tO2 });

    // ---------- R4d. W3: an automatic description change by another save is not a clash (typed text kept) ----------
    await clearT(); await openEd(hzO); await W(p, 300);
    const hint0 = await p.evaluate(() => document.querySelector('#overlays [data-desctag]')?.textContent || '');
    await setDesc('Heat exchanger cracked');
    await p.evaluate(async id => { const r = db.doc('hazards/' + id); const d = (await r.get()).data(); const at = new Date().toISOString();
      d.attachments = d.attachments.map(a => Object.assign({}, a, { removed: true, removedAt: at, removedBy: 'Sam Lee' })); d.description = '';
      d.history = (d.history || []).concat([{ at, by: 'Sam Lee', changes: { description: { from: '(no description typed — see tag photo)', to: '', auto: true } }, attChanged: 1 }]); await r.set(d); }, hzO);
    await review(p); await clickConfirm();
    const c1 = await recOf(hzO), tc1 = await toastsT(), op1 = await formOpen(), hc1 = (c1.history || []).slice(-1)[0] || {};
    check(vn + ' RT4 W3 another save\'s automatic description change (fallback -> empty) is NOT a clash: the typed text is saved as typed, never wiped',
      c1.description === 'Heat exchanger cracked' && !op1 && !tc1.some(t => /Someone else changed/.test(t)) && hc1.changes?.description?.from === '' && hc1.changes.description.to === 'Heat exchanger cracked' && !hc1.changes.description.auto, { d: c1.description, op1, tc1, ch: hc1.changes });
    await closeAll(p);
    // control: a real typed change by someone else is still a clash (not weakened)
    await clearT(); await openEd(hzO); await W(p, 300);
    await setDesc('My text A');
    await p.evaluate(async id => { const r = db.doc('hazards/' + id); const d = (await r.get()).data(); d.description = 'Typed by B'; await r.set(d); }, hzO);
    await review(p); await clickConfirm();
    const c2 = await recOf(hzO), tc2 = await toastsT(), box2 = await p.evaluate(() => document.querySelector('#overlays form.rtpage')?.description.value);
    check(vn + ' RT4 W3 control: someone else\'s TYPED description is still a clash (toast, newer text shown, nothing overwritten)', c2.description === 'Typed by B' && box2 === 'Typed by B' && tc2.some(t => /Someone else changed description/.test(t)), { d: c2.description, box2, tc2 });
    await closeAll(p);
    // ---------- R4e. edit hint shows the stored text; the OLD test wording is ordinary typed text ----------
    const hzW = 'hz_rt4old' + vn;
    await p.evaluate(async ([src, id, url]) => { const d = JSON.parse(JSON.stringify((await db.doc('hazards/' + src).get()).data()));
      Object.assign(d, { description: 'See photo of the paper tag.', history: [], attachments: [{ id: 'att_w1', kind: 'photo', label: 'Tag front', note: '', url, name: 'w.png', contentType: 'image/png', at: d.at, by: d.by }] });
      await db.doc('hazards/' + id).set(d); S.hazards.push(Object.assign({ id }, d)); }, [hzX, hzW, URL1]);
    await clearT(); await openEd(hzW); await W(p, 300);
    const ow = await p.evaluate(() => ({ d: document.querySelector('#overlays form.rtpage').description.value, hint: !!document.querySelector('#overlays [data-desctag]') }));
    await review(p); await confirmSave(p);
    const rw = await recOf(hzW), tw = await toastsT();
    check(vn + ' RT4 edit hint shows the stored text ("Saved as “' + DESC + '”"); the OLD test wording opens as typed text (no hint) and an unchanged save keeps it ("Nothing was changed", no automatic write)',
      hint0.startsWith('Saved as “' + DESC + '”.') && ow.d === 'See photo of the paper tag.' && !ow.hint && rw.description === 'See photo of the paper tag.' && (rw.history || []).length === 0 && tw.some(t => /Nothing was changed/.test(t)), { hint0, ow, d: rw.description, n: (rw.history || []).length, tw });

    // ---------- R3g. "No red tag needed" still needs the IMMEDIATE Yes/No ----------
    before = await hzIds(p);
    await openNew(p); await clearT();
    await p.evaluate(() => { const o = document.querySelector('#overlays input[name=outcome][value=none_needed]'); o.checked = true; o.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.fill('#overlays textarea[name=q_note]', 'Checked, no unsafe condition');
    await p.click('#overlays [data-review]'); await W(p, 300);
    const nb1 = await fst(), nt1 = await toastsT();
    await clearT(); await p.click('#overlays [data-leave]'); await W(p, 300);
    const nb2 = await fst(), nt2 = await toastsT();
    const nn0 = (await newHz(p, before)).length;
    await qClick(p, '[data-qlvl] [data-v=not_immediate]'); await review(p); await confirmSave(p);
    const ntg = await newHz(p, before);
    check(vn + ' RT3 "No red tag needed" still needs IMMEDIATE Yes/No: Review and "I had to leave" blocked; saved as no_tag after tapping No',
      blockedOk(nb1, nt1) && blockedOk(nb2, nt2) && nn0 === 0 && ntg.length === 1 && ntg[0].status === 'no_tag' && ntg[0].hazardLevel === 'not_immediate', { nb1, nb2, nn0, n: ntg.length, st: ntg[0]?.status });

    // ---------- R3h. "Go back and fix": what happened -> Q4; its reason -> Q4 reason; hazard description -> quick note ----------
    const gbState = sec => p.evaluate(sec => { const f = document.querySelector('#overlays form.rtpage'); const a = document.activeElement; const s = f.querySelector(`[data-qsec="${sec}"]`); const r = s.getBoundingClientRect();
      return { grp: !!a?.matches('[data-qatt]'), name: a?.name || '', more: f.querySelector('details[data-more]').open, inView: r.bottom > 0 && r.top < innerHeight }; }, sec);
    await openNew(p);
    await p.setInputFiles('#overlays [data-barF] label[data-k=photo] input', [png('front.png')]); await W(p, 200);
    await qClick(p, '[data-qlvl] [data-v=immediate]'); await p.fill('#overlays textarea[name=q_note]', 'Vent disconnected');
    await review(p); const g1m = await missing(p);
    await p.click('#overlays [data-back]'); await W(p, 300); const g1 = await gbState('att');
    check(vn + ' RT3 "Go back and fix" for "what happened": question 4 (group focused, in view), More details stays folded', /what happened/.test(g1m) && g1.grp && !g1.more && g1.inView, { g1m, g1 });
    await qClick(p, '[data-qatt] [data-v=not_attached]');
    await review(p); const g2m = await missing(p);
    await p.click('#overlays [data-back]'); await W(p, 300); const g2 = await gbState('att');
    check(vn + ' RT3 "Go back and fix" for the no-tag reason: the reason list on question 4, More details stays folded', /reason the tag couldn't be attached/.test(g2m) && g2.name === 'q_noTagReason' && !g2.more && g2.inView, { g2m, g2 });
    await closeAll(p);
    await openNew(p);
    await p.setInputFiles('#overlays [data-barB] label[data-k=photo] input', [png('back.png')]); await W(p, 200);
    await qClick(p, '[data-qlvl] [data-v=immediate]'); await qClick(p, '[data-qatt] [data-v=attached]');
    await review(p); const g3m = await missing(p);
    await p.click('#overlays [data-back]'); await W(p, 300); const g3 = await gbState('tag');
    check(vn + ' RT3 "Go back and fix" for "hazard description": the quick note (focused, in view), More details stays folded', /hazard description/.test(g3m) && !/what happened/.test(g3m) && g3.name === 'q_note' && !g3.more && g3.inView, { g3m, g3 });
    await closeAll(p);

    // ---------- R3i. W2: the upload result survives a draft (no second upload on "Send saved red tag") ----------
    await p.evaluate(() => { for (let i = localStorage.length - 1; i >= 0; i--){ const k = localStorage.key(i); if (k && k.startsWith('sr_rtdraft_')) localStorage.removeItem(k); } });
    before = await hzIds(p);
    await p.evaluate(() => { window.__upN = 0; window.__asOrig = assets; assets = { upload: async f => { window.__upN++; return { url: 'https://files.example.test/up' + window.__upN + '.png', id: 'as_up' + window.__upN }; } };
      window.__cdOrig = createDocR; createDocR = async () => ({ ok: false }); });
    await openNew(p);
    await p.setInputFiles('#overlays [data-barF] label[data-k=photo] input', [png('front.png')]); await W(p, 200);
    await qClick(p, '[data-qlvl] [data-v=immediate]'); await qClick(p, '[data-qatt] [data-v=attached]');
    await p.click('#overlays [data-leave]'); await W(p, 300); await p.check('#overlays input[name=why][value=fire]'); await p.click('#overlays button:has-text("Save now")');
    await p.waitForFunction(() => !document.querySelector('#overlays form.rtpage'), null, { timeout: 8000 }).catch(() => {}); await W(p, 500);
    await p.evaluate(() => { createDocR = window.__cdOrig; });
    const ud = await p.evaluate(() => rtDrafts(d => d.jobId === 'j2' && !d.hazardId).map(d => (d.items || []).map(i => ({ attId: i.attId, up: i.up || null }))));
    const un1 = await p.evaluate(() => window.__upN);
    await p.evaluate(() => { const d = rtDrafts(d => d.jobId === 'j2' && !d.hazardId)[0]; while (document.querySelector('#overlays').children.length) closeOverlay(); redTagPage(jobById('j2'), null, d); }); await W(p, 400);
    await review(p); await confirmSave(p);
    const un2 = await p.evaluate(() => window.__upN), us = await newHz(p, before);
    await p.evaluate(() => { assets = window.__asOrig; });
    const ua = us[0]?.attachments?.[0] || {};
    check(vn + ' RT3 W2 the draft keeps the upload result (file-service URL + asset id + id) after a failed record write',
      un1 === 1 && ud.length === 1 && ud[0].length === 1 && ud[0][0].up?.url === 'https://files.example.test/up1.png' && ud[0][0].up?.assetId === 'as_up1' && /^att_/.test(ud[0][0].attId || ''), { un1, ud });
    check(vn + ' RT3 W2 "Send saved red tag" links the same upload: no second upload; same id, URL, asset id, original type; fallback text added',
      un2 === 1 && us.length === 1 && ua.id === ud[0]?.[0]?.attId && ua.url === 'https://files.example.test/up1.png' && ua.assetId === 'as_up1' && ua.contentType === 'image/png' && us[0].description === DESC, { un2, n: us.length, ua, d: us[0]?.description });
    const du = await p.evaluate(async () => { const f = new File([new Uint8Array([1, 2, 3])], 'x.png', { type: 'image/png' });
      const it = { kind: 'photo', file: f, label: 'Tag front', note: '', _att: { id: 'att_x1' }, _up: { file: f, up: { url: 'data:image/png;base64,AAAA', assetId: null }, type: 'image/png' } };
      const r = await draftItems([it]);
      const back = draftToItems([{ kind: 'photo', url: 'data:image/png;base64,AAAA', name: 'x.png', type: 'image/png', up: { url: 'javascript:alert(1)', assetId: 'z' } }]);
      return { up: r.list.map(x => x.up || null), attId: r.list.map(x => x.attId), badUp: back.map(x => x._up || null) }; });
    check(vn + ' RT3 W2 an inline (data URL) upload is not kept as an upload in a draft; an unsafe URL in a draft is never put back as an upload', du.up.join() === '' && du.up.length === 1 && du.attId.join() === 'att_x1' && du.badUp[0] === null, du);

    // ================= RT4 W4 + suggestions: draft links checked on resend; link-only items; numeric asset ids =================
    const heads = [];
    await p.route('https://files.example.test/**', r => { const u = r.request().url(); heads.push(r.request().method() + ' ' + u.replace('https://files.example.test/', ''));
      const hd = { 'access-control-allow-origin': '*' };
      if (/gone/.test(u)) return r.fulfill({ status: 404, headers: hd, body: '' });
      if (/\/ok/.test(u)) return r.fulfill({ status: 200, headers: hd, body: '' });
      return r.abort(); });
    await p.evaluate(() => { window.__upN = 0; window.__asOrig = assets; assets = { upload: async f => { window.__upN++; return { url: 'https://files.example.test/new' + window.__upN + '.png', id: 'as_new' + window.__upN }; } }; });
    const w4r = { rtv: 2, tagOutcome: 'attached', noTagReason: '', noTagNote: '', equipmentId: 'e4', hazardLevel: 'immediate', description: '', codeRef: '', tssaNotified: false, shutoff: { none: true, noneReason: 'test' }, told: { utilityVerbal: {}, utilityWritten: {}, customerVerbal: {}, copyLeft: null } };
    const w4send = async (tag, items) => { const id = 'hz_rt4' + tag + vn; heads.length = 0; await clearT();
      await p.evaluate(([id, r, items]) => { while (document.querySelector('#overlays').children.length) closeOverlay(); redTagPage(jobById('j2'), null, { at: new Date().toISOString(), by: 'Jordan Cole', byId: 'u_tech1', jobId: 'j2', newHzId: id, newHzTried: false, r, items }); }, [id, w4r, items]);
      await W(p, 300);
      const bar = await p.evaluate(() => [...document.querySelectorAll('#overlays [data-barF] .attitem')].map(r => r.textContent.replace(/\s+/g, ' ').trim()));
      await review(p); await clickConfirm(); await p.waitForFunction(() => !document.querySelector('#overlays form.rtpage'), null, { timeout: 3000 }).catch(() => {}); await W(p, 300);
      return { id, bar, rec: await recOf(id), up: await p.evaluate(() => window.__upN), heads: heads.slice(), t: await toastsT(), open: await formOpen() }; };
    const fItem = (n, link) => ({ kind: 'photo', label: 'Tag front', note: '', url: URL1, name: n + '.png', type: 'image/png', attId: 'att_w4' + n, up: { url: 'https://files.example.test/' + link, assetId: 'as_' + n, type: 'image/png' } });
    const wg1 = await w4send('g1', [fItem('g1', 'gone1.png')]);
    const g1a = wg1.rec?.attachments?.[0] || {};
    check(vn + ' RT4 W4 resend: the draft link answers 404 (deleted) -> the phone copy is uploaded and linked instead (never a dead link)',
      wg1.heads.includes('HEAD gone1.png') && wg1.up === 1 && g1a.url === 'https://files.example.test/new1.png' && g1a.assetId === 'as_new1' && g1a.id === 'att_w4g1' && wg1.rec.description === DESC, { heads: wg1.heads, up: wg1.up, a: g1a, d: wg1.rec?.description });
    const wo1 = await w4send('o1', [fItem('o1', 'ok1.png')]);
    const o1a = wo1.rec?.attachments?.[0] || {};
    check(vn + ' RT4 W4 resend: the draft link still works (200) -> linked, no second upload', wo1.heads.includes('HEAD ok1.png') && wo1.up === 1 && o1a.url === 'https://files.example.test/ok1.png' && o1a.assetId === 'as_o1', { heads: wo1.heads, up: wo1.up, a: o1a });
    const u1 = await w4send('u1', [fItem('u1', 'down1.png')]);
    const u1a = u1.rec?.attachments?.[0] || {};
    check(vn + ' RT4 W4 resend: the check fails (no answer / blocked = unknown) -> the link is kept, nothing blocked, no upload', u1.heads.includes('HEAD down1.png') && u1.up === 1 && u1a.url === 'https://files.example.test/down1.png' && !!u1.rec, { heads: u1.heads, up: u1.up, a: u1a });
    const lItem = (n, link) => ({ kind: 'photo', label: 'Tag front', note: 'big one', name: n + '.png', attId: 'att_w4' + n, up: { url: 'https://files.example.test/' + link, assetId: 77, type: 'image/png' } });
    const l1 = await w4send('l1', [lItem('l1', 'ok2.png')]);
    const l1a = l1.rec?.attachments?.[0] || {};
    check(vn + ' RT4 a draft item with ONLY the link (file too big for the phone) is put back on the Tag front bar ("uploaded earlier") and saved from the link: same id, URL, numeric asset id, name, type; no upload; fallback text',
      l1.bar.length === 1 && /l1\.png/.test(l1.bar[0]) && /uploaded earlier/.test(l1.bar[0]) && l1.up === 1 && l1a.id === 'att_w4l1' && l1a.url === 'https://files.example.test/ok2.png' && l1a.assetId === 77 && l1a.name === 'l1.png' && l1a.contentType === 'image/png' && l1a.label === 'Tag front' && l1a.note === 'big one' && l1.rec.description === DESC,
      { bar: l1.bar, up: l1.up, a: l1a, d: l1.rec?.description });
    // PZ4 (test only): every toast shown during this send is recorded (a toast can come late or be gone before a single read);
    // the check waits up to 15 s for both expected toasts instead of reading the toasts once.
    await p.evaluate(() => { window.__tseen = []; const box = document.querySelector('#toasts'); if (window.__tobs) window.__tobs.disconnect();
      window.__tobs = new MutationObserver(() => box.querySelectorAll('.toast').forEach(t => { const x = t.textContent.trim(); if (x && !window.__tseen.includes(x)) window.__tseen.push(x); }));
      window.__tobs.observe(box, { childList: true, subtree: true, characterData: true }); });
    const l2 = await w4send('l2', [lItem('l2', 'gone2.png')]);
    await p.waitForFunction(() => window.__tseen.some(t => /no longer on the file service and this phone has no copy/.test(t)) && window.__tseen.some(t => /couldn't be uploaded/.test(t)), null, { timeout: 15000 }).catch(() => {});
    l2.t = l2.t.concat(await p.evaluate(() => { window.__tobs.disconnect(); return window.__tseen; }));
    check(vn + ' RT4 a link-only item whose link is gone (404) and no phone copy: NOT saved with a dead link (record not written, toast says to remove it and add it again)',
      !l2.rec && l2.open && l2.up === 1 && l2.t.some(t => /no longer on the file service and this phone has no copy/.test(t)) && l2.t.some(t => /couldn't be uploaded/.test(t)), { rec: !!l2.rec, open: l2.open, t: l2.t });
    await closeAll(p);
    await p.evaluate(() => { assets = window.__asOrig; });
    const na = await p.evaluate(async () => { const f = new File([new Uint8Array([1, 2, 3])], 'x.png', { type: 'image/png' });
      const it = { kind: 'photo', file: f, label: 'Tag front', note: '', _att: { id: 'att_n1' }, _up: { file: f, up: { url: 'https://files.example.test/n1.png', assetId: 42 }, type: 'image/png' } };
      const r = await draftItems([it]); const back = draftToItems(r.list);
      const as0 = assets; assets = { upload: async () => ({ url: 'https://files.example.test/n2.png', id: 7 }) }; const u = await uploadFile(f); assets = as0;
      const bad = draftToItems([{ kind: 'photo', name: 'z.png', up: { url: 'https://files.example.test/z.png', assetId: { x: 1 } } }]);
      return { d: r.list[0]?.up?.assetId, b: back[0]?._up?.up?.assetId, u: u?.assetId, bad: bad[0]?._up?.up?.assetId }; });
    check(vn + ' RT4 a numeric asset id is kept (upload, draft, draft put back); a non-text/non-number id is dropped', na.d === 42 && na.b === 42 && na.u === 7 && na.bad === null, na);
    const lo = await p.evaluate(async () => { const big = new File([new Uint8Array(800 * 1024)], 'big.mp4', { type: 'video/mp4' });
      const it = { kind: 'video', file: big, label: 'Other', note: 'n', _att: { id: 'att_big1' }, _up: { file: big, up: { url: 'https://files.example.test/big1.mp4', assetId: 'as_big1' }, type: 'video/mp4' } };
      const noUp = { kind: 'video', file: big, label: 'Other', note: '' };
      const r = await draftItems([it, noUp]); const back = draftToItems(r.list);
      const orig = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v){ if (String(v).length > 3000) throw new Error('full'); return orig.call(this, k, v); };
      let kept = null;
      try{ const res = rtKeepDraft({ key: 'sr_rtdraft_rt4full', jobId: 'zz', items: [{ kind: 'photo', url: 'data:image/png;base64,' + 'A'.repeat(4000), name: 'a.png', type: 'image/png', label: 'Tag back', note: '' }, r.list[0]].filter(Boolean) });
        kept = { ok: res.ok, dropped: res.dropped, items: JSON.parse(localStorage.getItem('sr_rtdraft_rt4full')).items.map(x => x.name + ':' + (x.url ? 'file' : 'link')) }; }
      finally{ Storage.prototype.setItem = orig; localStorage.removeItem('sr_rtdraft_rt4full'); }
      return { n: r.list.length, dropped: r.dropped, hasUrl: !!r.list[0]?.url, up: r.list[0]?.up, name: r.list[0]?.name, attId: r.list[0]?.attId, kind: back[0]?.kind, file: back[0]?.file, bUp: back[0]?._up?.up, from: back[0]?._up?.fromDraft, kept }; });
    check(vn + ' RT4 a file too big to keep on the phone but already uploaded keeps its link in the draft (a file with no upload is still dropped); put back as a link-only item; phone storage full keeps link-only items',
      lo.n === 1 && lo.dropped === 1 && !lo.hasUrl && lo.up?.url === 'https://files.example.test/big1.mp4' && lo.up.assetId === 'as_big1' && lo.up.type === 'video/mp4' && lo.name === 'big.mp4' && lo.attId === 'att_big1'
      && lo.kind === 'video' && lo.file === null && lo.bUp?.url === 'https://files.example.test/big1.mp4' && lo.from === true && lo.kept?.ok && lo.kept.dropped === 1 && lo.kept.items.join() === 'big.mp4:link', lo);
    // ---------- R4f. W2: typed text equal to the fallback on CREATE counts as nothing typed ----------
    before = await hzIds(p);
    await openNew(p); await p.setInputFiles('#overlays [data-barB] label[data-k=photo] input', [png('back.png')]); await W(p, 200);
    await qClick(p, '[data-qlvl] [data-v=immediate]'); await qClick(p, '[data-qatt] [data-v=attached]'); await p.fill('#overlays textarea[name=q_note]', '  ' + DESC + ' ');
    await review(p); const cm1 = await missing(p); await confirmSave(p);
    const cr1 = (await newHz(p, before))[0];
    check(vn + ' RT4 W2 create: typed text equal to the fallback with NO Tag front photo -> description EMPTY, "hazard description" missing (review + record)',
      !!cr1 && cr1.description === '' && cr1.incomplete === true && /hazard description/.test(cm1) && /hazard description/.test(await missOf(cr1.id)), cr1 && { d: cr1.description, cm1 });
    before = await hzIds(p);
    await openNew(p); await p.setInputFiles('#overlays [data-barF] label[data-k=photo] input', [png('front.png')]); await W(p, 200);
    await qClick(p, '[data-qlvl] [data-v=immediate]'); await qClick(p, '[data-qatt] [data-v=attached]'); await p.fill('#overlays textarea[name=q_note]', DESC);
    await review(p); await confirmSave(p);
    const cr2 = (await newHz(p, before))[0];
    await openEd(cr2.id); await W(p, 300);
    const cr2e = await p.evaluate(() => ({ d: document.querySelector('#overlays form.rtpage').description.value, hint: !!document.querySelector('#overlays [data-desctag]') }));
    await closeAll(p);
    check(vn + ' RT4 W2 create: typed fallback text WITH a Tag front photo -> the fallback is stored (exactly) and treated as the fallback, not as typed text (edit opens EMPTY with the hint)',
      !!cr2 && cr2.description === DESC && !/hazard description/.test(await missOf(cr2.id)) && cr2e.d === '' && cr2e.hint, cr2 && { d: cr2.description, cr2e });
    // ---------- R4g. "Go back and fix": "notice affixed" (not fixable here) is skipped when choosing where to land ----------
    await openNew(p); await p.setInputFiles('#overlays [data-barF] label[data-k=photo] input', [png('front.png')]); await W(p, 200);
    await qClick(p, '[data-qlvl] [data-v=immediate]'); await qClick(p, '[data-qatt] [data-v=not_attached]'); await p.selectOption('#overlays select[name=q_noTagReason]', 'refused_entry');
    await review(p); const gnm = await missing(p);
    await p.click('#overlays [data-back]'); await W(p, 300);
    const gn = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); const a = document.activeElement; const sec = f.querySelector('.rtsec[data-sec=shutoff]'); const r = sec.getBoundingClientRect();
      return { name: a?.name || '', grp: !!a?.matches('[data-qatt]'), more: f.querySelector('details[data-more]').open, inView: r.bottom > 0 && r.top < innerHeight }; });
    check(vn + ' RT4 "Go back and fix": with the reason filled in, "notice affixed" alone does not send you to question 4 — you land on the next missing part (gas shut-off)',
      /notice affixed/.test(gnm) && !/reason the tag/.test(gnm) && /gas shut-off/.test(gnm) && gn.name !== 'q_noTagReason' && !gn.grp && gn.more && gn.inView, { gnm, gn });
    await closeAll(p);
    await p.evaluate(() => { for (let i = localStorage.length - 1; i >= 0; i--){ const k = localStorage.key(i); if (k && k.startsWith('sr_rtdraft_')) localStorage.removeItem(k); } });
    }

    // ---------- 12. customer name: no field asks for it ----------
    await openNew(p);
    const nm = await p.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); return [...f.querySelectorAll('[data-quick] label, [data-quick] h4, [data-quick] b')].map(l => l.textContent).filter(t => /name/i.test(t)); });
    check(vn + ' quick screen asks for no name', !nm.length, nm);
    await closeAll(p);

    const errs = log.filter(l => /pageerror|TypeError|ReferenceError/.test(l));
    check(vn + ' no page errors', !errs.length, errs.slice(0, 5));
    await ctx.close();
  }
  await b.close();
  const fail = results.filter(r => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} passed`);
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
