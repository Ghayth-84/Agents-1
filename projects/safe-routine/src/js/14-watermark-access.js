/* ------------------------------ WATERMARK + ACCESS LOG ------------------------------
   Owner decisions (ROADMAP "Screenshots and confidentiality" → "Decisions", Dec 2026).
   Watermark: the viewer's full name + local date, faint, on every screen except a short list with no customer data, and
   always while a form / box / the search box is open (CSS: body:has(#overlays > .overlay)). Everyone except Solo. Printed too.
   It never takes taps (pointer-events:none), is hidden from screen readers (aria-hidden) and has no text in the page (the text
   is drawn by a CSS mask image set on <html>, so it is never in copy / find text and the name is never in <body>). */
const WM_OFF_TABS = ["settings","users","knowledge","feedback","launch","van","expenses"];
const WM_NAME_MAX = 40;
let WM_KEY = null; /* the last tile drawn (name + date), so the style is only changed when it changes */
const wmToday = ()=> dKey(new Date(Date.now())); /* local date YYYY-MM-DD */
const wmXml = s=> String(s).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
/* The screen drawn now: renderMain shows the home screen for a tab this role does not have. */
function wmScreenOff(){
  if (S.view.jobId || S.view.customerId || S.view.equipmentId || S.view.projectId) return false;
  const allowed = navFor(S.role).some(([k])=>k===S.view.tab);
  return allowed && WM_OFF_TABS.includes(S.view.tab);
}
function renderWm(){
  const w = document.getElementById("wm"); if (!w) return;
  const u = S.userId ? me() : null, root = document.documentElement.style;
  if (!u || S.role==="solo"){
    /* Nobody / Solo: never shown, also not with a form open (data-nobody). */
    w.setAttribute("data-off", ""); w.setAttribute("data-nobody", "");
    if (WM_KEY!==null){ root.removeProperty("--wm"); WM_KEY = null; }
    return;
  }
  w.removeAttribute("data-nobody");
  if (wmScreenOff()) w.setAttribute("data-off", ""); else w.removeAttribute("data-off");
  const name = Array.from(String(u.name||"").trim()).slice(0, WM_NAME_MAX).join(""), day = wmToday(), key = name+"|"+day;
  if (key===WM_KEY) return;
  WM_KEY = key;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='200' viewBox='0 0 320 200'><text x='160' y='100' text-anchor='middle' dominant-baseline='middle' transform='rotate(-30 160 100)' font-family='Arial, Helvetica, sans-serif' font-size='14' font-weight='600' fill='#000'>${wmXml(name)} · ${wmXml(day)}</text></svg>`;
  root.setProperty("--wm", `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
}
/* A new local day: the date on the watermark changes (checked every minute and when the app comes back to the front). */
function wmTick(){ try{ if (WM_KEY!==null && !WM_KEY.endsWith("|"+wmToday())) renderWm(); }catch(e){ console.error(e); } }
setInterval(wmTick, 60000);
document.addEventListener("visibilitychange", ()=>{ if (!document.hidden) wmTick(); });

/* Access log. Records hold ids only: never a customer / resident name, address or phone.
   Events: a customer page drawn (any role that reaches it); a job page drawn with full details (office: view "full";
   technician / G3: only inside the visit window, view "window"; the lock cards never log); every Archive / Audit / Access log
   CSV export. Once per person per customer / job per local day (fixed id with the day in it); exports: every time.
   Solo: nothing. The owner's own opens are logged. Lists, calendar, Dispatch, search, Up next, equipment and project pages
   are NOT logged (the watermark covers them).
   Who reads it: the owner only for now. The manager part (shown by default, the owner can hide it) comes with the real login
   and a Manager role — there is no Manager role yet.
   SERVER RULE (before the real server): accesslog records are create-only; "at" is set to the server time; byId must equal
   the signed-in user (auth.uid); no update, no delete by anyone in the app; reads by the owner (and the manager when shown).
   Logging from the phone is a deterrent, not proof: real logging needs the server to hand out customer details and write the
   log line itself. */
