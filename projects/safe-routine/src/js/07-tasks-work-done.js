/* ------------------------------ TO-DO (job tasks) + WORK DONE + JOB CANCELED ------------------------------
   job.tasks = [{id, text, source:"office"|"tech"|"log", done, doneBy, doneAt, skipped, reason, skippedBy, skippedAt,
                 addedBy, addedById, at, removed, removedBy, removedAt, history:[…]}]
   - Office (owner / dispatcher / supervisor) adds tasks, from templates or by hand.
   - Technicians add their own tasks only if the company allows it (Settings → Modules).
   - "Work done" log: the assigned technician (and owner / supervisor) records anything done on site.
   - Nothing is truly deleted: a removed task or an untick is kept in the task's history (shown grey).
   - Changes only while the job is open and not in review (same as readings). Every save re-reads the job first. */
const TASK_TEMPLATES = {
  "Furnace tune-up":["Inspect / replace filter","Inspect burners and flame","Clean flame sensor","Check inlet and manifold gas pressure","Combustion test (CO air-free, O₂)","Check temperature rise","Test safety controls (limits, roll-out, pressure switch)","Inspect venting and combustion air","Check condensate drain and trap","Check thermostat operation"],
  "A/C or heat pump maintenance":["Clean / inspect outdoor coil","Check refrigerant pressures, superheat and subcooling","Check capacitor and contactor","Check line-set insulation","Check condensate drain","Measure supply and return air temperature","Check thermostat operation"],
  "New installation":["Confirm location and clearances","Gas piping and leak test","Venting installed per manufacturer's instructions","Electrical connections and bonding","Commission and record all readings","Photo of rating plate and finished install","Explain operation to the occupant","Clean up the work area"],
  "Repair / no heat":["Confirm the complaint","Diagnose and record the cause","Repair or replace the failed part","Test full operating cycle","Record readings after repair"],
  "Safety inspection":["Visual inspection of appliance and piping","Venting and combustion air","Combustion test","CO alarm present and working","Record any unacceptable condition"],
};
const TASK_MAX = 160;
function parseTasks(text, source){
  return String(text||"").split(/\n+/).map(x=>x.replace(/^[-•*\d.)\s]+/,"").trim().slice(0, TASK_MAX)).filter(Boolean)
    .map(t=>({id:uid("t"), text:t, source:source||"office", done:false, addedBy:me()?.name||ROLE_LABELS[S.role], addedById:S.userId||null, at:now()}));
}
const techCanAddTasks = ()=> S.config.modules.techTasks!==false;
const allTasks = j=> objList(j.tasks);
const todoTasks = j=> allTasks(j).filter(t=>t.source!=="log" && !t.removed);
const workLog = j=> allTasks(j).filter(t=>t.source==="log" && !t.removed);
function openTasks(j){ return todoTasks(j).filter(t=>!t.done && !t.skipped); }
const tasksOpenStatus = j=> EDITABLE_READING_STATUSES.includes(j.status);
const isMyJob = j=> isField() && j.technicianId===S.userId;
const can2 = {
  tick: j=> tasksOpenStatus(j) && can.fieldWork(j),
  addTask: j=> tasksOpenStatus(j) && (can.editJob(j) || (isMyJob(j) && techCanAddTasks())),
  removeTask: (j, t)=> tasksOpenStatus(j) && !t.done && (can.editJob(j) || (isMyJob(j) && t.source==="tech" && t.addedById===S.userId)),
  log: j=> tasksOpenStatus(j) && can.fieldWork(j),
  cancel: j=> tasksOpenStatus(j) && isMyJob(j) && !j.canceled && fieldOk(me(), j),
};
/* Re-read the job, check permission, change the task list, save it, log it. fn(tasks) changes the copy; false = stop. */
async function updateTasks(j, pred, fn, note){
  if (!(await freshJob(j, EDITABLE_READING_STATUSES))) return false;
  if (!jobGate(j, pred)) return false;
  const tasks = allTasks(j).map(t=>Object.assign({}, t));
  if (fn(tasks)===false) return false;
  if (!(await writeDoc("jobs/"+j.id, {tasks}, true))) return false;
  j.tasks = tasks;
  if (note) await logEvent(j.id, "task", {note});
  return true;
}
const taskHistEntry = (t, what)=> ({what, done:!!t.done, doneBy:t.doneBy||"", doneAt:t.doneAt||null, skipped:!!t.skipped, reason:t.reason||"", by:me()?.name||"", at:now()});
function taskRow(j, t, editable){
  const meta = t.done ? `Done by ${esc(t.doneBy||"")} · ${esc(fmtDate(t.doneAt))}` : t.skipped ? `Skipped by ${esc(t.skippedBy||"")}: ${esc(t.reason||"")}` : t.source==="tech" ? `Added by ${esc(t.addedBy||"technician")}` : "";
  const row = el(`<div class="trow ${t.done?"done":""} ${t.skipped?"skipped":""}">
    <button type="button" class="tick" ${editable && !t.skipped?"":"disabled"} aria-label="${t.done?"Mark not done":"Mark done"}">${t.done?icon("check","sm"):""}</button>
    <div class="ttx"><div>${esc(t.text)}</div><div class="tmeta">${meta}</div></div>
    ${editable && !t.done && !t.skipped?`<button type="button" class="btn ghost sm skip">Skip</button>`:""}
    ${can2.removeTask(j, t)?`<button type="button" class="btn ghost sm del" aria-label="Remove task" title="Remove (kept in history)">${icon("x","sm")}</button>`:""}</div>`);
  const tk = $(".tick", row);
  tk.addEventListener("click", withBusy(tk, async ()=>{
    let label = "";
    const ok = await updateTasks(j, can2.tick, tasks=>{
      const x = tasks.find(y=>y.id===t.id); if (!x || x.removed || x.skipped){ toast("This task was changed on another device.", "bad"); return false; }
      if (x.done){ x.history = objList(x.history).concat([taskHistEntry(x, "unticked")]); Object.assign(x, {done:false, doneBy:null, doneById:null, doneAt:null}); label = "Unticked: "; }
      else { Object.assign(x, {done:true, doneBy:me()?.name||"", doneById:S.userId, doneAt:now()}); label = "Done: "; }
    }, null);
    if (!ok){ renderMain(); return; }
    await logEvent(j.id, "task", {note:label+t.text});
    if (label==="Done: ") playChime("tap");
    renderMain();
  }));
  $(".skip", row)?.addEventListener("click", ()=>{
    const b = el(`<form>${modalHead("Skip task", t.text)}<div class="field"><label>Why is it skipped? *</label><input name="r" maxlength="200" placeholder="e.g. Customer declined, part not on site"></div><div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Skip task</button></div></form>`);
    showModal(b);
    autoDraft(b, {jobId:j.id, name:"taskSkip:"+t.id, noConflict:true});
    onSubmit(b, async ()=>{
      const reason = b.r.value.trim(); if (!reason){ fieldErr(b.r, "Give a reason for skipping."); return; }
      const ok = await updateTasks(j, can2.tick, tasks=>{
        const x = tasks.find(y=>y.id===t.id); if (!x || x.removed || x.done || x.skipped){ toast("This task was changed on another device.", "bad"); return false; }
        Object.assign(x, {skipped:true, reason, skippedBy:me()?.name||"", skippedById:S.userId, skippedAt:now()});
      }, "Skipped: "+t.text+" — "+reason);
      if (ok){ draftDone(b); closeOverlay(); toast("Task skipped."); }
      renderMain();
    });
  });
  const del = $(".del", row);
  del?.addEventListener("click", withBusy(del, async ()=>{
    if (!(await confirmBox("Remove this task?", "It is hidden from the list, but kept in the history with your name and the time.", "Remove", true))) return;
    const ok = await updateTasks(j, x=>can2.removeTask(x, t), tasks=>{
      const x = tasks.find(y=>y.id===t.id); if (!x || x.removed || x.done){ toast("This task was changed on another device.", "bad"); return false; }
      Object.assign(x, {removed:true, removedBy:me()?.name||"", removedById:S.userId, removedAt:now()});
    }, "Removed task (kept in history): "+t.text);
    if (ok) toast("Task removed. It stays in the history.");
    renderMain();
  }));
  return row;
}
function taskHistoryEl(j){
  const w = el(`<div class="stack tight"></div>`);
  allTasks(j).forEach(t=>{
    if (t.removed) w.appendChild(el(`<div class="note old struck"><div class="meta">${esc(t.addedBy||"")} · ${esc(fmtDate(t.at))} · removed by ${esc(t.removedBy||"?")} ${esc(fmtDate(t.removedAt))}</div>${esc(t.text)}</div>`));
    objList(t.history).forEach(h=> w.appendChild(el(`<div class="note old"><div class="meta">${esc(h.what||"changed")} by ${esc(h.by||"?")} · ${esc(fmtDate(h.at))}</div>${esc(t.text)}${h.done?` — was done by ${esc(h.doneBy||"?")} ${esc(fmtDate(h.doneAt))}`:""}</div>`)));
  });
  return w.children.length ? w : null;
}
const taskHistCount = j=> allTasks(j).reduce((n,t)=> n+(t.removed?1:0)+objList(t.history).length, 0);
function tasksCard(j, compact){
  const todo = todoTasks(j), log = workLog(j);
  const done = todo.filter(t=>t.done||t.skipped).length;
  const editable = can2.tick(j), isTech = isMyJob(j), canAdd = can2.addTask(j);
  const card = el(`<div class="card todo"><div class="card-h"><div><h3>${icon("list","sm")} To-do</h3>
      <div class="hint">${todo.length?`${done} of ${todo.length} done`:"No tasks were added for this job."}</div></div>
      ${todo.length?`<div class="ring" style="--p:${Math.round(done/todo.length*100)};width:46px;height:46px"><span style="width:34px;height:34px;font-size:11px">${done}/${todo.length}</span></div>`:""}</div>
    <div class="tlist"></div><div class="tadd"></div><div class="tlog"></div><div class="thist"></div></div>`);
  const list = $(".tlist", card);
  if (j.canceled && !ocxIsOffice(j)) list.appendChild(cancelInfoEl(j));
  if (!todo.length) list.appendChild(el(`<div class="tempty">${can.editJob(j)?"Add tasks below or pick a template.":isTech&&techCanAddTasks()?"Nothing from the office. Add your own tasks below, or record what you did under “Work done”.":"Nothing from the office. Record what you did under “Work done”."}</div>`));
  /* Owner rule R39c: a started gas job — the cancel button is replaced by the reason for someone below G2 (or without a number). */
  /* Review R39c S-b: only the cancel button is replaced by the reason — "Add work details" stays. */
  const cxNo = can2.cancel(j) && !cancelLicOk(j);
  if (cxNo) list.appendChild(el(`<div class="hint" data-cancelg2 style="margin-bottom:6px">${icon("lock","sm")} ${esc(CANCEL_G2_MSG)}</div>`));
  if (!todo.length && can2.cancel(j)){
    const two = el(`<div class="twobtn"><button type="button" class="btn primary" id="adw">${icon("pencil","sm")} Add work details</button>${cxNo?"":`<button type="button" class="btn danger" id="jcx">${icon("x","sm")} Job canceled</button>`}</div>`);
    $("#adw", two).addEventListener("click", ()=>{ const i = $(".worklog input", card); if (i){ i.scrollIntoView({block:"center"}); i.focus({preventScroll:true}); } });
    $("#jcx", two)?.addEventListener("click", ()=>cancelJobForm(j));
    list.appendChild(two);
  } else if (can2.cancel(j) && !cxNo){
    /* With a to-do list too: canceling / leaving the job is always possible (owner decision round 14b). */
    const one = el(`<div class="row" style="justify-content:flex-end;margin-bottom:6px"><button type="button" class="btn danger sm" id="jcx">${icon("x","sm")} Job canceled / leave the job</button></div>`);
    $("#jcx", one).addEventListener("click", ()=>cancelJobForm(j));
    list.appendChild(one);
  }
  todo.forEach(t=> list.appendChild(taskRow(j, t, editable)));
  if (canAdd){
    const add = el(`<div class="taddrow"><input class="in" placeholder="Add a task…" maxlength="${TASK_MAX}" aria-label="New task">${can.editJob(j)?`<select class="in tpl" aria-label="Add a template"><option value="">Template…</option>${Object.keys(TASK_TEMPLATES).map(k=>`<option value="${esc(k)}">${esc(k)}</option>`).join("")}</select>`:""}<button type="button" class="btn primary sm">${icon("plus","sm")} Add</button></div>`);
    const inp = $("input", add), ab = $("button", add);
    ab.addEventListener("click", withBusy(ab, async ()=>{
      const v = inp.value.trim(); if (!v){ fieldErr(inp, "Type the task first."); return; }
      const fresh = parseTasks(v, can.editJob(j) ? "office" : "tech");
      if (!(await updateTasks(j, can2.addTask, tasks=>{ tasks.push(...fresh); }, "Task added: "+v))){ renderMain(); return; }
      if (can.editJob(j) && j.technicianId && j.technicianId!==S.userId) await notify(`New task on ${j.refNumber}: ${v}`, {toUser:j.technicianId, jobId:j.id});
      toast("Task added."); renderMain();
    }));
    inp.addEventListener("keydown", e=>{ if (e.key==="Enter"){ e.preventDefault(); ab.click(); } });
    const tpl = $(".tpl", add);
    tpl?.addEventListener("change", withBusy(tpl, async ()=>{
      const k = tpl.value; if (!k || !Object.hasOwn(TASK_TEMPLATES, k)) return;
      let n = 0;
      const ok = await updateTasks(j, x=>can2.addTask(x) && can.editJob(x), tasks=>{
        const have = new Set(tasks.filter(t=>!t.removed && t.source!=="log").map(t=>t.text));
        const fresh = TASK_TEMPLATES[k].filter(x=>!have.has(x)).map(x=>({id:uid("t"), text:x, source:"office", done:false, addedBy:me()?.name||"", addedById:S.userId, at:now()}));
        n = fresh.length; if (!n){ toast("Those tasks are already on the list."); return false; }
        tasks.push(...fresh);
      }, `Template added: ${k}`);
      if (ok){ if (j.technicianId && j.technicianId!==S.userId) await notify(`${n} tasks added to ${j.refNumber} (${k}).`, {toUser:j.technicianId, jobId:j.id}); toast(`${n} tasks added.`); }
      renderMain();
    }));
    $(".tadd", card).appendChild(add);
  } else if (isTech && tasksOpenStatus(j) && !techCanAddTasks()){
    $(".tadd", card).appendChild(el(`<div class="hint" style="margin-top:8px">${icon("lock","sm")} Your company adds the tasks for each job.</div>`));
  } else if (!tasksOpenStatus(j) && !isClosed(j)){
    $(".tadd", card).appendChild(el(`<div class="hint" style="margin-top:8px">${icon("lock","sm")} The to-do list is locked while the job is in review.</div>`));
  }
  /* Work done log */
  if (!compact || log.length || (isTech && !todo.length)){
    const lg = el(`<div class="worklog"><h4>Work done</h4><div class="stack tight"></div></div>`);
    if (!log.length) $(".stack", lg).appendChild(el(`<div class="hint">Nothing recorded yet.</div>`));
    log.forEach(t=> $(".stack", lg).appendChild(el(`<div class="trow done"><span class="tick on">${icon("check","sm")}</span><div class="ttx"><div>${esc(t.text)}</div><div class="tmeta">${esc(t.doneBy||t.addedBy||"")} · ${esc(fmtDate(t.doneAt||t.at))}</div></div></div>`)));
    if (can2.log(j)){
      const r = el(`<div class="taddrow"><input class="in" placeholder="What did you do? e.g. Replaced igniter" maxlength="${TASK_MAX}" aria-label="Work done"><button type="button" class="btn sm">${icon("check","sm")} Record</button></div>`);
      const inp = $("input", r), rb = $("button", r);
      rb.addEventListener("click", withBusy(rb, async ()=>{
        const v = inp.value.trim().slice(0, TASK_MAX); if (!v){ fieldErr(inp, "Type what you did first."); return; }
        const item = {id:uid("t"), text:v, source:"log", done:true, doneBy:me()?.name||"", doneById:S.userId, doneAt:now(), addedBy:me()?.name||"", addedById:S.userId, at:now()};
        if (!(await updateTasks(j, can2.log, tasks=>{ tasks.push(item); }, "Work done: "+v))){ renderMain(); return; }
        playChime("tap"); toast("Recorded."); renderMain();
      }));
      inp.addEventListener("keydown", e=>{ if (e.key==="Enter"){ e.preventDefault(); rb.click(); } });
      lg.appendChild(r);
    }
    $(".tlog", card).appendChild(lg);
  }
  const hc = taskHistCount(j); if (hc && !compact) $(".thist", card).appendChild(historyToggle(()=>taskHistoryEl(j), hc));
  return card;
}
function jobTasks(j){ return tasksCard(j, false); }
/* Job canceled on site / leaving the job: the assigned technician records why and what state the appliance was left in.
   Company job → goes to review (supervisor or owner approves). Solo → "Finish & close" (self-approved). The closing
   checklist's safety blocks still apply. Owner decisions (round 14b):
   - "Did not touch the appliance": the technician confirms "I did not work on or change the appliance" (only possible when
     no work is recorded — see noWorkRecorded). It replaces "left in safe operating condition".
   - "Worked on it partly": what was done + the state it was left in: left safe and working (the normal "left safe" item
     applies) / left OFF (the technician's statement "I left the appliance OFF and not operating") / left unsafe (an open red
     tag on this job's appliance must be recorded — the red tag page opens; red tag rules apply).
   - "Other": a written reason; with no work recorded, also the "did not work on or change the appliance" statement.
   Round 14d: the statements can only be made by a person who was on site — the person who recorded the cancel or someone
   with field work on this job (see onSiteOnJob; also while the job is in review). A newly assigned technician with no
   field events, a supervisor or an owner can't make them.
   Details are required in every case. Everything is saved with who/when; a later change keeps the earlier version (history). */
