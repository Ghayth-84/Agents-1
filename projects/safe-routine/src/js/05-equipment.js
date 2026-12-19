/* ------------------------------ EQUIPMENT ------------------------------ */
function equipmentAge(e){
  if (!e?.installDate) return "Install date unknown";
  if (badDate(e.installDate)) return "Age unknown (install date can't be read)";
  const y = (Date.now()-ts(e.installDate))/(365.25*DAY);
  return y<1 ? "Installed less than a year ago" : `${Math.floor(y)} year${Math.floor(y)>1?"s":""} old · installed ${fmtDateOnly(e.installDate)}`;
}
/* When a closed job was done: closedAt, or else scheduledAt — only a readable date (null if neither can be read). */
function doneAt(j){ return [j.closedAt, j.scheduledAt].find(d=>d && Number.isFinite(ts(d))) || null; }
/* Review R39d W2 (Claude's choice, ROADMAP): a canceled job (office or technician cancel) is never a service visit — not the
   last service, not the maintenance date, not "jobs closed" in Reports. */
const isServiceDone = j=> isClosed(j) && !j.canceled;
function lastService(e){
  const done = S.jobs.filter(j=>j.equipmentId===e.id && isServiceDone(j) && doneAt(j)).sort((a,b)=>ts(doneAt(b))-ts(doneAt(a)));
  return done[0]||null;
}
const MAINT_TYPES = /furnace|boiler|heat pump|air cond|a\/c|\bac\b|water heater|hrv|erv|fireplace|rooftop|unit heater/i;
/* Due for yearly maintenance, or its date can't be read (counted as due so it gets checked). */
const maintDueOrUnreadable = e=>{ const m = maintenanceDue(e); return !!m && (!!m.overdue || !!m.unreadable); };
function maintenanceDue(e){
  if (!MAINT_TYPES.test(e.type||"") && !/gas|propane|oil/i.test(e.fuel||"")) return null;
  /* Dates that can't be read are skipped; if no date can be read at all, the due date is "can't be read" (never thrown). */
  const all = S.jobs.filter(j=>j.equipmentId===e.id && isServiceDone(j) && ["maintenance","inspection","installation"].includes(j.jobType));
  const last = all.filter(doneAt).sort((a,b)=>ts(doneAt(b))-ts(doneAt(a)))[0];
  const base = last ? doneAt(last) : (e.installDate && !badDate(e.installDate) ? e.installDate : null);
  if (!base) return (all.length || e.installDate) ? {due:null, overdue:false, unreadable:true, basis:all.length?"last maintenance":"install date"} : null;
  const due = ts(base)+365*DAY;
  return {due:new Date(due).toISOString(), overdue:due<Date.now(), basis:last?"last maintenance":"install date"};
}
/* A technician sees the equipment of the customers on their own jobs only (equipment list and search palette). Whitelist: an
   unknown role gets the technician's filter (fails closed, custFullRole). */
