/* ------------------------------ DASHBOARDS ------------------------------ */
function greeting(){ const h = new Date().getHours(); return h<12?"Good morning":h<18?"Good afternoon":"Good evening"; }
/* Home = one fixed screen (round 14): a compact Up-next card (field / Solo) or greeting, a one-line "needs you" strip
   (tap to open the list) and big tiles by role. Nothing on it scrolls; every list lives behind a tile. */
function renderDashboard(){ return renderHome(); }
const todayJob = j=> { const d = validDate(j.scheduledAt); return !!d && sameDay(d.toISOString(), now()); };
/* "Needs you" items for the home strip (most urgent first). Each: {c, ic, t, s, go, rt}. */
function homeAlerts(){
  const u = me(); if (!u) return [];
  const out = [];
  /* Round 17b: hazard reports saved on this phone (never dropped silently) and open hazard reports (immediate first). */
  out.push(...hzSavedAlerts());
  if (S.role!=="accountant") hzReportsMine().sort((a,b)=>(!!b.immediate-!!a.immediate) || ts(a.at)-ts(b.at)).forEach(r=> out.push({c:r.immediate?"bad":"warn", ic:"alert", rt:true,
    t:`Hazard reported${r.immediate?" — IMMEDIATE":""} · ${jobById(r.jobId)?.refNumber||"job"} — waiting for G2/G1`, s:`${r.description||""} — ${r.by||"?"} · ${fmtDate(r.at)}`, go:()=>openJob(r.jobId, "safety")}));
  /* W-8: owner — open jobs that fail the G3 supervision safety item, each with a link to fix it. */
  if (S.role==="owner") g3SupProblems().forEach(x=> out.push({c:"bad", ic:"shield", t:g3SupTitle(x), s:x.issue+" — tap to fix the supervision.", go:()=>g3SupFix(x.j)}));
  /* Review R39b S4: open gas jobs whose assigned technician has no TSSA number (office roles, jobs in scope). */
  S.jobs.filter(j=>jobInScope(j) && jobTechNoTssa(j)).sort(byTime).forEach(j=> out.push({c:"bad", ic:"user", t:`${j.refNumber}: ${ASSIGN_NO_TSSA}`, s:`${userById(j.technicianId)?.name||"?"} · ${fmtDate(j.scheduledAt)} — no gas jobs without a TSSA certificate number (R39).`, go:()=>g3SupFix(j)}));
  if (isField()){
    const mine = visibleJobs().filter(j=>!isClosed(j));
    const myHelp = S.jobs.flatMap(j=>sub(j.id).help.map(h=>Object.assign({job:j},h))).filter(h=>h.byId===u.id || h.by===u.name);
    out.push(...rtDashItems(h=>rtMine(h)).map(a=>Object.assign(a, {rt:true})));
    mine.filter(j=>j.review?.decision==="sent_back" && j.status==="working").forEach(j=> out.push({c:"bad", ic:"undo", t:`${j.refNumber} sent back by ${j.review.by||"supervisor"}`, s:j.review.reason||"", go:()=>openJob(j.id)}));
    allExpenses().filter(x=>x.job.technicianId===u.id && x.item.status==="clarify").forEach(x=> out.push({c:"warn", ic:"receipt", t:`Accounting question · ${x.job.refNumber}`, s:`${x.item.description||""}: ${x.item.clarifyMsg||""}`, go:()=>openJob(x.job.id, "materials")}));
    myHelp.filter(h=>h.status==="resolved" && Date.now()-ts(h.resolvedAt||h.at)<3*DAY).forEach(h=> out.push({c:"ok", ic:"lifebuoy", t:`Help request answered · ${h.job.refNumber}`, s:h.response||"", go:()=>openJob(h.job.id)}));
  } else if (["owner","supervisor"].includes(S.role)){
    out.push(...ownerAlerts().filter(a=>S.role==="owner" || a.ic!=="shield").map(a=>Object.assign(a, {rt:a.ic==="tag"||a.ic==="flame"})));
    if (S.role==="supervisor") visibleJobs().forEach(j=> sub(j.id).help.filter(h=>h.status!=="resolved").forEach(h=> out.push({c:"warn", ic:"lifebuoy", t:`Help request · ${j.refNumber}`, s:h.message||"", go:()=>openJob(j.id)})));
  } else if (S.role==="dispatcher"){
    out.push(...rtDashItems(mainGasOff).map(a=>Object.assign(a, {rt:true})));
    visibleJobs().filter(j=>!isClosed(j) && !j.technicianId).forEach(j=> out.push({c:"warn", ic:"user", t:`${j.refNumber} has no technician`, s:`${customerById(j.customerId)?.name||""} · ${fmtDate(j.scheduledAt)}`, go:()=>openJob(j.id)}));
    visibleJobs().filter(j=>!isClosed(j) && isLate(j)).forEach(j=> out.push({c:"warn", ic:"clock", t:`${j.refNumber} is running late`, s:`${userById(j.technicianId)?.name||"unassigned"} · ${fmtDate(j.scheduledAt)}`, go:()=>openJob(j.id)}));
  } else if (S.role==="accountant"){
    const q = allExpenses().filter(x=>x.item.status==="clarify").length;
    if (q) out.push({c:"warn", ic:"message", t:`${q} expense question(s) waiting on a technician`, s:"", go:()=>{ S.ui.expenseFilter="clarify"; go("expenses"); }});
  }
  /* Pause build: office — jobs paused more than 3 days (also listed under Paused). Field — work still on this phone. */
  if (["owner","supervisor","dispatcher"].includes(S.role)) pausedJobs().filter(j=>pauseLate(j.paused)).forEach(j=> out.push({c:"warn", ic:"clock", t:`${j.refNumber} paused ${pauseDays(j.paused)} days`, s:`${userById(j.technicianId)?.name||"unassigned"} · ${pauseReasonText(j.paused)}`, go:()=>openJob(j.id)}));
  /* R39d: office cancel — the technician's "OK, received", the request to answer, the office's waiting / 30-min reminders. */
  out.push(...ocxHomeItems());
  if (isField()) visibleJobs().filter(j=>!isClosed(j) && unsentMine(j.unsentOn)).forEach(j=> out.push({c:"warn", ic:"alert", t:`${j.refNumber}: work on this phone not sent yet`, s:pzUnsentText(pzUnsent(j)), go:()=>openJob(j.id)}));
  const rank = {bad:0, warn:1, info:2, ok:3};
  return out.sort((a,b)=>(rank[a.c]??2)-(rank[b.c]??2));
}
function openAlertList(items){
  const body = el(`<div>${modalHead("Needs you", items.length+" item(s)")}<div class="stack tight" id="al"></div></div>`);
  items.forEach(a=>{ const r = el(`<div class="alertrow" style="--c:var(--${esc(a.c)})" ${a.rt?"data-rtdash":""} tabindex="0" role="button"><div class="ic">${icon(a.ic,"sm")}</div><div style="flex:1;min-width:0"><div style="font-weight:650">${esc(a.t)}</div>${a.s?`<div class="hint">${esc(a.s)}</div>`:""}</div>${icon("chev","sm")}</div>`);
    const goA = ()=>{ closeOverlay(); a.go(); }; r.addEventListener("click", goA); r.addEventListener("keydown", e=>{ if (e.key==="Enter") goA(); }); $("#al", body).appendChild(r); });
  showModal(body, {sheet:true, noFocus:true});
}
function homeTiles(){
  const u = me(), r = S.role, T = (k, label, ic, c, n, fn)=>({k, label, ic, c, n:n||0, go:fn||(()=>go(k))});
  const rtN = rtList("attention").length + (r==="accountant" ? 0 : hzReportsMine().length), unread = unreadCount();
  const openToday = visibleJobs().filter(j=>!isClosed(j) && (todayJob(j) || isLate(j) || isPaused(j))).length;
  const newJob = T("newjob","New job","plus","primary",0, ()=>openJobForm());
  const cal = T("calendar", isField() && r!=="solo" ? "My calendar" : "Calendar", "calendar", "primary");
  if (r==="solo") return [newJob, T("jobs","Today's jobs","list","info",openToday), cal, T("redtags","Red tags","tag","bad",rtN), T("van","Van stock","box","warn",vanNeeds(u.id).length), T("customers","Customers","contact","violet")];
  if (isField()) return [T("jobs","Today's jobs","list","info",openToday), cal, T("redtags","Red tags","tag","bad",rtN), T("van","Van stock","box","warn",vanNeeds(u.id).length), T("knowledge","Knowledge","book","info"), T("equipment","Equipment","box","violet"), T("archive","My archive","archive","ok"), T("notifications","Notifications","bell","slate",unread, openNotifications)];
  const review = visibleJobs().filter(j=>j.status==="completion_review").length, unassigned = visibleJobs().filter(j=>!isClosed(j) && !j.technicianId).length;
  if (r==="owner") return [T("review","Review queue","checkcircle","info",review), T("redtags","Red tags","tag","bad",rtN), T("schedule","Dispatch","board","primary",unassigned), cal, T("customers","Customers","contact","violet"), T("equipment","Equipment","box","warn",S.equipment.filter(maintDueOrUnreadable).length), T("users","Team","users","ok"), T("reports","Reports","chart","slate")];
  if (r==="supervisor") return [T("review","Review queue","checkcircle","info",review), T("redtags","Red tags","tag","bad",rtN), T("schedule","Dispatch","board","primary",unassigned), cal, T("customers","Customers","contact","violet"), T("equipment","Equipment","box","warn"), T("reports","Reports","chart","slate"), T("help","Help requests","lifebuoy","warn",navCount("help"))];
  if (r==="dispatcher") return [T("schedule","Dispatch","board","primary",unassigned), cal, newJob, T("customers","Customers","contact","violet"), T("equipment","Equipment","box","warn")];
  if (r==="accountant") return [T("expenses","Expenses","receipt","warn",navCount("expenses")), T("archive","Archive","archive","ok"), T("reports","Reports","chart","slate")];
  return [];
}
let UPNEXT_PULSED = null;
/* Desktop home: the largest square tile size (72–144px) whose rows fit the height left under the hero / "needs you" strip.
   Phone layout is not touched (its CSS ignores --ts). */
