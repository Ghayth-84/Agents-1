/* ---- D9 (owner, Dec 2026): a safety timeline line that keeps failing to save ----
   Age = from its first failed save (firstFailAt; never reset by a retry). 3 days: first warning on this device (a banner + a
   toast once). 7 days: second warning (toast once), a notice to the office (fixed id pendwarn_<entry id>; managers, or the
   owner when the job has no valid supervisor — as hzReportTargets) saying which job's timeline is missing a line, and a
   banner that stays until the line is saved. The office can add the line by hand (pendAddByHand). The pending line is never
   deleted here, and nothing here blocks any work. */
const PEND_WARN1 = 3*DAY, PEND_WARN2 = 7*DAY;
let PEND_WARN_RUN = false;
const pendWaiting = ()=> [...HZ_IMMLOG, ...HZ_LATELOG].filter(([nid, x])=> x && x.jid && pendCur(x) && !NOTE_LOGGED.has(nid) && !NOTE_RETRY.get(nid)?.refused);
const pendAge = x=>{ const v = ts(x.firstFailAt); return Number.isFinite(v) ? Date.now()-v : 0; };
async function pendSave(nid, x){
  if (!x.skey) return;
  try{ const api = await idb(); if (pendLogMap(nid).get(nid)===x && !NOTE_LOGGED.has(nid)) await api.put("drafts", x.skey, pendDoc(nid, x)); }catch(e){ console.error("pending entry store", e); }
}
/* The office notice for one entry (pendwarn_<entry id>): what is needed to add the line by hand travels with it. */
async function pendWarnNotify(nid, x){
  const j = jobById(x.jid), ref = j?.refNumber || x.jid;
  const role = j && hzReportTargets(j).roles.includes("owner") ? "owner" : "managers";
  const days = Math.max(7, Math.floor(pendAge(x)/DAY));
  const why = x.refused ? "the server refused to save it from a device" : `a device couldn't save it for ${days} days`; /* round 2f W3 */
  const msg = `SAFETY: the safety timeline of job ${ref} is missing a line — ${why}. The line: “${String(x.note||"").slice(0,300)}”. Open the job's timeline (or this notice) to add the missing line by hand.`;
  const pend = Object.assign({jid:x.jid, eid:nid, note:String(x.note||""), by:String(x.by||""), byId:x.byId||null, type:"hazard", firstFailAt:x.firstFailAt},
    pendIso(x.eventAt)?{eventAt:x.eventAt}:{}, (x.keptId||x.repId)?{hzReportId:x.keptId||x.repId}:{}, x.causeId?{causeReportId:x.causeId}:{});
  return notifyOnce("pendwarn_"+nid, msg, {toRole:role, jobId:x.jid, level:"safety", kind:"pendwarn", pend}, {bg:true, noToast:true});
}
async function pendWarnCheck(){
  if (PEND_WARN_RUN) return; PEND_WARN_RUN = true;
  try{
    const all = pendWaiting(), g = PEND_GEN;
    for (const [nid, x] of all) if (!pendIso(x.firstFailAt)){ x.firstFailAt = new Date(Date.now()).toISOString(); await pendSave(nid, x); }
    /* Round 2f W3: a refused line: the office notice at once (if not sent yet), and a server read (every 5 minutes) to see
       whether the line is there now — then it is cleaned up as a saved line (noteFollow). No 3- / 7-day warnings for it (the
       person was told at once, and the office notice has the same fixed id, so it is never sent twice). */
    for (const [nid, x] of all.filter(([, x])=> x.refused)){
      if (g!==PEND_GEN) break;
      if (!x.officeTold) await pendRefusedTell(nid, x);
      if (isOffline() || Date.now() < (PEND_CHK.get(nid)||0) || pendLogMap(nid).get(nid)!==x) continue;
      PEND_CHK.set(nid, Date.now()+(PEND_QUIET.has(nid) ? PEND_QUIET_MS : PEND_CHK_MS));
      const flag = ()=> nid.startsWith("lateupd_") ? (x.repId ? hzrToldFlag(x.repId, "handledChainToldAt") : true) : (x.keptId ? hzrToldFlag(x.keptId, "immKeptToldAt") : true);
      /* Round 2g W2: cleaned up when (a) the line is found on the server, or (b) the office notice pendwarn_<id> can be read
         and is solved (resolvedAt: added by hand or found saved). */
      const lc = await createCheck("jobs/"+x.jid+"/events/"+nid);
      if (g!==PEND_GEN || pendLogMap(nid).get(nid)!==x) continue;
      if (lc.state==="yes"){
        if (await noteFollow(nid, {created:true}, false, ()=>{ const evs = (S.jobSub[x.jid] = S.jobSub[x.jid]||emptySub()).events;
          if (!evs.some(e=>e && e.id===nid)) evs.push(Object.assign({}, lc.data||{}, {id:nid})); return true; }, flag)){ PEND_CHK.delete(nid); PEND_QUIET.delete(nid); }
        continue;
      }
      const nc = await createCheck("notifications/pendwarn_"+nid);
      if (g!==PEND_GEN || pendLogMap(nid).get(nid)!==x) continue;
      if (nc.state==="yes" && nc.data && nc.data.resolvedAt){
        if (await noteFollow(nid, {created:true}, false, ()=> true, flag)){ PEND_CHK.delete(nid); PEND_QUIET.delete(nid); }
        continue;
      }
      /* Both reads truly refused (a real code) after the office was told: nothing more this phone can do — quiet banner, a read
         once an hour, the line kept. A read that works again ends the quiet state; a network failure keeps the state as it is. */
      const hard = c=> c.state==="unknown" && hardRefused(writeFailKind(c.error), c.error);
      if (x.officeTold && hard(lc) && hard(nc)) PEND_QUIET.add(nid);
      else if (lc.state!=="unknown" || nc.state!=="unknown") PEND_QUIET.delete(nid);
      PEND_CHK.set(nid, Date.now()+(PEND_QUIET.has(nid) ? PEND_QUIET_MS : PEND_CHK_MS));
    }
    const list = pendWaiting().filter(([, x])=> !x.refused);
    const w1 = list.filter(([, x])=> pendAge(x) >= PEND_WARN1), w2 = list.filter(([, x])=> pendAge(x) >= PEND_WARN2);
    const n1 = w1.filter(([, x])=> !x.warn1Told && !x.warn2Told), n2 = w2.filter(([, x])=> !x.warn2Told);
    if (n2.length){ n2.forEach(([, x])=>{ x.warn2Told = true; x.warn1Told = true; });
      toast(`${w2.length} safety timeline line(s) still couldn't be saved after 7 days. The office is being told and can add the line by hand. Check your signal or sign-in — your work is not blocked.`, "bad", 15000)._keep = true; }
    else if (n1.length){ n1.forEach(([, x])=>{ x.warn1Told = true; });
      toast(`${w1.length} safety timeline line(s) couldn't be saved for 3 days — check your signal or sign-in.`, "bad", 15000)._keep = true; }
    for (const [nid, x] of n1.concat(n2)) await pendSave(nid, x);
    for (const [nid, x] of w2){
      if (g!==PEND_GEN) break;
      if (x.officeTold || pendLogMap(nid).get(nid)!==x) continue;
      const r = await pendWarnNotify(nid, x);
      if (r.ok){ x.officeTold = true; await pendSave(nid, x); }
      else pendOfficeFailTell(nid, x); /* round 2g W1 */
    }
  }catch(e){ console.error("pending warnings", e); }
  finally{ PEND_WARN_RUN = false; pendWarnBanner(); }
}
/* The banner on this device: 3 days → first warning; 7 days → stays until the line is saved (or added by hand). */
function pendWarnBanner(){
  const b = document.getElementById("pendWarn"); if (!b) return;
  const all = pendWaiting(), rfAll = all.filter(([, x])=> x.refused), list = all.filter(([, x])=> !x.refused);
  /* Round 2g W2: refused lines in the quiet state (office told, this phone can read nothing) are listed apart. W1 wins: a line
     whose office notice was refused is never quiet. */
  const rq = rfAll.filter(([nid, x])=> x.officeTold && PEND_QUIET.has(nid) && !pendOfficeRefused(nid)).length;
  const rfl = rfAll.filter(([nid, x])=> !(x.officeTold && PEND_QUIET.has(nid) && !pendOfficeRefused(nid))), rf = rfl.length;
  const w2l = list.filter(([, x])=> pendAge(x) >= PEND_WARN2);
  const w1 = list.filter(([, x])=> pendAge(x) >= PEND_WARN1).length, w2 = w2l.length;
  /* Round 2f W3: a line the server refused shows the 7-day banner at once (its own words). Round 2g W1: never "being sent" /
     "was told" when the office notice was refused too. */
  const CALL = "The office could not be told — call them now and ask them to add the line by hand.";
  const rtxt = rf ? `<b>${rf} safety timeline line(s) were refused by the server.</b> ${rfl.some(([nid])=> pendOfficeRefused(nid)) ? CALL : rfl.every(([, x])=> x.officeTold) ? "The office was told and they can add the line by hand." : "The office notice is being sent (tried again until it arrives) and they can add the line by hand."} This stays until the line is added — your work is not blocked.` : "";
  const qtxt = rq ? `${rq} refused safety timeline line(s): Office told — nothing more this phone can do. The line is kept and checked once an hour.` : "";
  const txt2 = w2 ? `<b>${w2} safety timeline line(s) couldn't be saved for 7 days.</b> ${w2l.some(([nid])=> pendOfficeRefused(nid)) ? CALL : w2l.every(([, x])=> x.officeTold) ? "The office was told and can add the line by hand." : "The office is being told (tried again until it arrives) and can add the line by hand."} Check your signal or sign-in. This stays until the line is saved — your work is not blocked.`
    : w1 ? `<b>${w1} safety timeline line(s) couldn't be saved for 3 days</b> — check your signal or sign-in. It is tried again automatically.` : "";
  const txtAll = [rtxt, txt2, qtxt].filter(Boolean).join(" ");
  const stage = (w2 || rf) ? "2" : w1 ? "1" : rq ? "q" : "";
  b.hidden = !txtAll; b.dataset.stage = stage;
  /* The quiet state: info colour, no alert role (nothing urgent left for this phone). */
  b.classList.toggle("bad", stage!=="q"); b.setAttribute("role", stage==="q" ? "status" : "alert");
  /* Round 2c W8: compared with the last content written (b._h) — innerHTML reads back differently, so it was rebuilt each time. */
  if (txtAll){ const h = `${icon("alert","sm")}<div>${txtAll}</div>`; if (b._h!==h){ b.innerHTML = h; b._h = h; } }
}
/* Checked every minute too, whatever the mode or signal (the sync stops while offline — exactly when lines fail to save).
   Round 2c: also the read marks of notices opened with no signal (openedRetry; it waits for signal itself). */
