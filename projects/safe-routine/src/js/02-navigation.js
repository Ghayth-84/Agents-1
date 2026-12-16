/* ------------------------------ NAVIGATION ------------------------------ */
function navFor(role){
  const N = {
    owner:[["dashboard","Home","home"],["schedule","Dispatch","board"],["review","Review","checkcircle"],["redtags","Red tags","tag"],["calendar","Calendar","calendar"],["paused","Paused","clock"],["projects","Projects","clipboard"],["customers","Customers","contact"],["equipment","Equipment","box"],["archive","Archive","archive"],["reports","Reports","chart"],["users","Team","users"],["settings","Settings","settings"],["audit","Audit log","file"],["launch","Launch readiness","flag"],["van","Van stock","box"],["knowledge","Knowledge","book"],["feedback","Feedback","message"],["access","Access log","eye"]],
    dispatcher:[["dashboard","Home","home"],["schedule","Dispatch","board"],["customers","Customers","contact"],["equipment","Equipment","box"],["calendar","Calendar","calendar"],["paused","Paused","clock"],["projects","Projects","clipboard"],["archive","Archive","archive"],["van","Van stock","box"],["knowledge","Knowledge","book"],["feedback","Feedback","message"]],
    supervisor:[["dashboard","Home","home"],["review","Review","checkcircle"],["help","Help requests","lifebuoy"],["schedule","Dispatch","board"],["redtags","Red tags","tag"],["calendar","Calendar","calendar"],["paused","Paused","clock"],["projects","Projects","clipboard"],["customers","Customers","contact"],["equipment","Equipment","box"],["archive","Archive","archive"],["reports","Reports","chart"],["van","Van stock","box"],["knowledge","Knowledge","book"],["feedback","Feedback","message"]],
    solo:[["dashboard","Home","home"],["jobs","My jobs","list"],["customers","Customers","contact"],["redtags","Red tags","tag"],["calendar","Calendar","calendar"],["projects","Projects","clipboard"],["van","Van stock","box"],["equipment","Equipment","box"],["expenses","Expenses","receipt"],["archive","My archive","archive"],["knowledge","Knowledge","book"],["feedback","Feedback","message"]],
    technician:[["dashboard","Today","home"],["jobs","My jobs","list"],["van","Van stock","box"],["archive","My archive","archive"],["calendar","My calendar","calendar"],["redtags","Red tags","tag"],["equipment","Equipment","box"],["knowledge","Knowledge","book"],["feedback","Feedback","message"]],
    accountant:[["dashboard","Home","home"],["expenses","Expenses","receipt"],["archive","Archive","archive"],["reports","Reports","chart"],["projects","Projects","clipboard"],["knowledge","Knowledge","book"],["feedback","Feedback","message"]],
  }[role] || [];
  return N;
}
/* A bad record must never break the menu: on any error the count is shown as "!" (needs attention). */
function navCount(key){ try{ return navCount0(key); }catch(e){ console.error("navCount", key, e); return "!"; } }
function navCount0(key){
  if (key==="review") return visibleJobs().filter(j=>j.status==="completion_review").length;
  if (key==="help") return visibleJobs().reduce((n,j)=> n+sub(j.id).help.filter(h=>h.status!=="resolved").length, 0);
  if (key==="expenses") return allExpenses().filter(x=>(x.item.status||"pending")==="pending").length;
  if (key==="schedule") return visibleJobs().filter(j=>!isClosed(j) && !j.technicianId).length;
  if (key==="paused") return visibleJobs().filter(isPaused).length;
  if (key==="feedback" && S.role==="owner") return S.feedback.filter(f=>(f.status||"New")==="New").length;
  if (key==="dashboard" && isField()) return visibleJobs().filter(j=>!isClosed(j)).reduce((n,j)=>n+jobUnseen(j.id),0);
  if (key==="dashboard" && ["owner","supervisor"].includes(S.role)) return S.hazards.filter(noticeOverdue).length;
  if (key==="redtags") return rtList("attention").length;
  if (key==="van") return isField() ? vanNeeds(S.userId).length : fieldUsers().reduce((n,u)=>n+vanNeeds(u.id).length, 0);
  return 0;
}
/* "Viewing as" picks a specific person. The role always comes from that person's record. */
const pickableUsers = ()=> activeUsers().filter(u=>ROLE_LABELS[u.role]).sort((a,b)=>String(a.name||"").localeCompare(String(b.name||"")));
/* compact: "Name · G2" (the role is the group heading) — fits the narrow side bar. Full: "Name — Role · G2". */
/* Technician pickers: someone without G3+ is listed but marked (assigning is blocked, R29). */
const techOptLabel = u=> userLabel(u)+(fieldLicOk(u) ? (tssaOk(u) ? "" : " — no TSSA number (no gas jobs, R39)") : " — no gas licence (no gas jobs)");
function userLabel(u, compact){
  const lic = licOf(u), tail = lic!=="none" ? " · "+lic : "";
  return compact ? (u.name||"(no name)")+tail : `${u.name||"(no name)"} — ${ROLE_LABELS[u.role]||u.role}${tail}`;
}
function userOptions(compact){
  const list = pickableUsers();
  if (!list.length) return `<option value="">No active team members</option>`;
  return (S.userId && list.some(u=>u.id===S.userId) ? "" : `<option value="" selected disabled>Choose a person…</option>`)
    + Object.keys(ROLE_LABELS).map(r=>{ const g = list.filter(u=>u.role===r); return g.length ? `<optgroup label="${esc(ROLE_LABELS[r])}">${g.map(u=>`<option value="${esc(u.id)}" ${S.userId===u.id?"selected":""}>${esc(userLabel(u, compact))}</option>`).join("")}</optgroup>` : ""; }).join("");
}
function setUser(userId, silent){
  const u = pickableUsers().find(x=>x.id===userId);
  if (!u) return false;
  draftFlushAll(); /* typing waiting for its 400 ms pause is kept for the person who typed it, before the switch */
  /* Round 1m W1: pending timeline entries are kept over a person switch — each carries its own actor (who caused it). */
  S.userId = u.id; S.role = u.role; S.roleChangedPending = null;
  lsSet("sr_user", u.id); lsSet("sr_role", u.role);
  S.view = {tab:"dashboard", jobId:null, jobTab:"overview", equipmentId:null, customerId:null};
  render();
  setTimeout(()=>axFlush(true), 0); /* access log: entries waiting on this phone */
  /* Offline round 1: this person's saved drafts (for the "unsaved entries" warning before leaving the page). */
  draftsRefresh();
  /* Round 2d W2: this person's pinned notices (not awaited). Round 2e W2: by-id reads always; the where() query only when the
     last one is 5 minutes old (load=false). The old `mode!=="loading"` guard is gone: setUser only runs once the database is
     set (mode is never "loading" here), so it never blocked anything. */
  noticePinStart(false);
  if (!silent) toast(`Now viewing as ${u.name} (${ROLE_LABELS[u.role]}).`);
  return true;
}
/* Never switch silently to a different person: if the saved person is turned off or missing (or, with real data, no one
   was saved on this device), show the person picker with a message. Preview with example data may start as a technician. */
/* pickMsg: the current account was just found turned off or deleted — always show the picker with this message. */
function restoreUser(pickMsg){
  const list = pickableUsers(), saved = lsGet("sr_user");
  S.ui.pickMsg = "";
  const u = pickMsg ? null : saved ? list.find(x=>x.id===saved)
    : mode==="preview" ? (list.find(x=>x.role===lsGet("sr_role")) || list.find(x=>x.role==="technician") || list[0]) : null;
  if (u && setUser(u.id, true)) return;
  if (list.length) S.ui.pickMsg = pickMsg || (saved && mode!=="preview" ? OFF_PICK_MSG : "Pick who is using this device.");
  draftFlushAll(); S.userId = null; S.role = "technician"; render();
}
/* A3 hook: more for the red tag page's "Choose who you are" box (box = that box). Nothing here; the server build adds a
   Sign out button there for a person whose account was turned off. */
