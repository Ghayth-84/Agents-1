const h = require('./h');
const VPS = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } };
const toasts = p => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(t => (t.classList.contains('bad') ? '[bad] ' : '[ok] ') + t.textContent.trim()));
const clearToasts = p => p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
const dbJob = (p, id) => p.evaluate(async id => (await db.doc('jobs/' + id).get()).data(), id);
async function editTrade(page, id, trade, tag) {
  await clearToasts(page);
  await page.evaluate(id => openJob(id), id); await page.waitForTimeout(600);
  await page.click('button[aria-label="Edit job"]'); await page.waitForTimeout(400);
  const nx = page.locator('#overlays button:has-text("Next")');
  if (await nx.count() && await nx.first().isVisible()) { await nx.first().click(); await page.waitForTimeout(300); }
  await page.selectOption('#overlays select[name=requiredTrade]', trade); await page.waitForTimeout(300);
  const t0 = Date.now();
  await page.click('#overlays button:has-text("Save changes")'); await page.waitForTimeout(1500);
  const r = { tag, toasts: await toasts(page), formOpen: await page.evaluate(() => !!document.querySelector('#overlays select[name=requiredTrade]')),
    focused: await page.evaluate(() => document.activeElement?.name || document.activeElement?.tagName) };
  await page.screenshot({ path: `${h.DIR}/${tag}.png` });
  return r;
}
(async () => {
  const b = await h.chromium.launch();
  const out = {};
  for (const [vn, vp] of Object.entries(VPS)) {
    // Test 1: j5 on e2, red tag hz1 from no job
    { const { page, log, ctx } = await h.open(b, vp);
      await page.evaluate(() => setUser('u_owner', true));
      const pre = await page.evaluate(() => ({ hz: S.hazards.map(x => [x.id, x.jobId, x.equipmentId, x.status]), j5: { eq: jobById('j5').equipmentId, trade: jobById('j5').requiredTrade, gasRecords: jobById('j5').gasRecords } }));
      const before = await dbJob(page, 'j5');
      const r = await editTrade(page, 'j5', 'plumbing', `t1_${vn}`);
      const after = await dbJob(page, 'j5');
      out[`T1_${vn}`] = { pre, r, unchanged: JSON.stringify(before) === JSON.stringify(after), tradeAfter: after.requiredTrade,
        events: await page.evaluate(async () => (await db.collection('jobs/j5/events').get()).docs.map(d => d.data().type + ':' + (d.data().note||'')).join(' | ')) };
      // also dispatcher
      await page.evaluate(() => setUser('u_dispatch', true));
      const r2 = await editTrade(page, 'j5', 'handyman', `t1b_${vn}`);
      out[`T1_dispatcher_handyman_${vn}`] = { r: r2, tradeAfter: (await dbJob(page, 'j5')).requiredTrade };
      out[`log1_${vn}`] = log; await ctx.close(); }
    // Test 2: j2 leak FAIL recorded via UI as tech, then owner changes trade
    { const { page, log, ctx } = await h.open(b, vp);
      await page.evaluate(() => setUser('u_tech1', true));
      await page.evaluate(() => openJob('j2', 'leak')); await page.waitForTimeout(700);
      await page.click('#main button:has-text("Record leak test")'); await page.waitForTimeout(400);
      await page.selectOption('#overlays select[name=result]', { label: 'Fail — leak detected' });
      await page.click('#overlays button:has-text("Save")'); await page.waitForTimeout(1200);
      const lt = await page.evaluate(async () => { const j = (await db.doc('jobs/j2').get()).data(); return { lt: j.leakTest, notPassed: leakNotPassed(j), hzOnE4: S.hazards.filter(h => h.equipmentId === 'e4').length, gasRecords: j.gasRecords }; });
      const lToasts = await toasts(page);
      await page.screenshot({ path: `${h.DIR}/t2_leak_${vn}.png` });
      await page.evaluate(() => setUser('u_owner', true));
      const before = await dbJob(page, 'j2');
      const r = await editTrade(page, 'j2', 'electrical', `t2_${vn}`);
      // j2 status working -> supLocked; may need a reason. Fill reason if asked and retry.
      let r2 = null;
      if (r.formOpen && await page.locator('#overlays [name=lockReason]').count()) {
        await page.fill('#overlays [name=lockReason]', 'test reason');
        await clearToasts(page);
        await page.click('#overlays button:has-text("Save changes")'); await page.waitForTimeout(1500);
        r2 = { toasts: await toasts(page), formOpen: await page.evaluate(() => !!document.querySelector('#overlays select[name=requiredTrade]')) };
        await page.screenshot({ path: `${h.DIR}/t2b_${vn}.png` });
      }
      const after = await dbJob(page, 'j2');
      out[`T2_${vn}`] = { lt, lToasts, r, r2, unchanged: JSON.stringify(before) === JSON.stringify(after), tradeAfter: after.requiredTrade };
      out[`log2_${vn}`] = log; await ctx.close(); }
    // Test 3: j6 plain hvac -> plumbing allowed
    { const { page, log, ctx } = await h.open(b, vp);
      await page.evaluate(() => setUser('u_owner', true));
      const pre = await page.evaluate(() => { const j = jobById('j6'); return { eq: j.equipmentId, gasRecords: j.gasRecords, own: jobGasOwn(j), lnp: leakNotPassed(j) }; });
      const r = await editTrade(page, 'j6', 'plumbing', `t3_${vn}`);
      const after = await dbJob(page, 'j6');
      out[`T3_${vn}`] = { pre, r, tradeAfter: after.requiredTrade, after: { sup: after.supervisorId, lic: after.requiredLicence } };
      // also j5 without red tag: remove hz1 first? Use separate: j1 closed. Try j2 (no leak) -> plumbing, owner with reason
      const r3 = await editTrade(page, 'j2', 'plumbing', `t3b_${vn}`);
      let r3b = null;
      if (r3.formOpen && await page.locator('#overlays [name=lockReason]').count()) {
        await page.fill('#overlays [name=lockReason]', 'test reason'); await clearToasts(page);
        await page.click('#overlays button:has-text("Save changes")'); await page.waitForTimeout(1500);
        r3b = { toasts: await toasts(page), formOpen: await page.evaluate(() => !!document.querySelector('#overlays select[name=requiredTrade]')) };
      }
      out[`T3_j2_noleak_${vn}`] = { r: r3, r3b, tradeAfter: (await dbJob(page, 'j2')).requiredTrade };
      out[`log3_${vn}`] = log; await ctx.close(); }
  }
  console.log(JSON.stringify(out, null, 1));
  await b.close();
  // Repo copy: this script only printed its results for a person to read. The checks below turn what that person
  // checked into PASS/FAIL lines and an exit code (values as in the last good run).
  const results = [];
  const check = (name, ok) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name); };
  const bad = t => (t || []).some(x => x.startsWith('[bad] ') && /can't be changed/.test(x));
  for (const vn of Object.keys(VPS)) {
    const t1 = out[`T1_${vn}`], t1d = out[`T1_dispatcher_handyman_${vn}`], t2 = out[`T2_${vn}`], t3 = out[`T3_${vn}`], t3j = out[`T3_j2_noleak_${vn}`];
    check(vn + ' T1 owner: open red tag blocks the trade change (job unchanged, still hvac, form open, error toast, no new event)', t1 && t1.unchanged && t1.tradeAfter === 'hvac' && t1.r.formOpen && bad(t1.r.toasts) && t1.events === 'created:');
    check(vn + ' T1 dispatcher: red tag blocks the change to handyman (still hvac, error toast)', t1d && t1d.tradeAfter === 'hvac' && bad(t1d.r.toasts));
    check(vn + ' T2 tech: failed leak test is recorded (not passed, "Leak test recorded." toast)', t2 && t2.lt.notPassed === true && t2.lToasts.includes('[ok] Leak test recorded.'));
    check(vn + ' T2 owner: failed leak test blocks the trade change (job unchanged, still hvac, error toast)', t2 && t2.unchanged && t2.tradeAfter === 'hvac' && bad(t2.r.toasts) && (!t2.r2 || (t2.r2.formOpen && bad(t2.r2.toasts))));
    check(vn + ' T3 owner: job with no gas records can change hvac -> plumbing (saved, form closed, "Job updated.")', t3 && t3.tradeAfter === 'plumbing' && t3.r.formOpen === false && t3.r.toasts.includes('[ok] Job updated.'));
    check(vn + ' T3 owner: j2 (no failed leak test) -> plumbing after giving a reason (saved, form closed)', t3j && t3j.tradeAfter === 'plumbing' && t3j.r3b && t3j.r3b.formOpen === false && t3j.r3b.toasts.includes('[ok] Job updated.'));
    check(vn + ' no page errors', [1, 2, 3].every(i => !(out[`log${i}_${vn}`] || []).some(l => l.startsWith('pageerror'))));
  }
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name));
  process.exitCode = f.length ? 1 : 0;
})();
