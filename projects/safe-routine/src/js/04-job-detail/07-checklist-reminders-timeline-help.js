/* ---- completion checklist ---- */
/* Canceled / left job: the item that replaces "left in safe operating condition", or null when that item applies as normal.
   Owner decisions (rounds 14b / 14c): work recorded → normal "left safe" for every option except "Left unsafe" (an open red
   tag) and "Left OFF" (the technician's own statement). No work recorded → "Did not touch" and "Other" both need the
   technician's statement "I did not work on or change the appliance" ("Other" also needs its reason). All are safety items. */
const STMT_WHO = "Only a person who was on site for this job (the person who recorded the cancel, or someone with field work recorded on it), or the job's named G2/G1 supervisor, can confirm this. On a gas job it must be a G2 or G1 (R32). The owner, a Team Leader or the job's named supervisor can send the job back so that person confirms it.";
/* W-9 (round 17b): on a gas job with a G3 technician, the G3 can never confirm it — say who must, and how to name one. */
const STMT_G3 = "A G2/G1 must confirm this. Name a G2/G1 supervisor (owner, with a reason, once work has started).";
/* R39g S1 (review R39f): a record made "as reported by the technician (by phone)" — its author was not on site and can't confirm
   (canStateCancel); the hint says so, the same as the cancel record itself. */
const STMT_WHO_REP = "Only the technician on the job who reported it, someone with field work recorded on it, or the job's named G2/G1 supervisor can confirm this — not the person who recorded it as reported by phone (they were not on site). On a gas job it must be a G2 or G1 (R32). The owner, a Team Leader or the job's named supervisor can send the job back so that person confirms it.";
const stmtWho = j=>{ const w = j && j.canceled && typeof j.canceled==="object" && j.canceled.asReported ? STMT_WHO_REP : STMT_WHO;
  return gasLicRules(j) && !!j.technicianId && licOf(userById(j.technicianId))==="G3" ? STMT_G3+" "+w : w; };
function cancelLeftSafeItem(j){
  const c = j.canceled, lv = c.leave||{};
  if (ocxIsOffice(j)) return null; /* R39e: an office cancel is not an on-site cancel record */
  /* R39e (owner answer after review R39d): an Accept on a STARTED gas job records the site state also with "Did not touch" /
     "Other" — then the state's item AND (no work recorded) the "did not work on" statement are both needed. */
  const part = lv.kind==="partial", nwAlso = !part && noWorkRecorded(j), nwOk = !nwAlso || !!c.noWork, nwTxt = nwAlso ? " and “did not work on or change the appliance”" : "";
  if (lv.state==="off") return {label:`appliance left OFF (not operating) — technician's statement${nwTxt}`, ok:!!c.leftOff && nwOk, safety:true, tab:"tasks", hint:`The technician confirms “I left the appliance OFF and not operating”${nwTxt} on the To-do tab. `+stmtWho(j)};
  if (lv.state==="unsafe" && !gasRules(j)){ if (part) return null; } /* R34: no red tags without gas rules */
  else if (lv.state==="unsafe") return {label:`appliance left unsafe — open red tag recorded${nwAlso?" and “did not work on or change the appliance” confirmed":""}`, ok:unsafeTagOk(j) && nwOk, bad:true, safety:true, tab:"safety", hint:"Record the red tag on the Safety tab (a removed red tag, or one on another appliance, doesn't count)."+(nwAlso?" The technician also confirms “I did not work on or change the appliance” on the To-do tab.":"")};
  if (part) return null;
  if (!noWorkRecorded(j)) return null;
  if (lv.kind==="other") return {label:"other situation — reason and “did not work on or change the appliance” confirmed", ok:!!String(lv.other||"").trim() && !!c.noWork, safety:true, tab:"tasks", hint:"Write the reason in the cancel details. The technician confirms “I did not work on or change the appliance” on the To-do tab. "+stmtWho(j)};
  return {label:"confirmed: did not work on or change the appliance", ok:!!c.noWork, safety:true, tab:"tasks", hint:"The technician confirms it on the To-do tab. "+stmtWho(j)};
}
/* When work started on this job: the first "Working" step in the timeline. 0 = it was Working but the step isn't in the
   loaded timeline (every photo counts then); null = never Working. */
function workStartAt(j){
  const t = sub(j.id).events.filter(x=>x.type==="status" && x.status==="working").map(x=>ts(x.at)).filter(n=>n>0);
  if (t.length) return Math.min(...t);
  /* A canceled job: the status when it was canceled — a later send-back sets "working" but is not the start of work (round 14d). */
  return (j.canceled ? j.canceled.status==="working" : j.status==="working") ? 0 : null;
}
/* No work recorded on the appliance (owner decision round 14c). Work = readings saved, a leak test result, a red tag record on
   this job, a "Work done" entry, materials / parts, photos or attachments added after work started, a finished (ticked)
   to-do task, or a cancel record that ever said "Worked on it partly" (now or in its history). Uses the loaded records —
   call freshWork() first before saving anything that depends on it. */
const WORK_MSG = "Work is recorded on this job (readings, a leak test, a red tag, Work done, materials, photos after work started, finished tasks, or “Worked on it partly”)";
function noWorkRecorded(j){
  const r = j.readings||{}, s = sub(j.id), c = j.canceled||{};
  const readings = !!r.savedAt || objList(r.attachments).length>0 || Object.keys(r).some(k=>!READING_META.has(k) && r[k]!==undefined && r[k]!==null && r[k]!=="" && r[k]!==false);
  const leak = !!effectiveLeak(j) || j.leakTest?.status==="completed";
  const tag = S.hazards.some(h=>h.jobId===j.id);
  const partial = [c].concat(objList(c.history)).some(x=>x && x.leave && x.leave.kind==="partial");
  const ws = workStartAt(j), after = x=> ws!==null && ts(x.at) >= ws;
  const files = objList(s.media).some(after) || objList(s.notes).some(n=>objList(n.attachments).length>0 && after(n));
  const other = objList(s.materials).length>0 || workLog(j).length>0 || todoTasks(j).some(t=>t.done);
  return !readings && !leak && !tag && !partial && !files && !other;
}
/* Owner rule (R39c, Dec 2026): "Nobody can close a gas job without a minimum of G2." Cancel: if nobody touched anything the job
   can be canceled as before; once a gas-rule job has STARTED only a G2/G1 with a TSSA number may cancel it.
   Started (Claude's definition after review R39c, ROADMAP, safety first):
   - the job ever reached On site: the status now is On site or later, OR it was On site before and the step was undone
     (j.onSiteAt, set the first time; for older jobs j.arrivedAt or an On site / Working step in the loaded timeline);
   - or any field record: work recorded (noWorkRecorded: readings, a leak test, a red tag, Work done, materials, finished tasks,
     files after work started), any photo or file, a help request ("Ask Team Leader"), a hazard report on the job;
   - or a note — except a note by a known office person (owner / supervisor / dispatcher / accountant) who is neither the job's
     technician nor its named supervisor (a note with no known author counts; a G2 supervisor doing field work counts);
   - or a pause (now or earlier) set by the technician — a pause set by the office for a G3 (g3Proxy) does not count alone.
   "En route" alone is not started. Uses the loaded records — call freshWork() and jobHzReportsFresh() first when saving. */
