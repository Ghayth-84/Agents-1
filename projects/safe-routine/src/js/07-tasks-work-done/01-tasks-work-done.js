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
    <div class="hint mt">${edit?"The earlier version is kept in the history.":isSolo()?"You close it yourself with “Finish & close” — the closing checklist still applies and safety items can't be skipped.":"The job goes to review (owner, Team Leader or the job's named supervisor)."}</div>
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
    draftDone(b); closeOverlay(); playChime("alert"); toast("Sent for review as canceled."); render(); afterSave();
  }));
}
