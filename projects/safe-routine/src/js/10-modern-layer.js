/* ===================== MODERN LAYER =====================
   Live activity bar, screen transitions, depth tilt, sounds, Undo toast, success burst, offline indicator,
   new-message chime and live sync between phones. Motion is off when the device asks for reduced motion. */
const REDUCED = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
/* ---------- screen transitions (cross-fade) ---------- */
/* The navigation itself (S.view, closing forms) runs right away, so a box opened just after it is not closed by it later.
   Only the drawing (render / scroll to top) waits for the screen animation. */
function withTransition(fn){
  return function(...a){
    if (REDUCED || !document.startViewTransition) return fn.apply(this, a);
    const paint = ()=>{ if (RENDER_WANTED){ RENDER_WANTED = false; render(); } if (SCROLL_WANTED){ SCROLL_WANTED = false; scrollMainTop(); } };
    let ok = false; RENDER_HELD++;
    try{ const r = fn.apply(this, a); ok = true; return r; }
    finally{
      RENDER_HELD--;
      /* Paint even when fn threw, so the screen is never left undrawn (no animation then). */
      if (RENDER_WANTED || SCROLL_WANTED){
        if (!ok) paint();
        else try{ const vt = document.startViewTransition(paint); [vt.ready, vt.finished, vt.updateCallbackDone].forEach(pr=>pr && pr.catch(()=>{})); }catch(e){ paint(); }
      }
    }
  };
}
["go","openJob","openEquipment","openCustomer","goBack"].forEach(n=>{ if (typeof window[n]==="function") window[n] = withTransition(window[n]); });
/* ---------- sound: soft, distinct tones (only after a tap; can be turned off in More) ---------- */
let audioCtx = null;
/* Round 2b W5: audio is allowed after a tap OR a key; the safety alert's own context is resumed too, then one due ring plays. */
const audioGesture = ()=>{ try{ if (!audioCtx){ const C = window.AudioContext||window.webkitAudioContext; if (C) audioCtx = new C(); }
    [audioCtx, SAFETY_AC].forEach(ac=>{ if (ac && ac.state!=="running" && typeof ac.resume==="function"){ const pr = ac.resume(); if (pr && pr.then) pr.then(()=>alertGesture(), ()=>{}); } });
    if (audioCtx && audioCtx.state==="running") alertGesture(); }catch(e){} };
