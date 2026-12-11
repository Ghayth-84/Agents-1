// Round 1f fix tests: W1 kept immediate report -> managers notice once (normal + retry) + timeline; W2 not-a-hazard chain close
// keeps older immediate report open (+ notice, form warning); W3 decideExpense (receipt change, already decided, transaction);
// W4 leftSafe cleared on other open jobs (create / reopen), fresh-read failure never writes from local copy; chain order by
// followUpOf; no duplicate notices; red tag from an older report warns; autoup messages; empty actionbar.
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info).slice(0, 700) : '')); };
const toasts = p => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(t => (t.classList.contains('bad') ? '[bad] ' : '[ok] ') + t.textContent.trim()));
const clearToasts = p => p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
const wipe = p => p.evaluate(async () => { draftFlushAll(); await new Promise(r => setTimeout(r, 50)); while (document.querySelector('#overlays').children.length) closeOverlay(); const a = await idb(); for (const k of await a.keys('drafts', '')) await a.del('drafts', k); await draftsRefresh();
  for (let i = localStorage.length - 1; i >= 0; i--){ const k = localStorage.key(i); if (k && (k.startsWith('sr_rtdraft_') || k.startsWith('sr_hzdraft_'))) localStorage.removeItem(k); } });
const hook = p => p.evaluate(() => {
  if (window.__origDoc) return; window.__origDoc = MemDB.prototype.doc;
  MemDB.prototype.doc = function(path){ const d = window.__origDoc.call(this, path);
    if (window.__getFailRe && window.__getFailRe.test(path)){ d.get = () => Promise.reject(new Error('unavailable (test)')); }
    return d; }; });
const getFail = (p, re) => p.evaluate(re => { window.__getFailRe = re ? new RegExp(re) : null; }, re);
const saveRT = async page => { if (await page.isVisible('#overlays [data-review]')){ await page.click('#overlays [data-review]'); await W(page, 300); } await page.click('#overlays [data-mfc]:not([hidden]) button:visible >> text=/Save as incomplete|I confirm/'); };
const notes = (p, re) => p.evaluate(async re => (await db.collection('notifications').get()).docs.map(d => d.data()).filter(m => new RegExp(re).test(m.message || '')), re);
const events = (p, jid, re) => p.evaluate(async ([jid, re]) => (await db.collection('jobs/' + jid + '/events').get()).docs.map(d => d.data().note || '').filter(n => new RegExp(re).test(n)), [jid, re]);
const rep = (p, id) => p.evaluate(async id => (await db.doc('hzreports/' + id).get()).data(), id);
const tag = (p, id) => p.evaluate(async id => (await db.doc('hazards/' + id).get()).data(), id);
const seedRep = (p, id, extra) => p.evaluate(async ([id, extra]) => {
  const base = { jobId: 'j2', equipmentId: 'e4', customerId: 'c4', siteAddress: jobById('j2').siteAddress, immediate: false, attachments: [], status: 'open', by: 'Alex Kim', byId: 'u_appr', byLic: 'G3', supervisorId: null, notifiedIds: [], notifiedRoles: ['managers'] };
  const r = Object.assign(base, extra); await db.doc('hzreports/' + id).set(r);
  const i = S.hzreports.findIndex(x => x.id === id); if (i >= 0) S.hzreports[i] = Object.assign({ id }, r); else S.hzreports.push(Object.assign({ id }, r)); }, [id, extra]);
const ago = s => new Date(Date.now() - s * 1000).toISOString();
const seedTag = (p, id, extra) => p.evaluate(async ([id, extra]) => { const rec = Object.assign({ rtv: 2, jobId: 'j2', customerId: 'c4', siteAddress: jobById('j2').siteAddress, equipmentId: 'e4', hazardLevel: 'not_immediate', tagOutcome: 'attached', description: 'Seed tag ' + id, status: 'open', by: 'Jordan Cole', byId: 'u_tech1', at: now(), createdAt: now(), attachments: [], history: [], shutoff: {} }, extra || {});
  await db.doc('hazards/' + id).set(rec); const i = S.hazards.findIndex(x => x.id === id); if (i >= 0) S.hazards[i] = Object.assign({ id }, rec); else S.hazards.push(Object.assign({ id }, rec)); }, [id, extra]);
