/* ===================== CALENDAR, TEAMS, COMPANY RULES, SUPERVISION (round 15) =====================
   Calendar: Day (one column per technician), Week (one row per technician, days across), Month (one technician or all)
   and List. Phone: one technician at a time (picker, arrows or swipe). Drag to create / move / resize / reassign with
   Pointer Events (long-press on touch, 15-minute snap, auto-scroll near the edges). The non-drag way (WCAG 2.2 SC 2.5.7):
   tap a job → "Move / Reassign" form; tap an empty slot → "New job here" (or place an unassigned job there).
   Every way of scheduling a job (drag, Move / Reassign, job form, Undo) runs ONE check, schedCheck(): on screen while
   dragging, and again on save after fresh reads (job, teams, company rules, the people involved, all jobs).
   Privacy (owner decision): the owner sees every technician; dispatchers / supervisors only technicians in the teams they
   manage; technicians and Solo only their own calendar. Screen-only until a real login exists.
   Times are the device's local wall-clock time (boxes are placed by hour and minute, never by milliseconds since midnight). */
const CAL_SNAP = 15, CAL_LONG = 420;
const LIC_NEED = ["G3","G2","G1"];
/* R28 / 215/01 s.1(1), s.22 (round 16 C-3): the law's words are "direct" (supervisor on site, close by) and "general"
   (supervisor may be off site but readily available). Old saved "indirect" values are read as "general". */
const SUP_TYPES = {direct:"Direct (supervisor on site, close by)", general:"General (supervisor readily available, may be off site)"};
const supNorm = t=> t==="indirect" ? "general" : t;
/* General supervision: only these G3 task types (215/01 s.22(1), our own short words), and only after the G3's skills are
   signed off by the supervising certificate holder on the TSSA form. Never the first activation of a new or newly converted
   appliance (s.22(2)). */
const GENERAL_TASKS = ["Gas piping / tubing under 2½ in., from the meter or propane service valve to the appliance control valve (install, test, activate, purge; fill in the test tag)",
  "Reactivate a previously installed or converted appliance", "Clean and lubricate an appliance", "Clean, remove or replace a vent connector, venting or draft control device"];
const GENERAL_NOTE = "General supervision (215/01 s.22(1)): the G3 may only do these task types, and only with a signed skills sign-off for that task type: "+GENERAL_TASKS.map((x,i)=>`(${i+1}) ${x}`).join("; ")+". Anything else needs direct supervision. Never the first activation of a new or converted appliance (s.22(2)).";
/* Round 17 (owner decision 5): the same 4 task types as keys — used for the G3's per-task sign-offs (Team) and the job's
   optional "G3 task type". Short labels in our own words (215/01 s.22(1) paras 1–4). */
const G3_TASKS = {piping:"Gas piping / tubing under 2½ in. (meter to appliance valve)", reactivate:"Reactivate an installed or converted appliance", clean:"Clean and lubricate an appliance", vent:"Vent connector, venting or draft control device"};
const g3TaskOk = k=> typeof k==="string" && Object.hasOwn(G3_TASKS, k);
/* The G3's sign-offs, one per task type: [{taskType, at (yyyy-mm-dd), byId, byName}]. An older single sign-off
   (skillsSignOff, no task type) is not counted for any task type — it is shown so the owner can re-enter it per task type. */
const signOffsOf = u=> objList(u?.skillsSignOffs).filter(s=>g3TaskOk(s.taskType) && !!dFromKey(s.at) && typeof s.byId==="string" && !!s.byId);
const signOffFor = (u, task)=> signOffsOf(u).find(s=>s.taskType===task) || null;
/* R39 (Claude's choice after review R39): a sign-off made before the TSSA number was required stays valid; if its signer has no
   number on file now, the office is told ("signer has no TSSA number on file"). New sign-offs need a signer with a number. */
const signerNoTssa = s=>{ const x = s?.byId ? userById(s.byId) : null; return !!x && !tssaOk(x); };
const SIGNER_NO_TSSA = "signer has no TSSA number on file";
const signOffText = u=>{ const l = signOffsOf(u); return l.length ? l.map(s=>`${G3_TASKS[s.taskType]} (${s.at} · ${s.byName||userById(s.byId)?.name||"?"}${signerNoTssa(s)?" — "+SIGNER_NO_TSSA:""})`).join("; ") : "none recorded"; };
const legacySignOff = u=> u?.skillsSignOff?.at ? `older sign-off without a task type: ${u.skillsSignOff.at} · ${u.skillsSignOff.byName||userById(u.skillsSignOff.byId)?.name||"?"} — not counted; enter it per task type` : "";
const FIRST_ACT_TXT = "Includes first activation of a new or converted appliance";
const SUP_CONTACTS = ["Phone call","Video call","Photos sent","Audio message","On site","Other"];
/* Company rules (owner only, Settings → Company rules). def = the default the owner chose. */
const COMPANY_RULES = {
  g3Scope:{label:"G3 on a gas job without valid supervision (R32: named G2/G1 supervisor; general supervision needs the task type and its sign-off)", def:"require", opts:{require:"Require a named G2/G1 supervisor", warn:"Warning only", allow:"Allow"}},
  overlap:{label:"Time overlaps for one technician", def:"warn", opts:{warn:"Warning", block:"Block"}},
  crossTeam:{label:"Moving jobs between teams", def:"owner", opts:{owner:"Owner only", dispatchers:"Dispatchers too"}},
  unassigned:{label:"Who sees unassigned jobs", def:"team", opts:{team:"Owner + team dispatchers", office:"Everyone in the office"}},
  /* R34 (owner decision 6): until the electrical / plumbing rules are configured, only a recorded licence for that trade is checked. */
  tradeLicence:{label:"Electrical / plumbing job assigned to someone with no recorded licence for that trade (type, number, expiry) — R34", def:"warn", opts:{warn:"Warning", block:"Block"}},
};
const RULES_NOTE = "These are company decisions. The company is responsible for its own practice and for following the TSSA / Ontario codes.";
const PRIVACY_NOTE = "Screen-only until real login: this filter hides other calendars on screen but does not protect the data.";
function rulesOf(c){
  const out = {};
  Object.keys(COMPANY_RULES).forEach(k=>{ const v = c && typeof c==="object" ? c[k] : undefined; out[k] = typeof v==="string" && Object.hasOwn(COMPANY_RULES[k].opts, v) ? v : COMPANY_RULES[k].def; });
  return out;
}
const companyRules = ()=> rulesOf(S.config.companyRules);

