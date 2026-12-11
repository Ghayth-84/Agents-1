// pz3: Pause / Resume / Forward fix round PZ3 (re-review pz2_review.md W1–W3 + suggestions; ROADMAP "Claude's choices after
// fix round PZ2" and "after review PZ2"). Phone (390x844) + desktop (1280x800).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const tolerant = () => {}; // repo copy: the old 'run against HEAD' mode (PZ_H) was removed; this is a no-op.
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const DAY = 864e5;
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 300) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 250); };
const jobDoc = (p, id) => safe(p, async i => { const s = await db.doc('jobs/' + i).get(); return s.exists ? s.data() : null; }, id);
const events = (p, id) => safe(p, async i => (await db.collection('jobs/' + i + '/events').get()).docs.map(d => Object.assign({ id: d.id }, d.data())), id);
const notifs = p => safe(p, async () => (await db.collection('notifications').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));
const upd = (p, id, data) => safe(p, async ([i, d]) => { await db.doc('jobs/' + i).update(d); await loadAll(); render(); }, [id, data]);
const srv = (p, id, data) => safe(p, async ([i, d]) => { await db.doc('jobs/' + i).update(d); }, [id, data]);
const toasts = p => safe(p, () => [...document.querySelectorAll('.toast, [class*=toast]')].map(t => t.textContent.trim()).filter(Boolean).join(' | '));
const clearToasts = p => safe(p, () => document.querySelectorAll('.toast').forEach(t => t.remove()));
const open = async (p, id, tab) => { await safe(p, ([i, t]) => openJob(i, t), [id, tab || 'overview']); await W(p, 500); };
const closeAll = p => safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
const formOpen = (p, sel) => safe(p, s => !!document.querySelector('#overlays ' + s), sel);
const rules = (p, r) => safe(p, async x => { await db.doc('app/config').update({ companyRules: Object.assign({}, S.config.companyRules || {}, x) }); await loadAll(); render(); }, r);
const userUpd = (p, id, d) => safe(p, async ([i, x]) => { await db.doc('users/' + i).update(x); await loadAll(); render(); }, [id, d]);
async function pauseUI(p, reason, note, site) {
  await p.click('[data-pause]'); await W(p, 300);
  if (reason) await p.check(`#overlays input[name=pr][value=${reason}]`);
  if (note) await p.fill('#overlays textarea[name=pn]', note);
  if (site) await p.check(`#overlays input[name=ps][value=${site}]`);
  await p.click('#overlays [data-pzsave]'); await W(p, 1200);
}
// a person (technician) with a G2 credential valid 400 days, put in the given teams (and taken out of the others)
const mkUser = (p, id, data, teams) => safe(p, async ([i, d, tms]) => {
  await db.doc('users/' + i).set(Object.assign({ name: 'Mia Grant', role: 'technician', trade: 'hvac', gasLicence: 'G2', tssaCertNumber: 'TEST-000199', address: '1 Test Rd, London, ON', credentials: [{ name: 'G2 Gas Technician', number: 'TEST-000199', expires: new Date(Date.now() + 400 * 864e5).toISOString() }], active: true }, d));
  for (const t of (await db.collection('teams').get()).docs) { const x = t.data(); const has = (x.memberIds || []).includes(i), want = tms.includes(t.id);
    if (has && !want) await db.doc('teams/' + t.id).update({ memberIds: x.memberIds.filter(m => m !== i) });
    if (!has && want) await db.doc('teams/' + t.id).update({ memberIds: (x.memberIds || []).concat(i) }); }
  await loadAll(); render(); }, [id, data, teams]);
// a database with transactions. window.__late = n: the next n transactions COMMIT after ~300 ms but answer only after 2.5 s
// (WRITE_TIMEOUT is 1.5 s in the test copy → the app times out, the write is on the server). window.__never = n: the next n
// time out and never commit. window.__after: run right after a late commit (another device changes the job). __txC counts calls.
const useTx = p => safe(p, () => { window.__txC = 0; window.__late = 0; window.__never = 0; window.__after = null;
  db.runTransaction = async fn => { window.__txC++; const ops = []; const t = { get: r => r.get(), update: (r, d) => { ops.push(() => r.update(d)); }, set: (r, d) => { ops.push(() => r.set(d)); } };
    const out = await fn(t);
    if (window.__never > 0) { window.__never--; await new Promise(r => setTimeout(r, 2500)); return out; }
    if (window.__late > 0) { window.__late--; const after = window.__after; window.__after = null;
      setTimeout(async () => { for (const o of ops) await o(); if (after) await after(); }, 300); await new Promise(r => setTimeout(r, 2500)); return out; }
    for (const o of ops) await o(); return out; }; });