function whoPickerExtra(box){}
/* Shown instead of the page while no person is chosen. */
function pickPersonCard(){
  const c = el(`<div class="card"><div class="card-h"><h3>Who is using this device?</h3></div>
    <div class="callout warn" style="margin-bottom:12px">${icon("user","sm")}<div>${esc(S.ui.pickMsg||"Pick who is using this device.")}</div></div>
    <div class="field"><label for="pickSel">Person</label><select id="pickSel">${userOptions(false)}</select></div></div>`);
  $("#pickSel", c).addEventListener("change", e=>setUser(e.target.value));
  return c;
}
/* The document never scrolls (full-screen frame); a new screen starts at the top of the #main scroller. */
function scrollMainTop(){ if (RENDER_HELD){ SCROLL_WANTED = true; return; } const m = $("#main"); if (m) m.scrollTop = 0; }
/* The Access log from the menu starts with no filter (review S6); "Who opened this customer" sets its filter after go. */
function go(tab){ if (tab==="access") S.ui.axF = null; S.view = {tab, jobId:null, jobTab:"overview", equipmentId:null, customerId:null}; closeOverlay(); render(); scrollMainTop(); }
function openJob(id, tab){
  const j = jobById(id); if (!j) return;
  S.view.jobId = id; S.view.jobTab = tab||"overview"; closeOverlay(); render(); scrollMainTop();
  /* Also re-read red tags, so "left safe" and the safety items are shown against the latest tags,
     and the current user, so "Report unsafe condition" matches the latest licence (e.g. restored on another device). */
  Promise.all([loadJobSub(id), freshHazards({quiet:true, noRender:true}), freshMe(null, {quiet:true, noRender:true})]).then(()=>{
    if (S.view.jobId!==id) return;
    /* Don't wipe what the user has started typing: skip the main re-render while a field has unsaved text. */
    if (hasDraft($("#main"))){ renderSide(); renderTabbar(); showRefreshHint(); return; }
    /* The whole page is now drawn for the current role, so a role change read quietly here has been shown: don't refuse the next action. */
    render();
    /* Only when no form or box is open: an open form was drawn for the old role, so the next action must still be refused. */
    if (!$("#overlays").children.length) S.roleChangedPending = null;
  });
}
function showRefreshHint(){
  const m = $("#main"); if (!m || $("#newDataHint", m)) return;
  const h = el(`<div class="callout" id="newDataHint" style="margin-bottom:12px;align-items:center">${icon("history","sm")}<div style="flex:1">New data loaded.</div><button class="btn sm" type="button">Refresh</button></div>`);
  $("button", h).addEventListener("click", ()=>render());
  m.prepend(h);
}
function hasDraft(root){
  /* Items waiting in an Add bar, or a recording / Speak-to-write running, count as unsaved work too. */
  if (root && $$(".addbar[data-pending],.addbar[data-rec]", root).length) return true;
  return !!root && $$("input,textarea", root).some(f=>{
    if (f.disabled || f.type==="file" || f.type==="hidden" || f.dataset.nodraft) return false;
    if (f.type==="checkbox" || f.type==="radio") return f.checked!==f.defaultChecked;
    return f.value!==f.defaultValue;
  });
}
function openEquipment(id){ S.view = {tab:"equipment", jobId:null, jobTab:"overview", equipmentId:id, customerId:null}; closeOverlay(); render(); scrollMainTop(); }
function openCustomer(id){ S.view = {tab:"customers", jobId:null, jobTab:"overview", equipmentId:null, customerId:id}; closeOverlay(); render(); scrollMainTop(); }

/* ------------------------------ RENDER ------------------------------ */
function applyTheme(){
  const t = THEMES[S.config.activeTheme] || THEMES.hvac;
  const r = document.documentElement.style;
  r.setProperty("--primary", t.primary); r.setProperty("--accent", t.accent);
  const pref = lsGet("sr_display") || S.config.theme || "system";
  document.documentElement.setAttribute("data-theme", pref==="dark"?"dark":pref==="light"?"light":"");
}
/* withTransition holds drawing while a navigation function runs (S.view and closing forms happen at once); the
   drawing itself is done inside the screen animation. */
let RENDER_HELD = 0, RENDER_WANTED = false, SCROLL_WANTED = false;
function render(){
  if (RENDER_HELD){ RENDER_WANTED = true; return; }
  applyTheme(); renderSide(); renderTop(); renderBanner(); renderTabbar(); renderMain(); try{ pendLogNoteUpd(); pendWarnBanner(); }catch(e){ console.error(e); }
  afterRender(); /* watermark, one-time access-log notice, access-log queue (14-watermark-access.js) */
}
/* Same protection as renderMain: an error in one record shows a short message instead of stopping the app. */
function safeDraw(sel, fn, what){
  try{ fn(); }
  catch(e){ console.error(e); const n = $(sel); if (n) n.innerHTML = `<div class="hint" style="padding:8px">Something went wrong showing ${esc(what)}. ${esc(e.message)}</div>`; }
}
function renderSide(){ safeDraw("#side", drawSide, "the menu"); }
function renderTop(){ safeDraw("#top", drawTop, "the top bar"); try{ renderLive(); }catch(e){ console.error(e); }
  try{ renderImmBanner(); safetyAlertTick(); }catch(e){ console.error(e); } }
