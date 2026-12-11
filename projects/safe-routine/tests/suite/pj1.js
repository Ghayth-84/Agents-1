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
const SAVE = '#overlays [data-projform] button.primary';
const dbSet = (p, path, v) => safe(p, async x => { await db.doc(x.path).update(x.v); return true; }, { path, v });
// Projects shown in the search palette for a search text: [{t, el}] text of each item in the "Projects" group.
const palProj = (p, q) => safe(p, x => { openPalette(); const i = document.querySelector('#palIn'); i.value = x; i.dispatchEvent(new Event('input'));
  let g = ''; const out = []; [...document.querySelectorAll('#palRes > *')].forEach(n => { if (n.classList.contains('grp')) g = n.textContent; else if (g === 'Projects' && n.classList.contains('it')) out.push(n.textContent.replace(/\s+/g, ' ').trim()); });
  const img = !!document.querySelector('#palRes img[src="x"]'); closeOverlay(); return { items: out, img }; }, q);
const editForm = async (p, id) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); openProject(x); }, id); await W(p, 250); await clearToasts(p); await p.click('#edProj'); await W(p, 300); };
const closeAll = p => safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
const setTeam = (p, v) => safe(p, x => { document.querySelector('#pjTeam').value = x; }, v);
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
    // P6: example projects pj3-pj7 (open pj3, pj4, pj7; closed pj5; inactive pj6).
    check(`${vn} B1 owner list: default filter Open; chip counts Open 4 / Closed 2 / Inactive 1 / All 7 (P6 example data)`, c0 === 'open:4*,closed:2,inactive:1,all:7', c0);
    // P1 review: office roles see the FULL site address in the list (as on the project page). Technicians never see projects.
    // P2: the example project pj1 has 3 example jobs (j11-j13, all open).
    const r0p = Array.isArray(r0) ? r0.find(r => r.id === 'pj1') : null;
    check(`${vn} B2 Open shows the open example projects (P6: pj1, pj3, pj4, pj7); pj1: name, paying customer, full site address, "3 open" (P2 example jobs)`,
      r0.length === 4 && r0.map(r => r.id).sort().join() === 'pj1,pj3,pj4,pj7' && r0p && /Richmond Towers \(example\)/.test(r0p.t) && /Whitmore Property Group/.test(r0p.t) && /310 Richmond St, London, ON/.test(r0p.t) && /3 open/.test(r0p.t) && r0p.pills.join() === 'open', r0);
    await chip(p, 'closed'); const r1 = await rows(p);
    await chip(p, 'all'); const r2 = await rows(p);
    await chip(p, 'inactive'); const r3 = await rows(p); const e3 = await safe(p, () => document.querySelector('#main [data-projempty]')?.textContent.trim());
    const r1p = Array.isArray(r1) ? r1.find(r => r.id === 'pj2') : null;
    check(`${vn} B3 Closed: the closed projects (pj2, pj5 — P6) with a "Closed" pill and pj2's full site address (street name kept); All: all 7; Inactive: only pj6 with an "Inactive" pill`,
      r1.length === 2 && r1.map(r => r.id).sort().join() === 'pj2,pj5' && r1p && /Closed/.test(r1p.t) && /Oxford St E, London, ON/.test(r1p.t) && r2.map(r => r.id).sort().join() === 'pj1,pj2,pj3,pj4,pj5,pj6,pj7' && r3.length === 1 && r3[0].id === 'pj6' && /Inactive/.test(r3[0].t) && !e3, { r1, r2, r3, e3 });
    await chip(p, 'all'); await search(p, 'oxford'); const s1 = await rows(p);
    await search(p, 'whitmore'); const s2 = await rows(p);
    await search(p, 'zzzz'); const s3 = await rows(p); const e4 = await safe(p, () => document.querySelector('#main [data-projempty]')?.textContent.replace(/\s+/g, ' ').trim());
    await search(p, '');
    // P6 review W1: the Inactive filter is no longer empty (pj6), so the "No projects match." empty state is checked here.
    check(`${vn} B3b a search that matches nothing shows the empty text "No projects match."`, Array.isArray(s3) && s3.length === 0 && e4 === 'No projects match.', { s3, e4 });
    check(`${vn} B4 search by project name, customer name (P6: Whitmore pays for pj1-pj6); no match = empty`, s1.length === 1 && s1[0].id === 'pj2' && s2.length === 6 && !s2.some(r => r.id === 'pj7') && s3.length === 0, { s1, s2, s3 });
    const lay = await noHScroll(p);
    check(`${vn} B5 list: no horizontal scroll`, lay.ok, lay);
    await chip(p, 'open');
    // ======================= C. Count pills (computed from j.projectId; P2: the 3 example jobs of pj1 are open) =======================
    const cnt = await safe(p, () => {
      const seed = ['pj1', 'pj2'].map(i => projCounts(projectById(i)));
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
      return { seed, own, pills, sup, n: S.projects.length };
    });
    await W(p, 300);
    cnt.supPills = await safe(p, () => [...document.querySelectorAll('#main [data-proj="pj1"] [data-pc]')].map(x => x.dataset.pc));
    await safe(p, () => { S.jobs = S.jobs.filter(j => !/^tpj_/.test(j.id)); setUser('u_owner', true); }); await W(p, 200);
    const seedOk = Array.isArray(cnt.seed) && cnt.seed.length === 2 && cnt.n === 7 && cnt.seed[0].total === 3 && cnt.seed[0].open === 3 && cnt.seed[0].outside === 0 && cnt.seed[0].done + cnt.seed[0].canceled + cnt.seed[0].redtag + cnt.seed[0].paused + cnt.seed[0].unsafe === 0
      && cnt.seed[1].total === 0 && cnt.seed[1].outside === 0 && cnt.seed[1].done + cnt.seed[1].open + cnt.seed[1].canceled + cnt.seed[1].redtag + cnt.seed[1].paused + cnt.seed[1].unsafe === 0;
    check(`${vn} C1 seed projects: pj1 = 3 open example jobs (P2), pj2 = every count 0`, seedOk, cnt.seed);
    check(`${vn} C2 owner counts (6 test jobs + 3 example jobs): done 1, open 7, canceled 1, red tag 1, paused 1, left unsafe 2 (paused unsafe + cancel left unsafe)`,
      cnt.own && cnt.own.total === 9 && cnt.own.done === 1 && cnt.own.open === 7 && cnt.own.canceled === 1 && cnt.own.redtag === 1 && cnt.own.paused === 1 && cnt.own.unsafe === 2 && cnt.own.outside === 0, cnt.own);
    check(`${vn} C3 row pills: zero counts hidden; paused, left unsafe (and red tag) in red`,
      Array.isArray(cnt.pills) && cnt.pills.join('|') === 'done=1 done|open=7 open|canceled=1 canceled|redtag=1 red tag(red)|paused=1 paused(red)|unsafe=2 left unsafe(red)', cnt.pills);
    // P2: the 3 example jobs of pj1 are Sam Reyes's (Electrical crew), so for the North crew Team Leader they are "outside" (1 + 3).
    check(`${vn} C4 Team Leader (Q11 a): counts only jobs in own teams + "N outside your teams"`,
      cnt.sup && cnt.sup.total === 5 && cnt.sup.outside === 4 && Array.isArray(cnt.supPills) && cnt.supPills.includes('outside'), { sup: cnt.sup, supPills: cnt.supPills });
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
    // P2: the empty "Units / jobs" card now has "Add job"; P3: "Add units" next to it (pj3 tests it in full).
    check(`${vn} D5 project page opens: name, paying customer, site, billing (read-only), team, office notes, empty "Units / jobs" with "Add job" (P2) and "Add units" (P3), Edit, Back`,
      pg && pg.id === d.id && /Maple Court condos/.test(pg.t) && /Nadia Ferreira/.test(pg.t) && /500 Maple Ct/.test(pg.t) && /One invoice for the whole project/.test(pg.t) && /North crew/.test(pg.t) && /Gate code at the office/.test(pg.t) && /No jobs in this project yet/.test(pg.t) && pg.ed && pg.back && /Add job/.test(pg.t) && /Add units/.test(pg.t), pg);
    const crumb = await safe(p, () => document.querySelector('#top .crumb')?.textContent);
    check(`${vn} D5b top bar title on the project page = the project name`, crumb === 'Maple Court condos', crumb);
    const layP = await noHScroll(p);
    check(`${vn} D6 project page: no horizontal scroll`, layP.ok, layP);
    const au1 = (await audits(p)).filter(a => a.projectId === d.id);
    check(`${vn} D7 audit log: one "Project created" line (who, customer, team)`, au1.length === 1 && /Project created — Maple Court condos\. Paying customer: Nadia Ferreira\. Team: North crew/.test(au1[0].what) && au1[0].byId === 'u_owner', au1);
    await safe(p, async () => { await loadAll(); render(); }); await W(p, 200);
    await safe(p, () => go('projects')); await W(p, 200);
    const r4 = await rows(p); const c4 = await chips(p);
    check(`${vn} D8 read again from the database (loadAll): the new project is in the Open list (Open 5 with the P6 example projects)`, r4.some(r => r.id === d.id && /Maple Court condos/.test(r.t) && /Nadia Ferreira/.test(r.t)) && /^open:5\*/.test(c4), { r4, c4 });
    await safe(p, () => goBack()); await W(p, 100);
    // retry-safe: a second Save of the SAME form (after a failed / unknown first try) uses the same id
    const rt = await safe(p, async () => {
      projectForm(); await new Promise(r => setTimeout(r, 50));
      const f = document.querySelector('#overlays form[data-projform]'); f.name.value = 'Retry test'; f.cust.value = 'c2';
      const c = formCid(f, 'proj', 'proj'); c.tried = true; // as if an earlier try had been sent
      await db.doc('projects/' + c.id).set({ name: 'Retry test', customerId: 'c2', siteAddress: null, teamId: null, notes: '', status: 'open', active: true, createdById: 'u_owner' }); // ...and had arrived late (a real try always writes createdById — W4: a no-team project with no known creator is hidden from the office)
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
    // someone else changes the site address while the form is open: only the fields changed in THIS form may be written
    const eSet = await dbSet(p, 'projects/' + d.id, { siteAddress: 'X' });
    // P1 review (missing test): S.projects replaced with COPIES (as loadAll / a refresh does) while the form is open
    await safe(p, () => { S.projects = S.projects.map(x => ({ ...x })); });
    await p.click('#overlays [data-projform] button.primary'); await W(p, 800);
    const e1Local = await safe(p, i => projectById(i)?.name, d.id);
    const te = await toasts(p); const d2 = await projDoc(p, d.id); const au2 = (await audits(p)).filter(a => a.projectId === d.id);
    const pg2 = await safe(p, () => document.querySelector('#main [data-projpage] h1')?.textContent);
    check(`${vn} E1 Edit saved: only the changed fields (a site address changed in the db meanwhile survives); other fields kept; page shows the new name`, eSet === true && d2.siteAddress === 'X' && /Project saved/.test(te) && d2.name === 'Maple Court' && d2.notes === 'Gate code at the office. Park on the street.' && d2.customerId === 'c1' && d2.teamId === 't_north' && d2.createdById === 'u_owner' && d2.status === 'open' && pg2 === 'Maple Court', { te, d2, pg2 });
    check(`${vn} E1b S.projects replaced with copies before the save: projectById(id) has the new name right after "Project saved"`, /Project saved/.test(te) && e1Local === 'Maple Court', { te, e1Local });
    // the project removed from S.projects before the save (the push path): it is put back with the saved name
    await editForm(p, d.id); await p.fill('#pjName', 'Maple Court tmp');
    await safe(p, i => { S.projects = S.projects.filter(x => x.id !== i); }, d.id);
    await p.click(SAVE); await W(p, 800);
    const e1c = { t: await toasts(p), local: await safe(p, i => ({ n: S.projects.filter(x => x.id === i).length, name: projectById(i)?.name, cust: projectById(i)?.customerId }), d.id), db: (await projDoc(p, d.id)).name };
    await editForm(p, d.id); await p.fill('#pjName', 'Maple Court'); await p.click(SAVE); await W(p, 800); await clearToasts(p);
    check(`${vn} E1c project removed from S.projects before the save: saved, and put back once with the new name and its other fields`,
      /Project saved/.test(e1c.t) && e1c.local && e1c.local.n === 1 && e1c.local.name === 'Maple Court tmp' && e1c.local.cust === 'c1' && e1c.db === 'Maple Court tmp', e1c);
    const au2b = (await audits(p)).filter(a => a.projectId === d.id);
    check(`${vn} E2 Edit logged in the audit log: "Project changed — Maple Court: name Maple Court condos → Maple Court; notes changed."`, au2.length === 2 && au2.some(a => a.what === 'Project changed — Maple Court: name Maple Court condos → Maple Court; notes changed.' && a.byId === 'u_owner') && au2b.length === 4, { au2, n: au2b.length });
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
    // P2 (owner decision): the "Retry test" project has NO team (made by the owner) — it follows the company rule "Who sees
    // unassigned jobs" (default: owner + team dispatchers / Team Leaders), so this Team Leader (manages North crew) sees it too.
    const retryId = (await allProj(p)).find(x => x.name === 'Retry test')?.id;
    // P6 example data: pj3 (Maintenance crew) is seen through its North crew job JOB-1017; pj4 has no team (unassigned rule).
    check(`${vn} F1 Team Leader: sees projects of the teams they manage (pj1 + the new North project), the no-team projects (unassigned rule: Retry test, pj4) and pj3 (one job in their team), not pj2 (Electrical crew), pj5, pj6; direct open of pj2 shows the list`,
      sv.map(r => r.id).sort().join() === [d.id, 'pj1', retryId, 'pj3', 'pj4'].sort().join() && sv2.page === false && sv2.list === true, { sv, sv2 });
    // sv3.team is the NEW project form (projectForm() with no project): "No team" is still offered on create (H1 checks Edit).
    check(`${vn} F2 Team Leader: may edit pj1 (own team); team choices = own teams only`, sv3.ed && sv3.team === ',t_north', sv3);
    await as(p, 'u_dispatch'); await safe(p, () => go('projects')); await W(p, 200); await chip(p, 'all');
    const dv = await rows(p);
    check(`${vn} F3 dispatcher (manages all three teams): sees all the team projects and the no-team projects (P6: pj3-pj6 too), not the Solo project pj7`, dv.map(r => r.id).sort().join() === [d.id, 'pj1', 'pj2', 'pj3', 'pj4', 'pj5', 'pj6', retryId].sort().join(), dv);
    // negative: the dispatcher no longer manages the Electrical crew → pj2 (Electrical crew, no jobs, made by the owner) is hidden
    let dvN, dpN;
    try {
      await safe(p, () => { S.teams.find(t => t.id === 't_elec').managerIds = []; go('projects'); }); await W(p, 200); await chip(p, 'all');
      dvN = await rows(p); dpN = await palProj(p, 'Oxford');
    } finally { await safe(p, () => { S.teams.find(t => t.id === 't_elec').managerIds = ['u_dispatch']; render(); }); await W(p, 200); }
    check(`${vn} F3b dispatcher NOT managing Electrical crew: pj2 hidden from the list and from the search palette`,
      Array.isArray(dvN) && !dvN.some(r => r.id === 'pj2') && dvN.some(r => r.id === 'pj1') && dpN.items && !dpN.items.some(t => /Oxford St townhomes/.test(t)), { dvN, dpN });
    await as(p, 'u_acct'); await safe(p, () => go('projects')); await W(p, 200); await chip(p, 'all');
    const av = await rows(p); const aAdd = await safe(p, () => !!document.querySelector('#addProj'));
    await safe(p, () => openProject('pj1')); await W(p, 200);
    const ap = await safe(p, () => { const w = document.querySelector('#main [data-projpage]'); return w && { ed: !!w.querySelector('#edProj'), notes: /Notes/.test(w.textContent) || /boiler room/.test(w.textContent) }; });
    const allN = (await allProj(p)).length;
    check(`${vn} F4 accountant: read-only list of all projects, no "New project", no Edit, sees the office notes (owner, Dec 2026)`, av.length === allN && allN === 9 && !aAdd && ap && !ap.ed && ap.notes, { av: av.length, aAdd, ap });
    await as(p, 'u_solo'); await safe(p, () => go('projects')); await W(p, 200); await chip(p, 'all');
    const so0 = await safe(p, () => ({ rows: document.querySelectorAll('#main [data-proj]').length, ids: [...document.querySelectorAll('#main [data-proj]')].map(r => r.dataset.proj).join(), empty: document.querySelector('#main [data-projempty]')?.textContent.trim() }));
    check(`${vn} F5 Solo: no projects of others — only the own example project pj7 (P6)`, so0.rows === 1 && so0.ids === 'pj7' && !so0.empty, so0);
    // P6 review W1: the Solo's own example project pj7 is taken out of the LOCAL copy only (db unchanged), the list is drawn
    // again and must show the Solo empty text; pj7 is then put back at the same place and the list drawn again.
    let so0e;
    try {
      so0e = await safe(p, () => { const i = S.projects.findIndex(x => x.id === 'pj7'); window.__pj7 = { i, rec: S.projects[i] }; if (i >= 0) S.projects.splice(i, 1); render();
        return { had: i >= 0, rows: document.querySelectorAll('#main [data-proj]').length, empty: document.querySelector('#main [data-projempty]')?.textContent.replace(/\s+/g, ' ').trim() }; });
    } finally {
      await safe(p, () => { const k = window.__pj7; if (k && k.rec && !S.projects.some(x => x.id === 'pj7')) S.projects.splice(k.i, 0, k.rec); delete window.__pj7; render(); }); await W(p, 200);
    }
    const so0b = await safe(p, () => [...document.querySelectorAll('#main [data-proj]')].map(r => r.dataset.proj).join());
    check(`${vn} F5b Solo with no projects (pj7 hidden in the local copy): the empty text "No projects yet. Use “New project” to make the first one."; pj7 restored`,
      so0e && so0e.had && so0e.rows === 0 && so0e.empty === 'No projects yet. Use “New project” to make the first one.' && so0b === 'pj7', { so0e, so0b });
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
      // P6 review (owner): job rows also show the project name, but the "Projects" group comes first — the FIRST item that
      // mentions "Richmond Towers" is the project, and clicking it opens the project page.
      const g = [...document.querySelectorAll('#palRes .grp')].map(x => x.textContent), it = [...document.querySelectorAll('#palRes .it')].find(x => /Richmond Towers/.test(x.textContent));
      if (it) it.click(); return { g0, g, hit: !!it, page: document.querySelector('#main [data-projpage]')?.dataset.projpage }; });
    check(`${vn} G1 search palette (office): typing finds the project and opens its page; nothing extra with an empty search`, pal.g.includes('Projects') && pal.hit && pal.page === 'pj1' && !pal.g0.includes('Projects'), pal);
    // P6 review (owner): typing a project name and pressing Enter (first item) opens the project page, not a job.
    await closeAll(p);
    await safe(p, () => go('dashboard')); await W(p, 300);
    const palE = await safe(p, () => { const before = document.querySelector('#main [data-projpage]')?.dataset.projpage || null; openPalette(); const i = document.querySelector('#palIn'); i.value = 'Richmond Towers'; i.dispatchEvent(new Event('input'));
      const g = [...document.querySelectorAll('#palRes .grp')].map(x => x.textContent), jobs = g.includes('Jobs'), first = document.querySelector('#palRes .it')?.textContent.replace(/\s+/g, ' ').trim();
      i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      return { before, g, jobs, first, page: document.querySelector('#main [data-projpage]')?.dataset.projpage }; });
    await closeAll(p);
    check(`${vn} G1b search palette (owner): "Richmond Towers" lists the Projects group before the job rows; Enter opens the project page pj1`,
      palE && palE.g && palE.g.indexOf('Projects') >= 0 && palE.jobs && palE.g.indexOf('Projects') < palE.g.indexOf('Jobs') && /^Richmond Towers/.test(palE.first || '') && palE.before === null && palE.page === 'pj1', palE);
    const palA = await palProj(p, '310 Richmond');
    check(`${vn} G2 search palette also matches the site address`, palA.items && palA.items.some(t => /Richmond Towers/.test(t)), palA);
    await as(p, 'u_super');
    const palS1 = await palProj(p, 'Oxford'), palS2 = await palProj(p, 'Richmond');
    check(`${vn} G3 search palette, Team Leader: no out-of-scope project (pj2, Electrical crew); own-team pj1 found`,
      palS1.items && !palS1.items.some(t => /Oxford St townhomes/.test(t)) && palS2.items && palS2.items.some(t => /Richmond Towers/.test(t)), { palS1, palS2 });
    await as(p, 'u_acct');
    const palC = await palProj(p, 'example');
    const accOpen = await safe(p, () => { openPalette(); const i = document.querySelector('#palIn'); i.value = 'Oxford St townhomes'; i.dispatchEvent(new Event('input'));
      const it = [...document.querySelectorAll('#palRes .it')].find(x => /Oxford St townhomes/.test(x.textContent)); if (it) it.click();
      return { hit: !!it, page: document.querySelector('#main [data-projpage]')?.dataset.projpage, ed: !!document.querySelector('#edProj') }; });
    check(`${vn} G4 search palette, accountant: sees all projects (pj1 and pj2) and opens them read-only (no Edit)`,
      palC.items && palC.items.some(t => /Richmond Towers/.test(t)) && palC.items.some(t => /Oxford St townhomes/.test(t)) && accOpen.hit && accOpen.page === 'pj2' && !accOpen.ed, { palC, accOpen });
    // ======================= H. Team change guard (P1 review, interim), stop paths, XSS =======================
    // "Taking a project out of its team" (owner decision, Dec 2026 — ROADMAP): only the owner and a dispatcher / Team Leader who
    // manages EVERY team in use may set an existing team project to "No team".
    const teamOpts = () => safe(p, () => [...document.querySelectorAll('#overlays select[name=team] option')].map(o => o.value).join(','));
    // pj1 back on North crew (db + local copy) — used in finally blocks so a failed step never leaves pj1 without its team
    const pj1Back = () => safe(p, async () => { await db.doc('projects/pj1').update({ teamId: 't_north' }); const r = projectById('pj1'); if (r) r.teamId = 't_north'; });
    // (1) Team Leader managing one team (North crew): no "No team" option on the existing team project pj1, only own teams;
    // the field is labelled "Team" (not optional) with the hint saying who may take a project out of its team
    let h1o, h1t, h1d, h1l;
    try {
      await as(p, 'u_super'); await editForm(p, 'pj1'); h1o = await teamOpts();
      h1l = await safe(p, () => ({ label: document.querySelector('#overlays label[for=pjTeam]')?.textContent, hint: document.querySelector('#overlays [data-teamhint]')?.textContent }));
      // forced by hand (the select value set to "" although there is no such option) → refused before any write
      await setTeam(p, ''); await p.click(SAVE); await W(p, 600);
      h1t = await toasts(p); h1d = await projDoc(p, 'pj1');
    } finally { await closeAll(p); if ((await projDoc(p, 'pj1'))?.teamId !== 't_north') await pj1Back(); }
    check(`${vn} H1 Team Leader of one team: team select on an existing team project = own teams only (no "No team"); forced "No team" refused, nothing written`,
      h1o === 't_north' && /can't take this project out of its team/.test(h1t) && !/Project saved/.test(h1t) && h1d && h1d.teamId === 't_north', { h1o, h1t, teamId: h1d && h1d.teamId });
    check(`${vn} H1f Team Leader of one team: the field is labelled "Team" (not "Team (optional)") with the hint "Only the owner or a dispatcher / Team Leader of every team can take a project out of its team."`,
      h1l && h1l.label === 'Team' && h1l.hint === 'Only the owner or a dispatcher / Team Leader of every team can take a project out of its team.', h1l);
    // (2) forced through a stale copy: when the form opens the local copy says this Team Leader manages every team ("No team" is
    // offered); the correct copy arrives before the save transaction reads the project → refused inside projTx, nothing written
    let h1s;
    try {
      await clearToasts(p);
      await safe(p, () => { window.__keepTM = S.teams.map(t => ({ id: t.id, m: idList(t.managerIds).slice() })); S.teams.forEach(t => { if (!idList(t.managerIds).includes('u_super')) t.managerIds = idList(t.managerIds).concat('u_super'); }); });
      await editForm(p, 'pj1'); const so = await teamOpts(); await setTeam(p, '');
      await safe(p, () => { const own = Object.hasOwn(db, 'doc'), od = db.doc; window.__dbDocOwn = own; window.__dbDoc = od; window.__getN = 0;
        db.doc = function (path) { const r = od.call(db, path);
          if (path === 'projects/pj1' && r && typeof r.get === 'function') { const og = r.get; r.get = function () { // the correct team managers arrive first
            window.__getN++; window.__keepTM.forEach(k => { const t = S.teams.find(x => x.id === k.id); if (t) t.managerIds = k.m.slice(); }); return og.apply(this, arguments); }; }
          return r; }; });
      await p.click(SAVE); await W(p, 800);
      const getN = await safe(p, () => window.__getN); // read before projDoc below (its own read of projects/pj1 would count)
      h1s = { so, getN, t: await toasts(p), d: (await projDoc(p, 'pj1'))?.teamId, tx: await safe(p, () => typeof db.runTransaction) };
    } finally {
      await safe(p, () => { if (window.__dbDocOwn) db.doc = window.__dbDoc; else delete db.doc; delete window.__getN;
        (window.__keepTM || []).forEach(k => { const t = S.teams.find(x => x.id === k.id); if (t) t.managerIds = k.m.slice(); }); delete window.__keepTM; });
      await closeAll(p); if ((await projDoc(p, 'pj1'))?.teamId !== 't_north') await pj1Back();
    }
    const h1m = await safe(p, () => S.teams.map(t => t.id + ':' + idList(t.managerIds).includes('u_super')).join());
    // getN === 1: the patched project read ran exactly once (the save step's fresh read), so the form check passed and the
    // refusal came from projTx (this test db has no runTransaction → projTx's non-transaction branch)
    check(`${vn} H1b forced through a stale copy ("No team" offered by a stale team list): refused in the save step (projTx, non-transaction branch) with the message, project unchanged; team managers restored`,
      h1s && h1s.so === ',t_north,t_elec,t_maint' && h1s.getN === 1 && h1s.tx === 'undefined' && /can't take this project out of its team/.test(h1s.t) && !/Project saved/.test(h1s.t) && h1s.d === 't_north' && h1m === 't_north:true,t_elec:false,t_maint:false', { h1s, h1m });
    // (3) the dispatcher who manages every team in use: "No team" offered and allowed; then the team is set back
    let h1c;
    try {
      await as(p, 'u_dispatch'); await editForm(p, 'pj1'); const o = await teamOpts(); await setTeam(p, ''); await p.click(SAVE); await W(p, 800);
      h1c = { o, t: await toasts(p), d: (await projDoc(p, 'pj1'))?.teamId };
    } finally {
      await closeAll(p); await as(p, 'u_dispatch'); await editForm(p, 'pj1'); await setTeam(p, 't_north'); await p.click(SAVE); await W(p, 800); await closeAll(p);
    }
    const h1back = (await projDoc(p, 'pj1'))?.teamId;
    check(`${vn} H1c dispatcher of every team in use: "No team" offered and saved; set back to North crew`,
      h1c && h1c.o === ',t_north,t_elec,t_maint' && /Project saved/.test(h1c.t) && h1c.d === null && h1back === 't_north', { h1c, h1back });
    // (4) a NEW project with "No team" made by the Team Leader (its creator) is still allowed, and the creator keeps edit
    let h1n;
    try {
      await as(p, 'u_super'); await clearToasts(p);
      await safe(p, () => projectForm()); await W(p, 300); const o = await teamOpts();
      await p.fill('#pjName', 'TL no-team new'); await p.selectOption('#pjCust', 'c1'); await setTeam(p, ''); await p.click(SAVE); await W(p, 800);
      const x = (await allProj(p)).find(r => r.name === 'TL no-team new');
      h1n = { o, t: await toasts(p), id: x && x.id, teamId: x ? x.teamId : 'none', by: x && x.createdById, ed: x ? await safe(p, i => can.editProject(projectById(i)), x.id) : null };
    } finally {
      await closeAll(p);
      await safe(p, async () => { const ids = (await db.collection('projects').get()).docs.filter(d => d.data().name === 'TL no-team new').map(d => d.id);
        ids.forEach(id => delete db.cols.projects[id]); S.projects = S.projects.filter(x => !ids.includes(x.id)); });
    }
    check(`${vn} H1d Team Leader creates a NEW project with "No team" (offered on create): saved with no team, creator = the Team Leader, who keeps edit`,
      h1n && h1n.o === ',t_north' && /Project created/.test(h1n.t) && h1n.teamId === null && h1n.by === 'u_super' && h1n.ed === true, h1n);
    // (5) D1: the dispatcher of every team is not offered "No team" where they would then be refused (projTeamLosesMe: with no
    // team they would no longer see it). No value of the company rule "Who sees unassigned jobs" hides a no-team project from a
    // dispatcher of every team (they manage at least one team), so the case is a Solo-made team project (stays Solo's with no
    // team) — the new North project d, which has no jobs (pj1 has jobs the dispatcher sees, so it would stay visible).
    // Checked under both rule values (db + S.config); the owner is still offered "No team".
    let h1e;
    try {
      await safe(p, async i => { window.__keepCR = S.config.companyRules; window.__keepBy = projectById(i).createdById;
        await db.doc('projects/' + i).update({ createdById: 'u_solo' }); projectById(i).createdById = 'u_solo'; }, d.id);
      h1e = {};
      for (const rule of ['team', 'office']) {
        await safe(p, async r => { const c = Object.assign({}, S.config.companyRules || {}, { unassigned: r }); await db.doc('app/config').update({ companyRules: c }); S.config.companyRules = c; }, rule);
        await as(p, 'u_dispatch'); await editForm(p, d.id);
        h1e[rule] = { o: await teamOpts(), label: await safe(p, () => document.querySelector('#overlays label[for=pjTeam]')?.textContent), hint: await safe(p, () => document.querySelector('#overlays [data-teamhint]')?.textContent), jobs: await safe(p, i => projJobs(projectById(i)).length, d.id) };
        await closeAll(p);
      }
      await as(p, 'u_owner'); await editForm(p, d.id); h1e.owner = await teamOpts(); await closeAll(p);
    } finally {
      await closeAll(p);
      await safe(p, async i => { const by = window.__keepBy || 'u_owner'; await db.doc('projects/' + i).update({ createdById: by }); projectById(i).createdById = by;
        S.config.companyRules = window.__keepCR; await db.doc('app/config').update({ companyRules: window.__keepCR || {} }); delete window.__keepCR; delete window.__keepBy; }, d.id);
    }
    const h1eBack = await safe(p, async i => ({ by: (await db.doc('projects/' + i).get()).data().createdById, rule: companyRules().unassigned, teamId: (await db.doc('projects/' + i).get()).data().teamId }), d.id);
    check(`${vn} H1e D1 dispatcher of every team, project they would no longer see with no team (Solo-made, either rule value): "No team" not offered (label "Team", hint says why); owner still offered "No team"; restored`,
      h1e && ['team', 'office'].every(r => h1e[r] && h1e[r].jobs === 0 && h1e[r].o === 't_north,t_elec,t_maint' && h1e[r].label === 'Team' && /you would no longer see this project/.test(h1e[r].hint || '')) &&
      h1e.owner === ',t_north,t_elec,t_maint' && h1eBack && h1eBack.by !== 'u_solo' && h1eBack.rule === 'team' && h1eBack.teamId === 't_north', { h1e, h1eBack });
    // (6) the project's team is missing from the local team list (removed / not loaded): kept as "Unknown team" (selected), so
    // saving another field (name) keeps the team; the owner edits it
    let h1g; const pj1Name = (await projDoc(p, 'pj1'))?.name;
    try {
      await safe(p, async () => { await db.doc('projects/pj1').update({ teamId: 't_gone' }); projectById('pj1').teamId = 't_gone'; });
      await as(p, 'u_owner'); await editForm(p, 'pj1');
      const sel = await safe(p, () => { const s = document.querySelector('#pjTeam'); return { v: s.value, t: s.selectedOptions[0]?.textContent, o: [...s.options].map(o => o.value).join(',') }; });
      await p.fill('#pjName', 'Richmond unknown team'); await p.click(SAVE); await W(p, 800);
      const d1 = await projDoc(p, 'pj1');
      h1g = { sel, t: await toasts(p), teamId: d1?.teamId, name: d1?.name };
    } finally {
      await closeAll(p);
      await safe(p, async n => { await db.doc('projects/pj1').update({ teamId: 't_north', name: n }); const r = projectById('pj1'); r.teamId = 't_north'; r.name = n; }, pj1Name);
    }
    const h1gBack = await projDoc(p, 'pj1');
    check(`${vn} H1g project team not in the team list: shown as "Unknown team" (selected); saving the name keeps the team; restored`,
      h1g && h1g.sel.v === 't_gone' && h1g.sel.t === 'Unknown team' && /Project saved/.test(h1g.t) && h1g.teamId === 't_gone' && h1g.name === 'Richmond unknown team' && h1gBack.teamId === 't_north' && h1gBack.name === pj1Name, { h1g, h1gBack: { teamId: h1gBack?.teamId, name: h1gBack?.name } });
    // the interim guard (projTeamLosesMe) still works where the rule hides a no-team project: the db copy says a SOLO user made
    // it (a Solo no-team project stays theirs) while the local copy says the owner did → refused inside the save transaction
    // (on the new North project d — no jobs, so only the team decides who sees it). The dispatcher of every team may set
    // "No team", so the guard is what stops this save.
    await as(p, 'u_dispatch'); await clearToasts(p); await dbSet(p, 'projects/' + d.id, { createdById: 'u_solo' });
    await editForm(p, d.id); await setTeam(p, ''); await p.click(SAVE); await W(p, 800);
    const h2t = await toasts(p); const h2d = await projDoc(p, d.id);
    await dbSet(p, 'projects/' + d.id, { createdById: 'u_owner' });
    const h2g = await safe(p, i => ({ solo: projTeamLosesMe(Object.assign({}, projectById(i), { createdById: 'u_solo' }), null), own: projTeamLosesMe(projectById(i), null) }), d.id);
    await safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
    check(`${vn} H2 the guard in the save transaction (latest db copy: Solo-made project): refused with the message, nothing written; projTeamLosesMe true only where the project would be hidden`,
      /you would no longer see the project/.test(h2t) && h2d && h2d.teamId === 't_north' && h2g.solo === true && h2g.own === false, { h2t, h2d: h2d && h2d.teamId, h2g });
    await as(p, 'u_dispatch'); await editForm(p, 'pj1'); await setTeam(p, 't_maint'); await p.click(SAVE); await W(p, 800);
    const h3t = await toasts(p); const h3d = await projDoc(p, 'pj1');
    await editForm(p, 'pj1'); await setTeam(p, 't_north'); await p.click(SAVE); await W(p, 800);
    const h3b = await projDoc(p, 'pj1');
    check(`${vn} H3 dispatcher may still move a project between teams they manage (t_north → t_maint → t_north)`, /Project saved/.test(h3t) && h3d.teamId === 't_maint' && h3b.teamId === 't_north', { h3t, h3d: h3d.teamId, h3b: h3b.teamId });
    await as(p, 'u_owner'); await editForm(p, d.id); await setTeam(p, ''); await p.click(SAVE); await W(p, 800);
    const h4t = await toasts(p); const h4d = await projDoc(p, d.id);
    check(`${vn} H4 owner can still set "No team"`, /Project saved/.test(h4t) && h4d.teamId === null, { h4t, h4d: h4d.teamId });
    // stop paths: closed / made inactive in the db after the form opened → refused, nothing written
    for (const [k, v, back] of [['closed', { status: 'closed' }, { status: 'open' }], ['inactive', { active: false }, { active: true }]]) {
      await editForm(p, d.id); await p.fill('#pjName', 'Maple Court ' + k); await dbSet(p, 'projects/' + d.id, v);
      await p.click(SAVE); await W(p, 800);
      const st = await toasts(p); const sd = await projDoc(p, d.id); await dbSet(p, 'projects/' + d.id, back);
      check(`${vn} H5 project ${k} meanwhile (in the db): save refused with the message, nothing written`, /closed or made inactive meanwhile — nothing was saved/.test(st) && sd.name === 'Maple Court', { st, name: sd.name });
    }
    await as(p, 'u_super'); await editForm(p, 'pj1'); await p.fill('#pjName', 'Richmond moved'); await dbSet(p, 'projects/pj1', { teamId: 't_elec' });
    await p.click(SAVE); await W(p, 800);
    const h6t = await toasts(p); const h6d = await projDoc(p, 'pj1'); await dbSet(p, 'projects/pj1', { teamId: 't_north' });
    check(`${vn} H6 project moved out of the Team Leader's teams meanwhile: save refused ("no longer in your teams"), nothing written`,
      /no longer in your teams — nothing was saved/.test(h6t) && h6d.name === 'Richmond Towers (example)' && h6d.teamId === 't_elec', { h6t, h6d });
    // XSS: a project name / site address with HTML is shown as text everywhere
    await as(p, 'u_owner');
    const XN = '<img src=x onerror="window.__x=1">';
    await safe(p, async n => { const rec = { name: n, customerId: 'c3', siteAddress: n, status: 'open', active: true, billing: 'project', billingAt: null, billingBy: null, billingById: null, notes: n, teamId: 't_north', createdAt: new Date().toISOString(), createdBy: 'Test', createdById: 'u_owner', closedAt: null, closedBy: null, closedById: null };
      await db.doc('projects/pjx').set(rec); S.projects.push(Object.assign({ id: 'pjx' }, rec)); go('projects'); }, XN);
    await W(p, 300); await chip(p, 'all');
    const xl = await safe(p, () => { const r = document.querySelector('#main [data-proj="pjx"]'); return r && { t: r.textContent, img: !!document.querySelector('#main img[src="x"]') }; });
    await safe(p, () => openProject('pjx')); await W(p, 300);
    const xp = await safe(p, () => ({ h1: document.querySelector('#main [data-projpage] h1')?.textContent, crumb: document.querySelector('#top .crumb')?.textContent, img: !!document.querySelector('img[src="x"]') }));
    const xq = await palProj(p, '<img'); await W(p, 300);
    const xw = await safe(p, () => window.__x);
    await safe(p, async () => { delete db.cols.projects.pjx; S.projects = S.projects.filter(x => x.id !== 'pjx'); go('projects'); });
    check(`${vn} H7 XSS: an HTML project name shows as text on the list, the page, the top bar and the search palette; no script ran`,
      xl && xl.t.includes(XN) && !xl.img && xp.h1 === XN && xp.crumb === XN && !xp.img && xq.items && xq.items.some(t => t.includes('<img src=x')) && !xq.img && xw === undefined, { xl, xp, xq, xw });
    // ======================= I. No-team project and the company rule "Who sees unassigned jobs" (P2, owner decision) =======================
    // pjn: no team, made by the owner; pjc: no team, made by the Team Leader; pjs: no team, made by the Solo user (stays theirs);
    // pjm: no team, made by a user whose record is missing (W4: fails closed — like a Solo-made project, never opened to the office).
    const NOTEAM = { pjn: 'u_owner', pjc: 'u_super', pjs: 'u_solo', pjm: 'u_gone_missing' };
    await safe(p, async m => { for (const [id, by] of Object.entries(m)) { const rec = { name: 'No-team ' + id, customerId: 'c3', siteAddress: null, status: 'open', active: true, billing: 'project', billingAt: null, billingBy: null, billingById: null, notes: '', teamId: null, createdAt: new Date().toISOString(), createdBy: 'Test', createdById: by, closedAt: null, closedBy: null, closedById: null };
      await db.doc('projects/' + id).set(rec); S.projects.push(Object.assign({ id }, rec)); } }, NOTEAM);
    // who sees / may edit each no-team project, per rule value; u_super0 = the Team Leader while managing NO team
    const matrix = async rule => safe(p, r => {
      const keep = S.config.companyRules, keepM = S.teams.find(t => t.id === 't_north').managerIds.slice(), keepU = S.userId, out = {};
      try {
        S.config.companyRules = Object.assign({}, keep || {}, { unassigned: r });
        for (const u of ['u_owner', 'u_acct', 'u_dispatch', 'u_super', 'u_super0', 'u_solo', 'u_tech1']) {
          if (u === 'u_super0') S.teams.find(t => t.id === 't_north').managerIds = keepM.filter(x => x !== 'u_super');
          setUser(u === 'u_super0' ? 'u_super' : u, true);
          out[u] = ['pjn', 'pjc', 'pjs', 'pjm'].map(id => { const x = projectById(id); return (projVisible(x) ? 'V' : '-') + (can.editProject(x) ? 'E' : '-'); }).join(' ');
          if (u === 'u_super0') S.teams.find(t => t.id === 't_north').managerIds = keepM.slice();
        }
      } finally { S.config.companyRules = keep; S.teams.find(t => t.id === 't_north').managerIds = keepM; setUser(keepU, true); }
      return out;
    }, rule);
    const mT = await matrix('team'), mO = await matrix('office');
    // order of each cell: pjn (owner's) pjc (Team Leader's) pjs (Solo's) pjm (creator missing); V = sees, E = may edit
    // "Seeing is not editing" (owner decision, Dec 2026): a no-team project is READ ONLY (V) for a dispatcher / Team Leader who
    // sees it through the rule; edit (VE) only for the owner, its creator, and a dispatcher / Team Leader of EVERY team
    // (u_dispatch manages all three teams; u_super only North crew).
    const wantT = { u_owner: 'VE VE VE VE', u_acct: 'V- V- V- V-', u_dispatch: 'VE VE -- --', u_super: 'V- VE -- --', u_super0: '-- VE -- --', u_solo: '-- -- VE --', u_tech1: '-- -- -- --' };
    const wantO = Object.assign({}, wantT, { u_super0: 'V- VE -- --' });
    check(`${vn} I1 rule "team" (default: owner + team dispatchers / Team Leaders): a Team Leader with a team SEES a no-team project but may edit only their own (read only otherwise); the dispatcher of every team edits it; one managing NO team only their own; Solo-made stays Solo's; a project whose creator record is missing fails closed (W4: owner + accountant only); owner, accountant (read) always; technician never`,
      JSON.stringify(mT) === JSON.stringify(wantT), { got: mT, want: wantT });
    check(`${vn} I2 rule "office" (everyone in the office): a Team Leader managing no team sees a no-team project too, read only (edits only their own); Solo-made still Solo's; technician never`,
      JSON.stringify(mO) === JSON.stringify(wantO), { got: mO, want: wantO });
    // the dispatcher of every team loses one team (Electrical crew) → no longer "every team": read only on the owner's no-team
    // project; the creator keeps edit; with no team at all in use nobody is "of every team"
    const mAll = await safe(p, () => { const keepU = S.userId, el = S.teams.find(t => t.id === 't_elec'), keepM = el.managerIds.slice(), keepT = S.teams, out = {};
      try {
        setUser('u_dispatch', true); el.managerIds = []; out.lost = (projVisible(projectById('pjn')) ? 'V' : '-') + (can.editProject(projectById('pjn')) ? 'E' : '-');
        el.managerIds = keepM.slice(); out.back = (can.editProject(projectById('pjn')) ? 'E' : '-');
        S.teams = []; out.noTeams = projManagesAll();
      } finally { S.teams = keepT; el.managerIds = keepM; setUser(keepU, true); }
      return out; });
    check(`${vn} I2b dispatcher missing one team → read only (V-) on a no-team project; all teams again → edit; no team in use → nobody counts as "of every team"`,
      mAll && mAll.lost === 'V-' && mAll.back === 'E' && mAll.noTeams === false, mAll);
    // a team set "not in use" (active:false — teamList() leaves it out) does not count: the dispatcher who manages every team IN
    // USE but not the unused one still counts as "of every team" (edit on the owner's no-team project); back in use → read only
    const mOff = await safe(p, () => { const keepU = S.userId, mt = S.teams.find(t => t.id === 't_maint'), keepM = mt.managerIds.slice(), keepA = mt.active, out = {};
      try {
        setUser('u_dispatch', true); mt.managerIds = keepM.filter(x => x !== 'u_dispatch'); mt.active = false;
        out.unused = { inList: teamList().some(t => t.id === 't_maint'), all: projManagesAll(), e: can.editProject(projectById('pjn')) ? 'E' : '-' };
        mt.active = true;
        out.inUse = { inList: teamList().some(t => t.id === 't_maint'), all: projManagesAll(), e: can.editProject(projectById('pjn')) ? 'E' : '-' };
      } finally { mt.managerIds = keepM; mt.active = keepA; setUser(keepU, true); }
      out.restored = { m: mt.managerIds.join(), a: mt.active };
      return out; });
    check(`${vn} I2c a team "not in use" (not managed by the dispatcher) is left out: the dispatcher still counts as "of every team" (edit on an office-made no-team project); the team back in use → no edit`,
      mOff && mOff.unused.inList === false && mOff.unused.all === true && mOff.unused.e === 'E' && mOff.inUse.inList === true && mOff.inUse.all === false && mOff.inUse.e === '-' && mOff.restored.a === true && /u_dispatch/.test(mOff.restored.m), mOff);
    // the list follows the same rule (UI): Team Leader managing NO team, rule "team" → pjn not listed; rule "office" → listed
    const listRule = async rule => { let r;
      try {
        await safe(p, x => { S.config.companyRules = Object.assign({}, S.config.companyRules || {}, { unassigned: x }); S.teams.find(t => t.id === 't_north').managerIds = ['u_dispatch']; }, rule);
        await as(p, 'u_super'); await safe(p, () => go('projects')); await W(p, 200); await chip(p, 'all'); r = (await rows(p)).map(x => x.id);
      } finally { await safe(p, () => { S.config.companyRules = Object.assign({}, S.config.companyRules || {}, { unassigned: 'team' }); S.teams.find(t => t.id === 't_north').managerIds = ['u_super', 'u_dispatch']; }); }
      return r; };
    const lT = await listRule('team'), lO = await listRule('office');
    check(`${vn} I3 Projects list, Team Leader managing no team: rule "team" → only their own no-team project; rule "office" → the owner's no-team project too (never the Solo one)`,
      Array.isArray(lT) && lT.includes('pjc') && !lT.includes('pjn') && !lT.includes('pjs') && Array.isArray(lO) && lO.includes('pjc') && lO.includes('pjn') && !lO.includes('pjs') && !lT.includes('pjm') && !lO.includes('pjm'), { lT, lO });
    // UI (rule "team"): the North crew Team Leader opens the owner's no-team project pjn — read only: no Edit, no Add job;
    // their own pjc: Edit + Add job. The dispatcher of every team: Edit + Add job on pjn.
    const pageBtns = async (u, id) => { await as(p, u); return safe(p, x => { openProject(x); const w = document.querySelector('#main [data-projpage]'); return { page: w?.dataset.projpage, ed: !!document.querySelector('#edProj'), add: !!document.querySelector('#pjAddJob') }; }, id); };
    const i4 = { supN: await pageBtns('u_super', 'pjn'), supC: await pageBtns('u_super', 'pjc'), disN: await pageBtns('u_dispatch', 'pjn'), ownN: await pageBtns('u_owner', 'pjn') };
    check(`${vn} I4 project page: read-only Team Leader on the owner's no-team project sees it with NO Edit and NO Add job; Edit + Add job on their own no-team project, for the dispatcher of every team and the owner`,
      i4.supN.page === 'pjn' && !i4.supN.ed && !i4.supN.add && i4.supC.page === 'pjc' && i4.supC.ed && i4.supC.add && i4.disN.ed && i4.disN.add && i4.ownN.ed && i4.ownN.add, i4);
    // the job form's project list: only projects the person may edit (pjn is NOT offered to the read-only Team Leader)
    const pick = async u => { await as(p, u); return safe(p, () => { openJobForm(); const f = [...document.querySelectorAll('#overlays form')].pop(); const o = f.projectId ? [...f.projectId.options].map(x => x.value).filter(Boolean) : []; closeOverlay(); return o; }); };
    const i5 = { sup: await pick('u_super'), dis: await pick('u_dispatch') };
    check(`${vn} I5 job form project list: read-only Team Leader gets pj1 + own pjc, NOT the owner's no-team pjn (nor Solo / missing-creator ones); the dispatcher of every team gets pjn too`,
      Array.isArray(i5.sup) && i5.sup.includes('pj1') && i5.sup.includes('pjc') && !i5.sup.includes('pjn') && !i5.sup.includes('pjs') && !i5.sup.includes('pjm') && Array.isArray(i5.dis) && i5.dis.includes('pjn') && i5.dis.includes('pjc'), i5);
    // forced: the read-only Team Leader opens Edit by a direct call and saves → refused, nothing written
    await as(p, 'u_super'); await clearToasts(p);
    await safe(p, () => { openProject('pjn'); projectForm(projectById('pjn')); }); await W(p, 300);
    await p.fill('#pjName', 'Forced rename'); await p.click(SAVE); await W(p, 800);
    const i6 = { t: await toasts(p), name: (await projDoc(p, 'pjn'))?.name };
    await closeAll(p);
    check(`${vn} I6 forced Edit (direct call) by the read-only Team Leader: refused ("You can only view this project"), nothing written`,
      /You can only view this project/.test(i6.t) && i6.name === 'No-team pjn', i6);
    // forced in the save transaction: the local copy says this Team Leader created pjn, the database copy says the owner → refused
    await clearToasts(p); await safe(p, () => { projectById('pjn').createdById = 'u_super'; openProject('pjn'); }); await W(p, 200);
    await safe(p, () => projectForm(projectById('pjn'))); await W(p, 300);
    await p.fill('#pjName', 'Forced rename 2'); await p.click(SAVE); await W(p, 800);
    const i7 = { t: await toasts(p), name: (await projDoc(p, 'pjn'))?.name };
    await closeAll(p); await safe(p, () => { projectById('pjn').createdById = 'u_owner'; });
    check(`${vn} I7 forced through a stale local copy (local: creator = this Team Leader; database: the owner): refused in the save transaction ("You can only view this project"), nothing written`,
      /You can only view this project/.test(i7.t) && i7.name === 'No-team pjn', i7);
    // forced from the job form: pjn put into the project list by hand → "Choose an open project you can add jobs to.", no job
    const jobsN = async () => (await safe(p, async () => (await db.collection('jobs').get()).docs.filter(d => d.data().projectId === 'pjn').length));
    await clearToasts(p); await safe(p, () => openJobForm()); await W(p, 400);
    await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.projKind.value = 'project'; f.projKind.dispatchEvent(new Event('change'));
      f.projectId.appendChild(Object.assign(document.createElement('option'), { value: 'pjn', textContent: 'pjn' })); f.projectId.value = 'pjn'; f.projectId.dispatchEvent(new Event('change'));
      f.siteAddress.value = '5 Forced St, London, ON'; const d = new Date(); d.setDate(d.getDate() + 20); d.setHours(10, 0, 0, 0); f.scheduledAt.value = toLocalInput(d.toISOString()); f.requestSubmit(); });
    await W(p, 1500);
    const i8 = { t: await toasts(p), err: await safe(p, () => [...document.querySelectorAll('#overlays .ferr, #overlays [role=alert], #overlays .field .err')].map(x => x.textContent).join(' | ')), n: await jobsN() };
    await closeAll(p);
    // and the fresh re-read right before the job write: allowed locally (local copy: creator = this Team Leader), database says
    // the owner → refused with the view-only message, no job
    await clearToasts(p); await safe(p, () => { projectById('pjn').createdById = 'u_super'; openJobForm(); }); await W(p, 400);
    await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.projKind.value = 'project'; f.projKind.dispatchEvent(new Event('change')); f.projectId.value = 'pjn'; f.projectId.dispatchEvent(new Event('change'));
      f.siteAddress.value = '6 Forced St, London, ON'; const d = new Date(); d.setDate(d.getDate() + 21); d.setHours(10, 0, 0, 0); f.scheduledAt.value = toLocalInput(d.toISOString()); f.requestSubmit(); });
    await W(p, 2000);
    const i9 = { t: await toasts(p), n: await jobsN() };
    await closeAll(p); await safe(p, () => { const x = projectById('pjn'); if (x) x.createdById = 'u_owner'; });
    check(`${vn} I8 forced from the job form (pjn added to the project list by hand): refused ("Choose an open project you can add jobs to."), no job`,
      /Choose an open project you can add jobs to/.test(String(i8.t) + ' ' + String(i8.err)) && i8.n === 0, i8);
    check(`${vn} I9 fresh read of the project right before the job write (local copy allowed it, database copy is view only): refused ("You can only view this project"), no job`,
      /You can only view this project/.test(i9.t) && i9.n === 0, i9);
    await as(p, 'u_owner');
    await safe(p, () => { ['pjn', 'pjc', 'pjs', 'pjm'].forEach(id => delete db.cols.projects[id]); S.projects = S.projects.filter(x => !['pjn', 'pjc', 'pjs', 'pjm'].includes(x.id)); setUser('u_owner', true); });
    const errs = log.filter(l => /pageerror|TypeError|ReferenceError/.test(l));
    check(`${vn} no page errors`, !errs.length, errs.slice(0, 5));
    await ctx.close();
  }
  await b.close();
  const fail = results.filter(r => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} passed`);
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
