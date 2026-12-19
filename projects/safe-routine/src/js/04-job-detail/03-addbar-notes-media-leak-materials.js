/* ---- Add bar: Photo / Video / Audio / File / Text / Speak-to-write ---- */
/* Nothing is uploaded or written when something is added here: the items wait in the form until it is saved
   (saveAttachments, after the person and permission checks). opts.labels: label choices (red tag); opts.defaultLabel;
   opts.textarea: where Speak-to-write types (else it adds a Text item). opts.max / opts.maxMsg: at most this many items
   (owner, Dec 16 2026: 7 on an expense, 20 on a help request; the server rules refuse more): one more is not added and
   maxMsg is shown. The form's Save checks the count again (items put back from a phone draft are not stopped here). */
const attKind = t=> /^image\//i.test(t||"") ? "photo" : /^video\//i.test(t||"") ? "video" : /^audio\//i.test(t||"") ? "audio" : "file";
const ATT_KINDS = new Set(["photo","video","audio","file"]);
const KIND_ICON = {photo:"camera", video:"image", audio:"mic", file:"file", text:"pencil"};
const SPEAK_NA = "Speak-to-write isn't available here — use your keyboard's microphone button.";
/* Add bars that are recording or listening right now. sweepRecorders stops any that are no longer on screen (all=true:
   every one, e.g. when the page is left), so the microphone is never left running without its Stop button. */
