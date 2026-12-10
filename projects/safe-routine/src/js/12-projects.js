/* ------------------------------ PROJECTS (round P1) ------------------------------
   ROADMAP "Jobs and Projects" + reports/PROJECTS-PLAN.md. A project groups jobs at many addresses / units for ONE paying
   customer. Record projects/{id}, flat top-level fields only (verifyWrite / MemDB update are shallow):
   name, customerId, siteAddress|null, status "open"|"closed", active true|false (owner Q3: no delete — "inactive" instead;
   the inactive / reactivate action with a reason is round P4), billing "project"|"job" (default "project") + billingAt /
   billingBy / billingById (null until someone changes the billing choice — round P4, owner or accountant only, Q8),
   notes (office only, Q9; the accountant sees them too — owner, Dec 2026), teamId|null, createdAt / createdBy / createdById, closedAt / closedBy / closedById (null).
   No job-id lists: a job belongs to a project by its own j.projectId (round P2); every count is computed, never stored.
   P1 = the list, "New project", the project page and Edit. P2 = a job in a project (job form "Part of a project", flat job fields
   projectId / unitLabel / residentName / residentPhone), the project page's job list and "Add job", the no-team visibility rule.
   P3 = "Add units" (many project jobs at once): src/js/12b-project-units.js. P4 = close, billing, reopen, inactive / reactivate and
   moving a job into / out of a project: src/js/12c-project-actions.js (projP4Decorate adds its buttons to the project page).
   P5 = what a technician sees of a project job (owner decisions OQ1-OQ9, ROADMAP "P5 decisions"): no menu item, no project page;
   on the job page a "Project: name" chip (projJobHeadHtml, below; "Part of a project" when the project record is not loaded — OQ6)
   and, only inside the customer window, the unit label, the resident's initials and "Call resident" (resView, 01-core-data/04);
   in the lists (Today, My jobs, calendar, search) the project NAME only (projListTag), never the unit label or resident data
   (P6: the office lists show the project name too).
   The paying customer's phone is never shown to them on a project job (custView pjHide). The office job page shows the full
   block (unit, full resident name, phone) and the chip opens the project page; the accountant sees no resident data (OQ5). */
const PROJ_BILLING = {project:"One invoice for the whole project", job:"One invoice per job"};
const PROJ_OFFICE = ["owner","dispatcher","supervisor"];
/* Who may open the Projects screen: the office roles, Solo (own projects) and the accountant (read only). */
const projSeeRole = ()=> PROJ_OFFICE.includes(S.role) || isSolo() || S.role==="accountant";
/* Q1 (owner approved): owner, dispatcher, Team Leader (role key "supervisor"); Solo for own projects. No "manager" role yet. */
can.createProject = ()=> PROJ_OFFICE.includes(S.role) || isSolo();
/* SEEING only (editing: projEditScope below). In the teams this person manages (team scope, like jobInTeamScope): a project of one of their teams. A project with NO team
   (owner decision, Dec 2026): the person who created it, plus whoever the company rule "Who sees unassigned jobs" lets see an
   unassigned job with no team (unassignedInScope — the same rule as jobs with no technician). Round P2 (Claude's safe choice,
   owner question): a no-team project made by a Solo user stays that Solo user's own (Solo jobs are never in a team's scope).
   Fails closed: a creator whose record is missing (not loaded, removed) counts as Solo-made — never opened to the office. */
const projBySolo = p=>{ const u = userById(p.createdById); return !u || u.role==="solo"; };
/* Owner decision (ROADMAP "Solo projects"): in the preview only the Solo who made a project may add jobs (P2), add units (P3) or
   move jobs into it (P4: pjMvTgtOk, same rule). A Solo can only edit their own projects (can.editProject), so for a Solo this
   is always true; anyone else never adds into a Solo-made project. Owner decision (joint re-review W4): the rule applies ONLY to
   projects with NO team — a team project is never treated as Solo-made here. No team: fails closed with projBySolo (creator
   record missing). */
const projSoloAddOk = p=> !!p && (isSolo() || !!p.teamId || !projBySolo(p));
const PROJ_SOLO_ONLY = "Only the Solo user who made this project can add jobs or units to it.";
/* Joint re-review W1: the project lock (once "proj:"+pid — Add units, Close, Billing, Reopen, Seen, Inactive) says so when it is
   already held on this phone, instead of ignoring the press without a word. */
