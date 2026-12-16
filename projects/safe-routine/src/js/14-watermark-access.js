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
/* The text runs at -30° through the middle of the 320x200 tile; about 330 px of it fits inside the tile (anything past the
   edge is cut off). Long text gets a smaller font (down to 9 px); still too long (very wide letters) -> squeezed to fit. */
const WM_FONT = "Arial, Helvetica, sans-serif", WM_FIT_W = 330;
let WM_CTX;
function wmFit(txt){
  let w = 0;
  try{ WM_CTX = WM_CTX || document.createElement("canvas").getContext("2d"); WM_CTX.font = `600 14px ${WM_FONT}`; w = WM_CTX.measureText(txt).width; }
  catch(e){ w = Array.from(txt).length*9; }
  if (!(w > WM_FIT_W)) return {size:14, squeeze:false};
  const size = Math.max(9, Math.floor(14*WM_FIT_W/w*10)/10);
  return {size, squeeze: w*size/14 > WM_FIT_W};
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
  const txt = name+" · "+day, fit = wmFit(txt);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='200' viewBox='0 0 320 200'><text x='160' y='100' text-anchor='middle' dominant-baseline='middle' transform='rotate(-30 160 100)' font-family='${WM_FONT}' font-size='${fit.size}' font-weight='600' fill='#000'${fit.squeeze ? ` textLength='${WM_FIT_W}' lengthAdjust='spacingAndGlyphs'` : ""}>${wmXml(txt)}</text></svg>`;
  root.setProperty("--wm", `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
}
/* A new local day: the date on the watermark changes (checked every minute and when the app comes back to the front). */
function wmTick(){ try{ if (WM_KEY!==null && !WM_KEY.endsWith("|"+wmToday())) renderWm(); }catch(e){ console.error(e); } }
setInterval(wmTick, 60000);
document.addEventListener("visibilitychange", ()=>{ if (!document.hidden) wmTick(); });

/* Access log. Records hold ids only: never a customer / resident name, address or phone.
   Events: a customer page drawn (any role that reaches it); a job page drawn with full details (office: view "full";
   technician / G3: only inside the visit window, view "window"; the lock cards never log); every CSV export (Archive, Audit,
   Access log, Expenses). Once per person per customer / job per local day (fixed id with the day in it); exports: every time.
   Solo: nothing. The owner's own opens are logged. Lists, calendar, Dispatch, search, Up next, equipment and project pages
   are NOT logged (the watermark covers them).
   Who reads it: the owner only for now. The manager part (shown by default, the owner can hide it) comes with the real login
   and a Manager role — there is no Manager role yet.
   SERVER RULE (before the real server): accesslog records are create-only; "at" is set to the server time; byId must equal
   the signed-in user (auth.uid); no update, no delete by anyone in the app; list reads (the Access log screen) and reads of
   other people's records by the owner (and the manager, when that role exists and the owner shows it) only. One exception,
   needed by the read-first retry (accPut): a non-owner may read ONE record by its id only when their own user id is exactly
   the WRITER segment of the id (ax_<day>_<uid>_<kind>_<target>, ax_exp_<uid>_<random>, ax_drop_<uid>_<line>; not just
   "the id contains it") AND (resource == null || resource.data.byId == request.auth.uid). The server parses the id by this
   fixed format. The writer place must be the sign-in user id (auth.uid, which has no "_"); today's user ids (u_owner in the
   example data, user_xxxxxxxx made by the live app (first-start setup and every person added on the Team screen)) contain
   "_" and must be replaced at real login, and live records that hold them (byId, technicianId, ...) must be moved too. For ax_exp_<uid>_<random> the server must also check that
   <random> is exactly [a-z0-9]{8} (axRnd8). "dropped" records may carry lostNotes, a whole number of 1 or more (the server
   rule must allow this field). Every id this phone makes has that form (axLog, axDrop), so a worker can never
   test whether someone else opened a page.
   Real login (later): send only the signed-in person's own lines (rec.byId === the signed-in user) and keep the others on
   the phone until that person signs in; otherwise they are refused (byId rule) and dropped (review round 2, finding 5).
   Logging from the phone is a deterrent, not proof: real logging needs the server to hand out customer details and write the
   log line itself. */
const AX_COL = "accesslog", AX_Q_KEY = "sr_accq", AX_Q_MAX = 300, AX_RETRY_MS = 30000, AX_HARD_MAX = 5, AX_WAIT_MAX = 3;
const AX_NOTE = "Opening customer details is recorded (who and when).";
const AX_DONE = new Set(); /* ids handled on this page (in the queue in memory, or sent): a re-render costs nothing */
const AX_GONE = new Set(); /* ids sent, dropped or removed here, or named in the gone list: an old stored copy never brings them back */
let AX_RUN = false, AX_NEXT = 0, AX_Q = null, AX_LS_BAD = false;
/* AX_BOOTED: boot has finished loading (the mode is final: live, or preview after a fallback). Nothing is queued or sent
   before that, and preview lines are only cleaned out once live data has really loaded (review round 2, suggestion 10). */
