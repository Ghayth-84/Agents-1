/* ------------------------------ LOOKUPS & PERMISSIONS ------------------------------ */
const userById = id=> S.users.find(u=>u.id===id);
const customerById = id=> S.customers.find(c=>c.id===id);
const equipmentById = id=> S.equipment.find(e=>e.id===id);
const jobById = id=> S.jobs.find(j=>j.id===id);
/* The person using this device. null when no one is chosen, or the account is turned off / has an unknown role. */
function me(){ const u = userById(S.userId); return u && u.active!==false && ROLE_LABELS[u.role] ? u : null; }
/* Re-read a user's record (default: the current user) in place, so a licence lowered or an account turned off on another
   device is seen before an action. true = read (or no user to read); false (with a toast) = stop.
   For the current user it also acts on the result: turned off, missing or unknown role → back to the person picker;
   role changed → the role is updated, the page redrawn and the action refused (so it is checked again with the new role);
   licence changed → the page is redrawn. opts.quiet: no toasts (also no refusal for a role change); opts.noRender: caller redraws.
   opts.once: skip the read if this action already re-read the current user (requireMe at the button press / submit). */
let ME_READ_N = -1;
/* true when the last requireMe failed only because the server couldn't be reached (not a refusal). Set only by requireMe,
   from its own read (opts.net token), just before it returns — read it right after the call. */
let ME_NET_FAIL = false;
async function freshMe(u, opts){
  opts = opts||{};
  u = u || userById(S.userId); if (!u) return true;
  if (opts.once && BUSY_N && ME_READ_N===ACTION_N && u.id===S.userId) return true;
  const self0 = u.id===S.userId;
  let snap;
  try{ snap = await db.doc("users/"+u.id).get(); }
  catch(e){ console.error(e); if (self0 && opts.net) opts.net.fail = true; if (!opts.quiet) toast("Couldn't reach the server to check your account (licence and role). Check your connection and try again.","bad"); return false; }
  const self = u.id===S.userId;
  if (!snap || !snap.exists){
    S.users = S.users.filter(x=>x.id!==u.id);
    if (self){ lsRemove("sr_user"); dropMe(GONE_MSG, GONE_MSG); } else if (!opts.quiet) toast("This user record no longer exists. Choose who you are again.","bad");
    return false;
  }
  const sig = x=> [x.role, licOf(x), x.active!==false].join("|"), before = sig(u);
  const data = snap.data() || {};
  const id = u.id; Object.keys(u).forEach(k=>{ if (k!=="id") delete u[k]; }); Object.assign(u, data, {id}); normalizeUser(u);
  if (!self) return true;
  if (u.active===false || !ROLE_LABELS[u.role]){ dropMe(OFF_MSG, OFF_PICK_MSG); return false; }
  const roleChanged = S.role!==u.role;
  if (roleChanged){ S.role = u.role; lsSet("sr_role", u.role); }
  /* A quiet read must not use up a role change: the next action (requireMe) is refused once so the person sees it. */
  if (roleChanged) S.roleChangedPending = opts.quiet ? u.role : null;
  /* A refused action after a role change also closes any open form: it was drawn for the old role. */
  const hadForm = roleChanged && !opts.quiet && closeFormsForRole();
  if (!opts.noRender && (roleChanged || sig(u)!==before)){
    /* Don't wipe text the user has started typing: redraw the side and offer a refresh (a role change on a non-quiet
       read is a refused action, so the page is redrawn for the new role). */
    if ((roleChanged && !opts.quiet) || !hasDraft($("#main"))) render(); else { renderSide(); renderTabbar(); showRefreshHint(); }
  }
  if (roleChanged && !opts.quiet){ toast(roleChangedMsg(u.role, hadForm),"bad"); return false; }
  return true;
}
const OFF_MSG = "Your account is turned off. Choose who you are again.";
const OFF_PICK_MSG = "Your account is turned off. Pick who is using this device.";
const GONE_MSG = "Your user record no longer exists. Pick who is using this device.";
/* The current account can no longer be used here: say why, close any open form and show the person picker. */
/* A red tag page that is open stays open (kept) so nothing typed is lost; it can't be saved until a person is chosen. */
function dropMe(msg, pickMsg){ toast(msg, "bad"); clearOverlays(true); restoreUser(pickMsg); }
/* Start of every write action: a person must be chosen, and their record is re-read once (freshMe acts on changes). */
async function requireMe(){
  ME_NET_FAIL = false;
  if (!userById(S.userId)){ toast("Choose who you are first.","bad"); return false; }
  const net = {fail:false};
  if (!(await freshMe(null, {net}))){ ME_NET_FAIL = net.fail; return false; }
  ME_NET_FAIL = false;
  if (!me()){ toast("Choose who you are first.","bad"); return false; }
  if (S.roleChangedPending){
    const r = S.roleChangedPending; S.roleChangedPending = null;
    toast(roleChangedMsg(r, closeFormsForRole()),"bad");
    if (hasDraft($("#main"))) showRefreshHint(); else render();
    return false;
  }
  ME_READ_N = ACTION_N;
  return true;
}
/* R27 (owner decision 2, round 18b): R27 applies to Solo GAS work only. A Solo user may work on no-licence-path jobs without
   any licence, and on electrical / plumbing jobs under the same trade-licence company rule as anyone (warning by default).
   GAS-rule jobs (gas path, or no path e.g. refrigeration) need a fresh G2/G1 licence and a contractor registration.
   j = the job (or {requiredTrade}) the action is on; no job = not gas work (customers, expenses, van…). Call right after
   requireMe (which re-reads the user). Every job write also checks it in freshJob.
   Owner rule: red tag writes are NEVER blocked by this — they have their own licence/role checks (G2+ to record, R32). */
const soloGasBlocked = (u, j)=> !!u && u.role==="solo" && !soloEligible(u) && !!j && gasRules(j);
const soloJobOk = j=> !soloGasBlocked(me(), j);
function soloGate(j){
  if (typeof j==="function") j = j();
  const u = me();
  if (soloGasBlocked(u, j)){ toast(SOLO_REFUSE+" "+soloWhy(u),"bad"); renderSide(); renderMain(); return false; }
  return true;
}
/* Closes any open form or box. Returns true only if a real form was closed — not the More sheet, a photo view or the
   notifications list. A red tag page (kept overlay) is never closed here: it stays open with everything typed in it. */
