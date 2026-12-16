/* ---- safety / red tag ---- */
/* Re-read red tags before a status change, so a tag added or removed on another device is counted. */
/* After replacing S.hazards the screen is redrawn (cards must not point at old objects) — unless something is being typed,
   then only the "New data loaded" hint is shown. opts.noRender: the caller redraws itself. opts.quiet: no error toast. */
async function freshHazards(opts){
  opts = opts||{};
  try{
    const snap = await db.collection("hazards").get();
    S.hazards = snap.docs.filter(d=>SAFE_ID.test(String(d.id))).map(d=>Object.assign({id:d.id}, d.data()));
  }catch(e){ console.error(e); if (!opts.quiet) toast("Couldn't check the latest red tags. Try again.", "bad"); return false; }
  if (!opts.noRender){
    if (hasDraft($("#main"))){ renderSide(); renderTabbar(); showRefreshHint(); }
    else render();
  }
  return true;
}
/* Re-read one red tag in place. null (with a toast) if it can't be read. */
async function freshHazard(h){
  let snap;
  try{ snap = await db.doc("hazards/"+h.id).get(); }
  catch(e){ console.error(e); toast("Couldn't check the latest version of this red tag. Try again.", "bad"); return null; }
  if (!snap || !snap.exists){ toast("This red tag no longer exists.", "bad"); return null; }
  const data = snap.data() || {};
  Object.keys(h).forEach(k=>{ if (k!=="id") delete h[k]; });
  Object.assign(h, data);
  return h;
}
/* "Now" button next to each date-and-time field: the current time is filled in only when it is pressed — never automatically.
   The time stays editable. */
function addNowBtns(root){
  $$("input[type=datetime-local]", root).forEach(inp=>{
    if (inp.dataset.nowb) return; inp.dataset.nowb = "1";
    const w = el(`<div class="row" style="gap:6px"></div>`), btn = el(`<button type="button" class="btn sm" data-now>Now</button>`);
    inp.parentNode.insertBefore(w, inp); inp.style.flex = "1"; inp.style.minWidth = "0"; w.append(inp, btn);
    btn.addEventListener("click", ()=>{ inp.value = toLocalInput(now()); inp.dispatchEvent(new Event("input", {bubbles:true})); inp.dispatchEvent(new Event("change", {bubbles:true})); });
  });
}
/* A red tag record must stay under the database size limit (about 1 MB). Photos stored inline (no file service) count fully.
   Checked only when a save adds attachments, so text changes on a large record are never blocked. */
const RT_MAX_BYTES = 800*1024;
const RT_BIG = "Too many photos stored on this tag without the file service — remove some or add them in a later save.";
const rtTooBig = rec=>{ try{ return JSON.stringify(rec).length > RT_MAX_BYTES; }catch(e){ return false; } };
/* ---- red tag kept on this phone: "I had to leave the site" when the save couldn't reach the server, or files that
   couldn't be uploaded. Offered again as "Send saved red tag" on the job / red tag. ---- */
const RT_DRAFT = "sr_rtdraft_";
const RT_DRAFT_MAX = 700*1024;
/* Drafts made in the other mode are skipped (a real draft is never sent into example data, and example drafts never reach
   real data). Drafts saved before round 14c have no mode: treated as live. any=true: every draft. */
const draftModeOk = d=> (d.mode==="preview") === (mode==="preview");
function rtDrafts(pred, any, prefix){
  const out = [], pre = prefix || RT_DRAFT;
  try{
    for (let i=0; i<localStorage.length; i++){
      const k = localStorage.key(i); if (!k || !k.startsWith(pre)) continue;
      let d = null; try{ d = JSON.parse(localStorage.getItem(k)); }catch(e){}
      if (d && typeof d==="object" && (any || draftModeOk(d)) && pred(d)) out.push(Object.assign(d, {key:k}));
    }
  }catch(e){}
  return out.sort((a,b)=>ts(a.at)-ts(b.at));
}
/* Round 17b (W-2): hazard reports (G3) that couldn't be sent are kept on this phone too, under their own prefix (same mode tag
   and size limits as red tag drafts). Offered to the reporter as "Send saved hazard report" on the job and on Home. */
const HZ_DRAFT = "sr_hzdraft_";
const hzDrafts = pred=> rtDrafts(pred, false, HZ_DRAFT);
/* C1 (round 18c): a red tag or hazard report draft saved on THIS phone for the job. */
const jobGasDraft = j=> !!j && !!j.id && (rtDrafts(d=>d.jobId===j.id).length>0 || hzDrafts(d=>d.jobId===j.id).length>0);
/* C1: store j.gasRecords once the first red tag / hazard report / gas cancel statement is written for the job (keeps the gas
   rules on — gasRules). A failed write is not fatal: the red tag / report itself also keeps them on.
   failMsg: the toast when the mark can't be written (each caller says what still protects the job). */
async function markGasRecords(j, failMsg){
  if (!j || !j.id || j.gasRecords===true) return;
  if (await writeDoc("jobs/"+j.id, {gasRecords:true}, true, true)) j.gasRecords = true;
  else toast(failMsg || "Saved, but the job's gas-records mark couldn't be written. The red tag / report still keeps the gas rules on.", "bad");
}
/* Re-read all hazard reports (before a trade change). false (with a toast) if they can't be read. */
async function freshHzReports(){
  try{ const snap = await db.collection("hzreports").get(); S.hzreports = snap.docs.filter(d=>SAFE_ID.test(String(d.id))).map(d=>Object.assign({id:d.id}, d.data())); return true; }
  catch(e){ console.error(e); toast("Couldn't check the latest hazard reports. Try again — nothing was saved.", "bad"); return false; }
}
/* Review R39c S-d: re-read only THIS job's hazard reports (a query by jobId) — for the cancel checks. The rest of S.hzreports is
   kept as loaded. A database without queries (the in-memory preview) reads the collection and keeps only this job's reports
   from it (the others are not replaced). false (with a toast) = couldn't read. */
