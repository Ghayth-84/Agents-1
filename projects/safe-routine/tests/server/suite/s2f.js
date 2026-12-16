// s2f: fix round of step A2.
//  1. A write the server has not received yet is never reported as saved. Only the Firestore Write channel is blocked
//     (reads still work): the read-back after the time-out sees this phone's own waiting write (hasPendingWrites), so
//     the result must be "unknown" (late/02-verify-write.js), not ok.
//  2. The owner's export reads the "app" collection (= app/config, from config/main). Other collections may still fail
//     until their rules exist; that is expected here.
'use strict';
const { check, main } = require('../lib/check');
const E = require('../lib/emu');
const B = require('../lib/browser');

main('s2f waiting write is "unknown"; export reads app/config', async () => {
  const co = await E.company('f');
  const cfgPath = 'companies/' + co.cid + '/config/main';

  {
    let blockWrites = false, seenBlocked = 0;
    const { page, ctx, log } = await B.open(B.DESK, {
      block: (u) => { const b = blockWrites && u.host === E.HOSTS.firestore && /\/Write\//.test(u.pathname); if (b) seenBlocked++; return b; },
    });
    await B.waitBoot(page, 30000, true);
    await B.signIn(page, co.owner);
    check('owner: boot ready', (await B.waitBoot(page, 45000)) === 'ready');
    blockWrites = true;
    const r = await page.evaluate(async () => {
      const x = await writeDocR('app/config', { companyName: 'Pending Co' }, true, true);
      return { ok: x.ok, late: !!x.late, kind: x.kind, timedOut: x.timedOut, verified: x.verified };
    });
    check('the Write channel was really blocked', seenBlocked > 0, seenBlocked);
    check('waiting write: NOT reported as saved', r.ok === false && !r.late, r);
    check('waiting write: timed out, read-back result "unknown"', r.timedOut === true && r.verified === 'unknown' && r.kind === 'network', r);
    const srv = await E.read(cfgPath);
    check('waiting write: the server still has the old value', srv && srv.companyName === 'Test Co f', srv);
    const direct = await page.evaluate(() => verifyWrite('app/config', { companyName: 'Pending Co' }));
    check('verifyWrite with a waiting write = "unknown"', direct === 'unknown', direct);
    blockWrites = false;
    await ctx.close();
    check('no page errors', !log.some((l) => l.startsWith('pageerror')), log.filter((l) => l.startsWith('pageerror')));
  }

  {
    const { page, ctx } = await B.openAs(co.owner);
    const app = await page.evaluate(async () => { const c = { n: 0 }; try { return await expReadCol('app', c); } catch (e) { return 'error: ' + (e && (e.code || e.message)); } });
    check('export: the "app" collection lists app/config from config/main',
      Array.isArray(app) && app.length === 1 && app[0].id === 'config' && app[0].data.companyName && app[0].data.pledgeTextHash === 'seed-hash', app);
    const ex = await page.evaluate(async () => { const r = await exportCollect(); return { ok: r.ok, failed: r.failed || [], app: r.file ? r.file.counts.app : null }; });
    check('export: "app" is not among the failed reads', !ex.failed.includes('app') && !ex.failed.includes('app/config'), ex);
    console.log('   (export reads that still fail until their rules exist: ' + JSON.stringify(ex.failed) + ')');
    const bad = await page.evaluate(async () => { try { await db.collection('app').where('x', '==', 1).get(); return 'ran'; } catch (e) { return e.code; } });
    check('the "app" collection takes no filters (invalid-argument)', bad === 'invalid-argument', bad);
    const add = await page.evaluate(async () => { try { await db.collection('app').add({ x: 1 }); return 'ran'; } catch (e) { return e.code; } });
    check('no new records in the "app" collection (invalid-argument)', add === 'invalid-argument', add);
    // A batch with a person in it (sent as one transaction) and a set on an existing person (refused).
    const bt = await page.evaluate(async (techId) => {
      const out = {};
      try { const b = db.batch(); b.update(db.doc('users/' + techId), { name: 'Batch Name' }); b.update(db.doc('app/config'), { companyName: 'Batch Co' }); await b.commit(); out.batch = 'ok'; }
      catch (e) { out.batch = e.code || String(e); }
      try { const b = db.batch(); b.set(db.doc('users/' + techId), { name: 'Whole', role: 'technician', active: true }); b.update(db.doc('app/config'), { companyName: 'Never' }); await b.commit(); out.setBatch = 'ok'; }
      catch (e) { out.setBatch = e.code || String(e); }
      try { await db.doc('users/' + techId).set({ name: 'Whole', role: 'technician', active: true }); out.set = 'ok'; }
      catch (e) { out.set = e.code || String(e); }
      return out;
    }, co.tech.uid);
    const tm = await E.read('companies/' + co.cid + '/members/' + co.tech.uid), tp = await E.read('companies/' + co.cid + '/members/' + co.tech.uid + '/private/main');
    const cf = await E.read(cfgPath);
    check('batch with a person: both writes saved', bt.batch === 'ok' && tm && tm.name === 'Batch Name' && cf && cf.companyName === 'Batch Co', { bt, name: tm && tm.name, cfg: cf && cf.companyName });
    check('set on an existing person: refused (already-exists), the whole batch too', bt.setBatch === 'already-exists' && bt.set === 'already-exists' && cf.companyName === 'Batch Co', bt);
    check('set on an existing person: private details kept', tp && tp.address === '2 Tech Street' && tp.tssaCertNumber === 'T-TECH-1' && tp.email === co.tech.email, tp);
    await ctx.close();
  }
});