let AX_BOOTED = false;
const axDay = ()=> wmToday();
const axOn = ()=> AX_BOOTED && !!S.userId && !!me() && S.role!=="solo" && !!db && mode!=="loading";
function axRec(kind, o){
  const u = me();
  return {at:now(), day:axDay(), byId:u.id, by:String(u.name||""), role:S.role, kind, view:o.view||null, customerId:o.customerId||null,
    jobId:o.jobId||null, projectId:o.projectId||null, teamId:o.teamId||null, what:o.what||null, n:Number.isFinite(o.n) ? o.n : null, v:1};
}
/* The queue on this phone (ids and times only). Every entry waits here until the server has it.
   The copy in memory is the truth while the page is open: it is read from localStorage ("sr_accq") once, at boot, and stored
   again (best effort) after each change, so a phone with full or blocked storage still sends its lines (review W3). Lines
   another tab stores are merged in on the "storage" event. Entry: {id, rec, m:mode, t:hard refusals, nt:next try (ms)}. */
const axQOk = e=> !!e && typeof e.id==="string" && SAFE_ID.test(e.id) && /^ax_/.test(e.id) && !!e.rec && typeof e.rec==="object" && typeof e.m==="string";
function axQStored(){
  try{ const a = JSON.parse(lsGet(AX_Q_KEY)||"[]"); return Array.isArray(a) ? a.filter(axQOk) : []; }
  catch(e){ return []; }
}
function axQ(){ if (AX_Q===null) AX_Q = AX_BOOTED ? axQStored() : []; return AX_Q; }
function axQSave(){
  const pend = AX_GONE_PEND.slice(); /* round 10: removed ids ride in the same write ({gone}: not an entry, axQOk skips it) */
  try{ localStorage.setItem(AX_Q_KEY, JSON.stringify(pend.length ? (AX_Q||[]).concat([{gone:pend}]) : (AX_Q||[]))); AX_LS_BAD = false; }
  catch(e){ if (!AX_LS_BAD) console.error("access log queue not stored (kept in memory while the page is open)", e); AX_LS_BAD = true; return; }
  AX_GONE_PEND.splice(0, pend.length); axGoneAdd(pend); /* only after the queue without those ids is stored (round 10, review W1/W2) */
}
/* Boot has loaded the data (02-data-layer.js boot). Live: the lines made in the example data (preview) are removed (review S8). */
function axBootDone(){
  AX_BOOTED = true; AX_Q = axQStored(); AX_Q.forEach(axStampSeen); axGoneApply(axGoneStored()); AX_LOST = axLostStored();
  if (mode==="live" && AX_Q.some(e=>e.m==="preview")){ AX_Q.forEach(e=>{ if (e.m==="preview") AX_GONE.add(e.id); }); AX_Q = AX_Q.filter(e=>e.m!=="preview"); axQSave(); }
  if (mode==="live" && AX_LOST.preview){ delete AX_LOST.preview; axLostSave(); }
}
/* Two tabs (round 9, review round 8 M1): lines are NEVER taken as removed from what another tab stored (its old value vs
   its new value): a tab may store its queue before it has handled the other tabs' last events, so "missing from its new
   value" is no proof (with three tabs, or after a reload, that guess deleted real lines in every tab). Instead each tab
   writes the ids it REALLY removed to the gone list "sr_accq_gone" (axGoneAdd): a line the server accepted, a line dropped
   after its refusals (its "dropped" record is already in the queue), or a line / "dropped" record removed by the cap (its
   "full" record made or the loss counted). Other tabs remove only those ids (axGoneApply). Safety direction: every race
   now ends at worst in a line sent TWICE (harmless: accPut reads first, createCheck finds it and says "ok"), never in a
   lost line. A missed or late gone entry only means a second send.
   Gone list: [{id, m:mode, t:time}], merged with the stored list before each write (union by id, so tabs never overwrite
   each other's entries), entries older than 24 h dropped, at most AX_GONE_KEEP (newest kept). Best effort: if it cannot be
   stored, the other tab keeps the line and sends it again. An id is removed only from entries of the same mode.
   The line being sent here (AX_SENDING) is not removed at once: it waits in AX_GONE_WAIT and is removed when its send
   ends (sent: as usual; failed: the other tab already sent it or made its record).
   Another tab stored its queue: its new lines are merged in, from the event's own value (a fresh read could already hold
   this tab's newer copy without them — review round 3, W2), except ids in the gone list (read again first) or AX_GONE.
   Stored again only when something was added or changed.
   Known limit (review W3, very rare, left as is): if the other tab's cap removed (and counted) a "dropped" record while this
   tab was sending it, it is kept here; if that send fails it is removed when the send ends (counted once).
   Same id in both tabs (round 8, review W2): when the other tab has tried a record (tr) and this tab has not, this tab takes
   the mark and, for that record, the other tab's lostNotes, so this tab never changes the number it may have arrived with. */
