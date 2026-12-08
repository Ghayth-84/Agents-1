// Privacy build P3 tests: window rule order (closed → active → canceled 2 h → in review → scheduled), a canceled job sent back
// to Working (real "Send back" form), a canceled job approved within the 2 h, a cancel time set in the future; job notes always
// shown to the assigned technician (Notes tab, timeline, overview tile, activity feed; no "hidden" texts), job-form hint,
// internal notes never / access notes by the window; tagView T1/T2 (another technician's job never opens the tag);
// streetCity (c/o, attn, unit words, last usable part, no-comma fail closed, all P2 cases; P4: Ste/Box/Lot, route numbers, name after
// the province); P4: removed job notes (office vs technician), Notes-tab office hint, appliance notes label; custViewOf landlord case
// (equipment page Address row); myEquipment whitelist; seed access notes. Phone + desktop.
const h = require('./h3');
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info).slice(0, 700) : '')); };
const W = (p, ms) => p.waitForTimeout(ms);
const HOUR = 3600000;
const SECRET = ['Leila', 'Mansour', 'Nadia', 'Ferreira', 'Colton', 'Briar', 'Whitmore', '519-555'];
const leaks = t => SECRET.filter(s => t.includes(s));

async function setup(p){
  await p.evaluate(async HOUR => {
    const at = ms => new Date(Date.now() + ms).toISOString();
    const mk = (id, o) => { const j = Object.assign({ id, refNumber: 'JOB-' + id.toUpperCase(), customerId: 'c4', siteAddress: '27 Hyde Park Rd, London, ON', technicianId: 'u_tech1', priority: 'normal',
      requiredTrade: 'hvac', jobType: 'repair', status: 'assigned', equipmentId: 'e4', leakTest: { status: 'not_set' }, createdAt: at(-5 * HOUR) }, o);
      const i = S.jobs.findIndex(x => x.id === id); if (i >= 0) S.jobs.splice(i, 1); S.jobs.push(j); S.jobSub[id] = S.jobSub[id] || emptySub(); return j; };
    mk('na', { scheduledAt: at(30 * HOUR) });                                  // before the window
    mk('nb', { scheduledAt: at(5 * HOUR) });                                   // inside
    // T1/T2: same site, T1's job is 30 h away, T2's job is inside the window and has a tag
    if (!equipmentById('ex')) S.equipment.push({ id: 'ex', manufacturer: 'Xenoco', model: 'X-1', serial: 'X1', type: 'Boiler', siteCustomerId: 'c4', qrStatus: 'not_active' });
    mk('t1j', { scheduledAt: at(30 * HOUR), siteAddress: '77 Shared Rd, London, ON', equipmentId: 'ex' });
    mk('t2j', { scheduledAt: at(2 * HOUR), siteAddress: '77 Shared Rd, London, ON', equipmentId: 'ex', technicianId: 'u_tech2' });
    // landlord: customer c3 has buildings A (its own address, seed JOB-1005) and B
    if (!equipmentById('eb')) S.equipment.push({ id: 'eb', manufacturer: 'Bldgco', model: 'B-1', serial: 'B1', type: 'Furnace', siteCustomerId: 'c3', qrStatus: 'not_active' });
    if (!equipmentById('ec')) S.equipment.push({ id: 'ec', manufacturer: 'Cellco', model: 'C-1', serial: 'C1', type: 'Water heater', siteCustomerId: 'c3', qrStatus: 'not_active' });
    mk('lb', { scheduledAt: at(3 * HOUR), customerId: 'c3', siteAddress: '500 Other Bldg Rd, London, ON', equipmentId: 'eb' });
    for (const j of S.jobs.filter(x => ['na', 'nb', 't1j', 't2j', 'lb'].includes(x.id))){ const o = Object.assign({}, j); delete o.id; await db.doc('jobs/' + j.id).set(o); }
    customerById('c4').accessNotes = 'Gate code 4455. Dog in the yard.';
    customerById('c4').notes = 'INTERNAL-ONLY pays by cheque';
    for (const id of ['na', 'nb']){
      await db.doc(`jobs/${id}/notes/${id}n1`).set({ text: 'Office: bring 2 filters 16x25', by: 'Marcus Ibe', byId: 'u_dispatch', at: at(-HOUR) });
      S.jobSub[id].notes = [{ id: id + 'n1', text: 'Office: bring 2 filters 16x25', by: 'Marcus Ibe', byId: 'u_dispatch', at: at(-HOUR) }];
    }
  }, HOUR);
}
const as = (p, u) => p.evaluate(u => { setUser(u, true); CUST_OPEN_C = null; }, u);
const jobPage = async (p, id) => { await p.evaluate(id => openJob(id), id); await W(p, 150);
  return p.evaluate(() => { const m = document.getElementById('main'); const head = m.querySelector('.jobhead');
    return { text: m.innerText, tel: [...m.querySelectorAll('a[href^="tel:"]')].map(a => a.innerText.trim()),
      maps: [...m.querySelectorAll('a[href*="google.com/maps"]')].map(a => decodeURIComponent(a.getAttribute('href'))),
      access: m.querySelector('[data-access]')?.innerText || '', addr: head?.querySelector('.jhaddr')?.textContent || '' }; }); };

