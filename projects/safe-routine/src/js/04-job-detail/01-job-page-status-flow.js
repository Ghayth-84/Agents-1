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
  /* Access log: only here, after the lock cards above (they never log). Office: "full"; technician / G3: inside the visit window only. */
  axJob(j, cv);
  const closed = isClosed(j);
  const wrap = el(`<div class="jobwrap"></div>`);
  const idx = STATUSES.indexOf(j.status);
  /* Compact header (round 14): the Overview tab must fit one phone screen. The address is the Navigate button. */
  const head = el(`<div class="card jobhead">
    <div class="row between top">
      <div style="min-width:0">
        <h1 class="jhname">${esc(cv.name||"No customer")}</h1>
        <div class="jhsub row wrap">${jobPill(j)}${["high","emergency"].includes(j.priority)?prioPill(j.priority):""}${isLate(j)?`<span class="pill bad">Late</span>`:""}${j.canceled?`<span class="pill bad">Canceled</span>`:""}<span>${esc(fmtDate(j.scheduledAt))} · ${esc(cap(j.jobType))}</span></div>
        ${projJobHeadHtml(j)}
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
  /* Projects P5 (OQ9): the "Project: name" chip opens the project page (only rendered as a button for people who may see it). */
  $("[data-projchip][data-open]", head)?.addEventListener("click", ()=>openProject(j.projectId));
  const ha = $("#headActions", head);
  if (can.editJob(j) && !closed){ const b = el(`<button class="btn sm" aria-label="Edit job" title="Edit job">${icon("pencil","sm")}<span class="edl"> Edit</span></button>`); b.addEventListener("click", ()=>openJobForm(j)); ha.appendChild(b); }
  /* Projects P4: move the job into / out of / between projects (office only, same gate as the save — 12c-project-actions.js). */
  if (pjMvShow(j)){ const b = el(`<button class="btn sm" data-pjmovejob data-online aria-label="Project…" title="Move into / out of a project">${icon("clipboard","sm")}<span class="edl"> Project…</span></button>`); b.addEventListener("click", ()=>jobMoveForm(j)); ha.appendChild(b); }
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
    bar.appendChild(el(`<span class="pill teal">Waiting for review</span>`));
    /* An owner / supervisor who may not approve or send back this gas job is told why (notes stay open: can.note). */
    if (["owner","supervisor"].includes(S.role) && jobInScope(j) && !sendBackLicOk(me(), j)) bar.appendChild(el(`<span class="hint" data-apprnolic>${esc(sendBackLicMsg(me()))}</span>`));
  }
  if (canResume(j)){ const b = el(`<button class="btn primary lg" data-resume data-online>${icon("chev")} Resume</button>`); b.addEventListener("click", withBusy(b, ()=>resumeJob(j))); bar.appendChild(b); }
  if (!closed && isField() && !isSolo() && j.technicianId===S.userId){ const h = el(`<button class="btn lg helpbtn" aria-label="Ask Team Leader" title="Ask Team Leader">${icon("lifebuoy")}<span>Ask Team Leader</span></button>`); h.addEventListener("click", ()=>openHelpForm(j)); bar.appendChild(h); }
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
    wrap.appendChild(el(`<div class="actionbar mt pzbar" data-pzresnolic><span class="hint">${hasLic(me(), SAFETY_LIC) && !tssaOk(me()) ? esc(TSSA_MSG) : "Resume needs G2 or higher (company rule: a G3 or unlicensed person decides nothing on a gas job) — a licensed owner, Team Leader or the job's named supervisor resumes it, or reassign the job."}</span></div>`));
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
  const help = el(`<div class="card"><div class="card-h"><h3>Team Leader help</h3></div><div class="stack tight" id="hl"></div></div>`);
  if (!s.help.length) $("#hl", help).innerHTML = `<div class="hint">No help requested on this job.</div>`;
  s.help.forEach(h=>{
    const n = el(`<div class="note"><div class="meta">${esc(h.by)} asked · ${esc(ago(h.at))}</div>${esc(h.message)}<div data-att></div>${h.response?`<div class="callout ok" style="margin-top:8px">${icon("lifebuoy","sm")}<div><b>${esc(h.resolvedBy||"Team Leader")}:</b> ${esc(h.response)}</div></div>`:`<div class="mt"><span class="pill warn">Waiting for an answer</span></div>`}</div>`);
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
    if (next==="completion_review"){ playChime("success"); celebrate(); toast("Submitted for review."); }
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
const SELF_APPROVE_MSG = "Only a G2 or G1 can approve a gas job they worked on. Another G2 or G1 (owner, Team Leader or the job's named supervisor) must approve.";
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
      else if (!["owner","supervisor"].includes(approver.role) && !namedSupApprover(approver, j)){ toast(gasRules(j) ? "Only an owner, a Team Leader or the job's named G2/G1 supervisor can approve a gas job." : "Only an owner, a Team Leader or the job's named supervisor can approve a job.", "bad"); render(); return null; }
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
    if (!roleGate(["owner","supervisor"].includes(me()?.role) || supOnJob(j) || (!gasRules(j) && namedSupApprover(me(), j)), gasRules(j) ? "Only an owner, a Team Leader or the job's named G2/G1 supervisor can send a gas job back." : "Only an owner, a Team Leader or the job's named supervisor can send a job back.")) return;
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