const AX_GONE_KEY = "sr_accq_gone", AX_GONE_MS = 24*3600000, AX_GONE_KEEP = 2000;
const AX_GONE_WAIT = new Set(); /* gone ids that were being sent here when the gone entry came */
/* Round 10 (review round 9 W1/W2): ids removed here wait in AX_GONE_PEND and are written to the gone list by axQSave, in ONE
   write, only AFTER the queue without them was stored. If the queue cannot be stored (storage full), they wait for the next
   save that works: the stored queue still holds the line, so a reload or another tab keeps it (sent again at worst) and never
   drops a line whose "dropped"/"full" record lives only in this tab's memory. Every removal below ends in an axQSave.
   The same ids also ride inside that queue write ({gone:[{id, m}]} at the end of the array), so the other tab applies them
   BEFORE it merges and caps that value (else it would cap and count the same "dropped" record again, A35): one setItem, so
   either both are stored or neither. */
const AX_GONE_PEND = [];
const axGoneOk = g=> !!g && typeof g.id==="string" && SAFE_ID.test(g.id) && /^ax_/.test(g.id) && typeof g.m==="string" && Number.isFinite(g.t);
function axGoneParse(v){ try{ const a = JSON.parse(v||"[]"); return Array.isArray(a) ? a.filter(axGoneOk) : []; }catch(e){ return []; } }
const axGoneStored = ()=> axGoneParse(lsGet(AX_GONE_KEY));
const axGoneIdOk = g=> !!g && typeof g.id==="string" && SAFE_ID.test(g.id) && /^ax_/.test(g.id) && typeof g.m==="string";
/* list = [{id, m}] really removed from this tab's queue. Read, merge, trim, store (best effort). */
function axGoneAdd(list){
  if (!list.length) return;
  try{
    const t = Date.now(), all = new Map(axGoneStored().map(g=>[g.id, g]));
    list.forEach(x=>all.set(x.id, {id:x.id, m:x.m, t}));
    const out = [...all.values()].filter(g=> t-g.t < AX_GONE_MS && g.t-t < 3600000).sort((a, b)=> b.t-a.t).slice(0, AX_GONE_KEEP);
    localStorage.setItem(AX_GONE_KEY, JSON.stringify(out));
  }catch(e){ /* best effort: the other tab sends the line once more */ }
}
/* Removes the listed ids from this tab's queue (same array: axFlush holds it). true = something was removed. */
function axGoneApply(list){
  if (AX_Q===null || !list.length) return false;
  const g = new Map(list.map(x=>[x.id, x.m])); let n = 0;
  g.forEach((m, id)=>{ if (id===AX_SENDING) AX_GONE_WAIT.add(id); else AX_GONE.add(id); });
  for (let k = AX_Q.length-1; k>=0; k--){ const e = AX_Q[k]; if (e.id!==AX_SENDING && g.has(e.id) && g.get(e.id)===e.m){ AX_Q.splice(k, 1); n++; } }
  return n > 0;
}
window.addEventListener("storage", ev=>{
  if (ev.key===AX_LOST_KEY && AX_BOOTED){ /* the other tab's latest count (best effort, see AX_LOST) */
    AX_LOST = axLostParse(ev.newValue);
    if (AX_Q!==null && axLostAttach(AX_Q, mode)) axQSave();
    return;
  }
  if (ev.key===AX_GONE_KEY){ if (AX_Q!==null && AX_BOOTED) axGoneApply(axGoneParse(ev.newValue)); return; }
  if (ev.key!==AX_Q_KEY || AX_Q===null || !AX_BOOTED) return;
  let a = [];
  try{ a = JSON.parse(ev.newValue||"[]"); }catch(e){ a = []; }
  if (!Array.isArray(a)) return;
  axGoneApply(axGoneStored());
  const cg = a.find(x=> x && Array.isArray(x.gone)); if (cg) axGoneApply(cg.gone.filter(axGoneIdOk)); /* removed in that same write (round 10) */
  const mine = new Map(AX_Q.map(e=>[e.id, e])); let added = 0, synced = 0;
  /* Live: lines of another mode (a tab that fell back to the example data) are not taken (never sent here, round 4). */
  a.filter(axQOk).forEach(e=>{
    const x = mine.get(e.id);
    if (x){ /* the other tab tried it: take the mark and the number it was tried with (review W2) */
      if (e.tr && !x.tr && x.rec){ x.tr = 1; if (Number.isFinite(e.rec.lostNotes) && e.rec.lostNotes > 0) x.rec.lostNotes = e.rec.lostNotes; else delete x.rec.lostNotes; synced++; }
      return;
    }
    if (!AX_GONE.has(e.id) && !AX_GONE_WAIT.has(e.id) && !(mode==="live" && e.m!==mode)){ AX_Q.push(e); mine.set(e.id, e); added++; axStampSeen(e); }
  });
  if (added || synced){ axCap(AX_Q); axQSave(); }
});
/* The queue is full (owner decision, round 3): at most AX_Q_MAX log lines; past that the line made FIRST (creation time, not
   queue order: failed lines move to the end) goes, and a "dropped" record (why "full") takes note of it. At most AX_DROP_MAX
   "dropped" records wait; past that the first-made one goes with no new record (no loops), but never without a trace
   (owner decision, round 6: "counter + warning"): it is counted in AX_LOST (below). Each step removes one line, so this
   always ends. */
