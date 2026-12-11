/* ---- calendar screen ---- */
/* CAL1: the ONE status -> colour map for the calendar (boxes, month lines and the colour key), so they cannot disagree.
   Every status has its own colour; the status word (STATUS[..].label) is always shown too, so colour is never the only sign. */
const CAL_ST_C = {assigned:"slate", en_route:"info", arrived:"violet", working:"warn", completion_review:"teal", completed:"ok"};
/* CAL1b W4: own keys only (an old / unknown status, "" or "constructor" is slate + "Unknown status"). */
const calStC = s=> Object.hasOwn(CAL_ST_C, s) ? CAL_ST_C[s] : "slate";
const calStLabel = s=> Object.hasOwn(STATUS, s) && STATUS[s].label ? STATUS[s].label : "Unknown status";
/* CAL1b W2 (owner decision): a job the office canceled that is not closed yet shows "Canceled" in red, not its old status. */
const calCx = j=> !!j.canceled && !isClosed(j);
const calJobC = j=> calCx(j) ? "bad" : calStC(j.status);
const calJobLabel = j=> calCx(j) ? "Canceled" : calStLabel(j.status);
const CAL_KEY_LS = "sr_calkey_hidden";
const calStDot = j=> `<span class="cst" data-cst="${esc(calCx(j) ? "canceled" : j.status)}"><i class="cdot" aria-hidden="true"></i>${esc(calJobLabel(j))}</span>`;
/* Colour key above Day / Week / Month (List has no colours). Hidden or shown per device (localStorage; works without it). */
function calKeyEl(c, lanes, phone){
  if (c.view==="list") return null;
  /* CAL1b S5: the choice is also kept in memory, so it survives re-renders when localStorage is blocked. */
  const off = typeof S.ui.calKeyOff==="boolean" ? S.ui.calKeyOff : lsGet(CAL_KEY_LS)==="1", boxes = c.view!=="month";
  const un = c.view==="month" && !phone && seesUnassigned() && !lanes.some(l=>l.u.id===c.tech); /* calMonthEl's "all" + calUnassigned's seesUnassigned (CAL1c W3) */
  const k = el(`<div class="calkey${off?" off":""}" data-calkey>
    <button type="button" class="calkeyh" data-calkeyt aria-expanded="${!off}" aria-controls="calKeyBody">${icon("chev","sm")}Colour key</button>
    <div class="calkeyb" id="calKeyBody" ${off?"hidden":""}>${STATUSES.map(s=>`<span class="ck" data-ckst="${esc(s)}" style="--c:var(--${calStC(s)})"><i class="cdot" aria-hidden="true"></i>${esc(calStLabel(s))}</span>`).join("")}<span class="ck" data-ckm="canceled" style="--c:var(--bad)"><i class="cdot" aria-hidden="true"></i>Canceled</span>${un?`<span class="ck" data-ckm="un"><i class="ckbox un" aria-hidden="true"></i>Unassigned (no technician)</span>`:""}${boxes?`<span class="ck" data-ckm="flag"><i class="ckflag" aria-hidden="true">!</i>Needs attention</span>`:""}<span class="ck" data-ckm="sup"><i class="ckbox dash" aria-hidden="true"></i>${phone?"Dashed = supervised":"Dashed = supervised job (can't be moved)"}</span>${boxes?`<span class="ck" data-ckm="closed"><i class="ckbox fade" aria-hidden="true"></i>Faded = closed</span>`:""}</div>
  </div>`);
  $("[data-calkeyt]", k).addEventListener("click", ()=>{
    const hide = !k.classList.contains("off");
    k.classList.toggle("off", hide); $("#calKeyBody", k).hidden = hide; $("[data-calkeyt]", k).setAttribute("aria-expanded", String(!hide));
    S.ui.calKeyOff = hide; if (hide) lsSet(CAL_KEY_LS, "1"); else lsRemove(CAL_KEY_LS);
  });
  return k;
}
const calIsPhone = ()=> !!window.matchMedia && matchMedia("(max-width:860px)").matches;
const calPph = ()=> calIsPhone() ? 44 : 48;
function calState(){
  const c = S.ui.cal = (S.ui.cal && typeof S.ui.cal==="object") ? S.ui.cal : {};
  if (!["day","week","month","list"].includes(c.view)) c.view = "day";
  if (!dFromKey(c.date)) c.date = dKey(new Date());
  if (typeof c.tech!=="string") c.tech = "";
  /* R34: path filter ("" = all paths; "none" = jobs with no path, e.g. refrigeration). */
  if (typeof c.path!=="string" || (c.path && c.path!=="none" && !Object.hasOwn(PATHS, c.path))) c.path = "";
  if (!c.scroll || typeof c.scroll!=="object") c.scroll = {};
  return c;
}
/* R34: the calendar's path filter. */
const calPathOk = j=>{ const p = S.ui.cal?.path; return !p || (p==="none" ? jobPath(j)===null : jobPath(j)===p); };
/* Lanes: the technicians this person sees, plus "You — supervising" when they are a named supervisor but not a lane. */
function calLanes(){
  const u = me();
  const lanes = calTechs().slice().sort((a,b)=>String(a.name).localeCompare(String(b.name))).map(x=>({u:x, sup:false}));
  if (u && !lanes.some(l=>l.u.id===u.id) && S.jobs.some(j=>j.supervisorId===u.id)) lanes.push({u, sup:true});
  return lanes;
}
function calCurLane(c, lanes){ return lanes.find(l=>l.u.id===c.tech) || lanes[0] || null; }
/* A-7: one index per calendar render — jobs in the visible date range only (others, open or closed, are skipped),
   by technician and by named supervisor; the Unassigned list is computed once. Outside a render it is built on demand. */
