// s3f: Pause / Resume / Remove a worker (owner decisions, ROADMAP "Removing a worker", Dec 19 2026).
// Real callable setMemberState / createInvite / redeemInvite on the Functions emulator; two browser contexts (the
// owner's desk, the technician's phone).
//   - Team (owner): Pause / Remove on the technician's card, none on the owner's own card; the Team form's "Active" box is
//     hidden, and an `active` write from the app is refused by the rules (no bypass of the callable).
//   - Pause: the confirm lists his open job and says "Give these jobs to someone else first."; Cancel sends nothing;
//     "Pause anyway" pauses. His open phone wipes the app's own data of him in this company (other people's kept) and
//     signs out with "Your access to <company> was paused by the owner."; signing in again shows the paused screen.
//   - Resume works (he signs in again and the app opens).
//   - Remove -> his phone signs out with "... ended by the owner."; a new invite; he signs in, the "Access ended" screen
//     offers "I have an invite code"; he joins again with the SAME uid and his old job is still his.
//   - Owner decision f (Dec 19 2026): the wipe KEEPS his unsent safety work (red tag / hazard report kept on the phone,
//     waiting safety timeline entries ~pend), hidden; after Resume they are his to send again.
//   - The wipe runs ONCE per pause / remove (mark sr_wiped_<cid>_<uid>), never on every start.
//   - Owner decision g: Remove takes him off the teams; the rejoin starts clean, the Team card says "Rejoined — check
//     licence, TSSA and teams" until the owner confirms the name.
//   - Removed from A, active in B: the boot never wipes his B work (B red tag draft, B drafts) nor his per-person keys,
//     and his A drafts stay hidden in B.
//   - Owner decision i: "Confirm name" does not end the "Rejoined" note; its own button "Licence, TSSA and teams checked" does.
//   - Review W2: a waiting safety timeline entry refused BECAUSE of a pause is not marked refused; sent after Resume.
//   - Owner decision h: a red tag kept for a job given to someone else meanwhile -> Home card -> "Send to the office" ->
//     the office reviews it (photo shown) and adds it to the job's timeline; gone from his phone.
'use strict';
const { check, main } = require('../lib/check');
const E = require('../lib/emu');
const B = require('../lib/browser');

const card = (uid) => `[data-userid="${uid}"]`;
/* What the app keeps on this phone for the tech and for someone else (the wipe must take only his). */
const PEND_NID = 'immkept_s3fpend';
async function seedPhone(page, cid, uid, jobId) {
  await page.evaluate(async ([c, u, jid, nid]) => {
    const api = await idb();
    const pre = (who) => 'live|' + encodeURIComponent('c:' + c + ':' + who) + '|';
    await api.put('drafts', pre(u) + 'jobX|form', { at: now(), vals: { note: 'mine' } });
    await api.put('drafts', pre('otherPerson') + 'jobX|form', { at: now(), vals: { note: 'theirs' } });
    // His waiting safety timeline entry (the shape pendLogPut stores).
    await api.put('drafts', pre(u) + '~pend|' + encodeURIComponent(jid) + '|' + encodeURIComponent('~nlog:' + nid),
      { mode: 'live', ws: 'c:' + c + ':' + u, at: now(), nid, jid, note: 'Red tag kept (s3f)', by: 'Tariq Tech', byId: u, keptId: 'hz_s3fkept' });
    localStorage.setItem('sr_rtdraft_s3fmine', JSON.stringify({ byId: u, cid: c, mode: 'live', jobId: jid, at: now(), by: 'Tariq Tech', items: [] }));
    localStorage.setItem('sr_hzdraft_s3fmine', JSON.stringify({ kind: 'hzreport', byId: u, cid: c, mode: 'live', jobId: jid, at: now(), by: 'Tariq Tech', description: 'gas smell', immediate: true, items: [] }));
    localStorage.setItem('sr_rtdraft_s3fother', JSON.stringify({ byId: 'otherPerson', cid: c, mode: 'live', jobId: 'jobX', at: now() }));
    localStorage.setItem('sr_pinned_live_' + u, '[]');
    localStorage.setItem('sr_display', 'dark');
  }, [cid, uid, jobId, PEND_NID]);
}
async function phoneState(page, cid, uid) {
  return page.evaluate(async ([c, u]) => {
    const api = await idb();
    const pre = (who) => 'live|' + encodeURIComponent('c:' + c + ':' + who) + '|';
    const lockRec = await new Promise((res) => {
      const r = indexedDB.open('sr_lock', 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('locks')) r.result.createObjectStore('locks'); };
      r.onsuccess = () => { const g = r.result.transaction('locks', 'readonly').objectStore('locks').get(u + '|' + c); g.onsuccess = () => { res(g.result || null); r.result.close(); }; g.onerror = () => res('err'); };
      r.onerror = () => res('err');
    });
    const ks = await api.keys('drafts', pre(u)), pend = pre(u) + '~pend|';
    return {
      mine: ks.filter((k) => !k.startsWith(pend)).length, pend: ks.filter((k) => k.startsWith(pend)).length,
      other: (await api.keys('drafts', pre('otherPerson'))).length,
      rtMine: localStorage.getItem('sr_rtdraft_s3fmine') != null, hzMine: localStorage.getItem('sr_hzdraft_s3fmine') != null,
      rtOther: localStorage.getItem('sr_rtdraft_s3fother') != null, mark: localStorage.getItem('sr_wiped_' + c + '_' + u),
      pinned: localStorage.getItem('sr_pinned_live_' + u) != null, display: localStorage.getItem('sr_display'), lockRec: !!lockRec,
    };
  }, [cid, uid]);
}
/* Wait for the sign-in screen (the page reloads on the sign-out) and return its note. */
async function signedOutNote(page) {
  await page.waitForSelector('#setup[data-srsboot=signedOut]', { timeout: 60000 });
  return page.evaluate(() => { const n = document.querySelector('#setup [data-note]'); return n ? n.textContent.trim() : ''; });
}
/* After a reload or a stop screen: sign in again (with the lock setup) when the page asks for it. */
async function signInAgain(page, acc) {
  let st = await B.waitBoot(page, 60000, true);
  if (st === 'signedOut') { await B.signIn(page, acc); st = await B.afterSignIn(page); }
  if (st === 'locked') {
    await page.waitForSelector('#srlock form [name=srPin]', { timeout: 15000 });
    await B.lockSubmit(page, { srPin: B.PIN });
    await page.waitForFunction(() => SRS.bootState !== 'locked', null, { timeout: 30000 }).catch(() => null);
    st = await B.waitBoot(page, 60000);
  }
  return st;
}
async function openTeam(page, uid) {
  await page.evaluate(() => go('users'));
  await page.waitForSelector(card(uid), { timeout: 20000 });
}

