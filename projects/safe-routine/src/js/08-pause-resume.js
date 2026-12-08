/* ------------------------------ PAUSE / RESUME / FORWARD (ROADMAP "Pause / Resume a job", Dec 2026) ------------------------------
   Pause (the assigned technician, Solo too): why, a short handover note and the state the site is left in. The job stays assigned
   to the same person; everything saved stays on the job (it is in the company's database, not on the phone). The status is NOT
   changed (j.paused — see isPaused). "Red tag" and "Left unsafe" go through the EXISTING safety paths: the red tag page (or a G3's
   hazard report — hazardForm) and the D12 "Left unsafe" SAFETY notice (d12Send, the same notice the cancel form sends). The
   site state here is handover information only: it never counts as the "left safe" / "left OFF" statements of the closing
   checklist (R32 / G5 unchanged). Resume (the assigned technician; also an owner / supervisor — P4): opens the job at the tab
   where it was paused; the job's step (status) never moved. Forward (a technician, never Solo; a PAUSED job only): to a named
   colleague; the same schedule check as an office reassign (schedCheck — licence R29 / R32 supervision, trade licence R34,
   cross-team company rule, overlaps) and every licence warning blocks too; refused with the reason. The office reassigns as
   today. A G3 decides none of this (company rule — g3NoDecide); the job's G2+ supervisor or the office acts for them (g3Proxy).
   Online only (no outbox yet); the forms keep typing (autoDraft). Timeline: Pause, Resume (both times — D6), Forward. */
const PZ_LATE_DAYS = 3;
const radioVal = (form, name)=> String($(`input[name="${name}"]:checked`, form)?.value||"");
const pauseOf = j=> isPaused(j) ? j.paused : null;
const pauseDays = p=>{ const t = ts(p?.at); return Number.isFinite(t) ? Math.max(0, Math.floor((Date.now()-t)/DAY)) : 0; };
const pauseLate = p=>{ const t = ts(p?.at); return Number.isFinite(t) && Date.now()-t > PZ_LATE_DAYS*DAY; };
const pauseReasonText = p=> (PAUSE_REASONS[p?.reason]||"Other")+(p?.reasonNote?` — ${p.reasonNote}`:"");
/* COMPANY RULE (owner, Dec 2026) — NOT a code rule: it is not in CODE-RULES.md and is not checked against TSSA scope (stricter
   is allowed). A G3 is a helper and decides nothing on a gas-rule job: no Pause, Resume, Forward, site-state choice, red tag or
   "left unsafe" here. A G2 or higher who may act on the job does these: the job's named supervisor (supOnJob, R33) or an owner /
   supervisor in scope. A G3 can still send a hazard report (g3Reporter). Gas-rule jobs only (a G3 is a gas licence; on a
   no-licence / electrical / plumbing job it decides nothing either way).
   PZ3 (Claude's choice after fix round PZ2): a field person (technician / Solo) with NO VALID GAS LICENCE for the job is treated
   like a G3: no G3 or higher recorded (R29 — fieldOk), or Solo without R27 on a gas job (soloGasBlocked). A licence below the
   job's set need (e.g. G2 on a "needs G1" job) is NOT counted here (not decided — see the PZ3 report). */
const PZ_G2_MSG = "A G2 or higher must decide this";
/* The G3 hint (Claude's choice after review PZ2). */
const PZ_G2_WHO = sup=> `A G2 or higher (your supervisor${sup ? " "+sup.name : ""}, or a licensed office person) must decide this`;
const pzNoGasLic = (u, j)=> !!u && !!j && gasRules(j) && fieldRoles.includes(u.role) && (!fieldOk(u, j) || soloGasBlocked(u, j));
/* This person / that person cannot decide on this gas job: a G3, or (field roles) no valid gas licence for it. */
const pzCantDecide = (u, j)=> !!u && !!j && gasRules(j) && (licOf(u)==="G3" || pzNoGasLic(u, j));
const g3NoDecide = j=> pzCantDecide(me(), j);
/* A G2+ acting for the assigned technician who cannot decide (a G3, or no valid gas licence for this job — they stay assigned). */
const g3Proxy = j=> !!j && !!j.technicianId && gasRules(j) && pzCantDecide(userById(j.technicianId), j) && !(isField() && j.technicianId===S.userId)
  && safetyLicOk(me()) && ((["owner","supervisor"].includes(S.role) && jobInScope(j)) || supOnJob(j));
const pzOpen = j=> !!j && !isClosed(j) && !j.canceled && CUST_ACTIVE.includes(j.status);
/* PZ3: the P6 exception is removed for gas-rule jobs — a technician with no valid gas licence for the job (lowered, Solo without
   R27) cannot Pause it (g3NoDecide); their supervisor or the office does (g3Proxy). On a job WITHOUT gas rules the G3 rule does
   not apply: a technician whose trade licence does not fit (R34, company rule "block") may still Pause with reason + note only;
   the site-state choice needs a fitting licence (pzSiteOk). */
const canPause = j=> pzOpen(j) && !isPaused(j) && !!S.userId && !g3NoDecide(j) && ((isField() && j.technicianId===S.userId) || g3Proxy(j));
const pzSiteOk = j=> fieldOk(me(), j) && soloJobOk(j) && !g3NoDecide(j) && (!gasRules(j) || tssaOk(me())); /* R39 */
/* Owner decision P4: an owner / supervisor in scope may Resume (clear) any pause, e.g. the technician left the company.
   PZ4 (company rule "a G3 decides nothing", decision (a) in review PZ3): on a gas-rule job that owner / supervisor needs G2 or
   higher (safetyLicOk) — an unlicensed one sees why (pzOfficeNoLic, job page). */
const pzOfficeNoLic = j=> !!j && gasRules(j) && ["owner","supervisor"].includes(S.role) && jobInScope(j) && !safetyLicOk(me());
const canResume = j=> isPaused(j) && !!S.userId && !g3NoDecide(j) && ((isField() && j.technicianId===S.userId && fieldOk(me(), j) && soloJobOk(j)) || (["owner","supervisor"].includes(S.role) && jobInScope(j) && (!gasRules(j) || safetyLicOk(me()))) || g3Proxy(j));
/* Solo: no Forward (works alone). Only a PAUSED job can be forwarded (Pause first = the handover note is always written). */
const canForward = j=> isPaused(j) && !!S.userId && !g3NoDecide(j) && ((S.role==="technician" && j.technicianId===S.userId) || g3Proxy(j));
/* The assigned G3 (or technician with no valid gas licence) on a gas job: the buttons are shown disabled with the reason. */
const pzG3Own = j=> pzOpen(j) && isField() && j.technicianId===S.userId && g3NoDecide(j);
/* Site states offered: "Left unsafe" needs a red tag (gas record) — gas-rule jobs only, like the cancel form; "Red tag" on gas-rule
   jobs and wherever this person may start a red tag (R37). */
const pauseSites = j=> Object.entries(PAUSE_SITES).filter(([k])=> k==="unsafe" ? gasRules(j) : k==="redtag" ? (gasRules(j) || rtStartAny(j)) : true);
/* An open red tag on this job or its appliance (removed tags and "no red tag needed" don't count). */
const pauseTagOpen = j=> S.hazards.some(h=> tagOpen(h) && (h.jobId===j.id || (!!j.equipmentId && h.equipmentId===j.equipmentId)));

/* ---- Work on THIS phone for a job that is not sent yet (existing stores only; nothing new is kept):
   typing in job forms not saved (autoDraft drafts, also a save still waiting or failed), a red tag / hazard report kept on the
   phone ("Send saved red tag"), a safety timeline line not saved yet (D9 pending lines), a D12 safety notice still queued. */