const PROJ_BUSY = "Another change to this project is still running on this phone — wait a moment and try again.";
const projOnce = (pid, fn)=>{ if (ACTIVE_KEYS.has("proj:"+pid)){ toast(PROJ_BUSY, "bad"); return; } return once("proj:"+pid, fn); };
function projInTeamScope(p){
  if (!p) return false;
  if (S.role==="owner") return true;
  const mine = !!S.userId && p.createdById===S.userId;
  if (S.role==="dispatcher" || S.role==="supervisor") return p.teamId ? managedTeams(S.userId).some(t=>t.id===p.teamId) : (mine || (!projBySolo(p) && unassignedInScope({teamId:null})));
  if (isSolo()) return mine;
  return false;
}
/* "Seeing is not editing" (owner decision, Dec 2026 — ROADMAP): a project with NO team is READ ONLY for the dispatchers / Team
   Leaders who only see it through "Who sees unassigned jobs". Edit (name, paying customer, site, team, notes, adding a job) of a
   no-team project: the owner, the person who created it, and a dispatcher / Team Leader who manages EVERY team in use (at least
   one). Solo: own projects. Team projects: unchanged (the teams this person manages). projInTeamScope stays the rule for SEEING. */
const projManagesAll = ()=>{ const all = teamList(); if (!all.length || !S.userId) return false; const mine = new Set(managedTeams(S.userId).map(t=>t.id)); return all.every(t=>mine.has(t.id)); };
function projEditScope(p){
  if (!p) return false;
  if (S.role==="owner") return true;
  const mine = !!S.userId && p.createdById===S.userId;
  if (S.role==="dispatcher" || S.role==="supervisor") return p.teamId ? managedTeams(S.userId).some(t=>t.id===p.teamId) : (mine || (!projBySolo(p) && projManagesAll()));
  if (isSolo()) return mine;
  return false;
}
can.editProject = p=> !!p && can.createProject() && projEditScope(p);
/* A no-team project this person sees but may not change (shown when a save is refused). */
const PROJ_VIEW_ONLY = "You can only view this project: it has no team, so only the owner, the person who created it, or a dispatcher / Team Leader of every team can change it or add jobs to it. Nothing was saved.";
const projViewOnly = p=> !!p && !p.teamId && projVisible(p) && !can.editProject(p);
/* Edit only while the project is open and active (close / reopen / inactive are round P4). */
const projEditable = p=> !!p && p.status!=="closed" && p.active!==false;
const projJobs = p=> objList(S.jobs).filter(j=>j.projectId===p.id);
/* One pass over the jobs for a whole render: the ids of the jobs this person may see + the jobs of each project. Optional
   argument x of projVisible / projCounts / projectsVisible (without it each call builds its own). */
function projCtx(){
  const seen = new Set(visibleJobs().map(j=>j.id)), byProj = new Map();
  objList(S.jobs).forEach(j=>{ if (!j.projectId) return; const a = byProj.get(j.projectId); if (a) a.push(j); else byProj.set(j.projectId, [j]); });
  return {seen, byProj};
}
/* Q11 option (a), the default: a Team Leader / dispatcher sees a project of their own teams (or one they created with no
   team), or any project with a job in their scope. Owner and accountant: all. Solo: own projects, or with one of their jobs. */
