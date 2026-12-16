/* ---- red tag page (step-by-step; full screen on a phone) ----
   Nothing is written until the person confirms at the end (or presses "I had to leave the site").
   Saving is gated only on the role (can.redTag) and a fresh G2+ licence (R32). It is NEVER refused because the
   job was reassigned or closed meanwhile (that is logged), and a refusal never closes the page: everything typed stays. */
/* R32: a G3 tapping any red-tag entry point gets the hazard report form instead (a G2/G1 writes the red tag). */
function hazardForm(j){ return !safetyLicOk(me()) && g3Reporter(j) ? hazardReportForm(j) : redTagPage(j, null); }
/* Who may add to / change a recorded red tag: the person who recorded it, or an owner / supervisor (role must allow red tags). */
const rtCanEdit = h=> can.redTag() && !!me() && (h.byId===S.userId || ["owner","supervisor"].includes(S.role) || supOnJob(jobById(h.jobId)));
const RT_KEEP = " Nothing was saved — your entries are still here.";
/* Refusal inside the red tag flow: message only, the open form stays open with its data. */
function rtGate(ok, msg){ if (ok) return true; toast(msg+RT_KEEP, "bad"); return false; }
/* R32: a person whose role allows red tags but who has no G2+ is told why (not "your role"). */
const rtRoleMsg = msg=> S.role!=="accountant" && !safetyLicOk(me()) ? rtLicMsg(me()) : msg;
const RT_FIELD_NAMES = {rtv:"record format", tagOutcome:"what happened", noTagReason:"reason no tag", noTagNote:"no-tag note", equipmentId:"appliance", hazardLevel:"hazard level",
  description:"description", codeRef:"code clause", tssaNotified:"TSSA notified", shutoff:"gas shut-off", told:"who was told", gasShutOff:"gas shut off (yes/no)",
  gasShutOffAt:"gas shut-off time", customerInformedAt:"customer told", distributorNotifiedAt:"gas utility told verbally", writtenNoticeSentAt:"written notice to the gas utility",
  tagAffixed:"tag attached", userNoticeGiven:"written notice to the user"};
/* Form values for a record (new record: empty). Older records are read from their 4-step fields. */
function rtFormState(h){
  if (!h) return {tagOutcome:"", noTagReason:"", noTagNote:"", equipmentId:null, hazardLevel:"", description:"", codeRef:"", tssaNotified:false, shutoff:{}, told:{utilityVerbal:{}, utilityWritten:{}, customerVerbal:{}, copyLeft:null}};
  const so = Object.assign({}, h.shutoff||{});
  /* A shut-off time recorded with the "Record" button (or on an older record) is loaded into the form, so an edit never wipes it. */
  if (stepOk(h.gasShutOffAt) && !stepOk(so.at) && !(so.utility && stepOk(so.utilityAt))){ if (!so.meter) so.appliance = true; so.at = h.gasShutOffAt; so.none = false; }
  else if (!isV2(h) && h.gasShutOff && !so.meter && !so.utility) so.appliance = true;
  const t = h.told||{};
  const tv = (k, field)=> ({done: stepOk(h[field]) ? true : (t[k]?.done===false ? false : null), at: stepOk(h[field]) ? h[field] : null, method: t[k]?.method||""});
  return {tagOutcome: h.tagOutcome || (!isV2(h) && h.tagAffixed ? "attached" : ""), noTagReason:h.noTagReason||"", noTagNote:h.noTagNote||"",
    equipmentId:h.equipmentId||null, hazardLevel:h.hazardLevel||"immediate", description:h.description||"", codeRef:h.codeRef||"", tssaNotified:!!h.tssaNotified, shutoff:so,
    told:{utilityVerbal:tv("utilityVerbal","distributorNotifiedAt"), utilityWritten:tv("utilityWritten","writtenNoticeSentAt"), customerVerbal:tv("customerVerbal","customerInformedAt"),
      copyLeft: typeof t.copyLeft==="boolean" ? t.copyLeft : (!isV2(h) && h.userNoticeGiven ? true : null)}};
}
/* The new answers mapped onto the 4-step fields, so the existing rules (R12 hard block, R13, overdue, checklist) keep working. */
/* shutoff.utility = the gas utility CONFIRMED the gas is off (counts). shutoff.utilityAsked = only asked them (does not count). */
function rtMapped(r){
  const so = r.shutoff||{}, t = r.told||{};
  const times = [(so.appliance||so.meter) ? so.at : null, so.utility ? so.utilityAt : null].filter(stepOk).sort((a,b)=>ts(a)-ts(b));
  return {gasShutOff: !!(so.appliance||so.meter||so.utility), gasShutOffAt: times[0]||null,
    customerInformedAt: t.customerVerbal?.done ? (t.customerVerbal.at||null) : null,
    distributorNotifiedAt: t.utilityVerbal?.done ? (t.utilityVerbal.at||null) : null,
    writtenNoticeSentAt: t.utilityWritten?.done ? (t.utilityWritten.at||null) : null,
    tagAffixed: r.tagOutcome==="attached", userNoticeGiven: t.copyLeft===true};
}
/* Same value? (key order, undefined / "" / null don't count as a change) */
const canonJ = v=> JSON.stringify(v===undefined||v===""?null:v, (k,x)=> x && typeof x==="object" && !Array.isArray(x) ? Object.keys(x).sort().reduce((o,kk)=>{ if (x[kk]!==undefined && x[kk]!=="") o[kk] = x[kk]; return o; },{}) : x);
const sameVal = (a,b)=> canonJ(a)===canonJ(b);
function shortVal(v){
  if (v===null || v===undefined || v==="") return "—";
  if (typeof v==="boolean") return v ? "yes" : "no";
  if (typeof v==="string") return stepOk(v) ? fmtDate(v) : (OUTCOMES[v] || v);
  if (typeof v==="object") return Object.entries(v).filter(([,x])=>x!==null && x!=="" && x!==false && x!==undefined).map(([k,x])=> k+": "+(typeof x==="object" ? shortVal(x) : shortVal(x))).join("; ") || "—";
  return String(v);
}
/* "I had to leave the site": a short reason. Resolves to {reason, note} or null. Stacks on top of the red tag page. */
function leaveBox(){
  return new Promise(res=>{
    const b = el(`<form>${modalHead("I had to leave the site")}<p>Everything entered so far is saved right away, marked INCOMPLETE, with the time. Nothing else is checked.</p>
      <div class="stack tight">${Object.entries(LEAVE_REASONS).map(([k,l])=>`<label class="check"><input type="radio" name="why" value="${k}"><span>${esc(l)}</span></label>`).join("")}</div>
      <div class="field mt"><label>Short note (optional)</label><input name="note"></div>
      <div class="mf"><button type="button" class="btn" data-no>Cancel</button><button class="btn danger solid">${icon("alert","sm")} Save now</button></div></form>`);
    const ov = el(`<div class="overlay" role="dialog" aria-modal="true"></div>`); const box = el(`<div class="modal dialog"></div>`);
    box.appendChild(b); ov.appendChild(box);
    let done = false; const finish = v=>{ if (done) return; done = true; ov.remove(); res(v); };
    ov._cancel = ()=>finish(null);
    $$("[data-close]", b).forEach(x=>x.addEventListener("click", ()=>finish(null)));
    $("[data-no]", b).addEventListener("click", ()=>finish(null));
    b.noValidate = true;
    b.addEventListener("submit", e=>{ e.preventDefault(); const r = b.querySelector("input[name=why]:checked"); if (!r){ fieldErr(b.querySelector("input[name=why]"), "Pick a reason."); return; } finish({reason:r.value, note:b.note.value.trim()}); });
    $("#overlays").appendChild(ov);
  });
}
async function rtIncompleteNotify(h, jobId, leave){
  /* Privacy P1: no customer address or name in the notice text — job ref, appliance, initials (noticeWhere). */
  const jr = h.jobId ? jobById(h.jobId)?.refNumber : "";
  const where = jr ? `${h.equipmentId?equipmentLabel(equipmentById(h.equipmentId)):"no appliance linked"} on ${jr}` : noticeWhere(h);
  const msg = `${leave?`${leave.by||h.by||"The technician"} had to leave the site (${LEAVE_REASONS[leave.reason]||"Other"}${leave.note?": "+leave.note:""}). `:""}Red tag saved INCOMPLETE (${where}) — missing: ${missingText(h)}.`;
  const t = Object.assign(jobId ? {jobId} : {}, {level:isImmediate(h)||mainGasOff(h) ? "immediate" : "safety"}); /* D11 */
  await notify(msg, Object.assign({toRole:"managers"}, t));
  /* Also to the technician who recorded it (shown to them even though they sent it). */
  if (h.byId) await notify(msg+" Add the missing parts when you can.", Object.assign({toUser:h.byId, fromId:null}, t));
}
/* Keys that are filled in together on the page (a refreshed key refreshes its whole group). */
const RT_GROUPS = [["shutoff","gasShutOff","gasShutOffAt"], ["told","customerInformedAt","distributorNotifiedAt","writtenNoticeSentAt","userNoticeGiven"], ["tagOutcome","tagAffixed"]];
const rtGroupKeys = keys=>{ const out = new Set(keys); RT_GROUPS.forEach(g=>{ if (g.some(k=>out.has(k))) g.forEach(k=>out.add(k)); }); return [...out]; };
/* W1: what this try of a new red tag has that the record stored by an earlier try hasn't. sv = stored record, r = this
   try's answers, items = this try's Add-bar items, leftSite = this try's "had to leave". Attachments are matched by the id
   given when first uploaded (saveAttachments keeps it on the item), else by kind / name / label / note / text.
   null = nothing newer. */
function rtNewer(sv, r, items, leftSite){
  const next = Object.assign({}, r, rtMapped(r));
  const keys = Object.keys(RT_FIELD_NAMES).filter(k=> k!=="rtv" && !sameVal(sv[k], next[k]));
  const svAtts = objList(sv.attachments), used = new Set(); let attLbl = 0;
  const txt = v=> String(v||"").trim();
  /* W4: an item without an id (e.g. a draft kept before ids were kept) is matched by its content only when exactly one stored
     attachment and exactly one item look the same; otherwise it is treated as new (uploaded) — never dropped silently. */
  const same = (a, it)=> a.kind===it.kind && txt(a.label)===txt(it.label) && txt(a.note)===txt(it.note) && (it.kind==="text" ? txt(a.text)===txt(it.text) : txt(a.name)===txt(it.file?.name ?? it.name));
  const noId = (items||[]).filter(x=>!x._att?.id);
  const newItems = (items||[]).filter(it=>{
    let m = null;
    if (it._att?.id) m = svAtts.find(a=> a && !used.has(a.id) && a.id===it._att.id) || null;
    else {
      const c = svAtts.filter(a=> a && !used.has(a.id) && same(a, it));
      const twins = noId.filter(x=> x.kind===it.kind && txt(x.label)===txt(it.label) && txt(x.note)===txt(it.note) && (it.kind==="text" ? txt(x.text)===txt(it.text) : txt(x.file?.name ?? x.name)===txt(it.file?.name ?? it.name))).length;
      m = c.length===1 && twins===1 ? c[0] : null;
    }
    if (!m) return true;
    used.add(m.id); if (txt(m.label)!==txt(it.label) || txt(m.note)!==txt(it.note) || (it.kind==="text" && txt(m.text)!==txt(it.text))) attLbl++;
    return false;
  });
  const leaveNew = !!leftSite && !sv.leftSite;
  return keys.length || newItems.length || attLbl || leaveNew ? {keys, newItems, attLbl, leaveNew} : null;
}
/* W1: the newer changes are kept as an edit draft of the stored red tag (on this phone, with the new files) and the page is
   opened again in edit mode with them filled in: pressing Save runs the normal edit (fresh re-read, changed fields only, the
   same checks, files uploaded and linked). W2 "Had to leave": the edit is written at once (lenient, like "had to leave" on
   create) with the newer data and files; it stays on the phone only if that write fails.
   R38: a newer "Immediate hazard" on a tag stored as "No immediate hazard" is an upgrade (allowed, G2/G1); a lower level and
   another appliance are never written. */
