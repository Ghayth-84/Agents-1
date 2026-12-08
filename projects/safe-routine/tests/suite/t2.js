const h = require('./h');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    const { page, log, ctx } = await h.open(b, vp);
    // Solo: give j5 to u_solo, status working
    await page.evaluate(async () => { const j = jobById('j5'); const p = { technicianId: 'u_solo', status: 'working' }; await db.doc('jobs/j5').update(p); Object.assign(j, p); setUser('u_solo', true); });
    await W(page, 500);
    const nx = await page.evaluate(() => { const b = document.querySelector('#nxAdv'); return b ? { t: b.textContent.trim(), on: b.hasAttribute('data-online') } : null; });
    check(vn + ' solo home "Finish & close" is online-only', nx && /Finish/.test(nx.t) && nx.on, nx);
    await ctx.setOffline(true); await W(page, 300);
    const nxd = await page.evaluate(() => document.querySelector('#nxAdv')?.disabled);
    await page.screenshot({ path: `${h.DIR}/t2_solo_home_offline_${vn}.png` });
    await page.evaluate(() => openJob('j5')); await W(page, 600);
    const fin = await page.evaluate(() => [...document.querySelectorAll('#main .jobbar button')].map(b => ({ t: b.textContent.trim().slice(0, 40), dis: b.disabled })));
    const st = await page.evaluate(async () => { await approveJob(jobById('j5'), true); return jobById('j5').status; });
    check(vn + ' solo Finish disabled offline (home + job), approveJob(solo) refused', nxd === true && fin.find(x => /Finish/.test(x.t))?.dis === true && st === 'working', { nxd, fin, st });
    await ctx.setOffline(false); await W(page, 300);
    // non-solo status steps are NOT online-only in round 1
    await page.evaluate(() => setUser('u_tech1', true)); await page.evaluate(() => openJob('j2')); await W(page, 500);
    await ctx.setOffline(true); await W(page, 300);
    const sub = await page.evaluate(() => [...document.querySelectorAll('#main .jobbar button')].map(b => ({ t: b.textContent.trim().slice(0, 40), dis: b.disabled })));
    check(vn + ' tech "Submit for review" not disabled by round 1', sub.find(x => /Submit/.test(x.t))?.dis === false, sub);
    await ctx.setOffline(false);
    // leave-page warning: no drafts -> no warning; draft on open job -> warning; draft on closed job -> no warning
    const w0 = await page.evaluate(() => draftsUnsaved());
    await page.evaluate(() => openJob('j2', 'readings')); await W(page, 600);
    await page.locator('#main form input.mono').first().fill('1.2');
    const wp = await page.evaluate(() => draftsUnsaved());
    await W(page, 800);
    const w1 = await page.evaluate(() => draftsUnsaved());
    const wf = await page.evaluate(() => { DRAFT_FAILED.add('x'); const r = draftsUnsaved(); DRAFT_FAILED.delete('x'); return r; });
    const wm = await page.evaluate(() => { const k = OFF_KIND; OFF_KIND = 'memory'; const r = draftsUnsaved(); OFF_KIND = k; return r; });
    check(vn + ' leave warning: none without drafts, yes while a save waits, none once stored, yes after a failed save / memory-only store', w0 === false && wp === true && w1 === false && wf === true && wm === true, { w0, wp, w1, wf, wm });
    // restore never undoes someone else's change on a field I did not touch
    await page.evaluate(() => go('dashboard'));
    const fields = await page.evaluate(() => readingDef(jobById('j2')).fields.map(f => f[0]));
    const other = fields[1];
    await page.evaluate(async n => { const j = jobById('j2'); const r = Object.assign({}, j.readings, { [n]: '8.8', savedAt: now() }); await db.doc('jobs/j2').update({ readings: r }); j.readings = r; }, other);
    await page.evaluate(() => openJob('j2', 'readings')); await W(page, 700);
    await page.click('#main .draftbar [data-drestore]'); await W(page, 300);
    const vals = await page.evaluate(([a, c]) => [document.querySelector(`#main form [name=${a}]`).value, document.querySelector(`#main form [name=${c}]`).value, document.querySelectorAll('#main .draftconf').length], [fields[0], other]);
    check(vn + ' restore keeps other person\'s untouched field, fills mine, no false conflict mark', vals[0] === '1.2' && vals[1] === '8.8' && vals[2] === 0, vals);
    // Esc + Discard on a modal forgets the draft
    await page.evaluate(() => helpForm = openHelpForm(jobById('j2'))); await W(page, 400);
    await page.locator('#overlays textarea[name=m]').type('typed then discarded'); await W(page, 800);
    const kb = await page.evaluate(async () => (await idb()).keys('drafts', ''));
    await page.keyboard.press('Escape'); await W(page, 300);
    await page.click('#overlays button:has-text("Discard")'); await W(page, 500);
    const ka = await page.evaluate(async () => (await idb()).keys('drafts', ''));
    check(vn + ' Esc → "Discard changes?" → Discard deletes the help draft', kb.some(k => k.endsWith('|help')) && !ka.some(k => k.endsWith('|help')), { kb, ka });
    // closing with X keeps it
    await page.evaluate(() => openHelpForm(jobById('j2'))); await W(page, 400);
    await page.locator('#overlays textarea[name=m]').type('kept'); await W(page, 800);
    await page.click('#overlays [data-close]'); await W(page, 300);
    const kc = await page.evaluate(async () => (await idb()).keys('drafts', ''));
    check(vn + ' closing with X keeps the draft', kc.some(k => k.endsWith('|help')), kc);
    check(vn + ' no page errors', !log.some(l => l.startsWith('pageerror')), log);
    await ctx.close();
  }
  console.log(`TOTAL ${results.length}, FAILED ${results.filter(r => !r.ok).length}`); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
  await b.close();
})();