function projVisible(p, x){
  if (!p || !S.userId || !projSeeRole()) return false;
  if (S.role==="owner" || S.role==="accountant") return true;
  if (projInTeamScope(p)) return true;
  const c = x || projCtx();
  return (c.byProj.get(p.id)||[]).some(j=>c.seen.has(j.id));
}
const projectsVisible = x=>{ const c = x || projCtx(); return objList(S.projects).filter(p=>projVisible(p, c)); };
const projectById = id=> objList(S.projects).find(p=>p.id===id);
/* "Left unsafe" (plan): a paused job left unsafe, or a cancel that left the appliance unsafe. Q17: open jobs only. */
const jobLeftUnsafe = j=> !isClosed(j) && ((isPaused(j) && j.paused.site==="unsafe") || (!!j.canceled && !!j.canceled.leave && j.canceled.leave.state==="unsafe"));
/* Counts over the project's jobs this person may see (Q11 a). outside = the project's jobs outside their scope (number only). */
function projCounts(p, x){
  const c0 = x || projCtx(), all = c0.byProj.get(p.id)||[], mine = all.filter(j=>c0.seen.has(j.id));
  const c = {total:mine.length, outside:all.length-mine.length, done:0, open:0, canceled:0, redtag:0, paused:0, unsafe:0};
  mine.forEach(j=>{
    try{
      if (j.canceled) c.canceled++; else if (isClosed(j)) c.done++; else c.open++;
      if (jobHazards(j).length) c.redtag++;
      if (isPaused(j)) c.paused++;
      if (jobLeftUnsafe(j)) c.unsafe++;
    }catch(e){ console.error("project count", j.id, e); }
  });
  return c;
}
const PROJ_PILLS = [["done","done","ok"],["open","open","info"],["canceled","canceled","slate"],["redtag","red tag","bad"],["paused","paused","bad"],["unsafe","left unsafe","bad"]];
/* Count pills; a zero count is not shown (like the other lists). */
function projPillsHtml(c){
  const pills = PROJ_PILLS.filter(([k])=>c[k]>0).map(([k,l,col])=>`<span class="pill nodot ${col}" data-pc="${k}">${c[k]} ${esc(l)}</span>`);
  if (c.outside>0) pills.push(`<span class="pill nodot slate" data-pc="outside">${c.outside} outside your teams</span>`);
  return pills.length ? pills.join("") : `<span class="hint" data-pc="none">No jobs yet</span>`;
}
const projStatusPill = p=> p.active===false ? `<span class="pill warn" data-pst="inactive">Inactive</span>` : p.status==="closed" ? `<span class="pill slate" data-pst="closed">Closed</span>` : `<span class="pill info" data-pst="open">Open</span>`;
const projTeamName = p=> p.teamId ? (objList(S.teams).find(t=>t.id===p.teamId)?.name || "Team not found") : "";
const PROJ_FILTERS = {open:p=>p.active!==false && p.status!=="closed", closed:p=>p.active!==false && p.status==="closed", inactive:p=>p.active===false, all:()=>true};
function openProject(id){ S.view = {tab:"projects", jobId:null, jobTab:"overview", equipmentId:null, customerId:null, projectId:id}; closeOverlay(); render(); scrollMainTop(); }
function renderProjects(){
  if (!projSeeRole()) return renderDashboard();
  if (S.view.projectId) return renderProjectPage(S.view.projectId);
  const f = Object.hasOwn(PROJ_FILTERS, S.ui.projF) ? S.ui.projF : "open";
  const ctx = projCtx(), vis = projectsVisible(ctx);
  const counts = new Map(vis.map(p=>[p.id, projCounts(p, ctx)]));
  const ro = !can.createProject();
  const wrap = el(`<div class="lpage" data-projlist><div class="pagehead"><div><h1>Projects</h1><div class="sub">Groups of jobs at many addresses or units for one paying customer.${ro?" Read-only for your role.":""}</div></div>${ro?"":`<button class="btn primary" id="addProj">${icon("plus","sm")} New project</button>`}</div>
    <input class="in lsearch" id="q" data-nodraft="1" placeholder="Search project, customer, address…" value="${esc(S.ui.projQ||"")}" aria-label="Search projects">
    <div class="seg lchips">${[["open","Open"],["closed","Closed"],["inactive","Inactive"],["all","All"]].map(([k,l])=>`<button data-f="${k}" class="${f===k?"active":""}">${esc(l)} <span class="faint">${vis.filter(PROJ_FILTERS[k]).length}</span></button>`).join("")}</div>
    <div id="list"></div></div>`);
  $("#addProj", wrap)?.addEventListener("click", ()=>projectForm());
  $$("[data-f]", wrap).forEach(b=>b.addEventListener("click", ()=>{ S.ui.projF = b.dataset.f; render(); }));
  const draw = ()=>{
    const q = String(S.ui.projQ||"").trim().toLowerCase();
    const warn = p=>{ const c = counts.get(p.id); return c.unsafe+c.paused+c.redtag > 0 ? 1 : 0; };
    const list = vis.filter(PROJ_FILTERS[f]).filter(p=>!q || [p.name, customerById(p.customerId)?.name, p.siteAddress].filter(Boolean).some(v=>String(v).toLowerCase().includes(q)))
      .sort((a,b)=> (warn(b)-warn(a)) || String(a.name||"").localeCompare(String(b.name||"")));
    const box = $("#list", wrap); box.innerHTML = "";
    if (!list.length){ box.appendChild(el(`<div class="card" data-projempty>${emptyState("clipboard", vis.length ? "No projects match." : ro ? "No projects yet." : "No projects yet. Use “New project” to make the first one.")}</div>`)); return; }
    box.appendChild(listRows(list, p=>{
      const site = p.siteAddress || ""; /* office roles see the full site address (as on the project page) */
      const r = el(`<button type="button" class="lrow" data-proj="${esc(p.id)}"><span class="lic">${icon("clipboard","sm")}</span><span class="ltx"><b>${esc(p.name||"(no name)")}</b>${S.role==="owner" && projReopenMark(p)?` <span class="pill warn" data-pjromarkrow>Reopened by a dispatcher — not seen</span>`:""}<span>${esc(customerById(p.customerId)?.name||"Customer not found")}${site?" · "+esc(site):""}</span><span class="pjpills">${projPillsHtml(counts.get(p.id))}</span></span>${f==="open"?"":projStatusPill(p)}${icon("chev","sm")}</button>`);
      r.addEventListener("click", ()=>openProject(p.id)); return r;
    }));
  };
  $("#q", wrap).addEventListener("input", e=>{ S.ui.projQ = e.target.value; draw(); });
  draw(); return wrap;
}
function renderProjectPage(id){
  const p = projectById(id);
  const ctx = projCtx();
  if (!p || !projVisible(p, ctx)){ S.view.projectId = null; return renderProjects(); }
  const c = projCounts(p, ctx), cust = customerById(p.customerId), team = projTeamName(p);
  const ed = can.editProject(p) && projEditable(p), addJob = ed && can.createJob() && projSoloAddOk(p);
  /* Joint review W2: a kept (unfinished) unit batch of a project closed / made inactive meanwhile can still be opened to finish it
     (read the units already sent + follow-ups only, no new units) — "Add units" itself stays hidden. Joint re-review W3 (owner):
     a kept batch of a project this person can still see but no longer has the rights on: only a message and "Forget it". */
  const unitsKept = !addJob && (puKeptOnly(p) || puLostOnly(p));
  /* P2: the project's jobs this person may see (Q11 a); the others are only counted ("N outside your teams"). Open jobs first. */
  const pjobs = (ctx.byProj.get(p.id)||[]).filter(j=>ctx.seen.has(j.id)).sort((a,b)=> (isClosed(a)-isClosed(b)) || byTime(a,b));
  const row = (k, v)=> `<div class="row" style="gap:8px;align-items:baseline"><span class="hint" style="min-width:120px">${esc(k)}</span><span style="min-width:0;overflow-wrap:anywhere">${v}</span></div>`;
  const wrap = el(`<div class="lpage" data-projpage="${esc(p.id)}"><div class="pagehead"><div style="min-width:0"><h1 style="overflow-wrap:anywhere">${esc(p.name||"(no name)")}</h1><div class="sub">${esc(cust?.name||"Customer not found")}</div></div>
      ${ed?`<button class="btn" id="edProj">${icon("pencil","sm")} Edit</button>`:""}</div>
    <div class="stack">
      <div class="card"><div class="card-h"><h3>Project</h3>${projStatusPill(p)}</div><div class="stack tight" data-projinfo>
        ${row("Paying customer", esc(cust?.name||"Customer not found"))}
        ${row("Site address", p.siteAddress ? esc(p.siteAddress) : `<span class="faint">Not given</span>`)}
        ${row("Billing", `<span data-billv>${esc(PROJ_BILLING[p.billing]||PROJ_BILLING.project)}</span>${can.billProject(p) ? "" : `<div class="hint">Only the owner or the accountant can change this (Solo: on their own projects).</div>`}`)}
        ${isSolo() && !p.teamId ? "" : row("Team", team ? esc(team) : `<span class="faint">No team</span>`)}
        ${row("Notes (office only)", p.notes ? `<span style="white-space:pre-wrap">${esc(p.notes)}</span>` : `<span class="faint">None</span>`)}
        ${row("Created", esc((p.createdBy||"?")+" · "+fmtDate(p.createdAt)))}
        ${p.status==="closed" && p.closedAt ? row("Closed", esc((p.closedBy||"?")+" · "+fmtDate(p.closedAt))) : ""}
      </div></div>
      <div class="card"><div class="card-h"><h3>Progress</h3></div><div class="pjpills" data-projcounts>${projPillsHtml(c)}</div></div>
      <div class="card" data-projunits><div class="card-h"><h3>Units / jobs</h3>${addJob?`<div class="row" style="gap:6px;flex-wrap:wrap;justify-content:flex-end"><button class="btn sm" id="pjAddJob">${icon("plus","sm")} Add job</button><button class="btn sm" id="pjAddUnits">${icon("plus","sm")} Add units</button></div>`:unitsKept?`<button class="btn sm" id="pjUnitsKept">${icon("alert","sm")} Unfinished units save</button>`:""}</div><div data-projjobs></div>${c.outside>0?`<div class="hint" data-projoutside>${c.outside} more job(s) outside your teams.</div>`:""}</div>
    </div></div>`);
  $("#edProj", wrap)?.addEventListener("click", ()=>projectForm(p));
  $("#pjAddJob", wrap)?.addEventListener("click", ()=>openJobForm(null, {projectId:p.id}));
  /* P3: "Add units" (many jobs at once) — exactly who may "Add job" (src/js/12b-project-units.js). */
  $("#pjAddUnits", wrap)?.addEventListener("click", ()=>openUnitsForm(p.id));
  $("#pjUnitsKept", wrap)?.addEventListener("click", ()=>openUnitsForm(p.id));
  const jb = $("[data-projjobs]", wrap);
  if (!pjobs.length) jb.appendChild(el(`<div>${emptyState("wrench", c.outside ? "No jobs of this project in your teams." : addJob ? "No jobs in this project yet. Use “Add job” to add one." : "No jobs in this project yet.")}</div>`));
  /* The office page only (technicians never open it): the unit label is shown under each job row. */
  else jb.appendChild(listRows(pjobs, j=>{ const r = jobRow(j); r.dataset.pjob = j.id; $("[data-projname]", r)?.remove(); if (j.unitLabel) $(".ltx", r)?.appendChild(el(`<span class="faint" data-unitlabel>${esc(j.unitLabel)}</span>`)); return r; }));
  /* P4: close / reopen / inactive / billing buttons, the owner's reopen mark, "Move…" on each job row (12c-project-actions.js). */
  projP4Decorate(wrap, p);
  return wrap;
}
/* ---- Projects P5: the job page's project block + the project name in a technician's list rows. Global function declarations
   (this file loads after 03-dashboards / 04-job-detail / 11-calendar-teams, which call them at render time). ---- */