async function rtLateEdit(j, hz, newer, o){
  const ed = {at:o.at, by:o.who, byId:S.userId, jobId:j.id, hazardId:hz.id, r:o.r, leave:newer.leaveNew && o.leftSite ? {reason:o.leftSite.reason, note:o.leftSite.note} : null, late:true};
  const di = await draftItems(newer.newItems);
  const res = PREVIEW_FALLBACK ? {ok:false} : rtKeepDraft(Object.assign({}, ed, {items:di.list, itemsDropped:di.dropped}));
  const what = [...new Set(newer.keys.map(k=>RT_FIELD_NAMES[k]||k))].concat(newer.newItems.length?[`${newer.newItems.length} new attachment(s)`]:[], newer.attLbl?["attachment labels / notes"]:[], newer.leaveNew?["had to leave the site"]:[]);
  const core = hz.status!=="no_tag", lvl = core && newer.keys.includes("hazardLevel");
  const up = lvl && tagOpen(hz) && hz.hazardLevel==="not_immediate" && o.r?.hazardLevel==="immediate";
  const eqLocked = core && newer.keys.includes("equipmentId");
  const auto = !!o.leaveMode && !!o.leftSite;
  const msg = `An earlier try already reached the server. Your newer changes were NOT saved yet (${what.join(", ")}).`
    +(auto ? " They are being added to it now as an edit (had to leave)." : " They are filled in below — press Save to add them as an edit.")
    +(!auto && res.ok && di.dropped ? ` ${di.dropped} file(s) were too big to keep on this phone — save now.` : "")
    +(lvl && !up ? " The hazard level can't be lowered on a recorded red tag — ask your Team Leader or the owner." : "")
    +(eqLocked ? " The appliance can't be changed on a recorded red tag — record a new red tag for the other appliance." : "")
    +(newer.attLbl ? " Check the labels / notes of the attachments already sent." : "");
  const full = Object.assign({}, ed, {key:res.ok ? res.key : null, kept:!!res.ok, lateMsg:msg, autoLeave:auto ? {reason:o.leftSite.reason, note:o.leftSite.note} : null, leaveTold:!!o.leaveTold,
    items:newer.newItems.map(it=> Object.assign(it.kind==="text" ? {kind:"text", text:it.text||"", label:it.label||"", note:it.note||""} : {kind:it.kind, file:it.file||null, name:String(it.name||""), label:it.label||"", note:it.note||""},
      it._att ? {_att:it._att} : {}, it.kind!=="text" && it._up && (it._up.file||null)===(it.file||null) ? {_up:it._up} : {}))});
  /* W5 (lead decision, safety-increasing): a newer "Immediate hazard" is written at once through the normal edit save (the
     stored values + the higher level only, lenient), so the managers are told even if this page is then closed. The other
     newer changes are opened after it for the person to check. The phone copy (full) is kept until that is saved. */
  if (up && !auto){
    const rest = newer.keys.some(k=>k!=="hazardLevel") || newer.newItems.length>0 || newer.attLbl>0 || newer.leaveNew;
    redTagPage(j, hz, {at:o.at, by:o.who, byId:S.userId, jobId:j.id, hazardId:hz.id, late:true, key:null,
      lateMsg:"An earlier try already reached the server as “No immediate hazard”. Recording IMMEDIATE HAZARD on it now…", autoUp:{full, rest}});
    return;
  }
  redTagPage(j, hz, full);
  toast(msg, "bad");
}
/* draft: a red tag kept on this phone (rtKeepDraft) — its entries and files are put back into the page. */
/* rep: a hazard report (R32) — the page opens pre-filled from it, and the saved red tag is linked to it. */
function redTagPage(j, h, draft, rep){
  const editing = !!h;
  const fromRep = !editing ? (rep || (draft?.fromReportId ? objList(S.hzreports).find(x=>x.id===draft.fromReportId) || {id:draft.fromReportId} : null)) : null;
  j = j || (h && jobById(h.jobId)) || null;
  if (!editing && !j) return;
  const st = rtFormState(h);
  const tech0 = j ? (j.technicianId||null) : null;
  /* On a recorded red tag the hazard level, the appliance and "no red tag needed" can't be changed here: the removal and
     closing rules depend on them. */
  const lockCore = editing && h.status!=="no_tag";
  /* R38 (lead decision, safety-increasing): an open red tag recorded as "No immediate hazard" may be RAISED to "Immediate
     hazard" by a G2/G1 (checked on save). Never lowered: an immediate red tag keeps its level. */
  const canUpLevel = lockCore && tagOpen(h) && h.hazardLevel==="not_immediate";
  const cust = customerById(j?.customerId || h?.customerId);
  const eqList = editing ? S.equipment.filter(e=>e.id===st.equipmentId || (!lockCore && e.siteCustomerId===(h.customerId||j?.customerId)))
    : S.equipment.filter(e=>e.siteCustomerId===j.customerId || e.id===j.equipmentId);
  const eqSel = editing ? st.equipmentId : (j.equipmentId||null);
  const dtv = iso=> stepOk(iso) ? toLocalInput(iso) : "";
  /* Who started this page (a draft: the person who saved it on this phone). A different saver is asked and recorded. */
  const opened = draft ? {id:draft.byId||null, name:draft.by||""} : {id:S.userId||null, name:me()?.name||""};
  /* A new red tag gets ONE id when the page opens (or the one kept in its saved draft), used for every try. A try that timed
     out but arrived later is then found (createDocR reads it first) — "Send saved red tag" can never write a second one. */
  const newHz = !editing && draft && SAFE_ID.test(String(draft.newHzId||"")) ? {id:String(draft.newHzId), tried:draft.newHzTried!==false} : {id:uid("hz"), tried:false};
  /* Main gas shut-offs already saved can't be unticked here: only "Record main gas restored", or "Correct a wrong shut-off entry". */
  const lockOf = k=> editing && !!(h.shutoff||{})[k];
  const LOCK_TXT = "Saved — can't be unticked here. Use “Record main gas restored” on the red tag to record turning it back on, or “Correct a wrong shut-off entry” if it was entered by mistake.";
  const yn = (name, v)=> `<div class="yn"><label><input type="radio" name="${name}" value="yes" ${v===true?"checked":""}> Yes</label><label><input type="radio" name="${name}" value="no" ${v===false?"checked":""}> No</label></div>`;
  const dueHint = editing && noticeDue(h) ? `Due by ${esc(dueText(noticeDue(h)))}.` : "Due within 14 days of finding the condition (212/01 s.13(3)(d), s.14(3)(c)).";
  const toldRow = T=>{ const v = st.told[T.k]||{}; return `<div class="toldrow" data-told="${T.k}"><b>${esc(T.label)}</b>${yn("t_"+T.k, v.done)}
    <div class="grid g2" data-tdet="${T.k}"><div class="field"><label>${esc(T.label)} — time</label><input type="datetime-local" name="t_${T.k}_at" value="${dtv(v.at)}"></div>
    <div class="field"><label>How</label><select name="t_${T.k}_m"><option value="">Choose…</option>${TOLD_METHODS.map(m=>`<option ${v.method===m?"selected":""}>${esc(m)}</option>`).join("")}</select></div></div>
    ${T.k==="utilityWritten"?`<div class="hint">${dueHint}</div>`:""}${T.k==="utilityVerbal"?`<div class="hint">Immediate hazard: promptly, saying the gas was shut off. No immediate hazard: right away (212/01 s.13(3)(b), s.14(3)(a)).</div>`:""}</div>`; };
  let so = st.shutoff;
  /* Quick screen (new red tag only, owner plan Dec 2026): tag photos + note, the learning tip, 4 quick questions and a
     tick list. Every control here only sets the SAME fields as the form under "More details" (kept in sync both ways),
     so the stored record and every rule are unchanged. The tip is open the first 3 times this person opens a new red tag
     on this phone, then folded (counter in localStorage; if it can't be read or written, it shows open). Only a fresh open of
     a new red tag is counted — a draft put back shows the tip as the counter says, without counting. */
  const tipOpen = editing ? false : (()=>{ try{ const k = "sr_rttip_"+mode+"_"+(S.userId||"x"); const n = parseInt(localStorage.getItem(k)||"0", 10) || 0; if (!draft) localStorage.setItem(k, String(n+1)); return n<3; }catch(e){ return true; } })();
  const qb = (attr, v, label)=> `<button type="button" class="btn" ${attr}="${esc(v)}" aria-pressed="false">${esc(label)}</button>`;
  const quickHtml = editing ? "" : `<div data-quick>
      <section class="rtq" data-qsec="tag"><h4>Photos of the paper red tag</h4>
        <div class="hint">Fill in the paper red tag by hand, then take photos of it. The photo replaces typing.</div>
        <div class="qbar"><b>Tag front *</b> <span class="hint">needed when you attached the red tag</span><div data-barF></div></div>
        <div class="qbar"><b>Tag back</b> <span class="hint">(optional)</span><div data-barB></div></div>
        <div class="field mt"><label for="rtq_note">Short note (optional)</label><textarea id="rtq_note" name="q_note" rows="2" style="min-height:56px" placeholder="Objective observations only."></textarea>
          <div class="hint" data-qnotehint>With a Tag front photo this can stay empty. Without a tag photo, write what you found.</div></div>
      </section>
      <details class="rttip" data-tip ${tipOpen?"open":""}><summary>ⓘ Why these 4 questions?</summary>
        <p style="margin:6px 0 4px">The app can't read handwriting. Your answers let it: (1) link the tag to the right appliance, (2) start the red IMMEDIATE alarm if it is an immediate hazard (the office is told about every red tag), (3) show MAIN GAS OFF to everyone who goes to this address when the main gas or the utility shut it off, (4) know if the tag is on the appliance or needs a follow-up. Your photo stays the official record.</p></details>
      <section class="rtq" data-qsec="eq"><h4>1. Which appliance?</h4><div class="qbtns" data-qeq role="group" aria-label="Appliance"></div></section>
      <section class="rtq" data-qsec="lvl"><h4>2. IMMEDIATE hazard?</h4><div class="qbtns yesno" data-qlvl role="group" aria-label="Immediate hazard" tabindex="-1">${qb("data-v","immediate","Yes")}${qb("data-v","not_immediate","No")}</div>
        <div class="qwarn" data-qlvlwarn role="alert" hidden>Tap IMMEDIATE Yes or No to save.</div></section>
      <section class="rtq" data-qsec="gas"><h4>3. Gas shut off?</h4><div class="qbtns yesno" data-qgas role="group" aria-label="Gas shut off">${qb("data-v","yes","Yes")}${qb("data-v","no","No")}</div>
        <div data-qkinds hidden><div class="hint mt" style="margin-bottom:6px">Where? Choose one or more. The time is set to now — change it under More details if needed.</div>
          <div class="qbtns" role="group" aria-label="Where the gas was shut off">${qb("data-qso","appliance","Appliance valve")}${qb("data-qso","meter","Main gas at the meter")}${qb("data-qso","utility","Gas utility confirmed off")}</div>
          <div class="qwarn" data-qgaswarn role="alert" hidden>Choose where the gas was shut off — nothing is recorded yet</div>
          <div class="stack tight mt" data-qsotimes></div></div>
        <div class="field mt" data-qnone hidden><label for="rtq_none">Why was the gas not shut off? *</label><textarea id="rtq_none" name="q_noneReason" rows="2" style="min-height:56px"></textarea></div>
      </section>
      <section class="rtq" data-qsec="att"><h4>4. Tag attached to the appliance?</h4><div class="qbtns yesno" data-qatt role="group" aria-label="Tag attached to the appliance" tabindex="-1">${qb("data-v","attached","Yes")}${qb("data-v","not_attached","No")}</div>
        <div class="hint mt" data-qattnone hidden>“No red tag needed” is chosen under More details.</div>
        <div class="grid g2 mt" data-qnotag hidden>
          <div class="field"><label for="rtq_ntr">Why couldn't the tag be attached? *</label><select id="rtq_ntr" name="q_noTagReason"><option value="">Choose…</option>${Object.entries(NO_TAG_REASONS).map(([k,l])=>`<option value="${k}">${esc(l)}</option>`).join("")}</select></div>
          <div class="field"><label for="rtq_ntn">Note (needed for “Other”)</label><input id="rtq_ntn" name="q_noTagNote"></div></div>
      </section>
      <section class="rtq" data-qsec="ticks"><h4>Tick what you did</h4><div class="hint">Each tick records the time now (change it under More details if needed).</div>
        <div class="qtickrow"><label class="check qtick"><input type="checkbox" data-qtick="customerVerbal"><span>Customer told</span></label><span class="qtime" data-qtime="customerVerbal"></span></div>
        <div class="qtickrow"><label class="check qtick"><input type="checkbox" data-qtick="utilityVerbal"><span>Gas utility called</span></label><span class="qtime" data-qtime="utilityVerbal"></span></div>
        <div class="qtickrow"><label class="check qtick"><input type="checkbox" data-qtick="copyLeft"><span>Written notice given to the customer</span></label></div>
      </section>
    </div>
    <details class="rtmore" data-more><summary>More details</summary>`;
  const b = el(`<form class="rtpage">${modalHead(editing?"Red tag — add or change details":"Red tag", [j?.refNumber, cust ? custView(j||null, cust).name : ""].filter(Boolean).join(" · "))}
    <div class="callout warn" data-who hidden>${icon("user","sm")}<div style="flex:1"><b>Choose who you are</b> to save this red tag. Nothing you entered is lost.<div class="field mt"><select data-whosel aria-label="Person"></select></div></div></div>
    ${draft?.late?`<div class="callout bad" data-latemsg role="alert">${icon("alert","sm")}<div><b>${esc(draft.lateMsg || "An earlier try already reached the server. Your newer changes were NOT saved yet — press Save to add them as an edit.")}</b>${draft.key?`<div class="hint">Kept on this phone by ${esc(draft.by||"?")} · ${esc(fmtDate(draft.at))}.</div>`:""}</div></div>`
      :draft?`<div class="callout warn">${icon("alert","sm")}<div><b>Saved on this phone</b> by ${esc(draft.by||"?")} · ${esc(fmtDate(draft.at))}. Check it, then save to send it.</div></div>`:""}
    ${(()=>{ /* An older IMMEDIATE report of this report's chain is still open: a red tag that isn't immediate leaves it open. */
      const rr = fromRep ? objList(S.hzreports).find(x=>x.id===fromRep.id) || fromRep : null;
      const im = rr && rr.id ? hzrChain(rr).filter(x=> hzrOpen(x) && x.immediate && hzrOlderEq(x, rr)) : [];
      return im.length ? `<div class="callout bad" data-hzrimmwarn role="alert" hidden>${icon("alert","sm")}<div><b>Report ${esc(im.map(x=>x.id).join(", "))} in this chain is marked IMMEDIATE.</b> A red tag that is not an immediate hazard does NOT close it — it stays OPEN and the managers are told. A G2/G1 must check it on its own card.</div></div>` : ""; })()}
    ${fromRep?`<div class="callout warn" data-fromrep>${icon("alert","sm")}<div><b>From the hazard report</b> by ${esc(fromRep.by||"?")} (G3)${fromRep.at?" · "+esc(fmtDate(fromRep.at)):""}. Check everything on site — the report's text and level are filled in; its ${objList(fromRep.attachments).length} attachment(s) are added to the red tag when it is saved.</div></div>`:""}
    ${j && !gasRules(j)?`<div class="callout" data-nogasinfo>${icon("flame","sm")}<div>This is a${/^[aeiou]/i.test(String(THEMES[j.requiredTrade]?.label||j.requiredTrade||""))?"n":""} <b>${esc(THEMES[j.requiredTrade]?.label||j.requiredTrade||"non-gas")}</b> job. Saving a red tag makes this job follow the gas rules (gas licence needed for field work, G2+ for “left safe” and statements). A “no red tag needed” check does not change the job.</div></div>`:""}
    <div class="callout bad" style="align-items:center"><div style="flex:1"><b>Had to leave?</b> One tap saves everything entered so far, marked INCOMPLETE.</div><button type="button" class="btn danger solid sm" data-leave>${icon("alert","sm")} I had to leave the site</button></div>
    <div data-edit>
      ${editing?"":quickHtml}
      <section class="rtsec" data-sec="outcome"><h4>1. What happened *</h4>
        <div class="stack tight">${Object.entries(OUTCOMES).map(([k,l])=>`<label class="check"><input type="radio" name="outcome" value="${k}" ${st.tagOutcome===k?"checked":""} ${k==="none_needed"&&lockCore&&st.tagOutcome!=="none_needed"?"disabled":""}><span>${esc(l)}</span></label>`).join("")}</div>
        <div class="grid g2 mt" data-notag hidden>
          <div class="field"><label>Why couldn't the tag be attached? *</label><select name="noTagReason"><option value="">Choose…</option>${Object.entries(NO_TAG_REASONS).map(([k,l])=>`<option value="${k}" ${st.noTagReason===k?"selected":""}>${esc(l)}</option>`).join("")}</select></div>
          <div class="field"><label>Note (needed for “Other”)</label><input name="noTagNote" value="${esc(st.noTagNote)}"></div></div>
      </section>
      <section class="rtsec" data-sec="hazard"><h4>2. Hazard</h4>
        <div class="grid g2">
          <div class="field"><label>Appliance</label><select name="equipmentId" ${lockCore?"disabled":""}>${eqSel&&lockCore?"":`<option value="">Not linked</option>`}${eqList.map(e=>`<option value="${esc(e.id)}" ${eqSel===e.id?"selected":""}>${esc(equipmentLabel(e))}</option>`).join("")}${eqSel && !eqList.some(e=>e.id===eqSel)?`<option value="${esc(eqSel)}" selected>(unknown — ${esc(eqSel)})</option>`:""}</select></div>
          <div class="field"><label>Hazard level *</label><select name="level" ${lockCore&&!canUpLevel?"disabled":""}>${editing?"":`<option value="" selected>Choose…</option>`}<option value="immediate" ${editing&&st.hazardLevel==="immediate"?"selected":""}>Immediate hazard</option><option value="not_immediate" ${editing&&st.hazardLevel==="not_immediate"?"selected":""}>No immediate hazard</option></select></div>
          <div class="field" style="grid-column:1/-1"><label>What did you find? <span data-descstar>*</span></label><textarea name="description" placeholder="Objective observations only."></textarea>${editing?(isTagDesc(st.description)?`<div class="hint" data-desctag>Saved as “${esc(String(st.description).trim())}”. It stays while a Tag front photo is in the record — type here to replace it.</div>`:""):`<div class="hint" data-descopt hidden>A Tag front photo is added, so this can stay empty — then “${esc(RT_TAG_DESC)}” is saved.</div>`}</div>
          <div class="field"><label>Code clause (CSA B149.1 / regulation)</label><input name="codeRef" placeholder="e.g. B149.1 clause …" value="${esc(st.codeRef)}"></div>
          <label class="check" style="align-self:end"><input type="checkbox" name="tssa" ${st.tssaNotified?"checked":""}><span>TSSA notified (CO poisoning, asphyxiation, explosion or fire may be gas-related)</span></label>
        </div>
        ${canUpLevel?`<div class="hint mt" data-uphint>Recorded as “No immediate hazard”. A G2/G1 can raise it to <b>Immediate hazard</b> (R38) — it can't be lowered again. The appliance can't be changed: record a new red tag for another appliance.</div>`
          :lockCore?`<div class="hint mt">The hazard level and appliance can't be changed on a recorded red tag (the removal and closing rules depend on them). An immediate hazard is never lowered. For another appliance, record a new red tag.</div>`:""}
      </section>
      <section class="rtsec" data-sec="photos"><h4>3. Photos and attachments</h4>
        <div class="hint">Add as many as you need, each with a label and an optional note. For a physical tag, add a photo labelled Tag front, Tag back or Close-up. You can add more later.</div>
        <div data-oldatt class="stack tight mt"></div><div data-bar1 class="mt"></div>
      </section>
      <section class="rtsec" data-sec="shutoff"><h4>4. Gas shut-off</h4>
        <div class="hint">Tick every one that applies. A shut-off counts only with its time (use “Now” or type it).</div>
        <div class="stack tight mt">
          <label class="check"><input type="checkbox" name="so_appliance" ${so.appliance?"checked":""}><span>Appliance valve shut off</span></label>
          <label class="check"><input type="checkbox" name="so_meter" ${so.meter?"checked":""}><span>Main gas shut off at the meter / main valve by the technician (whole house or building)<div class="hint" data-lock="meter" hidden>${esc(LOCK_TXT)}</div></span></label>
          <label class="check"><input type="checkbox" name="so_uask" ${so.utilityAsked?"checked":""}><span>Asked the gas utility to shut off the gas<div class="hint">A request only — this does NOT count as the gas being shut off.</div></span></label>
          <label class="check"><input type="checkbox" name="so_utility" ${so.utility?"checked":""}><span>Gas utility confirmed the gas is off<div class="hint">Counts as gas shut off (MAIN GAS OFF). Enter the time they confirmed it.</div><div class="hint" data-lock="utility" hidden>${esc(LOCK_TXT)}</div></span></label>
          <label class="check"><input type="checkbox" name="so_none" ${so.none?"checked":""}><span>Gas was NOT shut off</span></label>
        </div>
        <div class="field mt" data-so-at hidden><label>Time shut off (appliance valve / meter)</label><input type="datetime-local" name="so_at" value="${dtv(so.at)}"></div>
        <div class="grid g2 mt" data-so-uwho hidden>
          <div class="field"><label>Who at the utility (if known)</label><input name="so_uwho" value="${esc(so.utilityWho||"")}"></div>
          <div class="field"><label>Reference / ticket # (optional)</label><input name="so_uref" value="${esc(so.utilityRef||"")}"></div></div>
        <div class="field mt" data-so-uask hidden><label>Time the gas utility was asked</label><input type="datetime-local" name="so_uaskat" value="${dtv(so.utilityAskedAt)}"></div>
        <div class="field mt" data-so-util hidden><label>Time the gas utility confirmed the gas is off</label><input type="datetime-local" name="so_uat" value="${dtv(so.utilityAt)}"></div>
        <div class="field mt" data-so-none hidden><label>Why was the gas not shut off? *</label><textarea name="so_noneReason"></textarea></div>
        <div class="mt"><div class="hint" style="margin-bottom:6px">Photo of the closed valve or the meter (optional).</div><div data-bar2></div></div>
      </section>
      <section class="rtsec" data-sec="told"><h4>5. Who was told</h4>${TOLD.map(toldRow).join("")}
        <div class="toldrow" data-told="copyLeft"><b>Written notice given to the user (customer) *</b>${yn("t_copyLeft", st.told.copyLeft)}<div class="hint">Required for every unsafe condition (212/01 s.13(3)(c), s.14(3)(b)). Immediate hazard: describes the hazard and says not to use the appliance until fixed. No immediate hazard: describes the condition and says the gas distributor was told.</div></div>
        <div class="hint" data-nonimm>No immediate hazard (212/01 s.14(3)): (a) tell the gas distributor orally right away; (b) written notice to the user right away; (c) written notice to the distributor within 14 days of finding it; (d) a notice affixed to the appliance (section 1: “I attached a physical red tag” — required for every unsafe condition, immediate or not). Info only: the distributor's own notice to the user sets a correction deadline of not more than 90 days (s.14(1)) — that limit is the distributor's, not the technician's.</div>
      </section>
    ${editing?"":`</details>`}</div>
    <div data-confirm hidden></div>
    <div class="mf" data-mfe><button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn danger solid" data-review>${icon("check","sm")} Review and save</button></div>
    <div class="mf" data-mfc hidden><button type="button" class="btn" data-back>${icon("undo","sm")} Go back and fix</button><button type="button" class="btn danger" data-inc>Save as incomplete</button><button type="button" class="btn go" data-ok>${icon("check","sm")} I confirm — save</button></div>
  </form>`);
  /* "The photo decides" (owner, Dec 2026): a stored "see tag photo" text is loaded EMPTY, so the save adds it again only
     while a Tag front photo is in the record (and removes it otherwise). */
  b.description.value = isTagDesc(st.description) ? "" : st.description; b.so_noneReason.value = so.noneReason||"";
  b.noValidate = true; b.addEventListener("submit", e=>e.preventDefault());
  addNowBtns(b);
  /* barsChanged: set below (quick screen); a bar can change only after the page is built. */
  let barsChanged = ()=>{};
  const bar1 = addBar({labels:RT_ATT_LABELS, defaultLabel:"Other", onChange:()=>barsChanged()});
  const bar2 = addBar({labels:RT_ATT_LABELS, defaultLabel:"Gas valve (closed)", onChange:()=>barsChanged()});
  /* Quick screen: photos of the paper tag (same add bar, photo button only; label preset, can be changed). */
  const barF = addBar({labels:RT_ATT_LABELS, defaultLabel:"Tag front", onChange:()=>barsChanged()});
  const barB = addBar({labels:RT_ATT_LABELS, defaultLabel:"Tag back", onChange:()=>barsChanged()});
  const bars = [barF, barB, bar1, bar2];
  const allPending = ()=> bars.flatMap(x=>x.pending());
  const stopBars = ()=> bars.forEach(x=>x.stop());
  $("[data-bar1]", b).appendChild(bar1.node); $("[data-bar2]", b).appendChild(bar2.node);
  if (!editing){ $("[data-barF]", b).appendChild(barF.node); $("[data-barB]", b).appendChild(barB.node);
    $("[data-k=photo]", barF.node).setAttribute("aria-label", "Photo of tag front"); $("[data-k=photo]", barB.node).setAttribute("aria-label", "Photo of tag back"); }
  /* A Tag front photo waiting to be saved (new red tag): the description may stay empty (RT_TAG_DESC is saved if the photo
     reaches the record — see the save). */
  const hasFront = ()=> !editing && allPending().some(it=> it.kind==="photo" && it.label==="Tag front");
  /* Already saved attachments (editing): label / note can be changed, or the attachment removed (kept in the history). */
  const attEd = {};
  if (editing){
    const box = $("[data-oldatt]", b);
    /* Privacy P1: saved tag photos are not shown (and so can't be changed here) outside the address window. */
    if (!tagView(h).photos && curAtts(h.attachments).length) box.appendChild(el(`<div class="hint" data-photoshidden>${icon("lock","sm")} Saved photos are hidden. They show from 24 hours before the visit until the job is done. You can still add new ones.</div>`));
    if (tagView(h).photos) curAtts(h.attachments).forEach(a=>{
      const e = attEd[a.id] = {label:a.label||"", note:a.note||"", remove:false};
      const row = el(`<div class="attitem"></div>`); const tile = attItemEl(a); tile.style.maxWidth = "240px"; row.appendChild(tile);
      const ctl = el(`<div class="grid g2"><select class="in" aria-label="Label">${RT_ATT_LABELS.map(l=>`<option ${a.label===l?"selected":""}>${esc(l)}</option>`).join("")}${a.label && !RT_ATT_LABELS.includes(a.label)?`<option selected>${esc(a.label)}</option>`:""}</select><input class="in" placeholder="Note (optional)"><label class="check"><input type="checkbox"><span>Remove (kept in the history)</span></label></div>`);
      const [sel, note] = [$("select", ctl), $("input.in", ctl)], rm = $("input[type=checkbox]", ctl);
      note.value = a.note||"";
      sel.addEventListener("change", ()=>{ e.label = sel.value; }); note.addEventListener("input", ()=>{ e.note = note.value; }); rm.addEventListener("change", ()=>{ e.remove = rm.checked; row.classList.toggle("struck", rm.checked); });
      row.appendChild(ctl); box.appendChild(row);
    });
  }
  let qsync = ()=>{}; /* quick screen display (new red tag): set below */
  const sync = ()=>{
    const out = b.querySelector("input[name=outcome]:checked")?.value || "";
    $("[data-notag]", b).hidden = out!=="not_attached";
    $("[data-so-at]", b).hidden = !(b.so_appliance.checked || b.so_meter.checked);
    $("[data-so-uwho]", b).hidden = !(b.so_uask.checked || b.so_utility.checked);
    $("[data-so-uask]", b).hidden = !b.so_uask.checked;
    $("[data-so-util]", b).hidden = !b.so_utility.checked;
    $("[data-so-none]", b).hidden = !b.so_none.checked;
    TOLD.forEach(T=>{ $(`[data-tdet="${T.k}"]`, b).hidden = b.querySelector(`input[name="t_${T.k}"]:checked`)?.value!=="yes"; });
    $("[data-nonimm]", b).hidden = b.level.value!=="not_immediate";
    { const w = $("[data-hzrimmwarn]", b); if (w) w.hidden = b.level.value==="immediate"; }
    qsync();
  };
  const applyLocks = ()=>{
    ["meter","utility"].forEach(k=>{ const x = b["so_"+k], L = lockOf(k); if (L) x.checked = true; x.disabled = L; $(`[data-lock="${k}"]`, b).hidden = !L; });
    b.so_none.disabled = lockOf("meter") || lockOf("utility"); if (b.so_none.disabled) b.so_none.checked = false;
  };
  /* A box ticked under More details never fills in a time: there each time is entered on purpose ("Now" or typed). The quick
     screen's ticks and gas places do fill in the time now (owner plan, Dec 2026) and show it next to the item with "change". */
  b.addEventListener("change", e=>{
    const n = e.target.name;
    if (n==="so_none" && e.target.checked) ["so_appliance","so_meter","so_utility"].forEach(k=>{ if (!b[k].disabled) b[k].checked = false; });
    if (["so_appliance","so_meter","so_utility"].includes(n) && e.target.checked) b.so_none.checked = false;
    sync();
  });
  /* ---- Quick screen (new red tag). Each control only sets the existing fields under "More details" (and fires their
     normal change / input events), and qsync shows those fields again, so both stay in sync both ways. ---- */
  if (!editing){
    const q = sel=> $(sel, b);
    const nowLocal = ()=> toLocalInput(now());
    const fire = (x, ev)=> x.dispatchEvent(new Event(ev||"change", {bubbles:true}));
    /* Times / methods filled by a quick control: cleared again by its untick only while they still hold that value. */
    const qSet = {};
    const setIfEmpty = (inp, key, v)=>{ if (!inp.value){ inp.value = v; qSet[key] = v; fire(inp, "input"); } };
    const clearMine = (inp, key)=>{ if (qSet[key]!==undefined && inp.value===qSet[key]){ inp.value = ""; fire(inp, "input"); } delete qSet[key]; };
    let gasYes = false; /* "Yes" pressed, no place chosen yet (nothing is stored until a place is chosen) */
    /* 1. Appliance: one big button per option of the appliance list (same list, same values, incl. "Not linked"). */
    const eqBox = q("[data-qeq]");
    eqBox.innerHTML = [...b.equipmentId.options].map(o=> `<button type="button" class="btn" data-eq="${esc(o.value)}" aria-pressed="false">${esc(o.textContent)}</button>`).join("");
    eqBox.addEventListener("click", e=>{ const x = e.target.closest("[data-eq]"); if (!x || b.equipmentId.disabled) return; b.equipmentId.value = x.dataset.eq; fire(b.equipmentId); });
    /* 2. IMMEDIATE hazard: Yes = "Immediate hazard", No = "No immediate hazard" (same select as More details). It starts
       EMPTY (owner, Dec 2026): nothing can be saved until Yes or No is tapped (lvlMissing / askLvl below). */
    q("[data-qlvl]").addEventListener("click", e=>{ const x = e.target.closest("[data-v]"); if (!x || b.level.disabled) return; b.level.value = x.dataset.v; fire(b.level); });
    /* 4. Tag attached to the appliance? Yes = "I attached a physical red tag"; No = "Unsafe — I could not attach a physical
       tag", with its reason (+ note for "Other") shown here too. A photo never sets it (owner, Dec 2026). "No red tag
       needed" stays under More details only. */
    q("[data-qatt]").addEventListener("click", e=>{ const x = e.target.closest("[data-v]"); if (!x) return; const o = b.querySelector(`input[name=outcome][value="${x.dataset.v}"]`); if (!o || o.disabled) return; o.checked = true; fire(o); });
    b.q_noTagReason.addEventListener("change", ()=>{ b.noTagReason.value = b.q_noTagReason.value; fire(b.noTagReason); });
    /* 3. Gas shut off: Yes shows the places (appliance valve / main at the meter / utility confirmed); No = "Gas was NOT
       shut off" (its reason stays required). A place set to Yes gets the time now unless a time is already there. */
    const soTime = k=> k==="utility" ? ["so_uat","t_so_uat"] : ["so_at","t_so_at"];
    q("[data-qgas]").addEventListener("click", e=>{
      const x = e.target.closest("[data-v]"); if (!x) return;
      if (x.dataset.v==="yes"){ gasYes = true; if (b.so_none.checked){ b.so_none.checked = false; fire(b.so_none); } }
      else { gasYes = false; if (!b.so_none.checked){ b.so_none.checked = true; fire(b.so_none); } clearMine(b.so_at, "t_so_at"); clearMine(b.so_uat, "t_so_uat"); }
      sync();
    });
    $$("[data-qso]", b).forEach(x=> x.addEventListener("click", ()=>{
      const k = x.dataset.qso, box = b["so_"+k]; if (box.disabled) return;
      const [tn, tk] = soTime(k);
      box.checked = !box.checked; fire(box);
      if (box.checked) setIfEmpty(b[tn], tk, nowLocal());
      /* The appliance / meter time is shared: cleared only when neither of them is ticked any more. */
      else if (k==="utility" || (!b.so_appliance.checked && !b.so_meter.checked)) clearMine(b[tn], tk);
      gasYes = true; sync();
    }));
    /* Tick list: Customer told = "Homeowner / customer told verbally"; Gas utility called = "Gas utility / distributor told
       verbally" (how: Phone, if no "how" was chosen); Written notice = "Written notice given to the user". A tick sets Yes and
       the time now (if empty); unticking clears the answer and what the tick filled in. */
    const radioSet = (n, v)=> $$(`input[name="${n}"]`, b).forEach(r=>{ r.checked = v!==null && r.value===v; });
    $$("[data-qtick]", b).forEach(c=> c.addEventListener("change", ()=>{
      const k = c.dataset.qtick;
      if (k==="copyLeft") radioSet("t_copyLeft", c.checked ? "yes" : null);
      else {
        const at = b.elements["t_"+k+"_at"], m = b.elements["t_"+k+"_m"];
        radioSet("t_"+k, c.checked ? "yes" : null);
        if (c.checked){ setIfEmpty(at, "t_"+k+"_at", nowLocal()); if (k==="utilityVerbal" && !m.value){ m.value = "Phone"; qSet["t_"+k+"_m"] = "Phone"; } }
        else { clearMine(at, "t_"+k+"_at"); if (qSet["t_"+k+"_m"]!==undefined && m.value===qSet["t_"+k+"_m"]) m.value = ""; delete qSet["t_"+k+"_m"]; }
      }
      sync();
    }));
    /* Note <-> "What did you find?", gas-off reason <-> "Why was the gas not shut off?" (same text both ways). */
    const mirror = (a, z)=>{ a.addEventListener("input", ()=>{ z.value = a.value; }); z.addEventListener("input", ()=>{ a.value = z.value; }); };
    mirror(b.q_note, b.description); mirror(b.q_noneReason, b.so_noneReason); mirror(b.q_noTagNote, b.noTagNote);
    /* The time a tick / gas place recorded, shown next to it: "10:42 · change" ("change" opens More details at that field). */
    const tTxt = v=>{ if (!v) return "time missing"; const d = v.slice(0,10)===nowLocal().slice(0,10) ? "" : v.slice(0,10)+" "; return d+v.slice(11,16); };
    const tLine = (lbl, n)=> `<span>${lbl?esc(lbl)+": ":""}${esc(tTxt(b.elements[n].value))}</span> <span aria-hidden="true">·</span> <button type="button" class="btn ghost sm" data-qchg="${n}" aria-label="Change the time${lbl?" — "+esc(lbl):""}">change</button>`;
    const setHtml = (x, v)=>{ if (x.innerHTML!==v) x.innerHTML = v; };
    b.addEventListener("click", e=>{ const x = e.target.closest("[data-qchg]"); if (!x) return; const inp = b.elements[x.dataset.qchg]; if (!inp) return;
      openMore(inp); try{ inp.scrollIntoView({block:"center"}); }catch(er){} try{ inp.focus({preventScroll:true}); }catch(er){} });
    const press = (box, attr, v)=> $$(`[${attr}]`, box).forEach(x=> x.setAttribute("aria-pressed", String(x.getAttribute(attr)===v)));
    qsync = ()=>{
      press(eqBox, "data-eq", b.equipmentId.value);
      press(q("[data-qlvl]"), "data-v", b.level.value);
      const anySo = b.so_appliance.checked || b.so_meter.checked || b.so_utility.checked;
      if (b.so_none.checked) gasYes = false;
      const gas = b.so_none.checked ? "no" : (anySo || gasYes) ? "yes" : "";
      press(q("[data-qgas]"), "data-v", gas);
      q("[data-qkinds]").hidden = gas!=="yes"; q("[data-qnone]").hidden = gas!=="no";
      $$("[data-qso]", b).forEach(x=> x.setAttribute("aria-pressed", String(!!b["so_"+x.dataset.qso].checked)));
      $$("[data-qtick]", b).forEach(c=>{ c.checked = b.querySelector(`input[name="t_${c.dataset.qtick}"]:checked`)?.value==="yes"; });
      /* Gas "Yes" with no place chosen: nothing is stored — say so. */
      q("[data-qgaswarn]").hidden = !(gas==="yes" && !anySo);
      setHtml(q("[data-qsotimes]"), [["appliance","Appliance valve","so_at"],["meter","Main gas at the meter","so_at"],["utility","Gas utility confirmed off","so_uat"]]
        .filter(([k])=> b["so_"+k].checked).map(([k, l, n])=> `<div class="qtime" data-qsotime="${k}">${tLine(l, n)}</div>`).join(""));
      $$("[data-qtime]", b).forEach(x=>{ const k = x.dataset.qtime; setHtml(x, $(`[data-qtick="${k}"]`, b).checked ? tLine("", "t_"+k+"_at") : ""); });
      /* 2. answered: the "tap Yes or No" warning goes away. */
      if (b.level.value){ q("[data-qlvlwarn]").hidden = true; q('[data-qsec="lvl"]').classList.remove("miss"); }
      /* 4. Tag attached: shows "What happened" under More details. */
      const out = b.querySelector("input[name=outcome]:checked")?.value || "";
      press(q("[data-qatt]"), "data-v", out);
      q("[data-qattnone]").hidden = out!=="none_needed"; q("[data-qnotag]").hidden = out!=="not_attached";
      if (b.q_noTagReason.value!==b.noTagReason.value) b.q_noTagReason.value = b.noTagReason.value;
      if (b.q_noTagNote.value!==b.noTagNote.value) b.q_noTagNote.value = b.noTagNote.value;
      if (b.q_note.value!==b.description.value) b.q_note.value = b.description.value;
      if (b.q_noneReason.value!==b.so_noneReason.value) b.q_noneReason.value = b.so_noneReason.value;
      const f = hasFront();
      q("[data-descopt]").hidden = !f; q("[data-descstar]").hidden = f;
      if (allPending().some(it=> it.kind==="photo" && TAG_PHOTO_LABELS.has(it.label))) q('[data-qsec="tag"]').classList.remove("miss");
    };
    /* A photo never sets "What happened" (owner, Dec 2026): question 4 does. */
    barsChanged = ()=> sync();
  }
  applyLocks(); sync();
  /* Show the values of a form state for these keys (a refreshed field, or a draft put back). */
  const fill = (s, keys)=>{
    const K = new Set(keys), has = (...a)=> a.some(k=>K.has(k));
    if (has("tagOutcome","tagAffixed")) $$("input[name=outcome]", b).forEach(x=>{ x.checked = x.value===s.tagOutcome; });
    if (K.has("noTagReason")) b.noTagReason.value = s.noTagReason||"";
    if (K.has("noTagNote")) b.noTagNote.value = s.noTagNote||"";
    if (K.has("equipmentId") && !lockCore) b.equipmentId.value = s.equipmentId||"";
    /* A new red tag's draft may hold no level yet: it is put back empty (never as immediate). */
    if (K.has("hazardLevel") && (!lockCore || canUpLevel)) b.level.value = s.hazardLevel==="not_immediate" ? "not_immediate" : (editing || s.hazardLevel==="immediate") ? "immediate" : "";
    if (K.has("description")) b.description.value = isTagDesc(s.description) ? "" : (s.description||"");
    if (K.has("codeRef")) b.codeRef.value = s.codeRef||"";
    if (K.has("tssaNotified")) b.tssa.checked = !!s.tssaNotified;
    if (has("shutoff","gasShutOff","gasShutOffAt")){
      const x = Object.assign({}, s.shutoff||{}); so = st.shutoff = x;
      b.so_appliance.checked = !!x.appliance; b.so_meter.checked = !!x.meter; b.so_uask.checked = !!x.utilityAsked; b.so_utility.checked = !!x.utility; b.so_none.checked = !!x.none;
      b.so_at.value = dtv(x.at); b.so_uaskat.value = dtv(x.utilityAskedAt); b.so_uat.value = dtv(x.utilityAt);
      b.so_uwho.value = x.utilityWho||""; b.so_uref.value = x.utilityRef||""; b.so_noneReason.value = x.noneReason||"";
    }
    if (has("told","customerInformedAt","distributorNotifiedAt","writtenNoticeSentAt","userNoticeGiven")){
      const t = s.told||{}; st.told = t;
      TOLD.forEach(T=>{ const v = t[T.k]||{}; $$(`input[name="t_${T.k}"]`, b).forEach(x=>{ x.checked = (x.value==="yes" && v.done===true) || (x.value==="no" && v.done===false); });
        b.elements["t_"+T.k+"_at"].value = dtv(v.at); b.elements["t_"+T.k+"_m"].value = v.method||""; });
      $$('input[name="t_copyLeft"]', b).forEach(x=>{ x.checked = (x.value==="yes" && t.copyLeft===true) || (x.value==="no" && t.copyLeft===false); });
    }
    applyLocks(); sync();
  };
  const radio = n=> b.querySelector(`input[name="${n}"]:checked`)?.value || "";
  const ynv = n=>{ const v = radio(n); return v==="yes" ? true : v==="no" ? false : null; };
  /* Read the page. lenient ("had to leave"): a time that can't be read is left out instead of stopping. */
  const collect = lenient=>{
    let err = null;
    const dt = (n, keep)=>{
      const x = b.elements[n]; if (!x || !x.value && !x.validity?.badInput) return null;
      const lbl = x.closest(".field")?.querySelector("label")?.textContent || "A time";
      const fail = msg=>{ if (!lenient && !err) err = {input:x, msg:`${lbl}: ${msg}`}; return null; };
      if (x.validity?.badInput) return fail("this entry is not complete. Finish it or clear it.");
      if (stepOk(keep) && toLocalInput(keep)===x.value) return keep;
      const d = validDate(x.value); if (!d) return fail("this date can't be read.");
      if (d.getTime() > Date.now()+5*60000) return fail("that time is in the future.");
      if (!lenient && editing && hazardAt(h) && d.getTime() < ts(hazardAt(h))-60000) return fail(`that time is before the red tag was recorded (${fmtDate(hazardAt(h))}).`);
      return d.toISOString();
    };
    const sh = {appliance:b.so_appliance.checked, meter:b.so_meter.checked || lockOf("meter"), utility:b.so_utility.checked || lockOf("utility"), utilityAsked:b.so_uask.checked, none:b.so_none.checked,
      noneReason:b.so_noneReason.value.trim(), at:null, utilityWho:b.so_uwho.value.trim(), utilityRef:b.so_uref.value.trim(), utilityAskedAt:null, utilityAt:null};
    if (sh.appliance || sh.meter) sh.at = dt("so_at", so.at);
    if (sh.utilityAsked) sh.utilityAskedAt = dt("so_uaskat", so.utilityAskedAt);
    if (sh.utility) sh.utilityAt = dt("so_uat", so.utilityAt);
    if (!sh.none) sh.noneReason = "";
    if (!sh.utility && !sh.utilityAsked){ sh.utilityWho = ""; sh.utilityRef = ""; }
    const told = {copyLeft:ynv("t_copyLeft")};
    TOLD.forEach(T=>{ const done = ynv("t_"+T.k); told[T.k] = {done, at: done ? dt("t_"+T.k+"_at", st.told[T.k]?.at) : null, method: done ? (b.elements["t_"+T.k+"_m"].value||"") : ""}; });
    const r = {rtv:2, tagOutcome:radio("outcome"), noTagReason:b.noTagReason.value, noTagNote:b.noTagNote.value.trim(), equipmentId:b.equipmentId.value||null,
      hazardLevel:b.level.value==="not_immediate"?"not_immediate":(b.level.value==="immediate" || editing)?"immediate":"", description:b.description.value.trim(), codeRef:b.codeRef.value.trim(), tssaNotified:b.tssa.checked, shutoff:sh, told};
    if (r.tagOutcome!=="not_attached"){ r.noTagReason = ""; r.noTagNote = ""; }
    /* An empty description stays empty here (drafts, late edits): RT_TAG_DESC is added only when the record is built.
       RT4 (W2): typing exactly RT_TAG_DESC counts as typing nothing — on create and on edit alike — so the photo decides. */
    if (isTagDesc(r.description)) r.description = "";
    if (lockCore){ r.hazardLevel = canUpLevel && tagOpen(h) && h.hazardLevel==="not_immediate" && b.level.value==="immediate" ? "immediate" : h.hazardLevel; r.equipmentId = h.equipmentId||null; if (r.tagOutcome==="none_needed" && h.tagOutcome!=="none_needed") r.tagOutcome = h.tagOutcome||""; }
    return {r, err};
  };
  /* Editing: what the record and the page held when the page was opened. Only keys this person changes are written, and a
     key also changed on the server since then is refused (never overwritten with old data). */
  const KEYS = Object.keys(RT_FIELD_NAMES);
  const raw0 = {}; if (editing) KEYS.forEach(k=>{ raw0[k] = canonJ(h[k]); });
  const snapOpen = ()=>{ const {r} = collect(true); return Object.assign({}, r, rtMapped(r)); };
  const open = editing ? snapOpen() : null;
  /* A description that is only the "see tag photo" text (old or new) is put back empty: the record adds it again only if a
     Tag front photo really reaches the record. */
  if (draft?.r) fill(Object.assign(rtFormState(null), draft.r, isTagDesc(draft.r.description) ? {description:""} : {}), KEYS);
  else if (fromRep && fromRep.description!==undefined) fill(Object.assign(rtFormState(null), {description:fromRep.description||"", hazardLevel:fromRep.immediate?"immediate":"not_immediate"}), ["description","hazardLevel"]);
  /* The report's attachments (already uploaded) go into the red tag record when it is saved. */
  const repAtts = fromRep ? objList(fromRep.attachments).filter(a=>!a.removed).map(a=>Object.assign({}, a, {label:a.label||"Other", note:[a.note, "From the hazard report"].filter(Boolean).join(" — ")})) : [];
  /* The record as it would be after saving (for the missing-items check and the summary). */
  const candidate = r=>{
    const atts = curAtts(h?.attachments).filter(a=>!attEd[a.id]?.remove).map(a=>Object.assign({}, a, {label:attEd[a.id]?.label ?? a.label}))
      .concat(repAtts).concat(allPending().map(it=>({kind:it.kind, label:it.label, note:it.note})));
    const c = Object.assign({}, h||{}, r, rtMapped(r), {attachments:atts});
    /* Preview only: the save adds RT_TAG_DESC only if the Tag front photo is really uploaded into the record. */
    if (noDescTxt(c.description)) c.description = hasFrontAtt(atts) ? RT_TAG_DESC : "";
    return c;
  };
  /* A field under the folded "More details" is opened before it is shown (an error, or a missing part). */
  const openMore = x=>{ const d = x?.closest?.("details[data-more]"); if (d && !d.open) d.open = true; };
  const rtErr = (inp, msg)=>{ openMore(inp); fieldErr(inp, msg); };
  /* IMMEDIATE starts empty on a new red tag (owner, Dec 2026): with no answer EVERY save is blocked ("Review and save",
     "Save as incomplete", "I had to leave the site", sending a draft kept on this phone). Only this answer is asked for. */
  const lvlMissing = ()=> !editing && !b.level.value;
  const askLvl = ()=>{
    showEdit();
    const sec = $('[data-qsec="lvl"]', b), w = $("[data-qlvlwarn]", b);
    if (w) w.hidden = false; if (sec) sec.classList.add("miss");
    toast("Tap IMMEDIATE Yes or No to save.", "bad")._val = true; warnBeep();
    /* The group (not its Yes button): an Enter on a hardware keyboard must never record IMMEDIATE by itself. */
    const x = sec ? $("[data-qlvl]", sec) : b.level;
    try{ (sec||b.level).scrollIntoView({block:"center"}); }catch(e){}
    try{ x.focus({preventScroll:true}); }catch(e){}
  };
  const showEdit = ()=>{ $("[data-edit]", b).hidden = false; $("[data-confirm]", b).hidden = true; $("[data-mfe]", b).hidden = false; $("[data-mfc]", b).hidden = true; };
  let lastMiss = []; /* the missing items of the last "Review and save" (for "Go back and fix") */
  const showConfirm = ()=>{
    if (lvlMissing()){ askLvl(); return; }
    const {r, err} = collect(false);
    if (err){ showEdit(); rtErr(err.input, err.msg); return; }
    const c = candidate(r), miss = rtMissing(c); lastMiss = miss;
    const mk = new Set(miss.map(m=>m.k));
    $$(".rtsec", b).forEach(sec=> sec.classList.toggle("miss", mk.has(sec.dataset.sec)));
    { const tq = $('[data-qsec="tag"]', b); if (tq) tq.classList.toggle("miss", mk.has("photos")); }
    const row = (sec, k, v)=> `<div class="sumrow ${mk.has(sec)?"miss":""}" data-sum="${sec}"><span class="k">${esc(k)}</span><span class="v">${v}</span></div>`;
    const s2 = c.shutoff||{}, t = c.told||{};
    const tv = x=> x?.done===true ? `Yes · ${stepOk(x.at)?esc(fmtDate(x.at)):"time missing"}${x.method?" · "+esc(x.method):""}` : x?.done===false ? "No" : "Not answered";
    const soTxt = [s2.appliance&&"appliance valve", s2.meter&&"main gas at the meter / main valve", s2.utility&&`gas utility confirmed the gas is off${s2.utilityWho?" ("+s2.utilityWho+")":""}${s2.utilityRef?" · ref "+s2.utilityRef:""}`].filter(Boolean);
    const askTxt = s2.utilityAsked ? ` · Gas utility asked to shut off${stepOk(s2.utilityAskedAt)?" ("+fmtDate(s2.utilityAskedAt)+")":""} — not a shut-off` : "";
    const none = c.tagOutcome==="none_needed";
    $("[data-confirm]", b).innerHTML = `<h4 style="margin-bottom:8px">Check before saving</h4>
      ${miss.length?`<div class="callout bad" role="alert">${icon("alert","sm")}<div><b>Missing (${miss.length}):</b> ${esc(miss.map(m=>m.t).join(", "))}. Go back and fix it, or save it as INCOMPLETE — it stays flagged until completed. Saving incomplete never blocks the job.</div></div>`:`<div class="callout ok">${icon("check","sm")}<div>Everything is filled in.</div></div>`}
      ${row("outcome","1. What happened", esc(OUTCOMES[c.tagOutcome]||"Not chosen")+(c.tagOutcome==="not_attached"?" — "+esc(NO_TAG_REASONS[c.noTagReason]||"reason missing")+(c.noTagNote?": "+esc(c.noTagNote):""):""))}
      ${row("hazard","2. Hazard", `${c.hazardLevel==="immediate"?"Immediate hazard":"No immediate hazard"} · ${esc(c.equipmentId?equipmentLabel(equipmentById(c.equipmentId)):"no appliance linked")}<br>${esc(c.description||"(no description)")}`)}
      ${row("photos","3. Photos / attachments", `${c.attachments.length} item(s)${c.attachments.length?": "+esc(c.attachments.map(a=>a.label||a.kind).join(", ")):""}`)}
      ${none?"":row("shutoff","4. Gas shut-off", (s2.none ? "NOT shut off — "+esc(s2.noneReason||"reason missing") : soTxt.length ? esc(soTxt.join(", "))+` · ${stepOk(c.gasShutOffAt)?esc(fmtDate(c.gasShutOffAt)):"time missing"}${mainKinds(s2).length?" · <b>MAIN GAS OFF</b>":""}` : "Not recorded")+esc(askTxt))}
      ${none?"":row("told","5. Who was told", TOLD.map(T=>`${esc(T.label)}: ${tv(t[T.k])}`).join("<br>")+`<br>Written notice given to the user: ${t.copyLeft===true?"Yes":t.copyLeft===false?"No":"Not answered"}`+`<br>Notice affixed to the appliance: ${c.tagOutcome==="attached"?"Yes":"No — required"}`)}`;
    $("[data-edit]", b).hidden = true; $("[data-confirm]", b).hidden = false; $("[data-mfe]", b).hidden = true; $("[data-mfc]", b).hidden = false;
    $("[data-inc]", b).hidden = !miss.length; $("[data-ok]", b).hidden = !!miss.length;
    const first = $(".sumrow.miss", b) || $("[data-confirm]", b);
    try{ first.scrollIntoView({block:"center"}); }catch(e){}
    if (miss.length) warnBeep();
  };
  $("[data-review]", b).addEventListener("click", showConfirm);
  $("[data-back]", b).addEventListener("click", ()=>{
    showEdit();
    let first = $(".rtsec.miss", b);
    /* RT4: "notice affixed to the appliance" (R20, "not attached") can't be fixed on this page: when it is the only missing
       item of "what happened", go to the next part that is missing instead (if there is one). */
    if (first && first.dataset.sec==="outcome" && lastMiss.filter(m=> m.k==="outcome").every(m=> /^notice affixed to the appliance/.test(String(m.t||"")))){
      const nx = $$(".rtsec.miss", b).find(x=> x.dataset.sec!=="outcome"); if (nx) first = nx; }
    /* New red tag: a missing photo of the tag is added on the quick screen's Tag front bar (labelled "Tag front"), not in
       section 3 (whose bar adds "Other"). */
    /* "What happened" (and its reason) goes to question 4; "hazard description" goes to the quick note (RT3). */
    const tq = $('[data-qsec="tag"]', b), qa = $('[data-qsec="att"]', b); let foc = null;
    if (first && first.dataset.sec==="photos" && tq){ first = tq; foc = $("[data-barF] [data-k=photo]", b); }
    else if (first && first.dataset.sec==="outcome" && qa){ first = qa; foc = !$("[data-qnotag]", b).hidden ? b.q_noTagReason : $("[data-qatt]", b); }
    else if (first && first.dataset.sec==="hazard" && tq){ first = tq; foc = b.q_note; }
    if (foc){ try{ foc.focus({preventScroll:true}); }catch(e){} }
    openMore(first);
    if (first){ try{ first.scrollIntoView({block:"start"}); }catch(e){} }
  });
  /* Person picker inside the page (the account was turned off or removed while it was open): pick, then save again. */
  const showWho = ()=>{ const w = $("[data-who]", b); $("[data-whosel]", w).innerHTML = userOptions(false); whoPickerExtra(w); w.hidden = false; showEdit(); try{ w.scrollIntoView({block:"center"}); }catch(e){} };
  $("[data-whosel]", b).addEventListener("change", e=>{ if (setUser(e.target.value)) $("[data-who]", b).hidden = true; });
  /* A new red tag's draft: its Tag front / Tag back photos go back to the quick screen, the rest to section 3. */
  if (draft?.items?.length){
    const di = draftToItems(draft.items), tagOf = it=> !editing && it.kind!=="text" && (it.file ? attKind(it.file.type) : it.kind)==="photo" ? it.label : "";
    const pick = l=> di.filter(it=> tagOf(it)===l);
    if (pick("Tag front").length) barF.addItems(pick("Tag front"));
    if (pick("Tag back").length) barB.addItems(pick("Tag back"));
    const rest = di.filter(it=> !["Tag front","Tag back"].includes(tagOf(it)));
    if (rest.length) bar1.addItems(rest);
  }
  const ov = showModal(b, {wide:true, noFocus:true});
  ov._keep = true;
  const finishOk = ()=>{ ov._keep = false; stopBars(); if (draft?.key) lsRemove(draft.key); };
  /* "I had to leave the site" and the server can't be reached: keep everything on this phone. */
  const keepDraft = async (r, leave)=>{
    /* Example data shown because the server couldn't be reached (round 14d): nothing is kept on the phone — the form stays open. */
    if (PREVIEW_FALLBACK){ toast("Example data only — this red tag is NOT kept. Reconnect and record it again.", "bad"); return false; }
    const di = await draftItems(allPending());
    const res = rtKeepDraft({key:draft?.key, at:now(), by:me()?.name||opened.name||"", byId:S.userId||opened.id||null, jobId:j?.id||h?.jobId||null,
      hazardId:editing?h.id:null, fromReportId:fromRep?.id||null, r, leave:leave||draft?.leave||null, items:di.list, itemsDropped:di.dropped,
      newHzId:editing?null:newHz.id, newHzTried:editing?false:newHz.tried});
    toast(draftMsg(res), res.ok?undefined:"bad");
    if (res.ok){ ov._keep = false; stopBars(); closeOverlay(); render(); }
    return res.ok;
  };
  /* Files that couldn't be uploaded (or didn't fit in the record) on a saved "had to leave": kept on this phone for this tag. */
  const keepFiles = async (items, hazardId, jobId, at, who)=>{
    if (!items.length) return "";
    if (PREVIEW_FALLBACK) return ` Example data only — ${items.length} file(s) not kept.`;
    const di = await draftItems(items);
    const res = rtKeepDraft({at, by:who, byId:S.userId, jobId, hazardId, r:null, leave:null, items:di.list, itemsDropped:di.dropped});
    return res.ok ? ` ${di.list.length} file(s) kept on this phone — send them later with “Send saved red tag”.${di.dropped?` ${di.dropped} file(s) were too big to keep.`:""}` : ` ${items.length} file(s) couldn't be uploaded or kept on this phone.`;
  };
  let upDone = false; /* this page wrote the R38 upgrade (late "Immediate hazard" message below) */
  const save = async (mode, leave)=>{
    if (lvlMissing()){ askLvl(); return; }
    const {r, err} = collect(mode==="leave" || mode==="autoup");
    if (err){ showEdit(); rtErr(err.input, err.msg); return; }
    /* Fresh licence and role. A refusal (account off, role changed, no person chosen) keeps the page open with the reason
       shown. Only when the server can't be reached does "had to leave" keep everything on this phone. */
    if (!(await requireMe())){
      const netFail = ME_NET_FAIL;
      if (mode==="leave" && netFail && await keepDraft(r, leave)) return;
      if (!me()) showWho();
      if (mode==="leave" && !netFail) toast(draft?.kept
        ? "Not saved to the server — your newer changes are kept on this phone (“Send saved red tag” on the job) and are still here. Fix the problem shown, then press “I had to leave” again."
        : "Nothing was saved (not on this phone either) — your entries are still here. Fix the problem shown, then press “I had to leave” again.", "bad");
      return;
    }
    const u = me(); if (!u){ showWho(); toast("Choose who you are first."+RT_KEEP, "bad"); return; }
    if (!rtGate(can.redTag(), rtRoleMsg("Your role can't record red tags."))) return;
    if (!editing && !rtGate(safetyLicOk(u), rtLicMsg(u))) return;
    if (editing && !rtGate(rtCanEdit(h), "Only the person who recorded this red tag, the job's named supervisor, a Team Leader or an owner can change it.")) return;
    let startedBy = null;
    if (opened.id && opened.id!==S.userId){
      if (!(await confirmBox("Save as you?", `This page was started by ${opened.name||"someone else"}. Save it as you (${u.name||"?"})?`, "Save as me"))) return;
      startedBy = {name:opened.name||"", id:opened.id};
    }
    /* A newer update of the report arrived after this page was opened: it should be checked first (allowed after a confirm). */
    if (!editing && fromRep && !newHz.tried){
      const nw = hzrNewerOpen(objList(S.hzreports).find(x=>x.id===fromRep.id) || fromRep);
      if (nw && !(await confirmBox("Newer update of this report", `There is a newer update to this report — open it first (report ${nw.id}, ${fmtDate(nw.at)}${nw.immediate?", IMMEDIATE HAZARD":""}). Save this red tag anyway?`, "Save anyway", true))){
        /* "I had to leave": the person is leaving — everything is kept on this phone. */
        if (mode==="leave"){ await keepDraft(r, leave); return; }
        toast(`Not saved — open report ${nw.id} first. Your entries are still here.`, "bad"); return; }
    }
    const at = now(), who = u.name||"";
    const leftSite = mode==="leave" ? {at, reason:leave.reason, note:leave.note, by:who, byId:S.userId}
      : draft?.leave ? {at:draft.at, reason:draft.leave.reason, note:draft.leave.note, by:draft.by||"", byId:draft.byId||null} : null;
    const pendingAll = allPending();
    if (!editing){
      const id = newHz.id;
      /* W1: a retry first checks whether an earlier try already arrived — before any upload, so no file is uploaded for a
         record that is never written. sv = the red tag stored by the earlier try. */
      let sv = null;
      if (newHz.tried){
        const chk = await createCheck("hazards/"+id);
        if (chk.state==="unknown"){ createUnknown("hazards/"+id, chk, mode==="leave"); if (mode==="leave") await keepDraft(r, leave); return; }
        if (chk.state==="yes"){ sv = chk.data||{}; writeNote(true, null, "hazards/"+id); }
      }
      let up = {saved:[], failed:0, failedItems:[]};
      if (!sv){
        up = await saveAttachments(pendingAll);
        if (up.failed && mode!=="leave"){ toast(`${up.failed} file(s) couldn't be uploaded.${RT_KEEP} Remove them or try again.`, "bad"); return; }
      }
      /* Re-read the job only to log a late red tag. A closed or reassigned job never stops the save. */
      try{ const snap = await db.doc("jobs/"+j.id).get(); if (snap && snap.exists){ const d = snap.data()||{}; Object.keys(j).forEach(k=>{ if (k!=="id") delete j[k]; }); Object.assign(j, d); } }catch(e){ console.error(e); }
      const closed = isClosed(j), reassigned = (j.technicianId||null)!==tech0 || (isField() && j.technicianId!==S.userId);
      let rec = null, keepItems = [];
      if (!sv){
        rec = Object.assign({}, r, rtMapped(r), {jobId:j.id, customerId:j.customerId||null, siteAddress:String(j.siteAddress||""), attachments:repAtts.concat(up.saved),
          status:r.tagOutcome==="none_needed" ? "no_tag" : "open", by:who, byId:S.userId, at, createdAt:at,
          history:startedBy ? [{at, by:who, byId:S.userId, startedBy:startedBy.name, startedById:startedBy.id}] : []});
        HZ_STEPS.forEach(s=>{ if (stepOk(rec[s.k])){ rec[s.by] = who; rec[s.rec] = at; } });
        const markEq = rec.equipmentId || j.equipmentId || null;
        if (markEq){ await freshEquipment(markEq, true); const e0 = equipmentById(markEq); rec.ratingMark = {equipmentId:markEq, n:Array.isArray(e0?.ratingChanges) ? e0.ratingChanges.length : 0}; }
        /* 14 days counted from finding the condition, for both hazard levels (212/01 s.13(3)(d), s.14(3)(c); round 16 C-2). */
        if (rec.status!=="no_tag") rec.writtenNoticeDueAt = new Date(ts(at)+14*DAY).toISOString();
        if (stepOk(rec.writtenNoticeSentAt)){ const due = noticeDue(rec); if (due && (badDate(due) || ts(rec.writtenNoticeSentAt) > ts(due))) rec.writtenNoticeLate = true; }
        if (leftSite) rec.leftSite = leftSite;
        if (fromRep){ rec.fromReportId = fromRep.id; rec.fromReportBy = fromRep.by||""; }
        keepItems = up.failedItems||[];
        if (up.saved.length && rtTooBig(rec)){ if (mode!=="leave"){ toast(RT_BIG+RT_KEEP, "bad"); return; } rec.attachments = repAtts.slice(); keepItems = pendingAll; }
        if (keepItems.length) rec.uploadFailedCount = keepItems.length;
        /* Owner, Dec 2026: nothing typed + a Tag front photo really in this record (uploaded) -> RT_TAG_DESC. Only here (and on
           the edit save), never in a draft. */
        if (noDescTxt(rec.description)) rec.description = hasFrontAtt(rec.attachments) ? RT_TAG_DESC : "";
        const miss = rtMissing(rec); rec.incomplete = miss.length>0; rec.missingAtSave = miss.map(m=>m.t);
        const wr = await createDocR("hazards/"+id, rec, mode==="leave", newHz.tried); newHz.tried = true;
        if (!wr.ok){ if (mode==="leave") await keepDraft(r, leave); return; }
        if (wr.existed) sv = wr.data || rec;
      }
      /* An earlier try arrived late: that record is the red tag (nothing written again); the follow-up steps below run now
         and describe the record actually stored. What this try has that the stored one hasn't (newer) is offered as an edit. */
      const late = !!sv;
      /* The stored record got RT_TAG_DESC from its Tag front photo: an empty description on this try is the same answer. */
      const rCmp = late && noDescTxt(r.description) && isTagDesc(sv.description) && hasFrontAtt(sv.attachments) ? Object.assign({}, r, {description:sv.description}) : r;
      const newer = late ? rtNewer(sv, rCmp, pendingAll, leftSite) : null;
      if (late){ rec = Object.assign({}, sv); keepItems = []; }
      const imm = rec.hazardLevel==="immediate";
      const recLeft = late ? (rec.leftSite && typeof rec.leftSite==="object" ? rec.leftSite : null) : leftSite;
      const h0 = late ? objList(rec.history)[0] : null, recStarted = late ? (h0 && h0.startedBy ? {name:h0.startedBy} : null) : startedBy, saver = late ? (rec.by||who) : who;
      const hz = Object.assign({id}, rec); { const i = S.hazards.findIndex(x=>x && x.id===id); if (i>=0) S.hazards[i] = hz; else S.hazards.push(hz); }
      finishOk();
      /* A "no red tag needed" check on a job without gas rules does not mark it (lead decision, R37). */
      if (rec.status!=="no_tag" || gasRules(j)) await markGasRecords(j, rec.status==="no_tag" ? "Check saved, but the job's gas-records mark couldn't be written. Tell your Team Leader or the owner before this job's trade is changed." : undefined);
      if (fromRep) await hzReportLink(fromRep.id, hz, j.id);
      const kept = await keepFiles(keepItems, id, j.id, at, who);
      await logEvent(j.id, "hazard", {note:(rec.status==="no_tag"?"Checked — no red tag needed: ":imm?"Immediate hazard: ":"Unsafe condition: ")+(rec.description||"(no description yet)")+(rec.incomplete?" · saved INCOMPLETE":"")+(recStarted?` · page started by ${recStarted.name}, saved by ${saver}`:""), hazardId:id});
      if (closed || reassigned) await logEvent(j.id, "hazard", {note:"Red tag recorded after the job was reassigned/closed.", hazardId:id});
      if (recLeft) await logEvent(j.id, "hazard", {note:`Had to leave the site (${LEAVE_REASONS[recLeft.reason]||"Other"}${recLeft.note?": "+recLeft.note:""}) — red tag saved INCOMPLETE${keepItems.length?` · ${keepItems.length} file(s) not in the record (kept on the phone)`:""}`, hazardId:id});
      /* Immediate hazard: an earlier "left in safe operating condition" tick no longer holds on this job and on every other open
         job for the same appliance (W4). */
      /* W5 (round 1g): the managers are told first; clearing "left safe" on other jobs (server reads) comes after. */
      if (rec.status!=="no_tag") await notify(`Red tag on ${j.refNumber}: ${rec.description||"(no description yet)"}${mainGasOff(rec)?" · MAIN GAS OFF":""}${closed||reassigned?" (recorded after the job was reassigned/closed)":""}`, {toRole:"managers", jobId:j.id, level:isImmediate(rec)||mainGasOff(rec)?"immediate":"safety"});
      if (imm && rec.status==="open") await clearLeftSafeImm(j.id, rec.equipmentId||null, j, "immediate hazard red tag");
      /* W2: a late "had to leave" try: the managers are told this person had to leave, and why (also when the stored record
         from the earlier try has no "had to leave"). */
      const lateLeave = late && mode==="leave" && !recLeft ? {reason:leave.reason, note:leave.note, by:who} : null;
      if (rec.incomplete) await rtIncompleteNotify(hz, j.id, !late ? leave : recLeft ? {reason:recLeft.reason, note:recLeft.note} : lateLeave);
      closeOverlay();
      if (newer){ render(); await rtLateEdit(j, hz, newer, {at, who, r, leftSite, leaveMode:mode==="leave", leaveTold:!!rec.incomplete && !!(recLeft || lateLeave)}); return; }
      toast((late ? LATE_SAME+" " : "")+(recLeft ? "Saved as INCOMPLETE. Stay safe — complete it later." : rec.incomplete ? "Red tag saved as INCOMPLETE. It stays flagged until completed." : rec.status==="no_tag" ? "Saved: no red tag needed." : "Red tag saved.")+kept, late?"bad":undefined);
      render(); return;
    }
    /* Editing: re-read the record; write only what this person changed since the page was opened. */
    if (!(await freshHazard(h))){ if (mode==="leave") await keepDraft(r, leave); return; }
    const next = Object.assign({}, r, rtMapped(r));
    const userKeys = KEYS.filter(k=> !sameVal(open[k], next[k]));
    let wkeys = userKeys.slice();
    /* An older record that is being changed is saved in the new format: its converted values go with it. */
    if (!isV2(h) && userKeys.length) KEYS.forEach(k=>{ if (!wkeys.includes(k) && canonJ(open[k])!==raw0[k]) wkeys.push(k); });
    wkeys = wkeys.filter(k=> !sameVal(h[k], next[k]));
    /* RT4 (W3): a description that is "no real text" on both sides (empty or RT_TAG_DESC — an automatic "photo decides"
       change by another save) is not a clash: the text this person typed is never wiped by an automatic change. */
    const desc0 = (()=>{ try{ return JSON.parse(raw0.description); }catch(e){ return null; } })();
    const clash = wkeys.filter(k=> canonJ(h[k])!==raw0[k] && !(k==="description" && noDescTxt(h.description) && noDescTxt(desc0)));
    if (clash.length){
      /* Show the newer values for those fields; other changes on the page stay. Saving again writes what is then shown. */
      const ks = rtGroupKeys(clash);
      KEYS.forEach(k=>{ raw0[k] = canonJ(h[k]); });
      fill(rtFormState(h), ks);
      const o2 = snapOpen(); ks.forEach(k=>{ open[k] = o2[k]; });
      showEdit();
      const names = [...new Set(clash.map(k=>RT_FIELD_NAMES[k]||k))].join(", ");
      toast(`Someone else changed ${names} while you were editing. Check and save again.`, "bad");
      if (mode==="leave") await keepDraft(r, leave);
      return;
    }
    const patch = {}, changes = {};
    wkeys.forEach(k=>{ patch[k] = next[k]; changes[k] = {from:h[k]??null, to:next[k]??null}; });
    /* R38: the hazard level of a recorded red tag only goes up (not immediate → immediate, open tag, G2/G1). Anything else
       is never written. The appliance stays locked. */
    if (lockCore && Object.hasOwn(patch, "hazardLevel") && !(patch.hazardLevel==="immediate" && h.hazardLevel==="not_immediate" && tagOpen(h))){ delete patch.hazardLevel; delete changes.hazardLevel; }
    if (lockCore && Object.hasOwn(patch, "equipmentId")){ delete patch.equipmentId; delete changes.equipmentId; }
    const upgrade = lockCore && patch.hazardLevel==="immediate";
    if (upgrade && !rtGate(safetyLicOk(u), rtLicMsg(u))) return;
    const mainOffBefore = mainGasOff(h);
    HZ_STEPS.forEach(s=>{ if (Object.hasOwn(patch, s.k) && stepOk(patch[s.k])){ patch[s.by] = who; patch[s.rec] = at; } });
    const after0 = Object.assign({}, h, patch);
    if (Object.hasOwn(patch, "distributorNotifiedAt") && stepOk(patch.distributorNotifiedAt) && !isImmediate(after0) && !h.writtenNoticeDue) patch.writtenNoticeDue = new Date(ts(patch.distributorNotifiedAt)+14*DAY).toISOString();
    if (Object.hasOwn(patch, "writtenNoticeSentAt") && stepOk(patch.writtenNoticeSentAt)){ const due = noticeDue(Object.assign({}, h, patch)); patch.writtenNoticeLate = !!(due && (badDate(due) || ts(patch.writtenNoticeSentAt) > ts(due))); }
    /* "No red tag needed" changed to a red tag: the same as recording a new red tag (G2+, notice due, rating mark, managers told). */
    const reopen = h.status==="no_tag" && Object.hasOwn(patch, "tagOutcome") && !!OUTCOMES[patch.tagOutcome] && patch.tagOutcome!=="none_needed";
    if (reopen){
      if (!rtGate(safetyLicOk(u), rtLicMsg(u))) return;
      patch.status = "open";
      patch.writtenNoticeDueAt = new Date(ts(at)+14*DAY).toISOString();
      const markEq = after0.equipmentId || jobById(h.jobId)?.equipmentId || null;
      if (markEq){ await freshEquipment(markEq, true); const e0 = equipmentById(markEq); patch.ratingMark = {equipmentId:markEq, n:Array.isArray(e0?.ratingChanges) ? e0.ratingChanges.length : 0}; }
    }
    /* RT3 (W3): an item whose attachment id is already in the record (an earlier try arrived late) is not added again — two
       attachments with one id would share the label / remove controls. */
    const haveIds = new Set(objList(h.attachments).map(a=> a && a.id).filter(Boolean));
    const pendingNew = pendingAll.filter(it=> !(it._att?.id && haveIds.has(it._att.id)));
    /* RT4: a skipped item whose label / note differs from the stored attachment is NOT applied (the stored one may have been
       corrected by someone else since; a phone copy never overwrites it): the person is told to check it in the saved list. */
    const dupDiff = pendingAll.filter(it=> it._att?.id && haveIds.has(it._att.id)).filter(it=>{ const a = objList(h.attachments).find(a=> a && a.id===it._att.id);
      return a && !a.removed && (String(a.label||"")!==String(it.label||"") || String(a.note||"").trim()!==String(it.note||"").trim()); });
    if (dupDiff.length) toast(`${dupDiff.length} file(s) were already in the record, with another label or note — the record keeps its own. Check the labels in the saved attachments and change them there if needed.`, "bad");
    const up = await saveAttachments(pendingNew);
    if (up.failed && mode!=="leave"){ toast(`${up.failed} file(s) couldn't be uploaded.${RT_KEEP} Remove them or try again.`, "bad"); return; }
    let keepItems = up.failedItems||[];
    const all = objList(h.attachments).map(a=>Object.assign({}, a)); let attChanged = 0;
    all.forEach(a=>{
      const e = attEd[a.id]; if (!e || a.removed) return;
      if (e.remove){ Object.assign(a, {removed:true, removedAt:at, removedBy:who, removedById:S.userId}); attChanged++; return; }
      const lbl = e.label || a.label || "", nt = String(e.note ?? a.note ?? "").trim();
      if (lbl!==(a.label||"") || nt!==(a.note||"")){
        a.history = objList(a.history).concat([{label:a.label||"", note:a.note||"", at:a.editedAt||a.at, by:a.editedBy||a.by, replacedAt:at, replacedBy:who}]);
        Object.assign(a, {label:lbl, note:nt, editedAt:at, editedBy:who}); attChanged++;
      }
    });
    let added = up.saved;
    if (added.length || attChanged) patch.attachments = all.concat(added);
    if (added.length && rtTooBig(Object.assign({}, h, patch))){
      if (mode!=="leave"){ toast(RT_BIG+RT_KEEP, "bad"); return; }
      added = []; keepItems = pendingNew; if (attChanged) patch.attachments = all; else delete patch.attachments;
    }
    /* "The photo decides" (owner, Dec 2026), on every edit save of any record: with no real description typed, RT_TAG_DESC is
       there exactly when a Tag front photo is in the record's current attachments after this save — added if there is one,
       removed if it was removed or relabelled. A stored value that already follows the rule is not written again ("Nothing
       was changed" stays). The change is marked as automatic in the history (auto), not as typed by this person.
       RT4 (W1, ROADMAP "History wording"): when this person deleted a real typed description, the history and the timeline
       name THEM as deleting it (a normal change); if the app then adds RT_TAG_DESC, that is a second, separate "set
       automatically" note (descAuto). "Removed automatically" is used only when the stored text was RT_TAG_DESC. */
    let descAuto = null;
    { const after = Object.assign({}, h, patch), typed = String(after.description||"").trim();
      if (!typed || isTagDesc(typed)){
        const want = hasFrontAtt(after.attachments) ? RT_TAG_DESC : "";
        if (!noDescTxt(h.description)){
          patch.description = want; changes.description = {from:h.description??null, to:""};
          if (want) descAuto = {from:"", to:want, auto:true};
        }
        else if (String(h.description||"").trim()===want){ delete patch.description; delete changes.description; }
        else { patch.description = want; changes.description = {from:h.description??null, to:want, auto:true}; }
      } }
    if (leftSite) patch.leftSite = leftSite;
    /* R38: the same as recording an immediate hazard — written notice due 14 days after the red tag (kept if already set);
       who raised it and when is kept on the record and in its history. */
    if (upgrade){
      if (!h.writtenNoticeDueAt && Number.isFinite(ts(hazardAt(h)))) patch.writtenNoticeDueAt = new Date(ts(hazardAt(h))+14*DAY).toISOString();
      /* The written notice was already sent: "late" is worked out again against the due date now in force. */
      { const ws = Object.hasOwn(patch, "writtenNoticeSentAt") ? patch.writtenNoticeSentAt : h.writtenNoticeSentAt;
        if (stepOk(ws)){ const due = noticeDue(Object.assign({}, h, patch)); patch.writtenNoticeLate = !!(due && (badDate(due) || ts(ws) > ts(due))); } }
      patch.upgradedToImmediate = {at, by:who, byId:S.userId||null};
    }
    if (!Object.keys(patch).length && !keepItems.length){ finishOk(); closeOverlay(); toast("Nothing was changed."); return; }
    const hist = {at, by:who, byId:S.userId, changes, attAdded:added.length, attChanged, leftSite:!!leftSite};
    if (descAuto) hist.descAuto = descAuto;
    if (upgrade) hist.note = "UPGRADED TO IMMEDIATE HAZARD (was: no immediate hazard)";
    if (startedBy){ hist.startedBy = startedBy.name; hist.startedById = startedBy.id; }
    patch.history = objList(h.history).concat([hist]);
    const missOld = rtMissing(h).map(missSig), wasInc = missOld.length>0;
    const miss = rtMissing(Object.assign({}, h, patch)); patch.incomplete = miss.length>0; patch.missingAtSave = miss.map(m=>m.t);
    if (!(await writeDoc("hazards/"+h.id, patch, true, mode==="leave"))){ if (mode==="leave") await keepDraft(r, leave); return; }
    Object.assign(h, patch);
    if (upgrade) upDone = true;
    finishOk();
    const logId = (h.jobId && jobById(h.jobId)) ? h.jobId : (j?.id || null);
    const kept = await keepFiles(keepItems, h.id, logId, at, who);
    const what = Object.keys(changes).map(k=> changes[k]?.auto===true ? rtAutoTxt(changes[k]) : RT_FIELD_NAMES[k]||k).concat(descAuto ? [rtAutoTxt(descAuto)] : []);
    if (logId) await logEvent(logId, "hazard", {note:`Red tag details changed by ${who}${what.length?": "+what.join(", "):""}${added.length?` · ${added.length} attachment(s) added`:""}${attChanged?` · ${attChanged} attachment(s) edited/removed (kept in history)`:""}${leftSite?" · had to leave the site":""}${startedBy?` · page started by ${startedBy.name}`:""} · ${miss.length?"still INCOMPLETE":"complete"}`, hazardId:h.id});
    if (reopen){
      const jj = h.jobId ? jobById(h.jobId) : null;
      if (jj){ try{ const snap = await db.doc("jobs/"+jj.id).get(); if (snap && snap.exists){ const d = snap.data()||{}; Object.keys(jj).forEach(k=>{ if (k!=="id") delete jj[k]; }); Object.assign(jj, d); } }catch(e){ console.error(e); } }
      /* Now a real red tag: the job gets the gas records mark (a "no red tag needed" check on a non-gas job did not set it). */
      if (jj) await markGasRecords(jj);
      await notify(`Red tag on ${noticeWhere(h)}: ${h.description||"(no description yet)"}${mainGasOff(h)?" · MAIN GAS OFF":""} (changed from “no red tag needed”)`, Object.assign({toRole:"managers", level:isImmediate(h)||mainGasOff(h)?"immediate":"safety"}, logId?{jobId:logId}:{}));
      if (isImmediate(h)) await clearLeftSafeImm(h.jobId||j?.id||null, h.equipmentId||null, j, "immediate hazard red tag");
      if (logId) await logEvent(logId, "hazard", {note:`“No red tag needed” changed to a red tag by ${who}: ${h.description||"(no description yet)"}`, hazardId:h.id});
    }
    /* R38: raised to immediate — the same steps as recording an immediate hazard: an earlier "left in safe operating
       condition" no longer holds on the tag's (open) job, on the job this page was opened from, and on every other open job
       for the same appliance (each job re-read first); the managers are told. */
    if (upgrade){
      const jj = h.jobId ? jobById(h.jobId) : null;
      await notify(`Red tag on ${noticeWhere(h)}: UPGRADED TO IMMEDIATE HAZARD by ${who} — ${h.description||"(no description yet)"}${mainGasOff(h)?" · MAIN GAS OFF":""}`, Object.assign({toRole:"managers", level:"immediate"}, logId?{jobId:logId}:{}));
      await clearLeftSafeImm(h.jobId||null, h.equipmentId||null, j, "red tag upgraded to immediate hazard");
      if (logId) await logEvent(logId, "hazard", {note:`Red tag UPGRADED TO IMMEDIATE HAZARD by ${who} (was: no immediate hazard): ${h.description||"(no description yet)"}`, hazardId:h.id});
      await auditAdd({type:"redtag_upgraded", jobId:logId||null, what:`Red tag on ${noticeWhere(h)} upgraded to immediate hazard by ${who}.`});
    }
    /* W1: a main gas shut-off added after the red tag was recorded — the managers get the same MAIN GAS OFF notice as on create. */
    if (!mainOffBefore && mainGasOff(h) && !reopen && !upgrade){
      const jj = h.jobId ? jobById(h.jobId) : null;
      await notify(`Red tag on ${noticeWhere(h)}: ${h.description||"(no description yet)"} · MAIN GAS OFF (shut-off added by ${who})`, Object.assign({toRole:"managers", level:"immediate"}, logId?{jobId:logId}:{}));
    }
    /* Incomplete: tell the managers on the first incomplete save, on "had to leave", or when what is missing changed. */
    if (miss.length && (!wasInc || (leftSite && !draft?.leaveTold) || canonJ(missOld)!==canonJ(miss.map(missSig)))) await rtIncompleteNotify(h, logId, leave ? Object.assign({by:who}, leave) : null);
    else if (wasInc && !miss.length) await notify(`Red tag now complete: ${h.equipmentId?equipmentLabel(equipmentById(h.equipmentId)):"no appliance linked"}${h.jobId&&jobById(h.jobId)?" on "+jobById(h.jobId).refNumber:" ("+noticeWhere(h)+")"}.`, logId?{toRole:"managers", jobId:logId, level:"safety"}:{toRole:"managers", level:"safety"});
    /* "Had to leave" with nothing missing: the managers are still told that the technician had to leave, and why. */
    if (mode==="leave" && !miss.length && !draft?.leaveTold) await notify(`${who||"The technician"} had to leave the site (${LEAVE_REASONS[leave.reason]||"Other"}${leave.note?": "+leave.note:""}). Red tag saved (${noticeWhere(h)}).`, logId?{toRole:"managers", jobId:logId, level:"safety"}:{toRole:"managers", level:"safety"});
    closeOverlay(); toast((miss.length ? "Saved. Still INCOMPLETE — "+missingText(h)+"." : "Saved. The red tag is complete.")+kept); render();
  };
  const okB = $("[data-ok]", b), incB = $("[data-inc]", b), backB = $("[data-back]", b), leaveB = $("[data-leave]", b);
  /* The person is checked inside save (requireMe), so a failed check can keep the page on this phone or show the picker here. */
  okB.addEventListener("click", withBusy([okB, incB, backB, leaveB], ()=>save("ok"), {noUser:true}));
  incB.addEventListener("click", withBusy([incB, okB, backB, leaveB], ()=>save("incomplete"), {noUser:true}));
  leaveB.addEventListener("click", withBusy([leaveB, okB, incB], async ()=>{ if (lvlMissing()){ askLvl(); return; } const lv = await leaveBox(); if (!lv) return; await save("leave", lv); }, {noUser:true}));
  /* W2: a late "had to leave" try — the newer data is written at once as an edit (kept on this phone if that fails). */
  if (editing && draft?.autoLeave) setTimeout(()=>{ withBusy([leaveB, okB, incB], ()=>save("leave", draft.autoLeave), {noUser:true})(); }, 0);
  /* W5: the late "Immediate hazard" upgrade — saved at once (stored values + the higher level), then the other newer changes
     are opened. If it isn't saved, the full phone copy is opened with a clear message (IMMEDIATE not recorded yet). */
  if (editing && draft?.autoUp){
    if (canUpLevel) b.level.value = "immediate";
    setTimeout(()=>{ withBusy([okB, incB, leaveB], async ()=>{
      const A = draft.autoUp, F = A.full;
      if (canUpLevel) await save("autoup");
      const ok = isImmediate(h), kp = F.kept ? "kept on this phone" : "NOT kept on this phone (storage full or blocked) — don't close this page";
      const already = ok && !upDone ? `Already upgraded to IMMEDIATE by ${h.upgradedToImmediate?.by || "someone else"} — nothing was changed.` : "";
      if (ok && !A.rest){ if (F.key) lsRemove(F.key); if (already) toast(already); return; }
      ov._keep = false; stopBars(); closeOverlay();
      const m = ok ? (already || "IMMEDIATE HAZARD recorded (upgrade) — the managers were told.")+" Your other newer changes are below: check them and press Save."
        : !tagOpen(h) ? `This red tag was closed — the IMMEDIATE answer is ${kp}; ask your Team Leader or the owner.`
        : `IMMEDIATE not recorded yet — ${kp}. Press Save to record it (upgrade to Immediate hazard), or call your Team Leader or the owner.`;
      redTagPage(jobById(h.jobId) || j, h, Object.assign({}, F, {lateMsg:m+" "+(F.lateMsg||"")}));
      toast(m, ok?undefined:"bad");
    }, {noUser:true})(); }, 0);
  }
}
/* W4: an immediate hazard red tag (new, "no red tag needed" changed to an immediate red tag, or R38 upgrade): an earlier
   "left in safe operating condition" no longer holds on the tag's job, on extraJob (the job the page was opened from) and on
   every other open (not completed) job for the same appliance. Each job is re-read from the server first; a job that can't be
   re-read is skipped (never written from the copy on this phone) and ALWAYS named in the toast (round 1h W3: the copy on
   this phone may be out of date, so it is not trusted to say "no tick"). Each cleared job gets a timeline entry. The callers tell the managers about the red tag BEFORE this step. */