const AX_DROP_MAX = 50;
/* AX_LOST = {mode: number of "dropped" records the cap removed on this phone and not yet reported to the server}. In memory
   (the truth while the page is open) and stored, best effort, in localStorage "sr_accq_lost" (mode-separated like the queue).
   Two tabs: the other tab's count replaces this one on the "storage" event (last write wins, not a sum), so the count across
   tabs is best effort: two tabs that lose a record at nearly the same moment can count 1 instead of 2, and two tabs that
   both send the same carrier can lower it twice (never below 0).
   lostNotes on the server means "this many MORE were lost" (owner decision, round 7): each record carries only its own
   share, so the rows on the server add up to the true total. A record already tried keeps what it was sent with (it may
   have arrived with it); its share is "held". The newest "dropped" record of that mode never tried yet and not being sent
   gets rec.lostNotes = the count minus what the tried records still in the queue hold (axLostAttach); the other untried
   records lose theirs, so only one carries it; when nothing is left (0 or less), no untried record carries it. When a
   record carrying lostNotes is accepted, the count goes DOWN by the number it carried; never below 0. axLostAttach runs
   after each cap step, after an accepted carrier, and when another tab's count arrives, so a waiting record never holds an
   old number.
   Known limit (review S2): a tried carrier that the cap removes before it is confirmed may have arrived already; its share
   goes back to the next free record (plus 1 for the removed record itself), so that share can be counted twice on the
   server. This cannot be avoided without reading the server first. */
const AX_LOST_KEY = "sr_accq_lost";
let AX_LOST = {};
const axLostN = (o, m)=> o && Number.isFinite(o[m]) && o[m] > 0 ? Math.floor(o[m]) : 0;
function axLostParse(v){ try{ const o = JSON.parse(v||"{}"); return o && typeof o==="object" && !Array.isArray(o) ? o : {}; }catch(e){ return {}; } }
const axLostStored = ()=> axLostParse(lsGet(AX_LOST_KEY));
function axLostSave(){ try{ localStorage.setItem(AX_LOST_KEY, JSON.stringify(AX_LOST)); }catch(e){ /* kept in memory (the queue save already warns) */ } }
function axLostAdd(m, d){ AX_LOST[m] = Math.max(0, axLostN(AX_LOST, m)+d); if (!AX_LOST[m]) delete AX_LOST[m]; axLostSave(); }
/* true = a record's lostNotes changed (the queue should be stored again). */
function axLostAttach(q, m){
  const drop = e=> e.m===m && e.rec && e.rec.kind==="dropped";
  const free = q.filter(e=> drop(e) && !e.tr && e.id!==AX_SENDING);
  const held = q.filter(e=> drop(e) && !free.includes(e) && Number.isFinite(e.rec.lostNotes) && e.rec.lostNotes > 0)
    .reduce((s, e)=> s + e.rec.lostNotes, 0);
  const n = axLostN(AX_LOST, m) - held;
  let changed = false;
  const clear = e=>{ if ("lostNotes" in e.rec){ delete e.rec.lostNotes; changed = true; } };
  if (n <= 0){ free.forEach(clear); return changed; } /* the tried records already carry the whole count */
  if (!free.length) return false; /* no free record now: the count waits for the next "dropped" record */
  const x = free.reduce((a, b)=> axMade(b) >= axMade(a) ? b : a);
  free.forEach(e=>{ if (e!==x) clear(e); });
  if (x.rec.lostNotes!==n){ x.rec.lostNotes = n; changed = true; }
  return changed;
}
const axMade = e=> Number.isFinite(e.c) ? e.c : (Date.parse(e.rec && e.rec.at) || 0);
/* c = when the entry was made, never going back on this page (round 4): if the phone clock is moved back, a new line still
   counts as made after every line already in the queue, so the cap never takes the new line for the first-made one. */
