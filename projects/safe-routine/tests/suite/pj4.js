// pj4: Projects round P4 (ROADMAP "Jobs and Projects" Q2/Q3/Q4/Q8/Q13 + "P4 decisions" D1–D10, W5, W6; reports/PROJECTS-PLAN.md):
// close (every job closed, FRESH read, count only for jobs outside the scope, no jobs OK, red tag warning, inactive → closed),
// billing (owner / accountant / Solo own; old → new in the audit), reopen (owner / dispatcher / Solo own, reason required; a
// dispatcher reopen = owner mark until "Seen" + ONE owner notice with no project name), inactive / reactivate (editors, reason,
// open projects only), moving a JOB into / out of / between projects (confirm step for a customer switch, appliance unchanged,
// office-only timeline line, unit / resident cleared on move-out, refusals: closed job, pending office cancel, closed / inactive
// target, moved meanwhile; allowed out of an inactive source), roles, freshness / races, retry after a timeout (exactly one
// audit line and one notice), privacy for technicians, no horizontal scroll. Phone (390x844) + desktop (1280x800).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 200) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 250); };
const toasts = p => safe(p, () => [...document.querySelectorAll('.toast, [class*=toast]')].map(t => t.textContent.trim()).filter(Boolean).join(' | '));
const clearToasts = p => safe(p, () => document.querySelectorAll('.toast').forEach(t => t.remove()));
const closeAll = p => safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
const dbProj = (p, id) => safe(p, async id => (await db.doc('projects/' + id).get()).data() || null, id);
const dbJob = (p, id) => safe(p, async id => (await db.doc('jobs/' + id).get()).data() || null, id);
const notes = p => safe(p, async () => (await db.collection('notifications').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));
const audits = (p, pid) => safe(p, async pid => (await db.collection('auditlog').get()).docs.map(d => d.data()).filter(a => a.type === 'project' && (!pid || a.projectId === pid)), pid);
const events = (p, id) => safe(p, async id => (await db.collection('jobs/' + id + '/events').get()).docs.map(d => Object.assign({ id: d.id }, d.data())), id);
const noHScroll = p => safe(p, () => { const m = document.querySelector('#overlays .modal'); return { ok: document.documentElement.scrollWidth <= document.documentElement.clientWidth && (!m || m.scrollWidth <= m.clientWidth + 1), docW: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, mw: m && m.scrollWidth, mc: m && m.clientWidth }; });
const wrapDoc = () => { if (!window.__origDoc) { window.__origDoc = MemDB.prototype.doc; MemDB.prototype.doc = function (path) { const d = window.__origDoc.call(this, path);
    if (window.__slowRe && window.__slowRe.test(path)) { const s0 = d.set, u0 = d.update;
      d.set = data => new Promise(r => setTimeout(() => r(s0(data)), window.__slowMs));
      d.update = data => new Promise(r => setTimeout(() => r(u0(data)), window.__slowMs)); }
    return d; }; } };
const unwrapDoc = () => { if (!window.__slowRe && window.__origDoc) { MemDB.prototype.doc = window.__origDoc; window.__origDoc = null; } };
const slow = (p, re, ms) => p.evaluate(([re, ms, w, u]) => { window.__slowRe = re ? new RegExp(re) : null; window.__slowMs = ms; (0, eval)('(' + w + ')')(); (0, eval)('(' + u + ')')(); }, [re, ms, wrapDoc.toString(), unwrapDoc.toString()]);
const NOW = new Date().toISOString();
const PROJ = (name, extra) => Object.assign({ name, customerId: 'c3', siteAddress: '5 Test Way, London, ON', status: 'open', active: true, billing: 'project', billingAt: null, billingBy: null, billingById: null,
  notes: '', teamId: 't_north', createdAt: NOW, createdBy: 'Test', createdById: 'u_owner', closedAt: null, closedBy: null, closedById: null }, extra || {});
const JOB = (ref, extra) => Object.assign({ refNumber: ref, customerId: 'c3', siteAddress: '5 Test Way, Unit 1, London, ON', scheduledAt: new Date(Date.now() + 40 * 864e5).toISOString(), createdAt: NOW,
  technicianId: 'u_tech1', teamId: 't_north', priority: 'normal', requiredTrade: 'hvac', jobType: 'repair', status: 'assigned', leakTest: { status: 'not_set' } }, extra || {});
const DONE = { status: 'completed', closedAt: NOW };
const PENDING = { canceled: { office: true, op: 'op_inj1', reason: 'Canceled by the office', details: 'x', by: 'Marcus Ibe', byId: 'u_dispatch', at: NOW, status: 'assigned', techId: 'u_tech1', state: 'awaiting_tech', ack: null, leave: {} } };
const addProj = (p, id, rec) => safe(p, async x => { await db.doc('projects/' + x.id).set(x.rec); S.projects = S.projects.filter(q => q.id !== x.id); S.projects.push(Object.assign({ id: x.id }, x.rec)); }, { id, rec });
const addJob = (p, id, rec) => safe(p, async x => { await db.doc('jobs/' + x.id).set(x.rec); S.jobs = S.jobs.filter(q => q.id !== x.id); S.jobs.push(Object.assign({ id: x.id }, x.rec)); }, { id, rec });
// Another device changes a record on the server only (the local copy stays as it was).
const srvUpd = (p, path, patch) => safe(p, async x => { await db.doc(x.path).update(x.patch); }, { path, patch });
const page = async (p, id) => { await safe(p, id => { while (document.querySelector('#overlays').children.length) closeOverlay(); openProject(id); }, id); await W(p, 300); };
const btns = p => safe(p, () => { const w = document.querySelector('#main [data-projpage]'); if (!w) return null; const q = s => !!w.querySelector(s);
  return { close: q('[data-pjclosebtn]'), reopen: q('[data-pjreopenbtn]'), inact: q('[data-pjinactivebtn]'), react: q('[data-pjreactbtn]'), bill: q('[data-pjbillbtn]'), move: w.querySelectorAll('[data-pjmovebtn]').length, mark: q('[data-pjromark]'), add: q('#pjAddJob'), ed: q('#edProj'), t: w.textContent.replace(/\s+/g, ' ') }; });