const LIVE_BARS = new Set();
function sweepRecorders(all){ LIVE_BARS.forEach(b=>{ if (all || !b.node.isConnected){ LIVE_BARS.delete(b); b.hardStop(); } }); }
setInterval(()=>sweepRecorders(false), 2000);
window.addEventListener("pagehide", ()=>sweepRecorders(true));
function addBar(opts){
  opts = opts||{};
  const items = [];
  const SRc = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canRec = !!(window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const node = el(`<div class="addbar">
    <div class="addbtns" role="group" aria-label="Add">
      <label class="btn sm" data-k="photo">${icon("camera","sm")} Photo<input type="file" accept="image/*" capture="environment" multiple hidden></label>
      <label class="btn sm" data-k="video">${icon("image","sm")} Video<input type="file" accept="video/*" capture="environment" hidden></label>
      ${canRec?`<button type="button" class="btn sm" data-k="audio">${icon("mic","sm")} Audio</button>`:`<label class="btn sm" data-k="audio">${icon("mic","sm")} Audio<input type="file" accept="audio/*" hidden></label>`}
      <label class="btn sm" data-k="file">${icon("file","sm")} File<input type="file" accept="application/pdf,image/*" multiple hidden></label>
      <button type="button" class="btn sm" data-k="text">${icon("pencil","sm")} Text</button>
      <button type="button" class="btn sm" data-k="speak">${icon("mic","sm")} Speak-to-write</button>
    </div>
    <div class="stack tight" data-items></div></div>`);
  const list = $("[data-items]", node);
  const labelSel = it=> opts.labels ? `<select class="in" data-label aria-label="Label">${opts.labels.map(l=>`<option ${it.label===l?"selected":""}>${esc(l)}</option>`).join("")}</select>` : "";
  const draw = ()=>{
    list.innerHTML = "";
    items.forEach(it=>{
      const name = it.kind==="text" ? "Text" : (it.file?.name || it.name || "File");
      const r = el(`<div class="attitem" data-kind="${esc(it.kind)}">
        <div class="row between" style="gap:8px">${it.preview?`<img class="prev" src="${esc(it.preview)}" alt="">`:icon(KIND_ICON[it.kind]||"file","sm")}<span style="flex:1;min-width:0;word-break:break-all"><b>${esc(name)}</b>${it.file?` <span class="hint">${(it.file.size/1048576).toFixed(1)} MB</span>`:it.kind!=="text"?` <span class="hint">uploaded earlier (no copy on this phone)</span>`:""}</span><button type="button" class="btn ghost sm" data-rm>Remove</button></div>
        ${it.kind==="text"?`<textarea class="in" data-text placeholder="Type here…"></textarea>`:""}
        ${labelSel(it)}
        <input class="in" data-note placeholder="Note (optional)"></div>`);
      const ta = $("[data-text]", r); if (ta){ ta.value = it.text||""; ta.addEventListener("input", ()=>{ it.text = ta.value; }); }
      const ls = $("[data-label]", r); if (ls) ls.addEventListener("change", ()=>{ it.label = ls.value; opts.onChange?.(); });
      const ni = $("[data-note]", r); ni.value = it.note||""; ni.addEventListener("input", ()=>{ it.note = ni.value; });
      $("[data-rm]", r).addEventListener("click", ()=>{ const i = items.indexOf(it); if (i>=0) items.splice(i,1); revokeLocalBlob(it.preview); draw(); });
      it.row = r; list.appendChild(r);
    });
    /* Live sync must not redraw the page while items wait here (hasDraft reads this mark). */
    if (items.length) node.dataset.pending = "1"; else delete node.dataset.pending;
    opts.onChange?.();
  };
  /* Recording / listening marks (hasDraft reads them) and the safety net: the bar is registered while the microphone is
     in use, so a redraw that removed it (or leaving the page) stops the microphone too (sweepRecorders). */
  let micStream = null;
  const markRec = ()=>{ if (recState || dict){ node.dataset.rec = "1"; LIVE_BARS.add(bar); } else { delete node.dataset.rec; LIVE_BARS.delete(bar); } };
  /* A removed bar: also free its photo previews (the recording that stops is not added — see rec.onstop). */
  const hardStop = ()=>{ try{ recState?.stop(); }catch(e){} try{ micStream?.getTracks().forEach(t=>t.stop()); }catch(e){} try{ dict?.stop(); }catch(e){}
    if (!node.isConnected) items.forEach(it=>{ revokeLocalBlob(it.preview); it.preview = null; }); };
  const bar = {node, hardStop};
  const full = ()=>{ if (!opts.max || items.length < opts.max) return false; toast(opts.maxMsg || `At most ${opts.max} attachments here.`, "bad"); return true; };
  const addFiles = files=>{
    files.some(f=>{
      if (full()) return true;
      const bad = fileProblem(f); if (bad){ toast(bad, "bad"); return false; }
      const kind = attKind(f.type);
      items.push({kind, file:f, label:opts.defaultLabel || (opts.labels ? "Other" : ""), note:"", preview: kind==="photo" && /^image\/(jpeg|png|webp|gif)$/i.test(f.type) ? localBlobUrl(f) : null});
      return false;
    });
    draw();
  };
  $$("input[type=file]", node).forEach(inp=> inp.addEventListener("change", ()=>{ addFiles(Array.from(inp.files||[])); inp.value = ""; }));
  /* The Photo / Video / File "buttons" are labels around a hidden file input: reachable with Tab, Enter / Space opens it. */
  $$("label[data-k]", node).forEach(l=>{ const inp = $("input[type=file]", l); if (!inp) return; l.tabIndex = 0; l.setAttribute("role", "button");
    l.addEventListener("keydown", e=>{ if (e.key==="Enter" || e.key===" "){ e.preventDefault(); if (e.repeat) return; inp.click(); } }); });
  /* Audio: record with the microphone where the browser can; otherwise the button picks an audio file. */
  const aBtn = $("button[data-k=audio]", node); let recState = null;
  aBtn?.addEventListener("click", async ()=>{
    if (recState){ try{ recState.stop(); }catch(e){} return; }
    let stream;
    try{ stream = await navigator.mediaDevices.getUserMedia({audio:true}); }
    catch(e){ toast("The microphone is blocked or not available. Allow it, or add an audio file with File.", "bad"); return; }
    /* The bar was removed while the microphone permission was asked: don't start a recording with no controls. */
    if (!node.isConnected){ stream.getTracks().forEach(t=>t.stop()); return; }
    let rec; const chunks = [];
    try{ rec = new MediaRecorder(stream); }catch(e){ stream.getTracks().forEach(t=>t.stop()); toast("Recording couldn't start here.", "bad"); return; }
    rec.ondataavailable = e=>{ if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = ()=>{
      stream.getTracks().forEach(t=>t.stop()); recState = null; micStream = null; markRec();
      aBtn.innerHTML = icon("mic","sm")+" Audio"; aBtn.classList.remove("rec");
      const type = String(rec.mimeType||"audio/webm").split(";")[0] || "audio/webm";
      const ext = /mp4|m4a|aac/.test(type) ? "m4a" : /ogg/.test(type) ? "ogg" : "webm";
      const blob = new Blob(chunks, {type});
      let f; try{ f = new File([blob], `recording-${new Date().toISOString().slice(11,19).replace(/:/g,"")}.${ext}`, {type}); }catch(e){ f = blob; try{ f.name = "recording."+ext; }catch(x){} }
      /* The bar was removed (page redrawn / closed): there is nowhere to add the recording. */
      if (!node.isConnected) return;
      if (blob.size) addFiles([f]); else toast("Nothing was recorded.", "bad");
    };
    try{ rec.start(); }catch(e){ stream.getTracks().forEach(t=>t.stop()); toast("Recording couldn't start here.", "bad"); return; }
    recState = rec; micStream = stream; markRec(); aBtn.innerHTML = icon("mic","sm")+" Stop recording"; aBtn.classList.add("rec");
  });
  const addText = ()=>{ if (full()) return null; const it = {kind:"text", text:"", label:opts.labels?"Other":"", note:""}; items.push(it); draw(); return it; };
  $("[data-k=text]", node).addEventListener("click", ()=>{ const it = addText(); if (it) setTimeout(()=>$("[data-text]", it.row)?.focus(), 0); });
  const sBtn = $("[data-k=speak]", node); let dict = null;
  sBtn.addEventListener("click", ()=>{
    if (!SRc){ toast(SPEAK_NA, "bad"); return; }
    if (dict){ try{ dict.stop(); }catch(e){} return; }
    let ta = opts.textarea;
    if (!ta){ const it = addText(); if (!it) return; ta = $("[data-text]", it.row); }
    try{
      const rec = new SRc(); rec.lang = navigator.language || "en-CA"; rec.interimResults = true; rec.continuous = true;
      const base = ta.value ? ta.value.trim()+" " : "";
      rec.onresult = ev=>{ let t = ""; for (const r of ev.results) t += r[0].transcript; ta.value = base + t; ta.dispatchEvent(new Event("input", {bubbles:true})); };
      rec.onerror = ev=>{ toast(ev.error==="not-allowed" ? "Microphone access was blocked." : "Speak-to-write stopped.", "bad"); };
      rec.onend = ()=>{ dict = null; markRec(); sBtn.innerHTML = icon("mic","sm")+" Speak-to-write"; sBtn.classList.remove("rec"); };
      rec.start(); dict = rec; markRec(); sBtn.innerHTML = icon("mic","sm")+" Listening… tap to stop"; sBtn.classList.add("rec");
    }catch(e){ toast("Speak-to-write couldn't start.", "bad"); }
  });
  return {
    node, items,
    /* Items that would be saved (empty Text items are skipped). */
    pending: ()=> items.filter(it=> it.kind!=="text" || String(it.text||"").trim()),
    clear: ()=>{ items.forEach(it=>revokeLocalBlob(it.preview)); items.length = 0; draw(); },
    /* Put back items kept on this phone (red tag draft): files and Text items, with their label and note. */
    /* W4: the attachment id (_att) and an earlier upload of the same file (_up) are kept, so a resend reuses the id (a stored
       record is matched by id) and the upload (no second upload — draftItems / draftToItems keep it through a phone draft). */
    addItems: list=>{ const keep = (it, x)=>{ if (x._att) it._att = x._att; if (x._up) it._up = x._up; return it; };
      (list||[]).forEach(x=>{ if (x.kind==="text") items.push(keep({kind:"text", text:x.text||"", label:x.label||"", note:x.note||""}, x)); else if (x.file){ const kind = attKind(x.file.type); items.push(keep({kind, file:x.file, label:x.label||"", note:x.note||"", preview: kind==="photo" && /^image\/(jpeg|png|webp|gif)$/i.test(x.file.type) ? localBlobUrl(x.file) : null}, x)); }
        /* RT4: a file already uploaded whose copy was too big to keep on this phone — its link alone rebuilds the attachment. */
        else if (x._up && !x._up.file && ATT_KINDS.has(x.kind)) items.push(keep({kind:x.kind, file:null, name:String(x.name||""), label:x.label||"", note:x.note||"", preview:null}, x)); }); draw(); },
    stop: ()=>{ try{ recState?.stop(); }catch(e){} try{ dict?.stop(); }catch(e){} },
  };
}
/* Uploads the waiting items and returns attachment records {saved, failed}. Call only after the person / permission checks. */
async function saveAttachments(items){
  const saved = [], failedItems = []; let failed = 0;
  /* RT4 review W1: all draft links are checked AT THE SAME TIME (one 4 s limit in total, not 4 s per file), so a weak signal
     never delays the record and the managers' notice by more than about 4 s. */
  const pre = new Map();
  await Promise.all(items.filter(it=> it._up && it._up.fromDraft && it._up.up && (it._up.file||null)===(it.file||null))
    .map(async it=>{ pre.set(it, await assetCheck(it._up.up.url)); }));
  for (const it of items){
    /* W1: the attachment id and the uploaded file are kept on the item, so a retry of the same form reuses them (no second
       upload, and a record stored by an earlier try can be matched to the items). */
    const a0 = it._att || (it._att = {id:uid("att")});
    const base = {id:a0.id, kind:it.kind, label:it.label||"", note:String(it.note||"").trim(), at:now(), by:me()?.name||"", byId:S.userId||null};
    if (it.kind==="text"){ const t = String(it.text||"").trim(); if (t) saved.push(Object.assign(base, {text:t})); continue; }
    let up = it._up && (it._up.file||null)===(it.file||null) ? it._up.up : null;
    const nm = String(it.file?.name || it.name || "");
    /* RT4 (W4): a link kept in a phone draft is checked once before it is linked again. Gone (404 / 410: e.g. deleted by the
       server cleanup) -> the phone copy is uploaded instead; with no phone copy the item fails (never a dead link in the record). */
    if (up && it._up.fromDraft){ const st = pre.has(it) ? pre.get(it) : await assetCheck(up.url);
      if (st==="gone"){ it._up = null; up = null; if (!it.file) toast(`“${nm||"A file"}” is no longer on the file service and this phone has no copy of it. Remove it and add it again.`, "bad"); }
      else if (st==="ok") delete it._up.fromDraft; }
    if (!up && it.file){ up = await uploadFile(it.file); if (up) it._up = {file:it.file, up, type:String(it.file.type||"")}; }
    if (!up){ failed++; failedItems.push(it); continue; }
    /* type: the type of the file really uploaded (a draft keeps a smaller copy of a photo, possibly in another format). */
    saved.push(Object.assign(base, {url:up.url, assetId:up.assetId, contentType:String(it._up.type ?? it.file?.type ?? ""), name:nm}));
  }
  return {saved, failed, failedItems};
}
/* Full-size view of a photo or video. Stacks on top (an open form underneath stays as it is). */
function viewAttachment(a){
  const isVid = a.kind==="video", src = safeUrl(a.url, isVid?"media":"img");
  const ov = el(`<div class="overlay"><div class="lightbox stack">${!src?`<div class="card">${emptyState("image","This file can't be shown.")}</div>`:isVid?`<video src="${esc(src)}" controls autoplay></video>`:`<img src="${esc(src)}" alt="${esc(a.label||"photo")}">`}
    <div class="row between" style="color:#fff"><span>${esc([a.label, a.note].filter(Boolean).join(" — ")||"Attachment")}</span><span class="small">${esc(a.by||"")} · ${esc(fmtDate(a.at))}</span></div></div></div>`);
  ov._cancel = ()=>ov.remove(); ov.addEventListener("click", ()=>ov.remove());
  $("#overlays").appendChild(ov);
}
/* One attachment tile. old: shown as history (grey; struck through if removed). */
function attItemEl(a, old){
  const kind = a.kind || attKind(a.contentType);
  let body;
  if (kind==="text") body = `<div class="atttext">${esc(a.text)}</div>`;
  else if (kind==="audio"){ const src = safeUrl(a.url, "media"); body = src ? `<audio controls preload="none" src="${esc(src)}"></audio>` : `<div class="atttext hint">Can't play this recording here.</div>`; }
  else if (kind==="photo" || kind==="video"){ const src = safeUrl(a.url, kind==="video"?"media":"img"); body = !src ? `<div class="atttext hint">Can't show this file here.</div>` : kind==="video" ? `<video src="${esc(src)}" muted data-view></video>` : `<img src="${esc(src)}" alt="${esc(a.label||"photo")}" loading="lazy" data-view>`; }
  else body = `<button type="button" class="btn sm" data-open>${icon("file","sm")} ${esc(a.name||"Open file")}</button>`;
  const cap = [a.label, a.note].filter(Boolean).join(" — ");
  const n = el(`<div class="att ${old?"old":""} ${a.removed?"struck":""}"><div class="attb">${body}</div><div class="attc">${cap?`<div class="${old?"":"curv"}">${esc(cap)}</div>`:""}<div class="tiny faint">${esc(a.by||"")} · ${esc(fmtDate(a.at))}${a.removed?` · removed by ${esc(a.removedBy||"?")} ${esc(fmtDate(a.removedAt))}`:""}${a.editedAt && !old?` · edited by ${esc(a.editedBy||"?")}`:""}</div></div></div>`);
  $("[data-view]", n)?.addEventListener("click", ()=>viewAttachment(a));
  $("[data-open]", n)?.addEventListener("click", ()=>openReceipt({receiptUrl:a.url, receiptType:a.contentType, description:a.name, by:a.by, at:a.at}));
  return n;
}
/* Current attachments (removed ones hidden). null if none. */
function attListEl(atts){
  const cur = curAtts(atts); if (!cur.length) return null;
  const w = el(`<div class="attlist"></div>`); cur.forEach(a=>w.appendChild(attItemEl(a))); return w;
}
/* Old versions of attachments (label/note changes) and removed attachments, for the history view. */
function attHistoryEl(atts){
  const list = objList(atts), w = el(`<div class="attlist"></div>`);
  list.forEach(a=>{
    if (a.removed) w.appendChild(attItemEl(a, true));
    objList(a.history).forEach(v=> w.appendChild(attItemEl(Object.assign({}, a, v, {removed:false, by:v.by||a.by, at:v.at||a.at}), true)));
  });
  return w.children.length ? w : null;
}
/* "Show history" toggle (default off). build() returns the history content when first opened. */
function historyToggle(build, count){
  const w = el(`<div class="histwrap mt"><button type="button" class="btn ghost sm" aria-expanded="false">${icon("history","sm")} Show history${count?` (${count})`:""}</button><div class="hist" hidden></div></div>`);
  const btn = $("button", w), box = $(".hist", w);
  btn.addEventListener("click", ()=>{
    const open = box.hidden; box.hidden = !open; btn.setAttribute("aria-expanded", String(open));
    btn.innerHTML = icon("history","sm")+(open?" Hide history":` Show history${count?` (${count})`:""}`);
    if (open && !box.childElementCount){ const c = build(); box.appendChild(c || el(`<div class="hint">No earlier versions.</div>`)); }
  });
  return w;
}
/* Short warning: a beep (Web Audio, only after a tap) and a 200 ms vibration where the phone supports it (not iPhone). */
let BEEP_AC = null;
function warnBeep(){
  try{
    const C = window.AudioContext || window.webkitAudioContext;
    if (C){
      BEEP_AC = BEEP_AC || new C(); if (BEEP_AC.state==="suspended") BEEP_AC.resume();
      const o = BEEP_AC.createOscillator(), g = BEEP_AC.createGain();
      o.type = "square"; o.frequency.value = 880; g.gain.value = 0.06; o.connect(g); g.connect(BEEP_AC.destination);
      o.start(); o.stop(BEEP_AC.currentTime + 0.18);
    }
  }catch(e){}
  try{ if (typeof navigator.vibrate==="function") navigator.vibrate(200); }catch(e){}
}

/* ---- notes (with the Add bar) ---- */
/* Notes are never truly deleted: an edit keeps the old text (versions), a removal marks the note removed (hidden from the
   normal view, shown struck through in the history). Only the person who wrote a note can change or remove it. */
const liveNotes = s=> objList(s.notes).filter(n=>!n.removed);
/* Removed job notes (owner, Dec 2026): the office sees the removed text in the history; anyone else (technicians) never does. */
const removedNoteText = n=> custFullRole() ? String(n?.text||"") : CUST_FULL_ROLES.includes(userById(n?.removedById)?.role) ? "Note removed by the office" : "Note removed";
function noteEl(j, n, editable){
  const vers = objList(n.versions);
  const r = el(`<div class="note"><div class="meta">${esc(n.by)} · ${esc(fmtDate(n.at))}${n.editedAt?` · edited by ${esc(n.editedBy||"?")} ${esc(fmtDate(n.editedAt))}`:""}</div><div class="curv" style="white-space:pre-wrap">${esc(n.text)}</div></div>`);
  const al = attListEl(n.attachments); if (al) r.appendChild(al);
  const mine = editable && n.byId && n.byId===S.userId;
  if (mine){
    const ab = el(`<div class="actionbar" style="margin-top:6px"><button type="button" class="btn ghost sm" data-ed>${icon("pencil","sm")} Edit</button><button type="button" class="btn ghost sm" data-rm>${icon("x","sm")} Remove</button></div>`);
    const eb = $("[data-ed]", ab), rb = $("[data-rm]", ab);
    eb.addEventListener("click", withBusy(eb, async ()=>{
      const text = await textBox("Edit note", n.text, "Save");
      if (text===null || text===n.text) return;
      await changeNote(j, n, {text});
    }));
    rb.addEventListener("click", withBusy(rb, async ()=>{
      if (!(await confirmBox("Remove this note?", custFullRole() ? "It is hidden from the notes, but kept in the history with your name and the time." : "It is hidden from the notes. The office keeps it in the history.", "Remove", true))) return;
      await changeNote(j, n, {removed:true});
    }));
    r.appendChild(ab);
  }
  /* Edited notes (owner, Dec 2026): old versions are office-only; others see the current text and the "edited" mark only. */
  if (vers.length && custFullRole()) r.appendChild(historyToggle(()=>{ const w = el(`<div class="stack tight"></div>`); vers.slice().reverse().forEach(v=> w.appendChild(el(`<div class="note old"><div class="meta">${esc(v.by||"")} · ${esc(fmtDate(v.at))} · replaced by ${esc(v.replacedBy||"?")} ${esc(fmtDate(v.replacedAt))}</div><div style="white-space:pre-wrap">${esc(v.text)}</div></div>`))); return w; }, vers.length));
  return r;
}
async function changeNote(j, n, ch){
  if (!(await freshJob(j, OPEN_STATUSES))) return;
  if (!jobGate(j, can.note)) return;
  /* Re-read the note: an edit made on another device must end up in the versions, not be lost. */
  try{ const snap = await db.doc("jobs/"+j.id+"/notes/"+n.id).get(); if (!snap || !snap.exists){ toast("This note no longer exists.", "bad"); renderMain(); return; } const d = snap.data()||{}; Object.keys(n).forEach(k=>{ if (k!=="id") delete n[k]; }); Object.assign(n, d); }
  catch(e){ console.error(e); toast("Couldn't check the latest version of this note. Try again.", "bad"); return; }
  if (n.removed){ toast("This note was already removed on another device.", "bad"); renderMain(); return; }
  if (n.byId!==S.userId){ toast("Only the person who wrote this note can change it.", "bad"); return; }
  const who = me()?.name||"";
  const patch = ch.removed ? {removed:true, removedAt:now(), removedBy:who, removedById:S.userId}
    : {text:ch.text, editedAt:now(), editedBy:who, versions:objList(n.versions).concat([{text:n.text, at:n.editedAt||n.at, by:n.editedBy||n.by, replacedAt:now(), replacedBy:who}])};
  if (!(await writeDoc("jobs/"+j.id+"/notes/"+n.id, patch, true))) return;
  Object.assign(n, patch);
  await logEvent(j.id, "note", {note: ch.removed ? `Note removed by ${who} (kept in history)` : `Note edited by ${who} (old text kept in history)`});
  toast(ch.removed ? "Note removed. It stays in the history." : "Note updated."); renderMain();
}
/* Stacked box with a prefilled text field. Resolves to the trimmed text, or null if cancelled. */
function textBox(title, value, okLabel){
  return new Promise(res=>{
    const b = el(`<form>${modalHead(title)}<div class="field"><label>Text *</label><textarea name="r"></textarea></div><div class="mf"><button type="button" class="btn" data-no>Cancel</button><button class="btn primary">${esc(okLabel||"Save")}</button></div></form>`);
    b.r.value = value||"";
    const ov = el(`<div class="overlay" role="dialog" aria-modal="true"></div>`); const box = el(`<div class="modal"></div>`);
    box.appendChild(b); ov.appendChild(box);
    let done = false; const finish = v=>{ if (done) return; done = true; ov.remove(); res(v); };
    ov._cancel = ()=>finish(null);
    $$("[data-close]", b).forEach(x=>x.addEventListener("click", ()=>finish(null)));
    $("[data-no]", b).addEventListener("click", ()=>finish(null));
    b.noValidate = true; b.addEventListener("submit", e=>{ e.preventDefault(); const v = b.r.value.trim(); if (!v){ fieldErr(b.r, "Type the text first."); return; } finish(v); });
    $("#overlays").appendChild(ov);
    setTimeout(()=>b.r.focus(), 20);
  });
}
function jobNotes(j, s){
  const editable = can.note(j);
  const wrap = el(`<div class="card"><div class="card-h"><div><h3>Notes</h3><div class="hint">Anything worth recording: what the customer reported, what you found, wind, odd details. Time-stamped. Private to the trade team.</div></div></div>
    ${editable?`<div class="stack" id="nbox"><textarea class="in" id="nt" name="note" placeholder="Type a note…"></textarea>${custFullRole()?`<div class="hint">Describe the work. Don't type customer names, phone numbers or gate codes here — use the customer's fields.</div>`:""}<div class="row between wrap"><span></span><button class="btn primary" id="add">${icon("plus","sm")} Add note</button></div></div><hr class="sep">`:""}
    <div class="stack tight" id="list"></div></div>`);
  const list = $("#list", wrap);
  const live = liveNotes(s), removed = objList(s.notes).filter(n=>n.removed);
  if (!live.length) list.innerHTML = `<div class="hint">No notes yet.</div>`;
  live.forEach(n=> list.appendChild(noteEl(j, n, editable)));
  if (removed.length) wrap.appendChild(historyToggle(()=>{ const w = el(`<div class="stack tight"></div>`); removed.forEach(n=> w.appendChild(el(`<div class="note old struck"><div class="meta">${esc(n.by)} · ${esc(fmtDate(n.at))} · removed by ${esc(n.removedBy||"?")} ${esc(fmtDate(n.removedAt))}</div><div style="white-space:pre-wrap">${esc(removedNoteText(n))}</div></div>`))); return w; }, removed.length));
  if (editable){
    const ta = $("#nt", wrap);
    const bar = addBar({textarea:ta});
    $("#nbox", wrap).insertBefore(bar.node, ta.nextSibling);
    autoDraft($("#nbox", wrap), {jobId:j.id, name:"note", noConflict:true}); /* offline round 1: the note text is kept until added */
    const addBtn = $("#add", wrap);
    addBtn.addEventListener("click", withBusy(addBtn, async ()=>{
      const text = ta.value.trim(); const pend = bar.pending();
      if (!text && !pend.length){ fieldErr(ta, "Type a note or add something first."); return; }
      if (!(await freshJob(j, OPEN_STATUSES))) return;
      if (!jobGate(j, can.note)) return;
      const up = await saveAttachments(pend);
      if (up.failed){ toast(`${up.failed} file(s) couldn't be uploaded. Nothing was saved — your note is still here.`, "bad"); return; }
      const rec = {text, by:me()?.name||ROLE_LABELS[S.role], byId:S.userId, at:now()};
      if (up.saved.length) rec.attachments = up.saved;
      /* Fixed id per note (kept across retries and in the draft): a late write is found, never saved twice. */
      const cr = await createOnce($("#nbox", wrap), "note", "n", "jobs/"+j.id+"/notes", rec, false, false, {what:"a new note", btn:"“Add note”"}); if (!cr.ok) return;
      const stored = cr.existed && cr.data ? cr.data : rec, newer = !!cr.diff?.length;
      const id = cr.id; if (!liveNotes(sub(j.id)).some(x=>x.id===id)) sub(j.id).notes.unshift(Object.assign({id}, stored));
      /* W1: the earlier try is what is stored. Newer changes stay in the form (not cleared) — Save adds them as a new note. */
      if (!newer){ ta.value = ""; bar.clear(); draftDone($("#nbox", wrap)); }
      const target = isField() ? {toRole:"supervisor", jobId:j.id} : (j.technicianId?{toUser:j.technicianId, jobId:j.id}:null);
      if (target) await notify(`${stored.by||rec.by} added a note on ${j.refNumber}.`, target);
      if (newer){ if (list.firstElementChild?.classList.contains("hint")) list.firstElementChild.remove(); list.prepend(noteEl(j, Object.assign({id}, stored), editable)); return; }
      if (!cr.existed) toast("Note added."); renderMain();
    }));
  }
  return wrap;
}
function setupDictation(btn, ta){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR){ btn.disabled = true; btn.title = "Dictation isn't supported in this browser."; return; }
  let rec = null, on = false;
  btn.addEventListener("click", ()=>{
    if (on){ rec && rec.stop(); return; }
    try{
      rec = new SR(); rec.lang = navigator.language || "en-CA"; rec.interimResults = true; rec.continuous = true;
      const base = ta.value ? ta.value.trim()+" " : "";
      rec.onresult = ev=>{ let t = ""; for (const r of ev.results) t += r[0].transcript; ta.value = base + t; };
      rec.onerror = ev=>{ toast(ev.error==="not-allowed"?"Microphone access was blocked.":"Dictation stopped.","bad"); };
      rec.onend = ()=>{ on=false; btn.innerHTML = icon("mic","sm")+" Dictate"; btn.classList.remove("danger"); };
      rec.start(); on = true; btn.innerHTML = icon("mic","sm")+" Listening… tap to stop"; btn.classList.add("danger");
    }catch(e){ toast("Dictation couldn't start.","bad"); }
  });
}

/* ---- media ---- */
function thumb(m){
  const isVid = (m.contentType||"").startsWith("video");
  const src = safeUrl(m.url, isVid?"media":"img");
  const t = el(`<div class="thumb">${!src?`<div class="empty" style="padding:18px 6px">${icon("image")}<div class="tiny">Can't show this file</div></div>`:isVid?`<video src="${esc(src)}" muted></video>`:`<img src="${esc(src)}" alt="${esc(m.category||"photo")}" loading="lazy">`}<span class="cap">${esc(m.category||"Photo")}</span></div>`);
  t.addEventListener("click", ()=>openLightbox(m)); return t;
}
function jobMedia(j, s){
  const editable = can.fieldWork(j);
  const wrap = el(`<div class="card"><div class="card-h"><div><h3>Photos &amp; video</h3><div class="hint">Before / after, nameplates, issues found. Tap a photo to view it full size.</div></div></div>
    ${editable?`<div class="row wrap"><select class="in" id="cat" style="width:auto">${MEDIA_CATS.map(c=>`<option>${c}</option>`).join("")}</select><input class="in" id="capt" placeholder="Caption (optional)" style="flex:1;min-width:160px"><label class="btn primary">${icon("camera","sm")} Add photo / video<input type="file" accept="image/*,video/*" capture="environment" multiple hidden></label></div><hr class="sep">`:""}
    <div class="thumbs" id="g"></div></div>`);
  const g = $("#g", wrap);
  if (!s.media.length) g.outerHTML = `<div class="hint">No photos yet.</div>`;
  s.media.forEach(m=>g.appendChild(thumb(m)));
  const fileIn = $("input[type=file]", wrap);
  fileIn?.addEventListener("change", async ev=>{
    const files = Array.from(ev.target.files||[]); if (!files.length) return;
    if (fileIn.dataset.busy){ return; }
    /* Read category and caption once, before any await, so every file in this batch gets the same values. */
    const category = $("#cat", wrap).value, caption = $("#capt", wrap).value.trim();
    const label = fileIn.closest("label"); fileIn.dataset.busy = "1"; fileIn.disabled = true; label?.setAttribute("aria-disabled","true"); if (label) label.style.opacity = ".45";
    let added = 0;
    markActionStart(); BUSY_N++; ACTION_N++;
    try{
      /* Same account check as every other action: a turned-off or deleted account must not add files. */
      if (!(await requireMe()) || !soloGate(j)) return;
      if (!can.fieldWork(j)){ toast("You can't add photos to this job.","bad"); render(); return; }
      if (!(await freshJob(j, OPEN_STATUSES))) return;
      if (!jobGate(j)) return;
      toast(`Uploading ${files.length} file(s)…`);
      for (const file of files){
        const up = await uploadFile(file); if (!up) continue;
        if (!(await jobWriteOk(j))) break; /* R39e W3 */
        const rec = {url:up.url, assetId:up.assetId, category, caption, contentType:file.type, at:now(), by:me()?.name||"", byId:S.userId};
        const id = await addDoc("jobs/"+j.id+"/media", rec, `Couldn't save “${file.name}”.`); if (!id) continue;
        sub(j.id).media.unshift(Object.assign({id}, rec)); added++;
      }
      if (added && isField()) await notify(`${me()?.name} added ${added} photo(s) on ${j.refNumber}.`, {toRole:"supervisor", jobId:j.id});
      if (added===files.length) toast("Added.");
      else if (added) toast(`Added ${added} of ${files.length} file(s). The others were not saved.`, "bad");
      else toast("Nothing was added.", "bad");
      if (added) renderMain();
    }catch(e){ console.error(e); toast("Something went wrong. Check the result before trying again.", "bad"); }
    finally{ BUSY_N--; delete fileIn.dataset.busy; fileIn.disabled = false; fileIn.value = ""; label?.removeAttribute("aria-disabled"); if (label) label.style.opacity = ""; }
  });
  return wrap;
}

/* ---- leak test ---- */
/* Leak result: only an explicit "Pass" counts as OK. Fail, Inconclusive or an unknown result is never shown as green. */
function leakResultKind(lt){
  if (!lt || lt.status!=="completed") return null;
  const r = String(lt.result||"");
  if (/^\s*pass/i.test(r)) return "pass";
  if (/fail/i.test(r)) return "fail";
  if (/inconclusive/i.test(r)) return "inconclusive";
  return "unknown";
}
/* The latest COMPLETED result across the current test and the history (history is kept in the order it was replaced).
   "Skipped" or "not recorded" never replaces a completed result — only a new completed result does. */
function effectiveLeak(j){
  const all = (Array.isArray(j.leakHistory) ? j.leakHistory : []).concat(j.leakTest ? [j.leakTest] : []);
  for (let i = all.length-1; i>=0; i--) if (all[i] && all[i].status==="completed") return all[i];
  return null;
}
/* true when the effective result is Fail / Inconclusive / unknown (anything but an explicit Pass). */
const leakNotPassed = j=>{ const k = leakResultKind(effectiveLeak(j)); return !!k && k!=="pass"; };
const LEAK_SKIP_BLOCKED = "A failed or inconclusive leak test needs a passing re-test or a red tag.";
/* Shows the effective result: a Fail / Inconclusive that was later "skipped" or cleared still shows as not OK.
   currentOnly: show just the current entry (the Leak tab shows the effective result in its own callout). */
function leakChip(j, currentOnly){
  const cur = j.leakTest||{status:"not_set"};
  const eff = currentOnly ? null : effectiveLeak(j);
  const useEff = !!eff && cur.status!=="completed" && leakResultKind(eff)!=="pass";
  const lt = useEff ? eff : cur;
  if (lt.status==="completed"){
    const k = leakResultKind(lt); const cls = k==="pass"?"ok":k==="fail"?"bad":"warn";
    const tagged = k!=="pass" && jobHazards(j).length>0;
    return `<div class="callout ${cls}">${icon(k==="pass"?"droplet":"alert")}<div><b>${esc(lt.result||"Result not recorded")}</b>${tagged?` <span class="pill bad">Appliance red-tagged</span>`:""}${k!=="pass"?`<div><b>Not OK —</b> ${k==="fail"?"a leak was found.":"the result needs a re-check."}</div>`:""}${useEff?`<div class="hint">Current entry: ${esc(leakSummary(cur))}. The last completed result still counts until a passing re-test is recorded.</div>`:""}<div class="hint">${esc(lt.method||"")}${lt.notes?" — "+esc(lt.notes):""}</div><div class="tiny faint">${esc(lt.by||"")} · ${esc(fmtDate(lt.at))}</div></div></div>`;
  }
  if (lt.status==="skipped") return `<div class="callout" style="--c:var(--slate)">${icon("droplet")}<div><b>Skipped</b>${lt.reason?` — ${esc(lt.reason)}`:""}<div class="tiny faint">${esc(lt.by||"")} · ${esc(fmtDate(lt.at))}</div></div></div>`;
  return `<div class="callout ${leakRelevant(j)?"warn":""}">${icon("droplet")}<div><b>Not recorded yet</b><div class="hint">${leakRelevant(j)?"Recommended for this job (gas work or new installation).":"Optional for this job — record it or skip it."}</div></div></div>`;
}
function leakSummary(lt){ return !lt || lt.status==="not_set" ? "not recorded" : lt.status==="skipped" ? `skipped (${lt.reason||"no reason"})` : (lt.result||"completed"); }
/* Build the patch that replaces the leak test and keeps the previous one in leakHistory. */
function leakPatch(j, next){
  const prev = j.leakTest;
  const hist = Array.isArray(j.leakHistory) ? j.leakHistory.slice() : [];
  if (prev && prev.status && prev.status!=="not_set") hist.push(Object.assign({}, prev, {replacedAt:now(), replacedBy:me()?.name||""}));
  return {leakTest:next, leakHistory:hist};
}
function jobLeak(j){
  /* Locked while in review or closed: a re-test has to be recorded before submitting. */
  const locked = !EDITABLE_READING_STATUSES.includes(j.status);
  const editable = can.fieldWork(j) && !locked; const lt = j.leakTest||{status:"not_set"};
  const skipBlocked = leakNotPassed(j) && !jobHazards(j).length;
  const eff = effectiveLeak(j);
  const hist = Array.isArray(j.leakHistory) ? j.leakHistory : [];
  const wrap = el(`<div class="card"><div class="card-h"><div><h3>Leak test</h3><div class="hint">Record it or skip it with a reason. A Fail or Inconclusive result stops the job from closing until a passing re-test is recorded or the appliance is red-tagged.</div></div></div>${leakChip(j, true)}
    ${lt.status!=="completed" && eff && leakNotPassed(j)?`<div class="callout bad mt">${icon("alert","sm")}<div><b>Last completed result: ${esc(eff.result||"not recorded")}</b> (${esc(fmtDate(eff.at))}). It still counts until a passing re-test is recorded${jobHazards(j).length?" — the appliance is red-tagged.":" or the appliance is red-tagged."}</div></div>`:""}
    ${locked && !isClosed(j)?`<div class="callout mt">${icon("lock","sm")}<div>The leak test is locked while the job is in review. The owner, a Team Leader or the job's named supervisor can send it back if a re-test is needed.</div></div>`:""}
    <div class="actionbar mt" id="a"></div>
    ${hist.length?`<h4 class="mt2" style="margin-bottom:6px">Earlier results</h4><div class="stack tight">${hist.slice().reverse().map((h,i)=>`<div class="note" data-lh="${i}"><div class="meta">${esc(h.by||"")} · ${esc(fmtDate(h.at))} · replaced ${esc(fmtDate(h.replacedAt))}${h.replacedBy?" by "+esc(h.replacedBy):""}</div>${esc(leakSummary(h))}${h.method?" · "+esc(h.method):""}${h.notes?" — "+esc(h.notes):""}</div>`).join("")}</div>`:""}</div>`);
  { const al = attListEl(lt.attachments); if (al) $("#a", wrap).before(al); }
  hist.slice().reverse().forEach((h,i)=>{ const al = attListEl(h.attachments); const box = $(`[data-lh="${i}"]`, wrap); if (al && box) box.appendChild(al); });
  const a = $("#a", wrap);
  if (editable && lt.status==="not_set"){
    const c = el(`<button class="btn primary">${icon("droplet","sm")} Record leak test</button>`); c.addEventListener("click", ()=>leakForm(j));
    const s = el(`<button class="btn" ${skipBlocked?"disabled":""}>Skip</button>`); s.addEventListener("click", ()=>leakSkip(j));
    a.append(c, s);
    if (skipBlocked) a.appendChild(el(`<span class="hint">${esc(LEAK_SKIP_BLOCKED)}</span>`));
  } else if (editable){
    const r = el(`<button class="btn sm">${icon("undo","sm")} Change</button>`);
    r.addEventListener("click", withBusy(r, async ()=>{
      if (!(await confirmBox("Change the leak test?", `The current result (${leakSummary(lt)}) will be moved to “Earlier results” and logged in the timeline. You then record a new result or skip.`, "Change"))) return;
      if (!(await freshJob(j, EDITABLE_READING_STATUSES))) return;
      if (!jobGate(j)) return;
      const before = leakSummary(j.leakTest);
      const patch = leakPatch(j, {status:"not_set"});
      if (!(await jobWriteOk(j))) return; /* R39e W3 */
      if (!(await writeDoc("jobs/"+j.id, patch, true))) return;
      Object.assign(j, patch);
      await logEvent(j.id, "leak", {note:`Leak test result cleared for a new entry (was: ${before})`});
      toast("Previous result kept in the history. Record a new result or skip."); renderMain();
    }));
    a.appendChild(r);
  }
  return wrap;
}
/* Offline round 1: what the job's leak test record was when a leak form was opened (a kept draft notes a change since). */
const leakStamp = j=> JSON.stringify([String(j?.leakTest?.status||""), String(j?.leakTest?.at||"")]);
function leakForm(j){
  const b = el(`<form>${modalHead("Record leak test", j.refNumber)}
    <div class="field"><label>Result *</label><select name="result"><option>Pass — no leak detected</option><option>Fail — leak detected</option><option>Inconclusive — re-check needed</option></select></div>
    <div class="field mt"><label>Method</label><select name="method"><option>Soap / bubble solution</option><option>Electronic gas detector</option><option>Pressure hold (manometer)</option><option>Nitrogen pressure test</option><option>Other</option></select></div>
    <div class="field mt"><label>Details</label><textarea name="notes" placeholder="Pressure held, duration, fittings checked…"></textarea></div>
    <div class="field mt" data-bar><label>Add photos, video, audio or files (optional)</label></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`);
  const bar = addBar({textarea:b.notes}); $("[data-bar]", b).appendChild(bar.node);
  showModal(b);
  autoDraft(b, {jobId:j.id, name:"leak", safety:["result"], stamp:leakStamp(j)}); /* the result is a safety record: never restored */
  onSubmit(b, async ()=>{
    if (!(await freshJob(j, EDITABLE_READING_STATUSES))){ closeOverlay(); return; }
    if (!jobGate(j)) return;
    const up = await saveAttachments(bar.pending());
    if (up.failed){ toast(`${up.failed} file(s) couldn't be uploaded. Nothing was saved — your entries are still here.`, "bad"); return; }
    const lt = {status:"completed", result:b.result.value, method:b.method.value, notes:b.notes.value.trim(), at:now(), by:me()?.name||""};
    if (up.saved.length) lt.attachments = up.saved;
    const patch = leakPatch(j, lt);
    if (!(await jobWriteOk(j))) return; /* R39e W3 */
    if (!(await writeDoc("jobs/"+j.id, patch, true))) return;
    Object.assign(j, patch);
    await logEvent(j.id, "leak", {note:lt.result});
    const k = leakResultKind(lt);
    if (k==="fail") await notify(`Leak test FAILED on ${j.refNumber}.`, {toRole:"managers", jobId:j.id, level:"safety"});
    else if (k==="inconclusive") await notify(`Leak test INCONCLUSIVE on ${j.refNumber} — re-check needed.`, {toRole:"managers", jobId:j.id, level:"safety"});
    draftDone(b); closeOverlay(); toast("Leak test recorded."); renderMain();
  });
}
function leakSkip(j){
  const b = el(`<form>${modalHead("Skip leak test", j.refNumber)}<div class="field"><label>Reason *</label><input name="reason" required placeholder="e.g. No gas connections touched"></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Skip</button></div></form>`);
  showModal(b);
  autoDraft(b, {jobId:j.id, name:"leakSkip", stamp:leakStamp(j)});
  onSubmit(b, async ()=>{
    const reason = b.reason.value.trim(); if (!reason){ fieldErr(b.reason, "Give a reason for skipping the leak test."); return; }
    if (!(await freshJob(j, EDITABLE_READING_STATUSES))){ closeOverlay(); return; }
    if (!jobGate(j)) return;
    if (!(await freshHazards({noRender:true}))) return;
    if (leakNotPassed(j) && !jobHazards(j).length){ toast(LEAK_SKIP_BLOCKED, "bad"); closeOverlay(); renderMain(); return; }
    const lt = {status:"skipped", reason, at:now(), by:me()?.name||""};
    const patch = leakPatch(j, lt);
    if (!(await jobWriteOk(j))) return; /* R39e W3 */
    if (!(await writeDoc("jobs/"+j.id, patch, true))) return;
    Object.assign(j, patch);
    await logEvent(j.id, "leak", {note:"Leak test skipped: "+reason});
    d12Send("leakskip_"+j.id+"_"+tsId(lt.at), `SAFETY: leak test SKIPPED on ${j.refNumber} by ${lt.by||"?"}. Open the job to see the reason.`, j); /* D12 (c), not awaited */
    draftDone(b); closeOverlay(); toast("Leak test skipped."); renderMain();
  });
}

/* ---- materials ---- */
/* Receipts open inside the app: photos in the lightbox, PDFs as a short-lived blob: URL. No data: links. */
function receiptKind(u){
  const s = String(u??"").trim();
  if (/^data:/i.test(s)) return /^data:image\//i.test(s) && safeUrl(s, "img") ? "img" : /^data:application\/pdf[;,]/i.test(s) ? "pdf" : null;
  return safeUrl(s, "href") ? "link" : null;
}
function dataUrlToBlob(u){
  const m = /^data:([^;,]*)((?:;[^;,]*)*?)(;base64)?,(.*)$/is.exec(String(u||""));
  if (!m) return null;
  try{
    const raw = m[3] ? atob(m[4]) : decodeURIComponent(m[4]);
    const a = new Uint8Array(raw.length); for (let i=0; i<raw.length; i++) a[i] = raw.charCodeAt(i) & 255;
    return new Blob([a], {type:m[1]||"application/octet-stream"});
  }catch(e){ console.error(e); return null; }
}
function openReceipt(m){
  const u = m.receiptUrl, k = receiptKind(u);
  const lb = ()=>openLightbox({url:u, category:"Receipt", caption:m.description, by:m.by, at:m.at, contentType:"image/*"});
  if (k==="img" || (k==="link" && /^image\//i.test(m.receiptType||""))) return lb();
  if (k==="pdf"){
    const blob = dataUrlToBlob(u); if (!blob){ toast("This receipt can't be opened.","bad"); return; }
    const b = URL.createObjectURL(blob);
    const w = window.open(b, "_blank");
    setTimeout(()=>URL.revokeObjectURL(b), 60000);
    if (!w) toast("The browser blocked the new tab. Allow pop-ups to view the PDF.","bad");
    return;
  }
  if (k==="link"){ window.open(safeUrl(u, "href"), "_blank", "noopener,noreferrer"); return; }
  toast("This receipt can't be opened here.","bad");
}
const lineTotal = m=> Number(m.qty ?? 1)*Number(m.unitCost||0);
function expensePill(s){ const map = {approved:["ok","Approved"], rejected:["bad","Rejected"], clarify:["warn","Question"], pending:["slate","Pending"]}; const k = s||"pending"; const m = Object.hasOwn(map, k) ? map[k] : ["slate", String(k)]; return `<span class="pill ${esc(m[0])}">${esc(m[1])}</span>`; }
function jobMaterials(j, s){
  const editable = can.fieldWork(j);
  const total = s.materials.reduce((n,m)=>n+lineTotal(m),0);
  const wrap = el(`<div class="card"><div class="card-h"><div><h3>Materials &amp; expenses</h3><div class="hint">Parts used and anything bought for this job. Goes to accounting for approval.</div></div>${editable?`<button class="btn primary" id="add">${icon("plus","sm")} Add</button>`:""}</div><div id="t"></div>
    ${s.materials.length?`<div class="row between mt"><span class="hint">${s.materials.length} item(s)</span><b class="mono">${money(total)}</b></div>`:""}</div>`);
  $("#add", wrap)?.addEventListener("click", ()=>materialForm(j));
  const t = $("#t", wrap);
  if (!s.materials.length){ t.innerHTML = `<div class="hint">Nothing logged yet.</div>`; return wrap; }
  s.materials.forEach(m=>{
    const r = el(`<div class="note" style="margin-bottom:8px"><div class="row between wrap"><div><b>${esc(m.description)}</b><div class="hint">${esc(m.qty)} × ${money(m.unitCost)} · ${esc(m.source||"")}${m.receiptUrl?(receiptKind(m.receiptUrl)?` · <button type="button" class="btn ghost sm" data-rc>${icon("receipt","sm")} View receipt</button>`:` · receipt stored (can't be opened here)`):""}</div></div><div class="row"><b class="mono">${money(lineTotal(m))}</b>${expensePill(m.status)}</div></div></div>`);
    $("[data-rc]", r)?.addEventListener("click", ()=>openReceipt(m));
    { const al = attListEl(m.attachments); if (al) r.appendChild(al); }
    if (m.status==="clarify"){
      r.appendChild(el(`<div class="callout warn" style="margin-top:8px">${icon("message","sm")}<div><b>${esc(m.decidedBy||"Accounting")} asks:</b> ${esc(m.clarifyMsg||"")}</div></div>`));
      if ((isField() && j.technicianId===S.userId) || S.role==="owner"){
        const rep = el(`<div class="row mt"><input class="in" placeholder="Your answer…"><button class="btn primary sm">Reply</button></div>`);
        const repBtn = $("button", rep);
        repBtn.addEventListener("click", withBusy(repBtn, async ()=>{
          const v = $("input", rep).value.trim(); if (!v){ fieldErr($("input", rep), "Type your answer first."); return; }
          if (!(await freshJob(j))) return;
          if (!jobGate(j, x=> (isField() && x.technicianId===S.userId) || S.role==="owner")) return;
          const patch = {status:"pending", reply:v, repliedAt:now()};
          if (!(await writeDoc("jobs/"+j.id+"/materials/"+m.id, patch, true))) return;
          Object.assign(m, patch);
          await notify(`${me()?.name} answered your question about “${m.description}” on ${j.refNumber}.`, {toRole:"accountant", jobId:j.id});
          toast("Reply sent to accounting."); renderMain();
        }));
        r.appendChild(rep);
      }
    }
    if (m.reply && m.status!=="clarify") r.appendChild(el(`<div class="hint" style="margin-top:6px">Tech reply: ${esc(m.reply)}</div>`));
    t.appendChild(r);
  });
  return wrap;
}
/* Owner, Dec 16 2026: an expense holds at most 7 attachments (new and replace; the receipt is apart). The rules refuse more
   (server/rules/45-jobsubs.rules subs_matFilesOk). A replace (expLateChoice) writes the list this form saved. */
const EXP_MAX_ATT = 7, EXP_MAX_MSG = "At most 7 attachments on an expense.";
function materialForm(j){
  const b = el(`<form>${modalHead("Add material or expense", j.refNumber)}
    <div class="grid g2"><div class="field" style="grid-column:1/-1"><label>Description *</label><datalist id="vanlist">${vanItems(S.userId).filter(i=>!i.removed).map(i=>`<option value="${esc(i.name)}">`).join("")}</datalist><input name="description" list="vanlist" required placeholder="e.g. Flame sensor, 1/2&quot; gas cock"></div>
    <div class="field"><label>Quantity</label><input name="qty" type="number" min="0" step="0.01" value="1"></div>
    <div class="field"><label>Unit cost ($)</label><input name="unitCost" type="number" min="0" step="0.01" value="0"></div>
    <div class="field"><label>Source</label><select name="source"><option>Van stock</option><option>Supplier purchase</option><option>Customer-supplied</option></select></div>
    <div class="field"><label>Receipt photo</label><input type="file" name="receipt" accept="image/*,application/pdf"></div>
    <div class="field" style="grid-column:1/-1" data-bar><label>More photos, video, audio, files or text (optional)</label></div></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`);
  const bar = addBar({max:EXP_MAX_ATT, maxMsg:EXP_MAX_MSG}); $("[data-bar]", b).appendChild(bar.node);
  showModal(b);
  autoDraft(b, {jobId:j.id, name:"material", noConflict:true}); /* offline round 1 (the receipt file is not kept) */
  onSubmit(b, async ()=>{
    /* W6: an earlier try already saved this expense — only the choice shown in the form (never a second expense). */
    if (b._expLate){ toast("Choose “Replace earlier expense” or “Keep earlier and discard this”.", "bad"); return; }
    const description = b.description.value.trim(); if (!description){ fieldErr(b.description, "Enter a description."); return; }
    const qty = parseNum(b.qty.value===""?"1":b.qty.value, false), unitCost = parseNum(b.unitCost.value===""?"0":b.unitCost.value, false);
    if (qty===null || b.qty.validity.badInput){ fieldErr(b.qty, "Quantity must be a number, 0 or more."); return; }
    if (b.unitCost.validity.badInput){ fieldErr(b.unitCost, "Unit cost must be a number, 0 or more."); return; }
    if (unitCost===null){ fieldErr(b.unitCost, "Unit cost must be a number, 0 or more."); return; }
    if (b.qty.validity.stepMismatch){ fieldErr(b.qty, "Quantity: use at most 2 decimal places."); return; }
    if (b.unitCost.validity.stepMismatch){ fieldErr(b.unitCost, "Unit cost: use at most 2 decimal places (cents)."); return; }
    if (bar.pending().length > EXP_MAX_ATT){ toast(EXP_MAX_MSG, "bad"); return; }
    if (!(await freshJob(j, OPEN_STATUSES))){ closeOverlay(); return; }
    if (!jobGate(j)) return;
    const file = b.receipt.files[0]; let up = {url:null, assetId:null};
    /* The receipt uploaded by an earlier try of this form is reused (never uploaded twice, same record content). */
    if (file){ up = b._rcpt && b._rcpt.file===file ? b._rcpt.up : await uploadFile(file); if (!up) return; b._rcpt = {file, up}; }
    const more = await saveAttachments(bar.pending());
    if (more.failed){ toast(`${more.failed} file(s) couldn't be uploaded. Nothing was saved — your entries are still here.`, "bad"); return; }
    const rec = {description, qty, unitCost, source:b.source.value, receiptUrl:up.url, receiptAssetId:up.assetId, receiptType:file?String(file.type||""):null, status:"pending", by:me()?.name||"", byId:S.userId, at:now()};
    if (more.saved.length) rec.attachments = more.saved;
    const EXP_KEYS = ["description","qty","unitCost","source","receiptUrl","receiptType","attachments"];
    if (!(await jobWriteOk(j))) return; /* R39e W3 */
    const cr = await createOnce(b, "material", "m", "jobs/"+j.id+"/materials", rec, false, false, {what:"a new expense", keys:EXP_KEYS,
      newerMsg:"An earlier try already saved this expense. Your newer changes were NOT saved yet — they are still in the form. Choose below."}); if (!cr.ok) return;
    const stored = cr.existed && cr.data ? cr.data : rec;
    const id = cr.id; if (!sub(j.id).materials.some(x=>x.id===id)) sub(j.id).materials.unshift(Object.assign({id}, stored));
    /* W1: accounting is told about the expense actually stored. */
    await notify(`New expense on ${j.refNumber}: ${stored.description} (${money(lineTotal(stored))}).`, {toRole:"accountant", jobId:j.id});
    if (cr.diff?.length){ b._rcpt = null; expLateChoice(b, j, cr.id, stored, rec); return; } /* W6: replace the earlier expense, or keep it */
    draftDone(b); closeOverlay(); if (!cr.existed) toast("Saved and sent to accounting."); renderMain();
  });
}

/* W6: an earlier try of a new expense arrived and this try differs. Never a second expense: still pending (not decided) →
   "Replace earlier expense" (fresh re-read, still pending, then the newer values are written over it, the old values kept in
   its history, accounting told) or "Keep earlier and discard this". Already decided → say so; the form text stays. */
const EXP_DECIDED = {approved:"approved", rejected:"rejected", clarify:"questioned by accounting"};
function expLateChoice(b, j, mid, stored, rec){
  $("[data-explate]", b)?.remove(); b._expLate = true;
  const saveB = b.querySelector(".mf .btn.primary"); if (saveB) saveB.hidden = true;
  const decided = st=> (st||"pending")!=="pending";
  const box = el(`<div class="callout bad mt" data-explate role="alert">${icon("alert","sm")}<div style="flex:1"></div></div>`);
  const body = $("div", box);
  const showDecided = st=>{ body.innerHTML = `<b>The earlier expense was already ${esc(EXP_DECIDED[st]||st)} — talk to accounting.</b><div class="hint">Your newer entries are still in this form (not saved).</div>`; };
  if (decided(stored.status)) showDecided(stored.status);
  else {
    body.innerHTML = `<b>An earlier try already saved this expense (${esc(stored.description||"")}, ${esc(money(lineTotal(stored)))}). Your newer entries are NOT saved.</b><div class="row wrap mt"><button type="button" class="btn primary sm" data-exprep>Replace earlier expense</button><button type="button" class="btn sm" data-expkeep>Keep earlier and discard this</button></div>`;
    const rb = $("[data-exprep]", box), kb = $("[data-expkeep]", box);
    rb.setAttribute("data-online", ""); /* replacing a saved expense: online only (OFFLINE-PLAN) */
    kb.addEventListener("click", ()=>{ draftDone(b); closeOverlay(); toast("The earlier expense is kept. This one was discarded."); renderMain(); });
    rb.addEventListener("click", withBusy([rb, kb], async ()=>{
      if (needSignal()) return;
      if (!(await freshJob(j, OPEN_STATUSES))){ closeOverlay(); return; }
      if (!jobGate(j)) return;
      const path = "jobs/"+j.id+"/materials/"+mid;
      const at = now(), who = me()?.name||"";
      const mkPatch = cur=>{ const patch = {}; EXP_KEYS_REPL.forEach(k=>{ patch[k] = rec[k] ?? null; });
        patch.history = objList(cur.history).concat([{at, by:who, byId:S.userId||null, replaced:EXP_KEYS_REPL.reduce((o,k)=>{ o[k] = cur[k] ?? null; return o; }, {})}]);
        patch.updatedAt = at; patch.updatedBy = who; return patch; };
      let cur = null, patch = null;
      if (typeof db.runTransaction==="function"){
        /* The database can check "still pending" and write in one step (no race with accounting's decision). */
        let why = null;
        try{
          await writeLimit(db.runTransaction(async t=>{
            why = null; cur = null; patch = null;
            const ref = db.doc(path), snap = await t.get(ref);
            if (!snap || !snap.exists){ why = "gone"; return; }
            const d = snap.data()||{}; if (decided(d.status)){ why = "decided"; cur = d; return; }
            cur = d; patch = mkPatch(d); t.update(ref, patch);
          }));
        }catch(e){ console.error(e); toast("Couldn't replace the earlier expense (no answer from the server). Check the job's materials before trying again.", "bad"); return; }
        if (why==="gone"){ toast("The earlier expense no longer exists. Nothing was changed.", "bad"); return; }
        if (why==="decided"){ showDecided(cur.status); return; }
      } else {
        /* No transactions: re-read, then write. A ~1 second window remains in which accounting could decide the expense
           between the read and the write (OFFLINE-PLAN, platform limits). */
        try{ const snap = await db.doc(path).get();
          if (snap && snap.metadata && snap.metadata.fromCache){ toast("Couldn't read the earlier expense from the server (only a copy on this phone). Try again when you have signal — nothing was changed.", "bad"); return; }
          cur = snap && snap.exists ? (snap.data()||{}) : null; }
        catch(e){ console.error(e); toast("Couldn't read the earlier expense. Try again — nothing was changed.", "bad"); return; }
        if (!cur){ toast("The earlier expense no longer exists. Nothing was changed.", "bad"); return; }
        if (decided(cur.status)){ showDecided(cur.status); return; }
        patch = mkPatch(cur);
        if (!(await writeDoc(path, patch, true))) return;
      }
      const loc = sub(j.id).materials.find(x=>x.id===mid); if (loc) Object.assign(loc, cur, patch); else sub(j.id).materials.unshift(Object.assign({id:mid}, cur, patch));
      await notify(`Expense updated on ${j.refNumber}: ${patch.description} (${money(lineTotal(Object.assign({}, cur, patch)))}) — replaces “${cur.description||""}” (${money(lineTotal(cur))}).`, {toRole:"accountant", jobId:j.id});
      draftDone(b); closeOverlay(); toast("Earlier expense replaced. Accounting was told."); renderMain();
    }));
  }
  (b.querySelector(".mf") || b).before(box);
}
const EXP_KEYS_REPL = ["description","qty","unitCost","source","receiptUrl","receiptAssetId","receiptType","attachments"];

