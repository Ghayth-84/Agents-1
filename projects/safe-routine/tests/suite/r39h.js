// r39h: fix round after review R39g. W1 (unassigned + "I already worked on it": no off-site Accept; record names the reporting technician), S1 (turned-off account), S3 (closed record name), S4 (hint). Phone + desktop.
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

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const errsAll = [];
    // ======================= A: W1 — "I already worked on it" on an UNASSIGNED job =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await mkJob(p, 'ha1', 'j5', { refNumber: 'JOB-9701', technicianId: null, lastTechId: 'u_tech1' });
      await officeCancel(p, 'ha1', 'Customer canceled');
      await worked(p, 'ha1');
      const q0 = (await jd(p, 'ha1')).cancelReq || {};
      await as(p, 'u_owner'); await open(p, 'ha1');
      const ui = { ans: await safe(p, () => creqAnswerer(jobById('ha1'))), acc: await has(p, '#main [data-creqaccept]'), rej: await has(p, '#main [data-creqreject]'), hint: await q(p, '#main [data-creqassign]') };
      const home = await safe(p, () => homeAlerts().filter(a => /JOB-9701/.test(a.t)).map(a => a.t + ' ' + a.s).join(' | '));
      await clearToasts(p); await safe(p, () => cancelJobForm(jobById('ha1'), false, jobById('ha1').cancelReq.op)); await W(p, 400);
      const forced = { form: await has(p, '#overlays form'), t: await toasts(p) }; await closeAll(p);
      check(vn + ' W1 UI: unassigned gas job, Jordan said "I already worked on it" → the owner (off-site office G1) has no Accept (Reject stays); the hint says "Assign it to Jordan Cole first"; Home says "assign it to Jordan Cole first"; a forced open of the Accept form is refused with that hint',
        q0.status === 'open' && !!q0.worked && ui.ans === true && ui.acc === false && ui.rej === true && /Assign it to Jordan Cole first/.test(ui.hint || '') && /assign it to Jordan Cole first/.test(home) && !/accept or reject/.test(home) &&
        forced.form === false && /Assign it to Jordan Cole first/.test(forced.t), { q0: [q0.status, !!q0.worked], ui, home, forced });
      // fresh read: the form was opened while the job was assigned to Alex (G3, so the owner answers off site); then unassigned on another device
      await mkJob(p, 'ha2', 'j5', { refNumber: 'JOB-9702', technicianId: null, lastTechId: 'u_tech1' });
      await officeCancel(p, 'ha2', 'Customer canceled'); await worked(p, 'ha2');
      await upd(p, 'ha2', { technicianId: 'u_appr' });
      await as(p, 'u_owner'); await open(p, 'ha2'); const accA = await has(p, '#main [data-creqaccept]'); await click(p, '#main [data-creqaccept]', 500);
      const fl = await fillPartialOff(p);
      await safe(p, async () => { await db.doc('jobs/ha2').update({ technicianId: null }); });
      await clearToasts(p); await submit(p); await W(p, 2000); const t2 = await toasts(p); const d2 = await jd(p, 'ha2'); await closeAll(p);
      check(vn + ' W1 fresh read: Accept form opened while assigned (owner off site) → unassigned on another device → save refused with "Assign it to Jordan Cole first"; nothing saved',
        accA === true && fl === 'ok' && /Assign it to Jordan Cole first/.test(t2) && !d2.canceled && d2.cancelReq?.status === 'open', { accA, fl, t2, d2: [!!d2.canceled, d2.cancelReq?.status] });
      // pzTx: Priya is the named supervisor (may accept on an unassigned job); her supervisor role is removed on another device; fresh read skipped
      await mkJob(p, 'ha3', 'j5', { refNumber: 'JOB-9703', technicianId: null, lastTechId: 'u_tech1', supervisorId: 'u_super', supervisionType: 'direct' });
      await officeCancel(p, 'ha3', 'Customer canceled'); await worked(p, 'ha3');
      await as(p, 'u_super'); await open(p, 'ha3'); const accP = await has(p, '#main [data-creqaccept]'); await click(p, '#main [data-creqaccept]', 500);
      const fl3 = await fillPartialOff(p);
      await safe(p, async () => { await db.doc('jobs/ha3').update({ supervisorId: null, supervisionType: null }); window.__fj = window.freshJob; window.freshJob = async () => true; });
      await clearToasts(p); await submit(p); await W(p, 2000); const t3 = await toasts(p); const d3 = await jd(p, 'ha3');
      await safe(p, () => { window.freshJob = window.__fj; }); await closeAll(p);
      check(vn + ' W1 pzTx: the named supervisor (Priya) sees Accept on the unassigned job; if she is no longer the supervisor on the server copy (fresh read skipped), the one-step save refuses with "Assign it to Jordan Cole first"; nothing saved',
        accP === true && fl3 === 'ok' && /Assign it to Jordan Cole first/.test(t3) && !d3.canceled && d3.cancelReq?.status === 'open', { accP, fl3, t3, d3: [!!d3.canceled, d3.cancelReq?.status] });
      // the named supervisor (on the job) may still accept on an unassigned job (unchanged)
      await mkJob(p, 'ha4', 'j5', { refNumber: 'JOB-9704', technicianId: null, lastTechId: 'u_tech1', supervisorId: 'u_super', supervisionType: 'direct' });
      await officeCancel(p, 'ha4', 'Customer canceled'); await worked(p, 'ha4');
      await as(p, 'u_super'); await open(p, 'ha4'); await click(p, '#main [data-creqaccept]', 500); const f4 = await fillPartialOff(p); await submit(p); await W(p, 2000); const d4 = await jd(p, 'ha4'); await closeAll(p);
      check(vn + ' W1 unchanged: the named G2 supervisor may still accept on the unassigned job (she signs; no "as reported")',
        f4 === 'ok' && !!d4.canceled && d4.canceled.byId === 'u_super' && !d4.canceled.asReported && d4.cancelReq?.status === 'accepted', { f4, c: d4.canceled && [d4.canceled.byId, !!d4.canceled.asReported], q: d4.cancelReq?.status });
      // record names the reporting technician: Jordan said "worked" while unassigned; office assigns Alex (G3); the owner accepts as reported
      await mkJob(p, 'ha5', 'j5', { refNumber: 'JOB-9705', technicianId: null, lastTechId: 'u_tech1' });
      await officeCancel(p, 'ha5', 'Customer canceled'); await worked(p, 'ha5');
      await upd(p, 'ha5', { technicianId: 'u_appr' });
      await as(p, 'u_owner'); await open(p, 'ha5'); await click(p, '#main [data-creqaccept]', 500);
      const asrepTxt = await q(p, '#overlays [data-asrep]'); const f5 = await fillPartialOff(p); await submit(p); await W(p, 2000); const d5 = await jd(p, 'ha5'); await closeAll(p);
      await upd(p, 'ha5', { status: 'working', technicianId: 'u_tech1' }); await as(p, 'u_tech1');
      const jCan = await safe(p, () => canStateCancel(jobById('ha5'), jobById('ha5').canceled));
      const unit = await safe(p, () => ({ a: creqRepTech({ technicianId: null, cancelReq: { techId: 'u_tech1' } }), b: creqRepTech({ technicianId: 'u_appr', cancelReq: { techId: 'u_tech1' } }), c: creqRepTech({ technicianId: 'u_appr', cancelReq: { techId: 'u_appr', worked: { byId: 'u_tech1' } } }) }));
      check(vn + ' W1 record: accepted "as reported" by the owner → asReported names Jordan Cole (who said "I already worked on it"), techId u_tech1 (not Alex, who is assigned now); the form says "as Jordan Cole reports"; once Jordan is assigned he can sign the on-site statement; creqRepTech falls back to the assigned tech, then the request\'s techId',
        f5 === 'ok' && /Jordan Cole/.test(asrepTxt || '') && d5.canceled?.asReported?.techId === 'u_tech1' && d5.canceled?.asReported?.tech === 'Jordan Cole' && jCan === true && unit.a === 'u_tech1' && unit.b === 'u_appr' && unit.c === 'u_tech1',
        { f5, asrepTxt: (asrepTxt || '').slice(0, 80), asRep: d5.canceled?.asReported, jCan, unit });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= B: S1 — last technician's account turned off =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await mkJob(p, 'hb1', 'j5', { refNumber: 'JOB-9711', technicianId: null, lastTechId: 'u_tech1' });
      await officeCancel(p, 'hb1', 'Customer canceled');
      await setActive(p, 'u_tech1', false);
      const v = {}; for (const u of ['u_owner', 'u_super', 'u_dispatch', 'u_acct']) { await as(p, u); await open(p, 'hb1');
        v[u] = { ok: await safe(p, () => ocxForOk(jobById('hb1'))), btn: await has(p, '#main [data-ocxfor]'), off: await q(p, '#main [data-ocxtechoff]'), wait: await has(p, '#main [data-ocxforwait]'), box: (await q(p, '#main [data-ocxwait]')) || '' }; }
      await as(p, 'u_owner'); const home = await safe(p, () => homeAlerts().filter(a => /JOB-9711/.test(a.t)).map(a => a.t + ' ' + a.s).join(' | '));
      check(vn + ' S1: Jordan\'s account turned off → at 0 min the office box says "(account turned off)"; the owner and Priya (G2/G1 in scope) have "Confirm for the technician" at once (no 30-min hint); the dispatcher (no licence, gas job) and the accountant do not; the owner\'s Home line says so',
        v.u_owner.ok === true && v.u_owner.btn === true && v.u_owner.wait === false && /account turned off/.test(v.u_owner.off || '') && /\(account turned off\)/.test(v.u_owner.box) &&
        v.u_super.btn === true && v.u_dispatch.btn === false && /\(account turned off\)/.test(v.u_dispatch.box) && v.u_acct.btn === false && /account turned off/.test(home) && /you can confirm it for the technician/.test(home), { v, home });
      await as(p, 'u_owner'); await open(p, 'hb1'); await click(p, '#main [data-ocxfor]', 400); await ocxFill(p, 'Jordan left the company; the customer says nobody came.'); await clearToasts(p); await submit(p); await W(p, 2000);
      const d1 = await jd(p, 'hb1'); await closeAll(p);
      check(vn + ' S1: the owner confirms at 0 min (the one-step save accepts it because the account is off) → closed, ack.forTech, ack.techId Jordan',
        d1.status === 'completed' && d1.canceled?.ack?.forTech === true && d1.canceled?.ack?.techId === 'u_tech1', { d1: [d1.status, d1.canceled?.ack] });
      // account turned back on after the form was opened → refused (not late), nothing saved
      await mkJob(p, 'hb2', 'j5', { refNumber: 'JOB-9712', technicianId: null, lastTechId: 'u_tech1' });
      await setActive(p, 'u_tech1', true); await officeCancel(p, 'hb2', 'Customer canceled'); await setActive(p, 'u_tech1', false);
      await as(p, 'u_owner'); await open(p, 'hb2'); await click(p, '#main [data-ocxfor]', 400); await ocxFill(p, 'Called the customer.');
      await safe(p, async () => { await db.doc('users/u_tech1').update({ active: true }); await loadAll(); });
      await clearToasts(p); await submit(p); await W(p, 1500); const t2 = await toasts(p); const d2 = await jd(p, 'hb2'); await closeAll(p);
      await setActive(p, 'u_tech1', true);
      check(vn + ' S1: the account is turned back on before saving → refused "still has time" (30-minute rule applies again); nothing saved',
        /still has time/.test(t2) && d2.canceled?.state === 'awaiting_tech' && !d2.canceled?.ack, { t2, st: d2.canceled?.state });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= C: S3 — the closed record names the person it was confirmed for; D: S4 hint =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await mkJob(p, 'hc1', 'j5', { refNumber: 'JOB-9721' });
      await officeCancel(p, 'hc1', 'Customer canceled');
      await as(p, 'u_owner'); await open(p, 'hc1'); const wait = await q(p, '#main [data-ocxforwait]');
      check(vn + ' S4: before 30 min the hint tells the office to open the job again after 30 minutes (no "appears here")',
        /open this job again/.test(wait || '') && !/appears here/.test(wait || ''), { wait });
      await upd(p, 'hc1', { technicianId: 'u_appr' }); await setAt(p, 'hc1', ago(31));
      await as(p, 'u_owner'); await open(p, 'hc1'); await click(p, '#main [data-ocxfor]', 400); await ocxFill(p, 'Called Alex: he did not go.'); await submit(p); await W(p, 2000); await closeAll(p);
      const d = await jd(p, 'hc1'); await open(p, 'hc1'); const rec = await q(p, '#main [data-ocxackfor]');
      check(vn + ' S3: reassigned from Jordan to Alex while waiting, confirmed for Alex → the closed record says "Confirmed for Alex Kim" (ack.techId), not Jordan (techId)',
        d.canceled?.techId === 'u_tech1' && d.canceled?.ack?.techId === 'u_appr' && /Confirmed for Alex Kim/.test(rec || '') && !/Jordan/.test(rec || ''), { techId: d.canceled?.techId, ack: d.canceled?.ack?.techId, rec });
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