const JOB_STARTED_STATUSES = ["arrived","working","completion_review","completed"];
const STARTED_STEPS = new Set(["arrived","working"]); /* a cancel also logs a review step — that is not "on site" */
function jobStarted(j){
  if (!j) return false;
  if (JOB_STARTED_STATUSES.includes(j.status) || !!j.onSiteAt || !!j.arrivedAt || !noWorkRecorded(j)) return true;
  /* Review R39d S3: work still on someone's phone (j.unsentOn, any entry). R39e: the technician answered an office cancel with
     "I already worked on it" (kept in ocxHist / on the request). */
  if (unsentEntries(j.unsentOn).length || objList(j.ocxHist).some(h=> h && h.state==="tech_worked") || (!!j.cancelReq && typeof j.cancelReq==="object" && !!j.cancelReq.worked)) return true;
  const s = sub(j.id);
  if (objList(s.events).some(e=> e.type==="status" && STARTED_STEPS.has(e.status))) return true;
  if (objList(s.media).length>0 || objList(s.help).length>0) return true;
  const officeOnly = id=>{ const u = id ? userById(id) : null; return !!u && !fieldRoles.includes(u.role) && id!==j.technicianId && id!==j.supervisorId; };
  if (liveNotes(s).some(n=> !officeOnly(n.byId))) return true;
  /* a pause by someone acting for the technician (office, or the named supervisor — g3Proxy) is not field work */
  const pzSelf = p=>{ if (!p || typeof p!=="object") return false; const id = p.byId;
    if (!id || id===j.technicianId || id===(j.forwarded||{}).fromId) return true;
    const u = userById(id); return !u || (fieldRoles.includes(u.role) && id!==j.supervisorId); };
  if (pzSelf(j.paused) || pzSelf(j.lastPause)) return true;
  return objList(S.hzreports).some(r=>r && r.jobId===j.id);
}
const cancelLicOk = j=> !gasRules(j) || !jobStarted(j) || safetyLicOk(me());
const CANCEL_G2_MSG = "This gas job has started — only a G2 or G1 gas technician with a TSSA certificate number can cancel it now (owner rule: nobody closes a started gas job below G2). The office can send a cancel request; a G2 or G1 with a TSSA number who has this job answers it.";
/* Review R39c W1 (Claude's choice, ROADMAP): on a gas-rule job "Worked on it partly" (and with it the state the appliance was
   left in) is recorded only by a G2/G1 with a TSSA number — new cancel and change of a cancel record. This also covers S-e: an
   office person without a gas licence can't change the "state left in" of a gas cancel record. */
