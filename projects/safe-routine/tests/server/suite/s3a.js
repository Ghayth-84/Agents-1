// s3a: sign-in screens of step A3 (server build). Sign in with the form (wrong password, then right), "Forgot password"
// (same answer for an unknown email), "Verify your email" (nothing loads until verified; resend; Continue), sign out,
// the person pickers taken off, Team → "Invite person", the drafts key part (draftWs) and the access log sending only
// the signed-in person's own lines (SR24).
'use strict';
const { check, main } = require('../lib/check');
const E = require('../lib/emu');
const B = require('../lib/browser');

const EXAMPLE = /JOB-10(0[1-9]|10)\b|Jordan Cole|Priya Nandan|Marcus Ibe/;
const loaded = (page) => page.evaluate(() => ({ mode, users: S.users.length, jobs: S.jobs.length, userId: S.userId, text: document.body.innerText }));
const msg = (page, sel) => page.evaluate((s) => { const m = document.querySelector(s + ' [data-msg]'); return m && !m.hidden ? m.textContent.trim() : ''; }, sel);
async function fillSubmit(page, formSel, values) {
  await page.evaluate(([s, v]) => {
    const f = document.querySelector(s);
    for (const [k, x] of Object.entries(v)) f.querySelector('[name=' + k + ']').value = x;
    f.requestSubmit();
  }, [formSel, values]);
}