function closeFormsForRole(){
  const had = [...$("#overlays").children].some(c=> !c._keep && !c.classList.contains("sheet") && !!c.querySelector("input:not([type=file]),textarea,select,canvas"));
  clearOverlays(true); return had;
}
const keptFormOpen = ()=> [...$("#overlays").children].some(c=>c._keep);
const roleChangedMsg = (r, hadForm)=> `Your role was changed to ${ROLE_LABELS[r]||r} on another device. ${hadForm ? "Your form was closed; check the page and try again." : "Check the page, then try again."}${keptFormOpen()?" Your red tag entries are still open — nothing in them was lost.":""}`;
/* Role-gated actions: after requireMe, check the (fresh) role still allows it — the page may be from before a role change. */
function roleGate(ok, msg){ if (ok) return true; toast(msg, "bad"); clearOverlays(); render(); return false; }
/* Job writes: after freshJob (fresh status and technician), check this person may still do it — the job may have been
   reassigned or closed, or the role changed, since the page or form was drawn. pred defaults to can.fieldWork. */
function jobGate(j, pred){
  const ok = (pred||can.fieldWork)(j);
  return roleGate(ok, isClosed(j) ? "This job is closed — nothing was saved." : ocxIsOffice(j) ? OCX_STOP_MSG : soloGasBlocked(me(), j) ? SOLO_REFUSE+" "+soloWhy(me()) : (isField() && j.technicianId!==S.userId) ? "This job is no longer assigned to you."
    : !jobInScope(j) ? "This job is outside your teams — nothing was saved."
    : tradeLicBlockIssue(me(), j) && (!pred || pred===can.fieldWork || pred===can.advance) ? tradeLicBlockMsg(me(), j)
    : (!fieldOk(me(), j) && (!pred || pred===can.fieldWork || pred===can.advance)) ? (fieldLicOk(me()) && !tssaOk(me()) ? tssaMsg(me())+" Nothing was saved." : FIELD_LIC_MSG) : "Your role can't make this change on this job.");
}
const fieldRoles = ["technician","solo"];
/* R29 (owner decision): G3 is the minimum for GAS field work — technician, Solo, or a supervisor / owner doing field work.
   Without G3+ (licence "none"): no gas field jobs, field work, readings, notes as work, red tags, safety records or statements.
   Office roles may use the app without a licence. Not configurable. Checked after requireMe re-reads the person.
   R34 (round 18): R29 applies to gas-path jobs only (and to jobs with no path, e.g. refrigeration — handling unchanged).
   A person with no gas licence may do no-licence-path work, and electrical / plumbing work (warning if that licence is missing). */
const FIELD_LIC_MSG = "Not allowed gas field work until a G3 (or higher) gas licence is recorded (R29) — nothing was saved.";
const fieldLicOk = u=> !!u && hasLic(u, "G3");
/* W1 (round 18c): company rule tradeLicence "block" applies at work time too — on an electrical / plumbing job (no gas rules)
   the person doing the work needs that trade's licence recorded (type, number, expiry not passed today). "warn": shown on the
   job only (pathNoteEl). u = the fresh person (requireMe / freshMe). */
const tradeLicBlockIssue = (u, j)=>{ const p = jobPath(j); return !!u && !!j && !gasRules(j) && tradeLicPath(p) && companyRules().tradeLicence==="block" ? tradeLicIssue(u, p) : ""; };
const tradeLicBlockMsg = (u, j)=> `Company rule: ${PATHS[jobPath(j)].label.toLowerCase()} work needs that licence recorded — ${u?.name||"you"}: ${tradeLicBlockIssue(u, j)}. Ask the owner to record it under Team (R34). Nothing was saved.`;
/* Field work on this job: the R29 G3 minimum on gas-rule jobs only. No job given → the gas rule (strict).
   R39 (Claude's choice after the build): on a gas-rule job also the TSSA number — no field work at all without it. */
const fieldOk = (u, j)=> !!u && (j && !gasRules(j) ? !tradeLicBlockIssue(u, j) : fieldLicOk(u) && tssaOk(u));
const noFieldFlag = u=> !!u && (fieldRoles.includes(u.role) || u.role==="supervisor") && !fieldLicOk(u);
const NO_FIELD_TXT = "No gas licence — no gas field work until a G3 is recorded";
/* R27 (owner decision): Solo (self-employed) GAS work = fresh gas licence G2 or G1 AND a contractor registration (province +
   number). A G3 or unlicensed Solo can never do gas work. Round 18b (owner decision 2): R27 is for gas work only — a Solo user
   without it may still work on no-licence / electrical / plumbing jobs. Checked on every Solo action on a gas-rule job except
   red tags (soloGate / freshJob, after requireMe re-reads the user). */
const SOLO_REFUSE = "Solo (self-employed) gas work is only for a G2 or G1 with a contractor registration (R27) — nothing was saved.";
function soloWhy(u){
  if (!u) return "Choose who you are first.";
  if (!hasLic(u, "G2")) return licOf(u)==="G3" ? "A G3 can do gas work only under an employer, not as Solo." : "A G2 or G1 gas licence is needed for gas work.";
  if (!tssaOk(u)) return "The TSSA certificate number is missing (R39)."; /* Claude's choice after review R39 (P4) */
  if (!PROVINCES.includes(u.contractorProvince)) return "The contractor registration province is missing.";
  if (!String(u.contractorRegNumber||"").trim()) return "The contractor registration number is missing.";
  return "";
}
const soloEligible = u=> !!u && !soloWhy(u);
const isSolo = ()=> S.role==="solo";
const isField = ()=> fieldRoles.includes(S.role);
const activeUsers = ()=> S.users.filter(u=>u.active!==false);
/* People a job can be assigned to by the office (a Solo user works for themselves, so is not listed). */
const fieldUsers = ()=> activeUsers().filter(u=>u.role==="technician");
function sub(jobId){ return S.jobSub[jobId] || emptySub(); }
function isClosed(j){ return j.status==="completed"; }
/* Team privacy (owner decision, round 16 A-3). One scope for every list and permission: the owner (and the accountant, for
   expenses and reports) sees every job; a dispatcher / supervisor only jobs of technicians in the teams they manage, unassigned
   jobs of those teams (company rule "Who sees unassigned jobs") and jobs they are the named supervisor of (outside their teams:
   no office edits, but a G2/G1 named supervisor has the job-level powers of supOnJob — R33); technicians and Solo only their
   own (plus, as named G2/G1 supervisor, that job — supOnJob). Screen-only until a real login exists (PRIVACY_NOTE). */