/* Round 2c: iPhone Safari only unlocks audio on some events (touchend / click), so those are listened to as well. */
["pointerdown","keydown","touchend","click"].forEach(t=> document.addEventListener(t, audioGesture, {capture:true}));
const TONES = {
  message:[[659.25,0,.35],[987.77,.11,.5]],
  success:[[523.25,0,.3],[659.25,.09,.3],[783.99,.18,.55]],
  alert:[[440,0,.25],[440,.22,.25],[349.23,.44,.5]],
  tap:[[1760,0,.05]],
};
function playChime(kind){
  try{
    if (!audioCtx || lsGet("sr_sound")==="off") return;
    const t0 = audioCtx.currentTime, out = audioCtx.createGain(); out.gain.value = kind==="tap"?0.08:0.22; out.connect(audioCtx.destination);
    (TONES[kind]||TONES.message).forEach(([f,d,len])=>{
      const o = audioCtx.createOscillator(), o2 = audioCtx.createOscillator(), g = audioCtx.createGain(), g2 = audioCtx.createGain();
      o.type = "sine"; o2.type = "triangle"; o.frequency.value = f; o2.frequency.value = f*2; g2.gain.value = 0.18;
      g.gain.setValueAtTime(0.0001, t0+d); g.gain.exponentialRampToValueAtTime(1, t0+d+0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0+d+len);
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(out);
      o.start(t0+d); o2.start(t0+d); o.stop(t0+d+len+0.05); o2.stop(t0+d+len+0.05);
    });
    const vib = {message:[18,70,18], success:[10,40,10,40,30], alert:[60,80,60], tap:[8]}[kind];
    if (navigator.vibrate && vib) navigator.vibrate(vib);
  }catch(e){}
}
/* ---------- toast with an action button (Undo) and a 6 s progress bar ---------- */
function toastAction(msg, label, fn){
  const t = el(`<div class="toast">${icon("check","sm")}<span style="flex:1">${esc(msg)}</span><button type="button" class="toastbtn" data-online>${esc(label)}</button><i class="toastbar"></i></div>`);
  const box = $("#toasts"); t._at = ++TOAST_N; box.insertBefore(t, $(".toast.bad", box));
  const kill = setTimeout(()=>t.remove(), 6000);
  const b = $(".toastbtn", t);
  b.addEventListener("click", withBusy(b, async ()=>{ clearTimeout(kill); t.remove(); await fn(); }));
  /* Never the info notice (it stays its full time) and never an error. */
  while (box.children.length > MAX_KEEP){ const x = [...box.children].find(y=>y!==t && !y.classList.contains("bad") && !isInfoToast(y)); if (!x) break; x.remove(); }
  return t;
}
/* ---------- success burst ---------- */
function celebrate(){
  if (REDUCED) return;
  const c = el(`<div class="burst" aria-hidden="true"><div class="burstcheck">${icon("check")}</div></div>`);
  for (let i=0;i<18;i++){ const p = document.createElement("i"); const a = (i/18)*Math.PI*2; p.style.setProperty("--x", Math.cos(a)*(90+Math.random()*60)+"px"); p.style.setProperty("--y", Math.sin(a)*(90+Math.random()*60)+"px"); p.style.background = ["#2f9bff","#e8402f","#ff8a1f","#3ccf8a"][i%4]; c.appendChild(p); }
  document.body.appendChild(c); setTimeout(()=>c.remove(), 1300);
}
/* ---------- depth tilt on cards (mouse / trackpad only) ---------- */
if (!REDUCED && window.matchMedia && matchMedia("(hover:hover) and (pointer:fine)").matches){
  document.addEventListener("pointermove", e=>{
    const c = e.target.closest && e.target.closest(".jobcard,.kpi,.hero,.kbcard");
    document.querySelectorAll(".tilting").forEach(x=>{ if (x!==c){ x.classList.remove("tilting"); x.style.transform=""; } });
    if (!c) return;
    const r = c.getBoundingClientRect(), x = (e.clientX-r.left)/r.width-.5, y = (e.clientY-r.top)/r.height-.5;
    const k = c.classList.contains("hero") ? 2 : 5;
    c.classList.add("tilting");
    c.style.transform = `perspective(900px) rotateX(${(-y*k).toFixed(2)}deg) rotateY(${(x*k).toFixed(2)}deg) translateY(-2px)`;
    c.style.setProperty("--mx", ((x+.5)*100).toFixed(1)+"%"); c.style.setProperty("--my", ((y+.5)*100).toFixed(1)+"%");
  }, {passive:true});
}
/* ---------- Live activity bar: the field person's active job + running time, on every other screen ---------- */
function activeJob(){
  if (!isField() || !me()) return null;
  return visibleJobs().find(j=>["en_route","arrived","working"].includes(j.status) && !isPaused(j) && !ocxPending(j)) || null; /* R39f W5 */
}
function jobStartedAt(j){
  const ev = sub(j.id).events.filter(e=>e.type==="status" && e.status===j.status).slice(-1)[0];
  /* Pause build: after a Resume the timer counts from the Resume (not from the status step before the pause). */
  const r = j.lastPause && typeof j.lastPause==="object" ? j.lastPause.resumedAt : null;
  if (r && Number.isFinite(ts(r)) && (!ev || !(ts(ev.at) > ts(r)))) return r;
  return ev ? ev.at : null;
}
function fmtElapsed(ms){ const s = Math.max(0, Math.floor(ms/1000)), h = Math.floor(s/3600), m = Math.floor(s%3600/60), x = s%60; return (h?h+":"+String(m).padStart(2,"0"):m)+":"+String(x).padStart(2,"0"); }
function renderLive(){
  $("#live")?.remove();
  const j = activeJob(); if (!j || S.view.jobId===j.id || (!S.view.jobId && S.view.tab==="dashboard")) return;
  const bar = el(`<button type="button" id="live" class="live" aria-label="Open active job"><span class="pulse"></span><b>${esc(STATUS[j.status]?.label||j.status)}</b><span class="dim">${esc(custView(j).name||j.refNumber)}</span><span class="mono" id="liveT"></span>${icon("chev","sm")}</button>`);
  bar.addEventListener("click", ()=>openJob(j.id));
  $("#top").after(bar); tickLive();
}
function tickLive(){ const t = $("#liveT"), j = activeJob(); if (t && j){ const s = jobStartedAt(j); t.textContent = s && Number.isFinite(ts(s)) ? fmtElapsed(Date.now()-ts(s)) : ""; } }
setInterval(tickLive, 1000);
/* ---------- offline indicator ---------- */
/* Offline round 1: the old floating banner is replaced by the "Offline" chip in the top bar (drawTop → netChipHtml).
   Going offline / online redraws the chip, switches the online-only buttons and (online) starts a live sync at once. */
