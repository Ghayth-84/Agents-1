// pj2: Projects round P2 (reports/PROJECTS-PLAN.md "Job form" + "Data"; ROADMAP "Jobs and Projects"): a job in a project.
// New job form "A single job (default) / Part of a project" (only open + active projects the person may edit; customer locked to
// the project's paying customer; flat job fields projectId / unitLabel / residentName / residentPhone; audit line), a fresh read
// of the project on save (closed / inactive meanwhile → refused, nothing written), the project page job list + "Add job" preset +
// counts, editing a project job (office: unit label / resident; audit, not the job timeline), technicians see no unit label or
// resident data (job page, calendar, lists, search, notices), notices carry the job ref only (Q10), and the paying customer
// lock of a project uses a FRESH read of the jobs. Phone (390x844) + desktop (1280x800).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 200) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 250); };
const toasts = p => safe(p, () => [...document.querySelectorAll('.toast, [class*=toast]')].map(t => t.textContent.trim()).filter(Boolean).join(' | '));
const clearToasts = p => safe(p, () => document.querySelectorAll('.toast').forEach(t => t.remove()));
const dbSet = (p, path, v) => safe(p, async x => { await db.doc(x.path).update(x.v); return true; }, { path, v });
const allJobs = p => safe(p, async () => (await db.collection('jobs').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));
const notes = p => safe(p, async () => (await db.collection('notifications').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));
const audits = p => safe(p, async () => (await db.collection('auditlog').get()).docs.map(d => d.data()).filter(a => a.type === 'project'));
const noHScroll = p => safe(p, () => { const m = document.querySelector('#overlays .modal'); return { ok: document.documentElement.scrollWidth <= document.documentElement.clientWidth && (!m || m.scrollWidth <= m.clientWidth + 1), docW: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
const form = () => [...document.querySelectorAll('#overlays form')].pop();
// Fill the open New job form (in the page). x = {kind, proj, unit, rn, rp, addr, days, hour, tech}
const fillJob = (p, x) => safe(p, x => { const f = [...document.querySelectorAll('#overlays form')].pop();
  if (x.kind !== undefined) { f.projKind.value = x.kind; f.projKind.dispatchEvent(new Event('change')); }
  if (x.proj !== undefined) { f.projectId.value = x.proj; f.projectId.dispatchEvent(new Event('change')); }
  if (x.unit !== undefined) f.unitLabel.value = x.unit; if (x.rn !== undefined) f.residentName.value = x.rn; if (x.rp !== undefined) f.residentPhone.value = x.rp;
  if (x.addr !== undefined) { f.siteAddress.value = x.addr; f.siteAddress.dispatchEvent(new Event('input', { bubbles: true })); }
  const d = new Date(); d.setDate(d.getDate() + (x.days || 10)); d.setHours(x.hour || 10, 0, 0, 0); f.scheduledAt.value = toLocalInput(d.toISOString()); f.scheduledAt.dispatchEvent(new Event('change'));
  if (x.tech !== undefined) { f.technicianId.value = x.tech; f.technicianId.dispatchEvent(new Event('change')); }
  return { cust: f.customerId.value, custDis: f.customerId.disabled, shown: !document.querySelector('#overlays [data-projfields]')?.hidden }; }, x);
const submit = async (p, ms) => { await safe(p, () => [...document.querySelectorAll('#overlays form')].pop().requestSubmit()); await W(p, ms || 1500); };
const closeAll = p => safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
// Slow writes (pattern of t5.js): a matching doc's set / update lands after `ms` (the app gives up after 1.5 s — h3.js), so a
// create times out and arrives late. re = null switches it off.
// deny(p, re): a matching doc's set is refused for good (permission-denied, a hard refusal). re = null switches it off.
// S4: switching both off puts MemDB.prototype.doc back as it was (always done in a finally).
const wrapDoc = () => { if (!window.__origDoc) { window.__origDoc = MemDB.prototype.doc; MemDB.prototype.doc = function (path) { const d = window.__origDoc.call(this, path);
    if (window.__slowRe && window.__slowRe.test(path)) { const s0 = d.set, u0 = d.update;
      d.set = data => new Promise(r => setTimeout(() => r(s0(data)), window.__slowMs));
      d.update = data => new Promise(r => setTimeout(() => r(u0(data)), window.__slowMs)); }
    if (window.__denyRe && window.__denyRe.test(path)) d.set = () => Promise.reject(Object.assign(new Error('Missing or insufficient permissions'), { code: 'permission-denied' }));
    return d; }; } };
const unwrapDoc = () => { if (!window.__slowRe && !window.__denyRe && window.__origDoc) { MemDB.prototype.doc = window.__origDoc; window.__origDoc = null; } };
const slow = (p, re, ms) => p.evaluate(([re, ms, w, u]) => { window.__slowRe = re ? new RegExp(re) : null; window.__slowMs = ms; (0, eval)('(' + w + ')')(); (0, eval)('(' + u + ')')(); }, [re, ms, wrapDoc.toString(), unwrapDoc.toString()]);
const deny = (p, re) => p.evaluate(([re, w, u]) => { window.__denyRe = re ? new RegExp(re) : null; (0, eval)('(' + w + ')')(); (0, eval)('(' + u + ')')(); }, [re, wrapDoc.toString(), unwrapDoc.toString()]);
const UNIT = 'Suite Q-17', RN = 'Zora Testresident', RP = '519-555-0987', ADDR = '310 Richmond St, London, ON';

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
    const n0 = new Set((await notes(p)).map(n => n.id));
    // ======================= A. The New job form: "A single job / Part of a project" =======================
    await as(p, 'u_owner'); await safe(p, () => openJobForm()); await W(p, 500);
    const a1 = await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); const k = f.querySelector('[data-jobkind]');
      const firstField = f.querySelector('.fstep .field');
      return { kind: f.projKind && [...f.projKind.options].map(o => o.value + '=' + o.textContent).join('|'), val: f.projKind?.value, first: firstField && firstField.hasAttribute('data-jobkind'),
        projOpts: f.projectId && [...f.projectId.options].map(o => o.value).join(','), hidden: f.querySelector('[data-projfields]')?.hidden, cust: f.customerId.disabled }; });
    // P6 example data: open + active pj3 and pj4 are offered too; not closed pj2 / pj5, inactive pj6, or the Solo user's pj7.
    check(`${vn} A1 New job form: first choice "A single job (default) / Part of a project"; default single; project fields hidden; only open + active projects (pj1, pj3, pj4 — not closed pj2 / pj5, inactive pj6, Solo-made pj7)`,
      a1.kind === '=A single job (default)|project=Part of a project' && a1.val === '' && a1.first && a1.projOpts === ',pj3,pj1,pj4' && a1.hidden === true && a1.cust === false, a1);
    const a2 = await fillJob(p, { kind: 'project', proj: 'pj1' });
    const a2b = await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); return { addr: f.siteAddress.value, hint: f.querySelector('[data-projcust]')?.textContent, unit: !!f.unitLabel, rn: !!f.residentName, rp: !!f.residentPhone }; });
    check(`${vn} A2 "Part of a project" + pj1: project fields shown; customer locked to the paying customer (Whitmore, c3); empty address starts from the project's site address`,
      a2.cust === 'c3' && a2.custDis === true && a2.shown === true && a2b.addr === ADDR && /Locked: the project's paying customer/.test(a2b.hint || '') && a2b.unit && a2b.rn && a2b.rp, { a2, a2b });
    const a3 = await fillJob(p, { kind: '' });
    check(`${vn} A3 back to "A single job": customer unlocked, project fields hidden`, a3.custDis === false && a3.shown === false, a3);
    const layF = await noHScroll(p);
    check(`${vn} A4 job form with the project choice: no horizontal scroll`, layF.ok, layF);
    await closeAll(p);
    // W3: a customer chosen first fills in its address; "Part of a project" then replaces that auto-filled address with the
    // project's site address. An address the person typed is kept, with a hint showing the project's address.
    await safe(p, () => openJobForm()); await W(p, 400);
    const a6 = await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.customerId.value = 'c1'; f.customerId.dispatchEvent(new Event('change'));
      const before = f.siteAddress.value; f.projKind.value = 'project'; f.projKind.dispatchEvent(new Event('change')); f.projectId.value = 'pj1'; f.projectId.dispatchEvent(new Event('change'));
      return { before, c1: customerById('c1').address, after: f.siteAddress.value, cust: f.customerId.value, hint: !!f.querySelector('[data-projaddr]') }; });
    check(`${vn} A6 (W3) customer c1 first (address auto-filled), then "Part of a project" pj1: customer c3 and the address is the project's site address (not c1's)`,
      a6.before === a6.c1 && !!a6.c1 && a6.after === ADDR && a6.cust === 'c3' && !a6.hint, a6);
    await closeAll(p); await safe(p, () => openJobForm()); await W(p, 400);
    const a7 = await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.siteAddress.value = '77 Own St, London, ON'; f.siteAddress.dispatchEvent(new Event('input', { bubbles: true }));
      f.projKind.value = 'project'; f.projKind.dispatchEvent(new Event('change')); f.projectId.value = 'pj1'; f.projectId.dispatchEvent(new Event('change'));
      return { after: f.siteAddress.value, hint: f.querySelector('[data-projaddr]')?.textContent || '' }; });
    check(`${vn} A7 (W3) an address typed by the person is kept when the project is chosen; a hint shows the project's site address`,
      a7.after === '77 Own St, London, ON' && a7.hint.includes(ADDR) && /typed address is kept/.test(a7.hint), a7);
    // S1: the hint goes once the person edits the address
    const a7b = await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.siteAddress.value = '78 Own St, London, ON'; f.siteAddress.dispatchEvent(new Event('input', { bubbles: true })); return !!f.querySelector('[data-projaddr]'); });
    check(`${vn} A7b (S1) the "typed address is kept" hint is removed when the person edits the address`, a7b === false, a7b);
    await closeAll(p);
    // S3: two test projects of the paying customer c3 — pjB (another site address), pjNo (no site address)
    await safe(p, async () => { for (const [id, sa] of [['pjB', '9 Bravo Rd, London, ON'], ['pjNo', null]]) { const rec = { name: 'Test ' + id, customerId: 'c3', siteAddress: sa, status: 'open', active: true, billing: 'project', billingAt: null, billingBy: null, billingById: null, notes: '', teamId: 't_north', createdAt: new Date().toISOString(), createdBy: 'Test', createdById: 'u_owner', closedAt: null, closedBy: null, closedById: null };
      await db.doc('projects/' + id).set(rec); S.projects.push(Object.assign({ id }, rec)); } });
    await safe(p, () => openJobForm()); await W(p, 400);
    const a8 = await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.customerId.value = 'c1'; f.customerId.dispatchEvent(new Event('change'));
      const before = f.siteAddress.value; f.projKind.value = 'project'; f.projKind.dispatchEvent(new Event('change')); f.projectId.value = 'pjNo'; f.projectId.dispatchEvent(new Event('change'));
      return { before, after: f.siteAddress.value, hint: !!f.querySelector('[data-projaddr]') }; });
    check(`${vn} A8 (S3) customer c1 first (address auto-filled), then a project with NO site address: the auto-filled address is cleared (today's behaviour; owner question W3)`,
      !!a8.before && a8.after === '' && !a8.hint, a8);
    await closeAll(p); await safe(p, () => openJobForm()); await W(p, 400);
    const a9 = await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.projKind.value = 'project'; f.projKind.dispatchEvent(new Event('change'));
      f.projectId.value = 'pj1'; f.projectId.dispatchEvent(new Event('change')); const a = f.siteAddress.value;
      f.projectId.value = 'pjB'; f.projectId.dispatchEvent(new Event('change'));
      return { a, b: f.siteAddress.value, hint: !!f.querySelector('[data-projaddr]') }; });
    check(`${vn} A9 (S3) project A (pj1) then project B: A's auto-filled site address is replaced by B's (no "typed address" hint)`,
      a9.a === ADDR && a9.b === '9 Bravo Rd, London, ON' && !a9.hint, a9);
    await closeAll(p);
    await safe(p, () => { ['pjB', 'pjNo'].forEach(id => delete db.cols.projects[id]); S.projects = S.projects.filter(x => !['pjB', 'pjNo'].includes(x.id)); });
    for (const u of ['u_tech1', 'u_acct']) {
      await as(p, u); const t = await safe(p, () => ({ can: can.createJob(), nj: !!document.querySelector('#nj') }));
      check(`${vn} A5 ${u}: cannot create jobs (no job form, so no project choice)`, t.can === false && !t.nj, t);
    }
    // ======================= B. Create a job in pj1 (owner) =======================
    await as(p, 'u_owner'); await safe(p, () => openJobForm()); await W(p, 500); await clearToasts(p);
    const jobs0 = (await allJobs(p)).length;
    await fillJob(p, { kind: 'project', proj: 'pj1', unit: UNIT, rn: RN, rp: RP, addr: ADDR, days: 10, hour: 10, tech: 'u_tech1' });
    // the locked customer can't be changed by unlocking the select by hand: the saved customer is the project's
    await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.customerId.disabled = false; f.customerId.value = 'c1'; });
    await submit(p, 2000);
    const tb = await toasts(p);
    const nj = (await allJobs(p)).filter(j => j.unitLabel === UNIT);
    const j1 = nj[0] || {};
    const flat = ['projectId', 'unitLabel', 'residentName', 'residentPhone'].every(k => typeof j1[k] === 'string');
    check(`${vn} B1 job created in the project: flat fields projectId / unitLabel / residentName / residentPhone; customer = the project's paying customer (c3, not the hand-picked c1); one job`,
      /created/.test(tb) && nj.length === 1 && (await allJobs(p)).length === jobs0 + 1 && j1.projectId === 'pj1' && j1.unitLabel === UNIT && j1.residentName === RN && j1.residentPhone === RP && flat && j1.customerId === 'c3' && j1.siteAddress === ADDR && j1.technicianId === 'u_tech1' && j1.status === 'assigned',
      { tb, n: nj.length, j1 });
    const au = (await audits(p)).filter(a => a.jobId === j1.id);
    check(`${vn} B2 audit log: "Job <ref> added to the project Richmond Towers (example)." — no unit label or resident data`,
      au.length === 1 && au[0].projectId === 'pj1' && au[0].what === `Job ${j1.refNumber} added to the project Richmond Towers (example).` && !au[0].what.includes(UNIT) && !au[0].what.includes(RN), au);
    const nB = (await notes(p)).filter(n => !n0.has(n.id) && n.jobId === j1.id);
    check(`${vn} B3 notice to the technician: job ref only ("New job <ref> for you · …"), no project name, unit label or resident (Q10)`,
      nB.length === 1 && nB[0].toUser === 'u_tech1' && nB[0].message.startsWith(`New job ${j1.refNumber} for you`) && !/Richmond Towers|Suite|Zora|0987/.test(nB[0].message), nB);
    const ev = await safe(p, async id => (await db.collection('jobs/' + id + '/events').get()).docs.map(d => d.data().note || ''), j1.id);
    check(`${vn} B4 job timeline (technicians read it): no project name, unit label or resident data`, Array.isArray(ev) && ev.length >= 1 && !ev.some(t => /Richmond Towers|Suite Q|Zora|0987/.test(t)), ev);
    // a single job (default) has no project fields at all (records of ordinary jobs unchanged)
    await closeAll(p); await safe(p, () => openJobForm()); await W(p, 500);
    await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.customerId.value = 'c4'; f.customerId.dispatchEvent(new Event('change')); });
    await fillJob(p, { addr: '9 Single St, London, ON', days: 11, hour: 9, tech: 'u_tech1' }); await submit(p, 2000);
    const sj = (await allJobs(p)).find(j => j.siteAddress === '9 Single St, London, ON') || {};
    check(`${vn} B5 a single job (default): no projectId / unitLabel / resident keys on the record`, sj.id && !['projectId', 'unitLabel', 'residentName', 'residentPhone'].some(k => k in sj), sj);
    await closeAll(p);
    // ======================= C. Fresh read of the project on save =======================
    for (const [k, v, back] of [['closed', { status: 'closed' }, { status: 'open' }], ['inactive', { active: false }, { active: true }], ['moved out of the Team Leader\'s teams', { teamId: 't_elec' }, { teamId: 't_north' }]]) {
      const who = k.startsWith('moved') ? 'u_super' : 'u_owner';
      await as(p, who); await safe(p, () => openJobForm()); await W(p, 500); await clearToasts(p);
      const before = (await allJobs(p)).length;
      await fillJob(p, { kind: 'project', proj: 'pj1', unit: 'Unit C ' + k, addr: ADDR, days: 12, hour: 9, tech: 'u_tech1' });
      await dbSet(p, 'projects/pj1', v);
      await submit(p, 1500);
      const t = await toasts(p); const after = (await allJobs(p)).length; const formOpen = await safe(p, () => !!document.querySelector('#overlays form'));
      await dbSet(p, 'projects/pj1', back); await safe(p, b => Object.assign(projectById('pj1'), b), back);
      check(`${vn} C1 project ${k} meanwhile (in the db): job refused with a clear message, nothing written`, /closed, made inactive, removed or moved out of your teams meanwhile — the job was not created/.test(t) && after === before && formOpen, { t, before, after, formOpen });
      await closeAll(p);
    }
    // the paying customer changed meanwhile (a project with no jobs yet) → refused
    await as(p, 'u_owner');
    await safe(p, async () => { const rec = { name: 'Fresh test project', customerId: 'c2', siteAddress: null, status: 'open', active: true, billing: 'project', billingAt: null, billingBy: null, billingById: null, notes: '', teamId: 't_north', createdAt: new Date().toISOString(), createdBy: 'Test', createdById: 'u_owner', closedAt: null, closedBy: null, closedById: null };
      await db.doc('projects/pjf').set(rec); S.projects.push(Object.assign({ id: 'pjf' }, rec)); });
    await safe(p, () => openJobForm()); await W(p, 500); await clearToasts(p);
    await fillJob(p, { kind: 'project', proj: 'pjf', addr: '1 Fresh St, London, ON', days: 12, hour: 11, tech: 'u_tech1' });
    await dbSet(p, 'projects/pjf', { customerId: 'c1' });
    const c2b = (await allJobs(p)).length; await submit(p, 1500);
    const c2t = await toasts(p); const c2a = (await allJobs(p)).length;
    check(`${vn} C2 the project's paying customer changed meanwhile: job refused ("paying customer was changed meanwhile"), nothing written`, /paying customer was changed meanwhile — the job was not created/.test(c2t) && c2a === c2b, { c2t, c2b, c2a });
    await closeAll(p);
    // ======================= D. Project page: job list, "Add job", counts =======================
    await as(p, 'u_owner'); await safe(p, () => openProject('pj1')); await W(p, 300);
    const d1 = await safe(p, () => { const w = document.querySelector('#main [data-projpage]');
      return { rows: [...w.querySelectorAll('[data-pjob]')].map(r => r.dataset.pjob), units: [...w.querySelectorAll('[data-unitlabel]')].map(x => x.textContent), add: !!w.querySelector('#pjAddJob'), pills: [...w.querySelectorAll('[data-projcounts] [data-pc]')].map(x => x.textContent.trim()).join('|'), jrow: w.querySelectorAll('[data-projunits] .jrow').length }; });
    check(`${vn} D1 owner, project page: the project's jobs as job rows (3 example jobs + the new one), unit labels shown, "Add job", count "4 open"`,
      d1.rows && d1.rows.length === 4 && ['j11', 'j12', 'j13', j1.id].every(x => d1.rows.includes(x)) && d1.jrow === 4 && d1.units.includes(UNIT) && d1.units.includes('Unit 101') && d1.add && d1.pills === '4 open', d1);
    const layP = await noHScroll(p);
    check(`${vn} D2 project page with jobs: no horizontal scroll`, layP.ok, layP);
    await p.click('#pjAddJob'); await W(p, 500);
    const d3 = await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); return f && { kind: f.projKind?.value, proj: f.projectId?.value, cust: f.customerId.value, dis: f.customerId.disabled, shown: !f.querySelector('[data-projfields]')?.hidden }; });
    check(`${vn} D3 "Add job" opens the job form preset to "Part of a project" with this project chosen (customer locked)`, d3 && d3.kind === 'project' && d3.proj === 'pj1' && d3.cust === 'c3' && d3.dis && d3.shown, d3);
    await fillJob(p, { unit: 'Unit 402', addr: ADDR, days: 13, hour: 10, tech: 'u_tech1' }); await submit(p, 2000);
    const d4j = (await allJobs(p)).find(j => j.unitLabel === 'Unit 402') || {};
    await safe(p, () => openProject('pj1')); await W(p, 300);
    const d4 = await safe(p, () => [...document.querySelectorAll('#main [data-projcounts] [data-pc]')].map(x => x.textContent.trim()).join('|'));
    await safe(p, () => { S.view.projectId = null; go('projects'); }); await W(p, 300);
    const d4l = await safe(p, () => [...document.querySelectorAll('#main [data-proj="pj1"] [data-pc]')].map(x => x.textContent.trim()).join('|'));
    check(`${vn} D4 job added from "Add job" is in pj1; counts update on the page and in the list (5 open)`, d4j.projectId === 'pj1' && d4 === '5 open' && d4l === '5 open', { d4j: d4j.id, d4, d4l });
    // Team Leader: a project job outside their teams is not listed, only counted
    await safe(p, () => { const base = Object.assign({}, jobById('j13')); S.jobs.push(Object.assign(base, { id: 'tpj_out', refNumber: 'JOB-9101', technicianId: 'u_tech2', teamId: 't_elec', unitLabel: 'Unit OUT' })); });
    await as(p, 'u_super'); await safe(p, () => openProject('pj1')); await W(p, 300);
    const d5 = await safe(p, () => { const w = document.querySelector('#main [data-projpage]'); return w && { rows: [...w.querySelectorAll('[data-pjob]')].map(r => r.dataset.pjob), out: w.querySelector('[data-projoutside]')?.textContent, add: !!w.querySelector('#pjAddJob'), t: w.textContent }; });
    await safe(p, () => { S.jobs = S.jobs.filter(j => j.id !== 'tpj_out'); });
    // the 3 example jobs (Sam Reyes, Electrical crew) + the test job are outside the North crew Team Leader's teams
    check(`${vn} D5 Team Leader (Q11 a): lists only the jobs in their teams (the 2 Jordan Cole jobs); the others only as "4 more job(s) outside your teams"; may add jobs (own team project)`,
      d5 && d5.rows.length === 2 && d5.rows.includes(j1.id) && d5.rows.includes(d4j.id) && !d5.rows.includes('tpj_out') && /4 more job\(s\) outside your teams/.test(d5.out || '') && !/Unit OUT|JOB-9101|Unit 101/.test(d5.t) && d5.add, d5);
    await as(p, 'u_acct'); await safe(p, () => openProject('pj1')); await W(p, 300);
    const d6 = await safe(p, () => { const w = document.querySelector('#main [data-projpage]'); return w && { rows: w.querySelectorAll('[data-pjob]').length, add: !!w.querySelector('#pjAddJob') }; });
    await as(p, 'u_owner'); await safe(p, () => openProject('pj2')); await W(p, 300);
    const d7 = await safe(p, () => ({ page: !!document.querySelector('#main [data-projpage="pj2"]'), add: !!document.querySelector('#pjAddJob') }));
    check(`${vn} D6 accountant: sees the job list (read only), no "Add job"; closed project: no "Add job"`, d6 && d6.rows === 5 && !d6.add && d7.page && !d7.add, { d6, d7 });
    // D6b (owner decision "Solo projects"): only the Solo who made a project may add jobs to it. The owner sees a Solo-made project but
    // gets no "Add job"; the job form does not offer it; a forced choice of it is refused on save (nothing written).
    await safe(p, async () => { const rec = { name: 'Solo own project', customerId: 'c3', siteAddress: null, status: 'open', active: true, billing: 'project', billingAt: null, billingBy: null, billingById: null, notes: '', teamId: null, createdAt: new Date().toISOString(), createdBy: 'Ryan Tate', createdById: 'u_solo', closedAt: null, closedBy: null, closedById: null };
      await db.doc('projects/pjSolo').set(rec); S.projects = S.projects.filter(q => q.id !== 'pjSolo'); S.projects.push(Object.assign({ id: 'pjSolo' }, rec)); });
    await as(p, 'u_owner'); await safe(p, () => openProject('pjSolo')); await W(p, 300);
    const d8 = await safe(p, () => ({ page: !!document.querySelector('#main [data-projpage="pjSolo"]'), add: !!document.querySelector('#pjAddJob') }));
    await safe(p, () => openJobForm()); await W(p, 400); await clearToasts(p);
    d8.offered = await safe(p, () => [...[...document.querySelectorAll('#overlays form')].pop().projectId.options].some(o => o.value === 'pjSolo'));
    const d8n0 = (await allJobs(p)).filter(j => j.projectId === 'pjSolo').length;
    await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); if (![...f.projectId.options].some(o => o.value === 'pjSolo')) f.projectId.appendChild(Object.assign(document.createElement('option'), { value: 'pjSolo', textContent: 'Solo own project' })); });
    await fillJob(p, { kind: 'project', proj: 'pjSolo', addr: '1 Solo Ln, London, ON', days: 44 });
    await safe(p, () => [...document.querySelectorAll('#overlays form')].pop().requestSubmit()); await W(p, 1200);
    d8.err = await safe(p, () => [...document.querySelectorAll('#overlays .field-err, #overlays [data-ferr], #overlays .err')].map(x => x.textContent).join(' ') + ' ' + [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' '));
    d8.n = (await allJobs(p)).filter(j => j.projectId === 'pjSolo').length - d8n0;
    await closeAll(p);
    check(`${vn} D6b owner on a Solo-made project: sees it, no "Add job"; the job form does not offer it; a forced choice is refused on save, nothing written`,
      d8.page && !d8.add && !d8.offered && d8.n === 0 && /Choose an open project you can add jobs to/.test(d8.err), d8);
    // D6c (re-review item 7): the Solo-only rule is about ADDING. The owner can still EDIT an existing job inside a Solo-made (no-team)
    // project: the edit saves, the job stays in the project.
    await safe(p, async () => { const src = jobById('j11'), at = new Date(Date.now() + 47 * 864e5).toISOString();
      const rec = Object.assign({}, src, { refNumber: 'JOB-1990', projectId: 'pjSolo', unitLabel: 'Solo U1', residentName: null, residentPhone: null, technicianId: null, teamId: null,
        supervisorId: null, supervisionType: null, g3Task: null, equipmentId: null, scheduledAt: at, status: 'assigned', createdAt: new Date().toISOString() }); delete rec.id;
      await db.doc('jobs/jSoloE').set(rec); S.jobs = S.jobs.filter(q => q.id !== 'jSoloE'); S.jobs.push(Object.assign({ id: 'jSoloE' }, rec)); S.jobSub.jSoloE = S.jobSub.jSoloE || emptySub(); });
    await as(p, 'u_owner'); await safe(p, () => openJobForm(jobById('jSoloE'))); await W(p, 500); await clearToasts(p);
    const d9 = { form: await safe(p, () => !!document.querySelector('#overlays form') && !![...document.querySelectorAll('#overlays form')].pop().unitLabel) };
    await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.unitLabel.value = 'Solo U1A'; f.unitLabel.dispatchEvent(new Event('input', { bubbles: true })); });
    await submit(p, 1500);
    d9.t = await toasts(p); d9.j = await safe(p, async () => (await db.doc('jobs/jSoloE').get()).data()); d9.open = await safe(p, () => !!document.querySelector('#overlays form'));
    await closeAll(p);
    check(`${vn} D6c (re-review item 7) owner EDITS an existing job inside a Solo-made no-team project: saved ("Job updated"), unit label changed, still in the project`,
      d9.form && /Job updated/.test(d9.t) && d9.j && d9.j.unitLabel === 'Solo U1A' && d9.j.projectId === 'pjSolo' && !d9.open, { form: d9.form, t: d9.t, unit: d9.j && d9.j.unitLabel, pj: d9.j && d9.j.projectId, open: d9.open });
    // ======================= E. Edit a project job (office) =======================
    await as(p, 'u_owner'); await safe(p, () => openJobForm(jobById('j11'))); await W(p, 500); await clearToasts(p);
    const e1 = await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); return { proj: f.querySelector('[data-jobproj]')?.textContent, kind: !!f.projKind, dis: f.customerId.disabled, cust: f.customerId.value, unit: f.unitLabel?.value, rn: f.residentName?.value, rp: f.residentPhone?.value }; });
    check(`${vn} E1 edit a project job: the project is shown (not changeable), customer locked, unit label / resident fields filled`,
      /Richmond Towers \(example\)/.test(e1.proj || '') && !e1.kind && e1.dis && e1.cust === 'c3' && e1.unit === 'Unit 101' && e1.rn === 'Hana Okafor (example)' && e1.rp === '519-555-0301', e1);
    await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.unitLabel.value = 'Unit 101A'; f.residentPhone.value = '519-555-0311'; f.unitLabel.dispatchEvent(new Event('input', { bubbles: true })); });
    await submit(p, 1500);
    const e2 = { t: await toasts(p), j: await safe(p, async () => (await db.doc('jobs/j11').get()).data()), au: (await audits(p)).filter(a => a.jobId === 'j11'),
      ev: await safe(p, async () => (await db.collection('jobs/j11/events').get()).docs.map(d => d.data().note || '')) };
    check(`${vn} E2 saved: unit label + resident phone changed (flat), project and customer kept; one audit line "JOB-1011: unit label, resident phone changed." (no values); nothing in the job timeline`,
      /Job updated/.test(e2.t) && e2.j.unitLabel === 'Unit 101A' && e2.j.residentPhone === '519-555-0311' && e2.j.residentName === 'Hana Okafor (example)' && e2.j.projectId === 'pj1' && e2.j.customerId === 'c3'
      && e2.au.length === 1 && e2.au[0].what === 'JOB-1011: unit label, resident phone changed.' && !e2.ev.some(t => /unit|resident|0311/i.test(t)), e2);
    // a single job's edit form has no project fields
    await closeAll(p); await safe(p, () => openJobForm(jobById('j3'))); await W(p, 400);
    const e3 = await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); return { kind: !!f.projKind, proj: !!f.querySelector('[data-jobproj]'), unit: !!f.unitLabel, dis: f.customerId.disabled }; });
    check(`${vn} E3 a single job's edit form: no project choice / fields, customer not locked by a project`, !e3.kind && !e3.proj && !e3.unit && !e3.dis, e3);
    await closeAll(p);
    // W1: the customer lock of an existing project job holds on save too (the select unlocked by hand, another customer chosen)
    // S1: the Edit subtitle says where unit / resident changes go
    await safe(p, () => openJobForm(jobById('j11'))); await W(p, 400); await clearToasts(p);
    const e4s = await safe(p, () => [...document.querySelectorAll('#overlays form')].pop().querySelector('.mh .hint')?.textContent);
    await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.customerId.disabled = false; f.customerId.value = 'c1'; f.customerId.dispatchEvent(new Event('change')); });
    await submit(p, 1500);
    const e4 = { t: await toasts(p), cust: await safe(p, async () => (await db.doc('jobs/j11').get()).data().customerId), open: await safe(p, () => !!document.querySelector('#overlays form')) };
    check(`${vn} E4 (W1) project job, customer select unlocked by hand and changed to c1: save refused ("customer is the project's paying customer"), the job keeps c3`,
      /part of a project: the customer is the project's paying customer and can't be changed here/.test(e4.t) && e4.cust === 'c3' && e4.open, e4);
    check(`${vn} E5 (S1) Edit subtitle of a project job: "Unit and resident changes go to the audit log (office only)."`, /Unit and resident changes go to the audit log \(office only\)\./.test(e4s || ''), e4s);
    await closeAll(p);
    // ======================= F. Technician: no unit label / resident data anywhere =======================
    // the new job (unit label "Suite Q-17", address without it) moved to 1 hour from now: inside the address window
    await safe(p, async id => { const at = new Date(Date.now() + 3600000).toISOString(); await db.doc('jobs/' + id).update({ scheduledAt: at }); jobById(id).scheduledAt = at; }, j1.id);
    await as(p, 'u_tech1');
    // P5 (owner OQ1-OQ4): the technician's job page INSIDE the window may show the project name, the unit label, the resident's
    // initials and "Call resident" (tel: link only); the Up next card may carry the resident tel: link. Those elements are left out
    // of the scan (drop); everything else must still be free of the unit label and resident data. The full resident name never
    // shows. The project NAME is allowed (job page chip + list rows, OQ3), so it is no longer in BAD (notices: G1 below).
    const BAD = [UNIT, RN, RP, 'Hana Okafor', '519-555-0301', '519-555-0311', 'Victor Lindqvist', '519-555-0302', 'Unit 101A', '519-555-0221'];
    const leaks = async (where, drop) => { const t = await safe(p, drop => { const hid = new Set(); (drop || []).forEach(s => document.querySelectorAll(s).forEach(e => { hid.add(e); e.querySelectorAll('*').forEach(c => hid.add(c)); }));
      const keep = [...hid].map(e => [e, e.style.display]); keep.forEach(([e]) => { e.style.display = 'none'; });
      const out = document.body.innerText + ' ' + [...document.body.querySelectorAll('*')].filter(e => !hid.has(e) && !/^(SCRIPT|STYLE)$/.test(e.tagName)).map(e => [...e.attributes].map(a => a.value).join(' ') + (e.value !== undefined ? ' ' + e.value : '')).join(' ');
      keep.forEach(([e, d]) => { e.style.display = d; }); return out; }, drop); return BAD.filter(x => String(t).includes(x)).map(x => where + ': ' + x); };
    const JP = ['#main [data-resunit]', '#main [data-rescall]'], UP = ['.upnext [data-rescall]'];
    const found = [];
    await safe(p, id => openJob(id), j1.id); await W(p, 400);
    const fj = await safe(p, () => ({ page: !!document.querySelector('#main'), ref: document.querySelector('#main')?.textContent.includes('JOB-') }));
    fj.p5 = await safe(p, () => ({ chip: document.querySelector('#main [data-projchip]')?.textContent.trim(), unit: document.querySelector('#main [data-resunit]')?.textContent.trim(), name: document.querySelector('#main [data-resname]')?.textContent.trim(), call: document.querySelector('#main [data-rescall]')?.getAttribute('href') }));
    found.push(...await leaks('job page (in window)', JP));
    for (const tab of ['overview', 'notes', 'timeline', 'details']) { await safe(p, ([id, t]) => openJob(id, t), [j1.id, tab]); await W(p, 200); found.push(...await leaks('job page tab ' + tab, JP)); }
    await safe(p, () => openJob('j11')); await W(p, 300); found.push(...await leaks('job page j11'));
    for (const t of ['dashboard', 'jobs', 'calendar', 'archive']) { await safe(p, x => go(x), t); await W(p, 300); found.push(...await leaks(t, UP)); }
    await safe(p, () => { S.ui.jobsF = 'all'; go('jobs'); }); await W(p, 300); found.push(...await leaks('jobs (all)'));
    for (const q of ['Suite', 'Zora', '0987', 'Hana', 'Unit 1', 'Richmond', 'JOB-']) {
      const r = await safe(p, x => { openPalette(); const i = document.querySelector('#palIn'); i.value = x; i.dispatchEvent(new Event('input')); const t = document.querySelector('#palRes').innerText; const hits = [...document.querySelectorAll('#palRes .it')].length; closeOverlay(); return { t, hits }; }, q);
      BAD.filter(x => String(r.t).includes(x)).forEach(x => found.push('search "' + q + '": ' + x));
      if (['Suite', 'Zora', '0987', 'Hana'].includes(q) && r.hits) found.push('search "' + q + '" found ' + r.hits + ' item(s)');
    }
    const tn = await safe(p, () => S.notifications.map(n => n.message).join(' || '));
    BAD.filter(x => String(tn).includes(x)).forEach(x => found.push('notices: ' + x));
    // Sam Reyes: the technician of the example project jobs j11-j13 (with resident data)
    await as(p, 'u_tech2');
    for (const id of ['j11', 'j12', 'j13']) { await safe(p, x => openJob(x), id); await W(p, 250); found.push(...(await leaks('u_tech2 job page ' + id))); }
    for (const t of ['dashboard', 'jobs', 'calendar']) { await safe(p, x => { S.ui.jobsF = 'all'; go(x); }, t); await W(p, 300); found.push(...(await leaks('u_tech2 ' + t, UP)));
      if (t === 'jobs') fj.listPj = await safe(p, () => [...document.querySelectorAll('#main [data-projname]')].length); }
    for (const q of ['Hana', 'Victor', '0301', 'Unit 1']) { const r = await safe(p, x => { openPalette(); const i = document.querySelector('#palIn'); i.value = x; i.dispatchEvent(new Event('input')); const t = document.querySelector('#palRes').innerText; closeOverlay(); return t; }, q); BAD.filter(x => String(r).includes(x)).forEach(x => found.push('u_tech2 search "' + q + '": ' + x)); }
    const tn2 = await safe(p, () => S.notifications.map(n => n.message).join(' || ')); BAD.filter(x => String(tn2).includes(x)).forEach(x => found.push('u_tech2 notices: ' + x));
    check(`${vn} F1 technicians (Jordan Cole: new job; Sam Reyes: example project jobs): job page (all tabs, inside the address window) shows the project name, unit label, resident INITIALS and a "Call resident" tel: link only (P5); never the full resident name; Today, My jobs, calendar, archive, search and notices show NO unit label or resident data (project name allowed in list rows)`,
      fj.page && found.length === 0 && fj.p5 && /Richmond Towers/.test(fj.p5.chip || '') && fj.p5.unit === UNIT && fj.p5.name === 'Resident Z. T.' && fj.p5.call === 'tel:' + RP && fj.listPj > 0, { found, fj });
    // ======================= G. Notices: job ref only =======================
    const nAll = (await notes(p)).filter(n => !n0.has(n.id));
    const nBad = nAll.filter(n => /Richmond Towers|Fresh test project|Suite Q|Unit \d|Unit C|Zora|Hana|Victor|0987|030\d|0311/.test(n.message));
    check(`${vn} G1 every notice sent during this test carries the job ref only (no project name, unit label or resident data)`, nAll.length >= 2 && nBad.length === 0, { n: nAll.length, nBad });
    // ======================= H. Paying customer lock: FRESH read of the jobs =======================
    await as(p, 'u_owner');
    // pjf has no job in S.jobs; a job of pjf exists only in the db (added on another device)
    await safe(p, async () => { const j = Object.assign({}, jobById('j13')); delete j.id; j.projectId = 'pjf'; j.refNumber = 'JOB-9201'; j.customerId = 'c1'; await db.doc('jobs/tpj_db').set(j); });
    await safe(p, () => openProject('pjf')); await W(p, 300); await clearToasts(p);
    await p.click('#edProj'); await W(p, 300);
    const h0 = await safe(p, () => document.querySelector('#pjCust').disabled);
    await p.selectOption('#pjCust', 'c4'); await p.click('#overlays [data-projform] button.primary'); await W(p, 1000);
    const h1t = await toasts(p); const h1d = await safe(p, async () => (await db.doc('projects/pjf').get()).data().customerId);
    check(`${vn} H1 customer change on a project whose job exists only in the db (fresh read at save): refused ("can't be changed once the project has jobs"), nothing written`,
      h0 === false && /can't be changed once the project has jobs — nothing was saved/.test(h1t) && h1d === 'c1', { h0, h1t, h1d });
    await safe(p, () => { delete db.cols.jobs.tpj_db; }); await clearToasts(p);
    await p.click('#overlays [data-projform] button.primary'); await W(p, 1000);
    const h2t = await toasts(p); const h2d = await safe(p, async () => (await db.doc('projects/pjf').get()).data().customerId);
    check(`${vn} H2 with no job (fresh read): the customer change is saved`, /Project saved/.test(h2t) && h2d === 'c4', { h2t, h2d });
    await closeAll(p);
    // ======================= I. XSS: an HTML unit label is shown as text on the project page =======================
    await safe(p, () => { jobById('j13').unitLabel = '<img src=x onerror="window.__x=1">'; openProject('pj1'); }); await W(p, 300);
    const xi = await safe(p, () => ({ img: !!document.querySelector('#main img[src="x"]'), t: [...document.querySelectorAll('#main [data-unitlabel]')].map(x => x.textContent).join('|'), x: window.__x }));
    await safe(p, () => { jobById('j13').unitLabel = 'Unit 201'; render(); });
    check(`${vn} I1 XSS: an HTML unit label shows as text on the project page; no script ran`, !xi.img && xi.t.includes('<img src=x') && xi.x === undefined, xi);
    // ======================= J. W2: a project job whose create times out and arrives late =======================
    await as(p, 'u_owner'); await safe(p, () => openJobForm()); await W(p, 500); await clearToasts(p);
    const LU = 'Unit LATE', LRN = 'Lena Lateresident', LRP = '519-555-0444';
    await fillJob(p, { kind: 'project', proj: 'pj1', unit: LU, rn: LRN, rp: LRP, addr: ADDR, days: 14, hour: 9, tech: 'u_tech1' });
    try { await slow(p, '^jobs/[^/]+$', 2500); await submit(p, 2600); await W(p, 1500); }
    finally { await slow(p, null, 0); }
    const lateJobs = async () => (await allJobs(p)).filter(j => j.residentPhone === LRP);
    const j1a = { jobs: await lateJobs(), f: await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); return f && { kd: f.projKind.disabled, pd: f.projectId.disabled, hint: !!f.querySelector('[data-projtried]'), kind: f.projKind.value, proj: f.projectId.value }; }) };
    const lj = j1a.jobs[0] || {};
    check(`${vn} J1 (W2) project job create timed out (arrived late): form stays open; "single job / part of a project" and the project are locked`,
      j1a.jobs.length === 1 && lj.projectId === 'pj1' && lj.unitLabel === LU && j1a.f && j1a.f.kd && j1a.f.pd && j1a.f.hint && j1a.f.kind === 'project' && j1a.f.proj === 'pj1', j1a);
    // the lock unlocked by hand and switched to "A single job": refused, form set back to the stored choice, nothing written
    await clearToasts(p);
    await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.projKind.disabled = false; f.projKind.value = ''; f.projKind.dispatchEvent(new Event('change')); });
    await submit(p, 1500);
    const j2 = { t: await toasts(p), jobs: await lateJobs(), f: await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); return f && { kd: f.projKind.disabled, kind: f.projKind.value, proj: f.projectId.value, shown: !f.querySelector('[data-projfields]').hidden, rn: f.residentName.value }; }) };
    check(`${vn} J2 (W2) retry switched to "A single job" by hand: refused ("already created … as part of the project"), form set back to the project + locked, typed resident kept, still ONE job with its resident data`,
      /An earlier try already created JOB-\d+ as part of the project Richmond Towers \(example\)\. That can't be changed now/.test(j2.t) && j2.jobs.length === 1 && j2.jobs[0].residentName === LRN && j2.jobs[0].projectId === 'pj1'
      && j2.f && j2.f.kd && j2.f.kind === 'project' && j2.f.proj === 'pj1' && j2.f.shown && j2.f.rn === LRN, j2);
    // retry with a newer unit label and the resident name cleared: the earlier job is used (formCid), the newer unit label is
    // filled into Edit, the empty resident name is NOT filled in (would erase the stored one); one "added to the project" line
    await clearToasts(p);
    await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.unitLabel.value = 'Unit LATE2'; f.residentName.value = ''; f.unitLabel.dispatchEvent(new Event('input', { bubbles: true })); });
    await submit(p, 2000);
    const j3jobs = await lateJobs(); const j3j = j3jobs[0] || {};
    const j3 = { t: await toasts(p), n: j3jobs.length, j: j3j, au: (await audits(p)).filter(a => a.jobId === j3j.id && /added to the project/.test(a.what)).length,
      created: await safe(p, async id => (await db.collection('jobs/' + id + '/events').get()).docs.filter(d => d.data().type === 'created').length, j3j.id),
      f: await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); return f && { edit: /Save changes/.test(f.textContent), unit: f.unitLabel?.value, rn: f.residentName?.value, rp: f.residentPhone?.value }; }) };
    check(`${vn} J3 (W2) retry: ONE job (the late one, unchanged), "created" once, exactly one "added to the project" audit line; Edit form open with the newer unit label filled in, the stored resident name NOT emptied; toast: resident name "change by hand with Edit"`,
      j3.n === 1 && j3j.unitLabel === LU && j3j.residentName === LRN && j3.au === 1 && j3.created === 1 && j3.f && j3.f.edit && j3.f.unit === 'Unit LATE2' && j3.f.rn === LRN && j3.f.rp === LRP
      && /Your newer changes \(unit label, resident name\) were NOT saved yet/.test(j3.t) && /unit label: filled in below/.test(j3.t) && /resident name: change by hand with Edit/.test(j3.t), j3);
    await clearToasts(p); await submit(p, 1500);
    const j4 = (await lateJobs())[0] || {};
    check(`${vn} J4 (W2) Save changes on that Edit form: unit label updated, resident data kept`, j4.unitLabel === 'Unit LATE2' && j4.residentName === LRN && j4.residentPhone === LRP && j4.projectId === 'pj1', j4);
    await closeAll(p);
    // J5 (W1 b): a form with NO project choice whose kept job id points at that stored project job (e.g. a restored draft):
    // the stored job is accepted — never a false "the form was set back to it", no project fields listed as "newer changes"
    await clearToasts(p);
    await safe(p, () => { window.__keepP = S.projects; S.projects = []; openJobForm(); S.projects = window.__keepP; }); await W(p, 400);
    await safe(p, id => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.customerId.value = 'c3'; f.customerId.dispatchEvent(new Event('change')); f._cids = f._cids || {}; f._cids.job = { id, tried: true }; }, lj.id);
    const j5pk = await safe(p, () => !![...document.querySelectorAll('#overlays form')].pop().projKind);
    await fillJob(p, { addr: ADDR, days: 14, hour: 9, tech: 'u_tech1' }); await submit(p, 2000);
    const j5 = { pk: j5pk, t: await toasts(p), n: (await lateJobs()).length, all: (await allJobs(p)).filter(j => j.id === lj.id).length };
    check(`${vn} J5 (W1 b) form with no project choice, kept id = a stored project job: accepted (no "set back" message, no project / unit / resident listed as newer changes), still ONE job`,
      j5.pk === false && !/set back/.test(j5.t) && /JOB-\d+/.test(j5.t) && !/project|unit label|resident/.test((j5.t.match(/Your newer changes \(([^)]*)\)/) || [])[1] || '') && j5.n === 1 && j5.all === 1, j5);
    await closeAll(p);
    // ======================= K. W1: late project-job create, then the project can no longer take jobs before the retry =======================
    // (a) closed / made inactive / (PART 1) read only for this person: the retry accepts the stored job — ONE job, the follow-ups
    // (created timeline entry, project audit line, technician notice, note) run exactly once; never stuck on "Choose an open project".
    const KP = { name: 'Late test project', customerId: 'c3', siteAddress: null, status: 'open', active: true, billing: 'project', billingAt: null, billingBy: null, billingById: null, notes: '', teamId: null, createdAt: new Date().toISOString(), createdBy: 'Test', createdById: 'u_owner', closedAt: null, closedBy: null, closedById: null };
    for (const [k, who, change, undo] of [
      ['closed', 'u_owner', { status: 'closed' }, { status: 'open' }],
      ['made inactive', 'u_owner', { active: false }, { active: true }],
      ['read only for this person (dispatcher no longer manages every team)', 'u_dispatch', null, null]]) {
      const pid = 'pjk' + k.length;
      await safe(p, async x => { await db.doc('projects/' + x.id).set(x.rec); S.projects.push(Object.assign({ id: x.id }, x.rec)); }, { id: pid, rec: KP });
      await as(p, who); await safe(p, () => openJobForm()); await W(p, 500); await clearToasts(p);
      const KRP = '519-555-07' + String(k.length).padStart(2, '0');
      await fillJob(p, { kind: 'project', proj: pid, unit: 'Unit K', rp: KRP, addr: '1 Late Rd, London, ON', days: 15, hour: 9, tech: 'u_tech1' });
      await safe(p, () => { [...document.querySelectorAll('#overlays form')].pop().notes.value = 'Late note K'; });
      const kn0 = new Set((await notes(p)).map(n => n.id));
      try { await slow(p, '^jobs/[^/]+$', 2500); await submit(p, 2600); await W(p, 1500); }
      finally { await slow(p, null, 0); }
      const kj = async () => (await allJobs(p)).filter(j => j.residentPhone === KRP);
      const k0 = { n: (await kj()).length, locked: await safe(p, () => !![...document.querySelectorAll('#overlays form')].pop()?.querySelector('[data-projtried]')) };
      // the project changes before the retry (in the db and on this phone)
      if (change) { await dbSet(p, 'projects/' + pid, change); await safe(p, x => Object.assign(projectById(x.id), x.c), { id: pid, c: change }); }
      else await safe(p, () => { S.teams.find(t => t.id === 't_elec').managerIds = []; });
      let k1;
      try {
        const ce = await safe(p, x => can.editProject(projectById(x)) && projEditable(projectById(x)), pid);
        await clearToasts(p); await submit(p, 2500);
        const js = await kj(), jid = (js[0] || {}).id;
        k1 = { ce, t: await toasts(p), n: js.length, proj: (js[0] || {}).projectId, formOpen: await safe(p, () => !!document.querySelector('#overlays form')),
          created: await safe(p, async id => (await db.collection('jobs/' + id + '/events').get()).docs.filter(d => d.data().type === 'created').length, jid),
          au: (await audits(p)).filter(a => a.jobId === jid && /added to the project/.test(a.what)).length,
          notice: (await notes(p)).filter(n => !kn0.has(n.id) && n.jobId === jid && n.toUser === 'u_tech1').length,
          note: await safe(p, async id => (await db.collection('jobs/' + id + '/notes').get()).docs.filter(d => d.data().text === 'Late note K').length, jid) };
      } finally { if (!change) await safe(p, () => { S.teams.find(t => t.id === 't_elec').managerIds = ['u_dispatch']; }); }
      check(`${vn} K1 (W1 a) late project-job create, then the project ${k} before the retry: the retry accepts the stored job — ONE job, "created" once, one project audit line, one technician notice, the note once; not stuck`,
        k0.n === 1 && k0.locked && k1.ce === false && !/Choose an open project/.test(k1.t) && /created/.test(k1.t) && k1.n === 1 && k1.proj === pid && k1.created === 1 && k1.au === 1 && k1.notice === 1 && k1.note === 1 && !k1.formOpen, { k0, k1 });
      await closeAll(p);
      if (undo) await dbSet(p, 'projects/' + pid, undo);
    }
    // ======================= L. W2: a hard refusal of the job write does not lock "single job / part of a project" =======================
    await as(p, 'u_owner'); await safe(p, () => openJobForm()); await W(p, 500); await clearToasts(p);
    const LRP2 = '519-555-0811';
    await fillJob(p, { kind: 'project', proj: 'pj1', unit: 'Unit L', rp: LRP2, addr: ADDR, days: 16, hour: 9, tech: 'u_tech1' });
    let l1;
    try { await deny(p, '^jobs/[^/]+$'); await submit(p, 1500);
      l1 = { t: await toasts(p), n: (await allJobs(p)).filter(j => j.residentPhone === LRP2).length, f: await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); return f && { kd: f.projKind.disabled, pd: f.projectId.disabled, hint: !!f.querySelector('[data-projtried]') }; }) };
    } finally { await deny(p, null); }
    const l1u = await safe(p, () => MemDB.prototype.doc === window.__origDoc || !window.__origDoc);
    check(`${vn} L1 (W2) job write refused for good (permission-denied): nothing written; "single job / part of a project" and the project stay changeable (no lock, no "save was already tried" hint); the test write patch is switched off again (S4)`,
      l1 && l1.n === 0 && l1.f && !l1.f.kd && !l1.f.pd && !l1.f.hint && l1u === true, { l1, l1u });
    // the person can now switch to a single job and save it (one job, no project fields)
    await clearToasts(p);
    await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.projKind.value = ''; f.projKind.dispatchEvent(new Event('change')); f.customerId.value = 'c4'; f.customerId.dispatchEvent(new Event('change')); f.siteAddress.value = '12 After Refusal St, London, ON'; });
    await submit(p, 2000);
    const l2 = (await allJobs(p)).filter(j => j.siteAddress === '12 After Refusal St, London, ON');
    check(`${vn} L2 (W2) after the refusal the form is switched to a single job and saved: one single job (no projectId / unit / resident)`,
      l2.length === 1 && !('projectId' in l2[0]) && !('residentPhone' in l2[0]), l2);
    await closeAll(p);
    // ======================= M. Late create + company rule "Time overlaps for one technician" = Block =======================
    // The stored job (this form's late create) is this job: the retry's overlap check must not count it as a clash with itself.
    const MADDR = '44 Overlap Late St, London, ON';
    const keepCR = await safe(p, async () => { const s = await db.doc('app/config').get(); return JSON.stringify(s.exists ? (s.data() || {}).companyRules ?? null : null); });
    let m1;
    try {
      await safe(p, async () => { const s = await db.doc('app/config').get(); const cr = Object.assign({}, (s.exists && (s.data() || {}).companyRules) || {}, { overlap: 'block' });
        await db.doc('app/config').update({ companyRules: cr }); S.config.companyRules = cr; });
      await as(p, 'u_owner'); await safe(p, () => openJobForm()); await W(p, 500); await clearToasts(p);
      await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.customerId.value = 'c4'; f.customerId.dispatchEvent(new Event('change')); });
      await fillJob(p, { addr: MADDR, days: 20, hour: 7, tech: 'u_tech1' });
      await safe(p, () => { [...document.querySelectorAll('#overlays form')].pop().notes.value = 'Late note M'; });
      const mn0 = new Set((await notes(p)).map(n => n.id));
      try { await slow(p, '^jobs/[^/]+$', 2500); await submit(p, 2600); await W(p, 1500); }
      finally { await slow(p, null, 0); }
      const mj = async () => (await allJobs(p)).filter(j => j.siteAddress === MADDR);
      const m0 = { n: (await mj()).length, open: await safe(p, () => !!document.querySelector('#overlays form')), rule: await safe(p, () => companyRules().overlap) };
      await clearToasts(p); await submit(p, 2500);
      const js = await mj(), jid = (js[0] || {}).id;
      m1 = { m0, t: await toasts(p), n: js.length, tech: (js[0] || {}).technicianId, formOpen: await safe(p, () => !!document.querySelector('#overlays form')),
        err: await safe(p, () => [...document.querySelectorAll('#overlays .err, #overlays [class*=err]')].map(e => e.textContent).join(' | ')),
        created: await safe(p, async id => (await db.collection('jobs/' + id + '/events').get()).docs.filter(d => d.data().type === 'created').length, jid),
        notice: (await notes(p)).filter(n => !mn0.has(n.id) && n.jobId === jid && n.toUser === 'u_tech1').length,
        note: await safe(p, async id => (await db.collection('jobs/' + id + '/notes').get()).docs.filter(d => d.data().text === 'Late note M').length, jid) };
    } finally {
      await safe(p, async k => { const cr = JSON.parse(k); await db.doc('app/config').update({ companyRules: cr }); S.config.companyRules = cr; }, keepCR);
      await closeAll(p);
    }
    const mBack = await safe(p, async () => ((await db.doc('app/config').get()).data() || {}).companyRules ?? null);
    check(`${vn} M1 overlap rule = Block, job with a technician created late: the retry accepts the stored job (no "Overlap" with itself) — ONE job, "created" once, one technician notice, the note once; company rule restored`,
      m1 && m1.m0.n === 1 && m1.m0.open && m1.m0.rule === 'block' && !/Overlap/.test(m1.t + ' ' + (m1.err || '')) && /created/.test(m1.t) && m1.n === 1 && m1.tech === 'u_tech1'
      && m1.created === 1 && m1.notice === 1 && m1.note === 1 && !m1.formOpen && JSON.stringify(mBack) === keepCR, { m1, mBack, keepCR });
    const errs = log.filter(l => /pageerror|TypeError|ReferenceError/.test(l));
    check(`${vn} no page errors`, !errs.length, errs.slice(0, 5));
    await ctx.close();
  }
  await b.close();
  const fail = results.filter(r => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} passed`);
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
