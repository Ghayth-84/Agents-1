/* ---- sheets and the Move / Reassign form (the non-drag way) ---- */
function calJobSheet(j){
  const v = calView(j), t = userById(v.technicianId), cv = custView(j);
  const canOpen = isField() ? (j.technicianId===S.userId || supOnJob(j)) : jobInScope(j);
  const chk = v.technicianId ? schedCheck(checkInput(v, {fromTechId:v.technicianId})) : {blocks:[], warns:[]};
  const issues = chk.blocks.concat(chk.warns).filter(x=>!/^Off-team/.test(x));
  const body = el(`<div>${modalHead(j.refNumber, cv.name)}
    <div class="stack tight">
      <div class="row">${icon("clock","sm")}<span>${esc(fmtDate(v.scheduledAt))} – ${esc(fmtTime(endIso(v.scheduledAt, durOf(v))))} (${durOf(v)} min)</span></div>
      <div class="row">${icon("user","sm")}<span>${t?esc(t.name)+(licOf(t)!=="none"?" · "+esc(licOf(t)):""):`<span class="pill warn">Unassigned</span>`}</span></div>
      <div class="row">${icon("pin","sm")}<span>${esc(cv.address)}</span>${cv.canNav && isField()?` <a class="btn sm" href="${esc(cv.navUrl)}" target="_blank" rel="noopener noreferrer">${icon("nav","sm")} Navigate</a>`:""}</div>${cv.why?`<div class="hint" data-custwhy>${esc(cv.why)}</div>`:""}
      <div class="row">${jobPill(j)} <span class="hint">${pathBadge(j)} ${esc(THEMES[j.requiredTrade]?.label||"")} · ${esc(cap(j.jobType))}</span></div>
      ${gasLicRules(j)?`<div class="row">${icon("shield","sm")}<span>Requires licence: <b>${esc(needOf(v))}</b>${v.supervisorId?" · Supervisor: "+esc(supText(v)):""}</span></div>`:""}
      ${gasLicRules(j) && v.firstActivation?`<div class="row">${icon("flame","sm")}<span>${esc(FIRST_ACT_TXT)}</span></div>`:""}
      ${supMissing(v)?`<div class="callout bad">${icon("alert","sm")}<div>Supervision: ${esc(g3SupIssue(v))}.</div></div>`:""}
      ${!calCanDrag(j) && !isField() && !jobInTeamScope(j) && j.supervisorId===S.userId?`<div class="hint">You supervise this job; it is outside your teams, so you can't move or reassign it.</div>`:""}
      ${issues.map(x=>`<div class="callout warn calwarn">${icon("alert","sm")}<div>${esc(x)}</div></div>`).join("")}
      <div data-gasinfoslot></div>
    </div>
    <div class="mf"><button type="button" class="btn" data-close>Close</button>${canOpen?`<button type="button" class="btn" data-open>${icon("eye","sm")} Open job</button>`:""}${calCanDrag(j)?`<button type="button" class="btn primary" data-move>Move / Reassign</button>`:""}</div></div>`);
  $("[data-open]", body)?.addEventListener("click", ()=>openJob(j.id));
  $("[data-move]", body)?.addEventListener("click", ()=>calMoveForm(j));
  /* R35: gas safety info at this address (every path; info only). */
  { const gi = gasInfoEl({jobId:j.id, equipmentId:j.equipmentId, customerId:j.customerId, address:j.siteAddress}), slot = $("[data-gasinfoslot]", body); if (gi){ gi.classList.remove("mt"); slot.replaceWith(gi); } else slot.remove(); }
  showModal(body, {sheet:true, noFocus:true});
}
function calSlotSheet(techId, key, min){
  const tech = userById(techId), d = dFromKey(key); if (!d) return;
  const when = atMin(d, min);
  const mayNew = can.createJob() && (isSolo() ? techId===S.userId : canSeeTech(techId));
  const un = can.editJob() ? calUnassigned().filter(calCanDrag) : [];
  if (!mayNew && !un.length) return;
  const body = el(`<div>${modalHead("New job here", `${tech?.name||""} · ${fmtDate(when.toISOString())}`)}
    <div class="stack tight">${mayNew?`<button type="button" class="btn primary block" data-new>${icon("plus","sm")} New job here</button>`:""}
    ${un.length?`<h4 class="mt">Or place an unassigned job here</h4>${un.map(j=>`<button type="button" class="btn block" style="justify-content:flex-start" data-place="${esc(j.id)}"><b class="mono">${esc(j.refNumber)}</b> · ${esc(custView(j).name)} · ${durOf(j)} min</button>`).join("")}`:""}</div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button></div></div>`);
  $("[data-new]", body)?.addEventListener("click", ()=>openJobForm(null, {technicianId:techId, scheduledAt:when.toISOString(), durationMin:60}));
  $$("[data-place]", body).forEach(b=>b.addEventListener("click", ()=>{
    const j = jobById(b.dataset.place); if (!j) return;
    const target = {technicianId:techId, scheduledAt:when.toISOString(), durationMin:durOf(j)};
    const chk = schedCheck(checkInput(j, {techId, start:target.scheduledAt, dur:target.durationMin, fromTechId:null}));
    if (supOnlyBlocks(chk)){ toast(chk.blocks[0]+" Fix the supervision in the Move / Reassign form.", "bad"); calMoveForm(j, target); return; }
    closeOverlay(); calMove(j, target);
  }));
  showModal(body, {sheet:true, noFocus:true});
}
function durOptions(cur){
  const list = []; for (let m=15; m<=480; m+=15) list.push(m); [540,600,720,960,1440].forEach(m=>list.push(m));
  if (!list.includes(cur)) list.push(cur);
  return list.sort((a,b)=>a-b).map(m=>`<option value="${m}" ${m===cur?"selected":""}>${m<60?m+" min":Math.floor(m/60)+" h"+(m%60?" "+(m%60)+" min":"")}</option>`).join("");
}
/* Required licence + supervisor fields (gas jobs only). Shared by the job form and Move / Reassign.
   lock (A-5): work has started / in review — the fields are locked; the owner may correct them with a reason. */
function supFieldsHtml(v, gas, lock){
  const sups = supCandidates();
  const cur = v?.supervisorId && !sups.some(u=>u.id===v.supervisorId) ? `<option value="${esc(v.supervisorId)}" selected>${esc(userById(v.supervisorId)?.name||"(unknown — "+v.supervisorId+")")} — ${supNoTssa(v) ? "no TSSA number (R39)" : "not an active G2/G1"}</option>` : "";
  const dis = lock && S.role!=="owner" ? "disabled" : "";
  return `<div class="field" data-gasonly ${gas?"":"hidden"}><label>Requires licence</label><select name="requiredLicence" ${dis}>${LIC_NEED.map(l=>`<option value="${l}" ${needOf(v)===l?"selected":""}>${l}</option>`).join("")}</select><div class="hint">Set by the dispatcher (default G3). The app has no list of which job needs which licence.</div></div>
    <div class="field" data-gasonly ${gas?"":"hidden"}><label>Supervisor (G2 / G1)</label><select name="supervisorId" ${dis}><option value="">None</option>${cur}${sups.map(u=>`<option value="${esc(u.id)}" ${v?.supervisorId===u.id?"selected":""}>${esc(userLabel(u))}</option>`).join("")}</select><div class="hint">A G3 is a helper: a named G2/G1 supervisor is needed on every gas job a G3 is assigned to (R32, not yet checked).</div></div>
    <div class="field" data-gasonly ${gas?"":"hidden"}><label>Supervision type</label><select name="supervisionType" ${dis}><option value="">—</option>${Object.entries(SUP_TYPES).map(([k,l])=>`<option value="${k}" ${supNorm(v?.supervisionType)===k?"selected":""}>${esc(l)}</option>`).join("")}</select></div>
    <label class="check" data-gasonly ${gas?"":"hidden"} style="align-self:end"><input type="checkbox" name="firstActivation" ${v?.firstActivation?"checked":""} ${dis}><span>${esc(FIRST_ACT_TXT)}<div class="hint">A G3 may do this only under direct supervision (215/01 s.22(2)).</div></span></label>
    <div class="field" data-gasonly ${gas?"":"hidden"}><label>G3 task type (optional)</label><select name="g3Task" ${dis}><option value="">—</option>${Object.entries(G3_TASKS).map(([k,l])=>`<option value="${k}" ${v?.g3Task===k?"selected":""}>${esc(l)}</option>`).join("")}</select><div class="hint">Needed for a G3 under general supervision: the G3 must have a sign-off for this task type (215/01 s.22(1)).</div></div>
    <div class="hint" data-gasonly data-gennote ${gas?"":"hidden"} style="grid-column:1/-1">${esc(GENERAL_NOTE)} (R28 / R32, not yet checked.)</div>
    ${lock?`<div class="callout warn" style="grid-column:1/-1">${icon("lock","sm")}<div>${esc(SUP_LOCK_MSG)}</div></div>
    ${S.role==="owner"?`<div class="field" data-lockreason style="grid-column:1/-1"><label>Reason for the correction (needed if you change trade, licence or supervision)</label><input name="lockReason" maxlength="200"></div>`:""}`:""}`;
}
const checkHtml = chk=> chk.blocks.map(x=>`<div class="callout bad" data-block>${icon("alert","sm")}<div><b>${esc(x)}</b></div></div>`).join("") + chk.warns.map(x=>`<div class="callout warn">${icon("alert","sm")}<div>${esc(x)}</div></div>`).join("");
function calMoveForm(j, pre){
  if (!calCanDrag(j)){ toast(isClosed(j) ? "This job is closed — it can't be moved." : "Your role can't move this job.", "bad"); return; }
  const v = Object.assign({}, calView(j), pre||{});
  const gas = gasLicRules(j), inReview = j.status==="completion_review";
  const lanes = calTechs();
  const curT = v.technicianId && !lanes.some(u=>u.id===v.technicianId) ? userById(v.technicianId) : null;
  const techOpts = isSolo() ? `<option value="${esc(S.userId)}" selected>${esc(userLabel(me()))}</option>`
    : `<option value="">Unassigned</option>${curT?`<option value="${esc(curT.id)}" selected>${esc(userLabel(curT))}</option>`:""}${lanes.map(u=>`<option value="${esc(u.id)}" ${v.technicianId===u.id?"selected":""}>${esc(techOptLabel(u))}</option>`).join("")}`;
  const d = validDate(v.scheduledAt) || new Date();
  const b = el(`<form data-online>${modalHead("Move / Reassign "+j.refNumber, custView(j).name)}
    <div class="grid g2">
      <div class="field"><label>Technician</label><select name="tech" ${isSolo()||inReview?"disabled":""}>${techOpts}</select>${inReview?`<div class="hint">Locked while waiting for review.</div>`:""}</div>
      <div class="field"><label>Date *</label><input type="date" name="date" value="${esc(dKey(d))}"></div>
      <div class="field"><label>Start time *</label><input type="time" name="time" step="900" value="${pad2(d.getHours())}:${pad2(d.getMinutes())}"></div>
      <div class="field"><label>Length *</label><select name="dur">${durOptions(durOf(v))}</select></div>
      ${supFieldsHtml(v, gas, supLocked(j))}
    </div>
    <div id="cmw" class="stack tight mt" aria-live="polite"></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online>Save</button></div></form>`);
  const whenOf = ()=>{ const dd = dFromKey(b.date.value), m = /^(\d{1,2}):(\d{2})/.exec(b.time.value||""); return dd && m ? new Date(dd.getFullYear(), dd.getMonth(), dd.getDate(), +m[1], +m[2]) : null; };
  const target = ()=>{ const w = whenOf(); const t = {technicianId:isSolo() ? S.userId : (b.tech.value||null), scheduledAt:w ? w.toISOString() : null, durationMin:Number(b.dur.value)};
    if (gas){ t.requiredLicence = b.requiredLicence.value; t.supervisorId = b.supervisorId.value||null; t.supervisionType = b.supervisionType.value||null; t.firstActivation = b.firstActivation.checked; t.g3Task = g3TaskOk(b.g3Task.value) ? b.g3Task.value : null; } return t; };
  const ci = t=> checkInput(j, {techId:t.technicianId, start:t.scheduledAt, dur:t.durationMin, need:gas?t.requiredLicence:needOf(j), supervisorId:gas?t.supervisorId:j.supervisorId||null, supervisionType:gas?t.supervisionType:j.supervisionType||null, firstActivation:gas?t.firstActivation:!!j.firstActivation, g3Task:gas?t.g3Task:(j.g3Task||null)});
  const draw = ()=>{ const t = target(); $("#cmw", b).innerHTML = checkHtml(schedCheck(ci(t))); };
  ["tech","date","time","dur","requiredLicence","supervisorId","supervisionType","firstActivation","g3Task"].forEach(n=> b[n]?.addEventListener("change", draw));
  draw();
  showModal(b);
  onSubmit(b, async ()=>{
    if (!dFromKey(b.date.value)){ fieldErr(b.date, "Pick a date."); return; }
    if (!whenOf()){ fieldErr(b.time, "Pick a start time."); return; }
    const t = target();
    const chk = schedCheck(ci(t));
    if (chk.blocks.length){ draw(); fieldErr(/[Ss]upervis|First activation/.test(chk.blocks[0]) && gas ? b.supervisorId : b.tech, chk.blocks[0]); return; }
    /* A-5: the owner's correction after work started needs a reason (re-checked on the fresh job when saving). */
    const supChanged = gas && (needOf({requiredLicence:t.requiredLicence})!==needOf(j) || (t.supervisorId||null)!==(j.supervisorId||null) || String(supNorm(t.supervisionType)??"")!==String(supNorm(j.supervisionType||null)??"") || !!t.firstActivation!==!!j.firstActivation || (t.g3Task||null)!==(j.g3Task||null));
    if (supChanged && supLocked(j) && S.role==="owner" && !String(b.lockReason?.value||"").trim()){ fieldErr(b.lockReason, "Give a reason for correcting the licence / supervision after work started."); return; }
    const ok = await calMove(j, t, {form:true, reason:b.lockReason?.value||""});
    if (ok) closeOverlay(); else draw();
  });
}

/* ---- supervision on the job (R28): details and the contact log (into the job history) ---- */
function supervisionSheet(j){
  const s = sub(j.id), sup = userById(j.supervisorId), t = userById(j.technicianId);
  const contacts = liveNotes(s).filter(n=>n.supervision);
  const may = can.note(j) && !!sup;
  const b = el(`<form data-online>${modalHead("Supervision · "+j.refNumber, "Rules R28 / R32 — not yet checked against the code")}
    <div class="stack tight">
      <div>Requires licence: <b>${esc(needOf(j))}</b> · Technician: ${t?esc(t.name)+" ("+esc(licOf(t))+")":"Unassigned"}</div>
      <div>Supervisor: ${sup?`<b>${esc(sup.name)}</b> (${esc(licOf(sup))}) · ${esc(supTypeLabel(j.supervisionType))}`:`<span class="pill bad">No supervisor named</span>`}</div>
      ${j.firstActivation?`<div>${esc(FIRST_ACT_TXT)} — direct supervision only for a G3 (215/01 s.22(2)).</div>`:""}
      ${t && licOf(t)==="G3"?`<div>G3 task type on this job: ${g3TaskOk(j.g3Task)?esc(G3_TASKS[j.g3Task]):"not set"}</div><div class="hint">G3 skills sign-offs: ${esc(signOffText(t))}${legacySignOff(t)?" · "+esc(legacySignOff(t)):""}</div>`:""}
      ${supMissing(j)?`<div class="callout bad">${icon("alert","sm")}<div>Supervision: ${esc(g3SupIssue(j))}.</div></div>`:""}
      ${supNorm(j.supervisionType)==="general"?`<div class="hint">${esc(GENERAL_NOTE)}</div>`:""}
    </div>
    <h4 class="mt" style="margin-bottom:6px">Supervision contact log</h4><div class="stack tight" data-list></div>
    ${may?`<div class="field mt"><label>Contact type *</label><select name="ctype">${SUP_CONTACTS.map(x=>`<option>${esc(x)}</option>`).join("")}</select></div>
    <div class="field mt"><label>What was discussed or checked</label><textarea name="ctext" placeholder="e.g. Called Priya, sent photos of the venting; she confirmed the clearances."></textarea></div><div data-bar class="mt"></div>`:sup?"":`<div class="hint mt">Name a supervisor on the job (Edit or Move / Reassign) to log contact.</div>`}
    <div class="mf"><button type="button" class="btn" data-close>Close</button>${may?`<button class="btn primary" data-online>Save to job history</button>`:""}</div></form>`);
  const list = $("[data-list]", b);
  if (!contacts.length) list.appendChild(el(`<div class="hint">No supervision contact logged yet.</div>`));
  contacts.forEach(n=> list.appendChild(noteEl(j, n, false)));
  showModal(b, {noFocus:true});
  if (!may) return;
  const bar = addBar({textarea:b.ctext}); $("[data-bar]", b).appendChild(bar.node);
  onSubmit(b, async ()=>{
    const text = b.ctext.value.trim(), pend = bar.pending();
    if (!text && !pend.length){ fieldErr(b.ctext, "Write what was discussed, or add a photo, video or recording."); return; }
    if (!(await freshJob(j, OPEN_STATUSES))) return;
    if (!jobGate(j, can.note)) return;
    const supNow = userById(j.supervisorId);
    if (!supNow){ toast("No supervisor is named on this job any more — nothing was saved.", "bad"); return; }
    const up = await saveAttachments(pend);
    if (up.failed){ toast(`${up.failed} file(s) couldn't be uploaded. Nothing was saved — your entry is still here.`, "bad"); return; }
    const type = SUP_CONTACTS.includes(b.ctype.value) ? b.ctype.value : "Other";
    const rec = {text:`Supervision contact (${type}) with ${supNow.name}${text?": "+text:""}`, supervision:{type, supervisorId:supNow.id, supervisionType:j.supervisionType||null}, by:me()?.name||ROLE_LABELS[S.role], byId:S.userId, at:now()};
    if (up.saved.length) rec.attachments = up.saved;
    const cr = await createOnce(b, "note", "n", "jobs/"+j.id+"/notes", rec, false, false, {what:"a new contact entry", btn:"“Save to job history”"}); if (!cr.ok) return;
    const stored = cr.existed && cr.data ? cr.data : rec, sv = stored.supervision && typeof stored.supervision==="object" ? stored.supervision : rec.supervision;
    const id = cr.id; if (!objList(sub(j.id).notes).some(x=>x.id===id)) sub(j.id).notes.unshift(Object.assign({id}, stored));
    if (!cr.diff?.length) bar.clear();
    /* W1: the timeline and the notice describe the entry actually stored. */
    const svName = userById(sv.supervisorId)?.name || supNow.name, nAtt = objList(stored.attachments).length;
    await logEvent(j.id, "supervision", {note:`Supervision contact logged (${sv.type||type}) with ${svName}${nAtt?` · ${nAtt} attachment(s)`:""}`});
    if (sv.supervisorId && sv.supervisorId!==S.userId) await notify(`${stored.by||rec.by} logged a supervision contact on ${j.refNumber}.`, {toUser:sv.supervisorId, jobId:j.id});
    if (cr.diff?.length) return; /* newer changes stay in the form; Save adds them as a new entry */
    closeOverlay(); if (!cr.existed) toast("Supervision contact saved to the job history."); render();
  });
}