const AX_COL = "accesslog", AX_Q_KEY = "sr_accq", AX_Q_MAX = 300, AX_RETRY_MS = 30000;
const AX_NOTE = "Opening customer details is recorded (who and when).";
const AX_DONE = new Set(); /* ids already handled on this page (sent or queued): a re-render costs nothing */
let AX_RUN = false, AX_NEXT = 0;
const axDay = ()=> wmToday();
const axOn = ()=> !!S.userId && !!me() && S.role!=="solo" && !!db && mode!=="loading";
function axRec(kind, o){
  const u = me();
  return {at:now(), day:axDay(), byId:u.id, by:String(u.name||""), role:S.role, kind, view:o.view||null, customerId:o.customerId||null,
    jobId:o.jobId||null, projectId:o.projectId||null, teamId:o.teamId||null, what:o.what||null, n:Number.isFinite(o.n) ? o.n : null, v:1};
}
/* The queue on this phone (ids and times only). Every entry waits here until the server has it. */
function axQ(){
  try{ const a = JSON.parse(lsGet(AX_Q_KEY)||"[]");
    return Array.isArray(a) ? a.filter(e=> e && typeof e.id==="string" && SAFE_ID.test(e.id) && /^ax_/.test(e.id) && e.rec && typeof e.rec==="object" && typeof e.m==="string") : []; }
  catch(e){ return []; }
}
function axQSave(list){ try{ localStorage.setItem(AX_Q_KEY, JSON.stringify(list.slice(-AX_Q_MAX))); }catch(e){ console.error("access log queue", e); } }
function axQAdd(id, rec){ const q = axQ(); if (q.some(e=>e.id===id)) return; q.push({id, rec, m:mode}); axQSave(q); }
function axQDel(id){ axQSave(axQ().filter(e=>e.id!==id)); }
function axLog(kind, o, once){
  try{
    if (!axOn()) return false;
    const u = me(), target = o.customerId && kind==="customer" ? o.customerId : o.jobId;
    const id = once ? `ax_${axDay().replace(/-/g,"")}_${u.id}_${kind}_${target}` : uid("ax");
    if (!SAFE_ID.test(id) || AX_DONE.has(id)) return false;
    AX_DONE.add(id);
    axQAdd(id, axRec(kind, o));
    setTimeout(()=>axFlush(true), 0);
    return true;
  }catch(e){ console.error("access log", e); return false; }
}
/* Customer page drawn (renderCustomerDetail). */
function axCustomer(c){ if (c && c.id) axLog("customer", {customerId:c.id, view:"full"}, true); }
/* Job page drawn with full details, AFTER the scope checks (renderJob). cv = custView(j). */
function axJob(j, cv){
  if (!j || !cv) return;
  const view = cv.full ? "full" : cv.open ? "window" : null;
  if (!view) return; /* technician / G3 outside the visit window: nothing */
  const pid = j.projectId && resView(j).in ? j.projectId : null;
  axLog("job", {jobId:j.id, customerId:j.customerId||null, projectId:pid, teamId:j.teamId||null, view}, true);
}
/* A CSV export (every time): what = "archive" | "audit" | "access", n = number of rows (header not counted). */
function axExport(what, n){ axLog("export", {what, n}, false); }
/* Silent create-only write: read first (an earlier try may have arrived), then set. No toast; LAST_WRITE, NET and the network
   chip are not changed. "ok" / "fail" (stays queued). */
