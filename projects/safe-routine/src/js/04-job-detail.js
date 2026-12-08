/* ------------------------------ JOB DETAIL ------------------------------ */
function renderJob(id){
  const j = jobById(id);
  if (!j){ S.view.jobId = null; return renderDashboard(); }
  if (isField() && j.technicianId!==S.userId && !supOnJob(j)){
    /* R39g (gap closed): the LAST technician of a job that is unassigned now answers the office's waiting cancel here — the
       job reference, the visit time and the answer box only (no customer name, address or phone: the job is stopped). */
    if (ocxPending(j) && ocxTechId(j)===S.userId){
      const w = el(`<div class="jobwrap"><div class="card jobhead" data-ocxlast><h1 class="jhname">${esc(j.refNumber)}</h1><div class="hint">${esc(fmtDate(j.scheduledAt))} · no longer assigned to you. The office canceled it and asks you to confirm. Customer details are hidden.</div></div></div>`);
      const bx = ocxBox(j); if (bx) w.appendChild(bx);
      return w;
    }
    return el(`<div class="card">${emptyState("lock","This job is assigned to another technician.")}</div>`);
  }
  /* Team privacy (A-3): a job outside this person's teams is not shown. */
  if (!jobInScope(j)) return el(`<div class="card">${emptyState("lock","This job is outside your teams.")}</div>`);
  const cv = custView(j), t = userById(j.technicianId), e = equipmentById(j.equipmentId), s = sub(id);
  const closed = isClosed(j);
  const wrap = el(`<div class="jobwrap"></div>`);
  const idx = STATUSES.indexOf(j.status);
  /* Compact header (round 14): the Overview tab must fit one phone screen. The address is the Navigate button. */
  const head = el(`<div class="card jobhead">
    <div class="row between top">
      <div style="min-width:0">
        <h1 class="jhname">${esc(cv.name||"No customer")}</h1>
        <div class="jhsub row wrap">${jobPill(j)}${["high","emergency"].includes(j.priority)?prioPill(j.priority):""}${isLate(j)?`<span class="pill bad">Late</span>`:""}${j.canceled?`<span class="pill bad">Canceled</span>`:""}<span>${esc(fmtDate(j.scheduledAt))} · ${esc(cap(j.jobType))}</span></div>
      </div>
      <div class="row" id="headActions"></div>
    </div>
    <div class="jhrow${cv.canCall?" hascall":""}">
      ${cv.canNav?`<a class="pillbtn jhnav" href="${esc(cv.navUrl)}" target="_blank" rel="noopener noreferrer" title="Navigate to ${esc(cv.address)}">${icon("nav","sm")} <span class="jhaddr">Navigate · ${esc(cv.address)}</span></a>`
        :`<span class="pillbtn static jhnav" title="${esc(cv.why)}">${icon("pin","sm")} <span class="jhaddr">${esc(cv.address||"No address")}</span></span>`}
      ${cv.canCall?`<a class="pillbtn" href="${esc(cv.tel)}" data-call>${icon("phone","sm")} ${esc(cv.phone||"Call customer")}</a>`:""}
      ${e?`<a class="pillbtn" href="#" id="eqLink">${icon("box","sm")} ${esc(equipmentLabel(e))}</a>`:`<span class="pillbtn static faint">${icon("box","sm")} No equipment linked</span>`}
      ${!isField()?`<span class="pillbtn static">${t?avatar(t,"sm")+" "+esc(t.name):`<span class="pill warn">Unassigned</span>`}</span>`:""}
      <span class="pillbtn static" data-trade>${pathBadge(j)} ${esc(THEMES[j.requiredTrade]?.label||j.requiredTrade||"—")}</span>
      ${gasLicRules(j)?`<span class="pillbtn static" data-need>${icon("shield","sm")} Needs ${esc(needOf(j))}${j.supervisorId?` · supervisor ${esc(firstName(userById(j.supervisorId)?.name||"?"))} (${supTypeOk(j.supervisionType)?supNorm(j.supervisionType):"type not set"})`:""}${j.firstActivation?" · first activation":""}${supMissing(j)?` · <b style="color:var(--bad)">supervision issue</b>`:""}</span>`:""}
    </div>
    ${cv.why?`<div class="hint" data-custwhy style="margin-top:4px">${icon("lock","sm")} ${esc(cv.why)}</div>`:""}
    ${cv.accessNotes?`<div class="note" data-access style="margin-top:6px;white-space:pre-wrap"><b>Access notes:</b> ${esc(cv.accessNotes)}</div>`:""}
    <div class="steps" aria-label="Progress">${STATUSES.map((st,i)=>`<div class="s ${i<idx||closed?"done":i===idx?"cur":""}"><div class="bar"></div><div class="lb">${esc(STATUS[st].label)}</div></div>`).join("")}</div>
  </div>`);
  $("#eqLink", head)?.addEventListener("click", ev=>{ ev.preventDefault(); openEquipment(e.id); });
  const ha = $("#headActions", head);
  if (can.editJob(j) && !closed){ const b = el(`<button class="btn sm" aria-label="Edit job" title="Edit job">${icon("pencil","sm")}<span class="edl"> Edit</span></button>`); b.addEventListener("click", ()=>openJobForm(j)); ha.appendChild(b); }
  wrap.appendChild(head);

  if (closed) wrap.appendChild(el(`<div class="lock">${icon("lock")}<span><b>Closed and read-only.</b> ${ocxIsOffice(j) ? `Canceled by the office (${esc(j.canceled.by||"office")})` : `Approved by ${esc(j.review?.by||"supervisor")}`}${j.closedAt?" on "+esc(fmtDateOnly(j.closedAt)):""}. Nothing can be added or changed. Everything in this job stays private to the trade team.</span></div>`));
  if (!closed && j.review?.decision==="sent_back" && j.status==="working") wrap.appendChild(el(`<div class="callout bad mt">${icon("undo")}<div><b>Sent back by ${esc(j.review.by)} · ${esc(ago(j.review.at))}</b><div>${esc(j.review.reason||"")}</div></div></div>`));
  /* Pause build: the handover note and "left in this state" first; who forwarded it; work still on a phone. */
  if (!closed){ const pb = pauseBox(j); if (pb) wrap.appendChild(pb); const fb = forwardBox(j); if (fb) wrap.appendChild(fb); const ub = unsentBanner(j); if (ub) wrap.appendChild(ub); }
  const hz = jobHazards(j), gasR = gasRules(j);
  /* The live bar (another job is active) is shown above this page: on a phone the banners shrink to one line. */
  const liveShown = (()=>{ const a = activeJob(); return !!a && a.id!==j.id; })();
  /* R34: red tag / hazard report banners are gas records — shown on gas-rule jobs only. */
  const bTags = gasR ? tagsAt({jobId:j.id, equipmentId:j.equipmentId, customerId:j.customerId, address:j.siteAddress}) : [], bReps = gasR ? hzReportsAt({jobId:j.id, equipmentId:j.equipmentId}) : [];
  if (gasR){ const bn = siteBanners(bTags, liveShown ? ()=>{ S.view.jobTab = "safety"; renderMain(); scrollMainTop(); } : null); if (bn) wrap.appendChild(bn); }
  if (gasR){ const rb = hzReportBanners(bReps); if (rb) wrap.appendChild(rb); }
  /* Round 17b (W-2 / W-3): hazard reports (or a G3's older red tag drafts) saved on this phone for this job — not sent yet. */
  if (S.view.jobTab!=="safety") hzSavedEls(j).forEach(x=>{ x.classList.add("mt"); wrap.appendChild(x); });
  /* R34: path notes — no-licence path (no licensed work under it); electrical / plumbing (rules not configured yet). */
  { const pn = pathNoteEl(jobPath(j), j); if (pn) wrap.appendChild(pn); }
  /* R35: gas safety info at this address on a non-gas job (info only). W2 (round 18c): a gas job shows the full banners above,
     plus this info for nearby reports / red tags (same customer + address, or address) not already in those banners. */
  { const gi = gasInfoEl({jobId:j.id, equipmentId:j.equipmentId, customerId:j.customerId, address:j.siteAddress}, gasR ? {tags:new Set(bTags.map(h=>h.id)), reps:new Set(bReps.map(r=>r.id))} : null); if (gi) wrap.appendChild(gi); }

  /* R39d: office cancel / cancel request / "OK, received" (ocxBox). */
  { const ob = ocxBox(j); if (ob) wrap.appendChild(ob); }
  // primary action bar
  const bar = el(`<div class="actionbar mt mobile-sticky jobbar"></div>`);
  if (soloCanFinish(j) || can.advance(j)){
    /* Solo: "Finish & close" is the self-approval (approveJob with all safety hard blocks). */
    const fin = soloCanFinish(j), label = fin ? "Finish & close" : STATUS[j.status].next;
    const b = el(`<button class="btn ${fin||j.status==="working"?"primary":"go"} lg" ${fin?"data-online":""}>${icon(fin||j.status==="working"?"send":"chev")} ${esc(label)}</button>`);
    b.addEventListener("click", withBusy(b, ()=>advanceJob(j))); bar.appendChild(b);
  } else if (ocxAdvBlocked(j)) bar.appendChild(ocxAdvNoEl(j, false));
  if (can.sendBack(j)){
    const r = el(`<button class="btn danger lg" data-sendback>${icon("undo")} Send back</button>`); r.addEventListener("click", ()=>sendBackJob(j));
    /* Owner decision (R39c): a G3+ with a number (not G2/G1) sends back but does not approve — told why. */
    if (!can.approve(j)) bar.append(el(`<span class="hint" data-apprnolic>${esc(approveLicMsg(me()))}</span>`), r);
    else if (cantSelfApprove(j)) bar.append(el(`<span class="hint selfhint" title="${esc(SELF_APPROVE_MSG)}"><span class="long">${esc(SELF_APPROVE_MSG)}</span><span class="short">${esc(SELF_APPROVE_SHORT)}</span></span>`), r);
    else { const a = el(`<button class="btn go lg" data-online>${icon("check")} Approve &amp; close</button>`); a.addEventListener("click", withBusy(a, ()=>approveJob(j))); bar.append(a, r); }
  }
  if (!closed && j.status==="completion_review" && !can.sendBack(j)){
    bar.appendChild(el(`<span class="pill teal">Waiting for a supervisor to review</span>`));
    /* An owner / supervisor who may not approve or send back this gas job is told why (notes stay open: can.note). */
    if (["owner","supervisor"].includes(S.role) && jobInScope(j) && !sendBackLicOk(me(), j)) bar.appendChild(el(`<span class="hint" data-apprnolic>${esc(sendBackLicMsg(me()))}</span>`));
  }
  if (canResume(j)){ const b = el(`<button class="btn primary lg" data-resume data-online>${icon("chev")} Resume</button>`); b.addEventListener("click", withBusy(b, ()=>resumeJob(j))); bar.appendChild(b); }
  if (!closed && isField() && !isSolo() && j.technicianId===S.userId){ const h = el(`<button class="btn lg helpbtn" aria-label="Ask supervisor" title="Ask supervisor">${icon("lifebuoy")}<span>Ask supervisor</span></button>`); h.addEventListener("click", ()=>openHelpForm(j)); bar.appendChild(h); }
  if (bar.children.length) wrap.appendChild(bar);
  /* Pause / Forward (the assigned technician, or a G2+ acting for a G3 — g3Proxy; Forward not for Solo, paused jobs only). Their
     own row, so the sticky bar keeps its size. Online only (no outbox yet): disabled without signal. */
  if (canPause(j) || canForward(j)){
    const pz = el(`<div class="actionbar mt pzbar"></div>`);
    if (canPause(j)){ const b = el(`<button type="button" class="btn" data-pause data-online>${icon("clock","sm")} Pause job</button>`); b.addEventListener("click", ()=>pauseJobForm(j)); pz.appendChild(b); }
    if (canForward(j)){ const b = el(`<button type="button" class="btn" data-forward data-online>${icon("send","sm")} Forward</button>`); b.addEventListener("click", ()=>forwardJobForm(j)); pz.appendChild(b); }
    wrap.appendChild(pz);
  } else if (pzG3Own(j)){
    /* Company rule (see g3NoDecide): the G3 (or a technician with no valid gas licence for this job) sees the buttons, disabled,
       with the reason. A hazard report stays open to a G3 (g3Reporter). */
    const sup = userById(j.supervisorId), isG3 = licOf(me())==="G3";
    wrap.appendChild(el(`<div class="actionbar mt pzbar" data-pzg3>${isPaused(j)
      ? `<button type="button" class="btn" data-resume disabled title="${esc(PZ_G2_MSG)}">${icon("chev","sm")} Resume</button><button type="button" class="btn" data-forward disabled title="${esc(PZ_G2_MSG)}">${icon("send","sm")} Forward</button>`
      : `<button type="button" class="btn" data-pause disabled title="${esc(PZ_G2_MSG)}">${icon("clock","sm")} Pause job</button>`}
      <span class="hint" data-pzg3why>${isSolo() ? `${esc(PZ_G2_MSG)} — Solo gas work is not allowed for this account (R27). A Solo has no supervisor or office to decide it for you: see the note on Today.` : `${esc(PZ_G2_WHO(sup))} (company rule: ${isG3 ? "a G3 is a helper" : fieldLicOk(me()) && !tssaOk(me()) ? "no TSSA certificate number recorded (R39) counts like a G3" : "no valid gas licence for this job counts like a G3"}).${g3Reporter(j) ? " You can still report a hazard." : ""}`}</span></div>`));
  } else if (isPaused(j) && !canResume(j) && pzOfficeNoLic(j)){
    /* PZ4 (decision (a)): an owner / supervisor below G2 can't Resume a gas-rule job — said why. */
    wrap.appendChild(el(`<div class="actionbar mt pzbar" data-pzresnolic><span class="hint">${hasLic(me(), SAFETY_LIC) && !tssaOk(me()) ? esc(TSSA_MSG) : "Resume needs G2 or higher (company rule: a G3 or unlicensed person decides nothing on a gas job) — a licensed supervisor resumes it, or reassign the job."}</span></div>`));
  }

  const leakOn = leakTabOn(j); /* a failed result stays reachable for a re-test */
  const tabs = [["overview","Overview","home"],["tasks","To-do","list"],["readings",jobPath(j)==="nolicence"?"Checks":"Readings","gauge"],["notes","Notes","pencil","notes"],["media","Photos","image","media"]]
    .concat(leakOn?[["leak","Leak test","droplet"]]:[])
    .concat([["materials","Materials","receipt","materials"]]).concat(gasR || jobGasDraft(j) || rtStartAny(j) || g3Reporter(j)?[["safety","Red tag / Safety","tag"]]:[]).concat([["completion","Checklist","clipboard"]])
    .concat(s.help.length?[["help","Help","lifebuoy"]]:[])
    .concat([["timeline","Timeline","history"]]);
  if (!tabs.some(t=>t[0]===S.view.jobTab)) S.view.jobTab = "overview";
  /* The tab row stays at the top of the page while a long tab (timeline, notes) scrolls. */
  const tb = el(`<div class="tabs jobtabs" role="tablist"></div>`);
  tabs.forEach(([k,label,ic,sec])=>{
    const n = sec ? sectionUnseen(id, sec).length : 0;
    const extra = k==="safety" && hz.length ? `<span class="count">!</span>` : "";
    const b = el(`<button role="tab" class="${S.view.jobTab===k?"active":""}">${icon(ic,"sm")} ${esc(label)}${n?`<span class="count">${n}</span>`:""}${extra}</button>`);
    b.addEventListener("click", ()=>{ S.view.jobTab = k; if (sec) markSeen(id, sec); renderMain(); renderSide(); renderTabbar(); scrollMainTop();
      /* Safety tab: re-read the current user once, so the red-tag button matches the latest licence (redraws only on a change). */
      if (k==="safety") freshMe(null, {quiet:true}); });
    tb.appendChild(b);
  });
  wrap.appendChild(tb);
  const sec = (tabs.find(t=>t[0]===S.view.jobTab)||[])[3];
  if (sec) markSeen(id, sec);
  const R = {overview:jobOverview, help:jobHelp, tasks:jobTasks, readings:jobReadings, notes:jobNotes, media:jobMedia, leak:jobLeak, materials:jobMaterials, safety:jobSafety, completion:jobChecklist, timeline:jobTimeline};
  wrap.appendChild((R[S.view.jobTab]||jobOverview)(j, s));
  return wrap;
}
function equipmentLabel(e){ return e ? `${e.manufacturer||""} ${e.model||""}`.trim() + (e.type?` (${e.type})`:"") : "—"; }

/* Overview (round 14): key facts as small tiles that fit one phone screen; each opens its tab. */
function jobOverview(j, s){
  const items = completionItems(j); const done = items.filter(i=>i.ok).length;
  const todo = todoTasks(j), tdone = todo.filter(t=>t.done||t.skipped).length;
  const notes = liveNotes(s), hz = jobHazards(j), e = equipmentById(j.equipmentId);
  const openHelp = s.help.filter(h=>h.status!=="resolved").length;
  const leakOn = leakTabOn(j);
  const lk = leakResultKind(effectiveLeak(j));
  const F = [
    {k:"completion", t:"Checklist", v:`${done}/${items.length} done`, c:done===items.length?"ok":items.some(i=>!i.ok && i.safety)?"bad":"warn"},
    {k:"tasks", t:"To-do", v:todo.length?`${tdone}/${todo.length} done`:`${workLog(j).length} work item(s)`, c:todo.length && tdone<todo.length?"warn":"ok"},
    {k:"notes", t:"Notes", v:notes.length?`${notes.length} · ${notes[0].text}`:"None yet", c:notes.length?"ok":"warn"},
    {k:"media", t:"Photos", v:s.media.length?`${s.media.length} photo(s)`:"None yet", c:s.media.length?"ok":"warn"},
  ];
  if (leakOn) F.push({k:"leak", t:"Leak test", v:lk ? cap(lk==="pass"?"pass":lk==="fail"?"FAIL":lk) : j.leakTest?.status==="skipped" ? "Skipped" : "Not recorded", c:lk==="pass"||j.leakTest?.status==="skipped"?"ok":lk?"bad":"warn"});
  if (gasRules(j)) F.push({k:"safety", t:"Red tag", v:hz.length?`${hz.length} open`:"None open", c:hz.length?"bad":"ok"});
  if (s.help.length) F.push({k:"help", t:"Help", v:openHelp?`${openHelp} waiting`:"Answered", c:openHelp?"warn":"ok"});
  /* R28: a supervisor is named, or a G3 is assigned above G3 scope. Opens the supervision details and contact log. */
  if (gasLicRules(j) && (j.supervisorId || aboveScope(j))) F.push({k:"supervision", t:"Supervision", v:(j.supervisorId?`${firstName(userById(j.supervisorId)?.name||"?")} · ${supTypeOk(j.supervisionType)?supNorm(j.supervisionType):"type not set"}`:"Supervisor needed")+(supMissing(j)?" — "+g3SupIssue(j):""), c:supMissing(j)?"bad":"ok"});
  /* No equipment linked: a tile to link it (the linked unit is the button in the header). */
  if (!e && can.editJob(j) && !isClosed(j)) F.push({k:"equipment", t:"Equipment", v:"Not linked", c:"slate"});
  const g = el(`<div class="ovgrid"></div>`);
  F.forEach(f=>{
    const b = el(`<button type="button" class="fact" data-tab="${esc(f.k)}" style="--c:var(--${f.c})"><span class="fk"><i class="vdot"></i>${esc(f.t)}</span><span class="fv">${esc(f.v)}</span></button>`);
    b.addEventListener("click", ()=>{
      if (f.k==="supervision"){ supervisionSheet(j); return; }
      if (f.k==="equipment"){ if (e) openEquipment(e.id); else if (can.editJob(j) && !isClosed(j)) openJobForm(j); else toast("No equipment linked to this job."); return; }
      S.view.jobTab = f.k; renderMain(); scrollMainTop();
    });
    g.appendChild(b);
  });
  return g;
}
/* Help requests on this job (supervisor answers here). */
function jobHelp(j, s){
  const help = el(`<div class="card"><div class="card-h"><h3>Supervisor help</h3></div><div class="stack tight" id="hl"></div></div>`);
  if (!s.help.length) $("#hl", help).innerHTML = `<div class="hint">No help requested on this job.</div>`;
  s.help.forEach(h=>{
    const n = el(`<div class="note"><div class="meta">${esc(h.by)} asked · ${esc(ago(h.at))}</div>${esc(h.message)}<div data-att></div>${h.response?`<div class="callout ok" style="margin-top:8px">${icon("lifebuoy","sm")}<div><b>${esc(h.resolvedBy||"Supervisor")}:</b> ${esc(h.response)}</div></div>`:`<div class="mt"><span class="pill warn">Waiting for an answer</span></div>`}</div>`);
    { const al = attListEl(h.attachments); if (al) $("[data-att]", n).appendChild(al); }
    if (h.status!=="resolved" && ["owner","supervisor"].includes(S.role) && !isClosed(j)){ const b = el(`<button class="btn sm primary" style="margin-top:8px">Answer</button>`); b.addEventListener("click", ()=>answerHelp(j,h)); n.appendChild(b); }
    $("#hl", help).appendChild(n);
  });
  return help;
}

/* ---- status flow ---- */
/* Re-read the job before changing it. Refreshes local state; returns null (with an error toast) if it can't be read
   or its status is no longer one of `allowed` (someone else changed it). */
async function freshJob(j, allowed){
  let snap;
  try{ snap = await db.doc("jobs/"+j.id).get(); }
  catch(e){ console.error(e); toast("Couldn't check the latest version of this job. Try again.", "bad"); return null; }
  if (!snap || !snap.exists){ toast("This job no longer exists.", "bad"); return null; }
  const data = snap.data() || {};
  Object.keys(j).forEach(k=>{ if (k!=="id") delete j[k]; });
  Object.assign(j, data);
  /* R27 per job path (round 18b): a Solo user without R27 can't change a gas-rule job (red tag writes don't use freshJob). */
  if (soloGasBlocked(me(), j)){ toast(SOLO_REFUSE+" "+soloWhy(me()), "bad"); render(); return null; }
  if (allowed && !allowed.includes(j.status)){
    toast(`${j.refNumber} was changed on another device (now ${STATUS[j.status]?.label||j.status}). The screen has been refreshed — nothing was saved.`, "bad");
    render(); return null;
  }
  return j;
}
/* Review R39d W3 (R39e): a technician's record write is checked once more on the server copy RIGHT BEFORE it is written (after
   uploads etc.): refused when the job was closed or canceled by the office (waiting or closed) in the meantime. Not atomic with
   the write — SERVER RULE NEEDED LATER (real backend): no writes to a closed or office-canceled job except the technician's
   answer to the office cancel. */
async function jobWriteOk(j){
  let d = null;
  try{ const snap = await db.doc("jobs/"+j.id).get(); d = snap && snap.exists ? (snap.data()||{}) : null; }
  catch(e){ console.error(e); toast("Couldn't check the latest version of this job — nothing was saved. Try again.", "bad"); return false; }
  if (!d){ toast("This job no longer exists.", "bad"); return false; }
  if (isClosed(d) || ocxIsOffice(d)){
    Object.keys(j).forEach(k=>{ if (k!=="id") delete j[k]; }); Object.assign(j, d);
    toast(ocxIsOffice(d) && !isClosed(d) ? OCX_STOP_MSG : "This job was closed on another device — nothing was saved.", "bad"); render(); return false;
  }
  return true;
}
const OPEN_STATUSES = STATUSES.filter(s=>s!=="completed");
const EDITABLE_READING_STATUSES = STATUSES.filter(s=>s!=="completed" && s!=="completion_review");
/* Solo "Finish & close" is offered on the Solo user's own open job when it is Working, when it was canceled on site (from
   any open status — no fake status steps), or when it is waiting for review (it was submitted before the person became
   Solo, so there is no supervisor to approve it). */
const soloFinishOk = j=> !ocxIsOffice(j) && (j.status==="working" || j.status==="completion_review" || (!!j.canceled && OPEN_STATUSES.includes(j.status)));
/* A paused job is resumed first (Resume), then finished. */
const soloCanFinish = j=> isSolo() && !!j && !isClosed(j) && j.technicianId===S.userId && soloFinishOk(j) && !isPaused(j) && soloJobOk(j);
async function advanceJob(j){
  /* Solo "Finish & close" = self-approval: the same checks as approving (fresh job, fresh user, every safety item). */
  if (soloCanFinish(j)) return approveJob(j, true);
  return once("status:"+j.id, async ()=>{
    const shown = j.status;
    if (!(await freshJob(j, [shown]))) return;
    if (!roleGate(can.advance(j), isClosed(j) ? "This job is closed — nothing was changed."
      : (isField() && j.technicianId!==S.userId) ? "This job was reassigned to another technician — nothing was changed."
      : j.status==="completion_review" ? "This job is waiting for review — nothing was changed."
      : ocxIsOffice(j) ? OCX_STOP_MSG
      : isPaused(j) ? "This job is paused — tap “Resume” first. Nothing was changed."
      : "Your role can't move this job — nothing was changed.")) return;
    const idx = STATUSES.indexOf(j.status); const next = STATUSES[idx+1];
    if (!next || next==="completed") return;
    let skips = {}, skipNote = "", reqRefused = false;
    if (next==="completion_review"){
      if (!(await freshHazards({noRender:true}))) return;
      const all = completionItems(j), missing = all.filter(i=>!i.ok && !i.reminder);
      if (missing.length){ toast("Before submitting, add: "+missing.map(m=>m.label).join(", ")+".", "bad"); S.view.jobTab="completion"; render(); return; }
      /* CR1: reminders still open don't block — they are shown in one list first (the clean-up item needs a reason to skip). */
      const remOpen = all.filter(i=>!i.ok && i.reminder && i.crId);
      if (remOpen.length){ skips = await crOpenBox(remOpen, false); if (!skips){ S.view.jobTab="completion"; render(); return; } }
    }
    const patch = {status:next}; if (next==="completion_review"){ patch.submittedAt = now(); patch.submittedById = me()?.id||null; patch.submittedBy = me()?.name||""; }
    if (next==="arrived") patch.arrivedAt = now();
    /* Review R39c S-a: the first time the job reaches On site is kept (an Undo never clears it) — jobStarted. */
    if (next==="arrived" && !j.onSiteAt) patch.onSiteAt = patch.arrivedAt;
    /* Review R39d W3: the status is saved in ONE step with a fresh re-check (pzTx) — refused when the office canceled the job
       (waiting or closed), it was closed, reassigned, paused or moved on another device in the meantime. Review R39d W4: a
       submit for review while an office cancel request is open marks that request "submitted" (no longer answerable).
       SERVER RULE NEEDED LATER: no status writes to a closed or office-canceled job. */
    const techNow = j.technicianId||null;
    const r = await pzTx(j, cur=>{
      if (ocxIsOffice(cur)) return OCX_STOP_MSG;
      if (isClosed(cur) || cur.status!==shown) return `${cur.refNumber||j.refNumber} was changed on another device (now ${STATUS[cur.status]?.label||cur.status}). The screen has been refreshed — nothing was changed.`;
      if ((cur.technicianId||null)!==techNow) return "This job was reassigned to another technician — nothing was changed.";
      if (isPaused(cur)) return "This job is paused — tap “Resume” first. Nothing was changed.";
      const p = Object.assign({}, patch); if (p.onSiteAt && cur.onSiteAt) delete p.onSiteAt;
      if (next==="completion_review" && cur.cancelReq && typeof cur.cancelReq==="object" && cur.cancelReq.status==="open")
        p.cancelReq = Object.assign({}, cur.cancelReq, {status:"submitted", answer:{by:patch.submittedBy, byId:patch.submittedById, at:patch.submittedAt, submitted:true}});
      /* CR1: skip reasons + the copy of the closing reminders this job keeps (saved in the same step as the status). */
      if (next==="completion_review"){ const reqOpen = crRequiredOpen(cur); if (reqOpen){ reqRefused = true; return reqOpen; }
        const cs = crSubmitPatch(cur, skips, me()); skipNote = cs.note; Object.assign(p, cs.patch); }
      return p;
    });
    if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad"); if (reqRefused) S.view.jobTab = "completion"; render(); return; }
    await logEvent(j.id, "status", Object.assign({status:next, techId:j.technicianId||null}, skipNote ? {note:skipNote} : {}));
    if (next==="completion_review") await notify(`${me()?.name||"Technician"} submitted ${j.refNumber} for review.`, {toRole:"managers", jobId:j.id});
    if (next==="en_route") await notify(`${me()?.name||"Technician"} is on the way to ${j.refNumber}.`, {toRole:"dispatcher", jobId:j.id});
    if (next==="completion_review"){ playChime("success"); celebrate(); toast("Submitted for supervisor review."); }
    else { playChime("tap"); toastAction(`Status: ${STATUS[next].label}.`, "Undo", ()=>undoStatus(j, next, shown)); }
    render();
  });
}
/* Undo (6 s toast) for the driving / on-site / working steps only. A submit for review is never undone here (the supervisor
   sends it back). Same checks as a status change: the job is re-read and must still be in the step that is undone. */
const UNDO_STEPS = new Set(["en_route","arrived","working"]);
async function undoStatus(j, from, to){
  if (needSignal()) return; /* online only (offline round 1) */
  return once("status:"+j.id, async ()=>{
    if (!UNDO_STEPS.has(from)) return;
    if (!(await freshJob(j))) return;
    if (j.status!==from){ toast("This job has moved on since — undo isn't possible now.", "bad"); render(); return; }
    if (!roleGate(can.advance(j), isClosed(j) ? "This job is closed — nothing was changed." : ocxIsOffice(j) ? OCX_STOP_MSG : (isField() && j.technicianId!==S.userId) ? "This job was reassigned to another technician — nothing was changed." : "Your role can't move this job — nothing was changed.")) return;
    const patch = {status:to};
    if (!(await writeDoc("jobs/"+j.id, patch, true))) return;
    Object.assign(j, patch);
    await logEvent(j.id, "status", {status:to, note:`Undone (was ${STATUS[from].label})`});
    toast(`Back to ${STATUS[to].label}.`); render();
  });
}
/* Did this person work on the job? Assigned technician, the person who submitted it, or anyone who recorded
   field work on it (notes, photos, expenses, readings, leak test, red tag, or a submit). Uses the loaded sub-collections. */
const FIELD_EVENTS = new Set(["readings","leak","hazard"]);
function workedOnJob(j, userId){
  if (!userId) return false;
  if (j.technicianId===userId || j.submittedById===userId) return true;
  const s = sub(j.id);
  if (["notes","media","materials"].some(k=>(s[k]||[]).some(x=>x.byId===userId))) return true;
  return (s.events||[]).some(e=>e.byId===userId && (FIELD_EVENTS.has(e.type) || (e.type==="status" && e.status==="completion_review")));
}
/* A1 self-approval (round 18b, owner decision 3): gas-rule jobs only (gas path, or no path e.g. refrigeration). On no-licence,
   electrical and plumbing jobs the normal approval rules apply, with no gas licence needed. */
const SELF_APPROVE_MSG = "Only a G2 or G1 can approve a gas job they worked on. Another supervisor (G2 or higher) must approve.";
const SELF_APPROVE_SHORT = "Another G2+ must approve";
/* The person viewing worked on this job and isn't G2/G1: the Approve button is not shown (approveJob still checks). */
const cantSelfApprove = j=>{ const u = me(); return !!u && gasRules(j) && workedOnJob(j, u.id) && !hasLic(u, "G2"); };
/* solo=true: a Solo user's "Finish & close" on their own job (status Working). Self-approval: R27 checked on a fresh read,
   every safety item still hard-blocks, other missing items need a typed reason (saved in the timeline). */