/* ---- dates (local wall-clock time) ---- */
const pad2 = n=> String(n).padStart(2,"0");
const dKey = d=> `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
function dFromKey(k){ const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(k||"")); if (!m) return null; const d = new Date(+m[1], +m[2]-1, +m[3]); return isNaN(d.getTime()) || d.getDate()!==+m[3] ? null : d; }
const addDays = (d, n)=> new Date(d.getFullYear(), d.getMonth(), d.getDate()+n);
const atMin = (d, min)=> new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(min/60), min%60);
const minOfDay = d=> d.getHours()*60 + d.getMinutes();
const weekStart = d=> addDays(d, -((d.getDay()+6)%7)); /* weeks start on Monday */
const hourLabel = h=> new Date(2000,0,1,h).toLocaleTimeString(undefined,{hour:"numeric"});

/* ---- jobs ---- */
const durOf = j=>{ const n = Number(j?.durationMin); return Number.isInteger(n) && n>=CAL_SNAP && n<=1440 ? n : 60; };
const isGasJob = j=> !!THEMES[j?.requiredTrade]?.gas;
/* Gas licence rules (R32 supervisor, G2+ "left safe" / cancel statements): the gas trade, or a job whose OWN gas records keep
   the gas rules on (C1, jobGasOwn). Refrigeration (no path) without gas records keeps its current handling (owner decision). */
const gasLicRules = j=> isGasJob(j) || jobGasOwn(j);
/* Required licence on a gas job: set by the dispatcher (the app has no job-type → licence list), default G3. */
const needOf = j=> LIC_NEED.includes(j?.requiredLicence) ? j.requiredLicence : "G3";
const endIso = (iso, dur)=>{ const t = ts(iso); return iso && Number.isFinite(t) ? new Date(t+dur*60000).toISOString() : null; };
const supTypeOk = t=> typeof t==="string" && Object.hasOwn(SUP_TYPES, supNorm(t));
const supTypeLabel = t=> supTypeOk(t) ? SUP_TYPES[supNorm(t)] : "type not set";
/* People who may be named as supervisor: active, G2 or G1 with a TSSA number (R39), not Solo (works for themselves) or accountant. */
const supCandidates = ()=> activeUsers().filter(u=>hasLic(u,"G2") && tssaOk(u) && !["solo","accountant"].includes(u.role)).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
/* R32 (round 17): a G3 is a helper — on EVERY gas job a G3 works under a named G2/G1 supervisor. (Name kept from R28.) */
const aboveScope = j=> gasLicRules(j) && !!j.technicianId && licOf(userById(j.technicianId))==="G3";
const supValid = j=>{ const s = j.supervisorId ? userById(j.supervisorId) : null; return !!s && s.active!==false && hasLic(s,"G2") && tssaOk(s) /* R39 */ && s.id!==j.technicianId && supTypeOk(j.supervisionType); };
/* R39: the named supervisor is an active G2/G1 but has no TSSA number (the reason shown instead of "no valid supervisor"). */
const supNoTssa = j=>{ const s = j.supervisorId ? userById(j.supervisorId) : null; return !!s && s.active!==false && hasLic(s,"G2") && !tssaOk(s); };
/* What is wrong with a G3's supervision on this gas job ("" = nothing), the same checks as schedCheck:
   no valid named G2/G1 supervisor (R32), first activation not under direct supervision (s.22(2)), general supervision without
   the job's G3 task type, or without the G3's signed sign-off for that task type (s.22(1)). */
function g3SupIssue(j){
  if (!gasLicRules(j) || !j.technicianId) return "";
  const tech = userById(j.technicianId); if (!tech || licOf(tech)!=="G3") return "";
  const first = !!j.firstActivation;
  if (supNoTssa(j)) return `G3 supervisor ${userById(j.supervisorId).name} has no TSSA certificate number recorded — not a valid supervisor until the owner adds it under Team (R39)`;
  if (!supValid(j)) return first ? "G3 on a first activation without a named G2/G1 direct supervisor (215/01 s.22(2))" : "G3 on a gas job without a valid named G2/G1 supervisor (R32)";
  if (first && supNorm(j.supervisionType)!=="direct") return "first activation of a new or converted appliance: a G3 needs DIRECT supervision, never general (215/01 s.22(2))";
  if (supNorm(j.supervisionType)==="general"){
    if (!g3TaskOk(j.g3Task)) return "general supervision but the job's G3 task type is not set (215/01 s.22(1))";
    if (!signOffFor(tech, j.g3Task)) return `general supervision without the G3's signed sign-off for “${G3_TASKS[j.g3Task]}” (215/01 s.22(1))`;
  }
  return "";
}
const supMissing = j=> !!g3SupIssue(j);
function supText(j){ const s = j.supervisorId ? userById(j.supervisorId) : null; return s ? `${s.name} (${licOf(s)}) · ${supTypeLabel(j.supervisionType)}` : ""; }
/* A-2: the job's team (team of the technician when assigned; kept when the job is unassigned). */
function jobTeamFor(j, techId){
  const cur = j.teamId || null;
  if (!techId){
    if (cur) return cur;
    const t0 = teamsOfTech(j.technicianId); const mine = t0.find(t=>idList(t.managerIds).includes(S.userId));
    return (mine||t0[0])?.id || null;
  }
  const tt = teamsOfTech(techId); if (!tt.length) return null;
  if (cur && tt.some(t=>t.id===cur)) return cur;
  const from = j.technicianId ? teamsOfTech(j.technicianId) : [];
  return (tt.find(t=>from.some(f=>f.id===t.id)) || tt.find(t=>idList(t.managerIds).includes(S.userId)) || tt[0]).id;
}
/* A-5: licence / supervision fields are locked once work started (En route onward) and while in review.
   Only the owner may correct them then, with a reason (logged). */