/* The buttons and the chip follow the browser at once; the toast (and the sync when back) waits ~2 s so a flapping signal
   doesn't show a row of "offline / back online" messages. */
let NET_TOAST_T = 0, NET_TOAST_LAST = isOffline(); /* the state at start-up: no "Back online" toast for a flap that ends where it began */
function netState(){
  try{ renderTop(); }catch(e){ console.error(e); }
  applyOnline();
  clearTimeout(NET_TOAST_T);
  NET_TOAST_T = setTimeout(()=>{
    const off = isOffline(); if (off===NET_TOAST_LAST) return; NET_TOAST_LAST = off;
    if (off) toast("You're offline. What you type in job forms is kept on this phone. Buttons that need the server are off until the signal is back.", "bad");
    else { toast("Back online."); syncLive(true); }
  }, 2000);
}
window.addEventListener("online", netState); window.addEventListener("offline", netState);
/* ---------- short vibration on important buttons (Android; iPhone web pages can't vibrate) ---------- */
document.addEventListener("click", e=>{
  const b = e.target.closest && e.target.closest(".btn.primary,.btn.go,.btn.lg,.btn.danger.solid");
  if (!b || b.disabled) return;
  try{ if (navigator.vibrate) navigator.vibrate(12); }catch(err){}
}, true);
/* ---------- new messages: chime + toast (shared storage only) ---------- */
let POLLING = false;
async function pollNotifications(){
  /* Offline round 1: no reads while the phone says it has no signal. */
  if (mode!=="live" || document.hidden || POLLING || !me() || isOffline()) return;
  POLLING = true;
  try{
    const before = new Set(S.notifications.map(n=>n.id));
    const ns = await db.collection("notifications").orderBy("at","desc").limit(100).get();
    const docs = ns.docs.filter(d=>SAFE_ID.test(String(d.id))).map(d=>Object.assign({id:d.id}, d.data()));
    /* Round 2b W1: the notices this page already has are refreshed from the same read (read marks, silences, solved…), and
       ones deleted on the server are dropped — so the tone, banner and bell stop when a notice is opened on another device. */
    const changed = noticeRefresh(docs, ns.docs.length, before);
    const pinCh = await noticePinRead(docs);
    /* Round 2c W3: "new" is worked out AFTER the pinned read (it may have added some), and the list is kept unique by id. */
    const known = new Set(S.notifications.map(n=>n.id));
    const fresh = docs.filter(n=>!known.has(n.id));
    openedRetry().catch(e=>console.error("read marks", e)); /* round 2c W1: read marks of notices opened with no signal */
    if (!fresh.length){ if (changed || pinCh) noticeRedraw(); return; }
    S.notifications = uniqById(fresh.concat(S.notifications)).sort((a,b)=>ts(b.at)-ts(a.at));
    noticePinNote();
    const mine = new Set(myNotifs().map(n=>n.id));
    const forMe = fresh.filter(n=>mine.has(n.id) && !isRead(n));
    noticeRedraw();
    /* D11: a safety notice has its own tone and vibration (safetyAlertTick, from renderTop above) — no second chime then. */
    if (forMe.length){ const m = String(forMe[0].message||""); if (!forMe.some(n=>noticeLevel(n))) playChime(/red tag|FAILED|INCONCLUSIVE|sent .* back|MAIN GAS/i.test(m) ? "alert" : "message"); toast(m); }
  }catch(e){ console.error("poll", e); }
  finally{ POLLING = false; }
}
function noticeRedraw(){ renderTop(); renderSide(); renderTabbar(); }
/* The first copy of each id (round 2c W3: never two rows for one notice). */
const uniqById = list=>{ const seen = new Set(); return list.filter(n=>{ if (!n || !n.id) return true; if (seen.has(n.id)) return false; seen.add(n.id); return true; }); };
/* W1: refresh the notices already on this page from a read of the newest `lim` (docs, server order). Fields from the server
   win; readBy / silencedBy are merged with this page's (a read just written here is never undone by an older read). A notice
   known before the read and missing from it is dropped when the read covers its time (fewer than `lim` came back, or it is
   newer than the oldest one returned). Pinned office notices (D9) older than the read are kept. true = something changed. */
