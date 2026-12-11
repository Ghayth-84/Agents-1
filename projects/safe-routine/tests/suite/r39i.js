// r39i: fix round after review R39h. Items 1 (W1: any open request on an unassigned job), 2 (S1), 3 (S3), 4 (S2), 5 (S4), 6, 7. Phone + desktop.
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 300) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 250); };
const upd = (p, id, data) => safe(p, async ([i, d]) => { await db.doc('jobs/' + i).update(d); await loadAll(); render(); }, [id, data]);
const jd = async (p, id) => (await safe(p, async i => { const s = await db.doc('jobs/' + i).get(); return s.exists ? s.data() : null; }, id)) || {};
const nd = (p, id) => safe(p, async i => { const s = await db.doc('notifications/' + i).get(); return s.exists ? s.data() : null; }, id);
const toasts = async p => String(await safe(p, () => [...document.querySelectorAll('.toast, [class*=toast]')].map(t => t.textContent.trim()).filter(Boolean).join(' | ')) || '');
const clearToasts = p => safe(p, () => document.querySelectorAll('.toast').forEach(t => t.remove()));
const open = async (p, id, tab) => { await safe(p, ([i, t]) => openJob(i, t), [id, tab || 'overview']); await W(p, 500); };
const closeAll = p => safe(p, () => { document.querySelectorAll('#overlays > *').forEach(x => { x._keep = false; }); while (document.querySelector('#overlays').children.length) closeOverlay(); });
const submit = p => safe(p, () => document.querySelector('#overlays form').requestSubmit());
const has = (p, sel) => safe(p, s => !!document.querySelector(s), sel);
const q = (p, sel) => safe(p, s => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; }, sel);
const click = async (p, sel, ms) => { const r = await safe(p, s => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await W(p, ms || 400); return r; };
const yes = p => click(p, '[data-yes]', 1500);
const ocxFill = (p, txt) => safe(p, t => { const f = document.querySelector('#overlays form'); if (!f || !f.r) return 'noform'; f.r.value = t; return 'ok'; }, txt);
// fill the cancel form: kind (radio may be missing → 'nokind'), state, statements (only if enabled), rep tick
const fillCx = (p, kind, st, rep) => safe(p, ([k, x, rp]) => { const f = document.querySelector('#overlays form'); if (!f || !f.r) return 'noform';
  f.r.value = CANCEL_REASONS[0]; f.r.dispatchEvent(new Event('change', { bubbles: true }));
  const a = f.querySelector('input[name=ap][value=' + k + ']'); if (!a) return 'nokind';
  a.checked = true; a.dispatchEvent(new Event('change', { bubbles: true }));
  if (k === 'partial') f.did.value = 'Checked the burner.';
  if (x){ const s = f.querySelector('input[name=st][value=' + x + ']'); if (!s) return 'nostate'; s.checked = true; s.dispatchEvent(new Event('change', { bubbles: true })); if (x === 'off' && !f.lo.disabled) f.lo.checked = true; }
  if (k !== 'partial' && !f.nw.disabled) f.nw.checked = true;
  if (rp && f.rep) f.rep.checked = true;
  f.d.value = 'Customer asked to stop.'; return 'ok'; }, [kind, st, rep]);
const ago = m => new Date(Date.now() - m * 60000).toISOString();
const mkJob = (p, id, base, extra) => safe(p, async ([i, bId, x]) => { const b = Object.assign({}, jobById(bId)); delete b.id;
  ['canceled', 'cancelReq', 'cancelReqHist', 'ocxHist', 'paused', 'lastPause', 'onSiteAt', 'arrivedAt', 'readings', 'unsentOn', 'review', 'submittedAt', 'submittedBy', 'submittedById', 'closedAt', 'forwarded', 'sendBacks'].forEach(k => delete b[k]);
  Object.assign(b, { status: 'assigned', technicianId: 'u_tech1', supervisorId: null, supervisionType: null, tasks: [], leakTest: { status: 'not_set' }, scheduledAt: new Date(Date.now() + 2 * 86400000).toISOString(), createdAt: new Date().toISOString() }, x);
  await db.doc('jobs/' + i).set(b); await loadAll(); render(); return { gas: gasRules(jobById(i)), started: jobStarted(jobById(i)) }; }, [id, base, extra || {}]);
const age31_unused = (p, id) => safe(p, async i => { const s = await db.doc('jobs/' + i).get(); const c = Object.assign({}, s.data().canceled, { at: new Date(Date.now() - 31 * 60000).toISOString() }); await db.doc('jobs/' + i).update({ canceled: c }); await loadAll(); render(); }, id); // R39g: Confirm for the technician only after 30 min
const officeCancel = async (p, id, txt, by) => { await as(p, by || 'u_dispatch'); await open(p, id); await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, txt); await clearToasts(p); await submit(p); await W(p, 1500); };


