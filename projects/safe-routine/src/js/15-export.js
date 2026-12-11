/* ------------------------------ EXPORT ALL DATA (ARCH2-PLAN step A1) ------------------------------
   Owner only (can.manage). ROADMAP "Architecture step", owner answer: "a tested export of every collection", so a move to
   another backend only rewrites the storage layer. Works in today's modes (live = window.claude.use("db"), preview = MemDB).
   One JSON file: {format:"saferoutine-export", version:1, exportedAt, exportedById, exportedBy, mode, counts, converted,
                   collections:{<name>:[{id, data, sub:{<subName>:[{id, data}]}}]}}
   - Every top-level collection the app reads or writes today (EXP_COLS) and every job sub-collection (EXP_SUBS), including
     the old "extractions" sub-collection the app no longer reads (02-data-layer.js SUB note: old docs stay in the db).
     The db has no "list sub-collections" call, so the names are fixed here: a new collection or sub-collection MUST be added
     to these lists (tests/suite/ex1.js checks the list against the paths the app writes in preview).
   - Every document is exported, also ones whose id the app's screens skip (SAFE_ID): this is a backup, not a screen.
   - Plain data only: text, numbers, true/false, null, lists, maps. Dates stay as the app stores them (ISO text). Anything else
     (a Timestamp-like object with toDate() -> ISO text; any other non-plain value -> text) is converted and counted in
     "converted", so nothing is lost silently.
   - Photos: records hold a url / assetId (the file service). Photo files themselves are NOT downloaded. Exception: a photo
     saved while the file service failed is stored inside the record as "data:" text (03-offline-drafts.js), and the example
     data's photos are small "data:" pictures; those are exported as they are stored (they are the only copy).
   - If ANY read fails, nothing is downloaded (an export that looks complete but is not would be worse than none).
   - The export is written to the access log (axExport "all", n = number of documents), only after the download worked. */
const EXP_COLS = ["app","users","customers","equipment","jobs","feedback","consent","hazards","hzreports","teams","auditlog","projects","notifications","vanstock","accesslog"];
const EXP_SUBS = {jobs:["notes","media","materials","events","help","extractions"]};
const EXP_POOL = 6; /* jobs whose sub-collections are read at the same time */
/* The Access log screen's label for this export (14-watermark-access.js AX_WHAT). */
if (typeof AX_WHAT==="object" && AX_WHAT && !AX_WHAT.all) AX_WHAT.all = "All data (JSON)";

/* A plain copy of one stored value. conv counts every value that had to be changed. */
function expPlain(v, conv, depth){
  if (v===null || typeof v==="string" || typeof v==="boolean") return v;
  if (typeof v==="number"){ if (Number.isFinite(v)) return v; conv.n++; return null; }
  if (v===undefined || typeof v==="function" || typeof v==="symbol"){ conv.n++; return null; }
  if (typeof v==="bigint"){ conv.n++; return String(v); }
  if ((depth||0) > 60){ conv.n++; return null; }
  if (Array.isArray(v)) return v.map(x=>expPlain(x, conv, (depth||0)+1));
  if (v instanceof Date){ conv.n++; return Number.isFinite(v.getTime()) ? v.toISOString() : null; }
  if (typeof v.toDate==="function"){ conv.n++; try{ const d = v.toDate(); return d instanceof Date && Number.isFinite(d.getTime()) ? d.toISOString() : null; }catch(e){ return null; } }
  const pr = Object.getPrototypeOf(v);
  if (pr===Object.prototype || pr===null){
    const o = {};
    for (const k of Object.keys(v)){ if (v[k]===undefined) continue; o[k] = expPlain(v[k], conv, (depth||0)+1); }
    return o;
  }
  conv.n++; try{ return String(v); }catch(e){ return null; }
}
/* All documents of one collection path: [{id, data}], or throws. */
async function expReadCol(path, conv){
  const snap = await db.collection(path).get();
  return (snap && snap.docs ? snap.docs : []).map(d=>({id:String(d.id), data:expPlain(typeof d.data==="function" ? (d.data()||{}) : {}, conv, 0)}));
}
/* Reads everything. {ok:true, file, n} or {ok:false, failed:[labels]}. Does not download. */
async function exportCollect(){
  if (!can.manage()) return {ok:false, refused:true, failed:[]};
  const conv = {n:0}, failed = [], cols = {};
  const tryCol = async (label, path)=>{ try{ return await expReadCol(path, conv); }catch(e){ console.error("export read failed", label, e); failed.push(label); return null; } };
  for (const c of EXP_COLS){
    const list = await tryCol(c, c);
    if (list) cols[c] = list.map(x=>Object.assign(x, {sub:{}}));
  }
  /* app/config: also read by its own path, in case a collection read does not list it. */
  if (cols.app && !cols.app.some(x=>x.id==="config")){
    try{ const s = await db.doc("app/config").get(); if (s && s.exists) cols.app.unshift({id:"config", data:expPlain(s.data()||{}, conv, 0), sub:{}}); }
    catch(e){ console.error("export read failed", "app/config", e); failed.push("app/config"); }
  }
  for (const [c, subs] of Object.entries(EXP_SUBS)){
    const docs = cols[c] || [];
    for (let i = 0; i < docs.length; i += EXP_POOL){
      await Promise.all(docs.slice(i, i+EXP_POOL).map(async d=>{
        for (const s of subs){ const list = await tryCol(`${c}/${d.id}/${s}`, `${c}/${d.id}/${s}`); if (list) d.sub[s] = list; }
      }));
    }
  }
  if (failed.length) return {ok:false, failed};
  const counts = {}; let n = 0;
  for (const [c, list] of Object.entries(cols)){
    counts[c] = list.length; n += list.length;
    for (const d of list) for (const [s, sl] of Object.entries(d.sub)){ counts[`${c}/*/${s}`] = (counts[`${c}/*/${s}`]||0) + sl.length; n += sl.length; }
  }
  const u = me();
  const file = {format:"saferoutine-export", version:1, exportedAt:now(), exportedById:u ? u.id : null, exportedBy:u ? String(u.name||"") : "",
    mode, exampleData:mode!=="live", counts, converted:conv.n, collections:cols};
  return {ok:true, file, n};
}
/* True inside the claude.ai frame: live, example data because the live data couldn't load (PREVIEW_FALLBACK), or example
   data because the db service itself failed (window.claude.use is there). There a Blob link can be blocked without any
   error, so a "done" message would be false: only the downloads service is used. */