const LEFTSAFE_READ_MS = 8000;
async function clearLeftSafeImm(tagJobId, eqId, extraJob, why){
  const tagRef = jobById(tagJobId)?.refNumber || "another job";
  const ids = [...new Set([tagJobId, extraJob && extraJob.id!==tagJobId && eqId && extraJob.equipmentId===eqId ? extraJob.id : null,
    ...(eqId ? S.jobs.filter(x=> x && x.equipmentId===eqId && !isClosed(x)).map(x=>x.id) : [])].filter(Boolean))];
  const failed = []; let cleared = 0;
  /* W5 (round 1g): the jobs are read at the same time, each with an 8-second limit (the person is waiting). */
  const jobsX = ids.map(jid=> jobById(jid) || (extraJob && extraJob.id===jid ? extraJob : null));
  const reads = await Promise.all(ids.map((jid, i)=> !jobsX[i] ? null : withTimeout(Promise.resolve(db.doc("jobs/"+jid).get()), LEFTSAFE_READ_MS)
    .then(snap=> !snap || (snap.metadata && snap.metadata.fromCache) ? {d:null} : !snap.exists ? {gone:true} : {d:snap.data()||{}})
    .catch(e=>{ console.error(e); return {d:null}; })));
  for (let i = 0; i < ids.length; i++){
    const jid = ids[i], x = jobsX[i], rd = reads[i]; if (!x || !rd || rd.gone) continue;
    const d = rd.d;
    /* Couldn't be read (failed / timed out / cache only): never written from the copy on this phone, and always named in the
       toast — whatever that copy shows (it may be out of date). */
    if (!d){ failed.push(x.refNumber||jid); continue; }
    Object.keys(x).forEach(k=>{ if (k!=="id") delete x[k]; }); Object.assign(x, d);
    if (x.id!==tagJobId && x.equipmentId!==eqId) continue;
    if (isClosed(x) || !x.readings?.leftSafe) continue;
    const rr = Object.assign({}, x.readings); delete rr.leftSafe;
    if (await writeDoc("jobs/"+x.id, {readings:rr}, true, true)){ x.readings = rr; cleared++; await logEvent(x.id, "readings", {note:`“Left in safe operating condition” cleared — ${why}${x.id!==tagJobId?" (same appliance, red tag on "+tagRef+")":""}`}); }
    else failed.push(x.refNumber||jid);
  }
  if (failed.length) toast(`“Left in safe operating condition” couldn't be checked or cleared on ${failed.join(", ")} (the appliance has an immediate hazard red tag). Open ${failed.length>1?"those jobs":"that job"}, check Readings and untick it if it is ticked.`, "bad");
  return {cleared, failed};
}
/* "Correct a wrong shut-off entry" (like crossing it out on paper): a main gas shut-off entered by mistake is marked as
   entered in error, with a required reason. The old entry stays in the record (shutoffErrors) and in the history (grey). */
