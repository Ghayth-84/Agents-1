// r39j: polish round after review R39i. S1 (named supervisor in the assign hint), S2 (gas tech-off text without "in the office"), S3 (non-gas unassigned none text), S4 (closed box for the technician who confirmed himself). Phone + desktop.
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
    const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
    // S1: unassigned started gas job, Priya (u_super) named G2 supervisor, office request open → dispatcher hint names her
    await mkJob(p, 'jj1', 'j5', { refNumber: 'JOB-9851', status: 'working', supervisorId: 'u_super', supervisionType: 'direct' });
    await officeCancel(p, 'jj1', 'Customer canceled'); await upd(p, 'jj1', { technicianId: null, lastTechId: 'u_tech1' });
    await as(p, 'u_dispatch'); await open(p, 'jj1');
    const s1 = { q: (await jd(p, 'jj1')).cancelReq?.status, aw: await q(p, '#main [data-creqassignw]'), who: await q(p, '#main [data-creqwho]') };
    await as(p, 'u_super'); await open(p, 'jj1'); s1.supAcc = await has(p, '#main [data-creqaccept]');
    check(vn + ' S1: dispatcher hint says "Assign it to Jordan Cole first, or ask Priya Nandan (the job\'s supervisor) to answer it."; Priya still has Accept',
      s1.q === 'open' && /can't be accepted/.test(s1.aw || '') && /Assign it to Jordan Cole first, or ask Priya Nandan \(the job's supervisor\) to answer it\./.test(s1.aw || '') && s1.supAcc === true, s1);
    // S1 control: supervisor's account turned off → not an answerer → no "or ask"
    await setActive(p, 'u_super', false); await as(p, 'u_dispatch'); await open(p, 'jj1');
    const s1off = { aw: await q(p, '#main [data-creqassignw]') }; await setActive(p, 'u_super', true);
    // S1 control: no supervisor named → no "or ask"
    await mkJob(p, 'jj2', 'j5', { refNumber: 'JOB-9852', status: 'working' });
    await officeCancel(p, 'jj2', 'Customer canceled'); await upd(p, 'jj2', { technicianId: null, lastTechId: 'u_tech1' });
    await as(p, 'u_dispatch'); await open(p, 'jj2'); const s1none = { aw: await q(p, '#main [data-creqassignw]') };
    check(vn + ' S1 controls: supervisor turned off / no supervisor → plain "Assign it to … first." with no "or ask"',
      /Assign it to Jordan Cole first\.$/.test(s1off.aw || '') && !/or ask/.test(s1off.aw || '') && /Assign it to Jordan Cole first\.$/.test(s1none.aw || '') && !/or ask/.test(s1none.aw || ''), { s1off, s1none });
    // S2: gas, tech account off, Jordan (field G2) is named supervisor → dispatcher text has no "in the office"
    await mkJob(p, 'jj3', 'j5', { refNumber: 'JOB-9853', technicianId: null, lastTechId: 'u_tech2', supervisorId: 'u_tech1', supervisionType: 'direct' });
    await officeCancel(p, 'jj3', 'Customer canceled'); await setActive(p, 'u_tech2', false);
    await as(p, 'u_dispatch'); await open(p, 'jj3'); const s2 = { off: await q(p, '#main [data-ocxtechoff]') };
    await setActive(p, 'u_tech2', true);
    check(vn + ' S2: gas text "A G2/G1 with a TSSA number (… Jordan Cole) can confirm it for them now" — no "in the office"',
      /A G2\/G1 with a TSSA number \(.*Jordan Cole.*\) can confirm it for them now\./.test(s2.off || '') && !/in the office/.test(s2.off || ''), s2);
    // S3: non-gas unassigned open request → "no technician is assigned. Assign the job."; assign hint not repeated
    await mkJob(p, 'jj4', 'j3', { refNumber: 'JOB-9854', status: 'working', technicianId: 'u_tech2' });
    await officeCancel(p, 'jj4', 'Customer canceled'); await upd(p, 'jj4', { technicianId: null, lastTechId: 'u_tech2' });
    await as(p, 'u_dispatch'); await open(p, 'jj4');
    const s3 = { gas: await safe(p, () => gasRules(jobById('jj4'))), none: await q(p, '#main [data-creqnone]'), aw: await q(p, '#main [data-creqassignw]'),
      assigned: await safe(p, () => creqNoneMsg(Object.assign({}, jobById('jj4'), { technicianId: 'u_tech2' }))) };
    check(vn + ' S3: non-gas unassigned → "Nobody can answer this request: no technician is assigned. Assign the job."; the assign hint is only "Assign it to Sam Reyes first."; assigned → licence text unchanged',
      s3.gas === false && /no technician is assigned\. Assign the job\./.test(s3.none || '') && !/licence does not fit/.test(s3.none || '') && s3.aw === 'Assign it to Sam Reyes first.' &&
      /assigned technician's licence does not fit this job\. Reassign the job\./.test(s3.assigned || ''), s3);
    // S4: cancel sent while Jordan had it, reassigned to Alex, Alex confirms himself → Alex sees the closed box; Jordan does not
    await mkJob(p, 'jj5', 'j5', { refNumber: 'JOB-9855' });
    await officeCancel(p, 'jj5', 'Customer canceled'); await upd(p, 'jj5', { technicianId: 'u_appr' });
    await as(p, 'u_appr'); await open(p, 'jj5'); await click(p, '#main [data-ocxok]', 500); await yes(p); await W(p, 1500); await closeAll(p);
    const d5 = await jd(p, 'jj5'); await open(p, 'jj5');
    const s4 = { st: d5.status, techId: d5.canceled?.techId, ack: d5.canceled?.ack, alex: await q(p, '#main [data-ocxdone]') };
    await as(p, 'u_tech1'); await open(p, 'jj5'); s4.jor = await has(p, '#main [data-ocxdone]');
    await as(p, 'u_dispatch'); await open(p, 'jj5'); s4.disp = await q(p, '#main [data-ocxack]');
    check(vn + ' S4: Alex confirmed himself (ack.byId, no techId, no forTech) → Alex sees the closed box "You confirmed “OK, I did not work on it”"; Jordan does not; office reads "Technician confirmed … (Alex Kim)"',
      s4.st === 'completed' && s4.techId === 'u_tech1' && s4.ack?.byId === 'u_appr' && !s4.ack?.techId && !s4.ack?.forTech && /You confirmed “OK, I did not work on it”/.test(s4.alex || '') && s4.jor === false && /Technician confirmed.*Alex Kim/.test(s4.disp || ''), s4);
    const errs = log.filter(l => /pageerror|TypeError|ReferenceError/.test(l));
    check(vn + ' no page errors', !errs.length, errs.slice(0, 5));
    await ctx.close();
  }
  await b.close();
  const fail = results.filter(r => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} passed`);
  process.exit(fail.length ? 1 : 0);
})();