function noticeRefresh(docs, nAll, before){
  const byId = new Map(docs.map(d=>[d.id, d])), full = nAll < 100;
  const oldest = docs.length ? Math.min(...docs.map(d=>ts(d.at)).filter(Number.isFinite)) : Infinity;
  let changed = false;
  S.notifications = S.notifications.filter(n=>{
    if (!n || !n.id) return true;
    const d = byId.get(n.id);
    if (d){
      const merged = Object.assign({}, d);
      ["readBy","silencedBy"].forEach(k=>{ const u = [...new Set(idList(n[k]).concat(idList(d[k])))]; if (u.length || Object.hasOwn(n, k)) merged[k] = u; });
      if (n.silencedAt && typeof n.silencedAt==="object") merged.silencedAt = Object.assign({}, n.silencedAt, d.silencedAt && typeof d.silencedAt==="object" ? d.silencedAt : {});
      delete merged.id;
      const cur = Object.assign({}, n); delete cur.id;
      if (canonJ(cur)!==canonJ(Object.assign({}, cur, merged))){ Object.assign(n, merged); changed = true; }
      return true;
    }
    if (!before.has(n.id)) return true;
    const t = ts(n.at);
    const covered = full || (Number.isFinite(t) && t > oldest);
    if (covered && !NOTE_PIN.has(n.id)){ changed = true; return false; }
    return true;
  });
  return changed;
}
/* D9 visibility (round 2b): an office notice about a missing safety line (pendwarn) that is not solved yet is PINNED on this
   device (its id kept in local storage — ids only) so it is not lost once 100 newer notices exist; pinned ones not in the
   newest 100 are read by id and unpinned when solved or deleted. Where the database can filter (collection().where), the
   pendwarn notices are also read with one query (limited), so a device that never saw them still gets them.
   Round 2c: only notices addressed to this person are pinned (myNotifs), per person; also an UNREAD IMMEDIATE notice
   addressed to them (unpinned once opened — also opened on this phone with no signal — or deleted). By-id reads run a few
   at a time; the where() results also update notices already held (a notice solved on another device is solved here and
   unpinned); a notice the poll's own read brought is never added twice (W3). Run after the first screen (not awaited by
   loadAll, W2), then the screen is redrawn. */
