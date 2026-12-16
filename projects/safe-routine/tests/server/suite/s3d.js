// s3d: "I have an invite code" (redeemInvite) and Team → "Invite person" (createInvite), step A3.
// The two callable functions are NOT built yet (server/functions belongs to another step), so this suite answers them
// itself: Playwright fulfils the requests to the functions emulator address (127.0.0.1:5101, region
// northamerica-northeast2) with the callable protocol ({data} in, {result} or {error:{status}} out). It tests the
// page's side only: what it sends, the checks before sending, and what it shows for each answer.
'use strict';
const { check, main } = require('../lib/check');
const E = require('../lib/emu');
const B = require('../lib/browser');

const FN = '/' + E.PROJECT + '/northamerica-northeast2/';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
const HTTP = { NOT_FOUND: 404, FAILED_PRECONDITION: 400, PERMISSION_DENIED: 403, ALREADY_EXISTS: 409, INVALID_ARGUMENT: 400, RESOURCE_EXHAUSTED: 429, INTERNAL: 500 };

/* A stub callable server. handler(name, data, headers) -> {result} | {error:'STATUS'} | 'abort'. */
function stub(handler) {
  const calls = [];
  const fulfil = async (u, req) => {
    if (u.host !== '127.0.0.1:5101' || !u.pathname.startsWith(FN)) return null;
    if (req.method() === 'OPTIONS') return { status: 204, headers: CORS, body: '' };
    const name = u.pathname.slice(FN.length);
    let data = null; try { data = JSON.parse(req.postData() || '{}').data; } catch (e) { /* keep null */ }
    const headers = req.headers();
    calls.push({ name, data, auth: headers.authorization || null });
    const a = await handler(name, data, headers);
    if (a === 'abort') return null; /* the route then aborts it: like a lost connection */
    if (a.error) return { status: HTTP[a.error] || 400, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify({ error: { status: a.error, message: 'server text the page must not show' } }) };
    return { status: 200, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify({ result: a.result }) };
  };
  return { calls, fulfil };
}
const msg = (page, sel) => page.evaluate((s) => { const m = document.querySelector(s + ' [data-msg]'); return m && !m.hidden ? m.textContent.trim() : ''; }, sel);
async function submit(page, sel, values) {
  await page.evaluate(([s, v]) => { const f = document.querySelector(s); f.querySelector('[data-msg]').hidden = true; for (const [k, x] of Object.entries(v)) f.querySelector('[name=' + k + ']').value = x; f.requestSubmit(); }, [sel, values]);
  await page.waitForFunction((s) => { const f = document.querySelector(s); if (!f) return true; const m = f.querySelector('[data-msg]'); return m && !m.hidden && m.textContent.trim(); }, sel, { timeout: 30000 }).catch(() => null);
}
/* Make the account a real redeemInvite would make (email not verified yet), and its membership. */
async function makeAccount(co, data) {
  const r = await fetch('http://' + E.HOSTS.auth + '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + E.CFG.apiKey, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: data.email, password: data.password, returnSecureToken: true }) });
  const j = await r.json();
  if (!j.localId) throw new Error('signUp failed ' + JSON.stringify(j));
  await E.seed({
    ['companies/' + co.cid + '/members/' + j.localId]: { name: data.name, role: 'technician', active: true, trade: 'hvac', gasLicence: 'G2', tssaOnFile: true, createdAt: E.iso(0), roleLogId: 'seed' },
    ['companies/' + co.cid + '/members/' + j.localId + '/private/main']: { email: data.email, address: '', tssaCertNumber: '', credentials: [] },
    ['userCompanies/' + j.localId]: { companies: { [co.cid]: { role: 'technician', active: true } } },
  });
  return j.localId;
}

main('s3d invite codes (stubbed callable functions)', async () => {
  const co = await E.company('s3d');
  const RSEL = 'form[data-srsauth=redeem]';
  const email = 'newbie.' + Date.now().toString(36) + '@example.test', password = 'a-long-pass-123';
  let answer = { error: 'NOT_FOUND' }, uid = null;
  const S = stub(async (name, data) => {
    if (name !== 'redeemInvite') return { error: 'NOT_FOUND' };
    if (answer === 'make') { uid = await makeAccount(co, data); return { result: { ok: true } }; }
    return answer;
  });
  const { page, ctx, log } = await B.open(B.PHONE, { fulfil: S.fulfil });
  await B.waitBoot(page, 30000, true);
  await page.click('[data-invite]');
  check('"I have an invite code" opens the join form', (await B.bootState(page)) === 'redeemInvite');

  // 1. Checks before sending: nothing is sent.
  const good = { code: 'ABCD-2345', email, name: 'Nina Newbie', password, password2: password };
  const bad = [
    [{ code: 'a!' }, /invite code/], [{ email: 'nope' }, /valid email/], [{ name: '  ' }, /full name/],
    [{ password: 'short-pw1', password2: 'short-pw1' }, /at least 10/], [{ password: 'x'.repeat(129), password2: 'x'.repeat(129) }, /at most 128/],
    [{ password2: 'something-else-1' }, /not the same/],
  ];
  for (const [chg, rx] of bad) {
    await submit(page, RSEL, Object.assign({}, good, chg));
    const m = await msg(page, RSEL);
    check('join form refuses before sending: ' + rx.source, rx.test(m), m);
  }
  check('join form: nothing sent for a refused form', S.calls.length === 0, S.calls.length);

  // 2. Each server answer gives its own message; the server's text is never shown; still signed out.
  const answers = [
    ['NOT_FOUND', /not valid/], ['FAILED_PRECONDITION', /already used or has expired/], ['PERMISSION_DENIED', /another email/],
    ['ALREADY_EXISTS', /already exists\. Sign in/], ['INVALID_ARGUMENT', /did not accept/], ['RESOURCE_EXHAUSTED', /Too many tries/], ['INTERNAL', /Try signing in with this email and password first/],
  ];
  for (const [st, rx] of answers) {
    answer = { error: st };
    await submit(page, RSEL, good);
    const m = await msg(page, RSEL);
    check('redeemInvite ' + st + ': ' + rx.source, rx.test(m) && !/server text/.test(m) && (await B.bootState(page)) === 'redeemInvite', m);
  }
  answer = 'abort';
  await submit(page, RSEL, good);
  const mAbort = await msg(page, RSEL);
  check('redeemInvite connection lost: "try signing in first" (the invite may be used), still on the form', /signing in with this email/.test(mAbort) && (await B.bootState(page)) === 'redeemInvite', mAbort);
  console.log('   (connection lost shows: "' + mAbort + '")');
  const last = S.calls[S.calls.length - 1];
  check('redeemInvite gets {code, email, name, password}, no sign-in token', last && last.name === 'redeemInvite' && last.data.code === good.code && last.data.email === email && last.data.name === good.name && last.data.password === password && !last.auth && Object.keys(last.data).sort().join() === 'code,email,name,password', last);

  // 3. Success: the page signs in with the new password; the email is not verified yet, so the verify screen shows
  //    and sends the first verify email by itself; after verifying, the lock setup and the app.
  answer = 'make';
  await page.evaluate(([s, v]) => { const f = document.querySelector(s); for (const [k, x] of Object.entries(v)) f.querySelector('[name=' + k + ']').value = x; f.requestSubmit(); }, [RSEL, good]);
  const st = await page.waitForFunction(() => SRS.bootState === 'verifyEmail', null, { timeout: 30000 }).then(() => 'verifyEmail', () => null);
  check('redeemed: signed in, "Verify your email", nothing loaded', st === 'verifyEmail' && uid && await page.evaluate((u) => SRS.auth().currentUser && SRS.auth().currentUser.uid === u && !S.jobs.length && !S.users.length, uid), st);
  await page.waitForTimeout(1500);
  const sent = (await E.oobCodes(email)).filter((c) => c.requestType === 'VERIFY_EMAIL').length;
  check('redeemed: the first verify email is sent by itself', sent === 1, sent);
  await E.setVerified(uid, true);
  await page.click('[data-continue]');
  await page.waitForFunction(() => SRS.bootState !== 'verifyEmail', null, { timeout: 30000 }).catch(() => null);
  const st2 = await B.afterSignIn(page);
  check('redeemed + verified: lock setup, then the app as the new person', st2 === 'ready' && await page.evaluate((u) => S.userId === u && mode === 'live', uid), st2);
  check('join: no page errors', !log.some((l) => l.startsWith('pageerror')), log.filter((l) => l.startsWith('pageerror')));
  await ctx.close();

  // 4. Team → "Invite person" (owner): createInvite gets {cid, email, name, role} with the owner's token; shows the code.
  {
    let ans = { result: { code: 'K7QX-93MZ', expiresAt: E.iso(7) } };
    const C = stub(async (name) => (name === 'createInvite' ? ans : { error: 'NOT_FOUND' }));
    const { page: p, ctx: c2, log: log2 } = await B.openAs(co.owner, B.DESK, { fulfil: C.fulfil });
    await p.evaluate(() => go('users'));
    await p.waitForFunction(() => document.querySelector('#main #add'), null, { timeout: 15000 });
    await p.click('#main #add');
    const ISEL = 'form[data-srsauth=invite]';
    await p.waitForSelector(ISEL, { timeout: 10000 });
    await submit(p, ISEL, { name: '', email: 'x@example.test' });
    check('invite form refuses before sending (no name)', /full name/.test(await msg(p, ISEL)) && C.calls.length === 0);
    const roles = await p.evaluate((s) => [...document.querySelectorAll(s + ' [name=role] option')].map((o) => o.value), ISEL);
    check('invite form: the role list has no "owner" (an invite never gives the owner role)', roles.length > 0 && !roles.includes('owner') && roles.includes('technician'), roles);
    await p.evaluate((s) => { const sel = document.querySelector(s + ' [name=role]'); const o = document.createElement('option'); o.value = 'owner'; sel.appendChild(o); sel.value = 'owner'; }, ISEL);
    await submit(p, ISEL, { name: 'Oscar Owner', email: 'oscar@example.test' });
    check('invite form: a forced "owner" role is refused before sending', /Choose a role/.test(await msg(p, ISEL)) && C.calls.length === 0);
    await p.evaluate((s) => { document.querySelector(s + ' [name=role]').value = 'dispatcher'; }, ISEL);
    await p.evaluate(([s, v]) => { const f = document.querySelector(s); for (const [k, x] of Object.entries(v)) f.querySelector('[name=' + k + ']').value = x; f.requestSubmit(); }, [ISEL, { name: 'Dina Dispatch', email: 'dina@example.test' }]);
    const code = await p.waitForFunction(() => { const b = document.querySelector('[data-invitecode]'); return b && b.textContent.trim(); }, null, { timeout: 30000 }).then((h) => h.jsonValue(), () => null);
    const call = C.calls[C.calls.length - 1];
    check('createInvite gets {cid, email, name, role} with the owner\'s sign-in token', call && call.name === 'createInvite' && call.data.cid === co.cid && call.data.email === 'dina@example.test'
      && call.data.name === 'Dina Dispatch' && call.data.role === 'dispatcher' && /^Bearer \S+/.test(call.auth || ''), call);
    check('the invite code is shown once made', code === 'K7QX-93MZ', code);
    await p.evaluate(() => closeOverlay());
    ans = { error: 'PERMISSION_DENIED' };
    await p.click('#main #add');
    await p.waitForSelector(ISEL, { timeout: 10000 });
    await submit(p, ISEL, { name: 'Dina Dispatch', email: 'dina2@example.test' });
    const m = await msg(p, ISEL);
    check('createInvite refused: "Only an owner can invite people." (no server text)', /Only an owner/.test(m) && !/server text/.test(m), m);
    check('invite: no page errors', !log2.some((l) => l.startsWith('pageerror')), log2.filter((l) => l.startsWith('pageerror')));
    await c2.close();
  }
});
