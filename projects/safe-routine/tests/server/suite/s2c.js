// s2c: Team edits through the real person form (step A2). The adapter splits one app record (users/{id}) into the public
// member card and private/main; a change of the main role writes a new roleLog entry (server time, byId = the owner);
// a new person gets a member doc + a "create" roleLog entry + private/main.
'use strict';
const { check, main } = require('../lib/check');
const E = require('../lib/emu');
const B = require('../lib/browser');

const PRIVATE_NAMES = ['email', 'address', 'tssaCertNumber', 'credentials', 'electricalLicence', 'plumbingLicence', 'contractorProvince', 'contractorRegNumber', 'inviteCode'];

/* Set a form field (also on a wizard step that is not shown), with the input + change events the form listens to. */
const set = (page, name, value) => page.evaluate(([n, v]) => {
  const x = document.querySelector('form[data-online] [name=' + n + ']');
  x.value = v; x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true }));
}, [name, value]);

/* Open the person form (userForm), let fill() change it, Save, and wait for the "Saved." toast (or a failure toast). */
async function saveForm(page, userId, fill) {
  await page.evaluate(() => { document.querySelectorAll('#toasts > *').forEach((t) => t.remove()); });
  await page.evaluate((id) => { go('users'); userForm(id ? userById(id) : null); }, userId);
  await page.waitForSelector('form[data-online] input[name=name]');
  await fill();
  await page.evaluate(() => document.querySelector('form[data-online] input[name=name]').form.requestSubmit());
  await page.waitForFunction(() => [...document.querySelectorAll('#toasts > *')].some((t) => /Saved\.|Couldn|refused|no longer/i.test(t.textContent)), null, { timeout: 20000 }).catch(() => {});
  return B.toasts(page);
}

main('s2c team edit splits public / private', async () => {
  const co = await E.company('c');
  const mPath = 'companies/' + co.cid + '/members/' + co.tech.uid;
  const { page, log } = await B.openAs(co.owner);
  check('owner: boot ready', (await B.bootState(page)) === 'ready');

  // 1. Name, address and TSSA number in one save.
  const t1 = await saveForm(page, co.tech.uid, async () => {
    await set(page, 'name', 'Tariq T. Tech');
    await set(page, 'address', '9 New Street');
    await set(page, 'tssaCertNumber', 'T-TECH-2');
  });
  check('edit: the app says "Saved."', t1.some((x) => /^Saved\./.test(x)), t1);
  const pub1 = await E.read(mPath), priv1 = await E.read(mPath + '/private/main');
  check('edit: the public card has the new name', pub1 && pub1.name === 'Tariq T. Tech', pub1);
  check('edit: no private field on the public card', pub1 && !PRIVATE_NAMES.some((k) => k in pub1), pub1 && Object.keys(pub1));
  check('edit: tssaOnFile true (a number is recorded)', pub1 && pub1.tssaOnFile === true, pub1);
  check('edit: roleLogId unchanged (no role change)', pub1 && pub1.roleLogId === 'seed', pub1);
  check('edit: private/main has the new address and number', priv1 && priv1.address === '9 New Street' && priv1.tssaCertNumber === 'T-TECH-2', priv1);
  check('edit: private/main keeps the fields not changed (email)', priv1 && priv1.email === co.tech.email, priv1);
  check('edit: no roleLog entry written', (await E.list(mPath + '/roleLog')).length === 0);

  // 2. Change of the main role: a new roleLog entry "main" with from / byId / at (server time).
  const tBefore = Date.now();
  const t2 = await saveForm(page, co.tech.uid, async () => { await set(page, 'role', 'supervisor'); });
  check('role: the app says "Saved."', t2.some((x) => /^Saved\./.test(x)), t2);
  const pub2 = await E.read(mPath);
  const logs = await E.list(mPath + '/roleLog');
  const le = logs.find((l) => l.id === (pub2 && pub2.roleLogId));
  check('role: the member doc has the new role', pub2 && pub2.role === 'supervisor', pub2);
  check('role: roleLogId points at a new entry', pub2 && pub2.roleLogId !== 'seed' && !!le, { roleLogId: pub2 && pub2.roleLogId, logs });
  check('role: the entry says change "main", from technician, by the owner', le && le.data.change === 'main' && le.data.role === 'supervisor' && le.data.from === 'technician' && le.data.byId === co.owner.uid, le);
  check('role: the entry time is a server Timestamp (now)', le && le.data.at && le.data.at.$ts && Math.abs(Date.parse(le.data.at.$ts) - tBefore) < 120000, le && le.data.at);
  check('role: exactly one roleLog entry', logs.length === 1, logs.length);
  const pub2Private = pub2 && PRIVATE_NAMES.some((k) => k in pub2);
  check('role: still no private field on the public card', !pub2Private, pub2 && Object.keys(pub2));

  // 3. A new person: member doc + roleLog "create" + private/main.
  const t3 = await saveForm(page, null, async () => {
    await set(page, 'name', 'Nina New');
    await set(page, 'email', 'nina.new@example.test');
    await set(page, 'role', 'technician');
    await set(page, 'gasLicence', 'G2');
    await set(page, 'tssaCertNumber', 'T-NEW-1');
    await set(page, 'address', '3 New Road');
  });
  check('new person: the app says "Saved."', t3.some((x) => /^Saved\./.test(x)), t3);
  const members = await E.list('companies/' + co.cid + '/members');
  const nm = members.find((m) => m.data.name === 'Nina New');
  check('new person: a member doc exists', !!nm, members.map((m) => m.data.name));
  if (nm) {
    const np = 'companies/' + co.cid + '/members/' + nm.id;
    const npriv = await E.read(np + '/private/main');
    const nlogs = await E.list(np + '/roleLog');
    const nle = nlogs.find((l) => l.id === nm.data.roleLogId);
    check('new person: public card only public fields, active, tssaOnFile true', !PRIVATE_NAMES.some((k) => k in nm.data) && nm.data.active === true && nm.data.tssaOnFile === true && nm.data.role === 'technician', nm.data);
    check('new person: private/main has email, address, number', npriv && npriv.email === 'nina.new@example.test' && npriv.address === '3 New Road' && npriv.tssaCertNumber === 'T-NEW-1', npriv);
    check('new person: roleLog entry "create" by the owner', nle && nle.data.change === 'create' && nle.data.role === 'technician' && nle.data.byId === co.owner.uid && nle.data.at && nle.data.at.$ts && !('from' in nle.data), nlogs);
  }

  // 4. After a reload the owner reads the joined record back.
  const o2 = await B.openAs(co.owner);
  const back = await o2.page.evaluate((id) => { const u = userById(id); return u && { name: u.name, role: u.role, address: u.address, tssa: u.tssaCertNumber }; }, co.tech.uid);
  check('reload: the owner reads the joined record', back && back.name === 'Tariq T. Tech' && back.role === 'supervisor' && back.address === '9 New Street' && back.tssa === 'T-TECH-2', back);

  check('no page errors', !log.some((l) => l.startsWith('pageerror')), log.filter((l) => l.startsWith('pageerror')));
});