const cancelPartialOk = j=> !gasRules(j) || safetyLicOk(me());
const CANCEL_PARTIAL_MSG = "“Worked on it partly” on a gas job: only a G2 or G1 with a TSSA certificate number can record or change it (owner rule: a started gas job is canceled by a G2 or G1)";
/* Fresh red tags and fresh job records (photos, materials, timeline) before deciding "no work recorded". */
async function freshWork(j){
  if (!(await freshHazards({noRender:true}))) return false;
  if (!(await loadJobSub(j.id))){ toast("Couldn't check the latest work records for this job. Try again — nothing was saved.", "bad"); return false; }
  return true;
}
/* safety:true items can never be skipped (no "Close anyway"). Other missing items can be closed anyway with a reason. */
function completionItems(j){
  const s = sub(j.id), items = [];
  const hz = jobHazards(j), imm = hz.filter(isImmediate);
  /* To-do list (if the job has one): each task ticked, or skipped with a reason. Not a safety item. */
  if (todoTasks(j).length){ const open = openTasks(j); items.push({label:open.length?`to-do: ${open.length} task${open.length>1?"s":""} left`:"to-do list finished", ok:!open.length, tab:"tasks", hint:"Tick each task, or skip it with a reason."}); }
  items.push({label:"a work note", ok:liveNotes(s).length>0, tab:"notes", hint:"What you found and what you did."});
  items.push({label:"at least one photo", ok:s.media.length>0, tab:"media", hint:"Before / after or the nameplate."});
  /* Fail / Inconclusive blocks closing unless the appliance is red-tagged. Only a later completed (passing) re-test replaces
     the result — Skip / "not recorded" do not. This safety block applies even when the leak test module is turned off. */
  /* R34: the leak test is a gas record — gas-rule jobs only. */
  const k = gasRules(j) ? leakResultKind(effectiveLeak(j)) : null;
  if (gasRules(j) && ((k && k!=="pass") || S.config.modules.leakTest)){
    if (k && k!=="pass") items.push({label:`leak test result: ${k==="fail"?"FAIL":k==="inconclusive"?"inconclusive":"unknown"}${hz.length?" (appliance red-tagged)":""}`, ok:hz.length>0, bad:!hz.length, safety:true, tab:"leak", hint:"The leak test did not pass. Fix and re-test and record a Pass, or red-tag the appliance."});
    else items.push({label:"leak test recorded or skipped", ok:["completed","skipped"].includes(j.leakTest?.status), tab:"leak", hint:leakRelevant(j)?"Recommended for this job.":"Optional — record or skip."});
  }
  const def = readingDef(j); const req = def.checks.filter(c=>c[2]);
  /* R34 (owner decision): on the no-licence path "work area left safe" is NOT a safety item — it can be closed with a
     reason (the "Close anyway" reason). Electrical / plumbing keep it as a safety item (G5). */
  const noLic = jobPath(j)==="nolicence" && !gasRules(j);
  req.forEach(([k,label])=>{
    if (noLic){
      const ci = k==="leftSafe" && j.canceled ? cancelLeftSafeItem(j) : null;
      if (ci) items.push(Object.assign(ci, {safety:false, bad:false}));
      else items.push({label:label.charAt(0).toLowerCase()+label.slice(1), ok:k==="leftSafe" ? leftSafeOk(j) : !!(j.readings||{})[k], tab:"readings", hint:"Tick it under Checks, or close with a reason."});
      return;
    }
    if (k==="leftSafe" && imm.length) items.push({label:"appliance is red-tagged — gas shut off", ok:imm.every(h=>stepOk(h.gasShutOffAt)), bad:true, safety:true, tab:"safety", hint:"Record the time the gas was shut off on the red tag."});
    /* Owner decision (round 14b): canceled on site with no work recorded on the appliance — "left in safe operating
       condition" is replaced by the person's own confirmation that they did not work on or change it. Not skippable. */
    else if (k==="leftSafe" && j.canceled && cancelLeftSafeItem(j)) items.push(cancelLeftSafeItem(j));
    else items.push({label:label.charAt(0).toLowerCase()+label.slice(1), ok:k==="leftSafe" ? leftSafeOk(j) : !!(j.readings||{})[k], safety:k==="leftSafe", tab:"readings", hint:(k==="leftSafe" && stmtWho(j)!==STMT_WHO ? STMT_G3+" " : "")+(k==="leftSafe" && (j.readings||{}).leftSafe ? "A red tag was removed after this was saved. Confirm it again in Readings." : "Confirm it in Readings.")});
  });
  if (imm.length) items.push({label:"red tag steps 1–3 recorded (gas shut off, customer informed, gas utility told)", ok:imm.every(h=>!immStepsMissing(h)), bad:true, safety:true, tab:"safety", hint:"Record each step with its time on the red tag."});
  const other = hz.filter(h=>!isImmediate(h));
  if (other.length) items.push({label:"red tag: distributor notice time recorded", ok:other.every(h=>stepOk(h.distributorNotifiedAt)), tab:"safety", hint:"Record when the gas distributor was told."});
  /* Round 16 A-5 (R28 at work time): a G3 above G3 scope (or on a first activation) without valid supervision.
     A safety item when the company rule is "require"; otherwise a warning that can be closed with a reason. */
  if (supMissing(j)){ const req = companyRules().g3Scope==="require"; items.push({label:"G3 supervision valid (R28 / R32)", ok:false, bad:true, safety:req, tab:"overview", hint:cap(g3SupIssue(j))+". "+(req?"The owner corrects the supervisor on the job (Edit, with a reason) before it can be closed.":"Company rule: warning only.")}); }
  items.push({label:"help requests answered", ok:s.help.every(h=>h.status==="resolved"), tab:s.help.length?"help":"overview", hint:"Wait for the Team Leader's answer."});
  /* CR1: closing reminders. reminder:true items never block (Submit for review / approval); "Required" company items block
     Submit like the other items (not safety items: an approver can still close anyway with a reason). */
  crDefs(j).forEach(d=>{ const st = crStatus(j, d), s0 = crState(j, d.id);
    items.push({label:(d.company?"company reminder: ":"reminder: ")+d.text, ok:st!=="open", reminder:d.mode!=="required", company:d.company, crId:d.id, tab:"completion",
      prevReason:st==="open" && crSentBackSkip(s0) ? String(s0.reason||"") : "", sentBack:st==="open" && crSentBackSkip(s0), sentBackAtSubmit:st==="open" && crSentBackSkip(s0) && s0.atSubmit===true,
      hint:d.mode==="required" ? "Company reminder — must be ticked to submit. Tick it here." : `Reminder — tick it, or skip it${d.reasonReq?" with a short reason":""}. It does not block “Submit for review”.`}); });
  return items;
}
/* ---- CR1: closing reminders (owner principle, ROADMAP "The app is also a reminder", Dec 2026) ----
   1. "Work area cleaned up" on every trade's closing checklist (gas, electrical, plumbing, refrigeration, no-licence). A reminder,
      NOT a code rule: it can be skipped, but skipping needs a short reason (saved on the job). CR1c (owner decision, option c):
      no-licence trades get it too; their old item "Work area left clean and safe" is now "Work area left safe" (leftSafe, R34 —
      unchanged behaviour: blocks the technician's submit, an approver can close with a reason).
   2. Company reminders (S.config.closeReminders): the owner's own closing items per trade path, "Reminder only" (can be skipped,
      reason optional) or "Required" (must be ticked to submit). Always labelled "Company reminder", never with a code reference.
   3. Job record: j.closeRem = {id: {done | skipped+reason, text, by, byId, at}}. At "Submit for review" (and Solo "Finish & close")
      a copy of the item definitions (text + mode) is saved as j.closeRemSnap: a submitted / closed job keeps those items even if
      the owner edits the company list later. Open jobs (not submitted) use the current company list.
   Canceled jobs (on site or by the office) get no closing reminders (Claude's choice — owner question in the CR1 report). */
