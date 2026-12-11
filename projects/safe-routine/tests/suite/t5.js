// Round 1c fix tests (W1-W7): late creates with newer changes, jobNew draft keys, memory store + late IndexedDB,
// Discard keeps tried ids, wording when the check read fails at once. Timeout lowered to 1.5 s by h3.js.
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const toasts = p => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(t => (t.classList.contains('bad') ? '[bad] ' : '[ok] ') + t.textContent.trim()));
const clearToasts = p => p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
const wipe = p => p.evaluate(async () => { draftFlushAll(); await new Promise(r => setTimeout(r, 50)); while (document.querySelector('#overlays').children.length) closeOverlay(); const a = await idb(); for (const k of await a.keys('drafts', '')) await a.del('drafts', k); await draftsRefresh(); });
const slow = (p, re, ms, getDelay, getFail) => p.evaluate(([re, ms, gd, gf]) => {
  window.__slowRe = re ? new RegExp(re) : null; window.__slowMs = ms; window.__getDelay = gd || 0; window.__getFail = gf || false;
  if (!window.__origDoc){ window.__origDoc = MemDB.prototype.doc; MemDB.prototype.doc = function(path){ const d = window.__origDoc.call(this, path);
    if (window.__slowRe && window.__slowRe.test(path)){ const s0 = d.set, u0 = d.update, g0 = d.get;
      d.set = data => new Promise(r => setTimeout(() => r(s0(data)), window.__slowMs));
      d.update = data => new Promise(r => setTimeout(() => r(u0(data)), window.__slowMs));
      d.get = () => window.__getFail ? Promise.reject(new Error('Failed to fetch')) : new Promise(r => setTimeout(() => r(g0()), window.__getDelay)); }
    return d; }; }
}, [re, ms, getDelay, getFail]);
// 1x1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const png = n => ({ name: n, mimeType: 'image/png', buffer: PNG });

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const { page, log, ctx } = await h.open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));

    // ---------- A. Red tag: try 1 arrives late; try 2 adds "main gas off" + 2 photos -> nothing lost ----------
    await page.evaluate(() => setUser('u_tech1', true));
    const hz0 = await page.evaluate(async () => (await db.collection('hazards').get()).docs.length);
    await page.evaluate(() => redTagPage(jobById('j2'), null)); await W(page, 700);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.description.value = 'Late tag test: cracked HX'; f.description.dispatchEvent(new Event('input', { bubbles: true }));
      const o = f.querySelector('input[name=outcome][value=attached]'); o.checked = true; o.dispatchEvent(new Event('change', { bubbles: true })); /* RT2: IMMEDIATE starts empty; this test used the old default */ const lv = (document.querySelector('#overlays form.rtpage')||{}).level; if (lv){ lv.value = 'immediate'; lv.dispatchEvent(new Event('change', { bubbles: true })); } });
    await page.setInputFiles('#overlays [data-bar1] label[data-k=photo] input', [png('first.png')]); await W(page, 300);
    await slow(page, '^hazards/', 2500);
    await clearToasts(page);
    await page.click('#overlays [data-review]'); await W(page, 300);
    await page.click('#overlays [data-mfc]:not([hidden]) button:visible >> text=/Save as incomplete|I confirm/'); await W(page, 2600);
    const tA1 = await toasts(page);
    await W(page, 1500); // late write lands
    const hzA1 = await page.evaluate(async () => (await db.collection('hazards').get()).docs.map(d => Object.assign({ id: d.id }, d.data())).filter(x => x.description === 'Late tag test: cracked HX'));
    check(vn + ' red tag try 1: timed out ("may still arrive"), form still open; late write landed (1 record, 1 photo, no main gas off)', /may still arrive/.test(tA1.join(' ')) && hzA1.length === 1 && hzA1[0].attachments.length === 1 && !hzA1[0].shutoff?.meter && (await page.locator('#overlays form.rtpage').count()) === 1, { tA1, n: hzA1.length, att: hzA1[0]?.attachments?.length });
    await slow(page, null, 0);
    // try 2: back to edit, tick main gas off (with time), add 2 photos
    await page.click('#overlays [data-back]'); await W(page, 200);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.so_meter.checked = true; f.so_meter.dispatchEvent(new Event('change', { bubbles: true }));
      f.so_at.value = toLocalInput(new Date(Date.now() - 10 * 60000).toISOString()); f.so_at.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.setInputFiles('#overlays [data-bar1] label[data-k=photo] input', [png('second.png'), png('third.png')]); await W(page, 300);
    await clearToasts(page);
    await page.click('#overlays [data-review]'); await W(page, 300);
    await page.click('#overlays [data-mfc]:not([hidden]) button:visible >> text=/Save as incomplete|I confirm/'); await W(page, 1800);
    const tA2 = await toasts(page);
    const st2 = await page.evaluate(async () => {
      const all = (await db.collection('hazards').get()).docs.map(d => Object.assign({ id: d.id }, d.data())).filter(x => x.description === 'Late tag test: cracked HX');
      const f = document.querySelector('#overlays form.rtpage');
      const notes = (await db.collection('notifications').get()).docs.map(d => d.data().message || '').filter(m => /^Red tag on JOB-1002: Late tag test/.test(m));
      const evs = (await db.collection('jobs/j2/events').get()).docs.map(d => d.data()).filter(e => all[0] && e.hazardId === all[0].id).map(e => e.note);
      return { n: all.length, att: all[0]?.attachments?.length, meter: !!all[0]?.shutoff?.meter, formOpen: !!f, editMode: f ? /add or change details/i.test(f.querySelector('h2,h3,.mh')?.textContent || f.textContent.slice(0, 200)) : false,
        meterTicked: f ? f.so_meter.checked : null, pend: f ? f.querySelectorAll('[data-bar1] .attitem').length : -1, late: f ? !!f.querySelector('[data-latemsg]') : false,
        notes, evs, drafts: rtDrafts(d => d.hazardId === (all[0] && all[0].id)).length };
    });
    check(vn + ' red tag try 2: earlier try found; still ONE record (unchanged); edit page opened with main gas off ticked + 2 new photos waiting; clear message', st2.n === 1 && st2.att === 1 && !st2.meter && st2.formOpen && st2.meterTicked === true && st2.pend === 2 && st2.late && tA2.some(t => /earlier try already reached the server\. Your newer changes were NOT saved yet .*gas shut-off.*2 new attachment\(s\).*press Save to add them as an edit/.test(t)), { st2, tA2 });
    check(vn + ' red tag: managers notice + timeline describe the STORED record (no MAIN GAS OFF), sent once; newer changes kept on the phone too', st2.notes.length === 1 && !/MAIN GAS OFF/.test(st2.notes[0]) && st2.evs.filter(n => /^Immediate hazard: Late tag test/.test(n)).length === 1 && st2.drafts === 1, { notes: st2.notes, evs: st2.evs, drafts: st2.drafts });
    // save the edit -> normal edit path applies the newer changes
    await clearToasts(page);
    await page.click('#overlays [data-review]'); await W(page, 300);
    await page.click('#overlays [data-mfc]:not([hidden]) button:visible >> text=/Save as incomplete|I confirm/'); await W(page, 1800);
    const st3 = await page.evaluate(async () => { const all = (await db.collection('hazards').get()).docs.map(d => Object.assign({ id: d.id }, d.data())).filter(x => x.description === 'Late tag test: cracked HX');
      return { n: all.length, att: all[0]?.attachments?.length, names: (all[0]?.attachments || []).map(a => a.name), meter: !!all[0]?.shutoff?.meter, hist: (all[0]?.history || []).length, drafts: rtDrafts(d => d.hazardId === (all[0] && all[0].id)).length, open: document.querySelectorAll('#overlays form.rtpage').length }; });
    const hz3 = await page.evaluate(async () => (await db.collection('hazards').get()).docs.length);
    check(vn + ' red tag edit saved: main gas off + 3 photos on the ONE record, history entry, phone copy removed, no 2nd record', st3.n === 1 && st3.meter && st3.att === 3 && new Set(st3.names).size === 3 && st3.hist >= 1 && st3.drafts === 0 && st3.open === 0 && hz3 === hz0 + 1, { st3, hz0, hz3, t: await toasts(page) });
    await wipe(page);

    // ---------- A2. Red tag late, nothing newer -> "not saved twice", no edit page ----------
    await page.evaluate(() => redTagPage(jobById('j2'), null)); await W(page, 600);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.description.value = 'Late same test'; f.description.dispatchEvent(new Event('input', { bubbles: true })); /* RT2: IMMEDIATE starts empty; this test used the old default */ const lv = (document.querySelector('#overlays form.rtpage')||{}).level; if (lv){ lv.value = 'immediate'; lv.dispatchEvent(new Event('change', { bubbles: true })); } });
    await slow(page, '^hazards/', 2500);
    await page.click('#overlays [data-review]'); await W(page, 300);
    await page.click('#overlays [data-mfc]:not([hidden]) button:visible >> text=/Save as incomplete|I confirm/'); await W(page, 2600); await W(page, 1500);
    await slow(page, null, 0); await clearToasts(page);
    await page.click('#overlays [data-mfc]:not([hidden]) button:visible >> text=/Save as incomplete|I confirm/'); await W(page, 1500);
    const sA2 = await page.evaluate(async () => ({ n: (await db.collection('hazards').get()).docs.filter(d => d.data().description === 'Late same test').length, open: document.querySelectorAll('#overlays form.rtpage').length }));
    check(vn + ' red tag late, same content: one record, "not saved twice", page closed', sA2.n === 1 && sA2.open === 0 && (await toasts(page)).some(t => /not saved twice/.test(t)), { sA2, t: await toasts(page) });
    await wipe(page);

    // ---------- B. Hazard report: late with a changed description -> sent as an update, nothing lost ----------
    await page.evaluate(() => hazardReportForm(jobById('j2'))); await W(page, 500);
    await page.evaluate(() => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.desc.value = 'Gas smell near meter'; f.desc.dispatchEvent(new Event('input', { bubbles: true })); f.querySelector('input[name=imm][value=no]').checked = true; });
    await slow(page, '^hzreports/', 2500);
    await page.evaluate(() => [...document.querySelectorAll('#overlays form')].pop().requestSubmit()); await W(page, 2600); await W(page, 1500);
    await slow(page, null, 0);
    const keptB = await page.evaluate(() => hzDrafts(d => d.jobId === 'j2').map(d => [d.newHzrId, d.newHzrTried]));
    // the failed send kept it on the phone (form closed): "Send saved hazard report", with a changed text
    await page.evaluate(() => hazardReportForm(jobById('j2'), hzDrafts(d => d.jobId === 'j2')[0])); await W(page, 500);
    await page.evaluate(() => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.desc.value = 'Gas smell near meter, getting stronger'; f.querySelector('input[name=imm][value=yes]').checked = true; });
    await clearToasts(page);
    await page.evaluate(() => [...document.querySelectorAll('#overlays form')].pop().requestSubmit()); await W(page, 1500);
    const sB = await page.evaluate(async () => { const r = (await db.collection('hzreports').get()).docs.map(d => d.data()).filter(x => /^Gas smell near meter/.test(x.description));
      const ns = (await db.collection('notifications').get()).docs.map(d => d.data().message || '').filter(m => /Gas smell near meter/.test(m));
      const f = [...document.querySelectorAll('#overlays form')].pop();
      return { n: r.length, desc: r.map(x => x.description), formOpen: !!f && !!f.desc, txt: f && f.desc ? f.desc.value : null, late: !!document.querySelector('#overlays [data-hzlate]'), ns, kept: hzDrafts(d => d.jobId === 'j2').length }; });
    check(vn + ' hazard report late + newer text: ONE report (old text), notices describe it, form stays open with the newer text, kept on the phone, clear message', sB.n === 1 && sB.desc[0] === 'Gas smell near meter' && sB.ns.length >= 1 && sB.ns.every(m => !/stronger/.test(m)) && sB.formOpen && sB.txt === 'Gas smell near meter, getting stronger' && sB.late && sB.kept === 1 && keptB.length === 1 && keptB[0][1] === true && (await toasts(page)).some(t => /NOT sent yet .*Press Send to send them as an update/.test(t)), { keptB, sB, t: await toasts(page) });
    await clearToasts(page);
    await page.evaluate(() => [...document.querySelectorAll('#overlays form')].pop().requestSubmit()); await W(page, 1500);
    const sB2 = await page.evaluate(async () => { const r = (await db.collection('hzreports').get()).docs.map(d => d.data()).filter(x => /^Gas smell near meter/.test(x.description));
      return { n: r.length, up: r.filter(x => x.followUpOf).map(x => [x.description, x.immediate]), open: document.querySelectorAll('#overlays form').length, kept: hzDrafts(d => d.jobId === 'j2').length,
        ns: (await db.collection('notifications').get()).docs.map(d => d.data().message || '').filter(m => /HAZARD REPORT UPDATED.*stronger/.test(m)).length }; });
    check(vn + ' hazard report update sent: 2nd report linked (followUpOf), immediate, notices "UPDATED", phone copy removed', sB2.n === 2 && sB2.up.length === 1 && sB2.up[0][1] === true && sB2.open === 0 && sB2.kept === 0 && sB2.ns >= 1, sB2);
    await wipe(page);

    // ---------- C. Note late with different text -> text kept, second Save adds a new note ----------
    await page.evaluate(() => openJob('j2', 'notes')); await W(page, 600);
    await page.fill('#nt', 'note v1'); await W(page, 500);
    await slow(page, '^jobs/j2/notes/', 2500);
    await page.click('#add'); await W(page, 2600); await W(page, 1500);
    await slow(page, null, 0);
    await page.fill('#nt', 'note v2 with more detail'); await W(page, 500); await clearToasts(page);
    await page.click('#add'); await W(page, 1200);
    const sC = await page.evaluate(async () => ({ v1: (await db.collection('jobs/j2/notes').get()).docs.filter(d => d.data().text === 'note v1').length, v2: (await db.collection('jobs/j2/notes').get()).docs.filter(d => d.data().text === 'note v2 with more detail').length, ta: document.querySelector('#nt').value, listed: [...document.querySelectorAll('#main #list')].some(l => /note v1/.test(l.textContent)) }));
    const tC = await toasts(page);
    check(vn + ' note late + changed text: earlier note stored once, newer text kept in the box (not saved), message says so', sC.v1 === 1 && sC.v2 === 0 && sC.ta === 'note v2 with more detail' && sC.listed && tC.some(t => /NOT saved yet .*Press “Add note” to add them as a new note/.test(t)), { sC, tC });
    await page.click('#add'); await W(page, 1200);
    const sC2 = await page.evaluate(async () => ({ v1: (await db.collection('jobs/j2/notes').get()).docs.filter(d => d.data().text === 'note v1').length, v2: (await db.collection('jobs/j2/notes').get()).docs.filter(d => d.data().text === 'note v2 with more detail').length }));
    check(vn + ' ...second Save adds the newer text as a new note', sC2.v1 === 1 && sC2.v2 === 1, sC2);
    await wipe(page);

    // ---------- D. W6: retry whose check read fails at once -> says the record could not be checked (no "20 seconds") ----------
    await page.evaluate(() => openJob('j2', 'notes')); await W(page, 600);
    await page.fill('#nt', 'note check fail'); await W(page, 500);
    await slow(page, '^jobs/j2/notes/', 2500);
    await page.click('#add'); await W(page, 2600); await W(page, 1500);
    await slow(page, '^jobs/j2/notes/', 0, 0, true); await clearToasts(page);
    await page.click('#add'); await W(page, 600);
    const tD = await toasts(page);
    check(vn + ' W6: check read failed at once -> "Couldn\'t reach the server to check …", not "No answer after … seconds"', tD.some(t => /Couldn't reach the server to check whether an earlier try already saved this\. Nothing was sent again/.test(t)) && !tD.some(t => /No answer from the server after/.test(t)), { tD });
    await slow(page, null, 0);
    await wipe(page);

    // ---------- E. W5: Discard after a tried create -> reopen reuses the id, no duplicate ----------
    await page.evaluate(() => openHelpForm(jobById('j2'))); await W(page, 500);
    await page.fill('#overlays textarea[name=m]', 'help me with venting'); await W(page, 600);
    await slow(page, '^jobs/j2/help/', 2500);
    await page.evaluate(() => document.querySelector('#overlays form').requestSubmit()); await W(page, 2600); await W(page, 1500);
    await slow(page, null, 0);
    await page.keyboard.press('Escape'); await W(page, 400);
    const confTxt = await page.evaluate(() => [...document.querySelectorAll('#overlays .modal')].pop()?.textContent || '');
    await page.click('#overlays [data-yes]'); await W(page, 600);
    const idsKeys = await page.evaluate(async () => (await (await idb()).keys('drafts', '')).filter(k => k.endsWith('|~ids')));
    await page.evaluate(() => openHelpForm(jobById('j2'))); await W(page, 600);
    await page.fill('#overlays textarea[name=m]', 'help me with venting'); await clearToasts(page);
    await page.evaluate(() => document.querySelector('#overlays form').requestSubmit()); await W(page, 1200);
    const sE = await page.evaluate(async () => ({ n: (await db.collection('jobs/j2/help').get()).docs.filter(d => d.data().message === 'help me with venting').length,
      ns: (await db.collection('notifications').get()).docs.filter(d => /needs help on JOB-1002: help me with venting/.test(d.data().message || '')).length,
      ids: (await (await idb()).keys('drafts', '')).filter(k => k.endsWith('|~ids')).length, open: document.querySelectorAll('#overlays form').length }));
    check(vn + ' W5: Discard asks "may already be on the server", keeps the tried id; reopen + same text -> ONE request, notice once, ids record cleared', /may already be on the server/.test(confTxt) && idsKeys.length === 1 && sE.n === 1 && sE.ns === 1 && sE.ids === 0 && sE.open === 0 && (await toasts(page)).some(t => /not saved twice/.test(t)), { confTxt: confTxt.slice(0, 160), idsKeys, sE, t: await toasts(page) });
    // reopened for a DIFFERENT request after Discard -> a new id (not the old record)
    await page.evaluate(() => openHelpForm(jobById('j2'))); await W(page, 500);
    await page.fill('#overlays textarea[name=m]', 'help v1'); await W(page, 600);
    await slow(page, '^jobs/j2/help/', 2500);
    await page.evaluate(() => document.querySelector('#overlays form').requestSubmit()); await W(page, 2600); await W(page, 1500);
    await slow(page, null, 0);
    await page.keyboard.press('Escape'); await W(page, 300); await page.click('#overlays [data-yes]'); await W(page, 500);
    await page.evaluate(() => openHelpForm(jobById('j2'))); await W(page, 500);
    await page.fill('#overlays textarea[name=m]', 'a different question'); await clearToasts(page);
    await page.evaluate(() => document.querySelector('#overlays form').requestSubmit()); await W(page, 1200);
    const sE2 = await page.evaluate(async () => { const d = (await db.collection('jobs/j2/help').get()).docs; return { v1: d.filter(x => x.data().message === 'help v1').length, v2: d.filter(x => x.data().message === 'a different question').length }; });
    check(vn + ' W5: reopened after Discard for a different request -> new record, the earlier one untouched', sE2.v1 === 1 && sE2.v2 === 1, sE2);
    await wipe(page);

    // ---------- F. W2: a "New job" draft whose job (customer B) arrived late is never used as customer A's job ----------
    await page.evaluate(() => setUser('u_owner', true)); await W(page, 300);
    const jobsBefore = await page.evaluate(async () => (await db.collection('jobs').get()).docs.length);
    await page.evaluate(() => openJobForm()); await W(page, 500);
    await page.evaluate(() => { const f = document.querySelector('#overlays form'); f.customerId.value = 'c2'; f.customerId.dispatchEvent(new Event('change')); f.siteAddress.value = '2 B Street';
      const d = new Date(Date.now() + 4 * 86400000); d.setHours(10, 0, 0, 0); f.scheduledAt.value = toLocalInput(d.toISOString()); f.scheduledAt.dispatchEvent(new Event('change')); f.siteAddress.dispatchEvent(new Event('input', { bubbles: true })); });
    await W(page, 600);
    await slow(page, '^jobs/[^/]+$', 2500);
    await page.evaluate(() => document.querySelector('#overlays form').requestSubmit()); await W(page, 2600); await W(page, 1500);
    await slow(page, null, 0);
    const jB = await page.evaluate(async () => (await db.collection('jobs').get()).docs.filter(d => d.data().siteAddress === '2 B Street').map(d => [d.id, d.data().customerId]));
    await page.evaluate(() => { while (document.querySelector('#overlays').children.length) closeOverlay(); }); await W(page, 300);
    // open "New job" from customer c1 -> the c2 draft is not offered
    await page.evaluate(() => openJobForm(null, { customerId: 'c1' })); await W(page, 700);
    const barA = await page.locator('#overlays .draftbar').count();
    await page.evaluate(() => closeOverlay());
    // plain New job: restore the c2 draft (with the tried id), then switch the customer to c1 and create
    await page.evaluate(() => openJobForm()); await W(page, 700);
    const barP = await page.locator('#overlays .draftbar').count(); if (barP) await page.click('#overlays .draftbar [data-drestore]'); await W(page, 300);
    await page.evaluate(() => { const f = document.querySelector('#overlays form'); f.customerId.value = 'c1'; f.customerId.dispatchEvent(new Event('change')); f.siteAddress.value = '1 A Street'; });
    await clearToasts(page);
    await page.evaluate(() => document.querySelector('#overlays form').requestSubmit()); await W(page, 1500);
    const sF = await page.evaluate(async ([jb]) => { const docs = (await db.collection('jobs').get()).docs; const a = docs.filter(d => d.data().siteAddress === '1 A Street').map(d => [d.id, d.data().customerId]);
      const b2 = (await db.doc('jobs/' + jb).get()).data(); const f2 = [...document.querySelectorAll('#overlays form')].pop();
      return { a, bCust: b2.customerId, bAddr: b2.siteAddress, total: docs.length, openJob: S.ui && S.ui.jobId, formCust: f2 && f2.customerId ? f2.customerId.value : null, formAddr: f2 && f2.siteAddress ? f2.siteAddress.value : null, edit: !!f2 && /Save changes/.test(f2.textContent) }; }, [jB[0] && jB[0][0]]);
    check(vn + ' W2: New job from customer A does not offer customer B\'s draft', jB.length === 1 && barA === 0, { jB, barA });
    const tF = await toasts(page);
    // W3 (round 1d): this form's own tried id (restored, not loose) found with customer B -> NO new job; that job is opened, its Edit form filled with A
    check(vn + ' W3: B\'s tried job id restored then customer changed to A -> NO second job, "already created for <B> — opening it", Edit form filled with A, B\'s job untouched', barP === 1 && sF.a.length === 0 && sF.bCust === 'c2' && sF.bAddr === '2 B Street' && sF.total === jobsBefore + 1 && sF.formCust === 'c1' && sF.formAddr === '1 A Street' && sF.edit && tF.some(t => /was already created for .* — opening it so you can edit or cancel it/.test(t)), { barP, sF, jobsBefore, tF });
    await wipe(page);

    // ---------- G. Job: late create + newer time -> earlier job kept, Edit form opened with the newer time ----------
    await page.evaluate(() => openJobForm()); await W(page, 500);
    const t10 = await page.evaluate(() => { const f = document.querySelector('#overlays form'); f.customerId.value = 'c3'; f.customerId.dispatchEvent(new Event('change')); f.siteAddress.value = '3 G Street';
      const d = new Date(Date.now() + 5 * 86400000); d.setHours(10, 0, 0, 0); f.scheduledAt.value = toLocalInput(d.toISOString()); f.scheduledAt.dispatchEvent(new Event('change')); return d.toISOString(); });
    await slow(page, '^jobs/[^/]+$', 2500);
    await page.evaluate(() => document.querySelector('#overlays form').requestSubmit()); await W(page, 2600); await W(page, 1500);
    await slow(page, null, 0);
    const t14 = await page.evaluate(() => { const f = document.querySelector('#overlays form'); const d = new Date(Date.now() + 5 * 86400000); d.setHours(14, 0, 0, 0); f.scheduledAt.value = toLocalInput(d.toISOString()); f.scheduledAt.dispatchEvent(new Event('change')); return toLocalInput(d.toISOString()); });
    await clearToasts(page);
    await page.evaluate(() => document.querySelector('#overlays form').requestSubmit()); await W(page, 1500);
    const sG = await page.evaluate(async () => { const js = (await db.collection('jobs').get()).docs.filter(d => d.data().siteAddress === '3 G Street'); const f = [...document.querySelectorAll('#overlays form')].pop();
      return { n: js.length, at: js[0] && js[0].data().scheduledAt, edit: !!f && /Edit JOB-/.test(f.textContent.slice(0, 200)), val: f ? f.scheduledAt.value : null, created: js[0] ? (await db.collection('jobs/' + js[0].id + '/events').get()).docs.filter(d => d.data().type === 'created').length : -1 }; });
    check(vn + ' job late + newer time: ONE job (first time), "created" once, Edit form open with the newer time, clear message', sG.n === 1 && sG.at === t10 && sG.created === 1 && sG.edit && sG.val === t14 && (await toasts(page)).some(t => /already created JOB-\d+\. Your newer changes \(time\) were NOT saved yet/.test(t)), { sG, t14, t: await toasts(page) });
    await wipe(page);

    // ---------- H. W4: equipment form uses one id per form -> late first try, retry = 1 record ----------
    await page.evaluate(() => equipmentForm(null)); await W(page, 500);
    await page.evaluate(() => { const f = document.querySelector('#overlays form'); f.manufacturer.value = 'LateCo'; f.model.value = 'M1'; f.serial.value = 'LATE-SER-1'; if (f.siteCustomerId) f.siteCustomerId.value = 'c1'; });
    await slow(page, '^equipment/', 2500);
    await page.evaluate(() => document.querySelector('#overlays form').requestSubmit()); await W(page, 2600); await W(page, 1500);
    await slow(page, null, 0); await clearToasts(page);
    await page.evaluate(() => document.querySelector('#overlays form')?.requestSubmit()); await W(page, 1200);
    const nH = await page.evaluate(async () => (await db.collection('equipment').get()).docs.filter(d => d.data().serial === 'LATE-SER-1').length);
    check(vn + ' W4: equipment late first try + retry -> ONE record, "not saved twice"', nH === 1 && (await toasts(page)).some(t => /not saved twice/.test(t)), { nH, t: await toasts(page) });
    await wipe(page);

    check(vn + ' no page errors', !log.some(l => l.startsWith('pageerror')), log.filter(l => l.startsWith('pageerror')));
    console.log(vn + ' log:', JSON.stringify(log.filter(l => !/ERR_FAILED|Failed to load resource/.test(l)).slice(0, 12)));
    await ctx.close();
  }

  // ---------- I. W3: memory store in use + IndexedDB opens late -> drafts survive a reload ----------
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.addInitScript(() => {
      const si = Storage.prototype.setItem; Storage.prototype.setItem = function(k, v){ if (String(k).startsWith('sr_off_')) throw new Error('blocked (test)'); return si.call(this, k, v); };
      const ro = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function(name, ver){ if (name !== 'sr_offline') return ro.call(this, name, ver); const self = this, fake = {};
        setTimeout(() => { const r = ro.call(self, name, ver); r.onupgradeneeded = () => { fake.result = r.result; fake.onupgradeneeded && fake.onupgradeneeded(); }; r.onsuccess = () => { fake.result = r.result; fake.onsuccess && fake.onsuccess(); }; r.onerror = () => { fake.error = r.error; fake.onerror && fake.onerror(); }; }, 7000);
        return fake; };
    });
    const page = await ctx.newPage(); const log = [];
    page.on('pageerror', e => log.push('pageerror: ' + e.message));
    const fs = require('fs'); const html = fs.readFileSync(require('./paths').APP, 'utf8');
    await page.route('**/*', r => { const u = r.request().url(); if (u.startsWith('http://sr.test')) return r.fulfill({ status: 200, contentType: 'text/html', body: html }); if (/qrcode\.min\.js/.test(u)) return r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }); return r.abort(); });
    await page.goto('http://sr.test/', { waitUntil: 'load' }); await W(page, 1500);
    await page.evaluate(() => setUser('u_tech1', true)); await page.evaluate(() => openJob('j2', 'notes')); await W(page, 2200); // fallback chosen at 3 s
    const k0 = await page.evaluate(async () => { await idb(); return OFF_KIND; });
    await page.fill('#nt', 'typed while memory-only'); await W(page, 800);
    const inMem = await page.evaluate(async () => (await (await idb()).keys('drafts', '')).length);
    await W(page, 4000); // IndexedDB opens (7 s after start)
    const k1 = await page.evaluate(() => [OFF_KIND, OFF_CUR && OFF_CUR.kind, OFF_ALT && OFF_ALT.kind]);
    await page.fill('#nt', 'typed while memory-only, more'); await W(page, 800);
    const idbHas = await page.evaluate(() => new Promise(res => { const r = indexedDB.open('sr_offline'); r.onsuccess = () => { const t = r.result.transaction('drafts', 'readonly').objectStore('drafts').getAllKeys(); t.onsuccess = () => res(t.result.map(String)); }; r.onerror = () => res(['ERR']); }));
    await page.reload({ waitUntil: 'load' }); await W(page, 8000);
    await page.evaluate(() => setUser('u_tech1', true)); await page.evaluate(() => openJob('j2', 'notes')); await W(page, 900);
    const bar = await page.locator('#main .draftbar').count(); if (bar) await page.click('#main .draftbar [data-drestore]'); await W(page, 300);
    const txt = await page.inputValue('#nt').catch(() => null);
    check('W3: memory store in use, IndexedDB opens late -> becomes the store in use, typing moved into it, survives reload', k0 === 'memory' && inMem >= 1 && k1[0] === 'indexedDB' && k1[1] === 'indexedDB' && idbHas.some(k => /\|note$/.test(k)) && bar === 1 && txt === 'typed while memory-only, more', { k0, inMem, k1, idbHas, bar, txt });
    check('W3: no page errors', !log.length, log);
    await ctx.close();
  }
  const f = results.filter(r => !r.ok);
  console.log(`\nTOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
  await b.close();
})();
