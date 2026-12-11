// Round 1e fix tests: hazard report chains (older-only close, newer update gate, late update notice, retries, reporter told),
// R38 upgrade clears leftSafe on other open jobs of the appliance, expense replace offline / decide on changed values,
// no 7-day ids expiry, no duplicate INCOMPLETE notice on upgrade, late create immediate auto-applied (+ failure).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info).slice(0, 700) : '')); };
const toasts = p => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(t => (t.classList.contains('bad') ? '[bad] ' : '[ok] ') + t.textContent.trim()));
const clearToasts = p => p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
const wipe = p => p.evaluate(async () => { draftFlushAll(); await new Promise(r => setTimeout(r, 50)); while (document.querySelector('#overlays').children.length) closeOverlay(); const a = await idb(); for (const k of await a.keys('drafts', '')) await a.del('drafts', k); await draftsRefresh();
  for (let i = localStorage.length - 1; i >= 0; i--){ const k = localStorage.key(i); if (k && (k.startsWith('sr_rtdraft_') || k.startsWith('sr_hzdraft_'))) localStorage.removeItem(k); } });
// slow writes (re) and failing updates (failRe, n times)
const hook = p => p.evaluate(() => {
  if (window.__origDoc) return; window.__origDoc = MemDB.prototype.doc;
  MemDB.prototype.doc = function(path){ const d = window.__origDoc.call(this, path);
    const s0 = d.set, u0 = d.update;
    if (window.__slowRe && window.__slowRe.test(path)){
      d.set = data => new Promise(r => setTimeout(() => r(s0(data)), window.__slowMs));
      d.update = data => new Promise(r => setTimeout(() => r(u0(data)), window.__slowMs)); }
    if (window.__failRe && window.__failRe.test(path) && window.__failN > 0){
      const uu = d.update; d.update = data => { if (window.__failN > 0){ window.__failN--; return Promise.reject(new Error('permission-denied (test)')); } return uu(data); }; }
    return d; }; });
const slow = (p, re, ms) => p.evaluate(([re, ms]) => { window.__slowRe = re ? new RegExp(re) : null; window.__slowMs = ms; }, [re, ms]);
const fail = (p, re, n) => p.evaluate(([re, n]) => { window.__failRe = re ? new RegExp(re) : null; window.__failN = n; }, [re, n]);
const saveRT = async page => { await page.click('#overlays [data-review]'); await W(page, 300); await page.click('#overlays [data-mfc]:not([hidden]) button:visible >> text=/Save as incomplete|I confirm/'); };
const notes = (p, re) => p.evaluate(async re => (await db.collection('notifications').get()).docs.map(d => d.data()).filter(m => new RegExp(re).test(m.message || '')), re);
const rep = (p, id) => p.evaluate(async id => (await db.doc('hzreports/' + id).get()).data(), id);
const tag = (p, id) => p.evaluate(async id => (await db.doc('hazards/' + id).get()).data(), id);
const seedRep = (p, id, extra) => p.evaluate(async ([id, extra]) => {
  const base = { jobId: 'j2', equipmentId: 'e4', customerId: 'c4', siteAddress: jobById('j2').siteAddress, immediate: false, attachments: [], status: 'open', by: 'Alex Kim', byId: 'u_appr', byLic: 'G3', supervisorId: null, notifiedIds: [], notifiedRoles: ['managers'] };
  const r = Object.assign(base, extra); await db.doc('hzreports/' + id).set(r);
  const i = S.hzreports.findIndex(x => x.id === id); if (i >= 0) S.hzreports[i] = Object.assign({ id }, r); else S.hzreports.push(Object.assign({ id }, r)); }, [id, extra]);