function myEquipment(){
  if (custFullRole()) return S.equipment;
  const mineCust = new Set(visibleJobs().map(j=>j.customerId)); return S.equipment.filter(e=>mineCust.has(e.siteCustomerId));
}
function renderEquipment(){
  if (S.view.equipmentId) return renderEquipmentDetail(S.view.equipmentId);
  if (S.ui.eqDue){ S.ui.eqF = "due"; S.ui.eqDue = false; } /* "maintenance due" link from the owner's list */
  const f = ["all","redtag","due","qr"].includes(S.ui.eqF) ? S.ui.eqF : "all";
  const redTagged = e=> openHazards(h=>h.equipmentId===e.id).length>0;
  const pick = {all:()=>true, redtag:redTagged, due:maintDueOrUnreadable, qr:e=>e.qrStatus==="active"};
  const base = myEquipment();
  const wrap = el(`<div class="lpage"><div class="pagehead"><div><h1>Equipment passport</h1><div class="sub">Every unit you service, with its history, photos, red tags and QR status.</div></div>${S.role!=="accountant"?`<button class="btn primary" id="add">${icon("plus","sm")} Add equipment</button>`:""}</div>
    <input class="in lsearch" id="q" data-nodraft="1" placeholder="Search make, model, serial, customer…" value="${esc(S.ui.eqQ)}" aria-label="Search equipment">
    <div class="seg lchips">${[["all","All"],["redtag","Red-tagged"],["due","Maintenance due"],["qr","QR active"]].map(([k,l])=>`<button data-f="${k}" class="${f===k?"active":""}">${l} <span class="faint">${base.filter(pick[k]).length}</span></button>`).join("")}</div>
    <div id="list"></div></div>`);
  $("#add", wrap)?.addEventListener("click", ()=>equipmentForm());
  $$("[data-f]", wrap).forEach(x=>x.addEventListener("click", ()=>{ S.ui.eqF = x.dataset.f; render(); }));
  const draw = ()=>{
    const q = S.ui.eqQ.trim().toLowerCase();
    const list = base.filter(pick[f]).filter(e=>!q || [e.manufacturer,e.model,e.serial,e.type,custViewOf(customerById(e.siteCustomerId)).name].filter(Boolean).some(v=>String(v).toLowerCase().includes(q)))
      .sort((x,y)=> (redTagged(y)-redTagged(x)) || (maintDueOrUnreadable(y)-maintDueOrUnreadable(x)) || equipmentLabel(x).localeCompare(equipmentLabel(y)));
    const box = $("#list", wrap); box.innerHTML = "";
    if (!list.length){ box.appendChild(el(`<div class="card">${emptyState("box", S.equipment.length?"No equipment matches.":"No equipment recorded yet.")}</div>`)); return; }
    box.appendChild(listRows(list, e=>{
      const md = maintenanceDue(e), hz = redTagged(e);
      const r = el(`<button type="button" class="lrow" style="--c:var(--${hz?"bad":"violet"})"><span class="lic">${icon(hz?"tag":"box","sm")}</span><span class="ltx"><b>${esc(e.manufacturer)} ${esc(e.model)}</b><span>${esc(e.type||"")}${e.fuel?" · "+esc(e.fuel):""} · S/N ${esc(e.serial||"—")} · ${esc(custViewOf(customerById(e.siteCustomerId)).name||"no customer")}</span></span>${hz?`<span class="pill bad">Red tag</span>`:""}${md?.unreadable?`<span class="pill warn">Date can't be read</span>`:md?.overdue?`<span class="pill warn">Maintenance due</span>`:""}${e.qrStatus==="active"?`<span class="pill ok">QR</span>`:""}${icon("chev","sm")}</button>`);
      r.addEventListener("click", ()=>openEquipment(e.id)); return r;
    }));
  };
  $("#q", wrap).addEventListener("input", e=>{ S.ui.eqQ = e.target.value; draw(); });
  draw(); return wrap;
}
/* Privacy P2: the office / Solo pick from every customer. A technician picks only from the customers of their own jobs whose
   window is open (initials + job ref + street), plus the current value (initials) — the real customer id is saved. */
function eqCustOptions(cur){
  const opt = (id, label)=> `<option value="${esc(id)}" ${cur===id?"selected":""}>${esc(label)}</option>`;
  if (custFullRole()) return S.customers.map(c=>opt(c.id, c.name)).join("");
  const seen = new Set(), out = [];
  if (cur){ seen.add(cur); const c = customerById(cur); out.push(opt(cur, c ? nameInitials(c.name) : "(customer not found)")); }
  custOpenJobs().forEach(j=>{ if (!j.customerId || seen.has(j.customerId) || !customerById(j.customerId)) return; seen.add(j.customerId); const cv = custView(j); out.push(opt(j.customerId, `${cv.name} · ${j.refNumber} · ${streetCity(j.siteAddress)||"site"}`)); });
  return out.join("");
}
function equipmentForm(e, presetCustomer){
  const editing = !!e;
  const b = el(`<form>${modalHead(editing?"Edit equipment":"Add equipment")}
    <div class="fstep" data-title="Unit"><div class="grid g2">
      <div class="field"><label>Manufacturer *</label><input name="manufacturer" required value="${esc(e?.manufacturer||"")}"></div>
      <div class="field"><label>Model *</label><input name="model" required value="${esc(e?.model||"")}"></div>
      <div class="field"><label>Serial number *</label><input name="serial" required value="${esc(e?.serial||"")}"></div>
      <div class="field"><label>Type</label><input name="type" list="eqTypes" value="${esc(e?.type||"")}" placeholder="Furnace, A/C, water heater…"><datalist id="eqTypes"><option>Furnace</option><option>Air conditioner</option><option>Heat pump</option><option>Boiler</option><option>Water heater</option><option>Tankless water heater</option><option>HRV / ERV</option><option>Fireplace</option><option>Electrical panel</option></datalist></div>
    </div></div>
    <div class="fstep" data-title="Rating and dates"><div class="grid g2">
      <div class="field"><label>Fuel / power</label><input name="fuel" value="${esc(e?.fuel||"")}" placeholder="Natural gas, propane, electric"></div>
      <div class="field"><label>Input rating (BTU/h)</label><input name="inputBtuh" inputmode="numeric" value="${esc(e?.inputBtuh??"")}" placeholder="e.g. 60000"></div>
      <div class="field"><label>Refrigerant</label><input name="refrigerant" value="${esc(e?.refrigerant||"")}" placeholder="R-410A, R-454B…"></div>
      <div class="field"><label>Filter size</label><input name="filterSize" value="${esc(e?.filterSize||"")}" placeholder="16x25x1"></div>
      <div class="field"><label>Install date</label><input name="installDate" type="date" value="${esc(e?.installDate||"")}"></div>
      <div class="field"><label>Warranty until</label><input name="warrantyUntil" type="date" value="${esc(e?.warrantyUntil||"")}"></div>
    </div></div>
    <div class="fstep" data-title="Site and notes"><div class="grid g2">
      <div class="field" style="grid-column:1/-1"><label>Customer / site</label><select name="siteCustomerId"><option value="">—</option>${eqCustOptions(e?.siteCustomerId||presetCustomer||"")}</select></div>
      <div class="field" style="grid-column:1/-1"><label>Appliance notes (technicians see these)</label><textarea name="notes" placeholder="Location in the house, quirks, parts…">${esc(e?.notes||"")}</textarea>${custFullRole()?`<div class="hint">No customer names, phones or gate codes here — use Access notes on the customer.</div>`:""}</div>
    </div></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">${editing?"Save":"Add equipment"}</button></div></form>`);
  stepWizard(b, {saveAny:editing});
  showModal(b, {wide:true});
  onSubmit(b, async ()=>{
    if (!roleGate(can.equipment(), "Your role can't change equipment records.")) return;
    const data = {}; ["manufacturer","model","serial","type","fuel","refrigerant","filterSize","installDate","warrantyUntil","notes"].forEach(k=>data[k]=b[k].value.trim());
    data.siteCustomerId = b.siteCustomerId.value||null;
    /* Whole number only ("60000", "60,000" or "60 000"). A dot is refused: "500.000" could mean 500 or 500,000. */
    const btuIn = b.inputBtuh.value.trim();
    if (btuIn){
      if (/^\d[\d, ]*\.\d+$/.test(btuIn)){ fieldErr(b.inputBtuh, "Input rating must be a whole number of BTU/h — no decimal point. Write 500000 or 500,000 (not 500.000)."); return; }
      if (!BTU_NUM.test(btuIn)){ fieldErr(b.inputBtuh, "Input rating must be a whole number of BTU/h, e.g. 60000 or 60,000."); return; }
      const n = Number(btuIn.replace(/[, ]/g,""));
      if (!Number.isSafeInteger(n)){ fieldErr(b.inputBtuh, "That number is too large — check the rating plate."); return; }
      if (n<BTU_MIN){ fieldErr(b.inputBtuh, "Input rating under 1,000 BTU/h is not a real appliance rating — check the units on the rating plate (BTU/h, not MBH)."); return; }
      data.inputBtuh = n;
    }
    else data.inputBtuh = null;
    const missing = [["manufacturer","Manufacturer"],["model","Model"],["serial","Serial number"]].find(([k])=>!data[k]);
    if (missing){ fieldErr(b[missing[0]], `Enter the ${missing[1].toLowerCase()}.`); return; }
    const dup = S.equipment.find(x=>x.serial && String(x.serial).toLowerCase()===data.serial.toLowerCase() && x.id!==e?.id);
    /* confirmBox stacks over this form, so Cancel returns to the filled-in form. */
    if (dup && !(await confirmBox("Serial already on file", `${equipmentLabel(dup)} already uses serial ${dup.serial}. Save anyway?`, "Save anyway"))) return;
    if (editing){
      /* A change of the input rating is logged on the equipment (old → new, who, when). If the equipment has an open red tag,
         it also goes on that job's timeline and managers are told — the rating decides who may remove the tag. */
      if (!(await freshEquipment(e.id))){ return; }
      const before = ratingText(e), after = ratingText(Object.assign({}, e, data));
      let change = null;
      if (before!==after){
        change = {from:before, to:after, fromRaw:rawRating(e), toRaw:data.inputBtuh, by:me()?.name||ROLE_LABELS[S.role], byId:S.userId||null, at:now()};
        data.ratingChanges = (Array.isArray(e.ratingChanges) ? e.ratingChanges : []).concat([change]);
      }
      if (!(await writeDoc("equipment/"+e.id, data, true))) return;
      Object.assign(e, data);
      if (change){
        await freshHazards({quiet:true, noRender:true});
        const open = openHazards(h=>ruleEquipmentId(h)===e.id);
        const note = `Input rating of ${equipmentLabel(e)} changed: ${change.from} → ${change.to} (while a red tag is open)`;
        for (const jid of new Set(open.map(h=>h.jobId).filter(x=>x && jobById(x)))) await logEvent(jid, "equipment", {note, equipmentId:e.id});
        if (open.length){ const jid = open.map(h=>h.jobId).find(x=>x && jobById(x)); await notify(`Input rating of red-tagged ${equipmentLabel(e)} changed: ${change.from} → ${change.to} by ${change.by}.`, jid?{toRole:"managers", jobId:jid, level:"safety"}:{toRole:"managers", level:"safety"}); }
      }
      closeOverlay(); toast("Equipment updated."); render(); return;
    }
    /* W4: one id per form, kept across retries (a late first try is found, never a second record). */
    const rec = Object.assign(data, {qrStatus:"not_active", createdAt:now()});
    const cr = await createOnce(b, "eq", "eq", "equipment", rec, false, true, {keys:Object.keys(rec).filter(k=>k!=="qrStatus" && !STAMP_KEYS.has(k)), newerMsg:lateAdminMsg("equipment")}); if (!cr.ok) return;
    const id = cr.id; if (!equipmentById(id)) S.equipment.push(Object.assign({id}, cr.existed && cr.data ? cr.data : rec));
    if (cr.diff?.length) return; /* W1: the form stays open with the newer values (not saved); see lateAdminMsg */
    closeOverlay(); if (!cr.existed) toast("Equipment added."); openEquipment(id);
  });
}
function renderEquipmentDetail(id){
  const e = equipmentById(id);
  if (!e){ S.view.equipmentId = null; return renderEquipment(); }
  const c = customerById(e.siteCustomerId), cv = custViewOf(c, undefined, e.id); const md = maintenanceDue(e); const ls = lastService(e);
  const wrap = el(`<div></div>`);
  const hz = S.hazards.filter(h=>h.equipmentId===e.id).sort((a,b)=>ts(b.at)-ts(a.at));
  wrap.appendChild(el(`<div class="pagehead"><div><div class="row wrap"><span class="pill nodot slate">${esc(e.type||"Equipment")}</span>${e.fuel?`<span class="pill nodot slate">${esc(e.fuel)}</span>`:""}${hz.some(tagOpen)?`<span class="pill bad">Red-tagged</span>`:""}</div>
    <h1 style="margin-top:8px">${esc(e.manufacturer)} ${esc(e.model)}</h1><div class="sub mono">S/N ${esc(e.serial||"—")}</div></div>
    <div class="row">${S.role!=="accountant"?`<button class="btn" id="ed">${icon("pencil","sm")} Edit</button>`:""}${can.createJob()?`<button class="btn primary" id="nj">${icon("plus","sm")} New job for this unit</button>`:""}</div></div>`));
  $("#ed", wrap)?.addEventListener("click", ()=>equipmentForm(e));
  $("#nj", wrap)?.addEventListener("click", ()=>openJobForm(null, {customerId:e.siteCustomerId||"", equipmentId:e.id}));
  { const site = tagsAt({customerId:e.siteCustomerId, address:c?.address}).filter(mainGasOff); const bn = siteBanners(hz.filter(tagOpen).concat(site.filter(h=>!hz.includes(h)))); if (bn) wrap.appendChild(bn); }
  { const rb = hzReportBanners(hzReportsAt({equipmentId:e.id})); if (rb) wrap.appendChild(rb); }
  hz.filter(h=>h.status!=="resolved").forEach(h=> wrap.appendChild(hazardCard(h, h.jobId?jobById(h.jobId):null)));
  const g = el(`<div class="grid g-main mt"><div class="stack" id="l"></div><div class="stack" id="r"></div></div>`);
  $("#l", g).appendChild(el(`<div class="card"><div class="card-h"><h3>Details</h3></div><div class="kv">
    <div><div class="k">Customer</div><div class="v">${c?(!canSeeCustomers()?esc(cv.name):`<a href="#" id="cl">${esc(cv.name)}</a>`):"—"}</div></div>
    <div><div class="k">Address</div><div class="v">${esc(cv.address||"—")}</div></div>
    <div><div class="k">Age</div><div class="v">${esc(equipmentAge(e))}</div></div>
    <div><div class="k">Input rating</div><div class="v">${!btuhRecorded(e)?"Not recorded":equipmentBtuh(e)===null?`${esc(rawRating(e))} <span class="hint" style="color:var(--bad)">(rating can't be read — check the rating plate)</span>`:esc(btuText(equipmentBtuh(e)))+(String(e.inputBtuh??"").trim()===""?` <span class="hint">(from the text “${esc(rawRating(e))}” — enter the number in Edit)</span>`:"")}</div></div>
    <div><div class="k">Refrigerant</div><div class="v">${esc(e.refrigerant||"—")}</div></div>
    <div><div class="k">Filter size</div><div class="v mono">${esc(e.filterSize||"—")}</div></div>
    <div><div class="k">Warranty</div><div class="v">${e.warrantyUntil && badDate(e.warrantyUntil)?esc(BAD_DATE_TXT):e.warrantyUntil?(ts(e.warrantyUntil)>Date.now()?"Until "+esc(fmtDateOnly(e.warrantyUntil)):"Expired "+esc(fmtDateOnly(e.warrantyUntil))):"—"}</div></div>
    <div><div class="k">Last service</div><div class="v">${ls?esc(fmtDateOnly(doneAt(ls))):"None on file"}</div></div>
    <div><div class="k">Yearly maintenance</div><div class="v">${md?.unreadable?`<span style="color:var(--warn)">Date can't be read — check the ${esc(md.basis)}</span>`:md?(md.overdue?`<span style="color:var(--warn)">Due since ${esc(fmtDateOnly(md.due))}</span>`:"Next by "+esc(fmtDateOnly(md.due))):"—"}</div></div>
  </div>${e.notes?`<div class="note mt"><b>Appliance notes:</b> ${esc(e.notes)}</div>`:""}</div>`));
  $("#cl", g)?.addEventListener("click", ev=>{ ev.preventDefault(); openCustomer(c.id); });
  const hist = el(`<div class="card"><div class="card-h"><h3>Service history</h3></div></div>`);
  const jobs = S.jobs.filter(j=>j.equipmentId===e.id && (!isField() || j.technicianId===S.userId)).sort(byTimeDesc);
  if (!jobs.length) hist.insertAdjacentHTML("beforeend", `<div class="hint">No jobs linked to this unit yet.</div>`);
  else { const tl = el(`<div class="tl"></div>`); jobs.forEach(j=>{ const ev = el(`<div class="ev" style="--c:var(--${STATUS[j.status]?.c||"slate"});cursor:pointer"><div class="dot">${icon(isClosed(j)?"check":"wrench")}</div><div><span class="mono small">${esc(j.refNumber)}</span> · ${esc(cap(j.jobType))} ${jobPill(j)}</div><div class="meta">${esc(userById(j.technicianId)?.name||"")} · ${esc(fmtDate(j.scheduledAt))}</div></div>`); ev.addEventListener("click", ()=>openJob(j.id)); tl.appendChild(ev); }); hist.appendChild(tl); }
  $("#l", g).appendChild(hist);
  const media = jobs.flatMap(j=>sub(j.id).media);
  const ph = el(`<div class="card"><div class="card-h"><h3>Photos</h3><span class="hint">${media.length}</span></div><div class="thumbs"></div></div>`);
  if (!media.length) $(".thumbs", ph).outerHTML = `<div class="hint">Photos from linked jobs show up here.</div>`;
  media.slice(0,12).forEach(m=> $(".thumbs", ph).appendChild(thumb(m)));
  $("#l", g).appendChild(ph);
  if (hz.some(h=>h.status==="resolved")){ const rh = el(`<div class="card"><div class="card-h"><h3>Past red tags</h3></div><div class="stack"></div></div>`); hz.filter(h=>h.status==="resolved").forEach(h=>$(".stack", rh).appendChild(hazardCard(h, null))); $("#l", g).appendChild(rh); }
  $("#r", g).appendChild(qrCard(e));
  wrap.appendChild(g);
  return wrap;
}
function qrCard(e){
  const active = e.qrStatus==="active" && !!e.qrToken; const qc = e.qrConsent||{};
  const label = {declined:"Homeowner declined", withdrawn:"Approval withdrawn"}[e.qrStatus] || "Not activated";
  const card = el(active ? `<div class="card" style="text-align:center"><div class="card-h"><h3>${icon("qr","sm")} Equipment QR</h3><span class="pill ok">Active</span></div>
    <div id="qrbox"></div>
    <div class="tiny faint mono" style="word-break:break-all;margin-top:6px">${esc(e.qrToken)}</div>
    ${custFullRole() && safeUrl(qc.signatureImage,"img")?`<img src="${esc(safeUrl(qc.signatureImage,"img"))}" alt="Homeowner signature" style="background:#fff;border:1px solid var(--border);border-radius:10px;width:100%;max-width:260px;margin-top:12px">`:""}
    <div class="hint" style="margin-top:6px">Signed by ${esc(qc.signedName ? (custFullRole() ? qc.signedName : nameInitials(qc.signedName)) : "homeowner")} · ${esc(fmtDateOnly(qc.at))}<br>${esc(qc.policyVersion||"")}</div>
    <div class="hint mt">Scanning opens this passport for your company's authorized technicians only.</div>
    ${can.qr()?`<button class="btn danger sm mt" id="wd">Record homeowner withdrawal</button>`:""}</div>`
  : `<div class="card" style="text-align:center"><div class="card-h"><h3>${icon("qr","sm")} Equipment QR</h3><span class="pill ${e.qrStatus==="declined"||e.qrStatus==="withdrawn"?"bad":"slate"}">${esc(label)}</span></div>
    <p class="hint">No QR exists for this unit. One is created only after the homeowner signs to approve sharing this equipment's information, so nothing is placed on their equipment without their knowledge.</p>
    ${can.qr()?`<button class="btn primary mt" id="rq">${icon("pencil","sm")} ${e.qrStatus==="declined"||e.qrStatus==="withdrawn"?"Ask again":"Get homeowner signature"}</button>`:""}</div>`);
  $("#rq", card)?.addEventListener("click", ()=>qrConsentForm(e));
  const wd = $("#wd", card);
  wd?.addEventListener("click", withBusy(wd, async ()=>{
    if (!roleGate(can.qr(), "Your role can't change the equipment QR.")) return;
    if (!(await confirmBox("Deactivate QR?", "Use this when the homeowner asks to stop sharing. The QR stops working right away and the withdrawal is recorded.", "Deactivate", true))) return;
    const ok = await saveQr(e, {qrStatus:"withdrawn", qrToken:null, qrConsent:{result:"withdrawn", method:qc.method||"Signature", policyVersion:QR_CONSENT_VERSION, at:now(), recordedBy:me()?.name||""}}, {method:qc.method||"Signature", result:"withdrawn"});
    if (ok) toast("QR deactivated.");
    render();
  }));
  if (active) setTimeout(()=>{ const box = $("#qrbox", card); if (!box) return; if (window.QRCode) new QRCode(box, {text:"saferoutine://equipment/"+e.qrToken, width:170, height:170}); else box.textContent = e.qrToken; }, 0);
  return card;
}
function newToken(){ const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a, b=>b.toString(16).padStart(2,"0")).join(""); }
/* Writes first, changes local state only after success. Returns true/false.
   Approval: the consent record is written first, so a QR is never active without its signed record.
   Decline / withdrawal: the equipment is updated first, so the QR stops working even if the record write then fails. */
async function saveQr(e, patch, rec){
  if (needSignal()) return false; /* QR consent / signature: online only (OFFLINE-PLAN) */
  /* siteCustomerId: the appliance's customer when the record is written (rules 25-customers.rules cust_conCreateOk: it
     must equal the equipment record's siteCustomerId; for a technician that is his job's customer); null when none. */
  const r = Object.assign({type:"qr_activation", equipmentId:e.id, siteCustomerId:e.siteCustomerId ?? null, policyVersion:QR_CONSENT_VERSION, at:now(), by:me()?.name||""}, rec);
  const writeRecord = async msg=>{ const id = await addDoc("consent", r, msg); if (id) S.consent.push(Object.assign({id}, r)); return !!id; };
  if (patch.qrStatus==="active"){
    if (!(await writeRecord())) return false;
    if (!(await writeDoc("equipment/"+e.id, patch, true))) return false;
    Object.assign(e, patch); return true;
  }
  if (!(await writeDoc("equipment/"+e.id, patch, true))) return false;
  Object.assign(e, patch);
  return await writeRecord("The QR status was saved, but the consent record couldn't be written. Record it again.");
}
function qrConsentForm(e){
  const text = `By signing, you allow information about your ${e.type||"equipment"} (${e.manufacturer||""} ${e.model||""}) to be kept and shared in SafeRoutine: make, model, serial number, service history and photos. A QR code placed on the equipment opens that private page. Only you, the service company that placed it, and technicians that company authorizes can open it. You can withdraw your approval at any time and the QR will stop working. If you say no, nothing is shared, no QR is placed, and the work continues as normal.`;
  const b = el(`<div>${modalHead("Homeowner signature", "Approval to share this equipment's information")}
    <div class="note">${esc(text)}</div>
    <div class="field mt"><label>Homeowner full name *</label><input id="nm" autocomplete="off"></div>
    <div class="field mt"><label>Sign here *</label><canvas class="sig" id="pad" width="600" height="200"></canvas><div class="row between"><span class="hint">Sign with a finger or mouse.</span><button type="button" class="btn ghost sm" id="clr">Clear</button></div></div>
    <label class="check mt"><input type="checkbox" id="ag"><span>I understand and agree to share this equipment's information as described above.</span></label>
    <div class="callout warn mt">${icon("alert","sm")}<div>Draft wording. A lawyer must review the text and the e-signature method (Ontario / Canada) before real use.</div></div>
    <div class="mf"><button class="btn" id="no" data-online>Homeowner declines</button><button class="btn primary" id="yes" data-online>${icon("check","sm")} Approve and sign</button></div></div>`);
  showModal(b, {wide:true});
  const cv = $("#pad", b), ctx = cv.getContext("2d"); ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#0c1830";
  let drawing = false, inked = false;
  const pos = ev=>{ const r = cv.getBoundingClientRect(); return [(ev.clientX-r.left)*cv.width/r.width, (ev.clientY-r.top)*cv.height/r.height]; };
  cv.addEventListener("pointerdown", ev=>{ drawing = true; inked = true; cv.setPointerCapture(ev.pointerId); const [x,y] = pos(ev); ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+.1,y); ctx.stroke(); });
  cv.addEventListener("pointermove", ev=>{ if (!drawing) return; const [x,y] = pos(ev); ctx.lineTo(x,y); ctx.stroke(); });
  ["pointerup","pointercancel","pointerleave"].forEach(t=>cv.addEventListener(t, ()=>drawing=false));
  $("#clr", b).addEventListener("click", ()=>{ ctx.clearRect(0,0,cv.width,cv.height); inked = false; });
  const noBtn = $("#no", b), yesBtn = $("#yes", b);
  noBtn.addEventListener("click", withBusy([noBtn, yesBtn], async ()=>{
    if (!roleGate(can.qr(), "Your role can't change the equipment QR.")) return;
    if (!(await saveQr(e, {qrStatus:"declined", qrToken:null, qrConsent:{result:"declined", method:"Signature", policyVersion:QR_CONSENT_VERSION, at:now(), recordedBy:me()?.name||""}}, {method:"Signature", result:"declined"}))) return;
    closeOverlay(); toast("Recorded: homeowner declined. Nothing is shared and no QR was created."); render();
  }));
  yesBtn.addEventListener("click", withBusy([yesBtn, noBtn], async ()=>{
    if (!roleGate(can.qr(), "Your role can't change the equipment QR.")) return;
    const name = $("#nm", b).value.trim();
    if (!name) return fieldErr($("#nm", b), "Type the homeowner's full name.");
    if (!inked) return fieldErr(cv, "The homeowner needs to sign in the box.");
    if (!$("#ag", b).checked) return fieldErr($("#ag", b), "Tick the box to confirm.");
    if (!(await saveQr(e, {qrStatus:"active", qrToken:newToken(), qrConsent:{result:"approved", method:"Signature", policyVersion:QR_CONSENT_VERSION, signedName:name, signatureImage:cv.toDataURL("image/png"), at:now(), requestedBy:me()?.name||""}}, {method:"Signature", result:"approved", signedName:name}))) return;
    closeOverlay(); toast("Signed. The QR is now active."); render();
  }));
}

/* ------------------------------ CUSTOMERS (internal) ------------------------------ */
function renderCustomers(){
  if (S.view.customerId) return renderCustomerDetail(S.view.customerId);
  const f = ["all","open","redtag"].includes(S.ui.custF) ? S.ui.custF : "all";
  const openN = c=> visibleJobs().filter(j=>j.customerId===c.id && !isClosed(j)).length;
  const tagged = c=> tagsAt({customerId:c.id, address:c.address}).some(h=>tagOpen(h) || mainGasOff(h));
  const pick = {all:()=>true, open:c=>openN(c)>0, redtag:tagged};
  const wrap = el(`<div class="lpage"><div class="pagehead"><div><h1>Customers</h1><div class="sub">Internal records for the team. Customers never see this.${can.customers()?"":" Read-only for your role."}</div></div>${can.customers()?`<button class="btn primary" id="add">${icon("plus","sm")} Add customer</button>`:""}</div>
    <input class="in lsearch" id="q" data-nodraft="1" placeholder="Search name, address, phone…" value="${esc(S.ui.custQ)}" aria-label="Search customers">
    <div class="seg lchips">${[["all","All"],["open","Open jobs"],["redtag","Red tag / gas off"]].map(([k,l])=>`<button data-f="${k}" class="${f===k?"active":""}">${l} <span class="faint">${S.customers.filter(pick[k]).length}</span></button>`).join("")}</div>
    <div id="list"></div></div>`);
  $("#add", wrap)?.addEventListener("click", ()=>customerForm());
  $$("[data-f]", wrap).forEach(x=>x.addEventListener("click", ()=>{ S.ui.custF = x.dataset.f; render(); }));
  const draw = ()=>{
    const q = S.ui.custQ.trim().toLowerCase();
    const list = S.customers.filter(pick[f]).filter(c=>!q || [c.name,c.address,c.phone,c.email].filter(Boolean).some(v=>String(v).toLowerCase().includes(q)))
      .sort((x,y)=> (tagged(y)-tagged(x)) || (openN(y)>0)-(openN(x)>0) || String(x.name).localeCompare(y.name));
    const box = $("#list", wrap); box.innerHTML = "";
    if (!list.length){ box.appendChild(el(`<div class="card">${emptyState("contact","No customers match.")}</div>`)); return; }
    box.appendChild(listRows(list, c=>{
      const n = openN(c), t = tagged(c);
      const r = el(`<button type="button" class="lrow">${avatar(c,"sm")}<span class="ltx"><b>${esc(c.name)}</b><span>${esc(c.address||"No address")}${c.phone?" · "+esc(c.phone):""}</span></span>${t?`<span class="pill bad">Red tag</span>`:""}${n?`<span class="pill info">${n} open</span>`:""}${icon("chev","sm")}</button>`);
      r.addEventListener("click", ()=>openCustomer(c.id)); return r;
    }));
  };
  $("#q", wrap).addEventListener("input", e=>{ S.ui.custQ = e.target.value; draw(); });
  draw(); return wrap;
}
function customerForm(c){
  const b = el(`<form>${modalHead(c?"Edit customer":"Add customer")}
    <div class="fstep" data-title="Name and address"><div class="stack">
    <div class="field"><label>Name *</label><input name="name" required value="${esc(c?.name||"")}"></div>
    <div class="field"><label>Service address</label><input name="address" maxlength="300" value="${esc(c?.address||"")}"></div></div></div>
    <div class="fstep" data-title="Contact"><div class="stack">
    <div class="field"><label>Phone</label><input name="phone" type="tel" value="${esc(c?.phone||"")}"></div>
    <div class="field"><label>Email</label><input name="email" type="email" value="${esc(c?.email||"")}"></div></div></div>
    <div class="fstep" data-title="Notes">
    <div class="field"><label>Access notes — the technician sees these</label><textarea name="accessNotes" placeholder="Gate code, dog, parking…">${esc(c?.accessNotes||"")}</textarea><div class="hint">Technicians see these only from 24 hours before a visit until the job is done.</div></div>
    <div class="field"><label>Internal notes</label><textarea name="notes" placeholder="Office only: billing, preferred times…">${esc(c?.notes||"")}</textarea><div class="hint">Office only. Technicians never see these.</div></div></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`);
  stepWizard(b, {saveAny:!!c});
  showModal(b);
  onSubmit(b, async ()=>{
    if (!roleGate(can.customers(), "Your role can't change customer records.")) return;
    const d = {name:b.name.value.trim(), address:b.address.value.trim(), phone:b.phone.value.trim(), email:b.email.value.trim(), notes:b.notes.value.trim(), accessNotes:b.accessNotes.value.trim()};
    if (!d.name){ fieldErr(b.name, "Enter the customer's name."); return; }
    if (b.email.validity.typeMismatch){ fieldErr(b.email, "Enter a valid email address, or leave it empty."); return; }
    if (c){ if (!(await writeDoc("customers/"+c.id, d, true))) return; Object.assign(c, d); closeOverlay(); toast("Saved."); render(); return; }
    /* W4: one id per form, kept across retries (a late first try is found, never a second customer). */
    d.createdAt = now(); const cr = await createOnce(b, "cust", "cust", "customers", d, false, true, {newerMsg:lateAdminMsg("customer")}); if (!cr.ok) return;
    const id = cr.id; if (!customerById(id)) S.customers.push(Object.assign({id}, cr.existed && cr.data ? cr.data : d));
    if (cr.diff?.length) return;
    closeOverlay(); if (!cr.existed) toast("Customer added."); openCustomer(id);
  });
}
function renderCustomerDetail(id){
  const c = customerById(id); if (!c){ S.view.customerId = null; return renderCustomers(); }
  const wrap = el(`<div><div class="pagehead"><div class="row">${avatar(c,"lg")}<div><h1>${esc(c.name)}</h1><div class="sub">${esc(c.address||"")}</div></div></div>
    <div class="row wrap">${S.role==="owner"?`<button class="btn" id="axWho" type="button">${icon("eye","sm")} Who opened this customer</button>`:""}${can.customers()?`<button class="btn" id="ed">${icon("pencil","sm")} Edit</button>`:""}${can.createJob()?`<button class="btn primary" id="nj">${icon("plus","sm")} New job</button>`:""}</div></div></div>`);
  axCustomer(c); /* access log: once per person per customer per day */
  $("#axWho", wrap)?.addEventListener("click", ()=>openAccessFor(c.id));
  $("#ed", wrap)?.addEventListener("click", ()=>customerForm(c));
  $("#nj", wrap)?.addEventListener("click", ()=>openJobForm(null, {customerId:c.id}));
  { const bn = siteBanners(tagsAt({customerId:c.id})); if (bn){ bn.style.marginBottom = "12px"; wrap.appendChild(bn); } }
  { const rb = hzReportBanners(hzReportsAt({customerId:c.id})); if (rb){ rb.style.marginBottom = "12px"; wrap.appendChild(rb); } }
  const g = el(`<div class="grid g-main"><div class="stack" id="l"></div><div class="stack" id="r"></div></div>`);
  $("#r", g).appendChild(el(`<div class="card"><div class="card-h"><h3>Contact</h3></div><div class="stack tight">
    ${c.phone?`<a class="btn" href="tel:${esc(c.phone)}">${icon("phone","sm")} ${esc(c.phone)}</a>`:""}${c.email?`<a class="btn" href="mailto:${esc(c.email)}">${icon("send","sm")} ${esc(c.email)}</a>`:""}
    ${c.address?`<a class="btn" href="${esc(mapsUrl(c.address))}" target="_blank" rel="noopener noreferrer">${icon("nav","sm")} Directions</a>`:""}${c.accessNotes?`<div class="note"><b>Access notes:</b> ${esc(c.accessNotes)}</div>`:""}${c.notes?`<div class="note"><b>Internal notes:</b> ${esc(c.notes)}</div>`:""}</div></div>`));
  const eqs = S.equipment.filter(e=>e.siteCustomerId===c.id);
  const ec = el(`<div class="card"><div class="card-h"><h3>Equipment</h3>${can.equipment()?`<button class="btn sm" id="ae">${icon("plus","sm")} Add</button>`:""}</div><div class="stack tight" id="el"></div></div>`);
  $("#ae", ec)?.addEventListener("click", ()=>equipmentForm(null, c.id));
  if (!eqs.length) $("#el", ec).innerHTML = `<div class="hint">No equipment yet.</div>`;
  eqs.forEach(e=>{ const r = el(`<div class="chip" style="justify-content:space-between">${icon("box","sm")}<span style="flex:1">${esc(equipmentLabel(e))}</span>${openHazards(h=>h.equipmentId===e.id).map(h=>`<span class="pill bad">${esc(rtLabel(h))}</span>${isV2(h)&&rtMissing(h).length?`<span class="pill bad">INCOMPLETE</span>`:""}`).join("")}</div>`); r.addEventListener("click", ()=>openEquipment(e.id)); $("#el", ec).appendChild(r); });
  $("#r", g).appendChild(ec);
  $("#l", g).appendChild(el(`<h3>Jobs</h3>`));
  $("#l", g).appendChild(jobTable(visibleJobs().filter(j=>j.customerId===c.id).sort(byTimeDesc), "No jobs for this customer yet."));
  { const tags = tagsAt({customerId:c.id}).sort((a,b)=>ts(b.at)-ts(a.at));
    if (tags.length){ $("#l", g).appendChild(el(`<h3 class="mt">Red tags</h3>`)); tags.forEach(h=> $("#l", g).appendChild(hazardCard(h, h.jobId?jobById(h.jobId):null))); } }
  wrap.appendChild(g); return wrap;
}

/* ------------------------------ ARCHIVE ------------------------------ */
function renderArchive(){
  const own = isField(); const f = S.ui.archive;
  const base = visibleJobs().filter(isClosed);
  const techs = [...new Set(base.map(j=>j.technicianId).filter(Boolean))];
  const more = !!(f.from || f.to || f.tech);
  const wrap = el(`<div class="lpage"><div class="pagehead"><div><h1>${own?"My archive":"Archive"}</h1><div class="sub">Closed jobs, newest first. Read-only and private to the trade team.</div></div><button class="btn" id="csv">${icon("download","sm")} Export CSV</button></div>
    <input class="in lsearch" id="q" data-nodraft="1" value="${esc(f.q)}" placeholder="Search ref, customer, address, project" aria-label="Search the archive">
    <div class="seg lchips"><button data-t="" class="${!f.type?"active":""}">All types</button>${JOB_TYPES.map(t=>`<button data-t="${t}" class="${f.type===t?"active":""}">${cap(t)}</button>`).join("")}</div>
    <details class="lmore" ${more?"open":""}><summary>More filters${more?" (on)":""}</summary><div class="grid g3" style="align-items:end;margin-top:8px">
      <div class="field"><label>From</label><input type="date" id="from" data-nodraft="1" value="${esc(f.from)}"></div>
      <div class="field"><label>To</label><input type="date" id="to" data-nodraft="1" value="${esc(f.to)}"></div>
      ${own?"":`<div class="field"><label>Technician</label><select id="tech"><option value="">Everyone</option>${techs.map(t=>`<option value="${esc(t)}" ${f.tech===t?"selected":""}>${esc(userById(t)?.name||t)}</option>`).join("")}</select></div>`}
    </div><button class="btn ghost sm mt" id="clr" type="button">Clear filters</button></details>
    <div class="hint" id="cnt" style="margin:2px 4px 8px"></div><div id="res"></div></div>`);
  /* R39g (owner's transparency rule after review R39f): office cancels the SAME person sent and confirmed for the technician — a
     quiet, closed list for the office (owner: every job; others: their scope). Ref, time, names and the written reason only (no
     customer, no address); no notice, no sound. */
  if (OFFICE_ROLES.includes(S.role)){
    const selfL = base.filter(j=> ocxIsOffice(j) && !!j.canceled.ack && j.canceled.ack.selfConfirm===true).sort((a,b)=> tsSort(b.canceled.ack.at)-tsSort(a.canceled.ack.at));
    if (selfL.length){
      const d = el(`<details class="lmore" data-ocxselflist><summary>${esc(OCX_SELF_TXT)} (${selfL.length})</summary><div class="hint" style="margin-top:6px">Office cancels that one person sent and then confirmed for the technician (the technician did not answer), with what they wrote.</div><div class="stack tight mt"></div></details>`);
      const box = $(".stack", d);
      selfL.forEach(j=>{ const a = j.canceled.ack, row = el(`<a href="#" class="note" data-ocxselfrow><b>${esc(j.refNumber)}</b> · ${esc(fmtDate(a.at))} · ${esc(a.by||"")} for ${esc(userById(a.techId||j.canceled.techId)?.name||"the technician")}<div>${esc(a.how||"")}</div></a>`);
        row.addEventListener("click", ev=>{ ev.preventDefault(); openJob(j.id); }); box.appendChild(row); });
      $("#cnt", wrap).before(d);
    }
  }
  let current = [];
  const draw = ()=>{
    const q = f.q.trim().toLowerCase();
    current = base.filter(j=>{
      /* P6: also the project NAME (every role; never the unit label or resident data). */
      if (q && !(cv=>[j.refNumber, cv.name, cv.address, projNameOf(j)])(custView(j)).filter(Boolean).some(v=>String(v).toLowerCase().includes(q))) return false;
      if (f.tech && j.technicianId!==f.tech) return false;
      if (f.type && j.jobType!==f.type) return false;
      const d = ts(j.scheduledAt);
      if (f.from && d < ts(f.from+"T00:00:00")) return false;
      if (f.to && d > ts(f.to+"T23:59:59")) return false;
      return true;
    }).sort(byTimeDesc);
    $("#cnt", wrap).textContent = `${current.length} closed job(s)`;
    const r = $("#res", wrap); r.innerHTML = "";
    r.appendChild(current.length ? listRows(current, jobRow) : el(`<div class="card">${emptyState("wrench", base.length?"No closed jobs match these filters.":"No closed jobs yet.")}</div>`));
  };
  $$("[data-t]", wrap).forEach(x=>x.addEventListener("click", ()=>{ f.type = x.dataset.t; render(); }));
  [["#q","q"],["#from","from"],["#to","to"],["#tech","tech"]].forEach(([sel,k])=>{ const n = $(sel, wrap); if (n) n.addEventListener(n.tagName==="SELECT"||n.type==="date"?"change":"input", ()=>{ f[k] = n.value; draw(); }); });
  $("#clr", wrap).addEventListener("click", ()=>{ S.ui.archive = {q:"",from:"",to:"",tech:"",type:""}; render(); });
  $("#csv", wrap).addEventListener("click", ()=>{
    /* Review R39d W2: canceled jobs are labelled (an office cancel has no approver). */
    const cxCol = j=> !j.canceled ? "" : j.canceled.office===true ? `Canceled by the office (${j.canceled.by||""})` : `Canceled (${j.canceled.by||""})`;
    const rows = [["Ref","Scheduled","Closed","Customer","Address","Technician","Type","Priority","Approved by","Canceled"]].concat(current.map(j=>[j.refNumber, j.scheduledAt, j.closedAt||"", custView(j).name, custView(j).address, userById(j.technicianId)?.name||"", j.jobType, j.priority, j.review?.by||"", cxCol(j)]));
    Promise.resolve(downloadFile(`saferoutine-archive-${new Date().toISOString().slice(0,10)}.csv`, toCSV(rows))).then(ok=>{ if (ok) axExport("archive", rows.length-1); });
  });
  draw(); return wrap;
}

/* ------------------------------ EXPENSES ------------------------------ */
/* A Solo user sees only the expenses on their own jobs. */
function allExpenses(){ return (isSolo() ? visibleJobs() : S.jobs).flatMap(j=>sub(j.id).materials.map(m=>({job:j, item:m}))).sort((a,b)=>ts(b.item.at)-ts(a.item.at)); }
function expenseTable(list){
  if (!list.length) return el(`<div class="card">${emptyState("receipt","Nothing here.")}</div>`);
  const t = el(`<div class="card pad0"><div class="tablewrap"><table><thead><tr><th>Job</th><th>Item</th><th>Amount</th><th>By</th><th>Receipt</th><th>Status</th><th></th></tr></thead><tbody></tbody></table></div></div>`);
  list.forEach(({job,item})=>{
    const tr = el(`<tr><td><a href="#" class="mono">${esc(job.refNumber)}</a></td><td><b>${esc(item.description)}</b><div class="tiny faint">${esc(item.qty)} × ${money(item.unitCost)} · ${esc(item.source||"")}</div>${item.reply?`<div class="tiny">Tech reply: ${esc(item.reply)}</div>`:""}</td><td class="mono">${money(lineTotal(item))}</td><td>${esc(item.by||"")}</td><td>${item.receiptUrl?(receiptKind(item.receiptUrl)?`<button type="button" class="btn sm" data-rc>View</button>`:`<span class="pill nodot slate" title="Stored, but this file type can't be opened here">Stored</span>`):`<span class="pill nodot warn">None</span>`}</td><td>${expensePill(item.status)}</td><td class="act"></td></tr>`);
    $("a", tr).addEventListener("click", e=>{ e.preventDefault(); openJob(job.id, "materials"); });
    $("[data-rc]", tr)?.addEventListener("click", ()=>openReceipt(item));
    if (can.expenses() && (item.status||"pending")==="pending"){
      const a = el(`<button class="btn go sm" data-online>Approve</button>`), r = el(`<button class="btn danger sm" data-online>Reject</button>`), q = el(`<button class="btn sm" data-online>Ask</button>`);
      a.addEventListener("click", withBusy([a, r, q], ()=>decideExpense(job, item, "approved")));
      r.addEventListener("click", withBusy([r, a, q], ()=>decideExpense(job, item, "rejected")));
      q.addEventListener("click", ()=>{
        if (needSignal()) return;
        const b = el(`<form data-online>${modalHead("Ask the technician", item.description)}<div class="field"><label>Your question *</label><textarea name="m" required placeholder="e.g. Can you add the supplier receipt?"></textarea></div><div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online>Send</button></div></form>`);
        showModal(b);
        onSubmit(b, async ()=>{
          const m = b.m.value.trim(); if (!m){ fieldErr(b.m, "Type your question first."); return; }
          if (await decideExpense(job, item, "clarify", m)) closeOverlay();
        });
      });
      $(".act", tr).append(el(`<div class="row"></div>`)); $(".act .row", tr).append(a, q, r);
    }
    $("tbody", t).appendChild(tr);
  });
  return t;
}
async function decideExpense(job, item, status, msg){
  if (needSignal()) return false; /* expense decisions: online only (OFFLINE-PLAN) */
  if (!roleGate(can.expenses(), "Only an owner or accountant can decide expenses.")) return false;
  /* The expense may have been replaced by the technician (late save) since it was shown: re-read it and decide only on the
     values that were shown. */
  const path = "jobs/"+job.id+"/materials/"+item.id;
  const patch = {status, decidedBy:me()?.name||"Accounting", decidedAt:now()}; if (msg) patch.clarifyMsg = msg;
  /* Decided only while still pending and showing the same values (incl. receipt and attachments) as the screen. */
  const sig = m=> canonJ([String(m.description??""), Number(m.qty ?? 1), Number(m.unitCost||0), lineTotal(m), String(m.source??""), String(m.receiptUrl??""), String(m.receiptAssetId??""), objList(m.attachments)]);
  const why = cur=> !cur ? "gone" : (cur.status||"pending")!=="pending" ? "decided" : sig(cur)!==sig(item) ? "changed" : null;
  let cur = null, res = null;
  if (typeof db.runTransaction==="function"){
    /* The database checks and writes in one step (no race with the technician or another accountant). */
    try{
      await writeLimit(db.runTransaction(async t=>{
        cur = null; res = null;
        const ref = db.doc(path), snap = await t.get(ref);
        cur = snap && snap.exists ? (snap.data()||{}) : null;
        res = why(cur); if (!res) t.update(ref, patch);
      }));
    }catch(e){
      console.error(e);
      /* W6 (round 1g): a timed-out step may still arrive — read it again from the server (a cached copy is refused). This
         decision found there (same status and time) = saved: the steps below run (screen + technician notice). */
      const v = e && e.srTimeout ? await verifyWrite(path, {status:patch.status, decidedAt:patch.decidedAt}) : null;
      if (v==="yes"){ res = null; cur = null; }
      else {
        const kind = writeFailKind(e);
        /* Round 1j S3: offline first; "a lost race" by the error code — the message only when the error has no code at all. */
        const busy = !isOffline() && (e && e.code ? ["aborted","failed-precondition"].includes(fsCode(e)) : txBusy(e));
        toast(v==="no" ? "No answer from the server — the decision is not on the record yet, but it may still arrive. Check this expense before trying again."
          : v==="unknown" ? "No answer from the server — result unknown. Check this expense before trying again."
          : busy ? "Someone else was changing this expense at the same moment — nothing was decided. Try again."
          : kind==="network" ? "Couldn't reach the server — the decision was probably not saved. Check this expense and your connection before trying again."
          : kind==="auth" ? `Your sign-in has expired — nothing was decided. Sign in again (reload the page), then try again.`
          : "The server refused the decision (permission or settings). Nothing was decided.", "bad");
        return false;
      }
    }
  } else {
    /* No transactions: re-read, then write (a ~1 second window remains — OFFLINE-PLAN, platform limits). */
    try{ const snap = await db.doc(path).get();
      if (snap && snap.metadata && snap.metadata.fromCache){ toast("Couldn't read this expense from the server. Try again — nothing was decided.", "bad"); return false; }
      cur = snap && snap.exists ? (snap.data()||{}) : null; }
    catch(e){ console.error(e); toast("Couldn't read the latest version of this expense. Try again — nothing was decided.", "bad"); return false; }
    res = why(cur);
  }
  if (res==="gone"){ toast("This expense no longer exists. Nothing was decided.", "bad"); return false; }
  const reload = ()=>{ Object.keys(item).forEach(k=>{ if (k!=="id") delete item[k]; }); Object.assign(item, cur); };
  if (res==="decided"){ reload(); toast(`Already ${EXP_DECIDED[cur.status]||cur.status} by ${cur.decidedBy||"someone else"}. Nothing was changed.`, "bad"); closeOverlay(); render(); return false; }
  if (res==="changed"){ reload(); toast("This expense changed — check the new values. Nothing was decided.", "bad"); closeOverlay(); render(); return false; }
  if (typeof db.runTransaction!=="function" && !(await writeDoc(path, patch, true))) return false;
  Object.assign(item, patch);
  const to = S.users.find(u=>u.id===item.byId || u.name===item.by);
  const text = status==="clarify" ? `Accounting has a question about “${item.description}” on ${job.refNumber}: ${msg}` : `Expense “${item.description}” on ${job.refNumber} was ${status}.`;
  await notify(text, to?{toUser:to.id, jobId:job.id}:{toRole:"technician", jobId:job.id});
  toast(status==="clarify"?"Question sent.":`Expense ${status}.`); render();
  return true;
}
function renderExpenses(){
  const all = allExpenses(); const f = S.ui.expenseFilter;
  const counts = {pending:0, clarify:0, approved:0, rejected:0}; all.forEach(x=>counts[x.item.status||"pending"]++);
  const wrap = el(`<div><div class="pagehead"><div><h1>Expenses</h1><div class="sub">Materials and purchases logged on jobs.</div></div><button class="btn" id="csv">${icon("download","sm")} Export CSV</button></div>
    <div class="seg" style="margin-bottom:12px">${[["pending","Pending"],["clarify","Questions"],["approved","Approved"],["rejected","Rejected"],["all","All"]].map(([k,l])=>`<button data-f="${k}" class="${f===k?"active":""}">${l}${k!=="all"?` <span class="faint">${counts[k]}</span>`:""}</button>`).join("")}</div><div id="t"></div></div>`);
  $$("[data-f]", wrap).forEach(b=>b.addEventListener("click", ()=>{ S.ui.expenseFilter = b.dataset.f; render(); }));
  const list = f==="all" ? all : all.filter(x=>(x.item.status||"pending")===f);
  $("#t", wrap).appendChild(expenseTable(list));
  $("#csv", wrap).addEventListener("click", ()=>{ Promise.resolve(downloadFile("saferoutine-expenses.csv", toCSV([["Job","Date","Item","Qty","Unit cost","Total","By","Status","Decided by"]].concat(list.map(x=>[x.job.refNumber, x.item.at, x.item.description, x.item.qty, x.item.unitCost, lineTotal(x.item).toFixed(2), x.item.by, x.item.status||"pending", x.item.decidedBy||""]))))).then(ok=>{ if (ok) axExport("expenses", list.length); }); });
  return wrap;
}

/* ------------------------------ REPORTS ------------------------------ */
function renderReports(){
  const wrap = el(`<div><div class="pagehead"><div><h1>Reports</h1><div class="sub">Calculated live from your job records. Nothing estimated.</div></div></div></div>`);
  const closed = S.jobs.filter(isServiceDone), canceledN = S.jobs.filter(j=> isClosed(j) && !!j.canceled).length;
  const durations = closed.filter(j=>j.closedAt && j.createdAt).map(j=>(ts(j.closedAt)-ts(j.createdAt))/3600000).filter(Number.isFinite);
  const avgH = durations.length ? (durations.reduce((a,b)=>a+b,0)/durations.length) : null;
  const reviewed = S.jobs.filter(j=>j.review); const sentBackJobs = S.jobs.filter(j=>(j.sendBacks||0)>0);
  const firstPass = reviewed.length ? Math.round((reviewed.length - sentBackJobs.filter(j=>j.review).length)/reviewed.length*100) : null;
  const approvedSpend = allExpenses().filter(x=>x.item.status==="approved").reduce((n,x)=>n+lineTotal(x.item),0);
  wrap.appendChild(el(`<div class="grid g4">${kpi("Jobs closed", closed.length, "checkcircle", canceledN ? `${canceledN} canceled job(s) not counted` : "")}${kpi("Avg. created → closed", avgH===null?"—":(avgH<48?avgH.toFixed(1)+" h":(avgH/24).toFixed(1)+" d"), "clock", durations.length+" job(s) measured")}${kpi("Passed review first time", firstPass===null?"—":firstPass+"%", "clipboard", reviewed.length+" reviewed")}${kpi("Approved expenses", money(approvedSpend), "receipt")}</div>`));
  const weeks = []; const start = new Date(); start.setHours(0,0,0,0); start.setDate(start.getDate()-start.getDay());
  for (let i=7;i>=0;i--){ const a = ts(start.toISOString())-i*7*DAY, b = a+7*DAY; weeks.push({l:new Date(a).toLocaleDateString(undefined,{month:"short",day:"numeric"}), n:closed.filter(j=>{ const t = ts(doneAt(j)); return t>=a && t<b; }).length}); }
  const max = Math.max(1, ...weeks.map(w=>w.n));
  const g = el(`<div class="grid g2 mt2"><div class="card"><div class="card-h"><h3>Jobs closed per week</h3><span class="hint">last 8 weeks</span></div><div class="bars">${weeks.map(w=>`<div class="b"><span class="n">${w.n}</span><div class="v" style="height:${w.n/max*100}%"></div><span class="l">${esc(w.l)}</span></div>`).join("")}</div></div>
    <div class="card"><div class="card-h"><h3>Closed jobs by technician</h3></div><div id="bt"></div></div>
    <div class="card"><div class="card-h"><h3>Jobs by type</h3><span class="hint">all time</span></div><div id="ty"></div></div>
    <div class="card"><div class="card-h"><h3>Safety</h3></div><div class="kv"><div><div class="k">Red tags recorded</div><div class="v mono">${S.hazards.length}</div></div><div><div class="k">Still open</div><div class="v mono">${openHazards().length}</div></div><div><div class="k">Leak tests recorded</div><div class="v mono">${S.jobs.filter(j=>!!effectiveLeak(j)).length}</div></div><div><div class="k">Leak tests passed</div><div class="v mono">${S.jobs.filter(j=>leakResultKind(effectiveLeak(j))==="pass").length}</div></div><div><div class="k">Leak tests failed</div><div class="v mono" style="color:var(--bad)">${S.jobs.filter(j=>leakResultKind(effectiveLeak(j))==="fail").length}</div></div><div><div class="k">Leak tests inconclusive / unknown</div><div class="v mono" style="color:var(--warn)">${S.jobs.filter(j=>["inconclusive","unknown"].includes(leakResultKind(effectiveLeak(j)))).length}</div></div><div><div class="k">Units with QR active</div><div class="v mono">${S.equipment.filter(e=>e.qrStatus==="active").length}</div></div><div><div class="k">Maintenance due</div><div class="v mono">${S.equipment.filter(maintDueOrUnreadable).length}</div></div></div></div></div>`);
  const hb = (rows)=>{ const m = Math.max(1, ...rows.map(r=>r[1])); return rows.length ? rows.map(([l,n])=>`<div class="hbar"><span>${esc(l)}</span><div class="track"><div style="width:${n/m*100}%"></div></div><span class="mono">${n}</span></div>`).join("") : `<div class="hint">No data yet.</div>`; };
  $("#bt", g).innerHTML = hb(fieldUsers().map(u=>[u.name, closed.filter(j=>j.technicianId===u.id).length]).sort((a,b)=>b[1]-a[1]));
  $("#ty", g).innerHTML = hb(JOB_TYPES.map(t=>[cap(t), S.jobs.filter(j=>j.jobType===t).length]).filter(r=>r[1]>0).sort((a,b)=>b[1]-a[1]));
  wrap.appendChild(g); return wrap;
}

/* ------------------------------ TEAM ------------------------------ */
/* A3 hook: the Team screen's add button. Here: "Add person" opens the person form. The server build: "Invite person". */
function addPersonButton(){ return {label:"Add person", open:()=>userForm()}; }
function renderTeam(){
  const wrap = el(`<div><div class="pagehead"><div><h1>Team</h1><div class="sub">Roles decide what each person can see and do. Licences with expiry dates are tracked.</div></div><button class="btn primary" id="add">${icon("plus","sm")} ${esc(addPersonButton().label)}</button></div><div class="grid g3" id="g"></div></div>`);
  $("#add", wrap).addEventListener("click", ()=>addPersonButton().open());
  S.users.slice().sort((a,b)=>(b.active!==false)-(a.active!==false) || String(a.name).localeCompare(b.name)).forEach(u=>{
    const creds = (u.credentials||[]).map(c=>{ const d = c.expires?Math.ceil((ts(c.expires)-Date.now())/DAY):null; return `<span class="pill ${d===null?"slate":d<0?"bad":d<=60?"warn":"ok"}" title="${esc(c.number||"")}">${esc(c.name)}${d!==null?` · ${d<0?"expired":"exp. "+fmtDateOnly(c.expires)}`:""}</span>`; }).join(" ");
    const c = el(`<div class="card" data-userid="${esc(u.id)}" style="${u.active===false?"opacity:.55":""}"><div class="row">${avatar(u,"lg")}<div style="flex:1;min-width:0"><b>${esc(u.name)}</b><div class="hint">${esc(ROLE_LABELS[u.role]||u.role)} · ${esc(THEMES[u.trade]?.label||"—")}</div></div><span class="pill nodot ${licOf(u)==="none"?"slate":"info"}" title="${esc(hasTssa(u)?"TSSA cert "+tssaClean(u.tssaCertNumber):"")}">${licOf(u)==="none"?"No gas licence":esc(licOf(u))}</span><button class="btn ghost sm" aria-label="Edit">${icon("pencil","sm")}</button></div>
      ${[["electrical","Electrical"],["plumbing","Plumbing"]].map(([p,l])=>{ const x = tradeLicOf(u,p); return x?`<div class="hint mt" data-tradelic="${p}">${esc(l)} licence: ${esc(x.type||"—")} · ${esc(x.number||"—")}${x.expires?" · exp. "+esc(x.expires):""}${tradeLicIssue(u,p)?` <span class="pill bad">${esc(tradeLicIssue(u,p))}</span>`:""}</div>`:""; }).join("")}
      ${noFieldFlag(u)?`<div class="mt"><span class="pill ${[null,"gas"].includes(pathOfTrade(u.trade))?"bad":"slate"} incpill" data-nofieldpill>${esc(NO_FIELD_TXT)}${u.wasApprentice?" (was Apprentice)":""}</span></div>`:""}
      ${!tssaOk(u)?`<div class="mt"><span class="pill bad incpill" data-notssa>TSSA certificate number missing — no gas jobs${licOf(u)==="G3" ? "" : " or gas safety records"} (R39)</span></div>`:""}
      ${licOf(u)==="G3"?`<div class="hint mt" data-signoffs>G3 skills sign-offs (general supervision): ${esc(signOffText(u))}${legacySignOff(u)?` · <span style="color:var(--bad)">${esc(legacySignOff(u))}</span>`:""}</div>`:""}
      ${u.role==="solo"?`<div class="hint mt">Contractor registration: ${esc(u.contractorProvince||"—")} · ${esc(u.contractorRegNumber||"—")}</div>${soloEligible(u)?"":`<div class="mt"><span class="pill bad incpill">Solo gas work not allowed (R27): ${esc(soloWhy(u))}</span></div>`}`:""}
      <div class="row wrap mt">${creds||`<span class="hint">No licences on file.</span>`}</div>${u.active===false?`<div class="mt"><span class="pill slate">Deactivated</span></div>`:""}</div>`);
    $("button", c).addEventListener("click", ()=>userForm(u));
    $("#g", wrap).appendChild(c);
  });
  return wrap;
}
/* The credentials as saved: named rows only, name trimmed, the type kept only when valid (R39 round), no form marks. */
const credsOut = list=> list.filter(c=>c && String(c.name||"").trim()).map(c=>{ const o = Object.assign({}, c, {name:String(c.name).trim()}); delete o._g; delete o._k; if (!credType(o)) delete o.type; return o; });
/* Review R39 W3: a credential is matched by the name + number it had when the form was opened. */
const credKey = c=> String(c?.name||"").trim().toLowerCase()+"|"+credNum(c?.number);
/* Review R39b W-C: the key of each row of a list = name + number + "#" + its place among the rows with that same name + number
   (two rows with the same name and number are two keys, so removing one of them removes one). */
const credKeys = list=>{ const n = {}; return list.map(c=>{ const k = credKey(c); n[k] = (n[k]||0)+1; return k+"#"+(n[k]-1); }); };
/* Review R39 W3 (lost update): the form's credential changes are merged into the LATEST saved list (fresh) instead of replacing
   it — a credential added or changed on another device since the form was opened is kept. stored = the list when the form was
   opened; form = the form rows (_k = their key when opened; none = added in this form). Only rows changed, removed or added in
   this form are written; the others stay as they are on the server. Each opened row is found in the latest list as the same row
   unchanged, else by the same key. Review R39b W-B: a row changed in this form whose row is no longer on the server (removed or
   renamed on another device) is NOT written back — it is counted in "lost" (the form says so). Returns {list, lost}. */
function credsMerge(fresh, stored, form){
  const out = objList(fresh).map(c=>Object.assign({}, c)), cmp = c=> JSON.stringify(credsOut([Object.assign({}, c)])[0]||null);
  const st = objList(stored), sk = credKeys(st), fk = credKeys(out), base = new Map(), where = new Map(), used = new Set();
  st.forEach((c, i)=> base.set(sk[i], cmp(c)));
  st.forEach((c, i)=>{ const f = out.findIndex((x, j)=> !used.has(j) && credKey(x)===credKey(c) && cmp(x)===base.get(sk[i])); if (f>=0){ used.add(f); where.set(sk[i], f); } });
  /* Review R39c W3: a row found only by its key was changed on another device since the form was opened (moved). */
  const moved = new Set();
  sk.forEach(k=>{ if (where.has(k)) return; const f = fk.indexOf(k); if (f>=0 && !used.has(f)){ used.add(f); where.set(k, f); moved.add(k); } });
  const kept = new Set(form.filter(c=>c._k && String(c.name||"").trim()).map(c=>c._k)), drop = new Set(), repl = new Map(), adds = [];
  let lost = 0;
  sk.forEach(k=>{ if (!kept.has(k) && where.has(k)) drop.add(where.get(k)); });
  form.forEach(c=>{ const o = credsOut([c])[0]; if (!o) return; const s = JSON.stringify(o);
    if (c._k){ if (s===base.get(c._k)) return;
      /* R39c W3: changed here AND on another device — never written over the other device's change (lost, the form says so);
         the same values already on the server (an earlier try of this save arrived late) = nothing to do. */
      if (where.has(c._k) && moved.has(c._k)){ if (cmp(out[where.get(c._k)])!==s) lost++; return; }
      if (where.has(c._k)) repl.set(where.get(c._k), o); else lost++; }
    else { /* added here: not again if the same row is already there (an earlier try of this save arrived late) */
      const f = out.findIndex((x, j)=> !used.has(j) && cmp(x)===s); if (f>=0) used.add(f); else adds.push(o); } });
  return {list: out.flatMap((x, j)=> drop.has(j) ? [] : [repl.get(j) || x]).concat(adds), lost};
}
function userForm(u){
  /* R39 round: an older credential with no type gets the name guess pre-selected, marked "please check" (_g). Review R39 W3:
     the guess is saved only if the owner opened the credentials step (credsSeen) and saved. _k: see credsMerge. */
  const creds0 = objList(u?.credentials).map(c=>Object.assign({}, c));
  const k0 = credKeys(creds0), creds = creds0.map((c, i)=>{ const x = Object.assign({}, c); /* deep copy: typing must not change the saved user until Save succeeds */
    x._k = k0[i]; if (!credType(x)){ x.type = credGuessType(u, x); x._g = true; } return x; });
  const fid = uid("uf"); let credsSeen = false;
  const b = el(`<form data-online>${modalHead(u?"Edit "+u.name:"Add person", u?"":"In the real app this sends a sign-in invite.")}
    <div class="fstep" data-title="Person and role"><div class="grid g2">
    <div class="field"><label>Full name *</label><input name="name" required value="${esc(u?.name||"")}"></div>
    <div class="field"><label>Email</label><input name="email" type="email" value="${esc(u?.email||"")}"></div>
    <div class="field"><label>Role *</label><select name="role">${Object.entries(ROLE_LABELS).map(([k,v])=>`<option value="${k}" ${u?.role===k?"selected":""}>${v}</option>`).join("")}</select></div>
    <div class="field"><label>Trade</label><select name="trade">${Object.entries(THEMES).map(([k,v])=>`<option value="${k}" ${u?.trade===k?"selected":""}>${v.label}</option>`).join("")}</select></div>
    <div class="callout warn" data-solohint style="grid-column:1/-1" hidden>${icon("alert","sm")}<div>Solo (self-employed) GAS work needs a G2 or G1 gas licence and a contractor registration (province and number) — next step (R27). A G3 can do gas work only under an employer. Without it, a Solo person can still work on no-licence, electrical and plumbing jobs.</div></div>
    </div></div>
    <div class="fstep" data-title="Licence and registration"><div class="grid g2">
    <div class="field"><label>Gas licence (gas path)</label><select name="gasLicence">${GAS_LICENCES.map(l=>`<option value="${l}" ${licOf(u)===l?"selected":""}>${l==="none"?"None":l}</option>`).join("")}</select></div>
    <div class="field"><label for="${fid}_tssa">TSSA certificate number <span data-tssareq hidden>*</span><span data-tssaopt>(optional with no gas licence)</span></label><input name="tssaCertNumber" id="${fid}_tssa" maxlength="60" value="${esc(u?.tssaCertNumber||"")}" aria-describedby="${fid}_tssah"><div class="hint" id="${fid}_tssah">Required with a G3, G2 or G1 gas licence (R39). Typed as on the certificate — no format is checked.</div></div>
    <div class="field"><label>Contractor registration — province / territory <span data-soloreq hidden>*</span></label><select name="contractorProvince"><option value="">—</option>${PROVINCES.map(x=>`<option value="${esc(x)}" ${u?.contractorProvince===x?"selected":""}>${esc(x)}</option>`).join("")}</select></div>
    <div class="field"><label>Contractor registration number <span data-soloreq hidden>*</span></label><input name="contractorRegNumber" maxlength="60" value="${esc(u?.contractorRegNumber||"")}" placeholder="Needed for the Solo role"></div>
    <div class="field" style="grid-column:1/-1"><label>Address</label><input name="address" value="${esc(u?.address||"")}" placeholder="Used on red-tag removal records"></div>
    <div class="callout warn" data-nofield style="grid-column:1/-1" hidden>${icon("alert","sm")}<div><b>${esc(NO_FIELD_TXT)}.</b> G3 is the minimum for gas field work (R29). Without a G3 or higher this person can't be assigned gas jobs or do gas field work. Red tags and on-site safety statements need a G2 or G1 (R32); a G3 works as a helper under a named G2/G1 supervisor. No-licence-path jobs need no licence; electrical / plumbing jobs check the licence below (R34).</div></div>
    ${tradeLicFieldsHtml(u)}
    <div class="field" style="grid-column:1/-1" data-g3only><label>G3 skills sign-offs — one per task type (for general supervision, 215/01 s.22(1))</label><div class="stack tight" data-soffs></div><button type="button" class="btn sm mt" data-addsoff>${icon("plus","sm")} Add sign-off</button>${legacySignOff(u)?`<div class="hint mt" style="color:var(--bad)">${esc(cap(legacySignOff(u)))}.</div>`:""}<div class="hint">From the signed TSSA practical skills form (one sign-off per task, kept by the G3 and the supervisor). Under <b>general</b> supervision a G3 may only do a task type that is signed off here. Record it only from the signed form.</div></div></div></div>
    <div class="fstep" data-title="Licences and certificates">
    <div class="stack tight" id="cl"></div>
    <button type="button" class="btn sm mt" id="ac">${icon("plus","sm")} Add licence</button>
    ${u?`<label class="check mt"><input type="checkbox" name="active" ${u.active!==false?"checked":""}><span>Active (unticking removes them from scheduling but keeps their history)</span></label>`:""}</div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online>Save</button></div></form>`);
  const drawC = ()=>{ const cl = $("#cl", b); cl.innerHTML = ""; if (!creds.length) cl.innerHTML = `<div class="hint">None yet. e.g. G3, G2, ODP, 313A, 309A, Working at Heights.</div>`;
    creds.forEach((c,i)=>{ const r = el(`<div class="grid g3" style="align-items:end" data-cred><div class="field"><label>Licence</label><input value="${esc(c.name)}" data-k="name"></div><div class="field"><label>Number</label><input value="${esc(c.number||"")}" data-k="number"></div><div class="field"><label>Expires</label><div class="row"><input type="date" value="${esc(c.expires||"")}" data-k="expires"><button type="button" class="btn ghost sm" aria-label="Remove">${icon("x","sm")}</button></div></div>
        <div class="field"><label for="${fid}_ct${i}">Type${c._k?"":" *"}</label><select data-k="type" id="${fid}_ct${i}" ${c._g?`aria-describedby="${fid}_cc${i}"`:""} ${c._k?"":`aria-required="true"`}><option value="">${c._g?"Not sure — please choose":"Choose…"}</option>${Object.entries(CRED_TYPES).map(([k,l])=>`<option value="${k}" ${c.type===k?"selected":""}>${esc(l)}</option>`).join("")}</select>${c._g?`<div class="hint" data-credcheck id="${fid}_cc${i}" style="color:var(--warn)">Please check — ${c.type?"guessed from the name":"type not set"}. Saved when you save this form.</div>`:""}</div></div>`);
      $$("[data-k]", r).forEach(inp=>inp.addEventListener(inp.tagName==="SELECT"?"change":"input", ()=>{ creds[i][inp.dataset.k] = inp.value; if (inp.dataset.k==="type" && creds[i]._g){ delete creds[i]._g; $("[data-credcheck]", r)?.remove(); } }));
      $("button", r).addEventListener("click", ()=>{ creds.splice(i,1); drawC(); }); cl.appendChild(r); }); };
  drawC();
  $("#ac", b).addEventListener("click", ()=>{ creds.push({name:"", number:"", expires:""}); drawC(); });
  /* Round 17 (owner decision 5): sign-offs per task type {taskType, at, byId, byName}. Rows: all three filled, or empty. */
  /* _o: the row as stored (review R39b S3: a kept row whose signer is not offered stays valid only while it is unchanged). */
  const soffs = objList(u?.skillsSignOffs).map(x=>({taskType:x.taskType||"", at:x.at||"", byId:x.byId||"", _o:{taskType:x.taskType||"", at:x.at||"", byId:x.byId||""}}));
  const signers = activeUsers().filter(x=>hasLic(x,"G2") && tssaOk(x) /* R39 */ && x.id!==u?.id);
  const drawS = ()=>{ const box = $("[data-soffs]", b); box.innerHTML = ""; if (!soffs.length) box.innerHTML = `<div class="hint">None recorded.</div>`;
    soffs.forEach((x,i)=>{ const r = el(`<div class="grid g3" style="align-items:end" data-soff><div class="field"><label>Task type</label><select data-k="taskType"><option value="">Choose…</option>${Object.entries(G3_TASKS).map(([k,l])=>`<option value="${k}" ${x.taskType===k?"selected":""}>${esc(l)}</option>`).join("")}</select></div><div class="field"><label>Date signed</label><input type="date" data-k="at" value="${esc(x.at)}"></div><div class="field"><label>Signed by (G2 / G1)</label><div class="row"><select data-k="byId"><option value="">Choose…</option>${x.byId && !signers.some(y=>y.id===x.byId)?`<option value="${esc(x.byId)}" selected>${esc(userById(x.byId)?.name||x.byId)} — ${signerNoTssa(x) && userById(x.byId).active!==false && hasLic(userById(x.byId),"G2") ? SIGNER_NO_TSSA+" (kept: signed before R39)" : "not an active G2/G1"}</option>`:""}${signers.map(y=>`<option value="${esc(y.id)}" ${x.byId===y.id?"selected":""}>${esc(userLabel(y))}</option>`).join("")}</select><button type="button" class="btn ghost sm" aria-label="Remove sign-off">${icon("x","sm")}</button></div></div></div>`);
      $$("[data-k]", r).forEach(inp=>inp.addEventListener("change", ()=>{ soffs[i][inp.dataset.k] = inp.value; }));
      $("button", r).addEventListener("click", ()=>{ soffs.splice(i,1); drawS(); }); box.appendChild(r); }); };
  drawS();
  $("[data-addsoff]", b).addEventListener("click", ()=>{ soffs.push({taskType:"", at:"", byId:""}); drawS(); });
  const soloUi = ()=>{ const on = b.role.value==="solo"; $("[data-solohint]", b).hidden = !on; $$("[data-soloreq]", b).forEach(x=>x.hidden = !on);
    $("[data-nofield]", b).hidden = !noFieldFlag({role:b.role.value, gasLicence:b.gasLicence.value}); $("[data-g3only]", b).hidden = b.gasLicence.value!=="G3";
    const g = b.gasLicence.value!=="none"; $("[data-tssareq]", b).hidden = !g; $("[data-tssaopt]", b).hidden = g; b.tssaCertNumber.setAttribute("aria-required", String(g)); };
  b.role.addEventListener("change", soloUi); b.gasLicence.addEventListener("change", soloUi); soloUi();
  /* Review R39 W3: step 3 (licences and certificates) shown = the owner has seen the guessed types. */
  stepWizard(b, {saveAny:!!u, onShow:i=>{ if (i===2) credsSeen = true; }});
  showModal(b, {wide:true});
  /* Complete sign-off rows (G3 only; another licence saves none, as before). byName kept from the stored row when unchanged. */
  const signOffs = ()=> b.gasLicence.value!=="G3" ? [] : soffs.filter(x=>g3TaskOk(x.taskType) && dFromKey(x.at) && x.byId).map(x=>({taskType:x.taskType, at:x.at, byId:x.byId, byName:userById(x.byId)?.name||objList(u?.skillsSignOffs).find(y=>y.byId===x.byId)?.byName||""}));
  const formData = ()=> ({name:b.name.value.trim(), email:b.email.value.trim(), role:b.role.value, trade:b.trade.value, skillsSignOffs:signOffs(),
      gasLicence:GAS_LICENCES.includes(b.gasLicence.value)?b.gasLicence.value:"none", tssaCertNumber:tssaClean(b.tssaCertNumber.value), address:b.address.value.trim(),
      contractorProvince:PROVINCES.includes(b.contractorProvince.value)?b.contractorProvince.value:"", contractorRegNumber:b.contractorRegNumber.value.trim(),
      electricalLicence:tradeLicFromForm(b, "e", u?.electricalLicence), plumbingLicence:tradeLicFromForm(b, "p", u?.plumbingLicence), credentials:credsOut(creds),
      ...(u?{active:b.active.checked}:{})});
  /* Values when the form was opened: on save only the fields the editor changed are written (another device may have changed the rest).
     Review R39 W3: the credentials are compared with the form's first list (guesses included) — so a guess alone is NOT saved —
     unless the owner opened the credentials step: then with what is stored, so the guesses the owner has seen are saved. */
  const open0 = formData(), stored0 = credsOut(creds0.map(c=>Object.assign({}, c)));
  onSubmit(b, async ()=>{
    if (!roleGate(can.manage(), "Only an owner can change the team.")) return;
    const d = formData();
    if (!d.name){ fieldErr(b.name, "Enter the person's full name."); return; }
    /* R39: a gas licence needs the TSSA certificate number (not asked when the person is being turned off). Review R39 W2
       (Claude's choice): asked for a new person, when the gas licence or the number is changed, or when the person is turned
       back on — other edits of an existing person without a number save (the banner and the red pill stay). */
    const tssaAsk = !u || d.gasLicence!==open0.gasLicence || d.tssaCertNumber!==open0.tssaCertNumber || (d.active===true && open0.active===false);
    if (d.gasLicence!=="none" && !d.tssaCertNumber && tssaAsk && (!u || b.active.checked)){ fieldErr(b.tssaCertNumber, "Enter the TSSA certificate number — required with a G3, G2 or G1 gas licence (R39)."); return; }
    /* Review R39 S-c (Claude's choice): a credential added in this form needs a type. */
    { const ni = creds.findIndex(c=>!c._k && String(c.name||"").trim() && !credType(c));
      if (ni>=0){ fieldErr($$("[data-cred] [data-k=type]", b)[ni], "Choose the type of this licence or certificate (Gas certificate, Trade licence or Other)."); return; } }
    if (b.gasLicence.value==="G3"){
      const rows = $$("[data-soff]", b), badI = soffs.findIndex(x=> (x.taskType||x.at||x.byId) && !(g3TaskOk(x.taskType) && dFromKey(x.at) && x.byId));
      if (badI>=0){ const r = rows[badI], x = soffs[badI]; fieldErr($(`[data-k="${!g3TaskOk(x.taskType)?"taskType":!dFromKey(x.at)?"at":"byId"}"]`, r), "Skills sign-off: choose the task type, the date and who signed it — or remove the row."); return; }
      /* Review R39b S3 (Claude's choice): a changed row (task type, date or signer) is a NEW sign-off — its signer must be an
         active G2/G1 with a TSSA number (signers). Only an unchanged kept row may keep a signer who is not offered now. */
      const newBad = soffs.findIndex(x=> x.byId && !signers.some(y=>y.id===x.byId) && !(x._o && x._o.taskType===x.taskType && x._o.at===x.at && x._o.byId===x.byId));
      if (newBad>=0){ fieldErr($('[data-k="byId"]', rows[newBad]), `Skills sign-off: this row was changed, so it counts as a new sign-off — choose who signed it from the list (an active G2 or G1 with a TSSA number, R39), or undo the change.`); return; }
      const dup = soffs.filter(x=>g3TaskOk(x.taskType)).map(x=>x.taskType).find((k,i,a)=>a.indexOf(k)!==i);
      if (dup){ fieldErr(rows.map(r=>$('[data-k="taskType"]', r)).filter(x=>x.value===dup)[1], `Skills sign-off: “${G3_TASKS[dup]}” is listed twice. Keep one row per task type.`); return; }
    }
    if (b.email.validity.typeMismatch){ fieldErr(b.email, "Enter a valid email address, or leave it empty."); return; }
    /* R27 (round 18b, owner decision 2): Solo GAS work needs a G2/G1 and a contractor registration. A Solo person without it may
       still be saved (no-licence / electrical / plumbing work); the owner confirms that gas work stays blocked. */
    const soloCheck = async rec=>{
      if (rec.role!=="solo") return true;
      const why = soloWhy(rec); if (!why) return true;
      if (await confirmBox("Solo without gas work?", `${why} As Solo this person can't do gas work (R27: G2 or G1 and a contractor registration). They can still work on no-licence, electrical and plumbing jobs. Save anyway?`, "Save")) return true;
      fieldErr(!hasLic(rec, "G2") ? b.gasLicence : !PROVINCES.includes(rec.contractorProvince) ? b.contractorProvince : b.contractorRegNumber, "Solo gas work needs a G2 or G1 licence and a contractor registration (province and number) — R27.");
      return false;
    };
    if (!(await soloCheck(d))) return;
    /* Review R39b W-B: rows changed here but removed / renamed on another device (not written back). */
    let credLost = 0;
    const savedMsg = ()=> credLost ? toast(`Saved. ${credLost>1?credLost+" credentials were":"A credential was"} changed or removed on another device — open the form again and check it.`, "bad", 8000) : toast("Saved.");
    if (u){
      const base0 = Object.assign({}, open0, {credentials: credsSeen ? stored0 : open0.credentials});
      const touched = Object.keys(d).filter(k=> JSON.stringify(d[k])!==JSON.stringify(base0[k]));
      if (!touched.length){ closeOverlay(); return; }
      let snap;
      try{ snap = await db.doc("users/"+u.id).get(); }
      catch(e){ console.error(e); toast("Couldn't check the latest version of this person. Try again.","bad"); return; }
      if (!snap || !snap.exists){ toast("This person's record no longer exists.","bad"); return; }
      const fresh = snap.data() || {};
      const patch = {}; touched.forEach(k=> patch[k] = d[k]);
      if ("credentials" in patch){ const m = credsMerge(fresh.credentials, creds0, creds); patch.credentials = m.list; credLost = m.lost; } /* W3: merge, never replace */
      /* R29: an old apprentice record is saved with its new role (technician) and licence. */
      if (u.wasApprentice){ patch.role = d.role; patch.gasLicence = d.gasLicence; }
      /* Turning an account back on also clears the "duplicate setup owner" marker. */
      if (("active" in patch ? patch.active : fresh.active!==false) && fresh.setupDuplicateOf) patch.setupDuplicateOf = null;
      /* Check again on the latest record + these changes (the licence may have been changed on another device). */
      /* Asked again only if the latest record is not R27-eligible while the form (already confirmed or eligible) was. */
      { const merged = Object.assign({}, fresh, patch); normalizeUser(merged); if (merged.role==="solo" && soloWhy(merged) && !(d.role==="solo" && soloWhy(d)) && !(await soloCheck(merged))) return; }
      if (!(await writeDoc("users/"+u.id, patch, true))) return;
      Object.keys(u).forEach(k=>{ if (k!=="id") delete u[k]; });
      Object.assign(u, fresh, patch); normalizeUser(u);
      /* If you edited the person you're viewing as, keep the role in step (or pick someone else if deactivated). */
      if (u.id===S.userId){ closeOverlay(); savedMsg(); if (u.active===false || !ROLE_LABELS[u.role]) restoreUser(); else { S.role = u.role; lsSet("sr_role", u.role); render(); } return; }
    }
    else { d.active = true; d.createdAt = now();
      /* W4: one id per form, kept across retries (a late first try is found, never a second person). */
      const cr = await createOnce(b, "user", "user", "users", d, false, true, {newerMsg:lateAdminMsg("person")}); if (!cr.ok) return;
      if (!userById(cr.id)){ const nu = Object.assign({id:cr.id}, cr.existed && cr.data ? cr.data : d); normalizeUser(nu); S.users.push(nu); }
      if (cr.diff?.length) return; }
    closeOverlay(); savedMsg(); render();
  });
}

/* R34: electrical / plumbing licence fields on the Team form (owner-entered free text: type, number, expiry). Shown when that
   path is on, or the person already has one recorded. Prefix "e" = electrical, "p" = plumbing. */
function tradeLicFieldsHtml(u){
  return [["e","electrical"],["p","plumbing"]].filter(([,p])=> pathOn(p) || !!tradeLicOf(u, p)).map(([x,p])=>{ const l = tradeLicOf(u, p)||{};
    return `<div class="field" style="grid-column:1/-1" data-tradelicf="${p}"><label>${esc(PATHS[p].label)} licence (${esc(PATHS[p].label.toLowerCase())} path)</label>
      <div class="grid g3" style="align-items:end"><div class="field"><label>Type</label><input name="${x}LicType" maxlength="80" value="${esc(l.type||"")}" placeholder="As written on the licence"></div><div class="field"><label>Number</label><input name="${x}LicNum" maxlength="60" value="${esc(l.number||"")}"></div><div class="field"><label>Expires</label><input type="date" name="${x}LicExp" value="${esc(l.expires||"")}"></div></div>
      <div class="hint">Recorded by the owner. ${esc(TRADE_RULES_PENDING)}</div></div>`; }).join("");
}
/* The licence as saved; a path whose fields aren't on the form keeps what was stored. */
function tradeLicFromForm(b, x, cur){
  if (!b[x+"LicType"]) return normTradeLic(cur);
  return normTradeLic({type:b[x+"LicType"].value, number:b[x+"LicNum"].value, expires:b[x+"LicExp"].value});
}
/* ------------------------------ SETTINGS ------------------------------ */
/* R34: the trade path choices (Settings → Company and the first setup). derived = not saved yet (older config). */
function pathsFieldHtml(on, derived){
  return `<fieldset data-paths style="border:0;padding:0;margin:0;min-width:0"><legend style="font-weight:700;margin-bottom:6px">Trade paths * <span class="hint">(one or more)</span></legend>
    <div class="stack tight">${PATH_KEYS.map(p=>`<label class="check pathchk"><input type="checkbox" name="path" value="${p}" ${on.includes(p)?"checked":""}><span><b>${esc(PATHS[p].label)}</b> <span class="pathb pb-${p}">${esc(PATH_SHORT[p])}</span><div class="hint">${esc(PATHS[p].desc)}</div>${p==="nolicence"?`<div class="hint">${esc(NOLIC_NOTE)}</div>`:tradeLicPath(p)?`<div class="hint">${esc(TRADE_RULES_PENDING)}</div>`:""}</span></label>`).join("")}</div>
    ${derived?`<div class="hint mt" data-pathsderived>Not saved yet: shown from the jobs already in the app (Gas by default). Save to keep it.</div>`:""}</fieldset>`;
}
const pathsFromForm = f=> PATH_KEYS.filter(p=> $$("input[name=path]", f).some(x=>x.checked && x.value===p));
const SETTINGS_ROLE_MSG = "Only an owner can change settings.";
function renderSettings(){
  const t = S.ui.settingsTab;
  const wrap = el(`<div><div class="pagehead"><div><h1>Settings</h1><div class="sub">Company, modules, location policy, company rules and teams.</div></div></div>
    <div class="seg" style="margin-bottom:14px"><button data-t="company" class="${t==="company"?"active":""}">Company</button><button data-t="modules" class="${t==="modules"?"active":""}">Modules</button><button data-t="gps" class="${t==="gps"?"active":""}">Location policy</button><button data-t="rules" class="${t==="rules"?"active":""}">Company rules</button><button data-t="teams" class="${t==="teams"?"active":""}">Teams</button></div><div id="b"></div></div>`);
  $$("[data-t]", wrap).forEach(b=>b.addEventListener("click", ()=>{ S.ui.settingsTab = b.dataset.t; render(); }));
  const box = $("#b", wrap);
  if (t==="company"){
    const f = el(`<form class="card" style="max-width:640px"><div class="stack">
      <div class="field"><label>Company name *</label><input name="companyName" value="${esc(S.config.companyName)}"></div>
      ${pathsFieldHtml(enabledPaths(), !pathsSaved())}
      <div class="field"><label>Main trade (sets colours and the default readings)</label><select name="activeTheme">${Object.entries(THEMES).map(([k,v])=>`<option value="${k}" ${S.config.activeTheme===k?"selected":""}>${v.label}</option>`).join("")}</select></div>
      <div class="field"><label>Default display</label><select name="theme"><option value="system" ${S.config.theme==="system"?"selected":""}>Match device</option><option value="light" ${S.config.theme==="light"?"selected":""}>Light</option><option value="dark" ${S.config.theme==="dark"?"selected":""}>Dark</option></select></div>
      <div class="hint">Each person can still switch light/dark for themselves with the button at the top.</div>
      <div class="mf" style="margin-top:4px"><button class="btn primary">Save</button></div></div></form>`);
    onSubmit(f, async ()=>{
      if (!roleGate(can.manage(), SETTINGS_ROLE_MSG)) return;
      const next = {companyName:f.companyName.value.trim(), activeTheme:f.activeTheme.value, theme:f.theme.value};
      if (!next.companyName){ fieldErr(f.companyName, "Enter the company name."); return; }
      /* R34: one or more trade paths. Saved when changed, or the first time (an older config only had the default shown). */
      const paths = pathsFromForm(f); if (!paths.length){ fieldErr($("input[name=path]", f), "Choose at least one trade path."); return; }
      const pathsBefore = enabledPaths();
      const patch = {}; Object.keys(next).forEach(k=>{ if (S.config[k]!==next[k]) patch[k] = next[k]; });
      if (!pathsSaved() || paths.join()!==pathsBefore.join()) patch.paths = paths;
      const trades = Array.isArray(S.config.trades) ? S.config.trades : [];
      if (!trades.includes(next.activeTheme)) patch.trades = trades.concat(next.activeTheme);
      if (!Object.keys(patch).length){ toast("Nothing changed."); return; }
      if (!(await writeConfig(patch))) return;
      Object.assign(S.config, patch);
      if (patch.paths && paths.join()!==pathsBefore.join()) await auditAdd({type:"company_paths", from:pathsBefore, to:paths, what:`Trade paths changed: ${pathsBefore.map(pathLabel).join(", ")} → ${paths.map(pathLabel).join(", ")}`});
      toast("Saved."); render();
    });
    box.appendChild(f);
    /* D11: the safety alert sound (this device only, default on). */
    { const sc = el(`<div class="card mt" style="max-width:640px" data-safetysoundcard><b>This device</b><div class="hint" style="margin-top:4px">A tone (and a vibration where the phone can) when a new IMMEDIATE-hazard or safety notice arrives while the app is open.</div></div>`); sc.appendChild(safetySoundToggle()); box.appendChild(sc); }
    /* A1: Export all data (owner only, 15-export.js). */
    { const xc = exportCard(); if (xc) box.appendChild(xc); }
    if (mode==="preview" && !PREVIEW_FALLBACK){
      const rs = el(`<div class="card mt" style="max-width:640px" id="resetCard"><b>Preview / demo</b><div class="hint" style="margin-top:4px">Start again with the example jobs, team and equipment. Only this preview is reset — this button does not exist with real data.</div><div class="mf" style="margin-top:8px"><button type="button" class="btn danger" id="rsb">Reset to example data</button></div></div>`);
      const rb = $("#rsb", rs); rb.addEventListener("click", withBusy(rb, ()=>resetExampleData(), {noUser:true}));
      box.appendChild(rs);
    }
  } else if (t==="rules") renderRulesTab(box);
  else if (t==="teams") renderTeamsTab(box);
  else if (t==="modules"){
    [["techTasks","Technicians add their own tasks","When on, technicians can add tasks to their to-do list. When off, only the office adds tasks. Technicians can always record work done."],["leakTest","Leak test","Record or skip a leak test on each job. Part of the closing checklist when on."],["gps","Location","Show technician location only while on an active job. Off by default."]].forEach(([k,l,d])=>{
      const on = k==="techTasks" ? S.config.modules.techTasks!==false : !!S.config.modules[k];
      const r = el(`<div class="card row between" style="margin-bottom:10px"><div><b>${esc(l)}</b><div class="hint">${esc(d)}</div></div><button class="btn ${on?"go":""} sm">${on?"On":"Off"}</button></div>`);
      const tb = $("button", r);
      tb.addEventListener("click", withBusy(tb, async ()=>{ if (!roleGate(can.manage(), SETTINGS_ROLE_MSG)) return; const modules = Object.assign({}, S.config.modules, {[k]:!on}); if (!(await writeConfig({modules}))) return; S.config.modules = modules; toast(`${l} turned ${!on?"on":"off"}.`); render(); }));
      box.appendChild(r);
    });
  } else {
    const p = S.config.gpsPolicy;
    const f = el(`<form class="card" style="max-width:680px"><div class="stack">
      <div class="callout warn">${icon("alert","sm")}<div>Ontario employers with 25 or more employees on January 1 must have a written electronic-monitoring policy and give each employee a copy. Have this reviewed before turning location on.</div></div>
      <label class="check"><input type="checkbox" name="enabled" ${p.enabled?"checked":""}><span><b>Location sharing on</b></span></label>
      <label class="check"><input type="checkbox" name="activeJobOnly" ${p.activeJobOnly?"checked":""}><span>Only while a technician is on an active job — never outside job hours</span></label>
      <div class="field"><label>Scope</label><input name="scope" value="${esc(p.scope)}"></div>
      <div class="field"><label>Policy shown to technicians</label><textarea name="notes">${esc(p.notes)}</textarea></div>
      <div class="hint">Version ${esc(p.version||1)}${p.updatedAt?" · updated "+esc(fmtDateOnly(p.updatedAt)):""}</div>
      <div class="mf" style="margin-top:4px"><button class="btn primary">Save policy</button></div></div></form>`);
    onSubmit(f, async ()=>{ if (!roleGate(can.manage(), SETTINGS_ROLE_MSG)) return; const gpsPolicy = {enabled:f.enabled.checked, activeJobOnly:f.activeJobOnly.checked, scope:f.scope.value.trim(), notes:f.notes.value.trim(), version:(p.version||1)+1, updatedAt:now()}; if (!(await writeConfig({gpsPolicy}))) return; S.config.gpsPolicy = gpsPolicy; await notify("The location policy was updated. Please read it.", {toRole:"all"}); toast("Policy saved."); render(); });
    box.appendChild(f);
  }
  return wrap;
}

/* ------------------------------ AUDIT ------------------------------ */
/* Round 1o W2: a timeline entry's row shows the event time (eventAt, else at) AND the time it was saved (at), its actor
   (by) and — when another person's device wrote it — "recorded by". Rows are sorted with the timeline's key (tlSortAt,
   newest first). Other rows: event time = saved time. */
function auditRows(){
  const rows = [];
  S.jobs.forEach(j=>{ const s = sub(j.id);
    s.events.forEach(e=>{ const t = timelineItem(Object.assign({kind:"event"}, e)).children[1].textContent;
      rows.push({at:tlAt(e), saved:e.at, sk:tlSortAt(e), by:e.by, rec:e.recordedBy && (e.recordedById||null)!==(e.byId||null) ? String(e.recordedBy) : "", what:`${j.refNumber}: ${t}`}); });
    s.materials.filter(m=>m.decidedAt).forEach(m=>rows.push({at:m.decidedAt, by:m.decidedBy, what:`${j.refNumber}: expense “${m.description}” ${m.status}`}));
    s.help.filter(h=>h.resolvedAt).forEach(h=>rows.push({at:h.resolvedAt, by:h.resolvedBy, what:`${j.refNumber}: answered help request`}));
  });
  S.consent.filter(c=>c.type==="qr_activation").forEach(c=>rows.push({at:c.at, by:c.by||"—", what:`QR ${c.result} · ${equipmentLabel(equipmentById(c.equipmentId))}${c.signedName?" · signed by "+c.signedName:""}`}));
  S.equipment.forEach(e=>{ if (Array.isArray(e.ratingChanges)) e.ratingChanges.filter(c=>c && typeof c==="object").forEach(c=>rows.push({at:c.at, by:c.by, what:`Input rating changed · ${equipmentLabel(e)}: ${c.from||"?"} → ${c.to||"?"}`})); });
  objList(S.auditlog).forEach(a=>rows.push({at:a.at, by:a.by, what:String(a.what||"")}));
  S.hazards.forEach(h=>{ rows.push({at:h.at, by:h.by, what:`Red tag opened · ${equipmentLabel(equipmentById(h.equipmentId))}: ${h.description}`}); if (h.resolvedAt) rows.push({at:h.resolvedAt, by:h.clearRecordedBy||h.resolvedBy, what:`Red tag removed by ${h.resolvedBy||"—"} · ${h.correctiveAction||h.resolution||""}`}); });
  return rows.sort((a,b)=>tsSort(b.sk||b.at)-tsSort(a.sk||a.at) || tsSort(b.saved||b.at)-tsSort(a.saved||a.at));
}
function renderAudit(){
  const wrap = el(`<div><div class="pagehead"><div><h1>Audit log</h1><div class="sub">Who did what, and when. Event time = when it happened; Saved = when the entry was written.</div></div><button class="btn" id="csv">${icon("download","sm")} Export CSV</button></div>
    <div class="callout warn" style="margin-bottom:12px">${icon("lock","sm")}<div>In this prototype the log is built in the browser. The real app must write it on the server so it can't be edited.</div></div>
    <input class="in" id="q" placeholder="Filter…" value="${esc(S.ui.auditQ)}" style="max-width:360px;margin-bottom:12px"><div id="t"></div></div>`);
  let list = [];
  const draw = ()=>{ const q = S.ui.auditQ.toLowerCase(); list = auditRows().filter(r=>!q || (r.what+" "+r.by+" "+(r.rec||"")).toLowerCase().includes(q));
    const t = $("#t", wrap); t.innerHTML = "";
    t.appendChild(list.length ? el(`<div class="card pad0"><div class="tablewrap"><table><thead><tr><th>Event time</th><th>Saved</th><th>What</th><th>By</th><th>Recorded by</th></tr></thead><tbody>${list.map(r=>`<tr><td style="white-space:nowrap">${esc(fmtDate(r.at))}</td><td style="white-space:nowrap">${esc(fmtDate(r.saved||r.at))}</td><td>${esc(r.what)}</td><td>${esc(r.by||"")}</td><td>${esc(r.rec||"")}</td></tr>`).join("")}</tbody></table></div></div>`) : el(`<div class="card">${emptyState("file","Nothing logged yet.")}</div>`)); };
  $("#q", wrap).addEventListener("input", e=>{ S.ui.auditQ = e.target.value; draw(); });
  $("#csv", wrap).addEventListener("click", ()=>{ const n = list.length; Promise.resolve(downloadFile("saferoutine-audit.csv", toCSV([["Event time","Saved","What","By","Recorded by"]].concat(list.map(r=>[r.at, r.saved||r.at, r.what, r.by, r.rec||""]))))).then(ok=>{ if (ok) axExport("audit", n); }); });
  draw(); return wrap;
}

/* ------------------------------ LAUNCH READINESS ------------------------------ */
function renderLaunch(){
  const items = [
    ["REMINDER: re-check job privacy before going live", "Everything inside a job (notes, photos, readings, costs, expenses, reviews, timeline) stays private to the trade team. There is no customer approval step and no option to share anything with a customer. Confirm this still holds in the final build. Any future customer view (invoice, selected photos) is a separate decision."],
    ["QR homeowner-approval wording", "Draft v0.1 written. Needs legal review for Ontario."],
    ["Electronic signature for the QR approval", "Confirm an on-screen signature counts as valid consent and what records must be kept."],
    ["Privacy policy and data handling", "Confirm obligations for homeowner, technician and equipment data (PIPEDA)."],
    ["Technician location policy", "If the company has 25+ employees in Ontario, a written electronic-monitoring policy is required. Confirm notice rules before any location is collected."],
    ["Red tag records", "Confirm the record fields and retention match O. Reg. 212/01 and CSA B149.1, and how long work orders must be kept."],
    ["Refrigerant records", "Confirm what must be logged when refrigerant is added or recovered (Ontario refrigerant regulations) before relying on the app for it."],
    ["Photo and video retention", "Decide how long job photos are kept and who can delete them."],
    ["Real sign-in, role permissions and company data separation", loginWarning().launch],
    ["Server-side audit log", "The audit log must be written on the server so it can't be altered."],
    ["Access log written by the server", "Who opened which customer / job page and every CSV export must be logged by the server (create-only, server time, the signed-in person), not by the phone. Today the phone writes it: a deterrent, not proof. Server rules: list reads and other people's lines stay owner-only (and the manager when shown); a non-owner may read one record by its id only when their own user id is exactly the writer place of the id (read by a fixed format, not just anywhere in the id) and the record does not exist yet or is their own (byId = the signed-in person). The writer place must be the sign-in user id (auth.uid, which has no underscore); today's user ids (u_owner in the example data, user_xxxxxxxx made by the live app (first-start setup and every person added on the Team screen)) contain an underscore and must be replaced at real login, and live records that hold them (byId, technicianId, ...) must be moved too. For export ids the server also checks that the last part is exactly 8 letters or digits (a-z, 0-9). Records of kind dropped may carry the field lostNotes, a whole number of 1 or more (the server rule must allow it). The retry needs this to check whether an earlier try arrived, and nobody can test whether someone else opened a page."],
    ["Calendar and team privacy", "Owner sees every technician; dispatchers / Team Leaders only their teams; technicians only themselves. Today this is a screen filter only — anyone with the data can still read other calendars. Needs real login and server-side rules."],
  ];
  const wrap = el(`<div><div class="pagehead"><div><h1>Launch readiness</h1><div class="sub">This screen has no launch button on purpose.</div></div></div>
    <div class="callout bad" style="margin-bottom:14px">${icon("lock")}<div><b>Launch is blocked.</b> SafeRoutine is not released to real customers until every item below is confirmed by a qualified reviewer and the security work is done.</div></div><div class="stack" id="l"></div></div>`);
  /* W-8 (round 17b): open jobs that fail the G3 supervision safety item (most made before round 17), each with a fix link. */
  { const probs = g3SupProblems();
    if (probs.length){
      const c = el(`<div class="card" data-g3sup style="margin-bottom:14px"><div class="card-h"><div><h3>Open jobs that fail the G3 supervision check (${probs.length})</h3><div class="hint">R32 / 215/01 s.22. Most were made before round 17. Fix each one before relying on the app.</div></div></div><div class="stack tight"></div></div>`);
      probs.forEach(x=>{ const r = el(`<div class="alertrow" style="--c:var(--bad)" tabindex="0" role="button"><div class="ic">${icon("shield","sm")}</div><div style="flex:1;min-width:0"><div style="font-weight:650">${esc(g3SupTitle(x))}</div><div class="hint">${esc(x.issue)}</div></div><span class="btn sm">Fix</span></div>`);
        const goF = ()=>g3SupFix(x.j); r.addEventListener("click", goF); r.addEventListener("keydown", e=>{ if (e.key==="Enter") goF(); }); $(".stack", c).appendChild(r); });
      $(".callout", wrap).after(c);
    } }
  items.forEach(([t,d],i)=> $("#l", wrap).appendChild(el(`<div class="card row between top"><div class="row top" style="gap:12px"><span class="mono faint" style="min-width:22px">${String(i+1).padStart(2,"0")}</span><div><b>${esc(t)}</b><div class="hint" style="margin-top:3px">${esc(d)}</div></div></div><span class="pill bad">Open</span></div>`)));
  return wrap;
}

/* ------------------------------ FEEDBACK ------------------------------ */
function renderFeedback(){
  const wrap = el(`<div><div class="pagehead"><div><h1>Feedback</h1><div class="sub">Ideas and problems with the app. Separate from job notes.</div></div><button class="btn primary" id="add">${icon("plus","sm")} New</button></div><div class="stack" id="l"></div></div>`);
  $("#add", wrap).addEventListener("click", ()=>{
    const b = el(`<form>${modalHead("Send feedback")}<div class="field"><label>Type</label><select name="category"><option>Missing field</option><option>Workflow</option><option>Bug</option><option>Idea</option></select></div><div class="field mt"><label>Details *</label><textarea name="text" required></textarea></div><div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Send</button></div></form>`);
    showModal(b);
    onSubmit(b, async ()=>{ const text = b.text.value.trim(); if (!text){ fieldErr(b.text, "Type the details first."); return; } const rec = {category:b.category.value, text, status:"New", by:me()?.name||ROLE_LABELS[S.role], byId:S.userId, at:now()}; const id = await addDoc("feedback", rec); if (!id) return; S.feedback.push(Object.assign({id}, rec)); await notify(`New feedback from ${rec.by}.`, {toRole:"owner"}); closeOverlay(); toast("Thanks — sent."); render(); });
  });
  const list = S.feedback.slice().sort((a,b)=>ts(b.at)-ts(a.at));
  if (!list.length) $("#l", wrap).appendChild(el(`<div class="card">${emptyState("message","No feedback yet.")}</div>`));
  list.forEach(f=>{
    const st = f.status||"New"; const cls = st==="Implemented"?"ok":st==="Planned"?"info":["Declined","Duplicate"].includes(st)?"slate":"warn";
    const c = el(`<div class="card"><div class="row between wrap"><b>${esc(f.category||"General")}</b>${S.role==="owner"?`<select class="in" style="width:auto">${FEEDBACK_STATUSES.map(s=>`<option ${/^under/i.test(st)&&/^Under/.test(s)||s===st?"selected":""}>${s}</option>`).join("")}</select>`:`<span class="pill ${cls}">${esc(st)}</span>`}</div><p style="margin-top:6px">${esc(f.text)}</p><div class="hint mt">${esc(f.by)} · ${esc(ago(f.at))}</div></div>`);
    $("select", c)?.addEventListener("change", async e=>{
      const sel = e.target, prev = f.status||"New", next = sel.value;
      if (sel.dataset.busy) return; sel.dataset.busy = "1"; sel.disabled = true;
      /* A write: a live sync that read before it must not overwrite it (same as withBusy). */
      ACTION_N++;
      try{
        if (!(await requireMe())){ sel.value = prev; return; }
        if (!roleGate(can.manage(), "Only an owner can change the feedback status.")){ sel.value = prev; return; }
        const okW = await writeDoc("feedback/"+f.id, {status:next}, true); ACTION_N++;
        if (okW){ f.status = next; toast("Status updated."); renderSide(); }
        else sel.value = prev; /* show the saved value again */
      }finally{ delete sel.dataset.busy; sel.disabled = false; }
    });
    $("#l", wrap).appendChild(c);
  });
  return wrap;
}
