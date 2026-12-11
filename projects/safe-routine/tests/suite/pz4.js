// pz4: Pause / Resume / Forward fix round PZ4 (review pz3_review.md W1–W4, suggestions, decisions (a)/(b); ROADMAP
// "Claude's choices after review PZ3"). Phone (390x844) + desktop (1280x800).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const DAY = 864e5;
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 300) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 250); };
const jobDoc = (p, id) => safe(p, async i => { const s = await db.doc('jobs/' + i).get(); return s.exists ? s.data() : null; }, id);
const events = (p, id) => safe(p, async i => (await db.collection('jobs/' + i + '/events').get()).docs.map(d => Object.assign({ id: d.id }, d.data())), id);
const notifs = p => safe(p, async () => (await db.collection('notifications').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));
const upd = (p, id, data) => safe(p, async ([i, d]) => { await db.doc('jobs/' + i).update(d); await loadAll(); render(); }, [id, data]);
const toasts = p => safe(p, () => [...document.querySelectorAll('.toast, [class*=toast]')].map(t => t.textContent.trim()).filter(Boolean).join(' | '));
const clearToasts = p => safe(p, () => document.querySelectorAll('.toast').forEach(t => t.remove()));
const open = async (p, id, tab) => { await safe(p, ([i, t]) => openJob(i, t), [id, tab || 'overview']); await W(p, 500); };
const closeAll = p => safe(p, () => { while (document.querySelector('#overlays').children.length) closeOverlay(); });
const formOpen = (p, sel) => safe(p, s => !!document.querySelector('#overlays ' + s), sel);
const rules = (p, r) => safe(p, async x => { await db.doc('app/config').update({ companyRules: Object.assign({}, S.config.companyRules || {}, x) }); await loadAll(); render(); }, r);
const userUpd = (p, id, d) => safe(p, async ([i, x]) => { await db.doc('users/' + i).update(x); await loadAll(); render(); }, [id, d]);
const sees = (p, ids) => safe(p, xs => xs.map(i => myNotifs().some(n => n.id === i)), ids);
async function pauseUI(p, reason, note, site) {
  await p.click('[data-pause]'); await W(p, 300);
  if (reason) await p.check(`#overlays input[name=pr][value=${reason}]`);
  if (note) await p.fill('#overlays textarea[name=pn]', note);
  if (site) await p.check(`#overlays input[name=ps][value=${site}]`);
  await p.click('#overlays [data-pzsave]'); await W(p, 1200);
}
const mkUser = (p, id, data, teams) => safe(p, async ([i, d, tms]) => {
  await db.doc('users/' + i).set(Object.assign({ name: 'Mia Grant', role: 'technician', trade: 'hvac', gasLicence: 'G2', tssaCertNumber: 'TEST-000199', address: '1 Test Rd, London, ON', credentials: [{ name: 'G2 Gas Technician', number: 'TEST-000199', expires: new Date(Date.now() + 400 * 864e5).toISOString() }], active: true }, d));
  for (const t of (await db.collection('teams').get()).docs) { const x = t.data(); const has = (x.memberIds || []).includes(i), want = tms.includes(t.id);
    if (has && !want) await db.doc('teams/' + t.id).update({ memberIds: x.memberIds.filter(m => m !== i) });
    if (!has && want) await db.doc('teams/' + t.id).update({ memberIds: (x.memberIds || []).concat(i) }); }
  await loadAll(); render(); }, [id, data, teams]);
const mkTeam = (p, id, members, managers) => safe(p, async ([i, m, g]) => { await db.doc('teams/' + i).set({ name: 'Team ' + i, memberIds: m, managerIds: g, active: true, createdAt: new Date().toISOString(), createdBy: 'test' }); await loadAll(); render(); }, [id, members, managers]);
// transactions: __late (commits after ~300 ms, answers after 2.5 s → app timeout), __never (times out, never commits), __after
// (run after a late commit), __twice (the step is run AGAIN after its commit — like a retry after a lost answer), __failId
// (a regex: reading a document with that id inside a transaction fails — a notice that can't be sent).
const useTx = p => safe(p, () => { window.__txC = 0; window.__late = 0; window.__never = 0; window.__after = null; window.__twice = 0; window.__failId = null; window.__twiceOps = -1;
  const mkT = ops => ({ get: r => { if (window.__failId && window.__failId.test(r.id)) return Promise.reject(Object.assign(new Error('test: unavailable'), { code: 'unavailable' })); return r.get(); }, update: (r, d) => { ops.push(() => r.update(d)); }, set: (r, d) => { ops.push(() => r.set(d)); } });
  db.runTransaction = async fn => { window.__txC++; const ops = [];
    if (window.__twice > 0) { window.__twice--; const out1 = await fn(mkT(ops)); for (const o of ops) await o(); const o2 = []; const out = await fn(mkT(o2)); window.__twiceOps = o2.length; for (const o of o2) await o(); return out; }
    const out = await fn(mkT(ops));
    if (window.__never > 0) { window.__never--; await new Promise(r => setTimeout(r, 2500)); return out; }
    if (window.__late > 0) { window.__late--; const after = window.__after; window.__after = null;
      setTimeout(async () => { for (const o of ops) await o(); if (after) await after(); }, 300); await new Promise(r => setTimeout(r, 2500)); return out; }
    for (const o of ops) await o(); return out; }; });