const CANCEL_REASONS = ["Customer not home","Customer canceled on site","No access to the equipment","Wrong address or job details","Unsafe to work","Leave the job / other situation","Other"];
const LEAVE_KINDS = {none:"Did not touch the appliance", partial:"Worked on it partly", other:"Other"};
const LEAVE_STATES = {safe:"Left safe and working", off:"Left OFF (not operating)", unsafe:"Left unsafe"};
/* "Left unsafe": an OPEN red tag on this job's appliance — raised on this job, or on the same appliance at or after the time
   "left unsafe" was recorded. Removed tags, "no red tag needed" and tags on another appliance don't count. */
function unsafeTagOk(j){
  const c = j.canceled||{}, t0 = ts((c.leave||{}).at || c.at);
  return S.hazards.some(h=> tagOpen(h) && (!j.equipmentId || !h.equipmentId || h.equipmentId===j.equipmentId)
    && (h.jobId===j.id || (!!j.equipmentId && h.equipmentId===j.equipmentId && ts(hazardAt(h)) >= t0)));
}
/* The on-site statements on a cancel record (no work / left OFF) — owner decision round 14d: only a person who was on site:
   the person who recorded the cancel, or someone with a field event on this job (their own En route / Arrived / Working
   step, readings, a leak test, a red tag, a note, a photo / file or a "Work done" entry). Being assigned is not enough.
   Uses the loaded job records — call freshWork() first before saving. */
const ONSITE_STATUSES = new Set(["en_route","arrived","working"]);
/* Round 16 (A-1, R29): only field evidence by a FIELD person counts — a technician or Solo with G3+, or a supervisor / owner
   (G3+) only while they are the job's assigned technician. Notes flagged as supervision contacts never count; office people's
   notes and status steps never count. A status step counts only when it was made by the job's assigned technician at the time
   (saved with techId from round 16; for a technician or Solo an older step counts, as only the assigned one could make it). */
function onSiteOnJob(j, userId){
  if (!userId) return false;
  const u = userById(userId);
  if (!u || u.active===false || !fieldOk(u, j)) return false;
  const fieldRole = fieldRoles.includes(u.role);
  if (!fieldRole && j.technicianId!==userId) return false;
  const s = sub(j.id), mine = x=> !!x && x.byId===userId;
  const statusOk = e=> e.type==="status" && ONSITE_STATUSES.has(e.status) && !/^Undone/.test(String(e.note||"")) && (e.techId ? e.techId===userId : fieldRole);
  if ((s.events||[]).some(e=> mine(e) && (FIELD_EVENTS.has(e.type) || statusOk(e)))) return true;
  if (fieldRole && ["notes","media"].some(k=>objList(s[k]).some(x=> mine(x) && !x.supervision))) return true;
  return workLog(j).some(t=> t.addedById===userId || t.doneById===userId);
}
/* R32 (round 17): on a gas job the statements are safety statements — G2 or higher only. The job's named G2/G1 supervisor
   (who is responsible for the G3's work) may confirm them too. */
const stmtLicOk = j=> !gasLicRules(j) || safetyLicOk(me());
/* R39f (owner answer after review R39e): a record made by an answerer who was NOT on site (c.asReported) is not signed by that
   person — only the technician who reported it (the one on the job), someone with field work on it, or the named supervisor. */
const canStateCancel = (j, c)=> !!S.userId && stmtLicOk(j) && ((!!c && S.userId===c.byId && !c.asReported) || (!!c && !!c.asReported && c.asReported.techId===S.userId && j.technicianId===S.userId) || onSiteOnJob(j, S.userId) || supOnJob(j));
/* R39f (owner answer after review R39e): the technician's own answer "I already worked on it" to an office cancel (the open
   request's worked, or the latest "tech_worked" in ocxHist). Then only "Worked on it partly" + the site state can be recorded. */
function techWorkedOf(j){
  const q = j && j.cancelReq && typeof j.cancelReq==="object" ? j.cancelReq : null;
  if (q && q.worked && typeof q.worked==="object") return {by:q.worked.by||"", byId:q.worked.byId||null, at:q.worked.at||null, what:String(q.worked.what||"")};
  const h = objList(j && j.ocxHist).filter(x=> x && x.state==="tech_worked").slice(-1)[0], a = (h && h.answer)||{};
  return h ? {by:a.by||"", byId:a.byId||null, at:a.at||null, what:String(a.reason||"")} : null;
}
const TECH_WORKED_MSG = "The technician answered the office “I already worked on it” — “Did not touch the appliance” and “Other” can't be chosen now: choose “Worked on it partly” and the state the appliance was left in";
const STMT_STATUSES = EDITABLE_READING_STATUSES.concat("completion_review");
/* Who may change the cancel record later (like correcting paper): the person who recorded it, a supervisor or an owner. */
/* PZ4 (review PZ3 W3; Claude's choice: every job): a record that says "Left unsafe" can't be changed by someone below G2 —
   "Change details" is not offered then (cancelUnsafeLocked: the reason is shown instead). */
const cancelUnsafeLocked = j=>{ const lv = ((j && j.canceled)||{}).leave||{}; return lv.state==="unsafe" && !safetyLicOk(me()); };
const canEditCancel0 = j=> !!j.canceled && !ocxIsOffice(j) && !isClosed(j) && (j.canceled.byId===S.userId || ["owner","supervisor"].includes(S.role));
const cancelPartialLocked = j=>{ const lv = ((j && j.canceled)||{}).leave||{}; return lv.kind==="partial" && !cancelPartialOk(j); }; /* R39c W1 / S-e */
const canEditCancel = j=> canEditCancel0(j) && !cancelUnsafeLocked(j) && !cancelPartialLocked(j);
/* Round 2b W3: a cancel notice is level 2 when the record itself says unsafe (reason "Unsafe to work" or "Left unsafe") —
   from the chosen fields, never from typed text. */