setInterval(()=>{ pendWarnCheck().catch(e=>console.error("pending warnings", e)); d12Tick().catch(e=>console.error("safety notices", e)); openedRetry().catch(e=>console.error("read marks", e)); }, 60000);
/* ---- D12 (owner, Dec 2026): more level-2 SAFETY notices to the supervisor + managers (the owner and the team's G2/G1s when
   the job has no valid supervisor — the same rule as hazard reports, hzReportTargets) for: (a) a high flue CO reading (the
   app's existing warning: HVAC job, air-free flue CO >= 400 ppm — no new limit), (b) a job recorded "Left unsafe" (cancel /
   leave form), (c) a leak test skipped, (d) a red tag's written notice that becomes overdue (noticeOverdue).
   One notice per recipient with a FIXED id <event>__<recipient> (cohigh_<job>_<time>, leftunsafe_<job>_<time>,
   leakskip_<job>_<time>, overdue_<red tag id>), so a retry can never send it twice. The text has the job ref only (no
   customer name or address). (a)–(c) are kept in a small queue on this device (local storage: ids + the app's own text)
   until sent — tried right away, on every sync and every minute, also after a reload. (d) is worked out from the red tags
   on every sync and every minute — round 2c (owner): ONLY on office devices (owner, supervisor, dispatcher — the app has no
   separate "manager" role; "managers" = owner + supervisor), never offline, and each red tag sends it once: the confirmed
   notice ids are kept on the phone (D12_OD_KEY, ids only) so they are not checked again after a reload.
   Round 2c: one person, one notice per event — the role notice lists the people who got their own copy (notTo).
   byId = the person who caused it (their own level-2 notice is listed quietly, D13). Nothing here ever blocks work. */
const D12_KEY = ()=> "sr_d12q_"+mode;
function d12Load(){ try{ const a = JSON.parse(lsGet(D12_KEY())||"[]"); return Array.isArray(a) ? a.filter(x=>x && typeof x.nid==="string" && SAFE_ID.test(x.nid) && typeof x.msg==="string" && x.target && typeof x.target==="object") : []; }catch(e){ return []; } }
const d12Store = a=> lsSet(D12_KEY(), JSON.stringify(a));
const tsId = v=>{ const t = ts(v); return Number.isFinite(t) ? Math.floor(t).toString(36) : "x"; };
/* The recipients: [{suffix, target}] — users first, then the role. */
function d12Targets(j){
  const t = j ? hzReportTargets(j) : {users:[], roles:["managers"]};
  const users = idList(t.users).filter(id=>SAFE_ID.test(id));
  return users.map(id=>({sfx:id, target:{toUser:id}}))
    .concat(t.roles.map(r=>({sfx:"r-"+r, target:Object.assign({toRole:r}, users.length?{notTo:users}:{})})));
}
const d12Items = (base, msg, j, extra)=> d12Targets(j).map(x=>({nid:base+"__"+x.sfx, msg, target:Object.assign({}, x.target, j?{jobId:j.id}:{}, extra||{}, {level:"safety", kind:"d12"})}));
/* (a)–(c): queue, then try to send now (not awaited by the callers). */
function d12Send(base, msg, j, extra){
  try{
    if (!SAFE_ID.test(base)) return Promise.resolve();
    const q = d12Load(), have = new Set(q.map(x=>x.nid));
    d12Items(base, msg, j, Object.assign({byId:me()?.id||null}, extra||{})).forEach(it=>{ if (!have.has(it.nid) && !NOTE_OK.has(it.nid)) q.push(Object.assign(it, {at:now()})); });
    d12Store(q);
  }catch(e){ console.error("safety notice queue", e); }
  return d12Flush().catch(e=>console.error("safety notices", e));
}
let D12_RUN = null;
const D12_REFUSED = new Set();
/* Round 2f W1 (plan, "Alarm details"): a D12 safety notice not sent yet — the server said "refused" without a real code, or it
   is still unsent 30 minutes after it was made — is told ONCE ("not sent yet — call them now"); it stays queued and is
   retried. One event goes to several recipients (<event>__<recipient>) with the same text, so it is told once per EVENT id
   (every queued item of it counts as told). D12_TOLD: event ids only, in memory (this page) — after a reload a notice still
   unsent is told once more, which is a useful reminder, and nothing more is kept on the phone. */
const D12_TOLD = new Set(), D12_LATE_MS = 30*60*1000;
const d12Base = nid=>{ const i = String(nid).lastIndexOf("__"); return i>0 ? String(nid).slice(0, i) : String(nid); };
/* Round 2g S3: the queue belongs to this DEVICE (any person on it), so the words say "from this device".
   S4: od = an overdue-notice alert (office devices): its own words. */
function d12TellUnsent(items, od){
  for (const it of items){ const k = d12Base(it.nid); if (D12_TOLD.has(k) || NOTE_OK.has(it.nid)) continue; D12_TOLD.add(k);
    toast(od ? `Overdue-notice alert to the managers not sent yet — it will be tried again. The alert: ${String(it.msg).slice(0,160)}`
      : `A safety notice from this device to the office was not sent yet — it will be tried again. Call them now: ${String(it.msg).slice(0,160)}`, "bad", 15000)._keep = true; }
}
const d12Late = at=>{ const t = ts(at); return Number.isFinite(t) && Date.now()-t >= D12_LATE_MS; };
async function d12Flush(){
  if (D12_RUN) return D12_RUN;
  D12_RUN = (async ()=>{
    let sent = false;
    /* (b) still unsent 30 minutes after it was made (also with no signal — long outages). Round 2g S2: online, the send loop
       runs first and only the items STILL queued after it are told; offline, told first (nothing is sent). */
    const tellLate = ()=> d12TellUnsent(d12Load().filter(it=> d12Late(it.at) && !NOTE_RETRY.get(it.nid)?.refused));
    const off = isOffline();
    if (off) tellLate();
    for (const it of d12Load()){
      if (isOffline()) break;
      const r = await notifyOnce(it.nid, it.msg, it.target, {bg:true, noToast:true});
      if (r.ok || NOTE_RETRY.get(it.nid)?.refused){
        d12Store(d12Load().filter(x=>x.nid!==it.nid));
        if (r.ok) sent = true;
        else if (!D12_REFUSED.has(it.nid)){ D12_REFUSED.add(it.nid); toast(`A safety notice to the office could not be sent — the server refused it. Call them: ${it.msg.slice(0,160)}`, "bad", 15000)._keep = true; }
      }
      else if (r.kind==="refused") d12TellUnsent([it]); /* (a) "refused" without a real code: kept and retried */
    }
    if (!off) tellLate();
    if (sent) try{ renderTop(); }catch(e){}
  })();
  try{ return await D12_RUN; } finally{ D12_RUN = null; }
}
/* (d) written notice overdue: every red tag whose written notice is overdue, once per recipient. */
let D12_OD_RUN = false;
const D12_OD_FIRST = new Map(); /* round 2f: overdue notice id → first try on this page (memory only) */
const D12_OD_KEY = ()=> "sr_d12od_"+mode, D12_OD_MAX = 2000;
const D12_OD_ROLES = ["owner","supervisor","dispatcher"]; /* office devices (round 2c, owner) */
function d12OdLoad(){ try{ const a = JSON.parse(lsGet(D12_OD_KEY())||"[]"); return new Set(Array.isArray(a) ? a.filter(x=>typeof x==="string" && SAFE_ID.test(x)) : []); }catch(e){ return new Set(); } }
function d12OdAdd(nid){ const s = d12OdLoad(); if (s.has(nid)) return; s.add(nid); lsSet(D12_OD_KEY(), JSON.stringify([...s].slice(-D12_OD_MAX))); }
async function d12OverdueCheck(){
  if (D12_OD_RUN || !me() || isOffline() || !D12_OD_ROLES.includes(S.role)) return;
  D12_OD_RUN = true;
  try{
    let sent = false;
    const done = d12OdLoad();
    for (const h of objList(S.hazards)){
      if (!h || !SAFE_ID.test(String(h.id)) || !noticeOverdue(h)) continue;
      const j = h.jobId ? jobById(h.jobId) : null, due = noticeDue(h);
      const what = j ? `the red tag on ${j.refNumber}` : `the red tag on ${h.equipmentId ? equipmentLabel(equipmentById(h.equipmentId)) : "an appliance"} (${h.jobId ? "job not found" : "no job linked"})`;
      const msg = `SAFETY: the written notice for ${what} is OVERDUE (${badDate(due) ? "its due date can't be read" : "was due "+dueText(due)}). Send it and record it on the red tag.`;
      for (const it of d12Items("overdue_"+h.id, msg, j, {hazardId:h.id})){
        if (done.has(it.nid) || NOTE_OK.has(it.nid)) continue;
        /* Round 2f (suggestion d): the same one-time "not sent yet" toast as W1 — 30 minutes after this page first tried it. */
        if (!NOTE_RETRY.get(it.nid)?.refused && D12_OD_FIRST.has(it.nid) && d12Late(D12_OD_FIRST.get(it.nid))) d12TellUnsent([it], true);
        if (!noteDue(it.nid)) continue;
        if (isOffline() || !D12_OD_ROLES.includes(S.role)) break;
        if (!D12_OD_FIRST.has(it.nid)) D12_OD_FIRST.set(it.nid, new Date(Date.now()).toISOString());
        const r = await notifyOnce(it.nid, it.msg, it.target, {bg:true, noToast:true});
        if (r.ok){ d12OdAdd(it.nid); done.add(it.nid); D12_OD_FIRST.delete(it.nid); if (r.created) sent = true; }
        else if (r.kind==="refused" && !NOTE_RETRY.get(it.nid)?.refused) d12TellUnsent([it], true);
        /* Round 2g S4: truly refused (a real code): told ONCE per red tag (event id; D12_REFUSED, memory only). */
        else if (NOTE_RETRY.get(it.nid)?.refused && !D12_REFUSED.has(d12Base(it.nid))){ D12_REFUSED.add(d12Base(it.nid));
          toast(`Overdue-notice alert to the managers could not be sent — the server refused it — tell the managers directly. The alert: ${String(it.msg).slice(0,160)}`, "bad", 15000)._keep = true; }
      }
    }
    if (sent) try{ renderTop(); }catch(e){}
  }catch(e){ console.error("overdue notices", e); }
  finally{ D12_OD_RUN = false; }
}
async function d12Tick(){ if (!me()) return; await d12Flush(); await d12OverdueCheck(); }
/* (a) the app's existing high flue CO warning (unchanged limit). */
const coHigh = (j, v)=> j.requiredTrade==="hvac" && Number(v)>=400;
/* Who may add a missing line by hand: the office (owner, supervisor = the managers, dispatcher). */
const canAddByHand = ()=> !!me() && ["owner","supervisor","dispatcher"].includes(S.role);
const pendWarnOk = n=> !!n && n.kind==="pendwarn" && n.pend && typeof n.pend==="object" && SAFE_ID.test(String(n.pend.jid||"")) && /^(immkept|lateupd)_[\w-]+$/.test(String(n.pend.eid||""));
/* The office notices of a job whose line is still missing (not added by hand yet and not in the loaded timeline). */
const pendWarnsOf = (jid, evs)=> objList(S.notifications).filter(n=> pendWarnOk(n) && n.pend.jid===jid && !n.resolvedAt && !objList(evs).some(e=>e && e.id===n.pend.eid));
/* "Add the missing line by hand": the entry is written at the SAME fixed id with the stored note / actor / event time, plus
   addedByHand / addedBy / addedById (written once — the device's own copy then finds it and clears itself). */
