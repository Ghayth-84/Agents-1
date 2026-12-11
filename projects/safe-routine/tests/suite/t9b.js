// t9b = t9 adjusted for round 1h (W1 wait between retries -> NOTE_RETRY.clear() stands for 'time passed / page reloaded'; W3 names every unread job).
// Round 1g fix tests (W1-W6 + suggestions). Helpers copied from t8.js.
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info).slice(0, 700) : '')); };
const toasts = p => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(t => (t.classList.contains('bad') ? '[bad] ' : '[ok] ') + t.textContent.trim()));
const clearToasts = p => p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
const wipe = p => p.evaluate(async () => { draftFlushAll(); await new Promise(r => setTimeout(r, 50)); while (document.querySelector('#overlays').children.length) closeOverlay(); const a = await idb(); for (const k of await a.keys('drafts', '')) await a.del('drafts', k); await draftsRefresh();
  for (let i = localStorage.length - 1; i >= 0; i--){ const k = localStorage.key(i); if (k && (k.startsWith('sr_rtdraft_') || k.startsWith('sr_hzdraft_'))) localStorage.removeItem(k); } });
const hook = p => p.evaluate(() => {
  if (window.__origDoc) return; window.__origDoc = MemDB.prototype.doc;
  MemDB.prototype.doc = function(path){ const d = window.__origDoc.call(this, path);
    if (window.__getFailRe && window.__getFailRe.test(path)){ d.get = () => Promise.reject(new Error('unavailable (test)')); }
    return d; }; });
const getFail = (p, re) => p.evaluate(re => { window.__getFailRe = re ? new RegExp(re) : null; }, re);
const saveRT = async page => { if (await page.isVisible('#overlays [data-review]')){ await page.click('#overlays [data-review]'); await W(page, 300); } await page.click('#overlays [data-mfc]:not([hidden]) button:visible >> text=/Save as incomplete|I confirm/'); };
const notes = (p, re) => p.evaluate(async re => (await db.collection('notifications').get()).docs.map(d => d.data()).filter(m => new RegExp(re).test(m.message || '')), re);
const events = (p, jid, re) => p.evaluate(async ([jid, re]) => (await db.collection('jobs/' + jid + '/events').get()).docs.map(d => d.data().note || '').filter(n => new RegExp(re).test(n)), [jid, re]);
const rep = (p, id) => p.evaluate(async id => (await db.doc('hzreports/' + id).get()).data(), id);
const tag = (p, id) => p.evaluate(async id => (await db.doc('hazards/' + id).get()).data(), id);
const seedRep = (p, id, extra) => p.evaluate(async ([id, extra]) => {
  const base = { jobId: 'j2', equipmentId: 'e4', customerId: 'c4', siteAddress: jobById('j2').siteAddress, immediate: false, attachments: [], status: 'open', by: 'Alex Kim', byId: 'u_appr', byLic: 'G3', supervisorId: null, notifiedIds: [], notifiedRoles: ['managers'] };
  const r = Object.assign(base, extra); await db.doc('hzreports/' + id).set(r);
  const i = S.hzreports.findIndex(x => x.id === id); if (i >= 0) S.hzreports[i] = Object.assign({ id }, r); else S.hzreports.push(Object.assign({ id }, r)); }, [id, extra]);
const ago = s => new Date(Date.now() - s * 1000).toISOString();
const seedTag = (p, id, extra) => p.evaluate(async ([id, extra]) => { const rec = Object.assign({ rtv: 2, jobId: 'j2', customerId: 'c4', siteAddress: jobById('j2').siteAddress, equipmentId: 'e4', hazardLevel: 'not_immediate', tagOutcome: 'attached', description: 'Seed tag ' + id, status: 'open', by: 'Jordan Cole', byId: 'u_tech1', at: now(), createdAt: now(), attachments: [], history: [], shutoff: {} }, extra || {});
  await db.doc('hazards/' + id).set(rec); const i = S.hazards.findIndex(x => x.id === id); if (i >= 0) S.hazards[i] = Object.assign({ id }, rec); else S.hazards.push(Object.assign({ id }, rec)); }, [id, extra]);