const cancelLevel = c=> c && (c.reason==="Unsafe to work" || (c.leave||{}).state==="unsafe") ? "safety" : "none";
function cancelSummary(c){
  const lv = c.leave||{};
  return [c.reason, lv.kind ? LEAVE_KINDS[lv.kind]||lv.kind : "", lv.state ? LEAVE_STATES[lv.state]||lv.state : ""].filter(Boolean).join(" · ");
}
/* The cancel record as shown on the To-do tab and the closing checklist (so the supervisor sees it clearly). */
function cancelInfoEl(j){
  const c = j.canceled, lv = c.leave||{}, nw = c.noWork;
  const hist = objList(c.history);
  const x = el(`<div class="callout bad" style="margin-bottom:6px">${icon("x","sm")}<div style="min-width:0;flex:1"><b>Job canceled / left</b> — ${esc(cancelSummary(c))}
    ${c.details?`<div style="white-space:pre-wrap">${esc(c.details)}</div>`:""}
    ${lv.kind==="partial"?`<div><b>What was done:</b> ${esc(lv.did||"")}</div>`:""}${lv.kind==="partial" || lv.state?`<div><b>Appliance:</b> ${esc(LEAVE_STATES[lv.state]||"not recorded")}${lv.state==="unsafe" && gasRules(j)?(unsafeTagOk(j)?" — open red tag recorded":" — <b>open red tag not recorded yet</b>"):""}</div>`:""}
    ${lv.kind==="other"?`<div><b>Reason:</b> ${esc(lv.other||"")}</div>`:""}
    ${c.techSaid?`<div data-ctechsaid><b>The technician's answer to the office:</b> “I already worked on it” — ${esc(c.techSaid.what||"")} (${esc(c.techSaid.by||"")} · ${esc(fmtDate(c.techSaid.at))})</div>`:""}
    ${c.asReported?`<div data-casrep><b>Site state as reported by ${esc(c.asReported.tech||"the technician")} (by phone)</b> — recorded by ${esc(c.asReported.by||c.by||"")}, who was not on site.</div>`:""}
    <div data-catt></div>
    <div class="tiny faint">${esc(c.by||"")} · ${esc(fmtDate(c.at))}${c.status?` · was ${esc(STATUS[c.status]?.label||c.status)}`:""}${c.editedAt?` · changed by ${esc(c.editedBy||"")} ${esc(fmtDate(c.editedAt))}`:""}</div>
    ${c.leftOff?`<div class="tiny">Confirmed: I left the appliance OFF and not operating — ${esc(c.leftOff.by||"")} · ${esc(fmtDate(c.leftOff.at))}</div>`:""}
    ${nw?`<div class="tiny">Confirmed: did not work on or change the appliance — ${esc(nw.by||"")} · ${esc(fmtDate(nw.at))}${noWorkRecorded(j)?"":" (work was recorded later, so “left in safe operating condition” applies)"}</div>`:""}
    ${hist.length?`<details class="tiny mt"><summary>Earlier versions (${hist.length})</summary>${hist.slice().reverse().map(h=>`<div class="note old"><div class="meta">${esc(h.by||"")} · ${esc(fmtDate(h.at))} · replaced by ${esc(h.replacedBy||"")} ${esc(fmtDate(h.replacedAt))}</div>${esc(cancelSummary(h))}${h.details?` — ${esc(h.details)}`:""}${h.leave?.did?` · done: ${esc(h.leave.did)}`:""}${h.leave?.other?` · ${esc(h.leave.other)}`:""}</div>`).join("")}</details>`:""}
    <div class="actionbar" data-cact style="margin-top:6px"></div></div></div>`);
  { const al = attListEl(lv.attachments); if (al) $("[data-catt]", x).appendChild(al); }
  const act = $("[data-cact]", x);
  if (canEditCancel(j)){ const e = el(`<button type="button" class="btn sm">${icon("pencil","sm")} Change details</button>`); e.addEventListener("click", ()=>cancelJobForm(j, true)); act.appendChild(e); }
  else if (canEditCancel0(j) && cancelUnsafeLocked(j)) act.appendChild(el(`<div class="hint" data-cunsafelock>Change details: ${esc(PZ_G2_MSG)} — this record says “Left unsafe”; only a G2 or G1 can change it.</div>`));
  else if (canEditCancel0(j) && cancelPartialLocked(j)) act.appendChild(el(`<div class="hint" data-cpartlock>Change details: ${esc(CANCEL_PARTIAL_MSG)}.</div>`));
  if (gasRules(j) && lv.state==="unsafe" && !unsafeTagOk(j) && (can.redTag() || g3Reporter(j))){ const r = el(`<button type="button" class="btn sm danger solid">${icon("tag","sm")} ${can.redTag()?"Record the red tag":"Report hazard to my supervisor"}</button>`); r.addEventListener("click", ()=>hazardForm(j)); act.appendChild(r); }
  /* The on-site statements (round 14d): only the person who recorded the cancel or someone with field work on the job, while
     the job is open or in review. Each save re-reads the job, the person, red tags and the job records; it is logged. */
  const stmt = (key, label, why)=>{
    const nb = el(`<button type="button" class="btn sm">${icon("check","sm")} ${esc(label)}</button>`);
    nb.addEventListener("click", withBusy(nb, ()=> once("status:"+j.id, async ()=>{
      if (!(await confirmBox("Confirm", label+" on this job. This is saved with your name and the time.", "Confirm"))) return;
      if (!(await freshJob(j, STMT_STATUSES))) return;
      /* A-1: an explicit field check too — the assigned technician (G3+) or the person who recorded the cancel. */
      if (!jobGate(j, x=> !!x.canceled && !x.canceled[key] && fieldOk(me(), x) && stmtLicOk(x) && (x.technicianId===S.userId || (x.canceled.byId===S.userId && !x.canceled.asReported) || supOnJob(x)))) return;
      if (!(await freshWork(j))) return;
      /* Re-checked on the fresh job and fresh job records (round 14d). */
      if (!canStateCancel(j, j.canceled)){ toast(stmtWho(j)+" Nothing was saved.", "bad"); renderMain(); return; }
      const no = why(j); if (no){ toast(no, "bad"); renderMain(); return; }
      const c2 = Object.assign({}, j.canceled, {[key]:{by:me()?.name||"", byId:S.userId, at:now()}});
      if (!(await writeDoc("jobs/"+j.id, {canceled:c2}, true))) return;
      j.canceled = c2;
      if (gasRules(j)) await markGasRecords(j, "Confirmed, but the job's gas-records mark couldn't be saved. The statement itself is saved.");
      await logEvent(j.id, "edited", {note:"Confirmed: “"+label+"” (job canceled)"});
      if (j.status==="completion_review") await notify(`${me()?.name||"The technician"} confirmed “${label}” on ${j.refNumber}.`, {toRole:"managers", jobId:j.id});
      toast("Confirmed."); renderMain();
    })));
    act.appendChild(nb);
  };
  const mayStmt = canStateCancel(j, c) && STMT_STATUSES.includes(j.status);
  if (mayStmt && !nw && lv.kind!=="partial" && noWorkRecorded(j)) stmt("noWork", "I did not work on or change the appliance", x=>{
    const l = x.canceled.leave||{};
    return l.kind==="partial" ? "The cancel record now says “Worked on it partly” — nothing was saved." : !noWorkRecorded(x) ? WORK_MSG+" — “left in safe operating condition” applies instead. Nothing was saved." : "";
  });
  if (mayStmt && !c.leftOff && lv.state==="off") stmt("leftOff", "I left the appliance OFF and not operating", x=>{
    const l = x.canceled.leave||{};
    return l.state==="off" ? "" : "The cancel record no longer says “Left OFF” — nothing was saved.";
  });
  /* W-9: a statement is still needed but this person can't give it — say who must (on a G3 gas job: name a G2/G1). */
  if (!mayStmt && !isClosed(j) && ((!nw && lv.kind!=="partial" && noWorkRecorded(j)) || (!c.leftOff && lv.state==="off")))
    act.appendChild(el(`<div class="hint" data-stmtwho>${c.asReported ? `Recorded as reported by ${esc(c.asReported.tech||"the technician")} (by phone)${esc(c.byId===S.userId ? " — you were not on site, so you can't confirm the on-site statements" : "")}. ` : ""}${esc(stmtWho(j))}</div>`));
  if (!act.children.length) act.remove();
  return x;
}
/* edit=true: change the saved cancel record (status is not changed; the earlier version goes to history).
   reqOp (R39d, office cancel with two-side confirmation): "Accept" of the office's cancel request with this operation id — the
   same form and save as a cancel today; the job's named G2/G1 supervisor may use it too (creqAnswerer). */
function cancelJobForm(j, edit, reqOp){
  if (!edit && !cancelLicOk(j)){ toast(CANCEL_G2_MSG, "bad"); return; } /* owner rule R39c */
  if (!edit && reqOp && !(creqAnswerer(j) && j.cancelReq.op===reqOp)){ toast(CREQ_GONE_MSG, "bad"); render(); return; }
  if (!edit && reqOp && creqAccNo(j)){ toast(creqAccNoMsg(j), "bad"); render(); return; } /* R39h W1 */
  const c0 = edit ? (j.canceled||{}) : {}, lv0 = c0.leave||{};
  /* R39f (owner answer after review R39e): an answerer who was NOT on site (not the technician on the job, no field work on it,
     not the named supervisor — e.g. an office G2/G1 who answers because nobody else can) records the site state "as reported
     by the technician (by phone)" with the technician's name, and never signs the on-site statements. */
  const offSiteNow = ()=> !edit && !!reqOp && j.technicianId!==S.userId && !onSiteOnJob(j, S.userId) && !supOnJob(j);
  /* R39h W1: the record names the technician who reported it (creqRepTech), not only the one assigned now. */
  const offSite = offSiteNow(), repId = reqOp ? creqRepTech(j) : (j.technicianId||null), repTech = userById(repId)?.name || "the technician";
  /* Only a person who was on site can make the statements (round 14d). Re-checked after the fresh read on save. */
  let may = !offSite && canStateCancel(j, edit ? c0 : {byId:S.userId});
  /* R39f (owner answer after review R39e): after "I already worked on it" only "Worked on it partly" (+ site state). */
  const said0 = (edit && c0.techSaid) || techWorkedOf(j);
  /* R34: "left unsafe" needs a red tag (a gas record) — offered on gas-rule jobs only (an older record keeps its choice).
     PZ3 (Claude's choice after fix round PZ2, company rule "a G3 decides nothing"): choosing "Left unsafe" needs G2 or higher
     (safetyLicOk). An older record that says "unsafe", edited by someone below G2: shown read-only, and it can't be saved
     (A G2 or higher must decide this) — never changed to another state by them either. */
  const unsafeOk = ()=> safetyLicOk(me());
  /* R39c W1 / S-e: "Worked on it partly" on a gas-rule job needs G2/G1 + number; an older "partly" record is read-only then. */
  const partialLock = !!edit && lv0.kind==="partial" && !cancelPartialOk(j);
  const unsafeLock0 = !!edit && lv0.state==="unsafe" && !unsafeOk();
  /* R39e (owner answer after review R39d): accepting the office's cancel request on a STARTED gas-rule job always records the
     state the appliance was left in (left safe / OFF / unsafe with a red tag) — also with "Did not touch" or "Other". Worked out
     again on the fresh job and records at save. An edited record that has a state keeps the state field. */
  /* R39f S3: the technician's own cancel while an office request is open counts as answering it — the same site-state rule. */
  const siteReqNow = ()=> !edit && (!!reqOp || creqOpen(j)) && gasRules(j) && jobStarted(j);
  let siteReq = siteReqNow();
  const stateOn = k=> k==="partial" || siteReq || (!!edit && !!lv0.state);
  const kinds = Object.entries(LEAVE_KINDS).filter(([k])=> (k!=="partial" || cancelPartialOk(j) || partialLock) && (!said0 || k==="partial"));
  /* R39g S2 (review R39f): no choice left (the technician said "I already worked on it" and this person may not record "partly"
     on this gas job) — the form is read-only, like partialLock; nothing can be saved. */
  const kindLock = !kinds.length, unsafeLock = unsafeLock0 || partialLock || kindLock;
  const gasR = gasRules(j), states = Object.entries(LEAVE_STATES).filter(([k])=> k!=="unsafe" || ((gasR || lv0.state==="unsafe") && (unsafeOk() || unsafeLock)));
  const opt = (name, v, label, on)=> `<label class="check"><input type="radio" name="${name}" value="${v}" ${on?"checked":""}><span>${esc(label)}</span></label>`;
  const b = el(`<form>${modalHead(edit?"Change cancel details":"Job canceled / leaving the job", j.refNumber)}
    <div class="field"><label>Reason *</label><select name="r"><option value="">Choose…</option>${CANCEL_REASONS.map(r=>`<option ${c0.reason===r?"selected":""}>${esc(r)}</option>`).join("")}</select></div>
    <div class="callout bad mt" data-unsafe hidden>${icon("tag","sm")}<div>If you found an unsafe condition, record it on the <b>Safety</b> tab (red tag) as well. Canceling the job does not record a red tag.</div></div>
    ${said0 ? `<div class="callout warn mt" data-techsaid>${icon("info","sm")}<div><b>${esc(said0.by||"The technician")} answered the office: “I already worked on it”</b> — ${esc(said0.what||"")}${said0.at?` (${esc(fmtDate(said0.at))})`:""}<div class="hint">So “Did not touch the appliance” can't be chosen: record “Worked on it partly” and the state it was left in.</div></div></div>` : ""}
    ${offSite ? `<div class="callout warn mt" data-asrep>${icon("info","sm")}<div><b>You were not on site.</b> Record the state the appliance was left in as ${esc(repTech)} reports it to you by phone. You do not sign the on-site statements (“I did not work on…”, “I left it OFF…”): ${esc(repTech)} or the job's named G2/G1 supervisor confirms them on the job — the closing checklist item stays open until then.
      <label class="check mt"><input type="checkbox" name="rep"><span><b>I record this as reported by ${esc(repTech)} (by phone) *</b></span></label></div></div>` : ""}
    <div class="field mt"><label>The appliance *</label>
      ${kinds.map(([k,l])=>opt("ap", k, l, lv0.kind===k || (!!said0 && k==="partial"))).join("")}${kindLock ? `<div class="hint" data-kindlock>${esc(CANCEL_PARTIAL_MSG)}. The technician answered “I already worked on it”, so nothing else can be chosen — this record is read-only for you.</div>` : partialLock ? `<div class="hint" data-partlock>${esc(CANCEL_PARTIAL_MSG)}.</div>` : !cancelPartialOk(j) ? `<div class="hint" data-partg2>${esc(CANCEL_PARTIAL_MSG)}. If you worked on the appliance, do not cancel here — tell the office and your supervisor.</div>` : ""}</div>
    <div class="field mt" data-nwf hidden><label class="check"><input type="checkbox" name="nw" ${c0.noWork?"checked":""}><span><b>I did not work on or change the appliance *</b><div class="hint">Saved with your name and the time. It replaces “left in safe operating condition” on the closing checklist.</div></span></label><div class="hint" data-nwno hidden>${esc(WORK_MSG)} — choose “Worked on it partly”.</div>${may?"":`<div class="hint">${esc(stmtWho(j))}</div>`}</div>
    <div data-k="partial" hidden>
      <div class="field mt"><label>What was done *</label><textarea name="did" maxlength="600">${esc(lv0.did||"")}</textarea></div></div>
    <div data-stf hidden>
      <div class="hint mt" data-stfreq hidden>This gas job has started and the office asked to cancel it: record the state the appliance was left in — also if nobody worked on it.</div>
      <div class="field mt"><label>State the appliance was left in *</label>${states.map(([k,l])=>opt("st", k, l, lv0.state===k)).join("")}${unsafeLock0 ? `<div class="hint" data-unsafelock>${esc(PZ_G2_MSG)} — this record says “Left unsafe”; only a G2 or G1 can change or re-save it.</div>` : gasR && !unsafeOk() ? `<div class="hint" data-unsafeg2>“Left unsafe”: ${esc(PZ_G2_MSG)}.${S.role==="technician" ? " If the appliance is unsafe, report the hazard to your supervisor now." : ""}</div>` : ""}</div>
      <div class="field mt" data-stoff hidden><label class="check"><input type="checkbox" name="lo" ${c0.leftOff?"checked":""}><span><b>I left the appliance OFF and not operating *</b><div class="hint">Saved with your name and the time. A safety item on the closing checklist.</div></span></label>${may?"":`<div class="hint">${esc(stmtWho(j))}</div>`}</div>
      <div class="callout bad mt" data-stun hidden>${icon("tag","sm")}<div>Left unsafe: a red tag must be recorded. The red tag page opens after saving (the usual red tag rules apply). The job can't be closed until it is recorded.</div></div>
      <div class="hint mt" data-stsafe hidden>“Left in safe operating condition” must then be confirmed in Readings before the job can be closed.</div></div>
    <div class="field mt" data-k="other" hidden><label>Reason *</label><textarea name="oth" maxlength="600">${esc(lv0.other||"")}</textarea></div>
    <div class="field mt"><label>Details — what happened *</label><textarea name="d" maxlength="600" placeholder="What happened? Who did you speak to? e.g. Called customer twice, no answer, left a card.">${esc(c0.details||"")}</textarea></div>
    <div class="field mt" data-bar><label>Photos, audio or files (optional)</label></div>
    ${!edit && reqOp ? `<div class="callout mt" data-creqacc>${icon("check","sm")}<div>You are accepting the office's cancel request${j.cancelReq?.by?` (${esc(j.cancelReq.by)})`:""}. Record what happened on site as for any cancel.</div></div>` : ""}
    <div class="hint mt">${edit?"The earlier version is kept in the history.":isSolo()?"You close it yourself with “Finish & close” — the closing checklist still applies and safety items can't be skipped.":"The job goes to your supervisor to confirm."}</div>
    <div class="mf"><button type="button" class="btn" data-close>Back</button><button class="btn danger solid">${edit?"Save changes":"Cancel job"}</button></div></form>`);
  const bar = addBar({textarea:b.d}); $("[data-bar]", b).appendChild(bar.node);
  showModal(b);
  const sync = ()=>{
    const k = b.ap ? b.ap.value : "", st = b.st.value, nwOk = noWorkRecorded(j);
    $$("[data-k]", b).forEach(x=>{ x.hidden = x.dataset.k!==k; });
    $("[data-stf]", b).hidden = !stateOn(k); $("[data-stfreq]", b).hidden = !(siteReq && k!=="partial");
    /* "Other" needs the statement only when no work is recorded (with work, the normal "left safe" item applies). */
    $("[data-nwf]", b).hidden = !(k==="none" || (k==="other" && nwOk));
    b.nw.disabled = !nwOk || !may; $("[data-nwno]", b).hidden = nwOk;
    const stv = stateOn(k) ? st : "";
    $("[data-stoff]", b).hidden = stv!=="off"; b.lo.disabled = !may;
    $("[data-stun]", b).hidden = stv!=="unsafe"; $("[data-stsafe]", b).hidden = stv!=="safe" || k!=="partial";
    $("[data-unsafe]", b).hidden = !(gasR || rtStartAny(j)) || b.r.value!=="Unsafe to work";
    /* PZ3: a "Left unsafe" record edited by someone below G2 — read-only. PZ4 (review PZ3 W3): EVERY field and Save (no typing
       that can never be saved); only Back / close stay. Not offered then (canEditCancel) — this covers a form reached anyway. */
    if (unsafeLock) $$("input, select, textarea, button:not([data-close])", b).forEach(x=>{ x.disabled = true; });
  };
  b.addEventListener("change", sync); sync();
  /* Offline round 1: kept on this phone until saved. The two signed statements ("did not work on", "left OFF") and the state
     the appliance was left in are never kept or restored — they must be chosen again. */
  autoDraft(b, {jobId:j.id, name:edit?"cancelEdit":"cancel", safety:["nw","lo","st","rep"], noConflict:!edit, stamp:edit ? (c0.editedAt||c0.at||null) : null});
  onSubmit(b, ()=> once("status:"+j.id, async ()=>{
    const reason = b.r.value; if (!CANCEL_REASONS.includes(reason)){ fieldErr(b.r, "Choose a reason."); return; }
    if (kindLock){ toast(CANCEL_PARTIAL_MSG+" — nothing was saved.", "bad"); return; }
    const kind = b.ap ? b.ap.value : ""; if (!Object.hasOwn(LEAVE_KINDS, kind)){ fieldErr($("input[name=ap]", b), "Choose what happened with the appliance."); return; }
    /* R39c W1: checked before (after the "Left unsafe" check, which keeps its own message) and again on the fresh job. */
    const partialNo = ()=> !cancelPartialOk(j) && (kind==="partial" || (edit && ((j.canceled||{}).leave||{}).kind==="partial"));
    const leave = {kind};
    if (kind==="partial"){ leave.did = b.did.value.trim(); if (!leave.did){ fieldErr(b.did, "Write what was done."); return; } }
    if (stateOn(kind)){
      leave.state = b.st.value; if (!Object.hasOwn(LEAVE_STATES, leave.state) || !states.some(([k])=>k===leave.state)){ fieldErr($("input[name=st]", b), "Choose the state the appliance was left in."); return; }
    }
    if (kind==="other"){ leave.other = b.oth.value.trim(); if (!leave.other){ fieldErr(b.oth, "Write the reason."); return; } }
    const details = b.d.value.trim(); if (!details){ fieldErr(b.d, "Write what happened."); return; }
    /* PZ3: "Left unsafe" needs G2 or higher — also an older "unsafe" record can't be re-saved (or changed) by someone below G2. */
    const unsafeNo = ()=> !unsafeOk() && (leave.state==="unsafe" || (edit && ((j.canceled||{}).leave||{}).state==="unsafe"));
    if (unsafeLock0 || unsafeNo()){ toast(`“Left unsafe”: ${PZ_G2_MSG} — nothing was saved.`, "bad"); return; }
    if (partialLock || partialNo()){ toast(CANCEL_PARTIAL_MSG+" — nothing was saved.", "bad"); return; }
    if (edit){
      if (!(await freshJob(j, OPEN_STATUSES))){ closeOverlay(); return; }
      if (!roleGate(canEditCancel(j), "You can't change this cancel record — nothing was saved.")) return;
    } else {
      if (!(await freshJob(j, EDITABLE_READING_STATUSES))){ closeOverlay(); return; }
      /* R39d: an Accept of the office's request — the request must still be the open one this form was opened for. */
      if (reqOp && !(creqOpen(j) && j.cancelReq.op===reqOp)){ toast(CREQ_GONE_MSG, "bad"); closeOverlay(); render(); return; }
      if (reqOp && creqAccNo(j)){ toast(creqAccNoMsg(j), "bad"); closeOverlay(); render(); return; } /* R39h W1 */
      if (!jobGate(j, x=> can2.cancel(x) || (!!reqOp && creqAnswerer(x) && tasksOpenStatus(x) && !x.canceled))) return;
    }
    /* Fresh red tags and job records too: "no work recorded" must be true now, not when the form was opened. */
    if (!(await freshWork(j))) return;
    /* Owner rule R39c: the job may have started since the form was opened — checked on the fresh job, records and person. */
    if (!edit){ if (!(await jobHzReportsFresh(j))) return; if (!cancelLicOk(j)){ toast(CANCEL_G2_MSG+" Nothing was saved.", "bad"); return; } }
    /* R39e: the job may have started since the form was opened — then the site state is needed too (Accept on a gas job). */
    if (!siteReq && siteReqNow()){ siteReq = true; sync(); fieldErr($("input[name=st]", b), "This gas job has started — choose the state the appliance was left in."); return; }
    /* PZ3: checked again on the fresh job (and the person re-read at the start of the save — requireMe). */
    if (unsafeNo()){ sync(); toast(`“Left unsafe”: ${PZ_G2_MSG} — nothing was saved.`, "bad"); return; }
    if (partialNo()){ sync(); toast(CANCEL_PARTIAL_MSG+" — nothing was saved.", "bad"); return; }
    { const mayBefore = may; may = !offSite && canStateCancel(j, edit ? j.canceled : {byId:S.userId});
      if (mayBefore && !may && (((kind==="none" || kind==="other") && b.nw.checked && !c0.noWork) || (leave.state==="off" && b.lo.checked && !c0.leftOff))){ sync(); toast(stmtWho(j)+" Nothing was saved.", "bad"); return; } }
    if (kind==="none" && !noWorkRecorded(j)){ sync(); fieldErr($("input[name=ap]", b), WORK_MSG+" — choose “Worked on it partly” and say what state it was left in."); return; }
    /* R39f: checked again on the fresh job (and in the one-step save). */
    const said = (edit && c0.techSaid) || techWorkedOf(j);
    if (said && kind!=="partial"){ sync(); fieldErr($("input[name=ap]", b), TECH_WORKED_MSG+"."); return; }
    if (!offSite && offSiteNow()){ toast("You can no longer record this as on site (the job changed on another device). Nothing was saved — open the form again.", "bad"); closeOverlay(); render(); return; }
    if (offSite && !b.rep.checked){ fieldErr(b.rep, `Tick to confirm you record what ${repTech} reported by phone.`); return; }
    /* The statements: required from the technician; a supervisor / owner can't make them (the checklist item stays open). */
    const nwNeeded = kind==="none" || (kind==="other" && noWorkRecorded(j));
    if (nwNeeded && may && !b.nw.checked){ sync(); fieldErr(b.nw, "Tick “I did not work on or change the appliance”, or choose another option."); return; }
    const offNow = leave.state==="off";
    if (offNow && may && !b.lo.checked){ fieldErr(b.lo, "Tick “I left the appliance OFF and not operating”, or choose another state."); return; }
    const up = await saveAttachments(bar.pending());
    if (up.failed){ toast(`${up.failed} file(s) couldn't be uploaded. Nothing was saved — your entries are still here.`, "bad"); return; }
    const who = me(), at = now();
    leave.attachments = objList(lv0.attachments).concat(up.saved);
    /* status: the real status when it was canceled (no fake status steps are recorded). */
    const c = edit
      ? Object.assign({}, c0, {reason, details, leave, editedBy:who?.name||"", editedById:who?.id||null, editedAt:at})
      : {reason, details, by:who?.name||"", byId:who?.id||null, at, status:j.status, leave};
    delete c.noWork; delete c.leftOff;
    if (said && !c.techSaid) c.techSaid = said;
    if (offSite) c.asReported = {tech:repTech, techId:repId, how:"by phone", by:who?.name||"", byId:who?.id||null, at};
    const stmtNew = {by:who?.name||"", byId:who?.id||null, at};
    if (nwNeeded && (c0.noWork || (may && b.nw.checked))) c.noWork = c0.noWork || stmtNew;
    const offKept = lv0.state==="off" && c0.leftOff;
    if (offNow && (offKept || (may && b.lo.checked))) c.leftOff = offKept || stmtNew;
    /* When "left unsafe / OFF / safe" was recorded (unchanged state keeps its time): red tags on the appliance count from then. */
    if (leave.state) leave.at = (edit && lv0.state===leave.state) ? (lv0.at || c0.at || at) : at;
    /* Round 2c (owner): "Left unsafe" sends ONE safety notice — the D12 one (afterSave, level 2); the cancel notice is then
       an ordinary notice (level "none"). Otherwise the cancel notice keeps its level from the chosen fields (cancelLevel). */
    const d12Unsafe = leave.state==="unsafe", cLevel = d12Unsafe ? "none" : cancelLevel(c);
    const sumNote = cancelSummary(c)+(kind==="partial"?" — done: "+leave.did:"")+(kind==="other"?" — "+leave.other:"")+(offSite?` — site state as reported by ${repTech} (by phone)`:"")+" — "+details+(up.saved.length?` · ${up.saved.length} attachment(s)`:"");
    const afterSave = ()=>{
      /* D12 (b): "Left unsafe" recorded (same id while the state stays unsafe: an edit never sends it twice). Not awaited. */
      if (d12Unsafe) d12Send("leftunsafe_"+j.id+"_"+tsId(leave.at), `SAFETY: ${j.refNumber} was recorded "Left unsafe" by ${who?.name||"?"} (job canceled / left). An open red tag must be recorded for the appliance.`, j);
      /* PZ3: only a G2+ can have saved "Left unsafe" — the red tag page opens for them (no G3 hazard-report path here). */
      if (gasRules(j) && leave.state==="unsafe" && !unsafeTagOk(j)){ toast(can.redTag() ? "Left unsafe: record the red tag now." : "Left unsafe: a G2 or G1 must record the red tag now.", "bad"); if (can.redTag()) hazardForm(j); } };
    if (edit){
      const old = Object.assign({}, c0); delete old.history;
      c.history = objList(c0.history).concat([Object.assign(old, {replacedBy:who?.name||"", replacedById:who?.id||null, replacedAt:at})]);
      if (!(await writeDoc("jobs/"+j.id, {canceled:c}, true))) return;
      j.canceled = c;
      await logEvent(j.id, "edited", {note:"Cancel details changed: "+sumNote});
      if (j.status==="completion_review") await notify(`${who?.name||"Someone"} changed the cancel details on ${j.refNumber}: ${cancelSummary(c)}.`, {toRole:"managers", jobId:j.id, level:cLevel});
      draftDone(b); closeOverlay(); toast("Saved. The earlier version is kept in the history."); render(); afterSave(); return;
    }
    /* Solo: no supervisor — the job stays open and is closed with "Finish & close" (self-approval, same checklist). */
    /* Review R39d S1 / W3 (R39e): the cancel is saved in ONE step on the fresh server copy (pzTx) — refused when the office
       canceled the job meanwhile, it was closed, canceled, moved on or reassigned, or (Accept) the request is no longer the open
       one with this operation id (answered, withdrawn, submitted for review). Two answerers at once: the second is refused.
       Pause build: a paused flag is cleared on cancel (kept as lastPause; isPaused already ignores it on a canceled job).
       R39d: an open office cancel request is answered by this cancel (Accept, or the technician canceled on their own). */
    const solo = who?.role==="solo", tech0 = j.technicianId||null, st0 = j.status, ref0 = j.refNumber;
    let reqAns = null;
    const r = await pzTx(j, cur=>{
      reqAns = null;
      if (ocxIsOffice(cur)) return OCX_STOP_MSG;
      if (cur.canceled || isClosed(cur) || cur.status!==st0) return `${cur.refNumber||ref0} was changed on another device (now ${STATUS[cur.status]?.label||cur.status}${cur.canceled?", canceled":""}). Nothing was saved.`;
      if ((cur.technicianId||null)!==tech0) return `${cur.refNumber||ref0} was reassigned on another device. Nothing was saved.`;
      const q = cur.cancelReq && typeof cur.cancelReq==="object" ? cur.cancelReq : null;
      if (reqOp && !(creqOpen(cur) && q.op===reqOp)) return CREQ_GONE_MSG;
      if (reqOp && creqAccNo(Object.assign({}, cur, {id:j.id}))) return creqAccNoMsg(Object.assign({}, cur, {id:j.id})); /* R39h W1 */
      if (!(can2.cancel(cur) || (!!reqOp && creqAnswerer(cur)))) return "You can no longer cancel this job (reassigned, or your role or licence changed). Nothing was saved.";
      if (!cancelLicOk(cur)) return CANCEL_G2_MSG+" Nothing was saved.";
      if ((reqOp || creqOpen(cur)) && gasRules(cur) && jobStarted(cur) && !leave.state) return "This gas job has started — the state the appliance was left in must be recorded. Nothing was saved; open the form again.";
      if (kind==="none" && !noWorkRecorded(cur)) return WORK_MSG+" — choose “Worked on it partly”. Nothing was saved.";
      if (techWorkedOf(cur) && kind!=="partial") return TECH_WORKED_MSG+". Nothing was saved; open the form again.";
      if (creqOpen(cur)) reqAns = q;
      const p = {canceled:c};
      if (cur.paused && typeof cur.paused==="object") Object.assign(p, {paused:null, lastPause:Object.assign({}, cur.paused, {clearedAt:at, clearedBy:who?.name||"", clearedWhy:"canceled"})});
      if (reqAns) p.cancelReq = Object.assign({}, reqAns, {status:"accepted", answer:{by:who?.name||"", byId:who?.id||null, at}});
      if (!solo) Object.assign(p, {status:"completion_review", submittedAt:at, submittedById:who?.id||null, submittedBy:who?.name||""});
      return p;
    }, false, cur=>{ const x = cur.canceled; const hit = !!x && !x.office && x.at===at && x.byId===(who?.id||null);
      if (hit){ const q = cur.cancelReq; reqAns = q && q.status==="accepted" && (q.answer||{}).at===at ? q : null; } return hit; });
    if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad"); if (r.why===CREQ_GONE_MSG || r.why===OCX_STOP_MSG) closeOverlay(); render(); return; }
    const reqTell = async ()=>{ if (!reqAns) return; const nid = "creqacc_"+j.id+"_"+String(reqAns.op||"");
      if (SAFE_ID.test(nid)) await notifyOnce(nid, `${who?.name||"The technician"} accepted the cancel request for ${ref0} and recorded the cancel.`, {toRole:"office", jobId:j.id, fromId:who?.id||null});
      /* R39f (review R39e W3): someone else accepted — the technician on the job is told (fixed id, once). */
      if (tech0 && tech0!==(who?.id||null)){ const tid = "creqaccby_"+j.id+"_"+String(reqAns.op||"")+"_"+tech0;
        if (SAFE_ID.test(tid)) await notifyOnce(tid, `${who?.name||"Someone"} accepted the office's cancel request for ${ref0} (${cancelSummary(c)}${c.asReported?", site state as you reported it by phone":""}). Stop work on this job — it is now ${solo?"canceled":"in review"}.${c.asReported && (!gasLicRules(j) || safetyLicOk(userById(tech0))) && ((c.leave||{}).state==="off" || (nwNeeded && !c.noWork)) ? " Open the job and confirm the on-site statement(s) on the To-do tab." : ""}`, {toUser:tech0, jobId:j.id, fromId:who?.id||null, kind:"creqacc"}); } };
    if (solo){
      await logEvent(j.id, "edited", {note:"Job canceled on site (Solo, status "+(STATUS[c.status]?.label||c.status)+"): "+sumNote});
      await reqTell();
      draftDone(b); closeOverlay(); playChime("alert"); toast("Recorded as canceled. Close it with “Finish & close” when the checklist allows."); render(); afterSave(); return;
    }
    await logEvent(j.id, "status", {status:"completion_review", note:"Job canceled (was "+(STATUS[c.status]?.label||c.status)+"): "+sumNote});
    await notify(`${c.by} marked ${j.refNumber} as canceled: ${cancelSummary(c)}.`, {toRole:"managers", jobId:j.id, level:cLevel});
    await reqTell();
    draftDone(b); closeOverlay(); playChime("alert"); toast("Sent to your supervisor as canceled."); render(); afterSave();
  }));
}
/* ------------------------------ OFFICE CANCEL WITH TWO-SIDE CONFIRMATION (owner, Dec 2026 — ROADMAP) ------------------------------
   Office = owner, supervisor, dispatcher, for jobs in their scope; every job (gas or not) that is open and not in review.
   - Unassigned job (or assigned to the office person themselves): canceled directly and closed (no one else to confirm).
   - Assigned and NOT started (jobStarted — checked again on fresh data at save). R39e (owner answer after review R39d): NOT closed
     at once. j.canceled = {office:true, op, reason:"Canceled by the office", details, by, byId, at, status, techId,
     state:"awaiting_tech", ack:null, leave:{}}; the status is not changed. Field work and status steps stop at once
     (can.fieldWork / can.advance / the status save refuse ocxIsOffice). The ASSIGNED technician answers:
       "OK, I did not work on it" → closed now (status completed, closedAt; canceled.state "closed", ack {by, byId, at, noWork});
         refused when the fresh job shows it has started;
       "I already worked on it" (what he did) → a normal cancel request (j.cancelReq with worked:{…}; the office cancel goes to
         j.ocxHist with state "tech_worked" and the job counts as started — jobStarted).
     The office sees "Canceled — waiting for the technician's confirmation" and after 30 min a reminder; it may withdraw it
     (j.canceled back to null, kept in j.ocxHist with state "withdrawn"; the job is as before). R39f (owner answer 3 after review
     R39e): if the technician never answers, a G2/G1 with a TSSA number in scope (or the named supervisor) may "Confirm for the
     technician" with how it was confirmed (required) — closed under that person's name (ack.forTech, ack.how; ocxConfirmForForm).
     R39g (owner answers after review R39f): only after the 30-minute no-answer point (ocxPendLate; checked again in the pzTx). Who:
     on a gas-rule job a G2/G1 with a TSSA number in scope or the named supervisor; on other jobs any office person in scope (no
     licence). The person who SENT the cancel may confirm it too (other people who may are named in the form and get a Home line;
     no extra wait — Claude's choice, keep it simple); then ack.selfConfirm = true and the record, the timeline and the quiet list
     on the Archive page say "Sent and confirmed by the same person" with the written reason (no sound, no push, no address).
     R39g (gap closed): a job that was ever assigned (j.lastTechId, or a techId in its cancel history) waits for the LAST technician
     (ocxLastTech) even when it is unassigned now; that person answers it (ocxTechId) on a small page without customer details.
     Older R39d records (closed at once, no state): "OK, received" (ocxAck) as before.
   - Assigned and STARTED: the office sends a cancel REQUEST — j.cancelReq = {op, by, byId, at, reason, techId, status:"open"|
     "accepted"|"rejected"|"withdrawn"|"submitted", answer:{by, byId, at, reason?}}; earlier ones go to j.cancelReqHist.
     Who answers (creqAnswerer; R39f, ROADMAP): on a gas-rule job a G2/G1 with a TSSA number — the assigned technician (field
     licence fits) or the job's named supervisor; an office person (owner / supervisor / dispatcher) with the job in scope ONLY
     when neither of them can (creqNoFirst); on other jobs the assigned technician (field licence fits — review S2). Never the person who sent it. If nobody
     else could answer, the form says so and does not send. Accept = the cancel form (on a STARTED gas job the site state is
     always recorded — R39e), then today's flow (to review). Reject = a written reason. Withdraw (the requester or an office
     person in scope): kept as "withdrawn", nothing is canceled. Submitted for review meanwhile: "submitted", no longer answerable.
   - No answer: never canceled by itself. 30-minute reminder for the office (worked out when the screen is drawn; no timer writes).
   Every save re-reads the job and writes in one step (pzTx) with an operation id (a re-tap after "result unknown" finds the
   earlier write); notices and timeline lines have fixed ids (never twice). Notices name the job ref, the visit time, the office
   person and the office's reason only (the form asks for no customer details). */
