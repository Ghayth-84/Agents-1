/* ------------------------------ PROJECTS round P4: CLOSE, BILLING, REOPEN, INACTIVE, MOVE A JOB ------------------------------
   ROADMAP "Jobs and Projects" (Q2, Q3, Q4, Q8, Q13, "P4 decisions" D1–D10, W5, W6) + reports/PROJECTS-PLAN.md.
   New flat project fields (verifyWrite / MemDB update are shallow): reopenedAt / reopenedBy / reopenedById / reopenReason /
   reopenRole, reopenSeenAt / reopenSeenById, inactiveAt / inactiveBy / inactiveById / inactiveReason, reactivatedAt /
   reactivatedBy / reactivatedById / reactivateReason, lastOp (the form's operation id, so a retry after "no answer" is
   recognised: every projTx mk checks cur.lastOp===op FIRST — checker fix W4). The existing fields status / active / billing* /
   closed* are reused ("inactive" = active:false — no new status). New flat JOB field: pjMoveOp (the move's operation id, read by
   pzTx's `late` argument — W3). History goes to the Audit log (auditAdd), old → new.
   - Close (can.closeProject = the project editors): only when EVERY job of the project is closed (a FRESH read of all jobs; jobs
     outside this person's scope are only counted). A canceled job still waiting for the technician is not closed (Q13). Never
     changes a job. A project with no jobs may close (D6). An open red tag on an appliance of the project = a warning only (D10).
     An inactive project whose jobs are all closed may be closed directly (W6: it becomes "closed", active again). The jobs are
     read again after the write (a job added on another device at the same moment is reported — a server rule is needed later).
   - Billing (Q8, D5): the owner, the accountant, Solo on own projects. Any status. TODO Payments step 1: lock once invoiced.
   - Reopen (Q4, D4): owner or dispatcher in edit scope; Solo own projects. Reason required. A DISPATCHER reopen leaves a mark
     for the owner (on the project and the Projects list) until the owner taps "Seen" (D7) and sends ONE owner notice
     (notifyOnce "pjro_"+op, toRole owner) with no project name. Technicians never see any of this.
   - Inactive / reactivate (Q3, D3): the project editors, reason required; only an OPEN project can be made inactive.
   - Move a JOB into / out of / between projects (Q2, D1, D2, D8, D9, W1–W3, W5): office only (can.createJob + can.editJob — a
     named supervisor outside their teams may NOT move it; the accountant and technicians never; Solo: own jobs between own
     projects), can.editProject on the source, can.editProject + projEditable on the FRESH target. A Solo-made project is never a
     target for anyone but Solo (owner, after the P4 review: "a Solo project stays that Solo's own"). A move that would SWITCH the
     customer is refused while the job waits for review or the job / its appliance has an open red tag (the job form's rule and
     message; owner, after the P4 review); a move that keeps the customer stays allowed.
     Refused for a closed job, a job whose office cancel waits for the technician, a closed or inactive target; allowed out of an
     inactive source. Into a project with another paying customer: the job's customer switches after a confirm step (old and new
     shown); the appliance and its red tags are NOT changed (said on the confirm step); an office-only line goes in the job's
     timeline. Out of a project: unit label and resident name / phone are cleared (logged without the values). Between two
     projects (any paying customer): unit label and resident name / phone are KEPT and move with the job (owner, after the P4
     review — no deletion until the lawyer answers B15); the confirm step says so. Written through
     pzTx (called, never changed) with the once("status:"+id) lock. No notice to the technician. Entry points: the job page
     "Project…" button and the "Move…" button on each job row of the project page (not the job form).
   All forms are online only. Follow-ups (audit lines, the owner notice, the timeline line) run once per form (_audited /
   _noted guards; the notice and the timeline line also have fixed ids). */
can.closeProject = p=> can.editProject(p);
can.reopenProject = p=> !!p && (S.role==="owner" || S.role==="dispatcher" || isSolo()) && projEditScope(p);
can.billProject = p=> !!p && !!S.userId && (S.role==="owner" || S.role==="accountant" || (isSolo() && projEditScope(p)));
can.inactiveProject = p=> can.editProject(p);
/* D7: the owner's mark after a dispatcher reopened a project — until the owner taps "Seen". */
const projReopenMark = p=> !!p && p.reopenRole==="dispatcher" && !!p.reopenedAt && !p.reopenSeenAt;
const pjName = p=> (p && p.name) || "(no name)";
/* The local copy of the project = the server copy + what was just written. */
function pjApply(id, r){
  let rec = projectById(id); if (!rec){ rec = {id}; S.projects.push(rec); }
  Object.keys(rec).forEach(k=>{ if (k!=="id") delete rec[k]; }); Object.assign(rec, r.cur||{}, r.patch||{});
  return rec;
}
/* One project write from a form: W4 — our own earlier write (lastOp) is recognised BEFORE any status check, so a retry after a
   timeout is never refused; then check(fresh) → a refusal message or null; then the patch. Returns null (a toast was shown) or
   {rec, late, cur}. late = the earlier try had already arrived (nothing written now). onStop (optional): called after a refusal
   (nothing was written), so the form can unlock its inputs (review item 8). */
