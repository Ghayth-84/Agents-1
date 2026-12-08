// pj1: Projects round P1 (ROADMAP "Jobs and Projects", reports/PROJECTS-PLAN.md): the Projects menu item (office, Solo,
// accountant read-only; never technicians), the list (search, Open / Closed / Inactive / All, count pills), "New project"
// (required fields, retry-safe id, flat record, audit line), the project page, Edit (audit line), Team Leader scope (Q11 a),
// no home tile, phone tab bar unchanged. Phone (390x844) + desktop (1280x800).
// Note: preview mode keeps data in memory only, so "after reload" here = the data read again from the db (loadAll), as in
// the other tests. A real page reload in preview mode starts from the example data again (by design).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 200) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 250); };
const toasts = p => safe(p, () => [...document.querySelectorAll('.toast, [class*=toast]')].map(t => t.textContent.trim()).filter(Boolean).join(' | '));
const clearToasts = p => safe(p, () => document.querySelectorAll('.toast').forEach(t => t.remove()));
const projDoc = (p, id) => safe(p, async i => { const s = await db.doc('projects/' + i).get(); return s.exists ? s.data() : null; }, id);
const allProj = p => safe(p, async () => (await db.collection('projects').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));
const audits = p => safe(p, async () => (await db.collection('auditlog').get()).docs.map(d => d.data()).filter(a => a.type === 'project'));
const noHScroll = p => safe(p, () => { const m = document.querySelector('#overlays .modal'); return { ok: document.documentElement.scrollWidth <= document.documentElement.clientWidth && (!m || m.scrollWidth <= m.clientWidth + 1), docW: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
const rows = p => safe(p, () => [...document.querySelectorAll('#main [data-proj]')].filter(r => !r.hidden).map(r => ({ id: r.dataset.proj, t: r.textContent.replace(/\s+/g, ' ').trim(), pills: [...r.querySelectorAll('[data-pc]')].map(x => x.dataset.pc) })));
const chips = p => safe(p, () => [...document.querySelectorAll('#main .lchips [data-f]')].map(b => b.dataset.f + ':' + b.querySelector('.faint').textContent + (b.classList.contains('active') ? '*' : '')).join(','));
const chip = async (p, f) => { await safe(p, x => document.querySelector(`#main .lchips [data-f="${x}"]`).click(), f); await W(p, 200); };
const search = async (p, q) => { await safe(p, x => { const i = document.querySelector('#main #q'); i.value = x; i.dispatchEvent(new Event('input')); }, q); await W(p, 150); };
const ROLES = { u_owner: 'owner', u_dispatch: 'dispatcher', u_super: 'supervisor', u_solo: 'solo', u_acct: 'accountant', u_tech1: 'technician', u_tech2: 'technician', u_appr: 'technician', u_handy: 'technician' };
// The first 4 phone tabs before round P1 (pz1 A13 checks "paused" is not among them; this checks nothing moved).
const FIRST4 = { owner: 'dashboard,schedule,review,redtags', dispatcher: 'dashboard,schedule,customers,equipment', supervisor: 'dashboard,review,help,schedule', solo: 'dashboard,jobs,customers,redtags', technician: 'dashboard,jobs,van,archive', accountant: 'dashboard,expenses,archive,reports' };

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
    // ======================= A. Menu, phone tabs, home tiles =======================
    for (const [u, role] of Object.entries(ROLES)) {
      await as(p, u);
      const n = await safe(p, () => { const items = navFor(S.role).map(x => x[0]);
        return { role: S.role, idx: items.indexOf('projects'), first4: items.slice(0, 4).join(','), tab: [...document.querySelectorAll('#tabbar button span')].map(s => s.textContent).join('|'),
          side: [...document.querySelectorAll('#side .navlist button span')].map(s => s.textContent).includes('Projects'), tile: !!document.querySelector('#main .hometiles [data-go="projects"]') }; });
      const tech = role === 'technician';
      check(`${vn} A1 ${u} (${role}): ${tech ? 'NO Projects menu item' : 'Projects in the menu at position 5 or later'}; phone tabs unchanged; no home tile`,
        n.role === role && (tech ? n.idx === -1 && !n.side : n.idx >= 4 && n.side) && n.first4 === FIRST4[role] && !/Projects/.test(n.tab) && !n.tile, n);
      if (tech) {
        await safe(p, () => go('projects')); await W(p, 200);
        const t = await safe(p, () => ({ list: !!document.querySelector('#main [data-projlist]'), pal: (() => { openPalette(); const i = document.querySelector('#palIn'); i.value = 'Richmond'; i.dispatchEvent(new Event('input')); const g = [...document.querySelectorAll('#palRes .grp')].map(x => x.textContent); closeOverlay(); return g; })() }));
        await safe(p, () => openProject('pj1')); await W(p, 200);
        const pg = await safe(p, () => !!document.querySelector('#main [data-projpage]'));
        check(`${vn} A2 ${u}: no Projects list or project page by direct call, no Projects in search`, !t.list && !pg && !t.pal.includes('Projects'), { t, pg });
      }
    }
    if (vn === 'phone') {
      await as(p, 'u_owner');
      const more = await safe(p, () => { [...document.querySelectorAll('#tabbar button')].pop().click(); const t = [...document.querySelectorAll('#moreList button')].map(x => x.textContent.trim()); closeOverlay(); return t; });
      check(`${vn} A3 owner: Projects is in the phone "More" sheet`, Array.isArray(more) && more.some(x => /^Projects/.test(x)), more);
    }
    // ======================= B. List (owner): filters, search, rows =======================
    await as(p, 'u_owner'); await safe(p, () => go('projects')); await W(p, 300);
    const c0 = await chips(p); const r0 = await rows(p);
    check(`${vn} B1 owner list: default filter Open; chip counts Open 1 / Closed 1 / Inactive 0 / All 2`, c0 === 'open:1*,closed:1,inactive:0,all:2', c0);
    check(`${vn} B2 Open shows the open example project: name, paying customer, street + city (no house number), "No jobs yet"`,
      r0.length === 1 && r0[0].id === 'pj1' && /Richmond Towers \(example\)/.test(r0[0].t) && /Whitmore Property Group/.test(r0[0].t) && /Richmond St/.test(r0[0].t) && !/310/.test(r0[0].t) && /No jobs yet/.test(r0[0].t), r0);
    await chip(p, 'closed'); const r1 = await rows(p);
    await chip(p, 'all'); const r2 = await rows(p);
    await chip(p, 'inactive'); const r3 = await rows(p); const e3 = await safe(p, () => document.querySelector('#main [data-projempty]')?.textContent.trim());
    check(`${vn} B3 Closed: the closed project with a "Closed" pill; All: both; Inactive: empty message`,
      r1.length === 1 && r1[0].id === 'pj2' && /Closed/.test(r1[0].t) && r2.map(r => r.id).sort().join() === 'pj1,pj2' && r3.length === 0 && /No projects match/.test(e3 || ''), { r1, r2, r3, e3 });
    await chip(p, 'all'); await search(p, 'oxford'); const s1 = await rows(p);
    await search(p, 'whitmore'); const s2 = await rows(p);
    await search(p, 'zzzz'); const s3 = await rows(p);
    await search(p, '');
    check(`${vn} B4 search by project name, customer name; no match = empty`, s1.length === 1 && s1[0].id === 'pj2' && s2.length === 2 && s3.length === 0, { s1, s2, s3 });
    const lay = await noHScroll(p);
    check(`${vn} B5 list: no horizontal scroll`, lay.ok, lay);
    await chip(p, 'open');
    // ======================= C. Count pills (computed from j.projectId; no seed job is in a project) =======================
    const cnt = await safe(p, () => {
      const seed = S.projects.map(x => projCounts(x));
      const base = { customerId: 'c3', siteAddress: '310 Richmond St, London, ON', requiredTrade: 'hvac', jobType: 'repair', priority: 'normal', scheduledAt: new Date().toISOString(), leakTest: { status: 'not_set' }, projectId: 'pj1' };
      const add = [
        Object.assign({}, base, { id: 'tpj_a', refNumber: 'JOB-9001', status: 'completed', technicianId: 'u_tech1' }),
        Object.assign({}, base, { id: 'tpj_b', refNumber: 'JOB-9002', status: 'assigned', technicianId: 'u_tech1' }),
        Object.assign({}, base, { id: 'tpj_c', refNumber: 'JOB-9003', status: 'assigned', technicianId: 'u_tech1', canceled: { state: 'open', at: new Date().toISOString(), leave: { state: 'unsafe' } } }),
        Object.assign({}, base, { id: 'tpj_d', refNumber: 'JOB-9004', status: 'working', technicianId: 'u_tech1', paused: { site: 'unsafe', reason: 'parts', at: new Date().toISOString() } }),
        Object.assign({}, base, { id: 'tpj_e', refNumber: 'JOB-9005', status: 'assigned', technicianId: 'u_appr', equipmentId: 'e2' }),
        Object.assign({}, base, { id: 'tpj_f', refNumber: 'JOB-9006', status: 'assigned', technicianId: 'u_tech2' }),
      ];
      S.jobs.push(...add);
      const own = projCounts(projectById('pj1')); render();
      const pills = [...document.querySelectorAll('#main [data-proj="pj1"] [data-pc]')].map(x => x.dataset.pc + '=' + x.textContent.trim() + (x.classList.contains('bad') ? '(red)' : ''));
      setUser('u_super', true); const sup = projCounts(projectById('pj1')); go('projects');
      return { seed, own, pills, sup };
    });
    await W(p, 300);
    cnt.supPills = await safe(p, () => [...document.querySelectorAll('#main [data-proj="pj1"] [data-pc]')].map(x => x.dataset.pc));
    await safe(p, () => { S.jobs = S.jobs.filter(j => !/^tpj_/.test(j.id)); setUser('u_owner', true); }); await W(p, 200);
    check(`${vn} C1 seed projects: every count 0 (no example job is in a project in P1)`, Array.isArray(cnt.seed) && cnt.seed.length === 2 && cnt.seed.every(c => c.total === 0 && c.outside === 0 && c.done + c.open + c.canceled + c.redtag + c.paused + c.unsafe === 0), cnt.seed);
    check(`${vn} C2 owner counts: done 1, open 4, canceled 1, red tag 1, paused 1, left unsafe 2 (paused unsafe + cancel left unsafe)`,
      cnt.own && cnt.own.total === 6 && cnt.own.done === 1 && cnt.own.open === 4 && cnt.own.canceled === 1 && cnt.own.redtag === 1 && cnt.own.paused === 1 && cnt.own.unsafe === 2 && cnt.own.outside === 0, cnt.own);
    check(`${vn} C3 row pills: zero counts hidden; paused, left unsafe (and red tag) in red`,
      Array.isArray(cnt.pills) && cnt.pills.join('|') === 'done=1 done|open=4 open|canceled=1 canceled|redtag=1 red tag(red)|paused=1 paused(red)|unsafe=2 left unsafe(red)', cnt.pills);
    check(`${vn} C4 Team Leader (Q11 a): counts only jobs in own teams + "N outside your teams"`,
      cnt.sup && cnt.sup.total === 5 && cnt.sup.outside === 1 && Array.isArray(cnt.supPills) && cnt.supPills.includes('outside'), { sup: cnt.sup, supPills: cnt.supPills });
    // ======================= D. New project (owner) =======================
    await as(p, 'u_owner'); await safe(p, () => go('projects')); await W(p, 200); await clearToasts(p);
    const before = (await allProj(p)).length;
    await p.click('#addProj'); await W(p, 300);
    const f0 = await safe(p, () => { const f = document.querySelector('#overlays form[data-projform]'); return f && { bill: f.querySelector('[data-projbilling]').textContent.trim(), billSelect: !!f.querySelector('select[name=billing],input[name=billing]'), hint: f.textContent.includes('No resident names or unit numbers'), team: [...f.querySelectorAll('select[name=team] option')].map(o => o.value).join(','), notesHint: /Office only/.test(f.textContent) }; });
    check(`${vn} D1 New project form: billing shown read-only (default, one invoice for the project); name hint (no resident names / unit numbers); team optional (all teams for the owner); notes office only`,
      f0 && /One invoice for the whole project \(default\)/.test(f0.bill) && !f0.billSelect && f0.hint && f0.team === ',t_north,t_elec,t_maint' && f0.notesHint, f0);
    const layF = await noHScroll(p);
    check(`${vn} D2 form: no horizontal scroll`, layF.ok, layF);
    await p.click('#overlays [data-projform] button.primary'); await W(p, 400);
    const t1 = await toasts(p); await clearToasts(p);
    await p.fill('#pjName', 'Maple Court condos'); await p.click('#overlays [data-projform] button.primary'); await W(p, 400);
    const t2 = await toasts(p); await clearToasts(p);
    const mid = (await allProj(p)).length;
    check(`${vn} D3 required: no name → "Give the project a name."; no customer → "Choose the paying customer."; nothing saved`, /Give the project a name/.test(t1) && /Choose the paying customer/.test(t2) && mid === before, { t1, t2, before, mid });
    await p.selectOption('#pjCust', 'c1'); await p.fill('#pjSite', '500 Maple Ct, London, ON'); await p.selectOption('#pjTeam', 't_north'); await p.fill('#pjNotes', 'Gate code at the office.');
    await p.click('#overlays [data-projform] button.primary'); await W(p, 800);
    const t3 = await toasts(p);
    const created = (await allProj(p)).filter(x => x.name === 'Maple Court condos');
    const d = created[0] || {};
    const flat = Object.values(d).every(v => v === null || typeof v !== 'object');
    check(`${vn} D4 saved once: toast "Project created.", record flat with every P1 field (open, active, billing project, stamps, closed* null)`,
      /Project created/.test(t3) && created.length === 1 && /^proj_/.test(d.id) && flat && d.customerId === 'c1' && d.siteAddress === '500 Maple Ct, London, ON' && d.teamId === 't_north' && d.notes === 'Gate code at the office.' && d.status === 'open' && d.active === true && d.billing === 'project' && d.billingAt === null && d.billingBy === null && d.billingById === null && d.createdById === 'u_owner' && d.createdBy === 'Dana Whitfield' && !!d.createdAt && d.closedAt === null && d.closedBy === null && d.closedById === null && !('jobIds' in d),
      { t3, n: created.length, d });
    const pg = await safe(p, () => { const w = document.querySelector('#main [data-projpage]'); return w && { id: w.dataset.projpage, t: w.textContent.replace(/\s+/g, ' '), ed: !!w.querySelector('#edProj'), back: !!document.querySelector('#topBack') }; });
    check(`${vn} D5 project page opens: name, paying customer, site, billing (read-only), team, office notes, empty "Units / jobs" (later step), Edit, Back`,
      pg && pg.id === d.id && /Maple Court condos/.test(pg.t) && /Nadia Ferreira/.test(pg.t) && /500 Maple Ct/.test(pg.t) && /One invoice for the whole project/.test(pg.t) && /North crew/.test(pg.t) && /Gate code at the office/.test(pg.t) && /No jobs in this project yet/.test(pg.t) && /later step/.test(pg.t) && pg.ed && pg.back && !/Add units|Add job/i.test(pg.t), pg);
    const layP = await noHScroll(p);
    check(`${vn} D6 project page: no horizontal scroll`, layP.ok, layP);
    const au1 = (await audits(p)).filter(a => a.projectId === d.id);
    check(`${vn} D7 audit log: one "Project created" line (who, customer, team)`, au1.length === 1 && /Project created — Maple Court condos\. Paying customer: Nadia Ferreira\. Team: North crew/.test(au1[0].what) && au1[0].byId === 'u_owner', au1);
    await safe(p, async () => { await loadAll(); render(); }); await W(p, 200);
    await safe(p, () => go('projects')); await W(p, 200);
    const r4 = await rows(p); const c4 = await chips(p);
    check(`${vn} D8 read again from the database (loadAll): the new project is in the Open list (Open 2)`, r4.some(r => r.id === d.id && /Maple Court condos/.test(r.t) && /Nadia Ferreira/.test(r.t)) && /^open:2\*/.test(c4), { r4, c4 });
    await safe(p, () => goBack()); await W(p, 100);
    // retry-safe: a second Save of the SAME form (after a failed / unknown first try) uses the same id
    const rt = await safe(p, async () => {
      projectForm(); await new Promise(r => setTimeout(r, 50));
      const f = document.querySelector('#overlays form[data-projform]'); f.name.value = 'Retry test'; f.cust.value = 'c2';
      const c = formCid(f, 'proj', 'proj'); c.tried = true; // as if an earlier try had been sent
      await db.doc('projects/' + c.id).set({ name: 'Retry test', customerId: 'c2', siteAddress: null, teamId: null, notes: '', status: 'open', active: true }); // ...and had arrived late
      f.requestSubmit(); await new Promise(r => setTimeout(r, 900));
      const all = (await db.collection('projects').get()).docs.filter(x => x.data().name === 'Retry test').map(x => x.id);
      return { id: c.id, all };
    });
    check(`${vn} D9 retry-safe: a retried save finds the earlier try (same id) and makes no second project`, rt && rt.all && rt.all.length === 1 && rt.all[0] === rt.id, rt);
    await safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
    // ======================= E. Edit (owner) =======================
    await safe(p, id => openProject(id), d.id); await W(p, 300); await clearToasts(p);
    await p.click('#edProj'); await W(p, 300);
    await p.fill('#pjName', 'Maple Court'); await p.fill('#pjNotes', 'Gate code at the office. Park on the street.');
    await p.click('#overlays [data-projform] button.primary'); await W(p, 800);
    const te = await toasts(p); const d2 = await projDoc(p, d.id); const au2 = (await audits(p)).filter(a => a.projectId === d.id);
    const pg2 = await safe(p, () => document.querySelector('#main [data-projpage] h1')?.textContent);
    check(`${vn} E1 Edit saved: only the changed fields; other fields kept; page shows the new name`, /Project saved/.test(te) && d2.name === 'Maple Court' && d2.notes === 'Gate code at the office. Park on the street.' && d2.customerId === 'c1' && d2.teamId === 't_north' && d2.createdById === 'u_owner' && d2.status === 'open' && pg2 === 'Maple Court', { te, d2, pg2 });
    check(`${vn} E2 Edit logged in the audit log: "Project changed — Maple Court: name Maple Court condos → Maple Court; notes changed."`, au2.length === 2 && au2.some(a => a.what === 'Project changed — Maple Court: name Maple Court condos → Maple Court; notes changed.' && a.byId === 'u_owner'), au2);
    await safe(p, () => openProject('pj2')); await W(p, 200);
    const cl = await safe(p, () => ({ pg: !!document.querySelector('#main [data-projpage="pj2"]'), ed: !!document.querySelector('#edProj'), t: document.querySelector('#main [data-projpage]')?.textContent.replace(/\s+/g, ' ') }));
    check(`${vn} E3 closed project page: shown with Closed status and per-job billing, no Edit (close / reopen is a later round)`, cl.pg && !cl.ed && /Closed/.test(cl.t) && /One invoice per job/.test(cl.t), cl);
    // ======================= F. Scope and roles =======================
    await as(p, 'u_super'); await safe(p, () => go('projects')); await W(p, 200); await chip(p, 'all');
    const sv = await rows(p);
    await safe(p, () => openProject('pj2')); await W(p, 200);
    const sv2 = await safe(p, () => ({ page: !!document.querySelector('#main [data-projpage]'), list: !!document.querySelector('#main [data-projlist]') }));
    await safe(p, () => openProject('pj1')); await W(p, 200);
    const sv3 = await safe(p, () => ({ ed: !!document.querySelector('#edProj'), team: (() => { projectForm(); const t = [...document.querySelectorAll('#overlays select[name=team] option')].map(o => o.value).join(','); closeOverlay(); return t; })() }));
    check(`${vn} F1 Team Leader: sees only projects of the teams they manage (pj1 + the new North project), not pj2 (Electrical crew); direct open of pj2 shows the list`,
      sv.map(r => r.id).sort().join() === [d.id, 'pj1'].sort().join() && sv2.page === false && sv2.list === true, { sv, sv2 });
    check(`${vn} F2 Team Leader: may edit pj1 (own team); team choices = own teams only`, sv3.ed && sv3.team === ',t_north', sv3);
    await as(p, 'u_dispatch'); await safe(p, () => go('projects')); await W(p, 200); await chip(p, 'all');
    const dv = await rows(p);
    check(`${vn} F3 dispatcher (manages all three teams): sees all three projects`, dv.map(r => r.id).sort().join() === [d.id, 'pj1', 'pj2'].sort().join(), dv);
    await as(p, 'u_acct'); await safe(p, () => go('projects')); await W(p, 200); await chip(p, 'all');
    const av = await rows(p); const aAdd = await safe(p, () => !!document.querySelector('#addProj'));
    await safe(p, () => openProject('pj1')); await W(p, 200);
    const ap = await safe(p, () => { const w = document.querySelector('#main [data-projpage]'); return w && { ed: !!w.querySelector('#edProj'), notes: /Notes/.test(w.textContent) || /boiler room/.test(w.textContent) }; });
    const allN = (await allProj(p)).length;
    check(`${vn} F4 accountant: read-only list of all projects, no "New project", no Edit, no office notes`, av.length === allN && allN === 4 && !aAdd && ap && !ap.ed && !ap.notes, { av: av.length, aAdd, ap });
    await as(p, 'u_solo'); await safe(p, () => go('projects')); await W(p, 200); await chip(p, 'all');
    const so0 = await safe(p, () => ({ rows: document.querySelectorAll('#main [data-proj]').length, empty: document.querySelector('#main [data-projempty]')?.textContent.trim() }));
    check(`${vn} F5 Solo: no projects of others; empty message`, so0.rows === 0 && /No projects yet/.test(so0.empty || ''), so0);
    await p.click('#addProj'); await W(p, 300);
    const soTeam = await safe(p, () => !!document.querySelector('#overlays select[name=team]'));
    await p.fill('#pjName', 'Solo block'); await p.selectOption('#pjCust', 'c4'); await p.click('#overlays [data-projform] button.primary'); await W(p, 800);
    const so = (await allProj(p)).find(x => x.name === 'Solo block');
    const so1 = await safe(p, () => ({ page: !!document.querySelector('#main [data-projpage]'), ed: !!document.querySelector('#edProj') }));
    check(`${vn} F6 Solo: creates an own project (no team field); sees and may edit it`, !soTeam && so && so.createdById === 'u_solo' && so.teamId === null && so1.page && so1.ed, { soTeam, so, so1 });
    await as(p, 'u_super'); await safe(p, () => go('projects')); await W(p, 200); await chip(p, 'all');
    const sv4 = await rows(p);
    check(`${vn} F7 Team Leader does not see the Solo project (no team, not theirs)`, !sv4.some(r => r.id === so?.id), sv4);
    // ======================= G. Search palette =======================
    await as(p, 'u_owner');
    const pal = await safe(p, () => { openPalette(); const i = document.querySelector('#palIn');
      const g0 = [...document.querySelectorAll('#palRes .grp')].map(x => x.textContent);
      i.value = 'Richmond'; i.dispatchEvent(new Event('input'));
      const g = [...document.querySelectorAll('#palRes .grp')].map(x => x.textContent), it = [...document.querySelectorAll('#palRes .it')].find(x => /Richmond Towers/.test(x.textContent));
      if (it) it.click(); return { g0, g, hit: !!it, page: document.querySelector('#main [data-projpage]')?.dataset.projpage }; });
    check(`${vn} G1 search palette (office): typing finds the project and opens its page; nothing extra with an empty search`, pal.g.includes('Projects') && pal.hit && pal.page === 'pj1' && !pal.g0.includes('Projects'), pal);
    const errs = log.filter(l => /pageerror|TypeError|ReferenceError/.test(l));
    check(`${vn} no page errors`, !errs.length, errs.slice(0, 5));
    await ctx.close();
  }
  await b.close();
  const fail = results.filter(r => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} passed`);
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