const CREQ_REMIND_MS = 30*60000;
const CREQ_GONE_MSG = "This cancel request was already answered or withdrawn, or the job was submitted for review or changed on another device — nothing was saved. The screen has been refreshed.";
const OCX_STOP_MSG = "The office canceled this job — no field work or status changes on it now. Answer the office on the job (“OK, I did not work on it” or “I already worked on it”). Nothing was saved.";
const OCX_GONE_MSG = "This office cancel was already answered or withdrawn, or the job changed on another device — nothing was saved. The screen has been refreshed.";
const OCX_STARTED_MSG = "This job shows work or an On site step (it has started) — tap “I already worked on it” instead. Nothing was saved.";
const creqOpen = j=> !!j && !!j.cancelReq && typeof j.cancelReq==="object" && j.cancelReq.status==="open" && !j.canceled && !isClosed(j) && EDITABLE_READING_STATUSES.includes(j.status);
/* Review R39d W4: submitted for review while a request was open — no longer answerable; the reviewer decides. */
/* R39f S4: only while the job is still in review — after a send-back the old "submitted" request is history (the office may send a new one). */
const creqSubmitted = j=> !!j && !!j.cancelReq && typeof j.cancelReq==="object" && !j.canceled && !isClosed(j) && j.status==="completion_review" && (j.cancelReq.status==="submitted" || j.cancelReq.status==="open");
/* Scope of another person (the same rules as jobInScope for the person signed in). */
function jobInScopeFor(u, j){
  if (!u || !j) return false;
  if (j.supervisorId && j.supervisorId===u.id) return true;
  if (u.role==="owner") return true;
  if (u.role!=="dispatcher" && u.role!=="supervisor") return false;
  const mine = managedTeams(u.id);
  if (j.technicianId) return mine.some(t=>idList(t.memberIds).includes(j.technicianId));
  if (companyRules().unassigned==="office") return true;
  return !!mine.length && (!j.teamId || mine.some(t=>t.id===j.teamId));
}
/* May person u answer an office cancel request on job j (byId = the person who sent it)? Same rule as creqAnswerer. */
/* R39f (ROADMAP "Claude's choices after review R39e", following the R39d owner answer exactly): the technician on the job or the
   named supervisor answer. Another office G2/G1 in scope answers ONLY when neither of them can (e.g. the requester is the only
   G2/G1) — creqNoFirst. */
const creqFirstMay = (u, j, byId)=>{ if (!u || !j || !u.id || u.active===false || u.id===byId || u.role==="accountant") return false;
  const tech = u.id===j.technicianId && fieldRoles.includes(u.role) && fieldOk(u, j);
  if (!gasRules(j)) return tech;
  return safetyLicOk(u) && (tech || j.supervisorId===u.id); };
const creqNoFirst = (j, byId)=> !S.users.some(u=> creqFirstMay(u, j, byId));
const creqMay = (u, j, byId)=>{ if (!u || !j || !u.id || u.active===false || u.id===byId || u.role==="accountant") return false;
  if (creqFirstMay(u, j, byId)) return true;
  return gasRules(j) && safetyLicOk(u) && OFFICE_ROLES.includes(u.role) && jobInScopeFor(u, j) && creqNoFirst(j, byId); };
/* Who may Accept / Reject (the person signed in): see the header. */
const creqAnswerer = j=>{ if (!creqOpen(j) || !S.userId || !me() || j.cancelReq.byId===S.userId || S.role==="accountant") return false;
  const tech = isMyJob(j) && fieldOk(me(), j);
  if (!gasRules(j)) return tech;
  return safetyLicOk(me()) && (tech || supOnJob(j) || (ocxOffice(j) && creqNoFirst(j, j.cancelReq.byId))); };