/* skip: the draft key of the Pause / Forward form being saved (its own typing is not "unsent work"). */
function pzUnsent(j, skip){
  const out = []; if (!j || !j.id) return out;
  const p = draftPrefix(draftScope());
  const keys = new Set([...DRAFT_KEYS, ...DRAFT_PENDING.keys(), ...DRAFT_FAILED]);
  const own = k=> !!skip && (k===skip || k===skip+DRAFT_PREV || k===skip+DRAFT_IDS);
  const typing = [...keys].filter(k=> typeof k==="string" && k.startsWith(p) && !pendLogNid(p, k) && !k.endsWith(DRAFT_IDS) && !own(k) && draftJobOf(p, k)===j.id).length;
  if (typing) out.push({k:"typing", n:typing, t:"typing in a job form that was not saved"});
  const rt = rtDrafts(d=>d.jobId===j.id).length; if (rt) out.push({k:"redtag", n:rt, t:"red tag kept on the phone (“Send saved red tag”)"});
  const hz = hzDrafts(d=>d.jobId===j.id).length; if (hz) out.push({k:"hzreport", n:hz, t:"hazard report kept on the phone"});
  const lines = [...HZ_IMMLOG.values(), ...HZ_LATELOG.values()].filter(x=> x && x.jid===j.id && pendCur(x)).length;
  if (lines) out.push({k:"line", n:lines, t:"safety timeline line not saved yet"});
  const notes = new Set(d12Load().filter(x=> x.target?.jobId===j.id).map(x=> d12Base(x.nid))).size;
  if (notes) out.push({k:"notice", n:notes, t:"safety notice to the office not sent yet"});
  return out;
}
const pzUnsentText = list=> list.map(x=> x.n>1 ? `${x.n} × ${x.t}` : x.t).join("; ");
/* Try to send first: typing is stored on the phone (draftFlushAll), then the existing retries run (D12 notices, pending safety
   lines / report links). Never longer than ~8 s and never blocks: whatever is left is shown on the job. */
async function pzTrySend(){
  try{ draftFlushAll(); }catch(e){ console.error(e); }
  if (isOffline()) return;
  const run = (async ()=>{ await d12Flush().catch(e=>console.error("safety notices", e)); if (can.redTag()) await hzRelinkPending().catch(e=>console.error("relink", e)); })();
  await withTimeout(run, 8000).catch(()=>{});
}
/* The job record keeps "work still on <name>'s phone" (j.unsentOn) for the office and the next technician. It is cleared by the
   phone that has the work, once nothing is left there (sent, saved — or, after a Forward, the unsaved typing deleted (D8)), or
   by the office with "Mark as lost" (lost / broken phone, typed reason, on the timeline).
   PZ2 (review W1): ONE ENTRY PER PERSON AND DEVICE — unsentOn = {"<userId>__<device>": {byId, by, dev, at, what}}; a device only
   adds / removes its own entry, always worked out from the current server copy (pzTx). An older single record {byId, by, …}
   is read as one entry. */
/* This device (an id only, kept on the phone): only the device that holds the work clears the mark — another device of the same
   person ("Viewing as", a second phone) has none of it. Storage blocked: a new id per page load (the mark then stays until the
   office sees the work arrive). */
let PZ_DEV0 = "";
const pzDev = ()=>{ if (PZ_DEV0) return PZ_DEV0; let d = lsGet("sr_dev"); if (!d || !SAFE_ID.test(d)){ d = uid("dev"); lsSet("sr_dev", d); } return PZ_DEV0 = d; };
/* PZ3: an entry with an empty name (by "") is still a mark — kept, never dropped (a merge from another device keeps it too). */
const unsentEntries = u=>{ if (!u || typeof u!=="object") return [];
  if (typeof u.byId==="string" || typeof u.by==="string") return [[String(u.byId||"")+"__"+String(u.dev||""), u]];
  return Object.entries(u).filter(([k, v])=> v && typeof v==="object" && (typeof v.by==="string" || typeof v.byId==="string")); };
const unsentIsMine = v=> !!v && !!v.byId && v.byId===S.userId && (!v.dev || v.dev===pzDev());
const unsentMine = u=> unsentEntries(u).some(([, v])=> unsentIsMine(v));
const unsentRec = (list, who)=> ({byId:who?.id||null, by:who?.name||"", dev:pzDev(), at:now(), what:list.map(x=>x.t).slice(0,6)});
/* The new unsentOn from the CURRENT server copy: this device's entry replaced (left) or removed (nothing left); every other
   person's / device's entry kept. {} when nothing changes. */
function unsentMerge(cur, left){
  const all = unsentEntries(cur?.unsentOn), others = all.filter(([, v])=> !unsentIsMine(v));
  if (!left.length && others.length===all.length) return {};
  const o = {}; others.forEach(([k, v])=>{ o[k] = v; });
  if (left.length){ const r = unsentRec(left, me()); o[(r.byId||"x")+"__"+r.dev] = r; }
  return {unsentOn:Object.keys(o).length ? o : null};
}
const LOST_ROLES = OFFICE_ROLES;
function unsentBanner(j){
  const list = unsentEntries(j?.unsentOn); if (!list.length) return null;
  const box = el(`<div data-unsent></div>`);
  list.forEach(([k, u])=>{
    const mine = unsentIsMine(u);
    const what = Array.isArray(u.what) ? u.what.filter(x=>typeof x==="string").join("; ") : "";
    const x = el(`<div class="callout warn mt" data-unsentkey="${esc(k)}">${icon("alert","sm")}<div style="min-width:0;flex:1"><b>${mine ? "Some work for this job is still on this phone, not sent yet." : `Some work is still on ${esc(u.by||"a colleague")}'s phone, not sent yet.`}</b>
      <div class="hint">${what?esc(what)+" · ":""}since ${esc(fmtDate(u.at))}. ${mine ? "Open the job's forms and save them, or send the saved red tag, when you have signal." : "It shows here until it arrives."}</div></div></div>`);
    /* Owner decision: a lost / broken phone — owner, supervisor or dispatcher marks it lost (typed reason; timeline: who, when). */
    if (!mine && LOST_ROLES.includes(S.role) && jobInScope(j) && !isClosed(j)){
      const b = el(`<button type="button" class="btn sm" data-unsentlost data-online>${icon("x","sm")} Mark as lost</button>`);
      b.addEventListener("click", ()=>unsentLostForm(j, k, u)); $("div", x).appendChild(el(`<div class="actionbar" style="margin-top:6px"></div>`)).appendChild(b);
    }
    box.appendChild(x);
  });
  return box;
}
function unsentLostForm(j, key, u){
  if (!LOST_ROLES.includes(S.role) || needSignal()) return;
  const b = el(`<form data-online>${modalHead("Mark as lost", `${j.refNumber} · work on ${u.by||"?"}'s phone`)}
    <div class="hint">Use this when the phone is lost or broken and the work on it will never arrive. The job then no longer says it is waiting for it. The timeline records who did this, when, and why.</div>
    <div class="field mt"><label for="pzLost">Why is it lost? *</label><textarea id="pzLost" name="lr" maxlength="300" placeholder="e.g. Phone broken on site, confirmed with the technician."></textarea></div>
    <div class="mf"><button type="button" class="btn" data-close>Back</button><button class="btn danger solid" data-online>Mark as lost</button></div></form>`);
  showModal(b);
  autoDraft(b, {jobId:j.id, name:"unsentLost", noConflict:true});
  onSubmit(b, ()=> once("unsent:"+j.id, async ()=>{
    const reason = b.lr.value.trim(); if (!reason){ fieldErr(b.lr, "Write why the work is lost."); return; }
    if (!LOST_ROLES.includes(S.role)){ toast("Your role can't do this any more. Nothing was changed.", "bad"); return; }
    /* PZ4 (review PZ3 W1): a unique mark (unsentLostLast, the time kept per form) — after a timeout, only OUR write counts as
       done (never the work arriving at the same moment), and our write with another entry changed meanwhile still does. */
    const markedAt = b._pzAt || (b._pzAt = now()), byMe = S.userId||null;
    const r = await pzTx(j, cur=>{
      if (!jobInScope(cur)) return "This job is outside your teams — nothing was changed.";
      if (isClosed(cur)) return `${cur.refNumber||j.refNumber} is closed — nothing was changed.`;
      const all = unsentEntries(cur.unsentOn), hit = all.find(([k, v])=> k===key && v.at===u.at);
      if (!hit) return "This mark changed or is gone already (the work arrived, or someone else cleared it). Nothing was changed — check the job again.";
      const o = {}; all.filter(x=>x!==hit).forEach(([k, v])=>{ o[k] = v; });
      return {unsentOn:Object.keys(o).length ? o : null, unsentLostLast:{key, at:u.at||null, byId:byMe, markedAt}};
    }, false, cur=> !!cur.unsentLostLast && cur.unsentLostLast.markedAt===markedAt && cur.unsentLostLast.byId===byMe && cur.unsentLostLast.key===key);
    if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad"); render(); return; }
    /* PZ3 (ROADMAP "Claude's choices after review PZ2"): the typed reason is its own field, shown to office roles only
       (timelineItem — like removed notes; screen-only until a real login exists). */
    await logEvent(j.id, "unsentlost", {note:`Work on ${u.by||"?"}'s phone (not sent since ${fmtDate(u.at)}) marked as lost by ${me()?.name||ROLE_LABELS[S.role]}`, reason, lostBy:u.by||"", lostById:u.byId||null, lostAt:u.at||null});
    draftDone(b); closeOverlay(); toast("Marked as lost. The timeline records it."); render();
  }));
}
/* PZ2 (review W1, W2, W6): every write of paused / lastPause / unsentOn / a hand-over is worked out from the CURRENT server copy
   of the job: one transaction when the database has them; else a server read right before the write (a cached copy is
   refused; a ~1 s window remains — OFFLINE-PLAN, platform limits). mk(cur) → a patch, null (nothing to write) or a string
   (refused: the reason, no toast here). {ok, why, patch, cur, kind}. On success the local job = the server copy + the patch.
   PZ3 (review W1): a transaction that TIMES OUT may still commit later. The job is then read again from the server (createCheck:
   a cached copy is not proof); every field of the last patch found there (canonW) — or late(serverCopy) true, e.g. "already paused
   by me with the same time" — = success ({late:true}), so the caller's follow-up steps (timeline, notices) still run.
   An error thrown by mk itself (an app bug, not the network) is said as such (kind "bug").
   PZ4 (review PZ3 W2): late(cur) is also tried BEFORE mk on every run — our own earlier write already there (the database ran
   the step again after a commit whose answer was lost, or a re-tap after "result unknown": the callers keep their time per
   form) = success with nothing more to write, never a refusal. late may fill the caller's values from the server copy. */