main('s3a sign-in screens, verify email, pickers, hooks', async () => {
  const co = await E.company('s3a');

  // 1. The sign-in form: a wrong password, then the right one (UI only), then the lock setup and the app.
  {
    const { page, ctx, log } = await B.open(B.PHONE);
    const st0 = await B.waitBoot(page, 30000, true);
    check('signed out: the sign-in form shows', st0 === 'signedOut' && await page.locator('form[data-srsauth=signin] #srEmail').isVisible(), st0);
    const l0 = await loaded(page);
    check('signed out: no data, no example data', l0.mode !== 'preview' && !l0.users && !l0.jobs && !EXAMPLE.test(l0.text), l0.mode);
    await fillSubmit(page, 'form[data-srsauth=signin]', { email: co.owner.email, password: 'wrong-password-123' });
    await page.waitForFunction(() => { const m = document.querySelector('form[data-srsauth=signin] [data-msg]'); return m && !m.hidden && /\S/.test(m.textContent) && !/…/.test(m.textContent); }, null, { timeout: 15000 });
    const m1 = await msg(page, 'form[data-srsauth=signin]');
    check('wrong password: "Email or password is wrong."', m1 === 'Email or password is wrong.', m1);
    check('wrong password: still signed out, no data', (await B.bootState(page)) === 'signedOut' && !(await loaded(page)).users);
    await fillSubmit(page, 'form[data-srsauth=signin]', { email: co.owner.email, password: co.owner.password });
    const st = await B.afterSignIn(page);
    const a = await loaded(page);
    check('right password (form): lock setup, then ready with the company data', st === 'ready' && a.mode === 'live' && a.userId === co.owner.uid && a.jobs === 1, { st, a: { mode: a.mode, userId: a.userId, jobs: a.jobs } });

    // 2. Pickers, "Signed in as", Team → "Invite person", draftWs.
    const p = await page.evaluate(() => { drawSide(); openMoreSheet(navFor(S.role).slice(4)); const r = {
      roleSel: !!document.getElementById('roleSel'), roleSel2: !!document.getElementById('roleSel2'),
      signedIn: [...document.querySelectorAll('[data-signedin]')].map((x) => x.textContent.replace(/\s+/g, ' ').trim()),
      viewingAs: [...document.querySelectorAll('label')].some((x) => /Viewing as/.test(x.textContent)) }; closeOverlay(); return r; });
    check('person pickers gone (#roleSel, #roleSel2), no "Viewing as" label', !p.roleSel && !p.roleSel2 && !p.viewingAs, p);
    check('"Signed in as <email>" shown in their place', p.signedIn.length >= 1 && p.signedIn.every((t) => t.includes(co.owner.email)), p.signedIn);
    const su = await page.evaluate((t) => ({ other: setUser(t), me: S.userId }), co.tech.uid);
    check('setUser(another person) refused; still the signed-in person', su.other === false && su.me === co.owner.uid, su);
    await page.evaluate(() => go('users')); /* go() paints in a view transition (async) */
    await page.waitForFunction(() => document.querySelector('#main #add'), null, { timeout: 15000 }).catch(() => null);
    const team = await page.evaluate(() => { const b = document.querySelector('#main #add'); return b ? b.textContent.trim() : null; });
    check('Team button says "Invite person"', team === 'Invite person', team);
    const ws = await page.evaluate(() => ({ ws: draftWs(), sc: draftScope() }));
    check('drafts key part = company + signed-in person', ws.ws === 'c:' + co.cid + ':' + co.owner.uid && ws.sc.ws === ws.ws && ws.sc.user === co.owner.uid, ws);

    // 3. Access log: only the signed-in person's own queued lines are sent.
    const ax = await page.evaluate(async ([me, other]) => {
      const mk = (by, n) => { const r = axRec('view', { view: 'test-' + n }); r.byId = by; return r; };
      const idMine = 'ax_test_mine_' + Date.now().toString(36), idOther = 'ax_test_other_' + Date.now().toString(36);
      axQAdd(idOther, mk(other, 'other')); axQAdd(idMine, mk(me, 'mine'));
      const mineOk = axLineMine(axQ().find((x) => x.id === idMine)), otherOk = axLineMine(axQ().find((x) => x.id === idOther));
      await axFlush(true);
      const q = axQ();
      return { idMine, idOther, mineOk, otherOk, mineQueued: q.some((x) => x.id === idMine), otherQueued: q.some((x) => x.id === idOther), otherTried: !!(q.find((x) => x.id === idOther) || {}).tr };
    }, [co.owner.uid, co.tech.uid]);
    check('access log: axLineMine true for own line, false for another person\'s', ax.mineOk === true && ax.otherOk === false, ax);
    check('access log: the other person\'s line stays queued and is never tried', ax.otherQueued && !ax.otherTried, ax);
    const srv = await E.list('companies/' + co.cid + '/accesslog').catch((e) => 'error ' + e.message);
    const ids = Array.isArray(srv) ? srv.map((d) => d.id) : [];
    check('access log: the other person\'s line never reached the server', Array.isArray(srv) && !ids.includes(ax.idOther), { srv: Array.isArray(srv) ? ids : srv });
    console.log('   (own line ' + (ax.mineQueued ? 'still queued (the accesslog rules decide; not part of this check)' : 'sent and taken off the queue') + ')');

    // 4. Sign out from the side card: back to the sign-in form, nothing loaded; the lock record is gone.
    await page.evaluate(() => { drawSide(); document.querySelector('#side [data-signoutbtn]').click(); });
    await page.waitForFunction(() => window.SRS && SRS.bootState === 'signedOut', null, { timeout: 30000 });
    const so = await loaded(page);
    check('sign out: back to the sign-in form, no data', !so.users && !so.jobs && await page.locator('form[data-srsauth=signin]').count() === 1, so.mode);
    const lockRec = await page.evaluate((k) => new Promise((res) => { const r = indexedDB.open('sr_lock', 1); r.onsuccess = () => { const g = r.result.transaction('locks').objectStore('locks').get(k); g.onsuccess = () => res(!!g.result); g.onerror = () => res('err'); }; r.onerror = () => res('err'); }), co.owner.uid + '|' + co.cid);
    check('sign out: this person\'s lock record on this device is removed', lockRec === false, lockRec);
    check('no page errors', !log.some((l) => l.startsWith('pageerror')), log.filter((l) => l.startsWith('pageerror')));
    await ctx.close();
  }

  // 5. Forgot password: a reset email for a real account; the same answer for an unknown email; a bad email refused.
  {
    const { page, ctx } = await B.open(B.PHONE);
    await B.waitBoot(page, 30000, true);
    await page.click('[data-forgot]');
    check('forgot password: the reset form shows', (await B.bootState(page)) === 'forgotPassword');
    const sel = 'form[data-srsauth=forgot]';
    const waitMsg = () => page.waitForFunction((s) => { const m = document.querySelector(s + ' [data-msg]'); return m && !m.hidden && m.textContent.trim(); }, sel, { timeout: 15000 });
    await fillSubmit(page, sel, { email: 'not-an-email' }); await waitMsg();
    check('forgot password: a bad email is refused', /valid email/.test(await msg(page, sel)));
    const before = (await E.oobCodes(co.tech.email)).filter((c) => c.requestType === 'PASSWORD_RESET').length;
    await page.evaluate((s) => { document.querySelector(s + ' [data-msg]').hidden = true; }, sel);
    await fillSubmit(page, sel, { email: co.tech.email }); await waitMsg();
    const mReal = await msg(page, sel);
    const after = (await E.oobCodes(co.tech.email)).filter((c) => c.requestType === 'PASSWORD_RESET').length;
    check('forgot password: a reset email is made for the account', after === before + 1, { before, after });
    await page.evaluate((s) => { document.querySelector(s + ' [data-msg]').hidden = true; }, sel);
    await fillSubmit(page, sel, { email: 'nobody.' + Date.now() + '@example.test' }); await waitMsg();
    const mNone = await msg(page, sel);
    check('forgot password: the same answer for an unknown email', mReal === mNone && /If an account exists/.test(mReal), { mReal, mNone });
    await page.click(sel + ' [data-back]');
    check('forgot password: Back returns to sign-in', (await B.bootState(page)) === 'signedOut');
    await ctx.close();
  }

  // 6. Verify your email: an unverified member loads nothing; resend makes an email; Continue opens after verifying.
  {
    const u = await E.account('Vera Unverified', { verified: false });
    u.name = 'Vera Unverified';
    await E.seed({
      ['companies/' + co.cid + '/members/' + u.uid]: { name: u.name, role: 'technician', active: true, trade: 'hvac', gasLicence: 'G2', tssaOnFile: true, createdAt: E.iso(-2), roleLogId: 'seed' },
      ['companies/' + co.cid + '/members/' + u.uid + '/private/main']: { email: u.email, address: '', tssaCertNumber: '', credentials: [] },
      ['userCompanies/' + u.uid]: { companies: { [co.cid]: { role: 'technician', active: true } } },
    });
    const { page, ctx, log } = await B.open(B.PHONE);
    await B.waitBoot(page, 30000, true);
    await B.signIn(page, u);
    const st = await B.waitBoot(page);
    const l = await loaded(page);
    check('unverified email: stops on "Verify your email", nothing loaded', st === 'verifyEmail' && !l.users && !l.jobs && l.mode !== 'live', { st, mode: l.mode });
    const before = (await E.oobCodes(u.email)).filter((c) => c.requestType === 'VERIFY_EMAIL').length;
    await page.click('[data-resend]');
    await page.waitForFunction(() => { const m = document.querySelector('#setup [data-msg]') || document.querySelector('[data-msg]'); return m && !m.hidden && m.textContent.trim(); }, null, { timeout: 15000 });
    const after = (await E.oobCodes(u.email)).filter((c) => c.requestType === 'VERIFY_EMAIL').length;
    check('verify: "Send the email again" makes a verify email (button then waits)', after === before + 1 && await page.locator('[data-resend]').isDisabled(), { before, after });
    await page.click('[data-continue]');
    await page.waitForFunction(() => /Not verified yet/.test(document.body.innerText), null, { timeout: 15000 });
    check('verify: Continue before verifying says "Not verified yet"', (await B.bootState(page)) === 'verifyEmail');
    await E.setVerified(u.uid, true);
    await page.click('[data-continue]');
    await page.waitForFunction(() => SRS.bootState !== 'verifyEmail', null, { timeout: 30000 }).catch(() => null);
    const st2 = await B.afterSignIn(page);
    const l2 = await loaded(page);
    check('verify: after verifying, Continue goes on to the lock and the app', st2 === 'ready' && l2.userId === u.uid && l2.mode === 'live', { st2, userId: l2.userId });
    check('verify: no page errors', !log.some((x) => x.startsWith('pageerror')), log.filter((x) => x.startsWith('pageerror')));
    await ctx.close();
  }
});