/* R39h (ROADMAP "Claude's choices after review R39g", R39d rule "the office must assign it first"): "I already worked on it" on
   an UNASSIGNED job — nobody who was not on site (not the named supervisor, no field work on it) may Accept until the job is
   assigned. creqRepTech: the technician who reported it — the one who said "I already worked on it" (worked.byId), else the one
   assigned now, else (unassigned since) the one the request was sent to (techId). Never "the technician" without a name. */
const creqRepTech = j=>{ const q = j && j.cancelReq && typeof j.cancelReq==="object" ? j.cancelReq : null;
  return (q && q.worked && typeof q.worked==="object" && q.worked.byId) || (j && j.technicianId) || (q && q.techId) || null; };
/* R39i W1 (ROADMAP: an unassigned job that has started — the office must assign it first): ANY open request on an unassigned job
   (an open request means the job started, or "I already worked on it"), not only one with "worked". */
const creqAccNo = j=> creqOpen(j) && !j.technicianId && !onSiteOnJob(j, S.userId) && !supOnJob(j);
/* R39i S3: never name a turned-off account as the one to assign (the job form refuses it). */
const creqAssignTo = j=>{ const u = userById(creqRepTech(j) || ocxLastTech(j));
  return u && u.active===false ? `a technician first (${u.name||"the technician"}'s account is turned off)` : `${u?.name || "the technician"} first`; };
const creqAccNoMsg = j=> `Work was done or recorded on this job but no technician is assigned — you were not on site, so you can't accept it now. Assign it to ${creqAssignTo(j)}. Nothing was saved.`;
/* Everyone who could answer (the requester left out). */
const creqAnswerersOf = (j, byId)=> S.users.filter(u=> creqMay(u, j, byId));
const creqNoneMsg = j=> gasRules(j)
  ? "Nobody can answer this request: on a gas job a G2 or G1 with a TSSA number who has this job answers it (the technician, the job's supervisor or an office person), and there is no one besides the person who sends it. Reassign the job to a G2/G1 or name a G2/G1 supervisor."
  : !j.technicianId ? "Nobody can answer this request: no technician is assigned. Assign the job." /* R39j S3 */
  : "Nobody can answer this request: the assigned technician's licence does not fit this job. Reassign the job.";
const creqNames = (j, byId)=> creqAnswerersOf(j, byId).map(u=>u.name||"?").join(", ");
/* Sees the request on the job / Home as a field card (the assigned technician or the named supervisor). */
const creqSees = j=> creqOpen(j) && !!S.userId && j.cancelReq.byId!==S.userId && (j.technicianId===S.userId || (!!j.supervisorId && j.supervisorId===S.userId));
const creqLate = j=> creqOpen(j) && Date.now()-ts(j.cancelReq.at) >= CREQ_REMIND_MS;
const ocxOffice = j=> !!j && OFFICE_ROLES.includes(S.role) && !!me() && jobInScope(j);
const creqWithdrawOk = j=> creqOpen(j) && (ocxOffice(j) || (j.cancelReq.byId===S.userId && OFFICE_ROLES.includes(S.role)));
/* The office may cancel / ask now: open (not in review, not closed), not canceled, no open request. */
const ocxCan = j=> ocxOffice(j) && !isClosed(j) && !j.canceled && EDITABLE_READING_STATUSES.includes(j.status) && !creqOpen(j);
/* "direct" (unassigned, or assigned and not started), "request" (assigned and started), "blocked" (unassigned and started:
   assign it first — ROADMAP) — from the loaded records; the save works it out again on fresh data. */
const ocxMode = j=> jobStarted(j) ? (j.technicianId ? "request" : "blocked") : "direct";
const OCX_BLOCKED_MSG = "Work was recorded on this job but no technician is assigned. Assign it to a technician (on a gas job a G2 or G1 with a TSSA number) and send a cancel request — a started job is not canceled without the person on site.";
const ocxIsOffice = j=> !!j && !!j.canceled && typeof j.canceled==="object" && j.canceled.office===true;
/* R39e: the office canceled it and waits for the assigned technician's answer (the job is not closed yet). */
const ocxPending = j=> ocxIsOffice(j) && j.canceled.state==="awaiting_tech" && !isClosed(j);
/* CAL1b (owner request): the person who would have the next-step button (can.advance without its ocxIsOffice part) sees it
   greyed out on an office-canceled, not-closed job. Uses advBase (the shared part of can.advance). Display only: the saves still refuse (OCX_STOP_MSG). */
const ocxAdvBlocked = j=> ocxIsOffice(j) && !isClosed(j) && advBase(j);
/* CAL1c: "don't start" only on a not-started job; any other status (rare: an office cancel needs a not-started job) gets a neutral label. */
const ocxAdvNoLabel = j=> (j.status==="assigned" || j.status==="en_route") ? "Canceled — don't start" : "Canceled — no next step";
/* CAL1c W2 / CAL1d: same cases as ocxBox — the technician who must answer; someone with "Confirm for the technician" (ocxForOk);
   the technician's account is off (ocxBox: "<name> can't answer"); everyone else waits for the technician. */
const ocxAdvNoHint = (j, home)=> !!S.userId && ocxTechId(j)===S.userId ? (home ? "The office canceled this job. Open it to answer." : "The office canceled this job. Answer the cancel above.")
  : ocxForOk(j) ? (home ? "The office canceled this job. Open it to confirm for the technician." : "The office canceled this job. You can confirm for the technician above.")
  : ocxTechOff(j) ? "The office canceled this job. The technician can't answer."
  : "The office canceled this job. Waiting for the technician to confirm.";
const ocxAdvNoEl = (j, home)=> el(`<div class="ocxadv" data-ocxadvno><button type="button" class="btn lg ocxno" disabled aria-disabled="true">${icon("x","sm")} ${esc(ocxAdvNoLabel(j))}</button><span class="hint">${esc(ocxAdvNoHint(j, home))}</span></div>`);
const ocxPendLate = j=> ocxPending(j) && Date.now()-ts(j.canceled.at) >= CREQ_REMIND_MS;
/* R39g (owner answer after review R39f, gap closed): the LAST technician of a job — the one assigned now, else the one it was
   last taken from (j.lastTechId, written on every reassign / unassign), else (older data) the newest techId in its office-cancel /
   cancel-request history. null = never assigned to anyone (then an office cancel closes at once, as before). */
const ocxLastTech = j=>{ if (!j) return null; if (j.technicianId) return j.technicianId; if (j.lastTechId) return j.lastTechId;
  const h = objList(j.ocxHist).concat(objList(j.cancelReqHist), j.cancelReq && typeof j.cancelReq==="object" ? [j.cancelReq] : []).filter(x=> x && x.techId).sort((a,b)=> tsSort(b.at)-tsSort(a.at))[0];
  return h ? h.techId : null; };
/* Who answers a WAITING office cancel: the technician assigned now, else the last one (also after an unassign meanwhile). */
const ocxTechId = j=> ocxPending(j) ? (j.technicianId || j.lastTechId || j.canceled.techId || null) : null;
const ocxWithdrawOk = j=> ocxPending(j) && (ocxOffice(j) || (j.canceled.byId===S.userId && OFFICE_ROLES.includes(S.role)));
/* Older R39d records only (closed at once, no state): "OK, received" still missing. */
const ocxNeedsAck = j=> ocxIsOffice(j) && isClosed(j) && !j.canceled.state && !!j.canceled.techId && j.canceled.techId!==j.canceled.byId && !j.canceled.ack;
const ocxTechMsg = (j, c)=> c.state==="awaiting_tech"
  ? `${j.refNumber} (${fmtDate(j.scheduledAt)}) was canceled by the office (${c.by||"office"}). Do not go to this job. Reason: ${c.details||""}. Open it and answer: “OK, I did not work on it” or “I already worked on it”.`
  : `${j.refNumber} (${fmtDate(j.scheduledAt)}) was canceled by the office (${c.by||"office"}). Do not go to this job. Reason: ${c.details||""}. Open it and tap “OK, received”.`;
