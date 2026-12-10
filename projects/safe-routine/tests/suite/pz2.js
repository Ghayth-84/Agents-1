// pz2: Pause / Resume / Forward fix round PZ2 (review pz1_review.md W1–W7 + suggestions; ROADMAP owner decisions / Claude's
// choices after review). Phone (390x844) + desktop (1280x800).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const tolerant = () => {}; // repo copy: the old 'run against HEAD' mode (PZ_H) was removed; this is a no-op.
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const DAY = 864e5;
const uns = u => !u ? [] : (typeof u.by === 'string' ? [u] : Object.values(u));
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 300) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 250); };
const jobDoc = (p, id) => safe(p, async i => { const s = await db.doc('jobs/' + i).get(); return s.exists ? s.data() : null; }, id);
const events = (p, id) => safe(p, async i => (await db.collection('jobs/' + i + '/events').get()).docs.map(d => Object.assign({ id: d.id }, d.data())), id);
const notifs = p => safe(p, async () => (await db.collection('notifications').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));
const upd = (p, id, data) => safe(p, async ([i, d]) => { await db.doc('jobs/' + i).update(d); await loadAll(); render(); }, [id, data]);
const srv = (p, id, data) => safe(p, async ([i, d]) => { await db.doc('jobs/' + i).update(d); }, [id, data]); // server only (this phone not synced)
const toasts = p => safe(p, () => [...document.querySelectorAll('.toast, [class*=toast]')].map(t => t.textContent.trim()).filter(Boolean).join(' | '));
const clearToasts = p => safe(p, () => document.querySelectorAll('.toast').forEach(t => t.remove()));
const open = async (p, id, tab) => { await safe(p, ([i, t]) => openJob(i, t), [id, tab || 'overview']); await W(p, 500); };
const closeAll = p => safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
const formOpen = (p, sel) => safe(p, s => !!document.querySelector('#overlays ' + s), sel);
async function pauseUI(p, reason, note, site) {
  await p.click('[data-pause]'); await W(p, 300);
  if (reason) await p.check(`#overlays input[name=pr][value=${reason}]`);
  if (note) await p.fill('#overlays textarea[name=pn]', note);
  if (site) await p.check(`#overlays input[name=ps][value=${site}]`);
  await p.click('#overlays [data-pzsave]'); await W(p, 1200);
}
const mkTech3 = (p, lic) => safe(p, async l => {
  await db.doc('users/u_tech3').set({ name: 'Mia Grant', role: 'technician', trade: 'hvac', gasLicence: l, tssaCertNumber: 'TEST-000199', address: '1 Test Rd, London, ON', credentials: [{ name: 'G2 Gas Technician', number: 'TEST-000199', expires: new Date(Date.now() + 400 * 864e5).toISOString() }], active: true });
  const t = (await db.doc('teams/t_north').get()).data(); if (!t.memberIds.includes('u_tech3')) await db.doc('teams/t_north').update({ memberIds: t.memberIds.concat('u_tech3') });
  await loadAll(); render(); }, lic);
// db.doc wrapper: window.__fail = {prefix: true} makes get/set/update on matching paths throw (no network)
const failer = p => safe(p, () => { if (window.__dd) return; window.__dd = db.doc.bind(db); window.__fail = {};
  db.doc = path => { const r = window.__dd(path); if (Object.keys(window.__fail).some(k => window.__fail[k] && path.startsWith(k))) { const err = async () => { const e = new Error('Failed to fetch (test: no network)'); e.code = 'unavailable'; throw e; }; return Object.assign({}, r, { get: err, set: err, update: err }); } return r; }; });
