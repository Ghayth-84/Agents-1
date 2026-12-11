// pj5: Projects round P5 (ROADMAP "P5 decisions" OQ1-OQ9): what a technician sees of a project job, and resident privacy.
// resView(j) (unit label / resident, same window as custView), custView hides the PAYING customer's phone from non-office roles on
// project jobs, the job page project block (chip "Project: name" / "Part of a project", unit, resident initials, "Call resident"),
// the "Up next" resident call, the project NAME in a technician's list rows (never the unit label or resident data), the office
// block (full name + phone, chip opens the project page), the accountant (no resident data), G3 helper / named supervisor, XSS,
// layout. Uses COPIES of seed job j11 (the seed jobs are not changed). Phone (390x844) + desktop (1280x800).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 200) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 200); };
const closeAll = p => safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
// A copy of seed job j11 (Unit 101, Hana Okafor (example), 519-555-0301; paying customer c3 = 519-555-0221) with changes `x`.
// x.at = hours from now (scheduledAt). Written to the db and put into S.jobs.
const cp = (p, id, x) => safe(p, async ([id, x]) => {
  const src = jobById('j11'), rec = Object.assign({}, src, { refNumber: 'JOB-95' + String(Object.keys(S.jobSub).length).padStart(2, '0'), createdAt: new Date().toISOString(), status: 'assigned' }, x);
  if (x.at !== undefined) { rec.scheduledAt = x.at === null ? null : new Date(Date.now() + x.at * 3600000).toISOString(); delete rec.at; }
  delete rec.id; await db.doc('jobs/' + id).set(rec);
  S.jobs = S.jobs.filter(q => q.id !== id); S.jobs.push(Object.assign({ id }, rec)); S.jobSub[id] = S.jobSub[id] || emptySub(); return true;
}, [id, x]);
const setJ = (p, id, x) => safe(p, ([id, x]) => { const j = jobById(id); Object.assign(j, x); if (x.at !== undefined) { j.scheduledAt = new Date(Date.now() + x.at * 3600000).toISOString(); delete j.at; } return true; }, [id, x]);
const addProj = (p, id, rec) => safe(p, async ([id, rec]) => { await db.doc('projects/' + id).set(rec); S.projects = objList(S.projects).filter(q => q.id !== id).concat([Object.assign({ id }, rec)]); return true; }, [id, rec]);
const PROJ = name => ({ name, customerId: 'c3', siteAddress: '310 Richmond St, London, ON', status: 'open', active: true, billing: 'project', billingAt: null, billingBy: null, billingById: null, notes: '', teamId: 't_elec',
  createdAt: new Date().toISOString(), createdBy: 'Marcus Ibe', createdById: 'u_dispatch', closedAt: null, closedBy: null, closedById: null });
// Everything on the page a person could read: text + every attribute value + input values (no SCRIPT / STYLE). `drop`: selectors
// removed first (an element that is ALLOWED to carry a value, e.g. the Up next resident call).
const pageText = (p, drop) => safe(p, drop => { const c = document.body.cloneNode(true); c.querySelectorAll('script,style').forEach(e => e.remove()); (drop || []).forEach(s => c.querySelectorAll(s).forEach(e => e.remove()));
  return c.textContent + ' ' + [...c.querySelectorAll('*')].map(e => [...e.attributes].map(a => a.value).join(' ') + (e.value !== undefined ? ' ' + e.value : '')).join(' '); }, drop);
const head = p => safe(p, () => { const m = document.querySelector('#main'), q = s => m.querySelector(s);
  return { lock: /assigned to another technician|outside your teams/.test(m.textContent), block: !!q('[data-jobproject]'), chip: q('[data-projchip]')?.textContent.trim() || null, chipTag: q('[data-projchip]')?.tagName || null,
    chipOpen: !!q('[data-projchip][data-open]'), unit: q('[data-resunit]')?.textContent.trim() || null, name: q('[data-resname]')?.textContent.trim() || null,
    call: q('[data-rescall]') ? { href: q('[data-rescall]').getAttribute('href'), t: q('[data-rescall]').textContent.trim() } : null,
    cust: q('[data-call]') ? q('[data-call]').getAttribute('href') : null, addr: q('.jhaddr')?.textContent || '', why: q('[data-custwhy]')?.textContent || '' }; });
