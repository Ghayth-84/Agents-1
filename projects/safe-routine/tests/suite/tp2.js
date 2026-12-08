// Privacy build P2 tests: window rules (active statuses, cancel + 2 h, past visit until end of next day, new time), role whitelist,
// streetCity cases, initials with titles, equipment form for a technician (masked list, real id saved), QR card signer, palette
// equipment filter, access notes (new customer field) vs internal notes, office notes hidden outside the window, old address-change
// timeline lines, tagView via another open job, custViewOf site address, the per-render cache, the call button on the phone.
// Screenshots (phone, light): p2_*.png.
const h = require('./h3');
const fs = require('fs');
const SRC = fs.readFileSync(require('./paths').APP, 'utf8');
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info).slice(0, 700) : '')); };
const W = (p, ms) => p.waitForTimeout(ms);
const HOUR = 3600000;
const SECRET = ['Leila', 'Mansour', 'Nadia', 'Ferreira', 'Colton', 'Briar', 'Whitmore', '519-555'];
const leaks = t => SECRET.filter(s => t.includes(s));

async function setup(p){
  await p.evaluate(async HOUR => {
    const mk = (id, o) => { const j = Object.assign({ id, refNumber: 'JOB-' + id.toUpperCase(), customerId: 'c4', siteAddress: '27 Hyde Park Rd, London, ON', technicianId: 'u_tech1', priority: 'normal',
      requiredTrade: 'hvac', jobType: 'repair', status: 'assigned', equipmentId: 'e4', leakTest: { status: 'not_set' }, createdAt: new Date().toISOString() }, o);
      const i = S.jobs.findIndex(x => x.id === id); if (i >= 0) S.jobs.splice(i, 1); S.jobs.push(j); S.jobSub[id] = S.jobSub[id] || emptySub(); return j; };
    const at = ms => new Date(Date.now() + ms).toISOString();
    mk('qa', { scheduledAt: at(30 * HOUR) });                                   // before the window
    mk('qb', { scheduledAt: at(23 * HOUR) });                                   // inside
    mk('qf', { scheduledAt: at(30 * HOUR), status: 'en_route' });               // started early (30 h ahead)
    mk('qs', { scheduledAt: at(30 * HOUR), technicianId: 'u_solo', customerId: 'c2', siteAddress: '88 Adelaide St N, London, ON' }); // Solo
    customerById('c4').accessNotes = 'Gate code 4455. Dog in the yard.';
    customerById('c2').accessNotes = 'Park on the street.';
    // a customer with no job for anyone, and its appliance (palette filter)
    if (!customerById('c9')) S.customers.push({ id: 'c9', name: 'Zara Quill', address: '9 Zed St, London, ON', phone: '519-555-0999' });
    if (!equipmentById('e9')) S.equipment.push({ id: 'e9', manufacturer: 'Zephyrco', model: 'ZQ-9', serial: 'ZQ9', type: 'Boiler', siteCustomerId: 'c9', qrStatus: 'not_active' });
    // office note + technician's own note on the job before the window, and on the job inside it
    for (const id of ['qa', 'qb']){
      for (const j of S.jobs.filter(x => ['qa','qb','qf','qs'].includes(x.id))){ const o = Object.assign({}, j); delete o.id; await db.doc('jobs/' + j.id).set(o); }
      await db.doc(`jobs/${id}/notes/${id}n1`).set({ text: 'Office note: gate code 4455', by: 'Marcus Ibe', byId: 'u_dispatch', at: at(-HOUR) });
      await db.doc(`jobs/${id}/notes/${id}n2`).set({ text: 'My own note', by: 'Jordan Cole', byId: 'u_tech1', at: at(-HOUR / 2) });
      S.jobSub[id] = S.jobSub[id] || emptySub();
      S.jobSub[id].notes = [{ id: id + 'n2', text: 'My own note', by: 'Jordan Cole', byId: 'u_tech1', at: at(-HOUR / 2) }, { id: id + 'n1', text: 'Office note: gate code 4455', by: 'Marcus Ibe', byId: 'u_dispatch', at: at(-HOUR) }];
    }
  }, HOUR);
}
const as = (p, u) => p.evaluate(u => { setUser(u, true); }, u);
const jobPage = async (p, id) => { await p.evaluate(id => openJob(id), id); await W(p, 150);
  return p.evaluate(() => { const m = document.getElementById('main'); const head = m.querySelector('.jobhead');
    const tel = m.querySelector('.jobhead a[href^="tel:"]'), row = m.querySelector('.jobhead .jhrow');
    const tr = tel?.getBoundingClientRect(), rr = row?.getBoundingClientRect();
    return { h1: head?.querySelector('.jhname')?.textContent || '', text: m.innerText, tel: [...m.querySelectorAll('a[href^="tel:"]')].map(a => a.innerText.trim()),
      maps: [...m.querySelectorAll('a[href*="google.com/maps"]')].map(a => decodeURIComponent(a.getAttribute('href'))), why: m.querySelector('[data-custwhy]')?.innerText || '',
      access: m.querySelector('[data-access]')?.innerText || '', addr: head?.querySelector('.jhaddr')?.textContent || '',
      telFits: tr && rr ? (tr.left >= rr.left - 1 && tr.right <= rr.right + 1 && tr.right <= window.innerWidth) : null, telBox: tr ? [Math.round(tr.left), Math.round(tr.right), Math.round(rr.right)] : null,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 }; }); };