async function pzTx(j, mk, quiet, late){
  const path = "jobs/"+j.id; let cur = null, patch = null, why = null, mkErr = null, lateHit = false;
  const run = c=>{ cur = c; lateHit = false; let r;
    if (late){ let lh = false; try{ lh = !!late(Object.assign({}, c, {id:j.id})); }catch(e){ mkErr = e; throw e; }
      if (lh){ why = null; patch = null; lateHit = true; return; } }
    try{ r = mk(Object.assign({}, c, {id:j.id})); }catch(e){ mkErr = e; throw e; }
    if (typeof r==="string"){ why = r; patch = null; } else patch = r && Object.keys(r).length ? r : null; };
  const bug = e=>{ console.error("pause check failed (app error)", path, e); if (!quiet) toast("Something went wrong in the app while checking this job — nothing was saved. Reload the page and try again.", "bad"); return {ok:false, kind:"bug"}; };
  if (typeof db.runTransaction==="function"){
    try{ await writeLimit(db.runTransaction(async t=>{ cur = null; patch = null; why = null; mkErr = null; lateHit = false; const ref = db.doc(path), snap = await t.get(ref);
        if (!snap || !snap.exists){ why = "gone"; return; } run((typeof snap.data==="function" ? snap.data() : null) || {}); if (patch) t.update(ref, patch); }));
      writeNote(true, null, path);
    }catch(e){
      if (mkErr) return bug(mkErr);
      console.error("job update failed", path, e);
      let ver = null;
      if (e?.srTimeout && (patch || late)){
        const chk = await createCheck(path, Math.min(VERIFY_TIMEOUT, WRITE_TIMEOUT)), d = chk.state==="yes" ? (chk.data||{}) : null;
        let hit = false; try{ hit = !!d && ((!!patch && Object.keys(patch).every(k=> patch[k]===undefined || canonW(d[k])===canonW(patch[k]))) || (!!late && !!late(Object.assign({}, d, {id:j.id})))); }catch(e2){ console.error(e2); }
        if (hit){ writeNote(true, null, path);
          const live = jobById(j.id);
          [j].concat(live && live!==j ? [live] : []).forEach(x=>{ Object.keys(x).forEach(k=>{ if (k!=="id") delete x[k]; }); Object.assign(x, d); });
          return {ok:true, why:null, patch:patch||{}, cur:d, late:true}; }
        /* PZ4 (review PZ3 suggestion): read from the server and the change is not there (yet). */
        if (d) ver = "no";
      }
      const kind = !isOffline() && txBusy(e) ? "busy" : writeFailKind(e);
      writeNote(false, kind==="busy" ? null : kind, path, !!e?.srTimeout);
      if (!quiet) toast(kind==="busy" ? "Someone else was changing this job at the same moment — nothing was saved. Try again." : writeFailMsg(e, Object.assign({kind, timedOut:!!e?.srTimeout}, ver ? {verified:ver} : {})), "bad");
      return {ok:false, kind};
    }
  } else {
    let snap = null;
    try{ snap = await writeLimit(db.doc(path).get()); }
    catch(e){ console.error("job read failed", path, e); const k = writeFailKind(e); writeNote(false, k, path, !!e?.srTimeout); if (!quiet) toast("Couldn't check the latest version of this job — nothing was saved. Try again.", "bad"); return {ok:false, kind:k}; }
    if (snap && snap.metadata && (snap.metadata.fromCache || snap.metadata.hasPendingWrites)){ if (!quiet) toast("Couldn't read this job from the server — nothing was saved. Try again.", "bad"); return {ok:false, kind:"network"}; }
    if (!snap || !snap.exists) why = "gone"; else { try{ run(snap.data() || {}); }catch(e){ return bug(e); } }
    if (patch){ const w = await writeDocR(path, patch, true, quiet); if (!w.ok) return {ok:false, kind:w.kind}; }
  }
  if (why==="gone"){ if (!quiet) toast("This job no longer exists.", "bad"); return {ok:false, why}; }
  /* The form's job and the list's copy (a sync while the form was open replaces the list's object) both get the server copy. */
  const live = jobById(j.id);
  [j].concat(live && live!==j ? [live] : []).forEach(x=>{ Object.keys(x).forEach(k=>{ if (k!=="id") delete x[k]; }); Object.assign(x, cur, patch||{}); });
  return Object.assign({ok:!why, why, patch, cur}, lateHit ? {late:true} : {});
}
/* Office reassign of a job (job form / calendar): AFTER the reassign is saved, a job that is paused on the server and now
   belongs to techId gets the hand-over time (the new technician's address window counts from it). Never a copy of an older
   `paused` (W6: a Resume in between stays resumed). Quiet: a failure only leaves the window counted from the pause. */
