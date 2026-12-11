const h = require('./h');
const VPS = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } };
const toasts = p => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(t => (t.classList.contains('bad') ? '[bad] ' : '[ok] ') + t.textContent.trim()));
const keys = p => p.evaluate(async () => (await idb()).keys('drafts', ''));
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok, info }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };

async function readingsTab(page) { await page.evaluate(() => openJob('j2', 'readings')); await W(page, 900); }

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries(VPS)) {
    console.log('==== ' + vn);
    const { page, log, ctx } = await h.open(b, vp);
    const dialogs = [];
    page.on('dialog', d => { dialogs.push(d.type()); d.accept().catch(() => {}); });
    check(vn + ' store kind', await page.evaluate(async () => (await idb()).kind) === 'indexedDB', await page.evaluate(() => OFF_KIND));
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);
    await readingsTab(page);
    const inp = page.locator('#main form input[name=inletStatic], #main form input.mono').first();
    const fname = await inp.getAttribute('name');
    const v0 = await inp.inputValue();
    await inp.click(); await inp.fill('');
    await inp.type('3.7'); await W(page, 900);
    const k1 = await keys(page);
    check(vn + ' draft saved after typing', k1.some(k => k.startsWith('preview|legacy|u_tech1|j2|readings')), { k1, fname, v0 });
    const rec = await page.evaluate(async k => (await idb()).get('drafts', k), k1[0]);
    check(vn + ' draft has mode/user/base', rec && rec.mode === 'preview' && rec.user === 'u_tech1' && rec.ws === 'legacy' && rec.base && rec.vals && rec.vals[fname + '#0'] === '3.7' && !('leftSafe#0' in rec.vals), { mode: rec?.mode, user: rec?.user, val: rec?.vals?.[fname + '#0'] });
    // beforeunload warning + reload
    const db0 = await page.evaluate(async () => JSON.stringify((await db.doc('jobs/j2').get()).data().readings || {}));
    await page.reload({ waitUntil: 'load' }); await W(page, 1500);
    check(vn + ' NO beforeunload warning on reload once the draft is stored (round-1 fix 3)', !dialogs.includes('beforeunload'), dialogs);
    await readingsTab(page);
    const barTxt = await page.locator('#main .draftbar').textContent().catch(() => null);
    check(vn + ' restore prompt shown after reload', barTxt && /Restore unsaved entries from \d/.test(barTxt), barTxt);
    check(vn + ' field not filled before Restore', (await page.locator(`#main form input[name=${fname}]`).inputValue()) === v0);
    await page.screenshot({ path: `${h.DIR}/t1_prompt_${vn}.png` });
    await page.click('#main .draftbar [data-drestore]'); await W(page, 600);
    const vAfter = await page.locator(`#main form input[name=${fname}]`).inputValue();
    check(vn + ' Restore fills field', vAfter === '3.7', vAfter);
    const db1 = await page.evaluate(async () => JSON.stringify((await db.doc('jobs/j2').get()).data().readings || {}));
    check(vn + ' Restore saved nothing', db0 === db1);
    // save -> draft cleared
    await page.click('#main form button:has-text("Save readings")'); await W(page, 1500);
    const k2 = await keys(page);
    const saved = await page.evaluate(n => (jobById('j2').readings || {})[n], fname);
    check(vn + ' save worked', saved === '3.7', { saved, toasts: await toasts(page) });
    check(vn + ' draft cleared after save', !k2.length, k2);
    await readingsTab(page);
    check(vn + ' no prompt after save', !(await page.locator('#main .draftbar').count()));
    // Discard path
    const inp2 = page.locator(`#main form input[name=${fname}]`);
    await inp2.fill('9.9'); await W(page, 900);
    await page.evaluate(() => go('dashboard')); await W(page, 300);
    await readingsTab(page);
    check(vn + ' prompt again after leaving the tab', await page.locator('#main .draftbar').count() === 1);
    await page.click('#main .draftbar [data-ddiscard]'); await W(page, 500);
    check(vn + ' Discard: prompt gone, field unchanged, draft deleted', !(await page.locator('#main .draftbar').count()) && (await inp2.inputValue()) === '3.7' && !(await keys(page)).length, { v: await inp2.inputValue(), k: await keys(page) });
    // conflict: draft typed, then someone else changes the same field on the server
    await page.locator(`#main form input[name=${fname}]`).fill('4.4'); await W(page, 900);
    await page.evaluate(async n => { const j = jobById('j2'); const r = Object.assign({}, j.readings, { [n]: '5.5', savedAt: now() }); await db.doc('jobs/j2').update({ readings: r }); j.readings = r; }, fname);
    await page.evaluate(() => go('dashboard')); await readingsTab(page);
    const bar2 = await page.locator('#main .draftbar').textContent().catch(() => '');
    await page.click('#main .draftbar [data-drestore]'); await W(page, 500);
    const conf = await page.locator('#main .draftconf').allTextContents();
    check(vn + ' conflict marked "changed by someone else since"', conf.length === 1 && /Changed by someone else since.*5\.5/.test(conf[0]) && /changed by someone else/.test(bar2), { conf, bar2 });
    check(vn + ' conflict: restored value is mine (4.4)', (await page.locator(`#main form input[name=${fname}]`).inputValue()) === '4.4');
    // untouched fields keep the server value: change another field on the server, restore must not undo it
    await page.evaluate(() => go('dashboard'));
    // mode isolation: draft (preview) exists now. Pretend live mode: no prompt.
    await page.evaluate(() => { mode = 'live'; }); await readingsTab(page);
    check(vn + ' preview draft NOT offered in live', !(await page.locator('#main .draftbar').count()));
    // make a live draft, go back to preview: preview draft offered, live one is separate
    await page.locator(`#main form input[name=${fname}]`).fill('7.7'); await W(page, 900);
    const k3 = await keys(page);
    await page.evaluate(() => { mode = 'preview'; go('dashboard'); }); await readingsTab(page);
    const bar3 = await page.locator('#main .draftbar').count();
    if (bar3) await page.click('#main .draftbar [data-drestore]'); await W(page, 400);
    const v3 = await page.locator(`#main form input[name=${fname}]`).inputValue();
    check(vn + ' live draft NOT offered in preview (preview draft offered instead)', bar3 === 1 && v3 === '4.4' && k3.some(k => k.startsWith('live|')) && k3.some(k => k.startsWith('preview|')), { k3, v3 });
    // other user does not see tech1's draft
    await page.evaluate(() => setUser('u_owner', true)); await readingsTab(page);
    check(vn + ' other user (owner) not offered tech1 draft', !(await page.locator('#main .draftbar').count()));
    await page.evaluate(async () => { const a = await idb(); for (const k of await a.keys('drafts', '')) await a.del('drafts', k); await draftsRefresh(); });

    // ---- other forms: draft + restore + clear (note, leak, leak skip, material, help, task skip, cancel, job form)
    await page.evaluate(() => setUser('u_tech1', true));
    const formCase = async (tag, openFn, fill, submitSel, after) => {
      await page.evaluate(openFn); await W(page, 500);
      await fill(); await W(page, 800);
      const ka = await keys(page);
      await page.evaluate(() => closeOverlay()); await page.evaluate(openFn); await W(page, 700);
      const has = await page.locator('.draftbar').count();
      if (has) await page.click('.draftbar [data-drestore]'); await W(page, 300);
      const ok = after ? await after() : true;
      let cleared = null;
      if (submitSel) { await page.click(submitSel); await W(page, 1500); cleared = !(await keys(page)).some(k => ka.includes(k)); }
      check(`${vn} ${tag}: draft kept, prompt, restore fills${submitSel ? ', cleared after save' : ''}`, ka.length === 1 && has === 1 && ok && (cleared !== false), { ka, has, ok, cleared, t: await toasts(page) });
      await W(page, 700);
      await page.evaluate(async () => { closeOverlay(); const a = await idb(); for (const k of await a.keys('drafts', '')) await a.del('drafts', k); await draftsRefresh(); });
    };
    await formCase('note', () => openJob('j2', 'notes'), () => page.fill('#nt', 'note offline'), null, async () => (await page.inputValue('#nt')) === 'note offline');
    await page.click('#add'); await W(page, 1200);
    check(vn + ' note: cleared after Add note', !(await keys(page)).length && (await page.evaluate(() => sub('j2').notes.some(n => n.text === 'note offline'))));
    await formCase('help', () => openHelpForm(jobById('j2')), () => page.fill('#overlays textarea[name=m]', 'help me'), '#overlays button:has-text("Send")', async () => (await page.inputValue('#overlays textarea[name=m]')) === 'help me');
    await formCase('material', () => materialForm(jobById('j2')), async () => { await page.fill('#overlays input[name=description]', 'Flame sensor'); await page.fill('#overlays input[name=unitCost]', '12.5'); }, '#overlays button:has-text("Save")', async () => (await page.inputValue('#overlays input[name=unitCost]')) === '12.5');
    await formCase('leakSkip', () => leakSkip(jobById('j2')), () => page.fill('#overlays input[name=reason]', 'No gas fittings touched'), null, async () => (await page.inputValue('#overlays input[name=reason]')) === 'No gas fittings touched');
    await formCase('leak', () => leakForm(jobById('j2')), async () => { await page.selectOption('#overlays select[name=method]', { index: 2 }); await page.fill('#overlays textarea[name=notes]', 'held 10 min'); }, '#overlays button:has-text("Save")', async () => (await page.inputValue('#overlays textarea[name=notes]')) === 'held 10 min');
    // task skip: add a task first (tech can add tasks?)
    const tid = await page.evaluate(async () => { const j = jobById('j2'); const t = { id: uid('t'), text: 'Check filter', source: 'office', at: now() }; const tasks = (j.tasks || []).concat([t]); await db.doc('jobs/j2').update({ tasks }); j.tasks = tasks; return t.id; });
    await page.evaluate(() => openJob('j2', 'tasks')); await W(page, 700);
    const skipBtn = page.locator('#main .trow:has-text("Check filter") .skip');
    if (await skipBtn.count()) {
      await skipBtn.click(); await W(page, 400); await page.fill('#overlays input[name=r]', 'part not on site'); await W(page, 800);
      const ka = await keys(page); await page.evaluate(() => closeOverlay());
      await page.locator('#main .trow:has-text("Check filter") .skip').click(); await W(page, 700);
      const has = await page.locator('.draftbar').count(); if (has) await page.click('.draftbar [data-drestore]');
      const v = await page.inputValue('#overlays input[name=r]');
      await page.click('#overlays button:has-text("Skip task")'); await W(page, 1500);
      check(vn + ' taskSkip: draft, restore, cleared', ka.some(k => k.includes('taskSkip')) && has === 1 && v === 'part not on site' && !(await keys(page)).length, { ka, has, v });
    } else check(vn + ' taskSkip button found', false);
    // cancel form: statements never kept
    await page.evaluate(() => closeOverlay());
    await page.evaluate(() => cancelJobForm(jobById('j2'))); await W(page, 500);
    await page.selectOption('#overlays select[name=r]', { index: 1 });
    await page.check('#overlays input[name=ap][value=partial]'); await page.fill('#overlays textarea[name=did]', 'cleaned burners');
    await page.check('#overlays input[name=st][value=off]');
    const loEnabled = await page.evaluate(() => !document.querySelector('#overlays input[name=lo]').disabled);
    if (loEnabled) await page.check('#overlays input[name=lo]');
    await page.fill('#overlays textarea[name=d]', 'customer asked to stop'); await W(page, 900);
    const kc = await keys(page); const rc = await page.evaluate(async k => (await idb()).get('drafts', k), kc[0]);
    await page.evaluate(() => closeOverlay()); await page.evaluate(() => cancelJobForm(jobById('j2'))); await W(page, 700);
    const hasC = await page.locator('.draftbar').count(); if (hasC) await page.click('.draftbar [data-drestore]'); await W(page, 300);
    const cst = await page.evaluate(() => { const f = document.querySelector('#overlays form'); return { ap: f.querySelector('input[name=ap]:checked')?.value, st: f.querySelector('input[name=st]:checked')?.value, did: f.did.value, d: f.d.value, lo: f.lo.checked, partialShown: !f.querySelector('[data-k=partial]').hidden }; });
    check(vn + ' cancel: restored entries, "left OFF" statement and "state left in" NOT restored', hasC === 1 && cst.ap === 'partial' && cst.st === undefined && cst.did === 'cleaned burners' && cst.partialShown && cst.lo === false && rc && !Object.keys(rc.vals).some(k => /^(nw|lo|st)[#=]/.test(k)), { cst, loEnabled, keys: rc && Object.keys(rc.vals) });
    await page.evaluate(async () => { closeOverlay(); const a = await idb(); for (const k of await a.keys('drafts', '')) await a.del('drafts', k); await draftsRefresh(); });
    // job form (owner, edit): draft only
    await page.evaluate(() => setUser('u_owner', true));
    await page.evaluate(() => openJobForm(jobById('j5'))); await W(page, 500);
    await page.fill('#overlays input[name=siteAddress]', '99 Draft St, Toronto'); await W(page, 900);
    const kj = await keys(page);
    await page.evaluate(() => closeOverlay()); await page.evaluate(() => openJobForm(jobById('j5'))); await W(page, 700);
    const hasJ = await page.locator('.draftbar').count(); if (hasJ) await page.click('.draftbar [data-drestore]'); await W(page, 300);
    const addr = await page.inputValue('#overlays input[name=siteAddress]');
    const dbAddr = await page.evaluate(async () => (await db.doc('jobs/j5').get()).data().siteAddress);
    check(vn + ' job edit form: draft + restore, nothing saved by restore', kj.some(k => k.includes('jobEdit')) && hasJ === 1 && addr === '99 Draft St, Toronto' && dbAddr !== addr, { kj, addr, dbAddr });

    // ---- offline: online-only buttons
    await page.evaluate(() => closeOverlay());
    await ctx.setOffline(true); await W(page, 400);
    const chip = await page.locator('#netChip').textContent().catch(() => null);
    check(vn + ' offline chip shown', chip && chip.trim() === 'Offline', chip);
    check(vn + ' old #net banner gone', !(await page.locator('#net').count()));
    // job form Save disabled, typing still possible
    await page.evaluate(() => openJobForm(jobById('j5'))); await W(page, 600);
    const saveDis = await page.evaluate(() => { const b = [...document.querySelectorAll('#overlays form button')].find(x => /Save changes/.test(x.textContent)); return b ? { dis: b.disabled, off: b.dataset.offdis !== undefined, after: getComputedStyle(b, '::after').content } : null; });
    check(vn + ' job form Save disabled offline with text', saveDis && saveDis.dis && saveDis.off && /Needs signal/.test(saveDis.after), saveDis);
    await page.evaluate(() => document.querySelector('#overlays form').requestSubmit()); await W(page, 500);
    check(vn + ' job form submit (Enter) refused offline', (await toasts(page)).some(t => /Needs signal/.test(t)) && (await page.evaluate(async () => (await db.doc('jobs/j5').get()).data().siteAddress)) === dbAddr);
    await page.evaluate(() => closeOverlay());
    // review queue approve
    await page.evaluate(() => go('review')); await W(page, 500);
    const rv = await page.evaluate(() => [...document.querySelectorAll('#main [data-online]')].map(b => ({ t: b.textContent.trim().slice(0, 40), dis: b.disabled })));
    check(vn + ' review Approve disabled offline', rv.length && rv.every(x => x.dis), rv);
    await page.evaluate(() => openJob('j4')); await W(page, 700);
    const jb = await page.evaluate(() => [...document.querySelectorAll('#main .jobbar button')].map(b => ({ t: b.textContent.trim().slice(0, 50), dis: b.disabled, on: b.hasAttribute('data-online') })));
    check(vn + ' job bar Approve disabled, Send back opener enabled', jb.find(x => /Approve/.test(x.t))?.dis === true && jb.find(x => /Send back/.test(x.t))?.dis === false, jb);
    await page.screenshot({ path: `${h.DIR}/t1_offline_job_${vn}.png` });
    await page.click('#main .jobbar button:has-text("Send back")'); await W(page, 400);
    const sb = await page.evaluate(() => { const b = [...document.querySelectorAll('#overlays form button')].find(x => /Send back/.test(x.textContent)); return b && b.disabled; });
    check(vn + ' send back submit disabled offline', sb === true);
    await page.evaluate(() => closeOverlay());
    // approveJob direct call refused
    const st0 = await page.evaluate(() => jobById('j4').status);
    await page.evaluate(() => approveJob(jobById('j4'))); await W(page, 300);
    check(vn + ' approveJob() refused offline (status unchanged)', (await page.evaluate(() => jobById('j4').status)) === st0);
    // calendar move refused
    const mv = await page.evaluate(async () => { const j = jobById('j5'); const s0 = j.scheduledAt; const r = await calMove(j, { scheduledAt: new Date(Date.now() + 86400000).toISOString() }); return { r, same: jobById('j5').scheduledAt === s0 }; });
    check(vn + ' calendar move refused offline', mv.r === false && mv.same, mv);
    // red tag removal + restore / shut-off correction (red tags screen)
    await page.evaluate(() => openEquipment(S.hazards.find(x => x.id === 'hz1').equipmentId)); await W(page, 700);
    await page.screenshot({ path: `${h.DIR}/t1_offline_redtag_${vn}.png` });
    const rt = await page.evaluate(() => [...document.querySelectorAll('#main button')].filter(b => /Remove red tag/.test(b.textContent)).map(b => ({ dis: b.disabled, on: b.hasAttribute('data-online') })));
    check(vn + ' Remove red tag disabled offline', rt.length && rt.every(x => x.dis && x.on), rt);
    // undo status (direct)
    const ud = await page.evaluate(async () => { const j = jobById('j2'); const s = j.status; await undoStatus(j, 'working', 'arrived'); return jobById('j2').status === s; });
    check(vn + ' undoStatus refused offline', ud);
    // supervision sheet
    await page.evaluate(() => setUser('u_super', true)); await page.evaluate(() => supervisionSheet(jobById('j4'))); await W(page, 400);
    const sv = await page.evaluate(() => { const b = [...document.querySelectorAll('#overlays form button')].find(x => /Save to job history/.test(x.textContent)); return b ? b.disabled : 'none'; });
    check(vn + ' supervision save disabled offline', sv === true || sv === 'none', sv);
    await page.evaluate(() => closeOverlay());
    // readings still editable offline (draft kept), not an online-only button
    await page.evaluate(() => setUser('u_tech1', true)); await readingsTab(page);
    const rdis = await page.evaluate(() => [...document.querySelectorAll('#main form button')].find(x => /Save readings/.test(x.textContent))?.disabled);
    check(vn + ' Save readings NOT disabled offline (round 1 does not change it)', rdis === false);
    // back online
    await ctx.setOffline(false); await W(page, 500);
    check(vn + ' chip gone online', !(await page.locator('#netChip').count()));
    await page.evaluate(() => setUser('u_owner', true)); await page.evaluate(() => openJob('j4')); await W(page, 600);
    const jb2 = await page.evaluate(() => [...document.querySelectorAll('#main .jobbar button')].map(b => ({ t: b.textContent.trim().slice(0, 30), dis: b.disabled })));
    check(vn + ' Approve enabled online', jb2.find(x => /Approve/.test(x.t))?.dis === false, jb2);
    // a button rendered while offline then going online gets enabled again (transition on same DOM)
    await ctx.setOffline(true); await W(page, 300);
    const d1 = await page.evaluate(() => [...document.querySelectorAll('#main .jobbar button[data-online]')].map(b => b.disabled));
    await ctx.setOffline(false); await W(page, 300);
    const d2 = await page.evaluate(() => [...document.querySelectorAll('#main .jobbar button[data-online]')].map(b => b.disabled));
    check(vn + ' same buttons toggle off/on with signal', d1.length && d1.every(x => x) && d2.every(x => !x), { d1, d2 });
    // Remove red tag that is blocked for another reason stays disabled after online
    // ---- write results: network vs refused, timeouts
    const wr = await page.evaluate(async () => {
      const orig = db.doc.bind(db); const out = {};
      db.doc = p => { const d = orig(p); return Object.assign({}, d, { update: async () => { throw new Error('Failed to fetch'); } }); };
      out.netBool = await writeDoc('jobs/j6', { x: 1 }, true, true); out.net = await writeDocR('jobs/j6', { x: 1 }, true, true); out.chipNet = !!document.querySelector('#netChip');
      db.doc = p => { const d = orig(p); return Object.assign({}, d, { update: async () => { throw new Error('permission denied'); } }); };
      out.ref = await writeDocR('jobs/j6', { x: 1 }, true, true);
      db.doc = orig;
      out.okBool = await writeDoc('jobs/j6', { y: 1 }, true, true); out.chipAfterOk = !!document.querySelector('#netChip');
      const oc = db.collection.bind(db);
      db.collection = p => { const c = oc(p); return Object.assign({}, c, { add: async () => { throw new Error('NetworkError'); } }); };
      out.addNull = await addDoc('jobs/j6/notes', { t: 1 }); out.addR = await addDocR('jobs/j6/notes', { t: 1 });
      db.collection = oc; out.addId = typeof (await addDoc('jobs/j6/notes', { t: 1 }));
      return { netBool: out.netBool, net: [out.net.ok, out.net.kind], chipNet: out.chipNet, ref: [out.ref.ok, out.ref.kind], okBool: out.okBool, chipAfterOk: out.chipAfterOk, addNull: out.addNull, addR: [out.addR.ok, out.addR.kind], addId: out.addId };
    });
    check(vn + ' writeDoc network/refused/ok + chip', wr.netBool === false && wr.net[1] === 'network' && wr.chipNet && wr.ref[1] === 'refused' && wr.okBool === true && !wr.chipAfterOk && wr.addNull === null && wr.addR[1] === 'network' && wr.addId === 'string', wr);
    if (vn === 'phone') {
      const t0 = Date.now();
      const to = await page.evaluate(async () => { const orig = db.doc.bind(db); db.doc = p => { const d = orig(p); return Object.assign({}, d, { update: () => new Promise(() => {}) }); }; const r = await writeDocR('jobs/j6', { z: 1 }, true); db.doc = orig; return [r.ok, r.kind, r.timedOut]; });
      const tt = await toasts(page);
      check('write timeout ~20 s -> network, timedOut, warning toast', to[0] === false && to[1] === 'network' && to[2] === true && Date.now() - t0 >= 19000 && tt.some(t => /Not on the record yet — the server didn't answer in 20 seconds, and the change may still arrive\. Check before trying again/.test(t)), { to, ms: Date.now() - t0, tt });
    }
    // fallback store: no indexedDB -> localStorage
    const fb = await page.evaluate(async () => { const saveP = OFF_P; OFF_P = null; const s = window.indexedDB; Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true }); const a = await idb(); await a.put('drafts', 'x|y', { a: 1 }); const g = await a.get('drafts', 'x|y'); const k = await a.keys('drafts', 'x|'); await a.del('drafts', 'x|y'); const after = await a.get('drafts', 'x|y'); Object.defineProperty(window, 'indexedDB', { value: s, configurable: true }); OFF_P = saveP; return { kind: a.kind, g, k, after }; });
    check(vn + ' localStorage fallback works', fb.kind === 'localStorage' && fb.g && fb.g.a === 1 && fb.k.length === 1 && fb.after === undefined, fb);
    const errs = log.filter(l => !/Failed to load resource: net::ERR_FAILED|ERR_INTERNET_DISCONNECTED/.test(l) && !/write failed|add failed/.test(l));
    check(vn + ' no page errors', !log.some(l => l.startsWith('pageerror')), errs);
    console.log(vn + ' log:', log.filter(l => !/write failed|add failed|ERR_FAILED/.test(l)));
    await ctx.close();
  }
  const f = results.filter(r => !r.ok);
  console.log(`\nTOTAL ${results.length}, FAILED ${f.length}`); f.forEach(x => console.log('  FAIL', x.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
  await b.close();
})();