let CAL_IDX = null;
function calRange(c){
  const d = dFromKey(c.date);
  if (c.view==="day") return [d, addDays(d, 1)];
  if (c.view==="week"){ const a = weekStart(d); return [a, addDays(a, 7)]; }
  if (c.view==="month"){ const a = weekStart(new Date(d.getFullYear(), d.getMonth(), 1)); return [a, addDays(a, 42)]; }
  return [d, addDays(d, 14)];
}
function calIndex(c){
  const [a, b] = calRange(c), lo = a.getTime(), hi = b.getTime();
  const byTech = new Map(), bySup = new Map();
  const push = (m, k, it)=>{ let x = m.get(k); if (!x) m.set(k, x = []); x.push(it); };
  S.jobs.forEach(j0=>{
    const v = calView(j0), d = validDate(v.scheduledAt); if (!d || !calPathOk(j0)) return;
    const t = d.getTime(); if (t<lo || t>=hi) return;
    const it = {j:j0, v, key:dKey(d)};
    if (v.technicianId) push(byTech, v.technicianId, it);
    if (v.supervisorId) push(bySup, v.supervisorId, it);
  });
  return {byTech, bySup, un:calUnassigned0()};
}
/* Jobs in a lane for one day: assigned to that person, or (shown dashed, not movable) jobs they supervise. */
function laneJobs(lane, key){
  const out = [];
  if (CAL_IDX){
    if (!lane.sup) (CAL_IDX.byTech.get(lane.u.id)||[]).forEach(it=>{ if (!key || it.key===key) out.push({j:it.j, v:it.v, sup:false}); });
    (CAL_IDX.bySup.get(lane.u.id)||[]).forEach(it=>{ if ((!key || it.key===key) && it.v.technicianId!==lane.u.id) out.push({j:it.j, v:it.v, sup:true}); });
    return out.sort((a,b)=>ts(a.v.scheduledAt)-ts(b.v.scheduledAt));
  }
  S.jobs.forEach(j0=>{
    const j = calView(j0), d = validDate(j.scheduledAt); if (!d || (key && dKey(d)!==key) || !calPathOk(j0)) return;
    if (!lane.sup && j.technicianId===lane.u.id) out.push({j:j0, v:j, sup:false});
    else if (j.supervisorId===lane.u.id && j.technicianId!==lane.u.id) out.push({j:j0, v:j, sup:true});
  });
  return out.sort((a,b)=>ts(a.v.scheduledAt)-ts(b.v.scheduledAt));
}
/* Unassigned jobs this person may see (A-3: by the job's team and the company rule). */
const calUnassigned0 = ()=> seesUnassigned() ? S.jobs.filter(j=>!isClosed(j) && !calView(j).technicianId && unassignedInScope(j) && calPathOk(j)).sort((a,b)=>ts(calView(a).scheduledAt)-ts(calView(b).scheduledAt)) : [];
const calUnassigned = ()=> CAL_IDX ? CAL_IDX.un : calUnassigned0();
const calCanDrag = j=> !isClosed(j) && can.editJob(j) && !CAL_PENDING.has(j.id) && (!isSolo() || j.technicianId===S.userId);
function calScopeText(){
  if (S.role==="owner") return "You see every technician.";
  if (S.role==="dispatcher" || S.role==="supervisor"){ const t = managedTeams(S.userId); return t.length ? "Your teams: "+t.map(x=>x.name).join(", ")+"." : "You manage no team yet — the owner adds you to a team (Settings → Teams)."; }
  return "Only your own calendar.";
}
function calTitle(c){
  const d = dFromKey(c.date);
  if (c.view==="day") return d.toLocaleDateString(undefined,{weekday:"short", month:"short", day:"numeric", year:"numeric"});
  if (c.view==="month") return d.toLocaleDateString(undefined,{month:"long", year:"numeric"});
  const a = c.view==="week" ? weekStart(d) : d, b = addDays(a, c.view==="week"?6:13);
  return `${a.toLocaleDateString(undefined,{month:"short", day:"numeric"})} – ${b.toLocaleDateString(undefined,{month:"short", day:"numeric", year:"numeric"})}`;
}
function calStep(n){
  const c = calState(), d = dFromKey(c.date);
  const nd = c.view==="day" ? addDays(d, n) : c.view==="week" ? addDays(d, 7*n) : c.view==="list" ? addDays(d, 14*n) : new Date(d.getFullYear(), d.getMonth()+n, 1);
  c.date = dKey(nd); renderMain();
}
function calStepTech(n){
  const c = calState(), lanes = calLanes(); if (lanes.length<2) return;
  const cur = calCurLane(c, lanes), i = lanes.indexOf(cur);
  c.tech = lanes[(i+n+lanes.length)%lanes.length].u.id; renderMain();
}
function renderCalendar(){
  CAL_IDX = calIndex(calState());
  try{ return renderCalendar0(); } finally{ CAL_IDX = null; }
}
function renderCalendar0(){
  const c = calState(), phone = calIsPhone(), u = me();
  const lanes = calLanes();
  const wrap = el(`<div class="calpage" data-view="${esc(c.view)}"></div>`);
  wrap.appendChild(calToolbar(c, lanes, phone));
  wrap.appendChild(el(`<div class="calnote" title="${esc(calScopeText()+" "+PRIVACY_NOTE)}">${icon("lock","sm")}<span>${esc(calScopeText())} ${esc(PRIVACY_NOTE)}</span></div>`));
  const key = calKeyEl(c, lanes, phone); if (key) wrap.appendChild(key);
  const main = el(`<div class="calmain"></div>`);
  const tray = (c.view==="day" || c.view==="week") ? calTrayEl() : null;
  if (tray) main.appendChild(tray);
  const sc = el(`<div class="calscroll" id="calScroll" tabindex="-1"></div>`);
  const cur = calCurLane(c, lanes);
  if (!u || !lanes.length && !tray) sc.appendChild(el(`<div>${emptyState("calendar", S.role==="dispatcher"||S.role==="supervisor" ? "No technicians to show. The owner adds you as a manager of a team under Settings → Teams." : "No technicians to show.")}</div>`));
  else if (c.view==="day"){
    const key = c.date;
    const cols = (phone ? (cur?[cur]:[]) : lanes).map(l=>({lane:l, key, head:`${avatar(l.u,"sm")}<span>${esc(l.sup ? "You — supervising" : l.u.name)}</span>${!l.sup&&licOf(l.u)!=="none"?`<small>${esc(licOf(l.u))}</small>`:""}`}));
    if (cols.length) sc.appendChild(calGridEl(cols)); else sc.appendChild(el(`<div>${emptyState("calendar","No technicians to show.")}</div>`));
  } else if (c.view==="week"){
    if (phone){
      const ws = weekStart(dFromKey(c.date));
      const cols = cur ? [0,1,2,3,4,5,6].map(i=>{ const d = addDays(ws, i); return {lane:cur, key:dKey(d), head:`<span>${esc(d.toLocaleDateString(undefined,{weekday:"narrow"}))} ${d.getDate()}</span>`}; }) : [];
      if (cols.length) sc.appendChild(calGridEl(cols)); else sc.appendChild(el(`<div>${emptyState("calendar","No technicians to show.")}</div>`));
    } else { sc.classList.add("wide"); sc.appendChild(calWeekEl(lanes, c)); }
  } else if (c.view==="month") sc.appendChild(calMonthEl(c, lanes, phone));
  else sc.appendChild(calListEl(c, lanes, phone));
  main.appendChild(sc); wrap.appendChild(main);
  calWire(wrap, sc);
  /* Keep the scroll position per view (the first time: from 7 AM). */
  requestAnimationFrame(()=>{ if (!sc.isConnected) return; const p = c.scroll[c.view]; if (p){ sc.scrollTop = p.y; sc.scrollLeft = p.x; } else if (c.view==="day" || (c.view==="week" && phone)) sc.scrollTop = 7*calPph(); });
  return wrap;
}
function calToolbar(c, lanes, phone){
  const views = [["day","Day"],["week","Week"],["month","Month"],["list","List"]];
  const cur = calCurLane(c, lanes);
  /* Phone: one technician at a time (all views). Desktop: a technician filter for Month and List. */
  const techSel = phone ? (lanes.length ? `<span class="caltech"><button type="button" class="btn sm flip" data-tprev aria-label="Previous technician">${icon("chev","sm")}</button><select class="in" data-tech aria-label="Technician">${lanes.map(l=>`<option value="${esc(l.u.id)}" ${cur&&cur.u.id===l.u.id?"selected":""}>${esc(l.sup?"You — supervising":l.u.name)}</option>`).join("")}</select><button type="button" class="btn sm" data-tnext aria-label="Next technician">${icon("chev","sm")}</button></span>` : "")
    : (c.view==="month" || c.view==="list") ? `<select class="in" data-tech aria-label="Technician filter"><option value="">All my technicians</option>${lanes.map(l=>`<option value="${esc(l.u.id)}" ${c.tech===l.u.id?"selected":""}>${esc(l.sup?"You — supervising":l.u.name)}</option>`).join("")}</select>` : "";
  const bar = el(`<div class="calbar">
    <h1>${isField() && !isSolo() ? "My calendar" : "Calendar"}</h1>
    <button type="button" class="btn sm" data-today>Today</button>
    <button type="button" class="btn sm flip" data-prev aria-label="Previous">${icon("chev","sm")}</button>
    <button type="button" class="btn sm" data-next aria-label="Next">${icon("chev","sm")}</button>
    <input type="date" class="in" data-date data-nodraft="1" aria-label="Go to date" value="${esc(c.date)}" min="1900-01-01" max="2199-12-31">
    <span class="caltitle" aria-live="polite">${esc(calTitle(c))}</span>
    <span class="grow"></span>
    <div class="seg" role="group" aria-label="Calendar view">${views.map(([k,l])=>`<button type="button" data-v="${k}" class="${c.view===k?"active":""}" aria-pressed="${c.view===k}">${l}</button>`).join("")}</div>
    ${techSel}
    ${calPathSel(c)}
    ${can.createJob()?`<button type="button" class="btn primary sm" data-new aria-label="New job">${icon("plus","sm")}<span class="nl"> New job</span></button>`:""}
  </div>`);
  $("[data-today]", bar).addEventListener("click", ()=>{ c.date = dKey(new Date()); delete c.scroll[c.view]; renderMain(); });
  $("[data-prev]", bar).addEventListener("click", ()=>calStep(-1));
  $("[data-next]", bar).addEventListener("click", ()=>calStep(1));
  $("[data-date]", bar).addEventListener("change", e=>{ if (dFromKey(e.target.value)){ c.date = e.target.value; renderMain(); } });
  $$("[data-v]", bar).forEach(b=>b.addEventListener("click", ()=>{ c.view = b.dataset.v; renderMain(); }));
  $("[data-tech]", bar)?.addEventListener("change", e=>{ c.tech = e.target.value; renderMain(); });
  $("[data-pathf]", bar)?.addEventListener("change", e=>{ c.path = e.target.value; renderMain(); });
  $("[data-tprev]", bar)?.addEventListener("click", ()=>calStepTech(-1));
  $("[data-tnext]", bar)?.addEventListener("click", ()=>calStepTech(1));
  $("[data-new]", bar)?.addEventListener("click", ()=>{ const d = dFromKey(c.date), t = phone ? cur?.u : null; openJobForm(null, {technicianId:isSolo()?S.userId:(t && !cur.sup ? t.id : null), scheduledAt:atMin(d, 9*60).toISOString(), durationMin:60}); });
  return bar;
}
/* R34: path filter — shown when the company has more than one path (or jobs of a path that is off / no path). */
function calPathSel(c){
  const ps = enabledPaths().slice(); S.jobs.forEach(j=>{ const p = jobPath(j); if (p && !ps.includes(p)) ps.push(p); });
  const none = S.jobs.some(j=>jobPath(j)===null);
  if (ps.length + (none?1:0) < 2 && !c.path) return "";
  return `<select class="in" data-pathf aria-label="Trade path filter"><option value="">All paths</option>${PATH_KEYS.filter(p=>ps.includes(p)).map(p=>`<option value="${p}" ${c.path===p?"selected":""}>${esc(PATHS[p].label)}</option>`).join("")}${none?`<option value="none" ${c.path==="none"?"selected":""}>No path (refrigeration)</option>`:""}</select>`;
}
function calTrayEl(){
  if (!seesUnassigned()) return null;
  const list = calUnassigned();
  const t = el(`<div class="caltray" data-tray aria-label="Unassigned jobs"><h4>Unassigned (${list.length})</h4><div class="trl"></div></div>`);
  const trl = $(".trl", t);
  if (!list.length) trl.appendChild(el(`<div class="hint" style="padding:4px">None.</div>`));
  /* P6 review: the tray item's aria-label names the project too (like the calendar box), escaped with the rest of the label. */
  list.forEach(j=>{ const v = calView(j);
    trl.appendChild(el(`<div class="ctray${CAL_PENDING.has(j.id)?" pending":""}" tabindex="0" role="button" data-id="${esc(j.id)}" ${calCanDrag(j)?"data-drag":""} aria-label="${esc(`${j.refNumber}, unassigned, ${fmtDate(v.scheduledAt)}${!j.projectId?"":", project "+projNameOf(j)}. Open to assign.`)}"><b>${esc(j.refNumber)}</b><span>${esc(fmtDate(v.scheduledAt))} · ${durOf(v)} min</span><span>${pathBadge(j)} ${esc(custView(j).name)}${projListTag(j)}${gasLicRules(j)?" · needs "+esc(needOf(j)):""}</span></div>`)); });
  return t;
}
function calEvEl(it, place){
  const j = it.j, v = it.v, t = userById(v.technicianId), cv = custView(j);
  const drag = !it.sup && calCanDrag(j);
  const hz = jobHazards(j).length, miss = supMissing(v);
  const flagWhy = [miss?g3SupIssue(v):"", hz?"open red tag":"", jobTechNoTssa(v)?ASSIGN_NO_TSSA.toLowerCase():""].filter(Boolean).join(", ");
  const st = calJobC(j), pend = CAL_PENDING.has(j.id);
  const end = endIso(v.scheduledAt, durOf(v));
  /* Projects P5 (OQ3) / P6: the project name is in the aria-label too (every role since P6), so screen readers get it; escaped below. */
  const label = `${j.refNumber}, ${pathLabel(jobPath(j))} path, ${fmtTime(v.scheduledAt)} to ${fmtTime(end)}, ${calJobLabel(j)}, ${cv.name||"no customer"}${!j.projectId?"":", project "+projNameOf(j)}, ${it.sup ? "supervised job (can't be moved), technician "+(t?.name||"not named") : (t?.name||"unassigned")}${isPaused(j)?", paused":""}${flagWhy?", "+flagWhy:""}${pend?", saving":""}`;
  const style = place ? `top:${place.top}px;height:${place.h}px;left:calc(${place.left}% + 2px);width:calc(${place.w}% - 4px);` : "";
  return el(`<div class="cev${it.sup?" sup":""}${isClosed(j)?" closed":""}${flagWhy?" flag":""}${pend?" pending":""}" data-id="${esc(j.id)}" ${drag?"data-drag":""} ${it.sup?"data-sup":""} tabindex="0" role="button" aria-label="${esc(label)}" title="${esc(label)}" style="--c:var(--${st});${style}">
    <span class="cevh"><b>${esc(j.refNumber)}${pathBadge(j)}</b>${calStDot(j)}</span><span>${esc(fmtTime(v.scheduledAt))}–${esc(fmtTime(end))}${isPaused(j)?" · Paused":""}</span><span>${esc(cv.name)}${projListTag(j)}</span>${jobTechNoTssa(v)?`<span data-technotssa style="color:var(--bad);font-weight:650">No TSSA no. — reassign</span>`:""}${it.sup?`<span>Supervising ${esc(t?.name||"")}</span>`:gasLicRules(j)&&v.supervisorId?`<span>Sup.: ${esc(firstName(userById(v.supervisorId)?.name))}</span>`:""}
    ${drag && place ? `<span class="crs" data-rs aria-hidden="true"></span>` : ""}</div>`);
}
/* Side-by-side layout for overlapping jobs in one column. */
function calLayout(items){
  const out = []; let group = [], gEnd = -1;
  const flush = ()=>{ const ends = []; group.forEach(it=>{ let k = ends.findIndex(e=>e<=it.s); if (k<0){ k = ends.length; ends.push(0); } ends[k] = it.e; it.k = k; }); group.forEach(it=>{ it.n = ends.length; out.push(it); }); group = []; gEnd = -1; };
  items.forEach(it=>{ if (group.length && it.s >= gEnd) flush(); group.push(it); gEnd = Math.max(gEnd, it.e); });
  if (group.length) flush();
  return out;
}
function calGridEl(cols){
  const pph = calPph(), today = dKey(new Date());
  const g = el(`<div class="cg" style="--cols:${cols.length};--pph:${pph}px"></div>`);
  g.appendChild(el(`<div class="cgh corner"></div>`));
  cols.forEach(col=> g.appendChild(el(`<div class="cgh${col.key===today?" today":""}">${col.head}</div>`)));
  g.appendChild(el(`<div class="cggut" aria-hidden="true">${Array.from({length:24}, (_,h)=>`<div>${h?esc(hourLabel(h)):""}</div>`).join("")}</div>`));
  cols.forEach(col=>{
    const ro = col.lane.sup;
    const cc = el(`<div class="cgcol${ro?" ro":""}${col.key===today?" today":""}" data-col data-tech="${esc(col.lane.u.id)}" data-date="${esc(col.key)}" ${ro?"":"data-drop"} aria-label="${esc((ro?"You — supervising":col.lane.u.name)+", "+dFromKey(col.key).toDateString())}"></div>`);
    const items = laneJobs(col.lane, col.key).map(it=>{ const s = minOfDay(validDate(it.v.scheduledAt)); return Object.assign(it, {s, e:Math.min(1440, s+Math.max(durOf(it.v), CAL_SNAP))}); });
    calLayout(items).forEach(it=> cc.appendChild(calEvEl(it, {top:it.s*pph/60, h:Math.max(14, (it.e-it.s)*pph/60-2), left:it.k*100/it.n, w:100/it.n})));
    if (col.key===today) cc.appendChild(el(`<div class="cgnow" style="top:${minOfDay(new Date())*pph/60}px" aria-hidden="true"></div>`));
    g.appendChild(cc);
  });
  return g;
}
function calWeekEl(lanes, c){
  const ws = weekStart(dFromKey(c.date)), today = dKey(new Date());
  const days = [0,1,2,3,4,5,6].map(i=>addDays(ws, i));
  const g = el(`<div class="cw"></div>`);
  g.appendChild(el(`<div class="cgh corner" style="left:0;z-index:5">Technician</div>`));
  days.forEach(d=> g.appendChild(el(`<div class="cgh${dKey(d)===today?" today":""}">${esc(d.toLocaleDateString(undefined,{weekday:"short", month:"short", day:"numeric"}))}</div>`)));
  lanes.forEach(l=>{
    g.appendChild(el(`<div class="cwname">${avatar(l.u,"sm")}<span>${esc(l.sup?"You — supervising":l.u.name)}</span>${!l.sup&&licOf(l.u)!=="none"?`<small class="faint">${esc(licOf(l.u))}</small>`:""}</div>`));
    days.forEach(d=>{
      const key = dKey(d);
      const cell = el(`<div class="cwcell${key===today?" today":""}${l.sup?" ro":""}" data-wcell data-tech="${esc(l.u.id)}" data-date="${key}" ${l.sup?"":"data-drop"}></div>`);
      laneJobs(l, key).forEach(it=> cell.appendChild(calEvEl(it, null)));
      g.appendChild(cell);
    });
  });
  return g;
}
function calFilterIds(c, lanes, phone){
  if (phone){ const cur = calCurLane(c, lanes); return cur ? [cur] : []; }
  const one = lanes.find(l=>l.u.id===c.tech); return one ? [one] : lanes;
}
function calMonthEl(c, lanes, phone){
  const d = dFromKey(c.date), first = new Date(d.getFullYear(), d.getMonth(), 1), start = weekStart(first), today = dKey(new Date());
  const ls = calFilterIds(c, lanes, phone), all = !phone && !lanes.some(l=>l.u.id===c.tech);
  const byDay = new Map();
  ls.forEach(l=> laneJobs(l, null).forEach(it=>{ const k = dKey(validDate(it.v.scheduledAt)); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(it); }));
  if (all) calUnassigned().forEach(j=>{ const v = calView(j), dd = validDate(v.scheduledAt); if (!dd) return; const k = dKey(dd); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push({j, v, un:true}); });
  const g = el(`<div class="cm"></div>`);
  ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].forEach(n=> g.appendChild(el(`<div class="cmh">${n}</div>`)));
  for (let i=0; i<42; i++){
    const dd = addDays(start, i), k = dKey(dd), list = (byDay.get(k)||[]).sort((a,b)=>ts(a.v.scheduledAt)-ts(b.v.scheduledAt));
    const max = phone ? 2 : 3;
    const cell = el(`<button type="button" class="cmd${dd.getMonth()!==d.getMonth()?" out":""}${k===today?" today":""}" data-day="${k}" aria-label="${esc(dd.toDateString()+", "+list.length+" job(s). Open the day.")}"><span class="dn">${dd.getDate()}</span>${list.slice(0,max).map(it=>`<span class="mch${it.sup?" sup":""}${it.un?" un":""}" data-mst="${esc(calCx(it.j) ? "canceled" : it.un ? "unassigned" : it.j.status)}" style="--c:var(--${calCx(it.j) ? "bad" : it.un ? "text-faint" : calStC(it.j.status)})" title="${esc(it.un ? (calCx(it.j) ? "Canceled · Unassigned" : "Unassigned") : calJobLabel(it.j)+(it.sup?" · supervised job":""))}">${esc(fmtTime(it.v.scheduledAt))} ${esc(it.j.refNumber)} ${pathBadge(it.j)}</span>`).join("")}${list.length>max?`<span class="more">+${list.length-max} more</span>`:""}</button>`);
    g.appendChild(cell);
  }
  return g;
}
function calListEl(c, lanes, phone){
  const d0 = dFromKey(c.date), ls = calFilterIds(c, lanes, phone), all = !phone && !lanes.some(l=>l.u.id===c.tech);
  const w = el(`<div class="cl"></div>`);
  let n = 0;
  for (let i=0; i<14; i++){
    const key = dKey(addDays(d0, i));
    const items = []; ls.forEach(l=> laneJobs(l, key).forEach(it=>items.push(it)));
    if (all) calUnassigned().forEach(j=>{ const v = calView(j), dd = validDate(v.scheduledAt); if (dd && dKey(dd)===key) items.push({j, v, un:true}); });
    if (!items.length) continue;
    n += items.length;
    w.appendChild(el(`<h3>${esc(dFromKey(key).toLocaleDateString(undefined,{weekday:"long", month:"long", day:"numeric", year:"numeric"}))}</h3>`));
    items.sort((a,b)=>ts(a.v.scheduledAt)-ts(b.v.scheduledAt)).forEach(it=>{
      const j = it.j, v = it.v, t = userById(v.technicianId);
      const r = el(`<div class="clrow"><span class="t">${esc(fmtTime(v.scheduledAt))}–${esc(fmtTime(endIso(v.scheduledAt, durOf(v))))}</span>
        <span class="x"><b>${esc(j.refNumber)}</b> ${pathBadge(j)} · ${esc(custView(j).name)}${projListTag(j)}${isClosed(j)?` <span class="pill slate">Closed</span>`:""}${supMissing(v)?` <span class="pill bad">Supervisor needed</span>`:""}<span>${it.un?`<span class="pill warn">Unassigned</span>`:esc(t?.name||"")}${it.sup?" · you supervise":""}${gasLicRules(j)?" · needs "+esc(needOf(v)):""}${v.supervisorId?" · supervisor "+esc(supText(v)):""}</span><span>${esc(custView(j).address)}</span></span>
        <button type="button" class="btn sm" data-open>Details</button>${!it.sup && calCanDrag(j)?`<button type="button" class="btn sm" data-move>Move / Reassign</button>`:""}</div>`);
      $("[data-open]", r).addEventListener("click", ()=>calJobSheet(j));
      $("[data-move]", r)?.addEventListener("click", ()=>calMoveForm(j));
      w.appendChild(r);
    });
  }
  if (!n) w.appendChild(el(`<div>${emptyState("calendar","Nothing scheduled in these 14 days.")}</div>`));
  return w;
}