const HOME_TS_MAX = 144, HOME_TS_MIN = 72, HOME_TS_SM = 118, HOME_TS_XS = 90;
function fitHomeTiles(home){
  const g = home && home.isConnected ? $(".hometiles", home) : null; if (!g) return;
  if (window.matchMedia && matchMedia("(max-width:860px)").matches){ g.style.removeProperty("--ts"); g.classList.remove("sm", "xs"); return; }
  const n = g.children.length; if (!n) return;
  /* The gap is read with and without .sm (the compact tiles use a smaller gap). */
  const gapOf = sm=>{ g.classList.toggle("sm", sm); return parseFloat(getComputedStyle(g).rowGap)||0; };
  const gapSm = gapOf(true), gapLg = gapOf(false);
  const W = g.clientWidth, H = Math.floor(home.getBoundingClientRect().bottom - g.getBoundingClientRect().top);
  let ts = HOME_TS_MIN;
  for (let x = HOME_TS_MAX; x >= HOME_TS_MIN; x--){
    const gap = x < HOME_TS_SM ? gapSm : gapLg, cols = Math.max(1, Math.floor((W+gap)/(x+gap))), rows = Math.ceil(n/cols);
    if (rows*x + (rows-1)*gap <= H){ ts = x; break; }
  }
  g.style.setProperty("--ts", ts+"px"); g.classList.toggle("sm", ts < HOME_TS_SM); g.classList.toggle("xs", ts < HOME_TS_XS);
}
const HOME_RO = window.ResizeObserver ? new ResizeObserver(es=> [...new Set(es.map(e=> e.target.closest(".home")))].forEach(fitHomeTiles)) : null;
function renderHome(){
  const u = me(); const wrap = el(`<div class="home"></div>`);
  if (!u){ if (HOME_RO) HOME_RO.disconnect(); wrap.appendChild(el(`<div class="card">${emptyState("user","No team member has this role yet. Add one under Team.")}</div>`)); return wrap; }
  const day = new Date().toLocaleDateString(undefined,{weekday:"long", month:"long", day:"numeric"});
  const hero = el(`<section class="hero homehero"><div class="eyebrow">${esc(day)}${!isField()?" · "+esc(S.config.companyName||""):""}</div><h1>${greeting()}, ${esc(firstName(u.name))}</h1><div id="nextJob"></div></section>`);
  if (isSolo() && !soloEligible(u)) hero.appendChild(el(`<div class="callout bad" style="margin-top:8px">${icon("lock","sm")}<div><b>Solo gas work is not allowed for this account (R27).</b> ${esc(soloWhy(u))} Ask the owner to fix it under Team. Until then gas jobs are read-only (red tags can still be saved); no-licence, electrical and plumbing jobs are allowed.</div></div>`));
  if (isField()){
    const mine = visibleJobs().filter(j=>!isClosed(j)).sort(byTime);
    /* Pause build: a paused job comes after today's other jobs (it waits for "Resume"); shown with Resume when it is the only one. */
    const next = mine.find(j=>j.status!=="completion_review" && !isPaused(j)) || mine.find(isPaused);
    if (next){
      /* Projects P5 (OQ4): on a project job the paying customer's call is hidden (custView); inside the window the card calls
         the resident instead (resView). Outside the window: no call button. P6 (owner): "· project name" on the card (never the
         unit label or resident data). */
      const cv = custView(next), rv = resView(next);
      const adv = soloCanFinish(next) ? "Finish & close" : can.advance(next) ? STATUS[next.status].next : canResume(next) ? "Resume" : "";
      const advNo = !adv && ocxAdvBlocked(next);
      const pulseKey = next.id+"|"+next.status, calm = UPNEXT_PULSED===pulseKey; UPNEXT_PULSED = pulseKey;
      const nj = el(`<div class="upnext compact${calm?" nopulse":""}">
        <div class="row" style="gap:8px;min-width:0"><span class="upnext-tag">${icon("nav","sm")} Up next</span><span class="nxmeta">${esc(fmtDate(next.scheduledAt))} · ${esc(jobStatusText(next))}</span>${next.canceled?`<span class="pill bad">Canceled</span>`:""}</div>
        <div class="nxname">${esc(cv.name||next.refNumber||"")}</div>
        <div class="nxaddr">${esc(cv.address)}${next.jobType?" · "+esc(cap(next.jobType)):""}${next.projectId?`<span data-nxproj> · ${esc(projNameOf(next))}</span>`:""}</div>${cv.why?`<div class="hint" data-custwhy>${esc(cv.why)}</div>`:""}
        <div class="nxact"><button class="btn primary lg" id="nxOpen">Open<span class="nxjob"> job</span> ${icon("chev","sm")}</button><span data-nxadvno></span>${adv?`<button class="btn go lg" id="nxAdv" ${soloCanFinish(next)||isPaused(next)?"data-online":""}>${esc(adv)}</button>`:""}
          ${cv.canNav?`<a class="roundbtn" href="${esc(cv.navUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Navigate">${icon("nav")}</a>`:""}
          ${cv.canCall?`<a class="roundbtn" href="${esc(cv.tel)}" aria-label="${esc(cv.phone?"Call "+cv.phone:"Call customer")}">${icon("phone")}</a>`:""}
          ${rv.in && rv.canCall && !rv.full?`<a class="roundbtn" href="${esc(rv.tel)}" data-rescall aria-label="Call resident" title="Call resident">${icon("phone")}</a>`:""}</div></div>`);
      { const ph = $("[data-nxadvno]", nj); if (advNo) ph.replaceWith(ocxAdvNoEl(next, true)); else ph.remove(); }
      $("#nxOpen", nj).addEventListener("click", ()=>openJob(next.id));
      { const nb = $("#nxAdv", nj); nb?.addEventListener("click", withBusy(nb, ()=> isPaused(next) ? resumeJob(next) : advanceJob(next))); }
      $("#nextJob", hero).appendChild(nj);
    } else $("#nextJob", hero).appendChild(el(`<div class="nxaddr">Nothing assigned right now.</div>`));
  } else {
    const open = visibleJobs().filter(j=>!isClosed(j));
    const line = S.role==="accountant" ? `${navCount("expenses")} expense(s) pending · ${allExpenses().filter(x=>x.item.status==="clarify").length} question(s) open`
      : `${open.length} open job(s) · ${open.filter(todayJob).length} today · ${open.filter(j=>j.status==="completion_review").length} in review${open.some(isPaused)?` · ${open.filter(isPaused).length} paused`:""} · ${openHazards().length} open red tag(s)`;
    $("#nextJob", hero).appendChild(el(`<div class="nxaddr">${esc(line)}</div>`));
  }
  wrap.appendChild(hero);
  /* Needs you: one compact strip (max 2 lines); tap opens the full list. */
  const items = homeAlerts();
  if (items.length){
    const bad = items.some(a=>a.c==="bad");
    const s = el(`<button type="button" class="astrip" style="--c:var(--${bad?"bad":"warn"})" id="needsYou"><span class="lic">${icon(items[0].ic,"sm")}</span><span class="atx"><b>${items.length} need${items.length>1?"":"s"} you</b> · ${esc(items[0].t)}${items.length>1?` · +${items.length-1} more`:""}</span>${icon("chev","sm")}</button>`);
    s.addEventListener("click", ()=>openAlertList(items));
    wrap.appendChild(s);
  }
  const tl = homeTiles();
  const tiles = el(`<div class="tiles hometiles n${Math.min(tl.length, 8)}"></div>`);
  tl.forEach(t=>{
    const b = el(`<button type="button" class="tile" data-go="${esc(t.k)}" style="--c:var(--${esc(t.c)})"><span class="lic">${icon(t.ic)}</span><b>${esc(t.label)}</b>${t.n?`<span class="count">${esc(t.n)}</span>`:""}</button>`);
    b.addEventListener("click", t.go); tiles.appendChild(b);
  });
  wrap.appendChild(tiles);
  /* Refit when the screen size or the hero / strip height changes (e.g. after the web fonts load). */
  if (HOME_RO){ HOME_RO.disconnect(); [wrap, hero, $("#needsYou", wrap)].forEach(x=>{ if (x) HOME_RO.observe(x); }); }
  return wrap;
}
/* ------------------------------ RED TAGS (list) ------------------------------ */
/* Which red tags this person follows: field / Solo — recorded by them or on their jobs / appliances; office — all. */
function rtMine(h){
  if (!isField()) return true;
  if (h.byId===S.userId) return true;
  const j = h.jobId && jobById(h.jobId); if (j && j.technicianId===S.userId) return true;
  return !!h.equipmentId && visibleJobs().some(x=>x.equipmentId===h.equipmentId);
}
const rtAttention = h=> tagOpen(h) || mainGasOff(h) || noticeOverdue(h) || (isV2(h) && rtMissing(h).length>0);
function rtList(f){
  const list = S.hazards.filter(rtMine);
  const pick = {attention:rtAttention, open:tagOpen, incomplete:h=>isV2(h) && rtMissing(h).length>0, overdue:noticeOverdue, gasoff:mainGasOff, all:()=>true}[f] || rtAttention;
  return list.filter(h=>{ try{ return pick(h); }catch(e){ return true; } });
}
function renderRedTags(){
  const f = ["open","incomplete","overdue","gasoff","all"].includes(S.ui.rtF) ? S.ui.rtF : "open";
  const chips = [["open","Open"],["incomplete","Incomplete"],["overdue","Overdue notice"],["gasoff","Main gas off"],["all","All"]];
  const wrap = el(`<div class="lpage"><div class="pagehead"><div><h1>Red tags</h1><div class="sub">${isField()?"Red tags you recorded or on your jobs.":"Every red tag, open ones first."}</div></div></div>
    <input class="in lsearch" id="q" data-nodraft="1" placeholder="Search address, appliance, description…" value="${esc(S.ui.rtQ||"")}" aria-label="Search red tags">
    <div class="seg lchips">${chips.map(([k,l])=>`<button data-f="${k}" class="${f===k?"active":""}">${esc(l)} <span class="faint">${rtList(k).length}</span></button>`).join("")}</div>
    <div id="list"></div></div>`);
  $$("[data-f]", wrap).forEach(b=>b.addEventListener("click", ()=>{ S.ui.rtF = b.dataset.f; render(); }));
  /* R32: open hazard reports from G3s (waiting for a G2/G1) on jobs this person can open, above the red tag list. */
  { const mine = hzReportsMine();
    const rb = hzReportBanners(mine); if (rb){ rb.style.marginBottom = "12px"; $(".pagehead", wrap).after(rb); } }
  const draw = ()=>{
    const q = String(S.ui.rtQ||"").trim().toLowerCase();
    const list = rtList(f).filter(h=>!q || (cv=>[cv.address, h.description, h.equipmentId?equipmentLabel(equipmentById(h.equipmentId)):"", cv.name, h.by])(tagView(h)).filter(Boolean).some(v=>String(v).toLowerCase().includes(q)))
      .sort((a,b)=> (rtAttention(b)-rtAttention(a)) || ts(b.at)-ts(a.at));
    const box = $("#list", wrap); box.innerHTML = "";
    if (!list.length){ box.appendChild(el(`<div class="card">${emptyState("shield", f==="all"?"No red tags recorded.":"Nothing here.")}</div>`)); return; }
    box.appendChild(listRows(list, h=>{
      const past = !tagOpen(h);
      const r = el(`<button type="button" class="lrow ${past && !rtAttention(h)?"old":""}" style="--c:var(--${tagOpen(h)?"bad":"slate"})"><span class="lic">${icon(mainGasOff(h)?"flame":"tag","sm")}</span><span class="ltx"><b>${esc(tagOpen(h)?rtLabel(h):h.status==="no_tag"?"No red tag needed":"Removed")}${mainGasOff(h)?" · MAIN GAS OFF":""}${noticeOverdue(h)?" · notice overdue":""}</b><span>${esc(h.equipmentId?equipmentLabel(equipmentById(h.equipmentId)):"No appliance linked")} · ${esc(tagAddrShown(h)||"site")}</span><span>${esc(h.by||"")} · ${esc(fmtDate(h.at))}${isV2(h)&&rtMissing(h).length?" · INCOMPLETE — "+esc(missingText(h)):""}</span></span>${icon("chev","sm")}</button>`);
      r.addEventListener("click", ()=>openTag(h)); return r;
    }));
  };
  $("#q", wrap).addEventListener("input", e=>{ S.ui.rtQ = e.target.value; draw(); });
  draw(); return wrap;
}
/* Compact rows inside one card: the first SHOW rows, then "Show all N". */
function listRows(list, rowFn, show){
  const SHOW = show||20;
  const w = el(`<div class="stack tight"></div>`), card = el(`<div class="card list"></div>`);
  list.forEach((x,i)=>{ const r = rowFn(x); if (i>=SHOW) r.hidden = true; card.appendChild(r); });
  w.appendChild(card);
  if (list.length>SHOW){ const m = el(`<button type="button" class="btn ghost sm showall" style="align-self:flex-start">Show all ${list.length}</button>`); m.addEventListener("click", ()=>{ $$(":scope > [hidden]", card).forEach(x=>x.hidden=false); m.remove(); }); w.appendChild(m); }
  return w;
}
/* ------------------------------ JOBS (list) ------------------------------ */
/* withNav (privacy P1, "My day"): a field person's Today list also gets a Navigate button while the full address may be shown. */
function jobRow(j, withNav){
  const cv = custView(j); const n = jobUnseen(j.id); const hz = jobHazards(j).length;
  const r = el(`<button type="button" class="jrow"><span class="jt"><b class="mono">${esc(fmtTime(j.scheduledAt))}</b><span>${esc(fmtDay(j.scheduledAt))}</span></span>
    <span class="ltx"><b>${esc(cv.name||j.refNumber)}${j.priority==="emergency"?` <span class="pill bad">Emergency</span>`:""}${j.canceled?` <span class="pill bad">Canceled</span>`:""}${hz?` <span class="pill bad">Red tag</span>`:""}${jobTechNoTssa(j)?" "+techNoTssaPill(j):""}${creqPill(j)?" "+creqPill(j):""}</b><span>${pathBadge(j)} ${esc(j.refNumber)} · ${esc(cv.address)}${projListTag(j)}</span></span>
    ${n?`<span class="count">${n}</span>`:""}${jobPill(j)}</button>`);
  r.addEventListener("click", ()=>openJob(j.id));
  if (!withNav || !cv.canNav) return r;
  const w = el(`<div class="jrowday"></div>`); w.appendChild(r);
  w.appendChild(el(`<a class="btn sm navbtn" href="${esc(cv.navUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${esc("Navigate to "+j.refNumber)}">${icon("nav","sm")}<span class="edl"> Go</span></a>`));
  return w;
}
function renderJobsList(){
  const f = ["today","open","closed","all"].includes(S.ui.jobsF) ? S.ui.jobsF : "today";
  const base = visibleJobs();
  /* Pause build: a paused job stays in "Today" for its technician until it is resumed ("continue next day"). */
  const pick = {today:j=>!isClosed(j) && (todayJob(j) || isLate(j) || isPaused(j)), open:j=>!isClosed(j), closed:isClosed, all:()=>true};
  const wrap = el(`<div class="lpage"><div class="pagehead"><div><h1>${isField()?"My jobs":"Jobs"}</h1><div class="sub">${isField() && f==="today" ? "My day: today's visits in time order. Go = navigate." : "Today and open jobs first."}</div></div>${can.createJob()?`<button class="btn primary" id="nj">${icon("plus","sm")} New job</button>`:""}</div>
    <input class="in lsearch" id="q" data-nodraft="1" placeholder="Search customer, address, ref, project…" value="${esc(S.ui.jobsQ||"")}" aria-label="Search jobs">
    <div class="seg lchips">${[["today","Today"],["open","Open"],["closed","Closed"],["all","All"]].map(([k,l])=>`<button data-f="${k}" class="${f===k?"active":""}">${l} <span class="faint">${base.filter(pick[k]).length}</span></button>`).join("")}</div>
    <div id="list"></div></div>`);
  $("#nj", wrap)?.addEventListener("click", ()=>openJobForm());
  $$("[data-f]", wrap).forEach(b=>b.addEventListener("click", ()=>{ S.ui.jobsF = b.dataset.f; render(); }));
  const draw = ()=>{
    /* Projects P5 (OQ3) / P6 (owner): everyone also finds a job by the project NAME (like the palette); never by unit label / resident. */
    const q = String(S.ui.jobsQ||"").trim().toLowerCase();
    const list = base.filter(pick[f]).filter(j=>!q || (cv=>[j.refNumber, cv.name, cv.address, j.jobType, projNameOf(j)])(custView(j)).filter(Boolean).some(v=>String(v).toLowerCase().includes(q)))
      .sort((a,b)=> (isClosed(a)-isClosed(b)) || (todayJob(b)-todayJob(a)) || (isClosed(a) ? byTimeDesc(a,b) : byTime(a,b)));
    const box = $("#list", wrap); box.innerHTML = "";
    if (!list.length){ box.appendChild(el(`<div class="card">${emptyState("calendar", f==="today"?"No jobs today.":"No jobs match.")}</div>`)); return; }
    box.appendChild(listRows(list, j=>jobRow(j, isField() && f==="today")));
  };
  $("#q", wrap).addEventListener("input", e=>{ S.ui.jobsQ = e.target.value; draw(); });
  draw(); return wrap;
}
/* Dashboard items for red tags: INCOMPLETE (until completed) and MAIN GAS OFF (until the restore is recorded). */
function rtDashItems(filter){
  const out = [];
  S.hazards.filter(h=>filter(h) && mainGasOff(h)).forEach(h=> out.push({c:"bad", ic:"flame", t:`MAIN GAS OFF: ${tagAddrShown(h)||"site"}`, s:mainOffText(h), go:()=>openTag(h)}));
  S.hazards.filter(h=>filter(h) && isV2(h) && rtMissing(h).length).forEach(h=> out.push({c:"bad", ic:"tag", t:`Red tag INCOMPLETE: ${h.equipmentId?equipmentLabel(equipmentById(h.equipmentId)):"no appliance linked"} at ${tagAddrShown(h)||"site"}`, s:`Missing: ${missingText(h)}. Recorded by ${h.by||"?"} · ${fmtDate(h.at)}.`, go:()=>openTag(h)}));
  return out;
}
function rtDashEl(filter){
  const items = rtDashItems(filter); if (!items.length) return null;
  const w = el(`<div class="card mt"><div class="card-h"><h3>Red tags needing follow-up</h3></div></div>`);
  items.forEach(a=>{ const r = el(`<div class="alertrow" style="--c:var(--${a.c})" data-rtdash><div class="ic">${icon(a.ic,"sm")}</div><div style="flex:1"><div style="font-weight:650">${esc(a.t)}</div><div class="hint">${esc(a.s)}</div></div>${icon("chev","sm")}</div>`); r.addEventListener("click", a.go); w.appendChild(r); });
  return w;
}
function ownerAlerts(){
  const out = [];
  /* Open red tags, plus removed ones whose written notice is still overdue. */
  /* MAIN GAS OFF items; incomplete tags are listed once below (with what is missing), not twice. */
  out.push(...rtDashItems(()=>true).filter(a=>a.ic==="flame"));
  S.hazards.filter(h=>tagOpen(h) || noticeOverdue(h) || (isV2(h) && rtMissing(h).length)).forEach(h=>{
    const due = noticeDue(h); const d = due ? Math.ceil((ts(due)-Date.now())/DAY) : null;
    const missing = tagOpen(h) && isImmediate(h) ? HZ_STEPS.slice(0,3).filter(st=>!stepOk(h[st.k])).length : 0;
    const parts = [];
    if (isV2(h) && rtMissing(h).length) parts.push(`INCOMPLETE — missing: ${missingText(h)}.`);
    if (isImmediate(h)) parts.push("Immediate hazard.");
    if (missing) parts.push(`${missing} of steps 1–3 not recorded.`);
    if (noticeOverdue(h)) parts.push(`Overdue — written notice to the gas utility was due ${dueText(due)}.`);
    else if (!h.writtenNoticeSentAt && d!==null) parts.push(`Written notice to the gas utility due in ${d} day(s).`);
    else if (!h.writtenNoticeSentAt) parts.push("Record when the gas utility was told.");
    out.push({c:"bad", ic:"tag", t:`${h.status==="resolved"?"Removed red tag":h.status==="no_tag"?"No-red-tag check":"Red tag"}${isV2(h) && rtMissing(h).length?" (INCOMPLETE)":""}: ${equipmentLabel(equipmentById(h.equipmentId))} at ${customerById(h.customerId)?.name||"site"}`,
      s:parts.join(" "), go:()=>openTag(h)});
  });
  activeUsers().forEach(u=> (u.credentials||[]).forEach(c=>{
    if (!c.expires) return; const d = Math.ceil((ts(c.expires)-Date.now())/DAY);
    if (d<=60) out.push({c:d<0?"bad":"warn", ic:"shield", t:`${u.name}: ${c.name} ${d<0?"expired":"expires in "+d+" day(s)"}`, s:"Renew before assigning work that needs this licence.", go:()=>go("users")});
  }));
  visibleJobs().filter(j=>!isClosed(j) && isLate(j)).forEach(j=> out.push({c:"warn", ic:"clock", t:`${j.refNumber} is running late`, s:`Scheduled ${fmtDate(j.scheduledAt)} · ${userById(j.technicianId)?.name||"unassigned"}`, go:()=>openJob(j.id)}));
  visibleJobs().filter(j=>!isClosed(j) && !j.technicianId).forEach(j=> out.push({c:"warn", ic:"user", t:`${j.refNumber} has no technician`, s:`${customerById(j.customerId)?.name||""} · ${fmtDate(j.scheduledAt)}`, go:()=>openJob(j.id)}));
  const due = S.equipment.filter(maintDueOrUnreadable);
  if (due.length) out.push({c:"info", ic:"box", t:`${due.length} unit(s) are due for yearly maintenance`, s:"Last service was over 12 months ago, or its date can't be read.", go:()=>{ S.ui.eqQ=""; S.ui.eqDue=true; go("equipment"); }});
  return out;
}

