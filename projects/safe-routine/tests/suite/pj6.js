// pj6: Projects round P6 (ROADMAP "P6 decisions"): the example data (projects pj3-pj7 and their jobs j14-j21, audit lines, the
// owner's reopen notice), the project NAME on the technician's "Up next" card and in the OFFICE lists (Jobs, Archive, calendar
// boxes / list / Unassigned tray — never on the project page's own job list, never the unit label or resident data), office search
// by project name, the search placeholders, the archive search by project name, and the billing hint shown only to people who
// can't change the billing. Phone (390x844) + desktop (1280x800).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 200) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 200); };
const closeAll = p => safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
const noHScroll = p => safe(p, () => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const chips = p => safe(p, () => [...document.querySelectorAll('#main .lchips [data-f]')].map(b => b.dataset.f + ':' + b.querySelector('.faint').textContent + (b.classList.contains('active') ? '*' : '')).join(','));
const rows = p => safe(p, () => [...document.querySelectorAll('#main [data-proj]')].filter(r => !r.hidden).map(r => ({ id: r.dataset.proj, t: r.textContent.replace(/\s+/g, ' ').trim(), mark: !!r.querySelector('[data-pjromarkrow]'), red: [...r.querySelectorAll('[data-pc].bad')].map(x => x.dataset.pc) })));
// Everything on the page a person could read: text + every attribute value (no SCRIPT / STYLE).
const pageText = p => safe(p, () => { const c = document.body.cloneNode(true); c.querySelectorAll('script,style').forEach(e => e.remove());
  return c.textContent + ' ' + [...c.querySelectorAll('*')].map(e => [...e.attributes].map(a => a.value).join(' ')).join(' '); });
const head = p => safe(p, () => { const m = document.querySelector('#main'), q = s => m.querySelector(s);
  return { chip: q('[data-projchip]')?.textContent.trim() || null, unit: q('[data-resunit]')?.textContent.trim() || null, name: q('[data-resname]')?.textContent.trim() || null,
    call: q('[data-rescall]') ? q('[data-rescall]').getAttribute('href') : null }; });
// Job list rows (Jobs / Archive) with this ref: their [data-projname] texts.
const jobRows = (p, sel) => safe(p, sel => [...document.querySelectorAll(sel)].map(r => ({ t: r.textContent.replace(/\s+/g, ' ').trim(), pj: [...r.querySelectorAll('[data-projname]')].map(x => x.textContent.trim()) })), sel);
const NEW_JOBS = ['j14', 'j15', 'j17', 'j18', 'j19', 'j20', 'j21'];
const OPEN_NEW = ['j14', 'j15', 'j17', 'j18', 'j21'];
// Fingerprints of the P5 seed (j1-j13, pj1 + pj2, users, teams, customers, equipment) taken from the app BEFORE round P6 (dates
// replaced by "D", keys sorted): P6 must not change any of them (other tests compare them).
const FP0 = { jobs: 'ute7oz', proj: 'lf3k86', users: '18wizb', teams: 'pko45x', cust: '1bj0o3n', eq: '1xbe5oe' };

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const { page: p, log } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
    await as(p, 'u_owner');
    // ======================= S. Seed integrity =======================
    const s = await safe(p, ([NEW_JOBS, FP0]) => {
      const norm = v => Array.isArray(v) ? v.map(norm) : v && typeof v === 'object' ? Object.keys(v).sort().reduce((o, k) => (o[k] = norm(v[k]), o), {}) : typeof v === 'string' && /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/.test(v) ? 'D' : v;
      const hash = x => { let n = 5381; for (let i = 0; i < x.length; i++) n = ((n * 33) ^ x.charCodeAt(i)) >>> 0; return n.toString(36); };
      const byId = a => a.slice().sort((x, y) => x.id < y.id ? -1 : 1);
      const pick = (arr, ids) => ids.map(id => norm(arr.find(x => x.id === id) || null));
      const fp = { jobs: hash(JSON.stringify(pick(S.jobs, Array.from({ length: 13 }, (_, i) => 'j' + (i + 1))))), proj: hash(JSON.stringify(pick(S.projects, ['pj1', 'pj2']))),
        users: hash(JSON.stringify(norm(byId(S.users)))), teams: hash(JSON.stringify(norm(byId(S.teams)))), cust: hash(JSON.stringify(norm(byId(S.customers)))), eq: hash(JSON.stringify(norm(byId(S.equipment)))) };
      const ids = S.projects.map(x => x.id).sort().join();
      const flat = S.projects.every(x => Object.values(x).every(v => v === null || typeof v !== 'object'));
      const names = S.projects.filter(x => !['pj1', 'pj2'].includes(x.id)).map(x => x.name);
      const newText = S.projects.filter(x => !['pj1', 'pj2'].includes(x.id)).map(x => x.name + ' ' + x.siteAddress).concat(NEW_JOBS.map(id => { const j = jobById(id); return (j.siteAddress || '') + ' ' + (j.residentName || '') + ' ' + (j.unitLabel || ''); })).join(' | ');
      const jobs = NEW_JOBS.map(id => jobById(id));
      const phones = jobs.map(j => j.residentPhone).filter(Boolean).sort();
      const resOk = jobs.every(j => j.residentName === null ? j.residentPhone === null : /\(example\)$/.test(j.residentName) && /^519-555-032[1-5]$/.test(j.residentPhone));
      const linkOk = jobs.every(j => { const q = projectById(j.projectId); return !!q && q.customerId === j.customerId && !!j.unitLabel && !!j.createdAt; });
      const refs = S.jobs.map(j => j.refNumber), refsUnique = new Set(refs).size === refs.length;
      const seedIds = S.jobs.map(j => j.id).filter(id => /^j\d+$/.test(id)).sort();
      const inSet = seedIds.every(id => PV_SEED_JOB_IDS.has(id)) && [...PV_SEED_JOB_IDS].every(id => seedIds.includes(id));
      return { fp, fpOk: JSON.stringify(fp) === JSON.stringify(FP0), ids, flat, names, namesOk: names.length === 5 && names.every(n => /\(example\)$/.test(n)), bad: /Richmond Towers|Oxford|townhomes/i.test(newText),
        phones: phones.join(), resOk, linkOk, refsUnique, inSet, seedIds: seedIds.join(), refsNew: jobs.map(j => j.refNumber).join(),
        n: [S.users.length, S.teams.length, S.customers.length, S.equipment.length] };
    }, [NEW_JOBS, FP0]);
    check(`${vn} S1 seed: projects pj1-pj7, flat records, new names end "(example)", no new name / site / unit / resident with "Richmond Towers" / "Oxford" / "townhomes"`,
      s.ids === 'pj1,pj2,pj3,pj4,pj5,pj6,pj7' && s.flat && s.namesOk && !s.bad, s);
    check(`${vn} S2 seed jobs j14, j15, j17-j21: refs JOB-1014/1015/1017-1021, residents "(example)" with 519-555-0321..0325 (or none), job customer = project's paying customer, unit label set, refs unique`,
      s.refsNew === 'JOB-1014,JOB-1015,JOB-1017,JOB-1018,JOB-1019,JOB-1020,JOB-1021' && s.phones === '519-555-0321,519-555-0322,519-555-0323,519-555-0324,519-555-0325' && s.resOk && s.linkOk && s.refsUnique, s);
    check(`${vn} S3 every seed job id is in PV_SEED_JOB_IDS (and nothing else); j1-j13, pj1, pj2, users, teams, customers, equipment unchanged (fingerprints from before P6; 9 users, 3 teams, 4 customers, 4 equipment)`,
      s.inSet && s.fpOk && s.n.join() === '9,3,4,4', { inSet: s.inSet, seedIds: s.seedIds, fp: s.fp, n: s.n });
    // ======================= C. Consistency =======================
    const c = await safe(p, OPEN_NEW => {
      const pj = id => projectById(id), jobsOf = id => projJobs(pj(id));
      const sc = OPEN_NEW.map(id => ({ id, b: schedCheck(checkInput(jobById(id))).blocks }));
      return { pj5: { st: pj('pj5').status, jobs: jobsOf('pj5').map(j => j.id + ':' + isClosed(j)).join() },
        pj6: { active: pj('pj6').active, st: pj('pj6').status, reason: pj('pj6').inactiveReason, jobs: jobsOf('pj6').length },
        pj4: { mark: projReopenMark(pj('pj4')), role: pj('pj4').reopenRole, st: pj('pj4').status, tags: projCounts(pj('pj4')).redtag, team: pj('pj4').teamId },
        pj7: { by: pj('pj7').createdById, solo: projBySolo(pj('pj7')), jobs: jobsOf('pj7').length, cust: pj('pj7').customerId, billing: pj('pj7').billing },
        pj3: { teams: [...new Set(jobsOf('pj3').map(j => j.teamId))].sort().join(), billing: pj('pj3').billing, by: pj('pj3').billingById },
        sc: sc.filter(x => x.b.length), open: OPEN_NEW.every(id => !isClosed(jobById(id))) };
    }, OPEN_NEW);
    check(`${vn} C1 pj5 closed with all its jobs closed; pj6 inactive (reason, its job open); pj4 open, no team, reopened by the dispatcher (owner's mark), 1 red tag; pj7 Solo-made, no jobs; pj3 jobs in two teams, billing per job (accountant)`,
      c.pj5.st === 'closed' && c.pj5.jobs === 'j19:true,j20:true' && c.pj6.active === false && c.pj6.st === 'open' && /condo board/.test(c.pj6.reason) && c.pj6.jobs === 1
      && c.pj4.mark === true && c.pj4.role === 'dispatcher' && c.pj4.st === 'open' && c.pj4.tags === 1 && c.pj4.team === null
      && c.pj7.by === 'u_solo' && c.pj7.solo === true && c.pj7.jobs === 0 && c.pj7.cust === 'c4' && c.pj7.billing === 'job' && c.pj3.teams === 't_maint,t_north' && c.pj3.billing === 'job' && c.pj3.by === 'u_acct', c);
    check(`${vn} C2 the new open example jobs have no scheduling block (schedCheck: licence, TSSA, overlap)`, c.open && Array.isArray(c.sc) && c.sc.length === 0, c.sc);
    const au = await safe(p, async () => (await db.collection('auditlog').get()).docs.map(d => d.data()).filter(a => a.type === 'project').map(a => a.projectId + '|' + a.byId + '|' + a.what));
    const auWant = ['pj3|u_acct|Billing changed — Lakeview Condos (example): One invoice for the whole project → One invoice per job.',
      'pj4|u_owner|Project closed — Whitmore boiler rooms (example): open → closed.',
      'pj4|u_dispatch|Project reopened — Whitmore boiler rooms (example): closed → open (by the Dispatcher). Reason: The board asked for one more boiler check (example).',
      'pj5|u_owner|Project closed — Elm Court duplexes (example): open → closed.',
      'pj6|u_dispatch|Project made inactive — Birch St rowhouses (example): active → inactive. Reason: Waiting for the condo board\'s approval (example).',
      'pj7|u_solo|Billing changed — Hyde Park basement suites (example): One invoice for the whole project → One invoice per job.'];
    check(`${vn} C3 audit log: the 6 example project lines in the real actions' wording`, Array.isArray(au) && au.length === 6 && auWant.every(x => au.includes(x)), au);
    const nt = await safe(p, () => { const n = S.notifications.find(x => x.id === 'pjro_seed1'); return n && { kind: n.kind, to: n.toRole, pid: n.projectId, from: n.fromId, read: n.readBy, level: n.level, msg: n.message }; });
    check(`${vn} C4 the owner's reopen notice (pjro_seed1): kind pjro, to the owner, project pj4, from the dispatcher, unread, the real message with no project name`,
      nt && nt.kind === 'pjro' && nt.to === 'owner' && nt.pid === 'pj4' && nt.from === 'u_dispatch' && Array.isArray(nt.read) && nt.read.length === 0 && nt.msg === 'A project was reopened by a dispatcher. Open it to see which one and why.' && !/Whitmore|example/i.test(nt.msg), nt);
    // ======================= O. Owner: list, pj4, close form, pj7 =======================
    await safe(p, () => { S.ui.projF = 'open'; S.ui.projQ = ''; go('projects'); }); await W(p, 300);
    const oc = await chips(p), or = await rows(p);
    check(`${vn} O1 owner list: chips Open 4 / Closed 2 / Inactive 1 / All 7; pj4 first with the red "red tag" pill and "Reopened by a dispatcher — not seen"`,
      oc === 'open:4*,closed:2,inactive:1,all:7' && or.length === 4 && or[0].id === 'pj4' && or[0].mark && or[0].red.includes('redtag') && or.filter(r => r.mark).length === 1, { oc, or });
    const lay1 = await noHScroll(p);
    await safe(p, () => openProject('pj4')); await W(p, 300);
    const o4 = await safe(p, () => ({ mark: !!document.querySelector('#main [data-pjromark]'), close: !!document.querySelector('#main [data-pjclosebtn]'), add: !!document.querySelector('#main #pjAddJob') }));
    await safe(p, () => projCloseForm(projectById('pj4'))); await W(p, 300);
    const cf = await safe(p, () => { const f = document.querySelector('#overlays [data-pjclose]'); return f && { tag: !!f.querySelector('[data-pjtagwarn]'), open: f.querySelector('[data-pjcloseopen]')?.textContent.trim() || '', dis: f.querySelector('[data-pjclosesave]').disabled }; });
    const lay2 = await noHScroll(p);
    await closeAll(p);
    check(`${vn} O2 pj4 page: owner's reopen mark; close form warns about the open red tag and is blocked (JOB-1018 is open)`, o4.mark && o4.close && cf && cf.tag && /JOB-1018/.test(cf.open) && cf.dis === true, { o4, cf });
    await safe(p, () => openProject('pj7')); await W(p, 300);
    const o7 = await safe(p, () => ({ page: !!document.querySelector('#main [data-projpage="pj7"]'), add: !!document.querySelector('#main #pjAddJob'), units: !!document.querySelector('#main #pjAddUnits'), bill: !!document.querySelector('#main [data-pjbillbtn]'), hint: /Only the owner or the accountant can change this/.test(document.querySelector('#main [data-projinfo]')?.textContent || '') }));
    check(`${vn} O3 owner on the Solo project pj7: page opens, no "Add job" / "Add units" (Solo-made); billing "Change" button and NO "only the owner or the accountant" hint`, o7.page && !o7.add && !o7.units && o7.bill && !o7.hint, o7);
    // ======================= T. Technicians =======================
    await as(p, 'u_handy'); await safe(p, () => go('dashboard')); await W(p, 300);
    const up = await safe(p, () => { const u = document.querySelector('.upnext'); if (!u) return null;
      const r = { txt: u.textContent, pj: u.querySelector('[data-nxproj]')?.textContent.trim() || null, res: [...u.querySelectorAll('[data-rescall]')].map(a => a.getAttribute('href')) };
      document.querySelector('#nxOpen').click(); r.opened = S.view.jobId; return r; });
    check(`${vn} T1 Chris Doyle's Up next = JOB-1014 (today 8:00, before his JOB-1009): "· Lakeview Condos (example)", "Call resident" tel:519-555-0321; no full resident name, no unit label in the project part`,
      up && up.opened === 'j14' && up.pj === '· Lakeview Condos (example)' && up.res.length === 1 && up.res[0] === 'tel:519-555-0321' && !/Grace|Liu/.test(up.txt), up);
    const layH = await noHScroll(p);
    await safe(p, () => openJob('j14')); await W(p, 300);
    const t14 = await head(p), t14t = await pageText(p);
    await safe(p, () => openJob('j15')); await W(p, 300);
    const t15 = await head(p), t15t = await pageText(p);
    check(`${vn} T2 Chris Doyle, JOB-1014 (inside the window): chip "Project: Lakeview Condos (example)", "Unit 3B", "Resident G. L.", "Call resident"; JOB-1015 (outside): chip only, no unit / resident data in the DOM`,
      t14.chip === 'Project: Lakeview Condos (example)' && t14.unit === 'Unit 3B' && t14.name === 'Resident G. L.' && t14.call === 'tel:519-555-0321' && !/Grace|Liu/.test(t14t)
      && t15.chip === 'Project: Lakeview Condos (example)' && !t15.unit && !t15.name && !t15.call && !/Unit 4A|Omar|Said|0322/.test(t15t), { t14, t15 });
    await as(p, 'u_tech1'); await safe(p, () => go('dashboard')); await W(p, 300);
    const up1 = await safe(p, () => { const u = document.querySelector('.upnext'); if (!u) return null; const pj = u.querySelector('[data-nxproj]'); document.querySelector('#nxOpen').click(); return { opened: S.view.jobId, pj: !!pj }; });
    await safe(p, () => { S.ui.jobsF = 'all'; S.ui.jobsQ = ''; go('jobs'); }); await W(p, 300);
    const r1 = await jobRows(p, '#main .jrow');
    const r17 = r1.find(r => /JOB-1017/.test(r.t)), r18 = r1.find(r => /JOB-1018/.test(r.t));
    check(`${vn} T3 Jordan Cole: rows of JOB-1017 / JOB-1018 show "· Lakeview Condos (example)" / "· Whitmore boiler rooms (example)" (no unit, no resident); his Up next is still JOB-1002`,
      up1 && up1.opened === 'j2' && !up1.pj && r17 && r17.pj.join() === '· Lakeview Condos (example)' && r18 && r18.pj.join() === '· Whitmore boiler rooms (example)' && !/Unit 2C|Daniel|Osei|0323/.test(r17.t + r18.t), { up1, r17, r18 });
    // ======================= R. Other roles =======================
    await as(p, 'u_super');
    const tl = await safe(p, () => ({ vis: projectsVisible().map(x => x.id).sort().join(), pj3: (() => { openProject('pj3'); const m = document.querySelector('#main [data-projpage="pj3"]'); return m && { out: m.querySelector('[data-projoutside]')?.textContent.trim(), pill: m.querySelector('[data-pc="outside"]')?.textContent.trim(), jobs: [...m.querySelectorAll('[data-pjob]')].map(r => r.dataset.pjob).join() }; })(),
      pj4: (() => { openProject('pj4'); const m = document.querySelector('#main [data-projpage="pj4"]'); return m && { ed: !!m.querySelector('#edProj'), add: !!m.querySelector('#pjAddJob'), acts: !!m.querySelector('[data-projacts]'), ro: projViewOnly(projectById('pj4')) }; })() }));
    check(`${vn} R1 Team Leader (North crew): pj3 shows only JOB-1017 and "2 outside your teams"; pj4 (no team) read-only (no Edit / Add job / actions); pj5 and pj6 hidden`,
      tl.vis === 'pj1,pj3,pj4' && tl.pj3 && tl.pj3.jobs === 'j17' && tl.pj3.pill === '2 outside your teams' && /2 more job/.test(tl.pj3.out || '') && tl.pj4 && !tl.pj4.ed && !tl.pj4.add && !tl.pj4.acts && tl.pj4.ro === true, tl);
    await as(p, 'u_acct'); await safe(p, () => openJob('j14')); await W(p, 300);
    const ac = await head(p), act = await pageText(p);
    check(`${vn} R2 accountant on JOB-1014: unit label "Unit 3B", no resident name / phone / call`, ac.chip === 'Project: Lakeview Condos (example)' && ac.unit === 'Unit 3B' && !ac.name && !ac.call && !/Grace|Liu|0321|G\. L\./.test(act), ac);
    await as(p, 'u_solo');
    const so = await safe(p, () => { const vis = projectsVisible().map(x => x.id).join(); openProject('pj7'); const m = document.querySelector('#main [data-projpage="pj7"]');
      return { vis, page: !!m, ed: !!m?.querySelector('#edProj'), add: !!m?.querySelector('#pjAddJob'), bill: !!m?.querySelector('[data-pjbillbtn]'), hint: /Only the owner or the accountant can change this/.test(m?.textContent || '') }; });
    check(`${vn} R3 Solo (Ryan Tate) sees only pj7, with Edit, "Add job" and the billing "Change" button (no "only the owner" hint)`, so.vis === 'pj7' && so.page && so.ed && so.add && so.bill && !so.hint, so);
    await as(p, 'u_dispatch');
    const ds = await safe(p, () => { const vis = projectsVisible().map(x => x.id).sort().join();
      openProject('pj6'); const r6 = { react: !!document.querySelector('#main [data-pjreactbtn]'), info: !!document.querySelector('#main [data-pjinactiveinfo]') };
      openProject('pj3'); const hint = /Only the owner or the accountant can change this/.test(document.querySelector('#main [data-projinfo]')?.textContent || ''), bill = !!document.querySelector('#main [data-pjbillbtn]');
      return { vis, r6, hint, bill }; });
    check(`${vn} R4 dispatcher sees pj1-pj6, not the Solo project pj7; pj6 shows Reactivate and the inactive reason; billing hint shown (can't change billing)`,
      ds.vis === 'pj1,pj2,pj3,pj4,pj5,pj6' && ds.r6.react && ds.r6.info && ds.hint && !ds.bill, ds);
    // ======================= L. Office lists show the project name (P6) =======================
    await as(p, 'u_owner');
    // The office "Jobs" screen is Dispatch: board cards (and "By day") and the List table.
    const disp = async m => { await safe(p, m => { S.ui.boardMode = m; go('schedule'); }, m); await W(p, 300);
      return safe(p, () => { const all = [...document.querySelectorAll('#main .jobcard, #main tbody tr')]; const f = re => all.find(x => re.test(x.textContent));
        const of = x => x && { pj: [...x.querySelectorAll('[data-projname]')].map(e => e.textContent.trim()), t: x.textContent.replace(/\s+/g, ' ').trim() };
        return { j14: of(f(/JOB-1014/)), j5: of(f(/JOB-1005/)), doc: document.documentElement.scrollWidth <= document.documentElement.clientWidth }; }); };
    // P6 review S4: "By day" (jobGrid) draws jobCard rows too, so it is checked as well.
    const lj = { board: await disp('board'), days: await disp('days'), list: await disp('list') };
    await safe(p, () => { S.ui.boardMode = 'board'; });
    const ljOk = x => x && x.j14 && x.j14.pj.join() === '· Lakeview Condos (example)' && !/Grace|Liu|0321/.test(x.j14.t) && x.j5 && x.j5.pj.length === 0 && x.doc;
    check(`${vn} L1 owner Dispatch (board cards, By day cards + List table): JOB-1014 shows "· Lakeview Condos (example)" (no resident data), a non-project job none; no horizontal scroll`, ljOk(lj.board) && ljOk(lj.days) && ljOk(lj.list), lj);
    await as(p, 'u_tech1'); await safe(p, () => { S.ui.jobsF = 'all'; S.ui.jobsQ = ''; go('jobs'); }); await W(p, 300);
    const ph = await safe(p, () => document.querySelector('#main #q')?.getAttribute('placeholder'));
    await safe(p, () => { const i = document.querySelector('#main #q'); i.value = 'lakeview condos'; i.dispatchEvent(new Event('input')); }); await W(p, 200);
    const lq = (await jobRows(p, '#main .jrow')).map(r => (r.t.match(/JOB-\d+/) || [''])[0]).sort().join();
    await safe(p, () => { S.ui.jobsQ = ''; });
    check(`${vn} L1b jobs search placeholder "Search customer, address, ref, project…"; Jordan Cole's search "lakeview condos" finds his JOB-1017`, ph === 'Search customer, address, ref, project…' && lq === 'JOB-1017', { ph, lq });
    await as(p, 'u_owner');
    await safe(p, () => { S.ui.archive = { q: '', from: '', to: '', tech: '', type: '' }; go('archive'); }); await W(p, 300);
    const aph = await safe(p, () => document.querySelector('#main #q')?.getAttribute('placeholder'));
    const la = await jobRows(p, '#main .jrow'); const la19 = la.find(r => /JOB-1019/.test(r.t));
    await safe(p, () => { const i = document.querySelector('#main #q'); i.value = 'Elm Court'; i.dispatchEvent(new Event('input')); }); await W(p, 200);
    const laq = (await jobRows(p, '#main .jrow')).map(r => (r.t.match(/JOB-\d+/) || [''])[0]).sort().join();
    check(`${vn} L2 owner Archive: JOB-1019 row "· Elm Court duplexes (example)"; placeholder mentions project; search "Elm Court" finds JOB-1019 and JOB-1020`,
      la19 && la19.pj.join() === '· Elm Court duplexes (example)' && !/Mei|Tanaka/.test(la19.t) && /project/.test(aph || '') && laq === 'JOB-1019,JOB-1020', { la19, aph, laq });
    await safe(p, () => { S.ui.archive = { q: '', from: '', to: '', tech: '', type: '' }; });
    // P6 review S4: the accountant's job list (Archive) shows the project name of pj5's closed jobs; the project tag is ONLY
    // the name (no unit label element, no unit in the tag) and the row has no resident name / phone. Note: the row's address is
    // the job's full site address (custView: the accountant is a full-address role, as before P6), and on these example jobs
    // that address string itself contains the unit ("18 Elm Ct, Unit 1, …") — that part is not the project tag.
    await as(p, 'u_acct'); await safe(p, () => { S.ui.archive = { q: '', from: '', to: '', tech: '', type: '' }; go('archive'); }); await W(p, 300);
    const aa = await safe(p, () => [...document.querySelectorAll('#main .jrow')].filter(r => /JOB-10(19|20)/.test(r.textContent)).map(r => ({ ref: (r.textContent.match(/JOB-\d+/) || [''])[0],
      pj: [...r.querySelectorAll('[data-projname]')].map(x => x.textContent.trim()), unitEl: r.querySelectorAll('[data-unitlabel]').length, t: r.textContent.replace(/\s+/g, ' ').trim() })));
    check(`${vn} L2b accountant Archive: JOB-1019 and JOB-1020 rows: the project tag is only "· Elm Court duplexes (example)" (no unit label element), no resident name or phone`,
      Array.isArray(aa) && aa.map(r => r.ref).sort().join() === 'JOB-1019,JOB-1020' && aa.every(r => r.pj.join() === '· Elm Court duplexes (example)' && r.unitEl === 0 && !/Mei|Tanaka|0324|M\. T\./.test(r.t)), aa);
    await as(p, 'u_owner');
    await safe(p, () => { S.ui.cal = { view: 'list', tech: 'u_handy', date: dKey(new Date(jobById('j14').scheduledAt)) }; go('calendar'); }); await W(p, 400);
    const lc = await safe(p, () => { const r = [...document.querySelectorAll('#main .clrow')].find(x => /JOB-1014/.test(x.textContent)); return r && { pj: [...r.querySelectorAll('[data-projname]')].map(x => x.textContent.trim()), t: r.textContent }; });
    await safe(p, () => { S.ui.cal = { view: 'day', tech: 'u_handy', date: dKey(new Date(jobById('j14').scheduledAt)) }; go('calendar'); }); await W(p, 400);
    const lb = await safe(p, () => { const e = document.querySelector('#main .cev[data-id="j14"]'); return e && { pj: [...e.querySelectorAll('[data-projname]')].map(x => x.textContent.trim()), aria: e.getAttribute('aria-label') }; });
    // Unassigned tray: JOB-1015 unassigned in the local copy only (restored right after).
    let tr;
    try {
      await safe(p, () => { const j = jobById('j15'); j.technicianId = null; S.ui.cal = { view: 'day', date: dKey(new Date(j.scheduledAt)) }; go('calendar'); }); await W(p, 400);
      tr = await safe(p, () => { const e = document.querySelector('#main [data-tray] .ctray[data-id="j15"]'); return e && { pj: [...e.querySelectorAll('[data-projname]')].map(x => x.textContent.trim()), t: e.textContent, aria: e.getAttribute('aria-label') }; });
    } finally { await safe(p, () => { jobById('j15').technicianId = 'u_handy'; render(); }); await W(p, 200); }
    // P6 review S1: the tray item has its own aria-label (role=button), so it names the project too (no unit, no resident).
    check(`${vn} L3b Unassigned tray item aria-label: "JOB-1015, unassigned, <date>, project Lakeview Condos (example). Open to assign." (no unit / resident)`,
      tr && /^JOB-1015, unassigned, .+, project Lakeview Condos \(example\)\. Open to assign\.$/.test(tr.aria || '') && !/Omar|Said|Unit 4A|0322/.test(tr.aria || ''), tr && tr.aria);
    check(`${vn} L3 owner calendar: list row and day box of JOB-1014 show "· Lakeview Condos (example)" (box aria-label too); the Unassigned tray shows it too; no resident data`,
      lc && lc.pj.join() === '· Lakeview Condos (example)' && !/Grace|Liu/.test(lc.t) && lb && lb.pj.join() === '· Lakeview Condos (example)' && /, project Lakeview Condos \(example\)/.test(lb.aria || '') && tr && tr.pj.join() === '· Lakeview Condos (example)' && !/Omar|Said|Unit 4A/.test(tr.t), { lc, lb, tr });
    await safe(p, () => openProject('pj3')); await W(p, 300);
    const lp = await safe(p, () => { const m = document.querySelector('#main [data-projpage="pj3"]'); return m && { rows: m.querySelectorAll('[data-pjob]').length, pj: m.querySelectorAll('[data-projjobs] [data-projname]').length, units: [...m.querySelectorAll('[data-unitlabel]')].map(x => x.textContent).sort().join() }; });
    check(`${vn} L4 the project page's own job list does not repeat the project name (unit labels as before)`, lp && lp.rows === 3 && lp.pj === 0 && lp.units === 'Unit 2C,Unit 3B,Unit 4A', lp);
    const pal = await safe(p, () => { openPalette(); const i = document.querySelector('#palIn'); const ph = i.getAttribute('placeholder'); i.value = 'Birch St rowhouses'; i.dispatchEvent(new Event('input'));
      const jobs = [...document.querySelectorAll('#palRes .it')].map(e => e.textContent).filter(t => /JOB-1021/.test(t)); closeOverlay(); return { ph, jobs }; });
    // P6 review (owner): with text in the box the "Projects" group comes before the job rows — "Lakeview Condos" + Enter opens pj3.
    await closeAll(p);
    await safe(p, () => go('dashboard')); await W(p, 300);
    const palE = await safe(p, () => { const before = document.querySelector('#main [data-projpage]')?.dataset.projpage || null; openPalette(); const i = document.querySelector('#palIn'); i.value = 'Lakeview Condos'; i.dispatchEvent(new Event('input'));
      const g = [...document.querySelectorAll('#palRes .grp')].map(x => x.textContent), first = document.querySelector('#palRes .it')?.textContent.replace(/\s+/g, ' ').trim();
      i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      return { before, g, first, page: document.querySelector('#main [data-projpage]')?.dataset.projpage }; });
    await closeAll(p);
    check(`${vn} L5b search palette (owner): "Lakeview Condos" lists Projects before Jobs; Enter (first item) opens the project page pj3, not JOB-1014`,
      palE && Array.isArray(palE.g) && palE.g.includes('Jobs') && palE.g.indexOf('Projects') >= 0 && palE.g.indexOf('Projects') < palE.g.indexOf('Jobs') && /^Lakeview Condos \(example\)/.test(palE.first || '') && palE.before === null && palE.page === 'pj3', palE);
    await as(p, 'u_tech1');
    const palT = await safe(p, () => { openPalette(); const ph = document.querySelector('#palIn').getAttribute('placeholder'); closeOverlay(); return ph; });
    check(`${vn} L5 search palette: owner placeholder "Search jobs, projects, customers, equipment, screens…" and a project-name search finds the job (with the name); technician placeholder unchanged`,
      pal.ph === 'Search jobs, projects, customers, equipment, screens…' && pal.jobs.length === 1 && /Birch St rowhouses \(example\)/.test(pal.jobs[0]) && palT === 'Search jobs, customers, equipment, screens…', { pal, palT });
    await as(p, 'u_handy'); await safe(p, () => { S.ui.archive = { q: 'Elm Court', from: '', to: '', tech: '', type: '' }; go('archive'); }); await W(p, 300);
    const ha = (await jobRows(p, '#main .jrow')).map(r => (r.t.match(/JOB-\d+/) || [''])[0]).sort().join();
    await safe(p, () => { S.ui.archive = { q: '', from: '', to: '', tech: '', type: '' }; });
    check(`${vn} L6 technician's archive search "Elm Court" finds his JOB-1019 and JOB-1020`, ha === 'JOB-1019,JOB-1020', ha);
    const toastSrc = await safe(p, () => [...document.scripts].some(x => x.textContent.includes('the units already sent, or press “Forget it” to remove the unfinished save from this phone.')));
    check(`${vn} L7 "Add units" mode-change toast ends "…, or press “Forget it” to remove the unfinished save from this phone."`, toastSrc === true, toastSrc);
    // ======================= Z. Reset example data, layout, page errors =======================
    await as(p, 'u_owner');
    const cnt = () => safe(p, async () => ({ proj: S.projects.length, jobs: S.jobs.length, audit: (await db.collection('auditlog').get()).docs.filter(d => d.data().type === 'project').length, pjro: S.notifications.filter(n => n.kind === 'pjro').length, mark: S.projects.filter(projReopenMark).length }));
    const before = await cnt();
    const rs = await safe(p, async () => { const cb = confirmBox; confirmBox = async () => true; try { return await resetExampleData(); } finally { confirmBox = cb; } }); await W(p, 300);
    const after = await cnt();
    check(`${vn} Z1 "Reset to example data" gives the same example data (7 projects, 20 jobs, 6 project audit lines, 1 reopen notice, 1 reopen mark)`,
      rs === true && JSON.stringify(before) === JSON.stringify(after) && after.proj === 7 && after.jobs === 20 && after.audit === 6 && after.pjro === 1 && after.mark === 1, { rs, before, after });
    check(`${vn} Z2 no horizontal scroll (owner Projects list, pj4 close form, technician home)`, lay1 && lay2 && layH, { lay1, lay2, layH });
    const errs = log.filter(l => /pageerror/.test(l));
    check(`${vn} Z3 no page errors`, errs.length === 0, errs.slice(0, 5));
    await p.close();
  }
  await b.close();
  const f = results.filter(r => !r.ok).length;
  console.log(`\nTOTAL ${results.length}, FAILED ${f}`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