/* PZ3: a job with no `paused` in the copy just saved (read fresh before the reassign) is not read again — no extra wait. */
async function pzHandOver(j, techId){ if (!j || !j.paused || !techId) return {ok:true, why:null, patch:null}; const at = now(); return pzTx(j, cur=> isPaused(cur) && !!techId && cur.technicianId===techId ? {paused:Object.assign({}, cur.paused, {handAt:at})} : null, true); }
/* The pause / last pause box on the job page: shown FIRST (handover note and "left in this state"). */
function pauseBox(j){
  const p = pauseOf(j);
  if (p){
    /* W5: "Red tag" / "Left unsafe" chosen but no open red tag on this job / appliance — said so, with the same button as the
       cancel box (cancelInfoEl). */
    const noTag = (p.site==="redtag" || p.site==="unsafe") && !pauseTagOpen(j);
    const x = el(`<div class="callout warn mt" data-pausebox>${icon("clock")}<div style="min-width:0;flex:1"><b>Paused · ${esc(pauseReasonText(p))}</b>
    <div><b>Left in this state:</b> ${esc(PAUSE_SITES[p.site]||"not recorded")}${noTag?` — <b data-pznotag>open red tag not recorded yet</b>`:""}</div>
    <div style="white-space:pre-wrap"><b>Handover note:</b> ${esc(p.note||"—")}</div>
    <div class="tiny faint">${esc(p.by||"")} · paused ${esc(fmtDate(p.at))} (${pauseDays(p)} day(s))${p.handAt?` · handed over ${esc(fmtDate(p.handAt))}`:""}${pauseLate(p)?` · paused more than ${PZ_LATE_DAYS} days (the office gets a notice)`:""}</div></div></div>`);
    if (noTag && ((can.redTag() && (gasRules(j) || rtStartAny(j))) || g3Reporter(j))){
      const r = el(`<button type="button" class="btn sm danger solid" data-pztag>${icon("tag","sm")} ${can.redTag()?"Record the red tag":"Report hazard to my supervisor"}</button>`);
      r.addEventListener("click", ()=>hazardForm(j)); $("div", x).appendChild(el(`<div class="actionbar" style="margin-top:6px"></div>`)).appendChild(r);
    }
    return x;
  }
  const lp = j?.lastPause;
  if (lp && typeof lp==="object" && !isClosed(j) && ts(lp.resumedAt) > Date.now()-DAY && S.view.jobTab==="overview")
    return el(`<div class="callout mt" data-lastpause>${icon("history","sm")}<div style="min-width:0;flex:1"><b>Resumed ${esc(fmtDate(lp.resumedAt))}</b> — paused ${esc(fmtDate(lp.at))} · ${esc(pauseReasonText(lp))}
      <div><b>Left in this state:</b> ${esc(PAUSE_SITES[lp.site]||"not recorded")}</div><div style="white-space:pre-wrap"><b>Handover note:</b> ${esc(lp.note||"—")}</div></div></div>`);
  return null;
}
/* A job forwarded to the person viewing (or shown to the office): who forwarded it and the note. */
function forwardBox(j){
  const f = j?.forwarded; if (!f || typeof f!=="object" || !f.toId || f.toId!==j.technicianId || isClosed(j)) return null;
  if (isField() && f.toId!==S.userId) return null;
  return el(`<div class="callout mt" data-fwdbox>${icon("user","sm")}<div style="min-width:0;flex:1"><b>Forwarded by ${esc(f.by||"?")} to ${esc(f.to||"?")}</b> · ${esc(fmtDate(f.at))}${f.note?`<div style="white-space:pre-wrap">${esc(f.note)}</div>`:""}</div></div>`);
}
/* The unsent-work part of the Pause / Forward forms (what this phone still holds for the job). */
function unsentFormPart(j){
  const list = pzUnsent(j);
  if (!list.length) return `<div class="hint mt" data-unsentform="0">${icon("check","sm")} Nothing for this job is waiting on this phone.</div>`;
  return `<div class="callout warn mt" data-unsentform="1">${icon("alert","sm")}<div><b>Not sent yet from this phone:</b> ${esc(pzUnsentText(list))}.<div class="hint">The app tries to send it first. If it can't, this still goes ahead and the job shows “Some work is still on ${esc(me()?.name||"your")}'s phone, not sent yet” until it arrives.</div></div></div>`;
}
/* After the try: what this phone still holds for the job (the form's own typing left out). */
async function pzLeft(j, form){
  await pzTrySend();
  return pzUnsent(j, form && form._draft ? form._draft.key : "");
}
/* Every Pause: ONE notice to the office: job ref, who, reason — no customer details, no typed note. Fixed id
   pause_<job>_<pause time> (notifyOnce): a retry (pzTick) never sends it twice. Tapping it opens the job.
   PZ3 (Claude's choice after review PZ2): it is for the owner plus the dispatchers / supervisors who manage the JOB'S TEAM
   (teamId on the notice — myNotifs). A job with no team (or a team that no longer exists): the whole office, as before.
   PZ_NOTE_V marks pauses made by this build: older pauses never get a late first notice from pzTick.
   PZ4 (Claude's choice after review PZ3): the team = EVERY team the technician belongs to (teamIds — the same as the Paused
   list); the job's named supervisor gets their own copy (pause_…_sup; notTo on the office notice), retried like it.
   PZ5 (review PZ4 suggestion): PZ_NOTE_V 4 = pauses made with the supervisor copy. A PZ3 pause (nv 3) still gets its late
   office notice (PZ_NOTE_MIN) but never a late …_sup copy (its office notice has no notTo: it would be two). */
const PZ_NOTE_V = 4, PZ_NOTE_MIN = 3;
const pzSupFor = (j, p, byId)=> Number(p?.nv)>=PZ_NOTE_V ? pzSupOf(j, byId) : null;
const pzNoticeId = (jid, p)=> "pause_"+jid+"_"+tsId(p?.at);
/* The teams of these technicians (ids, no repeats). */
const pzTeamIds = (...techIds)=> [...new Set(techIds.filter(Boolean).flatMap(id=> teamsOfTech(id).map(t=>t.id)))];
/* A job's teams for its notices: its technician's teams; an unassigned job: its own team (if it still exists) — none (= the
   whole office) when the company rule says unassigned jobs are for the whole office (PZ5, review PZ4 suggestion). */
const pzJobTeams = j=> j.technicianId ? pzTeamIds(j.technicianId) : companyRules().unassigned==="office" ? [] : (j.teamId && teamList().some(t=>t.id===j.teamId) ? [j.teamId] : []);
/* The named supervisor who gets their own copy (not the person who caused it). */
const pzSupOf = (j, byId)=>{ const s = j && j.supervisorId ? userById(j.supervisorId) : null; return s && s.active!==false && s.id!==byId ? s.id : null; };
const pzNoteIds = (nid, supId)=> [nid].concat(supId ? [nid+"_sup"] : []);
/* The office notice (fixed id) and, with supId, the supervisor's own copy (fixed id <nid>_sup). ok = both are on the server. */
async function pzSendPair(nid, msg, target, supId, supMsg, bg){
  const r1 = await notifyOnce(nid, msg, Object.assign({}, target, supId ? {notTo:[supId]} : {}), {bg:!!bg, noToast:true});
  const r2 = supId ? await notifyOnce(nid+"_sup", supMsg||msg, {toUser:supId, jobId:target.jobId, kind:target.kind, fromId:target.fromId||null}, {bg:!!bg, noToast:true}) : {ok:true};
  return {ok:!!r1.ok && !!r2.ok};
}
function pzNoticeSend(j, p, bg){
  const nid = pzNoticeId(j.id, p); if (!SAFE_ID.test(nid)) return Promise.resolve({ok:false});
  const msg = `${j.refNumber} paused by ${p.by||"?"} (${PAUSE_REASONS[p.reason]||"Other"}).`;
  return pzSendPair(nid, msg, {toRole:"office", jobId:j.id, kind:"pause", fromId:p.byId||null, teamIds:pzJobTeams(j)}, pzSupFor(j, p, p.byId), `${msg} You supervise this job.`, bg);
}
/* PZ5 (review PZ4 W1): the operation id of a Pause / Forward form — kept per form AND user (a shared phone: user B never
   takes over user A's id), cleared on success; it goes with the form when it closes. */