/* ------------------------------ DISPATCH ------------------------------ */
function renderDispatch(){
  const wrap = el(`<div></div>`);
  wrap.appendChild(el(`<div class="pagehead"><div><h1>Dispatch</h1><div class="sub">Every open job, by stage. Closed jobs move to the Archive.</div></div>
    <div class="row wrap"><div class="seg"><button data-m="board" class="${S.ui.boardMode==="board"?"active":""}">${icon("board","sm")} Board</button><button data-m="days" class="${S.ui.boardMode==="days"?"active":""}">${icon("calendar","sm")} By day</button><button data-m="list" class="${S.ui.boardMode==="list"?"active":""}">${icon("list","sm")} List</button></div>
    <button class="btn" id="toCal">${icon("calendar","sm")} Calendar</button>
    ${can.createJob()?`<button class="btn primary" id="nj">${icon("plus","sm")} New job</button>`:""}</div></div>`));
  $("#toCal", wrap).addEventListener("click", ()=>go("calendar"));
  $$("[data-m]", wrap).forEach(b=>b.addEventListener("click", ()=>{ S.ui.boardMode=b.dataset.m; render(); }));
  $("#nj", wrap)?.addEventListener("click", ()=>openJobForm());
  /* Team privacy (A-3): only jobs in this person's scope. */
  const open = visibleJobs().filter(j=>!isClosed(j)).sort(byTime);
  if (S.ui.boardMode==="board"){
    const board = el(`<div class="board"></div>`);
    STATUSES.slice(0,5).forEach(s=>{
      const list = open.filter(j=>j.status===s);
      const col = el(`<div class="col"><div class="colh"><span>${esc(STATUS[s].label)}</span><span class="pill nodot slate">${list.length}</span></div></div>`);
      if (!list.length) col.appendChild(el(`<div class="hint" style="padding:6px">Nothing here.</div>`));
      list.forEach(j=>col.appendChild(jobCard(j)));
      board.appendChild(col);
    });
    board.style.gridTemplateColumns = "repeat(5,minmax(230px,1fr))";
    wrap.appendChild(board);
  } else if (S.ui.boardMode==="days"){
    const days = new Map(); open.forEach(j=>{ const d = validDate(j.scheduledAt); const k = d ? d.toDateString() : ""; if (!days.has(k)) days.set(k, []); days.get(k).push(j); });
    if (!open.length) wrap.appendChild(el(`<div class="card">${emptyState("calendar","Nothing scheduled.")}</div>`));
    days.forEach((list,k)=>{ wrap.appendChild(el(`<h3 class="mt" style="margin-bottom:10px">${esc(k ? fmtDay(new Date(k).toISOString()) : "No valid date")} <span class="faint small">${list.length} job(s)</span></h3>`)); wrap.appendChild(jobGrid(list)); });
  } else wrap.appendChild(jobTable(open, "No open jobs."));
  return wrap;
}