const fwdPick = async (p, to) => { await p.click('[data-forward]'); await W(p, 300); await p.check(`#overlays input[name=ft][value=${to}]`); };

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const errsAll = [];
    // ======================= W1 Mark as lost; W2 own earlier write; suggestion verified:"no" =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await useTx(p); await mkUser(p, 'u_tech3', {}, ['t_north']);
      const ent = (by, id, dev) => ({ byId: id, by, dev, at: new Date().toISOString(), what: ['typing in a job form that was not saved'] });
      // W1a false success: the transaction never commits; meanwhile the work arrives (the other phone clears the mark)
      await upd(p, 'j2', { unsentOn: { u_tech3__dev_other: ent('Mia Grant', 'u_tech3', 'dev_other') } });
      await as(p, 'u_dispatch'); await open(p, 'j2'); await p.click('[data-unsentlost]'); await W(p, 300);
      await p.fill('#overlays textarea[name=lr]', 'Phone broken.');
      await safe(p, () => { window.__never = 1; setTimeout(() => db.doc('jobs/j2').update({ unsentOn: null }), 300); });
      await clearToasts(p); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 4000);
      const t1 = await toasts(p); const e1 = (await events(p, 'j2')).filter(e => e.type === 'unsentlost');
      check(vn + ' W1a Mark as lost: timed out and NOT committed, the work arrived meanwhile (mark cleared by the other phone) → NOT reported as done, no "marked as lost" timeline line; toast "Not on the record yet" (verified:"no" suggestion)', e1.length === 0 && /Not on the record yet/.test(t1) && !/Marked as lost/.test(t1), { e: e1.length, t1 });
      await closeAll(p);
      // W1b false failure: commits late; another device changes ANOTHER entry before the re-read → still success
      await upd(p, 'j2', { unsentOn: { u_tech3__dev_other: ent('Mia Grant', 'u_tech3', 'dev_other'), u_tech1__dev9: ent('Jordan Cole', 'u_tech1', 'dev9') } });
      await as(p, 'u_dispatch'); await open(p, 'j2');
      await safe(p, () => document.querySelector('[data-unsentkey="u_tech3__dev_other"] [data-unsentlost]').click()); await W(p, 300);
      await p.fill('#overlays textarea[name=lr]', 'Lost on site.');
      await safe(p, () => { window.__late = 1; window.__after = async () => { const s = (await db.doc('jobs/j2').get()).data(); const u = Object.assign({}, s.unsentOn); u.u_tech1__dev9 = Object.assign({}, u.u_tech1__dev9, { at: new Date().toISOString() }); await db.doc('jobs/j2').update({ unsentOn: u }); }; });
      await clearToasts(p); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 4500);
      const d2 = await jobDoc(p, 'j2'); const e2 = (await events(p, 'j2')).filter(e => e.type === 'unsentlost');
      check(vn + ' W1b Mark as lost: late commit + another entry changed before the re-read → success (unique mark unsentLostLast found): the who / when / why line is written once; the other entry stays', e2.length === 1 && e2[0].reason === 'Lost on site.' && !!d2.unsentLostLast && d2.unsentLostLast.byId === 'u_dispatch' && d2.unsentLostLast.key === 'u_tech3__dev_other' && !!d2.unsentOn && !d2.unsentOn.u_tech3__dev_other && !!d2.unsentOn.u_tech1__dev9 && !(await formOpen(p, 'form')), { e: e2.length, l: d2.unsentLostLast, u: d2.unsentOn && Object.keys(d2.unsentOn), t: await toasts(p) });
      await closeAll(p); await upd(p, 'j2', { unsentOn: null });
      // W2a Pause: the step runs again after its own commit → success (late first), one timeline line, office notice
      await as(p, 'u_tech1'); await open(p, 'j2');
      await safe(p, () => { window.__twice = 1; }); await clearToasts(p);
      await pauseUI(p, 'parts', 'Twice test.', 'safe');
      const d3 = await jobDoc(p, 'j2'); const e3 = (await events(p, 'j2')).filter(e => e.type === 'paused'); const n3 = (await notifs(p)).filter(n => /^pause_j2_\w+$/.test(n.id) && !/_sup$/.test(n.id));
      const tw = await safe(p, () => window.__twiceOps);
      check(vn + ' W2a Pause: the transaction step runs again after its own commit → no "already paused (by me)" refusal: success, one "paused" line, the office notice, the form closes', !!d3.paused && d3.paused.note === 'Twice test.' && e3.length === 1 && /Twice test/.test(e3[0].note) && n3.length === 1 && tw === 0 && !(await formOpen(p, 'form.pzform')) && /Paused\./.test(await toasts(p)), { p: !!d3.paused, e: e3.length, n: n3.length, tw, t: await toasts(p) });
      // W2b Resume twice
      await open(p, 'j2'); await safe(p, () => { window.__twice = 1; }); await clearToasts(p);
      await p.click('[data-resume]'); await W(p, 1500);
      const d4 = await jobDoc(p, 'j2'); const e4 = (await events(p, 'j2')).filter(e => e.type === 'resumed');
      check(vn + ' W2b Resume: run again after its own commit → success, one "resumed" line (no "not paused any more")', d4.paused === null && e4.length === 1 && !/not paused any more/.test(await toasts(p)), { p: d4.paused, e: e4.length, t: await toasts(p) });
      // W2c re-tap after "result unknown": the first try committed but could not be checked; the second tap finds it (same time)
      await open(p, 'j2'); await p.click('[data-pause]'); await W(p, 300);
      await p.check('#overlays input[name=pr][value=parts]'); await p.fill('#overlays textarea[name=pn]', 'Re-tap test.'); await p.check('#overlays input[name=ps][value=safe]');
      await safe(p, () => { window.__late = 1; window.__cc = createCheck; createCheck = async () => ({ state: 'unknown' }); });
      await clearToasts(p); await p.click('#overlays [data-pzsave]'); await W(p, 4000);
      const t5a = await toasts(p); const d5a = await jobDoc(p, 'j2'); const fo5 = await formOpen(p, 'form.pzform');
      await safe(p, () => { createCheck = window.__cc; }); await clearToasts(p);
      await p.click('#overlays [data-pzsave]'); await W(p, 1500);
      const d5 = await jobDoc(p, 'j2'); const e5 = (await events(p, 'j2')).filter(e => e.type === 'paused');
      check(vn + ' W2c Pause re-tap after "result unknown" (it had committed): the time is kept per form → the second tap finds its own write: success, ONE new "paused" line, same pause time, not "already paused"', /result unknown/.test(t5a) && fo5 && !!d5a.paused && !!d5.paused && d5.paused.at === d5a.paused.at && e5.length === 2 && /Re-tap test/.test(e5.map(e => e.note).join(' ')) && !/already paused/.test(await toasts(p)) && !(await formOpen(p, 'form.pzform')), { t5a, fo5, a: [d5a.paused && d5a.paused.at, d5.paused && d5.paused.at], e: e5.length, t: await toasts(p) });
      // W2d Forward twice
      await rules(p, { crossTeam: 'dispatchers' });
      await open(p, 'j2'); await fwdPick(p, 'u_tech3'); await safe(p, () => { window.__twice = 1; }); await clearToasts(p);
      await p.click('#overlays [data-fwdsave]'); await W(p, 1800);
      const d6 = await jobDoc(p, 'j2'); const e6 = (await events(p, 'j2')).filter(e => e.type === 'forwarded'); const n6 = (await notifs(p)).filter(n => /^fwd_j2_\w+$/.test(n.id));
      check(vn + ' W2d Forward: run again after its own commit → success (not "already Mia\'s"): one "forwarded" line, the fixed-id office notice, the old technician kept in forwarded.fromId', d6.technicianId === 'u_tech3' && d6.forwarded.fromId === 'u_tech1' && e6.length === 1 && n6.length === 1 && !/already/.test(await toasts(p)), { t: d6.technicianId, f: d6.forwarded, e: e6.length, n: n6.map(n => n.id), ts: await toasts(p) });
      // W2e Mark as lost re-tap after "result unknown"
      await upd(p, 'j2', { technicianId: 'u_tech1', unsentOn: { u_tech3__dev_other: ent('Mia Grant', 'u_tech3', 'dev_other') } });
      await as(p, 'u_dispatch'); await open(p, 'j2'); await p.click('[data-unsentlost]'); await W(p, 300);
      await p.fill('#overlays textarea[name=lr]', 'Retap lost.');
      await safe(p, () => { window.__late = 1; window.__cc = createCheck; createCheck = async () => ({ state: 'unknown' }); });
      await clearToasts(p); await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 4000);
      const t7a = await toasts(p);
      await safe(p, () => { createCheck = window.__cc; }); await clearToasts(p);
      await safe(p, () => document.querySelector('#overlays form').requestSubmit()); await W(p, 1500);
      const e7 = (await events(p, 'j2')).filter(e => e.type === 'unsentlost' && e.reason === 'Retap lost.');
      check(vn + ' W2e Mark as lost re-tap after "result unknown": success on the second tap (not "This mark changed or is gone"), one record', /result unknown/.test(t7a) && e7.length === 1 && !/gone already/.test(await toasts(p)), { t7a, e: e7.length, t: await toasts(p) });
      await closeAll(p);
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= W3 cancel lock; suggestion data-unsafeg2 =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      const lvAt = new Date(Date.now() - 3600e3).toISOString();
      // a NON-gas job too (Claude's choice: every job) — j10 plumbing
      for (const jid of ['j4', 'j10']) {
        await upd(p, jid, { status: 'working', canceled: { reason: 'Unsafe to work', details: 'Old record.', by: 'Alex Kim', byId: 'u_appr', at: lvAt, status: 'working', leave: { kind: 'partial', did: 'Looked at it.', state: 'unsafe', at: lvAt } } });
      }
      const box = async (jid) => safe(p, i => { const x = cancelInfoEl(jobById(i)); const all = [...x.querySelectorAll('button')].map(y => y.textContent.trim()); return { change: all.some(t => /Change details/.test(t)), lock: x.querySelector('[data-cunsafelock]')?.textContent || '' }; }, jid);
      const res = {};
      for (const [u, jid] of [['u_appr', 'j4'], ['u_appr', 'j10'], ['u_super', 'j4']]) { await as(p, u); res[u + jid] = await box(jid); }
      check(vn + ' W3a "Change cancel details" is NOT offered to someone below G2 on a "Left unsafe" record (gas job and non-gas job — every job); the reason is shown; a G2 supervisor still gets it', !res.u_apprj4.change && /A G2 or higher must decide this/.test(res.u_apprj4.lock) && !res.u_apprj10.change && /A G2 or higher must decide this/.test(res.u_apprj10.lock) && res.u_superj4.change && !res.u_superj4.lock, res);
      // W3b the form reached anyway: every field and Save disabled
      await as(p, 'u_appr'); await open(p, 'j4');
      await safe(p, () => cancelJobForm(jobById('j4'), true)); await W(p, 400);
      const f3 = await safe(p, () => { const f = document.querySelector('#overlays form'); const els = [...f.querySelectorAll('input, select, textarea, button')]; return { enabled: els.filter(x => !x.disabled).map(x => x.getAttribute('data-close') !== null ? 'close' : (x.name || x.textContent.trim())), save: [...f.querySelectorAll('button')].find(x => /Save changes/.test(x.textContent))?.disabled, hint: !!f.querySelector('[data-unsafelock]') }; });
      check(vn + ' W3b the cancel form reached anyway by someone below G2: every field and the Save button are disabled (only Back / close work), the hint is shown', f3.save === true && f3.hint && f3.enabled.every(x => x === 'close'), f3);
      await closeAll(p);
      // suggestion: data-unsafeg2 — the "report the hazard to your supervisor" part for technicians only
      await upd(p, 'j2', { status: 'working', canceled: null, paused: null }); await upd(p, 'j4', { canceled: null });
      const hint = async (u, jid) => { await as(p, u); await open(p, jid); await safe(p, i => cancelJobForm(jobById(i)), jid); await W(p, 300); await safe(p, () => { const f = document.querySelector('#overlays form'); let r = f.querySelector('input[name=ap][value=partial]'); if (!r){ /* R39d W1: not offered to a G3 / unlicensed person on a gas job — forced in to read the hint */ const l = document.createElement('label'); l.innerHTML = '<input type="radio" name="ap" value="partial">'; f.querySelector('input[name=ap]').closest('.field').appendChild(l); r = l.querySelector('input'); } r.checked = true; f.dispatchEvent(new Event('change')); }); const t = await safe(p, () => document.querySelector('#overlays [data-unsafeg2]')?.textContent || ''); await closeAll(p); return t; };
      // R39c owner rule: the cancel form no longer opens for a G3 / an unlicensed person on a STARTED gas job — use a gas job that is only "En route" (j5)
      await upd(p, 'j5', { status: 'en_route', technicianId: 'u_appr', supervisorId: 'u_super', supervisionType: 'direct' });
      const hT = await hint('u_appr', 'j5'); const hD = await hint('u_dispatch', 'j5');
      check(vn + ' suggestion data-unsafeg2: a G3 technician is told to report the hazard to the supervisor; an unlicensed office person (dispatcher) is not', /report the hazard to your supervisor/.test(hT) && /A G2 or higher must decide this/.test(hD) && !/supervisor/.test(hD), { hT, hD });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= (b) / W4: team-scoped notices; named supervisor; deleted team; pzTick retry; 3-day; Forward =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await useTx(p); await rules(p, { crossTeam: 'dispatchers' });
      await mkUser(p, 'u_disp2', { name: 'Lena Ortiz', role: 'dispatcher', gasLicence: 'none', tssaCertNumber: '', credentials: [] }, []);
      await mkUser(p, 'u_sup2', { name: 'Omar Lee', role: 'supervisor', gasLicence: 'G2' }, []);
      await mkUser(p, 'u_tech3', {}, []);
      await mkTeam(p, 't_b', ['u_tech1'], ['u_disp2']);          // Jordan is in t_north AND t_b
      await mkTeam(p, 't_c', ['u_tech3'], ['u_disp2']);          // Mia's team: only Lena manages it
      await safe(p, async () => { await db.doc('teams/t_elec').update({ managerIds: ['u_dispatch', 'u_sup2'] }); await loadAll(); });
      await upd(p, 'j2', { teamId: 't_north', supervisorId: null, supervisionType: null });
      // B1 two teams: the dispatcher of the technician's OTHER team gets the notice (W4 second gap)
      await as(p, 'u_tech1'); await open(p, 'j2'); await pauseUI(p, 'parts', 'Two teams.', 'safe');
      let nn = (await notifs(p)).filter(n => /^pause_j2_\w+$/.test(n.id));
      const r1 = nn.find(n => !/_sup$/.test(n.id)); const v1 = {};
      for (const u of ['u_owner', 'u_dispatch', 'u_super', 'u_disp2', 'u_sup2', 'u_acct']) { await as(p, u); v1[u] = (await sees(p, [r1 && r1.id]))[0]; }
      check(vn + ' B1 (b)/W4 the pause notice lists EVERY team of the technician (t_north + t_b): owner, both teams\' dispatchers and the t_north supervisor see it; a supervisor of another team and the accountant do not; no supervisor copy when no supervisor is named', !!r1 && ['t_north', 't_b'].every(t => r1.teamIds.includes(t)) && nn.length === 1 && v1.u_owner && v1.u_dispatch && v1.u_super && v1.u_disp2 && !v1.u_sup2 && !v1.u_acct, { ids: nn.map(n => [n.id, n.teamIds]), v1 });
      // B2 a TECHNICIAN-role named supervisor (Mia, G2): own copy pause_…_sup; the office notice has notTo
      await upd(p, 'j2', { paused: null, supervisorId: 'u_tech3', supervisionType: 'direct' });
      await as(p, 'u_tech1'); await open(p, 'j2'); await pauseUI(p, 'parts', 'Sup copy.', 'safe');
      nn = (await notifs(p)).filter(n => /^pause_j2_\w+$/.test(n.id) && !nn.some(x => x.id === n.id));
      const r2 = nn.find(n => !/_sup$/.test(n.id)), s2 = nn.find(n => /_sup$/.test(n.id));
      await as(p, 'u_tech3'); const v2 = await sees(p, [r2 && r2.id, s2 && s2.id]);
      check(vn + ' B2 (b) a technician-role named supervisor gets their own copy (fixed id pause_<job>_<time>_sup, toUser); the office notice lists them in notTo', !!r2 && !!s2 && s2.id === r2.id + '_sup' && s2.toUser === 'u_tech3' && (r2.notTo || []).includes('u_tech3') && v2[1] === true, { r2: r2 && [r2.id, r2.notTo], s2: s2 && [s2.id, s2.toUser], v2 });
      // B3 an OFFICE-role named supervisor outside the teams (Omar): sees exactly one (own copy), never filtered out (W4 regression)
      await upd(p, 'j2', { paused: null, supervisorId: 'u_sup2' });
      await as(p, 'u_tech1'); await open(p, 'j2'); await pauseUI(p, 'parts', 'Office sup.', 'safe');
      const all3 = (await notifs(p)).filter(n => /^pause_j2_\w+$/.test(n.id)); const r3 = all3.filter(n => !/_sup$/.test(n.id)).sort((a, b) => a.at < b.at ? 1 : -1)[0];
      await as(p, 'u_sup2'); const v3 = await sees(p, [r3.id, r3.id + '_sup']);
      // B3b their own copy is not here (not sent / not loaded) → they see the office notice instead (never nothing)
      const v3b = await safe(p, i => { const k = S.notifications.findIndex(n => n.id === i + '_sup'); const keep = S.notifications.splice(k, 1); const r = myNotifs().some(n => n.id === i); S.notifications.splice(k, 0, ...keep); return r; }, r3.id);
      check(vn + ' B3 (b) an office-role named supervisor outside the job\'s teams sees exactly one notice (own copy; the office one hidden by notTo); without their own copy on the page they see the office notice (team filter skipped for the named supervisor)', v3[0] === false && v3[1] === true && v3b === true, { v3, v3b });
      // B4 suggestion: a team that no longer exists → the whole office (in scope); a live team not managed → hidden
      const v4 = {}; for (const u of ['u_dispatch', 'u_super']) { await as(p, u);
        v4[u] = await safe(p, () => { S.notifications.unshift({ id: 'pause3d_j2_gone', kind: 'pause3d', toRole: 'office', jobId: 'j2', teamIds: ['t_gone'], message: 'x', at: now(), readBy: [] }, { id: 'pause3d_j2_elec', kind: 'pause3d', toRole: 'office', jobId: 'j2', teamIds: ['t_elec'], message: 'y', at: now(), readBy: [] }, { id: 'pause_j2_old', kind: 'pause', toRole: 'office', jobId: 'j2', teamId: 't_gone2', message: 'z', at: now(), readBy: [] });
          const r = ['pause3d_j2_gone', 'pause3d_j2_elec', 'pause_j2_old'].map(i => myNotifs().some(n => n.id === i)); S.notifications.splice(0, 3); return r; }); }
      check(vn + ' B4 suggestion: a notice whose teams no longer exist goes to the whole office (also an older PZ3 notice with teamId); a live team this person does not manage stays hidden', v4.u_dispatch[0] && v4.u_super[0] && v4.u_dispatch[2] && v4.u_super[2] && v4.u_dispatch[1] && !v4.u_super[1], v4);
      // B5 pzTick retries the supervisor copy (it failed at the pause)
      await upd(p, 'j2', { paused: null });
      await as(p, 'u_tech1'); await open(p, 'j2'); await safe(p, () => { window.__failId = /_sup$/; }); await clearToasts(p);
      await pauseUI(p, 'parts', 'Retry sup.', 'safe');
      const t5 = await toasts(p); const pj = await jobDoc(p, 'j2'); const nid5 = await safe(p, pp => pzNoticeId('j2', pp), pj.paused);
      const before5 = (await notifs(p)).map(n => n.id);
      await safe(p, async () => { window.__failId = null; NOTE_RETRY.clear(); await pzTick(); }); await W(p, 800);
      const after5 = (await notifs(p)).map(n => n.id);
      check(vn + ' B5 (b) the supervisor copy that failed at the pause is sent by pzTick later (retry tracked separately); the toast said the notice is tried again', before5.includes(nid5) && !before5.includes(nid5 + '_sup') && after5.includes(nid5 + '_sup') && /tried again/.test(t5), { nid5, b: before5.filter(x => /^pause_j2/.test(x)), a: after5.filter(x => /^pause_j2/.test(x)), t5 });
      // B6 the 3-day notice: teamIds + the supervisor copy
      const old = new Date(Date.now() - 4 * DAY).toISOString();
      await upd(p, 'j2', { paused: Object.assign({}, pj.paused, { at: old }) });
      await as(p, 'u_dispatch'); await safe(p, async () => { await pzTick(); }); await W(p, 800);
      const id6 = await safe(p, a => 'pause3d_j2_' + tsId(a), old); const n6 = (await notifs(p)).filter(n => n.id === id6 || n.id === id6 + '_sup');
      const r6 = n6.find(n => n.id === id6), s6 = n6.find(n => n.id === id6 + '_sup');
      await as(p, 'u_disp2'); const v6a = (await sees(p, [id6]))[0]; await as(p, 'u_sup2'); const v6b = await sees(p, [id6, id6 + '_sup']);
      check(vn + ' B6 (b) the 3-day notice is team-scoped (teamIds of the technician: Lena of t_b sees it) and the named supervisor gets their own copy (…_sup), sees exactly one', !!r6 && ['t_north', 't_b'].every(t => (r6.teamIds || []).includes(t)) && (r6.notTo || []).includes('u_sup2') && !!s6 && s6.toUser === 'u_sup2' && v6a && v6b[0] === false && v6b[1] === true, { r6: r6 && [r6.teamIds, r6.notTo], s6: !!s6, v6a, v6b });
      // B7 Forward: fixed id, kind forward, old + new teams; the OLD team's office sees it (job out of their scope now); supervisor copy
      await upd(p, 'j2', { paused: Object.assign({}, pj.paused, { at: new Date().toISOString() }) });
      await as(p, 'u_tech1'); await open(p, 'j2'); await fwdPick(p, 'u_tech3'); await clearToasts(p);
      await p.click('#overlays [data-fwdsave]'); await W(p, 1800);
      const d7 = await jobDoc(p, 'j2'); const n7 = (await notifs(p)).filter(n => /^fwd_j2_/.test(n.id)); const r7 = n7.find(n => !/_sup$/.test(n.id)), s7 = n7.find(n => /_sup$/.test(n.id));
      const v7 = {}; for (const u of ['u_owner', 'u_dispatch', 'u_super', 'u_disp2', 'u_sup2']) { await as(p, u); v7[u] = await sees(p, [r7 && r7.id, s7 && s7.id]); }
      const sc7 = await safe(p, () => jobInScope(jobById('j2'))); // as u_sup2 (named supervisor) — check old-team scope separately
      await as(p, 'u_dispatch'); const sc7d = await safe(p, () => jobInScope(jobById('j2')));
      check(vn + ' B7 (b) Forward office notice: fixed id fwd_<job>_<time>, kind "forward", teams of the old AND the new technician; the old team\'s dispatcher / supervisor still see it although the job left their scope; the new team\'s dispatcher sees it; the named supervisor sees exactly their own copy', d7.technicianId === 'u_tech3' && !!r7 && r7.kind === 'forward' && ['t_north', 't_b', 't_c'].every(t => (r7.teamIds || []).includes(t)) && !!s7 && s7.toUser === 'u_sup2' && !sc7d && v7.u_owner[0] && v7.u_dispatch[0] && v7.u_super[0] && v7.u_disp2[0] && v7.u_sup2[0] === false && v7.u_sup2[1] === true, { r7: r7 && [r7.id, r7.kind, r7.teamIds], s7: s7 && s7.id, v7, sc7, sc7d, ts: await toasts(p) });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= (a) Resume of a gas-rule job needs G2+ for owner / supervisor; Solo hint =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await as(p, 'u_tech1'); await open(p, 'j2'); await pauseUI(p, 'parts', 'Resume rule.', 'safe');
      await userUpd(p, 'u_owner', { gasLicence: 'none' });
      await as(p, 'u_owner'); await open(p, 'j2');
      const a1 = await safe(p, () => ({ btn: !!document.querySelector('#main [data-resume]'), hint: document.querySelector('#main [data-pzresnolic]')?.textContent || '', can: canResume(jobById('j2')) }));
      await clearToasts(p); await safe(p, () => resumeJob(jobById('j2'))); await W(p, 1200);
      const ta1 = await toasts(p); const da1 = await jobDoc(p, 'j2');
      check(vn + ' (a)1 an owner with no G2 on a paused gas-rule job: no Resume button, the hint "Resume needs G2 or higher"; a forced Resume is refused on the server copy ("A G2 or higher must decide this")', !a1.btn && !a1.can && /Resume needs G2 or higher/.test(a1.hint) && /A G2 or higher must decide this/.test(ta1) && !!da1.paused, { a1, ta1, p: !!da1.paused });
      await userUpd(p, 'u_owner', { gasLicence: 'G1' }); await as(p, 'u_owner'); await open(p, 'j2');
      const a2 = await safe(p, () => ({ btn: !!document.querySelector('#main [data-resume]'), hint: !!document.querySelector('#main [data-pzresnolic]') }));
      await as(p, 'u_super'); const a2s = await safe(p, () => canResume(jobById('j2')));
      // a non-gas job: an unlicensed owner may Resume
      await upd(p, 'j10', { status: 'working', paused: { at: new Date().toISOString(), by: 'Jordan Cole', byId: 'u_tech1', reason: 'parts', reasonNote: '', note: 'x', site: 'safe', tab: 'overview', handAt: null, nv: 3 } });
      await userUpd(p, 'u_owner', { gasLicence: 'none' }); await as(p, 'u_owner');
      const a3 = await safe(p, () => canResume(jobById('j10')));
      check(vn + ' (a)2 a G1 owner and a G2 supervisor may Resume the gas job (button, no hint); on a job WITHOUT gas rules an unlicensed owner may Resume', a2.btn && !a2.hint && a2s === true && a3 === true, { a2, a2s, a3 });
      await userUpd(p, 'u_owner', { gasLicence: 'G1' });
      // suggestion: the Solo hint (Solo without R27 on a gas job)
      await userUpd(p, 'u_solo', { contractorRegNumber: '' });
      await upd(p, 'j2', { paused: null, technicianId: 'u_solo', supervisorId: null });
      await as(p, 'u_solo'); await open(p, 'j2');
      const s1 = await safe(p, () => document.querySelector('#main [data-pzg3why]')?.textContent || '');
      check(vn + ' suggestion Solo hint: a Solo without R27 is told Solo gas work is not allowed (R27) — not "your supervisor … or a licensed office person"', /Solo gas work is not allowed for this account \(R27\)/.test(s1) && !/your supervisor|licensed office person/.test(s1), { s1 });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= D: Forward by a named supervisor (any team of the G3); credentials; accountant =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await rules(p, { crossTeam: 'dispatchers' });
      await mkUser(p, 'u_sup2', { name: 'Omar Lee', role: 'supervisor', gasLicence: 'G2' }, []);
      await safe(p, async () => { await db.doc('teams/t_elec').update({ managerIds: ['u_dispatch', 'u_sup2'] }); await loadAll(); });
      await mkUser(p, 'u_tech3', {}, ['t_maint']);   // outside Alex's teams and outside Omar's
      await upd(p, 'j4', { status: 'working', supervisorId: 'u_sup2', supervisionType: 'direct' });
      await as(p, 'u_sup2'); await open(p, 'j4'); await pauseUI(p, 'parts', 'Sup pauses for the G3.', 'safe');
      const d1 = await safe(p, () => { const j = jobById('j4'); const c = i => schedCheck(checkInput(j, { techId: i }), { forward: true }).blocks.filter(x => /Off-team/.test(x)).length; return { can: canForward(j), inG3team: c('u_tech1'), outside: c('u_tech3'), office: schedCheck(checkInput(j, { techId: 'u_tech1' })).blocks.filter(x => /Off-team/.test(x)).length }; });
      check(vn + ' D2 a named supervisor (office role, other team) acting for their G3 may Forward to a colleague in the G3\'s team (no Off-team); outside the G3\'s teams Off-team stays; the plain office reassign check is unchanged', d1.can && d1.inG3team === 0 && d1.outside === 1 && d1.office === 1, d1);
      // D3 credentials: only the gas certificate blocks a Forward on a gas job; first aid stays a warning; on a non-gas job neither blocks
      await mkUser(p, 'u_tech3', { credentials: [{ name: 'G2 Gas Technician', number: 'TEST-000199', expires: new Date(Date.now() + 400 * DAY).toISOString() }, { name: 'First Aid', number: 'FA-1', expires: new Date(Date.now() - 5 * DAY).toISOString() }] }, ['t_north']);
      await as(p, 'u_tech1');
      const fa = await safe(p, () => { const x = schedCheck(checkInput(jobById('j2'), { techId: 'u_tech3' }), { forward: true }); return { b: x.blocks, w: x.warns }; });
      await mkUser(p, 'u_tech3', { credentials: [{ name: 'Gas certificate', number: 'TEST-000199', expires: new Date(Date.now() - 5 * DAY).toISOString() }] }, ['t_north']);
      await as(p, 'u_tech1');
      const gc = await safe(p, () => { const x = schedCheck(checkInput(jobById('j2'), { techId: 'u_tech3' }), { forward: true }); return { b: x.blocks, w: x.warns }; });
      const gcNon = await safe(p, () => { const x = schedCheck(checkInput(jobById('j10'), { techId: 'u_tech3' }), { forward: true }); return { b: x.blocks.filter(m => /expires before/.test(m)), w: x.warns.filter(m => /expires before/.test(m)) }; });
      const gcOffice = await safe(p, () => { const x = schedCheck(checkInput(jobById('j2'), { techId: 'u_tech3' })); return x.blocks.filter(m => /expires before/.test(m)).length; });
      // PZ5 (Claude's choice P-1): until credentials have a type, an expired credential of UNKNOWN type (here "First Aid") BLOCKS a Forward on a gas job (was: warning in PZ4)
      check(vn + ' D3 Forward: an expired first-aid card (type unknown) blocks on a gas job (PZ5, P-1); an expired gas certificate (its number = the TSSA number) blocks on a gas job; on a non-gas job it is a warning; the office reassign keeps warnings as warnings', fa.b.some(m => /First Aid/.test(m)) && !fa.w.some(m => /First Aid/.test(m)) && gc.b.some(m => /Gas certificate.*expires before/.test(m)) && gcNon.b.length === 0 && gcNon.w.length === 1 && gcOffice === 0, { fa, gc, gcNon, gcOffice });
      // D5 the accountant does not see the Mark-as-lost reason
      const ev = { type: 'unsentlost', note: 'Work on Mia Grant\'s phone (not sent since x) marked as lost by Marcus Ibe', reason: 'Secret reason.', lostBy: 'Mia Grant', lostById: 'u_tech3', at: new Date().toISOString(), by: 'Marcus Ibe' };
      const seen = {}; for (const u of ['u_owner', 'u_dispatch', 'u_super', 'u_acct']) { await as(p, u); seen[u] = await safe(p, e => timelineItem(Object.assign({ kind: 'event' }, e)).textContent, ev); }
      check(vn + ' D5 the Mark-as-lost reason: owner, dispatcher, supervisor see it; the accountant does not (one office list)', ['u_owner', 'u_dispatch', 'u_super'].every(u => /Secret reason/.test(seen[u])) && !/Secret reason/.test(seen.u_acct) && /marked as lost by the office/.test(seen.u_acct), seen);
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