const expInFrame = ()=> mode==="live" || PREVIEW_FALLBACK || !!(window.claude && window.claude.use);
const EXP_NA = "Downloads aren't available in this view.";
/* Saves the text as a file: the claude.ai downloads service when there is one; a Blob link only outside the claude.ai
   frame (plain preview). The service look-up (getDownloadsApi) keeps only a real service in the shared downloadsApi,
   so a failed look-up is tried again next time.
   Returns true / false / "declined" / "rate_limited" / "unavailable". */
async function expSave(name, text){
  const api = await getDownloadsApi();
  if (api){
    try{ await api.save({filename:name, data:text}); return true; }
    catch(e){
      if (e && e.code==="declined") return "declined";
      if (e && e.code==="rate_limited") return "rate_limited";
      console.error("export save failed", e); return false;
    }
  }
  if (expInFrame()) return "unavailable";
  try{
    const url = URL.createObjectURL(new Blob([text], {type:"application/json"}));
    const a = document.createElement("a"); a.href = url; a.download = name; a.style.display = "none";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 60000);
    return true;
  }catch(e){ console.error("export save failed", e); return false; }
}
const EXP_NO = "Only the owner can export all data.";
/* The button's action. Returns true when the file was saved. */
async function exportAllData(){
  if (!can.manage()){ toast(EXP_NO, "bad"); return false; }
  if (mode==="live" && isOffline()){ toast("You're offline. Connect to the internet, then export again.", "bad"); return false; }
  /* In the claude.ai frame without a downloads service the file can't be saved: stop before reading all the data. */
  if (expInFrame() && !(await getDownloadsApi())){ toast(EXP_NA, "bad"); return false; }
  let r;
  try{ r = await exportCollect(); }catch(e){ console.error("export failed", e); r = {ok:false, failed:["unknown"]}; }
  if (!r.ok){
    if (r.refused){ toast(EXP_NO, "bad"); return false; }
    const shown = r.failed.slice(0, 3).join(", ") + (r.failed.length > 3 ? ` and ${r.failed.length-3} more` : "");
    toast(`Export stopped: some data couldn't be read (${shown}). Nothing was downloaded. Check the connection and try again.`, "bad", 12000);
    return false;
  }
  const d = new Date(Date.now()), p2 = x=>String(x).padStart(2, "0");
  const name = `saferoutine-all-data-${wmToday()}-${p2(d.getHours())}${p2(d.getMinutes())}${mode==="live" ? "" : "-example"}.json`;
  let text;
  try{ text = JSON.stringify(r.file, null, 1); }catch(e){ console.error("export json failed", e); toast("Export failed: the data couldn't be written as a file. Nothing was downloaded.", "bad"); return false; }
  const ok = await expSave(name, text);
  if (ok==="declined"){ toast("Export cancelled. Nothing was downloaded."); return false; }
  if (ok==="unavailable"){ toast(EXP_NA, "bad"); return false; }
  if (ok==="rate_limited"){ toast("A download is already waiting for your OK. Nothing new was downloaded.", "bad"); return false; }
  if (!ok){ toast("Export failed: the file couldn't be saved. Try again.", "bad"); return false; }
  axExport("all", r.n);
  toast(`Export done: ${r.n} records saved in ${name}.${mode==="live" ? "" : " This is example data, not real data."}`, undefined, 9000);
  return true;
}
/* Settings → Company: the owner's "Export all data" card (only drawn for the owner). */
function exportCard(){
  if (!can.manage()) return null;
  const c = el(`<div class="card mt" style="max-width:640px" id="exportCard"><b>Export all data</b><div class="hint" style="margin-top:4px">Download one file (JSON) with every record the app stores: settings, team, customers, equipment, jobs with their notes, photo records, expenses, timeline and help requests, red tags, hazard reports, projects, notices, van stock, feedback, consent, audit log and access log. Photo files kept on the file service are not in the file, only their links (a photo saved inside a record when the file service failed is included as it is stored). Keep the file safe: it holds customer and staff details. The export is written in the access log.</div><div class="mf" style="margin-top:8px"><button type="button" class="btn" id="exportBtn" ${mode==="live" ? "data-online" : ""}>${icon("download","sm")} Export all data</button></div></div>`);
  const b = $("#exportBtn", c); b.addEventListener("click", withBusy(b, ()=>exportAllData()));
  return c;
}
