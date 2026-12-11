// r39c: fix round after review R39b — W-A (hazard report on any job for a G2/G1 without a number), W-B / W-C (credsMerge),
// S1 (zero-width in pill title / credNum), S2 (G3 TSSA message), S3 (changed kept sign-off = new), S4 (office warning for an
// assigned tech without a number), S5 (removal form wording). Phone (390x844) + desktop (1280x800).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 300) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 250); };
const userDoc = (p, id) => safe(p, async i => { const s = await db.doc('users/' + i).get(); return s.exists ? s.data() : null; }, id);
const hzrs = p => safe(p, async () => (await db.collection('hzreports').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));
const upd = (p, id, data) => safe(p, async ([i, d]) => { await db.doc('jobs/' + i).update(d); await loadAll(); render(); }, [id, data]);
const toasts = p => safe(p, () => [...document.querySelectorAll('.toast, [class*=toast]')].map(t => t.textContent.trim()).filter(Boolean).join(' | '));
const clearToasts = p => safe(p, () => document.querySelectorAll('.toast').forEach(t => t.remove()));
const open = async (p, id, tab) => { await safe(p, ([i, t]) => openJob(i, t), [id, tab || 'overview']); await W(p, 500); };
const closeAll = p => safe(p, () => { document.querySelectorAll('#overlays > *').forEach(x => { x._keep = false; }); while (document.querySelector('#overlays').children.length) closeOverlay(); });
const userUpd = (p, id, d) => safe(p, async ([i, x]) => { await db.doc('users/' + i).update(x); await loadAll(); render(); }, [id, d]);
const noTssa = (p, id) => userUpd(p, id, { tssaCertNumber: '' });
const NUM = { u_owner: 'TEST-000101', u_super: 'TEST-000123', u_tech1: 'TEST-000145', u_tech2: 'TEST-000167', u_appr: 'TEST-000178', u_solo: 'TEST-000189' };
const restore = async (p, ids) => { for (const i of ids) await userUpd(p, i, { tssaCertNumber: NUM[i] }); };
const submit = p => safe(p, () => document.querySelector('#overlays form').requestSubmit());
const LOSTMSG = /changed or removed on another device — open the form again and check it/;

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const errsAll = [];
    // ======================= A: W-A hazard report on any job =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      // baseline with the number: Jordan (G2) on his plumbing job j10 may start a red tag (D2), no report path
      await as(p, 'u_tech1');
      const a0 = await safe(p, () => ({ rep: g3Reporter(jobById('j10')), any: rtStartAny(jobById('j10')) }));
      await noTssa(p, 'u_tech1'); await as(p, 'u_tech1');
      const a1 = await safe(p, () => ({ rep10: g3Reporter(jobById('j10')), rep2: g3Reporter(jobById('j2')), any: rtStartAny(jobById('j10')), closed10: g3Reporter(Object.assign({}, jobById('j10'), { status: 'completed' })), closedGas: g3Reporter(jobById('j1')) }));
      await open(p, 'j10', 'safety');
      const tab = await safe(p, () => ({ tab: S.view.jobTab, rep: !!document.querySelector('#main #report'), add: !!document.querySelector('#main #add'), call: [...document.querySelectorAll('#main .callout')].map(x => x.textContent).join(' ') }));
      check(vn + ' W-A Jordan (G2, no number): g3Reporter true on his plumbing job (j10) and his gas job (j2), not on a closed plumbing job (a closed GAS job keeps the report path, as before); the Safety tab is shown on j10 with "Report hazard to my supervisor" (no red tag button); with the number: no report path, red tag allowed (rtStartAny)',
        a0.rep === false && a0.any === true && a1.rep10 === true && a1.rep2 === true && a1.any === false && a1.closed10 === false && a1.closedGas === true && tab.tab === 'safety' && tab.rep === true && tab.add === false && /You can still report the hazard/.test(tab.call), { a0, a1, tab });
      const n0 = (await hzrs(p)).length;
      await safe(p, () => document.querySelector('#main #report')?.click()); await W(p, 300);
      await safe(p, () => { const f = document.querySelector('#overlays form'); if (!f || !f.desc) return; f.desc.value = 'Gas smell at the water heater (plumbing job).'; f.querySelector('input[name=imm][value=yes]').checked = true; });
      await clearToasts(p); await submit(p); await W(p, 2000);
      const hb = await hzrs(p); const nr = hb.find(r => /Gas smell at the water heater/.test(r.description || ''));
      check(vn + ' W-A the report from the plumbing job is stored (job j10, reporterNoTssa:true, byLic G2)',
        hb.length === n0 + 1 && !!nr && nr.jobId === 'j10' && nr.reporterNoTssa === true && nr.byLic === 'G2', { n0, n: hb.length, nr: nr && [nr.jobId, nr.reporterNoTssa, nr.byLic] });
      await closeAll(p);
      // red tag draft on the plumbing job → "Send as hazard report" (job + Home)
      await safe(p, () => rtKeepDraft({ key: RT_DRAFT + 'r39c1', jobId: 'j10', by: 'Jordan Cole', byId: 'u_tech1', at: new Date().toISOString(), r: { description: 'Draft on plumbing job: vent disconnected.', hazardLevel: 'immediate' } }));
      const d2 = await safe(p, () => { const els = hzSavedEls(jobById('j10')); const e = els.find(x => x.matches('[data-rtdraftg3]')); const txt = e ? e.textContent : '';
        const home = hzSavedAlerts().some(a => /send it as a hazard report · JOB-1010/.test(a.t)); if (e) e.querySelector('button').click(); return { has: !!e, txt, home }; }); await W(p, 400);
      await clearToasts(p); await submit(p); await W(p, 2000);
      const hd2 = (await hzrs(p)).find(r => /vent disconnected/.test(r.description || ''));
      const left = await safe(p, () => rtDrafts(d => d.jobId === 'j10').length);
      await closeAll(p);
      check(vn + ' W-A Jordan\'s red tag draft on the plumbing job is offered "Send as hazard report" (job + Home) and is stored as a flagged report (fromRedTagDraft, reporterNoTssa), draft removed',
        d2.has && /No TSSA certificate number on file/.test(d2.txt) && d2.home === true && !!hd2 && hd2.jobId === 'j10' && hd2.fromRedTagDraft === true && hd2.reporterNoTssa === true && left === 0, { d2, hd2: !!hd2 && [hd2.fromRedTagDraft, hd2.reporterNoTssa], left });
      await restore(p, ['u_tech1']);
      // Owner decision R39c: a G3 reports a hazard on ANY job in scope — Sam (G3) on his electrical job j3 (with and without a
      // number), not a closed one; Alex (G3) on his gas job j4; a G3 still has no red tag button
      await as(p, 'u_tech2'); const g3a = await safe(p, () => ({ rep: g3Reporter(jobById('j3')), closed: g3Reporter(Object.assign({}, jobById('j3'), { status: 'completed' })), tag: can.redTag() }));
      await noTssa(p, 'u_tech2'); await as(p, 'u_tech2'); const g3b = await safe(p, () => g3Reporter(jobById('j3')));
      await open(p, 'j3', 'safety');
      const g3tab = await safe(p, () => ({ tab: S.view.jobTab, rep: !!document.querySelector('#main #report'), add: !!document.querySelector('#main #add') }));
      await safe(p, () => document.querySelector('#main #report')?.click()); await W(p, 300);
      await safe(p, () => { const f = document.querySelector('#overlays form'); if (!f || !f.desc) return; f.desc.value = 'G3 report on electrical job: scorched gas connector.'; f.querySelector('input[name=imm][value=no]').checked = true; });
      await clearToasts(p); await submit(p); await W(p, 2000);
      const g3r = (await hzrs(p)).find(r => /scorched gas connector/.test(r.description || '')); await closeAll(p);
      await safe(p, () => rtKeepDraft({ key: HZ_DRAFT + 'r39c3', kind: 'hzreport', at: new Date().toISOString(), by: 'Sam Reyes', byId: 'u_tech2', jobId: 'j3', description: 'Kept G3 report on j3.', immediate: false, uploaded: [], items: [] }));
      const g3d = await safe(p, () => ({ job: hzSavedEls(jobById('j3')).some(x => x.matches('[data-hzdraft]')), home: hzSavedAlerts().some(a => /JOB-1003/.test(a.t)) }));
      await as(p, 'u_appr'); const g3c = await safe(p, () => g3Reporter(jobById('j4')));
      await restore(p, ['u_tech2']);
      check(vn + ' owner decision G3 hazard report: Sam (G3) may report on his electrical job (with or without a number; Safety tab with "Report hazard", no red tag button; stored with byLic G3; a saved report is offered on the job and Home); not on a closed job; Alex (G3) keeps it on his gas job',
        g3a.rep === true && g3a.closed === false && g3a.tag === false && g3b === true && g3tab.tab === 'safety' && g3tab.rep === true && g3tab.add === false && !!g3r && g3r.jobId === 'j3' && g3r.byLic === 'G3' && g3r.reporterNoTssa === true && g3d.job && g3d.home && g3c === true, { g3a, g3b, g3tab, g3r: g3r && [g3r.jobId, g3r.byLic, g3r.reporterNoTssa], g3d, g3c });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= B: credsMerge (node-level cases in the page) + member form =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await as(p, 'u_owner');
      const cm = await safe(p, () => {
        const mk = (st, f)=>{ const k = credKeys(st); return st.map((c, i)=> Object.assign({}, c, { _k: k[i] }, f ? f(c, i) : {})); };
        const r = {};
        // 1 resurrect: phone deleted X; laptop saw step 3 (guess gas)
        let stored = [{ name: 'G2 Gas', number: '123', expires: '2027-01-01' }];
        let form = mk(stored, () => ({ type: 'gas', _g: true }));
        r.resurrect = credsMerge([], stored, form);
        // 2 rename on phone → no duplicate
        r.rename = credsMerge([{ name: 'G2 Gas Technician', number: '123', expires: '2027-01-01' }], stored, form);
        // 3 duplicates: delete one of two same name + number rows
        const st2 = [{ name: 'First aid', number: '', expires: '2024-01-01', type: 'other' }, { name: 'First aid', number: '', expires: '2027-01-01', type: 'other' }];
        let f2 = mk(st2); f2.splice(0, 1);
        r.dupDel = credsMerge(st2.map(c => Object.assign({}, c)), st2, f2);
        let f2b = mk(st2); f2b.splice(1, 1);
        r.dupDel2 = credsMerge(st2.map(c => Object.assign({}, c)), st2, f2b);
        // 4 change the 2nd of two duplicates
        let f3 = mk(st2); f3[1].expires = '2028-01-01';
        r.dupChg = credsMerge(st2.map(c => Object.assign({}, c)), st2, f3);
        // 5 a new row with the same name as an existing one is added (not dropped)
        const st4 = [st2[0]]; let f4 = mk(st4).concat([{ name: 'First aid', number: '', expires: '2027-01-01', type: 'other' }]);
        r.addSame = credsMerge(st4.map(c => Object.assign({}, c)), st4, f4);
        // 6 an earlier try of this save arrived late: the new row is already there → not added twice
        r.late = credsMerge(st4.concat([{ name: 'First aid', number: '', expires: '2027-01-01', type: 'other' }]), st4, f4);
        // 7 the other device changed a row this form did not touch → kept; this form changed another → written
        const st5 = [{ name: 'A', number: '1', expires: '', type: 'gas' }, { name: 'B', number: '', expires: '', type: 'other' }];
        let f5 = mk(st5); f5[1].expires = '2029-01-01';
        r.other = credsMerge([Object.assign({}, st5[0], { expires: '2030-01-01' }), st5[1]], st5, f5);
        // 8 the other device removed the FIRST duplicate: this form changes the second → that row (found unchanged) is written;
        //   this form changes the first (gone) → lost, and the remaining 2027 row is NOT overwritten
        let f6 = mk(st2); f6[1].expires = '2031-01-01';
        r.shift = credsMerge([st2[1]], st2, f6);
        let f7 = mk(st2); f7[0].expires = '2025-06-01';
        r.shift0 = credsMerge([st2[1]], st2, f7);
        return r; });
      const ex = l => (l && l.list || []).map(c => [c.name, c.expires || '', c.type || '']);
      check(vn + ' W-B credsMerge: a row changed here but deleted on another device is NOT written back (lost 1); renamed on another device → no duplicate (lost 1)',
        cm.resurrect && JSON.stringify(ex(cm.resurrect)) === '[]' && cm.resurrect.lost === 1 && JSON.stringify(ex(cm.rename)) === JSON.stringify([['G2 Gas Technician', '2027-01-01', '']]) && cm.rename.lost === 1, cm);
      check(vn + ' W-C credsMerge: removing one of two "First aid" rows removes exactly that one (either one); changing the 2nd changes only the 2nd',
        JSON.stringify(ex(cm.dupDel)) === JSON.stringify([['First aid', '2027-01-01', 'other']]) && JSON.stringify(ex(cm.dupDel2)) === JSON.stringify([['First aid', '2024-01-01', 'other']]) &&
        JSON.stringify(ex(cm.dupChg)) === JSON.stringify([['First aid', '2024-01-01', 'other'], ['First aid', '2028-01-01', 'other']]) && cm.dupChg.lost === 0, cm);
      check(vn + ' credsMerge: a new row with the same name is added; a late earlier try is not added twice; another device\'s change to an untouched row is kept; a duplicate removed elsewhere is not overwritten by mistake (lost)',
        JSON.stringify(ex(cm.addSame)) === JSON.stringify([['First aid', '2024-01-01', 'other'], ['First aid', '2027-01-01', 'other']]) && JSON.stringify(ex(cm.late)) === JSON.stringify(ex(cm.addSame)) &&
        JSON.stringify(ex(cm.other)) === JSON.stringify([['A', '2030-01-01', 'gas'], ['B', '2029-01-01', 'other']]) && cm.other.lost === 0 &&
        JSON.stringify(ex(cm.shift)) === JSON.stringify([['First aid', '2031-01-01', 'other']]) && cm.shift.lost === 0 &&
        JSON.stringify(ex(cm.shift0)) === JSON.stringify([['First aid', '2027-01-01', 'other']]) && cm.shift0.lost === 1, cm);
      // W-B UI: another device deletes "G2 Gas Technician" (untyped, guessed gas) while the form is open; the owner views step 3 and saves an email change
      await safe(p, () => userForm(userById('u_super'))); await W(p, 300);
      await safe(p, async () => { const s = (await db.doc('users/u_super').get()).data(); await db.doc('users/u_super').update({ credentials: s.credentials.filter(c => c.name !== 'G2 Gas Technician') }); });
      await safe(p, () => document.querySelector('#overlays form')._step(2)); await W(p, 100);
      await safe(p, () => { document.querySelector('#overlays form').email.value = 'priya.x@example.com'; });
      await clearToasts(p); await submit(p); await W(p, 1500);
      const wb = await userDoc(p, 'u_super'); const wbt = await toasts(p); await closeAll(p);
      check(vn + ' W-B member form: the credential deleted on another device does NOT come back after the owner viewed step 3 and saved; the email is saved; the toast says to check it',
        wb.email === 'priya.x@example.com' && JSON.stringify(wb.credentials.map(c => c.name)) === '["ODP"]' && LOSTMSG.test(wbt), { creds: wb.credentials, wbt });
      // W-C UI: two "First aid" rows, remove the first
      await userUpd(p, 'u_super', { credentials: [{ name: 'First aid', number: '', expires: '2024-01-01', type: 'other' }, { name: 'First aid', number: '', expires: '2027-01-01', type: 'other' }] });
      await safe(p, () => userForm(userById('u_super'))); await W(p, 300);
      await safe(p, () => document.querySelector('#overlays form')._step(2)); await W(p, 100);
      await safe(p, () => { const r = document.querySelectorAll('#overlays [data-cred]')[0]; r.querySelector('button').click(); });
      await clearToasts(p); await submit(p); await W(p, 1500);
      const wc = await userDoc(p, 'u_super'); const wct = await toasts(p); await closeAll(p);
      check(vn + ' W-C member form: removing the expired 2024 "First aid" row (same name as the 2027 one) really removes it; "Saved." without a warning',
        JSON.stringify(wc.credentials.map(c => c.expires)) === '["2027-01-01"]' && /Saved/.test(wct) && !LOSTMSG.test(wct), { creds: wc.credentials, wct });
      // ---- S3: a kept sign-off (signer now without a number) — unchanged: saves; changed: refused until a listed signer is chosen
      await userUpd(p, 'u_appr', { skillsSignOffs: [{ taskType: 'clean', at: '2026-01-05', byId: 'u_super', byName: 'Priya Nandan' }] });
      await noTssa(p, 'u_super'); await as(p, 'u_owner');
      const so = async (fn, arg) => { await safe(p, () => userForm(userById('u_appr'))); await W(p, 300); await safe(p, fn, arg); await clearToasts(p); await submit(p); await W(p, 1300); const t = await toasts(p); const d = await userDoc(p, 'u_appr'); await closeAll(p); return { t, s: d.skillsSignOffs, email: d.email }; };
      const s0 = await so(() => { document.querySelector('#overlays form').email.value = 'alex.k@example.com'; });
      const s1b = await so(([k, v]) => { const x = document.querySelector('#overlays [data-soff] [data-k=' + k + ']'); x.value = v; x.dispatchEvent(new Event('change')); }, ['at', '2026-02-01']);
      const s2 = await so(([k, v]) => { const x = document.querySelector('#overlays [data-soff] [data-k=' + k + ']'); x.value = v; x.dispatchEvent(new Event('change')); }, ['taskType', 'vent']);
      const s3 = await so(() => { const f = (k, v) => { const x = document.querySelector('#overlays [data-soff] [data-k=' + k + ']'); x.value = v; x.dispatchEvent(new Event('change')); }; f('at', '2026-02-01'); f('byId', 'u_tech1'); });
      const kept0 = JSON.stringify([{ taskType: 'clean', at: '2026-01-05', byId: 'u_super', byName: 'Priya Nandan' }]);
      check(vn + ' S3 sign-off: unchanged kept row (signer Priya, no number) — the form saves (email); date changed → refused "counts as a new sign-off"; task type changed → refused; date changed + a listed signer (Jordan) → saved',
        s0.email === 'alex.k@example.com' && JSON.stringify(s0.s) === kept0 && /counts as a new sign-off/.test(s1b.t) && JSON.stringify(s1b.s) === kept0 && /counts as a new sign-off/.test(s2.t) && JSON.stringify(s2.s) === kept0 &&
        Array.isArray(s3.s) && s3.s.length === 1 && s3.s[0].byId === 'u_tech1' && s3.s[0].at === '2026-02-01' && s3.s[0].taskType === 'clean', { s0, s1b, s2, s3 });
      await restore(p, ['u_super']);
      // ---- S5: removal form wording (static: clearRule refuses an empty profile number earlier)
      const s5 = await safe(p, () => { const src = clearForm.toString(); return { add: /Add your TSSA certificate number in your Team card/.test(src), old: /Enter your name, address and TSSA certificate number/.test(src) }; });
      check(vn + ' S5 removal form: an empty profile number says "Add your TSSA certificate number in your Team card" (no longer "Enter … TSSA certificate number")', s5.add === true && s5.old === false, s5);
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= C: S1, S2, S4 =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      // S1
      await userUpd(p, 'u_tech1', { tssaCertNumber: '​​' }); await as(p, 'u_owner');
      await safe(p, () => go('users')); await W(p, 300);
      const s1 = await safe(p, () => { const c = [...document.querySelectorAll('#main .card')].find(x => /Jordan Cole/.test(x.textContent)); return c ? { title: c.querySelector('.pill.nodot')?.getAttribute('title'), miss: !!c.querySelector('[data-notssa]') } : null; });
      const s1b = await safe(p, () => ({ n: credNum('A​-1﻿ 2'), g: credGuess({ tssaCertNumber: 'TEST-000145' }, { name: 'Card', number: '​TEST-000145' }), g0: credGuess({ tssaCertNumber: '​' }, { name: 'Card', number: '‌' }) }));
      check(vn + ' S1 Team card: a number of zero-width characters only shows no "TSSA cert" tooltip (the red "missing" pill shows); credNum / credGuess ignore zero-width characters',
        !!s1 && s1.title === '' && s1.miss === true && s1b.n === 'A12' && s1b.g === 'credgas' && s1b.g0 !== 'credgas', { s1, s1b });
      // S2: Alex (G3) and Jordan (G2), both without a number
      await noTssa(p, 'u_tech1'); await noTssa(p, 'u_appr');
      await as(p, 'u_appr');
      const m3 = await safe(p, () => tssaMsg(me()));
      await clearToasts(p); await safe(p, () => jobGate(jobById('j4'))); await W(p, 200); const g3t = await toasts(p);
      const ban3 = await safe(p, () => document.querySelector('#banner [data-tssaban=self] .long')?.textContent || '');
      await as(p, 'u_tech1');
      await clearToasts(p); await safe(p, () => jobGate(jobById('j2'))); await W(p, 200); const g2t = await toasts(p);
      const ban2 = await safe(p, () => document.querySelector('#banner [data-tssaban=self] .long')?.textContent || '');
      await as(p, 'u_owner'); await safe(p, () => go('users')); await W(p, 300);
      const pills = await safe(p, () => { const f = n => [...document.querySelectorAll('#main .card')].find(x => new RegExp(n).test(x.textContent))?.querySelector('[data-notssa]')?.textContent || ''; return { alex: f('Alex Kim'), jordan: f('Jordan Cole') }; });
      const SR = /safety records|red tag|removal|approval/;
      check(vn + ' S2 a G3 without a number: the TSSA message (jobGate toast), the self banner and the Team pill do NOT mention gas safety records (red tag, removal, approval); a G2 still gets the full message',
        typeof m3 === 'string' && /TSSA certificate number/.test(m3) && !SR.test(m3) && /TSSA certificate number/.test(g3t) && !SR.test(g3t) && /no gas jobs/.test(ban3) && !SR.test(ban3) &&
        /red tag, removal, approval/.test(g2t) && /gas safety records/.test(ban2) && /no gas jobs/.test(pills.alex) && !SR.test(pills.alex) && /gas safety records/.test(pills.jordan), { m3, g3t, ban3, g2t, ban2, pills });
      await restore(p, ['u_appr']);
      // S4: Jordan has no number; his open gas jobs j2 (today) and j5 → office warning; plumbing j10, closed j1, canceled → not
      await as(p, 'u_owner');
      const s4 = await safe(p, () => ({ j2: jobTechNoTssa(jobById('j2')), j5: jobTechNoTssa(jobById('j5')), j10: jobTechNoTssa(jobById('j10')), j1: jobTechNoTssa(jobById('j1')),
        home: homeAlerts().filter(a => /Assigned tech has no TSSA number — reassign/.test(a.t)).map(a => a.t) }));
      const board = {};
      for (const m of ['board', 'days', 'table']) { await safe(p, x => { S.ui.boardMode = x; go('schedule'); }, m); await W(p, 300);
        board[m] = await safe(p, () => { const els = [...document.querySelectorAll('#main [data-technotssa]')]; return { n: els.length, txt: els[0]?.textContent || '', j10: [...document.querySelectorAll('#main .jobcard, #main tr')].filter(x => /JOB-1010/.test(x.textContent)).some(x => x.querySelector('[data-technotssa]')) }; }); }
      await safe(p, () => { calState().tech = 'u_tech1'; go('calendar'); }); await W(p, 500);
      const cal = await safe(p, () => { const e = document.querySelector('#main .cev[data-id="j2"]'); return e ? { flag: e.classList.contains('flag'), lab: e.getAttribute('aria-label'), vis: !!e.querySelector('[data-technotssa]') } : null; });
      await upd(p, 'j5', { canceled: { at: new Date().toISOString(), by: 'Dana Whitfield', reason: 'test' } });
      const s4c = await safe(p, () => jobTechNoTssa(jobById('j5')));
      await upd(p, 'j5', { canceled: null });
      await as(p, 'u_dispatch'); const s4d = await safe(p, () => homeAlerts().filter(a => /Assigned tech has no TSSA number/.test(a.t)).length);
      await as(p, 'u_tech1');
      const s4t = await safe(p, () => ({ fn: jobTechNoTssa(jobById('j2')), home: homeAlerts().filter(a => /Assigned tech has no TSSA/.test(a.t)).length }));
      await safe(p, () => go('jobs')); await W(p, 300); const s4tj = await safe(p, () => document.querySelectorAll('#main [data-technotssa]').length);
      await safe(p, () => go('calendar')); await W(p, 300); const s4tc = await safe(p, () => document.querySelectorAll('#main [data-technotssa]').length);
      check(vn + ' S4 office warning: the owner sees "Assigned tech has no TSSA number — reassign" for Jordan\'s open gas jobs (Home entries, Dispatch board / days / table pills, calendar flag), not for his plumbing job, a closed job or a canceled job; the dispatcher (his team) sees it too',
        s4.j2 === true && s4.j5 === true && s4.j10 === false && s4.j1 === false && s4.home.length >= 2 && s4.home.some(t => /JOB-1002/.test(t)) &&
        ['board', 'days', 'table'].every(m => board[m] && board[m].n >= 2 && /Assigned tech has no TSSA number — reassign/.test(board[m].txt) && board[m].j10 === false) &&
        !!cal && cal.flag === true && /assigned tech has no tssa number/.test(cal.lab) && cal.vis === true && s4c === false && s4d >= 2, { s4, board, cal, s4c, s4d });
      check(vn + ' S4 a technician does not see the warning (not on his own jobs list, calendar or Home)', s4t.fn === false && s4t.home === 0 && s4tj === 0 && s4tc === 0, { s4t, s4tj, s4tc });
      await restore(p, ['u_tech1']);
      await as(p, 'u_owner'); const s4r = await safe(p, () => jobTechNoTssa(jobById('j2')));
      check(vn + ' S4 with the number back: no warning', s4r === false, { s4r });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= D: owner decisions R39c — send back (G3+ and number), close / cancel (G2 minimum on a started gas job) =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      const jd = id => safe(p, async i => (await db.doc('jobs/' + i).get()).data(), id);
      const queue = async () => { await safe(p, () => go('review')); await W(p, 400); return safe(p, () => { return [...document.querySelectorAll('#main .card')].filter(c => /JOB-1004/.test(c.textContent)).map(c => ({ ok: !!c.querySelector('[data-ok]'), back: !!c.querySelector('[data-back]'), why: c.querySelector('[data-apprnolic]')?.textContent || '' }))[0] || null; }); };
      const jpage = async () => { await open(p, 'j4'); return safe(p, () => ({ back: !!document.querySelector('#main [data-sendback]'), appr: [...document.querySelectorAll('#main .jobbar button')].some(x => /Approve/.test(x.textContent)), why: document.querySelector('#main [data-apprnolic]')?.textContent || '' })); };
      // G3 owner with a number: send back yes, approve no (reason)
      await userUpd(p, 'u_owner', { gasLicence: 'G3' }); await as(p, 'u_owner');
      const g3 = await safe(p, () => ({ ap: can.approve(jobById('j4')), sb: can.sendBack(jobById('j4')) })); await W(p, 100);
      const g3q = await queue(); await W(p, 200); const g3p = await jpage();
      await clearToasts(p); await safe(p, () => approveJob(jobById('j4'))); await W(p, 1500); const g3at = await toasts(p); const g3ad = await jd('j4');
      await safe(p, () => sendBackJob(jobById('j4'))); await W(p, 300);
      await safe(p, () => { document.querySelector('#overlays form').r.value = 'Add the vent photo.'; }); await clearToasts(p); await submit(p); await W(p, 1500);
      const g3sd = await jd('j4'); await closeAll(p);
      check(vn + ' send back: a G3 owner WITH a number sees Send back but not Approve (queue + job page, reason "needs a G2 or G1"); a forced approve is refused; Send back works (status working)',
        g3.ap === false && g3.sb === true && g3q && g3q.ok === false && g3q.back === true && /needs a G2 or G1/.test(g3q.why) && g3p.back === true && g3p.appr === false && /needs a G2 or G1/.test(g3p.why) &&
        /needs a G2 or G1/.test(g3at) && g3ad.status === 'completion_review' && g3sd.status === 'working' && g3sd.review && g3sd.review.decision === 'sent_back', { g3, g3q, g3p, g3at, s1: g3ad.status, s2: g3sd.status });
      await upd(p, 'j4', { status: 'completion_review', review: null });
      // owner with NO gas licence: no approve, no send back, reason; notes still open; forced send back refused
      await userUpd(p, 'u_owner', { gasLicence: 'none', tssaCertNumber: '' }); await as(p, 'u_owner');
      const nl = await safe(p, () => ({ ap: can.approve(jobById('j4')), sb: can.sendBack(jobById('j4')), note: can.note(jobById('j4')), plbSb: can.sendBack(Object.assign({}, jobById('j10'), { status: 'completion_review' })) }));
      const nlq = await queue(); await W(p, 200); const nlp = await jpage();
      await open(p, 'j4', 'notes'); const nln = await safe(p, () => !!document.querySelector('#main textarea, #main input[type=text], #main .addbar, #main [data-addbar]'));
      await safe(p, () => sendBackJob(jobById('j4'))); await W(p, 300);
      await safe(p, () => { document.querySelector('#overlays form').r.value = 'Office try.'; }); await clearToasts(p); await submit(p); await W(p, 1500);
      const nlt = await toasts(p); const nld = await jd('j4'); await closeAll(p);
      check(vn + ' send back: an owner with NO gas licence can\'t send back a gas job (queue + job page: no button, reason "sending it back needs a G3"; forced: refused, still in review) but can still add notes; a job without gas rules: unchanged (may send back)',
        nl.ap === false && nl.sb === false && nl.note === true && nl.plbSb === true && nlq && nlq.ok === false && nlq.back === false && /sending it back needs a G3/.test(nlq.why) && nlp.back === false && /sending it back needs a G3/.test(nlp.why) && nln === true &&
        /sending it back needs a G3/.test(nlt) && nld.status === 'completion_review', { nl, nlq, nlp, nln, nlt, st: nld.status });
      // G3 owner without a number: TSSA reason (G3 version)
      await userUpd(p, 'u_owner', { gasLicence: 'G3', tssaCertNumber: '' }); await as(p, 'u_owner');
      const g3n = await safe(p, () => ({ sb: can.sendBack(jobById('j4')), msg: sendBackLicMsg(me()) }));
      check(vn + ' send back: a G3 owner WITHOUT a number can\'t send back (TSSA reason, G3 wording)', g3n.sb === false && /TSSA certificate number/.test(g3n.msg) && !/red tag/.test(g3n.msg), g3n);
      await userUpd(p, 'u_owner', { gasLicence: 'G1', tssaCertNumber: NUM.u_owner });
      // ---- cancel: Alex (G3, number) on a gas job j5 that is only "En route" — may cancel; once started — refused
      await upd(p, 'j5', { technicianId: 'u_appr', supervisorId: 'u_super', supervisionType: 'direct', status: 'en_route' });
      await as(p, 'u_appr');
      const c0 = await safe(p, () => ({ st: jobStarted(jobById('j5')), ok: cancelLicOk(jobById('j5')), can: can2.cancel(jobById('j5')) }));
      const fillCancel = () => safe(p, () => { const f = document.querySelector('#overlays form'); if (!f) return 'noform'; f.r.value = CANCEL_REASONS[0]; f.r.dispatchEvent(new Event('change', { bubbles: true }));
        const a = f.querySelector('input[name=ap][value=none]'); a.checked = true; a.dispatchEvent(new Event('change', { bubbles: true })); if (!f.nw.disabled) f.nw.checked = true; f.d.value = 'Customer not home.'; return 'ok'; });
      // race: the job is started on another device while the form is open (status On site) → refused at save
      await safe(p, () => cancelJobForm(jobById('j5'))); await W(p, 300); const fr = await fillCancel();
      await safe(p, async () => { await db.doc('jobs/j5').update({ status: 'arrived' }); });
      await clearToasts(p); await submit(p); await W(p, 1500); const rt = await toasts(p); const rd = await jd('j5'); await closeAll(p);
      await upd(p, 'j5', { status: 'en_route' }); await as(p, 'u_appr');
      await safe(p, () => cancelJobForm(jobById('j5'))); await W(p, 300); await fillCancel();
      await clearToasts(p); await submit(p); await W(p, 1500); const okt = await toasts(p); const okd = await jd('j5'); await closeAll(p);
      check(vn + ' cancel: Alex (G3 with a number) on a gas job only "En route" (nothing recorded) may cancel; if the job is started on another device while the form is open (On site), the save is refused with the G2 reason',
        c0.st === false && c0.ok === true && c0.can === true && fr === 'ok' && /only a G2 or G1/.test(rt) && !rd.canceled && rd.status === 'arrived' && !!okd.canceled && okd.status === 'completion_review', { c0, fr, rt, rd: [!!rd.canceled, rd.status], okt, okd: [!!okd.canceled, okd.status] });
      await upd(p, 'j5', { canceled: null, status: 'arrived', submittedAt: null }); await as(p, 'u_appr');
      await open(p, 'j5', 'tasks');
      const c1 = await safe(p, () => ({ st: jobStarted(jobById('j5')), ok: cancelLicOk(jobById('j5')), hint: document.querySelector('#main [data-cancelg2]')?.textContent || '', btn: !!document.querySelector('#main #jcx') }));
      await clearToasts(p); await safe(p, () => cancelJobForm(jobById('j5'))); await W(p, 300); const c1t = await toasts(p); const c1f = await safe(p, () => !!document.querySelector('#overlays form'));
      await closeAll(p);
      // other "started" signs on an "En route" job: a pause record, a hazard report, a field note, a photo
      await upd(p, 'j5', { status: 'en_route', lastPause: { at: new Date().toISOString(), by: 'Alex Kim', reason: 'parts' } });
      const sp = await safe(p, () => jobStarted(jobById('j5')));
      await upd(p, 'j5', { lastPause: null });
      const sh = await safe(p, () => { S.hzreports = (S.hzreports || []).concat([{ id: 'hzx', jobId: 'j5', status: 'open' }]); const r = jobStarted(jobById('j5')); S.hzreports = S.hzreports.filter(x => x.id !== 'hzx'); return r; });
      const sn = await safe(p, () => { const s = sub('j5'), n0 = s.notes; s.notes = [{ text: 'office note', byId: 'u_dispatch', at: new Date().toISOString() }]; const a = jobStarted(jobById('j5')); s.notes = [{ text: 'site note', byId: 'u_appr', at: new Date().toISOString() }]; const b2 = jobStarted(jobById('j5')); s.notes = n0; return [a, b2]; });
      const sm = await safe(p, () => { const s = sub('j5'), m0 = s.media; s.media = [{ id: 'm1', at: new Date().toISOString() }]; const r = jobStarted(jobById('j5')); s.media = m0; return r; });
      // Jordan (G2 with a number) on his started gas job: may cancel; a job without gas rules: unchanged
      await as(p, 'u_tech1');
      const gj = await safe(p, () => ({ j2: cancelLicOk(jobById('j2')), j2st: jobStarted(jobById('j2')) }));
      await noTssa(p, 'u_tech1'); await as(p, 'u_tech1');
      const gn = await safe(p, () => ({ j2: cancelLicOk(jobById('j2')), j10: cancelLicOk(Object.assign({}, jobById('j10'), { status: 'working' })) }));
      await restore(p, ['u_tech1']);
      check(vn + ' cancel: a STARTED gas job (On site) — Alex (G3) sees the reason instead of the cancel button and the form does not open; started also = a pause record, a hazard report, a note by the field person (not an office note), a photo; Jordan (G2 with a number) may cancel his started gas job, without a number not; a working plumbing job: unchanged',
        c1.st === true && c1.ok === false && /only a G2 or G1/.test(c1.hint) && c1.btn === false && /only a G2 or G1/.test(c1t) && c1f === false &&
        sp === true && sh === true && JSON.stringify(sn) === '[false,true]' && sm === true && gj.j2 === true && gj.j2st === true && gn.j2 === false && gn.j10 === true, { c1, c1t, c1f, sp, sh, sn, sm, gj, gn });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    check(vn + ' no page errors', !errsAll.length, errsAll.slice(0, 5));
  }
  await b.close();
  const fail = results.filter(r => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} passed`);
  process.exit(fail.length ? 1 : 0);
})();
