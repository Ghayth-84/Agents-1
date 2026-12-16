// s2e: writes the server refuses (step A2). writeDocR gets kind "refused" with a real database code (hard = no retry
// loop), and nothing changes on the server. Covers: the rules (technician → settings, owner → a collection with no rules
// yet, technician → his own role) and the adapter's own refusals (a person field with no place on the server, a reserved
// app path).
'use strict';
const { check, main } = require('../lib/check');
const E = require('../lib/emu');
const B = require('../lib/browser');

const tryWrite = (page, path, data, merge) => page.evaluate(async ([p, d, m]) => {
  const x = await writeDocR(p, d, m, true);
  return { ok: x.ok, kind: x.kind, hard: x.hard, timedOut: x.timedOut, code: x.error && x.error.code };
}, [path, data, merge]);
const refused = (r) => r.ok === false && r.kind === 'refused' && r.hard === true && !r.timedOut;

main('s2e refused writes are "refused"', async () => {
  const co = await E.company('e');
  const base = 'companies/' + co.cid;
  const techPath = base + '/members/' + co.tech.uid;

  // Technician.
  {
    const { page, log } = await B.openAs(co.tech);
    check('technician: boot ready', (await B.bootState(page)) === 'ready');
    const r1 = await tryWrite(page, 'app/config', { companyName: 'Tech Co' }, true);
    check('technician → settings: refused (permission-denied), hard', refused(r1) && /permission-denied/.test(r1.code), r1);
    const cfg = await E.read(base + '/config/main');
    check('technician → settings: config/main unchanged', cfg && cfg.companyName === 'Test Co e', cfg);

    const r2 = await tryWrite(page, 'users/' + co.tech.uid, { role: 'owner' }, true);
    check('technician → own role: refused (permission-denied), hard', refused(r2) && /permission-denied/.test(r2.code), r2);
    const me = await E.read(techPath);
    check('technician → own role: role and roleLogId unchanged', me && me.role === 'technician' && me.roleLogId === 'seed', me);
    check('technician → own role: no roleLog entry', (await E.list(techPath + '/roleLog')).length === 0);
    check('technician: no page errors', !log.some((l) => l.startsWith('pageerror')), log.filter((l) => l.startsWith('pageerror')));
  }

  // Owner.
  {
    const { page, log } = await B.openAs(co.owner);
    check('owner: boot ready', (await B.bootState(page)) === 'ready');
    const r3 = await tryWrite(page, 'customers/cust_x', { name: 'X Customer' }, false);
    check('owner → customers (no rules yet): refused (permission-denied), hard', refused(r3) && /permission-denied/.test(r3.code), r3);
    check('owner → customers: nothing written', (await E.read(base + '/customers/cust_x')) === null);

    const r4 = await tryWrite(page, 'users/' + co.tech.uid, { favouriteColour: 'red' }, true);
    check('owner → unknown person field: refused by the adapter (invalid-argument), hard', refused(r4) && r4.code === 'invalid-argument', r4);
    const r4b = await tryWrite(page, 'users/' + co.tech.uid, { name: 'Changed', favouriteColour: 'red' }, true);
    check('owner → known + unknown field together: refused as a whole', refused(r4b) && r4b.code === 'invalid-argument', r4b);
    const t = await E.read(techPath);
    check('owner → unknown field: the member doc unchanged', t && t.name === 'Tariq Tech' && !('favouriteColour' in t), t);

    const r5 = await tryWrite(page, 'members/' + co.tech.uid, { name: 'Direct' }, true);
    check('reserved app path "members/…": refused by the adapter (invalid-argument)', refused(r5) && r5.code === 'invalid-argument', r5);
    const r6 = await tryWrite(page, 'config/main', { companyName: 'Direct' }, true);
    check('reserved app path "config/…": refused by the adapter (invalid-argument)', refused(r6) && r6.code === 'invalid-argument', r6);
    const cfg = await E.read(base + '/config/main');
    check('owner: config/main unchanged by the refused writes', cfg && cfg.companyName === 'Test Co e', cfg);
    check('owner: no page errors', !log.some((l) => l.startsWith('pageerror')), log.filter((l) => l.startsWith('pageerror')));
  }
});
