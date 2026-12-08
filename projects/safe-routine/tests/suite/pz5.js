// pz5: Pause / Resume / Forward fix round PZ5 (review pz4_review.md W1–W3 + suggestions; ROADMAP "Claude's choices after review PZ4").
// Phone (390x844) + desktop (1280x800).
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
    // ======================= W1 operation id (P-3: the time of the try that worked) =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await useTx(p); await rules(p, { crossTeam: 'dispatchers' }); await mkUser(p, 'u_tech3', {}, ['t_north']);
      await upd(p, 'j2', { teamId: 't_north', supervisorId: null, supervisionType: null });
      // A1 Monday / Tuesday Resume: the supervisor's Resume fails (never committed), the technician forwards the job, the
      // supervisor re-taps Resume on the same open page → the record has the time of the second (working) try, after the hand-over
      await as(p, 'u_tech1'); await open(p, 'j2'); await pauseUI(p, 'parts', 'Mon Tue.', 'safe');
      await as(p, 'u_super'); await open(p, 'j2');
      const tMon = new Date().toISOString();
      await safe(p, () => { window.__never = 1; }); await clearToasts(p); await safe(p, () => resumeJob(jobById('j2'))); await W(p, 4000);
      const ta1 = await toasts(p); const da1 = await jobDoc(p, 'j2');
      const op1 = await safe(p, () => [...PZ_RES_OP.entries()]);
      await W(p, 1100);
      await as(p, 'u_tech1'); await open(p, 'j2'); await fwdPick(p, 'u_tech3'); await clearToasts(p); await p.click('#overlays [data-fwdsave]'); await W(p, 1800);
      const dF = await jobDoc(p, 'j2');
      await W(p, 1100);
      await as(p, 'u_super'); await open(p, 'j2'); const tTue = new Date().toISOString();
      await clearToasts(p); await safe(p, () => resumeJob(jobById('j2'))); await W(p, 1800);
      const dA = await jobDoc(p, 'j2'); const eA = (await events(p, 'j2')).filter(e => e.type === 'resumed');
      const box = await safe(p, () => { S.view.jobTab = 'overview'; const x = pauseBox(jobById('j2')); return x ? x.hasAttribute('data-lastpause') : null; });
      const op1v = Array.isArray(op1) ? op1.map(x => x[1]) : [];
      check(vn + ' A1 Monday/Tuesday Resume: the first Resume failed (nothing saved); after the Forward the re-tap saves the time of the try that WORKED (after the hand-over, not the first try) and the same op id; one "resumed" line with the fixed id resumed_<op>; the "Resumed" box shows',
        !!da1.paused && /Couldn|not|Not/.test(ta1) && !!dF.forwarded && dA.paused === null && !!dA.lastPause && dA.lastPause.resumedAt > dF.forwarded.at && dA.lastPause.resumedAt >= tTue && dA.lastPause.resumedAt > tMon && op1v.includes(dA.lastPause.resumeOp) && (Array.isArray(op1) ? op1 : [null]).every(x => x[0].startsWith('u_super|')) && eA.length === 1 && eA[0].id === 'resumed_' + dA.lastPause.resumeOp && eA[0].eventAt === dA.lastPause.resumedAt && box === true && (await safe(p, () => PZ_RES_OP.size)) === 0,
        { ta1, lp: dA.lastPause, fAt: dF.forwarded && dF.forwarded.at, tTue, op1, e: eA.map(e => [e.id, e.eventAt]), box });
      // A2 shared phone: user A's failed Resume keeps A's op; user B's Resume on the same page never takes it over
      await upd(p, 'j2', { technicianId: 'u_tech1', forwarded: null });
      await as(p, 'u_tech1'); await open(p, 'j2'); await pauseUI(p, 'parts', 'Shared phone.', 'safe');
      await as(p, 'u_super'); await open(p, 'j2'); await safe(p, () => { window.__never = 1; }); await safe(p, () => resumeJob(jobById('j2'))); await W(p, 4000);
      const opA = await safe(p, () => [...PZ_RES_OP.entries()]);
      await W(p, 1100);
      await as(p, 'u_owner'); await open(p, 'j2'); const tB = new Date().toISOString(); await clearToasts(p); await safe(p, () => resumeJob(jobById('j2'))); await W(p, 1800);
      const dB = await jobDoc(p, 'j2');
      const fo = await safe(p, () => { const f = {}; S.userId = 'u_super'; const a1 = pzFormOp(f), a2 = pzFormOp(f); S.userId = 'u_owner'; const b1 = pzFormOp(f); S.userId = 'u_super'; const a3 = pzFormOp(f); setUser('u_owner', true); return { a1, a2, b1, a3 }; });
      check(vn + ' A2 shared phone: user B (owner) resumes after user A\'s failed Resume → B\'s own op id and B\'s own fresh time (A\'s op key has A\'s user id); a form\'s op id is per user (B never takes over A\'s, A gets a new one after B)',
        dB.paused === null && dB.lastPause.resumedById === 'u_owner' && Array.isArray(opA) && opA.length === 1 && opA[0][0].startsWith('u_super|') && dB.lastPause.resumeOp !== opA[0][1] && dB.lastPause.resumedAt >= tB && fo.a1 === fo.a2 && fo.b1 !== fo.a1 && fo.a3 !== fo.a1 && fo.a3 !== fo.b1,
        { opA, lp: dB.lastPause, fo });
      // A3 Pause: the first try never committed; the re-tap later saves a FRESH time (not the first try's), with the op id
      await as(p, 'u_tech1'); await open(p, 'j2'); await p.click('[data-pause]'); await W(p, 300);
      await p.check('#overlays input[name=pr][value=parts]'); await p.fill('#overlays textarea[name=pn]', 'Fresh time.'); await p.check('#overlays input[name=ps][value=safe]');
      const t3 = new Date().toISOString(); await safe(p, () => { window.__never = 1; }); await clearToasts(p); await p.click('#overlays [data-pzsave]'); await W(p, 4000);
      const d3a = await jobDoc(p, 'j2'); const fo3 = await formOpen(p, 'form.pzform');
      await W(p, 1200); const t3b = new Date().toISOString(); await clearToasts(p); await p.click('#overlays [data-pzsave]'); await W(p, 1800);
      const d3 = await jobDoc(p, 'j2'); const e3 = (await events(p, 'j2')).filter(e => e.type === 'paused' && /Fresh time/.test(e.note));
      check(vn + ' A3 Pause: first try failed (nothing saved, form open); the re-tap saves a fresh time (the try that worked), the op id, ONE "paused" line with fixed id paused_<op>',
        !d3a.paused && fo3 && !!d3.paused && d3.paused.at >= t3b && d3.paused.at > t3 && /^op_/.test(d3.paused.op || '') && e3.length === 1 && e3[0].id === 'paused_' + d3.paused.op && e3[0].eventAt === d3.paused.at && !(await formOpen(p, 'form.pzform')),
        { a: d3.paused && d3.paused.at, t3b, op: d3.paused && d3.paused.op, e: e3.map(e => [e.id, e.eventAt]) });
      // A4 Pause: first try committed but "result unknown"; the re-tap (later) finds it by the op id → the time of the try that worked (the first)
      await upd(p, 'j2', { paused: null }); await open(p, 'j2'); await p.click('[data-pause]'); await W(p, 300);
      await p.check('#overlays input[name=pr][value=parts]'); await p.fill('#overlays textarea[name=pn]', 'Late commit.'); await p.check('#overlays input[name=ps][value=safe]');
      await safe(p, () => { window.__late = 1; window.__cc = createCheck; createCheck = async () => ({ state: 'unknown' }); });
      await clearToasts(p); await p.click('#overlays [data-pzsave]'); await W(p, 4000);
      const t4a = await toasts(p); const d4a = await jobDoc(p, 'j2');
      await safe(p, () => { createCheck = window.__cc; }); await W(p, 1100); await clearToasts(p); await p.click('#overlays [data-pzsave]'); await W(p, 1800);
      const d4 = await jobDoc(p, 'j2'); const e4 = (await events(p, 'j2')).filter(e => e.type === 'paused' && /Late commit/.test(e.note));
      check(vn + ' A4 Pause re-tap after "result unknown" (it had committed): found by the op id → success, the saved time is the committed try\'s, one line (fixed id), no "already paused"',
        /result unknown/.test(t4a) && !!d4a.paused && d4.paused.at === d4a.paused.at && d4.paused.op === d4a.paused.op && e4.length === 1 && e4[0].id === 'paused_' + d4.paused.op && e4[0].eventAt === d4.paused.at && !/already paused/.test(await toasts(p)) && !(await formOpen(p, 'form.pzform')),
        { t4a, a: [d4a.paused && d4a.paused.at, d4.paused && d4.paused.at], e: e4.length, t: await toasts(p) });
      // A5 Forward: the first try never committed; the re-tap saves a fresh time with the op id; the notice id uses it
      await open(p, 'j2'); await fwdPick(p, 'u_tech3'); const t5 = new Date().toISOString();
      await safe(p, () => { window.__never = 1; }); await clearToasts(p); await p.click('#overlays [data-fwdsave]'); await W(p, 4500);
      const d5a = await jobDoc(p, 'j2'); await W(p, 1100); const t5b = new Date().toISOString();
      await clearToasts(p); await p.click('#overlays [data-fwdsave]'); await W(p, 2000);
      const d5 = await jobDoc(p, 'j2'); const n5 = await safe(p, a => 'fwd_j2_' + tsId(a), d5.forwarded && d5.forwarded.at); const nn5 = (await notifs(p)).filter(n => n.id === n5);
      check(vn + ' A5 Forward: first try failed (still Jordan\'s); the re-tap saves a fresh time (forwarded.at and handAt) and the op id; the office notice id uses that time',
        d5a.technicianId === 'u_tech1' && d5.technicianId === 'u_tech3' && d5.forwarded.at >= t5b && d5.forwarded.at > t5 && /^op_/.test(d5.forwarded.op || '') && d5.paused.handAt === d5.forwarded.at && nn5.length === 1,
        { f: d5.forwarded, h: d5.paused && d5.paused.handAt, n5, nn: nn5.length });
      // A6 Forward re-tap after "result unknown" (committed) → found by op id: the committed time, one line, one notice
      await upd(p, 'j2', { technicianId: 'u_tech1', forwarded: null });
      await as(p, 'u_tech1'); await open(p, 'j2'); await fwdPick(p, 'u_tech3');
      await safe(p, () => { window.__late = 1; window.__cc = createCheck; createCheck = async () => ({ state: 'unknown' }); });
      await clearToasts(p); await p.click('#overlays [data-fwdsave]'); await W(p, 4500); const t6a = await toasts(p); const d6a = await jobDoc(p, 'j2');
      await safe(p, () => { createCheck = window.__cc; }); await W(p, 1100); const ev6b = (await events(p, 'j2')).filter(e => e.type === 'forwarded').length;
      await clearToasts(p); await p.click('#overlays [data-fwdsave]'); await W(p, 2000);
      const d6 = await jobDoc(p, 'j2'); const ev6 = (await events(p, 'j2')).filter(e => e.type === 'forwarded').length;
      const nid6 = await safe(p, a => 'fwd_j2_' + tsId(a), d6.forwarded.at); const nn6 = (await notifs(p)).filter(n => n.id === nid6);
      check(vn + ' A6 Forward re-tap after "result unknown" (it had committed): found by the op id → success with the committed time; one new "forwarded" line; one office notice',
        /result unknown/.test(t6a) && d6a.technicianId === 'u_tech3' && d6.forwarded.at === d6a.forwarded.at && d6.forwarded.op === d6a.forwarded.op && ev6 === ev6b + 1 && nn6.length === 1 && !/already/.test(await toasts(p)),
        { t6a, a: [d6a.forwarded && d6a.forwarded.at, d6.forwarded.at], ev6b, ev6, nn6: nn6.length, t: await toasts(p) });
      await closeAll(p);
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= W2 re-tap after the office resumed; suggestion: pzTick writes a missing "resumed" line =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await useTx(p); await upd(p, 'j2', { teamId: 't_north', supervisorId: null, supervisionType: null });
      await as(p, 'u_tech1'); await open(p, 'j2'); await p.click('[data-pause]'); await W(p, 300);
      await p.check('#overlays input[name=pr][value=parts]'); await p.fill('#overlays textarea[name=pn]', 'Retap resumed.'); await p.check('#overlays input[name=ps][value=safe]');
      await safe(p, () => { window.__late = 1; window.__cc = createCheck; createCheck = async () => ({ state: 'unknown' }); });
      await clearToasts(p); await p.click('#overlays [data-pzsave]'); await W(p, 4000);
      const t1a = await toasts(p); const d1a = await jobDoc(p, 'j2');
      await safe(p, () => { createCheck = window.__cc; });
      // the office resumes it on another device (direct write: the form on this phone stays open)
      await safe(p, async pp => { await db.doc('jobs/j2').update({ paused: null, lastPause: Object.assign({}, pp, { resumedAt: new Date().toISOString(), resumedBy: 'Priya Nandan', resumedById: 'u_super', resumeOp: 'op_office1' }) }); }, d1a.paused);
      await W(p, 600); const fo1 = await formOpen(p, 'form.pzform');
      await clearToasts(p); await p.click('#overlays [data-pzsave]'); await W(p, 1800);
      const t1 = await toasts(p); const d1 = await jobDoc(p, 'j2'); const e1 = (await events(p, 'j2')).filter(e => e.type === 'paused' && /Retap resumed/.test(e.note));
      check(vn + ' B1 re-tap Pause after its first try landed ("result unknown") and the office resumed it → refused "Your pause arrived earlier and was resumed by Priya Nandan — nothing was changed"; the job is NOT paused again; the missing "paused" line is written (fixed id paused_<op>, the pause time)',
        /result unknown/.test(t1a) && fo1 && /Your pause arrived earlier and was resumed by Priya Nandan — nothing was changed/.test(t1) && !d1.paused && d1.lastPause.resumeOp === 'op_office1' && e1.length === 1 && e1[0].id === 'paused_' + d1a.paused.op && e1[0].eventAt === d1a.paused.at,
        { t1a, t1, p: !!d1.paused, e: e1.map(e => [e.id, e.eventAt]), op: d1a.paused && d1a.paused.op });
      await clearToasts(p); await p.click('#overlays [data-pzsave]'); await W(p, 1500);
      const e1b = (await events(p, 'j2')).filter(e => e.type === 'paused' && /Retap resumed/.test(e.note)); const d1b = await jobDoc(p, 'j2');
      check(vn + ' B2 a second re-tap: refused again, still ONE "paused" line (fixed id), still not paused', e1b.length === 1 && !d1b.paused && /arrived earlier/.test(await toasts(p)), { e: e1b.length });
      await closeAll(p);
      // B3 (suggestion) a Resume whose answer was lost and committed later: the live update removed the button (no re-tap) → pzTick writes the line
      await as(p, 'u_tech1'); await open(p, 'j2'); await pauseUI(p, 'parts', 'Tick line.', 'safe');
      await as(p, 'u_super'); await open(p, 'j2');
      await safe(p, () => { window.__late = 1; window.__cc = createCheck; createCheck = async () => ({ state: 'unknown' }); });
      await clearToasts(p); await safe(p, () => resumeJob(jobById('j2'))); await W(p, 4000);
      await safe(p, async () => { createCheck = window.__cc; await loadAll(); render(); }); await W(p, 400);
      const d3 = await jobDoc(p, 'j2'); const btn3 = await safe(p, () => !!document.querySelector('#main [data-resume]'));
      const before3 = (await events(p, 'j2')).filter(e => e.type === 'resumed').length;
      await safe(p, async () => { await pzTick(); }); await W(p, 600); await safe(p, async () => { await pzTick(); }); await W(p, 400);
      const e3 = (await events(p, 'j2')).filter(e => e.type === 'resumed');
      // another person's resume (not mine) never gets a line from this phone
      await as(p, 'u_dispatch'); await safe(p, async () => { await pzTick(); }); await W(p, 300);
      const e3b = (await events(p, 'j2')).filter(e => e.type === 'resumed');
      check(vn + ' B3 (suggestion) a Resume committed after "result unknown" (button gone after the update, no re-tap): pzTick writes the missing "resumed" line with fixed id resumed_<op>, once (second tick: still one); another person\'s device does not write it',
        d3.paused === null && !!d3.lastPause.resumeOp && !btn3 && before3 === 0 && e3.length === 1 && e3[0].id === 'resumed_' + d3.lastPause.resumeOp && e3[0].eventAt === d3.lastPause.resumedAt && e3[0].byId === 'u_super' && e3b.length === 1,
        { lp: d3.lastPause, btn3, before3, e3: e3.map(e => [e.id, e.byId]), e3b: e3b.length });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= W3 credentials (P-1: unknown type blocks on a gas job) =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await rules(p, { crossTeam: 'dispatchers' });
      const exp = new Date(Date.now() - 5 * DAY).toISOString(), ok = new Date(Date.now() + 400 * DAY).toISOString();
      const run = async (creds) => { await mkUser(p, 'u_tech3', { credentials: [{ name: 'G2 Gas Technician', number: 'TEST-000199', expires: ok }].concat(creds) }, ['t_north']); await as(p, 'u_tech1');
        return safe(p, () => { const f = i => { const x = schedCheck(checkInput(jobById(i), { techId: 'u_tech3' }), { forward: true }); return { b: x.blocks.filter(m => /expires before/.test(m)), w: x.warns.filter(m => /expires before/.test(m)) }; };
          return { gas: f('j2'), non: f('j10'), office: schedCheck(checkInput(jobById('j2'), { techId: 'u_tech3' })).blocks.filter(m => /expires before/.test(m)).length }; }); };
      const r1 = await run([{ name: 'TSSA certificate', number: 'X-1', expires: exp }]);
      const r2 = await run([{ name: 'GT2', number: 'Q9', expires: exp }]);
      const r3 = await run([{ name: 'Certificate', number: 'test 000 199', expires: exp }]);
      const r3b = await run([{ name: 'Card', number: 'TEST-000-199', expires: exp }]);
      const r4 = await run([{ name: "Driver's licence G2", number: 'D1234-56789', expires: exp }]);
      check(vn + ' C1 expired "TSSA certificate" blocks a Forward on a gas job', r1.gas.b.some(m => /TSSA certificate/.test(m)) && r1.non.b.length === 0 && r1.non.w.length === 1 && r1.office === 0, r1);
      check(vn + ' C2 expired "GT2" (type unknown) blocks a Forward on a gas job (P-1, safe side); a warning on a non-gas job', r2.gas.b.some(m => /GT2/.test(m)) && r2.non.b.length === 0 && r2.non.w.length === 1 && r2.office === 0, r2);
      const k3 = await safe(p, () => [credKind({ tssaCertNumber: 'TEST-000199' }, { name: 'Card', number: 'test 000-199' }), credKind({ tssaCertNumber: 'TEST 000 199' }, { name: 'Card', number: 'TEST000199' }), credKind({ tssaCertNumber: 'TEST-000199' }, { name: 'Card', number: 'TEST-000198' })]);
      check(vn + ' C3 the TSSA number typed with spaces / dashes / lower case is matched → gas certificate (blocks on a gas job); another number is not matched (type unknown)', r3.gas.b.some(m => /Certificate/.test(m)) && r3b.gas.b.some(m => /Card/.test(m)) && JSON.stringify(k3) === '["credgas","credgas","credunk"]', { r3, r3b, k3 });
      check(vn + ' C4 expired "Driver\'s licence G2" is ignored as a gas credential: only a warning on a gas job Forward', r4.gas.b.length === 0 && r4.gas.w.some(m => /Driver/.test(m)), r4);
      const k = await safe(p, () => { const u = { tssaCertNumber: 'TEST-000199' }; return [credKind(u, { name: 'Gas certificate' }), credKind(u, { name: 'tssa card' }), credKind(u, { name: 'G3' }), credKind(u, { name: 'GT2' }), credKind(u, { name: 'First aid' }), credKind(u, { name: "Driver's licence G2" }), credKind(u, { name: 'Driver', number: 'TEST 000199' }), credKind({ tssaCertNumber: '' }, { name: 'X', number: '' }), credKind(u, { name: 'Gasket course' })]; });
      check(vn + ' C5 credKind: gas / TSSA / G1–G3 names and the TSSA number → credgas; "driver" → cred (not gas) unless the number is the TSSA number; others (incl. "Gasket course") → credunk; an empty TSSA number never matches an empty number', JSON.stringify(k) === JSON.stringify(['credgas', 'credgas', 'credgas', 'credunk', 'credunk', 'cred', 'credgas', 'credunk', 'credunk']), k);
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= Suggestions: Forward _sup (active only, not `to`); nv upgrade; unassigned = whole office =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await useTx(p); await rules(p, { crossTeam: 'dispatchers' });
      await mkUser(p, 'u_sup2', { name: 'Omar Lee', role: 'supervisor', gasLicence: 'G2' }, []);
      await mkUser(p, 'u_disp2', { name: 'Lena Ortiz', role: 'dispatcher', gasLicence: 'none', tssaCertNumber: '', credentials: [] }, []);
      await mkUser(p, 'u_tech3', {}, ['t_north']);
      await mkTeam(p, 't_c', ['u_handy'], ['u_disp2']);
      // S1 Forward supervisor copy: an active named supervisor gets it; the supervisor who IS the new technician does not;
      // an inactive one: pzSupOf gives none (a Forward with an inactive named supervisor is refused by schedCheck anyway)
      await upd(p, 'j2', { teamId: 't_north', supervisorId: 'u_sup2', supervisionType: 'general' });
      await as(p, 'u_tech1'); await open(p, 'j2'); await pauseUI(p, 'parts', 'Sup copy.', 'safe');
      await as(p, 'u_tech1'); await open(p, 'j2'); await fwdPick(p, 'u_tech3'); await clearToasts(p); await p.click('#overlays [data-fwdsave]'); await W(p, 1800);
      const d1 = await jobDoc(p, 'j2'); const n1 = (await notifs(p)).filter(n => /^fwd_j2_/.test(n.id));
      await userUpd(p, 'u_sup2', { active: false }); await as(p, 'u_tech1');
      const inact = await safe(p, () => ({ s: pzSupOf({ supervisorId: 'u_sup2' }, 'u_tech1'), blk: schedCheck(checkInput(Object.assign({}, jobById('j2'), { supervisorId: 'u_sup2', supervisionType: 'general' }), { techId: 'u_tech1' }), { forward: true }).blocks.some(m => /Supervisor needed/.test(m)) }));
      await userUpd(p, 'u_sup2', { active: true });
      // (Forwarding TO the named supervisor is refused by schedCheck: "can't be their own supervisor" — not reachable here.)
      check(vn + ' S1 Forward supervisor copy: an active named supervisor gets their copy (…_sup); an inactive supervisor: pzSupOf gives none (and such a Forward is refused anyway by "Supervisor needed")',
        d1.technicianId === 'u_tech3' && n1.length === 2 && n1.some(n => /_sup$/.test(n.id) && n.toUser === 'u_sup2') && inact.s === null && inact.blk === true, { n1: n1.map(n => n.id), inact });
      // S2 upgrade: a PZ3 pause (nv 3) gets its late office notice from pzTick but NO …_sup copy; a PZ5 pause (nv 4) gets both
      const mkP = (nv, at) => ({ at, by: 'Jordan Cole', byId: 'u_tech1', reason: 'parts', reasonNote: '', note: 'old', site: 'safe', tab: 'overview', handAt: null, nv });
      const at3 = new Date(Date.now() - 3600e3).toISOString(), at4 = new Date(Date.now() - 1800e3).toISOString();
      await upd(p, 'j2', { technicianId: 'u_tech1', forwarded: null, supervisorId: 'u_sup2', supervisionType: 'general', paused: mkP(3, at3) });
      await upd(p, 'j4', { technicianId: 'u_tech1', status: 'working', supervisorId: 'u_sup2', supervisionType: 'general', paused: mkP(4, at4), teamId: 't_north' });
      await as(p, 'u_tech1'); await safe(p, async () => { NOTE_RETRY.clear(); await pzTick(); }); await W(p, 800);
      const id3 = await safe(p, a => pzNoticeId('j2', { at: a }), at3), id4 = await safe(p, a => pzNoticeId('j4', { at: a }), at4);
      const all2 = (await notifs(p)).map(n => n.id);
      check(vn + ' S2 upgrade (PZ_NOTE_V 4): an older pause (nv 3) gets its late office notice but no supervisor copy; a new pause (nv 4) gets both', all2.includes(id3) && !all2.includes(id3 + '_sup') && all2.includes(id4) && all2.includes(id4 + '_sup') && (await safe(p, () => PZ_NOTE_V)) === 4, { id3, id4, got: all2.filter(x => /^pause_j[24]_/.test(x)) });
      // S2b the 3-day notice: no supervisor copy for nv 3
      const old = new Date(Date.now() - 4 * DAY).toISOString();
      await upd(p, 'j2', { paused: mkP(3, old) }); await upd(p, 'j4', { paused: null });
      await as(p, 'u_dispatch'); await safe(p, async () => { await pzTick(); }); await W(p, 800);
      const id5 = await safe(p, a => 'pause3d_j2_' + tsId(a), old); const all3 = (await notifs(p)).map(n => n.id);
      // R39 round (review PZ5 S5): the 3-day notice now gives the named supervisor their copy for older (nv 3) pauses too
      check(vn + ' S2b the 3-day notice of an older pause (nv 3): office notice AND the supervisor copy (S5, R39 round)', all3.includes(id5) && all3.includes(id5 + '_sup'), { id5, got: all3.filter(x => /^pause3d_j2/.test(x)) });
      // S3 an unassigned paused job, company rule "unassigned = whole office" → the 3-day notice has no team (whole office)
      await upd(p, 'j2', { paused: null, supervisorId: null, supervisionType: null });
      const old2 = new Date(Date.now() - 5 * DAY).toISOString();
      await upd(p, 'j10', { technicianId: null, teamId: 't_north', status: 'working', supervisorId: null, paused: mkP(4, old2) });
      await rules(p, { unassigned: 'office' });
      await as(p, 'u_dispatch'); const tm = await safe(p, () => pzJobTeams(jobById('j10')));
      await safe(p, async () => { await pzTick(); }); await W(p, 800);
      const id6 = await safe(p, a => 'pause3d_j10_' + tsId(a), old2); const n6 = (await notifs(p)).find(n => n.id === id6);
      await as(p, 'u_disp2'); const v6 = (await sees(p, [id6]))[0];
      await rules(p, { unassigned: 'team' }); await as(p, 'u_dispatch'); const tm2 = await safe(p, () => pzJobTeams(jobById('j10')));
      check(vn + ' S3 unassigned paused job + rule "unassigned = whole office": the 3-day notice has no team limit (Lena, dispatcher of another team, sees it); with rule "team" it stays the job\'s team',
        Array.isArray(tm) && tm.length === 0 && !!n6 && !(n6.teamIds || []).length && v6 === true && JSON.stringify(tm2) === '["t_north"]', { tm, n6: n6 && [n6.id, n6.teamIds, n6.teamId], v6, tm2 });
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
