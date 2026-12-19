// s3d: "I have an invite code" (redeemInvite) and Team → "Invite person" (createInvite), step A3.
// The page talks to the REAL callable functions (server/functions) on the Functions emulator (127.0.0.1:5101, region
// northamerica-northeast2): each server answer is made for real (an unknown code, a canceled invite, another email, an
// existing account, a too-long name, 10 failed tries). Only two answers the real server can not give on purpose are
// still answered here by Playwright (opts.block + opts.fulfil): "internal" and a lost connection.
'use strict';
const { check, main } = require('../lib/check');
const E = require('../lib/emu');
const B = require('../lib/browser');

const FN = '/' + E.PROJECT + '/' + E.FN_REGION + '/';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
const HTTP = { INTERNAL: 500, PERMISSION_DENIED: 403, UNAVAILABLE: 503 };
/* Owner decision Dec 19 2026 (exact text). */
const BUSY = 'This invite is busy right now. Wait about 2 minutes, then try again with the same code.';
const CODE_RE = /^([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{4}$/;
const isFn = (u) => u.host === E.HOSTS.functions && u.pathname.startsWith(FN);

/* Callable traffic of a page: every request to the Functions emulator (real or stubbed). Stub mode: when stub.answer
   is set, the requests are answered here ({error:'STATUS', details?} or 'abort', or {result, delay?}: a success answer
   after delay ms); else they reach the real functions. */
function watch(page) {
  const calls = [];
  page.on('request', (req) => {
    const u = new URL(req.url());
    if (!isFn(u) || req.method() !== 'POST') return;
    let data = null; try { data = JSON.parse(req.postData() || '{}').data; } catch (e) { /* keep null */ }
    calls.push({ name: u.pathname.slice(FN.length), data, auth: req.headers().authorization || null });
  });
  return calls;
}
function stubber() {
  const st = { answer: null, only: null }; /* only: stub just this function (others reach the real server) */
  const hit = (u) => st.answer != null && isFn(u) && (!st.only || u.pathname === FN + st.only);
  st.block = hit;
  st.fulfil = async (u, req) => {
    if (!hit(u)) return null;
    if (req.method() === 'OPTIONS') return { status: 204, headers: CORS, body: '' };
    const a = st.answer; /* kept: the test may change st.answer while this one waits */
    if (a === 'abort') return null; /* the route then aborts it: like a lost connection */
    if (a.delay) await new Promise((r) => setTimeout(r, a.delay));
    if (a.result) return { status: 200, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify({ result: a.result }) };
    const error = { status: a.error, message: 'server text the page must not show' };
    if (a.details) error.details = a.details;
    return { status: HTTP[a.error] || 400, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify({ error }) };
  };
  return st;
}
const msg = (page, sel) => page.evaluate((s) => { const m = document.querySelector(s + ' [data-msg]'); return m && !m.hidden ? m.textContent.trim() : ''; }, sel);
async function submit(page, sel, values) {
  await page.evaluate(([s, v]) => { const f = document.querySelector(s); f.querySelector('[data-msg]').hidden = true; for (const [k, x] of Object.entries(v)) f.querySelector('[name=' + k + ']').value = x; f.requestSubmit(); }, [sel, values]);
  await page.waitForFunction((s) => { const f = document.querySelector(s); if (!f) return true; const m = f.querySelector('[data-msg]'); return m && !m.hidden && m.textContent.trim(); }, sel, { timeout: 30000 }).catch(() => null);
}
const newEmail = (p) => p + '.' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + '@example.test';
/* A real invite made by the owner through the real createInvite. */
async function invite(co, email, role = 'technician') {
  const r = await E.callFn('createInvite', { cid: co.cid, email, name: 'Invited ' + role, role }, co.owner);
  if (!r.body.result) throw new Error('createInvite failed: ' + JSON.stringify(r.body));
  return r.body.result;
}
async function uidOf(email) {
  const j = await E.authAdmin('/accounts:lookup', { email: [email] });
  return j.users && j.users[0] ? j.users[0] : null;
}

main('s3d invite codes (real callable functions on the Functions emulator)', async () => {
  await E.functionsReady();
  const co = await E.company('s3d');
  const RSEL = 'form[data-srsauth=redeem]';
  const email = newEmail('newbie'), password = 'a-long-pass-123';
  const S = stubber();
  const { page, ctx, log } = await B.open(B.PHONE, { block: S.block, fulfil: S.fulfil });
  const calls = watch(page);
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
  check('join form: nothing sent for a refused form', calls.length === 0, calls.length);

  // 2. Each REAL server answer gives its own message; the server's text is never shown; still signed out. Each case
  //    has its own email (failed tries are counted per email).
  const canceledEmail = newEmail('canceled'), wrongEmail = newEmail('wrong'), existsEmail = newEmail('exists'), longEmail = newEmail('long'), limitEmail = newEmail('limit');
  const canceled = await invite(co, canceledEmail);
  const list = await E.callFn('listInvites', { cid: co.cid }, co.owner);
  const canceledId = ((list.body.result || {}).invites || []).find((x) => x.email === canceledEmail).id;
  const cx = await E.callFn('cancelInvite', { cid: co.cid, inviteId: canceledId }, co.owner);
  check('setup: the owner cancels an invite (real cancelInvite)', cx.body.result && cx.body.result.canceled === true, cx.body);
  const forOther = await invite(co, newEmail('someoneelse'));
  const forExisting = await invite(co, existsEmail);
  {
    const r = await fetch('http://' + E.HOSTS.auth + '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + E.CFG.apiKey, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: existsEmail, password: 'existing-pass-1', returnSecureToken: true }) });
    check('setup: an account already exists for one invited email', r.ok);
  }
  const forLong = await invite(co, longEmail);
  // Failed tries count for an email only when the code is a REAL invite's (review W4): 10 tries of another person's
  // code with limitEmail fill that email's counter.
  for (let i = 0; i < 10; i++) await E.callFn('redeemInvite', { code: forOther.code, email: limitEmail, name: 'X', password }, null);
  const answers = [
    ['NOT_FOUND (unknown code)', { code: 'ABCD-2345', email: newEmail('unknown') }, /not valid/],
    ['FAILED_PRECONDITION (canceled invite)', { code: canceled.code, email: canceledEmail }, /already used or has expired/],
    ['PERMISSION_DENIED (invite for another email)', { code: forOther.code, email: wrongEmail }, /another email/],
    ['ALREADY_EXISTS (account exists)', { code: forExisting.code, email: existsEmail }, /already exists\. Sign in/],
    ['INVALID_ARGUMENT (name over 100)', { code: forLong.code, email: longEmail, name: 'N'.repeat(101) }, /did not accept/],
    ['RESOURCE_EXHAUSTED (10 failed tries for this email)', { code: forOther.code, email: limitEmail }, /Too many tries/],
  ];
  for (const [what, chg, rx] of answers) {
    const before = calls.length;
    await submit(page, RSEL, Object.assign({}, good, chg));
    const m = await msg(page, RSEL);
    check('redeemInvite ' + what + ': ' + rx.source, rx.test(m) && !/server text/.test(m) && (await B.bootState(page)) === 'redeemInvite' && calls.length === before + 1, m);
  }
  // A join with the same code is still running (a fresh lock, real server): failed-precondition with details.reason
  // "busy" -> the busy text (owner decision Dec 19 2026), not "already used".
  {
    const busyEmail = newEmail('busy');
    const busyInv = await invite(co, busyEmail);
    const row = (await E.list('invites')).find((d) => d.data.email === busyEmail);
    await E.seed({ ['invites/' + row.id]: Object.assign({}, row.data, { status: 'redeeming', redeemToken: 'running-try', redeemMode: 'new', redeemUid: 'busyuid' + Date.now().toString(36),
      redeemStartedAt: { $ts: new Date(Date.now() - 5000).toISOString() } }) });
    const before = calls.length;
    await submit(page, RSEL, Object.assign({}, good, { code: busyInv.code, email: busyEmail }));
    const m = await msg(page, RSEL);
    check('redeemInvite FAILED_PRECONDITION on a live lock (real, details.reason "busy"): the busy text', m === BUSY && calls.length === before + 1 && (await B.bootState(page)) === 'redeemInvite', m);
  }
  check('no account was made by the refused redeems', !(await uidOf(wrongEmail)) && !(await uidOf(longEmail)) && !(await uidOf(limitEmail)) && !(await uidOf(canceledEmail)));
  // The two answers the real server can not give on purpose: stubbed here.
  S.answer = { error: 'INTERNAL' };
  await submit(page, RSEL, good);
  const mInt = await msg(page, RSEL);
  check('redeemInvite INTERNAL (stubbed): /Try signing in with this email and password first/', /Try signing in with this email and password first/.test(mInt) && !/server text/.test(mInt) && (await B.bootState(page)) === 'redeemInvite', mInt);
  S.answer = { error: 'UNAVAILABLE' };
  await submit(page, RSEL, good);
  const mUna = await msg(page, RSEL);
  check('redeemInvite UNAVAILABLE (stubbed; a kept lock or HTTP 503): the busy text, never "was not used"', mUna === BUSY && !/not used/.test(mUna), mUna);
  S.answer = 'abort';
  await submit(page, RSEL, good);
  const mAbort = await msg(page, RSEL);
  check('redeemInvite connection lost (stubbed): "try signing in first" (the invite may be used), still on the form', /signing in with this email/.test(mAbort) && (await B.bootState(page)) === 'redeemInvite', mAbort);
  console.log('   (connection lost shows: "' + mAbort + '")');
  S.answer = null;
  const last = calls[calls.length - 1];
  check('redeemInvite gets {code, email, name, password}, no sign-in token', last && last.name === 'redeemInvite' && last.data.code === good.code && last.data.email === email && last.data.name === good.name && last.data.password === password && !last.auth && Object.keys(last.data).sort().join() === 'code,email,name,password', last);

  // 3. Success with a REAL invite: the function makes the account and the membership; the page signs in with the new
  //    password; the email is not verified yet, so the verify screen shows and sends the first verify email by itself;
  //    after verifying, the lock setup and the app.
  const real = await invite(co, email, 'technician');
  check('the owner\'s invite code has the server format (7 groups of 4)', CODE_RE.test(real.code), real.code);
  await page.evaluate(([s, v]) => { const f = document.querySelector(s); for (const [k, x] of Object.entries(v)) f.querySelector('[name=' + k + ']').value = x; f.requestSubmit(); }, [RSEL, Object.assign({}, good, { code: real.code.toLowerCase().replace(/-/g, ' ') })]);
  const st = await page.waitForFunction(() => SRS.bootState === 'verifyEmail', null, { timeout: 30000 }).then(() => 'verifyEmail', () => null);
  const acc = await uidOf(email);
  const uid = acc && acc.localId;
  check('redeemed (code typed in lower case with spaces): signed in, "Verify your email", nothing loaded', st === 'verifyEmail' && uid && await page.evaluate((u) => SRS.auth().currentUser && SRS.auth().currentUser.uid === u && !S.jobs.length && !S.users.length, uid), st + ' ' + await msg(page, RSEL));
  const mem = uid ? await E.read('companies/' + co.cid + '/members/' + uid) : null;
  const uc = uid ? await E.read('userCompanies/' + uid) : null;
  const priv = uid ? await E.read('companies/' + co.cid + '/members/' + uid + '/private/main') : null;
  check('redeemed: account not verified; member (technician, active), private email and userCompanies made by the server',
    acc && acc.emailVerified !== true && mem && mem.role === 'technician' && mem.active === true && mem.name === 'Nina Newbie'
      && priv && priv.email === email.toLowerCase() && uc && uc.companies && uc.companies[co.cid] && uc.companies[co.cid].role === 'technician', { acc, mem, priv, uc });
  await page.waitForTimeout(1500);
  const sent = (await E.oobCodes(email)).filter((c) => c.requestType === 'VERIFY_EMAIL').length;
  check('redeemed: the first verify email is sent by itself (by the page, not the server)', sent === 1, sent);
  await E.setVerified(uid, true);
  await page.click('[data-continue]');
  await page.waitForFunction(() => SRS.bootState !== 'verifyEmail', null, { timeout: 30000 }).catch(() => null);
  const st2 = await B.afterSignIn(page);
  check('redeemed + verified: lock setup, then the app as the new person', st2 === 'ready' && await page.evaluate((u) => S.userId === u && mode === 'live', uid), st2);
  const reuse = await E.callFn('redeemInvite', { code: real.code, email, name: 'Again', password }, null);
  check('the used code can not be used again', reuse.body.error && ['ALREADY_EXISTS', 'FAILED_PRECONDITION'].includes(reuse.body.error.status), reuse.body);
  check('join: no page errors', !log.some((l) => l.startsWith('pageerror')), log.filter((l) => l.startsWith('pageerror')));
  await ctx.close();

  // 3b. Signed in, in no company (owner decision Dec 16 2026: an existing account joins with the same account): the
  //     "No company" screen offers "I have an invite code"; the form sends only {code, name?} with the sign-in token;
  //     after the join the boot reads userCompanies again and opens the company (lock setup first).
  let samUid = null;
  {
    const sam = await E.account('Sam Signed');
    samUid = sam.uid;
    const samInv = await invite(co, sam.email);
    const { page: p, ctx: c3, log: log3 } = await B.open(B.PHONE);
    const calls3 = watch(p);
    await B.waitBoot(p, 30000, true);
    await B.signIn(p, sam);
    const st0 = await B.waitBoot(p, 30000);
    check('signed in with no company: the "No company" screen with "I have an invite code"', st0 === 'noCompany' && await p.$('#setup[data-srsboot=noCompany] [data-invite]') != null, st0);
    await p.click('#setup[data-srsboot=noCompany] [data-invite]');
    const SSEL = 'form[data-srsauth=redeemSignedIn]';
    await p.waitForSelector(SSEL, { timeout: 10000 });
    const fields = await p.evaluate((sel) => [...document.querySelectorAll(sel + ' input')].map((i) => i.name), SSEL);
    check('signed-in join form: only code and (optional) name, no email or password', fields.join() === 'code,name', fields);
    await submit(p, SSEL, { code: 'a!', name: '' });
    check('signed-in join form refuses a bad code before sending', /invite code/.test(await msg(p, SSEL)) && calls3.length === 0, await msg(p, SSEL));
    await submit(p, SSEL, { code: forOther.code, name: '' });
    const mOther = await msg(p, SSEL);
    check('signed-in join, invite for another email (real PERMISSION_DENIED): "for another email, or verify your email first"', mOther === 'This invite is for another email, or verify your email first.' && (await B.bootState(p)) === 'redeemSignedIn', mOther);
    await submit(p, SSEL, { code: 'ABCD-2345', name: '' });
    const mNf = await msg(p, SSEL);
    check('signed-in join, unknown code (real NOT_FOUND): "not valid"', /not valid/.test(mNf), mNf);
    await p.evaluate(([sel, c]) => { const f = document.querySelector(sel); f.code.value = c; f.name.value = 'Sam Signed-In'; f.requestSubmit(); }, [SSEL, samInv.code]);
    await p.waitForFunction(() => SRS.bootState !== 'redeemSignedIn', null, { timeout: 30000 }).catch(() => null);
    const st = await B.afterSignIn(p);
    const last = calls3[calls3.length - 1];
    check('signed-in join: redeemInvite gets {code, name} with the sign-in token (no email, no password)', last && last.name === 'redeemInvite' && Object.keys(last.data).sort().join() === 'code,name'
      && last.data.name === 'Sam Signed-In' && /^Bearer \S+/.test(last.auth || ''), last);
    check('signed-in join: then the app opens in that company as this person', st === 'ready' && await p.evaluate((u) => S.userId === u && mode === 'live', sam.uid), st);
    const mem = await E.read('companies/' + co.cid + '/members/' + sam.uid);
    check('signed-in join: member made with the typed name, the owner\'s name kept, not confirmed yet', mem && mem.name === 'Sam Signed-In' && mem.inviteName === 'Invited technician' && mem.nameConfirmed === false, mem);
    check('signed-in join: no page errors', !log3.some((l) => l.startsWith('pageerror')), log3.filter((l) => l.startsWith('pageerror')));
    await c3.close();
  }

  // 3c. Signed-in join whose answer is lost (review W2): the join worked on the server, but the page got an error
  //     (stubbed INTERNAL; really: the page waits 20 s, the server up to 60 s). The page reads userCompanies once:
  //     an active company there = joined, so the app opens instead of a later "already used". With no company there,
  //     or when that read fails, the message is shown and the form stays.
  {
    const SSEL = 'form[data-srsauth=redeemSignedIn]';
    const wes = await E.account('Wes Lost');
    const wesInv = await invite(co, wes.email);
    const W = stubber();
    W.only = 'redeemInvite';
    const { page: p, ctx: c5, log: log5 } = await B.open(B.PHONE, { block: W.block, fulfil: W.fulfil });
    await B.waitBoot(p, 30000, true);
    await B.signIn(p, wes);
    check('3c setup: the "No company" screen', (await B.waitBoot(p, 30000)) === 'noCompany');
    await p.click('#setup[data-srsboot=noCompany] [data-invite]');
    await p.waitForSelector(SSEL, { timeout: 10000 });
    W.answer = { error: 'INTERNAL' };
    await submit(p, SSEL, { code: wesInv.code, name: '' });
    const mNo = await msg(p, SSEL);
    check('signed-in join, INTERNAL and still no company: the server/connection text, still on the form',
      mNo === 'Something went wrong (the server or the connection). Try the code again in a few minutes.' && (await B.bootState(p)) === 'redeemSignedIn', mNo);
    // The join really happens on the server; the page's own try is answered INTERNAL (the answer was "lost").
    const real = await E.callFn('redeemInvite', { code: wesInv.code }, wes);
    check('3c setup: the join worked on the server', real.body.result && !real.body.error, real.body);
    await p.evaluate(([sel, c]) => { const f = document.querySelector(sel); f.querySelector('[data-msg]').hidden = true; f.code.value = c; f.requestSubmit(); }, [SSEL, wesInv.code]);
    await p.waitForFunction(() => SRS.bootState !== 'redeemSignedIn', null, { timeout: 30000 }).catch(() => null);
    W.answer = null;
    const st = await B.afterSignIn(p);
    check('signed-in join, answer lost but joined (userCompanies has the company): the app opens in that company', st === 'ready' && await p.evaluate((u) => S.userId === u && mode === 'live', wes.uid), st);
    check('3c: no page errors', !log5.some((l) => l.startsWith('pageerror')), log5.filter((l) => l.startsWith('pageerror')));
    await c5.close();

    // The userCompanies read itself fails (Firestore cut off): just the message, still on the form.
    const xen = await E.account('Xen Noread');
    const xenInv = await invite(co, xen.email);
    const X = stubber();
    X.only = 'redeemInvite';
    const cut = { fs: false };
    const { page: q, ctx: c6, log: log6 } = await B.open(B.PHONE, { block: (u) => X.block(u) || (cut.fs && u.host === E.HOSTS.firestore), fulfil: X.fulfil });
    await B.waitBoot(q, 30000, true);
    await B.signIn(q, xen);
    check('3c setup (read fails): the "No company" screen', (await B.waitBoot(q, 30000)) === 'noCompany');
    await q.click('#setup[data-srsboot=noCompany] [data-invite]');
    await q.waitForSelector(SSEL, { timeout: 10000 });
    cut.fs = true;
    X.answer = { error: 'INTERNAL' };
    await submit(q, SSEL, { code: xenInv.code, name: '' });
    const mCut = await msg(q, SSEL);
    X.answer = null; cut.fs = false;
    check('signed-in join, INTERNAL and the userCompanies read fails: the server/connection text, still on the form',
      mCut === 'Something went wrong (the server or the connection). Try the code again in a few minutes.' && (await B.bootState(q)) === 'redeemSignedIn', mCut);
    check('3c (read fails): no page errors', !log6.some((l) => l.startsWith('pageerror')), log6.filter((l) => l.startsWith('pageerror')));
    await c6.close();
  }

  let dinaEmail4 = null;
  // 4. Team → "Invite person" (owner): the real createInvite gets {cid, email, name, role} with the owner's token and
  //    answers with a code; the page shows it.
  {
    const C = stubber();
    const { page: p, ctx: c2, log: log2 } = await B.openAs(co.owner, B.DESK, { block: C.block, fulfil: C.fulfil });
    const calls2 = watch(p);
    const made = () => calls2.filter((c) => c.name === 'createInvite'); /* the Team page also reads the invite list (listInvites) */
    await p.evaluate(() => go('users'));
    await p.waitForFunction(() => document.querySelector('#main #add'), null, { timeout: 15000 });
    await p.click('#main #add');
    const ISEL = 'form[data-srsauth=invite]';
    await p.waitForSelector(ISEL, { timeout: 10000 });
    await submit(p, ISEL, { name: '', email: 'x@example.test' });
    check('invite form refuses before sending (no name)', /full name/.test(await msg(p, ISEL)) && made().length === 0);
    const roles = await p.evaluate((s) => [...document.querySelectorAll(s + ' [name=role] option')].map((o) => o.value), ISEL);
    check('invite form: the role list has no "owner" and no "solo" (the server refuses both)', roles.length > 0 && !roles.includes('owner') && !roles.includes('solo') && roles.includes('technician'), roles);
    await p.evaluate((s) => { const sel = document.querySelector(s + ' [name=role]'); const o = document.createElement('option'); o.value = 'solo'; sel.appendChild(o); sel.value = 'solo'; }, ISEL);
    await submit(p, ISEL, { name: 'Sol Solo', email: 'sol@example.test' });
    check('invite form: a forced "solo" role is refused before sending', /Choose a role/.test(await msg(p, ISEL)) && made().length === 0);
    await p.evaluate((s) => { const sel = document.querySelector(s + ' [name=role]'); const o = document.createElement('option'); o.value = 'owner'; sel.appendChild(o); sel.value = 'owner'; }, ISEL);
    await submit(p, ISEL, { name: 'Oscar Owner', email: 'oscar@example.test' });
    check('invite form: a forced "owner" role is refused before sending', /Choose a role/.test(await msg(p, ISEL)) && made().length === 0);
    const ownerTry = await E.callFn('createInvite', { cid: co.cid, email: newEmail('oscar'), name: 'Oscar', role: 'owner' }, co.owner);
    check('the server refuses an "owner" invite too (INVALID_ARGUMENT)', ownerTry.body.error && ownerTry.body.error.status === 'INVALID_ARGUMENT', ownerTry.body);
    const dinaEmail = newEmail('dina'); dinaEmail4 = dinaEmail;
    await p.evaluate((s) => { document.querySelector(s + ' [name=role]').value = 'dispatcher'; }, ISEL);
    await p.evaluate(([s, v]) => { const f = document.querySelector(s); for (const [k, x] of Object.entries(v)) f.querySelector('[name=' + k + ']').value = x; f.requestSubmit(); }, [ISEL, { name: 'Dina Dispatch', email: dinaEmail }]);
    const code = await p.waitForFunction(() => { const b = document.querySelector('[data-invitecode]'); return b && b.textContent.trim(); }, null, { timeout: 30000 }).then((h) => h.jsonValue(), () => null);
    const call = made().pop();
    check('createInvite gets {cid, email, name, role} with the owner\'s sign-in token', call && call.name === 'createInvite' && call.data.cid === co.cid && call.data.email === dinaEmail
      && call.data.name === 'Dina Dispatch' && call.data.role === 'dispatcher' && /^Bearer \S+/.test(call.auth || ''), call);
    check('the real invite code is shown once made', CODE_RE.test(code || ''), code);
    const inv = (await E.list('invites')).find((d) => d.data.email === dinaEmail);
    check('the invite is stored with only a hash of the code (no code)', inv && /^[0-9a-f]{64}$/.test(inv.data.codeHash) && !JSON.stringify(inv.data).includes(String(code).replace(/-/g, '')) && inv.data.role === 'dispatcher' && inv.data.status === 'open', inv);
    const dRedeem = await E.callFn('redeemInvite', { code, email: dinaEmail, name: 'Dina Dispatch', password: 'dina-long-pass-1' }, null);
    check('the code shown on the page works once (real redeemInvite)', dRedeem.body.result && dRedeem.body.result.ok === true, dRedeem.body);
    await p.evaluate(() => closeOverlay());
    // A real refusal: an open invite for this email already exists.
    const openEmail = newEmail('open');
    await invite(co, openEmail);
    await p.click('#main #add');
    await p.waitForSelector(ISEL, { timeout: 10000 });
    await submit(p, ISEL, { name: 'Open Invite', email: openEmail });
    const mDup = await msg(p, ISEL);
    check('createInvite ALREADY_EXISTS (real, open invite): "already in the company, or has an open invite" (no server text)', /already in the company, or has an open invite/.test(mDup) && !/server text|open invite for this email/.test(mDup), mDup);
    // Not an owner: the real server refuses (the page never offers it to a non-owner; checked through the API).
    const techTry = await E.callFn('createInvite', { cid: co.cid, email: newEmail('t'), name: 'T', role: 'technician' }, co.tech);
    check('the server refuses createInvite from a technician (PERMISSION_DENIED)', techTry.body.error && techTry.body.error.status === 'PERMISSION_DENIED', techTry.body);
    // The page's message for a refusal.
    await p.evaluate(() => closeOverlay());
    C.answer = { error: 'PERMISSION_DENIED' };
    await p.click('#main #add');
    await p.waitForSelector(ISEL, { timeout: 10000 });
    await submit(p, ISEL, { name: 'Dina Dispatch', email: newEmail('dina2') });
    const m = await msg(p, ISEL);
    check('createInvite refused (stubbed PERMISSION_DENIED): "Only an owner can invite people." (no server text)', /Only an owner/.test(m) && !/server text/.test(m), m);
    C.answer = null;
    check('invite: no page errors', !log2.some((l) => l.startsWith('pageerror')), log2.filter((l) => l.startsWith('pageerror')));
    await c2.close();
  }

  // 4b. Team for the owner: "Name not confirmed (owner typed: X)" + Confirm name (real confirmMemberName), and the
  //     invite list (real listInvites) with Cancel (real cancelInvite; a joining invite only after 10 minutes).
  {
    const C = stubber();
    const { page: p, ctx: c4, log: log4 } = await B.openAs(co.owner, B.DESK, { block: C.block, fulfil: C.fulfil });
    p.on('dialog', (d) => d.accept());
    const calls4 = watch(p);
    // Invites to show: one open, one joining 2 minutes (young), one joining 11 minutes (old) whose person is already a
    // member (the server marks it used), one joining 11 minutes with a half-made account that no longer exists.
    const openEmail = newEmail('listopen'), youngEmail = newEmail('young'), usedEmail = newEmail('usedjoin'), oldEmail = newEmail('oldjoin');
    const dayOldEmail = newEmail('dayold'), queueEmail = newEmail('queue');
    for (const em of [openEmail, youngEmail, usedEmail, oldEmail, dayOldEmail, queueEmail]) await invite(co, em);
    const all = await E.list('invites');
    const rowOf = (em) => all.find((d) => d.data.email === em);
    const lock = (em, msAgo, uid) => E.seed({ ['invites/' + rowOf(em).id]: Object.assign({}, rowOf(em).data, { status: 'redeeming', redeemToken: 'stopped-' + msAgo, redeemMode: 'new', redeemUid: uid,
      redeemStartedAt: { $ts: new Date(Date.now() - msAgo).toISOString() } }) });
    await lock(youngEmail, 2 * 60 * 1000, 'younguid' + Date.now().toString(36));
    await lock(usedEmail, 11 * 60 * 1000, co.tech.uid);
    await lock(oldEmail, 11 * 60 * 1000, 'gone' + Date.now().toString(36));
    await lock(dayOldEmail, 2 * 24 * 3600 * 1000, 'dayold' + Date.now().toString(36));
    await p.evaluate(() => go('users'));
    await p.waitForFunction(() => document.querySelector('#main [data-invitescard] [data-inviteid]'), null, { timeout: 30000 });
    const listCall = calls4.find((c) => c.name === 'listInvites');
    check('Team (owner): the invite list is read with listInvites {cid} and the owner\'s token', listCall && listCall.data.cid === co.cid && Object.keys(listCall.data).join() === 'cid' && /^Bearer \S+/.test(listCall.auth || ''), listCall);
    const rowInfo = (em) => p.evaluate((id) => { const r = document.querySelector('#main [data-inviteid="' + id + '"]'); if (!r) return null; const b = r.querySelector('[data-cancelinvite]');
      return { status: r.dataset.status, text: r.textContent.replace(/\s+/g, ' ').trim(), cancel: b ? (b.disabled ? 'grey' : 'on') : 'none' }; }, rowOf(em).id);
    const rOpen = await rowInfo(openEmail), rYoung = await rowInfo(youngEmail), rDina = await rowInfo(dinaEmail4);
    check('invite list: an open invite shows "Open" with Cancel', rOpen && rOpen.status === 'open' && /Open/.test(rOpen.text) && rOpen.cancel === 'on', rOpen);
    check('invite list: a joining invite shows "Joining… since HH:MM", Cancel grey until 10 minutes', rYoung && rYoung.status === 'joining' && /Joining… since \d{1,2}:\d\d/.test(rYoung.text) && rYoung.cancel === 'grey' && /Cancel possible from/.test(rYoung.text), rYoung);
    // Review S2: the time alone when it is today; the date too when it is not (the browser's own clock and zone).
    const today2min = await p.evaluate(() => new Date(Date.now() - 2 * 60 * 1000).toDateString() === new Date().toDateString());
    const yr = String(new Date().getFullYear()), yr2 = String(new Date(Date.now() - 2 * 24 * 3600 * 1000).getFullYear());
    if (today2min) check('invite list (S2): a joining invite of today shows the time only (no date)', !rYoung.text.includes(yr), rYoung.text);
    const rDay = await rowInfo(dayOldEmail);
    check('invite list (S2): a joining invite of 2 days ago shows the date and the time', rDay && rDay.status === 'joining' && new RegExp('Joining… since .*' + yr2 + '.*\\d{1,2}:\\d\\d').test(rDay.text) && rDay.cancel === 'on', rDay);
    check('invite list: a used invite shows "Joined", no Cancel', rDina && rDina.status === 'used' && /Joined/.test(rDina.text) && rDina.cancel === 'none', rDina);
    // Cancel an open invite (real).
    await p.click('#main [data-inviteid="' + rowOf(openEmail).id + '"] [data-cancelinvite]');
    await p.waitForFunction((id) => { const r = document.querySelector('#main [data-inviteid="' + id + '"]'); return r && r.dataset.status === 'canceled'; }, rowOf(openEmail).id, { timeout: 30000 }).catch(() => null);
    const cCall = calls4.filter((c) => c.name === 'cancelInvite').pop();
    check('Cancel (open invite): cancelInvite {cid, inviteId}; "Invite canceled."; the list shows it canceled; the server agrees',
      cCall && cCall.data.cid === co.cid && cCall.data.inviteId === rowOf(openEmail).id && (await B.toasts(p)).includes('Invite canceled.')
        && (await rowInfo(openEmail)).status === 'canceled' && (await E.read('invites/' + rowOf(openEmail).id)).status === 'canceled', { cCall, t: await B.toasts(p) });
    // A joining invite older than 10 minutes whose person is already a member: {canceled:false, used:true}.
    await p.click('#main [data-inviteid="' + rowOf(usedEmail).id + '"] [data-cancelinvite]');
    await p.waitForFunction((id) => { const r = document.querySelector('#main [data-inviteid="' + id + '"]'); return r && r.dataset.status === 'used'; }, rowOf(usedEmail).id, { timeout: 30000 }).catch(() => null);
    check('Cancel (joining > 10 min, the person is a member): "This person has already joined." and the list reloads (used)', (await B.toasts(p)).includes('This person has already joined.') && (await rowInfo(usedEmail)).status === 'used', await B.toasts(p));
    // The server refusals the page maps (stubbed: the real ones need a race).
    C.only = 'cancelInvite';
    // Review W1: failed-precondition is "busy" only with details.reason "busy"; else the invite changed -> reload.
    // Review W3: after unavailable the list is reloaded too (the server gave the lock a new time).
    const lists = () => calls4.filter((c) => c.name === 'listInvites').length;
    for (const [err, details, want, reload] of [
      ['FAILED_PRECONDITION', { reason: 'busy' }, 'Someone is joining with this invite right now. Try again in a few minutes.', true],
      ['FAILED_PRECONDITION', null, 'This invite changed. The list is reloaded.', true],
      ['UNAVAILABLE', null, 'Could not finish the cancel. Try again in 10 minutes.', true],
      ['INTERNAL', null, 'Couldn\'t cancel the invite. Try again later.', false]]) {
      C.answer = details ? { error: err, details } : { error: err };
      const l0 = lists();
      await p.click('#main [data-inviteid="' + rowOf(oldEmail).id + '"] [data-cancelinvite]');
      await p.waitForFunction((w) => [...document.querySelectorAll('#toasts > *')].some((t) => t.textContent.includes(w)), want, { timeout: 15000 }).catch(() => null);
      C.answer = null;
      const t = await B.toasts(p);
      const what = err + (details ? ' reason ' + details.reason : '');
      check('Cancel refused (stubbed ' + what + '): "' + want + '" (no server text)', t.includes(want) && !t.some((x) => /server text/.test(x)), t);
      if (reload) {
        const ok = await (async () => { for (let i = 0; i < 50; i++) { if (lists() > l0) return true; await new Promise((r) => setTimeout(r, 200)); } return false; })();
        check('Cancel refused (stubbed ' + what + '): the invite list is read again', ok, { before: l0, after: lists() });
      } else {
        await new Promise((r) => setTimeout(r, 1000));
        check('Cancel refused (stubbed ' + what + '): the list is not read again', lists() === l0, { before: l0, after: lists() });
      }
      await p.waitForFunction((id) => { const b = document.querySelector('#main [data-inviteid="' + id + '"] [data-cancelinvite]'); return b && !b.disabled; }, rowOf(oldEmail).id, { timeout: 15000 }).catch(() => null);
    }
    // The real stuck cancel (> 10 min, the half-made account is gone): canceled.
    await p.click('#main [data-inviteid="' + rowOf(oldEmail).id + '"] [data-cancelinvite]');
    await p.waitForFunction((id) => { const r = document.querySelector('#main [data-inviteid="' + id + '"]'); return r && r.dataset.status === 'canceled'; }, rowOf(oldEmail).id, { timeout: 30000 }).catch(() => null);
    check('Cancel (joining > 10 min, real): canceled', (await rowInfo(oldEmail)).status === 'canceled' && (await E.read('invites/' + rowOf(oldEmail).id)).status === 'canceled', await rowInfo(oldEmail));

    // Review S1: a list read asked for while one runs is not dropped. The list read is slowed (stubbed, 3 s); Reload
    // starts one, then a real cancel ends and asks for another: it runs once the first ends.
    await p.waitForFunction(() => { const b = document.querySelector('#main [data-reloadinvites]'); return b && !b.disabled; }, null, { timeout: 15000 }).catch(() => null);
    C.only = 'listInvites';
    C.answer = { delay: 3000, result: { invites: [] } };
    const q0 = calls4.filter((c) => c.name === 'listInvites').length;
    await p.click('#main [data-reloadinvites]');
    await p.click('#main [data-inviteid="' + rowOf(queueEmail).id + '"] [data-cancelinvite]');
    for (let i = 0; i < 50 && (await E.read('invites/' + rowOf(queueEmail).id)).status !== 'canceled'; i++) await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => setTimeout(r, 300)); /* the answer reaches the page */
    const midLoad = await p.evaluate(() => { const b = document.querySelector('#main [data-reloadinvites]'); return !!(b && b.disabled); });
    await p.waitForFunction(() => { const b = document.querySelector('#main [data-reloadinvites]'); return b && !b.disabled; }, null, { timeout: 30000 }).catch(() => null);
    const q1 = calls4.filter((c) => c.name === 'listInvites').length;
    check('S1: a list read asked for during a running one runs once after it (2 reads, not 1)', midLoad && q1 === q0 + 2, { midLoad, q0, q1 });
    C.answer = null; C.only = 'cancelInvite';
    check('S1: the cancel itself was real', (await E.read('invites/' + rowOf(queueEmail).id)).status === 'canceled');
    await p.click('#main [data-reloadinvites]');
    await p.waitForFunction((id) => document.querySelector('#main [data-inviteid="' + id + '"]'), rowOf(queueEmail).id, { timeout: 30000 }).catch(() => null);

    // Name not confirmed: Sam (3b) typed "Sam Signed-In", the owner wrote "Invited technician".
    const samCard = () => p.evaluate((u) => { const c = document.querySelector('#main [data-userid="' + u + '"]'); if (!c) return null; const n = c.querySelector('[data-nameunconfirmed]');
      return { note: n ? n.textContent.replace(/\s+/g, ' ').trim() : '', btn: !!c.querySelector('[data-confirmname]') }; }, samUid);
    const sc = await samCard();
    check('Team card: "Name not confirmed (owner typed: Invited technician)" with Confirm name (owner)', sc && /Name not confirmed \(owner typed: Invited technician\)/.test(sc.note) && sc.btn, sc);
    const techCard = await p.evaluate((u) => { const c = document.querySelector('#main [data-userid="' + u + '"]'); return c && !c.querySelector('[data-nameunconfirmed]'); }, co.tech.uid);
    check('Team card: a seeded member (no nameConfirmed field) has no note', techCard === true);
    await p.click('#main [data-userid="' + samUid + '"] [data-confirmname]');
    const FSEL = 'form[data-srsteam=confirmName]';
    await p.waitForSelector(FSEL, { timeout: 10000 });
    await p.evaluate((sel) => { const f = document.querySelector(sel); f.name.value = 'Sam Corrected'; f.requestSubmit(); }, FSEL);
    await p.waitForFunction(() => !document.querySelector('form[data-srsteam=confirmName]'), null, { timeout: 30000 }).catch(() => null);
    const nCall = calls4.filter((c) => c.name === 'confirmMemberName').pop();
    const memS = await E.read('companies/' + co.cid + '/members/' + samUid);
    check('Confirm name: confirmMemberName {cid, uid, name} (name only when corrected); the server saved it', nCall && nCall.data.cid === co.cid && nCall.data.uid === samUid && nCall.data.name === 'Sam Corrected'
      && memS && memS.nameConfirmed === true && memS.name === 'Sam Corrected', { nCall, memS });
    const sc2 = await samCard();
    check('Confirm name: the note is gone and the card shows the new name', sc2 && !sc2.note && await p.evaluate((u) => /Sam Corrected/.test(document.querySelector('#main [data-userid="' + u + '"]').textContent), samUid), sc2);
    check('Team (owner) invites / name: no page errors', !log4.some((l) => l.startsWith('pageerror')), log4.filter((l) => l.startsWith('pageerror')));
    await c4.close();
  }

  // 5. A stuck invite (owner decision, Dec 16 2026), through the real callables: a join that stopped half-way shows as
  //    "joining" with since-when; the owner can cancel it only after 10 minutes; the cancel removes the half-made account
  //    (new account, in no company, no member doc) and the owner can invite that email again. (The page's own
  //    "Joining…" view and Cancel button are checked in 4b.)
  {
    const stuckEmail = newEmail('stuck');
    await invite(co, stuckEmail);
    const su = await fetch('http://' + E.HOSTS.auth + '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + E.CFG.apiKey, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: stuckEmail, password: 'half-made-pass-1', returnSecureToken: true }) });
    const half = (await su.json()).localId;
    const row = (await E.list('invites')).find((d) => d.data.email === stuckEmail);
    const lockAt = (msAgo) => E.seed({ ['invites/' + row.id]: Object.assign({}, row.data, { status: 'redeeming', redeemToken: 'stopped-try', redeemMode: 'new', redeemUid: half,
      redeemStartedAt: { $ts: new Date(Date.now() - msAgo).toISOString() } }) });
    await lockAt(2 * 60 * 1000);
    const l1 = ((await E.callFn('listInvites', { cid: co.cid }, co.owner)).body.result || {}).invites || [];
    const j = l1.find((x) => x.id === row.id);
    check('stuck invite: listInvites shows "joining" with since-when (not "open")', j && j.status === 'joining' && typeof j.joiningSince === 'string' && Date.now() - Date.parse(j.joiningSince) >= 110000, j);
    const young = await E.callFn('cancelInvite', { cid: co.cid, inviteId: row.id }, co.owner);
    check('stuck invite: cancel under 10 minutes is refused (FAILED_PRECONDITION); the account is kept', young.body.error && young.body.error.status === 'FAILED_PRECONDITION' && !!(await uidOf(stuckEmail)), young.body);
    await lockAt(11 * 60 * 1000);
    const old = await E.callFn('cancelInvite', { cid: co.cid, inviteId: row.id }, co.owner);
    check('stuck invite: cancel after 10 minutes works and removes the half-made account', old.body.result && old.body.result.canceled === true && !(await uidOf(stuckEmail)), old.body);
    const l2 = ((await E.callFn('listInvites', { cid: co.cid }, co.owner)).body.result || {}).invites || [];
    check('stuck invite: then listed as "canceled"', (l2.find((x) => x.id === row.id) || {}).status === 'canceled');
    const again = await E.callFn('createInvite', { cid: co.cid, email: stuckEmail, name: 'Stuck Again', role: 'technician' }, co.owner);
    check('stuck invite: the owner can invite that email again', again.body.result && CODE_RE.test(again.body.result.code), again.body);
    const joined = again.body.result ? await E.callFn('redeemInvite', { code: again.body.result.code, email: stuckEmail, name: 'Stuck Again', password: 'a-long-pass-456' }, null) : null;
    check('stuck invite: the new code works (a fresh account)', joined && joined.body.result && joined.body.result.ok === true, joined && joined.body);
  }
});