function renderTabbar(){ safeDraw("#tabbar", drawTabbar, "the menu"); }
function pageTitle(){
  if (S.view.jobId){ const j = jobById(S.view.jobId); return j ? j.refNumber : "Job"; }
  if (S.view.tab==="projects" && S.view.projectId){ const p = projectById(S.view.projectId); if (p && projVisible(p)) return p.name||"Project"; }
  const item = navFor(S.role).find(([k])=>k===S.view.tab);
  return item ? item[1] : "SafeRoutine";
}
function drawSide(){
  const side = $("#side"); const u = me();
  side.innerHTML = `
    <div class="brand">${brandMark(36)}<div><div class="name">Safe<b>Routine</b> <span class="betatag">Beta</span></div><div class="co">${esc(S.config.companyName||"")}</div></div></div>
    <div class="navlist" role="list"></div>
    <div class="rolecard">
      <label for="roleSel">Viewing as (prototype)</label>
      <select id="roleSel" title="${esc(u?userLabel(u):"")}">${userOptions(true)}</select>
      <div class="who">${avatar(u)}<div style="min-width:0"><div class="nm">${esc(u?.name||"No person chosen")}</div><div class="rl">${esc(ROLE_LABELS[S.role])}${u&&licOf(u)!=="none"?" · "+esc(licOf(u))+" gas licence":""}</div></div></div>
    </div>`;
  const list = $(".navlist", side);
  navFor(S.role).forEach(([k,label,ic])=>{
    const n = navCount(k);
    const b = el(`<button class="${S.view.tab===k && !S.view.jobId?"active":""}">${icon(ic)}<span>${esc(label)}</span>${n?`<span class="count">${n}</span>`:""}</button>`);
    b.addEventListener("click", ()=>go(k)); list.appendChild(b);
  });
  $("#roleSel", side).addEventListener("change", e=>setUser(e.target.value));
}
function isDark(){
  const pref = lsGet("sr_display") || S.config.theme || "system";
  return pref==="dark" || (pref==="system" && !!window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
}
function drawTop(){
  const top = $("#top"); const unread = unreadCount();
  /* D11: the bell shows the safety style while a level-1 (or else level-2) notice is unread. */
  /* Round 2c (D13): the person's own level-2 notices don't light / pulse the bell (they are still counted). */
  const unr = myNotifs().filter(n=>!isRead(n)), bellLv = unr.some(n=>noticeLevel(n)==="immediate") ? "immediate" : unr.some(n=>noticeLevel(n)==="safety" && !noticeMine(n)) ? "safety" : "";
  const dark = isDark();
  top.innerHTML = `
    ${S.view.jobId||S.view.equipmentId||S.view.customerId||S.view.projectId ? `<button class="iconbtn" id="topBack" aria-label="Back">${icon("back")}</button>` : ""}
    <div class="crumb">${esc(pageTitle())}</div>
    ${netChipHtml()}
    <div class="spacer"></div>
    <button class="searchbtn" id="openSearch" aria-label="Search">${icon("search","sm")}<span>Search jobs, customers, equipment</span><kbd>Ctrl K</kbd></button>
    <button class="iconbtn" id="modeBtn" aria-label="Toggle light or dark">${icon(dark?"sun":"moon")}</button>
    <button class="iconbtn ${bellLv==="immediate"?"bell-imm":bellLv==="safety"?"bell-safe":""}" id="bellBtn" aria-label="Notifications${bellLv==="immediate"?" — IMMEDIATE HAZARD unread":bellLv==="safety"?" — safety notice unread":""}">${icon("bell")}${unread?`<span class="dot">${unread}</span>`:""}</button>`;
  $("#openSearch").addEventListener("click", openPalette);
  $("#bellBtn").addEventListener("click", openNotifications);
  /* Only switch the theme attribute — no re-render, so anything typed on the page stays. */
  $("#modeBtn").addEventListener("click", ()=>{ const d = isDark(); lsSet("sr_display", d?"light":"dark"); applyTheme(); $("#modeBtn").innerHTML = icon(d?"moon":"sun"); });
  $("#topBack")?.addEventListener("click", goBack);
  homeNoteTile(unread);
}
/* Round 2d: the home "Notifications" tile shows the same count as the bell. Every bell redraw (poll, pinned read, markRead)
   updates the tile's badge IN PLACE — the main view is not redrawn, so typing, scroll and focus are kept. */
function homeNoteTile(n){
  const t = document.querySelector('#main .hometiles .tile[data-go="notifications"]'); if (!t) return;
  let c = t.querySelector(".count");
  if (!n){ if (c) c.remove(); return; }
  if (!c){ c = document.createElement("span"); c.className = "count"; t.appendChild(c); }
  if (c.textContent!==String(n)) c.textContent = String(n);
}
function goBack(){
  if (S.view.jobId){ S.view.jobId = null; }
  else if (S.view.equipmentId){ S.view.equipmentId = null; }
  else if (S.view.customerId){ S.view.customerId = null; }
  else if (S.view.projectId){ S.view.projectId = null; }
  render(); scrollMainTop();
}
/* Keeps the CSS sizes in step with the real layout: --banner-h (room above the first-start setup screen). */
function syncTopH(){
  const b = $("#banner"), root = document.documentElement.style;
  if (b) root.setProperty("--banner-h", (b.hidden ? 0 : b.offsetHeight + (parseFloat(getComputedStyle(b).marginTop)||0))+"px");
  /* Phone: the tab bar height (0 on desktop) and the job action bar height place the fixed action bar and the toasts. */
  const tb = $("#tabbar"), sb = $("#main .mobile-sticky");
  if (tb) root.setProperty("--tabbar-h", tb.offsetHeight+"px");
  root.setProperty("--sticky-h", (sb ? sb.offsetHeight : 0)+"px");
}
if (window.ResizeObserver){ const ro = new ResizeObserver(syncTopH); ro.observe(document.getElementById("top")); ro.observe(document.getElementById("banner")); ro.observe(document.getElementById("tabbar")); }
window.addEventListener("resize", syncTopH);
/* Phone on-screen keyboard. Where the browser doesn't shrink the page for the keyboard (e.g. iPhone Safari),
   --kb is the height it covers and --vvt how far the visible part is scrolled; the CSS keeps the full-screen form and the
   job action bar above it. Pinch-zoom is not a keyboard (scale > 1). */
if (window.visualViewport){
  const vv = window.visualViewport;
  const setKb = ()=>{
    let kb = Math.round(window.innerHeight - vv.height - vv.offsetTop);
    if (vv.scale > 1.05 || kb < 80) kb = 0;
    const root = document.documentElement.style;
    root.setProperty("--kb", kb+"px"); root.setProperty("--vvt", (kb ? Math.max(0, Math.round(vv.offsetTop)) : 0)+"px");
  };
  vv.addEventListener("resize", setKb); vv.addEventListener("scroll", setKb); setKb();
}
/* Phone: a field that gets focus in the page or in a full-screen form is scrolled to the middle once the keyboard is up. */
document.addEventListener("focusin", e=>{
  const t = e.target;
  if (!t.matches?.("input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea,select")) return;
  if (!window.matchMedia("(max-width:860px) and (pointer:coarse)").matches || !t.closest("#main, .overlay:not(.sheet) > .modal:not(.dialog)")) return;
  setTimeout(()=>{ if (document.activeElement===t) t.scrollIntoView({block:"center"}); }, 350);
});
function renderBanner(){
  const b = $("#banner"); const rows = [];
  /* .long on wider screens, .short on phones (the banner stays on screen, so it must stay small there). */
  if (!RULES_APPROVED) rows.push(`${icon("alert","sm")}<span class="long"><b>${esc(RULES_WARNING)}</b> ${esc(loginWarning().long)}</span><span class="short"><b>Safety rules not approved (TSSA) — not for real work.</b> ${esc(loginWarning().short)}</span>`);
  if (mode==="preview" && PREVIEW_FALLBACK){ const nd = rtDrafts(()=>true, true).filter(d=>d.mode!=="preview").length;
    rows.push(`${icon("alert","sm")}<span class="long"><b>Couldn't reach the server — showing example data.</b> Nothing you do here is saved. Reload to try again.${nd?` ${nd} red tag(s) saved on this phone are kept and can be sent when the server is reachable again.`:""}</span><span class="short"><b>Couldn't reach the server — showing example data.</b></span>`); }
  else if (mode==="preview") rows.push(`${icon("eye","sm")}<span class="long"><b>Preview mode.</b> Shared storage isn't reachable here, so example data is shown and changes last only until you reload.</span><span class="short"><b>Preview:</b> example data, lost on reload.</span>`);
  else if (S.loadErrors.length) rows.push(`${icon("alert","sm")}<span class="long"><b>Some data couldn't be loaded</b> (${esc(S.loadErrors.join(", "))}). What you see may be incomplete — reload to try again before relying on it.</span><span class="short"><b>Some data didn't load</b> — reload before relying on it.</span>`);
  /* R39: a person with a gas licence and no TSSA certificate number (self: where to add it; office: who is missing it).
     Review R39 W1 / S-f: a short line on phones; the office list names at most 3 people ("and N more"); the owner sees
     everyone, a supervisor / dispatcher only people in the teams they manage (techInScope). */
  const meU = S.userId ? me() : null, own = S.role==="owner", go1 = own ? ` <button type="button" class="btn sm" data-tssago>Open Team</button>` : "";
  if (meU && !tssaOk(meU)) rows.push(`${icon("alert","sm")}<span data-tssaban="self"><span class="long"><b>Add your TSSA certificate number.</b> ${own ? "Team → your card → TSSA certificate number." : "Ask the owner to add it under Team."} Until then: no gas jobs${licOf(meU)==="G3" ? "" : " and no gas safety records"} (R39).</span><span class="short"><b>Add your TSSA number</b> — no gas jobs until then.</span>${go1}</span>`);
  const miss = meU && OFFICE_ROLES.includes(S.role) ? activeUsers().filter(x=>x.id!==meU.id && !tssaOk(x) && (own || techInScope(x.id))) : [];
  if (miss.length){ const names = miss.slice(0, 3).map(x=>x.name).join(", ")+(miss.length>3 ? ` and ${miss.length-3} more` : "");
    rows.push(`${icon("alert","sm")}<span data-tssaban="office"><span class="long"><b>TSSA certificate number missing:</b> ${esc(names)} — no gas jobs or gas safety records until it is added${own ? " under Team" : " (the owner adds it under Team)"} (R39).</span><span class="short"><b>TSSA number missing: ${miss.length} ${miss.length===1?"person":"people"}</b></span>${meU && !tssaOk(meU) ? "" : go1}</span>`); }
  b.hidden = !rows.length;
  b.innerHTML = rows.map(r=>`<div class="bl">${r}</div>`).join("");
  $$("[data-tssago]", b).forEach(x=>x.addEventListener("click", ()=>go("users")));
  syncTopH();
}
function drawTabbar(){
  const bar = $("#tabbar"); bar.innerHTML = "";
  const items = navFor(S.role); const main = items.slice(0,4);
  main.forEach(([k,label,ic])=>{
    const n = navCount(k);
    const b = el(`<button class="${S.view.tab===k && !S.view.jobId?"active":""}">${icon(ic)}<span>${esc(label)}</span>${n?`<span class="count">${n}</span>`:""}</button>`);
    b.addEventListener("click", ()=>go(k)); bar.appendChild(b);
  });
  const more = el(`<button>${icon("more")}<span>More</span></button>`);
  more.addEventListener("click", ()=>openMoreSheet(items.slice(4)));
  bar.appendChild(more);
}
function openMoreSheet(rest){
  const body = el(`<div><div class="mh"><h3>More</h3><button class="btn ghost sm" data-close>${icon("x")}</button></div>
    <div class="stack tight" id="moreList"></div>
    <hr class="sep">
    <div class="field"><label>Viewing as (prototype)</label><select id="roleSel2">${userOptions(false)}</select></div>
  </div>`);
  const list = $("#moreList", body);
  if (!rest.length) list.appendChild(el(`<div class="hint">Everything for this role is in the bar below.</div>`));
  rest.forEach(([k,label,ic])=>{ const n = navCount(k); const b = el(`<button class="btn block" style="justify-content:flex-start">${icon(ic)} ${esc(label)}${n?`<span class="count">${n}</span>`:""}</button>`); b.addEventListener("click", ()=>go(k)); list.appendChild(b); });
  $("#roleSel2", body).addEventListener("change", e=>{ closeOverlay(); setUser(e.target.value); });
  /* Sounds for messages and approvals: a setting on this device only. */
  const snd = el(`<label class="check" style="margin-top:12px;align-items:center"><input type="checkbox" ${lsGet("sr_sound")!=="off"?"checked":""}><span style="flex:1">Sounds for messages and approvals</span><button type="button" class="btn sm">Test</button></label>`);
  $("input", snd).addEventListener("change", e=>lsSet("sr_sound", e.target.checked?"on":"off"));
  $("button", snd).addEventListener("click", ev=>{ ev.preventDefault(); playChime("message"); });
  body.appendChild(snd);
  body.appendChild(safetySoundToggle()); /* D11 */
  if (mode==="preview" && !PREVIEW_FALLBACK){
    const rb = el(`<button type="button" class="btn danger block" id="rsb2" style="margin-top:12px">Reset to example data (preview only)</button>`);
    rb.addEventListener("click", withBusy(rb, ()=>resetExampleData(), {noUser:true}));
    body.appendChild(rb);
  }
  showModal(body, {sheet:true});
}
function renderMain(){
  CUST_OPEN_C = null; /* privacy P2: open-window jobs are recomputed once per screen */
  const main = $("#main"); main.innerHTML = "";
  /* The home tiles' size watcher stops when the main view is replaced (renderHome starts it again for a new home view). */
  if (HOME_RO) HOME_RO.disconnect();
  /* Safety net: a recording in the page just removed must not keep the microphone on. */
  sweepRecorders(false);
  let node;
  try{
    if (!me() && pickableUsers().length) node = pickPersonCard();
    else if (!me() && S.users.length) node = el(`<div class="card">${emptyState("user","No active team members — ask the owner to turn an account back on.")}</div>`);
    else if (S.view.jobId) node = renderJob(S.view.jobId);
    else {
      const map = { dashboard:renderDashboard, schedule:renderDispatch, review:renderReview, help:renderHelp, customers:renderCustomers,
        equipment:renderEquipment, archive:renderArchive, reports:renderReports, users:renderTeam, settings:renderSettings,
        audit:renderAudit, launch:renderLaunch, jobs:renderJobsList, paused:renderPaused, redtags:renderRedTags, knowledge:renderKnowledge, van:renderVan, feedback:renderFeedback, expenses:renderExpenses, calendar:renderCalendar, projects:renderProjects, access:renderAccess };
      const allowed = navFor(S.role).some(([k])=>k===S.view.tab);
      node = (allowed && map[S.view.tab] ? map[S.view.tab] : renderDashboard)();
    }
  }catch(e){
    console.error(e); node = el(`<div class="card">${emptyState("alert","Something went wrong showing this screen.")}<div class="hint" style="text-align:center">${esc(e.message)}</div></div>`);
  }
  main.appendChild(node);
  syncTopH();
}

/* ------------------------------ OVERLAYS ------------------------------ */
function showModal(node, opts){
  opts = opts||{};
  const ov = el(`<div class="overlay ${opts.sheet?"sheet":""}" role="dialog" aria-modal="true"></div>`);
  const box = el(`<div class="modal ${opts.wide?"wide":""}"></div>`);
  box.appendChild(node); ov.appendChild(box);
  /* Track real user edits so Esc / backdrop click can ask before throwing them away. */
  let dirty = false; const mark = e=>{ if (e.isTrusted) dirty = true; };
  node.addEventListener("input", mark); node.addEventListener("change", mark);
  node.addEventListener("pointerdown", e=>{ if (e.isTrusted && e.target.tagName==="CANVAS") dirty = true; });
  ov._isDirty = ()=> dirty;
  ov.addEventListener("click", e=>{ if (e.target===ov) requestClose(); });
  $$("[data-close]", node).forEach(b=>b.addEventListener("click", closeOverlay));
  clearOverlays(); $("#overlays").appendChild(ov);
  setTimeout(()=>{ const f = node.querySelector("input:not([type=checkbox]):not([type=file]),select,textarea"); if (f && !opts.noFocus) f.focus(); }, 30);
  return ov;
}
/* Before removing layers, cancel any open confirm/prompt box so its promise resolves (otherwise busy locks never clear).
   keepProtected: a red tag page (ov._keep) and the boxes stacked on it stay (refusals / role changes must not lose its data). */
function clearOverlays(keepProtected){
  const box = $("#overlays");
  const kids = Array.from(box.children);
  const k = keepProtected ? kids.findIndex(c=>c._keep) : -1;
  const drop = k<0 ? kids : kids.slice(0, k);
  drop.forEach(c=>{ if (c._cancel){ try{ c._cancel(); }catch(e){ console.error(e); } } c.remove(); });
}
function closeOverlay(){ clearOverlays(); }
/* Top layer for focus: the last overlay, or the first-start setup screen. */
function topLayer(){ const l = $("#overlays").children; return l[l.length-1] || $("#setup") || null; }
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
function trapFocus(e){
  const top = topLayer(); if (!top) return;
  const f = $$(FOCUSABLE, top).filter(x=>x.getClientRects().length);
  if (!f.length){ e.preventDefault(); return; }
  const first = f[0], last = f[f.length-1], a = document.activeElement;
  if (!top.contains(a)){ e.preventDefault(); (e.shiftKey?last:first).focus(); }
  else if (e.shiftKey && a===first){ e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && a===last){ e.preventDefault(); first.focus(); }
}
/* Esc / backdrop: close the top layer; ask first if a form in it was changed. */
async function requestClose(){
  const layers = $("#overlays").children; const top = layers[layers.length-1];
  if (!top) return;
  if (top._cancel){ top._cancel(); return; }
  if (top._isDirty && top._isDirty()){
    /* W5: a save was already tried from this form (it may have reached the server): said here. Its record id is kept on this
       phone (autoDraft discard), so opening the same form again uses it — never a second copy. */
    const tried = x=> Object.values(x?._cids||{}).some(c=>c && c.tried);
    const wasTried = $$("form", top).some(tried) || [...AUTO_DRAFTS].some(h=> top.contains(h.root) && tried(h.root));
    if (!(await confirmBox("Discard changes?", wasTried ? "An earlier try to save this may already be on the server — check before entering it again. Discard your changes anyway?" : "You changed this form and haven't saved it. Close it and lose the changes?", "Discard", true))) return;
    /* Offline round 1: "Discard" also forgets the copy kept on this phone for the forms in this layer. */
    AUTO_DRAFTS.forEach(h=>{ if (top.contains(h.root)) h.discard(); });
  }
  closeOverlay();
}
document.addEventListener("keydown", e=>{
  if (e.key==="Escape") requestClose();
  if (e.key==="Tab") trapFocus(e);
  if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==="k"){ e.preventDefault(); if (!topLayer()) openPalette(); }
});
function modalHead(title, sub){ return `<div class="mh"><div><h3>${esc(title)}</h3>${sub?`<div class="hint">${esc(sub)}</div>`:""}</div><button class="btn ghost sm" type="button" data-close aria-label="Close">${icon("x")}</button></div>`; }
/* Stacks on top of any open modal, and removes only itself — the form underneath stays filled in. */
function confirmBox(title, msg, okLabel, danger){
  return new Promise(res=>{
    const b = el(`<div>${modalHead(title)}<p${String(msg).includes("\n")?' style="white-space:pre-line"':""}>${esc(msg)}</p><div class="mf"><button class="btn" data-no>Cancel</button><button class="btn ${danger?"danger solid":"primary"}" data-yes>${esc(okLabel||"Confirm")}</button></div></div>`);
    const ov = el(`<div class="overlay" role="dialog" aria-modal="true"></div>`); const box = el(`<div class="modal dialog"></div>`);
    box.appendChild(b); ov.appendChild(box);
    let done = false; const finish = v=>{ if (done) return; done = true; ov.remove(); res(v); };
    ov._cancel = ()=>finish(false);
    ov.addEventListener("click", e=>{ if (e.target===ov) finish(false); });
    $$("[data-close]", b).forEach(x=>x.addEventListener("click", ()=>finish(false)));
    $("[data-no]", b).addEventListener("click", ()=>finish(false));
    $("[data-yes]", b).addEventListener("click", ()=>finish(true));
    $("#overlays").appendChild(ov);
    setTimeout(()=>$("[data-no]", b)?.focus(), 20);
  });
}
/* Like confirmBox, but asks for a reason. Resolves to the trimmed text, or null if cancelled. */
function promptBox(title, msg, okLabel){
  return new Promise(res=>{
    const b = el(`<form>${modalHead(title)}<p>${esc(msg)}</p><div class="field mt"><label>Reason *</label><textarea name="r"></textarea></div><div class="mf"><button type="button" class="btn" data-no>Cancel</button><button class="btn primary">${esc(okLabel||"OK")}</button></div></form>`);
    const ov = el(`<div class="overlay" role="dialog" aria-modal="true"></div>`); const box = el(`<div class="modal"></div>`);
    box.appendChild(b); ov.appendChild(box);
    let done = false; const finish = v=>{ if (done) return; done = true; ov.remove(); res(v); };
    ov._cancel = ()=>finish(null);
    ov.addEventListener("click", e=>{ if (e.target===ov) finish(null); });
    $$("[data-close]", b).forEach(x=>x.addEventListener("click", ()=>finish(null)));
    $("[data-no]", b).addEventListener("click", ()=>finish(null));
    b.noValidate = true; b.addEventListener("submit", e=>{ e.preventDefault(); const v = b.r.value.trim(); if (!v){ fieldErr(b.r, "Give a reason."); return; } finish(v); });
    $("#overlays").appendChild(ov);
    setTimeout(()=>b.r.focus(), 20);
  });
}
function openLightbox(m){
  const isVid = (m.contentType||"").startsWith("video");
  const src = safeUrl(m.url, isVid?"media":"img");
  const ov = el(`<div class="overlay"><div class="lightbox stack">${!src?`<div class="card">${emptyState("image","This file can't be shown.")}</div>`:isVid?`<video src="${esc(src)}" controls autoplay></video>`:`<img src="${esc(src)}" alt="${esc(m.category||"photo")}">`}
    <div class="row between" style="color:#fff"><span>${esc(m.category||"Photo")}${m.caption?" — "+esc(m.caption):""}</span><span class="small">${esc(m.by||"")} · ${esc(fmtDate(m.at))}</span></div></div></div>`);
  ov.addEventListener("click", closeOverlay);
  clearOverlays(); $("#overlays").appendChild(ov);
}

