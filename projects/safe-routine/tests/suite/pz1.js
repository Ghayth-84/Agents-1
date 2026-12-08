// pz1: Pause / Resume / Forward a job (ROADMAP "Pause / Resume a job", build choices Dec 2026). Phone (390x844) + desktop (1280x800).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const png = n => ({ name: n, mimeType: 'image/png', buffer: PNG });
const DAY = 864e5;
// PZ2: unsentOn is one entry per person + device ({"<user>__<dev>": {...}}); an older single record is read as one entry.
const uns = u => !u ? [] : (typeof u.by === 'string' ? [u] : Object.values(u));

const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 200) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 250); };
const reload = p => safe(p, async () => { await loadAll(); render(); });
const jobDoc = (p, id) => safe(p, async i => { const s = await db.doc('jobs/' + i).get(); return s.exists ? s.data() : null; }, id);
const events = (p, id) => safe(p, async i => (await db.collection('jobs/' + i + '/events').get()).docs.map(d => Object.assign({ id: d.id }, d.data())), id);
const notifs = p => safe(p, async () => (await db.collection('notifications').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));
const upd = (p, id, data) => safe(p, async ([i, d]) => { await db.doc('jobs/' + i).update(d); await loadAll(); render(); }, [id, data]);
const toasts = p => safe(p, () => [...document.querySelectorAll('.toast, [class*=toast]')].map(t => t.textContent.trim()).filter(Boolean).join(' | '));
const clearToasts = p => safe(p, () => document.querySelectorAll('.toast').forEach(t => t.remove()));
const open = async (p, id, tab) => { await safe(p, ([i, t]) => openJob(i, t), [id, tab || 'overview']); await W(p, 500); };
const noHScroll = p => safe(p, () => { const m = document.querySelector('#overlays .modal') || document.querySelector('#overlays form'); return { ok: document.documentElement.scrollWidth <= document.documentElement.clientWidth && (!m || m.scrollWidth <= m.clientWidth + 1), docW: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, mW: m ? m.scrollWidth : 0, mCw: m ? m.clientWidth : 0 }; });
const small = (p, sel) => safe(p, s => [...document.querySelectorAll(s)].filter(x => x.getClientRects().length && x.getBoundingClientRect().height < 44).map(x => x.textContent.trim().slice(0, 30)), sel);
// Pause through the form. site: safe | off | redtag | unsafe
async function pauseUI(p, reason, note, site, other) {
  await p.click('[data-pause]'); await W(p, 300);
  if (reason) await p.check(`#overlays input[name=pr][value=${reason}]`);
  if (other) await p.fill('#overlays input[name=po]', other);
  if (note) await p.fill('#overlays textarea[name=pn]', note);
  if (site) await p.check(`#overlays input[name=ps][value=${site}]`);
  await p.click('#overlays [data-pzsave]'); await W(p, 1200);
}
const mkTech3 = (p, lic) => safe(p, async l => {
  await db.doc('users/u_tech3').set({ name: 'Mia Grant', role: 'technician', trade: 'hvac', gasLicence: l, tssaCertNumber: 'TEST-000199', address: '1 Test Rd, London, ON', credentials: [{ name: 'G2 Gas Technician', number: 'TEST-000199', expires: new Date(Date.now() + 400 * 864e5).toISOString() }], active: true });
  const t = (await db.doc('teams/t_north').get()).data(); if (!t.memberIds.includes('u_tech3')) await db.doc('teams/t_north').update({ memberIds: t.memberIds.concat('u_tech3') });
  await loadAll(); render(); }, lic);