const seedJob = (p, id, ref, extra) => p.evaluate(async ([id, ref, extra]) => {
  const j = Object.assign({}, jobById('j2'), { refNumber: ref, status: 'assigned' }, extra); delete j.id;
  await db.doc('jobs/' + id).set(j); const i = S.jobs.findIndex(x => x.id === id); const loc = Object.assign({ id }, j); if (i >= 0) S.jobs[i] = loc; else S.jobs.push(loc); S.jobSub[id] = S.jobSub[id] || emptySub(); }, [id, ref, extra]);
const jobDoc = (p, id) => p.evaluate(async id => (await db.doc('jobs/' + id).get()).data(), id);

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const { page, log } = await h.open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hook(page);
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);
    const P = vn[0]; // id prefix per viewport

    // ---------- 1. W1 normal path: non-immediate red tag from B keeps older IMMEDIATE A open -> managers notice once + timeline ----------
    await seedRep(page, P + 'hzr_a1', { description: 'W1 A old IMMEDIATE', at: ago(300), immediate: true });
    await seedRep(page, P + 'hzr_b1', { description: 'W1 B new not immediate', at: ago(100), followUpOf: P + 'hzr_a1' });
    await page.evaluate(id => redTagPage(jobById('j2'), null, null, S.hzreports.find(r => r.id === id)), P + 'hzr_b1'); await W(page, 600);
    await clearToasts(page); await saveRT(page); await W(page, 2200);
    const re1 = `^IMMEDIATE hazard report ${P}hzr_a1 on JOB-1002 is still OPEN — a non-immediate red tag was written from report ${P}hzr_b1\\. A G2/G1 must review it\\.$`;
    const a1 = await rep(page, P + 'hzr_a1'), n1 = await notes(page, re1), e1 = await events(page, 'j2', `IMMEDIATE hazard report ${P}hzr_a1 left OPEN`), t1 = await toasts(page);
    check(vn + ' 1a W1: A kept OPEN, managers notice exactly once, timeline entry, flag immKeptToldAt, toast', a1.status === 'open' && !!a1.immKeptToldAt && n1.length === 1 && n1[0].toRole === 'managers' && e1.length === 1 && t1.some(t => /managers were told/.test(t)), { a: a1.status, flag: a1.immKeptToldAt, n: n1.length, e: e1.length, t1 });
    await page.evaluate(() => { HZ_RECHECK.clear(); return hzRelinkPending(); }); await W(page, 800);
    await page.evaluate(() => { HZ_RECHECK.clear(); return hzRelinkPending(); }); await W(page, 800);
    const n1b = await notes(page, re1);
    check(vn + ' 1b retries (relink x2) do not send it again; A still open', n1b.length === 1 && (await rep(page, P + 'hzr_a1')).status === 'open', { n: n1b.length });
    await wipe(page);

    // ---------- 2. W1 retry path only: handled B (non-immediate tag), older immediate A open, no flag -> relink tells once ----------
    await seedTag(page, P + 'hz_w2', { description: 'W2 non-immediate tag' });
    await seedRep(page, P + 'hzr_a2', { description: 'W1r A IMMEDIATE', at: ago(300), immediate: true });
    await seedRep(page, P + 'hzr_b2', { description: 'W1r B', at: ago(100), followUpOf: P + 'hzr_a2', status: 'tagged', hazardId: P + 'hz_w2', taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: ago(50) });
    const re2 = `^IMMEDIATE hazard report ${P}hzr_a2 on JOB-1002 is still OPEN — a non-immediate red tag was written from report ${P}hzr_b2`;
    await page.evaluate(() => { HZ_RECHECK.clear(); return hzRelinkPending(); }); await W(page, 800);
    const bo = await page.evaluate(id => HZ_RECHECK.has(id), P + 'hzr_b2');
    await page.evaluate(() => hzRelinkPending()); await W(page, 500);
    await page.evaluate(() => { HZ_RECHECK.clear(); return hzRelinkPending(); }); await W(page, 800);
    const n2 = await notes(page, re2), e2 = await events(page, 'j2', `IMMEDIATE hazard report ${P}hzr_a2 left OPEN`);
    check(vn + ' 2 W1 retry path: managers told once (3 relinks), timeline once, A open, back-off entry set', n2.length === 1 && e2.length === 1 && (await rep(page, P + 'hzr_a2')).status === 'open' && bo, { n: n2.length, e: e2.length, bo });
    await wipe(page);

    // ---------- 3. W2: "not a hazard" on newer B never closes older IMMEDIATE A; form warning; notice once ----------
    await seedRep(page, P + 'hzr_a3', { description: 'W2 A IMMEDIATE', at: ago(300), immediate: true });
    await seedRep(page, P + 'hzr_b3', { description: 'W2 B', at: ago(100), followUpOf: P + 'hzr_a3' });
    await page.evaluate(() => openJob('j2', 'safety')); await W(page, 500);
    await page.evaluate(id => hzCloseForm(S.hzreports.find(r => r.id === id), jobById('j2')), P + 'hzr_b3'); await W(page, 300);
    const warn3 = await page.evaluate(() => document.querySelector('#overlays [data-hzrimmwarn]')?.textContent || '');
    await clearToasts(page);
    await page.fill('#overlays textarea[name=why]', 'just a smell from new paint'); await page.click('#overlays button:has-text("Close report")'); await W(page, 1500);
    const re3 = `^IMMEDIATE hazard report ${P}hzr_a3 on JOB-1002 is still OPEN — another report in its chain \\(${P}hzr_b3\\) was closed as not a hazard\\. A G2/G1 must review it on its own\\.$`;
    const a3 = await rep(page, P + 'hzr_a3'), b3 = await rep(page, P + 'hzr_b3'), n3 = await notes(page, re3), e3 = await events(page, 'j2', `IMMEDIATE hazard report ${P}hzr_a3 left OPEN — report ${P}hzr_b3 of the same chain was closed as not a hazard`), t3 = await toasts(page);
    check(vn + ' 3a W2: form warns "Report …a3 in this chain is marked IMMEDIATE … does NOT close it"', new RegExp(`Report ${P}hzr_a3 in this chain is marked IMMEDIATE.*does NOT close it`).test(warn3), { warn3 });
    check(vn + ' 3b W2: B closed, A stays OPEN, managers notice once, timeline entry, toast', b3.status === 'closed' && a3.status === 'open' && !!a3.immKeptToldAt && n3.length === 1 && e3.length === 1 && t3.some(t => /closing this report does not close it/.test(t)), { a: a3.status, b: b3.status, n: n3.length, e: e3.length, t3 });
    await page.evaluate(() => { HZ_RECHECK.clear(); return hzRelinkPending(); }); await W(page, 800);
    check(vn + ' 3c relink after W2: A still open, no second notice', (await rep(page, P + 'hzr_a3')).status === 'open' && (await notes(page, re3)).length === 1);
    // the immediate report can be closed on its own card by a G2/G1
    await page.evaluate(id => hzCloseForm(S.hzreports.find(r => r.id === id), jobById('j2')), P + 'hzr_a3'); await W(page, 300);
    const warn3d = await page.evaluate(() => !!document.querySelector('#overlays [data-hzrimmwarn]'));
    await page.fill('#overlays textarea[name=why]', 'checked on site: no hazard'); await page.click('#overlays button:has-text("Close report")'); await W(page, 1200);
    check(vn + ' 3d A closed on its own card by G2/G1 (no chain warning on its own form)', (await rep(page, P + 'hzr_a3')).status === 'closed' && !warn3d);
    await wipe(page);

    // ---------- 4. chain order by followUpOf (device clocks wrong) ----------
    await seedRep(page, P + 'hzr_a4', { description: 'Order A (clock late)', at: ago(50) });
    await seedRep(page, P + 'hzr_b4', { description: 'Order B update (clock early)', at: ago(400), followUpOf: P + 'hzr_a4' });
    const s4 = await page.evaluate(([a, b]) => ({ nwA: hzrNewerOpen(S.hzreports.find(r => r.id === a))?.id || null, nwB: hzrNewerOpen(S.hzreports.find(r => r.id === b))?.id || null }), [P + 'hzr_a4', P + 'hzr_b4']);
    check(vn + ' 4a newer = the update (B) by followUpOf, though its time is earlier', s4.nwA === P + 'hzr_b4' && s4.nwB === null, s4);
    await page.evaluate(id => hzCloseForm(S.hzreports.find(r => r.id === id), jobById('j2')), P + 'hzr_b4'); await W(page, 300);
    await page.fill('#overlays textarea[name=why]', 'fine'); await page.click('#overlays button:has-text("Close report")'); await W(page, 1200);
    const a4 = await rep(page, P + 'hzr_a4');
    check(vn + ' 4b closing update B closes older A (by link) "closed with update"', a4.status === 'closed' && a4.chainNote === 'closed with update ' + P + 'hzr_b4', { a4: [a4.status, a4.chainNote] });
    await wipe(page);

    // ---------- 5. no duplicate notices ----------
    // 5a: one combined reporter notice for a chain handling (A, B, C all by u_appr)
    await seedRep(page, P + 'hzr_a5', { description: 'Dup A', at: ago(300) });
    await seedRep(page, P + 'hzr_b5', { description: 'Dup B', at: ago(200), followUpOf: P + 'hzr_a5' });
    await seedRep(page, P + 'hzr_c5', { description: 'Dup C', at: ago(100), followUpOf: P + 'hzr_b5' });
    const before5 = (await notes(page, '.')).filter(n => n.toUser === 'u_appr').length;
    await page.evaluate(id => hzCloseForm(S.hzreports.find(r => r.id === id), jobById('j2')), P + 'hzr_c5'); await W(page, 300);
    await page.fill('#overlays textarea[name=why]', 'dup check'); await page.click('#overlays button:has-text("Close report")'); await W(page, 1500);
    const after5 = (await notes(page, '.')).filter(n => n.toUser === 'u_appr');
    const new5 = after5.slice(0, after5.length - before5); // newest first? filter by text instead
    const mine5 = after5.filter(n => /dup check/.test(n.message));
    check(vn + ' 5a reporter gets ONE notice for the chain (mentions 2 earlier reports); A and B closed', mine5.length === 1 && /Your 2 earlier report\(s\) of the same hazard were closed with it/.test(mine5[0].message) && (await rep(page, P + 'hzr_a5')).status === 'closed' && (await rep(page, P + 'hzr_b5')).status === 'closed', { mine5: mine5.map(n => n.message) });
    // 5b: G3 update of a handled report: only the "needs review" managers notice, no "HAZARD REPORT UPDATED" to managers/owner
    await seedRep(page, P + 'hzr_a6', { description: 'Dup handled A', at: ago(300), status: 'tagged', hazardId: 'hz_x6', taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: ago(200) });
    await page.evaluate(() => setUser('u_appr', true)); await W(page, 300);
    await page.evaluate(id => hazardReportForm(jobById('j2'), { followUpOf: id, description: 'Dup update C6 via form', immediate: true, at: now(), byId: 'u_appr', jobId: 'j2' }), P + 'hzr_a6'); await W(page, 600);
    await clearToasts(page);
    await page.evaluate(() => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.querySelector('input[name=imm][value=yes]').checked = true; f.requestSubmit(); }); await W(page, 2000);
    const upd = await notes(page, '^HAZARD REPORT UPDATED.*Dup update C6 via form'), rev = await notes(page, '^Update to an already handled hazard report.*Dup update C6 via form'), t5 = await toasts(page);
    check(vn + ' 5b update of handled report: managers told once ("needs review", with the text); no "HAZARD REPORT UPDATED" to managers/owner; toast says told', rev.length === 1 && rev[0].toRole === 'managers' && upd.filter(n => n.toRole).length === 0 && t5.some(t => /were told/.test(t)), { rev: rev.length, upd: upd.map(n => [n.toRole, n.toUser]), t5 });
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);
    await wipe(page);

    // ---------- 6. red tag from an older report while a newer update is open: confirm ----------
    await seedRep(page, P + 'hzr_a7', { description: 'Older A7', at: ago(300) });
    await seedRep(page, P + 'hzr_b7', { description: 'Newer B7', at: ago(100), followUpOf: P + 'hzr_a7' });
    await page.evaluate(id => redTagPage(jobById('j2'), null, null, S.hzreports.find(r => r.id === id)), P + 'hzr_a7'); await W(page, 600);
    await clearToasts(page); await saveRT(page); await W(page, 600);
    const dlg = await page.evaluate(() => [...document.querySelectorAll('#overlays .modal.dialog')].pop()?.textContent || '');
    await page.click('#overlays .modal.dialog [data-no]'); await W(page, 500);
    const c7 = await page.evaluate(() => S.hazards.filter(h => h.description === 'Older A7').length), t7 = await toasts(page);
    check(vn + ' 6a newer update open: "There is a newer update to this report — open it first"; Cancel -> not saved, form stays', /There is a newer update to this report — open it first/.test(dlg) && c7 === 0 && t7.some(t => /Not saved — open report/.test(t)) && !!(await page.$('#overlays form.rtpage')), { dlg, c7, t7 });
    await saveRT(page); await W(page, 600);
    await page.click('#overlays .modal.dialog [data-yes]'); await W(page, 2200);
    const a7 = await rep(page, P + 'hzr_a7'), b7 = await rep(page, P + 'hzr_b7');
    check(vn + ' 6b "Save anyway" -> red tag saved, A tagged, newer B stays open', a7.status === 'tagged' && b7.status === 'open', { a7: a7.status, b7: b7.status });
    await wipe(page);

    // ---------- 7. W4: new IMMEDIATE red tag clears leftSafe on other open jobs of the appliance; read failure never writes local copy ----------
    await seedJob(page, P + 'j_o1', 'JOB-71' + P, { readings: { leftSafe: true, srv: 'a' } });
    await seedJob(page, P + 'j_o2', 'JOB-72' + P, { readings: { leftSafe: true, srv: 'b' } });
    await seedJob(page, P + 'j_cl', 'JOB-73' + P, { status: 'completed', closedAt: new Date().toISOString(), readings: { leftSafe: true } });
    await page.evaluate(id => { const x = jobById(id); x.readings = { leftSafe: true, localOnly: 'stale' }; }, P + 'j_o2');
    await getFail(page, '^jobs/' + P + 'j_o2$');
    await page.evaluate(() => redTagPage(jobById('j2'), null)); await W(page, 600);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.description.value = 'W4 new immediate'; f.description.dispatchEvent(new Event('input', { bubbles: true })); f.level.value = 'immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true }));
      const eq = f.querySelector('select[name=equipment], select[name=equipmentId]'); if (eq){ eq.value = 'e4'; eq.dispatchEvent(new Event('change', { bubbles: true })); } });
    await clearToasts(page); await saveRT(page); await W(page, 2500);
    await getFail(page, null);
    const o1 = await jobDoc(page, P + 'j_o1'), o2 = await jobDoc(page, P + 'j_o2'), cl = await jobDoc(page, P + 'j_cl'), t7b = await toasts(page);
    const ev7 = await events(page, P + 'j_o1', 'cleared — immediate hazard red tag \\(same appliance, red tag on JOB-1002\\)');
    const hz7 = await page.evaluate(() => S.hazards.find(h => h.description === 'W4 new immediate'));
    check(vn + ' 7a new immediate tag: other open job leftSafe cleared (server values kept) + timeline; completed job untouched', !!hz7 && hz7.equipmentId === 'e4' && !o1.readings.leftSafe && o1.readings.srv === 'a' && ev7.length === 1 && cl.readings.leftSafe === true, { eq: hz7?.equipmentId, o1: o1.readings, ev7, cl: cl.readings });
    check(vn + ' 7b fresh read fails: that job NOT written from the phone copy (server unchanged), toast names it', o2.readings.leftSafe === true && o2.readings.srv === 'b' && !('localOnly' in o2.readings) && t7b.some(t => new RegExp(`couldn't be checked or cleared on JOB-72${P}`).test(t)), { o2: o2.readings, t7b });
    await wipe(page);

    // ---------- 8. W4: "no red tag needed" -> red tag (immediate) clears leftSafe on other open job ----------
    await page.evaluate(async id => { await db.doc('jobs/' + id).update({ readings: { leftSafe: true, srv: 'b' } }); jobById(id).readings = { leftSafe: true, srv: 'b' }; }, P + 'j_o2');
    await seedTag(page, P + 'hz_nt', { status: 'no_tag', tagOutcome: 'none_needed', hazardLevel: 'immediate', description: 'W4 reopen' });
    await page.evaluate(id => redTagPage(jobById('j2'), S.hazards.find(x => x.id === id)), P + 'hz_nt'); await W(page, 600);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); const r = f.querySelector('input[name=outcome][value=attached]'); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); });
    await clearToasts(page); await saveRT(page); await W(page, 2500);
    const t8 = await tag(page, P + 'hz_nt'), o2b = await jobDoc(page, P + 'j_o2');
    const ev8 = await events(page, P + 'j_o2', 'cleared — immediate hazard red tag \\(same appliance');
    check(vn + ' 8 reopen to immediate red tag clears leftSafe on another open job of the appliance (+ timeline)', t8.status === 'open' && !o2b.readings.leftSafe && ev8.length === 1, { st: t8.status, o2b: o2b.readings, ev8, t: await toasts(page) });
    await wipe(page);

    // ---------- 9. W3 decideExpense ----------
    await page.evaluate(() => setUser('u_acct', true)); await W(page, 300);
    const s9 = await page.evaluate(async () => {
      const job = jobById('j2'); const mk = async (id, extra) => { const m = Object.assign({ description: 'Exp ' + id, qty: 1, unitCost: 10, source: 'Supplier', by: 'Jordan Cole', byId: 'u_tech1', at: now(), status: 'pending' }, extra || {});
        await db.doc('jobs/j2/materials/' + id).set(m); const it = Object.assign({ id }, m); sub('j2').materials.unshift(it); return it; };
      const out = {};
      const i1 = await mk('m_r1', { receiptUrl: 'data:image/png;base64,AAA' });
      await db.doc('jobs/j2/materials/m_r1').update({ receiptUrl: 'data:image/png;base64,BBB' });
      out.r1 = await decideExpense(job, i1, 'approved'); out.st1 = (await db.doc('jobs/j2/materials/m_r1').get()).data().status;
      const i2 = await mk('m_d2');
      await db.doc('jobs/j2/materials/m_d2').update({ status: 'rejected', decidedBy: 'Owner Olivia' });
      document.querySelectorAll('#toasts .toast').forEach(t => t.remove());
      out.r2 = await decideExpense(job, i2, 'approved'); out.t2 = [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent.trim()); out.st2 = (await db.doc('jobs/j2/materials/m_d2').get()).data().status;
      const i3 = await mk('m_a3', { attachments: [{ id: 'a1', label: 'x' }] });
      await db.doc('jobs/j2/materials/m_a3').update({ attachments: [{ id: 'a1', label: 'x' }, { id: 'a2', label: 'y' }] });
      out.r3 = await decideExpense(job, i3, 'approved'); out.st3 = (await db.doc('jobs/j2/materials/m_a3').get()).data().status;
      // with a transaction-capable database
      let tx = 0;
      db.runTransaction = async fn => { tx++; const ops = []; await fn({ get: ref => ref.get(), update: (ref, d) => ops.push([ref, d]) }); for (const [r, d] of ops) await r.update(d); };
      const i4 = await mk('m_t4');
      out.r4 = await decideExpense(job, i4, 'approved'); out.st4 = (await db.doc('jobs/j2/materials/m_t4').get()).data().status;
      const i5 = await mk('m_t5', { source: 'Stock' });
      await db.doc('jobs/j2/materials/m_t5').update({ source: 'Home Depot' });
      out.r5 = await decideExpense(job, i5, 'rejected'); out.st5 = (await db.doc('jobs/j2/materials/m_t5').get()).data().status;
      const i6 = await mk('m_t6');
      await db.doc('jobs/j2/materials/m_t6').update({ status: 'approved', decidedBy: 'Owner Olivia' });
      out.r6 = await decideExpense(job, i6, 'rejected'); out.st6 = (await db.doc('jobs/j2/materials/m_t6').get()).data().status;
      out.tx = tx; delete db.runTransaction;
      return out; });
    const t9 = await toasts(page);
    check(vn + ' 9a changed receipt -> refused "This expense changed", still pending', s9.r1 === false && s9.st1 === 'pending', s9);
    check(vn + ' 9b already rejected -> refused "Already rejected by Owner Olivia", unchanged', s9.r2 === false && s9.st2 === 'rejected' && (s9.t2 || []).some(t => /Already rejected by Owner Olivia/.test(t)), s9.t2);
    check(vn + ' 9c changed attachments -> refused', s9.r3 === false && s9.st3 === 'pending');
    check(vn + ' 9d with runTransaction: decide works; changed source refused; already approved refused ("Already approved by Owner Olivia")', s9.tx === 3 && s9.r4 === true && s9.st4 === 'approved' && s9.r5 === false && s9.st5 === 'pending' && s9.r6 === false && s9.st6 === 'approved' && t9.some(t => /Already approved by Owner Olivia/.test(t)), s9);
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);

    // ---------- 10. autoup messages: already upgraded elsewhere / tag closed ----------
    await seedTag(page, P + 'hz_au1', { description: 'AU1' });
    await page.evaluate(async id => { await db.doc('hazards/' + id).update({ hazardLevel: 'immediate', upgradedToImmediate: { at: now(), by: 'Priya Nandan', byId: 'u_super' } }); }, P + 'hz_au1');
    await clearToasts(page);
    await page.evaluate(id => redTagPage(jobById('j2'), S.hazards.find(x => x.id === id), { at: now(), by: 'Jordan Cole', byId: 'u_tech1', jobId: 'j2', hazardId: id, late: true, key: null, lateMsg: 'x', autoUp: { full: { late: true, kept: true, key: null, lateMsg: '' }, rest: true } }), P + 'hz_au1'); await W(page, 2500);
    const m10a = await page.evaluate(() => document.querySelector('#overlays [data-latemsg]')?.textContent || '');
    check(vn + ' 10a autoup when someone else already upgraded: "Already upgraded to IMMEDIATE by Priya Nandan — nothing was changed."', /Already upgraded to IMMEDIATE by Priya Nandan — nothing was changed/.test(m10a), { m10a, t: await toasts(page) });
    await page.evaluate(() => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
    await seedTag(page, P + 'hz_au2', { description: 'AU2' });
    await page.evaluate(async id => { await db.doc('hazards/' + id).update({ status: 'resolved' }); }, P + 'hz_au2');
    await clearToasts(page);
    await page.evaluate(id => redTagPage(jobById('j2'), S.hazards.find(x => x.id === id), { at: now(), by: 'Jordan Cole', byId: 'u_tech1', jobId: 'j2', hazardId: id, late: true, key: null, lateMsg: 'x', autoUp: { full: { late: true, kept: true, key: null, lateMsg: '' }, rest: false } }), P + 'hz_au2'); await W(page, 2500);
    const m10b = await page.evaluate(() => document.querySelector('#overlays [data-latemsg]')?.textContent || ''), t10b = await toasts(page);
    check(vn + ' 10b autoup on a closed red tag: "This red tag was closed — the IMMEDIATE answer is kept on this phone; ask your Team Leader or the owner."', /This red tag was closed — the IMMEDIATE answer is kept on this phone; ask your Team Leader or the owner/.test(m10b) && (await tag(page, P + 'hz_au2')).hazardLevel === 'not_immediate', { m10b, t10b });
    await page.evaluate(() => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
    await wipe(page);

    // ---------- 11. no empty actionbar on an older report card (viewer without G2/G1) ----------
    await seedRep(page, P + 'hzr_a11', { description: 'AB A', at: ago(300) });
    await seedRep(page, P + 'hzr_b11', { description: 'AB B', at: ago(100), followUpOf: P + 'hzr_a11' });
    await page.evaluate(() => setUser('u_appr', true)); await W(page, 300);
    const ab = await page.evaluate(id => { const c = hzReportCard(S.hzreports.find(r => r.id === id), jobById('j2')); return c ? { has: !!c.querySelector('[data-hzrnewer]'), empty: [...c.querySelectorAll('.actionbar')].filter(a => !a.children.length).length } : null; }, P + 'hzr_a11');
    check(vn + ' 11 older report card for a G3: newer-update note shown, no empty .actionbar', ab && ab.has && ab.empty === 0, ab);
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);

    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