/* ---- Settings → Teams and Company rules (owner only) ---- */
function renderTeamsTab(box){
  const list = objList(S.teams).slice().sort((a,b)=>String(a.name).localeCompare(String(b.name)));
  const head = el(`<div class="stack" style="max-width:860px">
    <div class="callout">${icon("lock","sm")}<div><b>Who sees which calendar.</b> The owner sees every technician. Dispatchers and Team Leaders see only the technicians in the teams they manage. Technicians and Solo see only their own calendar (not configurable). ${esc(PRIVACY_NOTE)}</div></div>
    <div><button type="button" class="btn primary" id="newTeam">${icon("plus","sm")} New team</button></div><div class="grid g2" id="tl"></div></div>`);
  $("#newTeam", head).addEventListener("click", ()=>teamForm());
  const tl = $("#tl", head);
  if (!list.length) tl.appendChild(el(`<div class="card">${emptyState("users","No teams yet. Dispatchers and Team Leaders see no technicians until they manage a team.")}</div>`));
  list.forEach(t=>{
    const names = ids=> idList(ids).map(id=>userById(id)).filter(Boolean);
    const c = el(`<div class="card" style="${t.active===false?"opacity:.55":""}"><div class="row between"><b>${esc(t.name||"(no name)")}</b><button type="button" class="btn ghost sm" aria-label="Edit team">${icon("pencil","sm")}</button></div>
      <div class="hint mt">Technicians</div><div class="row wrap" style="margin-top:4px">${names(t.memberIds).map(u=>`<span class="pill nodot info">${esc(u.name)}</span>`).join("")||`<span class="hint">None</span>`}</div>
      <div class="hint mt">Managers (dispatchers / Team Leaders)</div><div class="row wrap" style="margin-top:4px">${names(t.managerIds).map(u=>`<span class="pill nodot violet">${esc(u.name)}</span>`).join("")||`<span class="hint">None</span>`}</div>
      ${t.active===false?`<div class="mt"><span class="pill slate">Not in use</span></div>`:""}</div>`);
    $("button", c).addEventListener("click", ()=>teamForm(t));
    tl.appendChild(c);
  });
  box.appendChild(head);
}
function teamForm(t){
  const techs = activeUsers().filter(u=>u.role==="technician").sort((a,b)=>String(a.name).localeCompare(String(b.name)));
  const mgrs = activeUsers().filter(u=>u.role==="dispatcher" || u.role==="supervisor").sort((a,b)=>String(a.name).localeCompare(String(b.name)));
  const mem0 = idList(t?.memberIds), man0 = idList(t?.managerIds);
  const box = (name, list, sel)=> list.map(u=>`<label class="check"><input type="checkbox" name="${name}" value="${esc(u.id)}" ${sel.includes(u.id)?"checked":""}><span>${esc(userLabel(u))}</span></label>`).join("") || `<div class="hint">Nobody with this role yet.</div>`;
  const b = el(`<form data-online>${modalHead(t?"Edit team":"New team", "Every change is saved to the Audit log.")}
    <div class="field"><label>Team name *</label><input name="name" maxlength="60" value="${esc(t?.name||"")}"></div>
    <h4 class="mt" style="margin-bottom:6px">Technicians in this team</h4><div class="stack tight">${box("mem", techs, mem0)}</div>
    <h4 class="mt" style="margin-bottom:6px">Managers (see and dispatch this team)</h4><div class="stack tight">${box("man", mgrs, man0)}</div>
    ${t?`<label class="check mt"><input type="checkbox" name="active" ${t.active!==false?"checked":""}><span>In use (unticking hides the team but keeps its history)</span></label>`:""}
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online>Save</button></div></form>`);
  showModal(b);
  const vals = name=> $$(`input[name=${name}]:checked`, b).map(x=>x.value);
  const name0 = String(t?.name||"").trim(), act0 = t ? t.active!==false : true;
  const nm = ids=> ids.map(id=>userById(id)?.name||id).join(", ");
  onSubmit(b, async ()=>{
    if (!roleGate(can.manage(), "Only an owner can change teams.")) return;
    const name = b.name.value.trim(); if (!name){ fieldErr(b.name, "Give the team a name."); return; }
    const mem = vals("mem"), man = vals("man");
    if (!t){
      /* W4: one id per form, kept across retries (a late first try is found, never a second team). */
      const rec = {name, memberIds:mem, managerIds:man, active:true, createdAt:now(), createdBy:me()?.name||""};
      const cr = await createOnce(b, "team", "team", "teams", rec, false, true, {keys:["name","memberIds","managerIds"], newerMsg:lateAdminMsg("team")}); if (!cr.ok) return;
      const id = cr.id, st = cr.existed && cr.data ? cr.data : rec;
      if (!objList(S.teams).some(x=>x && x.id===id)) S.teams.push(Object.assign({id}, st));
      /* The audit log describes the team actually stored. */
      if (!b._audited){ b._audited = true; await auditAdd({type:"team", teamId:id, what:`Team created — ${st.name}. Technicians: ${nm(idList(st.memberIds))||"none"}. Managers: ${nm(idList(st.managerIds))||"none"}.`}); }
      if (cr.diff?.length) return;
      closeOverlay(); if (!cr.existed) toast("Team saved."); render(); return;
    }
    /* Only what was changed here is written; added / removed people are applied to the latest lists. */
    const addM = mem.filter(x=>!mem0.includes(x)), remM = mem0.filter(x=>!mem.includes(x));
    const addG = man.filter(x=>!man0.includes(x)), remG = man0.filter(x=>!man.includes(x));
    const act = b.active.checked;
    if (name===name0 && !addM.length && !remM.length && !addG.length && !remG.length && act===act0){ closeOverlay(); return; }
    let fresh; try{ const snap = await db.doc("teams/"+t.id).get(); if (!snap.exists){ toast("This team no longer exists.", "bad"); return; } fresh = snap.data()||{}; }
    catch(e){ console.error(e); toast("Couldn't check the latest version of this team. Try again.", "bad"); return; }
    const patch = {};
    if (name!==name0) patch.name = name;
    if (addM.length || remM.length) patch.memberIds = idList(fresh.memberIds).filter(x=>!remM.includes(x)).concat(addM.filter(x=>!idList(fresh.memberIds).includes(x)));
    if (addG.length || remG.length) patch.managerIds = idList(fresh.managerIds).filter(x=>!remG.includes(x)).concat(addG.filter(x=>!idList(fresh.managerIds).includes(x)));
    if (act!==act0) patch.active = act;
    if (!(await writeDoc("teams/"+t.id, patch, true))) return;
    Object.keys(t).forEach(k=>{ if (k!=="id") delete t[k]; }); Object.assign(t, fresh, patch);
    const parts = [];
    if ("name" in patch) parts.push(`name ${fresh.name||name0} → ${name}`);
    if (addM.length) parts.push("technicians added: "+nm(addM)); if (remM.length) parts.push("technicians removed: "+nm(remM));
    if (addG.length) parts.push("managers added: "+nm(addG)); if (remG.length) parts.push("managers removed: "+nm(remG));
    if ("active" in patch) parts.push(act ? "back in use" : "not in use");
    await auditAdd({type:"team", teamId:t.id, what:`Team changed — ${t.name}: ${parts.join("; ")}.`});
    closeOverlay(); toast("Team saved."); render();
  });
}
function renderRulesTab(box){
  const cur = companyRules();
  const f = el(`<form class="card" style="max-width:760px" data-online><div class="stack">
    <div class="callout warn">${icon("alert","sm")}<div><b>${esc(RULES_NOTE)}</b></div></div>
    ${Object.entries(COMPANY_RULES).map(([k,r])=>`<fieldset class="check" style="flex-direction:column;gap:6px;margin:0"><legend style="font-weight:700;padding:0 4px">${esc(r.label)}</legend>${Object.entries(r.opts).map(([v,l])=>`<label class="row" style="gap:8px"><input type="radio" name="${k}" value="${esc(v)}" ${cur[k]===v?"checked":""}><span>${esc(l)}${v===r.def?" <span class=\"faint\">(default)</span>":""}</span></label>`).join("")}</fieldset>`).join("")}
    <div class="hint">Every change is saved to the Audit log: who, when, and from → to. The rules apply on the calendar while dragging and again when a job is saved.</div>
    <div class="mf" style="margin-top:4px"><button class="btn primary" data-online>Save company rules</button></div></div></form>`);
  const open0 = cur;
  onSubmit(f, async ()=>{
    if (!roleGate(can.manage(), SETTINGS_ROLE_MSG)) return;
    const mine = {};
    Object.keys(COMPANY_RULES).forEach(k=>{ const v = $(`input[name=${k}]:checked`, f)?.value; if (v && Object.hasOwn(COMPANY_RULES[k].opts, v) && v!==open0[k]) mine[k] = v; });
    if (!Object.keys(mine).length){ toast("Nothing changed."); return; }
    let raw; try{ const snap = await db.doc("app/config").get(); raw = snap.exists ? (snap.data()||{}).companyRules : undefined; }
    catch(e){ console.error(e); toast("Couldn't check the latest settings. Try again.", "bad"); return; }
    const before = rulesOf(raw), next = Object.assign({}, before, mine);
    const changed = Object.keys(mine).filter(k=>before[k]!==mine[k]);
    if (!changed.length){ S.config.companyRules = before; toast("Nothing changed — these rules were already set on another device."); render(); return; }
    if (!(await writeConfig({companyRules:next}))) return;
    S.config.companyRules = next;
    let logged = true;
    for (const k of changed) logged = (await auditAdd({type:"company_rule", key:k, from:before[k], to:next[k], what:`Company rule changed — ${COMPANY_RULES[k].label}: ${COMPANY_RULES[k].opts[before[k]]} → ${COMPANY_RULES[k].opts[next[k]]}`})) && logged;
    if (logged) toast("Company rules saved and logged.");
    render();
  });
  box.appendChild(f);
  box.appendChild(crSettingsCard());
}
/* CR1: company closing reminders (Settings → Company rules). Owner only (can.manage, as every company setting); online only
   (writeConfig). Each change is made on a fresh read of the list (another device may have changed it) and saved to the Audit log.
   Changes apply to jobs not yet submitted; a submitted / closed job keeps its own copy (crSubmitPatch). */
