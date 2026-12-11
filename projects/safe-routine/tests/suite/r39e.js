// r39e: fix round after review R39d + owner answers (ROADMAP "Owner answers after review R39d", "Claude's choices after review R39d").
// 1 W1: any other G2/G1 in scope answers; "nobody can answer" before sending; Withdraw request (+ reviewer's rv_r39e scenario)
// 2 office cancel of an assigned NOT-started job waits for the technician ("OK, I did not work on it" / "I already worked on it");
//   office withdraw; stale answers refused
// 3 Accept on a STARTED gas job always records the site state; 4 W2 canceled job is never a service visit (+ rv_r39e2 scenario),
// Reports, Archive CSV; 5 W3 technician writes refused on an office-canceled job (status save in one step, readings, leak test,
// cancel form); 6 W4 request not answerable once submitted; 7 S1 Accept in one step (stale / two answerers);
// 8 S2 fieldOk on non-gas answerer; 9 S3 unsentOn = started; 10 S5 reassignment notices. Phone (390x844) + desktop (1280x800).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 300) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 250); };
const upd = (p, id, data) => safe(p, async ([i, d]) => { await db.doc('jobs/' + i).update(d); await loadAll(); render(); }, [id, data]);
const jd = async (p, id) => (await safe(p, async i => { const s = await db.doc('jobs/' + i).get(); return s.exists ? s.data() : null; }, id)) || {};
const nd = (p, id) => safe(p, async i => { const s = await db.doc('notifications/' + i).get(); return s.exists ? s.data() : null; }, id);
const evs = async (p, id) => (await safe(p, async i => (await db.collection('jobs/' + i + '/events').get()).docs.map(d => Object.assign({ id: d.id }, d.data())), id)) || [];
const toasts = async p => String(await safe(p, () => [...document.querySelectorAll('.toast, [class*=toast]')].map(t => t.textContent.trim()).filter(Boolean).join(' | ')) || '');
const clearToasts = p => safe(p, () => document.querySelectorAll('.toast').forEach(t => t.remove()));
const open = async (p, id, tab) => { await safe(p, ([i, t]) => openJob(i, t), [id, tab || 'overview']); await W(p, 500); };
const closeAll = p => safe(p, () => { document.querySelectorAll('#overlays > *').forEach(x => { x._keep = false; }); while (document.querySelector('#overlays').children.length) closeOverlay(); });
const userUpd = (p, id, d) => safe(p, async ([i, x]) => { await db.doc('users/' + i).update(x); await loadAll(); render(); }, [id, d]);
const submit = p => safe(p, () => document.querySelector('#overlays form').requestSubmit());
const home = async p => (await safe(p, () => homeAlerts().map(a => a.t + ' :: ' + (a.s || '')))) || [];
const q = (p, sel) => safe(p, s => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; }, sel);
const has = (p, sel) => safe(p, s => !!document.querySelector(s), sel);
const click = async (p, sel, ms) => { const r = await safe(p, s => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await W(p, ms || 400); return r; };
const yes = p => click(p, '[data-yes]', 1500);
const fillCx = (p, kind, st) => safe(p, ([k, x]) => { const f = document.querySelector('#overlays form'); if (!f || !f.r) return 'noform';
  f.r.value = CANCEL_REASONS[0]; f.r.dispatchEvent(new Event('change', { bubbles: true }));
  const a = f.querySelector('input[name=ap][value=' + k + ']'); if (!a) return 'nokind';
  a.checked = true; a.dispatchEvent(new Event('change', { bubbles: true }));
  if (k === 'partial') f.did.value = 'Checked the burner.';
  if (x){ const s = f.querySelector('input[name=st][value=' + x + ']'); if (!s) return 'nostate'; s.checked = true; s.dispatchEvent(new Event('change', { bubbles: true })); if (x === 'off' && !f.lo.disabled) f.lo.checked = true; }
  if (k !== 'partial' && !f.nw.disabled) f.nw.checked = true;
  f.d.value = 'Customer asked to stop.'; return 'ok'; }, [kind, st]);
const ocxFill = (p, txt) => safe(p, t => { const f = document.querySelector('#overlays form'); if (!f || !f.r) return 'noform'; f.r.value = t; return f.dataset.ocx || 'form'; }, txt);
const ago = m => new Date(Date.now() - m * 60000).toISOString();
// a fresh job cloned from a seed job (no records, not started)
const mkJob = (p, id, base, extra) => safe(p, async ([i, bId, x]) => { const b = Object.assign({}, jobById(bId)); delete b.id;
  ['canceled', 'cancelReq', 'cancelReqHist', 'ocxHist', 'paused', 'lastPause', 'onSiteAt', 'arrivedAt', 'readings', 'unsentOn', 'review', 'submittedAt', 'submittedBy', 'submittedById', 'closedAt', 'forwarded', 'sendBacks'].forEach(k => delete b[k]);
  Object.assign(b, { status: 'assigned', technicianId: 'u_tech1', supervisorId: null, supervisionType: null, tasks: [], leakTest: { status: 'not_set' }, scheduledAt: new Date(Date.now() + 2 * 86400000).toISOString(), createdAt: new Date().toISOString() }, x);
  await db.doc('jobs/' + i).set(b); await loadAll(); render(); return { gas: gasRules(jobById(i)), started: jobStarted(jobById(i)) }; }, [id, base, extra || {}]);
const pendCancel = (p, id, by) => upd(p, id, { canceled: { office: true, op: 'op_inj' + Math.floor(Math.random() * 1e6), reason: 'Canceled by the office', details: 'Injected on another device', by: 'Marcus Ibe', byId: by || 'u_dispatch', at: new Date().toISOString(), status: 'x', techId: 'u_tech1', state: 'awaiting_tech', ack: null, leave: {} } });

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const errsAll = [];
    // ======================= A: item 1 — who answers, nobody can answer, Withdraw =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      // reviewer's rv_r39e: Priya (named G2 supervisor, supervisor role) sends the request on Alex's (G3) started gas job j5
      await upd(p, 'j5', { technicianId: 'u_appr', supervisorId: 'u_super', supervisionType: 'direct', status: 'arrived', onSiteAt: new Date().toISOString(), canceled: null, cancelReq: null, tasks: [] });
      await as(p, 'u_super'); await open(p, 'j5');
      await click(p, '#main [data-ocxbtn]', 300);
      const a0f = await safe(p, () => { const f = document.querySelector('#overlays form'); return { none: !!f.querySelector('[data-creqnone]'), txt: f.textContent, dis: f.querySelector('[data-ocxsave]').disabled }; });
      await ocxFill(p, 'Customer called'); await clearToasts(p); await submit(p); await W(p, 1500);
      const a0d = await jd(p, 'j5'); const op = a0d.cancelReq?.op;
      const ans = {}; for (const u of ['u_super', 'u_appr', 'u_owner', 'u_dispatch', 'u_tech1']) { await as(p, u); ans[u] = await safe(p, () => creqAnswerer(jobById('j5'))); }
      const nOwn = await nd(p, 'creq_j5_' + op + '_a_u_owner'), nAlex = await nd(p, 'creq_j5_' + op), nSup = await nd(p, 'creq_j5_' + op + '_sup');
      await as(p, 'u_owner'); await open(p, 'j5');
      const a1 = await safe(p, () => ({ acc: !!document.querySelector('#main [data-creqaccept]'), rej: !!document.querySelector('#main [data-creqreject]'), wait: !!document.querySelector('#main [data-creqwait]'), who: document.querySelector('#main [data-creqwait] [data-creqwho]')?.textContent || '' }));
      const a1h = await home(p);
      check(vn + ' item 1 (reviewer rv_r39e): Priya (named G2 supervisor) sends the request on Alex\'s (G3) started gas job → the owner (G1 + number, in scope) is an answerer and gets his own notice (fixed id …_a_u_owner); Priya (requester), Alex (G3), the dispatcher (no licence) and Jordan (not on the job) are not; the owner sees Accept / Reject and the office box names who can answer',
        a0f.none === false && a0f.dis === false && /Dana/.test(a0f.txt) && a0d.cancelReq?.status === 'open' && ans.u_super === false && ans.u_appr === false && ans.u_owner === true && ans.u_dispatch === false && ans.u_tech1 === false &&
        !!nOwn && nOwn.toUser === 'u_owner' && !!nAlex && nAlex.toUser === 'u_appr' && !nSup && a1.acc && a1.rej && a1.wait && /Dana/.test(a1.who) && a1h.some(x => /you can accept or reject/.test(x)), { a0f: { none: a0f.none, dis: a0f.dis }, ans, nOwn: !!nOwn, nAlex: !!nAlex, nSup: !!nSup, a1, a1h: a1h.filter(x => /JOB-1005/.test(x)) });
      // Withdraw: Alex can't; the dispatcher (office in scope, not the requester) can; Priya (requester) withdraws
      await as(p, 'u_appr'); const wA = await safe(p, () => creqWithdrawOk(jobById('j5')));
      await as(p, 'u_dispatch'); const wD = await safe(p, () => creqWithdrawOk(jobById('j5')));
      await as(p, 'u_super'); await open(p, 'j5'); const wbtn = await has(p, '#main [data-creqwd]');
      await clearToasts(p); await click(p, '#main [data-creqwd]', 400); await yes(p); const wt = await toasts(p);
      const wd = await jd(p, 'j5'); const nwA = await nd(p, 'creqwd_j5_' + op + '_u_appr'), nwO = await nd(p, 'creqwd_j5_' + op + '_u_owner');
      const wev = (await evs(p, 'j5')).filter(e => e.id === 'creqwd_' + op);
      await open(p, 'j5'); const w2 = await safe(p, () => ({ btn: document.querySelector('#main [data-ocxbtn]')?.textContent || '', can: ocxCan(jobById('j5')), wait: !!document.querySelector('#main [data-creqwait]') }));
      await as(p, 'u_appr'); const wAh = await home(p);
      check(vn + ' item 1 Withdraw: offered to the requester and any office person in scope (not to Alex); withdrawing keeps the request as "withdrawn" (history), cancels nothing (job still On site, not canceled), tells Alex and the owner (fixed ids), one timeline line; a new request can then be sent',
        wA === false && wD === true && wbtn === true && wd.cancelReq?.status === 'withdrawn' && wd.cancelReq?.answer?.byId === 'u_super' && wd.status === 'arrived' && !wd.canceled && !!nwA && !!nwO && wev.length === 1 &&
        w2.can === true && /Ask the technician to cancel/.test(w2.btn) && w2.wait === false && !wAh.some(x => /JOB-1005: the office asks/.test(x)), { wA, wD, wbtn, st: wd.status, q: wd.cancelReq?.status, nwA: !!nwA, nwO: !!nwO, wev: wev.length, w2, wt });
      // new request: the withdrawn one goes to the history
      await click(p, '#main [data-ocxbtn]', 300); await as(p, 'u_super'); await open(p, 'j5'); await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, 'Second try'); await submit(p); await W(p, 1500);
      const w3 = await jd(p, 'j5');
      // stale withdraw: answered (rejected) on another device meanwhile
      await safe(p, async () => { const d = (await db.doc('jobs/j5').get()).data(); await db.doc('jobs/j5').update({ cancelReq: Object.assign({}, d.cancelReq, { status: 'rejected', answer: { by: 'Dana', byId: 'u_owner', at: new Date().toISOString(), reason: 'x' } }) }); });
      await clearToasts(p); await click(p, '#main [data-creqwd]', 400); await yes(p); const w4t = await toasts(p); const w4 = await jd(p, 'j5');
      check(vn + ' item 1: a new request after a withdraw keeps the withdrawn one in cancelReqHist; a withdraw after the request was answered on another device is refused (nothing changed); CREQ_GONE_MSG mentions withdrawn and submitted for review',
        w3.cancelReq?.status === 'open' && (w3.cancelReqHist || []).some(x => x.status === 'withdrawn') && /already answered or withdrawn/.test(w4t) && w4.cancelReq?.status === 'rejected' &&
        await safe(p, () => /withdrawn/.test(CREQ_GONE_MSG) && /submitted for review/.test(CREQ_GONE_MSG)), { w3: [w3.cancelReq?.status, (w3.cancelReqHist || []).map(x => x.status)], w4t, w4: w4.cancelReq?.status });
      // nobody can answer: the owner has no gas licence → Priya's form says so and does not send (forced submit refused)
      await upd(p, 'j5', { cancelReq: null, cancelReqHist: [] }); await userUpd(p, 'u_owner', { gasLicence: 'none', tssaCertNumber: '' });
      await as(p, 'u_super'); await open(p, 'j5'); await click(p, '#main [data-ocxbtn]', 300);
      const n0 = await safe(p, () => { const f = document.querySelector('#overlays form'); return { none: f.querySelector('[data-creqnone]')?.textContent || '', dis: f.querySelector('[data-ocxsave]').disabled }; });
      await ocxFill(p, 'Nobody to answer'); await safe(p, () => { document.querySelector('#overlays [data-ocxsave]').disabled = false; }); await clearToasts(p); await submit(p); await W(p, 1200);
      const n0t = await toasts(p); const n0d = await jd(p, 'j5'); await closeAll(p);
      await userUpd(p, 'u_owner', { gasLicence: 'G1', tssaCertNumber: 'TEST-000101' });
      check(vn + ' item 1: when nobody but the requester could answer (owner without a gas licence), the form says so ("Nobody can answer"), Send is disabled, and a forced send is refused — no request saved',
        /Nobody can answer/.test(n0.none) && n0.dis === true && /Nobody can answer/.test(n0t) && !n0d.cancelReq, { n0, n0t, q: n0d.cancelReq });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= B: item 2 — office cancel of an assigned NOT-started job waits for the technician =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      const mk = await mkJob(p, 'jx2', 'j5', { refNumber: 'JOB-9102' });
      await as(p, 'u_dispatch'); await open(p, 'jx2');
      const b0 = await safe(p, () => document.querySelector('#main [data-ocxbtn]')?.dataset.ocxbtn || null);
      await click(p, '#main [data-ocxbtn]', 300);
      const b0f = await safe(p, () => document.querySelector('#overlays form')?.textContent || '');
      await ocxFill(p, 'Customer called — not needed.'); await clearToasts(p); await submit(p); await W(p, 1500); const b0t = await toasts(p);
      const b0d = await jd(p, 'jx2'); const op = b0d.canceled?.op; const n0 = await nd(p, 'ocx_jx2_' + op);
      await open(p, 'jx2'); const b0o = await safe(p, () => ({ wait: document.querySelector('#main [data-ocxwait]')?.textContent || '', wd: !!document.querySelector('#main [data-ocxwd]'), rs: !!document.querySelector('#main [data-ocxresend]'), btn: !!document.querySelector('#main [data-ocxbtn]'), pill: creqPill(jobById('jx2')) }));
      const b0h = await home(p);
      check(vn + ' item 2: office cancel of an assigned, NOT started gas job — NOT closed (status stays Assigned, canceled.state awaiting_tech); the form says it waits for the technician; Jordan gets a notice (fixed id) asking "OK, I did not work on it" / "I already worked on it"; the office sees "waiting for the technician\'s confirmation" with Withdraw and Send again (job, Home, pill)',
        mk.gas === true && mk.started === false && b0 === 'direct' && /NOT closed yet/.test(b0f) && b0d.status === 'assigned' && b0d.canceled?.state === 'awaiting_tech' && !b0d.closedAt && !!n0 && n0.toUser === 'u_tech1' && /I already worked on it/.test(n0.message) &&
        /waiting for the technician's confirmation/.test(b0o.wait) && b0o.wd && b0o.rs && !b0o.btn && /Cancel not confirmed/.test(b0o.pill) && b0h.some(x => /JOB-9102: canceled — waiting for Jordan/.test(x)), { mk, b0, st: b0d.status, c: b0d.canceled, n0: n0 && n0.message, b0o, b0h: b0h.filter(x => /JOB-9102/.test(x)), b0t });
      // the technician: stopped at once
      await as(p, 'u_tech1'); const b1h = await home(p); await open(p, 'jx2');
      const b1 = await safe(p, () => { const j = jobById('jx2'); return { ask: document.querySelector('#main [data-ocxask]')?.textContent || '', ok: !!document.querySelector('#main [data-ocxok]'), wk: !!document.querySelector('#main [data-ocxworked]'), adv: can.advance(j), fw: can.fieldWork(j), cx: can2.cancel(j) }; });
      await clearToasts(p); await safe(p, () => advanceJob(jobById('jx2'))); await W(p, 1200); const b1t = await toasts(p); const b1d = await jd(p, 'jx2');
      check(vn + ' item 2: Jordan sees "Canceled by the office — confirm" (Home + job) with both answers; he can no longer advance, record or cancel (can.advance / fieldWork / cancel false); a forced On the way is refused, status unchanged',
        b1h.some(x => /JOB-9102: canceled by the office — confirm/.test(x)) && /Canceled by the office — confirm/.test(b1.ask) && b1.ok && b1.wk && b1.adv === false && b1.fw === false && b1.cx === false && /office canceled this job/.test(b1t) && b1d.status === 'assigned', { b1h: b1h.filter(x => /JOB-9102/.test(x)), b1, b1t, st: b1d.status });
      // 31 minutes: reminder; then the office withdraws → back as before
      await upd(p, 'jx2', { canceled: Object.assign({}, b0d.canceled, { at: ago(31) }) }); await as(p, 'u_dispatch'); await open(p, 'jx2');
      const b2 = await safe(p, () => ({ late: document.querySelector('#main [data-ocxlate]')?.textContent || '', pill: creqPill(jobById('jx2')) })); const b2h = await home(p);
      await clearToasts(p); await click(p, '#main [data-ocxwd]', 400); await yes(p); const b2t = await toasts(p);
      const b2d = await jd(p, 'jx2'); const nwd = await nd(p, 'ocxwd_jx2_' + op + '_u_tech1');
      await as(p, 'u_tech1'); const b2j = await safe(p, () => ({ adv: can.advance(jobById('jx2')), fw: can.fieldWork(jobById('jx2')) }));
      check(vn + ' item 2: after 30 minutes with no answer the office sees the reminder (job, Home, pill); Withdraw cancel → canceled cleared, kept in ocxHist as "withdrawn", status as before; Jordan told (fixed id) and may work again',
        /No answer for 30 min/.test(b2.late) && /No answer 30 min/.test(b2.pill) && b2h.some(x => /JOB-9102: canceled, no answer for 30 min/.test(x)) && !b2d.canceled && b2d.status === 'assigned' && (b2d.ocxHist || []).slice(-1)[0]?.state === 'withdrawn' && !!nwd && nwd.toUser === 'u_tech1' && b2j.adv === true && b2j.fw === true,
        { b2, b2h: b2h.filter(x => /JOB-9102/.test(x)), c: b2d.canceled, hist: (b2d.ocxHist || []).map(x => x.state), nwd: !!nwd, b2j, b2t });
      // cancel again; work arrives late (offline) → "OK, I did not work on it" refused; "I already worked on it" → request
      await as(p, 'u_dispatch'); await open(p, 'jx2'); await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, 'Customer canceled again.'); await submit(p); await W(p, 1500);
      const b3d0 = await jd(p, 'jx2'); const op2 = b3d0.canceled?.op;
      await safe(p, async () => { await db.doc('jobs/jx2').update({ onSiteAt: new Date().toISOString() }); });
      await as(p, 'u_tech1'); await open(p, 'jx2'); await clearToasts(p); await click(p, '#main [data-ocxok]', 400); await yes(p); const b3t = await toasts(p); const b3d = await jd(p, 'jx2');
      await open(p, 'jx2'); await click(p, '#main [data-ocxworked]', 400); await clearToasts(p); await submit(p); await W(p, 500);
      const b3e = (await jd(p, 'jx2')).canceled?.state;
      await ocxFill(p, 'I was on site this morning and turned the furnace off.'); await clearToasts(p); await submit(p); await W(p, 1500); const b4t = await toasts(p);
      const b4d = await jd(p, 'jx2'); const nwk = await nd(p, 'ocxworked_jx2_' + op2), nA1 = await nd(p, 'creq_jx2_' + op2 + '_a_u_owner'), nA2 = await nd(p, 'creq_jx2_' + op2 + '_a_u_super');
      const b4s = await safe(p, () => ({ started: jobStarted(jobById('jx2')), ans: creqAnswerer(jobById('jx2')) }));
      check(vn + ' item 2: work that arrived late (On site on the server) — "OK, I did not work on it" is refused (not closed); "I already worked on it" needs a text, then becomes a normal cancel request (canceled cleared, ocxHist "tech_worked", cancelReq open with worked) — the office is told (fixed id); R39f W1: the office G2/G1s get NO notice (Jordan, G2 on the job, answers); the job now counts as started and Jordan (G2) may answer',
        b3d0.canceled?.state === 'awaiting_tech' && /it has started/.test(b3t) && b3d.status === 'assigned' && b3d.canceled?.state === 'awaiting_tech' && b3e === 'awaiting_tech' &&
        !b4d.canceled && (b4d.ocxHist || []).slice(-1)[0]?.state === 'tech_worked' && b4d.cancelReq?.status === 'open' && b4d.cancelReq?.op === op2 && /turned the furnace off/.test(b4d.cancelReq?.worked?.what || '') && b4d.cancelReq?.byId === 'u_dispatch' &&
        !!nwk && nwk.toRole === 'office' && !nA1 && !nA2 && b4s.started === true && b4s.ans === true, { b3t, b3st: [b3d.status, b3d.canceled?.state], b3e, c: b4d.canceled, hist: (b4d.ocxHist || []).map(x => x.state), q: b4d.cancelReq, nwk: !!nwk, nA1: !!nA1, nA2: !!nA2, b4s, b4t });
      // the office sees the request with what was done; Jordan accepts: the site state is required (item 3), even with "Did not touch"
      await as(p, 'u_dispatch'); await open(p, 'jx2'); const b5o = await q(p, '#main [data-creqworked]');
      await as(p, 'u_tech1'); await open(p, 'jx2'); await click(p, '#main [data-creqaccept]', 400);
      // R39f W4 (owner answer after review R39e): after "I already worked on it" only "Worked on it partly" is offered
      const b5f = await safe(p, () => { const f = document.querySelector('#overlays form'); return { kinds: [...f.querySelectorAll('input[name=ap]')].map(x => x.value).join(), stf: !f.querySelector('[data-stf]').hidden }; });
      await fillCx(p, 'partial'); await clearToasts(p); await submit(p); await W(p, 1200); const b5e = await jd(p, 'jx2');
      await fillCx(p, 'partial', 'off'); await clearToasts(p); await submit(p); await W(p, 2000); const b5d = await jd(p, 'jx2'); await closeAll(p);
      const b5c = await safe(p, () => { const i = cancelLeftSafeItem(jobById('jx2')); return i ? { label: i.label, ok: i.ok } : null; });
      check(vn + ' item 2 + 3 (changed in R39f, W4): the office sees what the technician did; Jordan\'s Accept offers only "Worked on it partly" with the site state and refuses a save without the state; with "Left OFF" it saves (to review, state off + his statement; request accepted); the checklist item is the OFF statement',
        /turned the furnace off/.test(b5o || '') && b5f.kinds === 'partial' && b5f.stf && !b5e.canceled && b5d.status === 'completion_review' && b5d.canceled?.leave?.kind === 'partial' && b5d.canceled?.leave?.state === 'off' && !!b5d.canceled?.leftOff && !b5d.canceled?.noWork && b5d.cancelReq?.status === 'accepted' &&
        !!b5c && /left OFF/.test(b5c.label) && !/did not work on/.test(b5c.label) && b5c.ok === true, { b5o, b5f, e: !!b5e.canceled, d: [b5d.status, b5d.canceled?.leave, !!b5d.canceled?.leftOff, !!b5d.canceled?.noWork, b5d.cancelReq?.status], b5c });
      // confirm path: a stale confirm (withdrawn on another device) is refused; then "OK, I did not work on it" closes it
      await mkJob(p, 'jx4', 'j5', { refNumber: 'JOB-9104' });
      await as(p, 'u_dispatch'); await open(p, 'jx4'); await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, 'Duplicate booking.'); await submit(p); await W(p, 1500);
      const c0 = await jd(p, 'jx4'); const op4 = c0.canceled?.op;
      await as(p, 'u_tech1'); await open(p, 'jx4');
      await safe(p, async () => { const d = (await db.doc('jobs/jx4').get()).data(); await db.doc('jobs/jx4').update({ canceled: null, ocxHist: [Object.assign({}, d.canceled, { state: 'withdrawn' })] }); });
      await clearToasts(p); await click(p, '#main [data-ocxok]', 400); await yes(p); const c1t = await toasts(p); const c1 = await jd(p, 'jx4');
      await upd(p, 'jx4', { canceled: c0.canceled, ocxHist: [] });
      await as(p, 'u_tech1'); await open(p, 'jx4'); await clearToasts(p); await click(p, '#main [data-ocxok]', 400); await yes(p); const c2t = await toasts(p);
      const c2 = await jd(p, 'jx4'); const nack = await nd(p, 'ocxack_jx4_' + op4); const c2ev = (await evs(p, 'jx4')).filter(e => e.id === 'ocxack_' + op4);
      await as(p, 'u_dispatch'); await open(p, 'jx4'); const c2o = await q(p, '#main [data-ocxacked]'); const c2h = await home(p);
      check(vn + ' item 2: a confirm after the office withdrew on another device is refused (nothing saved); "OK, I did not work on it" closes the job now (completed, state closed, ack {noWork}); the office is told (fixed id), one timeline line, sees "Technician confirmed", no reminder left',
        /already answered or withdrawn/.test(c1t) && !c1.canceled && c1.status === 'assigned' && c2.status === 'completed' && !!c2.closedAt && c2.canceled?.state === 'closed' && c2.canceled?.ack?.noWork === true && c2.canceled?.ack?.byId === 'u_tech1' && !!nack && c2ev.length === 1 &&
        /Technician confirmed/.test(c2o || '') && !c2h.some(x => /JOB-9104/.test(x)), { c1t, c1: [c1.status, !!c1.canceled], c2: [c2.status, c2.canceled?.state, c2.canceled?.ack], nack: !!nack, ev: c2ev.length, c2o, c2t });
      // non-gas (plumbing) clone: "I already worked on it" → request; Accept with "Did not touch" needs no site state
      await mkJob(p, 'jx5', 'j10', { refNumber: 'JOB-9105' });
      await as(p, 'u_dispatch'); await open(p, 'jx5'); await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, 'Customer fixed the tap.'); await submit(p); await W(p, 1500);
      await as(p, 'u_tech1'); await open(p, 'jx5'); await click(p, '#main [data-ocxworked]', 400); await ocxFill(p, 'Looked at it yesterday.'); await submit(p); await W(p, 1500);
      await open(p, 'jx5'); await click(p, '#main [data-creqaccept]', 400);
      // R39f W4: after "I already worked on it" also a non-gas job offers only "Worked on it partly" (+ the state it was left in)
      const g0 = await safe(p, () => { const f = document.querySelector('#overlays form'); return f ? [...f.querySelectorAll('input[name=ap]')].map(x => x.value).join() : 'noform'; });
      await fillCx(p, 'partial', 'safe'); await submit(p); await W(p, 2000); const g0d = await jd(p, 'jx5'); await closeAll(p);
      const ung = await mkJob(p, 'jx9', 'j6', { refNumber: 'JOB-9109', technicianId: null });
      await as(p, 'u_dispatch'); await open(p, 'jx9'); await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, 'Duplicate.'); await submit(p); await W(p, 1500); const ugd = await jd(p, 'jx9');
      check(vn + ' item 2 (changed in R39f, W4): on a non-gas job the same flow works and Accept offers only "Worked on it partly" (with its state); an UNASSIGNED job is still canceled and closed directly',
        g0 === 'partial' && g0d.status === 'completion_review' && g0d.canceled?.leave?.kind === 'partial' && g0d.canceled?.leave?.state === 'safe' && g0d.cancelReq?.status === 'accepted' && ugd.status === 'completed' && ugd.canceled?.office === true && !ugd.canceled?.techId, { g0, g0d: [g0d.status, g0d.canceled?.leave, g0d.cancelReq?.status], ung, ugd: [ugd.status, ugd.canceled?.state] });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= C: items 3 + 7 — Accept on a started gas job (site state; one-step save) =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await as(p, 'u_dispatch'); await open(p, 'j2'); await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, 'Customer wants to stop.'); await submit(p); await W(p, 1500);
      const q0 = (await jd(p, 'j2')).cancelReq;
      // stale Accept: the owner rejects on another device while Jordan's form is open
      await as(p, 'u_tech1'); await open(p, 'j2'); await click(p, '#main [data-creqaccept]', 400); await fillCx(p, 'none', 'safe');
      await safe(p, async () => { const d = (await db.doc('jobs/j2').get()).data(); await db.doc('jobs/j2').update({ cancelReq: Object.assign({}, d.cancelReq, { status: 'rejected', answer: { by: 'Dana', byId: 'u_owner', at: new Date().toISOString(), reason: 'Leak' } }) }); });
      await clearToasts(p); await submit(p); await W(p, 1500); const s1t = await toasts(p); const s1 = await jd(p, 'j2'); await closeAll(p);
      // two answerers: the owner's Accept lands first; Jordan's is refused and does not replace it
      await upd(p, 'j2', { cancelReq: q0 }); await as(p, 'u_tech1'); await open(p, 'j2'); await click(p, '#main [data-creqaccept]', 400); await fillCx(p, 'none', 'safe');
      const ownC = { reason: 'Customer canceled on site', details: 'owner', by: 'Dana Whitfield', byId: 'u_owner', at: new Date().toISOString(), status: 'working', leave: { kind: 'none', state: 'safe' } };
      await safe(p, async c => { const d = (await db.doc('jobs/j2').get()).data(); await db.doc('jobs/j2').update({ canceled: c, status: 'completion_review', cancelReq: Object.assign({}, d.cancelReq, { status: 'accepted', answer: { by: 'Dana', byId: 'u_owner', at: c.at } }) }); }, ownC);
      await clearToasts(p); await submit(p); await W(p, 1500); const s2t = await toasts(p); const s2 = await jd(p, 'j2'); await closeAll(p);
      const src = await safe(p, () => ({ acc: /pzTx\(j, cur=>/.test(cancelJobForm.toString()) && /creqOpen\(cur\) && q\.op===reqOp/.test(cancelJobForm.toString()), rej: /pzTx\(/.test(creqRejectForm.toString()) }));
      check(vn + ' item 7 (S1): Accept is saved in one step — refused when the request was rejected on another device meanwhile (nothing saved) and when another answerer already accepted (the first cancel record is kept); Reject also uses pzTx',
        /already answered or withdrawn/.test(s1t) && !s1.canceled && s1.cancelReq?.status === 'rejected' && /changed on another device/.test(s2t) && s2.canceled?.byId === 'u_owner' && s2.cancelReq?.answer?.byId === 'u_owner' && src.acc && src.rej, { s1t, s1: [!!s1.canceled, s1.cancelReq?.status], s2t, s2: [s2.canceled?.byId, s2.cancelReq?.answer?.byId], src });
      // item 3: started gas job (Working, nothing recorded — j2 has work recorded, so a fresh clone) — "Did not touch" + no
      // state refused; "Did not touch" + "Left safe" saved with the state
      await mkJob(p, 'jxc', 'j5', { refNumber: 'JOB-9110', status: 'working' });
      await as(p, 'u_dispatch'); await open(p, 'jxc'); await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, 'Customer wants to stop.'); await submit(p); await W(p, 1500);
      await as(p, 'u_tech1'); await open(p, 'jxc');
      const s3h = await q(p, '#main [data-creqask]');
      await click(p, '#main [data-creqaccept]', 400); await fillCx(p, 'none'); await clearToasts(p); await submit(p); await W(p, 1200);
      const s3e = await safe(p, () => ({ form: !!document.querySelector('#overlays form'), err: document.querySelector('#overlays [data-stf]')?.textContent || '' })); const s3d = await jd(p, 'jxc');
      await fillCx(p, 'none', 'safe'); await clearToasts(p); await submit(p); await W(p, 2000); const s4t = await toasts(p); const s4 = await jd(p, 'jxc'); await closeAll(p);
      check(vn + ' item 3: Accept on a STARTED gas job (Working) — the card says the site state is recorded; "Did not touch" without a state is refused (form stays, nothing saved); with "Left safe and working" it saves leave {kind none, state safe} → review, request accepted',
        /state the appliance was left in/.test(s3h || '') && s3e.form === true && !s3d.canceled && s4.status === 'completion_review' && s4.canceled?.leave?.kind === 'none' && s4.canceled?.leave?.state === 'safe' && s4.cancelReq?.status === 'accepted', { s3h, s3e: s3e.form, s3d: !!s3d.canceled, s4: [s4.status, s4.canceled?.leave, s4.cancelReq?.status], s4t });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= D: item 4 — a canceled job is never a service visit (+ reviewer's rv_r39e2) =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await safe(p, async () => { const j8 = jobById('j8'); await db.doc('jobs/jx1').set({ refNumber: 'JOB-9001', customerId: j8.customerId, siteAddress: j8.siteAddress, scheduledAt: new Date(Date.now() + 86400000).toISOString(), createdAt: new Date().toISOString(), technicianId: 'u_tech1', priority: 'normal', requiredTrade: 'hvac', jobType: 'maintenance', status: 'assigned', equipmentId: j8.equipmentId }); await loadAll(); render(); });
      await as(p, 'u_owner');
      const eid = await safe(p, () => jobById('jx1').equipmentId);
      const st = () => safe(p, e => { const x = S.equipment.find(q => q.id === e); return [lastService(x)?.id, maintenanceDue(x)?.due]; }, eid);
      const before = await st();
      await safe(p, () => officeCancelForm(jobById('jx1'))); await W(p, 300); await ocxFill(p, 'Customer canceled'); await submit(p); await W(p, 1500);
      const mid = await st(); const midS = (await jd(p, 'jx1')).status;
      await as(p, 'u_tech1'); await open(p, 'jx1'); await click(p, '#main [data-ocxok]', 400); await yes(p); await as(p, 'u_owner');
      const after = await st(); const afterS = (await jd(p, 'jx1')).status;
      // a technician cancel that was approved: closed with canceled — also not a service visit
      await safe(p, async e => { const j8 = jobById('j8'); await db.doc('jobs/jx6').set({ refNumber: 'JOB-9006', customerId: j8.customerId, siteAddress: j8.siteAddress, scheduledAt: new Date().toISOString(), createdAt: new Date().toISOString(), technicianId: 'u_tech1', jobType: 'maintenance', requiredTrade: 'hvac', status: 'completed', closedAt: new Date().toISOString(), equipmentId: e, canceled: { reason: 'Customer not home', by: 'Jordan Cole', byId: 'u_tech1', at: new Date().toISOString(), status: 'en_route', leave: { kind: 'none' } }, review: { decision: 'approved', by: 'Priya Nandan', at: new Date().toISOString() } }); await loadAll(); render(); }, eid);
      const after2 = await st();
      const rep = await safe(p, () => { const w = renderReports(); const kp = [...w.querySelectorAll('.kpi')].find(k => /Jobs closed/.test(k.textContent)); return { num: kp?.querySelector('.num')?.textContent, foot: kp?.querySelector('.foot')?.textContent || '', want: S.jobs.filter(j => isClosed(j) && !j.canceled).length, all: S.jobs.filter(isClosed).length }; });
      const csv = await safe(p, async () => { const d0 = window.downloadFile; let out = null; window.downloadFile = (n, t) => { out = t; }; S.ui.archive = { q: '', from: '', to: '', tech: '', type: '' };
        const w = renderArchive(); document.body.appendChild(w); w.querySelector('#csv').click(); w.remove(); window.downloadFile = d0; return out; });
      const lines = String(csv || '').split(/\r?\n/);
      check(vn + ' item 4 (W2, reviewer rv_r39e2): an office cancel of a maintenance job does not change the last service or the maintenance due date — while waiting (job not closed) and after the technician confirms (closed); an approved technician cancel does not count either',
        JSON.stringify(before) === JSON.stringify(mid) && JSON.stringify(before) === JSON.stringify(after) && JSON.stringify(before) === JSON.stringify(after2) && before[0] === 'j8' && midS === 'assigned' && afterS === 'completed', { before, mid, after, after2, midS, afterS });
      check(vn + ' item 4: Reports "Jobs closed" leaves canceled jobs out (says how many) and the Archive CSV has a "Canceled" column labelling the office cancel',
        String(rep.num) === String(rep.want) && rep.all > rep.want && /canceled job\(s\) not counted/.test(rep.foot) && /,Canceled/.test(lines[0] || '') && lines.some(l => /JOB-9001/.test(l) && /Canceled by the office/.test(l)) && lines.some(l => /JOB-9006/.test(l) && /Canceled \(Jordan/.test(l)), { rep, head: lines[0], r1: lines.find(l => /JOB-9001/.test(l)), r6: lines.find(l => /JOB-9006/.test(l)) });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= E: item 5 (W3) — technician writes refused when the office cancels meanwhile =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await mkJob(p, 'jx3', 'j5', { refNumber: 'JOB-9103', status: 'en_route' });
      await as(p, 'u_tech1'); await open(p, 'jx3');
      // the office's cancel commits between Jordan's read and his status save
      await clearToasts(p);
      await safe(p, async () => { const f0 = window.freshJob; window.freshJob = async (j, a) => { const r = await f0(j, a); await db.doc('jobs/' + j.id).update({ canceled: { office: true, op: 'op_race', reason: 'Canceled by the office', details: 'race', by: 'Marcus Ibe', byId: 'u_dispatch', at: new Date().toISOString(), status: 'en_route', techId: 'u_tech1', state: 'awaiting_tech', ack: null, leave: {} } }); window.freshJob = f0; return r; }; await advanceJob(jobById('jx3')); });
      await W(p, 600); const e1t = await toasts(p); const e1 = await jd(p, 'jx3');
      // a closed job: the status save is refused too
      await upd(p, 'jx3', { canceled: null });
      await safe(p, async () => { const f0 = window.freshJob; window.freshJob = async (j, a) => { const r = await f0(j, a); await db.doc('jobs/' + j.id).update({ status: 'completed', closedAt: new Date().toISOString() }); window.freshJob = f0; return r; }; await advanceJob(jobById('jx3')); });
      await W(p, 600); const e1b = await jd(p, 'jx3');
      check(vn + ' item 5 (W3 scenario A): the office cancel lands between Jordan\'s read and his On site save → the status save (one step) is refused, the job is NOT reopened (still En route, cancel kept, no onSiteAt); the same when the job was closed meanwhile',
        /office canceled this job/.test(e1t) && e1.status === 'en_route' && e1.canceled?.state === 'awaiting_tech' && !e1.onSiteAt && e1b.status === 'completed' && !e1b.onSiteAt, { e1t, e1: [e1.status, e1.canceled?.state, !!e1.onSiteAt], e1b: [e1b.status, !!e1b.onSiteAt] });
      // readings / leak test / own cancel: the office cancel lands after the checks, before the write
      const inj = `(async()=>{ await db.doc('jobs/jx3').update({ canceled: { office: true, op: 'op_r2', reason: 'Canceled by the office', details: 'race', by: 'Marcus Ibe', byId: 'u_dispatch', at: new Date().toISOString(), status: 'arrived', techId: 'u_tech1', state: 'awaiting_tech', ack: null, leave: {} } }); })()`;
      await upd(p, 'jx3', { status: 'arrived', canceled: null, closedAt: null, onSiteAt: new Date().toISOString() });
      await as(p, 'u_tech1'); await open(p, 'jx3', 'readings');
      const rf = await safe(p, () => { const f = [...document.querySelectorAll('#main form')].find(x => x.querySelector('input.mono[name]:not([readonly]):not([disabled])')); if (!f) return 'noform:' + S.view.jobTab + ':' + document.querySelectorAll('#main form').length + ':' + can.fieldWork(jobById('jx3')) + ':' + jobById('jx3')?.status + ':' + S.view.jobId; const i = f.querySelector('input.mono[name]:not([readonly]):not([disabled])'); i.value = '3.5'; return i.name; });
      await safe(p, s => { const a0 = window.saveAttachments; window.saveAttachments = async x => { await eval(s); window.saveAttachments = a0; return a0(x); }; }, inj);
      await clearToasts(p); await safe(p, () => [...document.querySelectorAll('#main form')].find(x => x.querySelector('input.mono[name]')).requestSubmit()); await W(p, 1500);
      const e2t = await toasts(p); const e2 = await jd(p, 'jx3');
      await upd(p, 'jx3', { canceled: null }); await as(p, 'u_tech1'); await open(p, 'jx3');
      await safe(p, () => leakForm(jobById('jx3'))); await W(p, 300);
      await safe(p, s => { const a0 = window.saveAttachments; window.saveAttachments = async x => { await eval(s); window.saveAttachments = a0; return a0(x); }; }, inj);
      await clearToasts(p); await submit(p); await W(p, 1500); const e3t = await toasts(p); const e3 = await jd(p, 'jx3'); await closeAll(p);
      await upd(p, 'jx3', { canceled: null }); await as(p, 'u_tech1'); await open(p, 'jx3');
      await safe(p, () => cancelJobForm(jobById('jx3'))); await W(p, 300); await fillCx(p, 'none');
      await safe(p, s => { const a0 = window.saveAttachments; window.saveAttachments = async x => { await eval(s); window.saveAttachments = a0; return a0(x); }; }, inj);
      await clearToasts(p); await submit(p); await W(p, 1500); const e4t = await toasts(p); const e4 = await jd(p, 'jx3'); await closeAll(p);
      check(vn + ' item 5 (W3): readings, a leak test and the technician\'s own cancel are refused when the office cancel lands after the checks (re-checked right before the write / in the one-step save): nothing written, the office cancel is not replaced',
        !/^noform/.test(rf) && /office canceled this job/.test(e2t) && !(e2.readings && e2.readings.savedAt) && /office canceled this job/.test(e3t) && (e3.leakTest || {}).status !== 'completed' &&
        /office canceled this job/.test(e4t) && e4.canceled?.office === true && e4.canceled?.op === 'op_r2' && e4.status === 'arrived', { rf, e2t, rd: e2.readings || null, e3t, lt: e3.leakTest, e4t, e4: [e4.status, e4.canceled?.office, e4.canceled?.op] });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= F: item 6 (W4) — a request is not answerable once submitted for review =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await as(p, 'u_dispatch'); await open(p, 'j2'); await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, 'Customer wants to stop.'); await submit(p); await W(p, 1500);
      const op = (await jd(p, 'j2')).cancelReq?.op;
      await upd(p, 'j2', { cancelReq: Object.assign({}, (await jd(p, 'j2')).cancelReq, { at: ago(40) }) });
      await as(p, 'u_tech1');
      await safe(p, async () => { const c0 = window.completionItems; window.completionItems = () => []; await advanceJob(jobById('j2')); window.completionItems = c0; }); await W(p, 800);
      const f1 = await jd(p, 'j2');
      await open(p, 'j2'); const f2 = await safe(p, () => ({ acc: !!document.querySelector('#main [data-creqaccept]'), ask: !!document.querySelector('#main [data-creqask]'), open: creqOpen(jobById('j2')), ans: creqAnswerer(jobById('j2')) })); const f2h = await home(p);
      await clearToasts(p); await safe(p, () => cancelJobForm(jobById('j2'), false, jobById('j2').cancelReq?.op)); await W(p, 400); const f2t = await toasts(p); const f2f = await has(p, '#overlays form'); await closeAll(p);
      await as(p, 'u_dispatch'); await open(p, 'j2');
      const f3 = await safe(p, () => ({ sub: document.querySelector('#main [data-creqsub]')?.textContent || '', wait: !!document.querySelector('#main [data-creqwait]'), late: !!document.querySelector('#main [data-creqlate]'), pill: creqPill(jobById('j2')) })); const f3h = await home(p);
      // older data: status in review while the request still says "open" → also not answerable
      await upd(p, 'j2', { cancelReq: Object.assign({}, f1.cancelReq, { status: 'open' }) });
      const f4 = await safe(p, () => ({ open: creqOpen(jobById('j2')), sub: creqSubmitted(jobById('j2')) }));
      check(vn + ' item 6 (W4): Jordan submits for review while a request is open → the request is marked "submitted" in the same save; no Accept for him (a forced Accept is refused), no Home card; the office sees "Submitted for review instead" — no waiting box, no red 30-min reminder or pill; an older "open" request on a job in review is not answerable either',
        f1.status === 'completion_review' && f1.cancelReq?.status === 'submitted' && f1.cancelReq?.op === op && f2.acc === false && f2.ask === false && f2.open === false && f2.ans === false && !f2h.some(x => /JOB-1002: the office asks/.test(x)) && /already answered or withdrawn/.test(f2t) && f2f === false &&
        /Submitted for review instead/.test(f3.sub) && f3.wait === false && f3.late === false && f3.pill === '' && !f3h.some(x => /JOB-1002: (no answer|cancel requested)/.test(x)) && f4.open === false && f4.sub === true, { f1: [f1.status, f1.cancelReq?.status], f2, f2t, f3, f3h: f3h.filter(x => /JOB-1002/.test(x)), f4 });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= G: items 8 (S2) and 9 (S3) =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await upd(p, 'j3', { technicianId: 'u_handy', status: 'working', cancelReq: { op: 'op_s2', by: 'Marcus Ibe', byId: 'u_dispatch', at: new Date().toISOString(), reason: 'x', techId: 'u_handy', status: 'open' } });
      await as(p, 'u_handy');
      const s2 = await safe(p, () => { const r0 = S.config.companyRules; const w = creqAnswerer(jobById('j3')); S.config.companyRules = Object.assign({}, r0 || {}, { tradeLicence: 'block' });
        const bl = { ans: creqAnswerer(jobById('j3')), list: creqAnswerersOf(jobById('j3'), 'u_dispatch').map(u => u.id), gas: gasRules(jobById('j3')) }; S.config.companyRules = r0; return { warn: w, bl }; });
      check(vn + ' item 8 (S2): on a non-gas job the assigned technician answers only when his trade licence fits (company rule "block" + no electrical licence → not an answerer, nobody listed)',
        s2.warn === true && s2.bl.ans === false && s2.bl.list.length === 0 && s2.bl.gas === false, s2);
      const s3 = await mkJob(p, 'jx7', 'j5', { refNumber: 'JOB-9107' });
      await as(p, 'u_dispatch');
      const s3b = await safe(p, () => { const j = Object.assign({}, jobById('jx7'), { unsentOn: { 'u_tech1__d1': { byId: 'u_tech1', by: 'Jordan Cole', dev: 'd1', at: new Date().toISOString(), what: ['readings'] } } }); return { started: jobStarted(j), mode: ocxMode(j) }; });
      check(vn + ' item 9 (S3): work still on a phone (unsentOn entry) counts as started → the office gets a cancel request, not a direct cancel', s3.started === false && s3b.started === true && s3b.mode === 'request', { s3, s3b });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= H: item 10 (S5) — reassignment while a request / a waiting cancel is open =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await upd(p, 'j5', { technicianId: 'u_appr', supervisorId: 'u_super', supervisionType: 'direct', status: 'arrived', onSiteAt: new Date().toISOString(), canceled: null, cancelReq: null, tasks: [] });
      await as(p, 'u_owner'); await open(p, 'j5'); await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, 'Wrong address booked.'); await submit(p); await W(p, 1500);
      const op = (await jd(p, 'j5')).cancelReq?.op;
      await as(p, 'u_dispatch');
      const mv = await safe(p, async () => await calMoveSave(jobById('j5'), { technicianId: 'u_tech1' }, { form: true }));
      await W(p, 800); const mvd = await jd(p, 'j5'); const nNew = await nd(p, 'creq_j5_' + op + '_u_tech1');
      await as(p, 'u_appr');
      const old = await safe(p, i => { const n = myNotifs().find(x => x.id === 'creq_j5_' + i); return n ? { gone: ocxNoticeGone(n) } : null; }, op);
      await safe(p, () => openNotifications()); await W(p, 300);
      const oldRow = await safe(p, i => document.querySelector(`[data-nid="creq_j5_${i}"] [data-noticegone]`)?.textContent || '', op);
      await clearToasts(p); await safe(p, i => openNotice(myNotifs().find(x => x.id === 'creq_j5_' + i)), op); await W(p, 400); const oldT = await toasts(p); await closeAll(p);
      await as(p, 'u_tech1'); const newH = await home(p); await open(p, 'j5'); const newA = await has(p, '#main [data-creqaccept]');
      check(vn + ' item 10 (S5): the office reassigns a job with an open request → the new technician gets the request (own fixed id) and can answer; the old technician\'s notice says the job was reassigned (list line + toast when opened), no action for him',
        mv === true && mvd.technicianId === 'u_tech1' && !!nNew && nNew.toUser === 'u_tech1' && !!old && /reassigned/.test(old.gone) && /reassigned/.test(oldRow || '') && /reassigned/.test(oldT) && newH.some(x => /JOB-1005: the office asks to cancel/.test(x)) && newA === true,
        { mv, tech: mvd.technicianId, nNew: !!nNew, old, oldRow, oldT, newH: newH.filter(x => /JOB-1005/.test(x)), newA });
      // a waiting office cancel on a plumbing job reassigned to Alex (same team; moving between teams is owner-only)
      await mkJob(p, 'jx8', 'j10', { refNumber: 'JOB-9108' });
      await as(p, 'u_dispatch'); await open(p, 'jx8'); await click(p, '#main [data-ocxbtn]', 300); await ocxFill(p, 'Not needed.'); await submit(p); await W(p, 1500);
      const op8 = (await jd(p, 'jx8')).canceled?.op;
      const mv8 = await safe(p, async () => await calMoveSave(jobById('jx8'), { technicianId: 'u_appr' }, { form: true })); await W(p, 800);
      const n8 = await nd(p, 'ocx_jx8_' + op8 + '_u_appr');
      await as(p, 'u_appr'); await open(p, 'jx8'); const h8 = await has(p, '#main [data-ocxok]');
      await as(p, 'u_tech1'); const o8 = await safe(p, i => { const n = myNotifs().find(x => x.id === 'ocx_jx8_' + i); return n ? ocxNoticeGone(n) : null; }, op8);
      check(vn + ' item 10 (S5): a waiting office cancel reassigned → the new technician gets the cancel notice (own fixed id) and can answer it; the old one\'s notice says reassigned',
        mv8 === true && !!n8 && n8.toUser === 'u_appr' && h8 === true && /reassigned/.test(o8 || ''), { mv8, n8: !!n8, h8, o8 });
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