const ev = (p, jid, eid) => safe(p, async ([i, e]) => { const s = await db.doc('jobs/' + i + '/events/' + e).get(); return s.exists ? s.data() : null; }, [jid, eid]);
const setAt = (p, id, iso) => safe(p, async ([i, t]) => { const s = await db.doc('jobs/' + i).get(); const c = Object.assign({}, s.data().canceled, { at: t }); await db.doc('jobs/' + i).update({ canceled: c }); await loadAll(); render(); }, [id, iso]);
const mainText = p => safe(p, () => document.querySelector('#main')?.textContent || '');
const worked = async (p, id, txt) => { await as(p, 'u_tech1'); await open(p, id); await click(p, '#main [data-ocxworked]', 400); await ocxFill(p, txt || 'Shut the gas valve on Monday.'); await clearToasts(p); await submit(p); await W(p, 1500); };
const fillPartialOff = p => safe(p, () => { const f = document.querySelector('#overlays form'); if (!f || !f.r) return 'noform'; f.r.value = CANCEL_REASONS[0]; f.r.dispatchEvent(new Event('change', { bubbles: true }));
  const a = f.querySelector('input[name=ap][value=partial]'); if (!a) return 'nopartial'; a.checked = true; a.dispatchEvent(new Event('change', { bubbles: true })); f.did.value = 'Valve shut.';
  const s = f.querySelector('input[name=st][value=off]'); if (!s) return 'nostate'; s.checked = true; s.dispatchEvent(new Event('change', { bubbles: true }));
  if (f.lo && !f.lo.disabled) f.lo.checked = true; if (f.rep) f.rep.checked = true; f.d.value = 'Customer asked to stop.'; return 'ok'; });
const setActive = (p, uid, on) => safe(p, async ([u, a]) => { await db.doc('users/' + u).update({ active: a }); await loadAll(); render(); }, [uid, on]);

