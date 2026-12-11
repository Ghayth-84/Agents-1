/* ------------------------------ VAN STOCK ------------------------------
   Each field person keeps a list of the supplies they carry: vanstock/{userId} = {items:[{id, name, status, note, at, removed…}]}.
   Tap & hold (or the ⋯ button) → In stock / Running low / Out — refill / Remove (kept, hidden). Low and Out items form the
   refill list, which the office (owner / supervisor / dispatcher) sees and can mark restocked. Every save re-reads the record. */
const VAN_PRESETS = ["Teflon tape","Gas-rated pipe dope","Leak detector solution","Solder","Flux","Plumber's putty","Self-tapping screws #8","Wood screws","Wire nuts","Zip ties","Foil tape","Silicone","1/2\" black iron fittings","Flare fittings","Condensate tubing","PVC cement & primer","Furnace filters 16x25x1","Flame sensors","Hot surface igniters","Run capacitors","Fuses"];
const VAN_ST = {ok:{label:"In stock", c:"ok"}, low:{label:"Running low", c:"warn"}, out:{label:"Out — refill", c:"bad"}};
const vst = s=> Object.hasOwn(VAN_ST, s) ? VAN_ST[s] : {label:"Unknown status", c:"warn"};
const vanItems = uidx=> objList(S.van && S.van[uidx]).filter(i=>!i.removed);
const vanNeeds = uidx=> vanItems(uidx).filter(i=>i.status==="low" || i.status==="out");
const vanOffice = ()=> ["owner","supervisor","dispatcher"].includes(S.role);
/* Re-read the record, change a copy, save it (whole record), keep it locally. fn(items) returns false to stop. */
async function saveVan(owner, fn){
  let items;
  try{ const snap = await db.doc("vanstock/"+owner).get(); items = snap && snap.exists ? objList((snap.data()||{}).items).map(x=>Object.assign({}, x)) : []; }
  catch(e){ console.error(e); toast("Couldn't check the latest van stock list. Try again.", "bad"); return false; }
  if (fn(items)===false) return false;
  const rec = {items, updatedAt:now(), updatedBy:me()?.name||"", updatedById:S.userId||null};
  if (!(await writeDoc("vanstock/"+owner, rec))) return false;
  S.van[owner] = items;
  return true;
}
function renderVan(){
  const wrap = el(`<div class="calm"></div>`);
  if (!isField()){ /* office view: everyone's refill list */
    wrap.appendChild(el(`<div class="pagehead" style="margin-bottom:0"><div><h1>Van stock</h1><div class="sub">What each technician needs refilled.</div></div></div>`));
    let any = false;
    fieldUsers().forEach(u=>{ const need = vanNeeds(u.id); if (!need.length) return; any = true;
      const sec = el(`<section class="sec"><div class="sech"><h2 style="font-size:17px">${esc(u.name)}</h2><span class="count">${need.length}</span></div><div class="card list"></div></section>`);
      need.forEach(it=>{ const st = vst(it.status);
        const r = el(`<div class="jrow" style="cursor:default"><span class="ltx"><b>${esc(it.name)}</b>${it.note?`<span>${esc(it.note)}</span>`:""}</span><span class="pill ${esc(st.c)}">${esc(st.label)}</span>${vanOffice()?`<button type="button" class="btn sm go">Restocked</button>`:""}</div>`);
        const rb = $("button", r);
        rb?.addEventListener("click", withBusy(rb, async ()=>{
          if (!roleGate(vanOffice(), "Only the office can mark a technician's supplies restocked.")) return;
          const ok = await saveVan(u.id, items=>{ const x = items.find(y=>y.id===it.id && !y.removed); if (!x){ toast("This item was changed on another device.", "bad"); return false; }
            x.history = objList(x.history).concat([{status:x.status, note:x.note||"", at:x.at||null, by:x.by||""}]); Object.assign(x, {status:"ok", at:now(), by:me()?.name||""}); });
          if (!ok){ render(); return; }
          playChime("tap"); toast(`${it.name} restocked for ${firstName(u.name)}.`);
          await notify(`${me()?.name||"The office"} marked ${it.name} restocked for you.`, {toUser:u.id}); render();
        }));
        $(".list", sec).appendChild(r); });
      wrap.appendChild(sec); });
    if (!any) wrap.appendChild(el(`<div class="card">${emptyState("box","No one needs anything refilled.")}</div>`));
    return wrap;
  }
  const mine = S.userId; const items = vanItems(mine); const need = vanNeeds(mine); const f = S.ui.vanF==="need" ? "need" : "all";
  wrap.appendChild(el(`<div class="pagehead" style="margin-bottom:0"><div><h1>Van stock</h1><div class="sub">Your everyday supplies. Tap and hold an item (or ⋯) to change it.</div></div></div>`));
  const head = el(`<div class="row wrap" style="gap:10px"><div class="seg"><button data-f="all" class="${f==="all"?"active":""}">All <span class="faint">${items.length}</span></button><button data-f="need" class="${f==="need"?"active":""}">Refill list <span class="faint">${need.length}</span></button></div>${need.length?`<button type="button" class="btn sm" id="cp">${icon("clipboard","sm")} Copy refill list</button>`:""}</div>`);
  $$("[data-f]", head).forEach(b=>b.addEventListener("click", ()=>{ S.ui.vanF = b.dataset.f; render(); }));
  $("#cp", head)?.addEventListener("click", async ()=>{ const txt = "Refill list — "+(me()?.name||"")+"\n"+need.map(i=>`- ${i.name}${i.note?" ("+i.note+")":""} — ${vst(i.status).label}`).join("\n"); try{ await navigator.clipboard.writeText(txt); toast("Copied — paste it to your supplier or the office."); }catch(e){ toast("Couldn't copy here.","bad"); } });
  const vq = el(`<input class="in lsearch" data-nodraft="1" id="vq" placeholder="Search your supplies…" value="${esc(S.ui.vanQ||"")}" aria-label="Search supplies">`);
  vq.addEventListener("input", ()=>{ S.ui.vanQ = vq.value; const q = vq.value.trim().toLowerCase(); $$(".vanrow", card).forEach(r=>{ r.hidden = !!q && !r.dataset.name.includes(q); }); });
  wrap.append(vq, head);
  const rank = {out:0, low:1, ok:2};
  const list = f==="need" ? need : items.slice().sort((a,b)=>((rank[a.status]??1)-(rank[b.status]??1)) || String(a.name).localeCompare(String(b.name)));
  const card = el(`<div class="card list"></div>`);
  if (!list.length) card.innerHTML = emptyState("box", f==="need"?"Nothing to refill. You're stocked up.":"Your list is empty. Add what you always carry below.");
  list.forEach(it=>{ const st = vst(it.status);
    const r = el(`<div class="jrow vanrow" tabindex="0" data-name="${esc(String(it.name||"").toLowerCase()+" "+String(it.note||"").toLowerCase())}"><span class="vdot ${esc(st.c)}"></span><span class="ltx"><b>${esc(it.name)}</b>${it.note?`<span>${esc(it.note)}</span>`:""}</span>${it.status!=="ok"?`<span class="pill ${esc(st.c)}">${esc(st.label)}</span>`:""}<button type="button" class="btn ghost sm" aria-label="Options for ${esc(it.name)}">${icon("more","sm")}</button></div>`);
    let tmr = null;
    r.addEventListener("pointerdown", e=>{ if (e.target.closest("button")) return; r.classList.add("pressing"); tmr = setTimeout(()=>{ r.classList.remove("pressing"); try{ navigator.vibrate && navigator.vibrate(15); }catch(_){} vanSheet(it, true); }, 450); });
    ["pointerup","pointerleave","pointercancel"].forEach(t=>r.addEventListener(t, ()=>{ clearTimeout(tmr); r.classList.remove("pressing"); }));
    r.addEventListener("contextmenu", e=>e.preventDefault());
    $("button", r).addEventListener("click", ()=>vanSheet(it));
    r.addEventListener("keydown", e=>{ if (e.key==="Enter") vanSheet(it); });
    card.appendChild(r);
  });
  wrap.appendChild(card);
  if (S.ui.vanQ) vq.dispatchEvent(new Event("input"));
  const have = new Set(items.map(i=>String(i.name).toLowerCase()));
  const add = el(`<section class="sec"><div class="sech"><h2 style="font-size:17px">Add supplies</h2></div><div class="card"><div class="taddrow" style="margin-top:0"><input class="in" placeholder="e.g. 3/4&quot; copper elbows" maxlength="80" aria-label="New supply"><button type="button" class="btn primary sm">${icon("plus","sm")} Add</button></div>
    <div class="chips" style="margin-top:12px">${VAN_PRESETS.filter(p=>!have.has(p.toLowerCase())).map(p=>`<button type="button" class="chip" data-p="${esc(p)}">${icon("plus","sm")} ${esc(p)}</button>`).join("")}</div></div></section>`);
  const addItem = async name=>{
    name = String(name||"").trim().slice(0, 80); if (!name){ fieldErr($("input", add), "Type the supply first."); return; }
    if (!roleGate(isField() && S.userId===mine, "Only the technician can change their own van stock.")) return;
    const ok = await saveVan(mine, items=>{ if (items.some(i=>!i.removed && String(i.name).toLowerCase()===name.toLowerCase())){ toast("Already on your list."); return false; }
      items.push({id:uid("v"), name, status:"ok", at:now(), by:me()?.name||""}); });
    if (ok){ playChime("tap"); toast(`${name} added.`); }
    render();
  };
  const ab = $("button.primary", add);
  ab.addEventListener("click", withBusy(ab, ()=>addItem($("input", add).value)));
  $("input", add).addEventListener("keydown", e=>{ if (e.key==="Enter"){ e.preventDefault(); ab.click(); } });
  $$("[data-p]", add).forEach(b=>b.addEventListener("click", withBusy(b, ()=>addItem(b.dataset.p))));
  wrap.appendChild(add);
  return wrap;
}
/* fromPress: opened by a long press. For 500 ms the finger lift (touchend / click) is ignored, so it can't press a
   button in the sheet that just opened under the finger. */