const creqTechMsg = (j, q)=> `The office (${q.by||"office"}) asks to cancel ${j.refNumber}: ${q.reason||""}. Open the job to accept or reject.`;
const creqSupMsg = (j, q, t)=> `The office (${q.by||"office"}) asks to cancel ${j.refNumber}, which you supervise (${t?.name||"the technician"} cannot answer alone): ${q.reason||""}. Open the job to accept or reject.`;
const creqAnsMsg = (j, q, sup)=> `The office (${q.by||"office"}) asks to cancel ${j.refNumber}${sup?", which you supervise":""}: ${q.reason||""}. ${!j.technicianId && !sup ? "No technician is assigned and work was done or recorded on it, so it can't be accepted now. Assign the job first; then it can be answered." : "You may answer it (G2/G1 on this gas job). Open the job to accept or reject."}`; /* R39i S4: unassigned — only the named supervisor may accept now */
/* The named supervisor who answers for a G3 (or a technician with no valid gas licence) on a gas-rule job — active G2/G1 + number. */
const creqSupFor = j=>{ const s = j && j.supervisorId ? userById(j.supervisorId) : null; return s && s.active!==false && safetyLicOk(s) ? s : null; };
async function ocxSendTech(j){
  /* R39e: a waiting cancel goes to the technician assigned NOW (reassigned since: their own id — review R39d S5). */
  const c = j.canceled||{}, pend = c.state==="awaiting_tech", tid = pend ? ocxTechId(j) : (c.techId||null); /* R39g: also the last technician of an unassigned job */
  if (!tid || tid===c.byId) return {ok:true};
  const nid = "ocx_"+j.id+"_"+String(c.op||"")+(pend && c.techId && tid!==c.techId ? "_"+tid : ""); if (!SAFE_ID.test(nid)) return {ok:false};
  return notifyOnce(nid, ocxTechMsg(j, c), {toUser:tid, jobId:j.id, fromId:c.byId||null, kind:"ocx"});
}
async function creqSendTech(j, skipTech){
  /* To the technician assigned NOW (reassigned since the request: their own id, so they get it too) and (R39e) to every other
     valid answerer: the named supervisor (<id>_sup_<user>, R39f S1) and office G2/G1 in scope (<id>_a_<user>). Fixed ids: never twice. */
  const q = j.cancelReq||{}, tid = j.technicianId||null, base = "creq_"+j.id+"_"+String(q.op||""), nid = base+(tid && q.techId && tid!==q.techId ? "_"+tid : "");
  if (!SAFE_ID.test(nid)) return {ok:false};
  let ok = true;
  if (tid && !skipTech){ const r = await notifyOnce(nid, creqTechMsg(j, q), {toUser:tid, jobId:j.id, fromId:q.byId||null, kind:"creq"}); ok = ok && !!r.ok; }
  const t = userById(tid);
  for (const u of creqAnswerersOf(j, q.byId)){
    if (u.id===tid) continue;
    const sup = !!j.supervisorId && u.id===j.supervisorId, id = sup ? base+"_sup_"+u.id : base+"_a_"+u.id; if (!SAFE_ID.test(id)) continue; /* R39f S1: per person */
    const r = await notifyOnce(id, sup && pzCantDecide(t, j) ? creqSupMsg(j, q, t) : creqAnsMsg(j, q, sup), {toUser:u.id, jobId:j.id, fromId:q.byId||null, kind:"creq"});
    ok = ok && !!r.ok;
  }
  return {ok};
}
/* Withdraw / answer notices to the technician and the other answerers (fixed ids <pfx>_<job>_<op>_<user>; not to oneself). */
async function creqTellAll(j, q, pfx, msg, who){
  const ids = [...new Set([j.technicianId||null].concat(creqAnswerersOf(j, q.byId).map(u=>u.id)))].filter(id=> id && id!==(who?.id||null));
  let ok = true;
  for (const id of ids){ const nid = pfx+"_"+j.id+"_"+String(q.op||"")+"_"+id; if (!SAFE_ID.test(nid)) continue;
    const r = await notifyOnce(nid, msg, {toUser:id, jobId:j.id, fromId:who?.id||null, kind:"creq"}); ok = ok && !!r.ok; }
  return ok;
}
/* Review R39d S5: after an office reassign — the new technician gets the open request / the waiting office cancel. */
async function ocxHandOver(j){
  if (!j || !j.technicianId) return;
  if (creqOpen(j)) await creqSendTech(j); else if (ocxPending(j)) await ocxSendTech(j);
}
/* A request / office-cancel notice whose job is no longer this person's (reassigned) or no longer waiting. */
function ocxNoticeGone(n){
  if (!n || !["creq","ocx"].includes(n.kind) || !n.toUser || n.toUser!==S.userId || !n.jobId || !/^(creq|ocx)_/.test(String(n.id||""))) return "";
  const j = jobById(n.jobId);
  if (!j || (j.technicianId!==S.userId && j.supervisorId!==S.userId && !ocxOffice(j) && !(ocxPending(j) && ocxTechId(j)===S.userId))) return "This job was reassigned or is no longer on your list — no action needed from you.";
  if (/^creq_/.test(String(n.id)) && !creqOpen(j)) return "This cancel request is no longer open (answered, withdrawn or submitted for review).";
  if (/^ocx_/.test(String(n.id)) && !ocxPending(j) && !ocxNeedsAck(j)) return "This office cancel was already answered or withdrawn.";
  return "";
}
/* The office form: cancel now (direct) or send the request. One form; what it does is shown and checked again at save. */
function officeCancelForm(j){
  if (!ocxCan(j) || needSignal()) return;
  const mode0 = ocxMode(j); if (mode0==="blocked"){ toast(OCX_BLOCKED_MSG, "bad"); return; }
  const tech = userById(j.technicianId), again = j.cancelReq && j.cancelReq.status==="rejected";
  /* R39g (gap closed): an unassigned job that was ever assigned waits for the LAST technician (ocxLastTech). */
  const last0 = ocxLastTech(j), lastT = userById(last0), lastTxt = !j.technicianId && last0 ? " (the last technician on this job — it is unassigned now)" : "";
  const pend0 = mode0==="direct" && !!last0 && last0!==S.userId;
  const none0 = mode0==="request" && !creqAnswerersOf(j, S.userId).length;
  const b = el(`<form class="pzform" data-online data-ocx="${mode0}">${modalHead(mode0==="direct" ? "Cancel job (office)" : again ? "Send a new cancel request" : "Ask the technician to cancel", j.refNumber+(tech?" · "+tech.name:" · unassigned"))}
    <div class="callout mt">${icon("info","sm")}<div>${mode0==="direct"
      ? (pend0 ? `Nothing was recorded on this job yet. It is stopped now (no field work on it), but it is NOT closed yet: ${esc(lastT?.name||"the technician")}${esc(lastTxt)} gets a message and must confirm “OK, I did not work on it” — then it closes. If they answer that work was already done, it becomes a cancel request. You see their answer here.`
        : tech ? "You are the assigned technician and nothing was recorded, so it is canceled now and closed." : last0 ? "You were the last technician on this job and nothing was recorded, so it is canceled now and closed." : "No technician is assigned and nothing was recorded, so it is canceled now and closed.")
      : `This job has started (${esc(tech?.name||"the technician")} reached the site or recorded something), so it is not canceled now. ${esc(tech?.name||"The technician")} gets your request${gasRules(j) ? " — on this gas job a G2 or G1 with a TSSA number who has the job answers it" : " and accepts or rejects it"}.${none0 ? "" : ` Who can answer: ${esc(creqNames(j, S.userId))}.`} It is never canceled without an answer; phone them if there is no answer.`}</div></div>
    ${none0 ? `<div class="callout bad mt" data-creqnone>${icon("alert","sm")}<div><b>${esc(creqNoneMsg(j))}</b> Nothing can be sent now.</div></div>` : ""}
    <div class="field mt"><label for="ocxR">Reason *</label><textarea id="ocxR" name="r" maxlength="400" placeholder="e.g. Customer called the office and canceled."></textarea>
      <div class="hint">The technician reads this. No customer phone numbers or gate codes here.</div></div>
    <div class="mf"><button type="button" class="btn" data-close>Back</button><button class="btn danger solid" data-ocxsave data-online ${none0?"disabled":""}>${icon("x","sm")} ${mode0==="direct" ? (pend0 ? "Cancel job" : "Cancel job now") : "Send cancel request"}</button></div></form>`);
  showModal(b);
  autoDraft(b, {jobId:j.id, name:"ocx", noConflict:true});
  onSubmit(b, ()=> once("status:"+j.id, async ()=>{
    const reason = b.r.value.trim(); if (!reason){ fieldErr(b.r, "Write the reason."); return; }
    const tech0 = j.technicianId||null;
    /* Fresh job, red tags, job records and this job's hazard reports — "started" is worked out on them now. */
    if (!(await freshJob(j, EDITABLE_READING_STATUSES))){ closeOverlay(); return; }
    if (!(await freshWork(j)) || !(await jobHzReportsFresh(j))) return;
    if (!ocxCan(j) || (j.technicianId||null)!==tech0){ toast(`${j.refNumber} was changed on another device (${j.canceled ? "canceled" : creqOpen(j) ? "a cancel request is already open" : (j.technicianId||null)!==tech0 ? "reassigned" : "it can no longer be canceled by you"}). Nothing was saved.`, "bad"); closeOverlay(); render(); return; }
    const mode = ocxMode(j);
    if (mode!==mode0){ toast(mode==="blocked" ? OCX_BLOCKED_MSG+" Nothing was saved." : mode==="request" ? `${j.refNumber} has started since you opened this form — it can't be canceled directly now. Nothing was saved; open it again to send a cancel request.` : `${j.refNumber} has changed since you opened this form. Nothing was saved; open it again.`, "bad"); closeOverlay(); render(); return; }
    /* R39e (owner answer): a request nobody but the sender could answer is not sent. */
    if (mode==="request" && !creqAnswerersOf(j, S.userId).length){ toast(creqNoneMsg(j)+" Nothing was sent.", "bad"); render(); return; }
    const who = me(), op = pzFormOp(b), last = ocxLastTech(j), pend = mode==="direct" && !!last && last!==(who?.id||null); let at = now(), out = null;
    const r = await pzTx(j, cur=>{
      out = null;
      const c = Object.assign({}, cur, {id:j.id});
      if (c.canceled || isClosed(c) || !EDITABLE_READING_STATUSES.includes(c.status)) return `${c.refNumber||j.refNumber} was changed on another device (now ${STATUS[c.status]?.label||c.status}${c.canceled?", canceled":""}). Nothing was saved.`;
      if ((c.technicianId||null)!==tech0 || ocxLastTech(c)!==last) return `${c.refNumber||j.refNumber} was reassigned on another device. Nothing was saved.`;
      if (creqOpen(c)) return `A cancel request for ${c.refNumber||j.refNumber} is already waiting (sent by ${c.cancelReq.by||"someone"}). Nothing was saved.`;
      if (!ocxOffice(c)) return "You can no longer cancel this job (role or teams changed). Nothing was saved.";
      if (ocxMode(c)!==mode) return `${c.refNumber||j.refNumber} has changed (it has started) — nothing was saved. Open it again.`;
      if (mode==="direct" && pend){
        /* R39e: waiting for the technician's answer — the status and any pause stay as they are (a withdraw restores the job). */
        out = {canceled:{office:true, op, reason:"Canceled by the office", details:reason, by:who?.name||"", byId:who?.id||null, at, status:c.status, techId:last, state:"awaiting_tech", ack:null, leave:{}}};
        return out;
      }
      if (mode==="direct"){
        const pz = c.paused && typeof c.paused==="object" ? {paused:null, lastPause:Object.assign({}, c.paused, {clearedAt:at, clearedBy:who?.name||"", clearedWhy:"canceled"})} : {};
        out = {canceled:{office:true, op, reason:"Canceled by the office", details:reason, by:who?.name||"", byId:who?.id||null, at, status:c.status, techId:last, state:"closed", ack:null, leave:{}}, status:"completed", closedAt:at};
        return Object.assign({}, out, pz);
      }
      const hist = c.cancelReq && typeof c.cancelReq==="object" ? objList(c.cancelReqHist).concat([c.cancelReq]).slice(-20) : objList(c.cancelReqHist);
      out = {cancelReq:{op, by:who?.name||"", byId:who?.id||null, at, reason, techId:tech0, status:"open"}, cancelReqHist:hist};
      return out;
    }, false, cur=>{
      const hit = mode==="direct" ? (!!cur.canceled && cur.canceled.op===op && cur.canceled.byId===(who?.id||null)) : (!!cur.cancelReq && cur.cancelReq.op===op && cur.cancelReq.byId===(who?.id||null));
      if (hit) at = mode==="direct" ? cur.canceled.at : cur.cancelReq.at; return hit; });
    if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad"); render(); return; }
    b._pzOp = null;
    draftDone(b); closeOverlay();
    let sent;
    if (mode==="direct" && pend){
      const tn = userById(last)?.name||"the technician";
      await pzLineOnce(j.id, "ocx_"+op, "edited", {eventAt:at, note:`Canceled by the office (${who?.name||"?"}) — waiting for ${tn}'s confirmation; field work stopped: ${reason}`});
      sent = await ocxSendTech(j);
      toast(`${j.refNumber} canceled — waiting for ${tn}'s confirmation. Field work on it is stopped; it closes when they confirm.${sent.ok ? "" : " The message could not be sent yet — phone them, then tap “Send the message again”."}`, sent.ok ? undefined : "bad");
    } else if (mode==="direct"){
      await pzLineOnce(j.id, "ocx_"+op, "status", {status:"completed", eventAt:at, note:`Canceled by the office (was ${STATUS[j.canceled?.status]?.label||j.canceled?.status||"?"}${tech0?", assigned to "+(userById(tech0)?.name||"?"):", unassigned"}): ${reason}`});
      toast(`${j.refNumber} canceled and closed.`);
    } else {
      await pzLineOnce(j.id, "creq_"+op, "edited", {eventAt:at, note:`Cancel requested by the office (${who?.name||"?"}): ${reason} — waiting for an answer`});
      sent = await creqSendTech(j);
      toast(`Cancel request sent for ${j.refNumber}. The job stays open until it is answered.${sent.ok ? "" : " A message could not be sent yet — phone the technician, then tap “Send the message again”."}`, sent.ok ? undefined : "bad");
    }
    render();
  }));
}
/* Reject: a written reason; the job stays open. */
function creqRejectForm(j){
  if (!creqAnswerer(j) || needSignal()) return;
  const op = j.cancelReq.op;
  const b = el(`<form class="pzform" data-online data-creqrej>${modalHead("Reject the cancel request", j.refNumber)}
    <div class="hint">The office asked: ${esc(j.cancelReq.reason||"")} (${esc(j.cancelReq.by||"")}, ${esc(fmtDate(j.cancelReq.at))})</div>
    <div class="field mt"><label for="crR">Why can't the job be canceled now? *</label><textarea id="crR" name="r" maxlength="400" placeholder="e.g. Gas leak found — I can't leave the site."></textarea></div>
    <div class="mf"><button type="button" class="btn" data-close>Back</button><button class="btn primary" data-creqrejsave data-online>Reject request</button></div></form>`);
  showModal(b);
  autoDraft(b, {jobId:j.id, name:"creqrej", noConflict:true});
  onSubmit(b, ()=> once("status:"+j.id, async ()=>{
    const why = b.r.value.trim(); if (!why){ fieldErr(b.r, "Write why the job can't be canceled now."); return; }
    const who = me(); let at = now();
    const r = await pzTx(j, cur=>{
      const c = Object.assign({}, cur, {id:j.id});
      if (!creqOpen(c) || c.cancelReq.op!==op) return CREQ_GONE_MSG;
      if (!creqAnswerer(c)) return gasRules(c) ? "Only a G2 or G1 with a TSSA certificate number who has this job (not the person who sent the request) can answer it. Nothing was saved." : "You can no longer answer this request (reassigned, or your role or licence changed). Nothing was saved.";
      return {cancelReq:Object.assign({}, c.cancelReq, {status:"rejected", answer:{by:who?.name||"", byId:who?.id||null, at, reason:why}})};
    }, false, cur=>{ const q = cur.cancelReq; const hit = !!q && q.op===op && q.status==="rejected" && (q.answer||{}).byId===(who?.id||null); if (hit) at = q.answer.at; return hit; });
    if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad"); closeOverlay(); render(); return; }
    draftDone(b); closeOverlay();
    await pzLineOnce(j.id, "creqrej_"+op, "edited", {eventAt:at, note:`Cancel request rejected by ${who?.name||"?"}: ${why}`});
    const nid = "creqrej_"+j.id+"_"+op;
    const n = SAFE_ID.test(nid) ? await notifyOnce(nid, `${who?.name||"The technician"} rejected the cancel request for ${j.refNumber}: ${why}. The job stays open.`, {toRole:"office", jobId:j.id, fromId:who?.id||null, kind:"creq"}) : {ok:false};
    toast(`Rejected — ${j.refNumber} stays open.${n.ok ? " The office was told." : " The office's message could not be sent — phone the office."}`, n.ok ? undefined : "bad"); render();
  }));
}
/* Withdraw the office's open request (the requester or an office person in scope). Nothing is canceled; kept as "withdrawn". */
async function creqWithdraw(j){
  return once("status:"+j.id, async ()=>{
    if (needSignal() || !creqWithdrawOk(j)) return;
    const q0 = Object.assign({}, j.cancelReq), op = q0.op;
    if (!(await confirmBox("Withdraw the cancel request?", `${j.refNumber}: the request is withdrawn and kept in the history. Nothing is canceled — the job stays as it is. The technician is told.`, "Withdraw request"))) return;
    const who = me(); let at = now();
    const r = await pzTx(j, cur=>{
      const c = Object.assign({}, cur, {id:j.id});
      if (!creqOpen(c) || c.cancelReq.op!==op) return CREQ_GONE_MSG;
      if (!creqWithdrawOk(c)) return "You can no longer withdraw this request (role or teams changed). Nothing was saved.";
      return {cancelReq:Object.assign({}, c.cancelReq, {status:"withdrawn", answer:{by:who?.name||"", byId:who?.id||null, at, withdrawn:true}})};
    }, false, cur=>{ const q = cur.cancelReq; const hit = !!q && q.op===op && q.status==="withdrawn" && (q.answer||{}).byId===(who?.id||null); if (hit) at = q.answer.at; return hit; });
    if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad"); render(); return; }
    await pzLineOnce(j.id, "creqwd_"+op, "edited", {eventAt:at, note:`Cancel request withdrawn by the office (${who?.name||"?"}) — nothing was canceled`});
    const ok = await creqTellAll(j, q0, "creqwd", `The office (${who?.name||"office"}) withdrew its cancel request for ${j.refNumber}. Nothing was canceled — the job stays as it is.`, who);
    toast(`Request withdrawn — ${j.refNumber} stays as it is.${ok ? " The technician was told." : " A message could not be sent — phone the technician."}`, ok ? undefined : "bad"); render();
  });
}
/* R39f S2: work for job j on this phone, without the office-cancel answer forms themselves (their typing is not field work). */
const OCX_FORM_NAMES = new Set(["ocx","ocxworked","ocxfor","creqrej"]);
function ocxPhoneWork(j){
  const p = draftPrefix(draftScope()), nm = k=>{ try{ return decodeURIComponent(k.slice(p.length).split("|")[1]||""); }catch(e){ return ""; } };
  const keys = [...new Set([...DRAFT_KEYS, ...DRAFT_PENDING.keys(), ...DRAFT_FAILED])];
  const typing = keys.some(k=> typeof k==="string" && k.startsWith(p) && !pendLogNid(p, k) && !k.endsWith(DRAFT_IDS) && draftJobOf(p, k)===j.id && !OCX_FORM_NAMES.has(nm(k)));
  return pzUnsent(j).filter(x=> x.k!=="typing" || typing);
}
/* R39e: the technician's two answers to a waiting office cancel, and the office's withdraw of it. */
async function ocxConfirm(j){
  return once("status:"+j.id, async ()=>{
    if (needSignal()) return;
    const op = j.canceled?.op;
    if (!(await confirmBox("OK, I did not work on it", `${j.refNumber}: you confirm that you did not work on this job and recorded nothing for it (also nothing waiting on your phone). The job is then closed as canceled by the office.`, "Confirm"))) return;
    if (!(await freshJob(j))) return;
    if (!ocxPending(j) || j.canceled.op!==op){ toast(OCX_GONE_MSG, "bad"); render(); return; }
    if (ocxTechId(j)!==S.userId){ toast("This job is no longer assigned to you — nothing was saved.", "bad"); render(); return; }
    if (!(await freshWork(j)) || !(await jobHzReportsFresh(j))) return;
    if (jobStarted(j)){ toast(OCX_STARTED_MSG, "bad"); render(); return; }
    /* R39f (review R39e S2; ROADMAP "Claude's choices after review R39e"): work kept on THIS phone for the job (unsaved form
       typing, a saved red tag / hazard report, a safety line or notice not sent) — not "did not work on it". R39g S3: field work
       can't be saved on this job while the cancel waits, so the toast does not say "save it". */
    { const left = ocxPhoneWork(j); if (left.length){ toast(`This phone still has work for ${j.refNumber} that was not sent: ${pzUnsentText(left)}. So it can't be “did not work on it” — tap “I already worked on it” and write what you did. Nothing was saved.`, "bad"); render(); return; } }
    const who = me(); let at = now();
    const r = await pzTx(j, cur=>{
      const c = cur.canceled;
      if (!ocxPending(cur) || c.op!==op) return OCX_GONE_MSG;
      if (ocxTechId(cur)!==S.userId) return "This job is no longer assigned to you — nothing was saved.";
      if (jobStarted(Object.assign({}, cur, {id:j.id}))) return OCX_STARTED_MSG;
      const p = {canceled:Object.assign({}, c, {state:"closed", ack:{by:who?.name||"", byId:who?.id||null, at, noWork:true}}), status:"completed", closedAt:at};
      if (cur.paused && typeof cur.paused==="object") Object.assign(p, {paused:null, lastPause:Object.assign({}, cur.paused, {clearedAt:at, clearedBy:who?.name||"", clearedWhy:"canceled"})});
      return p;
    }, false, cur=>{ const a = cur.canceled && cur.canceled.office===true && cur.canceled.op===op && cur.canceled.ack; const hit = !!a && a.byId===(who?.id||null); if (hit) at = a.at; return hit; });
    if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad"); render(); return; }
    await pzLineOnce(j.id, "ocxack_"+String(op||""), "status", {status:"completed", eventAt:at, note:`${who?.name||"The technician"} confirmed “OK, I did not work on it” — canceled by the office, closed`});
    const nid = "ocxack_"+j.id+"_"+String(op||"");
    const n = SAFE_ID.test(nid) ? await notifyOnce(nid, `${who?.name||"The technician"} confirmed: did not work on ${j.refNumber} — the office's cancel is done and the job is closed.`, {toRole:"office", jobId:j.id, fromId:who?.id||null, kind:"ocx"}) : {ok:false};
    toast(`Confirmed — ${j.refNumber} is closed as canceled.${n.ok ? " The office sees it." : " The office's message could not be sent — phone the office."}`, n.ok ? undefined : "bad"); render();
  });
}
function ocxWorkedForm(j){
  if (!ocxPending(j) || ocxTechId(j)!==S.userId || needSignal()) return;
  const op = j.canceled.op;
  const b = el(`<form class="pzform" data-online data-ocxworkedf>${modalHead("I already worked on this job", j.refNumber)}
    <div class="callout mt">${icon("info","sm")}<div>The office's cancel then becomes a cancel request: ${gasRules(j) ? "a G2 or G1 with a TSSA number who has this job answers it and records the state the appliance was left in" : "you answer it on the job (Accept records what happened)"}. Until then the job stays open and nothing is canceled.</div></div>
    <div class="field mt"><label for="owW">What did you do on this job? *</label><textarea id="owW" name="r" maxlength="400" placeholder="e.g. I was on site this morning, turned the furnace off and checked the burner."></textarea></div>
    <div class="mf"><button type="button" class="btn" data-close>Back</button><button class="btn primary" data-ocxworkedsave data-online>Send to the office</button></div></form>`);
  showModal(b);
  autoDraft(b, {jobId:j.id, name:"ocxworked", noConflict:true});
  onSubmit(b, ()=> once("status:"+j.id, async ()=>{
    const what = b.r.value.trim(); if (!what){ fieldErr(b.r, "Write what you did on this job."); return; }
    const who = me(); let at = now();
    const r = await pzTx(j, cur=>{
      const c = cur.canceled;
      if (!ocxPending(cur) || c.op!==op) return OCX_GONE_MSG;
      if (ocxTechId(cur)!==S.userId) return "This job is no longer assigned to you — nothing was saved.";
      const prevQ = cur.cancelReq && typeof cur.cancelReq==="object" ? [cur.cancelReq] : [];
      return {canceled:null, ocxHist:objList(cur.ocxHist).concat([Object.assign({}, c, {state:"tech_worked", answer:{by:who?.name||"", byId:who?.id||null, at, reason:what}})]).slice(-20),
        cancelReq:{op, by:c.by||"", byId:c.byId||null, at, reason:c.details||"", techId:ocxTechId(cur), status:"open", fromOffice:true, worked:{by:who?.name||"", byId:who?.id||null, at, what}},
        cancelReqHist:objList(cur.cancelReqHist).concat(prevQ).slice(-20)};
    }, false, cur=>{ const q = cur.cancelReq; const hit = !!q && q.op===op && !!q.worked && q.worked.byId===(who?.id||null); if (hit) at = q.worked.at; return hit; });
    if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad"); closeOverlay(); render(); return; }
    draftDone(b); closeOverlay();
    await pzLineOnce(j.id, "ocxworked_"+op, "edited", {eventAt:at, note:`${who?.name||"The technician"} answered the office's cancel: “I already worked on it” — ${what}. It is now a cancel request.`});
    const nid = "ocxworked_"+j.id+"_"+op;
    const n = SAFE_ID.test(nid) ? await notifyOnce(nid, `${who?.name||"The technician"} says work was already done on ${j.refNumber} — your cancel is now a cancel request${gasRules(j) ? " (a G2 or G1 answers it and records the site state)" : ""}.${j.technicianId ? "" : " The job is unassigned now — assign it so the request can be answered."}`, {toRole:"office", jobId:j.id, fromId:who?.id||null, kind:"creq"}) : {ok:false};
    await creqSendTech(j, true);
    toast(`Sent. ${j.refNumber} stays open; the office's cancel is now a cancel request.${creqAnswerer(j) ? " You can accept it on the job (record the site state)." : ""}${n.ok ? "" : " The office's message could not be sent — phone the office."}`, n.ok ? undefined : "bad"); render();
  }));
}
/* R39f (owner answer 3 after review R39e): the technician never answers a waiting office cancel (left the company, lost phone).
   A G2/G1 with a TSSA number who has the job in scope (office) or is its named supervisor — not the assigned technician (he has
   his own answer) — may confirm it after calling the technician or the customer. "How it was confirmed" is required; it closes
   under that person's name (ack.forTech). Refused when the fresh job shows it has started (then withdraw and send a request). */