const CR_MAX = 120;
const CR_REASON_MAX = 200;
const CR_CLEAN = {id:"cleanup", text:"Work area cleaned up", mode:"reminder", company:false, reasonReq:true};
const CR_MODES = {reminder:"Reminder only", required:"Required"};
const CR_NOTE = "Company reminders are the company's own habits — not TSSA / CSA code rules. They are shown as “Company reminder” on the closing checklist.";
const crNorm = x=>{
  if (!x || typeof x!=="object") return null;
  const id = typeof x.id==="string" && /^cr_[a-z0-9]{1,24}$/.test(x.id) ? x.id : null;
  const text = String(x.text??"").replace(/\s+/g, " ").trim().slice(0, CR_MAX);
  const paths = Array.isArray(x.paths) ? PATH_KEYS.filter(p=>x.paths.includes(p)) : [];
  if (!id || !text || !paths.length) return null;
  return {id, text, paths, mode:x.mode==="required"?"required":"reminder"};
};
/* The company list as stored (raw = a list read fresh from the server, else S.config). Bad or duplicate entries are dropped. */
function crCompanyList(raw){
  const seen = new Set();
  return (Array.isArray(raw) ? raw : Array.isArray(S.config.closeReminders) ? S.config.closeReminders : []).map(crNorm).filter(c=>c && !seen.has(c.id) && seen.add(c.id));
}
const crSnapNorm = x=>{
  if (!x || typeof x!=="object" || typeof x.id!=="string" || !x.id) return null;
  const text = String(x.text??"").trim().slice(0, CR_MAX); if (!text) return null;
  return {id:x.id, text, mode:x.mode==="required"?"required":"reminder", company:x.company===true, reasonReq:x.reasonReq===true};
};
/* The closing reminders of a job. Submitted / closed: the copy saved at submit (none for a job submitted before CR1). */
function crDefs(j){
  if (!j || j.canceled) return [];
  if (!EDITABLE_READING_STATUSES.includes(j.status)) return Array.isArray(j.closeRemSnap) ? j.closeRemSnap.map(crSnapNorm).filter(Boolean) : [];
  const path = jobPath(j), out = [];
  out.push(Object.assign({}, CR_CLEAN));
  /* A job with no path (refrigeration) gets the gas items — the same handling as pathGasRules. */
  const p = path || "gas";
  crCompanyList().filter(c=>c.paths.includes(p)).forEach(c=>out.push({id:c.id, text:c.text, mode:c.mode, company:true, reasonReq:false}));
  return out;
}
const crRemOf = j=> j && j.closeRem && typeof j.closeRem==="object" && !Array.isArray(j.closeRem) ? j.closeRem : {};
const crState = (j, id)=>{ const s = Object.hasOwn(crRemOf(j), id) ? crRemOf(j)[id] : null; return s && typeof s==="object" ? s : null; };
/* CR1b W7: a skip given in the reminder box at submit (atSubmit) on a job that is open again (sent back) — the item is shown as
   open again (in the list and the box, with the old reason filled in); the skip record stays on the entry until it changes.
   CR1c: sendBackJob also marks the skips made with the row's Skip button, so every skipped item is asked again. CR1d (review W1):
   that mark is its own saved flag, sentBack:true (atSubmit stays false: the skip was NOT made at the submit). A new tick / skip
   saved after the send-back never carries sentBack (crSave / crSubmitPatch build a new entry). */
const crSentBackSkip = s=> !!s && s.skipped===true && (s.atSubmit===true || s.sentBack===true);
/* "done" | "skipped" | "open". A "Required" item can't be skipped. The clean-up item needs a reason to count as skipped.
   CR1b bug 2: states are kept by item id; an owner edit of the text or mode gives the item a new id (crForm), so a tick given
   for the old wording is never counted for the new one (the old entry stays in j.closeRem, unused — never shown, never blocks). */
function crStatus(j, d){
  const s = crState(j, d.id);
  if (s && s.done===true) return "done";
  if (crSentBackSkip(s) && EDITABLE_READING_STATUSES.includes(j?.status)) return "open";
  if (s && s.skipped===true && d.mode!=="required" && (!d.reasonReq || String(s.reason||"").trim())) return "skipped";
  return "open";
}
/* CR1b W6: the entry's earlier states (a tick or a skip, with who / when / reason) are kept in a small history (last 10).
   CR1c (review S3): an untick (done:false, who / when) is kept too. */
const CR_HIST_MAX = 10;
function crHist(s){
  if (!s || typeof s!=="object") return [];
  const h = Array.isArray(s.history) ? s.history.filter(x=>x && typeof x==="object") : [];
  if (s.done===true || s.done===false || s.skipped===true){ const e = {}; ["done","skipped","reason","atSubmit","sentBack","text","by","byId","at"].forEach(k=>{ if (s[k]!==undefined) e[k] = s[k]; }); h.push(e); }
  return h.slice(-CR_HIST_MAX);
}
const CR_CANCELED_MSG = "This job was canceled — closing reminders are not used on a canceled job. Nothing was saved.";
const CR_GONE_MSG = "This reminder was changed in the company settings — the list has been refreshed. Nothing was saved.";
/* Tick / untick / skip one reminder (same checks as a to-do task: fresh job, field work, editable status).
   CR1b bug 1: act = what the person pressed on the screen ("tick" | "untick" | "skip"); the change is checked against the server
   copy and refused when it no longer fits (e.g. already ticked on another device). CR1b W4: the save is worked out from the
   CURRENT server copy in one step (pzTx: a transaction when the database has them), so two people ticking different items at
   the same time don't erase each other. (A one-key "closeRem.<id>" update is not used: the preview database and the write check
   treat a dotted key as a plain field name.) The timeline line is built from what was saved.
   SERVER RULE NEEDED LATER (real backend): only field users allowed on the job (assigned technician / supervisor in scope) write
   jobs/*.closeRem, only while the job is open (not in review, closed or office-canceled). One exception (CR1d, review S2): the
   send-back (owner / supervisor / allowed approver, job waiting for review, together with the status change to "working") may
   write closeRem, but ONLY to add sentBack:true to entries that are already skipped and not done — nothing else changed. */
