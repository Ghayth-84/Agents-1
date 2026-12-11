const h = require('./h');
const VPS = { phone: { width: 390, height: 844 }, d1280: { width: 1280, height: 720 }, d1024: { width: 1024, height: 700 }, d900: { width: 900, height: 700 }, d1280x800: { width: 1280, height: 800 } };
const USERS = ['u_owner', 'u_dispatch', 'u_super', 'u_tech1', 'u_appr', 'u_tech2', 'u_handy', 'u_acct', 'u_solo'];
(async () => {
  const b = await h.chromium.launch();
  let fails = [];
  for (const [vn, vp] of Object.entries(VPS)) {
    const { page, log, ctx } = await h.open(b, vp);
    for (const u of USERS) {
      await page.evaluate(u => setUser(u, true), u); await page.waitForTimeout(500);
      const i = await page.evaluate(() => {
        const tiles = [...document.querySelectorAll('.hometiles .tile')].filter(t => t.offsetParent).map(t => { const r = t.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), b: Math.round(r.bottom), r: Math.round(r.right), clipped: t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1 }; });
        const se = document.scrollingElement, main = document.querySelector('#main');
        return { role: S.role, n: tiles.length, cls: document.querySelector('.hometiles')?.className, tiles, pageScroll: se.scrollHeight > se.clientHeight, hScroll: se.scrollWidth > se.clientWidth,
          mainOver: main ? main.scrollHeight - main.clientHeight : null, mainBottom: main ? Math.round(main.getBoundingClientRect().bottom) : 0, vh: innerHeight, vw: innerWidth };
      });
      const sq = i.tiles.every(t => Math.abs(t.w - t.h) < 1);
      const inView = i.tiles.every(t => t.b <= i.mainBottom && t.r <= i.vw);
      const sizes = [...new Set(i.tiles.map(t => t.w + 'x' + t.h))].join(',');
      const clipped = i.tiles.filter(t => t.clipped).length;
      const ok = i.n > 0 && sq && !i.pageScroll && !i.hScroll && inView && i.mainOver <= 1;
      console.log(`${vn} ${u}(${i.role}) tiles=${i.n} ${i.cls} sizes=${sizes} square=${sq} mainOver=${i.mainOver} pageScroll=${i.pageScroll} hScroll=${i.hScroll} inView=${inView} clippedText=${clipped} => ${ok ? 'PASS' : 'FAIL'}`);
      if (!ok) fails.push(vn + ' ' + u);
      await page.screenshot({ path: `${h.DIR}/h2_${vn}_${u}.png` });
    }
    console.log(vn, 'log:', log);
    await ctx.close();
  }
  console.log('FAILS:', fails);
  process.exitCode = fails.length ? 1 : 0; // repo copy: exit 1 on any FAIL
  await b.close();
})();
