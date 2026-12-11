// r39f: fix round after review R39e + owner answers (ROADMAP "Owner answers after review R39e", "Claude's choices after review R39e").
// W1 who answers (technician / named supervisor first; office G2/G1 only when nobody else); W2 off-site answerer records the state
// "as reported by the technician (by phone)", no first-person statements; W3 the technician is told when someone else accepts;
// W4 after "I already worked on it" only "Worked on it partly" + state, the technician's text on the record; owner answer 3: a G2/G1
// confirms a waiting office cancel for the technician (how it was confirmed); W5 a waiting cancel is stopped (no address window,
// not active, never late); S1 per-person _sup id; S2 this phone's unsent work; S3 own cancel while a request is open; S4
// "submitted" after a send-back; S5 hint. Phone (390x844) + desktop (1280x800).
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
const age31 = (p, id) => safe(p, async i => { const s = await db.doc('jobs/' + i).get(); const c = Object.assign({}, s.data().canceled, { at: new Date(Date.now() - 31 * 60000).toISOString() }); await db.doc('jobs/' + i).update({ canceled: c }); await loadAll(); render(); }, id); // R39g: Confirm for the technician only after 30 min
const officeCancel = async (p, id, txt, by) => { await as(p, by || 'u_dispatch'); await open(p, id); await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, txt); await clearToasts(p); await submit(p); await W(p, 1500); };

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const errsAll = [];
    // ======================= A: W1 who answers + S1 =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      // reviewer's rv_r39f part A: Jordan (G2 + number) working on gas job j5; the dispatcher asks
      await upd(p, 'j5', { status: 'working', onSiteAt: new Date().toISOString(), arrivedAt: new Date().toISOString(), canceled: null, cancelReq: null, supervisorId: null, supervisionType: null });
      await officeCancel(p, 'j5', 'Customer called');
      const d0 = await jd(p, 'j5'); const op = d0.cancelReq?.op;
      const ans = {}; for (const u of ['u_owner', 'u_super', 'u_tech1', 'u_dispatch']) { await as(p, u); ans[u] = await safe(p, () => creqAnswerer(jobById('j5'))); }
      const names = await safe(p, () => creqNames(jobById('j5'), jobById('j5').cancelReq.byId));
      const nOwn = await nd(p, 'creq_j5_' + op + '_a_u_owner'), nSup = await nd(p, 'creq_j5_' + op + '_a_u_super'), nTech = await nd(p, 'creq_j5_' + op);
      await as(p, 'u_owner'); await open(p, 'j5');
      const a1 = await safe(p, () => ({ acc: !!document.querySelector('#main [data-creqaccept]'), wait: !!document.querySelector('#main [data-creqwait]'), who: document.querySelector('#main [data-creqwho]')?.textContent || '' }));
      await clearToasts(p); await safe(p, () => cancelJobForm(jobById('j5'), false, jobById('j5').cancelReq.op)); await W(p, 400);
      const a1t = await toasts(p); const a1f = await has(p, '#overlays form'); await closeAll(p);
      check(vn + ' W1 (reviewer rv_r39f A): Jordan (G2 + number) is on the job → only Jordan answers; the owner and the supervisor (office G2/G1) are NOT answerers, get no notice, see no Accept (a forced Accept is refused); the office box names Jordan only',
        d0.cancelReq?.status === 'open' && ans.u_tech1 === true && ans.u_owner === false && ans.u_super === false && ans.u_dispatch === false && names === 'Jordan Cole' &&
        !nOwn && !nSup && !!nTech && a1.acc === false && a1.wait === true && /Jordan/.test(a1.who) && !/Dana|Priya/.test(a1.who) && a1f === false && /already answered/.test(a1t), { ans, names, nOwn: !!nOwn, nSup: !!nSup, nTech: !!nTech, a1, a1t, a1f });
      // fallback: Priya (named G2 supervisor) asks on Alex's (G3) job → nobody first → the owner answers
      await upd(p, 'j5', { technicianId: 'u_appr', supervisorId: 'u_super', supervisionType: 'direct', status: 'arrived', cancelReq: null, cancelReqHist: [] });
      await officeCancel(p, 'j5', 'Wrong booking', 'u_super');
      const f0 = await jd(p, 'j5'); const fop = f0.cancelReq?.op;
      await as(p, 'u_owner'); const fOwn = await safe(p, () => creqAnswerer(jobById('j5'))); const nfo = await nd(p, 'creq_j5_' + fop + '_a_u_owner');
      check(vn + ' W1: when nobody else can answer (Priya, the named supervisor, asks on Alex\'s G3 job) the owner (G1 + number, in scope) may answer and gets his notice',
        f0.cancelReq?.status === 'open' && fOwn === true && !!nfo && nfo.toUser === 'u_owner', { st: f0.cancelReq?.status, fOwn, nfo: !!nfo });
      // S1: the dispatcher asks on Alex's job with Priya named → notice id …_sup_u_super; named supervisor changes to Dana → her own id
      await upd(p, 'j5', { cancelReq: null, cancelReqHist: [] });
      await officeCancel(p, 'j5', 'Customer away');
      const s0 = await jd(p, 'j5'); const sop = s0.cancelReq?.op;
      const sPri = await nd(p, 'creq_j5_' + sop + '_sup_u_super'), sOld = await nd(p, 'creq_j5_' + sop + '_sup');
      await upd(p, 'j5', { supervisorId: 'u_owner' });
      await as(p, 'u_dispatch'); await open(p, 'j5'); await click(p, '#main [data-creqresend]', 1200);
      const sDana = await nd(p, 'creq_j5_' + sop + '_sup_u_owner');
      check(vn + ' S1: the named supervisor\'s notice id is per person (…_sup_<user>); after the named supervisor changes, "Send the message again" reaches the new one',
        !!sPri && sPri.toUser === 'u_super' && !sOld && !!sDana && sDana.toUser === 'u_owner', { sPri: !!sPri, sOld: !!sOld, sDana: !!sDana });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= B: W2 off-site answerer + W3 notice =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await upd(p, 'j5', { technicianId: 'u_appr', supervisorId: 'u_super', supervisionType: 'direct', status: 'arrived', onSiteAt: new Date().toISOString(), canceled: null, cancelReq: null, tasks: [] });
      await officeCancel(p, 'j5', 'Customer called', 'u_super');
      const op = (await jd(p, 'j5')).cancelReq?.op;
      await as(p, 'u_owner'); await open(p, 'j5'); await click(p, '#main [data-creqaccept]', 500);
      const f = await safe(p, () => { const f = document.querySelector('#overlays form'); if (!f) return null; const a = f.querySelector('input[name=ap][value=none]'); a.checked = true; a.dispatchEvent(new Event('change', { bubbles: true }));
        const s = f.querySelector('input[name=st][value=off]'); s.checked = true; s.dispatchEvent(new Event('change', { bubbles: true }));
        return { asrep: f.querySelector('[data-asrep]')?.textContent || '', rep: !!f.rep, nw: f.nw.disabled, lo: f.lo.disabled }; });
      await fillCx(p, 'none', 'off', false); await clearToasts(p); await submit(p); await W(p, 1200);
      const e0 = await jd(p, 'j5'); const e0f = await has(p, '#overlays form');
      await fillCx(p, 'none', 'off', true); await clearToasts(p); await submit(p); await W(p, 2000); const t1 = await toasts(p);
      const d1 = await jd(p, 'j5'); await closeAll(p);
      const nA = await nd(p, 'creqaccby_j5_' + op + '_u_appr');
      await open(p, 'j5', 'tasks');
      const own = await safe(p, () => ({ st: canStateCancel(jobById('j5'), jobById('j5').canceled), rep: document.querySelector('[data-casrep]')?.textContent || '', btns: [...document.querySelectorAll('#main [data-cact] button')].map(x => x.textContent.trim()), item: (cancelLeftSafeItem(jobById('j5')) || {}).ok }));
      await as(p, 'u_super'); const pri = await safe(p, () => canStateCancel(jobById('j5'), jobById('j5').canceled));
      await as(p, 'u_appr'); const alex = await safe(p, () => ({ st: canStateCancel(jobById('j5'), jobById('j5').canceled) }));
      check(vn + ' W2: the owner answers off site → the form says "You were not on site", the statements are disabled, a "reported by Alex (by phone)" tick is required (refused without it, nothing saved); saved with asReported {Alex, by phone} and NO noWork / leftOff in the owner\'s name; the record shows it; the owner can never sign later, Priya (named supervisor) can; the checklist item stays open',
        !!f && /not on site/.test(f.asrep) && /Alex/.test(f.asrep) && f.rep && f.nw === true && f.lo === true && !e0.canceled && e0f === true &&
        d1.status === 'completion_review' && d1.canceled?.asReported?.techId === 'u_appr' && /Alex/.test(d1.canceled?.asReported?.tech || '') && d1.canceled?.asReported?.how === 'by phone' && d1.canceled?.byId === 'u_owner' && !d1.canceled?.noWork && !d1.canceled?.leftOff && d1.canceled?.leave?.state === 'off' &&
        /as reported by Alex/.test(own.rep) && own.st === false && !own.btns.some(x => /I left|did not work/.test(x)) && own.item === false && pri === true && alex.st === false, { f, e0: !!e0.canceled, e0f, d1: [d1.status, d1.canceled?.asReported, !!d1.canceled?.noWork, !!d1.canceled?.leftOff], own, pri, alex, t1 });
      check(vn + ' W3: someone else accepted → Alex (the technician on the job) gets a notice (fixed id creqaccby_<job>_<op>_<tech>), once',
        !!nA && nA.toUser === 'u_appr' && /accepted the office's cancel request/.test(nA.message) && /in review/.test(nA.message), { nA });
      // W3 not sent when the technician himself accepts (Jordan's own job)
      await mkJob(p, 'jb2', 'j5', { refNumber: 'JOB-9202', status: 'working', onSiteAt: new Date().toISOString() });
      await officeCancel(p, 'jb2', 'Stop please');
      const op2 = (await jd(p, 'jb2')).cancelReq?.op;
      await as(p, 'u_tech1'); await open(p, 'jb2'); await click(p, '#main [data-creqaccept]', 500);
      const g = await safe(p, () => !!document.querySelector('#overlays [data-asrep]'));
      await fillCx(p, 'none', 'safe'); await submit(p); await W(p, 2000); const g1 = await jd(p, 'jb2'); await closeAll(p);
      const nSelf = await nd(p, 'creqaccby_jb2_' + op2 + '_u_tech1');
      check(vn + ' W2/W3: the technician on the job accepts → no "not on site" block, his own statement is saved in his name, and no "someone else accepted" notice to himself',
        g === false && g1.status === 'completion_review' && g1.canceled?.noWork?.byId === 'u_tech1' && !g1.canceled?.asReported && !nSelf, { g, g1: [g1.status, g1.canceled?.noWork, g1.canceled?.asReported], nSelf: !!nSelf });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= C: W4 "I already worked on it" → only "Worked on it partly" =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await mkJob(p, 'jc1', 'j5', { refNumber: 'JOB-9301' });
      await officeCancel(p, 'jc1', 'Customer canceled');
      await as(p, 'u_tech1'); await open(p, 'jc1'); await click(p, '#main [data-ocxworked]', 400); await ocxFill(p, 'I turned the furnace off and checked the burner.'); await submit(p); await W(p, 1500);
      const op = (await jd(p, 'jc1')).cancelReq?.op;
      await open(p, 'jc1'); await click(p, '#main [data-creqaccept]', 500);
      const f = await safe(p, () => { const f = document.querySelector('#overlays form'); return f ? { kinds: [...f.querySelectorAll('input[name=ap]')].map(x => x.value), checked: f.querySelector('input[name=ap]:checked')?.value || '', said: f.querySelector('[data-techsaid]')?.textContent || '', stf: !f.querySelector('[data-stf]').hidden } : null; });
      // a forced "Did not touch" (radio added by hand) is refused
      await safe(p, () => { const f = document.querySelector('#overlays form'); const r = document.createElement('input'); r.type = 'radio'; r.name = 'ap'; r.value = 'none'; f.querySelector('input[name=ap]').parentNode.appendChild(r); });
      await fillCx(p, 'none', 'off'); await clearToasts(p); await submit(p); await W(p, 1200);
      const e0 = await jd(p, 'jc1'); const e0f = await has(p, '#overlays form');
      await closeAll(p); await open(p, 'jc1'); await click(p, '#main [data-creqaccept]', 500);
      await fillCx(p, 'partial', 'off'); await clearToasts(p); await submit(p); await W(p, 2000);
      const d1 = await jd(p, 'jc1'); await closeAll(p);
      await as(p, 'u_owner'); await open(p, 'jc1', 'tasks'); const rec = await q(p, '#main [data-ctechsaid]');
      const src = await safe(p, () => /techWorkedOf\(cur\) && kind!=="partial"/.test(cancelJobForm.toString()));
      check(vn + ' W4: after Jordan answered "I already worked on it", the Accept form offers only "Worked on it partly" (pre-selected, site state shown) and shows his text; a forced "Did not touch" is refused (nothing saved); "partly" + "Left OFF" saves with his text in the record (techSaid) and the cancel record shows it; the one-step save checks it too',
        !!f && f.kinds.join() === 'partial' && f.checked === 'partial' && /turned the furnace off/.test(f.said) && f.stf === true && !e0.canceled && e0f === true &&
        d1.status === 'completion_review' && d1.canceled?.leave?.kind === 'partial' && d1.canceled?.leave?.state === 'off' && /turned the furnace off/.test(d1.canceled?.techSaid?.what || '') && d1.cancelReq?.status === 'accepted' && d1.cancelReq?.op === op &&
        /turned the furnace off/.test(rec || '') && src === true, { f, e0: !!e0.canceled, e0f, d1: [d1.status, d1.canceled?.leave, d1.canceled?.techSaid], rec, src });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= D: owner answer 3 — confirm a waiting office cancel for the technician =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await mkJob(p, 'jd1', 'j5', { refNumber: 'JOB-9401' });
      await officeCancel(p, 'jd1', 'Customer canceled'); await age31(p, 'jd1');
      const op = (await jd(p, 'jd1')).canceled?.op;
      const who = {}; for (const u of ['u_owner', 'u_super', 'u_dispatch', 'u_tech1', 'u_appr']) { await as(p, u); await open(p, 'jd1'); who[u] = { ok: await safe(p, () => ocxForOk(jobById('jd1'))), btn: await has(p, '#main [data-ocxfor]') }; }
      await as(p, 'u_owner'); await open(p, 'jd1'); await click(p, '#main [data-ocxfor]', 400);
      const ff = await safe(p, () => document.querySelector('#overlays form')?.textContent || '');
      await ocxFill(p, ''); await clearToasts(p); await submit(p); await W(p, 800); const e0 = await jd(p, 'jd1'); const e0f = await has(p, '#overlays form');
      await ocxFill(p, 'Called the customer: nobody came. Jordan did not answer.'); await clearToasts(p); await submit(p); await W(p, 2000); const t1 = await toasts(p);
      const d1 = await jd(p, 'jd1'); const nT = await nd(p, 'ocxfor_jd1_' + op + '_u_tech1'), nO = await nd(p, 'ocxack_jd1_' + op);
      await as(p, 'u_dispatch'); await open(p, 'jd1'); const box = await q(p, '#main [data-ocxackfor]');
      check(vn + ' owner answer 3: a waiting office cancel the technician never answered — a G2/G1 with a number in scope (owner, supervisor) sees "Confirm for the technician"; the dispatcher (no licence), the technician himself and Alex (G3, not his job) do not',
        who.u_owner.ok === true && who.u_owner.btn === true && who.u_super.ok === true && who.u_super.btn === true && who.u_dispatch.ok === false && who.u_dispatch.btn === false && who.u_tech1.ok === false && who.u_tech1.btn === false && who.u_appr.ok === false, who);
      check(vn + ' owner answer 3: "how it was confirmed" is required (empty refused, nothing saved); with it the job closes under the owner\'s name (completed, state closed, ack {forTech, how, byId owner}); the technician and the office are told (fixed ids); the office sees "Confirmed for Jordan by Dana" with how',
        /How was it confirmed/.test(ff) && e0.canceled?.state === 'awaiting_tech' && e0.status === 'assigned' && e0f === true &&
        d1.status === 'completed' && !!d1.closedAt && d1.canceled?.state === 'closed' && d1.canceled?.ack?.forTech === true && d1.canceled?.ack?.byId === 'u_owner' && /nobody came/.test(d1.canceled?.ack?.how || '') &&
        !!nT && nT.toUser === 'u_tech1' && !!nO && /Confirmed for Jordan/.test(box || '') && /Dana/.test(box || ''), { e0: [e0.status, e0.canceled?.state], e0f, d1: [d1.status, d1.canceled?.state, d1.canceled?.ack], nT: !!nT, nO: !!nO, box, t1 });
      // started meanwhile (On site arrived late) → refused; withdraw still works
      await mkJob(p, 'jd2', 'j5', { refNumber: 'JOB-9402' });
      await officeCancel(p, 'jd2', 'Customer canceled'); await age31(p, 'jd2');
      await as(p, 'u_owner'); await open(p, 'jd2'); await click(p, '#main [data-ocxfor]', 400); await ocxFill(p, 'Called the customer.');
      await safe(p, async () => { await db.doc('jobs/jd2').update({ onSiteAt: new Date().toISOString() }); });
      await clearToasts(p); await submit(p); await W(p, 1500); const s1t = await toasts(p); const s1 = await jd(p, 'jd2'); await closeAll(p);
      await upd(p, 'jd2', { onSiteAt: null });
      await as(p, 'u_dispatch'); await open(p, 'jd2'); await click(p, '#main [data-ocxwd]', 400); await yes(p); const s2 = await jd(p, 'jd2');
      check(vn + ' owner answer 3: refused when the job has started meanwhile (not closed); Withdraw cancel still works afterwards',
        /has started/.test(s1t) && s1.status === 'assigned' && s1.canceled?.state === 'awaiting_tech' && !s2.canceled && (s2.ocxHist || []).slice(-1)[0]?.state === 'withdrawn', { s1t, s1: [s1.status, s1.canceled?.state], s2: [!!s2.canceled, (s2.ocxHist || []).map(x => x.state)] });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= E: W5 waiting cancel = stopped =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await upd(p, 'j2', { status: 'assigned' });   // the seed's live job (Working) — out of the way so j10 is the only candidate
      await upd(p, 'j10', { status: 'en_route', canceled: null, cancelReq: null, scheduledAt: new Date().toISOString() });
      await as(p, 'u_tech1'); const A0 = await safe(p, () => activeJob()?.id || null);
      await officeCancel(p, 'j10', 'Customer canceled');
      const st = (await jd(p, 'j10')).canceled?.state;
      await as(p, 'u_tech1');
      const B = await safe(p, () => { const j = jobById('j10'); return { pend: ocxPending(j), active: activeJob()?.id || null, win: custWindowOpen(j), nav: custView(j).canNav }; });
      const lb = await safe(p, () => document.body.textContent.includes('JOB-1010') && !!document.querySelector('[data-livebar], .livebar') && (document.querySelector('[data-livebar], .livebar')?.textContent || '').includes('JOB-1010'));
      // isLate: an assigned job 2 h past its time with a waiting cancel
      await mkJob(p, 'je2', 'j5', { refNumber: 'JOB-9502', scheduledAt: ago(120) });
      const late0 = await safe(p, () => isLate(jobById('je2')));
      await officeCancel(p, 'je2', 'Customer canceled');
      const late1 = await safe(p, () => isLate(jobById('je2'))); const lh = await safe(p, () => homeAlerts().map(a => a.t).filter(t => /JOB-9502/.test(t) && /late/i.test(t)));
      // after a withdraw j10 is active again
      await as(p, 'u_dispatch'); await open(p, 'j10'); await click(p, '#main [data-ocxwd]', 400); await yes(p);
      await as(p, 'u_tech1'); const A = await safe(p, () => ({ win: custWindowOpen(jobById('j10')), active: activeJob()?.id || null }));
      check(vn + ' W5 (reviewer rv_r39f B): a waiting office cancel on an En route job → no customer address window (custWindowOpen / canNav false), not the active job (live bar), never "late"; after Withdraw it is active again',
        A0 === 'j10' && st === 'awaiting_tech' && B.pend === true && B.win === false && B.nav === false && B.active !== 'j10' && lb === false && late0 === true && late1 === false && !lh.length && A.win === true && A.active === 'j10', { A0, st, B, lb, late0, late1, lh, A });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= F: S2 this phone's unsent work; S5 hint =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await mkJob(p, 'jf1', 'j5', { refNumber: 'JOB-9601' });
      await officeCancel(p, 'jf1', 'Customer canceled');
      await as(p, 'u_tech1'); await open(p, 'jf1');
      const hint = await q(p, '#main [data-ocxnotehint]');
      // a hazard report saved on this phone for the job
      await safe(p, () => { localStorage.setItem('sr_hzdraft_test1', JSON.stringify({ mode: mode === 'preview' ? 'preview' : 'live', jobId: 'jf1', byId: 'u_tech1', at: new Date().toISOString(), description: 'Smell of gas' })); });
      await clearToasts(p); await click(p, '#main [data-ocxok]', 400); await yes(p); const t1 = await toasts(p); const d1 = await jd(p, 'jf1');
      await safe(p, () => localStorage.removeItem('sr_hzdraft_test1'));
      // unsaved typing in a job form (not the cancel-answer forms)
      await safe(p, () => { DRAFT_KEYS.add(draftKeyOf(draftScope(), 'jf1', 'readings')); });
      await open(p, 'jf1'); await clearToasts(p); await click(p, '#main [data-ocxok]', 400); await yes(p); const t2 = await toasts(p); const d2 = await jd(p, 'jf1');
      await safe(p, () => { DRAFT_KEYS.delete(draftKeyOf(draftScope(), 'jf1', 'readings')); DRAFT_KEYS.add(draftKeyOf(draftScope(), 'jf1', 'ocxworked')); });
      await open(p, 'jf1'); await clearToasts(p); await click(p, '#main [data-ocxok]', 400); await yes(p); const t3 = await toasts(p); const d3 = await jd(p, 'jf1');
      check(vn + ' S5: the technician\'s waiting-cancel card says a note / hazard report / red tag now counts as work (then only "I already worked on it")', /counts as work/.test(hint || ''), { hint });
      check(vn + ' S2: "OK, I did not work on it" is refused while this phone holds a saved hazard report or unsaved typing for the job (nothing saved); typing only in the "I already worked on it" form does not block it — then it closes',
        /not sent/.test(t1) && /hazard report/.test(t1) && d1.status === 'assigned' && d1.canceled?.state === 'awaiting_tech' && /not sent/.test(t2) && /typing/.test(t2) && d2.status === 'assigned' &&
        d3.status === 'completed' && d3.canceled?.state === 'closed', { t1, t2, t3, d1: [d1.status, d1.canceled?.state], d2: d2.status, d3: [d3.status, d3.canceled?.state] });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= G: S3 own cancel while a request is open; S4 submitted after a send-back =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await mkJob(p, 'jg1', 'j5', { refNumber: 'JOB-9701', status: 'working', onSiteAt: new Date().toISOString() });
      await officeCancel(p, 'jg1', 'Stop please');
      await as(p, 'u_tech1'); await open(p, 'jg1');
      await safe(p, () => cancelJobForm(jobById('jg1'))); await W(p, 400);
      const g0 = await safe(p, () => { const f = document.querySelector('#overlays form'); const a = f.querySelector('input[name=ap][value=none]'); a.checked = true; a.dispatchEvent(new Event('change', { bubbles: true })); return { stf: !f.querySelector('[data-stf]').hidden, req: !f.querySelector('[data-stfreq]').hidden }; });
      await fillCx(p, 'none'); await clearToasts(p); await submit(p); await W(p, 1200); const e0 = await jd(p, 'jg1'); const e0f = await has(p, '#overlays form');
      await fillCx(p, 'none', 'safe'); await clearToasts(p); await submit(p); await W(p, 2000); const d1 = await jd(p, 'jg1'); await closeAll(p);
      const src = await safe(p, () => /\(reqOp \|\| creqOpen\(cur\)\) && gasRules\(cur\) && jobStarted\(cur\) && !leave\.state/.test(cancelJobForm.toString()));
      check(vn + ' S3: Jordan\'s own Cancel while an office request is open on a started gas job asks for the site state (shown, required: refused without it); with "Left safe" it saves and answers the request (accepted); the one-step save checks it too',
        g0.stf === true && g0.req === true && !e0.canceled && e0f === true && d1.status === 'completion_review' && d1.canceled?.leave?.state === 'safe' && d1.cancelReq?.status === 'accepted' && src === true, { g0, e0: !!e0.canceled, e0f, d1: [d1.status, d1.canceled?.leave, d1.cancelReq?.status], src });
      // S4: submitted while a request was open, then sent back → no "Submitted for review instead" box; a new request can be sent
      await mkJob(p, 'jg2', 'j5', { refNumber: 'JOB-9702', status: 'working', onSiteAt: new Date().toISOString() });
      await officeCancel(p, 'jg2', 'Stop please');
      await as(p, 'u_tech1'); await safe(p, async () => { const c0 = window.completionItems; window.completionItems = () => []; await advanceJob(jobById('jg2')); window.completionItems = c0; }); await W(p, 800);
      const s0 = await jd(p, 'jg2');
      await as(p, 'u_dispatch'); await open(p, 'jg2'); const s0b = await has(p, '#main [data-creqsub]');
      await upd(p, 'jg2', { status: 'working' });   // sent back (status working again; the request stays "submitted")
      await open(p, 'jg2');
      const s1 = await safe(p, () => ({ sub: creqSubmitted(jobById('jg2')), box: !!document.querySelector('#main [data-creqsub]'), can: ocxCan(jobById('jg2')), btn: document.querySelector('#main [data-ocxbtn]')?.textContent || '' }));
      check(vn + ' S4: "Submitted for review instead" shows while the job is in review; after a send-back (Working again) it is gone and the office may send a new request',
        s0.cancelReq?.status === 'submitted' && s0b === true && s1.sub === false && s1.box === false && s1.can === true && /Ask the technician to cancel/.test(s1.btn), { s0: s0.cancelReq?.status, s0b, s1 });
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