const seedJob = (p, id, ref, extra) => p.evaluate(async ([id, ref, extra]) => {
  const j = Object.assign({}, jobById('j2'), { refNumber: ref, status: 'assigned' }, extra); delete j.id;
  await db.doc('jobs/' + id).set(j); const i = S.jobs.findIndex(x => x.id === id); const loc = Object.assign({ id }, j); if (i >= 0) S.jobs[i] = loc; else S.jobs.push(loc); S.jobSub[id] = S.jobSub[id] || emptySub(); }, [id, ref, extra]);
const jobDoc = (p, id) => p.evaluate(async id => (await db.doc('jobs/' + id).get()).data(), id);
// extra hooks: per-path set/get behaviour
const hook2 = p => p.evaluate(() => {
  if (window.__origDoc2) return; window.__origDoc2 = MemDB.prototype.doc;
  MemDB.prototype.doc = function(path){ const d = window.__origDoc2.call(this, path);
    const B = window.__beh || {};
    for (const [re, b] of Object.entries(B)){ if (!new RegExp(re).test(path)) continue;
      if (b.setFail){ d.set = () => Promise.reject(Object.assign(new Error(b.setFail), b.setFailCode ? { code: b.setFailCode } : {})); } // r2e: optional real code
      if (b.setDelay){ const o = d.set; d.set = data => new Promise((res, rej) => setTimeout(() => o(data).then(res, rej), b.setDelay)); }
      if (b.getHang){ d.get = () => new Promise(() => {}); }
    }
    return d; }; });
