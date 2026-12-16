// s2a: the owner boots on seeded server data (step A2). Also: never example data; signed-out, no-company,
// turned-off and server-unreachable stops; a technician sees the public card of others only; a file upload keeps
// the storage path.
'use strict';
const { check, main } = require('../lib/check');
const E = require('../lib/emu');
const B = require('../lib/browser');

const EXAMPLE = /JOB-10(0[1-9]|10)\b|Jordan Cole|Priya Nandan|Marcus Ibe/;
const state = (page) => page.evaluate(() => ({
  boot: SRS.bootState, mode, fallback: PREVIEW_FALLBACK, userId: S.userId, role: S.role,
  users: S.users.map((u) => ({ id: u.id, name: u.name, address: u.address, tssa: u.tssaCertNumber, email: u.email, tssaOnFile: u.tssaOnFile })),
  jobs: S.jobs.map((j) => ({ id: j.id, ref: j.refNumber })), company: S.config.companyName, errors: S.loadErrors.slice(),
  screen: (document.querySelector('#setup[data-srsboot]') || {}).textContent || '', text: document.body.innerText,
}));

main('s2a owner boots on seeded data', async () => {
  const co = await E.company('a');

  // 1. Before sign-in: "Not signed in", no data, no example data.
  {
    const { page, ctx, log } = await B.open(B.PHONE);
    const st0 = await B.waitBoot(page, 30000, true);
    const s = await state(page);
    check('signed out: boot stops on "signedOut"', st0 === 'signedOut', st0);
    check('signed out: the screen says Not signed in', /Not signed in/.test(s.screen), s.screen);
    check('signed out: no data and no example data', !s.jobs.length && !s.users.length && s.mode !== 'preview' && !EXAMPLE.test(s.text), { mode: s.mode, jobs: s.jobs.length });
    // 2. Sign in: the boot goes on in the same page.
    await B.signIn(page, co.owner);
    const st = await B.waitBoot(page, 45000);
    const a = await state(page);
    check('owner: boot ready after sign-in', st === 'ready', { st, screen: a.screen, log: log.slice(-5) });
    check('owner: live mode, no example fallback', a.mode === 'live' && a.fallback === false, a);
    check('owner: the signed-in person is the user (owner role)', a.userId === co.owner.uid && a.role === 'owner', a);
    check('owner: seeded job and team loaded', a.jobs.length === 1 && a.jobs[0].id === co.jobId && a.users.length === 2, { jobs: a.jobs, users: a.users.length });
    check('owner: company settings from config/main', a.company === 'Test Co a', a.company);
    check('owner: the team list did load ("users" not in the load errors)', !a.errors.includes('users'), a.errors);
    console.log('   (load errors, collections with no rules yet (S11-S13): ' + JSON.stringify(a.errors) + ')');
    const ou = a.users.find((u) => u.id === co.owner.uid), tu = a.users.find((u) => u.id === co.tech.uid);
    check('owner: reads every person\'s private details (joined)', ou && ou.address === '1 Owner Street' && tu && tu.address === '2 Tech Street' && tu.tssa === 'T-TECH-1', { ou, tu });
    check('owner: no example data anywhere on the page', !EXAMPLE.test(a.text) && !a.users.some((u) => /^u_/.test(u.id)));
    check('owner: no boot screen left', !a.screen, a.screen);
    await page.evaluate((id) => openJob(id), co.jobId);
    await page.waitForTimeout(500);
    const jv = await page.evaluate(() => ({ id: S.view.jobId, text: document.querySelector('#main').innerText }));
    check('owner: the seeded job opens (its technician shown)', jv.id === co.jobId && jv.text.includes(co.tech.name), jv.text.slice(0, 300));
    // services
    const sv = await page.evaluate(async () => {
      const out = {};
      out.db = (await window.claude.use('db')) === db;
      try { await window.claude.use('assets'); out.assets = 'given'; } catch (e) { out.assets = e.code; }
      out.downloads = typeof (await window.claude.use('downloads')).save;
      return out;
    });
    check('services: db = the adapter, assets refused until A5w-files, downloads = Blob saver', sv.db === true && sv.assets === 'unimplemented' && sv.downloads === 'function', sv);
    // 3. File upload: stored under companies/{cid}/jobs/{jobId}/files/{uid}/{id}, returns the PATH (no URL).
    const up = await page.evaluate(async (jobId) => {
      const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='), (c) => c.charCodeAt(0));
      const r = await SRS.files.upload(new File([png], 'dot.png', { type: 'image/PNG' }), { jobId, kind: 'files' });
      const info = await SRS.files.info(r.path);
      let bad; try { await SRS.files.upload(new File([png], 'x.png', { type: 'image/png' }), {}); bad = 'uploaded'; } catch (e) { bad = e.code; }
      const other = [];
      for (const p of ['companies/c_other/jobs/' + jobId + '/files/u/x', r.path.replace('/files/', '/secret/'), 'companies/' + SRS.session.cid + '/config/main', '../' + r.path, r.path + '/x']) {
        try { await SRS.files.info(p); other.push('read'); } catch (e) { other.push(e.code); }
      }
      return { r, info, bad, other };
    }, co.jobId);
    const pathRx = new RegExp('^companies/' + co.cid + '/jobs/' + co.jobId + '/files/' + co.owner.uid + '/[A-Za-z0-9]{20}$');
    check('upload: returns the storage path (not a URL)', pathRx.test(up.r.path) && up.r.id === up.r.path && !('url' in up.r), up.r);
    check('upload: type lower-cased, no custom metadata', up.info.contentType === 'image/png' && up.info.size > 0 && !Object.keys(up.info.customMetadata || {}).length, up.info);
    check('upload: no job = refused before sending', up.bad === 'invalid-argument', up.bad);
    check('files.info: a path outside this company\'s job files is refused before sending', up.other.every((c) => c === 'invalid-argument'), up.other);
    check('owner: no page errors', !log.some((l) => /pageerror/.test(l)), log.filter((l) => /pageerror/.test(l)));
    await ctx.close();
  }

  // 4. Technician: own private details; others' public card only.
  {
    const { page, ctx, state: st } = await B.openAs(co.tech, B.PHONE);
    const t = await state(page);
    check('technician: boot ready, own role', st === 'ready' && t.userId === co.tech.uid && t.role === 'technician', { st, screen: t.screen });
    const ou = t.users.find((u) => u.id === co.owner.uid), me = t.users.find((u) => u.id === co.tech.uid);
    check('technician: own private details joined', me && me.address === '2 Tech Street' && me.tssa === 'T-TECH-1', me);
    check('technician: the owner\'s card has no private details', ou && ou.address === '' && ou.tssa === '' && !ou.email && ou.tssaOnFile === true, ou);
    await ctx.close();
  }

  // 5. Stops: no company, turned off, not a member, server unreachable. Never example data.
  {
    const lone = await E.account('Lone');
    const { page, ctx, state: st } = await B.openAs(lone);
    const s = await state(page);
    check('no company: stops with "No company for this account"', st === 'noCompany' && /No company/.test(s.screen) && !s.jobs.length && s.mode !== 'preview', { st, screen: s.screen });
    await ctx.close();
  }
  {
    const off = await E.account('Off');
    await E.seed({
      ['companies/' + co.cid + '/members/' + off.uid]: { name: 'Off Person', role: 'technician', active: false, createdAt: E.iso(-5), roleLogId: 'seed' },
      ['userCompanies/' + off.uid]: { companies: { [co.cid]: { role: 'technician', active: true } } },
    });
    const { page, ctx, state: st } = await B.openAs(off);
    const s = await state(page);
    check('turned off: stops with "Your account is not active", Reload offered', st === 'notMember' && /not active/.test(s.screen) && /Reload/.test(s.screen), { st, screen: s.screen });
    check('turned off: no data, no example data', !s.jobs.length && s.mode !== 'preview' && !EXAMPLE.test(s.text), { jobs: s.jobs.length, mode: s.mode });
    await ctx.close();
  }
  {
    const gone = await E.account('Gone');
    await E.seed({ ['userCompanies/' + gone.uid]: { companies: { [co.cid]: { role: 'technician', active: true } } } });
    const { ctx, state: st } = await B.openAs(gone);
    check('no member doc: stops with "Your account is not active"', st === 'notMember', st);
    await ctx.close();
  }
  {
    const { page, ctx, state: st } = await B.openAs(co.owner, B.DESK, { block: (u) => u.host === E.HOSTS.firestore });
    const s = await state(page);
    check('server unreachable (from the start): "Can\'t reach the server" + Reload', st === 'offline' && /reach the server/.test(s.screen) && /Reload/.test(s.screen), { st, screen: s.screen });
    check('server unreachable: no example data (no MemDB fallback)', s.mode !== 'preview' && s.fallback === false && !s.jobs.length && !s.users.length && !EXAMPLE.test(s.text), { mode: s.mode, jobs: s.jobs.length });
    const seeded = await page.evaluate(async () => { try { await seedPreview(); return 'ran'; } catch (e) { return 'refused'; } });
    check('server build: seedPreview() refuses to run', seeded === 'refused', seeded);
    await ctx.close();
  }
  {
    // The server goes away AFTER the company is opened: the company list read works, loadAll() then fails.
    let blocked = false;
    const { page, ctx } = await B.open(B.DESK, { block: (u) => blocked && u.host === E.HOSTS.firestore });
    await B.waitBoot(page, 30000, true);
    await page.exposeFunction('__srBlockFirestore', () => { blocked = true; });
    await page.evaluate(() => { const o = SRS.openCompany; SRS.openCompany = async (cid) => { const r = await o(cid); await window.__srBlockFirestore(); return r; }; });
    await B.signIn(page, co.owner);
    const st = await B.waitBoot(page, 90000);
    const s = await state(page);
    check('server gone after the company opened: "Can\'t reach the server" + Reload', blocked && st === 'offline' && /reach the server/.test(s.screen) && /Reload/.test(s.screen), { blocked, st, screen: s.screen });
    check('server gone after the company opened: no example data, no data shown', s.mode !== 'preview' && s.fallback === false && !s.users.length && !EXAMPLE.test(s.text), { mode: s.mode, users: s.users.length });
    await ctx.close();
  }
  {
    // One account active in two companies: a stop screen (no picker yet), never a guess.
    const co2 = await E.company('a2');
    await E.seed({ ['userCompanies/' + co.owner.uid]: { companies: { [co.cid]: { role: 'owner', active: true }, [co2.cid]: { role: 'owner', active: true } } } });
    const { page, ctx, state: st } = await B.openAs(co.owner);
    const s = await state(page);
    check('two companies: stops with "More than one company"', st === 'manyCompanies' && /More than one company/.test(s.screen), { st, screen: s.screen });
    check('two companies: no data, no example data', !s.jobs.length && !s.users.length && s.mode !== 'preview' && !EXAMPLE.test(s.text), { jobs: s.jobs.length, mode: s.mode });
    await E.seed({ ['userCompanies/' + co.owner.uid]: { companies: { [co.cid]: { role: 'owner', active: true } } } });
    await ctx.close();
  }
});