async function crSave(j, id, act, reason){
  if (!(await freshJob(j, EDITABLE_READING_STATUSES))) return false;
  if (!jobGate(j, can2.tick)) return false;
  if (j.canceled){ toast(CR_CANCELED_MSG, "bad"); renderMain(); return false; }
  if (!crDefs(j).some(x=>x.id===id)){ toast(CR_GONE_MSG, "bad"); renderMain(); return false; }
  /* CR1c (review S4): no separate jobWriteOk read here — the "closed / office-canceled / gone" checks it did are made by mk on the
     copy read inside pzTx (same messages; pzTx refreshes the job). */
  const who = {by:me()?.name||"", byId:S.userId||null, at:now()}; let saved = null, lateV = null;
  /* CR1c (review W1): pzTx's late check — the server copy already has THIS press (same who.at + byId, unique to this tap): a
     transaction that timed out but did arrive (or the database ran the same step again after a commit whose answer was lost)
     counts as saved and gets its timeline line. CR1d (review W2): a NEW tap by the user has a new who.at, so it is not matched
     here; mk below says "Already saved." when the entry already has the same state from the same user (no write, and no
     timeline line — a tick that timed out but arrived then has no "Reminder done" line). */
  let already = false;
  const late = c=>{ const s = crState(c, id); if (s && s.at===who.at && s.byId===who.byId){ lateV = s; return true; } return false; };
  const r = await pzTx(j, cur=>{ already = false;
    if (isClosed(cur) || ocxIsOffice(cur)) return ocxIsOffice(cur) && !isClosed(cur) ? OCX_STOP_MSG : "This job was closed on another device — nothing was saved.";
    if (!EDITABLE_READING_STATUSES.includes(cur.status)) return `${cur.refNumber||j.refNumber} was changed on another device (now ${STATUS[cur.status]?.label||cur.status}). The screen has been refreshed — nothing was saved.`;
    if (cur.canceled) return CR_CANCELED_MSG;
    const d = crDefs(cur).find(x=>x.id===id); if (!d) return CR_GONE_MSG;
    const st = crStatus(cur, d), s = crState(cur, id);
    /* CR1d (review W2): same user, same state already on the server (e.g. a re-tap after "result unknown") = already saved.
       CR1e (owner decision): for Skip the reason must be the same too; the same user's skip with a NEW reason is saved as a new
       skip below (the old one goes into history, new timeline line). Another user's skip is still refused. */
    const mine = !!s && !!who.byId && s.byId===who.byId;
    if (mine && ((act==="tick" && st==="done") || (act==="untick" && s.done===false) || (act==="skip" && st==="skipped" && String(s.reason||"")===String(reason||"").trim().slice(0, CR_REASON_MAX)))){ already = true; return null; }
    let v;
    if (act==="tick"){ if (st==="done") return "Already ticked on another device — nothing was saved."; v = {done:true}; }
    else if (act==="untick"){ if (st!=="done") return "Already unticked on another device — nothing was saved."; v = {done:false}; }
    else if (act==="skip"){ if (st==="done") return "It was ticked on another device — nothing was changed."; if (st==="skipped" && !mine) return "Already skipped on another device — nothing was saved.";
      if (d.mode==="required") return CR_GONE_MSG; v = {skipped:true, reason:String(reason||"").trim().slice(0, CR_REASON_MAX)}; }
    else return "Nothing was saved.";
    const h = crHist(s);
    saved = {d, v:Object.assign(v, {text:d.text}, who, h.length ? {history:h} : {})};
    return {closeRem:Object.assign({}, crRemOf(cur), {[id]:saved.v})};
  }, false, late);
  /* CR1d (review S3): refused because the job is closed / office-canceled → render() (side bar, tab counts), like jobWriteOk. */
  if (!r.ok){ if (r.why && r.why!=="gone") toast(r.why, "bad"); if (isClosed(j) || ocxIsOffice(j)) render(); else renderMain(); return false; }
  if (already && !r.late){ toast("Already saved."); renderMain(); return true; }
  const v = r.late && lateV ? lateV : saved ? saved.v : null;
  if (!v) return false;
  const note = v.done===true ? "Reminder done: " : v.skipped===true ? "Reminder skipped"+(v.reason?` (reason: ${v.reason})`:"")+": " : "Reminder unticked: ";
  await logEvent(j.id, "task", {note:note+(v.text||saved?.d.text||"")});
  return true;
}
/* A reason box. required=false: the reason may be left empty (resolves ""). null = cancelled. */
function crReasonBox(title, msg, okLabel, required){
  return new Promise(res=>{
    const b = el(`<form>${modalHead(title)}<p>${esc(msg)}</p><div class="field mt"><label>Reason${required?" *":" (optional)"}</label><input name="r" maxlength="${CR_REASON_MAX}"></div><div class="mf"><button type="button" class="btn" data-no>Cancel</button><button class="btn primary">${esc(okLabel)}</button></div></form>`);
    const ov = el(`<div class="overlay" role="dialog" aria-modal="true"></div>`); const box = el(`<div class="modal"></div>`);
    box.appendChild(b); ov.appendChild(box);
    let done = false; const finish = v=>{ if (done) return; done = true; ov.remove(); res(v); };
    ov._cancel = ()=>finish(null);
    ov.addEventListener("click", e=>{ if (e.target===ov) finish(null); });
    $$("[data-close]", b).forEach(x=>x.addEventListener("click", ()=>finish(null)));
    $("[data-no]", b).addEventListener("click", ()=>finish(null));
    b.noValidate = true; b.addEventListener("submit", e=>{ e.preventDefault(); const v = b.r.value.trim().slice(0, CR_REASON_MAX); if (required && !v){ fieldErr(b.r, "Give a short reason."); return; } finish(v); });
    $("#overlays").appendChild(ov);
    setTimeout(()=>b.r.focus(), 20);
  });
}
/* Before "Submit for review" / Solo "Finish & close": the reminders still open, in one list. The clean-up item needs a reason;
   company "Reminder only" items may be left without one. Resolves {id: reason} (submit), or null (go back). */
/* CR1b S8: solo=true (Solo "Finish & close"): the box says close, not submit. CR1b W7: an item skipped at the last submit (job
   sent back since) is listed again with the old reason filled in (i.prevReason; CR1c S2: the hint uses i.sentBack, so it is shown
   also when the old reason is empty; CR1d W1: "at the last submit" for a box skip, "before the last submit" for a row skip).
   CR1b S9: the clean-up "Reminder" pill has the same colour as on the checklist row (info). */
function crOpenBox(open, solo){
  return new Promise(res=>{
    const b = el(`<form data-cropenbox>${modalHead("Still open — reminders")}<p class="hint">${solo
        ? "These reminders are not ticked. They don't stop the job from being closed — check that nothing was forgotten. Go back to tick them, or finish and close with a reason."
        : "These reminders are not ticked. They don't stop the job from being submitted — check that nothing was forgotten. Go back to tick them, or submit with a reason."}</p>
      <div class="stack tight mt">${open.map((i, n)=>`<div class="field" data-cropen="${esc(i.crId)}"><label>${i.company?`<span class="pill nodot info">Company reminder</span> `:`<span class="pill nodot info">Reminder</span> `}${esc(cap(i.label.replace(/^(company )?reminder: /, "")))}</label>${i.sentBack?`<div class="hint" data-crprev>${i.sentBackAtSubmit?"Skipped at the last submit":"Skipped before the last submit"} — the job was sent back. Check it again.</div>`:""}<input name="r${n}" maxlength="${CR_REASON_MAX}" value="${esc(i.prevReason||"")}" placeholder="${i.company?"Why not done? (optional)":"Why not done? (needed to skip)"}"></div>`).join("")}</div>
      <div class="mf"><button type="button" class="btn" data-no>Go back</button><button class="btn primary" data-crsubmit>${solo?"Finish &amp; close anyway":"Submit anyway"}</button></div></form>`);
    const ov = el(`<div class="overlay" role="dialog" aria-modal="true"></div>`); const box = el(`<div class="modal"></div>`);
    box.appendChild(b); ov.appendChild(box);
    let done = false; const finish = v=>{ if (done) return; done = true; ov.remove(); res(v); };
    ov._cancel = ()=>finish(null);
    ov.addEventListener("click", e=>{ if (e.target===ov) finish(null); });
    $$("[data-close]", b).forEach(x=>x.addEventListener("click", ()=>finish(null)));
    $("[data-no]", b).addEventListener("click", ()=>finish(null));
    b.noValidate = true; b.addEventListener("submit", e=>{ e.preventDefault();
      const out = {};
      for (let n = 0; n < open.length; n++){ const i = open[n], inp = b["r"+n], v = inp.value.trim().slice(0, CR_REASON_MAX);
        if (!i.company && !v){ fieldErr(inp, "Give a short reason to skip “"+cap(i.label.replace(/^reminder: /, ""))+"”."); return; }
        out[i.crId] = v; }
      finish(out); });
    $("#overlays").appendChild(ov);
    setTimeout(()=>$("[data-no]", b)?.focus(), 20);
  });
}
/* The job fields written with the submit (cur = the job as read in the same save): skip reasons given in crOpenBox, and the copy
   of the item definitions (text + mode) that this job keeps from now on. Never refuses (the status save re-checks the job).
   CR1b bug 3: returns {patch, note}: note (timeline) lists only the skips actually saved here — an item ticked on another device
   while the box was open is not saved as skipped and not in the note.
   SERVER RULE NEEDED LATER (real backend): jobs/*.closeRemSnap is written only together with the status change to "Waiting for
   review" (or the Solo close), never on its own and never changed afterwards. */
