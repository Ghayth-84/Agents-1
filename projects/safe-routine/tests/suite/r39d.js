// r39d: fix round after review R39c — W1 (no "Worked on it partly" below G2 on a gas job, new + edit), W3 (credsMerge cases 4/5),
// W4 (a hazard report alone does not switch gas rules on), S-a (jobStarted), S-b (Add work details kept), S-c (dispatcher
// scope for hazard reports), S-d (only this job's hazard reports), S-e (unlicensed office can't change "state left in"),
// Part 2: office cancel with two-side confirmation (direct cancel + "OK, received"; cancel request Accept / Reject; G3 on a gas
// job; 30-min reminder; races). Phone (390x844) + desktop (1280x800).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 300) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 250); };
const upd = (p, id, data) => safe(p, async ([i, d]) => { await db.doc('jobs/' + i).update(d); await loadAll(); render(); }, [id, data]);
const jd = (p, id) => safe(p, async i => { const s = await db.doc('jobs/' + i).get(); return s.exists ? s.data() : null; }, id);
const nd = (p, id) => safe(p, async i => { const s = await db.doc('notifications/' + i).get(); return s.exists ? s.data() : null; }, id);
const evs = (p, id) => safe(p, async i => (await db.collection('jobs/' + i + '/events').get()).docs.map(d => Object.assign({ id: d.id }, d.data())), id);
const toasts = p => safe(p, () => [...document.querySelectorAll('.toast, [class*=toast]')].map(t => t.textContent.trim()).filter(Boolean).join(' | '));
const clearToasts = p => safe(p, () => document.querySelectorAll('.toast').forEach(t => t.remove()));
const open = async (p, id, tab) => { await safe(p, ([i, t]) => openJob(i, t), [id, tab || 'overview']); await W(p, 500); };
const closeAll = p => safe(p, () => { document.querySelectorAll('#overlays > *').forEach(x => { x._keep = false; }); while (document.querySelector('#overlays').children.length) closeOverlay(); });
const userUpd = (p, id, d) => safe(p, async ([i, x]) => { await db.doc('users/' + i).update(x); await loadAll(); render(); }, [id, d]);
const submit = p => safe(p, () => document.querySelector('#overlays form').requestSubmit());
const home = p => safe(p, () => homeAlerts().map(a => a.t + ' :: ' + (a.s || '')));
const q = (p, sel) => safe(p, s => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; }, sel);
const click = async (p, sel, ms) => { const r = await safe(p, s => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await W(p, ms || 400); return r; };
const fillCx = (p, kind, extra) => safe(p, ([k, x]) => { const f = document.querySelector('#overlays form'); if (!f || !f.r) return 'noform';
  f.r.value = CANCEL_REASONS[0]; f.r.dispatchEvent(new Event('change', { bubbles: true }));
  const a = f.querySelector('input[name=ap][value=' + k + ']'); if (!a) return 'nokind';
  a.checked = true; a.dispatchEvent(new Event('change', { bubbles: true }));
  if (k === 'partial'){ f.did.value = 'Checked the burner.'; const s = f.querySelector('input[name=st][value=' + (x || 'off') + ']'); if (!s) return 'nostate'; s.checked = true; s.dispatchEvent(new Event('change', { bubbles: true })); if (!f.lo.disabled) f.lo.checked = true; }
  else if (!f.nw.disabled) f.nw.checked = true;
  f.d.value = 'Customer asked to stop.'; return 'ok'; }, [kind, extra]);
const ocxFill = (p, txt) => safe(p, t => { const f = document.querySelector('#overlays form'); if (!f || !f.r) return 'noform'; f.r.value = t; return f.dataset.ocx || f.dataset.creqrej !== undefined && 'rej' || 'form'; }, txt);
const ago = m => new Date(Date.now() - m * 60000).toISOString();

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const errsAll = [];
    // ======================= A: W1 / S-e / S-b / W2 message =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      // Alex (G3) on gas job j5 "En route" (not started): no "Worked on it partly"; forced → refused
      await upd(p, 'j5', { technicianId: 'u_appr', supervisorId: 'u_super', supervisionType: 'direct', status: 'en_route' });
      await as(p, 'u_appr');
      await safe(p, () => cancelJobForm(jobById('j5'))); await W(p, 300);
      const a1 = await safe(p, () => { const f = document.querySelector('#overlays form'); return { kinds: [...f.querySelectorAll('input[name=ap]')].map(x => x.value), hint: f.querySelector('[data-partg2]')?.textContent || '' }; });
      await fillCx(p, 'none');
      await safe(p, () => { const f = document.querySelector('#overlays form'); const a = f.querySelector('input[name=ap][value=none]'); a.value = 'partial'; a.checked = true; f.querySelector('[data-k=partial]').hidden = false; f.did.value = 'x'; f.querySelector('input[name=st][value=off]').checked = true; });
      await clearToasts(p); await submit(p); await W(p, 1200); const a1t = await toasts(p); const a1d = await jd(p, 'j5'); await closeAll(p);
      check(vn + ' W1 Alex (G3) on a gas job (not started): the cancel form offers no "Worked on it partly" (hint shown); a forced "partly" save is refused, nothing saved',
        JSON.stringify(a1.kinds) === '["none","other"]' && /only a G2 or G1/.test(a1.hint) && /Worked on it partly/.test(a1t) && !a1d.canceled, { a1, a1t, c: !!a1d.canceled });
      // edit path: an existing "partly — left OFF" record on the gas job: Alex can't change it (no button, hint; forced form read-only)
      await upd(p, 'j5', { status: 'completion_review', canceled: { reason: 'Customer not home', details: 'x', by: 'Alex Kim', byId: 'u_appr', at: new Date().toISOString(), status: 'en_route', leave: { kind: 'partial', did: 'checked', state: 'off', at: new Date().toISOString() } } });
      await as(p, 'u_appr'); await open(p, 'j5', 'tasks');
      const a2 = await safe(p, () => ({ can: canEditCancel(jobById('j5')), lock: document.querySelector('#main [data-cpartlock]')?.textContent || '' }));
      await safe(p, () => cancelJobForm(jobById('j5'), true)); await W(p, 300);
      const a2f = await safe(p, () => { const f = document.querySelector('#overlays form'); return { dis: [...f.querySelectorAll('input, select, textarea, button:not([data-close])')].every(x => x.disabled), lock: !!f.querySelector('[data-partlock]') }; });
      await closeAll(p);
      // S-e: the owner WITHOUT a gas licence: can't change it either; Priya (G2 with a number) can
      await userUpd(p, 'u_owner', { gasLicence: 'none', tssaCertNumber: '' }); await as(p, 'u_owner');
      const a3 = await safe(p, () => ({ can: canEditCancel(jobById('j5')), part: cancelPartialOk(jobById('j5')) }));
      // unlicensed owner on a "did not touch" gas record: may edit, but "partly" is not offered
      await upd(p, 'j5', { canceled: { reason: 'Customer not home', details: 'x', by: 'Alex Kim', byId: 'u_appr', at: new Date().toISOString(), status: 'en_route', leave: { kind: 'none' } } });
      await as(p, 'u_owner');
      await safe(p, () => cancelJobForm(jobById('j5'), true)); await W(p, 300);
      const a3f = await safe(p, () => [...document.querySelectorAll('#overlays input[name=ap]')].map(x => x.value)); await closeAll(p);
      await userUpd(p, 'u_owner', { gasLicence: 'G1', tssaCertNumber: 'TEST-000101' });
      await as(p, 'u_super'); const a4 = await safe(p, () => ({ can: canEditCancel(jobById('j5')) }));
      await safe(p, () => cancelJobForm(jobById('j5'), true)); await W(p, 300);
      const a4f = await safe(p, () => [...document.querySelectorAll('#overlays input[name=ap]')].map(x => x.value)); await closeAll(p);
      // a job without gas rules: Sam (G3) on his electrical job j3 keeps "Worked on it partly"
      await as(p, 'u_tech2'); await safe(p, () => cancelJobForm(jobById('j3'))); await W(p, 300);
      const a5 = await safe(p, () => [...document.querySelectorAll('#overlays input[name=ap]')].map(x => x.value)); await closeAll(p);
      check(vn + ' W1 / S-e: a "Worked on it partly" gas cancel record can\'t be changed by Alex (G3: no Change details, hint; a forced form is read-only) or by an owner with no gas licence; an unlicensed owner editing a "did not touch" gas record is not offered "partly"; Priya (G2 + number) can; Sam (G3) on an electrical job keeps "partly"',
        a2.can === false && /only a G2 or G1/.test(a2.lock) && a2f.dis === true && a2f.lock === true && a3.can === false && a3.part === false && JSON.stringify(a3f) === '["none","other"]' &&
        a4.can === true && JSON.stringify(a4f) === '["none","partial","other"]' && JSON.stringify(a5) === '["none","partial","other"]', { a2, a2f, a3, a3f, a4, a4f, a5 });
      // S-b + W2 message: Alex on a STARTED gas job with no to-do list — "Add work details" stays, the cancel button is replaced by the reason
      await upd(p, 'j5', { canceled: null, status: 'arrived', tasks: [] });
      await as(p, 'u_appr'); await open(p, 'j5', 'tasks');
      const sb = await safe(p, () => ({ adw: !!document.querySelector('#main #adw'), jcx: !!document.querySelector('#main #jcx'), why: document.querySelector('#main [data-cancelg2]')?.textContent || '' }));
      check(vn + ' S-b: on a started gas job without a to-do list Alex keeps "Add work details"; only the cancel button is replaced by the reason, which now says the office can send a cancel request and a G2 answers it',
        sb.adw === true && sb.jcx === false && /office can send a cancel request/.test(sb.why) && /G2 or G1/.test(sb.why) && !/Tell your supervisor or the office\./.test(sb.why), sb);
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= B: W3 credsMerge cases 4 / 5 + UI =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await as(p, 'u_owner');
      const cm = await safe(p, () => {
        const f0 = (st, g) => { const k = credKeys(st); return st.map((c, i) => Object.assign({}, c, { _k: k[i] }, g && !c.type ? { type: g, _g: true } : {})); };
        const st4 = [{ name: 'G2 Gas', number: '123', expires: '2025-01-01' }];
        const r = {};
        r.c4 = credsMerge([{ name: 'G2 Gas', number: '123', expires: '2028-01-01' }], st4, f0(st4, 'gas'));
        r.c5 = credsMerge([{ name: 'G2 Gas', number: '123', expires: '2025-01-01', type: 'other' }], st4, f0(st4, 'gas'));
        // the same change already on the server (an earlier try of this save arrived late) → nothing lost
        r.late = credsMerge([{ name: 'G2 Gas', number: '123', expires: '2025-01-01', type: 'gas' }], st4, f0(st4, 'gas'));
        // changed elsewhere but NOT here → kept, nothing lost
        r.untouched = credsMerge([{ name: 'G2 Gas', number: '123', expires: '2028-01-01' }], st4, f0(st4));
        return r; });
      const ex = l => (l && l.list || []).map(c => [c.expires || '', c.type || '']);
      check(vn + ' W3 credsMerge: case 4 (renewal on another device) keeps 2028 and counts lost 1; case 5 (type "other" set elsewhere) keeps "other", lost 1; the same values already on the server = lost 0; changed elsewhere and not here = kept, lost 0',
        JSON.stringify(ex(cm.c4)) === '[["2028-01-01",""]]' && cm.c4.lost === 1 && JSON.stringify(ex(cm.c5)) === '[["2025-01-01","other"]]' && cm.c5.lost === 1 &&
        JSON.stringify(ex(cm.late)) === '[["2025-01-01","gas"]]' && cm.late.lost === 0 && JSON.stringify(ex(cm.untouched)) === '[["2028-01-01",""]]' && cm.untouched.lost === 0, cm);
      // UI: the laptop opens Priya's form; the phone renews "G2 Gas Technician"; the laptop views step 3 (guess) and saves an email change
      await safe(p, () => userForm(userById('u_super'))); await W(p, 300);
      await safe(p, async () => { const s = (await db.doc('users/u_super').get()).data(); await db.doc('users/u_super').update({ credentials: s.credentials.map(c => c.name === 'G2 Gas Technician' ? Object.assign({}, c, { expires: '2031-03-03' }) : c) }); });
      await safe(p, () => document.querySelector('#overlays form')._step(2)); await W(p, 100);
      await safe(p, () => { document.querySelector('#overlays form').email.value = 'priya.r39d@example.com'; });
      await clearToasts(p); await submit(p); await W(p, 1500);
      const u = await safe(p, async () => (await db.doc('users/u_super').get()).data()); const ut = await toasts(p); await closeAll(p);
      const g2 = (u.credentials || []).find(c => c.name === 'G2 Gas Technician') || {};
      check(vn + ' W3 member form: a renewal made on another device is NOT undone by a save after viewing step 3 (expiry 2031-03-03 kept, the guessed type is not written over it); email saved; the toast says to check it',
        u.email === 'priya.r39d@example.com' && g2.expires === '2031-03-03' && !g2.type && /changed or removed on another device/.test(ut), { g2, email: u.email, ut });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= C: W4 / S-c / S-d / S-a =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      // W4: Sam (G3) reports a hazard on his electrical job j3 → gas rules stay off (no gasRecords on the server); Alex on gas job j5 → as before
      await as(p, 'u_tech2'); await open(p, 'j3', 'safety');
      await click(p, '#main #report', 300);
      await safe(p, () => { const f = document.querySelector('#overlays form'); f.desc.value = 'R39d: scorched cable near the gas line.'; f.querySelector('input[name=imm][value=no]').checked = true; });
      await clearToasts(p); await submit(p); await W(p, 2000); await closeAll(p);
      const w4 = await safe(p, async () => ({ rep: (S.hzreports || []).some(r => r.jobId === 'j3' && /R39d: scorched/.test(r.description || '')), gas: gasRules(jobById('j3')), own: jobGasOwn(jobById('j3')), srv: !!(await db.doc('jobs/j3').get()).data().gasRecords, field: fieldOk(userById('u_tech2'), jobById('j3')) }));
      await upd(p, 'j5', { technicianId: 'u_appr', supervisorId: 'u_super', supervisionType: 'direct', status: 'arrived' });
      await as(p, 'u_appr'); await open(p, 'j5', 'safety');
      await click(p, '#main #report', 300);
      await safe(p, () => { const f = document.querySelector('#overlays form'); f.desc.value = 'R39d: gas smell at the furnace.'; f.querySelector('input[name=imm][value=no]').checked = true; });
      await clearToasts(p); await submit(p); await W(p, 2000); await closeAll(p);
      const w4g = await safe(p, async () => ({ gas: gasRules(jobById('j5')), srv: (await db.doc('jobs/j5').get()).data().gasRecords === true, ban: true }));
      await open(p, 'j5', 'overview'); const w4b = await safe(p, () => !!document.querySelector('#main [data-hzrban]'));
      // a red tag on a non-gas job still turns gas rules on (jobGasOwn counts red tags)
      const w4r = await safe(p, () => { const j = Object.assign({}, jobById('j10')); const h0 = S.hazards; S.hazards = h0.concat([{ id: 'hzr39d', jobId: 'j10', status: 'open' }]); const r = jobGasOwn(j); S.hazards = h0; return r; });
      check(vn + ' W4: a hazard report on an electrical job does NOT switch gas rules on (no gasRecords mark, Sam keeps field work); on a gas job a report still sets the mark and shows the banner; a red tag on a non-gas job still turns them on',
        w4.rep && w4.gas === false && w4.own === false && w4.srv === false && w4.field === true && w4g.gas === true && w4g.srv === true && w4b === true && w4r === true, { w4, w4g, w4b, w4r });
      // S-c: the dispatcher (G3 for this test) reports on an electrical job in their scope; red tag start unchanged
      await userUpd(p, 'u_dispatch', { gasLicence: 'G3', tssaCertNumber: 'TEST-000200' }); await as(p, 'u_dispatch');
      const sc = await safe(p, () => ({ rep: g3Reporter(jobById('j3')), rep9: g3Reporter(jobById('j9')), any: rtStartAny(jobById('j3')) }));
      await userUpd(p, 'u_dispatch', { gasLicence: 'G2', tssaCertNumber: 'TEST-000200' }); await as(p, 'u_dispatch');
      const sc2 = await safe(p, () => ({ any: rtStartAny(jobById('j3')), rep: g3Reporter(jobById('j3')) }));
      await userUpd(p, 'u_dispatch', { gasLicence: 'none', tssaCertNumber: '' });
      check(vn + ' S-c: a G3 dispatcher may send a hazard report on non-gas jobs in their scope (electrical j3, carpentry j9); a G2 dispatcher still has no red-tag start there (unchanged)',
        sc.rep === true && sc.rep9 === true && sc.any === false && sc2.any === false, { sc, sc2 });
      // S-d: only this job's reports are read (a query by jobId when the database has one); other jobs' loaded reports stay as they are
      await as(p, 'u_tech1');
      const sd = await safe(p, async () => {
        const col0 = db.collection.bind(db), calls = [];
        S.hzreports = (S.hzreports || []).concat([{ id: 'stale_other', jobId: 'j3', description: 'stale copy' }]);
        db.collection = path => { const c = col0(path); if (path === 'hzreports') c.where = (f, op, v) => { calls.push([f, op, v]); return { get: async () => { const r = await col0(path).get(); return { docs: r.docs.filter(d => d.data()[f] === v) }; } }; }; return c; };
        const ok = await jobHzReportsFresh(jobById('j5'));
        db.collection = col0;
        const plain = await jobHzReportsFresh(jobById('j5'));
        return { ok, plain, calls, stale: S.hzreports.some(r => r.id === 'stale_other'), j5: S.hzreports.filter(r => r.jobId === 'j5').length };
      });
      const sdsrc = await safe(p, () => /jobHzReportsFresh\(j\)\)\) return; if \(!cancelLicOk/.test(cancelJobForm.toString()) && !/freshHzReports\(/.test(cancelJobForm.toString()));
      check(vn + ' S-d: the cancel save reads only this job\'s hazard reports (query where jobId == j5; without queries: filtered), other jobs\' loaded reports are not replaced',
        sd.ok === true && sd.plain === true && JSON.stringify(sd.calls) === '[["jobId","==","j5"]]' && sd.stale === true && sd.j5 >= 1 && sdsrc === true, { sd, sdsrc });
      // S-a: jobStarted
      await upd(p, 'j10', { status: 'assigned' }); await as(p, 'u_tech1');
      const sa0 = await safe(p, () => jobStarted(jobById('j10'))); // dispatcher note only
      await upd(p, 'j10', { status: 'arrived' }); await upd(p, 'j10', { status: 'en_route' }); // database-only change: no step, no time
      const sa0b = await safe(p, () => jobStarted(jobById('j10')));
      await as(p, 'u_tech1'); await safe(p, () => advanceJob(jobById('j10'))); await W(p, 800);
      const sa1a = await jd(p, 'j10');
      await safe(p, () => undoStatus(jobById('j10'), 'arrived', 'en_route')); await W(p, 800);
      const sa1 = await safe(p, async () => { const d = (await db.doc('jobs/j10').get()).data(); return { st: d.status, on: !!d.onSiteAt, started: jobStarted(jobById('j10')) }; });
      const sa2 = await safe(p, () => {
        const base = Object.assign({}, jobById('j5'), { status: 'en_route', onSiteAt: null, arrivedAt: null, paused: null, lastPause: null });
        const s = sub('j5'), keep = { notes: s.notes, media: s.media, help: s.help, events: s.events }, hz = S.hzreports;
        s.notes = []; s.media = []; s.help = []; s.events = []; S.hzreports = (S.hzreports || []).filter(r => r.jobId !== 'j5');
        const st = x => jobStarted(Object.assign({}, base, x || {}));
        const r = { none: st(), arrivedAt: st({ arrivedAt: new Date().toISOString() }) };
        s.events = [{ type: 'status', status: 'arrived', at: new Date().toISOString() }, { type: 'status', status: 'en_route', note: 'Undone (was On site)', at: new Date().toISOString() }]; r.oldStep = st(); s.events = [];
        s.events = [{ type: 'status', status: 'completion_review', at: new Date().toISOString() }]; r.reviewStep = st(); s.events = [];
        s.help = [{ id: 'h1', message: 'help', byId: 'u_appr', at: new Date().toISOString(), status: 'open' }]; r.help = st(); s.help = [];
        s.notes = [{ text: 'old note', at: new Date().toISOString() }]; r.noAuthor = st();
        s.notes = [{ text: 'office', byId: 'u_dispatch', at: new Date().toISOString() }]; r.office = st();
        s.notes = [{ text: 'sup on site', byId: 'u_super', at: new Date().toISOString() }]; r.supNamed = st(); r.supNotNamed = st({ supervisorId: null }); s.notes = [];
        r.pzOffice = st({ paused: { at: new Date().toISOString(), by: 'Priya Nandan', byId: 'u_super', reason: 'parts' } });
        r.pzOwner = st({ lastPause: { at: new Date().toISOString(), by: 'Dana', byId: 'u_owner', reason: 'parts' } });
        r.pzTech = st({ paused: { at: new Date().toISOString(), by: 'Alex Kim', byId: 'u_appr', reason: 'parts' } });
        r.pzUnknown = st({ lastPause: { at: new Date().toISOString(), by: 'Someone', reason: 'parts' } });
        Object.assign(s, keep); S.hzreports = hz; return r; });
      check(vn + ' S-a jobStarted: office note only = not started; On site then Undo = still started (onSiteAt kept on the server); older jobs: arrivedAt or an On site step in the timeline = started (a review step from a cancel is not); a help request, a note with no author, a note by the job\'s named supervisor = started; an office note = not; a pause by the office (or the named supervisor acting for a G3) = not started, by the technician or unknown = started',
        sa0 === false && sa0b === false && sa1a.status === 'arrived' && !!sa1a.onSiteAt && sa1.st === 'en_route' && sa1.on === true && sa1.started === true &&
        sa2.none === false && sa2.arrivedAt === true && sa2.oldStep === true && sa2.reviewStep === false && sa2.help === true && sa2.noAuthor === true && sa2.office === false &&
        sa2.supNamed === true && sa2.supNotNamed === false && sa2.pzOffice === false && sa2.pzOwner === false && sa2.pzTech === true && sa2.pzUnknown === true, { sa0, sa0b, sa1a: [sa1a.status, !!sa1a.onSiteAt], sa1, sa2 });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= D: office cancel — direct (unassigned / assigned not started) + "OK, received" =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      // unassigned gas job j6 — the dispatcher cancels it directly
      await as(p, 'u_dispatch'); await open(p, 'j6');
      const d0 = await safe(p, () => document.querySelector('#main [data-ocxbtn]')?.dataset.ocxbtn || null);
      await click(p, '#main [data-ocxbtn]', 300);
      await clearToasts(p); await submit(p); await W(p, 600); const d0e = await safe(p, () => !!document.querySelector('#overlays form') && (document.querySelector('#overlays .ferr, #overlays [aria-invalid=true]') ? 'err' : 'open'));
      await ocxFill(p, 'Customer called — duplicate booking.'); await clearToasts(p); await submit(p); await W(p, 1500);
      const d0d = await jd(p, 'j6'); const d0t = await toasts(p);
      await open(p, 'j6'); const d0p = await safe(p, () => ({ lock: document.querySelector('#main .lock')?.textContent || '', box: document.querySelector('#main [data-ocxdone]')?.textContent || '' }));
      const d0ev = (await evs(p, 'j6')).filter(e => /^ocx_/.test(e.id));
      check(vn + ' office cancel: an UNASSIGNED job — "Cancel job" (direct); empty reason refused; saved as canceled by the office and closed (completed, office:true, no technician); the page says "Canceled by the office"; one timeline line',
        d0 === 'direct' && d0e !== false && d0d.status === 'completed' && d0d.canceled && d0d.canceled?.office === true && d0d.canceled?.techId === null && d0d.canceled?.details === 'Customer called — duplicate booking.' &&
        /Canceled by the office/.test(d0p.lock) && /No technician was assigned/.test(d0p.box) && d0ev.length === 1, { d0, d0e, st: d0d.status, c: d0d.canceled, d0t, d0p, n: d0ev.length });
      // assigned, NOT started: Jordan's plumbing job j10 (only an office note) — canceled at once, Jordan told, confirms
      await upd(p, 'j10', { status: 'en_route' }); await as(p, 'u_dispatch'); await open(p, 'j10');
      const d1 = await safe(p, () => document.querySelector('#main [data-ocxbtn]')?.dataset.ocxbtn || null);
      await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, 'Customer fixed it himself.');
      await clearToasts(p); await submit(p); await W(p, 1500); const d1t = await toasts(p);
      const d1d = await jd(p, 'j10'); const op = d1d.canceled && d1d.canceled?.op; const n1 = await nd(p, 'ocx_j10_' + op);
      await open(p, 'j10'); const d1o = await q(p, '#main [data-ocxwait]'); const d1h = await home(p);
      const d1pill = await safe(p, () => creqPill(jobById('j10')));
      await as(p, 'u_tech1'); const d1th = await home(p); await open(p, 'j10');
      const d1tb = await safe(p, () => ({ ok: !!document.querySelector('#main [data-ocxok]'), box: document.querySelector('#main [data-ocxask]')?.textContent || '' }));
      await clearToasts(p); await click(p, '#main [data-ocxok]', 400); await click(p, '[data-yes]', 1500); const d1at = await toasts(p);
      const d1a = await jd(p, 'j10'); const n1a = await nd(p, 'ocxack_j10_' + op);
      await open(p, 'j10'); const d1ta = await q(p, '#main [data-ocxacked]'); const d1th2 = await home(p);
      await clearToasts(p); await safe(p, () => { ocxConfirm(jobById('j10')); }); await W(p, 300); await click(p, '[data-yes]', 1000); const d1re = await toasts(p); const d1a2 = await jd(p, 'j10');
      await as(p, 'u_dispatch'); await open(p, 'j10'); const d1oa = await q(p, '#main [data-ocxacked]'); const d1h2 = await home(p);
      const privacy = n1 && !/Lin|Maple|Street|St\b|Ave|Rd\b/i.test(n1.message.replace(/Sample St|Example Ave|Placeholder Rd/g, '')) && /JOB-1010/.test(n1.message);
      // R39e (owner answer after review R39d): NOT closed at once — waiting for the technician's confirmation
      check(vn + ' office cancel: an assigned job NOT started (En route, office note only) — canceled but NOT closed (status stays En route, state awaiting_tech); Jordan gets a notice (fixed id ocx_<job>_<op>, toUser) with the ref, time, office name and reason only; the office sees "waiting for the technician\'s confirmation" (job, Home, pill)',
        d1 === 'direct' && d1d.status === 'en_route' && d1d.canceled?.office === true && d1d.canceled?.state === 'awaiting_tech' && d1d.canceled?.techId === 'u_tech1' && d1d.canceled?.status === 'en_route' && d1d.canceled?.ack === null && !!n1 && n1.toUser === 'u_tech1' && privacy &&
        /waiting for the technician's confirmation/.test(d1o || '') && d1h.some(x => /JOB-1010: canceled — waiting for/.test(x)) && /Cancel not confirmed/.test(d1pill), { d1, st: d1d.status, c: d1d.canceled, n1, d1o, d1h, d1pill, d1t });
      check(vn + ' office cancel: Jordan sees the card on Home and the job ("OK, I did not work on it"), confirms → closed now, ack saved {by, at, noWork}; the office is told (fixed id) and sees "Technician confirmed at …"; a second confirm changes nothing',
        d1th.some(x => /JOB-1010: canceled by the office — confirm/.test(x)) && d1tb.ok === true && /Customer fixed it himself/.test(d1tb.box) && d1a.status === 'completed' && d1a.canceled?.state === 'closed' && d1a.canceled?.ack && d1a.canceled?.ack.byId === 'u_tech1' && d1a.canceled?.ack.noWork === true && !!n1a && n1a.toRole === 'office' &&
        /You confirmed/.test(d1ta || '') && !d1th2.some(x => /JOB-1010: canceled by the office/.test(x)) && d1a2.canceled?.ack.at === d1a.canceled?.ack.at && /Technician confirmed/.test(d1oa || '') && !d1h2.some(x => /JOB-1010: canceled — waiting/.test(x)),
        { d1th, d1tb, ack: d1a.canceled?.ack, n1a: !!n1a, d1ta, d1re, d1oa });
      // race: the form is open (not started), the technician taps On site on another device → refused, nothing saved
      await upd(p, 'j5', { technicianId: 'u_tech1', supervisorId: null, status: 'en_route', canceled: null, tasks: [] });
      await as(p, 'u_super'); await open(p, 'j5');
      const r0 = await safe(p, () => document.querySelector('#main [data-ocxbtn]')?.dataset.ocxbtn || null);
      await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, 'Customer canceled.');
      await safe(p, async () => { await db.doc('jobs/j5').update({ status: 'arrived', onSiteAt: new Date().toISOString() }); });
      await clearToasts(p); await submit(p); await W(p, 1500); const r0t = await toasts(p); const r0d = await jd(p, 'j5'); await closeAll(p);
      // technicians / accountant never see the office cancel
      await as(p, 'u_tech1'); await open(p, 'j5'); const r1 = await safe(p, () => ({ btn: !!document.querySelector('#main [data-ocxbtn]'), can: ocxCan(jobById('j5')) }));
      await as(p, 'u_acct'); const r2 = await safe(p, () => ocxCan(jobById('j3')));
      check(vn + ' office cancel race: the job is started on another device while the office form is open → refused ("has started"), nothing saved; technicians and the accountant never get the office cancel',
        r0 === 'direct' && /has started since you opened this form/.test(r0t) && !r0d.canceled && r0d.status === 'arrived' && r1.btn === false && r1.can === false && r2 === false, { r0, r0t, r0d: [!!r0d.canceled, r0d.status], r1, r2 });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= E: office cancel REQUEST on a started job — Jordan (G2) rejects, then accepts =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await as(p, 'u_dispatch'); await open(p, 'j2');
      const e0 = await safe(p, () => document.querySelector('#main [data-ocxbtn]')?.dataset.ocxbtn || null);
      await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, 'Customer wants to stop the install.');
      await clearToasts(p); await submit(p); await W(p, 1500); const e0t = await toasts(p);
      const e0d = await jd(p, 'j2'); const op1 = e0d.cancelReq && e0d.cancelReq?.op; const n0 = await nd(p, 'creq_j2_' + op1);
      await open(p, 'j2'); const e0w = await safe(p, () => ({ wait: document.querySelector('#main [data-creqwait]')?.textContent || '', late: !!document.querySelector('#main [data-creqlate]'), btn: !!document.querySelector('#main [data-ocxbtn]') }));
      // a second request while one is open: not offered; forced form refused
      const e0f = await safe(p, () => ocxCan(jobById('j2')));
      // 31 minutes later: reminder (job, Home, pill) — never canceled by itself
      await upd(p, 'j2', { cancelReq: Object.assign({}, e0d.cancelReq, { at: ago(31) }) }); await as(p, 'u_dispatch'); await open(p, 'j2');
      const e1 = await safe(p, () => ({ late: document.querySelector('#main [data-creqlate]')?.textContent || '', pill: creqPill(jobById('j2')) })); const e1h = await home(p); const e1d = await jd(p, 'j2');
      check(vn + ' cancel request: on a STARTED job the office gets "Ask the technician to cancel"; the request is stored (open, op, by, reason), the job stays Working; Jordan gets a notice (fixed id creq_<job>_<op>); the office sees "waiting for technician"; no second request while one is open',
        e0 === 'request' && e0d.status === 'working' && !e0d.canceled && e0d.cancelReq && e0d.cancelReq?.status === 'open' && e0d.cancelReq?.byId === 'u_dispatch' && e0d.cancelReq?.techId === 'u_tech1' && !!n0 && n0.toUser === 'u_tech1' && /JOB-1002/.test(n0.message) &&
        /Cancel requested — waiting for technician/.test(e0w.wait) && e0w.late === false && e0w.btn === false && e0f === false, { e0, e0d: [e0d.status, e0d.cancelReq], n0, e0w, e0f, e0t });
      check(vn + ' cancel request: after 30 minutes with no answer the office sees "No answer for 30 min — phone the technician" (job, Home, pill); the job is NOT canceled',
        /No answer for 30 min — phone the technician/.test(e1.late) && /No answer 30 min/.test(e1.pill) && e1h.some(x => /JOB-1002: no answer for 30 min — phone the technician/.test(x)) && e1d.status === 'working' && !e1d.canceled && e1d.cancelReq?.status === 'open', { e1, e1h: e1h.filter(x => /JOB-1002/.test(x)), st: e1d.status });
      // Jordan: Home card + Accept / Reject; Reject with an empty reason refused, then with a reason
      await as(p, 'u_tech1'); const e2h = await home(p); await open(p, 'j2');
      const e2 = await safe(p, () => ({ ask: document.querySelector('#main [data-creqask]')?.textContent || '', acc: !!document.querySelector('#main [data-creqaccept]'), rej: !!document.querySelector('#main [data-creqreject]') }));
      await click(p, '#main [data-creqreject]', 300); await clearToasts(p); await submit(p); await W(p, 600);
      const e2e = (await jd(p, 'j2')).cancelReq?.status;
      await ocxFill(p, 'Gas leak found — I cannot leave the site.'); await clearToasts(p); await submit(p); await W(p, 1500); const e2t = await toasts(p);
      const e2d = await jd(p, 'j2'); const nr = await nd(p, 'creqrej_j2_' + op1);
      await as(p, 'u_dispatch'); await open(p, 'j2');
      const e3 = await safe(p, () => ({ rej: document.querySelector('#main [data-creqrejected]')?.textContent || '', btn: document.querySelector('#main [data-ocxbtn]')?.textContent || '' })); const e3h = await home(p);
      check(vn + ' cancel request: Jordan (G2 + number) sees it on Home and the job with Accept / Reject; Reject needs a reason; rejected → job stays open (Working), reason stored, the office is told (fixed id) and sees the reason, may send a new request',
        e2h.some(x => /JOB-1002: the office asks to cancel/.test(x)) && /Customer wants to stop the install/.test(e2.ask) && e2.acc && e2.rej && e2e === 'open' && e2d.status === 'working' && !e2d.canceled && e2d.cancelReq?.status === 'rejected' &&
        e2d.cancelReq?.answer?.reason === 'Gas leak found — I cannot leave the site.' && e2d.cancelReq?.answer?.byId === 'u_tech1' && !!nr && nr.toRole === 'office' && /Gas leak found/.test(e3.rej) && /Send a new cancel request/.test(e3.btn) && e3h.some(x => /JOB-1002: cancel request rejected/.test(x)),
        { e2h: e2h.filter(x => /JOB-1002/.test(x)), e2, e2e, e2d: [e2d.status, e2d.cancelReq], nr: !!nr, e3, e2t });
      // new request; a stale reject (the request answered on another device) is refused; then Jordan accepts through the cancel form
      await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, 'Customer insists — please stop.'); await clearToasts(p); await submit(p); await W(p, 1500);
      const e4d = await jd(p, 'j2'); const op2 = e4d.cancelReq?.op;
      await as(p, 'u_tech1'); await open(p, 'j2');
      await click(p, '#main [data-creqreject]', 300); await ocxFill(p, 'stale');
      await safe(p, async () => { const d = (await db.doc('jobs/j2').get()).data(); await db.doc('jobs/j2').update({ cancelReq: Object.assign({}, d.cancelReq, { status: 'rejected', answer: { by: 'Other', byId: 'u_super', at: new Date().toISOString(), reason: 'x' } }) }); });
      await clearToasts(p); await submit(p); await W(p, 1500); const e5t = await toasts(p); const e5d = await jd(p, 'j2'); await closeAll(p);
      await upd(p, 'j2', { cancelReq: e4d.cancelReq }); await as(p, 'u_tech1'); await open(p, 'j2');
      await click(p, '#main [data-creqaccept]', 400);
      const e6f = await safe(p, () => !!document.querySelector('#overlays [data-creqacc]'));
      const e6fill = await fillCx(p, 'partial', 'off'); await clearToasts(p); await submit(p); await W(p, 2000); const e6t = await toasts(p);
      const e6d = await jd(p, 'j2'); const na = await nd(p, 'creqacc_j2_' + op2);
      check(vn + ' cancel request: a new request keeps the old one in history; a Reject after the request was answered on another device is refused (nothing changed); Accept opens the normal cancel form (site state "left OFF" recorded) → today\'s flow (to review), request marked accepted, the office told',
        e4d.cancelReq?.status === 'open' && op2 !== op1 && (e4d.cancelReqHist || []).length === 1 && e4d.cancelReqHist[0].status === 'rejected' && /already answered or withdrawn/.test(e5t) && e5d.cancelReq?.answer?.byId === 'u_super' &&
        e6f === true && e6fill === 'ok' && e6d.status === 'completion_review' && e6d.canceled && e6d.canceled?.leave?.kind === 'partial' && e6d.canceled?.leave?.state === 'off' && !!e6d.canceled?.leftOff && e6d.cancelReq?.status === 'accepted' && e6d.cancelReq?.answer?.byId === 'u_tech1' && !!na,
        { op1, op2, hist: (e4d.cancelReqHist || []).length, e5t, e6f, e6fill, e6d: [e6d.status, e6d.canceled && e6d.canceled?.leave, e6d.cancelReq && e6d.cancelReq?.status], na: !!na, e6t });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= F: G3 assignee on a started gas job; a non-gas started job =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await upd(p, 'j5', { technicianId: 'u_appr', supervisorId: 'u_super', supervisionType: 'direct', status: 'arrived', tasks: [] });
      await as(p, 'u_owner'); await open(p, 'j5');
      await click(p, '#main [data-ocxbtn]', 300); const f0m = await safe(p, () => document.querySelector('#overlays form')?.dataset.ocx);
      await ocxFill(p, 'Wrong address booked.'); await clearToasts(p); await submit(p); await W(p, 1500);
      const f0d = await jd(p, 'j5'); const fop = f0d.cancelReq && f0d.cancelReq?.op;
      const nT = await nd(p, 'creq_j5_' + fop), nS = await nd(p, 'creq_j5_' + fop + '_sup_u_super'); // R39f S1: per-person id
      await as(p, 'u_appr'); const f1h = await home(p); await open(p, 'j5');
      const f1 = await safe(p, () => ({ ask: !!document.querySelector('#main [data-creqask]'), acc: !!document.querySelector('#main [data-creqaccept]'), rej: !!document.querySelector('#main [data-creqreject]'), who: document.querySelector('#main [data-creqwho]')?.textContent || '', ans: creqAnswerer(jobById('j5')) }));
      await safe(p, () => creqRejectForm(jobById('j5'))); await W(p, 300); const f1r = await safe(p, () => !!document.querySelector('#overlays form'));
      await safe(p, () => cancelJobForm(jobById('j5'), false, jobById('j5').cancelReq?.op)); await W(p, 300); const f1a = await safe(p, () => !!document.querySelector('#overlays form')); await closeAll(p);
      await as(p, 'u_super'); const f2h = await home(p); await open(p, 'j5');
      const f2 = await safe(p, () => ({ acc: !!document.querySelector('#main [data-creqaccept]'), rej: !!document.querySelector('#main [data-creqreject]') }));
      await click(p, '#main [data-creqaccept]', 400); const f2fill = await fillCx(p, 'none');
      // R39e (owner answer): Accept on a STARTED gas job always records the site state — also with "Did not touch"
      await safe(p, () => { const f = document.querySelector('#overlays form'); const s = f.querySelector('input[name=st][value=safe]'); s.checked = true; s.dispatchEvent(new Event('change', { bubbles: true })); });
      await clearToasts(p); await submit(p); await W(p, 2000); const f2t = await toasts(p);
      const f2d = await jd(p, 'j5');
      check(vn + ' G3 on a started gas job: the owner\'s request goes to Alex AND his named G2 supervisor (two fixed-id notices); Alex sees it but cannot answer alone (no Accept / Reject, told who answers; forced forms do not open); Priya (named G2 supervisor) accepts: records "did not touch" + her statement → to review, request accepted by her',
        f0m === 'request' && !!nT && nT.toUser === 'u_appr' && !!nS && nS.toUser === 'u_super' && f1h.some(x => /JOB-1005: the office asks to cancel.*a G2 or G1 must answer/.test(x)) &&
        f1.ask === true && f1.acc === false && f1.rej === false && /G3 cannot answer this alone/.test(f1.who) && /Priya Nandan/.test(f1.who) && f1.ans === false && f1r === false && f1a === false &&
        f2h.some(x => /JOB-1005: the office asks to cancel/.test(x)) && f2.acc && f2.rej && f2fill === 'ok' && f2d.status === 'completion_review' && f2d.canceled && f2d.canceled?.byId === 'u_super' && !!f2d.canceled?.noWork && f2d.canceled?.leave?.state === 'safe' && f2d.cancelReq?.status === 'accepted' && f2d.cancelReq?.answer?.byId === 'u_super',
        { f0m, nT: !!nT, nS: !!nS, f1h: f1h.filter(x => /JOB-1005/.test(x)), f1, f1r, f1a, f2, f2fill, f2d: [f2d.status, f2d.canceled && f2d.canceled?.byId, f2d.cancelReq && f2d.cancelReq?.status], f2t });
      // the requester can never answer their own request (Priya sends one on j2 — she is not Jordan's named supervisor anyway)
      // non-gas started job: Sam (G3, electrical j3 Working) accepts or rejects himself
      await upd(p, 'j3', { status: 'working' }); await as(p, 'u_dispatch'); await open(p, 'j3');
      const g0 = await safe(p, () => document.querySelector('#main [data-ocxbtn]')?.dataset.ocxbtn || null);
      await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, 'Panel replaced by another contractor.'); await clearToasts(p); await submit(p); await W(p, 1500);
      const g0d = await jd(p, 'j3');
      await as(p, 'u_tech2'); await open(p, 'j3');
      const g1 = await safe(p, () => ({ acc: !!document.querySelector('#main [data-creqaccept]'), rej: !!document.querySelector('#main [data-creqreject]') }));
      await click(p, '#main [data-creqaccept]', 400); const g1fill = await fillCx(p, 'partial', 'safe'); await clearToasts(p); await submit(p); await W(p, 2000);
      const g1d = await jd(p, 'j3');
      check(vn + ' non-gas started job (electrical, Working): the dispatcher sends a request; Sam (G3, the assigned technician) may Accept or Reject himself; Accept = the normal cancel form ("partly — left safe" allowed on a non-gas job) → to review, request accepted',
        g0 === 'request' && g0d.cancelReq?.status === 'open' && g1.acc && g1.rej && g1fill === 'ok' && g1d.status === 'completion_review' && g1d.canceled?.leave?.kind === 'partial' && g1d.cancelReq?.status === 'accepted', { g0, g1, g1fill, g1d: [g1d.status, g1d.canceled && g1d.canceled?.leave, g1d.cancelReq && g1d.cancelReq?.status] });
      // the requester can't answer: a supervisor who is also the job's named supervisor sends the request → no Accept for her
      await upd(p, 'j2', { status: 'working', canceled: null, cancelReq: null, supervisorId: 'u_super' }); await as(p, 'u_super'); await open(p, 'j2');
      await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, 'Test self.'); await clearToasts(p); await submit(p); await W(p, 1500);
      await open(p, 'j2'); const s1 = await safe(p, () => ({ ans: creqAnswerer(jobById('j2')), acc: !!document.querySelector('#main [data-creqaccept]'), wait: !!document.querySelector('#main [data-creqwait]') }));
      check(vn + ' the person who sent the request never answers it (Priya, named supervisor of j2, sent it: she sees "waiting", no Accept)', s1.ans === false && s1.acc === false && s1.wait === true, s1);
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