async function accPut(id, rec){
  const path = AX_COL+"/"+id;
  const chk = await createCheck(path);
  if (chk.state==="yes") return "ok";
  if (chk.state!=="no") return "fail";
  try{ await writeLimit(db.doc(path).set(rec)); return "ok"; }
  catch(e){ console.error("access log write failed", path, e); return "fail"; }
}
/* Sends the queue one at a time. force: also before the retry wait is over (a new entry, back online, person switch). */
async function axFlush(force){
  if (AX_RUN || !db || mode==="loading" || isOffline()) return;
  if (!force && Date.now() < AX_NEXT) return;
  AX_RUN = true;
  try{
    for (let i = 0; i < AX_Q_MAX; i++){
      const e = axQ().find(x=>x.m===mode); if (!e) break;
      const r = await accPut(e.id, e.rec);
      if (r!=="ok"){ AX_NEXT = Date.now()+AX_RETRY_MS; break; }
      axQDel(e.id); AX_NEXT = 0;
    }
  }catch(e){ console.error("access log flush", e); }
  finally{ AX_RUN = false; }
}
window.addEventListener("online", ()=>axFlush(true));
/* "Reset to example data" (preview): the example database is new, so the preview entries and the done list go. */
function axReset(){ AX_DONE.clear(); AX_ROWS = null; AX_VIEW = null; axQSave(axQ().filter(e=>e.m!=="preview")); }
/* Workers are told once: a one-time notice per person (this device), for every role that is logged (all except Solo). */
const axNoteKey = ()=> "sr_axnote_"+mode+"_"+(S.userId||"x");
function axNotice(){
  if (!S.userId || !me() || S.role==="solo" || lsGet(axNoteKey())) return;
  lsSet(axNoteKey(), "1");
  toast(AX_NOTE, "", 9000);
}
/* After every render: the watermark, the one-time notice, and the queue (only when its retry wait is over). */
function afterRender(){
  try{ renderWm(); }catch(e){ console.error("watermark", e); }
  setTimeout(()=>{ try{ axNotice(); }catch(e){ console.error(e); } axFlush(false); }, 0);
}

