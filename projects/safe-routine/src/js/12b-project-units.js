/* ------------------------------ PROJECTS round P3: ADD UNITS (many project jobs at once) ------------------------------
   ROADMAP "Jobs and Projects" Q5 (owner) + reports/PROJECTS-PLAN.md "Add units (bulk)", Q12 (limit 200).
   Who: exactly who may "Add job" on the project page (can.editProject + projEditable + can.createJob). Office page only —
   technicians see nothing new (no unit lists, no resident data).
   Units: "Unit 1..N" (prefix + start number + count) or a typed list (one per line). Address: the project's site address by
   default, editable per row. Customer: the project's paying customer. No resident data (residentName / residentPhone null).
   Who and when: start time + time between visits. Several technicians: consecutive blocks (default), alternating, or manual
   per unit; each technician may have their own start time and visit length (shown only with 2+ technicians). Unassigned is
   allowed, as in the single job form. A preview table lets the office change any row before saving.
   EVERY unit passes the single job form's checks (schedCheck: licence, TSSA, supervision, overlap, team; trade path; Solo R27;
   red tag / gas safety warnings) on FRESH data, plus overlap with the other new units of the same batch (Claude's safe choice:
   always a block) — or NOTHING is written; the failing rows say why.
   Write safety: one job id per unit made before the first try (b._cids, like createOnce / formCid) and consecutive JOB numbers,
   written HIGHEST number first (so a single job made meanwhile on another device — uniqueRef — gets a number above the batch;
   the numbers are read again after the first write and the unwritten units renumbered if one was taken meanwhile);
   once a write was tried the batch is frozen: the settings and every TRIED unit are locked (owner decision, review item 3);
   units never sent stay editable in the table (label, address, technician, time, length), are kept on this phone with their
   edits and checked again on "Try again", which writes only the units not created yet. A unit tried before
   is read first (createCheck), so a late first try is found, never written twice. The unfinished batch is also kept on this
   phone (localStorage) so reopening "Add units" for the same project continues it. Follow-ups once per created job: the
   "created" timeline entry, the technician / supervisor notices (job ref only, Q10) with FIXED ids (each step is marked "tried"
   and kept BEFORE its write, so a later run reads first and never re-sets a notice), and one project audit line per group of
   units added (a batch finished over two saves has two lines, each written once), with a FIXED id (auditlog/pu_<job id of the group's first unit>; same record as auditAdd). Flat job fields only (projectId, unitLabel; residentName / residentPhone null). */
const PU_MAX = 200;
const PU_DIST = {blocks:"Consecutive blocks (first technician gets the first units, the next one the next units…)", alt:"Alternating (one unit each in turn)", manual:"Manual (choose the technician of each unit in the table)"};
const PU_GAPS = [0,15,30,45,60,90,120];
const puKey = pid=> "sr_units_"+(S.userId||"x")+"_"+pid;
const puMay = p=> !!p && can.editProject(p) && projEditable(p) && can.createJob() && projSoloAddOk(p);
/* Joint review W2: a kept (frozen) batch of a project that was closed or made inactive meanwhile may still be opened, but only to
   read the units already sent and save the follow-ups (no new unit writes). Everything else of puMay still applies. */
const puMayKept = p=> !!p && can.editProject(p) && !projEditable(p) && can.createJob() && projSoloAddOk(p);
const puKeptOnly = p=> !!p && !puMay(p) && puMayKept(p) && !!puKept(p.id);
/* Joint re-review W3 (owner decision): a kept batch of a project this person can still SEE but no longer has the rights on (view
   only, left the team, Solo-made, role changed): a simple message and ONLY "Forget it" — no read-first, no follow-ups, no writes.
   (A project this person can no longer see has no page, so its kept batch just stays on this phone.) */