async function approveJob(j, solo){
  solo = solo===true;
  if (needSignal()) return; /* approve / Solo finish: online only (offline round 1); every check below is unchanged */
  return once("status:"+j.id, async ()=>{
    /* The approver is fixed when the button is pressed, even if "Viewing as" changes while a box is open. */
    const approver = me();
    if (!approver){ toast("Choose who you are first.", "bad"); return; }
    /* Re-read the job, its details and the red tags, then check who may approve and what is missing. null = stop. */
    /* reread: always read again (second check). The first check skips the read if the button press already did it (requireMe). */
    const check = async (reread)=>{
      if (!(await freshJob(j, solo ? OPEN_STATUSES : ["completion_review"]))) return null;
      if (solo && (!soloFinishOk(j) || isPaused(j))){ toast(isPaused(j) ? `${j.refNumber} is paused — tap “Resume” first. Nothing was saved.` : `${j.refNumber} was changed on another device (now ${STATUS[j.status]?.label||j.status}). The screen has been refreshed — nothing was saved.`, "bad"); render(); return null; }
      if (!(await loadJobSub(j.id))){ toast("Couldn't check the latest job details. Try again.", "bad"); return null; }
      if (!(await freshHazards({noRender:true})) || !(await freshHzReports())) return null;
      /* Re-read the approver: the licence may have been lowered (or the account turned off) on another device. */
      if (!(await freshMe(approver, {once:!reread}))) return null;
      if (approver.active===false){ toast(OFF_MSG, "bad"); render(); return null; }
      if (solo){
        if (approver.role!=="solo"){ toast("Only a Solo user can finish and close their own job.", "bad"); render(); return null; }
        if (gasRules(j) && !soloEligible(approver)){ toast(SOLO_REFUSE+" "+soloWhy(approver), "bad"); render(); return null; }
        if (j.technicianId!==approver.id){ toast("This job is not yours — nothing was changed.", "bad"); render(); return null; }
      }
      else if (!["owner","supervisor"].includes(approver.role) && !namedSupApprover(approver, j)){ toast(gasRules(j) ? "Only an owner, a supervisor or the job's named G2/G1 supervisor can approve a gas job." : "Only an owner, a supervisor or the job's named supervisor can approve a job.", "bad"); render(); return null; }
      /* R39 + Claude's choice after review R39: approval / Solo finish of a gas-rule job needs G2/G1 AND the TSSA number (fresh approver). */
      if (!approveLicOk(approver, j)){ toast(approveLicMsg(approver)+" Nothing was saved.", "bad"); render(); return null; }
      const self = solo || workedOnJob(j, approver.id);
      if (self && gasRules(j) && !hasLic(approver, "G2")){ toast(SELF_APPROVE_MSG, "bad"); render(); return null; }
      const items = completionItems(j);
      const hard = items.filter(i=>!i.ok && i.safety);
      if (hard.length){ toast("Can't close — safety items can't be skipped: "+hard.map(m=>m.label).join(", ")+".", "bad"); S.view.jobTab="completion"; render(); return null; }
      /* CR1: reminders never need the "close anyway" reason (they don't block); "Required" company items do. */
      return {self, missing:items.filter(i=>!i.ok && !i.reminder), remOpen:items.filter(i=>!i.ok && i.reminder && i.crId)};
    };
    const c1 = await check(false); if (!c1) return;
    /* CR1: Solo "Finish & close" is also the submit — the reminders still open are shown first (same list as Submit for review). */
    let skips = {};
    if (solo && c1.remOpen.length){ skips = await crOpenBox(c1.remOpen, true); if (!skips){ S.view.jobTab="completion"; render(); return; } }
    let reason = null;
    if (c1.missing.length){
      reason = await promptBox("Close with items missing?", "Still missing: "+c1.missing.map(m=>m.label).join(", ")+". Say why you are closing anyway. The reason is saved in the timeline.", "Close anyway");
      if (!reason) return;
    }
    /* Check again just before writing: something may have changed while the reason was being typed. */
    const c2 = await check(true); if (!c2) return;
    if (c2.missing.some(m=>!c1.missing.some(x=>x.label===m.label))){ toast("The checklist changed while you were deciding. Check it and try again.", "bad"); S.view.jobTab="completion"; render(); return; }
    const missing = c2.missing, selfApproved = c2.self;
    if (!missing.length) reason = null;
    const review = {decision:"approved", by:approver.name||"Supervisor", byId:approver.id, at:now()};
    if (selfApproved) review.selfApproved = true;
    if (solo) review.solo = true;
    if (reason){ review.overrideReason = reason; review.overrideItems = missing.map(m=>m.label); }
    const patch = {status:"completed", closedAt:now(), review};
    if (solo){ patch.submittedAt = review.at; patch.submittedById = approver.id; patch.submittedBy = approver.name||""; }
    /* CR1: Solo — skip reasons + the copy of the closing reminders (j was re-read by check()). */
    const cs = solo ? crSubmitPatch(j, skips, approver) : null, skipNote = cs ? cs.note : "";
    if (cs) Object.assign(patch, cs.patch);
    if (!(await writeDoc("jobs/"+j.id, patch, true))) return;
    Object.assign(j, patch);
    await logEvent(j.id, "status", {status:"completed", note:(solo?"Finished and closed":"Approved and closed")+(solo?" · self-approved (Solo)":selfApproved?" · self-approved":"")+(reason?` · closed with items missing (${review.overrideItems.join(", ")}). Reason: ${reason}`:"")+(skipNote?" · "+skipNote:""), by:approver.name||"Supervisor", byId:approver.id});
    if (j.technicianId && !solo) await notify(`${patch.review.by} approved ${j.refNumber}. It's closed and in the archive.`, {toUser:j.technicianId, jobId:j.id, fromId:approver.id});
    playChime("success"); celebrate();
    toast(`${j.refNumber} closed and moved to the Archive.`); render();
  });
}
function sendBackJob(j){
  const b = el(`<form data-online>${modalHead("Send back to technician", j.refNumber)}<div class="field"><label>What needs fixing? *</label><textarea name="r" required placeholder="e.g. Add a photo of the vent termination and the manifold reading."></textarea></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn danger solid" data-online>${icon("undo","sm")} Send back</button></div></form>`);
  showModal(b);
  onSubmit(b, ()=> once("status:"+j.id, async ()=>{
    const reason = b.r.value.trim(); if (!reason){ fieldErr(b.r, "Say what needs fixing."); return; }
    if (!roleGate(["owner","supervisor"].includes(me()?.role) || supOnJob(j) || (!gasRules(j) && namedSupApprover(me(), j)), gasRules(j) ? "Only an owner, a supervisor or the job's named G2/G1 supervisor can send a gas job back." : "Only an owner, a supervisor or the job's named supervisor can send a job back.")) return;
    /* CR1e (review CR1d W1): the same send-back already on the server (same time, reason and decision, status "working") = done. */
    const late = (cur, at)=> cur.status==="working" && !!cur.review && cur.review.decision==="sent_back" && cur.review.at===at && cur.review.reason===reason;
    /* CR1e (review CR1d W1): a retry from the same form (b._sbAt set: the first try ended in "result unknown") reads the job
       first. If the first write did arrive (late), freshJob / jobGate / pzTx are skipped (freshJob would refuse: the status is
       now "working") and only the follow-up below runs. A failed read, a copy from the cache or no match → the normal path. */
    let done = false;
    const review = ()=> ({decision:"sent_back", reason, by:me()?.name||"Supervisor", at:b._sbAt});
    if (b._sbAt){ try{ const snap = await db.doc("jobs/"+j.id).get(), d = snap && snap.exists && !(snap.metadata && (snap.metadata.fromCache || snap.metadata.hasPendingWrites)) ? (snap.data()||{}) : null;
      if (d && late(d, b._sbAt)){ const live = jobById(j.id); [j].concat(live && live!==j ? [live] : []).forEach(x=>{ Object.keys(x).forEach(k=>{ if (k!=="id") delete x[k]; }); Object.assign(x, d); }); done = true; }
    }catch(e){ console.error(e); } }
    if (!done){
    if (!(await freshJob(j, ["completion_review"]))){ closeOverlay(); return; }
    if (!roleGate(sendBackLicOk(me(), j), sendBackLicMsg(me())+" Nothing was saved.")) return; /* owner decision R39c: G3+ and the number */
    if (!jobGate(j, can.sendBack)) return;
    /* CR1d (review S1): the send-back is worked out from the CURRENT server copy in one step (pzTx: a transaction when the
       database has them): the job must still be waiting for review, and the closeRem marks below come from that copy. The time
       is kept per form (b._sbAt): the pzTx late check (a database re-run, or the read after a timeout) and the retry read above
       both match on it. */
    const at = b._sbAt || (b._sbAt = now());
    /* CR1c (owner decision, review question A) + CR1d (review W1): after a send-back EVERY skipped closing reminder is asked
       again — skipped in the reminder box at submit (atSubmit), or earlier with the row's Skip button. A row skip is marked
       sentBack:true (atSubmit is left as it was, so the record stays true); crSentBackSkip: shown open again, old reason filled
       in. Ticked items stay ticked. The job is in review here, so no technician writes closeRem now. */
    const r = await pzTx(j, cur=>{
      if (cur.status!=="completion_review") return `${cur.refNumber||j.refNumber} was changed on another device (now ${STATUS[cur.status]?.label||cur.status}). The screen has been refreshed — nothing was saved.`;
      const patch = {status:"working", review:review(), sendBacks:(cur.sendBacks||0)+1};
      const rem0 = crRemOf(cur), remSb = {}; let sbMark = false;
      Object.keys(rem0).forEach(k=>{ const x = rem0[k]; if (x && typeof x==="object" && x.skipped===true && x.done!==true && x.atSubmit!==true && x.sentBack!==true){ remSb[k] = Object.assign({}, x, {sentBack:true}); sbMark = true; } else remSb[k] = x; });
      if (sbMark) patch.closeRem = remSb;
      return patch;
    }, false, cur=> late(cur, at));
    if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad"); if (r.why){ closeOverlay(); render(); } return; }
    } /* end if (!done) */
    /* CR1e: the follow-up (timeline line, notice) runs once per form. */
    if (b._sbFollow){ closeOverlay(); render(); return; } b._sbFollow = true;
    const rv = review();
    await logEvent(j.id, "sent_back", {status:"working", note:rv.reason});
    if (j.technicianId) await notify(`${rv.by} sent ${j.refNumber} back: ${rv.reason}`, {toUser:j.technicianId, jobId:j.id});
    closeOverlay(); playChime("alert"); toast("Sent back to the technician."); render();
  }));
}

/* ---- create / edit job ---- */
const refNum = r=> parseInt(String(r||"").replace(/\D/g,""),10);
function nextRef(){
  const nums = S.jobs.map(j=>refNum(j.refNumber)).filter(n=>!isNaN(n));
  return "JOB-"+(Math.max(1000, ...nums)+1);
}
/* Re-read all job refs from the db and return `wanted` if free, otherwise the next free JOB-number. null if the read fails. */
async function uniqueRef(wanted){
  let refs;
  try{ const snap = await db.collection("jobs").get(); refs = new Set(snap.docs.map(d=>String(d.data()?.refNumber||""))); }
  catch(e){ console.error(e); toast("Couldn't check existing job numbers. Try again.", "bad"); return null; }
  S.jobs.forEach(x=>refs.add(String(x.refNumber||"")));
  if (wanted && !refs.has(wanted)) return wanted;
  let n = Math.max(1000, ...[...refs].map(refNum).filter(x=>!isNaN(x)))+1;
  while (refs.has("JOB-"+n)) n++;
  return "JOB-"+n;
}
const credNum = x=> String(x||"").replace(/[\s\u200B-\u200D\uFEFF-]+/g, "").toUpperCase(); /* review R39b S1: zero-width characters too */
/* R39 round: each credential has a type, set by the owner in the team member form: "gas" → "credgas", "trade" → "credtrade",
   "other" → "cred". credGuess is ONLY the fallback for an untyped (older) credential (PZ5): "credgas" (its number = the TSSA
   number, spaces / dashes ignored; or its name says gas / TSSA / G1–G3), "cred" (the name says "driver", e.g. "Driver's
   licence G2"), else "credunk" (type unknown). On a gas-rule job "credgas" AND "credunk" refuse a Forward (safe side, as in
   PZ3); "cred" stays a warning. */
const CRED_TYPES = {gas:"Gas certificate", trade:"Trade licence", other:"Other"};
const credType = c=> c && Object.hasOwn(CRED_TYPES, c.type) ? c.type : "";
const credGuess = (u, c)=>{ if (!c) return "cred";
  if (credNum(u?.tssaCertNumber) && credNum(c.number)===credNum(u.tssaCertNumber)) return "credgas";
  const n = String(c.name||""); if (/driver/i.test(n)) return "cred";
  return /\bgas\b|\btssa\b|\bG[123]\b/i.test(n) ? "credgas" : "credunk"; };
const credKind = (u, c)=>{ const t = credType(c); return t==="gas" ? "credgas" : t==="trade" ? "credtrade" : t==="other" ? "cred" : credGuess(u, c); };
/* The form's pre-selected guess for an untyped credential ("" = no safe guess: the owner must choose). */
const credGuessType = (u, c)=>{ const k = credGuess(u, c); return k==="credgas" ? "gas" : k==="cred" ? "other" : ""; };
function techWarnings(techId, whenIso, trade, excludeId, opts){
  const out = []; const u = userById(techId); if (!u) return out;
  const t = ts(whenIso);
  /* opts.noClash: the calendar check (schedCheck) uses each job's length for overlaps instead of this 90-minute window. */
  const clash = opts?.noClash ? null : S.jobs.find(x=>x.id!==excludeId && x.technicianId===techId && !isClosed(x) && Math.abs(ts(x.scheduledAt)-t) < 90*60000);
  /* PZ3: opts.kinds (an array) gets the kind of each warning, same order ("clash" / "trade" / "cred") — schedCheck tags them. */
  const add = (m, k)=>{ out.push(m); if (Array.isArray(opts?.kinds)) opts.kinds.push(k); };
  if (clash) add(`${u.name} already has ${clash.refNumber} within 90 minutes of this time.`, "clash");
  if (trade && u.trade && u.trade!==trade) add(`${u.name}'s trade is ${THEMES[u.trade]?.label||u.trade}, not ${THEMES[trade]?.label||trade}. Confirm they hold the right licence.`, "trade");
  /* The kind of an expired credential — "credgas" / "credtrade" / "cred" by its type; "credunk" only for an untyped one whose
     name gives no safe guess (credKind, R39 round). */
  (u.credentials||[]).forEach(c=>{ if (c.expires && ts(c.expires) < t) add(`${u.name}'s ${c.name} expires before this job (${fmtDateOnly(c.expires)}).`, credKind(u, c)); });
  return out;
}
/* pre (new job only): {technicianId, scheduledAt, durationMin} from the calendar, {customerId, equipmentId} from a customer or
   an equipment page. Applied before the draft starts, so an untouched prefilled form keeps no draft, and a restore never
   changes the customer / equipment chosen here. */
function openJobForm(j, pre){
  const editing = !!j;
  const pv = !j && pre && typeof pre==="object" ? pre : {};
  /* While in review the technician and equipment are fixed. While the job (or its equipment) has an open red tag,
     the customer and equipment stay as they are. The site address can always be corrected (each change is logged). */
  const inReview = editing && j.status==="completion_review";
  /* R34: red tags are gas records — the lock applies to gas-rule jobs only. */
  const tagLock = j=> gasRules(j) && openHazards(h=>h.jobId===j.id || (!!j.equipmentId && h.equipmentId===j.equipmentId)).length>0;
  const eqLocked = inReview || (editing && tagLock(j));
  const lockWhy = inReview ? "Locked while waiting for review." : "Locked: this job or its equipment has an open red tag.";
  /* Office: only the technicians this person may assign (owner: all; dispatcher / supervisor: their teams). A current
     technician outside that list stays listed, so an unrelated edit doesn't unassign them. */
  const pickT = calTechs();
  const tech0 = j ? j.technicianId : pv.technicianId;
  const curTech = tech0 && !pickT.some(u=>u.id===tech0) ? userById(tech0) : null;
  /* A technician or equipment id that isn't loaded keeps a placeholder, so an unrelated edit doesn't unassign / unlink it. */
  const unknownOpt = id=> `<option value="${esc(id)}" selected>(unknown — ${esc(id)})</option>`;
  /* A customer that isn't loaded keeps a placeholder too, so the address can still be corrected (even while the customer is locked). */
  const custOpts = (j?.customerId && !customerById(j.customerId) ? unknownOpt(j.customerId) : "")+S.customers.slice().sort((a,b)=>String(a.name).localeCompare(b.name)).map(c=>`<option value="${esc(c.id)}" ${j?.customerId===c.id?"selected":""}>${esc(c.name)}</option>`).join("");
  /* Solo: every job is their own — the technician is always the Solo user (fixed). */
  const soloMe = isSolo() ? me() : null;
  const techOpts = soloMe ? `<option value="${esc(soloMe.id)}" selected>${esc(userLabel(soloMe))}</option>` : `<option value="">Unassigned</option>`+(curTech?`<option value="${esc(curTech.id)}" selected>${esc(userLabel(curTech))}</option>`:j?.technicianId && !userById(j.technicianId)?unknownOpt(j.technicianId):"")+pickT.map(u=>`<option value="${esc(u.id)}" ${tech0===u.id?"selected":""}>${esc(techOptLabel(u))}</option>`).join("");
  const b = el(`<form data-online>${modalHead(editing?"Edit "+j.refNumber:"New job", editing?"Changes are recorded in the job timeline.":"Fields marked * are required.")}
    <div class="fstep" data-title="Customer and address"><div class="grid g2">
      <div class="field"><label>Customer *</label><select name="customerId" required ${eqLocked?"disabled":""}><option value="">Choose…</option>${custOpts}<option value="__new">+ New customer</option></select>${eqLocked?`<div class="hint">${esc(lockWhy)}</div>`:""}</div>
      <div class="field"><label>Reference #</label><input name="refNumber" value="${esc(j?.refNumber||nextRef())}" ${editing?"readonly":""}></div>
      <div class="field newc" hidden><label>New customer name *</label><input name="newName"></div>
      <div class="field newc" hidden><label>Phone</label><input name="newPhone" type="tel"></div>
      <div class="field" style="grid-column:1/-1"><label>Service address *</label><input name="siteAddress" required maxlength="300" value="${esc(j?.siteAddress||"")}" placeholder="Street, city, province">${editing?`<div class="hint">Can always be corrected. Each change is recorded in the job timeline.</div>`:""}</div>
    </div></div>
    <div class="fstep" data-title="When, who and what"><div class="grid g2">
      <div class="field"><label>Date &amp; time *</label><input type="datetime-local" name="scheduledAt" required value="${esc(toLocalInput(j ? j.scheduledAt : validDate(pv.scheduledAt) ? pv.scheduledAt : null))}"></div>
      <div class="field"><label>Technician</label><select name="technicianId" ${inReview||soloMe?"disabled":""}>${techOpts}</select>${soloMe?`<div class="hint">Solo: your jobs are always yours.</div>`:inReview?`<div class="hint">Locked while waiting for review.</div>`:""}</div>
      <div class="field"><label>Trade *</label><select name="requiredTrade" ${editing && supLocked(j) && S.role!=="owner"?"disabled":""}>${tradeOptions(j?.requiredTrade||defaultTrade(), j?.requiredTrade)}</select><div class="hint" data-pathhint></div></div>
      <div class="field"><label>Job type *</label><select name="jobType">${JOB_TYPES.map(t=>`<option value="${t}" ${j?.jobType===t?"selected":""}>${cap(t)}</option>`).join("")}</select></div>
      <div class="field"><label>Priority *</label><select name="priority">${PRIORITIES.map(p=>`<option value="${p}" ${(j?.priority||"normal")===p?"selected":""}>${cap(p)}</option>`).join("")}</select></div>
      <div class="field"><label>Equipment</label><select name="equipmentId" ${eqLocked?"disabled":""}></select>${eqLocked?`<div class="hint">${esc(lockWhy)}</div>`:""}</div>
      <div class="field"><label>Length *</label><select name="durationMin">${durOptions(j ? durOf(j) : durOf(pv))}</select></div>
      ${supFieldsHtml(j||{}, THEMES[j?.requiredTrade||defaultTrade()]?.gas || jobGasOwn(j), editing && supLocked(j))}
      <div style="grid-column:1/-1" data-pathslot></div>
    </div></div>
    ${editing?"":`<div class="fstep" data-title="Notes and to-do"><div class="field"><label>Notes for the technician</label><textarea name="notes" placeholder="The work: what the customer reported, parts to bring…"></textarea><div class="hint">Describe the work. Don't type customer names, phone numbers or gate codes here — use the customer's fields.</div></div>
    <div class="grid g2 mt" style="align-items:end"><div class="field"><label>To-do template</label><select name="tpl"><option value="">None</option>${Object.keys(TASK_TEMPLATES).map(k=>`<option value="${esc(k)}">${esc(k)}</option>`).join("")}</select></div><div class="hint">Pick one to fill the list, then edit it.</div></div>
    <div class="field mt"><label>To-do for the technician (one per line)</label><textarea name="tasks" placeholder="Leave empty if there's nothing specific"></textarea></div></div>`}
    <div id="warn" class="stack tight mt"></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online>${editing?"Save changes":"Create job"}</button></div></form>`);
  stepWizard(b, {saveAny:editing});
  showModal(b, {wide:true});
  const f = b;
  function fillEquip(){
    const cid = f.customerId.value;
    /* The job's current equipment stays listed and chosen only for the job's own customer or the customer it belongs to;
       for any other customer "None" is chosen. */
    const keepCur = e=> e.id===j?.equipmentId && (cid===j.customerId || e.siteCustomerId===cid);
    const list = S.equipment.filter(e=>!cid || e.siteCustomerId===cid || keepCur(e));
    /* The placeholder for an equipment id that isn't loaded only belongs to the job's own customer. */
    f.equipmentId.innerHTML = `<option value="">None</option>`+(j?.equipmentId && !equipmentById(j.equipmentId) && cid===j.customerId?unknownOpt(j.equipmentId):"")+list.map(e=>`<option value="${esc(e.id)}" ${keepCur(e)?"selected":""}>${esc(equipmentLabel(e))} · ${esc(e.serial||"")}</option>`).join("");
  }
  /* The same scheduling check as the calendar (licence / R28 supervisor, overlap, team, equipment hint). */
  const chkNow = ()=> schedCheck({jobId:j?.id, techId:isSolo() ? S.userId : (f.technicianId.value||null), start:validDate(f.scheduledAt.value) ? new Date(f.scheduledAt.value).toISOString() : null, dur:Number(f.durationMin.value)||60,
    trade:f.requiredTrade.value, need:f.requiredLicence.value, equipmentId:f.equipmentId.value||null, supervisorId:f.supervisorId.value||null, supervisionType:f.supervisionType.value||null, fromTechId:j ? (j.technicianId||null) : null,
    teamId:j ? (j.teamId||null) : null, firstActivation:f.firstActivation.checked, g3Task:f.g3Task.value||null});
  function warn(){
    $$("[data-gasonly]", b).forEach(x=>{ x.hidden = !(THEMES[f.requiredTrade.value]?.gas || jobGasOwn(j)); });
    /* R34: the path of the chosen trade, and its note (no-licence / rules not configured yet). */
    { const pj = {requiredTrade:f.requiredTrade.value, technicianId:isSolo() ? S.userId : (f.technicianId.value||null), scheduledAt:validDate(f.scheduledAt.value) ? new Date(f.scheduledAt.value).toISOString() : null};
      $("[data-pathhint]", b).textContent = "Path: "+pathLabel(jobPath(pj));
      const slot = $("[data-pathslot]", b); slot.innerHTML = ""; const pn = pathNoteEl(jobPath(pj), pj); if (pn){ pn.classList.remove("mt"); slot.appendChild(pn); } }
    const chk = chkNow();
    const cid = f.customerId.value && f.customerId.value!=="__new" ? f.customerId.value : null;
    const gasF = gasRules({id:j?.id||null, gasRecords:j?.gasRecords, requiredTrade:f.requiredTrade.value});
    const sw = gasF && (cid || f.siteAddress.value.trim() || f.equipmentId.value) ? siteWarnings({customerId:cid, address:f.siteAddress.value, equipmentId:f.equipmentId.value||null}) : [];
    /* R35: a non-gas job shows the same site's gas safety items as info (never blocks). */
    const gi = !gasF && (cid || f.siteAddress.value.trim() || f.equipmentId.value) ? gasInfoEl({customerId:cid, address:f.siteAddress.value, equipmentId:f.equipmentId.value||null, jobId:j?.id||null}) : null;
    $("#warn", b).innerHTML = sw.map(x=>`<div class="callout bad" data-sitewarn>${icon("tag","sm")}<div><b>${esc(x)}</b></div></div>`).join("") + (gi ? (gi.classList.remove("mt"), gi.outerHTML) : "") + checkHtml(chk);
  }
  f.customerId.addEventListener("change", ()=>{
    const isNew = f.customerId.value==="__new"; $$(".newc", b).forEach(n=>n.hidden=!isNew);
    const c = customerById(f.customerId.value); if (c && !f.siteAddress.value) f.siteAddress.value = c.address||"";
    if (c) f.siteAddress.value = c.address||f.siteAddress.value;
    fillEquip(); warn();
  });
  ["technicianId","scheduledAt","requiredTrade","equipmentId","siteAddress","durationMin","requiredLicence","supervisorId","supervisionType","firstActivation","g3Task"].forEach(n=> f[n].addEventListener("change", warn));
  f.tpl?.addEventListener("change", ()=>{ const k = f.tpl.value; if (k && Object.hasOwn(TASK_TEMPLATES, k)) f.tasks.value = TASK_TEMPLATES[k].join("\n"); });
  fillEquip(); warn();
  const preFixed = [];
  if (!editing && pv.customerId && customerById(pv.customerId)){ f.customerId.value = pv.customerId; f.customerId.dispatchEvent(new Event("change")); preFixed.push("customerId"); }
  if (!editing && pv.equipmentId && [...f.equipmentId.options].some(o=>o.value===pv.equipmentId)){ f.equipmentId.value = pv.equipmentId; f.equipmentId.dispatchEvent(new Event("change")); preFixed.push("equipmentId"); }
  /* Values when the form was opened. On save only the fields the user changed are written, so a stale form
     doesn't undo changes made on another device meanwhile. (Time is compared at minute precision, as the form shows it.) */
  const FIELDS = ["customerId","siteAddress","scheduledAt","technicianId","requiredTrade","jobType","priority","equipmentId","durationMin","requiredLicence","supervisorId","supervisionType","firstActivation","g3Task"];
  /* Fields that change who / when / what licence: a change to any of them runs the scheduling check again after fresh reads. */
  const SCHED_F = ["scheduledAt","technicianId","durationMin","requiredLicence","supervisorId","supervisionType","requiredTrade","equipmentId","firstActivation","g3Task"];
  const formVal = k=> k==="siteAddress" ? f.siteAddress.value.trim() : k==="firstActivation" ? f.firstActivation.checked : f[k].value;
  const open0 = {}; FIELDS.forEach(k=> open0[k] = formVal(k));
  /* Offline round 1: kept on this phone (draft only — saving needs signal). A new job has no record to compare with. */
  /* W2: a new job's draft is kept per prefill (customer / equipment / calendar slot), so a draft (and the job id it tried)
     is only offered back to a form opened the same way — never into a new job for another customer. */
  const preTag = editing ? "" : ["customerId","equipmentId","technicianId","scheduledAt","durationMin"].map(k=> pv[k]==null ? "" : String(pv[k])).join(",").replace(/^,+$/, "");
  autoDraft(b, {jobId:j?.id||null, name:editing?"jobEdit":"jobNew"+(preTag?"~"+preTag:""), skip:["refNumber","tpl"], noConflict:!editing, fixed:preFixed,
    noOffer:editing && !!pre?.lateFill}); /* filled in after a late create: an older Edit draft is kept, not offered over it */
  /* Owner decision D1: a job without gas rules can't be linked to an appliance with an open red tag. Checked on red tags just
     re-read (freshHazards). m: the job as it would be saved. true = refused (message shown on the equipment field). */
  const eqTagRefused = m=>{
    if (!m.equipmentId || gasRules(m) || !openHazards(h=>h.equipmentId===m.equipmentId).length) return false;
    fieldErr(f.equipmentId, `This appliance has an open red tag. A ${THEMES[m.requiredTrade]?.label||m.requiredTrade||"non-gas"} job (no gas rules) can't be linked to it. Choose “None”, or a gas trade, so the red tag rules apply. Nothing was saved.`);
    return true;
  };
  onSubmit(b, async ()=>{
    if (!roleGate(editing ? can.editJob(j) : can.createJob(), editing ? "Your role can't change jobs." : "Your role can't create jobs.")) return;
    /* R27 per job path (round 18b): a Solo user without R27 can't create (or change a job into) a gas-rule job. */
    if (isSolo() && soloGasBlocked(me(), {requiredTrade:f.requiredTrade.value})){ fieldErr(f.requiredTrade, SOLO_REFUSE+" "+soloWhy(me())); return; }
    let customerId = f.customerId.value;
    const siteAddress = f.siteAddress.value.trim();
    if (!customerId && !f.customerId.disabled){ fieldErr(f.customerId, "Choose a customer."); return; }
    if (!siteAddress){ fieldErr(f.siteAddress, "Enter the service address."); return; }
    const when = validDate(f.scheduledAt.value); if (!when){ fieldErr(f.scheduledAt, "Enter a valid date and time."); return; }
    if (customerId==="__new"){
      const name = f.newName.value.trim(); if (!name){ fieldErr(f.newName, "Enter the new customer's name."); return; }
      /* One customer id per form (kept across retries and in the draft): a retry after a late write finds it, never a second one. */
      let c = {name, phone:f.newPhone.value.trim(), email:"", address:siteAddress, createdAt:now()};
      const cr = await createOnce(b, "cust", "cust", "customers", c, false, false, {keys:["name","phone"],
        newerMsg:"An earlier try already created this customer. Your newer customer details (name / phone) were NOT saved — the form now uses the saved customer. Correct the details on the customer's page, then press Create job."}); if (!cr.ok) return;
      customerId = cr.id; if (cr.existed && cr.data) c = cr.data;
      if (!customerById(customerId)) S.customers.push(Object.assign({id:customerId}, c));
      /* Point the form at the saved customer so a retry doesn't create a second one. */
      f.customerId.insertBefore(el(`<option value="${esc(customerId)}">${esc(c.name||name)}</option>`), f.customerId.lastElementChild);
      f.customerId.value = customerId; $$(".newc", b).forEach(n=>n.hidden=true);
      b.dispatchEvent(new Event("input")); /* the kept draft now points at the saved customer too (no second one on restore) */
      if (cr.diff?.length) return; /* W1: stop so the person sees the saved customer is used (not the newer details) */
    }
    const all = {customerId, siteAddress, scheduledAt:when.toISOString(), technicianId:isSolo() ? S.userId : (f.technicianId.value||null),
      requiredTrade:f.requiredTrade.value, jobType:f.jobType.value, priority:f.priority.value, equipmentId:f.equipmentId.value||null,
      durationMin:Number(f.durationMin.value), requiredLicence:f.requiredLicence.value, supervisorId:f.supervisorId.value||null, supervisionType:f.supervisionType.value||null, firstActivation:f.firstActivation.checked, g3Task:g3TaskOk(f.g3Task.value) ? f.g3Task.value : null};
    if (!Number.isInteger(all.durationMin) || all.durationMin<CAL_SNAP || all.durationMin>1440){ fieldErr(f.durationMin, "Choose the length of the job."); return; }
    if (!LIC_NEED.includes(all.requiredLicence)) all.requiredLicence = "G3";
    /* R34: a new job (or a changed trade) only in a path the company turned on. */
    if ((!editing || all.requiredTrade!==j.requiredTrade) && !jobTrades().includes(all.requiredTrade)){ fieldErr(f.requiredTrade, `This trade's path (${pathLabel(pathOfTrade(all.requiredTrade))}) is not turned on for the company. The owner turns paths on under Settings → Company.`); return; }
    /* Scheduling check on fresh data (company rules, teams, people, all jobs). Returns false (with the reason) to stop. */
    const schedOk = async (ci)=>{
      const fr = await calFresh([ci.techId, ci.supervisorId]); if (!fr) return false;
      const chk = schedCheck(ci, fr);
      if (chk.blocks.length){ warn(); fieldErr(/[Ss]upervis/.test(chk.blocks[0]) && !f.supervisorId.closest("[hidden]") ? f.supervisorId : f.technicianId.disabled ? f.scheduledAt : f.technicianId, chk.blocks[0]); return false; }
      return true;
    };
    if (editing){
      const touched = FIELDS.filter(k=> formVal(k)!==open0[k]);
      if (!touched.length){ draftDone(b); closeOverlay(); return; }
      if (!(await freshJob(j, OPEN_STATUSES))){ closeOverlay(); return; }
      if (!jobGate(j, can.editJob)) return;
      /* The address was edited here, and also changed on another device since the form was opened: don't replace it silently. */
      const dbAddr = String(j.siteAddress??"").trim();
      if (touched.includes("siteAddress") && dbAddr!==open0.siteAddress && dbAddr!==siteAddress){
        open0.siteAddress = dbAddr;
        fieldErr(f.siteAddress, `The address was changed on another device to ${dbAddr||"(empty)"}. Save again to replace it.`); return;
      }
      /* Same value as stored (trailing spaces, or the same minute) is not a change. */
      const same = k=> k==="siteAddress" ? dbAddr===siteAddress : k==="scheduledAt" ? !!j.scheduledAt && toLocalInput(j.scheduledAt)===f.scheduledAt.value
        : k==="durationMin" ? durOf(j)===all.durationMin : k==="requiredLicence" ? needOf(j)===all.requiredLicence
        : k==="supervisionType" ? String(supNorm(j[k])??"")===String(supNorm(all[k])??"") : k==="firstActivation" ? !!j.firstActivation===!!all.firstActivation : String(j[k]??"")===String(all[k]??"");
      const data = {}; touched.filter(k=>!same(k)).forEach(k=> data[k] = all[k]);
      /* W-1 (round 17b): trade changed to a non-gas trade — the gas-only fields are cleared (as when a non-gas job is
         created), so a stale supervisor / licence never stays hidden on the job. */
      /* W3 (round 18c): based on the gas rules before / after (also covers refrigeration = no path). Uses the job just re-read.
         toNonGas: from a gas-rule trade to a non-gas trade — allowed only with no gas records (C1 b, below), so the gas rules
         really switch off. Between two non-gas trades the job's own gas records (if any) keep the gas rules on: no switch. */
      const tradeChg = "requiredTrade" in data, newTrade = {requiredTrade:data.requiredTrade};
      const toGas = tradeChg && !gasRules(j) && pathGasRules(newTrade), toNonGas = tradeChg && pathGasRules(j) && !pathGasRules(newTrade);
      /* C1 (b): never switch the gas rules off while the job has gas records (also for the owner). Fresh red tags and reports. */
      if (toNonGas){
        if (!(await freshHazards({noRender:true})) || !(await freshHzReports())) return;
        const why = [];
        const tagsN = S.hazards.filter(h=>!!h && h.jobId===j.id).length, repsN = objList(S.hzreports).filter(r=>!!r && r.jobId===j.id).length;
        const eqIds = [j.equipmentId, data.equipmentId].filter(Boolean), eqTagsN = eqIds.length ? openHazards(h=>h.jobId!==j.id && eqIds.includes(h.equipmentId)).length : 0;
        if (tagsN) why.push(`${tagsN} red tag record(s) (open or removed)`);
        if (repsN) why.push(`${repsN} hazard report(s) (open or dealt with)`);
        if (eqTagsN) why.push(`${eqTagsN} open red tag(s) on the appliance — a G2/G1 must deal with them`);
        if (leakNotPassed(j)) why.push("a leak test that did not pass (fail, inconclusive or an unclear result)");
        if (j.canceled && typeof j.canceled==="object" && (j.canceled.noWork || j.canceled.leftOff)) why.push("a gas cancel statement (“did not work on” / “left OFF”)");
        if (j.gasRecords===true && !why.length) why.push("gas safety records written on it before");
        if (jobGasDraft(j)) why.push("a red tag or hazard report saved on this phone and not sent yet — send it first");
        if (why.length){ fieldErr(f.requiredTrade, `The trade can't be changed to ${THEMES[data.requiredTrade]?.label||data.requiredTrade} (no gas rules): this job has ${why.join("; ")}. Gas safety records stay on the job with the gas rules. Keep the gas trade, or make a new job for the other work.`); return; }
      }
      /* W-1 (17b): leaving the HVAC / gas trade (also to refrigeration, which keeps the gas rules) clears the gas-only fields. */
      const themeOff = tradeChg && isGasJob(j) && !THEMES[data.requiredTrade]?.gas && !jobGasOwn(j), themeOn = tradeChg && !isGasJob(j) && !!THEMES[data.requiredTrade]?.gas;
      if (toNonGas || themeOff){
        if (j.supervisorId) data.supervisorId = null; else delete data.supervisorId;
        if (j.supervisionType) data.supervisionType = null; else delete data.supervisionType;
        if (j.firstActivation) data.firstActivation = false; else delete data.firstActivation;
        if (j.g3Task) data.g3Task = null; else delete data.g3Task;
        if (j.requiredLicence) data.requiredLicence = null; else delete data.requiredLicence;
      }
      const changes = Object.keys(data);
      if (!changes.length){ draftDone(b); closeOverlay(); render(); return; }
      const changed = k=> changes.includes(k);
      if (j.status==="completion_review" && changed("technicianId")){ toast("The technician can't be changed while the job is waiting for review. Send it back first.","bad"); return; }
      /* A-5: licence / supervision locked once work started (fresh status) — owner only, with a reason (logged). */
      const lockHit = SUP_LOCK_KEYS.filter(changed);
      const lockReason = String(f.lockReason?.value||"").trim();
      if (lockHit.length && supLocked(j)){
        if (S.role!=="owner"){ toast(SUP_LOCK_MSG+" Nothing was saved.", "bad"); return; }
        if (!lockReason){ fieldErr(f.lockReason || f.requiredLicence, "Give a reason for correcting the trade / licence / supervision after work started."); return; }
      }
      /* W-1: switched to a gas trade — "left safe" and the cancel statements are G2+ safety statements on a gas job (R32).
         Any of them confirmed by someone who is not an active G2/G1 no longer counts: cleared (logged below). Uses the job just
         re-read. */
      const g2Ok = id=>{ const u = id ? userById(id) : null; return !!u && u.active!==false && hasLic(u, SAFETY_LIC); }; /* R39: a statement made earlier is judged by the licence only (not the TSSA number added later) */
      const gasCleared = [];
      if (toGas || themeOn){
        const r0 = j.readings||{};
        if (r0.leftSafe && !g2Ok(r0.leftSafeById)){ const rr = Object.assign({}, r0); ["leftSafe","leftSafeAfterClear","leftSafeRemovedIds","leftSafeBy","leftSafeById"].forEach(k=>delete rr[k]); data.readings = rr; gasCleared.push("“left in safe operating condition”"); }
        if (j.canceled && typeof j.canceled==="object"){
          const c2 = Object.assign({}, j.canceled); let hit = false;
          ["noWork","leftOff"].forEach(k=>{ if (c2[k] && !g2Ok(c2[k].byId)){ delete c2[k]; hit = true; gasCleared.push(k==="noWork"?"“did not work on or change the appliance”":"“left the appliance OFF”"); } });
          if (hit) data.canceled = c2;
        }
      }
      if (changed("equipmentId") || changed("customerId")){
        const what = changed("customerId") ? "customer" : "equipment"; /* a new customer also changes the equipment list */
        if (j.status==="completion_review"){ toast(`The ${what} can't be changed while the job is waiting for review. Send it back first.`,"bad"); return; }
        if (!(await freshHazards({noRender:true}))) return;
        if (tagLock(j)){ toast(`This job or its equipment has an open red tag. The ${what} can't be changed until the red tag is removed.`,"bad"); return; }
        if (changed("equipmentId") && eqTagRefused(Object.assign({}, j, data))) return;
      }
      if (changes.some(k=>SCHED_F.includes(k))){
        const m = Object.assign({}, j, data);
        if (!(await schedOk(checkInput(m, {fromTechId:j.technicianId||null, teamId:j.teamId||null})))) return;
        if (!jobGate(j, can.editJob)) return;
      }
      /* A-2: the job's team follows the technician (kept when unassigned). Uses the teams just re-read. */
      if (changed("technicianId")){ const nt = jobTeamFor(j, data.technicianId); if (nt!==(j.teamId||null)) data.teamId = nt; }
      /* R39g (gap closed): the technician it is taken from is kept — an office cancel after an unassign waits for them. */
      if (changed("technicianId") && j.technicianId) data.lastTechId = j.technicianId;
      const prevTech = j.technicianId, supBefore = {supervisorId:j.supervisorId||null, supervisionType:j.supervisionType||null};
      const addrChanged = changed("siteAddress"), oldAddr = String(j.siteAddress??"").trim();
      /* Re-read red tags for the manager notice below (a failed read still lets the address be corrected). */
      if (addrChanged) await freshHazards({quiet:true, noRender:true});
      if (!(await writeDoc("jobs/"+j.id, data, true))) return;
      Object.assign(j, data);
      /* Pause build (PZ2 W6): a paused job handed to another technician — their address window counts from now. Set on the
         CURRENT server copy after the reassign (never an older copy of `paused`: a Resume in between stays resumed). */
      if (changed("technicianId")) await pzHandOver(j, data.technicianId);
      /* Review R39d S5: an open cancel request / a waiting office cancel goes to the new technician (fixed id). */
      if (changed("technicianId")) await ocxHandOver(j);
      if (addrChanged){
        const who = me()?.name||ROLE_LABELS[S.role];
        /* Privacy P1: the old / new address are kept on the timeline entry (addrFrom / addrTo, office record) but not in its text;
           the timeline shows them only to people who may see the full address (custView). The notice has no address. */
        await logEvent(j.id, "edited", {note:`Site address changed by ${who}`, addrFrom:oldAddr||"(empty)", addrTo:siteAddress});
        if (tagLock(j)) await notify(`Site address of red-tagged job ${j.refNumber} was changed by ${who}. Open the job to see the new address.`, {toRole:"managers", jobId:j.id, level:"safety"});
      }
      const otherChanges = changes.filter(k=>k!=="siteAddress");
      if (otherChanges.length) await logEvent(j.id, "edited", {note:"Changed: "+otherChanges.map(k=>({customerId:"customer",siteAddress:"address",scheduledAt:"time",technicianId:"technician",requiredTrade:"trade",jobType:"type",priority:"priority",equipmentId:"equipment",durationMin:"length",requiredLicence:"required licence",supervisorId:"supervisor",supervisionType:"supervision type",firstActivation:"first activation flag",g3Task:"G3 task type"}[k])).join(", ")});
      if (changed("supervisorId") || changed("supervisionType")) await logSupervision(j, supBefore);
      if (toNonGas){ await logEvent(j.id, "edited", {note:`Gas rules switched off — trade changed to ${THEMES[j.requiredTrade]?.label||j.requiredTrade} (no gas records on the job).`}); toast("Gas rules switched off for this job (no gas records on it)."); }
      if (toGas){ await logEvent(j.id, "edited", {note:`Gas rules switched on — trade changed to ${THEMES[j.requiredTrade]?.label||j.requiredTrade}.`}); toast("Gas rules switched on for this job: G3 minimum, G2+ safety records, red tags (R1–R33)."); }
      if (gasCleared.length) await logEvent(j.id, "edited", {note:`Trade changed to a gas trade — ${gasCleared.join(", ")} cleared: on a gas job only a G2/G1 confirms it (R32). Confirm it again.`});
      if (lockHit.length && supLocked(j)){
        await logEvent(j.id, "edited", {note:`Owner correction after work started (${lockHit.join(", ")}) — reason: ${lockReason}`});
        await auditAdd({type:"job_lock_override", jobId:j.id, what:`${j.refNumber}: licence / supervision corrected after work started (${lockHit.join(", ")}). Reason: ${lockReason}`});
      }
      if (changed("technicianId") && j.technicianId && j.technicianId!==prevTech) await notify(`You've been assigned ${j.refNumber} (${fmtDate(j.scheduledAt)}).`, {toUser:j.technicianId, jobId:j.id});
      else if (j.technicianId && changed("scheduledAt")) await notify(`${j.refNumber} was moved to ${fmtDate(j.scheduledAt)}.`, {toUser:j.technicianId, jobId:j.id});
      /* W-1: a trade change re-runs the G3 supervision check (the company rule may only warn). */
      const gi = tradeChg ? g3SupIssue(j) : "";
      draftDone(b); closeOverlay(); toast("Job updated."+(gasCleared.length?` ${gasCleared.join(", ")} cleared — a G2/G1 must confirm it on a gas job.`:"")+(gi?` Supervision: ${gi}.`:""), gasCleared.length||gi?"bad":undefined); render(); return;
    }
    if (!THEMES[all.requiredTrade]?.gas){ delete all.requiredLicence; delete all.supervisorId; delete all.supervisionType; delete all.firstActivation; delete all.g3Task; }
    /* D1: no link from a new non-gas job to a red-tagged appliance (red tags re-read first). */
    if (all.equipmentId && !gasRules({requiredTrade:all.requiredTrade})){ if (!(await freshHazards({noRender:true}))) return; if (eqTagRefused(all)) return; }
    /* A-2: the job's team = the technician's team (kept later when unassigned). Times are the device's local time in Ontario. */
    if (!(await schedOk(checkInput(all, {jobId:null, fromTechId:null, teamId:null})))) return;
    /* Unassigned: the creator's team when they manage exactly one team (so it shows in that team's tray), else none. */
    all.teamId = all.technicianId ? jobTeamFor({}, all.technicianId) : (managedTeams(S.userId).length===1 ? managedTeams(S.userId)[0].id : null);
    all.tz = "America/Toronto";
    /* One job id per form (kept across retries and in the draft). A retry first reads that id: if the earlier try arrived
       late, it is that job (same JOB number) — nothing is written again and the follow-up steps below run once. */
    const JOB_CMP = ["siteAddress","scheduledAt","technicianId","requiredTrade","jobType","priority","equipmentId","durationMin","requiredLicence","supervisorId","supervisionType","firstActivation","g3Task"];
    let jc = formCid(b, "job", "job");
    let job = null, ghost = false;
    if (jc.tried){
      const chk = await createCheck("jobs/"+jc.id);
      if (chk.state==="unknown"){ createUnknown("jobs/"+jc.id, chk); return; }
      /* W2: an id kept after a Discard (loose) whose job differs (another customer or other content) is not this form's job:
         a new id is made and this job is written. */
      if (chk.state==="yes" && jc.loose && ((chk.data||{}).customerId!==all.customerId || lateDiff(all, chk.data||{}, JOB_CMP).length)){ delete b._cids.job; jc = formCid(b, "job", "job"); }
      else if (chk.state==="yes"){ job = Object.assign({}, chk.data||{}); writeNote(true, null, "jobs/"+jc.id);
        /* W3: this form's own earlier try arrived with another customer: that job is this form's job (never a second one) —
           it is opened so it can be edited (the customer is filled in) or cancelled. */
        ghost = (job.customerId||null)!==(all.customerId||null); }
    }
    const id = jc.id, jobLate = !!job;
    /* W1: an earlier try arrived. What differs from this try is not saved yet: offered as an edit after the follow-ups. */
    const lateKeys = job ? (ghost ? ["customerId"] : []).concat(lateDiff(all, job, JOB_CMP)) : [];
    const lateTasks = job && canonW(parseTasks(f.tasks.value, "office").map(t=>t.text))!==canonW(objList(job.tasks).map(t=>t.text));
    if (!job){
      /* The number tried before is reused when still free (never a second JOB number for the same job). */
      const ref = await uniqueRef(jc.ref || f.refNumber.value.trim()); if (!ref) return;
      jc.ref = ref;
      job = Object.assign({refNumber:ref, status:"assigned", leakTest:{status:"not_set"}, createdAt:now(), createdBy:me()?.name||ROLE_LABELS[S.role]}, all);
      { const tasks = parseTasks(f.tasks.value, "office"); if (tasks.length) job.tasks = tasks; }
      const wr = await writeDocR("jobs/"+id, job); jc.tried = true;
      if (!wr.ok){ b._draft?.touch(); return; }
    }
    if (!jobById(id)) S.jobs.push(Object.assign({id}, job)); S.jobSub[id] = S.jobSub[id] || emptySub();
    await logEvent(id, "created", {note:job.technicianId?`Assigned to ${userById(job.technicianId)?.name}`:"Waiting for a technician"});
    if (f.notes.value.trim()){ const n = {text:f.notes.value.trim(), by:me()?.name||"Dispatcher", byId:S.userId, at:now()};
      const nr = await createOnce(b, "note", "n", "jobs/"+id+"/notes", n, true);
      if (nr.ok) sub(id).notes.unshift(Object.assign({id:nr.id}, nr.existed && nr.data ? nr.data : n));
      else toast(nr.timedOut || nr.checkFailed ? writeFailMsg(nr.error, nr) : `${job.refNumber} was created, but the note couldn't be saved. Add it again on the job.`, "bad");
      /* W1: an earlier try saved a different note text: the newer text is added as a second note (never dropped). */
      if (nr.ok && nr.diff?.length){ const n2 = await createOnce(b, "note2", "n", "jobs/"+id+"/notes", n, true);
        if (n2.ok && !n2.existed) sub(id).notes.unshift(Object.assign({id:n2.id}, n));
        toast(n2.ok && !(n2.existed && n2.diff?.length) ? "An earlier try already saved a different note on this job — your newer note was added as a second note." : `An earlier try saved an older note on ${job.refNumber}. Your newer note was NOT saved — add it on the job.`, "bad"); } }
    if (job.technicianId) await notify(`New job ${job.refNumber} for you · ${fmtDate(job.scheduledAt)}.`, {toUser:job.technicianId, jobId:id});
    if (job.supervisorId) await logSupervision(jobById(id), {});
    draftDone(b); closeOverlay();
    if (!lateKeys.length && !lateTasks){ toast(`${job.refNumber} created.`+(jobLate ? " (An earlier try had already reached the server — it was not saved twice.)" : "")); openJob(id); return; }
    /* W1: the job from the earlier try is stored; the newer values of this try are filled into the normal Edit form (fresh
       checks on save). Nothing is saved until the person presses Save changes. */
    openJob(id);
    const names = {customerId:"customer", siteAddress:"address", scheduledAt:"time", technicianId:"technician", requiredTrade:"trade", jobType:"type", priority:"priority", equipmentId:"equipment", durationMin:"length", requiredLicence:"required licence", supervisorId:"supervisor", supervisionType:"supervision type", firstActivation:"first activation flag", g3Task:"G3 task type"};
    const notFilled = lateKeys.slice(); let custLocked = false;
    if (lateKeys.length && jobById(id) && can.editJob(jobById(id))){
      openJobForm(jobById(id), {lateFill:true});
      const f2 = [...$$("#overlays form")].pop();
      if (f2) lateKeys.forEach(k=>{ const x = f2[k]; if (x && x.disabled && k==="customerId") custLocked = true; if (!x || x.disabled) return;
        const v = k==="scheduledAt" ? toLocalInput(all[k]) : String(all[k]??"");
        if (k==="firstActivation") x.checked = !!all[k]; else x.value = v;
        x.dispatchEvent(new Event("change", {bubbles:true})); x.dispatchEvent(new Event("input", {bubbles:true}));
        if ((k==="firstActivation" && !x.closest("[hidden]")) || (k!=="firstActivation" && x.value===v)) notFilled.splice(notFilled.indexOf(k), 1); });
    }
    const filled = lateKeys.filter(k=>!notFilled.includes(k));
    toast((ghost ? `${job.refNumber} was already created for ${customerById(job.customerId)?.name||"another customer"} — opening it so you can edit or cancel it. ` : "")
      +`An earlier try already created ${job.refNumber}. Your newer changes${lateKeys.length?` (${lateKeys.map(k=>names[k]).join(", ")})`:""} were NOT saved yet.`
      +(filled.length?` ${filled.map(k=>names[k]).join(", ")}: filled in below — press Save changes to add them as an edit.`:"")
      +(custLocked?" Customer: locked on this job — ask the office to change the customer.":"")
      +(notFilled.filter(k=>!(custLocked && k==="customerId")).length?` ${notFilled.filter(k=>!(custLocked && k==="customerId")).map(k=>names[k]).join(", ")}: change by hand with Edit.`:"")+(lateTasks?" The to-do list differs too — change it on the job.":""), "bad");
  });
}