/* Notifications drawer */
/* D11: unread level-1 (IMMEDIATE) notices first, then unread level-2 (SAFETY), then the rest in their usual order. */
const noticeRank = n=>{ if (isRead(n)) return 2; const l = noticeLevel(n); return l==="immediate" ? 0 : l==="safety" ? 1 : 2; };
const noticeSorted = list=> list.map((n, i)=>[n, i]).sort((a, b)=> noticeRank(a[0])-noticeRank(b[0]) || a[1]-b[1]).map(x=>x[0]);
const noticeTag = (lv, own)=> lv==="immediate" ? `<div class="lvtag">${icon("alert","sm")} IMMEDIATE HAZARD</div>` : lv==="safety" ? `<div class="lvtag">${icon("shield","sm")} SAFETY</div>${own?` <span class="owntag">Your action</span>`:""}` : "";
/* Opening a notice = read for this person: at once on this phone (round 2c: the alarm stops even with no signal), the
   server's read mark is sent now or later (markRead / openedRetry); then its job. */
function openNotice(n){ markRead([n]);
  /* Review R39d S5: a cancel request / office cancel notice whose job was reassigned away (or that was answered) — said so, no action. */
  const gone = ocxNoticeGone(n), j = n.jobId ? jobById(n.jobId) : null;
  if (gone && (!j || (j.technicianId!==S.userId && j.supervisorId!==S.userId && !ocxOffice(j)))){ closeOverlay(); toast(gone); render(); return; }
  if (gone) toast(gone);
  if (j) openJob(n.jobId);
  /* Projects P4 (D7): the owner's "a project was reopened" notice links to the project page (no project name in the notice). */
  else if (n.projectId && projectById(n.projectId) && projVisible(projectById(n.projectId))) openProject(n.projectId);
  else { closeOverlay(); render(); } }