const pzFormOp = b=>{ if (!b._pzOp || b._pzOp.u!==(S.userId||null)) b._pzOp = {u:S.userId||null, op:uid("op")}; return b._pzOp.op; };
/* PZ5: a Pause / Resume timeline line with a FIXED id (jobs/<job>/events/<eid>), written at most once ("is it there? no →
   write it" in one step, as logEventOnce, without its notice-specific messages). false = not on the server (quiet). */
async function pzLineOnce(jobId, eid, type, extra){
  if (!SAFE_ID.test(String(jobId||"")) || !SAFE_ID.test(String(eid||""))) return false;
  const rec = Object.assign({type, at:now(), by:me()?.name||ROLE_LABELS[S.role], byId:me()?.id||null}, extra||{});
  const path = "jobs/"+jobId+"/events/"+eid;
  const r = typeof db.runTransaction==="function" ? await noteCreateTx(path, rec) : await createDocR(path, rec, true, true);
  if (!r.ok) return false;
  const evs = (S.jobSub[jobId] = S.jobSub[jobId]||emptySub()).events;
  if (!evs.some(e=>e && e.id===eid)) evs.push(Object.assign({}, r.existed ? (r.data||rec) : rec, {id:eid}));
  return true;
}
/* The "paused" timeline line, fixed id paused_<op> (PZ5): written at most once, also later when it is missing. */
/* S3 (review PZ5): failMsg — the refusal path's own toast (the pause itself was not changed by this try). */
async function pzPausedLine(j, p, st0, left, failMsg){
  const site = String(p.site||""), note = String(p.note||""), eid = "paused_"+String(p.op||"");
  const rec = {eventAt:p.at, note:`Paused (${STATUS[st0]?.label||st0}) — ${pauseReasonText(p)} · left: ${PAUSE_SITES[site]||"not recorded (the licence does not fit this job)"} · handover: ${note}`+(left.length?` · not sent yet from ${p.by||"the"}'s phone: ${pzUnsentText(left)}`:""), reason:p.reason||"", site};
  if (!p.op || !SAFE_ID.test(eid)) return logEvent(j.id, "paused", rec);
  const ok = await pzLineOnce(j.id, eid, "paused", rec);
  if (!ok) toast(failMsg || "Saved, but the timeline entry couldn't be recorded.", "bad");
  return ok;
}

function pauseJobForm(j){
  if (!canPause(j) || needSignal()) return;
  const siteOk = pzSiteOk(j), sites = siteOk ? pauseSites(j) : [];
  const tech = userById(j.technicianId), forOther = j.technicianId!==S.userId;
  const opt = (name, v, label)=> `<label class="check"><input type="radio" name="${name}" value="${esc(v)}"><span>${esc(label)}</span></label>`;
  const b = el(`<form class="pzform" data-online>${modalHead("Pause job", j.refNumber+" · stays assigned to "+(forOther ? (tech?.name||"the technician") : "you"))}
    <fieldset class="field" style="border:0;padding:0;margin:0;min-width:0"><legend style="font-weight:700;margin-bottom:6px">Why? *</legend>${Object.entries(PAUSE_REASONS).map(([k,l])=>opt("pr", k, l)).join("")}</fieldset>
    <div class="field mt" data-pother hidden><label for="pzO">Other — what? *</label><input class="in" id="pzO" name="po" maxlength="200"></div>
    <div class="field mt"><label for="pzN">Handover note *</label><textarea id="pzN" name="pn" maxlength="600" aria-describedby="pzNh" placeholder="Where you stopped and what is next, e.g. Line set in, vacuum next. Parts: 25A breaker."></textarea>
      <div class="hint" id="pzNh">The office and whoever continues the job read this. No customer phone numbers or gate codes here (Access notes).</div></div>
    ${siteOk ? `<fieldset class="field mt" style="border:0;padding:0;min-width:0"><legend style="font-weight:700;margin-bottom:6px">The site is left *</legend>${sites.map(([k,l])=>opt("ps", k, l)).join("")}
      <div class="hint">Handover information only — it is not the “left in safe operating condition” or “left OFF” statement of the closing checklist.</div></fieldset>`
      : `<div class="callout mt" data-pznosite>${icon("lock","sm")}<div><b>The site is left:</b> not recorded by you — ${gasRules(j) && !tssaOk(me()) ? "no TSSA certificate number recorded (R39)" : "your licence does not fit this job"}. Tell your supervisor or the office the state of the site.</div></div>`}
    <div class="callout bad mt" data-prt hidden>${icon("tag","sm")}<div>${can.redTag() ? "The red tag page opens after pausing (the usual red tag rules apply)." : g3Reporter(j) ? "Your hazard report to the supervisor opens after pausing — a G2 or G1 records the red tag." : "A G2 or G1 must record the red tag."}</div></div>
    <div class="callout bad mt" data-pun hidden>${icon("alert","sm")}<div>Left unsafe: the office gets the SAFETY notice, and ${can.redTag() ? "the red tag page opens after pausing — an open red tag must be recorded." : "your hazard report opens after pausing — a G2 or G1 records the red tag."}</div></div>
    ${unsentFormPart(j)}
    ${isSolo()?"":`<div class="hint mt">The office gets a short notice (job, who, reason — not your note).</div>`}
    <div class="mf"><button type="button" class="btn" data-close>Back</button><button class="btn primary" data-pzsave data-online>${icon("clock","sm")} Pause job</button></div></form>`);
  showModal(b);
  /* Offline rule "never lose typing": the reason, note and site state are kept on this phone until saved. */
  autoDraft(b, {jobId:j.id, name:"pause", noConflict:true});
  const sync = ()=>{ $("[data-pother]", b).hidden = radioVal(b, "pr")!=="other"; $("[data-prt]", b).hidden = radioVal(b, "ps")!=="redtag"; $("[data-pun]", b).hidden = radioVal(b, "ps")!=="unsafe"; };
  b.addEventListener("change", sync); sync();
  onSubmit(b, ()=> once("status:"+j.id, async ()=>{
    const reason = radioVal(b, "pr"); if (!Object.hasOwn(PAUSE_REASONS, reason)){ fieldErr($("input[name=pr]", b), "Choose why the job is paused."); return; }
    const reasonNote = reason==="other" ? b.po.value.trim() : ""; if (reason==="other" && !reasonNote){ fieldErr(b.po, "Write why the job is paused."); return; }
    const note0 = b.pn.value.trim(); if (!note0){ fieldErr(b.pn, "Write a short handover note."); return; }
    const site0 = siteOk ? radioVal(b, "ps") : ""; if (siteOk && !sites.some(([k])=>k===site0)){ fieldErr($("input[name=ps]", b), "Choose the state the site is left in."); return; }
    const tab = S.view.jobId===j.id && S.view.jobTab ? S.view.jobTab : "overview";
    const left = await pzLeft(j, b);
    /* PZ5 (review PZ4 W1, Claude's choice P-3): an operation id is kept per form and user (pzFormOp) — a re-tap after "result
       unknown" finds the earlier write by it (late). The time is fresh on every try: the record shows the try that worked. */
    const who = me(), op = pzFormOp(b); let at = now(), paused = null, st0 = "", landed = null;
    /* One step on the CURRENT server copy (W1/W6): refused when it is paused already, changed, or no longer this person's to pause.
       The form stays open (typing kept) on a refusal or a network failure. */
    const r = await pzTx(j, cur=>{
      /* S4 (review PZ5): the database may run this step again — values from an earlier attempt are reset first. */
      landed = null; paused = null; st0 = "";
      /* PZ5 (review PZ4 W2): this form's pause arrived earlier and has ended since (resumed / cleared) — never paused again. */
      const lp = cur.lastPause && typeof cur.lastPause==="object" ? cur.lastPause : null;
      if (lp && lp.op===op && (lp.byId||null)===(who?.id||null)){ landed = lp;
        return `Your pause arrived earlier and was ${lp.resumedBy ? "resumed by "+lp.resumedBy : lp.clearedAt ? "cleared when the job was canceled" : "ended"} — nothing was changed.`; }
      if (isPaused(cur)) return `${cur.refNumber||j.refNumber} is already paused (by ${cur.paused.by||"someone"}, ${fmtDate(cur.paused.at)}). Nothing was changed.`;
      if (!pzOpen(cur)) return `${cur.refNumber||j.refNumber} was changed on another device (now ${STATUS[cur.status]?.label||cur.status}${cur.canceled?", canceled":""}). Nothing was saved.`;
      if (!canPause(cur)) return g3NoDecide(cur) ? PZ_G2_MSG+" — nothing was saved." : "This job can no longer be paused by you (reassigned, or your role changed). Nothing was saved.";
      if (site0 && !pzSiteOk(cur)) return gasRules(cur) && !tssaOk(me()) ? tssaMsg(me())+" Nothing was saved." : `The site state needs a licence that fits this job (yours no longer does). Nothing was saved.`;
      st0 = cur.status;
      /* S3 (review PZ5): st = the status at the pause (shown in a "paused" line written later). */
      paused = {at, op, by:who?.name||"", byId:who?.id||null, reason, reasonNote, note:note0, site:site0, schedAt:cur.scheduledAt||null, tab, handAt:null, nv:PZ_NOTE_V, st:cur.status};
      return Object.assign({paused}, unsentMerge(cur, left));
    }, false, cur=>{ const ok = !!cur.paused && !!op && cur.paused.op===op && (cur.paused.byId||null)===(who?.id||null);
      /* our earlier write found (PZ4): its values (and its time — PZ5) come from the server copy */
      if (ok){ paused = cur.paused; st0 = (STATUS[cur.paused.st] ? cur.paused.st : "") || st0 || cur.status; at = cur.paused.at; } return ok; });
    if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad");
      /* PZ5 (review PZ4 W2): its "paused" timeline line is written now if it is missing (fixed id — never twice). */
      if (landed) await pzPausedLine(j, landed, (STATUS[landed.st] ? landed.st : "")||r.cur?.status||j.status||"", [], "Your earlier pause is on the job, but its timeline entry couldn't be recorded yet.");
      render(); return; }
    b._pzOp = null;
    const site = String(paused.site||"");
    await pzPausedLine(j, paused, st0, left);
    draftDone(b); closeOverlay();
    /* "Left unsafe": the same D12 SAFETY notice as the cancel form (one notice per event, fixed id). Not awaited. */
    if (site==="unsafe") d12Send("leftunsafe_"+j.id+"_"+tsId(at), `SAFETY: ${j.refNumber} was recorded "Left unsafe" by ${who?.name||"?"} (job paused). An open red tag must be recorded for the appliance.`, j);
    /* The office notice (retried by pzTick if it can't be sent now). Solo: no office. */
    const pn = isSolo() ? {ok:true} : await pzNoticeSend(j, paused, false);
    toast(`Paused. ${j.refNumber} stays ${forOther ? "assigned to "+(tech?.name||"the technician") : "yours"} — tap “Resume” to continue.`+(left.length?` Not sent yet: ${pzUnsentText(left)} — it shows on the job until it arrives.`:"")+(pn.ok?"":" The office notice is not sent yet — it is tried again."), left.length||!pn.ok?"bad":undefined);
    render();
    /* Red tag / left unsafe: the existing red tag page (G2+) or hazard report (G3) — their own rules and notices. */
    if ((site==="redtag" || site==="unsafe") && !pauseTagOpen(j) && ((can.redTag() && (gasRules(j) || rtStartAny(j))) || g3Reporter(j))) hazardForm(j);
    else if (site==="redtag" || site==="unsafe") toast(pauseTagOpen(j) ? "An open red tag on this job / appliance is already recorded." : "A G2 or G1 must record the red tag — tell your supervisor now.", pauseTagOpen(j)?undefined:"bad");
  }));
}
/* PZ4 (review PZ3 W2): a re-tap after "result unknown" finds the earlier write (late) instead of being refused with "not
   paused any more". PZ5 (review PZ4 W1, Claude's choice P-3): an operation id (lastPause.resumeOp) is kept per user, job and
   pause until it succeeds; the time is fresh on every try — the record shows the time of the try that worked. */