/* ---- pointer drag (mouse: drag at once; touch / pen: long-press first) ---- */
function calWire(wrap, sc){
  sc.addEventListener("scroll", ()=>{ calState().scroll[calState().view] = {x:sc.scrollLeft, y:sc.scrollTop}; }, {passive:true});
  wrap.addEventListener("pointerdown", calDown);
  /* A native drag (selected text, images) would cancel the pointer drag. */
  wrap.addEventListener("dragstart", e=>{ if (e.target.closest?.(".calmain")) e.preventDefault(); });
  wrap.addEventListener("click", calClick);
  wrap.addEventListener("keydown", e=>{ if ((e.key==="Enter" || e.key===" ") && e.target.matches?.(".cev,.ctray")){ e.preventDefault(); calOpenItem(e.target); } });
  wrap.addEventListener("contextmenu", e=>{ if (e.target.closest?.(".cev,.ctray") || CAL_DRAG) e.preventDefault(); });
}
/* While a drag runs, the page must not scroll under the finger (touch-action is only switched off during the drag / on the handle). */
document.addEventListener("touchmove", e=>{ if (CAL_DRAG && e.cancelable) e.preventDefault(); }, {passive:false});
/* Esc cancels a drag in progress (nothing is changed). */
document.addEventListener("keydown", e=>{
  if (e.key!=="Escape" || !CAL_PTR) return;
  const st = CAL_PTR; calListenOff(); clearTimeout(st.timer); CAL_PTR = null;
  if (st.started){ CAL_SUPPRESS = Date.now(); calCleanup(st); toast("Drag cancelled — nothing was changed."); }
}, true);
function calMinAt(col, y){ const r = col.getBoundingClientRect(); return (y - r.top) / r.height * 1440; }
const calSnap = m=> Math.round(m/CAL_SNAP)*CAL_SNAP;
function calDown(e){
  if (CAL_PTR || CAL_DRAG || (e.pointerType==="mouse" && e.button!==0)) return;
  const t = e.target;
  const ev = t.closest(".cev"), rs = t.closest("[data-rs]"), tr = t.closest(".ctray"), col = t.closest("[data-col],[data-wcell]");
  let mode = null;
  if (ev && ev.hasAttribute("data-drag")) mode = rs ? "resize" : "move";
  else if (tr && tr.hasAttribute("data-drag")) mode = "tray";
  else if (col && !ev && col.hasAttribute("data-col") && col.hasAttribute("data-drop") && can.createJob()) mode = "create";
  else if (col || ev) mode = "none"; /* only a tap or (phone) a swipe to the next technician */
  else return;
  const src = ev || tr || null;
  const st = {mode, src, job:src ? jobById(src.dataset.id) : null, pid:e.pointerId, type:e.pointerType, x0:e.clientX, y0:e.clientY, x:e.clientX, y:e.clientY, started:false, moved:false, col0:col, wrap:e.currentTarget};
  if ((mode==="move" || mode==="resize" || mode==="tray") && !st.job) return;
  if (mode==="move" && col && col.hasAttribute("data-col")){ const r = ev.getBoundingClientRect(); st.grab = (e.clientY - r.top) / col.getBoundingClientRect().height * 1440; }
  if (mode==="create") st.m0 = Math.max(0, Math.min(1440-CAL_SNAP, Math.floor(calMinAt(col, e.clientY)/CAL_SNAP)*CAL_SNAP));
  CAL_PTR = st;
  document.addEventListener("pointermove", calPtrMove, {passive:false});
  document.addEventListener("pointerup", calPtrUp);
  document.addEventListener("pointercancel", calPtrCancel);
  if (mode==="resize"){ e.preventDefault(); calBegin(st); }
  else if (mode!=="none" && e.pointerType!=="mouse") st.timer = setTimeout(()=>calBegin(st), CAL_LONG);
}
function calListenOff(){
  document.removeEventListener("pointermove", calPtrMove, {passive:false});
  document.removeEventListener("pointerup", calPtrUp);
  document.removeEventListener("pointercancel", calPtrCancel);
}
function calPtrMove(e){
  const st = CAL_PTR; if (!st || e.pointerId!==st.pid) return;
  st.x = e.clientX; st.y = e.clientY;
  if (!st.started){
    const dist = Math.hypot(st.x-st.x0, st.y-st.y0);
    if (st.type==="mouse"){ if (dist>4 && st.mode!=="none") calBegin(st); }
    else if (dist>10){ clearTimeout(st.timer); st.timer = null; st.moved = true; }
    if (!st.started) return;
  }
  if (e.cancelable) e.preventDefault();
  calTrack(st);
}
function calPtrUp(e){
  const st = CAL_PTR; if (!st || e.pointerId!==st.pid) return;
  calListenOff(); clearTimeout(st.timer); CAL_PTR = null;
  if (st.started){ st.x = e.clientX; st.y = e.clientY; CAL_SUPPRESS = Date.now(); calDrop(st); return; }
  /* Phone: a sideways swipe on the calendar shows the next / previous technician. */
  if (st.type!=="mouse" && st.moved && calIsPhone() && !(st.src && st.src.closest(".caltray"))){
    const dx = e.clientX-st.x0, dy = e.clientY-st.y0;
    if (Math.abs(dx)>60 && Math.abs(dx)>2*Math.abs(dy)){ CAL_SUPPRESS = Date.now(); calStepTech(dx<0 ? 1 : -1); }
  }
}
function calPtrCancel(e){
  const st = CAL_PTR; if (!st || e.pointerId!==st.pid) return;
  calListenOff(); clearTimeout(st.timer); CAL_PTR = null;
  if (st.started){ calCleanup(st); toast("Drag cancelled — nothing was changed."); }
}
function calBegin(st){
  if (st.started || CAL_PTR!==st || st.mode==="none") return;
  clearTimeout(st.timer); st.timer = null;
  st.started = true; CAL_DRAG = st;
  st.wrap.classList.add("dragging");
  if (st.src) st.src.classList.add("lifted");
  if (st.type!=="mouse") try{ navigator.vibrate && navigator.vibrate(12); }catch(e){}
  st.float = el(`<div class="cfloat" role="status" aria-live="polite"></div>`); document.body.appendChild(st.float);
  calTrack(st); calAutoScroll(st);
}
function calCleanup(st){
  if (st.raf) cancelAnimationFrame(st.raf);
  st.ghost?.remove(); st.float?.remove();
  $$(".cwcell.ok,.cwcell.warn,.cwcell.bad,.caltray.drop").forEach(x=>x.classList.remove("ok","warn","bad","drop"));
  st.wrap.classList.remove("dragging"); st.src?.classList.remove("lifted");
  if (CAL_DRAG===st) CAL_DRAG = null;
}
/* Where the job would go, and the same check as on save (with what is loaded). */
function calTrack(st){
  const j = st.job, hit = document.elementFromPoint(st.x, st.y);
  $$(".cwcell.ok,.cwcell.warn,.cwcell.bad,.caltray.drop").forEach(x=>x.classList.remove("ok","warn","bad","drop"));
  let tgt = null;
  if (st.mode==="resize"){
    /* The bottom edge follows the pointer from where it was grabbed (not the pointer's absolute place). */
    const col = st.col0, v = calView(j), s = minOfDay(validDate(v.scheduledAt));
    const end = Math.max(s+CAL_SNAP, Math.min(1440, calSnap(s + durOf(v) + (st.y - st.y0) / col.getBoundingClientRect().height * 1440)));
    tgt = {col, techId:v.technicianId||null, start:v.scheduledAt, dur:end-s, s};
  } else if (st.mode==="create"){
    const col = st.col0, m = calSnap(calMinAt(col, st.y));
    const a = Math.min(st.m0, m), b = Math.max(st.m0+CAL_SNAP, m);
    const s = Math.max(0, a), e2 = Math.min(1440, Math.max(s+CAL_SNAP, b));
    tgt = {col, techId:col.dataset.tech||null, start:atMin(dFromKey(col.dataset.date), s).toISOString(), dur:e2-s, s};
  } else {
    const tray = hit && hit.closest("[data-tray]");
    const col = hit && hit.closest("[data-col][data-drop]"), cell = hit && hit.closest("[data-wcell][data-drop]");
    const v = calView(j), dur = durOf(v);
    if (tray && st.mode==="move"){ tray.classList.add("drop"); tgt = {tray:true}; }
    else if (col){
      const s = Math.max(0, Math.min(1440-CAL_SNAP, calSnap(calMinAt(col, st.y) - (st.mode==="move" ? (st.grab||0) : 0))));
      tgt = {col, techId:col.dataset.tech, start:atMin(dFromKey(col.dataset.date), s).toISOString(), dur, s};
    } else if (cell){
      const d0 = validDate(v.scheduledAt), m = d0 ? minOfDay(d0) : 9*60;
      tgt = {cell, techId:cell.dataset.tech, start:atMin(dFromKey(cell.dataset.date), m).toISOString(), dur};
    }
  }
  st.tgt = tgt;
  if (!tgt){ st.ghost?.remove(); st.check = null; calFloat(st, "", "Drop on a technician's time."); return; }
  if (tgt.tray){ st.ghost?.remove(); st.check = {blocks:[], warns:[]}; calFloat(st, "ok", "Drop here to make it unassigned."); return; }
  const chk = st.mode==="create"
    ? schedCheck({techId:tgt.techId, start:tgt.start, dur:tgt.dur, trade:defaultTrade(), need:"G3", fromTechId:null})
    : schedCheck(checkInput(calView(j), {techId:tgt.techId||null, start:tgt.start, dur:tgt.dur, fromTechId:j.technicianId||null}));
  st.check = chk;
  const kind = chk.blocks.length ? "bad" : chk.warns.length ? "warn" : "ok";
  const reason = chk.blocks[0] || chk.warns[0] || "";
  const who = tgt.techId ? userById(tgt.techId)?.name||"" : "Unassigned";
  const txt = `${fmtTime(tgt.start)}–${fmtTime(endIso(tgt.start, tgt.dur))} · ${who}`;
  if (tgt.col){
    const pph = calPph();
    if (!st.ghost) st.ghost = el(`<div class="cghost" aria-hidden="true"></div>`);
    st.ghost.className = "cghost "+kind;
    st.ghost.style.top = (tgt.s*pph/60)+"px"; st.ghost.style.height = Math.max(14, tgt.dur*pph/60-2)+"px";
    st.ghost.innerHTML = `${esc(txt)}${reason?`<small>${esc(reason)}</small>`:""}`;
    if (st.ghost.parentNode!==tgt.col) tgt.col.appendChild(st.ghost);
  } else { st.ghost?.remove(); tgt.cell.classList.add(kind); }
  calFloat(st, kind, txt+(reason?" — "+reason:""));
}
function calFloat(st, kind, text){
  const f = st.float; if (!f) return;
  f.className = "cfloat "+(kind||""); f.textContent = text;
  const x = Math.min(window.innerWidth - 250, st.x + 14), y = Math.min(window.innerHeight - 60, st.y + 16);
  f.style.left = Math.max(4, x)+"px"; f.style.top = Math.max(4, y)+"px";
}
function calAutoScroll(st){
  const step = ()=>{
    if (CAL_DRAG!==st) return;
    const sc = $("#calScroll");
    if (sc){
      const r = sc.getBoundingClientRect(), E = 40; let dy = 0, dx = 0;
      /* Only after the pointer has been well inside the calendar once — so passing the edge on the way in (e.g. from
         the Unassigned tray above it on a phone) doesn't scroll. */
      if (st.y > r.top+E && st.y < r.bottom-E && st.x > r.left && st.x < r.right) st.inside = true;
      if (!st.inside){ st.raf = requestAnimationFrame(step); return; }
      if (st.y < r.top+E && st.y > r.top-60) dy = -Math.min(18, Math.ceil((r.top+E-st.y)/3)); else if (st.y > r.bottom-E) dy = Math.min(18, Math.ceil((st.y-(r.bottom-E))/3));
      if (st.x > r.left && st.x < r.left+E) dx = -Math.min(18, Math.ceil((r.left+E-st.x)/3)); else if (st.x > r.right-E && st.x < r.right+60) dx = Math.min(18, Math.ceil((st.x-(r.right-E))/3));
      if (dx || dy){ const t0 = sc.scrollTop, l0 = sc.scrollLeft; sc.scrollTop += dy; sc.scrollLeft += dx; if (sc.scrollTop!==t0 || sc.scrollLeft!==l0) calTrack(st); }
    }
    st.raf = requestAnimationFrame(step);
  };
  st.raf = requestAnimationFrame(step);
}
function calDrop(st){
  calTrack(st);
  const tgt = st.tgt, chk = st.check, j = st.job;
  calCleanup(st);
  if (!tgt){ toast("Not moved — drop the job on a technician's time.", "bad"); return; }
  if (st.mode==="create"){ openJobForm(null, {technicianId:tgt.techId, scheduledAt:tgt.start, durationMin:tgt.dur}); return; }
  if (tgt.tray){ calMove(j, {technicianId:null}); return; }
  const target = {technicianId:tgt.techId||null, scheduledAt:tgt.start, durationMin:tgt.dur};
  if (chk && chk.blocks.length){
    /* Only the supervisor is missing (R28): open the Move / Reassign form at the new place, so it can be named there. */
    if (supOnlyBlocks(chk)){ toast(chk.blocks[0]+" Fix the supervision in the Move / Reassign form to finish this move.", "bad"); calMoveForm(j, target); return; }
    toast("Not moved — "+chk.blocks[0], "bad"); return;
  }
  calMove(j, target);
}
function calOpenItem(n){
  const j = jobById(n.dataset.id); if (j) calJobSheet(j);
}
function calClick(e){
  if (Date.now()-CAL_SUPPRESS < 450){ e.preventDefault(); e.stopPropagation(); return; }
  const t = e.target;
  const item = t.closest(".cev,.ctray"); if (item){ calOpenItem(item); return; }
  const day = t.closest("[data-day]"); if (day){ const c = calState(); c.date = day.dataset.day; c.view = "day"; renderMain(); return; }
  const col = t.closest("[data-col][data-drop]"), cell = t.closest("[data-wcell][data-drop]");
  if (col) calSlotSheet(col.dataset.tech, col.dataset.date, Math.max(0, Math.min(1440-CAL_SNAP, Math.floor(calMinAt(col, e.clientY)/CAL_SNAP)*CAL_SNAP)));
  else if (cell) calSlotSheet(cell.dataset.tech, cell.dataset.date, 9*60);
}