async function pendAddByHand(n){
  if (!pendWarnOk(n)) return false;
  const NO_ROLE = "Only the office (owner, Team Leader or dispatcher) can add a missing line by hand.";
  if (!canAddByHand()){ toast(NO_ROLE, "bad"); return false; }
  const pd = n.pend;
  /* Round 2b (D9): the exact line, who it is for and when it happened are shown first — nothing is written without OK. */
  const evAt = pendIso(pd.eventAt);
  if (!(await confirmBox("Add the missing line by hand?", `This line is added to the safety timeline of job ${jobById(pd.jid)?.refNumber||pd.jid}, marked "added by hand" with your name:\n\n“${String(pd.note||"")}”\n\nPerson: ${String(pd.by||"unknown")}\nWhen it happened: ${evAt ? fmtDate(evAt) : "not known (the time it is added is used)"}`, "Add the line"))) return false;
  if (!(await freshMe(null, {quiet:true}))) return false;
  /* The role is checked again on the fresh record (a role changed on another device). */
  if (!canAddByHand()){ toast(NO_ROLE, "bad"); return false; }
  const u = me(), path = "jobs/"+pd.jid+"/events/"+pd.eid;
  const rec = Object.assign({type:"hazard", at:now(), by:String(pd.by||""), byId:pd.byId||null, recordedBy:u.name, recordedById:u.id, note:String(pd.note||""),
    addedByHand:true, addedBy:u.name, addedById:u.id}, pendIso(pd.eventAt)?{eventAt:pd.eventAt}:{}, typeof pd.hzReportId==="string"?{hzReportId:pd.hzReportId}:{}, typeof pd.causeReportId==="string"?{causeReportId:pd.causeReportId}:{});
  const r = typeof db.runTransaction==="function" ? await noteCreateTx(path, rec) : await createDocR(path, rec, true, true);
  if (!r.ok){ toast("Couldn't add the missing line — check your connection and try again.", "bad"); return false; }
  const evs = (S.jobSub[pd.jid] = S.jobSub[pd.jid]||emptySub()).events;
  if (!evs.some(e=>e && e.id===pd.eid)) evs.push(Object.assign({}, r.existed ? (r.data||rec) : rec, {id:pd.eid}));
  /* Round 2b (D9): who solved it is written only while the notice is not solved on the server yet (never overwritten). A line
     found already there: "found" — or, when another office person added it by hand, that person and "byHand". */
  const ex = r.existed ? (r.data||{}) : null;
  const fix = ex && ex.addedByHand ? {resolvedAt:pendIso(ex.at)||now(), resolvedBy:String(ex.addedBy||""), resolvedById:ex.addedById||null, resolvedHow:"byHand"}
    : {resolvedAt:now(), resolvedBy:u.name, resolvedById:u.id, resolvedHow:ex ? "found" : "byHand"};
  const w = await noticeMergeWrite(n.id, cur=> cur.resolvedAt ? null : fix);
  if (w.ok) Object.assign(n, w.patch || {resolvedAt:w.cur.resolvedAt, resolvedBy:w.cur.resolvedBy, resolvedById:w.cur.resolvedById||null, resolvedHow:w.cur.resolvedHow});
  noticePinNote();
  toast(r.existed ? "The line was already saved (the device sent it meanwhile) — nothing was added twice." : "The missing line was added by hand to the job's timeline.");
  await markRead([n]);
  return true;
}
/* The notice id of a stored pending entry key (p = the key prefix), or "" for an ordinary draft key. */
const pendLogNid = (p, k)=>{ try{ const n = decodeURIComponent(k.slice(p.length).split("|")[1]||""); return n.startsWith(PEND_LOG) ? n.slice(PEND_LOG.length) : ""; }catch(e){ return ""; } };
/* The stored pending entry for this notice, as ONE whole record {jid, note, keptId / repId, by, byId, eventAt}: in memory,
   else the phone copy (so a write that runs before the copy is loaded still uses it). null = no stored entry.
   Round 1n S3: the phone copy is only read when one can exist (PEND_HAS / PEND_LISTED). */
const pendRec = (d, nid)=> Object.assign({jid:d.jid||null, note:String(d.note||""), by:String(d.by||""), byId:d.byId||null, eventAt:pendIso(d.eventAt), firstFailAt:pendIso(d.firstFailAt)},
  ...PEND_FLAGS.map(f=> d[f] ? {[f]:true} : {}),
  nid.startsWith("lateupd_") ? {repId:d.repId||null} : {keptId:d.keptId||null, causeId:d.causeId||null});
async function pendStored(jid, nid){
  const x = pendLogMap(nid).get(nid);
  if (x && pendCur(x) && x.byId!==undefined && x.note) return pendRec(x, nid);
  if (!jid || !SAFE_ID.test(String(jid))) return null;
  const key = pendKey(jid, nid);
  if (PEND_LISTED.has(pendPrefix()) && !PEND_HAS.has(key)) return null;
  try{ const d = await (await idb()).get("drafts", key);
    if (pendScopeOk(d) && d.nid===nid && d.byId!==undefined && d.note) return pendRec(d, nid); }
  catch(e){ console.error("pending entry read", e); }
  return null;
}
/* Round 1o S2: a copy without a real event time (made before round 1n) gets NO eventAt (its line falls back to `at`).
   Round 1o S6: runs once per page for this mode / workspace after a clean pass (PEND_MOVED; cleared on Reset; a mode
   change gives another base, so it runs again). */
let PEND_MOVED = "";
/* Round 1n S1: one-time move of the copies kept per person before round 1m ("<mode>|<workspace>|<user>|<job>|~nlog:<id>")
   of this mode / workspace — ANY person — to the new keys (their stored person is the actor; "Unknown user (<id>)" when
   that person isn't found, S2). A copy already under the new key is kept (first one wins); the old key is removed. */
async function pendLegacyMove(api){
  const sc = draftScope(), base = [sc.mode, sc.ws].map(encodeURIComponent).join("|")+"|", g = PEND_GEN;
  if (PEND_MOVED===base) return;
  let ks = [], clean = true;
  try{ ks = await api.keys("drafts", base); }catch(e){ console.error("old pending entries list", e); return; }
  for (const k of ks){
    if (g!==PEND_GEN) return;
    const parts = k.slice(base.length).split("|"); if (parts.length!==3) continue;
    let user, jidK, name; try{ user = decodeURIComponent(parts[0]); jidK = decodeURIComponent(parts[1]); name = decodeURIComponent(parts[2]); }catch(e){ continue; }
    if (user===PEND_USER || !name.startsWith(PEND_LOG)) continue;
    const nid = name.slice(PEND_LOG.length); if (!/^(immkept|lateupd)_/.test(nid)) continue;
    try{
      const d = await api.get("drafts", k);
      if (g!==PEND_GEN) return;
      const ok = !!d && typeof d==="object" && draftModeOk(d) && d.ws===draftWs() && typeof d.user==="string" && !!d.user && d.user===user
        && d.nid===nid && d.jid===jidK && SAFE_ID.test(String(d.jid||"")) && !!d.note;
      if (ok && !NOTE_LOGGED.has(nid) && !NOTE_RETRY.get(nid)?.refused){
        const nk = pendKey(d.jid, nid);
        if ((await api.get("drafts", nk))===undefined){
          if (g!==PEND_GEN) return;
          PEND_HAS.add(nk);
          await api.put("drafts", nk, Object.assign({mode:d.mode, ws:d.ws, at:now(), nid, jid:d.jid, note:String(d.note), by:userById(d.user)?.name || `Unknown user (${d.user})`, byId:d.user},
            pendIso(d.eventAt) ? {eventAt:pendIso(d.eventAt)} : {}, d.keptId?{keptId:d.keptId}:{}, d.causeId?{causeId:d.causeId}:{}, d.repId?{repId:d.repId}:{}, pendIso(d.firstFailAt)?{firstFailAt:d.firstFailAt}:{}));
        }
      }
      if (ok){ await api.del("drafts", k); draftKeyDel(k); }
    }catch(e){ clean = false; console.error("old pending entry move", e); }
  }
  if (clean && g===PEND_GEN && draftScope().mode===sc.mode) PEND_MOVED = base;
}
/* Load the stored pending entries of this mode / workspace (any person). Copies kept per person before round 1m are first
   moved to the new keys (pendLegacyMove, round 1n S1 — any person, their person is the actor). p, ks: not used since 1n
   (kept for the callers). An entry already written or refused on this page is removed instead. loaded: the notice was
   confirmed before the reload (no NOTE_OK on this page). Round 1m S3: a "Reset example data" during the load stops it
   (nothing put back). Round 1n W3: the stored event time (eventAt) is loaded too. */
