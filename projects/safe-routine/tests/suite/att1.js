// att1: attachment caps (owner, Dec 16 2026; server/rules/45-jobsubs.rules subs_matFilesOk / subs_attsOk):
// A1 an expense (materialForm) holds at most 7 attachments: 8 files picked at once -> 7 kept + "At most 7 attachments on
//    an expense."; a Text item past 7 is refused too.
// A2 a help request (openHelpForm) holds at most 20: the 21st item is refused with "At most 20 attachments on a help
//    request."; Send with 20 stores all 20.
// Phone and desktop.
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info).slice(0, 600) : '')); };
const toasts = p => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent.trim()));
const clearToasts = p => p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const png = n => ({ name: n, mimeType: 'image/png', buffer: PNG });
const items = p => p.evaluate(() => document.querySelectorAll('#overlays [data-bar] .attitem').length);

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 720 } })) {
    console.log('==== ' + vn);
    const { page, log, ctx } = await h.open(b, vp);
    page.on('dialog', d => d.accept().catch(() => {}));
    await page.evaluate(() => setUser('u_tech1', true));

    // A1 expense: 8 files at once -> 7.
    await page.evaluate(() => materialForm(jobById('j2'))); await W(page, 400);
    await clearToasts(page);
    await page.setInputFiles('#overlays [data-bar] label[data-k=file] input', Array.from({ length: 8 }, (_, i) => png('f' + i + '.png'))); await W(page, 300);
    const n1 = await items(page), t1 = await toasts(page);
    check(vn + ' A1 expense: 8 files picked -> 7 kept and "At most 7 attachments on an expense."', n1 === 7 && t1.includes('At most 7 attachments on an expense.'), { n1, t1 });
    await clearToasts(page);
    await page.click('#overlays [data-bar] [data-k=text]'); await W(page, 200);
    const n2 = await items(page), t2 = await toasts(page);
    check(vn + ' A1 expense: a Text item past 7 is refused with the same message', n2 === 7 && t2.includes('At most 7 attachments on an expense.'), { n2, t2 });
    await page.evaluate(() => { while (document.querySelector('#overlays').children.length) closeOverlay(); }); await W(page, 200);

    // A2 help request: 20 Text items, the 21st refused; Send stores 20.
    const before = await page.evaluate(() => sub('j2').help.length);
    await page.evaluate(() => openHelpForm(jobById('j2'))); await W(page, 400);
    await page.fill('#overlays textarea[name=m]', 'Need help: ' + vn);
    await clearToasts(page);
    for (let i = 0; i < 21; i++) await page.click('#overlays [data-bar] [data-k=text]');
    await W(page, 200);
    const n3 = await items(page), t3 = await toasts(page);
    check(vn + ' A2 help: the 21st item is refused with "At most 20 attachments on a help request."', n3 === 20 && t3.includes('At most 20 attachments on a help request.'), { n3, t3 });
    await page.evaluate(() => document.querySelectorAll('#overlays [data-bar] [data-text]').forEach((t, i) => { t.value = 'note ' + i; t.dispatchEvent(new Event('input', { bubbles: true })); }));
    await page.click('#overlays button:has-text("Send")'); await W(page, 1500);
    const after = await page.evaluate(() => { const l = sub('j2').help; return { n: l.length, atts: (l[0] && l[0].attachments || []).length }; });
    check(vn + ' A2 help: Send with 20 attachments stores them all', after.n === before + 1 && after.atts === 20, after);
    check(vn + ' no page errors', !log.some(l => l.startsWith('pageerror')), log.filter(l => l.startsWith('pageerror')));
    await ctx.close();
  }
  await b.close();
  const f = results.filter(r => !r.ok).length;
  console.log(`\nTOTAL ${results.length}, FAILED ${f}`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