async function run(browser, vp, tag){
  const { page: p, log } = await h.open(browser, vp);
  await p.emulateMedia({ colorScheme: 'light' });
  await setup(p); await W(p, 300);
  const T = s => `${tag} ${s}`;

  // ---------- window rule order (unit) ----------
  await as(p, 'u_tech1');
  const win = await p.evaluate(HOUR => {
    const j = jobById('na'), o = JSON.stringify(j), at = ms => new Date(Date.now() + ms).toISOString(), out = {};
    const t = (k, patch) => { Object.assign(j, JSON.parse(o)); delete j.canceled; Object.assign(j, patch); out[k] = custWindowOpen(j); };
    t('cancelSentBackWorking3h', { status: 'working', canceled: { at: at(-3 * HOUR) } });
    t('cancelEnroute5h', { status: 'en_route', canceled: { at: at(-5 * HOUR) } });
    t('cancelCompleted1h', { status: 'completed', canceled: { at: at(-HOUR) } });
    t('cancelCompleted1m', { status: 'completed', canceled: { at: at(-60000) } });
    t('cancelReview1h', { status: 'completion_review', canceled: { at: at(-HOUR) } });
    t('cancelReview3h', { status: 'completion_review', canceled: { at: at(-3 * HOUR) } });
    t('cancelAssigned1h', { canceled: { at: at(-HOUR) } }); t('cancelAssigned3h', { canceled: { at: at(-3 * HOUR) } });
    t('cancelFuture3h', { canceled: { at: at(3 * HOUR) } }); t('cancelFuture2m', { canceled: { at: at(2 * 60000) } });
    t('cancelBadDate', { canceled: { at: 'not a date' } });
    t('review', { status: 'completion_review', scheduledAt: at(HOUR) }); t('closed', { status: 'completed', scheduledAt: at(HOUR) }); t('inside', { scheduledAt: at(HOUR) });
    Object.assign(j, JSON.parse(o)); delete j.canceled; return out; }, HOUR);
  check(T('order: a canceled job sent back to Working (or En route) is open, even 3–5 h after the cancel'), win.cancelSentBackWorking3h && win.cancelEnroute5h, win);
  check(T('order: a canceled job approved as Closed within the 2 h is hidden at once'), !win.cancelCompleted1h && !win.cancelCompleted1m, win);
  check(T('order: canceled (not active) = 2 h rule, also in review (canceled before in review); then hidden'), win.cancelAssigned1h && !win.cancelAssigned3h && win.cancelReview1h && !win.cancelReview3h, win);
  check(T('canceled: a cancel time 3 h in the future (clock set ahead) is not trusted = hidden; 2 min ahead (small clock skew) = open; bad date = hidden'), !win.cancelFuture3h && win.cancelFuture2m && !win.cancelBadDate, win);
  check(T('order: In review / Closed hidden, scheduled inside = open'), !win.review && !win.closed && win.inside, win);

  // ---------- canceled job sent back to Working through the real "Send back" form ----------
  {
    await p.evaluate(async HOUR => { const at = ms => new Date(Date.now() + ms).toISOString(); const j = jobById('na');
      Object.assign(j, { status: 'completion_review', canceled: { at: at(-3 * HOUR), by: 'Priya Nandan', reason: 'customer' } });
      const o = Object.assign({}, j); delete o.id; await db.doc('jobs/na').set(o); }, HOUR);
    await as(p, 'u_tech1');
    const before = await jobPage(p, 'na');
    await as(p, 'u_super');
    const sb = await p.evaluate(async () => { const j = jobById('na'); sendBackJob(j); await new Promise(r => setTimeout(r, 150)); const f = document.querySelector('#overlays form');
      if (!f) return { err: 'no form' }; f.r.value = 'Customer called back: please finish the repair.'; f.requestSubmit(); await new Promise(r => setTimeout(r, 1200));
      const d = (await db.doc('jobs/na').get()).data(); return { local: jobById('na').status, stored: d.status, canceledKept: !!d.canceled }; });
    await as(p, 'u_tech1');
    const after = await jobPage(p, 'na');
    check(T('real Send back of a canceled job (canceled 3 h ago): status Working, cancel record kept'), sb.local === 'working' && sb.stored === 'working' && sb.canceledKept, sb);
    check(T('…the technician then sees the full address, Navigate and Call customer (was hidden while in review)'), !before.maps.length && after.maps.some(m => m.includes('27 Hyde Park Rd')) && after.tel.length === 1, { before: before.maps, after: after.maps, tel: after.tel });
    // the office approves it as Closed: hidden at once
    await p.evaluate(HOUR => { const j = jobById('na'); j.status = 'completed'; j.canceled = { at: new Date(Date.now() - HOUR).toISOString() }; }, HOUR);
    const closed = await jobPage(p, 'na');
    check(T('…canceled 1 h ago and approved as Closed: hidden at once (street + city, no map / call)'), !closed.maps.length && !closed.tel.length && closed.addr === 'Hyde Park Rd, London', { addr: closed.addr, maps: closed.maps });
    await p.evaluate(async HOUR => { const j = jobById('na'); delete j.canceled; Object.assign(j, { status: 'assigned', scheduledAt: new Date(Date.now() + 30 * HOUR).toISOString() }); delete j.review; delete j.sendBacks;
      const o = Object.assign({}, j); delete o.id; await db.doc('jobs/na').set(o); await loadJobSub('na'); }, HOUR);
  }

  // ---------- job notes: always shown to the assigned technician ----------
  await as(p, 'u_tech1');
  let r = await jobPage(p, 'na');
  check(T('tech BEFORE window, overview: the office job note shows in the Notes tile; no access notes; no internal notes'), /bring 2 filters/.test(r.text) && !r.access && !/Gate code 4455/.test(r.text) && !/INTERNAL-ONLY/.test(r.text) && !leaks(r.text).length, { access: r.access, leaks: leaks(r.text) });
  await p.evaluate(() => { S.view.jobTab = 'notes'; renderMain(); }); await W(p, 150);
  { const n = await p.evaluate(() => ({ t: document.getElementById('main').innerText, hid: !!document.querySelector('#main [data-noteshidden]') }));
    check(T('tech BEFORE window, Notes tab: office job note shown, no "hidden" line'), !n.hid && /Office: bring 2 filters 16x25/.test(n.t) && !/hidden/i.test(n.t), { hid: n.hid }); }
  { const tl = await p.evaluate(() => { const j = jobById('na'); return jobTimeline(j, sub(j.id)).innerText; });
    check(T('tech BEFORE window, timeline: "Note: Office: bring 2 filters…", no hidden placeholder'), /Note: Office: bring 2 filters/.test(tl) && !/Note from the office/.test(tl) && !/hidden/i.test(tl), tl.slice(0, 300)); }
  { const af = await p.evaluate(() => typeof activityFeed);
    check(T('P4: activityFeed (no callers, looped over every job) is deleted'), af === 'undefined', af); }
  await p.evaluate(() => { S.view.jobTab = 'overview'; });
  r = await jobPage(p, 'nb');
  check(T('tech INSIDE window: access notes shown; internal notes never'), /Gate code 4455\. Dog in the yard\./.test(r.access) && !/INTERNAL-ONLY/.test(r.text), { access: r.access });
  await p.evaluate(() => { S.view.jobTab = 'notes'; renderMain(); }); await W(p, 150);
  { const t = await p.evaluate(() => document.getElementById('main').innerText);
    check(T('tech INSIDE window, Notes tab: office note shown, internal notes not'), /bring 2 filters/.test(t) && !/INTERNAL-ONLY/.test(t), null); }
  await p.evaluate(() => { S.view.jobTab = 'overview'; });
  const src = await p.evaluate(() => document.documentElement.outerHTML);
  const SRC = require('fs').readFileSync(require('./paths').APP, 'utf8');
  check(T('source: note masking and its "hidden" texts are gone'), !/custNoteShown|data-noteshidden|from the office are hidden|Note from the office \(hidden/.test(SRC), null);
  await as(p, 'u_dispatch');
  const jf = await p.evaluate(async () => { openJobForm(null, {}); await new Promise(r => setTimeout(r, 150)); const t = document.querySelector('#overlays textarea[name=notes]'); const hint = t?.parentElement.querySelector('.hint')?.textContent; closeOverlay(); return hint; });
  check(T('job form notes box: hint "Describe the work. Don\'t type customer names, phone numbers or gate codes here — use the customer\'s fields."'), jf === "Describe the work. Don't type customer names, phone numbers or gate codes here — use the customer's fields.", jf);

  // ---------- P4: Notes tab hint for the office; removed job notes (owner: technicians never see the removed text) ----------
  const HINT = "Describe the work. Don't type customer names, phone numbers or gate codes here — use the customer's fields.";
  await p.evaluate(async () => { const at = ms => new Date(Date.now() + ms).toISOString(); const s = sub('na');
    const rm = [{ id: 'rm1', text: 'REMOVEDTEXT-OFFICE gate 9911', by: 'Marcus Ibe', byId: 'u_dispatch', at: at(-7200000), removed: true, removedAt: at(-3600000), removedBy: 'Marcus Ibe', removedById: 'u_dispatch' },
      { id: 'rm2', text: 'REMOVEDTEXT-TECH typo', by: 'Jordan Cole', byId: 'u_tech1', at: at(-7000000), removed: true, removedAt: at(-3500000), removedBy: 'Jordan Cole', removedById: 'u_tech1' }];
    for (const n of rm){ const o = Object.assign({}, n); delete o.id; await db.doc('jobs/na/notes/' + n.id).set(o); }
    s.notes = s.notes.filter(n => !/^rm/.test(n.id)).concat(rm); });
  const notesTab = async u => { await as(p, u); await p.evaluate(() => { openJob('na'); S.view.jobTab = 'notes'; renderMain(); }); await W(p, 150);
    return p.evaluate(() => { const m = document.getElementById('main'); const nt = m.querySelector('#nt'); const hint = nt ? [...nt.parentElement.querySelectorAll(':scope > .hint')].map(x => x.textContent) : null;
      const btn = [...m.querySelectorAll('.histwrap > button')].find(b => /Show history \(2\)/.test(b.textContent)); if (btn) btn.click();
      const hist = btn ? btn.parentElement.querySelector('.hist').innerText : null; const tl = jobTimeline(jobById('na'), sub('na')).innerText;
      S.view.jobTab = 'overview'; return { hint, hist, tl, all: m.innerText }; }); };
  { const o = await notesTab('u_dispatch');
    check(T('P4 Notes tab (office): the job-form hint shows under the note box'), Array.isArray(o.hint) && o.hint.includes(HINT), o.hint);
    check(T('P4 removed notes (office): Notes tab history shows the removed text'), o.hist !== null && /REMOVEDTEXT-OFFICE gate 9911/.test(o.hist) && /REMOVEDTEXT-TECH typo/.test(o.hist), o.hist);
    check(T('P4 removed notes (office): timeline shows "Note (removed later, kept in history): <text>"'), /Note \(removed later, kept in history\): REMOVEDTEXT-OFFICE gate 9911/.test(o.tl) && /Note \(removed later, kept in history\): REMOVEDTEXT-TECH typo/.test(o.tl), o.tl.slice(0, 600)); }
  { const t = await notesTab('u_tech1');
    check(T('P4 Notes tab (technician): no office hint under the note box'), Array.isArray(t.hint) && !t.hint.includes(HINT), t.hint);
    check(T('P4 removed notes (technician): Notes tab history shows "Note removed by the office" (office note) / "Note removed" (own note), never the text'),
      t.hist !== null && /Note removed by the office/.test(t.hist) && /(^|\n)Note removed(\n|$)/.test(t.hist) && !/REMOVEDTEXT|9911/.test(t.hist) && !/REMOVEDTEXT|9911/.test(t.all), t.hist);
    check(T('P4 removed notes (technician): timeline shows "Note removed by the office", never the text'), /Note removed by the office/.test(t.tl) && !/REMOVEDTEXT|9911|removed later, kept in history/.test(t.tl), t.tl.slice(0, 600)); }
  // P5: the G3 check is real now: u_appr is made the job's technician for this check, so the Notes tab and its history button show (P4: hist was null)
  { await p.evaluate(() => { jobById('na').technicianId = 'u_appr'; });
    const g = await notesTab('u_appr'); await p.evaluate(() => { jobById('na').technicianId = 'u_tech1'; });
    check(T('P4 removed notes (G3 helper, also not an office role): no removed text'), !/REMOVEDTEXT|9911/.test((g.hist || '') + g.tl + g.all), { hist: g.hist });
    check(T('P5 removed notes (G3 helper on the job): the history button shows and has "Note removed by the office" (the check above tested something)'), g.hist !== null && /Note removed by the office/.test(g.hist) && /bring 2 filters/.test(g.all), { hist: g.hist }); }

  // ---------- P5: edited job notes (owner: old versions office-only; others see the current text + "edited") ----------
  await p.evaluate(async () => { const at = ms => new Date(Date.now() + ms).toISOString(); const s = sub('na');
    const n = { id: 'ed1', text: 'EDITCURRENT bring a 40 gal tank', by: 'Marcus Ibe', byId: 'u_dispatch', at: at(-9000000), editedAt: at(-1800000), editedBy: 'Marcus Ibe',
      versions: [{ text: 'OLDVERSION gate 7722 call 613-555-0101', at: at(-9000000), by: 'Marcus Ibe', replacedAt: at(-1800000), replacedBy: 'Marcus Ibe' }] };
    const own = { id: 'own1', text: 'OWNTECH note', by: 'Jordan Cole', byId: 'u_tech1', at: at(-600000) };
    for (const x of [n, own]){ const o = Object.assign({}, x); delete o.id; await db.doc('jobs/na/notes/' + x.id).set(o); }
    s.notes = s.notes.filter(x => !['ed1', 'own1'].includes(x.id)).concat([n, own]); });
  const edTab = async u => { await as(p, u); await p.evaluate(() => { openJob('na'); S.view.jobTab = 'notes'; renderMain(); }); await W(p, 200);
    return p.evaluate(() => { const m = document.getElementById('main'); const card = [...m.querySelectorAll('#list > .note')].find(x => /EDITCURRENT/.test(x.querySelector('.curv')?.textContent || ''));
      if (!card) return { card: false, all: m.innerText };
      const btn = card.querySelector('.histwrap > button'); if (btn) btn.click();
      const hist = btn ? card.querySelector('.hist').innerText : null; const meta = card.querySelector('.meta').innerText;
      const tl = jobTimeline(jobById('na'), sub('na')).innerText; const ev = JSON.stringify(sub('na').events || []);
      return { card: true, btn: !!btn, hist, meta, cur: card.querySelector('.curv').innerText, tl, all: m.innerText, html: m.innerHTML }; }); };
  { const o = await edTab('u_dispatch');
    check(T('P5 edited note (office): current text, "edited" mark, and "Show history (1)" with the old version'), o.card && /EDITCURRENT/.test(o.cur) && /edited by Marcus Ibe/.test(o.meta) && o.btn && /OLDVERSION gate 7722/.test(o.hist || ''), { btn: o.btn, hist: o.hist, meta: o.meta }); }
  for (const u of ['u_tech1', 'u_appr']){
    if (u === 'u_appr') await p.evaluate(() => { jobById('na').technicianId = 'u_appr'; });
    const t = await edTab(u);
    if (u === 'u_appr') await p.evaluate(() => { jobById('na').technicianId = 'u_tech1'; });
    check(T(`P5 edited note (${u}): current text and "edited" mark shown; no history button on it; old text nowhere (page, HTML, timeline)`),
      t.card && /EDITCURRENT/.test(t.cur) && /edited by Marcus Ibe/.test(t.meta) && !t.btn && !/OLDVERSION|7722|613-555-0101/.test(t.all + t.html + t.tl), { card: t.card, btn: t.btn, meta: t.meta }); }

  // ---------- P5: remove-confirm text (technicians can't see a removed note's text, so it must not promise them history) ----------
  const rmText = async (u, noteRe) => { await as(p, u); await p.evaluate(() => { openJob('na'); S.view.jobTab = 'notes'; renderMain(); }); await W(p, 200);
    const ok = await p.evaluate(re => { const card = [...document.querySelectorAll('#main #list > .note')].find(x => new RegExp(re).test(x.querySelector('.curv')?.textContent || '')); const b = card?.querySelector('[data-rm]'); if (b) b.click(); return !!b; }, noteRe);
    await W(p, 150);
    const txt = await p.evaluate(() => { const ov = [...document.querySelectorAll('#overlays .overlay')].pop(); const t = ov?.querySelector('p')?.textContent || null; ov?.querySelector('[data-no]')?.click(); return t; });
    await W(p, 100); return { ok, txt }; };
  { const o = await rmText('u_dispatch', 'bring 2 filters');
    check(T('P5 remove confirm (office): "It is hidden from the notes, but kept in the history with your name and the time."'), o.ok && o.txt === 'It is hidden from the notes, but kept in the history with your name and the time.', o);
    const t = await rmText('u_tech1', 'OWNTECH');
    check(T('P5 remove confirm (technician): "It is hidden from the notes. The office keeps it in the history."'), t.ok && t.txt === 'It is hidden from the notes. The office keeps it in the history.', t);
    const still = await p.evaluate(() => sub('na').notes.filter(n => ['own1', 'na' + 'n1'].includes(n.id)).map(n => !!n.removed));
    check(T('P5 remove confirm: Cancel removed nothing'), still.length === 2 && still.every(x => !x), still); }
  await p.evaluate(() => { const s = sub('na'); s.notes = s.notes.filter(n => !/^rm|^ed1$|^own1$/.test(n.id)); }); // (the preview db has no delete; no later check reads JOB-NA's notes)

  // ---------- P4: appliance notes label (technicians see these) + office hint ----------
  const AHINT = 'No customer names, phones or gate codes here — use Access notes on the customer.';
  const eqf = async u => { await as(p, u); return p.evaluate(async () => { const e = equipmentById('e4'), keep = e.notes; e.notes = 'Basement, behind the stairs';
    openEquipment('e4'); await new Promise(r => setTimeout(r, 120)); const page = document.getElementById('main').innerText;
    equipmentForm(e); await new Promise(r => setTimeout(r, 150)); const ta = document.querySelector('#overlays textarea[name=notes]'); const fld = ta?.closest('.field');
    const out = { label: fld?.querySelector('label')?.textContent, ph: ta?.getAttribute('placeholder'), hints: fld ? [...fld.querySelectorAll('.hint')].map(x => x.textContent) : null, page: /Appliance notes: Basement, behind the stairs/.test(page), internal: /Internal notes/.test(document.querySelector('#overlays')?.innerText || '') };
    closeOverlay(); e.notes = keep; S.view.equipmentId = null; return out; }); };
  { const o = await eqf('u_dispatch'), t = await eqf('u_tech1');
    check(T('P4 equipment form: label "Appliance notes (technicians see these)" (office and technician), no "Internal notes"'), o.label === 'Appliance notes (technicians see these)' && t.label === 'Appliance notes (technicians see these)' && !o.internal && !t.internal, { o, t });
    check(T('P4 equipment form: office hint shown to the office only; placeholder no longer says "access"'), o.hints.includes(AHINT) && !t.hints.includes(AHINT) && !/access/i.test(o.ph || ''), { o: o.hints, t: t.hints, ph: o.ph });
    check(T('P4 equipment page: the note is labelled "Appliance notes:" and still shown to the technician'), o.page && t.page, { o: o.page, t: t.page }); }

  // ---------- tagView T1 / T2 ----------
  const tv = await p.evaluate(() => {
    const ph = { id: 'a1', kind: 'photo', label: 'Red tag (front)', name: 'tag.jpg', url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', by: 'Sam Reyes', at: new Date().toISOString() };
    const hz = { id: 'tt1', jobId: 't2j', equipmentId: 'ex', customerId: 'c4', siteAddress: '77 Shared Rd, London, ON', hazardLevel: 'not_immediate', description: 'T2 tag', status: 'open', by: 'Sam Reyes', byId: 'u_tech2', at: new Date().toISOString(), attachments: [ph] };
    S.hazards = S.hazards.filter(x => x.id !== 'tt1'); S.hazards.push(hz);
    const v = u => { setUser(u, true); CUST_OPEN_C = null; const t = tagView(hz); const card = hazardCard(hz, jobById('t2j')); return { photos: t.photos, addr: t.address, cardPhotos: !!card.querySelector('.attlist'), t1open: custWindowOpen(jobById('t1j')), t2open: custWindowOpen(jobById('t2j')) }; };
    const out = { t1: v('u_tech1'), t2: v('u_tech2') };
    jobById('t2j').supervisorId = 'u_tech1'; out.t1sup = v('u_tech1'); delete jobById('t2j').supervisorId;
    jobById('t1j').scheduledAt = new Date(Date.now() + 3600000).toISOString(); out.t1inside = v('u_tech1'); jobById('t1j').scheduledAt = new Date(Date.now() + 30 * 3600000).toISOString();
    out.office = v('u_dispatch');
    return out; });
  check(T('tagView: T1 (own job at the same site 30 h away) does NOT get the full address or photos from T2\'s open job'), !tv.t1.photos && !tv.t1.cardPhotos && tv.t1.addr === 'Shared Rd, London' && !tv.t1.t1open && tv.t1.t2open, tv.t1);
  check(T('tagView: T2 (the tag\'s own job, inside the window) sees it'), tv.t2.photos && /77 Shared Rd/.test(tv.t2.addr) && tv.t2.cardPhotos, tv.t2);
  check(T('tagView: T1 as the named supervisor of T2\'s job sees it'), tv.t1sup.photos && /77 Shared Rd/.test(tv.t1sup.addr), tv.t1sup);
  check(T('tagView: T1 once their own job on that appliance is inside the window sees it; office always'), tv.t1inside.photos && tv.office.photos, { a: tv.t1inside, o: tv.office });

  // ---------- streetCity ----------
  const cases = [['123 Main St, c/o Jane Doe, Toronto', 'Main St, Toronto'], ['12 Elm St, Basement, Guelph', 'Elm St, Guelph'], ['123 Jane St Leila Mansour Toronto', 'Jane St'],
    ['123 Main St, Attn: Jane Doe, Toronto, ON', 'Main St, Toronto'], ['123 Main St, C/O Jane Doe, Toronto', 'Main St, Toronto'], ['12 Elm St, Rear, Upper, Guelph, ON N1H 1A1', 'Elm St, Guelph'],
    ['27 Hyde Park Rd, London, ON, Canada', 'Hyde Park Rd, London'], ['123 Jane St Leila Mansour, Toronto', 'Jane St, Toronto'], ['12 St Clair Ave W, Toronto', 'St Clair Ave W, Toronto'],
    ['5 Gate St Leila Court Toronto', 'Gate St'], ['123 Broadway Leila Toronto', ''], ['27 Hyde Park Rd', 'Hyde Park Rd'], ['Smith Farm, Basement', ''],
    // P2 cases (the no-comma "22 King St W Toronto ON M5V 1A1" now fails closed: street only)
    ['Basement, 45 Elm St, Toronto, ON', 'Elm St, Toronto'], ['Smith Farm, 1234 Hwy 7, Uxbridge', 'Hwy 7, Uxbridge'] /* P4: route number kept */, ['R.R. 2, 455 Concession 3, Port Perry', 'Concession 3, Port Perry'] /* P4 */,
    ['Lot 12 Pine Rd, Barrie', 'Pine Rd, Barrie'], ['22 King St W Toronto ON M5V 1A1', 'King St W'], ['Apt 3 12 Oak Ave, Hamilton', 'Oak Ave, Hamilton'], ['#4 - 12 Oak Ave, Hamilton', 'Oak Ave, Hamilton'],
    ['27 Hyde Park Rd, London, ON N6H 3R9', 'Hyde Park Rd, London'], ['27 Hyde Park Rd, London, ON N6H3R9', 'Hyde Park Rd, London'], ['142 Wharncliffe Rd, Unit 4, London, ON N6J 2K1', 'Wharncliffe Rd, London'],
    ['Unit 5, 12 King St W, Toronto, ON', 'King St W, Toronto'], ['5-142 Main St, Ottawa, ON', 'Main St, Ottawa'], ['12 1st Ave, Hamilton, ON', '1st Ave, Hamilton'],
    ['88 Adelaide St N Apt 3, London, ON K1A 0B1', 'Adelaide St N, London'], ['Smith Farm, Uxbridge', 'Uxbridge'], ['Smith Farm', ''], ['Smith Farm 1234 Hwy 7 Uxbridge', ''],
    ['PO Box 12, Uxbridge, ON', 'Uxbridge'], ['Suite 200, 55 Bay St, Toronto', 'Bay St, Toronto'], ['12 1/2 Main St, Perth', 'Main St, Perth'], ['', ''],
    // P4 cases: "Ste" (Sainte) / Box / Lot only before a number; route numbers kept; nothing after the province / postal-code part
    ['12 Rue Ste-Catherine, Ste-Foy, QC', 'Rue Ste-Catherine, Ste-Foy'], ['10 Chemin Ste-Anne, Embrun, ON', 'Chemin Ste-Anne, Embrun'], ['22 Rue Ste. Anne, Ottawa', 'Rue Ste. Anne, Ottawa'],
    ['1 Lakeshore Rd, Lot 4, Ste-Anne-de-Prescott, ON', 'Lakeshore Rd, Ste-Anne-de-Prescott'], ['5 Main St, Stevensville, ON', 'Main St, Stevensville'], ['8 Main St, Boxgrove, ON', 'Main St, Boxgrove'],
    ['Box 12, 5 Main St, Boxgrove, ON', 'Main St, Boxgrove'], ['100 King St W, Ste 200, Toronto, ON', 'King St W, Toronto'], ['100 King St W Ste. #4, Toronto, ON', 'King St W, Toronto'],
    ['123 Main St W, Unit 4, London, ON N6A 1A1', 'Main St W, London'], ['45 rue Principale, Embrun', 'rue Principale, Embrun'], ['5 Queen St E, Sault Ste. Marie, ON', 'Queen St E, Sault Ste. Marie'],
    ['RR 1, 1234 Concession Rd 5, Port Hope, ON', 'Concession Rd 5, Port Hope'], ['1234 Highway 35, Peterborough, ON', 'Highway 35, Peterborough'], ['55 County Rd 2, Cobourg, ON', 'County Rd 2, Cobourg'],
    ['9 Regional Rd 57, Port Perry', 'Regional Rd 57, Port Perry'], ['300 Line 4, Oro-Medonte', 'Line 4, Oro-Medonte'], ['12 Sideroad 10, Caledon', 'Sideroad 10, Caledon'],
    ['1 Front St, Toronto, ON, Florence Smith', 'Front St, Toronto'], ['1 Front St, Toronto, M5J 2X2, Florence Smith', 'Front St, Toronto'], ['1 Front St, Toronto ON M5J 2X2, Florence Smith', 'Front St, Toronto'],
    ['12 Elm St, Jane Doe, Guelph, ON', 'Elm St, Guelph'], ['5 Main St, Unity, SK', 'Main St, Unity'],
    // P1 cases
    ['27 Hyde Park Rd, London, ON', 'Hyde Park Rd, London'], ['142 Wharncliffe Rd, Unit 4, London, ON N6J 2K1', 'Wharncliffe Rd, London'], ['310 Richmond St, London, ON', 'Richmond St, London'],
    // P5: a phone number after a route word is never kept (route numbers are 1-3 digits + an optional letter, not followed by another number)
    ['12 Elm St, Guelph, land line 5195551234', 'Elm St'], ['12 Elm St, Guelph, County Rd 4165551234', 'Elm St'], ['12 Elm St, Guelph, Line 519 555 1234', 'Elm St'],
    ['12 Main St Line 5195551234, Guelph', 'Main St, Guelph'], ['1 Hwy 401 5195551234, Guelph', 'Hwy, Guelph'],
    // P5: a street that starts with a route word keeps only the route word + number (the name after it is dropped)
    ['1234 Highway 35 Jane Doe, Peterborough, ON', 'Highway 35, Peterborough'], ['300 Line 4 John Smith, Oro-Medonte', 'Line 4, Oro-Medonte'], ['Lot 14 Conc 5 Jane Doe, Port Hope', 'Conc 5, Port Hope'],
    ['12 Sideroad 10 Bob Smith, Caledon', 'Sideroad 10, Caledon'], ['12 Hwy 7A Jane Doe, Uxbridge', 'Hwy 7A, Uxbridge'], ['1234 Highway 35 Jane Doe', 'Highway 35'],
    // P5 owner decision: no province / postal-code part and 2+ possible city parts = street only; one candidate keeps the city
    ['1 Front St, Toronto, Florence Smith', 'Front St'], ['12 Elm St, Jane Doe, Guelph', 'Elm St'], ['12 Elm St, Guelph, Jane Doe', 'Elm St'], ['123 Main St W, Unit 4, London', 'Main St W, London'],
    // P5: a "Canada" part stops the city search like a province
    ['12 Elm St, Guelph, Canada, Jane Doe', 'Elm St, Guelph'], ['12 Elm St, Guelph, Ontario, Canada, Jane Doe', 'Elm St, Guelph'], ['12 Elm St, Guelph, Jane Doe, Canada', 'Elm St']];
  const got = await p.evaluate(c => c.map(([a]) => streetCity(a)), cases);
  const bad = cases.map((c, i) => [c[0], got[i], c[1]]).filter(x => x[1] !== x[2]);
  check(T(`streetCity: ${cases.length} cases (c/o, attn, unit words, last usable part, no-comma fail closed, P1 + P2 cases)`), !bad.length, bad);
  check(T('streetCity: no result has "Jane", "Leila", "Doe", "Mansour", "Florence", "John", "Smith", "Bob", a digit group (except a 1-3 digit route number right after Hwy / Highway / Concession / Conc / Line / Sideroad / County Rd / Regional Rd; never 4+ digits) or a postal code'), got.every(g => !/Jane Doe|Leila|Mansour|Doe|Florence|John|Smith|Bob/.test(g.replace(/^Jane St/, '')) && !/\d{4,}/.test(g) && !/\b\d+\b/.test(g.replace(/\b(?:Hwy|Highway|Concession|Conc|Line|Sideroad|(?:County|Regional|Concession) Rd) \d{1,3}[A-Z]?\b/g, '')) && !/[A-Z]\d[A-Z]/i.test(g)), got);
  await as(p, 'u_tech1');
  const ah = await p.evaluate(() => custView(null, null, '123 Broadway Leila Toronto').address);
  check(T('custView: a no-comma address with no street suffix shows "Address hidden"'), ah === 'Address hidden', ah);

  // ---------- custViewOf: landlord with buildings A and B ----------
  const lv = await p.evaluate(async () => {
    const j5 = jobById('j5'), keep = j5 ? j5.technicianId : null; const c = customerById('c3');
    const v = eq => { CUST_OPEN_C = null; const x = custViewOf(c, undefined, eq); return { addr: x.address, open: x.open, call: x.canCall }; };
    const eqPage = async eq => { openEquipment(eq); await new Promise(r => setTimeout(r, 120)); const k = [...document.querySelectorAll('#main .kv > div')].find(d => d.querySelector('.k')?.textContent === 'Address'); return k?.querySelector('.v')?.textContent || null; };
    if (j5) j5.technicianId = 'u_tech2';           // no open job at building A for this technician
    const out = { b: v('eb'), cNoA: v('ec'), none: v(undefined), pageC: await eqPage('ec'), pageB: await eqPage('eb') };
    if (j5) j5.technicianId = keep; out.j5 = j5 ? { open: custWindowOpen(j5), tech: j5.technicianId, site: j5.siteAddress, caddr: c.address } : null;
    out.cWithA = v('ec'); out.pageCWithA = await eqPage('ec');
    S.view.equipmentId = null; CUST_OPEN_C = null; return out; });
  check(T('custViewOf: the appliance in building B shows B\'s full address (its own open job)'), lv.b.open && /500 Other Bldg Rd/.test(lv.b.addr), lv.b);
  check(T('custViewOf: another appliance of the landlord, no open job at the customer address: masked customer address, never building B, no call'), !lv.cNoA.open && lv.cNoA.addr === 'Richmond St, London' && !lv.cNoA.call && !lv.none.open && !/Other Bldg/.test(lv.none.addr), lv);
  check(T('equipment page Address row: masked customer address (not building B); building B\'s appliance shows B'), lv.pageC === 'Richmond St, London' && /500 Other Bldg Rd/.test(lv.pageB || ''), { c: lv.pageC, b: lv.pageB });
  check(T('custViewOf: with an open job at the customer\'s own address (seed JOB-1005), that address shows in full'), !lv.j5 || !lv.j5.open || (lv.cWithA.open && /310 Richmond St/.test(lv.cWithA.addr) && /310 Richmond St/.test(lv.pageCWithA || '')), lv.j5 ? { j5: lv.j5, v: lv.cWithA, page: lv.pageCWithA } : 'no seed j5');

  // ---------- myEquipment whitelist ----------
  const me2 = await p.evaluate(() => { if (!customerById('cz')) S.customers.push({ id: 'cz', name: 'Zed Nobody', address: '9 Zed St, London, ON' });
    if (!equipmentById('ez')) S.equipment.push({ id: 'ez', manufacturer: 'Zedco', model: 'Z-1', serial: 'Z1', type: 'Boiler', siteCustomerId: 'cz', qrStatus: 'not_active' }); setUser('u_tech1', true); const r0 = S.role, all = S.equipment.length, out = {};
    for (const k of ['owner', 'dispatcher', 'supervisor', 'accountant', 'solo', 'technician', 'apprentice', 'xyz']){ S.role = k; out[k] = myEquipment().length; } S.role = r0; out.all = all; return out; });
  check(T('myEquipment: office roles and Solo see all equipment; technician and unknown roles only their customers\''), ['owner', 'dispatcher', 'supervisor', 'accountant', 'solo'].every(k => me2[k] === me2.all) && ['technician', 'apprentice', 'xyz'].every(k => me2[k] < me2.all && me2[k] <= me2.technician), me2);

  // ---------- seed data ----------
  const seed = await p.evaluate(() => ['c1', 'c3'].map(id => { const c = customerById(id); return { id, notes: c.notes || '', access: c.accessNotes || '' }; }));
  check(T('seed: "Side door. Dog in backyard." and "Mechanical room key at front desk." are access notes, not internal notes'), seed[0].access === 'Side door. Dog in backyard.' && !seed[0].notes && seed[1].access === 'Mechanical room key at front desk.' && !seed[1].notes, seed);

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
