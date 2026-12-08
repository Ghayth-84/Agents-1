// r39b: fix round after review R39 — W1–W4, S-a…S-f, not-yet-built (a)–(d), decision 4 (approval G2+ AND number), P4 (Solo).
// Phone (390x844) + desktop (1280x800).
const h = require('./h3');
const W = (p, ms) => p.waitForTimeout(ms);
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
const safe = async (p, fn, arg) => { try { return await p.evaluate(fn, arg); } catch (e) { return { err: String(e.message || e).slice(0, 300) }; } };
const as = async (p, u) => { await safe(p, x => { while (document.querySelector('#overlays').children.length) closeOverlay(); setUser(x, true); }, u); await W(p, 250); };
const jobDoc = (p, id) => safe(p, async i => { const s = await db.doc('jobs/' + i).get(); return s.exists ? s.data() : null; }, id);
const userDoc = (p, id) => safe(p, async i => { const s = await db.doc('users/' + i).get(); return s.exists ? s.data() : null; }, id);
const notifs = p => safe(p, async () => (await db.collection('notifications').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));
const hzrs = p => safe(p, async () => (await db.collection('hzreports').get()).docs.map(d => Object.assign({ id: d.id }, d.data())));
const upd = (p, id, data) => safe(p, async ([i, d]) => { await db.doc('jobs/' + i).update(d); await loadAll(); render(); }, [id, data]);
const toasts = p => safe(p, () => [...document.querySelectorAll('.toast, [class*=toast]')].map(t => t.textContent.trim()).filter(Boolean).join(' | '));
const clearToasts = p => safe(p, () => document.querySelectorAll('.toast').forEach(t => t.remove()));
const open = async (p, id, tab) => { await safe(p, ([i, t]) => openJob(i, t), [id, tab || 'overview']); await W(p, 500); };
const closeAll = p => safe(p, () => { document.querySelectorAll('#overlays > *').forEach(x => { x._keep = false; }); while (document.querySelector('#overlays').children.length) closeOverlay(); });
const rules = (p, r) => safe(p, async x => { await db.doc('app/config').update({ companyRules: Object.assign({}, S.config.companyRules || {}, x) }); await loadAll(); render(); }, r);
const userUpd = (p, id, d) => safe(p, async ([i, x]) => { await db.doc('users/' + i).update(x); await loadAll(); render(); }, [id, d]);
const noTssa = (p, id) => userUpd(p, id, { tssaCertNumber: '' });
const NUM = { u_owner: 'TEST-000101', u_super: 'TEST-000123', u_tech1: 'TEST-000145', u_tech2: 'TEST-000167', u_appr: 'TEST-000178', u_solo: 'TEST-000189' };
const restore = async (p, ids) => { for (const i of ids) await userUpd(p, i, { tssaCertNumber: NUM[i] }); };
const submit = p => safe(p, () => document.querySelector('#overlays form').requestSubmit());
const TS = /TSSA certificate number/;

