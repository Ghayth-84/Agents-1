"use strict";
/* =====================================================================
   SafeRoutine — field service prototype (trade team only)
   ===================================================================== */

/* ------------------------------ ICONS ------------------------------ */
const ICONS = {
  home:'<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  calendar:'<rect x="3" y="4.5" width="18" height="17" rx="2.5"/><path d="M16 2.5v4M8 2.5v4M3 10h18"/>',
  board:'<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M8.5 7v8M12 7v5M15.5 7v10"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  archive:'<rect x="2.5" y="3.5" width="19" height="5" rx="1.2"/><path d="M4.5 8.5V19a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8.5M10 12.5h4"/>',
  box:'<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  users:'<circle cx="9" cy="8" r="3.6"/><path d="M2.5 20.5v-.8a6.5 6.5 0 0 1 13 0v.8"/><path d="M16 4.3a3.6 3.6 0 0 1 0 7.4M21.5 20.5v-.8a6.5 6.5 0 0 0-3.8-5.9"/>',
  contact:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  chart:'<path d="M3 3v18h18"/><path d="M8 17v-5M13 17V8M18 17v-9"/>',
  message:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  file:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
  flag:'<path d="M4 22V4M4 4h13l-2.2 4.5L17 13H4"/>',
  lifebuoy:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="m5.6 5.6 3.6 3.6M14.8 14.8l3.6 3.6M18.4 5.6l-3.6 3.6M9.2 14.8l-3.6 3.6"/>',
  check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  checkcircle:'<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16.2 9.4"/>',
  receipt:'<path d="M5 2.5h14v19l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 7.5h6M9 11h6M9 14.5h4"/>',
  grad:'<path d="M22 10 12 5 2 10l10 5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>',
  history:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7.5V12l3 2"/>',
  bell:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21a2 2 0 0 0 4 0"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.2-4.2"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon:'<path d="M20.5 13.2A8.5 8.5 0 1 1 10.8 3.5a6.6 6.6 0 0 0 9.7 9.7z"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  phone:'<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  nav:'<path d="m3 11 18-8-8 18-2-8z"/>',
  pin:'<path d="M12 21.5s7-6.4 7-12a7 7 0 0 0-14 0c0 5.6 7 12 7 12z"/><circle cx="12" cy="9.5" r="2.5"/>',
  camera:'<path d="M3 7.5h4l2-3h6l2 3h4V20H3z"/><circle cx="12" cy="13.5" r="3.8"/>',
  mic:'<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5 10.5a7 7 0 0 0 14 0M12 17.5v4"/>',
  alert:'<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4.2M12 17.2h.01"/>',
  lock:'<rect x="4" y="11" width="16" height="10" rx="2.2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
  more:'<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  gauge:'<path d="m12 14 4.5-4.5"/><path d="M3.4 19a10 10 0 1 1 17.2 0"/><circle cx="12" cy="14" r="1.3"/>',
  flame:'<path d="M12 22c4 0 7-3 7-7.2 0-4.8-4.6-7-5-12.3-2.8 2-4 5-3.9 7.3C9 8.8 8 7.6 8 5.8 5.9 7.9 5 10.8 5 14.8 5 19 8 22 12 22z"/>',
  pencil:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  image:'<rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
  droplet:'<path d="M12 2.7 17.7 8.4a8 8 0 1 1-11.3 0z"/>',
  clipboard:'<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
  download:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  back:'<path d="M19 12H5M12 19l-7-7 7-7"/>',
  chev:'<path d="m9 18 6-6-6-6"/>',
  qr:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM18 14h3M14 18v3"/>',
  shield:'<path d="M12 2.5 4 5.5v6c0 5 3.4 8.9 8 10.5 4.6-1.6 8-5.5 8-10.5v-6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  send:'<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
  undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  wrench:'<path d="M14.7 6.3a4 4 0 0 0 5.2 5.2l1.6 1.6-8 8-1.6-1.6a4 4 0 0 0-5.2-5.2L5 12.6l8-8z"/>',
  tag:'<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.3"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  sparkle:'<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  book:'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M9 7h7M9 11h5"/>',
};
function icon(name, cls){ return `<svg class="i ${cls||""}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]||""}</svg>`; }
function brandMark(size){
  const s = size||34;
  return `<svg width="${s}" height="${s}" viewBox="0 0 64 64" aria-hidden="true">
    <defs><linearGradient id="bm" x1="0" x2="1"><stop offset=".5" stop-color="#2f9bff"/><stop offset=".5" stop-color="#e8402f"/></linearGradient></defs>
    <rect width="64" height="64" rx="15" fill="#0f1f3d"/>
    <path d="M32 9 15 15.5v13c0 11 7.3 19.6 17 23 9.7-3.4 17-12 17-23v-13z" fill="#122a52" stroke="url(#bm)" stroke-width="4" stroke-linejoin="round"/>
    <path d="m24 32 6 6 11-12" fill="none" stroke="#ff8a1f" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/* ------------------------------ CONSTANTS ------------------------------ */
const THEMES = {
  hvac:         {label:"HVAC / Gas",                  primary:"#1f74db", accent:"#e8402f", gas:true,  units:["in.wc","°F","ppm","%","µA"]},
  refrigeration:{label:"Refrigeration / A/C",         primary:"#0e7fb0", accent:"#2f9bff", gas:false, units:["psig","°F","lb"]},
  electrical:   {label:"Electrical",                  primary:"#a86400", accent:"#e0a418", gas:false, units:["V","A","MΩ"]},
  plumbing:     {label:"Plumbing",                    primary:"#0f7c8c", accent:"#1f74db", gas:false, units:["psi","gpm","°F"]},
  handyman:     {label:"Handyman / Maintenance",      primary:"#6b5a46", accent:"#4f7a52", gas:false, units:["in","ft"]},
  gc:           {label:"General Contracting",         primary:"#574d7a", accent:"#9d8f78", gas:false, units:["in","ft"]},
  /* Round 18 (R34): more no-licence trades (owner's examples: painter, cabinet maker). Not gas. */
  painting:     {label:"Painting / Finishing",        primary:"#7a4f6b", accent:"#c9814a", gas:false, units:["sq ft"]},
  carpentry:    {label:"Carpentry / Cabinet making",  primary:"#7a5a2e", accent:"#4f7a52", gas:false, units:["in","ft"]},
};
/* R34 (owner decision, round 18): trade paths. The company picks one or more paths (Settings → Company; first setup).
   Each job belongs to ONE path, from its trade (TRADE_PATH). Gas rules (R1–R33: G3 minimum, G2+ safety records, red tags,
   leak test, gas readings, supervision, hazard reports, the gas cancel statements) apply ONLY to gas-path jobs.
   Electrical / Plumbing: licence required, but their Ontario rules are NOT configured yet (pending research + owner approval) —
   no safety-record rules are invented; only a recorded licence for that trade is checked (warn, company rule).
   No-licence trades: business management only (no licence, no red tags / leak test / gas readings / supervision). */
const PATHS = {
  gas:{label:"Gas", desc:"Licence required — all gas rules (R1–R33)", licence:true, configured:true},
  electrical:{label:"Electrical", desc:"Licence required — rules not configured yet", licence:true, configured:false},
  plumbing:{label:"Plumbing", desc:"Licence required — rules not configured yet", licence:true, configured:false},
  nolicence:{label:"No-licence trades", desc:"e.g. handyman, painter, cabinet maker, general maintenance — business management only", licence:false, configured:true},
};
const PATH_KEYS = Object.keys(PATHS);
/* Refrigeration is NOT in any path: THEMES never treated it as gas, and the owner's paths don't name it. Existing refrigeration
   jobs keep exactly the handling they had before round 18 (owner decision needed — see report). */
const TRADE_PATH = {hvac:"gas", electrical:"electrical", plumbing:"plumbing", handyman:"nolicence", gc:"nolicence", painting:"nolicence", carpentry:"nolicence"};
const pathOfTrade = t=> typeof t==="string" && Object.hasOwn(TRADE_PATH, t) ? TRADE_PATH[t] : null;
const jobPath = j=> pathOfTrade(j?.requiredTrade);
/* Gas rules on this job: gas path — or no path (refrigeration / unknown trade), which keeps the pre-round-18 handling. */
const pathGasRules = j=>{ const p = jobPath(j); return p==="gas" || p===null; };
/* C1 (round 18c): the job's OWN gas records keep the gas rules on, whatever the trade — any red tag (any status) with this
   job's id (since R39c W4 a hazard report alone no longer counts), or the stored flag j.gasRecords (set when the first red tag / hazard report / gas cancel
   statement is written for the job). So a red tag on a job never disappears from it. */
/* Lead decision (R37): a "no red tag needed" record (status "no_tag") alone does not turn the gas rules on. The trade-change
   refusal (toNonGas) still counts it, so a gas job with any safety record can't be switched away. */
/* Review R39c W4 (Claude's choice, ROADMAP): a hazard report alone does NOT turn the gas rules on (it is a warning; it must not
   block a plumber or electrician on his own job). A G2/G1 red tag still does. On a gas-rule job a report still sets
   j.gasRecords (markGasRecords), as before. */
const jobGasOwn = j=> !!j && (j.gasRecords===true || (!!j.id && S.hazards.some(h=>!!h && h.jobId===j.id && h.status!=="no_tag")));
const gasRules = j=> pathGasRules(j) || jobGasOwn(j);
const tradeLicPath = p=> p==="electrical" || p==="plumbing";
const NOLIC_NOTE = "This path is for trades that don't need a licence. Licensed work (gas, electrical, plumbing) must not be done under this path.";
const TRADE_RULES_PENDING = "Licence rules for this trade are not configured yet — pending research and owner approval.";
const pathLabel = p=> PATHS[p]?.label || "No path (refrigeration — owner decision needed)";
/* The company's paths (S.config.paths). An older config without them: Gas + the paths of trades already used by the loaded jobs
   (shown, not written, until the owner saves Settings → Company). */
function enabledPaths(){
  const raw = Array.isArray(S.config.paths) ? S.config.paths.filter(p=>typeof p==="string" && Object.hasOwn(PATHS, p)) : [];
  if (raw.length) return PATH_KEYS.filter(p=>raw.includes(p));
  const s = new Set(["gas"]); S.jobs.forEach(j=>{ const p = jobPath(j); if (p) s.add(p); });
  return PATH_KEYS.filter(p=>s.has(p));
}
const pathsSaved = ()=> Array.isArray(S.config.paths) && S.config.paths.some(p=>typeof p==="string" && Object.hasOwn(PATHS, p));
const pathOn = p=> !!p && enabledPaths().includes(p);
/* A trade with no path (refrigeration) stays offered only to a company that already uses it — so nothing breaks before the owner decides. */
const legacyTradeOn = t=> Object.hasOwn(THEMES, t) && pathOfTrade(t)===null && (S.config.activeTheme===t || (Array.isArray(S.config.trades) && S.config.trades.includes(t)) || S.jobs.some(j=>j.requiredTrade===t));
const jobTrades = ()=> Object.keys(THEMES).filter(t=> pathOn(pathOfTrade(t)) || legacyTradeOn(t));
function defaultTrade(){ const ok = jobTrades(); return ok.includes(S.config.activeTheme) ? S.config.activeTheme : (ok[0] || "hvac"); }
const PATH_SHORT = {gas:"Gas", electrical:"Elec", plumbing:"Plumb", nolicence:"No-lic"};
const pathBadge = j=>{ const p = jobPath(j); return `<span class="pathb pb-${p||"none"}" data-path="${p||"none"}" title="${esc("Path: "+pathLabel(p))}">${esc(p ? PATH_SHORT[p] : "No path")}</span>`; };
/* Trade options for a <select>, grouped by path. keep = a trade to keep listed (the job's current one) even if its path is off. */
function tradeOptions(sel, keep){
  const list = jobTrades(); if (keep && Object.hasOwn(THEMES, keep) && !list.includes(keep)) list.push(keep);
  const groups = PATH_KEYS.concat([null]).map(p=>[p, list.filter(t=>pathOfTrade(t)===p)]).filter(g=>g[1].length);
  return groups.map(([p, ts])=>`<optgroup label="${esc(pathLabel(p)+(p && !pathOn(p)?" — path turned off":""))}">${ts.map(t=>`<option value="${t}" ${sel===t?"selected":""}>${esc(THEMES[t].label)}</option>`).join("")}</optgroup>`).join("");
}
/* Structured readings per trade. Values typed by the tech, never invented. */
const READINGS = {
  hvac:{
    fields:[
      ["inletStatic","Inlet gas pressure — static","in.wc"],["inletDynamic","Inlet gas pressure — dynamic","in.wc"],
      ["manifold","Manifold pressure","in.wc"],["tempRise","Temperature rise (ΔT)","°F"],
      ["coAirFree","Flue CO (air-free)","ppm"],["co2","CO₂","%"],["o2","O₂","%"],
      ["flameUa","Flame rectification","µA"],["supplyTemp","Supply air","°F"],["returnTemp","Return air","°F"],
    ],
    checks:[
      ["limitsTested","Safety limits tested (high-limit, roll-out, pressure switch) — gas shuts off"],
      ["ventingOk","Venting, combustion air and clearances checked"],
      ["coAlarm","CO alarm present and working"],
      ["leftSafe","Appliance left in safe operating condition", true],
    ]},
  refrigeration:{
    fields:[["suction","Suction pressure","psig"],["head","Head (discharge) pressure","psig"],["superheat","Superheat","°F"],["subcool","Subcooling","°F"],["outdoor","Outdoor ambient","°F"],["added","Refrigerant added","lb"],["recovered","Refrigerant recovered","lb"]],
    checks:[["leakChecked","System leak-checked after work"],["labelled","Service label updated on equipment"],["leftSafe","System left in safe operating condition", true]]},
  electrical:{
    fields:[["voltage","Line voltage","V"],["amperage","Load current","A"],["insulation","Insulation resistance","MΩ"]],
    checks:[["polarity","Polarity verified"],["gfci","GFCI / AFCI tested"],["leftSafe","Installation left safe and covers secured", true]]},
  plumbing:{
    fields:[["staticPsi","Static pressure","psi"],["flow","Flow","gpm"],["waterTemp","Hot water temperature","°F"]],
    checks:[["noLeaks","No leaks at connections"],["leftSafe","System left in safe working order", true]]},
  handyman:{ fields:[["measure","Key measurement","in"]], checks:[["leftSafe","Work area left safe", true]] },
  gc:{ fields:[["measure","Key measurement","ft"]], checks:[["leftSafe","Work area left safe", true]] },
  /* R34: no-licence trades — one generic "work area left safe" item: blocks the technician's submit, an approver can close with a
     reason (not a safety item). CR1c (owner decision, option c): the clean-up part is the built-in "Work area cleaned up" reminder
     (CR_CLEAN), the same as every other trade. The key stays leftSafe (old jobs keep their tick; only the label changed). */
  painting:{ fields:[["measure","Key measurement","sq ft"]], checks:[["leftSafe","Work area left safe", true]] },
  carpentry:{ fields:[["measure","Key measurement","in"]], checks:[["leftSafe","Work area left safe", true]] },
};
/* R29 (owner decision): no apprentice role. A saved "apprentice" user is read as a technician with no gas licence (normalizeUser). */
const ROLE_LABELS = {owner:"Owner / Admin", dispatcher:"Dispatcher", supervisor:"Team Leader", solo:"Self-employed (Solo)", technician:"Technician", accountant:"Accountant"};
/* Contractor registration (Solo role, rule R27): province or territory where the contractor is registered. */
const PROVINCES = ["Ontario","Alberta","British Columbia","Manitoba","New Brunswick","Newfoundland and Labrador","Nova Scotia","Prince Edward Island","Quebec","Saskatchewan","Northwest Territories","Nunavut","Yukon"];
const STATUSES = ["assigned","en_route","arrived","working","completion_review","completed"];
const STATUS = {
  assigned:{label:"Assigned", c:"slate", next:"Start driving"},
  en_route:{label:"En route", c:"info", next:"I've arrived"},
  arrived:{label:"On site", c:"violet", next:"Start work"},
  working:{label:"Working", c:"warn", next:"Submit for review"},
  completion_review:{label:"In review", c:"teal", next:"Approve & close"}, /* CAL1b S9: teal everywhere (same as the calendar) */
  completed:{label:"Closed", c:"ok", next:""},
};
const JOB_TYPES = ["inspection","maintenance","repair","installation","replacement","emergency"];
const PRIORITIES = ["low","normal","high","emergency"];
const PRIO_C = {low:"slate", normal:"info", high:"warn", emergency:"bad"};
const FEEDBACK_STATUSES = ["New","Under review","Planned","Implemented","Declined","Duplicate"];
const MEDIA_CATS = ["Before","After","Nameplate","Issue found","Receipt","Other"];
const QR_CONSENT_VERSION = "qr-consent v0.1 (draft, not yet legally reviewed)";
/* Shown on every screen until the safety rules are checked by a qualified reviewer. Set to true only after that approval. */
const RULES_APPROVED = false;
const RULES_WARNING = "Safety rules not yet approved against Ontario gas and building codes (TSSA). Do not use for real work.";
const LOGIN_WARNING = "Prototype: “Viewing as” can pick any user, so the licence rules (G3/G2/G1) are not real security until a real login is added.";
/* A3 hook: the sign-in warning texts (banner: long / short; Launch readiness: launch). These texts here; the server build
   (src/server/js/late) describes its real sign-in instead. */
function loginWarning(){ return {long:LOGIN_WARNING, short:"“Viewing as” is not real security.", launch:"Not built in this prototype. Today anyone with the link can switch roles. “Viewing as” can pick any user, so the licence rules (G3/G2/G1) are not real security until a real login is added."}; }
/* Gas licence on each user: "none" | "G3" | "G2" | "G1" (G1 is the highest). */
const GAS_LICENCES = ["none","G3","G2","G1"];
const LIC_RANK = {none:0, G3:1, G2:2, G1:3};
const AV_COLORS = ["#1f74db","#e8402f","#0f7c8c","#6d4fd8","#b26a00","#14804a","#c0267a","#475569"];

/* ------------------------------ UTIL ------------------------------ */
const $ = (s, r)=> (r||document).querySelector(s);
const $$ = (s, r)=> Array.from((r||document).querySelectorAll(s));
const el = html=>{ const t=document.createElement("template"); t.innerHTML=String(html).trim(); return t.content.firstElementChild; };
const esc = s=>String(s??"").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const now = ()=>new Date().toISOString();
const uid = p=>p+"_"+Math.random().toString(36).slice(2,10);
const DAY = 86400000;
const ts = iso=> iso ? new Date(iso).getTime() : 0; /* empty/missing → 0; UNREADABLE → NaN on purpose: ~15 safety checks rely on it (badDate etc.). Do not change — sorts use tsSort. */
const tsSort = iso=>{ const t = ts(iso); return Number.isFinite(t) ? t : 0; }; /* round 1q: sort-only key, never NaN */
/* Any date that can't be read shows as "date can't be read" (never "Invalid Date"). */
const BAD_DATE_TXT = "date can't be read";
const isBadIso = iso=> isNaN(new Date(iso).getTime());
const fmtTime = iso=> !iso ? "—" : isBadIso(iso) ? BAD_DATE_TXT : new Date(iso).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});
const fmtDay = iso=>{
  if (!iso) return "—";
  if (isBadIso(iso)) return BAD_DATE_TXT;
  const d = new Date(iso), t = new Date(); const diff = Math.round((new Date(d.toDateString()) - new Date(t.toDateString()))/DAY);
  if (diff===0) return "Today"; if (diff===1) return "Tomorrow"; if (diff===-1) return "Yesterday";
  return d.toLocaleDateString(undefined,{weekday:"short", month:"short", day:"numeric"});
};
const fmtDate = iso=> !iso ? "—" : isBadIso(iso) ? BAD_DATE_TXT : fmtDay(iso)+" · "+fmtTime(iso);
const fmtDateOnly = iso=> !iso ? "—" : isBadIso(iso) ? BAD_DATE_TXT : new Date(iso).toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"});
const ago = iso=>{
  if (!iso) return ""; const s = (Date.now()-ts(iso))/1000;
  if (s<60) return "just now"; if (s<3600) return Math.floor(s/60)+"m ago"; if (s<86400) return Math.floor(s/3600)+"h ago";
  if (s<86400*7) return Math.floor(s/86400)+"d ago"; return fmtDateOnly(iso);
};
const money = n=> "$"+Number(n||0).toLocaleString(undefined,{minimumFractionDigits:2, maximumFractionDigits:2});
const sameDay = (a,b)=> new Date(a).toDateString()===new Date(b).toDateString();
const cap = s=> String(s||"").charAt(0).toUpperCase()+String(s||"").slice(1);
const initials = n=> String(n||"?").split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join("").toUpperCase();
function avatar(u, size){
  const n = u?.name||"?"; let h=0; for (const ch of n) h=(h*31+ch.charCodeAt(0))>>>0;
  return `<span class="avatar ${size||""}" style="--av:${AV_COLORS[h%AV_COLORS.length]}" title="${esc(n)}">${esc(initials(n))}</span>`;
}
function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function lsSet(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
function lsRemove(k){ try{ localStorage.removeItem(k); }catch(e){} }
function toLocalInput(iso){ const d = iso?new Date(iso):new Date(); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; }
function mapsUrl(addr){ return "https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(addr||""); }
/* At most 2 toasts show at once, so they never cover much of the page. Success toasts go away sooner.
   Error toasts come first: they are kept after (in front of) success toasts, and an older success toast goes first when there are too many.
   Each toast gets a number in the order shown (_at). onSubmit / withBusy note the last number when an action starts (ACTION_START).
   While another action is still running, the start is not moved, so its errors are not cleared by the other action's success.
   Errors shown while an action runs (_act) and after it started are never dropped by the limit: the stack may grow to MAX_KEEP to fit them. */
const MAX_TOASTS = 2, MAX_KEEP = 4;
let TOAST_N = 0, ACTION_START = 0, BUSY_N = 0, ACTION_N = 0;
const markActionStart = ()=>{ if (!BUSY_N) ACTION_START = TOAST_N; };
/* kind "info" (e.g. the one-time access-log notice): an information icon and a close button. Other toasts never remove it:
   it stays its full time unless the person closes it. Its timer waits while the close button has the pointer or the keyboard
   focus. When it is added and too many toasts show, it removes only plain success toasts (no error, no action button).
   Trimming in toast() never removes the notice or a toast with an action button (Undo, toastAction): they are not trim
   candidates at all. When only those and errors are left, one more toast is allowed; past that an error from an earlier
   action goes (as before), and past MAX_KEEP the oldest error. (toastAction's own MAX_KEEP limit may still drop an older
   plain or action toast, never the notice or an error.) */
const isInfoToast = x=> x.classList.contains("info");
const hasToastAction = x=> !!x.querySelector(".toastbtn");
function toast(msg, kind, ms){
  const info = kind==="info";
  const t = el(`<div class="toast ${kind||""}">${icon(kind==="bad"?"alert":info?"info":"check","sm")}<span>${esc(msg)}</span>${info?`<button type="button" class="toastx" aria-label="Close this notice">${icon("x","sm")}</button>`:""}</div>`);
  if (info) infoToastTimer(t, ms || 9000);
  const box = $("#toasts"); t._at = ++TOAST_N; t._act = BUSY_N > 0;
  /* The same message already showing (e.g. a retry with the same mistake) is replaced, not shown twice. */
  $$(".toast", box).forEach(x=>{ if (x.classList.contains("bad")===(kind==="bad") && x.textContent===t.textContent) x.remove(); });
  /* A success (e.g. after a form was saved and closed) clears only error toasts shown BEFORE the current action started —
     they belonged to earlier tries. Errors from this action (e.g. "Saved, but … couldn't be recorded") stay. */
  /* Form check messages (fieldErr, e.g. "Give a reason.") are cleared by any later success. */
  if (kind!=="bad" && !info) $$(".toast.bad", box).forEach(x=>{ if (!x._keep && (x._val || (x._at||0) <= ACTION_START)) x.remove(); });
  if (kind==="bad") box.appendChild(t); else box.insertBefore(t, $(".toast.bad", box));
  if (!info) setTimeout(()=>t.remove(), ms || (kind==="bad" ? 4200 : 2600));
  /* Never remove the toast just added: drop an older success toast first, then errors from earlier actions.
     Errors from the current action stay (up to MAX_KEEP toasts in all); only past that the oldest goes. */
  while (box.children.length > MAX_TOASTS){
    const rest = [...box.children].filter(x=>x!==t);
    /* Other success toasts go first; the info notice is never dropped. Only the notice and errors left: one more toast is
       allowed before an error from an earlier action goes (as without the notice). */
    const ok = rest.filter(x=>!isInfoToast(x) && !hasToastAction(x)), plain = ok.find(x=>!x.classList.contains("bad"));
    if (plain){ plain.remove(); continue; }
    if (info || (rest.some(x=>isInfoToast(x) || hasToastAction(x)) && box.children.length <= MAX_TOASTS+1)) break;
    const drop = ok.find(x=>!x._keep && (!x._act || (x._at||0) <= ACTION_START || x._val)) || (box.children.length > MAX_KEEP ? ok[0] : null);
    if (!drop) break; drop.remove();
  }
  return t;
}
/* The info toast's timer (ms) and close button. The timer waits while the pointer is on the close button or it has the
   keyboard focus. Closing (button or timer) while the focus is on the button gives the focus back to where it was before. */
function infoToastTimer(t, ms){
  const b = $(".toastx", t), before = document.activeElement;
  let left = ms, start = Date.now(), tm = null, held = 0;
  const close = ()=>{ clearTimeout(tm); const had = t.contains(document.activeElement); t.remove();
    if (!had) return;
    if (before && before!==document.body && before.isConnected && typeof before.focus==="function") before.focus({preventScroll:true});
    else { const m = $("#main"); if (m){ if (!m.hasAttribute("tabindex")){ m.setAttribute("tabindex", "-1"); m.addEventListener("blur", ()=>m.removeAttribute("tabindex"), {once:true}); } m.focus({preventScroll:true}); if (document.activeElement!==m) m.removeAttribute("tabindex"); } } };
  const run = ()=>{ clearTimeout(tm); start = Date.now(); tm = setTimeout(close, Math.max(0, left)); };
  const hold = ()=>{ if (held++ === 0){ clearTimeout(tm); left -= Date.now()-start; } };
  const resume = ()=>{ if (held > 0 && --held === 0) run(); };
  b.addEventListener("click", close);
  b.addEventListener("pointerenter", hold); b.addEventListener("pointerleave", resume);
  b.addEventListener("focus", hold); b.addEventListener("blur", resume);
  run();
}
/* Form validation error: show it, then scroll the field into view and focus it (so it isn't hidden on a phone). */
function fieldErr(input, msg){
  toast(msg, "bad")._val = true;
  if (!input || typeof input.focus!=="function") return;
  /* Step form: first show the step that holds this field. */
  goStep(input);
  try{ input.scrollIntoView({block:"center"}); }catch(e){}
  try{ input.focus({preventScroll:true}); }catch(e){}
}
let downloadsApi;
/* The claude.ai downloads service, or null. Only a real service object is kept in downloadsApi: a failed look-up is NOT
   stored, so the next download tries again (one early failure must not break every download until reload).
   Used by downloadFile and the "Export all data" button (15-export.js). rethrow: a look-up that throws is logged and the
   error is passed on (downloadFile shows its own message for it, as before); otherwise it gives null. */
async function getDownloadsApi(rethrow){
  if (downloadsApi && typeof downloadsApi==="object") return downloadsApi;
  if (!(window.claude && window.claude.use)) return null;
  try{
    const api = await window.claude.use("downloads");
    if (api && typeof api==="object"){ downloadsApi = api; return api; }
    console.error("downloads service look-up failed: no service returned");
  }catch(e){ console.error("downloads service look-up failed", e); if (rethrow) throw e; }
  return null;
}
async function downloadFile(name, text){
  try{
    const api = await getDownloadsApi(true);
    if (!api){ toast("Downloads aren't available in this view.", "bad"); return false; }
    await api.save({filename:name, data:text});
    return true;
  }catch(e){
    if (e && e.code==="declined") return false;
    toast(e && e.code==="rate_limited" ? "A download is already waiting for your OK." : "Couldn't save the file.", "bad");
    return false;
  }
}
function toCSV(rows){ return rows.map(r=>r.map(v=>{ let s=String(v??""); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'"+s; return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s; }).join(",")).join("\n"); }
/* Empty state: small isometric illustration with the icon floating above it (static when reduced motion is on). */
function emptyState(ic, msg){
  return `<div class="empty"><svg class="iso" viewBox="0 0 160 120" aria-hidden="true">
    <defs><linearGradient id="isoT" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5fb6ff"/><stop offset="1" stop-color="#1f74db"/></linearGradient>
    <linearGradient id="isoL" x1="0" x2="1"><stop offset="0" stop-color="#173a6e"/><stop offset="1" stop-color="#1d4c8f"/></linearGradient>
    <linearGradient id="isoR" x1="0" x2="1"><stop offset="0" stop-color="#123059"/><stop offset="1" stop-color="#0d2445"/></linearGradient>
    <radialGradient id="isoS"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>
    <ellipse cx="80" cy="104" rx="52" ry="9" fill="url(#isoS)"/>
    <path d="M80 54 122 74 80 94 38 74z" fill="url(#isoT)"/><path d="M38 74v8l42 20v-8z" fill="url(#isoL)"/><path d="M122 74v8L80 102v-8z" fill="url(#isoR)"/>
    <g class="isofloat"><circle cx="80" cy="40" r="24" fill="var(--surface)" stroke="var(--border)"/><g transform="translate(68 28)" style="color:var(--primary)"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${Object.hasOwn(ICONS, ic) ? ICONS[ic] : ICONS.sparkle}</svg></g></g>
  </svg><div>${esc(msg)}</div></div>`;
}
/* URL allow-list for anything that comes from the database.
   kind "img"   : <img src>   — https:, local blob:, data:image/*
   kind "media" : <video>/<audio> src — https:, local blob:, data:image/*, data:video/*, data:audio/*
   kind "href"  : links       — https:, local blob:, data:image/(png|jpeg|gif|webp)
   Anything else (javascript:, http:, other data: types) returns "". */
const LOCAL_BLOBS = new Set();
function localBlobUrl(file){ const u = URL.createObjectURL(file); LOCAL_BLOBS.add(u); return u; }
function revokeLocalBlob(u){ if (u && LOCAL_BLOBS.has(u)){ URL.revokeObjectURL(u); LOCAL_BLOBS.delete(u); } }
function safeUrl(u, kind){
  const s = String(u??"").trim(); if (!s) return "";
  if (/^https:\/\//i.test(s)){ try{ new URL(s); return s; }catch(e){ return ""; } }
  /* http: only for this page's own origin (e.g. a file service on the same host). */
  if (/^http:\/\//i.test(s)){ try{ const x = new URL(s); return x.origin===location.origin ? x.href : ""; }catch(e){ return ""; } }
  if (/^blob:/i.test(s)) return LOCAL_BLOBS.has(s) ? s : "";
  if (kind==="href") return /^data:image\/(png|jpeg|gif|webp)[;,]/i.test(s) ? s : "";
  if (/^data:image\//i.test(s)) return s;
  if (kind==="media" && /^data:(video|audio)\//i.test(s)) return s;
  return "";
}
/* Busy guards: ignore repeat clicks/submits while an async save is running. */
/* Every action first checks the current person (requireMe: one read of their record), unless opts.noUser
   (first-start setup and the "setup not finished" screen, where no one is chosen yet). R27 (Solo) is per job path
   (round 18b): it is enforced on the job itself — can.* / jobGate / freshJob (gas-rule jobs only) — never here
   (round 18c: the unused job-less soloGate call was removed). opts.redTag only marks red tag writes (never blocked by R27). */
function withBusy(btns, fn, opts){
  const list = (Array.isArray(btns) ? btns : [btns]).filter(Boolean);
  return async (...a)=>{
    if (!list.length || list[0].dataset.busy) return;
    /* Offline round 1: an online-only button does nothing while offline (it is also shown disabled). */
    if (list.some(b=>b.hasAttribute("data-online")) && needSignal()) return;
    markActionStart(); BUSY_N++; ACTION_N++;
    list.forEach(b=>{ b.dataset.busy = "1"; b.disabled = true; });
    try{ if (!opts?.noUser && !(await requireMe())) return; return await fn(...a); }
    catch(e){ console.error(e); toast("Something went wrong. Check the result before trying again.", "bad"); }
    finally{ BUSY_N--; list.forEach(b=>{ delete b.dataset.busy; reEnable(b); }); }
  };
}
/* Long forms: one step per screen (round 14). Fields are grouped in <div class="fstep" data-title="…">; only the current step
   shows, with a step indicator under the title and Back / Next in the footer. The save button shows on the last step, or on
   every step with opts.saveAny (editing an existing record). Nothing else changes: the form is still submitted as one form,
   and its own checks run on submit — fieldErr() then jumps to the step with the field in error. */
function goStep(node){ const st = node && node.closest ? node.closest(".fstep") : null; if (st && st.hidden && st._go) st._go(); }
function stepWizard(form, opts){
  opts = opts||{};
  const steps = $$(".fstep", form); if (steps.length<2) return;
  const mh = $(".mh", form), mf = $(".mf", form), submit = $("button:not([type=button])", mf);
  const ind = el(`<div class="fsteps"><div class="fstepbar" aria-hidden="true">${steps.map(()=>"<i></i>").join("")}</div><div class="fsteplb" aria-live="polite"></div></div>`);
  if (mh) mh.after(ind); else form.prepend(ind);
  const back = el(`<button type="button" class="btn" data-back>${icon("back","sm")} Back</button>`);
  const next = el(`<button type="button" class="btn ${opts.saveAny?"":"primary"}" data-next>Next ${icon("chev","sm")}</button>`);
  if (submit) submit.before(back, next); else mf.append(back, next);
  let cur = 0;
  const show = i=>{
    cur = Math.max(0, Math.min(steps.length-1, i));
    steps.forEach((st,k)=>{ st.hidden = k!==cur; });
    $$(".fstepbar i", ind).forEach((x,k)=>{ x.className = k<cur?"done":k===cur?"cur":""; });
    $(".fsteplb", ind).textContent = `Step ${cur+1} of ${steps.length} · ${steps[cur].dataset.title||""}`;
    back.hidden = cur===0; next.hidden = cur===steps.length-1;
    if (submit) submit.hidden = !(opts.saveAny || cur===steps.length-1);
    form.scrollTop = 0;
    if (opts.onShow) opts.onShow(cur);
  };
  const focusFirst = ()=>{ const f = $$("input:not([type=hidden]):not([type=file]),select,textarea", steps[cur]).find(x=>!x.disabled && x.getClientRects().length); if (f) try{ f.focus({preventScroll:true}); }catch(e){} };
  steps.forEach((st,k)=>{ st._go = ()=>show(k); });
  back.addEventListener("click", ()=>{ show(cur-1); focusFirst(); });
  next.addEventListener("click", ()=>{ show(cur+1); focusFirst(); });
  /* Enter in a field moves to the next step instead of saving half the form. */
  form.addEventListener("keydown", e=>{
    if (e.key!=="Enter" || opts.saveAny || cur>=steps.length-1) return;
    if (!e.target.matches || !e.target.matches("input:not([type=checkbox]):not([type=radio]):not([type=file])")) return;
    e.preventDefault(); next.click();
  });
  form._step = show;
  show(0);
}
/* App forms skip the browser's own validation bubbles: every submit handler checks its fields itself and shows the app message. */
function onSubmit(form, fn, opts){
  form.noValidate = true;
  form.addEventListener("submit", async e=>{
    e.preventDefault();
    if (form.dataset.busy) return;
    /* Offline round 1: an online-only form (data-online) is not sent while offline — what was typed stays in it. */
    if (form.hasAttribute("data-online") && needSignal()) return;
    markActionStart();
    const btns = $$("button:not([type=button])", form);
    /* A date/time the browser can't read (half typed) would otherwise be saved as empty. Number fields check this themselves. */
    /* A field on a step that is not shown right now (step forms) is still checked. */
    const hiddenOff = x=>{ for (let n = x.parentElement; n && n!==form; n = n.parentElement) if (n.hidden && !n.classList.contains("fstep")) return true; return x.hidden; };
    const bad = $$("input:not([type=number])", form).find(x=>!x.disabled && !hiddenOff(x) && x.validity && x.validity.badInput);
    if (bad){ const l = bad.closest(".field")?.querySelector("label")?.textContent.replace(/\s*\*\s*$/,"") || "A date"; fieldErr(bad, `${l}: this entry is not complete. Finish it or clear it.`); return; }
    form.dataset.busy = "1"; btns.forEach(b=>b.disabled = true); BUSY_N++; ACTION_N++;
    try{ if (!opts?.noUser && !(await requireMe())) return; await fn(e); }
    catch(err){ console.error(err); toast("Something went wrong. Check the result before trying again.", "bad"); }
    finally{ BUSY_N--; delete form.dataset.busy; btns.forEach(reEnable); }
  });
}
const ACTIVE_KEYS = new Set();
async function once(key, fn){ if (ACTIVE_KEYS.has(key)) return; ACTIVE_KEYS.add(key); try{ return await fn(); } finally{ ACTIVE_KEYS.delete(key); } }
/* Strict number check: plain decimal only (no hex, exponent, Infinity). */
function parseNum(v, allowNeg){
  const s = String(v??"").trim();
  if (!/^-?(\d+(\.\d+)?|\.\d+)$/.test(s)) return null;
  const n = Number(s); if (!Number.isFinite(n)) return null;
  if (n<0 && !allowNeg) return null;
  return n;
}
const SAFE_ID = /^[\w-]+$/;
const firstName = n=> String(n||"").trim().split(/\s+/)[0] || "";
const validDate = v=> { const d = new Date(v); return isNaN(d.getTime()) ? null : d; };

