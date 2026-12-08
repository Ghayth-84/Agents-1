// cr1: CR1 "closing reminders" — "Work area cleaned up" on every trade, skip needs a reason, company reminders (owner only:
// add / edit / reorder / delete), Required blocks Submit, Reminder does not, one open-items list before Submit, XSS text shown
// as text, a submitted job keeps its items after the owner edits them. Phone 375 + desktop 1280.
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
const XSS = '<img src=x onerror="window.__xss=1">Clean <b>filters</b>';

(async () => {
  const b = await chromium.launch();
  for (const [vn, vp] of [['phone', { width: 375, height: 812 }], ['desktop', { width: 1280, height: 860 }]]) {
    const { ctx, page: p, log } = await open(b, vp);

    // ===== 1. "Work area cleaned up" on every trade (CR1c owner decision: no-licence too; their old "Work area left clean and safe" is now "Work area left safe")
    {
      await as(p, 'u_owner');
      const r = await safe(p, () => {
        const mkj = t => Object.assign({}, jobById('j10'), { id: 'tmp_' + t, requiredTrade: t, status: 'working', canceled: null, closeRem: null, closeRemSnap: null, equipmentId: null });
        const out = {};
        for (const t of ['hvac', 'electrical', 'plumbing', 'refrigeration', 'handyman', 'gc', 'painting', 'carpentry']) {
          const j = mkj(t), labels = completionItems(j).map(i => i.label);
          out[t] = { clean: labels.filter(l => /work area cleaned up/i.test(l)).length, leftClean: labels.filter(l => /work area left clean and safe/i.test(l)).length, leftSafeNl: labels.filter(l => /^work area left safe$/i.test(l)).length,
            cleanItem: completionItems(j).find(i => /work area cleaned up/i.test(i.label)) };
        }
        return out;
      });
      for (const t of ['hvac', 'electrical', 'plumbing', 'refrigeration'])
        check(`${vn} 1: ${t} closing checklist has ONE "Work area cleaned up" reminder (not a safety item, does not block)`, r[t] && r[t].clean === 1 && r[t].leftClean === 0 && r[t].cleanItem.reminder === true && !r[t].cleanItem.safety && r[t].cleanItem.ok === false, r[t]);
      for (const t of ['handyman', 'gc', 'painting', 'carpentry'])
        check(`${vn} 1: no-licence ${t}: ONE "Work area cleaned up" reminder + ONE "Work area left safe" item (CR1c; was "Work area left clean and safe", no clean-up item)`, r[t] && r[t].clean === 1 && r[t].leftClean === 0 && r[t].leftSafeNl === 1 && r[t].cleanItem.reminder === true, r[t]);
      // code-based gas safety items unchanged
      const g = await safe(p, () => READINGS.hvac.checks.map(c => c[0] + ':' + c[1] + ':' + !!c[2]).join('|'));
      check(`${vn} 1: gas readings checks unchanged (limitsTested, ventingOk, coAlarm, leftSafe required)`, g === 'limitsTested:Safety limits tested (high-limit, roll-out, pressure switch) — gas shuts off:false|ventingOk:Venting, combustion air and clearances checked:false|coAlarm:CO alarm present and working:false|leftSafe:Appliance left in safe operating condition:true', g);
      // sample company reminders present (demo data)
      const s = await cfg(p);
      check(`${vn} 1: example data has 2 sample company reminders (both "Reminder only")`, Array.isArray(s) && s.length === 2 && s.every(x => x.mode === 'reminder'), s);
    }

    // ===== 2. skip needs a reason (clean-up), saved on the job record; tick / untick
    {
      await mkReady(p, 'cr_a', 'JOB-2001', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'cr_a', 'completion');
      const rows = await safe(p, () => [...document.querySelectorAll('#main [data-cr]')].map(r => ({ id: r.dataset.cr, st: r.dataset.crst, txt: r.querySelector('b').textContent, company: !!r.querySelector('[data-crcompany]'), skip: !!r.querySelector('[data-crskip]'), tick: !!r.querySelector('[data-crtick]') })));
      check(`${vn} 2: checklist shows clean-up + company reminder rows with Tick and Skip; company one labelled "Company reminder"`, rows.length === 2 && rows[0].id === 'cleanup' && !rows[0].company && rows[1].company && rows.every(x => x.tick && x.skip && x.st === 'open'), rows);
      await safe(p, () => document.querySelector('#main [data-cr="cleanup"] [data-crskip]').click()); await W(p, 300);
      await safe(p, () => { const f = document.querySelector('#overlays form'); f.r.value = '   '; f.requestSubmit(); }); await W(p, 300);
      const still = await safe(p, () => !!document.querySelector('#overlays form') && /Give a short reason/.test(document.querySelector('#toasts').textContent + (document.querySelector('.ferr,.field-err,[data-err]')?.textContent || '')));
      const d0 = await jd(p, 'cr_a');
      check(`${vn} 2: skipping "Work area cleaned up" with an empty reason is refused (box stays, nothing saved)`, still && !(d0.closeRem && d0.closeRem.cleanup), { still, cr: d0.closeRem });
      await safe(p, () => { const f = document.querySelector('#overlays form'); f.r.value = 'Customer asked us to leave the old box'; f.requestSubmit(); }); await W(p, 700);
      const d1 = await jd(p, 'cr_a');
      const row = await safe(p, () => { const r = document.querySelector('#main [data-cr="cleanup"]'); return { st: r.dataset.crst, hint: r.querySelector('.hint').textContent }; });
      check(`${vn} 2: with a reason the skip is saved on the job record (reason, who, when, text) and shown`, d1.closeRem && d1.closeRem.cleanup && d1.closeRem.cleanup.skipped === true && d1.closeRem.cleanup.reason === 'Customer asked us to leave the old box' && d1.closeRem.cleanup.by === 'Jordan Cole' && d1.closeRem.cleanup.text === 'Work area cleaned up' && row.st === 'skipped' && /Customer asked us/.test(row.hint), { cr: d1.closeRem, row });
      // tick then untick the company reminder
      await safe(p, () => document.querySelector('#main [data-cr="cr_explain"] [data-crtick]').click()); await W(p, 700);
      const d2 = await jd(p, 'cr_a');
      await safe(p, () => document.querySelector('#main [data-cr="cr_explain"] [data-crtick]').click()); await W(p, 700);
      const d3 = await jd(p, 'cr_a');
      check(`${vn} 2: tick saves done:true, untick saves done:false (company reminder)`, d2.closeRem.cr_explain.done === true && d3.closeRem.cr_explain.done === false, [d2.closeRem.cr_explain, d3.closeRem.cr_explain]);
      // company "Reminder only" skip: reason optional
      await safe(p, () => document.querySelector('#main [data-cr="cr_explain"] [data-crskip]').click()); await W(p, 300);
      await safe(p, () => { const f = document.querySelector('#overlays form'); f.requestSubmit(); }); await W(p, 700);
      const d4 = await jd(p, 'cr_a');
      check(`${vn} 2: a company "Reminder only" can be skipped with no reason`, d4.closeRem.cr_explain.skipped === true && d4.closeRem.cr_explain.reason === '', d4.closeRem.cr_explain);
      // the accountant / other technician can't tick
      await as(p, 'u_acct'); await job(p, 'cr_a', 'completion');
      const acc = await safe(p, () => document.querySelectorAll('#main [data-crtick],#main [data-crskip]').length);
      check(`${vn} 2: accountant sees the reminders but no Tick / Skip buttons`, acc === 0, acc);
    }

    // ===== 3. owner adds / edits / reorders / deletes a company reminder (UI); non-owner cannot
    {
      await as(p, 'u_owner');
      await safe(p, () => { S.ui.settingsTab = 'rules'; go('settings'); }); await W(p, 500);
      const card = await safe(p, () => { const c = document.querySelector('#main [data-crsettings]'); return c ? { items: [...c.querySelectorAll('[data-critem]')].map(x => x.dataset.critem), add: !!c.querySelector('[data-cradd]'), note: c.textContent.includes('not TSSA / CSA code rules') } : null; });
      check(`${vn} 3: Settings → Company rules shows "Company closing reminders" with the 2 samples, an Add button and the "not code rules" note`, card && card.items.join() === 'cr_explain,cr_thermo' && card.add && card.note, card);
      // add a Required gas+plumbing item
      await safe(p, () => document.querySelector('#main [data-cradd]').click()); await W(p, 300);
      const form0 = await safe(p, () => { const f = document.querySelector('#overlays [data-crform]'); return { max: f.text.maxLength, paths: [...f.querySelectorAll('input[name=crpath]')].map(i => i.value + ':' + i.checked).join(','), mode: f.querySelector('input[name=mode]:checked').value }; });
      check(`${vn} 3: add form — text max 120, paths default to the company's paths, mode defaults to "Reminder only"`, form0.max === 120 && form0.paths === 'gas:true,electrical:true,plumbing:true,nolicence:true' && form0.mode === 'reminder', form0);
      await safe(p, () => { const f = document.querySelector('#overlays [data-crform]'); f.text.value = ''; f.requestSubmit(); }); await W(p, 300);
      const emptyRefused = await safe(p, () => !!document.querySelector('#overlays [data-crform]'));
      await safe(p, () => { const f = document.querySelector('#overlays [data-crform]'); f.text.value = 'Photos after the work'; f.querySelectorAll('input[name=crpath]').forEach(i => { i.checked = ['gas', 'plumbing'].includes(i.value); }); f.querySelector('input[name=mode][value=required]').checked = true; f.requestSubmit(); }); await W(p, 900);
      let s = await cfg(p);
      const added = s && s.find(x => x.text === 'Photos after the work');
      const aud = await safe(p, () => S.auditlog.map(a => a.what).filter(w => /Company closing reminder/.test(w)));
      check(`${vn} 3: owner adds a Required item (gas + plumbing): saved to the company settings and the Audit log; empty text refused`, emptyRefused && added && added.mode === 'required' && added.paths.join() === 'gas,plumbing' && /^cr_[a-z0-9]+$/.test(added.id) && aud.some(w => /added: “Photos after the work” \(Gas, Plumbing · Required\)/.test(w)), { emptyRefused, added, aud });
      let newId = added && added.id; // CR1b bug 2: an edit of the text gives the item a new id (cr1.js.bak kept the id)
      // edit it
      await safe(p, id => document.querySelector(`#main [data-critem="${id}"] [data-credit]`).click(), newId); await W(p, 300);
      await safe(p, () => { const f = document.querySelector('#overlays [data-crform]'); f.text.value = 'Photos after the work (before and after)'; f.requestSubmit(); }); await W(p, 900);
      s = await cfg(p);
      const edited = s.find(x => x.text === 'Photos after the work (before and after)');
      check(`${vn} 3: owner edits the text (mode and paths kept; CR1b: new id, same place in the list)`, !!edited && edited.mode === 'required' && edited.id !== newId && /^cr_[a-z0-9]+$/.test(edited.id) && !s.some(x => x.id === newId) && s.map(x => x.text).join('|') === "Explain the work to the customer|Thermostat set back to the customer's setting|Photos after the work (before and after)", s);
      newId = edited && edited.id;
      // reorder: move the new (last) item up
      await safe(p, id => document.querySelector(`#main [data-critem="${id}"] [data-crup]`).click(), newId); await W(p, 900);
      s = await cfg(p);
      check(`${vn} 3: owner moves it up (order saved)`, s.map(x => x.id).join() === ['cr_explain', newId, 'cr_thermo'].join(), s.map(x => x.id));
      await safe(p, id => document.querySelector(`#main [data-critem="${id}"] [data-crdown]`).click(), newId); await W(p, 900);
      s = await cfg(p);
      check(`${vn} 3: and back down`, s.map(x => x.id).join() === ['cr_explain', 'cr_thermo', newId].join(), s.map(x => x.id));
      // delete the thermostat sample (confirm)
      await safe(p, () => document.querySelector('#main [data-critem="cr_thermo"] [data-crdel]').click()); await W(p, 300);
      await safe(p, () => [...document.querySelectorAll('#overlays [data-yes]')].pop().click()); await W(p, 900);
      s = await cfg(p);
      check(`${vn} 3: owner deletes an item (after "Delete?" confirm) — gone from the settings`, s.map(x => x.id).join() === ['cr_explain', newId].join(), s.map(x => x.id));
      if (vn === 'phone') { await clearToasts(p); await safe(p, () => document.querySelector('#main [data-crsettings]').scrollIntoView({ block: 'start' })); await W(p, 300); await clearToasts(p); await p.screenshot({ path: path.join(OUT, 'cr1_settings_phone.png'), fullPage: true }); }
      const ov = await safe(p, () => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      check(`${vn} 3: settings page has no sideways scroll`, ov.sw <= ov.cw + 1, ov);
      // non-owner: no Settings screen, and the save function refuses
      for (const u of ['u_super', 'u_dispatch', 'u_tech1']) {
        await as(p, u);
        const r = await safe(p, async () => {
          S.ui.settingsTab = 'rules'; go('settings'); const shown = !!document.querySelector('#main [data-crsettings]');
          const before = JSON.stringify((await db.doc('app/config').get()).data().closeReminders);
          const ok = await crChange(cur => ({ list: cur.concat({ id: 'cr_hack', text: 'hack', paths: ['gas'], mode: 'required' }), what: 'hack' }));
          const after = JSON.stringify((await db.doc('app/config').get()).data().closeReminders);
          const card = crSettingsCard(); return { shown, ok, same: before === after, btns: card.querySelectorAll('[data-cradd],[data-credit],[data-crdel],[data-crup]').length, msg: !!card.querySelector('[data-crnotowner]') };
        });
        check(`${vn} 3: ${u} (not owner) — no Settings screen, a save is refused and changes nothing, no edit buttons`, r && !r.shown && r.ok === false && r.same && r.btns === 0 && r.msg, r);
      }
      await as(p, 'u_owner');
    }

    // ===== 4. Required blocks Submit, Reminder does not; ONE open-items list before Submit
    {
      await mkReady(p, 'cr_b', 'JOB-2002', 'plumbing');
      await as(p, 'u_tech1'); await job(p, 'cr_b', 'completion');
      const list = await safe(p, () => { const c = document.querySelector('#main [data-cropenlist]'); return c ? { block: [...c.querySelectorAll('[data-crblock] li')].map(x => x.textContent), rem: [...c.querySelectorAll('[data-crrem] li')].map(x => x.textContent), cls: c.className } : null; });
      check(`${vn} 4: closing screen shows ONE "Still open" list: Required company item under "must be done", reminders (clean-up + company) under "don't block"`, list && list.block.length === 1 && /Company reminder.*Photos after the work \(before and after\)/.test(list.block[0]) && list.rem.length === 2 && list.rem.some(x => /Work area cleaned up/.test(x)) && list.rem.some(x => /Company reminder.*Explain the work/.test(x)) && /bad/.test(list.cls), list);
      if (vn === 'phone') { await clearToasts(p); await safe(p, () => document.querySelector('#main [data-cropenlist]').scrollIntoView({ block: 'start' })); await W(p, 300); await clearToasts(p); await p.screenshot({ path: path.join(OUT, 'cr1_close_phone.png'), fullPage: true }); }
      // Submit with the Required item open → blocked (the existing "Before submitting, add:" message)
      await clearToasts(p); await safe(p, () => advanceJob(jobById('cr_b'))); await W(p, 700);
      const t1 = await toasts(p), d1 = await jd(p, 'cr_b');
      check(`${vn} 4: Submit with the Required company item unticked is BLOCKED (status stays Working, message names it)`, d1.status === 'working' && t1.some(x => /Before submitting, add: company reminder: Photos after the work/.test(x)) && !t1.some(x => /Work area cleaned up/.test(x)), { st: d1.status, t1 });
      // tick the required one; reminders still open → the open list box, Submit anyway needs the clean-up reason
      await safe(p, id => document.querySelector(`#main [data-cr="${id}"] [data-crtick]`).click(), (await cfg(p)).find(x => x.mode === 'required').id); await W(p, 700);
      await clearToasts(p); await safe(p, () => { window.__adv = advanceJob(jobById('cr_b')); }); await W(p, 800);
      const box = await safe(p, () => { const f = document.querySelector('#overlays [data-cropenbox]'); return f ? { items: [...f.querySelectorAll('[data-cropen]')].map(x => x.dataset.cropen + ':' + x.textContent.trim()) } : null; });
      check(`${vn} 4: with only reminders open, Submit shows ONE list of them (clean-up + company reminder), it does not just refuse`, box && box.items.length === 2 && /^cleanup:Reminder\s*Work area cleaned up/.test(box.items[0]) && /^cr_explain:Company reminder\s*Explain/.test(box.items[1]), box);
      await safe(p, () => document.querySelector('#overlays [data-cropenbox]').requestSubmit()); await W(p, 400);
      const d2 = await jd(p, 'cr_b'), stay = await safe(p, () => !!document.querySelector('#overlays [data-cropenbox]'));
      check(`${vn} 4: "Submit anyway" with no reason for the clean-up item is refused (box stays, still Working)`, stay && d2.status === 'working', { stay, st: d2.status });
      await safe(p, () => { const f = document.querySelector('#overlays [data-cropenbox]'); f.r0.value = 'Customer cleaning up himself'; f.requestSubmit(); }); await W(p, 1500);
      const d3 = await jd(p, 'cr_b'), t3 = await toasts(p);
      const snap = d3.closeRemSnap || [];
      check(`${vn} 4: with the reason it submits (company reminder needs no reason): status In review, skips saved with reasons`, d3.status === 'completion_review' && d3.closeRem.cleanup.skipped === true && d3.closeRem.cleanup.reason === 'Customer cleaning up himself' && d3.closeRem.cr_explain.skipped === true && d3.closeRem.cr_explain.reason === '' && t3.some(x => /Submitted for supervisor review/.test(x)), { st: d3.status, cr: d3.closeRem, t3 });
      check(`${vn} 4: a copy of the items (text + mode) is saved on the job at submit`, snap.length === 3 && snap[0].id === 'cleanup' && snap[0].reasonReq === true && snap.some(x => x.text === 'Photos after the work (before and after)' && x.mode === 'required' && x.company === true) && snap.some(x => x.id === 'cr_explain' && x.mode === 'reminder'), snap);
      const ev = await safe(p, async () => { await loadJobSub('cr_b'); return sub('cr_b').events.filter(e => e.status === 'completion_review').map(e => e.note || ''); });
      check(`${vn} 4: the timeline line for the submit names the reminders not done and the reason`, ev.length === 1 && /Reminders not done: Work area cleaned up \(reason: Customer cleaning up himself\); Explain the work to the customer/.test(ev[0]), ev);
      // "Go back" leaves the job as it was
      await mkReady(p, 'cr_c', 'JOB-2003', 'electrical');
      await as(p, 'u_tech1'); await job(p, 'cr_c', 'completion');
      await safe(p, () => { window.__adv = advanceJob(jobById('cr_c')); }); await W(p, 800);
      const hasBox = await safe(p, () => !!document.querySelector('#overlays [data-cropenbox]'));
      await safe(p, () => document.querySelector('#overlays [data-cropenbox] [data-no]').click()); await W(p, 700);
      const dc = await jd(p, 'cr_c');
      check(`${vn} 4: electrical job (no Required items for that path): Submit shows the reminder list; "Go back" changes nothing`, hasBox && dc.status === 'working' && !dc.closeRem && !dc.closeRemSnap, { hasBox, st: dc.status });
      // all ticked → submits with no box
      for (const id of ['cleanup', 'cr_explain']) { await safe(p, i => document.querySelector(`#main [data-cr="${i}"] [data-crtick]`).click(), id); await W(p, 700); }
      const ol = await safe(p, () => document.querySelector('#main [data-cropenlist]')?.textContent || '');
      await clearToasts(p); await safe(p, () => advanceJob(jobById('cr_c'))); await W(p, 1200);
      const dc2 = await jd(p, 'cr_c'), nobox = await safe(p, () => !document.querySelector('#overlays [data-cropenbox]'));
      check(`${vn} 4: everything ticked → "Nothing open", Submit goes straight through (no box)`, /Nothing open/.test(ol) && nobox && dc2.status === 'completion_review' && dc2.closeRem.cleanup.done === true, { ol, st: dc2.status });
      // approval: reminders (even open in an older copy) never need the "close anyway" reason
      await as(p, 'u_owner'); await clearToasts(p);
      await safe(p, () => approveJob(jobById('cr_b'))); await W(p, 1500);
      const ap = await jd(p, 'cr_b'), pb = await safe(p, () => [...document.querySelectorAll('#overlays h3')].map(h => h.textContent));
      check(`${vn} 4: approver closes the job with no "Close with items missing?" box (skipped reminders are not missing items)`, ap.status === 'completed' && !ap.review.overrideReason && !pb.some(x => /missing/i.test(x)), { st: ap.status, pb, review: ap.review });
    }

    // ===== 5. XSS text in a company item is shown as text (settings, checklist, open list, submit box)
    {
      await as(p, 'u_owner');
      await safe(p, () => { S.ui.settingsTab = 'rules'; go('settings'); }); await W(p, 400);
      await safe(p, () => document.querySelector('#main [data-cradd]').click()); await W(p, 300);
      await safe(p, x => { const f = document.querySelector('#overlays [data-crform]'); f.text.value = x; f.requestSubmit(); }, XSS); await W(p, 900);
      const st = await safe(p, x => { const it = [...document.querySelectorAll('#main [data-critem]')].find(r => r.querySelector('b').textContent === x.replace(/\s+/g, ' ').trim()); return { found: !!it, img: document.querySelectorAll('#main [data-crsettings] img').length, bold: document.querySelectorAll('#main [data-crsettings] b b').length }; }, XSS);
      await mkReady(p, 'cr_d', 'JOB-2004', 'carpentry');
      await as(p, 'u_tech1'); await job(p, 'cr_d', 'completion');
      const ck = await safe(p, x => ({ row: [...document.querySelectorAll('#main [data-cr] b')].some(b => b.textContent === x), list: (document.querySelector('#main [data-cropenlist]')?.textContent || '').includes('<img src=x'), img: document.querySelectorAll('#main img[src="x"]').length }), XSS);
      await safe(p, () => { window.__adv = advanceJob(jobById('cr_d')); }); await W(p, 800);
      const bx = await safe(p, () => { const f = document.querySelector('#overlays [data-cropenbox]'); return f ? { txt: f.textContent.includes('<img src=x'), img: f.querySelectorAll('img').length } : null; });
      await safe(p, () => document.querySelector('#overlays [data-cropenbox] [data-no]')?.click()); await W(p, 400);
      const xs = await safe(p, () => window.__xss === 1);
      check(`${vn} 5: XSS text in a company item is shown as plain text in settings, checklist row, open list and the submit box — no script ran`, st.found && st.img === 0 && st.bold === 0 && ck.row && ck.list && ck.img === 0 && bx && bx.txt && bx.img === 0 && !xs, { st, ck, bx, xs });
      // carpentry: the company items for no-licence apply; CR1c: the clean-up item is there too (was: no clean-up item)
      const ids = await safe(p, () => crDefs(jobById('cr_d')).map(d => d.id));
      check(`${vn} 5: no-licence job: company items for that path apply, plus the built-in clean-up item (CR1c)`, ids.includes('cleanup') && ids.includes('cr_explain'), ids);
    }

    // ===== 6. a submitted job keeps its items after the owner edits / deletes them; an open job follows the new list
    {
      const before = await safe(p, () => crDefs(jobById('cr_b')).map(d => d.id + ':' + d.text + ':' + d.mode).join('|'));
      await as(p, 'u_owner');
      await safe(p, () => { S.ui.settingsTab = 'rules'; go('settings'); }); await W(p, 400);
      const reqId = (await cfg(p)).find(x => x.mode === 'required').id;
      await safe(p, id => document.querySelector(`#main [data-critem="${id}"] [data-credit]`).click(), reqId); await W(p, 300);
      await safe(p, () => { const f = document.querySelector('#overlays [data-crform]'); f.text.value = 'NEW TEXT after submit'; f.querySelector('input[name=mode][value=reminder]').checked = true; f.requestSubmit(); }); await W(p, 900);
      await safe(p, () => document.querySelector('#main [data-critem="cr_explain"] [data-crdel]').click()); await W(p, 300);
      await safe(p, () => [...document.querySelectorAll('#overlays [data-yes]')].pop().click()); await W(p, 900);
      await safe(p, async () => { await loadAll(); });
      const after = await safe(p, () => crDefs(jobById('cr_b')).map(d => d.id + ':' + d.text + ':' + d.mode).join('|'));
      await job(p, 'cr_b', 'completion');
      const shown = await safe(p, () => [...document.querySelectorAll('#main [data-cr] b')].map(b => b.textContent));
      check(`${vn} 6: closed job JOB-2002 keeps the items it was submitted with (old text, old mode, deleted item still there)`, before === after && /Photos after the work \(before and after\):required/.test(after) && /cr_explain:Explain the work to the customer:reminder/.test(after) && shown.includes('Photos after the work (before and after)') && !shown.includes('NEW TEXT after submit'), { before, after, shown });
      const inRev = await safe(p, () => crDefs(jobById('cr_c')).map(d => d.text).join('|'));
      check(`${vn} 6: job in review (JOB-2003) keeps its items too`, /Explain the work to the customer/.test(inRev) && !/NEW TEXT/.test(inRev), inRev);
      const openJ = await safe(p, () => crDefs(jobById('cr_a')).map(d => d.text + ':' + d.mode).join('|'));
      check(`${vn} 6: an open job (not submitted) uses the new list (new text + new mode, deleted item gone)`, /NEW TEXT after submit:reminder/.test(openJ) && !/Explain the work/.test(openJ), openJ);
      // a job submitted before CR1 (no copy) shows no reminders — its history doesn't change
      const old = await safe(p, () => crDefs(jobById('j4')).length + '/' + crDefs(jobById('j1')).length);
      check(`${vn} 6: jobs submitted / closed before CR1 (no copy) get no reminders (history unchanged)`, old === '0/0', old);
      // canceled job: no reminders
      const cx = await safe(p, () => crDefs(Object.assign({}, jobById('cr_a'), { canceled: { reason: 'x' } })).length);
      check(`${vn} 6: canceled job gets no closing reminders`, cx === 0, cx);
    }

    // ===== 7. Solo "Finish & close" (self-approval) shows the same reminder list and keeps a copy
    {
      await mkReady(p, 'cr_s', 'JOB-2005', 'electrical');
      await safe(p, async () => { await db.doc('jobs/cr_s').update({ technicianId: 'u_solo', teamId: null }); await loadAll(); });
      await as(p, 'u_solo'); await job(p, 'cr_s', 'completion');
      const fin = await safe(p, () => soloCanFinish(jobById('cr_s')));
      await clearToasts(p); await safe(p, () => { window.__adv = advanceJob(jobById('cr_s')); }); await W(p, 1500);
      const bx = await safe(p, () => { const f = document.querySelector('#overlays [data-cropenbox]'); return f ? [...f.querySelectorAll('[data-cropen]')].map(x => x.dataset.cropen) : null; });
      await safe(p, () => { const f = document.querySelector('#overlays [data-cropenbox]'); if (f) { f.r0.value = 'Solo skip reason'; f.requestSubmit(); } }); await W(p, 2000);
      const d = await jd(p, 'cr_s'), t = await toasts(p);
      check(`${vn} 7: Solo "Finish & close": the reminder list is shown first; with the clean-up reason the job closes, skips + copy saved, no "close anyway" needed`, fin === true && bx && bx.length === 2 && bx[0] === 'cleanup' && d.status === 'completed' && d.closeRem.cleanup.reason === 'Solo skip reason' && Array.isArray(d.closeRemSnap) && d.closeRemSnap.length >= 2 && !d.review.overrideReason, { fin, bx, st: d.status, cr: d.closeRem, review: d.review, t });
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