async function jobHzReportsFresh(j){
  if (!j || !j.id) return true;
  try{
    const col = db.collection("hzreports"), q = typeof col.where==="function" ? col.where("jobId","==",j.id) : col;
    const snap = await q.get();
    const mine = (snap.docs||[]).filter(d=>SAFE_ID.test(String(d.id))).map(d=>Object.assign({id:d.id}, d.data())).filter(r=>r && r.jobId===j.id);
    S.hzreports = objList(S.hzreports).filter(r=>r.jobId!==j.id).concat(mine);
    return true;
  }catch(e){ console.error(e); toast("Couldn't check the latest hazard reports for this job. Try again — nothing was saved.", "bad"); return false; }
}
/* Waiting Add-bar items as data URLs small enough to keep on the phone. {list, dropped} */
async function draftItems(items){
  const list = []; let dropped = 0;
  /* W4: the attachment id given at the first upload try is kept, so a stored record can be matched to the item by id. */
  const aid = it=> SAFE_ID.test(String(it._att?.id||"")) ? {attId:String(it._att.id)} : {};
  /* RT3 (W2): a file already uploaded to the file service keeps its upload result (the same URL / asset id a record stores),
     so "Send saved red tag" links it instead of uploading it again (no orphan file with the customer's name on it). Only a
     file-service URL is kept: a photo stored inline (data URL, no file service) has no server file to reuse. */
  const upd = it=>{ const u = it._up && (it._up.file||null)===(it.file||null) ? it._up.up : null; const url = u ? assetUrl(u.url) : "";
    return url ? {up:{url, assetId:okAssetId(u.assetId), type:String(it._up.type ?? it.file?.type ?? "")}} : {}; };
  for (const it of items||[]){
    if (it.kind==="text"){ if (String(it.text||"").trim()) list.push(Object.assign({kind:"text", text:it.text, label:it.label||"", note:it.note||""}, aid(it))); continue; }
    let url = null;
    if (it.file){ try{ url = await shrinkImage(it.file); }catch(e){ url = null; } }
    if (!url && it.file && it.file.size <= RT_DRAFT_MAX){ try{ url = await new Promise((res, rej)=>{ const r = new FileReader(); r.onload=()=>res(r.result); r.onerror=()=>rej(r.error); r.readAsDataURL(it.file); }); }catch(e){ url = null; } }
    if (typeof url==="string" && /^data:[^;,]*;base64,/.test(url) && url.length <= RT_DRAFT_MAX*1.4) list.push(Object.assign({kind:it.kind, url, type:url.slice(5, url.indexOf(";")), name:String(it.file?.name||"file"), label:it.label||"", note:it.note||""}, aid(it), upd(it)));
    /* RT4: no copy fits on the phone, but the file is already uploaded: the link alone is kept (it rebuilds the attachment). */
    else { const u = upd(it); if (u.up && ATT_KINDS.has(it.kind)) list.push(Object.assign({kind:it.kind, name:String(it.file?.name || it.name || "file"), label:it.label||"", note:it.note||""}, aid(it), u)); else dropped++; }
  }
  return {list, dropped};
}
/* Save a draft (photos are dropped first if the phone is full). {ok, key, dropped} */
function rtKeepDraft(d){
  const key = d.key || RT_DRAFT+uid("d"); delete d.key;
  d.mode = mode==="preview" ? "preview" : "live";
  const put = x=>{ try{ localStorage.setItem(key, JSON.stringify(x)); return true; }catch(e){ return false; } };
  if (put(d)) return {ok:true, key, dropped:d.itemsDropped||0};
  /* RT4: an item that is only a file-service link (no file copy) is tiny and is kept, so its upload is not orphaned. */
  const small = x=> x.kind==="text" || (!x.url && !!x.up);
  const n = (d.items||[]).filter(x=>!small(x)).length;
  d.items = (d.items||[]).filter(small); d.itemsDropped = (d.itemsDropped||0)+n;
  return put(d) ? {ok:true, key, dropped:d.itemsDropped} : {ok:false, dropped:0};
}
/* Draft items back to Add-bar items (files rebuilt from their data URLs). */
function draftToItems(list){
  /* W4: the attachment id kept in the draft is put back (_att), so the upload reuses it and a stored record is matched by it. */
  const withId = (it, x)=> SAFE_ID.test(String(x.attId||"")) ? Object.assign(it, {_att:{id:String(x.attId)}}) : it;
  /* RT3 (W2): the upload result kept in the draft is put back (_up, tied to the rebuilt file), so it is not uploaded again. */
  /* RT4 (W4): fromDraft — the link is checked once before it is linked again (saveAttachments). */
  const withUp = (it, x)=>{ const u = x.up && typeof x.up==="object" ? x.up : null, url = u ? assetUrl(u.url) : "";
    if (url) it._up = {file:it.file||null, up:{url, assetId:okAssetId(u.assetId)}, type:String(u.type||it.file?.type||""), fromDraft:true};
    return it; };
  return (list||[]).map(x=>{
    if (!x || typeof x!=="object") return null;
    if (x.kind==="text") return withId(Object.assign({}, x), x);
    if (x.file) return x; /* already a file (an edit opened right after a late create — rtLateEdit) */
    /* RT4: a link-only item handed straight from rtLateEdit (its link is checked again here, like any draft link). */
    if (x._up && typeof x._up==="object"){ const url = assetUrl(x._up.up?.url); if (!url || !ATT_KINDS.has(x.kind)) return null;
      return Object.assign({}, x, {file:null, _up:{file:null, up:{url, assetId:okAssetId(x._up.up?.assetId)}, type:String(x._up.type||""), fromDraft:x._up.fromDraft===true}}); }
    /* RT4: only the link was kept (the file was too big for the phone): the link alone rebuilds the attachment. */
    if (!x.url){ if (!ATT_KINDS.has(x.kind)) return null; const it = withUp(withId({kind:x.kind, label:x.label, note:x.note, file:null, name:String(x.name||"file")}, x), x); return it._up ? it : null; }
    try{ const bin = atob(String(x.url).slice(String(x.url).indexOf(",")+1)); const a = new Uint8Array(bin.length); for (let i=0; i<bin.length; i++) a[i] = bin.charCodeAt(i);
      return withUp(withId({kind:x.kind, label:x.label, note:x.note, file:new File([a], x.name||"file", {type:x.type||""})}, x), x); }catch(e){ console.error(e); return null; }
  }).filter(Boolean);
}
const draftMsg = r=> r.ok ? `Saved on this phone — it will be sent when you're back online. Open the job and press “Send saved red tag”.${r.dropped?` ${r.dropped} file(s) were too big to keep on this phone.`:""}` : "Couldn't save on this phone either (storage full or blocked). Don't close this page — try again.";
/* A step time from a datetime field: required, not in the future, not before the red tag was recorded. */
function stepTime(input, h, what){
  const d = input.value ? validDate(input.value) : null;
  if (!d){ fieldErr(input, `Enter the date and time for “${what}”.`); return null; }
  if (d.getTime() > Date.now()+5*60000){ fieldErr(input, `“${what}”: that time is in the future.`); return null; }
  if (hazardAt(h) && d.getTime() < ts(hazardAt(h))-60000){ fieldErr(input, `“${what}”: that time is before the red tag was recorded (${fmtDate(hazardAt(h))}).`); return null; }
  return d;
}
function jobSafety(j){
  const wrap = el(`<div class="stack"></div>`);
  const list = S.hazards.filter(h=>h.jobId===j.id || (j.equipmentId && h.equipmentId===j.equipmentId)).sort((a,b)=>ts(b.at)-ts(a.at));
  /* R32 (round 17): a G2/G1 records the red tag; a G3 (helper) reports the hazard to the supervisor instead. */
  /* Round 18c: the tab may be shown only for drafts saved on this phone (no gas rules on the job): no new red tag offered then —
     except to a G2/G1 (D2, rtStartAny), who may start a red tag on any job. */
  const canTag = (gasRules(j) ? can.fieldWorkAny(j) : rtStartAny(j)) /* R27 never blocks red tags (owner rule) */, licOk = safetyLicOk(me()), g3 = !licOk && g3Reporter(j);
  const head = el(`<div class="card"><div class="card-h"><div><h3>Unsafe conditions (red tag)</h3><div class="hint">Record any unacceptable condition you find. The record follows the equipment, so the next technician sees it.</div></div>${g3?`<button class="btn danger solid" id="report">${icon("alert","sm")} Report hazard to my supervisor</button>`:canTag?`<button class="btn danger" id="add" ${licOk?"":"disabled"}>${icon("tag","sm")} Report unsafe condition</button>`:""}</div>
    ${g3?`<div class="callout warn" style="margin-bottom:8px">${icon("alert","sm")}<div>${licOf(me())==="G3" ? "A G3 works as a helper: report the hazard to your supervisor — a G2 or G1 writes the red tag (R32)." : `${esc(TSSA_MSG)} You can still report the hazard to your supervisor — a G2 or G1 with a TSSA number writes the red tag.`}</div></div>`:canTag && !licOk?`<div class="callout warn" style="margin-bottom:8px">${icon("lock","sm")}<div>${esc(rtLicMsg(me()))}</div></div>`:""}
    <div class="hint">Based on a summary of Ontario O. Reg. 212/01 ss. 13–14 (immediate hazard vs. no immediate hazard). Always follow the regulation and CSA B149.1 themselves.</div></div>`);
  if (licOk) $("#add", head)?.addEventListener("click", ()=>hazardForm(j));
  $("#report", head)?.addEventListener("click", ()=>hazardReportForm(j));
  head.appendChild(kbLinks(["red-tag-ontario","air-free-co"]));
  wrap.appendChild(head);
  /* New red tags kept on this phone ("I had to leave the site" without a connection). */
  if (can.redTag()) rtDrafts(d=>!d.hazardId && d.jobId===j.id).forEach(d=>{
    const c = el(`<div class="callout bad">${icon("alert","sm")}<div style="flex:1"><b>Red tag saved on this phone</b> by ${esc(d.by||"?")} · ${esc(fmtDate(d.at))} — not sent yet.</div><button type="button" class="btn danger solid sm">Send saved red tag</button></div>`);
    $("button", c).addEventListener("click", ()=>redTagPage(j, null, d)); wrap.appendChild(c);
  });
  /* W-2 / W-3 (round 17b): hazard reports kept on this phone, and older red tag drafts on a G3's phone (sent as a report). */
  hzSavedEls(j).forEach(x=> wrap.appendChild(x));
  /* Hazard reports from a G3 on this job or its equipment (newest first). */
  const reps = hzReportsAt({jobId:j.id, equipmentId:j.equipmentId}, true).sort((a,b)=>ts(b.at)-ts(a.at));
  reps.forEach(r=> wrap.appendChild(hzReportCard(r, j)));
  if (!list.length && !reps.length) wrap.appendChild(el(`<div class="card">${emptyState("shield","No unsafe conditions recorded for this job or its equipment.")}</div>`));
  list.forEach(h=> wrap.appendChild(hazardCard(h, j)));
  return wrap;
}
/* Who is told about a hazard report: the job's named supervisor (active G2/G1) + managers; with no valid supervisor, every
   active G2/G1 in the job's team(s) (members and managers) + the owner role. Returns the notices to send. */
function hzReportTargets(j){
  const sup = j.supervisorId ? userById(j.supervisorId) : null;
  if (sup && sup.active!==false && safetyLicOk(sup)) return {users:[sup.id], roles:["managers"]};
  const teams = j.teamId ? teamList().filter(t=>t.id===j.teamId) : teamsOfTech(j.technicianId);
  const ids = [...new Set(teams.flatMap(t=>idList(t.memberIds).concat(idList(t.managerIds))))].filter(id=>{ const u = userById(id); return u && u.active!==false && safetyLicOk(u); }); /* D13: the person who caused it is told too */
  return {users:ids, roles:["owner"]};
}
/* "Report hazard to my supervisor" (G3): short description, immediate or not, and the Add bar. Saves a hazard REPORT (not a
   red tag). Never blocked by role or job status for the person reporting (a safety alert) — requireMe still runs. */