/* R39g (owner answers after review R39f): only after the 30-minute no-answer point (ocxPendLate — also checked in the pzTx).
   Gas-rule job: a G2/G1 with a number in scope (office) or the named supervisor. Other jobs: any office person in scope (no
   licence). The sender may confirm too (ack.selfConfirm — shown quietly); others who may are named first (ocxForOthers). */
const ocxForWho = j=> ocxPending(j) && !!S.userId && !!me() && ocxTechId(j)!==S.userId && S.role!=="accountant" && (gasRules(j) ? safetyLicOk(me()) && (ocxOffice(j) || supOnJob(j)) : ocxOffice(j));
/* R39h S1 (ROADMAP "Claude's choices after review R39g"): the technician's account is turned off (left the company) — no wait. */
const ocxTechOff = j=> ocxPending(j) && userById(ocxTechId(j))?.active===false;
const ocxForOk = j=> ocxForWho(j) && (ocxPendLate(j) || ocxTechOff(j));
/* The OTHER people who could confirm it (not the sender, not the technician) — the same rule for another person. */
const ocxForOthers = j=> !ocxPending(j) ? [] : S.users.filter(u=> u && u.id && u.active!==false && u.role!=="accountant" && u.id!==j.canceled.byId && u.id!==ocxTechId(j)
  && (gasRules(j) ? safetyLicOk(u) && ((OFFICE_ROLES.includes(u.role) && jobInScopeFor(u, j)) || j.supervisorId===u.id) : OFFICE_ROLES.includes(u.role) && jobInScopeFor(u, j)));
const OCX_SELF_TXT = "Sent and confirmed by the same person";
const OCX_FOR_WAIT_MSG = "The technician still has time to answer — “Confirm for the technician” is possible 30 minutes after the cancel. Nothing was saved.";
const OCX_FOR_STARTED_MSG = "This job shows work or an On site step (it has started) — it can't be confirmed as not worked on. Withdraw the cancel and send a cancel request instead. Nothing was saved.";
function ocxConfirmForForm(j){
  if (!ocxForOk(j) || needSignal()) return;
  const op = j.canceled.op, tn = userById(ocxTechId(j))?.name || "the technician";
  /* R39g: the sender may confirm it too, but another person who may is preferred — named here; the record shows it. */
  const self0 = j.canceled.byId===S.userId, others = self0 ? ocxForOthers(j).map(u=>u.name||"?").join(", ") : "";
  const b = el(`<form class="pzform" data-online data-ocxforf>${modalHead("Confirm for the technician", j.refNumber+" · "+tn)}
    <div class="callout mt">${icon("info","sm")}<div>${esc(tn)} has not answered the office's cancel. Only if you have checked that nobody worked on this job (for example you called ${esc(tn)} or the customer), confirm it here: the job closes as canceled under <b>your</b> name, with how it was confirmed.</div></div>
    ${self0 ? `<div class="callout mt" data-ocxforself>${icon("info","sm")}<div>You sent this cancel yourself.${others ? ` Better: ask ${esc(others)} to confirm it.` : ""} If you confirm it yourself, the job record and the office's list show “${esc(OCX_SELF_TXT)}” with what you write here.</div></div>` : ""}
    <div class="field mt"><label for="ofH">How was it confirmed?${self0 ? " And why you confirm it yourself" : ""} *</label><textarea id="ofH" name="r" maxlength="400" placeholder="e.g. Called the customer: nobody came. Phoned ${esc(tn)}: did not go."></textarea></div>
    <div class="mf"><button type="button" class="btn" data-close>Back</button><button class="btn primary" data-ocxforsave data-online>Confirm and close</button></div></form>`);
  showModal(b);
  autoDraft(b, {jobId:j.id, name:"ocxfor", noConflict:true});
  onSubmit(b, ()=> once("status:"+j.id, async ()=>{
    const how = b.r.value.trim(); if (!how){ fieldErr(b.r, "Write how it was confirmed (e.g. called the customer)."); return; }
    if (!(await freshJob(j))) return;
    if (!ocxPending(j) || j.canceled.op!==op){ toast(OCX_GONE_MSG, "bad"); closeOverlay(); render(); return; }
    if (!ocxForOk(j)){ toast(ocxForWho(j) && !ocxPendLate(j) && !ocxTechOff(j) ? OCX_FOR_WAIT_MSG : "You can no longer confirm this cancel (reassigned, or your role, teams or licence changed). Nothing was saved.", "bad"); closeOverlay(); render(); return; }
    if (!(await freshWork(j)) || !(await jobHzReportsFresh(j))) return;
    if (jobStarted(j)){ toast(OCX_FOR_STARTED_MSG, "bad"); render(); return; }
    const who = me(), tid = ocxTechId(j), tech0 = j.technicianId||null; let at = now(), self = false, off = false;
    const r = await pzTx(j, cur=>{
      const c = cur.canceled, x = Object.assign({}, cur, {id:j.id});
      if (!ocxPending(cur) || c.op!==op) return OCX_GONE_MSG;
      if ((cur.technicianId||null)!==tech0 || ocxTechId(x)!==tid) return `${cur.refNumber||j.refNumber} was reassigned on another device. Nothing was saved.`;
      if (!ocxPendLate(x) && !ocxTechOff(x)) return OCX_FOR_WAIT_MSG;
      if (!ocxForOk(x)) return "You can no longer confirm this cancel (your role, teams or licence changed). Nothing was saved.";
      if (jobStarted(x)) return OCX_FOR_STARTED_MSG;
      self = !!c.byId && c.byId===(who?.id||null); off = !ocxPendLate(x) && ocxTechOff(x); /* R39i S2: early confirm, account turned off */
      const p = {canceled:Object.assign({}, c, {state:"closed", ack:Object.assign({by:who?.name||"", byId:who?.id||null, at, noWork:true, forTech:true, techId:tid, how}, self ? {selfConfirm:true} : {}, off ? {techOff:true} : {})}), status:"completed", closedAt:at};
      if (cur.paused && typeof cur.paused==="object") Object.assign(p, {paused:null, lastPause:Object.assign({}, cur.paused, {clearedAt:at, clearedBy:who?.name||"", clearedWhy:"canceled"})});
      return p;
    }, false, cur=>{ const a = cur.canceled && cur.canceled.office===true && cur.canceled.op===op && cur.canceled.ack; const hit = !!a && a.byId===(who?.id||null) && a.forTech===true; if (hit){ at = a.at; self = a.selfConfirm===true; off = a.techOff===true; } return hit; });
    if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad"); if (r.why===OCX_GONE_MSG) closeOverlay(); render(); return; }
    draftDone(b); closeOverlay();
    await pzLineOnce(j.id, "ocxack_"+String(op||""), "status", {status:"completed", eventAt:at, note:`${who?.name||"?"} confirmed the office's cancel for ${userById(tid)?.name||"the technician"} (no answer from the technician)${off ? " (account turned off)" : ""}${self ? " — "+OCX_SELF_TXT.toLowerCase() : ""} — how: ${how}. Closed.`});
    const nid = "ocxack_"+j.id+"_"+String(op||"");
    const n = SAFE_ID.test(nid) ? await notifyOnce(nid, `${who?.name||"Someone"} confirmed the cancel of ${j.refNumber} for ${userById(tid)?.name||"the technician"} (no answer from the technician): ${how}. The job is closed.`, {toRole:"office", jobId:j.id, fromId:who?.id||null, kind:"ocx"}) : {ok:false};
    const tnid = "ocxfor_"+j.id+"_"+String(op||"")+"_"+String(tid||"");
    if (tid && SAFE_ID.test(tnid)) await notifyOnce(tnid, `${who?.name||"The office"} confirmed for you that you did not work on ${j.refNumber} (${fmtDate(j.scheduledAt)}) — the office's cancel is done and the job is closed. If you did work on it, tell the office now.`, {toUser:tid, jobId:j.id, fromId:who?.id||null, kind:"ocxfor"});
    toast(`Confirmed — ${j.refNumber} is closed as canceled under your name.${n.ok ? "" : " The office's message could not be sent."}`, n.ok ? undefined : "bad"); render();
  }));
}
async function ocxWithdraw(j){
  return once("status:"+j.id, async ()=>{
    if (needSignal() || !ocxWithdrawOk(j)) return;
    const c0 = Object.assign({}, j.canceled), op = c0.op, tid0 = ocxTechId(j); /* R39g: also the last technician of an unassigned job */
    if (!(await confirmBox("Withdraw the cancel?", `${j.refNumber}: the office's cancel is withdrawn and kept in the history. The job goes back to how it was (${STATUS[j.status]?.label||j.status}). The technician is told.`, "Withdraw cancel"))) return;
    const who = me(); let at = now();
    const r = await pzTx(j, cur=>{
      const c = cur.canceled;
      if (!ocxPending(cur) || c.op!==op) return OCX_GONE_MSG;
      if (!ocxWithdrawOk(Object.assign({}, cur, {id:j.id}))) return "You can no longer withdraw this cancel (role or teams changed). Nothing was saved.";
      return {canceled:null, ocxHist:objList(cur.ocxHist).concat([Object.assign({}, c, {state:"withdrawn", withdrawn:{by:who?.name||"", byId:who?.id||null, at}})]).slice(-20)};
    }, false, cur=>{ const h = objList(cur.ocxHist).slice(-1)[0]; const hit = !cur.canceled && !!h && h.op===op && h.state==="withdrawn" && (h.withdrawn||{}).byId===(who?.id||null); if (hit) at = h.withdrawn.at; return hit; });
    if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad"); render(); return; }
    await pzLineOnce(j.id, "ocxwd_"+op, "edited", {eventAt:at, note:`Office cancel withdrawn by ${who?.name||"?"} — the job is back as it was`});
    const tid = tid0||null, nid = "ocxwd_"+j.id+"_"+op+"_"+String(tid||"");
    const n = tid && tid!==(who?.id||null) && SAFE_ID.test(nid) ? await notifyOnce(nid, `The office (${who?.name||"office"}) withdrew the cancel of ${j.refNumber} (${fmtDate(j.scheduledAt)}). ${j.technicianId===tid ? "The job is back on your list as before." : "It is not assigned to you now — nothing to do."}`, {toUser:tid, jobId:j.id, fromId:who?.id||null, kind:"ocx"}) : {ok:true};
    toast(`Cancel withdrawn — ${j.refNumber} is back as it was.${n.ok ? (tid ? " The technician was told." : "") : " The message could not be sent — phone the technician."}`, n.ok ? undefined : "bad"); render();
  });
}
/* "OK, received": the technician confirms an older (R39d) office cancel that was closed at once. */
async function ocxAck(j){
  return once("status:"+j.id, async ()=>{
    if (needSignal()) return;
    const who = me(), op = j.canceled?.op; let at = now();
    const r = await pzTx(j, cur=>{
      const c = cur.canceled;
      if (!c || c.office!==true || c.op!==op || c.state) return "This cancel was changed on another device. The screen has been refreshed — nothing was saved.";
      if (c.techId!==S.userId) return "This cancel is not addressed to you — nothing was saved.";
      if (c.ack) return `Already confirmed (${c.ack.by||""}, ${fmtDate(c.ack.at)}).`;
      return {canceled:Object.assign({}, c, {ack:{by:who?.name||"", byId:who?.id||null, at}})};
    }, false, cur=>{ const a = cur.canceled && cur.canceled.op===op && cur.canceled.ack; const hit = !!a && a.byId===(who?.id||null); if (hit) at = a.at; return hit; });
    if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, r.why.startsWith("Already") ? undefined : "bad"); render(); return; }
    await pzLineOnce(j.id, "ocxack_"+String(op||""), "edited", {eventAt:at, note:`${who?.name||"The technician"} confirmed the office's cancel (OK, received)`});
    const nid = "ocxack_"+j.id+"_"+String(op||"");
    if (SAFE_ID.test(nid)) await notifyOnce(nid, `${who?.name||"The technician"} confirmed: ${j.refNumber} canceled — OK, received.`, {toRole:"office", jobId:j.id, fromId:who?.id||null, kind:"ocx"});
    toast("Confirmed. The office sees it."); render();
  });
}
/* The job page: what the office, the technician and the job's supervisor see (null when nothing). */
function ocxBox(j){
  const w = el(`<div class="stack tight mt" data-ocxbox></div>`), c = j.canceled||{}, q = j.cancelReq;
  const btn = (txt, cls, fn, data)=>{ const x = el(`<button type="button" class="btn sm ${cls||""}" ${data||""} data-online>${txt}</button>`); x.addEventListener("click", withBusy(x, fn)); return x; };
  const tName = (userById(ocxPending(j) ? ocxTechId(j) : j.technicianId)?.name||"the technician")+(ocxTechOff(j) ? " (account turned off)" : "");
  if (ocxPending(j)){
    const office = ocxOffice(j);
    if (!!S.userId && ocxTechId(j)===S.userId){
      const box = el(`<div class="callout bad" data-ocxask>${icon("x","sm")}<div style="flex:1;min-width:0"><b>Canceled by the office — confirm</b> — ${esc(c.by||"")} · ${esc(fmtDate(c.at))}<div>Reason: ${esc(c.details||"")}</div><div class="hint">Do not go to this job; field work on it is stopped. If you already worked on it (also work still on your phone), tap “I already worked on it” — it then becomes a cancel request.</div><div class="hint" data-ocxnotehint>A note, hazard report or red tag you add on this job now counts as work on it — then only “I already worked on it” is possible.</div><div class="actionbar" style="margin-top:6px"></div></div></div>`);
      const act = $(".actionbar", box);
      act.appendChild(btn(`${icon("check","sm")} OK, I did not work on it`, "primary", ()=>ocxConfirm(j), "data-ocxok"));
      act.appendChild(btn(`${icon("pencil","sm")} I already worked on it`, "", ()=>ocxWorkedForm(j), "data-ocxworked"));
      w.appendChild(box);
    } else if (office || (!!j.supervisorId && j.supervisorId===S.userId)){
      const late = ocxPendLate(j);
      const box = el(`<div class="callout ${late?"bad":"warn"}" data-ocxwait>${icon("clock","sm")}<div style="flex:1;min-width:0"><b>Canceled — waiting for the technician's confirmation</b> (${esc(c.by||"")} · ${esc(fmtDate(c.at))})<div>Reason: ${esc(c.details||"")}</div>${late?`<div data-ocxlate><b>No answer for 30 min — phone the technician</b> (${esc(tName)}).</div>`:""}<div class="hint">Field work on it is stopped. It closes when ${esc(tName)} confirms “OK, I did not work on it”; if work was done, it becomes a cancel request.</div><div class="actionbar" style="margin-top:6px"></div></div></div>`);
      const act = $(".actionbar", box);
      if (office) act.appendChild(btn(`${icon("send","sm")} Send the message again`, "", async ()=>{ const r = await ocxSendTech(j); toast(r.ok ? "Message sent." : "Couldn't send it — phone the technician.", r.ok ? undefined : "bad"); }, "data-ocxresend"));
      if (ocxWithdrawOk(j)) act.appendChild(btn(`${icon("undo","sm")} Withdraw cancel`, "", ()=>ocxWithdraw(j), "data-ocxwd"));
      if (ocxForOk(j)) act.appendChild(btn(`${icon("check","sm")} Confirm for the technician`, "", ()=>ocxConfirmForForm(j), "data-ocxfor"));
      else if (ocxForWho(j) && !late) box.querySelector(".hint").insertAdjacentHTML("afterend", `<div class="hint" data-ocxforwait>If ${esc(tName)} does not answer within 30 minutes, open this job again then: “Confirm for the technician” will be here.</div>`); /* R39h S4: the page is not redrawn by a timer */
      if (ocxTechOff(j)){ const oth = ocxForOthers(j).map(u=>u.name||"?").join(", "); /* R39i S1: "possible now" only to someone who may confirm */
        box.querySelector(".hint").insertAdjacentHTML("afterend", `<div class="hint" data-ocxtechoff>${esc(tName)} can't answer. ${ocxForOk(j) ? "“Confirm for the technician” is possible now, without the 30-minute wait."
          : gasRules(j) ? `A G2/G1 with a TSSA number${oth ? ` (${esc(oth)})` : ""} can confirm it for them now.` : `Someone in the office${oth ? ` (${esc(oth)})` : ""} can confirm it for them now.`}</div>`); } /* R39h S1 */
      if (!act.children.length) act.remove();
      w.appendChild(box);
    }
  } else if (ocxIsOffice(j)){
    /* R39h S3 / R39i: the person it was confirmed for — R39j S4: or the technician who confirmed himself (no forTech) */
    const ackT = (c.ack && (c.ack.techId || (!c.ack.forTech && c.ack.byId))) || c.techId, mine = !!S.userId && ackT===S.userId, t = userById(ackT);
    const box = el(`<div class="callout bad" data-ocxdone>${icon("x","sm")}<div style="flex:1;min-width:0"><b>Job canceled by the office</b> — ${esc(c.by||"")} · ${esc(fmtDate(c.at))}<div>Reason: ${esc(c.details||"")}</div><div data-ocxack></div><div class="actionbar" data-ocxact style="margin-top:6px"></div></div></div>`);
    const ack = $("[data-ocxack]", box), act = $("[data-ocxact]", box);
    if (!c.techId) ack.textContent = "No technician was assigned.";
    else if (c.ack && c.ack.forTech) ack.innerHTML = `<b data-ocxacked data-ocxackfor>Confirmed for ${esc(t?.name||"the technician")} by ${esc(c.ack.by||"")} at ${esc(fmtDate(c.ack.at))}</b> (no answer from the technician)${c.ack.techOff ? " (account turned off)" : ""}. How: ${esc(c.ack.how||"")}${c.ack.selfConfirm ? `<div data-ocxself>${esc(OCX_SELF_TXT)} (${esc(c.ack.by||"")}). The written reason is above.</div>` : ""}`;
    else if (c.ack) ack.innerHTML = `<b data-ocxacked>${mine ? "You confirmed" : "Technician confirmed"}${c.ack.noWork ? " “OK, I did not work on it”" : ""} at ${esc(fmtDate(c.ack.at))}</b>${mine ? "" : ` (${esc(c.ack.by||t?.name||"")})`}.`;
    else if (c.techId===c.byId) ack.textContent = "You were the assigned technician.";
    else if (mine && ocxNeedsAck(j)) act.appendChild(btn(`${icon("check","sm")} OK, received`, "primary", ()=>ocxAck(j), "data-ocxok"));
    else if (ocxNeedsAck(j)){ ack.innerHTML = `<b data-ocxnoack>Not confirmed yet</b> by ${esc(t?.name||"the technician")} — phone them if they may be driving there.`;
      if (ocxOffice(j)) act.appendChild(btn(`${icon("send","sm")} Send the message again`, "", async ()=>{ const r = await ocxSendTech(j); toast(r.ok ? "Message sent." : "Couldn't send it — phone the technician.", r.ok ? undefined : "bad"); }, "data-ocxresend")); }
    if (!act.children.length) act.remove();
    if (mine || ocxOffice(j)) w.appendChild(box);
  }
  if (creqOpen(j) && ocxOffice(j)){
    const none = !creqAnswerersOf(j, q.byId).length, late = creqLate(j) && !none;
    const sAns = creqSupFor(j), supAns = sAns && creqAnswerersOf(j, q.byId).some(u=>u.id===sAns.id) ? sAns : null; /* R39j S1: the named supervisor can answer now */
    const box = el(`<div class="callout ${late?"bad":"warn"}" data-creqwait>${icon("clock","sm")}<div style="flex:1;min-width:0"><b>Cancel requested — waiting for technician</b> (since ${esc(fmtDate(q.at))}, ${esc(q.by||"")})<div>Reason: ${esc(q.reason||"")}</div>${q.worked ? `<div data-creqworked>${esc(q.worked.by||"The technician")} said work was already done: ${esc(q.worked.what||"")}</div>` : ""}${none ? `<div data-creqnone><b>${esc(creqNoneMsg(j))}</b> Withdraw it, or change the job so someone can answer.</div>` : late ? `<div data-creqlate><b>No answer for 30 min — phone the technician</b> (${esc(userById(j.technicianId)?.name||"")}).</div>` : ""}${none ? "" : `<div class="hint" data-creqwho>Who can answer: ${esc(creqNames(j, q.byId))}.</div>`}${creqAccNo(j) && !creqAnswerer(j) ? `<div class="hint" data-creqassignw>${none && !gasRules(j) && !j.technicianId ? "" : "No technician is assigned and work was done or recorded on this job, so it can't be accepted by someone who was not on site. "}Assign it to ${esc(creqAssignTo(j))}${supAns ? `, or ask ${esc(supAns.name||"?")} (the job's supervisor) to answer it` : ""}.</div>` : ""}<div class="hint">It is never canceled without an answer.</div><div class="actionbar" style="margin-top:6px"></div></div></div>`);
    const act = $(".actionbar", box);
    act.appendChild(btn(`${icon("send","sm")} Send the message again`, "", async ()=>{ const r = await creqSendTech(j); toast(r.ok ? "Message sent." : "Couldn't send it — phone the technician.", r.ok ? undefined : "bad"); }, "data-creqresend"));
    if (creqWithdrawOk(j)) act.appendChild(btn(`${icon("undo","sm")} Withdraw request`, "", ()=>creqWithdraw(j), "data-creqwd"));
    w.appendChild(box);
  }
  if (creqSees(j) || creqAnswerer(j)){
    const ans = creqAnswerer(j), t = userById(j.technicianId), names = creqNames(j, q.byId);
    const box = el(`<div class="callout warn" data-creqask>${icon("alert","sm")}<div style="flex:1;min-width:0"><b>The office asks to cancel this job</b> — ${esc(q.by||"")} · ${esc(fmtDate(q.at))}<div>Reason: ${esc(q.reason||"")}</div>${ans && gasRules(j) && jobStarted(j) ? `<div class="hint">Accept records the state the appliance was left in (left safe / OFF / unsafe with a red tag).</div>` : ""}<div class="actionbar" style="margin-top:6px"></div></div></div>`);
    const act = $(".actionbar", box);
    if (ans){
      if (creqAccNo(j)) act.appendChild(el(`<div class="hint" data-creqassign>${esc(creqAccNoMsg(j).replace(" Nothing was saved.", ""))}</div>`)); /* R39h W1 */
      else act.appendChild(btn(`${icon("check","sm")} Accept`, "danger", ()=>cancelJobForm(j, false, q.op), "data-creqaccept"));
      act.appendChild(btn(`${icon("x","sm")} Reject`, "", ()=>creqRejectForm(j), "data-creqreject"));
    } else act.appendChild(el(`<div class="hint" data-creqwho>${gasRules(j) && pzCantDecide(t, j)
      ? `A G3 cannot answer this alone — a G2 or G1 with a TSSA number answers it: ${names ? esc(names) : "nobody is available (tell the office)"}. Tell them now.`
      : gasRules(j) && !safetyLicOk(me()) ? esc(CANCEL_G2_MSG)+(names ? ` Who can answer: ${esc(names)}.` : "") : "You can't answer this request on this job (your licence does not fit it) — tell the office."}</div>`));
    w.appendChild(box);
  }
  if (creqSubmitted(j) && ocxOffice(j)){
    const a = q.answer||{};
    w.appendChild(el(`<div class="callout" data-creqsub>${icon("info","sm")}<div><b>Submitted for review instead</b> — the cancel request (${esc(q.by||"")}, ${esc(fmtDate(q.at))}) was not answered; ${esc(a.by||"the technician")} submitted the job${a.at ? " "+esc(fmtDate(a.at)) : ""}. The reviewer decides; the request can no longer be answered.</div></div>`));
  }
  if (q && q.status==="rejected" && ocxOffice(j) && !j.canceled && !isClosed(j)){
    const a = q.answer||{};
    w.appendChild(el(`<div class="callout warn" data-creqrejected>${icon("x","sm")}<div><b>Cancel request rejected</b> by ${esc(a.by||"")} · ${esc(fmtDate(a.at))}<div>Their reason: ${esc(a.reason||"")}</div><div class="hint">The job stays open. You may send a new request.</div></div></div>`));
  }
  if (ocxCan(j)){
    const m = ocxMode(j);
    if (m==="blocked") w.appendChild(el(`<div class="hint" data-ocxblocked>${esc(OCX_BLOCKED_MSG)}</div>`));
    else { const row = el(`<div class="actionbar pzbar"></div>`);
      row.appendChild(btn(`${icon("x","sm")} ${m==="direct" ? "Cancel job" : q && q.status==="rejected" ? "Send a new cancel request" : "Ask the technician to cancel"}`, "danger", ()=>officeCancelForm(j), `data-ocxbtn="${m}"`));
      w.appendChild(row); }
  }
  return w.children.length ? w : null;
}
const creqPill = j=>{ if (!ocxOffice(j)) return "";
  if (ocxPending(j)) return ocxPendLate(j) ? `<span class="pill bad" data-creqpill>No answer 30 min — phone</span>` : `<span class="pill warn" data-creqpill>Cancel not confirmed</span>`;
  if (creqOpen(j)) return !creqAnswerersOf(j, j.cancelReq.byId).length ? `<span class="pill warn" data-creqpill>Cancel request: nobody can answer</span>` : creqLate(j) ? `<span class="pill bad" data-creqpill>No answer 30 min — phone</span>` : `<span class="pill warn" data-creqpill>Cancel requested</span>`;
  if (j.cancelReq && j.cancelReq.status==="rejected" && !j.canceled && !isClosed(j)) return `<span class="pill warn" data-creqpill>Cancel rejected</span>`;
  if (ocxNeedsAck(j)) return `<span class="pill warn" data-creqpill>Cancel not confirmed</span>`;
  return ""; };
