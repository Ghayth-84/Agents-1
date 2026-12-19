/* ------------------------- KEPT SAFETY WORK FOR A JOB THAT IS NO LONGER HIS (server build only) -------------------------
   Owner decision (h), Dec 19 2026 (ROADMAP "Removing a worker"): a red tag or hazard report kept on his phone (decision f:
   kept through a pause / remove) whose job was given to someone else meanwhile can't be sent the normal way (a technician
   reads only his own jobs, server/rules/20-jobs.rules). Home then says "You have saved safety work for a job that is no
   longer yours" with "Send to the office". It goes to the office (owner / dispatcher / Team Leader in scope) as a safety
   notice they must review and add to the job; then it is removed from his phone. Never shown to other technicians.
   Server: callables sendKeptSafety and keptSafetyOffice (server/functions/lib/keptSafety.js).
   - "No longer his" (Claude, technical): his draft of THIS company (cid stamp) whose job is not loaded, and a server read
     of that job is refused (permission-denied). A read that fails for any other reason (no connection) decides nothing
     and is tried again after a minute. A draft with no cid (saved before the stamp) is never sent here: it could be from
     another company (review S2).
   - Such a draft is left out of the app's own lists (05-server-hooks.js rtDrafts), so it is never offered as "Send saved
     red tag" or "Send saved hazard report", where it would fail.
   - The office: a card on Home ("Safety work sent from a worker's phone", read when Home opens, every 2 minutes while
     Home is drawn again, and with Reload) lists the open items; "Review" shows what was
     found, the record, the readings / notes, the times and the photos, and "Reviewed — add to the job's timeline" writes
     the job's timeline line (server) and closes the item. Error texts never show the server's own text. */
