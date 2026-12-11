// cr1e: CR1e round — all cr1d checks + CR1e checks (send-back retry after "result unknown", Skip with a new reason, send-back marks only new entries).
// cr1d: CR1d round — all cr1c checks + CR1d checks (W1 saved sentBack flag, W2 "Already saved.", S1 send-back in pzTx, S3 render()).
// cr1c: CR1c round — all cr1b checks (W4 hook moved from jobWriteOk to freshJob: CR1c S4 removed that read) + CR1c checks at the end.
// cr1b: CR1b fix round for closing reminders (review cr1_review.md): bug 1 stale tick/untick, bug 2 edit = new id, bug 3 skip
// note only from saved skips, W4 two devices ticking at once, W5 Required re-checked in the submit save, W6 tick keeps the
// earlier skip in a history, W7 skips from the last submit come back after a send-back, S8 Solo box wording, S9 pill colour,
// S11 canceled-job message, S12 move at the list end. Phone 375 + desktop 1280. SR_APP=<file> runs it on another copy.
// CDNs blocked: the page is served from the file; other requests are aborted (same as cal1d.js).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(require('./paths').APP, 'utf8').replace('const WRITE_TIMEOUT = 20000;', 'const WRITE_TIMEOUT = 1500;');
const OUT = require('./paths').OUT;
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 300) }; } };
async function open(browser, vp) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 600, isMobile: vp.width < 600, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const log = [];
  page.on('console', m => { if (m.type() === 'error') log.push('console.error: ' + m.text()); });
  page.on('pageerror', e => log.push('pageerror: ' + e.message));
  page.on('dialog', d => d.accept().catch(() => {}));
  await page.route('**/*', r => {
    const u = r.request().url();
    if (u.startsWith('http://sr.test')) return r.fulfill({ status: 200, contentType: 'text/html', body: html });
    if (/qrcode\.min\.js/.test(u)) return r.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    return r.abort();
  });
  await page.goto('http://sr.test/', { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  return { ctx, page, log };
}
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 250); };
const toasts = p => safe(p, () => [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent.trim()));
const clearToasts = p => safe(p, () => { document.querySelector('#toasts').innerHTML = ''; });
const job = async (p, id, tab) => { await safe(p, ([i, t]) => { while (document.querySelector('#overlays').children.length) closeOverlay(); openJob(i); if (t) { S.view.jobTab = t; renderMain(); } }, [id, tab]); await W(p, 400); };
const jd = (p, id) => safe(p, async i => { const s = await db.doc('jobs/' + i).get(); return s.data(); }, id);
const cfg = p => safe(p, async () => { const s = await db.doc('app/config').get(); return (s.data() || {}).closeReminders; });
// A job with every non-reminder closing item done (notes, photo, readings incl. leftSafe, help answered), status working, Jordan Cole.
const mkReady = (p, id, ref, trade) => safe(p, async ([i, r, t]) => {
  const base = Object.assign({}, jobById('j10')); delete base.id;
  ['canceled', 'cancelReq', 'paused', 'lastPause', 'readings', 'review', 'closedAt', 'closeRem', 'closeRemSnap'].forEach(k => delete base[k]);
  const checks = { plumbing: { noLeaks: true, leftSafe: true }, electrical: { polarity: true, gfci: true, leftSafe: true }, carpentry: { leftSafe: true } }[t];
  Object.assign(base, { refNumber: r, requiredTrade: t, status: 'working', technicianId: 'u_tech1', supervisorId: null, supervisionType: null, tasks: [], equipmentId: null,
    readings: Object.assign({ savedBy: 'Jordan Cole', savedAt: new Date().toISOString() }, checks), scheduledAt: new Date().toISOString(), createdAt: new Date().toISOString() });
  await db.doc('jobs/' + i).set(base);
  await db.collection('jobs/' + i + '/notes').add({ text: 'Work note', by: 'Jordan Cole', byId: 'u_tech1', at: new Date().toISOString() });
  await db.collection('jobs/' + i + '/media').add({ url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', category: 'After', by: 'Jordan Cole', byId: 'u_tech1', at: new Date().toISOString() });
  await db.collection('jobs/' + i + '/events').add({ type: 'status', status: 'working', at: new Date().toISOString(), by: 'Jordan Cole', byId: 'u_tech1' });
  await loadAll(); await loadJobSub(i); render(); return true;
}, [id, ref, trade]);

const setCfg = (p, list) => safe(p, async l => { await db.doc('app/config').update({ closeReminders: l }); await loadAll(); render(); }, list);
const evs = (p, id, type) => safe(p, async ([i, t]) => { await loadJobSub(i); return sub(i).events.filter(e => e.type === t).map(e => e.note || ''); }, [id, type]);
const row = (p, id) => safe(p, i => { const r = document.querySelector(`#main [data-cr="${i}"]`); return r ? { st: r.dataset.crst, txt: r.textContent.replace(/\s+/g, ' ').trim(), hist: r.querySelector('[data-crhist]')?.textContent || null } : null; }, id);
const boxInfo = p => safe(p, () => { const f = document.querySelector('#overlays [data-cropenbox]'); if (!f) return null;
  return { ids: [...f.querySelectorAll('[data-cropen]')].map(x => x.dataset.cropen), vals: [...f.querySelectorAll('input')].map(i => i.value), prev: f.querySelectorAll('[data-crprev]').length,
    btn: f.querySelector('[data-crsubmit]').textContent.trim(), hint: f.querySelector('p.hint').textContent }; });
const OTHER = { done: true, text: 'Work area cleaned up', by: 'Other Device', byId: 'u_x', at: '2026-01-01T00:00:00.000Z' };

(async () => {
  const b = await chromium.launch();
  for (const [vn, vp] of [['phone', { width: 375, height: 812 }], ['desktop', { width: 1280, height: 860 }]]) {
    const { ctx, page: p, log } = await open(b, vp);
    await as(p, 'u_owner'); await setCfg(p, []);

    // ===== bug 1: a stale "Tick" (ticked on another device meanwhile) saves nothing and says so; same for a stale "Untick"
    {
      await mkReady(p, 'b1', 'JOB-B1', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'b1', 'completion'); await clearToasts(p);
      await safe(p, async o => { await db.doc('jobs/b1').update({ closeRem: { cleanup: o } }); }, OTHER);
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1500);
      let d = await jd(p, 'b1'), t = await toasts(p), ev = await evs(p, 'b1', 'task');
      check(`${vn} bug1: stale Tick → toast "Already ticked on another device", the other device's tick is kept, no timeline line`,
        d.closeRem.cleanup.done === true && d.closeRem.cleanup.byId === 'u_x' && t.some(x => /Already ticked on another device/.test(x)) && ev.length === 0, { cr: d.closeRem, t, ev });
      // stale Untick: screen shows done (ticked by me), another device unticked it
      await setCfg(p, []); await safe(p, async () => { await db.doc('jobs/b1').update({ closeRem: {} }); await loadAll(); });
      await job(p, 'b1', 'completion');
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1500);
      await job(p, 'b1', 'completion'); await clearToasts(p);
      const shown = (await row(p, 'cleanup'))?.st;
      await safe(p, async () => { await db.doc('jobs/b1').update({ closeRem: { cleanup: { done: false, text: 'Work area cleaned up', by: 'Other Device', byId: 'u_x', at: new Date().toISOString() } } }); });
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1500);
      d = await jd(p, 'b1'); t = await toasts(p); ev = await evs(p, 'b1', 'task');
      check(`${vn} bug1: stale Untick → toast "Already unticked on another device", nothing saved, timeline only has my own tick`,
        shown === 'done' && d.closeRem.cleanup.done === false && d.closeRem.cleanup.byId === 'u_x' && t.some(x => /Already unticked on another device/.test(x)) && ev.length === 1 && /^Reminder done: /.test(ev[0]), { shown, cr: d.closeRem, t, ev });
      // fresh untick works and the timeline says unticked
      await safe(p, async () => { await db.doc('jobs/b1').update({ closeRem: {} }); await loadAll(); });
      await job(p, 'b1', 'completion');
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1200);
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1200);
      d = await jd(p, 'b1'); ev = await evs(p, 'b1', 'task');
      check(`${vn} bug1: normal tick then untick still work; timeline lines match what was saved`, d.closeRem.cleanup.done === false && ev.filter(x => /^Reminder unticked: Work area cleaned up/.test(x)).length === 1 && ev.filter(x => /^Reminder done: /.test(x)).length === 2, { cr: d.closeRem, ev });
    }

    // ===== bug 2: an owner edit of the text / mode gives the item a new id — an old tick is not counted for the new meaning
    {
      await as(p, 'u_owner'); await setCfg(p, [{ id: 'cr_a', text: 'Explain the work', paths: ['plumbing'], mode: 'reminder' }]);
      await mkReady(p, 'b2', 'JOB-B2', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'b2', 'completion');
      await safe(p, () => document.querySelector('#main [data-cr="cr_a"] [data-crtick]').click()); await W(p, 1200);
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1200);
      await as(p, 'u_owner'); await safe(p, () => { S.ui.settingsTab = 'rules'; go('settings'); }); await W(p, 400);
      await safe(p, () => document.querySelector('#main [data-critem="cr_a"] [data-credit]').click()); await W(p, 300);
      await safe(p, () => { const f = document.querySelector('#overlays [data-crform]'); f.text.value = 'Photos after the work'; f.querySelector('input[name=mode][value=required]').checked = true; f.requestSubmit(); }); await W(p, 1000);
      const c = await cfg(p), nid = c && c[0] && c[0].id;
      await as(p, 'u_tech1'); await job(p, 'b2', 'completion');
      const rOld = await row(p, 'cr_a'), rNew = await row(p, nid);
      await clearToasts(p); await safe(p, () => advanceJob(jobById('b2'))); await W(p, 1500);
      const d = await jd(p, 'b2'), t = await toasts(p);
      check(`${vn} bug2: edited text+mode → new id; the old tick (kept on the job, unused) is not shown and doesn't count; Required item open → Submit refused`,
        c.length === 1 && nid !== 'cr_a' && c[0].text === 'Photos after the work' && c[0].mode === 'required' && rOld === null && rNew && rNew.st === 'open' && d.status === 'working' && d.closeRem.cr_a?.done === true && t.some(x => /Before submitting, add: .*Photos after the work/.test(x)),
        { c, rOld, rNew, st: d.status, cr: d.closeRem, t });
      // paths-only edit keeps the id (the meaning did not change)
      await as(p, 'u_owner'); await safe(p, () => { S.ui.settingsTab = 'rules'; go('settings'); }); await W(p, 400);
      await safe(p, id => document.querySelector(`#main [data-critem="${id}"] [data-credit]`).click(), nid); await W(p, 300);
      await safe(p, () => { const f = document.querySelector('#overlays [data-crform]'); f.querySelector('input[name=crpath][value=gas]').checked = true; f.requestSubmit(); }); await W(p, 1000);
      const c2 = await cfg(p);
      check(`${vn} bug2: an edit of the trade paths only keeps the same id`, c2.length === 1 && c2[0].id === nid && c2[0].paths.join() === 'gas,plumbing', c2);
    }

    // ===== bug 3: the submit timeline note lists only the skips actually saved
    {
      await as(p, 'u_owner'); await setCfg(p, []);
      await mkReady(p, 'b3', 'JOB-B3', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'b3', 'completion');
      await safe(p, () => { window.__adv = advanceJob(jobById('b3')); }); await W(p, 1500);
      const bx = await boxInfo(p);
      await safe(p, async o => { await db.doc('jobs/b3').update({ closeRem: { cleanup: o } }); }, OTHER);
      await safe(p, () => { const f = document.querySelector('#overlays [data-cropenbox]'); f.r0.value = 'no time'; f.requestSubmit(); }); await W(p, 2000);
      const d = await jd(p, 'b3'), ev = await evs(p, 'b3', 'status');
      check(`${vn} bug3: ticked on another device while the box was open → submitted, tick kept, timeline does NOT say "not done"`,
        bx && d.status === 'completion_review' && d.closeRem.cleanup.done === true && !ev.some(x => /Reminders not done/.test(x)), { bx, st: d.status, cr: d.closeRem, ev });
      check(`${vn} S8: the Submit box button says "Submit anyway"`, bx && bx.btn === 'Submit anyway', bx);
    }

    // ===== W4: two devices tick different items at the same moment — neither tick is lost
    {
      await as(p, 'u_owner'); await setCfg(p, [{ id: 'cr_w', text: 'Explain the work', paths: ['plumbing'], mode: 'reminder' }]);
      await mkReady(p, 'w4', 'JOB-W4', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'w4', 'completion');
      // the other device's tick lands after this device read the job, before it writes
      await safe(p, () => { window.__jwo = freshJob; freshJob = async (j, al) => { const r = await window.__jwo(j, al); if (j.id === 'w4') { const s = await db.doc('jobs/w4').get(); await db.doc('jobs/w4').update({ closeRem: Object.assign({}, s.data().closeRem || {}, { cr_w: { done: true, text: 'Explain the work', by: 'Other Device', byId: 'u_x', at: new Date().toISOString() } }) }); } return r; }; });
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1500);
      await safe(p, () => { freshJob = window.__jwo; });
      const d = await jd(p, 'w4');
      check(`${vn} W4: both ticks are on the server (mine + the other device's)`, d.closeRem.cleanup?.done === true && d.closeRem.cr_w?.done === true && d.closeRem.cr_w.byId === 'u_x', d.closeRem);
    }

    // ===== W5: a Required item that appears / opens while the reminder box is open → the submit save refuses
    {
      await as(p, 'u_owner'); await setCfg(p, []);
      await mkReady(p, 'w5', 'JOB-W5', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'w5', 'completion'); await clearToasts(p);
      await safe(p, () => { window.__adv = advanceJob(jobById('w5')); }); await W(p, 1500);
      const bx = await boxInfo(p);
      await safe(p, () => { S.config.closeReminders = [{ id: 'cr_req', text: 'Required thing', paths: ['plumbing'], mode: 'required' }]; }); // a sync brought it in
      await safe(p, () => { const f = document.querySelector('#overlays [data-cropenbox]'); f.r0.value = 'no time'; f.requestSubmit(); }); await W(p, 2000);
      const d = await jd(p, 'w5'), t = await toasts(p);
      check(`${vn} W5: Required item open on the fresh copy → not submitted, "Before submitting, add: company reminder: Required thing", no copy saved`,
        bx && d.status === 'working' && !d.closeRemSnap && !d.closeRem && t.some(x => /Before submitting, add: company reminder: Required thing/.test(x)), { bx: !!bx, st: d.status, snap: d.closeRemSnap, t });
      await setCfg(p, []);
    }

    // ===== W6: ticking a skipped item keeps the earlier skip in a small history
    {
      await mkReady(p, 'w6', 'JOB-W6', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'w6', 'completion');
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crskip]').click()); await W(p, 300);
      await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.r.value = 'later'; f.requestSubmit(); }); await W(p, 1500);
      const s1 = await row(p, 'cleanup');
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1500);
      const d = await jd(p, 'w6'), r = await row(p, 'cleanup'), h = d.closeRem.cleanup.history || [];
      check(`${vn} W6: tick after a skip → done, and the skip (reason, who, when) is kept in history and shown`,
        s1.st === 'skipped' && d.closeRem.cleanup.done === true && h.length === 1 && h[0].skipped === true && h[0].reason === 'later' && h[0].by === 'Jordan Cole' && !!h[0].at && r.st === 'done' && /earlier skipped by Jordan Cole: later/.test(r.hist || ''), { s1, cr: d.closeRem, r });
    }

    // ===== W7: after a send-back, the reminders skipped at the last submit come back in the box with the old reason
    {
      await mkReady(p, 'w7', 'JOB-W7', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'w7', 'completion');
      await safe(p, () => { window.__adv = advanceJob(jobById('w7')); }); await W(p, 1500);
      await safe(p, () => { const f = document.querySelector('#overlays [data-cropenbox]'); f.r0.value = 'no time'; f.requestSubmit(); }); await W(p, 2000);
      const d0 = await jd(p, 'w7');
      await as(p, 'u_owner'); await job(p, 'w7', 'overview');
      await safe(p, () => sendBackJob(jobById('w7'))); await W(p, 300);
      await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.r.value = 'Clean up the site'; f.requestSubmit(); }); await W(p, 1500);
      const d1 = await jd(p, 'w7');
      await as(p, 'u_tech1'); await job(p, 'w7', 'completion');
      const r = await row(p, 'cleanup'), ol = await safe(p, () => document.querySelector('#main [data-crrem]')?.textContent || '');
      await safe(p, () => { window.__adv = advanceJob(jobById('w7')); }); await W(p, 1500);
      const bx = await boxInfo(p);
      check(`${vn} W7: after send-back the skipped item is open again (row + open list) with the old skip shown; the box lists it with "no time" filled in`,
        d0.status === 'completion_review' && d0.closeRem.cleanup.atSubmit === true && d1.status === 'working' && r && r.st === 'open' && /no time/.test(r.hist || '') && /Work area cleaned up/.test(ol) && bx && bx.ids.includes('cleanup') && bx.vals[0] === 'no time' && bx.prev === 1,
        { d0: d0.status, d1: d1.status, r, ol, bx });
      await safe(p, () => { const f = document.querySelector('#overlays [data-cropenbox]'); f.r0.value = 'still no time'; f.requestSubmit(); }); await W(p, 2000);
      const d2 = await jd(p, 'w7'), h = d2.closeRem.cleanup.history || [];
      check(`${vn} W7: re-submitted with a new reason; the first skip stays in history`, d2.status === 'completion_review' && d2.closeRem.cleanup.reason === 'still no time' && h.length === 1 && h[0].reason === 'no time' && h[0].atSubmit === true, d2.closeRem);
    }

    // ===== S8 + S9: Solo box says "Finish & close anyway"; the clean-up "Reminder" pill has the checklist row's colour
    {
      await mkReady(p, 's8', 'JOB-S8', 'plumbing');
      await safe(p, async () => { await db.doc('jobs/s8').update({ technicianId: 'u_solo', teamId: null }); await loadAll(); });
      await as(p, 'u_solo'); await job(p, 's8', 'completion');
      const rowCol = await safe(p, () => { const x = document.querySelector('#main [data-cr="cleanup"] .pill'); return { cls: x.className, c: getComputedStyle(x).color }; });
      await safe(p, () => { window.__adv = advanceJob(jobById('s8')); }); await W(p, 1500);
      const bx = await boxInfo(p);
      const boxCol = await safe(p, () => { const x = document.querySelector('#overlays [data-cropen="cleanup"] label .pill'); return x ? { cls: x.className, c: getComputedStyle(x).color } : null; });
      check(`${vn} S8: Solo "Finish & close" box: button "Finish & close anyway", text says close (not submit)`, bx && bx.btn === 'Finish & close anyway' && /finish and close/.test(bx.hint) && !/submit/i.test(bx.hint), bx);
      check(`${vn} S9: clean-up "Reminder" pill: same colour in the box and on the checklist row`, boxCol && rowCol && boxCol.c === rowCol.c && /\binfo\b/.test(boxCol.cls), { rowCol, boxCol });
      await safe(p, () => document.querySelector('#overlays [data-cropenbox] [data-no]').click()); await W(p, 800);
      const d = await jd(p, 's8');
      check(`${vn} S8: "Go back" in the Solo box changes nothing`, d.status === 'working' && !d.closeRemSnap, d.status);
    }

    // ===== S11: tick on a job canceled on site after the screen was drawn → "job was canceled", not "company settings"
    {
      await as(p, 'u_owner'); await mkReady(p, 's11', 'JOB-S11', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 's11', 'completion'); await clearToasts(p);
      await safe(p, async () => { await db.doc('jobs/s11').update({ canceled: { reason: 'Customer not home', by: 'Jordan Cole', byId: 'u_tech1', at: new Date().toISOString() } }); });
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1500);
      const d = await jd(p, 's11'), t = await toasts(p);
      check(`${vn} S11: canceled meanwhile → "This job was canceled" message, nothing saved`, !d.closeRem && t.some(x => /This job was canceled/.test(x)) && !t.some(x => /company settings/.test(x)), { cr: d.closeRem, t });
    }

    // ===== S12: "Move down" at the list end (another device reordered) → "already at the bottom", not "changed on another device"
    {
      await as(p, 'u_owner'); await setCfg(p, [{ id: 'cr_p', text: 'First', paths: ['plumbing'], mode: 'reminder' }, { id: 'cr_q', text: 'Second', paths: ['plumbing'], mode: 'reminder' }]);
      await safe(p, () => { S.ui.settingsTab = 'rules'; go('settings'); }); await W(p, 400); await clearToasts(p);
      await safe(p, async () => { await db.doc('app/config').update({ closeReminders: [{ id: 'cr_q', text: 'Second', paths: ['plumbing'], mode: 'reminder' }, { id: 'cr_p', text: 'First', paths: ['plumbing'], mode: 'reminder' }] }); });
      await safe(p, () => document.querySelector('#main [data-critem="cr_p"] [data-crdown]').click()); await W(p, 1200);
      const t = await toasts(p), c = await cfg(p);
      check(`${vn} S12: move at the end → "already at the bottom of the list", list unchanged`, t.some(x => /already at the bottom of the list/.test(x)) && !t.some(x => /changed on another device/.test(x)) && c.map(x => x.id).join() === 'cr_q,cr_p', { t, c: c.map(x => x.id) });
      // a deleted item still gets the "changed on another device" message
      await clearToasts(p); await setCfg(p, [{ id: 'cr_p', text: 'First', paths: ['plumbing'], mode: 'reminder' }, { id: 'cr_q', text: 'Second', paths: ['plumbing'], mode: 'reminder' }]);
      await safe(p, () => { S.ui.settingsTab = 'rules'; go('settings'); }); await W(p, 400); await clearToasts(p);
      await safe(p, async () => { await db.doc('app/config').update({ closeReminders: [{ id: 'cr_q', text: 'Second', paths: ['plumbing'], mode: 'reminder' }] }); });
      await safe(p, () => document.querySelector('#main [data-critem="cr_p"] [data-crdown]').click()); await W(p, 1200);
      const t2 = await toasts(p);
      check(`${vn} S12: move of an item deleted on another device → still "changed on another device"`, t2.some(x => /changed on another device/.test(x)), t2);
    }

    // ===================== CR1c =====================
    // ===== 1. no-licence trades: TWO items — "Work area cleaned up" (reminder) + "Work area left safe" (R34, blocks the tech)
    {
      await as(p, 'u_owner'); await setCfg(p, []);
      const r = await safe(p, () => {
        const mkj = t => Object.assign({}, jobById('j10'), { id: 'tmp_' + t, requiredTrade: t, status: 'working', canceled: null, closeRem: null, closeRemSnap: null, equipmentId: null, readings: {} });
        const out = {};
        for (const t of ['handyman', 'gc', 'painting', 'carpentry', 'hvac', 'electrical', 'plumbing']) {
          const items = completionItems(mkj(t));
          const ls = items.filter(i => /left (clean and )?safe|safe operating|safe working|left safe and covers/i.test(i.label));
          out[t] = { clean: items.filter(i => /work area cleaned up/i.test(i.label)).map(i => ({ rem: i.reminder === true, safety: !!i.safety, id: i.crId })),
            leftSafe: ls.map(i => ({ label: i.label, safety: !!i.safety, reminder: !!i.reminder, ok: i.ok })), old: items.filter(i => /clean and safe/i.test(i.label)).length,
            def: READINGS[t].checks.map(c => c[0] + ':' + c[1] + ':' + !!c[2]).join('|') };
        }
        return out;
      });
      for (const t of ['handyman', 'gc', 'painting', 'carpentry'])
        check(`${vn} CR1c-1: no-licence ${t}: "Work area cleaned up" reminder + "Work area left safe" (not a reminder, not a safety item), no "clean and safe" item`,
          r[t] && r[t].clean.length === 1 && r[t].clean[0].rem && !r[t].clean[0].safety && r[t].clean[0].id === 'cleanup' && r[t].leftSafe.length === 1 && r[t].leftSafe[0].label === 'work area left safe'
          && !r[t].leftSafe[0].safety && !r[t].leftSafe[0].reminder && r[t].leftSafe[0].ok === false && r[t].old === 0 && r[t].def.endsWith('leftSafe:Work area left safe:true'), r[t]);
      const want = { hvac: 'limitsTested:Safety limits tested (high-limit, roll-out, pressure switch) — gas shuts off:false|ventingOk:Venting, combustion air and clearances checked:false|coAlarm:CO alarm present and working:false|leftSafe:Appliance left in safe operating condition:true',
        electrical: 'polarity:Polarity verified:false|gfci:GFCI / AFCI tested:false|leftSafe:Installation left safe and covers secured:true', plumbing: 'noLeaks:No leaks at connections:false|leftSafe:System left in safe working order:true' };
      for (const t of ['hvac', 'electrical', 'plumbing'])
        check(`${vn} CR1c-1: ${t} unchanged (same checks, left-safe is a safety item, one clean-up reminder)`, r[t] && r[t].def === want[t] && r[t].leftSafe.length === 1 && r[t].leftSafe[0].safety === true && r[t].clean.length === 1 && r[t].clean[0].rem, r[t]);
      // settings hint
      await safe(p, () => { S.ui.settingsTab = 'rules'; go('settings'); }); await W(p, 400);
      const hint = await safe(p, () => document.querySelector('#main [data-crsettings] .hint')?.textContent || '');
      check(`${vn} CR1c-1: settings hint says every trade gets "Work area cleaned up" (no "except no-licence")`, /Every trade also gets the built-in reminder “Work area cleaned up”/.test(hint) && !/except no-licence|clean and safe/.test(hint), hint);
    }
    // ===== 1b. carpentry job: left-safe blocks the technician's submit; the clean-up reminder needs a reason to skip
    {
      await mkReady(p, 'nl1', 'JOB-NL1', 'carpentry');
      await safe(p, async () => { const s = await db.doc('jobs/nl1').get(); await db.doc('jobs/nl1').update({ readings: Object.assign({}, s.data().readings, { leftSafe: false }) }); await loadAll(); });
      await as(p, 'u_tech1'); await job(p, 'nl1', 'readings');
      const form = await safe(p, () => { const i = document.querySelector('#main form input[name=leftSafe]'); const l = i && i.closest('label'); return l ? { txt: l.textContent.replace(/\s+/g, ' ').trim(), pill: !!l.querySelector('[data-nolicreq]') } : null; });
      check(`${vn} CR1c-1b: carpentry Checks tab shows "Work area left safe" with "Needed to close (or give a reason)"`, form && /^Work area left safe/.test(form.txt) && form.pill && !/clean/i.test(form.txt), form);
      await job(p, 'nl1', 'completion'); await clearToasts(p);
      const rows = await safe(p, () => ({ cr: !!document.querySelector('#main [data-cr="cleanup"]'), txt: document.querySelector('#main #l')?.textContent.replace(/\s+/g, ' ') || '' }));
      await safe(p, () => { window.__adv = advanceJob(jobById('nl1')); }); await W(p, 1500);
      let d = await jd(p, 'nl1'), t = await toasts(p), bx = await boxInfo(p);
      check(`${vn} CR1c-1b: left-safe not ticked → the technician's submit is refused ("Before submitting, add: work area left safe"), no reminder box`,
        rows.cr && /Work area left safe/.test(rows.txt) && /Work area cleaned up/.test(rows.txt) && d.status === 'working' && !bx && t.some(x => /Before submitting, add: .*work area left safe/.test(x)), { rows, st: d.status, t, bx });
      await safe(p, async () => { const s = await db.doc('jobs/nl1').get(); await db.doc('jobs/nl1').update({ readings: Object.assign({}, s.data().readings, { leftSafe: true }) }); await loadAll(); });
      await job(p, 'nl1', 'completion');
      await safe(p, () => { window.__adv = advanceJob(jobById('nl1')); }); await W(p, 1500);
      bx = await boxInfo(p);
      await safe(p, () => { const f = document.querySelector('#overlays [data-cropenbox]'); f.r0.value = ''; f.requestSubmit(); }); await W(p, 800);
      const still = await boxInfo(p); d = await jd(p, 'nl1');
      const st0 = d.status;
      await safe(p, () => { const f = document.querySelector('#overlays [data-cropenbox]'); f.r0.value = 'Customer cleans up'; f.requestSubmit(); }); await W(p, 2000);
      d = await jd(p, 'nl1');
      check(`${vn} CR1c-1b: left-safe ticked → reminder box lists "Work area cleaned up"; empty reason is refused; with a reason the job is submitted and the skip saved`,
        bx && bx.ids.join() === 'cleanup' && still && st0 === 'working' && d.status === 'completion_review' && d.closeRem.cleanup.skipped === true && d.closeRem.cleanup.reason === 'Customer cleans up'
        && (d.closeRemSnap || []).some(x => x.id === 'cleanup'), { bx, still: !!still, st0, st: d.status, cr: d.closeRem });
    }
    // ===== 1c. approver closes a no-licence job with "work area left safe" open by typing a reason (R34, as before)
    {
      await mkReady(p, 'nl2', 'JOB-NL2', 'carpentry');
      await safe(p, async () => { const s = await db.doc('jobs/nl2').get(); await db.doc('jobs/nl2').update({ status: 'completion_review', readings: Object.assign({}, s.data().readings, { leftSafe: false }), submittedAt: new Date().toISOString(), submittedBy: 'Jordan Cole', submittedById: 'u_tech1' }); await loadAll(); });
      await as(p, 'u_owner'); await job(p, 'nl2', 'completion');
      await safe(p, () => { window.__ap = approveJob(jobById('nl2')); }); await W(p, 1500);
      const msg = await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); return f ? f.querySelector('p')?.textContent : null; });
      await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.r.value = 'Customer site, safe — checked by phone'; f.requestSubmit(); }); await W(p, 2000);
      const d = await jd(p, 'nl2');
      check(`${vn} CR1c-1c: approver "Close anyway" with a reason closes it; override items list "work area left safe" (not the clean-up reminder)`,
        /work area left safe/.test(msg || '') && d.status === 'completed' && (d.review.overrideItems || []).includes('work area left safe') && !(d.review.overrideItems || []).some(x => /cleaned up/.test(x)), { msg, st: d.status, rv: d.review });
    }

    // ===== 2. W1: a tick whose save timed out but did arrive (another device changed another reminder right after) gets its timeline line
    {
      await as(p, 'u_owner'); await setCfg(p, []);
      await mkReady(p, 'l1', 'JOB-L1', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'l1', 'completion'); await clearToasts(p);
      await safe(p, () => { db.runTransaction = async fn => {
        delete db.runTransaction; // only this one call; logEvent etc. use the normal path
        const ups = []; await fn({ get: ref => ref.get(), update: (ref, pp) => ups.push([ref, pp]) });
        for (const [ref, pp] of ups) await ref.update(pp);
        const s = await db.doc('jobs/l1').get();
        await db.doc('jobs/l1').update({ closeRem: Object.assign({}, s.data().closeRem || {}, { cr_o: { done: true, text: 'Other item', by: 'Other Device', byId: 'u_x', at: new Date().toISOString() } }) });
        return new Promise(() => {}); // the answer never comes back → timeout
      }; });
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 5000);
      await safe(p, () => { delete db.runTransaction; });
      const d = await jd(p, 'l1'), t = await toasts(p), ev = await evs(p, 'l1', 'task');
      check(`${vn} CR1c-2 (W1): timed-out tick that arrived → counted as saved, ONE "Reminder done" timeline line, no failure toast`,
        d.closeRem.cleanup?.done === true && d.closeRem.cr_o?.done === true && ev.filter(x => /^Reminder done: Work area cleaned up/.test(x)).length === 1 && !t.some(x => /Not on the record|nothing was saved|couldn|timed out|no answer/i.test(x)), { cr: d.closeRem, t, ev });
    }

    // ===== 3 + 4. after a send-back EVERY skip is asked again (row Skip too); ticks stay; the hint shows even with an empty old reason
    {
      await as(p, 'u_owner'); await setCfg(p, [{ id: 'cr_e', text: 'Explain the work', paths: ['plumbing'], mode: 'reminder' }, { id: 'cr_t', text: 'Thermostat set back', paths: ['plumbing'], mode: 'reminder' }]);
      await mkReady(p, 'sb', 'JOB-SB', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'sb', 'completion');
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crskip]').click()); await W(p, 300);
      await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.r.value = 'row reason'; f.requestSubmit(); }); await W(p, 1500);
      await safe(p, () => document.querySelector('#main [data-cr="cr_t"] [data-crtick]').click()); await W(p, 1500);
      await safe(p, () => { window.__adv = advanceJob(jobById('sb')); }); await W(p, 1500);
      const bx0 = await boxInfo(p);
      await safe(p, () => { const f = document.querySelector('#overlays [data-cropenbox]'); f.r0.value = ''; f.requestSubmit(); }); await W(p, 2000);
      const d0 = await jd(p, 'sb');
      await as(p, 'u_owner'); await job(p, 'sb', 'overview');
      await safe(p, () => sendBackJob(jobById('sb'))); await W(p, 300);
      await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.r.value = 'Please check again'; f.requestSubmit(); }); await W(p, 1500);
      await as(p, 'u_tech1'); await job(p, 'sb', 'completion');
      const rc = await row(p, 'cleanup'), rt = await row(p, 'cr_t'), re = await row(p, 'cr_e');
      await safe(p, () => { window.__adv = advanceJob(jobById('sb')); }); await W(p, 1500);
      const bx = await boxInfo(p);
      const hints = await safe(p, () => [...document.querySelectorAll('#overlays [data-cropenbox] [data-cropen]')].map(x => x.dataset.cropen + ':' + !!x.querySelector('[data-crprev]')));
      check(`${vn} CR1c-3: send-back → the row-skipped "Work area cleaned up" is open again (row + box, "row reason" filled in); the ticked item stays ticked`,
        bx0 && bx0.ids.join() === 'cr_e' && d0.status === 'completion_review' && rc && rc.st === 'open' && /row reason/.test(rc.hist || '') && rt && rt.st === 'done' && bx && bx.ids.includes('cleanup') && !bx.ids.includes('cr_t')
        && bx.vals[bx.ids.indexOf('cleanup')] === 'row reason', { bx0, d0: d0.status, rc, rt, bx });
      check(`${vn} CR1c-4 (S2): the company item skipped with NO reason is listed again with the "sent back — check it again" hint (both items have it)`,
        re && re.st === 'open' && bx && bx.ids.includes('cr_e') && bx.vals[bx.ids.indexOf('cr_e')] === '' && (hints || []).includes('cr_e:true') && (hints || []).includes('cleanup:true') && bx.prev === 2, { re, bx, hints });
      await safe(p, () => document.querySelector('#overlays [data-cropenbox] [data-no]').click()); await W(p, 600);
      // a NEW row skip after the send-back counts as skipped (not asked again before the next submit)
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crskip]').click()); await W(p, 300);
      await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.r.value = 'new reason'; f.requestSubmit(); }); await W(p, 1500);
      const rc2 = await row(p, 'cleanup');
      check(`${vn} CR1c-3: a new row Skip after the send-back counts as skipped`, rc2 && rc2.st === 'skipped' && /new reason/.test(rc2.txt), rc2);
      await setCfg(p, []);
    }

    // ===== 5. S3: an untick goes into the entry's history (who / when)
    {
      await mkReady(p, 'uh', 'JOB-UH', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'uh', 'completion');
      for (let n = 0; n < 3; n++) { await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1300); }
      const d = await jd(p, 'uh'), h = d.closeRem.cleanup.history || [];
      check(`${vn} CR1c-5 (S3): tick → untick → tick: history keeps the tick AND the untick (done:false, by, at)`,
        d.closeRem.cleanup.done === true && h.length === 2 && h[0].done === true && h[1].done === false && h[1].by === 'Jordan Cole' && h[1].byId === 'u_tech1' && !!h[1].at, d.closeRem.cleanup);
      // the last-10 limit still holds
      for (let n = 0; n < 10; n++) { await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 900); }
      const d2 = await jd(p, 'uh');
      check(`${vn} CR1c-5 (S3): history stays at the last 10`, (d2.closeRem.cleanup.history || []).length === 10, (d2.closeRem.cleanup.history || []).length);
    }

    // ===== 6. S4: crSave no longer does the extra jobWriteOk read; a closed / office-canceled job is still refused (inside the save)
    {
      await mkReady(p, 'wo', 'JOB-WO', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'wo', 'completion'); await clearToasts(p);
      await safe(p, () => { window.__jwoN = 0; window.__jwo2 = jobWriteOk; jobWriteOk = async j => { window.__jwoN++; return window.__jwo2(j); }; });
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1300);
      const n = await safe(p, () => window.__jwoN); await safe(p, () => { jobWriteOk = window.__jwo2; });
      const d = await jd(p, 'wo');
      // closed between the fresh read and the save → refused by the check inside the save
      await safe(p, () => { window.__fj = freshJob; freshJob = async (j, a) => { const r = await window.__fj(j, a); if (j.id === 'wo') await db.doc('jobs/wo').update({ status: 'completed', closedAt: new Date().toISOString() }); return r; }; });
      await clearToasts(p);
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1300);
      await safe(p, () => { freshJob = window.__fj; });
      const d2 = await jd(p, 'wo'), t = await toasts(p);
      check(`${vn} CR1c-6 (S4): tick makes no jobWriteOk read; a job closed meanwhile is refused inside the save ("closed on another device"), nothing written`,
        n === 0 && d.closeRem.cleanup.done === true && d2.closeRem.cleanup.done === true && t.some(x => /closed on another device/.test(x)), { n, cr: d2.closeRem, t });
    }

    // ===================== CR1d =====================
    const rowHint = (p2, id) => safe(p2, i => document.querySelector(`#main [data-cr="${i}"] .hint`)?.textContent.replace(/\s+/g, ' ').trim() || '', id);
    const boxPrev = p2 => safe(p2, () => [...document.querySelectorAll('#overlays [data-cropenbox] [data-crprev]')].map(x => x.textContent.trim()));
    const sendBack = async (p2, id, why) => { await safe(p2, i => sendBackJob(jobById(i)), id); await W(p2, 300);
      await safe(p2, w => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.r.value = w; f.requestSubmit(); }, why); await W(p2, 1500); };
    // ===== D1. W1: row skip → submit → send-back: atSubmit stays false, sentBack:true saved, new hint, asked again with the old reason
    {
      await as(p, 'u_owner'); await setCfg(p, []);
      await mkReady(p, 'rs', 'JOB-RS', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'rs', 'completion');
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crskip]').click()); await W(p, 300);
      await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.r.value = 'row why'; f.requestSubmit(); }); await W(p, 1500);
      await safe(p, () => { window.__adv = advanceJob(jobById('rs')); }); await W(p, 2500);
      const d0 = await jd(p, 'rs');
      await as(p, 'u_owner'); await job(p, 'rs', 'overview');
      await sendBack(p, 'rs', 'Check the clean-up');
      const d1 = await jd(p, 'rs'), sbEv = await evs(p, 'rs', 'sent_back');
      check(`${vn} CR1d-1 (W1): send-back after a row skip → status working, review saved, atSubmit NOT set, sentBack:true saved, old who/reason kept, one timeline line`,
        d0.status === 'completion_review' && d0.closeRem.cleanup.skipped === true && d0.closeRem.cleanup.atSubmit === undefined
        && d1.status === 'working' && d1.review?.decision === 'sent_back' && d1.review?.reason === 'Check the clean-up' && d1.sendBacks === 1
        && d1.closeRem.cleanup.atSubmit === undefined && d1.closeRem.cleanup.sentBack === true && d1.closeRem.cleanup.reason === 'row why' && d1.closeRem.cleanup.byId === 'u_tech1'
        && sbEv.length === 1 && sbEv[0] === 'Check the clean-up', { d0: d0.closeRem, d1: { st: d1.status, rv: d1.review, n: d1.sendBacks, cr: d1.closeRem }, sbEv });
      await as(p, 'u_tech1'); await job(p, 'rs', 'completion');
      const r = await row(p, 'cleanup'), h = await rowHint(p, 'cleanup');
      await safe(p, () => { window.__adv = advanceJob(jobById('rs')); }); await W(p, 1500);
      const bx = await boxInfo(p), bp = await boxPrev(p);
      check(`${vn} CR1d-1 (W1): row + box say "Skipped before the last submit — the job was sent back" (not "at the last submit"); asked again with "row why"`,
        r && r.st === 'open' && /Skipped before the last submit — the job was sent back/.test(h) && /row why/.test(h) && !/At the last submit/.test(h)
        && bx && bx.ids.join() === 'cleanup' && bx.vals[0] === 'row why' && bp.length === 1 && /^Skipped before the last submit — the job was sent back/.test(bp[0]), { r, h, bx, bp });
      await safe(p, () => document.querySelector('#overlays [data-cropenbox] [data-no]').click()); await W(p, 600);
      // re-tick: the new entry has no sentBack; the history keeps the earlier state WITH sentBack (and no atSubmit)
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1500);
      const d2 = await jd(p, 'rs'), hh = d2.closeRem.cleanup.history || [], last = hh[hh.length - 1] || {};
      check(`${vn} CR1d-1 (W1): re-tick after the send-back → entry done, no sentBack on it; history entry has sentBack:true, skipped, "row why", no atSubmit`,
        d2.closeRem.cleanup.done === true && d2.closeRem.cleanup.sentBack === undefined && d2.closeRem.cleanup.atSubmit === undefined
        && last.sentBack === true && last.skipped === true && last.reason === 'row why' && last.atSubmit === undefined, d2.closeRem.cleanup);
      // untick, then a NEW row skip: saved without sentBack and counted as skipped
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1500);
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crskip]').click()); await W(p, 300);
      await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.r.value = 'newer why'; f.requestSubmit(); }); await W(p, 1500);
      const d3 = await jd(p, 'rs'), r3 = await row(p, 'cleanup');
      check(`${vn} CR1d-1 (W1): a new row skip after the send-back has no sentBack and shows as skipped`,
        d3.closeRem.cleanup.skipped === true && d3.closeRem.cleanup.reason === 'newer why' && d3.closeRem.cleanup.sentBack === undefined && r3 && r3.st === 'skipped', { cr: d3.closeRem.cleanup, r3 });
    }
    // ===== D2. a submit-box skip keeps the old hint ("at the last submit"); send-back does not add sentBack to it
    {
      await mkReady(p, 'bs', 'JOB-BS', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'bs', 'completion');
      await safe(p, () => { window.__adv = advanceJob(jobById('bs')); }); await W(p, 1500);
      await safe(p, () => { const f = document.querySelector('#overlays [data-cropenbox]'); f.r0.value = 'box why'; f.requestSubmit(); }); await W(p, 2000);
      await as(p, 'u_owner'); await job(p, 'bs', 'overview');
      await sendBack(p, 'bs', 'Again');
      const d1 = await jd(p, 'bs');
      await as(p, 'u_tech1'); await job(p, 'bs', 'completion');
      const r = await row(p, 'cleanup'), h = await rowHint(p, 'cleanup');
      await safe(p, () => { window.__adv = advanceJob(jobById('bs')); }); await W(p, 1500);
      const bx = await boxInfo(p), bp = await boxPrev(p);
      check(`${vn} CR1d-2: submit-box skip → atSubmit:true, no sentBack; row "At the last submit", box "Skipped at the last submit", "box why" filled in`,
        d1.status === 'working' && d1.closeRem.cleanup.atSubmit === true && d1.closeRem.cleanup.sentBack === undefined && r && r.st === 'open' && /At the last submit: skipped by Jordan Cole: box why/.test(h)
        && bx && bx.vals[0] === 'box why' && bp.length === 1 && /^Skipped at the last submit — the job was sent back/.test(bp[0]), { cr: d1.closeRem, r, h, bx, bp });
      await safe(p, () => document.querySelector('#overlays [data-cropenbox] [data-no]').click()); await W(p, 600);
    }
    // ===== D3. W2: same user, same state already on the server → "Already saved.", nothing written; another user → "on another device"
    {
      await mkReady(p, 'as', 'JOB-AS', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'as', 'completion'); await clearToasts(p);
      await safe(p, () => { window.__wN = 0; window.__wd = writeDocR; writeDocR = async (pa, ...a) => { if (pa === 'jobs/as') window.__wN++; return window.__wd(pa, ...a); }; });
      const mine = { done: true, text: 'Work area cleaned up', by: 'Jordan Cole', byId: 'u_tech1', at: '2026-01-02T00:00:00.000Z' };
      await safe(p, async o => { await db.doc('jobs/as').update({ closeRem: { cleanup: o } }); }, mine); // screen still shows "Tick"
      const shown = (await row(p, 'cleanup'))?.st;
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1500);
      let d = await jd(p, 'as'), t = await toasts(p), ev = await evs(p, 'as', 'task'), n = await safe(p, () => window.__wN);
      check(`${vn} CR1d-3 (W2): same user re-taps Tick, the tick is already on the server → "Already saved.", no write, no "another device", no timeline line`,
        shown === 'open' && n === 0 && JSON.stringify(d.closeRem.cleanup) === JSON.stringify(mine) && t.some(x => /Already saved\./.test(x)) && !t.some(x => /another device/.test(x)) && ev.length === 0, { shown, n, cr: d.closeRem, t, ev });
      // untick: screen shows done; the server already has MY untick
      await job(p, 'as', 'completion'); await clearToasts(p);
      const mineU = { done: false, text: 'Work area cleaned up', by: 'Jordan Cole', byId: 'u_tech1', at: '2026-01-03T00:00:00.000Z' };
      await safe(p, async o => { await db.doc('jobs/as').update({ closeRem: { cleanup: o } }); }, mineU);
      await safe(p, () => { window.__wN = 0; });
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1500);
      d = await jd(p, 'as'); t = await toasts(p); n = await safe(p, () => window.__wN);
      check(`${vn} CR1d-3 (W2): same user re-taps Untick, already unticked by them → "Already saved.", no write`,
        n === 0 && JSON.stringify(d.closeRem.cleanup) === JSON.stringify(mineU) && t.some(x => /Already saved\./.test(x)) && !t.some(x => /another device/.test(x)), { n, cr: d.closeRem, t });
      // skip: screen shows open; the server already has MY skip
      await job(p, 'as', 'completion'); await clearToasts(p);
      const mineS = { skipped: true, reason: 'my reason', text: 'Work area cleaned up', by: 'Jordan Cole', byId: 'u_tech1', at: '2026-01-04T00:00:00.000Z' };
      await safe(p, async o => { await db.doc('jobs/as').update({ closeRem: { cleanup: o } }); }, mineS);
      await safe(p, () => { window.__wN = 0; });
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crskip]').click()); await W(p, 300);
      await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.r.value = 'my reason'; f.requestSubmit(); }); await W(p, 1500);
      d = await jd(p, 'as'); t = await toasts(p); n = await safe(p, () => window.__wN);
      check(`${vn} CR1d-3 (W2): same user re-taps Skip, already skipped by them → "Already saved.", no write`,
        n === 0 && JSON.stringify(d.closeRem.cleanup) === JSON.stringify(mineS) && t.some(x => /Already saved\./.test(x)) && !t.some(x => /another device/.test(x)), { n, cr: d.closeRem, t });
      // different user → "Already ticked on another device"
      await safe(p, async () => { await db.doc('jobs/as').update({ closeRem: null }); await loadAll(); });
      await job(p, 'as', 'completion'); await clearToasts(p);
      await safe(p, async o => { await db.doc('jobs/as').update({ closeRem: { cleanup: o } }); }, OTHER);
      await safe(p, () => { window.__wN = 0; });
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1500);
      d = await jd(p, 'as'); t = await toasts(p); n = await safe(p, () => window.__wN);
      check(`${vn} CR1d-4 (W2): another user's tick on the server → "Already ticked on another device", no write, no "Already saved."`,
        n === 0 && d.closeRem.cleanup.byId === 'u_x' && t.some(x => /Already ticked on another device/.test(x)) && !t.some(x => /Already saved\./.test(x)), { n, cr: d.closeRem, t });
      // same user, DIFFERENT state (screen open → Skip; server has my tick) → the old "ticked on another device" message
      await safe(p, async () => { await db.doc('jobs/as').update({ closeRem: null }); await loadAll(); });
      await job(p, 'as', 'completion'); await clearToasts(p);
      await safe(p, async o => { await db.doc('jobs/as').update({ closeRem: { cleanup: o } }); }, mine);
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crskip]').click()); await W(p, 300);
      await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.r.value = 'x'; f.requestSubmit(); }); await W(p, 1500);
      d = await jd(p, 'as'); t = await toasts(p);
      check(`${vn} CR1d-4 (W2): same user, different state (Skip while their tick is on the server) → "ticked on another device", nothing changed`,
        d.closeRem.cleanup.done === true && t.some(x => /ticked on another device/.test(x)) && !t.some(x => /Already saved\./.test(x)), { cr: d.closeRem, t });
      await safe(p, () => { writeDocR = window.__wd; });
    }
    // ===== D4. S1: send-back re-checks the job inside the save; marks come from the server copy
    {
      await mkReady(p, 'sx', 'JOB-SX', 'plumbing');
      await safe(p, async () => { await db.doc('jobs/sx').update({ status: 'completion_review', submittedAt: new Date().toISOString() }); await loadAll(); });
      await as(p, 'u_owner'); await job(p, 'sx', 'overview'); await clearToasts(p);
      // another device closes the job right after the send-back's fresh read
      await safe(p, () => { window.__fs = freshJob; freshJob = async (j, a) => { const r = await window.__fs(j, a); if (j.id === 'sx') await db.doc('jobs/sx').update({ status: 'completed', closedAt: new Date().toISOString() }); return r; }; });
      await sendBack(p, 'sx', 'Fix it');
      await safe(p, () => { freshJob = window.__fs; });
      const d = await jd(p, 'sx'), t = await toasts(p), ev = await evs(p, 'sx', 'sent_back'), ov = await safe(p, () => document.querySelector('#overlays').children.length);
      check(`${vn} CR1d-5 (S1): job left review between the fresh read and the save → send-back refused ("changed on another device"), nothing written, form closed`,
        d.status === 'completed' && !d.review && !d.sendBacks && ev.length === 0 && t.some(x => /changed on another device/.test(x)) && ov === 0, { st: d.status, rv: d.review, t, ev, ov });
      // a skip that is on the server copy (not on the copy read by freshJob) is marked from the server copy
      await mkReady(p, 'sy', 'JOB-SY', 'plumbing');
      await safe(p, async () => { await db.doc('jobs/sy').update({ status: 'completion_review', submittedAt: new Date().toISOString() }); await loadAll(); });
      await as(p, 'u_owner'); await job(p, 'sy', 'overview'); await clearToasts(p);
      await safe(p, () => { window.__fs = freshJob; freshJob = async (j, a) => { const r = await window.__fs(j, a); if (j.id === 'sy') await db.doc('jobs/sy').update({ closeRem: { cleanup: { skipped: true, reason: 'late skip', text: 'Work area cleaned up', by: 'Jordan Cole', byId: 'u_tech1', at: new Date().toISOString() } } }); return r; }; });
      await sendBack(p, 'sy', 'Fix it');
      await safe(p, () => { freshJob = window.__fs; });
      const d2 = await jd(p, 'sy'), t2 = await toasts(p);
      check(`${vn} CR1d-5 (S1): send-back works; closeRem marks are worked out from the server copy read in the save`,
        d2.status === 'working' && d2.review?.decision === 'sent_back' && d2.sendBacks === 1 && d2.closeRem?.cleanup?.sentBack === true && d2.closeRem.cleanup.reason === 'late skip'
        && t2.some(x => /Sent back to the technician/.test(x)), { st: d2.status, cr: d2.closeRem, t2 });
    }
    // ===== D5. S3: a tick refused because the job was closed meanwhile → render() (side bar / tabs), not only renderMain()
    {
      await mkReady(p, 'rr', 'JOB-RR', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'rr', 'completion'); await clearToasts(p);
      await safe(p, () => { window.__fr = freshJob; freshJob = async (j, a) => { const r = await window.__fr(j, a); if (j.id === 'rr') await db.doc('jobs/rr').update({ status: 'completed', closedAt: new Date().toISOString() }); return r; }; });
      await safe(p, () => { window.__rN = 0; window.__rd = render; render = (...a) => { window.__rN++; return window.__rd(...a); }; });
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crtick]').click()); await W(p, 1300);
      await safe(p, () => { freshJob = window.__fr; render = window.__rd; });
      const n = await safe(p, () => window.__rN), t = await toasts(p), d = await jd(p, 'rr');
      check(`${vn} CR1d-6 (S3): refused on a closed job → "closed on another device" and render() is called`, n >= 1 && t.some(x => /closed on another device/.test(x)) && !d.closeRem, { n, t });
    }

    // ===================== CR1e =====================
    const notifs = p2 => safe(p2, async () => (await db.collection('notifications').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));
    const inReview = (p2, id, extra) => safe(p2, async ([i, x]) => { await db.doc('jobs/' + i).update(Object.assign({ status: 'completion_review', submittedAt: new Date().toISOString() }, x || {})); await loadAll(); }, [id, extra || null]);
    // the next transaction: its answer never comes back (timeout) and its write is held back (not on the server yet)
    const holdTx = p2 => safe(p2, () => { window.__held = []; db.runTransaction = async fn => {
      delete db.runTransaction;
      const ups = []; await fn({ get: ref => ref.get(), update: (ref, pp) => ups.push([ref, pp]) });
      window.__held = ups; return new Promise(() => {}); }; });
    // ===== E1. W1: send-back retry from the same form after "result unknown"; the first write landed meanwhile
    for (const landed of [true, false]) {
      const id = landed ? 'ra' : 'rb', ref = landed ? 'JOB-RA' : 'JOB-RB';
      await as(p, 'u_owner'); await setCfg(p, []);
      await mkReady(p, id, ref, 'plumbing'); await inReview(p, id);
      await job(p, id, 'overview'); await clearToasts(p);
      await holdTx(p);
      await safe(p, i => sendBackJob(jobById(i)), id); await W(p, 300);
      await safe(p, () => { const f = [...document.querySelectorAll('#overlays form')].pop(); window.__sbf = f; f.r.value = 'Fix the vent'; f.requestSubmit(); }); await W(p, 5000);
      await safe(p, () => { delete db.runTransaction; });
      const t0 = await toasts(p), ov0 = await safe(p, () => document.querySelector('#overlays').children.length), d0 = await jd(p, id), held = await safe(p, () => window.__held.length);
      if (landed) await safe(p, async () => { for (const [r, pp] of window.__held) await r.update(pp); });
      await clearToasts(p);
      const nb = ((await notifs(p)) || []).filter(x => x.jobId === id).length;
      await safe(p, () => window.__sbf.requestSubmit()); await W(p, 2000);
      const d = await jd(p, id), t = await toasts(p), ev = await evs(p, id, 'sent_back'), ov = await safe(p, () => document.querySelector('#overlays').children.length);
      const nn = ((await notifs(p)) || []).filter(x => x.jobId === id && x.toUser === 'u_tech1' && new RegExp('sent ' + ref + ' back: Fix the vent').test(x.message || ''));
      const at0 = held ? await safe(p, () => window.__held[0][1].review.at) : null;
      check(`${vn} CR1e-1 (W1): send-back retry, first write ${landed ? 'LANDED' : 'did NOT land'} → success: status working, sendBacks 1, ONE timeline line, ONE notice, "Sent back" toast, no "changed on another device", form closed`,
        held === 1 && d0.status === 'completion_review' && ov0 >= 1 && t0.length > 0
        && d.status === 'working' && d.sendBacks === 1 && d.review?.reason === 'Fix the vent' && d.review?.at === at0 && ev.length === 1 && ev[0] === 'Fix the vent'
        && nb === 0 && nn.length === 1 && t.some(x => /Sent back to the technician/.test(x)) && !t.some(x => /changed on another device/.test(x)) && ov === 0,
        { held, d0: d0.status, ov0, t0, st: d.status, n: d.sendBacks, rv: d.review, at0, ev, nb, nn: nn.length, t, ov });
    }
    // ===== E2. owner decision: same user, Skip with a DIFFERENT reason = a new skip; same reason = "Already saved."; another user = refused
    {
      await as(p, 'u_owner'); await setCfg(p, []);
      await mkReady(p, 'sr', 'JOB-SR', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'sr', 'completion'); await clearToasts(p);
      await safe(p, () => { window.__wN = 0; window.__wd2 = writeDocR; writeDocR = async (pa, ...a) => { if (pa === 'jobs/sr') window.__wN++; return window.__wd2(pa, ...a); };
        window.__txN = 0; window.__pz2 = pzTx; pzTx = async (j, mk, ...a) => window.__pz2(j, c => { const r = mk(c); if (j.id === 'sr' && r && typeof r === 'object') window.__txN++; return r; }, ...a); });
      const skipA = { skipped: true, reason: 'reason A', text: 'Work area cleaned up', by: 'Jordan Cole', byId: 'u_tech1', at: '2026-01-05T00:00:00.000Z' };
      await safe(p, async o => { await db.doc('jobs/sr').update({ closeRem: { cleanup: o } }); }, skipA); // screen still shows "open"
      const doSkip = async why => { await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crskip]').click()); await W(p, 300);
        await safe(p, w => { const f = [...document.querySelectorAll('#overlays form')].pop(); f.r.value = w; f.requestSubmit(); }, why); await W(p, 1500); };
      await doSkip('reason B');
      let d = await jd(p, 'sr'), t = await toasts(p), ev = await evs(p, 'sr', 'task'), c = d.closeRem.cleanup, h = c.history || [], last = h[h.length - 1] || {};
      let n = await safe(p, () => window.__wN + window.__txN);
      check(`${vn} CR1e-2 (owner decision): same user, server skip "reason A", Skip with "reason B" → saved: reason B, history[-1] reason A, one "Reminder skipped (reason: reason B)" line, no "Already saved.", no "another device"`,
        n >= 1 && c.skipped === true && c.reason === 'reason B' && c.byId === 'u_tech1' && c.at !== skipA.at && last.skipped === true && last.reason === 'reason A'
        && ev.filter(x => /^Reminder skipped \(reason: reason B\)/.test(x)).length === 1 && ev.length === 1 && !t.some(x => /Already saved\./.test(x)) && !t.some(x => /another device/.test(x)),
        { n, c, ev, t });
      // same reason again (with spaces around it) → "Already saved.", nothing written
      await safe(p, async () => { await db.doc('jobs/sr').update({ closeRem: null }); await loadAll(); });
      await job(p, 'sr', 'completion'); await clearToasts(p);
      const skipB = Object.assign({}, skipA, { reason: 'reason B', at: '2026-01-06T00:00:00.000Z' });
      await safe(p, async o => { await db.doc('jobs/sr').update({ closeRem: { cleanup: o } }); }, skipB);
      await safe(p, () => { window.__wN = 0; window.__txN = 0; });
      await doSkip('  reason B  ');
      d = await jd(p, 'sr'); t = await toasts(p); n = await safe(p, () => window.__wN + window.__txN); ev = await evs(p, 'sr', 'task');
      check(`${vn} CR1e-2: same user, same reason again → "Already saved.", no write, entry unchanged, no new timeline line`,
        n === 0 && JSON.stringify(d.closeRem.cleanup) === JSON.stringify(skipB) && t.some(x => /Already saved\./.test(x)) && !t.some(x => /another device/.test(x)) && ev.length === 1, { n, cr: d.closeRem, t, ev });
      // another user's skip → still refused
      await safe(p, async () => { await db.doc('jobs/sr').update({ closeRem: null }); await loadAll(); });
      await job(p, 'sr', 'completion'); await clearToasts(p);
      const skipX = { skipped: true, reason: 'other reason', text: 'Work area cleaned up', by: 'Other Device', byId: 'u_x', at: '2026-01-07T00:00:00.000Z' };
      await safe(p, async o => { await db.doc('jobs/sr').update({ closeRem: { cleanup: o } }); }, skipX);
      await safe(p, () => { window.__wN = 0; window.__txN = 0; });
      await doSkip('reason C');
      d = await jd(p, 'sr'); t = await toasts(p); n = await safe(p, () => window.__wN + window.__txN);
      check(`${vn} CR1e-2: another user's skip on the server → "Already skipped on another device", no write, no "Already saved."`,
        n === 0 && JSON.stringify(d.closeRem.cleanup) === JSON.stringify(skipX) && t.some(x => /Already skipped on another device/.test(x)) && !t.some(x => /Already saved\./.test(x)), { n, cr: d.closeRem, t });
      await safe(p, () => { writeDocR = window.__wd2; pzTx = window.__pz2; });
    }
    // ===== E3. S2: a second send-back with an entry already marked sentBack:true does not rewrite closeRem
    {
      await as(p, 'u_owner'); await setCfg(p, []);
      const marked = { skipped: true, reason: 'old why', text: 'Work area cleaned up', by: 'Jordan Cole', byId: 'u_tech1', at: '2026-01-08T00:00:00.000Z', sentBack: true };
      await mkReady(p, 'm2', 'JOB-M2', 'plumbing'); await inReview(p, 'm2', { sendBacks: 1, closeRem: { cleanup: marked } });
      await safe(p, () => { window.__pz3 = pzTx; window.__pzP = {}; pzTx = async (j, ...a) => { const r = await window.__pz3(j, ...a); window.__pzP[j.id] = r && r.patch; return r; }; });
      await job(p, 'm2', 'overview'); await clearToasts(p);
      await sendBack(p, 'm2', 'Second time');
      let d = await jd(p, 'm2'), pt = await safe(p, () => window.__pzP.m2);
      check(`${vn} CR1e-3 (S2): second send-back, entry already sentBack:true → patch has NO closeRem; status working, sendBacks 2, entry unchanged`,
        pt && !('closeRem' in pt) && d.status === 'working' && d.sendBacks === 2 && JSON.stringify(d.closeRem.cleanup) === JSON.stringify(marked), { pt, st: d.status, n: d.sendBacks, cr: d.closeRem });
      // with one more skip that is NOT marked yet: closeRem is written, only the new one gets sentBack, the old entry unchanged
      const fresh = { skipped: true, reason: 'new why', text: 'Other item', by: 'Jordan Cole', byId: 'u_tech1', at: '2026-01-09T00:00:00.000Z' };
      await mkReady(p, 'm3', 'JOB-M3', 'plumbing'); await inReview(p, 'm3', { sendBacks: 1, closeRem: { cleanup: marked, cr_z: fresh } });
      await job(p, 'm3', 'overview'); await clearToasts(p);
      await sendBack(p, 'm3', 'Third time');
      d = await jd(p, 'm3'); pt = await safe(p, () => window.__pzP.m3);
      check(`${vn} CR1e-3 (S2): an unmarked skip next to a marked one → closeRem written; new entry gets sentBack:true, the marked one unchanged`,
        pt && pt.closeRem && d.status === 'working' && d.closeRem.cr_z.sentBack === true && d.closeRem.cr_z.reason === 'new why' && JSON.stringify(d.closeRem.cleanup) === JSON.stringify(marked), { pt, cr: d.closeRem });
      await safe(p, () => { pzTx = window.__pz3; });
    }

    // ===== screenshot: no-licence job's closing checklist (phone, scale 2)
    if (vn === 'phone') {
      await as(p, 'u_owner'); await setCfg(p, [{ id: 'cr_e', text: 'Explain the work to the customer', paths: ['nolicence'], mode: 'reminder' }]);
      await mkReady(p, 'nl3', 'JOB-NL3', 'carpentry');
      await safe(p, async () => { const s = await db.doc('jobs/nl3').get(); await db.doc('jobs/nl3').update({ readings: Object.assign({}, s.data().readings, { leftSafe: false }) }); await loadAll(); });
      await as(p, 'u_tech1'); await job(p, 'nl3', 'completion'); await W(p, 500); await clearToasts(p);
      await safe(p, () => document.querySelector('#main [data-cropenlist]').closest('.card').scrollIntoView({ block: 'start' })); await W(p, 400);
      await p.setViewportSize({ width: 375, height: 1900 }); await W(p, 400); // phone width, tall enough for the whole checklist
      await safe(p, () => document.querySelector('#main [data-cropenlist]').closest('.card').scrollIntoView({ block: 'start' })); await W(p, 400);
      await p.screenshot({ path: path.join(OUT, 'cr1e_nolicence_phone.png') });
      await p.setViewportSize({ width: 375, height: 812 }); await W(p, 300);
      await setCfg(p, []);
    }

    const pe = log.filter(l => /pageerror/.test(l));
    check(`${vn}: no page errors`, pe.length === 0, pe);
    await ctx.close();
  }
  await b.close();
  const f = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - f}/${results.length} passed`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
