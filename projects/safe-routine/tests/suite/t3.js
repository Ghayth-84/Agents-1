// Round-1 fix tests: late writes (timeout lowered to 1.5 s by test hook h3.js), drafts, safety, gates.
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const toasts = p => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(t => (t.classList.contains('bad') ? '[bad] ' : '[ok] ') + t.textContent.trim()));
const clearToasts = p => p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
const keys = p => p.evaluate(async () => (await idb()).keys('drafts', ''));
const wipe = p => p.evaluate(async () => { draftFlushAll(); await new Promise(r => setTimeout(r, 50)); closeOverlay(); const a = await idb(); for (const k of await a.keys('drafts', '')) await a.del('drafts', k); await draftsRefresh(); });
// Slow writes: set/update on matching paths land after `ms` (beyond the 1.5 s limit); getDelay delays reads of matching paths.
const slow = (p, re, ms, getDelay, getFail) => p.evaluate(([re, ms, gd, gf]) => {
  window.__slowRe = re ? new RegExp(re) : null; window.__slowMs = ms; window.__getDelay = gd || 0; window.__getFail = gf || false;
  if (!window.__origDoc){ window.__origDoc = MemDB.prototype.doc; MemDB.prototype.doc = function(path){ const d = window.__origDoc.call(this, path);
    if (window.__slowRe && window.__slowRe.test(path)){ const s0 = d.set, u0 = d.update, g0 = d.get;
      d.set = data => new Promise(r => setTimeout(() => r(s0(data)), window.__slowMs));
      d.update = data => new Promise(r => setTimeout(() => r(u0(data)), window.__slowMs));
      d.get = () => window.__getFail ? Promise.reject(new Error('Failed to fetch')) : new Promise(r => setTimeout(() => r(g0()), window.__getDelay)); }
    return d; }; }
}, [re, ms, getDelay, getFail]);

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const { page, log, ctx } = await h.open(b, vp);
    const dialogs = []; page.on('dialog', d => { dialogs.push(d.type()); d.accept().catch(() => {}); });
    check(vn + ' test hook: WRITE_TIMEOUT lowered', await page.evaluate(() => WRITE_TIMEOUT) === 1500);

    // ---------- 1. Note: write lands after the timeout; retry finds it (no duplicate) ----------
    await page.evaluate(() => setUser('u_tech1', true)); await page.evaluate(() => openJob('j2', 'notes')); await W(page, 700);
    await page.fill('#nt', 'late note A'); await W(page, 600);
    await slow(page, '^jobs/j2/notes/', 2500);
    await clearToasts(page); await page.click('#add'); await W(page, 2200);
    const t1 = await toasts(page);
    await W(page, 1500); // the late write lands
    const n1 = await page.evaluate(async () => (await db.collection('jobs/j2/notes').get()).docs.filter(d => d.data().text === 'late note A').length);
    const kd = await keys(page); const dn = kd.find(k => k.endsWith('|note'));
    const drec = dn ? await page.evaluate(async k => (await idb()).get('drafts', k), dn) : null;
    check(vn + ' note 1st try: timed out, "Not on the record yet — may still arrive" shown, text kept, draft holds the tried id', /Not on the record yet .* may still arrive\. Check before trying again/.test(t1.join(' ')) && (await page.inputValue('#nt')) === 'late note A' && n1 === 1 && drec && drec.cids && drec.cids.note && drec.cids.note.tried, { t1, n1, cids: drec && drec.cids });
    await slow(page, null, 0);
    await clearToasts(page); await page.click('#add'); await W(page, 1200);
    const n2 = await page.evaluate(async () => (await db.collection('jobs/j2/notes').get()).docs.filter(d => d.data().text === 'late note A').length);
    const notif = await page.evaluate(async () => (await db.collection('notifications').get()).docs.filter(d => /added a note on JOB-1002/.test(d.data().message || '')).length);
    check(vn + ' note retry: found the late write, still ONE note, notification sent once, draft cleared, "already reached the server" toast', n2 === 1 && notif === 1 && !(await keys(page)).some(k => k.endsWith('|note')) && (await toasts(page)).some(t => /already reached the server from an earlier try — it was not saved twice/.test(t)) && (await page.inputValue('#nt')) === '', { n2, notif, t: await toasts(page) });
    // note: reload between tries keeps the id (draft) -> no duplicate
    await page.fill('#nt', 'late note B'); await W(page, 600);
    await slow(page, '^jobs/j2/notes/', 2500);
    await page.click('#add'); await W(page, 2200); await W(page, 1500);
    await page.reload({ waitUntil: 'load' }); await W(page, 1500);
    await page.evaluate(() => setUser('u_tech1', true)); await page.evaluate(() => openJob('j2', 'notes')); await W(page, 800);
    // after reload MemDB is new (preview data is in memory): put the "late" note back as if it reached the server
    const cidB = await page.evaluate(async () => { const a = await idb(); const k = (await a.keys('drafts', '')).find(x => x.includes('|note')); const d = await a.get('drafts', k); return d && d.cids && d.cids.note && d.cids.note.id; });
    await page.evaluate(async id => { await db.doc('jobs/j2/notes/' + id).set({ text: 'late note B', by: 'Jordan Cole', byId: 'u_tech1', at: now() }); }, cidB);
    const hasBar = await page.locator('#main .draftbar').count(); if (hasBar) await page.click('#main .draftbar [data-drestore]'); await W(page, 400);
    await page.click('#add'); await W(page, 1200);
    const nB = await page.evaluate(async () => (await db.collection('jobs/j2/notes').get()).docs.filter(d => d.data().text === 'late note B').length);
    check(vn + ' note after reload + Restore: same id reused, ONE note', !!cidB && hasBar === 1 && nB === 1, { cidB, hasBar, nB });
    await wipe(page);

    // ---------- 2. Red tag "I had to leave": write lands late; "Send saved red tag" writes no second red tag ----------
    await page.evaluate(() => setUser('u_tech1', true));
    const hz0 = await page.evaluate(async () => (await db.collection('hazards').get()).docs.length);
    await slow(page, '^hazards/', 2500);
    await page.evaluate(() => redTagPage(jobById('j2'), null)); await W(page, 800);
    await page.evaluate(() => { const f = document.querySelector('#overlays form') || document.querySelector('#overlays'); const d = f.querySelector('textarea[name=description]'); if (d){ d.value = 'Cracked heat exchanger (test)'; d.dispatchEvent(new Event('input', { bubbles: true })); } /* RT2: IMMEDIATE starts empty; this test used the old default */ const lv = (document.querySelector('#overlays form.rtpage')||{}).level; if (lv){ lv.value = 'immediate'; lv.dispatchEvent(new Event('change', { bubbles: true })); } });
    await clearToasts(page);
    await page.click('#overlays [data-leave]'); await W(page, 500);
    await page.check('#overlays input[name=why] >> nth=0'); await page.click('#overlays button:has-text("Save now")'); await W(page, 2400);
    const tR1 = await toasts(page);
    await W(page, 1500);
    const hz1 = await page.evaluate(async () => (await db.collection('hazards').get()).docs.length);
    const rtd = await page.evaluate(() => rtDrafts(d => d.jobId === 'j2').map(d => ({ key: d.key, id: d.newHzId, tried: d.newHzTried })));
    check(vn + ' red tag leave: timed out -> kept on the phone with its id; the late write landed (1 record)', hz1 === hz0 + 1 && rtd.length === 1 && rtd[0].id && rtd[0].tried === true && tR1.some(t => /Saved on this phone/.test(t)), { hz0, hz1, rtd, tR1 });
    const landedId = await page.evaluate(async () => (await db.collection('hazards').get()).docs.map(d => d.id).find(id => !S.hazards.some(h => h.id === id)));
    check(vn + ' red tag: the landed record has the draft id', landedId === rtd[0]?.id, { landedId });
    await slow(page, null, 0);
    const ev0 = await page.evaluate(async id => (await db.collection('jobs/j2/events').get()).docs.filter(d => d.data().hazardId === id).length, landedId);
    await clearToasts(page);
    await page.evaluate(() => { const d = rtDrafts(x => x.jobId === 'j2')[0]; redTagPage(jobById('j2'), null, d); }); await W(page, 800);
    await page.click('#overlays [data-leave]'); await W(page, 500);
    await page.check('#overlays input[name=why] >> nth=0'); await page.click('#overlays button:has-text("Save now")'); await W(page, 1500);
    const hz2 = await page.evaluate(async () => (await db.collection('hazards').get()).docs.length);
    const ev1 = await page.evaluate(async id => (await db.collection('jobs/j2/events').get()).docs.filter(d => d.data().hazardId === id).map(d => d.data().note.slice(0, 40)), landedId);
    const mg = await page.evaluate(async () => (await db.collection('notifications').get()).docs.filter(d => /^Red tag on JOB-1002: Cracked heat/.test(d.data().message || '')).length);
    check(vn + ' "Send saved red tag": NO second red tag, draft removed, follow-ups (timeline, managers told) once', hz2 === hz1 && ev0 === 0 && ev1.filter(n => /^(Immediate hazard|Unsafe condition|Checked)/.test(n)).length === 1 && mg <= 1 && !(await page.evaluate(() => rtDrafts(d => d.jobId === 'j2').length)) && (await toasts(page)).some(t => /already reached the server/.test(t)), { hz2, ev1, mg, t: await toasts(page) });
    await page.evaluate(() => closeOverlay());

    // ---------- 3. Job form: new customer + job with late writes -> one customer, one job, one JOB number ----------
    await page.evaluate(() => setUser('u_owner', true));
    const fillJob = async (cust) => page.evaluate(c => { const f = document.querySelector('#overlays form');
      if (c === '__new'){ f.customerId.value = '__new'; f.customerId.dispatchEvent(new Event('change')); f.newName.value = 'Late Customer'; f.newName.dispatchEvent(new Event('input', { bubbles: true })); f.siteAddress.value = '1 Late St, London, ON'; }
      else { f.customerId.value = c; f.customerId.dispatchEvent(new Event('change')); }
      const d = new Date(Date.now() + 3 * 86400000); d.setHours(10, 0, 0, 0); f.scheduledAt.value = toLocalInput(d.toISOString()); f.scheduledAt.dispatchEvent(new Event('change'));
      f.notes.value = 'gate code 1234'; f.notes.dispatchEvent(new Event('input', { bubbles: true })); }, cust);
    const submitJob = () => page.evaluate(() => document.querySelector('#overlays form').requestSubmit());
    const cnt = () => page.evaluate(async () => { const c = (await db.collection('customers').get()).docs.filter(d => d.data().name === 'Late Customer'); const j = (await db.collection('jobs').get()).docs.filter(d => d.data().siteAddress === '1 Late St, London, ON'); return { c: c.length, j: j.length, ids: j.map(d => d.id), refs: j.map(d => d.data().refNumber) }; });
    await page.evaluate(() => openJobForm()); await W(page, 600);
    await fillJob('__new'); await W(page, 600);
    await slow(page, '^customers/', 2500);
    await clearToasts(page); await submitJob(); await W(page, 2400); await W(page, 1400);
    const c1 = await cnt();
    await slow(page, '^jobs/[^/]+$', 2500);  // the customer is fast now; the job is slow
    await clearToasts(page); await submitJob(); await W(page, 2400); await W(page, 1400);
    const c2 = await cnt(); const tJ = await toasts(page);
    await slow(page, null, 0);
    await clearToasts(page); await submitJob(); await W(page, 1800);
    const c3 = await cnt(); const tJ2 = await toasts(page);
    const jid = c3.ids[0];
    const evs = jid ? await page.evaluate(async id => (await db.collection('jobs/' + id + '/events').get()).docs.filter(d => d.data().type === 'created').length, jid) : -1;
    const nts = jid ? await page.evaluate(async id => (await db.collection('jobs/' + id + '/notes').get()).docs.length, jid) : -1;
    check(vn + ' job form: late customer write -> retry reuses it (1 customer)', c1.c === 1 && c2.c === 1 && c3.c === 1, { c1, c2, c3 });
    check(vn + ' job form: late job write -> retry finds it: ONE job, same JOB number, "created" logged once, one note', c2.j === 1 && c3.j === 1 && c3.refs[0] === c2.refs[0] && evs === 1 && nts === 1 && tJ2.some(t => /created/.test(t)) && !(await page.locator('#overlays form').count()), { c2, c3, evs, nts, tJ, tJ2 });
    await wipe(page);

    // ---------- 4. Approve: update lands after the timeout, re-read finds it -> follow-ups run; can't re-read -> unknown, no follow-ups ----------
    await page.evaluate(() => { window.__pb = promptBox; promptBox = async () => 'test reason'; });
    await slow(page, '^jobs/j4$', 1700, 400);
    await clearToasts(page);
    await page.evaluate(() => { window.__apT = []; const t0 = toast; window.__t0 = t0; toast = (m, k) => { window.__apT.push(m); return t0(m, k); }; });
    await page.evaluate(() => approveJob(jobById('j4'))); await W(page, 3500);
    const apT = await page.evaluate(() => { toast = window.__t0; return window.__apT; });
    const ap = await page.evaluate(async () => ({ st: (await db.doc('jobs/j4').get()).data().status, local: jobById('j4').status, ev: (await db.collection('jobs/j4/events').get()).docs.filter(d => d.data().type === 'status' && d.data().status === 'completed').length }));
    check(vn + ' approve: late update found on re-read -> follow-ups ran once (timeline), job shown closed', ap.st === 'completed' && ap.local === 'completed' && ap.ev === 1 && apT.some(t => /closed and moved to the Archive/.test(t)) && !apT.some(t => /Not saved|Not on the record|unknown/.test(t)), { ap, apT });
    await page.evaluate(() => { promptBox = window.__pb; });
    // unknown: write times out and the re-read fails -> "result unknown", ok=false
    await slow(page, '^jobs/j5$', 2500, 0, true);
    await clearToasts(page);
    const unk = await page.evaluate(async () => { const r = await writeDocR('jobs/j5', { priority: 'low' }, true); return [r.ok, r.verified]; });
    const tU = await toasts(page);
    check(vn + ' timed-out write + failed re-read -> "result unknown — check before trying again", not ok', unk[0] === false && unk[1] === 'unknown' && tU.some(t => /result unknown/.test(t)), { unk, tU });
    await slow(page, null, 0); await W(page, 1200);

    // ---------- 5. Restore bar shown + new typing + reload -> both kept ----------
    await page.evaluate(() => setUser('u_tech1', true));
    const fl = await page.evaluate(() => readingDef(jobById('j2')).fields.map(f => f[0]));
    await page.evaluate(() => openJob('j2', 'readings')); await W(page, 800);
    await page.fill(`#main form input[name=${fl[0]}]`, '3.7'); await W(page, 800);
    await page.evaluate(() => go('dashboard')); await page.evaluate(() => openJob('j2', 'readings')); await W(page, 800);
    const bar1 = await page.locator('#main .draftbar').count();
    await page.fill(`#main form input[name=${fl[2]}]`, '6.6'); await W(page, 900);
    const ks5 = await keys(page);
    check(vn + ' bar shown: new typing saved under the normal key, old draft under "previous"', bar1 === 1 && ks5.some(k => k.endsWith('|readings')) && ks5.some(k => k.endsWith('|readings|~prev')), ks5);
    dialogs.length = 0;
    await page.reload({ waitUntil: 'load' }); await W(page, 1500);
    check(vn + ' no leave-page warning (drafts stored)', !dialogs.includes('beforeunload'), dialogs);
    await page.evaluate(() => setUser('u_tech1', true)); await page.evaluate(() => openJob('j2', 'readings')); await W(page, 900);
    await page.click('#main .draftbar [data-drestore]'); await W(page, 400);
    const v5 = await page.evaluate(f => [document.querySelector(`#main form [name=${f[0]}]`).value, document.querySelector(`#main form [name=${f[2]}]`).value], fl);
    check(vn + ' after reload + Restore: old draft AND the new typing are back', v5[0] === '3.7' && v5[1] === '6.6', v5);
    // Esc-Discard while a bar is unanswered keeps the older draft (help form)
    await wipe(page);
    await page.evaluate(() => openHelpForm(jobById('j2'))); await W(page, 400);
    await page.fill('#overlays textarea[name=m]', 'old help text'); await W(page, 800);
    await page.evaluate(() => closeOverlay()); await page.evaluate(() => openHelpForm(jobById('j2'))); await W(page, 600);
    const hb = await page.locator('#overlays .draftbar').count();
    await page.fill('#overlays textarea[name=m]', 'new'); await W(page, 600);
    await page.keyboard.press('Escape'); await W(page, 300); await page.click('#overlays button:has-text("Discard"):not([data-ddiscard])'); await W(page, 500);
    const kh = await keys(page);
    check(vn + ' Esc → Discard with the bar unanswered: the older (unseen) draft is kept', hb === 1 && kh.some(k => k.endsWith('|help|~prev')) && !kh.some(k => k.endsWith('|help')), kh);
    await page.evaluate(() => openHelpForm(jobById('j2'))); await W(page, 600);
    const hb2 = await page.locator('#overlays .draftbar').count(); if (hb2) await page.click('#overlays .draftbar [data-drestore]'); await W(page, 300);
    check(vn + ' ...and offered again next time', hb2 === 1 && (await page.inputValue('#overlays textarea[name=m]')) === 'old help text');
    await wipe(page);

    // ---------- 6. Safety ticks / results never restored ----------
    await page.evaluate(() => openJob('j2', 'readings')); await W(page, 800);
    const chks = await page.evaluate(() => [...document.querySelectorAll('#main form input[type=checkbox]')].filter(x => !x.disabled).map(x => x.name));
    for (const n of chks) await page.check(`#main form input[name=${n}]`);
    await page.fill(`#main form input[name=${fl[1]}]`, '2.2'); await W(page, 900);
    const sk = (await keys(page)).find(k => k.endsWith('|readings')); const srec = await page.evaluate(async k => (await idb()).get('drafts', k), sk);
    await page.evaluate(() => go('dashboard')); await page.evaluate(() => openJob('j2', 'readings')); await W(page, 800);
    await page.click('#main .draftbar [data-drestore]'); await W(page, 400);
    const after6 = await page.evaluate(n => n.map(x => document.querySelector(`#main form input[name=${x}]`).checked), chks);
    const hint6 = await page.locator('#main .draftsafe').textContent().catch(() => '');
    const j2r = await page.evaluate(() => jobById('j2').readings || {});
    check(vn + ' readings: no safety tick kept in the draft or restored, hint shown', chks.length >= 3 && srec && !Object.keys(srec.vals).some(k => chks.includes(k.replace(/[#=].*$/, ''))) && after6.every((v, i) => v === !!j2r[chks[i]]) && /Safety checks are never restored — tick them again/.test(hint6), { chks, after6, hint6, keys: srec && Object.keys(srec.vals) });
    await wipe(page);
    await page.evaluate(() => leakForm(jobById('j2'))); await W(page, 500);
    await page.selectOption('#overlays select[name=result]', { index: 1 }); await page.fill('#overlays textarea[name=notes]', 'bubbles at union'); await W(page, 900);
    await page.evaluate(() => closeOverlay()); await page.evaluate(() => leakForm(jobById('j2'))); await W(page, 600);
    await page.click('#overlays .draftbar [data-drestore]'); await W(page, 300);
    const lr = await page.evaluate(() => [document.querySelector('#overlays select[name=result]').selectedIndex, document.querySelector('#overlays textarea[name=notes]').value, !!document.querySelector('#overlays .draftsafe')]);
    check(vn + ' leak test: result NOT restored (back to the first choice), details restored, hint shown', lr[0] === 0 && lr[1] === 'bubbles at union' && lr[2], lr);
    await wipe(page);

    // ---------- 7. New job from a customer / equipment page ----------
    await page.evaluate(() => setUser('u_owner', true));
    await page.evaluate(() => openCustomer('c1')); await W(page, 700);
    await page.click('#main #nj'); await W(page, 1000);
    const cj = await page.evaluate(() => document.querySelector('#overlays form').customerId.value);
    check(vn + ' New job from customer: customer prefilled, NO draft without typing', cj === 'c1' && !(await keys(page)).length, { cj, k: await keys(page) });
    // a draft with another customer: restore keeps c1
    await page.evaluate(() => closeOverlay()); await page.evaluate(() => openJobForm()); await W(page, 500);
    await page.evaluate(() => { const f = document.querySelector('#overlays form'); f.customerId.value = 'c2'; f.customerId.dispatchEvent(new Event('change', { bubbles: true })); f.siteAddress.value = '9 Other Rd'; f.siteAddress.dispatchEvent(new Event('input', { bubbles: true })); }); await W(page, 900);
    await page.evaluate(() => closeOverlay()); await page.click('#main #nj'); await W(page, 900);
    const hb7 = await page.locator('#overlays .draftbar').count(); if (hb7) await page.click('#overlays .draftbar [data-drestore]'); await W(page, 400);
    const cj2 = await page.evaluate(() => document.querySelector('#overlays form').customerId.value);
    // W2 (round 1c): the plain "New job" draft (customer c2) is NOT offered to a job form opened from customer c1
    check(vn + ' W2: plain New-job draft (other customer) is not offered in a New job opened from customer c1; customer stays c1', hb7 === 0 && cj2 === 'c1', { hb7, cj2 });
    await page.evaluate(() => closeOverlay()); await page.evaluate(() => openJobForm()); await W(page, 700);
    const hb7b = await page.locator('#overlays .draftbar').count();
    check(vn + ' W2: ...the plain New job form still offers it', hb7b === 1, { hb7b });
    await wipe(page);
    const eq = await page.evaluate(() => S.equipment.find(e => e.siteCustomerId)?.id);
    await page.evaluate(id => openEquipment(id), eq); await W(page, 700);
    if (await page.locator('#main #nj').count()){ await page.click('#main #nj'); await W(page, 900);
      const ej = await page.evaluate(() => { const f = document.querySelector('#overlays form'); return [f.customerId.value, f.equipmentId.value]; });
      const eqc = await page.evaluate(id => equipmentById(id).siteCustomerId, eq);
      check(vn + ' New job from equipment: customer + equipment prefilled, no draft', ej[0] === eqc && ej[1] === eq && !(await keys(page)).length, { ej, eq, k: await keys(page) }); }
    else check(vn + ' equipment page has New job button', false);
    await wipe(page);

    // ---------- 8. "Viewing as" changed while a form is open: drafting stops ----------
    await page.evaluate(() => setUser('u_tech1', true));
    await page.evaluate(() => openHelpForm(jobById('j2'))); await W(page, 400);
    await page.fill('#overlays textarea[name=m]', 'tech1 text'); await W(page, 800);
    await page.evaluate(() => { S.userId = 'u_super'; S.role = 'supervisor'; });
    await page.fill('#overlays textarea[name=m]', 'typed after switching'); await W(page, 800);
    const k8 = await keys(page); const r8 = await page.evaluate(async k => (await idb()).get('drafts', k), k8.find(k => k.includes('u_tech1') && k.endsWith('|help')));
    check(vn + ' person changed: nothing saved for the new person, tech1 draft not overwritten', !k8.some(k => k.includes('u_super')) && r8 && Object.values(r8.vals).includes('tech1 text'), { k8, v: r8 && r8.vals });
    await page.evaluate(() => setUser('u_tech1', true)); await wipe(page);

    // ---------- 9. Other store is read too (IndexedDB timeout fallback) ----------
    const os = await page.evaluate(async () => { const p = draftPrefix(draftScope()); const k = p + 'j2|help'; const ls = offLsApi(); await ls.put('drafts', k, { x: 1 });
      const a = await idb(); const ks = await a.keys('drafts', p); const v = await a.get('drafts', k); const inLs = await ls.get('drafts', k); const inP = await a.get('drafts', k); await a.del('drafts', k); return { kind: a.kind, found: ks.includes(k), v, movedFromLs: inLs === undefined, inP: !!inP }; });
    check(vn + ' a draft in the other store (localStorage) is found and moved', os.kind === 'indexedDB' && os.found && os.v && os.v.x === 1 && os.movedFromLs && os.inP, os);

    // ---------- 10. Closed / reassigned job drafts deleted on refresh; reset clears preview drafts ----------
    await page.evaluate(() => openHelpForm(jobById('j2'))); await W(page, 400);
    await page.fill('#overlays textarea[name=m]', 'x'); await W(page, 800); await page.evaluate(() => closeOverlay());
    const r10 = await page.evaluate(async () => { const j = jobById('j2'); const t0 = j.technicianId; j.technicianId = 'u_tech2'; await draftsRefresh(); const a = await idb(); const k1 = await a.keys('drafts', ''); j.technicianId = t0; return k1; });
    check(vn + ' job reassigned to someone else: its drafts deleted on refresh', !r10.some(k => k.includes('|j2|')), r10);
    await page.evaluate(() => openHelpForm(jobById('j2'))); await W(page, 400);
    await page.fill('#overlays textarea[name=m]', 'y'); await W(page, 800); await page.evaluate(() => closeOverlay());
    const r10b = await page.evaluate(async () => { const j = jobById('j2'); const s0 = j.status; j.status = 'completed'; await draftsRefresh(); const k1 = await (await idb()).keys('drafts', ''); j.status = s0; return k1; });
    check(vn + ' job closed: its drafts deleted on refresh', !r10b.some(k => k.includes('|j2|')), r10b);
    await page.evaluate(() => openHelpForm(jobById('j2'))); await W(page, 400);
    await page.fill('#overlays textarea[name=m]', 'z'); await W(page, 800); await page.evaluate(() => closeOverlay());
    await page.evaluate(async () => { const a = await idb(); await a.put('drafts', 'live|legacy|u_tech1|j2|help', { keep: 1 }); });
    await page.evaluate(() => { window.__cb = confirmBox; confirmBox = async () => true; });
    await page.evaluate(() => setUser('u_owner', true)); await page.evaluate(() => resetExampleData()); await W(page, 1500);
    await page.evaluate(() => { confirmBox = window.__cb; });
    const r10c = await keys(page);
    check(vn + ' Reset example data: preview drafts deleted, live draft untouched', !r10c.some(k => k.startsWith('preview|')) && r10c.includes('live|legacy|u_tech1|j2|help'), r10c);
    await page.evaluate(async () => (await idb()).del('drafts', 'live|legacy|u_tech1|j2|help'));
    check(vn + ' DRAFT_MAX_AGE_DAYS is null (D8 decided: deleted when the job is done, no day limit)', await page.evaluate(() => DRAFT_MAX_AGE_DAYS === null));

    // ---------- 11. Online-only gates ----------
    await page.evaluate(() => setUser('u_owner', true));
    await ctx.setOffline(true); await W(page, 400);
    const g = await page.evaluate(async () => {
      const out = {};
      out.cfg = await writeConfig({ companyName: 'Offline Co' }); out.cfgDb = (await db.doc('app/config').get()).data()?.companyName !== 'Offline Co';
      const e = S.equipment[0]; out.qr = await saveQr(e, { qrStatus: 'declined' }, { result: 'declined' }); out.qrSt = e.qrStatus !== 'declined';
      const jm = S.jobs.find(j => sub(j.id).materials.length); out.exp = jm ? await decideExpense(jm, sub(jm.id).materials[0], 'approved') : 'none';
      teamForm(); await new Promise(r => setTimeout(r, 50)); out.team = [...document.querySelectorAll('#overlays form button')].filter(b => /Save/.test(b.textContent)).map(b => b.disabled); closeOverlay();
      userForm(S.users.find(u => u.id === 'u_tech1')); await new Promise(r => setTimeout(r, 50)); out.user = [...document.querySelectorAll('#overlays form button')].filter(b => /Save/.test(b.textContent)).map(b => b.disabled); closeOverlay();
      const r = { id: 'x', jobId: 'j2' }; hzCloseForm(r, jobById('j2')); await new Promise(r => setTimeout(r, 50)); out.hzClose = [...document.querySelectorAll('#overlays form button')].filter(b => /Close report/.test(b.textContent)).map(b => b.disabled); closeOverlay();
      return out; });
    await page.evaluate(() => { S.ui.settingsTab = 'company'; go('settings'); }); await W(page, 600);
    const rulesBtn = await page.evaluate(() => [...document.querySelectorAll('#main button')].filter(b => /Save company rules/.test(b.textContent)).map(b => b.disabled));
    const chipOff = await page.locator('#netChip').textContent().catch(() => null);
    check(vn + ' offline: settings, QR consent, expense decision refused; team / licence (user) / hazard report close Save disabled', g.cfg === false && g.cfgDb && g.qr === false && g.qrSt && (g.exp === false || g.exp === 'none') && g.team.length && g.team.every(x => x) && g.user.length && g.user.every(x => x) && g.hzClose.length && g.hzClose.every(x => x), g);
    check(vn + ' offline: company rules Save disabled (if shown)', rulesBtn.every(x => x), rulesBtn);
    await ctx.setOffline(false); await W(page, 400);
    // weak signal chip: online but last write failed by network
    await page.evaluate(() => { netNote(false, 'network'); });
    const chipW = await page.locator('#netChip').textContent().catch(() => null);
    await page.evaluate(() => { netNote(true); });
    check(vn + ' chip says "Offline" when offline, "Weak signal" when online but a write failed', /Offline/.test(chipOff || '') && /Weak signal/.test(chipW || ''), { chipOff, chipW });
    // a modal drawn offline gets its buttons back when online
    await ctx.setOffline(true); await W(page, 200);
    await page.evaluate(() => teamForm()); await W(page, 200);
    await ctx.setOffline(false); await W(page, 400);
    const teamOn = await page.evaluate(() => [...document.querySelectorAll('#overlays form button')].filter(b => /Save/.test(b.textContent)).map(b => b.disabled));
    check(vn + ' button drawn offline is enabled again online', teamOn.length && teamOn.every(x => !x), teamOn);
    await page.evaluate(() => closeOverlay());

    check(vn + ' no page errors', !log.some(l => l.startsWith('pageerror')), log.filter(l => l.startsWith('pageerror')));
    console.log(vn + ' log:', log.filter(l => !/write failed|add failed|ERR_FAILED|verify failed|create check/.test(l)).slice(0, 10));
    await ctx.close();
  }
  const f = results.filter(r => !r.ok);
  console.log(`\nTOTAL ${results.length}, FAILED ${f.length}`); f.forEach(x => console.log('  FAIL', x.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
  await b.close();
})();