const crPathsTxt = c=> c.paths.length===PATH_KEYS.length ? "All trade paths" : c.paths.map(pathLabel).join(", ");
const crDesc = c=> `“${c.text}” (${crPathsTxt(c)} · ${CR_MODES[c.mode]})`;
function crSettingsCard(){
  const list = crCompanyList(), mine = can.manage();
  const c = el(`<div class="card mt" style="max-width:760px" data-crsettings><h3>Company closing reminders</h3><div class="hint" style="margin-top:4px">Your own items on the closing checklist, per trade path. “Reminder only”: can be skipped (reason optional). “Required”: must be ticked to submit the job for review. Every trade also gets the built-in reminder “${esc(CR_CLEAN.text)}”.</div>
    <div class="callout warn mt">${icon("alert","sm")}<div>${esc(CR_NOTE)} Changes apply to jobs not yet submitted; a job already submitted keeps the items it was submitted with.</div></div>
    ${mine?"":`<div class="hint mt" data-crnotowner>${esc(SETTINGS_ROLE_MSG)}</div>`}
    <div class="stack tight mt" data-crlist></div>
    ${mine?`<div class="mf" style="margin-top:10px"><button type="button" class="btn primary" data-cradd data-online>${icon("plus","sm")} Add reminder</button></div>`:""}</div>`);
  const L = $("[data-crlist]", c);
  if (!list.length) L.appendChild(el(`<div class="hint">No company reminders yet.</div>`));
  list.forEach((x, n)=>{
    const r = el(`<div class="check" style="align-items:center;flex-wrap:wrap" data-critem="${esc(x.id)}"><div style="flex:1;min-width:min(220px,100%)"><b>${esc(x.text)}</b> <span class="pill nodot info">Company reminder</span> <span class="pill nodot ${x.mode==="required"?"warn":"slate"}">${esc(CR_MODES[x.mode])}</span><div class="hint">${esc(crPathsTxt(x))}</div></div>
      ${mine?`<div class="row" style="gap:4px;flex-wrap:wrap"><button type="button" class="btn ghost sm" data-crup data-online aria-label="Move up" ${n===0?"disabled":""}>↑</button><button type="button" class="btn ghost sm" data-crdown data-online aria-label="Move down" ${n===list.length-1?"disabled":""}>↓</button><button type="button" class="btn sm" data-credit data-online>${icon("pencil","sm")} Edit</button><button type="button" class="btn danger sm" data-crdel data-online>${icon("x","sm")} Delete</button></div>`:""}</div>`);
    const up = $("[data-crup]", r), dn = $("[data-crdown]", r), ed = $("[data-credit]", r), dl = $("[data-crdel]", r);
    const move = d=> crChange(cur=>{ const i = cur.findIndex(y=>y.id===x.id), k = i+d; if (i<0) return null;
      if (k<0 || k>=cur.length) return `This reminder is already at the ${d<0?"top":"bottom"} of the list — the list has been refreshed. Nothing was saved.`; const out = cur.slice(); [out[i], out[k]] = [out[k], out[i]]; return {list:out, what:`Company closing reminder moved ${d<0?"up":"down"}: ${crDesc(cur[i])}`}; });
    up?.addEventListener("click", withBusy(up, ()=>move(-1)));
    dn?.addEventListener("click", withBusy(dn, ()=>move(1)));
    ed?.addEventListener("click", ()=>crForm(x));
    dl?.addEventListener("click", withBusy(dl, async ()=>{
      if (!roleGate(can.manage(), SETTINGS_ROLE_MSG)) return;
      if (!(await confirmBox("Delete this reminder?", `“${x.text}” will no longer be on the closing checklist of jobs not yet submitted. Jobs already submitted keep it.`, "Delete", true))) return;
      await crChange(cur=>{ const y = cur.find(z=>z.id===x.id); return y ? {list:cur.filter(z=>z.id!==x.id), what:`Company closing reminder deleted: ${crDesc(y)}`} : null; });
    }));
    L.appendChild(r);
  });
  const add = $("[data-cradd]", c); add?.addEventListener("click", ()=>crForm(null));
  return c;
}
/* Change the list on a fresh read of the server copy. fn(list) → {list, what}, null (the item is gone) or a message (nothing to
   do, e.g. already at the end of the list — CR1b S12).
   SERVER RULE NEEDED LATER (real backend): only the owner writes app/config.closeReminders ("Viewing as" is not security). */
