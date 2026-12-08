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
const ROLE_LABELS = {owner:"Owner / Admin", dispatcher:"Dispatcher", supervisor:"Supervisor", solo:"Self-employed (Solo)", technician:"Technician", accountant:"Accountant"};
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
function toast(msg, kind, ms){
  const t = el(`<div class="toast ${kind||""}">${icon(kind==="bad"?"alert":"check","sm")}<span>${esc(msg)}</span></div>`);
  const box = $("#toasts"); t._at = ++TOAST_N; t._act = BUSY_N > 0;
  /* The same message already showing (e.g. a retry with the same mistake) is replaced, not shown twice. */
  $$(".toast", box).forEach(x=>{ if (x.classList.contains("bad")===(kind==="bad") && x.textContent===t.textContent) x.remove(); });
  /* A success (e.g. after a form was saved and closed) clears only error toasts shown BEFORE the current action started —
     they belonged to earlier tries. Errors from this action (e.g. "Saved, but … couldn't be recorded") stay. */
  /* Form check messages (fieldErr, e.g. "Give a reason.") are cleared by any later success. */
  if (kind!=="bad") $$(".toast.bad", box).forEach(x=>{ if (!x._keep && (x._val || (x._at||0) <= ACTION_START)) x.remove(); });
  if (kind==="bad") box.appendChild(t); else box.insertBefore(t, $(".toast.bad", box));
  setTimeout(()=>t.remove(), ms || (kind==="bad" ? 4200 : 2600));
  /* Never remove the toast just added: drop an older success toast first, then errors from earlier actions.
     Errors from the current action stay (up to MAX_KEEP toasts in all); only past that the oldest goes. */
  while (box.children.length > MAX_TOASTS){
    const rest = [...box.children].filter(x=>x!==t);
    const drop = rest.find(x=>!x.classList.contains("bad")) || rest.find(x=>!x._keep && (!x._act || (x._at||0) <= ACTION_START || x._val)) || (box.children.length > MAX_KEEP ? rest[0] : null);
    if (!drop) break; drop.remove();
  }
  return t;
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
async function downloadFile(name, text){
  try{
    if (downloadsApi===undefined) downloadsApi = (window.claude && window.claude.use) ? await window.claude.use("downloads") : null;
    if (!downloadsApi){ toast("Downloads aren't available in this view.", "bad"); return false; }
    await downloadsApi.save({filename:name, data:text});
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

/* ------------------------------ DATA LAYER ------------------------------ */
/* In-memory store with the same API as the shared db. Used only when shared
   storage can't be reached (local preview), so every screen stays usable.
   Nothing written here survives a reload. */
class MemDB {
  constructor(){ this.cols = {}; }
  _col(p){ return (this.cols[p] = this.cols[p] || {}); }
  doc(path){
    const i = path.lastIndexOf("/"), col = path.slice(0,i), id = path.slice(i+1), self = this;
    return {
      id,
      async get(){ const d = self._col(col)[id]; return {id, exists:!!d, data:()=>d?JSON.parse(JSON.stringify(d)):undefined}; },
      async set(data){ self._col(col)[id] = JSON.parse(JSON.stringify(data)); },
      async update(data){ const c=self._col(col); c[id] = Object.assign(c[id]||{}, JSON.parse(JSON.stringify(data))); },
      collection(name){ return self.collection(path+"/"+name); },
    };
  }
  collection(path){
    const self = this; let order = null, lim = null;
    const q = {
      orderBy(f, dir){ order=[f, dir||"asc"]; return q; },
      limit(n){ lim=n; return q; },
      async get(){
        let docs = Object.entries(self._col(path)).map(([id,d])=>({id, data:()=>JSON.parse(JSON.stringify(d)), _d:d}));
        if (order) docs.sort((a,b)=>{ const x=a._d[order[0]], y=b._d[order[0]]; return (x>y?1:x<y?-1:0)*(order[1]==="desc"?-1:1); });
        if (lim) docs = docs.slice(0,lim);
        return {docs};
      },
      async add(data){ const id = uid("d"); self._col(path)[id] = JSON.parse(JSON.stringify(data)); return {id}; },
      doc(id){ return self.doc(path+"/"+id); },
    };
    return q;
  }
}

let db = null, assets = null, mode = "loading"; // live | preview
/* true when the live server was there but couldn't be read, so example data is shown instead (no reset; real drafts kept). */
let PREVIEW_FALLBACK = false;
/* The old "extractions" sub-collection (gauge read from a photo) is no longer read or shown. Old docs stay in the db untouched. */
const SUB = ["notes","media","materials","events","help"];
const emptySub = ()=>({notes:[],media:[],materials:[],events:[],help:[]});
let S = {
  config:{ companyName:"Your Company", activeTheme:"hvac", trades:["hvac"], theme:"system",
    modules:{leakTest:true, gps:false, skillPassport:true, techTasks:true},
    gpsPolicy:{enabled:false, scope:"Company service area only", activeJobOnly:true, notes:"Location is off. When turned on, it is only visible while a technician is actively on a scheduled job — never outside job hours, never as background tracking."} },
  users:[], customers:[], equipment:[], jobs:[], feedback:[], notifications:[], consent:[], hazards:[], hzreports:[], teams:[], auditlog:[],
  jobSub:{}, van:{},
  role:"technician", userId:null, loadErrors:[], configExists:false,
  view:{tab:"dashboard", jobId:null, jobTab:"overview", equipmentId:null, customerId:null},
  ui:{boardMode:"board", archive:{q:"",from:"",to:"",tech:"",type:""}, expenseFilter:"pending", settingsTab:"company", eqQ:"", custQ:"", auditQ:"", jobsQ:"", jobsF:"today", eqF:"all", custF:"all", vanQ:"", rtF:"open"},
};
/* Default settings, kept for "Reset to example data" (preview only). */
const CONFIG0 = JSON.parse(JSON.stringify(S.config));

async function boot(){
  try{
    if (window.claude && window.claude.use){
      db = await window.claude.use("db");
      try{ assets = await window.claude.use("assets"); }catch(e){ assets = null; }
    }
  }catch(e){ db = null; }
  if (db){
    mode = "live";
    const ok = await loadAll();
    if (!ok){ db = new MemDB(); mode = "preview"; PREVIEW_FALLBACK = true; await seedPreview(); await loadAll(); }
    /* Live db: never write example data. Empty team (and every read worked) = first start. */
    else if (!S.loadErrors.length && !S.users.length){ showSetup(); return; }
    /* This device's own setup owner was turned off as a duplicate: keep showing that, never log in as someone else. */
    const blk = lsGet(SETUP_BLOCKED_KEY);
    if (blk){
      const bu = userById(blk);
      /* An account the owner turned back on (active) is no longer blocked, even if the old duplicate marker is still there. */
      if (bu && bu.active===false){ showSetupBlocked(DUP_MSG); return; }
      if (bu) lsRemove(SETUP_BLOCKED_KEY);
    }
  } else {
    db = new MemDB(); mode = "preview"; await seedPreview(); await loadAll();
  }
  restoreUser();
}
const SETUP_BLOCKED_KEY = "sr_setup_blocked";
const DUP_MSG = "Another device finished setup first. Ask that owner to add you.";
/* Full-screen "setup not finished" message (with a Reload button). */
function setupStopHtml(msg, pick){
  return `<div class="row">${brandMark(40)}<div><h2 id="setupH">Setup not finished on this device</h2></div></div>
    <div class="callout bad mt" role="alert">${icon("alert","sm")}<div>${esc(msg)}</div></div>
    <div class="mf">${pick?`<button type="button" class="btn" data-pick>Pick a person</button>`:""}<button type="button" class="btn primary" data-reload>Reload</button></div>`;
}
/* "Pick a person" on the blocked screen: forget the blocked marker and show the person picker.
   (Prototype: the picker is accepted on this device only — there is no real login yet.) */
async function pickFromBlocked(wrap){
  /* If the team list can't be read, stay on this screen (and keep the blocked marker). */
  if (!(await loadAll()) || (S.loadErrors||[]).includes("users")){ toast("Couldn't load the team list. Check the connection and try again.", "bad"); return; }
  lsRemove(SETUP_BLOCKED_KEY);
  wrap.remove();
  draftFlushAll(); S.userId = null; S.role = "technician"; S.ui.pickMsg = "Pick who is using this device."; render();
}
function showSetupBlocked(msg){
  renderBanner();
  const wrap = el(`<div id="setup" role="dialog" aria-modal="true" aria-labelledby="setupH"><div class="card setupcard">${setupStopHtml(msg, true)}</div></div>`);
  document.body.appendChild(wrap);
  $("[data-reload]", wrap).addEventListener("click", ()=>location.reload());
  const pb = $("[data-pick]", wrap); pb.addEventListener("click", withBusy(pb, ()=>pickFromBlocked(wrap), {noUser:true}));
}

async function loadAll(){
  const errors = [];
  const tryGet = (label, p)=> p.then(r=>r, e=>{ console.error("read failed", label, e); errors.push(label); return null; });
  const keepSafe = docs=> docs.filter(d=>SAFE_ID.test(String(d.id)));
  try{
    const cfg = await db.doc("app/config").get();
    S.configExists = !!cfg.exists;
    if (cfg.exists){ const c = cfg.data(); S.config = Object.assign({}, S.config, c, {modules:Object.assign({}, S.config.modules, c.modules||{}), gpsPolicy:Object.assign({}, S.config.gpsPolicy, c.gpsPolicy||{})}); }
    const names = ["users","customers","equipment","jobs","feedback","consent","hazards","hzreports","teams","auditlog"];
    const snaps = await Promise.all(names.map(n=>tryGet(n, db.collection(n).get())));
    /* A failed read keeps what was already loaded instead of replacing it with an empty list. */
    names.forEach((n,i)=>{ if (snaps[i]) S[n] = keepSafe(snaps[i].docs).map(d=>Object.assign({id:d.id}, d.data())); });
    const ns = await tryGet("notifications", db.collection("notifications").orderBy("at","desc").limit(100).get());
    if (ns){ S.notifications = keepSafe(ns.docs).map(d=>Object.assign({id:d.id}, d.data())); alertPrime(); /* D11: these don't ring (D13: unread level-1 ones do) */
      /* Round 2c W2: the pinned notices are read AFTER the first screen (not awaited here — van stock, job details and the
         screen don't wait for it), then the screen is redrawn. Ones it adds don't ring (except unread level-1, D13). */
      noticePinStart(); }
    /* Van stock: one record per person ({items:[…]}). A failed read keeps the lists already loaded. */
    const vs = await tryGet("van stock", db.collection("vanstock").get());
    if (vs){ const v = {}; keepSafe(vs.docs).forEach(d=>{ v[d.id] = objList((d.data()||{}).items); }); S.van = v; }
    S.users.forEach(normalizeUser);
    const subOk = await Promise.all(S.jobs.map(j=>loadJobSub(j.id)));
    if (subOk.some(x=>!x)) errors.push("job details");
    S.loadErrors = errors;
    return true;
  }catch(e){ console.error("loadAll failed", e); return false; }
}
/* First start on an empty live db: create the company and the first owner. */
function showSetup(){
  renderBanner();
  const wrap = el(`<div id="setup" role="dialog" aria-modal="true" aria-labelledby="setupH"><form class="card setupcard">
    <div class="row">${brandMark(40)}<div><h2 id="setupH">Set up SafeRoutine</h2><div class="hint">No team members yet. Create your company and your owner account.</div></div></div>
    ${RULES_APPROVED?"":`<div class="callout warn mt">${icon("alert","sm")}<div>${esc(RULES_WARNING)}</div></div>`}
    <div class="stack mt">
      <div class="field"><label>Company name *</label><input name="companyName" value="${esc(S.configExists && S.config.companyName!=="Your Company" ? S.config.companyName : "")}"></div>
      <div class="field"><label>Your name *</label><input name="name" autocomplete="name"></div>
      <div class="field"><label>Your role</label><input value="${esc(ROLE_LABELS.owner)}" disabled></div>
      ${pathsFieldHtml([], false)}
      <div class="field"><label>Gas licence (optional)</label><select name="gasLicence">${GAS_LICENCES.map(l=>`<option value="${l}">${l==="none"?"None":l}</option>`).join("")}</select></div>
      <div class="field"><label for="su_tssa">TSSA certificate number <span data-tssareq hidden>*</span><span data-tssaopt>(optional with no gas licence)</span></label><input name="tssaCertNumber" id="su_tssa" maxlength="60" aria-describedby="su_tssa_h"><div class="hint" id="su_tssa_h">Required with a G3, G2 or G1 gas licence (R39).</div></div>
    </div>
    <div class="mf"><button class="btn primary">${icon("check","sm")} Create and start</button></div></form></div>`);
  document.body.appendChild(wrap);
  const f = $("form", wrap);
  /* R39: the TSSA number is required when a gas licence is chosen. */
  const tssaUi = ()=>{ const g = f.gasLicence.value!=="none"; $("[data-tssareq]", f).hidden = !g; $("[data-tssaopt]", f).hidden = g; f.tssaCertNumber.setAttribute("aria-required", String(g)); };
  f.gasLicence.addEventListener("change", tssaUi); tssaUi();
  setTimeout(()=>f.companyName.focus(), 30);
  onSubmit(f, async ()=>{
    const companyName = f.companyName.value.trim(), name = f.name.value.trim();
    if (!companyName){ fieldErr(f.companyName, "Enter the company name."); return; }
    if (!name){ fieldErr(f.name, "Enter your name."); return; }
    if (GAS_LICENCES.includes(f.gasLicence.value) && f.gasLicence.value!=="none" && !tssaClean(f.tssaCertNumber.value)){ fieldErr(f.tssaCertNumber, "Enter your TSSA certificate number — required with a gas licence (R39)."); return; }
    /* R34: the company's trade paths (one or more). */
    const paths = pathsFromForm(f); if (!paths.length){ fieldErr($("input[name=path]", f), "Choose at least one trade path."); return; }
    /* Someone may have finished setup on another device. */
    let snap;
    try{ snap = await db.collection("users").get(); }catch(e){ console.error(e); toast("Couldn't check the team list. Try again.","bad"); return; }
    if (snap.docs.length){ toast("This company was already set up. Loading it now."); await loadAll(); wrap.remove(); restoreUser(); return; }
    { const cp = {companyName, paths};
      const tr = Object.keys(THEMES).filter(t=>paths.includes(pathOfTrade(t)));
      if (!tr.includes(S.config.activeTheme)) cp.activeTheme = tr[0];
      if (!(await writeConfig(cp))) return; Object.assign(S.config, cp); }
    const id = uid("user");
    const u = {name, email:"", role:"owner", trade:S.config.activeTheme||"hvac", supervisorId:null, credentials:[],
      gasLicence:GAS_LICENCES.includes(f.gasLicence.value)?f.gasLicence.value:"none", tssaCertNumber:tssaClean(f.tssaCertNumber.value), address:"", active:true, createdAt:now(), setupOwner:true};
    if (!(await writeDoc("users/"+id, u))) return;
    /* Two devices may finish setup at the same moment. Re-read: the earliest setup owner (createdAt, then id) is kept,
       every later one is turned off. Each device applies the same rule, so they agree.
       If this device's owner was turned off (or can't be confirmed), stay on the setup screen — never log in as someone else. */
    const stop = (msg, dup)=>{
      /* Remember it, so a reload shows this again instead of logging in as the other owner. */
      if (dup) lsSet(SETUP_BLOCKED_KEY, id);
      f.innerHTML = setupStopHtml(msg, dup);
      $("[data-reload]", f).addEventListener("click", ()=>location.reload());
      const pb = $("[data-pick]", f); if (pb) pb.addEventListener("click", withBusy(pb, ()=>pickFromBlocked(wrap), {noUser:true}));
    };
    let warn = "";
    try{
      const all = (await db.collection("users").get()).docs.map(d=>Object.assign({id:d.id}, d.data()));
      const mine = all.find(x=>x.id===id);
      if (!mine){ stop("Your owner account couldn't be found after saving. Reload the page and check the team list before going on."); return; }
      if (mine.active===false || mine.setupDuplicateOf){ stop(DUP_MSG, true); return; }
      const firsts = all.filter(x=>x.setupOwner && x.role==="owner" && x.active!==false)
        .sort((a,b)=> (ts(a.createdAt)||0)-(ts(b.createdAt)||0) || String(a.id).localeCompare(String(b.id)));
      if (firsts.length>1){
        const keep = firsts[0]; let failed = 0;
        for (const x of firsts.slice(1)) if (!(await writeDoc("users/"+x.id, {active:false, setupDuplicateOf:keep.id}, true, true))) failed++;
        if (keep.id!==id){ stop(DUP_MSG+(failed?" Your extra owner account couldn't be turned off here — ask that owner to turn it off under Team.":""), true); return; }
        warn = failed
          ? "Another owner account was created at the same moment on another device, and it couldn't be turned off. Turn it off under Team."
          : "Another owner account was created at the same moment on another device. It was turned off; yours is kept.";
      }
    }catch(e){ console.error(e); warn = "Couldn't double-check the team list after setup. Reload and check Team for a second owner account."; }
    await loadAll();
    if (!setUser(id, true)){ stop("Your owner account couldn't be loaded. Reload the page and check the team list before going on."); return; }
    wrap.remove();
    if (warn){ toast(warn, "bad"); const m = $("#main"); if (m) m.prepend(el(`<div class="callout bad" style="margin-bottom:12px">${icon("alert","sm")}<div>${esc(warn)}</div></div>`)); }
    else toast(`Welcome, ${firstName(name)}. Add your team under Team.`);
  }, {noUser:true});
}
function normalizeUser(u){
  /* R29: the apprentice role was removed. An old apprentice record becomes a technician. A valid gas licence already stored
     on it (e.g. G3) is kept; only when none is recorded is it "none" (flagged: not allowed field work until a G3 is recorded).
     The stored role is rewritten the next time the owner saves this person. */
  if (u.role==="apprentice"){ u.role = "technician"; if (!GAS_LICENCES.includes(u.gasLicence)) u.gasLicence = "none"; u.wasApprentice = true; } else delete u.wasApprentice;
  u.credentials = (u.credentials||[]).map(c=> typeof c==="string" ? {name:c, number:"", expires:""} : c);
  if (u.active===undefined) u.active = true;
  if (!GAS_LICENCES.includes(u.gasLicence)) u.gasLicence = "none";
  if (typeof u.tssaCertNumber!=="string") u.tssaCertNumber = "";
  if (typeof u.address!=="string") u.address = "";
  if (typeof u.contractorProvince!=="string" || !PROVINCES.includes(u.contractorProvince)) u.contractorProvince = "";
  if (typeof u.contractorRegNumber!=="string") u.contractorRegNumber = "";
  /* R34 (round 18): electrical / plumbing licence (owner-entered, free text). */
  u.electricalLicence = normTradeLic(u.electricalLicence); u.plumbingLicence = normTradeLic(u.plumbingLicence);
}
/* R34: an electrical / plumbing licence {type, number, expires: "yyyy-mm-dd" or ""} — or null when nothing is recorded.
   Free text only: the app knows no Ontario electrical / plumbing licence rules yet (pending research + owner approval). */
function normTradeLic(x){
  if (!x || typeof x!=="object") return null;
  const o = {type:String(x.type??"").trim().slice(0,80), number:String(x.number??"").trim().slice(0,60), expires:typeof x.expires==="string" && dFromKey(x.expires) ? x.expires : ""};
  return o.type || o.number || o.expires ? o : null;
}
const tradeLicOf = (u, p)=> !u ? null : p==="electrical" ? u.electricalLicence||null : p==="plumbing" ? u.plumbingLicence||null : null;
/* What is missing on this person's licence for an electrical / plumbing job ("" = recorded). when = the job's start (ISO). */
function tradeLicIssue(u, p, when){
  if (!tradeLicPath(p) || !u) return "";
  const l = tradeLicOf(u, p), nm = PATHS[p].label.toLowerCase();
  if (!l || !l.type || !l.number) return `no ${nm} licence recorded (type and number)`;
  if (!l.expires) return `the ${nm} licence expiry date is not recorded`;
  const t = when && Number.isFinite(ts(when)) && ts(when)>0 ? ts(when) : Date.now(), d = dFromKey(l.expires);
  if (d && addDays(d, 1).getTime() <= t) return `the ${nm} licence expired ${l.expires}`;
  return "";
}
/* Reads a job's sub-collections without storing them: {snaps, failed}. applyJobSub stores the result. */
async function readJobSub(jobId){
  const jd = db.doc("jobs/"+jobId);
  let failed = false;
  const snaps = await Promise.all(SUB.map(n=> jd.collection(n).orderBy("at", n==="events"?"asc":"desc").get().catch(e=>{ console.error("read failed", jobId, n, e); failed = true; return null; })));
  return {snaps, failed};
}
function applyJobSub(jobId, snaps){
  const prev = S.jobSub[jobId] || emptySub(); const sub = emptySub();
  SUB.forEach((n,i)=> sub[n] = snaps[i] ? snaps[i].docs.filter(d=>SAFE_ID.test(String(d.id))).map(d=>Object.assign({id:d.id}, d.data())) : prev[n]);
  S.jobSub[jobId] = sub;
}
async function loadJobSub(jobId){
  if (!S.jobSub[jobId]) S.jobSub[jobId] = emptySub();
  try{
    const {snaps, failed} = await readJobSub(jobId);
    applyJobSub(jobId, snaps);
    return !failed;
  }catch(e){ console.error("loadJobSub", e); return false; }
}
/* Offline work, round 1: every write has a 20 s time limit, and each failure is sorted into
   "network" (no signal, no answer, timed out) or "refused" (the server answered no: size limit, permission, bad data).
   writeDoc / addDoc still return true/false and id/null, so every existing caller works as before; writeDocR / addDocR
   return the details {ok, kind, timedOut, id}. LAST_WRITE keeps the last result (used by the Offline chip). */
const WRITE_TIMEOUT = 20000;
let LAST_WRITE = null;
const NET_RX = /network|fetch|offline|internet|connection|timed? ?out|unreachable|ECONN|ENOTFOUND|Load failed|socket|disconnect/i;
/* Round 1i W2: the database error code decides first; the message is only looked at when there is no known code.
   Refused = the server answered no and the same write will be refused again. Everything else = try again later. */
const FS_REFUSED = new Set(["permission-denied","invalid-argument","not-found","already-exists","out-of-range","unimplemented"]);
const FS_TEMP = new Set(["unavailable","deadline-exceeded","cancelled","internal","resource-exhausted","unauthenticated","aborted","unknown","failed-precondition","data-loss"]);
/* The database error code ("permission-denied" …; a "firestore/" prefix is removed), or "" when there is no known code. */
const fsCode = e=>{ const c = typeof e?.code==="string" ? e.code.replace(/^[\w-]+\//, "") : ""; return FS_REFUSED.has(c) || FS_TEMP.has(c) ? c : ""; };
function writeFailKind(e){
  if (e && (e.srTimeout || e.srUnsure)) return "network";
  if (isOffline()) return "network";
  /* Round 1j S2: "unauthenticated" = the sign-in expired. Its own kind "auth": not a weak signal (no chip), and retrying the
     same write will not help until the person signs in again. */
  const c = fsCode(e); if (c) return c==="unauthenticated" ? "auth" : FS_REFUSED.has(c) ? "refused" : "network";
  return NET_RX.test(String(e?.message||e||"")) ? "network" : "refused";
}
/* Round 2e W1: a refusal that stops the retries for good (read marks, managers' / safety notices, kept timeline lines) needs a
   REAL database code (FS_REFUSED, e.g. permission-denied / not-found). "Refused" decided from the message text only (no known
   code, e.g. "HTTP 503", "Too Many Requests" — the live database's codes are not known yet) is retried with the normal backoff. */
const hardRefused = (kind, e)=> kind==="refused" && FS_REFUSED.has(fsCode(e));
/* A promise with the time limit (default WRITE_TIMEOUT); a timed-out error is marked (srTimeout) so it is never taken for a refusal. */
function writeLimit(p, ms){ return withTimeout(Promise.resolve(p), ms || WRITE_TIMEOUT).catch(e=>{ if (e && e.message==="timed out"){ const t = new Error("timed out"); t.srTimeout = true; throw t; } throw e; }); }
function writeNote(ok, kind, path, timedOut){ LAST_WRITE = {ok, kind:kind||null, timedOut:!!timedOut, at:Date.now(), path}; netNote(ok, kind); }
/* Round 1j S2: the words for an expired sign-in (kind "auth"). */
const AUTH_MSG = "Your sign-in has expired — sign in again (reload the page)";
/* The toast for a failed write. A timed-out write may still arrive later: say so, so nobody saves it twice without checking. */
function writeFailMsg(e, r){
  const big = /exceed|too large|too big|maximum.*size|size.*(limit|maximum)/i.test(String(e?.message||""));
  if (big) return "Couldn't save — this record is too big (too many photos stored without the file service). Remove some, or add them in a later save.";
  const sec = Math.round(WRITE_TIMEOUT/1000);
  /* W6: createDocR could not even check whether an earlier try already saved it (nothing was written this time). */
  if (r.checkFailed) return r.timedOut
    ? `No answer from the server after ${sec} seconds — it couldn't be checked whether an earlier try already saved this. Nothing was sent again. Check the record before trying again.`
    : r.kind==="network" ? "Couldn't reach the server to check whether an earlier try already saved this. Nothing was sent again. Check the record before trying again."
    : r.kind==="auth" ? `Couldn't check whether an earlier try already saved this. ${AUTH_MSG}. Nothing was sent again.`
    : "The server refused the check whether an earlier try already saved this (permission or settings). Nothing was sent again.";
  /* W4: the timed-out request is not cancelled — it may still arrive later. */
  if (r.timedOut && r.verified==="no") return `Not on the record yet — the server didn't answer in ${sec} seconds, and the change may still arrive. Check before trying again.`;
  if (r.timedOut) return `No answer from the server after ${sec} seconds — result unknown. Check the record before trying again.`;
  if (r.kind==="auth") return "Couldn't save — your sign-in has expired. Sign in again (reload the page), then try again.";
  return "Couldn't save — check your connection and try again.";
}
/* Stable JSON (keys sorted, undefined left out), to compare what was sent with what is read back. */
function canonW(v){
  if (v instanceof Date) return JSON.stringify(Number.isFinite(v.getTime()) ? v.toISOString() : null);
  if (Array.isArray(v)) return "["+v.map(x=> x===undefined ? "null" : canonW(x)).join(",")+"]";
  if (v && typeof v==="object") return "{"+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+":"+canonW(v[k])).join(",")+"}";
  return v===undefined ? "null" : JSON.stringify(v);
}
/* After a timed-out write: read the record again and look for our change. "yes" = every field we sent is there (the write
   arrived late); "no" = the record was read and our change is not there; "unknown" = the record couldn't be read from the server. */
const VERIFY_TIMEOUT = 8000; /* the re-read after a timed-out write: shorter, the person is already waiting */
async function verifyWrite(path, data){
  try{
    const snap = await withTimeout(Promise.resolve(db.doc(path).get()), Math.min(VERIFY_TIMEOUT, WRITE_TIMEOUT));
    if (!snap || (snap.metadata && snap.metadata.fromCache)) return "unknown";
    if (!snap.exists) return "no";
    const cur = (typeof snap.data==="function" ? snap.data() : null) || {};
    return Object.keys(data).every(k=> data[k]===undefined || canonW(cur[k])===canonW(data[k])) ? "yes" : "no";
  }catch(e){ console.error("verify failed", path, e); return "unknown"; }
}
/* merge=true uses update() (doc must exist). No fallback to set(): a failed update must never replace the whole document.
   A write that times out is checked by reading the record again (verifyWrite): found = success (the caller's follow-up steps
   run as usual); not there = failure; can't read = "result unknown — check before trying again" and no follow-up steps. */
async function writeDocR(path, data, merge, quiet){
  try{
    await writeLimit(merge ? db.doc(path).update(data) : db.doc(path).set(data));
    writeNote(true, null, path);
    return {ok:true, kind:null, timedOut:false};
  }catch(e){
    console.error("write failed", path, e);
    const r = {ok:false, kind:writeFailKind(e), timedOut:!!e?.srTimeout, error:e};
    r.hard = hardRefused(r.kind, e); /* round 2e W1 */
    if (r.timedOut){
      r.verified = await verifyWrite(path, data);
      if (r.verified==="yes"){ writeNote(true, null, path); return {ok:true, kind:null, timedOut:true, late:true}; }
    }
    writeNote(false, r.kind, path, r.timedOut);
    /* A record over the database size limit is not a connection problem: say what to do instead. */
    if (!quiet) toast(writeFailMsg(e, r), "bad");
    return r;
  }
}
/* Create a record with a fixed id (made once per form / try, kept across retries). retry=true (the same id was tried before,
   maybe on an earlier page load): the record is read first; if it is already there, the earlier try arrived — success
   ({existed:true, data}), nothing is written again (never overwritten). A failed read stops (result unknown), so a retry can
   never write a second copy or replace a record someone changed since. */
/* Is a record with this id already there? {state:"yes", data} / {state:"no"} / {state:"unknown", error} (couldn't read it
   from the server). */
async function createCheck(path, ms){
  try{
    const snap = await writeLimit(db.doc(path).get(), ms);
    /* S4: a copy from the phone's cache, or one with this phone's own writes not yet on the server, is not proof. */
    if (snap && snap.metadata && (snap.metadata.fromCache || snap.metadata.hasPendingWrites)){ const e = new Error(snap.metadata.fromCache ? "read from cache only" : "read has writes not yet on the server"); e.srUnsure = true; return {state:"unknown", error:e}; }
    if (snap && snap.exists) return {state:"yes", data:(typeof snap.data==="function" ? snap.data() : null) || null};
    return {state:"no"};
  }catch(e){ console.error("create check failed", path, e); return {state:"unknown", error:e}; }
}
/* The failure result (and toast) when createCheck couldn't read: result unknown, nothing written. The message says why the
   check failed (no answer in time / no connection / refused) — W6. */
function createUnknown(path, chk, quiet){
  const tOut = !!chk.error?.srTimeout;
  const r = {ok:false, kind:writeFailKind(chk.error), timedOut:tOut, verified:"unknown", checkFailed:true, error:chk.error};
  r.hard = hardRefused(r.kind, chk.error); /* round 2e W1 */
  writeNote(false, r.kind, path, tOut);
  if (!quiet) toast(writeFailMsg(chk.error, r), "bad");
  return r;
}
/* Residual limit (W4): when the check says "not there" and this try writes, an earlier try that is still on its way uses the
   same id and set(), so whichever arrives last is kept. Every try sends the whole record as the form shows it now (never a
   part), and the database applies one device's writes in the order they were sent, so the newer try normally wins. */
async function createDocR(path, data, quiet, retry){
  if (retry){
    const chk = await createCheck(path);
    if (chk.state==="unknown") return createUnknown(path, chk, quiet);
    if (chk.state==="yes"){ writeNote(true, null, path); return {ok:true, kind:null, timedOut:false, existed:true, data:chk.data || data}; }
  }
  const r = await writeDocR(path, data, false, true);
  if (r.ok) return r;
  /* Round 1j S1: "already exists" is not a refusal — an earlier try may have arrived. Read it again (as on a retry).
     Firestore set() never answers "already-exists" (it overwrites); this branch is for other database hosts. */
  if (fsCode(r.error)==="already-exists"){
    const chk = await createCheck(path);
    if (chk.state==="unknown") return createUnknown(path, chk, quiet);
    if (chk.state==="yes"){ writeNote(true, null, path); return {ok:true, kind:null, timedOut:false, existed:true, data:chk.data || data}; }
    r.kind = "network"; r.hard = false; /* said "exists" but not found: try again later, never "refused" */
    writeNote(false, r.kind, path, r.timedOut); /* round 1k: LAST_WRITE and the toast use the same final kind */
  }
  if (!quiet) toast(writeFailMsg(r.error, r), "bad");
  return r;
}
/* W1: stamps (who / when) are left out when a stored record is compared with what this try would have saved. */
const STAMP_KEYS = new Set(["at","createdAt","by","byId","updatedAt"]);
const unstamp = v=> Array.isArray(v) ? v.map(unstamp) : v && typeof v==="object" && !(v instanceof Date) ? Object.keys(v).reduce((o,k)=>{ if (!STAMP_KEYS.has(k)) o[k] = unstamp(v[k]); return o; }, {}) : v;
/* The content keys of `sent` that differ in `stored` (keys: the ones to compare; default every non-stamp key of `sent`). */
const lateDiff = (sent, stored, keys)=> (keys || Object.keys(sent||{}).filter(k=>!STAMP_KEYS.has(k))).filter(k=> canonW(unstamp((sent||{})[k]??null))!==canonW(unstamp((stored||{})[k]??null)));
const LATE_SAME = "This had already reached the server from an earlier try — it was not saved twice.";
/* W1/W4 (records made once from an admin form: equipment, customer, person, team): the earlier try is the record; the newer
   values stay in the open form (Save again creates nothing new — the same id is found again). */
const lateAdminMsg = what=> `An earlier try already created this ${what}. Your newer changes were NOT saved — they are still in this form. Close it, open the ${what} and use Edit to change them.`;
const lateNewMsg = (what, btn)=> `An earlier try already reached the server. Your newer changes were NOT saved yet — they are still in the form. Press ${btn||"Save"} to add them as ${what}.`;
/* One id per new record of a form, kept on the form (root._cids) across retries, and in the form's kept draft (autoDraft)
   so a retry after a reload uses it too. tried = a write with this id was attempted (a retry reads first). */
function formCid(root, slot, prefix){
  const m = root._cids || (root._cids = {});
  if (!m[slot] || !SAFE_ID.test(String(m[slot].id||""))) m[slot] = {id:uid(prefix), tried:false};
  return m[slot];
}
/* Create the record for form slot `slot` in collection colPath. Returns the createDocR result plus {id}. On success the slot
   is freed (the next record of the same form gets a new id); on failure the id is kept and the draft is saved with it.
   An earlier try that already arrived (existed) under an id kept after a Discard (loose) with other content belongs to another
   record: a new id is made and this try is written (W2). The content (opts.keys, stamps left out) is compared with this try (W1):
   r.diff = the keys that differ. A toast says it reached the server already (unless quiet), and with differences that the
   newer changes were NOT saved (opts.what: "a new note" …) — the caller keeps the form text then. */
async function createOnce(root, slot, prefix, colPath, data, quiet, keepSlot, opts){
  opts = opts||{};
  let c = formCid(root, slot, prefix);
  let r = await createDocR(colPath+"/"+c.id, data, quiet, c.tried);
  c.tried = true;
  if (r.existed && c.loose && lateDiff(data, r.data, opts.keys).length){
    delete root._cids[slot]; c = formCid(root, slot, prefix);
    r = await createDocR(colPath+"/"+c.id, data, quiet, false); c.tried = true;
  }
  if (r.existed){ r.diff = lateDiff(data, r.data, opts.keys); if (!quiet) toast(r.diff.length ? opts.newerMsg || lateNewMsg(opts.what||"a new record", opts.btn) : LATE_SAME, "bad"); }
  if (r.ok && !keepSlot) delete root._cids[slot];
  if ((!r.ok || r.diff?.length) && root._draft) root._draft.touch();
  return Object.assign(r, {id:c.id});
}
async function writeDoc(path, data, merge, quiet){ return (await writeDocR(path, data, merge, quiet)).ok; }
/* Settings: update only the changed fields. If the config doc doesn't exist yet, read it and set the merged object. */
async function writeConfig(patch){
  if (needSignal()) return false; /* settings / company rules: online only (OFFLINE-PLAN) */
  try{
    const ref = db.doc("app/config"); const snap = await ref.get();
    if (snap.exists) await ref.update(patch);
    else await ref.set(Object.assign({}, S.config, patch));
    S.configExists = true;
    return true;
  }catch(e){ console.error("config write failed", e); toast("Couldn't save — check your connection and try again.", "bad"); return false; }
}
async function addDocR(colPath, data, failMsg){
  try{
    const ref = await writeLimit(db.collection(colPath).add(data)); if (!ref || !ref.id) throw new Error("no id returned");
    writeNote(true, null, colPath);
    return {ok:true, id:ref.id, kind:null, timedOut:false};
  }catch(e){
    console.error("add failed", colPath, e);
    const r = {ok:false, id:null, kind:writeFailKind(e), timedOut:!!e?.srTimeout, error:e};
    writeNote(false, r.kind, colPath, r.timedOut);
    /* A timed-out add may still arrive: that warning wins over the caller's own message. */
    toast(r.timedOut || (r.kind==="auth" && !failMsg) ? writeFailMsg(e, r) : r.kind==="auth" ? `${failMsg} ${AUTH_MSG}.` : (failMsg || "Couldn't save — check your connection and try again."), "bad");
    return r;
  }
}
async function addDoc(colPath, data, failMsg){ return (await addDocR(colPath, data, failMsg)).id; }

/* ============================ OFFLINE WORK — ROUND 1 ("never lose typing") ============================
   See OFFLINE-PLAN.md. This round sends nothing offline: it keeps what is typed on this phone (drafts), shows an
   "Offline" chip, and disables the online-only buttons while there is no signal. Every server check is unchanged. */
const NEEDS_SIGNAL = "Needs signal — your entries are kept";
const isOffline = ()=> navigator.onLine===false;
/* true (with a toast) when offline: the caller stops before doing anything. */
function needSignal(){ if (!isOffline()) return false; toast(NEEDS_SIGNAL+".", "bad"); return true; }
/* Last network result of a write or a live sync: {bad, at}. A network failure turns the chip on; the next success turns it off. */
const NET = {bad:false, at:0};
function netNote(ok, kind){
  const was = NET.bad;
  if (ok) NET.bad = false; else if (kind==="network") NET.bad = true; else return;
  NET.at = Date.now();
  if (was!==NET.bad) try{ renderTop(); }catch(e){ console.error(e); }
}
/* The chip in the top bar ("" when online and the last write / sync worked). */
function netChipHtml(){
  if (isOffline()) return `<span class="netchip" id="netChip" role="status" title="No signal. What you type in job forms is kept on this phone. Buttons that need the server are off until the signal is back.">${icon("alert","sm")} Offline</span>`;
  if (NET.bad) return `<span class="netchip warn" id="netChip" role="status" title="The last save or update couldn't reach the server. It will be tried again; check your signal.">${icon("alert","sm")} Weak signal</span>`;
  return "";
}
/* ---- Online-only buttons: data-online on the button (and on its form). Disabled while offline with the text
   "Needs signal — your entries are kept" (CSS ::after); enabled again when the signal is back. A button that was already
   disabled for another reason stays disabled. withBusy / onSubmit also refuse them while offline (Enter key, races). ---- */
function applyOnline1(b, off){
  if (b.tagName==="FORM") return;
  if (off){
    if (b.dataset.offdis===undefined){ b.dataset.offdis = b.disabled ? "was" : ""; b.dataset.offtitle = b.getAttribute("title")||""; }
    b.disabled = true; b.title = NEEDS_SIGNAL;
  } else if (b.dataset.offdis!==undefined){
    const was = b.dataset.offdis==="was", t = b.dataset.offtitle||"";
    delete b.dataset.offdis; delete b.dataset.offtitle;
    if (!b.dataset.busy) b.disabled = was;
    if (t) b.title = t; else b.removeAttribute("title");
  }
}
function applyOnline(root){ const off = isOffline(); $$("[data-online]", root||document).forEach(b=>applyOnline1(b, off)); }
/* Re-enabled after an action (withBusy / onSubmit finally): an online-only button goes back to its offline state. */
function reEnable(b){ b.disabled = false; if (b.hasAttribute("data-online")){ delete b.dataset.offdis; delete b.dataset.offtitle; applyOnline1(b, isOffline()); } }
/* New nodes only: offline, their online-only buttons are switched off; online, a button drawn while offline is switched back on. */
/* Online with no button left switched off (data-offdis): nothing to check in the new nodes. */
if (window.MutationObserver) new MutationObserver(ms=>{
  const off = isOffline();
  if (!off && !document.querySelector("[data-offdis]")) return;
  ms.forEach(m=> m.addedNodes.forEach(n=>{
    if (n.nodeType!==1) return;
    const list = (n.matches && n.matches("[data-online]") ? [n] : []).concat($$("[data-online]", n));
    list.forEach(b=>{ if (off || b.dataset.offdis!==undefined) applyOnline1(b, off); });
  }));
}).observe(document.documentElement, {childList:true, subtree:true});

/* ---- Small store on this phone: IndexedDB "sr_offline" (store "drafts"; later rounds add "ops" and "files" by raising
   OFF_DB_VER). If IndexedDB is missing or blocked: localStorage; if that is blocked too: memory only (lost on reload).
   API: get / put / del (store, key, value) and keys(store, prefix). The other store (OFF_ALT: localStorage when IndexedDB
   works, or IndexedDB when it opened too late) is read too, so a draft kept there earlier is never hidden; what is found
   there is moved to the store in use. ---- */
const OFF_DB = "sr_offline", OFF_DB_VER = 1, OFF_STORES = ["drafts"], OFF_LS = "sr_off_";
let OFF_P = null, OFF_KIND = "", OFF_ALT = null, OFF_CUR = null;
function offLsApi(){
  const k = (st, key)=> OFF_LS+st+"/"+key;
  return {kind:"localStorage",
    async get(st, key){ const v = localStorage.getItem(k(st, key)); return v==null ? undefined : JSON.parse(v); },
    async put(st, key, val){ localStorage.setItem(k(st, key), JSON.stringify(val)); },
    async del(st, key){ localStorage.removeItem(k(st, key)); },
    async keys(st, prefix){ const p = k(st, prefix||""), out = []; for (let i=0; i<localStorage.length; i++){ const x = localStorage.key(i); if (x && x.startsWith(p)) out.push(x.slice(OFF_LS.length+st.length+1)); } return out; }};
}
function offMemApi(){
  const m = new Map(), k = (st, key)=> st+"/"+key;
  return {kind:"memory",
    async get(st, key){ const v = m.get(k(st, key)); return v===undefined ? undefined : JSON.parse(v); },
    async put(st, key, val){ m.set(k(st, key), JSON.stringify(val)); },
    async del(st, key){ m.delete(k(st, key)); },
    async keys(st, prefix){ const p = k(st, prefix||""); return [...m.keys()].filter(x=>x.startsWith(p)).map(x=>x.slice(st.length+1)); }};
}
function offIdbApi(d){
  const run = (st, rw, fn)=> new Promise((res, rej)=>{
    let req; const t = d.transaction(st, rw ? "readwrite" : "readonly");
    t.oncomplete = ()=>res(req ? req.result : undefined); t.onerror = ()=>rej(t.error); t.onabort = ()=>rej(t.error || new Error("aborted"));
    req = fn(t.objectStore(st));
  });
  return {kind:"indexedDB",
    get:(st, key)=> run(st, false, s=>s.get(key)),
    put:(st, key, val)=> run(st, true, s=>s.put(val, key)),
    del:(st, key)=> run(st, true, s=>s.delete(key)),
    keys:async (st, prefix)=> (await run(st, false, s=>s.getAllKeys())).map(String).filter(x=>x.startsWith(prefix||""))};
}
/* The store in use (OFF_CUR) plus the other one (OFF_ALT). An entry found only in the other store is moved to the store in
   use — never into a memory-only store (W3: that would lose it on reload); it is then just read from where it is. */
function offDual(p){
  OFF_CUR = p;
  const move = async (st, key)=>{
    let w; try{ w = await OFF_ALT.get(st, key); }catch(e){ console.error("other store read", e); return undefined; }
    if (w!==undefined && OFF_CUR.kind!=="memory"){ try{ await OFF_CUR.put(st, key, w); await OFF_ALT.del(st, key); }catch(e){ console.error("draft move", e); } }
    return w;
  };
  return {get kind(){ return OFF_CUR.kind; },
    async get(st, key){ const v = await OFF_CUR.get(st, key); return v!==undefined || !OFF_ALT ? v : move(st, key); },
    put:(st, key, val)=> OFF_CUR.put(st, key, val),
    async del(st, key){ await OFF_CUR.del(st, key); if (OFF_ALT){ try{ await OFF_ALT.del(st, key); }catch(e){ console.error("other store delete", e); } } },
    async keys(st, prefix){
      const a = await OFF_CUR.keys(st, prefix); if (!OFF_ALT) return a;
      let b = []; try{ b = await OFF_ALT.keys(st, prefix); }catch(e){ console.error("other store keys", e); }
      for (const k of b) if (!a.includes(k)){ await move(st, k); a.push(k); }
      return a;
    }};
}
function idb(){
  if (OFF_P) return OFF_P;
  const lsOk = (()=>{ try{ localStorage.setItem(OFF_LS+"t", "1"); localStorage.removeItem(OFF_LS+"t"); return true; }catch(e){ return false; } })();
  const fallback = ()=> lsOk ? offLsApi() : offMemApi();
  OFF_P = new Promise(res=>{
    let done = false;
    const fin = api=>{ if (done) return; done = true; OFF_KIND = api.kind; if (api.kind==="indexedDB" && lsOk) OFF_ALT = offLsApi(); res(offDual(api)); };
    let req;
    try{ if (!window.indexedDB) return fin(fallback()); req = indexedDB.open(OFF_DB, OFF_DB_VER); }
    catch(e){ console.warn("IndexedDB blocked", e); return fin(fallback()); }
    /* No answer (e.g. blocked by another tab): use the fallback after 3 s. If IndexedDB opens later, it is read as the
       other store (drafts kept there earlier are found and moved). */
    const t = setTimeout(()=>{ console.warn("IndexedDB did not open in time"); fin(fallback()); }, 3000);
    req.onupgradeneeded = ()=>{ const d = req.result; OFF_STORES.forEach(s=>{ if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); }); };
    req.onsuccess = ()=>{ clearTimeout(t); const d = req.result; d.onversionchange = ()=>{ d.close(); if (OFF_ALT && OFF_ALT.kind==="indexedDB") OFF_ALT = null; };
      if (!done) return fin(offIdbApi(d));
      /* Opened after the fallback was chosen. Memory-only in use (W3): IndexedDB becomes the store in use and what was kept in
         memory meanwhile is moved into it. localStorage in use: IndexedDB is read as the other store (moved to localStorage). */
      if (OFF_CUR && OFF_CUR.kind==="memory"){
        OFF_ALT = OFF_CUR; OFF_CUR = offIdbApi(d); OFF_KIND = "indexedDB";
        /* A key kept in both: the newer copy (by its saved time) is kept in IndexedDB; then keys only in memory are moved. */
        const mem = OFF_ALT, cur = OFF_CUR;
        /* Each key on its own: one failed key never stops the others from being moved. */
        (async ()=>{ for (const st of OFF_STORES){ for (const k of await mem.keys(st, "")){
            try{ const mv = await mem.get(st, k), iv = await cur.get(st, k);
              if (iv!==undefined){ if (mv!==undefined && ts(mv?.at) > ts(iv?.at)) await cur.put(st, k, mv); await mem.del(st, k); } }
            catch(e){ console.error("memory → IndexedDB", st, k, e); } } } })()
          .then(()=> OFF_P).then(api=> Promise.all(OFF_STORES.map(st=> api.keys(st, "")))).catch(e=>console.error("memory → IndexedDB", e));
      } else OFF_ALT = offIdbApi(d); };
    req.onerror = ()=>{ clearTimeout(t); console.warn("IndexedDB open failed", req.error); fin(fallback()); };
  });
  return OFF_P;
}

/* ---- Drafts of job forms (autoDraft). Key = mode | workspace ("legacy" until D7) | user | job | form name, so a draft is
   only offered back to the same person, in the same mode (live / preview — the draftModeOk rule), for the same job and form.
   Saved ~400 ms after typing stops: the named fields (never files), the values the form opened with (base), an optional
   record stamp and the ids of new records already tried (cids). Restoring only fills the form — it never saves anything.
   A field the user did not change in the draft keeps today's value (no silent undo of someone else's change); a field
   changed both here and by someone else is marked. Safety ticks and safety results are never kept or restored (lead
   decision): they must be ticked again. ---- */
const draftScope = ()=> ({mode:mode==="preview" ? "preview" : "live", ws:"legacy", user:S.userId||""});
const draftPrefix = sc=> [sc.mode, sc.ws, sc.user].map(encodeURIComponent).join("|")+"|";
const draftKeyOf = (sc, jobId, name)=> draftPrefix(sc)+encodeURIComponent(jobId||"-")+"|"+encodeURIComponent(name);
const draftScopeOk = d=> !!d && typeof d==="object" && draftModeOk(d) && d.ws==="legacy" && !!S.userId && d.user===S.userId;
/* An older draft waiting for "Restore / Discard" is moved here, so new typing is kept under the normal key meanwhile. */
const DRAFT_PREV = "|~prev";
/* W5: ids of new records already tried from a form whose typing was discarded (kept until done — see autoDraft keepIds). */
const DRAFT_IDS = "|~ids";
/* D8 decided: drafts deleted when the job is done (completed); no day limit. ("Done" = closed (isClosed): a cancelled job
   still waiting for review keeps its drafts until it is closed.) null = no day limit. A number would delete drafts older
   than that many days at start-up. */
const DRAFT_MAX_AGE_DAYS = null;
/* Never kept in a draft or restored: every readings check (safety ticks), and the cancel statements. Forms add their own
   (leak test result, cancel "state left in") with opts.safety. */
const SAFETY_NODRAFT = new Set(Object.values(READINGS).flatMap(t=>t.checks.map(c=>c[0])).concat(["nw","lo"]));
const SAFETY_HINT = "Safety checks are never restored — tick them again.";
/* Drafts stored for the person using the app (keys), saves waiting for the 400 ms pause, saves running, failed saves. */
const DRAFT_KEYS = new Set(), DRAFT_PENDING = new Map(), AUTO_DRAFTS = new Set(), DRAFT_FAILED = new Set();
let DRAFT_WARNED = false, DRAFT_SAVING = 0, DRAFT_REFRESH = null, DRAFT_AGED = false;
/* Keys added / removed while the list is being re-read (so a refresh never undoes them). */
const DRAFT_DIRTY = new Set();
const draftKeyAdd = k=>{ DRAFT_KEYS.add(k); DRAFT_DIRTY.add(k); };
const draftKeyDel = k=>{ DRAFT_KEYS.delete(k); DRAFT_DIRTY.add(k); DRAFT_FAILED.delete(k); };
const draftJobOf = (p, k)=> decodeURIComponent(k.slice(p.length).split("|")[0]);
/* Reload the list of drafts for the current person (after a person is chosen and after each live sync). Also deletes the
   drafts of jobs that are now closed, and (technician / Solo) of jobs reassigned to someone else: they can't be opened
   again. A job that is not loaded keeps its drafts. DRAFT_MAX_AGE_DAYS (if set) is applied once per page load. */
function draftsRefresh(){
  /* One refresh at a time; a call while one runs runs again after it (so the newest person / jobs are used). */
  if (DRAFT_REFRESH){ DRAFT_REFRESH.again = true; return DRAFT_REFRESH; }
  const run = DRAFT_REFRESH = draftsRefresh1().finally(()=>{ const again = run.again; DRAFT_REFRESH = null; if (again) draftsRefresh(); });
  return run;
}
async function draftsRefresh1(){
  const p = draftPrefix(draftScope());
  if (!S.userId) return;
  DRAFT_DIRTY.clear();
  try{
    const api = await idb(); const ks = await api.keys("drafts", p);
    if (draftPrefix(draftScope())!==p) return;
    const gone = [];
    /* Round 1l W1 (owner): a pending timeline entry (pendLogNid — the app's own safety audit data, no customer details) is
       NOT a draft: it is never deleted here (job done, reassigned or old). It goes only when written or really refused. */
    ks.forEach(k=>{ const jid = draftJobOf(p, k); if (jid==="-" || pendLogNid(p, k)) return; const j = jobById(jid);
      /* PZ3 (review W3): a job this person is the named G2+ supervisor of (supOnJob, R33 — e.g. Pause / Forward for a G3) keeps
         their drafts too. */
      if (j && (isClosed(j) || (isField() && (j.technicianId||null)!==S.userId && !supOnJob(j)))) gone.push(k); });
    if (DRAFT_MAX_AGE_DAYS && !DRAFT_AGED){
      DRAFT_AGED = true; const lim = Date.now()-DRAFT_MAX_AGE_DAYS*DAY;
      for (const k of ks){ if (gone.includes(k) || pendLogNid(p, k)) continue; try{ const d = await api.get("drafts", k); if (d && Number.isFinite(ts(d.at)) && ts(d.at) < lim) gone.push(k); }catch(e){ console.error(e); } }
    }
    /* D8 (owner): no day limit. Pending ids (|~ids — ids only, no typed or customer data) are kept until the record is
       confirmed (draftDone), or deleted above with the job's drafts when the job is done. */
    const open = new Set([...AUTO_DRAFTS].filter(h=>h.root.isConnected).flatMap(h=>[h.key, h.key+DRAFT_PREV]));
    for (const k of gone){ if (open.has(k)) continue; try{ await api.del("drafts", k); }catch(e){ console.error("draft delete", e); } }
    /* Round 1k W2: pending timeline entries kept on this phone (after a reload) go back on their retry lists. */
    try{ await pendLogLoad(api, p, ks.filter(k=> !gone.includes(k))); }catch(e){ console.error("pending entries", e); }
    const next = new Set(ks.filter(k=>!gone.includes(k) || open.has(k)));
    DRAFT_DIRTY.forEach(k=>{ if (DRAFT_KEYS.has(k)) next.add(k); else next.delete(k); });
    [...DRAFT_KEYS].forEach(k=>{ if (k.startsWith(p)) DRAFT_KEYS.delete(k); });
    next.forEach(k=>DRAFT_KEYS.add(k));
  }catch(e){ console.error("drafts list", e); }
}
/* Delete every draft of one mode ("preview" on "Reset example data"). */
async function draftsClearMode(m){
  try{ const api = await idb(); const pre = encodeURIComponent(m)+"|";
    for (const k of await api.keys("drafts", pre)){ await api.del("drafts", k); draftKeyDel(k); } }
  catch(e){ console.error("drafts clear", e); }
}
/* The browser warns before leaving only when typing is not yet stored safely on this phone: a save waiting or running, a
   save that failed, or a store that is lost on reload (memory only). Drafts already stored don't count. */
const draftsUnsaved = ()=>{
  if (DRAFT_PENDING.size>0 || DRAFT_SAVING>0 || DRAFT_FAILED.size>0) return true;
  if (OFF_KIND!=="memory") return false;
  /* Round 1l W1: a pending timeline entry counts even when its job is done (it is kept until written). Round 1m S2: an entry
     of ANY person on this device counts (pendAny). */
  if (pendAny()) return true;
  const p = draftPrefix(draftScope());
  const live = k=>{ if (!k.startsWith(p)) return false; if (pendLogNid(p, k)) return true; const jid = draftJobOf(p, k); if (jid==="-") return true; const j = jobById(jid); return !!j && !isClosed(j); };
  return [...DRAFT_KEYS].some(live);
};
function draftFlushAll(){ [...DRAFT_PENDING.values()].forEach(fn=>{ try{ fn(); }catch(e){ console.error(e); } }); }
const dSame = (a, b)=> (!a && !b && typeof a!=="object" && typeof b!=="object") || JSON.stringify(a??"")===JSON.stringify(b??"");
/* opts: name, jobId, skip (names never kept), safety (names never kept — safety; a hint is shown after a restore),
   fixed (names chosen by the caller, e.g. the customer when "New job" is opened from a customer: a restore never changes
   them), stamp, noConflict, at, detachedOk. */
function autoDraft(root, opts){
  opts = opts||{};
  if (!root || !opts.name) return null;
  const sc = draftScope(); if (!sc.user) return null;
  const key = draftKeyOf(sc, opts.jobId, opts.name), prevKey = key+DRAFT_PREV, idsKey = key+DRAFT_IDS, skip = new Set(opts.skip||[]), fixed = new Set(opts.fixed||[]);
  const isSafety = n=> SAFETY_NODRAFT.has(n) || (opts.safety||[]).includes(n);
  const allNamed = ()=> $$("input[name],select[name],textarea[name]", root);
  const fields = ()=> allNamed().filter(f=> f.type!=="file" && f.type!=="hidden" && f.type!=="password" && !skip.has(f.name) && !isSafety(f.name) && !f.dataset.nodraft);
  /* Radios are keyed by their value (name=value), other fields by position (name#i). */
  const keyed = ()=>{ const n = {}; return fields().map(f=>{ if (f.type==="radio") return [f.name+"="+f.value, f]; const i = n[f.name]||0; n[f.name] = i+1; return [f.name+"#"+i, f]; }); };
  const nameOfKey = k=>{ const i = Math.max(k.lastIndexOf("#"), k.lastIndexOf("=")); return i<0 ? k : k.slice(0, i); };
  const valOf = f=> f.type==="checkbox" || f.type==="radio" ? !!f.checked : f.multiple ? [...f.selectedOptions].map(o=>o.value) : f.value;
  const read = ()=>{ const o = {}; keyed().forEach(([k,f])=>{ o[k] = valOf(f); }); return o; };
  const edited = (vals, base)=> Object.keys(vals).filter(k=> !dSame(vals[k], base[k]));
  /* Drafts kept before radios were keyed by value: their radio entries ("name#i", by position) are read as "name=value". */
  const compat = x=>{ if (!x || typeof x!=="object" || !x.vals || typeof x.vals!=="object") return x;
    const byName = {}; fields().forEach(f=>{ (byName[f.name] = byName[f.name]||[]).push(f); });
    const conv = o=>{ const out = {}; Object.keys(o||{}).forEach(k=>{ const m = /^(.*)#(\d+)$/.exec(k), f = m && byName[m[1]] ? byName[m[1]][Number(m[2])] : null; out[f && f.type==="radio" ? f.name+"="+f.value : k] = o[k]; }); return out; };
    return Object.assign({}, x, {vals:conv(x.vals), base:conv(x.base)}); };
  const base0 = read();
  /* The draft's own changes that this form can show (never a safety field, never a field no longer on the form). */
  const mineOf = d=> Object.keys(d.vals||{}).filter(k=> k in base0 && !isSafety(nameOfKey(k)) && !dSame(d.vals[k], (d.base||{})[k]));
  let base = base0, timer = 0, paused = true, bar = null, stopped = false;
  const api = ()=> idb();
  const drop = async ()=>{ draftKeyDel(key); try{ await (await api()).del("drafts", key); }catch(e){ console.error("draft delete", e); } };
  /* W5: ids of new records already tried from this form ("pending ids"), kept apart from the typing. */
  const triedCids = ()=>{ const o = {}; Object.entries(root._cids||{}).forEach(([s, c])=>{ if (c && c.tried && SAFE_ID.test(String(c.id||""))) o[s] = Object.assign({id:c.id, tried:true}, c.ref ? {ref:String(c.ref)} : {}, c.loose ? {loose:true} : {}); }); return o; };
  /* loose: ids kept after a Discard — a record found under one counts as this form's only if its content is the same
     (createOnce / the job form); a different entry gets a new id (the form was started again for something else). */
  const takeCids = (cids, loose)=>{ if (!cids || typeof cids!=="object") return; const m = root._cids || (root._cids = {}); Object.entries(cids).forEach(([s, c])=>{ if (c && SAFE_ID.test(String(c.id||"")) && !m[s]) m[s] = Object.assign({id:String(c.id), tried:true}, typeof c.ref==="string" ? {ref:c.ref} : {}, loose || c.loose===true ? {loose:true} : {}); }); };
  /* The typing is thrown away (Discard, or every change undone) but a save was tried: the ids are kept until the record is
     confirmed (done) or the job is done (draftsRefresh deletes a closed job's drafts), so the same form reuses them. */
  const keepIds = async ()=>{ const cids = triedCids(); if (!Object.keys(cids).length) return;
    try{ await (await api()).put("drafts", idsKey, Object.assign({}, sc, {jobId:opts.jobId||null, name:opts.name, at:now(), idsOnly:true, cids})); draftKeyAdd(idsKey); }catch(e){ console.error("pending ids save", e); } };
  const dropIds = async ()=>{ draftKeyDel(idsKey); try{ await (await api()).del("drafts", idsKey); }catch(e){ console.error("draft delete", e); } };
  const dropPrev = async ()=>{ draftKeyDel(prevKey); try{ await (await api()).del("drafts", prevKey); }catch(e){ console.error("draft delete", e); } };
  /* "Viewing as" changed (or the mode): this form's typing is no longer kept for anyone. */
  const scopeOk = ()=> draftPrefix(draftScope())===draftPrefix(sc);
  const save = async ()=>{
    clearTimeout(timer); timer = 0; DRAFT_PENDING.delete(key);
    if (paused || stopped) return;
    if (!scopeOk()){ stopped = true; return; }
    const vals = read();
    if (!edited(vals, base).length){ await keepIds(); await drop(); return; }
    const cids = triedCids();
    const rec = Object.assign({}, sc, {jobId:opts.jobId||null, name:opts.name, at:now(), base, vals, stamp:opts.stamp??null, cids});
    draftKeyAdd(key); DRAFT_SAVING++;
    try{ await (await api()).put("drafts", key, rec); DRAFT_FAILED.delete(key); }
    catch(e){ console.error("draft save", e); DRAFT_FAILED.add(key); if (!DRAFT_WARNED){ DRAFT_WARNED = true; toast("Couldn't keep a copy of your typing on this phone (storage full or blocked). Save before leaving this page.", "bad"); } }
    finally{ DRAFT_SAVING--; }
  };
  const schedule = ()=>{ if (paused || stopped) return; if (!scopeOk()){ stopped = true; return; } clearTimeout(timer); timer = setTimeout(save, 400); DRAFT_PENDING.set(key, save); };
  root.addEventListener("input", schedule); root.addEventListener("change", schedule);
  const hide = ()=>{ if (bar){ bar.remove(); bar = null; } };
  const label = f=> f.closest(".field")?.querySelector("label")?.textContent.replace(/\s*\*\s*$/,"").trim() || f.closest("label")?.textContent.trim().slice(0,60) || f.name;
  const shown = (f, v)=> f.type==="checkbox" || f.type==="radio" ? (v ? "ticked" : "not ticked") : f.tagName==="SELECT" ? ([...f.options].find(o=>o.value===v)?.textContent || v || "empty") : (String(v??"").trim() || "empty");
  /* Fill the form from the draft. Only the fields the user changed in the draft; disabled fields and the fields the caller
     chose (fixed) are left alone. */
  const restore = d=>{
    const dv = d.vals||{}, db0 = d.base||{}, cur = base0;
    const mine = mineOf(d);
    const theirs = opts.noConflict ? [] : mine.filter(k=> k in cur && !dSame(cur[k], db0[k]) && !dSame(cur[k], dv[k]));
    const skipped = [];
    $$(".draftconf,.draftsafe", root).forEach(x=>x.remove());
    keyed().forEach(([k, f])=>{
      if (!mine.includes(k)) return;
      if (f.disabled || fixed.has(f.name)){ if (!dSame(valOf(f), dv[k])) skipped.push(label(f)); return; }
      const v = dv[k];
      if (f.type==="radio"){ if (!v) return; f.checked = true; }
      else if (f.type==="checkbox") f.checked = !!v;
      else if (f.multiple) [...f.options].forEach(o=>{ o.selected = Array.isArray(v) && v.includes(o.value); });
      else { f.value = v; if (f.tagName==="SELECT" && f.value!==v){ skipped.push(label(f)); return; } }
      /* The form's own handlers (show / hide parts, lists) run as if typed. Nothing is saved by them. */
      f.dispatchEvent(new Event("input", {bubbles:true})); f.dispatchEvent(new Event("change", {bubbles:true}));
      if (theirs.includes(k)){
        const host = f.closest(".field") || f.closest("label") || f.parentNode;
        host.appendChild(el(`<div class="hint draftconf">Changed by someone else since you typed this (now: ${esc(shown(f, cur[k]))}). Check before saving.</div>`));
      }
    });
    /* Ids of new records already tried from this draft: a retry uses them (no second copy). */
    takeCids(d.cids);
    /* The base keeps the draft's base for the fields restored here (so a conflict stays visible until saved). */
    base = Object.assign({}, base0); mine.forEach(k=>{ base[k] = db0[k]; });
    if (skipped.length) toast(`Not restored (locked, chosen here or no longer offered): ${skipped.join(", ")}.`, "bad");
    if (allNamed().some(f=> isSafety(f.name) && f.type!=="hidden")){
      const hint = el(`<div class="callout warn draftsafe" role="status">${icon("alert","sm")}<div>${esc(SAFETY_HINT)}</div></div>`);
      const at = opts.at || $(".fsteps", root) || $(".mh", root) || $(".card-h", root);
      if (at && at.parentNode===root) at.after(hint); else root.prepend(hint);
    }
  };
  const showBar = d=>{
    const t = Number.isFinite(ts(d.at)) ? (sameDay(d.at, now()) ? fmtTime(d.at) : fmtDate(d.at)) : "earlier";
    const stampChg = !opts.noConflict && (opts.stamp??null)!==(d.stamp??null);
    bar = el(`<div class="callout warn draftbar" role="status">${icon("history","sm")}<div class="dbtx"><b>Restore unsaved entries from ${esc(t)}?</b>${stampChg?`<div class="hint">This record was changed by someone else since then. Check every field before saving.</div>`:""}</div><button type="button" class="btn sm primary" data-drestore>Restore</button><button type="button" class="btn sm" data-ddiscard>Discard</button></div>`);
    $("[data-drestore]", bar).addEventListener("click", ()=>{ hide(); restore(d); paused = false; dropPrev(); schedule(); });
    $("[data-ddiscard]", bar).addEventListener("click", ()=>{ hide(); paused = false; dropPrev(); schedule(); });
    const at = opts.at || $(".fsteps", root) || $(".mh", root) || $(".card-h", root);
    if (at && at.parentNode===root) at.after(bar); else root.prepend(bar);
  };
  /* Look for a saved draft. An older draft is moved to the "previous" key (prevKey) first and offered with Restore / Discard;
     new typing is kept under the normal key meanwhile. If it can't be moved, typing is not saved until it is answered (an
     old draft is never overwritten unseen). */
  (async ()=>{
    let d = null, p = null, a = null;
    try{ a = await api(); d = await a.get("drafts", key); }catch(e){ console.error("draft read", e); }
    try{ if (a) p = await a.get("drafts", prevKey); }catch(e){ console.error("draft read", e); }
    /* W5: pending ids of this form (kept by Discard) are used again — a retry reads first, never a second copy. */
    try{ const x = a ? await a.get("drafts", idsKey) : null; if (x && draftScopeOk(x) && x.name===opts.name && (x.jobId||null)===(opts.jobId||null)) takeCids(x.cids, true); }catch(e){ console.error("draft read", e); }
    d = compat(d); p = compat(p);
    if (!root.isConnected && !opts.detachedOk){ paused = false; return; }
    const ok = x=> !!x && draftScopeOk(x) && x.name===opts.name && (x.jobId||null)===(opts.jobId||null) && !!x.vals && typeof x.vals==="object";
    const useful = x=> ok(x) && mineOf(x).some(k=> !dSame(x.vals[k], base0[k]));
    /* Both kept (typing done while an older draft's bar was not answered, then the page was reloaded): offered as one — the
       older draft's changes plus the newer ones (newer wins on the same field). */
    const merge = (older, newer)=>{ const vals = {}, base = {}; [older, newer].forEach(x=> mineOf(x).forEach(k=>{ vals[k] = x.vals[k]; base[k] = (x.base||{})[k]; }));
      return Object.assign({}, newer, {vals, base, cids:Object.assign({}, older.cids||{}, newer.cids||{}), stamp:older.stamp??newer.stamp??null}); };
    let cand = null, held = false;
    if (useful(d)){
      cand = useful(p) ? merge(p, d) : d;
      try{ await a.put("drafts", prevKey, cand); draftKeyAdd(prevKey); await drop(); }catch(e){ console.error("draft move", e); held = true; cand = d; }
    } else {
      if (d) await drop();
      if (useful(p)){ cand = p; draftKeyAdd(prevKey); }
      else if (p){ try{ await a.del("drafts", prevKey); }catch(e){ console.error(e); } draftKeyDel(prevKey); }
    }
    /* opts.noOffer: the form was just filled in by the app (late create) — an older draft stays kept (offered next time),
       unless it couldn't be moved aside (then it is offered, never overwritten unseen). */
    if (cand && (!opts.noOffer || held)){ showBar(cand); if (held){ draftKeyAdd(key); return; } }
    paused = false;
    if (edited(read(), base).length) schedule();
  })();
  const h = {root, key,
    /* The save to the server worked: forget this draft; what is in the form now is the new base. An older draft still
       waiting for "Restore / Discard" is kept (it is offered again next time if it still differs). */
    done: async ()=>{ clearTimeout(timer); timer = 0; DRAFT_PENDING.delete(key); hide(); $$(".draftconf,.draftsafe", root).forEach(x=>x.remove()); base = read(); paused = false; root._cids = {}; await drop(); await dropIds(); },
    /* The user threw the changes away ("Discard changes?" → Discard). The older draft is only deleted if its bar was answered.
       Ids of records already tried are kept (W5). */
    discard: async ()=>{ clearTimeout(timer); timer = 0; DRAFT_PENDING.delete(key); hide(); paused = true; await keepIds(); await drop(); },
    /* Save now (e.g. a new record's id was just tried). */
    touch: ()=>{ schedule(); }};
  root._draft = h;
  AUTO_DRAFTS.forEach(x=>{ if (!x.root.isConnected) AUTO_DRAFTS.delete(x); }); AUTO_DRAFTS.add(h);
  return h;
}
/* Call after a successful save of a form that has a draft. Not awaited by callers that redraw at once (the delete is queued
   before any new read, so a redrawn form never sees the old draft). */
const draftDone = root=> root && root._draft ? root._draft.done() : Promise.resolve();
/* Leaving the page with typing not stored on this phone yet: the browser asks first. Pending draft saves are started now. */
window.addEventListener("beforeunload", e=>{
  draftFlushAll();
  if (!draftsUnsaved()) return;
  e.preventDefault(); e.returnValue = ""; return "";
});
window.addEventListener("pagehide", draftFlushAll);
document.addEventListener("visibilitychange", ()=>{ if (document.visibilityState==="hidden") draftFlushAll(); });
const MAX_INLINE = 700*1024;
function fileProblem(file){
  const t = String(file.type||"").toLowerCase();
  const isVid = t.startsWith("video/"), isAud = t.startsWith("audio/");
  if (!(t.startsWith("image/") || isVid || isAud || t==="application/pdf")) return `“${file.name}” isn't a photo, video, audio recording or PDF.`;
  const lim = isVid ? 50*1048576 : isAud ? 20*1048576 : 10*1048576;
  if (file.size > lim) return `“${file.name}” is too big (${(file.size/1048576).toFixed(1)} MB). The limit is ${lim/1048576} MB for ${isVid?"a video":isAud?"an audio recording":"a photo or file"}.`;
  return null;
}
/* A URL from the file service: https:, or http(s) on this page's own origin. Relative URLs are resolved against this page. */
function assetUrl(u){
  try{
    const x = new URL(String(u||""), location.href);
    if (x.protocol==="https:" || (x.protocol==="http:" && x.origin===location.origin)) return x.href;
  }catch(e){}
  return "";
}
/* RT4: a file-service asset id as returned (text or number); anything else is null. */
const okAssetId = v=> (typeof v==="string" && v) || (typeof v==="number" && Number.isFinite(v)) ? v : null;
/* RT4 (W4, ROADMAP grace period): does a file-service link kept in a draft still work? "gone" only for a 404 / 410 answer;
   "ok" for a 2xx answer; offline, a timeout (4 s), a blocked request or any other answer is "unknown" — the link is then
   kept (never blocks a save). */
async function assetCheck(url){
  if (navigator.onLine===false || !/^https?:/i.test(String(url||""))) return "unknown";
  const ac = typeof AbortController==="function" ? new AbortController() : null, tm = ac ? setTimeout(()=>ac.abort(), 4000) : null;
  try{ const r = await fetch(url, {method:"HEAD", cache:"no-store", signal:ac?.signal}); return r.status===404 || r.status===410 ? "gone" : r.ok ? "ok" : "unknown"; }
  catch(e){ return "unknown"; }
  finally{ if (tm) clearTimeout(tm); }
}
/* Photos are scaled down (longest side 1600 px) and saved as JPEG (quality 0.8) before inlining. null if the browser can't decode it. */
async function shrinkImage(file){
  if (!/^image\/(jpeg|png|webp|bmp)$/i.test(file.type||"")) return null;
  const src = URL.createObjectURL(file);
  try{
    const img = await new Promise((res, rej)=>{ const i = new Image(); i.onload = ()=>res(i); i.onerror = ()=>rej(new Error("decode failed")); i.src = src; });
    const k = Math.min(1, 1600/Math.max(img.naturalWidth||1, img.naturalHeight||1));
    const w = Math.max(1, Math.round(img.naturalWidth*k)), h = Math.max(1, Math.round(img.naturalHeight*k));
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0,0,w,h); ctx.drawImage(img, 0, 0, w, h);
    return cv.toDataURL("image/jpeg", 0.8);
  }catch(e){ console.error(e); return null; }
  finally{ URL.revokeObjectURL(src); }
}
/* Returns {url, assetId} or null (and shows the error). Never stores blob: URLs.
   Without the file service, the file is stored inline; in live mode only up to ~700 KB (after photo compression). */
async function uploadFile(file){
  const bad = fileProblem(file); if (bad){ toast(bad, "bad"); return null; }
  let assetErr = null;
  if (assets){
    try{ const up = await assets.upload(file); const u = up && !/^blob:/i.test(String(up.url||"")) ? assetUrl(up.url) : ""; if (u) return {url:u, assetId:okAssetId(up.id)}; throw new Error("upload returned no usable URL"); }
    catch(e){ console.error(e); assetErr = e; }
  }
  const tooBig = n=> mode==="live" && n > MAX_INLINE;
  const small = await shrinkImage(file);
  if (small){
    if (tooBig(Math.ceil(small.length*3/4))){ toast(`Couldn't upload “${file.name}”.${assetErr?" The file service failed, and":""} Even after shrinking, the photo is over 700 KB, which can't be stored without the file service.`, "bad"); return null; }
    return {url:small, assetId:null};
  }
  if (tooBig(file.size)){ toast(`Couldn't upload “${file.name}”.${assetErr?" The file service failed, and":""} Files over 700 KB can't be stored without the file service.`, "bad"); return null; }
  try{
    const url = await new Promise((res, rej)=>{ const r = new FileReader(); r.onload=()=>res(r.result); r.onerror=()=>rej(r.error||new Error("read failed")); r.readAsDataURL(file); });
    return {url, assetId:null};
  }catch(e){ console.error(e); toast(`Couldn't read “${file.name}”.`, "bad"); return null; }
}
async function logEvent(jobId, type, extra){
  const rec = Object.assign({type, at:now(), by:me()?.name||ROLE_LABELS[S.role], byId:me()?.id||null}, extra||{});
  const id = await addDoc("jobs/"+jobId+"/events", rec, "Saved, but the timeline entry couldn't be recorded.");
  if (!id) return false;
  (S.jobSub[jobId] = S.jobSub[jobId]||emptySub()).events.push(Object.assign({id}, rec));
  return true;
}
/* Round 1i W1: a timeline entry with a FIXED id (jobs/<job>/events/<eid>), written at most once: with transactions "is it
   there? no → write it" is one step; without, the server is read first, then written (same id, so a late first try and a
   retry are the same entry — never two). Any device may write it when it is missing. quiet: no toast (background retry).
   Round 1m W1: by / byId = the ACTOR (who caused the event): a stored pending entry first (pendStored — round 1n W2: its
   whole record, note included), else actor (taken when the tell started), else the person using the app now.
   recordedBy / recordedById = whoever's device writes it. Round 1n W3: eventAt (when the event happened) kept from the same.
   true = the entry is on the server (written now or found). */
async function logEventOnce(jobId, eid, type, extra, quiet, actor){
  if (!SAFE_ID.test(String(jobId||"")) || !SAFE_ID.test(String(eid||""))) return false;
  const who = {by:me()?.name||ROLE_LABELS[S.role], byId:me()?.id||null};
  /* Round 1n W2: a stored pending entry wins as ONE whole record (note, report id, actor, event time). */
  const sto = /^(immkept|lateupd)_/.test(eid) ? await pendStored(jobId, eid) : null;
  const act = sto || (actor && actor.byId!==undefined ? {by:actor.by||"", byId:actor.byId||null, eventAt:pendIso(actor.eventAt)} : who);
  const ext = sto ? Object.assign({}, extra||{}, {note:sto.note}, (sto.keptId||sto.repId) ? {hzReportId:sto.keptId||sto.repId} : {}, sto.causeId ? {causeReportId:sto.causeId} : {}) : (extra||{});
  /* Round 1n W3: eventAt = when the event happened; at = when this entry is written. */
  const rec = Object.assign({type, at:now(), by:act.by, byId:act.byId, recordedBy:who.by, recordedById:who.byId}, act.eventAt ? {eventAt:act.eventAt} : {}, ext);
  const path = "jobs/"+jobId+"/events/"+eid;
  /* Round 2f W3: a kept safety line the server truly refused is never written again from this phone (the office adds it by
     hand): only READ, to see whether it is there now (added by hand, or by another device). */
  const lineRef = PEND_RX.test(eid) && (LINE_REFUSED.has(eid) || !!pendLogMap(eid).get(eid)?.refused);
  const r = lineRef ? await (async ()=>{ const c = await createCheck(path); return c.state==="yes" ? {ok:true, existed:true, data:c.data||rec} : {ok:false, kind:null, lineRef:true}; })()
    : typeof db.runTransaction==="function" ? await noteCreateTx(path, rec) : await createDocR(path, rec, true, true);
  if (!r.ok && r.lineRef) return false;
  if (!r.ok){
    /* Round 1j S4: the server refused the entry: it is not retried on this page (noteFail marks the id), and ONE toast says
       so (also for a background retry). Round 1k W1: an expired sign-in is retried every 10 minutes (one toast too).
       Network: as before. Every caller writes the entry of a managers' notice that is already confirmed. */
    /* Round 2e W1: "refused" only with a real database code; a refusal read from the message text goes the network way. */
    if ((r.kind==="refused" && r.hard) || r.kind==="auth"){
      /* Round 2f W3 (plan, "Alarm details"): a kept safety line truly refused is NOT deleted: it is marked refused, never written
         again from here, and the office gets the "missing line" notice at once (pendLineRefused) to add it by hand. */
      const line = r.kind==="refused" && PEND_RX.test(eid);
      if (line) await pendLineRefused(eid);
      noteFail(eid, line ? null : r.kind, null, true, r.hard); const st = NOTE_RETRY.get(eid);
      /* Round 1l W3: own flag per kind — an expired sign-in told first never hides the later "refused" message (one each). */
      const tk = r.kind==="refused" ? "entryRefusedTold" : "entryTold";
      if (!st[tk]){ st[tk] = true; const what = `The managers' notice${extra?.hzReportId?` about report ${extra.hzReportId}`:""} WAS sent, but its job timeline entry couldn't be recorded`;
        toast(r.kind==="auth" ? `${what} yet — your sign-in has expired; sign in again (reload the page). It is tried again every 10 minutes.`
          : line ? `${what} — the server refused it (permission or settings). The office is being told and will add the line by hand. Your work is not blocked.`
          : `${what} — the server refused it (permission or settings). Add a note to the job timeline by hand.`, "bad", 15000)._keep = true; }
    } else if (!quiet) toast("Saved, but the timeline entry couldn't be recorded yet — it is tried again later.", "bad");
    return false;
  }
  const evs = (S.jobSub[jobId] = S.jobSub[jobId]||emptySub()).events;
  if (!evs.some(e=>e && e.id===eid)) evs.push(Object.assign({}, r.existed ? (r.data||rec) : rec, {id:eid}));
  return true;
}
/* D11 (owner, Dec 2026): the safety level of a notice. "immediate" (level 1): IMMEDIATE-hazard notices; "safety" (level 2):
   every other safety notice (red tags, hazard reports, gas off / restore, leak test failed / inconclusive / skipped, high
   flue CO, left unsafe, overdue written notices, missing safety timeline lines…). Round 2b W3: the level is stored as
   `level` when a notice is created and ONLY the creating code sets it (level:"none" for an ordinary notice) — it is never
   guessed from the text, which may hold typed words ("not an IMMEDIATE HAZARD", "ABC CO"). A notice with a level field
   uses only that field; the text is read only for old notices made before levels existed (no level field at all). */
const NOTE_IMM_RX = /IMMEDIATE HAZARD|IMMEDIATE hazard report|MAIN GAS OFF(?! cleared)/;
const NOTE_SAFE_RX = /red[- ]tag|hazard|gas (?:is )?(?:off|shut|restor)|shut-off|leak test|carbon monoxide|unsafe|written notice|safety timeline/i;
const noticeLevelOf = msg=>{ const m = String(msg||""); return NOTE_IMM_RX.test(m) ? "immediate" : (NOTE_SAFE_RX.test(m) || /\bCO\b/.test(m)) ? "safety" : ""; };
const NOTE_LEVELS = new Set(["immediate","safety"]);
const noticeLevel = n=>{ if (!n) return "";
  if (Object.hasOwn(n, "level")) return NOTE_LEVELS.has(n.level) ? n.level : "";
  if (n.kind==="pendwarn") return "safety"; /* D9: quotes the line's text — always level 2 */
  return noticeLevelOf(n.message); /* old notice (no level field) */ };
const withLevel = rec=>{ rec.level = NOTE_LEVELS.has(rec.level) ? rec.level : rec.kind==="pendwarn" ? "safety" : "none"; return rec; };
async function notify(message, target){
  /* Round 2c: byId = the person who caused it (the person saving now, unless the caller says otherwise). */
  const rec = withLevel(Object.assign({message, at:now(), readBy:[], fromId:me()?.id||null, byId:me()?.id||null}, target||{}));
  const id = await addDoc("notifications", rec, "Saved, but the notification couldn't be sent.");
  if (!id) return false;
  S.notifications.unshift(Object.assign({id}, rec));
  return true;
}
/* A notice that must be sent exactly once (W1/W2): it has a FIXED id, and the notice record itself is the proof that it was
   sent. Round 1h W2: when the database has transactions, "is it there? no → write it" is ONE step (two devices can't both
   create it); without transactions the server is read first (a copy from the phone's cache is refused), then written.
   A failed or timed-out read/write is "result unknown" → {ok:false}: tried again later (the same id, so it can never be sent
   twice). NOTE_OK: ids confirmed on the server on this page (no re-read). NOTE_MINE: created by this page. NOTE_AT: the
   notice's time. S1: fromId is null — a notice sent by a background retry must not be hidden from the person on this device. */
const NOTE_OK = new Set(), NOTE_MINE = new Set(), NOTE_AT = new Map();
/* The times of the notices this page tried to write (per id): one found later with such a time is this page's own earlier try. */
const NOTE_TRIED = new Map();
/* Transactions that lost a race with another device ("aborted" / contention) are "try again", never "refused". */
/* Round 1i W2: by the error code first ("aborted", or "failed-precondition" = the data changed during the step); the
   message only when there is no known code. */
const txBusy = e=>{ if (!e) return false; const c = fsCode(e); if (c) return c==="aborted" || c==="failed-precondition";
  return /aborted|contention|does not match/i.test(String(e.message||"")); };
async function noteCreateTx(path, rec){
  const ref = db.doc(path); let got = null;
  try{
    const created = await writeLimit(db.runTransaction(async t=>{
      got = null; const snap = await t.get(ref);
      if (snap && snap.exists){ got = (typeof snap.data==="function" ? snap.data() : null) || {}; return false; }
      t.set(ref, rec); return true;
    }));
    writeNote(true, null, path);
    return {ok:true, existed:!created, data:created ? rec : got};
  }catch(e){
    console.error("notice transaction failed", path, e);
    /* Round 1j S1: "already exists" is not a refusal either — read it again the same way (it may be ours). Firestore
       transactions with set() never answer "already-exists"; this is for other database hosts. */
    const dup = fsCode(e)==="already-exists";
    if (e && (e.srTimeout || dup)){
      /* The step may still arrive: read it again from the server (cache / pending copy = unknown). Ours = same time and text. */
      const chk = await createCheck(path, Math.min(VERIFY_TIMEOUT, WRITE_TIMEOUT)); /* the shorter re-read limit (8 s) */
      if (chk.state==="yes"){ const d = chk.data||{}; writeNote(true, null, path); return {ok:true, existed:!(d.at===rec.at && d.message===rec.message && d.note===rec.note), data:d}; }
      if (dup){ const k = chk.state==="unknown" ? writeFailKind(chk.error) : "network"; writeNote(false, k, path); return {ok:false, kind:k, hard:chk.state==="unknown" && hardRefused(k, chk.error)}; }
      writeNote(false, "network", path, true);
      return {ok:false, kind:"network", timedOut:true};
    }
    const kind = txBusy(e) ? "busy" : writeFailKind(e);
    writeNote(false, kind==="busy" ? null : kind, path); /* a lost race is not a weak signal */
    return {ok:false, kind, hard:hardRefused(kind, e)};
  }
}
/* W1 (round 1h): a notice not confirmed is retried with a growing wait (30 s, 2 min, then every 10 min) — per notice id.
   Refused by the server (permission / settings, not the network): no more retries on this page and ONE toast "call them now".
   A later notice that is confirmed (e.g. sent by hand) clears it. opts.bg: a background retry (it waits its turn). */
const NOTE_RETRY = new Map(), NOTE_BACKOFF = [30*1000, 2*60*1000, 10*60*1000];
const noteDue = nid=>{ const st = NOTE_RETRY.get(nid); return !st || (!st.refused && Date.now() >= st.next); };
/* noToast: the caller shows its own message about a refusal / expired sign-in (the hazard report form, the chain close
   summary), so no toast here — and none later for the same id (told: one message per notice). */
function noteFail(nid, kind, rep, noToast, hard){
  /* Round 2e W1: only a refusal with a real database code (hard) stops the retries; one read from the message text only is
     retried with the normal backoff (as a network failure), and the kept timeline line stays. */
  /* Round 2f W1: a refusal without a real code (soft) is told once ("not sent yet — call them now"), its own told flag. */
  const soft = kind==="refused" && !hard;
  if (soft) kind = "network";
  /* Round 2f W2/W3: a kept safety line waiting here means its managers' notice WAS confirmed before; a refusal now (e.g. a
     read of another record refused for the person on the phone) never marks it refused, never deletes the line and never
     says "notice could not be sent". Only a refused WRITE of the line itself (logEventOnce) is a true refusal of the line. */
  const held = HZ_IMMLOG.has(nid) || HZ_LATELOG.has(nid);
  if (held && (kind==="refused" || soft)) kind = null;
  const st = NOTE_RETRY.get(nid) || {n:0, next:0, refused:false, told:false};
  /* Round 1k W1: an expired sign-in ("auth") is NOT a refusal: it is tried again at the slowest pace (10 min), so it is sent
     once the sign-in works again (fixed ids: a retry never doubles it). kind null (an entry still missing) keeps the state. */
  if (kind) st.auth = kind==="auth";
  st.n++; st.next = Date.now() + (st.auth ? NOTE_BACKOFF[NOTE_BACKOFF.length-1] : NOTE_BACKOFF[Math.min(st.n, NOTE_BACKOFF.length)-1]);
  /* Only a real refusal stops the retries on this page. */
  if (kind==="refused") st.refused = true;
  /* Round 1l W3: "refused" has its own flag, so a refusal after an expired sign-in is still told (once). */
  const tk = kind==="refused" ? "refusedTold" : "told";
  if ((kind==="refused" || kind==="auth") && !st[tk]){ st[tk] = true;
    if (!noToast) toast(`Managers' notice for report ${rep||nid} could not be sent — ${kind==="auth"?"your sign-in has expired; sign in again (it is tried again every 10 minutes), and call them now":"call them now"}.`, "bad", 15000)._keep = true; }
  if (soft && !held && !noToast && !st.softTold){ st.softTold = true;
    toast(`Managers' notice for report ${rep||nid} not sent yet — it will be tried again. Call them now.`, "bad", 15000)._keep = true; }
  NOTE_RETRY.set(nid, st);
}
async function notifyOnce(nid, message, target, opts){
  if (NOTE_OK.has(nid)) return {ok:true, created:false, at:NOTE_AT.get(nid)||null};
  if (opts?.bg && !noteDue(nid)) return {ok:false, created:false, skipped:true};
  const rec = withLevel(Object.assign({message, at:now(), readBy:[], fromId:null}, target||{}));
  const path = "notifications/"+nid;
  (NOTE_TRIED.get(nid) || NOTE_TRIED.set(nid, new Set()).get(nid)).add(rec.at);
  const r = typeof db.runTransaction==="function" ? await noteCreateTx(path, rec) : await createDocR(path, rec, true, true);
  if (!r.ok){ noteFail(nid, r.kind, opts?.rep, opts?.noToast, r.hard); return {ok:false, created:false, kind:r.kind}; }
  NOTE_RETRY.delete(nid);
  NOTE_OK.add(nid); const at = (r.existed ? (r.data||{}).at : rec.at) || null; NOTE_AT.set(nid, at);
  if (r.existed && NOTE_TRIED.get(nid)?.has(at)) NOTE_MINE.add(nid);
  if (!r.existed){ NOTE_MINE.add(nid); if (!S.notifications.some(n=>n && n.id===nid)) S.notifications.unshift(Object.assign({id:nid}, rec)); }
  return {ok:true, created:!r.existed, at};
}
/* After a notice is confirmed: its timeline entry, then the told flag (S2: the flag only after the entry is saved).
   Round 1i W1: the entry has a FIXED id (logEventOnce), so any device may write it when it is missing and a retry can never
   add a second one — no waiting for the sender. The flag is information only; it is used just to skip the server read when
   the notice was not created now (an entry saved before round 1i has no fixed id: this also keeps it from being doubled).
   One call per notice at a time on this page (a second call waits for the first). true = the entry is there. */
const NOTE_LOGGED = new Set(), NOTE_FLW = new Map();
async function noteFollow(nid, res, hasFlag, log, flag){
  if (NOTE_LOGGED.has(nid)) return true;
  if (!res.created && hasFlag){ NOTE_LOGGED.add(nid); return true; }
  if (NOTE_FLW.has(nid)) return NOTE_FLW.get(nid);
  const run = (async ()=>{
    if (!(await log())) return false;
    NOTE_LOGGED.add(nid); NOTE_RETRY.delete(nid);
    /* Round 1k W2: a pending entry kept on this phone is removed once it is written. */
    if (HZ_IMMLOG.has(nid) || HZ_LATELOG.has(nid)) await pendLogDel(nid);
    await flag();
    return true;
  })();
  NOTE_FLW.set(nid, run);
  try{ return await run; } finally{ NOTE_FLW.delete(nid); }
}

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
  const a = String(addr!==undefined ? (addr||"") : j ? (j.siteAddress||"") : (c?.address||""));
  const phone = String(c?.phone||"").trim(), call = open && !!phone && S.role!=="accountant";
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
const approveLicMsg = u=> !!u && hasLic(u, "G2") && !tssaOk(u) ? TSSA_MSG : "Approving a gas job needs a G2 or G1 gas licence and a TSSA certificate number recorded — a licensed supervisor approves it.";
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

/* ---- red tag record (version 2: the step-by-step red tag page). Older records (no rtv) keep working as before. ---- */
const isV2 = h=> !!h && h.rtv===2;
const RT_ATT_LABELS = ["Tag front","Tag back","Close-up","Far / wide","Appliance nameplate","Gas valve (closed)","Meter / main shut-off","Other"];
const TAG_PHOTO_LABELS = new Set(["Tag front","Tag back","Close-up"]);
/* Red tag description when nothing was typed and a Tag front photo is really in the stored record (owner, Dec 2026). Added
   only when the record is built (create / edit save) — never in a draft. A draft or a page that holds this text is put back
   with an empty description, and typing exactly this text counts as typing nothing. RT4: the wording of the first test build
   ("See photo of the paper tag.") never reached real records (ROADMAP "History wording"), so it is ordinary typed text. */
const RT_TAG_DESC = "(no description typed — see tag photo)";
const isTagDesc = v=> String(v||"").trim()===RT_TAG_DESC;
/* RT4: "no real text" — empty, or only the fallback text. */
const noDescTxt = v=> !String(v||"").trim() || isTagDesc(v);
/* A Tag front photo in a record's (current) attachments — uploaded, not just waiting on the phone. */
const hasFrontAtt = atts=> curAtts(atts).some(a=> a.kind==="photo" && a.label==="Tag front");
/* History / timeline words for a description set or removed by the "photo decides" rule (not typed by the editor). */
const rtAutoTxt = c=> c && c.to ? "description set automatically: see tag photo" : "description removed automatically: no Tag front photo in the record";
const NO_TAG_REASONS = {customer_conflict:"Customer conflict", refused_entry:"Refused entry", no_tag:"No tag available", had_to_leave:"Had to leave", other:"Other"};
const LEAVE_REASONS = {fight:"Fight", fire:"Fire", emergency:"Emergency", other:"Other"};
const OUTCOMES = {attached:"I attached a physical red tag", not_attached:"Unsafe — I could not attach a physical tag", none_needed:"No red tag needed"};
const TOLD_METHODS = ["In person","Phone","Email","Letter / form","Other"];
const TOLD = [
  {k:"utilityVerbal", label:"Gas utility / distributor told verbally"},
  {k:"utilityWritten", label:"Gas utility told in writing (due within 14 days)"},
  {k:"customerVerbal", label:"Homeowner / customer told verbally"},
];
const objList = a=> (Array.isArray(a) ? a : []).filter(x=>x && typeof x==="object");
/* Current (not removed) attachments of a record. */
const curAtts = a=> objList(a).filter(x=>!x.removed);
const hasTagPhoto = h=> curAtts(h.attachments).some(a=>a.kind==="photo" && TAG_PHOTO_LABELS.has(a.label));
const mainKinds = so=> ["meter","utility"].filter(k=>so && so[k]);
/* Main gas shut off (at the meter by the technician, or by the gas utility) and not yet recorded as restored.
   This stays on after the red tag is removed, until each restore is recorded. */
function mainOffKinds(h){ const so = h?.shutoff||{}, rs = h?.restored||{}; return mainKinds(so).filter(k=>!(rs[k] && stepOk(rs[k].at))); }
const mainGasOff = h=> mainOffKinds(h).length>0;
/* What is still missing on a red tag record (version 2 only). Never blocks anything: it only flags the record INCOMPLETE.
   Uses the 4-step fields too, so a step recorded later with "Record" also completes it. */
function rtMissing(h){
  if (!isV2(h)) return [];
  const m = [], add = (k, t)=> m.push({k, t});
  if (!OUTCOMES[h.tagOutcome]) add("outcome", "what happened (tag attached / not attached / not needed)");
  if (!String(h.description||"").trim()) add("hazard", "hazard description");
  if (h.tagOutcome==="none_needed") return m;
  if (h.tagOutcome==="not_attached" && (!NO_TAG_REASONS[h.noTagReason] || (h.noTagReason==="other" && !String(h.noTagNote||"").trim()))) add("outcome", "reason the tag couldn't be attached");
  if (h.tagOutcome==="attached" && !hasTagPhoto(h)) add("photos", "photo of the tag (Tag front / Tag back / Close-up)");
  const so = h.shutoff||{};
  const any = !!(so.appliance || so.meter || so.utility);
  if (!any && !so.none && !stepOk(h.gasShutOffAt)) add("shutoff", "gas shut-off");
  if (so.none && !any && !String(so.noneReason||"").trim()) add("shutoff", "reason the gas was not shut off");
  if ((so.appliance || so.meter) && !stepOk(so.at) && !stepOk(h.gasShutOffAt)) add("shutoff", "shut-off time");
  if (so.utility && !stepOk(so.utilityAt)) add("shutoff", "time the gas utility confirmed the gas is off");
  if (!stepOk(h.distributorNotifiedAt)) add("told", "gas utility told verbally");
  if (!stepOk(h.customerInformedAt)) add("told", "homeowner / customer told verbally");
  /* Round 16 C-1 (R23): a written notice to the user is required for every unsafe condition (212/01 s.13(3)(c), s.14(3)(b)).
     Missing = INCOMPLETE. It is NOT part of the R12 hard block (steps 1–3). Stored in told.copyLeft (older records keep it). */
  if (h.told?.copyLeft!==true) add("told", "written notice given to the user (required — 212/01 s.13(3)(c) / s.14(3)(b))");
  /* Round 17 (owner decision 4, R20): a notice must be affixed to the appliance for EVERY unsafe condition, immediate or not
     (212/01 s.13(3)(e), s.14(3)(d)). */
  if (h.tagOutcome==="not_attached") add("outcome", `notice affixed to the appliance (required — 212/01 ${isImmediate(h)?"s.13(3)(e)":"s.14(3)(d)"})`);
  return m;
}
const missingText = h=> rtMissing(h).map(x=>x.t).join(", ");
/* A missing item compared without its law clause (the clause changes with the hazard level — s.13 vs s.14 — while the
   missing item stays the same, e.g. on an upgrade to immediate): its key plus the text before "(required". */
const missSig = m=> m.k+":"+String(m.t).split(" (required")[0];
/* Warning label for an open red tag. */
function rtLabel(h){
  if (h.tagOutcome==="not_attached") return "UNSAFE — physical tag NOT attached, follow up";
  if (isV2(h) && rtMissing(h).length) return "RED-TAGGED — INCOMPLETE";
  if (isV2(h) && hasTagPhoto(h)) return "RED-TAGGED — tag photo on file";
  return "RED-TAGGED";
}
function incPill(h){
  if (!isV2(h)) return "";
  const t = missingText(h);
  return t ? `<span class="pill bad incpill">INCOMPLETE — ${esc(t)}</span>` : `<span class="pill ok">Complete</span>`;
}
/* Site matching: by job, appliance, or customer (+ site address when both are known). */
const normAddr = s=> String(s||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const tagAddress = h=> h.siteAddress || jobById(h.jobId)?.siteAddress || customerById(h.customerId)?.address || "";
const tagCustomer = h=> h.customerId || equipmentById(h.equipmentId)?.siteCustomerId || jobById(h.jobId)?.customerId || null;
function tagsAt(o){
  const a = normAddr(o.address);
  return S.hazards.filter(h=>{
    if (o.jobId && h.jobId===o.jobId) return true;
    if (o.equipmentId && h.equipmentId===o.equipmentId) return true;
    if (o.customerId && tagCustomer(h)===o.customerId){ const ta = normAddr(tagAddress(h)); return !a || !ta || ta===a; }
    return !o.customerId && !!a && normAddr(tagAddress(h))===a;
  });
}
function mainOffText(h){
  const so = h.shutoff||{};
  const parts = mainOffKinds(h).map(k=> k==="meter" ? `at the meter / main valve${stepOk(so.at)?" ("+fmtDate(so.at)+")":""}` : `by the gas utility${so.utilityWho?" ("+so.utilityWho+")":""}${stepOk(so.utilityAt)?" "+fmtDate(so.utilityAt):""}`);
  return `${tagAddrShown(h)||"This site"}: main gas shut off ${parts.join(" and ")}. Restoring it must be recorded on the red tag.`;
}
/* Where a red tag record is shown: its job (Safety tab) if this person can open it, else the appliance, else the customer. */
function openTag(h){
  const j = h.jobId && jobById(h.jobId);
  if (j && (isField() ? (j.technicianId===S.userId || supOnJob(j)) : jobInScope(j))) openJob(j.id, "safety");
  else if (h.equipmentId && equipmentById(h.equipmentId)) openEquipment(h.equipmentId);
  else if (canSeeCustomers() && tagCustomer(h) && customerById(tagCustomer(h))) openCustomer(tagCustomer(h));
  else toast("This red tag is on a job you can't open. Ask a supervisor.", "bad");
}
/* Big banners: MAIN GAS OFF and each open red tag (label + INCOMPLETE pill). null if nothing to show. */
/* mini (job page, when the live bar is shown): also adds a one-line banner that a phone shows instead of the full ones
   (CSS); tapping it opens the job's Safety tab. The full banners stay on wider screens. */
function siteBanners(list, mini){
  const open = list.filter(tagOpen), off = list.filter(mainGasOff);
  if (!open.length && !off.length) return null;
  const w = el(`<div class="stack tight mt rtbanners${mini?" hasmini":""}"></div>`);
  if (mini){
    const txt = [open.length ? (open.length>1 ? `${open.length} RED TAGS` : "RED-TAGGED") : "", off.length ? "MAIN GAS OFF" : ""].filter(Boolean).join(" · ");
    const m = el(`<button type="button" class="rtban mini" role="alert" aria-label="${esc(txt)} — open the Safety tab">${icon(off.length?"flame":"tag")}<b class="big">${esc(txt)}</b><span class="rtmore">Safety ${icon("chev","sm")}</span></button>`);
    m.addEventListener("click", mini);
    w.appendChild(m);
  }
  if (off.length) w.appendChild(el(`<div class="rtban gasoff" role="alert">${icon("flame")}<div><b class="big">MAIN GAS OFF</b>${off.map(h=>`<div>${esc(mainOffText(h))}</div>`).join("")}</div></div>`));
  open.forEach(h=>{
    const b = el(`<div class="rtban" role="alert" tabindex="0">${icon("tag")}<div style="min-width:0"><b class="big">${esc(rtLabel(h))}</b><div>${esc(h.equipmentId?equipmentLabel(equipmentById(h.equipmentId)):"No appliance linked")} · ${esc(tagAddrShown(h))}</div><div class="hint">${esc(h.description||"(no description yet)")}</div>${incPill(h)?`<div style="margin-top:4px">${incPill(h)}</div>`:""}</div></div>`);
    const go = ()=>openTag(h); b.addEventListener("click", go); b.addEventListener("keydown", e=>{ if (e.key==="Enter") go(); });
    w.appendChild(b);
  });
  return w;
}
/* ---- hazard reports (R32, round 17): a G3 reports a hazard to the supervisor; a G2/G1 writes the red tag from it. ---- */
const hzrOpen = r=> !!r && r.status==="open";
/* W5: a report sent again as an update of an earlier one (followUpOf) is one chain with it. The chain is known by its first
   report's id (an earlier report that isn't loaded counts by its id). */
function hzrRoot(r, cache){
  if (cache && r && cache.has(r.id)) return cache.get(r.id);
  let x = r; const seen = new Set();
  let k = null;
  while (x && x.followUpOf && !seen.has(x.id)){ seen.add(x.id); const p = objList(S.hzreports).find(y=>String(y.id)===String(x.followUpOf)); if (!p){ k = String(x.followUpOf); break; } x = p; }
  if (k===null) k = x ? x.id : null;
  if (cache && r) cache.set(r.id, k);
  return k;
}
/* The other reports of r's chain (any status). cache: an optional Map id → root (one per sync, so a scan isn't N×M²). */
const hzrChain = (r, cache)=>{ const k = hzrRoot(r, cache); return objList(S.hzreports).filter(x=> x.id!==r.id && hzrRoot(x, cache)===k); };
/* An OPEN report of r's chain that is newer than r (the newest one), or null. A newer update must be checked on its own: it is
   never closed with an older report, and the older report's actions wait for it. */
/* Order inside a chain: by the followUpOf links (an update is newer than the report it updates, whatever the phones' clocks
   say). Only two reports where neither is an update of the other (e.g. two updates of the same report) go by their times. */
function hzrIsAnc(a, b){
  if (!a || !b) return false;
  let x = b; const seen = new Set(), all = objList(S.hzreports);
  while (x && x.followUpOf && !seen.has(x.id)){ seen.add(x.id); if (String(x.followUpOf)===String(a.id)) return true; x = all.find(y=>String(y.id)===String(x.followUpOf)); }
  return false;
}
/* Link order of x against r: -1 x is older (an earlier report of r), 1 x is newer, 0 not linked — or a cycle in the links
   (each an "update" of the other, bad data): then the links are ignored and the times decide, so no card is locked for ever. */
const hzrLinkOrd = (x, r)=>{ const a = hzrIsAnc(x, r), b = hzrIsAnc(r, x); return a && b ? 0 : a ? -1 : b ? 1 : 0; };
const hzrNewer = (x, r)=>{ const o = hzrLinkOrd(x, r); return o ? o>0 : ts(x.at) > ts(r.at); };
const hzrOlderEq = (x, r)=>{ const o = hzrLinkOrd(x, r); return o ? o<0 : ts(x.at) <= ts(r.at); };
const hzrNewerOpen = (r, cache)=> !r ? null : hzrChain(r, cache).filter(x=> hzrOpen(x) && hzrNewer(x, r)).sort((a,b)=> hzrNewer(a, b) ? -1 : hzrNewer(b, a) ? 1 : 0)[0] || null;
/* Show report x: its card on this page, or its job's Safety tab. */
function hzrGoTo(x){
  const sel = `[data-hzr="${(window.CSS && CSS.escape) ? CSS.escape(String(x.id)) : String(x.id)}"]`;
  let c = $(sel);
  if (!c && x.jobId && jobById(x.jobId)){ openJob(x.jobId, "safety"); c = $(sel); }
  if (!c){ toast(`Report ${x.id} isn't shown here — open job ${jobById(x.jobId)?.refNumber||"of the report"}, Safety tab.`, "bad"); return; }
  c.scrollIntoView({block:"center"}); c.setAttribute("tabindex", "-1"); c.focus({preventScroll:true});
}
/* W5: open reports of one chain count once (the newest open one is kept); closed / tagged ones are all kept. Counting and
   banners only — the trade-change guard counts every report (jobGasOwn no longer counts reports — R39c W4). */
function hzrOnce(list){
  const best = new Map();
  list.forEach(r=>{ if (!hzrOpen(r)) return; const k = hzrRoot(r), b0 = best.get(k); if (!b0 || ts(r.at)>ts(b0.at)) best.set(k, r); });
  return list.filter(r=> !hzrOpen(r) || best.get(hzrRoot(r))===r);
}
/* Reports linked to a job, an appliance or a customer (any status; filter with hzrOpen). all=true: every report of a chain
   (the job's Safety tab shows each card with its link). */
function hzReportsAt(o, all){
  const list = objList(S.hzreports).filter(r=> (o.jobId && r.jobId===o.jobId) || (o.equipmentId && r.equipmentId===o.equipmentId) || (o.customerId && r.customerId===o.customerId));
  return all ? list : hzrOnce(list);
}
/* Open reports this person follows: their own, or on jobs they can open (field: own job or named supervisor; office: scope). */
const hzReportsMine = ()=> hzrOnce(objList(S.hzreports).filter(r=>{ const j = jobById(r.jobId); return hzrOpen(r) && (r.byId===S.userId || (!!j && (isField() ? (j.technicianId===S.userId || supOnJob(j)) : jobInScope(j)))); }));
/* W-8 (round 17b): open jobs that fail the G3 supervision safety item (e.g. made before round 17). kind "old" = old
   indirect / general supervision that now needs the G3 task type and its sign-off. */
function g3SupProblems(){
  return S.jobs.filter(j=>!isClosed(j) && jobInScope(j)).map(j=>({j, issue:g3SupIssue(j)})).filter(x=>x.issue)
    .map(x=>Object.assign(x, {kind: supValid(x.j) && supNorm(x.j.supervisionType)==="general" && !x.j.firstActivation ? "old" : "none"}));
}
const g3SupTitle = x=> x.kind==="old" ? `${x.j.refNumber}: old indirect supervision needs task type + sign-off` : `${x.j.refNumber}: G3 on gas job without valid supervisor`;
function g3SupFix(j){ openJob(j.id); if (can.editJob(j) && !isClosed(j)) openJobForm(j); }
/* Review R39b S4 (Claude's choice): office warning — an open gas-rule job (not closed or canceled) assigned to a technician with
   a gas licence but no TSSA number (e.g. assigned before R39, or the number removed later: schedCheck blocks only a new
   assignment or an edit). Office roles only (owner, dispatcher, supervisor) — a technician never sees another person's warning. */
const ASSIGN_NO_TSSA = "Assigned tech has no TSSA number — reassign";
const jobTechNoTssa = j=>{ if (!j || !["owner","dispatcher","supervisor"].includes(S.role) || isClosed(j) || j.canceled || !j.technicianId || !gasRules(j)) return false;
  const t = userById(j.technicianId); return !!t && !tssaOk(t); };
const techNoTssaPill = j=> jobTechNoTssa(j) ? `<span class="pill bad" data-technotssa>${esc(ASSIGN_NO_TSSA)}</span>` : "";
/* Big banner: "Hazard reported — waiting for G2/G1" (one per open report). null if none. */
function hzReportBanners(list){
  const open = list.filter(hzrOpen);
  if (!open.length) return null;
  const w = el(`<div class="stack tight mt rtbanners" data-hzrban></div>`);
  open.forEach(r=>{
    const b = el(`<div class="rtban" role="alert" tabindex="0">${icon("alert")}<div style="min-width:0"><b class="big">HAZARD REPORTED — WAITING FOR G2/G1</b><div>${esc(r.immediate?"Immediate hazard (reported)":"Not immediate (reported)")} · ${esc(r.equipmentId?equipmentLabel(equipmentById(r.equipmentId)):"No appliance linked")} · ${esc(repAddrShown(r))}</div><div class="hint">${esc(r.description||"")} — ${esc(r.by||"?")} (G3) · ${esc(fmtDate(r.at))}</div></div></div>`);
    const go = ()=>{ const j = jobById(r.jobId); if (j && (isField() ? (j.technicianId===S.userId || supOnJob(j)) : jobInScope(j))) openJob(j.id, "safety"); else toast("This report is on a job you can't open. Ask a supervisor.", "bad"); };
    b.addEventListener("click", go); b.addEventListener("keydown", e=>{ if (e.key==="Enter") go(); });
    w.appendChild(b);
  });
  return w;
}
/* Text warnings for the job form (warn only — the job can still be created). */
function siteWarnings(o){
  const list = tagsAt(o), out = [];
  list.filter(mainGasOff).forEach(h=> out.push("MAIN GAS OFF — "+mainOffText(h)));
  list.filter(tagOpen).forEach(h=> out.push(`${rtLabel(h)}: ${h.equipmentId?equipmentLabel(equipmentById(h.equipmentId)):"no appliance linked"} at ${tagAddrShown(h)||"this site"} — ${h.description||"(no description)"}.${isV2(h)&&rtMissing(h).length?" INCOMPLETE — "+missingText(h)+".":""} You can still create the job.`));
  return out;
}
/* R35 (owner decision, round 18b): gas safety INFO on every path. An open red tag, an open (pending) hazard report or MAIN GAS OFF
   at the same job / appliance / customer (+ site address) / address is shown as information on jobs of every path, in the job
   form and in the calendar sheet. Info only: it never blocks non-gas work, and no gas action is offered from it. */
function hzReportsNear(o){
  const a = normAddr(o.address);
  return hzrOnce(objList(S.hzreports).filter(r=> hzrOpen(r) && ((o.jobId && r.jobId===o.jobId) || (o.equipmentId && r.equipmentId===o.equipmentId)
    || (o.customerId && r.customerId===o.customerId && (()=>{ const ra = normAddr(r.siteAddress); return !a || !ra || ra===a; })())
    || (!o.customerId && !!a && normAddr(r.siteAddress)===a))));
}
const GAS_INFO_HEAD = "Gas safety warning at this address:";
const GAS_INFO_TAIL = "(gas work only by licensed gas technicians)";
/* ex (W2, round 18c): {tags:Set, reps:Set} of ids already shown in the job's own banners — left out here. */
function gasSafetyInfo(o, ex){
  const list = tagsAt(o).filter(h=> !ex?.tags?.has(h.id)), out = [], eqName = id=> id ? equipmentLabel(equipmentById(id)) : "no appliance linked";
  list.filter(mainGasOff).forEach(h=> out.push("MAIN GAS OFF — "+mainOffText(h)));
  list.filter(tagOpen).forEach(h=> out.push(`open red tag (${rtLabel(h)}) — ${eqName(h.equipmentId)} at ${tagAddrShown(h)||"this site"} — ${h.description||"(no description)"}`));
  hzReportsNear(o).filter(r=> !ex?.reps?.has(r.id)).forEach(r=> out.push(`hazard reported, waiting for a G2/G1 — ${eqName(r.equipmentId)} at ${repAddrShown(r)||"this site"} — ${r.description||"(no description)"}`));
  return out;
}
/* The info box (null if nothing). Not clickable: no gas action is offered from it. */
function gasInfoEl(o, ex){
  const items = gasSafetyInfo(o, ex); if (!items.length) return null;
  return el(`<div class="callout mt" data-gasinfo role="note">${icon("flame","sm")}<div><b>${esc(GAS_INFO_HEAD)}</b>${items.map(x=>`<div>${esc(x)}</div>`).join("")}<div class="hint">${esc(GAS_INFO_TAIL)}. Information only — it does not block this job.</div></div></div>`);
}

/* ------------------------------ SEEN / NEW BADGES ------------------------------ */
const TRACKED = ["notes","media","materials"];
const seenKey = (jobId, sec)=> "sr_seen_"+(S.userId||"x")+"_"+jobId+"_"+sec;
function sectionUnseen(jobId, sec){
  const since = ts(lsGet(seenKey(jobId,sec)) || "1970-01-01T00:00:00Z");
  return (sub(jobId)[sec]||[]).filter(it=> ts(it.at) > since && it.byId !== S.userId && it.by !== me()?.name);
}
const markSeen = (jobId, sec)=> lsSet(seenKey(jobId,sec), now());
const jobUnseen = jobId=> TRACKED.reduce((n,s)=> n+sectionUnseen(jobId,s).length, 0);

/* ------------------------------ NOTIFICATIONS ------------------------------ */
/* Round 2d W4: a D12 role notice (id <event>__r-<role>) is hidden from a person in its notTo ONLY when this page really holds
   that person's own copy (<event>__<person id>). If their own copy was refused (or not sent / not loaded), they see the role
   notice — never nothing. A two-copies case (own copy older than the newest 100) is the safe side. */
const D12_ROLE_RX = /__r-[\w-]+$/;
/* PZ4 (Claude's choice after review PZ3): "office" = owner, supervisor and dispatcher — ONE list (office notices, Mark as lost
   and its reason). The accountant is not office. */
const OFFICE_ROLES = ["owner","supervisor","dispatcher"];
/* PZ4: the pause, 3-day and Forward notices name the teams they are for (teamIds: every team of the technician — after a
   Forward, of the old and the new one; a PZ3 pause notice has one teamId). Seen by the owner and the dispatchers / supervisors
   who manage one of those teams; none listed, or none of them exists any more: the whole office. The job's named supervisor
   always sees them (their own copy <id>_sup, or the role notice when that copy is not here). */
const PZ_NOTE_KINDS = ["pause","pause3d","forward"];
const noteTeams = n=> Array.isArray(n.teamIds) ? n.teamIds.filter(x=>typeof x==="string" && x) : (typeof n.teamId==="string" && n.teamId ? [n.teamId] : []);
function myNotifs(){
  let held = null;
  const ownHeld = n=>{
    if (PZ_NOTE_KINDS.includes(n.kind) && typeof n.id==="string"){ held = held || new Set(S.notifications.map(x=>x && x.id)); return held.has(n.id+"_sup"); }
    if (n.kind!=="d12" || typeof n.id!=="string") return true;
    /* Round 2e: the id ends with "__r-"+toRole → cut exactly that ending (an event id holding "__r-" itself stays whole);
       otherwise the old pattern (fallback). */
    const suf = typeof n.toRole==="string" && n.toRole ? "__r-"+n.toRole : "";
    const base = suf && n.id.endsWith(suf) ? n.id.slice(0, -suf.length) : D12_ROLE_RX.test(n.id) ? n.id.replace(D12_ROLE_RX, "") : null;
    if (base===null) return true;
    held = held || new Set(S.notifications.map(x=>x && x.id)); return held.has(base+"__"+S.userId); };
  return S.notifications.filter(n=>{
    /* D13 (owner, Dec 2026): a SAFETY / IMMEDIATE notice is shown to everyone it is addressed to, also the person who caused it. */
    if (n.fromId && n.fromId===S.userId && !noticeLevel(n)) return false;
    if (n.toUser) return n.toUser===S.userId;
    /* Round 2c: a role notice that lists people who got their own copy of the same event (notTo) is not shown to them —
       one person, one notice per event (e.g. the job's supervisor is also one of the managers). */
    if (Array.isArray(n.notTo) && n.notTo.includes(S.userId) && ownHeld(n)) return false;
    /* PZ4: pause / 3-day / Forward notices — team-scoped (noteTeams); the job's named supervisor is never filtered out. */
    let pzTeam = false;
    if (PZ_NOTE_KINDS.includes(n.kind) && S.role!=="owner" && !(n.jobId && !!S.userId && jobById(n.jobId)?.supervisorId===S.userId)){
      const live = noteTeams(n).filter(id=> teamList().some(t=>t.id===id));
      if (live.length){ if (!managedTeams(S.userId).some(t=>live.includes(t.id))) return false; pzTeam = true; }
    }
    /* Team privacy (A-3): a role notice about a job outside this person's scope is not listed. PZ4 (Claude's choice after review
       PZ3): a Forward notice also goes to the OLD team's office — the job left their scope, the notice (job ref and names only)
       is still shown to them. */
    if (n.jobId && !(pzTeam && n.kind==="forward")){ const j = jobById(n.jobId); if (j && !jobInScope(j)) return false; }
    /* Pause build: "office" = owner, supervisor and dispatcher (one notice for the whole office). */
    if (n.toRole) return n.toRole===S.role || n.toRole==="all" || (n.toRole==="managers" && ["owner","supervisor"].includes(S.role)) || (n.toRole==="office" && OFFICE_ROLES.includes(S.role));
    return false;
  });
}
/* Round 2c (alarm details, Dec 2026): a notice OPENED on this phone counts as read here at once — also with no signal — so
   its alarm, banner and unread mark stop now; the "read" mark is sent to the server later (tried again until it works).
   The opened ids (ids only — no text, no customer data) are kept on the phone per person and mode, so a reload with no
   signal does not ring again for a notice already opened. An id is removed once the server has the read mark (or the
   notice is gone). isReadSrv = read on the server copy only. */
const OPENED_MAX = 300;
const OPENED_KEY = ()=> "sr_opened_"+mode+"_"+(S.userId||"x");
let OPENED = new Set(), OPENED_FOR = "";
function openedSet(){
  const k = OPENED_KEY();
  if (OPENED_FOR!==k){ OPENED_FOR = k; OPENED = new Set();
    try{ const a = JSON.parse(lsGet(k)||"[]"); if (Array.isArray(a)) a.forEach(id=>{ if (typeof id==="string" && SAFE_ID.test(id)) OPENED.add(id); }); }catch(e){} }
  return OPENED;
}
function openedSave(){
  if (!OPENED_FOR) return;
  if (OPENED.size > OPENED_MAX) [...OPENED].slice(0, OPENED.size-OPENED_MAX).forEach(id=>{ OPENED.delete(id); OPENED_RETRY.delete((S.userId||"x")+"|"+id); }); /* oldest first; round 2e: also its backoff entry (refused ones too) */
  if (OPENED.size) lsSet(OPENED_FOR, JSON.stringify([...OPENED])); else lsRemove(OPENED_FOR);
}
const isReadSrv = n=> (n.readBy||[]).includes(S.userId) || (n.read===true && !n.readBy);
const isRead = n=> isReadSrv(n) || (!!n && !!n.id && !!S.userId && openedSet().has(n.id));
/* Round 2c (D13 alarm details): the person who caused a notice — byId (written by the code that makes the notice); an older
   notice without it: the sender (fromId). Their own level-2 SAFETY notices are listed and marked as theirs, but do not ring,
   vibrate or pulse (they just did it). Their own IMMEDIATE notices ring as decided (D13). */
const noticeMine = n=> !!n && !!S.userId && (n.byId ? n.byId===S.userId : n.fromId===S.userId);
const ownSafe = n=> noticeLevel(n)==="safety" && noticeMine(n);
const unreadCount = ()=> myNotifs().filter(n=>!isRead(n)).length;
