// pj3: Projects round P3 (ROADMAP "Jobs and Projects" Q5 + reports/PROJECTS-PLAN.md "Add units (bulk)", Q12): "Add units" on the
// project page — many project jobs at once. Entry (exactly who may "Add job"), numbered units / typed list, the limit of 200,
// distribution (consecutive blocks, alternating, manual) with each technician's own start time and length, the preview table
// (edit any row), every unit checked like a single job on FRESH data (licence, TSSA, supervision, overlap incl. overlap inside the
// batch) or NOTHING is written (the failing rows say why), a closed / inactive project meanwhile, retry after a timeout creates
// only the missing units (also after the form was closed and opened again), follow-ups exactly once (created timeline entry,
// technician / supervisor notices with the job ref only, one project audit line), read-only viewers / closed / inactive
// projects / technicians get nothing, Solo (own jobs only), XSS in unit labels. Phone (390x844) + desktop (1280x800).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 200) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 250); };
const toasts = p => safe(p, () => [...document.querySelectorAll('.toast, [class*=toast]')].map(t => t.textContent.trim()).filter(Boolean).join(' | '));
const clearToasts = p => safe(p, () => document.querySelectorAll('.toast').forEach(t => t.remove()));
const allJobs = p => safe(p, async () => (await db.collection('jobs').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));
const pjJobs = async (p, pid) => (await allJobs(p)).filter(j => j.projectId === pid);
const notes = p => safe(p, async () => (await db.collection('notifications').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));
const audits = p => safe(p, async () => (await db.collection('auditlog').get()).docs.map(d => d.data()).filter(a => a.type === 'project'));
const events = (p, ids) => safe(p, async ids => { const o = {}; for (const id of ids) o[id] = (await db.collection('jobs/' + id + '/events').get()).docs.map(d => d.data().type); return o; }, ids);
const closeAll = p => safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
const noHScroll = p => safe(p, () => { const m = document.querySelector('#overlays .modal'); return { ok: document.documentElement.scrollWidth <= document.documentElement.clientWidth && (!m || m.scrollWidth <= m.clientWidth + 1), docW: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, mw: m && m.scrollWidth, mc: m && m.clientWidth }; });
// Slow writes (pj2 / t5 pattern): a matching doc's set / update lands after `ms` (the app gives up after 1.5 s — h3.js).
const wrapDoc = () => { if (!window.__origDoc) { window.__origDoc = MemDB.prototype.doc; MemDB.prototype.doc = function (path) { const d = window.__origDoc.call(this, path);
    if (window.__slowRe && window.__slowRe.test(path)) { const s0 = d.set, u0 = d.update;
      d.set = data => new Promise(r => setTimeout(() => r(s0(data)), window.__slowMs));
      d.update = data => new Promise(r => setTimeout(() => r(u0(data)), window.__slowMs)); }
    return d; }; } };
const unwrapDoc = () => { if (!window.__slowRe && window.__origDoc) { MemDB.prototype.doc = window.__origDoc; window.__origDoc = null; } };
const slow = (p, re, ms) => p.evaluate(([re, ms, w, u]) => { window.__slowRe = re ? new RegExp(re) : null; window.__slowMs = ms; (0, eval)('(' + w + ')')(); (0, eval)('(' + u + ')')(); }, [re, ms, wrapDoc.toString(), unwrapDoc.toString()]);
// Slow READS of a matching doc (get lands after `ms`): used to look at the form while a save waits on the fresh project read.
const slowGet = (p, re, ms) => safe(p, ([re, ms]) => { if (!re) { if (window.__gOrig) { MemDB.prototype.doc = window.__gOrig; window.__gOrig = null; } return; }
  window.__gOrig = MemDB.prototype.doc; const rx = new RegExp(re); MemDB.prototype.doc = function (path) { const d = window.__gOrig.call(this, path);
    if (rx.test(path)) { const g0 = d.get; d.get = (...a) => new Promise(r => setTimeout(() => r(g0.apply(d, a)), ms)); } return d; }; }, [re, ms]);
const PROJ = (name, extra) => Object.assign({ name, customerId: 'c3', siteAddress: '5 Unit Way, London, ON', status: 'open', active: true, billing: 'project', billingAt: null, billingBy: null, billingById: null,
  notes: '', teamId: 't_north', createdAt: new Date().toISOString(), createdBy: 'Test', createdById: 'u_owner', closedAt: null, closedBy: null, closedById: null }, extra || {});
const addProj = (p, id, rec) => safe(p, async x => { await db.doc('projects/' + x.id).set(x.rec); S.projects = S.projects.filter(q => q.id !== x.id); S.projects.push(Object.assign({ id: x.id }, x.rec)); }, { id, rec });
// Open the project page and press "Add units". Returns whether the form opened.
const openUnits = async (p, pid) => { await safe(p, id => openProject(id), pid); await W(p, 300);
  const ok = await safe(p, () => { const b = document.querySelector('#pjAddUnits'); if (!b) return false; b.click(); return true; }); await W(p, 300);
  return ok && await safe(p, () => !!document.querySelector('#overlays [data-unitsform]')); };
// Fill the settings step. x = {mode, count, prefix, startNo, list, addr, trade, need, days, hour, min, dur, gap, dist,
// techs:[{id, own, days, hour, min, dur, sup, stype, g3}]}
const setUnits = (p, x) => safe(p, x => {
  const f = document.querySelector('#overlays [data-unitsform]'), ch = n => n.dispatchEvent(new Event('change', { bubbles: true }));
  const dt = (days, hour, min) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, min || 0, 0, 0); return toLocalInput(d.toISOString()); };
  if (x.mode !== undefined) { f.mode.value = x.mode; ch(f.mode); }
  for (const k of ['count', 'prefix', 'startNo', 'list', 'addr']) if (x[k] !== undefined) { f[k].value = String(x[k]); ch(f[k]); }
  if (x.trade !== undefined) { f.requiredTrade.value = x.trade; ch(f.requiredTrade); }
  if (x.need !== undefined) { f.requiredLicence.value = x.need; ch(f.requiredLicence); }
  if (x.days !== undefined) { f.start.value = dt(x.days, x.hour, x.min); ch(f.start); }
  if (x.dur !== undefined) { f.durationMin.value = String(x.dur); ch(f.durationMin); }
  if (x.gap !== undefined) { f.gap.value = String(x.gap); ch(f.gap); }
  if (x.techs) {
    while (f.querySelectorAll('[data-putech]').length < x.techs.length) f.querySelector('[data-puaddtech]').click();
    const rows = [...f.querySelectorAll('[data-putech]')];
    x.techs.forEach((t, i) => { const r = rows[i], v = k => r.querySelector(`[data-tk="${k}"]`);
      if (t.id !== undefined && !v('tech').disabled) { v('tech').value = t.id; ch(v('tech')); }
      if (t.own !== undefined) { v('own').checked = !!t.own; ch(v('own')); }
      if (t.days !== undefined) { v('start').value = dt(t.days, t.hour, t.min); ch(v('start')); }
      if (t.dur !== undefined) { v('dur').value = String(t.dur); ch(v('dur')); }
      if (t.sup !== undefined) { v('sup').value = t.sup; ch(v('sup')); }
      if (t.stype !== undefined) { v('stype').value = t.stype; ch(v('stype')); }
      if (t.g3 !== undefined) { v('g3').value = t.g3; ch(v('g3')); } });
  }
  if (x.dist !== undefined) { f.dist.value = x.dist; ch(f.dist); }
  return true; }, x);
const next = async p => { await safe(p, () => document.querySelector('#overlays [data-unitsform] [data-next]').click()); await W(p, 300); };
const step = p => safe(p, () => { const f = document.querySelector('#overlays [data-unitsform]'); return f ? [...f.querySelectorAll('.fstep')].findIndex(s => !s.hidden) : -1; });
// The preview table, read from the page.
const preview = p => safe(p, () => { const f = document.querySelector('#overlays [data-unitsform]'); if (!f) return null;
  return [...f.querySelectorAll('[data-purow]')].map(n => { const v = k => n.querySelector(`[data-rk="${k}"]`);
    return { st: n.dataset.pustate, label: v('label').value, addr: v('addr').value, tech: v('tech').value, when: new Date(v('when').value).toISOString(), dur: +v('dur').value,
      msg: n.querySelector('[data-pumsg]').textContent, pill: n.querySelector('[data-pust]').textContent.trim(), dis: v('label').disabled }; }); });
const setRow = (p, i, x) => safe(p, ([i, x]) => { const n = document.querySelectorAll('#overlays [data-unitsform] [data-purow]')[i], ch = e => e.dispatchEvent(new Event('change', { bubbles: true }));
  const v = k => n.querySelector(`[data-rk="${k}"]`);
  if (x.label !== undefined) { v('label').value = x.label; ch(v('label')); }
  if (x.addr !== undefined) { v('addr').value = x.addr; ch(v('addr')); }
  if (x.tech !== undefined) { v('tech').value = x.tech; ch(v('tech')); }
  if (x.days !== undefined) { const d = new Date(); d.setDate(d.getDate() + x.days); d.setHours(x.hour, x.min || 0, 0, 0); v('when').value = toLocalInput(d.toISOString()); ch(v('when')); }
  if (x.dur !== undefined) { v('dur').value = String(x.dur); ch(v('dur')); }
  return true; }, [i, x]);