const WORK_LOCK_STATUSES = ["en_route","arrived","working","completion_review"];
/* Round 17b (W-1): the trade is locked too — switching gas ↔ non-gas changes who may do the safety records and whether a G3
   needs a supervisor. */
const SUP_LOCK_KEYS = ["requiredLicence","supervisorId","supervisionType","firstActivation","g3Task","requiredTrade"];
const supLocked = j=> !!j && WORK_LOCK_STATUSES.includes(j.status);
const SUP_LOCK_MSG = "Trade, required licence and supervision are locked once work has started (and in review). Only the owner can correct them, with a reason.";

/* ---- teams (owner: Settings → Teams) ---- */
const idList = a=> (Array.isArray(a) ? a : []).filter(x=>typeof x==="string");
const teamList = ()=> objList(S.teams).filter(t=>t.active!==false);
const managedTeams = uid=> teamList().filter(t=>idList(t.managerIds).includes(uid));
const teamsOfTech = uid=> teamList().filter(t=>idList(t.memberIds).includes(uid));
const shareTeam = (a, b)=> teamsOfTech(a).some(t=>idList(t.memberIds).includes(b));
/* Technicians this person may see on the calendar (and assign work to). */
function calTechs(){
  const u = me(); if (!u) return [];
  if (isField()) return [u];
  if (S.role==="owner") return fieldUsers();
  if (S.role==="dispatcher" || S.role==="supervisor"){ const ids = new Set(managedTeams(u.id).flatMap(t=>idList(t.memberIds))); return fieldUsers().filter(x=>ids.has(x.id)); }
  return [];
}
const canSeeTech = id=> calTechs().some(u=>u.id===id);
function seesUnassigned(){
  if (S.role==="owner") return true;
  if (S.role==="dispatcher" || S.role==="supervisor") return companyRules().unassigned==="office" || managedTeams(S.userId).length>0;
  return false;
}

/* ---- the one scheduling check ----
   t = {jobId, techId, start (ISO), dur (min), trade, need, equipmentId, supervisorId, supervisionType, fromTechId, teamId, firstActivation, g3Task}
   ctx = {jobs, rules}: fresh copies on save (default: what is loaded). Returns {blocks:[], warns:[], needSup}. */