(async () => {
  const b = await h.chromium.launch();
  for (const [vn, vp] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } })) {
    console.log('==== ' + vn);
    const errsAll = [];
    const phone = vn === 'phone';
    // ======================= A: gates, banner, hazard report, supervisors, approval =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      // ---- W1 + S-f: banner short line, cap, scope
      for (const i of ['u_tech1', 'u_tech2', 'u_appr', 'u_super', 'u_solo']) await noTssa(p, i);
      const ban = () => safe(p, () => { const vis = x => !!x && getComputedStyle(x).display !== 'none' && x.getClientRects().length > 0;
        const o = document.querySelector('#banner [data-tssaban=office]'), s = document.querySelector('#banner [data-tssaban=self]');
        return { off: o ? { long: o.querySelector('.long')?.textContent || '', short: o.querySelector('.short')?.textContent || '', lv: vis(o.querySelector('.long')), sv: vis(o.querySelector('.short')), go: vis(o.querySelector('[data-tssago]')) } : null,
          self: s ? { long: s.querySelector('.long')?.textContent || '', short: s.querySelector('.short')?.textContent || '', lv: vis(s.querySelector('.long')), sv: vis(s.querySelector('.short')) } : null }; });
      await as(p, 'u_owner'); const w1o = await ban();
      await as(p, 'u_super'); const w1s = await ban();
      await as(p, 'u_dispatch'); const w1d = await ban();
      const onPhone = x => phone ? (x.sv && !x.lv) : (x.lv && !x.sv);
      const nm = (x, n) => (x.long.match(new RegExp(n, 'g')) || []).length;
      check(vn + ' W1 banner: the owner sees at most 3 names "and 2 more" (5 missing) and on a phone only the short line "TSSA number missing: 5 people" (+ Open Team); desktop the long line',
        w1o.off && /and 2 more/.test(w1o.off.long) && ['Jordan Cole', 'Sam Reyes', 'Alex Kim', 'Priya Nandan', 'Ryan Tate'].filter(n => nm(w1o.off, n)).length === 3 && /^TSSA number missing: 5 people$/.test(w1o.off.short.trim()) && onPhone(w1o.off) && w1o.off.go === true, w1o);
      check(vn + ' W1 banner self row: Priya (no number) sees the short "Add your TSSA number" line on a phone, the long one on desktop',
        w1s.self && /^Add your TSSA number/.test(w1s.self.short) && /Add your TSSA certificate number/.test(w1s.self.long) && onPhone(w1s.self), w1s.self);
      check(vn + ' S-f banner scope: the supervisor sees only people in her teams (Jordan, Alex — not Sam, Ryan); the dispatcher only his teams (Jordan, Alex, Sam — not Priya or Ryan, who are in none of his teams); short line counts them',
        w1s.off && /Jordan Cole/.test(w1s.off.long) && /Alex Kim/.test(w1s.off.long) && !/Sam Reyes|Ryan Tate/.test(w1s.off.long) && /2 people/.test(w1s.off.short) &&
        w1d.off && /Jordan Cole/.test(w1d.off.long) && /Alex Kim/.test(w1d.off.long) && /Sam Reyes/.test(w1d.off.long) && !/Priya Nandan|Ryan Tate/.test(w1d.off.long) && /3 people/.test(w1d.off.short), { s: w1s.off, d: w1d.off });
      await restore(p, ['u_tech2', 'u_solo', 'u_super']);
      // ---- S-e + (b) message text + W4
      const se = await safe(p, () => [tssaOk({ gasLicence: 'G2', tssaCertNumber: '​​' }), tssaOk({ gasLicence: 'G2', tssaCertNumber: ' ﻿‌ ' }), tssaOk({ gasLicence: 'G2', tssaCertNumber: '​A1' }), /hazard report/.test(TSSA_MSG)]);
      check(vn + ' S-e zero-width only = no number; text with a zero-width char = a number; TSSA_MSG no longer lists "hazard report"', JSON.stringify(se) === '[false,false,true,false]', se);
      await as(p, 'u_appr'); await open(p, 'j4', 'safety');
      const w4 = await safe(p, () => ({ lic: rtLicMsg(me()) === RT_LIC_MSG, role: rtRoleMsg('x') === RT_LIC_MSG, call: [...document.querySelectorAll('#main .callout')].map(x => x.textContent).join(' ') }));
      await as(p, 'u_tech1'); const w4b = await safe(p, () => rtRoleMsg('x') === TSSA_MSG);
      check(vn + ' W4 G3 message: Alex (G3, no number) gets the R32 helper reason (never the TSSA one, which would suggest a G3 may write red tags); a G2 without a number gets the TSSA reason',
        w4.lic && w4.role && !TS.test(w4.call) && /A G3 works as a helper/.test(w4.call) && w4b === true, { w4, w4b });
      // ---- (a) no field work on a gas-rule job without a number
      await as(p, 'u_tech1'); await open(p, 'j2');
      const fa = await safe(p, () => { const j = jobById('j2'), j10 = jobById('j10');
        return { fo: fieldOk(me(), j), fo10: fieldOk(me(), j10), fw: can.fieldWork(j), adv: can.advance(j), tick: can2.tick(j), pz: canPause(j), bar: document.querySelector('[data-pzg3why]')?.textContent || '', pzdis: document.querySelector('[data-pzg3] button')?.disabled }; });
      await clearToasts(p); const fg = await safe(p, () => jobGate(jobById('j2'))); await W(p, 200); const fgt = await toasts(p);
      await open(p, 'j2', 'safety');
      const fs = await safe(p, () => ({ rep: !!document.querySelector('#main #report'), add: !!document.querySelector('#main #add'), call: [...document.querySelectorAll('#main .callout')].map(x => x.textContent).join(' ') }));
      await as(p, 'u_super'); const fp = await safe(p, () => ({ proxy: g3Proxy(jobById('j2')), pz: canPause(jobById('j2')) }));
      check(vn + ' (a) field work blocked: Jordan (G2, no number) — fieldOk / fieldWork / advance / tick false on his gas job (not on his plumbing job); jobGate says the TSSA reason; Pause disabled with "no TSSA certificate number recorded" + "You can still report a hazard"; the Report hazard button stays; the office acts for him (g3Proxy)',
        fa.fo === false && fa.fo10 === true && fa.fw === false && fa.adv === false && fa.tick === false && fa.pz === false && /no TSSA certificate number recorded/.test(fa.bar) && /You can still report a hazard/.test(fa.bar) && fa.pzdis === true &&
        fg === false && TS.test(fgt) && !/G3 \(or higher\) gas licence is recorded/.test(fgt) && fs.rep === true && fs.add === false && TS.test(fs.call) && /You can still report the hazard/.test(fs.call) && fp.proxy === true && fp.pz === true, { fa, fg, fgt, fs, fp });
      // ---- (b) hazard report from a G2 without a number (UI), flag and office display
      await as(p, 'u_tech1'); await open(p, 'j2', 'safety');
      const n0 = (await hzrs(p)).length;
      await safe(p, () => document.querySelector('#main #report')?.click()); await W(p, 300);
      await safe(p, () => { const f = document.querySelector('#overlays form'); if (!f || !f.desc) return; f.desc.value = 'Flue pipe loose at the draft hood.'; f.querySelector('input[name=imm][value=yes]').checked = true; });
      await clearToasts(p); await submit(p); await W(p, 2000);
      const hb = await hzrs(p); const nr = hb.find(r => /Flue pipe loose/.test(r.description || '')); const hbt = await toasts(p);
      const nt = (await notifs(p)).filter(n => /Flue pipe loose/.test(JSON.stringify(n)));
      await as(p, 'u_super'); await open(p, 'j2', 'safety');
      const hcard = await safe(p, () => [...document.querySelectorAll('[data-hzr]')].map(c => c.textContent).find(t => /Flue pipe loose/.test(t)) || '');
      check(vn + ' (b) hazard report from Jordan (G2, no number): sent from the Safety tab (never blocked), stored with reporterNoTssa:true (byLic G2); the notices and the office card say "no TSSA number on file"',
        hb.length === n0 + 1 && !!nr && nr.reporterNoTssa === true && nr.byLic === 'G2' && !TS.test(hbt) && nt.length > 0 && nt.every(n => /no TSSA number on file/.test(JSON.stringify(n))) && /no TSSA number on file/.test(hcard), { n0, n: hb.length, flag: nr && nr.reporterNoTssa, hbt, nt: nt.length, hcard: hcard.slice(0, 160) });
      // ---- (b) saved drafts: a G3 without a number sends a kept hazard report; a G2 without a number sends an old red tag draft as a report
      await noTssa(p, 'u_appr'); await as(p, 'u_appr');
      await safe(p, () => rtKeepDraft({ key: HZ_DRAFT + 'r39b1', kind: 'hzreport', at: new Date().toISOString(), by: 'Alex Kim', byId: 'u_appr', jobId: 'j4', description: 'Kept report: gas smell at the meter.', immediate: false, uploaded: [], items: [] }));
      const d1 = await safe(p, () => { const els = hzSavedEls(jobById('j4')); const e = els.find(x => x.matches('[data-hzdraft]')); if (e) e.querySelector('button').click(); return { n: els.length, home: hzSavedAlerts().length }; }); await W(p, 400);
      await clearToasts(p); await submit(p); await W(p, 2000);
      const hd1 = (await hzrs(p)).find(r => /Kept report: gas smell/.test(r.description || '')); const d1t = await toasts(p);
      const d1left = await safe(p, () => hzDrafts(d => d.jobId === 'j4').length);
      await closeAll(p); await as(p, 'u_tech1');
      await safe(p, () => rtKeepDraft({ key: RT_DRAFT + 'r39b2', jobId: 'j2', by: 'Jordan Cole', byId: 'u_tech1', at: new Date().toISOString(), r: { description: 'Old red tag draft: cracked heat exchanger.', hazardLevel: 'immediate' } }));
      const d2 = await safe(p, () => { const els = hzSavedEls(jobById('j2')); const e = els.find(x => x.matches('[data-rtdraftg3]')); const txt = e ? e.textContent : ''; if (e) e.querySelector('button').click();
        return { has: !!e, txt, home: hzSavedAlerts().some(a => /send it as a hazard report/.test(a.t)) }; }); await W(p, 400);
      const d2f = await safe(p, () => document.querySelector('#overlays form')?.textContent || '');
      await clearToasts(p); await submit(p); await W(p, 2000);
      const hd2 = (await hzrs(p)).find(r => /cracked heat exchanger/.test(r.description || ''));
      await closeAll(p);
      check(vn + ' (b) saved drafts: Alex (G3, no number) — "Send saved hazard report" works (stored, flagged, draft removed); Jordan (G2, no number) — his old red tag draft is offered "Send as hazard report" (job + Home, TSSA wording) and is stored as a flagged report',
        d1.n >= 1 && !!hd1 && hd1.reporterNoTssa === true && d1left === 0 && !TS.test(d1t) && d2.has && /No TSSA certificate number on file/.test(d2.txt) && d2.home === true && /No TSSA certificate number on file/.test(d2f) && !!hd2 && hd2.fromRedTagDraft === true && hd2.reporterNoTssa === true,
        { d1, hd1: !!hd1 && hd1.reporterNoTssa, d1t, d1left, d2, d2f: d2f.slice(0, 120), hd2: !!hd2 && [hd2.fromRedTagDraft, hd2.reporterNoTssa] });
      await restore(p, ['u_appr', 'u_tech1']);
      // ---- (c) supervisor validity, G3 message, sign-offs
      await rules(p, { g3Scope: 'warn' });
      await userUpd(p, 'u_appr', { skillsSignOffs: [{ taskType: 'clean', at: '2026-01-05', byId: 'u_super', byName: 'Priya Nandan' }] });
      await as(p, 'u_owner');
      const c0 = await safe(p, () => ({ valid: supValid(jobById('j4')), iss: g3SupIssue(jobById('j4')), warns: schedCheck(checkInput(jobById('j4'))).warns }));
      await noTssa(p, 'u_super'); await as(p, 'u_owner');
      const c1 = await safe(p, () => { const j = jobById('j4');
        const gen = schedCheck(checkInput(Object.assign({}, j, { supervisorId: 'u_owner', supervisionType: 'general', g3Task: 'clean' })));
        return { cand: supCandidates().map(u => u.id), valid: supValid(j), iss: g3SupIssue(j), warns: schedCheck(checkInput(j)).warns, blocks: schedCheck(checkInput(j)).blocks,
          comp: completionItems(j).filter(i => /G3 supervision valid/.test(i.label)).map(i => [i.ok, i.hint]), pick: supFieldsHtml(j, true, false),
          soff: !!signOffFor(userById('u_appr'), 'clean'), stext: signOffText(userById('u_appr')), gw: gen.warns, gb: gen.blocks }; });
      await safe(p, () => userForm(userById('u_appr'))); await W(p, 300);
      const c1f = await safe(p, () => { const s = document.querySelector('#overlays [data-soff] select[data-k=byId]'); return s ? [...s.options].map(o => [o.value, o.textContent]) : null; });
      await closeAll(p);
      check(vn + ' (c) supervisor without a number: before — Priya valid, no issue; after — not in the supervisor list, supValid false, G3 issue says "no TSSA certificate number" (job, completion item, picker label); the G3 branch of schedCheck now warns "no valid G2/G1 supervisor"',
        c0.valid === true && c0.iss === '' && !c0.warns.some(w => /no valid G2\/G1 supervisor/.test(w)) &&
        !c1.cand.includes('u_super') && c1.cand.includes('u_tech1') && c1.valid === false && /Priya Nandan has no TSSA certificate number/.test(c1.iss) && c1.warns.some(w => /Alex Kim is G3 \(a helper\) and no valid G2\/G1 supervisor/.test(w)) &&
        c1.blocks.some(x => /^Supervisor needed: Priya Nandan has no TSSA/.test(x)) && c1.comp.length === 1 && c1.comp[0][0] === false && /no TSSA certificate number/.test(c1.comp[0][1]) && /Priya Nandan — no TSSA number \(R39\)/.test(c1.pick), { c0, c1: Object.assign({}, c1, { pick: undefined }) });
      check(vn + ' (c) sign-offs: Alex\'s older sign-off signed by Priya (now no number) still counts, but the Team text and the schedule check say "signer has no TSSA number on file"; in the form Priya is no longer offered as a new signer (her kept row says why)',
        c1.soff === true && /signer has no TSSA number on file/.test(c1.stext) && c1.gw.some(w => /signer has no TSSA number on file/.test(w)) && !c1.gb.some(x => /sign-off/.test(x)) &&
        !!c1f && c1f.filter(o => o[0] === 'u_super').length === 1 && /signer has no TSSA number on file/.test(c1f.find(o => o[0] === 'u_super')[1]) && c1f.some(o => o[0] === 'u_tech1'), { stext: c1.stext, gw: c1.gw, c1f });
      // S-a: refrigeration (no path, gas rules) — a named supervisor without a number is blocked; plumbing is not
      const sa = await safe(p, () => { const j = jobById('j6');
        return { ref: schedCheck(checkInput(Object.assign({}, j, { requiredTrade: 'refrigeration', supervisorId: 'u_super', supervisionType: 'direct' }))).blocks,
          plb: schedCheck(checkInput(Object.assign({}, j, { requiredTrade: 'plumbing', supervisorId: 'u_super', supervisionType: 'direct' }))).blocks }; });
      check(vn + ' S-a supervisor TSSA check uses the gas-rule path: refrigeration job → "Supervisor needed: Priya Nandan has no TSSA…"; plumbing job → no TSSA block',
        sa.ref.some(x => /^Supervisor needed: Priya Nandan has no TSSA/.test(x)) && !sa.plb.some(x => /TSSA/.test(x)), sa);
      await restore(p, ['u_super']); await rules(p, { g3Scope: 'require' });
      // ---- decision 4: approval of a gas job needs G2+ AND a number (everyone); P4 Solo
      await upd(p, 'j10', { status: 'completion_review' });
      await userUpd(p, 'u_owner', { gasLicence: 'none', tssaCertNumber: '' }); await as(p, 'u_owner');
      await open(p, 'j4');
      const ap = await safe(p, () => ({ gas: can.approve(jobById('j4')), plb: can.approve(jobById('j10')), why: document.querySelector('[data-apprnolic]')?.textContent || '' }));
      await clearToasts(p); await safe(p, () => approveJob(jobById('j4'))); await W(p, 1500);
      const apt = await toasts(p); const apd = await jobDoc(p, 'j4');
      await safe(p, () => go('review')); await W(p, 400);
      const rq = await safe(p, () => [...document.querySelectorAll('#main .card')].filter(c => /JOB-1004/.test(c.textContent)).map(c => ({ ok: !!c.querySelector('[data-ok]'), back: !!c.querySelector('[data-back]'), why: c.querySelector('[data-apprnolic]')?.textContent || '' }))[0] || null);
      await userUpd(p, 'u_owner', { gasLicence: 'G1', tssaCertNumber: '' }); await as(p, 'u_owner');
      const ap2 = await safe(p, () => ({ gas: can.approve(jobById('j4')), msg: approveLicMsg(me()) }));
      await userUpd(p, 'u_owner', { gasLicence: 'G1', tssaCertNumber: NUM.u_owner }); await as(p, 'u_owner');
      const ap3 = await safe(p, () => can.approve(jobById('j4')));
      check(vn + ' decision 4 approval: an owner with NO gas licence may not approve a gas job (button gone, reason shown on the job and in the review queue, a forced approve refused — still in review) but may approve a plumbing job; a G1 owner without a number gets the TSSA reason; with the number: allowed',
        ap.gas === false && ap.plb === true && /needs a G2 or G1 gas licence and a TSSA certificate number/.test(ap.why) && /needs a G2 or G1/.test(apt) && apd.status === 'completion_review' &&
        rq && rq.ok === false && rq.back === false && /needs a G2 or G1/.test(rq.why) && ap2.gas === false && TS.test(ap2.msg) && ap3 === true, { ap, apt, st: apd.status, rq, ap2, ap3 });
      await upd(p, 'j10', { status: 'assigned' });
      await noTssa(p, 'u_solo'); await as(p, 'u_owner');
      const so = await safe(p, () => ({ el: soloEligible(userById('u_solo')), why: soloWhy(userById('u_solo')) }));
      await safe(p, () => go('users')); await W(p, 300);
      const sop = await safe(p, () => [...document.querySelectorAll('#main .card')].filter(c => /Ryan Tate/.test(c.textContent)).map(c => c.textContent).join(' '));
      await restore(p, ['u_solo']); const so2 = await safe(p, () => soloEligible(userById('u_solo')));
      check(vn + ' P4 Solo: a Solo G2 without a number is not eligible for gas work; the Team card says "TSSA certificate number is missing"; with the number eligible again',
        so.el === false && /TSSA certificate number is missing/.test(so.why) && /Solo gas work not allowed \(R27\): The TSSA certificate number is missing/.test(sop) && so2 === true, { so, so2 });
      // (d) comment
      const dd = await safe(p, () => document.documentElement.outerHTML.includes('TEMPORARY until credentials get a type field'));
      check(vn + ' (d) the old "TEMPORARY until credentials get a type field" comment is gone (page source)', dd === false, { dd });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= B: member form (W2, W3, S-c, S-d, S-e), removal form (S-b) =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await as(p, 'u_owner');
      // W2
      await noTssa(p, 'u_tech1'); await as(p, 'u_owner');
      await safe(p, () => userForm(userById('u_tech1'))); await W(p, 300);
      await safe(p, () => { const f = document.querySelector('#overlays form'); f.email.value = 'jordan.c@example.com'; f.address.value = '5 New Rd, London, ON'; });
      await clearToasts(p); await submit(p); await W(p, 1500); const w2a = await toasts(p); const w2d = await userDoc(p, 'u_tech1'); await closeAll(p);
      await safe(p, () => userForm(userById('u_tech1'))); await W(p, 300);
      await safe(p, () => { const f = document.querySelector('#overlays form'); f.gasLicence.value = 'G1'; f.gasLicence.dispatchEvent(new Event('change')); });
      await clearToasts(p); await submit(p); await W(p, 1200); const w2b = await toasts(p); const w2e = await userDoc(p, 'u_tech1'); await closeAll(p);
      await safe(p, () => userForm()); await W(p, 300);
      await safe(p, () => { const f = document.querySelector('#overlays form'); f.name.value = 'Zed Zero'; f.gasLicence.value = 'G2'; f.gasLicence.dispatchEvent(new Event('change')); f.tssaCertNumber.value = '​​'; });
      await clearToasts(p); await submit(p); await W(p, 1200); const w2c = await toasts(p); const zz = await safe(p, () => S.users.some(u => u.name === 'Zed Zero')); await closeAll(p);
      check(vn + ' W2 member form: an unrelated edit (email, address) of Jordan (G2, no number) SAVES; changing his licence without a number is refused; a new G2 with a number of only zero-width characters is refused (S-e)',
        /Saved/.test(w2a) && w2d.email === 'jordan.c@example.com' && w2d.address === '5 New Rd, London, ON' && w2d.tssaCertNumber === '' && TS.test(w2b) && w2e.gasLicence === 'G2' && TS.test(w2c) && zz === false, { w2a, w2b, w2c, w2e: w2e.gasLicence, zz });
      await restore(p, ['u_tech1']);
      // W3 guess not stored silently
      await safe(p, () => userForm(userById('u_super'))); await W(p, 300);
      await safe(p, () => { document.querySelector('#overlays form').email.value = 'priya.n@example.com'; }); await submit(p); await W(p, 1500);
      const g1 = await userDoc(p, 'u_super'); await closeAll(p);
      check(vn + ' W3 a save from step 1 (email only, credentials step never opened) does NOT store the guessed types', g1.email === 'priya.n@example.com' && g1.credentials.every(c => !('type' in c)), g1.credentials);
      // W3 lost update: another device adds a credential while the form is open; this form edits ODP and adds a row
      await safe(p, () => userForm(userById('u_super'))); await W(p, 300);
      await safe(p, async () => { const s = (await db.doc('users/u_super').get()).data(); await db.doc('users/u_super').update({ credentials: s.credentials.concat({ name: 'Working at Heights', number: 'WH-1', expires: '', type: 'other' }) }); });
      await safe(p, () => document.querySelector('#overlays form')._step(2)); await W(p, 100);
      await safe(p, () => { const s = document.querySelectorAll('#overlays [data-cred] [data-k=type]')[1]; s.value = 'other'; s.dispatchEvent(new Event('change')); });
      await safe(p, () => document.querySelector('#overlays #ac').click()); await W(p, 100);
      await safe(p, () => { const r = [...document.querySelectorAll('#overlays [data-cred]')].pop(); const n = r.querySelector('[data-k=name]'); n.value = '313A Gas fitter'; n.dispatchEvent(new Event('input')); });
      // S-c: no type on the new row → refused
      await clearToasts(p); await submit(p); await W(p, 1200); const sc = await toasts(p); const sc0 = await userDoc(p, 'u_super');
      await safe(p, () => { const s = [...document.querySelectorAll('#overlays [data-cred] [data-k=type]')].pop(); s.value = 'trade'; s.dispatchEvent(new Event('change')); });
      await submit(p); await W(p, 1500);
      const lu = await userDoc(p, 'u_super'); await closeAll(p);
      const ln = lu.credentials.map(c => [c.name, c.type || '']);
      check(vn + ' S-c a credential added in the form needs a type (refused, nothing saved); W3 lost update: after the type is chosen, the save MERGES — the credential added on another device (Working at Heights) is kept, ODP becomes "other", the new 313A row is added, the seen guess (gas) is stored',
        /Choose the type/.test(sc) && sc0.credentials.length === 3 && JSON.stringify(ln) === JSON.stringify([['G2 Gas Technician', 'gas'], ['ODP', 'other'], ['Working at Heights', 'other'], ['313A Gas fitter', 'trade']]), { sc, ln });
      // W3 merge: a removal in this form while another device changed another row
      await safe(p, () => userForm(userById('u_super'))); await W(p, 300);
      await safe(p, async () => { const s = (await db.doc('users/u_super').get()).data(); await db.doc('users/u_super').update({ credentials: s.credentials.map(c => c.name === 'Working at Heights' ? Object.assign({}, c, { expires: '2027-05-01' }) : c) }); });
      await safe(p, () => document.querySelector('#overlays form')._step(2)); await W(p, 100);
      await safe(p, () => { const r = [...document.querySelectorAll('#overlays [data-cred]')].find(x => x.querySelector('[data-k=name]').value === 'ODP'); r.querySelector('button').click(); });
      await submit(p); await W(p, 1500);
      const lu2 = await userDoc(p, 'u_super'); await closeAll(p);
      check(vn + ' W3 merge: removing ODP in the form keeps the other device\'s change to Working at Heights (expiry) and every other row',
        JSON.stringify(lu2.credentials.map(c => c.name)) === JSON.stringify(['G2 Gas Technician', 'Working at Heights', '313A Gas fitter']) && lu2.credentials.find(c => c.name === 'Working at Heights').expires === '2027-05-01', lu2.credentials);
      // S-d labels / aria
      await safe(p, () => userForm(userById('u_tech1'))); await W(p, 300);
      const sd = await safe(p, () => { const f = document.querySelector('#overlays form'), inp = f.tssaCertNumber, lab = f.querySelector(`label[for="${inp.id}"]`), hint = document.getElementById(inp.getAttribute('aria-describedby') || 'x');
        const r1 = inp.getAttribute('aria-required'); f.gasLicence.value = 'none'; f.gasLicence.dispatchEvent(new Event('change')); const r2 = inp.getAttribute('aria-required');
        const sel = f.querySelector('[data-cred] [data-k=type]'), sl = sel ? f.querySelector(`label[for="${sel.id}"]`) : null;
        return { id: !!inp.id, lab: !!lab && /TSSA certificate number/.test(lab.textContent), hint: !!hint && /Required with a G3/.test(hint.textContent), r1, r2, sel: !!sl && /Type/.test(sl.textContent), selName: sel ? (sel.labels[0]?.textContent || '') : '' }; });
      await closeAll(p);
      check(vn + ' S-d member form: the TSSA label is linked (for/id), the hint via aria-describedby, aria-required true with a gas licence and false with None; the credential Type select has its label',
        sd.id && sd.lab && sd.hint && sd.r1 === 'true' && sd.r2 === 'false' && sd.sel && /Type/.test(sd.selName), sd);
      // S-b removal form: the TSSA number is the profile's, read-only
      await as(p, 'u_super');
      const sb = await safe(p, async () => { const hz = S.hazards.find(x => tagOpen(x)); if (!hz) return null; clearForm(hz, async () => {}, 'x'); await new Promise(r => setTimeout(r, 800));
        const i = document.querySelector('#overlays input[name=rcert]'); return i ? { ro: i.readOnly, v: i.value, hint: document.getElementById(i.getAttribute('aria-describedby') || 'x')?.textContent || '', lab: !!document.querySelector(`#overlays label[for="${i.id}"]`) } : { none: true }; });
      const sbs = await safe(p, () => /removerTssaCert = tssaClean\(me\(\)\?\.tssaCertNumber\)/.test(clearForm.toString()));
      await closeAll(p);
      check(vn + ' S-b red tag removal: the TSSA number field is read-only with the profile number and the note "Change it in your Team card"; the saved number is the fresh profile one (not typed)',
        sb && sb.ro === true && sb.v === 'TEST-000123' && /Change it in your Team card/.test(sb.hint) && sb.lab && sbs === true, { sb, sbs });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    // ======================= C: first setup (S-d, S-e) =======================
    {
      const { page: p, log, ctx } = await h.open(b, vp); p.on('dialog', d => d.accept().catch(() => {}));
      await safe(p, async () => { db = new MemDB(); await loadAll(); S.users = []; showSetup(); }); await W(p, 400);
      const c0 = await safe(p, () => { const f = document.querySelector('#setup form'), inp = f.tssaCertNumber; return { lab: !!f.querySelector(`label[for="${inp.id}"]`), hint: /Required/.test(document.getElementById(inp.getAttribute('aria-describedby') || 'x')?.textContent || ''), r: inp.getAttribute('aria-required') }; });
      await p.fill('#setup input[name=companyName]', 'Test Co'); await p.fill('#setup input[name=name]', 'Nora Bell');
      await safe(p, () => { const x = document.querySelector('#setup input[name=path]'); if (!x.checked) x.click(); });
      await p.selectOption('#setup select[name=gasLicence]', 'G2'); await W(p, 100);
      const r2 = await safe(p, () => document.querySelector('#setup form').tssaCertNumber.getAttribute('aria-required'));
      await safe(p, () => { document.querySelector('#setup form').tssaCertNumber.value = '​ ‍'; });
      await clearToasts(p); await p.click('#setup .mf button'); await W(p, 1200);
      const t1 = await toasts(p); const n1 = await safe(p, async () => (await db.collection('users').get()).docs.length);
      await safe(p, () => { const f = document.querySelector('#setup form'); f.tssaCertNumber.value = '​AB 12﻿'; f.querySelector('.mf button').click(); }); await W(p, 2000);
      const s2 = await safe(p, async () => (await db.collection('users').get()).docs.map(d => d.data().tssaCertNumber));
      check(vn + ' S-d/S-e first setup: TSSA label linked + hint described; aria-required false for None, true for G2; a number of zero-width characters only is refused; zero-width characters are removed on save',
        c0.lab && c0.hint && c0.r === 'false' && r2 === 'true' && TS.test(t1) && n1 === 0 && JSON.stringify(s2) === '["AB 12"]', { c0, r2, t1, n1, s2 });
      errsAll.push(...log.filter(l => /pageerror|TypeError|ReferenceError/.test(l)));
      await ctx.close();
    }
    check(vn + ' no page errors', !errsAll.length, errsAll.slice(0, 5));
  }
  await b.close();
  const fail = results.filter(r => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} passed`);
  process.exit(fail.length ? 1 : 0);
})();