const NEVER = ['Hana', 'Okafor', '519-555-0221', '0221'];

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const { page: p, log } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
    await as(p, 'u_owner');
    const seed0 = await safe(p, () => JSON.stringify(['j10', 'j11', 'j12', 'j13'].map(id => jobById(id))));
    // ======================= A + B. resView / custView unit checks: every role, every window case =======================
    const a = await safe(p, () => {
      const H = 3600000, at = h => new Date(Date.now() + h * H).toISOString(), base = Object.assign({}, jobById('j11'));
      const PEND = { office: true, op: 'op_x', reason: 'Canceled by the office', details: 'x', by: 'Marcus Ibe', byId: 'u_dispatch', at: at(-0.2), status: 'assigned', techId: 'u_tech2', state: 'awaiting_tech', ack: null, leave: {} };
      const cases = {
        before: [{ scheduledAt: at(72) }, false], inside: [{ scheduledAt: at(2) }, true], active: [{ scheduledAt: at(120), status: 'working' }, true],
        paused: [{ scheduledAt: at(-2), status: 'working', paused: { at: at(-1), by: 'Sam Reyes', byId: 'u_tech2', reason: 'parts', site: 'safe', schedAt: at(-2) } }, true],
        pausedOld: [(() => { const s = at(-120); return { scheduledAt: s, status: 'working', paused: { at: at(-119), by: 'Sam Reyes', byId: 'u_tech2', reason: 'parts', site: 'safe', schedAt: s } }; })(), false],
        canceledLt2h: [{ scheduledAt: at(3), canceled: { at: at(-0.5), reason: 'x' } }, true], canceledGt2h: [{ scheduledAt: at(3), canceled: { at: at(-3), reason: 'x' } }, false],
        done: [{ scheduledAt: at(1), status: 'completed' }, false], review: [{ scheduledAt: at(1), status: 'completion_review' }, false],
        ocxPending: [{ scheduledAt: at(1), canceled: PEND }, false], noTime: [{ scheduledAt: null }, false] };
      const users = { u_owner: 'full', u_dispatch: 'full', u_super: 'full', u_solo: 'full', u_acct: 'acct', u_tech2: 'tech', u_appr: 'tech', u_tech1: 'tech' };
      const bad = [], cnt = { n: 0 }; let nonProj = null, custB = {};
      for (const [u, kind] of Object.entries(users)) {
        setUser(u, true);
        for (const [cn, [x, inWin]] of Object.entries(cases)) {
          const j = Object.assign({}, base, { status: 'assigned', paused: null, canceled: null }, x, { id: 'ut_' + cn });
          const rv = resView(j), cv = custView(j); cnt.n++;
          const want = kind === 'full' ? { in: true, open: true, unit: 'Unit 101', name: 'Hana Okafor (example)', phone: '519-555-0301', canCall: true, tel: 'tel:519-555-0301' }
            : kind === 'acct' ? { in: true, open: true, unit: 'Unit 101', name: '', phone: '', canCall: false, tel: '' }
            : inWin ? { in: true, open: true, unit: 'Unit 101', name: 'H. O.', phone: '', canCall: true, tel: 'tel:519-555-0301' }
            : { in: true, open: false, unit: '', name: '', phone: '', canCall: false, tel: '' };
          const got = { in: rv.in, open: rv.open, unit: rv.unit, name: rv.name, phone: rv.phone, canCall: rv.canCall, tel: rv.tel };
          if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(u + ' ' + cn + ' ' + JSON.stringify(got));
          if (rv.open !== cv.open) bad.push(u + ' ' + cn + ' open differs from custView');
          if (kind === 'tech' && !inWin && rv.why !== cv.why) bad.push(u + ' ' + cn + ' why differs');
          // B: the paying customer's phone on a project job
          const custWant = kind === 'full' && u !== 'u_acct' ? 'tel:519-555-0221' : '';
          if (cv.tel !== custWant || cv.canCall !== !!custWant) bad.push(u + ' ' + cn + ' custView tel ' + cv.tel);
        }
        const np = Object.assign({}, base, { id: 'ut_np', projectId: null, scheduledAt: at(2), status: 'assigned' }), rvn = resView(np), cvn = custView(np);
        if (rvn.in || rvn.unit || rvn.name || rvn.canCall || rvn.tel) bad.push(u + ' non-project resView ' + JSON.stringify(rvn));
        if (u === 'u_tech2') nonProj = { canCall: cvn.canCall, tel: cvn.tel };
        if (u === 'u_owner' || u === 'u_tech2') custB[u] = { proj: custView(Object.assign({}, base, { scheduledAt: at(2) })).tel, nonProj: cvn.tel };
      }
      setUser('u_owner', true);
      return { bad, n: cnt.n, nonProj, custB, none: JSON.stringify(resView(null)) };
    });
    check(`${vn} A1 resView for 8 people (owner, dispatcher, Team Leader, Solo, accountant, technician, G3 helper, technician) x 11 window cases (before, inside, active, paused, paused long ago, canceled <2h / >2h, done, in review, waiting cancel confirm, no time): office = full block; accountant = unit only; others = unit + initials + call only inside the window; open === custView.open; non-project in:false`,
      a && a.bad && a.bad.length === 0 && a.n === 88, a);
    check(`${vn} B1 custView on a project job: the paying customer's call is off (tel "") for technician / helper / accountant, on for office; a NON-project job: technician inside the window still gets the call`,
      a && a.nonProj && a.nonProj.canCall === true && a.nonProj.tel === 'tel:519-555-0221' && a.custB.u_owner.proj === 'tel:519-555-0221' && a.custB.u_tech2.proj === '', a && { nonProj: a.nonProj, custB: a.custB });
    // copies used below
    await cp(p, 'p5in', { at: 1 });          // inside the window (Up next for Sam Reyes: his other open jobs are later)
    await cp(p, 'p5out', { at: 72 });        // before the window
    // ======================= C. Technician job page inside the window =======================
    await as(p, 'u_tech2'); await safe(p, () => openJob('p5in')); await W(p, 300);
    const c1 = await head(p), c1t = await pageText(p), c1vis = await safe(p, () => document.querySelector('#main').innerText);
    check(`${vn} C1 technician inside the window: static chip "Project: Richmond Towers (example)" (not a button); unit "Unit 101"; "Resident H. O."; "Call resident" (tel:519-555-0301, number not written out)`,
      c1.chip === 'Project: Richmond Towers (example)' && c1.chipTag === 'SPAN' && !c1.chipOpen && c1.unit === 'Unit 101' && c1.name === 'Resident H. O.' && c1.call && c1.call.href === 'tel:519-555-0301' && c1.call.t === 'Call resident' && !/519-555-0301/.test(c1vis), c1);
    check(`${vn} C2 technician inside the window: no full resident name, no paying customer phone anywhere in the DOM (attributes included), no customer call button`,
      NEVER.every(x => !c1t.includes(x)) && c1.cust === null, { found: NEVER.filter(x => c1t.includes(x)), cust: c1.cust });
    // ======================= D. Before the window =======================
    await safe(p, () => openJob('p5out')); await W(p, 300);
    const d1 = await head(p), d1t = await pageText(p);
    check(`${vn} D1 technician before the window: chip only; no unit, resident or call; masked address without the unit; no "Unit 101" / resident data in the DOM`,
      d1.chip === 'Project: Richmond Towers (example)' && !d1.unit && !d1.name && !d1.call && d1.cust === null && !/Unit 101/.test(d1.addr) && /Richmond St/.test(d1.addr) && !/Unit 101|0301|Hana|Okafor|0221/.test(d1t), { d1, leak: ['Unit 101', '0301', 'Hana', '0221'].filter(x => d1t.includes(x)) });
    // ======================= E. The window closes =======================
    const e = {};
    for (const [k, x] of Object.entries({ done: { status: 'completed' }, canceledGt2h: { canceled: { at: new Date(Date.now() - 3 * 3600000).toISOString(), reason: 'x' } }, review: { status: 'completion_review' } })) {
      await cp(p, 'p5e_' + k, Object.assign({ at: 1 }, x));
      await safe(p, id => openJob(id), 'p5e_' + k); await W(p, 250);
      const hh = await head(p), tt = await pageText(p); e[k] = { chip: hh.chip, unit: hh.unit, name: hh.name, call: hh.call, cust: hh.cust, leak: ['Unit 101', '0301', 'Hana', '0221'].filter(x => tt.includes(x)) };
    }
    check(`${vn} E1 window closed (done, canceled more than 2 h ago, in review): chip only, unit / resident / call hidden again`,
      Object.values(e).every(x => x.chip && !x.unit && !x.name && !x.call && !x.cust && x.leak.length === 0), e);
    await cp(p, 'p5re', { at: 1, technicianId: 'u_tech1', teamId: 't_north' });
    await safe(p, () => openJob('p5re')); await W(p, 250);
    const e2 = await head(p), e2t = await pageText(p);
    const E2LEAK = ['Unit 101', '0301', 'Hana', '0221', 'Richmond Towers (example)'];
    check(`${vn} E2 reassigned to another technician: lock page, no project block, no project name, no resident data`, e2.lock && !e2.block && E2LEAK.every(x => !e2t.includes(x)), { e2, leak: E2LEAK.filter(x => e2t.includes(x)) });
    // ======================= F. No leaks in lists, Up next, search, notices, timeline =======================
    // The site address of p5in is set WITHOUT the unit, so any "Unit 1" in a list would be the unit label (the full address inside
    // the window is the office's typed address — shown by design).
    await setJ(p, 'p5in', { siteAddress: '310 Richmond St, London, ON' });
    const found = [];
    const scan = async (where, drop) => { const t = await pageText(p, drop); ['Hana', 'Okafor', '519-555-0221', '0221', '0301', 'Unit 1'].filter(x => t.includes(x)).forEach(x => found.push(where + ': ' + x)); return t; };
    await safe(p, () => go('dashboard')); await W(p, 300);
    const up = await safe(p, () => { const u = document.querySelector('.upnext'); return u && { txt: u.textContent, res: [...u.querySelectorAll('[data-rescall]')].map(a => a.getAttribute('href')), tels: [...u.querySelectorAll('a[href^="tel:"]')].map(a => a.getAttribute('href')), lab: u.querySelector('[data-rescall]')?.getAttribute('aria-label') }; });
    await scan('Today (Up next resident call removed)', ['.upnext [data-rescall]']);
    check(`${vn} F1 Up next (project job inside the window): only "Call resident" (tel:519-555-0301); never the paying customer tel:519-555-0221`,
      up && /W\. P\./.test(up.txt) && up.res.length === 1 && up.res[0] === 'tel:519-555-0301' && up.lab === 'Call resident' && up.tels.length === 1 && !up.tels.includes('tel:519-555-0221'), up);
    const rows = {};
    for (const [k, fn] of Object.entries({ today: () => { S.ui.jobsF = 'today'; go('jobs'); }, all: () => { S.ui.jobsF = 'all'; go('jobs'); } })) {
      await safe(p, fn); await W(p, 300); await scan('My jobs ' + k);
      rows[k] = await safe(p, () => [...document.querySelectorAll('#main [data-projname]')].map(x => x.textContent.trim()));
    }
    await safe(p, () => go('calendar')); await W(p, 400); await scan('calendar');
    // Near midnight p5in (1 h ahead) falls on tomorrow: only require the Today row when p5in is scheduled today.
    rows.todayHas = await safe(p, () => dKey(new Date(jobById('p5in').scheduledAt)) === dKey(new Date()));
    rows.cal = await safe(p, () => ({ pj: [...document.querySelectorAll('#main [data-projname]')].map(x => x.textContent.trim()), ev: !!document.querySelector('#main [data-id="p5in"]') }));
    await safe(p, () => go('archive')); await W(p, 300); await scan('archive');
    const pal = {};
    for (const q of ['Hana', '0301', 'Unit 1', 'Okafor', 'Richmond']) {
      const r = await safe(p, x => { openPalette(); const i = document.querySelector('#palIn'); i.value = x; i.dispatchEvent(new Event('input')); const hits = [...document.querySelectorAll('#palRes .it')].map(e => e.textContent); closeOverlay(); return { hits }; }, q);
      pal[q] = r.hits.length; ['Hana', 'Okafor', '0221', '0301', 'Unit 1'].filter(x => r.hits.join(' ').includes(x)).forEach(x => found.push('search "' + q + '": ' + x));
      if (q === 'Richmond') pal.rich = r.hits.filter(t => /JOB-95/.test(t)).every(t => /Richmond Towers \(example\)/.test(t)) && r.hits.some(t => /JOB-95/.test(t));
    }
    const tn = await safe(p, () => S.notifications.map(n => n.message).join(' || '));
    ['Hana', 'Okafor', '0221', '0301', 'Unit 1', 'Richmond Towers'].filter(x => String(tn).includes(x)).forEach(x => found.push('notices: ' + x));
    await safe(p, () => openJob('p5in', 'timeline')); await W(p, 300);
    const tl = await safe(p, () => document.querySelector('#main').textContent);
    ['Hana', 'Okafor', '0221'].filter(x => tl.includes(x)).forEach(x => found.push('timeline: ' + x));
    check(`${vn} F2 Today, My jobs (today + all), calendar, archive, search ("Hana", "0301", "Unit 1", "Okafor"), notices, timeline: no full resident name, no resident phone (except the Up next call), no unit label, no paying customer phone`,
      found.length === 0 && pal.Hana === 0 && pal['0301'] === 0 && pal.Okafor === 0 && pal['Unit 1'] === 0, { found, pal });
    check(`${vn} F3 (OQ3) the project NAME shows in the technician's list rows: My jobs (today + all), calendar, search`,
      (rows.todayHas === false || rows.today.includes('· Richmond Towers (example)')) && rows.all.filter(x => x === '· Richmond Towers (example)').length >= 4 && (!rows.cal.ev || rows.cal.pj.includes('· Richmond Towers (example)')) && pal.rich === true, rows);
    // F4 (OQ3 "search"): the My jobs search box also finds a technician's job by the project NAME (like the palette); never by
    // the resident's name / phone.
    const jq = async q => { await safe(p, q => { S.ui.jobsF = 'all'; S.ui.jobsQ = ''; go('jobs'); }, q); await W(p, 300);
      await safe(p, q => { const i = document.querySelector('#main #q'); i.value = q; i.dispatchEvent(new Event('input')); }, q); await W(p, 200);
      return safe(p, () => [...document.querySelectorAll('#main .jrow')].map(r => r.textContent)); };
    const f4 = { rich: await jq('Richmond Towers'), hana: await jq('Hana'), ph: await jq('0301') };
    // Unit label must never be a search key: give the in-window copy (its address has no unit) a unique label for one query.
    const ul0 = await safe(p, () => { const j = jobById('p5in'); const o = j.unitLabel; j.unitLabel = 'Unit 7Q'; return o; });
    f4.unit = await jq('7Q');
    await safe(p, o => { jobById('p5in').unitLabel = o; }, ul0);
    await safe(p, () => { S.ui.jobsQ = ''; });
    if (!f4.rich.every(t => t.includes('Richmond Towers (example)'))) console.log('F4 rows', JSON.stringify(f4.rich));
    check(`${vn} F4 (OQ3) My jobs search "Richmond Towers" finds the technician's project jobs (all rows are project rows); "Hana" / "0301" / a unit label ("7Q") find nothing`,
      f4.rich.length >= 4 && f4.rich.every(t => t.includes('Richmond Towers (example)')) && f4.rich.some(t => /JOB-95/.test(t)) && f4.hana.length === 0 && f4.ph.length === 0 && Array.isArray(f4.unit) && f4.unit.length === 0, { rich: f4.rich.length, hana: f4.hana.length, ph: f4.ph.length, unit: f4.unit && f4.unit.length });
    // F5: the calendar event's aria-label (role=button hides the inner text from screen readers) carries the project name for a
    // technician; P6 (owner, Dec 2026): the office label carries it too.
    const calAria = async (u, id) => { await as(p, u); await safe(p, id => { S.ui.cal = { view: 'day', tech: 'u_tech2', date: dKey(new Date(jobById(id).scheduledAt)) }; go('calendar'); }, id); await W(p, 400);
      return safe(p, id => document.querySelector(`#main .cev[data-id="${id}"]`)?.getAttribute('aria-label') ?? null, id); };
    const f5 = { tech: await calAria('u_tech2', 'p5in'), owner: await calAria('u_owner', 'p5in') };
    await as(p, 'u_tech2');
    check(`${vn} F5 calendar event aria-label: technician hears ", project Richmond Towers (example)"; P6: the owner's label has it too`,
      typeof f5.tech === 'string' && f5.tech.includes(', project Richmond Towers (example)') && typeof f5.owner === 'string' && f5.owner.includes(', project Richmond Towers (example)'), f5);
    // ======================= R. The REAL seed address shape (unit typed inside the site address) =======================
    // Owner, "After the P5 review": the technician's lists show the office's full address (with the unit) inside the window
    // only; never before it. Copies keep j11's address "310 Richmond St, Unit 101, London, ON".
    await cp(p, 'p5ra', { at: 0.5 }); await cp(p, 'p5rb', { at: 30 });
    const R = await safe(p, () => ({ a: jobById('p5ra').refNumber, b: jobById('p5rb').refNumber, addr: jobById('p5rb').siteAddress }));
    const rowsOf = (sel, ref) => safe(p, ([sel, ref]) => [...document.querySelectorAll(sel)].filter(r => r.textContent.includes(ref)).map(r => {
      const c = r.cloneNode(true); return { txt: r.textContent, all: c.textContent + ' ' + [...c.querySelectorAll('*'), c].map(e => [...e.attributes].map(a => a.value).join(' ')).join(' ') + ' ' + (r.closest('.jrowday')?.outerHTML || '') }; }), [sel, ref]);
    const rr = {};
    for (const [k, f] of Object.entries({ today: 'today', all: 'all' })) {
      await safe(p, f => { S.ui.jobsQ = ''; S.ui.jobsF = f; go('jobs'); }, f); await W(p, 300);
      rr[k] = { a: await rowsOf('#main .jrow', R.a), b: await rowsOf('#main .jrow', R.b) };
    }
    await safe(p, () => { S.ui.cal = { view: 'list', date: dKey(new Date()) }; go('calendar'); }); await W(p, 400);
    rr.cal = { a: await rowsOf('#main .clrow', R.a), b: await rowsOf('#main .clrow', R.b) };
    // Up next: only one open job visible at a time (visibleJobs stubbed for the dashboard draw, then restored).
    const upOf = async id => { await safe(p, id => { window.__vj = visibleJobs; window.visibleJobs = () => window.__vj().filter(j => j.id === id); go('dashboard'); }, id); await W(p, 300);
      const t = await safe(p, () => { const u = document.querySelector('.upnext'); if (!u) return null; const c = u.cloneNode(true); return { txt: u.textContent, all: c.textContent + ' ' + [...c.querySelectorAll('*')].map(e => [...e.attributes].map(a => a.value).join(' ')).join(' ') }; });
      await safe(p, () => { window.visibleJobs = window.__vj; }); return t; };
    rr.up = { a: await upOf('p5ra'), b: await upOf('p5rb') };
    const palQ = q => safe(p, q => { openPalette(); const i = document.querySelector('#palIn'); i.value = q; i.dispatchEvent(new Event('input')); const hits = [...document.querySelectorAll('#palRes .it')].map(e => e.textContent); closeOverlay(); return hits; }, q);
    rr.pal = { a: await palQ(R.a), b: await palQ(R.b), unit: await palQ('Unit 101') };
    const has = (arr, f) => arr.some(x => /Unit 101/.test(f(x)));
    const rOk = {
      addrReal: /Unit 101/.test(R.addr),
      inAll: rr.all.a.length === 1 && has(rr.all.a, x => x.txt), inCal: rr.cal.a.length >= 1 && has(rr.cal.a, x => x.txt),
      inToday: rr.today.a.length === 0 || has(rr.today.a, x => x.txt), inUp: !!rr.up.a && /Unit 101/.test(rr.up.a.txt),
      inPal: rr.pal.unit.some(t => t.includes(R.a)),
      bAll: rr.all.b.length === 1 && !has(rr.all.b, x => x.all) && /Richmond St/.test(rr.all.b[0].txt), bToday: !has(rr.today.b, x => x.all), bCal: rr.cal.b.length >= 1 && !has(rr.cal.b, x => x.all),
      bUp: !!rr.up.b && rr.up.b.txt.includes('Richmond St') && !/Unit 101/.test(rr.up.b.all),
      bPal: rr.pal.b.length >= 1 && rr.pal.b.every(t => !/Unit 101/.test(t)) && !rr.pal.unit.some(t => t.includes(R.b)) };
    check(`${vn} R1 real seed address shape ("310 Richmond St, Unit 101, London, ON"), technician: INSIDE the window My jobs / calendar list / Up next / search show the full address (owner: accepted); BEFORE the window none of them show "Unit 101" (text or attributes), and search "Unit 101" does not find the job`,
      Object.values(rOk).every(Boolean), { rOk, today: rr.today, pal: rr.pal });
    await setJ(p, 'p5ra', { status: 'completed' }); await setJ(p, 'p5rb', { status: 'completed' });
    // ======================= G. Office page =======================
    const g = {};
    for (const u of ['u_dispatch', 'u_owner']) {
      await as(p, u); await safe(p, () => openJob('p5in')); await W(p, 300);
      g[u] = await head(p);
    }
    await cp(p, 'p5solo', { at: 1, technicianId: 'u_solo', teamId: null });
    await as(p, 'u_solo'); await safe(p, () => openJob('p5solo')); await W(p, 300); g.u_solo = await head(p);
    const gOk = x => x.chip === 'Project: Richmond Towers (example)' && x.chipTag === 'BUTTON' && x.chipOpen && x.unit === 'Unit 101' && x.name === 'Resident Hana Okafor (example)' && x.call && x.call.href === 'tel:519-555-0301' && /519-555-0301/.test(x.call.t) && x.cust === 'tel:519-555-0221';
    check(`${vn} G1 office (dispatcher, owner, Solo on own job): full block — chip button, unit, full resident name, resident phone; customer call unchanged`, gOk(g.u_dispatch) && gOk(g.u_owner) && gOk(g.u_solo), g);
    await as(p, 'u_dispatch'); await safe(p, () => openJob('p5in')); await W(p, 300);
    await safe(p, () => document.querySelector('#main [data-projchip][data-open]')?.click()); await W(p, 400);
    const g2 = await safe(p, () => ({ tab: S.view.tab, pid: S.view.projectId, page: !!document.querySelector('#main [data-projpage="pj1"]') }));
    check(`${vn} G2 office: the chip opens the project page`, g2.tab === 'projects' && g2.pid === 'pj1' && g2.page, g2);
    // an office user who may not see the project (projVisible false): the chip is static
    await safe(p, () => { window.__pv = projVisible; window.projVisible = () => false; openJob('p5in'); }); await W(p, 300);
    const g3 = await head(p); await safe(p, () => { window.projVisible = window.__pv; });
    check(`${vn} G3 office user who may not see the project (projVisible false): static chip, still the full resident block`, g3.chipTag === 'SPAN' && !g3.chipOpen && g3.chip === 'Project: Richmond Towers (example)' && g3.name === 'Resident Hana Okafor (example)', g3);
    await as(p, 'u_acct'); await safe(p, () => openJob('p5in')); await W(p, 300);
    const g4 = await head(p), g4t = await pageText(p);
    check(`${vn} G4 accountant (OQ5): chip + unit label only; no resident name, no resident phone, no call (also none to the paying customer)`,
      g4.chip && g4.unit === 'Unit 101' && !g4.name && !g4.call && !g4.cust && ['Hana', 'Okafor', '0301', 'H. O.'].every(x => !g4t.includes(x)), { g4, leak: ['Hana', 'Okafor', '0301', 'H. O.'].filter(x => g4t.includes(x)) });
    // ======================= H. G3 helper / named supervisor =======================
    await cp(p, 'p5h', { at: 1, technicianId: 'u_appr', teamId: 't_north', supervisorId: 'u_tech1', supervisionType: 'direct' });
    const hv = {};
    for (const u of ['u_appr', 'u_tech1']) { await as(p, u); await safe(p, () => openJob('p5h')); await W(p, 300); const hh = await head(p), tt = await pageText(p); hv[u] = Object.assign(hh, { leak: NEVER.filter(x => tt.includes(x)) }); }
    await setJ(p, 'p5h', { at: 72 });
    for (const u of ['u_appr', 'u_tech1']) { await as(p, u); await safe(p, () => openJob('p5h')); await W(p, 300); const hh = await head(p); hv[u + '_before'] = { chip: hh.chip, unit: hh.unit, name: hh.name, call: hh.call, lock: hh.lock }; }
    const hOk = x => !x.lock && x.chipTag === 'SPAN' && x.unit === 'Unit 101' && x.name === 'Resident H. O.' && x.call && x.call.href === 'tel:519-555-0301' && x.call.t === 'Call resident' && !x.cust && x.leak.length === 0;
    check(`${vn} H1 G3 helper (Alex Kim) and named supervisor (Jordan Cole) inside the window: same as the technician (unit, initials, Call resident; no full name, no paying customer phone); before the window: chip only`,
      hOk(hv.u_appr) && hOk(hv.u_tech1) && ['u_appr_before', 'u_tech1_before'].every(k => hv[k].chip && !hv[k].unit && !hv[k].name && !hv[k].call && !hv[k].lock), hv);
    // ======================= I + J. Moved out of the project / project record missing =======================
    await cp(p, 'p5mv', { at: 1, projectId: null });
    await as(p, 'u_tech2'); await safe(p, () => openJob('p5mv')); await W(p, 300);
    const i1 = await head(p), i1t = await pageText(p);
    check(`${vn} I1 job moved out of the project: no chip, no unit / resident data; the (non-project) customer call is back`,
      !i1.block && !i1.chip && !i1.unit && !i1.name && !i1.call && i1.cust === 'tel:519-555-0221' && !/Hana|0301/.test(i1t), i1);
    await cp(p, 'p5miss', { at: 1, projectId: 'pj_missing' });
    await safe(p, () => openJob('p5miss')); await W(p, 300);
    const j1 = await head(p);
    check(`${vn} J1 project record missing: chip "Part of a project", unit / initials still by the window, no error`, j1.chip === 'Part of a project' && j1.chipTag === 'SPAN' && j1.unit === 'Unit 101' && j1.name === 'Resident H. O.', j1);
    await as(p, 'u_owner'); await safe(p, () => openJob('p5miss')); await W(p, 300);
    const j2 = await head(p);
    check(`${vn} J2 office, project record missing: static "Part of a project" (nothing to open)`, j2.chip === 'Part of a project' && j2.chipTag === 'SPAN', j2);
    // ======================= K. XSS =======================
    const X = n => `<img src=x onerror="window.__x5=${n}">`;
    await addProj(p, 'pjx', PROJ(X(3) + 'Tower'));
    await cp(p, 'p5x', { at: 1, projectId: 'pjx', unitLabel: X(2) + 'U9', residentName: X(1) + 'Zed Quill' });
    const k = {};
    for (const u of ['u_tech2', 'u_owner']) {
      await as(p, u); await safe(p, () => openJob('p5x')); await W(p, 300);
      k[u] = await safe(p, () => ({ x: window.__x5, img: !!document.querySelector('#main img[src="x"]'), chip: document.querySelector('#main [data-projchip]')?.textContent.includes('<img'), unit: document.querySelector('#main [data-resunit]')?.textContent.includes('<img'),
        name: document.querySelector('#main [data-resname]')?.textContent || '' }));
      if (u === 'u_tech2') { await safe(p, () => { S.ui.jobsF = 'all'; go('jobs'); }); await W(p, 300); k.list = await safe(p, () => ({ x: window.__x5, img: !!document.querySelector('#main img[src="x"]'), pj: [...document.querySelectorAll('#main [data-projname]')].some(e => e.textContent.includes('<img')) })); }
    }
    await as(p, 'u_tech2');
    k.pal = await safe(p, () => { openPalette(); const i = document.querySelector('#palIn'); i.value = '__x5=3'; i.dispatchEvent(new Event('input'));
      const r = { x: window.__x5, img: !!document.querySelector('#palRes img[src="x"]'), txt: [...document.querySelectorAll('#palRes .it')].some(e => e.textContent.includes('<img') && e.textContent.includes('Tower')) }; closeOverlay(); return r; });
    await safe(p, () => { S.ui.cal = { view: 'day', date: dKey(new Date(jobById('p5x').scheduledAt)) }; go('calendar'); }); await W(p, 400);
    k.cal = await safe(p, () => { const e = document.querySelector('#main .cev[data-id="p5x"]'); return { x: window.__x5, img: !!document.querySelector('#main img[src="x"]'), ev: !!e, pj: !!e && e.querySelector('[data-projname]')?.textContent.includes('<img'), aria: !!e && (e.getAttribute('aria-label') || '').includes('<img') }; });
    check(`${vn} K2 XSS: the <img onerror> project name shows as text in the technician's search (palette) and calendar event (text + aria-label); no script ran`,
      k.pal.x === undefined && !k.pal.img && k.pal.txt && k.cal.x === undefined && !k.cal.img && k.cal.ev && k.cal.pj && k.cal.aria, { pal: k.pal, cal: k.cal });
    check(`${vn} K1 XSS: project name, unit label and resident name with <img onerror> show as text (technician job page + list, office job page); no script ran`,
      k.u_tech2.x === undefined && !k.u_tech2.img && k.u_tech2.chip && k.u_tech2.unit && k.u_owner.x === undefined && !k.u_owner.img && k.u_owner.chip && k.u_owner.unit && k.u_owner.name.includes('<img') && k.list.x === undefined && !k.list.img && k.list.pj, k);
    // ======================= L. Layout =======================
    const LONG = 'Richmond Towers North Building Phase Two Residential Condominium Corporation Number 1234 Long Name For Testing Wrap X'.slice(0, 120);
    await addProj(p, 'pjl', PROJ(LONG));
    await cp(p, 'p5l', { at: 1, projectId: 'pjl', unitLabel: 'Penthouse Suite 4501 North Tower Rear Entrance Building C xyz'.slice(0, 60) });
    const lay = {};
    for (const u of ['u_tech2', 'u_owner']) {
      await as(p, u); await safe(p, () => openJob('p5l')); await W(p, 400);
      lay[u] = await safe(p, () => { const b = document.querySelector('#main [data-jobproject]'), r = b.getBoundingClientRect(), hd = document.querySelector('#main .jobhead').getBoundingClientRect();
        const pills = [...b.children].map(c => c.getBoundingClientRect());
        return { doc: document.documentElement.scrollWidth <= document.documentElement.clientWidth, block: b.scrollWidth <= b.clientWidth + 1, inHead: r.right <= hd.right + 1,
          pills: pills.every(x => x.right <= r.right + 1 && x.left >= r.left - 1), chipH: Math.round(pills[0].height), chipW: Math.round(pills[0].width), blockW: Math.round(r.width) }; });
    }
    await as(p, 'u_tech2'); await safe(p, () => { S.ui.jobsF = 'all'; go('jobs'); }); await W(p, 300);
    lay.list = await safe(p, () => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    const lOk = x => x && x.doc && x.block && x.inHead && x.pills && (x.chipW <= x.blockW + 1);
    check(`${vn} L1 120-char project name + 60-char unit label: no horizontal scroll; the chip and pills stay inside the header (long text wraps)`, lOk(lay.u_tech2) && lOk(lay.u_owner) && lay.list, lay);
    // ======================= seed untouched + M. page errors =======================
    const seed1 = await safe(p, () => JSON.stringify(['j10', 'j11', 'j12', 'j13'].map(id => jobById(id))));
    check(`${vn} seed jobs j10-j13 unchanged by this test (copies only)`, seed0 === seed1);
    const errs = log.filter(l => /pageerror/.test(l));
    check(`${vn} M1 no page errors`, errs.length === 0, errs.slice(0, 5));
    await p.close();
  }
  await b.close();
  const f = results.filter(r => !r.ok).length;
  console.log(`\nTOTAL ${results.length}, FAILED ${f}`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