function openNotifications(){
  const list = noticeSorted(myNotifs());
  const ov = el(`<div class="overlay" style="justify-content:flex-end;padding:0"></div>`);
  const d = el(`<aside class="drawer"><div class="dh"><h3>Notifications</h3><div class="row"><button class="btn sm" id="markAll">Mark all read</button><button class="btn ghost sm" data-close>${icon("x")}</button></div></div><div class="db"></div></aside>`);
  const body = $(".db", d);
  if (!list.length) body.innerHTML = emptyState("bell","You're all caught up.");
  list.forEach(n=>{
    const lv = noticeLevel(n), rd = isRead(n), own = ownSafe(n);
    /* Round 2b (D11 a11y): every row is reachable by keyboard (Tab) and opens with Enter / Space (round 2c: role=button).
       Round 2c (D13): the person's own level-2 notice is marked "Your action" and does not pulse (class own). */
    const r = el(`<div class="notif ${rd?"":"unread"} ${lv==="immediate"?"lv-imm":lv==="safety"?"lv-safe":""}${own?" own":""}" role="button" tabindex="0" data-lv="${lv||"normal"}" data-nid="${esc(String(n.id||""))}">${rd?'<span style="width:8px"></span>':'<span class="nd"></span>'}<div style="flex:1;min-width:0">${noticeTag(lv, own)}<div>${esc(n.message)}</div><div class="tiny faint">${esc(ago(n.at))}</div></div>${n.jobId||n.projectId?icon("chev","sm"):""}</div>`);
    r.addEventListener("click", ()=>openNotice(n));
    r.addEventListener("keydown", e=>{ if (e.target!==r) return; if (e.key==="Enter" || e.key===" "){ e.preventDefault(); openNotice(n); } });
    { const gone = ocxNoticeGone(n); if (gone) $("div[style]", r).appendChild(el(`<div class="tiny" data-noticegone><b>${esc(gone)}</b></div>`)); }
    /* D13 / round 2c: "Silence 15 min" on an unread IMMEDIATE notice — stops sound AND vibration for 15 minutes; it stays
       unread, red, striped and pinned. */
    if (lv==="immediate" && !rd){ const sil = alertSilenced(n);
      const sb = el(`<button type="button" class="btn sm mt" data-silence-n="${esc(String(n.id||""))}" title="${esc(ALERT_SIL_HINT)}" ${sil?"disabled":""}>${sil?ALERT_SIL_DONE:ALERT_SIL_LABEL}</button>`);
      sb.addEventListener("click", e=>{ e.stopPropagation(); alertSilence(n); });
      $("div[style]", r).appendChild(sb); }
    /* D9: the office can add a missing safety line from the notice. */
    if (pendWarnOk(n) && !n.resolvedAt && canAddByHand()){
      const b = el(`<button type="button" class="btn sm danger solid mt" data-addhand>Add the missing line by hand</button>`);
      b.addEventListener("click", e=>{ e.stopPropagation(); });
      b.addEventListener("click", withBusy(b, async ()=>{ if (await pendAddByHand(n)){ closeOverlay(); render(); } }));
      $("div[style]", r).appendChild(b);
    } else if (pendWarnOk(n) && n.resolvedAt) $("div[style]", r).appendChild(el(`<div class="tiny faint">Line ${n.resolvedHow==="found"?"found saved":"added by hand"} by ${esc(n.resolvedBy||"?")} · ${esc(fmtDate(n.resolvedAt))}</div>`));
    body.appendChild(r);
  });
  /* D11: the safety alert sound — a setting on this device only (default on). */
  body.appendChild(safetySoundToggle());
  ov.appendChild(d); ov.addEventListener("click", e=>{ if (e.target===ov) closeOverlay(); });
  $$("[data-close]", d).forEach(b=>b.addEventListener("click", closeOverlay));
  /* D11: an IMMEDIATE-hazard notice stays until it is opened — "Mark all read" leaves it. */
  $("#markAll", d).addEventListener("click", ()=>{ const imm = list.some(n=>!isRead(n) && noticeLevel(n)==="immediate");
    markRead(list.filter(n=>!isRead(n) && noticeLevel(n)!=="immediate")); closeOverlay(); render();
    if (imm) toast("IMMEDIATE notices stay until each one is opened."); });
  clearOverlays(); $("#overlays").appendChild(ov);
}
/* D11: "Safety alert sound" on / off (this device; default ON). Vibration is not affected. */
const safetySoundOn = ()=> lsGet("sr_safety_sound")!=="off";
function safetySoundToggle(){
  const t = el(`<label class="check" data-safetysound style="margin-top:12px;align-items:center"><input type="checkbox" ${safetySoundOn()?"checked":""}><span style="flex:1">Safety alert sound (this device)</span><button type="button" class="btn sm">Test</button></label>`);
  $("input", t).addEventListener("change", e=>lsSet("sr_safety_sound", e.target.checked?"on":"off"));
  $("button", t).addEventListener("click", ev=>{ ev.preventDefault(); safetyTone("immediate", true); });
  return t;
}
/* D11: the pulsing top banner — unread IMMEDIATE-hazard notices addressed to this person, until each is opened.
   Round 2c: the "IMMEDIATE HAZARD" chip, then the message, then a separate "Open" label; the open button's accessible name
   is "Open IMMEDIATE hazard: <message>". A "Silence 15 min" button next to it (D13: sound and vibration). A NEW level-1
   notice is also announced (role=alert, #immLive). Round 2c W8: the banner is only rebuilt when its content changes (b._h),
   so keyboard focus and taps are not lost on every redraw. */
