// Round 1d fix tests: R38 upgrade (late + normal edit), MAIN GAS OFF on edit, leave after late create, photo matching,
// hazard report chains, expense late-arrival choice. Timeout lowered to 1.5 s by h3.js.
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const toasts = p => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(t => (t.classList.contains('bad') ? '[bad] ' : '[ok] ') + t.textContent.trim()));
const clearToasts = p => p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
const wipe = p => p.evaluate(async () => { draftFlushAll(); await new Promise(r => setTimeout(r, 50)); while (document.querySelector('#overlays').children.length) closeOverlay(); const a = await idb(); for (const k of await a.keys('drafts', '')) await a.del('drafts', k); await draftsRefresh();
  for (let i = localStorage.length - 1; i >= 0; i--){ const k = localStorage.key(i); if (k && (k.startsWith('sr_rtdraft_') || k.startsWith('sr_hzdraft_'))) localStorage.removeItem(k); } });
const slow = (p, re, ms) => p.evaluate(([re, ms]) => {
  window.__slowRe = re ? new RegExp(re) : null; window.__slowMs = ms;
  if (!window.__origDoc){ window.__origDoc = MemDB.prototype.doc; MemDB.prototype.doc = function(path){ const d = window.__origDoc.call(this, path);
    if (window.__slowRe && window.__slowRe.test(path)){ const s0 = d.set, u0 = d.update;
      d.set = data => new Promise(r => setTimeout(() => r(s0(data)), window.__slowMs));
      d.update = data => new Promise(r => setTimeout(() => r(u0(data)), window.__slowMs)); }
    return d; }; }
}, [re, ms]);
const saveRT = async page => { await page.click('#overlays [data-review]'); await W(page, 300); await page.click('#overlays [data-mfc]:not([hidden]) button:visible >> text=/Save as incomplete|I confirm/'); };
const notes = (p, re) => p.evaluate(async re => (await db.collection('notifications').get()).docs.map(d => d.data().message || '').filter(m => new RegExp(re).test(m)), re);
const setLeftSafe = p => p.evaluate(async () => { const j = jobById('j2'); const rr = Object.assign({}, j.readings || {}, { leftSafe: true }); await db.doc('jobs/j2').update({ readings: rr }); j.readings = rr; });
const leftSafe = p => p.evaluate(async () => !!((await db.doc('jobs/j2').get()).data().readings || {}).leftSafe);
const seedTag = (p, id, extra) => p.evaluate(async ([id, extra]) => { const rec = Object.assign({ rtv: 2, jobId: 'j2', customerId: 'c4', siteAddress: jobById('j2').siteAddress, equipmentId: 'e4', hazardLevel: 'not_immediate', tagOutcome: 'attached', description: 'Seed tag ' + id, status: 'open', by: 'Jordan Cole', byId: 'u_tech1', at: now(), createdAt: now(), attachments: [], history: [], shutoff: {} }, extra || {});
  await db.doc('hazards/' + id).set(rec); S.hazards.push(Object.assign({ id }, rec)); }, [id, extra]);