const PZ_RES_OP = new Map();
/* The "resumed" timeline line, fixed id resumed_<resumeOp> (PZ5): written at most once — pzTick writes it later if missing. */
const pzResumedEid = lp=> "resumed_"+String(lp?.resumeOp||"");
function pzResumedRec(lp, st){ const gap = ts(lp.resumedAt)-ts(lp.at);
  return {eventAt:lp.resumedAt, pausedAt:lp.at||null, note:`Resumed by ${lp.resumedBy||"?"} — paused ${fmtDate(lp.at)}, resumed ${fmtDate(lp.resumedAt)}${Number.isFinite(gap)&&gap>0?` (${tlGap(gap)})`:""} · ${STATUS[st]?.label||st}`}; }
async function resumeJob(j){
  return once("status:"+j.id, async ()=>{
    if (needSignal()) return;
    const rk = String(S.userId||"")+"|"+j.id+"|"+String(j.paused?.at||"");
    if (!PZ_RES_OP.has(rk)) PZ_RES_OP.set(rk, uid("op"));
    const who = me(), op = PZ_RES_OP.get(rk); let at = now(), p = null;
    /* One step on the CURRENT server copy (W6): a job reassigned or resumed meanwhile is never changed. */
    const p0at = j.paused?.at || null;
    const r = await pzTx(j, cur=>{
      p = null; /* S4: reset per attempt */
      if (!isPaused(cur)) return `${cur.refNumber||j.refNumber} is not paused any more — the screen has been refreshed. Nothing was changed.`;
      /* S1 (review PZ5, Claude's choice: refuse, safe side): a NEWER pause than the one on this screen is never resumed unseen. */
      if (p0at && cur.paused.at!==p0at) return `${cur.refNumber||j.refNumber} was paused again by ${cur.paused.by||"someone"} since — open it again. Nothing was changed.`;
      if (!canResume(cur)) return g3NoDecide(cur) || pzOfficeNoLic(cur) ? PZ_G2_MSG+" — nothing was changed." : "You can no longer resume this job (reassigned, or your role / licence changed). Nothing was changed.";
      p = cur.paused;
      return {paused:null, lastPause:Object.assign({}, p, {resumedAt:at, resumedBy:who?.name||"", resumedById:who?.id||null, resumeOp:op})};
    }, false, cur=>{ const ok = !isPaused(cur) && !!cur.lastPause && cur.lastPause.resumeOp===op && (cur.lastPause.resumedById||null)===(who?.id||null);
      if (ok){ p = cur.lastPause; at = p.resumedAt; } return ok; });
    if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad"); render(); return; }
    PZ_RES_OP.delete(rk);
    const lp = Object.assign({}, p, {resumedAt:at, resumedBy:who?.name||"", resumedById:who?.id||null, resumeOp:op});
    if (SAFE_ID.test(pzResumedEid(lp))){ if (!(await pzLineOnce(j.id, pzResumedEid(lp), "resumed", pzResumedRec(lp, j.status)))) toast("Saved, but the timeline entry couldn't be recorded yet — it is tried again later.", "bad"); }
    else await logEvent(j.id, "resumed", pzResumedRec(lp, j.status));
    const tabs = ["overview","tasks","readings","notes","media","leak","materials","safety","completion","help","timeline"];
    playChime("tap"); toast(`Resumed — ${STATUS[j.status]?.label||j.status}. Handover: ${String(p.note||"").slice(0,120)}`);
    openJob(j.id, tabs.includes(p.tab) ? p.tab : "overview");
  });
}
/* The colleagues a job may be forwarded to: active technicians of the company, not the forwarder and not the one who has it.
   ok = the same check as an office reassign passes, and (owner choice) EVERY licence warning blocks a Forward too (schedCheck
   ctx.forward) — greyed, with the reason. ctx: fresh rules / jobs (calFresh) when given. */