/* The Access log screen: owner only (navFor). Loaded when the screen is opened (not in loadAll, not in S). */
let AX_ROWS = null, AX_VIEW = null, AX_ERR = false;
const AX_KINDS = {customer:"Customer page", job:"Job page", export:"CSV export"};
const AX_WHAT = {archive:"Archive CSV", audit:"Audit log CSV", access:"Access log CSV"};
async function axLoad(view){
  if (S.role!=="owner" || !me()) return;
  try{ const snap = await db.collection(AX_COL).orderBy("at","desc").limit(1000).get();
    AX_ROWS = snap.docs.filter(d=>SAFE_ID.test(String(d.id))).map(d=>Object.assign({id:d.id}, d.data())); AX_ERR = false; }
  catch(e){ console.error("access log read failed", e); AX_ROWS = []; AX_ERR = true; }
  if (S.view===view && S.view.tab==="access" && !S.view.jobId) render();
}
/* "Who opened this customer" (owner, customer page): the screen pre-filtered to this customer. */
function openAccessFor(customerId){ S.ui.axF = {person:"", customer:customerId, kind:"", from:"", to:""}; go("access"); }
function renderAccess(){
  if (S.role!=="owner") return renderDashboard();
  const f = S.ui.axF = Object.assign({person:"", customer:"", kind:"", from:"", to:""}, S.ui.axF||{});
  if (AX_VIEW!==S.view){ AX_VIEW = S.view; AX_ROWS = null; axLoad(S.view); }
  const wrap = el(`<div><div class="pagehead"><div><h1>Access log</h1><div class="sub">Who opened which customer or job page, and every CSV export. Once per person per customer / job per day.</div></div><button class="btn" id="csv" ${AX_ROWS?"":"disabled"}>${icon("download","sm")} Export CSV</button></div>
    <div class="callout warn" style="margin-bottom:12px">${icon("lock","sm")}<div>In this prototype the access log is written by the phone. The real app must write it on the server (create-only, server time) so it can't be changed or skipped. Logging from the phone is a deterrent, not proof.</div></div>
    <div id="f"></div><div class="hint" id="cnt" style="margin:2px 4px 8px"></div><div id="t"></div></div>`);
  if (!AX_ROWS){ $("#t", wrap).appendChild(el(`<div class="card">${emptyState("history","Loading the access log…")}</div>`)); return wrap; }
  const rows = AX_ROWS.slice();
  const ppl = [...new Set(rows.map(r=>r.byId).filter(Boolean))].map(id=>({id, n:userById(id)?.name || rows.find(r=>r.byId===id)?.by || id})).sort((a,b)=>String(a.n).localeCompare(String(b.n)));
  const cus = [...new Set(rows.map(r=>r.customerId).concat(f.customer ? [f.customer] : []).filter(Boolean))].map(id=>({id, n:customerById(id)?.name || id})).sort((a,b)=>String(a.n).localeCompare(String(b.n)));
  const opt = (list, cur, all)=> `<option value="">${esc(all)}</option>`+list.map(x=>`<option value="${esc(x.id)}" ${cur===x.id?"selected":""}>${esc(x.n)}</option>`).join("");
  $("#f", wrap).appendChild(el(`<div class="grid g3" style="align-items:end;margin-bottom:10px">
    <div class="field"><label for="axP">Person</label><select id="axP">${opt(ppl, f.person, "Everyone")}</select></div>
    <div class="field"><label for="axC">Customer</label><select id="axC">${opt(cus, f.customer, "All customers")}</select></div>
    <div class="field"><label for="axK">Kind</label><select id="axK">${opt(Object.entries(AX_KINDS).map(([id,n])=>({id, n})), f.kind, "All kinds")}</select></div>
    <div class="field"><label for="axFrom">From</label><input type="date" id="axFrom" data-nodraft="1" value="${esc(f.from)}"></div>
    <div class="field"><label for="axTo">To</label><input type="date" id="axTo" data-nodraft="1" value="${esc(f.to)}"></div>
    <div><button class="btn ghost sm" id="axClr" type="button">Clear filters</button></div></div>`));
  if (AX_ERR) $("#f", wrap).appendChild(el(`<div class="callout bad" style="margin-bottom:10px">${icon("alert","sm")}<div>Couldn't load the access log. Check the connection and open this screen again.</div></div>`));
  const whatOf = r=>{
    if (r.kind==="export") return `Export: ${AX_WHAT[r.what]||String(r.what||"CSV")}${Number.isFinite(r.n) ? ` (${r.n} rows)` : ""}`;
    const j = r.jobId ? jobById(r.jobId) : null, c = r.customerId ? customerById(r.customerId) : null;
    if (r.kind==="job") return `${j ? j.refNumber : "Job "+(r.jobId||"?")}${c ? " · "+c.name : ""}`;
    return c ? String(c.name||"") : "Customer "+(r.customerId||"?");
  };
  const projOf = r=> r.projectId ? (projectById(r.projectId)?.name || r.projectId) : "";
  let list = [];
  const draw = ()=>{
    list = rows.filter(r=> (!f.person || r.byId===f.person) && (!f.customer || r.customerId===f.customer) && (!f.kind || r.kind===f.kind)
      && (!f.from || String(r.day||"") >= f.from) && (!f.to || String(r.day||"") <= f.to))
      .sort((a,b)=> tsSort(b.at)-tsSort(a.at));
    $("#cnt", wrap).textContent = `${list.length} line(s)`;
    const t = $("#t", wrap); t.innerHTML = "";
    t.appendChild(list.length ? el(`<div class="card pad0"><div class="tablewrap"><table><thead><tr><th>Time</th><th>Person</th><th>What</th><th>View</th><th>Project</th></tr></thead><tbody>${list.map(r=>`<tr data-axrow="${esc(r.id)}"><td style="white-space:nowrap">${esc(fmtDate(r.at))}</td><td>${esc(r.by||userById(r.byId)?.name||"")} <span class="faint">(${esc(ROLE_LABELS[r.role]||r.role||"")})</span></td><td>${esc(whatOf(r))}</td><td>${esc(r.view||"")}</td><td>${esc(projOf(r))}</td></tr>`).join("")}</tbody></table></div></div>`)
      : el(`<div class="card">${emptyState("file", rows.length ? "No lines match these filters." : "Nothing logged yet.")}</div>`));
  };
  [["#axP","person"],["#axC","customer"],["#axK","kind"],["#axFrom","from"],["#axTo","to"]].forEach(([sel,k])=>{ const n = $(sel, wrap); n.addEventListener("change", ()=>{ f[k] = n.value; draw(); }); });
  $("#axClr", wrap).addEventListener("click", ()=>{ S.ui.axF = {person:"", customer:"", kind:"", from:"", to:""}; render(); });
  $("#csv", wrap).addEventListener("click", async ()=>{
    const out = [["Time","Day","Person","Role","Kind","What","View","Project"]].concat(list.map(r=>[r.at, r.day||"", r.by||"", ROLE_LABELS[r.role]||r.role||"", AX_KINDS[r.kind]||r.kind||"", whatOf(r), r.view||"", projOf(r)]));
    if (await downloadFile(`saferoutine-access-log-${wmToday()}.csv`, toCSV(out))) axExport("access", list.length);
  });
  draw(); return wrap;
}