const ALERT_SIL_LABEL = "Silence 15 min", ALERT_SIL_DONE = "Silenced", ALERT_SIL_HINT = "Stops sound and vibration for 15 minutes. The notice stays until it is opened.";
function renderImmBanner(){
  const b = document.getElementById("immBan"); if (!b) return;
  const imm = S.userId ? myNotifs().filter(n=> !isRead(n) && noticeLevel(n)==="immediate") : [];
  b.hidden = !imm.length;
  if (!imm.length){ if (b._h!==""){ b.innerHTML = ""; b._h = ""; } b._n = null; return; }
  const n = imm[0]; b._n = n;
  b.removeAttribute("aria-label");
  const sil = alertSilenced(n), msg = String(n.message||"").slice(0,160), more = imm.length>1 ? ` (1 of ${imm.length})` : "";
  const h = `<button type="button" class="bo" data-open aria-label="${esc(`Open IMMEDIATE hazard: ${msg}${more}`)}"><span class="lvtag">${icon("alert","sm")} IMMEDIATE HAZARD</span><span class="bt">${esc(msg)}</span><span class="bopen" aria-hidden="true">Open${more}</span></button><button type="button" class="btn sm bs" data-silence title="${esc(ALERT_SIL_HINT)}" ${sil?"disabled":""}>${sil?ALERT_SIL_DONE:ALERT_SIL_LABEL}</button>`;
  if (b._h!==h){ b.innerHTML = h; b._h = h; }
  if (!b._wired){ b._wired = true; b.addEventListener("click", e=>{ const n2 = b._n; if (!n2) return;
    if (e.target.closest && e.target.closest("[data-silence]")){ e.stopPropagation(); alertSilence(n2); return; }
    openNotice(n2); }); }
}
/* D11 / D13 (owner, Dec 2026): sound and vibration for safety notices addressed to this person — also when the person caused
   it themselves (D13: everyone is told). Gentle on purpose (people keep working; no embarrassment in a customer's house):
   Level 1: a short soft sine chime (peak gain 0.07, 0.5 s), repeated every 30 s until the notice is opened, with a short
   vibration pattern (the main physical alert). Level 2: one even softer single sine chime and a short vibration, once —
   not for the person who caused it (round 2c: their own level-2 notice is listed as theirs, quietly).
   Opening a notice stops its alarm on this phone at once, even with no signal (round 2c, isRead / openedSet).
   "Silence 15 min" (banner / drawer) stops the SOUND AND the VIBRATION of that notice for this person for 15 minutes (round
   2c, owner: quiet in gas areas / in front of the home owner); the red colour, stripes, moving border, banner, pin and unread
   stay. It is recorded on the notice (silencedBy / silencedAt, merged); sound and vibration return after 15 min if unopened.
   D13 option A: after a reload an unopened level-1 notice rings again (sound after the first tap / key — browser rule).
   Sound never when "Safety alert sound" is off; vibration only where the phone supports it (not iPhone). Never throws.
   Round 2b W5: nothing is scheduled on an audio context that is not running (it is resumed on the next tap / key, then ONE
   ring is played if one is still due) — tones never pile up and play all at once. */
const ALERT_KNOWN = new Set(); let ALERT_LAST_RING = 0, ALERT_WANT = false;
const ALERT_RING_MS = 30000, ALERT_SILENCE_MS = 15*60*1000;
/* Notices already there when the data was loaded don't ring — except an unread level-1 notice (D13 option A). */
function alertPrime(){ objList(S.notifications).forEach(n=>{ if (n && n.id && !(noticeLevel(n)==="immediate" && !isRead(n))) ALERT_KNOWN.add(n.id); }); }
const ALERT_SIL = new Map(); /* notice id → silenced until (ms), this page */
function alertSilenced(n){
  if (!n) return false; const t = Date.now();
  if ((ALERT_SIL.get(n.id)||0) > t) return true;
  const at = n.silencedAt && typeof n.silencedAt==="object" ? ts(n.silencedAt[S.userId]) : NaN;
  return Number.isFinite(at) && t-at < ALERT_SILENCE_MS && t-at >= -60000;
}
async function alertSilence(n){
  if (!n || !n.id || !S.userId) return false;
  const uid = S.userId, at = new Date(Date.now()).toISOString();
  ALERT_SIL.set(n.id, Date.now()+ALERT_SILENCE_MS); ALERT_WANT = false;
  renderTop(); try{ if ($("#overlays .drawer")) $$(`#overlays [data-silence-n="${CSS.escape(String(n.id))}"]`).forEach(b=>{ b.disabled = true; b.textContent = ALERT_SIL_DONE; }); }catch(e){}
  /* Round 2d: no timer for the end of the silence — the 5 s check (renderImmBanner + safetyAlertTick, below) redraws the
     banner's button and rings again then, also with no signal. */
  toast("Silenced: no sound or vibration for 15 minutes. The notice stays until it is opened.");
  const r = await noticeMergeWrite(n.id, cur=>({silencedBy:[...new Set(idList(cur.silencedBy).concat(uid))], silencedAt:Object.assign({}, cur.silencedAt && typeof cur.silencedAt==="object" ? cur.silencedAt : {}, {[uid]:at})}));
  if (r.ok && r.patch) Object.assign(n, r.patch);
  else { n.silencedBy = [...new Set(idList(n.silencedBy).concat(uid))]; n.silencedAt = Object.assign({}, n.silencedAt||{}, {[uid]:at}); }
  return r.ok;
}
let SAFETY_AC = null;
function safetyAc(){
  try{ const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    if (typeof audioCtx!=="undefined" && audioCtx) return audioCtx;
    SAFETY_AC = SAFETY_AC || new C(); return SAFETY_AC; }catch(e){ return null; }
}
const SAFETY_TONES = {immediate:{type:"sine", gain:0.07, notes:[[880,0,.2],[660,.24,.26]]}, safety:{type:"sine", gain:0.04, notes:[[660,0,.3]]}};
function safetyTone(lv, test){
  try{
    if (!safetySoundOn() && !test) return false;
    const ac = safetyAc(); if (!ac) return false;
    /* W5: not running → resume (needs a tap / key first) and schedule NOTHING now. */
    if (ac.state!=="running"){ if (typeof ac.resume==="function"){ try{ const pr = ac.resume(); if (pr && pr.catch) pr.catch(()=>{}); }catch(e){} } return false; }
    const T = SAFETY_TONES[lv]||SAFETY_TONES.safety, t0 = ac.currentTime||0;
    const out = ac.createGain(); out.gain.value = T.gain; out.connect(ac.destination);
    T.notes.forEach(([f, d, len])=>{ const o = ac.createOscillator(); o.type = T.type; o.frequency.value = f; o.connect(out); o.start(t0+d); o.stop(t0+d+len); });
    return true;
  }catch(e){ return false; }
}
function safetyBuzz(lv){ try{ if (typeof navigator.vibrate==="function") navigator.vibrate(lv==="immediate" ? [250,120,250] : 150); }catch(e){} }
/* The level-1 notices of this person that should ring now (unread, not silenced). */
const alertRinging = ()=> S.userId ? myNotifs().filter(n=> n && n.id && !isRead(n) && noticeLevel(n)==="immediate" && !alertSilenced(n)) : [];
function safetyAlertTick(){
  try{
    if (!S.userId) return;
    const mine = myNotifs(), fresh = mine.filter(n=> n && n.id && !ALERT_KNOWN.has(n.id));
    objList(S.notifications).forEach(n=>{ if (n && n.id && !mine.includes(n)) ALERT_KNOWN.add(n.id); }); /* not for this person: never rings later */
    fresh.forEach(n=> ALERT_KNOWN.add(n.id));
    const nw = fresh.filter(n=> !isRead(n));
    const newImm = nw.filter(n=> noticeLevel(n)==="immediate"), newSafe = nw.filter(n=> noticeLevel(n)==="safety" && !noticeMine(n));
    if (newImm.length) alertAnnounce(newImm[0]);
    const ringing = alertRinging(), t = Date.now();
    if (!ringing.length) ALERT_WANT = false;
    const newRing = newImm.some(n=> ringing.includes(n));
    /* Round 2c: a silenced notice has no sound AND no vibration (nothing at all until the silence ends). */
    if (ringing.length && (newRing || t-ALERT_LAST_RING >= ALERT_RING_MS-500)){ ALERT_LAST_RING = t; ALERT_WANT = !safetyTone("immediate") && safetySoundOn(); safetyBuzz("immediate"); }
    else if (newSafe.length){ safetyTone("safety"); safetyBuzz("safety"); }
  }catch(e){ console.error("safety alert", e); }
}
/* The first tap / key after a ring could not be played (audio not allowed yet): ONE ring now, if still due. */
function alertGesture(){ if (!ALERT_WANT) return; ALERT_WANT = false; setTimeout(()=>{ try{ if (alertRinging().length){ ALERT_LAST_RING = Date.now(); safetyTone("immediate"); } }catch(e){} }, 60); }
/* D11 a11y: a new level-1 notice is announced once to screen readers. */
function alertAnnounce(n){ const a = document.getElementById("immLive"); if (!a) return; a.textContent = ""; setTimeout(()=>{ a.textContent = `IMMEDIATE HAZARD notice: ${String(n.message||"").slice(0,200)}`; }, 50); }
/* Round 2c: the banner is checked too (a silence that ended while offline shows "Silence 15 min" again; no rebuild when the
   content is the same). */