let AX_LAST_C = 0, AX_CAP_WARNED = false;
const axStamp = ()=> (AX_LAST_C = Math.max(Date.now(), AX_LAST_C+1));
const axStampSeen = e=>{ const c = axMade(e); if (c > AX_LAST_C) AX_LAST_C = c; };
let AX_SENDING = null; /* the id axFlush is sending now: the cap never picks it (no "full" record for a line that may arrive) */
function axCap(q){
  for (;;){
    const isDrop = e=> e.rec && e.rec.kind==="dropped", lines = q.filter(e=>!isDrop(e)), drops = q.filter(isDrop);
    const all = lines.length > AX_Q_MAX ? lines : drops.length > AX_DROP_MAX ? drops : null;
    if (!all){ Object.keys(AX_LOST).forEach(m=>axLostAttach(q, m)); return; }
    const list = all.filter(e=>e.id!==AX_SENDING).length ? all.filter(e=>e.id!==AX_SENDING) : all;
    const x = list.reduce((a, b)=> axMade(b) < axMade(a) ? b : a);
    q.splice(q.indexOf(x), 1); AX_GONE.add(x.id); AX_GONE_PEND.push({id:x.id, m:x.m}); /* written by the caller's axQSave (round 10) */
    if (!AX_CAP_WARNED){ AX_CAP_WARNED = true; console.warn("access log queue full: the first-made lines are dropped (shown once)", x.id); }
    if (!isDrop(x)){ const d = axDropEntry(x, "full"); if (d && !q.some(e=>e.id===d.id)){ q.push(d); AX_DONE.add(d.id); } }
    else axLostAdd(x.m, 1); /* a "dropped" record lost at the cap: counted (round 6) */
    Object.keys(AX_LOST).forEach(m=>axLostAttach(q, m));
  }
}
/* true = the line is in the queue (in memory). c = the time it was made (for the cap). */
function axQAdd(id, rec){
  const q = axQ();
  if (!q.some(e=>e.id===id)) q.push({id, rec, m:mode, c:axStamp()});
  axCap(q);
  axQSave();
  return q.some(e=>e.id===id);
}
function axQDel(id){ const x = axQ().find(e=>e.id===id); AX_GONE.add(id); AX_Q = axQ().filter(e=>e.id!==id); if (x) AX_GONE_PEND.push({id, m:x.m}); axQSave(); }
/* Every id carries the writer's own user id (review round 2, finding 3: the server's get rule checks it).
   axRnd8: exactly 8 characters a-z / 0-9 (the server checks this part of export ids; uid() can give fewer). */