/* The project name to show for a job; "Part of a project" when the project record is not loaded (OQ6: the real server sends a
   technician only {id, name} of the projects that hold his own jobs). Not a project job: "". */
function projNameOf(j){
  if (!j || !j.projectId) return "";
  const n = String(projectById(j.projectId)?.name||"").trim();
  return n || "Part of a project";
}
/* OQ3 (owner): the project NAME in a technician's list rows (Today, My jobs, calendar, search). P6 (owner, Dec 2026): the office
   lists, Solo and the accountant show it too (Jobs, Archive, the calendar boxes / list / Unassigned tray). Never the unit label or
   resident data in a list. The project page's own job list leaves it out (renderProjectPage: it is that project's name). */
function projListTag(j){
  if (!j || !j.projectId) return "";
  return `<span class="faint" data-projname> · ${esc(projNameOf(j))}</span>`;
}
/* The job page header block of a project job: the "Project: name" chip (a button that opens the project page for a person who
   may see that project — OQ9; otherwise static, OQ2), then unit / resident / "Call resident" as resView allows. */
function projJobHeadHtml(j){
  if (!j || !j.projectId) return "";
  const p = projectById(j.projectId), name = String(p?.name||"").trim(), rv = resView(j);
  const label = name ? "Project: "+name : "Part of a project";
  const chip = p && projVisible(p)
    ? `<button type="button" class="pillbtn jhpjchip" data-projchip data-open title="Open the project page">${icon("clipboard","sm")} <span>${esc(label)}</span></button>`
    : `<span class="pillbtn static jhpjchip" data-projchip>${icon("clipboard","sm")} <span>${esc(label)}</span></span>`;
  const unit = rv.unit ? `<span class="pillbtn static" data-resunit>${icon("pin","sm")} <span>${esc(rv.unit)}</span></span>` : "";
  const who = rv.name ? `<span class="pillbtn static" data-resname>${icon("user","sm")} <span>Resident ${esc(rv.name)}</span></span>` : "";
  const call = rv.canCall ? `<a class="pillbtn" href="${esc(rv.tel)}" data-rescall>${icon("phone","sm")} <span>${esc(rv.full && rv.phone ? "Call resident "+rv.phone : "Call resident")}</span></a>` : "";
  return `<div class="jhproj" data-jobproject>${chip}${unit}${who}${call}</div>`;
}
/* Teams this person may put a project in: owner — every team in use; dispatcher / Team Leader — the teams they manage;
   Solo — none. The project's current team is kept as a choice when editing; a current team missing from S.teams (removed, not
   loaded) is kept as "Unknown team", so saving another field never silently clears or changes the team. */