async function pjWrite(p, op, check, mkPatch, onStop){
  const r = await projTx(p.id, cur=>{
    if (cur.lastOp===op) return {};
    const fresh = Object.assign({}, cur, {id:p.id});
    const stop = check(fresh); if (stop) return {stop};
    return {patch:Object.assign(mkPatch(fresh), {lastOp:op})};
  });
  if (r.gone){ toast("This project no longer exists.", "bad"); render(); return null; }
  if (r.stop){ toast(r.stop, "bad"); if (onStop) onStop(); return null; }
  if (!r.ok) return null;
  const late = !r.patch;
  return {rec:pjApply(p.id, r), late, cur:r.cur||{}};
}
/* The jobs of a project, read FRESH from the server (null = couldn't read). */
async function pjFreshJobs(pid){
  try{ const js = await writeLimit(db.collection("jobs").get());
    return js.docs.filter(d=>SAFE_ID.test(String(d.id))).map(d=>Object.assign({id:d.id}, (typeof d.data==="function" ? d.data() : null)||{})).filter(j=>j.projectId===pid); }
  catch(e){ console.error("project jobs read failed", e); return null; }
}
/* Open jobs of the project: the refs of the ones this person may see, and only a number for the others (Q11 a). The scope is
   checked on each (fresh) record itself — the same rule as visibleJobs — so a job not yet synced to this phone is not counted
   as "outside your teams" (review item 5). */
const pjSees = j=> isField() ? j.technicianId===S.userId : jobInScope(j);
function pjOpenSplit(jobs){
  const open = jobs.filter(j=>!isClosed(j));
  return {mine:open.filter(pjSees).sort(byTime), out:open.filter(j=>!pjSees(j)).length, n:open.length};
}
const pjOpenText = s=> `${s.n} job(s) of this project ${s.n===1?"is":"are"} not closed yet${s.mine.length?": "+s.mine.slice(0, 10).map(j=>j.refNumber||j.id).join(", ")+(s.mine.length>10?"…":""):""}${s.out?`${s.mine.length?" and":" —"} ${s.out} outside your teams`:""}. A project can close only when every job in it is closed (a canceled job waiting for the technician's confirmation is not closed yet).`;
/* D10: open red tags on the project's jobs or their appliances (a warning only — the red tags stay open). */
function pjOpenTags(jobs){
  const ids = new Set(jobs.map(j=>j.id)), eq = new Set(jobs.map(j=>j.equipmentId).filter(Boolean));
  return openHazards(h=> (h.jobId && ids.has(h.jobId)) || (h.equipmentId && eq.has(h.equipmentId))).length;
}