/* ---- readings ---- */
function readingDef(j){
  const base = READINGS[j.requiredTrade] || READINGS.handyman;
  const e = equipmentById(j.equipmentId);
  if (j.requiredTrade==="hvac" && /heat pump|air cond|a\/c|mini.?split/i.test(e?.type||"")){
    const rf = READINGS.refrigeration;
    return {fields:rf.fields.concat([["supplyTemp","Supply air","°F"],["returnTemp","Return air","°F"]]), checks:rf.checks.filter(c=>c[0]!=="leftSafe").concat([["leftSafe","Equipment left in safe operating condition", true]]), refrigerant:true};
  }
  return Object.assign({refrigerant:j.requiredTrade==="refrigeration"}, base);
}
/* Removed red tags on this job or its equipment, as known to this device.
   value: the newest clearedAt/resolvedAt (the stored string; null if no removed tags, or none with a readable date).
   ids: the removed tags' ids, sorted and joined ("" if none) — a newly removed tag changes it, whatever its clock says.
   bad: a removed tag has no readable removal date. times: the readable removal times. */
function removalState(j){
  if (!gasRules(j)) return {value:null, ids:"", bad:false, times:[]}; /* R34: no red tags on a job without gas rules */
  const list = S.hazards.filter(h=>h.status==="resolved" && (h.jobId===j.id || (j.equipmentId && h.equipmentId===j.equipmentId)));
  let value = null, best = -Infinity, bad = false; const times = [];
  list.forEach(h=>{
    const v = h.clearedAt || h.resolvedAt;
    if (!stepOk(v)){ bad = true; return; }
    const t = ts(v); times.push(t);
    if (t>best || (t===best && v>value)){ best = t; value = v; }
  });
  return {value, ids:list.map(h=>String(h.id)).sort().join(","), bad, times};
}
/* "Left in safe operating condition" counts only if it was ticked after every red-tag removal on this job or its equipment.
   New records: the removal state saved with the tick must equal the current one (no device clocks compared).
   Old records (no leftSafeAfterClear field): saved after every removal; a missing or unreadable removal date does not count. */
function leftSafeOk(j){
  const r = j.readings||{}; if (!r.leftSafe) return false;
  const rm = removalState(j);
  if (Object.hasOwn(r, "leftSafeAfterClear")) return (r.leftSafeAfterClear??null)===rm.value && String(r.leftSafeRemovedIds??"")===rm.ids;
  if (!rm.ids) return true;
  if (rm.bad) return false;
  const saved = r.savedAt && stepOk(r.savedAt) ? ts(r.savedAt) : NaN;
  return Number.isFinite(saved) && rm.times.every(c=>saved > c);
}
/* Fields saved with the readings that are not readings themselves. */
const READING_META = new Set(["savedBy","savedAt","leftSafeAfterClear","leftSafeRemovedIds","leftSafeBy","leftSafeById","attachments"]);
/* Readings that can legitimately be below zero (suction can be in vacuum; outdoor air can be below 0 °F). */
const NEG_OK_READINGS = new Set(["suction","outdoor"]);
/* Round 16 C-4 (G2, info only): TSSA CAD FS-279-26 cl. 7.1.13 — for a residential natural-draft boiler with a draft control
   device under 300,000 Btu/h, flue CO above 100 ppm that can't be corrected is an immediate hazard. Shown when the flue CO
   reading is over 100 and the job's appliance type says "boiler". Other thresholds are unchanged. */
const BOILER_CO_TXT = "Boiler, flue CO over 100 ppm: for a residential natural-draft boiler with a draft control device under 300,000 Btu/h, CO above 100 ppm that cannot be corrected is treated as an immediate hazard (TSSA CAD FS-279-26 cl. 7.1.13) — shut off the gas and record a red tag. Check that this boiler is that type.";
function boilerCoHint(j, v){ const n = parseNum(v); return n!==null && n>100 && /boiler/i.test(String(equipmentById(j.equipmentId)?.type||"")); }
function jobReadings(j, s){
  const wrap = el(`<div class="stack"></div>`);
  const def = readingDef(j); const r = j.readings||{};
  const inReview = !EDITABLE_READING_STATUSES.includes(j.status);
  const editable = can.fieldWork(j) && !inReview;
  /* While an open immediate-hazard red tag is on this job/equipment, "left in safe operating condition" can't be ticked. */
  const imm = jobHazards(j).filter(isImmediate);
  const tagged = k=> k==="leftSafe" && imm.length>0;
  /* R32 (round 17): on a gas job "left in safe operating condition" is an on-site safety statement — G2 or higher only.
     A G3 sees it but can't change it; saving keeps the stored value as it is. */
  const safeLock = ()=> gasLicRules(j) && !safetyLicOk(me());
  /* The removed-tag state this form was drawn with. A "left safe" tick only saves if it is still the same at save time. */
  let drawnRm = removalState(j);
  const sameRm = (a, b)=> (a.value??null)===(b.value??null) && a.ids===b.ids;
  /* R34: on the no-licence path the "work area left safe" item is not a safety block (a reason can override it). */
  const noLic = jobPath(j)==="nolicence" && !gasRules(j);
  const reqPill = noLic ? ` <span class="pill nodot warn" data-nolicreq>Needed to close (or give a reason)</span>` : ` <span class="pill nodot warn">Required to close</span>`;
  const checkRow = ([k,label,req])=> tagged(k)
    ? `<div class="check" style="align-items:center"><span class="pill bad">${icon("tag","sm")} Appliance is red-tagged — gas shut off</span>${imm.every(h=>stepOk(h.gasShutOffAt))?"":`<span class="hint">Record the gas shut-off time on the red tag (Safety tab).</span>`}</div>`
    : k==="leftSafe" && editable && safeLock()
    ? `<label class="check"><input type="checkbox" name="${k}" ${r[k]&&leftSafeOk(j)?"checked":""} disabled data-safelock><span>${esc(label)}${req?reqPill:""}<div class="hint">Only a G2 or G1 confirms this on a gas job (R32). Ask your supervisor.${stmtWho(j)!==STMT_WHO?" "+esc(STMT_G3):""}</div></span></label>`
    : k==="leftSafe" && r.leftSafe && !leftSafeOk(j)
    ? `<label class="check"><input type="checkbox" name="${k}" ${editable?"":"disabled"}><span>${esc(label)}${req?reqPill:""}<div class="hint">Something about this appliance's red tags changed since “left safe” was last saved. Tick it again to confirm.</div></span></label>`
    : `<label class="check"><input type="checkbox" name="${k}" ${r[k]?"checked":""} ${editable?"":"disabled"}><span>${esc(label)}${req?reqPill:""}</span></label>`;
  const form = el(`<form class="card"><div class="card-h"><div><h3>${esc(THEMES[j.requiredTrade]?.label||"")} ${noLic?"checks":"readings"}</h3><div class="hint">Type what your instruments show. Leave blank what you didn't measure — nothing is filled in for you.</div><div class="kbslot"></div></div></div>
    ${inReview && !isClosed(j)?`<div class="callout mt" style="margin-bottom:12px">${icon("lock","sm")}<div>Readings are locked while the job is in review. A supervisor can send it back if something needs changing.</div></div>`:""}
    <div class="readgrid">${def.fields.map(([k,label,unit])=>`<div class="field"><label>${esc(label)}</label><div class="unitwrap"><input class="mono" name="${k}" inputmode="decimal" value="${esc(r[k]??"")}" ${editable?"":"disabled"}><span>${esc(unit)}</span></div></div>`).join("")}</div>
    <div class="callout warn mt" data-boilerco hidden>${icon("alert","sm")}<div>${esc(BOILER_CO_TXT)}</div></div>
    ${def.refrigerant?`<div class="field mt"><label>Refrigerant type</label><input name="refrigerant" value="${esc(r.refrigerant||equipmentById(j.equipmentId)?.refrigerant||"")}" placeholder="e.g. R-410A, R-454B" ${editable?"":"disabled"}></div>`:""}
    <h4 class="mt2" style="margin-bottom:8px">${noLic?"Checks":"Safety checks"}</h4>
    <div class="stack tight">${def.checks.map(checkRow).join("")}</div>
    <div data-ratt></div>
    ${editable?`<div class="field mt" data-bar><label>Add photos, video, audio, files or text (optional)</label></div>`:""}
    ${editable?`<div class="mf"><button class="btn primary">${icon("check","sm")} Save readings</button></div>`:""}
    ${r.savedBy?`<div class="hint mt">Last saved by ${esc(r.savedBy)} · ${esc(ago(r.savedAt))}</div>`:""}</form>`);
  { const al = attListEl(r.attachments); if (al) $("[data-ratt]", form).appendChild(al); }
  { const ids = def.refrigerant ? ["a2l-refrigerants"] : j.requiredTrade==="hvac" ? ["temp-rise","air-free-co","rating-plate"] : [];
    if (ids.length) $(".kbslot", form).appendChild(kbLinks(ids)); }
  const bar = editable ? addBar() : null; if (bar) $("[data-bar]", form).appendChild(bar.node);
  /* Round 16 C-4: info hint only (no threshold changed). */
  if (form.coAirFree){ const bh = ()=>{ $("[data-boilerco]", form).hidden = !boilerCoHint(j, form.coAirFree.value); }; form.coAirFree.addEventListener("input", bh); bh(); }
  /* Offline round 1: typed readings are kept on this phone until saved. No safety check (the ticks, incl. "left safe") is
     ever kept or restored (SAFETY_NODRAFT): each must be ticked again. */
  if (editable) autoDraft(form, {jobId:j.id, name:"readings", safety:def.checks.map(c=>c[0]), stamp:r.savedAt||null});
  onSubmit(form, async ()=>{
    const out = {};
    const prev = j.readings||{};
    /* Saving with nothing left is allowed when it removes values that were stored before (e.g. unticking a check). */
    const hadAny = def.fields.some(([k])=>prev[k]!==undefined && prev[k]!=="") || def.checks.some(([k])=>prev[k]);
    def.fields.forEach(([k])=>{ const v = form[k].value.trim(); if (v!=="") out[k]=v; });
    def.checks.forEach(([k])=>{ if (form[k] && form[k].checked) out[k]=true; });
    /* R32: a G3 never sets or clears "left safe" on a gas job (re-checked after the fresh person / job reads below). */
    if (safeLock()) delete out.leftSafe;
    if (form.refrigerant && form.refrigerant.value.trim()) out.refrigerant = form.refrigerant.value.trim();
    /* The refrigerant type can be pre-filled from the equipment, so it alone doesn't count as a reading. */
    const isEmpty = !def.fields.some(([k])=>out[k]!==undefined) && !def.checks.some(([k])=>out[k]);
    const pend = bar ? bar.pending() : [];
    if (isEmpty && !hadAny && !pend.length){ toast("Enter at least one reading.","bad"); return; }
    const bad = def.fields.filter(([k])=> out[k]!==undefined && parseNum(out[k], NEG_OK_READINGS.has(k))===null);
    if (bad.length){ fieldErr(form[bad[0][0]], `“${bad[0][1]}” must be a plain number${NEG_OK_READINGS.has(bad[0][0])?"":" (0 or more)"}, e.g. 3.5.`); return; }
    if (!(await freshJob(j, EDITABLE_READING_STATUSES))) return;
    if (!jobGate(j)) return;
    if (!(await freshHazards({noRender:true}))) return;
    const lockNow = safeLock(); if (lockNow) delete out.leftSafe;
    /* A red tag was removed (here or on another device) since the form was drawn: the tick must be given again.
       Untick only that box — the typed readings stay in the form. */
    const nowRm = removalState(j);
    if (out.leftSafe && !sameRm(drawnRm, nowRm)){
      drawnRm = nowRm; if (form.leftSafe) form.leftSafe.checked = false;
      toast("Something changed — tick “left safe” again.","bad"); return;
    }
    const droppedSafe = !!out.leftSafe && jobHazards(j).some(isImmediate);
    if (droppedSafe) delete out.leftSafe;
    if (out.leftSafe){ const rm = removalState(j); out.leftSafeAfterClear = rm.value; out.leftSafeRemovedIds = rm.ids; out.leftSafeBy = me()?.name||""; out.leftSafeById = S.userId||null; }
    /* G3 on a gas job: the stored "left safe" (and who confirmed it) stays exactly as it was. */
    const prevJ = j.readings||{};
    if (lockNow && prevJ.leftSafe) ["leftSafe","leftSafeAfterClear","leftSafeRemovedIds","leftSafeBy","leftSafeById"].forEach(k=>{ if (Object.hasOwn(prevJ, k)) out[k] = prevJ[k]; });
    if (coHigh(j, out.coAirFree)) toast("Flue CO is very high. Check the appliance and consider a red tag before leaving.","bad");
    const up = await saveAttachments(pend);
    if (up.failed){ toast(`${up.failed} file(s) couldn't be uploaded. Nothing was saved — your readings are still here.`, "bad"); return; }
    const keepAtt = objList(j.readings?.attachments).concat(up.saved);
    if (keepAtt.length) out.attachments = keepAtt;
    out.savedBy = me()?.name||""; out.savedAt = now();
    if (!(await jobWriteOk(j))) return; /* R39e W3 */
    if (!(await writeDoc("jobs/"+j.id, {readings:out}, true))) return;
    j.readings = out; draftDone(form);
    /* D12 (a): a NEW high flue CO value (a re-save of the same value sends nothing). Not awaited — never blocks. */
    if (coHigh(j, out.coAirFree) && String(out.coAirFree)!==String(prevJ.coAirFree??"")) d12Send("cohigh_"+j.id+"_"+tsId(out.savedAt), `SAFETY: high flue CO recorded on ${j.refNumber} — ${Number(out.coAirFree)} ppm air-free (the app's warning level is 400 ppm), by ${out.savedBy||"?"}. Check the appliance — a red tag may be needed.`, j);
    await logEvent(j.id, "readings", {note:isEmpty ? "Readings cleared" : `${Object.keys(out).filter(k=>!READING_META.has(k)).length} reading(s)/check(s) saved`});
    if (droppedSafe) toast("Readings saved. “Left safe” was not saved: the appliance is now red-tagged.","bad");
    else toast("Readings saved."); renderMain();
  });
  wrap.appendChild(form);
  return wrap;
}

/* ---- Add bar: Photo / Video / Audio / File / Text / Speak-to-write ---- */
/* Nothing is uploaded or written when something is added here: the items wait in the form until it is saved
   (saveAttachments, after the person and permission checks). opts.labels: label choices (red tag); opts.defaultLabel;
   opts.textarea: where Speak-to-write types (else it adds a Text item). */
const attKind = t=> /^image\//i.test(t||"") ? "photo" : /^video\//i.test(t||"") ? "video" : /^audio\//i.test(t||"") ? "audio" : "file";
const ATT_KINDS = new Set(["photo","video","audio","file"]);
const KIND_ICON = {photo:"camera", video:"image", audio:"mic", file:"file", text:"pencil"};
const SPEAK_NA = "Speak-to-write isn't available here — use your keyboard's microphone button.";
/* Add bars that are recording or listening right now. sweepRecorders stops any that are no longer on screen (all=true:
   every one, e.g. when the page is left), so the microphone is never left running without its Stop button. */