main('s3f pause / resume / remove a worker (real setMemberState on the Functions emulator)', async () => {
  await E.functionsReady();
  // A team where he is a member and the manager (Remove takes him off it).
  const co = await E.company('s3f', { extra: ({ cid, owner, tech }) => ({
    ['companies/' + cid + '/teams/team_s3f']: { name: 'North', memberIds: [tech.uid, owner.uid], managerIds: [tech.uid], active: true, createdAt: E.iso(-5), createdBy: 'Olga Owner' } }) });
  const coName = 'Test Co s3f';
  const T = await B.openAs(co.tech, B.PHONE);
  check('setup: the technician\'s phone opens the app', T.state === 'ready', T.state);
  await seedPhone(T.page, co.cid, co.tech.uid, co.jobId);
  const O = await B.openAs(co.owner, B.DESK);
  check('setup: the owner\'s desk opens the app', O.state === 'ready', O.state);
  await openTeam(O.page, co.tech.uid);

  // 1. Buttons: on the technician's card, never on the owner's own card.
  await O.page.waitForSelector(card(co.tech.uid) + ' [data-memberaction=pause]', { timeout: 10000 });
  const btns = await O.page.evaluate(([t, o]) => ({
    tech: [...document.querySelectorAll(`[data-userid="${t}"] [data-memberaction]`)].map((b) => b.dataset.memberaction),
    own: document.querySelectorAll(`[data-userid="${o}"] [data-memberactions]`).length }), [co.tech.uid, co.owner.uid]);
  check('Team: Pause and Remove on the technician\'s card; nothing on the owner\'s own card', btns.tech.join() === 'pause,remove' && btns.own === 0, btns);

  // 2. The Team form's "Active" box is hidden; an `active` write from the app is refused by the rules.
  await O.page.click(card(co.tech.uid) + ' button[aria-label=Edit]');
  await O.page.waitForSelector('#overlays form [data-activehint]', { state: 'attached', timeout: 10000 });
  const form = await O.page.evaluate(() => { const cb = document.querySelector('#overlays form input[name=active]'); const lab = cb && cb.closest('label');
    return { hidden: !!lab && (lab.hidden || getComputedStyle(lab).display === 'none'), checked: !!cb && cb.checked }; });
  check('Team form: the "Active" box is hidden (Pause / Remove on the card instead)', form.hidden && form.checked, form);
  await O.page.evaluate(() => clearOverlays());
  const bypass = await O.page.evaluate(async (u) => { try { await db.doc('users/' + u).update({ active: false }); return 'saved'; } catch (e) { return String(e.code || e); } }, co.tech.uid);
  const m0 = await E.read('companies/' + co.cid + '/members/' + co.tech.uid);
  check('no bypass: an app write of active:false is refused by the rules; the person stays active', /permission-denied/.test(bypass) && m0.active === true, { bypass, active: m0.active });

  // 3. Pause: the confirm lists the open job; Cancel sends nothing.
  await O.page.click(card(co.tech.uid) + ' [data-memberaction=pause]');
  await O.page.waitForSelector('[data-srsmember=confirm][data-action=pause]', { timeout: 10000 });
  const dlg = await O.page.evaluate(() => { const d = document.querySelector('[data-srsmember=confirm]');
    return { jobs: [...d.querySelectorAll('[data-openjobs] li')].map((li) => li.dataset.jobid), text: d.textContent, yes: d.querySelector('[data-yes]').textContent.trim() }; });
  check('Pause confirm: lists his open job, "Give these jobs to someone else first.", button "Pause anyway"',
    dlg.jobs.join() === co.jobId && /Give these jobs to someone else first\./.test(dlg.text) && dlg.yes === 'Pause anyway', dlg);
  await O.page.click('[data-srsmember=confirm] [data-no]');
  await new Promise((r) => setTimeout(r, 800));
  check('Pause confirm: Cancel changes nothing', (await E.read('companies/' + co.cid + '/members/' + co.tech.uid)).active === true);
  await O.page.click(card(co.tech.uid) + ' [data-memberaction=pause]');
  await O.page.waitForSelector('[data-srsmember=confirm] [data-yes]', { timeout: 10000 });
  await O.page.click('[data-srsmember=confirm] [data-yes]');
  await O.page.waitForSelector(card(co.tech.uid) + ' [data-memberaction=resume]', { timeout: 30000 }).catch(() => null);
  const m1 = await E.read('companies/' + co.cid + '/members/' + co.tech.uid);
  check('Pause: member paused on the server (active false, memberState paused, signOutAt set)', m1.active === false && m1.memberState === 'paused' && typeof m1.signOutAt === 'string', m1);
  const pill1 = await O.page.evaluate((u) => { const p = document.querySelector(`[data-userid="${u}"] [data-memberstate]`); return p ? p.textContent.trim() : ''; }, co.tech.uid);
  check('Team card: "Paused since …" and Resume + Remove', /^Paused since /.test(pill1), pill1);
  const audit1 = (await E.list('companies/' + co.cid + '/auditlog')).map((d) => d.data.what);
  check('audit log: the pause is written (who / whom)', audit1.some((w) => /^Paused .*Tariq Tech/.test(w)), audit1);

  // 4. His open phone: wipes this person's app data in this company, keeps other people's and device settings, signs out.
  const note1 = await signedOutNote(T.page);
  check('his phone signs out with "Your access to <company> was paused by the owner."', note1.startsWith('Your access to ' + coName + ' was paused by the owner.'), note1);
  const ph1 = await phoneState(T.page, co.cid, co.tech.uid);
  check('wipe: his typing drafts, his pinned list and his lock record are gone', ph1.mine === 0 && !ph1.pinned && !ph1.lockRec, ph1);
  check('wipe KEEPS his unsent safety work: kept red tag, kept hazard report, waiting safety timeline entry (owner decision f)',
    ph1.rtMine && ph1.hzMine && ph1.pend === 1, ph1);
  check('wipe: another person\'s draft and kept red tag, and the device display setting, stay', ph1.other === 1 && ph1.rtOther && ph1.display === 'dark', ph1);
  check('wipe: the once-only mark is written ("paused|<memberStateAt>")', ph1.mark === 'paused|' + m1.memberStateAt, { mark: ph1.mark, at: m1.memberStateAt });
  // Wipe once: a key put back now must survive the next start (the boot sees the mark and does not wipe again).
  await T.page.evaluate(async ([c, u]) => { await (await idb()).put('drafts', 'live|' + encodeURIComponent('c:' + c + ':' + u) + '|jobX|sentinel', { at: now(), vals: {} }); }, [co.cid, co.tech.uid]);
  // Signing in again while paused: the paused screen (no company), not the app.
  await B.signIn(T.page, co.tech);
  const st1 = await B.waitBoot(T.page, 60000);
  const scr1 = await T.page.evaluate(() => { const s = document.querySelector('#setup[data-srsboot]'); return s ? { h: s.querySelector('#srsH').textContent, t: s.textContent } : null; });
  check('signed in while paused: "Access paused" screen with the text', st1 === 'noCompany' && scr1 && scr1.h === 'Access paused' && scr1.t.includes('was paused by the owner'), { st1, scr1 });
  const ph1b = await phoneState(T.page, co.cid, co.tech.uid);
  check('wipe once: the start while paused did not wipe again (the key put back after the wipe is still there)', ph1b.mine === 1 && ph1b.pend === 1 && ph1b.rtMine, ph1b);

  // 5. Resume: the owner turns him back on; he signs in again and the app opens.
  await O.page.click(card(co.tech.uid) + ' [data-memberaction=resume]');
  await O.page.waitForSelector('#overlays [data-yes]', { timeout: 10000 });
  await O.page.click('#overlays [data-yes]');
  await O.page.waitForSelector(card(co.tech.uid) + ' [data-memberaction=pause]', { timeout: 30000 }).catch(() => null);
  const m2 = await E.read('companies/' + co.cid + '/members/' + co.tech.uid);
  check('Resume: active again, memberState gone', m2.active === true && m2.memberState === undefined, m2);
  await T.page.reload({ waitUntil: 'load' });
  const st2 = await signInAgain(T.page, co.tech);
  check('after Resume: his phone opens the app as him', st2 === 'ready' && await T.page.evaluate((u) => S.userId === u, co.tech.uid), st2);
  // His unsent safety work is his again: the waiting timeline entry is back on its retry list (the normal outbox sends
  // it), the kept red tag is offered to him ("Send saved red tag" list for the job) and the hazard report on Home.
  await T.page.waitForFunction((n) => HZ_IMMLOG.has(n) || NOTE_LOGGED.has(n), PEND_NID, { timeout: 20000 }).catch(() => null);
  const back2 = await T.page.evaluate(([j, n]) => ({ pend: HZ_IMMLOG.has(n) || NOTE_LOGGED.has(n), rt: rtDrafts((d) => d.jobId === j).map((d) => d.key),
    hz: hzSavedAlerts().length }), [co.jobId, PEND_NID]);
  check('after Resume: his kept safety work is his to send again (timeline entry on the retry list, red tag and hazard report offered)',
    back2.pend && back2.rt.join() === 'sr_rtdraft_s3fmine' && back2.hz === 1, back2);
  check('after Resume: another person\'s kept red tag is not listed for him (shared phone, owner decision d)',
    await T.page.evaluate(() => !rtDrafts(() => true, true).some((d) => d.key === 'sr_rtdraft_s3fother')));

  // 6. Remove: his phone signs out with "ended by the owner".
  await O.page.click(card(co.tech.uid) + ' [data-memberaction=remove]');
  await O.page.waitForSelector('[data-srsmember=confirm][data-action=remove] [data-yes]', { timeout: 10000 });
  check('Remove confirm: button "Remove anyway" (an open job is listed)', (await O.page.textContent('[data-srsmember=confirm] [data-yes]')).trim() === 'Remove anyway');
  await O.page.click('[data-srsmember=confirm] [data-yes]');
  await O.page.waitForSelector(card(co.tech.uid) + ' [data-leftnote]', { timeout: 30000 }).catch(() => null);
  const m3 = await E.read('companies/' + co.cid + '/members/' + co.tech.uid);
  check('Remove: memberState left on the server', m3.active === false && m3.memberState === 'left', m3);
  const pill3 = await O.page.evaluate((u) => { const p = document.querySelector(`[data-userid="${u}"] [data-memberstate]`); return p ? p.textContent.trim() : ''; }, co.tech.uid);
  check('Team card: "Left the company …", no Resume button, a note about a new invite', /^Left the company /.test(pill3)
    && !(await O.page.$(card(co.tech.uid) + ' [data-memberaction=resume]')), pill3);
  const note3 = await signedOutNote(T.page);
  check('his phone signs out with "Your access to <company> was ended by the owner."', note3.startsWith('Your access to ' + coName + ' was ended by the owner.'), note3);
  const team3 = await E.read('companies/' + co.cid + '/teams/team_s3f');
  check('Remove: he is taken off the team (members and managers; the owner stays)', team3.memberIds.join() === co.owner.uid && team3.managerIds.length === 0, team3);
  const ph3 = await phoneState(T.page, co.cid, co.tech.uid);
  check('Remove: wipe again (new mark "left|…"), his safety work still kept', ph3.mark === 'left|' + m3.memberStateAt && ph3.mine === 0 && ph3.pend === 1 && ph3.rtMine && ph3.hzMine, ph3);

  // 7. Rejoin: a new invite (real createInvite); he signs in, the "Access ended" screen offers the code; same uid.
  const invR = await E.callFn('createInvite', { cid: co.cid, email: co.tech.email, name: 'Tariq Back', role: 'technician' }, co.owner);
  check('a removed person can be invited again', invR.body.result && typeof invR.body.result.code === 'string', invR.body);
  await B.signIn(T.page, co.tech);
  const st4 = await B.waitBoot(T.page, 60000);
  const h4 = await T.page.evaluate(() => (document.querySelector('#setup #srsH') || {}).textContent);
  check('signed in after removal: "Access ended" screen with "I have an invite code"', st4 === 'noCompany' && h4 === 'Access ended' && !!(await T.page.$('#setup [data-invite]')), { st4, h4 });
  await T.page.click('#setup [data-invite]');
  const SSEL = 'form[data-srsauth=redeemSignedIn]';
  await T.page.waitForSelector(SSEL, { timeout: 10000 });
  await T.page.evaluate(([sel, c]) => { const f = document.querySelector(sel); f.code.value = c; f.requestSubmit(); }, [SSEL, invR.body.result.code]);
  await T.page.waitForFunction(() => SRS.bootState !== 'redeemSignedIn', null, { timeout: 30000 }).catch(() => null);
  const st5 = await B.afterSignIn(T.page);
  // His old job, read through the rules with his new session (the server build does not load jobs into S.jobs yet: A5w).
  const back = await T.page.evaluate(async ([c, u, j]) => {
    let job = null;
    try { const q = await SRS.session.fs.collection('companies/' + c + '/jobs').where('technicianId', '==', u).get(); job = q.docs.some((d) => d.id === j); }
    catch (e) { job = 'refused: ' + String(e.code); }
    return { me: S.userId === u, job };
  }, [co.cid, co.tech.uid, co.jobId]);
  check('rejoin: the app opens as the SAME uid and his old job is still his', st5 === 'ready' && back.me && back.job === true, { st5, back });
  const m5 = await E.read('companies/' + co.cid + '/members/' + co.tech.uid);
  check('rejoin: member active, memberState gone, not confirmed yet (inviteName = the new invite)', m5.active === true && m5.memberState === undefined && m5.inviteName === 'Tariq Back' && m5.nameConfirmed === false, m5);
  check('rejoin starts clean: rejoinedAt set; licence / TSSA kept', typeof m5.rejoinedAt === 'string' && m5.gasLicence === 'G2' && m5.tssaOnFile === true, m5);

  // 7b. The owner's Team card: "Rejoined — check licence, TSSA and teams" until he confirms the name.
  await O.page.reload({ waitUntil: 'load' });
  check('owner: the app opens again', (await signInAgain(O.page, co.owner)) === 'ready');
  await openTeam(O.page, co.tech.uid);
  const rj = await O.page.evaluate((u) => { const c = document.querySelector(`[data-userid="${u}"]`); const n = c && c.querySelector('[data-rejoined]'); return n ? n.textContent.trim() : ''; }, co.tech.uid);
  check('Team card: "Rejoined — check licence, TSSA and teams"', rj === 'Rejoined — check licence, TSSA and teams', rj);
  await O.page.click(card(co.tech.uid) + ' [data-confirmname]');
  await O.page.waitForSelector('form[data-srsteam=confirmName] [data-ok]', { timeout: 10000 });
  await O.page.click('form[data-srsteam=confirmName] [data-ok]');
  await O.page.waitForFunction((u) => { const c = document.querySelector(`[data-userid="${u}"]`); return c && !c.querySelector('[data-nameunconfirmed]'); }, co.tech.uid, { timeout: 20000 }).catch(() => null);
  const m6 = await E.read('companies/' + co.cid + '/members/' + co.tech.uid);
  const rj2 = await O.page.evaluate((u) => !!document.querySelector(`[data-userid="${u}"] [data-rejoined]`), co.tech.uid);
  check('owner decision i: Confirm name is about the name only (name confirmed; rejoinedAt and the "Rejoined" note stay)',
    m6.nameConfirmed === true && typeof m6.rejoinedAt === 'string' && rj2, { m6, rj2 });
  // Its own button: "Licence, TSSA and teams checked" (confirm first), then the note goes.
  const btnTxt = await O.page.evaluate((u) => { const b = document.querySelector(`[data-userid="${u}"] [data-rejoinbox] [data-rejoinchecked]`); return b ? b.textContent.trim() : ''; }, co.tech.uid);
  check('Team card: the "Rejoined" note has the owner button "Licence, TSSA and teams checked"', btnTxt === 'Licence, TSSA and teams checked', btnTxt);
  await O.page.click(card(co.tech.uid) + ' [data-rejoinchecked]');
  await O.page.waitForSelector('#overlays [data-yes]', { timeout: 10000 });
  await O.page.click('#overlays [data-yes]');
  await O.page.waitForFunction((u) => { const c = document.querySelector(`[data-userid="${u}"]`); return c && !c.querySelector('[data-rejoined]'); }, co.tech.uid, { timeout: 20000 }).catch(() => null);
  const m6b = await E.read('companies/' + co.cid + '/members/' + co.tech.uid);
  const rj3 = await O.page.evaluate((u) => !!document.querySelector(`[data-userid="${u}"] [data-rejoined]`), co.tech.uid);
  check('"Licence, TSSA and teams checked" ends the note (server rejoinedAt removed, card note gone, name untouched)',
    m6b.rejoinedAt === undefined && !rj3 && m6b.nameConfirmed === true && m6b.name === m6.name, { m6b, rj3 });
  const audit7 = (await E.list('companies/' + co.cid + '/auditlog')).map((d) => d.data.what);
  check('audit log: the rejoin check is written', audit7.some((w) => /^Rejoin checked \(licence, TSSA and teams\)/.test(w)), audit7);

  // 8. Removed from A, active in company B: the boot never wipes his B work or his per-person keys, and runs A's wipe once.
  const r8 = await E.callFn('setMemberState', { cid: co.cid, uid: co.tech.uid, action: 'remove' }, co.owner);
  check('setup: removed from A again', r8.body.result && r8.body.result.state === 'left', r8.body);
  await signedOutNote(T.page);
  const coB = await E.company('s3fb');
  const ucT = await E.read('userCompanies/' + co.tech.uid);
  await E.seed({
    ['companies/' + coB.cid + '/members/' + co.tech.uid]: { name: 'Tariq Tech', role: 'technician', active: true, trade: 'hvac', gasLicence: 'G2', tssaOnFile: true, createdAt: E.iso(-2), roleLogId: 'seed' },
    ['companies/' + coB.cid + '/members/' + co.tech.uid + '/private/main']: { email: co.tech.email },
    ['userCompanies/' + co.tech.uid]: { companies: Object.assign({}, ucT.companies, { [coB.cid]: { role: 'technician', active: true } }) },
  });
  // A key of A put back after A's wipe: it must survive the next starts (wipe once).
  await T.page.evaluate(async ([c, u]) => { await (await idb()).put('drafts', 'live|' + encodeURIComponent('c:' + c + ':' + u) + '|jobX|sentinel', { at: now(), vals: {} }); }, [co.cid, co.tech.uid]);
  await B.signIn(T.page, co.tech);
  const st8 = await B.afterSignIn(T.page);
  check('A left, B active: the app opens company B', st8 === 'ready' && await T.page.evaluate((c) => SRS.session.cid === c, coB.cid), st8);
  // His work in B: a red tag kept on the phone (real rtKeepDraft: stamped with B), a typing draft, his pinned list.
  const kB = await T.page.evaluate(async ([c, u]) => {
    const r = rtKeepDraft({ at: now(), by: 'Tariq Tech', byId: S.userId, jobId: 'job_s3fbB', hazardId: null, r: null, leave: null, items: [] });
    await (await idb()).put('drafts', 'live|' + encodeURIComponent('c:' + c + ':' + u) + '|job_s3fbB|form', { at: now(), vals: { note: 'B work' } });
    localStorage.setItem('sr_pinned_live_' + u, '["job_s3fbB"]');
    return { key: r.key, cid: JSON.parse(localStorage.getItem(r.key)).cid };
  }, [coB.cid, co.tech.uid]);
  check('B: a red tag kept on the phone carries company B', kB.cid === coB.cid, kB);
  const hid = await T.page.evaluate((k) => ({ list: rtDrafts(() => true, true).map((d) => d.key), hz: hzSavedAlerts().length }), kB.key);
  check('B: only his B red tag is listed; his A red tag and A hazard report stay hidden', hid.list.join() === kB.key && hid.hz === 0, hid);
  const stateB = async () => T.page.evaluate(async ([a, b, u, k]) => {
    const api = await idb(), pre = (c) => 'live|' + encodeURIComponent('c:' + c + ':' + u) + '|';
    const ka = await api.keys('drafts', pre(a));
    return { aSentinel: ka.some((x) => x.endsWith('|jobX|sentinel')), aPend: ka.filter((x) => x.startsWith(pre(a) + '~pend|')).length,
      aRt: localStorage.getItem('sr_rtdraft_s3fmine') != null, bRt: localStorage.getItem(k) != null, bDraft: (await api.keys('drafts', pre(b))).length,
      pinned: localStorage.getItem('sr_pinned_live_' + u), user: localStorage.getItem('sr_user') };
  }, [co.cid, coB.cid, co.tech.uid, kB.key]);
  await T.page.reload({ waitUntil: 'load' });
  check('B: the app opens again after a reload', (await signInAgain(T.page, co.tech)) === 'ready');
  const s8 = await stateB();
  check('wipe once: the start did not run A\'s wipe again (A key put back is still there)', s8.aSentinel, s8);
  check('A left / B active: his B red tag, B draft and his pinned list are kept', s8.bRt && s8.bDraft === 1 && s8.pinned === '["job_s3fbB"]', s8);
  // Without the mark (as if the wipe never finished): it runs once more, for A only; B and his per-person keys stay.
  await T.page.evaluate(([c, u]) => localStorage.removeItem('sr_wiped_' + c + '_' + u), [co.cid, co.tech.uid]);
  await T.page.reload({ waitUntil: 'load' });
  check('B: the app opens again after a reload (A\'s wipe re-run)', (await signInAgain(T.page, co.tech)) === 'ready');
  const s9 = await stateB();
  check('A\'s wipe again with B active: A\'s key gone, A\'s safety work kept; B work and per-person keys (pinned, sr_user) kept',
    !s9.aSentinel && s9.aPend === 1 && s9.aRt && s9.bRt && s9.bDraft === 1 && s9.pinned === '["job_s3fbB"]' && s9.user === co.tech.uid, s9);
  check('A\'s mark written again', (await T.page.evaluate(([c, u]) => localStorage.getItem('sr_wiped_' + c + '_' + u), [co.cid, co.tech.uid])) === 'left|' + (await E.read('companies/' + co.cid + '/members/' + co.tech.uid)).memberStateAt);

  // 9. In company B (A left): review W2 and owner decision h.
  //    W2: a waiting safety timeline entry whose write is refused BECAUSE of a pause (the retry runs before the member-doc
  //    listener ends the session) is NOT marked "refused for good": after Resume it is retried and sent.
  //    h: a red tag kept on the phone for a job given to someone else meanwhile: after Resume, Home says "You have saved
  //    safety work for a job that is no longer yours"; "Send to the office" sends it; the office sees it, reviews it and adds
  //    it to the job's timeline; it is gone from his phone.
  const W2 = 'immkept_s3fw2', JT = 'job_s3fbT', JG = 'job_s3fbG';
  const jobDoc = (tech) => ({ refNumber: 'JOB-B9', status: 'assigned', customerId: 'cust1', siteShort: '9 B Road, Testville', scheduledAt: E.iso(0, 15),
    durationMin: 60, tz: 'America/Toronto', createdAt: E.iso(-1), createdBy: coB.owner.name, technicianId: tech, priority: 'normal', requiredTrade: 'hvac',
    jobType: 'maintenance', leakTest: { status: 'not_set' } });
  await E.seed({ ['companies/' + coB.cid + '/jobs/' + JT]: jobDoc(co.tech.uid), ['companies/' + coB.cid + '/jobs/' + JG]: jobDoc(co.tech.uid),
    // His TSSA number in B too (as in A), so he is a G2 who may record red tags there (can.redTag: the retry runs for him).
    ['companies/' + coB.cid + '/members/' + co.tech.uid + '/private/main']: { email: co.tech.email, address: '2 Tech Street', tssaCertNumber: 'T-TECH-1', credentials: [] } });
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  await T.page.evaluate(([c, u, jg, png, kb]) => {
    localStorage.removeItem(kb); // step 8's B red tag (its job was never seeded): not part of this step
    localStorage.setItem('sr_rtdraft_s3fgone', JSON.stringify({ byId: u, cid: c, mode: 'live', jobId: jg, at: now(), by: 'Tariq Tech', hazardId: null,
      r: { rtv: 2, description: 'Cracked heat exchanger (s3f)', hazardLevel: 'immediate', tagOutcome: 'attached', shutoff: { appliance: true, at: now() } }, leave: null,
      items: [{ kind: 'photo', url: png, type: 'image/png', name: 'tag.png', label: 'Tag front', note: '' }, { kind: 'text', text: 'CO 410 ppm in the flue', label: 'Reading', note: '' }],
      itemsDropped: 0 }));
  }, [coB.cid, co.tech.uid, JG, PNG, kB.key]);
  // The pause, with the page open; the listener is held back so the retry runs first (as when its tick wins the race).
  await T.page.evaluate(() => SRS.memberState._stopWatch());
  const pB = await E.callFn('setMemberState', { cid: coB.cid, uid: co.tech.uid, action: 'pause' }, coB.owner);
  check('W2 setup: paused in B (page still open)', pB.body.result && pB.body.result.state === 'paused', pB.body);
  const w2 = await T.page.evaluate(async ([jid, nid, uid]) => {
    const x = { jid, note: 'W2 line (s3f)', by: 'Tariq Tech', byId: uid, keptId: 'hz_s3fw2', causeId: null, mode: 'live', ws: draftWs(), gen: PEND_GEN, loaded: true,
      eventAt: '', firstFailAt: new Date().toISOString(), skey: pendKey(jid, nid) };
    HZ_IMMLOG.set(nid, x); await pendSave(nid, x);
    const ok = await logEventOnce(jid, nid, 'hazard', { note: x.note, hzReportId: x.keptId }, true, x);
    const stored = await (await idb()).get('drafts', x.skey);
    return { ok, refused: !!x.refused, lineRefused: LINE_REFUSED.has(nid), stored: !!stored, storedRefused: !!(stored && stored.refused), retryRefused: !!(NOTE_RETRY.get(nid) || {}).refused };
  }, [JT, W2, co.tech.uid]);
  check('W2: the write refused by the pause is NOT marked refused for good (memory, retry state and the stored copy)',
    w2.ok === false && !w2.refused && !w2.lineRefused && w2.stored && !w2.storedRefused && !w2.retryRefused, w2);
  // Meanwhile the office gives job JG to someone else (the owner of B).
  await E.seed({ ['companies/' + coB.cid + '/jobs/' + JG]: Object.assign(jobDoc(coB.owner.uid), { lastTechId: co.tech.uid }) });
  // Now the page learns of the pause: wipe (safety work kept) and sign out.
  await T.page.evaluate(() => SRS.memberState.checkList());
  const noteB = await signedOutNote(T.page);
  check('W2: then his phone signs out as paused', noteB.startsWith('Your access to Test Co s3fb was paused by the owner.'), noteB);
  const keptB = await T.page.evaluate(async ([c, u, nid, jid]) => {
    const k = 'live|' + encodeURIComponent('c:' + c + ':' + u) + '|~pend|' + encodeURIComponent(jid) + '|' + encodeURIComponent('~nlog:' + nid);
    const d = await (await idb()).get('drafts', k);
    return { pend: !!d, refused: !!(d && d.refused), gone: localStorage.getItem('sr_rtdraft_s3fgone') != null };
  }, [coB.cid, co.tech.uid, W2, JT]);
  check('W2 / f: after the wipe the entry is still kept and NOT refused; the red tag for job JG is kept', keptB.pend && !keptB.refused && keptB.gone, keptB);
  const rB = await E.callFn('setMemberState', { cid: coB.cid, uid: co.tech.uid, action: 'resume' }, coB.owner);
  check('setup: resumed in B', rB.body.result && rB.body.result.state === 'active', rB.body);
  check('after Resume in B: his phone opens company B', (await signInAgain(T.page, co.tech)) === 'ready' && await T.page.evaluate((c) => SRS.session.cid === c, coB.cid));
  await T.page.waitForFunction((n) => HZ_IMMLOG.has(n) || NOTE_LOGGED.has(n), W2, { timeout: 20000 }).catch(() => null);
  const ld = await T.page.evaluate((n) => { const x = HZ_IMMLOG.get(n); return { loaded: !!x || NOTE_LOGGED.has(n), refused: !!(x && x.refused) }; }, W2);
  check('W2: after Resume the entry is back on the retry list, not refused', ld.loaded && !ld.refused, ld);
  // The retry (hzRelinkPending, what the sync tick runs) tries the write again. NOTE: the server build cannot write any
  // timeline line yet (src/server/js/head/03-values.js SERVER_TIME has only the access log; events' `at` waits for step
  // A5w-notes), so the server refuses this write for a real reason. Now he IS active and freshly signed in, so this true
  // refusal is marked "refused" (the normal path; the office is told). Once A5w-notes is built, the same retry sends it.
  let rt = null;
  for (let i = 0; i < 10 && !(rt && rt.tried); i++) {
    rt = await T.page.evaluate(async (n) => { await hzRelinkPending().catch(() => 0); const x = HZ_IMMLOG.get(n), st = NOTE_RETRY.get(n);
      return { tried: !!st || NOTE_LOGGED.has(n), logged: NOTE_LOGGED.has(n), refused: !!(x && x.refused), lineRefused: LINE_REFUSED.has(n) }; }, W2);
    if (!rt.tried) await new Promise((r) => setTimeout(r, 2000));
  }
  const ev = await E.read('companies/' + coB.cid + '/jobs/' + JT + '/events/' + W2);
  check('W2: after Resume the entry is retried; refused again now for a real reason (no timeline writes before A5w-notes) it IS marked refused for an active, freshly signed-in person',
    !!rt && rt.tried && (rt.logged ? !!ev : (rt.refused && rt.lineRefused && !ev)), { rt, ev });

  // Owner decision h: Home shows the card for the red tag whose job is no longer his.
  await T.page.evaluate(() => go('dashboard'));
  await T.page.waitForSelector('[data-keptsafety] [data-keptsend]', { timeout: 30000 }).catch(() => null);
  const kc = await T.page.evaluate(() => { const c = document.querySelector('[data-keptsafety]');
    return c ? { t: c.textContent.replace(/\s+/g, ' ').trim(), keys: [...c.querySelectorAll('[data-keptkey]')].map((x) => x.dataset.keptkey),
      listed: rtDrafts(() => true).map((d) => d.key) } : null; });
  check('h: Home says "You have saved safety work for a job that is no longer yours" with "Send to the office", for that red tag',
    !!kc && /You have saved safety work for a job that is no longer yours/.test(kc.t) && /Send to the office/.test(kc.t) && kc.keys.join() === 'sr_rtdraft_s3fgone', kc);
  check('h: that red tag is left out of the normal "Send saved red tag" lists (it would fail there)', !!kc && !kc.listed.includes('sr_rtdraft_s3fgone'), kc && kc.listed);
  await T.page.click('[data-keptsafety] [data-keptsend]');
  await T.page.waitForFunction(() => localStorage.getItem('sr_rtdraft_s3fgone') == null, null, { timeout: 30000 }).catch(() => null);
  const ksList = await E.list('companies/' + coB.cid + '/keptSafety');
  const ks = ksList[0] ? ksList[0].data : null;
  check('h: "Send to the office" sends it (server: his name, the job, the record, the reading, 1 photo; open)',
    ksList.length === 1 && ks.byId === co.tech.uid && ks.jobId === JG && ks.status === 'open' && /Cracked heat exchanger/.test(ks.recordJson)
      && ks.texts.length === 1 && ks.texts[0].text === 'CO 410 ppm in the flue' && ks.files.length === 1, ks);
  const after = await T.page.evaluate(() => ({ draft: localStorage.getItem('sr_rtdraft_s3fgone') != null, card: !!document.querySelector('[data-keptsafety]') }));
  check('h: then his draft is gone from the phone and the Home card with it', !after.draft && !after.card, after);
  // The office (B's owner) sees it on Home, reviews it (photo shown) and adds it to the job.
  const OB = await B.openAs(coB.owner, B.DESK);
  check('setup: B\'s owner opens the app', OB.state === 'ready', OB.state);
  await OB.page.evaluate(() => go('dashboard'));
  await OB.page.waitForSelector('[data-keptoffice] [data-keptopen]', { timeout: 30000 }).catch(() => null);
  const oc = await OB.page.evaluate(() => { const c = document.querySelector('[data-keptoffice]'); return c ? c.textContent.replace(/\s+/g, ' ').trim() : ''; });
  check('h: the office sees "Safety work sent from a worker\'s phone" with the job, red tag, IMMEDIATE and his name',
    /Safety work sent from a worker's phone/.test(oc) && /JOB-B9/.test(oc) && /Red tag/.test(oc) && /IMMEDIATE/.test(oc) && /Tariq Tech/.test(oc), oc);
  await OB.page.click('[data-keptoffice] [data-keptopen]');
  await OB.page.waitForSelector('[data-keptreview] [data-keptphoto] img', { timeout: 20000 }).catch(() => null);
  const rv = await OB.page.evaluate(() => { const b = document.querySelector('[data-keptreview]');
    return b ? { t: b.textContent.replace(/\s+/g, ' '), img: (b.querySelector('[data-keptphoto] img') || {}).src || '' } : null; });
  check('h: Review shows what was found, the reading, the level and the tag photo',
    !!rv && /Cracked heat exchanger \(s3f\)/.test(rv.t) && /CO 410 ppm in the flue/.test(rv.t) && /immediate/.test(rv.t) && rv.img.startsWith('data:image/png;base64,'), rv);
  await OB.page.click('[data-keptreview] [data-keptresolve]');
  const evId = 'keptsafety_' + ksList[0].id;
  let evG = null;
  for (let i = 0; i < 20 && !evG; i++) { evG = await E.read('companies/' + coB.cid + '/jobs/' + JG + '/events/' + evId); if (!evG) await new Promise((r) => setTimeout(r, 1000)); }
  const ks2 = await E.read('companies/' + coB.cid + '/keptSafety/' + ksList[0].id);
  check('h: "Reviewed — add to the job\'s timeline" writes the line on the job (his name as actor, the owner as recorder) and closes the item',
    !!evG && evG.type === 'hazard' && evG.byId === co.tech.uid && evG.recordedById === coB.owner.uid && /Cracked heat exchanger/.test(evG.note) && ks2.status === 'attached', { evG, ks2 });
  await OB.page.waitForFunction(() => !document.querySelector('[data-keptoffice] [data-keptitem]'), null, { timeout: 20000 }).catch(() => null);
  check('h: the office card shows no open item afterwards', await OB.page.evaluate(() => !document.querySelector('[data-keptoffice] [data-keptitem]')));
  check('h: never shown to a technician (the office list is refused for him)', /permission-denied/.test(await T.page.evaluate(async (c) => {
    try { await SRS.callable('keptSafetyOffice', { cid: c, op: 'list' }, { company: true }); return 'listed'; } catch (e) { return String(e.code); } }, coB.cid)));

  const errs = T.log.concat(O.log, OB.log).filter((l) => l.startsWith('pageerror'));
  check('no page errors', errs.length === 0, errs);
  await T.ctx.close(); await O.ctx.close(); await OB.ctx.close();
});
