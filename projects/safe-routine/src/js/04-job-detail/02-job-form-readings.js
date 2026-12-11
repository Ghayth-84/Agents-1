/* ---- create / edit job ---- */
const refNum = r=> parseInt(String(r||"").replace(/\D/g,""),10);
function nextRef(){
  const nums = S.jobs.map(j=>refNum(j.refNumber)).filter(n=>!isNaN(n));
  return "JOB-"+(Math.max(1000, ...nums)+1);
}
/* Every JOB number on the server right now (number → job id). null if the read fails. */
async function serverRefs(){
  try{ const snap = await db.collection("jobs").get(), m = new Map();
    snap.docs.forEach(d=>{ const k = String(d.data()?.refNumber||""); if (k) m.set(k, d.id); }); return m; }
  catch(e){ console.error(e); return null; }
}
/* Owner decision (ROADMAP "Job numbers"): the JOB number is automatic. Re-read all job refs from the db; `wanted` (the typed /
   proposed number) is kept only if it is free AND above every number already there — a number proposed from older data (e.g. the
   lowest number of a unit batch still being written on another device) is never used. One exception: `own`, the number this
   form already tried for this same job (a retry), is kept while it is free, so a retry never renumbers its own job.
   Otherwise the next free JOB-number after the highest. null if the read fails. */