setInterval(()=>{ try{ renderImmBanner(); }catch(e){} safetyAlertTick(); }, 5000);
/* Round 2b W2: change a notice from its CURRENT server copy (mk(cur) → patch), so a list another person added to meanwhile
   (readBy, silencedBy…) is merged, never overwritten. A transaction when the database has them; else a fresh server read
   (a cached copy is refused), then the write (a ~1 s window remains — OFFLINE-PLAN, platform limits). {ok, patch} /
   {ok:false, gone} (deleted) / {ok:false}. */
async function noticeMergeWrite(id, mk){
  const path = "notifications/"+id;
  if (!SAFE_ID.test(String(id))) return {ok:false};
  if (typeof db.runTransaction==="function"){
    let patch = null, gone = false, cur = null;
    try{ await writeLimit(db.runTransaction(async t=>{ patch = null; gone = false; const ref = db.doc(path), snap = await t.get(ref);
        if (!snap || !snap.exists){ gone = true; return; } cur = (typeof snap.data==="function" ? snap.data() : null) || {}; patch = mk(cur); if (patch) t.update(ref, patch); }));
      writeNote(true, null, path);
      return gone ? {ok:false, gone} : {ok:true, patch, cur}; }
    catch(e){ console.error("notice update failed", path, e); if (fsCode(e)==="not-found") return {ok:false, gone:true}; /* round 2f: deleted meanwhile */
      const k = writeFailKind(e); return {ok:false, kind:k, hard:hardRefused(k, e)}; }
  }
  const chk = await createCheck(path);
  if (chk.state==="no") return {ok:false, gone:true};
  if (chk.state!=="yes"){ const k = writeFailKind(chk.error); return {ok:false, kind:k, hard:hardRefused(k, chk.error)}; }
  const cur = chk.data||{}, patch = mk(cur); /* null = nothing to write */
  if (!patch) return {ok:true, patch:null, cur};
  const w = await writeDocR(path, patch, true, true); /* round 2d: kind = why it failed (read-mark backoff) */
  if (!w.ok && fsCode(w.error)==="not-found") return {ok:false, gone:true}; /* round 2f: the update found no notice — it is gone, not refused */
  return w.ok ? {ok:true, patch, cur} : {ok:false, kind:w.kind, hard:!!w.hard};
}
/* Round 2c W1 (owner, alarm details): opening stops the alarm on this phone AT ONCE (the opened set, kept on the phone —
   ids only), then the server's read mark is sent: now when there is signal, else later by openedRetry (every poll / sync /
   minute) until it works. One combined error message, not one per failed notification (only when online — it is tried
   again automatically anyway). */
async function noticeReadSend(id, uid){
  const r = await noticeMergeWrite(id, cur=> idList(cur.readBy).includes(uid) ? null : {readBy:[...new Set(idList(cur.readBy).concat(uid))]});
  if ((r.ok || r.gone) && S.userId===uid){ const s = openedSet(); if (s.delete(id)) openedSave(); } /* same person still on the phone */
  openedNote(uid, id, r);
  return r;
}
/* Round 2d W1: a read mark that failed waits before the next try — per person + notice id, like NOTE_RETRY (30 s, 2 min, then
   every 10 min; an expired sign-in: 10 min). Refused by the server (permission): no more tries on this page — the id STAYS in
   the opened set on the phone, so its alarm stays stopped. This page only (ids only). */
const OPENED_RETRY = new Map();
const openedDue = (uid, id)=>{ const st = OPENED_RETRY.get(uid+"|"+id); return !st || (!st.refused && Date.now() >= st.next); };
function openedNote(uid, id, r){
  const k = uid+"|"+id;
  if (r.ok || r.gone){ OPENED_RETRY.delete(k); return; }
  if (r.kind==="network" && isOffline()) return; /* no signal: not a try (it is sent when the signal is back) */
  const st = OPENED_RETRY.get(k) || {n:0, next:0, refused:false};
  st.n++; st.next = Date.now() + (r.kind==="auth" ? NOTE_BACKOFF[NOTE_BACKOFF.length-1] : NOTE_BACKOFF[Math.min(st.n, NOTE_BACKOFF.length)-1]);
  if (r.kind==="refused" && r.hard) st.refused = true; /* round 2e W1: only a real database code stops for good */
  OPENED_RETRY.set(k, st);
}
async function markRead(items){
  const uid = S.userId; if (!uid) return;
  const todo = objList(items).filter(n=> n && n.id && !isReadSrv(n));
  if (!todo.length) return;
  const s = openedSet(); let ch = false;
  todo.forEach(n=>{ if (SAFE_ID.test(String(n.id)) && !s.has(n.id)){ s.add(n.id); ch = true; } });
  if (ch) openedSave();
  try{ noticePinNote(); }catch(e){ console.error(e); } /* an opened IMMEDIATE notice is unpinned (S5) */
  renderTop(); /* banner, bell and alarm stop now */
  /* A turned-off or deleted account must not write (quiet: no toast if offline; freshMe acts on a turned-off account). */
  if (!me() || isOffline() || !(await freshMe(null, {quiet:true}))) return;
  let failed = 0, refused = 0;
  await Promise.all(todo.map(async n=>{
    /* Round 2f: a read mark the server truly refused before (this page) is not sent again, and its toast is not shown again. */
    if (OPENED_RETRY.get(uid+"|"+n.id)?.refused) return;
    /* W2: added to the server's list (another person's read is never lost). */
    const r = await noticeReadSend(n.id, uid);
    if (r.ok) n.readBy = [...new Set(idList(n.readBy).concat(idList(r.patch?.readBy || r.cur?.readBy)))];
    else if (r.gone){ n.readBy = [...new Set(idList(n.readBy).concat(uid))]; } /* deleted meanwhile: nothing to mark */
    else if (r.kind==="refused" && r.hard) refused++; /* round 2e W1: truly refused — not sent again */
    else failed++;
  }));
  if (failed && !isOffline()) toast(failed===1 ? "Couldn't send the read mark of a notification — it stays opened on this phone and is sent again automatically." : `Couldn't send the read marks of ${failed} notifications — they stay opened on this phone and are sent again automatically.`);
  if (refused) toast(`The server refused to save the read mark of ${refused===1 ? "a notification" : refused+" notifications"}. The alarm is stopped on this phone, but the office does not see that you opened it — tell the office.`, "bad", 15000)._keep = true;
  renderTop();
}
/* Round 2c W1: the read marks still waiting (opened on this phone, not yet on the server) — by id, a few at a time. Quiet. */
let OPENED_RUN = false;
async function openedRetry(){
  if (OPENED_RUN || !S.userId || !me() || isOffline()) return;
  const s = openedSet(), uid = S.userId; if (!s.size) return;
  OPENED_RUN = true;
  try{
    const held = new Map(objList(S.notifications).filter(n=>n && n.id).map(n=>[n.id, n]));
    const ids = [...s].filter(id=>{ const n = held.get(id); if (n && isReadSrv(n)){ s.delete(id); OPENED_RETRY.delete(uid+"|"+id); return false; } return true; }); /* round 2e: its backoff entry goes too */
    openedSave();
    /* Round 2d W1: only the ones due now (backoff; refused ones never) — and no freshMe read when none is due. */
    const due = ids.filter(id=> openedDue(uid, id));
    if (!due.length || !(await freshMe(null, {quiet:true, noRender:true})) || S.userId!==uid) return;
    await eachLimit(due, 4, async id=>{ if (isOffline() || S.userId!==uid) return; const r = await noticeReadSend(id, uid); const n = held.get(id);
      if (n && (r.ok || r.gone)) n.readBy = [...new Set(idList(n.readBy).concat(r.ok ? idList(r.patch?.readBy || r.cur?.readBy) : [uid]))]; });
  }catch(e){ console.error("read marks", e); }
  finally{ OPENED_RUN = false; }
}
/* Runs fn on every item, at most `n` at the same time (reads by id in parallel, with a cap). */
async function eachLimit(list, n, fn){
  const a = [...list]; let i = 0;
  await Promise.all(Array.from({length:Math.min(n, a.length)}, async ()=>{ while (i < a.length){ const x = a[i++]; try{ await fn(x); }catch(e){ console.error(e); } } }));
}