function techInScope(id){
  if (!id) return false;
  if (S.role==="owner" || S.role==="accountant") return true;
  if (isField()) return id===S.userId;
  if (S.role==="dispatcher" || S.role==="supervisor") return managedTeams(S.userId).some(t=>idList(t.memberIds).includes(id));
  return false;
}
function unassignedInScope(j){
  if (S.role==="owner" || S.role==="accountant") return true;
  if (S.role!=="dispatcher" && S.role!=="supervisor") return false;
  if (companyRules().unassigned==="office") return true;
  const mine = managedTeams(S.userId); if (!mine.length) return false;
  return !j.teamId || mine.some(t=>t.id===j.teamId);
}
/* In the teams this person manages (may change it when the role allows). */
const jobInTeamScope = j=> !!j && (j.technicianId ? techInScope(j.technicianId) : unassignedInScope(j));
/* May see it (team scope, or the named supervisor — job-level powers only through supOnJob, R33). */
const jobInScope = j=> !!j && (jobInTeamScope(j) || (!!S.userId && j.supervisorId===S.userId));
function visibleJobs(){
  if (isField()) return S.jobs.filter(j=>j.technicianId===S.userId);
  return S.jobs.filter(jobInScope);
}
/* ---- Customer details: who sees what (privacy build P1 — owner decisions P2–P8, Dec 2026). ONE helper for every screen. ----
   Office (owner, dispatcher, supervisor) and Solo (P5/P8, own jobs) see the full name, address and phone. The accountant keeps
   what it had before (name + address, no phone). Technicians (also a G3 helper, and a technician who is a job's named
   supervisor) see INITIALS only ("L. M."). The full address, Navigate, access notes, the "Call customer" button and red tag
   photos show only inside the window (custWindowOpen: 24 h before the visit until the job is done; see the window-end rules
   there; privacy build P2). Otherwise: street and city only, no house or unit number. A technician never sees
   the number written out (the tel: link still dials it; a web app can't remove it from the phone's call log).
   NOT SECURITY: this is a need-to-know safeguard on the screen only. Every customer record is still downloaded to the phone.
   Real protection needs server rules (ROADMAP "Privacy between businesses"). */
const CUST_WINDOW = 24*3600000, CUST_CANCEL_KEEP = 2*3600000;
const CUST_ACTIVE = ["en_route","arrived","working"];
const custDone = j=> !!j && (j.status==="completed" || j.status==="completion_review" || !!j.canceled);
/* Window end (owner, Dec 2026). Order (ROADMAP "Order of the window rules"): Closed = hidden; active (En route / On site / Working —
   also a canceled job the office sent back to Working) = always open; canceled = open for 2 h after the cancel, then hidden. canceled.at
   is written by the assigned technician's own phone (now() = phone time, no server time; an edit keeps the first time), so reader and writer normally share one
   clock. A cancel time more than 5 min ahead of this phone's clock (a second device, or the clock was corrected) is hidden only
   until it is less than 5 min ahead; then it opens until cancel time + 2 h like any other cancel. In review = hidden. Otherwise open
   from 24 h before the visit until the end of the day AFTER the visit (local time) — a job never started whose time passed then
   hides until the office gives it a new time. No time: hidden.
   Pause build (Dec 2026): a PAUSED job is checked right after "closed" and before "active" (see isPaused / custWindowOpen). */
const CUST_CLOCK_SKEW = 5*60000;
/* ---- Pause / Resume / Forward (ROADMAP "Pause / Resume a job", build choices Dec 2026). A paused job KEEPS its status (the
   step where it stopped: En route / On site / Working) and gets j.paused = {at, by, byId, reason, reasonNote, note, site, schedAt,
   tab, handAt?}. A flag, not a new status: every status list, filter, step bar, review / close check (R12) and the offline
   status lists stay as they are; only the places that must treat a paused job differently test isPaused(j). A canceled job, a job
   in review or a closed job is never "paused" (a stale flag there is ignored). ---- */
const PAUSE_REASONS = {end_of_day:"End of day", parts:"Parts needed", customer:"Customer asked", other:"Other"};
const PAUSE_SITES = {safe:"Safe and running", off:"Appliance off", redtag:"Red tag", unsafe:"Left unsafe"};
const isPaused = j=> !!j && !!j.paused && typeof j.paused==="object" && CUST_ACTIVE.includes(j.status) && !j.canceled;
/* Paused window (build choice): open for the assigned technician until the end of the day AFTER the pause — counted from the
   later of the pause and a hand-over (Forward / office reassign: the new technician gets the same rule). Phone times more than
   5 min ahead of this phone's clock: hidden (fails closed, like a cancel time). A new visit time from the office (scheduledAt no
   longer the one saved at the pause): the normal 24 h window of that visit. */
const pauseSameVisit = j=>{ const a = ts(j.scheduledAt), b = ts(j.paused?.schedAt); return (!Number.isFinite(a) && !Number.isFinite(b)) || a===b; };
const pauseBase = p=>{ const t = [p?.at, p?.handAt].map(x=> x && validDate(x) ? validDate(x).getTime() : NaN).filter(Number.isFinite); return t.length ? Math.max(...t) : NaN; };
const dayAfterEnd = t=>{ const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()+2).getTime(); };
function custWindowOpen(j){
  if (!j) return false;
  if (j.status==="completed") return false;
  /* R39f (review R39e W5): a job waiting for the technician's cancel confirmation is stopped — no customer address window. */
  if (ocxPending(j)) return false;
  if (isPaused(j)){
    if (!pauseSameVisit(j)) return custSchedWindow(j);
    const t = pauseBase(j.paused);
    return Number.isFinite(t) && t <= Date.now() + CUST_CLOCK_SKEW && Date.now() < dayAfterEnd(t);
  }
  if (CUST_ACTIVE.includes(j.status)) return true;
  if (j.canceled){ const c = j.canceled.at ? validDate(j.canceled.at) : null, t = c ? c.getTime() : NaN;
    return !!c && t <= Date.now() + CUST_CLOCK_SKEW && Date.now() < t + CUST_CANCEL_KEEP; }
  if (custDone(j)) return false;
  return custSchedWindow(j);
}
/* From 24 h before the visit until the end of the day after it (local time). No time: hidden. */
function custSchedWindow(j){
  const d = j.scheduledAt ? validDate(j.scheduledAt) : null;
  if (!d) return false;
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate()+2).getTime();
  return Date.now() >= d.getTime() - CUST_WINDOW && Date.now() < end;
}
/* Whitelist: an unknown role sees what a technician sees (fails closed). The accountant has no phone (custView). */
const CUST_FULL_ROLES = ["owner","dispatcher","supervisor","accountant","solo"];
const custFullRole = ()=> CUST_FULL_ROLES.includes(S.role);
const NAME_TITLE = /^(dr|mr|mrs|ms|mx|miss|prof)\.?$/i;
const nameInitials = n=>{ const w = String(n||"").trim().split(/\s+/).filter(x=>x && !NAME_TITLE.test(x)).slice(0,2); return w.length ? w.map(x=>x[0].toUpperCase()+".").join(" ") : "?"; };
/* Street and city only. The street is the first part that starts with a number (unit / lot / R.R. prefixes removed); name or
   unit parts before it are dropped. In that part, words after a known street suffix (St, Rd, Ave…) are dropped (they may be a
   name); a street that starts with a route word (Highway 35, Line 4, Conc 5…) keeps only the route word and number. A street
   with no known suffix (e.g. "Rue Principale …") is kept whole, words after it included (known gap). The city is the LAST
   usable part after the street and not after the province / postal-code / "Canada" part (a part after it may be a name):
   parts starting with c/o or attn, unit words (Basement, Unit, Rear, Upper…), the province, postal codes and "Canada" are
   skipped. With no province / postal-code / "Canada" part and 2+ possible city parts: no city. "Ste", "Box" and "Lot" count as unit words only before a number ("Ste 200", not "Ste-Foy", "Boxgrove").
   Every leftover number is removed, except ordinals ("1st") and route numbers (Hwy 7, Concession Rd 5, County Rd 2, Line 4).
   No commas: the street words up to the suffix only, no city (a name and a city can't be told apart); no suffix: nothing.
   When unsure (no part starts with a number): the city only, or nothing. */
