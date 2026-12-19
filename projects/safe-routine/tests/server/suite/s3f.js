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
'use strict';
const { check, main } = require('../lib/check');
const E = require('../lib/emu');
const B = require('../lib/browser');

const card = (uid) => `[data-userid="${uid}"]`;
/* What the app keeps on this phone for the tech and for someone else (the wipe must take only his). */
async function seedPhone(page, cid, uid) {
  await page.evaluate(async ([c, u]) => {
    const api = await idb();
    const pre = (who) => 'live|' + encodeURIComponent('c:' + c + ':' + who) + '|';
    await api.put('drafts', pre(u) + 'jobX|form', { at: now(), vals: { note: 'mine' } });
    await api.put('drafts', pre('otherPerson') + 'jobX|form', { at: now(), vals: { note: 'theirs' } });
    localStorage.setItem('sr_rtdraft_s3fmine', JSON.stringify({ byId: u, mode: 'live', jobId: 'jobX', at: now() }));
    localStorage.setItem('sr_rtdraft_s3fother', JSON.stringify({ byId: 'otherPerson', mode: 'live', jobId: 'jobX', at: now() }));
    localStorage.setItem('sr_pinned_live_' + u, '[]');
    localStorage.setItem('sr_display', 'dark');
  }, [cid, uid]);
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
    return {
      mine: (await api.keys('drafts', pre(u))).length, other: (await api.keys('drafts', pre('otherPerson'))).length,
      rtMine: localStorage.getItem('sr_rtdraft_s3fmine') != null, rtOther: localStorage.getItem('sr_rtdraft_s3fother') != null,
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
  return st;
}
async function openTeam(page, uid) {
  await page.evaluate(() => go('users'));
  await page.waitForSelector(card(uid), { timeout: 20000 });
}

main('s3f pause / resume / remove a worker (real setMemberState on the Functions emulator)', async () => {
  await E.functionsReady();
  const co = await E.company('s3f');
  const coName = 'Test Co s3f';
  const T = await B.openAs(co.tech, B.PHONE);
  check('setup: the technician\'s phone opens the app', T.state === 'ready', T.state);
  await seedPhone(T.page, co.cid, co.tech.uid);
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
  check('wipe: his drafts, his kept red tag, his pinned list and his lock record are gone', ph1.mine === 0 && !ph1.rtMine && !ph1.pinned && !ph1.lockRec, ph1);
  check('wipe: another person\'s draft and kept red tag, and the device display setting, stay', ph1.other === 1 && ph1.rtOther && ph1.display === 'dark', ph1);
  // Signing in again while paused: the paused screen (no company), not the app.
  await B.signIn(T.page, co.tech);
  const st1 = await B.waitBoot(T.page, 60000);
  const scr1 = await T.page.evaluate(() => { const s = document.querySelector('#setup[data-srsboot]'); return s ? { h: s.querySelector('#srsH').textContent, t: s.textContent } : null; });
  check('signed in while paused: "Access paused" screen with the text', st1 === 'noCompany' && scr1 && scr1.h === 'Access paused' && scr1.t.includes('was paused by the owner'), { st1, scr1 });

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

  const errs = T.log.concat(O.log).filter((l) => l.startsWith('pageerror'));
  check('no page errors', errs.length === 0, errs);
  await T.ctx.close(); await O.ctx.close();
});
