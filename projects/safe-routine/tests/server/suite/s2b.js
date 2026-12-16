// s2b: Settings → Company → Save (the real form) lands at companies/{cid}/config/main (step A2). The app's path
// "app/config" is never created on the server; the pledge fields the form does not show stay as they were.
'use strict';
const { check, main } = require('../lib/check');
const E = require('../lib/emu');
const B = require('../lib/browser');

main('s2b settings save lands at config/main', async () => {
  const co = await E.company('b');
  const base = 'companies/' + co.cid;
  const before = await E.read(base + '/config/main');

  const { page, log } = await B.openAs(co.owner);
  check('owner: boot ready', (await B.bootState(page)) === 'ready');
  await page.evaluate(() => { S.ui.settingsTab = 'company'; go('settings'); });
  await page.waitForSelector('#main form input[name=companyName]');
  const shown = await page.inputValue('#main form input[name=companyName]');
  check('the form shows the saved company name', shown === 'Test Co b', shown);

  await page.fill('#main form input[name=companyName]', 'Renamed Co B');
  await page.evaluate(() => document.querySelector('#main form input[name=companyName]').form.requestSubmit());
  await page.waitForFunction(() => S.config.companyName === 'Renamed Co B' && [...document.querySelectorAll('#toasts > *')].some((t) => /Saved\./.test(t.textContent)), null, { timeout: 20000 })
    .catch(() => {});
  const t = await B.toasts(page);
  check('the app says "Saved."', t.some((x) => /^Saved\./.test(x)), t);

  const after = await E.read(base + '/config/main');
  check('config/main has the new name', after && after.companyName === 'Renamed Co B', after);
  check('pledge fields unchanged', after && after.pledgeVersion === before.pledgeVersion && after.pledgeTextHash === before.pledgeTextHash, after);
  check('other settings unchanged', after && after.activeTheme === before.activeTheme && after.theme === before.theme &&
    JSON.stringify(after.paths) === JSON.stringify(before.paths) && JSON.stringify(after.trades) === JSON.stringify(before.trades), after);
  const stray = [await E.read(base + '/app/config'), await E.read('app/config')];
  check('no "app/config" document on the server', stray.every((x) => x === null), stray);

  // A new page load reads the saved name back.
  const o2 = await B.openAs(co.owner);
  const name2 = await o2.page.evaluate(() => S.config.companyName);
  check('after a reload the new name is read back', name2 === 'Renamed Co B', name2);

  check('no page errors', !log.some((l) => l.startsWith('pageerror')), log.filter((l) => l.startsWith('pageerror')));
});