function crSubmitPatch(cur, skips, who){
  const defs = crDefs(cur), rem = Object.assign({}, crRemOf(cur)), at = now(), done = [];
  defs.forEach(d=>{ if (!skips || !Object.hasOwn(skips, d.id) || d.mode==="required" || crStatus(cur, d)!=="open") return;
    const reason = String(skips[d.id]||"").trim().slice(0, CR_REASON_MAX); if (d.reasonReq && !reason) return;
    const h = crHist(crState(cur, d.id));
    rem[d.id] = Object.assign({skipped:true, reason, atSubmit:true, text:d.text, by:who?.name||"", byId:who?.id||null, at}, h.length ? {history:h} : {});
    done.push(d.text+(reason?` (reason: ${reason})`:"")); });
  const patch = {closeRemSnap:defs.map(d=>({id:d.id, text:d.text, mode:d.mode, company:d.company, reasonReq:d.reasonReq}))};
  if (done.length) patch.closeRem = rem;
  return {patch, note:done.length ? "Reminders not done: "+done.join("; ") : ""};
}
/* CR1b W5: the "Required" company items still open on the job copy read in the same save as the submit (null = none). */
function crRequiredOpen(cur){
  const open = crDefs(cur).filter(d=>d.mode==="required" && crStatus(cur, d)==="open");
  return open.length ? "Before submitting, add: "+open.map(d=>"company reminder: "+d.text).join(", ")+"." : null;
}
function jobChecklist(j){
  const items = completionItems(j); const done = items.filter(i=>i.ok).length;
  const wrap = el(`<div class="card"><div class="row" style="gap:14px"><div class="ring" style="--p:${Math.round(done/items.length*100)}"><span>${done}/${items.length}</span></div><div><h3>Closing checklist</h3><div class="hint">Trade team only. The technician submits when everything is in; the owner, a Team Leader or the job's named supervisor approves and the job is closed and archived. Safety items can't be skipped. The customer is not involved.</div></div></div>
    ${j.canceled && !ocxIsOffice(j)?`<div class="mt" data-cinfo></div><div class="hint">${isSolo()?"You close it with “Finish & close” (self-approved)":"The owner, a Team Leader or the job's named supervisor decides"}: items still missing can be closed with a reason; safety items can't be skipped.</div>`:""}
    <div class="stack tight mt" id="l"></div></div>`);
  if (j.canceled && !ocxIsOffice(j)) $("[data-cinfo]", wrap).appendChild(cancelInfoEl(j));
  /* CR1: before "Submit for review", ONE list of everything still open — what blocks the submit, and the reminders (they don't). */
  if (EDITABLE_READING_STATUSES.includes(j.status)){
    const block = items.filter(i=>!i.ok && !i.reminder), rem = items.filter(i=>!i.ok && i.reminder);
    const li = i=> `<li>${i.company?`<span class="pill nodot info">Company reminder</span> `:""}${esc(cap(i.label.replace(/^(company )?reminder: /, "")))}</li>`;
    $("#l", wrap).before(el(`<div class="callout ${block.length?"bad":rem.length?"warn":"ok"} mt" data-cropenlist>${icon(block.length||rem.length?"alert":"check","sm")}<div style="flex:1;min-width:0">${!block.length && !rem.length ? `<b>Nothing open</b> — ready for “Submit for review”.`
      : `<b>Still open before “Submit for review”</b>${block.length?`<div class="mt" data-crblock><b class="small">Must be done to submit (${block.length}):</b><ul style="margin:4px 0 0 18px">${block.map(li).join("")}</ul></div>`:""}${rem.length?`<div class="mt" data-crrem><b class="small">Reminders — don't block, but check (${rem.length}):</b><ul style="margin:4px 0 0 18px">${rem.map(li).join("")}</ul></div>`:""}`}</div></div>`));
  }
  const crEdit = can2.tick(j);
  items.forEach(i=>{
    if (i.crId){ $("#l", wrap).appendChild(crRow(j, i, crEdit)); return; }
    const r = el(`<div class="check" style="cursor:pointer;align-items:center"><span class="pill ${i.ok?"ok":i.bad?"bad":"warn"}">${i.ok?"Done":i.bad?"Not OK":"Needed"}</span><div style="flex:1"><b>${esc(cap(i.label))}</b>${i.ok?"":`<div class="hint">${esc(i.hint)}${i.safety?" Safety item — can't be skipped.":""}</div>`}</div>${i.ok?"":icon("chev","sm")}</div>`);
    if (!i.ok) r.addEventListener("click", ()=>{ S.view.jobTab = i.tab; renderMain(); });
    $("#l", wrap).appendChild(r);
  });
  return wrap;
}
/* CR1: a closing reminder row on the checklist — tick / untick, and Skip for a "Reminder only" item. */
function crRow(j, i, editable){
  const d = crDefs(j).find(x=>x.id===i.crId); if (!d) return el(`<div></div>`);
  const st = crStatus(j, d), s = crState(j, d.id) || {};
  const pill = st==="done" ? `<span class="pill ok">Done</span>` : st==="skipped" ? `<span class="pill slate">Skipped</span>` : d.mode==="required" ? `<span class="pill warn">Needed</span>` : `<span class="pill info">Reminder</span>`;
  /* CR1b W6/W7: the last earlier skip is shown under a tick; a skip from the last submit (sent back) is shown on the open row.
     CR1d W1: a row skip made before the last submit (sentBack) says "before the last submit". */
  const skipTxt = x=> `skipped by ${esc(x.by||"")}${String(x.reason||"").trim()?": "+esc(x.reason):" (no reason given)"}`;
  const lastSkip = Array.isArray(s.history) ? s.history.filter(x=>x && x.skipped===true).slice(-1)[0] : null;
  const meta = st==="done" ? `Done by ${esc(s.by||"")} · ${esc(fmtDate(s.at))}${lastSkip?` <span data-crhist>· earlier ${skipTxt(lastSkip)}</span>`:""}` : st==="skipped" ? cap(skipTxt(s))
    : crSentBackSkip(s) ? (s.atSubmit===true ? `<span data-crhist>At the last submit: ${skipTxt(s)}. The job was sent back — check it again.</span> ${esc(i.hint)}`
      : `<span data-crhist>Skipped before the last submit — the job was sent back. ${cap(skipTxt(s))}. Check it again.</span> ${esc(i.hint)}`) : esc(i.hint);
  const r = el(`<div class="check" style="align-items:center;flex-wrap:wrap" data-cr="${esc(d.id)}" data-crst="${st}">${pill}<div style="flex:1;min-width:min(200px,60%)"><b>${esc(d.text)}</b> ${d.company?`<span class="pill nodot info" data-crcompany>Company reminder</span>`:""}${d.mode==="required"?` <span class="pill nodot warn">Required</span>`:""}<div class="hint">${meta}</div></div>
    ${editable?`<button type="button" class="btn sm ${st==="done"?"":"primary"}" data-crtick>${st==="done"?"Untick":icon("check","sm")+" Tick"}</button>${d.mode!=="required" && st==="open"?`<button type="button" class="btn ghost sm" data-crskip>Skip</button>`:""}`:""}</div>`);
  const tk = $("[data-crtick]", r);
  tk?.addEventListener("click", withBusy(tk, async ()=>{
    const ok = await crSave(j, d.id, st==="done" ? "untick" : "tick");
    if (ok && st!=="done") playChime("tap");
    renderMain();
  }));
  const sk = $("[data-crskip]", r);
  sk?.addEventListener("click", withBusy(sk, async ()=>{
    const reason = await crReasonBox("Skip reminder", d.text+(d.reasonReq ? " — say why it was not done. The reason is saved on the job." : " — a reason is optional. It is saved on the job."), "Skip", d.reasonReq);
    if (reason===null) return;
    const ok = await crSave(j, d.id, "skip", reason);
    renderMain(); return ok;
  }));
  return r;
}

/* ---- timeline ---- */
/* Round 1n W3 (D6: show both times): an entry with eventAt is shown (and sorted) at the time the event happened; the time it
   was saved is added when it differs by more than a minute. */
const tlAt = f=> (f && f.eventAt && !isBadIso(f.eventAt)) ? f.eventAt : f?.at;
/* Round 1o S3: the SORT time (timeline and audit list). eventAt only when it is not later than at and not more than 30 days
   before it (a phone clock that is wrong would put the line far from where it belongs); otherwise at. Both times are
   still shown (tlAt + tlSaved). */
const TL_SKEW_MS = 30*24*3600*1000;
const tlSortAt = f=>{ if (!f) return undefined; const a = f.at, e = f.eventAt;
  if (!e || isBadIso(e)) return a;
  if (!a || isBadIso(a)) return e;
  const d = ts(a) - ts(e); return d >= 0 && d <= TL_SKEW_MS ? e : a; };
const tlGap = ms=>{ const m = Math.round(ms/60000); return m < 60 ? m+" min" : m < 48*60 ? Math.round(m/60)+" h" : Math.round(m/1440)+" days"; };
function tlSaved(f){
  if (!f || !f.eventAt || isBadIso(f.eventAt) || !f.at || isBadIso(f.at)) return "";
  const d = ts(f.at) - ts(f.eventAt);
  return d > 60000 ? ` · saved ${tlGap(d)} later` : d < -60000 ? ` · saved ${fmtDate(f.at)}` : "";
}
function timelineItem(f){
  const map = {status:["chev","info"], created:["plus","info"], edited:["pencil","slate"], sent_back:["undo","bad"], readings:["gauge","violet"], leak:["droplet","info"], hazard:["tag","bad"], note:["pencil","slate"], media:["image","violet"], material:["receipt","warn"], help:["lifebuoy","warn"], answer:["lifebuoy","ok"], reading:["gauge","violet"], equipment:["box","warn"], task:["list","slate"], moved:["calendar","info"], supervision:["shield","violet"], paused:["clock","warn"], resumed:["chev","info"], forwarded:["send","violet"], unsentlost:["x","bad"]};
  let kind = f.kind==="event" ? (f.type || (f.status?"status":"edited")) : f.kind;
  let text = f.text || "";
  if (f.kind==="event"){
    if (kind==="status") text = f.status==="completed" ? (f.note || "Approved and closed") : `Status → ${STATUS[f.status]?.label||f.status}`;
    else if (kind==="created") text = "Job created" + (f.note?` · ${f.note}`:"");
    else if (kind==="sent_back") text = "Sent back: "+(f.note||"");
    else text = f.note || cap(kind);
    if (kind==="edited" && f.addrTo!==undefined && custFullRole()) text += `: ${f.addrFrom||"(empty)"} → ${f.addrTo}`;
    /* Privacy P2: lines saved before P1 wrote both addresses in the note ("Site address changed: OLD → NEW by X"). Shown short; stored data unchanged. */
    if (kind==="edited" && !custFullRole() && /^Site address changed: /.test(String(f.note||""))) text = "Site address changed";
    if (kind==="status" && f.note && f.status!=="completed") text += ` · ${f.note}`;
    /* PZ3 (Claude's choice after review PZ2): the "Mark as lost" reason is shown to office roles only (like removed notes;
       PZ4: office = OFFICE_ROLES — owner, supervisor, dispatcher; not the accountant;
       screen-only until a real login exists). Others — also for lines saved before PZ3, whose note holds the reason — see
       who's phone and "marked as lost by the office". */
    if (kind==="unsentlost") text = OFFICE_ROLES.includes(S.role) ? (f.note || "Marked as lost")+(typeof f.reason==="string" && f.reason ? ` — reason: ${f.reason}` : "")
      : `Work on ${(typeof f.lostBy==="string" && f.lostBy) || userById(f.lostById)?.name || "a colleague"}'s phone marked as lost by the office`;
    /* D9: a line the office added by hand in place of one a device couldn't save. */
    if (f.addedByHand===true) text += ` · added by hand in place of the missing line${f.addedBy?` (by ${f.addedBy})`:""}`;
  }
  const [ic, c] = (typeof kind==="string" && Object.hasOwn(map, kind)) ? map[kind] : ["clock","slate"];
  return el(`<div class="ev" style="--c:var(--${c})"><div class="dot">${icon(ic)}</div><div>${f.job?`<span class="mono small">${esc(f.job.refNumber)}</span> · `:""}${esc(text)}</div><div class="meta">${esc(f.by||"")}${f.recordedBy && (f.recordedById||null)!==(f.byId||null) ? ` (recorded by ${esc(f.recordedBy)}'s device)` : ""} · ${esc(fmtDate(tlAt(f)))}${esc(tlSaved(f))}</div></div>`);
}
function jobTimeline(j, s){
  const f = [];
  /* Projects P4 (W5): a line marked office:true (e.g. "Customer changed … because of a move") is shown to the office roles and
     Solo only — never to a technician or the accountant (screen-only until the real server: SERVER RULES). */
  const offOk = OFFICE_ROLES.includes(S.role) || isSolo();
  s.events.forEach(e=>{ if (e && e.office===true && !offOk) return; f.push(Object.assign({kind:"event"}, e)); });
  s.notes.forEach(n=>f.push({kind:"note", at:n.at, by:n.by, text:n.removed ? (custFullRole() ? "Note (removed later, kept in history): "+n.text : removedNoteText(n)) : "Note: "+n.text}));
  s.media.forEach(m=>f.push({kind:"media", at:m.at, by:m.by, text:`${m.category||"Photo"} added${m.caption?" — "+m.caption:""}`}));
  s.materials.forEach(m=>f.push({kind:"material", at:m.at, by:m.by, text:`Expense: ${m.description} — ${money(lineTotal(m))}`}));
  s.help.forEach(h=>{ f.push({kind:"help", at:h.at, by:h.by, text:"Asked for help: "+h.message}); if (h.response) f.push({kind:"answer", at:h.resolvedAt||h.at, by:h.resolvedBy, text:"Answered: "+h.response}); });
  f.sort((a,b)=>tsSort(tlSortAt(a))-tsSort(tlSortAt(b)) || tsSort(a.at)-tsSort(b.at)); /* round 1o: same time → saved first comes first */
  const wrap = el(`<div class="card"><div class="card-h"><div><h3>Timeline</h3><div class="hint">Everything that happened on this job, oldest first.</div></div></div></div>`);
  /* D9: a safety line a device couldn't save for 7 days — the office can add it by hand here. */
  if (j) pendWarnsOf(j.id, s.events).forEach(n=>{
    const c = el(`<div class="callout bad mt" data-pendmiss style="flex-wrap:wrap">${icon("alert","sm")}<div style="flex:1;min-width:min(220px,70%)"><b>A safety timeline line is missing</b> — a device couldn't save it for 7 days or more.<div class="hint">${esc(String(n.pend.note||"").slice(0,200))}${n.pend.by?` · ${esc(n.pend.by)}`:""}${pendIso(n.pend.eventAt)?` · ${esc(fmtDate(n.pend.eventAt))}`:""}</div></div>${canAddByHand()?`<button type="button" class="btn sm danger solid">Add the missing line by hand</button>`:""}</div>`);
    $("button", c)?.addEventListener("click", withBusy($("button", c), async ()=>{ if (await pendAddByHand(n)) render(); }));
    wrap.appendChild(c);
  });
  if (!f.length){ wrap.insertAdjacentHTML("beforeend", `<div class="hint">Nothing recorded yet.</div>`); return wrap; }
  const tl = el(`<div class="tl"></div>`); f.forEach(x=>tl.appendChild(timelineItem(x))); wrap.appendChild(tl);
  return wrap;
}

/* ---- help request ---- */
/* Owner, Dec 16 2026: a help request holds at most 20 attachments (rules: 45-jobsubs.rules subs_attsOk). */
const HELP_MAX_ATT = 20, HELP_MAX_MSG = "At most 20 attachments on a help request.";
function openHelpForm(j){
  const b = el(`<form>${modalHead("Ask a Team Leader", j.refNumber)}<div class="field"><label>What do you need help with? *</label><textarea name="m" required placeholder="Describe what you see and what you've tried."></textarea></div>
    <div class="field mt" data-bar><label>Add photos, video, audio or files (optional)</label></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">${icon("send","sm")} Send</button></div></form>`);
  const bar = addBar({textarea:b.m, max:HELP_MAX_ATT, maxMsg:HELP_MAX_MSG}); $("[data-bar]", b).appendChild(bar.node);
  showModal(b);
  autoDraft(b, {jobId:j.id, name:"help", noConflict:true});
  onSubmit(b, async ()=>{
    const message = b.m.value.trim(); if (!message){ fieldErr(b.m, "Describe what you need help with."); return; }
    if (bar.pending().length > HELP_MAX_ATT){ toast(HELP_MAX_MSG, "bad"); return; }
    if (!(await freshJob(j, OPEN_STATUSES))){ closeOverlay(); return; }
    if (!jobGate(j, x=> !isClosed(x) && isField() && x.technicianId===S.userId)) return;
    const up = await saveAttachments(bar.pending());
    if (up.failed){ toast(`${up.failed} file(s) couldn't be uploaded. Nothing was sent — your request is still here.`, "bad"); return; }
    const rec = {message, by:me()?.name||"", byId:S.userId, at:now(), status:"open"};
    if (up.saved.length) rec.attachments = up.saved;
    const cr = await createOnce(b, "help", "hp", "jobs/"+j.id+"/help", rec, false, false, {what:"a new help request", btn:"“Send”", keys:["message","attachments"]}); if (!cr.ok) return;
    const stored = cr.existed && cr.data ? cr.data : rec;
    const id = cr.id; if (!sub(j.id).help.some(x=>x.id===id)) sub(j.id).help.unshift(Object.assign({id}, stored));
    /* W1: the supervisor is told what is actually stored. */
    await notify(`${stored.by||rec.by} needs help on ${j.refNumber}: ${stored.message}`, {toRole:"supervisor", jobId:j.id});
    if (cr.diff?.length) return; /* newer changes stay in the form; Send adds them as a new request */
    draftDone(b); closeOverlay(); if (!cr.existed) toast("Sent to the Team Leaders."); render();
  });
}
