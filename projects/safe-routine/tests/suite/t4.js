const h = require('./h');
(async () => {
  const b = await h.chromium.launch(); const { page, log, ctx } = await h.open(b, { width: 1280, height: 720 });
  await page.evaluate(() => setUser('u_owner', true));
  await ctx.setOffline(true); await page.waitForTimeout(300);
  const r = await page.evaluate(async () => { const box = document.createElement('div'); document.body.appendChild(box); renderRulesTab(box); await new Promise(r => setTimeout(r, 50)); return [...box.querySelectorAll('button')].filter(b => /Save company rules/.test(b.textContent)).map(b => [b.disabled, b.hasAttribute('data-online')]); });
  console.log((r.length && r.every(x => x[0] && x[1]) ? 'PASS' : 'FAIL') + ' company rules Save disabled offline', JSON.stringify(r));
  console.log('pageerrors', log.filter(l => l.startsWith('pageerror')));
  process.exitCode = (r.length && r.every(x => x[0] && x[1]) && !log.some(l => l.startsWith('pageerror'))) ? 0 : 1; // repo copy: exit 1 on FAIL or a page error
  await b.close();
})();