const save = async (p, ms) => { await safe(p, () => document.querySelector('#overlays [data-unitsform]').requestSubmit()); await W(p, ms || 1500); };
const isoAt = (p, days, hour, min) => safe(p, ([d0, h0, m0]) => { const d = new Date(); d.setDate(d.getDate() + d0); d.setHours(h0, m0 || 0, 0, 0); return d.toISOString(); }, [days, hour, min]);
const plus = (iso, min) => new Date(Date.parse(iso) + min * 60000).toISOString();
const refN = r => parseInt(String(r || '').replace(/\D/g, ''), 10);
const consecutive = list => { const n = list.map(j => refN(j.refNumber)).sort((a, b) => a - b); return n.length > 0 && n.every((x, i) => x === n[0] + i) && new Set(n).size === n.length; };
const formOpen = p => safe(p, () => !!document.querySelector('#overlays [data-unitsform]'));

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
    await safe(p, () => { window.__x = undefined; });
    await addProj(p, 'pu1', PROJ('Unit test project'));
    // ======================= A. Entry: who sees "Add units" =======================
    await as(p, 'u_owner'); await safe(p, () => openProject('pj1')); await W(p, 300);
    const a1 = await safe(p, () => { const a = document.querySelector('#pjAddJob'), u = document.querySelector('#pjAddUnits'); return { add: !!a, units: !!u, same: !!a && !!u && a.parentElement === u.parentElement, txt: u && u.textContent.trim() }; });
    check(`${vn} A1 owner, open project: "Add units" next to "Add job" on the project page`, a1.add && a1.units && a1.same && /Add units/.test(a1.txt), a1);
    const a2o = await openUnits(p, 'pu1');
    const a2 = await safe(p, () => { const f = document.querySelector('#overlays [data-unitsform]');
      return { addr: f.addr.value, mode: f.mode.value, count: f.count.value, prefix: f.prefix.value, techs: f.querySelectorAll('[data-putech]').length,
        unOpt: [...f.querySelector('[data-tk="tech"]').options].some(o => o.value === '' && /Unassigned/.test(o.textContent)), dist: f.querySelector('[data-pudist]').hidden,
        own: f.querySelector('[data-tkown]').hidden, sup: [...f.querySelectorAll('[data-tksup]')].every(x => x.hidden), resident: /resident/i.test([...f.querySelectorAll('input,textarea')].map(x => x.name).join(' ')) }; });
    check(`${vn} A2 the form opens: address = the project's site address, "Unit" numbered by default, one technician row ("Unassigned" offered, as in the job form); extra options hidden (split choice, own start, supervisor); no resident fields`,
      a2o && a2.addr === '5 Unit Way, London, ON' && a2.mode === 'num' && a2.prefix === 'Unit' && a2.techs === 1 && a2.unOpt && a2.dist && a2.own && a2.sup && !a2.resident, a2);
    const layA = await noHScroll(p);
    check(`${vn} A3 settings step: no horizontal scroll`, layA.ok, layA);
    await closeAll(p);
    for (const [u, pid, why] of [['u_acct', 'pj1', 'accountant (read only)'], ['u_owner', 'pj2', 'closed project']]) {
      await as(p, u); await safe(p, id => openProject(id), pid); await W(p, 300);
      const a4 = await safe(p, () => ({ page: !!document.querySelector('#main [data-projpage]'), units: !!document.querySelector('#pjAddUnits') }));
      await clearToasts(p); await safe(p, id => openUnitsForm(id), pid); await W(p, 300);
      const a4f = { form: await formOpen(p), t: await toasts(p) };
      check(`${vn} A4 ${why}: no "Add units"; a forced call is refused (no form)`, a4.page && !a4.units && !a4f.form && /can't add units/.test(a4f.t), { a4, a4f });
      await closeAll(p);
    }
    // inactive project; a no-team project of the owner that the North Team Leader only SEES (read only)
    await addProj(p, 'puI', PROJ('Inactive units', { active: false }));
    await addProj(p, 'puV', PROJ('No-team units', { teamId: null }));
    await as(p, 'u_owner'); await safe(p, () => openProject('puI')); await W(p, 300);
    const a5 = { units: await safe(p, () => !!document.querySelector('#pjAddUnits')) };
    await clearToasts(p); await safe(p, () => openUnitsForm('puI')); await W(p, 300); a5.form = await formOpen(p);
    await as(p, 'u_super'); await safe(p, () => openProject('puV')); await W(p, 300);
    const a6 = { page: await safe(p, () => !!document.querySelector('#main [data-projpage="puV"]')), units: await safe(p, () => !!document.querySelector('#pjAddUnits')), job: await safe(p, () => !!document.querySelector('#pjAddJob')) };
    await clearToasts(p); await safe(p, () => openUnitsForm('puV')); await W(p, 300); a6.form = await formOpen(p); a6.t = await toasts(p);
    check(`${vn} A5 inactive project: no "Add units"; forced call: no form`, !a5.units && !a5.form, a5);
    check(`${vn} A6 read-only viewer (Team Leader sees a no-team project of the owner): no "Add job", no "Add units"; forced call refused ("You can only view this project")`,
      a6.page && !a6.units && !a6.job && !a6.form && /You can only view this project/.test(a6.t), a6);
    await as(p, 'u_tech1');
    const a7 = await safe(p, () => { openUnitsForm('pu1'); return { see: projSeeRole(), form: !!document.querySelector('#overlays [data-unitsform]'), nav: [...document.querySelectorAll('[data-tab="projects"], [data-go="projects"]')].length }; });
    check(`${vn} A7 technician: no Projects screen, a forced "Add units" call opens nothing`, a7.see === false && !a7.form && a7.nav === 0, a7);
    await closeAll(p);
    // ======================= B. Consecutive blocks, 2 technicians, save 20 units =======================
    await as(p, 'u_owner');
    const n0 = new Set((await notes(p)).map(n => n.id)), au0 = (await audits(p)).length;
    await openUnits(p, 'pu1'); await clearToasts(p);
    await setUnits(p, { count: 20, trade: 'hvac', days: 20, hour: 8, dur: 30, gap: 0, techs: [{ id: 'u_tech1' }, { id: 'u_appr', sup: 'u_super', stype: 'direct' }] });
    const b0 = await safe(p, () => { const f = document.querySelector('#overlays [data-unitsform]'), r = [...f.querySelectorAll('[data-putech]')];
      return { dist: f.querySelector('[data-pudist]').hidden, distV: f.dist.value, own: r.map(x => x.querySelector('[data-tkown]').hidden), sup: r.map(x => [...x.querySelectorAll('[data-tksup]')].every(y => y.hidden)) }; });
    check(`${vn} B0 two technicians: the split choice shows (default consecutive blocks) and "own start time" per technician; the supervisor fields show only for the G3 (Alex Kim) on a gas trade`,
      b0.dist === false && b0.distV === 'blocks' && b0.own.join() === 'false,false' && b0.sup.join() === 'true,false', b0);
    await next(p);
    const b1 = await preview(p), s20 = await isoAt(p, 20, 8);
    const b1ok = b1 && b1.length === 20 && b1.every((r, i) => r.label === 'Unit ' + (i + 1) && r.addr === '5 Unit Way, London, ON' && r.tech === (i < 10 ? 'u_tech1' : 'u_appr') && r.when === plus(s20, (i % 10) * 30) && r.dur === 30 && r.st === 'ok');
    check(`${vn} B1 preview: Unit 1..20, units 1-10 → Jordan Cole, 11-20 → Alex Kim, both from the same start, 30 min apart; every row ready`, b1ok, b1 && b1.slice(0, 2).concat(b1.slice(9, 12)));
    const layB = await noHScroll(p);
    check(`${vn} B2 preview table: no horizontal scroll`, layB.ok, layB);
    await safe(p, () => { window.__tl = []; if (!window.__t0) { window.__t0 = toast; toast = function (m) { window.__tl.push(String(m)); return window.__t0.apply(this, arguments); }; } });
    await save(p, 3000);
    const bj = (await pjJobs(p, 'pu1')).sort((x, y) => refN(x.refNumber) - refN(y.refNumber));
    const bt = await safe(p, () => window.__tl.join(' | '));
    const bOk = bj.length === 20 && consecutive(bj) && bj.every((j, i) => j.unitLabel === 'Unit ' + (i + 1) && j.customerId === 'c3' && j.siteAddress === '5 Unit Way, London, ON' && j.residentName === null && j.residentPhone === null
      && j.technicianId === (i < 10 ? 'u_tech1' : 'u_appr') && j.teamId === 't_north' && j.status === 'assigned' && j.requiredTrade === 'hvac' && j.durationMin === 30 && j.scheduledAt === plus(s20, (i % 10) * 30)
      && (i < 10 ? !j.supervisorId : j.supervisorId === 'u_super' && j.supervisionType === 'direct'));
    check(`${vn} B3 saved: 20 jobs, consecutive JOB numbers, flat fields (projectId, unitLabel; resident null), the project's customer and site address, technicians / times as previewed, the G3's supervisor; form closed`,
      bOk && !(await formOpen(p)) && /20 job\(s\) created/.test(bt), { bOk, n: bj.length, cons: consecutive(bj), first: bj[0], t: bt });
    const ev = await events(p, bj.map(j => j.id)), nb = (await notes(p)).filter(n => !n0.has(n.id)), ab = (await audits(p)).slice(au0);
    const techN = nb.filter(n => /^New job JOB-\d+ for you/.test(n.message)), supN = nb.filter(n => n.toUser === 'u_super' && /supervisor for JOB-/.test(n.message));
    check(`${vn} B4 follow-ups once per job: one "created" timeline entry each (+ supervision entry for the G3's jobs), 20 technician notices + 10 supervisor notices, ONE project audit line "20 unit(s) added"`,
      bj.every((j, i) => ev[j.id].filter(t => t === 'created').length === 1 && ev[j.id].filter(t => t === 'supervision').length === (i < 10 ? 0 : 1)) && techN.length === 20 && supN.length === 10
      && bj.every(j => techN.filter(n => n.jobId === j.id && n.toUser === j.technicianId).length === 1) && ab.length === 1 && /20 unit\(s\) added to the project Unit test project/.test(ab[0].what), { ev: ev[bj[0].id], tn: techN.length, sn: supN.length, ab });
    check(`${vn} B5 notices carry the job ref only (Q10): no unit label, no project name, no address`, nb.length > 0 && nb.every(n => !/Unit \d|Unit test project|Unit Way/.test(n.message)), nb.slice(0, 2).map(n => n.message));
    const b6 = await safe(p, () => ({ rows: document.querySelectorAll('#main [data-projpage="pu1"] [data-pjob]').length, labels: [...document.querySelectorAll('#main [data-projpage="pu1"] [data-unitlabel]')].length }));
    check(`${vn} B6 the project page lists the 20 new jobs with their unit labels`, b6.rows === 20 && b6.labels === 20, b6);
    // ======================= C. Alternating + each technician's own start time and length =======================
    await openUnits(p, 'pu1');
    await setUnits(p, { count: 6, trade: 'hvac', days: 30, hour: 13, dur: 60, gap: 15, dist: 'alt', techs: [{ id: 'u_tech1', own: true, days: 30, hour: 8, dur: 30 }, { id: 'u_appr', sup: 'u_super', stype: 'direct' }] });
    await next(p);
    const c1 = await preview(p), cA = await isoAt(p, 30, 8), cB = await isoAt(p, 30, 13);
    const want = [[cA, 'u_tech1', 30], [cB, 'u_appr', 60], [plus(cA, 45), 'u_tech1', 30], [plus(cB, 75), 'u_appr', 60], [plus(cA, 90), 'u_tech1', 30], [plus(cB, 150), 'u_appr', 60]];
    check(`${vn} C1 alternating: units 1,3,5 → Jordan Cole from HIS start (08:00, 30 min), 2,4,6 → Alex Kim from the main start (13:00, 60 min); 15 min between visits`,
      c1 && c1.length === 6 && c1.every((r, i) => r.tech === want[i][1] && r.when === want[i][0] && r.dur === want[i][2] && r.st === 'ok'), c1 && c1.map(r => [r.tech, r.when, r.dur, r.st]));
    // manual: back to the settings, choose "manual" — the table starts from blocks; change the technician of row 2, recalculate
    await safe(p, () => document.querySelector('#overlays [data-unitsform] [data-back]').click()); await W(p, 200);
    await setUnits(p, { dist: 'manual' }); await next(p);
    const c2 = await preview(p);
    await setRow(p, 1, { tech: 'u_appr' });
    await safe(p, () => document.querySelector('#overlays [data-purecalc]').click()); await W(p, 300);
    const c3 = await preview(p);
    check(`${vn} C2 manual: starts from blocks (1-3 Jordan Cole, 4-6 Alex Kim); row 2 changed to Alex Kim, "Recalculate times" re-times each technician's units in table order`,
      c2 && c2.map(r => r.tech).join() === 'u_tech1,u_tech1,u_tech1,u_appr,u_appr,u_appr' && c3 && c3.map(r => r.tech).join() === 'u_tech1,u_appr,u_tech1,u_appr,u_appr,u_appr'
      && c3[0].when === cA && c3[2].when === plus(cA, 45) && c3[1].when === cB && c3[3].when === plus(cB, 75) && c3[5].when === plus(cB, 225), c3 && c3.map(r => [r.tech, r.when]));
    await closeAll(p);
    // ======================= D. Typed list + preview edit + XSS =======================
    const XL = '<img src=x onerror="window.__x=1">';
    await openUnits(p, 'pu1');
    await setUnits(p, { mode: 'list', list: 'Zeta-77\n\n  Suite B  \n' + XL, trade: 'hvac', days: 22, hour: 9, dur: 60, techs: [{ id: 'u_tech1' }] });
    const d0 = await safe(p, () => { const f = document.querySelector('#overlays [data-unitsform]'); return { num: [...f.querySelectorAll('[data-pumode="num"]')].every(x => x.hidden), list: f.querySelector('[data-pumode="list"]').hidden }; });
    await next(p);
    const d1 = await preview(p);
    check(`${vn} D1 typed list (empty lines left out, spaces trimmed): 3 rows; the HTML label shows as text (no element made, no script)`,
      d0.num && d0.list === false && d1 && d1.length === 3 && d1[0].label === 'Zeta-77' && d1[1].label === 'Suite B' && d1[2].label === XL
      && (await safe(p, () => !document.querySelector('#overlays img[src="x"]') && window.__x === undefined)), { d0, d1: d1 && d1.map(r => r.label) });
    await setRow(p, 1, { label: 'Suite B2', addr: '7 Other St, London, ON', days: 22, hour: 15, dur: 90 });
    const d2 = await preview(p);
    check(`${vn} D2 preview edit of a row (label, address, time, length) is kept in the table and still "ready"`, d2[1].label === 'Suite B2' && d2[1].addr === '7 Other St, London, ON' && d2[1].dur === 90 && d2[1].st === 'ok', d2[1]);
    await save(p, 2000);
    const dj = (await pjJobs(p, 'pu1')).filter(j => ['Zeta-77', 'Suite B2', XL].includes(j.unitLabel));
    const dB = dj.find(j => j.unitLabel === 'Suite B2') || {};
    check(`${vn} D3 saved with the edits: Suite B2 at its own address, 15:00, 90 min`, dj.length === 3 && dB.siteAddress === '7 Other St, London, ON' && dB.scheduledAt === (await isoAt(p, 22, 15)) && dB.durationMin === 90, dB);
    const d4 = await safe(p, () => ({ x: window.__x, img: !!document.querySelector('#main img[src="x"]'), lab: [...document.querySelectorAll('#main [data-unitlabel]')].some(n => n.textContent.includes('<img')) }));
    check(`${vn} D4 XSS: the HTML unit label shows as text on the project page; no script ran`, d4.x === undefined && !d4.img && d4.lab, d4);
    // technician: nothing new — the job page does not show the unit label
    const zj = dj.find(j => j.unitLabel === 'Zeta-77') || {};
    await as(p, 'u_tech1'); await safe(p, id => openJob(id), zj.id); await W(p, 400);
    const d5 = await safe(p, () => ({ t: document.querySelector('#main').textContent, units: !!document.querySelector('#pjAddUnits') }));
    check(`${vn} D5 technician on a bulk-created job: no unit label shown, nothing of the project's unit list`, !!zj.id && !/Zeta-77/.test(d5.t) && !d5.units, { id: zj.id, has: /Zeta-77/.test(d5.t) });
    await as(p, 'u_owner');
    // ======================= E. Every check or nothing =======================
    const e0 = (await pjJobs(p, 'pu1')).length;
    await openUnits(p, 'pu1'); await clearToasts(p);
    await setUnits(p, { count: 4, prefix: 'Block E', trade: 'hvac', days: 23, hour: 9, dur: 60, techs: [{ id: 'u_tech1' }, { id: 'u_handy' }] });
    await next(p);
    const e1 = await preview(p);
    check(`${vn} E1 a technician with no gas licence on a gas trade: his rows are "Can't save" with the reason (R29); the others ready`,
      e1 && e1.slice(0, 2).every(r => r.st === 'ok') && e1.slice(2).every(r => r.st === 'fail' && /No licence: Chris Doyle/.test(r.msg) && /Can't save/.test(r.pill)), e1 && e1.map(r => [r.st, r.msg.slice(0, 60)]));
    await save(p, 1500);
    const e2 = { n: (await pjJobs(p, 'pu1')).length, t: await toasts(p), open: await formOpen(p), sum: await safe(p, () => document.querySelector('#overlays [data-pusum]').textContent) };
    check(`${vn} E2 Save with a failing row: NOTHING written (not even the good rows); the form stays open; the toast and the summary say how many can't be saved`,
      e2.n === e0 && e2.open && /2 unit\(s\) can't be saved — nothing was saved/.test(e2.t) && /2 can't be saved/.test(e2.sum), e2);
    // E2b (re-review W3): the FIRST save (nothing tried yet) also locks every input while it runs (the project read is slowed);
    // it stops on a check error before any write, then every input is given back exactly as it was — no "already tried" box.
    let e2b;
    try {
      await slowGet(p, '^projects/[^/]+$', 600);
      e2b = await safe(p, async () => { const f = document.querySelector('#overlays [data-unitsform]'), all = () => [...f.querySelectorAll('input,select,textarea,[data-puaddtech],[data-tkdel],[data-purecalc]')];
        const before = all().map(x => x.disabled); f.requestSubmit(); await new Promise(r => setTimeout(r, 250));
        const during = all().every(x => x.disabled); await new Promise(r => setTimeout(r, 1300)); const after = all().map(x => x.disabled);
        return { during, same: JSON.stringify(before) === JSON.stringify(after), rowsOn: [...f.querySelectorAll('[data-purow] [data-rk]')].every(x => !x.disabled), setOn: !f.count.disabled, tried: f.querySelector('[data-putried]').textContent.trim() }; });
    } finally { await slowGet(p, null, 0); }
    check(`${vn} E2b first save: every input locked while it runs; it stops on the check error (nothing tried) and every row and setting is editable again as before, no "already tried" box`,
      e2b && e2b.during && e2b.same && e2b.rowsOn && e2b.setOn && e2b.tried === '' && (await pjJobs(p, 'pu1')).length === e0, e2b);
    // overlap inside the batch: one technician, row 2 moved onto row 1's time → both rows fail
    await safe(p, () => document.querySelector('#overlays [data-unitsform] [data-back]').click()); await W(p, 200);
    await setUnits(p, { count: 2, techs: [{ id: 'u_tech1' }, { id: '' }] });
    await safe(p, () => { const r = [...document.querySelectorAll('#overlays [data-putech]')]; r[1].querySelector('[data-tkdel]').click(); }); await W(p, 100);
    await next(p);
    await setRow(p, 1, { days: 23, hour: 9, min: 30 });
    const e3 = await preview(p);
    check(`${vn} E3 overlap with another new unit of the same batch (same technician): both rows "Can't save" ("Overlap in this batch")`,
      e3 && e3.length === 2 && e3.every(r => r.st === 'fail' && /Overlap in this batch: Jordan Cole/.test(r.msg)), e3 && e3.map(r => [r.st, r.msg.slice(0, 80)]));
    await clearToasts(p); await save(p, 1500);
    check(`${vn} E4 Save with the batch overlap: nothing written`, (await pjJobs(p, 'pu1')).length === e0 && /can't be saved — nothing was saved/.test(await toasts(p)), await toasts(p));
    // overlap with an EXISTING job follows the company rule (warning by default, as in the single job form)
    await setRow(p, 1, { days: 22, hour: 9, min: 30 });
    const e5 = await preview(p);
    check(`${vn} E5 overlap with an existing job (Zeta-77, 09:00-10:00): a warning on that row (company rule "warning"), not a block`,
      e5 && e5[1].st === 'ok' && /Overlap: Jordan Cole already has JOB-/.test(e5[1].msg) && /warning/.test(e5[1].pill), e5 && e5[1]);
    await closeAll(p);
    // FRESH data: the G3's TSSA number removed in the database only (this phone still has it) — the preview says ready, the save
    // re-reads the people and refuses; nothing written
    await openUnits(p, 'pu1'); await clearToasts(p);
    await setUnits(p, { count: 3, prefix: 'Fresh', trade: 'hvac', days: 24, hour: 9, dur: 60, techs: [{ id: 'u_appr', sup: 'u_super', stype: 'direct' }] });
    await next(p);
    const f0 = await preview(p);
    let f1;
    try {
      await safe(p, async () => { await db.doc('users/u_appr').update({ tssaCertNumber: '' }); });
      await save(p, 1500);
      f1 = { n: (await pjJobs(p, 'pu1')).length, t: await toasts(p), pv: await preview(p) };
    } finally { await safe(p, async () => { await db.doc('users/u_appr').update({ tssaCertNumber: 'TEST-000178' }); userById('u_appr').tssaCertNumber = 'TEST-000178'; }); }
    check(`${vn} E6 fresh data on save: the G3's TSSA number removed on the server meanwhile → every row "Can't save" (No TSSA number, R39), nothing written`,
      f0 && f0.every(r => r.st === 'ok') && f1.n === e0 && /can't be saved — nothing was saved/.test(f1.t) && f1.pv.every(r => r.st === 'fail' && /No TSSA number: Alex Kim/.test(r.msg)), { f0: f0 && f0.map(r => r.st), f1 });
    await closeAll(p);
    // closed / made inactive meanwhile (database only): refused, nothing written
    for (const [k, ch, undo] of [['closed', { status: 'closed' }, { status: 'open' }], ['made inactive', { active: false }, { active: true }]]) {
      await openUnits(p, 'pu1'); await clearToasts(p);
      await setUnits(p, { count: 2, prefix: 'Late', trade: 'hvac', days: 25, hour: 9, techs: [{ id: 'u_tech1' }] }); await next(p);
      await safe(p, c => db.doc('projects/pu1').update(c), ch);
      await save(p, 1500);
      const g = { n: (await pjJobs(p, 'pu1')).length, t: await toasts(p) };
      await safe(p, c => db.doc('projects/pu1').update(c), undo); await safe(p, c => Object.assign(projectById('pu1'), c), undo);
      check(`${vn} E7 the project was ${k} meanwhile (fresh read on save): refused, nothing written`, g.n === e0 && /closed, made inactive, removed or moved out of your teams meanwhile — no units were created/.test(g.t), g);
      await closeAll(p);
    }
    // ======================= F. Limit 200 =======================
    await openUnits(p, 'pu1'); await clearToasts(p);
    await setUnits(p, { count: 201, techs: [{ id: '' }] }); await next(p);
    const g1 = { step: await step(p), t: await toasts(p), rows: (await preview(p)).length };
    await clearToasts(p);
    await setUnits(p, { mode: 'list', list: Array.from({ length: 201 }, (_, i) => 'L' + i).join('\n') }); await next(p);
    const g2 = { step: await step(p), t: await toasts(p) };
    check(`${vn} F1 more than 200 units (201 numbered, or 201 typed lines): refused on the settings step ("At most 200"), no table`,
      g1.step === 0 && /At most 200 units/.test(g1.t) && g1.rows === 0 && g2.step === 0 && /201 units typed — at most 200/.test(g2.t), { g1, g2 });
    await setUnits(p, { mode: 'num', count: 200, prefix: 'Big', trade: 'hvac', days: 26, hour: 7, dur: 15, techs: [{ id: '' }] }); await next(p);
    const g3 = await preview(p);
    check(`${vn} F2 200 units (unassigned — allowed, as in the job form): 200 rows, all ready`, g3 && g3.length === 200 && g3.every(r => r.st === 'ok' && r.tech === ''), g3 && g3.length);
    const n200 = new Set((await notes(p)).map(n => n.id)), a200 = (await audits(p)).length;
    await save(p, 6000);
    const gj = (await pjJobs(p, 'pu1')).filter(j => /^Big \d+$/.test(j.unitLabel));
    const g4 = { n: gj.length, cons: consecutive(gj), un: gj.every(j => j.technicianId === null), open: await formOpen(p), notes: (await notes(p)).filter(n => !n200.has(n.id)).length, au: (await audits(p)).slice(a200) };
    check(`${vn} F3 200 units saved: 200 jobs, consecutive JOB numbers, unassigned (no technician notices), one audit line`,
      g4.n === 200 && g4.cons && g4.un && !g4.open && g4.notes === 0 && g4.au.length === 1 && /200 unit\(s\) added/.test(g4.au[0].what), Object.assign({}, g4, { au: g4.au.length }));
    // ======================= H. Retry after a timeout: only the missing units, never twice =======================
    await addProj(p, 'puR', PROJ('Retry project'));
    for (const how of ['in the same form', 'after closing and opening the form again']) {
      const day = how.startsWith('in') ? 27 : 28;
      const r0 = (await pjJobs(p, 'puR')).length, rn0 = new Set((await notes(p)).map(n => n.id)), ra0 = (await audits(p)).length;
      await openUnits(p, 'puR'); await clearToasts(p);
      await setUnits(p, { count: 3, prefix: 'R' + day, trade: 'hvac', days: day, hour: 9, dur: 60, techs: [{ id: 'u_tech1' }] }); await next(p);
      try { await slow(p, '^jobs/[^/]+$', 2500); await save(p, 2600); }
      finally { await slow(p, null, 0); }
      await W(p, 1500); // the late first write lands now
      const h0 = { n: (await pjJobs(p, 'puR')).length - r0, t: await toasts(p), pv: await preview(p), btn: await safe(p, () => document.querySelector('#overlays [data-pusave]').textContent) };
      check(`${vn} H1 (${how}) the first write (the HIGHEST number, row 3) timed out: row 3 is locked ("Not created yet"), rows 1-2 (never sent) stay editable; the toast says the rest were NOT created yet; the late write lands (1 job)`,
        h0.n === 1 && /0 of 3 unit\(s\) created/.test(h0.t) && h0.pv[2].dis && !h0.pv[0].dis && !h0.pv[1].dis && /Try again \(3 unit\(s\) left\)/.test(h0.btn) && /Not created yet/.test(h0.pv[2].pill), { n: h0.n, t: h0.t, btn: h0.btn, pv: h0.pv.map(r => [r.pill, r.dis]) });
      if (how.startsWith('after')) {
        await closeAll(p); await openUnits(p, 'puR');
        const h1 = await safe(p, () => { const f = document.querySelector('#overlays [data-unitsform]'), r = [...f.querySelectorAll('[data-purow]')]; return { kept: !!f.querySelector('[data-pukept]'), step: [...f.querySelectorAll('.fstep')].findIndex(s => !s.hidden), rows: r.length,
          set: [...f.querySelectorAll('.fstep')][0].querySelectorAll('input:not([disabled]),select:not([disabled]),textarea:not([disabled])').length, dis: r.map(n => [...n.querySelectorAll('input,select')].every(x => x.disabled)) }; });
        check(`${vn} H2 the form opened again: the unfinished save is offered back (kept on this phone), on the table; settings and the tried row 3 locked, rows 1-2 (never sent) editable`, h1.kept && h1.step === 1 && h1.rows === 3 && h1.set === 0 && h1.dis.join() === 'false,false,true', h1);
      }
      await clearToasts(p); await save(p, 2000);
      const rj = (await pjJobs(p, 'puR')).filter(j => j.unitLabel.startsWith('R' + day + ' ')), ev2 = await events(p, rj.map(j => j.id));
      const rn = (await notes(p)).filter(n => !rn0.has(n.id)), ra = (await audits(p)).slice(ra0);
      check(`${vn} H3 (${how}) "Try again": exactly 3 jobs (the late one found, not written twice), consecutive JOB numbers; "created" once each, one notice each, one audit line; the form closes and the kept copy is gone`,
        rj.length === 3 && consecutive(rj) && rj.every(j => ev2[j.id].filter(t => t === 'created').length === 1 && rn.filter(n => n.jobId === j.id).length === 1) && rn.length === 3
        && ra.length === 1 && /3 unit\(s\) added/.test(ra[0].what) && !(await formOpen(p)) && (await safe(p, () => lsGet(puKey('puR')))) === null,
        { n: rj.length, refs: rj.map(j => j.refNumber), ev: rj.map(j => ev2[j.id]), rn: rn.length, ra: ra.map(a => a.what), t: await toasts(p) });
    }
    // ======================= J. Review fixes: JOB-number race, audit line once, restore of all settings, notices not reset, refusal =======================
    // J1: a single job is made (uniqueRef, as the single job form does) while the batch is being written: no JOB number twice.
    await addProj(p, 'puJ', PROJ('Race project'));
    await openUnits(p, 'puJ');
    await setUnits(p, { count: 3, prefix: 'J', trade: 'hvac', days: 31, hour: 9, dur: 60, techs: [{ id: '' }] }); await next(p);
    let j1;
    try {
      await slow(p, '^jobs/[^/]+$', 400);
      j1 = await safe(p, async () => {
        document.querySelector('#overlays [data-unitsform]').requestSubmit();
        const t0 = Date.now(); let first = null;
        while (Date.now() - t0 < 8000) { const d = (await db.collection('jobs').get()).docs.map(x => x.data()).filter(x => x.projectId === 'puJ'); if (d.length) { first = d[0].refNumber; break; } await new Promise(r => setTimeout(r, 20)); }
        const ref = await uniqueRef(null);
        await db.doc('jobs/single_race').set({ refNumber: ref, status: 'assigned', customerId: 'c3', siteAddress: '1 Race St, London, ON', scheduledAt: new Date(Date.now() + 90 * 86400000).toISOString(), durationMin: 60, requiredTrade: 'hvac', jobType: 'repair', priority: 'normal', technicianId: null, createdAt: new Date().toISOString(), createdBy: 'Test' });
        return { first, ref };
      });
      await W(p, 2500);
    } finally { await slow(p, null, 0); }
    const jJ = await pjJobs(p, 'puJ'), jAll = await allJobs(p), jRefs = jAll.map(j => j.refNumber).filter(Boolean), jMax = Math.max(...jJ.map(j => refN(j.refNumber)));
    check(`${vn} J1 a single job made on another device while the batch is written: the batch writes its HIGHEST number first, the single job gets a number above the batch — no JOB number twice`,
      jJ.length === 3 && consecutive(jJ) && refN(j1.first) === jMax && refN(j1.ref) > jMax && new Set(jRefs).size === jRefs.length, { j1, batch: jJ.map(j => j.refNumber), dup: jRefs.filter((r, i) => jRefs.indexOf(r) !== i) });
    await safe(p, () => { delete db.cols.jobs.single_race; S.jobs = S.jobs.filter(j => j.id !== 'single_race'); });
    await closeAll(p);
    // J1b (review W1, owner decision "automatic job numbers"): the REAL single job form, opened with a number proposed from older
    // data (= the batch's LOWEST number), is saved while the batch is being written: it gets a number above the whole batch, the
    // user is told the new number, and no JOB number is used twice.
    await addProj(p, 'puJb', PROJ('Race project B'));
    await openUnits(p, 'puJb'); await clearToasts(p);
    await setUnits(p, { count: 3, prefix: 'Jb', trade: 'hvac', days: 37, hour: 9, dur: 60, techs: [{ id: '' }] }); await next(p);
    let j1b;
    try {
      await slow(p, '^jobs/[^/]+$', 400);
      j1b = await safe(p, async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms)), stale = nextRef();
        document.querySelector('#overlays [data-unitsform]').requestSubmit();
        const t0 = Date.now(); let first = null;
        while (Date.now() - t0 < 8000) { const d = (await db.collection('jobs').get()).docs.map(x => x.data()).filter(x => x.projectId === 'puJb'); if (d.length) { first = d[0].refNumber; break; } await sleep(20); }
        openJobForm(); await sleep(300);
        const f = [...document.querySelectorAll('#overlays form')].pop();
        f.refNumber.value = stale; f.customerId.value = 'c3'; f.customerId.dispatchEvent(new Event('change'));
        f.siteAddress.value = '2 Race St, London, ON'; f.siteAddress.dispatchEvent(new Event('input', { bubbles: true }));
        const d = new Date(Date.now() + 91 * 86400000); d.setHours(10, 0, 0, 0); f.scheduledAt.value = toLocalInput(d.toISOString()); f.scheduledAt.dispatchEvent(new Event('change'));
        f.requestSubmit();
        let ref = null; const t1 = Date.now();
        while (Date.now() - t1 < 8000) { const d2 = (await db.collection('jobs').get()).docs.map(x => x.data()).filter(x => x.siteAddress === '2 Race St, London, ON'); if (d2.length) { ref = d2[0].refNumber; break; } await sleep(20); }
        await sleep(300);
        return { stale, first, ref, t: [...document.querySelectorAll('.toast')].map(x => x.textContent.trim()).join(' | ') };
      });
      await W(p, 2500);
    } finally { await slow(p, null, 0); }
    {
      const bJ = await pjJobs(p, 'puJb'), all = await allJobs(p), refs = all.map(j => j.refNumber).filter(Boolean), bMax = Math.max(...bJ.map(j => refN(j.refNumber)));
      check(`${vn} J1b the single job FORM with a stale proposed number (= the batch's lowest) saved mid-batch: it gets a number above the whole batch, the user is told the new number ("The number shown was taken meanwhile — this job gets JOB-x."), no JOB number twice`,
        j1b && !j1b.err && bJ.length === 3 && consecutive(bJ) && refN(j1b.stale) === Math.min(...bJ.map(j => refN(j.refNumber))) && refN(j1b.ref) > bMax && new Set(refs).size === refs.length
        && new RegExp(`The number shown was taken meanwhile — this job gets ${j1b.ref}\\.`).test(j1b.t) && !/already used/.test(j1b.t), { j1b, batch: bJ.map(j => j.refNumber), dup: refs.filter((r, i) => refs.indexOf(r) !== i) });
    }
    await closeAll(p);
    // J1c (review W1, bulk path): a job with the batch's LOWEST number lands on the server BEFORE the batch's first (highest) write
    // landed. The batch reads the numbers again after its first write and gives the units not written yet new numbers: no JOB number twice.
    await addProj(p, 'puJc', PROJ('Race project C'));
    await openUnits(p, 'puJc'); await clearToasts(p);
    await setUnits(p, { count: 3, prefix: 'Jc', trade: 'hvac', days: 38, hour: 9, dur: 60, techs: [{ id: '' }] }); await next(p);
    let j1c;
    try {
      await slow(p, '^jobs/[^/]+$', 600);
      j1c = await safe(p, async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms)), key = puKey('puJc');
        document.querySelector('#overlays [data-unitsform]').requestSubmit();
        const t0 = Date.now(); let rows = null;
        while (Date.now() - t0 < 8000) { try { const k = JSON.parse(localStorage.getItem(key) || 'null'); if (k && k.rows.some(r => r.tried)) { rows = k.rows; break; } } catch (e) {} await sleep(5); }
        const low = rows ? rows.map(r => r.ref).sort((a, b) => parseInt(a.replace(/\D/g, ''), 10) - parseInt(b.replace(/\D/g, ''), 10))[0] : null;
        if (low) await window.__origDoc.call(db, 'jobs/single_race_c').set({ refNumber: low, status: 'assigned', customerId: 'c3', siteAddress: '3 Race St, London, ON', scheduledAt: new Date(Date.now() + 92 * 86400000).toISOString(), durationMin: 60, requiredTrade: 'hvac', jobType: 'repair', priority: 'normal', technicianId: null, createdAt: new Date().toISOString(), createdBy: 'Test' });
        return { low, planned: rows && rows.map(r => r.ref) };
      });
      await W(p, 3000);
    } finally { await slow(p, null, 0); }
    {
      const cJ = await pjJobs(p, 'puJc'), all = await allJobs(p), refs = all.map(j => j.refNumber).filter(Boolean);
      check(`${vn} J1c a job took the batch's lowest number before the batch's first write landed: the batch renumbers its unwritten units — 3 jobs, none with that number, no JOB number twice; form closed`,
        j1c && !j1c.err && j1c.low && cJ.length === 3 && cJ.every(j => j.refNumber !== j1c.low) && new Set(refs).size === refs.length && !(await formOpen(p)),
        { j1c, batch: cJ.map(j => j.refNumber), dup: refs.filter((r, i) => refs.indexOf(r) !== i) });
    }
    await safe(p, () => { delete db.cols.jobs.single_race_c; S.jobs = S.jobs.filter(j => j.id !== 'single_race_c'); });
    await closeAll(p);
    // J1d: a single job whose first save was refused keeps ITS OWN number on the retry, even when a higher number appeared meanwhile.
    await safe(p, () => openJobForm()); await W(p, 400); await clearToasts(p);
    await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.customerId.value = 'c3'; f.customerId.dispatchEvent(new Event('change'));
      f.siteAddress.value = '4 Own St, London, ON'; f.siteAddress.dispatchEvent(new Event('input', { bubbles: true }));
      const d = new Date(Date.now() + 93 * 86400000); d.setHours(10, 0, 0, 0); f.scheduledAt.value = toLocalInput(d.toISOString()); f.scheduledAt.dispatchEvent(new Event('change')); });
    let j1d;
    try {
      await safe(p, () => { window.__denyOrig = MemDB.prototype.doc; MemDB.prototype.doc = function (path) { const d = window.__denyOrig.call(this, path);
        if (/^jobs\/[^/]+$/.test(path)) d.set = () => Promise.reject(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' })); return d; }; });
      await safe(p, () => [...document.querySelectorAll('#overlays form')].pop().requestSubmit()); await W(p, 1200);
    } finally { await safe(p, () => { if (window.__denyOrig) { MemDB.prototype.doc = window.__denyOrig; window.__denyOrig = null; } }); }
    {
      const own = await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); return f && f._cids && f._cids.job ? f._cids.job.ref : null; });
      const hi = own ? 'JOB-' + (refN(own) + 50) : null;
      if (hi) await safe(p, async x => { await db.doc('jobs/own_high').set({ refNumber: x, status: 'assigned', customerId: 'c3', siteAddress: '5 High St, London, ON', scheduledAt: new Date(Date.now() + 94 * 86400000).toISOString(), durationMin: 60, requiredTrade: 'hvac', jobType: 'repair', priority: 'normal', technicianId: null, createdAt: new Date().toISOString(), createdBy: 'Test' }); }, hi);
      const other = own ? await safe(p, x => uniqueRef(x), own) : null;
      await clearToasts(p);
      await safe(p, () => [...document.querySelectorAll('#overlays form')].pop().requestSubmit()); await W(p, 1500);
      const made = (await allJobs(p)).filter(j => j.siteAddress === '4 Own St, London, ON');
      j1d = { own, hi, other, made: made.map(j => j.refNumber), t: await toasts(p) };
      check(`${vn} J1d a single job refused on the first save: the retry keeps its own number (${own}) although a higher one (${hi}) appeared meanwhile — one job, no "this job gets" message; a stranger's number that low would be renumbered`,
        own && made.length === 1 && made[0].refNumber === own && refN(other) > refN(hi) && !/this job gets/.test(j1d.t), j1d);
    }
    await safe(p, () => { delete db.cols.jobs.own_high; S.jobs = S.jobs.filter(j => j.id !== 'own_high'); });
    await closeAll(p);
    // J2: the audit line write times out (it lands late); "Try again" finds it: exactly ONE line, same record as auditAdd.
    await addProj(p, 'puA', PROJ('Audit retry project'));
    await openUnits(p, 'puA'); await clearToasts(p);
    await setUnits(p, { count: 2, prefix: 'A', trade: 'hvac', days: 32, hour: 9, dur: 60, techs: [{ id: '' }] }); await next(p);
    try { await slow(p, '^auditlog/', 2500); await save(p, 2600); } finally { await slow(p, null, 0); }
    await W(p, 1500); // the late audit write lands now
    const auA = async () => (await audits(p)).filter(a => a.projectId === 'puA');
    const j2a = { open: await formOpen(p), t: await toasts(p), n: (await auA()).length, jobs: (await pjJobs(p, 'puA')).length };
    await clearToasts(p); await save(p, 2000);
    const j2b = { open: await formOpen(p), lines: await auA(), kept: await safe(p, () => lsGet(puKey('puA'))) };
    check(`${vn} J2 audit line timed out (landed late), then "Try again": exactly 1 audit line "2 unit(s) added", same fields as auditAdd (at, by, byId, type, projectId, what); form closed`,
      j2a.open && j2a.jobs === 2 && /follow-up steps/.test(j2a.t) && j2a.n === 1 && !j2b.open && j2b.kept === null && j2b.lines.length === 1 && /2 unit\(s\) added to the project Audit retry project/.test(j2b.lines[0].what)
      && Object.keys(j2b.lines[0]).sort().join() === 'at,by,byId,projectId,type,what', { j2a, j2b });
    // J3: a kept batch opened again shows ALL its settings (trade, job type, priority, licence, start, length, gap, split, supervisor),
    // even when the company's default trade is another one.
    await addProj(p, 'puK', PROJ('Restore project'));
    await openUnits(p, 'puK');
    await setUnits(p, { count: 2, prefix: 'K', trade: 'hvac', need: 'G3', days: 33, hour: 10, min: 30, dur: 45, gap: 15, dist: 'alt', techs: [{ id: 'u_appr', sup: 'u_super', stype: 'direct' }, { id: 'u_tech1' }] });
    await safe(p, () => { const f = document.querySelector('#overlays [data-unitsform]'), ch = n => n.dispatchEvent(new Event('change', { bubbles: true })); f.jobType.value = 'repair'; ch(f.jobType); f.priority.value = 'high'; ch(f.priority); });
    await next(p);
    try { await slow(p, '^jobs/[^/]+$', 2500); await save(p, 2600); } finally { await slow(p, null, 0); }
    await W(p, 1500);
    await closeAll(p);
    let j3;
    try {
      await safe(p, () => { window.__theme0 = S.config.activeTheme; S.config.activeTheme = 'handyman'; });
      await openUnits(p, 'puK');
      j3 = await safe(p, () => { const f = document.querySelector('#overlays [data-unitsform]'), r = [...f.querySelectorAll('[data-putech]')], v = (x, k) => x.querySelector(`[data-tk="${k}"]`);
        return { kept: !!f.querySelector('[data-pukept]'), defTrade: defaultTrade(), trade: f.requiredTrade.value, jobType: f.jobType.value, priority: f.priority.value, need: f.requiredLicence.value, start: f.start.value, dur: f.durationMin.value, gap: f.gap.value, dist: f.dist.value,
          techs: r.map(x => [v(x, 'tech').value, v(x, 'sup').value, v(x, 'stype').value, [...x.querySelectorAll('[data-tksup]')].every(y => !y.hidden)]) }; });
    } finally { await safe(p, () => { S.config.activeTheme = window.__theme0; }); }
    const j3start = await safe(p, () => { const d = new Date(); d.setDate(d.getDate() + 33); d.setHours(10, 30, 0, 0); return toLocalInput(d.toISOString()); });
    check(`${vn} J3 kept batch opened again: trade (hvac, not the default ${j3 && j3.defTrade}), job type, priority, licence, first visit, length, gap, split and the G3's supervisor fields (shown) are restored`,
      j3 && j3.kept && j3.defTrade === 'handyman' && j3.trade === 'hvac' && j3.jobType === 'repair' && j3.priority === 'high' && j3.need === 'G3' && j3.start === j3start && j3.dur === '45' && j3.gap === '15' && j3.dist === 'alt'
      && JSON.stringify(j3.techs) === JSON.stringify([['u_appr', 'u_super', 'direct', true], ['u_tech1', '', '', false]]), { j3, j3start });
    await clearToasts(p); await save(p, 2000);
    const jK = await pjJobs(p, 'puK');
    check(`${vn} J3b "Try again" on the restored batch: 2 jobs (never twice) with the saved settings (repair, high, 45 min)`, jK.length === 2 && !(await formOpen(p)) && jK.every(j => j.jobType === 'repair' && j.priority === 'high' && j.durationMin === 45 && j.requiredTrade === 'hvac'), jK.map(j => [j.refNumber, j.jobType, j.priority, j.durationMin]));
    // J4: the page "closes" while the technician notice is being written (the copy kept on this phone at that moment is put back).
    // Opening the batch again must READ the notice first, never set() it again: the technician's "read" mark stays.
    await addProj(p, 'puN', PROJ('Notice project'));
    await openUnits(p, 'puN');
    await setUnits(p, { count: 1, prefix: 'N', trade: 'hvac', days: 34, hour: 9, dur: 60, techs: [{ id: 'u_tech1' }] }); await next(p);
    let snap;
    try {
      await slow(p, '^notifications/', 800);
      snap = await safe(p, async () => {
        const key = puKey('puN'); document.querySelector('#overlays [data-unitsform]').requestSubmit();
        let last = null; const t0 = Date.now();
        while (Date.now() - t0 < 8000) {
          const ids = new Set((await db.collection('jobs').get()).docs.filter(d => d.data().projectId === 'puN').map(d => d.id));
          if ((await db.collection('notifications').get()).docs.some(d => ids.has(d.data().jobId))) break;
          const v = localStorage.getItem(key); if (v) last = v;
          await new Promise(r => setTimeout(r, 10));
        }
        return last;
      });
      await W(p, 1500);
    } finally { await slow(p, null, 0); }
    const nJ = await pjJobs(p, 'puN'), nId = nJ[0] && nJ[0].id, snapRow = (() => { try { return JSON.parse(snap).rows[0]; } catch (e) { return null; } })();
    await safe(p, async x => { await db.doc('notifications/nb_' + x.id).update({ readBy: ['u_tech1'] }); localStorage.setItem(puKey('puN'), x.snap); }, { id: nId, snap });
    await closeAll(p); await openUnits(p, 'puN'); await clearToasts(p); await save(p, 2000);
    const j4 = { notes: (await notes(p)).filter(n => n.jobId === nId), ev: (await events(p, [nId]))[nId], au: (await audits(p)).filter(a => a.projectId === 'puN').length, open: await formOpen(p), kept: await safe(p, () => lsGet(puKey('puN'))) };
    check(`${vn} J4 each follow-up is marked tried and kept BEFORE its write; opened again after the page closed mid-notice: the notice is read, not set again (read mark kept), 1 notice, 1 "created" entry, 1 audit line`,
      nJ.length === 1 && snapRow && snapRow.fuT && snapRow.fuT.nt === true && j4.notes.length === 1 && JSON.stringify(j4.notes[0].readBy) === '["u_tech1"]' && j4.ev.filter(t => t === 'created').length === 1 && j4.au === 1 && !j4.open && j4.kept === null,
      { snapFuT: snapRow && snapRow.fuT, readBy: j4.notes.map(n => n.readBy), ev: j4.ev, au: j4.au, open: j4.open });
    // J5: the server REFUSES a unit (permission-denied): the toast says so and not to keep pressing Try again.
    await addProj(p, 'puH', PROJ('Refused project'));
    await openUnits(p, 'puH'); await clearToasts(p);
    await setUnits(p, { count: 2, prefix: 'X', trade: 'hvac', days: 35, hour: 9, dur: 60, techs: [{ id: '' }] }); await next(p);
    try {
      await safe(p, () => { window.__refOrig = MemDB.prototype.doc; MemDB.prototype.doc = function (path) { const d = window.__refOrig.call(this, path);
        if (/^jobs\/[^/]+$/.test(path)) d.set = () => Promise.reject(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' })); return d; }; });
      await save(p, 1500);
    } finally { await safe(p, () => { if (window.__refOrig) { MemDB.prototype.doc = window.__refOrig; window.__refOrig = null; } }); }
    const j5 = { t: await toasts(p), n: (await pjJobs(p, 'puH')).length };
    check(`${vn} J5 a unit refused by the server: the toast says the server refused it and not to keep pressing Try again (no "press Try again"); nothing written`,
      j5.n === 0 && /The server refused JOB-\d+ \(row \d+\) — it was NOT created/.test(j5.t) && /Don't keep pressing Try again/.test(j5.t) && !/press Try again \(nothing is created twice\)/.test(j5.t), j5);
    // J5b (review S3): nothing was written, so the refused row is NOT locked as "tried": every row stays editable (kept so too).
    const j5b = { pv: await preview(p), kept: await safe(p, () => JSON.parse(lsGet(puKey('puH'))).rows.map(r => r.tried)) };
    check(`${vn} J5b after a hard refusal the refused row is not "tried": both rows editable, kept on this phone as not tried`,
      j5b.pv && j5b.pv.length === 2 && j5b.pv.every(r => !r.dis) && JSON.stringify(j5b.kept) === '[false,false]', j5b);
    // J5c (review W2): "Try again" locks every row input while the save runs (an edit typed meanwhile can't be dropped); then both are created.
    // The fresh project read is slowed, so the form is looked at BEFORE any write (re-review W2: the lock after the writes can't
    // hide a missing early one). The early lockAll and holdAll run in the same synchronous step, so this checks them together.
    let j5c;
    try {
      await slowGet(p, '^projects/[^/]+$', 600);
      j5c = await safe(p, async () => { const f = document.querySelector('#overlays [data-unitsform]'); f.requestSubmit();
        await new Promise(r => setTimeout(r, 250));
        return [...f.querySelectorAll('[data-purow] [data-rk]')].every(x => x.disabled) && !(await db.collection('jobs').get()).docs.some(d => d.data().projectId === 'puH'); });
      await W(p, 2500);
    } finally { await slowGet(p, null, 0); }
    const j5d = { n: (await pjJobs(p, 'puH')).length, open: await formOpen(p) };
    check(`${vn} J5c "Try again" after the refusal: every row input is disabled while the save runs; then both units are created and the form closes`, j5c === true && j5d.n === 2 && !j5d.open, { j5c, j5d });
    await closeAll(p); await safe(p, () => puKeep('puH', null));
    // J5e (re-review W1): run 1 times out (its write lands later); on "Try again" the read finds nothing, then run 1's write lands and
    // this write is REFUSED (the server's update rule). The unit stays "tried" (locked, kept so), and the toast does not say "NOT
    // created". The next "Try again" (still refused for writes) reads first, finds the job: 1 job, its follow-ups exactly once.
    await addProj(p, 'puW', PROJ('Late refused project'));
    await openUnits(p, 'puW'); await clearToasts(p);
    await setUnits(p, { count: 1, prefix: 'W', trade: 'hvac', days: 37, hour: 9, dur: 60, techs: [{ id: '' }] }); await next(p);
    const denyJobs = late => safe(p, late => { window.__wOrig = MemDB.prototype.doc; MemDB.prototype.doc = function (path) { const d = window.__wOrig.call(this, path);
      if (/^jobs\/[^/]+$/.test(path)) { const s0 = d.set;
        d.set = late ? (data => { window.__late = () => s0(data); return new Promise(() => {}); })
          : (async () => { if (window.__late) { const l = window.__late; window.__late = null; await l(); } throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }); }); }
      return d; }; }, late);
    const undeny = () => safe(p, () => { if (window.__wOrig) { MemDB.prototype.doc = window.__wOrig; window.__wOrig = null; } });
    let j5e;
    try {
      await denyJobs(true); await save(p, 2200); await undeny();
      const n1 = (await pjJobs(p, 'puW')).length;
      await denyJobs(false); await clearToasts(p); await save(p, 1500);
      j5e = { n1, n2: (await pjJobs(p, 'puW')).length, t: await toasts(p), pv: await preview(p), kept: await safe(p, () => JSON.parse(lsGet(puKey('puW'))).rows.map(r => r.tried)) };
      await clearToasts(p); await save(p, 2000);
    } finally { await undeny(); await safe(p, () => { window.__late = null; }); }
    {
      const wJ = await pjJobs(p, 'puW'), ev = wJ.length ? (await events(p, [wJ[0].id]))[wJ[0].id] : [], au = (await audits(p)).filter(a => a.projectId === 'puW');
      check(`${vn} J5e an earlier timed-out try lands, then this write is refused: the unit stays "tried" (locked, kept so), the toast says it may have reached the server (not "NOT created")`,
        j5e && j5e.n1 === 0 && j5e.n2 === 1 && j5e.pv.length === 1 && j5e.pv[0].dis && JSON.stringify(j5e.kept) === '[true]' && /may still have reached the server/.test(j5e.t) && !/it was NOT created/.test(j5e.t), j5e);
      check(`${vn} J5f the next "Try again" (writes still refused) reads first and finds the job: 1 job, 1 "created" entry, 1 audit line, form closed`,
        wJ.length === 1 && ev.filter(t => t === 'created').length === 1 && au.length === 1 && !(await formOpen(p)), { n: wJ.length, ev, au: au.length, t: await toasts(p) });
    }
    await closeAll(p); await safe(p, () => puKeep('puW', null));
    // K (review item 3, owner decision): after a timeout only the TRIED rows are locked. 9 units (rows 1-3 Jordan Cole, 4-6 Alex
    // Kim, 7-9 unassigned), written highest first: 9, 8, 7 created, row 6 times out (lands late), rows 1-5 never sent. Alex Kim's
    // TSSA number removed on the server: rows 4-5 "Can't save" but editable; changed to Unassigned → Try again creates them all.
    await addProj(p, 'puL', PROJ('Partial lock project'));
    await openUnits(p, 'puL'); await clearToasts(p);
    await setUnits(p, { count: 9, prefix: 'L', trade: 'hvac', days: 36, hour: 9, dur: 60, techs: [{ id: 'u_tech1' }, { id: 'u_appr', sup: 'u_super', stype: 'direct' }, { id: '' }] }); await next(p);
    const k0 = await preview(p);
    let k1, k2, kBefore;
    try {
      await safe(p, () => { window.__kOrig = MemDB.prototype.doc; window.__kN = 0; MemDB.prototype.doc = function (path) { const d = window.__kOrig.call(this, path);
        if (/^jobs\/[^/]+$/.test(path)) { const s0 = d.set; d.set = data => { window.__kN++; return window.__kN === 4 ? new Promise(r => setTimeout(() => r(s0(data)), 2500)) : s0(data); }; } return d; }; });
      await save(p, 2600);
    } finally { await safe(p, () => { if (window.__kOrig) { MemDB.prototype.doc = window.__kOrig; window.__kOrig = null; } }); }
    await W(p, 1500); // row 6 lands late
    try {
      kBefore = (await pjJobs(p, 'puL')).map(j => JSON.stringify(j)).sort();
      await safe(p, async () => { await db.doc('users/u_appr').update({ tssaCertNumber: '' }); });
      await clearToasts(p); await save(p, 2000);
      k1 = { pv: await preview(p), t: await toasts(p), n: (await pjJobs(p, 'puL')).length };
      for (const i of [3, 4]) await setRow(p, i, { tech: '' });
      k2 = { pv: await preview(p), kept: await safe(p, () => JSON.parse(lsGet(puKey('puL'))).rows.filter(r => r.i === 3 || r.i === 4).map(r => r.job.technicianId)) };
      await clearToasts(p); await save(p, 2000);
    } finally { await safe(p, async () => { await db.doc('users/u_appr').update({ tssaCertNumber: 'TEST-000178' }); userById('u_appr').tssaCertNumber = 'TEST-000178'; }); }
    const kJ = (await pjJobs(p, 'puL')).sort((x, y) => refN(x.refNumber) - refN(y.refNumber)), kAfter = new Set(kJ.map(j => JSON.stringify(j)));
    check(`${vn} K1 timeout on row 6 (written 4th, highest first): rows 7-9 created, row 6 tried (locked), rows 1-5 never sent (editable)`,
      k0 && k0.length === 9 && kBefore.length === 4 && k1.pv[5].dis && k1.pv.slice(6).every(r => r.dis && r.st === 'created') && k1.pv.slice(0, 5).every(r => !r.dis), { before: kBefore.length, pv: k1 && k1.pv.map(r => [r.st, r.dis]) });
    check(`${vn} K2 TSSA removed on the server: on "Try again" rows 4-5 (Alex Kim, never sent) are "Can't save" (No TSSA number) and still editable; row 6 found created; nothing more written`,
      k1.n === 4 && k1.pv.slice(3, 5).every(r => r.st === 'fail' && !r.dis && /No TSSA number: Alex Kim/.test(r.msg)) && k1.pv[5].st === 'created' && /can't be saved — no more units were created/.test(k1.t), { n: k1.n, t: k1.t, pv: k1.pv.slice(3, 6).map(r => [r.st, r.dis, r.msg.slice(0, 50)]) });
    check(`${vn} K3 rows 4-5 changed to Unassigned: ready again, and the change is kept on this phone`, k2.pv.slice(3, 5).every(r => r.st === 'ok' && r.tech === '') && JSON.stringify(k2.kept) === '[null,null]', { pv: k2.pv.slice(3, 5).map(r => [r.st, r.tech]), kept: k2.kept });
    check(`${vn} K4 "Try again": all 9 created, consecutive JOB numbers, no JOB number twice; rows 4-5 unassigned; rows 6-9 exactly as before (unchanged); form closed`,
      kJ.length === 9 && consecutive(kJ) && kBefore.every(x => kAfter.has(x)) && kJ.slice(3, 5).every(j => j.technicianId === null && !j.supervisorId) && kJ.slice(0, 3).every(j => j.technicianId === 'u_tech1') && kJ[5].technicianId === 'u_appr' && !(await formOpen(p)),
      { n: kJ.length, refs: kJ.map(j => j.refNumber), tech: kJ.map(j => j.technicianId), same: kBefore.filter(x => kAfter.has(x)).length });
    // ======================= L. Joint P3+P4 review fixes =======================
    // L1 (W1): the project is read again after the first write and after every 10 writes from then on. 13 units, highest first;
    // the project is made inactive (database only) right after the 5th write: the check after write 11 stops the batch — 11
    // created, 2 never written, "no more units were created". (Old code: all 13 written into the inactive project.) The audit
    // line write is slowed (times out) so the kept batch still has a follow-up to finish (L3).
    await addProj(p, 'puWs', PROJ('Write-stop project'));
    await openUnits(p, 'puWs'); await clearToasts(p);
    await setUnits(p, { count: 13, prefix: 'W', trade: 'hvac', days: 40, hour: 9, dur: 30, techs: [{ id: '' }] }); await next(p);
    let l1;
    try {
      await safe(p, () => { window.__lOrig = MemDB.prototype.doc; window.__lN = 0; MemDB.prototype.doc = function (path) { const d = window.__lOrig.call(this, path);
        if (/^jobs\/[^/]+$/.test(path)) { const s0 = d.set; d.set = data => { window.__lN++; const n = window.__lN, r = s0(data);
          return n === 5 ? Promise.resolve(r).then(async x => { await db.doc('projects/puWs').update({ active: false }); return x; }) : r; }; }
        if (/^auditlog\/pu_/.test(path)) { const s1 = d.set; d.set = data => new Promise(r => setTimeout(() => r(s1(data)), 2500)); }
        return d; }; });
      await save(p, 2500);
      l1 = { n: (await pjJobs(p, 'puWs')).length, t: await toasts(p), open: await formOpen(p), kept: await safe(p, () => !!lsGet(puKey('puWs'))),
        mode: await safe(p, () => { const f = document.querySelector('#overlays [data-unitsform]'); return f && { btn: f.querySelector('[data-pusave]').textContent.trim(), msg: !!f.querySelector('[data-punonewmsg]'), kt: (f.querySelector('[data-pukepttxt]') || {}).textContent || '' }; }) };
    } finally { await safe(p, () => { if (window.__lOrig) { MemDB.prototype.doc = window.__lOrig; window.__lOrig = null; } }); }
    await W(p, 1500); // the slowed audit line lands now
    check(`${vn} L1 (W1) project made inactive after the 5th write: the re-read after write 11 stops the batch — 11 created, 2 not, "no more units were created"; the batch is kept`,
      l1.n === 11 && /no more units were created/.test(l1.t) && /11 of 13 unit\(s\) created/.test(l1.t) && l1.open && l1.kept, l1);
    // L1c (re-review W2): after that stop the form is redrawn in "Finish" mode (the project is inactive now): button "Finish" and the
    // "no new units" box.
    check(`${vn} L1c (re-review W2) after the stop the form is redrawn in "Finish" mode: button "Finish", the "no new units" box shown`,
      l1.mode && l1.mode.btn === 'Finish' && l1.mode.msg, l1.mode);
    // L1b (W1): closed right after the FIRST write: the re-read after write 1 stops it (1 of 3 created).
    await closeAll(p);
    await addProj(p, 'puWs1', PROJ('Write-stop first'));
    await openUnits(p, 'puWs1'); await clearToasts(p);
    await setUnits(p, { count: 3, prefix: 'W1', trade: 'hvac', days: 41, hour: 9, dur: 30, techs: [{ id: '' }] }); await next(p);
    let l1b;
    try {
      await safe(p, () => { window.__lOrig = MemDB.prototype.doc; window.__lN = 0; MemDB.prototype.doc = function (path) { const d = window.__lOrig.call(this, path);
        if (/^jobs\/[^/]+$/.test(path)) { const s0 = d.set; d.set = data => { window.__lN++; const n = window.__lN, r = s0(data);
          return n === 1 ? Promise.resolve(r).then(async x => { await db.doc('projects/puWs1').update({ status: 'closed' }); return x; }) : r; }; }
        return d; }; });
      await save(p, 2500);
      l1b = { n: (await pjJobs(p, 'puWs1')).length, t: await toasts(p), lock: await safe(p, () => ACTIVE_KEYS.has('proj:puWs1')) };
    } finally { await safe(p, () => { if (window.__lOrig) { MemDB.prototype.doc = window.__lOrig; window.__lOrig = null; } }); }
    check(`${vn} L1b (W1) project closed right after the first write: the re-read after write 1 stops it — 1 of 3 created, "no more units were created"`,
      l1b.n === 1 && /closed, made inactive, removed or moved out of your teams meanwhile — no more units were created/.test(l1b.t) && /1 of 3 unit\(s\) created/.test(l1b.t) && l1b.lock === false, l1b);
    await closeAll(p);
    // L2 (W2): the kept batch of the now inactive project: "Add units" stays hidden, "Unfinished units save" opens it; the form says
    // in simple words that no new units can be added; "Finish" + "Forget it"; every row locked.
    await safe(p, () => Object.assign(projectById('puWs'), { active: false }));
    await safe(p, () => openProject('puWs')); await W(p, 300);
    const l2 = await safe(p, () => ({ add: !!document.querySelector('#pjAddUnits'), job: !!document.querySelector('#pjAddJob'), kept: !!document.querySelector('#pjUnitsKept') }));
    await safe(p, () => { const x = document.querySelector('#pjUnitsKept'); if (x) x.click(); }); await W(p, 400);
    const l2f = await safe(p, () => { const f = document.querySelector('#overlays [data-unitsform]'); if (!f) return null; const rows = [...f.querySelectorAll('[data-purow]')];
      return { msg: (f.querySelector('[data-punonewmsg]') || {}).textContent || '', btn: f.querySelector('[data-pusave]').textContent.trim(), forget: f.querySelectorAll('[data-punonew] [data-puforget]').length,
        rowsLocked: rows.every(n => [...n.querySelectorAll('[data-rk]')].every(x => x.disabled)), created: f.querySelectorAll('[data-pucreated]').length, n: rows.length,
        kt: (f.querySelector('[data-pukepttxt]') || {}).textContent || '' }; });
    check(`${vn} L2 (W2) inactive project with a kept batch: no "Add units" / "Add job", "Unfinished units save" opens the kept batch; it says "This project is inactive, so no new units can be added", button "Finish", "Forget it" next to it, every row locked`,
      !l2.add && !l2.job && l2.kept && l2f && /This project is inactive, so no new units can be added/.test(l2f.msg) && l2f.btn === 'Finish' && l2f.forget === 1 && l2f.rowsLocked && l2f.created === 11 && l2f.n === 13, { l2, l2f });
    check(`${vn} L2b (review S1) "Finish" mode: the step-0 kept text says no new units can be created and does not say "Try again"`,
      l2f && /no new units can be created/.test(l2f.kt) && !/Try again/.test(l2f.kt), l2f && l2f.kt);
    // L3 (W2 + W4 + W1 lock): "Finish": while it runs "Forget it" is disabled (a click does nothing) and the project lock
    // proj:puWs is held; it writes NO new unit, the audit line exists once (found, not written twice), the toast says why.
    const lAu0 = (await audits(p)).filter(a => a.projectId === 'puWs').length;
    let l3;
    try {
      await slowGet(p, '^auditlog/', 800); await clearToasts(p);
      l3 = await safe(p, async () => { const f = document.querySelector('#overlays [data-unitsform]'); f.requestSubmit(); await new Promise(r => setTimeout(r, 250));
        const fg = [...f.querySelectorAll('[data-puforget]')], o = { forgetOff: fg.length > 0 && fg.every(x => x.disabled), lock: ACTIVE_KEYS.has('proj:puWs') };
        fg.forEach(x => x.click()); await new Promise(r => setTimeout(r, 200)); o.confirm = !!document.querySelector('.modal.dialog');
        await new Promise(r => setTimeout(r, 2500)); o.after = [...f.querySelectorAll('[data-puforget]')].every(x => !x.disabled); o.open = f.isConnected; o.lockAfter = ACTIVE_KEYS.has('proj:puWs'); return o; });
    } finally { await slowGet(p, null, 0); }
    const l3b = { n: (await pjJobs(p, 'puWs')).length, au: (await audits(p)).filter(a => a.projectId === 'puWs'), t: await toasts(p) };
    check(`${vn} L3 (W2/W4) "Finish" on the inactive project: "Forget it" disabled while it runs (click ignored) and the project lock held; no new unit written; one audit line (11 units); the toast says no new units can be added`,
      l3 && l3.forgetOff && l3.lock && !l3.confirm && l3.after && l3.open && !l3.lockAfter && l3b.n === 11 && l3b.au.length === 1 && lAu0 === 1 && /11 unit\(s\) added/.test(l3b.au[0].what)
      && /This project is inactive, so no new units can be added\. 11 of 13 unit\(s\) were created\. Their follow-up steps are saved/.test(l3b.t), { l3, n: l3b.n, au: l3b.au.length, lAu0, t: l3b.t });
    // L2c (fix round 3): "Finish" mode wording — the step-0 kept text gives the real reason ("inactive", not "closed or inactive",
    // like the step-1 box); the step-1 box and the Finish toast say "remove the unfinished save from this phone" (no "drop").
    check(`${vn} L2c (fix round 3) "Finish" mode: step-0 text "This project is inactive, so no new units can be created"; the box and the Finish toast say "Forget it" removes the unfinished save from this phone`,
      l2f && /This project is inactive, so no new units can be created/.test(l2f.kt) && !/closed or inactive/.test(l2f.kt)
      && /Press “Forget it” to remove the unfinished save from this phone\./.test(l2f.msg) && /press “Forget it” to remove the unfinished save from this phone\./.test(l3b.t) && !/\bdrop\b/.test(l2f.msg + l3b.t), { kt: l2f && l2f.kt, msg: l2f && l2f.msg, t: l3b.t });
    // L5 (re-review W2): the mode is the one the form was drawn in. The project becomes active again (live sync) while the form shows
    // "Finish": pressing "Finish" redraws it as "Try again (2 unit(s) left)" and writes NOTHING. Made inactive again: pressing
    // "Try again" redraws "Finish" and writes nothing.
    const l5 = {};
    await safe(p, async () => { await db.doc('projects/puWs').update({ active: true }); projectById('puWs').active = true; }); await clearToasts(p);
    await save(p, 1200);
    l5.a = { n: (await pjJobs(p, 'puWs')).length, t: await toasts(p), btn: await safe(p, () => document.querySelector('#overlays [data-unitsform] [data-pusave]').textContent.trim()),
      msg: await safe(p, () => !!document.querySelector('#overlays [data-unitsform] [data-punonewmsg]')), free: await safe(p, () => [...document.querySelectorAll('#overlays [data-unitsform] [data-purow]')].filter(n => !n.querySelector('[data-rk="label"]').disabled).length) };
    await safe(p, async () => { await db.doc('projects/puWs').update({ active: false }); projectById('puWs').active = false; }); await clearToasts(p);
    await save(p, 1200);
    l5.b = { n: (await pjJobs(p, 'puWs')).length, t: await toasts(p), btn: await safe(p, () => document.querySelector('#overlays [data-unitsform] [data-pusave]').textContent.trim()),
      msg: await safe(p, () => !!document.querySelector('#overlays [data-unitsform] [data-punonewmsg]')) };
    check(`${vn} L5 (re-review W2) "Finish" pressed after the project became active again: redrawn as "Try again (2 unit(s) left)", nothing written; made inactive again, "Try again" redraws "Finish", nothing written`,
      l5.a.n === 11 && /open again — nothing was saved/.test(l5.a.t) && l5.a.btn === 'Try again (2 unit(s) left)' && !l5.a.msg && l5.a.free === 2
      && l5.b.n === 11 && /inactive now, so no new units can be added — nothing was saved/.test(l5.b.t) && l5.b.btn === 'Finish' && l5.b.msg, l5);
    // L4: "Forget it" (no save running) drops the kept batch; the project page has no "Unfinished units save" any more.
    await safe(p, () => document.querySelector('#overlays [data-punonew] [data-puforget]').click()); await W(p, 300);
    await safe(p, () => { const y = [...document.querySelectorAll('.modal.dialog [data-yes]')].pop(); if (y) y.click(); }); await W(p, 400);
    await safe(p, () => openProject('puWs')); await W(p, 300);
    const l4 = { kept: await safe(p, () => lsGet(puKey('puWs'))), btn: await safe(p, () => !!document.querySelector('#pjUnitsKept')), form: await formOpen(p) };
    check(`${vn} L4 "Forget it" (no save running): the kept batch is gone, no form, no "Unfinished units save" button`, l4.kept === null && !l4.btn && !l4.form, l4);
    await closeAll(p);
    // L6 (re-review W3, owner decision): the batch stops because the user lost the rights (the project became a no-team Solo-made
    // project on another device right after the first write). The kept batch stays reachable: the form is replaced by a window with
    // a simple message and ONLY "Forget it"; the project page shows "Unfinished units save", which opens that window again (no
    // read-first, no follow-ups, no writes); "Forget it" drops it.
    await addProj(p, 'puLr', PROJ('Lost rights project'));
    await openUnits(p, 'puLr'); await clearToasts(p);
    await setUnits(p, { count: 3, prefix: 'LR', trade: 'hvac', days: 42, hour: 9, dur: 30, techs: [{ id: '' }] }); await next(p);
    let l6;
    try {
      await safe(p, () => { window.__lOrig = MemDB.prototype.doc; window.__lN = 0; MemDB.prototype.doc = function (path) { const d = window.__lOrig.call(this, path);
        if (/^jobs\/[^/]+$/.test(path)) { const s0 = d.set; d.set = data => { window.__lN++; const n = window.__lN, r = s0(data);
          return n === 1 ? Promise.resolve(r).then(async x => { await db.doc('projects/puLr').update({ teamId: null, createdById: 'u_solo' }); return x; }) : r; }; }
        return d; }; });
      await save(p, 2500);
      l6 = { n: (await pjJobs(p, 'puLr')).length, t: await toasts(p), form: await formOpen(p), kept: await safe(p, () => !!lsGet(puKey('puLr'))),
        win: await safe(p, () => { const w = document.querySelector('#overlays [data-pulost]'); return w && { msg: (w.querySelector('[data-pulostmsg]') || {}).textContent || '', btns: [...w.querySelectorAll('button')].filter(x => !x.hasAttribute('data-close')).map(x => x.textContent.trim()) }; }) };
    } finally { await safe(p, () => { if (window.__lOrig) { MemDB.prototype.doc = window.__lOrig; window.__lOrig = null; } }); }
    await closeAll(p);
    const l6au0 = (await audits(p)).filter(a => a.projectId === 'puLr').length;
    await safe(p, () => openProject('puLr')); await W(p, 300);
    const l6p = await safe(p, () => ({ btn: !!document.querySelector('#pjUnitsKept'), add: !!document.querySelector('#pjAddUnits') }));
    await safe(p, () => { const x = document.querySelector('#pjUnitsKept'); if (x) x.click(); }); await W(p, 600);
    l6p.win = await safe(p, () => !!document.querySelector('#overlays [data-pulost]')); l6p.form = await formOpen(p);
    l6p.n = (await pjJobs(p, 'puLr')).length; l6p.au = (await audits(p)).filter(a => a.projectId === 'puLr').length;
    await safe(p, () => { const x = document.querySelector('#overlays [data-pulost] [data-puforget]'); if (x) x.click(); }); await W(p, 300);
    await safe(p, () => { const y = [...document.querySelectorAll('.modal.dialog [data-yes]')].pop(); if (y) y.click(); }); await W(p, 400);
    l6p.after = { kept: await safe(p, () => lsGet(puKey('puLr'))), win: await safe(p, () => !!document.querySelector('#overlays [data-pulost]')), btn: await safe(p, () => !!document.querySelector('#pjUnitsKept')) };
    check(`${vn} L6 (re-review W3) rights lost in the middle of a batch: 1 of 3 created, the batch is kept, the form is replaced by "You no longer have the rights…" with only "Forget it"`,
      l6 && l6.n === 1 && /1 of 3 unit\(s\) created/.test(l6.t) && !l6.form && l6.kept && l6.win && /You no longer have the rights to add units to this project/.test(l6.win.msg) && JSON.stringify(l6.win.btns) === '["Forget it"]', l6);
    check(`${vn} L6b (re-review W3) the project page shows "Unfinished units save" (no "Add units"); it opens the same window (not the units form), nothing read or written; "Forget it" drops the kept batch and the button`,
      l6p.btn && !l6p.add && l6p.win && !l6p.form && l6p.n === 1 && l6p.au === l6au0 && l6p.after.kept === null && !l6p.after.win && !l6p.after.btn, { l6p, l6au0 });
    await closeAll(p);
    // L8 (fix round 3, review :504): a frozen "Try again" batch (the first write timed out, then landed) — the project is closed on
    // the server only (this phone still thinks it is open). "Try again": the fresh read stops before any new unit write, and the
    // form is redrawn in "Finish" mode (reMode after the stop). Nothing new written.
    await addProj(p, 'puLp', PROJ('Pre-write stop project'));
    await openUnits(p, 'puLp'); await clearToasts(p);
    await setUnits(p, { count: 2, prefix: 'LP', trade: 'hvac', days: 43, hour: 9, dur: 30, techs: [{ id: '' }] }); await next(p);
    try { await slow(p, '^jobs/[^/]+$', 2500); await save(p, 2600); }
    finally { await slow(p, null, 0); }
    await W(p, 1500); // the slowed first write lands now
    const l8 = { pre: { n: (await pjJobs(p, 'puLp')).length, btn: await safe(p, () => document.querySelector('#overlays [data-unitsform] [data-pusave]').textContent.trim()) } };
    await safe(p, async () => { await db.doc('projects/puLp').update({ status: 'closed' }); }); await clearToasts(p);
    await save(p, 2000);
    Object.assign(l8, { n: (await pjJobs(p, 'puLp')).length, t: await toasts(p), local: await safe(p, () => projectById('puLp').status),
      btn: await safe(p, () => { const x = document.querySelector('#overlays [data-unitsform] [data-pusave]'); return x && x.textContent.trim(); }),
      msg: await safe(p, () => !!document.querySelector('#overlays [data-unitsform] [data-punonewmsg]')) });
    check(`${vn} L8 (fix round 3) frozen "Try again", project closed on the server only: the press stops before any new write ("no more units were created") and the form is redrawn as "Finish" with the "no new units" box`,
      l8.pre.n === 1 && /^Try again/.test(l8.pre.btn) && l8.n === 1 && l8.local === 'closed' && /no more units were created/.test(l8.t) && l8.btn === 'Finish' && l8.msg, l8);
    // L7 (fix round 3, review W :446): the same kept batch; the project is open again but has become a no-team Solo-made project
    // (rights lost) BEFORE the press. Pressing the button: the Solo message, the form closes and the "Forget it" only window opens
    // (as after a mid-batch stop); the kept batch stays; nothing read-first, nothing written.
    await safe(p, async () => { const x = { status: 'open', teamId: null, createdById: 'u_solo' }; await db.doc('projects/puLp').update(x); Object.assign(projectById('puLp'), x); });
    const l7au0 = (await audits(p)).filter(a => a.projectId === 'puLp').length; await clearToasts(p);
    await save(p, 1500);
    const l7 = { n: (await pjJobs(p, 'puLp')).length, au: (await audits(p)).filter(a => a.projectId === 'puLp').length, t: await toasts(p), form: await formOpen(p),
      kept: await safe(p, () => !!lsGet(puKey('puLp'))), lock: await safe(p, () => ACTIVE_KEYS.has('proj:puLp')),
      win: await safe(p, () => { const w = document.querySelector('#overlays [data-pulost]'); return w && { msg: (w.querySelector('[data-pulostmsg]') || {}).textContent || '', btns: [...w.querySelectorAll('button')].filter(x => !x.hasAttribute('data-close')).map(x => x.textContent.trim()) }; }),
      ov: await safe(p, () => document.querySelector('#overlays').children.length) };
    check(`${vn} L7 (fix round 3) rights lost BEFORE pressing save on a kept batch: the Solo message, the form closes and the "Forget it" only window opens ("remove the unfinished save from this phone"); the batch is kept; nothing written`,
      /Only the Solo user who made this project/.test(l7.t) && !l7.form && l7.kept && l7.lock === false && l7.win && /You no longer have the rights to add units to this project/.test(l7.win.msg)
      && /Press “Forget it” to remove the unfinished save from this phone\./.test(l7.win.msg) && JSON.stringify(l7.win.btns) === '["Forget it"]' && l7.ov === 1 && l7.n === 1 && l7.au === l7au0, { l7, l7au0 });
    await closeAll(p); await safe(p, () => puKeep('puLp', null));
    // ======================= I. Solo: own project, every unit is theirs =======================
    await addProj(p, 'puS', PROJ('Solo units', { teamId: null, createdById: 'u_solo' }));
    await as(p, 'u_solo');
    const i0 = await openUnits(p, 'puS');
    const i1 = await safe(p, () => { const f = document.querySelector('#overlays [data-unitsform]'), s = f.querySelector('[data-tk="tech"]'); return { dis: s.disabled, opts: [...s.options].map(o => o.value).join(','), add: !!f.querySelector('[data-puaddtech]') }; });
    await setUnits(p, { count: 2, prefix: 'Solo', trade: 'hvac', days: 29, hour: 9 }); await next(p);
    await save(p, 2000);
    const sj = await pjJobs(p, 'puS');
    check(`${vn} I1 Solo, own project: the technician is fixed to themselves (no "Unassigned", no "Add a technician"); 2 jobs saved for the Solo user`,
      i0 && i1.dis && i1.opts === 'u_solo' && !i1.add && sj.length === 2 && sj.every(j => j.technicianId === 'u_solo' && j.teamId === null), { i0, i1, sj: sj.map(j => [j.technicianId, j.teamId]) });
    // I2 (owner decision "Solo projects"): only the Solo who made a project may add jobs / units to it. The owner sees the Solo's
    // project but gets no "Add job" / "Add units"; a forced call is refused; the job form offers no Solo-made project. A project
    // whose creator record is missing counts as Solo-made (fails closed, like pjMvTgtOk) — but only when it has NO team (owner decision,
    // re-review W4): a TEAM project whose creator record is missing (puX) or whose creator is now Solo (puXs) is never Solo-made.
    await as(p, 'u_owner');
    await addProj(p, 'puX', PROJ('Creator missing', { createdById: 'u_gone' }));
    await addProj(p, 'puX0', PROJ('Creator missing, no team', { teamId: null, createdById: 'u_gone' }));
    await addProj(p, 'puXs', PROJ('Team project, creator now Solo', { createdById: 'u_solo' }));
    const i2 = {};
    for (const pid of ['puS', 'puX0', 'puX', 'puXs']) {
      await safe(p, id => openProject(id), pid); await W(p, 300);
      i2[pid] = await safe(p, () => ({ page: !!document.querySelector('#main [data-projpage]'), job: !!document.querySelector('#pjAddJob'), units: !!document.querySelector('#pjAddUnits') }));
      await clearToasts(p); await safe(p, id => openUnitsForm(id), pid); await W(p, 300);
      i2[pid].form = await formOpen(p); i2[pid].t = await toasts(p); await closeAll(p);
    }
    await safe(p, () => openJobForm(null, { projectId: 'puS' })); await W(p, 300);
    i2.pick = await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); return f && f.projectId ? [...f.projectId.options].map(o => o.value) : []; });
    await closeAll(p);
    check(`${vn} I2 owner on a no-team Solo-made project (and a no-team one whose creator is missing): no "Add job", no "Add units"; a forced "Add units" is refused ("Only the Solo user who made this project"); the job form offers neither project`,
      ['puS', 'puX0'].every(k => i2[k].page && !i2[k].job && !i2[k].units && !i2[k].form && /Only the Solo user who made this project/.test(i2[k].t)) && !i2.pick.includes('puS') && !i2.pick.includes('puX0') && i2.pick.includes('pu1'), i2);
    check(`${vn} I2b (re-review W4) owner on a TEAM project whose creator is missing / now Solo: "Add job" and "Add units" shown, the units form opens, the job form offers both, no Solo message`,
      ['puX', 'puXs'].every(k => i2[k].page && i2[k].job && i2[k].units && i2[k].form && !/Solo user/.test(i2[k].t)) && i2.pick.includes('puX') && i2.pick.includes('puXs'), i2);
    // J6 (round-3 item c): a restored draft of a new job never puts an old number into the read-only Reference # field — the
    // field shows the current automatic proposal (nextRef) after Restore; the typed address comes back.
    await closeAll(p);
    const j6 = await safe(p, async () => { const sleep = ms => new Promise(r => setTimeout(r, ms));
      openJobForm(); await sleep(400);
      let f = [...document.querySelectorAll('#overlays form')].pop();
      f.refNumber.value = 'JOB-1001'; f.refNumber.dispatchEvent(new Event('input', { bubbles: true }));
      f.siteAddress.value = '9 Draft Rd, London, ON'; f.siteAddress.dispatchEvent(new Event('input', { bubbles: true }));
      await sleep(1000); closeOverlay(); await sleep(200);
      openJobForm(); await sleep(800);
      f = [...document.querySelectorAll('#overlays form')].pop();
      const r = document.querySelector('#overlays .draftbar [data-drestore]'); if (r) r.click(); await sleep(400);
      const o = { bar: !!r, addr: f.siteAddress.value, ref: f.refNumber.value, next: nextRef(), ro: f.refNumber.readOnly };
      closeOverlay(); const a = await idb(); for (const k of await a.keys('drafts', '')) await a.del('drafts', k); await draftsRefresh();
      return o; });
    check(`${vn} J6 a restored new-job draft: the typed address comes back, the read-only Reference # still shows the current automatic number (never the old one)`,
      j6 && j6.bar && j6.addr === '9 Draft Rd, London, ON' && j6.ro && j6.ref === j6.next && j6.ref !== 'JOB-1001', j6);
    const errs = log.filter(l => /pageerror|TypeError|ReferenceError/.test(l));
    check(`${vn} no page errors`, !errs.length, errs.slice(0, 5));
    await ctx.close();
  }
  await b.close();
  const fail = results.filter(r => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} passed`);
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
