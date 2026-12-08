// r39: R39 TSSA certificate number required for gas technicians, credential type field, Pause follow-ups S1–S5 (review PZ5).
// Phone (390x844) + desktop (1280x800).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const DAY = 864e5;
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 300) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 250); };
const jobDoc = (p, id) => safe(p, async i => { const s = await db.doc('jobs/' + i).get(); return s.exists ? s.data() : null; }, id);
const userDoc = (p, id) => safe(p, async i => { const s = await db.doc('users/' + i).get(); return s.exists ? s.data() : null; }, id);
const events = (p, id) => safe(p, async i => (await db.collection('jobs/' + i + '/events').get()).docs.map(d => Object.assign({ id: d.id }, d.data())), id);
const notifs = p => safe(p, async () => (await db.collection('notifications').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));
const upd = (p, id, data) => safe(p, async ([i, d]) => { await db.doc('jobs/' + i).update(d); await loadAll(); render(); }, [id, data]);
const toasts = p => safe(p, () => [...document.querySelectorAll('.toast, [class*=toast]')].map(t => t.textContent.trim()).filter(Boolean).join(' | '));
const clearToasts = p => safe(p, () => document.querySelectorAll('.toast').forEach(t => t.remove()));
const open = async (p, id, tab) => { await safe(p, ([i, t]) => openJob(i, t), [id, tab || 'overview']); await W(p, 500); };
const closeAll = p => safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
const rules = (p, r) => safe(p, async x => { await db.doc('app/config').update({ companyRules: Object.assign({}, S.config.companyRules || {}, x) }); await loadAll(); render(); }, r);
const userUpd = (p, id, d) => safe(p, async ([i, x]) => { await db.doc('users/' + i).update(x); await loadAll(); render(); }, [id, d]);
const noTssa = (p, id) => userUpd(p, id, { tssaCertNumber: '' });
const mkUser = (p, id, data, teams) => safe(p, async ([i, d, tms]) => {
  await db.doc('users/' + i).set(Object.assign({ name: 'Mia Grant', role: 'technician', trade: 'hvac', gasLicence: 'G2', tssaCertNumber: 'TEST-000199', address: '1 Test Rd, London, ON', credentials: [{ name: 'G2 Gas Technician', number: 'TEST-000199', expires: new Date(Date.now() + 400 * 864e5).toISOString(), type: 'gas' }], active: true }, d));
  for (const t of (await db.collection('teams').get()).docs) { const x = t.data(); const has = (x.memberIds || []).includes(i), want = tms.includes(t.id);
    if (has && !want) await db.doc('teams/' + t.id).update({ memberIds: x.memberIds.filter(m => m !== i) });
    if (!has && want) await db.doc('teams/' + t.id).update({ memberIds: (x.memberIds || []).concat(i) }); }
  await loadAll(); render(); }, [id, data, teams]);
async function pauseUI(p, reason, note, site) {
  await p.click('[data-pause]'); await W(p, 300);
  if (reason) await p.check(`#overlays input[name=pr][value=${reason}]`);
  if (note) await p.fill('#overlays textarea[name=pn]', note);
  if (site) await p.check(`#overlays input[name=ps][value=${site}]`);
  await p.click('#overlays [data-pzsave]'); await W(p, 1200);
}
const useTx = p => safe(p, () => { window.__late = 0;
  const mkT = ops => ({ get: r => r.get(), update: (r, d) => { ops.push(() => r.update(d)); }, set: (r, d) => { ops.push(() => r.set(d)); } });
  db.runTransaction = async fn => { const ops = []; const out = await fn(mkT(ops));
    if (window.__late > 0) { window.__late--; setTimeout(async () => { for (const o of ops) await o(); }, 300); await new Promise(r => setTimeout(r, 2500)); return out; }
    for (const o of ops) await o(); return out; }; });
