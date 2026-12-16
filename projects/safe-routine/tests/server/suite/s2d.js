// s2d: a write while the connection is gone (step A2). The app's own write path (writeDocR) waits WRITE_TIMEOUT
// (20 s), then tries to read the record back; offline that read cannot reach the server, so the result is "unknown"
// (never a false "saved" and never a false "not saved"). A record check (createCheck) offline is "unknown" too.
// When the connection comes back, the queued write arrives on the server (the "may still arrive" case).
'use strict';
const { check, main } = require('../lib/check');
const E = require('../lib/emu');
const B = require('../lib/browser');

main('s2d offline write result is unknown, then arrives', async () => {
  const co = await E.company('d');
  const cfgPath = 'companies/' + co.cid + '/config/main';
  const { page, ctx, log } = await B.openAs(co.owner);
  check('owner: boot ready', (await B.bootState(page)) === 'ready');

  await ctx.setOffline(true);
  const r = await page.evaluate(async () => {
    const x = await writeDocR('app/config', { companyName: 'Offline Co' }, true, true);
    return { ok: x.ok, kind: x.kind, timedOut: x.timedOut, verified: x.verified, hard: x.hard, msg: writeFailMsg(x.error, x) };
  });
  check('offline write: not ok', r.ok === false, r);
  check('offline write: timed out, kind "network"', r.timedOut === true && r.kind === 'network', r);
  check('offline write: read-back result "unknown" (server not reachable)', r.verified === 'unknown', r);
  check('offline write: not a hard refusal', !r.hard, r);
  check('offline write: the message says the result is unknown', /result unknown/i.test(r.msg), r.msg);

  const c = await page.evaluate(async () => { const x = await createCheck('jobs/job_offline_check', 8000); return { state: x.state }; });
  check('offline createCheck: "unknown"', c.state === 'unknown', c);

  const mid = await E.read(cfgPath);
  check('while offline nothing reached the server', mid && mid.companyName === 'Test Co d', mid);

  await ctx.setOffline(false);
  let arrived = null;
  for (let i = 0; i < 60 && !arrived; i++) {
    const d = await E.read(cfgPath);
    if (d && d.companyName === 'Offline Co') arrived = d;
    else await new Promise((res) => setTimeout(res, 1000));
  }
  check('back online: the queued write arrives on the server', !!arrived, await E.read(cfgPath));
  check('back online: the pledge fields are unchanged', arrived && arrived.pledgeVersion === 1 && arrived.pledgeTextHash === 'seed-hash', arrived);

  const c2 = await page.evaluate(async () => { const x = await createCheck('jobs/' + S.jobs[0].id, 8000); return { state: x.state }; });
  check('back online: createCheck of an existing job = "yes"', c2.state === 'yes', c2);

  check('no page errors', !log.some((l) => l.startsWith('pageerror')), log.filter((l) => l.startsWith('pageerror')));
});