const notes = (p, jid) => safe(p, async i => { const s = await db.collection('notifications').get(); const o = {}; s.docs.filter(d => d.id.startsWith('creq_' + i + '_')).forEach(d => { o[d.id] = String(d.data().message || ''); }); return o; }, jid);
const evNotes = (p, jid) => safe(p, async i => { const s = await db.collection('jobs/' + i + '/events').get(); return s.docs.map(d => String(d.data().note || '')).filter(n => /confirmed the office's cancel for/.test(n)); }, jid);
const homeOf = (p, re) => safe(p, r => homeAlerts().filter(a => new RegExp(r).test(a.t)).map(a => a.t + ' ' + a.s).join(' | '), re);

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const errsAll = [];
    // ======================= A: item 1 (W1) — open request WITHOUT "worked" on an unassigned started job =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      const mk = await mkJob(p, 'ia1', 'j5', { refNumber: 'JOB-9801', status: 'working' });
      await officeCancel(p, 'ia1', 'Customer canceled');           // started + assigned → a cancel REQUEST (no "worked")
      await upd(p, 'ia1', { technicianId: null, lastTechId: 'u_tech1' });
      const q0 = (await jd(p, 'ia1')).cancelReq || {};
      await as(p, 'u_owner'); await open(p, 'ia1');
      const ui = { ans: await safe(p, () => creqAnswerer(jobById('ia1'))), acc: await has(p, '#main [data-creqaccept]'), rej: await has(p, '#main [data-creqreject]'), hint: await q(p, '#main [data-creqassign]') };
      const home = await homeOf(p, 'JOB-9801');
      await clearToasts(p); await safe(p, () => cancelJobForm(jobById('ia1'), false, jobById('ia1').cancelReq.op)); await W(p, 400);
      const forced = { form: await has(p, '#overlays form'), t: await toasts(p) }; await closeAll(p);
      check(vn + ' 1 W1 UI: started gas job, office request (no "I already worked on it"), then unassigned → the owner (off-site G1) has no Accept, Reject stays; hint + Home say "assign it to Jordan Cole first"; hint says "done or recorded" (true without "worked"); forced Accept form refused',
        mk.started === true && q0.status === 'open' && !q0.worked && ui.ans === true && ui.acc === false && ui.rej === true && /Assign it to Jordan Cole first/.test(ui.hint || '') && /done or recorded/.test(ui.hint || '') && !/reported on this job/.test(ui.hint || '') &&
        /assign it to Jordan Cole first/.test(home) && forced.form === false && /Assign it to Jordan Cole first/.test(forced.t), { mk, q0: [q0.status, !!q0.worked], ui, home, forced });
      // fresh read: form opened while assigned to Alex (G3 → the owner answers off site), then unassigned on another device
      await mkJob(p, 'ia2', 'j5', { refNumber: 'JOB-9802', status: 'working', technicianId: 'u_appr', supervisorId: 'u_super', supervisionType: 'direct' });
      await officeCancel(p, 'ia2', 'Customer canceled');
      await upd(p, 'ia2', { supervisorId: null, supervisionType: null });
      await as(p, 'u_owner'); await open(p, 'ia2'); const accA = await has(p, '#main [data-creqaccept]'); await click(p, '#main [data-creqaccept]', 500);
      const fl = await fillPartialOff(p);
      await safe(p, async () => { await db.doc('jobs/ia2').update({ technicianId: null, lastTechId: 'u_appr' }); });
      await clearToasts(p); await submit(p); await W(p, 2000); const t2 = await toasts(p); const d2 = await jd(p, 'ia2'); await closeAll(p);
      check(vn + ' 1 W1 fresh read: Accept form opened while assigned (no "worked"), unassigned on another device → refused "Assign it to … first"; nothing saved',
        accA === true && fl === 'ok' && !d2.cancelReq?.worked && /Assign it to Alex Kim first/.test(t2) && !d2.canceled && d2.cancelReq?.status === 'open', { accA, fl, t2, d2: [!!d2.canceled, d2.cancelReq?.status] });
      // pzTx: Priya (named supervisor) opens Accept on the unassigned job (no "worked"); she is removed as supervisor on the server copy; fresh read skipped
      await mkJob(p, 'ia3', 'j5', { refNumber: 'JOB-9803', status: 'working', supervisorId: 'u_super', supervisionType: 'direct' });
      await officeCancel(p, 'ia3', 'Customer canceled'); await upd(p, 'ia3', { technicianId: null, lastTechId: 'u_tech1' });
      await as(p, 'u_super'); await open(p, 'ia3'); const accP = await has(p, '#main [data-creqaccept]'); await click(p, '#main [data-creqaccept]', 500); const fl3 = await fillPartialOff(p);
      await safe(p, async () => { await db.doc('jobs/ia3').update({ supervisorId: null, supervisionType: null }); window.__fj = window.freshJob; window.freshJob = async () => true; });
      await clearToasts(p); await submit(p); await W(p, 2000); const t3 = await toasts(p); const d3 = await jd(p, 'ia3');
      await safe(p, () => { window.freshJob = window.__fj; }); await closeAll(p);
      check(vn + ' 1 W1 pzTx: Priya (named supervisor) has Accept; supervisor removed on the server copy, fresh read skipped → the one-step save refuses "Assign it to Jordan Cole first"; nothing saved',
        accP === true && fl3 === 'ok' && !d3.cancelReq?.worked && /Assign it to Jordan Cole first/.test(t3) && !d3.canceled && d3.cancelReq?.status === 'open', { accP, fl3, t3, d3: [!!d3.canceled, d3.cancelReq?.status] });
      // the named G2 supervisor may still accept an un-"worked" request on the unassigned job
      await mkJob(p, 'ia4', 'j5', { refNumber: 'JOB-9804', status: 'working', supervisorId: 'u_super', supervisionType: 'direct' });
      await officeCancel(p, 'ia4', 'Customer canceled'); await upd(p, 'ia4', { technicianId: null, lastTechId: 'u_tech1' });
      await as(p, 'u_super'); await open(p, 'ia4'); const accS = await has(p, '#main [data-creqaccept]'); await click(p, '#main [data-creqaccept]', 500); const f4 = await fillPartialOff(p); await submit(p); await W(p, 2000); const d4 = await jd(p, 'ia4'); await closeAll(p);
      check(vn + ' 1 W1 unchanged: the named G2 supervisor (Priya) still accepts on the unassigned job (signs herself, no "as reported")',
        accS === true && f4 === 'ok' && d4.canceled?.byId === 'u_super' && !d4.canceled?.asReported && d4.cancelReq?.status === 'accepted', { accS, f4, c: d4.canceled && [d4.canceled.byId, !!d4.canceled.asReported], q: d4.cancelReq?.status });
      // once assigned again, the assigned technician answers as before
      await upd(p, 'ia1', { technicianId: 'u_tech1' }); await as(p, 'u_tech1'); await open(p, 'ia1');
      const t1acc = await has(p, '#main [data-creqaccept]'); await as(p, 'u_owner'); await open(p, 'ia1'); const ownNo = await safe(p, () => creqAccNo(jobById('ia1')));
      check(vn + ' 1 W1: assigned again → Jordan sees Accept; creqAccNo is false for the owner', t1acc === true && ownNo === false, { t1acc, ownNo });
      // item 6: the dispatcher (not an answerer) sees the "assign it first" hint in the waiting box; the owner (answerer) does not get it twice
      await as(p, 'u_dispatch'); await open(p, 'ia1'); await upd(p, 'ia1', { technicianId: null }); await open(p, 'ia1');
      const dw = { ans: await safe(p, () => creqAnswerer(jobById('ia1'))), wait: await q(p, '#main [data-creqwait]'), aw: await q(p, '#main [data-creqassignw]') };
      await as(p, 'u_owner'); await open(p, 'ia1'); const ow = { aw: await has(p, '#main [data-creqassignw]'), hint: await has(p, '#main [data-creqassign]') };
      await upd(p, 'ia1', { technicianId: 'u_tech1' }); await as(p, 'u_dispatch'); await open(p, 'ia1'); const dAss = await has(p, '#main [data-creqassignw]');
      check(vn + ' 6: unassigned → the dispatcher\'s waiting box says "Assign it to Jordan Cole first"; the owner sees the hint once (in his answer box); assigned → no such hint',
        dw.ans === false && /Assign it to Jordan Cole first/.test(dw.aw || '') && /can't be accepted/.test(dw.aw || '') && ow.aw === false && ow.hint === true && dAss === false, { dw, ow, dAss });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= B: items 3 (S3) and 5 (S4) — turned-off name, personal notices =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await mkJob(p, 'ib1', 'j5', { refNumber: 'JOB-9811', technicianId: null, lastTechId: 'u_tech1' });
      await officeCancel(p, 'ib1', 'Customer canceled'); await worked(p, 'ib1');
      const j1 = await jd(p, 'ib1'); const op = j1.cancelReq?.op; const n1 = await notes(p, 'ib1');
      const own = n1['creq_ib1_' + op + '_a_u_owner'] || '', pri = n1['creq_ib1_' + op + '_a_u_super'] || '';
      await mkJob(p, 'ib0', 'j5', { refNumber: 'JOB-9810', technicianId: null, lastTechId: 'u_tech1', supervisorId: 'u_super', supervisionType: 'direct' });
      await officeCancel(p, 'ib0', 'Customer canceled'); await worked(p, 'ib0');
      const j0 = await jd(p, 'ib0'); const n0 = await notes(p, 'ib0'); const sup = n0['creq_ib0_' + j0.cancelReq?.op + '_sup_u_super'] || '';
      check(vn + ' 5 S4: unassigned job → the office G2/G1 notices (owner, Priya; ids creq_<job>_<op>_a_<user>) say "Assign the job first; then it can be answered." (not "accept or reject"); a named supervisor (who can accept) keeps "Open the job to accept or reject"',
        !!op && /Assign the job first; then it can be answered\./.test(own) && !/accept or reject/.test(own) && /Assign the job first; then it can be answered\./.test(pri) &&
        /Open the job to accept or reject/.test(sup) && !/Assign the job first/.test(sup), { op, ids: Object.keys(n1), own, pri, ids0: Object.keys(n0), sup });
      // assigned job: normal text kept
      await mkJob(p, 'ib2', 'j5', { refNumber: 'JOB-9812', status: 'working', technicianId: 'u_appr' });
      await officeCancel(p, 'ib2', 'Customer canceled'); const j2 = await jd(p, 'ib2'); const n2 = await notes(p, 'ib2'); const own2 = n2['creq_ib2_' + j2.cancelReq?.op + '_a_u_owner'] || '';
      check(vn + ' 5 S4: assigned job → the owner\'s notice still says "You may answer it … Open the job to accept or reject."', /You may answer it/.test(own2) && /Open the job to accept or reject/.test(own2) && !/Assign the job first/.test(own2), { ids: Object.keys(n2), own2 });
      // S3: reporter's account turned off
      await mkJob(p, 'ib3', 'j5', { refNumber: 'JOB-9813', technicianId: null, lastTechId: 'u_tech1' });
      await officeCancel(p, 'ib3', 'Customer canceled'); await worked(p, 'ib3');
      await setActive(p, 'u_tech1', false);
      await as(p, 'u_owner'); await open(p, 'ib3'); const hint = await q(p, '#main [data-creqassign]'); const home = await homeOf(p, 'JOB-9813');
      await clearToasts(p); await safe(p, () => cancelJobForm(jobById('ib3'), false, jobById('ib3').cancelReq.op)); await W(p, 400); const ft = await toasts(p); await closeAll(p);
      await as(p, 'u_dispatch'); await open(p, 'ib3'); const dw = await q(p, '#main [data-creqassignw]');
      await setActive(p, 'u_tech1', true);
      await as(p, 'u_owner'); await open(p, 'ib3'); const hintOn = await q(p, '#main [data-creqassign]');
      check(vn + ' 3 S3: Jordan\'s account turned off → hint, refusal toast, Home line and the dispatcher\'s box say "Assign it to a technician first (Jordan Cole\'s account is turned off)"; turned on again → "Assign it to Jordan Cole first"',
        /Assign it to a technician first \(Jordan Cole's account is turned off\)/.test(hint || '') && /Assign it to a technician first \(Jordan Cole's account is turned off\)/.test(ft) &&
        /assign it to a technician first \(Jordan Cole's account is turned off\)/.test(home) && /Assign it to a technician first \(Jordan Cole's account is turned off\)/.test(dw || '') && /Assign it to Jordan Cole first/.test(hintOn || ''), { hint, ft, home, dw, hintOn });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= C: items 2 (S1), 4 (S2), 7 — turned-off account confirm =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      // gas job
      await mkJob(p, 'ic1', 'j5', { refNumber: 'JOB-9821', technicianId: null, lastTechId: 'u_tech1' });
      await officeCancel(p, 'ic1', 'Customer canceled'); await setActive(p, 'u_tech1', false);
      const v = {}; for (const u of ['u_owner', 'u_dispatch']) { await as(p, u); await open(p, 'ic1'); v[u] = { ok: await safe(p, () => ocxForOk(jobById('ic1'))), btn: await has(p, '#main [data-ocxfor]'), off: await q(p, '#main [data-ocxtechoff]') }; }
      check(vn + ' 2 S1 gas: the owner (may confirm) reads "possible now"; the dispatcher (no button) reads "A G2/G1 with a TSSA number (Dana Whitfield, Priya Nandan) can confirm it for them now" (R39j S2: no \"in the office\"), not "possible now"',
        v.u_owner.ok === true && v.u_owner.btn === true && /possible now/.test(v.u_owner.off || '') && v.u_dispatch.btn === false && !/possible now/.test(v.u_dispatch.off || '') &&
        /A G2\/G1 with a TSSA number \(.*Dana Whitfield.*\) can confirm it for them now/.test(v.u_dispatch.off || '') && /Priya Nandan/.test(v.u_dispatch.off || '') && !/Marcus/.test(v.u_dispatch.off || ''), v);
      // S2: early confirm because the account is off → marked
      await as(p, 'u_owner'); await open(p, 'ic1'); await click(p, '#main [data-ocxfor]', 400); await ocxFill(p, 'Jordan left; the customer says nobody came.'); await clearToasts(p); await submit(p); await W(p, 2000); await closeAll(p);
      const d1 = await jd(p, 'ic1'); const e1 = await evNotes(p, 'ic1'); await open(p, 'ic1'); const rec1 = await q(p, '#main [data-ocxdone]');
      check(vn + ' 4 S2: confirmed at 0 min (account off) → ack.techOff true; timeline note and closed record say "(account turned off)"',
        d1.status === 'completed' && d1.canceled?.ack?.forTech === true && d1.canceled?.ack?.techOff === true && e1.length === 1 && /\(no answer from the technician\) \(account turned off\)/.test(e1[0]) && /\(no answer from the technician\) \(account turned off\)/.test(rec1 || ''), { ack: d1.canceled?.ack, e1, rec1 });
      await setActive(p, 'u_tech1', true);
      // normal confirm after 30 min (account on) → not marked
      await mkJob(p, 'ic2', 'j5', { refNumber: 'JOB-9822', technicianId: null, lastTechId: 'u_tech1' });
      await officeCancel(p, 'ic2', 'Customer canceled'); await setAt(p, 'ic2', ago(31));
      await as(p, 'u_owner'); await open(p, 'ic2'); await click(p, '#main [data-ocxfor]', 400); await ocxFill(p, 'Called Jordan: did not go.'); await submit(p); await W(p, 2000); await closeAll(p);
      const d2 = await jd(p, 'ic2'); const e2 = await evNotes(p, 'ic2'); await open(p, 'ic2'); const rec2 = await q(p, '#main [data-ocxdone]');
      check(vn + ' 4 S2: normal confirm after 30 min → no techOff, no "(account turned off)"',
        d2.status === 'completed' && d2.canceled?.ack?.forTech === true && !d2.canceled?.ack?.techOff && e2.length === 1 && !/account turned off/.test(e2[0]) && !/account turned off/.test(rec2 || ''), { ack: d2.canceled?.ack, e2, rec2 });
      // non-gas: a field user who is the job's named supervisor sees the box but may not confirm; the dispatcher may
      await mkJob(p, 'ic3', 'j3', { refNumber: 'JOB-9823', technicianId: null, lastTechId: 'u_tech2', supervisorId: 'u_tech1', supervisionType: 'direct' });
      await officeCancel(p, 'ic3', 'Customer canceled'); await setActive(p, 'u_tech2', false);
      const w = {}; for (const u of ['u_dispatch', 'u_tech1']) { await as(p, u); await open(p, 'ic3'); w[u] = { gas: await safe(p, () => gasRules(jobById('ic3'))), ok: await safe(p, () => ocxForOk(jobById('ic3'))), btn: await has(p, '#main [data-ocxfor]'), off: await q(p, '#main [data-ocxtechoff]') }; }
      await setActive(p, 'u_tech2', true);
      check(vn + ' 2 S1 non-gas: the dispatcher (may confirm) reads "possible now"; the named field supervisor (no button) reads "Someone in the office (…) can confirm it for them now"',
        w.u_dispatch.gas === false && w.u_dispatch.btn === true && /possible now/.test(w.u_dispatch.off || '') && w.u_tech1.btn === false && !/possible now/.test(w.u_tech1.off || '') && /Someone in the office.* can confirm it for them now/.test(w.u_tech1.off || ''), w);
      // item 7: closed box "mine" uses ack.techId — reassigned Jordan → Alex while waiting, confirmed for Alex
      await mkJob(p, 'ic4', 'j5', { refNumber: 'JOB-9824' });
      await officeCancel(p, 'ic4', 'Customer canceled'); await upd(p, 'ic4', { technicianId: 'u_appr' }); await setAt(p, 'ic4', ago(31));
      await as(p, 'u_owner'); await open(p, 'ic4'); await click(p, '#main [data-ocxfor]', 400); await ocxFill(p, 'Called Alex: he did not go.'); await submit(p); await W(p, 2000); await closeAll(p);
      const d4 = await jd(p, 'ic4');
      await as(p, 'u_appr'); await open(p, 'ic4'); const alex = await has(p, '#main [data-ocxdone]');
      await as(p, 'u_tech1'); await open(p, 'ic4'); const jor = await has(p, '#main [data-ocxdone]');
      check(vn + ' 7: confirmed for Alex (ack.techId) though the cancel was sent while Jordan had it (techId) → Alex sees the closed box on his job; Jordan does not',
        d4.canceled?.techId === 'u_tech1' && d4.canceled?.ack?.techId === 'u_appr' && alex === true && jor === false, { techId: d4.canceled?.techId, ack: d4.canceled?.ack?.techId, alex, jor });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    check(vn + ' no page errors', !errsAll.length, errsAll.slice(0, 5));
  }
  await b.close();
  const fail = results.filter(r => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} passed`);
  process.exit(fail.length ? 1 : 0);
})();