const netFail = (p, prefix, on) => safe(p, ([k, v]) => { window.__fail[k] = v; }, [prefix, on]);
// a database with transactions (Firestore-like): get inside, writes applied at the end
const useTx = p => safe(p, () => { window.__txN = 0; db.runTransaction = async fn => { const ops = []; const t = { get: r => r.get(), update: (r, d) => { ops.push(() => r.update(d)); }, set: (r, d) => { ops.push(() => r.set(d)); } }; const out = await fn(t); for (const o of ops) await o(); window.__txN++; return out; }; });

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const errsAll = [];
    // ======================= E. online only, typing kept, network failure, office notice, Up next, timer, P4, P6, cancel =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {})); tolerant(p);
      await failer(p);
      await as(p, 'u_tech1'); await open(p, 'j2');
      await ctx.setOffline(true); await W(p, 400);
      const off = await safe(p, () => ({ dis: document.querySelector('[data-pause]')?.disabled, on: document.querySelector('[data-pause]')?.hasAttribute('data-online') }));
      await clearToasts(p); await safe(p, () => pauseJobForm(jobById('j2'))); await W(p, 300);
      const offT = await toasts(p); const offF = await formOpen(p, 'form.pzform');
      check(vn + ' E1 offline: "Pause job" is online-only (data-online, disabled); the form does not open ("Needs signal")', off.dis === true && off.on === true && !offF && /Needs signal/.test(offT), { off, offF, offT });
      await ctx.setOffline(false); await W(p, 400);
      await p.click('[data-pause]'); await W(p, 300);
      await p.check('#overlays input[name=pr][value=parts]'); await p.fill('#overlays textarea[name=pn]', 'Line set in. Vacuum next.'); await p.check('#overlays input[name=ps][value=safe]');
      await W(p, 700);
      await ctx.setOffline(true); await W(p, 300); await clearToasts(p);
      await safe(p, () => document.querySelector('#overlays form.pzform').requestSubmit()); await W(p, 600);
      const t2 = await toasts(p); const d2 = await jobDoc(p, 'j2');
      const kept = await safe(p, async () => { const f = document.querySelector('#overlays form.pzform'); const k = [...DRAFT_KEYS].find(x => /\|pause$/.test(x)); const d = k ? await (await idb()).get('drafts', k) : null;
        return { open: !!f, note: f ? f.pn.value : '', reason: f ? radioVal(f, 'pr') : '', draft: !!d && /Vacuum next/.test(JSON.stringify(d.vals || {})) }; });
      check(vn + ' E2 offline submit: refused ("Needs signal"), nothing saved, the form stays open with the typing, and the typing is kept as a draft on the phone (autoDraft)', /Needs signal/.test(t2) && !d2.paused && kept.open && kept.note === 'Line set in. Vacuum next.' && kept.reason === 'parts' && kept.draft, { t2, kept });
      await ctx.setOffline(false); await W(p, 300);
      // network failure during the save (online, but the server can't be reached)
      await netFail(p, 'jobs/j2', true); await clearToasts(p);
      await p.click('#overlays [data-pzsave]'); await W(p, 900);
      await netFail(p, 'jobs/j2', false);
      const t3 = await toasts(p); const d3 = await jobDoc(p, 'j2'); const k3 = await safe(p, () => { const f = document.querySelector('#overlays form.pzform'); return f ? f.pn.value : null; });
      check(vn + ' E3 network failure during Pause: nothing saved, told so, the form stays open with the typing', !d3.paused && /Couldn't check the latest version of this job/.test(t3) && k3 === 'Line set in. Vacuum next.', { t3, k3 });
      // refused on the server copy (paused meanwhile on another device; this phone not synced) → form stays open
      await srv(p, 'j2', { paused: { at: new Date().toISOString(), by: 'Someone Else', byId: 'u_x', reason: 'other', note: 'x', site: 'safe' } });
      await clearToasts(p); await p.click('#overlays [data-pzsave]'); await W(p, 900);
      const t4 = await toasts(p); const d4 = await jobDoc(p, 'j2'); const k4 = await formOpen(p, 'form.pzform');
      check(vn + ' E4 already paused on the server (this phone not synced): refused with who paused it, the other pause is kept, the form stays open', /already paused \(by Someone Else/.test(t4) && d4.paused.by === 'Someone Else' && k4, { t4, by: d4.paused.by, k4 });
      await srv(p, 'j2', { paused: null }); await safe(p, async () => { await loadAll(); });
      const nBefore = (await notifs(p)).map(n => n.id);
      await clearToasts(p); await p.click('#overlays [data-pzsave]'); await W(p, 1200);
      const d5 = await jobDoc(p, 'j2'); const nn = (await notifs(p)).filter(n => !nBefore.includes(n.id));
      const pn = nn.filter(n => /^pause_j2_/.test(n.id));
      const dr5 = await safe(p, () => [...DRAFT_KEYS].some(x => /\|pause$/.test(x)));
      check(vn + ' E5 Pause saved; the pause draft is deleted; ONE office notice "JOB-1002 paused by Jordan Cole (Parts needed)." (fixed id, no customer details, no typed note)', !!d5.paused && !dr5 && !(await formOpen(p, 'form.pzform')) && pn.length === 1 && pn[0].toRole === 'office' && pn[0].message === 'JOB-1002 paused by Jordan Cole (Parts needed).' && pn[0].jobId === 'j2' && !nn.some(n => /Hyde|Mansour|Vacuum/.test(n.message || '')), { dr5, pn: pn.map(n => [n.id, n.toRole, n.message]) });
      await safe(p, () => pzTick()); await W(p, 600); await safe(p, () => pzTick()); await W(p, 600);
      const pn2 = (await notifs(p)).filter(n => /^pause_j2_/.test(n.id));
      const own = await safe(p, () => myNotifs().some(n => /^pause_j2_/.test(n.id)));
      check(vn + ' E6 the background retry never sends the pause notice twice; the person who paused does not get it', pn2.length === 1 && own === false, { n: pn2.length, own });
      for (const u of ['u_dispatch', 'u_super', 'u_owner']) { await as(p, u); const m = await safe(p, () => myNotifs().some(n => /^pause_j2_/.test(n.id))); check(vn + ` E7 ${u} gets the pause notice`, m); }
      await safe(p, () => openNotifications()); await W(p, 400);
      await p.click('[data-nid^="pause_j2_"]'); await W(p, 600);
      check(vn + ' E8 tapping the pause notice opens the job (office can set the next visit)', (await safe(p, () => S.view.jobId)) === 'j2');
      // P4: dispatcher has no Resume; owner can Resume (clear the pause)
      await as(p, 'u_dispatch'); await open(p, 'j2');
      const dRes = await safe(p, () => !!document.querySelector('[data-resume]'));
      await as(p, 'u_owner'); await open(p, 'j2');
      const oRes = await safe(p, () => { const b = document.querySelector('[data-resume]'); return !!b && !b.disabled && b.hasAttribute('data-online'); });
      await p.click('[data-resume]'); await W(p, 900);
      const d6 = await jobDoc(p, 'j2');
      check(vn + ' E9 P4: the owner can Resume / clear a pause (online-only button); a dispatcher cannot', !dRes && oRes && d6.paused === null && d6.lastPause.resumedById === 'u_owner' && d6.technicianId === 'u_tech1', { dRes, oRes, lp: d6.lastPause && d6.lastPause.resumedBy });
      // Resume timer: counts from the Resume, not from the status step before the pause
      await as(p, 'u_tech1');
      const tm = await safe(p, () => { const j = jobById('j2'), s = jobStartedAt(j); return { s, r: j.lastPause.resumedAt, el: Date.now() - ts(s) }; });
      check(vn + ' E10 live bar timer after Resume counts from the Resume time (not "hours on site")', tm.s === tm.r && tm.el < 120000, tm);
      // Up next: a paused job comes after today's other job; alone → shown with Resume
      await open(p, 'j2'); await pauseUI(p, 'end_of_day', 'Back tomorrow.', 'off');
      await safe(p, () => { S.view.jobId = null; go('dashboard'); }); await W(p, 400);
      await safe(p, () => document.querySelector('#nxOpen').click()); await W(p, 300);
      const un1 = await safe(p, () => S.view.jobId);
      // P6 example data: Jordan Cole also has the project jobs j17 / j18 (18-19 days ahead) — moved away too, so j2 is alone.
      await upd(p, 'j5', { technicianId: 'u_tech2' }); await upd(p, 'j10', { technicianId: 'u_tech2' }); await upd(p, 'j17', { technicianId: 'u_tech2' }); await upd(p, 'j18', { technicianId: 'u_tech2' });
      await safe(p, () => { S.view.jobId = null; go('dashboard'); }); await W(p, 400);
      const un2 = await safe(p, () => ({ adv: document.querySelector('#nxAdv')?.textContent.trim() || '', meta: document.querySelector('.upnext .nxmeta')?.textContent || '' }));
      await p.click('#nxAdv'); await W(p, 900);
      const d7 = await jobDoc(p, 'j2');
      await upd(p, 'j5', { technicianId: 'u_tech1' }); await upd(p, 'j10', { technicianId: 'u_tech1' }); await upd(p, 'j17', { technicianId: 'u_tech1' }); await upd(p, 'j18', { technicianId: 'u_tech1' });
      check(vn + ' E11 Up next: a job paused today comes after the other job of the day (JOB-1005); alone it is shown with "Resume", which resumes it', un1 === 'j5' && un2.adv === 'Resume' && /Paused/.test(un2.meta) && d7.paused === null, { un1, un2, p: d7.paused });
      // P6 — CHANGED in PZ3 (ROADMAP "Claude's choices after fix round PZ2": a technician with no valid gas licence for the job is
      // treated like a G3, which replaces the P6 exception): the Pause button is shown disabled with the reason, no form opens.
      await safe(p, async () => { await db.doc('users/u_tech1').update({ gasLicence: 'none' }); await loadAll(); render(); });
      await open(p, 'j2');
      const p6 = await safe(p, () => ({ dis: document.querySelector('[data-pause]')?.disabled, why: document.querySelector('[data-pzg3why]')?.textContent || '', can: canPause(jobById('j2')) }));
      await safe(p, () => pauseJobForm(jobById('j2'))); await W(p, 300);
      const p6f = await formOpen(p, 'form.pzform');
      const d8 = await jobDoc(p, 'j2');
      const p6r = await safe(p, () => !!document.querySelector('[data-resume]:not([disabled])'));
      check(vn + ' E12 (PZ3, replaces P6) a technician with no valid gas licence cannot Pause a gas job (disabled, "A G2 or higher … must decide this"), no form, nothing saved; no Resume for them', p6.dis === true && !p6.can && !p6f && /A G2 or higher .*must decide this/.test(p6.why) && !d8.paused && !p6r, { p6, p6f, p: d8.paused, p6r });
      await safe(p, async () => { await db.doc('users/u_tech1').update({ gasLicence: 'G2' }); await loadAll(); render(); });
      // (E13 needs a paused job: paused here by the technician, licence back to G2)
      await open(p, 'j2'); await pauseUI(p, 'parts', 'Licence lapsed, handing back.', 'safe');
      // cancel of a paused job clears `paused` (kept as lastPause)
      await open(p, 'j2');
      await safe(p, () => cancelJobForm(jobById('j2'))); await W(p, 400);
      const cOpen = await formOpen(p, 'form');
      if (cOpen) {
        await p.selectOption('#overlays select[name=r]', { index: 1 });
        await p.check('#overlays input[name=ap][value=partial]'); await p.fill('#overlays textarea[name=did]', 'Line set.');
        await p.check('#overlays input[name=st][value=safe]'); await p.fill('#overlays textarea[name=d]', 'Customer cancelled the rest.');
        await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1500);
      }
      const d9 = await jobDoc(p, 'j2');
      check(vn + ' E13 cancel of a paused job clears the paused flag (kept as lastPause, cleared "canceled")', cOpen && !!d9.canceled && d9.paused === null && d9.lastPause && d9.lastPause.clearedWhy === 'canceled', { cOpen, c: !!d9.canceled, p: d9.paused, lp: d9.lastPause && d9.lastPause.clearedWhy, t: await toasts(p) });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= F. Forward: paused only, licence (also "warning only"), overlap privacy, window from hand-over, concurrent resume =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {})); tolerant(p);
      await mkTech3(p, 'G2');
      await as(p, 'u_tech1'); await open(p, 'j2');
      const f1 = await safe(p, () => ({ btn: !!document.querySelector('[data-forward]'), can: canForward(jobById('j2')) }));
      await safe(p, () => forwardJobForm(jobById('j2'))); await W(p, 300);
      check(vn + ' F1 only a paused job can be forwarded (no Forward on an active job; the form does not open)', !f1.btn && !f1.can && !(await formOpen(p, 'form.pzform')), f1);
      await closeAll(p);
      await pauseUI(p, 'parts', 'Waiting for parts.', 'safe');
      // job needs G1: Mia (G2) greyed with the licence reason; forced → refused at save
      await upd(p, 'j2', { requiredLicence: 'G1' });
      await open(p, 'j2'); await p.click('[data-forward]'); await W(p, 300);
      const g1 = await safe(p, () => { const l = document.querySelector('#overlays [data-fwd=u_tech3]'); return { dis: l.querySelector('input').disabled, why: l.querySelector('[data-why]')?.textContent || '' }; });
      await safe(p, () => { const i = document.querySelector('#overlays input[name=ft][value=u_tech3]'); i.disabled = false; i.checked = true; });
      await clearToasts(p); await p.click('#overlays [data-fwdsave]'); await W(p, 1500);
      const t1 = await toasts(p); const dg = await jobDoc(p, 'j2');
      check(vn + ' F2 Forward to a lower licence (G2 on a job that needs G1, a warning for the office) is greyed with the reason and refused at save', g1.dis && /Licence: Mia Grant is G2; this job is set to need G1/.test(g1.why) && /Not forwarded — Licence: Mia Grant is G2/.test(t1) && dg.technicianId === 'u_tech1' && (await formOpen(p, 'form.pzform')), { g1, t1 });
      await closeAll(p); await as(p, 'u_super');
      const office = await safe(p, () => { const c = schedCheck(checkInput(jobById('j2'), { techId: 'u_tech3' })); return { b: c.blocks, w: c.warns.some(x => /need G1/.test(x)) }; });
      await as(p, 'u_tech1');
      check(vn + ' F3 the office reassign keeps its behaviour (the same G1 case is a warning there, not a block)', office.b.length === 0 && office.w, office);
      await closeAll(p);
      await upd(p, 'j2', { requiredLicence: null });
      // company rule g3Scope "warn" (warning only): a G3 with no supervisor is greyed in the Forward list
      await safe(p, async () => { await db.doc('app/config').update({ companyRules: Object.assign({}, S.config.companyRules || {}, { g3Scope: 'warn' }) }); await loadAll(); render(); });
      await open(p, 'j2'); await p.click('[data-forward]'); await W(p, 300);
      const g3w = await safe(p, () => { const l = document.querySelector('#overlays [data-fwd=u_appr]'); return { dis: l.querySelector('input').disabled, why: l.querySelector('[data-why]')?.textContent || '' }; });
      await closeAll(p); await as(p, 'u_super');
      const g3o = await safe(p, () => { const c = schedCheck(checkInput(jobById('j2'), { techId: 'u_appr' })); return c.blocks.length + '|' + c.warns.filter(x => /warning only/.test(x)).length; });
      await as(p, 'u_tech1');
      check(vn + ' F4 company "warning only" settings also block a Forward (G3 without a supervisor, g3Scope=warn); the office check still only warns', g3w.dis && /warning only/.test(g3w.why) && g3o === '0|1', { g3w, g3o });
      await closeAll(p);
      await safe(p, async () => { await db.doc('app/config').update({ companyRules: Object.assign({}, S.config.companyRules || {}, { g3Scope: 'require' }) }); await loadAll(); render(); });
      // overlap privacy: Mia has another job at the same time
      const j2s = (await jobDoc(p, 'j2')).scheduledAt;
      await safe(p, async s => { await db.doc('jobs/jx').set({ refNumber: 'JOB-1099', customerId: 'c2', siteAddress: '1 Other St, London, ON', scheduledAt: s, createdAt: new Date().toISOString(), technicianId: 'u_tech3', priority: 'normal', requiredTrade: 'hvac', jobType: 'repair', status: 'assigned', leakTest: { status: 'not_set' } }); await loadAll(); render(); }, j2s);
      await open(p, 'j2'); await p.click('[data-forward]'); await W(p, 300);
      const ov = await safe(p, () => document.querySelector('#overlays [data-fwd=u_tech3]')?.textContent || '');
      check(vn + ' F5 Forward overlap warning to a technician: "busy at that time" only — no other job ref or time', /Mia Grant is busy at that time/.test(ov) && !/JOB-1099/.test(ov) && !/\d:\d\d/.test(ov.replace(/busy at that time.*/, '')), ov);
      await closeAll(p);
      await safe(p, async () => { await db.doc('jobs/jx').update({ status: 'completed' }); await loadAll(); render(); });
      // window from the hand-over: paused 2 days ago → closed for Jordan; after Forward, open for Mia (counted from the hand-over)
      const dp = await jobDoc(p, 'j2'); const twoAgo = new Date(Date.now() - 2 * DAY); twoAgo.setHours(10, 0, 0, 0);
      await upd(p, 'j2', { paused: Object.assign({}, dp.paused, { at: twoAgo.toISOString() }) });
      const wJ = await safe(p, () => custWindowOpen(jobById('j2')));
      // concurrent resume during the Forward's fresh reads → refused, nothing changed
      await safe(p, () => { window.__cf = calFresh; calFresh = async (...a) => { const r = await window.__cf(...a); await db.doc('jobs/j2').update({ paused: null }); return r; }; });
      await open(p, 'j2'); await p.click('[data-forward]'); await W(p, 300);
      await p.check('#overlays input[name=ft][value=u_tech3]'); await clearToasts(p); await p.click('#overlays [data-fwdsave]'); await W(p, 1500);
      const tc = await toasts(p); const dc = await jobDoc(p, 'j2');
      await safe(p, () => { calFresh = window.__cf; });
      check(vn + ' F6 Forward vs a Resume on another device during the save: refused ("only a paused job can be forwarded"), the job stays with Jordan, resumed', /not paused — only a paused job can be forwarded/.test(tc) && dc.technicianId === 'u_tech1' && dc.paused === null, { tc, t: dc.technicianId });
      await closeAll(p);
      await upd(p, 'j2', { paused: Object.assign({}, dp.paused, { at: twoAgo.toISOString() }) });
      await open(p, 'j2'); await p.click('[data-forward]'); await W(p, 300);
      await p.check('#overlays input[name=ft][value=u_tech3]'); await p.click('#overlays [data-fwdsave]'); await W(p, 1800);
      const df = await jobDoc(p, 'j2');
      await as(p, 'u_tech3'); const wM = await safe(p, () => custWindowOpen(jobById('j2')));
      check(vn + ' F7 forwarded while paused: the new technician\'s address window counts from the hand-over (open now), though the pause itself is 2 days old (closed for the old technician before)', wJ === false && df.technicianId === 'u_tech3' && !!df.paused && !!df.paused.handAt && wM === true, { wJ, wM, h: df.paused && df.paused.handAt });
      // trade licence "warning only" (plumbing job, Mia has no plumbing licence) blocks a Forward too
      await as(p, 'u_tech1'); await upd(p, 'j10', { status: 'working' }); await open(p, 'j10'); await pauseUI(p, 'parts', 'Need a valve.', 'safe');
      await open(p, 'j10'); await p.click('[data-forward]'); await W(p, 300);
      const tl = await safe(p, () => { const l = document.querySelector('#overlays [data-fwd=u_tech3]'); return l ? { dis: l.querySelector('input').disabled, why: l.querySelector('[data-why]')?.textContent || '' } : null; });
      check(vn + ' F8 trade licence company rule "warning only" (R34) also blocks a Forward, with the reason', tl && tl.dis && /Licence: Mia Grant/.test(tl.why) && /warning only/.test(tl.why), tl);
      await closeAll(p);
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= G. G3 decides nothing; the supervisor / named supervisor acts for them =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {})); tolerant(p);
      await upd(p, 'j4', { status: 'working' });
      await as(p, 'u_appr'); await open(p, 'j4');
      const g1 = await safe(p, () => { const b = document.querySelector('[data-pause]'); return { btn: !!b, dis: !!b && b.disabled, why: document.querySelector('[data-pzg3why]')?.textContent || '', can: canPause(jobById('j4')), rep: g3Reporter(jobById('j4')) }; });
      await safe(p, () => pauseJobForm(jobById('j4'))); await W(p, 300);
      check(vn + ' G1 G3 on a gas job: Pause shown disabled with "A G2 or higher must decide this"; no form (no site state / red tag / left unsafe choice); the hazard report stays open to them', g1.btn && g1.dis && /A G2 or higher .*must decide this/.test(g1.why) && !g1.can && g1.rep && !(await formOpen(p, 'form.pzform')), g1);
      await as(p, 'u_super'); await open(p, 'j4');
      const nB = (await notifs(p)).map(n => n.id);
      await pauseUI(p, 'parts', 'Waiting for a valve.', 'off');
      const d1 = await jobDoc(p, 'j4'); const pn = (await notifs(p)).filter(n => !nB.includes(n.id) && /^pause_j4_/.test(n.id));
      check(vn + ' G2 the supervisor pauses the G3\'s job (site state chosen by the G2); it stays assigned to the G3; the office notice names the supervisor', !!d1.paused && d1.paused.byId === 'u_super' && d1.paused.site === 'off' && d1.technicianId === 'u_appr' && pn.length === 1 && pn[0].message === 'JOB-1004 paused by Priya Nandan (Parts needed).', { p: d1.paused, pn: pn.map(n => n.message) });
      await as(p, 'u_appr'); await open(p, 'j4');
      const g3 = await safe(p, () => ({ r: document.querySelector('[data-resume]')?.disabled, f: document.querySelector('[data-forward]')?.disabled, cr: canResume(jobById('j4')), cf: canForward(jobById('j4')) }));
      await clearToasts(p); await safe(p, () => resumeJob(jobById('j4'))); await W(p, 800);
      const t3 = await toasts(p); const d3 = await jobDoc(p, 'j4');
      check(vn + ' G3 the G3 cannot Resume or Forward (disabled with the reason; a forced Resume is refused, nothing changed)', g3.r === true && g3.f === true && !g3.cr && !g3.cf && /A G2 or higher must decide this/.test(t3) && !!d3.paused, { g3, t3 });
      // the job's named supervisor with the TECHNICIAN role (R33 supOnJob)
      await mkTech3(p, 'G2');
      await upd(p, 'j4', { supervisorId: 'u_tech1' });
      await as(p, 'u_tech1'); await open(p, 'j4');
      const ns = await safe(p, () => ({ r: !!document.querySelector('[data-resume]:not([disabled])'), f: !!document.querySelector('[data-forward]:not([disabled])') }));
      await p.click('[data-resume]'); await W(p, 900);
      const d4 = await jobDoc(p, 'j4');
      await open(p, 'j4'); await pauseUI(p, 'end_of_day', 'Back tomorrow with Alex.', 'safe');
      const d5 = await jobDoc(p, 'j4');
      await open(p, 'j4'); await p.click('[data-forward]'); await W(p, 300);
      const fl = await safe(p, () => [...document.querySelectorAll('#overlays [data-fwd]')].map(l => l.dataset.fwd));
      await p.check('#overlays input[name=ft][value=u_tech3]'); await p.click('#overlays [data-fwdsave]'); await W(p, 1800);
      const d6 = await jobDoc(p, 'j4'); const ev6 = (await events(p, 'j4')).find(e => e.type === 'forwarded');
      const n6 = (await notifs(p)).filter(n => n.toUser === 'u_appr' && /no longer on your schedule/.test(n.message));
      check(vn + ' G4 the named supervisor (technician role, G2) can Resume, Pause and Forward the G3\'s job; the list leaves out the forwarder and the G3; the G3 is told', ns.r && ns.f && d4.paused === null && d5.paused && d5.paused.byId === 'u_tech1' && !fl.includes('u_tech1') && !fl.includes('u_appr') && d6.technicianId === 'u_tech3' && !!d6.paused.handAt && !!ev6 && /Forwarded by Jordan Cole \(from Alex Kim\) to Mia Grant/.test(ev6.note) && n6.length === 1, { ns, fl, t: d6.technicianId, ev: ev6 && ev6.note, n6: n6.length });
      // Solo: Pause works, no office notice (no office) and no "the office gets a notice" hint
      await safe(p, async () => { await db.doc('jobs/js1').set({ refNumber: 'JOB-1091', customerId: 'c1', siteAddress: '142 Wharncliffe Rd, London, ON', scheduledAt: new Date().toISOString(), createdAt: new Date().toISOString(), technicianId: 'u_solo', priority: 'normal', requiredTrade: 'hvac', jobType: 'repair', status: 'working', leakTest: { status: 'not_set' } }); await loadAll(); });
      await as(p, 'u_solo'); await open(p, 'js1');
      await p.click('[data-pause]'); await W(p, 300);
      const sh = await safe(p, () => /office gets a short notice/.test(document.querySelector('#overlays form').textContent));
      await p.check('#overlays input[name=pr][value=end_of_day]'); await p.fill('#overlays textarea[name=pn]', 'Tomorrow.'); await p.check('#overlays input[name=ps][value=safe]');
      await p.click('#overlays [data-pzsave]'); await W(p, 1200); await safe(p, () => pzTick()); await W(p, 500);
      const sd = await jobDoc(p, 'js1'); const sn = (await notifs(p)).filter(n => /^pause_js1_/.test(n.id));
      check(vn + ' G5 Solo: Pause saved, no office notice and no "office gets a notice" hint', !!sd.paused && sn.length === 0 && sh === false, { p: !!sd.paused, sn: sn.length, sh });
      // W5: "Red tag" chosen at Pause but the red tag page closed without saving → the job says so, with "Record the red tag"
      await upd(p, 'j10', { status: 'working' }); await as(p, 'u_tech1'); await open(p, 'j10');
      await pauseUI(p, 'customer', 'Customer asked to stop.', 'redtag');
      const rtp = await safe(p, () => !!document.querySelector('#overlays form.rtpage'));
      await safe(p, () => clearOverlays(true)); await W(p, 300); await open(p, 'j10');
      const nt = await safe(p, () => ({ box: document.querySelector('[data-pausebox]')?.textContent.replace(/\s+/g, ' ') || '', btn: document.querySelector('[data-pztag]')?.textContent.trim() || '' }));
      await p.click('[data-pztag]'); await W(p, 500);
      const rtp2 = await safe(p, () => !!document.querySelector('#overlays form.rtpage'));
      check(vn + ' G6 W5: "Red tag" chosen but the red tag page closed without saving → the pause box says "open red tag not recorded yet" with "Record the red tag", which opens the red tag page', rtp && /Left in this state: Red tag — open red tag not recorded yet/.test(nt.box) && /Record the red tag/.test(nt.btn) && rtp2, { rtp, nt, rtp2 });
      await safe(p, () => clearOverlays(true));
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= H. unsent work: one entry per person + device; stale clearing; Mark as lost =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {})); tolerant(p);
      await mkTech3(p, 'G2');
      await as(p, 'u_tech1'); await open(p, 'j2');
      await safe(p, () => rtKeepDraft({ jobId: 'j2', at: now(), r: { description: 'kept' }, items: [] }));
      await pauseUI(p, 'end_of_day', 'Back tomorrow.', 'off');
      await open(p, 'j2'); await p.click('[data-forward]'); await W(p, 300);
      await p.check('#overlays input[name=ft][value=u_tech3]'); await p.click('#overlays [data-fwdsave]'); await W(p, 1800);
      const d1 = await jobDoc(p, 'j2');
      await safe(p, () => { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('sr_rtdraft_')) localStorage.removeItem(k); } });
      // Mia resumes, has unsaved typing for the job, pauses → a SECOND entry (Jordan's is kept)
      await as(p, 'u_tech3'); await open(p, 'j2'); await p.click('[data-resume]'); await W(p, 900);
      const kk = await safe(p, async () => { const sc = draftScope(), k = draftKeyOf(sc, 'j2', 'note'); await (await idb()).put('drafts', k, Object.assign({}, sc, { jobId: 'j2', name: 'note', at: now(), base: {}, vals: { 'text#0': 'half typed' } })); draftKeyAdd(k); return k; });
      await open(p, 'j2'); await pauseUI(p, 'parts', 'Need a part.', 'safe');
      const d2 = await jobDoc(p, 'j2'); const e2 = uns(d2.unsentOn);
      await open(p, 'j2');
      const ban = await safe(p, () => [...document.querySelectorAll('[data-unsentkey]')].map(x => x.textContent.replace(/\s+/g, ' ').trim().slice(0, 80)));
      check(vn + ' H1 W1: a second person\'s unsent work is a SECOND entry — Jordan\'s mark is kept (not replaced); both shown on the job', uns(d1.unsentOn).length === 1 && e2.length === 2 && e2.some(x => x.byId === 'u_tech1') && e2.some(x => x.byId === 'u_tech3' && x.what.some(w => /typing/.test(w))) && ban.length === 2 && ban.some(x => /still on this phone/.test(x)) && ban.some(x => /Jordan Cole's phone/.test(x)), { e2: e2.map(x => [x.byId, x.what]), ban });
      // Mia's typing is saved/deleted → her phone clears ONLY her entry
      await safe(p, async k => { await (await idb()).del('drafts', k); draftKeyDel(k); await pzTick(); }, kk); await W(p, 500);
      const d3 = await jobDoc(p, 'j2'); const e3 = uns(d3.unsentOn);
      check(vn + ' H2 clearing: Mia\'s phone removes only its own entry; Jordan\'s stays', e3.length === 1 && e3[0].byId === 'u_tech1', e3.map(x => x.byId));
      // W2 stale: Jordan's phone shows only its own (old) copy; the server has Mia's entry too → only Jordan's is removed
      const jk = Object.keys(d3.unsentOn)[0];
      const miaE = { byId: 'u_tech3', by: 'Mia Grant', dev: 'dev_other', at: new Date().toISOString(), what: ['typing in a job form that was not saved'] };
      await srv(p, 'j2', { unsentOn: Object.assign({}, d3.unsentOn, { u_tech3__dev_other: miaE }) });
      await as(p, 'u_tech1');
      await safe(p, k => { const j = jobById('j2'); j.unsentOn = { [k]: j.unsentOn && j.unsentOn[k] }; }, jk);
      // first: the server holds a NEWER entry of this device (different time) → not cleared
      const newer = Object.assign({}, d3.unsentOn[jk], { at: new Date(Date.now() + 1000).toISOString() });
      await srv(p, 'j2', { unsentOn: { [jk]: newer, u_tech3__dev_other: miaE } });
      await safe(p, () => pzTick()); await W(p, 600);
      const d4 = await jobDoc(p, 'j2');
      await srv(p, 'j2', { unsentOn: { [jk]: d3.unsentOn[jk], u_tech3__dev_other: miaE } });
      await safe(p, k => { const j = jobById('j2'); j.unsentOn = { [k]: (j.unsentOn || {})[k] || null }; }, jk);
      await safe(p, async () => { await loadAll(); }); await safe(p, k => { const j = jobById('j2'); const all = j.unsentOn; j.unsentOn = { [k]: all[k] }; }, jk);
      await safe(p, () => pzTick()); await W(p, 600);
      const d5 = await jobDoc(p, 'j2'); const e5 = uns(d5.unsentOn);
      const ev5 = (await events(p, 'j2')).filter(e => /No unsent work is left on Jordan Cole's phone/.test(e.note || ''));
      check(vn + ' H3 W2: stale clearing — a newer entry of this device on the server is not cleared; then only Jordan\'s own entry is removed, Mia\'s (not on this phone\'s copy) stays', uns(d4.unsentOn).length === 2 && e5.length === 1 && e5[0].byId === 'u_tech3' && ev5.length === 1, { d4: uns(d4.unsentOn).map(x => x.byId), e5: e5.map(x => x.byId), ev5: ev5.length });
      // Mark as lost (office): technician has no button; dispatcher marks Mia's lost with a typed reason
      await as(p, 'u_tech1');
      const tb = await safe(p, () => visibleJobs().some(x => x.id === 'j2'));
      await as(p, 'u_tech3'); await open(p, 'j2');
      const techBtn = await safe(p, () => !!document.querySelector('[data-unsentlost]'));
      await as(p, 'u_dispatch'); await open(p, 'j2');
      const ob = await safe(p, () => { const b = document.querySelector('[data-unsentlost]'); return { btn: !!b, on: !!b && b.hasAttribute('data-online') }; });
      await p.click('[data-unsentlost]'); await W(p, 300);
      await clearToasts(p); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 400);
      const tL0 = await toasts(p);
      await p.fill('#overlays textarea[name=lr]', 'Phone broken on site, confirmed by phone call.');
      // the entry changes on the server meanwhile → refused, form stays
      await srv(p, 'j2', { unsentOn: { u_tech3__dev_other: Object.assign({}, miaE, { at: new Date(Date.now() + 5000).toISOString() }) } });
      await clearToasts(p); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 800);
      const tL1 = await toasts(p); const lo1 = await formOpen(p, 'form');
      await closeAll(p);
      await srv(p, 'j2', { unsentOn: { u_tech3__dev_other: miaE } }); await safe(p, async () => { await loadAll(); render(); });
      await open(p, 'j2'); await p.click('[data-unsentlost]'); await W(p, 300);
      await p.fill('#overlays textarea[name=lr]', 'Phone broken on site, confirmed by phone call.');
      await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1000);
      const d6 = await jobDoc(p, 'j2'); const ev6 = (await events(p, 'j2')).find(e => e.type === 'unsentlost');
      check(vn + ' H4 "Mark as lost": office only (online-only); typed reason required; refused if the mark changed meanwhile; then the mark is gone and the timeline records who, when and why', !techBtn && ob.btn && ob.on && /Write why the work is lost/.test(tL0) && /changed or is gone already/.test(tL1) && lo1 && d6.unsentOn === null && !!ev6 && ev6.byId === 'u_dispatch' && !!ev6.at && /marked as lost by Marcus Ibe/.test(ev6.note) && ev6.reason === 'Phone broken on site, confirmed by phone call.', { techBtn, ob, tL0, tL1, u: d6.unsentOn, ev: ev6 && [ev6.by, ev6.note, ev6.reason] }); // PZ3: the reason is its own field (office-only display)
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= T. writes on the CURRENT server copy (W6): concurrent resume vs reassign; with and without transactions =======================
    for (const tx of [false, true]) {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {})); tolerant(p);
      const tn = tx ? ' [transactions]' : ' [re-read]';
      if (tx) await useTx(p);
      await mkTech3(p, 'G2');
      await as(p, 'u_tech1'); await open(p, 'j2'); await pauseUI(p, 'parts', 'Waiting.', 'safe');
      const d0 = await jobDoc(p, 'j2');
      // office reassign while the technician resumes on his phone (between the office's fresh reads and its write)
      await as(p, 'u_super');
      await safe(p, () => { window.__cf = calFresh; calFresh = async (...a) => { const r = await window.__cf(...a); await db.doc('jobs/j2').update({ paused: null }); return r; }; });
      await safe(p, async () => await calMove(jobById('j2'), { technicianId: 'u_tech3' }, { form: true })); await W(p, 800);
      await safe(p, () => { calFresh = window.__cf; });
      const d1 = await jobDoc(p, 'j2');
      check(vn + ' T1' + tn + ' W6: a Resume that lands during an office reassign stays resumed (the old pause is not written back)', !!d0.paused && d1.technicianId === 'u_tech3' && d1.paused === null, { t: d1.technicianId, p: d1.paused });
      // Jordan's phone still shows the job as his and paused; the server says it is Mia's now → his Resume is refused
      await upd(p, 'j2', { technicianId: 'u_tech1', paused: d0.paused });
      await as(p, 'u_tech1'); await open(p, 'j2');
      await srv(p, 'j2', { technicianId: 'u_tech3' });
      await clearToasts(p); await p.click('[data-resume]'); await W(p, 900);
      const t2 = await toasts(p); const d2 = await jobDoc(p, 'j2');
      check(vn + ' T2' + tn + ' W6: Resume on a stale phone after the job became someone else\'s is refused; the server keeps the pause and the new technician', /can no longer resume this job/.test(t2) && d2.technicianId === 'u_tech3' && !!d2.paused, { t2, t: d2.technicianId, p: !!d2.paused });
      // the reassign sets the hand-over on the current copy when it is still paused
      await upd(p, 'j2', { technicianId: 'u_tech1' });
      await as(p, 'u_super'); await safe(p, async () => await calMove(jobById('j2'), { technicianId: 'u_tech3' }, { form: true })); await W(p, 800);
      const d3 = await jobDoc(p, 'j2');
      check(vn + ' T3' + tn + ' office reassign of a paused job: still paused, hand-over time set on the current copy', d3.technicianId === 'u_tech3' && !!d3.paused && !!d3.paused.handAt && d3.paused.note === 'Waiting.', d3.paused);
      if (tx) check(vn + ' T4 [transactions] the pause / resume / hand-over writes went through the database transaction', (await safe(p, () => window.__txN)) >= 3, await safe(p, () => window.__txN));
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