async function pendLogLoad(api, p, ks){
  const g = PEND_GEN, pp = pendPrefix();
  if (typeof api.put==="function") await pendLegacyMove(api);
  if (g!==PEND_GEN) return;
  let ks2 = [], listed = false;
  try{ ks2 = await api.keys("drafts", pp); listed = true; }catch(e){ console.error("pending entries list", e); }
  ks2.forEach(k=> PEND_HAS.add(k)); if (listed) PEND_LISTED.add(pp);
  for (const k of ks2){
    if (g!==PEND_GEN) break;
    const nid = pendLogNid(pp, k); if (!nid || !/^(immkept|lateupd)_/.test(nid)) continue;
    try{
      const d = await api.get("drafts", k);
      if (g!==PEND_GEN) break;
      if (!pendScopeOk(d) || d.nid!==nid || !SAFE_ID.test(String(d.jid||""))) continue;
      if (NOTE_LOGGED.has(nid) || NOTE_RETRY.get(nid)?.refused){ await api.del("drafts", k); draftKeyDel(k); continue; }
      const m = pendLogMap(nid); if (m.has(nid)){ m.get(nid).skey = m.get(nid).skey || k; continue; }
      const act = {by:String(d.by||""), byId:d.byId||null};
      const x = Object.assign({jid:d.jid, note:String(d.note||""), skey:k, loaded:true, mode:d.mode, ws:d.ws, gen:g, eventAt:pendIso(d.eventAt)}, act, nid.startsWith("lateupd_") ? {repId:d.repId} : {keptId:d.keptId, causeId:d.causeId||null},
        ...PEND_FLAGS.map(f=> d[f] ? {[f]:true} : {}));
      /* D9: a copy made before this version has no first-fail time: counted from now (when this version first sees it). */
      x.firstFailAt = pendIso(d.firstFailAt) || new Date(Date.now()).toISOString();
      m.set(nid, x);
      if (!pendIso(d.firstFailAt) && typeof api.put==="function"){ try{ await api.put("drafts", k, pendDoc(nid, x)); }catch(e){ console.error("pending entry store", e); } }
    }catch(e){ console.error("pending entry load", e); }
  }
  pendLogNoteUpd(); pendWarnBanner();
}
async function hzRelinkPending(){
  if (HZ_RELINK || !me() || !can.redTag()) return 0;
  const cache = new Map(), reps = objList(S.hzreports);
  const repOf = h=> reps.find(r=>r.id===h.fromReportId);
  const todo = S.hazards.filter(h=>h.fromReportId && hzrOpen(repOf(h)));
  const olderOpen = r=> hzrChain(r, cache).some(x=> hzrOpen(x) && hzrOlderEq(x, r));
  const closeDue = r=> !(Date.now()-(HZ_RECHECK.get(r.id)||0) < HZ_RECHECK_MS);
  const noteDueIds = r=> (HZ_UNTOLD.get(r.id)||[]).filter(k=> noteDue(immNidOf(k, r.id)));
  const isHandled = r=> r && !r.chainOf && (r.status==="tagged" || r.status==="closed") && olderOpen(r);
  /* Round 1i: entries no longer needed are dropped (report no longer handled with older open ones; notice and entry done). */
  for (const [k, ids] of [...HZ_UNTOLD]){
    const left = isHandled(reps.find(x=>x && x.id===k)) ? ids.filter(i=> !NOTE_LOGGED.has(immNidOf(i, k)) && hzrOpen(reps.find(x=>x && x.id===i))) : [];
    if (left.length) HZ_UNTOLD.set(k, left); else HZ_UNTOLD.delete(k);
  }
  /* Round 1l W1 (owner): a pending entry is NOT dropped when its job is done — only when written or really refused. */
  for (const m of [HZ_IMMLOG, HZ_LATELOG]) for (const [nid, x] of [...m]) if (NOTE_LOGGED.has(nid) || NOTE_RETRY.get(nid)?.refused) await pendLogDel(nid);
  /* Round 1m W1: the entries of this mode / workspace, whoever's they are (pendCur) — written with their stored actor.
     S3: gen — stops if "Reset example data" runs. */
  const gen = PEND_GEN;
  /* Round 2f W3: a line the server truly refused is not written again (pendWarnCheck reads it instead). */
  const logDue = m=> [...m].filter(([nid, x])=> pendCur(x) && !x.refused && (NOTE_OK.has(nid) || x.loaded) && !NOTE_LOGGED.has(nid) && noteDue(nid));
  const immLogDue = ()=> logDue(HZ_IMMLOG), lateLogDue = ()=> logDue(HZ_LATELOG);
  /* Still this entry and this example data (checked right before each write). */
  const still = (nid, x)=> gen===PEND_GEN && pendLogMap(nid).get(nid)===x && pendCur(x);
  const handled = reps.filter(r=> isHandled(r) && (closeDue(r) || noteDueIds(r).length));
  /* A late-update notice to send, or (round 1i) one confirmed on this page whose timeline entry is still missing. */
  const late = reps.filter(r=> r && !NOTE_LOGGED.has("lateupd_"+r.id) && noteDue("lateupd_"+r.id)
    && (NOTE_OK.has("lateupd_"+r.id) || (hzrOpen(r) && hzrChain(r, cache).some(x=> !hzrOpen(x) && hzrOlderEq(x, r)))));
  if (!todo.length && !handled.length && !late.length && !immLogDue().length && !lateLogDue().length) return 0;
  HZ_RELINK = true; let n = 0;
  try{
    for (const h of todo){ if (await hzReportLink(h.fromReportId, h, h.jobId||null, {later:true})) n++; }
    for (const r of handled){
      if (gen!==PEND_GEN) break;
      const p = r.status==="tagged"
        ? Object.assign({status:"tagged", hazardId:r.hazardId||null, taggedBy:r.taggedBy||"", taggedById:r.taggedById||null, taggedAt:r.taggedAt||now()}, r.linkedManually?{linkedManually:true}:{}, r.linkedLaterAt?{linkedLaterAt:r.linkedLaterAt, linkedLaterBy:r.linkedLaterBy||""}:{}) /* round 1r: a retry keeps the later-link time */
        : {status:"closed", closedReason:r.closedReason||"", closedBy:r.closedBy||"", closedById:r.closedById||null, closedAt:r.closedAt||now()};
      if (p.status==="tagged" && !p.hazardId) continue;
      /* Full re-check (every 10 minutes at most), or only the kept reports whose managers' notice is due again. */
      const full = closeDue(r), only = full ? null : new Set(noteDueIds(r));
      const cc = await hzrCloseChain(r, p, r.jobId||null, {quiet:true, cache, only, relink:true});
      if (full){ if (cc.failed.length || cc.kept.length) HZ_RECHECK.set(r.id, Date.now()); else HZ_RECHECK.delete(r.id); }
      const again = cc.untold.concat(cc.unlogged); /* notice not confirmed, or (round 1i) its timeline entry not written */
      const left = full ? again : (HZ_UNTOLD.get(r.id)||[]).filter(k=> !only.has(k)).concat(again);
      if (left.length) HZ_UNTOLD.set(r.id, [...new Set(left)]); else HZ_UNTOLD.delete(r.id);
      if (cc.closed) n++;
    }
    /* Counted only when the notice AND its timeline entry are done (round 1i). */
    for (const r of late){ if (gen!==PEND_GEN) break; if ((await hzrLateUpdateTell(r, cache, true))==="done") n++; }
    /* Round 1j W1: entries still missing for confirmed immkept_ notices (looked at after the chain retries above). */
    for (const [nid, x] of immLogDue()){
      if (gen!==PEND_GEN) break; if (!still(nid, x)) continue;
      if (await noteFollow(nid, {created:true}, false, ()=> !x.jid || (still(nid, x) && logEventOnce(x.jid, nid, "hazard", Object.assign({note:x.note, hzReportId:x.keptId}, x.causeId?{causeReportId:x.causeId}:{}), true, x)), ()=> hzrToldFlag(x.keptId, "immKeptToldAt"))){ await pendLogDel(nid); n++; }
      else noteFail(nid, null, x.keptId);
    }
    /* Round 1k W2: the same for lateupd_ entries (the report may be handled since, or the page reloaded). */
    for (const [nid, x] of lateLogDue()){
      if (gen!==PEND_GEN) break; if (!still(nid, x)) continue;
      if (await noteFollow(nid, {created:true}, false, ()=> !x.jid || (still(nid, x) && logEventOnce(x.jid, nid, "hazard", {note:x.note, hzReportId:x.repId}, true, x)), ()=> hzrToldFlag(x.repId, "handledChainToldAt"))){ await pendLogDel(nid); n++; }
      else noteFail(nid, null, x.repId);
    }
  }
  catch(e){ console.error("relink", e); }
  finally{ HZ_RELINK = false; }
  return n;
}
/* W-4: "Mark linked to red tag…" (G2/G1): link an open report to a red tag recorded on its job or appliance. Logged. */
function hzLinkForm(r, j){
  const tags = S.hazards.filter(h=>h.jobId===r.jobId || (r.equipmentId && h.equipmentId===r.equipmentId)).sort((a,b)=>ts(b.at)-ts(a.at));
  if (!tags.length){ toast("No red tag is recorded on this job or its appliance yet. Use “Write red tag from this report”.", "bad"); return; }
  const b = el(`<form data-online>${modalHead("Mark linked to red tag", j?.refNumber||"")}
    <div class="field"><label>Red tag *</label><select name="hz"><option value="">Choose…</option>${tags.map(h=>`<option value="${esc(h.id)}">${esc(fmtDate(h.at))} · ${esc(h.by||"?")} · ${esc(String(h.description||"").slice(0,60))}</option>`).join("")}</select></div>
    <div class="hint mt">The report is then shown as handled by that red tag. Saved with your name and the time.</div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online>Link</button></div></form>`);
  showModal(b);
  onSubmit(b, async ()=>{
    const h = tags.find(x=>x.id===b.hz.value); if (!h){ fieldErr(b.hz, "Choose the red tag."); return; }
    if (!rtGate(hzrManageOk(jobById(r.jobId)||j), rtLicMsg(me()))) return;
    const cur = await hzReportRead(r.id); if (!cur) return;
    if (!hzrOpen(cur)){ hzReportStore(r.id, cur, {}); toast("This report was already handled on another device. The screen has been refreshed.", "bad"); closeOverlay(); render(); return; }
    { const nw = hzrNewerOpen(Object.assign({}, r, cur, {id:r.id})); if (nw){ toast(`There is a newer update — open report ${nw.id} and check that one first.`, "bad"); closeOverlay(); render(); return; } }
    const p = {status:"tagged", hazardId:h.id, taggedBy:me()?.name||"", taggedById:S.userId||null, taggedAt:now(), linkedManually:true};
    if (!(await writeDoc("hzreports/"+r.id, p, true))) return;
    hzReportStore(r.id, cur, p);
    if (r.jobId) await logEvent(r.jobId, "hazard", {note:`Hazard report by ${cur.by||"?"} linked by hand to the red tag of ${fmtDate(h.at)} — by ${p.taggedBy}`, hazardId:h.id, hzReportId:r.id, eventAt:p.taggedAt}); /* round 1p: same key as the late-update line */
    const cc = await hzrCloseChain(Object.assign({id:r.id}, cur), p, r.jobId||null, {skipUser:cur.byId||null});
    if (cur.byId) await notify(`Your hazard report on ${jobById(r.jobId)?.refNumber||"the job"} was checked: ${p.taggedBy} linked it to a red tag.${hzrSameTxt(cc)}`, Object.assign({toUser:cur.byId, level:"safety"}, r.jobId?{jobId:r.jobId}:{}));
    closeOverlay(); toast("Report linked to the red tag."); render();
  }, {redTag:true});
}
/* W-4: "Close report — not a hazard" (G2/G1, with a reason). Logged; the report stays in the history. */
function hzCloseForm(r, j){
  const b = el(`<form data-online>${modalHead("Close report — not a hazard", j?.refNumber||"")}
    <div class="callout warn">${icon("alert","sm")}<div>Only when a G2/G1 checked it and found no unsafe condition. The report and your reason stay in the history.</div></div>
    ${(()=>{ const im = hzrChain(r).filter(x=> hzrOpen(x) && x.immediate && hzrOlderEq(x, r)); return im.length ? `<div class="callout bad mt" data-hzrimmwarn role="alert">${icon("alert","sm")}<div><b>Report ${esc(im.map(x=>x.id).join(", "))} in this chain is marked IMMEDIATE.</b> Closing this report does NOT close it — it stays OPEN and the managers are told. A G2/G1 must check it on its own card.</div></div>` : ""; })()}
    <div class="field mt"><label>Why is it not a hazard? *</label><textarea name="why" maxlength="500"></textarea></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-online>Close report</button></div></form>`);
  showModal(b);
  onSubmit(b, async ()=>{
    const why = b.why.value.trim(); if (!why){ fieldErr(b.why, "Give the reason."); return; }
    if (!rtGate(hzrManageOk(jobById(r.jobId)||j), rtLicMsg(me()))) return;
    const cur = await hzReportRead(r.id); if (!cur) return;
    if (!hzrOpen(cur)){ hzReportStore(r.id, cur, {}); toast("This report was already handled on another device. The screen has been refreshed.", "bad"); closeOverlay(); render(); return; }
    { const nw = hzrNewerOpen(Object.assign({}, r, cur, {id:r.id})); if (nw){ toast(`There is a newer update — open report ${nw.id} and check that one first.`, "bad"); closeOverlay(); render(); return; } }
    const p = {status:"closed", closedReason:why, closedBy:me()?.name||"", closedById:S.userId||null, closedAt:now()};
    if (!(await writeDoc("hzreports/"+r.id, p, true))) return;
    hzReportStore(r.id, cur, p);
    if (r.jobId) await logEvent(r.jobId, "hazard", {note:`Hazard report by ${cur.by||"?"} closed — not a hazard. Reason: ${why} — by ${p.closedBy}`, hzReportId:r.id, eventAt:p.closedAt}); /* round 1o W1 */
    await auditAdd({type:"hzreport_closed", jobId:r.jobId||null, what:`Hazard report by ${cur.by||"?"} on ${jobById(r.jobId)?.refNumber||"a job"} closed as not a hazard. Reason: ${why}`});
    const cc = await hzrCloseChain(Object.assign({id:r.id}, cur), p, r.jobId||null, {skipUser:cur.byId||null});
    if (cur.byId) await notify(`Your hazard report on ${jobById(r.jobId)?.refNumber||"the job"} was checked by ${p.closedBy}: not a hazard (${why}).${hzrSameTxt(cc)}`, Object.assign({toUser:cur.byId, level:"safety"}, r.jobId?{jobId:r.jobId}:{}));
    closeOverlay(); toast("Report closed — not a hazard. It stays in the history."); render();
  }, {redTag:true});
}
function hazardCard(h, j){
  const resolved = h.status==="resolved", noTag = h.status==="no_tag", v2 = isV2(h), so = h.shutoff||{}, rs = h.restored||{};
  const due = noticeDue(h); const days = due ? Math.ceil((ts(due)-Date.now())/DAY) : null;
  const soTxt = [so.appliance&&"Appliance valve", so.meter&&"Main gas at the meter / main valve", so.utility&&`Gas utility confirmed the gas is off${so.utilityWho?" ("+so.utilityWho+")":""}${so.utilityRef?" · ref "+so.utilityRef:""}`,
    so.utilityAsked&&!so.utility&&`Gas utility asked to shut off${stepOk(so.utilityAskedAt)?" "+fmtDate(so.utilityAskedAt):""}${so.utilityWho?" ("+so.utilityWho+")":""}${so.utilityRef?" · ref "+so.utilityRef:""} — not confirmed off`].filter(Boolean);
  const restTxt = ["meter","utility"].filter(k=>rs[k] && stepOk(rs[k].at)).map(k=>{ const x = rs[k]; return `<div class="callout ok mt">${icon("check","sm")}<div><b>${k==="meter"?`Main gas restored at the meter by ${esc(x.who||x.by||"")}`:`Gas restored by the gas utility${x.who?" ("+esc(x.who)+")":""}`}</b> · ${esc(fmtDate(x.at))}${x.ref?` · ref ${esc(x.ref)}`:""}${x.checked?`<div>Checked: ${esc(x.checked)}</div>`:""}<div class="hint">Recorded by ${esc(x.by||"")} · ${esc(fmtDate(x.recordedAt))}</div><div data-ratt="${k}"></div></div></div>`; }).join("");
  const c = el(`<div class="${resolved||noTag?"card pasttag":"redtag"}">
    <div class="row between wrap"><div class="tagh">${icon("tag","sm")} ${resolved?"Red tag removed":noTag?"Checked — no red tag needed":esc(rtLabel(h))} · ${isImmediate(h)?"Immediate hazard":"No immediate hazard"}</div><span class="row wrap">${noticeOverdue(h)?`<span class="pill bad">Overdue — written notice</span>`:""}${mainGasOff(h)?`<span class="pill bad">MAIN GAS OFF</span>`:""}<span class="hint">${esc(h.by)} · ${esc(fmtDate(h.at))}</span></span></div>
    ${incPill(h)?`<div style="margin-top:6px">${incPill(h)}</div>`:""}
    ${h.leftSite?`<div class="callout warn mt">${icon("alert","sm")}<div><b>Had to leave the site</b> (${esc(LEAVE_REASONS[h.leftSite.reason]||"Other")}${h.leftSite.note?": "+esc(h.leftSite.note):""}) · ${esc(fmtDate(h.leftSite.at))}</div></div>`:""}
    <p class="curv" style="margin-top:8px">${esc(h.description||"(no description yet)")}</p>
    ${h.fromReportId?(()=>{ const r = objList(S.hzreports).find(x=>x.id===h.fromReportId); return `<div class="hint">Written from the hazard report by ${esc(r?.by||h.fromReportBy||"?")} (G3)${r?" · "+esc(fmtDate(r.at)):""}</div>`; })():""}
    <div class="kv mt">
      <div><div class="k">Equipment</div><div class="v">${esc(equipmentLabel(equipmentById(h.equipmentId)))}</div></div>
      <div><div class="k">Code reference</div><div class="v">${esc(h.codeRef||"—")}</div></div>
      ${v2?`<div><div class="k">What happened</div><div class="v">${esc(OUTCOMES[h.tagOutcome]||"Not recorded")}${h.tagOutcome==="not_attached"?" — "+esc(NO_TAG_REASONS[h.noTagReason]||"reason not recorded")+(h.noTagNote?": "+esc(h.noTagNote):""):""}</div></div>
      <div><div class="k">Gas shut-off</div><div class="v">${so.none?"NOT shut off — "+esc(so.noneReason||"no reason"):soTxt.length?esc(soTxt.join(", ")):"Not recorded"}</div></div>
      <div><div class="k">Written notice to the user</div><div class="v">${h.told?.copyLeft===true?"Yes":h.told?.copyLeft===false?"No — required":"Not answered — required"}</div></div>
      <div><div class="k">Notice affixed to the appliance</div><div class="v">${h.tagOutcome==="attached"?"Yes":h.tagOutcome==="none_needed"?"Not needed":`No — required (212/01 ${isImmediate(h)?"s.13(3)(e)":"s.14(3)(d)"})`}</div></div>`
      :`${isImmediate(h)?"":`<div><div class="k">Gas shut off</div><div class="v">${h.gasShutOff?"Yes":"No"}</div></div>`}
      <div><div class="k">Tag attached</div><div class="v">${h.tagAffixed?"Yes":"No"}</div></div>
      <div><div class="k">Occupant notice given</div><div class="v">${h.userNoticeGiven?"Yes":"No"}</div></div>`}
      <div><div class="k">TSSA notified</div><div class="v">${h.tssaNotified?"Yes":"Not needed / no"}</div></div>
      ${noTag?"":`<div><div class="k">Written notice due</div><div class="v">${stepOk(h.writtenNoticeSentAt)?(h.writtenNoticeLate?`Sent · <span class="pill bad">late</span>`:"Sent"):badDate(due)?`<span style="color:var(--bad)">Date can't be read — treat as overdue</span>`:due?(days<0?`<span style="color:var(--bad)">Overdue ${-days} day(s)</span>`:`${esc(fmtDateOnly(due))} (${days} day(s))`):"After the gas utility is told"}</div></div>`}
    </div>
    <div data-att></div>
    ${noTag?"":`<h4 class="mt" style="margin-bottom:6px">Steps</h4><div class="stack tight" data-steps></div>`}
    ${mainGasOff(h)?`<div class="callout bad mt">${icon("flame","sm")}<div><b>MAIN GAS OFF.</b> ${esc(mainOffText(h))}</div></div>`:""}
    ${restTxt}
    ${resolved?`<div class="callout ok mt">${icon("check","sm")}<div><b>Removed${h.removedByType==="tssa_inspector"?" by a TSSA inspector":""}:</b> ${esc(h.removedByType==="tssa_inspector" ? (h.removerName||String(h.resolvedBy||"").replace(/^TSSA inspector\s+/i,"")) : (h.resolvedBy||h.removerName||""))} · ${esc(fmtDateOnly(h.resolvedAt))}<div>Corrective action: ${esc(h.correctiveAction||h.resolution||"")}</div>${h.safeReason?`<div>Why it is safe: ${esc(h.safeReason)}</div>`:""}${h.distributorClearNoticeAt?`<div class="hint">Removal notice sent to the gas distributor: ${esc(fmtDate(h.distributorClearNoticeAt))}</div>`:""}<div data-rmatt></div></div></div>`:""}
    <div class="actionbar mt"></div><div data-hist></div></div>`);
  /* Privacy P1: a photo of the filled paper tag shows the customer's name — red tag photos follow the address rule (tagView). */
  if (tagView(h).photos){
    { const al = attListEl(h.attachments); if (al) $("[data-att]", c).appendChild(al); }
    { const al = attListEl(h.removalAttachments); if (al) $("[data-rmatt]", c)?.appendChild(al); }
    ["meter","utility"].forEach(k=>{ const al = attListEl(rs[k]?.attachments); const box = $(`[data-ratt="${k}"]`, c); if (al && box) box.appendChild(al); });
  } else if ([h.attachments, h.removalAttachments, rs.meter?.attachments, rs.utility?.attachments].some(x=>curAtts(x).length)) $("[data-att]", c).appendChild(el(`<div class="hint" data-photoshidden>${icon("lock","sm")} Photos hidden. They show from 24 hours before the visit until the job is done.</div>`));
  const ab = $(".actionbar", c);
  const jobOpen = !j || !isClosed(j);
  /* Timeline entries go to the job the tag was raised on, or else the job being viewed. */
  const logJobId = (h.jobId && jobById(h.jobId)) ? h.jobId : (j?.id || null);
  /* Privacy P1: tagName is used in notice texts and form titles — appliance + job ref (or the customer's initials), never the name. */
  const tagName = (()=>{ const eq = equipmentLabel(equipmentById(h.equipmentId)), jr = h.jobId ? jobById(h.jobId)?.refNumber : "", tc = customerById(tagCustomer(h));
    return jr ? `${eq} on ${jr}` : tc ? `${eq} (customer ${nameInitials(tc.name)})` : eq; })();
  const audit = async (note, msg)=>{
    if (logJobId) await logEvent(logJobId, "hazard", {note, hazardId:h.id});
    if (msg) await notify(msg, logJobId?{toRole:"managers", jobId:logJobId, level:"safety"}:{toRole:"managers", level:"safety"}); /* red tag steps / removal / restore: level 2 */
  };
  if (!noTag) hazardSteps(h).forEach(st=>{
    const n = HZ_STEPS.indexOf(st)+1;
    const info = stepOk(h[st.k]) ? `${esc(fmtDate(h[st.k]))}${h[st.by]?" · recorded by "+esc(h[st.by]):""}${st.k==="writtenNoticeSentAt" && h.writtenNoticeLate?` <span class="pill bad">Sent late</span>`:""}`
      : (h[st.k]!==undefined && h[st.k]!==null && h[st.k]!=="") ? "Date can't be read — record it again."
      : st.k==="gasShutOffAt" && h.gasShutOff ? "Ticked as shut off when reported, but no time recorded."
      : st.k==="writtenNoticeSentAt" && due ? `Not sent yet — due by ${esc(dueText(due))}` : "Not recorded";
    const row = el(`<div class="note row between wrap"><div><b>${n}. ${esc(st.label)}</b><div class="hint">${info}</div></div></div>`);
    /* The written notice can still be recorded after the job is closed or the tag removed. */
    /* R32: G2+ only; the written notice to the gas utility is office paperwork — also an owner / dispatcher (owner decision 3). */
    const allowed = !stepOk(h[st.k]) && (st.k==="writtenNoticeSentAt" ? (can.redTag() || paperworkRole()) : (can.redTag() && !resolved && jobOpen));
    if (allowed){ const b = el(`<button type="button" class="btn sm ${st.k==="writtenNoticeSentAt"?"":"danger"}">${icon("clock","sm")} Record</button>`); b.addEventListener("click", ()=>stepForm(h, st, audit, tagName)); row.appendChild(b); }
    $("[data-steps]", c).appendChild(row);
  });
  if (rtCanEdit(h)){ const e = el(`<button type="button" class="btn sm">${icon("pencil","sm")} ${isV2(h)&&rtMissing(h).length?"Complete / add details":"Add or change details"}</button>`); e.addEventListener("click", ()=>redTagPage(j||jobById(h.jobId)||null, h)); ab.appendChild(e); }
  /* Kept on this phone (had to leave / files not uploaded): send it now. */
  if (can.redTag()) rtDrafts(d=>d.hazardId===h.id).forEach(d=>{ const s = el(`<button type="button" class="btn sm danger solid">${icon("alert","sm")} Send saved red tag</button>`); s.addEventListener("click", ()=>redTagPage(j||jobById(h.jobId)||null, h, d)); ab.appendChild(s); });
  if (rtCanEdit(h) && mainKinds(so).length){ const x = el(`<button type="button" class="btn sm ghost">${icon("x","sm")} Correct a wrong shut-off entry</button>`); x.addEventListener("click", ()=>shutoffFixForm(h, audit, tagName)); ab.appendChild(x); }
  if (can.redTag()) mainOffKinds(h).forEach(k=>{ const r = el(`<button type="button" class="btn sm">${icon("flame","sm")} ${k==="meter"?"Record main gas restored (meter)":"Record gas restored by the utility"}</button>`); r.addEventListener("click", ()=>restoreForm(h, k, audit, tagName)); ab.appendChild(r); });
  if (!resolved && !noTag && can.redTag() && jobOpen){
    const blocked = immStepsMissing(h);
    const r = el(`<button type="button" class="btn sm go" data-online ${blocked?"disabled":""}>${icon("check","sm")} Remove red tag</button>`);
    r.addEventListener("click", withBusy(r, ()=>once("clear:"+h.id, ()=>clearForm(h, audit, tagName)), {redTag:true}));
    ab.appendChild(r);
    if (blocked) ab.appendChild(el(`<span class="hint">${esc(IMM_REMOVE_BLOCKED)}</span>`));
  }
  const hc = rtHistoryCount(h); if (hc) $("[data-hist]", c).appendChild(historyToggle(()=>rtHistoryEl(h), hc));
  return c;
}
function stepForm(h, st, audit, tagName){
  const b = el(`<form>${modalHead(st.label, tagName)}
    <div class="field"><label>Date and time *</label><input type="datetime-local" name="when"></div>
    <div class="hint mt">Not in the future, and not before the red tag was recorded (${esc(fmtDate(hazardAt(h)))}).</div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`);
  addNowBtns(b); showModal(b);
  onSubmit(b, async ()=>{
    const paper = st.k==="writtenNoticeSentAt" && !can.redTag() && paperworkRole();
    if (!paper && !rtGate(can.redTag(), rtRoleMsg("Your role can't record red tag steps."))) return;
    const d = stepTime(b.when, h, st.label); if (!d) return;
    if (!(await freshHazard(h))) return;
    if (stepOk(h[st.k])){ toast("This step was already recorded on another device. Close this form and check the red tag.","bad"); render(); return; }
    const p = {[st.k]:d.toISOString(), [st.by]:me()?.name||"", [st.rec]:now()};
    if (paper) Object.assign(p, {writtenNoticeOffice:true, writtenNoticeById:S.userId||null, writtenNoticeByRole:S.role});
    /* Re-recording over an unreadable value: keep the old raw value next to it, so nothing is lost from the record. */
    const old = h[st.k], replaced = old!==undefined && old!==null && old!=="";
    if (replaced){ let raw; try{ raw = typeof old==="string" ? old : JSON.stringify(old); }catch(e){ raw = String(old); } p[st.k+"Replaced"] = String(raw); }
    if (st.k==="gasShutOffAt") p.gasShutOff = true;
    if (st.k==="distributorNotifiedAt" && !isImmediate(h) && !h.writtenNoticeDue) p.writtenNoticeDue = new Date(d.getTime()+14*DAY).toISOString();
    /* Written notice recorded after its due date (or the due date can't be read): saved as late. */
    const due = st.k==="writtenNoticeSentAt" ? noticeDue(h) : null;
    if (due && (badDate(due) || d.getTime() > ts(due))) p.writtenNoticeLate = true;
    if (!(await writeDoc("hazards/"+h.id, p, true))) return;
    Object.assign(h, p);
    const rtxt = replaced ? ` · replaced an unreadable value (“${p[st.k+"Replaced"].slice(0,60)}”)` : "";
    await audit(`Red tag step: ${st.label} — ${fmtDate(p[st.k])}${p.writtenNoticeLate?` · sent late (was due ${dueText(due)})`:""}${rtxt}${paper?` · office paperwork recorded by ${p[st.by]} (${ROLE_LABELS[S.role]||S.role})`:""}`, `Red tag on ${tagName}: ${st.label.toLowerCase()} (recorded by ${p[st.by]||"unknown"})${replaced?" — replaced an unreadable value":""}.`);
    closeOverlay(); toast("Recorded."); render();
  }, {redTag:true});
}
/* Immediate hazard: the tag can't be removed until steps 1–3 are recorded. */
const immStepsMissing = h=> isImmediate(h) && !HZ_STEPS.slice(0,3).every(st=>stepOk(h[st.k]));
const IMM_REMOVE_BLOCKED = "Record gas shut off, customer informed and utility told first.";
/* Input rating in BTU/h: the number field, or else the old text field. null if unknown (never guessed).
   Text forms read: whole numbers with optional "," or " " thousands separators ("500,000", "500 000", "500000"),
   with an optional unit: BTU/h (x1), MBH / MBtu/h / kBTU/h / "500K BTU/h" (x1000), MMBtu/h (x1,000,000).
   Anything with a dot (e.g. "500.000" — 500 or 500,000?) or any other form is unknown.
   A value under 1,000 BTU/h is not a real gas appliance rating (almost certainly a unit mistake) — unknown.
   Plausibility: a value in MBH / MBtu/h / kBTU/h that comes to under 10,000 BTU/h (e.g. "5 MBH") is most likely a unit mistake — unknown.
   A whole number too long to store exactly but clearly over 400,000 is treated as known and over 400,000 (G1), not unknown. */
