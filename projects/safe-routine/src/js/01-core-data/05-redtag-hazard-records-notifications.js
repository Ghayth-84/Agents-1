/* ---- red tag record (version 2: the step-by-step red tag page). Older records (no rtv) keep working as before. ---- */
const isV2 = h=> !!h && h.rtv===2;
const RT_ATT_LABELS = ["Tag front","Tag back","Close-up","Far / wide","Appliance nameplate","Gas valve (closed)","Meter / main shut-off","Other"];
const TAG_PHOTO_LABELS = new Set(["Tag front","Tag back","Close-up"]);
/* Red tag description when nothing was typed and a Tag front photo is really in the stored record (owner, Dec 2026). Added
   only when the record is built (create / edit save) — never in a draft. A draft or a page that holds this text is put back
   with an empty description, and typing exactly this text counts as typing nothing. RT4: the wording of the first test build
   ("See photo of the paper tag.") never reached real records (ROADMAP "History wording"), so it is ordinary typed text. */
const RT_TAG_DESC = "(no description typed — see tag photo)";
const isTagDesc = v=> String(v||"").trim()===RT_TAG_DESC;
/* RT4: "no real text" — empty, or only the fallback text. */
const noDescTxt = v=> !String(v||"").trim() || isTagDesc(v);
/* A Tag front photo in a record's (current) attachments — uploaded, not just waiting on the phone. */
const hasFrontAtt = atts=> curAtts(atts).some(a=> a.kind==="photo" && a.label==="Tag front");
/* History / timeline words for a description set or removed by the "photo decides" rule (not typed by the editor). */
const rtAutoTxt = c=> c && c.to ? "description set automatically: see tag photo" : "description removed automatically: no Tag front photo in the record";
const NO_TAG_REASONS = {customer_conflict:"Customer conflict", refused_entry:"Refused entry", no_tag:"No tag available", had_to_leave:"Had to leave", other:"Other"};
const LEAVE_REASONS = {fight:"Fight", fire:"Fire", emergency:"Emergency", other:"Other"};
const OUTCOMES = {attached:"I attached a physical red tag", not_attached:"Unsafe — I could not attach a physical tag", none_needed:"No red tag needed"};
const TOLD_METHODS = ["In person","Phone","Email","Letter / form","Other"];
const TOLD = [
  {k:"utilityVerbal", label:"Gas utility / distributor told verbally"},
  {k:"utilityWritten", label:"Gas utility told in writing (due within 14 days)"},
  {k:"customerVerbal", label:"Homeowner / customer told verbally"},
];
const objList = a=> (Array.isArray(a) ? a : []).filter(x=>x && typeof x==="object");
/* Current (not removed) attachments of a record. */
const curAtts = a=> objList(a).filter(x=>!x.removed);
const hasTagPhoto = h=> curAtts(h.attachments).some(a=>a.kind==="photo" && TAG_PHOTO_LABELS.has(a.label));
const mainKinds = so=> ["meter","utility"].filter(k=>so && so[k]);
/* Main gas shut off (at the meter by the technician, or by the gas utility) and not yet recorded as restored.
   This stays on after the red tag is removed, until each restore is recorded. */
function mainOffKinds(h){ const so = h?.shutoff||{}, rs = h?.restored||{}; return mainKinds(so).filter(k=>!(rs[k] && stepOk(rs[k].at))); }
const mainGasOff = h=> mainOffKinds(h).length>0;
/* What is still missing on a red tag record (version 2 only). Never blocks anything: it only flags the record INCOMPLETE.
   Uses the 4-step fields too, so a step recorded later with "Record" also completes it. */