/* ---- Close ---- */
function projCloseForm(p){
  if (!roleGate(!!p && can.closeProject(p) && p.status!=="closed", projViewOnly(p) ? PROJ_VIEW_ONLY : "You can't close this project.")) return;
  if (needSignal()) return;
  const jobs = projJobs(p), s = pjOpenSplit(jobs), tags = pjOpenTags(jobs);
  const b = el(`<form data-online data-pjclose="${esc(p.id)}">${modalHead("Close project — "+pjName(p), "A closed project is read-only. Its jobs are not changed.")}
    <div class="stack"><div data-pjclosestate>${s.n ? `<div class="callout bad" data-pjcloseopen>${icon("alert","sm")}<div>${esc(pjOpenText(s))}</div></div>`
      : `<div class="callout" data-pjcloseok>${icon("check","sm")}<div>${jobs.length ? `All ${jobs.length} job(s) of this project are closed.` : "This project has no jobs."}${p.active===false ? " It is inactive now; closing makes it a closed project." : ""}</div></div>`}</div>
    <div data-pjclosetags>${tags ? `<div class="callout warn" data-pjtagwarn>${icon("tag","sm")}<div><b>${tags} open red tag${tags===1?"":"s"}</b> on appliances of this project. Closing does not remove a red tag — it stays open on the appliance until it is cleared.</div></div>` : ""}</div>
    <div class="hint">The jobs are checked again on the server when you press Close. Saved to the Audit log.</div></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online data-pjclosesave ${s.n?"disabled":""}>${icon("check","sm")} Close project</button></div></form>`);
  showModal(b);
  onSubmit(b, ()=> projOnce(p.id, async ()=>{
    if (!roleGate(can.closeProject(p), "You can't close this project.")) return;
    /* Review item 7: a retry whose earlier try already reached the server (lastOp) is recognised BEFORE the job pre-check, so a
       job changed since then can't refuse it (pjWrite then finds lastOp and writes nothing). */
    const op0 = b._pzOp && b._pzOp.u===(S.userId||null) ? b._pzOp.op : null;
    let landed = false;
    if (op0){ const c0 = await createCheck("projects/"+p.id); landed = c0.state==="yes" && (c0.data||{}).lastOp===op0; }
    const fresh = await pjFreshJobs(p.id);
    if (!fresh && !landed){ toast("Couldn't check the project's jobs. Nothing was saved.", "bad"); return; }
    const f = pjOpenSplit(fresh||[]);
    if (f.n && !landed){ $("[data-pjclosestate]", b).innerHTML = `<div class="callout bad" data-pjcloseopen>${icon("alert","sm")}<div>${esc(pjOpenText(f))}</div></div>`; $("[data-pjclosesave]", b).disabled = true; toast(pjOpenText(f)+" Nothing was saved.", "bad"); return; }
    const op = pzFormOp(b), who = me(), at = now(), nt = pjOpenTags(fresh||[]);
    if (!b._was || b._was.op!==op) b._was = {op, active:p.active!==false};
    const w = await pjWrite(p, op, c=>{
      if (!can.closeProject(c)) return projViewOnly(c) ? PROJ_VIEW_ONLY : "This project is no longer in your teams — nothing was saved.";
      if (c.status==="closed") return "This project was closed meanwhile (on another device) — nothing was saved.";
      /* S1: the pre-read saw our earlier try (so the job check was skipped), but the project was written again since — refuse. */
      if (landed) return "This project was changed on another device — open it again and retry.";
      return null;
    }, ()=>({status:"closed", active:true, closedAt:at, closedBy:who?.name||"", closedById:S.userId||null}));
    if (!w) return;
    if (!w.late) b._was.active = w.cur.active!==false;
    if (b._audited!==op){ if (await auditAdd({type:"project", projectId:p.id, what:`Project closed — ${pjName(w.rec)}: ${b._was.active?"open":"inactive"} → closed.${nt?` Warning shown: ${nt} open red tag${nt===1?"":"s"} on its appliances.`:""}`})) b._audited = op; }
    b._pzOp = null; closeOverlay();
    /* Re-check after the write: a job added on another device at the same moment (the job form reads the project fresh, so the
       window is small; the real server must refuse it — SERVER RULES). */
    const after = await pjFreshJobs(p.id), a = after ? pjOpenSplit(after) : null;
    if (a && a.n){ toast(`Project closed, but ${pjOpenText(a).replace(/ A project can close.*$/, "")} — added or reopened on another device at the same moment. Reopen the project to work on it.`, "bad", 15000);
      await auditAdd({type:"project", projectId:p.id, what:`Project ${pjName(w.rec)} closed while ${a.n} job(s) in it were not closed (changed on another device at the same moment).`}); }
    else toast(w.late ? "Project closed (an earlier try had already reached the server)." : "Project closed.");
    render();
  }));
}

/* ---- Billing ---- */
function projBillingForm(p){
  if (!roleGate(can.billProject(p), "Only the owner or the accountant can change the billing choice.")) return;
  if (needSignal()) return;
  let cur0 = Object.hasOwn(PROJ_BILLING, p.billing) ? p.billing : "project";
  const b = el(`<form data-online data-pjbill="${esc(p.id)}">${modalHead("Billing — "+pjName(p), "How this project is invoiced. Saved to the Audit log (old → new).")}
    <div class="field"><label for="pjBill">Billing *</label><select id="pjBill" name="billing">${Object.entries(PROJ_BILLING).map(([k,l])=>`<option value="${k}" ${k===cur0?"selected":""}>${esc(l)}</option>`).join("")}</select>
      <div class="hint">Can be changed while nothing is invoiced yet (invoices come in a later step).</div></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online data-pjbillsave>Save</button></div></form>`);
  showModal(b);
  onSubmit(b, ()=> projOnce(p.id, async ()=>{
    if (!roleGate(can.billProject(p), "Only the owner or the accountant can change the billing choice.")) return;
    const v = b.billing.value; if (!Object.hasOwn(PROJ_BILLING, v)){ fieldErr(b.billing, "Choose how the project is invoiced."); return; }
    if (v===cur0 && !b._tried){ closeOverlay(); return; }
    const op = pzFormOp(b), who = me(), at = now();
    if (!b._was || b._was.op!==op) b._was = {op, billing:cur0};
    /* After a try the choice is locked (a retry sends the same change with the same operation id). */
    b._tried = true; b.billing.disabled = true;
    let seen = null; /* the server's billing at the last check (S2: after a refusal it becomes the form's "current" value) */
    const w = await pjWrite(p, op, c=>{
      seen = Object.hasOwn(PROJ_BILLING, c.billing) ? c.billing : "project";
      if (!can.billProject(c)) return "Only the owner or the accountant can change the billing choice — nothing was saved.";
      if ((Object.hasOwn(PROJ_BILLING, c.billing) ? c.billing : "project")===v) return `The billing is already “${PROJ_BILLING[v]}” (changed on another device) — nothing was saved.`;
      return null;
    }, c=>{ b._was.billing = Object.hasOwn(PROJ_BILLING, c.billing) ? c.billing : "project"; return {billing:v, billingAt:at, billingBy:who?.name||"", billingById:S.userId||null}; },
    ()=>{ b._tried = false; b.billing.disabled = false; b._pzOp = null; if (seen) cur0 = seen; }); /* refused: nothing written — the choice is free again */
    if (!w) return;
    if (b._audited!==op){ if (await auditAdd({type:"project", projectId:p.id, what:`Billing changed — ${pjName(w.rec)}: ${PROJ_BILLING[b._was.billing]} → ${PROJ_BILLING[v]}.`})) b._audited = op; }
    b._pzOp = null; closeOverlay(); toast("Billing saved."); render();
  }));
}