const BTU_MIN = 1000;
const BTU_NUM = /^(\d{1,3}(?:,\d{3})+|\d{1,3}(?: \d{3})+|\d+)$/;
function btuhRecorded(e){ return !!e && ((e.inputBtuh!==undefined && e.inputBtuh!==null && String(e.inputBtuh).trim()!=="") || String(e.input??"").trim()!==""); }
function equipmentBtuh(e){
  if (!e) return null;
  if (e.inputBtuh!==undefined && e.inputBtuh!==null && String(e.inputBtuh).trim()!==""){
    /* A stored number field that isn't a whole number of at least 1,000 is unreadable — the old text is not used instead. */
    const isText = typeof e.inputBtuh!=="number";
    const n = !isText ? e.inputBtuh : (BTU_NUM.test(String(e.inputBtuh).trim()) ? Number(String(e.inputBtuh).replace(/[, ]/g,"")) : NaN);
    if (isText && !Number.isSafeInteger(n) && n>400000) return n;
    return Number.isInteger(n) && n>=BTU_MIN ? n : null;
  }
  const t = String(e.input??"").trim(); if (!t) return null;
  const m = t.match(/^(\d{1,3}(?:,\d{3})+|\d{1,3}(?: \d{3})+|\d+)\s*(?:(mmbtu|mm\s*btu|kbtu|k\s*btu|mbtu|btu)(?:\s*\/?\s*h(?:r|our)?)?|(mbh|btuh))?$/i);
  if (!m) return null;
  const unit = (m[2]||m[3]||"").toLowerCase().replace(/\s+/g,"");
  const mult = /^mm/.test(unit) ? 1000000 : /^(mbh|mbtu|kbtu)$/.test(unit) ? 1000 : 1;
  const v = Number(m[1].replace(/[, ]/g,"")) * mult;
  if (mult===1000 && v<10000) return null;
  if (!Number.isSafeInteger(v)) return v>400000 ? v : null;
  return v>=BTU_MIN ? v : null;
}
/* The rating as stored (number field, or else the old text field), for messages. */
function rawRating(e){ return !e ? "" : (e.inputBtuh!==undefined && e.inputBtuh!==null && String(e.inputBtuh).trim()!=="") ? String(e.inputBtuh) : String(e.input??"").trim(); }
function btuText(n){ return Number.isSafeInteger(n) ? n.toLocaleString()+" BTU/h" : "over 400,000 BTU/h (number too large to read exactly — check the rating plate)"; }
function ratingText(e){ const n = equipmentBtuh(e); return n!==null ? btuText(n) : btuhRecorded(e) ? `“${rawRating(e)}” (can't be read)` : "not recorded"; }
/* The equipment whose rating decides who may remove this red tag (same choice as clearRule). */
const ruleEquipmentId = h=> h.equipmentId || jobById(h.jobId)?.equipmentId || null;
/* Re-read one equipment record in place, so a rating changed on another device is seen. false (with a toast) if it can't be read.
   A record that no longer exists is dropped from the list (its rating then counts as unknown). */