function rtMissing(h){
  if (!isV2(h)) return [];
  const m = [], add = (k, t)=> m.push({k, t});
  if (!OUTCOMES[h.tagOutcome]) add("outcome", "what happened (tag attached / not attached / not needed)");
  if (!String(h.description||"").trim()) add("hazard", "hazard description");
  if (h.tagOutcome==="none_needed") return m;
  if (h.tagOutcome==="not_attached" && (!NO_TAG_REASONS[h.noTagReason] || (h.noTagReason==="other" && !String(h.noTagNote||"").trim()))) add("outcome", "reason the tag couldn't be attached");
  if (h.tagOutcome==="attached" && !hasTagPhoto(h)) add("photos", "photo of the tag (Tag front / Tag back / Close-up)");
  const so = h.shutoff||{};
  const any = !!(so.appliance || so.meter || so.utility);
  if (!any && !so.none && !stepOk(h.gasShutOffAt)) add("shutoff", "gas shut-off");
  if (so.none && !any && !String(so.noneReason||"").trim()) add("shutoff", "reason the gas was not shut off");
  if ((so.appliance || so.meter) && !stepOk(so.at) && !stepOk(h.gasShutOffAt)) add("shutoff", "shut-off time");
  if (so.utility && !stepOk(so.utilityAt)) add("shutoff", "time the gas utility confirmed the gas is off");
  if (!stepOk(h.distributorNotifiedAt)) add("told", "gas utility told verbally");
  if (!stepOk(h.customerInformedAt)) add("told", "homeowner / customer told verbally");
  /* Round 16 C-1 (R23): a written notice to the user is required for every unsafe condition (212/01 s.13(3)(c), s.14(3)(b)).
     Missing = INCOMPLETE. It is NOT part of the R12 hard block (steps 1–3). Stored in told.copyLeft (older records keep it). */
  if (h.told?.copyLeft!==true) add("told", "written notice given to the user (required — 212/01 s.13(3)(c) / s.14(3)(b))");
  /* Round 17 (owner decision 4, R20): a notice must be affixed to the appliance for EVERY unsafe condition, immediate or not
     (212/01 s.13(3)(e), s.14(3)(d)). */
  if (h.tagOutcome==="not_attached") add("outcome", `notice affixed to the appliance (required — 212/01 ${isImmediate(h)?"s.13(3)(e)":"s.14(3)(d)"})`);
  return m;
}
const missingText = h=> rtMissing(h).map(x=>x.t).join(", ");
/* A missing item compared without its law clause (the clause changes with the hazard level — s.13 vs s.14 — while the
   missing item stays the same, e.g. on an upgrade to immediate): its key plus the text before "(required". */