const NOTE_PIN_OLD_KEY = ()=> "sr_pinned_pendwarn_"+mode; /* round 2b (one list for the device): moved into the person's list */
const NOTE_PIN_KEY = ()=> "sr_pinned_"+mode+"_"+(S.userId||"x");
const NOTE_PIN = new Set(); let NOTE_PIN_FOR = "";
const notePinSave = ()=>{ if (NOTE_PIN_FOR) (NOTE_PIN.size ? lsSet(NOTE_PIN_FOR, JSON.stringify([...NOTE_PIN])) : lsRemove(NOTE_PIN_FOR)); };
function noticePinLoad(){
  const k = NOTE_PIN_KEY(); if (NOTE_PIN_FOR===k) return;
  NOTE_PIN_FOR = k; NOTE_PIN.clear();
  const rd = key=>{ try{ JSON.parse(lsGet(key)||"[]").forEach(id=>{ if (typeof id==="string" && SAFE_ID.test(id)) NOTE_PIN.add(id); }); }catch(e){} };
  rd(k);
  if (S.userId && lsGet(NOTE_PIN_OLD_KEY())!==null){ rd(NOTE_PIN_OLD_KEY()); lsRemove(NOTE_PIN_OLD_KEY()); notePinSave(); }
}
const notePinWant = n=> pendWarnOk(n) ? !n.resolvedAt : noticeLevel(n)==="immediate" && !isRead(n);
function noticePinNote(){
  if (!S.userId) return;
  noticePinLoad();
  const mine = new Set(myNotifs().map(n=>n.id));
  let ch = false;
  S.notifications.forEach(n=>{ if (!n || !n.id) return;
    const want = mine.has(n.id) && notePinWant(n);
    if (want && !NOTE_PIN.has(n.id)){ NOTE_PIN.add(n.id); ch = true; }
    else if (!want && NOTE_PIN.delete(n.id)) ch = true; });
  if (ch) notePinSave();
}
let NOTE_PIN_Q = 0; /* last filtered query (ms): at load, then at most every 5 minutes — the polls stay one read */
const NOTE_PIN_QLIM = 200;
let NOTE_PIN_LOAD = null, NOTE_LOAD_GEN = 0; /* the run started by loadAll / setUser (tests / callers may wait for it) */
/* Round 2d W2: started by loadAll AND when the person is set (setUser — also restoreUser at boot, which runs after loadAll,
   when S.userId was still empty and the first run stopped at once). A newer start (a newer load, "Reset example data", a
   person switch) makes an older run stop: it adds nothing and does not redraw. */