function vanSheet(it, fromPress){
  const mine = S.userId;
  if (fromPress){
    const until = Date.now()+500;
    const eat = e=>{ if (Date.now()>until) return off(); e.preventDefault(); e.stopPropagation(); if (e.type==="click") off(); };
    const off = ()=>{ ["click","touchend","pointerup","mouseup"].forEach(t=>document.removeEventListener(t, eat, true)); };
    ["click","touchend","pointerup","mouseup"].forEach(t=>document.addEventListener(t, eat, {capture:true, passive:false}));
    setTimeout(off, 520);
  }
  const b = el(`<div>${modalHead(it.name, "Currently: "+vst(it.status).label)}
    <div class="stack tight">
      <button type="button" class="btn block vanopt" data-s="ok"><span class="vdot ok"></span> In stock</button>
      <button type="button" class="btn block vanopt" data-s="low"><span class="vdot warn"></span> Running low</button>
      <button type="button" class="btn block vanopt" data-s="out"><span class="vdot bad"></span> Out — needs refill</button>
    </div>
    <div class="field mt"><label for="vn">Note (size, quantity, brand)</label><input id="vn" maxlength="120" placeholder="e.g. need 2 boxes"></div>
    <div class="mf"><button type="button" class="btn danger" id="vrm">${icon("x","sm")} Remove</button><button type="button" class="btn primary" id="vsv">Save note</button></div></div>`);
  $("#vn", b).value = it.note||"";
  showModal(b, {sheet:true, noFocus:true});
  const btns = $$("button.vanopt, #vrm, #vsv", b);
  const upd = async (patch, what)=>{
    if (!roleGate(isField() && S.userId===mine, "Only the technician can change their own van stock.")) return false;
    let before = null;
    const ok = await saveVan(mine, items=>{ const x = items.find(y=>y.id===it.id && !y.removed); if (!x){ toast("This item was changed on another device.", "bad"); return false; }
      before = x.status; x.history = objList(x.history).concat([{status:x.status, note:x.note||"", at:x.at||null, by:x.by||""}]); Object.assign(x, patch, {at:now(), by:me()?.name||""}); });
    if (!ok){ closeOverlay(); render(); return false; }
    closeOverlay(); toast(what); render();
    return before;
  };
  $$(".vanopt", b).forEach(x=>x.addEventListener("click", withBusy(btns, async ()=>{
    const st = x.dataset.s; const before = await upd({status:st, note:$("#vn", b).value.trim()}, `${it.name}: ${VAN_ST[st].label}.`);
    if (before===false) return;
    playChime(st==="ok"?"tap":"message");
    if (st!=="ok" && before==="ok") await notify(`${me()?.name} needs a refill: ${it.name}.`, {toRole:"managers"});
  })));
  $("#vsv", b).addEventListener("click", withBusy(btns, ()=>upd({note:$("#vn", b).value.trim()}, "Note saved.")));
  $("#vrm", b).addEventListener("click", withBusy(btns, async ()=>{
    if (!roleGate(isField() && S.userId===mine, "Only the technician can change their own van stock.")) return;
    if (!(await confirmBox(`Remove ${it.name}?`, "It comes off your van stock list. The record keeps it, with your name and the time.", "Remove", true))) return;
    const ok = await saveVan(mine, items=>{ const x = items.find(y=>y.id===it.id && !y.removed); if (!x){ toast("This item was changed on another device.", "bad"); return false; }
      Object.assign(x, {removed:true, removedAt:now(), removedBy:me()?.name||""}); });
    closeOverlay(); if (ok) toast("Removed (kept in the record)."); render();
  }));
}