function shutoffFixForm(h, audit, tagName){
  const kinds = mainKinds(h.shutoff);
  const lbl = k=> k==="meter" ? "Main gas shut off at the meter / main valve" : "Gas utility confirmed the gas is off";
  const b = el(`<form data-online>${modalHead("Correct a wrong shut-off entry", tagName)}
    <div class="hint">Only for a shut-off entered by mistake. It is kept in the history (crossed out) with your name and reason. To record turning the gas back on, use “Record main gas restored” instead.</div>
    <div class="stack tight mt">${kinds.map(k=>`<label class="check"><input type="radio" name="kind" value="${k}" ${kinds.length===1?"checked":""}><span>${esc(lbl(k))}</span></label>`).join("")}</div>
    <div class="field mt"><label>Why is this entry wrong? *</label><textarea name="reason"></textarea></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn danger solid" data-online>Mark as entered in error</button></div></form>`);
  showModal(b);
  onSubmit(b, async ()=>{
    const kind = b.querySelector("input[name=kind]:checked")?.value; if (!kind){ toast("Choose which entry is wrong.", "bad"); return; }
    const reason = b.reason.value.trim(); if (!reason){ fieldErr(b.reason, "Write why the entry is wrong."); return; }
    if (!(await freshHazard(h))) return;
    if (!rtGate(rtCanEdit(h), "Only the person who recorded this red tag, the job's named supervisor, a Team Leader or an owner can correct it.")) return;
    if (!mainKinds(h.shutoff).includes(kind)){ toast("This entry was already changed on another device. Close this form and check the red tag.", "bad"); render(); return; }
    const at = now(), who = me()?.name||"", so0 = Object.assign({}, h.shutoff||{});
    const so1 = Object.assign({}, so0, {[kind]:false}); if (kind==="utility") so1.utilityAt = null;
    const patch = {shutoff:so1, shutoffErrors:objList(h.shutoffErrors).concat([{kind, at, by:who, byId:S.userId, reason, was:kind==="meter" ? {at:so0.at||null} : {at:so0.utilityAt||null, who:so0.utilityWho||"", ref:so0.utilityRef||""}}])};
    /* The step time came only from this entry (not from "Record" or another shut-off): it is taken back too. */
    const m0 = rtMapped({shutoff:so0}), m1 = rtMapped({shutoff:so1});
    if (stepOk(h.gasShutOffAt) && h.gasShutOffAt===m0.gasShutOffAt && m1.gasShutOffAt!==m0.gasShutOffAt){ patch.gasShutOffAt = m1.gasShutOffAt; if (!m1.gasShutOff) patch.gasShutOff = false; }
    const changes = {shutoff:{from:so0, to:so1}}; if (Object.hasOwn(patch, "gasShutOffAt")) changes.gasShutOffAt = {from:h.gasShutOffAt, to:patch.gasShutOffAt};
    patch.history = objList(h.history).concat([{at, by:who, byId:S.userId, note:`${lbl(kind)} — marked as entered in error. Reason: ${reason}`, changes}]);
    if (isV2(h)){ const miss = rtMissing(Object.assign({}, h, patch)); patch.incomplete = miss.length>0; patch.missingAtSave = miss.map(m=>m.t); }
    if (!(await writeDoc("hazards/"+h.id, patch, true))) return;
    Object.assign(h, patch);
    await audit(`${lbl(kind)} marked as entered in error by ${who}. Reason: ${reason}`, `Red tag on ${tagName}: “${lbl(kind)}” was marked as entered in error by ${who} (${reason}).${mainGasOff(h)?"":" MAIN GAS OFF cleared."}`);
    closeOverlay(); toast("Corrected. The wrong entry is kept in the history."); render();
  }, {redTag:true});
}
/* Restoring the main gas is its own recorded step (who, when, what was checked, optional photo), per shut-off:
   at the meter by the technician, or by the gas utility. Until recorded, MAIN GAS OFF stays on. No code rule is checked here. */