const click = (p, sel) => safe(p, s => { const b = document.querySelector(s); if (!b) return false; b.click(); return true; }, sel);
const form = (p, sel) => safe(p, s => !!document.querySelector('#overlays ' + s), sel);
const submit = async (p, sel, ms) => { await safe(p, s => document.querySelector('#overlays ' + s).requestSubmit(), sel); await W(p, ms || 700); };
const typeIn = (p, sel, name, v) => safe(p, ([s, n, v]) => { const f = document.querySelector('#overlays ' + s); f[n].value = v; f[n].dispatchEvent(new Event('change', { bubbles: true })); return true; }, [sel, name, v]);
const ftext = (p, sel) => safe(p, s => (document.querySelector('#overlays ' + s)?.textContent || '').replace(/\s+/g, ' '), sel);

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
    // ======================= A. Who sees which button =======================
    await as(p, 'u_owner'); await page(p, 'pj1');
    const a1 = await btns(p);
    check(`${vn} A1 owner, open project: Close, Make inactive, billing "Change"; "Move…" on each of its 3 job rows; no Reopen / Reactivate`, a1 && a1.close && a1.inact && a1.bill && a1.move === 3 && !a1.reopen && !a1.react, a1);
    const la = await noHScroll(p);
    check(`${vn} A2 project page with the new buttons: no horizontal scroll`, la.ok, la);
    await as(p, 'u_acct'); await page(p, 'pj1');
    const a3 = await btns(p);
    check(`${vn} A3 accountant: billing "Change" only — no Close / inactive / Move`, a3 && a3.bill && !a3.close && !a3.inact && a3.move === 0, a3);
    await as(p, 'u_super'); await page(p, 'pj1');
    const a4 = await btns(p);
    check(`${vn} A4 Team Leader of the project's team: Close and Make inactive; no billing "Change"`, a4 && a4.close && a4.inact && !a4.bill, a4);
    await as(p, 'u_tech1');
    await clearToasts(p);
    const a5 = await safe(p, () => { projCloseForm(projectById('pj1')); projBillingForm(projectById('pj1')); projInactiveForm(projectById('pj1'), true); jobMoveForm(jobById('j11'));
      return { see: projSeeRole(), form: !!document.querySelector('#overlays form') }; });
    check(`${vn} A5 technician: no Projects screen; forced Close / Billing / Inactive / Move calls open nothing`, a5.see === false && !a5.form, a5);
    // ======================= B. Close =======================
    await as(p, 'u_owner');
    await addProj(p, 'pB', PROJ('Close test'));
    await addJob(p, 'bj1', JOB('JOB-7101', Object.assign({ projectId: 'pB', equipmentId: 'e2' }, DONE)));
    await page(p, 'pB'); await click(p, '[data-pjclosebtn]'); await W(p, 300);
    const b1 = await ftext(p, 'form[data-pjclose]');
    check(`${vn} B1 close form: "All 1 job(s) … closed"; warning "1 open red tag" (the appliance's open red tag); Close enabled`,
      /All 1 job\(s\) of this project are closed/.test(b1) && /1 open red tag\b/.test(b1) && (await safe(p, () => !document.querySelector('#overlays [data-pjclosesave]').disabled)), b1);
    const lb = await noHScroll(p);
    check(`${vn} B2 close form: no horizontal scroll`, lb.ok, lb);
    await submit(p, 'form[data-pjclose]', 900);
    const pb = await dbProj(p, 'pB'), jb = await dbJob(p, 'bj1'), ab = await audits(p, 'pB');
    const hz = await safe(p, () => S.hazards.find(h => h.id === 'hz1').status);
    check(`${vn} B3 closed: status closed, closed* stamps, lastOp; the job is NOT changed; ONE audit line (open → closed + red tag warning); the red tag stays open`,
      pb.status === 'closed' && pb.closedById === 'u_owner' && !!pb.closedAt && /^op_/.test(pb.lastOp) && jb.status === 'completed' && jb.projectId === 'pB' && !jb.lastOp
      && ab.length === 1 && /Project closed — Close test: open → closed\. Warning shown: 1 open red tag/.test(ab[0].what) && hz === 'open', { pb, ab, hz });
    const b4 = await btns(p);
    check(`${vn} B4 closed project page: Reopen (owner); no Close / Edit / Add job / Make inactive; no Move buttons`, b4 && b4.reopen && !b4.close && !b4.ed && !b4.add && !b4.inact && b4.move === 0, b4);
    // open job + a canceled job waiting for the technician
    await addProj(p, 'pC', PROJ('Open jobs test'));
    await addJob(p, 'cj1', JOB('JOB-7111', { projectId: 'pC' }));
    await addJob(p, 'cj2', JOB('JOB-7112', Object.assign({ projectId: 'pC' }, PENDING)));
    await page(p, 'pC'); await click(p, '[data-pjclosebtn]'); await W(p, 300);
    const b5 = { t: await ftext(p, 'form[data-pjclose]'), dis: await safe(p, () => document.querySelector('#overlays [data-pjclosesave]').disabled) };
    await clearToasts(p); await submit(p, 'form[data-pjclose]', 700); b5.toast = await toasts(p); b5.st = (await dbProj(p, 'pC')).status; b5.au = (await audits(p, 'pC')).length;
    check(`${vn} B5 2 jobs not closed (one open, one canceled waiting for the technician — Q13): listed by ref, Close disabled; a forced save is refused; still open, no audit`,
      /2 job\(s\) of this project are not closed yet: JOB-7111, JOB-7112/.test(b5.t) && /waiting for the technician/.test(b5.t) && b5.dis && /not closed yet/.test(b5.toast) && b5.st === 'open' && b5.au === 0, b5);
    // outside the Team Leader's scope: count only
    await addProj(p, 'pD', PROJ('Scope test'));
    await addJob(p, 'dj1', JOB('JOB-7121', Object.assign({ projectId: 'pD' }, DONE)));
    await addJob(p, 'dj2', JOB('JOB-7122', { projectId: 'pD', technicianId: 'u_tech2', teamId: 't_elec', requiredTrade: 'electrical' }));
    await as(p, 'u_super'); await page(p, 'pD'); await click(p, '[data-pjclosebtn]'); await W(p, 300);
    const b6 = await ftext(p, 'form[data-pjclose]');
    check(`${vn} B6 Team Leader: the open job outside their teams is only counted ("1 outside your teams"), its ref is not shown`, /1 outside your teams/.test(b6) && !/JOB-7122/.test(b6), b6);
    await as(p, 'u_owner');
    // race: a job added on another device after the form opened
    await addProj(p, 'pE', PROJ('Race test'));
    await addJob(p, 'ej1', JOB('JOB-7131', Object.assign({ projectId: 'pE' }, DONE)));
    await page(p, 'pE'); await click(p, '[data-pjclosebtn]'); await W(p, 300);
    await safe(p, async () => { await db.doc('jobs/ej2').set({ refNumber: 'JOB-7132', projectId: 'pE', customerId: 'c3', status: 'assigned', technicianId: 'u_tech1', teamId: 't_north', scheduledAt: new Date().toISOString() }); });
    await clearToasts(p); await submit(p, 'form[data-pjclose]', 800);
    const b7 = { st: (await dbProj(p, 'pE')).status, t: await toasts(p), au: (await audits(p, 'pE')).length, form: await form(p, 'form[data-pjclose]') };
    check(`${vn} B7 freshness: a job added on another device after the form opened → the save reads the jobs again and refuses; still open, no audit`, b7.st === 'open' && /not closed yet/.test(b7.t) && b7.au === 0, b7);
    await closeAll(p);
    // a project with no jobs (D6)
    await addProj(p, 'pF', PROJ('Empty test'));
    await page(p, 'pF'); await click(p, '[data-pjclosebtn]'); await W(p, 300);
    const b8t = await ftext(p, 'form[data-pjclose]');
    await submit(p, 'form[data-pjclose]', 800);
    check(`${vn} B8 a project with no jobs can close (D6)`, /This project has no jobs/.test(b8t) && (await dbProj(p, 'pF')).status === 'closed', b8t);
    // ======================= C. Billing =======================
    await page(p, 'pj1'); await click(p, '[data-pjbillbtn]'); await W(p, 300);
    await typeIn(p, 'form[data-pjbill]', 'billing', 'job'); await submit(p, 'form[data-pjbill]', 800);
    const c1 = await dbProj(p, 'pj1'), ca = await audits(p, 'pj1');
    check(`${vn} C1 owner changes billing: billing "job" + billing stamps; ONE audit line old → new; no reason asked`,
      c1.billing === 'job' && c1.billingById === 'u_owner' && !!c1.billingAt && ca.filter(a => /^Billing changed/.test(a.what)).length === 1 && /One invoice for the whole project → One invoice per job/.test(ca.find(a => /^Billing/.test(a.what)).what), { c1, ca: ca.map(a => a.what) });
    await as(p, 'u_acct'); await page(p, 'pj1'); await click(p, '[data-pjbillbtn]'); await W(p, 300);
    await typeIn(p, 'form[data-pjbill]', 'billing', 'project'); await submit(p, 'form[data-pjbill]', 800);
    const c2 = await dbProj(p, 'pj1');
    check(`${vn} C2 accountant changes it back (Q8)`, c2.billing === 'project' && c2.billingById === 'u_acct' && (await audits(p, 'pj1')).filter(a => /^Billing changed/.test(a.what)).length === 2, c2);
    await as(p, 'u_dispatch'); await page(p, 'pj1'); await clearToasts(p);
    const c3 = { btn: (await btns(p)).bill };
    await safe(p, () => projBillingForm(projectById('pj1'))); await W(p, 200);
    c3.form = await form(p, 'form[data-pjbill]'); c3.t = await toasts(p);
    check(`${vn} C3 dispatcher: billing shown, no "Change"; a forced call is refused`, !c3.btn && !c3.form && /Only the owner or the accountant/.test(c3.t), c3);
    await addProj(p, 'pS', PROJ('Solo test', { teamId: null, createdById: 'u_solo' }));
    await as(p, 'u_solo'); await page(p, 'pS');
    const c4b = await btns(p);
    await click(p, '[data-pjbillbtn]'); await W(p, 300); await typeIn(p, 'form[data-pjbill]', 'billing', 'job'); await submit(p, 'form[data-pjbill]', 800);
    check(`${vn} C4 Solo, own project: may change billing (D5)`, c4b && c4b.bill && (await dbProj(p, 'pS')).billing === 'job', c4b);
    // ======================= D. Reopen =======================
    await as(p, 'u_super'); await page(p, 'pB'); await clearToasts(p);
    const d1 = { btn: (await btns(p))?.reopen };
    await safe(p, () => projReopenForm(projectById('pB'))); await W(p, 200); d1.form = await form(p, 'form[data-pjreopen]'); d1.t = await toasts(p);
    check(`${vn} D1 Team Leader: no Reopen (owner or dispatcher only — Q4); a forced call is refused`, !d1.btn && !d1.form && /Only the owner or a dispatcher/.test(d1.t), d1);
    await as(p, 'u_dispatch'); await page(p, 'pB');
    const n0 = (await notes(p)).length;
    await click(p, '[data-pjreopenbtn]'); await W(p, 300); await clearToasts(p);
    const d2h = await ftext(p, 'form[data-pjreopen]');
    await submit(p, 'form[data-pjreopen]', 500);
    const d2 = { st: (await dbProj(p, 'pB')).status, t: await toasts(p), hint: /owner is told/.test(d2h) };
    check(`${vn} D2 dispatcher: the reason is required (empty → refused, still closed); the form says the owner is told`, d2.st === 'closed' && /Write why/.test(d2.t) && d2.hint, d2);
    await typeIn(p, 'form[data-pjreopen]', 'r', 'Two more units were ordered.'); await submit(p, 'form[data-pjreopen]', 900);
    const d3 = await dbProj(p, 'pB'), d3n = (await notes(p)).slice(n0), d3a = (await audits(p, 'pB')).filter(a => /reopened/.test(a.what));
    check(`${vn} D3 reopened: open, closed* cleared, reopen* stamps (role dispatcher, reason); ONE audit line with the reason; ONE owner notice (pjro_, toRole owner, projectId) WITHOUT the project name`,
      d3.status === 'open' && d3.closedAt === null && d3.closedById === null && d3.reopenRole === 'dispatcher' && d3.reopenReason === 'Two more units were ordered.' && d3.reopenedById === 'u_dispatch' && d3.reopenSeenAt === null
      && d3a.length === 1 && /closed → open.*Reason: Two more units were ordered\./.test(d3a[0].what)
      && d3n.length === 1 && /^pjro_op_/.test(d3n[0].id) && d3n[0].toRole === 'owner' && d3n[0].projectId === 'pB' && !/Close test/.test(d3n[0].message), { d3, d3n, d3a: d3a.map(a => a.what) });
    await as(p, 'u_tech1');
    const d4 = await safe(p, () => myNotifs().filter(n => n.kind === 'pjro' || /reopened/.test(n.message)).length);
    check(`${vn} D4 technician: does not get the reopen notice`, d4 === 0, d4);
    await as(p, 'u_owner'); await safe(p, () => { S.ui.projF = 'all'; openProject(null); }); await W(p, 300);
    const d5 = await safe(p, () => ({ row: !!document.querySelector('#main [data-proj="pB"] [data-pjromarkrow]'), other: !!document.querySelector('#main [data-proj="pj1"] [data-pjromarkrow]'), n: myNotifs().filter(n => n.kind === 'pjro' && n.projectId === 'pB').length, seed: myNotifs().filter(n => n.kind === 'pjro' && n.projectId !== 'pB').map(n => n.id).join() }));
    // P6: the example data has its own reopen notice (pjro_seed1, example project pj4); this test's reopen adds one for pB.
    check(`${vn} D5 owner: the Projects list marks the project "Reopened by a dispatcher — not seen"; the owner has the notice (one for pB, besides the example notice pjro_seed1)`, d5.row && !d5.other && d5.n === 1 && d5.seed === 'pjro_seed1', d5);
    await safe(p, () => { openNotifications(); const n = myNotifs().find(x => x.kind === 'pjro' && x.projectId === 'pB'); openNotice(n); }); await W(p, 400);
    const d6 = await safe(p, () => ({ pg: document.querySelector('#main [data-projpage]')?.dataset.projpage, mark: document.querySelector('#main [data-pjromark]')?.textContent.replace(/\s+/g, ' ') }));
    check(`${vn} D6 opening the notice opens the project page; the mark shows who and the reason, with "Seen"`, d6.pg === 'pB' && /Reopened by a dispatcher \(Marcus Ibe\)/.test(d6.mark) && /Two more units were ordered/.test(d6.mark) && /Seen/.test(d6.mark), d6);
    const ld = await noHScroll(p);
    check(`${vn} D7 project page with the owner's mark: no horizontal scroll`, ld.ok, ld);
    await click(p, '[data-pjseen]'); await W(p, 900);
    const d8 = { p: await dbProj(p, 'pB'), mark: (await btns(p)).mark, au: (await audits(p, 'pB')).filter(a => /owner saw/.test(a.what)).length };
    check(`${vn} D8 owner taps "Seen": reopenSeenAt / ById set, the mark is gone, one audit line`, !!d8.p.reopenSeenAt && d8.p.reopenSeenById === 'u_owner' && !d8.mark && d8.au === 1, d8);
    // the owner closes and reopens: no mark, no notice
    await click(p, '[data-pjclosebtn]'); await W(p, 300); await submit(p, 'form[data-pjclose]', 800);
    const n1 = (await notes(p)).length;
    await click(p, '[data-pjreopenbtn]'); await W(p, 300); await typeIn(p, 'form[data-pjreopen]', 'r', 'Owner reopen'); await submit(p, 'form[data-pjreopen]', 900);
    const d9 = { p: await dbProj(p, 'pB'), n: (await notes(p)).length - n1, mark: (await btns(p)).mark };
    check(`${vn} D9 owner reopen: open, role owner, no mark, no notice`, d9.p.status === 'open' && d9.p.reopenRole === 'owner' && !d9.mark && d9.n === 0, d9);
    // Solo reopens own project (D4)
    await addProj(p, 'pS2', PROJ('Solo closed', { teamId: null, createdById: 'u_solo', status: 'closed', closedAt: NOW, closedBy: 'Ryan Tate', closedById: 'u_solo' }));
    await as(p, 'u_solo'); await page(p, 'pS2'); await click(p, '[data-pjreopenbtn]'); await W(p, 300); await typeIn(p, 'form[data-pjreopen]', 'r', 'Back on site'); await submit(p, 'form[data-pjreopen]', 900);
    check(`${vn} D10 Solo reopens own project (reason required, no mark)`, (await dbProj(p, 'pS2')).status === 'open' && (await dbProj(p, 'pS2')).reopenRole === 'solo', await dbProj(p, 'pS2'));
    // ======================= E. Inactive / reactivate =======================
    await as(p, 'u_owner');
    await addProj(p, 'pG', PROJ('Inactive test'));
    await addJob(p, 'gj1', JOB('JOB-7141', { projectId: 'pG', unitLabel: 'Unit 9' }));
    await page(p, 'pG'); await click(p, '[data-pjinactivebtn]'); await W(p, 300); await clearToasts(p);
    await submit(p, 'form[data-pjinactive]', 500);
    const e1 = { a: (await dbProj(p, 'pG')).active, t: await toasts(p) };
    await typeIn(p, 'form[data-pjinactive]', 'r', 'Customer paused the contract'); await submit(p, 'form[data-pjinactive]', 900);
    const e2 = await dbProj(p, 'pG'), e2b = await btns(p), e2a = (await audits(p, 'pG')).filter(a => /inactive/.test(a.what));
    check(`${vn} E1 make inactive: reason required; then active false + inactive* stamps, ONE audit line with the reason`,
      e1.a === true && /Write the reason/.test(e1.t) && e2.active === false && e2.status === 'open' && e2.inactiveReason === 'Customer paused the contract' && e2.inactiveById === 'u_owner' && e2a.length === 1 && /active → inactive/.test(e2a[0].what), { e1, e2, e2a });
    check(`${vn} E2 inactive page: "Inactive" status + reason, Reactivate, Close; no Add job / Edit; the open job can still be moved OUT (D9)`,
      e2b && /Inactive/.test(e2b.t) && /Customer paused the contract/.test(e2b.t) && e2b.react && e2b.close && !e2b.add && !e2b.ed && !e2b.inact && e2b.move === 1, e2b);
    await addProj(p, 'pZ', PROJ('Closed only', { status: 'closed', closedAt: NOW, closedBy: 'Test', closedById: 'u_owner' }));
    await page(p, 'pZ'); await clearToasts(p);
    const e3 = { btn: (await btns(p)).inact };
    await safe(p, () => projInactiveForm(projectById('pZ'), true)); await W(p, 200); e3.form = await form(p, 'form[data-pjinactive]'); e3.t = await toasts(p);
    check(`${vn} E3 a closed project can't be made inactive (no button; a forced call is refused)`, !e3.btn && !e3.form && /Only an open project/.test(e3.t), e3);
    // W6: inactive with every job closed → closed directly
    await addProj(p, 'pH', PROJ('Inactive done', { active: false }));
    await addJob(p, 'hj1', JOB('JOB-7151', Object.assign({ projectId: 'pH' }, DONE)));
    await page(p, 'pH'); await click(p, '[data-pjclosebtn]'); await W(p, 300); await submit(p, 'form[data-pjclose]', 900);
    const e4 = await dbProj(p, 'pH');
    check(`${vn} E4 an inactive project with every job closed closes directly: status closed, active again (W6); audit "inactive → closed"`,
      e4.status === 'closed' && e4.active === true && (await audits(p, 'pH')).some(a => /inactive → closed/.test(a.what)), e4);
    // ======================= F. Move a job =======================
    await addProj(p, 'pM', PROJ('Move target'));
    await addProj(p, 'pN', PROJ('Move other'));
    await addJob(p, 'mj1', JOB('JOB-7161', { customerId: 'c1', equipmentId: 'e1', siteAddress: '142 Wharncliffe Rd, London, ON' }));
    await safe(p, () => openJob('mj1')); await W(p, 500);
    const f1 = { owner: await safe(p, () => !!document.querySelector('#main [data-pjmovejob]')) };
    for (const u of ['u_tech1', 'u_acct']) { await as(p, u); await safe(p, () => openJob('mj1')); await W(p, 400); f1[u] = await safe(p, () => !!document.querySelector('#main [data-pjmovejob]')); }
    check(`${vn} F1 job page "Project…": owner yes; technician and accountant no`, f1.owner && !f1.u_tech1 && !f1.u_acct, f1);
    await as(p, 'u_owner'); await safe(p, () => openJob('mj1')); await W(p, 500);
    const lj = await noHScroll(p);
    check(`${vn} F2 job page header with "Project…": no horizontal scroll`, lj.ok, lj);
    const tn0 = (await notes(p)).length;
    await click(p, '#main [data-pjmovejob]'); await W(p, 300);
    const f3o = await safe(p, () => [...document.querySelectorAll('#overlays form[data-pjmove] select[name=to] option')].map(o => o.value));
    await typeIn(p, 'form[data-pjmove]', 'to', 'pM'); await W(p, 100);
    const f3i = await ftext(p, '[data-pjmvinfo]');
    await submit(p, 'form[data-pjmove]', 600);
    const f3 = { c: await ftext(p, '[data-pjmvconfirm]'), btn: await ftext(p, '[data-pjmvsave]'), j: await dbJob(p, 'mj1') };
    check(`${vn} F3 targets: open, active projects the owner may edit (no closed / inactive ones, no Solo-made ones); no "No project" for a single job`,
      ['pM', 'pN', 'pB', 'pj1'].every(x => f3o.includes(x)) && !['pZ', 'pG', 'pH', 'pF', 'pj2', 'none', 'pS', 'pS2'].some(x => f3o.includes(x)), f3o);
    check(`${vn} F4 into a project with another paying customer: a confirm step shows old and new customer and that the appliance and red tags are NOT changed; nothing saved yet`,
      /changes from Nadia Ferreira to Whitmore Property Group/.test(f3i) && /Old customer: Nadia Ferreira/.test(f3.c) && /New customer: Whitmore Property Group/.test(f3.c) && /appliance and its red tags are NOT changed/.test(f3.c)
      && /Confirm and move/.test(f3.btn) && !f3.j.projectId && f3.j.customerId === 'c1', { f3i, f3 });
    const lm = await noHScroll(p);
    check(`${vn} F5 move form with the confirm step: no horizontal scroll`, lm.ok, lm);
    await submit(p, 'form[data-pjmove]', 1000);
    const f6 = { j: await dbJob(p, 'mj1'), a: await audits(p, 'pM'), ev: (await events(p, 'mj1')).filter(e => e.office === true), n: (await notes(p)).length - tn0, form: await form(p, 'form[data-pjmove]') };
    check(`${vn} F6 moved: projectId pM, customer → c3, equipment unchanged, pjMoveOp; ONE audit line on the target; ONE office-only timeline line; NO notice`,
      f6.j.projectId === 'pM' && f6.j.customerId === 'c3' && f6.j.equipmentId === 'e1' && /^op_/.test(f6.j.pjMoveOp) && f6.a.length === 1 && /JOB-7161 moved into the project Move target \(was a single job\)\. Customer changed: Nadia Ferreira → Whitmore Property Group/.test(f6.a[0].what)
      && f6.ev.length === 1 && /Customer changed from Nadia Ferreira to Whitmore Property Group because of a move/.test(f6.ev[0].note) && f6.n === 0 && !f6.form, { j: f6.j, a: f6.a.map(a => a.what), ev: f6.ev, n: f6.n });
    await safe(p, () => openJob('mj1', 'timeline')); await W(p, 600);
    const f7o = await safe(p, () => /Customer changed from Nadia Ferreira/.test(document.querySelector('#main').textContent));
    await as(p, 'u_tech1'); await safe(p, () => openJob('mj1', 'timeline')); await W(p, 600);
    const f7t = await safe(p, () => ({ line: /Customer changed from/.test(document.querySelector('#main').textContent), proj: /Move target/.test([...document.querySelector('#main').children].map(c => { const k = c.cloneNode(true); k.querySelectorAll('[data-jobproject]').forEach(e => e.remove()); return k.textContent; }).join(' ')), chip: document.querySelector('#main [data-projchip]')?.textContent.trim() || '', btn: !!document.querySelector('#main [data-pjmovejob]') }));
    // P5 (owner OQ2/OQ3): the technician's job page header now has the "Project: name" chip; the project name must still not come
    // from the office-only timeline line (checked outside the chip).
    check(`${vn} F7 the office-only line: the owner sees it on the timeline; the technician does not (nor the project name outside the P5 "Project:" chip, nor "Project…")`, f7o && !f7t.line && !f7t.proj && f7t.chip === 'Project: Move target' && !f7t.btn, { f7o, f7t });
    // move OUT: unit label and resident cleared, logged without the values
    await as(p, 'u_owner');
    await srvUpd(p, 'jobs/mj1', { unitLabel: 'Unit 3', residentName: 'Resi Dentname', residentPhone: '519-555-0999' });
    await safe(p, () => Object.assign(jobById('mj1'), { unitLabel: 'Unit 3', residentName: 'Resi Dentname', residentPhone: '519-555-0999' }));
    await page(p, 'pM'); await click(p, '[data-pjmovebtn="mj1"]'); await W(p, 300);
    const f8o = await safe(p, () => [...document.querySelectorAll('#overlays form[data-pjmove] select[name=to] option')].map(o => o.value));
    await typeIn(p, 'form[data-pjmove]', 'to', 'none'); await W(p, 100);
    const f8i = await ftext(p, '[data-pjmvinfo]');
    await submit(p, 'form[data-pjmove]', 1000);
    const f8 = { j: await dbJob(p, 'mj1'), a: (await audits(p, 'pM')).map(a => a.what) };
    check(`${vn} F8 move OUT from the project page row: "No project" offered; unit label + resident cleared, customer kept; ONE audit line on the source, without the values`,
      f8o.includes('none') && /unit label and the resident name \/ phone are cleared/.test(f8i) && f8.j.projectId === null && f8.j.unitLabel === null && f8.j.residentName === null && f8.j.residentPhone === null && f8.j.customerId === 'c3'
      && f8.a.length === 2 && /moved out of the project Move target → no project \(a single job\)\. Unit label and resident details cleared/.test(f8.a[1]) && !f8.a.some(a => /Resi|0999|Unit 3/.test(a)), f8);
    // BETWEEN projects (same paying customer: no confirm step)
    await srvUpd(p, 'jobs/mj1', { projectId: 'pM', unitLabel: 'Unit 4' }); await safe(p, () => Object.assign(jobById('mj1'), { projectId: 'pM', unitLabel: 'Unit 4' }));
    await safe(p, () => jobMoveForm(jobById('mj1'))); await W(p, 300);
    await typeIn(p, 'form[data-pjmove]', 'to', 'pN'); await submit(p, 'form[data-pjmove]', 1000);
    const f9 = { j: await dbJob(p, 'mj1'), m: (await audits(p, 'pM')).slice(-1)[0]?.what, n: (await audits(p, 'pN')).map(a => a.what) };
    check(`${vn} F9 between projects (same customer, no confirm step): projectId pN, unit label kept; one audit line on EACH project`,
      f9.j.projectId === 'pN' && f9.j.unitLabel === 'Unit 4' && /moved out of the project Move target → the project Move other/.test(f9.m) && f9.n.length === 1 && /moved into the project Move other from the project Move target/.test(f9.n[0]), f9);
    // BETWEEN projects with ANOTHER paying customer (owner, after the P4 review): unit label + resident KEPT, the confirm step says so
    await addProj(p, 'pW', PROJ('Move cust', { customerId: 'c1' }));
    await srvUpd(p, 'jobs/mj1', { residentName: 'Resi Two', residentPhone: '519-555-0888' }); await safe(p, () => Object.assign(jobById('mj1'), { residentName: 'Resi Two', residentPhone: '519-555-0888' }));
    await safe(p, () => jobMoveForm(jobById('mj1'))); await W(p, 300);
    await typeIn(p, 'form[data-pjmove]', 'to', 'pW'); await W(p, 100);
    const f9bi = await ftext(p, '[data-pjmvinfo]');
    await submit(p, 'form[data-pjmove]', 500);
    const f9bc = await ftext(p, '[data-pjmvconfirm]');
    await submit(p, 'form[data-pjmove]', 1000);
    const f9b = { j: await dbJob(p, 'mj1'), a: (await audits(p, 'pW')).map(a => a.what), f9bi, f9bc };
    check(`${vn} F9b between projects with another paying customer: the confirm step says the unit label and resident move with the job; customer → c1, unit label + resident name / phone KEPT; no "cleared" in the audit`,
      /unit label and the resident name \/ phone move with the job/.test(f9bc) && /move with the job/.test(f9bi) && !/cleared/.test(f9bi)
      && f9b.j.projectId === 'pW' && f9b.j.customerId === 'c1' && f9b.j.unitLabel === 'Unit 4' && f9b.j.residentName === 'Resi Two' && f9b.j.residentPhone === '519-555-0888'
      && f9b.a.length === 1 && !/cleared/.test(f9b.a[0]), f9b);
    // refusals
    await addJob(p, 'mj2', JOB('JOB-7162', Object.assign({}, DONE)));
    await addJob(p, 'mj3', JOB('JOB-7163', Object.assign({}, PENDING)));
    await clearToasts(p);
    const f10 = {};
    for (const id of ['mj2', 'mj3']) { await safe(p, id => openJob(id), id); await W(p, 400); f10[id + 'btn'] = await safe(p, () => !!document.querySelector('#main [data-pjmovejob]'));
      await clearToasts(p); await safe(p, id => jobMoveForm(jobById(id)), id); await W(p, 200); f10[id + 'form'] = await form(p, 'form[data-pjmove]'); f10[id + 't'] = await toasts(p); await closeAll(p); }
    check(`${vn} F10 refused: a closed job and a job whose office cancel waits for the technician (D8) — no "Project…" button; forced calls refused`,
      !f10.mj2btn && !f10.mj2form && /closed job can't be moved/.test(f10.mj2t) && !f10.mj3btn && !f10.mj3form && /office cancel is waiting/.test(f10.mj3t), f10);
    // target closed / made inactive on another device after the form opened
    await addJob(p, 'mj4', JOB('JOB-7164'));
    await addProj(p, 'pT', PROJ('Target race'));
    for (const [k, patch] of [['closed', { status: 'closed' }], ['inactive', { status: 'open', active: false }]]) {
      await srvUpd(p, 'projects/pT', { status: 'open', active: true }); await safe(p, () => Object.assign(projectById('pT'), { status: 'open', active: true }));
      await safe(p, () => jobMoveForm(jobById('mj4'))); await W(p, 300);
      await typeIn(p, 'form[data-pjmove]', 'to', 'pT');
      await srvUpd(p, 'projects/pT', patch); await clearToasts(p);
      await submit(p, 'form[data-pjmove]', 900);
      const r = { j: await dbJob(p, 'mj4'), t: await toasts(p), a: (await audits(p, 'pT')).length };
      check(`${vn} F11 target ${k} on another device after the form opened: refused (fresh read), the job unchanged, no audit`, !r.j.projectId && !r.j.pjMoveOp && /closed or made inactive meanwhile/.test(r.t) && r.a === 0, r);
      await closeAll(p);
    }
    await srvUpd(p, 'projects/pT', { status: 'open', active: true }); await safe(p, () => Object.assign(projectById('pT'), { status: 'open', active: true }));
    // moved on another device meanwhile
    await safe(p, () => jobMoveForm(jobById('mj4'))); await W(p, 300); await typeIn(p, 'form[data-pjmove]', 'to', 'pT');
    await srvUpd(p, 'jobs/mj4', { projectId: 'pN' }); await clearToasts(p);
    await submit(p, 'form[data-pjmove]', 900);
    const f12 = { j: await dbJob(p, 'mj4'), t: await toasts(p) };
    check(`${vn} F12 the job moved on another device meanwhile: refused, nothing changed`, f12.j.projectId === 'pN' && /moved on another device/.test(f12.t), f12);
    await closeAll(p);
    // out of an INACTIVE source (D9)
    await page(p, 'pG'); await click(p, '[data-pjmovebtn="gj1"]'); await W(p, 300);
    await typeIn(p, 'form[data-pjmove]', 'to', 'none'); await submit(p, 'form[data-pjmove]', 1000);
    check(`${vn} F13 a job moved OUT of an inactive project (D9)`, (await dbJob(p, 'gj1')).projectId === null, await dbJob(p, 'gj1'));
    // accountant / technician forced
    for (const u of ['u_acct', 'u_tech1']) { await as(p, u); await clearToasts(p); await safe(p, () => jobMoveForm(jobById('mj4'))); await W(p, 200);
      check(`${vn} F14 ${u}: a forced move call opens nothing`, !(await form(p, 'form[data-pjmove]')), await toasts(p)); }
    // ======================= G. Review fixes: permission, customer-switch guards, Solo projects =======================
    // G1 (review item 1): a Team Leader who is only the NAMED supervisor of another team's job may not move it (can.editJob)
    await as(p, 'u_owner');
    await addJob(p, 'sj1', JOB('JOB-7181', { technicianId: 'u_tech2', teamId: 't_elec', requiredTrade: 'electrical', supervisorId: 'u_super' }));
    await addJob(p, 'sj2', JOB('JOB-7182'));
    await as(p, 'u_super');
    const g1 = {};
    for (const id of ['sj1', 'sj2']) { await safe(p, id => openJob(id), id); await W(p, 400); g1[id] = await safe(p, () => !!document.querySelector('#main [data-pjmovejob]')); }
    await clearToasts(p); await safe(p, () => jobMoveForm(jobById('sj1'))); await W(p, 200);
    g1.form = await form(p, 'form[data-pjmove]'); g1.t = await toasts(p); g1.j = (await dbJob(p, 'sj1')).projectId || null; await closeAll(p);
    check(`${vn} G1 Team Leader, named supervisor only on another team's job: no "Project…" button, a forced call is refused (own-team job: button shown)`,
      g1.sj2 && !g1.sj1 && !g1.form && /You can't move this job/.test(g1.t) && g1.j === null, g1);
    // G2 (owner decision): a customer switch is refused while the job waits for review / has an open red tag; keeping the customer is allowed
    await as(p, 'u_owner');
    await addJob(p, 'rv1', JOB('JOB-7191', { customerId: 'c1', status: 'completion_review', submittedAt: NOW }));
    await addJob(p, 'rt1', JOB('JOB-7192', { customerId: 'c1', equipmentId: 'e2' })); // hz1 is open on e2
    const g2 = {};
    for (const id of ['rv1', 'rt1']) {
      await safe(p, id => jobMoveForm(jobById(id)), id); await W(p, 300); await typeIn(p, 'form[data-pjmove]', 'to', 'pM'); await clearToasts(p);
      await submit(p, 'form[data-pjmove]', 700);
      g2[id] = { t: await toasts(p), cfm: await form(p, '[data-pjmvconfirm]'), j: (await dbJob(p, id)).projectId || null };
      await typeIn(p, 'form[data-pjmove]', 'to', 'pW'); await clearToasts(p); await submit(p, 'form[data-pjmove]', 1000);
      const jj = await dbJob(p, id); g2[id].keep = { pid: jj.projectId, c: jj.customerId, form: await form(p, 'form[data-pjmove]') };
      await closeAll(p);
    }
    check(`${vn} G2 customer switch refused while the job waits for review (job form's message), no confirm step, nothing saved; the same job may move to a project with the SAME customer`,
      /The customer can't be changed while the job is waiting for review\. Send it back first\./.test(g2.rv1.t) && !g2.rv1.cfm && g2.rv1.j === null && g2.rv1.keep.pid === 'pW' && g2.rv1.keep.c === 'c1' && !g2.rv1.keep.form, g2.rv1);
    check(`${vn} G3 customer switch refused while the job's appliance has an open red tag (job form's message), nothing saved; keeping the customer is allowed`,
      /This job or its equipment has an open red tag\. The customer can't be changed until the red tag is removed\./.test(g2.rt1.t) && !g2.rt1.cfm && g2.rt1.j === null && g2.rt1.keep.pid === 'pW' && g2.rt1.keep.c === 'c1', g2.rt1);
    // in the job write: the job sent for review on another device after the confirm step
    await addJob(p, 'rv2', JOB('JOB-7193', { customerId: 'c1' }));
    await safe(p, () => jobMoveForm(jobById('rv2'))); await W(p, 300); await typeIn(p, 'form[data-pjmove]', 'to', 'pM');
    await submit(p, 'form[data-pjmove]', 500); // confirm step
    await srvUpd(p, 'jobs/rv2', { status: 'completion_review', submittedAt: NOW }); await clearToasts(p);
    await submit(p, 'form[data-pjmove]', 1000);
    const g4 = { j: await dbJob(p, 'rv2'), t: await toasts(p) }; await closeAll(p);
    check(`${vn} G4 the job went to review on another device after the confirm step: refused in the job write (fresh copy), customer and project unchanged`,
      !g4.j.projectId && g4.j.customerId === 'c1' && /waiting for review/.test(g4.t), g4);
    // a red tag added on another device after the confirm step: the red tags are read fresh before the write
    await addJob(p, 'rt2', JOB('JOB-7194', { customerId: 'c1', equipmentId: 'e3' }));
    await safe(p, () => jobMoveForm(jobById('rt2'))); await W(p, 300); await typeIn(p, 'form[data-pjmove]', 'to', 'pM');
    await submit(p, 'form[data-pjmove]', 500);
    await safe(p, async () => { await db.doc('hazards/hzG5').set({ jobId: null, equipmentId: 'e3', customerId: 'c1', hazardLevel: 'not_immediate', description: 'test', status: 'open', by: 'Test', byId: 'u_owner', at: new Date().toISOString() }); });
    await clearToasts(p); await submit(p, 'form[data-pjmove]', 1000);
    const g5 = { j: await dbJob(p, 'rt2'), t: await toasts(p) }; await closeAll(p);
    await safe(p, async () => { await db.doc('hazards/hzG5').update({ status: 'resolved' }); S.hazards = S.hazards.filter(h => h.id !== 'hzG5'); });
    check(`${vn} G5 a red tag added on another device after the confirm step: refused (fresh red tags), nothing saved`,
      !g5.j.projectId && g5.j.customerId === 'c1' && /open red tag/.test(g5.t), g5);
    // G6 (owner decision): a Solo-made project is never a target for a company job, not even for the owner
    await addJob(p, 'sx1', JOB('JOB-7201'));
    await clearToasts(p);
    await safe(p, () => { jobMoveForm(jobById('sx1')); const s = document.querySelector('#overlays form[data-pjmove] select[name=to]'); s.insertAdjacentHTML('beforeend', '<option value="pS">x</option>'); s.value = 'pS'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await submit(p, 'form[data-pjmove]', 900);
    const g6 = { t: await toasts(p), j: (await dbJob(p, 'sx1')).projectId || null }; await closeAll(p);
    await addProj(p, 'pX', PROJ('Turns Solo'));
    await safe(p, () => jobMoveForm(jobById('sx1'))); await W(p, 300); await typeIn(p, 'form[data-pjmove]', 'to', 'pX');
    await srvUpd(p, 'projects/pX', { createdById: 'u_solo', teamId: null }); await clearToasts(p);
    await submit(p, 'form[data-pjmove]', 1000);
    g6.tx = { t: await toasts(p), j: (await dbJob(p, 'sx1')).projectId || null }; await closeAll(p);
    check(`${vn} G6 owner: a forced move into a Solo user's project is refused (on the screen, and in the job write on fresh data); nothing saved`,
      /Solo user's project/.test(g6.t) && g6.j === null && /Solo user's project/.test(g6.tx.t) && g6.tx.j === null, g6);
    // G6b (re-review W4, owner decision): the Solo-only rule is for projects with NO team. A TEAM project whose creator record is
    // missing (pXt) or whose creator is now Solo (pXs) is a normal move target for the owner.
    await addProj(p, 'pXt', PROJ('Team, creator gone', { createdById: 'u_gone' }));
    await addProj(p, 'pXs', PROJ('Team, creator Solo', { createdById: 'u_solo' }));
    await addJob(p, 'sx2', JOB('JOB-7202')); await addJob(p, 'sx3', JOB('JOB-7203'));
    const g6b = {};
    for (const [jid, pid] of [['sx2', 'pXt'], ['sx3', 'pXs']]) {
      await safe(p, id => jobMoveForm(jobById(id)), jid); await W(p, 300); await clearToasts(p);
      g6b[pid] = { offered: await safe(p, id => [...document.querySelectorAll('#overlays form[data-pjmove] select[name=to] option')].some(o => o.value === id), pid) };
      await typeIn(p, 'form[data-pjmove]', 'to', pid); await submit(p, 'form[data-pjmove]', 1000);
      g6b[pid].j = (await dbJob(p, jid)).projectId || null; g6b[pid].t = await toasts(p); await closeAll(p);
    }
    check(`${vn} G6b (re-review W4) owner: a TEAM project whose creator is missing / now Solo is offered as a move target and the move saves (no Solo message)`,
      ['pXt', 'pXs'].every(k => g6b[k].offered && g6b[k].j === k && !/Solo user/.test(g6b[k].t)), g6b);
    // G6c (fix round 3, review 12c:256): a project with NO team whose creator record is missing counts as Solo-made (fails closed):
    // not offered, a forced move is refused on the screen; and a project that becomes so on another device after it was chosen is
    // refused in the job write on fresh data. Nothing saved.
    await addProj(p, 'pX0', PROJ('No team, creator gone', { teamId: null, createdById: 'u_gone' }));
    await addJob(p, 'sx4', JOB('JOB-7204'));
    await safe(p, () => jobMoveForm(jobById('sx4'))); await W(p, 300); await clearToasts(p);
    const g6c = { offered: await safe(p, () => [...document.querySelectorAll('#overlays form[data-pjmove] select[name=to] option')].some(o => o.value === 'pX0')) };
    await safe(p, () => { const s = document.querySelector('#overlays form[data-pjmove] select[name=to]'); s.insertAdjacentHTML('beforeend', '<option value="pX0">x</option>'); s.value = 'pX0'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await submit(p, 'form[data-pjmove]', 900);
    g6c.t = await toasts(p); g6c.j = (await dbJob(p, 'sx4')).projectId || null; await closeAll(p);
    await addProj(p, 'pX1', PROJ('Becomes no team, creator gone'));
    await safe(p, () => jobMoveForm(jobById('sx4'))); await W(p, 300); await typeIn(p, 'form[data-pjmove]', 'to', 'pX1');
    await srvUpd(p, 'projects/pX1', { createdById: 'u_gone', teamId: null }); await clearToasts(p);
    await submit(p, 'form[data-pjmove]', 1000);
    g6c.tx = { t: await toasts(p), j: (await dbJob(p, 'sx4')).projectId || null }; await closeAll(p);
    check(`${vn} G6c (fix round 3) owner: a NO-team project whose creator record is missing is not offered, a forced move into it is refused, and one that becomes so on another device is refused in the job write; nothing saved`,
      !g6c.offered && /Solo user's project/.test(g6c.t) && g6c.j === null && /Solo user's project/.test(g6c.tx.t) && g6c.tx.j === null, g6c);
    // G7 (owner decision): Solo moves their own job between their own projects
    await addJob(p, 'so1', JOB('JOB-7211', { technicianId: 'u_solo', teamId: null, projectId: 'pS' }));
    await as(p, 'u_solo'); await page(p, 'pS');
    const g7 = { btn: await safe(p, () => !!document.querySelector('#main [data-pjmovebtn="so1"]')) };
    await click(p, '[data-pjmovebtn="so1"]'); await W(p, 300);
    g7.o = await safe(p, () => [...document.querySelectorAll('#overlays form[data-pjmove] select[name=to] option')].map(o => o.value));
    await typeIn(p, 'form[data-pjmove]', 'to', 'pS2'); await submit(p, 'form[data-pjmove]', 1000);
    g7.j = (await dbJob(p, 'so1')).projectId;
    check(`${vn} G7 Solo: "Move…" on own job; targets = own projects only (no company project); moved pS → pS2`,
      g7.btn && g7.o.includes('pS2') && !g7.o.some(x => ['pM', 'pN', 'pW', 'pj1'].includes(x)) && g7.j === 'pS2', g7);
    await closeAll(p);
    // ======================= H. Retry after a timeout: exactly one audit line / one notice =======================
    await as(p, 'u_owner');
    await addProj(p, 'pR', PROJ('Retry close'));
    await addJob(p, 'rj1', JOB('JOB-7171', Object.assign({ projectId: 'pR' }, DONE)));
    await page(p, 'pR'); await click(p, '[data-pjclosebtn]'); await W(p, 300); await clearToasts(p);
    try { await slow(p, '^projects/[^/]+$', 2500); await submit(p, 'form[data-pjclose]', 2900); } finally { await slow(p, null, 0); }
    const h1 = { t: await toasts(p), form: await form(p, 'form[data-pjclose]'), st: (await dbProj(p, 'pR')).status, au: (await audits(p, 'pR')).length };
    await clearToasts(p); await submit(p, 'form[data-pjclose]', 1000);
    const h1b = { st: (await dbProj(p, 'pR')).status, au: (await audits(p, 'pR')).filter(a => /closed/.test(a.what)).length, form: await form(p, 'form[data-pjclose]'), t: await toasts(p) };
    check(`${vn} H1 close: the write times out (no audit, form stays), arrives late; "Close" again is recognised (lastOp) → closed, EXACTLY ONE audit line`,
      h1.form && h1.au === 0 && h1.st === 'closed' && h1b.st === 'closed' && h1b.au === 1 && !h1b.form && /earlier try/.test(h1b.t), { h1, h1b });
    await as(p, 'u_dispatch'); await page(p, 'pR'); await click(p, '[data-pjreopenbtn]'); await W(p, 300);
    await typeIn(p, 'form[data-pjreopen]', 'r', 'Retry reopen'); await clearToasts(p);
    const hn0 = (await notes(p)).length;
    try { await slow(p, '^projects/[^/]+$', 2500); await submit(p, 'form[data-pjreopen]', 2900); } finally { await slow(p, null, 0); }
    const h2 = { form: await form(p, 'form[data-pjreopen]'), n: (await notes(p)).length - hn0, ro: await safe(p, () => document.querySelector('#overlays form[data-pjreopen] textarea').readOnly) };
    await submit(p, 'form[data-pjreopen]', 1000);
    const h2b = { p: await dbProj(p, 'pR'), au: (await audits(p, 'pR')).filter(a => /reopened/.test(a.what)).length, n: (await notes(p)).length - hn0, form: await form(p, 'form[data-pjreopen]') };
    check(`${vn} H2 dispatcher reopen times out, then "Reopen" again: open, EXACTLY ONE audit line and ONE owner notice (the reason is locked after the first try)`,
      h2.form && h2.n === 0 && h2.ro && h2b.p.status === 'open' && h2b.au === 1 && h2b.n === 1 && !h2b.form, { h2, h2b });
    await as(p, 'u_owner');
    await addJob(p, 'rj2', JOB('JOB-7172', { customerId: 'c2', equipmentId: 'e3' }));
    await safe(p, () => jobMoveForm(jobById('rj2'))); await W(p, 300);
    await typeIn(p, 'form[data-pjmove]', 'to', 'pT'); await submit(p, 'form[data-pjmove]', 400); // confirm step
    try { await slow(p, '^jobs/[^/]+$', 2500); await submit(p, 'form[data-pjmove]', 2900); } finally { await slow(p, null, 0); }
    const h3 = { form: await form(p, 'form[data-pjmove]'), au: (await audits(p, 'pT')).length, j: await dbJob(p, 'rj2') };
    await clearToasts(p); await submit(p, 'form[data-pjmove]', 1000);
    const h3b = { j: await dbJob(p, 'rj2'), au: (await audits(p, 'pT')).length, ev: (await events(p, 'rj2')).filter(e => e.office === true).length, form: await form(p, 'form[data-pjmove]'), t: await toasts(p) };
    check(`${vn} H3 move times out, arrives late; "Move" again is recognised (pjMoveOp) → EXACTLY ONE audit line, ONE office-only timeline line`,
      h3.form && h3.au === 0 && h3.j.projectId === 'pT' && h3b.au === 1 && h3b.ev === 1 && !h3b.form && /earlier try/.test(h3b.t), { h3, h3b });
    // ======================= I. Follow-up fixes S1–S3, S5 =======================
    // I1 (S1): the close times out and arrives; then, AFTER this phone's pre-read saw our close (lastOp), another device reopens
    // the project and adds an open job. The retry must be refused (the job check was skipped because of the pre-read).
    await addProj(p, 'pR2', PROJ('Retry changed'));
    await addJob(p, 'rk1', JOB('JOB-7173', Object.assign({ projectId: 'pR2' }, DONE)));
    await page(p, 'pR2'); await click(p, '[data-pjclosebtn]'); await W(p, 300); await clearToasts(p);
    try { await slow(p, '^projects/[^/]+$', 2500); await submit(p, 'form[data-pjclose]', 2900); } finally { await slow(p, null, 0); }
    const i1a = { form: await form(p, 'form[data-pjclose]'), st: (await dbProj(p, 'pR2')).status };
    await safe(p, () => { window.__cc = createCheck; createCheck = async (path, ms) => { const r = await window.__cc(path, ms);
      if (path === 'projects/pR2') { createCheck = window.__cc; await db.doc('projects/pR2').update({ status: 'open', lastOp: 'op_other' });
        await db.doc('jobs/rk2').set({ refNumber: 'JOB-7175', projectId: 'pR2', customerId: 'c3', status: 'assigned', technicianId: 'u_tech1', teamId: 't_north', scheduledAt: new Date().toISOString() }); }
      return r; }; });
    try { await clearToasts(p); await submit(p, 'form[data-pjclose]', 1000); } finally { await safe(p, () => { if (window.__cc) createCheck = window.__cc; }); }
    const i1 = { a: i1a, st: (await dbProj(p, 'pR2')).status, lo: (await dbProj(p, 'pR2')).lastOp, au: (await audits(p, 'pR2')).filter(a => /closed/.test(a.what)).length, t: await toasts(p) };
    check(`${vn} I1 (S1) close retry: the pre-read saw our earlier try, but the project was changed on another device before the write → refused, still open, no audit`,
      i1a.form && i1a.st === 'closed' && i1.st === 'open' && i1.lo === 'op_other' && i1.au === 0 && /changed on another device — open it again and retry/.test(i1.t), i1);
    await closeAll(p);
    // I2 (S2 + item 8): billing changed on another device; the refusal unlocks the select, and choosing the OLD value then saves
    await addProj(p, 'pBl', PROJ('Bill refuse'));
    await srvUpd(p, 'projects/pBl', { billing: 'job' });
    await page(p, 'pBl'); await click(p, '[data-pjbillbtn]'); await W(p, 300);
    await typeIn(p, 'form[data-pjbill]', 'billing', 'job'); await clearToasts(p); await submit(p, 'form[data-pjbill]', 800);
    const i2a = { t: await toasts(p), dis: await safe(p, () => document.querySelector('#overlays form[data-pjbill] select').disabled), form: await form(p, 'form[data-pjbill]') };
    await typeIn(p, 'form[data-pjbill]', 'billing', 'project'); await clearToasts(p); await submit(p, 'form[data-pjbill]', 800);
    const i2 = { a: i2a, b: (await dbProj(p, 'pBl')).billing, au: (await audits(p, 'pBl')).filter(a => /^Billing changed/.test(a.what)).map(a => a.what), form: await form(p, 'form[data-pjbill]') };
    check(`${vn} I2 (S2, item 8) billing refused ("already"): the select is enabled again; choosing the old value then saves it (old → new from the server value), ONE audit line`,
      /already/.test(i2a.t) && i2a.dis === false && i2a.form && i2.b === 'project' && i2.au.length === 1 && /One invoice per job → One invoice for the whole project/.test(i2.au[0]) && !i2.form, i2);
    await closeAll(p);
    // I3 (S3): a red tag only on this phone's copy (removed on another device) does not refuse a customer switch — read fresh first;
    // if that read fails, the local copy decides (refused).
    await addJob(p, 'st1', JOB('JOB-7174', { customerId: 'c1' }));
    const stale = () => { S.hazards = S.hazards.filter(h => h.id !== 'hzStale'); S.hazards.push({ id: 'hzStale', jobId: 'st1', equipmentId: null, status: 'open', hazardLevel: 'not_immediate', description: 'stale', at: new Date().toISOString() }); };
    await safe(p, stale);
    await safe(p, () => { window.__fh = freshHazards; freshHazards = async () => false; });
    try { await safe(p, () => jobMoveForm(jobById('st1'))); await W(p, 300); await typeIn(p, 'form[data-pjmove]', 'to', 'pM'); await clearToasts(p); await submit(p, 'form[data-pjmove]', 600); }
    finally { await safe(p, () => { if (window.__fh) freshHazards = window.__fh; }); }
    const i3a = { t: await toasts(p), cfm: await form(p, '[data-pjmvconfirm]') }; await closeAll(p);
    await safe(p, stale);
    await safe(p, () => jobMoveForm(jobById('st1'))); await W(p, 300); await typeIn(p, 'form[data-pjmove]', 'to', 'pM'); await clearToasts(p); await submit(p, 'form[data-pjmove]', 700);
    const i3 = { a: i3a, t: await toasts(p), cfm: await form(p, '[data-pjmvconfirm]'), left: await safe(p, () => S.hazards.some(h => h.id === 'hzStale')) };
    check(`${vn} I3 (S3) customer switch: a stale local red tag is cleared by the fresh read → the confirm step opens; when the fresh read fails the local red tag still refuses`,
      /open red tag/.test(i3a.t) && !i3a.cfm && i3.cfm && !/open red tag/.test(i3.t) && i3.left === false, i3);
    await closeAll(p);
    // I4 (item 4): the re-check after a saved move can't read the target → no "Nothing was sent"-type error, just "moved"
    await addJob(p, 'qj1', JOB('JOB-7176'));
    await safe(p, () => { window.__cc = createCheck; window.__ccN = 0; createCheck = async (path, ms) => { if (path === 'projects/pN' && ++window.__ccN >= 2) return { state: 'unknown', error: new Error('offline') }; return window.__cc(path, ms); }; });
    try { await safe(p, () => jobMoveForm(jobById('qj1'))); await W(p, 300); await typeIn(p, 'form[data-pjmove]', 'to', 'pN'); await clearToasts(p); await submit(p, 'form[data-pjmove]', 1000); }
    finally { await safe(p, () => { if (window.__cc) createCheck = window.__cc; }); }
    const i4 = { j: (await dbJob(p, 'qj1')).projectId, t: await toasts(p), n: await safe(p, () => window.__ccN), form: await form(p, 'form[data-pjmove]') };
    check(`${vn} I4 (item 4) move saved, the re-check read fails: only "moved" is shown (no "Nothing was sent" error)`,
      i4.j === 'pN' && i4.n >= 2 && /JOB-7176 moved/.test(i4.t) && !/Nothing was sent|not sent|couldn't|could not/i.test(i4.t) && !i4.form, i4);
    // ======================= P. Privacy (technician) =======================
    await as(p, 'u_tech1');
    const pv = await safe(p, () => ({ n: myNotifs().filter(n => n.kind === 'pjro' || n.projectId).length, txt: myNotifs().map(n => n.message).join(' | ') }));
    check(`${vn} P1 technician: no project notices; no project names, reasons or billing words in their notices`, pv.n === 0 && !/Close test|Retry close|reopen|invoice|Billing/i.test(pv.txt), pv);
    // ======================= X. Joint P3+P4 review (W1): Add units takes the project lock =======================
    // An Add units save holds once("proj:"+pid) like Close / Inactive: the office presses Cancel while the save runs (it keeps
    // running) and then "Close project" on the same phone — the Close is ignored (nothing closed), the units are created.
    // (Fix round 3: the old "unitsGone" part was removed — the test closes the units form itself, so it was always true.)
    await as(p, 'u_owner');
    await addProj(p, 'pZu', PROJ('Lock test'));
    await page(p, 'pZu');
    const x1 = await safe(p, async () => { const sleep = ms => new Promise(r => setTimeout(r, ms)), ch = n => n.dispatchEvent(new Event('change', { bubbles: true }));
      openUnitsForm('pZu'); await sleep(300);
      const f = document.querySelector('#overlays [data-unitsform]');
      f.count.value = '2'; ch(f.count); f.requiredTrade.value = 'hvac'; ch(f.requiredTrade);
      const d = new Date(); d.setDate(d.getDate() + 45); d.setHours(9, 0, 0, 0); f.start.value = toLocalInput(d.toISOString()); ch(f.start);
      const orig = MemDB.prototype.doc; MemDB.prototype.doc = function (path) { const dd = orig.call(this, path);
        if (path === 'projects/pZu') { const g0 = dd.get; dd.get = (...a) => new Promise(r => setTimeout(() => r(g0.apply(dd, a)), 800)); } return dd; };
      try {
        f.requestSubmit(); await sleep(200);
        const busy = ACTIVE_KEYS.has('proj:pZu');
        closeOverlay(); projCloseForm(projectById('pZu')); await sleep(200);
        document.querySelectorAll('.toast').forEach(t => t.remove());
        const cf = document.querySelector('#overlays [data-pjclose]'); if (cf) cf.requestSubmit();
        await sleep(150);
        const t = [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' | ');
        await sleep(3000);
        return { busy, cf: !!cf, t, cfOpen: !!cf && cf.isConnected, status: ((await db.doc('projects/pZu').get()).data() || {}).status, n: (await db.collection('jobs').get()).docs.filter(x => x.data().projectId === 'pZu').length };
      } finally { MemDB.prototype.doc = orig; } });
    await closeAll(p);
    check(`${vn} X1 (W1, re-review W1/W5) Close pressed on the same phone while an Add units save runs: the save holds the project lock, the Close is refused WITH a message ("Another change to this project is still running on this phone"), the project stays open, both units created, and the Close form is still open after the units save ended`,
      x1 && x1.busy && x1.cf && /Another change to this project is still running on this phone — wait a moment and try again/.test(x1.t) && x1.cfOpen && x1.status === 'open' && x1.n === 2, x1);
    // X2 (re-review W1): the other way round — the project lock is held (a Close / Inactive save running on this phone): "Create N
    // job(s)" in Add units says so and writes nothing.
    await addProj(p, 'pZ2', PROJ('Lock test 2'));
    await page(p, 'pZ2');
    const x2 = await safe(p, async () => { const sleep = ms => new Promise(r => setTimeout(r, ms)), ch = n => n.dispatchEvent(new Event('change', { bubbles: true }));
      openUnitsForm('pZ2'); await sleep(300);
      const f = document.querySelector('#overlays [data-unitsform]');
      f.count.value = '2'; ch(f.count); f.requiredTrade.value = 'hvac'; ch(f.requiredTrade);
      const d = new Date(); d.setDate(d.getDate() + 46); d.setHours(9, 0, 0, 0); f.start.value = toLocalInput(d.toISOString()); ch(f.start);
      document.querySelectorAll('.toast').forEach(t => t.remove());
      ACTIVE_KEYS.add('proj:pZ2');
      try { f.requestSubmit(); await sleep(1500); } finally { ACTIVE_KEYS.delete('proj:pZ2'); }
      return { t: [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' | '), open: f.isConnected, btn: !f.querySelector('[data-pusave]').disabled,
        n: (await db.collection('jobs').get()).docs.filter(x => x.data().projectId === 'pZ2').length }; });
    await closeAll(p);
    check(`${vn} X2 (re-review W1) Add units pressed while the project lock is held on this phone: the message is shown, nothing written, the form stays open with its button usable`,
      x2 && /Another change to this project is still running on this phone/.test(x2.t) && x2.open && x2.btn && x2.n === 0, x2);
    const errs = log.filter(l => /pageerror|TypeError|ReferenceError/.test(l));
    check(`${vn} no page errors`, !errs.length, errs.slice(0, 5));
    await ctx.close();
  }
  await b.close();
  const fail = results.filter(r => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} passed`);
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
