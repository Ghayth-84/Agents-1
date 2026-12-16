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
/* A3 hook: the workspace part of the key. "legacy" here; the server build (src/server/js/late) gives the company and
   the signed-in person, so drafts and pending safety entries stay with that person in that company (owner answer 5). */
function draftWs(){ return "legacy"; }
const draftScope = ()=> ({mode:mode==="preview" ? "preview" : "live", ws:draftWs(), user:S.userId||""});
const draftPrefix = sc=> [sc.mode, sc.ws, sc.user].map(encodeURIComponent).join("|")+"|";
const draftKeyOf = (sc, jobId, name)=> draftPrefix(sc)+encodeURIComponent(jobId||"-")+"|"+encodeURIComponent(name);
const draftScopeOk = d=> !!d && typeof d==="object" && draftModeOk(d) && d.ws===draftWs() && !!S.userId && d.user===S.userId;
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