const tolerant = () => {}; // repo copy: the old 'run against HEAD' mode (PZ_H) was removed; this is a no-op.
(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const errsAll = [];
    // ======================= A. Pause, office view, window rules, Resume =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {})); tolerant(p);
      await as(p, 'u_tech1'); await open(p, 'j2');
      const btn = await safe(p, () => ({ pause: !!document.querySelector('[data-pause]'), fwd: !!document.querySelector('[data-forward]'), adv: [...document.querySelectorAll('.jobbar .btn')].map(x => x.textContent.trim()) }));
      const sm1 = await small(p, '[data-pause],[data-forward]');
      check(vn + ' A1 assigned technician sees "Pause job" on an active job (44 px); no Forward until it is paused (PZ2 owner choice)', btn.pause === true && btn.fwd === false && Array.isArray(sm1) && !sm1.length, { btn, sm1 });
      // form: required fields
      await p.click('[data-pause]'); await W(p, 300);
      const lay = await noHScroll(p); const smF = await small(p, '#overlays form.pzform .check, #overlays [data-pzsave]');
      check(vn + ' A2 pause form: no horizontal scroll, every choice >= 44 px; reasons and site states as in ROADMAP', lay.ok && Array.isArray(smF) && !smF.length && (await safe(p, () => [...document.querySelectorAll('#overlays input[name=pr]')].map(x => x.closest('label').textContent.trim()).join('|') + '/' + [...document.querySelectorAll('#overlays input[name=ps]')].map(x => x.closest('label').textContent.trim()).join('|'))) === 'End of day|Parts needed|Customer asked|Other/Safe and running|Appliance off|Red tag|Left unsafe', { lay, smF });
      await p.click('#overlays [data-pzsave]'); await W(p, 400);
      const t0 = await toasts(p); const d0 = await jobDoc(p, 'j2');
      check(vn + ' A3 pause refused without a reason (nothing saved)', /Choose why the job is paused/.test(t0) && !d0.paused, t0);
      await p.check('#overlays input[name=pr][value=other]'); await p.click('#overlays [data-pzsave]'); await W(p, 300);
      const t0b = await toasts(p);
      await p.fill('#overlays input[name=po]', 'Waiting for the landlord'); await p.click('#overlays [data-pzsave]'); await W(p, 300);
      const t0c = await toasts(p);
      await p.fill('#overlays textarea[name=pn]', 'Line set in. Vacuum next.'); await p.click('#overlays [data-pzsave]'); await W(p, 300);
      const t0d = await toasts(p);
      check(vn + ' A4 pause refused without the "other" text, the handover note, the site state', /Write why the job is paused/.test(t0b) && /short handover note/.test(t0c) && /state the site is left in/.test(t0d) && !(await jobDoc(p, 'j2')).paused, { t0b, t0c, t0d });
      await safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
      // pause from the Notes tab (Resume must come back there)
      await open(p, 'j2', 'notes'); await clearToasts(p);
      await pauseUI(p, 'parts', 'Line set in. Vacuum next. Need 25A breaker.', 'safe');
      const d1 = await jobDoc(p, 'j2'); const ev1 = await events(p, 'j2');
      const pev = ev1.find(e => e.type === 'paused');
      check(vn + ' A5 Pause saved: status unchanged ("working"), same technician, paused {reason, note, site, schedAt, tab, at, by}', d1.status === 'working' && d1.technicianId === 'u_tech1' && d1.paused && d1.paused.reason === 'parts' && d1.paused.site === 'safe' && d1.paused.note === 'Line set in. Vacuum next. Need 25A breaker.' && d1.paused.tab === 'notes' && d1.paused.byId === 'u_tech1' && !!d1.paused.at && d1.paused.schedAt === d1.scheduledAt, d1.paused);
      check(vn + ' A6 timeline: a "paused" line with its time (eventAt, D6) and reason / state / handover', !!pev && !!pev.eventAt && /Paused \(Working\) — Parts needed · left: Safe and running · handover: Line set in/.test(pev.note), pev);
      // job page while paused
      await open(p, 'j2');
      const pg = await safe(p, () => { const w = document.querySelector('.jobwrap'); const box = w.querySelector('[data-pausebox]'); const head = w.querySelector('.jobhead');
        return { box: box ? box.textContent : '', first: !!box && box.previousElementSibling === head, pill: !!head.querySelector('[data-paused]'), resume: !!w.querySelector('[data-resume]'), adv: [...w.querySelectorAll('.jobbar .btn')].map(x => x.textContent.trim()), pause: !!w.querySelector('[data-pause]'), steps: w.querySelector('.steps .s.cur')?.textContent || '' }; });
      check(vn + ' A7 paused job page: handover box shown FIRST (note + "left in this state"), Paused pill, Resume button, no status step button, no Pause button, step bar still at Working', pg.first && /Paused · Parts needed/.test(pg.box) && /Left in this state: Safe and running/.test(pg.box) && /Handover note: Line set in/.test(pg.box) && pg.pill && pg.resume && !pg.adv.some(x => /Submit for review/.test(x)) && !pg.pause && pg.steps === 'Working', pg);
      const lay2 = await noHScroll(p); const smR = await small(p, '[data-resume]');
      check(vn + ' A8 paused job page: no horizontal scroll; Resume >= 44 px', lay2.ok && pg.resume && Array.isArray(smR) && !smR.length, { lay2, smR });
      // the status step can't be forced while paused
      await clearToasts(p); await safe(p, () => advanceJob(jobById('j2'))); await W(p, 600);
      const ta = await toasts(p); const d1b = await jobDoc(p, 'j2');
      check(vn + ' A9 status step refused while paused ("Resume" first); live bar does not show a paused job', /paused — tap “Resume” first/.test(ta) && d1b.status === 'working' && (await safe(p, () => activeJob() === null)), ta);
      // technician lists
      await safe(p, () => { S.ui.jobsF = 'today'; go('jobs'); }); await W(p, 300);
      const tl = await safe(p, () => [...document.querySelectorAll('#list .jrow')].filter(r => /JOB-1002/.test(r.textContent)).map(r => !!r.querySelector('[data-paused]')));
      await safe(p, () => { S.ui.jobsF = 'open'; render(); }); await W(p, 200);
      const ol = await safe(p, () => [...document.querySelectorAll('#list .jrow')].filter(r => /JOB-1002/.test(r.textContent)).map(r => !!r.querySelector('[data-paused]')));
      check(vn + ' A10 My jobs: the paused job is in "Today" and "Open" with the Paused pill', tl.length === 1 && tl[0] && ol.length === 1 && ol[0], { tl, ol });
      const pal = await safe(p, () => { openPalette(); const i = document.querySelector('#palIn'); i.value = 'JOB-1002'; i.dispatchEvent(new Event('input')); const t = document.querySelector('#palRes').textContent; closeOverlay(); return t; });
      check(vn + ' A11 search palette shows "Working · Paused"', /Working · Paused/.test(pal), pal);
      check(vn + ' A12 technician has no "Paused" office list in the menu', !(await safe(p, () => navFor(S.role).some(x => x[0] === 'paused'))));
      // ---- office ----
      for (const u of ['u_super', 'u_owner', 'u_dispatch']) {
        await as(p, u);
        const nav = await safe(p, () => ({ has: navFor(S.role).some(x => x[0] === 'paused'), n: navCount('paused'), first4: navFor(S.role).slice(0, 4).map(x => x[0]).join(',') }));
        await safe(p, () => go('paused')); await W(p, 300);
        const pl = await safe(p, () => [...document.querySelectorAll('[data-pz]')].map(r => r.textContent.replace(/\s+/g, ' ').trim()));
        check(vn + ` A13 ${u}: "Paused" list in the menu (count 1, phone bar unchanged) with reason, days paused and who has it`, nav.has && nav.n === 1 && !/paused/.test(nav.first4) && pl.length === 1 && /JOB-1002 · Jordan Cole/.test(pl[0]) && /Parts needed/.test(pl[0]) && /^0\s*days/.test(pl[0]) && /left: Safe and running/.test(pl[0]), { nav, pl });
      }
      const lay3 = await noHScroll(p); const smP = await small(p, '[data-pz]');
      check(vn + ' A14 Paused list: no horizontal scroll, rows >= 44 px', lay3.ok && (await safe(p, () => document.querySelectorAll('[data-pz]').length)) === 1 && Array.isArray(smP) && !smP.length, { lay3, smP });
      await as(p, 'u_super');
      await safe(p, () => { S.ui.boardMode = 'board'; go('schedule'); }); await W(p, 300);
      const bd = await safe(p, () => [...document.querySelectorAll('.board .jobcard')].filter(c => /JOB-1002/.test(c.textContent)).map(c => ({ pill: !!c.querySelector('[data-paused]'), col: c.closest('.col').querySelector('.colh span').textContent })));
      await safe(p, () => { S.ui.boardMode = 'list'; render(); }); await W(p, 200);
      const tb = await safe(p, () => [...document.querySelectorAll('table tr')].filter(r => /JOB-1002/.test(r.textContent)).map(r => !!r.querySelector('[data-paused]')));
      await safe(p, () => go('dashboard')); await W(p, 200);
      const hero = await safe(p, () => document.querySelector('.homehero').textContent);
      check(vn + ' A15 office: Dispatch board (Working column) and list show the Paused pill; Home line counts "1 paused"', bd.length === 1 && bd[0].pill && bd[0].col === 'Working' && tb.length === 1 && tb[0] && /1 paused/.test(hero), { bd, tb, hero });
      // ---- window rules for the paused technician ----
      await as(p, 'u_tech1');
      const w0 = await safe(p, () => { const j = jobById('j2'); return { open: custWindowOpen(j), addr: custView(j).address }; });
      const now = Date.now(), yest = new Date(now - DAY); yest.setHours(10, 0, 0, 0);
      const d2 = await jobDoc(p, 'j2');
      await upd(p, 'j2', { paused: Object.assign({}, d2.paused, { at: yest.toISOString() }) });
      const w1 = await safe(p, () => { const j = jobById('j2'); return { open: custWindowOpen(j), addr: custView(j).address }; });
      const twoAgo = new Date(now - 2 * DAY); twoAgo.setHours(23, 30, 0, 0);
      await upd(p, 'j2', { paused: Object.assign({}, d2.paused, { at: twoAgo.toISOString() }) });
      const w2 = await safe(p, () => { const j = jobById('j2'); const v = custView(j); return { open: custWindowOpen(j), addr: v.address, why: v.why, call: v.canCall, nav: v.canNav }; });
      await open(p, 'j2');
      const w2p = await safe(p, () => ({ why: document.querySelector('[data-custwhy]')?.textContent || '', call: !!document.querySelector('[data-call]') }));
      check(vn + ' A16 window: paused now → address open; paused yesterday → open until the end of today; paused 2 days ago → hidden (street + city, no Call), with the paused reason', w0.open && /27 Hyde Park Rd/.test(w0.addr) && w1.open && /27 Hyde Park Rd/.test(w1.addr) && !w2.open && !/27 /.test(w2.addr) && !w2.call && !w2.nav && /Job paused/.test(w2.why) && /Job paused/.test(w2p.why) && !w2p.call, { w0, w1, w2, w2p });
      // an office visit time → the normal 24 h rule
      await upd(p, 'j2', { scheduledAt: new Date(now + 2 * 3600e3).toISOString() });
      const w3 = await safe(p, () => custWindowOpen(jobById('j2')));
      await upd(p, 'j2', { scheduledAt: new Date(now + 3 * DAY).toISOString() });
      const w4 = await safe(p, () => { const v = custView(jobById('j2')); return { open: custWindowOpen(jobById('j2')), why: v.why }; });
      // a pause time far ahead of this phone's clock: hidden (fails closed)
      await upd(p, 'j2', { scheduledAt: d2.scheduledAt, paused: Object.assign({}, d2.paused, { at: new Date(now + 3 * 3600e3).toISOString() }) });
      const w5 = await safe(p, () => custWindowOpen(jobById('j2')));
      check(vn + ' A17 window: new visit time from the office → normal 24 h rule (in 2 h: open; in 3 days: hidden); pause time 3 h ahead of the clock: hidden', w3 === true && w4.open === false && /new visit time/.test(w4.why) && w5 === false, { w3, w4, w5 });
      // office always sees the full address
      await as(p, 'u_super');
      const w6 = await safe(p, () => custView(jobById('j2')).address);
      check(vn + ' A18 office still sees the full address of a hidden paused job (custFullRole unchanged)', /27 Hyde Park Rd/.test(w6), w6);
      // ---- Resume ----
      await as(p, 'u_tech1');
      await upd(p, 'j2', { paused: Object.assign({}, d2.paused, { at: yest.toISOString() }) });
      await open(p, 'j2'); await clearToasts(p);
      await p.click('[data-resume]'); await W(p, 1000);
      const d3 = await jobDoc(p, 'j2'); const ev3 = await events(p, 'j2'); const rev = ev3.find(e => e.type === 'resumed');
      const rv = await safe(p, () => ({ tab: S.view.jobTab, jobId: S.view.jobId, last: !!document.querySelector('[data-lastpause]'), adv: [...document.querySelectorAll('.jobbar .btn')].map(x => x.textContent.trim()), live: activeJob()?.id || null }));
      check(vn + ' A19 Resume: paused cleared, lastPause kept with resumedAt; status still Working; opens on the tab where it was paused (Notes)', d3.paused === null && d3.lastPause && d3.lastPause.resumedAt && d3.lastPause.note === d2.paused.note && d3.status === 'working' && rv.jobId === 'j2' && rv.tab === 'notes', { d3: { p: d3.paused, s: d3.status }, rv });
      check(vn + ' A20 timeline: "resumed" line with BOTH times (paused at, resumed at) and the gap', !!rev && !!rev.pausedAt && !!rev.eventAt && /paused .* resumed .*\(\d+ h\)/.test(rev.note), rev);
      await safe(p, () => { S.view.jobTab = 'overview'; render(); }); await W(p, 200);
      const rv2 = await safe(p, () => ({ last: document.querySelector('[data-lastpause]')?.textContent || '', adv: [...document.querySelectorAll('.jobbar .btn')].map(x => x.textContent.trim()), pause: !!document.querySelector('[data-pause]') }));
      check(vn + ' A21 after Resume: Overview shows the last handover note; "Submit for review" and "Pause job" are back; live bar shows the job again', /Handover note: Line set in/.test(rv2.last) && rv2.adv.some(x => /Submit for review/.test(x)) && rv2.pause && rv.live === 'j2', rv2);
      await as(p, 'u_super');
      await safe(p, () => go('paused')); await W(p, 300);
      const a22 = await safe(p, () => ({ nav: navFor(S.role).some(x => x[0] === 'paused'), n: navCount('paused'), empty: /No paused jobs/.test(document.querySelector('#main').textContent) }));
      check(vn + ' A22 office: Paused list empty after Resume', a22.nav && a22.n === 0 && a22.empty, a22);
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= B. Red tag / Left unsafe through the existing safety forms; R12 =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {})); tolerant(p);
      await as(p, 'u_tech1'); await open(p, 'j2');
      const n0 = (await notifs(p)).length;
      await pauseUI(p, 'end_of_day', 'Unit leaking at the coil. Shut it down.', 'unsafe');
      const rtOpen = await safe(p, () => !!document.querySelector('#overlays form.rtpage'));
      const ns = await notifs(p); const lu = ns.filter(n => /^leftunsafe_j2_/.test(n.id));
      check(vn + ' B1 "Left unsafe" via Pause: the existing D12 SAFETY notice ("Left unsafe", level safety, fixed id leftunsafe_<job>_<time>) is sent, and the red tag page opens', rtOpen && lu.length >= 1 && lu.every(n => n.level === 'safety' && /SAFETY: JOB-1002 was recorded "Left unsafe" by Jordan Cole \(job paused\)/.test(n.message)) && !lu.some(n => /Hyde|Mansour/.test(n.message)), { rtOpen, lu: lu.map(n => [n.id, n.level, n.message]) });
      // save the red tag from that page: IMMEDIATE yes, saved INCOMPLETE (steps 1-3 missing) → its own notice
      await p.setInputFiles('#overlays [data-barF] label[data-k=photo] input', [png('front.png')]); await W(p, 200);
      await p.click('#overlays [data-qlvl] [data-v=immediate]');
      await p.click('#overlays [data-qatt] [data-v=not_attached]'); await p.selectOption('#overlays select[name=q_noTagReason]', 'refused_entry');
      await p.click('#overlays [data-review]'); await W(p, 300);
      await p.click('#overlays [data-mfc]:not([hidden]) button:visible >> text=/Save as incomplete|I confirm/'); await p.waitForFunction(() => !document.querySelector('#overlays form.rtpage'), null, { timeout: 8000 }).catch(() => {}); await W(p, 800);
      const ns2 = await notifs(p); const rtn = ns2.filter(n => /^Red tag on JOB-1002/.test(n.message || ''));
      check(vn + ' B2 the red tag saved from the Pause flow sends its existing managers\' notice (IMMEDIATE level)', rtn.length >= 1 && rtn.some(n => n.level === 'immediate'), rtn.map(n => [n.level, n.message]));
      // R12: resume, then the close is still blocked
      await reload(p); await open(p, 'j2');
      await p.click('[data-resume]'); await W(p, 900);
      await clearToasts(p); await safe(p, () => advanceJob(jobById('j2'))); await W(p, 800);
      const ts1 = await toasts(p); const d1 = await jobDoc(p, 'j2');
      await upd(p, 'j2', { status: 'completion_review' });
      await as(p, 'u_owner'); await open(p, 'j2'); await clearToasts(p);
      await safe(p, () => approveJob(jobById('j2'))); await W(p, 1500);
      const ts2 = await toasts(p); const d2 = await jobDoc(p, 'j2');
      check(vn + ' B3 R12 unchanged: after Resume, submit is refused and the owner can\'t close while the IMMEDIATE red tag lacks steps 1–3', /Before submitting, add/.test(ts1) && d1.status === 'working' && /Can't close — safety items can't be skipped/.test(ts2) && d2.status === 'completion_review', { ts1: ts1.slice(0, 200), ts2: ts2.slice(0, 300), s: d2.status });
      // "Red tag" state on another job opens the red tag page; an existing open tag is noted instead
      await upd(p, 'j2', { status: 'working' }); await as(p, 'u_tech1'); await open(p, 'j2'); await clearToasts(p);
      await pauseUI(p, 'customer', 'Customer asked to stop.', 'redtag');
      const rt2 = await safe(p, () => !!document.querySelector('#overlays form.rtpage')); const t2 = await toasts(p);
      check(vn + ' B4 "Red tag" state with an open red tag already on the job: no second red tag page, told it is recorded', !rt2 && /already recorded/.test(t2), { rt2, t2 });
      await safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
      // PZ2 (owner company rule): a G3 decides nothing — Pause is shown disabled with the reason; the job's supervisor (G2)
      // pauses it instead, and "Left unsafe" then opens the red tag page (G2) + the D12 SAFETY notice.
      await upd(p, 'j4', { status: 'working' });
      await as(p, 'u_appr'); await open(p, 'j4');
      const g3b = await safe(p, () => { const b = document.querySelector('[data-pause]'); return { dis: !!b && b.disabled, why: document.querySelector('[data-pzg3why]')?.textContent || '' }; });
      await as(p, 'u_super'); await open(p, 'j4');
      await pauseUI(p, 'parts', 'Waiting for a valve.', 'unsafe');
      const g3 = await safe(p, () => ({ rt: !!document.querySelector('#overlays form.rtpage') }));
      const lu4 = (await notifs(p)).filter(n => /^leftunsafe_j4_/.test(n.id));
      check(vn + ' B5 G3 on a gas job: Pause disabled ("A G2 or higher must decide this"); the supervisor pauses it: "Left unsafe" → red tag page + the D12 SAFETY notice', g3b.dis && /A G2 or higher \(your supervisor Priya Nandan, or a licensed office person\) must decide this/.test(g3b.why) && g3.rt && lu4.length >= 1, { g3b, g3, lu4: lu4.length });
      await safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
      // non-gas job (plumbing) for a G2: no "Left unsafe" choice (red tag stays possible, R37)
      await upd(p, 'j10', { status: 'working' }); await as(p, 'u_tech1'); await open(p, 'j10');
      await p.click('[data-pause]'); await W(p, 300);
      const ng = await safe(p, () => [...document.querySelectorAll('#overlays input[name=ps]')].map(x => x.value).join(','));
      check(vn + ' B6 non-gas job: site states without "Left unsafe" (needs gas rules, as in the cancel form); "Red tag" stays for a G2 (R37)', ng === 'safe,off,redtag', ng);
      await safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= C. Forward (licence check, notices, privacy) + unsent work =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {})); tolerant(p);
      await as(p, 'u_tech1'); await open(p, 'j2');
      // unsent work on this phone: a red tag kept on the phone for JOB-1002
      await safe(p, () => rtKeepDraft({ jobId: 'j2', at: now(), r: { description: 'kept' }, items: [] }));
      await p.click('[data-pause]'); await W(p, 300);
      const uf = await safe(p, () => document.querySelector('#overlays [data-unsentform]')?.dataset.unsentform + '|' + document.querySelector('#overlays [data-unsentform]')?.textContent);
      await safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
      await clearToasts(p);
      await pauseUI(p, 'end_of_day', 'Back tomorrow 8 am.', 'off');
      const d1 = await jobDoc(p, 'j2'); const t1 = await toasts(p);
      check(vn + ' C1 unsent work: the form says what is not sent; Pause still works (never blocked) and the job records "work on Jordan Cole\'s phone"', /^1\|/.test(uf) && /red tag kept on the phone/.test(uf) && !!d1.paused && uns(d1.unsentOn).length === 1 && uns(d1.unsentOn)[0].by === 'Jordan Cole' && uns(d1.unsentOn)[0].byId === 'u_tech1' && uns(d1.unsentOn)[0].what.some(x => /red tag kept/.test(x)) && /Not sent yet/.test(t1), { uf, u: d1.unsentOn, t1 });
      await open(p, 'j2');
      const ub0 = await safe(p, () => document.querySelector('[data-unsent]')?.textContent || '');
      await as(p, 'u_super'); await open(p, 'j2');
      const ub1 = await safe(p, () => document.querySelector('[data-unsent]')?.textContent || '');
      await safe(p, () => go('paused')); await W(p, 200);
      const ub2 = await safe(p, () => !!document.querySelector('[data-pzunsent]'));
      check(vn + ' C2 banner: the technician sees "still on this phone"; the office sees "Some work is still on Jordan Cole\'s phone, not sent yet" (job page + Paused list)', /still on this phone/.test(ub0) && /Some work is still on Jordan Cole's phone, not sent yet/.test(ub1) && ub2, { ub0, ub1, ub2 });
      // ---- Forward ----
      await as(p, 'u_tech1'); await open(p, 'j2');
      await p.click('[data-forward]'); await W(p, 300);
      const fl = await safe(p, () => [...document.querySelectorAll('#overlays [data-fwd]')].map(l => ({ id: l.dataset.fwd, dis: l.querySelector('input').disabled, why: l.querySelector('[data-why]')?.textContent || '' })));
      const lay = await noHScroll(p); const smFw = await small(p, '#overlays form.pzform .check, #overlays [data-fwdsave]');
      check(vn + ' C3b forward form: choices and Forward button >= 44 px', fl.length >= 3 && Array.isArray(smFw) && !smFw.length, smFw);
      check(vn + ' C3 forward list: colleagues only (not me); every one whose licence does not fit is greyed with the reason (G3 helper → supervisor needed; no gas licence → R29)', fl.length >= 3 && !fl.some(x => x.id === 'u_tech1') && fl.every(x => x.dis) && /Supervisor needed|G3/.test(fl.find(x => x.id === 'u_appr')?.why || '') && /No licence/.test(fl.find(x => x.id === 'u_handy')?.why || '') && lay.ok, { fl, lay });
      await p.click('#overlays [data-fwdsave]'); await W(p, 300);
      check(vn + ' C4 forward refused with nobody chosen', /Choose the colleague/.test(await toasts(p)) && (await jobDoc(p, 'j2')).technicianId === 'u_tech1');
      await safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
      // a G2 colleague: allowed; the licence is lowered before saving → refused at save time with the reason
      await mkTech3(p, 'G2'); await open(p, 'j2');
      await p.click('[data-forward]'); await W(p, 300);
      const ok3 = await safe(p, () => { const l = document.querySelector('#overlays [data-fwd=u_tech3]'); return l && !l.querySelector('input').disabled; });
      await p.check('#overlays input[name=ft][value=u_tech3]'); await p.fill('#overlays textarea[name=fn]', 'Mia can finish the vacuum.');
      await safe(p, async () => { await db.doc('users/u_tech3').update({ gasLicence: 'none' }); });
      await clearToasts(p); await p.click('#overlays [data-fwdsave]'); await W(p, 1500);
      const tr = await toasts(p); const d2 = await jobDoc(p, 'j2');
      check(vn + ' C5 a colleague with a fitting licence can be chosen; if the licence no longer fits at save time the Forward is refused with the reason (nothing changed)', ok3 && /Not forwarded — No licence: Mia Grant/.test(tr) && d2.technicianId === 'u_tech1', { ok3, tr });
      await safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
      await safe(p, async () => { await db.doc('users/u_tech3').update({ gasLicence: 'G2' }); await loadAll(); render(); });
      const nBefore = (await notifs(p)).map(n => n.id);
      await open(p, 'j2'); await p.click('[data-forward]'); await W(p, 300);
      await p.check('#overlays input[name=ft][value=u_tech3]'); await p.fill('#overlays textarea[name=fn]', 'Mia can finish the vacuum.');
      await clearToasts(p); await p.click('#overlays [data-fwdsave]'); await W(p, 1800);
      const d3 = await jobDoc(p, 'j2'); const ev3 = await events(p, 'j2'); const fev = ev3.find(e => e.type === 'forwarded');
      const nn = (await notifs(p)).filter(n => !nBefore.includes(n.id));
      check(vn + ' C6 Forward saved: new technician, still paused (hand-over time set), visit time kept, forwarded {by, to, note}', d3.technicianId === 'u_tech3' && !!d3.paused && !!d3.paused.handAt && d3.scheduledAt === d1.scheduledAt && d3.forwarded && d3.forwarded.toId === 'u_tech3' && d3.forwarded.note === 'Mia can finish the vacuum.' && d3.status === 'working', { t: d3.technicianId, p: d3.paused, f: d3.forwarded });
      check(vn + ' C7 timeline "forwarded" line; notices: office "JOB-1002 forwarded by Jordan Cole to Mia Grant." and to Mia (no customer details, no typed note)', !!fev && /Forwarded by Jordan Cole to Mia Grant \(paused\)/.test(fev.note) && nn.some(n => n.toRole === 'office' && /^JOB-1002 forwarded by Jordan Cole to Mia Grant\./.test(n.message)) && nn.some(n => n.toUser === 'u_tech3' && /forwarded JOB-1002 to you/.test(n.message)) && !nn.some(n => /Hyde|Mansour|vacuum/.test(n.message)), { fev: fev && fev.note, nn: nn.map(n => [n.toRole || n.toUser, n.message]) });
      // old technician: access gone at once
      const old = await safe(p, () => { const j = jobById('j2'); return { vis: visibleJobs().some(x => x.id === 'j2'), open: custOpenJobs().some(x => x.id === 'j2'), page: document.querySelector('#main').textContent.slice(0, 200), view: S.view.jobId }; });
      await open(p, 'j2');
      const oldPage = await safe(p, () => document.querySelector('#main').textContent);
      const tagOld = await safe(p, () => { const h = S.hazards.find(x => x.jobId === 'j2'); return h ? tagView(h).open : null; });
      check(vn + ' C8 old technician loses access at once (job not in their lists, page says "assigned to another technician", address windows closed)', !old.vis && !old.open && old.view === null && /assigned to another technician/.test(oldPage), { old, tagOld });
      // office notices
      for (const u of ['u_super', 'u_dispatch', 'u_owner']) { await as(p, u); const m = await safe(p, () => myNotifs().some(n => /JOB-1002 forwarded by Jordan Cole to Mia Grant/.test(n.message))); check(vn + ` C9 ${u} gets the office notice`, m); }
      await as(p, 'u_appr'); check(vn + ' C10 another technician does not get the office notice', !(await safe(p, () => myNotifs().some(n => /forwarded by/.test(n.message)))));
      // new technician
      await as(p, 'u_tech3');
      const nw = await safe(p, () => { const j = jobById('j2'); const v = custView(j); return { vis: visibleJobs().some(x => x.id === 'j2'), open: v.open, addr: v.address, note: myNotifs().some(n => /forwarded JOB-1002 to you/.test(n.message)) }; });
      await open(p, 'j2');
      const nwp = await safe(p, () => ({ fwd: document.querySelector('[data-fwdbox]')?.textContent || '', pz: !!document.querySelector('[data-pausebox]'), un: document.querySelector('[data-unsent]')?.textContent || '', resume: !!document.querySelector('[data-resume]') }));
      check(vn + ' C11 new technician: the job is theirs, address open (paused rule from the hand-over), notice received; sees the handover, who forwarded it, and "work still on Jordan Cole\'s phone"; can Resume', nw.vis && nw.open && /27 Hyde Park Rd/.test(nw.addr) && nw.note && /Forwarded by Jordan Cole to Mia Grant/.test(nwp.fwd) && /Mia can finish/.test(nwp.fwd) && nwp.pz && /Some work is still on Jordan Cole's phone/.test(nwp.un) && nwp.resume, { nw, nwp });
      // the old phone sends its work → the mark is cleared by that phone (pzTick)
      await as(p, 'u_tech1');
      await safe(p, () => { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('sr_rtdraft_')) localStorage.removeItem(k); } });
      await safe(p, () => pzTick()); await W(p, 800);
      const d4 = await jobDoc(p, 'j2'); const ev4 = await events(p, 'j2');
      check(vn + ' C12 once nothing is left on the old phone, it clears the mark ("until it arrives") and logs it', d4.unsentOn === null && ev4.some(e => /No unsent work is left on Jordan Cole's phone/.test(e.note || '')), { u: d4.unsentOn });
      await as(p, 'u_tech3'); await open(p, 'j2');
      check(vn + ' C13 new technician: banner gone (it was shown before)', /Some work is still on/.test(nwp.un || '') && (await safe(p, () => S.view.jobId === 'j2' && !!document.querySelector('[data-pausebox]') && !document.querySelector('[data-unsent]'))) === true);
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= D. Solo, > 3 days notice, office reassign of a paused job =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {})); tolerant(p);
      await safe(p, async () => { await db.doc('jobs/js1').set({ refNumber: 'JOB-1091', customerId: 'c1', siteAddress: '142 Wharncliffe Rd, London, ON', scheduledAt: new Date().toISOString(), createdAt: new Date().toISOString(), technicianId: 'u_solo', priority: 'normal', requiredTrade: 'hvac', jobType: 'repair', status: 'working', leakTest: { status: 'not_set' } }); await loadAll(); });
      await as(p, 'u_solo'); await open(p, 'js1');
      const so = await safe(p, () => ({ pause: !!document.querySelector('[data-pause]'), fwd: !!document.querySelector('[data-forward]'), can: canForward(jobById('js1')) }));
      check(vn + ' D1 Solo: Pause yes, Forward no', so.pause && !so.fwd && !so.can, so);
      await pauseUI(p, 'end_of_day', 'Tomorrow.', 'safe');
      const sd = await jobDoc(p, 'js1');
      const sf = await safe(p, () => ({ fin: soloCanFinish(jobById('js1')), btns: [...document.querySelectorAll('.jobbar .btn')].map(x => x.textContent.trim()) }));
      check(vn + ' D2 Solo pause saved; "Finish & close" hidden until Resume', !!sd.paused && !sf.fin && !sf.btns.some(x => /Finish/.test(x)) && sf.btns.some(x => /Resume/.test(x)), sf);
      await p.click('[data-resume]'); await W(p, 800);
      check(vn + ' D3 Solo resume → "Finish & close" back', !!sd.paused && (await safe(p, () => soloCanFinish(jobById('js1')) && sub('js1').events.some(e => e.type === 'resumed'))) === true);
      // unsent TYPING (a job-form draft kept on this phone): detected; the mark survives a page load (drafts list read first)
      const kk = await safe(p, async () => { const sc = draftScope(), k = draftKeyOf(sc, 'js1', 'note'); await (await idb()).put('drafts', k, Object.assign({}, sc, { jobId: 'js1', name: 'note', at: now(), base: {}, vals: { 'text#0': 'half typed' } })); draftKeyAdd(k); return k; });
      const ut = await safe(p, () => pzUnsent(jobById('js1')).map(x => x.k).join(','));
      await open(p, 'js1'); await pauseUI(p, 'end_of_day', 'Tomorrow again.', 'safe');
      const sd2 = await jobDoc(p, 'js1');
      await safe(p, async () => { DRAFT_KEYS.clear(); await pzTick(); }); await W(p, 300);
      const sd3 = await jobDoc(p, 'js1');
      await safe(p, async k => { await (await idb()).del('drafts', k); draftKeyDel(k); await pzTick(); }, kk); await W(p, 300);
      const sd4 = await jobDoc(p, 'js1');
      check(vn + ' D3b unsent typing (form draft) is detected and marked; after a page load (empty drafts list) the mark is NOT cleared; cleared once the draft is gone', ut === 'typing' && uns(sd2.unsentOn).length === 1 && uns(sd2.unsentOn)[0].what.some(x => /typing/.test(x)) && !!sd3.unsentOn && sd4.unsentOn === null, { ut, u2: sd2.unsentOn, u3: !!sd3.unsentOn, u4: sd4.unsentOn });
      await open(p, 'js1'); await p.click('[data-resume]'); await W(p, 800);
      // > 3 days
      await as(p, 'u_tech1'); await open(p, 'j2');
      await pauseUI(p, 'parts', 'Waiting for parts.', 'off');
      const d = await jobDoc(p, 'j2');
      await upd(p, 'j2', { paused: Object.assign({}, d.paused, { at: new Date(Date.now() - 4 * DAY).toISOString() }) });
      await safe(p, () => pzTick()); await W(p, 400);
      const n0 = (await notifs(p)).filter(n => /^pause3d_j2_/.test(n.id));
      await as(p, 'u_super'); await safe(p, () => pzTick()); await W(p, 800); await safe(p, () => pzTick()); await W(p, 800);
      await as(p, 'u_dispatch'); await safe(p, () => pzTick()); await W(p, 800);
      await as(p, 'u_owner'); await safe(p, () => { localStorage.clear(); }); await safe(p, () => pzTick()); await W(p, 800);
      const n1 = (await notifs(p)).filter(n => /^pause3d_j2_/.test(n.id));
      check(vn + ' D4 paused more than 3 days: ONE notice to the office (fixed id; not from a technician\'s phone; never twice, also after the phone forgets)', n0.length === 0 && n1.length === 1 && n1[0].toRole === 'office' && /JOB-1002 has been paused for more than 3 days/.test(n1[0].message) && !/Hyde|Mansour/.test(n1[0].message), { n0: n0.length, n1: n1.map(n => [n.id, n.toRole, n.message]) });
      await as(p, 'u_dispatch');
      const dv = await safe(p, () => myNotifs().some(n => /paused for more than 3 days/.test(n.message)));
      await safe(p, () => go('paused')); await W(p, 200);
      const late = await safe(p, () => ({ pill: !!document.querySelector('[data-pzlate]'), row: document.querySelector('[data-pz]')?.textContent.replace(/\s+/g, ' ') || '' }));
      const al = await safe(p, () => homeAlerts().some(a => /JOB-1002 paused 4 days/.test(a.t)));
      check(vn + ' D5 dispatcher sees the notice; Paused list marks "Over 3 days" (4 days); Home "needs you" lists it', dv && late.pill && /^4\s*days/.test(late.row.trim()) && al, { dv, late, al });
      // office reassign of the paused job: the new technician's window counts from the hand-over
      await mkTech3(p, 'G2'); await as(p, 'u_super');
      const r = await safe(p, async () => { const j = jobById('j2'); return await calMove(j, { technicianId: 'u_tech3' }, { form: true }); }); await W(p, 800);
      const d5 = await jobDoc(p, 'j2');
      await as(p, 'u_tech3');
      const w = await safe(p, () => custWindowOpen(jobById('j2')));
      await as(p, 'u_tech1');
      const w1 = await safe(p, () => visibleJobs().some(x => x.id === 'j2'));
      check(vn + ' D6 office reassign of a paused job (as today): still paused, hand-over time set, new technician\'s address open, old technician loses it', d5.technicianId === 'u_tech3' && !!d5.paused && !!d5.paused.handAt && w === true && w1 === false, { r, t: d5.technicianId, p: d5.paused, w, w1 });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    check(vn + ' no page errors', !errsAll.length, errsAll.slice(0, 5));
  }
  await b.close();
  const fail = results.filter(r => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} passed`);
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