function axRnd8(){
  const A = "abcdefghijklmnopqrstuvwxyz0123456789"; let s = "";
  try{ crypto.getRandomValues(new Uint8Array(8)).forEach(b=>{ s += A[b%36]; }); }catch(e){ s = ""; }
  while (s.length < 8) s += A[Math.floor(Math.random()*36)];
  return s;
}
function axLog(kind, o, once){
  try{
    if (!axOn()) return false;
    const u = me(), target = o.customerId && kind==="customer" ? o.customerId : o.jobId;
    const id = once ? `ax_${axDay().replace(/-/g,"")}_${u.id}_${kind}_${target}` : `ax_exp_${u.id}_${axRnd8()}`;
    if (!SAFE_ID.test(id) || AX_DONE.has(id)) return false;
    if (!axQAdd(id, axRec(kind, o))) return false;
    AX_DONE.add(id); /* only once the line is in the queue (W3) */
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
/* A CSV export (every time): what = "archive" | "audit" | "access" | "expenses", n = number of rows (header not counted).
   Callers log only after a successful download: Promise.resolve(downloadFile(…)).then(ok=>…), so a downloadFile that gives
   back no promise (replaced in a test, or a future sync version) never throws "reading 'then'" (CI r39e). */
function axExport(what, n){ axLog("export", {what, n}, false); }
/* The kind of a failure:
   - "hard" = refused for good (a real database code: permission-denied, invalid-argument …): counted, dropped after 5.
   - "net" = a KNOWN temporary reason: no answer / no signal / a copy from the cache / a temporary database code
     (writeFailKind "network"), an expired sign-in (writeFailKind "auth": works again after signing in), or a temporary
     server answer named in the message (the ones 02-data-layer.js hardRefused calls temporary). A 5xx / 429 number must
     follow an HTTP word ("HTTP 503", "HTTP/2 502", "HTTP Error 503", "status: 502", "statusCode: 503", "status code 503",
     {"status":503}) or a code field ("code=429", "code: 500", {"code":503}); or a temporary phrase ("Too Many Requests",
     "Service (Temporarily) Unavailable", "currently unavailable", "Bad Gateway", "Internal Server Error", "Gateway Timeout",
     "Quota exceeded"); or a code word (UNAVAILABLE, RESOURCE_EXHAUSTED, DEADLINE_EXCEEDED in capitals, or resource
     exhausted / deadline exceeded with "-", "_" or a space). Any other number (line 512, <= 500, an id with 503 in it,
     "exit code 500", "zip code 512") or a plain "unavailable" is NOT temporary (rounds 5-6). A bare number with no such word
     ("Server responded with 503") is not recognized either. Never counted, never dropped.
   - "other" = refused with NO recognizable reason: treated like "hard" (owner decision, round 3: tried every 30 s, counted,
     dropped after 5 with the record). The database code "unknown" is "other" too, but only when nothing else names a
     temporary reason: the phone is online, it is not a time-out or an unsure read, and the message is not a temporary or
     network one (round 6; only for the access log: writeFailKind itself still calls "unknown" "network" for the app). */
const AX_TEMP_RX = /\b(?:HTTP(?:\/[\d.]+)?(?: error)?|status(?: ?code)?)["' :=]*(?:5\d\d|429)\b|\bcode["']?\s*[:=]\s*["']?(?:5\d\d|429)\b|too many requests|service (?:temporarily )?unavailable|currently unavailable|bad gateway|internal server error|gateway time-?out|quota exceeded|\bresource[-_ ]exhausted\b|\bdeadline[-_ ]exceeded\b/i;
const AX_TEMP_CODE_RX = /\b(?:UNAVAILABLE|RESOURCE_EXHAUSTED|DEADLINE_EXCEEDED)\b/; /* capitals only: code words, not the English word */
function axFailKind(e){
  const k = writeFailKind(e);
  if (hardRefused(k, e)) return "hard";
  const m = String(e?.message||e||""), temp = AX_TEMP_RX.test(m) || AX_TEMP_CODE_RX.test(m);
  if (fsCode(e)==="unknown" && !isOffline() && !e?.srTimeout && !e?.srUnsure && !temp && !NET_RX.test(m)) return "other";
  if (k==="network" || k==="auth") return "net";
  return temp ? "net" : "other";
}
/* Silent create-only write: read first (an earlier try may have arrived), then set. No toast; LAST_WRITE, NET and the network
   chip are not changed. "ok", or the failure kind ("hard" / "net" / "other"); the line stays queued. */
async function accPut(id, rec){
  const path = AX_COL+"/"+id;
  const chk = await createCheck(path);
  if (chk.state==="yes") return "ok";
  if (chk.state!=="no") return axFailKind(chk.error);
  try{ await writeLimit(db.doc(path).set(rec)); return "ok"; }
  catch(e){ console.error("access log write failed", path, e); return axFailKind(e); }
}
/* Owner decision (after the review; round 3: also a line refused with no known reason): a refused line is dropped after 5 refusals, and a small "dropped"
   record (ids only: the dropped line's id, its kind, byId, day, time) is queued so the owner knows a line was lost.
   A "dropped" record is never dropped for refusals (owner decision, round 5): it is not counted and keeps being tried every
   30 s until it arrives; it never makes another "dropped" record (no loops). Only the cap (AX_DROP_MAX) can remove one, and
   then it is counted (AX_LOST) and the count is sent as lostNotes (a number) on a waiting record (owner decision, round 6). */
/* The queue entry of the "dropped" record for line e (why: "refused" | "full"), or null (e is itself a "dropped" record,
   or the record is already made). */
function axDropEntry(e, why){
  if (!e.rec || e.rec.kind==="dropped") return null;
  const r = e.rec, by = typeof r.byId==="string" ? r.byId : "x";
  const id = `ax_drop_${by}_${e.id.slice(3)}`;
  if (!SAFE_ID.test(id) || AX_DONE.has(id)) return null;
  const rec = {at:now(), day:axDay(), byId:typeof r.byId==="string" ? r.byId : null, by:null, role:null, kind:"dropped", view:null,
    customerId:null, jobId:null, projectId:null, teamId:null, what:AX_KINDS[r.kind] ? r.kind : null, n:null,
    lineId:e.id, lineAt:typeof r.at==="string" ? r.at : null, lineDay:typeof r.day==="string" ? r.day : null, why, v:1};
  return {id, rec, m:e.m, c:axStamp()};
}
function axDrop(e){
  console.warn(`access log line dropped after ${AX_HARD_MAX} refusals`, e.id);
  const d = axDropEntry(e, "refused");
  AX_GONE.add(e.id); AX_Q = axQ().filter(x=>x.id!==e.id);
  if (d){ AX_Q.push(d); AX_DONE.add(d.id); axCap(AX_Q); }
  AX_GONE_PEND.push({id:e.id, m:e.m}); /* written by axQSave below, once the queue with its "dropped" record is stored (round 10) */
  axQSave();
}
/* Sends the queue one line at a time. force: also before the retry wait is over (a new entry, back online, person switch).
   - A refused line ("hard", or "other" = refused with no known reason: owner decision, round 3) waits AX_RETRY_MS before its
     next try (e.nt), also in a forced pass: so at most one refusal is counted per line per 30 s and 5 refusals take at
     least 2 minutes (review round 2, finding 1). A forced pass still sends new lines (and lines that only got no answer) at
     once. A next-try time more than 60 s ahead (the phone clock was moved back) counts as due.
   - A failed line (any kind) goes to the END of the queue: the lines behind it are tried next, now and in the next pass, so
     no line is starved by others that keep failing (review W2; round 2, finding 2).
   - The pass stops early only when the phone goes offline, or when AX_WAIT_MAX lines in a row got no answer ("net": the
     rest would wait the same). A refusal does not stop it. */
/* A3 hook (SR24): may this queued line be sent now? Always here; the server build sends only the signed-in person's own
   lines (the others stay queued on this phone until that person signs in again). */
function axLineMine(x){ return true; }
async function axFlush(force){
  if (!AX_BOOTED || AX_RUN || !db || mode==="loading" || isOffline()) return;
  if (!force && Date.now() < AX_NEXT) return;
  AX_RUN = true;
  try{
    const tried = new Set();
    let failed = false, waits = 0;
    for (let i = 0; i < AX_Q_MAX*2; i++){
      if (isOffline()){ failed = true; break; }
      const t0 = Date.now(), due = x=> !(x.nt > t0) || x.nt > t0+2*AX_RETRY_MS;
      const e = axQ().find(x=>x.m===mode && axLineMine(x) && !tried.has(x.id) && due(x)); if (!e) break;
      tried.add(e.id);
      if (!e.tr){ /* tried once: its lostNotes is never changed again (it may have arrived with it) */
        e.tr = 1; axQSave(); /* stored before the send, so it survives a page closed during the send (round 8 S1; round 8 C3: only when new) */
      }
      AX_SENDING = e.id;
      const r = await accPut(e.id, e.rec).finally(()=>{ AX_SENDING = null; });
      const late = AX_GONE_WAIT.delete(e.id); /* another tab removed it during the send (round 9) */
      if (r==="ok"){
        const n = e.rec && e.rec.lostNotes; axQDel(e.id);
        if (Number.isFinite(n) && n > 0){ axLostAdd(e.m, -n); if (axLostAttach(axQ(), e.m)) axQSave(); } /* no old number waits (round 7) */
        waits = 0; continue;
      }
      if (late){ AX_GONE.add(e.id); AX_Q = axQ().filter(x=>x!==e); axQSave(); continue; } /* sent or recorded by that tab */
      failed = true;
      if (r==="hard" || r==="other"){
        e.nt = Date.now()+AX_RETRY_MS; /* the next counted try: not before 30 s */
        if (e.rec && e.rec.kind==="dropped" && !Number.isFinite(e.r0)) e.r0 = Date.now(); /* first refusal (device warning) */
        if (!(e.rec && e.rec.kind==="dropped")){ /* a "dropped" record is never counted or dropped (owner, round 5) */
          e.t = (Number.isFinite(e.t) ? e.t : 0)+1;
          console.warn(`access log line refused by the server (${e.t} of ${AX_HARD_MAX})`, e.id);
          if (e.t >= AX_HARD_MAX){ axDrop(e); waits = 0; continue; }
        }
      }
      /* To the end of the queue (still in memory: AX_Q is the same array unless a line was deleted meanwhile). */
      const q = axQ(), k = q.indexOf(e); if (k>=0){ q.splice(k, 1); q.push(e); }
      axQSave();
      if (r==="net"){ if (++waits >= AX_WAIT_MAX) break; } else waits = 0;
    }
    AX_NEXT = failed ? Date.now()+AX_RETRY_MS : 0;
    axOwnerWarn();
  }catch(e){ console.error("access log flush", e); }
  finally{ AX_RUN = false; }
}
window.addEventListener("online", ()=>axFlush(true));
/* "Reset to example data" (preview): the example database is new, so the preview entries and the done list go. */
function axReset(){
  AX_DONE.clear(); AX_ROWS = null; AX_VIEW = null; AX_FULL = false;
  const q = axQ(); q.forEach(e=>{ if (e.m==="preview") AX_GONE.add(e.id); });
  AX_Q = q.filter(e=>e.m!=="preview"); axQSave();
  if (AX_LOST.preview){ delete AX_LOST.preview; axLostSave(); }
}
/* Workers are told once: a one-time notice per person (this device), for every role that is logged (all except Solo).
   Owner decision: an information notice for 9 seconds, with a close button; it never removes other notices (errors).
   AX_NOTED: also when storage fails, it is shown once per person on this page, not on every render (W3). */
const AX_NOTED = new Set();
const axNoteKey = ()=> "sr_axnote_"+mode+"_"+(S.userId||"x");
function axNotice(){
  if (!S.userId || !me() || S.role==="solo") return;
  const k = axNoteKey(); if (AX_NOTED.has(k) || lsGet(k)) return;
  AX_NOTED.add(k); lsSet(k, "1");
  toast(AX_NOTE, "info", 9000);
}
/* Device warning (owner decisions, rounds 6 and 7): access-log notes from this device are lost (AX_LOST) or "dropped"
   records have been refused for AX_STUCK_MS or more. Every signed-in person sees it on the device where it happened (round
   7): the owner gets the details (axOwnerWarnText); everyone else gets a short text that asks them to tell the owner
   (AX_WARN_OTHER). A Solo user works alone and is their own owner, so they get the details too (round 8). A non-blocking
   information notice, once per person per page load (AX_WARNED: user ids already warned, round 8), so an owner who signs in
   after a technician on the same page load still sees it. The owner's Access log screen shows the owner text as a callout
   while it is true. Current mode only.
   The cause is named: refused records -> the server rules; only lost notes -> the connection (round 7, review S3). */
const AX_STUCK_MS = 10*60000;
const AX_WARN_OTHER = "Some access-log notes could not reach the server from this device. Please tell the owner.";
const AX_WARNED = new Set();
function axOwnerWarnText(){
  if (!AX_BOOTED || AX_Q===null) return "";
  const lost = axLostN(AX_LOST, mode), t0 = Date.now();
  const stuck = axQ().filter(e=> e.m===mode && e.rec && e.rec.kind==="dropped" && Number.isFinite(e.r0) && t0-e.r0 >= AX_STUCK_MS).length;
  if (!lost && !stuck) return "";
  const why = [lost ? `${lost} lost` : "", stuck ? `${stuck} refused for more than 10 minutes` : ""].filter(Boolean).join(", ");
  return `Some access-log notes could not reach the server from this device (${why}). ${stuck ? "The server refused them — check the server rules." : "Check the connection."}`;
}
function axOwnerWarn(){
  if (!S.userId || !me() || AX_WARNED.has(S.userId)) return;
  const t = axOwnerWarnText(); if (!t) return;
  AX_WARNED.add(S.userId);
  toast(S.role==="owner" || S.role==="solo" ? t : AX_WARN_OTHER, "info", 15000);
}
/* After every render: the watermark, the one-time notice, the device warning, and the queue (only when its retry wait is over). */
function afterRender(){
  try{ renderWm(); }catch(e){ console.error("watermark", e); }
  setTimeout(()=>{ try{ axNotice(); }catch(e){ console.error(e); } try{ axOwnerWarn(); }catch(e){ console.error(e); } axFlush(false); }, 0);
}

/* The Access log screen: owner only (navFor). Loaded when the screen is opened (not in loadAll, not in S). */
let AX_ROWS = null, AX_VIEW = null, AX_ERR = false, AX_FULL = false; /* AX_FULL: the read hit the 1000-line limit */
const AX_LIMIT = 1000;
const AX_KINDS = {customer:"Customer page", job:"Job page", export:"CSV export", dropped:"Line refused and dropped"};
const AX_WHAT = {archive:"Archive CSV", audit:"Audit log CSV", access:"Access log CSV", expenses:"Expenses CSV"};
async function axLoad(view){
  if (S.role!=="owner" || !me()) return;
  try{ const snap = await db.collection(AX_COL).orderBy("at","desc").limit(AX_LIMIT).get();
    AX_FULL = snap.docs.length >= AX_LIMIT;
    AX_ROWS = snap.docs.filter(d=>SAFE_ID.test(String(d.id))).map(d=>Object.assign({id:d.id}, d.data())); AX_ERR = false; }
  catch(e){ console.error("access log read failed", e); AX_ROWS = []; AX_ERR = true; AX_FULL = false; }
  if (S.view===view && S.view.tab==="access" && !S.view.jobId) render();
}
/* "Who opened this customer" (owner, customer page): the screen pre-filtered to this customer.
   go("access") (the menu) starts with no filter (02-navigation.js go), so the filter is set after it. */
function openAccessFor(customerId){ go("access"); S.ui.axF = {person:"", customer:customerId, kind:"", from:"", to:""}; render(); }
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
  const axW = axOwnerWarnText();
  if (axW) $("#f", wrap).appendChild(el(`<div class="callout warn" id="axLost" style="margin-bottom:10px">${icon("alert","sm")}<div>${esc(axW)}</div></div>`));
  if (AX_ERR) $("#f", wrap).appendChild(el(`<div class="callout bad" style="margin-bottom:10px">${icon("alert","sm")}<div>Couldn't load the access log. Check the connection and open this screen again.</div></div>`));
  const whatOf = r=>{
    if (r.kind==="dropped") return `${r.why==="full" ? "Queue on the phone full, dropped" : "Refused by the server and dropped"}: ${AX_KINDS[r.what]||"a line"}${r.lineDay ? " from "+r.lineDay : ""}${Number.isInteger(r.lostNotes) && r.lostNotes >= 1 ? ` · ${r.lostNotes} more such note(s) were lost on the phone (too many waiting)` : ""}`;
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
    $("#cnt", wrap).textContent = `${list.length} line(s)` + (AX_FULL ? " · Showing the newest 1000 records." : "");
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