const ago = s => new Date(Date.now() - s * 1000).toISOString();
const seedTag = (p, id, extra) => p.evaluate(async ([id, extra]) => { const rec = Object.assign({ rtv: 2, jobId: 'j2', customerId: 'c4', siteAddress: jobById('j2').siteAddress, equipmentId: 'e4', hazardLevel: 'not_immediate', tagOutcome: 'attached', description: 'Seed tag ' + id, status: 'open', by: 'Jordan Cole', byId: 'u_tech1', at: now(), createdAt: now(), attachments: [], history: [], shutoff: {} }, extra || {});
  await db.doc('hazards/' + id).set(rec); const i = S.hazards.findIndex(x => x.id === id); if (i >= 0) S.hazards[i] = Object.assign({ id }, rec); else S.hazards.push(Object.assign({ id }, rec)); }, [id, extra]);

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const { page, log, ctx } = await h.open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hook(page);
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);

    // ---------- 1. Chain A (older, not immediate) + B (newer, immediate) ----------
    await seedRep(page, 'hzr_a1', { description: 'Chain A old', at: ago(300) });
    await seedRep(page, 'hzr_b1', { description: 'Chain B new', at: ago(100), immediate: true, followUpOf: 'hzr_a1', byId: 'u_tech2', by: 'Sam Reyes' });
    await page.evaluate(() => openJob('j2', 'safety')); await W(page, 700);
    const s1 = await page.evaluate(() => { const a = document.querySelector('#main [data-hzr="hzr_a1"]');
      const btns = [...a.querySelectorAll('.actionbar button')].map(b => [b.textContent.trim(), b.disabled]);
      return { newer: a.querySelector('[data-hzrnewer]')?.textContent || '', btns, bActs: [...document.querySelectorAll('#main [data-hzr="hzr_b1"] .actionbar button')].map(b => [b.textContent.trim(), b.disabled]) }; });
    check(vn + ' 1a older report A: "There is a newer update — open report hzr_b1", its 3 actions disabled; B actions enabled',
      /There is a newer update — open report hzr_b1/.test(s1.newer) && s1.btns.length === 3 && s1.btns.every(x => x[1]) && s1.bActs.length >= 2 && s1.bActs.every(x => !x[1]), s1);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.click('#main [data-hzr="hzr_a1"] [data-hzrnewer] button'); await W(page, 400);
    const foc = await page.evaluate(() => document.activeElement?.getAttribute('data-hzr'));
    check(vn + ' 1b "Open report hzr_b1" button moves to B\'s card', foc === 'hzr_b1', { foc });
    // the close form on A (opened before B arrived) is refused at submit
    await clearToasts(page);
    await page.evaluate(() => hzCloseForm(S.hzreports.find(r => r.id === 'hzr_a1'), jobById('j2'))); await W(page, 300);
    await page.fill('#overlays textarea[name=why]', 'checked, fine'); await page.click('#overlays button:has-text("Close report")'); await W(page, 800);
    const s1c = { a: (await rep(page, 'hzr_a1')).status, b: (await rep(page, 'hzr_b1')).status, t: await toasts(page) };
    check(vn + ' 1c closing A "not a hazard" while newer B is open: refused (toast), A and B both still open', s1c.a === 'open' && s1c.b === 'open' && s1c.t.some(t => /newer update — open report hzr_b1/.test(t)), s1c);
    // direct chain close from A (as a late/other path would do): never closes newer B
    const r1d = await page.evaluate(async () => { const a = S.hzreports.find(r => r.id === 'hzr_a1'); return hzrCloseChain(a, { status: 'closed', closedReason: 'x', closedBy: 'Jordan Cole', closedById: 'u_tech1', closedAt: now() }, 'j2'); });
    check(vn + ' 1d hzrCloseChain from older A leaves newer immediate B OPEN', (await rep(page, 'hzr_b1')).status === 'open' && r1d.closed === 0, r1d);
    // red tag from B closes A (older), reporter of A told
    await page.evaluate(() => redTagPage(jobById('j2'), null, null, S.hzreports.find(r => r.id === 'hzr_b1'))); await W(page, 600);
    await saveRT(page); await W(page, 2000);
    const a1 = await rep(page, 'hzr_a1'), b1 = await rep(page, 'hzr_b1');
    const nA1 = await notes(page, 'was closed with update hzr_b1');
    check(vn + ' 1e red tag from newer B: B tagged, older A tagged "closed with update hzr_b1" (same tag), A\'s reporter told', b1.status === 'tagged' && a1.status === 'tagged' && a1.chainNote === 'closed with update hzr_b1' && a1.hazardId === b1.hazardId && nA1.some(n => n.toUser === 'u_appr'), { a: [a1.status, a1.chainNote], b: b1.status, nA1: nA1.map(n => [n.toUser, n.message]) });
    await wipe(page);

    // ---------- 2. Immediate older report never closed by a non-immediate red tag ----------
    await seedRep(page, 'hzr_a2', { description: 'Chain2 A old IMMEDIATE', at: ago(300), immediate: true });
    await seedRep(page, 'hzr_b2', { description: 'Chain2 B new not immediate', at: ago(100), immediate: false, followUpOf: 'hzr_a2' });
    await page.evaluate(() => redTagPage(jobById('j2'), null, null, S.hzreports.find(r => r.id === 'hzr_b2'))); await W(page, 600);
    await clearToasts(page); await saveRT(page); await W(page, 2000);
    const a2 = await rep(page, 'hzr_a2'), b2 = await rep(page, 'hzr_b2'), t2 = await toasts(page);
    check(vn + ' 2 non-immediate red tag from B: B tagged, older IMMEDIATE report A left OPEN, user told', b2.status === 'tagged' && a2.status === 'open' && t2.some(t => /hzr_a2 was marked IMMEDIATE/.test(t)), { a2: a2.status, b2: b2.status, t2 });
    await wipe(page);

    // ---------- 3. Newer update B arrives after A was tagged: stays open, managers told once ----------
    await seedRep(page, 'hzr_a3', { description: 'Chain3 A', at: ago(300), status: 'tagged', hazardId: 'hz_x3', taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: ago(200) });
    await seedRep(page, 'hzr_b3', { description: 'Chain3 B late', at: ago(100), immediate: true, followUpOf: 'hzr_a3' });
    await page.evaluate(() => hzRelinkPending()); await W(page, 800);
    await page.evaluate(() => hzRelinkPending()); await W(page, 800);
    const b3 = await rep(page, 'hzr_b3');
    const n3 = await notes(page, '^Update to an already handled hazard report on JOB-1002 — needs review');
    check(vn + ' 3 late update after A tagged: B stays OPEN, managers told "Update to an already handled hazard report on JOB-1002 — needs review" exactly once', b3.status === 'open' && !!b3.handledChainToldAt && n3.length === 1 && n3[0].toRole === 'managers', { b3: b3.status, n3: n3.map(n => n.message) });
    // created by the G3 form as an update of a handled report: told once at creation
    await page.evaluate(() => setUser('u_appr', true)); await W(page, 300);
    await page.evaluate(() => hazardReportForm(jobById('j2'), { followUpOf: 'hzr_a3', description: 'Chain3 C via form', immediate: true, at: now(), byId: 'u_appr', jobId: 'j2' })); await W(page, 600);
    await page.evaluate(() => { const f = [...document.querySelectorAll('#overlays form')].pop(); const r = f.querySelector('input[name=imm][value=yes]'); r.checked = true; f.requestSubmit(); }); await W(page, 2000);
    const c3 = await page.evaluate(async () => (await db.collection('hzreports').get()).docs.map(d => Object.assign({ id: d.id }, d.data())).find(x => x.description === 'Chain3 C via form'));
    const n3b = await notes(page, '^Update to an already handled hazard report on JOB-1002 — needs review');
    check(vn + ' 3b G3 sends an update of a handled report: stays open, managers told (once more, for this report)', !!c3 && c3.status === 'open' && !!c3.handledChainToldAt && n3b.length === 2, { c3: c3 && [c3.status, c3.handledChainToldAt], n: n3b.length, t: await toasts(page) });
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);
    await wipe(page);

    // ---------- 4. "Not a hazard" chain close fails -> toast; retried by relink (older only) ----------
    await seedRep(page, 'hzr_a4', { description: 'Chain4 A old', at: ago(300) });
    await seedRep(page, 'hzr_b4', { description: 'Chain4 B new', at: ago(100), followUpOf: 'hzr_a4' });
    await page.evaluate(() => openJob('j2', 'safety')); await W(page, 500);
    await clearToasts(page);
    await fail(page, '^hzreports/hzr_a4$', 1);
    await page.evaluate(() => hzCloseForm(S.hzreports.find(r => r.id === 'hzr_b4'), jobById('j2'))); await W(page, 300);
    await page.fill('#overlays textarea[name=why]', 'pilot only, no leak'); await page.click('#overlays button:has-text("Close report")'); await W(page, 1200);
    const t4 = await toasts(page);
    const a4a = (await rep(page, 'hzr_a4')).status;
    check(vn + ' 4a B closed not a hazard; chain close of older A failed -> toast to the user, A still open', (await rep(page, 'hzr_b4')).status === 'closed' && a4a === 'open' && t4.some(t => /couldn't be closed with this one \(hzr_a4\)/.test(t)), { a4a, t4 });
    await fail(page, null, 0);
    await page.evaluate(() => hzRelinkPending()); await W(page, 1000);
    const a4 = await rep(page, 'hzr_a4');
    check(vn + ' 4b relink retries the failed "not a hazard" close: A closed "closed with update hzr_b4"', a4.status === 'closed' && a4.chainNote === 'closed with update hzr_b4' && a4.closedReason === 'pilot only, no leak', { a4: [a4.status, a4.chainNote] });
    await wipe(page);

    // ---------- 5. R38 upgrade clears leftSafe on another open job for the same appliance ----------
    await page.evaluate(async () => {
      const j = Object.assign({}, jobById('j2'), { refNumber: 'JOB-1902', status: 'assigned', readings: { leftSafe: true } }); delete j.id;
      await db.doc('jobs/j_e4b').set(j); S.jobs.push(Object.assign({ id: 'j_e4b' }, j)); S.jobSub.j_e4b = emptySub();
      const jc = Object.assign({}, jobById('j2'), { refNumber: 'JOB-1903', status: 'completed', closedAt: now(), readings: { leftSafe: true } }); delete jc.id;
      await db.doc('jobs/j_e4c').set(jc); S.jobs.push(Object.assign({ id: 'j_e4c' }, jc)); S.jobSub.j_e4c = emptySub();
    });
    await seedTag(page, 'hz_5');
    await page.evaluate(() => redTagPage(jobById('j2'), S.hazards.find(x => x.id === 'hz_5'))); await W(page, 500);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.level.value = 'immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true })); });
    await saveRT(page); await W(page, 2000);
    const s5 = await page.evaluate(async () => ({ other: !!((await db.doc('jobs/j_e4b').get()).data().readings || {}).leftSafe, closed: !!((await db.doc('jobs/j_e4c').get()).data().readings || {}).leftSafe,
      ev: (await db.collection('jobs/j_e4b/events').get()).docs.map(d => d.data().note).filter(n => /cleared — red tag upgraded/.test(n || '')) }));
    check(vn + ' 5 upgrade clears leftSafe on another OPEN job of the same appliance (timeline entry), closed job untouched', (await tag(page, 'hz_5')).hazardLevel === 'immediate' && !s5.other && s5.closed && s5.ev.length === 1, s5);
    await wipe(page);

    // ---------- 6. No duplicate INCOMPLETE notice on upgrade (clause changes s.14(3)(d) -> s.13(3)(e)) ----------
    await seedTag(page, 'hz_6', { tagOutcome: 'not_attached', noTagReason: 'other', noTagNote: 'no access', description: 'Seed tag hz_6 incomplete', incomplete: true });
    const n6a = (await notes(page, 'Red tag saved INCOMPLETE')).length;
    await page.evaluate(() => redTagPage(jobById('j2'), S.hazards.find(x => x.id === 'hz_6'))); await W(page, 500);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.level.value = 'immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true })); });
    await saveRT(page); await W(page, 2000);
    const n6b = (await notes(page, 'Red tag saved INCOMPLETE')).length;
    const t6 = await tag(page, 'hz_6');
    check(vn + ' 6 upgrade of an incomplete tag (only the clause text changes): no second INCOMPLETE notice', t6.hazardLevel === 'immediate' && (t6.missingAtSave || []).some(m => /s\.13\(3\)\(e\)/.test(m)) && n6b === n6a, { n6a, n6b });
    await wipe(page);

    // ---------- 7. Late create: newer = Immediate + code clause -> IMMEDIATE written at once, rest opened; page closed -> managers told ----------
    await page.evaluate(() => redTagPage(jobById('j2'), null)); await W(page, 600);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.description.value = 'Late7 auto'; f.description.dispatchEvent(new Event('input', { bubbles: true })); f.level.value = 'not_immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true })); });
    await slow(page, '^hazards/', 2500); await saveRT(page); await W(page, 2600); await W(page, 1500); await slow(page, null, 0);
    const id7 = await page.evaluate(async () => (await db.collection('hazards').get()).docs.find(d => d.data().description === 'Late7 auto')?.id);
    await page.click('#overlays [data-back]'); await W(page, 200);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.level.value = 'immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true })); f.codeRef.value = 'B149.1 7.x'; f.codeRef.dispatchEvent(new Event('input', { bubbles: true })); });
    await clearToasts(page); await saveRT(page); await W(page, 2500);
    const s7 = await page.evaluate(async id => { const f = document.querySelector('#overlays form.rtpage'); const d = (await db.doc('hazards/' + id).get()).data();
      return { lvl: d.hazardLevel, code: d.codeRef || '', formOpen: !!f, codeForm: f ? f.codeRef.value : null, lvlDis: f ? f.level.disabled : null, msg: f?.querySelector('[data-latemsg]')?.textContent || '', drafts: rtDrafts(x => x.hazardId === id).length }; }, id7);
    await page.evaluate(() => { while (document.querySelector('#overlays').children.length) closeOverlay(); }); // person closes the page
    const n7 = await notes(page, 'UPGRADED TO IMMEDIATE HAZARD.*Late7 auto');
    check(vn + ' 7 late create (immediate + code clause newer): IMMEDIATE written at once, managers told (page closed after), code clause NOT written, page re-opened with it, phone copy kept', s7.lvl === 'immediate' && s7.code === '' && s7.formOpen && s7.codeForm === 'B149.1 7.x' && s7.lvlDis === true && /IMMEDIATE HAZARD recorded/.test(s7.msg) && s7.drafts === 1 && n7.length === 1, { s7, n7: n7.length });
    await wipe(page);

    // ---------- 8. Late create immediate: the automatic save fails -> "IMMEDIATE not recorded yet — kept on this phone" ----------
    await page.evaluate(() => redTagPage(jobById('j2'), null)); await W(page, 600);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.description.value = 'Late8 fail'; f.description.dispatchEvent(new Event('input', { bubbles: true })); f.level.value = 'not_immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true })); });
    await slow(page, '^hazards/', 2500); await saveRT(page); await W(page, 2600); await W(page, 1500); await slow(page, null, 0);
    const id8 = await page.evaluate(async () => (await db.collection('hazards').get()).docs.find(d => d.data().description === 'Late8 fail')?.id);
    await page.click('#overlays [data-back]'); await W(page, 200);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.level.value = 'immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true })); });
    await fail(page, '^hazards/', 1);
    await clearToasts(page); await saveRT(page); await W(page, 2500);
    await fail(page, null, 0);
    const s8 = await page.evaluate(async id => { const f = document.querySelector('#overlays form.rtpage'); return { lvl: (await db.doc('hazards/' + id).get()).data().hazardLevel, formOpen: !!f, lvlForm: f?.level.value, msg: f?.querySelector('[data-latemsg]')?.textContent || '', drafts: rtDrafts(x => x.hazardId === id).length }; }, id8);
    const t8 = await toasts(page);
    check(vn + ' 8 auto upgrade fails: stored still not immediate, page open with Immediate selected, "IMMEDIATE not recorded yet — kept on this phone", phone copy kept', s8.lvl === 'not_immediate' && s8.formOpen && s8.lvlForm === 'immediate' && /IMMEDIATE not recorded yet — kept on this phone/.test(s8.msg) && t8.some(t => /IMMEDIATE not recorded yet — kept on this phone/.test(t)) && s8.drafts === 1, { s8, t8 });
    await clearToasts(page); await saveRT(page); await W(page, 2000);
    check(vn + ' 8b Save on the re-opened page records the upgrade', (await tag(page, id8)).hazardLevel === 'immediate', { t: await toasts(page) });
    await wipe(page);

    // ---------- 9. Expense: Replace offline blocked; decideExpense refuses changed values ----------
    await page.evaluate(() => materialForm(jobById('j2'))); await W(page, 500);
    await page.evaluate(() => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.description.value = 'Late part 9'; f.qty.value = '1'; f.description.dispatchEvent(new Event('input', { bubbles: true })); });
    await slow(page, '^jobs/j2/materials/', 2500); await page.evaluate(() => [...document.querySelectorAll('#overlays form')].pop().requestSubmit()); await W(page, 2600); await W(page, 1500); await slow(page, null, 0);
    await page.evaluate(() => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.qty.value = '4'; f.qty.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.evaluate(() => [...document.querySelectorAll('#overlays form')].pop().requestSubmit()); await W(page, 1500);
    await ctx.setOffline(true); await W(page, 400);
    await clearToasts(page);
    const dis9 = await page.evaluate(() => { const b = document.querySelector('#overlays [data-exprep]'); return { has: b.hasAttribute('data-online'), dis: b.disabled }; });
    await page.evaluate(() => { const b = document.querySelector('#overlays [data-exprep]'); b.disabled = false; b.click(); }); await W(page, 800);
    const s9 = await page.evaluate(async () => (await db.collection('jobs/j2/materials').get()).docs.map(d => d.data()).filter(x => x.description === 'Late part 9').map(x => x.qty));
    const t9 = await toasts(page);
    check(vn + ' 9a Replace earlier expense offline: button marked data-online, click refused ("signal"), nothing changed', dis9.has && JSON.stringify(s9) === '[1]' && t9.some(t => /signal/i.test(t)), { dis9, s9, t9 });
    await ctx.setOffline(false); await W(page, 400);
    await wipe(page);
    await page.evaluate(() => setUser('u_acct', true)); await W(page, 300);
    const s9b = await page.evaluate(async () => {
      const job = jobById('j2'); const item = sub('j2').materials.find(m => m.description === '3/8 x 3/4 line set, 25 ft');
      await db.doc('jobs/j2/materials/' + item.id).update({ qty: 2 });
      const r = await decideExpense(job, item, 'approved');
      const st = (await db.doc('jobs/j2/materials/' + item.id).get()).data();
      const r2 = await decideExpense(job, item, 'approved');
      const st2 = (await db.doc('jobs/j2/materials/' + item.id).get()).data();
      return { r, st: st.status || 'pending', r2, st2: st2.status }; });
    const t9b = await toasts(page);
    check(vn + ' 9b decideExpense on changed values: refused "This expense changed — check the new values", still pending; after refresh the decision works', s9b.r === false && s9b.st === 'pending' && t9b.some(t => /This expense changed — check the new values/.test(t)) && s9b.r2 === true && s9b.st2 === 'approved', { s9b, t9b });
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);

    // ---------- 10. No 7-day expiry of ids-only records ----------
    const s10 = await page.evaluate(async () => {
      const sc = draftScope(); const k = draftKeyOf(sc, null, 'jobNew_x') + DRAFT_IDS;
      const a = await idb(); await a.put('drafts', k, Object.assign({}, sc, { jobId: null, name: 'jobNew_x', at: new Date(Date.now() - 30 * DAY).toISOString(), idsOnly: true, cids: { job: { id: 'job_old', tried: true } } }));
      DRAFT_AGED = false; await draftsRefresh(); await new Promise(r => setTimeout(r, 100));
      const still = (await a.get('drafts', k)) !== undefined; await a.del('drafts', k); return { still, src: typeof DRAFT_IDS_AGED === 'undefined' }; });
    check(vn + ' 10 ids-only record of a new-job form 30 days old is NOT deleted at start-up (no day limit)', s10.still && s10.src, s10);

    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