// @overrides: renderHome
var SRS = window.SRS = window.SRS || {};
(function(){
  "use strict";
  const NET = "Can't reach the server. Check the connection and try again.";
  const code = (e)=> String((e && e.code) || "").replace(/^(functions|auth)\//, "");
  const OFFICE = ["owner", "dispatcher", "supervisor"];
  const onHome = ()=> typeof S === "object" && S.view && S.view.tab === "dashboard";
  const redraw = ()=>{ try{ if (onHome()) render(); }catch(e){ console.error(e); } };

  /* ---- his side: which drafts belong to a job that is no longer his ---- */
  const JOBS = new Map(); /* "<cid>|<jobId>" -> {st: "mine" | "gone" | "unknown", at, busy} */
  const jkey = (jid)=> (SRS.session ? SRS.session.cid : "-") + "|" + jid;
  const stOf = (jid)=> (JOBS.get(jkey(jid)) || {}).st || "unknown";
  async function checkJob(jid){
    const s = SRS.session; if (!s || !s.fs || !s.cid) return;
    const k = jkey(jid), e = JOBS.get(k);
    if (e && (e.busy || e.st === "mine" || e.st === "gone" || Date.now() - e.at < 60000)) return;
    JOBS.set(k, {st:"unknown", at:Date.now(), busy:true});
    let st = "unknown";
    try{ await s.fs.doc("companies/" + s.cid + "/jobs/" + jid).get({source:"server"}); st = "mine"; }
    catch(err){ st = code(err) === "permission-denied" ? "gone" : "unknown"; if (st === "unknown") console.error("job check (kept safety work)", err); }
    JOBS.set(k, {st, at:Date.now(), busy:false});
    if (st === "gone") redraw();
  }
  /* His drafts of this company whose job is not loaded here (the ones to check). */
  function unloaded(){
    const s = SRS.session; if (!s || !s.cid || !SRS.myDraftsHere) return [];
    const ok = (d)=> d.cid === s.cid && typeof d.jobId === "string" && SAFE_ID.test(d.jobId) && !jobById(d.jobId);
    return SRS.myDraftsHere(RT_DRAFT).concat(SRS.myDraftsHere(HZ_DRAFT)).filter(ok);
  }
  /* For 05-server-hooks.js rtDrafts: this draft's job is known to be no longer his. */
  function gone(d){
    const s = SRS.session;
    return !!s && !!d && d.cid === s.cid && typeof d.jobId === "string" && !jobById(d.jobId) && stOf(d.jobId) === "gone";
  }
  const goneDrafts = ()=> unloaded().filter((d)=> stOf(d.jobId) === "gone");
  const sending = new Set();

  function sendMsg(e){
    const c = code(e), r = e && e.details && e.details.reason;
    if (c === "permission-denied" && r === "signedOut") return "Sign in again, then press “Send to the office” again.";
    if (c === "permission-denied") return "The server did not accept it from your account. Tell the office about it; it stays on this phone.";
    if (c === "not-found") return "That job is not found any more. Tell the office about it; it stays on this phone.";
    if (c === "invalid-argument" && r === "tooBig") return "Too big to send (photos). Show it to the office on this phone; it stays on this phone.";
    if (c === "invalid-argument") return "The server did not accept this saved work. Tell the office about it; it stays on this phone.";
    if (c === "unavailable" || c === "network-request-failed") return NET;
    if (c === "deadline-exceeded") return "No answer from the server. Press “Send to the office” again (it is never sent twice).";
    return "The server had a problem. Try again later; it stays on this phone.";
  }
  async function sendAll(){
    const s = SRS.session; if (!s || !s.cid) return;
    const list = goneDrafts().filter((d)=> !sending.has(d.key));
    let ok = 0; const errs = [];
    for (const d of list){
      sending.add(d.key);
      try{
        const draft = Object.assign({}, d); delete draft.key;
        await SRS.callable("sendKeptSafety", {cid:s.cid, key:d.key, draft}, {company:true});
        lsRemove(d.key); ok++;
      }catch(e){ console.error("send kept safety work", e); errs.push(sendMsg(e)); }
      finally{ sending.delete(d.key); }
    }
    if (ok) toast(`${ok} saved item(s) sent to the office. They review it and add it to the job.`);
    if (errs.length) toast(`${errs.length} item(s) not sent: ${errs[0]}`, "bad", 12000);
    redraw();
  }
  function techCard(){
    const s = SRS.session; if (!s || !s.cid) return null;
    unloaded().forEach((d)=>{ if (stOf(d.jobId) === "unknown") checkJob(d.jobId); });
    const list = goneDrafts(); if (!list.length) return null;
    const what = (d)=> String(d.key).startsWith(HZ_DRAFT) ? "Hazard report" : "Red tag";
    const desc = (d)=> String((d.r && d.r.description) || d.description || "").slice(0, 120);
    const c = el(`<div class="card" data-keptsafety style="margin-top:12px"><div class="callout bad" role="alert">${icon("alert","sm")}<div>
        <b>You have saved safety work for a job that is no longer yours</b>
        <div class="hint">It was saved on this phone and not sent, and the job was given to someone else. Send it to the office: they review it and add it to the job. Then it is removed from this phone.</div>
        <ul style="margin:6px 0 0 18px;padding:0">${list.map((d)=> `<li data-keptkey="${esc(d.key)}">${esc(what(d))} · saved ${esc(fmtDate(d.at))}${desc(d) ? " · " + esc(desc(d)) : ""}</li>`).join("")}</ul></div></div>
      <div class="mf"><button type="button" class="btn danger solid" data-keptsend data-online>Send to the office</button></div></div>`);
    const b = c.querySelector("[data-keptsend]");
    b.addEventListener("click", withBusy(b, sendAll));
    return c;
  }

  /* ---- the office side ---- */
  /* The list is read when Home opens for this company, again when Home is drawn more than 2 minutes after the last read,
     and with Reload. */
  const OFF_MS = 2 * 60 * 1000;
  const off = {items:null, cid:null, loading:false, err:"", at:0};
  const isOffice = ()=> OFFICE.includes(S.role);
  function loadOffice(){
    const s = SRS.session; if (!s || !s.cid || off.loading) return;
    off.loading = true; off.err = "";
    const cid = s.cid;
    SRS.callable("keptSafetyOffice", {cid, op:"list"}, {company:true})
      .then((r)=>{ off.items = r && Array.isArray(r.items) ? r.items : []; off.cid = cid; })
      .catch((e)=>{ console.error("kept safety list", e); const c = code(e); off.cid = cid; off.items = off.items || [];
        off.err = c === "unavailable" || c === "network-request-failed" ? NET : "Couldn't load the safety work sent from workers' phones. Try Reload."; })
      .finally(()=>{ off.loading = false; off.at = Date.now(); redraw(); });
  }
  const KIND = (k)=> k.kind === "hzreport" ? "Hazard report" : "Red tag";
  const SUB = {appliance:"appliance", meter:"meter", utility:"gas utility", utilityAsked:"gas utility asked", none:"none", noneReason:"reason",
    at:"time", utilityWho:"utility person", utilityRef:"utility reference", utilityAskedAt:"asked at", utilityAt:"utility time", copyLeft:"copy left",
    done:"done", method:"how", customerVerbal:"customer told", utilityVerbal:"gas utility told verbally", utilityWritten:"written notice to the gas utility",
    reason:"reason", note:"note"};
  const val = (v)=> v === true ? "yes" : v === false ? "no"
    : (typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) && !isBadIso(v)) ? fmtDate(v) : String(v);
  function flat(o, pre, out){
    for (const [k, v] of Object.entries(o || {})){
      if (k === "rtv" || v == null || v === "") continue;
      const name = (pre ? pre + " · " : "") + ((typeof RT_FIELD_NAMES === "object" && RT_FIELD_NAMES[k]) || SUB[k] || k);
      if (typeof v === "object" && !Array.isArray(v)) flat(v, name, out);
      else out.push([name, Array.isArray(v) ? v.map(val).join(", ") : val(v)]);
    }
    return out;
  }
  const parse = (t)=>{ try{ return t ? JSON.parse(t) : null; }catch(e){ return null; } };
  function resolveMsg(e){
    const c = code(e), r = e && e.details && e.details.reason;
    if (c === "permission-denied" && r === "signedOut") return "Sign in again, then try again.";
    if (c === "permission-denied") return "Only the office (owner, dispatcher or Team Leader of this job's team) can do this.";
    if (c === "not-found") return "This item is not found (or the job is not in your teams). Reload the list.";
    if (c === "unavailable" || c === "network-request-failed") return NET;
    return "The server had a problem. Try again later.";
  }
  function review(k){
    const s = SRS.session; if (!s) return;
    const rec = parse(k.recordJson), leave = parse(k.leaveJson);
    const rows = [["Job", k.jobRef || k.jobId], ["From", k.by || "?"], ["What", KIND(k)], ["Saved on the phone", k.draftAt ? fmtDate(k.draftAt) : "not known"],
      ["Sent to the office", k.at ? fmtDate(k.at) : ""]];
    const desc = (rec && rec.description) || k.description || "";
    if (desc) rows.push(["What was found", desc]);
    if (k.immediate === true) rows.push(["Immediate hazard", "yes"]); else if (k.immediate === false) rows.push(["Immediate hazard", "no"]);
    if (rec) flat(rec, "", []).filter(([n])=> n !== "description").forEach((x)=> rows.push(x));
    if (leave) flat(leave, "Had to leave the site", []).forEach((x)=> rows.push(x));
    (k.texts || []).forEach((t)=> rows.push([t.label || "Note", t.text + (t.note ? " (" + t.note + ")" : "")]));
    if (k.itemsDropped) rows.push(["Files not kept", `${k.itemsDropped} file(s) were too big to keep on the phone`]);
    const nf = (k.files || []).length;
    const b = el(`<div data-keptreview="${esc(k.id)}">${modalHead("Safety work from " + (k.by || "a worker") + "'s phone", (k.jobRef || k.jobId) + " · " + KIND(k))}
      <div class="callout warn">${icon("alert","sm")}<div>Saved on the worker's phone and not sent while the job was theirs. Check it, act on it if there is danger, then add it to the job.</div></div>
      <table class="mt" style="width:100%;border-collapse:collapse">${rows.map(([n, v])=> `<tr><th style="text-align:left;vertical-align:top;padding:4px 8px 4px 0;white-space:nowrap">${esc(n)}</th><td style="padding:4px 0" data-keptrow>${esc(v)}</td></tr>`).join("")}</table>
      ${(k.links || []).length ? `<div class="hint mt">Files already uploaded from the phone: ${(k.links || []).map((l)=> esc(l.label || l.name || "file")).join(", ")}</div>` : ""}
      <div class="mt" data-keptfiles>${nf ? `<div class="hint">Loading ${nf} photo(s) / file(s)…</div>` : `<div class="hint">No photos.</div>`}</div>
      <div class="mf"><button type="button" class="btn" data-close>Close</button>${k.status === "open"
        ? `<button type="button" class="btn primary" data-keptresolve data-online>Reviewed — add to the job's timeline</button>`
        : `<span class="hint">Added to the job's timeline by ${esc(k.resolvedBy || "?")} · ${esc(k.resolvedAt ? fmtDate(k.resolvedAt) : "")}</span>`}</div></div>`);
    showModal(b, {wide:true});
    if (nf) SRS.callable("keptSafetyOffice", {cid:s.cid, op:"files", id:k.id}, {company:true}).then((r)=>{
      const box = b.querySelector("[data-keptfiles]"); if (!box) return; box.innerHTML = "";
      (r && Array.isArray(r.files) ? r.files : []).forEach((f)=>{
        const url = typeof f.url === "string" && /^data:[a-z]+\/[a-z0-9.+-]+;base64,/.test(f.url) ? f.url : "";
        if (!url) return;
        const cap = `<div class="hint">${esc([f.label, f.name, f.note].filter(Boolean).join(" · "))}</div>`;
        box.appendChild(/^image\//.test(f.type || "")
          ? el(`<figure style="margin:0 0 10px" data-keptphoto><img src="${esc(url)}" alt="${esc(f.label || f.name || "photo")}" style="max-width:100%;max-height:420px">${cap}</figure>`)
          : el(`<div data-keptfile><a href="${esc(url)}" download="${esc(f.name || "file")}">${esc(f.name || "file")}</a>${cap}</div>`));
      });
    }).catch((e)=>{ console.error("kept safety files", e); const box = b.querySelector("[data-keptfiles]"); if (box) box.innerHTML = `<div class="callout bad">${icon("alert","sm")}<div>${esc(resolveMsg(e))}</div></div>`; });
    const rb = b.querySelector("[data-keptresolve]");
    if (rb) rb.addEventListener("click", withBusy(rb, async ()=>{
      try{ await SRS.callable("keptSafetyOffice", {cid:s.cid, op:"resolve", id:k.id}, {company:true}); }
      catch(e){ console.error("kept safety resolve", e); toast(resolveMsg(e), "bad", 8000); return; }
      k.status = "attached";
      closeOverlay(); toast("Added to the job's timeline."); loadOffice();
    }));
  }
  function officeCard(){
    const s = SRS.session; if (!s || !s.cid || !isOffice()) return null;
    if ((off.cid !== s.cid || Date.now() - off.at > OFF_MS) && !off.loading) loadOffice();
    const open = (off.cid === s.cid && off.items ? off.items : []).filter((k)=> k && k.status === "open");
    if (!open.length && !off.err) return null;
    const c = el(`<div class="card" data-keptoffice style="margin-top:12px"><div class="card-h"><div><h3>Safety work sent from a worker's phone</h3>
        <div class="hint">A red tag or hazard report saved on a worker's phone for a job that is no longer theirs. Review it and add it to the job.</div></div>
        <button type="button" class="btn sm" data-keptreload>Reload</button></div>
      ${off.err ? `<div class="callout bad" role="alert">${icon("alert","sm")}<div>${esc(off.err)}</div></div>` : ""}
      <div class="stack tight" data-keptlist></div></div>`);
    const list = c.querySelector("[data-keptlist]");
    open.forEach((k)=>{
      const rec = parse(k.recordJson) || {}, desc = String(rec.description || k.description || "").slice(0, 100);
      const imm = k.immediate === true || rec.hazardLevel === "immediate";
      const r = el(`<div class="row between wrap" data-keptitem="${esc(k.id)}" style="padding:6px 0;border-top:1px solid var(--border)">
        <div style="min-width:0"><b>${esc(k.jobRef || k.jobId)}</b> · ${esc(KIND(k))}${imm ? ` <span class="pill bad">IMMEDIATE</span>` : ""}
          <div class="hint">${esc(k.by || "?")} · sent ${esc(k.at ? fmtDate(k.at) : "")}${desc ? " · " + esc(desc) : ""}</div></div>
        <button type="button" class="btn sm primary" data-keptopen>Review</button></div>`);
      r.querySelector("[data-keptopen]").addEventListener("click", ()=> review(k));
      list.appendChild(r);
    });
    const rl = c.querySelector("[data-keptreload]");
    rl.disabled = off.loading;
    rl.addEventListener("click", ()=> loadOffice());
    return c;
  }

  const appHome = window.renderHome;
  window.renderHome = function renderHome(){
    const w = appHome();
    try{
      const hero = w.querySelector(".hero");
      [officeCard(), techCard()].filter(Boolean).reverse().forEach((c)=>{ if (hero) hero.after(c); else w.prepend(c); });
    }catch(e){ console.error("kept safety cards", e); }
    return w;
  };

  SRS.keptSafety = {gone, goneDrafts, checkJob, sendAll, loadOffice, _jobs:JOBS};
})();