function hazardReportForm(j, draft){
  if (!j) return;
  /* draft: a hazard report kept on this phone (HZ_DRAFT), or an older red tag draft on a G3's phone (RT_DRAFT, W-3) — the
     form starts with its text, level and files. On a successful send the draft is removed. */
  const fromRt = !!draft && String(draft.key||"").startsWith(RT_DRAFT);
  const d0 = !draft ? {} : fromRt ? {description:[draft.r?.description||"", draft.leave ? `(Had to leave the site: ${LEAVE_REASONS[draft.leave.reason]||"Other"}${draft.leave.note?" — "+draft.leave.note:""})` : ""].filter(Boolean).join(" "),
      immediate:draft.r?.hazardLevel==="immediate" ? true : draft.r?.hazardLevel ? false : null} : {description:draft.description||"", immediate:typeof draft.immediate==="boolean" ? draft.immediate : null};
  const b = el(`<form>${modalHead(draft ? "Send saved hazard report" : "Report hazard to my supervisor", [j.refNumber, custView(j).name].filter(Boolean).join(" · "))}
    ${draft?`<div class="callout bad">${icon("alert","sm")}<div>${fromRt?`A red tag saved on this phone by ${esc(draft.by||"?")} · ${esc(fmtDate(draft.at))}. ${esc(noRtWhy(me()))}: it is sent as a hazard report instead. Check it, then send.`:`Saved on this phone by ${esc(draft.by||"?")} · ${esc(fmtDate(draft.at))} — not sent yet.`}</div></div>`:""}
    <div class="callout warn">${icon("alert","sm")}<div>This is a <b>report</b>, not a red tag. Your supervisor and the managers are told right away; a G2 or G1 checks it and writes the red tag (R32). If there is danger now, keep people away and call your supervisor.</div></div>
    <div class="field mt"><label>What did you find? *</label><textarea name="desc" maxlength="1000" placeholder="Short and factual: what, where.">${esc(d0.description||"")}</textarea></div>
    <div class="field mt"><label>Is it an immediate hazard? *</label><div class="yn"><label><input type="radio" name="imm" value="yes" ${d0.immediate===true?"checked":""}> Yes — immediate</label><label><input type="radio" name="imm" value="no" ${d0.immediate===false?"checked":""}> No — not immediate</label></div></div>
    <div class="field mt" data-bar><label>Photos, video, audio or files (optional)</label></div>
    ${draft && objList(draft.uploaded).length?`<div class="hint">${objList(draft.uploaded).length} file(s) were already uploaded and are sent with it.</div>`:""}
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn danger solid">${icon("alert","sm")} ${draft?"Send saved report":"Send report"}</button></div></form>`);
  const bar = addBar({textarea:b.desc}); $("[data-bar]", b).appendChild(bar.node);
  if (draft?.items?.length) bar.addItems(draftToItems(draft.items));
  const ov = showModal(b); ov._keep = true;
  /* Files already uploaded by an earlier try (or a saved draft): reused, never uploaded again. */
  const upMap = new Map(); const preUp = fromRt ? [] : objList(draft?.uploaded);
  /* One report id per form (or the one kept in its saved draft): a send after a late write finds it, never a second report. */
  let hzr = !fromRt && draft && SAFE_ID.test(String(draft.newHzrId||"")) ? {id:String(draft.newHzrId), tried:draft.newHzrTried!==false} : {id:uid("hzr"), tried:false};
  /* W1: an earlier try already stored a different version: this form then sends the newer one as an update of that report
     (a new report, followUpOf = the stored one). keepKey: the phone copy of this form (one key, reused). */
  let followUpOf = !fromRt && draft && SAFE_ID.test(String(draft.followUpOf||"")) ? String(draft.followUpOf) : null;
  let keepKey = !fromRt && draft?.key ? draft.key : null;
  /* Keep the report on this phone (server not reachable, or the save failed). Never silently dropped.
     stay=true: only kept (the form stays open, no toast). */
  const keep = async (description, immediate, stay)=>{
    if (PREVIEW_FALLBACK){ toast("Example data only — this hazard report is NOT kept (not on this phone either). Call your supervisor now, and send it again when the server can be reached.", "bad"); return false; }
    const pend = bar.pending().filter(it=>!upMap.has(it));
    const di = await draftItems(pend);
    const res = rtKeepDraft({key:keepKey || (keepKey = HZ_DRAFT+uid("d")), kind:"hzreport", followUpOf, at:draft && !fromRt ? draft.at : now(), by:me()?.name||draft?.by||"", byId:S.userId||draft?.byId||null, jobId:j.id,
      description, immediate, uploaded:preUp.concat([...upMap.values()]), items:di.list, itemsDropped:di.dropped, newHzrId:hzr.id, newHzrTried:hzr.tried});
    if (!res.ok){ toast("The hazard report couldn't be sent and couldn't be kept on this phone (storage full or blocked). Don't close this form — call your supervisor and try again.", "bad"); return false; }
    if (fromRt && draft?.key) lsRemove(draft.key);
    if (stay) return true;
    ov._keep = false; bar.stop(); closeOverlay();
    toast(`Hazard report saved on this phone — NOT sent yet. Call your supervisor now if there is danger. Send it later with “Send saved hazard report” on the job or on Home.${res.dropped?` ${res.dropped} file(s) were too big to keep on this phone.`:""}`, "bad");
    render(); return true;
  };
  onSubmit(b, async ()=>{
    const description = b.desc.value.trim(); if (!description){ fieldErr(b.desc, "Write what you found."); return; }
    const imm = b.querySelector("input[name=imm]:checked")?.value; if (!imm){ fieldErr(b.querySelector("input[name=imm]"), "Choose immediate or not immediate."); return; }
    /* W-2: the person is checked here (not before the handler) so a report that can't reach the server is kept on the phone. */
    if (!(await requireMe())){ if (ME_NET_FAIL) await keep(description, imm==="yes"); return; }
    /* A safety alert: only the person and the accountant role are checked (not the job's status or the licence). */
    if (!rtGate(S.role!=="accountant", "Your role can't send a hazard report.")) return;
    /* R39 (Claude's choice after the build): a hazard report is NEVER blocked by the TSSA rule — it is marked for the office. */
    const pend = bar.pending(), saved = preUp.slice(); let failed = 0;
    for (const it of pend){
      if (it.kind!=="text" && upMap.has(it)){ saved.push(Object.assign({}, upMap.get(it), {label:it.label||"", note:String(it.note||"").trim()})); continue; }
      const up1 = await saveAttachments([it]);
      if (up1.saved.length){ if (it.kind!=="text") upMap.set(it, up1.saved[0]); saved.push(up1.saved[0]); } else failed += up1.failed;
    }
    if (failed){ toast(`${failed} file(s) couldn't be uploaded.${RT_KEEP} Remove them or try again (files already uploaded are not uploaded again).`, "bad"); return; }
    /* Fresh job and teams for who is told (the supervisor or team may have changed since the page was drawn). */
    try{ const snap = await db.doc("jobs/"+j.id).get(); if (snap && snap.exists){ const d = snap.data()||{}; Object.keys(j).forEach(k=>{ if (k!=="id") delete j[k]; }); Object.assign(j, d); } }catch(e){ console.error(e); }
    try{ const tms = await db.collection("teams").get(); mergeList("teams", tms.docs); }catch(e){ console.error(e); }
    const u = me(), at = now(), tg = hzReportTargets(j);
    let rec = {jobId:j.id, equipmentId:j.equipmentId||null, customerId:j.customerId||null, siteAddress:String(j.siteAddress||""), description, immediate:imm==="yes",
      attachments:saved, status:"open", by:u?.name||"", byId:S.userId||null, byLic:licOf(u), at, supervisorId:j.supervisorId||null, notifiedIds:tg.users, notifiedRoles:tg.roles};
    if (!tssaOk(u)) rec.reporterNoTssa = true; /* R39: shown to the office as "no TSSA number on file" */
    if (draft) rec.savedOnPhoneAt = String(draft.at||"");
    if (fromRt) rec.fromRedTagDraft = true;
    if (followUpOf) rec.followUpOf = followUpOf;
    if (saved.length && rtTooBig(rec)){ toast(RT_BIG+RT_KEEP, "bad"); return; }
    const id = hzr.id;
    const wr = await createDocR("hzreports/"+id, rec, false, hzr.tried); hzr.tried = true;
    if (!wr.ok){ await keep(description, imm==="yes"); return; }
    /* W1: an earlier try arrived late: that report is stored (nothing written again). The follow-up steps below describe it;
       what this try has that it hasn't (newer) is not sent yet — the form stays open to send it as an update. */
    const newer = [];
    if (wr.existed){
      const sv = wr.data || rec, svAtts = objList(sv.attachments), byId = new Map(svAtts.filter(Boolean).map(a=>[a.id, a]));
      if (String(sv.description||"").trim()!==description) newer.push("description");
      if (!!sv.immediate!==(imm==="yes")) newer.push("immediate or not");
      const nNew = saved.filter(a=>!byId.has(a.id)).length; if (nNew) newer.push(`${nNew} new attachment(s)`);
      if (saved.some(a=>{ const m = byId.get(a.id); return m && (String(m.label||"")!==String(a.label||"") || String(m.note||"")!==String(a.note||"") || String(m.text||"")!==String(a.text||"")); })) newer.push("attachment labels / notes");
      rec = Object.assign({}, sv);
    }
    if (!objList(S.hzreports).some(x=>x && x.id===id)) S.hzreports.push(Object.assign({id}, rec));
    if (!newer.length){ ov._keep = false; bar.stop(); }
    /* R39c W4: only on a job that already has gas rules (a report on a plumbing / electrical job does not switch them on). */
    if (gasRules(j)) await markGasRecords(j);
    if (!newer.length){ if (draft?.key) lsRemove(draft.key); if (keepKey && keepKey!==draft?.key) lsRemove(keepKey); }
    const nAtt = objList(rec.attachments).length, upd = rec.followUpOf ? ` (update of an earlier report)` : "";
    await logEvent(j.id, "hazard", {note:`Hazard reported by ${rec.by} (${rec.byLic}${rec.reporterNoTssa?", no TSSA number on file":""})${upd} — ${rec.immediate?"immediate":"not immediate"}: ${rec.description||""}${nAtt?` · ${nAtt} attachment(s)`:""}${rec.savedOnPhoneAt?` · saved on the phone ${fmtDate(rec.savedOnPhoneAt)}${rec.fromRedTagDraft?" (as a red tag draft)":""}, sent later`:""} · waiting for a G2/G1 to write the red tag`, hzReportId:id});
    const msg = `${rec.followUpOf?"HAZARD REPORT UPDATED":"HAZARD REPORTED"} on ${j.refNumber} by ${rec.by} (${rec.byLic}${rec.reporterNoTssa?", no TSSA number on file":""})${rec.immediate?" — IMMEDIATE HAZARD":""}: ${rec.description||""}. A G2/G1 must check it and write the red tag.`;
    let sent = 0, nf = 0;
    /* W5: an update of a report that was already handled stays open — the managers are told once that it needs review (that
       notice replaces "HAZARD REPORT UPDATED" for the managers / owner; if it couldn't be sent, the normal notice is sent). */
    let lateTold = false;
    /* W4 (round 1g): the supervisor / G2/G1s are told first; only the managers / owner notice waits for the late-update check. */
    const lvl = rec.immediate ? "immediate" : "safety"; /* D11 */
    const told = []; /* round 2c: the people who got their own copy are left out of the role notice (one notice each) */
    for (const uid2 of tg.users){ if (await notify(msg, {toUser:uid2, jobId:j.id, level:lvl})){ sent++; told.push(uid2); } else nf++; }
    if (rec.followUpOf){ const par = await hzReportRead(String(rec.followUpOf), true); if (par) hzReportStore(par.id, par, {}); lateTold = await hzrLateUpdateTell(objList(S.hzreports).find(x=>x.id===id), null, false, true); }
    let mgrFail = false;
    for (const r of tg.roles){ const mgr = r==="managers" || r==="owner"; if (lateTold && mgr){ sent++; continue; } if (await notify(msg, Object.assign({toRole:r, jobId:j.id, level:lvl}, told.length?{notTo:told}:{}))) sent++; else { nf++; if (mgr) mgrFail = true; } }
    /* Round 1i: the server refused the "needs review" notice (not retried). Say what the managers really got: the normal
       notice above, or nothing (then: call them now). */
    /* Round 1j: "the office" — with no valid supervisor the normal notice goes to the owner, not the managers. An expired
       sign-in (auth) says to sign in again. */
    const lst = NOTE_RETRY.get("lateupd_"+id);
    /* Round 1k W1: an expired sign-in is no longer a refusal (it is retried every 10 minutes) — still said here, once. */
    if (!lateTold && rec.followUpOf && (lst?.refused || lst?.auth)) toast(mgrFail
      ? `Managers' notice for report ${id} could not be sent — ${lst.auth?"your sign-in has expired; sign in again (it is tried again every 10 minutes), and call them now":"call them now"}.`
      : lst.auth ? `The office got the normal notice about this update, but the notice that it updates a report that was already handled couldn't be sent yet — your sign-in has expired; sign in again (reload the page). It is tried again every 10 minutes. Tell them it needs review by a G2/G1.`
      : `The office got the normal notice about this update, but the server refused the notice that it updates a report that was already handled. Tell them it needs review by a G2/G1.`, "bad", 15000)._keep = true;
    if (newer.length){
      /* The newer version gets its own id; it is kept on this phone too, so closing the form never loses it. */
      followUpOf = id; hzr = {id:uid("hzr"), tried:false};
      await keep(description, imm==="yes", true);
      const m2 = `An earlier try already reached the server — that report was sent${nf?` (${nf} notice(s) couldn't be sent — call your supervisor)`:""}. Your newer changes (${newer.join(", ")}) were NOT sent yet — they are still in the form. Press Send to send them as an update of that report.`;
      $("[data-hzlate]", b)?.remove();
      b.querySelector(".callout.warn")?.before(el(`<div class="callout bad" data-hzlate role="alert">${icon("alert","sm")}<div><b>${esc(m2)}</b></div></div>`));
      toast(m2, "bad"); render(); return;
    }
    if (wr.existed) toast(LATE_SAME, "bad");
    closeOverlay();
    if (nf) toast(`Hazard report saved, but ${nf} of ${nf+sent} notice(s) couldn't be sent. Call your supervisor now.`, "bad");
    else toast(sent ? `Hazard reported. ${tg.users.length?"Your supervisor / the G2/G1s and ":""}the ${tg.roles.includes("owner")?"owner":"managers"} were told.` : "Hazard report saved, but no one could be told. Call your supervisor now.", sent?undefined:"bad");
    render();
  }, {noUser:true});
}
/* Saved-on-this-phone items for a job (W-2 / W-3): the reporter's hazard reports, and older red tag drafts for a G3 (who can't
   record red tags) — "Send as hazard report". Returns callout elements. */
function hzSavedEls(j){
  const out = [];
  hzDrafts(d=>d.jobId===j.id && d.byId===S.userId).forEach(d=>{
    const c = el(`<div class="callout bad" data-hzdraft>${icon("alert","sm")}<div style="flex:1"><b>Hazard report saved on this phone</b> · ${esc(fmtDate(d.at))} — NOT sent yet.<div class="hint">${esc(String(d.description||"").slice(0,140))}</div></div><button type="button" class="btn danger solid sm">Send saved hazard report</button></div>`);
    $("button", c).addEventListener("click", ()=>hazardReportForm(j, d)); out.push(c);
  });
  if (!can.redTag() && g3Reporter(j)) rtDrafts(d=>d.jobId===j.id).forEach(d=>{
    const c = el(`<div class="callout bad" data-rtdraftg3>${icon("alert","sm")}<div style="flex:1"><b>Red tag saved on this phone</b> by ${esc(d.by||"?")} · ${esc(fmtDate(d.at))} — not sent. ${esc(noRtWhy(me()))}: send it as a hazard report.</div><button type="button" class="btn danger solid sm">Send as hazard report</button></div>`);
    $("button", c).addEventListener("click", ()=>hazardReportForm(j, d)); out.push(c);
  });
  return out;
}
/* Home items for the same (all jobs). */
function hzSavedAlerts(){
  const out = [];
  hzDrafts(d=>d.byId===S.userId).forEach(d=> out.push({c:"bad", ic:"alert", t:`Hazard report saved on this phone — NOT sent${jobById(d.jobId)?" · "+jobById(d.jobId).refNumber:""}`, s:String(d.description||"").slice(0,120),
    go:()=>{ const j = jobById(d.jobId); if (j) hazardReportForm(j, d); else toast("The job of this saved report isn't loaded. Reload, then try again. Call your supervisor now if there is danger.", "bad"); }}));
  if (!can.redTag()) rtDrafts(d=>{ const j = jobById(d.jobId); return !!j && g3Reporter(j); }).forEach(d=> out.push({c:"bad", ic:"alert", t:`Red tag saved on this phone — send it as a hazard report · ${jobById(d.jobId).refNumber}`, s:String(d.r?.description||"").slice(0,120), go:()=>hazardReportForm(jobById(d.jobId), d)}));
  return out;
}
/* Who may act on a report on this job (write the red tag, link it, close it): G2/G1 (can.redTag) who can open the job.
   Not blocked by the job's status. */
const hzrManageOk = j=> !!j && can.redTag() && (isField() ? (j.technicianId===S.userId || supOnJob(j)) : jobInScope(j));
/* A red tag already written from this report (its link to the report may still be pending). */
const hzFromReport = r=> !!r && S.hazards.find(h=>h.fromReportId===r.id) || null;
/* May write the red tag from this report: as above, and no red tag was written from it yet (W-4). */
const rtFromReportOk = (j, r)=> hzrManageOk(j) && !hzFromReport(r);
const hzrClosed = r=> !!r && r.status==="closed";
function hzReportCard(r, j){
  const open = hzrOpen(r), closedNo = hzrClosed(r), hz = r.hazardId ? S.hazards.find(h=>h.id===r.hazardId) : null, pend = open ? hzFromReport(r) : null;
  const c = el(`<div class="${open?"redtag":"card pasttag"}" data-hzr="${esc(r.id)}">
    <div class="row between wrap"><div class="tagh">${icon("alert","sm")} ${open?"Hazard reported — waiting for G2/G1":closedNo?"Hazard report — closed, not a hazard":"Hazard report — red tag written"} · ${r.immediate?"Immediate hazard (reported)":"Not immediate (reported)"}</div><span class="hint">${esc(r.by||"")}${r.byLic?" ("+esc(r.byLic)+")":""}${r.reporterNoTssa===true?` · <b data-hznotssa>no TSSA number on file</b>`:""} · ${esc(fmtDate(r.at))}</span></div>
    <p class="curv" style="margin-top:8px">${esc(r.description||"")}</p>
    ${(()=>{ const all = objList(S.hzreports), par = r.followUpOf ? all.find(x=>x.id===r.followUpOf) : null, kids = all.filter(x=>x.followUpOf===r.id);
      return (r.followUpOf?`<div class="hint" data-hzrup>Update of report ${esc(String(r.followUpOf))}${par?" · "+esc(fmtDate(par.at)):""}</div>`:"")
        + kids.map(x=>`<div class="hint" data-hzrupby>Updated by report ${esc(x.id)} · ${esc(fmtDate(x.at))}</div>`).join("")
        + (r.chainNote?`<div class="hint" data-hzrchain>${esc(r.chainNote)}</div>`:""); })()}
    <div class="hint">Told: ${esc([...idList(r.notifiedIds).map(id=>userById(id)?.name||id), ...idList(r.notifiedRoles).map(x=>x==="managers"?"managers":x==="owner"?"owner":x)].join(", ")||"—")}</div>
    <div data-att></div>
    ${pend?`<div class="callout warn mt">${icon("clock","sm")}<div>A red tag was written from this report by ${esc(pend.by||"?")} · ${esc(fmtDate(pend.at))}; linking it to this report is still pending (tried again on each sync).</div></div>`:""}
    ${closedNo?`<div class="callout mt">${icon("check","sm")}<div>Closed — not a hazard, by ${esc(r.closedBy||"?")} · ${esc(fmtDate(r.closedAt))}<div>Reason: ${esc(r.closedReason||"")}</div></div></div>`
      :!open?`<div class="callout ok mt">${icon("check","sm")}<div>${r.linkedManually?"Linked by hand to a red tag":"Red tag written from this report"} by ${esc(r.taggedBy||"?")} · ${esc(fmtDate(r.taggedAt))}${hz?"":" (red tag record not loaded)"}</div></div>`:""}
    <div class="actionbar mt"></div></div>`);
  { const al = attListEl(r.attachments); if (al) $("[data-att]", c).appendChild(al); }
  /* The red tag goes on the report's own job (the report may be shown on another job with the same appliance). */
  const jj = jobById(r.jobId) || j;
  const ab = $(".actionbar", c);
  /* A newer OPEN update of this report: it is checked first (its card) — this card's actions wait. */
  const nw = open ? hzrNewerOpen(r) : null;
  if (nw){
    const n = el(`<div class="callout warn mt" data-hzrnewer>${icon("alert","sm")}<div style="flex:1">There is a newer update — open report ${esc(nw.id)} (${esc(fmtDate(nw.at))}${nw.immediate?", immediate hazard":""}). Check that one; this report is handled with it.</div><button type="button" class="btn sm">Open report ${esc(nw.id)}</button></div>`);
    $("button", n).addEventListener("click", ()=>hzrGoTo(nw)); ab.before(n);
    if (hzrManageOk(jj)) [["tag","Write red tag from this report"],["tag","Mark linked to red tag…"],["x","Close report — not a hazard…"]].forEach(([ic,t])=> ab.appendChild(el(`<button type="button" class="btn sm" disabled title="There is a newer update — open report ${esc(nw.id)}">${icon(ic,"sm")} ${t}</button>`)));
    if (!ab.children.length) ab.remove();
    return c;
  }
  if (open && rtFromReportOk(jj, r)){ const w = el(`<button type="button" class="btn sm danger solid">${icon("tag","sm")} Write red tag from this report</button>`); w.addEventListener("click", ()=>redTagPage(jj, null, null, r)); ab.appendChild(w); }
  if (open && hzrManageOk(jj)){
    const m = el(`<button type="button" class="btn sm">${icon("tag","sm")} Mark linked to red tag…</button>`); m.addEventListener("click", ()=>hzLinkForm(r, jj)); ab.appendChild(m);
    const x = el(`<button type="button" class="btn sm ghost">${icon("x","sm")} Close report — not a hazard…</button>`); x.addEventListener("click", ()=>hzCloseForm(r, jj)); ab.appendChild(x);
  }
  if (!ab.children.length) ab.remove();
  return c;
}
/* Re-read a report: the record, or null (with a toast unless quiet). */
async function hzReportRead(repId, quiet){
  try{ const snap = await db.doc("hzreports/"+repId).get(); return snap && snap.exists ? Object.assign({id:repId}, snap.data()||{}) : null; }
  catch(e){ console.error(e); if (!quiet) toast("Couldn't read the latest version of this hazard report. Try again.", "bad"); return null; }
}
const hzReportStore = (repId, cur, p)=>{ const loc = objList(S.hzreports).find(x=>x.id===repId); if (loc) Object.assign(loc, cur, p); else S.hzreports.push(Object.assign({}, cur, p)); };
/* W5: a report of a chain was handled (red tag written / linked, or closed as not a hazard): the other OPEN reports of the
   same chain that are OLDER than it (or sent at the same time) get the same outcome, with the note "closed with update <id>"
   (each re-read first; one already handled is left). A NEWER report is never closed here: it is checked on its own.
   A report marked immediate is never closed by a red tag that isn't immediate, nor by another report closed as not a hazard
   (lead decision W2): it stays open and the managers are told once (W1). The reporters of the closed reports are told — one
   notice per person; opts.skipUser: the caller tells that person itself (returned as `same`, the count to mention).
   opts.quiet: no toasts (the retry on sync). Returns {failed, kept, closed, same, untold, before, unlogged}: ids not closed (failure / immediate kept open),
   count closed, count closed for opts.skipUser. unlogged (round 1i): kept ids whose notice is confirmed but whose timeline entry
   is not written yet. Untold / unlogged ids go into HZ_UNTOLD (retried with the growing wait), unless opts.relink (the sync
   retry keeps HZ_UNTOLD itself). */
async function hzrCloseChain(r, p, jobId, opts){
  const quiet = !!opts?.quiet, failed = [], kept = [], untold = [], before = [], unlogged = []; let closed = 0, same = 0;
  const hz = p.status==="tagged" && p.hazardId ? S.hazards.find(h=>h.id===p.hazardId) : null;
  const tell = new Map();
  /* opts.only (round 1h W1): a notice-only retry — just these report ids (the others wait for the 10-minute re-check). */
  for (const x of hzrChain(r, opts?.cache).filter(x=> hzrOpen(x) && hzrOlderEq(x, r) && (!opts?.only || opts.only.has(x.id)))){
    const cur = await hzReportRead(x.id, true); if (!cur){ failed.push(x.id); continue; }
    if (!hzrOpen(cur)){ hzReportStore(x.id, cur, {}); continue; }
    if (!hzrOlderEq(Object.assign({}, cur, {id:x.id}), r)){ hzReportStore(x.id, cur, {}); continue; }
    if (cur.immediate && (p.status==="closed" || !(hz && isImmediate(hz)))){ hzReportStore(x.id, cur, {}); kept.push(x.id); const tk = await hzrImmKeptTell(x.id, r, p, jobId, cur, quiet); if (!tk) untold.push(x.id); else { if (tk==="before") before.push(x.id); if (!NOTE_LOGGED.has(immNidOf(x.id, r.id))) unlogged.push(x.id); } continue; }
    const p2 = Object.assign({}, p, {chainNote:`closed with update ${r.id}`, chainOf:r.id});
    if (!(await writeDoc("hzreports/"+x.id, p2, true, true))){ failed.push(x.id); continue; }
    hzReportStore(x.id, cur, p2); closed++;
    const jid = x.jobId || jobId;
    if (jid) await logEvent(jid, "hazard", {note:`Hazard report by ${cur.by||"?"} (same report, sent again) — closed with update ${r.id}`, hzReportId:x.id});
    if (cur.byId && opts?.skipUser && cur.byId===opts.skipUser){ same++; continue; }
    if (cur.byId){ const k = cur.byId+"|"+(jid||""); if (!tell.has(k)) tell.set(k, {to:cur.byId, jid, ats:[]}); tell.get(k).ats.push(cur.at); }
  }
  for (const t of tell.values()){
    const n = t.ats.length, ref = jobById(t.jid)?.refNumber||"the job";
    await notify(`${n>1?`Your ${n} hazard reports`:"Your hazard report"} on ${ref} (${t.ats.map(a=>fmtDate(a)).join(", ")}) ${n>1?"were":"was"} closed with update ${r.id}: ${p.status==="closed"?`not a hazard (${p.closedReason||""})`:"a red tag was written"}.`, Object.assign({toUser:t.to, level:"safety"}, t.jid?{jobId:t.jid}:{}));
  }
  if (!quiet && failed.length) toast(`${failed.length} earlier report(s) of the same hazard couldn't be closed with this one (${failed.join(", ")}). It is tried again on each sync — check them on the Safety tab.`, "bad");
  /* W3: say what really happened to the managers' notice. */
  /* S3 (round 1h): a notice sent before (same report, fixed id) is not "told" now — say it was told earlier. */
  const toldNow = kept.filter(k=> !untold.includes(k) && !before.includes(k));
  /* Round 1i: a notice the server refused is not retried on this page — say so (never "it will be retried"). */
  /* Round 1j S2 / 1k W1: an expired sign-in is said as such (not "the server refused"); it is retried every 10 minutes. */
  const refusedIds = untold.filter(k=> NOTE_RETRY.get(immNidOf(k, r.id))?.refused);
  const authIds = untold.filter(k=> !refusedIds.includes(k) && NOTE_RETRY.get(immNidOf(k, r.id))?.auth);
  const retryIds = untold.filter(k=> !refusedIds.includes(k) && !authIds.includes(k));
  const toldTxt = (toldNow.length ? (toldNow.length===kept.length ? " The managers were told." : ` The managers were told about ${toldNow.join(", ")}.`) : "")
    + (before.length ? ` The managers were already told about report ${before.join(", ")} earlier.` : "")
    + (retryIds.length ? ` The managers could NOT be told yet${retryIds.length<kept.length?` about ${retryIds.join(", ")}`:""} — it will be retried; call them now.` : "")
    + (refusedIds.length ? ` The server refused the managers' notice${refusedIds.length<kept.length?` about ${refusedIds.join(", ")}`:""} — it can't be sent from here; call them now.` : "")
    + (authIds.length ? ` The managers' notice${authIds.length<kept.length?` about ${authIds.join(", ")}`:""} couldn't be sent yet — your sign-in has expired. Sign in again (it is tried again every 10 minutes), and call them now.` : "");
  if (!quiet && kept.length) toast(p.status==="closed"
    ? `Report ${kept.join(", ")} was marked IMMEDIATE — closing this report does not close it. It stays OPEN; a G2/G1 must check it on its own card.${toldTxt}`
    : `Report ${kept.join(", ")} was marked IMMEDIATE and the red tag isn't immediate — it was left open. Check it.${toldTxt}`, "bad");
  const again = untold.concat(unlogged);
  if (!opts?.relink && again.length) HZ_UNTOLD.set(r.id, [...new Set((HZ_UNTOLD.get(r.id)||[]).concat(again))]);
  return {failed, kept, closed, same, untold, before, unlogged};
}
/* W1/W2 (round 1g): a "told once" notice to the managers is sent with a FIXED notification id (notifyOnce) — the notice
   record is the proof. The flags immKeptToldAt / handledChainToldAt on the report are information only (written after the
   notice is confirmed; they are never used to skip a notice). A notice that couldn't be confirmed is tried again on each sync. */
const hzrToldFlag = async (repId, key)=>{ const v = now(); if (!(await writeDoc("hzreports/"+repId, {[key]:v}, true, true))) return false; const loc = objList(S.hzreports).find(x=>x.id===repId); if (loc) loc[key] = v; return true; };
/* W1/W2: an IMMEDIATE report left open by a chain close (non-immediate red tag, or another report closed as not a hazard):
   the G2/G1 managers are told once (notice notifications/immkept_<report id>), with a timeline entry. Also on the retry.
   cur: the kept report as just re-read by the caller (open, immediate). bg: background retry (waits its turn — W1, round 1h).
   Returns "told" (sent now), "before" (the notice was already there — sent earlier) or false (not confirmed).
   Round 1i: the timeline entry has the fixed id immkept_<report id>; if it is not written yet, the notice id gets the growing
   wait (noteFail, not a refusal) and the caller (hzrCloseChain) lists it as unlogged, so it is retried (HZ_UNTOLD). */
/* D10 (owner, Dec 2026): one managers' notice and one timeline line PER CAUSE. Id: immkept_<kept report>_<cause report>
   (the cause = the report closed as not a hazard, or the report a non-immediate red tag was written from). The same cause
   always gets the same id (never sent twice); a new cause gets its own notice and line.
   Old records (before D10) have the id immkept_<kept report>: they count as sent for the cause they name (causeReportId /
   rep field, else read from the notice / line text). If the cause can't be read, the old record covers the FIRST cause only
   (the earliest handled report of the chain that could keep it; if that isn't known, the first cause tried on this page).
   When an old record covers this cause, the old id is used for this cause (notice, line, pending copy), so it is one record. */
const immNid = (keptId, causeId)=> "immkept_"+keptId+"_"+causeId;
const IMM_NID = new Map(); /* "<kept>|<cause>" → the id in use (new or old) once known on this page */
const immNidOf = (keptId, causeId)=> IMM_NID.get(keptId+"|"+causeId) || immNid(keptId, causeId);
const IMM_LEGACY = new Map(); /* kept id → {exists, cause} read from the server (this page) */
const immCauseOf = d=>{ if (!d || typeof d!=="object") return null;
  for (const k of ["causeReportId","rep","cause"]) if (typeof d[k]==="string" && SAFE_ID.test(d[k])) return d[k];
  const t = String(d.message||"")+" "+String(d.note||"");
  const m = t.match(/another report in its chain \(([\w-]+)\)/) || t.match(/written from report ([\w-]+)/) || t.match(/report ([\w-]+) of the same chain/);
  return m ? m[1] : null; };
const immFirstCause = keptId=>{ const all = objList(S.hzreports), k = all.find(x=>x && x.id===keptId); if (!k) return null;
  const hT = x=>{ const v = ts(x.status==="tagged" ? (pendIso(x.linkedLaterAt) || pendIso(x.taggedAt)) : pendIso(x.closedAt)); return Number.isFinite(v) ? v : Infinity; };
  const c = hzrChain(k).filter(x=> x && !hzrOpen(x) && !x.chainOf && hzrOlderEq(k, x)).sort((a,b)=> (hT(a)-hT(b)) || String(a.id).localeCompare(String(b.id)));
  return c.length ? c[0].id : null; };
/* {ok:true, old:bool} — old: an old-format record covers this cause; {ok:false, kind} — couldn't read (tried again later). */
async function immLegacyFor(keptId, causeId, jid){
  let L = IMM_LEGACY.get(keptId);
  if (!L){
    const n = await createCheck("notifications/immkept_"+keptId);
    if (n.state==="unknown"){ const k = writeFailKind(n.error); return {ok:false, kind:k, hard:hardRefused(k, n.error)}; }
    let ev = null;
    if (jid && SAFE_ID.test(String(jid))){ const e = await createCheck("jobs/"+jid+"/events/immkept_"+keptId);
      if (e.state==="unknown"){ const k = writeFailKind(e.error); return {ok:false, kind:k, hard:hardRefused(k, e.error)}; } if (e.state==="yes") ev = e.data||{}; }
    const nd = n.state==="yes" ? (n.data||{}) : null;
    L = {exists:!!(nd || ev), cause:immCauseOf(nd) || immCauseOf(ev), guessed:false};
    IMM_LEGACY.set(keptId, L);
  }
  if (!L.exists) return {ok:true, old:false};
  /* cause not readable: it covers the first cause only. Round 2b W6: when the first cause can't be worked out either, it
     covers NOTHING (a possible duplicate notice is safer than none); worked out again on the next call. */
  if (!L.cause){ L.cause = immFirstCause(keptId); L.guessed = true; }
  return {ok:true, old:L.cause===causeId};
}
async function hzrImmKeptTell(keptId, r, p, jobId, cur, bg){
  const cause = String(r.id), ikey = keptId+"|"+cause;
  let nid = immNidOf(keptId, cause); if (NOTE_LOGGED.has(nid)) return "before";
  cur = cur || {};
  /* Round 1n W1/W3: the actor is who CAUSED it — the red tag's author or the person who closed the report (from p), and
     the event time is when that happened; the person using the app now / now only when p has none. */
  const ctx = p.status==="closed" ? pendCtx({by:p.closedBy, byId:p.closedById}, p.closedAt) : pendCtx({by:p.taggedBy, byId:p.taggedById}, pendIso(p.linkedLaterAt) || p.taggedAt); /* round 1p: later link → when the link was saved */
  const jid = cur.jobId || jobId || null, ref = jobById(jid)?.refNumber || "a job";
  /* D10: is there an old-format record for this kept report, and does it cover this cause? (read once per page) */
  if (!IMM_NID.has(ikey)){
    if (bg && !noteDue(nid)) return false;
    const lg = await immLegacyFor(keptId, cause, jid);
    /* Round 2f W2: a failed READ (old record check) is never a refusal of the notice or the line: hard=false, and when a kept
       line already waits for this report (notice confirmed before) nothing is said and the state is kept (kind null).
       Round 2g S1: only a line of THIS cause counts — this id, or the old-format line when it is for this same cause (its own
       record says so). The old-format line of the first cause never silences a NEW cause. */
    if (!lg.ok){ const ox = HZ_IMMLOG.get("immkept_"+keptId), held = HZ_IMMLOG.has(nid) || (!!ox && ox.causeId===cause); noteFail(nid, held ? null : lg.kind, keptId, !bg || held, false); return false; }
    nid = lg.old ? "immkept_"+keptId : immNid(keptId, cause); IMM_NID.set(ikey, nid);
    if (NOTE_LOGGED.has(nid)) return "before";
  }
  const isOld = nid==="immkept_"+keptId;
  const msg = p.status==="closed"
    ? `IMMEDIATE hazard report ${keptId} on ${ref} is still OPEN — another report in its chain (${r.id}) was closed as not a hazard. A G2/G1 must review it on its own.`
    : `IMMEDIATE hazard report ${keptId} on ${ref} is still OPEN — a non-immediate red tag was written from report ${r.id}. A G2/G1 must review it.`;
  /* Round 1k: in the foreground the chain close summary (hzrCloseChain) is the one "call them now" message — no second toast. */
  const res = await notifyOnce(nid, msg, Object.assign({toRole:"managers", level:"immediate", hzReportId:keptId, causeReportId:cause}, jid?{jobId:jid}:{}), {bg, rep:keptId, noToast:!bg});
  if (!res.ok) return false;
  /* Round 1j S4: an entry the server refused (or with an expired sign-in) is not tried again in the background on this page. */
  if (bg && NOTE_RETRY.get(nid)?.refused) return res.created ? "told" : "before";
  const note = p.status==="closed"
      ? `IMMEDIATE hazard report ${keptId} left OPEN — report ${r.id} of the same chain was closed as not a hazard. Needs review by a G2/G1 on its own.`
      : `IMMEDIATE hazard report ${keptId} left OPEN — the red tag written from report ${r.id} isn't immediate. Needs review by a G2/G1.`;
  /* Round 1m W1: written with the actor taken at the start (or a stored pending entry's actor), even if the person changed
     meanwhile; recordedBy says whose device wrote it. A Reset meanwhile (pendCur): not written. */
  /* D10: the report's told flag is per report, not per cause — only an old-format id may use it to skip the server read. */
  if (!(await noteFollow(nid, res, isOld && !!cur.immKeptToldAt, ()=> !jid || (pendCur(ctx) && logEventOnce(jid, nid, "hazard", {note, hzReportId:keptId, causeReportId:cause}, bg, ctx)),
    ()=> hzrToldFlag(keptId, "immKeptToldAt")))){
    noteFail(nid, null, keptId);
    /* Round 1j W1: notice confirmed, entry missing — kept on its own retry list, whatever happens to the report later.
       Round 1l S2: not when the server refused it (pendLogPut checks that too). */
    if (!NOTE_RETRY.get(nid)?.refused) await pendLogPut(nid, Object.assign({jid, note, keptId, causeId:cause}, ctx));
  }
  return res.created ? "told" : "before";
}
/* The part of the reporter's notice for their own earlier reports closed with this one (one notice, not one per report). */
const hzrSameTxt = cc=> cc && cc.same ? ` Your ${cc.same} earlier report(s) of the same hazard were closed with it.` : "";
/* A newer update of a report that was already handled stays open: the G2/G1 managers are told once (notice
   notifications/lateupd_<report id>). The report is re-read from the server first (a cached copy or a failed read: tried
   again on the next sync). Returns "done" (notice confirmed and its timeline entry written), "sent" (notice confirmed, the
   entry not written yet — retried with the growing wait) or false (notice not confirmed). Round 1i: a notice already confirmed
   on this page still gets its missing entry when the report was handled since. form: called from the report form, which
   tells about a refusal itself (no "call them now" toast here). */
async function hzrLateUpdateTell(rep, cache, bg, form){
  if (!rep) return false;
  const nid = "lateupd_"+rep.id; if (NOTE_LOGGED.has(nid)) return "done";
  const ctx = pendCtx(); /* round 1m: mode / workspace / data taken now; round 1n W1/W3: actor + time set from the report below */
  const sent = NOTE_OK.has(nid); /* notice confirmed on this page: only the entry may be missing */
  if (!sent && !hzrOpen(rep)) return false;
  if (!sent && !hzrChain(rep, cache).some(x=> !hzrOpen(x) && hzrOlderEq(x, rep))) return false;
  if (bg && !noteDue(nid)) return sent ? "sent" : false;
  /* Round 2f W2: a failed READ of the report is never a refusal of the notice or the kept line: hard=false, and kind null
     (nothing said, state kept) when a kept line already waits for it. */
  const chk = await createCheck("hzreports/"+rep.id); if (chk.state!=="yes"){ const held = HZ_LATELOG.has(nid); if (sent || held) noteFail(nid, null, rep.id); else if (chk.state==="unknown"){ const k = writeFailKind(chk.error); noteFail(nid, k, rep.id, form, false); } return sent ? "sent" : false; }
  const cur = Object.assign({id:rep.id}, chk.data||{}); hzReportStore(rep.id, cur, {});
  if (!sent && !hzrOpen(cur)) return false;
  /* Round 1n W1/W3: the actor is the person who sent the update report, the event time its creation time (else: the
     person using the app / the tell start, as taken above). */
  if (cur.by || cur.byId){ ctx.by = String(cur.by||""); ctx.byId = cur.byId||null; }
  /* Round 1o W1: the event time is the LATER of the update's creation time and the time the older report was handled
     (red tag taggedAt / close closedAt) — the update only becomes "an update to a handled report" then. A handled time that
     is not known: the tell start (ctx.eventAt, set above). So the line never sorts above the red tag / close line. */
  { const start = ctx.eventAt;
    const hT = hzrChain(rep, cache).filter(x=> !hzrOpen(x) && hzrOlderEq(x, rep))
      .map(x=> (x.status==="tagged" ? (pendIso(x.linkedLaterAt) || pendIso(x.taggedAt)) : x.status==="closed" ? pendIso(x.closedAt) : "") || start); /* round 1p: a link saved later counts from when it was saved */
    const ev = [pendIso(cur.at), ...(hT.length ? hT : [start])].filter(Boolean).reduce((a, b)=> ts(b) > ts(a) ? b : a);
    ctx.eventAt = ev; }
  const ref = jobById(cur.jobId)?.refNumber || "a job";
  const res = await notifyOnce(nid, `Update to an already handled hazard report on ${ref} — needs review (report ${rep.id}${cur.immediate?", IMMEDIATE HAZARD":""}, by ${cur.by||"?"}): ${cur.description||""}`, Object.assign({toRole:"managers", level:cur.immediate?"immediate":"safety", byId:cur.byId||null}, cur.jobId?{jobId:cur.jobId}:{}), {bg, rep:rep.id, noToast:form});
  if (!res.ok) return false;
  /* Timeline entry not written yet (fixed id, so a retry never doubles it): looked at again later (with the wait). */
  const note = `Update to an already handled hazard report (report ${rep.id}) — left open, needs review by a G2/G1`;
  if (!(await noteFollow(nid, res, !!cur.handledChainToldAt, ()=> !cur.jobId || (pendCur(ctx) && logEventOnce(cur.jobId, nid, "hazard", {note, hzReportId:rep.id}, bg, ctx)),
    ()=> hzrToldFlag(rep.id, "handledChainToldAt")))){ noteFail(nid, null, rep.id);
    /* Round 1k W2: kept on its own retry list (and on this phone), even if the report is handled or the page reloaded. */
    if (!NOTE_RETRY.get(nid)?.refused) await pendLogPut(nid, Object.assign({jid:cur.jobId||null, note, repId:rep.id}, ctx));
    return "sent"; }
  return "done";
}
/* After a red tag is saved from a report: link the report (re-read first; a report already linked on another device is kept).
   opts.later: the retry on sync (W-4) — quiet, no timeline entry when the report can't be read or is already handled; the
   red tag's own writer is recorded as "tagged by", and who linked it later is kept too. */
async function hzReportLink(repId, hz, jobId, opts){
  if (!repId) return false;
  const later = !!opts?.later;
  const cur = await hzReportRead(repId, true);
  if (!cur){ if (jobId && !later) await logEvent(jobId, "hazard", {note:"Red tag written from a hazard report that couldn't be linked yet — it is tried again on each sync, or use “Mark linked to red tag…”.", hazardId:hz.id}); return false; }
  if (!hzrOpen(cur)){ if (jobId && !later) await logEvent(jobId, "hazard", {note:`Hazard report was already linked to another red tag by ${cur.taggedBy||"someone"} — this red tag is kept too.`, hazardId:hz.id}); return false; }
  const p = later ? {status:"tagged", hazardId:hz.id, taggedBy:hz.by||"", taggedById:hz.byId||null, taggedAt:hz.at||now(), linkedLaterBy:me()?.name||"", linkedLaterAt:now()}
    : {status:"tagged", hazardId:hz.id, taggedBy:me()?.name||"", taggedById:S.userId||null, taggedAt:now()};
  if (!(await writeDoc("hzreports/"+repId, p, true, later))) return false;
  hzReportStore(repId, cur, p);
  /* Round 1o W1: the line's event time = taggedAt (same key as a later "update to an already handled report" line, which
     then sorts after it: same event time → saved first comes first). Not for the later link (its own line time stays). */
  if (jobId) await logEvent(jobId, "hazard", Object.assign({note:`Red tag written from the hazard report by ${cur.by||"?"} — by ${p.taggedBy}${later?` (link saved later by ${p.linkedLaterBy})`:""}`, hazardId:hz.id, hzReportId:repId}, later ? {} : {eventAt:p.taggedAt}));
  const cc = await hzrCloseChain(Object.assign({id:repId}, cur), p, jobId, {quiet:later, skipUser:cur.byId||null});
  if (cur.byId) await notify(`Your hazard report on ${jobById(jobId)?.refNumber||"the job"} was checked: ${p.taggedBy} wrote the red tag.${hzrSameTxt(cc)}`, Object.assign({toUser:cur.byId, level:"safety"}, jobId?{jobId}:{}));
  return true;
}
/* W-4: on each sync, a red tag written from a report whose link failed is linked again (G2/G1 devices only).
   W5: also handled reports (red tag / not a hazard) whose OLDER chain reports are still open (a failed chain close) are closed
   again, and a newer update of a handled report is reported to the managers once. One root cache per run. */
let HZ_RELINK = false;
/* A handled report whose chain close left reports open (failed, or IMMEDIATE kept open) is checked again at most every
   10 minutes (this page only), not on every sync. */
const HZ_RECHECK = new Map(), HZ_RECHECK_MS = 10*60*1000;
/* W1 (round 1h): report id → kept IMMEDIATE report ids whose managers' notice is not confirmed yet. Only those notices are
   retried in between (with their own growing wait, see noteDue); the chain close itself keeps the 10-minute pace. */
const HZ_UNTOLD = new Map();
/* Round 1j W1: immkept_ notice id → {jid, note, keptId}: the notice is confirmed on this page but its timeline entry is not
   written yet. Retried (entry + flag only, with the growing wait) even after the kept report is closed or the chain no longer
   needs checking. Dropped only when the entry is written or the server refused it. Round 1k W2: also kept on this phone
   (pendLogPut), so a reload does not lose it. */
const HZ_IMMLOG = new Map();
/* Round 1k W2: the same for lateupd_ notices: lateupd_ notice id → {jid, note, repId} (notice confirmed, entry missing). */
const HZ_LATELOG = new Map();
/* Round 1k W2: a pending timeline entry is also kept in the phone's store (idb(): the drafts store), under the key
   "<mode>|<workspace>|~pend|<job>|~nlog:<notice id>" (pendKey). Stored: ids, the app's own entry text and who caused the
   event (by / byId) — no customer details. Round 1m W1: NOT tied to the person using the app: any person on this device loads
   it (same mode / workspace only) and retries it; the entry is always written with the stored actor (logEventOnce), plus
   recordedBy = whoever's device wrote it. Loaded again after a reload (pendLogLoad, from draftsRefresh). Removed when the
   entry is written (noteFollow) or really refused (noteFail), and on "Reset example data". Round 1l W1 (owner): it is the
   app's own safety audit data, so it is NOT deleted when the job is done — it is retried until written or really refused.
   Round 1l S3: PEND_GEN goes up on "Reset example data" — work started before it never puts an entry back. */
const PEND_LOG = "~nlog:", PEND_USER = "~pend";
let PEND_GEN = 0;
const pendLogMap = nid=> String(nid).startsWith("lateupd_") ? HZ_LATELOG : HZ_IMMLOG;
/* Round 1m W1: taken when a tell starts — the mode / workspace / data it belongs to, and the ACTOR (who caused the event).
   Round 1n W1: act = {by, byId} of the person who CAUSED the event (red tag author / closer, or the update's author); the
   person using the app now only when act has neither. W3: eventAt = when the event happened (at), else now (the tell start). */
const pendIso = v=> typeof v==="string" && Number.isFinite(ts(v)) && !isBadIso(v) ? v : "";
const pendCtx = (act, at)=>{ const sc = draftScope(); const a = act && (act.by || act.byId) ? act : {by:me()?.name||ROLE_LABELS[S.role]||"", byId:me()?.id||null};
  return {mode:sc.mode, ws:sc.ws, gen:PEND_GEN, by:String(a.by||""), byId:a.byId||null, eventAt:pendIso(at)||now()}; };
/* Round 1n S3: phone-store keys of pending entries that exist or existed on this page (PEND_HAS), and the prefixes already
   listed (PEND_LISTED) — a key not in PEND_HAS under a listed prefix can't have a copy, so it is not read. */
const PEND_HAS = new Set(), PEND_LISTED = new Set();
/* The phone-store prefix / key of pending entries (mode + workspace only, never the person). */
const pendPrefix = ()=>{ const sc = draftScope(); return draftPrefix({mode:sc.mode, ws:sc.ws, user:PEND_USER}); };
const pendKey = (jid, nid)=> pendPrefix()+encodeURIComponent(jid||"-")+"|"+encodeURIComponent(PEND_LOG+nid);
/* The entry belongs to the mode / workspace in use now and to the current example data (any person on this device). */
const pendCur = x=>{ const sc = draftScope(); return !!x && x.mode===sc.mode && x.ws===sc.ws && (x.gen===undefined || x.gen===PEND_GEN); };
/* A stored copy is usable here: same mode (draftModeOk) and workspace. */
const pendScopeOk = d=> !!d && typeof d==="object" && draftModeOk(d) && d.ws===draftWs();
/* Any pending entry (any person) with a job waiting on this device — for the memory-only note and the leave warning (S2). */
const pendAny = ()=> [...HZ_IMMLOG.values(), ...HZ_LATELOG.values()].some(x=> x && x.jid && pendCur(x));
async function pendLogPut(nid, x){
  if (x.gen!==undefined && x.gen!==PEND_GEN) return; /* S3: started before a Reset */
  /* S2: an entry already written or really refused is never put back. */
  if (NOTE_LOGGED.has(nid) || NOTE_RETRY.get(nid)?.refused) return;
  if (!pendCur(x)) return;
  const m = pendLogMap(nid), old = m.get(nid);
  /* Round 1n W2: an entry already waiting (in memory or on this phone) wins as ONE whole record: its note, report id, actor
     and event time (never a new note with the old actor). */
  let sto = await pendStored(x.jid, nid);
  if (x.gen!==undefined && x.gen!==PEND_GEN) return;
  /* Round 1o S5: another put for this notice finished while this one waited: the record now in memory (the first one)
     wins whole, and its phone key is kept. */
  { const now2 = m.get(nid); if (now2 && now2!==old && now2!==x && pendCur(now2) && now2.byId!==undefined && now2.note){ sto = pendRec(now2, nid); if (now2.skey && !x.skey) x.skey = now2.skey; } }
  if (sto) Object.assign(x, {jid:sto.jid||x.jid, note:sto.note, by:sto.by, byId:sto.byId, eventAt:sto.eventAt}, nid.startsWith("lateupd_") ? {repId:sto.repId||x.repId} : {keptId:sto.keptId||x.keptId, causeId:sto.causeId||x.causeId||null});
  if (NOTE_LOGGED.has(nid) || NOTE_RETRY.get(nid)?.refused) return;
  if (old?.skey && !x.skey) x.skey = old.skey;
  if (old?.loaded) x.loaded = true;
  /* D9: the first failed save is kept (never reset by a retry); the warnings already given are kept too. */
  x.firstFailAt = pendIso(old?.firstFailAt) || pendIso(sto?.firstFailAt) || pendIso(x.firstFailAt) || new Date(Date.now()).toISOString();
  PEND_FLAGS.forEach(f=>{ if (old?.[f] || sto?.[f]) x[f] = true; });
  if (LINE_REFUSED.has(nid)) x.refused = true; /* round 2f W3 */
  m.set(nid, x);
  pendLogNoteUpd();
  if (!x.jid) return; /* no job: no entry to write */
  try{
    if (!SAFE_ID.test(String(x.jid))) return;
    const key = pendKey(x.jid, nid);
    const api = await idb();
    if (x.gen!==undefined && x.gen!==PEND_GEN) return;
    PEND_HAS.add(key);
    await api.put("drafts", key, pendDoc(nid, x));
    /* S2/S3: written, refused or Reset while this was being stored: the copy is removed again (a delete never loses the race). */
    if (NOTE_LOGGED.has(nid) || NOTE_RETRY.get(nid)?.refused || (x.gen!==undefined && x.gen!==PEND_GEN)){ await api.del("drafts", key); draftKeyDel(key); }
    else { if (x.skey && x.skey!==key){ try{ await api.del("drafts", x.skey); draftKeyDel(x.skey); }catch(e){ console.error(e); } } x.skey = key; draftKeyAdd(key); }
  }catch(e){ console.error("pending entry store", e); }
  pendLogNoteUpd();
  /* Round 2f W3: a line the server truly refused: the office is told at once. */
  if (x.refused && !x.officeTold) pendRefusedTell(nid, x).catch(e=>console.error("missing line notice", e));
}
/* D9: the stored copy of a pending entry (ids, the app's own entry text, actor, times, warnings given — no customer data). */
const PEND_FLAGS = ["warn1Told","warn2Told","officeTold","refused"]; /* round 2f W3: refused = the server truly refused the line */
/* Round 2f W3 (plan, "Alarm details"): kept safety lines whose WRITE the server truly refused (ids, this page; the kept record
   also has refused:true, so it survives a reload). Such a line is kept (never deleted), never written again from this phone,
   and the office gets the "missing line" notice (pendwarn_<id>, the same fixed id as the 7-day one) AT ONCE to add it by hand.
   It is cleaned up as soon as it is found on the server (added by hand, or by another device) — pendWarnCheck reads it. */
const LINE_REFUSED = new Set(), PEND_RX = /^(immkept|lateupd)_/;
const PEND_CHK = new Map(), PEND_CHK_MS = 5*60*1000; /* refused line id → next server read (ms) */
/* Round 2g (plan, "Alarm details"), memory only, cleared on Reset:
   PEND_OFFICE_FAIL — kept lines whose office notice (pendwarn_<id>) the server ALSO truly refused: the person was told once.
   PEND_QUIET — refused lines where the office WAS told but this phone may read neither the line nor the office notice (both
   reads refused with a real code): a quiet banner and a read once an hour (PEND_QUIET_MS). */
const PEND_OFFICE_FAIL = new Set(), PEND_QUIET = new Set(), PEND_QUIET_MS = 60*60*1000;
const pendOfficeRefused = nid=> !!NOTE_RETRY.get("pendwarn_"+nid)?.refused;
/* W1: told ONCE, sticky. The line text is the app's own words (report ids only — no customer name or address). */
function pendOfficeFailTell(nid, x){
  if (!x || !pendOfficeRefused(nid) || PEND_OFFICE_FAIL.has(nid)) return;
  PEND_OFFICE_FAIL.add(nid);
  const ref = jobById(x.jid)?.refNumber || x.jid;
  toast(`The office could NOT be told that a safety timeline line is missing (job ${ref}) — the server refused it. Call the office now and ask them to add this line by hand: “${String(x.note||"").slice(0,160)}”`, "bad", 15000)._keep = true;
}
async function pendLineRefused(nid){
  LINE_REFUSED.add(nid);
  const x = pendLogMap(nid).get(nid);
  if (x && !x.refused){ x.refused = true; await pendSave(nid, x); }
  if (x) pendRefusedTell(nid, x).catch(e=>console.error("missing line notice", e));
  pendLogNoteUpd();
}
/* The office notice for a refused line (once; a failed send keeps the normal backoff of notifyOnce and is retried every minute
   tick). */
async function pendRefusedTell(nid, x){
  if (!x || !x.refused || x.officeTold || !x.jid || !pendCur(x) || pendLogMap(nid).get(nid)!==x) return;
  const r = await pendWarnNotify(nid, x);
  if (r.ok && pendLogMap(nid).get(nid)===x){ x.officeTold = true; await pendSave(nid, x); }
  else if (!r.ok) pendOfficeFailTell(nid, x); /* round 2g W1 */
  pendWarnBanner();
}
const pendDoc = (nid, x)=> Object.assign({mode:x.mode, ws:x.ws, at:now(), nid, jid:x.jid, note:String(x.note||""), by:x.by||"", byId:x.byId||null},
  x.eventAt?{eventAt:x.eventAt}:{}, x.keptId?{keptId:x.keptId}:{}, x.causeId?{causeId:x.causeId}:{}, x.repId?{repId:x.repId}:{},
  pendIso(x.firstFailAt)?{firstFailAt:x.firstFailAt}:{}, ...PEND_FLAGS.map(f=> x[f] ? {[f]:true} : {}));
/* S1 (round 1l): the phone's store is memory only (lost on reload) and a timeline entry is waiting: a short note on the page.
   Round 1m S2: an entry of ANY person on this device counts. */
function pendLogNoteUpd(){
  const n = document.getElementById("pendNote"); if (!n) return;
  const show = OFF_KIND==="memory" && pendAny();
  if (show && n.hidden) n.innerHTML = `${icon("alert","sm")}<div>A safety timeline entry is waiting to be saved — don't close this page.</div>`;
  n.hidden = !show;
  try{ pendWarnBanner(); }catch(e){ console.error(e); } /* D9 */
}
/* Forget a pending entry (memory and the phone's store). */
async function pendLogDel(nid){
  const m = pendLogMap(nid), x = m.get(nid); m.delete(nid); pendLogNoteUpd();
  if (!x?.skey) return;
  try{ const api = await idb(); await api.del("drafts", x.skey); draftKeyDel(x.skey); }catch(e){ console.error("pending entry delete", e); }
}