function schedCheck(t, ctx){
  ctx = ctx||{};
  const jobs = ctx.jobs || S.jobs, rules = ctx.rules || companyRules();
  const blocks = [], warns = [];
  /* PZ3: warnings that a Forward refuses are TAGGED where they are made (their index in warns), never found by their text. */
  const fwdTag = new Set(), warnF = m=>{ fwdTag.add(warns.length); warns.push(m); };
  const s = ts(t.start), dur = Number(t.dur)||60, e = s + dur*60000;
  if (!t.start || !Number.isFinite(s)) blocks.push("Pick a valid date and time.");
  const jRec = t.jobId ? jobs.find(x=>x && x.id===t.jobId) : null, own = jobGasOwn({id:t.jobId||null, gasRecords:jRec?.gasRecords});
  const gas = !!THEMES[t.trade]?.gas || own, need = LIC_NEED.includes(t.need) ? t.need : "G3";
  /* R39 (review R39 S-a): the TSSA checks use the gas-rule path condition (gas path, no path e.g. refrigeration, or own gas records). */
  const tssaJob = ["gas", null].includes(pathOfTrade(t.trade)) || own;
  const tech = t.techId ? userById(t.techId) : null;
  const sup = t.supervisorId ? userById(t.supervisorId) : null;
  let needSup = false;
  if (t.techId){
    if (!tech || tech.active===false) blocks.push("This technician is not on the active team.");
    else {
      /* R29 (owner decision, not configurable): no GAS field job for anyone without G3 or higher. R34 (round 18): gas-rule jobs
         only — no-licence-path jobs need no licence; electrical / plumbing check that trade's recorded licence (company rule). */
      const path = pathOfTrade(t.trade);
      if ((path==="gas" || path===null || own) && !fieldLicOk(tech)) blocks.push(`No licence: ${tech.name} has no G3 or higher gas licence recorded — not allowed gas field work (R29).`);
      /* R39 (owner rule): a gas licence without a TSSA certificate number — no gas-rule job (office assign, calendar, Forward). */
      else if ((path==="gas" || path===null || own) && !tssaOk(tech)) blocks.push(`No TSSA number: ${tech.name} has a ${licOf(tech)} gas licence but no TSSA certificate number recorded — no gas jobs until the owner adds it under Team (R39).`);
      if (tradeLicPath(path)){
        const iss = tradeLicIssue(tech, path, t.start);
        if (iss) (rules.tradeLicence==="block" ? (m=>blocks.push(m)) : warnF)(`Licence: ${tech.name} — ${iss} (R34; ${PATHS[path].label} rules not configured yet${rules.tradeLicence==="block"?" — company rule: block":" — company rule: warning only"}).`);
      }
      /* Assigning to someone this person can't see on the calendar (not in a team they manage). */
      /* Pause build: a technician forwarding their own job (ctx.forward) picks a colleague, not someone on "their" calendar — the
         company's cross-team rule below still applies. */
      /* PZ3 (review W2): only a FIELD forwarder skips it — an office supervisor forwarding for a G3 (g3Proxy) keeps the check. */
      /* PZ4 (Claude's choice after review PZ3): the job's named supervisor acting for their G3 (supOnJob — g3Proxy) may Forward to
         a colleague in ANY team of that technician; outside those teams the check stays. */
      const supFwd = !!ctx.forward && !!t.fromTechId && !!jRec && supOnJob(jRec) && shareTeam(t.fromTechId, t.techId);
      if (t.techId!==t.fromTechId && !(ctx.forward && isField()) && !supFwd && !canSeeTech(t.techId)) blocks.push(`Off-team: ${tech.name} is not in a team you manage.`);
      /* A-2: owner-only rule — the job's own team (kept while unassigned) is checked too, so a job can't leave its team
         through the Unassigned tray. */
      if (t.techId!==t.fromTechId && rules.crossTeam==="owner" && S.role!=="owner"){
        const inJobTeam = !!t.teamId && teamsOfTech(t.techId).some(x=>x.id===t.teamId);
        if (t.fromTechId ? !(shareTeam(t.fromTechId, t.techId) || inJobTeam) : (!!t.teamId && !inJobTeam))
          blocks.push(t.fromTechId ? `Moving between teams: ${userById(t.fromTechId)?.name||"the technician"} and ${tech.name} are not in the same team. Company rule: owner only.`
            : `Moving between teams: ${tech.name} is not in this job's team (${teamList().find(x=>x.id===t.teamId)?.name||"another team"}). Company rule: owner only.`);
      }
      /* Overlaps: open jobs only (closed and canceled jobs don't count). */
      const ovl = Number.isFinite(s) ? jobs.filter(x=>x.id!==t.jobId && x.technicianId===t.techId && !isClosed(x) && !x.canceled && Number.isFinite(ts(x.scheduledAt)) && ts(x.scheduledAt) < e && ts(x.scheduledAt)+durOf(x)*60000 > s) : [];
      /* Pause build (PZ2): a technician forwarding (ctx.forward) is told only that the colleague is busy — never the colleague's
         other job refs or times (need to know). */
      if (ctx.forward){ if (ovl.length) (rules.overlap==="block" ? blocks : warns).push(`Overlap: ${tech.name} is busy at that time${rules.overlap==="block"?" (company rule: block)":""}.`); }
      else ovl.forEach(x=> (rules.overlap==="block" ? blocks : warns).push(`Overlap: ${tech.name} already has ${x.refNumber} ${fmtTime(x.scheduledAt)}–${fmtTime(endIso(x.scheduledAt, durOf(x)))}${rules.overlap==="block"?" (company rule: block)":""}.`));
      if (gas){
        const lic = licOf(tech);
        /* R32 (round 17): a G3 is a helper — every gas job needs a named G2/G1 supervisor, not only jobs above G3 scope. */
        if (lic==="G3"){
          const above = LIC_RANK[need] > LIC_RANK.G3, first = !!t.firstActivation;
          const ok = !!sup && sup.active!==false && hasLic(sup,"G2") && tssaOk(sup) /* R39 */ && sup.id!==tech.id && supTypeOk(t.supervisionType);
          const st = supNorm(t.supervisionType);
          /* The law's limits once a supervisor is named (C-3): first activation only under direct; general needs the job's
             G3 task type and the G3's sign-off for that task type (owner decision 5). */
          const more = [];
          if (ok && first && st!=="direct") more.push(`First activation: a G3 may do the first activation of a new or converted appliance only under DIRECT supervision, never general (215/01 s.22(2)).`);
          if (ok && st==="general" && !first){
            if (!g3TaskOk(t.g3Task)) more.push(`General supervision: set the job's G3 task type (one of the 4 types in 215/01 s.22(1)), or use direct supervision.`);
            else if (!signOffFor(tech, t.g3Task)) more.push(`General supervision: ${tech.name} has no signed sign-off for “${G3_TASKS[t.g3Task]}” (215/01 s.22(1)). Record it under Team, or use direct supervision.`);
            /* R39: an older sign-off still counts; the office is told its signer has no TSSA number on file. */
            else if (signerNoTssa(signOffFor(tech, t.g3Task))) warns.push(`General supervision: the sign-off of ${tech.name} for “${G3_TASKS[t.g3Task]}” — ${SIGNER_NO_TSSA} (made before R39; still counted).`);
          }
          const noSup = first ? `First activation: ${tech.name} is G3 — Supervisor needed: a G2/G1 giving direct supervision (215/01 s.22(2)).`
            : above ? `Licence: ${tech.name} is G3 and this job needs ${need}. Supervisor needed — name a G2/G1 supervisor and the type (R32, company rule).`
            : `Licence: ${tech.name} is G3 (a helper) — Supervisor needed on every gas job: name a G2/G1 supervisor and the type (R32, company rule).`;
          if (rules.g3Scope==="require"){ needSup = true; if (!t.supervisorId) blocks.push(noSup); more.forEach(x=>blocks.push(x)); }
          else {
            if (!ok && rules.g3Scope==="warn" && !first) warnF(`Licence: ${tech.name} is G3 (a helper) and no valid G2/G1 supervisor is named (company rule: warning only, R32).`);
            else if (!ok && first) warnF(`First activation: ${tech.name} is G3 — a G2/G1 giving direct supervision is needed (215/01 s.22(2)).`);
            /* PZ3 (Claude's choice after review PZ2): a Forward to a G3 needs a valid named supervisor, whatever the company G3
               setting (with "allow" there is no warning at all). */
            else if (!ok && ctx.forward) blocks.push(`Licence: ${tech.name} is G3 (a helper) and this job has no valid G2/G1 supervisor named — a Forward to a G3 needs one (company rule).`);
            more.forEach(x=>warnF(x));
          }
        } else if (lic!=="none" && LIC_RANK[lic] < LIC_RANK[need]) warnF(`Licence: ${tech.name} is ${lic}; this job is set to need ${need}.`);
      }
      /* PZ3: the trade mismatch and an expired credential are tagged (kinds — techWarnings) and refuse a Forward.
         PZ4 (Claude's choice after review PZ3): only an expired credential that matters for the job refuses it — on a gas-rule
         job the gas certificate ("credgas", see techWarnings); the trade licence of an electrical / plumbing job is the R34
         check above (tagged). Other expired cards (e.g. first aid) stay warnings. The trade is one value per person (u.trade).
         R39 round: the credential's type decides — on a gas-rule job an expired "Gas certificate" refuses a Forward, "Other" only
         warns; on an electrical / plumbing job an expired "Trade licence" refuses it (tagged like the R34 trade licence check).
         An untyped (older) credential keeps the PZ5 safe side on gas jobs: its name guess, and unknown ("credunk") refuses. */
      const tradeJob = tradeLicPath(pathOfTrade(t.trade)) && !gas;
      const kinds = []; techWarnings(t.techId, t.start, t.trade, t.jobId, {noClash:true, kinds}).forEach((w, i)=> (kinds[i]==="trade" || ((kinds[i]==="credgas" || kinds[i]==="credunk") && gas) || (kinds[i]==="credtrade" && tradeJob)) ? warnF(w) : warns.push(w));
    }
  } else if (t.fromTechId && rules.crossTeam==="owner" && S.role!=="owner" && !t.teamId && !teamsOfTech(t.fromTechId).length)
    blocks.push("Unassigning: this job's team is unknown (its technician is in no team). Company rule for moving jobs between teams: owner only — ask the owner.");
  if (t.supervisorId){
    if (!sup || sup.active===false || !hasLic(sup,"G2") || ["solo","accountant"].includes(sup.role)) blocks.push("Supervisor needed: the supervisor must be an active G2 or G1 on the team.");
    /* R39: the named supervisor of a gas-rule job needs the TSSA number too (naming them is assigning them to the job). */
    else if (tssaJob && !tssaOk(sup)) blocks.push(`Supervisor needed: ${sup.name} has no TSSA certificate number recorded — not as supervisor on a gas job until the owner adds it under Team (R39).`);
    else {
      if (t.techId && sup.id===t.techId) blocks.push("The technician can't be their own supervisor.");
      if (!supTypeOk(t.supervisionType)) blocks.push("Choose the supervision type: direct (on site) or general (readily available).");
      if (gas && LIC_RANK[licOf(sup)] < LIC_RANK[need]) warnF(`Supervisor ${sup.name} is ${licOf(sup)}; this job is set to need ${need}. Check they may supervise it.`);
    }
  } else if (t.supervisionType && supTypeOk(t.supervisionType) && !needSup) warns.push("A supervision type is set but no supervisor is named.");
  /* Equipment hint (rule R9, not yet checked): over 400,000 BTU/h needs a G1. A hint only — the dispatcher decides. */
  if (gas && t.equipmentId){
    const b = equipmentBtuh(equipmentById(t.equipmentId));
    if (b!==null && b>400000){
      if (need!=="G1") warns.push("This appliance is rated over 400,000 BTU/h. Rule R9 (not yet checked): above that a G1 is needed — consider “Requires licence: G1”.");
      if (tech && !hasLic(tech,"G1")) warns.push(`${tech.name} is not a G1 and the appliance is over 400,000 BTU/h (R9, not yet checked).`);
    }
  }
  /* Pause build (owner choice after review): a Forward is refused for ANY licence mismatch — also what the company rules set to
     "warning only" (G3 without a supervisor, trade licence R34, a licence below the job's need, first activation / general
     supervision limits) and (PZ3, Claude's choice after fix round PZ2) the technician's trade not fitting, an expired credential
     (PZ4: only the gas certificate on a gas-rule job) and a named supervisor whose licence is below the job's need. These are the TAGGED warnings (warnF). R9 (over 400,000 BTU/h)
     stays a warning while "Not checked". The office reassign keeps its own behaviour (warnings stay warnings). */
  if (ctx.forward){ const keep = [];
    warns.forEach((w, i)=> (fwdTag.has(i) ? blocks : keep).push(w)); warns.length = 0; keep.forEach(w=>warns.push(w)); }
  return {blocks, warns, needSup};
}
const checkInput = (j, p)=> Object.assign({jobId:j.id, techId:j.technicianId||null, start:j.scheduledAt, dur:durOf(j), trade:j.requiredTrade, need:needOf(j), equipmentId:j.equipmentId||null, supervisorId:j.supervisorId||null, supervisionType:j.supervisionType||null, fromTechId:j.technicianId||null, teamId:j.teamId||null, firstActivation:!!j.firstActivation, g3Task:j.g3Task||null}, p||{});
/* Only the supervisor part is missing or wrong: the Move / Reassign form opens so it can be fixed there. */
const SUP_BLOCK = /^(Licence: .* Supervisor needed|First activation|General supervision|Supervisor needed|Choose the supervision type|The technician can't be their own supervisor)/;
const supOnlyBlocks = chk=> chk.blocks.length>0 && chk.blocks.every(b=>SUP_BLOCK.test(b));

/* Fresh reads before a scheduling save: company rules, teams, the people involved and every job (for overlaps).
   null (with a toast) if something can't be read — then nothing is saved. */
async function calFresh(userIds){
  try{
    const [cfg, tms, js] = await Promise.all([db.doc("app/config").get(), db.collection("teams").get(), db.collection("jobs").get()]);
    if (cfg && cfg.exists) S.config.companyRules = (cfg.data()||{}).companyRules;
    mergeList("teams", tms.docs);
    for (const id of [...new Set((userIds||[]).filter(Boolean))]){
      const u = userById(id);
      if (u && !(await freshMe(u, {quiet:true, noRender:true}))){ toast(`Couldn't check the latest record of ${u.name||"a person on this job"}. Nothing was saved.`, "bad"); return null; }
    }
    if (!me()){ toast("Choose who you are first.", "bad"); return null; }
    const jobs = js.docs.filter(d=>SAFE_ID.test(String(d.id))).map(d=>Object.assign({id:d.id}, d.data()));
    return {rules:companyRules(), jobs};
  }catch(e){ console.error(e); toast("Couldn't check the latest schedule, teams and company rules. Nothing was saved.", "bad"); return null; }
}
async function auditAdd(rec){
  const r = Object.assign({at:now(), by:me()?.name||ROLE_LABELS[S.role], byId:S.userId||null}, rec);
  const id = await addDoc("auditlog", r, "Saved, but the audit log entry couldn't be recorded.");
  if (id) S.auditlog.push(Object.assign({id}, r));
  return !!id;
}
/* Timeline + notice when the named supervisor changes (calendar and job form). */
async function logSupervision(j, before){
  const who = me()?.name||ROLE_LABELS[S.role], s = j.supervisorId ? userById(j.supervisorId) : null;
  await logEvent(j.id, "supervision", {note: s ? `Supervisor named: ${s.name} (${licOf(s)}) — ${supTypeLabel(j.supervisionType)}. Set by ${who}.` : `Supervisor removed (was ${userById(before.supervisorId)?.name||"—"}). By ${who}.`, supervisorId:j.supervisorId||null, supervisionType:j.supervisionType||null});
  if (s && s.id!==S.userId && (before.supervisorId!==s.id || before.supervisionType!==j.supervisionType))
    await notify(`You are the named ${supNorm(j.supervisionType)==="direct"?"direct (on site)":"general"} supervisor for ${j.refNumber} — ${userById(j.technicianId)?.name||"unassigned"}, ${fmtDate(j.scheduledAt)}. It is on your calendar.`, {toUser:s.id, jobId:j.id});
  if (before.supervisorId && before.supervisorId!==j.supervisorId && before.supervisorId!==S.userId) await notify(`You are no longer the supervisor for ${j.refNumber}.`, {toUser:before.supervisorId, jobId:j.id});
}

/* ---- saving a move (drag, Move / Reassign form, Undo) ----
   Optimistic: the calendar shows the new place at once (CAL_PENDING); if a check or the save fails it goes back. */
let CAL_DRAG = null, CAL_PTR = null, CAL_SUPPRESS = 0;
const CAL_PENDING = new Map();
const calView = j=> CAL_PENDING.has(j.id) ? Object.assign({}, j, CAL_PENDING.get(j.id)) : j;
function calRedraw(){ if (S.view.tab==="calendar" && !S.view.jobId && me()) renderMain(); }
const SCHED_KEYS = ["technicianId","scheduledAt","durationMin","requiredLicence","supervisorId","supervisionType","firstActivation","g3Task"];
function calMove(j, target, opts){
  /* Calendar moves (drag, Move / Reassign, Undo): online only (offline round 1). Nothing is moved on screen. */
  if (needSignal()) return Promise.resolve(false);
  CAL_PENDING.set(j.id, target); calRedraw();
  const run = withBusy(document.createElement("button"), ()=>calMoveSave(j, target, opts||{}));
  return run().finally(()=>{
    CAL_PENDING.delete(j.id);
    if (S.view.tab==="calendar" && !S.view.jobId) calRedraw();
    else if (!hasDraft($("#main")) && !$("#overlays").children.length) render();
    renderSide(); renderTabbar();
  });
}
function calMoveSave(j, target, opts){
  return once("move:"+j.id, async ()=>{
    if (!(await freshJob(j, OPEN_STATUSES))) return false;
    if (!jobGate(j, can.editJob)) return false;
    const before = {}; SCHED_KEYS.forEach(k=> before[k] = k==="durationMin" ? durOf(j) : k==="firstActivation" ? !!j.firstActivation : (j[k]??null));
    const tgt = Object.assign({}, before, target);
    if (isSolo() && tgt.technicianId!==S.userId){ toast("Solo: your jobs are always yours — nothing was changed.", "bad"); return false; }
    if (j.status==="completion_review" && tgt.technicianId!==before.technicianId){ toast("The technician can't be changed while the job is waiting for review. Send it back first.", "bad"); return false; }
    const d0 = validDate(tgt.scheduledAt); if (!d0){ toast("Pick a valid date and time — nothing was changed.", "bad"); return false; }
    const fr = await calFresh([tgt.technicianId, tgt.supervisorId, before.supervisorId]); if (!fr) return false;
    if (!jobGate(j, can.editJob)) return false;
    const data = {};
    SCHED_KEYS.forEach(k=>{
      const a = before[k], b = tgt[k]??null;
      const same = k==="scheduledAt" ? ts(a)===ts(b) : k==="requiredLicence" ? (gasLicRules(j) ? needOf({requiredLicence:a})===needOf({requiredLicence:b}) : true)
        : k==="supervisionType" ? String(supNorm(a)??"")===String(supNorm(b)??"") : k==="firstActivation" ? !!a===!!b : String(a??"")===String(b??"");
      if (!same) data[k] = k==="durationMin" ? Number(b) : k==="firstActivation" ? !!b : b;
    });
    /* A-5: licence / supervision locked once work started (fresh status) — owner only, with a reason. */
    const lockHit = SUP_LOCK_KEYS.filter(k=>k in data);
    if (lockHit.length && supLocked(j)){
      if (S.role!=="owner"){ toast(SUP_LOCK_MSG+" Nothing was saved.", "bad"); return false; }
      if (!String(opts.reason||"").trim()){ toast("Give a reason for correcting the licence / supervision after work started. Nothing was saved.", "bad"); return false; }
    }
    const chk = schedCheck(checkInput(j, {techId:tgt.technicianId||null, start:tgt.scheduledAt, dur:tgt.durationMin, need:tgt.requiredLicence, supervisorId:tgt.supervisorId||null, supervisionType:tgt.supervisionType||null, firstActivation:!!tgt.firstActivation, g3Task:tgt.g3Task||null}), fr);
    if (chk.blocks.length){
      toast("Not saved — "+chk.blocks[0]+(supOnlyBlocks(chk) && !opts.form ? " Use Move / Reassign to fix the supervision." : ""), "bad");
      return false;
    }
    if (!Object.keys(data).length) return true;
    /* A-2: the job's team follows the technician (kept when unassigned). */
    if ("technicianId" in data){ const nt = jobTeamFor(j, data.technicianId); if (nt!==(j.teamId||null)) data.teamId = nt; }
    if ("technicianId" in data && before.technicianId) data.lastTechId = before.technicianId; /* R39g: see the job form */
    if (!(await writeDoc("jobs/"+j.id, data, true))){ toast(`${j.refNumber} was put back where it was.`, "bad"); return false; }
    Object.assign(j, data);
    /* Pause build (PZ2 W6): the hand-over time on the CURRENT server copy, after the reassign (see pzHandOver). */
    if ("technicianId" in data) await pzHandOver(j, data.technicianId);
    /* Review R39d S5: an open cancel request / a waiting office cancel goes to the new technician (fixed id). */
    if ("technicianId" in data) await ocxHandOver(j);
    const who = me()?.name||ROLE_LABELS[S.role], parts = [];
    if ("scheduledAt" in data) parts.push(`time ${fmtDate(before.scheduledAt)} → ${fmtDate(j.scheduledAt)}`);
    if ("durationMin" in data) parts.push(`length ${before.durationMin} → ${j.durationMin} min`);
    if ("technicianId" in data) parts.push(`technician ${userById(before.technicianId)?.name||"Unassigned"} → ${userById(j.technicianId)?.name||"Unassigned"}`);
    if ("requiredLicence" in data) parts.push(`requires licence ${needOf({requiredLicence:before.requiredLicence})} → ${needOf(j)}`);
    if ("firstActivation" in data) parts.push(`first activation ${j.firstActivation?"ticked":"unticked"}`);
    if ("g3Task" in data) parts.push(`G3 task type ${G3_TASKS[before.g3Task]||"—"} → ${G3_TASKS[j.g3Task]||"—"}`);
    if (lockHit.length && supLocked(j)) parts.push(`owner correction after work started — reason: ${String(opts.reason).trim()}`);
    if (parts.length) await logEvent(j.id, "moved", {note:`${opts.undo?"Undo":opts.form?"Move / Reassign":"Calendar"}: ${parts.join("; ")} (by ${who})`});
    if ("supervisorId" in data || "supervisionType" in data) await logSupervision(j, before);
    if (lockHit.length && supLocked(j)) await auditAdd({type:"job_lock_override", jobId:j.id, what:`${j.refNumber}: licence / supervision corrected after work started (${lockHit.join(", ")}). Reason: ${String(opts.reason).trim()}`});
    if ("technicianId" in data){
      if (j.technicianId) await notify(`You've been assigned ${j.refNumber} (${fmtDate(j.scheduledAt)}).`, {toUser:j.technicianId, jobId:j.id});
      if (before.technicianId) await notify(`${j.refNumber} was moved off your schedule.`, {toUser:before.technicianId, jobId:j.id});
    } else if (j.technicianId && ("scheduledAt" in data || "durationMin" in data)) await notify(`${j.refNumber} was moved to ${fmtDate(j.scheduledAt)} (${durOf(j)} min).`, {toUser:j.technicianId, jobId:j.id});
    if (j.supervisorId && j.supervisorId===before.supervisorId && j.supervisorId!==S.userId && ("scheduledAt" in data || "technicianId" in data)) await notify(`${j.refNumber}, which you supervise, was moved: ${fmtDate(j.scheduledAt)}, ${userById(j.technicianId)?.name||"unassigned"}.`, {toUser:j.supervisorId, jobId:j.id});
    const where = `${userById(j.technicianId)?.name||"Unassigned"}, ${fmtDate(j.scheduledAt)}`;
    const warn = chk.warns.length ? ` Warning: ${chk.warns[0]}` : "";
    if (opts.undo) toast(`Undone — ${j.refNumber} is back: ${where}.${warn}`);
    else {
      const back = {}; Object.keys(data).forEach(k=>{ if (SCHED_KEYS.includes(k)) back[k] = before[k]; });
      toastAction(`${"technicianId" in data ? "Reassigned" : "Moved"} ${j.refNumber} → ${where}.${warn}`, "Undo", ()=>calMove(j, back, {undo:true, reason:opts.reason ? "Undo of: "+opts.reason : ""}));
    }
    return true;
  });
}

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
  list.forEach(j=>{ const v = calView(j);
    trl.appendChild(el(`<div class="ctray${CAL_PENDING.has(j.id)?" pending":""}" tabindex="0" role="button" data-id="${esc(j.id)}" ${calCanDrag(j)?"data-drag":""} aria-label="${esc(`${j.refNumber}, unassigned, ${fmtDate(v.scheduledAt)}. Open to assign.`)}"><b>${esc(j.refNumber)}</b><span>${esc(fmtDate(v.scheduledAt))} · ${durOf(v)} min</span><span>${pathBadge(j)} ${esc(custView(j).name)}${gasLicRules(j)?" · needs "+esc(needOf(j)):""}</span></div>`)); });
  return t;
}
function calEvEl(it, place){
  const j = it.j, v = it.v, t = userById(v.technicianId), cv = custView(j);
  const drag = !it.sup && calCanDrag(j);
  const hz = jobHazards(j).length, miss = supMissing(v);
  const flagWhy = [miss?g3SupIssue(v):"", hz?"open red tag":"", jobTechNoTssa(v)?ASSIGN_NO_TSSA.toLowerCase():""].filter(Boolean).join(", ");
  const st = calJobC(j), pend = CAL_PENDING.has(j.id);
  const end = endIso(v.scheduledAt, durOf(v));
  const label = `${j.refNumber}, ${pathLabel(jobPath(j))} path, ${fmtTime(v.scheduledAt)} to ${fmtTime(end)}, ${calJobLabel(j)}, ${cv.name||"no customer"}, ${it.sup ? "supervised job (can't be moved), technician "+(t?.name||"not named") : (t?.name||"unassigned")}${isPaused(j)?", paused":""}${flagWhy?", "+flagWhy:""}${pend?", saving":""}`;
  const style = place ? `top:${place.top}px;height:${place.h}px;left:calc(${place.left}% + 2px);width:calc(${place.w}% - 4px);` : "";
  return el(`<div class="cev${it.sup?" sup":""}${isClosed(j)?" closed":""}${flagWhy?" flag":""}${pend?" pending":""}" data-id="${esc(j.id)}" ${drag?"data-drag":""} ${it.sup?"data-sup":""} tabindex="0" role="button" aria-label="${esc(label)}" title="${esc(label)}" style="--c:var(--${st});${style}">
    <span class="cevh"><b>${esc(j.refNumber)}${pathBadge(j)}</b>${calStDot(j)}</span><span>${esc(fmtTime(v.scheduledAt))}–${esc(fmtTime(end))}${isPaused(j)?" · Paused":""}</span><span>${esc(cv.name)}</span>${jobTechNoTssa(v)?`<span data-technotssa style="color:var(--bad);font-weight:650">No TSSA no. — reassign</span>`:""}${it.sup?`<span>Supervising ${esc(t?.name||"")}</span>`:gasLicRules(j)&&v.supervisorId?`<span>Sup.: ${esc(firstName(userById(v.supervisorId)?.name))}</span>`:""}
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
        <span class="x"><b>${esc(j.refNumber)}</b> ${pathBadge(j)} · ${esc(custView(j).name)}${isClosed(j)?` <span class="pill slate">Closed</span>`:""}${supMissing(v)?` <span class="pill bad">Supervisor needed</span>`:""}<span>${it.un?`<span class="pill warn">Unassigned</span>`:esc(t?.name||"")}${it.sup?" · you supervise":""}${gasLicRules(j)?" · needs "+esc(needOf(v)):""}${v.supervisorId?" · supervisor "+esc(supText(v)):""}</span><span>${esc(custView(j).address)}</span></span>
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
    <div class="callout">${icon("lock","sm")}<div><b>Who sees which calendar.</b> The owner sees every technician. Dispatchers and supervisors see only the technicians in the teams they manage. Technicians and Solo see only their own calendar (not configurable). ${esc(PRIVACY_NOTE)}</div></div>
    <div><button type="button" class="btn primary" id="newTeam">${icon("plus","sm")} New team</button></div><div class="grid g2" id="tl"></div></div>`);
  $("#newTeam", head).addEventListener("click", ()=>teamForm());
  const tl = $("#tl", head);
  if (!list.length) tl.appendChild(el(`<div class="card">${emptyState("users","No teams yet. Dispatchers and supervisors see no technicians until they manage a team.")}</div>`));
  list.forEach(t=>{
    const names = ids=> idList(ids).map(id=>userById(id)).filter(Boolean);
    const c = el(`<div class="card" style="${t.active===false?"opacity:.55":""}"><div class="row between"><b>${esc(t.name||"(no name)")}</b><button type="button" class="btn ghost sm" aria-label="Edit team">${icon("pencil","sm")}</button></div>
      <div class="hint mt">Technicians</div><div class="row wrap" style="margin-top:4px">${names(t.memberIds).map(u=>`<span class="pill nodot info">${esc(u.name)}</span>`).join("")||`<span class="hint">None</span>`}</div>
      <div class="hint mt">Managers (dispatchers / supervisors)</div><div class="row wrap" style="margin-top:4px">${names(t.managerIds).map(u=>`<span class="pill nodot violet">${esc(u.name)}</span>`).join("")||`<span class="hint">None</span>`}</div>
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