function projTeamChoices(p){
  const list = S.role==="owner" ? teamList() : (S.role==="dispatcher" || S.role==="supervisor") ? managedTeams(S.userId) : [];
  if (!p || !p.teamId || list.some(t=>t.id===p.teamId)) return list;
  return list.concat(objList(S.teams).find(t=>t.id===p.teamId) || {id:p.teamId, name:"Unknown team"});
}
/* Read-modify-write of projects/{id} from its CURRENT server copy (like noticeMergeWrite; pzTx stays for jobs only).
   mk(cur) → {patch} | {stop:"message"} | {} (nothing to write). A transaction when the database has them; else a fresh read,
   then the write. Returns {ok, patch, cur} / {ok:false, gone} / {ok:false, stop, cur} / {ok:false} (a toast was shown). */
async function projTx(id, mk){
  const path = "projects/"+id;
  if (!SAFE_ID.test(String(id))) return {ok:false};
  if (typeof db.runTransaction==="function"){
    let out = null;
    try{ await writeLimit(db.runTransaction(async t=>{ out = null; const ref = db.doc(path), snap = await t.get(ref);
        if (!snap || !snap.exists){ out = {gone:true}; return; }
        const cur = (typeof snap.data==="function" ? snap.data() : null) || {}, r = mk(cur) || {};
        out = Object.assign({cur}, r); if (r.patch && !r.stop) t.update(ref, r.patch); }));
      writeNote(true, null, path); }
    catch(e){ console.error("project update failed", path, e); const k = writeFailKind(e); writeNote(false, k, path, !!e?.srTimeout);
      toast(writeFailMsg(e, {kind:k, timedOut:!!e?.srTimeout}), "bad"); return {ok:false}; }
    if (!out || out.gone) return {ok:false, gone:true};
    if (out.stop) return {ok:false, stop:out.stop, cur:out.cur};
    return {ok:true, patch:out.patch||null, cur:out.cur};
  }
  const chk = await createCheck(path);
  if (chk.state==="no") return {ok:false, gone:true};
  if (chk.state!=="yes"){ createUnknown(path, chk); return {ok:false}; }
  const cur = chk.data||{}, r = mk(cur) || {};
  if (r.stop) return {ok:false, stop:r.stop, cur};
  if (!r.patch) return {ok:true, patch:null, cur};
  const w = await writeDocR(path, r.patch, true);
  return w.ok ? {ok:true, patch:r.patch, cur} : {ok:false};
}
/* P1 review (interim, until the owner decides who sees a project with no team): an editor other than the owner may not
   set a team (or "No team") after which they would no longer see the project. */