const fwdBlk = (p, job, tech) => safe(p, ([j, t]) => { const c = schedCheck(checkInput(jobById(j), { techId: t }), { forward: true }); return c.blocks; }, [job, tech]);
const offWarn = (p, job, tech) => safe(p, ([j, t]) => schedCheck(checkInput(jobById(j), { techId: t })), [job, tech]);
const TS = /TSSA certificate number/;

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const errsAll = [];
    // ======================= A: R39 gates =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await useTx(p); await rules(p, { crossTeam: 'dispatchers' });
      // A0 the one helper
      const h0 = await safe(p, () => [tssaOk({ gasLicence: 'none', tssaCertNumber: '' }), tssaOk({ gasLicence: 'G3', tssaCertNumber: '' }), tssaOk({ gasLicence: 'G2', tssaCertNumber: '   ' }), tssaOk({ gasLicence: 'G1', tssaCertNumber: ' x ' }), tssaOk(null), tssaOk({ gasLicence: 'G2' })]);
      check(vn + ' A0 tssaOk: no gas licence = ok; G3 / G2 without a number (or spaces only) = not ok; any text = ok (no format check)', JSON.stringify(h0) === '[true,false,false,true,false,false]', h0);
      // A1 banner: self (technician — ask the owner), owner self (Open Team), office list; team list pill
      await noTssa(p, 'u_tech1');
      await as(p, 'u_tech1'); const b1 = await safe(p, () => { const x = document.querySelector('#banner [data-tssaban=self]'); return x ? { t: x.textContent, go: !!x.querySelector('[data-tssago]') } : null; });
      await as(p, 'u_dispatch'); const b2 = await safe(p, () => ({ self: !!document.querySelector('#banner [data-tssaban=self]'), off: document.querySelector('#banner [data-tssaban=office]')?.textContent || '' }));
      await as(p, 'u_owner'); const b3 = await safe(p, () => ({ off: document.querySelector('#banner [data-tssaban=office]')?.textContent || '', self: !!document.querySelector('#banner [data-tssaban=self]') }));
      await safe(p, () => document.querySelector('#banner [data-tssago]').click()); await W(p, 400);
      const b4 = await safe(p, () => ({ tab: S.view.tab, pills: [...document.querySelectorAll('[data-notssa]')].map(x => x.closest('.card').querySelector('b').textContent) }));
      await noTssa(p, 'u_owner'); await as(p, 'u_owner'); const b5 = await safe(p, () => { const x = document.querySelector('#banner [data-tssaban=self]'); return x ? { t: x.textContent, go: !!x.querySelector('[data-tssago]') } : null; });
      await userUpd(p, 'u_owner', { tssaCertNumber: 'TEST-000101' });
      await as(p, 'u_acct'); const b6 = await safe(p, () => !!document.querySelector('#banner [data-tssaban]'));
      check(vn + ' A1 banner: Jordan (G2, no number) sees "Add your TSSA certificate number" + ask the owner; the dispatcher (no licence) has no self banner but sees who is missing it; the owner sees the list with "Open Team" → Team, where Jordan\'s card has the red pill; an owner without a number sees "Team → your card"; the accountant sees none',
        b1 && /Add your TSSA certificate number/.test(b1.t) && /Ask the owner/.test(b1.t) && !b1.go && b2.self === false && /Jordan Cole/.test(b2.off) && /Jordan Cole/.test(b3.off) && !b3.self && b4.tab === 'users' && JSON.stringify(b4.pills) === '["Jordan Cole"]' && b5 && /your card/.test(b5.t) && b5.go && b6 === false,
        { b1, b2, b3, b4, b5, b6 });
      // A2 assign check (schedCheck — office assign, calendar, job form, Forward all use it)
      const a2 = await safe(p, () => { const blk = (j, t, x) => schedCheck(checkInput(Object.assign({}, jobById(j), x || {}), { techId: t })).blocks;
        return { gas: blk('j2', 'u_tech1'), plumb: blk('j10', 'u_tech1'), carp: blk('j9', 'u_handy'), cal: schedCheck({ techId: 'u_tech1', start: new Date(Date.now() + 3 * 864e5).toISOString(), dur: 60, trade: 'hvac', need: 'G3', fromTechId: null }).blocks, lbl: techOptLabel(userById('u_tech1')) }; });
      await noTssa(p, 'u_super');
      const a2s = await safe(p, () => schedCheck(checkInput(jobById('j4'))).blocks);
      await userUpd(p, 'u_super', { tssaCertNumber: 'TEST-000123' }); await userUpd(p, 'u_tech1', { tssaCertNumber: 'TEST-000145' });
      const a2b = await safe(p, () => ({ gas: schedCheck(checkInput(jobById('j2'), { techId: 'u_tech1' })).blocks, sup: schedCheck(checkInput(jobById('j4'))).blocks }));
      check(vn + ' A2 assign: a gas job to Jordan without a number is BLOCKED ("No TSSA number"), also on the calendar (new slot); his plumbing job and a no-licence carpentry job are not; the picker label says so; a named supervisor without a number is blocked on a gas job ("Supervisor needed"); with the numbers back: no such block',
        a2.gas.some(m => /^No TSSA number: Jordan Cole/.test(m)) && a2.cal.some(m => /^No TSSA number/.test(m)) && !a2.plumb.some(m => /TSSA/.test(m)) && !a2.carp.some(m => /TSSA/.test(m)) && /no TSSA number/.test(a2.lbl) &&
        a2s.some(m => /^Supervisor needed: Priya Nandan has no TSSA/.test(m)) && !a2b.gas.some(m => /TSSA/.test(m)) && !a2b.sup.some(m => /TSSA/.test(m)), { a2, a2s, a2b });
      // A3 office assign through the job form: the block is shown and the save refused
      await noTssa(p, 'u_tech1'); await as(p, 'u_dispatch');
      await safe(p, () => openJobForm(jobById('j6'))); await W(p, 400);
      await safe(p, () => { const f = document.querySelector('#overlays form'); f.technicianId.value = 'u_tech1'; f.technicianId.dispatchEvent(new Event('change', { bubbles: true })); }); await W(p, 300);
      const a3w = await safe(p, () => document.querySelector('#overlays #warn')?.textContent || '');
      await clearToasts(p); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1500);
      const a3d = await jobDoc(p, 'j6'); const a3t = await toasts(p); await closeAll(p);
      check(vn + ' A3 office assign (job form): the TSSA block shows and the job is NOT assigned to Jordan', /No TSSA number/.test(a3w) && a3d.technicianId !== 'u_tech1', { a3w: a3w.slice(0, 200), tech: a3d.technicianId, a3t });
      // A4 Forward: a colleague without a number is greyed with the reason; with a number they can be chosen
      await userUpd(p, 'u_tech1', { tssaCertNumber: 'TEST-000145' }); await mkUser(p, 'u_tech3', { tssaCertNumber: '' }, ['t_north']);
      await as(p, 'u_tech1'); await open(p, 'j2'); await pauseUI(p, 'parts', 'R39 fwd.', 'safe');
      await p.click('[data-forward]'); await W(p, 300);
      const a4 = await safe(p, () => { const x = document.querySelector('#overlays [data-fwd=u_tech3]'); return x ? { dis: x.getAttribute('aria-disabled'), why: x.querySelector('[data-why]')?.textContent || '' } : null; });
      await closeAll(p); await userUpd(p, 'u_tech3', { tssaCertNumber: 'T-3' }); await as(p, 'u_tech1'); await open(p, 'j2');
      await p.click('[data-forward]'); await W(p, 300);
      const a4b = await safe(p, () => { const x = document.querySelector('#overlays [data-fwd=u_tech3]'); return x ? x.getAttribute('aria-disabled') : 'none'; });
      await closeAll(p);
      check(vn + ' A4 Forward: Mia (G2, no number) is greyed "Not possible: No TSSA number…"; with a number she can be chosen', a4 && a4.dis === 'true' && /No TSSA number/.test(a4.why) && a4b === null, { a4, a4b });
      // A5 red tag (G2 without a number): no red tag, the job page says why; the save gate message is the TSSA one
      await noTssa(p, 'u_tech1'); await as(p, 'u_tech1'); await open(p, 'j2', 'safety');
      const a5 = await safe(p, () => ({ can: can.redTag(), any: rtStartAny(jobById('j2')), add: document.querySelector('#main #add')?.disabled ?? 'none', rep: !!document.querySelector('#main #report'), msg: [...document.querySelectorAll('#main .callout')].map(x => x.textContent).join(' '), rmsg: rtRoleMsg('x'), stmt: stmtLicOk(jobById('j2')) }));
      await userUpd(p, 'u_tech1', { tssaCertNumber: 'TEST-000145' }); await as(p, 'u_tech1');
      const a5b = await safe(p, () => ({ can: can.redTag(), rmsg: rtRoleMsg('x'), stmt: stmtLicOk(jobById('j2')) }));
      // R39b: (a)/(b) — no red tag button at all now (no field work); the hazard report button shows instead, with the TSSA reason.
      check(vn + ' A5 red tag / on-site statements: Jordan without a number — can.redTag false, no red tag button but "Report hazard" with the TSSA reason, the gate message is the TSSA one, statements locked; with the number all allowed again',
        a5.can === false && a5.any === false && a5.add === 'none' && a5.rep === true && TS.test(a5.msg) && TS.test(a5.rmsg) && a5.stmt === false && a5b.can === true && a5b.rmsg === 'x' && a5b.stmt === true, { a5, a5b });
      // A6 hazard report (G3 without a number): not offered, and a forced send is refused (form stays open, nothing saved)
      await closeAll(p); await noTssa(p, 'u_appr'); await as(p, 'u_appr');
      const n0 = await safe(p, async () => (await db.collection('hzreports').get()).docs.length);
      const a6 = await safe(p, () => g3Reporter(jobById('j4')));
      await safe(p, () => hazardReportForm(jobById('j4'))); await W(p, 300);
      await p.fill('#overlays textarea[name=desc]', 'Smell of gas near the meter.'); await p.check('#overlays input[name=imm][value=no]');
      await clearToasts(p); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1500);
      const a6t = await toasts(p); const n1 = await safe(p, async () => (await db.collection('hzreports').get()).docs.length); const a6o = await safe(p, () => !!document.querySelector('#overlays textarea[name=desc]'));
      await safe(p, () => { document.querySelectorAll('#overlays > *').forEach(x => { x._keep = false; }); }); await closeAll(p);
      await userUpd(p, 'u_appr', { tssaCertNumber: 'TEST-000178' }); await as(p, 'u_appr');
      const a6b = await safe(p, () => g3Reporter(jobById('j4')));
      await safe(p, () => hazardReportForm(jobById('j4'))); await W(p, 300);
      await p.fill('#overlays textarea[name=desc]', 'Smell of gas near the meter.'); await p.check('#overlays input[name=imm][value=no]');
      await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 2000);
      const n2 = await safe(p, async () => (await db.collection('hzreports').get()).docs.length);
      await safe(p, () => { document.querySelectorAll('#overlays > *').forEach(x => { x._keep = false; }); }); await closeAll(p);
      // R39b (b): a hazard report is NEVER blocked by the TSSA rule — the old expectation (refused) is reversed.
      check(vn + ' A6 hazard report: Alex (G3, no number) — offered (g3Reporter true) and sent (the form closes); with the number it is offered and sent too',
        a6 === true && !TS.test(a6t) && n1 === n0 + 1 && a6o === false && a6b === true && n2 === n0 + 2, { a6, a6t, n0, n1, n2, a6o, a6b });
      // A7 red tag removal
      await noTssa(p, 'u_super'); await as(p, 'u_super');
      const a7 = await safe(p, () => { const hz = S.hazards.find(x => tagOpen(x)); return hz ? { why: clearRule(hz).why, can: can.redTag() } : null; });
      await userUpd(p, 'u_super', { tssaCertNumber: 'TEST-000123' }); await as(p, 'u_super');
      const a7b = await safe(p, () => { const hz = S.hazards.find(x => tagOpen(x)); return clearRule(hz).why; });
      check(vn + ' A7 red tag removal: Priya (G2, no number) — refused with the TSSA reason; with the number not for that reason', a7 && TS.test(a7.why) && a7.can === false && !TS.test(a7b), { a7, a7b });
      // A8 approval on a gas job; A9 Resume (office) and the Pause site state
      await upd(p, 'j2', { paused: null, status: 'completion_review', forwarded: null, technicianId: 'u_tech1' });
      await noTssa(p, 'u_super'); await as(p, 'u_super');
      const a8 = await safe(p, () => can.approve(jobById('j2')));
      await clearToasts(p); await safe(p, () => approveJob(jobById('j2'))); await W(p, 1500);
      const a8t = await toasts(p); const a8d = await jobDoc(p, 'j2');
      await userUpd(p, 'u_owner', { gasLicence: 'none', tssaCertNumber: '' }); await as(p, 'u_owner');
      const a8o = await safe(p, () => ({ ap: can.approve(jobById('j2')), ban: !!document.querySelector('#banner [data-tssaban=self]') }));
      await userUpd(p, 'u_owner', { gasLicence: 'G1', tssaCertNumber: 'TEST-000101' });
      await userUpd(p, 'u_super', { tssaCertNumber: 'TEST-000123' }); await as(p, 'u_super');
      const a8b = await safe(p, () => can.approve(jobById('j2')));
      // R39b decision 4: approving a gas job needs G2+ AND a number for everyone — an owner with no gas licence is now refused.
      check(vn + ' A8 approval of a gas job: Priya (supervisor, G2, no number) — no Approve, a forced approve is refused with the TSSA reason (still in review); an owner with NO gas licence may not approve it either (no self-banner); with the number Priya may approve',
        a8 === false && TS.test(a8t) && a8d.status === 'completion_review' && a8o.ap === false && a8o.ban === false && a8b === true, { a8, a8t, st: a8d.status, a8o, a8b });
      await upd(p, 'j2', { status: 'working' });
      await noTssa(p, 'u_tech1'); await as(p, 'u_tech1'); await open(p, 'j2');
      const a9 = await safe(p, () => ({ pz: canPause(jobById('j2')), site: pzSiteOk(jobById('j2')), site10: pzSiteOk(jobById('j10')) }));
      // R39b (a): Jordan without a number does no field work on a gas job — the Pause button is disabled with the TSSA reason (the office acts for him).
      const a9f = await safe(p, () => ({ dis: document.querySelector('[data-pzg3] [data-pause]')?.disabled, why: document.querySelector('[data-pzg3why]')?.textContent || '' }));
      await upd(p, 'j2', { paused: { at: new Date().toISOString(), by: 'Priya Nandan', byId: 'u_super', reason: 'parts', reasonNote: '', note: 'No number.', site: '', tab: 'overview', handAt: null, nv: 4 } });
      const a9d = await jobDoc(p, 'j2');
      await noTssa(p, 'u_super'); await as(p, 'u_super'); await open(p, 'j2');
      const a9r = await safe(p, () => ({ can: canResume(jobById('j2')), hint: document.querySelector('[data-pzresnolic]')?.textContent || '' }));
      await userUpd(p, 'u_super', { tssaCertNumber: 'TEST-000123' }); await userUpd(p, 'u_tech1', { tssaCertNumber: 'TEST-000145' }); await as(p, 'u_tech1');
      const a9b = await safe(p, () => pzSiteOk(jobById('j2')));
      check(vn + ' A9 Pause: Jordan without a number can NOT Pause a gas job (button disabled, "no TSSA certificate number recorded" reason; R39b (a)) and has no site state; on his plumbing job the site state stays open; an office G2 without a number cannot Resume a gas job (TSSA hint); with numbers back the site state is allowed',
        a9.pz === false && a9.site === false && a9.site10 === true && a9f.dis === true && /no TSSA certificate number recorded/.test(a9f.why) && !!a9d.paused && a9r.can === false && TS.test(a9r.hint) && a9b === true, { a9, a9f, p: a9d.paused && a9d.paused.site, a9r, a9b });
      // A10 no gas licence = unaffected; seed gas users all have numbers
      const a10 = await safe(p, () => ({ seed: S.users.filter(u => licOf(u) !== 'none').every(u => hasTssa(u)), none: S.users.filter(u => licOf(u) === 'none').map(u => tssaOk(u)), carp: schedCheck(checkInput(jobById('j9'))).blocks.filter(m => /TSSA/.test(m)) }));
      check(vn + ' A10 no gas licence = unaffected (tssaOk true, no TSSA block on a no-licence job); every seed gas user has a number', a10.seed === true && a10.none.length > 0 && a10.none.every(x => x === true) && a10.carp.length === 0, a10);
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= B: forms (first setup, member form, credential types) =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      // B1 first setup on an empty database
      await safe(p, async () => { db = new MemDB(); await loadAll(); S.users = []; showSetup(); }); await W(p, 400);
      const s0 = await safe(p, () => { const f = document.querySelector('#setup form'); return { req: f.querySelector('[data-tssareq]')?.hidden, opt: f.querySelector('[data-tssaopt]')?.hidden }; });
      await p.fill('#setup input[name=companyName]', 'Test Co'); await p.fill('#setup input[name=name]', 'Nora Bell');
      await safe(p, () => { const x = document.querySelector('#setup input[name=path]'); if (!x.checked) x.click(); });
      await p.selectOption('#setup select[name=gasLicence]', 'G2'); await W(p, 100);
      const s1 = await safe(p, () => ({ req: document.querySelector('#setup [data-tssareq]')?.hidden, opt: document.querySelector('#setup [data-tssaopt]')?.hidden }));
      await clearToasts(p); await p.click('#setup .mf button'); await W(p, 1200);
      const s1t = await toasts(p); const s1u = await safe(p, async () => (await db.collection('users').get()).docs.length);
      await safe(p, () => { const f = document.querySelector('#setup form'); if (f) { f.tssaCertNumber.value = '  ABC 123  '; f.querySelector('.mf button').click(); } }); await W(p, 2000);
      const s2 = await safe(p, async () => (await db.collection('users').get()).docs.map(d => d.data()).map(u => [u.gasLicence, u.tssaCertNumber]));
      check(vn + ' B1 first setup: "optional with no gas licence" shown for None; with G2 the * shows and an empty number is refused (nothing saved); the number is saved trimmed (no format check)',
        s0.req === true && s0.opt === false && s1.req === false && s1.opt === true && /TSSA certificate number/.test(s1t) && s1u === 0 && JSON.stringify(s2) === '[["G2","ABC 123"]]', { s0, s1, s1t, s1u, s2 });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await as(p, 'u_owner');
      // B2 add person: G3 needs the number; no licence: optional
      const n0 = await safe(p, () => S.users.length);
      await safe(p, () => userForm()); await W(p, 300);
      await p.fill('#overlays input[name=name]', 'Test Gasfitter'); await safe(p, () => { const f = document.querySelector('#overlays form'); f.gasLicence.value = 'G3'; f.gasLicence.dispatchEvent(new Event('change')); });
      const f1 = await safe(p, () => ({ req: document.querySelector('#overlays [data-tssareq]').hidden }));
      await clearToasts(p); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1200);
      const t1 = await toasts(p); const n1 = await safe(p, () => S.users.length);
      await safe(p, () => { const f = document.querySelector('#overlays form'); f.tssaCertNumber.value = ' G3-77 '; }); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1500);
      const nu = await safe(p, () => { const u = S.users.find(x => x.name === 'Test Gasfitter'); return u ? [u.gasLicence, u.tssaCertNumber] : null; });
      await closeAll(p); await safe(p, () => userForm()); await W(p, 300);
      await p.fill('#overlays input[name=name]', 'Test Office'); const f2 = await safe(p, () => ({ req: document.querySelector('#overlays [data-tssareq]').hidden, opt: document.querySelector('#overlays [data-tssaopt]').hidden }));
      await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1500);
      const no = await safe(p, () => { const u = S.users.find(x => x.name === 'Test Office'); return u ? [u.gasLicence, u.tssaCertNumber] : null; });
      await closeAll(p);
      check(vn + ' B2 add person: with G3 the * shows, an empty number is refused (nobody added); " G3-77 " is saved trimmed; with no gas licence the number is optional',
        f1.req === false && /TSSA certificate number/.test(t1) && n1 === n0 && JSON.stringify(nu) === '["G3","G3-77"]' && f2.req === true && f2.opt === false && JSON.stringify(no) === '["none",""]', { f1, t1, n0, n1, nu, f2, no });
      // B3 edit an existing gas person without a number: another change is refused until the number is added; turning them off is allowed
      await userUpd(p, 'u_tech1', { tssaCertNumber: '' }); await as(p, 'u_owner');
      await safe(p, () => userForm(userById('u_tech1'))); await W(p, 300);
      await p.fill('#overlays input[name=email]', 'jordan@example.com'); await clearToasts(p); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1200);
      const e1 = await toasts(p); const d1 = await userDoc(p, 'u_tech1'); await closeAll(p);
      // R39b W2 (Claude's choice): an unrelated edit now SAVES; turning off saves; turning back on without a number is refused.
      await safe(p, () => userForm(userById('u_tech1'))); await W(p, 300);
      await safe(p, () => { document.querySelector('#overlays form').active.checked = false; }); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1500);
      const d2 = await userDoc(p, 'u_tech1'); await closeAll(p);
      await safe(p, () => userForm(userById('u_tech1'))); await W(p, 300);
      await clearToasts(p); await safe(p, () => { document.querySelector('#overlays form').active.checked = true; }); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1200);
      const e2 = await toasts(p); const d2b = await userDoc(p, 'u_tech1');
      await safe(p, () => { const f = document.querySelector('#overlays form'); f.tssaCertNumber.value = 'TEST-000145'; }); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1500);
      const d3 = await userDoc(p, 'u_tech1'); await closeAll(p);
      check(vn + ' B3 edit Jordan (G2, no number): another change (email) saves; turning the person off saves without it; turning them back on is refused until the number is added; with the number it saves (on again)',
        /Saved/.test(e1) && d1.email === 'jordan@example.com' && d2.active === false && TS.test(e2) && d2b.active === false && d3.tssaCertNumber === 'TEST-000145' && d3.active === true, { e1, d1: d1.email, d2: d2.active, e2, d2b: d2b.active, d3: [d3.tssaCertNumber, d3.active] });
      // B4 credential types: older untyped credentials show the guess pre-selected + "please check"; saved by the owner
      await safe(p, () => userForm(userById('u_super'))); await W(p, 300);
      const c1 = await safe(p, () => [...document.querySelectorAll('#overlays [data-cred]')].map(r => ({ n: r.querySelector('[data-k=name]').value, t: r.querySelector('[data-k=type]').value, chk: r.querySelector('[data-credcheck]')?.textContent || '' })));
      // R39b W3: a save WITHOUT opening step 3 does not store the guess; after opening step 3 and saving, it is stored.
      await safe(p, () => { document.querySelector('#overlays form').email.value = 'priya@example.com'; document.querySelector('#overlays form').requestSubmit(); }); await W(p, 1500);
      const s0 = await userDoc(p, 'u_super'); await closeAll(p);
      await safe(p, () => userForm(userById('u_super'))); await W(p, 300);
      await safe(p, () => document.querySelector('#overlays form')._step(2)); await W(p, 100);
      await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1500);
      const s1 = await userDoc(p, 'u_super'); await closeAll(p);
      await safe(p, () => userForm(userById('u_super'))); await W(p, 300);
      const c2 = await safe(p, () => [...document.querySelectorAll('#overlays [data-cred]')].map(r => ({ t: r.querySelector('[data-k=type]').value, chk: !!r.querySelector('[data-credcheck]') })));
      await safe(p, () => { const s = document.querySelectorAll('#overlays [data-cred] [data-k=type]')[1]; s.value = 'other'; s.dispatchEvent(new Event('change')); });
      const c3 = await safe(p, () => !!document.querySelectorAll('#overlays [data-cred]')[1].querySelector('[data-credcheck]'));
      await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1500);
      const s2 = await userDoc(p, 'u_super'); await closeAll(p);
      const lbl = await safe(p, () => CRED_TYPES);
      check(vn + ' B4 credential type: labels Gas certificate / Trade licence / Other; Priya\'s old "G2 Gas Technician" shows the guess "gas" and "ODP" no guess, both marked "please check"; saving another field without opening step 3 stores NO guess; after opening step 3, saving stores the guess (gas) and leaves ODP untyped (still marked); choosing "Other" removes the mark and saves it',
        JSON.stringify(lbl) === '{"gas":"Gas certificate","trade":"Trade licence","other":"Other"}' && c1.length === 2 && c1[0].t === 'gas' && /Please check/.test(c1[0].chk) && c1[1].t === '' && /Please check/.test(c1[1].chk) &&
        s0.email === 'priya@example.com' && !('type' in s0.credentials[0]) &&
        s1.credentials[0].type === 'gas' && !('type' in s1.credentials[1]) && c2[0].chk === false && c2[1].chk === true && c3 === false && s2.credentials[1].type === 'other' && s2.credentials[0].type === 'gas', { c1, s1: s1.credentials, c2, c3, s2: s2.credentials });
      // B5 Forward / assign by type
      const past = new Date(Date.now() - 5 * DAY).toISOString();
      const setC = c => mkUser(p, 'u_tech3', { credentials: [Object.assign({ number: '', expires: past }, c)] }, ['t_north']);
      await upd(p, 'j10', { teamId: 't_north' });
      await setC({ name: 'Card A', type: 'gas' }); const k1 = await fwdBlk(p, 'j2', 'u_tech3'); const o1 = await offWarn(p, 'j2', 'u_tech3');
      await setC({ name: 'Gas thing', type: 'other' }); const k2 = await fwdBlk(p, 'j2', 'u_tech3');
      await setC({ name: 'First aid' }); const k3 = await fwdBlk(p, 'j2', 'u_tech3');
      await setC({ name: 'Plumber 306A', type: 'trade' }); const k4 = await fwdBlk(p, 'j10', 'u_tech3'); const k5 = await fwdBlk(p, 'j2', 'u_tech3'); const o4 = await offWarn(p, 'j10', 'u_tech3');
      await setC({ name: 'G2 card', type: 'other' }); const k6 = await fwdBlk(p, 'j2', 'u_tech3');
      const ex = m => m.some(x => /expires before this job/.test(x));
      check(vn + ' B5 by type: gas job — expired "Gas certificate" refuses a Forward (office assign: warning only), expired "Other" does not (even with "Gas" or "G2" in its name), an UNTYPED unknown one still refuses (safe side); trade job — expired "Trade licence" refuses a Forward (office: warning), but not on a gas job',
        ex(k1) && !o1.blocks.some(x => /expires/.test(x)) && o1.warns.some(x => /expires/.test(x)) && !ex(k2) && ex(k3) && ex(k4) && !ex(k5) && !o4.blocks.some(x => /expires/.test(x)) && o4.warns.some(x => /expires/.test(x)) && !ex(k6), { k1, k2, k3, k4, k5, k6, o1, o4 });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= C: Pause follow-ups S1–S5 =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await useTx(p); await rules(p, { crossTeam: 'dispatchers' }); await mkUser(p, 'u_tech3', {}, ['t_north']);
      await upd(p, 'j2', { teamId: 't_north', supervisorId: null, supervisionType: null });
      // S1 stale screen: paused again by someone else since → Resume refused, nothing changed
      await as(p, 'u_tech1'); await open(p, 'j2'); await pauseUI(p, 'parts', 'First pause.', 'safe');
      await as(p, 'u_super'); await open(p, 'j2');
      const s1 = await safe(p, async () => { window.__old = jobById('j2'); const at2 = new Date(Date.now() + 1000).toISOString();
        await db.doc('jobs/j2').update({ paused: Object.assign({}, window.__old.paused, { at: at2, by: 'Jordan Cole', note: 'Second pause, left unsafe.' }) }); return at2; });
      await clearToasts(p); await safe(p, () => resumeJob(window.__old)); await W(p, 1500);
      const t1 = await toasts(p); const d1 = await jobDoc(p, 'j2');
      await safe(p, async () => { await loadAll(); render(); }); await open(p, 'j2'); await clearToasts(p); await safe(p, () => resumeJob(jobById('j2'))); await W(p, 1500);
      const d1b = await jobDoc(p, 'j2');
      check(vn + ' S1 Resume refuses when the job was paused again since the screen loaded ("… was paused again by Jordan Cole since — open it again. Nothing was changed."); after reopening, Resume works',
        /was paused again by Jordan Cole since — open it again\. Nothing was changed\./.test(t1) && !!d1.paused && d1.paused.at === s1 && d1b.paused === null, { t1, d1: d1.paused && d1.paused.at, s1, d1b: d1b.paused });
      // S2 Forward line has eventAt = forwarded.at
      await as(p, 'u_tech1'); await open(p, 'j2'); await pauseUI(p, 'parts', 'For S2.', 'safe');
      await p.click('[data-forward]'); await W(p, 300); await p.check('#overlays input[name=ft][value=u_tech3]'); await p.click('#overlays [data-fwdsave]'); await W(p, 1800);
      const d2 = await jobDoc(p, 'j2'); const e2 = (await events(p, 'j2')).filter(e => e.type === 'forwarded');
      check(vn + ' S2 the "forwarded" timeline line has eventAt = the saved forward time', d2.technicianId === 'u_tech3' && e2.length === 1 && e2[0].eventAt === d2.forwarded.at, { e: e2.map(e => e.eventAt), at: d2.forwarded && d2.forwarded.at });
      // S3 the "paused" line written after a refusal shows the status AT the pause and its own toast
      await upd(p, 'j2', { technicianId: 'u_tech1', forwarded: null, paused: null, status: 'working' });
      await as(p, 'u_tech1'); await open(p, 'j2'); await p.click('[data-pause]'); await W(p, 300);
      await p.check('#overlays input[name=pr][value=parts]'); await p.fill('#overlays textarea[name=pn]', 'S3 late.'); await p.check('#overlays input[name=ps][value=safe]');
      await safe(p, () => { window.__late = 1; window.__cc = createCheck; createCheck = async () => ({ state: 'unknown' }); });
      await clearToasts(p); await p.click('#overlays [data-pzsave]'); await W(p, 4000);
      await safe(p, () => { createCheck = window.__cc; });
      const d3a = await jobDoc(p, 'j2');
      // meanwhile the office resumed it and the job moved on to review
      await safe(p, async () => { const d = (await db.doc('jobs/j2').get()).data(); await db.doc('jobs/j2').update({ paused: null, status: 'completion_review', lastPause: Object.assign({}, d.paused, { resumedAt: new Date().toISOString(), resumedBy: 'Priya Nandan', resumedById: 'u_super', resumeOp: 'op_test1' }) }); });
      await safe(p, () => { window.__plo = pzLineOnce; pzLineOnce = async () => false; });
      await clearToasts(p); await p.click('#overlays [data-pzsave]'); await W(p, 1500);
      const t3a = await toasts(p);
      await safe(p, () => { pzLineOnce = window.__plo; });
      await clearToasts(p); await p.click('#overlays [data-pzsave]'); await W(p, 1500);
      const e3 = (await events(p, 'j2')).filter(e => e.type === 'paused' && /S3 late/.test(e.note));
      await closeAll(p);
      check(vn + ' S3 a refused re-tap after a late pause: the pause stores its status (st); the "paused" line says "Paused (Working)" (not the current "Completion review"), once; if the line can\'t be written the toast is its own ("Your earlier pause is on the job…"), not "Saved, but…"',
        !!d3a.paused && d3a.paused.st === 'working' && /Your earlier pause is on the job, but its timeline entry couldn't be recorded yet/.test(t3a) && !/Saved, but the timeline/.test(t3a) && e3.length === 1 && /^Paused \(Working\)/.test(e3[0].note), { st: d3a.paused && d3a.paused.st, t3a, e3: e3.map(e => e.note.slice(0, 40)) });
      // S4 per-attempt values are reset inside the transaction step (source check: the step runs again after a lost race)
      const s4 = await safe(p, () => ({ pz: /pzTx\(j, cur=>\{\s*\/\*[^]*?\*\/\s*landed = null; paused = null; st0 = "";/.test(pauseJobForm.toString()), rs: /pzTx\(j, cur=>\{\s*p = null;/.test(resumeJob.toString()), fw: /pzTx\(j, cur=>\{\s*from = null; chk = null;/.test(forwardJobForm.toString()) }));
      // and a run-twice transaction of Pause still gives one pause and one line
      await upd(p, 'j2', { status: 'working', paused: null, lastPause: null });
      check(vn + ' S4 Pause / Resume / Forward reset their per-attempt values at the start of each transaction step', s4.pz && s4.rs && s4.fw, s4);
      // S5 the 3-day notice: the supervisor copy also for an older (nv 3) pause
      const old = new Date(Date.now() - 4 * DAY).toISOString();
      await upd(p, 'j4', { status: 'working', teamId: 't_north', paused: { at: old, by: 'Alex Kim', byId: 'u_appr', reason: 'parts', reasonNote: '', note: 'old', site: 'safe', tab: 'overview', handAt: null, nv: 3 } });
      await as(p, 'u_dispatch'); await safe(p, async () => { await pzTick(); }); await W(p, 800);
      const id5 = await safe(p, a => 'pause3d_j4_' + tsId(a), old); const all5 = await notifs(p);
      const o5 = all5.find(n => n.id === id5), s5 = all5.find(n => n.id === id5 + '_sup');
      check(vn + ' S5 the 3-day notice of an older (nv 3) pause: the office notice (without the supervisor) AND the named supervisor\'s own copy', !!o5 && !!s5 && s5.toUser === 'u_super' && (o5.notTo || []).includes('u_super'), { o5: o5 && [o5.id, o5.notTo], s5: s5 && [s5.id, s5.toUser] });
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
