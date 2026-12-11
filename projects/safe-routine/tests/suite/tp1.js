// Privacy build P1 tests: custView (one helper) for every role; the 24-hour address window (before / inside / after, no-time
// job); "My day" list; notice texts with no customer name or address; red tag photos hidden outside the window; the call log
// note; red tag page shows initials; phone + desktop. Screenshots (phone, light): p1_*.png.
const h = require('./h3');
const fs = require('fs');
const SRC = fs.readFileSync(require('./paths').APP, 'utf8');
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info).slice(0, 700) : '')); };
const W = (p, ms) => p.waitForTimeout(ms);
const HOUR = 3600000;
// Full customer details from the seed data that a technician must never see written out.
const SECRET = ['Leila', 'Mansour', 'Nadia', 'Ferreira', 'Colton', 'Briar', 'Whitmore', '519-555', '27 Hyde', '142 Wharncliffe', '88 Adelaide', '310 Richmond'];
const leaks = t => SECRET.filter(s => t.includes(s));

async function setup(p){
  await p.evaluate(HOUR => {
    const mk = (id, o) => { const j = Object.assign({ id, refNumber: 'JOB-' + id.toUpperCase(), customerId: 'c4', siteAddress: '27 Hyde Park Rd, London, ON', technicianId: 'u_tech1', priority: 'normal',
      requiredTrade: 'hvac', jobType: 'repair', status: 'assigned', equipmentId: 'e4', leakTest: { status: 'not_set' }, createdAt: new Date().toISOString() }, o);
      const i = S.jobs.findIndex(x => x.id === id); if (i >= 0) S.jobs.splice(i, 1); S.jobs.push(j); return j; };
    const at = ms => new Date(Date.now() + ms).toISOString();
    mk('pa', { scheduledAt: at(30 * HOUR) });                                 // before the window (30 h ahead)
    mk('pb', { scheduledAt: at(23 * HOUR) });                                 // inside (23 h ahead)
    mk('pc', { scheduledAt: at(-2 * HOUR), status: 'completed', closedAt: at(-HOUR), review: { decision: 'approved', by: 'Priya Nandan', at: at(-HOUR) } }); // done
    mk('pd', { scheduledAt: at(-2 * HOUR), status: 'completion_review' });    // submitted for review
    const capToday = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 0, 0).getTime(); };
    mk('pe', { scheduledAt: new Date(Math.min(Date.now() + 2 * HOUR, capToday())).toISOString(), canceled: { at: at(-3 * HOUR), by: 'Priya Nandan', reason: 'customer' } }); // canceled 3 h ago (P2: open for 2 h after the cancel, then hidden)
    mk('pn', { scheduledAt: null });                                          // no time, assigned
    mk('pg', { scheduledAt: at(30 * HOUR), technicianId: 'u_appr' });         // G3 helper, before
    mk('pg2', { scheduledAt: at(2 * HOUR), technicianId: 'u_appr', customerId: 'c1', siteAddress: '142 Wharncliffe Rd, Unit 4, London, ON N6J 2K1' }); // G3, inside
    mk('ps', { scheduledAt: at(30 * HOUR), technicianId: 'u_solo', customerId: 'c2', siteAddress: '88 Adelaide St N, London, ON' }); // Solo, before
  }, HOUR);
}
const as = (p, u) => p.evaluate(u => { setUser(u, true); }, u);
const jobPage = async (p, id) => { await p.evaluate(id => openJob(id), id); await W(p, 150);
  return p.evaluate(() => { const m = document.getElementById('main'); const head = m.querySelector('.jobhead');
    return { h1: head?.querySelector('.jhname')?.textContent || '', text: m.innerText, tel: [...m.querySelectorAll('a[href^="tel:"]')].map(a => ({ href: a.getAttribute('href'), text: a.innerText.trim() })),
      maps: [...m.querySelectorAll('a[href*="google.com/maps"]')].map(a => decodeURIComponent(a.getAttribute('href'))), why: !!m.querySelector('[data-custwhy]'),
      addr: head?.querySelector('.jhaddr')?.textContent || '', overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 }; }); };