async function freshEquipment(id, quietMissing){
  if (!id) return true;
  let snap;
  try{ snap = await db.doc("equipment/"+id).get(); }
  catch(e){ console.error(e); toast("Couldn't check the latest equipment record. Try again.","bad"); return false; }
  const cur = equipmentById(id);
  if (!snap || !snap.exists){ S.equipment = S.equipment.filter(x=>x.id!==id); if (!quietMissing) toast("This equipment record no longer exists.","bad"); return quietMissing ? true : false; }
  const data = snap.data() || {};
  if (cur){ Object.keys(cur).forEach(k=>{ if (k!=="id") delete cur[k]; }); Object.assign(cur, data); }
  else S.equipment.push(Object.assign({id}, data));
  return true;
}
/* Rating changes recorded on the equipment after this red tag was put on. No clocks: the tag stores how many changes the
   equipment had when it was put on (ratingMark), and every later entry in the list is shown. Older tags without that mark
   fall back to comparing times; an entry with no readable time (or a tag with no readable date) is shown, never dropped. */
function ratingChangesSince(h){
  const eid = ruleEquipmentId(h), e = equipmentById(eid);
  const raw = Array.isArray(e?.ratingChanges) ? e.ratingChanges : [];
  const isRec = c=> c && typeof c==="object";
  const m = h.ratingMark;
  if (m && typeof m==="object" && m.equipmentId===eid && Number.isInteger(m.n) && m.n>=0 && m.n<=raw.length) return raw.slice(m.n).filter(isRec);
  const t0 = ts(hazardAt(h)), list = raw.filter(isRec);
  return list.filter(c=> !hazardAt(h) || !Number.isFinite(t0) || !c.at || !Number.isFinite(ts(c.at)) || ts(c.at) >= t0);
}
const ratingChangeLine = c=> `Rating changed after red tag: ${c.from||"?"} → ${c.to||"?"} by ${c.by||"unknown"} (${fmtDate(c.at)})`;
/* Who may remove a red tag themselves: G2 or G1; only G1 if the input rating is over 400,000 BTU/h.
   known=false: the rating can't be used (unknownWhy says why). */