/* load=false (setUser): the where() query keeps its 5-minute limit (round 2e W2); loadAll: load (default true). */
function noticePinStart(load){
  const gen = ++NOTE_LOAD_GEN, ld = load!==false;
  NOTE_PIN_LOAD = new Promise(res=> setTimeout(res, 0)).then(()=> gen===NOTE_LOAD_GEN ? noticePinRead(S.notifications.slice(), ld, gen) : false)
    .then(ch=>{ if (ch && gen===NOTE_LOAD_GEN){ alertPrime(); noticeRedraw(); } return ch; }, e=>{ console.error(e); return false; });
  return NOTE_PIN_LOAD;
}
/* true = the notices on this page changed. */
async function noticePinRead(docs, load, gen){
  let changed = false;
  try{
    if (!S.userId) return false;
    noticePinLoad();
    const inDocs = new Set(objList(docs).map(d=>d && d.id)), got = new Map(), fromQ = new Set();
    const q = db.collection("notifications");
    let qAt = 0; /* round 2e W2: the NOTE_PIN_Q time this run set (0 = it ran no query) */
    if (typeof q.where==="function" && (load || Date.now()-NOTE_PIN_Q >= 300000)){ NOTE_PIN_Q = qAt = Date.now();
      try{
        /* Round 2d W3: newest first (orderBy at desc), so with more than the limit the OLDEST are the ones left out. A database
           that can't order this query (no orderBy, or an error such as a missing index) gets the plain query, as before. */
        const plain = ()=>{ let qq = q.where("kind","==","pendwarn"); if (qq && typeof qq.limit==="function") qq = qq.limit(NOTE_PIN_QLIM); return qq; };
        let r = null;
        try{ let qo = q.where("kind","==","pendwarn");
          if (qo && typeof qo.orderBy==="function"){ qo = qo.orderBy("at","desc"); if (qo && typeof qo.limit==="function") qo = qo.limit(NOTE_PIN_QLIM); r = await withTimeout(qo.get(), 8000); } }
        catch(e){
          /* Round 2e: no signal / no answer in time — the plain query would fail the same way: no query on this run. */
          if (e && (e.srTimeout || NET_RX.test(String(e.message||e)))) throw e;
          console.warn("pinned notices query: ordered query not possible, the plain one is used", e); r = null; }
        if (!r) r = await withTimeout(plain().get(), 8000);
        /* Full page: some may be left out. Quiet note only — ones this person already holds are pinned and read by id. */
        if ((r.docs||[]).length >= NOTE_PIN_QLIM) console.warn("pinned notices query: "+NOTE_PIN_QLIM+" came back — older ones may be missing");
        (r.docs||[]).filter(d=>SAFE_ID.test(String(d.id))).forEach(d=>{ got.set(d.id, Object.assign({id:d.id}, d.data())); fromQ.add(d.id); }); }
      catch(e){ console.error("pinned notices query", e); }
    }
    const have = new Set(S.notifications.map(n=>n.id));
    const ids = [...NOTE_PIN].filter(id=> !have.has(id) && !inDocs.has(id) && !got.has(id));
    const goneIds = [];
    await eachLimit(ids, 4, async id=>{
      const c = await createCheck("notifications/"+id, 8000);
      if (c.state==="yes") got.set(id, Object.assign({id}, c.data||{}));
      else if (c.state==="no") goneIds.push(id);
    });
    /* Round 2d: a newer load / person started meanwhile — add nothing. Round 2e: checked BEFORE the pin list is changed (it may
       be the new person's list now), and this run's query time is given back so the newer run's query is not lost for 5 min. */
    if (gen!==undefined && gen!==NOTE_LOAD_GEN){ if (qAt && NOTE_PIN_Q===qAt) NOTE_PIN_Q = 0; return false; }
    let pinCh = false;
    goneIds.forEach(id=>{ if (NOTE_PIN.delete(id)) pinCh = true; });
    if (pinCh) notePinSave();
    let add = false;
    got.forEach(x=>{
      if (inDocs.has(x.id)) return; /* W3: the poll's own read has it (refreshed / added there) */
      const o = S.notifications.find(n=>n.id===x.id);
      if (o){ /* W4: refreshed — also when it was solved meanwhile (then unpinned below) */
        const m = Object.assign({}, x, {readBy:[...new Set(idList(o.readBy).concat(idList(x.readBy)))]}); delete m.id;
        const cur = Object.assign({}, o); delete cur.id;
        if (canonJ(cur)!==canonJ(Object.assign({}, cur, m))){ Object.assign(o, m); changed = true; }
      }
      else if (!fromQ.has(x.id) || !x.resolvedAt){ S.notifications.push(x); add = true; } /* a solved one nobody here held: not added */
    });
    if (add){ S.notifications = uniqById(S.notifications).sort((a,b)=>ts(b.at)-ts(a.at)); changed = true; }
    noticePinNote();
  }catch(e){ console.error("pinned notices", e); }
  return changed;
}
setInterval(pollNotifications, 15000);
/* ---------- live sync between phones (shared storage only) ----------
   Every 30 s: jobs, red tags, equipment, customers, feedback, van stock, settings + the details (notes, photos, events…)
   of the job on screen and the active job. Every 60 s (and when the app comes back to the front): also the team, and
   the details of every OPEN job (closed jobs are not re-read). Everything is read first; nothing is stored if a save or
   action started meanwhile (ACTION_N changed or one is running) — the next sync reads again. A sync that takes more than
   20 s is given up (its late results are thrown away), so SYNCING can't stay on. Records are updated in place (open forms
   keep pointing at the same job), the current user is re-checked with freshMe, and the page is only redrawn when nothing
   is being typed or added, no form or box is open and no save is running. A failed read keeps what was loaded. */