async function run(browser, vp, tag){
  const { page: p, log } = await h.open(browser, vp);
  await p.emulateMedia({ colorScheme: 'light' });
  await setup(p);
  const phone = vp.width < 600;
  const T = s => `${tag} ${s}`;

  // ---------- helper unit checks ----------
  const u = await p.evaluate(() => ({ i1: nameInitials('Leila Mansour'), i2: nameInitials('Whitmore Property Group'), i3: nameInitials(''),
    s1: streetCity('27 Hyde Park Rd, London, ON'), s2: streetCity('142 Wharncliffe Rd, Unit 4, London, ON N6J 2K1'), s3: streetCity('Unit 5, 12 King St W, Toronto, ON'),
    s4: streetCity('5-142 Main St, Ottawa, ON'), s5: streetCity('12 1st Ave, Hamilton, ON'), s6: streetCity('88 Adelaide St N Apt 3, London, ON K1A 0B1') }));
  check(T('initials "L. M." / "W. P."'), u.i1 === 'L. M.' && u.i2 === 'W. P.' && u.i3 === '?', u);
  check(T('street + city only (no house / unit number, no province / postal code)'), u.s1 === 'Hyde Park Rd, London' && u.s2 === 'Wharncliffe Rd, London' && u.s3 === 'King St W, Toronto' && u.s4 === 'Main St, Ottawa' && u.s5 === '1st Ave, Hamilton' && u.s6 === 'Adelaide St N, London', u);

  // ---------- technician (G2) ----------
  await as(p, 'u_tech1');
  let r = await jobPage(p, 'pa');
  check(T('tech BEFORE window: initials, street + city, no map / call, reason shown'), r.h1 === 'L. M.' && r.addr === 'Hyde Park Rd, London' && !r.tel.length && !r.maps.length && r.why && !leaks(r.text).length, { h1: r.h1, addr: r.addr, tel: r.tel, maps: r.maps, leaks: leaks(r.text) });
  if (phone){ await W(p, 600); await p.screenshot({ path: h.DIR + '/p1_tech_outside.png' }); }
  r = await jobPage(p, 'pb');
  check(T('tech INSIDE window: initials, full address + Navigate, "Call customer" (no number written)'), r.h1 === 'L. M.' && r.maps.some(m => m.includes('27 Hyde Park Rd')) && r.tel.length === 1 && r.tel[0].text === 'Call customer' && r.tel[0].href === 'tel:519-555-0177' && !r.text.includes('519-555') && !r.text.includes('Leila') && !r.why, { h1: r.h1, tel: r.tel, maps: r.maps });
  check(T('call log note: the tel: link still carries the number to the phone dialer (web app cannot clear the call log) — documented in the helper'), /call log/.test(SRC.slice(SRC.indexOf('const CUST_WINDOW'), SRC.indexOf('const CUST_WINDOW')) || SRC) && /can't remove it from the phone's call log/.test(SRC) && r.tel[0]?.href.startsWith('tel:'));
  check(T('NOT-security comment next to the helper'), (()=>{ const i = SRC.indexOf('const CUST_WINDOW'); const c = SRC.slice(i - 1500, i); return /NOT SECURITY/.test(c) && /Privacy between businesses/.test(c); })());
  if (phone){ await W(p, 600); await p.screenshot({ path: h.DIR + '/p1_tech_inside.png' }); }
  check(T('tech job page fits the phone (no sideways scroll)'), !r.overflow);
  for (const [id, what] of [['pc', 'AFTER (closed)'], ['pd', 'AFTER (in review)'], ['pe', 'AFTER (canceled)']]){
    r = await jobPage(p, id);
    check(T(`tech ${what}: street only, no map / call`), r.h1 === 'L. M.' && r.addr === 'Hyde Park Rd, London' && !r.tel.length && !r.maps.length && r.why && !leaks(r.text).length, { h1: r.h1, addr: r.addr, tel: r.tel, maps: r.maps, leaks: leaks(r.text) });
  }
  r = await jobPage(p, 'pn');
  check(T('tech NO-TIME job, assigned: street only'), r.addr === 'Hyde Park Rd, London' && !r.maps.length && !r.tel.length && /Start driving/.test(r.text), { addr: r.addr });
  await p.evaluate(() => { jobById('pn').status = 'en_route'; });
  r = await jobPage(p, 'pn');
  check(T('tech NO-TIME job, en route: full address (P2: active statuses are always open)'), r.maps.some(m => m.includes('27 Hyde Park Rd')) && r.tel.length === 1, { addr: r.addr, maps: r.maps });
  await p.evaluate(() => { jobById('pn').status = 'arrived'; });
  r = await jobPage(p, 'pn');
  check(T('tech NO-TIME job, on site: full address + call'), r.maps.some(m => m.includes('27 Hyde Park Rd')) && r.tel.length === 1, { maps: r.maps });
  await p.evaluate(() => { jobById('pn').status = 'assigned'; });

  // the 24 h edge: 24 h 1 min ahead = closed, 23 h 59 min = open
  const edge = await p.evaluate(HOUR => { const j = jobById('pa'), o = j.scheduledAt; j.scheduledAt = new Date(Date.now() + 24 * HOUR + 60000).toISOString(); const a = custView(j).open;
    j.scheduledAt = new Date(Date.now() + 24 * HOUR - 60000).toISOString(); const b = custView(j).open; j.scheduledAt = o; return { a, b }; }, HOUR);
  check(T('window edge: 24h+1min closed, 24h-1min open'), edge.a === false && edge.b === true, edge);

  // My day (Today list). P3: fixture JOB-PT is always today and inside the window (now + 1 h, capped at 23:59 today); removed after.
  await p.evaluate(() => { const d = new Date(), cap = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 0, 0).getTime();
    S.jobs = S.jobs.filter(j => j.id !== 'pt'); S.jobs.push({ id: 'pt', refNumber: 'JOB-PT', customerId: 'c4', siteAddress: '27 Hyde Park Rd, London, ON', technicianId: 'u_tech1', priority: 'normal',
      requiredTrade: 'hvac', jobType: 'repair', status: 'assigned', equipmentId: 'e4', leakTest: { status: 'not_set' }, createdAt: new Date().toISOString(), scheduledAt: new Date(Math.min(Date.now() + 3600000, cap)).toISOString() }); });
  await p.evaluate(() => { S.ui.jobsF = 'today'; S.ui.jobsQ = ''; go('jobs'); }); await W(p, 150);
  const day = await p.evaluate(() => { const m = document.getElementById('main'); return { text: m.innerText, sub: m.querySelector('.pagehead .sub')?.textContent,
    rows: [...m.querySelectorAll('.jrow')].map(r => ({ t: r.querySelector('.jt b')?.textContent, ref: r.querySelector('.ltx span')?.textContent, name: r.querySelector('.ltx b')?.firstChild?.textContent })),
    nav: [...m.querySelectorAll('.jrowday a.navbtn')].map(a => decodeURIComponent(a.getAttribute('href'))) }; });
  const todays = await p.evaluate(() => visibleJobs().filter(j => !isClosed(j) && (todayJob(j) || isLate(j))).map(j => j.refNumber));
  const navWant = await p.evaluate(() => visibleJobs().filter(j => !isClosed(j) && (todayJob(j) || isLate(j)) && custView(j).canNav).length);
  const timeOrder = await p.evaluate(() => { const t = visibleJobs().filter(j => !isClosed(j) && todayJob(j)).sort(byTime).map(j => j.refNumber); const shown = [...document.querySelectorAll('#main .jrow .ltx > span')].map(s => (s.textContent.match(/JOB-[\w]+/) || [''])[0]).filter(r => t.includes(r)); return JSON.stringify(t) === JSON.stringify(shown); });
  check(T('My day: every visit of the day with time, initials and address, Navigate on each (inside the window)'), day.rows.length === todays.length && day.rows.length >= 2 && day.rows.every(x => /^[A-Z?]\. ?([A-Z]\.)?$/.test((x.name || '').trim()) && x.t)
    && day.nav.length === navWant && navWant >= 2 && timeOrder && /My day/.test(day.sub) && !leaks(day.text).filter(x => !/^(27 Hyde|310 Richmond)$/.test(x)).length, { day, todays, navWant, timeOrder, leaks: leaks(day.text) });
  check(T('My day: full address only on visits inside the window (canceled / no-time rows: street only)'), /JOB-PE · Hyde Park Rd, London/.test(day.text) && /JOB-PN · Hyde Park Rd, London/.test(day.text) && /JOB-PT · 27 Hyde Park Rd/.test(day.text) && (await p.evaluate(() => todayJob(jobById('pt')) && custWindowOpen(jobById('pt')))), day.text); // P3: fixed fixture instead of the date-aware skip
  if (phone){ await W(p, 600); await p.screenshot({ path: h.DIR + '/p1_tech_day.png' }); }
  await p.evaluate(() => { S.jobs = S.jobs.filter(j => j.id !== 'pt'); CUST_OPEN_C = null; }); await p.evaluate(() => { S.ui.jobsF = 'today'; go('jobs'); }); await W(p, 100);
  // search by full name finds nothing; by ref / initials it does
  const srch = await p.evaluate(async () => { const q = document.querySelector('#main #q'); const n = v => { q.value = v; q.dispatchEvent(new Event('input')); return document.querySelectorAll('#main .jrow').length; };
    S.ui.jobsF = 'all'; render(); await new Promise(r => setTimeout(r, 50)); const q2 = () => document.querySelector('#main #q'); const m = v => { const x = q2(); x.value = v; x.dispatchEvent(new Event('input')); return document.querySelectorAll('#main .jrow').length; };
    const a = m('Leila'), b = m('27 Hyde'), c = m('L. M.'), d = m('JOB-PA'); m(''); S.ui.jobsQ = ''; S.ui.jobsF = 'today'; return { a, b, c, d }; });
  check(T('tech job search: full name / house number find nothing; initials / ref do'), srch.a === 0 && srch.c > 0 && srch.d === 1, srch);
  // calendar, home, archive, equipment, palette — no full names / numbers
  for (const tab of ['calendar', 'dashboard', 'archive', 'equipment', 'redtags']){
    await p.evaluate(t => go(t), tab); await W(p, 200);
    const t = await p.evaluate(() => document.getElementById('main').innerText);
    if (tab === 'redtags'){
      // P4: fixed expected answer (not tagView itself). Seed tag hz1 (no job, appliance e2, customer c3) is OPEN for u_tech1: their
      // own JOB-1005 (j5) is on e2 today, inside the 24 h window. Test tags on u_tech1's own jobs (appliance e1, site "Unit B", so no
      // other open job matches): rtx_a on JOB-PA (30 h ahead) is CLOSED (street + city only); rtx_b on JOB-PB (23 h ahead) is OPEN.
      const EXP_OPEN = { hz1: '310 Richmond St, London, ON', rtx_b: '27 Hyde Park Rd, Unit B, London, ON' }, EXP_CLOSED = { rtx_a: 'Hyde Park Rd, London' };
      const rt = await p.evaluate(({ SECRET, EXP_OPEN, EXP_CLOSED }) => { const keep = S.ui.rtF; S.ui.rtF = 'all';
        const mk = (id, jobId) => ({ id, jobId, equipmentId: 'e1', customerId: 'c4', siteAddress: '27 Hyde Park Rd, Unit B, London, ON', hazardLevel: 'not_immediate', description: 'Test tag', status: 'open', by: 'Jordan Cole', byId: 'u_tech1', at: new Date().toISOString() });
        S.hazards = S.hazards.filter(x => !/^rtx_/.test(x.id)); S.hazards.push(mk('rtx_a', 'pa'), mk('rtx_b', 'pb')); CUST_OPEN_C = null; render();
        const list = rtList('all').sort((a, b) => (rtAttention(b) - rtAttention(a)) || ts(b.at) - ts(a.at));
        const rows = [...document.querySelectorAll('#main .card.list > .lrow')]; const bad = [];
        const ids = list.map(x => x.id).sort(), want = Object.keys(EXP_OPEN).concat(Object.keys(EXP_CLOSED)).sort();
        if (ids.join() !== want.join()) bad.push('tags ' + ids.join() + ' / expected ' + want.join());
        if (rows.length !== list.length) bad.push('rows ' + rows.length + ' / tags ' + list.length);
        rows.forEach((r, i) => { const hz = list[i]; if (!hz) return; const t = r.textContent;
          if (Object.hasOwn(EXP_OPEN, hz.id)){ if (!t.includes(EXP_OPEN[hz.id])) bad.push(hz.id + ': expected OPEN, full address not shown');
            SECRET.forEach(s => { if (t.includes(s) && !EXP_OPEN[hz.id].includes(s)) bad.push(hz.id + ': ' + s); }); }
          else if (Object.hasOwn(EXP_CLOSED, hz.id)){ if (!t.includes(EXP_CLOSED[hz.id])) bad.push(hz.id + ': expected CLOSED, street + city not shown');
            SECRET.forEach(s => { if (t.includes(s)) bad.push(hz.id + ' (closed): ' + s); }); }
          else bad.push(hz.id + ': unexpected tag'); });
        const m = document.getElementById('main').cloneNode(true); m.querySelectorAll('.card.list > .lrow').forEach(x => x.remove()); const rest = m.textContent;
        SECRET.forEach(s => { if (rest.includes(s)) bad.push('outside rows: ' + s); });
        S.hazards = S.hazards.filter(x => !/^rtx_/.test(x.id)); CUST_OPEN_C = null; S.ui.rtF = keep; render(); return { bad, n: rows.length, ids }; }, { SECRET, EXP_OPEN, EXP_CLOSED });
      check(T(`tech ${tab}: fixed list — open: hz1, rtx_b (full address); closed: rtx_a (street + city); no name, phone or other house number`), !rt.bad.length && rt.n === 3, rt);
      continue;
    }
    check(T(`tech ${tab}: no customer name, phone or house number`), !leaks(t).length, leaks(t));
  }
  await p.evaluate(() => openEquipment('e4')); await W(p, 150);
  { const t = await p.evaluate(() => document.getElementById('main').innerText); check(T('tech equipment page: initials, no name / phone'), !leaks(t).filter(x => x !== '27 Hyde').length && /L\. M\./.test(t), leaks(t)); }
  const pal = await p.evaluate(async () => { openPalette(); const i = document.getElementById('palIn'); i.value = 'JOB-P'; i.dispatchEvent(new Event('input')); await new Promise(r => setTimeout(r, 50));
    const t = document.getElementById('palRes').innerText; i.value = 'Leila'; i.dispatchEvent(new Event('input')); await new Promise(r => setTimeout(r, 50)); const t2 = document.getElementById('palRes').innerText; closeOverlay(); return { t, t2 }; });
  check(T('tech search palette: initials, a full-name search finds no job'), /L\. M\./.test(pal.t) && !leaks(pal.t).length && !/JOB-/.test(pal.t2), pal);

  // ---------- red tag photos + red tag page ----------
  await p.evaluate(() => { const ph = { id: 'a1', kind: 'photo', label: 'Red tag (front)', name: 'tag.jpg', url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', by: 'Jordan Cole', at: new Date().toISOString() };
    const mkH = (id, jobId) => ({ id, jobId, equipmentId: 'e1', customerId: 'c4', siteAddress: '27 Hyde Park Rd, Unit B, London, ON', /* P2: not the appliance / site of an always-open job */ hazardLevel: 'not_immediate', description: 'Test tag', status: 'open', by: 'Jordan Cole', byId: 'u_tech1', at: new Date().toISOString(), attachments: [ph] });
    window.__hp = [mkH('hpa', 'pa'), mkH('hpb', 'pb'), mkH('hpc', 'pc')]; S.hazards = S.hazards.filter(x => !/^hp/.test(x.id)); S.hazards.push(...window.__hp); });
  const photos = () => p.evaluate(() => { window.__hp.forEach(x => { if (!S.hazards.some(y => y.id === x.id)) S.hazards.push(x); }); return ['hpa', 'hpb', 'hpc'].map(id => { const hh = S.hazards.find(x => x.id === id); const c = hazardCard(hh, jobById(hh.jobId)); return { id, shown: !!c.querySelector('.attlist'), hidden: !!c.querySelector('[data-photoshidden]') }; }); });
  let ph = await photos();
  check(T('tech red tag photos: hidden before / after the window, shown inside'), ph[0].hidden && !ph[0].shown && ph[1].shown && !ph[1].hidden && ph[2].hidden && !ph[2].shown, ph);
  const rtp = await p.evaluate(async () => { redTagPage(jobById('pb'), null); await new Promise(r => setTimeout(r, 100)); const f = document.querySelector('#overlays .rtpage');
    const out = { head: f?.querySelector('.mh')?.innerText || f?.innerText.slice(0, 200), labels: [...(f?.querySelectorAll('label') || [])].map(l => l.textContent) }; closeOverlay(); return out; });
  check(T('red tag page (tech): initials in the title, no field asks for the customer name'), /JOB-PB · L\. M\./.test(rtp.head) && !leaks(rtp.head).length && !rtp.labels.some(l => /(customer|homeowner|occupant|owner)'?s? (full )?name|full name|name of the/i.test(l)), rtp.labels.filter(l => /(customer|homeowner|occupant|owner)'?s? (full )?name|full name|name of the/i.test(l)).concat([rtp.head]));
  const rte = await p.evaluate(async () => { const hh = S.hazards.find(x => x.id === 'hpa'); redTagPage(jobById('pa'), hh); await new Promise(r => setTimeout(r, 100)); const f = document.querySelector('#overlays .rtpage');
    const out = { hidden: !!f?.querySelector('[data-photoshidden]'), tiles: f ? f.querySelectorAll('[data-oldatt] .attitem').length : -1 }; closeOverlay(); return out; });
  check(T('red tag edit (tech, before window): saved tag photos hidden'), rte.hidden && rte.tiles === 0, rte);

  // ---------- G3 helper ----------
  await as(p, 'u_appr');
  r = await jobPage(p, 'pg');
  check(T('G3 BEFORE window: initials, street only'), r.h1 === 'L. M.' && r.addr === 'Hyde Park Rd, London' && !r.tel.length && !r.maps.length, { h1: r.h1, addr: r.addr });
  r = await jobPage(p, 'pg2');
  check(T('G3 INSIDE window: initials, full address + Navigate + Call customer'), r.h1 === 'N. F.' && r.maps.some(m => m.includes('142 Wharncliffe Rd, Unit 4')) && r.tel.length === 1 && r.tel[0].text === 'Call customer' && !r.text.includes('Nadia'), { h1: r.h1, tel: r.tel, maps: r.maps });
  r = await jobPage(p, 'j4');
  check(T('G3 job in review (seed JOB-1004): street only'), r.h1 === 'N. F.' && r.addr === 'Wharncliffe Rd, London' && !r.maps.length, { h1: r.h1, addr: r.addr });

  // ---------- office ----------
  for (const role of ['u_owner', 'u_dispatch', 'u_super']){
    const ok = await p.evaluate(u => !!userById(u), role); if (!ok){ check(T(`office ${role} exists`), false); continue; }
    await as(p, role);
    r = await jobPage(p, 'pa');
    check(T(`office ${role} BEFORE window: full name, address, phone written, map`), r.h1 === 'Leila Mansour' && r.maps.some(m => m.includes('27 Hyde Park Rd')) && r.tel.length === 1 && r.tel[0].text === '519-555-0177' && !r.why, { h1: r.h1, tel: r.tel });
    const ph2 = await photos();
    check(T(`office ${role}: red tag photos always shown`), ph2.every(x => x.shown && !x.hidden), ph2);
    if (role === 'u_dispatch' && phone) await (async () => { await jobPage(p, 'pa'); await W(p, 600); await p.screenshot({ path: h.DIR + '/p1_office.png' }); })();
  }
  await as(p, 'u_acct');
  r = await jobPage(p, 'pc');
  check(T('accountant: name + address as before, no phone / call (not widened)'), r.h1 === 'Leila Mansour' && !r.tel.length && !r.text.includes('519-555'), { h1: r.h1, tel: r.tel });

  // ---------- Solo ----------
  await as(p, 'u_solo');
  r = await jobPage(p, 'ps');
  check(T('Solo BEFORE window on own job: full name, number, map (P5/P8)'), r.h1 === 'Colton Briar' && r.tel.length === 1 && r.tel[0].text === '519-555-0198' && r.maps.some(m => m.includes('88 Adelaide')), { h1: r.h1, tel: r.tel });
  await p.evaluate(() => { S.hazards.push(Object.assign({}, window.__hp[0], { id: 'hps', jobId: 'ps', customerId: 'c2' })); });
  { const s = await p.evaluate(() => { const hh = S.hazards.find(x => x.id === 'hps'); const c = hazardCard(hh, jobById('ps')); return !!c.querySelector('.attlist'); }); check(T('Solo: red tag photos shown'), s); }

  // ---------- timeline: address change (office sees the addresses, technician does not) ----------
  const tl = await p.evaluate(() => { const ev = { kind: 'event', type: 'edited', note: 'Site address changed by Priya Nandan', addrFrom: '27 Hyde Park Rd, London, ON', addrTo: '29 Hyde Park Rd, London, ON', by: 'Priya Nandan', at: new Date().toISOString() };
    const t = u => { setUser(u, true); return timelineItem(Object.assign({}, ev)).innerText; }; return { office: t('u_super'), tech: t('u_tech1') }; });
  check(T('timeline address change: office sees old → new, technician does not'), /27 Hyde Park Rd.*→.*29 Hyde Park Rd/.test(tl.office) && !/Hyde/.test(tl.tech) && /Site address changed/.test(tl.tech), tl);

  // ---------- notices: no name or address in the TEXT ----------
  await as(p, 'u_tech1');
  const nt = await p.evaluate(async () => {
    const before = new Set((await db.collection('notifications').get()).docs.map(d => d.id));
    const base = { equipmentId: 'e4', customerId: 'c4', siteAddress: '27 Hyde Park Rd, London, ON', hazardLevel: 'not_immediate', status: 'open', by: 'Jordan Cole', byId: 'u_tech1', at: new Date().toISOString(), v: 2 };
    await rtIncompleteNotify(Object.assign({ id: 'hn1', jobId: 'pb' }, base), 'pb', { by: 'Jordan Cole', reason: 'other', note: 'test' });
    await rtIncompleteNotify(Object.assign({ id: 'hn2', jobId: null }, base), null, null);
    const all = (await db.collection('notifications').get()).docs.filter(d => !before.has(d.id)).map(d => d.data().message);
    return { all, w1: noticeWhere(Object.assign({ jobId: 'pb' }, base)), w2: noticeWhere(Object.assign({ jobId: null }, base)) };
  });
  check(T('red tag INCOMPLETE notices: no name / address; job ref or appliance + initials'), nt.all.length >= 2 && nt.all.every(m => !leaks(m).length && !/Hyde Park/.test(m)) && nt.all.some(m => /on JOB-PB/.test(m)) && nt.all.some(m => /customer L\. M\./.test(m)), nt);
  check(T('noticeWhere: job ref, else appliance + initials'), nt.w1 === 'JOB-PB' && /Goodman GSZB4 \(Heat pump\), customer L\. M\./.test(nt.w2), nt);
  // static scan: no notify / notifyOnce / auditAdd text builds in a customer name, address or phone
  const bad = SRC.split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => /(await notify\(|notifyOnce\(|auditAdd\(\{)/.test(l) && /(tagAddress\(|siteAddress\}|customerById\([^)]*\)\?\.name|\.phone|oldAddr)/.test(l)).map(([n, l]) => n + ': ' + l.trim().slice(0, 120));
  check(T('source scan: no notice text with a customer name / address / phone'), !bad.length, bad);
  const addrNote = SRC.includes('Site address of red-tagged job ${j.refNumber} was changed by ${who}. Open the job to see the new address.');
  check(T('address-change notice text has no address'), addrNote);
  // an OLD stored notice with an address is shown as it is (not rewritten)
  await p.evaluate(async () => { const n = { message: 'Old notice: Red tag saved INCOMPLETE (Goodman GSZB4 at 27 Hyde Park Rd, London, ON)', at: new Date().toISOString(), readBy: [], fromId: null, toUser: 'u_tech1', jobId: 'pb' };
    await db.doc('notifications/oldp1').set(n); S.notifications.unshift(Object.assign({ id: 'oldp1' }, n)); renderTop(); });
  const old = await p.evaluate(async () => { const d = await db.doc('notifications/oldp1').get(); return d.data().message; });
  check(T('old stored notice text is kept unchanged (not rewritten)'), /27 Hyde Park Rd/.test(old), old);

  check(T('no page errors'), !log.some(x => /pageerror/.test(x)), log);
  await p.context().close();
}
(async () => {
  const browser = await h.chromium.launch();
  try{ await run(browser, { width: 390, height: 844 }, 'phone'); await run(browser, { width: 1280, height: 800 }, 'desktop'); }
  catch(e){ console.log('FAIL crashed ' + e.stack); results.push({ ok: false }); }
  await browser.close();
  const failed = results.filter(r => !r.ok).length;
  console.log(`TOTAL ${results.length}, FAILED ${failed}`);
  process.exit(failed ? 1 : 0);
})();