const LIVE_BARS = new Set();
function sweepRecorders(all){ LIVE_BARS.forEach(b=>{ if (all || !b.node.isConnected){ LIVE_BARS.delete(b); b.hardStop(); } }); }
setInterval(()=>sweepRecorders(false), 2000);
window.addEventListener("pagehide", ()=>sweepRecorders(true));
function addBar(opts){
  opts = opts||{};
  const items = [];
  const SRc = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canRec = !!(window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const node = el(`<div class="addbar">
    <div class="addbtns" role="group" aria-label="Add">
      <label class="btn sm" data-k="photo">${icon("camera","sm")} Photo<input type="file" accept="image/*" capture="environment" multiple hidden></label>
      <label class="btn sm" data-k="video">${icon("image","sm")} Video<input type="file" accept="video/*" capture="environment" hidden></label>
      ${canRec?`<button type="button" class="btn sm" data-k="audio">${icon("mic","sm")} Audio</button>`:`<label class="btn sm" data-k="audio">${icon("mic","sm")} Audio<input type="file" accept="audio/*" hidden></label>`}
      <label class="btn sm" data-k="file">${icon("file","sm")} File<input type="file" accept="application/pdf,image/*" multiple hidden></label>
      <button type="button" class="btn sm" data-k="text">${icon("pencil","sm")} Text</button>
      <button type="button" class="btn sm" data-k="speak">${icon("mic","sm")} Speak-to-write</button>
    </div>
    <div class="stack tight" data-items></div></div>`);
  const list = $("[data-items]", node);
  const labelSel = it=> opts.labels ? `<select class="in" data-label aria-label="Label">${opts.labels.map(l=>`<option ${it.label===l?"selected":""}>${esc(l)}</option>`).join("")}</select>` : "";
  const draw = ()=>{
    list.innerHTML = "";
    items.forEach(it=>{
      const name = it.kind==="text" ? "Text" : (it.file?.name || it.name || "File");
      const r = el(`<div class="attitem" data-kind="${esc(it.kind)}">
        <div class="row between" style="gap:8px">${it.preview?`<img class="prev" src="${esc(it.preview)}" alt="">`:icon(KIND_ICON[it.kind]||"file","sm")}<span style="flex:1;min-width:0;word-break:break-all"><b>${esc(name)}</b>${it.file?` <span class="hint">${(it.file.size/1048576).toFixed(1)} MB</span>`:it.kind!=="text"?` <span class="hint">uploaded earlier (no copy on this phone)</span>`:""}</span><button type="button" class="btn ghost sm" data-rm>Remove</button></div>
        ${it.kind==="text"?`<textarea class="in" data-text placeholder="Type here…"></textarea>`:""}
        ${labelSel(it)}
        <input class="in" data-note placeholder="Note (optional)"></div>`);
      const ta = $("[data-text]", r); if (ta){ ta.value = it.text||""; ta.addEventListener("input", ()=>{ it.text = ta.value; }); }
      const ls = $("[data-label]", r); if (ls) ls.addEventListener("change", ()=>{ it.label = ls.value; opts.onChange?.(); });
      const ni = $("[data-note]", r); ni.value = it.note||""; ni.addEventListener("input", ()=>{ it.note = ni.value; });
      $("[data-rm]", r).addEventListener("click", ()=>{ const i = items.indexOf(it); if (i>=0) items.splice(i,1); revokeLocalBlob(it.preview); draw(); });
      it.row = r; list.appendChild(r);
    });
    /* Live sync must not redraw the page while items wait here (hasDraft reads this mark). */
    if (items.length) node.dataset.pending = "1"; else delete node.dataset.pending;
    opts.onChange?.();
  };
  /* Recording / listening marks (hasDraft reads them) and the safety net: the bar is registered while the microphone is
     in use, so a redraw that removed it (or leaving the page) stops the microphone too (sweepRecorders). */
  let micStream = null;
  const markRec = ()=>{ if (recState || dict){ node.dataset.rec = "1"; LIVE_BARS.add(bar); } else { delete node.dataset.rec; LIVE_BARS.delete(bar); } };
  /* A removed bar: also free its photo previews (the recording that stops is not added — see rec.onstop). */
  const hardStop = ()=>{ try{ recState?.stop(); }catch(e){} try{ micStream?.getTracks().forEach(t=>t.stop()); }catch(e){} try{ dict?.stop(); }catch(e){}
    if (!node.isConnected) items.forEach(it=>{ revokeLocalBlob(it.preview); it.preview = null; }); };
  const bar = {node, hardStop};
  const addFiles = files=>{
    files.forEach(f=>{
      const bad = fileProblem(f); if (bad){ toast(bad, "bad"); return; }
      const kind = attKind(f.type);
      items.push({kind, file:f, label:opts.defaultLabel || (opts.labels ? "Other" : ""), note:"", preview: kind==="photo" && /^image\/(jpeg|png|webp|gif)$/i.test(f.type) ? localBlobUrl(f) : null});
    });
    draw();
  };
  $$("input[type=file]", node).forEach(inp=> inp.addEventListener("change", ()=>{ addFiles(Array.from(inp.files||[])); inp.value = ""; }));
  /* The Photo / Video / File "buttons" are labels around a hidden file input: reachable with Tab, Enter / Space opens it. */
  $$("label[data-k]", node).forEach(l=>{ const inp = $("input[type=file]", l); if (!inp) return; l.tabIndex = 0; l.setAttribute("role", "button");
    l.addEventListener("keydown", e=>{ if (e.key==="Enter" || e.key===" "){ e.preventDefault(); if (e.repeat) return; inp.click(); } }); });
  /* Audio: record with the microphone where the browser can; otherwise the button picks an audio file. */
  const aBtn = $("button[data-k=audio]", node); let recState = null;
  aBtn?.addEventListener("click", async ()=>{
    if (recState){ try{ recState.stop(); }catch(e){} return; }
    let stream;
    try{ stream = await navigator.mediaDevices.getUserMedia({audio:true}); }
    catch(e){ toast("The microphone is blocked or not available. Allow it, or add an audio file with File.", "bad"); return; }
    /* The bar was removed while the microphone permission was asked: don't start a recording with no controls. */
    if (!node.isConnected){ stream.getTracks().forEach(t=>t.stop()); return; }
    let rec; const chunks = [];
    try{ rec = new MediaRecorder(stream); }catch(e){ stream.getTracks().forEach(t=>t.stop()); toast("Recording couldn't start here.", "bad"); return; }
    rec.ondataavailable = e=>{ if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = ()=>{
      stream.getTracks().forEach(t=>t.stop()); recState = null; micStream = null; markRec();
      aBtn.innerHTML = icon("mic","sm")+" Audio"; aBtn.classList.remove("rec");
      const type = String(rec.mimeType||"audio/webm").split(";")[0] || "audio/webm";
      const ext = /mp4|m4a|aac/.test(type) ? "m4a" : /ogg/.test(type) ? "ogg" : "webm";
      const blob = new Blob(chunks, {type});
      let f; try{ f = new File([blob], `recording-${new Date().toISOString().slice(11,19).replace(/:/g,"")}.${ext}`, {type}); }catch(e){ f = blob; try{ f.name = "recording."+ext; }catch(x){} }
      /* The bar was removed (page redrawn / closed): there is nowhere to add the recording. */
      if (!node.isConnected) return;
      if (blob.size) addFiles([f]); else toast("Nothing was recorded.", "bad");
    };
    try{ rec.start(); }catch(e){ stream.getTracks().forEach(t=>t.stop()); toast("Recording couldn't start here.", "bad"); return; }
    recState = rec; micStream = stream; markRec(); aBtn.innerHTML = icon("mic","sm")+" Stop recording"; aBtn.classList.add("rec");
  });
  const addText = ()=>{ const it = {kind:"text", text:"", label:opts.labels?"Other":"", note:""}; items.push(it); draw(); return it; };
  $("[data-k=text]", node).addEventListener("click", ()=>{ const it = addText(); setTimeout(()=>$("[data-text]", it.row)?.focus(), 0); });
  const sBtn = $("[data-k=speak]", node); let dict = null;
  sBtn.addEventListener("click", ()=>{
    if (!SRc){ toast(SPEAK_NA, "bad"); return; }
    if (dict){ try{ dict.stop(); }catch(e){} return; }
    let ta = opts.textarea;
    if (!ta){ const it = addText(); ta = $("[data-text]", it.row); }
    try{
      const rec = new SRc(); rec.lang = navigator.language || "en-CA"; rec.interimResults = true; rec.continuous = true;
      const base = ta.value ? ta.value.trim()+" " : "";
      rec.onresult = ev=>{ let t = ""; for (const r of ev.results) t += r[0].transcript; ta.value = base + t; ta.dispatchEvent(new Event("input", {bubbles:true})); };
      rec.onerror = ev=>{ toast(ev.error==="not-allowed" ? "Microphone access was blocked." : "Speak-to-write stopped.", "bad"); };
      rec.onend = ()=>{ dict = null; markRec(); sBtn.innerHTML = icon("mic","sm")+" Speak-to-write"; sBtn.classList.remove("rec"); };
      rec.start(); dict = rec; markRec(); sBtn.innerHTML = icon("mic","sm")+" Listening… tap to stop"; sBtn.classList.add("rec");
    }catch(e){ toast("Speak-to-write couldn't start.", "bad"); }
  });
  return {
    node, items,
    /* Items that would be saved (empty Text items are skipped). */
    pending: ()=> items.filter(it=> it.kind!=="text" || String(it.text||"").trim()),
    clear: ()=>{ items.forEach(it=>revokeLocalBlob(it.preview)); items.length = 0; draw(); },
    /* Put back items kept on this phone (red tag draft): files and Text items, with their label and note. */
    /* W4: the attachment id (_att) and an earlier upload of the same file (_up) are kept, so a resend reuses the id (a stored
       record is matched by id) and the upload (no second upload — draftItems / draftToItems keep it through a phone draft). */
    addItems: list=>{ const keep = (it, x)=>{ if (x._att) it._att = x._att; if (x._up) it._up = x._up; return it; };
      (list||[]).forEach(x=>{ if (x.kind==="text") items.push(keep({kind:"text", text:x.text||"", label:x.label||"", note:x.note||""}, x)); else if (x.file){ const kind = attKind(x.file.type); items.push(keep({kind, file:x.file, label:x.label||"", note:x.note||"", preview: kind==="photo" && /^image\/(jpeg|png|webp|gif)$/i.test(x.file.type) ? localBlobUrl(x.file) : null}, x)); }
        /* RT4: a file already uploaded whose copy was too big to keep on this phone — its link alone rebuilds the attachment. */
        else if (x._up && !x._up.file && ATT_KINDS.has(x.kind)) items.push(keep({kind:x.kind, file:null, name:String(x.name||""), label:x.label||"", note:x.note||"", preview:null}, x)); }); draw(); },
    stop: ()=>{ try{ recState?.stop(); }catch(e){} try{ dict?.stop(); }catch(e){} },
  };
}
/* Uploads the waiting items and returns attachment records {saved, failed}. Call only after the person / permission checks. */
async function saveAttachments(items){
  const saved = [], failedItems = []; let failed = 0;
  /* RT4 review W1: all draft links are checked AT THE SAME TIME (one 4 s limit in total, not 4 s per file), so a weak signal
     never delays the record and the managers' notice by more than about 4 s. */
  const pre = new Map();
  await Promise.all(items.filter(it=> it._up && it._up.fromDraft && it._up.up && (it._up.file||null)===(it.file||null))
    .map(async it=>{ pre.set(it, await assetCheck(it._up.up.url)); }));
  for (const it of items){
    /* W1: the attachment id and the uploaded file are kept on the item, so a retry of the same form reuses them (no second
       upload, and a record stored by an earlier try can be matched to the items). */
    const a0 = it._att || (it._att = {id:uid("att")});
    const base = {id:a0.id, kind:it.kind, label:it.label||"", note:String(it.note||"").trim(), at:now(), by:me()?.name||"", byId:S.userId||null};
    if (it.kind==="text"){ const t = String(it.text||"").trim(); if (t) saved.push(Object.assign(base, {text:t})); continue; }
    let up = it._up && (it._up.file||null)===(it.file||null) ? it._up.up : null;
    const nm = String(it.file?.name || it.name || "");
    /* RT4 (W4): a link kept in a phone draft is checked once before it is linked again. Gone (404 / 410: e.g. deleted by the
       server cleanup) -> the phone copy is uploaded instead; with no phone copy the item fails (never a dead link in the record). */
    if (up && it._up.fromDraft){ const st = pre.has(it) ? pre.get(it) : await assetCheck(up.url);
      if (st==="gone"){ it._up = null; up = null; if (!it.file) toast(`“${nm||"A file"}” is no longer on the file service and this phone has no copy of it. Remove it and add it again.`, "bad"); }
      else if (st==="ok") delete it._up.fromDraft; }
    if (!up && it.file){ up = await uploadFile(it.file); if (up) it._up = {file:it.file, up, type:String(it.file.type||"")}; }
    if (!up){ failed++; failedItems.push(it); continue; }
    /* type: the type of the file really uploaded (a draft keeps a smaller copy of a photo, possibly in another format). */
    saved.push(Object.assign(base, {url:up.url, assetId:up.assetId, contentType:String(it._up.type ?? it.file?.type ?? ""), name:nm}));
  }
  return {saved, failed, failedItems};
}
/* Full-size view of a photo or video. Stacks on top (an open form underneath stays as it is). */
function viewAttachment(a){
  const isVid = a.kind==="video", src = safeUrl(a.url, isVid?"media":"img");
  const ov = el(`<div class="overlay"><div class="lightbox stack">${!src?`<div class="card">${emptyState("image","This file can't be shown.")}</div>`:isVid?`<video src="${esc(src)}" controls autoplay></video>`:`<img src="${esc(src)}" alt="${esc(a.label||"photo")}">`}
    <div class="row between" style="color:#fff"><span>${esc([a.label, a.note].filter(Boolean).join(" — ")||"Attachment")}</span><span class="small">${esc(a.by||"")} · ${esc(fmtDate(a.at))}</span></div></div></div>`);
  ov._cancel = ()=>ov.remove(); ov.addEventListener("click", ()=>ov.remove());
  $("#overlays").appendChild(ov);
}
/* One attachment tile. old: shown as history (grey; struck through if removed). */
function attItemEl(a, old){
  const kind = a.kind || attKind(a.contentType);
  let body;
  if (kind==="text") body = `<div class="atttext">${esc(a.text)}</div>`;
  else if (kind==="audio"){ const src = safeUrl(a.url, "media"); body = src ? `<audio controls preload="none" src="${esc(src)}"></audio>` : `<div class="atttext hint">Can't play this recording here.</div>`; }
  else if (kind==="photo" || kind==="video"){ const src = safeUrl(a.url, kind==="video"?"media":"img"); body = !src ? `<div class="atttext hint">Can't show this file here.</div>` : kind==="video" ? `<video src="${esc(src)}" muted data-view></video>` : `<img src="${esc(src)}" alt="${esc(a.label||"photo")}" loading="lazy" data-view>`; }
  else body = `<button type="button" class="btn sm" data-open>${icon("file","sm")} ${esc(a.name||"Open file")}</button>`;
  const cap = [a.label, a.note].filter(Boolean).join(" — ");
  const n = el(`<div class="att ${old?"old":""} ${a.removed?"struck":""}"><div class="attb">${body}</div><div class="attc">${cap?`<div class="${old?"":"curv"}">${esc(cap)}</div>`:""}<div class="tiny faint">${esc(a.by||"")} · ${esc(fmtDate(a.at))}${a.removed?` · removed by ${esc(a.removedBy||"?")} ${esc(fmtDate(a.removedAt))}`:""}${a.editedAt && !old?` · edited by ${esc(a.editedBy||"?")}`:""}</div></div></div>`);
  $("[data-view]", n)?.addEventListener("click", ()=>viewAttachment(a));
  $("[data-open]", n)?.addEventListener("click", ()=>openReceipt({receiptUrl:a.url, receiptType:a.contentType, description:a.name, by:a.by, at:a.at}));
  return n;
}
/* Current attachments (removed ones hidden). null if none. */
function attListEl(atts){
  const cur = curAtts(atts); if (!cur.length) return null;
  const w = el(`<div class="attlist"></div>`); cur.forEach(a=>w.appendChild(attItemEl(a))); return w;
}
/* Old versions of attachments (label/note changes) and removed attachments, for the history view. */
function attHistoryEl(atts){
  const list = objList(atts), w = el(`<div class="attlist"></div>`);
  list.forEach(a=>{
    if (a.removed) w.appendChild(attItemEl(a, true));
    objList(a.history).forEach(v=> w.appendChild(attItemEl(Object.assign({}, a, v, {removed:false, by:v.by||a.by, at:v.at||a.at}), true)));
  });
  return w.children.length ? w : null;
}
/* "Show history" toggle (default off). build() returns the history content when first opened. */
function historyToggle(build, count){
  const w = el(`<div class="histwrap mt"><button type="button" class="btn ghost sm" aria-expanded="false">${icon("history","sm")} Show history${count?` (${count})`:""}</button><div class="hist" hidden></div></div>`);
  const btn = $("button", w), box = $(".hist", w);
  btn.addEventListener("click", ()=>{
    const open = box.hidden; box.hidden = !open; btn.setAttribute("aria-expanded", String(open));
    btn.innerHTML = icon("history","sm")+(open?" Hide history":` Show history${count?` (${count})`:""}`);
    if (open && !box.childElementCount){ const c = build(); box.appendChild(c || el(`<div class="hint">No earlier versions.</div>`)); }
  });
  return w;
}
/* Short warning: a beep (Web Audio, only after a tap) and a 200 ms vibration where the phone supports it (not iPhone). */
let BEEP_AC = null;
function warnBeep(){
  try{
    const C = window.AudioContext || window.webkitAudioContext;
    if (C){
      BEEP_AC = BEEP_AC || new C(); if (BEEP_AC.state==="suspended") BEEP_AC.resume();
      const o = BEEP_AC.createOscillator(), g = BEEP_AC.createGain();
      o.type = "square"; o.frequency.value = 880; g.gain.value = 0.06; o.connect(g); g.connect(BEEP_AC.destination);
      o.start(); o.stop(BEEP_AC.currentTime + 0.18);
    }
  }catch(e){}
  try{ if (typeof navigator.vibrate==="function") navigator.vibrate(200); }catch(e){}
}

/* ---- notes (with the Add bar) ---- */
/* Notes are never truly deleted: an edit keeps the old text (versions), a removal marks the note removed (hidden from the
   normal view, shown struck through in the history). Only the person who wrote a note can change or remove it. */
const liveNotes = s=> objList(s.notes).filter(n=>!n.removed);
/* Removed job notes (owner, Dec 2026): the office sees the removed text in the history; anyone else (technicians) never does. */
const removedNoteText = n=> custFullRole() ? String(n?.text||"") : CUST_FULL_ROLES.includes(userById(n?.removedById)?.role) ? "Note removed by the office" : "Note removed";
function noteEl(j, n, editable){
  const vers = objList(n.versions);
  const r = el(`<div class="note"><div class="meta">${esc(n.by)} · ${esc(fmtDate(n.at))}${n.editedAt?` · edited by ${esc(n.editedBy||"?")} ${esc(fmtDate(n.editedAt))}`:""}</div><div class="curv" style="white-space:pre-wrap">${esc(n.text)}</div></div>`);
  const al = attListEl(n.attachments); if (al) r.appendChild(al);
  const mine = editable && n.byId && n.byId===S.userId;
  if (mine){
    const ab = el(`<div class="actionbar" style="margin-top:6px"><button type="button" class="btn ghost sm" data-ed>${icon("pencil","sm")} Edit</button><button type="button" class="btn ghost sm" data-rm>${icon("x","sm")} Remove</button></div>`);
    const eb = $("[data-ed]", ab), rb = $("[data-rm]", ab);
    eb.addEventListener("click", withBusy(eb, async ()=>{
      const text = await textBox("Edit note", n.text, "Save");
      if (text===null || text===n.text) return;
      await changeNote(j, n, {text});
    }));
    rb.addEventListener("click", withBusy(rb, async ()=>{
      if (!(await confirmBox("Remove this note?", custFullRole() ? "It is hidden from the notes, but kept in the history with your name and the time." : "It is hidden from the notes. The office keeps it in the history.", "Remove", true))) return;
      await changeNote(j, n, {removed:true});
    }));
    r.appendChild(ab);
  }
  /* Edited notes (owner, Dec 2026): old versions are office-only; others see the current text and the "edited" mark only. */
  if (vers.length && custFullRole()) r.appendChild(historyToggle(()=>{ const w = el(`<div class="stack tight"></div>`); vers.slice().reverse().forEach(v=> w.appendChild(el(`<div class="note old"><div class="meta">${esc(v.by||"")} · ${esc(fmtDate(v.at))} · replaced by ${esc(v.replacedBy||"?")} ${esc(fmtDate(v.replacedAt))}</div><div style="white-space:pre-wrap">${esc(v.text)}</div></div>`))); return w; }, vers.length));
  return r;
}
async function changeNote(j, n, ch){
  if (!(await freshJob(j, OPEN_STATUSES))) return;
  if (!jobGate(j, can.note)) return;
  /* Re-read the note: an edit made on another device must end up in the versions, not be lost. */
  try{ const snap = await db.doc("jobs/"+j.id+"/notes/"+n.id).get(); if (!snap || !snap.exists){ toast("This note no longer exists.", "bad"); renderMain(); return; } const d = snap.data()||{}; Object.keys(n).forEach(k=>{ if (k!=="id") delete n[k]; }); Object.assign(n, d); }
  catch(e){ console.error(e); toast("Couldn't check the latest version of this note. Try again.", "bad"); return; }
  if (n.removed){ toast("This note was already removed on another device.", "bad"); renderMain(); return; }
  if (n.byId!==S.userId){ toast("Only the person who wrote this note can change it.", "bad"); return; }
  const who = me()?.name||"";
  const patch = ch.removed ? {removed:true, removedAt:now(), removedBy:who, removedById:S.userId}
    : {text:ch.text, editedAt:now(), editedBy:who, versions:objList(n.versions).concat([{text:n.text, at:n.editedAt||n.at, by:n.editedBy||n.by, replacedAt:now(), replacedBy:who}])};
  if (!(await writeDoc("jobs/"+j.id+"/notes/"+n.id, patch, true))) return;
  Object.assign(n, patch);
  await logEvent(j.id, "note", {note: ch.removed ? `Note removed by ${who} (kept in history)` : `Note edited by ${who} (old text kept in history)`});
  toast(ch.removed ? "Note removed. It stays in the history." : "Note updated."); renderMain();
}
/* Stacked box with a prefilled text field. Resolves to the trimmed text, or null if cancelled. */
function textBox(title, value, okLabel){
  return new Promise(res=>{
    const b = el(`<form>${modalHead(title)}<div class="field"><label>Text *</label><textarea name="r"></textarea></div><div class="mf"><button type="button" class="btn" data-no>Cancel</button><button class="btn primary">${esc(okLabel||"Save")}</button></div></form>`);
    b.r.value = value||"";
    const ov = el(`<div class="overlay" role="dialog" aria-modal="true"></div>`); const box = el(`<div class="modal"></div>`);
    box.appendChild(b); ov.appendChild(box);
    let done = false; const finish = v=>{ if (done) return; done = true; ov.remove(); res(v); };
    ov._cancel = ()=>finish(null);
    $$("[data-close]", b).forEach(x=>x.addEventListener("click", ()=>finish(null)));
    $("[data-no]", b).addEventListener("click", ()=>finish(null));
    b.noValidate = true; b.addEventListener("submit", e=>{ e.preventDefault(); const v = b.r.value.trim(); if (!v){ fieldErr(b.r, "Type the text first."); return; } finish(v); });
    $("#overlays").appendChild(ov);
    setTimeout(()=>b.r.focus(), 20);
  });
}
function jobNotes(j, s){
  const editable = can.note(j);
  const wrap = el(`<div class="card"><div class="card-h"><div><h3>Notes</h3><div class="hint">Anything worth recording: what the customer reported, what you found, wind, odd details. Time-stamped. Private to the trade team.</div></div></div>
    ${editable?`<div class="stack" id="nbox"><textarea class="in" id="nt" name="note" placeholder="Type a note…"></textarea>${custFullRole()?`<div class="hint">Describe the work. Don't type customer names, phone numbers or gate codes here — use the customer's fields.</div>`:""}<div class="row between wrap"><span></span><button class="btn primary" id="add">${icon("plus","sm")} Add note</button></div></div><hr class="sep">`:""}
    <div class="stack tight" id="list"></div></div>`);
  const list = $("#list", wrap);
  const live = liveNotes(s), removed = objList(s.notes).filter(n=>n.removed);
  if (!live.length) list.innerHTML = `<div class="hint">No notes yet.</div>`;
  live.forEach(n=> list.appendChild(noteEl(j, n, editable)));
  if (removed.length) wrap.appendChild(historyToggle(()=>{ const w = el(`<div class="stack tight"></div>`); removed.forEach(n=> w.appendChild(el(`<div class="note old struck"><div class="meta">${esc(n.by)} · ${esc(fmtDate(n.at))} · removed by ${esc(n.removedBy||"?")} ${esc(fmtDate(n.removedAt))}</div><div style="white-space:pre-wrap">${esc(removedNoteText(n))}</div></div>`))); return w; }, removed.length));
  if (editable){
    const ta = $("#nt", wrap);
    const bar = addBar({textarea:ta});
    $("#nbox", wrap).insertBefore(bar.node, ta.nextSibling);
    autoDraft($("#nbox", wrap), {jobId:j.id, name:"note", noConflict:true}); /* offline round 1: the note text is kept until added */
    const addBtn = $("#add", wrap);
    addBtn.addEventListener("click", withBusy(addBtn, async ()=>{
      const text = ta.value.trim(); const pend = bar.pending();
      if (!text && !pend.length){ fieldErr(ta, "Type a note or add something first."); return; }
      if (!(await freshJob(j, OPEN_STATUSES))) return;
      if (!jobGate(j, can.note)) return;
      const up = await saveAttachments(pend);
      if (up.failed){ toast(`${up.failed} file(s) couldn't be uploaded. Nothing was saved — your note is still here.`, "bad"); return; }
      const rec = {text, by:me()?.name||ROLE_LABELS[S.role], byId:S.userId, at:now()};
      if (up.saved.length) rec.attachments = up.saved;
      /* Fixed id per note (kept across retries and in the draft): a late write is found, never saved twice. */
      const cr = await createOnce($("#nbox", wrap), "note", "n", "jobs/"+j.id+"/notes", rec, false, false, {what:"a new note", btn:"“Add note”"}); if (!cr.ok) return;
      const stored = cr.existed && cr.data ? cr.data : rec, newer = !!cr.diff?.length;
      const id = cr.id; if (!liveNotes(sub(j.id)).some(x=>x.id===id)) sub(j.id).notes.unshift(Object.assign({id}, stored));
      /* W1: the earlier try is what is stored. Newer changes stay in the form (not cleared) — Save adds them as a new note. */
      if (!newer){ ta.value = ""; bar.clear(); draftDone($("#nbox", wrap)); }
      const target = isField() ? {toRole:"supervisor", jobId:j.id} : (j.technicianId?{toUser:j.technicianId, jobId:j.id}:null);
      if (target) await notify(`${stored.by||rec.by} added a note on ${j.refNumber}.`, target);
      if (newer){ if (list.firstElementChild?.classList.contains("hint")) list.firstElementChild.remove(); list.prepend(noteEl(j, Object.assign({id}, stored), editable)); return; }
      if (!cr.existed) toast("Note added."); renderMain();
    }));
  }
  return wrap;
}
function setupDictation(btn, ta){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR){ btn.disabled = true; btn.title = "Dictation isn't supported in this browser."; return; }
  let rec = null, on = false;
  btn.addEventListener("click", ()=>{
    if (on){ rec && rec.stop(); return; }
    try{
      rec = new SR(); rec.lang = navigator.language || "en-CA"; rec.interimResults = true; rec.continuous = true;
      const base = ta.value ? ta.value.trim()+" " : "";
      rec.onresult = ev=>{ let t = ""; for (const r of ev.results) t += r[0].transcript; ta.value = base + t; };
      rec.onerror = ev=>{ toast(ev.error==="not-allowed"?"Microphone access was blocked.":"Dictation stopped.","bad"); };
      rec.onend = ()=>{ on=false; btn.innerHTML = icon("mic","sm")+" Dictate"; btn.classList.remove("danger"); };
      rec.start(); on = true; btn.innerHTML = icon("mic","sm")+" Listening… tap to stop"; btn.classList.add("danger");
    }catch(e){ toast("Dictation couldn't start.","bad"); }
  });
}

/* ---- media ---- */
function thumb(m){
  const isVid = (m.contentType||"").startsWith("video");
  const src = safeUrl(m.url, isVid?"media":"img");
  const t = el(`<div class="thumb">${!src?`<div class="empty" style="padding:18px 6px">${icon("image")}<div class="tiny">Can't show this file</div></div>`:isVid?`<video src="${esc(src)}" muted></video>`:`<img src="${esc(src)}" alt="${esc(m.category||"photo")}" loading="lazy">`}<span class="cap">${esc(m.category||"Photo")}</span></div>`);
  t.addEventListener("click", ()=>openLightbox(m)); return t;
}
function jobMedia(j, s){
  const editable = can.fieldWork(j);
  const wrap = el(`<div class="card"><div class="card-h"><div><h3>Photos &amp; video</h3><div class="hint">Before / after, nameplates, issues found. Tap a photo to view it full size.</div></div></div>
    ${editable?`<div class="row wrap"><select class="in" id="cat" style="width:auto">${MEDIA_CATS.map(c=>`<option>${c}</option>`).join("")}</select><input class="in" id="capt" placeholder="Caption (optional)" style="flex:1;min-width:160px"><label class="btn primary">${icon("camera","sm")} Add photo / video<input type="file" accept="image/*,video/*" capture="environment" multiple hidden></label></div><hr class="sep">`:""}
    <div class="thumbs" id="g"></div></div>`);
  const g = $("#g", wrap);
  if (!s.media.length) g.outerHTML = `<div class="hint">No photos yet.</div>`;
  s.media.forEach(m=>g.appendChild(thumb(m)));
  const fileIn = $("input[type=file]", wrap);
  fileIn?.addEventListener("change", async ev=>{
    const files = Array.from(ev.target.files||[]); if (!files.length) return;
    if (fileIn.dataset.busy){ return; }
    /* Read category and caption once, before any await, so every file in this batch gets the same values. */
    const category = $("#cat", wrap).value, caption = $("#capt", wrap).value.trim();
    const label = fileIn.closest("label"); fileIn.dataset.busy = "1"; fileIn.disabled = true; label?.setAttribute("aria-disabled","true"); if (label) label.style.opacity = ".45";
    let added = 0;
    markActionStart(); BUSY_N++; ACTION_N++;
    try{
      /* Same account check as every other action: a turned-off or deleted account must not add files. */
      if (!(await requireMe()) || !soloGate(j)) return;
      if (!can.fieldWork(j)){ toast("You can't add photos to this job.","bad"); render(); return; }
      if (!(await freshJob(j, OPEN_STATUSES))) return;
      if (!jobGate(j)) return;
      toast(`Uploading ${files.length} file(s)…`);
      for (const file of files){
        const up = await uploadFile(file); if (!up) continue;
        if (!(await jobWriteOk(j))) break; /* R39e W3 */
        const rec = {url:up.url, assetId:up.assetId, category, caption, contentType:file.type, at:now(), by:me()?.name||"", byId:S.userId};
        const id = await addDoc("jobs/"+j.id+"/media", rec, `Couldn't save “${file.name}”.`); if (!id) continue;
        sub(j.id).media.unshift(Object.assign({id}, rec)); added++;
      }
      if (added && isField()) await notify(`${me()?.name} added ${added} photo(s) on ${j.refNumber}.`, {toRole:"supervisor", jobId:j.id});
      if (added===files.length) toast("Added.");
      else if (added) toast(`Added ${added} of ${files.length} file(s). The others were not saved.`, "bad");
      else toast("Nothing was added.", "bad");
      if (added) renderMain();
    }catch(e){ console.error(e); toast("Something went wrong. Check the result before trying again.", "bad"); }
    finally{ BUSY_N--; delete fileIn.dataset.busy; fileIn.disabled = false; fileIn.value = ""; label?.removeAttribute("aria-disabled"); if (label) label.style.opacity = ""; }
  });
  return wrap;
}

/* ---- leak test ---- */
/* Leak result: only an explicit "Pass" counts as OK. Fail, Inconclusive or an unknown result is never shown as green. */
function leakResultKind(lt){
  if (!lt || lt.status!=="completed") return null;
  const r = String(lt.result||"");
  if (/^\s*pass/i.test(r)) return "pass";
  if (/fail/i.test(r)) return "fail";
  if (/inconclusive/i.test(r)) return "inconclusive";
  return "unknown";
}
/* The latest COMPLETED result across the current test and the history (history is kept in the order it was replaced).
   "Skipped" or "not recorded" never replaces a completed result — only a new completed result does. */
function effectiveLeak(j){
  const all = (Array.isArray(j.leakHistory) ? j.leakHistory : []).concat(j.leakTest ? [j.leakTest] : []);
  for (let i = all.length-1; i>=0; i--) if (all[i] && all[i].status==="completed") return all[i];
  return null;
}
/* true when the effective result is Fail / Inconclusive / unknown (anything but an explicit Pass). */
const leakNotPassed = j=>{ const k = leakResultKind(effectiveLeak(j)); return !!k && k!=="pass"; };
const LEAK_SKIP_BLOCKED = "A failed or inconclusive leak test needs a passing re-test or a red tag.";
/* Shows the effective result: a Fail / Inconclusive that was later "skipped" or cleared still shows as not OK.
   currentOnly: show just the current entry (the Leak tab shows the effective result in its own callout). */
function leakChip(j, currentOnly){
  const cur = j.leakTest||{status:"not_set"};
  const eff = currentOnly ? null : effectiveLeak(j);
  const useEff = !!eff && cur.status!=="completed" && leakResultKind(eff)!=="pass";
  const lt = useEff ? eff : cur;
  if (lt.status==="completed"){
    const k = leakResultKind(lt); const cls = k==="pass"?"ok":k==="fail"?"bad":"warn";
    const tagged = k!=="pass" && jobHazards(j).length>0;
    return `<div class="callout ${cls}">${icon(k==="pass"?"droplet":"alert")}<div><b>${esc(lt.result||"Result not recorded")}</b>${tagged?` <span class="pill bad">Appliance red-tagged</span>`:""}${k!=="pass"?`<div><b>Not OK —</b> ${k==="fail"?"a leak was found.":"the result needs a re-check."}</div>`:""}${useEff?`<div class="hint">Current entry: ${esc(leakSummary(cur))}. The last completed result still counts until a passing re-test is recorded.</div>`:""}<div class="hint">${esc(lt.method||"")}${lt.notes?" — "+esc(lt.notes):""}</div><div class="tiny faint">${esc(lt.by||"")} · ${esc(fmtDate(lt.at))}</div></div></div>`;
  }
  if (lt.status==="skipped") return `<div class="callout" style="--c:var(--slate)">${icon("droplet")}<div><b>Skipped</b>${lt.reason?` — ${esc(lt.reason)}`:""}<div class="tiny faint">${esc(lt.by||"")} · ${esc(fmtDate(lt.at))}</div></div></div>`;
  return `<div class="callout ${leakRelevant(j)?"warn":""}">${icon("droplet")}<div><b>Not recorded yet</b><div class="hint">${leakRelevant(j)?"Recommended for this job (gas work or new installation).":"Optional for this job — record it or skip it."}</div></div></div>`;
}
function leakSummary(lt){ return !lt || lt.status==="not_set" ? "not recorded" : lt.status==="skipped" ? `skipped (${lt.reason||"no reason"})` : (lt.result||"completed"); }
/* Build the patch that replaces the leak test and keeps the previous one in leakHistory. */
function leakPatch(j, next){
  const prev = j.leakTest;
  const hist = Array.isArray(j.leakHistory) ? j.leakHistory.slice() : [];
  if (prev && prev.status && prev.status!=="not_set") hist.push(Object.assign({}, prev, {replacedAt:now(), replacedBy:me()?.name||""}));
  return {leakTest:next, leakHistory:hist};
}
function jobLeak(j){
  /* Locked while in review or closed: a re-test has to be recorded before submitting. */
  const locked = !EDITABLE_READING_STATUSES.includes(j.status);
  const editable = can.fieldWork(j) && !locked; const lt = j.leakTest||{status:"not_set"};
  const skipBlocked = leakNotPassed(j) && !jobHazards(j).length;
  const eff = effectiveLeak(j);
  const hist = Array.isArray(j.leakHistory) ? j.leakHistory : [];
  const wrap = el(`<div class="card"><div class="card-h"><div><h3>Leak test</h3><div class="hint">Record it or skip it with a reason. A Fail or Inconclusive result stops the job from closing until a passing re-test is recorded or the appliance is red-tagged.</div></div></div>${leakChip(j, true)}
    ${lt.status!=="completed" && eff && leakNotPassed(j)?`<div class="callout bad mt">${icon("alert","sm")}<div><b>Last completed result: ${esc(eff.result||"not recorded")}</b> (${esc(fmtDate(eff.at))}). It still counts until a passing re-test is recorded${jobHazards(j).length?" — the appliance is red-tagged.":" or the appliance is red-tagged."}</div></div>`:""}
    ${locked && !isClosed(j)?`<div class="callout mt">${icon("lock","sm")}<div>The leak test is locked while the job is in review. A supervisor can send it back if a re-test is needed.</div></div>`:""}
    <div class="actionbar mt" id="a"></div>
    ${hist.length?`<h4 class="mt2" style="margin-bottom:6px">Earlier results</h4><div class="stack tight">${hist.slice().reverse().map((h,i)=>`<div class="note" data-lh="${i}"><div class="meta">${esc(h.by||"")} · ${esc(fmtDate(h.at))} · replaced ${esc(fmtDate(h.replacedAt))}${h.replacedBy?" by "+esc(h.replacedBy):""}</div>${esc(leakSummary(h))}${h.method?" · "+esc(h.method):""}${h.notes?" — "+esc(h.notes):""}</div>`).join("")}</div>`:""}</div>`);
  { const al = attListEl(lt.attachments); if (al) $("#a", wrap).before(al); }
  hist.slice().reverse().forEach((h,i)=>{ const al = attListEl(h.attachments); const box = $(`[data-lh="${i}"]`, wrap); if (al && box) box.appendChild(al); });
  const a = $("#a", wrap);
  if (editable && lt.status==="not_set"){
    const c = el(`<button class="btn primary">${icon("droplet","sm")} Record leak test</button>`); c.addEventListener("click", ()=>leakForm(j));
    const s = el(`<button class="btn" ${skipBlocked?"disabled":""}>Skip</button>`); s.addEventListener("click", ()=>leakSkip(j));
    a.append(c, s);
    if (skipBlocked) a.appendChild(el(`<span class="hint">${esc(LEAK_SKIP_BLOCKED)}</span>`));
  } else if (editable){
    const r = el(`<button class="btn sm">${icon("undo","sm")} Change</button>`);
    r.addEventListener("click", withBusy(r, async ()=>{
      if (!(await confirmBox("Change the leak test?", `The current result (${leakSummary(lt)}) will be moved to “Earlier results” and logged in the timeline. You then record a new result or skip.`, "Change"))) return;
      if (!(await freshJob(j, EDITABLE_READING_STATUSES))) return;
      if (!jobGate(j)) return;
      const before = leakSummary(j.leakTest);
      const patch = leakPatch(j, {status:"not_set"});
      if (!(await jobWriteOk(j))) return; /* R39e W3 */
      if (!(await writeDoc("jobs/"+j.id, patch, true))) return;
      Object.assign(j, patch);
      await logEvent(j.id, "leak", {note:`Leak test result cleared for a new entry (was: ${before})`});
      toast("Previous result kept in the history. Record a new result or skip."); renderMain();
    }));
    a.appendChild(r);
  }
  return wrap;
}
/* Offline round 1: what the job's leak test record was when a leak form was opened (a kept draft notes a change since). */
const leakStamp = j=> JSON.stringify([String(j?.leakTest?.status||""), String(j?.leakTest?.at||"")]);
function leakForm(j){
  const b = el(`<form>${modalHead("Record leak test", j.refNumber)}
    <div class="field"><label>Result *</label><select name="result"><option>Pass — no leak detected</option><option>Fail — leak detected</option><option>Inconclusive — re-check needed</option></select></div>
    <div class="field mt"><label>Method</label><select name="method"><option>Soap / bubble solution</option><option>Electronic gas detector</option><option>Pressure hold (manometer)</option><option>Nitrogen pressure test</option><option>Other</option></select></div>
    <div class="field mt"><label>Details</label><textarea name="notes" placeholder="Pressure held, duration, fittings checked…"></textarea></div>
    <div class="field mt" data-bar><label>Add photos, video, audio or files (optional)</label></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`);
  const bar = addBar({textarea:b.notes}); $("[data-bar]", b).appendChild(bar.node);
  showModal(b);
  autoDraft(b, {jobId:j.id, name:"leak", safety:["result"], stamp:leakStamp(j)}); /* the result is a safety record: never restored */
  onSubmit(b, async ()=>{
    if (!(await freshJob(j, EDITABLE_READING_STATUSES))){ closeOverlay(); return; }
    if (!jobGate(j)) return;
    const up = await saveAttachments(bar.pending());
    if (up.failed){ toast(`${up.failed} file(s) couldn't be uploaded. Nothing was saved — your entries are still here.`, "bad"); return; }
    const lt = {status:"completed", result:b.result.value, method:b.method.value, notes:b.notes.value.trim(), at:now(), by:me()?.name||""};
    if (up.saved.length) lt.attachments = up.saved;
    const patch = leakPatch(j, lt);
    if (!(await jobWriteOk(j))) return; /* R39e W3 */
    if (!(await writeDoc("jobs/"+j.id, patch, true))) return;
    Object.assign(j, patch);
    await logEvent(j.id, "leak", {note:lt.result});
    const k = leakResultKind(lt);
    if (k==="fail") await notify(`Leak test FAILED on ${j.refNumber}.`, {toRole:"managers", jobId:j.id, level:"safety"});
    else if (k==="inconclusive") await notify(`Leak test INCONCLUSIVE on ${j.refNumber} — re-check needed.`, {toRole:"managers", jobId:j.id, level:"safety"});
    draftDone(b); closeOverlay(); toast("Leak test recorded."); renderMain();
  });
}
function leakSkip(j){
  const b = el(`<form>${modalHead("Skip leak test", j.refNumber)}<div class="field"><label>Reason *</label><input name="reason" required placeholder="e.g. No gas connections touched"></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Skip</button></div></form>`);
  showModal(b);
  autoDraft(b, {jobId:j.id, name:"leakSkip", stamp:leakStamp(j)});
  onSubmit(b, async ()=>{
    const reason = b.reason.value.trim(); if (!reason){ fieldErr(b.reason, "Give a reason for skipping the leak test."); return; }
    if (!(await freshJob(j, EDITABLE_READING_STATUSES))){ closeOverlay(); return; }
    if (!jobGate(j)) return;
    if (!(await freshHazards({noRender:true}))) return;
    if (leakNotPassed(j) && !jobHazards(j).length){ toast(LEAK_SKIP_BLOCKED, "bad"); closeOverlay(); renderMain(); return; }
    const lt = {status:"skipped", reason, at:now(), by:me()?.name||""};
    const patch = leakPatch(j, lt);
    if (!(await jobWriteOk(j))) return; /* R39e W3 */
    if (!(await writeDoc("jobs/"+j.id, patch, true))) return;
    Object.assign(j, patch);
    await logEvent(j.id, "leak", {note:"Leak test skipped: "+reason});
    d12Send("leakskip_"+j.id+"_"+tsId(lt.at), `SAFETY: leak test SKIPPED on ${j.refNumber} by ${lt.by||"?"}. Open the job to see the reason.`, j); /* D12 (c), not awaited */
    draftDone(b); closeOverlay(); toast("Leak test skipped."); renderMain();
  });
}

/* ---- materials ---- */
/* Receipts open inside the app: photos in the lightbox, PDFs as a short-lived blob: URL. No data: links. */
function receiptKind(u){
  const s = String(u??"").trim();
  if (/^data:/i.test(s)) return /^data:image\//i.test(s) && safeUrl(s, "img") ? "img" : /^data:application\/pdf[;,]/i.test(s) ? "pdf" : null;
  return safeUrl(s, "href") ? "link" : null;
}
function dataUrlToBlob(u){
  const m = /^data:([^;,]*)((?:;[^;,]*)*?)(;base64)?,(.*)$/is.exec(String(u||""));
  if (!m) return null;
  try{
    const raw = m[3] ? atob(m[4]) : decodeURIComponent(m[4]);
    const a = new Uint8Array(raw.length); for (let i=0; i<raw.length; i++) a[i] = raw.charCodeAt(i) & 255;
    return new Blob([a], {type:m[1]||"application/octet-stream"});
  }catch(e){ console.error(e); return null; }
}
function openReceipt(m){
  const u = m.receiptUrl, k = receiptKind(u);
  const lb = ()=>openLightbox({url:u, category:"Receipt", caption:m.description, by:m.by, at:m.at, contentType:"image/*"});
  if (k==="img" || (k==="link" && /^image\//i.test(m.receiptType||""))) return lb();
  if (k==="pdf"){
    const blob = dataUrlToBlob(u); if (!blob){ toast("This receipt can't be opened.","bad"); return; }
    const b = URL.createObjectURL(blob);
    const w = window.open(b, "_blank");
    setTimeout(()=>URL.revokeObjectURL(b), 60000);
    if (!w) toast("The browser blocked the new tab. Allow pop-ups to view the PDF.","bad");
    return;
  }
  if (k==="link"){ window.open(safeUrl(u, "href"), "_blank", "noopener,noreferrer"); return; }
  toast("This receipt can't be opened here.","bad");
}
const lineTotal = m=> Number(m.qty ?? 1)*Number(m.unitCost||0);
function expensePill(s){ const map = {approved:["ok","Approved"], rejected:["bad","Rejected"], clarify:["warn","Question"], pending:["slate","Pending"]}; const k = s||"pending"; const m = Object.hasOwn(map, k) ? map[k] : ["slate", String(k)]; return `<span class="pill ${esc(m[0])}">${esc(m[1])}</span>`; }
function jobMaterials(j, s){
  const editable = can.fieldWork(j);
  const total = s.materials.reduce((n,m)=>n+lineTotal(m),0);
  const wrap = el(`<div class="card"><div class="card-h"><div><h3>Materials &amp; expenses</h3><div class="hint">Parts used and anything bought for this job. Goes to accounting for approval.</div></div>${editable?`<button class="btn primary" id="add">${icon("plus","sm")} Add</button>`:""}</div><div id="t"></div>
    ${s.materials.length?`<div class="row between mt"><span class="hint">${s.materials.length} item(s)</span><b class="mono">${money(total)}</b></div>`:""}</div>`);
  $("#add", wrap)?.addEventListener("click", ()=>materialForm(j));
  const t = $("#t", wrap);
  if (!s.materials.length){ t.innerHTML = `<div class="hint">Nothing logged yet.</div>`; return wrap; }
  s.materials.forEach(m=>{
    const r = el(`<div class="note" style="margin-bottom:8px"><div class="row between wrap"><div><b>${esc(m.description)}</b><div class="hint">${esc(m.qty)} × ${money(m.unitCost)} · ${esc(m.source||"")}${m.receiptUrl?(receiptKind(m.receiptUrl)?` · <button type="button" class="btn ghost sm" data-rc>${icon("receipt","sm")} View receipt</button>`:` · receipt stored (can't be opened here)`):""}</div></div><div class="row"><b class="mono">${money(lineTotal(m))}</b>${expensePill(m.status)}</div></div></div>`);
    $("[data-rc]", r)?.addEventListener("click", ()=>openReceipt(m));
    { const al = attListEl(m.attachments); if (al) r.appendChild(al); }
    if (m.status==="clarify"){
      r.appendChild(el(`<div class="callout warn" style="margin-top:8px">${icon("message","sm")}<div><b>${esc(m.decidedBy||"Accounting")} asks:</b> ${esc(m.clarifyMsg||"")}</div></div>`));
      if ((isField() && j.technicianId===S.userId) || S.role==="owner"){
        const rep = el(`<div class="row mt"><input class="in" placeholder="Your answer…"><button class="btn primary sm">Reply</button></div>`);
        const repBtn = $("button", rep);
        repBtn.addEventListener("click", withBusy(repBtn, async ()=>{
          const v = $("input", rep).value.trim(); if (!v){ fieldErr($("input", rep), "Type your answer first."); return; }
          if (!(await freshJob(j))) return;
          if (!jobGate(j, x=> (isField() && x.technicianId===S.userId) || S.role==="owner")) return;
          const patch = {status:"pending", reply:v, repliedAt:now()};
          if (!(await writeDoc("jobs/"+j.id+"/materials/"+m.id, patch, true))) return;
          Object.assign(m, patch);
          await notify(`${me()?.name} answered your question about “${m.description}” on ${j.refNumber}.`, {toRole:"accountant", jobId:j.id});
          toast("Reply sent to accounting."); renderMain();
        }));
        r.appendChild(rep);
      }
    }
    if (m.reply && m.status!=="clarify") r.appendChild(el(`<div class="hint" style="margin-top:6px">Tech reply: ${esc(m.reply)}</div>`));
    t.appendChild(r);
  });
  return wrap;
}
function materialForm(j){
  const b = el(`<form>${modalHead("Add material or expense", j.refNumber)}
    <div class="grid g2"><div class="field" style="grid-column:1/-1"><label>Description *</label><datalist id="vanlist">${vanItems(S.userId).filter(i=>!i.removed).map(i=>`<option value="${esc(i.name)}">`).join("")}</datalist><input name="description" list="vanlist" required placeholder="e.g. Flame sensor, 1/2&quot; gas cock"></div>
    <div class="field"><label>Quantity</label><input name="qty" type="number" min="0" step="0.01" value="1"></div>
    <div class="field"><label>Unit cost ($)</label><input name="unitCost" type="number" min="0" step="0.01" value="0"></div>
    <div class="field"><label>Source</label><select name="source"><option>Van stock</option><option>Supplier purchase</option><option>Customer-supplied</option></select></div>
    <div class="field"><label>Receipt photo</label><input type="file" name="receipt" accept="image/*,application/pdf"></div>
    <div class="field" style="grid-column:1/-1" data-bar><label>More photos, video, audio, files or text (optional)</label></div></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`);
  const bar = addBar(); $("[data-bar]", b).appendChild(bar.node);
  showModal(b);
  autoDraft(b, {jobId:j.id, name:"material", noConflict:true}); /* offline round 1 (the receipt file is not kept) */
  onSubmit(b, async ()=>{
    /* W6: an earlier try already saved this expense — only the choice shown in the form (never a second expense). */
    if (b._expLate){ toast("Choose “Replace earlier expense” or “Keep earlier and discard this”.", "bad"); return; }
    const description = b.description.value.trim(); if (!description){ fieldErr(b.description, "Enter a description."); return; }
    const qty = parseNum(b.qty.value===""?"1":b.qty.value, false), unitCost = parseNum(b.unitCost.value===""?"0":b.unitCost.value, false);
    if (qty===null || b.qty.validity.badInput){ fieldErr(b.qty, "Quantity must be a number, 0 or more."); return; }
    if (b.unitCost.validity.badInput){ fieldErr(b.unitCost, "Unit cost must be a number, 0 or more."); return; }
    if (unitCost===null){ fieldErr(b.unitCost, "Unit cost must be a number, 0 or more."); return; }
    if (b.qty.validity.stepMismatch){ fieldErr(b.qty, "Quantity: use at most 2 decimal places."); return; }
    if (b.unitCost.validity.stepMismatch){ fieldErr(b.unitCost, "Unit cost: use at most 2 decimal places (cents)."); return; }
    if (!(await freshJob(j, OPEN_STATUSES))){ closeOverlay(); return; }
    if (!jobGate(j)) return;
    const file = b.receipt.files[0]; let up = {url:null, assetId:null};
    /* The receipt uploaded by an earlier try of this form is reused (never uploaded twice, same record content). */
    if (file){ up = b._rcpt && b._rcpt.file===file ? b._rcpt.up : await uploadFile(file); if (!up) return; b._rcpt = {file, up}; }
    const more = await saveAttachments(bar.pending());
    if (more.failed){ toast(`${more.failed} file(s) couldn't be uploaded. Nothing was saved — your entries are still here.`, "bad"); return; }
    const rec = {description, qty, unitCost, source:b.source.value, receiptUrl:up.url, receiptAssetId:up.assetId, receiptType:file?String(file.type||""):null, status:"pending", by:me()?.name||"", byId:S.userId, at:now()};
    if (more.saved.length) rec.attachments = more.saved;
    const EXP_KEYS = ["description","qty","unitCost","source","receiptUrl","receiptType","attachments"];
    if (!(await jobWriteOk(j))) return; /* R39e W3 */
    const cr = await createOnce(b, "material", "m", "jobs/"+j.id+"/materials", rec, false, false, {what:"a new expense", keys:EXP_KEYS,
      newerMsg:"An earlier try already saved this expense. Your newer changes were NOT saved yet — they are still in the form. Choose below."}); if (!cr.ok) return;
    const stored = cr.existed && cr.data ? cr.data : rec;
    const id = cr.id; if (!sub(j.id).materials.some(x=>x.id===id)) sub(j.id).materials.unshift(Object.assign({id}, stored));
    /* W1: accounting is told about the expense actually stored. */
    await notify(`New expense on ${j.refNumber}: ${stored.description} (${money(lineTotal(stored))}).`, {toRole:"accountant", jobId:j.id});
    if (cr.diff?.length){ b._rcpt = null; expLateChoice(b, j, cr.id, stored, rec); return; } /* W6: replace the earlier expense, or keep it */
    draftDone(b); closeOverlay(); if (!cr.existed) toast("Saved and sent to accounting."); renderMain();
  });
}

/* W6: an earlier try of a new expense arrived and this try differs. Never a second expense: still pending (not decided) →
   "Replace earlier expense" (fresh re-read, still pending, then the newer values are written over it, the old values kept in
   its history, accounting told) or "Keep earlier and discard this". Already decided → say so; the form text stays. */
const EXP_DECIDED = {approved:"approved", rejected:"rejected", clarify:"questioned by accounting"};
function expLateChoice(b, j, mid, stored, rec){
  $("[data-explate]", b)?.remove(); b._expLate = true;
  const saveB = b.querySelector(".mf .btn.primary"); if (saveB) saveB.hidden = true;
  const decided = st=> (st||"pending")!=="pending";
  const box = el(`<div class="callout bad mt" data-explate role="alert">${icon("alert","sm")}<div style="flex:1"></div></div>`);
  const body = $("div", box);
  const showDecided = st=>{ body.innerHTML = `<b>The earlier expense was already ${esc(EXP_DECIDED[st]||st)} — talk to accounting.</b><div class="hint">Your newer entries are still in this form (not saved).</div>`; };
  if (decided(stored.status)) showDecided(stored.status);
  else {
    body.innerHTML = `<b>An earlier try already saved this expense (${esc(stored.description||"")}, ${esc(money(lineTotal(stored)))}). Your newer entries are NOT saved.</b><div class="row wrap mt"><button type="button" class="btn primary sm" data-exprep>Replace earlier expense</button><button type="button" class="btn sm" data-expkeep>Keep earlier and discard this</button></div>`;
    const rb = $("[data-exprep]", box), kb = $("[data-expkeep]", box);
    rb.setAttribute("data-online", ""); /* replacing a saved expense: online only (OFFLINE-PLAN) */
    kb.addEventListener("click", ()=>{ draftDone(b); closeOverlay(); toast("The earlier expense is kept. This one was discarded."); renderMain(); });
    rb.addEventListener("click", withBusy([rb, kb], async ()=>{
      if (needSignal()) return;
      if (!(await freshJob(j, OPEN_STATUSES))){ closeOverlay(); return; }
      if (!jobGate(j)) return;
      const path = "jobs/"+j.id+"/materials/"+mid;
      const at = now(), who = me()?.name||"";
      const mkPatch = cur=>{ const patch = {}; EXP_KEYS_REPL.forEach(k=>{ patch[k] = rec[k] ?? null; });
        patch.history = objList(cur.history).concat([{at, by:who, byId:S.userId||null, replaced:EXP_KEYS_REPL.reduce((o,k)=>{ o[k] = cur[k] ?? null; return o; }, {})}]);
        patch.updatedAt = at; patch.updatedBy = who; return patch; };
      let cur = null, patch = null;
      if (typeof db.runTransaction==="function"){
        /* The database can check "still pending" and write in one step (no race with accounting's decision). */
        let why = null;
        try{
          await writeLimit(db.runTransaction(async t=>{
            why = null; cur = null; patch = null;
            const ref = db.doc(path), snap = await t.get(ref);
            if (!snap || !snap.exists){ why = "gone"; return; }
            const d = snap.data()||{}; if (decided(d.status)){ why = "decided"; cur = d; return; }
            cur = d; patch = mkPatch(d); t.update(ref, patch);
          }));
        }catch(e){ console.error(e); toast("Couldn't replace the earlier expense (no answer from the server). Check the job's materials before trying again.", "bad"); return; }
        if (why==="gone"){ toast("The earlier expense no longer exists. Nothing was changed.", "bad"); return; }
        if (why==="decided"){ showDecided(cur.status); return; }
      } else {
        /* No transactions: re-read, then write. A ~1 second window remains in which accounting could decide the expense
           between the read and the write (OFFLINE-PLAN, platform limits). */
        try{ const snap = await db.doc(path).get();
          if (snap && snap.metadata && snap.metadata.fromCache){ toast("Couldn't read the earlier expense from the server (only a copy on this phone). Try again when you have signal — nothing was changed.", "bad"); return; }
          cur = snap && snap.exists ? (snap.data()||{}) : null; }
        catch(e){ console.error(e); toast("Couldn't read the earlier expense. Try again — nothing was changed.", "bad"); return; }
        if (!cur){ toast("The earlier expense no longer exists. Nothing was changed.", "bad"); return; }
        if (decided(cur.status)){ showDecided(cur.status); return; }
        patch = mkPatch(cur);
        if (!(await writeDoc(path, patch, true))) return;
      }
      const loc = sub(j.id).materials.find(x=>x.id===mid); if (loc) Object.assign(loc, cur, patch); else sub(j.id).materials.unshift(Object.assign({id:mid}, cur, patch));
      await notify(`Expense updated on ${j.refNumber}: ${patch.description} (${money(lineTotal(Object.assign({}, cur, patch)))}) — replaces “${cur.description||""}” (${money(lineTotal(cur))}).`, {toRole:"accountant", jobId:j.id});
      draftDone(b); closeOverlay(); toast("Earlier expense replaced. Accounting was told."); renderMain();
    }));
  }
  (b.querySelector(".mf") || b).before(box);
}
const EXP_KEYS_REPL = ["description","qty","unitCost","source","receiptUrl","receiptAssetId","receiptType","attachments"];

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
const pendScopeOk = d=> !!d && typeof d==="object" && draftModeOk(d) && d.ws==="legacy";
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
/* ---- D9 (owner, Dec 2026): a safety timeline line that keeps failing to save ----
   Age = from its first failed save (firstFailAt; never reset by a retry). 3 days: first warning on this device (a banner + a
   toast once). 7 days: second warning (toast once), a notice to the office (fixed id pendwarn_<entry id>; managers, or the
   owner when the job has no valid supervisor — as hzReportTargets) saying which job's timeline is missing a line, and a
   banner that stays until the line is saved. The office can add the line by hand (pendAddByHand). The pending line is never
   deleted here, and nothing here blocks any work. */
const PEND_WARN1 = 3*DAY, PEND_WARN2 = 7*DAY;
let PEND_WARN_RUN = false;
const pendWaiting = ()=> [...HZ_IMMLOG, ...HZ_LATELOG].filter(([nid, x])=> x && x.jid && pendCur(x) && !NOTE_LOGGED.has(nid) && !NOTE_RETRY.get(nid)?.refused);
const pendAge = x=>{ const v = ts(x.firstFailAt); return Number.isFinite(v) ? Date.now()-v : 0; };
async function pendSave(nid, x){
  if (!x.skey) return;
  try{ const api = await idb(); if (pendLogMap(nid).get(nid)===x && !NOTE_LOGGED.has(nid)) await api.put("drafts", x.skey, pendDoc(nid, x)); }catch(e){ console.error("pending entry store", e); }
}
/* The office notice for one entry (pendwarn_<entry id>): what is needed to add the line by hand travels with it. */
async function pendWarnNotify(nid, x){
  const j = jobById(x.jid), ref = j?.refNumber || x.jid;
  const role = j && hzReportTargets(j).roles.includes("owner") ? "owner" : "managers";
  const days = Math.max(7, Math.floor(pendAge(x)/DAY));
  const why = x.refused ? "the server refused to save it from a device" : `a device couldn't save it for ${days} days`; /* round 2f W3 */
  const msg = `SAFETY: the safety timeline of job ${ref} is missing a line — ${why}. The line: “${String(x.note||"").slice(0,300)}”. Open the job's timeline (or this notice) to add the missing line by hand.`;
  const pend = Object.assign({jid:x.jid, eid:nid, note:String(x.note||""), by:String(x.by||""), byId:x.byId||null, type:"hazard", firstFailAt:x.firstFailAt},
    pendIso(x.eventAt)?{eventAt:x.eventAt}:{}, (x.keptId||x.repId)?{hzReportId:x.keptId||x.repId}:{}, x.causeId?{causeReportId:x.causeId}:{});
  return notifyOnce("pendwarn_"+nid, msg, {toRole:role, jobId:x.jid, level:"safety", kind:"pendwarn", pend}, {bg:true, noToast:true});
}
async function pendWarnCheck(){
  if (PEND_WARN_RUN) return; PEND_WARN_RUN = true;
  try{
    const all = pendWaiting(), g = PEND_GEN;
    for (const [nid, x] of all) if (!pendIso(x.firstFailAt)){ x.firstFailAt = new Date(Date.now()).toISOString(); await pendSave(nid, x); }
    /* Round 2f W3: a refused line: the office notice at once (if not sent yet), and a server read (every 5 minutes) to see
       whether the line is there now — then it is cleaned up as a saved line (noteFollow). No 3- / 7-day warnings for it (the
       person was told at once, and the office notice has the same fixed id, so it is never sent twice). */
    for (const [nid, x] of all.filter(([, x])=> x.refused)){
      if (g!==PEND_GEN) break;
      if (!x.officeTold) await pendRefusedTell(nid, x);
      if (isOffline() || Date.now() < (PEND_CHK.get(nid)||0) || pendLogMap(nid).get(nid)!==x) continue;
      PEND_CHK.set(nid, Date.now()+(PEND_QUIET.has(nid) ? PEND_QUIET_MS : PEND_CHK_MS));
      const flag = ()=> nid.startsWith("lateupd_") ? (x.repId ? hzrToldFlag(x.repId, "handledChainToldAt") : true) : (x.keptId ? hzrToldFlag(x.keptId, "immKeptToldAt") : true);
      /* Round 2g W2: cleaned up when (a) the line is found on the server, or (b) the office notice pendwarn_<id> can be read
         and is solved (resolvedAt: added by hand or found saved). */
      const lc = await createCheck("jobs/"+x.jid+"/events/"+nid);
      if (g!==PEND_GEN || pendLogMap(nid).get(nid)!==x) continue;
      if (lc.state==="yes"){
        if (await noteFollow(nid, {created:true}, false, ()=>{ const evs = (S.jobSub[x.jid] = S.jobSub[x.jid]||emptySub()).events;
          if (!evs.some(e=>e && e.id===nid)) evs.push(Object.assign({}, lc.data||{}, {id:nid})); return true; }, flag)){ PEND_CHK.delete(nid); PEND_QUIET.delete(nid); }
        continue;
      }
      const nc = await createCheck("notifications/pendwarn_"+nid);
      if (g!==PEND_GEN || pendLogMap(nid).get(nid)!==x) continue;
      if (nc.state==="yes" && nc.data && nc.data.resolvedAt){
        if (await noteFollow(nid, {created:true}, false, ()=> true, flag)){ PEND_CHK.delete(nid); PEND_QUIET.delete(nid); }
        continue;
      }
      /* Both reads truly refused (a real code) after the office was told: nothing more this phone can do — quiet banner, a read
         once an hour, the line kept. A read that works again ends the quiet state; a network failure keeps the state as it is. */
      const hard = c=> c.state==="unknown" && hardRefused(writeFailKind(c.error), c.error);
      if (x.officeTold && hard(lc) && hard(nc)) PEND_QUIET.add(nid);
      else if (lc.state!=="unknown" || nc.state!=="unknown") PEND_QUIET.delete(nid);
      PEND_CHK.set(nid, Date.now()+(PEND_QUIET.has(nid) ? PEND_QUIET_MS : PEND_CHK_MS));
    }
    const list = pendWaiting().filter(([, x])=> !x.refused);
    const w1 = list.filter(([, x])=> pendAge(x) >= PEND_WARN1), w2 = list.filter(([, x])=> pendAge(x) >= PEND_WARN2);
    const n1 = w1.filter(([, x])=> !x.warn1Told && !x.warn2Told), n2 = w2.filter(([, x])=> !x.warn2Told);
    if (n2.length){ n2.forEach(([, x])=>{ x.warn2Told = true; x.warn1Told = true; });
      toast(`${w2.length} safety timeline line(s) still couldn't be saved after 7 days. The office is being told and can add the line by hand. Check your signal or sign-in — your work is not blocked.`, "bad", 15000)._keep = true; }
    else if (n1.length){ n1.forEach(([, x])=>{ x.warn1Told = true; });
      toast(`${w1.length} safety timeline line(s) couldn't be saved for 3 days — check your signal or sign-in.`, "bad", 15000)._keep = true; }
    for (const [nid, x] of n1.concat(n2)) await pendSave(nid, x);
    for (const [nid, x] of w2){
      if (g!==PEND_GEN) break;
      if (x.officeTold || pendLogMap(nid).get(nid)!==x) continue;
      const r = await pendWarnNotify(nid, x);
      if (r.ok){ x.officeTold = true; await pendSave(nid, x); }
      else pendOfficeFailTell(nid, x); /* round 2g W1 */
    }
  }catch(e){ console.error("pending warnings", e); }
  finally{ PEND_WARN_RUN = false; pendWarnBanner(); }
}
/* The banner on this device: 3 days → first warning; 7 days → stays until the line is saved (or added by hand). */
function pendWarnBanner(){
  const b = document.getElementById("pendWarn"); if (!b) return;
  const all = pendWaiting(), rfAll = all.filter(([, x])=> x.refused), list = all.filter(([, x])=> !x.refused);
  /* Round 2g W2: refused lines in the quiet state (office told, this phone can read nothing) are listed apart. W1 wins: a line
     whose office notice was refused is never quiet. */
  const rq = rfAll.filter(([nid, x])=> x.officeTold && PEND_QUIET.has(nid) && !pendOfficeRefused(nid)).length;
  const rfl = rfAll.filter(([nid, x])=> !(x.officeTold && PEND_QUIET.has(nid) && !pendOfficeRefused(nid))), rf = rfl.length;
  const w2l = list.filter(([, x])=> pendAge(x) >= PEND_WARN2);
  const w1 = list.filter(([, x])=> pendAge(x) >= PEND_WARN1).length, w2 = w2l.length;
  /* Round 2f W3: a line the server refused shows the 7-day banner at once (its own words). Round 2g W1: never "being sent" /
     "was told" when the office notice was refused too. */
  const CALL = "The office could not be told — call them now and ask them to add the line by hand.";
  const rtxt = rf ? `<b>${rf} safety timeline line(s) were refused by the server.</b> ${rfl.some(([nid])=> pendOfficeRefused(nid)) ? CALL : rfl.every(([, x])=> x.officeTold) ? "The office was told and they can add the line by hand." : "The office notice is being sent (tried again until it arrives) and they can add the line by hand."} This stays until the line is added — your work is not blocked.` : "";
  const qtxt = rq ? `${rq} refused safety timeline line(s): Office told — nothing more this phone can do. The line is kept and checked once an hour.` : "";
  const txt2 = w2 ? `<b>${w2} safety timeline line(s) couldn't be saved for 7 days.</b> ${w2l.some(([nid])=> pendOfficeRefused(nid)) ? CALL : w2l.every(([, x])=> x.officeTold) ? "The office was told and can add the line by hand." : "The office is being told (tried again until it arrives) and can add the line by hand."} Check your signal or sign-in. This stays until the line is saved — your work is not blocked.`
    : w1 ? `<b>${w1} safety timeline line(s) couldn't be saved for 3 days</b> — check your signal or sign-in. It is tried again automatically.` : "";
  const txtAll = [rtxt, txt2, qtxt].filter(Boolean).join(" ");
  const stage = (w2 || rf) ? "2" : w1 ? "1" : rq ? "q" : "";
  b.hidden = !txtAll; b.dataset.stage = stage;
  /* The quiet state: info colour, no alert role (nothing urgent left for this phone). */
  b.classList.toggle("bad", stage!=="q"); b.setAttribute("role", stage==="q" ? "status" : "alert");
  /* Round 2c W8: compared with the last content written (b._h) — innerHTML reads back differently, so it was rebuilt each time. */
  if (txtAll){ const h = `${icon("alert","sm")}<div>${txtAll}</div>`; if (b._h!==h){ b.innerHTML = h; b._h = h; } }
}
/* Checked every minute too, whatever the mode or signal (the sync stops while offline — exactly when lines fail to save).
   Round 2c: also the read marks of notices opened with no signal (openedRetry; it waits for signal itself). */
setInterval(()=>{ pendWarnCheck().catch(e=>console.error("pending warnings", e)); d12Tick().catch(e=>console.error("safety notices", e)); openedRetry().catch(e=>console.error("read marks", e)); }, 60000);
/* ---- D12 (owner, Dec 2026): more level-2 SAFETY notices to the supervisor + managers (the owner and the team's G2/G1s when
   the job has no valid supervisor — the same rule as hazard reports, hzReportTargets) for: (a) a high flue CO reading (the
   app's existing warning: HVAC job, air-free flue CO >= 400 ppm — no new limit), (b) a job recorded "Left unsafe" (cancel /
   leave form), (c) a leak test skipped, (d) a red tag's written notice that becomes overdue (noticeOverdue).
   One notice per recipient with a FIXED id <event>__<recipient> (cohigh_<job>_<time>, leftunsafe_<job>_<time>,
   leakskip_<job>_<time>, overdue_<red tag id>), so a retry can never send it twice. The text has the job ref only (no
   customer name or address). (a)–(c) are kept in a small queue on this device (local storage: ids + the app's own text)
   until sent — tried right away, on every sync and every minute, also after a reload. (d) is worked out from the red tags
   on every sync and every minute — round 2c (owner): ONLY on office devices (owner, supervisor, dispatcher — the app has no
   separate "manager" role; "managers" = owner + supervisor), never offline, and each red tag sends it once: the confirmed
   notice ids are kept on the phone (D12_OD_KEY, ids only) so they are not checked again after a reload.
   Round 2c: one person, one notice per event — the role notice lists the people who got their own copy (notTo).
   byId = the person who caused it (their own level-2 notice is listed quietly, D13). Nothing here ever blocks work. */
const D12_KEY = ()=> "sr_d12q_"+mode;
function d12Load(){ try{ const a = JSON.parse(lsGet(D12_KEY())||"[]"); return Array.isArray(a) ? a.filter(x=>x && typeof x.nid==="string" && SAFE_ID.test(x.nid) && typeof x.msg==="string" && x.target && typeof x.target==="object") : []; }catch(e){ return []; } }
const d12Store = a=> lsSet(D12_KEY(), JSON.stringify(a));
const tsId = v=>{ const t = ts(v); return Number.isFinite(t) ? Math.floor(t).toString(36) : "x"; };
/* The recipients: [{suffix, target}] — users first, then the role. */
function d12Targets(j){
  const t = j ? hzReportTargets(j) : {users:[], roles:["managers"]};
  const users = idList(t.users).filter(id=>SAFE_ID.test(id));
  return users.map(id=>({sfx:id, target:{toUser:id}}))
    .concat(t.roles.map(r=>({sfx:"r-"+r, target:Object.assign({toRole:r}, users.length?{notTo:users}:{})})));
}
const d12Items = (base, msg, j, extra)=> d12Targets(j).map(x=>({nid:base+"__"+x.sfx, msg, target:Object.assign({}, x.target, j?{jobId:j.id}:{}, extra||{}, {level:"safety", kind:"d12"})}));
/* (a)–(c): queue, then try to send now (not awaited by the callers). */
function d12Send(base, msg, j, extra){
  try{
    if (!SAFE_ID.test(base)) return Promise.resolve();
    const q = d12Load(), have = new Set(q.map(x=>x.nid));
    d12Items(base, msg, j, Object.assign({byId:me()?.id||null}, extra||{})).forEach(it=>{ if (!have.has(it.nid) && !NOTE_OK.has(it.nid)) q.push(Object.assign(it, {at:now()})); });
    d12Store(q);
  }catch(e){ console.error("safety notice queue", e); }
  return d12Flush().catch(e=>console.error("safety notices", e));
}
let D12_RUN = null;
const D12_REFUSED = new Set();
/* Round 2f W1 (plan, "Alarm details"): a D12 safety notice not sent yet — the server said "refused" without a real code, or it
   is still unsent 30 minutes after it was made — is told ONCE ("not sent yet — call them now"); it stays queued and is
   retried. One event goes to several recipients (<event>__<recipient>) with the same text, so it is told once per EVENT id
   (every queued item of it counts as told). D12_TOLD: event ids only, in memory (this page) — after a reload a notice still
   unsent is told once more, which is a useful reminder, and nothing more is kept on the phone. */
const D12_TOLD = new Set(), D12_LATE_MS = 30*60*1000;
const d12Base = nid=>{ const i = String(nid).lastIndexOf("__"); return i>0 ? String(nid).slice(0, i) : String(nid); };
/* Round 2g S3: the queue belongs to this DEVICE (any person on it), so the words say "from this device".
   S4: od = an overdue-notice alert (office devices): its own words. */
function d12TellUnsent(items, od){
  for (const it of items){ const k = d12Base(it.nid); if (D12_TOLD.has(k) || NOTE_OK.has(it.nid)) continue; D12_TOLD.add(k);
    toast(od ? `Overdue-notice alert to the managers not sent yet — it will be tried again. The alert: ${String(it.msg).slice(0,160)}`
      : `A safety notice from this device to the office was not sent yet — it will be tried again. Call them now: ${String(it.msg).slice(0,160)}`, "bad", 15000)._keep = true; }
}
const d12Late = at=>{ const t = ts(at); return Number.isFinite(t) && Date.now()-t >= D12_LATE_MS; };
async function d12Flush(){
  if (D12_RUN) return D12_RUN;
  D12_RUN = (async ()=>{
    let sent = false;
    /* (b) still unsent 30 minutes after it was made (also with no signal — long outages). Round 2g S2: online, the send loop
       runs first and only the items STILL queued after it are told; offline, told first (nothing is sent). */
    const tellLate = ()=> d12TellUnsent(d12Load().filter(it=> d12Late(it.at) && !NOTE_RETRY.get(it.nid)?.refused));
    const off = isOffline();
    if (off) tellLate();
    for (const it of d12Load()){
      if (isOffline()) break;
      const r = await notifyOnce(it.nid, it.msg, it.target, {bg:true, noToast:true});
      if (r.ok || NOTE_RETRY.get(it.nid)?.refused){
        d12Store(d12Load().filter(x=>x.nid!==it.nid));
        if (r.ok) sent = true;
        else if (!D12_REFUSED.has(it.nid)){ D12_REFUSED.add(it.nid); toast(`A safety notice to the office could not be sent — the server refused it. Call them: ${it.msg.slice(0,160)}`, "bad", 15000)._keep = true; }
      }
      else if (r.kind==="refused") d12TellUnsent([it]); /* (a) "refused" without a real code: kept and retried */
    }
    if (!off) tellLate();
    if (sent) try{ renderTop(); }catch(e){}
  })();
  try{ return await D12_RUN; } finally{ D12_RUN = null; }
}
/* (d) written notice overdue: every red tag whose written notice is overdue, once per recipient. */
let D12_OD_RUN = false;
const D12_OD_FIRST = new Map(); /* round 2f: overdue notice id → first try on this page (memory only) */
const D12_OD_KEY = ()=> "sr_d12od_"+mode, D12_OD_MAX = 2000;
const D12_OD_ROLES = ["owner","supervisor","dispatcher"]; /* office devices (round 2c, owner) */
function d12OdLoad(){ try{ const a = JSON.parse(lsGet(D12_OD_KEY())||"[]"); return new Set(Array.isArray(a) ? a.filter(x=>typeof x==="string" && SAFE_ID.test(x)) : []); }catch(e){ return new Set(); } }
function d12OdAdd(nid){ const s = d12OdLoad(); if (s.has(nid)) return; s.add(nid); lsSet(D12_OD_KEY(), JSON.stringify([...s].slice(-D12_OD_MAX))); }
async function d12OverdueCheck(){
  if (D12_OD_RUN || !me() || isOffline() || !D12_OD_ROLES.includes(S.role)) return;
  D12_OD_RUN = true;
  try{
    let sent = false;
    const done = d12OdLoad();
    for (const h of objList(S.hazards)){
      if (!h || !SAFE_ID.test(String(h.id)) || !noticeOverdue(h)) continue;
      const j = h.jobId ? jobById(h.jobId) : null, due = noticeDue(h);
      const what = j ? `the red tag on ${j.refNumber}` : `the red tag on ${h.equipmentId ? equipmentLabel(equipmentById(h.equipmentId)) : "an appliance"} (${h.jobId ? "job not found" : "no job linked"})`;
      const msg = `SAFETY: the written notice for ${what} is OVERDUE (${badDate(due) ? "its due date can't be read" : "was due "+dueText(due)}). Send it and record it on the red tag.`;
      for (const it of d12Items("overdue_"+h.id, msg, j, {hazardId:h.id})){
        if (done.has(it.nid) || NOTE_OK.has(it.nid)) continue;
        /* Round 2f (suggestion d): the same one-time "not sent yet" toast as W1 — 30 minutes after this page first tried it. */
        if (!NOTE_RETRY.get(it.nid)?.refused && D12_OD_FIRST.has(it.nid) && d12Late(D12_OD_FIRST.get(it.nid))) d12TellUnsent([it], true);
        if (!noteDue(it.nid)) continue;
        if (isOffline() || !D12_OD_ROLES.includes(S.role)) break;
        if (!D12_OD_FIRST.has(it.nid)) D12_OD_FIRST.set(it.nid, new Date(Date.now()).toISOString());
        const r = await notifyOnce(it.nid, it.msg, it.target, {bg:true, noToast:true});
        if (r.ok){ d12OdAdd(it.nid); done.add(it.nid); D12_OD_FIRST.delete(it.nid); if (r.created) sent = true; }
        else if (r.kind==="refused" && !NOTE_RETRY.get(it.nid)?.refused) d12TellUnsent([it], true);
        /* Round 2g S4: truly refused (a real code): told ONCE per red tag (event id; D12_REFUSED, memory only). */
        else if (NOTE_RETRY.get(it.nid)?.refused && !D12_REFUSED.has(d12Base(it.nid))){ D12_REFUSED.add(d12Base(it.nid));
          toast(`Overdue-notice alert to the managers could not be sent — the server refused it — tell the managers directly. The alert: ${String(it.msg).slice(0,160)}`, "bad", 15000)._keep = true; }
      }
    }
    if (sent) try{ renderTop(); }catch(e){}
  }catch(e){ console.error("overdue notices", e); }
  finally{ D12_OD_RUN = false; }
}
async function d12Tick(){ if (!me()) return; await d12Flush(); await d12OverdueCheck(); }
/* (a) the app's existing high flue CO warning (unchanged limit). */
const coHigh = (j, v)=> j.requiredTrade==="hvac" && Number(v)>=400;
/* Who may add a missing line by hand: the office (owner, supervisor = the managers, dispatcher). */
const canAddByHand = ()=> !!me() && ["owner","supervisor","dispatcher"].includes(S.role);
const pendWarnOk = n=> !!n && n.kind==="pendwarn" && n.pend && typeof n.pend==="object" && SAFE_ID.test(String(n.pend.jid||"")) && /^(immkept|lateupd)_[\w-]+$/.test(String(n.pend.eid||""));
/* The office notices of a job whose line is still missing (not added by hand yet and not in the loaded timeline). */
const pendWarnsOf = (jid, evs)=> objList(S.notifications).filter(n=> pendWarnOk(n) && n.pend.jid===jid && !n.resolvedAt && !objList(evs).some(e=>e && e.id===n.pend.eid));
/* "Add the missing line by hand": the entry is written at the SAME fixed id with the stored note / actor / event time, plus
   addedByHand / addedBy / addedById (written once — the device's own copy then finds it and clears itself). */
async function pendAddByHand(n){
  if (!pendWarnOk(n)) return false;
  const NO_ROLE = "Only the office (owner, supervisor or dispatcher) can add a missing line by hand.";
  if (!canAddByHand()){ toast(NO_ROLE, "bad"); return false; }
  const pd = n.pend;
  /* Round 2b (D9): the exact line, who it is for and when it happened are shown first — nothing is written without OK. */
  const evAt = pendIso(pd.eventAt);
  if (!(await confirmBox("Add the missing line by hand?", `This line is added to the safety timeline of job ${jobById(pd.jid)?.refNumber||pd.jid}, marked "added by hand" with your name:\n\n“${String(pd.note||"")}”\n\nPerson: ${String(pd.by||"unknown")}\nWhen it happened: ${evAt ? fmtDate(evAt) : "not known (the time it is added is used)"}`, "Add the line"))) return false;
  if (!(await freshMe(null, {quiet:true}))) return false;
  /* The role is checked again on the fresh record (a role changed on another device). */
  if (!canAddByHand()){ toast(NO_ROLE, "bad"); return false; }
  const u = me(), path = "jobs/"+pd.jid+"/events/"+pd.eid;
  const rec = Object.assign({type:"hazard", at:now(), by:String(pd.by||""), byId:pd.byId||null, recordedBy:u.name, recordedById:u.id, note:String(pd.note||""),
    addedByHand:true, addedBy:u.name, addedById:u.id}, pendIso(pd.eventAt)?{eventAt:pd.eventAt}:{}, typeof pd.hzReportId==="string"?{hzReportId:pd.hzReportId}:{}, typeof pd.causeReportId==="string"?{causeReportId:pd.causeReportId}:{});
  const r = typeof db.runTransaction==="function" ? await noteCreateTx(path, rec) : await createDocR(path, rec, true, true);
  if (!r.ok){ toast("Couldn't add the missing line — check your connection and try again.", "bad"); return false; }
  const evs = (S.jobSub[pd.jid] = S.jobSub[pd.jid]||emptySub()).events;
  if (!evs.some(e=>e && e.id===pd.eid)) evs.push(Object.assign({}, r.existed ? (r.data||rec) : rec, {id:pd.eid}));
  /* Round 2b (D9): who solved it is written only while the notice is not solved on the server yet (never overwritten). A line
     found already there: "found" — or, when another office person added it by hand, that person and "byHand". */
  const ex = r.existed ? (r.data||{}) : null;
  const fix = ex && ex.addedByHand ? {resolvedAt:pendIso(ex.at)||now(), resolvedBy:String(ex.addedBy||""), resolvedById:ex.addedById||null, resolvedHow:"byHand"}
    : {resolvedAt:now(), resolvedBy:u.name, resolvedById:u.id, resolvedHow:ex ? "found" : "byHand"};
  const w = await noticeMergeWrite(n.id, cur=> cur.resolvedAt ? null : fix);
  if (w.ok) Object.assign(n, w.patch || {resolvedAt:w.cur.resolvedAt, resolvedBy:w.cur.resolvedBy, resolvedById:w.cur.resolvedById||null, resolvedHow:w.cur.resolvedHow});
  noticePinNote();
  toast(r.existed ? "The line was already saved (the device sent it meanwhile) — nothing was added twice." : "The missing line was added by hand to the job's timeline.");
  await markRead([n]);
  return true;
}
/* The notice id of a stored pending entry key (p = the key prefix), or "" for an ordinary draft key. */
const pendLogNid = (p, k)=>{ try{ const n = decodeURIComponent(k.slice(p.length).split("|")[1]||""); return n.startsWith(PEND_LOG) ? n.slice(PEND_LOG.length) : ""; }catch(e){ return ""; } };
/* The stored pending entry for this notice, as ONE whole record {jid, note, keptId / repId, by, byId, eventAt}: in memory,
   else the phone copy (so a write that runs before the copy is loaded still uses it). null = no stored entry.
   Round 1n S3: the phone copy is only read when one can exist (PEND_HAS / PEND_LISTED). */
const pendRec = (d, nid)=> Object.assign({jid:d.jid||null, note:String(d.note||""), by:String(d.by||""), byId:d.byId||null, eventAt:pendIso(d.eventAt), firstFailAt:pendIso(d.firstFailAt)},
  ...PEND_FLAGS.map(f=> d[f] ? {[f]:true} : {}),
  nid.startsWith("lateupd_") ? {repId:d.repId||null} : {keptId:d.keptId||null, causeId:d.causeId||null});
async function pendStored(jid, nid){
  const x = pendLogMap(nid).get(nid);
  if (x && pendCur(x) && x.byId!==undefined && x.note) return pendRec(x, nid);
  if (!jid || !SAFE_ID.test(String(jid))) return null;
  const key = pendKey(jid, nid);
  if (PEND_LISTED.has(pendPrefix()) && !PEND_HAS.has(key)) return null;
  try{ const d = await (await idb()).get("drafts", key);
    if (pendScopeOk(d) && d.nid===nid && d.byId!==undefined && d.note) return pendRec(d, nid); }
  catch(e){ console.error("pending entry read", e); }
  return null;
}
/* Round 1o S2: a copy without a real event time (made before round 1n) gets NO eventAt (its line falls back to `at`).
   Round 1o S6: runs once per page for this mode / workspace after a clean pass (PEND_MOVED; cleared on Reset; a mode
   change gives another base, so it runs again). */
let PEND_MOVED = "";
/* Round 1n S1: one-time move of the copies kept per person before round 1m ("<mode>|<workspace>|<user>|<job>|~nlog:<id>")
   of this mode / workspace — ANY person — to the new keys (their stored person is the actor; "Unknown user (<id>)" when
   that person isn't found, S2). A copy already under the new key is kept (first one wins); the old key is removed. */
async function pendLegacyMove(api){
  const sc = draftScope(), base = [sc.mode, sc.ws].map(encodeURIComponent).join("|")+"|", g = PEND_GEN;
  if (PEND_MOVED===base) return;
  let ks = [], clean = true;
  try{ ks = await api.keys("drafts", base); }catch(e){ console.error("old pending entries list", e); return; }
  for (const k of ks){
    if (g!==PEND_GEN) return;
    const parts = k.slice(base.length).split("|"); if (parts.length!==3) continue;
    let user, jidK, name; try{ user = decodeURIComponent(parts[0]); jidK = decodeURIComponent(parts[1]); name = decodeURIComponent(parts[2]); }catch(e){ continue; }
    if (user===PEND_USER || !name.startsWith(PEND_LOG)) continue;
    const nid = name.slice(PEND_LOG.length); if (!/^(immkept|lateupd)_/.test(nid)) continue;
    try{
      const d = await api.get("drafts", k);
      if (g!==PEND_GEN) return;
      const ok = !!d && typeof d==="object" && draftModeOk(d) && d.ws==="legacy" && typeof d.user==="string" && !!d.user && d.user===user
        && d.nid===nid && d.jid===jidK && SAFE_ID.test(String(d.jid||"")) && !!d.note;
      if (ok && !NOTE_LOGGED.has(nid) && !NOTE_RETRY.get(nid)?.refused){
        const nk = pendKey(d.jid, nid);
        if ((await api.get("drafts", nk))===undefined){
          if (g!==PEND_GEN) return;
          PEND_HAS.add(nk);
          await api.put("drafts", nk, Object.assign({mode:d.mode, ws:d.ws, at:now(), nid, jid:d.jid, note:String(d.note), by:userById(d.user)?.name || `Unknown user (${d.user})`, byId:d.user},
            pendIso(d.eventAt) ? {eventAt:pendIso(d.eventAt)} : {}, d.keptId?{keptId:d.keptId}:{}, d.causeId?{causeId:d.causeId}:{}, d.repId?{repId:d.repId}:{}, pendIso(d.firstFailAt)?{firstFailAt:d.firstFailAt}:{}));
        }
      }
      if (ok){ await api.del("drafts", k); draftKeyDel(k); }
    }catch(e){ clean = false; console.error("old pending entry move", e); }
  }
  if (clean && g===PEND_GEN && draftScope().mode===sc.mode) PEND_MOVED = base;
}
/* Load the stored pending entries of this mode / workspace (any person). Copies kept per person before round 1m are first
   moved to the new keys (pendLegacyMove, round 1n S1 — any person, their person is the actor). p, ks: not used since 1n
   (kept for the callers). An entry already written or refused on this page is removed instead. loaded: the notice was
   confirmed before the reload (no NOTE_OK on this page). Round 1m S3: a "Reset example data" during the load stops it
   (nothing put back). Round 1n W3: the stored event time (eventAt) is loaded too. */
async function pendLogLoad(api, p, ks){
  const g = PEND_GEN, pp = pendPrefix();
  if (typeof api.put==="function") await pendLegacyMove(api);
  if (g!==PEND_GEN) return;
  let ks2 = [], listed = false;
  try{ ks2 = await api.keys("drafts", pp); listed = true; }catch(e){ console.error("pending entries list", e); }
  ks2.forEach(k=> PEND_HAS.add(k)); if (listed) PEND_LISTED.add(pp);
  for (const k of ks2){
    if (g!==PEND_GEN) break;
    const nid = pendLogNid(pp, k); if (!nid || !/^(immkept|lateupd)_/.test(nid)) continue;
    try{
      const d = await api.get("drafts", k);
      if (g!==PEND_GEN) break;
      if (!pendScopeOk(d) || d.nid!==nid || !SAFE_ID.test(String(d.jid||""))) continue;
      if (NOTE_LOGGED.has(nid) || NOTE_RETRY.get(nid)?.refused){ await api.del("drafts", k); draftKeyDel(k); continue; }
      const m = pendLogMap(nid); if (m.has(nid)){ m.get(nid).skey = m.get(nid).skey || k; continue; }
      const act = {by:String(d.by||""), byId:d.byId||null};
      const x = Object.assign({jid:d.jid, note:String(d.note||""), skey:k, loaded:true, mode:d.mode, ws:d.ws, gen:g, eventAt:pendIso(d.eventAt)}, act, nid.startsWith("lateupd_") ? {repId:d.repId} : {keptId:d.keptId, causeId:d.causeId||null},
        ...PEND_FLAGS.map(f=> d[f] ? {[f]:true} : {}));
      /* D9: a copy made before this version has no first-fail time: counted from now (when this version first sees it). */
      x.firstFailAt = pendIso(d.firstFailAt) || new Date(Date.now()).toISOString();
      m.set(nid, x);
      if (!pendIso(d.firstFailAt) && typeof api.put==="function"){ try{ await api.put("drafts", k, pendDoc(nid, x)); }catch(e){ console.error("pending entry store", e); } }
    }catch(e){ console.error("pending entry load", e); }
  }
  pendLogNoteUpd(); pendWarnBanner();
}
async function hzRelinkPending(){
  if (HZ_RELINK || !me() || !can.redTag()) return 0;
  const cache = new Map(), reps = objList(S.hzreports);
  const repOf = h=> reps.find(r=>r.id===h.fromReportId);
  const todo = S.hazards.filter(h=>h.fromReportId && hzrOpen(repOf(h)));
  const olderOpen = r=> hzrChain(r, cache).some(x=> hzrOpen(x) && hzrOlderEq(x, r));
  const closeDue = r=> !(Date.now()-(HZ_RECHECK.get(r.id)||0) < HZ_RECHECK_MS);
  const noteDueIds = r=> (HZ_UNTOLD.get(r.id)||[]).filter(k=> noteDue(immNidOf(k, r.id)));
  const isHandled = r=> r && !r.chainOf && (r.status==="tagged" || r.status==="closed") && olderOpen(r);
  /* Round 1i: entries no longer needed are dropped (report no longer handled with older open ones; notice and entry done). */
  for (const [k, ids] of [...HZ_UNTOLD]){
    const left = isHandled(reps.find(x=>x && x.id===k)) ? ids.filter(i=> !NOTE_LOGGED.has(immNidOf(i, k)) && hzrOpen(reps.find(x=>x && x.id===i))) : [];
    if (left.length) HZ_UNTOLD.set(k, left); else HZ_UNTOLD.delete(k);
  }
  /* Round 1l W1 (owner): a pending entry is NOT dropped when its job is done — only when written or really refused. */
  for (const m of [HZ_IMMLOG, HZ_LATELOG]) for (const [nid, x] of [...m]) if (NOTE_LOGGED.has(nid) || NOTE_RETRY.get(nid)?.refused) await pendLogDel(nid);
  /* Round 1m W1: the entries of this mode / workspace, whoever's they are (pendCur) — written with their stored actor.
     S3: gen — stops if "Reset example data" runs. */
  const gen = PEND_GEN;
  /* Round 2f W3: a line the server truly refused is not written again (pendWarnCheck reads it instead). */
  const logDue = m=> [...m].filter(([nid, x])=> pendCur(x) && !x.refused && (NOTE_OK.has(nid) || x.loaded) && !NOTE_LOGGED.has(nid) && noteDue(nid));
  const immLogDue = ()=> logDue(HZ_IMMLOG), lateLogDue = ()=> logDue(HZ_LATELOG);
  /* Still this entry and this example data (checked right before each write). */
  const still = (nid, x)=> gen===PEND_GEN && pendLogMap(nid).get(nid)===x && pendCur(x);
  const handled = reps.filter(r=> isHandled(r) && (closeDue(r) || noteDueIds(r).length));
  /* A late-update notice to send, or (round 1i) one confirmed on this page whose timeline entry is still missing. */
  const late = reps.filter(r=> r && !NOTE_LOGGED.has("lateupd_"+r.id) && noteDue("lateupd_"+r.id)
    && (NOTE_OK.has("lateupd_"+r.id) || (hzrOpen(r) && hzrChain(r, cache).some(x=> !hzrOpen(x) && hzrOlderEq(x, r)))));
  if (!todo.length && !handled.length && !late.length && !immLogDue().length && !lateLogDue().length) return 0;
  HZ_RELINK = true; let n = 0;
  try{
    for (const h of todo){ if (await hzReportLink(h.fromReportId, h, h.jobId||null, {later:true})) n++; }
    for (const r of handled){
      if (gen!==PEND_GEN) break;
      const p = r.status==="tagged"
        ? Object.assign({status:"tagged", hazardId:r.hazardId||null, taggedBy:r.taggedBy||"", taggedById:r.taggedById||null, taggedAt:r.taggedAt||now()}, r.linkedManually?{linkedManually:true}:{}, r.linkedLaterAt?{linkedLaterAt:r.linkedLaterAt, linkedLaterBy:r.linkedLaterBy||""}:{}) /* round 1r: a retry keeps the later-link time */
        : {status:"closed", closedReason:r.closedReason||"", closedBy:r.closedBy||"", closedById:r.closedById||null, closedAt:r.closedAt||now()};
      if (p.status==="tagged" && !p.hazardId) continue;
      /* Full re-check (every 10 minutes at most), or only the kept reports whose managers' notice is due again. */
      const full = closeDue(r), only = full ? null : new Set(noteDueIds(r));
      const cc = await hzrCloseChain(r, p, r.jobId||null, {quiet:true, cache, only, relink:true});
      if (full){ if (cc.failed.length || cc.kept.length) HZ_RECHECK.set(r.id, Date.now()); else HZ_RECHECK.delete(r.id); }
      const again = cc.untold.concat(cc.unlogged); /* notice not confirmed, or (round 1i) its timeline entry not written */
      const left = full ? again : (HZ_UNTOLD.get(r.id)||[]).filter(k=> !only.has(k)).concat(again);
      if (left.length) HZ_UNTOLD.set(r.id, [...new Set(left)]); else HZ_UNTOLD.delete(r.id);
      if (cc.closed) n++;
    }
    /* Counted only when the notice AND its timeline entry are done (round 1i). */
    for (const r of late){ if (gen!==PEND_GEN) break; if ((await hzrLateUpdateTell(r, cache, true))==="done") n++; }
    /* Round 1j W1: entries still missing for confirmed immkept_ notices (looked at after the chain retries above). */
    for (const [nid, x] of immLogDue()){
      if (gen!==PEND_GEN) break; if (!still(nid, x)) continue;
      if (await noteFollow(nid, {created:true}, false, ()=> !x.jid || (still(nid, x) && logEventOnce(x.jid, nid, "hazard", Object.assign({note:x.note, hzReportId:x.keptId}, x.causeId?{causeReportId:x.causeId}:{}), true, x)), ()=> hzrToldFlag(x.keptId, "immKeptToldAt"))){ await pendLogDel(nid); n++; }
      else noteFail(nid, null, x.keptId);
    }
    /* Round 1k W2: the same for lateupd_ entries (the report may be handled since, or the page reloaded). */
    for (const [nid, x] of lateLogDue()){
      if (gen!==PEND_GEN) break; if (!still(nid, x)) continue;
      if (await noteFollow(nid, {created:true}, false, ()=> !x.jid || (still(nid, x) && logEventOnce(x.jid, nid, "hazard", {note:x.note, hzReportId:x.repId}, true, x)), ()=> hzrToldFlag(x.repId, "handledChainToldAt"))){ await pendLogDel(nid); n++; }
      else noteFail(nid, null, x.repId);
    }
  }
  catch(e){ console.error("relink", e); }
  finally{ HZ_RELINK = false; }
  return n;
}
/* W-4: "Mark linked to red tag…" (G2/G1): link an open report to a red tag recorded on its job or appliance. Logged. */
function hzLinkForm(r, j){
  const tags = S.hazards.filter(h=>h.jobId===r.jobId || (r.equipmentId && h.equipmentId===r.equipmentId)).sort((a,b)=>ts(b.at)-ts(a.at));
  if (!tags.length){ toast("No red tag is recorded on this job or its appliance yet. Use “Write red tag from this report”.", "bad"); return; }
  const b = el(`<form data-online>${modalHead("Mark linked to red tag", j?.refNumber||"")}
    <div class="field"><label>Red tag *</label><select name="hz"><option value="">Choose…</option>${tags.map(h=>`<option value="${esc(h.id)}">${esc(fmtDate(h.at))} · ${esc(h.by||"?")} · ${esc(String(h.description||"").slice(0,60))}</option>`).join("")}</select></div>
    <div class="hint mt">The report is then shown as handled by that red tag. Saved with your name and the time.</div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online>Link</button></div></form>`);
  showModal(b);
  onSubmit(b, async ()=>{
    const h = tags.find(x=>x.id===b.hz.value); if (!h){ fieldErr(b.hz, "Choose the red tag."); return; }
    if (!rtGate(hzrManageOk(jobById(r.jobId)||j), rtLicMsg(me()))) return;
    const cur = await hzReportRead(r.id); if (!cur) return;
    if (!hzrOpen(cur)){ hzReportStore(r.id, cur, {}); toast("This report was already handled on another device. The screen has been refreshed.", "bad"); closeOverlay(); render(); return; }
    { const nw = hzrNewerOpen(Object.assign({}, r, cur, {id:r.id})); if (nw){ toast(`There is a newer update — open report ${nw.id} and check that one first.`, "bad"); closeOverlay(); render(); return; } }
    const p = {status:"tagged", hazardId:h.id, taggedBy:me()?.name||"", taggedById:S.userId||null, taggedAt:now(), linkedManually:true};
    if (!(await writeDoc("hzreports/"+r.id, p, true))) return;
    hzReportStore(r.id, cur, p);
    if (r.jobId) await logEvent(r.jobId, "hazard", {note:`Hazard report by ${cur.by||"?"} linked by hand to the red tag of ${fmtDate(h.at)} — by ${p.taggedBy}`, hazardId:h.id, hzReportId:r.id, eventAt:p.taggedAt}); /* round 1p: same key as the late-update line */
    const cc = await hzrCloseChain(Object.assign({id:r.id}, cur), p, r.jobId||null, {skipUser:cur.byId||null});
    if (cur.byId) await notify(`Your hazard report on ${jobById(r.jobId)?.refNumber||"the job"} was checked: ${p.taggedBy} linked it to a red tag.${hzrSameTxt(cc)}`, Object.assign({toUser:cur.byId, level:"safety"}, r.jobId?{jobId:r.jobId}:{}));
    closeOverlay(); toast("Report linked to the red tag."); render();
  }, {redTag:true});
}
/* W-4: "Close report — not a hazard" (G2/G1, with a reason). Logged; the report stays in the history. */
function hzCloseForm(r, j){
  const b = el(`<form data-online>${modalHead("Close report — not a hazard", j?.refNumber||"")}
    <div class="callout warn">${icon("alert","sm")}<div>Only when a G2/G1 checked it and found no unsafe condition. The report and your reason stay in the history.</div></div>
    ${(()=>{ const im = hzrChain(r).filter(x=> hzrOpen(x) && x.immediate && hzrOlderEq(x, r)); return im.length ? `<div class="callout bad mt" data-hzrimmwarn role="alert">${icon("alert","sm")}<div><b>Report ${esc(im.map(x=>x.id).join(", "))} in this chain is marked IMMEDIATE.</b> Closing this report does NOT close it — it stays OPEN and the managers are told. A G2/G1 must check it on its own card.</div></div>` : ""; })()}
    <div class="field mt"><label>Why is it not a hazard? *</label><textarea name="why" maxlength="500"></textarea></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online>Close report</button></div></form>`);
  showModal(b);
  onSubmit(b, async ()=>{
    const why = b.why.value.trim(); if (!why){ fieldErr(b.why, "Give the reason."); return; }
    if (!rtGate(hzrManageOk(jobById(r.jobId)||j), rtLicMsg(me()))) return;
    const cur = await hzReportRead(r.id); if (!cur) return;
    if (!hzrOpen(cur)){ hzReportStore(r.id, cur, {}); toast("This report was already handled on another device. The screen has been refreshed.", "bad"); closeOverlay(); render(); return; }
    { const nw = hzrNewerOpen(Object.assign({}, r, cur, {id:r.id})); if (nw){ toast(`There is a newer update — open report ${nw.id} and check that one first.`, "bad"); closeOverlay(); render(); return; } }
    const p = {status:"closed", closedReason:why, closedBy:me()?.name||"", closedById:S.userId||null, closedAt:now()};
    if (!(await writeDoc("hzreports/"+r.id, p, true))) return;
    hzReportStore(r.id, cur, p);
    if (r.jobId) await logEvent(r.jobId, "hazard", {note:`Hazard report by ${cur.by||"?"} closed — not a hazard. Reason: ${why} — by ${p.closedBy}`, hzReportId:r.id, eventAt:p.closedAt}); /* round 1o W1 */
    await auditAdd({type:"hzreport_closed", jobId:r.jobId||null, what:`Hazard report by ${cur.by||"?"} on ${jobById(r.jobId)?.refNumber||"a job"} closed as not a hazard. Reason: ${why}`});
    const cc = await hzrCloseChain(Object.assign({id:r.id}, cur), p, r.jobId||null, {skipUser:cur.byId||null});
    if (cur.byId) await notify(`Your hazard report on ${jobById(r.jobId)?.refNumber||"the job"} was checked by ${p.closedBy}: not a hazard (${why}).${hzrSameTxt(cc)}`, Object.assign({toUser:cur.byId, level:"safety"}, r.jobId?{jobId:r.jobId}:{}));
    closeOverlay(); toast("Report closed — not a hazard. It stays in the history."); render();
  }, {redTag:true});
}
function hazardCard(h, j){
  const resolved = h.status==="resolved", noTag = h.status==="no_tag", v2 = isV2(h), so = h.shutoff||{}, rs = h.restored||{};
  const due = noticeDue(h); const days = due ? Math.ceil((ts(due)-Date.now())/DAY) : null;
  const soTxt = [so.appliance&&"Appliance valve", so.meter&&"Main gas at the meter / main valve", so.utility&&`Gas utility confirmed the gas is off${so.utilityWho?" ("+so.utilityWho+")":""}${so.utilityRef?" · ref "+so.utilityRef:""}`,
    so.utilityAsked&&!so.utility&&`Gas utility asked to shut off${stepOk(so.utilityAskedAt)?" "+fmtDate(so.utilityAskedAt):""}${so.utilityWho?" ("+so.utilityWho+")":""}${so.utilityRef?" · ref "+so.utilityRef:""} — not confirmed off`].filter(Boolean);
  const restTxt = ["meter","utility"].filter(k=>rs[k] && stepOk(rs[k].at)).map(k=>{ const x = rs[k]; return `<div class="callout ok mt">${icon("check","sm")}<div><b>${k==="meter"?`Main gas restored at the meter by ${esc(x.who||x.by||"")}`:`Gas restored by the gas utility${x.who?" ("+esc(x.who)+")":""}`}</b> · ${esc(fmtDate(x.at))}${x.ref?` · ref ${esc(x.ref)}`:""}${x.checked?`<div>Checked: ${esc(x.checked)}</div>`:""}<div class="hint">Recorded by ${esc(x.by||"")} · ${esc(fmtDate(x.recordedAt))}</div><div data-ratt="${k}"></div></div></div>`; }).join("");
  const c = el(`<div class="${resolved||noTag?"card pasttag":"redtag"}">
    <div class="row between wrap"><div class="tagh">${icon("tag","sm")} ${resolved?"Red tag removed":noTag?"Checked — no red tag needed":esc(rtLabel(h))} · ${isImmediate(h)?"Immediate hazard":"No immediate hazard"}</div><span class="row wrap">${noticeOverdue(h)?`<span class="pill bad">Overdue — written notice</span>`:""}${mainGasOff(h)?`<span class="pill bad">MAIN GAS OFF</span>`:""}<span class="hint">${esc(h.by)} · ${esc(fmtDate(h.at))}</span></span></div>
    ${incPill(h)?`<div style="margin-top:6px">${incPill(h)}</div>`:""}
    ${h.leftSite?`<div class="callout warn mt">${icon("alert","sm")}<div><b>Had to leave the site</b> (${esc(LEAVE_REASONS[h.leftSite.reason]||"Other")}${h.leftSite.note?": "+esc(h.leftSite.note):""}) · ${esc(fmtDate(h.leftSite.at))}</div></div>`:""}
    <p class="curv" style="margin-top:8px">${esc(h.description||"(no description yet)")}</p>
    ${h.fromReportId?(()=>{ const r = objList(S.hzreports).find(x=>x.id===h.fromReportId); return `<div class="hint">Written from the hazard report by ${esc(r?.by||h.fromReportBy||"?")} (G3)${r?" · "+esc(fmtDate(r.at)):""}</div>`; })():""}
    <div class="kv mt">
      <div><div class="k">Equipment</div><div class="v">${esc(equipmentLabel(equipmentById(h.equipmentId)))}</div></div>
      <div><div class="k">Code reference</div><div class="v">${esc(h.codeRef||"—")}</div></div>
      ${v2?`<div><div class="k">What happened</div><div class="v">${esc(OUTCOMES[h.tagOutcome]||"Not recorded")}${h.tagOutcome==="not_attached"?" — "+esc(NO_TAG_REASONS[h.noTagReason]||"reason not recorded")+(h.noTagNote?": "+esc(h.noTagNote):""):""}</div></div>
      <div><div class="k">Gas shut-off</div><div class="v">${so.none?"NOT shut off — "+esc(so.noneReason||"no reason"):soTxt.length?esc(soTxt.join(", ")):"Not recorded"}</div></div>
      <div><div class="k">Written notice to the user</div><div class="v">${h.told?.copyLeft===true?"Yes":h.told?.copyLeft===false?"No — required":"Not answered — required"}</div></div>
      <div><div class="k">Notice affixed to the appliance</div><div class="v">${h.tagOutcome==="attached"?"Yes":h.tagOutcome==="none_needed"?"Not needed":`No — required (212/01 ${isImmediate(h)?"s.13(3)(e)":"s.14(3)(d)"})`}</div></div>`
      :`${isImmediate(h)?"":`<div><div class="k">Gas shut off</div><div class="v">${h.gasShutOff?"Yes":"No"}</div></div>`}
      <div><div class="k">Tag attached</div><div class="v">${h.tagAffixed?"Yes":"No"}</div></div>
      <div><div class="k">Occupant notice given</div><div class="v">${h.userNoticeGiven?"Yes":"No"}</div></div>`}
      <div><div class="k">TSSA notified</div><div class="v">${h.tssaNotified?"Yes":"Not needed / no"}</div></div>
      ${noTag?"":`<div><div class="k">Written notice due</div><div class="v">${stepOk(h.writtenNoticeSentAt)?(h.writtenNoticeLate?`Sent · <span class="pill bad">late</span>`:"Sent"):badDate(due)?`<span style="color:var(--bad)">Date can't be read — treat as overdue</span>`:due?(days<0?`<span style="color:var(--bad)">Overdue ${-days} day(s)</span>`:`${esc(fmtDateOnly(due))} (${days} day(s))`):"After the gas utility is told"}</div></div>`}
    </div>
    <div data-att></div>
    ${noTag?"":`<h4 class="mt" style="margin-bottom:6px">Steps</h4><div class="stack tight" data-steps></div>`}
    ${mainGasOff(h)?`<div class="callout bad mt">${icon("flame","sm")}<div><b>MAIN GAS OFF.</b> ${esc(mainOffText(h))}</div></div>`:""}
    ${restTxt}
    ${resolved?`<div class="callout ok mt">${icon("check","sm")}<div><b>Removed${h.removedByType==="tssa_inspector"?" by a TSSA inspector":""}:</b> ${esc(h.removedByType==="tssa_inspector" ? (h.removerName||String(h.resolvedBy||"").replace(/^TSSA inspector\s+/i,"")) : (h.resolvedBy||h.removerName||""))} · ${esc(fmtDateOnly(h.resolvedAt))}<div>Corrective action: ${esc(h.correctiveAction||h.resolution||"")}</div>${h.safeReason?`<div>Why it is safe: ${esc(h.safeReason)}</div>`:""}${h.distributorClearNoticeAt?`<div class="hint">Removal notice sent to the gas distributor: ${esc(fmtDate(h.distributorClearNoticeAt))}</div>`:""}<div data-rmatt></div></div></div>`:""}
    <div class="actionbar mt"></div><div data-hist></div></div>`);
  /* Privacy P1: a photo of the filled paper tag shows the customer's name — red tag photos follow the address rule (tagView). */
  if (tagView(h).photos){
    { const al = attListEl(h.attachments); if (al) $("[data-att]", c).appendChild(al); }
    { const al = attListEl(h.removalAttachments); if (al) $("[data-rmatt]", c)?.appendChild(al); }
    ["meter","utility"].forEach(k=>{ const al = attListEl(rs[k]?.attachments); const box = $(`[data-ratt="${k}"]`, c); if (al && box) box.appendChild(al); });
  } else if ([h.attachments, h.removalAttachments, rs.meter?.attachments, rs.utility?.attachments].some(x=>curAtts(x).length)) $("[data-att]", c).appendChild(el(`<div class="hint" data-photoshidden>${icon("lock","sm")} Photos hidden. They show from 24 hours before the visit until the job is done.</div>`));
  const ab = $(".actionbar", c);
  const jobOpen = !j || !isClosed(j);
  /* Timeline entries go to the job the tag was raised on, or else the job being viewed. */
  const logJobId = (h.jobId && jobById(h.jobId)) ? h.jobId : (j?.id || null);
  /* Privacy P1: tagName is used in notice texts and form titles — appliance + job ref (or the customer's initials), never the name. */
  const tagName = (()=>{ const eq = equipmentLabel(equipmentById(h.equipmentId)), jr = h.jobId ? jobById(h.jobId)?.refNumber : "", tc = customerById(tagCustomer(h));
    return jr ? `${eq} on ${jr}` : tc ? `${eq} (customer ${nameInitials(tc.name)})` : eq; })();
  const audit = async (note, msg)=>{
    if (logJobId) await logEvent(logJobId, "hazard", {note, hazardId:h.id});
    if (msg) await notify(msg, logJobId?{toRole:"managers", jobId:logJobId, level:"safety"}:{toRole:"managers", level:"safety"}); /* red tag steps / removal / restore: level 2 */
  };
  if (!noTag) hazardSteps(h).forEach(st=>{
    const n = HZ_STEPS.indexOf(st)+1;
    const info = stepOk(h[st.k]) ? `${esc(fmtDate(h[st.k]))}${h[st.by]?" · recorded by "+esc(h[st.by]):""}${st.k==="writtenNoticeSentAt" && h.writtenNoticeLate?` <span class="pill bad">Sent late</span>`:""}`
      : (h[st.k]!==undefined && h[st.k]!==null && h[st.k]!=="") ? "Date can't be read — record it again."
      : st.k==="gasShutOffAt" && h.gasShutOff ? "Ticked as shut off when reported, but no time recorded."
      : st.k==="writtenNoticeSentAt" && due ? `Not sent yet — due by ${esc(dueText(due))}` : "Not recorded";
    const row = el(`<div class="note row between wrap"><div><b>${n}. ${esc(st.label)}</b><div class="hint">${info}</div></div></div>`);
    /* The written notice can still be recorded after the job is closed or the tag removed. */
    /* R32: G2+ only; the written notice to the gas utility is office paperwork — also an owner / dispatcher (owner decision 3). */
    const allowed = !stepOk(h[st.k]) && (st.k==="writtenNoticeSentAt" ? (can.redTag() || paperworkRole()) : (can.redTag() && !resolved && jobOpen));
    if (allowed){ const b = el(`<button type="button" class="btn sm ${st.k==="writtenNoticeSentAt"?"":"danger"}">${icon("clock","sm")} Record</button>`); b.addEventListener("click", ()=>stepForm(h, st, audit, tagName)); row.appendChild(b); }
    $("[data-steps]", c).appendChild(row);
  });
  if (rtCanEdit(h)){ const e = el(`<button type="button" class="btn sm">${icon("pencil","sm")} ${isV2(h)&&rtMissing(h).length?"Complete / add details":"Add or change details"}</button>`); e.addEventListener("click", ()=>redTagPage(j||jobById(h.jobId)||null, h)); ab.appendChild(e); }
  /* Kept on this phone (had to leave / files not uploaded): send it now. */
  if (can.redTag()) rtDrafts(d=>d.hazardId===h.id).forEach(d=>{ const s = el(`<button type="button" class="btn sm danger solid">${icon("alert","sm")} Send saved red tag</button>`); s.addEventListener("click", ()=>redTagPage(j||jobById(h.jobId)||null, h, d)); ab.appendChild(s); });
  if (rtCanEdit(h) && mainKinds(so).length){ const x = el(`<button type="button" class="btn sm ghost">${icon("x","sm")} Correct a wrong shut-off entry</button>`); x.addEventListener("click", ()=>shutoffFixForm(h, audit, tagName)); ab.appendChild(x); }
  if (can.redTag()) mainOffKinds(h).forEach(k=>{ const r = el(`<button type="button" class="btn sm">${icon("flame","sm")} ${k==="meter"?"Record main gas restored (meter)":"Record gas restored by the utility"}</button>`); r.addEventListener("click", ()=>restoreForm(h, k, audit, tagName)); ab.appendChild(r); });
  if (!resolved && !noTag && can.redTag() && jobOpen){
    const blocked = immStepsMissing(h);
    const r = el(`<button type="button" class="btn sm go" data-online ${blocked?"disabled":""}>${icon("check","sm")} Remove red tag</button>`);
    r.addEventListener("click", withBusy(r, ()=>once("clear:"+h.id, ()=>clearForm(h, audit, tagName)), {redTag:true}));
    ab.appendChild(r);
    if (blocked) ab.appendChild(el(`<span class="hint">${esc(IMM_REMOVE_BLOCKED)}</span>`));
  }
  const hc = rtHistoryCount(h); if (hc) $("[data-hist]", c).appendChild(historyToggle(()=>rtHistoryEl(h), hc));
  return c;
}
function stepForm(h, st, audit, tagName){
  const b = el(`<form>${modalHead(st.label, tagName)}
    <div class="field"><label>Date and time *</label><input type="datetime-local" name="when"></div>
    <div class="hint mt">Not in the future, and not before the red tag was recorded (${esc(fmtDate(hazardAt(h)))}).</div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`);
  addNowBtns(b); showModal(b);
  onSubmit(b, async ()=>{
    const paper = st.k==="writtenNoticeSentAt" && !can.redTag() && paperworkRole();
    if (!paper && !rtGate(can.redTag(), rtRoleMsg("Your role can't record red tag steps."))) return;
    const d = stepTime(b.when, h, st.label); if (!d) return;
    if (!(await freshHazard(h))) return;
    if (stepOk(h[st.k])){ toast("This step was already recorded on another device. Close this form and check the red tag.","bad"); render(); return; }
    const p = {[st.k]:d.toISOString(), [st.by]:me()?.name||"", [st.rec]:now()};
    if (paper) Object.assign(p, {writtenNoticeOffice:true, writtenNoticeById:S.userId||null, writtenNoticeByRole:S.role});
    /* Re-recording over an unreadable value: keep the old raw value next to it, so nothing is lost from the record. */
    const old = h[st.k], replaced = old!==undefined && old!==null && old!=="";
    if (replaced){ let raw; try{ raw = typeof old==="string" ? old : JSON.stringify(old); }catch(e){ raw = String(old); } p[st.k+"Replaced"] = String(raw); }
    if (st.k==="gasShutOffAt") p.gasShutOff = true;
    if (st.k==="distributorNotifiedAt" && !isImmediate(h) && !h.writtenNoticeDue) p.writtenNoticeDue = new Date(d.getTime()+14*DAY).toISOString();
    /* Written notice recorded after its due date (or the due date can't be read): saved as late. */
    const due = st.k==="writtenNoticeSentAt" ? noticeDue(h) : null;
    if (due && (badDate(due) || d.getTime() > ts(due))) p.writtenNoticeLate = true;
    if (!(await writeDoc("hazards/"+h.id, p, true))) return;
    Object.assign(h, p);
    const rtxt = replaced ? ` · replaced an unreadable value (“${p[st.k+"Replaced"].slice(0,60)}”)` : "";
    await audit(`Red tag step: ${st.label} — ${fmtDate(p[st.k])}${p.writtenNoticeLate?` · sent late (was due ${dueText(due)})`:""}${rtxt}${paper?` · office paperwork recorded by ${p[st.by]} (${ROLE_LABELS[S.role]||S.role})`:""}`, `Red tag on ${tagName}: ${st.label.toLowerCase()} (recorded by ${p[st.by]||"unknown"})${replaced?" — replaced an unreadable value":""}.`);
    closeOverlay(); toast("Recorded."); render();
  }, {redTag:true});
}
/* Immediate hazard: the tag can't be removed until steps 1–3 are recorded. */
const immStepsMissing = h=> isImmediate(h) && !HZ_STEPS.slice(0,3).every(st=>stepOk(h[st.k]));
const IMM_REMOVE_BLOCKED = "Record gas shut off, customer informed and utility told first.";
/* Input rating in BTU/h: the number field, or else the old text field. null if unknown (never guessed).
   Text forms read: whole numbers with optional "," or " " thousands separators ("500,000", "500 000", "500000"),
   with an optional unit: BTU/h (x1), MBH / MBtu/h / kBTU/h / "500K BTU/h" (x1000), MMBtu/h (x1,000,000).
   Anything with a dot (e.g. "500.000" — 500 or 500,000?) or any other form is unknown.
   A value under 1,000 BTU/h is not a real gas appliance rating (almost certainly a unit mistake) — unknown.
   Plausibility: a value in MBH / MBtu/h / kBTU/h that comes to under 10,000 BTU/h (e.g. "5 MBH") is most likely a unit mistake — unknown.
   A whole number too long to store exactly but clearly over 400,000 is treated as known and over 400,000 (G1), not unknown. */
const BTU_MIN = 1000;
const BTU_NUM = /^(\d{1,3}(?:,\d{3})+|\d{1,3}(?: \d{3})+|\d+)$/;
function btuhRecorded(e){ return !!e && ((e.inputBtuh!==undefined && e.inputBtuh!==null && String(e.inputBtuh).trim()!=="") || String(e.input??"").trim()!==""); }
function equipmentBtuh(e){
  if (!e) return null;
  if (e.inputBtuh!==undefined && e.inputBtuh!==null && String(e.inputBtuh).trim()!==""){
    /* A stored number field that isn't a whole number of at least 1,000 is unreadable — the old text is not used instead. */
    const isText = typeof e.inputBtuh!=="number";
    const n = !isText ? e.inputBtuh : (BTU_NUM.test(String(e.inputBtuh).trim()) ? Number(String(e.inputBtuh).replace(/[, ]/g,"")) : NaN);
    if (isText && !Number.isSafeInteger(n) && n>400000) return n;
    return Number.isInteger(n) && n>=BTU_MIN ? n : null;
  }
  const t = String(e.input??"").trim(); if (!t) return null;
  const m = t.match(/^(\d{1,3}(?:,\d{3})+|\d{1,3}(?: \d{3})+|\d+)\s*(?:(mmbtu|mm\s*btu|kbtu|k\s*btu|mbtu|btu)(?:\s*\/?\s*h(?:r|our)?)?|(mbh|btuh))?$/i);
  if (!m) return null;
  const unit = (m[2]||m[3]||"").toLowerCase().replace(/\s+/g,"");
  const mult = /^mm/.test(unit) ? 1000000 : /^(mbh|mbtu|kbtu)$/.test(unit) ? 1000 : 1;
  const v = Number(m[1].replace(/[, ]/g,"")) * mult;
  if (mult===1000 && v<10000) return null;
  if (!Number.isSafeInteger(v)) return v>400000 ? v : null;
  return v>=BTU_MIN ? v : null;
}
/* The rating as stored (number field, or else the old text field), for messages. */
function rawRating(e){ return !e ? "" : (e.inputBtuh!==undefined && e.inputBtuh!==null && String(e.inputBtuh).trim()!=="") ? String(e.inputBtuh) : String(e.input??"").trim(); }
function btuText(n){ return Number.isSafeInteger(n) ? n.toLocaleString()+" BTU/h" : "over 400,000 BTU/h (number too large to read exactly — check the rating plate)"; }
function ratingText(e){ const n = equipmentBtuh(e); return n!==null ? btuText(n) : btuhRecorded(e) ? `“${rawRating(e)}” (can't be read)` : "not recorded"; }
/* The equipment whose rating decides who may remove this red tag (same choice as clearRule). */
const ruleEquipmentId = h=> h.equipmentId || jobById(h.jobId)?.equipmentId || null;
/* Re-read one equipment record in place, so a rating changed on another device is seen. false (with a toast) if it can't be read.
   A record that no longer exists is dropped from the list (its rating then counts as unknown). */
async function freshEquipment(id, quietMissing){
  if (!id) return true;
  let snap;
  try{ snap = await db.doc("equipment/"+id).get(); }
  catch(e){ console.error(e); toast("Couldn't check the latest equipment record. Try again.","bad"); return false; }
  const cur = equipmentById(id);
  if (!snap || !snap.exists){ S.equipment = S.equipment.filter(x=>x.id!==id); if (!quietMissing) toast("This equipment record no longer exists.","bad"); return quietMissing ? true : false; }
  const data = snap.data() || {};
  if (cur){ Object.keys(cur).forEach(k=>{ if (k!=="id") delete cur[k]; }); Object.assign(cur, data); }
  else S.equipment.push(Object.assign({id}, data));
  return true;
}
/* Rating changes recorded on the equipment after this red tag was put on. No clocks: the tag stores how many changes the
   equipment had when it was put on (ratingMark), and every later entry in the list is shown. Older tags without that mark
   fall back to comparing times; an entry with no readable time (or a tag with no readable date) is shown, never dropped. */
function ratingChangesSince(h){
  const eid = ruleEquipmentId(h), e = equipmentById(eid);
  const raw = Array.isArray(e?.ratingChanges) ? e.ratingChanges : [];
  const isRec = c=> c && typeof c==="object";
  const m = h.ratingMark;
  if (m && typeof m==="object" && m.equipmentId===eid && Number.isInteger(m.n) && m.n>=0 && m.n<=raw.length) return raw.slice(m.n).filter(isRec);
  const t0 = ts(hazardAt(h)), list = raw.filter(isRec);
  return list.filter(c=> !hazardAt(h) || !Number.isFinite(t0) || !c.at || !Number.isFinite(ts(c.at)) || ts(c.at) >= t0);
}
const ratingChangeLine = c=> `Rating changed after red tag: ${c.from||"?"} → ${c.to||"?"} by ${c.by||"unknown"} (${fmtDate(c.at)})`;
/* Who may remove a red tag themselves: G2 or G1; only G1 if the input rating is over 400,000 BTU/h.
   known=false: the rating can't be used (unknownWhy says why). */
function clearRule(h){
  /* Use the job's equipment only when the tag has no equipment of its own. A tag whose equipment isn't loaded has an unknown rating. */
  const e = equipmentById(ruleEquipmentId(h));
  const btu = equipmentBtuh(e);
  const known = btu!==null;
  const unknownWhy = known ? "" : (h.equipmentId && !e) ? "The equipment on this red tag couldn't be found, so its input rating (BTU/h) can't be checked — check the rating plate."
    : btuhRecorded(e) ? "The input rating is recorded but can't be read — check the rating plate and correct it on the equipment (whole number of BTU/h)."
    : "The input rating (BTU/h) is not recorded for this equipment. Add it on the equipment if you know it.";
  const need = known && btu>400000 ? "G1" : "G2";
  const u = me(); let why = "";
  if (!u) why = "Choose who you are first.";
  else if (u.active===false) why = "Your account is turned off.";
  else if (licOf(u)==="G3") why = "A G3 cannot remove a red tag. A G2 or G1 must verify the repair.";
  else if (!tssaOk(u)) why = TSSA_MSG; /* R39 */
  else if (!hasLic(u, need)) why = need==="G1" ? "This appliance is over 400,000 BTU/h. Only a G1 can remove this red tag." : "Only a G2 or G1 gas technician can remove a red tag.";
  return {ok:!why, why, known, unknownWhy};
}
const unkHtml = r=> r.known ? "" : `<div class="callout warn mt">${icon("alert","sm")}<div>${esc(r.unknownWhy)} Until then a G2 or G1 is needed; if the appliance is over 400,000 BTU/h, only a G1 may remove this red tag.</div></div>`;
async function clearForm(h, audit, tagName){
  if (needSignal()) return; /* red tag removal: online only (D2, offline round 1) */
  if (!roleGate(can.redTag(), rtRoleMsg("Your role can't remove a red tag."))) return;
  if (immStepsMissing(h)){ toast(IMM_REMOVE_BLOCKED,"bad"); return; }
  /* Opened after a re-read: if another window opened or the page changed meanwhile, don't open the form on top of it. */
  const viewKey = ()=> [S.view.tab, S.view.jobId, S.view.jobTab, S.view.equipmentId].join("|");
  const ov0 = $("#overlays").lastElementChild, view0 = viewKey();
  /* A turned-off (or missing) account records nothing — not even an inspector removal: close the form, show the picker. */
  const gone = ()=>{ if (me()) return false; if (userById(S.userId)) dropMe(OFF_MSG, OFF_PICK_MSG); else { toast("Choose who you are first.","bad"); closeOverlay(); } return true; };
  /* Re-read the equipment and the current user first (no second read if the button press already did): the rating and the licence decide who may remove the tag. */
  if (!(await freshEquipment(ruleEquipmentId(h), true))) return;
  if (!(await freshMe(null, {once:true})) || gone()) return;
  if ($("#overlays").lastElementChild!==ov0 || viewKey()!==view0) return;
  const rule = clearRule(h); const u = me()||{};
  let eqSeen = !!equipmentById(ruleEquipmentId(h));
  const rcHtml = ()=>{ const rc = ratingChangesSince(h); return rc.length ? `<div class="callout bad mt">${icon("alert","sm")}<div>${rc.map(c=>`<div><b>${esc(ratingChangeLine(c))}</b></div>`).join("")}<div class="hint">Check the rating plate before removing this red tag.</div></div></div>` : ""; };
  let rcSeen = ratingChangesSince(h).length;
  const b = el(`<form data-online>${modalHead("Remove red tag", tagName)}
    <div class="fstep" data-title="Repair">
    <div class="field"><label>Corrective action — what was repaired *</label><textarea name="fixText"></textarea></div>
    <div class="field mt"><label>Why it is safe now *</label><textarea name="safeReason" placeholder="What you checked that shows it is safe to use."></textarea></div>
    <div class="field mt" data-bar><label>Photos (repaired appliance, tag removed) — optional</label></div></div>
    <div class="fstep" data-title="Who removed it" data-whostep>
    <div class="field"><label>Removed by *</label>
      <label class="check"><input type="radio" name="who" value="me" ${rule.ok?"checked":"disabled"}><span>Me<div class="hint" data-mewhy ${rule.ok?"hidden":""}>${esc(rule.why)}</div></span></label>
      <label class="check"><input type="radio" name="who" value="inspector" ${rule.ok?"":"checked"}><span>A TSSA inspector</span></label></div>
    <div class="callout bad mt" data-meoff hidden>${icon("alert","sm")}<div data-meofftext></div></div>
    <div data-rc>${rcHtml()}</div>
    <div data-unk>${unkHtml(rule)}</div>
    <div class="grid g2 mt" data-me ${rule.ok?"":"hidden"}>
      <div class="field"><label>Your name *</label><input name="rname" value="${esc(u.name||"")}"></div>
      <div class="field"><label for="rm_rcert">TSSA certificate number *</label><input name="rcert" id="rm_rcert" value="${esc(tssaClean(u.tssaCertNumber))}" readonly aria-describedby="rm_rcert_h"><div class="hint" id="rm_rcert_h">From your profile (R39). Change it in your Team card${S.role==="owner"?"":" (the owner edits Team)"}.</div></div>
      <div class="field" style="grid-column:1/-1"><label>Your address *</label><input name="raddr" value="${esc(u.address||"")}"></div>
    </div>
    <div class="field mt" data-in ${rule.ok?"hidden":""}><label>Inspector name *</label><input name="inspector"></div></div>
    <div class="fstep" data-title="Notice to the gas distributor">
    <div class="field"><label>Removal notice sent to the gas distributor at *</label><input type="datetime-local" name="notice"></div></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn go" data-online>${icon("check","sm")} Remove red tag</button></div></form>`);
  const bar = addBar({labels:["Repaired appliance","Tag removed","Other"], defaultLabel:"Repaired appliance", textarea:b.safeReason});
  $("[data-bar]", b).appendChild(bar.node);
  addNowBtns(b);
  stepWizard(b);
  const ov = showModal(b, {wide:true}); ov._keep = true;
  const sync = ()=>{ const w = b.who.value; $("[data-me]", b).hidden = w!=="me"; $("[data-in]", b).hidden = w!=="inspector"; };
  /* Once a choice is picked, the "you can no longer remove it yourself" box has done its job. */
  $$("input[name=who]", b).forEach(x=>x.addEventListener("change", ()=>{ $("[data-meoff]", b).hidden = true; sync(); }));
  /* After a refusal: redraw "Me" (allowed or not, and why) and the rating warning from the latest record.
     If "Me" was chosen and is no longer allowed, nothing is chosen for the user: both choices and the inspector name are
     cleared, so they must pick who removed it and type the name again. Returns that message, or "". */
  const redraw = ()=>{
    const r = clearRule(h), meIn = $("input[name=who][value=me]", b), why = $("[data-mewhy]", b), off = $("[data-meoff]", b);
    let msg = "";
    if (!r.ok && meIn.checked){
      msg = !me() ? r.why : `You can no longer remove this red tag yourself. ${r.why} Choose who removed it.`;
      $$("input[name=who]", b).forEach(x=>x.checked = false); b.inspector.value = "";
      $("[data-meofftext]", off).textContent = msg; off.hidden = false;
    }
    if (r.ok) off.hidden = true;
    meIn.disabled = !r.ok; why.hidden = r.ok; why.textContent = r.why;
    $("[data-unk]", b).innerHTML = unkHtml(r); $("[data-rc]", b).innerHTML = rcHtml(); sync();
    /* Show the "Who removed it" step, so the refusal and the new choices are on screen. */
    goStep($("[data-whostep] input", b));
    return msg;
  };
  onSubmit(b, async ()=>{
    const action = b.fixText.value.trim(); if (!action){ fieldErr(b.fixText, "Write the corrective action first."); return; }
    const safeReason = b.safeReason.value.trim(); if (!safeReason){ fieldErr(b.safeReason, "Write why it is safe now."); return; }
    const who = b.who.value;
    if (who!=="me" && who!=="inspector"){ goStep($("input[name=who]", b)); toast("Choose who removed the red tag.","bad"); return; }
    let removerName, removerAddress = "", removerTssaCert = "";
    /* Re-read the equipment again: the rating may have been changed on another device while this form was open. */
    if (!(await freshEquipment(ruleEquipmentId(h), true))) return;
    /* Re-read the current user too (already done when Remove was pressed: onSubmit → requireMe): the licence may have
       been lowered, or the account turned off, on another device. */
    if (!(await freshMe(null, {once:true})) || gone()) return;
    if (!rtGate(can.redTag(), rtRoleMsg("Your role can't remove a red tag."))) return;
    const rcNow = ratingChangesSince(h).length, eqNow = !!equipmentById(ruleEquipmentId(h));
    if (eqSeen && !eqNow){ eqSeen = false; rcSeen = rcNow; const off = redraw(); if (off) toast(off,"bad"); toast("The appliance record couldn't be found (it may have been deleted on another device). Check the rating plate, then press Remove again.","bad"); return; }
    if (rcNow!==rcSeen){ rcSeen = rcNow; eqSeen = eqNow; toast(redraw() || "The input rating was just changed on another device. Check it, then press Remove again.","bad"); return; }
    if (who==="me"){
      /* Any refusal (e.g. a rating written without a change entry, or a licence change) redraws the form so the reason shows. */
      const r = clearRule(h); if (!r.ok){ toast(redraw() || r.why,"bad"); return; }
      /* Review R39 S-b: the number is the one on the (fresh) profile, never typed here. */
      removerName = b.rname.value.trim(); removerAddress = b.raddr.value.trim(); removerTssaCert = tssaClean(me()?.tssaCertNumber); b.rcert.value = removerTssaCert;
      /* Review R39b S5: the number field is read-only (from the profile) — it is added in the Team card, not typed here. */
      if (!removerName || !removerAddress){ fieldErr(!removerName ? b.rname : b.raddr, "Enter your name and address."); return; }
      if (!removerTssaCert){ fieldErr(b.rcert, `Add your TSSA certificate number in your Team card${S.role==="owner"?"":" (the owner edits Team)"} — it is taken from your profile (R39).`); return; }
    } else {
      removerName = b.inspector.value.trim(); if (!removerName){ fieldErr(b.inspector, "Enter the inspector's name."); return; }
    }
    const notice = stepTime(b.notice, h, "Removal notice sent to the gas distributor"); if (!notice) return;
    if (!(await freshHazard(h))) return;
    if (h.status==="resolved"){ toast("This red tag was already removed on another device. Close this form and check the red tag.","bad"); render(); return; }
    if (immStepsMissing(h)){ toast(IMM_REMOVE_BLOCKED+RT_KEEP,"bad"); render(); return; }
    const up = await saveAttachments(bar.pending());
    if (up.failed){ toast(`${up.failed} file(s) couldn't be uploaded.${RT_KEEP}`, "bad"); return; }
    const at = now();
    const p = {status:"resolved", removedByType:who==="me"?"technician":"tssa_inspector", removerName, removerAddress, removerTssaCert, removerUserId:who==="me"?(S.userId||null):null,
      correctiveAction:action, clearedAt:at, distributorClearNoticeAt:notice.toISOString(), clearRecordedBy:me()?.name||"", clearRecordedById:S.userId||null,
      resolution:action, safeReason, resolvedBy:who==="me"?removerName:"TSSA inspector "+removerName, resolvedAt:at};
    if (up.saved.length) p.removalAttachments = up.saved;
    if (up.saved.length && rtTooBig(Object.assign({}, h, p))){ toast(RT_BIG+RT_KEEP, "bad"); return; }
    if (!(await writeDoc("hazards/"+h.id, p, true))) return;
    Object.assign(h, p); ov._keep = false;
    await audit(`Red tag removed by ${p.resolvedBy}. Corrective action: ${action}. Why it is safe: ${safeReason}${up.saved.length?` · ${up.saved.length} photo(s)/attachment(s)`:""}${mainGasOff(h)?" · MAIN GAS OFF stays until the restore is recorded":""}`, `Red tag on ${tagName} was removed by ${p.resolvedBy}: ${action}`);
    closeOverlay(); toast("Red tag removed."); render();
  }, {redTag:true});
}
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
    +(lvl && !up ? " The hazard level can't be lowered on a recorded red tag — ask a supervisor." : "")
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
  const showWho = ()=>{ const w = $("[data-who]", b); $("[data-whosel]", w).innerHTML = userOptions(false); w.hidden = false; showEdit(); try{ w.scrollIntoView({block:"center"}); }catch(e){} };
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
    if (editing && !rtGate(rtCanEdit(h), "Only the person who recorded this red tag, a supervisor or an owner can change it.")) return;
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
      if (rec.status!=="no_tag" || gasRules(j)) await markGasRecords(j, rec.status==="no_tag" ? "Check saved, but the job's gas-records mark couldn't be written. Tell your supervisor before this job's trade is changed." : undefined);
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
        : !tagOpen(h) ? `This red tag was closed — the IMMEDIATE answer is ${kp}; ask a supervisor.`
        : `IMMEDIATE not recorded yet — ${kp}. Press Save to record it (upgrade to Immediate hazard), or call your supervisor.`;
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
    if (!rtGate(rtCanEdit(h), "Only the person who recorded this red tag, a supervisor or an owner can correct it.")) return;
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
/* ---- completion checklist ---- */
/* Canceled / left job: the item that replaces "left in safe operating condition", or null when that item applies as normal.
   Owner decisions (rounds 14b / 14c): work recorded → normal "left safe" for every option except "Left unsafe" (an open red
   tag) and "Left OFF" (the technician's own statement). No work recorded → "Did not touch" and "Other" both need the
   technician's statement "I did not work on or change the appliance" ("Other" also needs its reason). All are safety items. */
const STMT_WHO = "Only a person who was on site for this job (the person who recorded the cancel, or someone with field work recorded on it), or the job's named G2/G1 supervisor, can confirm this. On a gas job it must be a G2 or G1 (R32). A supervisor can send the job back so that person confirms it.";
/* W-9 (round 17b): on a gas job with a G3 technician, the G3 can never confirm it — say who must, and how to name one. */
const STMT_G3 = "A G2/G1 must confirm this. Name a G2/G1 supervisor (owner, with a reason, once work has started).";
/* R39g S1 (review R39f): a record made "as reported by the technician (by phone)" — its author was not on site and can't confirm
   (canStateCancel); the hint says so, the same as the cancel record itself. */
const STMT_WHO_REP = "Only the technician on the job who reported it, someone with field work recorded on it, or the job's named G2/G1 supervisor can confirm this — not the person who recorded it as reported by phone (they were not on site). On a gas job it must be a G2 or G1 (R32). A supervisor can send the job back so that person confirms it.";
const stmtWho = j=>{ const w = j && j.canceled && typeof j.canceled==="object" && j.canceled.asReported ? STMT_WHO_REP : STMT_WHO;
  return gasLicRules(j) && !!j.technicianId && licOf(userById(j.technicianId))==="G3" ? STMT_G3+" "+w : w; };
function cancelLeftSafeItem(j){
  const c = j.canceled, lv = c.leave||{};
  if (ocxIsOffice(j)) return null; /* R39e: an office cancel is not an on-site cancel record */
  /* R39e (owner answer after review R39d): an Accept on a STARTED gas job records the site state also with "Did not touch" /
     "Other" — then the state's item AND (no work recorded) the "did not work on" statement are both needed. */
  const part = lv.kind==="partial", nwAlso = !part && noWorkRecorded(j), nwOk = !nwAlso || !!c.noWork, nwTxt = nwAlso ? " and “did not work on or change the appliance”" : "";
  if (lv.state==="off") return {label:`appliance left OFF (not operating) — technician's statement${nwTxt}`, ok:!!c.leftOff && nwOk, safety:true, tab:"tasks", hint:`The technician confirms “I left the appliance OFF and not operating”${nwTxt} on the To-do tab. `+stmtWho(j)};
  if (lv.state==="unsafe" && !gasRules(j)){ if (part) return null; } /* R34: no red tags without gas rules */
  else if (lv.state==="unsafe") return {label:`appliance left unsafe — open red tag recorded${nwAlso?" and “did not work on or change the appliance” confirmed":""}`, ok:unsafeTagOk(j) && nwOk, bad:true, safety:true, tab:"safety", hint:"Record the red tag on the Safety tab (a removed red tag, or one on another appliance, doesn't count)."+(nwAlso?" The technician also confirms “I did not work on or change the appliance” on the To-do tab.":"")};
  if (part) return null;
  if (!noWorkRecorded(j)) return null;
  if (lv.kind==="other") return {label:"other situation — reason and “did not work on or change the appliance” confirmed", ok:!!String(lv.other||"").trim() && !!c.noWork, safety:true, tab:"tasks", hint:"Write the reason in the cancel details. The technician confirms “I did not work on or change the appliance” on the To-do tab. "+stmtWho(j)};
  return {label:"confirmed: did not work on or change the appliance", ok:!!c.noWork, safety:true, tab:"tasks", hint:"The technician confirms it on the To-do tab. "+stmtWho(j)};
}
/* When work started on this job: the first "Working" step in the timeline. 0 = it was Working but the step isn't in the
   loaded timeline (every photo counts then); null = never Working. */
function workStartAt(j){
  const t = sub(j.id).events.filter(x=>x.type==="status" && x.status==="working").map(x=>ts(x.at)).filter(n=>n>0);
  if (t.length) return Math.min(...t);
  /* A canceled job: the status when it was canceled — a later send-back sets "working" but is not the start of work (round 14d). */
  return (j.canceled ? j.canceled.status==="working" : j.status==="working") ? 0 : null;
}
/* No work recorded on the appliance (owner decision round 14c). Work = readings saved, a leak test result, a red tag record on
   this job, a "Work done" entry, materials / parts, photos or attachments added after work started, a finished (ticked)
   to-do task, or a cancel record that ever said "Worked on it partly" (now or in its history). Uses the loaded records —
   call freshWork() first before saving anything that depends on it. */
const WORK_MSG = "Work is recorded on this job (readings, a leak test, a red tag, Work done, materials, photos after work started, finished tasks, or “Worked on it partly”)";
function noWorkRecorded(j){
  const r = j.readings||{}, s = sub(j.id), c = j.canceled||{};
  const readings = !!r.savedAt || objList(r.attachments).length>0 || Object.keys(r).some(k=>!READING_META.has(k) && r[k]!==undefined && r[k]!==null && r[k]!=="" && r[k]!==false);
  const leak = !!effectiveLeak(j) || j.leakTest?.status==="completed";
  const tag = S.hazards.some(h=>h.jobId===j.id);
  const partial = [c].concat(objList(c.history)).some(x=>x && x.leave && x.leave.kind==="partial");
  const ws = workStartAt(j), after = x=> ws!==null && ts(x.at) >= ws;
  const files = objList(s.media).some(after) || objList(s.notes).some(n=>objList(n.attachments).length>0 && after(n));
  const other = objList(s.materials).length>0 || workLog(j).length>0 || todoTasks(j).some(t=>t.done);
  return !readings && !leak && !tag && !partial && !files && !other;
}
/* Owner rule (R39c, Dec 2026): "Nobody can close a gas job without a minimum of G2." Cancel: if nobody touched anything the job
   can be canceled as before; once a gas-rule job has STARTED only a G2/G1 with a TSSA number may cancel it.
   Started (Claude's definition after review R39c, ROADMAP, safety first):
   - the job ever reached On site: the status now is On site or later, OR it was On site before and the step was undone
     (j.onSiteAt, set the first time; for older jobs j.arrivedAt or an On site / Working step in the loaded timeline);
   - or any field record: work recorded (noWorkRecorded: readings, a leak test, a red tag, Work done, materials, finished tasks,
     files after work started), any photo or file, a help request ("Ask supervisor"), a hazard report on the job;
   - or a note — except a note by a known office person (owner / supervisor / dispatcher / accountant) who is neither the job's
     technician nor its named supervisor (a note with no known author counts; a G2 supervisor doing field work counts);
   - or a pause (now or earlier) set by the technician — a pause set by the office for a G3 (g3Proxy) does not count alone.
   "En route" alone is not started. Uses the loaded records — call freshWork() and jobHzReportsFresh() first when saving. */
const JOB_STARTED_STATUSES = ["arrived","working","completion_review","completed"];
const STARTED_STEPS = new Set(["arrived","working"]); /* a cancel also logs a review step — that is not "on site" */
function jobStarted(j){
  if (!j) return false;
  if (JOB_STARTED_STATUSES.includes(j.status) || !!j.onSiteAt || !!j.arrivedAt || !noWorkRecorded(j)) return true;
  /* Review R39d S3: work still on someone's phone (j.unsentOn, any entry). R39e: the technician answered an office cancel with
     "I already worked on it" (kept in ocxHist / on the request). */
  if (unsentEntries(j.unsentOn).length || objList(j.ocxHist).some(h=> h && h.state==="tech_worked") || (!!j.cancelReq && typeof j.cancelReq==="object" && !!j.cancelReq.worked)) return true;
  const s = sub(j.id);
  if (objList(s.events).some(e=> e.type==="status" && STARTED_STEPS.has(e.status))) return true;
  if (objList(s.media).length>0 || objList(s.help).length>0) return true;
  const officeOnly = id=>{ const u = id ? userById(id) : null; return !!u && !fieldRoles.includes(u.role) && id!==j.technicianId && id!==j.supervisorId; };
  if (liveNotes(s).some(n=> !officeOnly(n.byId))) return true;
  /* a pause by someone acting for the technician (office, or the named supervisor — g3Proxy) is not field work */
  const pzSelf = p=>{ if (!p || typeof p!=="object") return false; const id = p.byId;
    if (!id || id===j.technicianId || id===(j.forwarded||{}).fromId) return true;
    const u = userById(id); return !u || (fieldRoles.includes(u.role) && id!==j.supervisorId); };
  if (pzSelf(j.paused) || pzSelf(j.lastPause)) return true;
  return objList(S.hzreports).some(r=>r && r.jobId===j.id);
}
const cancelLicOk = j=> !gasRules(j) || !jobStarted(j) || safetyLicOk(me());
const CANCEL_G2_MSG = "This gas job has started — only a G2 or G1 gas technician with a TSSA certificate number can cancel it now (owner rule: nobody closes a started gas job below G2). The office can send a cancel request; a G2 or G1 with a TSSA number who has this job answers it.";
/* Review R39c W1 (Claude's choice, ROADMAP): on a gas-rule job "Worked on it partly" (and with it the state the appliance was
   left in) is recorded only by a G2/G1 with a TSSA number — new cancel and change of a cancel record. This also covers S-e: an
   office person without a gas licence can't change the "state left in" of a gas cancel record. */
const cancelPartialOk = j=> !gasRules(j) || safetyLicOk(me());
const CANCEL_PARTIAL_MSG = "“Worked on it partly” on a gas job: only a G2 or G1 with a TSSA certificate number can record or change it (owner rule: a started gas job is canceled by a G2 or G1)";
/* Fresh red tags and fresh job records (photos, materials, timeline) before deciding "no work recorded". */
async function freshWork(j){
  if (!(await freshHazards({noRender:true}))) return false;
  if (!(await loadJobSub(j.id))){ toast("Couldn't check the latest work records for this job. Try again — nothing was saved.", "bad"); return false; }
  return true;
}
/* safety:true items can never be skipped (no "Close anyway"). Other missing items can be closed anyway with a reason. */
function completionItems(j){
  const s = sub(j.id), items = [];
  const hz = jobHazards(j), imm = hz.filter(isImmediate);
  /* To-do list (if the job has one): each task ticked, or skipped with a reason. Not a safety item. */
  if (todoTasks(j).length){ const open = openTasks(j); items.push({label:open.length?`to-do: ${open.length} task${open.length>1?"s":""} left`:"to-do list finished", ok:!open.length, tab:"tasks", hint:"Tick each task, or skip it with a reason."}); }
  items.push({label:"a work note", ok:liveNotes(s).length>0, tab:"notes", hint:"What you found and what you did."});
  items.push({label:"at least one photo", ok:s.media.length>0, tab:"media", hint:"Before / after or the nameplate."});
  /* Fail / Inconclusive blocks closing unless the appliance is red-tagged. Only a later completed (passing) re-test replaces
     the result — Skip / "not recorded" do not. This safety block applies even when the leak test module is turned off. */
  /* R34: the leak test is a gas record — gas-rule jobs only. */
  const k = gasRules(j) ? leakResultKind(effectiveLeak(j)) : null;
  if (gasRules(j) && ((k && k!=="pass") || S.config.modules.leakTest)){
    if (k && k!=="pass") items.push({label:`leak test result: ${k==="fail"?"FAIL":k==="inconclusive"?"inconclusive":"unknown"}${hz.length?" (appliance red-tagged)":""}`, ok:hz.length>0, bad:!hz.length, safety:true, tab:"leak", hint:"The leak test did not pass. Fix and re-test and record a Pass, or red-tag the appliance."});
    else items.push({label:"leak test recorded or skipped", ok:["completed","skipped"].includes(j.leakTest?.status), tab:"leak", hint:leakRelevant(j)?"Recommended for this job.":"Optional — record or skip."});
  }
  const def = readingDef(j); const req = def.checks.filter(c=>c[2]);
  /* R34 (owner decision): on the no-licence path "work area left safe" is NOT a safety item — it can be closed with a
     reason (the "Close anyway" reason). Electrical / plumbing keep it as a safety item (G5). */
  const noLic = jobPath(j)==="nolicence" && !gasRules(j);
  req.forEach(([k,label])=>{
    if (noLic){
      const ci = k==="leftSafe" && j.canceled ? cancelLeftSafeItem(j) : null;
      if (ci) items.push(Object.assign(ci, {safety:false, bad:false}));
      else items.push({label:label.charAt(0).toLowerCase()+label.slice(1), ok:k==="leftSafe" ? leftSafeOk(j) : !!(j.readings||{})[k], tab:"readings", hint:"Tick it under Checks, or close with a reason."});
      return;
    }
    if (k==="leftSafe" && imm.length) items.push({label:"appliance is red-tagged — gas shut off", ok:imm.every(h=>stepOk(h.gasShutOffAt)), bad:true, safety:true, tab:"safety", hint:"Record the time the gas was shut off on the red tag."});
    /* Owner decision (round 14b): canceled on site with no work recorded on the appliance — "left in safe operating
       condition" is replaced by the person's own confirmation that they did not work on or change it. Not skippable. */
    else if (k==="leftSafe" && j.canceled && cancelLeftSafeItem(j)) items.push(cancelLeftSafeItem(j));
    else items.push({label:label.charAt(0).toLowerCase()+label.slice(1), ok:k==="leftSafe" ? leftSafeOk(j) : !!(j.readings||{})[k], safety:k==="leftSafe", tab:"readings", hint:(k==="leftSafe" && stmtWho(j)!==STMT_WHO ? STMT_G3+" " : "")+(k==="leftSafe" && (j.readings||{}).leftSafe ? "A red tag was removed after this was saved. Confirm it again in Readings." : "Confirm it in Readings.")});
  });
  if (imm.length) items.push({label:"red tag steps 1–3 recorded (gas shut off, customer informed, gas utility told)", ok:imm.every(h=>!immStepsMissing(h)), bad:true, safety:true, tab:"safety", hint:"Record each step with its time on the red tag."});
  const other = hz.filter(h=>!isImmediate(h));
  if (other.length) items.push({label:"red tag: distributor notice time recorded", ok:other.every(h=>stepOk(h.distributorNotifiedAt)), tab:"safety", hint:"Record when the gas distributor was told."});
  /* Round 16 A-5 (R28 at work time): a G3 above G3 scope (or on a first activation) without valid supervision.
     A safety item when the company rule is "require"; otherwise a warning that can be closed with a reason. */
  if (supMissing(j)){ const req = companyRules().g3Scope==="require"; items.push({label:"G3 supervision valid (R28 / R32)", ok:false, bad:true, safety:req, tab:"overview", hint:cap(g3SupIssue(j))+". "+(req?"The owner corrects the supervisor on the job (Edit, with a reason) before it can be closed.":"Company rule: warning only.")}); }
  items.push({label:"help requests answered", ok:s.help.every(h=>h.status==="resolved"), tab:s.help.length?"help":"overview", hint:"Wait for the supervisor's answer."});
  /* CR1: closing reminders. reminder:true items never block (Submit for review / approval); "Required" company items block
     Submit like the other items (not safety items: an approver can still close anyway with a reason). */
  crDefs(j).forEach(d=>{ const st = crStatus(j, d), s0 = crState(j, d.id);
    items.push({label:(d.company?"company reminder: ":"reminder: ")+d.text, ok:st!=="open", reminder:d.mode!=="required", company:d.company, crId:d.id, tab:"completion",
      prevReason:st==="open" && crSentBackSkip(s0) ? String(s0.reason||"") : "", sentBack:st==="open" && crSentBackSkip(s0), sentBackAtSubmit:st==="open" && crSentBackSkip(s0) && s0.atSubmit===true,
      hint:d.mode==="required" ? "Company reminder — must be ticked to submit. Tick it here." : `Reminder — tick it, or skip it${d.reasonReq?" with a short reason":""}. It does not block “Submit for review”.`}); });
  return items;
}
/* ---- CR1: closing reminders (owner principle, ROADMAP "The app is also a reminder", Dec 2026) ----
   1. "Work area cleaned up" on every trade's closing checklist (gas, electrical, plumbing, refrigeration, no-licence). A reminder,
      NOT a code rule: it can be skipped, but skipping needs a short reason (saved on the job). CR1c (owner decision, option c):
      no-licence trades get it too; their old item "Work area left clean and safe" is now "Work area left safe" (leftSafe, R34 —
      unchanged behaviour: blocks the technician's submit, an approver can close with a reason).
   2. Company reminders (S.config.closeReminders): the owner's own closing items per trade path, "Reminder only" (can be skipped,
      reason optional) or "Required" (must be ticked to submit). Always labelled "Company reminder", never with a code reference.
   3. Job record: j.closeRem = {id: {done | skipped+reason, text, by, byId, at}}. At "Submit for review" (and Solo "Finish & close")
      a copy of the item definitions (text + mode) is saved as j.closeRemSnap: a submitted / closed job keeps those items even if
      the owner edits the company list later. Open jobs (not submitted) use the current company list.
   Canceled jobs (on site or by the office) get no closing reminders (Claude's choice — owner question in the CR1 report). */
const CR_MAX = 120;
const CR_REASON_MAX = 200;
const CR_CLEAN = {id:"cleanup", text:"Work area cleaned up", mode:"reminder", company:false, reasonReq:true};
const CR_MODES = {reminder:"Reminder only", required:"Required"};
const CR_NOTE = "Company reminders are the company's own habits — not TSSA / CSA code rules. They are shown as “Company reminder” on the closing checklist.";
const crNorm = x=>{
  if (!x || typeof x!=="object") return null;
  const id = typeof x.id==="string" && /^cr_[a-z0-9]{1,24}$/.test(x.id) ? x.id : null;
  const text = String(x.text??"").replace(/\s+/g, " ").trim().slice(0, CR_MAX);
  const paths = Array.isArray(x.paths) ? PATH_KEYS.filter(p=>x.paths.includes(p)) : [];
  if (!id || !text || !paths.length) return null;
  return {id, text, paths, mode:x.mode==="required"?"required":"reminder"};
};
/* The company list as stored (raw = a list read fresh from the server, else S.config). Bad or duplicate entries are dropped. */
function crCompanyList(raw){
  const seen = new Set();
  return (Array.isArray(raw) ? raw : Array.isArray(S.config.closeReminders) ? S.config.closeReminders : []).map(crNorm).filter(c=>c && !seen.has(c.id) && seen.add(c.id));
}
const crSnapNorm = x=>{
  if (!x || typeof x!=="object" || typeof x.id!=="string" || !x.id) return null;
  const text = String(x.text??"").trim().slice(0, CR_MAX); if (!text) return null;
  return {id:x.id, text, mode:x.mode==="required"?"required":"reminder", company:x.company===true, reasonReq:x.reasonReq===true};
};
/* The closing reminders of a job. Submitted / closed: the copy saved at submit (none for a job submitted before CR1). */
function crDefs(j){
  if (!j || j.canceled) return [];
  if (!EDITABLE_READING_STATUSES.includes(j.status)) return Array.isArray(j.closeRemSnap) ? j.closeRemSnap.map(crSnapNorm).filter(Boolean) : [];
  const path = jobPath(j), out = [];
  out.push(Object.assign({}, CR_CLEAN));
  /* A job with no path (refrigeration) gets the gas items — the same handling as pathGasRules. */
  const p = path || "gas";
  crCompanyList().filter(c=>c.paths.includes(p)).forEach(c=>out.push({id:c.id, text:c.text, mode:c.mode, company:true, reasonReq:false}));
  return out;
}
const crRemOf = j=> j && j.closeRem && typeof j.closeRem==="object" && !Array.isArray(j.closeRem) ? j.closeRem : {};
const crState = (j, id)=>{ const s = Object.hasOwn(crRemOf(j), id) ? crRemOf(j)[id] : null; return s && typeof s==="object" ? s : null; };
/* CR1b W7: a skip given in the reminder box at submit (atSubmit) on a job that is open again (sent back) — the item is shown as
   open again (in the list and the box, with the old reason filled in); the skip record stays on the entry until it changes.
   CR1c: sendBackJob also marks the skips made with the row's Skip button, so every skipped item is asked again. CR1d (review W1):
   that mark is its own saved flag, sentBack:true (atSubmit stays false: the skip was NOT made at the submit). A new tick / skip
   saved after the send-back never carries sentBack (crSave / crSubmitPatch build a new entry). */
const crSentBackSkip = s=> !!s && s.skipped===true && (s.atSubmit===true || s.sentBack===true);
/* "done" | "skipped" | "open". A "Required" item can't be skipped. The clean-up item needs a reason to count as skipped.
   CR1b bug 2: states are kept by item id; an owner edit of the text or mode gives the item a new id (crForm), so a tick given
   for the old wording is never counted for the new one (the old entry stays in j.closeRem, unused — never shown, never blocks). */
function crStatus(j, d){
  const s = crState(j, d.id);
  if (s && s.done===true) return "done";
  if (crSentBackSkip(s) && EDITABLE_READING_STATUSES.includes(j?.status)) return "open";
  if (s && s.skipped===true && d.mode!=="required" && (!d.reasonReq || String(s.reason||"").trim())) return "skipped";
  return "open";
}
/* CR1b W6: the entry's earlier states (a tick or a skip, with who / when / reason) are kept in a small history (last 10).
   CR1c (review S3): an untick (done:false, who / when) is kept too. */
const CR_HIST_MAX = 10;
function crHist(s){
  if (!s || typeof s!=="object") return [];
  const h = Array.isArray(s.history) ? s.history.filter(x=>x && typeof x==="object") : [];
  if (s.done===true || s.done===false || s.skipped===true){ const e = {}; ["done","skipped","reason","atSubmit","sentBack","text","by","byId","at"].forEach(k=>{ if (s[k]!==undefined) e[k] = s[k]; }); h.push(e); }
  return h.slice(-CR_HIST_MAX);
}
const CR_CANCELED_MSG = "This job was canceled — closing reminders are not used on a canceled job. Nothing was saved.";
const CR_GONE_MSG = "This reminder was changed in the company settings — the list has been refreshed. Nothing was saved.";
/* Tick / untick / skip one reminder (same checks as a to-do task: fresh job, field work, editable status).
   CR1b bug 1: act = what the person pressed on the screen ("tick" | "untick" | "skip"); the change is checked against the server
   copy and refused when it no longer fits (e.g. already ticked on another device). CR1b W4: the save is worked out from the
   CURRENT server copy in one step (pzTx: a transaction when the database has them), so two people ticking different items at
   the same time don't erase each other. (A one-key "closeRem.<id>" update is not used: the preview database and the write check
   treat a dotted key as a plain field name.) The timeline line is built from what was saved.
   SERVER RULE NEEDED LATER (real backend): only field users allowed on the job (assigned technician / supervisor in scope) write
   jobs/*.closeRem, only while the job is open (not in review, closed or office-canceled). One exception (CR1d, review S2): the
   send-back (owner / supervisor / allowed approver, job waiting for review, together with the status change to "working") may
   write closeRem, but ONLY to add sentBack:true to entries that are already skipped and not done — nothing else changed. */
async function crSave(j, id, act, reason){
  if (!(await freshJob(j, EDITABLE_READING_STATUSES))) return false;
  if (!jobGate(j, can2.tick)) return false;
  if (j.canceled){ toast(CR_CANCELED_MSG, "bad"); renderMain(); return false; }
  if (!crDefs(j).some(x=>x.id===id)){ toast(CR_GONE_MSG, "bad"); renderMain(); return false; }
  /* CR1c (review S4): no separate jobWriteOk read here — the "closed / office-canceled / gone" checks it did are made by mk on the
     copy read inside pzTx (same messages; pzTx refreshes the job). */
  const who = {by:me()?.name||"", byId:S.userId||null, at:now()}; let saved = null, lateV = null;
  /* CR1c (review W1): pzTx's late check — the server copy already has THIS press (same who.at + byId, unique to this tap): a
     transaction that timed out but did arrive (or the database ran the same step again after a commit whose answer was lost)
     counts as saved and gets its timeline line. CR1d (review W2): a NEW tap by the user has a new who.at, so it is not matched
     here; mk below says "Already saved." when the entry already has the same state from the same user (no write, and no
     timeline line — a tick that timed out but arrived then has no "Reminder done" line). */
  let already = false;
  const late = c=>{ const s = crState(c, id); if (s && s.at===who.at && s.byId===who.byId){ lateV = s; return true; } return false; };
  const r = await pzTx(j, cur=>{ already = false;
    if (isClosed(cur) || ocxIsOffice(cur)) return ocxIsOffice(cur) && !isClosed(cur) ? OCX_STOP_MSG : "This job was closed on another device — nothing was saved.";
    if (!EDITABLE_READING_STATUSES.includes(cur.status)) return `${cur.refNumber||j.refNumber} was changed on another device (now ${STATUS[cur.status]?.label||cur.status}). The screen has been refreshed — nothing was saved.`;
    if (cur.canceled) return CR_CANCELED_MSG;
    const d = crDefs(cur).find(x=>x.id===id); if (!d) return CR_GONE_MSG;
    const st = crStatus(cur, d), s = crState(cur, id);
    /* CR1d (review W2): same user, same state already on the server (e.g. a re-tap after "result unknown") = already saved.
       CR1e (owner decision): for Skip the reason must be the same too; the same user's skip with a NEW reason is saved as a new
       skip below (the old one goes into history, new timeline line). Another user's skip is still refused. */
    const mine = !!s && !!who.byId && s.byId===who.byId;
    if (mine && ((act==="tick" && st==="done") || (act==="untick" && s.done===false) || (act==="skip" && st==="skipped" && String(s.reason||"")===String(reason||"").trim().slice(0, CR_REASON_MAX)))){ already = true; return null; }
    let v;
    if (act==="tick"){ if (st==="done") return "Already ticked on another device — nothing was saved."; v = {done:true}; }
    else if (act==="untick"){ if (st!=="done") return "Already unticked on another device — nothing was saved."; v = {done:false}; }
    else if (act==="skip"){ if (st==="done") return "It was ticked on another device — nothing was changed."; if (st==="skipped" && !mine) return "Already skipped on another device — nothing was saved.";
      if (d.mode==="required") return CR_GONE_MSG; v = {skipped:true, reason:String(reason||"").trim().slice(0, CR_REASON_MAX)}; }
    else return "Nothing was saved.";
    const h = crHist(s);
    saved = {d, v:Object.assign(v, {text:d.text}, who, h.length ? {history:h} : {})};
    return {closeRem:Object.assign({}, crRemOf(cur), {[id]:saved.v})};
  }, false, late);
  /* CR1d (review S3): refused because the job is closed / office-canceled → render() (side bar, tab counts), like jobWriteOk. */
  if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad"); if (isClosed(j) || ocxIsOffice(j)) render(); else renderMain(); return false; }
  if (already && !r.late){ toast("Already saved."); renderMain(); return true; }
  const v = r.late && lateV ? lateV : saved ? saved.v : null;
  if (!v) return false;
  const note = v.done===true ? "Reminder done: " : v.skipped===true ? "Reminder skipped"+(v.reason?` (reason: ${v.reason})`:"")+": " : "Reminder unticked: ";
  await logEvent(j.id, "task", {note:note+(v.text||saved?.d.text||"")});
  return true;
}
/* A reason box. required=false: the reason may be left empty (resolves ""). null = cancelled. */
function crReasonBox(title, msg, okLabel, required){
  return new Promise(res=>{
    const b = el(`<form>${modalHead(title)}<p>${esc(msg)}</p><div class="field mt"><label>Reason${required?" *":" (optional)"}</label><input name="r" maxlength="${CR_REASON_MAX}"></div><div class="mf"><button type="button" class="btn" data-no>Cancel</button><button class="btn primary">${esc(okLabel)}</button></div></form>`);
    const ov = el(`<div class="overlay" role="dialog" aria-modal="true"></div>`); const box = el(`<div class="modal"></div>`);
    box.appendChild(b); ov.appendChild(box);
    let done = false; const finish = v=>{ if (done) return; done = true; ov.remove(); res(v); };
    ov._cancel = ()=>finish(null);
    ov.addEventListener("click", e=>{ if (e.target===ov) finish(null); });
    $$("[data-close]", b).forEach(x=>x.addEventListener("click", ()=>finish(null)));
    $("[data-no]", b).addEventListener("click", ()=>finish(null));
    b.noValidate = true; b.addEventListener("submit", e=>{ e.preventDefault(); const v = b.r.value.trim().slice(0, CR_REASON_MAX); if (required && !v){ fieldErr(b.r, "Give a short reason."); return; } finish(v); });
    $("#overlays").appendChild(ov);
    setTimeout(()=>b.r.focus(), 20);
  });
}
/* Before "Submit for review" / Solo "Finish & close": the reminders still open, in one list. The clean-up item needs a reason;
   company "Reminder only" items may be left without one. Resolves {id: reason} (submit), or null (go back). */
/* CR1b S8: solo=true (Solo "Finish & close"): the box says close, not submit. CR1b W7: an item skipped at the last submit (job
   sent back since) is listed again with the old reason filled in (i.prevReason; CR1c S2: the hint uses i.sentBack, so it is shown
   also when the old reason is empty; CR1d W1: "at the last submit" for a box skip, "before the last submit" for a row skip).
   CR1b S9: the clean-up "Reminder" pill has the same colour as on the checklist row (info). */
function crOpenBox(open, solo){
  return new Promise(res=>{
    const b = el(`<form data-cropenbox>${modalHead("Still open — reminders")}<p class="hint">${solo
        ? "These reminders are not ticked. They don't stop the job from being closed — check that nothing was forgotten. Go back to tick them, or finish and close with a reason."
        : "These reminders are not ticked. They don't stop the job from being submitted — check that nothing was forgotten. Go back to tick them, or submit with a reason."}</p>
      <div class="stack tight mt">${open.map((i, n)=>`<div class="field" data-cropen="${esc(i.crId)}"><label>${i.company?`<span class="pill nodot info">Company reminder</span> `:`<span class="pill nodot info">Reminder</span> `}${esc(cap(i.label.replace(/^(company )?reminder: /, "")))}</label>${i.sentBack?`<div class="hint" data-crprev>${i.sentBackAtSubmit?"Skipped at the last submit":"Skipped before the last submit"} — the job was sent back. Check it again.</div>`:""}<input name="r${n}" maxlength="${CR_REASON_MAX}" value="${esc(i.prevReason||"")}" placeholder="${i.company?"Why not done? (optional)":"Why not done? (needed to skip)"}"></div>`).join("")}</div>
      <div class="mf"><button type="button" class="btn" data-no>Go back</button><button class="btn primary" data-crsubmit>${solo?"Finish &amp; close anyway":"Submit anyway"}</button></div></form>`);
    const ov = el(`<div class="overlay" role="dialog" aria-modal="true"></div>`); const box = el(`<div class="modal"></div>`);
    box.appendChild(b); ov.appendChild(box);
    let done = false; const finish = v=>{ if (done) return; done = true; ov.remove(); res(v); };
    ov._cancel = ()=>finish(null);
    ov.addEventListener("click", e=>{ if (e.target===ov) finish(null); });
    $$("[data-close]", b).forEach(x=>x.addEventListener("click", ()=>finish(null)));
    $("[data-no]", b).addEventListener("click", ()=>finish(null));
    b.noValidate = true; b.addEventListener("submit", e=>{ e.preventDefault();
      const out = {};
      for (let n = 0; n < open.length; n++){ const i = open[n], inp = b["r"+n], v = inp.value.trim().slice(0, CR_REASON_MAX);
        if (!i.company && !v){ fieldErr(inp, "Give a short reason to skip “"+cap(i.label.replace(/^reminder: /, ""))+"”."); return; }
        out[i.crId] = v; }
      finish(out); });
    $("#overlays").appendChild(ov);
    setTimeout(()=>$("[data-no]", b)?.focus(), 20);
  });
}
/* The job fields written with the submit (cur = the job as read in the same save): skip reasons given in crOpenBox, and the copy
   of the item definitions (text + mode) that this job keeps from now on. Never refuses (the status save re-checks the job).
   CR1b bug 3: returns {patch, note}: note (timeline) lists only the skips actually saved here — an item ticked on another device
   while the box was open is not saved as skipped and not in the note.
   SERVER RULE NEEDED LATER (real backend): jobs/*.closeRemSnap is written only together with the status change to "Waiting for
   review" (or the Solo close), never on its own and never changed afterwards. */
function crSubmitPatch(cur, skips, who){
  const defs = crDefs(cur), rem = Object.assign({}, crRemOf(cur)), at = now(), done = [];
  defs.forEach(d=>{ if (!skips || !Object.hasOwn(skips, d.id) || d.mode==="required" || crStatus(cur, d)!=="open") return;
    const reason = String(skips[d.id]||"").trim().slice(0, CR_REASON_MAX); if (d.reasonReq && !reason) return;
    const h = crHist(crState(cur, d.id));
    rem[d.id] = Object.assign({skipped:true, reason, atSubmit:true, text:d.text, by:who?.name||"", byId:who?.id||null, at}, h.length ? {history:h} : {});
    done.push(d.text+(reason?` (reason: ${reason})`:"")); });
  const patch = {closeRemSnap:defs.map(d=>({id:d.id, text:d.text, mode:d.mode, company:d.company, reasonReq:d.reasonReq}))};
  if (done.length) patch.closeRem = rem;
  return {patch, note:done.length ? "Reminders not done: "+done.join("; ") : ""};
}
/* CR1b W5: the "Required" company items still open on the job copy read in the same save as the submit (null = none). */
function crRequiredOpen(cur){
  const open = crDefs(cur).filter(d=>d.mode==="required" && crStatus(cur, d)==="open");
  return open.length ? "Before submitting, add: "+open.map(d=>"company reminder: "+d.text).join(", ")+"." : null;
}
function jobChecklist(j){
  const items = completionItems(j); const done = items.filter(i=>i.ok).length;
  const wrap = el(`<div class="card"><div class="row" style="gap:14px"><div class="ring" style="--p:${Math.round(done/items.length*100)}"><span>${done}/${items.length}</span></div><div><h3>Closing checklist</h3><div class="hint">Trade team only. The technician submits when everything is in; a supervisor approves and the job is closed and archived. Safety items can't be skipped. The customer is not involved.</div></div></div>
    ${j.canceled && !ocxIsOffice(j)?`<div class="mt" data-cinfo></div><div class="hint">${isSolo()?"You close it with “Finish & close” (self-approved)":"The supervisor or owner decides"}: items still missing can be closed with a reason; safety items can't be skipped.</div>`:""}
    <div class="stack tight mt" id="l"></div></div>`);
  if (j.canceled && !ocxIsOffice(j)) $("[data-cinfo]", wrap).appendChild(cancelInfoEl(j));
  /* CR1: before "Submit for review", ONE list of everything still open — what blocks the submit, and the reminders (they don't). */
  if (EDITABLE_READING_STATUSES.includes(j.status)){
    const block = items.filter(i=>!i.ok && !i.reminder), rem = items.filter(i=>!i.ok && i.reminder);
    const li = i=> `<li>${i.company?`<span class="pill nodot info">Company reminder</span> `:""}${esc(cap(i.label.replace(/^(company )?reminder: /, "")))}</li>`;
    $("#l", wrap).before(el(`<div class="callout ${block.length?"bad":rem.length?"warn":"ok"} mt" data-cropenlist>${icon(block.length||rem.length?"alert":"check","sm")}<div style="flex:1;min-width:0">${!block.length && !rem.length ? `<b>Nothing open</b> — ready for “Submit for review”.`
      : `<b>Still open before “Submit for review”</b>${block.length?`<div class="mt" data-crblock><b class="small">Must be done to submit (${block.length}):</b><ul style="margin:4px 0 0 18px">${block.map(li).join("")}</ul></div>`:""}${rem.length?`<div class="mt" data-crrem><b class="small">Reminders — don't block, but check (${rem.length}):</b><ul style="margin:4px 0 0 18px">${rem.map(li).join("")}</ul></div>`:""}`}</div></div>`));
  }
  const crEdit = can2.tick(j);
  items.forEach(i=>{
    if (i.crId){ $("#l", wrap).appendChild(crRow(j, i, crEdit)); return; }
    const r = el(`<div class="check" style="cursor:pointer;align-items:center"><span class="pill ${i.ok?"ok":i.bad?"bad":"warn"}">${i.ok?"Done":i.bad?"Not OK":"Needed"}</span><div style="flex:1"><b>${esc(cap(i.label))}</b>${i.ok?"":`<div class="hint">${esc(i.hint)}${i.safety?" Safety item — can't be skipped.":""}</div>`}</div>${i.ok?"":icon("chev","sm")}</div>`);
    if (!i.ok) r.addEventListener("click", ()=>{ S.view.jobTab = i.tab; renderMain(); });
    $("#l", wrap).appendChild(r);
  });
  return wrap;
}
/* CR1: a closing reminder row on the checklist — tick / untick, and Skip for a "Reminder only" item. */
function crRow(j, i, editable){
  const d = crDefs(j).find(x=>x.id===i.crId); if (!d) return el(`<div></div>`);
  const st = crStatus(j, d), s = crState(j, d.id) || {};
  const pill = st==="done" ? `<span class="pill ok">Done</span>` : st==="skipped" ? `<span class="pill slate">Skipped</span>` : d.mode==="required" ? `<span class="pill warn">Needed</span>` : `<span class="pill info">Reminder</span>`;
  /* CR1b W6/W7: the last earlier skip is shown under a tick; a skip from the last submit (sent back) is shown on the open row.
     CR1d W1: a row skip made before the last submit (sentBack) says "before the last submit". */
  const skipTxt = x=> `skipped by ${esc(x.by||"")}${String(x.reason||"").trim()?": "+esc(x.reason):" (no reason given)"}`;
  const lastSkip = Array.isArray(s.history) ? s.history.filter(x=>x && x.skipped===true).slice(-1)[0] : null;
  const meta = st==="done" ? `Done by ${esc(s.by||"")} · ${esc(fmtDate(s.at))}${lastSkip?` <span data-crhist>· earlier ${skipTxt(lastSkip)}</span>`:""}` : st==="skipped" ? cap(skipTxt(s))
    : crSentBackSkip(s) ? (s.atSubmit===true ? `<span data-crhist>At the last submit: ${skipTxt(s)}. The job was sent back — check it again.</span> ${esc(i.hint)}`
      : `<span data-crhist>Skipped before the last submit — the job was sent back. ${cap(skipTxt(s))}. Check it again.</span> ${esc(i.hint)}`) : esc(i.hint);
  const r = el(`<div class="check" style="align-items:center;flex-wrap:wrap" data-cr="${esc(d.id)}" data-crst="${st}">${pill}<div style="flex:1;min-width:min(200px,60%)"><b>${esc(d.text)}</b> ${d.company?`<span class="pill nodot info" data-crcompany>Company reminder</span>`:""}${d.mode==="required"?` <span class="pill nodot warn">Required</span>`:""}<div class="hint">${meta}</div></div>
    ${editable?`<button type="button" class="btn sm ${st==="done"?"":"primary"}" data-crtick>${st==="done"?"Untick":icon("check","sm")+" Tick"}</button>${d.mode!=="required" && st==="open"?`<button type="button" class="btn ghost sm" data-crskip>Skip</button>`:""}`:""}</div>`);
  const tk = $("[data-crtick]", r);
  tk?.addEventListener("click", withBusy(tk, async ()=>{
    const ok = await crSave(j, d.id, st==="done" ? "untick" : "tick");
    if (ok && st!=="done") playChime("tap");
    renderMain();
  }));
  const sk = $("[data-crskip]", r);
  sk?.addEventListener("click", withBusy(sk, async ()=>{
    const reason = await crReasonBox("Skip reminder", d.text+(d.reasonReq ? " — say why it was not done. The reason is saved on the job." : " — a reason is optional. It is saved on the job."), "Skip", d.reasonReq);
    if (reason===null) return;
    const ok = await crSave(j, d.id, "skip", reason);
    renderMain(); return ok;
  }));
  return r;
}

/* ---- timeline ---- */
/* Round 1n W3 (D6: show both times): an entry with eventAt is shown (and sorted) at the time the event happened; the time it
   was saved is added when it differs by more than a minute. */
const tlAt = f=> (f && f.eventAt && !isBadIso(f.eventAt)) ? f.eventAt : f?.at;
/* Round 1o S3: the SORT time (timeline and audit list). eventAt only when it is not later than at and not more than 30 days
   before it (a phone clock that is wrong would put the line far from where it belongs); otherwise at. Both times are
   still shown (tlAt + tlSaved). */
const TL_SKEW_MS = 30*24*3600*1000;
const tlSortAt = f=>{ if (!f) return undefined; const a = f.at, e = f.eventAt;
  if (!e || isBadIso(e)) return a;
  if (!a || isBadIso(a)) return e;
  const d = ts(a) - ts(e); return d >= 0 && d <= TL_SKEW_MS ? e : a; };
const tlGap = ms=>{ const m = Math.round(ms/60000); return m < 60 ? m+" min" : m < 48*60 ? Math.round(m/60)+" h" : Math.round(m/1440)+" days"; };
function tlSaved(f){
  if (!f || !f.eventAt || isBadIso(f.eventAt) || !f.at || isBadIso(f.at)) return "";
  const d = ts(f.at) - ts(f.eventAt);
  return d > 60000 ? ` · saved ${tlGap(d)} later` : d < -60000 ? ` · saved ${fmtDate(f.at)}` : "";
}
function timelineItem(f){
  const map = {status:["chev","info"], created:["plus","info"], edited:["pencil","slate"], sent_back:["undo","bad"], readings:["gauge","violet"], leak:["droplet","info"], hazard:["tag","bad"], note:["pencil","slate"], media:["image","violet"], material:["receipt","warn"], help:["lifebuoy","warn"], answer:["lifebuoy","ok"], reading:["gauge","violet"], equipment:["box","warn"], task:["list","slate"], moved:["calendar","info"], supervision:["shield","violet"], paused:["clock","warn"], resumed:["chev","info"], forwarded:["send","violet"], unsentlost:["x","bad"]};
  let kind = f.kind==="event" ? (f.type || (f.status?"status":"edited")) : f.kind;
  let text = f.text || "";
  if (f.kind==="event"){
    if (kind==="status") text = f.status==="completed" ? (f.note || "Approved and closed") : `Status → ${STATUS[f.status]?.label||f.status}`;
    else if (kind==="created") text = "Job created" + (f.note?` · ${f.note}`:"");
    else if (kind==="sent_back") text = "Sent back: "+(f.note||"");
    else text = f.note || cap(kind);
    if (kind==="edited" && f.addrTo!==undefined && custFullRole()) text += `: ${f.addrFrom||"(empty)"} → ${f.addrTo}`;
    /* Privacy P2: lines saved before P1 wrote both addresses in the note ("Site address changed: OLD → NEW by X"). Shown short; stored data unchanged. */
    if (kind==="edited" && !custFullRole() && /^Site address changed: /.test(String(f.note||""))) text = "Site address changed";
    if (kind==="status" && f.note && f.status!=="completed") text += ` · ${f.note}`;
    /* PZ3 (Claude's choice after review PZ2): the "Mark as lost" reason is shown to office roles only (like removed notes;
       PZ4: office = OFFICE_ROLES — owner, supervisor, dispatcher; not the accountant;
       screen-only until a real login exists). Others — also for lines saved before PZ3, whose note holds the reason — see
       who's phone and "marked as lost by the office". */
    if (kind==="unsentlost") text = OFFICE_ROLES.includes(S.role) ? (f.note || "Marked as lost")+(typeof f.reason==="string" && f.reason ? ` — reason: ${f.reason}` : "")
      : `Work on ${(typeof f.lostBy==="string" && f.lostBy) || userById(f.lostById)?.name || "a colleague"}'s phone marked as lost by the office`;
    /* D9: a line the office added by hand in place of one a device couldn't save. */
    if (f.addedByHand===true) text += ` · added by hand in place of the missing line${f.addedBy?` (by ${f.addedBy})`:""}`;
  }
  const [ic, c] = (typeof kind==="string" && Object.hasOwn(map, kind)) ? map[kind] : ["clock","slate"];
  return el(`<div class="ev" style="--c:var(--${c})"><div class="dot">${icon(ic)}</div><div>${f.job?`<span class="mono small">${esc(f.job.refNumber)}</span> · `:""}${esc(text)}</div><div class="meta">${esc(f.by||"")}${f.recordedBy && (f.recordedById||null)!==(f.byId||null) ? ` (recorded by ${esc(f.recordedBy)}'s device)` : ""} · ${esc(fmtDate(tlAt(f)))}${esc(tlSaved(f))}</div></div>`);
}
function jobTimeline(j, s){
  const f = [];
  s.events.forEach(e=>f.push(Object.assign({kind:"event"}, e)));
  s.notes.forEach(n=>f.push({kind:"note", at:n.at, by:n.by, text:n.removed ? (custFullRole() ? "Note (removed later, kept in history): "+n.text : removedNoteText(n)) : "Note: "+n.text}));
  s.media.forEach(m=>f.push({kind:"media", at:m.at, by:m.by, text:`${m.category||"Photo"} added${m.caption?" — "+m.caption:""}`}));
  s.materials.forEach(m=>f.push({kind:"material", at:m.at, by:m.by, text:`Expense: ${m.description} — ${money(lineTotal(m))}`}));
  s.help.forEach(h=>{ f.push({kind:"help", at:h.at, by:h.by, text:"Asked for help: "+h.message}); if (h.response) f.push({kind:"answer", at:h.resolvedAt||h.at, by:h.resolvedBy, text:"Answered: "+h.response}); });
  f.sort((a,b)=>tsSort(tlSortAt(a))-tsSort(tlSortAt(b)) || tsSort(a.at)-tsSort(b.at)); /* round 1o: same time → saved first comes first */
  const wrap = el(`<div class="card"><div class="card-h"><div><h3>Timeline</h3><div class="hint">Everything that happened on this job, oldest first.</div></div></div></div>`);
  /* D9: a safety line a device couldn't save for 7 days — the office can add it by hand here. */
  if (j) pendWarnsOf(j.id, s.events).forEach(n=>{
    const c = el(`<div class="callout bad mt" data-pendmiss style="flex-wrap:wrap">${icon("alert","sm")}<div style="flex:1;min-width:min(220px,70%)"><b>A safety timeline line is missing</b> — a device couldn't save it for 7 days or more.<div class="hint">${esc(String(n.pend.note||"").slice(0,200))}${n.pend.by?` · ${esc(n.pend.by)}`:""}${pendIso(n.pend.eventAt)?` · ${esc(fmtDate(n.pend.eventAt))}`:""}</div></div>${canAddByHand()?`<button type="button" class="btn sm danger solid">Add the missing line by hand</button>`:""}</div>`);
    $("button", c)?.addEventListener("click", withBusy($("button", c), async ()=>{ if (await pendAddByHand(n)) render(); }));
    wrap.appendChild(c);
  });
  if (!f.length){ wrap.insertAdjacentHTML("beforeend", `<div class="hint">Nothing recorded yet.</div>`); return wrap; }
  const tl = el(`<div class="tl"></div>`); f.forEach(x=>tl.appendChild(timelineItem(x))); wrap.appendChild(tl);
  return wrap;
}

/* ---- help request ---- */
function openHelpForm(j){
  const b = el(`<form>${modalHead("Ask a supervisor", j.refNumber)}<div class="field"><label>What do you need help with? *</label><textarea name="m" required placeholder="Describe what you see and what you've tried."></textarea></div>
    <div class="field mt" data-bar><label>Add photos, video, audio or files (optional)</label></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">${icon("send","sm")} Send</button></div></form>`);
  const bar = addBar({textarea:b.m}); $("[data-bar]", b).appendChild(bar.node);
  showModal(b);
  autoDraft(b, {jobId:j.id, name:"help", noConflict:true});
  onSubmit(b, async ()=>{
    const message = b.m.value.trim(); if (!message){ fieldErr(b.m, "Describe what you need help with."); return; }
    if (!(await freshJob(j, OPEN_STATUSES))){ closeOverlay(); return; }
    if (!jobGate(j, x=> !isClosed(x) && isField() && x.technicianId===S.userId)) return;
    const up = await saveAttachments(bar.pending());
    if (up.failed){ toast(`${up.failed} file(s) couldn't be uploaded. Nothing was sent — your request is still here.`, "bad"); return; }
    const rec = {message, by:me()?.name||"", byId:S.userId, at:now(), status:"open"};
    if (up.saved.length) rec.attachments = up.saved;
    const cr = await createOnce(b, "help", "hp", "jobs/"+j.id+"/help", rec, false, false, {what:"a new help request", btn:"“Send”", keys:["message","attachments"]}); if (!cr.ok) return;
    const stored = cr.existed && cr.data ? cr.data : rec;
    const id = cr.id; if (!sub(j.id).help.some(x=>x.id===id)) sub(j.id).help.unshift(Object.assign({id}, stored));
    /* W1: the supervisor is told what is actually stored. */
    await notify(`${stored.by||rec.by} needs help on ${j.refNumber}: ${stored.message}`, {toRole:"supervisor", jobId:j.id});
    if (cr.diff?.length) return; /* newer changes stay in the form; Send adds them as a new request */
    draftDone(b); closeOverlay(); if (!cr.existed) toast("Sent to your supervisor."); render();
  });
}