/* Home: the technician's / supervisor's cards and the office's reminders (worked out when drawn). */
function ocxHomeItems(){
  const out = [];
  /* R39g: the job's named G2/G1 supervisor (field role) may confirm a waiting cancel for the technician after 30 min. */
  if (!OFFICE_ROLES.includes(S.role)) S.jobs.filter(j=> ocxForOk(j)).forEach(j=> out.push({c:"warn", ic:"clock", t:`${j.refNumber}: canceled by the office, ${ocxPendLate(j) ? "no answer for 30 min" : "technician's account turned off"}`, s:`${userById(ocxTechId(j))?.name||"The technician"} has not confirmed — you supervise this job and can confirm it for them`, go:()=>openJob(j.id)}));
  S.jobs.filter(j=> ocxPending(j) && ocxTechId(j)===S.userId).forEach(j=> out.push({c:"bad", ic:"x", t:`${j.refNumber}: canceled by the office — confirm`, s:`${j.canceled.by||""} · ${fmtDate(j.canceled.at)} — ${j.canceled.details||""}`, go:()=>openJob(j.id)}));
  S.jobs.filter(j=> ocxNeedsAck(j) && j.canceled.techId===S.userId).forEach(j=> out.push({c:"bad", ic:"x", t:`${j.refNumber}: job canceled by the office — tap “OK, received”`, s:`${j.canceled.by||""} · ${fmtDate(j.canceled.at)} — ${j.canceled.details||""}`, go:()=>openJob(j.id)}));
  S.jobs.filter(creqSees).forEach(j=> out.push({c:"warn", ic:"alert", t:`${j.refNumber}: the office asks to cancel`, s:`${j.cancelReq.reason||""} — ${creqAnswerer(j) ? "accept or reject" : "a G2 or G1 must answer"}`, go:()=>openJob(j.id)}));
  if (OFFICE_ROLES.includes(S.role)){
    /* R39g: after 30 min, a person who may "Confirm for the technician" and did not send it is told so here first (no notice). */
    const forTxt = j=> ocxForOk(j) && j.canceled.byId!==S.userId ? " · you can confirm it for the technician" : "";
    visibleJobs().filter(j=> ocxPending(j) && ocxOffice(j) && ocxTechId(j)!==S.userId).forEach(j=> out.push(ocxPendLate(j)
      ? {c:"bad", ic:"clock", t:`${j.refNumber}: canceled, no answer for 30 min — phone the technician`, s:`${fmtDate(j.canceled.at)} · ${userById(ocxTechId(j))?.name||""}${forTxt(j)}`, go:()=>openJob(j.id)}
      : {c:"warn", ic:"clock", t:`${j.refNumber}: canceled — waiting for ${userById(ocxTechId(j))?.name||"the technician"}'s confirmation${ocxTechOff(j) ? " (account turned off)" : ""}`, s:`since ${fmtDate(j.canceled.at)} — phone them if they may be driving there${forTxt(j)}`, go:()=>openJob(j.id)}));
    visibleJobs().filter(j=> creqOpen(j) && ocxOffice(j) && !creqSees(j)).forEach(j=>{
      const none = !creqAnswerersOf(j, j.cancelReq.byId).length, me2 = creqAnswerer(j) ? (creqAccNo(j) ? ` · assign it to ${creqAssignTo(j)}` : " · you can accept or reject it") : "";
      out.push(none ? {c:"warn", ic:"alert", t:`${j.refNumber}: cancel request — nobody can answer it`, s:`Withdraw it, or reassign the job / name a G2 or G1 supervisor`, go:()=>openJob(j.id)}
        : creqLate(j) ? {c:"bad", ic:"clock", t:`${j.refNumber}: no answer for 30 min — phone the technician`, s:`Cancel requested ${fmtDate(j.cancelReq.at)} · ${userById(j.technicianId)?.name||""}${me2}`, go:()=>openJob(j.id)}
        : {c:"warn", ic:"clock", t:`${j.refNumber}: cancel requested — waiting for an answer`, s:`since ${fmtDate(j.cancelReq.at)} · ${userById(j.technicianId)?.name||""}${me2}`, go:()=>openJob(j.id)}); });
    visibleJobs().filter(j=> ocxOffice(j) && j.cancelReq && j.cancelReq.status==="rejected" && !j.canceled && !isClosed(j) && Date.now()-ts((j.cancelReq.answer||{}).at) < DAY).forEach(j=> out.push({c:"warn", ic:"x", t:`${j.refNumber}: cancel request rejected`, s:`${(j.cancelReq.answer||{}).by||""}: ${(j.cancelReq.answer||{}).reason||""}`, go:()=>openJob(j.id)}));
    visibleJobs().filter(j=> ocxOffice(j) && ocxNeedsAck(j) && Date.now()-ts(j.canceled.at) < DAY).forEach(j=> out.push({c:"warn", ic:"x", t:`${j.refNumber}: canceled — not confirmed yet by ${userById(j.canceled.techId)?.name||"the technician"}`, s:`${fmtDate(j.canceled.at)} — phone them if they may be driving there`, go:()=>openJob(j.id)}));
  }
  return out;
}