const missSig = m=> m.k+":"+String(m.t).split(" (required")[0];
/* Warning label for an open red tag. */
function rtLabel(h){
  if (h.tagOutcome==="not_attached") return "UNSAFE — physical tag NOT attached, follow up";
  if (isV2(h) && rtMissing(h).length) return "RED-TAGGED — INCOMPLETE";
  if (isV2(h) && hasTagPhoto(h)) return "RED-TAGGED — tag photo on file";
  return "RED-TAGGED";
}
function incPill(h){
  if (!isV2(h)) return "";
  const t = missingText(h);
  return t ? `<span class="pill bad incpill">INCOMPLETE — ${esc(t)}</span>` : `<span class="pill ok">Complete</span>`;
}
/* Site matching: by job, appliance, or customer (+ site address when both are known). */
const normAddr = s=> String(s||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const tagAddress = h=> h.siteAddress || jobById(h.jobId)?.siteAddress || customerById(h.customerId)?.address || "";
const tagCustomer = h=> h.customerId || equipmentById(h.equipmentId)?.siteCustomerId || jobById(h.jobId)?.customerId || null;
function tagsAt(o){
  const a = normAddr(o.address);
  return S.hazards.filter(h=>{
    if (o.jobId && h.jobId===o.jobId) return true;
    if (o.equipmentId && h.equipmentId===o.equipmentId) return true;
    if (o.customerId && tagCustomer(h)===o.customerId){ const ta = normAddr(tagAddress(h)); return !a || !ta || ta===a; }
    return !o.customerId && !!a && normAddr(tagAddress(h))===a;
  });
}
function mainOffText(h){
  const so = h.shutoff||{};
  const parts = mainOffKinds(h).map(k=> k==="meter" ? `at the meter / main valve${stepOk(so.at)?" ("+fmtDate(so.at)+")":""}` : `by the gas utility${so.utilityWho?" ("+so.utilityWho+")":""}${stepOk(so.utilityAt)?" "+fmtDate(so.utilityAt):""}`);
  return `${tagAddrShown(h)||"This site"}: main gas shut off ${parts.join(" and ")}. Restoring it must be recorded on the red tag.`;
}
/* Where a red tag record is shown: its job (Safety tab) if this person can open it, else the appliance, else the customer. */
function openTag(h){
  const j = h.jobId && jobById(h.jobId);
  if (j && (isField() ? (j.technicianId===S.userId || supOnJob(j)) : jobInScope(j))) openJob(j.id, "safety");
  else if (h.equipmentId && equipmentById(h.equipmentId)) openEquipment(h.equipmentId);
  else if (canSeeCustomers() && tagCustomer(h) && customerById(tagCustomer(h))) openCustomer(tagCustomer(h));
  else toast("This red tag is on a job you can't open. Ask your Team Leader or the owner.", "bad");
}
/* Big banners: MAIN GAS OFF and each open red tag (label + INCOMPLETE pill). null if nothing to show. */
/* mini (job page, when the live bar is shown): also adds a one-line banner that a phone shows instead of the full ones
   (CSS); tapping it opens the job's Safety tab. The full banners stay on wider screens. */
function siteBanners(list, mini){
  const open = list.filter(tagOpen), off = list.filter(mainGasOff);
  if (!open.length && !off.length) return null;
  const w = el(`<div class="stack tight mt rtbanners${mini?" hasmini":""}"></div>`);
  if (mini){
    const txt = [open.length ? (open.length>1 ? `${open.length} RED TAGS` : "RED-TAGGED") : "", off.length ? "MAIN GAS OFF" : ""].filter(Boolean).join(" · ");
    const m = el(`<button type="button" class="rtban mini" role="alert" aria-label="${esc(txt)} — open the Safety tab">${icon(off.length?"flame":"tag")}<b class="big">${esc(txt)}</b><span class="rtmore">Safety ${icon("chev","sm")}</span></button>`);
    m.addEventListener("click", mini);
    w.appendChild(m);
  }
  if (off.length) w.appendChild(el(`<div class="rtban gasoff" role="alert">${icon("flame")}<div><b class="big">MAIN GAS OFF</b>${off.map(h=>`<div>${esc(mainOffText(h))}</div>`).join("")}</div></div>`));
  open.forEach(h=>{
    const b = el(`<div class="rtban" role="alert" tabindex="0">${icon("tag")}<div style="min-width:0"><b class="big">${esc(rtLabel(h))}</b><div>${esc(h.equipmentId?equipmentLabel(equipmentById(h.equipmentId)):"No appliance linked")} · ${esc(tagAddrShown(h))}</div><div class="hint">${esc(h.description||"(no description yet)")}</div>${incPill(h)?`<div style="margin-top:4px">${incPill(h)}</div>`:""}</div></div>`);
    const go = ()=>openTag(h); b.addEventListener("click", go); b.addEventListener("keydown", e=>{ if (e.key==="Enter") go(); });
    w.appendChild(b);
  });
  return w;
}
/* ---- hazard reports (R32, round 17): a G3 reports a hazard to the supervisor; a G2/G1 writes the red tag from it. ---- */
const hzrOpen = r=> !!r && r.status==="open";
/* W5: a report sent again as an update of an earlier one (followUpOf) is one chain with it. The chain is known by its first
   report's id (an earlier report that isn't loaded counts by its id). */
function hzrRoot(r, cache){
  if (cache && r && cache.has(r.id)) return cache.get(r.id);
  let x = r; const seen = new Set();
  let k = null;
  while (x && x.followUpOf && !seen.has(x.id)){ seen.add(x.id); const p = objList(S.hzreports).find(y=>String(y.id)===String(x.followUpOf)); if (!p){ k = String(x.followUpOf); break; } x = p; }
  if (k===null) k = x ? x.id : null;
  if (cache && r) cache.set(r.id, k);
  return k;
}
/* The other reports of r's chain (any status). cache: an optional Map id → root (one per sync, so a scan isn't N×M²). */
const hzrChain = (r, cache)=>{ const k = hzrRoot(r, cache); return objList(S.hzreports).filter(x=> x.id!==r.id && hzrRoot(x, cache)===k); };
/* An OPEN report of r's chain that is newer than r (the newest one), or null. A newer update must be checked on its own: it is
   never closed with an older report, and the older report's actions wait for it. */
/* Order inside a chain: by the followUpOf links (an update is newer than the report it updates, whatever the phones' clocks
   say). Only two reports where neither is an update of the other (e.g. two updates of the same report) go by their times. */
function hzrIsAnc(a, b){
  if (!a || !b) return false;
  let x = b; const seen = new Set(), all = objList(S.hzreports);
  while (x && x.followUpOf && !seen.has(x.id)){ seen.add(x.id); if (String(x.followUpOf)===String(a.id)) return true; x = all.find(y=>String(y.id)===String(x.followUpOf)); }
  return false;
}
/* Link order of x against r: -1 x is older (an earlier report of r), 1 x is newer, 0 not linked — or a cycle in the links
   (each an "update" of the other, bad data): then the links are ignored and the times decide, so no card is locked for ever. */
const hzrLinkOrd = (x, r)=>{ const a = hzrIsAnc(x, r), b = hzrIsAnc(r, x); return a && b ? 0 : a ? -1 : b ? 1 : 0; };
const hzrNewer = (x, r)=>{ const o = hzrLinkOrd(x, r); return o ? o>0 : ts(x.at) > ts(r.at); };
const hzrOlderEq = (x, r)=>{ const o = hzrLinkOrd(x, r); return o ? o<0 : ts(x.at) <= ts(r.at); };
const hzrNewerOpen = (r, cache)=> !r ? null : hzrChain(r, cache).filter(x=> hzrOpen(x) && hzrNewer(x, r)).sort((a,b)=> hzrNewer(a, b) ? -1 : hzrNewer(b, a) ? 1 : 0)[0] || null;
/* Show report x: its card on this page, or its job's Safety tab. */
function hzrGoTo(x){
  const sel = `[data-hzr="${(window.CSS && CSS.escape) ? CSS.escape(String(x.id)) : String(x.id)}"]`;
  let c = $(sel);
  if (!c && x.jobId && jobById(x.jobId)){ openJob(x.jobId, "safety"); c = $(sel); }
  if (!c){ toast(`Report ${x.id} isn't shown here — open job ${jobById(x.jobId)?.refNumber||"of the report"}, Safety tab.`, "bad"); return; }
  c.scrollIntoView({block:"center"}); c.setAttribute("tabindex", "-1"); c.focus({preventScroll:true});
}
/* W5: open reports of one chain count once (the newest open one is kept); closed / tagged ones are all kept. Counting and
   banners only — the trade-change guard counts every report (jobGasOwn no longer counts reports — R39c W4). */
function hzrOnce(list){
  const best = new Map();
  list.forEach(r=>{ if (!hzrOpen(r)) return; const k = hzrRoot(r), b0 = best.get(k); if (!b0 || ts(r.at)>ts(b0.at)) best.set(k, r); });
  return list.filter(r=> !hzrOpen(r) || best.get(hzrRoot(r))===r);
}
/* Reports linked to a job, an appliance or a customer (any status; filter with hzrOpen). all=true: every report of a chain
   (the job's Safety tab shows each card with its link). */
function hzReportsAt(o, all){
  const list = objList(S.hzreports).filter(r=> (o.jobId && r.jobId===o.jobId) || (o.equipmentId && r.equipmentId===o.equipmentId) || (o.customerId && r.customerId===o.customerId));
  return all ? list : hzrOnce(list);
}
/* Open reports this person follows: their own, or on jobs they can open (field: own job or named supervisor; office: scope). */
const hzReportsMine = ()=> hzrOnce(objList(S.hzreports).filter(r=>{ const j = jobById(r.jobId); return hzrOpen(r) && (r.byId===S.userId || (!!j && (isField() ? (j.technicianId===S.userId || supOnJob(j)) : jobInScope(j)))); }));
/* W-8 (round 17b): open jobs that fail the G3 supervision safety item (e.g. made before round 17). kind "old" = old
   indirect / general supervision that now needs the G3 task type and its sign-off. */
function g3SupProblems(){
  return S.jobs.filter(j=>!isClosed(j) && jobInScope(j)).map(j=>({j, issue:g3SupIssue(j)})).filter(x=>x.issue)
    .map(x=>Object.assign(x, {kind: supValid(x.j) && supNorm(x.j.supervisionType)==="general" && !x.j.firstActivation ? "old" : "none"}));
}
const g3SupTitle = x=> x.kind==="old" ? `${x.j.refNumber}: old indirect supervision needs task type + sign-off` : `${x.j.refNumber}: G3 on gas job without valid supervisor`;
function g3SupFix(j){ openJob(j.id); if (can.editJob(j) && !isClosed(j)) openJobForm(j); }
/* Review R39b S4 (Claude's choice): office warning — an open gas-rule job (not closed or canceled) assigned to a technician with
   a gas licence but no TSSA number (e.g. assigned before R39, or the number removed later: schedCheck blocks only a new
   assignment or an edit). Office roles only (owner, dispatcher, supervisor) — a technician never sees another person's warning. */
const ASSIGN_NO_TSSA = "Assigned tech has no TSSA number — reassign";
const jobTechNoTssa = j=>{ if (!j || !["owner","dispatcher","supervisor"].includes(S.role) || isClosed(j) || j.canceled || !j.technicianId || !gasRules(j)) return false;
  const t = userById(j.technicianId); return !!t && !tssaOk(t); };
const techNoTssaPill = j=> jobTechNoTssa(j) ? `<span class="pill bad" data-technotssa>${esc(ASSIGN_NO_TSSA)}</span>` : "";
/* Big banner: "Hazard reported — waiting for G2/G1" (one per open report). null if none. */
function hzReportBanners(list){
  const open = list.filter(hzrOpen);
  if (!open.length) return null;
  const w = el(`<div class="stack tight mt rtbanners" data-hzrban></div>`);
  open.forEach(r=>{
    const b = el(`<div class="rtban" role="alert" tabindex="0">${icon("alert")}<div style="min-width:0"><b class="big">HAZARD REPORTED — WAITING FOR G2/G1</b><div>${esc(r.immediate?"Immediate hazard (reported)":"Not immediate (reported)")} · ${esc(r.equipmentId?equipmentLabel(equipmentById(r.equipmentId)):"No appliance linked")} · ${esc(repAddrShown(r))}</div><div class="hint">${esc(r.description||"")} — ${esc(r.by||"?")} (G3) · ${esc(fmtDate(r.at))}</div></div></div>`);
    const go = ()=>{ const j = jobById(r.jobId); if (j && (isField() ? (j.technicianId===S.userId || supOnJob(j)) : jobInScope(j))) openJob(j.id, "safety"); else toast("This report is on a job you can't open. Ask your Team Leader or the owner.", "bad"); };
    b.addEventListener("click", go); b.addEventListener("keydown", e=>{ if (e.key==="Enter") go(); });
    w.appendChild(b);
  });
  return w;
}
/* Text warnings for the job form (warn only — the job can still be created). */
function siteWarnings(o){
  const list = tagsAt(o), out = [];
  list.filter(mainGasOff).forEach(h=> out.push("MAIN GAS OFF — "+mainOffText(h)));
  list.filter(tagOpen).forEach(h=> out.push(`${rtLabel(h)}: ${h.equipmentId?equipmentLabel(equipmentById(h.equipmentId)):"no appliance linked"} at ${tagAddrShown(h)||"this site"} — ${h.description||"(no description)"}.${isV2(h)&&rtMissing(h).length?" INCOMPLETE — "+missingText(h)+".":""} You can still create the job.`));
  return out;
}
/* R35 (owner decision, round 18b): gas safety INFO on every path. An open red tag, an open (pending) hazard report or MAIN GAS OFF
   at the same job / appliance / customer (+ site address) / address is shown as information on jobs of every path, in the job
   form and in the calendar sheet. Info only: it never blocks non-gas work, and no gas action is offered from it. */
function hzReportsNear(o){
  const a = normAddr(o.address);
  return hzrOnce(objList(S.hzreports).filter(r=> hzrOpen(r) && ((o.jobId && r.jobId===o.jobId) || (o.equipmentId && r.equipmentId===o.equipmentId)
    || (o.customerId && r.customerId===o.customerId && (()=>{ const ra = normAddr(r.siteAddress); return !a || !ra || ra===a; })())
    || (!o.customerId && !!a && normAddr(r.siteAddress)===a))));
}
const GAS_INFO_HEAD = "Gas safety warning at this address:";
const GAS_INFO_TAIL = "(gas work only by licensed gas technicians)";
/* ex (W2, round 18c): {tags:Set, reps:Set} of ids already shown in the job's own banners — left out here. */
function gasSafetyInfo(o, ex){
  const list = tagsAt(o).filter(h=> !ex?.tags?.has(h.id)), out = [], eqName = id=> id ? equipmentLabel(equipmentById(id)) : "no appliance linked";
  list.filter(mainGasOff).forEach(h=> out.push("MAIN GAS OFF — "+mainOffText(h)));
  list.filter(tagOpen).forEach(h=> out.push(`open red tag (${rtLabel(h)}) — ${eqName(h.equipmentId)} at ${tagAddrShown(h)||"this site"} — ${h.description||"(no description)"}`));
  hzReportsNear(o).filter(r=> !ex?.reps?.has(r.id)).forEach(r=> out.push(`hazard reported, waiting for a G2/G1 — ${eqName(r.equipmentId)} at ${repAddrShown(r)||"this site"} — ${r.description||"(no description)"}`));
  return out;
}
/* The info box (null if nothing). Not clickable: no gas action is offered from it. */
function gasInfoEl(o, ex){
  const items = gasSafetyInfo(o, ex); if (!items.length) return null;
  return el(`<div class="callout mt" data-gasinfo role="note">${icon("flame","sm")}<div><b>${esc(GAS_INFO_HEAD)}</b>${items.map(x=>`<div>${esc(x)}</div>`).join("")}<div class="hint">${esc(GAS_INFO_TAIL)}. Information only — it does not block this job.</div></div></div>`);
}

/* ------------------------------ SEEN / NEW BADGES ------------------------------ */
const TRACKED = ["notes","media","materials"];
const seenKey = (jobId, sec)=> "sr_seen_"+(S.userId||"x")+"_"+jobId+"_"+sec;
function sectionUnseen(jobId, sec){
  const since = ts(lsGet(seenKey(jobId,sec)) || "1970-01-01T00:00:00Z");
  return (sub(jobId)[sec]||[]).filter(it=> ts(it.at) > since && it.byId !== S.userId && it.by !== me()?.name);
}
const markSeen = (jobId, sec)=> lsSet(seenKey(jobId,sec), now());
const jobUnseen = jobId=> TRACKED.reduce((n,s)=> n+sectionUnseen(jobId,s).length, 0);

/* ------------------------------ NOTIFICATIONS ------------------------------ */
/* Round 2d W4: a D12 role notice (id <event>__r-<role>) is hidden from a person in its notTo ONLY when this page really holds
   that person's own copy (<event>__<person id>). If their own copy was refused (or not sent / not loaded), they see the role
   notice — never nothing. A two-copies case (own copy older than the newest 100) is the safe side. */
const D12_ROLE_RX = /__r-[\w-]+$/;
/* PZ4 (Claude's choice after review PZ3): "office" = owner, supervisor and dispatcher — ONE list (office notices, Mark as lost
   and its reason). The accountant is not office. */
const OFFICE_ROLES = ["owner","supervisor","dispatcher"];
/* PZ4: the pause, 3-day and Forward notices name the teams they are for (teamIds: every team of the technician — after a
   Forward, of the old and the new one; a PZ3 pause notice has one teamId). Seen by the owner and the dispatchers / supervisors
   who manage one of those teams; none listed, or none of them exists any more: the whole office. The job's named supervisor
   always sees them (their own copy <id>_sup, or the role notice when that copy is not here). */
const PZ_NOTE_KINDS = ["pause","pause3d","forward"];
const noteTeams = n=> Array.isArray(n.teamIds) ? n.teamIds.filter(x=>typeof x==="string" && x) : (typeof n.teamId==="string" && n.teamId ? [n.teamId] : []);
function myNotifs(){
  let held = null;
  const ownHeld = n=>{
    if (PZ_NOTE_KINDS.includes(n.kind) && typeof n.id==="string"){ held = held || new Set(S.notifications.map(x=>x && x.id)); return held.has(n.id+"_sup"); }
    if (n.kind!=="d12" || typeof n.id!=="string") return true;
    /* Round 2e: the id ends with "__r-"+toRole → cut exactly that ending (an event id holding "__r-" itself stays whole);
       otherwise the old pattern (fallback). */
    const suf = typeof n.toRole==="string" && n.toRole ? "__r-"+n.toRole : "";
    const base = suf && n.id.endsWith(suf) ? n.id.slice(0, -suf.length) : D12_ROLE_RX.test(n.id) ? n.id.replace(D12_ROLE_RX, "") : null;
    if (base===null) return true;
    held = held || new Set(S.notifications.map(x=>x && x.id)); return held.has(base+"__"+S.userId); };
  return S.notifications.filter(n=>{
    /* D13 (owner, Dec 2026): a SAFETY / IMMEDIATE notice is shown to everyone it is addressed to, also the person who caused it. */
    if (n.fromId && n.fromId===S.userId && !noticeLevel(n)) return false;
    if (n.toUser) return n.toUser===S.userId;
    /* Round 2c: a role notice that lists people who got their own copy of the same event (notTo) is not shown to them —
       one person, one notice per event (e.g. the job's supervisor is also one of the managers). */
    if (Array.isArray(n.notTo) && n.notTo.includes(S.userId) && ownHeld(n)) return false;
    /* PZ4: pause / 3-day / Forward notices — team-scoped (noteTeams); the job's named supervisor is never filtered out. */
    let pzTeam = false;
    if (PZ_NOTE_KINDS.includes(n.kind) && S.role!=="owner" && !(n.jobId && !!S.userId && jobById(n.jobId)?.supervisorId===S.userId)){
      const live = noteTeams(n).filter(id=> teamList().some(t=>t.id===id));
      if (live.length){ if (!managedTeams(S.userId).some(t=>live.includes(t.id))) return false; pzTeam = true; }
    }
    /* Team privacy (A-3): a role notice about a job outside this person's scope is not listed. PZ4 (Claude's choice after review
       PZ3): a Forward notice also goes to the OLD team's office — the job left their scope, the notice (job ref and names only)
       is still shown to them. */
    if (n.jobId && !(pzTeam && n.kind==="forward")){ const j = jobById(n.jobId); if (j && !jobInScope(j)) return false; }
    /* Pause build: "office" = owner, supervisor and dispatcher (one notice for the whole office). */
    if (n.toRole) return n.toRole===S.role || n.toRole==="all" || (n.toRole==="managers" && ["owner","supervisor"].includes(S.role)) || (n.toRole==="office" && OFFICE_ROLES.includes(S.role));
    return false;
  });
}
/* Round 2c (alarm details, Dec 2026): a notice OPENED on this phone counts as read here at once — also with no signal — so
   its alarm, banner and unread mark stop now; the "read" mark is sent to the server later (tried again until it works).
   The opened ids (ids only — no text, no customer data) are kept on the phone per person and mode, so a reload with no
   signal does not ring again for a notice already opened. An id is removed once the server has the read mark (or the
   notice is gone). isReadSrv = read on the server copy only. */
const OPENED_MAX = 300;
const OPENED_KEY = ()=> "sr_opened_"+mode+"_"+(S.userId||"x");
let OPENED = new Set(), OPENED_FOR = "";
function openedSet(){
  const k = OPENED_KEY();
  if (OPENED_FOR!==k){ OPENED_FOR = k; OPENED = new Set();
    try{ const a = JSON.parse(lsGet(k)||"[]"); if (Array.isArray(a)) a.forEach(id=>{ if (typeof id==="string" && SAFE_ID.test(id)) OPENED.add(id); }); }catch(e){} }
  return OPENED;
}
function openedSave(){
  if (!OPENED_FOR) return;
  if (OPENED.size > OPENED_MAX) [...OPENED].slice(0, OPENED.size-OPENED_MAX).forEach(id=>{ OPENED.delete(id); OPENED_RETRY.delete((S.userId||"x")+"|"+id); }); /* oldest first; round 2e: also its backoff entry (refused ones too) */
  if (OPENED.size) lsSet(OPENED_FOR, JSON.stringify([...OPENED])); else lsRemove(OPENED_FOR);
}
const isReadSrv = n=> (n.readBy||[]).includes(S.userId) || (n.read===true && !n.readBy);
const isRead = n=> isReadSrv(n) || (!!n && !!n.id && !!S.userId && openedSet().has(n.id));
/* Round 2c (D13 alarm details): the person who caused a notice — byId (written by the code that makes the notice); an older
   notice without it: the sender (fromId). Their own level-2 SAFETY notices are listed and marked as theirs, but do not ring,
   vibrate or pulse (they just did it). Their own IMMEDIATE notices ring as decided (D13). */
const noticeMine = n=> !!n && !!S.userId && (n.byId ? n.byId===S.userId : n.fromId===S.userId);
const ownSafe = n=> noticeLevel(n)==="safety" && noticeMine(n);
const unreadCount = ()=> myNotifs().filter(n=>!isRead(n)).length;