const beh = (p, B) => p.evaluate(B => { window.__beh = B || {}; }, B);
const notesById = (p, id) => p.evaluate(async id => (await db.collection('notifications').get()).docs.filter(d => d.id === id).length, id);

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const { page, log } = await h.open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await hook(page); await hook2(page);
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);
    const P = vn[0];

    // ---------- 1. W1/W2/W3: kept-IMMEDIATE notice fails -> honest toast, no timeline yet; later sync creates it exactly once (fixed id) ----------
    await seedRep(page, P + 'hzr_a1', { description: 'G1 A IMMEDIATE', at: ago(300), immediate: true });
    await seedRep(page, P + 'hzr_b1', { description: 'G1 B', at: ago(100), followUpOf: P + 'hzr_a1' });
    await beh(page, { ['^notifications/immkept_']: { setFail: 'Missing or insufficient permissions (test)', setFailCode: 'permission-denied' } }); // r2e W1: a real refusal needs the code
    await page.evaluate(id => redTagPage(jobById('j2'), null, null, S.hzreports.find(r => r.id === id)), P + 'hzr_b1'); await W(page, 600);
    // S4: the warning shows for a non-immediate level and hides for immediate
    const w0 = await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); const w = f.querySelector('[data-hzrimmwarn]'); if (!w) return null;
      const a = w.hidden; f.level.value = 'immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true })); const bI = w.hidden; f.level.value = 'not_immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true })); return { a, bI, c: w.hidden, txt: w.textContent }; });
    check(vn + ' 1s S4 red tag page from B: IMMEDIATE-older-report warning shown when not immediate, hidden when immediate', w0 && w0.a === false && w0.bI === true && w0.c === false && new RegExp(`Report ${P}hzr_a1 in this chain is marked IMMEDIATE`).test(w0.txt), w0);
    await clearToasts(page); await saveRT(page); await W(page, 2500);
    const nid1 = 'immkept_' + P + 'hzr_a1_' + P + 'hzr_b1'; /* round 2a (D10): one id per cause */
    const t1 = await toasts(page), e1a = await events(page, 'j2', `IMMEDIATE hazard report ${P}hzr_a1 left OPEN`);
    check(vn + ' 1a notice refused: none sent, toast "server refused the managers\' notice … call them now" (round 1i: not "will be retried", not "were told"), A open, no timeline yet',
      (await notesById(page, nid1)) === 0 && t1.some(t => /server refused the managers' notice — it can't be sent from here; call them now/.test(t)) && !t1.some(t => /will be retried/.test(t)) && !t1.some(t => /The managers were told/.test(t)) && (await rep(page, P + 'hzr_a1')).status === 'open' && e1a.length === 0, { t1, e1a });
    await beh(page, null);
    await page.evaluate(() => { NOTE_RETRY.clear(); return hzRelinkPending(); }); await W(page, 800); // refused: stopped on this page; NOTE_RETRY.clear() = page reloaded
    const n1b = await notesById(page, nid1), e1b = await events(page, 'j2', `IMMEDIATE hazard report ${P}hzr_a1 left OPEN`);
    await page.evaluate(() => { NOTE_OK.clear(); HZ_RECHECK.clear(); return hzRelinkPending(); }); await W(page, 800);
    await page.evaluate(() => { NOTE_OK.clear(); HZ_RECHECK.clear(); return hzRelinkPending(); }); await W(page, 800);
    const n1c = await notesById(page, nid1), m1 = await notes(page, `^IMMEDIATE hazard report ${P}hzr_a1 `), e1c = await events(page, 'j2', `IMMEDIATE hazard report ${P}hzr_a1 left OPEN`);
    check(vn + ' 1b next sync creates notifications/' + nid1 + ' once; 2 more syncs (fresh page state) add nothing; timeline once', n1b === 1 && n1c === 1 && m1.length === 1 && m1[0].toRole === 'managers' && e1b.length === 1 && e1c.length === 1 && (await rep(page, P + 'hzr_a1')).status === 'open', { n1b, n1c, m1: m1.length, e1b: e1b.length, e1c: e1c.length });
    await wipe(page);

    // ---------- 2. W1/W2: late-update notice — create times out, write lands later -> exactly one notice ----------
    await seedRep(page, P + 'hzr_a2', { description: 'G2 handled A', at: ago(300), status: 'tagged', hazardId: 'hz_x2', taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: ago(200) });
    await seedRep(page, P + 'hzr_b2', { description: 'G2 late update B', at: ago(100), followUpOf: P + 'hzr_a2' });
    const nid2 = 'lateupd_' + P + 'hzr_b2';
    await beh(page, { ['^notifications/lateupd_']: { setDelay: 2600 } });
    const r2a = await page.evaluate(() => { HZ_RECHECK.clear(); return hzRelinkPending(); });
    const s2a = await page.evaluate(n => NOTE_OK.has(n), nid2), n2a = await notesById(page, nid2);
    await W(page, 1800); await beh(page, null);
    const n2b = await notesById(page, nid2);
    await page.evaluate(() => { NOTE_RETRY.clear(); return hzRelinkPending(); }); await W(page, 600);
    await page.evaluate(() => { NOTE_OK.clear(); return hzRelinkPending(); }); await W(page, 600);
    const n2c = await notesById(page, nid2), m2 = await notes(page, `^Update to an already handled hazard report.*report ${P}hzr_b2`), e2 = await events(page, 'j2', `Update to an already handled hazard report \\(report ${P}hzr_b2\\)`), b2 = await rep(page, P + 'hzr_b2');
    check(vn + ' 2 create timed out (not confirmed: ' + s2a + ', on server then: ' + n2a + '), landed later (' + n2b + '), next syncs find it: ONE notice, timeline once, B open, flag (info) set',
      !s2a && n2a === 0 && n2b === 1 && n2c === 1 && m2.length === 1 && e2.length === 1 && b2.status === 'open' && !!b2.handledChainToldAt, { r2a, s2a, n2a, n2b, n2c, m2: m2.length, e2: e2.length, flag: b2.handledChainToldAt });
    await wipe(page);

    // ---------- 3. W3 not-a-hazard path: toast honest when the notice can't be confirmed ----------
    await seedRep(page, P + 'hzr_a3', { description: 'G3 A IMMEDIATE', at: ago(300), immediate: true });
    await seedRep(page, P + 'hzr_b3', { description: 'G3 B', at: ago(100), followUpOf: P + 'hzr_a3' });
    await beh(page, { ['^notifications/immkept_']: { getHang: true } }); // existence check never answers -> result unknown
    await page.evaluate(() => openJob('j2', 'safety')); await W(page, 400);
    await page.evaluate(id => hzCloseForm(S.hzreports.find(r => r.id === id), jobById('j2')), P + 'hzr_b3'); await W(page, 300);
    await clearToasts(page);
    await page.fill('#overlays textarea[name=why]', 'paint smell'); await page.click('#overlays button:has-text("Close report")'); await W(page, 2600);
    const t3 = await toasts(page);
    check(vn + ' 3 not-a-hazard close, notice check timed out: toast "does not close it … could NOT be told yet … call them now", no notice', t3.some(t => /closing this report does not close it.*managers could NOT be told yet — it will be retried; call them now/.test(t)) && (await notesById(page, 'immkept_' + P + 'hzr_a3')) === 0, { t3 });
    await beh(page, null);
    await page.evaluate(() => { NOTE_RETRY.clear(); return hzRelinkPending(); }); await W(page, 800);
    check(vn + ' 3b next retry (after the wait) sends it once', (await notesById(page, 'immkept_' + P + 'hzr_a3_' + P + 'hzr_b3')) === 1);
    await wipe(page);

    // ---------- 4. W4: supervisor / G2-G1 notices are sent before the late-update logic ----------
    await seedRep(page, P + 'hzr_a4', { description: 'G4 handled A', at: ago(300), status: 'tagged', hazardId: 'hz_x4', taggedBy: 'Jordan Cole', taggedById: 'u_tech1', taggedAt: ago(200) });
    await page.evaluate(() => setUser('u_appr', true)); await W(page, 300);
    await page.evaluate(() => { window.__seq = []; window.__oN = notify; window.__oL = hzrLateUpdateTell;
      notify = async (m, t) => { window.__seq.push(t && t.toUser ? 'user' : t && t.toRole ? 'role:' + t.toRole : 'other'); return window.__oN(m, t); };
      hzrLateUpdateTell = async (...a) => { window.__seq.push('late'); return window.__oL(...a); }; });
    await page.evaluate(id => hazardReportForm(jobById('j2'), { followUpOf: id, description: 'G4 update via form', immediate: false, at: now(), byId: 'u_appr', jobId: 'j2' }), P + 'hzr_a4'); await W(page, 600);
    await page.evaluate(() => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.querySelector('input[name=imm][value=no]').checked = true; f.requestSubmit(); }); await W(page, 2500);
    const seq4 = await page.evaluate(() => { notify = window.__oN; hzrLateUpdateTell = window.__oL; return window.__seq; });
    const li = seq4.indexOf('late'), users = seq4.map((x, i) => x === 'user' ? i : -1).filter(i => i >= 0);
    check(vn + ' 4 W4 order: every toUser notice (supervisor / G2/G1s) before hzrLateUpdateTell', li >= 0 && users.length > 0 && users.every(i => i < li), { seq4 });
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);
    await wipe(page);

    // ---------- 5. W5: red tag notice before clearLeftSafeImm; job reads in parallel, time-limited; toast only for ticked local copies ----------
    await seedJob(page, P + 'j_h1', 'JOB-91' + P, { readings: { leftSafe: true, srv: 'h1' } });
    await seedJob(page, P + 'j_h2', 'JOB-92' + P, { readings: { srv: 'h2' } });
    await page.evaluate(() => { window.__seq = []; window.__oN = notify; window.__oC = clearLeftSafeImm;
      notify = async (m, t) => { window.__seq.push(/^Red tag on/.test(m) ? 'redtag' : 'n'); return window.__oN(m, t); };
      clearLeftSafeImm = async (...a) => { window.__seq.push('clear'); return window.__oC(...a); }; });
    await page.evaluate(() => redTagPage(jobById('j2'), null)); await W(page, 600);
    await page.evaluate(() => { const f = document.querySelector('#overlays form.rtpage'); f.description.value = 'G5 new immediate'; f.description.dispatchEvent(new Event('input', { bubbles: true })); f.level.value = 'immediate'; f.level.dispatchEvent(new Event('change', { bubbles: true }));
      const eq = f.querySelector('select[name=equipment], select[name=equipmentId]'); if (eq){ eq.value = 'e4'; eq.dispatchEvent(new Event('change', { bubbles: true })); } });
    await clearToasts(page); await saveRT(page); await W(page, 2500);
    const seq5 = await page.evaluate(() => { notify = window.__oN; clearLeftSafeImm = window.__oC; return window.__seq; });
    check(vn + ' 5a managers red tag notice sent before clearLeftSafeImm', seq5.indexOf('redtag') >= 0 && seq5.indexOf('redtag') < seq5.indexOf('clear'), { seq5 });
    // time-limited, parallel reads: both job reads hang
    await page.evaluate(async id => { await db.doc('jobs/' + id).update({ readings: { leftSafe: true, srv: 'h1' } }); jobById(id).readings = { leftSafe: true, srv: 'h1' }; }, P + 'j_h1');
    await beh(page, { ['^jobs/' + P + 'j_h[12]$']: { getHang: true } });
    await clearToasts(page);
    const t5 = await page.evaluate(async () => { const t0 = Date.now(); const r = await clearLeftSafeImm('j2', 'e4', null, 'test'); return { ms: Date.now() - t0, r }; });
    await beh(page, null);
    const tt5 = await toasts(page), h1 = await jobDoc(page, P + 'j_h1'), h2 = await jobDoc(page, P + 'j_h2');
    check(vn + ' 5b two hanging job reads: done in ~8 s (parallel, not 16 s); toast names BOTH JOB-91 and JOB-92 (round 1h W3); nothing written', t5.ms >= 7500 && t5.ms < 12000 && tt5.some(t => new RegExp(`couldn't be checked or cleared on JOB-91${P}, JOB-92${P}`).test(t)) && h1.readings.leftSafe === true && h1.readings.srv === 'h1', { ms: t5.ms, r: t5.r, tt5, h1: h1.readings, h2: h2.readings });
    await page.evaluate(([a, b]) => { S.jobs = S.jobs.filter(x => x.id !== a && x.id !== b); }, [P + 'j_h1', P + 'j_h2']);
    await wipe(page);

    // ---------- 6. W6 decideExpense: transaction times out but the decision landed -> success steps (technician told) ----------
    await page.evaluate(() => setUser('u_acct', true)); await W(page, 300);
    const s6 = await page.evaluate(async () => {
      const job = jobById('j2'); const mk = async id => { const m = { description: 'Exp ' + id, qty: 1, unitCost: 10, source: 'Supplier', by: 'Jordan Cole', byId: 'u_tech1', at: now(), status: 'pending' };
        await db.doc('jobs/j2/materials/' + id).set(m); const it = Object.assign({ id }, m); sub('j2').materials.unshift(it); return it; };
      const out = {};
      // commit lands at 300 ms, but the answer never comes back (lost) -> timeout at 1.5 s, re-read finds it
      db.runTransaction = fn => new Promise(() => { const ops = []; fn({ get: ref => ref.get(), update: (ref, d) => ops.push([ref, d]) }).then(() => setTimeout(() => ops.forEach(([r, d]) => r.update(d)), 300)); });
      const i1 = await mk('m_g1');
      document.querySelectorAll('#toasts .toast').forEach(t => t.remove());
      out.r1 = await decideExpense(job, i1, 'approved'); out.st1 = (await db.doc('jobs/j2/materials/m_g1').get()).data().status; out.loc1 = i1.status;
      out.n1 = (await db.collection('notifications').get()).docs.map(d => d.data()).filter(n => n.toUser === 'u_tech1' && /Exp m_g1.*was approved/.test(n.message)).length;
      out.t1 = [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent.trim());
      // never commits -> "not on the record yet", no notice
      db.runTransaction = fn => new Promise(() => {});
      const i2 = await mk('m_g2');
      document.querySelectorAll('#toasts .toast').forEach(t => t.remove());
      out.r2 = await decideExpense(job, i2, 'rejected'); out.st2 = (await db.doc('jobs/j2/materials/m_g2').get()).data().status;
      out.n2 = (await db.collection('notifications').get()).docs.map(d => d.data()).filter(n => /Exp m_g2/.test(n.message)).length;
      out.t2 = [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent.trim());
      // permission refusal (no timeout) -> refusal wording
      db.runTransaction = () => Promise.reject(new Error('Missing or insufficient permissions.'));
      const i3 = await mk('m_g3');
      document.querySelectorAll('#toasts .toast').forEach(t => t.remove());
      out.r3 = await decideExpense(job, i3, 'approved'); out.t3 = [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent.trim());
      delete db.runTransaction; return out; });
    check(vn + ' 6a timeout + late commit: decision kept, item updated, technician notified once, "Expense approved."', s6.r1 === true && s6.st1 === 'approved' && s6.loc1 === 'approved' && s6.n1 === 1 && s6.t1.some(t => /Expense approved/.test(t)), s6);
    check(vn + ' 6b timeout, never committed: refused, "not on the record yet … may still arrive", no notice', s6.r2 === false && s6.st2 === 'pending' && s6.n2 === 0 && s6.t2.some(t => /not on the record yet, but it may still arrive/.test(t)), { r2: s6.r2, st2: s6.st2, n2: s6.n2, t2: s6.t2 });
    check(vn + ' 6c permission refusal: "The server refused the decision"', s6.r3 === false && s6.t3.some(t => /The server refused the decision/.test(t)), { t3: s6.t3 });
    await page.evaluate(() => setUser('u_tech1', true)); await W(page, 300);

    // ---------- 7. cycle in followUpOf does not lock cards ----------
    await seedRep(page, P + 'hzr_c1', { description: 'Cycle 1', at: ago(300), followUpOf: P + 'hzr_c2' });
    await seedRep(page, P + 'hzr_c2', { description: 'Cycle 2', at: ago(100), followUpOf: P + 'hzr_c1' });
    const s7 = await page.evaluate(([a, b]) => { const A = S.hzreports.find(r => r.id === a), B = S.hzreports.find(r => r.id === b);
      const cA = hzReportCard(A, jobById('j2')), cB = hzReportCard(B, jobById('j2'));
      const en = c => [...c.querySelectorAll('.actionbar button')].filter(x => !x.disabled).length;
      return { nwA: hzrNewerOpen(A)?.id || null, nwB: hzrNewerOpen(B)?.id || null, lockA: !!cA.querySelector('[data-hzrnewer]'), lockB: !!cB.querySelector('[data-hzrnewer]'), enB: en(cB) }; }, [P + 'hzr_c1', P + 'hzr_c2']);
    check(vn + ' 7 followUpOf cycle: ordered by time, the newest card is NOT locked and has actions', s7.nwB === null && s7.lockB === false && s7.enB > 0, s7);
    await page.evaluate(async ([a, b]) => { for (const id of [a, b]){ await db.doc('hzreports/' + id).update({ status: 'closed' }); S.hzreports.find(r => r.id === id).status = 'closed'; } }, [P + 'hzr_c1', P + 'hzr_c2']);
    await wipe(page);

    // ---------- 8. S3: "I had to leave" + Cancel on the newer-update confirm -> kept on this phone ----------
    await seedRep(page, P + 'hzr_a8', { description: 'Older A8', at: ago(300) });
    await seedRep(page, P + 'hzr_b8', { description: 'Newer B8', at: ago(100), followUpOf: P + 'hzr_a8' });
    await page.evaluate(id => redTagPage(jobById('j2'), null, null, S.hzreports.find(r => r.id === id)), P + 'hzr_a8'); await W(page, 600);
    await clearToasts(page);
    await page.click('#overlays [data-leave]'); await W(page, 400);
    await page.check('#overlays input[name=why] >> nth=0'); await page.click('#overlays button:has-text("Save now")'); await W(page, 800);
    const dlg8 = await page.evaluate(() => [...document.querySelectorAll('#overlays .modal.dialog')].pop()?.textContent || '');
    await page.click('#overlays .modal.dialog [data-no]'); await W(page, 800);
    const s8 = await page.evaluate(id => ({ drafts: rtDrafts(d => d.fromReportId === id).length, saved: S.hazards.filter(h => h.description === 'Older A8').length }), P + 'hzr_a8');
    check(vn + ' 8 S3 leave + Cancel on "newer update" confirm: not saved, kept on this phone (draft)', /There is a newer update to this report/.test(dlg8) && s8.drafts === 1 && s8.saved === 0, { dlg8: dlg8.slice(0, 120), s8, t: await toasts(page) });
    await wipe(page);

    const pe = log.filter(l => l.startsWith('pageerror'));
    check(vn + ' no page errors', pe.length === 0, pe);
    await page.context().close();
  }
  await b.close();
  const f = results.filter(r => !r.ok);
  console.log(`TOTAL ${results.length}, FAILED ${f.length}`); f.forEach(r => console.log('  FAIL ' + r.name)); process.exitCode = results.some(r => !r.ok) ? 1 : 0; // repo copy: exit 1 on any FAIL
})();