const tag = (p, id) => p.evaluate(async id => (await db.doc('hazards/' + id).get()).data(), id);

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const { page, log } = await h.open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);

    // ---------- A. Late create "No immediate hazard"; newer try "Immediate hazard" -> edit page, Save upgrades ----------
    await setLeftSafe(page);
    await page.evaluate(() => redTagPage(jobById('j2'), null)); await W(page, 600);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.description.value = 'R38 late A'; f.description.dispatchEvent(new Event('input', { bubbles: true })); f.level.value = 'not_immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true })); });
    await slow(page, '^hazards/', 2500); await saveRT(page); await W(page, 2600); await W(page, 1500); await slow(page, null, 0);
    const idA = await page.evaluate(async () => (await db.collection('hazards').get()).docs.find(d => d.data().description === 'R38 late A')?.id);
    await page.click('#overlays [data-back]'); await W(page, 200);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.level.value = 'immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true })); });
    await clearToasts(page); await saveRT(page); await W(page, 1800);
    const sA = await page.evaluate(async id => { const f = document.querySelector('#overlays form.rtpage'); return { lvlStored: (await db.doc('hazards/' + id).get()).data().hazardLevel, formOpen: !!f, drafts: rtDrafts(d => d.hazardId === id).length }; }, idA);
    const tA = await toasts(page);
    const tgA = await tag(page, idA);
    const nA = await notes(page, 'UPGRADED TO IMMEDIATE HAZARD.*R38 late A');
    check(vn + ' A late create (only the level newer): IMMEDIATE written at once (auto upgrade), no page left open, no phone copy left, history + upgradedToImmediate, leftSafe cleared, managers told once', !!idA && sA.lvlStored === 'immediate' && !sA.formOpen && sA.drafts === 0 && (tgA.history || []).some(x => /UPGRADED TO IMMEDIATE/.test(x.note || '')) && tgA.upgradedToImmediate?.byId === 'u_tech1' && !(await leftSafe(page)) && nA.length === 1, { idA, sA, tA, nA });
    await wipe(page);

    // ---------- B. Normal edit page: G3 can't, G2 upgrades, downgrade never written ----------
    await seedTag(page, 'hz_b');
    await setLeftSafe(page);
    await page.evaluate(() => setUser('u_appr', true)); await W(page, 300);
    await page.evaluate(() => redTagPage(jobById('j2'), S.hazards.find(x => x.id === 'hz_b'))); await W(page, 500);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.level.value = 'immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true })); });
    await clearToasts(page); await saveRT(page); await W(page, 1200);
    const tB0 = await toasts(page);
    check(vn + ' B G3: upgrade refused (licence/role message), tag still not immediate', (await tag(page, 'hz_b')).hazardLevel === 'not_immediate' && tB0.some(t => /G2|role/i.test(t)), { tB0 });
    await wipe(page);
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);
    await page.evaluate(() => redTagPage(jobById('j2'), S.hazards.find(x => x.id === 'hz_b'))); await W(page, 500);
    const hintB = await page.locator('#overlays [data-uphint]').count();
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.level.value = 'immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true })); });
    await clearToasts(page); await saveRT(page); await W(page, 1500);
    const tgB = await tag(page, 'hz_b');
    check(vn + ' B G2: upgrade written, hint shown, leftSafe cleared, "UPGRADED" notice, audit entry', hintB === 1 && tgB.hazardLevel === 'immediate' && !(await leftSafe(page)) && (await notes(page, 'UPGRADED TO IMMEDIATE HAZARD.*Seed tag hz_b')).length === 1
      && (await page.evaluate(async () => (await db.collection('auditlog').get()).docs.some(d => d.data().type === 'redtag_upgraded'))), { hintB, lvl: tgB.hazardLevel, t: await toasts(page) });
    await page.evaluate(() => redTagPage(jobById('j2'), S.hazards.find(x => x.id === 'hz_b'))); await W(page, 500);
    const disB = await page.evaluate(() => document.querySelector('#overlays form.rtpage').level.disabled);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.level.disabled = false; f.level.value = 'not_immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true })); f.codeRef.value = 'B149.1 test'; f.codeRef.dispatchEvent(new Event('input', { bubbles: true })); });
    await saveRT(page); await W(page, 1500);
    const tgB2 = await tag(page, 'hz_b');
    check(vn + ' B downgrade: select disabled on an immediate tag; forced "not immediate" is never written (other change saved)', disB === true && tgB2.hazardLevel === 'immediate' && tgB2.codeRef === 'B149.1 test', { disB, lvl: tgB2.hazardLevel, code: tgB2.codeRef });
    await wipe(page);

    // ---------- C. MAIN GAS OFF notice when the main shut-off is added by an edit ----------
    await seedTag(page, 'hz_c', { hazardLevel: 'immediate' });
    await page.evaluate(() => redTagPage(jobById('j2'), S.hazards.find(x => x.id === 'hz_c'))); await W(page, 500);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.so_meter.checked = true; f.so_meter.dispatchEvent(new Event('change', { bubbles: true })); f.so_at.value = toLocalInput(new Date(Date.now() + 60000).toISOString()); f.so_at.dispatchEvent(new Event('change', { bubbles: true })); });
    await saveRT(page); await W(page, 1500);
    const nC = await notes(page, 'Seed tag hz_c · MAIN GAS OFF \\(shut-off added by Jordan Cole\\)');
    check(vn + ' C edit adds main gas shut-off -> managers "· MAIN GAS OFF" notice once', nC.length === 1 && !!(await tag(page, 'hz_c')).shutoff?.meter, { nC });
    await page.evaluate(() => redTagPage(jobById('j2'), S.hazards.find(x => x.id === 'hz_c'))); await W(page, 500);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.codeRef.value = 'x2'; f.codeRef.dispatchEvent(new Event('input', { bubbles: true })); });
    await saveRT(page); await W(page, 1500);
    check(vn + ' C a later edit (main already off) sends no second MAIN GAS OFF notice', (await notes(page, 'Seed tag hz_c · MAIN GAS OFF')).length === 1);
    await wipe(page);

    // ---------- D. Late create, then "I had to leave" with newer data -> written at once, managers told why ----------
    await setLeftSafe(page);
    await page.evaluate(() => redTagPage(jobById('j2'), null)); await W(page, 600);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.description.value = 'R38 leave D'; f.description.dispatchEvent(new Event('input', { bubbles: true })); f.level.value = 'not_immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true })); });
    await slow(page, '^hazards/', 2500); await saveRT(page); await W(page, 2600); await W(page, 1500); await slow(page, null, 0);
    const idD = await page.evaluate(async () => (await db.collection('hazards').get()).docs.find(d => d.data().description === 'R38 leave D')?.id);
    await page.click('#overlays [data-back]'); await W(page, 200);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.level.value = 'immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true }));
      f.so_meter.checked = true; f.so_meter.dispatchEvent(new Event('change', { bubbles: true })); f.so_at.value = toLocalInput(new Date(Date.now() - 60000).toISOString()); f.so_at.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.setInputFiles('#overlays [data-bar1] label[data-k=photo] input', [{ name: 'image.jpg', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') }]); await W(page, 300);
    await clearToasts(page);
    await page.click('#overlays [data-leave]'); await W(page, 400);
    await page.check('#overlays input[name=why] >> nth=0'); await page.fill('#overlays input[name=note]', 'customer threatened'); await page.click('#overlays button:has-text("Save now")'); await W(page, 3000);
    const tgD = await tag(page, idD);
    const sD = await page.evaluate(async id => ({ open: document.querySelectorAll('#overlays form.rtpage').length, drafts: rtDrafts(d => d.hazardId === id).length, n: (await db.collection('hazards').get()).docs.filter(d => d.data().description === 'R38 leave D').length }), idD);
    const nD = await notes(page, 'had to leave the site \\(Fight: customer threatened\\)');
    check(vn + ' D leave after late create: ONE record, edit written at once (immediate, main off, leftSite, photo), page closed, no phone copy', sD.n === 1 && tgD.hazardLevel === 'immediate' && !!tgD.shutoff?.meter && tgD.leftSite?.reason === 'fight' && (tgD.attachments || []).length === 1 && sD.open === 0 && sD.drafts === 0, { sD, lvl: tgD.hazardLevel, left: tgD.leftSite, att: (tgD.attachments || []).length, t: await toasts(page) });
    console.log("ND", JSON.stringify(nD.map(m=>m.slice(0,160)))); check(vn + " D managers told: had to leave + reason, UPGRADED, leftSafe cleared", nD.length >= 1 && (await notes(page, 'UPGRADED TO IMMEDIATE HAZARD.*R38 leave D')).length === 1 && !(await leftSafe(page)), { nD });
    await wipe(page);

    // ---------- F. Photo matching: same file name never dropped; ids survive a phone copy ----------
    const sF = await page.evaluate(async () => {
      const f = n => new File([new Uint8Array([137, 80, 78, 71])], n, { type: 'image/png' });
      const sv = { attachments: [{ id: 'att_x1', kind: 'photo', name: 'image.jpg', label: 'Other', note: '' }] };
      const r = {};
      const two = rtNewer(sv, r, [{ kind: 'photo', file: f('image.jpg'), label: 'Other', note: '' }, { kind: 'photo', file: f('image.jpg'), label: 'Other', note: '' }], null);
      const idNew = rtNewer(sv, r, [{ kind: 'photo', file: f('image.jpg'), label: 'Other', note: '', _att: { id: 'att_other' } }], null);
      const idSame = rtNewer(sv, r, [{ kind: 'photo', file: f('image.jpg'), label: 'Other', note: '', _att: { id: 'att_x1' } }], null);
      const di = await draftItems([{ kind: 'text', text: 'hello', label: 'Other', note: '', _att: { id: 'att_t1' } }]);
      const back = draftToItems(di.list);
      return { two: two ? two.newItems.length : 0, idNew: idNew ? idNew.newItems.length : 0, idSame: idSame ? idSame.newItems.length : 0, kept: di.list[0].attId, back: back[0]._att && back[0]._att.id };
    });
    check(vn + ' F two items named image.jpg vs one stored (no ids) -> both treated as new; other id -> new; same id -> matched; attId kept in a phone copy', sF.two === 2 && sF.idNew === 1 && sF.idSame === 0 && sF.kept === 'att_t1' && sF.back === 'att_t1', sF);

    // ---------- G. Hazard report chain: link shown, counted once, red tag from one closes the other ----------
    await page.evaluate(async () => {
      const base = { jobId: 'j2', equipmentId: 'e4', customerId: 'c4', siteAddress: jobById('j2').siteAddress, immediate: false, attachments: [], status: 'open', by: 'Alex Kim', byId: 'u_appr', byLic: 'G3', supervisorId: null, notifiedIds: [], notifiedRoles: ['managers'] };
      const r1 = Object.assign({}, base, { description: 'Chain report v1', at: new Date(Date.now() - 120000).toISOString() });
      const r2 = Object.assign({}, base, { description: 'Chain report v2', at: new Date(Date.now() - 60000).toISOString(), followUpOf: 'hzr_c1', immediate: true });
      await db.doc('hzreports/hzr_c1').set(r1); await db.doc('hzreports/hzr_c2').set(r2);
      S.hzreports.push(Object.assign({ id: 'hzr_c1' }, r1), Object.assign({ id: 'hzr_c2' }, r2));
    });
    await page.evaluate(() => openJob('j2', 'safety')); await W(page, 700);
    const sG = await page.evaluate(() => ({
      openAt: hzReportsAt({ jobId: 'j2' }).filter(hzrOpen).map(r => r.id), mine: hzReportsMine().filter(r => r.jobId === 'j2').map(r => r.id),
      near: hzReportsNear({ jobId: 'j2' }).map(r => r.id), ban: hzReportBanners(hzReportsAt({ jobId: 'j2' }))?.querySelectorAll('.rtban').length || 0,
      up: !!document.querySelector('#main [data-hzr="hzr_c2"] [data-hzrup]'), upBy: !!document.querySelector('#main [data-hzr="hzr_c1"] [data-hzrupby]') }));
    check(vn + ' G chain: counted once (newest open), cards show "Update of report" / "Updated by report"', JSON.stringify(sG.openAt) === '["hzr_c2"]' && JSON.stringify(sG.mine) === '["hzr_c2"]' && JSON.stringify(sG.near) === '["hzr_c2"]' && sG.ban === 1 && sG.up && sG.upBy, sG);
    await page.evaluate(() => redTagPage(jobById('j2'), null, null, S.hzreports.find(r => r.id === 'hzr_c2'))); await W(page, 600);
    await saveRT(page); await W(page, 2000);
    const sG2 = await page.evaluate(async () => { const a = (await db.doc('hzreports/hzr_c1').get()).data(), b2 = (await db.doc('hzreports/hzr_c2').get()).data(); return { a: [a.status, a.chainNote, a.hazardId], b: [b2.status, b2.hazardId] }; });
    check(vn + ' G red tag from report v2: v2 tagged, v1 tagged too with "closed with update hzr_c2" and the same red tag', sG2.b[0] === 'tagged' && sG2.a[0] === 'tagged' && sG2.a[1] === 'closed with update hzr_c2' && sG2.a[2] === sG2.b[1], sG2);
    check(vn + ' G jobGasOwn still counts every report (strict)', await page.evaluate(() => jobGasOwn(jobById('j2'))));
    await wipe(page);

    // ---------- H. Expense late-arrival: Replace earlier (pending) / already decided ----------
    const expTry = async (desc, qty) => {
      await page.evaluate(() => materialForm(jobById('j2'))); await W(page, 500);
      await page.evaluate(([d, q]) => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.description.value = d; f.qty.value = q; f.description.dispatchEvent(new Event('input', { bubbles: true })); }, [desc, qty]);
    };
    const submitTop = () => page.evaluate(() => [...document.querySelectorAll('#overlays form')].pop().requestSubmit());
    await expTry('Late part H', '1');
    await slow(page, '^jobs/j2/materials/', 2500); await submitTop(); await W(page, 2600); await W(page, 1500); await slow(page, null, 0);
    await page.evaluate(() => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.qty.value = '3'; f.qty.dispatchEvent(new Event('input', { bubbles: true })); });
    await clearToasts(page); await submitTop(); await W(page, 1500);
    const sH = await page.evaluate(() => ({ box: !!document.querySelector('#overlays [data-explate] [data-exprep]'), keep: !!document.querySelector('#overlays [data-expkeep]'), saveHidden: [...document.querySelectorAll('#overlays form')].pop().querySelector('.mf .btn.primary').hidden }));
    const tH = await toasts(page);
    check(vn + ' H expense late + changed qty: choice shown (Replace / Keep), Save hidden, no "add as a new expense" wording', sH.box && sH.keep && sH.saveHidden && !tH.some(t => /as a new expense/.test(t)), { sH, tH });
    await submitTop(); await W(page, 600);
    await clearToasts(page); await page.click('#overlays [data-exprep]'); await W(page, 1500);
    const sH2 = await page.evaluate(async () => { const m = (await db.collection('jobs/j2/materials').get()).docs.map(d => d.data()).filter(x => x.description === 'Late part H'); return { n: m.length, qty: m[0]?.qty, hist: (m[0]?.history || []).length, open: document.querySelectorAll('#overlays form').length }; });
    const nH = await notes(page, '^Expense updated on JOB-1002: Late part H');
    check(vn + ' H Replace: still ONE expense, qty now 3, old values in history, accounting told "Expense updated", Enter did not create a second one', sH2.n === 1 && sH2.qty === 3 && sH2.hist === 1 && sH2.open === 0 && nH.length === 1, { sH2, nH, t: await toasts(page) });
    // decided case
    await expTry('Late part H2', '1');
    await slow(page, '^jobs/j2/materials/', 2500); await submitTop(); await W(page, 2600); await W(page, 1500); await slow(page, null, 0);
    await page.evaluate(async () => { const d = (await db.collection('jobs/j2/materials').get()).docs.find(x => x.data().description === 'Late part H2'); await db.doc('jobs/j2/materials/' + d.id).update({ status: 'approved' }); });
    await page.evaluate(() => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.qty.value = '5'; f.qty.dispatchEvent(new Event('input', { bubbles: true })); });
    await submitTop(); await W(page, 1500);
    const sH3 = await page.evaluate(async () => ({ msg: document.querySelector('#overlays [data-explate]')?.textContent || '', rep: !!document.querySelector('#overlays [data-exprep]'), qtyForm: [...document.querySelectorAll('#overlays form')].pop()?.qty?.value,
      n: (await db.collection('jobs/j2/materials').get()).docs.filter(d => d.data().description === 'Late part H2').length }));
    check(vn + ' H decided: "already approved — talk to accounting", no Replace, form text kept, one expense', /already approved — talk to accounting/.test(sH3.msg) && !sH3.rep && sH3.qtyForm === '5' && sH3.n === 1, sH3);
    await wipe(page);

    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