function forwardCands(j, ctx){
  return fieldUsers().filter(u=>u.id!==S.userId && u.id!==j.technicianId).sort((a,b)=>String(a.name).localeCompare(String(b.name))).map(u=>{
    const chk = schedCheck(checkInput(j, {techId:u.id}), Object.assign({}, ctx||{}, {forward:true}));
    return {u, ok:!chk.blocks.length, why:chk.blocks[0]||"", warn:chk.warns[0]||""};
  });
}
function forwardJobForm(j){
  if (!canForward(j) || needSignal()) return;
  const cands = forwardCands(j), forOther = j.technicianId!==S.userId;
  const b = el(`<form class="pzform" data-online>${modalHead("Forward job", j.refNumber+" · to a colleague")}
    <fieldset class="field" style="border:0;padding:0;margin:0;min-width:0"><legend style="font-weight:700;margin-bottom:6px">Forward to *</legend><div class="stack tight" data-fwdlist tabindex="-1">${cands.length ? cands.map(c=>`<label class="check${c.ok?"":" off"}" data-fwd="${esc(c.u.id)}"${c.ok?"":` aria-disabled="true"`}><input type="radio" name="ft" value="${esc(c.u.id)}" ${c.ok?"":"disabled"}><span><b>${esc(c.u.name)}</b>${licOf(c.u)!=="none"?` · ${esc(licOf(c.u))}`:""}${c.ok?(c.warn?`<div class="hint">${esc(c.warn)}</div>`:""):`<div class="hint" data-why>Not possible: ${esc(c.why)}</div>`}</span></label>`).join("") : `<div class="hint">No colleague in the company to forward to.</div>`}</div>
      <div class="hint">Only colleagues whose licence fits this job can be chosen (the office's assign check, and every licence, trade, supervisor-licence or expired gas certificate / trade licence warning counts as a “no” here; an expired credential of type “Other” does not). The job keeps its visit time and stays paused; it becomes theirs at once${forOther?"":" and you lose access to it"}. The office and ${cands.length?"they":"the new technician"} are told.</div></fieldset>
    <div class="field mt"><label for="pzF">Note for them (optional)</label><textarea id="pzF" name="fn" maxlength="600" placeholder="Why you are forwarding it, what is next."></textarea></div>
    ${unsentFormPart(j)}
    <div class="mf"><button type="button" class="btn" data-close>Back</button><button class="btn primary" data-fwdsave data-online>${icon("send","sm")} Forward</button></div></form>`);
  showModal(b);
  autoDraft(b, {jobId:j.id, name:"forward", noConflict:true});
  onSubmit(b, ()=> once("status:"+j.id, async ()=>{
    const to = radioVal(b, "ft"), tu = to ? userById(to) : null;
    /* Never focus a disabled choice: the first one that can be chosen, else the list. */
    if (!tu){ fieldErr($("input[name=ft]:not(:disabled)", b) || $("[data-fwdlist]", b), "Choose the colleague to forward the job to."); return; }
    const fnote = b.fn.value.trim();
    const left = await pzLeft(j, b);
    /* The same fresh reads as an office reassign (company rules, teams, the new technician's licence, every job for overlaps). */
    const fr = await calFresh([to, j.supervisorId]); if (!fr) return;
    /* PZ5 (review PZ4 W1, P-3): the operation id is kept per form and user — a re-tap after "result unknown" finds the earlier
       write (late); the time is fresh on every try. Known gap: a re-tap after the new technician forwarded it on is refused. */
    const who = me(), op = pzFormOp(b); let at = now(), from = null, chk = null;
    const r = await pzTx(j, cur=>{
      from = null; chk = null; /* S4: reset per attempt */
      if (!isPaused(cur)) return `${cur.refNumber||j.refNumber} is not paused — only a paused job can be forwarded (Pause it first). Nothing was changed.`;
      if (!canForward(cur)) return g3NoDecide(cur) ? PZ_G2_MSG+" — nothing was changed." : "You can no longer forward this job (reassigned, or your role changed). Nothing was changed.";
      if (cur.technicianId===to) return `${cur.refNumber||j.refNumber} is already ${tu.name}'s. Nothing was changed.`;
      chk = schedCheck(checkInput(cur, {techId:to}), Object.assign({}, fr, {forward:true}));
      if (chk.blocks.length) return `Not forwarded — ${chk.blocks[0]} Nothing was changed.`;
      from = cur.technicianId||null;
      const data = {technicianId:to, forwarded:{by:who?.name||"", byId:who?.id||null, toId:to, to:tu.name||"", at, op, note:fnote, fromId:from}, paused:Object.assign({}, cur.paused, {handAt:at})};
      if (from) data.lastTechId = from; /* R39g: the technician it is taken from (see the job form) */
      const nt = jobTeamFor(cur, to); if (nt!==(cur.teamId||null)) data.teamId = nt;
      return Object.assign(data, unsentMerge(cur, left));
    }, false, cur=>{ const ok = cur.technicianId===to && !!cur.forwarded && !!op && cur.forwarded.op===op && (cur.forwarded.byId||null)===(who?.id||null);
      if (ok){ from = cur.forwarded.fromId||null; at = cur.forwarded.at; } return ok; });
    if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad"); render(); return; }
    b._pzOp = null;
    const fromName = userById(from)?.name||"";
    /* S2 (review PZ5): eventAt = the time of the try that worked (shown and sorted by it, also after a late success). */
    await logEvent(j.id, "forwarded", {eventAt:at, note:`Forwarded by ${who?.name||"?"}${forOther&&fromName?` (from ${fromName})`:""} to ${tu.name} (paused)${fnote?` — ${fnote}`:""}`+(left.length?` · not sent yet from ${who?.name||"the"}'s phone: ${pzUnsentText(left)}`:""), fromTechId:from, toTechId:to});
    /* Notices: job ref and names only — never a customer detail or the typed note.
       PZ4 (decision (b), Claude's choice after review PZ3): the office notice has a fixed id (fwd_<job>_<time>, never twice) and
       is for the old AND the new technician's teams; the job's named supervisor gets their own copy (<id>_sup) — not when they
       forwarded it or it was forwarded to them. */
    /* PZ5 (review PZ4 suggestion): the supervisor copy only to an ACTIVE named supervisor (pzSupOf), not the forwarder or `to`. */
    const fid = "fwd_"+j.id+"_"+tsId(at), fs0 = pzSupOf(j, S.userId), fsup = fs0 && fs0!==to ? fs0 : null;
    const fo = SAFE_ID.test(fid) ? await pzSendPair(fid, `${j.refNumber} forwarded by ${who?.name||"?"} to ${tu.name}.${left.length?` Some work is still on ${who?.name||"their"}'s phone, not sent yet.`:""}`,
      {toRole:"office", jobId:j.id, kind:"forward", fromId:who?.id||null, teamIds:pzTeamIds(from, to)}, fsup, `${j.refNumber}, which you supervise, was forwarded by ${who?.name||"?"} to ${tu.name}.`, false) : {ok:false};
    await notify(`${who?.name||"A colleague"} forwarded ${j.refNumber} to you (${fmtDate(j.scheduledAt)}) — it is paused: open it for the handover note.`, {toUser:to, jobId:j.id});
    if (from && from!==S.userId) await notify(`${j.refNumber} was forwarded by ${who?.name||"?"} to ${tu.name}. It is no longer on your schedule.`, {toUser:from, jobId:j.id});
    const warn = chk && chk.warns.length ? ` Warning: ${chk.warns[0]}` : "";
    draftDone(b); closeOverlay(); draftsRefresh();
    if (!visibleJobs().some(x=>x.id===j.id)) S.view.jobId = null;
    toast(`Forwarded ${j.refNumber} to ${tu.name}. ${fo.ok ? "The office was told." : "The office notice could not be sent — tell the office."}${warn}`, fo.ok ? undefined : "bad"); render(); scrollMainTop();
  }));
}