/* ---- Reopen (reason required) + the owner's "Seen" ---- */
function projReopenForm(p){
  if (!roleGate(!!p && can.reopenProject(p) && p.status==="closed", "Only the owner or a dispatcher can reopen this project.")) return;
  if (needSignal()) return;
  const disp = S.role==="dispatcher";
  const b = el(`<form data-online data-pjreopen="${esc(p.id)}">${modalHead("Reopen project — "+pjName(p), "The project becomes open again. Saved to the Audit log.")}
    <div class="field"><label for="pjReR">Why is it reopened? *</label><textarea id="pjReR" name="r" maxlength="400" placeholder="e.g. The property manager asked for two more units."></textarea>
      <div class="hint">Office only. Not shown to technicians.</div></div>
    ${disp?`<div class="hint" data-pjrehint>The owner is told (a notice and a mark on the project until they tap “Seen”).</div>`:""}
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online data-pjreopensave>Reopen</button></div></form>`);
  showModal(b);
  onSubmit(b, ()=> projOnce(p.id, async ()=>{
    if (!roleGate(can.reopenProject(p), "Only the owner or a dispatcher can reopen this project.")) return;
    const reason = b.r.value.trim(); if (!reason){ fieldErr(b.r, "Write why the project is reopened."); return; }
    const op = pzFormOp(b), who = me(), at = now(), role = S.role;
    b.r.readOnly = true; /* a retry sends the same reason with the same operation id */
    const w = await pjWrite(p, op, c=>{
      if (!can.reopenProject(c)) return "You can no longer reopen this project (role or teams changed) — nothing was saved.";
      if (c.status!=="closed") return "This project is not closed any more (reopened on another device) — nothing was saved.";
      return null;
    }, ()=>({status:"open", closedAt:null, closedBy:null, closedById:null, reopenedAt:at, reopenedBy:who?.name||"", reopenedById:S.userId||null, reopenReason:reason, reopenRole:role, reopenSeenAt:null, reopenSeenById:null}),
    ()=>{ b.r.readOnly = false; b._pzOp = null; }); /* refused: nothing written — the reason can be edited again */
    if (!w) return;
    if (b._audited!==op){ if (await auditAdd({type:"project", projectId:p.id, what:`Project reopened — ${pjName(w.rec)}: closed → open (by the ${ROLE_LABELS[w.rec.reopenRole]||w.rec.reopenRole||"?"}). Reason: ${w.rec.reopenReason||reason}`})) b._audited = op; }
    let told = true;
    if (w.rec.reopenRole==="dispatcher" && b._noted!==op){
      /* S3: the notice may be lost if the page closes now — the mark on the project stays until the owner taps "Seen". No project
         name in the notice (Q10, D7). */
      const nid = "pjro_"+op;
      const n = SAFE_ID.test(nid) ? await notifyOnce(nid, "A project was reopened by a dispatcher. Open it to see which one and why.", {toRole:"owner", projectId:p.id, kind:"pjro", fromId:S.userId||null}) : {ok:false};
      if (n.ok) b._noted = op; else told = false;
    }
    b._pzOp = null; closeOverlay();
    toast(`Project reopened.${told ? "" : " The owner's notice could not be sent yet — the mark on the project stays until the owner sees it."}`, told ? undefined : "bad"); render();
  }));
}
const PJ_SEEN_OP = new Map();
async function projSeenReopen(p){
  return projOnce(p&&p.id, async ()=>{
    if (!roleGate(!!p && S.role==="owner" && projReopenMark(p), "Only the owner marks a reopen as seen.")) return;
    if (needSignal()) return;
    const k = p.id+"|"+(S.userId||""), op = PJ_SEEN_OP.get(k) || uid("op"); PJ_SEEN_OP.set(k, op);
    const at = now();
    const w = await pjWrite(p, op, c=>{
      if (S.role!=="owner") return "Only the owner marks a reopen as seen.";
      if (!projReopenMark(c)){ return "Already marked as seen (on another device)."; }
      return null;
    }, ()=>({reopenSeenAt:at, reopenSeenById:S.userId||null}));
    if (!w){ render(); return; }
    PJ_SEEN_OP.delete(k);
    await auditAdd({type:"project", projectId:p.id, what:`The owner saw that ${w.rec.reopenedBy||"a dispatcher"} reopened ${pjName(w.rec)}.`});
    toast("Marked as seen."); render();
  });
}