const PROJ_TEAM_LOSE = "You can't choose this team: you would no longer see the project. Keep one of your teams, or ask the owner.";
const projTeamLosesMe = (p, teamId)=> S.role!=="owner" && !projVisible(Object.assign({}, p, {teamId}));
/* "Taking a project out of its team" (owner decision, Dec 2026 — ROADMAP): only the owner and a dispatcher / Team Leader who
   manages EVERY team in use (projManagesAll) may set an EXISTING team project to "No team". Anyone else moves it only between
   the teams they manage ("No team" is not offered). A NEW project with no team is unchanged (its creator keeps edit). */
const projMayClearTeam = ()=> S.role==="owner" || ((S.role==="dispatcher" || S.role==="supervisor") && projManagesAll());
const PROJ_NO_TEAM = "You can't take this project out of its team: only the owner or a dispatcher / Team Leader of every team can set \"No team\". Nothing was saved.";
const projClearsTeam = (p, teamId)=> !!p && !!p.teamId && !teamId && !projMayClearTeam();
const PROJ_NAME_HINT = "Use the building or site name only. No resident names or unit numbers: the technicians on its jobs will see this name.";
/* New project (p undefined) or Edit. Online only (office work, like teams and company rules). Every save is in the Audit log. */
function projectForm(p){
  /* D1 (Claude's design choice): "No team" is not offered to someone it would then be refused to — not allowed to take the
     project out of its team (projMayClearTeam), or would no longer see it with no team (projTeamLosesMe; never the owner).
     The guards at save time (form + projTx) stay. */
  const teams = projTeamChoices(p), noTeamOk = !p || !p.teamId || (projMayClearTeam() && !projTeamLosesMe(p, null));
  const teamHint = noTeamOk ? "" : projMayClearTeam() ? "\"No team\" is not offered: with no team you would no longer see this project." : "Only the owner or a dispatcher / Team Leader of every team can take a project out of its team.";
  const custs = objList(S.customers).slice().sort((a,b)=>String(a.name||"").localeCompare(String(b.name||"")));
  const hasJobs = !!p && projJobs(p).length>0;
  const b = el(`<form data-online data-projform>${modalHead(p?"Edit project":"New project", p?"Every change is saved to the Audit log.":"One paying customer; each job in the project is one address or unit.")}
    <div class="stack">
    <div class="field"><label for="pjName">Project name *</label><input id="pjName" name="name" maxlength="120" value="${esc(p?.name||"")}"><div class="hint">${esc(PROJ_NAME_HINT)}</div></div>
    <div class="field"><label for="pjCust">Paying customer *</label><select id="pjCust" name="cust" ${hasJobs?"disabled":""}><option value="">Choose a customer…</option>${custs.map(c=>`<option value="${esc(c.id)}" ${p?.customerId===c.id?"selected":""}>${esc(c.name||"(no name)")}</option>`).join("")}</select>
      <div class="hint">${hasJobs ? "The paying customer can't be changed once the project has jobs." : custs.length ? "The condo corporation, property manager or company that pays." : "No customers yet — add the paying customer under Customers first."}</div></div>
    <div class="field"><label for="pjSite">Site address (optional)</label><input id="pjSite" name="site" maxlength="300" value="${esc(p?.siteAddress||"")}"><div class="hint">The building or site. Each job keeps its own full address.</div></div>
    ${isSolo() ? "" : `<div class="field"><label for="pjTeam">${noTeamOk?"Team (optional)":"Team"}</label><select id="pjTeam" name="team">${noTeamOk?`<option value="">No team</option>`:""}${teams.map(t=>`<option value="${esc(t.id)}" ${p?.teamId===t.id?"selected":""}>${esc(t.name||t.id)}</option>`).join("")}</select><div class="hint">The dispatchers and Team Leaders of this team see the project.</div>${teamHint?`<div class="hint" data-teamhint>${esc(teamHint)}</div>`:""}</div>`}
    <div class="field"><label>Billing</label><div data-projbilling>${esc(PROJ_BILLING[p?.billing]||PROJ_BILLING.project)}${p?"":" (default)"}</div><div class="hint">${p ? "Only the owner or the accountant (Solo: on their own projects) can change this, on the project page." : "Only the owner or the accountant (Solo: on their own projects) can change this later, on the project page."}</div></div>
    <div class="field"><label for="pjNotes">Notes</label><textarea id="pjNotes" name="notes" maxlength="2000">${esc(p?.notes||"")}</textarea><div class="hint">Office only. Not shown to technicians.</div></div>
    </div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online>Save</button></div></form>`);
  showModal(b);
  const custName = id=> customerById(id)?.name || id || "—";
  const teamName = id=> id ? (objList(S.teams).find(t=>t.id===id)?.name || id) : "no team";
  onSubmit(b, async ()=>{
    if (!roleGate(p ? can.editProject(p) : can.createProject(), projViewOnly(p) ? PROJ_VIEW_ONLY : "Your role can't change this project.")) return;
    const name = b.name.value.trim(); if (!name){ fieldErr(b.name, "Give the project a name."); return; }
    const customerId = hasJobs ? p.customerId : b.cust.value;
    if (!customerId || !customerById(customerId)){ fieldErr(b.cust, "Choose the paying customer."); return; }
    const siteAddress = b.site.value.trim() || null, notes = b.notes.value.trim();
    const teamId = b.team ? (b.team.value || null) : (p ? p.teamId||null : null);
    if (teamId && !projTeamChoices(p).some(t=>t.id===teamId)){ fieldErr(b.team, noTeamOk ? "Choose one of your teams, or no team." : "Choose one of your teams."); return; }
    if (projClearsTeam(p, teamId)){ fieldErr(b.team, PROJ_NO_TEAM); return; }
    if (p && projTeamLosesMe(p, teamId)){ fieldErr(b.team, PROJ_TEAM_LOSE); return; }
    const who = me();
    if (!p){
      /* One id per form, kept across retries (createOnce): a late first try is found, never a second project. */
      const rec = {name, customerId, siteAddress, status:"open", active:true, billing:"project", billingAt:null, billingBy:null, billingById:null,
        notes, teamId, createdAt:now(), createdBy:who?.name||"", createdById:S.userId||null, closedAt:null, closedBy:null, closedById:null};
      const cr = await createOnce(b, "proj", "proj", "projects", rec, false, true, {keys:["name","customerId","siteAddress","teamId","notes"], newerMsg:lateAdminMsg("project")}); if (!cr.ok) return;
      const id = cr.id, st = cr.existed && cr.data ? cr.data : rec;
      if (!projectById(id)) S.projects.push(Object.assign({id}, st));
      if (!b._audited){ b._audited = true; await auditAdd({type:"project", projectId:id, what:`Project created — ${st.name}. Paying customer: ${custName(st.customerId)}. Team: ${teamName(st.teamId)}.`}); }
      if (cr.diff?.length) return;
      closeOverlay(); if (!cr.existed) toast("Project created."); openProject(id); return;
    }
    /* Edit: only the fields changed in this form are written, on the latest copy of the project. */
    const want = {name, customerId, siteAddress, teamId, notes};
    const was = {name:p.name||"", customerId:p.customerId||"", siteAddress:p.siteAddress||null, teamId:p.teamId||null, notes:p.notes||""};
    const keys = Object.keys(want).filter(k=> want[k]!==was[k]);
    if (!keys.length){ closeOverlay(); return; }
    /* P2 (plan): the paying customer lock uses a FRESH read of the jobs at save time (a job added on another device counts). */
    let freshJobs = false;
    if (keys.includes("customerId")){
      try{ const js = await writeLimit(db.collection("jobs").get()); freshJobs = js.docs.some(d=>{ const x = (typeof d.data==="function" ? d.data() : null)||{}; return x.projectId===p.id; }); }
      catch(e){ console.error("project jobs read failed", e); toast("Couldn't check the project's jobs. Nothing was saved.", "bad"); return; }
    }
    const r = await projTx(p.id, cur=>{
      const fresh = Object.assign({}, cur, {id:p.id});
      if (!can.editProject(fresh)) return {stop:projViewOnly(fresh) ? PROJ_VIEW_ONLY : "This project is no longer in your teams — nothing was saved."};
      if (!projEditable(fresh)) return {stop:"This project was closed or made inactive meanwhile — nothing was saved."};
      /* Both team checks use the FRESH project copy, but who manages which team comes from the local S.teams (may be stale):
         screen-level checks only — the server (security rules, later) must re-check the team managers. */
      if (keys.includes("teamId") && projClearsTeam(fresh, teamId)) return {stop:PROJ_NO_TEAM};
      if (keys.includes("teamId") && projTeamLosesMe(fresh, teamId)) return {stop:PROJ_TEAM_LOSE};
      if (keys.includes("customerId") && (freshJobs || projJobs(p).length)) return {stop:"The paying customer can't be changed once the project has jobs — nothing was saved."};
      const patch = {}; keys.forEach(k=>{ patch[k] = want[k]; }); return {patch};
    });
    if (r.gone){ toast("This project no longer exists.", "bad"); return; }
    if (r.stop){ toast(r.stop, "bad"); return; }
    if (!r.ok) return;
    const cur = r.cur||{}, patch = r.patch||{};
    let rec = projectById(p.id); if (!rec){ rec = {id:p.id}; S.projects.push(rec); }
    Object.keys(rec).forEach(k=>{ if (k!=="id") delete rec[k]; }); Object.assign(rec, cur, patch);
    const parts = [];
    if ("name" in patch) parts.push(`name ${cur.name||"—"} → ${patch.name}`);
    if ("customerId" in patch) parts.push(`paying customer ${custName(cur.customerId)} → ${custName(patch.customerId)}`);
    if ("teamId" in patch) parts.push(`team ${teamName(cur.teamId)} → ${teamName(patch.teamId)}`);
    if ("siteAddress" in patch) parts.push("site address changed");
    if ("notes" in patch) parts.push("notes changed");
    await auditAdd({type:"project", projectId:p.id, what:`Project changed — ${rec.name}: ${parts.join("; ")}.`});
    closeOverlay(); toast("Project saved."); render();
  });
}
