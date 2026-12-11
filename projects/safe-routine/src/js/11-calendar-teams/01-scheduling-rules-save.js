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
  crossTeam:{label:"Moving jobs between teams", def:"owner", opts:{owner:"Owner only", dispatchers:"Dispatchers and Team Leaders too"}},
  unassigned:{label:"Who sees unassigned jobs", def:"team", opts:{team:"Owner + team dispatchers / Team Leaders", office:"Everyone in the office"}},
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