/* ---- Inactive / reactivate (reason required) ---- */
function projInactiveForm(p, on){
  const ok = !!p && can.inactiveProject(p) && (on ? p.status!=="closed" && p.active!==false : p.active===false);
  if (!roleGate(ok, projViewOnly(p) ? PROJ_VIEW_ONLY : on ? "Only an open project you can edit can be made inactive." : "You can't reactivate this project.")) return;
  if (needSignal()) return;
  const b = el(`<form data-online data-pjinactive="${on?"1":"0"}">${modalHead((on?"Make inactive — ":"Reactivate — ")+pjName(p), on ? "Hidden under the “Inactive” filter. No new jobs or units. Its open jobs keep working with every safety rule." : "The project becomes active again (open).")}
    <div class="field"><label for="pjInR">Reason *</label><textarea id="pjInR" name="r" maxlength="400"></textarea><div class="hint">Office only. Not shown to technicians. Saved to the Audit log.</div></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online data-pjinsave>${on?"Make inactive":"Reactivate"}</button></div></form>`);
  showModal(b);
  onSubmit(b, ()=> projOnce(p.id, async ()=>{
    if (!roleGate(can.inactiveProject(p), projViewOnly(p) ? PROJ_VIEW_ONLY : "You can't change this project.")) return;
    const reason = b.r.value.trim(); if (!reason){ fieldErr(b.r, "Write the reason."); return; }
    const op = pzFormOp(b), who = me(), at = now();
    b.r.readOnly = true; /* a retry sends the same reason with the same operation id */
    const w = await pjWrite(p, op, c=>{
      if (!can.inactiveProject(c)) return projViewOnly(c) ? PROJ_VIEW_ONLY : "This project is no longer in your teams — nothing was saved.";
      if (on && c.status==="closed") return "This project was closed meanwhile — only an open project can be made inactive. Nothing was saved.";
      if (on && c.active===false) return "This project was already made inactive (on another device) — nothing was saved.";
      if (!on && c.active!==false) return "This project is already active (changed on another device) — nothing was saved.";
      return null;
    }, ()=> on ? {active:false, inactiveAt:at, inactiveBy:who?.name||"", inactiveById:S.userId||null, inactiveReason:reason}
      : {active:true, reactivatedAt:at, reactivatedBy:who?.name||"", reactivatedById:S.userId||null, reactivateReason:reason},
    ()=>{ b.r.readOnly = false; b._pzOp = null; }); /* refused: nothing written — the reason can be edited again */
    if (!w) return;
    if (b._audited!==op){ if (await auditAdd({type:"project", projectId:p.id, what: on ? `Project made inactive — ${pjName(w.rec)}: active → inactive. Reason: ${reason}` : `Project reactivated — ${pjName(w.rec)}: inactive → active. Reason: ${reason}`})) b._audited = op; }
    b._pzOp = null; closeOverlay(); toast(on ? "Project made inactive." : "Project reactivated."); render();
  }));
}

/* ---- Move a JOB into / out of / between projects ---- */
const pjMvSrcOk = j=>{ if (!j.projectId) return true; const s = projectById(j.projectId); return !!s && can.editProject(s) && s.status!=="closed"; };
/* W1 + S1: office only (can.createJob: owner, dispatcher, Team Leader, Solo — never the accountant or a technician), the job
   editable by this person (can.editJob: team scope — a named supervisor outside their teams may not; Solo: own jobs) and not
   closed, the source project editable (an inactive source is fine — D9; a closed one: reopen it first). */
const pjMvMay = j=> !!j && !!S.userId && !isClosed(j) && can.createJob() && can.editJob(j) && pjMvSrcOk(j);
/* A Solo-made project is a target only for Solo (their own — can.editProject), never for a company job (owner decision). Same
   rule as projSoloAddOk: only a project with NO team can count as Solo-made (owner decision, joint re-review W4). */
const pjMvTgtOk = q=> isSolo() || !!q.teamId || !projBySolo(q);
const pjMvTargets = j=> objList(S.projects).filter(q=> q.id!==j.projectId && projVisible(q) && can.editProject(q) && projEditable(q) && pjMvTgtOk(q))
  .sort((a,b)=>String(a.name||"").localeCompare(String(b.name||"")));
/* The job page button and the project page row button are shown only when a move is possible (D8: not while an office cancel
   waits for the technician). */
const pjMvShow = j=> pjMvMay(j) && !ocxPending(j) && (!!j.projectId || pjMvTargets(j).length>0);
const PJ_MV_PENDING = "This job's office cancel is waiting for the technician's confirmation — it can't be moved now. Nothing was saved.";
/* The job form's customer-change guards (02-job-form-readings.js), same rule and same message, for a move that switches the
   customer (owner, after the P4 review). tagLock there is local to the form, so the same test is written here. */
const pjTagLock = j=> gasRules(j) && openHazards(h=>h.jobId===j.id || (!!j.equipmentId && h.equipmentId===j.equipmentId)).length>0;
const pjMvKeepText = x=> `The ${x.hadUnit && x.hadRes ? "unit label and the resident name / phone" : x.hadUnit ? "unit label" : "resident name / phone"} move with the job (they are kept${x.sw ? ", also with the new paying customer" : ""}).`;
const pjSwStop = j=> j.status==="completion_review" ? "The customer can't be changed while the job is waiting for review. Send it back first."
  : pjTagLock(j) ? "This job or its equipment has an open red tag. The customer can't be changed until the red tag is removed." : null;