const fwdRow = (p, id) => safe(p, i => { const l = document.querySelector('#overlays [data-fwd=' + i + ']'); return l ? { dis: l.querySelector('input').disabled, why: l.querySelector('[data-why]')?.textContent || '', hint: l.querySelector('.hint')?.textContent || '' } : null; }, id);

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const errsAll = [];
    // ======================= A. W1: a transaction that times out but commits; mk errors =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {})); tolerant(p);
      await useTx(p); await mkUser(p, 'u_tech3', {}, ['t_north']);
      await as(p, 'u_tech1'); await open(p, 'j2');
      // A1 Pause: commits after the timeout → success, timeline line + office notice written
      await safe(p, () => { window.__late = 1; });
      await clearToasts(p); await pauseUI(p, 'parts', 'Late commit test.', 'safe'); await W(p, 2600);
      const d1 = await jobDoc(p, 'j2'); const e1 = (await events(p, 'j2')).filter(e => e.type === 'paused'); const n1 = (await notifs(p)).filter(n => /^pause_j2_/.test(n.id));
      const t1 = await toasts(p);
      check(vn + ' A1 W1 Pause: the transaction times out but commits → read again from the server, success: the "paused" timeline line and the office notice are written, the form closes, no "result unknown"', !!d1.paused && d1.paused.note === 'Late commit test.' && e1.length === 1 && /Late commit test/.test(e1[0].note) && n1.length === 1 && !(await formOpen(p, 'form.pzform')) && !/result unknown/.test(t1) && /Paused\./.test(t1), { p: !!d1.paused, e: e1.length, n: n1.length, t1 });
      // A2 Resume late
      await open(p, 'j2'); await safe(p, () => { window.__late = 1; }); await clearToasts(p);
      await p.click('[data-resume]'); await W(p, 3500);
      const d2 = await jobDoc(p, 'j2'); const e2 = (await events(p, 'j2')).filter(e => e.type === 'resumed');
      check(vn + ' A2 W1 Resume: late commit → success, the "resumed" timeline line is written', d2.paused === null && e2.length === 1 && !/result unknown/.test(await toasts(p)), { p: d2.paused, e: e2.length });
      // A3 "already paused by me with the same time": another device changes the pause (hand-over time) right after the commit,
      // so the fields don't all match any more — still success
      await open(p, 'j2');
      await safe(p, () => { window.__late = 1; window.__after = async () => { const s = (await db.doc('jobs/j2').get()).data(); await db.doc('jobs/j2').update({ paused: Object.assign({}, s.paused, { handAt: new Date().toISOString() }) }); }; });
      await clearToasts(p); await pauseUI(p, 'end_of_day', 'Same-time check.', 'off'); await W(p, 2600);
      const d3 = await jobDoc(p, 'j2'); const e3 = (await events(p, 'j2')).filter(e => e.type === 'paused');
      check(vn + ' A3 W1 Pause: late commit, then changed by another device before the re-read → "already paused by me with the same time" = success (timeline line written)', !!d3.paused && !!d3.paused.handAt && d3.paused.byId === 'u_tech1' && e3.length === 2 && !(await formOpen(p, 'form.pzform')), { p: d3.paused, e: e3.length, t: await toasts(p) });
      // A4 Forward late → forwarded line + notices
      await open(p, 'j2'); await p.click('[data-forward]'); await W(p, 300);
      await p.check('#overlays input[name=ft][value=u_tech3]'); await safe(p, () => { window.__late = 1; });
      await clearToasts(p); await p.click('#overlays [data-fwdsave]'); await W(p, 4500);
      const d4 = await jobDoc(p, 'j2'); const e4 = (await events(p, 'j2')).filter(e => e.type === 'forwarded'); const n4 = (await notifs(p)).filter(n => n.toUser === 'u_tech3' && /forwarded JOB-1002 to you/.test(n.message));
      check(vn + ' A4 W1 Forward: late commit → success: the "forwarded" line and the notice to the new technician are written', d4.technicianId === 'u_tech3' && e4.length === 1 && n4.length === 1 && !(await formOpen(p, 'form.pzform')), { t: d4.technicianId, e: e4.length, n: n4.length, ts: await toasts(p) });
      // A5 a timeout that never commits: still a failure, the form stays open
      await upd(p, 'j2', { technicianId: 'u_tech1', paused: null, forwarded: null });
      await as(p, 'u_tech1'); await open(p, 'j2');
      await p.click('[data-pause]'); await W(p, 300);
      await p.check('#overlays input[name=pr][value=parts]'); await p.fill('#overlays textarea[name=pn]', 'Never arrives.'); await p.check('#overlays input[name=ps][value=safe]');
      await safe(p, () => { window.__never = 1; }); await clearToasts(p);
      await p.click('#overlays [data-pzsave]'); await W(p, 4500);
      const d5 = await jobDoc(p, 'j2'); const t5 = await toasts(p); const e5 = (await events(p, 'j2')).filter(e => e.type === 'paused');
      check(vn + ' A5 W1 a timed-out transaction that never commits: told "result unknown", nothing saved, no timeline line, the form stays open', !d5.paused && /result unknown|Not on the record yet/.test(t5) && e5.length === 2 && (await formOpen(p, 'form.pzform')), { p: d5.paused, t5, e: e5.length });
      await closeAll(p);
      // A6 Mark as lost late (office)
      const miaE = { byId: 'u_tech3', by: 'Mia Grant', dev: 'dev_other', at: new Date().toISOString(), what: ['typing in a job form that was not saved'] };
      await upd(p, 'j2', { unsentOn: { u_tech3__dev_other: miaE } });
      await as(p, 'u_dispatch'); await open(p, 'j2'); await p.click('[data-unsentlost]'); await W(p, 300);
      await p.fill('#overlays textarea[name=lr]', 'Phone broken, confirmed by call.');
      await safe(p, () => { window.__late = 1; }); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 4000);
      const d6 = await jobDoc(p, 'j2'); const e6 = (await events(p, 'j2')).filter(e => e.type === 'unsentlost');
      check(vn + ' A6 W1 Mark as lost: late commit → success: the "who / when / why" timeline record is written', d6.unsentOn === null && e6.length === 1 && e6[0].reason === 'Phone broken, confirmed by call.' && e6[0].byId === 'u_dispatch', { u: d6.unsentOn, e: e6.map(e => [e.note, e.reason]) });
      // A7 an error inside the check itself (app bug) is not called a connection problem — transaction and read-then-write paths
      await clearToasts(p);
      const r7 = await safe(p, async () => (await pzTx(jobById('j2'), () => { throw new Error('test bug'); })).kind);
      const t7 = await toasts(p); await clearToasts(p);
      const r7b = await safe(p, async () => { const tx = db.runTransaction; db.runTransaction = undefined; try { return (await pzTx(jobById('j2'), () => { throw new Error('test bug'); })).kind; } finally { db.runTransaction = tx; } });
      const t7b = await toasts(p);
      check(vn + ' A7 suggestion: an error in the check (mk) says "Something went wrong in the app", not "check your connection" (both save paths)', r7 === 'bug' && r7b === 'bug' && /Something went wrong in the app/.test(t7) && /Something went wrong in the app/.test(t7b) && !/connection/.test(t7 + t7b), { r7, r7b, t7, t7b });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= B. W2 Off-team for an office forwarder; W3 a named supervisor's drafts kept; J. hand-over pre-check =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {})); tolerant(p);
      await useTx(p);
      await rules(p, { crossTeam: 'dispatchers' });
      await mkUser(p, 'u_tech3', {}, ['t_elec']); // Mia: a team Priya does NOT manage
      await upd(p, 'j4', { status: 'working' });
      await as(p, 'u_super'); await open(p, 'j4'); await pauseUI(p, 'parts', 'Waiting for a valve.', 'safe');
      await open(p, 'j4'); await p.click('[data-forward]'); await W(p, 300);
      const b1 = await fwdRow(p, 'u_tech3');
      await safe(p, () => { const i = document.querySelector('#overlays input[name=ft][value=u_tech3]'); i.disabled = false; i.checked = true; });
      await clearToasts(p); await p.click('#overlays [data-fwdsave]'); await W(p, 1500);
      const tb1 = await toasts(p); const db1 = await jobDoc(p, 'j4');
      await closeAll(p);
      await upd(p, 'j4', { supervisorId: 'u_tech1' });
      await as(p, 'u_tech1');
      const b1f = await safe(p, () => schedCheck(checkInput(jobById('j4'), { techId: 'u_tech3' }), { forward: true }).blocks.filter(x => /Off-team/.test(x)).length);
      check(vn + ' B1 W2: an office supervisor forwarding a G3\'s job (g3Proxy) gets the "Off-team" check (greyed, refused at save); a field forwarder (named supervisor, technician role) does not', !!b1 && b1.dis && /Off-team: Mia Grant is not in a team you manage/.test(b1.why) && /Not forwarded — Off-team/.test(tb1) && db1.technicianId === 'u_appr' && b1f === 0, { b1, tb1, t: db1.technicianId, b1f });
      // B2 W3: drafts of the named supervisor (technician role) are kept; another person's job's drafts still go
      const kk = await safe(p, async () => { const sc = draftScope(), api = await idb(); const a = draftKeyOf(sc, 'j4', 'pause'), c = draftKeyOf(sc, 'j9', 'note');
        await api.put('drafts', a, Object.assign({}, sc, { jobId: 'j4', name: 'pause', at: now(), base: {}, vals: { pn: 'Handover for Alex' } })); draftKeyAdd(a);
        await api.put('drafts', c, Object.assign({}, sc, { jobId: 'j9', name: 'note', at: now(), base: {}, vals: { 'text#0': 'x' } })); draftKeyAdd(c);
        await draftsRefresh(); const ks = await api.keys('drafts', ''); return { sup: ks.includes(a), other: ks.includes(c), supOn: supOnJob(jobById('j4')) }; });
      check(vn + ' B2 W3: the Pause / Forward typing of a technician-role named supervisor (supOnJob) is kept by draftsRefresh; a job that is not theirs still loses its drafts', kk.supOn && kk.sup && !kk.other, kk);
      // J suggestion: an office reassign of a job that is NOT paused does no extra server step (pzHandOver local pre-check)
      await as(p, 'u_owner');
      const tx0 = await safe(p, () => window.__txC);
      await safe(p, async () => await calMove(jobById('j10'), { technicianId: 'u_tech2' }, { form: true })); await W(p, 800);
      const tx1 = await safe(p, () => window.__txC); const dj = await jobDoc(p, 'j10');
      // a paused job still gets its hand-over time
      await upd(p, 'j10', { technicianId: 'u_tech1', status: 'working' }); await as(p, 'u_tech1'); await open(p, 'j10'); await pauseUI(p, 'parts', 'Faucet on order.', 'safe');
      await as(p, 'u_owner'); const tx2 = await safe(p, () => window.__txC);
      await safe(p, async () => await calMove(jobById('j10'), { technicianId: 'u_tech2' }, { form: true })); await W(p, 800);
      const tx3 = await safe(p, () => window.__txC); const dj2 = await jobDoc(p, 'j10');
      check(vn + ' J suggestion: reassigning a job that is not paused runs no extra transaction; a paused one still gets the hand-over time', dj.technicianId === 'u_tech2' && tx1 === tx0 && dj2.technicianId === 'u_tech2' && tx3 > tx2 && !!dj2.paused && !!dj2.paused.handAt, { tx0, tx1, tx2, tx3, h: dj2.paused && dj2.paused.handAt });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= C. no valid gas licence = G3; D. cancel "Left unsafe" needs G2+ =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {})); tolerant(p);
      await userUpd(p, 'u_tech1', { gasLicence: 'none' });
      await as(p, 'u_tech1'); await open(p, 'j2');
      const c1 = await safe(p, () => { const b = document.querySelector('[data-pause]'); return { box: !!document.querySelector('[data-pzg3]'), dis: !!b && b.disabled, why: document.querySelector('[data-pzg3why]')?.textContent || '', can: canPause(jobById('j2')) }; });
      await safe(p, () => pauseJobForm(jobById('j2'))); await W(p, 300);
      const c1f = await formOpen(p, 'form.pzform');
      check(vn + ' C1 a technician with no valid gas licence on a gas job is treated like a G3: Pause disabled with the hint "A G2 or higher (your supervisor, or a licensed office person) must decide this"; no form (P6 exception removed)', c1.box && c1.dis && !c1.can && !c1f && /A G2 or higher \(your supervisor, or a licensed office person\) must decide this/.test(c1.why) && /no valid gas licence/.test(c1.why) && !/report a hazard/.test(c1.why), { c1, c1f });
      await as(p, 'u_super'); await open(p, 'j2');
      const c2p = await safe(p, () => ({ proxy: g3Proxy(jobById('j2')), can: canPause(jobById('j2')) }));
      await pauseUI(p, 'parts', 'Tech has no licence on file.', 'off');
      const dc2 = await jobDoc(p, 'j2');
      await as(p, 'u_tech1'); await open(p, 'j2');
      const c3 = await safe(p, () => ({ r: document.querySelector('[data-resume]')?.disabled, f: document.querySelector('[data-forward]')?.disabled, cr: canResume(jobById('j2')), cf: canForward(jobById('j2')) }));
      await clearToasts(p); await safe(p, () => resumeJob(jobById('j2'))); await W(p, 800);
      const tc3 = await toasts(p); const dc3 = await jobDoc(p, 'j2');
      check(vn + ' C2 the supervisor acts for them (g3Proxy: pauses with a site state; the job stays theirs); they cannot Resume or Forward (disabled; a forced Resume is refused)', c2p.proxy && c2p.can && !!dc2.paused && dc2.paused.byId === 'u_super' && dc2.paused.site === 'off' && dc2.technicianId === 'u_tech1' && c3.r === true && c3.f === true && !c3.cr && !c3.cf && /A G2 or higher must decide this/.test(tc3) && !!dc3.paused, { c2p, c3, tc3 });
      // C3 re-checked on save: the licence is removed while the Pause form is open → refused (the person is re-read at save)
      await userUpd(p, 'u_tech1', { gasLicence: 'G2' }); await upd(p, 'j2', { paused: null });
      await as(p, 'u_tech1'); await open(p, 'j2'); await p.click('[data-pause]'); await W(p, 300);
      await p.check('#overlays input[name=pr][value=parts]'); await p.fill('#overlays textarea[name=pn]', 'x'); await p.check('#overlays input[name=ps][value=safe]');
      await safe(p, async () => { await db.doc('users/u_tech1').update({ gasLicence: 'none' }); });
      await clearToasts(p); await p.click('#overlays [data-pzsave]'); await W(p, 1200);
      const tc4 = await toasts(p); const dc4 = await jobDoc(p, 'j2');
      check(vn + ' C3 licence removed while the Pause form is open → refused at save (A G2 or higher must decide this), nothing saved', !dc4.paused && /A G2 or higher must decide this|licence/.test(tc4), { tc4, p: dc4.paused });
      await closeAll(p); await userUpd(p, 'u_tech1', { gasLicence: 'G2' });
      // ---- D. cancel form ----
      // D1 a G3 cancels: "Left unsafe" is not offered (hint says who decides); a forced value is not saved
      await upd(p, 'j4', { status: 'working' });
      // R39c owner rule: a G3 can no longer cancel a STARTED gas job — D1 now uses a gas job that is only "En route" (j5, given to Alex)
      await upd(p, 'j5', { status: 'en_route', technicianId: 'u_appr', supervisorId: 'u_super', supervisionType: 'direct' });
      await as(p, 'u_appr'); await open(p, 'j5');
      await safe(p, () => cancelJobForm(jobById('j5'))); await W(p, 400);
      await p.selectOption('#overlays select[name=r]', { index: 1 });
      // R39d (review R39c W1): a G3 is not offered "Worked on it partly" on a gas job at all — the option is forced in by script to
      // check that the "Left unsafe" part below still holds
      const dd1k = await safe(p, () => [...document.querySelectorAll('#overlays input[name=ap]')].map(x => x.value).join(','));
      await safe(p, () => { const f = document.querySelector('#overlays form'); const l = document.createElement('label'); l.innerHTML = '<input type="radio" name="ap" value="partial">'; f.querySelector('input[name=ap]').closest('.field').appendChild(l); l.querySelector('input').checked = true; f.dispatchEvent(new Event('change')); });
      await p.fill('#overlays textarea[name=did]', 'Valve swapped.');
      const dd1 = await safe(p, () => ({ st: [...document.querySelectorAll('#overlays input[name=st]')].map(x => x.value).join(','), hint: document.querySelector('#overlays [data-unsafeg2]')?.textContent || '' }));
      await safe(p, () => { const f = document.querySelector('#overlays form'); const l = document.createElement('label'); l.innerHTML = '<input type="radio" name="st" value="unsafe">'; f.querySelector('[data-k=partial] .field:nth-of-type(2)').appendChild(l); l.querySelector('input').checked = true; });
      await p.fill('#overlays textarea[name=d]', 'Forced unsafe.');
      await clearToasts(p); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1200);
      const dj1 = await jobDoc(p, 'j5');
      check(vn + ' D1 cancel form: a G3 is not offered "Worked on it partly" (R39d W1) nor "Left unsafe" (hint "A G2 or higher must decide this"); a forced "unsafe" is not saved', dd1.st === 'safe,off' && /Left unsafe.*A G2 or higher must decide this/.test(dd1.hint) && !dj1.canceled && dd1k === 'none,other', { dd1, c: !!dj1.canceled, t: await toasts(p) });
      await closeAll(p);
      // D2 a G2 opens the form, picks "Left unsafe"; the licence drops to G3 before saving → refused after the fresh read
      await upd(p, 'j2', { status: 'working', paused: null });
      await as(p, 'u_tech1'); await open(p, 'j2');
      await safe(p, () => cancelJobForm(jobById('j2'))); await W(p, 400);
      await p.selectOption('#overlays select[name=r]', { index: 1 });
      await p.check('#overlays input[name=ap][value=partial]'); await p.fill('#overlays textarea[name=did]', 'Line set.');
      const dd2 = await safe(p, () => [...document.querySelectorAll('#overlays input[name=st]')].map(x => x.value).join(','));
      await p.check('#overlays input[name=st][value=unsafe]'); await p.fill('#overlays textarea[name=d]', 'Found a leak.');
      await safe(p, async () => { await db.doc('users/u_tech1').update({ gasLicence: 'G3' }); });
      await clearToasts(p); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1500);
      const td2 = await toasts(p); const dj2 = await jobDoc(p, 'j2');
      check(vn + ' D2 a G2 sees "Left unsafe"; if the licence becomes G3 before saving, the save is refused (re-checked), nothing saved', dd2 === 'safe,off,unsafe' && /Left unsafe.*A G2 or higher must decide this/.test(td2) && !dj2.canceled, { dd2, td2, c: !!dj2.canceled });
      await closeAll(p); await userUpd(p, 'u_tech1', { gasLicence: 'G2' });
      // D3 a G2 saves "Left unsafe" → the red tag page opens (afterSave) and the D12 SAFETY notice is sent
      await as(p, 'u_tech1'); await open(p, 'j2');
      await safe(p, () => cancelJobForm(jobById('j2'))); await W(p, 400);
      await p.selectOption('#overlays select[name=r]', { index: 1 });
      await p.check('#overlays input[name=ap][value=partial]'); await p.fill('#overlays textarea[name=did]', 'Line set.');
      await p.check('#overlays input[name=st][value=unsafe]'); await p.fill('#overlays textarea[name=d]', 'Found a leak.');
      await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 2000);
      const dj3 = await jobDoc(p, 'j2'); const rt3 = await safe(p, () => !!document.querySelector('#overlays form.rtpage')); const lu3 = (await notifs(p)).filter(n => /^leftunsafe_j2_/.test(n.id));
      check(vn + ' D3 a G2 saves "Left unsafe": saved, the red tag page opens, the D12 SAFETY notice is sent', dj3.canceled && dj3.canceled.leave.state === 'unsafe' && rt3 && lu3.length >= 1, { s: dj3.canceled && dj3.canceled.leave.state, rt3, lu: lu3.length });
      await safe(p, () => clearOverlays(true));
      // D4 an older record that says "unsafe", edited by the G3 who made it: read-only, cannot be re-saved
      const lvAt = new Date(Date.now() - 3600e3).toISOString();
      await upd(p, 'j4', { status: 'completion_review', canceled: { reason: 'Unsafe to work', details: 'Old record.', by: 'Alex Kim', byId: 'u_appr', at: lvAt, status: 'working', leave: { kind: 'partial', did: 'Looked at it.', state: 'unsafe', at: lvAt } } });
      await as(p, 'u_appr'); await open(p, 'j4');
      await safe(p, () => cancelJobForm(jobById('j4'), true)); await W(p, 400);
      const dd4 = await safe(p, () => { const u = document.querySelector('#overlays input[name=st][value=unsafe]'); return { shown: !!u, checked: !!u && u.checked, dis: [...document.querySelectorAll('#overlays input[name=st], #overlays input[name=ap]')].every(x => x.disabled), hint: document.querySelector('#overlays [data-unsafelock]')?.textContent || '' }; });
      // PZ4 (review PZ3 W3): the details box is disabled now too — the typing is forced in by script to check the save refusal
      await safe(p, () => { const d = document.querySelector('#overlays textarea[name=d]'); d.value = 'Changed by the G3.'; });
      await clearToasts(p); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1200);
      const td4 = await toasts(p); const dj4 = await jobDoc(p, 'j4');
      check(vn + ' D4 an older "Left unsafe" record edited by a G3: shown read-only (checked, disabled) with "A G2 or higher must decide this"; the G3 cannot re-save it', dd4.shown && dd4.checked && dd4.dis && /A G2 or higher must decide this/.test(dd4.hint) && /A G2 or higher must decide this/.test(td4) && dj4.canceled.details === 'Old record.', { dd4, td4, d: dj4.canceled.details });
      await closeAll(p);
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= E. tagged Forward blocks; F. G3 without a supervisor; K. focus =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {})); tolerant(p);
      await mkUser(p, 'u_tech3', { trade: 'electrical' }, ['t_north']);
      await as(p, 'u_tech1'); await open(p, 'j2'); await pauseUI(p, 'parts', 'Waiting for parts.', 'safe');
      const fwdCase = async (id) => { await as(p, 'u_tech1'); await open(p, 'j2'); await p.click('[data-forward]'); await W(p, 300); const r = await fwdRow(p, id); await closeAll(p); return r; };
      const office = async (id) => { await as(p, 'u_super'); const c = await safe(p, i => { const x = schedCheck(checkInput(jobById('j2'), { techId: i })); return { b: x.blocks, w: x.warns }; }, id); await as(p, 'u_tech1'); return c; };
      // E1 trade does not fit
      const e1 = await fwdCase('u_tech3'); const o1 = await office('u_tech3');
      await as(p, 'u_tech1'); await open(p, 'j2'); await p.click('[data-forward]'); await W(p, 300);
      await safe(p, () => { const i = document.querySelector('#overlays input[name=ft][value=u_tech3]'); i.disabled = false; i.checked = true; });
      await clearToasts(p); await p.click('#overlays [data-fwdsave]'); await W(p, 1500);
      const te1 = await toasts(p); const de1 = await jobDoc(p, 'j2'); await closeAll(p);
      check(vn + ' E1 Forward refused when the colleague\'s trade does not fit (tagged warning; greyed and refused at save); the office reassign only warns', e1 && e1.dis && /trade is Electrical, not HVAC/.test(e1.why) && /Not forwarded — Mia Grant's trade is/.test(te1) && de1.technicianId === 'u_tech1' && !o1.b.length && o1.w.some(x => /trade is/.test(x)), { e1, te1, o1 });
      // E2 an expired credential
      await mkUser(p, 'u_tech3', { credentials: [{ name: 'G2 Gas Technician', number: 'TEST-000199', expires: new Date(Date.now() - 2 * DAY).toISOString() }] }, ['t_north']);
      const e2 = await fwdCase('u_tech3'); const o2 = await office('u_tech3');
      check(vn + ' E2 Forward refused when a credential has expired before the job (tagged); office: warning', e2 && e2.dis && /G2 Gas Technician expires before this job/.test(e2.why) && !o2.b.length && o2.w.some(x => /expires before/.test(x)), { e2, o2 });
      // E3 the named supervisor's licence is below the job's need
      await mkUser(p, 'u_tech3', { gasLicence: 'G1', credentials: [{ name: 'G1 Gas Technician', number: 'TEST-000199', expires: new Date(Date.now() + 400 * DAY).toISOString() }] }, ['t_north']);
      await upd(p, 'j2', { requiredLicence: 'G1', supervisorId: 'u_super', supervisionType: 'direct' });
      const e3 = await fwdCase('u_tech3'); const o3 = await office('u_tech3');
      check(vn + ' E3 Forward refused when the named supervisor\'s licence is below the job\'s need (tagged); office: warning', e3 && e3.dis && /Supervisor Priya Nandan is G2; this job is set to need G1/.test(e3.why) && !o3.b.length && o3.w.some(x => /Supervisor Priya Nandan is G2/.test(x)), { e3, o3 });
      await upd(p, 'j2', { requiredLicence: null, supervisorId: null, supervisionType: null });
      // E4 R9 stays a warning — also for a colleague whose NAME starts with "Licence:" (tags, not text matching)
      await mkUser(p, 'u_tech3', { name: 'Licence: Test Tech' }, ['t_north']);
      await safe(p, async () => { await db.doc('equipment/e4').update({ inputBtuh: 500000 }); await loadAll(); });
      const e4 = await fwdCase('u_tech3');
      const e4c = await safe(p, () => { const x = schedCheck(checkInput(jobById('j2'), { techId: 'u_tech3' }), { forward: true }); return { b: x.blocks, w: x.warns }; });
      check(vn + ' E4 R9 (over 400,000 BTU/h) stays a warning on Forward, also when the colleague\'s name starts with "Licence:" (no text matching)', e4 && !e4.dis && e4c.b.length === 0 && e4c.w.some(x => /R9/.test(x)) && e4c.w.some(x => /^Licence: Test Tech is not a G1/.test(x)), { e4, e4c });
      await safe(p, async () => { await db.doc('equipment/e4').update({ inputBtuh: null }); await loadAll(); });
      // F G3 without a valid named supervisor: refused whatever the company G3 setting ("allow" too); with one: allowed
      await rules(p, { g3Scope: 'allow' });
      const f1 = await fwdCase('u_appr'); const of1 = await office('u_appr');
      await upd(p, 'j2', { supervisorId: 'u_super', supervisionType: 'direct' });
      const f2 = await fwdCase('u_appr');
      await upd(p, 'j2', { supervisorId: null, supervisionType: null });
      check(vn + ' F Forward to a G3 with no valid named supervisor is refused even with g3Scope "allow" (office: no block); with a G2 supervisor named it is allowed', f1 && f1.dis && /a Forward to a G3 needs one/.test(f1.why) && !of1.b.length && f2 && !f2.dis, { f1, of1, f2 });
      await rules(p, { g3Scope: 'require' });
      // K suggestion: no choice enabled → the focus goes to the list (tabindex=-1)
      await as(p, 'u_tech1'); await open(p, 'j2'); await p.click('[data-forward]'); await W(p, 300);
      await safe(p, () => document.querySelectorAll('#overlays input[name=ft]').forEach(i => { i.checked = false; i.disabled = true; }));
      await p.click('#overlays [data-fwdsave]'); await W(p, 500);
      const k1 = await safe(p, () => ({ ti: document.querySelector('#overlays [data-fwdlist]')?.getAttribute('tabindex'), foc: !!document.activeElement && document.activeElement.hasAttribute('data-fwdlist') }));
      check(vn + ' K suggestion: when no colleague can be chosen, the error moves the focus to the list (tabindex="-1")', k1.ti === '-1' && k1.foc, k1);
      await closeAll(p);
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= G. Mark as lost: reason office-only, closed jobs; L. empty name kept; H. team-scoped notice; I. pzTick =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {})); tolerant(p);
      await mkUser(p, 'u_tech3', {}, ['t_north']);
      const miaE = { byId: 'u_tech3', by: 'Mia Grant', dev: 'dev_other', at: new Date().toISOString(), what: ['typing in a job form that was not saved'] };
      await upd(p, 'j2', { unsentOn: { u_tech3__dev_other: miaE } });
      // G2 a closed job (on the server) is refused
      await as(p, 'u_dispatch'); await open(p, 'j2'); await p.click('[data-unsentlost]'); await W(p, 300);
      await p.fill('#overlays textarea[name=lr]', 'Phone lost on the bus.');
      await srv(p, 'j2', { status: 'completed' });
      await clearToasts(p); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1000);
      const tg2 = await toasts(p); const dg2 = await jobDoc(p, 'j2');
      check(vn + ' G2 suggestion: "Mark as lost" refuses a closed job (checked on the server copy)', /is closed — nothing was changed/.test(tg2) && !!dg2.unsentOn, { tg2, u: !!dg2.unsentOn });
      await closeAll(p); await upd(p, 'j2', { status: 'working' });
      await as(p, 'u_dispatch'); await open(p, 'j2'); await p.click('[data-unsentlost]'); await W(p, 300);
      await p.fill('#overlays textarea[name=lr]', 'Phone lost on the bus.');
      await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1000);
      const ev = (await events(p, 'j2')).find(e => e.type === 'unsentlost');
      const legacy = Object.assign({}, ev, { note: 'Work on Mia Grant\'s phone (not sent since x) marked as lost by Marcus Ibe — reason: Old private reason', reason: undefined, lostBy: undefined });
      const seen = {};
      for (const u of ['u_dispatch', 'u_owner', 'u_tech1', 'u_tech3']) { await as(p, u); seen[u] = await safe(p, ([e, l]) => [timelineItem(Object.assign({ kind: 'event' }, e)).textContent, timelineItem(Object.assign({ kind: 'event' }, l)).textContent], [ev, legacy]); }
      await as(p, 'u_tech1'); await open(p, 'j2', 'timeline');
      const tlTech = await safe(p, () => document.querySelector('#main .tl')?.textContent || '');
      check(vn + ' G1 the Mark-as-lost reason is shown to office roles only; technicians see "marked as lost by the office" (also for a line saved before PZ3)', ev && ev.reason === 'Phone lost on the bus.' && !/bus/.test(ev.note) && /reason: Phone lost on the bus/.test(seen.u_dispatch[0]) && /reason: Phone lost on the bus/.test(seen.u_owner[0]) && /Old private reason/.test(seen.u_owner[1])
        && ['u_tech1', 'u_tech3'].every(u => /Work on Mia Grant's phone marked as lost by the office/.test(seen[u][0]) && !/bus|Old private/.test(seen[u].join(' '))) && /marked as lost by the office/.test(tlTech) && !/bus/.test(tlTech), { ev: ev && [ev.note, ev.reason], seen, tlTech: tlTech.slice(0, 300) });
      // L entries with an empty name are kept
      const l1 = await safe(p, () => { const m = { u_x__d1: { byId: 'u_x', by: '', dev: 'd1', at: now(), what: [] } };
        return { n: unsentEntries(m).length, legacy: unsentEntries({ byId: 'u_x', by: '' }).length, merge: Object.keys(unsentMerge({ unsentOn: m }, [{ t: 'x' }]).unsentOn || {}).includes('u_x__d1'), none: JSON.stringify(unsentMerge({ unsentOn: m }, [])) }; });
      await upd(p, 'j2', { unsentOn: { u_x__d1: { byId: 'u_x', by: '', dev: 'd1', at: new Date().toISOString(), what: [] } } });
      await as(p, 'u_dispatch'); await open(p, 'j2');
      const l1b = await safe(p, () => document.querySelector('[data-unsentkey]')?.textContent.replace(/\s+/g, ' ') || '');
      check(vn + ' L suggestion: an entry with an empty name is kept (read, merged from another device, shown as "a colleague")', l1.n === 1 && l1.legacy === 1 && l1.merge && l1.none === '{}' && /still on a colleague's phone/.test(l1b), { l1, l1b });
      await upd(p, 'j2', { unsentOn: null });
      // H the pause notice: owner + the dispatchers / supervisors of the JOB'S team only
      await mkUser(p, 'u_sup2', { name: 'Omar Lee', role: 'supervisor', gasLicence: 'G2' }, []);
      await safe(p, async () => { await db.doc('teams/t_elec').update({ managerIds: ['u_dispatch', 'u_sup2'] }); await loadAll(); });
      await upd(p, 'j2', { teamId: 't_north', supervisorId: 'u_sup2', supervisionType: 'direct' });
      await as(p, 'u_tech1'); await open(p, 'j2'); await pauseUI(p, 'parts', 'Team notice.', 'safe');
      // PZ4 expectation change (decision (b) + ROADMAP "Claude's choices after review PZ3"): the notice lists every team of the
      // technician (teamIds); the named supervisor (u_sup2, outside the team) now ALWAYS sees it — as their own copy (<id>_sup),
      // the office notice is hidden from them (notTo, one notice per person).
      const nh = (await notifs(p)).filter(n => /^pause_j2_\w+$/.test(n.id) && !/_sup$/.test(n.id));
      const vis = {}, visS = {}; for (const u of ['u_owner', 'u_dispatch', 'u_super', 'u_sup2']) { await as(p, u); vis[u] = await safe(p, i => myNotifs().some(n => n.id === i), nh[0] && nh[0].id); visS[u] = await safe(p, i => myNotifs().some(n => n.id === i + '_sup'), nh[0] && nh[0].id); }
      check(vn + ' H the pause notice is for the owner + the dispatchers / supervisors of the technician\'s teams (teamIds); the named supervisor outside those teams gets their own copy instead (PZ4)', nh.length === 1 && (nh[0].teamIds || []).includes('t_north') && vis.u_owner && vis.u_dispatch && vis.u_super && !vis.u_sup2 && visS.u_sup2 && !visS.u_owner, { n: nh.map(n => [n.id, n.teamIds]), vis, visS });
      await upd(p, 'j2', { paused: null, teamId: null });
      await as(p, 'u_tech1'); await open(p, 'j2'); await pauseUI(p, 'parts', 'No team.', 'safe');
      // PZ4 expectation change: the team now comes from the technician (u_tech1 is in t_north), not from the job's teamId.
      const nh2 = (await notifs(p)).filter(n => /^pause_j2_\w+$/.test(n.id) && !/_sup$/.test(n.id) && !nh.some(x => x.id === n.id));
      const vis2 = {}; for (const u of ['u_owner', 'u_dispatch', 'u_super', 'u_sup2']) { await as(p, u); vis2[u] = await safe(p, i => myNotifs().some(n => n.id === i || n.id === i + '_sup'), nh2[0] && nh2[0].id); }
      check(vn + ' H2 a job with no teamId: the notice still lists the technician\'s teams; the named supervisor sees it (own copy) (PZ4)', nh2.length === 1 && (nh2[0].teamIds || []).includes('t_north') && vis2.u_owner && vis2.u_sup2, { n: nh2.map(n => [n.id, n.teamIds]), vis2 });
      // I pzTick: no late first notice for a pause made before this build (no nv) or older than PZ_LATE_DAYS
      await as(p, 'u_tech1');
      const pz = (at, nv) => Object.assign({ at, by: 'Jordan Cole', byId: 'u_tech1', reason: 'parts', reasonNote: '', note: 'x', site: 'safe', tab: 'overview', handAt: null }, nv ? { nv } : {});
      const t1 = new Date(Date.now() - 3600e3).toISOString(), t2 = new Date(Date.now() - 3500e3).toISOString(), t3 = new Date(Date.now() - 4 * DAY).toISOString();
      const tick = async (pp) => { await upd(p, 'j2', { paused: pp }); await safe(p, () => pzTick()); await W(p, 800); };
      await tick(pz(t1)); await tick(pz(t3, 3)); await tick(pz(t2, 3));
      const ni = (await notifs(p)).map(n => n.id);
      const ids = await safe(p, ats => ats.map(a => pzNoticeId('j2', { at: a })), [t1, t3, t2]);
      check(vn + ' I suggestion: pzTick sends no late first pause notice for a pause made before this build or older than 3 days; a recent PZ3 pause gets it', Array.isArray(ids) && !ni.includes(ids[0]) && !ni.includes(ids[1]) && ni.includes(ids[2]), { ids, got: ni.filter(x => /^pause_j2_/.test(x)) });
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