const SYNC_EVERY = 30000, SYNC_TIMEOUT = 20000;
let SYNC_N = 0, LAST_SYNC = 0, SYNCING = false;
function mergeList(name, docs, skipId){
  const old = new Map((S[name]||[]).map(x=>[x.id, x]));
  S[name] = docs.filter(d=>SAFE_ID.test(String(d.id))).map(d=>{
    const data = d.data()||{}, o = old.get(d.id);
    if (o && d.id===skipId) return o;
    if (o){ Object.keys(o).forEach(k=>{ if (k!=="id") delete o[k]; }); return Object.assign(o, data); }
    return Object.assign({id:d.id}, data);
  });
}
const quietPage = ()=> !BUSY_N && !CAL_DRAG && !CAL_PTR && !$("#overlays").children.length && !hasDraft($("#main")) && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
const withTimeout = (p, ms)=> new Promise((res, rej)=>{ const t = setTimeout(()=>rej(new Error("timed out")), ms); p.then(v=>{ clearTimeout(t); res(v); }, e=>{ clearTimeout(t); rej(e); }); });
/* All reads of one sync. Nothing is stored here. */
async function syncRead(full){
  const names = ["jobs","hazards","equipment","customers","feedback","teams","hzreports","projects"].concat(full?["users","consent","auditlog"]:[]);
  const snaps = await Promise.all(names.map(n=>db.collection(n).get().catch(e=>{ console.error("sync read", n, e); return null; })));
  const vs = await db.collection("vanstock").get().catch(()=>null);
  const cfg = await db.doc("app/config").get().catch(()=>null);
  /* Sub-collections: the job on screen and the active job; on a full sync also every job that is not closed
     (by the freshly read status when the jobs list was read). */
  const jobsSnap = snaps[0];
  const openIds = !full ? [] : jobsSnap ? jobsSnap.docs.filter(d=>SAFE_ID.test(String(d.id)) && (d.data()||{}).status!=="completed").map(d=>d.id) : S.jobs.filter(j=>!isClosed(j)).map(j=>j.id);
  const ids = [...new Set([S.view.jobId, activeJob()?.id].concat(openIds).filter(Boolean))];
  const subs = await Promise.all(ids.map(id=>readJobSub(id).catch(e=>{ console.error("sync sub", id, e); return null; })));
  return {names, snaps, vs, cfg, ids, subs};
}
/* Reads still running (a timed-out read keeps going): no new sync starts until they finish, so reads don't pile up.
   Round 14d: each read's start time is kept; a read still running after 3× SYNC_TIMEOUT is treated as stuck and ignored,
   so one hung read can't stop live updates for good. */