function jobMoveForm(j, toPid){
  if (!roleGate(pjMvMay(j), isClosed(j||{}) ? "A closed job can't be moved." : "You can't move this job.")) return;
  if (ocxPending(j)){ toast(PJ_MV_PENDING, "bad"); return; }
  if (needSignal()) return;
  const src = j.projectId ? projectById(j.projectId) : null, targets = pjMvTargets(j);
  if (!src && !targets.length){ toast("There is no open project you can move this job into.", "bad"); return; }
  const custName = id=> customerById(id)?.name || "Customer not found";
  const b = el(`<form data-online data-pjmove="${esc(j.id)}">${modalHead("Move job — "+(j.refNumber||""), "Into a project, out of its project, or to another project.")}
    <div class="stack">
      <div class="hint" data-pjmvfrom>Now: ${src ? `part of the project <b>${esc(pjName(src))}</b>${src.active===false?" (inactive)":""}` : "a single job (not in a project)"}. Customer: <b>${esc(custName(j.customerId))}</b>.</div>
      <div class="field"><label for="pjMvTo">Move to *</label><select id="pjMvTo" name="to"><option value="">Choose…</option>${src?`<option value="none">No project (a single job)</option>`:""}${targets.map(q=>`<option value="${esc(q.id)}" ${q.id===toPid?"selected":""}>${esc(pjName(q))}</option>`).join("")}</select>
        <div class="hint">Open projects you can add jobs to. The technician is not told.</div></div>
      <div data-pjmvinfo></div>
      <div data-pjmvcfm hidden></div>
    </div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online data-pjmvsave>Move job</button></div></form>`);
  showModal(b);
  /* What this move changes (from the loaded records; the save works it out again on fresh data). */
  const plan = to=>{
    if (!to) return null;
    const tgt = to==="none" ? null : projectById(to);
    if (to!=="none" && !tgt) return null;
    const sw = !!tgt && tgt.customerId!==j.customerId;
    return {to, tgt, sw, oldCust:j.customerId||null, newCust: sw ? tgt.customerId : (j.customerId||null),
      clearUnit: !tgt, clearRes: !tgt, hadRes: !!(j.residentName || j.residentPhone), hadUnit: !!j.unitLabel};
  };
  const info = ()=>{
    const x = plan(b.to.value), box = $("[data-pjmvinfo]", b);
    $("[data-pjmvcfm]", b).hidden = true; $("[data-pjmvsave]", b).textContent = "Move job";
    if (!x){ box.innerHTML = ""; return; }
    const li = [];
    if (x.clearUnit) li.push("The unit label and the resident name / phone are cleared. The customer stays the same.");
    else if (x.hadUnit || x.hadRes) li.push(pjMvKeepText(x));
    if (x.sw) li.push(`The customer changes from ${custName(x.oldCust)} to ${custName(x.newCust)} (the project's paying customer) — you confirm this on the next step.`);
    if (!li.length) li.push("Only the project changes. Customer, address, time and technician stay the same.");
    box.innerHTML = `<div class="callout" data-pjmvwhat>${icon("clipboard","sm")}<div>${li.map(t=>`<div>${esc(t)}</div>`).join("")}</div></div>`;
  };
  b.to.addEventListener("change", ()=>{ b._cfm = null; info(); });
  /* Fresh read of a project for the move. quiet: the re-check after a saved move shows no "nothing was sent" error (item 4). */
  const rd = async (id, quiet)=>{ const c = await createCheck("projects/"+id); if (c.state==="unknown"){ if (!quiet) createUnknown("projects/"+id, c); return undefined; } return c.state==="yes" ? Object.assign({}, c.data||{}, {id}) : null; };
  info();
  onSubmit(b, ()=> once("status:"+j.id, async ()=>{
    const to = b.to.value; if (!to){ fieldErr(b.to, "Choose where the job goes."); return; }
    const x = b._plan && b._tried ? b._plan : plan(to);
    if (!x){ fieldErr(b.to, "That project is not available any more. Choose again."); return; }
    /* Review item 7: on a retry (b._tried) the local pre-checks are skipped — the job write runs them again on the server copy,
       AFTER pzTx's `late` test, so a retry whose earlier try already arrived is never refused here. */
    if (!b._tried){
      if (!pjMvMay(j)){ toast(isClosed(j) ? "This job was closed meanwhile — it can't be moved. Nothing was saved." : "You can no longer move this job. Nothing was saved.", "bad"); closeOverlay(); render(); return; }
      if (ocxPending(j)){ toast(PJ_MV_PENDING, "bad"); closeOverlay(); render(); return; }
      if (x.tgt && !pjMvTgtOk(x.tgt)){ toast("A job can't be moved into a Solo user's project. Nothing was saved.", "bad"); return; }
      /* S3: read the red tags fresh first, so a stale local red tag doesn't refuse; if the read fails the local copy decides
         (the safe side). */
      if (x.sw){ await freshHazards({noRender:true, quiet:true}); const st = pjSwStop(j); if (st){ toast(st, "bad"); return; } }
    }
    /* D1 / W5: the confirm step — old and new customer; the appliance and its red tags are not changed. */
    if (x.sw && b._cfm!==to){
      b._cfm = to;
      const c = $("[data-pjmvcfm]", b);
      c.innerHTML = `<div class="callout warn" data-pjmvconfirm>${icon("alert","sm")}<div><b>The customer of ${esc(j.refNumber||"this job")} changes.</b>
        <div>Old customer: <b data-pjmvold>${esc(custName(x.oldCust))}</b></div><div>New customer: <b data-pjmvnew>${esc(custName(x.newCust))}</b> (the paying customer of ${esc(pjName(x.tgt))})</div>
        <div data-pjmvappl>The appliance and its red tags are NOT changed — they are safety records and stay as they are. An office-only line is added to the job's timeline.</div>
        ${x.hadUnit || x.hadRes ? `<div data-pjmvkeep>${esc(pjMvKeepText(x))}</div>` : ""}</div></div>`;
      c.hidden = false; $("[data-pjmvsave]", b).textContent = "Confirm and move"; try{ c.scrollIntoView({block:"nearest"}); }catch(e){}
      return;
    }
    const srcId = j.projectId||null, tid = x.tgt ? x.tgt.id : null;
    /* W1 / W2: the source and the target are read FRESH (the target must be open, active and editable by this person). The
       checks run inside the job write, AFTER pzTx's `late` test — so a retry whose earlier try already arrived is never refused. */
    /* The red tags are read fresh before a customer switch (as the job form does). */
    if (x.sw && !(await freshHazards({noRender:true}))) return;
    const fsrc = srcId ? await rd(srcId) : null; if (fsrc===undefined) return;
    const ftgt = tid ? await rd(tid) : null; if (ftgt===undefined) return;
    const op = pzFormOp(b), ref = j.refNumber||j.id;
    b._plan = x; b._tried = true; b.to.disabled = true;
    const r = await pzTx(j, cur=>{
      const c = Object.assign({}, cur, {id:j.id});
      if (isClosed(c)) return `${c.refNumber||ref} was closed meanwhile — a closed job can't be moved. Nothing was saved.`;
      if (ocxPending(c)) return PJ_MV_PENDING;
      if ((c.projectId||null)!==srcId) return `${c.refNumber||ref} was moved on another device meanwhile — nothing was saved.`;
      if (!can.editJob(c) || !can.createJob()) return "You can no longer move this job (role or teams changed). Nothing was saved.";
      if (x.sw){ const st = pjSwStop(c); if (st) return st; }
      if (srcId && !fsrc) return "The job's project no longer exists. Nothing was saved.";
      if (srcId && fsrc.status==="closed") return "The job's project was closed meanwhile — reopen it first. Nothing was saved.";
      if (srcId && !can.editProject(fsrc)) return "You can no longer change the job's project. Nothing was saved.";
      if (tid && !ftgt) return "That project no longer exists. Nothing was saved.";
      if (tid && !projEditable(ftgt)) return "That project was closed or made inactive meanwhile — a job can't be moved into it. Nothing was saved.";
      if (tid && !can.editProject(ftgt)) return "You can't add jobs to that project. Nothing was saved.";
      if (tid && !pjMvTgtOk(ftgt)) return "A job can't be moved into a Solo user's project. Nothing was saved.";
      if (tid && ftgt.customerId!==x.newCust) return "The project's paying customer changed meanwhile. Open the move again and check the customer. Nothing was saved.";
      if ((c.customerId||null)!==x.oldCust) return `The customer of ${c.refNumber||ref} was changed on another device meanwhile — nothing was saved.`;
      const patch = {projectId:tid, pjMoveOp:op};
      if (x.sw) patch.customerId = x.newCust;
      if (x.clearUnit) patch.unitLabel = null;
      if (x.clearRes){ patch.residentName = null; patch.residentPhone = null; }
      return patch;
    }, false, cur=> cur.pjMoveOp===op && (cur.projectId||null)===tid);
    if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad"); if (r.why){ closeOverlay(); render(); } return; }
    /* Follow-ups, each once per form (also after a retry that found the earlier write — r.late). */
    const nm = id=> pjName(projectById(id)) ;
    const extra = (x.sw ? ` Customer changed: ${custName(x.oldCust)} → ${custName(x.newCust)}.` : "") + (x.clearUnit ? " Unit label and resident details cleared." : "");
    if (srcId && b._aud1!==op){ if (await auditAdd({type:"project", projectId:srcId, jobId:j.id, what:`Job ${ref} moved out of the project ${nm(srcId)} → ${tid ? "the project "+nm(tid) : "no project (a single job)"}.${extra}`})) b._aud1 = op; }
    if (tid && b._aud2!==op){ if (await auditAdd({type:"project", projectId:tid, jobId:j.id, what:`Job ${ref} moved into the project ${nm(tid)}${srcId ? " from the project "+nm(srcId) : " (was a single job)"}.${extra}`})) b._aud2 = op; }
    if (x.sw) await pzLineOnce(j.id, "pjmv_"+op, "edited", {note:`Customer changed from ${custName(x.oldCust)} to ${custName(x.newCust)} because of a move into a project`, office:true});
    b._pzOp = null; closeOverlay();
    /* W2: re-check after the write — the target closed / made inactive on another device at the same moment. */
    const ft = tid ? await rd(tid, true) : null;
    if (tid && ft && !projEditable(ft)) toast(`${ref} was moved, but the project was closed or made inactive on another device at the same moment. Check the project.`, "bad", 15000);
    else toast(`${ref} moved${r.late ? " (an earlier try had already reached the server)" : ""}.`);
    render();
  }));
}