/* ------------------------------ REVIEW & HELP ------------------------------ */
function renderReview(){
  const wrap = el(`<div><div class="pagehead"><div><h1>Review queue</h1><div class="sub">Jobs the crew submitted as finished. Approve to close and archive, or send back with a reason.</div></div></div></div>`);
  const list = visibleJobs().filter(j=>j.status==="completion_review").sort(byTime);
  if (!list.length){ wrap.appendChild(el(`<div class="card">${emptyState("checkcircle","Nothing waiting for review.")}</div>`)); return wrap; }
  const g = el(`<div class="stack"></div>`);
  list.forEach(j=>{
    const items = completionItems(j); const done = items.filter(i=>i.ok).length; const s = sub(j.id);
    const c = el(`<div class="card"><div class="row between wrap top"><div><div class="row"><span class="mono" style="font-weight:600">${esc(j.refNumber)}</span>${prioPill(j.priority)}</div>
      <div style="font-weight:750;font-size:16px;margin-top:3px">${esc(customerById(j.customerId)?.name||"")}</div><div class="hint">${esc(j.siteAddress)} · ${esc(cap(j.jobType))} · ${esc(userById(j.technicianId)?.name||"")}</div></div>
      <div class="ring" style="--p:${Math.round(done/items.length*100)}"><span>${done}/${items.length}</span></div></div>
      <div class="row wrap small dim mt">${icon("pencil","sm")} ${liveNotes(s).length} note(s) · ${icon("image","sm")} ${s.media.length} photo(s) · ${icon("gauge","sm")} ${Object.keys(j.readings||{}).filter(k=>!READING_META.has(k)).length} reading(s) · ${icon("receipt","sm")} ${s.materials.length} expense(s)</div>
      <div class="actionbar mt"><button class="btn" data-open>${icon("eye","sm")} Open job</button>${!sendBackLicOk(me(), j)?`<span class="hint" data-apprnolic>${esc(sendBackLicMsg(me()))}</span>`:!approveLicOk(me(), j)?`<span class="hint" data-apprnolic>${esc(approveLicMsg(me()))}</span>`:cantSelfApprove(j)?`<span class="hint">${esc(SELF_APPROVE_MSG)}</span>`:`<button class="btn go" data-ok data-online>${icon("check","sm")} Approve &amp; close</button>`}${sendBackLicOk(me(), j)?`<button class="btn danger" data-back>${icon("undo","sm")} Send back</button>`:""}</div></div>`);
    $("[data-open]", c).addEventListener("click", ()=>openJob(j.id, "completion"));
    { const ok = $("[data-ok]", c); if (ok) ok.addEventListener("click", withBusy(ok, ()=>approveJob(j))); }
    $("[data-back]", c)?.addEventListener("click", ()=>sendBackJob(j));
    g.appendChild(c);
  });
  wrap.appendChild(g); return wrap;
}
function helpCard(h){
  const c = el(`<div class="card" style="margin-bottom:10px"><div class="row between"><span class="mono" style="font-weight:600">${esc(h.job.refNumber)}</span><span class="pill ${h.status==="resolved"?"ok":"warn"}">${h.status==="resolved"?"Answered":"Open"}</span></div>
    <div class="hint">${esc(h.by)} · ${esc(ago(h.at))}</div><p style="margin-top:6px">${esc(h.message)}</p><div data-att></div>
    ${h.response?`<div class="note mt"><div class="meta">${esc(h.resolvedBy||"Team Leader")} answered</div>${esc(h.response)}</div>`:""}
    <div class="actionbar mt"></div></div>`);
  { const al = attListEl(h.attachments); if (al) $("[data-att]", c).appendChild(al); }
  const ab = $(".actionbar", c);
  const o = el(`<button class="btn sm">${icon("eye","sm")} Open job</button>`); o.addEventListener("click", ()=>openJob(h.job.id)); ab.appendChild(o);
  if (h.status!=="resolved" && ["owner","supervisor"].includes(S.role)){ const b = el(`<button class="btn primary sm">${icon("send","sm")} Answer</button>`); b.addEventListener("click", ()=>answerHelp(h.job, h)); ab.appendChild(b); }
  return c;
}
function renderHelp(){
  const wrap = el(`<div><div class="pagehead"><div><h1>Help requests</h1><div class="sub">Questions from the crew while on a job.</div></div></div></div>`);
  const all = visibleJobs().flatMap(j=>sub(j.id).help.map(h=>Object.assign({job:j},h))).sort((a,b)=>ts(b.at)-ts(a.at));
  const open = all.filter(h=>h.status!=="resolved"), done = all.filter(h=>h.status==="resolved");
  if (!all.length){ wrap.appendChild(el(`<div class="card">${emptyState("lifebuoy","No help requests yet.")}</div>`)); return wrap; }
  wrap.appendChild(el(`<h3 style="margin-bottom:10px">Open (${open.length})</h3>`));
  if (!open.length) wrap.appendChild(el(`<div class="card">${emptyState("checkcircle","All answered.")}</div>`));
  open.forEach(h=>wrap.appendChild(helpCard(h)));
  if (done.length){ wrap.appendChild(el(`<h3 class="mt2" style="margin-bottom:10px">Answered</h3>`)); done.slice(0,10).forEach(h=>wrap.appendChild(helpCard(h))); }
  return wrap;
}
function answerHelp(job, h){
  const b = el(`<form>${modalHead("Answer help request", job.refNumber)}<div class="note"><div class="meta">${esc(h.by)} asked</div>${esc(h.message)}</div>
    <div class="field mt"><label>Your answer *</label><textarea name="r" required></textarea></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">${icon("send","sm")} Send answer</button></div></form>`);
  showModal(b);
  onSubmit(b, async ()=>{
    const response = b.r.value.trim(); if (!response){ fieldErr(b.r, "Type an answer first."); return; }
    if (!roleGate(["owner","supervisor"].includes(me()?.role), "Only an owner or a Team Leader can answer help requests.")) return;
    const patch = {status:"resolved", response, resolvedBy:me()?.name||"Supervisor", resolvedAt:now()};
    if (!(await writeDoc("jobs/"+job.id+"/help/"+h.id, patch, true))) return;
    Object.assign(sub(job.id).help.find(x=>x.id===h.id)||{}, patch);
    const asker = S.users.find(u=>u.id===h.byId || u.name===h.by);
    await notify(`${patch.resolvedBy} answered your help request on ${job.refNumber}.`, asker?{toUser:asker.id, jobId:job.id}:{toRole:"technician", jobId:job.id});
    closeOverlay(); toast("Answer sent."); render();
  });
}
