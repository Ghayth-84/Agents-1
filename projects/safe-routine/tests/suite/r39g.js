// r39g: fix round after review R39f + owner answers after review R39f (ROADMAP). W1 "Confirm for the technician" only after 30 min
// (UI, save, pzTx); who may confirm (gas: G2/G1 in scope or named supervisor; non-gas: any office in scope); the sender may confirm
// (others named first) and it is shown quietly (ack.selfConfirm, record, timeline, Archive list, no address); W2 gap (the LAST
// technician confirms after an unassign); S1 checklist hint on "as reported" records; S2 read-only when no appliance choice is left;
// S3 toast. Phone (390x844) + desktop (1280x800).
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
const unassign = (p, id) => safe(p, async i => { const r = await calMoveSave(jobById(i), { technicianId: null }, {}); await loadAll(); render(); return r; }, id);

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const errsAll = [];
    // ======================= A: W1 — "Confirm for the technician" only after 30 min (UI + save + pzTx) =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await mkJob(p, 'ga1', 'j5', { refNumber: 'JOB-9801' });
      await officeCancel(p, 'ga1', 'Customer canceled');           // the dispatcher sends (no licence)
      const c0 = (await jd(p, 'ga1')).canceled || {};
      const w = {}; for (const u of ['u_owner', 'u_super', 'u_dispatch']) { await as(p, u); await open(p, 'ga1'); w[u] = { ok: await safe(p, () => ocxForOk(jobById('ga1'))), btn: await has(p, '#main [data-ocxfor]'), wait: await has(p, '#main [data-ocxforwait]') }; }
      await as(p, 'u_owner'); await safe(p, () => ocxConfirmForForm(jobById('ga1'))); await W(p, 300); const forced = await has(p, '#overlays form[data-ocxforf]'); await closeAll(p);
      check(vn + ' W1: at 0 min "Confirm for the technician" is hidden for everyone (owner, Priya: a "after 30 minutes" hint instead) and a forced open does nothing; the job keeps waiting',
        c0.state === 'awaiting_tech' && w.u_owner.ok === false && w.u_owner.btn === false && w.u_owner.wait === true && w.u_super.btn === false && w.u_super.wait === true && w.u_dispatch.btn === false && forced === false, { st: c0.state, w, forced });
      // 31 min → button; then the cancel time is moved back to "now" on another device before saving → refused inside the save
      await setAt(p, 'ga1', ago(31));
      await as(p, 'u_owner'); await open(p, 'ga1'); const btn31 = await has(p, '#main [data-ocxfor]');
      await click(p, '#main [data-ocxfor]', 400); await ocxFill(p, 'Called the customer: nobody came.');
      await safe(p, async () => { const s = await db.doc('jobs/ga1').get(); await db.doc('jobs/ga1').update({ canceled: Object.assign({}, s.data().canceled, { at: new Date().toISOString() }) }); });
      await clearToasts(p); await submit(p); await W(p, 1500); const t1 = await toasts(p); const d1 = await jd(p, 'ga1'); await closeAll(p);
      // the same, but the fresh read is skipped (stale copy on this phone) → only the one-step save (pzTx) can refuse it
      await setAt(p, 'ga1', ago(31));
      await as(p, 'u_owner'); await open(p, 'ga1'); await click(p, '#main [data-ocxfor]', 400); await ocxFill(p, 'Called the customer: nobody came.');
      await safe(p, async () => { const s = await db.doc('jobs/ga1').get(); await db.doc('jobs/ga1').update({ canceled: Object.assign({}, s.data().canceled, { at: new Date().toISOString() }) }); window.__fj = window.freshJob; window.freshJob = async () => true; });
      await clearToasts(p); await submit(p); await W(p, 1500); const t2 = await toasts(p); const d1b = await jd(p, 'ga1');
      await safe(p, () => { window.freshJob = window.__fj; }); await closeAll(p);
      check(vn + ' W1: after 30 min the owner sees the button; if the cancel is newer on the fresh copy, the save is refused with "still has time" (nothing saved); with the fresh read skipped, the one-step save (pzTx) refuses it too',
        btn31 === true && d1.status === 'assigned' && d1.canceled?.state === 'awaiting_tech' && !d1.canceled?.ack && /still has time/.test(t1) &&
        d1b.status === 'assigned' && d1b.canceled?.state === 'awaiting_tech' && !d1b.canceled?.ack && /still has time/.test(t2), { btn31, t1, t2, d1: [d1.status, d1.canceled?.state], d1b: [d1b.status, d1b.canceled?.state] });
      // aged again → the owner (not the sender) confirms: no selfConfirm
      await setAt(p, 'ga1', ago(31));
      await as(p, 'u_owner'); await open(p, 'ga1'); await click(p, '#main [data-ocxfor]', 400);
      const self0 = await has(p, '#overlays [data-ocxforself]');
      await ocxFill(p, 'Called the customer: nobody came.'); await submit(p); await W(p, 2000);
      const d2 = await jd(p, 'ga1'); await closeAll(p);
      check(vn + ' W1: after 30 min the owner (G1, not the sender) confirms → closed, ack.forTech, NO selfConfirm, no "you sent it" box',
        self0 === false && d2.status === 'completed' && d2.canceled?.ack?.forTech === true && d2.canceled?.ack?.byId === 'u_owner' && !d2.canceled?.ack?.selfConfirm, { self0, d2: [d2.status, d2.canceled?.ack] });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= B: the sender confirms himself (gas) — transparency rule =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await mkJob(p, 'gb1', 'j5', { refNumber: 'JOB-9811' });
      const addr = await safe(p, () => jobById('gb1').siteAddress), cust = await safe(p, () => customerById(jobById('gb1').customerId)?.name || '');
      await officeCancel(p, 'gb1', 'Customer canceled', 'u_owner');   // the owner (G1) sends
      await setAt(p, 'gb1', ago(31));
      const op = (await jd(p, 'gb1')).canceled?.op;
      await as(p, 'u_super'); const hPri = await safe(p, () => homeAlerts().filter(a => /JOB-9811/.test(a.t)).map(a => a.t + ' ' + a.s).join(' | '));
      await as(p, 'u_owner'); const hOwn = await safe(p, () => homeAlerts().filter(a => /JOB-9811/.test(a.t)).map(a => a.t + ' ' + a.s).join(' | '));
      await open(p, 'gb1'); const ownBtn = await has(p, '#main [data-ocxfor]'); await click(p, '#main [data-ocxfor]', 400);
      const selfBox = await q(p, '#overlays [data-ocxforself]');
      await ocxFill(p, 'Jordan is off sick and does not answer; the customer confirmed nobody came.'); await submit(p); await W(p, 2000);
      const d1 = await jd(p, 'gb1'); await closeAll(p);
      const e1 = await ev(p, 'gb1', 'ocxack_' + op);
      check(vn + ' sender may confirm (gas): Priya (another G2 in scope) gets the Home line "you can confirm it for the technician", the owner (sender) does not; the sender still has the button, and the form names Priya as the better choice and says it will show as "Sent and confirmed by the same person"',
        /you can confirm it for the technician/.test(hPri) && !/you can confirm it/.test(hOwn) && ownBtn === true && /Priya/.test(selfBox || '') && /Sent and confirmed by the same person/.test(selfBox || ''), { hPri, hOwn, ownBtn, selfBox });
      check(vn + ' sender confirms himself → saved with ack.selfConfirm = true (and how); the timeline line says "sent and confirmed by the same person" with the reason',
        d1.status === 'completed' && d1.canceled?.ack?.selfConfirm === true && d1.canceled?.ack?.byId === 'u_owner' && /off sick/.test(d1.canceled?.ack?.how || '') && /same person/.test(e1?.note || '') && /off sick/.test(e1?.note || ''), { d1: [d1.status, d1.canceled?.ack], e1: e1?.note });
      // job record + quiet list (owner, supervisor, dispatcher in scope); not for the technician; no address
      const rec = {}, lst = {};
      for (const u of ['u_owner', 'u_super', 'u_dispatch', 'u_tech1']) { await as(p, u); await open(p, 'gb1'); rec[u] = await q(p, '#main [data-ocxself]');
        await safe(p, () => go('archive')); await W(p, 400);
        lst[u] = await safe(p, () => { const d = document.querySelector('#main [data-ocxselflist]'); return d ? { open: d.open, txt: d.textContent, rows: d.querySelectorAll('[data-ocxselfrow]').length } : null; }); }
      const noAddr = Object.values(lst).filter(Boolean).every(x => !x.txt.includes(addr) && !(cust && x.txt.includes(cust)));
      check(vn + ' transparency: the job record shows "Sent and confirmed by the same person" (office and the technician); the Archive has a closed, quiet list "Sent and confirmed by the same person" with the ref and the written reason for the owner, Priya and Marcus (in scope) — not for the technician; no customer name or address in it',
        /Sent and confirmed by the same person/.test(rec.u_owner || '') && /Sent and confirmed/.test(rec.u_dispatch || '') && /Sent and confirmed/.test(rec.u_tech1 || '') &&
        ['u_owner', 'u_super', 'u_dispatch'].every(u => lst[u] && lst[u].open === false && lst[u].rows >= 1 && /JOB-9811/.test(lst[u].txt) && /off sick/.test(lst[u].txt)) && lst.u_tech1 === null && noAddr, { rec, lst, noAddr });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= C: non-gas job — any office person in scope (no licence) after 30 min =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      const g = await mkJob(p, 'gc1', 'j10', { refNumber: 'JOB-9821' });
      await officeCancel(p, 'gc1', 'Customer canceled');            // the dispatcher sends
      const w0 = {}; for (const u of ['u_dispatch', 'u_owner', 'u_acct']) { await as(p, u); w0[u] = await safe(p, () => ocxForOk(jobById('gc1'))); }
      await setAt(p, 'gc1', ago(31));
      const w1 = {}; for (const u of ['u_dispatch', 'u_owner', 'u_super', 'u_acct', 'u_tech1']) { await as(p, u); w1[u] = await safe(p, () => ocxForOk(jobById('gc1'))); }
      await as(p, 'u_dispatch'); await open(p, 'gc1'); await click(p, '#main [data-ocxfor]', 400);
      await ocxFill(p, ''); await submit(p); await W(p, 800); const e0 = await jd(p, 'gc1');
      await ocxFill(p, 'Phoned Jordan twice, no answer; customer says nobody came.'); await submit(p); await W(p, 2000); const d1 = await jd(p, 'gc1'); await closeAll(p);
      check(vn + ' non-gas job: nobody before 30 min; after 30 min any office person in scope (Marcus the dispatcher, no licence — also the sender; Dana; Priya) may confirm, not the accountant or the technician; "how" required; saved under Marcus with selfConfirm',
        g.gas === false && w0.u_dispatch === false && w0.u_owner === false && w1.u_dispatch === true && w1.u_owner === true && w1.u_super === true && w1.u_acct === false && w1.u_tech1 === false &&
        e0.canceled?.state === 'awaiting_tech' && d1.status === 'completed' && d1.canceled?.ack?.byId === 'u_dispatch' && d1.canceled?.ack?.selfConfirm === true, { g, w0, w1, e0: e0.canceled?.state, d1: [d1.status, d1.canceled?.ack] });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= D: W2 gap — the LAST technician confirms even after an unassign =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      // reviewer's part B: cancel → withdraw → unassign → cancel again
      await mkJob(p, 'gd1', 'j5', { refNumber: 'JOB-9831' });
      const addr = await safe(p, () => jobById('gd1').siteAddress), cust = await safe(p, () => customerById(jobById('gd1').customerId)?.name || '');
      await officeCancel(p, 'gd1', 'Customer canceled');
      await as(p, 'u_dispatch'); await open(p, 'gd1'); await click(p, '#main [data-ocxwd]', 400); await yes(p);
      await as(p, 'u_dispatch'); const un = await unassign(p, 'gd1'); const u0 = await jd(p, 'gd1');
      await officeCancel(p, 'gd1', 'Customer canceled again');
      const d1 = await jd(p, 'gd1'); const op = d1.canceled?.op; const n1 = await nd(p, 'ocx_gd1_' + op);
      check(vn + ' W2 gap (reviewer part B): cancel → withdraw → unassign (calendar; lastTechId kept) → a new office cancel does NOT close: it waits for Jordan (the last technician), who gets the notice',
        un !== false && u0.technicianId == null && u0.lastTechId === 'u_tech1' && d1.status === 'assigned' && d1.canceled?.state === 'awaiting_tech' && d1.canceled?.techId === 'u_tech1' && !!n1 && n1.toUser === 'u_tech1' && !/\d+ [A-Z][a-z]+ (St|Ave|Rd|Cres)/.test(n1.message || ''), { un, u0: [u0.technicianId, u0.lastTechId], d1: [d1.status, d1.canceled?.state, d1.canceled?.techId], n1 });
      await as(p, 'u_tech1');
      const home = await safe(p, () => homeAlerts().filter(a => /JOB-9831/.test(a.t)).map(a => a.t).join(' | '));
      const gone = await safe(p, () => ocxNoticeGone(S.notifications.find(n => /^ocx_gd1_/.test(n.id)) || { kind: 'ocx', toUser: 'u_tech1', jobId: 'gd1', id: 'ocx_gd1_x' }));
      await open(p, 'gd1'); const pg = await safe(p, () => ({ last: !!document.querySelector('#main [data-ocxlast]'), ok: !!document.querySelector('#main [data-ocxok]'), worked: !!document.querySelector('#main [data-ocxworked]'), txt: document.querySelector('#main')?.textContent || '', nav: !!document.querySelector('#main .jhnav') }));
      check(vn + ' W2 gap: Jordan (no longer assigned) sees a Home card and a small job page with only the answer box (OK / I already worked on it) — no customer name, no address, no Navigate; the notice is not "gone"',
        /canceled by the office — confirm/.test(home) && gone === '' && pg.last && pg.ok && pg.worked && !pg.txt.includes(addr) && !(cust && pg.txt.includes(cust)) && !pg.nav, { home, gone, pg: Object.assign({}, pg, { txt: pg.txt.slice(0, 200) }) });
      await click(p, '#main [data-ocxok]', 400); await yes(p); const d2 = await jd(p, 'gd1');
      check(vn + ' W2 gap: Jordan taps "OK, I did not work on it" → closed as canceled by the office, ack in his name',
        d2.status === 'completed' && d2.canceled?.state === 'closed' && d2.canceled?.ack?.byId === 'u_tech1' && d2.canceled?.ack?.noWork === true, { d2: [d2.status, d2.canceled?.state, d2.canceled?.ack] });
      // never assigned → closes at once (as before)
      await mkJob(p, 'gd2', 'j5', { refNumber: 'JOB-9832', technicianId: null });
      await officeCancel(p, 'gd2', 'Duplicate booking');
      const e2 = await jd(p, 'gd2');
      // assigned then unassigned (no cancel history) → waits; old data (no lastTechId, a withdrawn office cancel in ocxHist) → waits too
      await mkJob(p, 'gd3', 'j5', { refNumber: 'JOB-9833' });
      await as(p, 'u_dispatch'); await unassign(p, 'gd3');
      await officeCancel(p, 'gd3', 'Customer canceled');
      const e3 = await jd(p, 'gd3');
      await mkJob(p, 'gd4', 'j5', { refNumber: 'JOB-9834', technicianId: null, ocxHist: [{ office: true, op: 'old1', techId: 'u_tech1', state: 'withdrawn', at: ago(600) }] });
      await officeCancel(p, 'gd4', 'Customer canceled');
      const e4 = await jd(p, 'gd4');
      check(vn + ' W2 gap: a job never assigned cancels at once (closed); a job assigned then unassigned waits for that technician; older data with only a withdrawn office cancel (techId) in its history waits for that technician too',
        e2.status === 'completed' && e2.canceled?.state === 'closed' && !e2.canceled?.techId && e3.status === 'assigned' && e3.canceled?.state === 'awaiting_tech' && e3.canceled?.techId === 'u_tech1' && e4.canceled?.state === 'awaiting_tech' && e4.canceled?.techId === 'u_tech1',
        { e2: [e2.status, e2.canceled?.state, e2.canceled?.techId], e3: [e3.status, e3.canceled?.state, e3.canceled?.techId], e4: [e4.status, e4.canceled?.state, e4.canceled?.techId] });
      // the last technician answers "I already worked on it" on the unassigned job → a cancel request; the office is told to assign it
      await as(p, 'u_tech1'); await open(p, 'gd3'); await click(p, '#main [data-ocxworked]', 400); await ocxFill(p, 'I was there yesterday and checked the burner.'); await submit(p); await W(p, 1500);
      const e5 = await jd(p, 'gd3'); const n5 = await nd(p, 'ocxworked_gd3_' + e3.canceled?.op);
      // after 30 min the owner can confirm for the last technician on gd4; Jordan gets the notice
      await setAt(p, 'gd4', ago(31)); const op4 = (await jd(p, 'gd4')).canceled?.op;
      await as(p, 'u_owner'); await open(p, 'gd4'); await click(p, '#main [data-ocxfor]', 400); await ocxFill(p, 'Called Jordan: he did not go.'); await submit(p); await W(p, 2000);
      const e6 = await jd(p, 'gd4'); const n6 = await nd(p, 'ocxfor_gd4_' + op4 + '_u_tech1'); await closeAll(p);
      check(vn + ' W2 gap: "I already worked on it" from the last technician → an open cancel request (techId Jordan) and the office notice says the job is unassigned (assign it); "Confirm for the technician" after 30 min on an unassigned job names Jordan (ack.techId) and tells him',
        e5.cancelReq?.status === 'open' && e5.cancelReq?.techId === 'u_tech1' && !e5.canceled && /unassigned/.test(n5?.message || '') && e6.status === 'completed' && e6.canceled?.ack?.techId === 'u_tech1' && !!n6 && n6.toUser === 'u_tech1',
        { e5: [e5.cancelReq?.status, e5.cancelReq?.techId, !!e5.canceled], n5: n5?.message, e6: [e6.status, e6.canceled?.ack], n6: !!n6 });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= E: S1 — checklist hint on an "as reported" record =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await upd(p, 'j5', { technicianId: 'u_appr', supervisorId: 'u_super', supervisionType: 'direct', status: 'arrived', onSiteAt: new Date().toISOString(), canceled: null, cancelReq: null, tasks: [] });
      await officeCancel(p, 'j5', 'Customer called', 'u_super');
      await as(p, 'u_owner'); await open(p, 'j5'); await click(p, '#main [data-creqaccept]', 500);
      await fillCx(p, 'none', 'off', true); await submit(p); await W(p, 2000); await closeAll(p);
      const d = await jd(p, 'j5');
      await open(p, 'j5', 'tasks');
      const s = await safe(p, () => { const j = jobById('j5'); const it = cancelLeftSafeItem(j) || {}; return { hint: it.hint || '', rec: document.querySelector('#main [data-stmtwho]')?.textContent || '', may: canStateCancel(j, j.canceled) }; });
      check(vn + ' S1: on an "as reported" record the closing-checklist hint no longer says "the person who recorded the cancel" can confirm — it says the same as the record (not the person who recorded it by phone; the technician who reported it, field work, or the named supervisor)',
        !!d.canceled?.asReported && s.may === false && !/the person who recorded the cancel/.test(s.hint) && /not the person who recorded it as reported by phone/.test(s.hint) && /not the person who recorded it as reported by phone/.test(s.rec) && /you were not on site/.test(s.rec), s);
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= F: S2 — no appliance choice left → read-only (no crash) =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      // an old R39e-era gas cancel record (kind "none") on a job whose technician answered "I already worked on it", edited by the
      // dispatcher who recorded it (no gas licence → may not record "partly")
      await mkJob(p, 'gf1', 'j5', { refNumber: 'JOB-9851', status: 'completion_review', ocxHist: [{ office: true, op: 'o1', techId: 'u_tech1', state: 'tech_worked', at: ago(90), answer: { by: 'Jordan Cole', byId: 'u_tech1', at: ago(80), reason: 'Checked the burner.' } }],
        canceled: { reason: 'Customer not home', details: 'Old record', by: 'Marcus Ibe', byId: 'u_dispatch', at: ago(60), status: 'working', leave: { kind: 'none' } } });
      await as(p, 'u_dispatch'); await open(p, 'gf1', 'tasks');
      const L0 = log.length;
      await safe(p, () => cancelJobForm(jobById('gf1'), true)); await W(p, 400);
      const f = await safe(p, () => { const f = document.querySelector('#overlays form'); if (!f) return null; return { ap: f.querySelectorAll('input[name=ap]').length, lock: f.querySelector('[data-kindlock]')?.textContent || '', save: f.querySelector('button.danger')?.disabled, ta: f.d.disabled }; });
      await clearToasts(p); await safe(p, () => { const f = document.querySelector('#overlays form'); f.querySelector('button.danger').disabled = false; f.requestSubmit(); }); await W(p, 800);
      const t = await toasts(p); const d = await jd(p, 'gf1'); await closeAll(p);
      const errs = log.slice(L0).filter(l => /pageerror|TypeError/.test(l));
      check(vn + ' S2: no appliance choice left (no "ap" radio) → the form opens read-only with a reason (Save and fields disabled), no page error; a forced save is refused and nothing changes',
        !!f && f.ap === 0 && /read-only/.test(f.lock) && f.save === true && f.ta === true && !errs.length && /nothing was saved/.test(t) && d.canceled?.leave?.kind === 'none' && !d.canceled?.editedAt, { f, t, errs, d: d.canceled?.leave });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= G: S3 — the toast does not say "save it" =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await mkJob(p, 'gg1', 'j5', { refNumber: 'JOB-9861' });
      await officeCancel(p, 'gg1', 'Customer canceled');
      await as(p, 'u_tech1'); await safe(p, () => { DRAFT_KEYS.add(draftKeyOf(draftScope(), 'gg1', 'readings')); });
      await open(p, 'gg1'); await clearToasts(p); await click(p, '#main [data-ocxok]', 400); await yes(p); const t = await toasts(p); const d = await jd(p, 'gg1');
      await safe(p, () => { DRAFT_KEYS.delete(draftKeyOf(draftScope(), 'gg1', 'readings')); });
      check(vn + ' S3: with unsent typing on this phone, "OK, I did not work on it" is refused with a toast that points to “I already worked on it” and does NOT tell him to save or send it',
        /not sent/.test(t) && /I already worked on it/.test(t) && !/Save or send/i.test(t) && d.canceled?.state === 'awaiting_tech', { t, st: d.canceled?.state });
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