const puLostOnly = p=> !!p && !puMay(p) && !puMayKept(p) && projVisible(p) && !!puKept(p.id);
function puLostForm(p){
  const pid = p.id;
  const b = el(`<div data-pulost="${esc(pid)}">${modalHead("Unfinished units save — "+(p.name||"(no name)"))}
    <div class="callout bad" data-pulostmsg>${icon("lock","sm")}<div><b>You no longer have the rights to add units to this project.</b> An earlier save of units for it was not finished on this phone, and it can't be continued. Check the project's job list to see which units were created. Press “Forget it” to remove the unfinished save from this phone.</div></div>
    <div class="mf"><button type="button" class="btn primary" data-puforget>Forget it</button></div></div>`);
  showModal(b);
  $("[data-puforget]", b).addEventListener("click", async ()=>{
    if (ACTIVE_KEYS.has("proj:"+pid)){ toast(PROJ_BUSY, "bad"); return; }
    if (!(await confirmBox("Forget the unfinished save?", "Units of this save may still reach the server. Check the project's job list.", "Forget", true))) return;
    if (ACTIVE_KEYS.has("proj:"+pid)){ toast(PROJ_BUSY, "bad"); return; }
    puKeep(pid, null); if (b.isConnected) b.closest(".overlay")?.remove(); render();
  });
}
const puNoNewWhy = p=> p && p.status==="closed" ? "closed" : "inactive";
const puRefuse = p=> projViewOnly(p) ? PROJ_VIEW_ONLY : p && can.editProject(p) && !projSoloAddOk(p) ? PROJ_SOLO_ONLY : "You can't add units to this project.";
const puKeep = (pid, st)=>{ try{ if (st) localStorage.setItem(puKey(pid), JSON.stringify(st)); else localStorage.removeItem(puKey(pid)); }catch(e){} };
function puKept(pid){ try{ const v = JSON.parse(lsGet(puKey(pid))||"null"); return v && v.v===1 && v.pid===pid && Array.isArray(v.rows) && v.rows.length ? v : null; }catch(e){ return null; } }
/* The unit labels from the settings: numbered "<prefix> <n>" or the typed list (blank lines left out). */
function puLabels(s){
  if (s.mode==="list") return String(s.list||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const pre = String(s.prefix||"").trim();
  return Array.from({length:s.count}, (_,i)=> (pre ? pre+" " : "")+(s.startNo+i));
}
/* Which technician entry (index) each unit gets. Manual starts from the blocks split (then changed per row in the table). */
function puSplit(n, k, dist){
  if (k<=1) return Array(n).fill(0);
  if (dist==="alt") return Array.from({length:n}, (_,i)=> i%k);
  const out = [], base = Math.floor(n/k), extra = n%k;
  for (let t=0; t<k; t++) for (let i=0; i<base+(t<extra?1:0); i++) out.push(t);
  return out;
}
const puDurTxt = m=> m<60 ? m+" min" : Math.floor(m/60)+" h"+(m%60 ? " "+(m%60)+" min" : "");
const puGapOpts = cur=> PU_GAPS.map(m=>`<option value="${m}" ${m===cur?"selected":""}>${m ? puDurTxt(m) : "None (back to back)"}</option>`).join("");

function openUnitsForm(pid){
  const p = projectById(pid);
  /* noNew (W2): a kept batch of a closed / inactive project — read-first + follow-ups only, never a new unit write. */
  let noNew = puKeptOnly(p);
  if (puLostOnly(p)){ puLostForm(p); return; }
  if (!roleGate(puMay(p) || noNew, puRefuse(p))) return;
  const kept = puKept(pid);
  const soloMe = isSolo() ? me() : null;
  const pickT = soloMe ? [soloMe] : calTechs();
  const techOpt = (sel, list)=> (soloMe ? "" : `<option value="" ${!sel?"selected":""}>Unassigned</option>`)+list.map(u=>`<option value="${esc(u.id)}" ${sel===u.id?"selected":""}>${esc(techOptLabel(u))}</option>`).join("");
  const sups = supCandidates();
  /* Review S1: the kept-batch text on step 0 follows the mode ("Finish" mode never says "Try again"). */
  /* Fix round 3: the real reason (closed / inactive), as in the step-1 box. */
  const keptTxt = nn=> nn ? `This project is ${puNoNewWhy(projectById(pid))}, so no new units can be created. On the next step, “Finish” saves the missing follow-up steps of the units already sent.`
    : "Press “Try again” to create only the missing units — nothing is created twice.";
  const tomorrow = ()=>{ const d = new Date(); d.setDate(d.getDate()+1); d.setHours(9,0,0,0); return d.toISOString(); };
  const b = el(`<form data-online data-unitsform="${esc(p.id)}">${modalHead("Add units — "+(p.name||"(no name)"), "One job per unit. Every unit is checked like a single job; if one unit fails, nothing is saved.")}
    <div class="fstep" data-title="Units, who and when"><div class="stack">
      ${kept?`<div class="callout warn" data-pukept>${icon("alert","sm")}<div><b>An earlier save of these units was not finished on this phone.</b> Some units may already be on the server. <span data-pukepttxt>${esc(keptTxt(noNew))}</span> <button type="button" class="btn sm" data-puforget>Forget it</button></div></div>`:""}
      <div class="grid g2">
        <div class="field"><label for="puMode">Units</label><select id="puMode" name="mode"><option value="num">Numbered (Unit 1, Unit 2…)</option><option value="list">A typed list (one per line)</option></select></div>
        <div class="field" data-pumode="num"><label for="puCount">How many units *</label><input id="puCount" name="count" type="number" min="1" max="${PU_MAX}" step="1" value="10"></div>
        <div class="field" data-pumode="num"><label for="puPrefix">Label before the number</label><input id="puPrefix" name="prefix" maxlength="40" value="Unit"></div>
        <div class="field" data-pumode="num"><label for="puStart">First number</label><input id="puStart" name="startNo" type="number" min="0" step="1" value="1"></div>
        <div class="field" data-pumode="list" hidden style="grid-column:1/-1"><label for="puList">Unit labels, one per line *</label><textarea id="puList" name="list" rows="5" placeholder="Unit 101&#10;Unit 102&#10;Townhouse 7"></textarea><div class="hint">Up to ${PU_MAX} units. Empty lines are left out.</div></div>
        <div class="hint" style="grid-column:1/-1">A unit label is not an address. No resident names here — add a resident later on each job with Edit (office only).</div>
        <div class="field" style="grid-column:1/-1"><label for="puAddr">Service address of every unit *</label><input id="puAddr" name="addr" maxlength="300" value="${esc(p.siteAddress||"")}" placeholder="Street, city, province"><div class="hint">The project's site address to start with. You can change the address of each unit in the table on the next step.</div></div>
        <div class="field"><label>Trade *</label><select name="requiredTrade">${tradeOptions(defaultTrade())}</select></div>
        <div class="field"><label>Job type *</label><select name="jobType">${JOB_TYPES.map(t=>`<option value="${t}">${cap(t)}</option>`).join("")}</select></div>
        <div class="field"><label>Priority *</label><select name="priority">${PRIORITIES.map(x=>`<option value="${x}" ${x==="normal"?"selected":""}>${cap(x)}</option>`).join("")}</select></div>
        <div class="field" data-pugas><label>Requires licence</label><select name="requiredLicence">${LIC_NEED.map(l=>`<option value="${l}">${l}</option>`).join("")}</select><div class="hint">Set by the dispatcher (default G3), for every unit.</div></div>
        <div class="field"><label for="puWhen">First visit (date &amp; time) *</label><input id="puWhen" type="datetime-local" name="start" value="${esc(toLocalInput(tomorrow()))}"></div>
        <div class="field"><label>Length of each visit *</label><select name="durationMin">${durOptions(60)}</select></div>
        <div class="field"><label>Time between visits</label><select name="gap">${puGapOpts(0)}</select><div class="hint">Travel or break time between one visit and the next of the same technician.</div></div>
      </div>
      <div class="card" data-putechcard><div class="card-h"><h3>${soloMe?"Technician":"Technicians"}</h3>${soloMe?"":`<button type="button" class="btn sm" data-puaddtech>${icon("plus","sm")} Add a technician</button>`}</div>
        ${soloMe?`<div class="hint">Solo: every unit is yours.</div>`:""}<div class="stack" data-putechs></div>
        <div class="field" data-pudist hidden><label for="puDist">Share the units</label><select id="puDist" name="dist">${Object.entries(PU_DIST).map(([k,l])=>`<option value="${k}">${esc(l)}</option>`).join("")}</select><div class="hint">Every technician starts at the first visit time unless you give them their own start time.</div></div></div>
      <div class="hint">Changing anything on this step builds the table again (changes made in the table are lost).</div>
    </div></div>
    <div class="fstep" data-title="Check and save"><div class="stack">
      <div data-punonew></div>
      <div data-putried></div>
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><div data-pusum style="flex:1;min-width:0"></div><button type="button" class="btn sm" data-purecalc title="Times and lengths again from the settings, for each unit's technician in table order">Recalculate times</button></div>
      <div class="stack tight" data-purows></div>
    </div></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online data-pusave>Create jobs</button></div></form>`);
  stepWizard(b, {onShow:i=>{ if (i===1) toPreview(); }});
  showModal(b, {wide:true});
  const f = b;
  const S0 = {cust:kept?.rows?.find(r=>r.job)?.job?.customerId || p.customerId, pid:p.id};
  let rows = [], techs = [], built = null, frozen = false, saving = false;
  /* ---- technician entries (the settings step) ---- */
  const techBox = $("[data-putechs]", b);
  const gasTrade = ()=> !!THEMES[f.requiredTrade.value]?.gas;
  function techRow(t){
    const r = el(`<div class="card" data-putech style="padding:10px"><div class="grid g2">
      <div class="field"><label>Technician</label><select data-tk="tech" ${soloMe?"disabled":""}>${techOpt(t.techId, pickT)}</select></div>
      <label class="check" data-tkown hidden style="align-self:end"><input type="checkbox" data-tk="own" ${t.own?"checked":""}><span>Own start time and length</span></label>
      <div class="field" data-tkownf hidden><label>Their first visit</label><input type="datetime-local" data-tk="start" value="${esc(toLocalInput(t.start || (validDate(f.start.value) ? new Date(f.start.value).toISOString() : tomorrow())))}"></div>
      <div class="field" data-tkownf hidden><label>Their visit length</label><select data-tk="dur">${durOptions(t.dur||Number(f.durationMin.value)||60)}</select></div>
      <div class="field" data-tksup hidden><label>Supervisor (G2 / G1)</label><select data-tk="sup"><option value="">None</option>${sups.map(u=>`<option value="${esc(u.id)}" ${t.supervisorId===u.id?"selected":""}>${esc(userLabel(u))}</option>`).join("")}</select><div class="hint">A G3 is a helper: a named G2/G1 supervisor is needed on every gas job (R32).</div></div>
      <div class="field" data-tksup hidden><label>Supervision type</label><select data-tk="stype"><option value="">—</option>${Object.entries(SUP_TYPES).map(([k,l])=>`<option value="${k}" ${t.supervisionType===k?"selected":""}>${esc(l)}</option>`).join("")}</select></div>
      <div class="field" data-tkg3 hidden><label>G3 task type</label><select data-tk="g3"><option value="">—</option>${Object.entries(G3_TASKS).map(([k,l])=>`<option value="${k}" ${t.g3Task===k?"selected":""}>${esc(l)}</option>`).join("")}</select><div class="hint">General supervision: the G3 needs a sign-off for this task type (215/01 s.22(1)).</div></div>
      </div>${soloMe?"":`<button type="button" class="btn sm ghost" data-tkdel>Remove</button>`}</div>`);
    $("[data-tkdel]", r)?.addEventListener("click", ()=>{ if (frozen) return; r.remove(); techUi(); dirty(); });
    return r;
  }
  const readTechs = ()=> $$("[data-putech]", b).map(r=>{ const v = k=> $(`[data-tk="${k}"]`, r);
    const tech = soloMe ? soloMe.id : (v("tech").value || null), u = tech ? userById(tech) : null;
    const g3 = gasTrade() && !!u && licOf(u)==="G3";
    const many = $$("[data-putech]", b).length>1, own = many && v("own").checked;
    const st = validDate(v("start").value);
    return {techId:tech, own, start: own ? (st ? st.toISOString() : null) : null, dur: own ? Number(v("dur").value) : null,
      supervisorId: g3 ? (v("sup").value||null) : null, supervisionType: g3 ? (v("stype").value||null) : null,
      g3Task: g3 && v("stype").value==="general" && g3TaskOk(v("g3").value) ? v("g3").value : null}; });
  /* Extra options only when needed: own start / length with 2+ technicians; supervision for a G3 on a gas trade; the split
     choice with 2+ technicians. */
  function techUi(){
    const list = $$("[data-putech]", b), many = list.length>1;
    list.forEach(r=>{
      const v = k=> $(`[data-tk="${k}"]`, r), id = soloMe ? soloMe.id : v("tech").value, u = id ? userById(id) : null;
      const g3 = gasTrade() && !!u && licOf(u)==="G3";
      $("[data-tkown]", r).hidden = !many;
      $$("[data-tkownf]", r).forEach(x=> x.hidden = !(many && v("own").checked));
      $$("[data-tksup]", r).forEach(x=> x.hidden = !g3);
      $("[data-tkg3]", r).hidden = !(g3 && v("stype").value==="general");
      const del = $("[data-tkdel]", r); if (del) del.hidden = !many;
    });
    $("[data-pudist]", b).hidden = !many;
    $$("[data-pugas]", b).forEach(x=> x.hidden = !gasTrade());
    $$("[data-pumode]", b).forEach(x=> x.hidden = x.dataset.pumode!==f.mode.value);
  }
  $("[data-puaddtech]", b)?.addEventListener("click", ()=>{ if (frozen) return; techBox.appendChild(techRow({})); techUi(); dirty(); });
  /* Any change on the settings step makes the table be built again. */
  const dirty = ()=>{ if (!frozen) built = null; };
  $(".fstep", b).addEventListener("change", ()=>{ techUi(); dirty(); });
  $(".fstep", b).addEventListener("input", dirty);
  /* ---- settings → rows ---- */
  function readSettings(){
    const n = s=> { const x = String(s??"").trim(); return /^\d+$/.test(x) ? Number(x) : NaN; };
    return {mode:f.mode.value==="list" ? "list" : "num", count:n(f.count.value), startNo:n(f.startNo.value), prefix:f.prefix.value, list:f.list.value, addr:f.addr.value.trim(),
      trade:f.requiredTrade.value, jobType:f.jobType.value, priority:f.priority.value, need:LIC_NEED.includes(f.requiredLicence.value) ? f.requiredLicence.value : "G3",
      start:validDate(f.start.value) ? new Date(f.start.value).toISOString() : null, dur:Number(f.durationMin.value), gap:Number(f.gap.value)||0, dist:Object.hasOwn(PU_DIST, f.dist.value) ? f.dist.value : "blocks"};
  }
  /* Settings check (before the table is built). Returns false with the message shown on the field. */
  function settingsOk(s, t){
    if (s.mode==="num"){
      if (!Number.isInteger(s.count) || s.count<1){ fieldErr(f.count, "Enter how many units (1 or more)."); return false; }
      if (s.count>PU_MAX){ fieldErr(f.count, `At most ${PU_MAX} units at once. Add the rest in a second batch.`); return false; }
      if (!Number.isInteger(s.startNo)){ fieldErr(f.startNo, "Enter the first number (0 or more)."); return false; }
    } else {
      const l = puLabels(s);
      if (!l.length){ fieldErr(f.list, "Type at least one unit label (one per line)."); return false; }
      if (l.length>PU_MAX){ fieldErr(f.list, `${l.length} units typed — at most ${PU_MAX} at once. Add the rest in a second batch.`); return false; }
    }
    if (!s.start){ fieldErr(f.start, "Enter the date and time of the first visit."); return false; }
    if (!Number.isInteger(s.dur) || s.dur<CAL_SNAP || s.dur>1440){ fieldErr(f.durationMin, "Choose the length of each visit."); return false; }
    const ids = t.map(x=>x.techId||"");
    if (new Set(ids).size!==ids.length){ fieldErr($$("[data-putech] [data-tk=tech]", b)[ids.findIndex((x,i)=>ids.indexOf(x)!==i)] || f.start, "Each technician (and “Unassigned”) only once in the list."); return false; }
    const badOwn = t.findIndex(x=> x.own && (!x.start || !Number.isInteger(x.dur)));
    if (badOwn>=0){ fieldErr($$("[data-putech]", b)[badOwn].querySelector('[data-tk="start"]'), "Enter this technician's own first visit."); return false; }
    return true;
  }
  /* Times: each technician's units in table order, from their start time, one visit length + the time between visits apart. */
  function retime(list, s, t){
    const next = new Map();
    list.forEach(r=>{
      const ti = Math.max(0, t.findIndex(x=>(x.techId||null)===(r.techId||null))), te = t[ti] || {};
      const st = te.own && te.start ? te.start : s.start, dur = te.own && Number.isInteger(te.dur) ? te.dur : s.dur;
      const k = next.get(ti) || 0; next.set(ti, k+1);
      r.when = new Date(ts(st) + k*(dur + s.gap)*60000).toISOString(); r.dur = dur;
    });
  }
  function buildRows(){
    const s = readSettings(), t = readTechs();
    if (!settingsOk(s, t)) return false;
    const labels = puLabels(s), split = puSplit(labels.length, t.length, s.dist);
    rows = labels.map((label, i)=>({i, label, addr:s.addr, techId:t[split[i]].techId||null, when:null, dur:s.dur}));
    retime(rows, s, t); techs = t; built = s; return true;
  }
  /* ---- one unit → the job it would save (same fields as the single job form; flat project fields) ---- */
  function jobOf(r, s, t){
    const te = t.find(x=>(x.techId||null)===(r.techId||null)) || {};
    const all = {customerId:S0.cust, siteAddress:String(r.addr||"").trim(), scheduledAt:r.when, technicianId:soloMe ? soloMe.id : (r.techId||null), requiredTrade:s.trade, jobType:s.jobType,
      priority:s.priority, equipmentId:null, durationMin:r.dur, requiredLicence:s.need, supervisorId:te.supervisorId||null, supervisionType:te.supervisionType||null, firstActivation:false,
      g3Task:te.g3Task||null, projectId:S0.pid, unitLabel:String(r.label||"").trim(), residentName:null, residentPhone:null};
    if (!all.technicianId){ all.supervisorId = null; all.supervisionType = null; all.g3Task = null; }
    if (!THEMES[all.requiredTrade]?.gas){ delete all.requiredLicence; delete all.supervisorId; delete all.supervisionType; delete all.firstActivation; delete all.g3Task; }
    return all;
  }
  /* ---- the checks of every unit. ctx = fresh data on save ({jobs, rules}); default what is loaded. ---- */
  function checkAll(ctx){
    const s = built, t = techs, ids = new Set(rows.map(r=>r.cid).filter(Boolean));
    const base = {rules:ctx?.rules, jobs:(ctx?.jobs || S.jobs).filter(x=>x && !ids.has(x.id))};
    const pathOff = !jobTrades().includes(s.trade), soloOff = !!soloMe && soloGasBlocked(soloMe, {requiredTrade:s.trade});
    const seen = new Set(visibleJobs().map(j=>j.id)); /* only jobs this person may see (Q11 a) */
    const projUnits = new Set(projJobs({id:S0.pid}).filter(j=>!ids.has(j.id) && seen.has(j.id)).map(j=>String(j.unitLabel||"").trim().toLowerCase()).filter(Boolean));
    const labelN = new Map(); rows.forEach(r=>{ const k = String(r.label||"").trim().toLowerCase(); labelN.set(k, (labelN.get(k)||0)+1); });
    const siteCache = new Map();
    rows.forEach(r=>{
      const m = r.job || jobOf(r, s, t), blocks = [], warns = [];
      if (r.created){ r.chk = {blocks, warns}; return; }
      if (!m.unitLabel) blocks.push("Enter the unit label.");
      else if (m.unitLabel.length>60) blocks.push("The unit label is too long (60 characters at most).");
      if (!m.siteAddress) blocks.push("Enter the service address.");
      else if (m.siteAddress.length>300) blocks.push("The address is too long (300 characters at most).");
      if (!Number.isInteger(m.durationMin) || m.durationMin<CAL_SNAP || m.durationMin>1440) blocks.push("Choose the length of the visit.");
      if (pathOff) blocks.push(`This trade's path (${pathLabel(pathOfTrade(s.trade))}) is not turned on for the company. The owner turns paths on under Settings → Company.`);
      if (soloOff) blocks.push(SOLO_REFUSE+" "+soloWhy(soloMe));
      const chk = schedCheck(checkInput(m, {jobId:r.cid||null, fromTechId:null, teamId:null}), base);
      chk.blocks.forEach(x=>blocks.push(x)); chk.warns.forEach(x=>warns.push(x));
      /* Overlap with another new unit of this batch (same technician): always a block (Claude's safe choice — owner question). */
      if (m.technicianId && Number.isFinite(ts(m.scheduledAt))){
        const a = ts(m.scheduledAt), e = a + durOf(m)*60000;
        rows.forEach(o=>{ if (o===r) return; const om = o.job || jobOf(o, s, t);
          if (om.technicianId!==m.technicianId || !Number.isFinite(ts(om.scheduledAt))) return;
          const oa = ts(om.scheduledAt), oe = oa + durOf(om)*60000;
          if (oa < e && oe > a) blocks.push(`Overlap in this batch: ${userById(m.technicianId)?.name||"the technician"} also has ${om.unitLabel||"another unit"} (row ${o.i+1}) ${fmtTime(om.scheduledAt)}–${fmtTime(new Date(oe).toISOString())}.`); });
      }
      const lk = m.unitLabel.toLowerCase();
      if (lk && labelN.get(lk)>1) warns.push("The same unit label is used more than once in this batch.");
      if (lk && projUnits.has(lk)) warns.push("This project already has a job with this unit label.");
      /* Red tags / gas safety at the address (the single job form shows them the same way: information, never a block). */
      if (m.siteAddress){
        const gk = m.siteAddress.toLowerCase();
        if (!siteCache.has(gk)){ const o = {customerId:m.customerId, address:m.siteAddress, equipmentId:null};
          siteCache.set(gk, gasRules({requiredTrade:m.requiredTrade}) ? siteWarnings(o) : gasSafetyInfo(o).map(x=>GAS_INFO_HEAD+" "+x+" — information only.")); }
        siteCache.get(gk).forEach(x=>warns.push(x));
      }
      r.chk = {blocks, warns};
    });
    return rows.filter(r=>!r.created && r.chk.blocks.length);
  }
  /* ---- the table (preview) ---- */
  const rowsBox = $("[data-purows]", b);
  const techName = id=> id ? (userById(id)?.name || "Unknown technician") : "Unassigned";
  function drawRows(){
    rowsBox.innerHTML = "";
    const opts = sel=> techs.map(x=>`<option value="${esc(x.techId||"")}" ${(x.techId||null)===(sel||null)?"selected":""}>${esc(techName(x.techId))}</option>`).join("");
    rows.forEach(r=>{
      const m = r.job;
      const n = el(`<div class="card" data-purow="${r.i}" style="padding:10px"><div class="row" style="gap:8px;align-items:center;justify-content:space-between"><b>Row ${r.i+1}</b><span data-pust></span></div>
        <div class="grid g2">
          <div class="field"><label>Unit label *</label><input data-rk="label" maxlength="60" value="${esc(m ? m.unitLabel : r.label)}"></div>
          <div class="field"><label>Service address *</label><input data-rk="addr" maxlength="300" value="${esc(m ? m.siteAddress : r.addr)}"></div>
          <div class="field"><label>Technician</label><select data-rk="tech" ${soloMe?"disabled":""}>${opts(m ? m.technicianId : r.techId)}</select></div>
          <div class="field"><label>Date &amp; time *</label><input type="datetime-local" data-rk="when" value="${esc(toLocalInput(m ? m.scheduledAt : r.when))}"></div>
          <div class="field"><label>Length *</label><select data-rk="dur">${durOptions(m ? m.durationMin : r.dur)}</select></div>
        </div><div class="stack tight" data-pumsg></div></div>`);
      n._row = r; r.node = n; rowsBox.appendChild(n);
    });
    if (frozen) lockAll();
    drawStatus();
  }
  function readRow(n){
    const r = n._row, v = k=> $(`[data-rk="${k}"]`, n);
    r.label = v("label").value; r.addr = v("addr").value; r.techId = soloMe ? soloMe.id : (v("tech").value || null);
    const d = validDate(v("when").value); r.when = d ? d.toISOString() : null; r.dur = Number(v("dur").value);
  }
  function drawStatus(){
    let bad = 0, warn = 0, done = 0;
    rows.forEach(r=>{
      const n = r.node; if (!n) return; const c = r.chk || {blocks:[], warns:[]};
      if (r.created) done++; else if (c.blocks.length) bad++; else if (c.warns.length) warn++;
      $("[data-pust]", n).innerHTML = r.created ? `<span class="pill ok" data-pucreated>Created ${esc(r.ref||"")}</span>` : c.blocks.length ? `<span class="pill bad" data-pufail>Can't save</span>`
        : r.tried ? `<span class="pill warn" data-pupending>Not created yet</span>` : c.warns.length ? `<span class="pill warn" data-puwarn>${c.warns.length} warning(s)</span>` : `<span class="pill ok" data-puok>Ready</span>`;
      $("[data-pumsg]", n).innerHTML = c.blocks.map(x=>`<div class="callout bad" data-block>${icon("alert","sm")}<div><b>${esc(x)}</b></div></div>`).join("")+c.warns.map(x=>`<div class="callout warn">${icon("alert","sm")}<div>${esc(x)}</div></div>`).join("");
      n.dataset.pustate = r.created ? "created" : c.blocks.length ? "fail" : "ok";
    });
    const left = rows.length - done;
    $("[data-pusum]", b).innerHTML = `<b>${rows.length} unit(s)</b>${done?` · ${done} created`:""}${bad?` · <span style="color:var(--bad)">${bad} can't be saved</span>`:""}${warn?` · ${warn} with warnings`:""}`
      + `<div class="hint">${bad ? "Nothing is saved while any unit can't be saved. Change the rows marked “Can't save”, or go Back." : "Every unit passes its technician's checks."}</div>`;
    const sv = $("[data-pusave]", b); sv.textContent = noNew ? "Finish" : frozen ? `Try again (${left} unit(s) left)` : `Create ${rows.length} job(s)`;
    drawNoNew();
  }
  /* The job of a unit from its table row (fixed when the batch is frozen; again for a unit never sent that was edited after). */
  function jobFor(r){ const m = jobOf(r, built, techs);
    m.teamId = m.technicianId ? jobTeamFor({}, m.technicianId) : (managedTeams(S.userId).length===1 ? managedTeams(S.userId)[0].id : null);
    m.tz = "America/Toronto"; return m; }
  const editable = r=> !r.tried && !r.created;
  /* Frozen: only a unit never sent may be changed (its job is made again from the row and kept on this phone). */
  const readUntried = n=>{ const r = n._row; readRow(n); r.job = jobFor(r); };
  rowsBox.addEventListener("change", e=>{ const n = e.target.closest("[data-purow]"); if (!n) return;
    if (frozen){ if (saving || noNew || !editable(n._row)) return; readUntried(n); keep(); } else readRow(n);
    checkAll(); drawStatus(); });
  $("[data-purecalc]", b).addEventListener("click", ()=>{ if (frozen || !built) return; $$("[data-purow]", b).forEach(readRow); retime(rows, built, techs); drawRows(); checkAll(); drawStatus(); });
  function toPreview(){
    if (frozen){ drawStatus(); return; }
    if (!built){ if (!buildRows()){ f._step(0); return; } drawRows(); }
    checkAll(); drawStatus();
  }
  /* ---- after a write was tried: the batch is fixed (only the missing units can be created, exactly as tried) ---- */
  function lockAll(){
    $$("input,select,textarea", b).forEach(x=>{ x.disabled = true; });
    $$("[data-puaddtech],[data-tkdel],[data-purecalc]", b).forEach(x=>{ x.disabled = true; });
    /* Units never sent stay editable (the technician stays fixed for Solo) — not while a save runs (checked rows can't change). */
    if (!saving && !noNew) rows.forEach(r=>{ if (r.node && editable(r)) $$("[data-rk]", r.node).forEach(x=>{ x.disabled = x.dataset.rk==="tech" && !!soloMe; }); });
    /* W4: "Forget it" is refused while a save runs (that save would write the kept batch back after it was forgotten). */
    $$("[data-puforget]", b).forEach(x=>{ x.disabled = saving; });
    $("[data-putried]", b).innerHTML = `<div class="callout warn">${icon("lock","sm")}<div><b>Locked: a save of these units was already tried.</b> Units marked “Created” are on the server. Units already sent are locked and “Try again” creates them exactly as shown — never twice. Units not sent yet can still be changed in the table; they are checked again on “Try again”. To change a created unit, open its job and use Edit.</div></div>`;
  }
  /* W2: the project is closed / inactive — say so in simple words, with "Forget it" next to the text (the save button is "Finish"). */
  function drawNoNew(){
    const box = $("[data-punonew]", b); if (!box) return;
    const kt = $("[data-pukepttxt]", b); if (kt) kt.textContent = keptTxt(noNew);
    if (!noNew){ box.innerHTML = ""; return; }
    const why = puNoNewWhy(projectById(S0.pid)), dis = saving ? "disabled" : "";
    box.innerHTML = `<div class="callout bad" data-punonewmsg>${icon("lock","sm")}<div><b>This project is ${why}, so no new units can be added.</b> Press “Finish” to check the units already sent and to save their missing follow-up steps (timeline entry, notices, audit line). Units that were not created will not be created. Press “Forget it” to remove the unfinished save from this phone. <button type="button" class="btn sm" data-puforget ${dis}>Forget it</button></div></div>`;
    bindForget();
  }
  const keep = ()=> puKeep(S0.pid, {v:1, pid:S0.pid, at:now(), s:built, techs, rows:rows.map(r=>({i:r.i, cid:r.cid, ref:r.ref||null, tried:!!r.tried, created:!!r.created, job:r.job, fu:r.fu||{}, fuT:r.fuT||{}, au:!!r.au, auId:r.auId||null, auT:!!r.auT}))});
  /* ---- a kept, unfinished batch from this phone: restored as it was (locked) ---- */
  function restore(k){
    built = k.s; techs = k.techs||[]; frozen = true;
    rows = k.rows.map(x=>({i:x.i, cid:x.cid, ref:x.ref, tried:x.tried, created:x.created, job:x.job, fu:x.fu||{}, fuT:x.fuT||{}, au:!!x.au, auId:x.auId||null, auT:!!x.auT, label:x.job?.unitLabel, addr:x.job?.siteAddress, techId:x.job?.technicianId||null, when:x.job?.scheduledAt, dur:x.job?.durationMin}));
    b._cids = {}; rows.forEach(r=>{ b._cids["u"+r.i] = {id:r.cid, tried:r.tried}; });
    f.mode.value = built?.mode==="list" ? "list" : "num";
    if (built){ f.count.value = built.count||""; f.startNo.value = Number.isInteger(built.startNo) ? built.startNo : ""; f.prefix.value = built.prefix||""; f.list.value = built.list||""; f.addr.value = built.addr||"";
      /* The rest of the settings as they were saved (the supervisor fields depend on the trade: set it before techUi). */
      if (built.trade) f.requiredTrade.value = built.trade; if (built.jobType) f.jobType.value = built.jobType; if (built.priority) f.priority.value = built.priority;
      if (built.need) f.requiredLicence.value = built.need; if (built.start) f.start.value = toLocalInput(built.start);
      if (Number.isInteger(built.dur)) f.durationMin.value = String(built.dur); f.gap.value = String(built.gap||0); f.dist.value = built.dist||"blocks"; }
    techBox.innerHTML = ""; techs.forEach(t=>techBox.appendChild(techRow(t))); techUi();
    drawRows(); f._step(1);
  }
  /* W4: refused while a save runs (that save would write the kept batch back after it was forgotten). */
  function bindForget(){ $$("[data-puforget]", b).forEach(x=>{ if (x._bound) return; x._bound = true; x.addEventListener("click", async ()=>{
    if (saving) return;
    if (!(await confirmBox("Forget the unfinished save?", "Units of this save may still reach the server. Check the project's job list before adding these units again.", "Forget", true))) return;
    if (saving) return;
    puKeep(S0.pid, null); closeOverlay(); if (puMay(projectById(S0.pid))) openUnitsForm(S0.pid); else render();
  }); }); }
  bindForget();
  /* ---- follow-ups, once per created job (fixed ids, so even a second run never doubles them) ---- */
  async function onceDoc(path, rec, retry){ const r = await createDocR(path, rec, true, retry); return r.ok ? (r.existed ? (r.data||rec) : rec) : null; }
  async function followUps(){
    const who = me()?.name||ROLE_LABELS[S.role], newly = [];
    for (const r of rows){
      if (!r.created) continue;
      const j = jobById(r.cid) || Object.assign({id:r.cid, refNumber:r.ref}, r.job); r.fu = r.fu || {}; r.fuT = r.fuT || {};
      if (!r.fu.ev){ const rec = {type:"created", at:now(), by:who, byId:me()?.id||null, note:j.technicianId ? `Assigned to ${userById(j.technicianId)?.name||"a technician"}` : "Waiting for a technician"};
        const re = !!r.fuT.ev; r.fuT.ev = true; keep();
        const got = await onceDoc(`jobs/${r.cid}/events/created`, rec, re);
        if (got){ r.fu.ev = true; const evs = (S.jobSub[r.cid] = S.jobSub[r.cid]||emptySub()).events; if (!evs.some(e=>e && e.id==="created")) evs.push(Object.assign({}, got, {id:"created"})); } }
      if (!r.fu.nt){
        if (!j.technicianId) r.fu.nt = true;
        else { const rec = withLevel({message:`New job ${j.refNumber} for you · ${fmtDate(j.scheduledAt)}.`, at:now(), readBy:[], fromId:me()?.id||null, byId:me()?.id||null, toUser:j.technicianId, jobId:r.cid});
          const re = !!r.fuT.nt; r.fuT.nt = true; keep();
          const got = await onceDoc(`notifications/nb_${r.cid}`, rec, re);
          if (got){ r.fu.nt = true; if (!S.notifications.some(x=>x && x.id==="nb_"+r.cid)) S.notifications.unshift(Object.assign({id:"nb_"+r.cid}, got)); } }
      }
      if (!r.fu.sup){
        const s = j.supervisorId ? userById(j.supervisorId) : null;
        if (!s) r.fu.sup = true;
        else {
          const ev = {type:"supervision", at:now(), by:who, byId:me()?.id||null, note:`Supervisor named: ${s.name} (${licOf(s)}) — ${supTypeLabel(j.supervisionType)}. Set by ${who}.`, supervisorId:s.id, supervisionType:j.supervisionType||null};
          const re = !!r.fuT.sup; r.fuT.sup = true; keep();
          const g1 = await onceDoc(`jobs/${r.cid}/events/supnamed`, ev, re);
          let g2 = true;
          if (g1 && s.id!==S.userId){ const rec = withLevel({message:`You are the named ${supNorm(j.supervisionType)==="direct"?"direct (on site)":"general"} supervisor for ${j.refNumber} — ${userById(j.technicianId)?.name||"unassigned"}, ${fmtDate(j.scheduledAt)}. It is on your calendar.`, at:now(), readBy:[], fromId:me()?.id||null, byId:me()?.id||null, toUser:s.id, jobId:r.cid});
            g2 = await onceDoc(`notifications/ns_${r.cid}`, rec, re); }
          if (g1){ const evs = (S.jobSub[r.cid] = S.jobSub[r.cid]||emptySub()).events; if (!evs.some(e=>e && e.id==="supnamed")) evs.push(Object.assign({}, g1, {id:"supnamed"})); }
          if (g1 && g2) r.fu.sup = true;
        }
      }
      if (!r.au) newly.push(r);
    }
    /* One project audit line per group of added units (job refs and the project name only; no unit or resident data — Q10).
       Fixed id per group (auditlog/pu_<first unit's job id>), the group fixed once (r.auId) and marked tried (r.auT) and kept
       BEFORE the write: a later run reads first, so a late first write is found and the line is never written twice.
       Same record as auditAdd ({at, by, byId} + type, projectId, what). */
    const fresh = newly.filter(r=>!r.auId); if (fresh.length){ const id = "pu_"+fresh[0].cid; fresh.forEach(r=>{ r.auId = id; }); }
    const pn = projectById(S0.pid)?.name || S0.pid;
    for (const id of [...new Set(newly.map(r=>r.auId))]){
      const grp = newly.filter(r=>r.auId===id), re = grp.some(r=>r.auT);
      const rec = Object.assign({at:now(), by:who, byId:S.userId||null}, {type:"project", projectId:S0.pid, what:`Add units: ${grp.length} unit(s) added to the project ${pn} — ${grp.map(r=>r.ref).join(", ")}.`});
      grp.forEach(r=>{ r.auT = true; }); keep();
      const got = await onceDoc("auditlog/"+id, rec, re);
      if (got){ grp.forEach(r=>{ r.au = true; }); if (!S.auditlog.some(a=>a && a.id===id)) S.auditlog.push(Object.assign({id}, got)); }
    }
    return rows.every(r=>!r.created || (r.fu.ev && r.fu.nt && r.fu.sup && r.au));
  }
  if (kept) restore(kept);
  else { techBox.appendChild(techRow(soloMe ? {techId:soloMe.id} : {})); techUi(); }
  /* ---- save ---- */
  /* Review W2: a "Try again" locks every input first (an edit typed while the save runs would be dropped without a word).
     Re-review W3: EVERY save locks every input before its first wait (holdAll), so nothing changes between reading the rows and
     the checks. A save that stops before any write (nothing tried) gives the inputs back exactly as they were. */
  let held = null;
  function holdAll(){ held = held || new Map(); $$("input,select,textarea,[data-puaddtech],[data-tkdel],[data-purecalc],[data-puforget]", b).forEach(x=>{ if (!held.has(x)) held.set(x, x.disabled); x.disabled = true; }); }
  /* W1: the save takes the project's lock (once "proj:"+pid), like Close / Inactive / Reopen / Billing (12c-project-actions.js),
     so they can't run at the same moment as an Add units save on this phone. */
  onSubmit(b, ()=> projOnce(S0.pid, async ()=>{ saving = true; held = null;
    /* Only redraws the "Locked" box (and disables "Forget it"): holdAll() in saveUnits is the real lock of every input. */
    if (frozen) lockAll();
    try{ await saveUnits(); } finally { saving = false;
    if (b.isConnected){ if (frozen) lockAll(); else if (held) held.forEach((d, x)=>{ x.disabled = d; }); } held = null; } }));
  /* Joint re-review W5: close only this form's own window (and a box stacked on it) — never a window opened after Cancel.
     Returns false when this form was already closed. */
  const closeOwn = ()=>{ const ov = b.closest(".overlay"); if (!ov || !ov.isConnected) return false;
    const kids = Array.from($("#overlays").children), k = kids.indexOf(ov);
    (k<0 ? [ov] : kids.slice(k)).forEach(c=>{ if (c._cancel){ try{ c._cancel(); }catch(e){ console.error(e); } } c.remove(); }); return true; };
  /* Joint re-review W2: the mode after a stop (closed / inactive meanwhile → "Finish"; open again → "Try again"); rights lost
     (W3) → this form closes and the "Forget it" only window opens. */
  const modeOf = p=> frozen && !puMay(p) && puMayKept(p);
  function reMode(){
    if (!b.isConnected || !frozen) return;
    const p = projectById(S0.pid);
    if (puLostOnly(p)){ closeOwn(); puLostForm(p); return; }
    const nn = modeOf(p); if (nn!==noNew){ noNew = nn; drawStatus(); }
  }
  async function saveUnits(){
    const p0 = projectById(S0.pid);
    /* W2: closed / inactive since the form opened (live sync): a kept (frozen) batch finishes only (no new unit writes). */
    const nn = modeOf(p0);
    /* Fix round 3: rights lost (W3) before the press — the "Forget it" only window opens, as after a mid-batch stop. */
    if (!puMay(p0) && !nn){ toast(puRefuse(p0), "bad"); const lost = puLostOnly(p0); if (closeOwn()){ render(); if (lost) puLostForm(p0); } return; }
    /* Joint re-review W2: the mode changed since the form was drawn ("Finish" ↔ "Try again"): redraw it in the new mode and
       write nothing — the person presses again after reading it. "Finish" never writes a unit. */
    if (nn!==noNew){ noNew = nn; drawStatus();
      toast(nn ? `This project is ${puNoNewWhy(p0)} now, so no new units can be added — nothing was saved. Press “Finish” to save the follow-up steps of the units already sent, or press “Forget it” to remove the unfinished save from this phone.`
        : "This project is open again — nothing was saved. Check the units and press “Try again”.", "bad");
      return; }
    if (!frozen){
      if (!built){ if (!buildRows()) return; drawRows(); }
      else $$("[data-purow]", b).forEach(readRow);
      if (f._step) f._step(1);
    } else if (!noNew) $$("[data-purow]", b).forEach(n=>{ if (editable(n._row)) readUntried(n); });
    holdAll();
    /* A unit tried before (it may have arrived late): read first. Found = created (never written again). */
    for (const r of rows.filter(x=>x.tried && !x.created)){
      const chk = await createCheck("jobs/"+r.cid);
      if (chk.state==="unknown"){ createUnknown("jobs/"+r.cid, chk); keep(); drawStatus(); return; }
      if (chk.state==="yes"){ r.created = true; const d = chk.data||{}; r.ref = d.refNumber || r.ref; if (!jobById(r.cid)) S.jobs.push(Object.assign({id:r.cid}, d)); S.jobSub[r.cid] = S.jobSub[r.cid] || emptySub(); }
    }
    /* Fresh read of the project (the local copy is updated). {fp} (null = not found) or {unknown: the read result}. */
    async function projFresh(){
      const pc = await createCheck("projects/"+S0.pid);
      if (pc.state==="unknown") return {unknown:pc};
      const fp = pc.state==="yes" ? Object.assign({}, pc.data||{}, {id:S0.pid}) : null;
      if (fp){ const loc = projectById(S0.pid); if (loc){ Object.keys(loc).forEach(k=>{ if (k!=="id") delete loc[k]; }); Object.assign(loc, fp); } }
      return {fp};
    }
    /* Why no (more) units may be written into this project now ("" = fine). */
    const projStop = fp=> !fp || !projEditable(fp) || !can.editProject(fp) || !projVisible(fp) ? (fp && projEditable(fp) && projViewOnly(fp) ? PROJ_VIEW_ONLY : "This project was closed, made inactive, removed or moved out of your teams meanwhile — no units were created.")
      : !projSoloAddOk(fp) ? PROJ_SOLO_ONLY.replace(/\.$/, "")+" — no units were created."
      : fp.customerId!==S0.cust ? "The project's paying customer was changed meanwhile — no units were created. Close the form and start again."
      : !customerById(S0.cust) ? "The project's paying customer was not found. Check the project first — no units were created." : "";
    const finish = async noCheck=>{
      const allDone = rows.every(r=>r.created), fuOk = await followUps();
      if (allDone && fuOk){ puKeep(S0.pid, null); b._cids = {}; const open = closeOwn(); toast(`${rows.length} job(s) created in the project.`);
        /* W5: move to the project page only if this form was still open (another window opened after Cancel stays). */
        if (open){ if (S.view.projectId===S0.pid) render(); else openProject(S0.pid); } else if (S.view.projectId===S0.pid && !S.view.jobId) render();
        return true; }
      if (frozen) keep();
      const keepChk = new Map(rows.map(r=>[r, r.chk])); drawRows();
      if (noCheck) rows.forEach(r=>{ if (!r.created) r.chk = keepChk.get(r); }); else checkAll();
      drawStatus();
      if (allDone) toast("Every unit was created, but some follow-up steps (timeline / notices / audit line) couldn't be saved yet. Press Try again.", "bad");
      return false;
    };
    let missing = rows.filter(r=>!r.created);
    if (!missing.length){ await finish(); return; }
    /* W2: closed / inactive project — follow-ups of the created units only; the units not created are never written. */
    if (noNew){
      const ok = await finish(true);
      if (!ok && b.isConnected){ const nDone = rows.filter(r=>r.created).length, fuLeft = rows.some(r=> r.created && !(r.fu?.ev && r.fu?.nt && r.fu?.sup && r.au));
        toast(`This project is ${puNoNewWhy(projectById(S0.pid))}, so no new units can be added. ${nDone} of ${rows.length} unit(s) were created. ${fuLeft ? "Some follow-up steps (timeline / notices / audit line) couldn't be saved yet — press Finish again." : "Their follow-up steps are saved."} The units not created will not be created — press “Forget it” to remove the unfinished save from this phone.`, "bad"); }
      return;
    }
    /* Fresh read of the project: open, active, still this person's to add jobs to, same paying customer. */
    const pr = await projFresh();
    if (pr.unknown){ createUnknown("projects/"+S0.pid, pr.unknown); if (frozen) await finish(); return; }
    const stop = projStop(pr.fp);
    if (stop){ toast(stop.replace("no units were created", frozen ? "no more units were created" : "no units were created"), "bad"); if (frozen){ await finish(); reMode(); } return; }
    /* Fresh schedule data (company rules, teams, the people involved, every job) — then every missing unit is checked. */
    const pre = frozen ? rows : rows.map(r=>Object.assign(r, {job:null}));
    const people = new Set(); pre.forEach(r=>{ const m = r.job || jobOf(r, built, techs); if (m.technicianId) people.add(m.technicianId); if (m.supervisorId) people.add(m.supervisorId); });
    const fr = await calFresh([...people]); if (!fr){ if (frozen) await finish(); return; }
    const bad = checkAll(fr); drawStatus();
    if (bad.length){
      toast(`${bad.length} unit(s) can't be saved — ${frozen ? "no more units were created" : "nothing was saved"}. See the rows marked “Can't save”.`, "bad");
      const n0 = bad[0].node; if (n0){ try{ n0.scrollIntoView({block:"center"}); }catch(e){} }
      if (frozen) await finish(true);
      return;
    }
    /* Freeze: the job of each unit is fixed from now on (ids made before the first write, kept across retries). */
    if (!frozen){
      rows.forEach(r=>{ r.cid = formCid(b, "u"+r.i, "job").id; r.job = jobFor(r); r.fu = {}; r.fuT = {}; });
      frozen = true;
    }
    /* Consecutive JOB numbers from the fresh read: kept from an earlier try when still free, else new ones after the highest. */
    const refs = new Map(); fr.jobs.forEach(x=>{ const k = String(x.refNumber||""); if (k) refs.set(k, x.id); }); S.jobs.forEach(x=>{ const k = String(x.refNumber||""); if (k && !refs.has(k)) refs.set(k, x.id); });
    missing = rows.filter(r=>!r.created);
    if (!missing.every(r=> r.ref && (!refs.has(r.ref) || refs.get(r.ref)===r.cid))){
      let n = Math.max(1000, ...[...refs.keys()].map(refNum).filter(x=>!isNaN(x)))+1;
      missing.forEach(r=>{ while (refs.has("JOB-"+n)) n++; r.ref = "JOB-"+n; refs.set(r.ref, r.cid); n++; });
    }
    keep(); lockAll(); drawRows();
    /* Write the missing units one by one; the first failure stops (the rest stay "not created yet" for Try again). */
    const by = me()?.name||ROLE_LABELS[S.role];
    /* Highest JOB number first: once it is on the server, a job made meanwhile elsewhere (uniqueRef) gets a number above the
       whole batch, never one of the batch's numbers. A job made elsewhere BEFORE that first write landed may have taken one of
       the batch's numbers: right after the first write the numbers are read again and, if one is taken, the units not written
       yet get new numbers above everything (then the same again for the new highest). */
    const high = (x, y)=> refNum(y.ref) - refNum(x.ref);
    const queue = [...missing].sort(high);
    let refused = null, refusedWas = false, recheck = true, nW = 0, halt = "";
    while (queue.length){
      const r = queue.shift();
      const job = Object.assign({refNumber:r.ref, status:"assigned", leakTest:{status:"not_set"}, createdAt:now(), createdBy:by}, r.job);
      const wasTried = r.tried; r.tried = true; b._cids["u"+r.i].tried = true; keep();
      const wr = await writeDocR("jobs/"+r.cid, job);
      if (!wr.ok){
        /* Review S3 (same rule as the job form's W2): a hard refusal wrote nothing — the unit is not "tried", so it stays editable.
           Re-review W1: but a unit tried in an EARLIER run stays "tried" (that earlier write may still land, and a refusal of this
           write may be the server's update rule on it) — the next Try again reads first and finds it. */
        if (wr.hard && !wr.timedOut){ refused = r; refusedWas = wasTried; if (!wasTried){ r.tried = false; b._cids["u"+r.i].tried = false; keep(); } }
        drawStatus(); break;
      }
      r.created = true; if (!jobById(r.cid)) S.jobs.push(Object.assign({id:r.cid}, job)); S.jobSub[r.cid] = S.jobSub[r.cid] || emptySub();
      /* Joint review W1: the project is read again after the first write and after every 10 writes from then on (writes 1, 11,
         21, …). Closed, made inactive, no longer this person's to add to (or another paying customer): stop — the frozen
         "no more units were created" path (the follow-ups of the units already created still run in finish()). */
      if (queue.length && (++nW-1)%10===0){
        const pr = await projFresh();
        if (pr.unknown){ createUnknown("projects/"+S0.pid, pr.unknown, true); halt = "Couldn't check the project again — no more units were created. Press Try again."; drawStatus(); break; }
        const st = projStop(pr.fp);
        if (st){ halt = st.replace("no units were created", "no more units were created"); drawStatus(); break; }
      }
      if (recheck && queue.length){
        recheck = false;
        const live = await serverRefs();
        if (live && queue.some(q=> live.has(q.ref) && live.get(q.ref)!==q.cid)){
          S.jobs.forEach(x=>{ const k = String(x.refNumber||""); if (k && !live.has(k)) live.set(k, x.id); });
          let n = Math.max(1000, ...[...live.keys()].map(refNum).filter(x=>!isNaN(x)))+1;
          queue.sort((x, y)=> refNum(x.ref) - refNum(y.ref)).forEach(q=>{ while (live.has("JOB-"+n)) n++; q.ref = "JOB-"+n; live.set(q.ref, q.cid); n++; });
          queue.sort(high); keep(); drawRows(); recheck = true;
        }
      }
    }
    const ok = await finish();
    const nDone = rows.filter(r=>r.created).length;
    /* Review S2: the count comes before "Close the form and start again". */
    if (halt){ if (!ok){ const h0 = halt.replace(/ Close the form and start again\.$/, ""); toast(`${h0} ${nDone} of ${rows.length} unit(s) created.${h0!==halt ? " Close the form and start again." : ""}`, "bad"); } reMode(); }
    else if (!ok && refused && refusedWas) toast(`The server refused ${refused.ref} (row ${refused.i+1}). An earlier try of this unit may still have reached the server. ${nDone} of ${rows.length} unit(s) created. Press Try again once to check it (nothing is created twice); if it is refused again, check your access to this project, or ask the owner.`, "bad");
    else if (!ok && refused) toast(`The server refused ${refused.ref} (row ${refused.i+1}) — it was NOT created. ${nDone} of ${rows.length} unit(s) created. Don't keep pressing Try again: the server will refuse it the same way. Check your access to this project, or ask the owner.`, "bad");
    else if (!ok && rows.some(r=>!r.created)) toast(`${nDone} of ${rows.length} unit(s) created. The rest were NOT created yet — press Try again (nothing is created twice).`, "bad");
  }
}