async function uniqueRef(wanted, own){
  const srv = await serverRefs();
  if (!srv){ toast("Couldn't check existing job numbers. Try again.", "bad"); return null; }
  const refs = new Set(srv.keys());
  S.jobs.forEach(x=>refs.add(String(x.refNumber||"")));
  const top = Math.max(1000, ...[...refs].map(refNum).filter(x=>!isNaN(x)));
  if (wanted && !refs.has(wanted) && (wanted===own || refNum(wanted) > top)) return wanted;
  let n = top+1;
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
  /* Projects round P2 (PROJECTS-PLAN "Job form"): a NEW job may be "Part of a project" — only an open + active project this
     person may edit. The customer is then locked to the project's paying customer; the site address stays the unit's own full
     address; every job rule is unchanged. An existing project job keeps its project; only the office (and Solo, own jobs) sees and
     changes its unit label / resident fields. Round P5 (owner OQ1, OQ5): the technician sees the unit label, the resident's
     initials and a "Call resident" button only inside the customer window (resView); the accountant sees no resident data. */
  const projPick = !editing && can.createProject() && can.createJob() ? objList(S.projects).filter(p=>can.editProject(p) && projEditable(p) && projSoloAddOk(p)).sort((a,b)=>String(a.name||"").localeCompare(String(b.name||""))) : [];
  const preProj = pv.projectId && projPick.some(p=>p.id===pv.projectId) ? pv.projectId : "";
  const projOfJob = editing && j.projectId && can.createProject() ? j.projectId : null;
  const projUnitHtml = x=> `<div class="field"><label>Unit label</label><input name="unitLabel" maxlength="60" value="${esc(x?.unitLabel||"")}" placeholder="e.g. Unit 12"></div>
      <div class="field"><label>Resident name (optional)</label><input name="residentName" maxlength="120" value="${esc(x?.residentName||"")}"></div>
      <div class="field"><label>Resident phone (optional)</label><input name="residentPhone" type="tel" maxlength="40" value="${esc(x?.residentPhone||"")}"></div>
      <div class="hint" style="grid-column:1/-1">The technician sees the unit label, the resident's initials and a "Call resident" button only from 24 hours before the visit until the job is done. The accountant sees no resident data. The service address below is the unit's own full address.</div>`;
  const projHtml = projPick.length ? `<div class="field" style="grid-column:1/-1" data-jobkind><label>Job or part of a project?</label><select name="projKind"><option value="">A single job (default)</option><option value="project">Part of a project</option></select></div>
    <div class="grid g2" style="grid-column:1/-1" data-projfields hidden><div class="field" style="grid-column:1/-1"><label>Project *</label><select name="projectId"><option value="">Choose a project…</option>${projPick.map(p=>`<option value="${esc(p.id)}">${esc(p.name||"(no name)")}</option>`).join("")}</select><div class="hint">Open projects you can add jobs to. The customer is the project's paying customer.</div></div>${projUnitHtml(null)}</div>`
    : projOfJob ? `<div class="field" style="grid-column:1/-1" data-jobproj><label>Project</label><div>${esc(projectById(projOfJob)?.name||"Project not found")}</div><div class="hint">Part of a project: the customer is the project's paying customer.</div></div>
    <div class="grid g2" style="grid-column:1/-1" data-projfields>${projUnitHtml(j)}</div>` : "";
  const techOpts = soloMe ? `<option value="${esc(soloMe.id)}" selected>${esc(userLabel(soloMe))}</option>` : `<option value="">Unassigned</option>`+(curTech?`<option value="${esc(curTech.id)}" selected>${esc(userLabel(curTech))}</option>`:j?.technicianId && !userById(j.technicianId)?unknownOpt(j.technicianId):"")+pickT.map(u=>`<option value="${esc(u.id)}" ${tech0===u.id?"selected":""}>${esc(techOptLabel(u))}</option>`).join("");
  const b = el(`<form data-online>${modalHead(editing?"Edit "+j.refNumber:"New job", editing?"Changes are recorded in the job timeline."+(projOfJob?" Unit and resident changes go to the audit log (office only).":""):"Fields marked * are required.")}
    <div class="fstep" data-title="Customer and address"><div class="grid g2">
      ${projHtml}
      <div class="field"><label>Customer *</label><select name="customerId" required ${eqLocked?"disabled":""}><option value="">Choose…</option>${custOpts}<option value="__new">+ New customer</option></select>${eqLocked?`<div class="hint">${esc(lockWhy)}</div>`:""}</div>
      <div class="field"><label>Reference #</label><input name="refNumber" value="${esc(j?.refNumber||nextRef())}" readonly>${editing?"":`<div class="hint">Given automatically when saved.</div>`}</div>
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
  /* W3: the address last filled in automatically (from the chosen customer or project) — a project choice may replace it. */
  let autoAddr = null;
  f.customerId.addEventListener("change", ()=>{
    const isNew = f.customerId.value==="__new"; $$(".newc", b).forEach(n=>n.hidden=!isNew);
    const c = customerById(f.customerId.value); if (c && !f.siteAddress.value) f.siteAddress.value = c.address||"";
    if (c) f.siteAddress.value = c.address||f.siteAddress.value;
    if (c?.address) autoAddr = f.siteAddress.value.trim();
    fillEquip(); warn();
  });
  ["technicianId","scheduledAt","requiredTrade","equipmentId","siteAddress","durationMin","requiredLicence","supervisorId","supervisionType","firstActivation","g3Task"].forEach(n=> f[n].addEventListener("change", warn));
  /* Projects P2: "Part of a project" locks the customer to the chosen project's paying customer (a single job: unlocked). The
     project's site address is only a starting point for the unit's own address: filled in when the address is empty or was
     filled in automatically (W3: e.g. from a customer chosen before); an address typed by the person is kept, with a hint. */
  const custHint = ()=>{ let h = $("[data-projcust]", b); if (!h){ h = el(`<div class="hint" data-projcust></div>`); f.customerId.closest(".field").appendChild(h); } return h; };
  function applyProj(){
    if (projOfJob){ f.customerId.disabled = true; custHint().textContent = "Locked: the project's paying customer."; return; }
    if (!f.projKind) return;
    const on = f.projKind.value==="project", p = on ? projectById(f.projectId.value) : null;
    $("[data-projfields]", b).hidden = !on;
    $("[data-projcust]", b)?.remove(); $("[data-projaddr]", b)?.remove();
    if (!on){ f.customerId.disabled = eqLocked; return; }
    f.customerId.disabled = true; $$(".newc", b).forEach(n=>n.hidden=true);
    custHint().textContent = p ? "Locked: the project's paying customer." : "Choose the project first.";
    if (p){
      if (![...f.customerId.options].some(o=>o.value===p.customerId)) f.customerId.insertBefore(el(`<option value="${esc(p.customerId)}">(unknown — ${esc(p.customerId)})</option>`), f.customerId.lastElementChild);
      f.customerId.value = p.customerId;
      const cur = f.siteAddress.value.trim(), pa = String(p.siteAddress||"").trim();
      if (!cur || cur===autoAddr){ f.siteAddress.value = pa; autoAddr = pa || null; }
      else if (pa && cur!==pa){ const h = el(`<div class="hint" data-projaddr></div>`); h.textContent = `Your typed address is kept. The project's site address is: ${pa}`; f.siteAddress.closest(".field").appendChild(h); }
    }
    fillEquip(); warn();
  }
  /* W2: once a create was tried (it may still arrive late), "single job / part of a project" and the project are locked —
     the retry must find the same job, never turn it into another kind of job. */
  const projTriedLock = ()=>{
    if (!f.projKind) return;
    f.projKind.disabled = true; f.projectId.disabled = true;
    if (!$("[data-projtried]", b)) f.projKind.closest(".field").appendChild(el(`<div class="hint" data-projtried>Locked: a save was already tried with this choice (it may still reach the server).</div>`));
  };
  f.projKind?.addEventListener("change", applyProj); f.projectId?.addEventListener("change", applyProj);
  /* S1: the "typed address is kept" hint goes once the person edits the address. */
  f.siteAddress.addEventListener("input", ()=> $("[data-projaddr]", b)?.remove());
  f.tpl?.addEventListener("change", ()=>{ const k = f.tpl.value; if (k && Object.hasOwn(TASK_TEMPLATES, k)) f.tasks.value = TASK_TEMPLATES[k].join("\n"); });
  fillEquip(); warn();
  const preFixed = [];
  if (!editing && pv.customerId && customerById(pv.customerId)){ f.customerId.value = pv.customerId; f.customerId.dispatchEvent(new Event("change")); preFixed.push("customerId"); }
  if (!editing && pv.equipmentId && [...f.equipmentId.options].some(o=>o.value===pv.equipmentId)){ f.equipmentId.value = pv.equipmentId; f.equipmentId.dispatchEvent(new Event("change")); preFixed.push("equipmentId"); }
  /* Projects P2: "Add job" on a project page opens the form preset to "Part of a project" with that project chosen. */
  if (preProj){ f.projKind.value = "project"; f.projectId.value = preProj; preFixed.push("projKind","projectId"); }
  applyProj();
  /* Values when the form was opened. On save only the fields the user changed are written, so a stale form
     doesn't undo changes made on another device meanwhile. (Time is compared at minute precision, as the form shows it.) */
  /* Projects P2: an existing project job — its unit label / resident fields (office only, shown only then) are compared too. */
  const PJF = editing && f.unitLabel ? ["unitLabel","residentName","residentPhone"] : [];
  const FIELDS = ["customerId","siteAddress","scheduledAt","technicianId","requiredTrade","jobType","priority","equipmentId","durationMin","requiredLicence","supervisorId","supervisionType","firstActivation","g3Task"].concat(PJF);
  /* Fields that change who / when / what licence: a change to any of them runs the scheduling check again after fresh reads. */
  const SCHED_F = ["scheduledAt","technicianId","durationMin","requiredLicence","supervisorId","supervisionType","requiredTrade","equipmentId","firstActivation","g3Task"];
  const formVal = k=> k==="siteAddress" ? f.siteAddress.value.trim() : k==="firstActivation" ? f.firstActivation.checked : f[k].value;
  const open0 = {}; FIELDS.forEach(k=> open0[k] = formVal(k));
  /* Offline round 1: kept on this phone (draft only — saving needs signal). A new job has no record to compare with. */
  /* W2: a new job's draft is kept per prefill (customer / equipment / calendar slot), so a draft (and the job id it tried)
     is only offered back to a form opened the same way — never into a new job for another customer. */
  const preTag = editing ? "" : ["customerId","equipmentId","technicianId","scheduledAt","durationMin"].map(k=> pv[k]==null ? "" : String(pv[k])).join(",").replace(/^,+$/, "")+(preProj ? "~p"+preProj : "");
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
    /* W1: an existing project job keeps the project's paying customer — checked here, not only by the locked select. */
    if (editing && j.projectId && customerId!==(j.customerId||"")){ fieldErr(f.customerId, "This job is part of a project: the customer is the project's paying customer and can't be changed here. Nothing was saved."); return; }
    /* W1 (P2 re-review): a create tried before (not an id kept after a Discard) may have arrived late. It is read FIRST: if it is
       there, it is this form's job — the project checks below must not refuse it (the job exists; only its follow-up steps are
       left), else a retry stays stuck for good. "No" / unknown: as before (read again right before the write). */
    const jcE = !editing && b._cids?.job?.tried && !b._cids.job.loose ? formCid(b, "job", "job") : null;
    const preChk = jcE ? await createCheck("jobs/"+jcE.id) : null;
    if (preChk?.state==="unknown"){ createUnknown("jobs/"+jcE.id, preChk); return; }
    const stored = preChk?.state==="yes" ? (preChk.data||{}) : null;
    /* Projects P2: part of a project — an open + active project this person may edit; the customer is its paying customer. */
    const inProj = !editing && f.projKind?.value==="project";
    const proj = inProj ? projectById(f.projectId.value) : null;
    if (inProj){
      if (!stored && (!proj || !can.editProject(proj) || !projEditable(proj) || !projSoloAddOk(proj))){ fieldErr(f.projectId, "Choose an open project you can add jobs to."); return; }
      /* The stored job of this project keeps its own customer (never taken for "another customer"). */
      customerId = stored && (stored.projectId||"")===f.projectId.value ? stored.customerId : proj ? proj.customerId : stored.customerId;
      if (!stored && !customerById(customerId)){ fieldErr(f.projectId, "The project's paying customer was not found. Check the project first."); return; }
    }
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
    /* Projects P2: flat optional fields (verifyWrite / MemDB update are shallow). Only on project jobs. */
    if (inProj) Object.assign(all, {projectId:proj ? proj.id : f.projectId.value});
    if (inProj || PJF.length) ["unitLabel","residentName","residentPhone"].forEach(k=>{ all[k] = String(f[k].value||"").trim() || null; });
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
      /* Projects P2: unit label / resident changes go to the Audit log (office), never into the job timeline (technicians read it). */
      const pjCh = changes.filter(k=>PJF.includes(k));
      if (pjCh.length) await auditAdd({type:"project", projectId:j.projectId||null, jobId:j.id, what:`${j.refNumber}: ${pjCh.map(k=>({unitLabel:"unit label",residentName:"resident name",residentPhone:"resident phone"}[k])).join(", ")} changed.`});
      const otherChanges = changes.filter(k=>k!=="siteAddress" && !PJF.includes(k));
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
    /* A stored job (a late create of this form, read above) is this job: never counted as a clash with itself. */
    if (!(await schedOk(checkInput(all, {jobId:stored ? jcE.id : null, fromTechId:null, teamId:null})))) return;
    /* Unassigned: the creator's team when they manage exactly one team (so it shows in that team's tray), else none. */
    all.teamId = all.technicianId ? jobTeamFor({}, all.technicianId) : (managedTeams(S.userId).length===1 ? managedTeams(S.userId)[0].id : null);
    all.tz = "America/Toronto";
    /* One job id per form (kept across retries and in the draft). A retry first reads that id: if the earlier try arrived
       late, it is that job (same JOB number) — nothing is written again and the follow-up steps below run once. */
    const JOB_CMP = ["siteAddress","scheduledAt","technicianId","requiredTrade","jobType","priority","equipmentId","durationMin","requiredLicence","supervisorId","supervisionType","firstActivation","g3Task","projectId","unitLabel","residentName","residentPhone"]
      /* W1 (b): a form with no project choice never had these fields — a stored project job is not "changed" by them. */
      .filter(k=> !!f.projKind || !["projectId","unitLabel","residentName","residentPhone"].includes(k));
    let jc = formCid(b, "job", "job");
    let job = null, ghost = false;
    if (jc.tried){
      /* W1: the job found by the first read (above) is used as is; "not there" is read again (it may have arrived meanwhile). */
      const chk = stored && jc===jcE ? preChk : await createCheck("jobs/"+jc.id);
      if (chk.state==="unknown"){ createUnknown("jobs/"+jc.id, chk); return; }
      /* W2: an id kept after a Discard (loose) whose job differs (another customer or other content) is not this form's job:
         a new id is made and this job is written. */
      if (chk.state==="yes" && jc.loose && ((chk.data||{}).customerId!==all.customerId || lateDiff(all, chk.data||{}, JOB_CMP).length)){ delete b._cids.job; jc = formCid(b, "job", "job"); }
      else if (chk.state==="yes" && f.projKind && ((chk.data||{}).projectId||null)!==(all.projectId||null)){
        /* W2: the earlier try arrived as another kind of job (single job / another project): it stays that kind. The form is set
           back to the stored choice and locked; nothing is written. The typed values stay in the form; S2: unit label / resident
           typed for a project are hidden when it is set back to a single job (a single job has none) — the message says so.
           W1: a form with no project choice (f.projKind missing) is never "set back": its stored job is accepted below. */
        const sj = chk.data||{};
        const pjTyped = !sj.projectId && f.unitLabel && ["unitLabel","residentName","residentPhone"].some(k=>String(f[k].value||"").trim());
        f.projKind.disabled = false; f.projectId.disabled = false;
        f.projKind.value = sj.projectId ? "project" : "";
        if (sj.projectId && ![...f.projectId.options].some(o=>o.value===sj.projectId)) f.projectId.appendChild(el(`<option value="${esc(sj.projectId)}">${esc(projectById(sj.projectId)?.name||sj.projectId)}</option>`));
        f.projectId.value = sj.projectId || ""; applyProj(); projTriedLock();
        fieldErr(f.projKind, `An earlier try already created ${sj.refNumber||"this job"} ${sj.projectId ? `as part of the project ${projectById(sj.projectId)?.name||sj.projectId}` : "as a single job"}. That can't be changed now — the form was set back to it. Nothing was saved.${pjTyped ? " The unit label / resident you typed can't go on a single job and will not be saved." : ""} Check the form and press Create job again.`);
        return;
      }
      else if (chk.state==="yes"){ job = Object.assign({}, chk.data||{}); writeNote(true, null, "jobs/"+jc.id);
        /* W3: this form's own earlier try arrived with another customer: that job is this form's job (never a second one) —
           it is opened so it can be edited (the customer is filled in) or cancelled. */
        ghost = (job.customerId||null)!==(all.customerId||null); }
    }
    const id = jc.id, jobLate = !!job;
    /* W1: an earlier try arrived. What differs from this try is not saved yet: offered as an edit after the follow-ups. */
    const lateKeys = job ? (ghost ? ["customerId"] : []).concat(lateDiff(all, job, JOB_CMP)) : [];
    const lateTasks = job && canonW(parseTasks(f.tasks.value, "office").map(t=>t.text))!==canonW(objList(job.tasks).map(t=>t.text));
    let refNote = "";
    if (!job){
      /* Projects P2: a fresh read of the project right before the job is written — it must still be open, active, and this
         person's to add jobs to, with the same paying customer. Otherwise nothing is written. */
      if (inProj){
        const pc = await createCheck("projects/"+proj.id);
        if (pc.state==="unknown"){ createUnknown("projects/"+proj.id, pc); return; }
        const fp = pc.state==="yes" ? Object.assign({}, pc.data||{}, {id:proj.id}) : null;
        if (fp){ const loc = projectById(proj.id); if (loc){ Object.keys(loc).forEach(k=>{ if (k!=="id") delete loc[k]; }); Object.assign(loc, fp); } }
        if (!fp || !projEditable(fp) || !can.editProject(fp) || !projVisible(fp)){ toast(projEditable(fp) && projViewOnly(fp) ? PROJ_VIEW_ONLY : "This project was closed, made inactive, removed or moved out of your teams meanwhile — the job was not created.", "bad"); return; }
        if (!projSoloAddOk(fp)){ toast(PROJ_SOLO_ONLY+" The job was not created.", "bad"); return; }
        if (fp.customerId!==all.customerId){ toast("The project's paying customer was changed meanwhile — the job was not created. Close the form and start again.", "bad"); return; }
      }
      /* The number tried before is reused when still free (never a second JOB number for the same job). */
      const typed = f.refNumber.value.trim(), ref = await uniqueRef(jc.ref || typed, jc.ref); if (!ref) return;
      /* Owner decision "the JOB number is automatic": the field is read-only (it shows the proposal). A proposed number that was
         taken or is not above the newest one: the user is told the new number (kept for the retry). */
      const want = jc.ref || typed;
      if (ref!==want){ f.refNumber.value = ref; if (want){ refNote = ` The number shown was taken meanwhile — this job gets ${ref}.`; toast(refNote.trim()); } }
      jc.ref = ref;
      job = Object.assign({refNumber:ref, status:"assigned", leakTest:{status:"not_set"}, createdAt:now(), createdBy:me()?.name||ROLE_LABELS[S.role]}, all);
      { const tasks = parseTasks(f.tasks.value, "office"); if (tasks.length) job.tasks = tasks; }
      const wr = await writeDocR("jobs/"+id, job); jc.tried = true;
      /* W2 (re-review): locked only when this try may still arrive (timed out / result unknown) — never after a hard refusal. */
      if (!wr.ok){ if (!wr.hard) projTriedLock(); b._draft?.touch(); return; }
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
    /* Projects P2: the Audit log line (job ref + project name only; no unit or resident data). Notices carry the job ref only (Q10). */
    if (job.projectId && !b._pjAudited){ b._pjAudited = true; await auditAdd({type:"project", projectId:job.projectId, jobId:id, what:`Job ${job.refNumber} added to the project ${projectById(job.projectId)?.name||job.projectId}.`}); }
    if (job.technicianId) await notify(`New job ${job.refNumber} for you · ${fmtDate(job.scheduledAt)}.`, {toUser:job.technicianId, jobId:id});
    if (job.supervisorId) await logSupervision(jobById(id), {});
    draftDone(b); closeOverlay();
    if (!lateKeys.length && !lateTasks){ toast(`${job.refNumber} created.`+refNote+(jobLate ? " (An earlier try had already reached the server — it was not saved twice.)" : "")); openJob(id); return; }
    /* W1: the job from the earlier try is stored; the newer values of this try are filled into the normal Edit form (fresh
       checks on save). Nothing is saved until the person presses Save changes. */
    openJob(id);
    const names = {projectId:"project", unitLabel:"unit label", residentName:"resident name", residentPhone:"resident phone", customerId:"customer", siteAddress:"address", scheduledAt:"time", technicianId:"technician", requiredTrade:"trade", jobType:"type", priority:"priority", equipmentId:"equipment", durationMin:"length", requiredLicence:"required licence", supervisorId:"supervisor", supervisionType:"supervision type", firstActivation:"first activation flag", g3Task:"G3 task type"};
    const notFilled = lateKeys.slice(); let custLocked = false;
    if (lateKeys.length && jobById(id) && can.editJob(jobById(id))){
      openJobForm(jobById(id), {lateFill:true});
      const f2 = [...$$("#overlays form")].pop();
      /* W2: an empty unit label / resident value is never filled in (Save would erase the stored one): change it by hand. */
      if (f2) lateKeys.forEach(k=>{ const x = f2[k]; if (x && x.disabled && k==="customerId") custLocked = true; if (!x || x.disabled) return;
        if (["unitLabel","residentName","residentPhone"].includes(k) && !String(all[k]??"").trim()) return;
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
    ${inReview && !isClosed(j)?`<div class="callout mt" style="margin-bottom:12px">${icon("lock","sm")}<div>Readings are locked while the job is in review. The owner, a Team Leader or the job's named supervisor can send it back if something needs changing.</div></div>`:""}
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