/* Command palette */
function openPalette(){
  const ov = el(`<div class="overlay"><div class="palette" role="dialog" aria-label="Search">
    <div class="pin">${icon("search")}<input id="palIn" placeholder="${projSeeRole()?"Search jobs, projects, customers, equipment, screens…":"Search jobs, customers, equipment, screens…"}" autocomplete="off"><kbd class="tiny faint">Esc</kbd></div>
    <div class="res" id="palRes"></div></div></div>`);
  ov.addEventListener("click", e=>{ if (e.target===ov) closeOverlay(); });
  clearOverlays(); $("#overlays").appendChild(ov);
  const input = $("#palIn"), res = $("#palRes"); let items = [], sel = 0;
  function draw(){
    const q = input.value.trim().toLowerCase(); items = [];
    const match = (...vals)=> !q || vals.filter(Boolean).some(v=>String(v).toLowerCase().includes(q));
    navFor(S.role).forEach(([k,label,ic])=>{ if (match(label)) items.push({g:"Screens", ic, t:label, s:"", go:()=>go(k)}); });
    /* Projects (round P1, Q15): office, Solo and accountant — the projects this person may see; only while typing.
       After the P6 review (owner): the "Projects" group comes BEFORE the job rows, so typing a project name + Enter opens the project. */
    if (q) projectsVisible().filter(p=>match(p.name, customerById(p.customerId)?.name, p.siteAddress)).slice(0,6)
      .forEach(p=> items.push({g:"Projects", ic:"clipboard", t:p.name||"(no name)", s:customerById(p.customerId)?.name||"", go:()=>openProject(p.id)}));
    /* Privacy P1: match and show only what custView lets this person see (initials / street for a technician). */
    /* Projects P5 (OQ3) / P6: job rows also show (and match) the project NAME (every role since P6) — never the unit label or resident data. */
    const pjN = j=> projNameOf(j);
    visibleJobs().filter(j=>{ const cv = custView(j); return match(j.refNumber, cv.name, cv.address, userById(j.technicianId)?.name, j.jobType, pjN(j)); }).slice(0,8)
      .forEach(j=> items.push({g:"Jobs", ic:isClosed(j)?"archive":"wrench", t:`${j.refNumber} · ${custView(j).name}`, s:`${jobStatusText(j)} · ${fmtDay(j.scheduledAt)}${pjN(j)?" · "+pjN(j):""}`, go:()=>openJob(j.id)}));
    if ((!isField() || isSolo()) && S.role!=="accountant") S.customers.filter(c=>match(c.name, c.address, c.phone)).slice(0,6)
      .forEach(c=> items.push({g:"Customers", ic:"contact", t:c.name, s:c.address||"", go:()=>openCustomer(c.id)}));
    if (S.role!=="accountant") myEquipment().filter(e=>match(e.manufacturer, e.model, e.serial, e.type)).slice(0,6)
      .forEach(e=> items.push({g:"Equipment", ic:"box", t:`${e.manufacturer||""} ${e.model||""}`, s:`${e.type||""} · S/N ${e.serial||"—"}`, go:()=>openEquipment(e.id)}));
    if (!q) items = items.filter(i=>i.g!=="Customers" && i.g!=="Equipment" && i.g!=="Projects").slice(0,12);
    sel = Math.min(sel, Math.max(items.length-1,0));
    res.innerHTML = ""; let lastG = "";
    if (!items.length) res.innerHTML = `<div class="empty">No matches for “${esc(input.value)}”.</div>`;
    items.forEach((it,i)=>{
      if (it.g!==lastG){ res.appendChild(el(`<div class="grp">${esc(it.g)}</div>`)); lastG = it.g; }
      const r = el(`<div class="it ${i===sel?"sel":""}">${icon(it.ic)}<div style="flex:1;min-width:0"><div style="font-weight:600">${esc(it.t)}</div>${it.s?`<div class="tiny faint">${esc(it.s)}</div>`:""}</div></div>`);
      r.addEventListener("click", it.go); res.appendChild(r);
    });
  }
  input.addEventListener("input", ()=>{ sel=0; draw(); });
  input.addEventListener("keydown", e=>{
    if (e.key==="ArrowDown"){ e.preventDefault(); sel=Math.min(sel+1, items.length-1); draw(); }
    if (e.key==="ArrowUp"){ e.preventDefault(); sel=Math.max(sel-1, 0); draw(); }
    if (e.key==="Enter" && items[sel]) items[sel].go();
  });
  draw(); setTimeout(()=>input.focus(), 20);
}

/* ------------------------------ SHARED WIDGETS ------------------------------ */
function statusPill(s){ const st = STATUS[s]||{label:s, c:"slate"}; return `<span class="pill ${st.c}">${esc(st.label)}</span>`; }
/* Pause build: the job's status pill plus "Paused" (the status stays the step where it stopped). */
const pausePill = j=> isPaused(j) ? `<span class="pill warn" data-paused>Paused</span>` : "";
const jobPill = j=> statusPill(j.status)+pausePill(j);
const jobStatusText = j=> (STATUS[j.status]?.label||j.status)+(isPaused(j)?" · Paused":"");
function prioPill(p){ return `<span class="pill nodot ${PRIO_C[p]||"slate"}">${esc(cap(p))}</span>`; }
function kpi(label, num, ic, foot, alert){ return `<div class="card kpi ${alert?"alert":""}"><div class="lbl">${icon(ic,"sm")} ${esc(label)}</div><div class="num">${esc(num)}</div>${foot?`<div class="foot">${esc(foot)}</div>`:""}</div>`; }
/* P6 (owner): the Dispatch board / By day cards and the List table (the office's job lists) show "· project name" (projListTag). */
function jobCard(j){
  const cv = custView(j), t = userById(j.technicianId), n = jobUnseen(j.id);
  const hz = openHazards(h=>h.jobId===j.id || (j.equipmentId && h.equipmentId===j.equipmentId)).length;
  const card = el(`<div class="jobcard prio-${esc(j.priority)}" tabindex="0" role="button">
    <div class="t1"><span class="ref">${esc(j.refNumber)}</span><span class="row">${n?`<span class="count" title="New activity">${n} new</span>`:""}${jobPill(j)}</span></div>
    <div><div class="cust">${esc(cv.name||"No customer")}${projListTag(j)}</div><div class="addr">${icon("pin","sm")}<span>${esc(cv.address)} · ${esc(cap(j.jobType))}</span></div></div>
    <div class="row wrap">${j.canceled?`<span class="pill bad">Canceled</span>`:""}${["high","emergency"].includes(j.priority)?prioPill(j.priority):""}${isLate(j)?`<span class="pill bad">Late</span>`:""}${hz?`<span class="pill bad">${icon("tag","sm")} Red tag</span>`:""}${techNoTssaPill(j)}${creqPill(j)}</div>
    <div class="t3"><span class="row small dim">${icon("clock","sm")} ${esc(fmtDate(j.scheduledAt))}</span><span class="row small">${t?avatar(t,"sm")+`<span class="dim">${esc(firstName(t.name))}</span>`:`<span class="pill warn">Unassigned</span>`}</span></div>
  </div>`);
  card.addEventListener("click", ()=>openJob(j.id));
  card.addEventListener("keydown", e=>{ if (e.key==="Enter") openJob(j.id); });
  return card;
}
function jobGrid(list, emptyMsg){
  if (!list.length) return el(`<div class="card">${emptyState("wrench", emptyMsg||"No jobs.")}</div>`);
  const g = el(`<div class="jobgrid"></div>`); list.forEach(j=>g.appendChild(jobCard(j))); return g;
}
function jobTable(list, emptyMsg){
  if (!list.length) return el(`<div class="card">${emptyState("wrench", emptyMsg||"No jobs.")}</div>`);
  const t = el(`<div class="card pad0"><div class="tablewrap"><table><thead><tr><th>Ref</th><th>When</th><th>Customer</th><th>Technician</th><th>Type</th><th>Status</th></tr></thead><tbody></tbody></table></div></div>`);
  list.forEach(j=>{
    const tr = el(`<tr class="click"><td class="mono">${esc(j.refNumber)}</td><td>${esc(fmtDate(j.scheduledAt))}</td><td>${esc(custView(j).name||"—")}${projListTag(j)}</td><td>${esc(userById(j.technicianId)?.name||"Unassigned")}${jobTechNoTssa(j)?" "+techNoTssaPill(j):""}${creqPill(j)?" "+creqPill(j):""}</td><td>${esc(cap(j.jobType))}</td><td>${jobPill(j)}</td></tr>`);
    tr.addEventListener("click", ()=>openJob(j.id)); $("tbody", t).appendChild(tr);
  });
  return t;
}
const byTime = (a,b)=> ts(a.scheduledAt)-ts(b.scheduledAt);
const byTimeDesc = (a,b)=> ts(b.scheduledAt)-ts(a.scheduledAt);