async function crChange(fn){
  if (!roleGate(can.manage(), SETTINGS_ROLE_MSG)) return false;
  let raw; try{ const snap = await db.doc("app/config").get(); raw = snap.exists ? (snap.data()||{}).closeReminders : undefined; }
  catch(e){ console.error(e); toast("Couldn't check the latest settings. Try again.", "bad"); return false; }
  const cur = crCompanyList(Array.isArray(raw) ? raw : []);
  const r = fn(cur);
  if (!r || typeof r==="string"){ S.config.closeReminders = cur; toast(r || "This reminder was changed on another device — the list has been refreshed. Nothing was saved.", "bad"); render(); return false; }
  if (!(await writeConfig({closeReminders:r.list}))) return false;
  S.config.closeReminders = r.list;
  const logged = await auditAdd({type:"close_reminder", what:r.what});
  if (logged) toast("Saved and logged.");
  render(); return true;
}
/* A new item id not used in the list (crNorm: cr_ + a-z0-9). */
function crNewId(list){ let id; do { id = uid("cr").toLowerCase().replace(/[^a-z0-9_]/g, ""); } while (!/^cr_[a-z0-9]{1,24}$/.test(id) || list.some(y=>y.id===id)); return id; }
function crForm(x){
  if (!roleGate(can.manage(), SETTINGS_ROLE_MSG)) return;
  const on = x ? x.paths : enabledPaths();
  const b = el(`<form data-online data-crform>${modalHead(x?"Edit company reminder":"Add company reminder", "A company habit on the closing checklist — not a code rule")}
    <div class="field"><label>Text * <span class="hint">(up to ${CR_MAX} characters)</span></label><input name="text" maxlength="${CR_MAX}" value="${esc(x?x.text:"")}" placeholder="e.g. Explain the work to the customer"></div>
    <fieldset class="mt" style="border:0;padding:0;margin:0;min-width:0" data-crpaths><legend style="font-weight:700;margin-bottom:6px">Trade paths it applies to *</legend><div class="stack tight">${PATH_KEYS.map(p=>`<label class="check"><input type="checkbox" name="crpath" value="${p}" ${on.includes(p)?"checked":""}><span>${esc(PATHS[p].label)}${pathOn(p)?"":` <span class="faint">(path turned off)</span>`}</span></label>`).join("")}</div></fieldset>
    <fieldset class="mt" style="border:0;padding:0;margin:0;min-width:0"><legend style="font-weight:700;margin-bottom:6px">Mode *</legend><div class="stack tight">${Object.entries(CR_MODES).map(([k,l])=>`<label class="check"><input type="radio" name="mode" value="${k}" ${(x?x.mode:"reminder")===k?"checked":""}><span><b>${esc(l)}</b><div class="hint">${k==="required"?"Must be ticked to submit the job for review.":"Shown so it isn't forgotten; can be skipped (reason optional)."}</div></span></label>`).join("")}</div></fieldset>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online>${x?"Save":"Add"}</button></div></form>`);
  showModal(b);
  onSubmit(b, async ()=>{
    const text = b.text.value.replace(/\s+/g, " ").trim();
    if (!text){ fieldErr(b.text, "Type the reminder."); return; }
    if (text.length > CR_MAX){ fieldErr(b.text, `Keep it to ${CR_MAX} characters or less.`); return; }
    const paths = PATH_KEYS.filter(p=> $$("input[name=crpath]", b).some(i=>i.checked && i.value===p));
    if (!paths.length){ fieldErr($("input[name=crpath]", b), "Choose at least one trade path."); return; }
    const mode = $("input[name=mode]:checked", b)?.value==="required" ? "required" : "reminder";
    const item = crNorm({id:x ? x.id : uid("cr").toLowerCase().replace(/[^a-z0-9_]/g, ""), text, paths, mode}); if (!item) return;
    const ok = await crChange(cur=>{
      if (!x) return {list:cur.concat(item), what:`Company closing reminder added: ${crDesc(item)}`};
      const i = cur.findIndex(y=>y.id===x.id); if (i<0) return null;
      /* CR1b bug 2 (decision: new id): a new text or mode is a new item — open jobs show it as not done; ticks / skips given for
         the old wording stay on the job under the old id and are no longer used. Only the trade paths changed: same id. */
      const nu = cur[i].text!==item.text || cur[i].mode!==item.mode ? Object.assign({}, item, {id:crNewId(cur)}) : item;
      const out = cur.slice(); out[i] = nu; return {list:out, what:`Company closing reminder changed: ${crDesc(cur[i])} → ${crDesc(nu)}`};
    });
    if (ok) closeOverlay();
  });
}
/* The red "now" line follows the clock. */
setInterval(()=>{ const pph = calPph(), m = minOfDay(new Date()); $$(".cgnow").forEach(n=>{ n.style.top = (m*pph/60)+"px"; }); }, 60000);