async function run(browser, vp, tag){
  const { page: p, log } = await h.open(browser, vp);
  await p.emulateMedia({ colorScheme: 'light' });
  await setup(p); await W(p, 300);
  const phone = vp.width < 600;
  const T = s => `${tag} ${s}`;

  // ---------- streetCity / initials (unit) ----------
  const cases = [['Basement, 45 Elm St, Toronto, ON', 'Elm St, Toronto'], ['Smith Farm, 1234 Hwy 7, Uxbridge', 'Hwy 7, Uxbridge'] /* P4: route number kept */, ['R.R. 2, 455 Concession 3, Port Perry', 'Concession 3, Port Perry'] /* P4 */,
    ['Lot 12 Pine Rd, Barrie', 'Pine Rd, Barrie'], ['22 King St W Toronto ON M5V 1A1', 'King St W'] /* P3: no commas = street only, no city (fail closed) */, ['Apt 3 12 Oak Ave, Hamilton', 'Oak Ave, Hamilton'], ['#4 - 12 Oak Ave, Hamilton', 'Oak Ave, Hamilton'],
    ['27 Hyde Park Rd, London, ON N6H 3R9', 'Hyde Park Rd, London'], ['27 Hyde Park Rd, London, ON N6H3R9', 'Hyde Park Rd, London'], ['142 Wharncliffe Rd, Unit 4, London, ON N6J 2K1', 'Wharncliffe Rd, London'],
    ['Unit 5, 12 King St W, Toronto, ON', 'King St W, Toronto'], ['5-142 Main St, Ottawa, ON', 'Main St, Ottawa'], ['12 1st Ave, Hamilton, ON', '1st Ave, Hamilton'],
    ['88 Adelaide St N Apt 3, London, ON K1A 0B1', 'Adelaide St N, London'], ['Smith Farm, Uxbridge', 'Uxbridge'], ['Smith Farm', ''], ['Smith Farm 1234 Hwy 7 Uxbridge', ''],
    ['PO Box 12, Uxbridge, ON', 'Uxbridge'], ['Suite 200, 55 Bay St, Toronto', 'Bay St, Toronto'], ['12 1/2 Main St, Perth', 'Main St, Perth'], ['', ''],
    // P5: a phone number after a route word is never kept (route numbers are 1-3 digits + an optional letter, not followed by another number)
    ['12 Elm St, Guelph, land line 5195551234', 'Elm St'], ['12 Elm St, Guelph, County Rd 4165551234', 'Elm St'], ['12 Elm St, Guelph, Line 519 555 1234', 'Elm St'],
    ['12 Main St Line 5195551234, Guelph', 'Main St, Guelph'], ['1 Hwy 401 5195551234, Guelph', 'Hwy, Guelph'],
    ['1 Hwy 401, Toronto, ON', 'Hwy 401, Toronto']];
  const got = await p.evaluate(c => c.map(([a]) => streetCity(a)), cases);
  const bad = cases.map((c, i) => [c[0], got[i], c[1]]).filter(x => x[1] !== x[2]);
  check(T(`streetCity: ${cases.length} cases (numbers, names, units, postal codes removed; street + city kept; fail closed)`), !bad.length, bad);
  check(T('streetCity: no result keeps a digit group (except ordinals, and P4: a 1-3 digit route number right after Hwy / Concession; P5: never 4+ digits) or a postal code'), got.every(g => !/\d{4,}/.test(g) && !/\b\d+\b/.test(g.replace(/\b(?:Hwy|Highway|Concession|Line|Sideroad|(?:County|Regional|Concession) Rd) \d{1,3}[A-Z]?\b/g, '')) && !/[A-Z]\d[A-Z]/i.test(g)), got);
  const ini = await p.evaluate(() => [nameInitials('Dr. Leila Mansour'), nameInitials('Mrs Nadia Ferreira'), nameInitials('Mx. Sam Lee'), nameInitials('Mr.'), nameInitials('Leila Mansour')]);
  check(T('nameInitials skips titles (Dr., Mrs, Mx.)'), ini.join('|') === 'L. M.|N. F.|S. L.|?|L. M.', ini);
  const masked = await p.evaluate(() => { setUser('u_tech1', true); return custView(null, null, 'Smith Farm').address; });
  check(T('custView: an address streetCity cannot read safely shows "Address hidden"'), masked === 'Address hidden', masked);

  // ---------- role whitelist ----------
  const wl = await p.evaluate(() => { const r = S.role; const out = {}; for (const k of ['owner', 'dispatcher', 'supervisor', 'accountant', 'solo', 'technician', 'apprentice', 'xyz']){ S.role = k; out[k] = custFullRole(); } S.role = r; return out; });
  check(T('custFullRole whitelist: office + Solo full; technician and unknown roles fail closed'), wl.owner && wl.dispatcher && wl.supervisor && wl.accountant && wl.solo && !wl.technician && !wl.apprentice && !wl.xyz, wl);

  // ---------- window rules ----------
  await as(p, 'u_tech1');
  const win = await p.evaluate(HOUR => {
    const j = jobById('qa'), o = JSON.stringify(j), at = ms => new Date(Date.now() + ms).toISOString(), out = {};
    const t = (k, patch) => { Object.assign(j, JSON.parse(o)); delete j.canceled; Object.assign(j, patch); out[k] = custWindowOpen(j); };
    t('assigned30h', {}); t('enroute30h', { status: 'en_route' }); t('arrived30h', { status: 'arrived' }); t('working30h', { status: 'working' });
    t('enrouteNoTime', { status: 'en_route', scheduledAt: null }); t('assignedNoTime', { scheduledAt: null });
    t('review', { status: 'completion_review', scheduledAt: at(HOUR) }); t('closed', { status: 'completed', scheduledAt: at(HOUR) });
    t('cancel1h', { scheduledAt: at(HOUR), canceled: { at: at(-HOUR) } }); t('cancel119m', { scheduledAt: at(HOUR), canceled: { at: at(-119 * 60000) } });
    t('cancel121m', { scheduledAt: at(HOUR), canceled: { at: at(-121 * 60000) } }); t('cancelNoAt', { scheduledAt: at(HOUR), canceled: { by: 'x' } });
    t('cancelWorking3h', { status: 'working', canceled: { at: at(-3 * HOUR) } });
    const d = new Date(); d.setHours(10, 0, 0, 0); const yest = new Date(d); yest.setDate(d.getDate() - 1); const two = new Date(d); two.setDate(d.getDate() - 2);
    t('pastYesterday', { scheduledAt: yest.toISOString() }); t('pastTwoDays', { scheduledAt: two.toISOString() });
    // the last minute of the day after the visit: open; first minute after: closed (fake clock)
    const realNow = Date.now; const endDay = new Date(yest.getFullYear(), yest.getMonth(), yest.getDate() + 2).getTime();
    Object.assign(j, JSON.parse(o)); j.scheduledAt = yest.toISOString();
    Date.now = () => endDay - 60000; out.endMinus1 = custWindowOpen(j); Date.now = () => endDay + 60000; out.endPlus1 = custWindowOpen(j); Date.now = realNow;
    t('pastRescheduled', { scheduledAt: at(5 * HOUR) });
    Object.assign(j, JSON.parse(o)); j.scheduledAt = two.toISOString(); out.pastWhy = custView(j).why;
    Object.assign(j, JSON.parse(o)); return out; }, HOUR);
  check(T('active statuses (En route / On site / Working) are open even 30 h ahead and with no time'), win.enroute30h && win.arrived30h && win.working30h && win.enrouteNoTime && !win.assigned30h && !win.assignedNoTime, win);
  check(T('done is checked first: In review / Closed hidden'), !win.review && !win.closed, win);
  check(T('canceled: open for 2 h after the cancel (1 h, 1 h 59 min), hidden after (2 h 1 min), no cancel time = hidden; P3: a canceled job sent back to Working is OPEN (active first)'), win.cancel1h && win.cancel119m && !win.cancel121m && !win.cancelNoAt && win.cancelWorking3h, win);
  check(T('never started, visit passed: open until the end of the day after the visit, then hidden; a new time opens it again'), win.pastYesterday && !win.pastTwoDays && win.endMinus1 && !win.endPlus1 && win.pastRescheduled, win);
  check(T('passed visit: the reason says the office must give a new time'), /visit time has passed/.test(win.pastWhy) && /new time/.test(win.pastWhy), win.pastWhy);

  // ---------- job page: started early (CRITICAL 1) ----------
  let r = await jobPage(p, 'qf');
  check(T('tech, job started 30 h early (En route): full address, Navigate and Call customer'), r.maps.some(m => m.includes('27 Hyde Park Rd')) && r.tel.length === 1 && r.tel[0] === 'Call customer' && !r.why, { maps: r.maps, tel: r.tel, why: r.why });

  // ---------- access notes vs internal notes ----------
  r = await jobPage(p, 'qa');
  check(T('tech BEFORE window: no access notes (P3: job notes are not masked, so only the access-notes text is checked)'), !r.access && !/Dog in the yard/.test(r.text) && !leaks(r.text).length, { access: r.access });
  await p.evaluate(() => { S.view.jobTab = 'notes'; renderMain(); }); await W(p, 150);
  { const n = await p.evaluate(() => ({ t: document.getElementById('main').innerText, hid: !!document.querySelector('#main [data-noteshidden]') }));
    check(T('tech BEFORE window, Notes tab: office note shown (P3: job notes always shown to the assigned technician), own note shown'), !n.hid && /gate code 4455/.test(n.t) && /My own note/.test(n.t), { hid: n.hid, gate: /4455/.test(n.t) }); }
  await p.evaluate(() => { S.view.jobTab = 'timeline'; renderMain(); }); await W(p, 150);
  { const tl = await p.evaluate(() => { const j = jobById('qa'); return jobTimeline(j, sub(j.id)).innerText; });
    check(T('tech BEFORE window, timeline: office note shown (P3), own note shown'), /Note: Office note: gate code 4455/.test(tl) && !/Note from the office \(hidden/.test(tl) && /My own note/.test(tl), tl.slice(0, 300)); }
  await p.evaluate(() => { S.view.jobTab = 'overview'; });
  r = await jobPage(p, 'qb');
  check(T('tech INSIDE window: access notes shown in the job header; internal notes never'), /Gate code 4455\. Dog in the yard\./.test(r.access) && !r.text.includes('Side door') , { access: r.access });
  check(T('tech INSIDE window: the "Call customer" button is fully visible in the header row (not cut off)'), r.telFits === true && !r.overflow, { box: r.telBox, overflow: r.overflow });
  if (phone){ await W(p, 600); await p.screenshot({ path: h.DIR + '/p2_tech_inside_access.png' }); }
  await p.evaluate(() => { S.view.jobTab = 'notes'; renderMain(); }); await W(p, 150);
  { const n = await p.evaluate(() => ({ t: document.getElementById('main').innerText, hid: !!document.querySelector('#main [data-noteshidden]') }));
    check(T('tech INSIDE window, Notes tab: office note shown'), !n.hid && /gate code 4455/.test(n.t) && /My own note/.test(n.t), { hid: n.hid }); }
  await p.evaluate(() => { S.view.jobTab = 'overview'; });
  await as(p, 'u_appr');
  { const x = await p.evaluate(() => { const c1 = customerById('c1'), keep = c1.notes; c1.notes = 'INTERNAL: pays by cheque'; /* P3: the seed moved "Side door. Dog…" to accessNotes */
      const v = custView({ id: 'tmp', customerId: 'c1', siteAddress: c1.address, status: 'working', technicianId: 'u_appr' }).accessNotes; c1.notes = keep; return { v, access: c1.accessNotes }; });
    check(T('G3 on an open job: internal notes are never the access notes (access notes = the seed "Side door. Dog…")'), x.v === 'Side door. Dog in backyard.' && !/INTERNAL/.test(x.v), x); }

  // ---------- office / Solo always see access notes ----------
  for (const u of ['u_dispatch', 'u_owner']){
    await as(p, u); r = await jobPage(p, 'qa');
    check(T(`office ${u} BEFORE window: access notes shown; office note on the Notes tab shown`), /Gate code 4455/.test(r.access), { access: r.access });
  }
  await as(p, 'u_solo'); r = await jobPage(p, 'qs');
  check(T('Solo BEFORE window: access notes shown'), /Park on the street/.test(r.access), { access: r.access });

  // ---------- customer form: new field, saved ----------
  await as(p, 'u_dispatch');
  const cf = await p.evaluate(async () => { customerForm(customerById('c2')); await new Promise(r => setTimeout(r, 100)); const f = document.querySelector('#overlays form');
    const labels = [...f.querySelectorAll('label')].map(l => l.textContent); f.accessNotes.value = 'Side gate, ring twice.'; f.notes.value = 'Pays by cheque.';
    f.requestSubmit(); await new Promise(r => setTimeout(r, 600)); const c = customerById('c2'); const d = (await db.doc('customers/c2').get()).data();
    return { labels, a: c.accessNotes, n: c.notes, da: d.accessNotes, dn: d.notes }; });
  check(T('customer form: "Access notes — the technician sees these" next to "Internal notes"; both saved'), cf.labels.includes('Access notes — the technician sees these') && cf.labels.includes('Internal notes') && cf.a === 'Side gate, ring twice.' && cf.da === 'Side gate, ring twice.' && cf.dn === 'Pays by cheque.', cf);
  const jf = await p.evaluate(async () => { openJobForm(null, {}); await new Promise(r => setTimeout(r, 150)); const t = document.querySelector('#overlays textarea[name=notes]'); const ph = t?.getAttribute('placeholder'); closeOverlay(); return ph; });
  check(T('job form: "Notes for the technician" placeholder no longer invites gate codes / customer data'), !!jf && !/gate|code|parking/i.test(jf), jf);

  // ---------- old timeline line with both addresses ----------
  const old = await p.evaluate(() => { const ev = { kind: 'event', type: 'edited', note: 'Site address changed: 27 Hyde Park Rd, London, ON → 29 Hyde Park Rd, London, ON by Priya Nandan', by: 'Priya Nandan', at: new Date().toISOString() };
    const t = u => { setUser(u, true); return timelineItem(Object.assign({}, ev)).innerText; }; return { office: t('u_super'), tech: t('u_tech1'), stored: ev.note }; });
  check(T('old timeline address line: technician sees only "Site address changed"; office the full line; stored text unchanged'), /Site address changed/.test(old.tech) && !/Hyde/.test(old.tech) && /27 Hyde Park Rd.*→.*29 Hyde/.test(old.office) && /27 Hyde/.test(old.stored), old);

  // ---------- tagView: open through another open job ----------
  await as(p, 'u_tech1');
  const tv = await p.evaluate(() => {
    const ph = { id: 'a1', kind: 'photo', label: 'Red tag (front)', name: 'tag.jpg', url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', by: 'Jordan Cole', at: new Date().toISOString() };
    const mkH = (id, o) => Object.assign({ id, jobId: null, customerId: 'c4', hazardLevel: 'not_immediate', description: 'Old tag', status: 'open', by: 'Alex Kim', byId: 'u_appr', at: new Date().toISOString(), attachments: [ph] }, o);
    const a = mkH('tq1', { equipmentId: 'e4', siteAddress: '27 Hyde Park Rd, London, ON' });             // no job, same appliance as JOB-1002 (Working)
    const b = mkH('tq2', { jobId: 'j8', equipmentId: 'e1', siteAddress: '27 Hyde Park Rd, London, ON' });  // closed job, other appliance, same customer + site
    const c = mkH('tq3', { jobId: 'j8', equipmentId: 'e1', siteAddress: '5 Far Rd, Guelph, ON' });          // closed job, other appliance, other site
    const d = mkH('tq4', { jobId: null, equipmentId: 'e2', customerId: 'c3', siteAddress: '' });          // seed-like: no job, JOB-1005 (today) at c3 / e2?
    const v = x => { const t = tagView(x); return { photos: t.photos, addr: t.address }; };
    return { a: v(a), b: v(b), c: v(c), d: v(d) };
  });
  check(T('tagView: tag with no job opens while I have an open job on the same appliance'), tv.a.photos && /27 Hyde/.test(tv.a.addr), tv.a);
  check(T('tagView: tag on a closed job opens while I have an open job for the same customer at the same site'), tv.b.photos && /27 Hyde/.test(tv.b.addr), tv.b);
  check(T('tagView: same customer, other site and other appliance: stays hidden (street + city)'), !tv.c.photos && tv.c.addr === 'Far Rd, Guelph', tv.c);
  const seedHz = await p.evaluate(() => { const hz = S.hazards.find(x => x.id === 'hz1'); const j5 = jobById('j5'); return hz ? { photos: tagView(hz).photos, j5open: custWindowOpen(j5), j5eq: j5?.equipmentId, j5site: j5?.siteAddress, tagAddr: tagAddress(hz) } : null; });
  check(T('seed red tag hz1 (no job): opens for the technician sent today to that site (JOB-1005)'), seedHz && seedHz.photos === seedHz.j5open && seedHz.j5open, seedHz);

  // ---------- custViewOf: the open job's SITE address ----------
  const cvo = await p.evaluate(() => { const c = customerById('c4'), o = c.address; c.address = '1 Billing Ave, Toronto, ON'; const v = custViewOf(c, undefined, 'e4'); const v2 = custViewOf(customerById('c9')); c.address = o; return { a: v.address, open: v.open, a2: v2.address, n2: v2.name }; });
  check(T('custViewOf (technician): uses the open job\'s site address, not the customer\'s billing address; no job = masked'), cvo.open && /27 Hyde Park Rd/.test(cvo.a) && !/Billing/.test(cvo.a) && cvo.a2 === 'Zed St, London' && cvo.n2 === 'Z. Q.', cvo);
  const cache = await p.evaluate(() => { renderMain(); const a = custOpenJobs(), b = custOpenJobs(); renderMain(); const c = custOpenJobs(); return { same: a === b, fresh: a !== c, sup: a.every(j => j.technicianId === S.userId) }; });
  check(T('open-window jobs: computed once per screen (same list until the next renderMain); never widened to supervised jobs'), cache.same && cache.fresh && cache.sup, cache);

  // ---------- equipment form (technician) ----------
  const ef = await p.evaluate(async () => { openEquipment('e4'); await new Promise(r => setTimeout(r, 100)); equipmentForm(equipmentById('e4')); await new Promise(r => setTimeout(r, 150));
    const f = document.querySelector('#overlays form'); const sel = f.siteCustomerId; const opts = [...sel.options].map(o => ({ v: o.value, t: o.textContent, s: o.selected }));
    const openC = [...new Set(custOpenJobs().map(j => j.customerId))]; return { opts, openC }; });
  const optTxt = ef.opts.map(o => o.t).join(' | ');
  check(T('equipment form (tech): customer list = current value + customers of my open-window jobs, initials only'), !leaks(optTxt).length && !/Zara|Quill/.test(optTxt) && ef.opts.filter(o => o.v).every(o => ef.openC.includes(o.v) || o.v === 'c4') && ef.opts.find(o => o.s)?.v === 'c4' && /^L\. M\./.test(ef.opts.find(o => o.s)?.t), ef);
  if (phone){ for (let k = 0; k < 2; k++){ await p.evaluate(() => [...document.querySelectorAll('#overlays form button')].find(b => /^\s*Next/.test(b.textContent))?.click()); await W(p, 250); }
    await p.evaluate(() => { const s = document.querySelector('#overlays select[name=siteCustomerId]'); s.size = s.options.length; /* test only: show the options in the screenshot */ s.scrollIntoView({ block: 'center' }); });
    await W(p, 300); await p.screenshot({ path: h.DIR + '/p2_tech_eqform.png' }); await p.evaluate(() => { document.querySelector('#overlays select[name=siteCustomerId]').size = 0; }); }
  const sv = await p.evaluate(async () => { const f = document.querySelector('#overlays form'); f.notes.value = 'Edited by tech P2'; f.requestSubmit(); await new Promise(r => setTimeout(r, 600));
    const e = equipmentById('e4'); const d = (await db.doc('equipment/e4').get()).data(); return { local: e.siteCustomerId, stored: d.siteCustomerId, notes: d.notes, open: !!document.querySelector('#overlays form') }; });
  check(T('equipment form (tech): Save keeps the real customer id'), sv.local === 'c4' && sv.stored === 'c4' && sv.notes === 'Edited by tech P2', sv);
  const ef2 = await p.evaluate(async () => { equipmentForm(null); await new Promise(r => setTimeout(r, 150)); const o = [...document.querySelector('#overlays select[name=siteCustomerId]').options].map(o => o.textContent); closeOverlay(); return o; });
  check(T('equipment form (tech, new unit): only my open-window customers, initials + job ref'), ef2.length >= 2 && !leaks(ef2.join(' ')).length && ef2.slice(1).every(t => /^[A-Z?]\. ?([A-Z]\.)? · JOB-/.test(t)), ef2);
  const ef3 = await p.evaluate(async () => { const keep = S.jobs.slice(); S.jobs = S.jobs.filter(j => j.technicianId !== S.userId); CUST_OPEN_C = null; equipmentForm(equipmentById('e9')); await new Promise(r => setTimeout(r, 150));
    const o = [...document.querySelector('#overlays select[name=siteCustomerId]').options].map(o => ({ v: o.value, t: o.textContent, s: o.selected })); closeOverlay(); S.jobs = keep; CUST_OPEN_C = null; return o; });
  check(T('equipment form (tech, no open jobs): only the current value, masked'), ef3.length === 2 && ef3[1].v === 'c9' && ef3[1].t === 'Z. Q.' && ef3[1].s, ef3);
  await as(p, 'u_dispatch');
  const ef4 = await p.evaluate(async () => { equipmentForm(equipmentById('e4')); await new Promise(r => setTimeout(r, 150)); const o = [...document.querySelector('#overlays select[name=siteCustomerId]').options].map(o => o.textContent); closeOverlay(); return o; });
  check(T('equipment form (office): every customer, full names (unchanged)'), ef4.includes('Leila Mansour') && ef4.includes('Zara Quill') && ef4.length === 1 + (await p.evaluate(() => S.customers.length)), ef4);

  // ---------- QR card ----------
  const qr = await p.evaluate(() => { const e = equipmentById('e4'); const o = JSON.stringify({ s: e.qrStatus, t: e.qrToken, c: e.qrConsent });
    Object.assign(e, { qrStatus: 'active', qrToken: 'tok123', qrConsent: { signedName: 'Leila Mansour', signatureImage: 'data:image/png;base64,iVBORw0KGgo=', at: new Date().toISOString(), policyVersion: 'v1' } });
    const t = u => { setUser(u, true); const c = qrCard(e); return { text: c.innerText, img: !!c.querySelector('img[alt="Homeowner signature"]') }; };
    const out = { tech: t('u_tech1'), office: t('u_dispatch'), solo: t('u_solo') }; const b = JSON.parse(o); Object.assign(e, { qrStatus: b.s, qrToken: b.t, qrConsent: b.c }); return out; });
  check(T('QR card (tech): signer as initials, no signature image'), /Signed by L\. M\./.test(qr.tech.text) && !qr.tech.img && !leaks(qr.tech.text).length, qr.tech);
  check(T('QR card (office / Solo): full signer name and signature image'), /Signed by Leila Mansour/.test(qr.office.text) && qr.office.img && qr.solo.img, { o: qr.office, s: qr.solo });

  // ---------- search palette: equipment filtered like the equipment list ----------
  const pal = async u => { await as(p, u); return p.evaluate(async () => { openPalette(); const i = document.getElementById('palIn'); i.value = 'Zephyrco'; i.dispatchEvent(new Event('input')); await new Promise(r => setTimeout(r, 50));
    const t = document.getElementById('palRes').innerText; closeOverlay(); return t; }); };
  const pt = await pal('u_tech1'), po = await pal('u_dispatch');
  check(T('search palette (tech): equipment of customers not on my jobs is not listed; office still finds it'), !/ZQ-9/.test(pt) && /ZQ-9/.test(po), { pt, po });
  await as(p, 'u_tech1');
  const eqL = await p.evaluate(async () => { S.view.equipmentId = null; go('equipment'); await new Promise(r => setTimeout(r, 100)); return document.getElementById('main').innerText; });
  check(T('equipment list (tech): unchanged filter (no Zephyrco)'), !/Zephyrco/.test(eqL), null);

  // ---------- source checks ----------
  { const reads = SRC.split('\n').filter(l => /\bc\??\.accessNotes\b/.test(l)).map(l => l.trim().slice(0, 60));
    check(T('source: the customer\'s access notes are read only in custView, the customer form and the office customer page'), reads.length === 3 && /^accessNotes: open/.test(reads[0]), reads); }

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
