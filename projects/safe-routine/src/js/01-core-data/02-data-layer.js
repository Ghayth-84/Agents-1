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
  users:[], customers:[], equipment:[], jobs:[], feedback:[], notifications:[], consent:[], hazards:[], hzreports:[], teams:[], auditlog:[], projects:[],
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
    /* Access log (14-watermark-access.js): the queue starts only once the data has loaded and the mode is final. */
    if (ok) axBootDone();
    if (!ok){ db = new MemDB(); mode = "preview"; PREVIEW_FALLBACK = true; try{ await seedPreview(); await loadAll(); } finally{ axBootDone(); } }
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
    /* finally: the access log starts even if the example data fails (the error is not hidden: it still stops boot). */
    db = new MemDB(); mode = "preview"; try{ await seedPreview(); await loadAll(); } finally{ axBootDone(); }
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
    const names = ["users","customers","equipment","jobs","feedback","consent","hazards","hzreports","teams","auditlog","projects"];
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