/* ---- Office: the Paused list (owner, dispatcher, supervisor — their team scope) ---- */
const pausedJobs = ()=> visibleJobs().filter(isPaused).sort((a,b)=> ts(a.paused.at)-ts(b.paused.at));
function renderPaused(){
  const list = pausedJobs();
  const wrap = el(`<div class="lpage"><div class="pagehead"><div><h1>Paused jobs</h1><div class="sub">Paused jobs, oldest first. The office gets a notice at each pause, and once more when a job has been paused more than ${PZ_LATE_DAYS} days.</div></div></div><div id="list"></div></div>`);
  const box = $("#list", wrap);
  if (!list.length){ box.appendChild(el(`<div class="card">${emptyState("clock","No paused jobs.")}</div>`)); return wrap; }
  box.appendChild(listRows(list, j=>{
    const p = j.paused, t = userById(j.technicianId), d = pauseDays(p);
    const r = el(`<button type="button" class="jrow pzrow" data-pz="${esc(j.id)}"><span class="jt"><b class="mono">${d}</b><span>day${d===1?"":"s"}</span></span>
      <span class="ltx"><b>${esc(j.refNumber)} · ${esc(t?.name||"Unassigned")}${pauseLate(p)?` <span class="pill bad" data-pzlate>Over ${PZ_LATE_DAYS} days</span>`:""}${unsentEntries(j.unsentOn).map(([, u])=>` <span class="pill warn" data-pzunsent>Work on ${esc(firstName(u.by)||"a colleague")}'s phone</span>`).join("")}</b>
      <span>${esc(pauseReasonText(p))} · left: ${esc(PAUSE_SITES[p.site]||"—")} · since ${esc(fmtDate(p.at))}</span><span>${esc(String(p.note||"").slice(0,140))}</span></span>${jobPill(j)}</button>`);
    r.addEventListener("click", ()=>openJob(j.id)); return r;
  }));
  return wrap;
}
/* Background (every minute and after each sync):
   (1) this phone clears "work still on <name>'s phone" on jobs it marked, once nothing is left here;
   (2) office devices only (owner, supervisor, dispatcher), online: ONE notice to the office for each pause that passed 3 days
       (fixed id pause3d_<job>_<pause time> — notifyOnce, never twice; confirmed ids kept on this phone, ids only);
   (3) the device of the person who paused: the pause notice (pause_<job>_<pause time>) if it could not be sent at the pause. */
const PZ_KEY = ()=> "sr_pz3d_"+mode;
let PZ_RUN = false;
const pzDone = ()=>{ try{ const a = JSON.parse(lsGet(PZ_KEY())||"[]"); return new Set(Array.isArray(a) ? a.filter(x=>typeof x==="string" && SAFE_ID.test(x)) : []); }catch(e){ return new Set(); } };
async function pzTick(){
  if (PZ_RUN || !me() || BUSY_N) return; PZ_RUN = true;
  try{
    /* The list of drafts on this phone must be read first (after a page load it is still empty) — else the mark could be
       cleared while typing is still kept here. */
    if (S.jobs.some(x=> x && unsentMine(x.unsentOn))) await draftsRefresh();
    for (const j of S.jobs.filter(x=> x && unsentMine(x.unsentOn) && !pzUnsent(x).length)){
      if (isOffline() || BUSY_N) break;
      /* W2: only this device's entry, and only if the server still holds the same one (same person, device and time) — read
         fresh in one step (pzTx); another person's or device's entry is never touched. */
      const mine = unsentEntries(j.unsentOn).find(([, v])=> unsentIsMine(v)), at0 = mine ? mine[1].at : null, by = (mine && mine[1].by) || me()?.name || "";
      const r = await pzTx(j, cur=>{ const all = unsentEntries(cur.unsentOn), hit = all.find(([, v])=> unsentIsMine(v) && v.at===at0);
        if (!hit) return null; const o = {}; all.filter(x=>x!==hit).forEach(([k, v])=>{ o[k] = v; }); return {unsentOn:Object.keys(o).length ? o : null}; }, true);
      if (r.ok && r.patch) await logEvent(j.id, "edited", {note:`No unsent work is left on ${by}'s phone for this job (sent, saved or discarded).`});
    }
    const done = pzDone(); let add = false;
    /* PZ3: only pauses made by this build (nv) and not older than PZ_LATE_DAYS (the 3-day notice covers those). */
    if (!isOffline() && !isSolo()) for (const j of S.jobs.filter(x=> isPaused(x) && x.paused.byId===S.userId && Number(x.paused.nv)>=PZ_NOTE_MIN && !pauseLate(x.paused))){
      const nid = pzNoticeId(j.id, j.paused), ids = pzNoteIds(nid, pzSupFor(j, j.paused, j.paused.byId));
      if (!SAFE_ID.test(nid) || ids.every(x=> done.has(x) || NOTE_OK.has(x))) continue;
      const r = await pzNoticeSend(j, j.paused, true);
      if (r.ok){ ids.forEach(x=>done.add(x)); add = true; }
    }
    if (OFFICE_ROLES.includes(S.role) && !isOffline()){
      for (const j of pausedJobs().filter(x=>pauseLate(x.paused))){
        /* PZ4: for the technician's teams (teamIds, at the time it is sent); the named supervisor's own copy (…_sup). */
        /* S5 (review PZ5): the supervisor copy for every pause, also older (nv 3) ones — pzSendPair writes the office notice
           without the supervisor (notTo), so there is no double notice (pzSupFor's nv gate is for the late FIRST notice only). */
        const nid = "pause3d_"+j.id+"_"+tsId(j.paused.at), sup = pzSupOf(j, null), ids = pzNoteIds(nid, sup);
        if (!SAFE_ID.test(nid) || ids.every(x=> done.has(x) || NOTE_OK.has(x))) continue;
        const msg = `${j.refNumber} has been paused for more than ${PZ_LATE_DAYS} days (since ${fmtDate(j.paused.at)}) — ${userById(j.technicianId)?.name||"unassigned"}. Reason: ${PAUSE_REASONS[j.paused.reason]||"Other"}.`;
        const r = await pzSendPair(nid, msg, {toRole:"office", jobId:j.id, kind:"pause3d", teamIds:pzJobTeams(j)}, sup, `${msg} You supervise this job.`, true);
        if (r.ok){ ids.forEach(x=>done.add(x)); add = true; }
      }
    }
    /* PZ5 (review PZ4 suggestion): a Resume by this person whose "resumed" line is missing (its answer was lost and the live
       update removed the button — no re-tap) gets it now, fixed id resumed_<resumeOp> (never twice). Last PZ_LATE_DAYS only. */
    if (!isOffline()) for (const j of S.jobs.filter(x=> x && x.lastPause && typeof x.lastPause==="object" && !isPaused(x) && x.lastPause.resumedById===S.userId && x.lastPause.resumeOp && ts(x.lastPause.resumedAt) > Date.now()-PZ_LATE_DAYS*DAY)){
      const eid = pzResumedEid(j.lastPause), dk = "tl_"+j.id+"_"+eid;
      if (!SAFE_ID.test(eid) || !SAFE_ID.test(dk) || done.has(dk) || BUSY_N) continue;
      if ((S.jobSub[j.id]?.events||[]).some(e=> e && e.id===eid)){ done.add(dk); add = true; continue; }
      if (await pzLineOnce(j.id, eid, "resumed", pzResumedRec(j.lastPause, j.status))){ done.add(dk); add = true; }
    }
    if (add){ lsSet(PZ_KEY(), JSON.stringify([...done].slice(-300))); try{ renderTop(); }catch(e){} }
  }catch(e){ console.error("pause check", e); }
  finally{ PZ_RUN = false; }
}
setInterval(()=>{ pzTick(); }, 60000);