/* ---- The project page: actions, marks, billing button, the "Move…" button of each job row (called by renderProjectPage) ---- */
function projP4Decorate(wrap, p){
  const info = $("[data-projinfo]", wrap); if (!info) return;
  const row = (k, v, attr)=> el(`<div class="row" ${attr||""} style="gap:8px;align-items:baseline"><span class="hint" style="min-width:120px">${esc(k)}</span><span style="min-width:0;overflow-wrap:anywhere">${v}</span></div>`);
  if (p.active===false && p.inactiveAt) info.appendChild(row("Inactive", esc(`${p.inactiveBy||"?"} · ${fmtDate(p.inactiveAt)} — ${p.inactiveReason||""}`), "data-pjinactiveinfo"));
  if (p.reopenedAt) info.appendChild(row("Reopened", esc(`${p.reopenedBy||"?"} (${ROLE_LABELS[p.reopenRole]||p.reopenRole||"?"}) · ${fmtDate(p.reopenedAt)} — ${p.reopenReason||""}`), "data-pjreopeninfo"));
  /* Billing: the change button for the owner, the accountant, Solo on own projects. */
  const bv = $("[data-billv]", wrap);
  if (bv && can.billProject(p)){ const bb = el(`<button type="button" class="btn sm" data-pjbillbtn style="margin-left:8px">${icon("pencil","sm")} Change</button>`); bb.addEventListener("click", ()=>projBillingForm(p)); bv.after(bb); }
  /* D7: the owner's mark after a dispatcher reopen. */
  if (projReopenMark(p) && S.role==="owner"){
    const m = el(`<div class="callout warn" data-pjromark>${icon("alert","sm")}<div style="flex:1;min-width:0"><b>Reopened by a dispatcher (${esc(p.reopenedBy||"?")})</b> · ${esc(fmtDate(p.reopenedAt))}<div style="white-space:pre-wrap">Reason: ${esc(p.reopenReason||"")}</div></div><button type="button" class="btn sm" data-pjseen data-online>Seen</button></div>`);
    const sb = $("[data-pjseen]", m); sb.addEventListener("click", withBusy(sb, ()=>projSeenReopen(p)));
    $(".stack", wrap)?.prepend(m);
  }
  /* Close / reopen / inactive / reactivate. */
  const acts = [];
  if (p.status!=="closed" && can.closeProject(p)) acts.push(["data-pjclosebtn", "check", "Close project", ()=>projCloseForm(p)]);
  if (p.status==="closed" && can.reopenProject(p)) acts.push(["data-pjreopenbtn", "undo", "Reopen", ()=>projReopenForm(p)]);
  if (p.status!=="closed" && p.active!==false && can.inactiveProject(p)) acts.push(["data-pjinactivebtn", "clock", "Make inactive", ()=>projInactiveForm(p, true)]);
  if (p.active===false && can.inactiveProject(p)) acts.push(["data-pjreactbtn", "chev", "Reactivate", ()=>projInactiveForm(p, false)]);
  if (acts.length){
    const bar = el(`<div class="row" data-projacts style="gap:6px;flex-wrap:wrap;margin-top:10px"></div>`);
    acts.forEach(([a, ic, l, fn])=>{ const x = el(`<button type="button" class="btn sm" ${a} data-online>${icon(ic,"sm")} ${esc(l)}</button>`); x.addEventListener("click", fn); bar.appendChild(x); });
    info.after(bar);
  }
  /* The "Move…" action of each job row (project page = office only). */
  if (p.status!=="closed") $$("[data-pjob]", wrap).forEach(r=>{
    const j = jobById(r.dataset.pjob); if (!j || j.projectId!==p.id || !pjMvShow(j)) return;
    const w = el(`<div class="jrowday" data-pjmvrow="${esc(j.id)}"></div>`), mb = el(`<button type="button" class="btn sm navbtn" data-pjmovebtn="${esc(j.id)}" data-online aria-label="${esc("Move "+(j.refNumber||"job"))}">${icon("send","sm")}<span class="edl"> Move…</span></button>`);
    mb.addEventListener("click", ()=>jobMoveForm(j));
    const hid = r.hidden; r.hidden = false; r.replaceWith(w); w.append(r, mb); w.hidden = hid;
  });
}