function restoreForm(h, kind, audit, tagName){
  const meter = kind==="meter";
  const b = el(`<form data-online>${modalHead(meter?"Main gas restored at the meter":"Gas restored by the gas utility", tagName)}
    <div class="hint">Record what happened. This clears the MAIN GAS OFF warning for this shut-off.</div>
    <div class="grid g2 mt">
      <div class="field"><label>${meter?"Restored by *":"Who at the utility (if known)"}</label><input name="who" value="${meter?esc(me()?.name||""):""}"></div>
      <div class="field"><label>When *</label><input type="datetime-local" name="when"></div>
      ${meter?"":`<div class="field"><label>Reference / ticket # (optional)</label><input name="ref"></div>`}
      <div class="field" style="grid-column:1/-1"><label>What was checked${meter?" *":" (optional)"}</label><textarea name="checked"></textarea></div>
    </div>
    <div class="field mt" data-bar><label>Photo or other attachment (optional)</label></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online>Save</button></div></form>`);
  const bar = addBar({textarea:b.checked}); $("[data-bar]", b).appendChild(bar.node);
  addNowBtns(b);
  const ov = showModal(b); ov._keep = true;
  onSubmit(b, async ()=>{
    const who = b.who.value.trim(); if (meter && !who){ fieldErr(b.who, "Enter who restored the gas."); return; }
    const d = stepTime(b.when, h, "Gas restored"); if (!d) return;
    const checked = b.checked.value.trim(); if (meter && !checked){ fieldErr(b.checked, "Write what was checked."); return; }
    if (!rtGate(can.redTag(), rtRoleMsg("Your role can't record this."))) return;
    if (!(await freshHazard(h))) return;
    if (!mainOffKinds(h).includes(kind)){ toast("This restore was already recorded on another device. Close this form and check the red tag.", "bad"); render(); return; }
    const up = await saveAttachments(bar.pending());
    if (up.failed){ toast(`${up.failed} file(s) couldn't be uploaded.${RT_KEEP}`, "bad"); return; }
    const rec = {at:d.toISOString(), who, ref:meter?"":b.ref.value.trim(), checked, by:me()?.name||"", byId:S.userId, recordedAt:now()};
    if (up.saved.length) rec.attachments = up.saved;
    const what = meter ? `Main gas restored at the meter by ${who}` : `Gas restored by the gas utility${who?" ("+who+")":""}${rec.ref?" · ref "+rec.ref:""}`;
    const patch = {restored:Object.assign({}, h.restored||{}, {[kind]:rec}), history:objList(h.history).concat([{at:rec.recordedAt, by:rec.by, byId:S.userId, note:what+" — "+fmtDate(rec.at)}])};
    if (up.saved.length && rtTooBig(Object.assign({}, h, patch))){ toast(RT_BIG+RT_KEEP, "bad"); return; }
    if (!(await writeDoc("hazards/"+h.id, patch, true))) return;
    Object.assign(h, patch); ov._keep = false;
    await audit(`${what} — ${fmtDate(rec.at)}${checked?" · checked: "+checked:""}`, `${tagName}: ${what.toLowerCase()} (${fmtDate(rec.at)}).${mainGasOff(h)?"":" MAIN GAS OFF cleared."}`);
    closeOverlay(); toast(mainGasOff(h) ? "Recorded. Another shut-off still needs its restore recorded." : "Recorded. MAIN GAS OFF is cleared."); render();
  }, {redTag:true});
}
/* History of a red tag record: earlier values (grey) with who/when, plus removed / earlier attachments. */
function rtHistoryCount(h){ return objList(h.history).length + objList(h.attachments).filter(a=>a.removed || objList(a.history).length).length; }
function rtHistoryEl(h){
  const w = el(`<div class="stack tight"></div>`);
  objList(h.history).slice().reverse().forEach(e=>{
    const ch = e.changes && typeof e.changes==="object" ? Object.entries(e.changes) : [];
    w.appendChild(el(`<div class="note old"><div class="meta">${esc(e.by||"")} · ${esc(fmtDate(e.at))}</div>${e.note?`<div>${esc(e.note)}</div>`:""}${ch.map(([k,v])=>`<div><b>${esc(RT_FIELD_NAMES[k]||k)}:</b> <span class="struck">${esc(shortVal(v?.from))}</span> → ${esc(shortVal(v?.to))}${v?.auto===true?` <i>(${esc(rtAutoTxt(v))})</i>`:""}</div>`).join("")}${e.descAuto && typeof e.descAuto==="object"?`<div><b>${esc(RT_FIELD_NAMES.description||"description")}:</b> <span class="struck">${esc(shortVal(e.descAuto.from))}</span> → ${esc(shortVal(e.descAuto.to))} <i>(${esc(rtAutoTxt(e.descAuto))})</i></div>`:""}${Number(e.attAdded)>0?`<div>${Number(e.attAdded)} attachment(s) added</div>`:""}${Number(e.attChanged)>0?`<div>${Number(e.attChanged)} attachment(s) edited or removed</div>`:""}${e.leftSite?`<div>Saved with “I had to leave the site”</div>`:""}${e.startedBy?`<div>Page started by ${esc(e.startedBy)}, saved by ${esc(e.by||"?")}</div>`:""}</div>`));
  });
  const ah = tagView(h).photos ? attHistoryEl(h.attachments) : null; if (ah) w.appendChild(ah); /* privacy P1: tag photos */
  return w;
}