const SYNC_READS = new Map(); let SYNC_READ_SEQ = 0;
function syncTrack(p){ const id = ++SYNC_READ_SEQ; SYNC_READS.set(id, Date.now()); const done = ()=>{ SYNC_READS.delete(id); }; p.then(done, done); return p; }
function syncReadsBusy(){
  const t = Date.now();
  SYNC_READS.forEach((at, id)=>{ if (t-at > 3*SYNC_TIMEOUT){ console.warn("sync read stuck — ignored"); SYNC_READS.delete(id); } });
  return SYNC_READS.size > 0;
}
/* "Live updates paused" notice: live mode, page in front, and no finished sync for over 3 minutes (since the page loaded). */
const SYNC_STALE_MS = 180000, SYNC_LOADED = Date.now();
function syncStaleCheck(){
  let b = $("#syncStale");
  /* Not while a save is running (a long save pauses syncing on purpose). */
  /* Not while offline: the Offline chip says it, and "Reload" with no signal would lose the open page. */
  const stale = mode==="live" && !document.hidden && !!me() && !BUSY_N && !isOffline() && Date.now()-Math.max(LAST_SYNC, SYNC_LOADED) > SYNC_STALE_MS;
  if (!stale){ if (b) b.remove(); return; }
  if (!b){ b = el(`<div id="syncStale" class="net stale" role="status">${icon("alert","sm")} Live updates paused — <button type="button" class="btn sm">Reload</button></div>`); $("button", b).addEventListener("click", ()=>location.reload()); document.body.appendChild(b); }
}
setInterval(syncStaleCheck, 15000);
async function syncLive(force){
  if (mode!=="live" || SYNCING || syncReadsBusy() || (document.hidden && !force) || !me() || BUSY_N || isOffline()) return;
  SYNCING = true; SYNC_N++;
  const a0 = ACTION_N;
  try{
    const full = force || SYNC_N % 2 === 0;
    const got = await withTimeout(syncTrack(syncRead(full)), SYNC_TIMEOUT);
    const {names, snaps, vs, cfg, ids, subs} = got;
    /* The Offline chip: every read of this sync failed = network problem; anything read = the server answered (noted even when
       the results are dropped below). */
    netNote(snaps.some(Boolean) || !!vs || !!cfg, "network");
    /* A save or other action started while reading: these results may be older than what it wrote. Drop them. */
    if (ACTION_N!==a0 || BUSY_N) return;
    names.forEach((n,i)=>{ if (snaps[i]) mergeList(n, snaps[i].docs, n==="users" ? S.userId : null); });
    if (full) S.users.forEach(normalizeUser);
    if (vs){ const v = {}; vs.docs.filter(d=>SAFE_ID.test(String(d.id))).forEach(d=>{ v[d.id] = objList((d.data()||{}).items); }); S.van = v; }
    if (cfg && cfg.exists){ const c = cfg.data()||{}; S.config = Object.assign({}, S.config, c, {modules:Object.assign({}, S.config.modules, c.modules||{}), gpsPolicy:Object.assign({}, S.config.gpsPolicy, c.gpsPolicy||{})}); }
    ids.forEach((id,i)=>{ if (subs[i]) applyJobSub(id, subs[i].snaps); });
    await withTimeout(syncTrack(freshMe(null, {quiet:true, noRender:true})), SYNC_TIMEOUT).catch(e=>console.error("sync me", e));
    LAST_SYNC = Date.now(); syncStaleCheck();
    /* Drafts of jobs closed or reassigned away from this person are deleted (draftsRefresh). Not awaited. */
    draftsRefresh();
    if (ACTION_N!==a0 || BUSY_N) return;
    if (quietPage()){ const m = $("#main"), y = m ? m.scrollTop : 0; render(); if (m) m.scrollTop = y; }
    else { renderTop(); renderSide(); renderTabbar(); }
    /* W-4: retry linking red tags written from a hazard report whose link failed (after this sync, not awaited). */
    if (can.redTag()) hzRelinkPending().then(n=>{ if (n && quietPage()) render(); }).catch(e=>console.error("relink", e));
    /* D9: warnings for a safety timeline line that keeps failing (any person on this device; never blocks work). */
    pendWarnCheck().catch(e=>console.error("pending warnings", e));
    d12Tick().catch(e=>console.error("safety notices", e)); /* D12 */
    openedRetry().catch(e=>console.error("read marks", e)); /* round 2c W1 */
    pzTick(); /* pause build: unsent-work mark, paused > 3 days notice */
  }catch(e){ console.error("sync", e); if (e && (e.message==="timed out" || NET_RX.test(String(e.message||e)))) netNote(false, "network"); }
  finally{ SYNCING = false; }
}
setInterval(syncLive, SYNC_EVERY);
document.addEventListener("visibilitychange", ()=>{ if (!document.hidden && Date.now()-LAST_SYNC > 10000) syncLive(true); });