const SC_UNIT = /^(?:(?:(?:unit|apt|apartment|suite)\b|r\.?\s?r\.?|rural route\b)\.?\s*#?\s*[\w\/]*|(?:ste|lot|po box|p\.?\s?o\.?\s?box|box)\b\.?\s*#?\s*\d[\w\/]*|#\s*[\w\/]+)\s*(?:[-–,]\s*)?/i;
const SC_PROV = /(?:^|\s+)(?:on|ont\.?|ontario|qc|quebec|québec|bc|ab|alberta|mb|manitoba|sk|saskatchewan|ns|nb|nl|pe|pei|yt|nt|nu)$/i;
const SC_STREET = /^(\S+\s+(?:.*?\s)??(?:st|street|rd|road|ave|avenue|blvd|boulevard|dr|drive|cres|crescent|crt|court|ct|way|lane|ln|pl|place|hwy|highway|line|sideroad|trail|trl|pkwy|parkway|cir|circle|terrace|terr|gate|sq|square|row|gdns|gardens)\.?(?:\s+(?:n|s|e|w|ne|nw|se|sw|north|south|east|west)\b)?(?:\s+\d{1,3}[a-z]?\b)?)(?:\s|$)/i;
const SC_ROUTE_ST = /^((?:highway|hwy|line|sideroad|concession|conc)\.?\s+\d{1,3}[a-z]?(?:\s+(?:n|s|e|w|ne|nw|se|sw|north|south|east|west)\b)?)(?:\s|$)/i;
const SC_SKIP = /^(?:c\s*\/\s*o\b|c\.\s?o\.|care of\b|attn\b|attention\b|(?:basement|bsmt|unit|apt|apartment|suite|rear|upper|lower|main floor|ground floor|floor|fl|flr|bldg|building|room|rm|penthouse|ph|coach house|canada)\b)/i;
const SC_ROUTE = /^(?:highway|hwy|concession|conc|line|sideroad)\.?$/i, SC_ROUTE2 = /^(?:county|regional|concession|conc)\.?$/i;
const SC_POSTAL = /\b[a-z]\d[a-z]\s?\d[a-z]\d\b/i;
function streetCity(a){
  a = String(a||"").slice(0, 300); /* long input: keeps the regexes fast */
  /* A route number (Hwy 7, Concession Rd 5, County Rd 2, Line 4…) stays: 1–3 digits (+ a letter), not followed by another
     number ("Line 519 555 1234" is a phone number). Every other number goes. */
  const route = (w, i)=> /^\d{1,3}[a-z]?$/i.test(w[i]) && !/^\d/.test(w[i+1]||"") && i > 0 && (SC_ROUTE.test(w[i-1]) || (/^(?:rd|road)\.?$/i.test(w[i-1]) && i > 1 && SC_ROUTE2.test(w[i-2])));
  const clean = t=>{ const w = String(t||"").replace(/\b[a-z]\d[a-z]\s?\d[a-z]\d\b/ig, " ").split(/\s+/).filter(x=> x && !/^[-–#\/]+$/.test(x));
    return w.filter((x, i)=> !/\d/.test(x) || /^\d+(st|nd|rd|th)$/i.test(x) || route(w, i)).join(" ").replace(SC_PROV, "").trim(); };
  const unit = t=>{ let x = String(t||"").trim(); for (let k = 0; k < 3; k++){ const y = x.replace(SC_UNIT, "").trim(); if (y===x) break; x = y; } return x; };
  const parts = String(a||"").split(",").map(x=>x.trim()).filter(Boolean);
  const usable = p=> !SC_SKIP.test(p) && !SC_SKIP.test(unit(p));
  let si = -1, st = "";
  for (let i = 0; i < parts.length && si < 0; i++){
    const lotFirst = /^lot\s*\d/i.test(parts[i]), u = unit(parts[i]);
    if (/^\d/.test(u)){ si = i; st = u.replace(/^\d[\w\/]*(?:\s*[-–]\s*\d[\w\/]*)?\s+/, ""); if (st===u) st = ""; }
    else if (lotFirst && /^[a-z]/i.test(u)){ si = i; st = u; }
  }
  /* A part after the province / postal-code / "Canada" part is never the city (it may be a name): search up to that part only. */
  const cityOf = from=>{ let to = parts.length-1, stop = false; for (let i = from; i < parts.length; i++) if (SC_PROV.test(parts[i].replace(SC_POSTAL, "").trim()) || SC_POSTAL.test(parts[i]) || /^canada$/i.test(parts[i])){ to = i; stop = !/^canada$/i.test(parts[i]); break; }
    const cands = []; for (let i = to; i >= from; i--){ if (!usable(parts[i])) continue; const u = unit(parts[i]); if (!u || /^\d/.test(u)) continue; const c = clean(u); if (c) cands.push(c); }
    /* No province / postal-code part ("Canada" only limits the search) and 2+ parts that could be the city: no city (owner, Dec 2026: never risk a name). */
    return !stop && cands.length > 1 ? "" : (cands[0] || ""); };
  if (si < 0){ /* fail closed: city only — the last part that is not a province / postal code (never the first part: it may be a name) */
    for (let i = parts.length-1; i >= 1; i--){ if (!usable(parts[i])) continue; const c = clean(unit(parts[i])); if (c && !/\d/.test(unit(parts[i]).replace(/\b[a-z]\d[a-z]\s?\d[a-z]\d\b/ig,""))) return c; }
    return "";
  }
  st = clean(st.replace(/\s+(?:(?:unit|apt|apartment|suite)\b\.?\s*|ste\.?\s*#?\s*(?=\d)|#\s*)\S+$/i, ""));
  const m = st.match(SC_ROUTE_ST) || st.match(SC_STREET);
  if (parts.length===1) return m ? m[1] : "";
  if (m) st = m[1];
  return [st, cityOf(si+1)].filter(Boolean).join(", ");
}
/* j: the job (or null). c: the customer (default: the job's). addr: another address to show (default: the job's site address,
   or the customer's when there is no job). */
function custView(j, c, addr){
  if (c===undefined) c = j ? customerById(j.customerId) : null;
  const full = custFullRole(), open = full || custWindowOpen(j);
  /* Projects P5 (owner OQ4): on a project job the customer is the PAYING customer (e.g. the building manager). People who are
     not office / Solo never get that phone (no call button anywhere); they get "Call resident" (resView) instead. */
  const pjHide = !!j && !!j.projectId && !full;
  const a = String(addr!==undefined ? (addr||"") : j ? (j.siteAddress||"") : (c?.address||""));
  const phone = String(c?.phone||"").trim(), call = open && !!phone && S.role!=="accountant" && !pjHide;
  const masked = open ? a : (streetCity(a) || (a.trim() ? "Address hidden" : ""));
  const past = !open && !!j && !custDone(j) && !!(j.scheduledAt && validDate(j.scheduledAt)) && Date.now() >= validDate(j.scheduledAt).getTime();
  return {full, open, name: c ? (full ? String(c.name||"") : nameInitials(c.name)) : "",
    address: masked, canNav: open && !!a.trim(), navUrl: open && a.trim() ? mapsUrl(a) : "",
    phone: full && S.role!=="accountant" ? phone : "", canCall: call, tel: call ? "tel:"+phone : "",
    accessNotes: open ? String(c?.accessNotes||"").trim() : "", photos: open,
    why: open ? "" : j?.canceled ? "Job canceled: the full address, map and call button are hidden." : custDone(j) ? "Job done: the full address, map and call button are hidden."
      : isPaused(j) ? (pauseSameVisit(j) ? "Job paused: the full address, map and call button showed until the end of the day after the pause. They show again from 24 hours before a new visit time from the office, or when you tap “Resume”."
        : "Job paused: the full address, map and call button show from 24 hours before the new visit time, or when you tap “Resume”.")
      : (j && !(j.scheduledAt && validDate(j.scheduledAt))) ? "No visit time: the full address shows when you tap “Start driving”."
      : past ? "The visit time has passed: the full address shows again when the office gives a new time, or when you tap “Start driving”."
      : "The full address, map and call button show from 24 hours before the visit."};
}
/* Projects P5 (owner decisions OQ1, OQ5, OQ8, OQ9 — ROADMAP "P5 decisions"): what this person may see of a project job's unit
   and resident. Same window as the customer details (custView / custWindowOpen), never a second copy of the window rules.
   Not a project job: in:false, nothing. Office (owner, dispatcher, Team Leader) and Solo: unit label, full resident name and
   phone, call. Accountant (OQ5): the unit label only (billing), NO resident name, phone or call. Everyone else (technician,
   G3 helper, a technician who is the job's named supervisor — OQ8): only inside the window, the unit label, the resident's
   INITIALS and a "Call resident" button (the number is not written out); outside the window nothing (OQ1).
   NOT SECURITY: screen only, like custView (the job record with the resident data is still on the phone). */
function resView(j){
  const none = {in:false, full:false, open:false, unit:"", name:"", phone:"", canCall:false, tel:"", why:""};
  if (!j || !j.projectId) return none;
  const cv = custView(j), full = cv.full;
  const unit = String(j.unitLabel||"").trim(), nm = String(j.residentName||"").trim(), ph = String(j.residentPhone||"").trim();
  if (S.role==="accountant") return Object.assign({}, none, {in:true, full, open:cv.open, unit});
  if (full) return {in:true, full, open:cv.open, unit, name:nm, phone:ph, canCall:!!ph, tel:ph ? "tel:"+ph : "", why:""};
  if (!cv.open) return Object.assign({}, none, {in:true, why:cv.why});
  return {in:true, full, open:true, unit, name:nm ? nameInitials(nm) : "", phone:"", canCall:!!ph, tel:ph ? "tel:"+ph : "", why:""};
}
/* This person's jobs (visibleJobs: a technician's own jobs; never widened to jobs where they are only the named supervisor)
   with the window open. Computed once per screen draw (cleared in renderMain), not once per row or per keystroke. */
let CUST_OPEN_C = null;
function custOpenJobs(){
  const k = S.userId+"|"+S.role+"|"+Math.floor(Date.now()/60000);
  if (!CUST_OPEN_C || CUST_OPEN_C.k!==k || CUST_OPEN_C.jobs!==S.jobs || CUST_OPEN_C.n!==S.jobs.length) CUST_OPEN_C = {k, jobs:S.jobs, n:S.jobs.length, list:visibleJobs().filter(custWindowOpen)};
  return CUST_OPEN_C.list;
}
/* A customer outside a job (equipment pages): an open job of this person on the same appliance decides, and its SITE address is
   shown. Without one, only an open job at the customer's own address (normAddr) opens it — a landlord's other building never
   does (privacy P3); otherwise the customer's address is shown masked. Office / Solo: the customer's address, as before. */
function custViewOf(c, addr, eqId){
  if (!c) return custView(null, null, addr!==undefined ? addr : "");
  if (custFullRole()) return custView(null, c, addr!==undefined ? addr : (c.address||""));
  const mine = custOpenJobs().filter(x=>x.customerId===c.id), ca = normAddr(c.address);
  const j = (eqId && mine.find(x=>x.equipmentId===eqId)) || (ca && mine.find(x=>normAddr(x.siteAddress)===ca)) || null;
  return custView(j, c, addr!==undefined ? addr : j ? (j.siteAddress||"") : (c.address||""));
}
/* Red tag records: the tag's job decides; also open while this person has an open job on the same appliance, or for the same
   customer at the same site address (a technician sent to fix / remove a tag recorded on an earlier job). */
function tagView(h){
  const own = h?.jobId ? jobById(h.jobId)||null : null, c = customerById(tagCustomer(h||{}))||null, addr = tagAddress(h||{});
  if (custFullRole() || !h) return custView(own, c, addr);
  /* The tag's own job counts only when it is this person's job (in custOpenJobs, or assigned to them, or they are its named
     supervisor). Another technician's job at the same site never opens the tag (privacy P3). */
  const mineOwn = !!own && (custOpenJobs().includes(own) || (!!S.userId && (own.technicianId===S.userId || own.supervisorId===S.userId)));
  if (mineOwn && custWindowOpen(own)) return custView(own, c, addr);
  const ta = normAddr(addr), cid = tagCustomer(h);
  const other = custOpenJobs().find(x=> (h.equipmentId && x.equipmentId===h.equipmentId) || (cid && x.customerId===cid && !!ta && normAddr(x.siteAddress)===ta));
  return custView(other || (mineOwn ? own : null), c, addr);
}
/* Job notes (owner, Dec 2026) describe the WORK, so the assigned technician sees them all as soon as the job is theirs (no window).
   Customer details stay in the customer's own fields (24 h rule); the job form's notes box asks the office not to type them there. */
const tagAddrShown = h=> tagView(h).address; /* the red tag's address as this person may see it (screens only, not matching) */
const repAddrShown = r=> custView(r?.jobId ? jobById(r.jobId)||null : null, null, r?.siteAddress||"").address; /* hazard report */
/* Notice texts never carry a customer name, address or phone: job ref, else the appliance + the customer's initials. */
function noticeWhere(h){
  const jj = h?.jobId ? jobById(h.jobId) : null; if (jj?.refNumber) return jj.refNumber;
  const eq = h?.equipmentId ? equipmentLabel(equipmentById(h.equipmentId)) : "no appliance linked", c = customerById(tagCustomer(h||{}));
  return c ? `${eq}, customer ${nameInitials(c.name)}` : eq;
}
/* R32 / R33 (round 17): safety records go by the licence, not the job title — G2 or higher. A G3 is a helper and reports a
   hazard to the supervisor instead (hazard report). Office people without a licence never record them. */
const SAFETY_LIC = "G2";
/* R39 (owner rule, Dec 2026): a person with a gas licence (G3, G2 or G1, any role) needs a TSSA certificate number on their
   profile. Without it they can log in, but cannot be assigned gas-rule jobs (schedCheck), do any field work on a gas-rule job
   (fieldOk), be a valid supervisor or sign-off signer, or do gas safety records (red tag, removal, statements, approval on gas
   jobs, the Pause site state). A HAZARD REPORT is never blocked by this rule (anyone may warn about danger; g3Reporter) — the
   report is marked "no TSSA number on file" for the office. No gas licence = not affected. The number is trimmed text only
   (zero-width characters removed) — no format is checked (the format is not known). ONE helper: every R39 gate goes through tssaOk. */
const tssaClean = x=> String(x??"").replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
const hasTssa = u=> !!tssaClean(u?.tssaCertNumber);
const tssaOk = u=> !!u && (licOf(u)==="none" || hasTssa(u));
const TSSA_MSG = "No TSSA certificate number recorded (R39): with a gas licence, no gas jobs and no gas safety records (red tag, removal, approval) until it is added. The owner adds it under Team.";
/* Review R39b S2: a G3 never records gas safety records (R32), so their message does not list them (like rtLicMsg, W4). */
const TSSA_MSG_G3 = "No TSSA certificate number recorded (R39): with a gas licence, no gas jobs (no assignment, no field work) until it is added. The owner adds it under Team.";
const tssaMsg = u=> licOf(u)==="G3" ? TSSA_MSG_G3 : TSSA_MSG;
const safetyLicOk = u=> !!u && hasLic(u, SAFETY_LIC) && tssaOk(u);
const RT_LIC_MSG = "Only a G2 or G1 gas technician can record red tags, their steps or on-site safety statements (R32). A G3 reports the hazard to the supervisor.";
/* R39: the reason shown — the missing TSSA number when that is what stops a G2/G1 (a G3 keeps the R32 reason). */
const rtLicMsg = u=> !!u && hasLic(u, SAFETY_LIC) && !tssaOk(u) ? TSSA_MSG : RT_LIC_MSG;
/* Why this person can't record red tags (hazard report path): a G3 (R32) or a G2/G1 without a TSSA number (R39). */
const noRtWhy = u=> licOf(u)==="G3" ? "A G3 can't record red tags (R32)" : "No TSSA certificate number on file — you can't record red tags (R39)";
/* R33 (owner rule: the licence decides, not the job title): the job's named supervisor — any active G2/G1 user named on the
   job, whatever their role (also a dispatcher; never an accountant) — has the same job-level powers on that ONE job: open it,
   field work, status steps, approve / send back (the usual approval rules still apply: no self-approval below G2 on gas jobs), the
   on-site safety statements and red tags. So a G3's supervisor can write the red tag from a hazard report (R32/R33). */
/* Owner decision 3: recording "written notice sent to the gas utility" is office paperwork — an owner or dispatcher may record
   it too (logged with who and when). On-site statements, shut-off and restore stay G2+ only. */
const paperworkRole = ()=> !!me() && ["owner","dispatcher"].includes(S.role);
const supOnJob = j=>{ const u = me(); return !!u && !!j && j.supervisorId===S.userId && safetyLicOk(u) && S.role!=="accountant"; };
/* A G3 who may send a hazard report on this job (never blocked by job status: it is a safety alert). */
/* Owner decision D2: a G2/G1 (red tag role, field work on the job) may start a red tag from ANY job, also a job without gas
   rules. The saved red tag gives the job gas records (markGasRecords), so from then on the gas rules apply (jobGasOwn).
   A G3 keeps the hazard report path (g3Reporter) — since R39c on any job in their scope (owner decision). R37: the job scope only — no trade-licence check
   (company rule tradeLicence "block" never stops a red tag; the save checks only the G2+ gas licence, safetyLicOk). */
const rtScope = j=> (["owner","supervisor"].includes(S.role) && jobInScope(j)) || (isField() && j.technicianId===S.userId) || supOnJob(j);
const rtStartAny = j=> !!j && can.redTag() && !isClosed(j) && rtScope(j);
/* Review R39c S-c (ROADMAP: a dispatcher counts as "in scope" for hazard reports): the hazard report scope = the red tag scope
   + a dispatcher's jobs in scope. Red tag start (rtStartAny) is unchanged: a dispatcher has no red tag on gas jobs either. */
const hzScope = j=> rtScope(j) || (S.role==="dispatcher" && jobInScope(j));
/* R39: a G2/G1 WITHOUT a TSSA number (no red tag) uses the same hazard report path — never blocked by the TSSA rule.
   Review R39b W-A: on a gas-rule job as before (any status; field: own job, office: scope); on a job WITHOUT gas rules the
   jobs a G2/G1 with a number could start a red tag on (D2, the rtStartAny scope, not closed).
   Owner decision (R39c, Dec 2026): a G3 has the SAME scope — a hazard report on any job in their scope, also without gas rules
   (was gas-rule jobs only, round 18c). A G3 still never starts a red tag or decides anything: the report is a warning only. */
const g3Reporter = j=>{ const u = me(); if (!u || !j || S.role==="accountant") return false;
  if (!(licOf(u)==="G3" || (hasLic(u, SAFETY_LIC) && !tssaOk(u)))) return false;
  return gasRules(j) ? (isField() ? j.technicianId===S.userId : jobInScope(j)) : !isClosed(j) && hzScope(j); };
/* Round 18b (owner decision 3): on a job without gas rules (no-licence, electrical, plumbing) the job's named supervisor may
   approve without a gas licence (normal approval rules: not an accountant). Gas-rule jobs: G2/G1 named supervisor (R33). */
const namedSupApprover = (u, j)=> !!u && !!j && j.supervisorId===u.id && u.role!=="accountant" && (gasRules(j) ? hasLic(u, "G2") && tssaOk(u) /* R39 */ : true);
/* Claude's choice after review R39 (owner to confirm): approving (or a Solo finishing) a gas-rule job needs a G2 or G1 AND a
   TSSA number — for everyone, office roles too (an owner / supervisor with no gas licence no longer approves gas work). */
const approveLicOk = (u, j)=> !gasRules(j) || (!!u && hasLic(u, "G2") && tssaOk(u));
const approveLicMsg = u=> !!u && hasLic(u, "G2") && !tssaOk(u) ? TSSA_MSG : "Approving a gas job needs a G2 or G1 gas licence and a TSSA certificate number recorded — a licensed owner, Team Leader or the job's named supervisor approves it.";
/* Owner decision (R39c, Dec 2026): sending a gas-rule job BACK is a safety decision — minimum G3 AND a TSSA number (any role).
   Office people without a gas licence can't send it back (they can still add notes — can.note). Jobs without gas rules: unchanged. */
const sendBackLicOk = (u, j)=> !gasRules(j) || (!!u && hasLic(u, "G3") && tssaOk(u));
const sendBackLicMsg = u=> !!u && hasLic(u, "G3") && !tssaOk(u) ? tssaMsg(u) : "Approving a gas job needs a G2 or G1 gas licence and a TSSA certificate number recorded; sending it back needs a G3 or higher and the number. Without a gas licence you can still add notes.";
/* Who may review (approve / send back) this job, before the licence checks: an owner / supervisor in scope, the named G2/G1
   supervisor (R33), or on a job without gas rules its named supervisor (round 18b). */
const reviewWho = j=> (["owner","supervisor"].includes(S.role) && jobInScope(j)) || supOnJob(j) || (!gasRules(j) && namedSupApprover(me(), j));
/* CAL1c: everything can.advance checks except the office cancel; shared with ocxAdvBlocked so the two cannot drift apart. */
const advBase = j=> !isClosed(j) && j.status!=="completion_review" && !isPaused(j) && fieldOk(me(), j) && soloJobOk(j) && (((S.role==="owner" || S.role==="supervisor") && jobInScope(j)) || (isField() && j.technicianId===S.userId) || supOnJob(j));
const can = {
  /* Solo edits only their own jobs (j given), and creates jobs for themselves. Office: only jobs in their teams (A-3). */
  editJob: j=> (["owner","dispatcher","supervisor"].includes(S.role) && (!j || jobInTeamScope(j))) || (isSolo() && (!j || (j.technicianId===S.userId && soloJobOk(j)))),
  createJob: ()=> ["owner","dispatcher","supervisor","solo"].includes(S.role),
  /* R29: gas field work needs G3+ for everyone (also an owner or supervisor doing it). R34: gas-rule jobs only (fieldOk). */
  /* Review R39d W3 (Claude's choice, ROADMAP): no field work / status steps on a job the office canceled (waiting for the
     technician's answer, or closed) — ocxIsOffice. Red tags (fieldWorkAny) and hazard reports are never blocked by this.
     SERVER RULE NEEDED LATER (real backend): no writes to a closed or office-canceled job except the technician's answer. */
  fieldWork: j=> can.fieldWorkAny(j) && soloJobOk(j) && !ocxIsOffice(j),
  /* The same without the R27 Solo check (round 18b): used only for the red tag button — red tags are never blocked by Solo eligibility. */
  fieldWorkAny: j=> !isClosed(j) && fieldOk(me(), j) && ((["owner","supervisor"].includes(S.role) && jobInScope(j)) || (isField() && j.technicianId===S.userId) || supOnJob(j)),
  note: j=> !isClosed(j) && S.role!=="accountant" && soloJobOk(j) && (isField() ? (j.technicianId===S.userId || supOnJob(j)) : jobInScope(j)),
  advance: j=> advBase(j) && !ocxIsOffice(j),
  /* R33: the job's named supervisor may approve / send back that job too (approveJob still refuses self-approval below G2 on gas-rule jobs). */
  /* R39 + owner decision 4 (confirmed): a gas-rule job is approved only by a G2/G1 with a TSSA number (approveLicOk). */
  approve: j=> j.status==="completion_review" && approveLicOk(me(), j) && reviewWho(j),
  /* Owner decision (R39c): sent back by a G3 or higher with a TSSA number (sendBackLicOk); the same people otherwise. */
  sendBack: j=> j.status==="completion_review" && sendBackLicOk(me(), j) && reviewWho(j),
  qr: ()=> S.role!=="accountant",
  manage: ()=> S.role==="owner",
  /* Same roles the screens already show these to: Customers tab (owner, dispatcher); equipment and red-tag buttons (not accountant). */
  customers: ()=> ["owner","dispatcher","solo"].includes(S.role),
  equipment: ()=> S.role!=="accountant",
  /* R32 (round 17): red tags and their steps are safety records — G2+ only (was G3+). */
  redTag: ()=> S.role!=="accountant" && safetyLicOk(me()),
  expenses: ()=> ["owner","accountant","solo"].includes(S.role),
};
/* Who can open the Customers screen. A supervisor sees it read-only (owner decision round 14: Customers tile); only can.customers() edits. */
const canSeeCustomers = ()=> can.customers() || S.role==="supervisor";
function leakRelevant(j){ return gasRules(j) && (j.jobType==="installation" || j.jobType==="replacement" || !!THEMES[j.requiredTrade]?.gas); }
/* R34: the leak test is a gas record — its tab and checklist item are on gas-rule jobs only. */
const leakTabOn = j=> gasRules(j) && (!!S.config.modules.leakTest || leakNotPassed(j));
/* R34: the note shown on a job (and in the job form) for its path. null for gas. */
function pathNoteEl(p, j){
  if (p==="gas") return null;
  if (p==="nolicence") return el(`<div class="callout mt" data-pathnote="nolicence">${icon("alert","sm")}<div><b>No-licence trades.</b> ${esc(NOLIC_NOTE)}</div></div>`);
  if (tradeLicPath(p)){
    const t = j && j.technicianId ? userById(j.technicianId) : null, iss = t ? tradeLicIssue(t, p, j.scheduledAt) : "";
    /* W1 (round 18c): on the job page, also the person viewing when they could do the work themselves (owner / supervisor /
       named supervisor). Not in the job form (no id): the person filling it in is not doing the work. */
    const u = me(), mine = !!j?.id && !!u && u.id!==t?.id && (["owner","supervisor"].includes(S.role) || j.supervisorId===u.id) ? tradeLicIssue(u, p) : "";
    const blk = companyRules().tradeLicence==="block", rule = blk ? " Company rule: block — no work on this job until it is recorded." : " Company rule: warning only.";
    return el(`<div class="callout warn mt" data-pathnote="${p}">${icon("alert","sm")}<div><b>${esc(PATHS[p].label)}:</b> ${esc(TRADE_RULES_PENDING)}${iss?`<div data-tradelic>Licence: ${esc(t.name)} — ${esc(iss)}. Ask the owner to record it under Team.${esc(rule)}</div>`:""}${mine?`<div data-tradelicme>Your licence: ${esc(mine)}.${esc(rule)}</div>`:""}</div></div>`);
  }
  if (j && j.requiredTrade && Object.hasOwn(THEMES, j.requiredTrade)) return el(`<div class="callout mt" data-pathnote="none">${icon("alert","sm")}<div>${esc(THEMES[j.requiredTrade].label)} is not in any trade path yet (owner decision needed). This job keeps the handling it had before, including the gas rules.</div></div>`);
  return null;
}
function isLate(j){ return ["assigned","en_route"].includes(j.status) && !isPaused(j) && !j.canceled && ts(j.scheduledAt) < Date.now()-30*60000; } /* R39f W5: never late once canceled */
/* Open red tag: not removed, and not a "no red tag needed" record (status "no_tag"). Only open tags count for the safety rules. */
const tagOpen = h=> !!h && h.status!=="resolved" && h.status!=="no_tag";
function openHazards(filter){ return S.hazards.filter(h=>tagOpen(h) && (!filter || filter(h))); }
const licOf = u=> GAS_LICENCES.includes(u?.gasLicence) ? u.gasLicence : "none";
const hasLic = (u, min)=> !!u && LIC_RANK[licOf(u)] >= LIC_RANK[min];
/* Open red tags on this job OR on the same equipment (also from an earlier visit). */
/* R34: red tags are gas records — a job without gas rules (electrical, plumbing, no-licence path) has none here. */
function jobHazards(j){ return gasRules(j) ? openHazards(h=>h.jobId===j.id || (j.equipmentId && h.equipmentId===j.equipmentId)) : []; }
/* Red tag steps, each saved with a time and who recorded it. Immediate hazard: all 4. No immediate hazard: steps 3 and 4. */
const HZ_STEPS = [
  {k:"gasShutOffAt", by:"gasShutOffBy", rec:"gasShutOffRecordedAt", label:"Gas shut off to the appliance"},
  {k:"customerInformedAt", by:"customerInformedBy", rec:"customerInformedRecordedAt", label:"Customer informed"},
  {k:"distributorNotifiedAt", by:"distributorNotifiedRecordedBy", rec:"distributorNotifiedRecordedAt", label:"Gas utility told verbally (right away)"},
  {k:"writtenNoticeSentAt", by:"writtenNoticeSentBy", rec:"writtenNoticeSentRecordedAt", label:"Written notice sent to the gas utility"},
];
/* A step (or notice) counts as recorded only if its value is a readable date string. A corrupt value counts as not recorded. */
/* Must look like a date and time (e.g. "2026-03-01T14:30…"): "0", "1", "2020" or "12345" are not accepted. */
const ISO_DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const stepOk = v=> typeof v==="string" && ISO_DT.test(v) && Number.isFinite(new Date(v).getTime());
const isImmediate = h=> h.hazardLevel==="immediate";
const hazardSteps = h=> isImmediate(h) ? HZ_STEPS : HZ_STEPS.slice(2);
const hazardAt = h=> h.createdAt || h.at;
/* Immediate hazard: written notice due 14 days after the red tag. Older / non-immediate records keep their stored due date. */
/* A date that can't be read is returned as "invalid" and counted as overdue (needs attention) — never thrown. */
function noticeDue(h){
  if (h.status==="no_tag") return null;
  if (h.writtenNoticeDueAt) return h.writtenNoticeDueAt;
  if (isImmediate(h) && hazardAt(h)){ const t = ts(hazardAt(h)); return Number.isFinite(t) ? new Date(t+14*DAY).toISOString() : "invalid"; }
  return h.writtenNoticeDue || null;
}
const badDate = d=> !!d && !Number.isFinite(ts(d));
const dueText = d=> badDate(d) ? "an unreadable date (check the record)" : fmtDateOnly(d);
function noticeOverdue(h){ const d = noticeDue(h); return !stepOk(h.writtenNoticeSentAt) && !!d && (badDate(d) || Date.now() > ts(d)); }