function clearRule(h){
  /* Use the job's equipment only when the tag has no equipment of its own. A tag whose equipment isn't loaded has an unknown rating. */
  const e = equipmentById(ruleEquipmentId(h));
  const btu = equipmentBtuh(e);
  const known = btu!==null;
  const unknownWhy = known ? "" : (h.equipmentId && !e) ? "The equipment on this red tag couldn't be found, so its input rating (BTU/h) can't be checked — check the rating plate."
    : btuhRecorded(e) ? "The input rating is recorded but can't be read — check the rating plate and correct it on the equipment (whole number of BTU/h)."
    : "The input rating (BTU/h) is not recorded for this equipment. Add it on the equipment if you know it.";
  const need = known && btu>400000 ? "G1" : "G2";
  const u = me(); let why = "";
  if (!u) why = "Choose who you are first.";
  else if (u.active===false) why = "Your account is turned off.";
  else if (licOf(u)==="G3") why = "A G3 cannot remove a red tag. A G2 or G1 must verify the repair.";
  else if (!tssaOk(u)) why = TSSA_MSG; /* R39 */
  else if (!hasLic(u, need)) why = need==="G1" ? "This appliance is over 400,000 BTU/h. Only a G1 can remove this red tag." : "Only a G2 or G1 gas technician can remove a red tag.";
  return {ok:!why, why, known, unknownWhy};
}
const unkHtml = r=> r.known ? "" : `<div class="callout warn mt">${icon("alert","sm")}<div>${esc(r.unknownWhy)} Until then a G2 or G1 is needed; if the appliance is over 400,000 BTU/h, only a G1 may remove this red tag.</div></div>`;
async function clearForm(h, audit, tagName){
  if (needSignal()) return; /* red tag removal: online only (D2, offline round 1) */
  if (!roleGate(can.redTag(), rtRoleMsg("Your role can't remove a red tag."))) return;
  if (immStepsMissing(h)){ toast(IMM_REMOVE_BLOCKED,"bad"); return; }
  /* Opened after a re-read: if another window opened or the page changed meanwhile, don't open the form on top of it. */
  const viewKey = ()=> [S.view.tab, S.view.jobId, S.view.jobTab, S.view.equipmentId].join("|");
  const ov0 = $("#overlays").lastElementChild, view0 = viewKey();
  /* A turned-off (or missing) account records nothing — not even an inspector removal: close the form, show the picker. */
  const gone = ()=>{ if (me()) return false; if (userById(S.userId)) dropMe(OFF_MSG, OFF_PICK_MSG); else { toast("Choose who you are first.","bad"); closeOverlay(); } return true; };
  /* Re-read the equipment and the current user first (no second read if the button press already did): the rating and the licence decide who may remove the tag. */
  if (!(await freshEquipment(ruleEquipmentId(h), true))) return;
  if (!(await freshMe(null, {once:true})) || gone()) return;
  if ($("#overlays").lastElementChild!==ov0 || viewKey()!==view0) return;
  const rule = clearRule(h); const u = me()||{};
  let eqSeen = !!equipmentById(ruleEquipmentId(h));
  const rcHtml = ()=>{ const rc = ratingChangesSince(h); return rc.length ? `<div class="callout bad mt">${icon("alert","sm")}<div>${rc.map(c=>`<div><b>${esc(ratingChangeLine(c))}</b></div>`).join("")}<div class="hint">Check the rating plate before removing this red tag.</div></div></div>` : ""; };
  let rcSeen = ratingChangesSince(h).length;
  const b = el(`<form data-online>${modalHead("Remove red tag", tagName)}
    <div class="fstep" data-title="Repair">
    <div class="field"><label>Corrective action — what was repaired *</label><textarea name="fixText"></textarea></div>
    <div class="field mt"><label>Why it is safe now *</label><textarea name="safeReason" placeholder="What you checked that shows it is safe to use."></textarea></div>
    <div class="field mt" data-bar><label>Photos (repaired appliance, tag removed) — optional</label></div></div>
    <div class="fstep" data-title="Who removed it" data-whostep>
    <div class="field"><label>Removed by *</label>
      <label class="check"><input type="radio" name="who" value="me" ${rule.ok?"checked":"disabled"}><span>Me<div class="hint" data-mewhy ${rule.ok?"hidden":""}>${esc(rule.why)}</div></span></label>
      <label class="check"><input type="radio" name="who" value="inspector" ${rule.ok?"":"checked"}><span>A TSSA inspector</span></label></div>
    <div class="callout bad mt" data-meoff hidden>${icon("alert","sm")}<div data-meofftext></div></div>
    <div data-rc>${rcHtml()}</div>
    <div data-unk>${unkHtml(rule)}</div>
    <div class="grid g2 mt" data-me ${rule.ok?"":"hidden"}>
      <div class="field"><label>Your name *</label><input name="rname" value="${esc(u.name||"")}"></div>
      <div class="field"><label for="rm_rcert">TSSA certificate number *</label><input name="rcert" id="rm_rcert" value="${esc(tssaClean(u.tssaCertNumber))}" readonly aria-describedby="rm_rcert_h"><div class="hint" id="rm_rcert_h">From your profile (R39). Change it in your Team card${S.role==="owner"?"":" (the owner edits Team)"}.</div></div>
      <div class="field" style="grid-column:1/-1"><label>Your address *</label><input name="raddr" value="${esc(u.address||"")}"></div>
    </div>
    <div class="field mt" data-in ${rule.ok?"hidden":""}><label>Inspector name *</label><input name="inspector"></div></div>
    <div class="fstep" data-title="Notice to the gas distributor">
    <div class="field"><label>Removal notice sent to the gas distributor at *</label><input type="datetime-local" name="notice"></div></div>
    <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn go" data-online>${icon("check","sm")} Remove red tag</button></div></form>`);
  const bar = addBar({labels:["Repaired appliance","Tag removed","Other"], defaultLabel:"Repaired appliance", textarea:b.safeReason});
  $("[data-bar]", b).appendChild(bar.node);
  addNowBtns(b);
  stepWizard(b);
  const ov = showModal(b, {wide:true}); ov._keep = true;
  const sync = ()=>{ const w = b.who.value; $("[data-me]", b).hidden = w!=="me"; $("[data-in]", b).hidden = w!=="inspector"; };
  /* Once a choice is picked, the "you can no longer remove it yourself" box has done its job. */
  $$("input[name=who]", b).forEach(x=>x.addEventListener("change", ()=>{ $("[data-meoff]", b).hidden = true; sync(); }));
  /* After a refusal: redraw "Me" (allowed or not, and why) and the rating warning from the latest record.
     If "Me" was chosen and is no longer allowed, nothing is chosen for the user: both choices and the inspector name are
     cleared, so they must pick who removed it and type the name again. Returns that message, or "". */
  const redraw = ()=>{
    const r = clearRule(h), meIn = $("input[name=who][value=me]", b), why = $("[data-mewhy]", b), off = $("[data-meoff]", b);
    let msg = "";
    if (!r.ok && meIn.checked){
      msg = !me() ? r.why : `You can no longer remove this red tag yourself. ${r.why} Choose who removed it.`;
      $$("input[name=who]", b).forEach(x=>x.checked = false); b.inspector.value = "";
      $("[data-meofftext]", off).textContent = msg; off.hidden = false;
    }
    if (r.ok) off.hidden = true;
    meIn.disabled = !r.ok; why.hidden = r.ok; why.textContent = r.why;
    $("[data-unk]", b).innerHTML = unkHtml(r); $("[data-rc]", b).innerHTML = rcHtml(); sync();
    /* Show the "Who removed it" step, so the refusal and the new choices are on screen. */
    goStep($("[data-whostep] input", b));
    return msg;
  };
  onSubmit(b, async ()=>{
    const action = b.fixText.value.trim(); if (!action){ fieldErr(b.fixText, "Write the corrective action first."); return; }
    const safeReason = b.safeReason.value.trim(); if (!safeReason){ fieldErr(b.safeReason, "Write why it is safe now."); return; }
    const who = b.who.value;
    if (who!=="me" && who!=="inspector"){ goStep($("input[name=who]", b)); toast("Choose who removed the red tag.","bad"); return; }
    let removerName, removerAddress = "", removerTssaCert = "";
    /* Re-read the equipment again: the rating may have been changed on another device while this form was open. */
    if (!(await freshEquipment(ruleEquipmentId(h), true))) return;
    /* Re-read the current user too (already done when Remove was pressed: onSubmit → requireMe): the licence may have
       been lowered, or the account turned off, on another device. */
    if (!(await freshMe(null, {once:true})) || gone()) return;
    if (!rtGate(can.redTag(), rtRoleMsg("Your role can't remove a red tag."))) return;
    const rcNow = ratingChangesSince(h).length, eqNow = !!equipmentById(ruleEquipmentId(h));
    if (eqSeen && !eqNow){ eqSeen = false; rcSeen = rcNow; const off = redraw(); if (off) toast(off,"bad"); toast("The appliance record couldn't be found (it may have been deleted on another device). Check the rating plate, then press Remove again.","bad"); return; }
    if (rcNow!==rcSeen){ rcSeen = rcNow; eqSeen = eqNow; toast(redraw() || "The input rating was just changed on another device. Check it, then press Remove again.","bad"); return; }
    if (who==="me"){
      /* Any refusal (e.g. a rating written without a change entry, or a licence change) redraws the form so the reason shows. */
      const r = clearRule(h); if (!r.ok){ toast(redraw() || r.why,"bad"); return; }
      /* Review R39 S-b: the number is the one on the (fresh) profile, never typed here. */
      removerName = b.rname.value.trim(); removerAddress = b.raddr.value.trim(); removerTssaCert = tssaClean(me()?.tssaCertNumber); b.rcert.value = removerTssaCert;
      /* Review R39b S5: the number field is read-only (from the profile) — it is added in the Team card, not typed here. */
      if (!removerName || !removerAddress){ fieldErr(!removerName ? b.rname : b.raddr, "Enter your name and address."); return; }
      if (!removerTssaCert){ fieldErr(b.rcert, `Add your TSSA certificate number in your Team card${S.role==="owner"?"":" (the owner edits Team)"} — it is taken from your profile (R39).`); return; }
    } else {
      removerName = b.inspector.value.trim(); if (!removerName){ fieldErr(b.inspector, "Enter the inspector's name."); return; }
    }
    const notice = stepTime(b.notice, h, "Removal notice sent to the gas distributor"); if (!notice) return;
    if (!(await freshHazard(h))) return;
    if (h.status==="resolved"){ toast("This red tag was already removed on another device. Close this form and check the red tag.","bad"); render(); return; }
    if (immStepsMissing(h)){ toast(IMM_REMOVE_BLOCKED+RT_KEEP,"bad"); render(); return; }
    const up = await saveAttachments(bar.pending());
    if (up.failed){ toast(`${up.failed} file(s) couldn't be uploaded.${RT_KEEP}`, "bad"); return; }
    const at = now();
    const p = {status:"resolved", removedByType:who==="me"?"technician":"tssa_inspector", removerName, removerAddress, removerTssaCert, removerUserId:who==="me"?(S.userId||null):null,
      correctiveAction:action, clearedAt:at, distributorClearNoticeAt:notice.toISOString(), clearRecordedBy:me()?.name||"", clearRecordedById:S.userId||null,
      resolution:action, safeReason, resolvedBy:who==="me"?removerName:"TSSA inspector "+removerName, resolvedAt:at};
    if (up.saved.length) p.removalAttachments = up.saved;
    if (up.saved.length && rtTooBig(Object.assign({}, h, p))){ toast(RT_BIG+RT_KEEP, "bad"); return; }
    if (!(await writeDoc("hazards/"+h.id, p, true))) return;
    Object.assign(h, p); ov._keep = false;
    await audit(`Red tag removed by ${p.resolvedBy}. Corrective action: ${action}. Why it is safe: ${safeReason}${up.saved.length?` · ${up.saved.length} photo(s)/attachment(s)`:""}${mainGasOff(h)?" · MAIN GAS OFF stays until the restore is recorded":""}`, `Red tag on ${tagName} was removed by ${p.resolvedBy}: ${action}`);
    closeOverlay(); toast("Red tag removed."); render();
  }, {redTag:true});
}
