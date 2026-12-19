/* ------------------------- PAUSE / RESUME / REMOVE A WORKER (server build only) -------------------------
   Owner decisions, ROADMAP "Removing a worker" (Dec 19 2026):
   (a) "Pause" (leave, vacation, suspension) and "Remove" (he left the company; coming back needs a NEW invite code).
       The callable setMemberState {cid, uid, action: "pause" | "resume" | "remove"} (server/functions/lib/memberState.js)
       does the work: it signs him out on every device, writes memberState, userCompanies and the audit line.
   (c) Before Pause / Remove the owner sees the person's open jobs (technicianId or supervisorId = him, not closed) and is
       asked to give them to someone else first, but may go ahead anyway.
   (d) The phone: when the app learns that the signed-in person was paused / removed (at the boot: 01-boot.js reads
       userCompanies; or live: a listener on his own member doc), it deletes SafeRoutine's OWN saved data of that person in
       that company on this phone (wipe below) and signs out. A network error never wipes: only the server's answer that
       he is paused / removed does.
   Team screen (owner only): Pause / Resume / Remove on each card (not on himself; not on the company's main owner; a
   person who holds the owner role only for the main owner: the company doc's ownerUid is read once), the state on the
   card ("Paused since …" / "Left the company …"), and the Team form's "Active" box is hidden: the rules refuse an `active`
   change from the app (server/rules/10-company.rules memberUpdateLockedFields). Error texts never show the server's text.
   What the wipe deletes (Claude, technical; only the app's own storage, never anything else on the phone):
     - the drafts store (IndexedDB "sr_offline", or its localStorage fallback): every key of this person in this company
       ("live|c:<cid>:<uid>|…": typing drafts, pending ids) EXCEPT his waiting safety timeline entries ("…|~pend|…");
     - his per-person keys with no company in their name (sr_seen_<uid>_…, sr_units_<uid>_…, sr_opened_live_<uid>,
       sr_pinned_live_<uid>, sr_axnote_live_<uid>, sr_rttip_live_<uid>, and sr_user / sr_role when they name him) ONLY
       when he has no other ACTIVE company (they are his in every company: keepPerson);
     - the app lock record of this person in this company (IndexedDB "sr_lock");
     - the company's Firestore on this page: terminate + clearPersistence (the server build has no disk cache today).
     Kept (owner decision f, Dec 19 2026): his UNSENT SAFETY WORK — red tags / hazard reports kept on the phone
     (sr_rtdraft_ / sr_hzdraft_) and the waiting safety timeline entries (~pend). They stay hidden: the app lists only the
     signed-in person's own drafts of the open company (05-server-hooks.js rtDrafts; the ~pend key names his company and
     uid), a paused / removed person cannot open that company, and another person gets only the plain "unsent work of
     another person" warning. They are sent by the normal ways once he is active there again (resumed, or back with a
     new invite: the same uid).
     Kept too: other people's keys (a shared phone: their unsent work waits for them, owner decision d of Dec 16 2026),
     the device-wide queues (sr_d12q_, sr_d12od_, sr_pz3d_: notice ids for the office) and the access-log queue (sr_accq:
     ids and times of what he opened; the company's record of his views).
   Once per change (review, Dec 19 2026): a finished wipe writes the mark sr_wiped_<cid>_<uid> = "<state>|<at>" (at = the
   time of the pause / remove: userCompanies entry `at` = member memberStateAt). The boot skips a company whose mark
   matches, so a later start (e.g. while he works in another company) never runs it again; a new pause / remove (new at)
   runs it once more.
   Review W2 (Dec 19 2026): pendLineRefused (a waiting safety timeline entry whose write the server refused) is marked
   "refused for good" only after a server read shows that this person is still an ACTIVE member here and that his
   sign-in is newer than his signOutAt. A refusal caused by a pause / remove itself (the retry ran before the member-doc
   listener ended the session) leaves the entry waiting, so it is sent after a Resume or a rejoin. A failed read: also
   left waiting (tried again with the normal backoff). The plain build is unchanged. */
// @overrides: renderTeam, userForm, pendLineRefused
var SRS = window.SRS = window.SRS || {};
(function(){
  "use strict";
  const NET = "Can't reach the server. Check the connection and try again.";
  const STATES = ["paused", "left"];
  const code = (e)=> String((e && e.code) || "").replace(/^(functions|auth)\//, "");
  const coName = ()=> (typeof S === "object" && S.config && typeof S.config.companyName === "string" ? S.config.companyName : "");

  /* The text on his phone (owner's wording: "Your access to <company> was paused / ended by the owner."). */
  function goneText(state, name){
    const co = name && String(name).trim() ? String(name).trim() : "this company";
    return state === "paused" ? `Your access to ${co} was paused by the owner. The owner can turn it back on.`
      : `Your access to ${co} was ended by the owner. To come back, you need a new invite code from the owner.`;
  }

  /* ---- (d) the wipe ---- */
  const reEsc = (s)=> String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const PEND_PART = ()=> encodeURIComponent(typeof PEND_USER === "string" ? PEND_USER : "~pend") + "|";
  const doneKey = (cid, uid)=> "sr_wiped_" + cid + "_" + uid;
  const doneVal = (state, at)=> String(state || "") + "|" + String(at || "");
  /* The wipe of this (company, person, state change) already finished on this phone. */
  function wipeDone(cid, uid, state, at){ try{ return !!at && localStorage.getItem(doneKey(cid, uid)) === doneVal(state, at); }catch(e){ return false; } }
  function markDone(cid, uid, state, at){ if (!at) return; try{ localStorage.setItem(doneKey(cid, uid), doneVal(state, at)); }catch(e){ console.error("wipe mark", e); } }
  /* opts.keepPerson: he still has another ACTIVE company: his per-person keys (no company in their name) stay. */
  async function wipe(cid, uid, opts){
    const keepPerson = !!(opts && opts.keepPerson);
    const failed = [];
    const step = async (name, fn)=>{ try{ await fn(); }catch(e){ console.error("wipe " + name, e); failed.push(name); } };
    await step("drafts", async ()=>{
      const api = await idb();
      const pre = "live|" + encodeURIComponent("c:" + cid + ":" + uid) + "|", safety = pre + PEND_PART();
      for (const k of await api.keys("drafts", pre)) if (!k.startsWith(safety)) await api.del("drafts", k);
    });
    if (!keepPerson) await step("local", async ()=>{
      const ks = []; for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (k) ks.push(k); }
      const u = reEsc(uid);
      const mine = new RegExp("^sr_(seen|units)_" + u + "_|^sr_(opened|pinned|axnote|rttip)_live_" + u + "$");
      for (const k of ks) if (mine.test(k)) localStorage.removeItem(k);
      if (localStorage.getItem("sr_user") === uid){ localStorage.removeItem("sr_user"); localStorage.removeItem("sr_role"); }
    });
    await step("lock", async ()=>{ if (SRS.lock && SRS.lock.forget) await SRS.lock.forget(uid, cid); });
    await step("firestore", async ()=>{ await SRS.closeCompany(cid); });
    return failed;
  }
  /* The boot's wipe of one paused / removed company entry v ({state, at}): once per change. others = he has another
     active company. Returns the failed steps ([] also when it was already done). */
  async function wipeOnce(cid, uid, v, others){
    if (wipeDone(cid, uid, v.state, v.at)) return [];
    const f = await wipe(cid, uid, {keepPerson:!!others});
    if (!f.length) markDone(cid, uid, v.state, v.at);
    return f;
  }

  /* Live: the person was paused / removed while the app is open. Wipe, then sign out; the sign-in screen shows the text. */
  let ending = false;
  /* The list of his companies (server read): {others: another active company?, entry: this company's entry} or null. */
  async function listNow(s){
    try{
      const snap = await SRS.authDb().doc("userCompanies/" + s.uid).get({source:"server"});
      const c = snap.exists && snap.data() && typeof snap.data().companies === "object" && snap.data().companies ? snap.data().companies : {};
      return {others:Object.entries(c).some(([k, v])=> k !== s.cid && v && v.active === true), entry:c[s.cid] || null};
    }catch(e){ console.error("company list (wipe)", e); return null; }
  }
  /* at: the time of the pause / remove (memberStateAt / userCompanies at), for the once-only mark. */
  async function endHere(state, name, at){
    const s = SRS.session;
    if (ending || !s || !s.cid || !s.uid) return; ending = true;
    const text = goneText(state, name);
    if (unsub){ try{ unsub(); }catch(e){ /* already stopped */ } unsub = null; }
    try{ clearOverlays(); }catch(e){ console.error(e); }
    /* No more draft saves: their key names the person (autoDraft stops when the scope no longer matches). */
    try{ S.userId = null; }catch(e){ console.error(e); }
    SRS.ui.card("memberGone", state === "paused" ? "Access paused" : "Access ended",
      `<div class="callout bad mt" role="alert">${icon("alert","sm")}<div>${esc(text)}</div></div><div class="hint mt" data-wipestatus>Removing this company's data from this phone…</div>`);
    /* His other companies decide whether his per-person keys go. Unknown (no answer): they stay and no mark is written,
       so the next boot (which reads the list) finishes the wipe. */
    const l = await listNow(s);
    const when = at || (l && l.entry && l.entry.state === state ? l.entry.at : null);
    const failed = await wipe(s.cid, s.uid, {keepPerson:!l || l.others});
    if (!failed.length && l) markDone(s.cid, s.uid, state, when);
    SRS.memberGoneWiped = {cid:s.cid, failed};
    await SRS.signOutNow(text);
  }

  /* The listener on his own member doc. After a pause / remove the rules refuse his old token (signOutAt), so the
     listener usually ends with an error, not with the new data: then userCompanies (readable without a fresh token) says
     why. A failed read (no connection) is tried again later, never wiped on. */
  let unsub = null, ucTries = 0;
  async function checkList(){
    const s = SRS.session; if (!s || ending) return;
    let uc;
    try{ const snap = await SRS.authDb().doc("userCompanies/" + s.uid).get({source:"server"}); uc = snap.exists ? (snap.data() || {}) : {}; }
    catch(e){ console.error("company list check", e); if (++ucTries <= 20) setTimeout(checkList, 30000); return; }
    const v = uc && uc.companies && typeof uc.companies === "object" ? uc.companies[s.cid] : null;
    if (v && v.active !== true && STATES.includes(v.state)) endHere(v.state, v.name || coName(), v.at);
    /* else: still a member (e.g. "signed out on every device" for a lost phone, or a refused read): nothing here. */
  }
  /* Test hook (s3f): stop the listener, so a test can run the moment between a pause and its notice on this page. */
  function stopWatch(){ if (unsub){ try{ unsub(); }catch(e){ /* already stopped */ } unsub = null; } }

  /* ---- review W2: a refused safety line is "refused for good" only for a person who is still active and freshly signed in. ---- */
  async function activeFreshNow(){
    const s = SRS.session; if (!s || !s.fs || !s.uid || ending) return false;
    try{
      const snap = await s.fs.doc("companies/" + s.cid + "/members/" + s.uid).get({source:"server"});
      const d = snap.exists ? (snap.data() || {}) : null;
      if (!d || d.active !== true) return false;
      if (d.signOutAt != null && d.signOutAt !== ""){
        const u = SRS.auth && SRS.auth().currentUser;
        const t = u ? await u.getIdTokenResult() : null;
        const at = Number(t && t.claims && t.claims.auth_time), cut = Number.parseInt(String(d.signOutAt), 10);
        if (!Number.isFinite(cut) || !(Number.isFinite(at) && at >= cut)) return false;
      }
      return true;
    }catch(e){ console.error("member check (refused safety line)", e); return false; }
  }
  const appLineRefused = window.pendLineRefused;
  window.pendLineRefused = async function pendLineRefused(nid){
    if (!(await activeFreshNow())){ console.warn("safety line refused while this person is not active / signed out: kept waiting", nid); return; }
    return appLineRefused(nid);
  };

  function watch(){
    const s = SRS.session; if (!s || !s.fs || ending) return;
    if (unsub){ try{ unsub(); }catch(e){ /* ignore */ } }
    unsub = s.fs.doc("companies/" + s.cid + "/members/" + s.uid).onSnapshot((snap)=>{
      if (!snap.exists || snap.metadata.fromCache) return;
      const d = snap.data() || {};
      if (d.active !== true && STATES.includes(d.memberState)) endHere(d.memberState, coName(), d.memberStateAt);
    }, (e)=>{ console.error("member watch", e); unsub = null; checkList(); });
  }

  /* ---- Team screen (owner) ---- */
  const main = {cid:null, uid:null, loading:false};
  const holdsOwner = (u)=> !!u && (u.role === "owner" || (Array.isArray(u.roles) && u.roles.includes("owner")));
  /* The buttons this owner may use on person u (null = none). The server checks it all again. */
  function mayAct(u){
    if (!u || !S.userId || u.id === S.userId) return false;
    if (main.uid && u.id === main.uid) return false;
    if (main.uid && holdsOwner(u) && S.userId !== main.uid) return false;
    return true;
  }
  function loadMain(){
    const s = SRS.session; if (!s || main.loading || main.cid === s.cid) return;
    main.loading = true;
    s.fs.doc("companies/" + s.cid).get().then((snap)=>{
      main.cid = s.cid; main.uid = snap.exists ? ((snap.data() || {}).ownerUid || null) : null;
      document.querySelectorAll("[data-userid] [data-memberactions]").forEach((box)=>{
        const u = S.users.find((x)=> x.id === box.closest("[data-userid]").dataset.userid);
        if (!mayAct(u)) box.remove();
      });
    }).catch((e)=> console.error("company doc", e)).finally(()=>{ main.loading = false; });
  }
  const openJobsOf = (u)=> (S.jobs || []).filter((j)=> j && !isClosed(j) && (j.technicianId === u.id || j.supervisorId === u.id));
  function jobLine(j, u){
    let cust = ""; try{ cust = custView(j).name || ""; }catch(e){ /* no customer view */ }
    const st = (STATUS[j.status] && STATUS[j.status].label) || j.status || "";
    return [j.refNumber || j.id, cust, st, j.scheduledAt ? fmtDateOnly(j.scheduledAt) : "", j.technicianId === u.id ? "" : "as supervisor"].filter(Boolean).join(" · ");
  }
  /* The confirm dialog for Pause / Remove, with the open jobs. Resolves true (go ahead) or false. */
  function confirmState(u, action){
    return new Promise((res)=>{
      const jobs = openJobsOf(u), name = u.name || "this person", pause = action === "pause";
      const title = pause ? `Pause ${name}?` : `Remove ${name} from the company?`;
      const what = pause
        ? `Access stops at once and ${name} is signed out on every phone. You can resume them later; no invite code is needed. Their records stay.`
        : `Access stops at once and ${name} is signed out on every phone. To come back, they need a new invite code. Their name stays on old records.`;
      /* Owner decisions f and h (Dec 19 2026): unsent safety work is kept (hidden); when they come back it is sent for
         their own jobs, and red tags / hazard reports for a job given to someone else go to the office (08-kept-safety.js). */
      const phone = "SafeRoutine deletes its saved data for this company from their phone when the app learns of it. Unsent safety work (red tags, hazard reports, safety timeline entries) stays hidden on that phone until they come back. Then it is sent for jobs that are still theirs. A red tag or hazard report for a job you gave to someone else meanwhile: the app asks them to send it to the office, and you review it and add it to the job. A safety timeline entry for such a job is not sent: ask them about it. If they never come back, nothing is sent: ask them for it.";
      const list = jobs.length ? `<div class="callout warn mt" data-openjobs>${icon("alert","sm")}<div><b>Open jobs of ${esc(name)} (${jobs.length}):</b>
          <ul style="margin:6px 0 6px 18px;padding:0">${jobs.map((j)=> `<li data-jobid="${esc(j.id)}">${esc(jobLine(j, u))}</li>`).join("")}</ul>
          <div>Give these jobs to someone else first.</div></div></div>` : "";
      const ok = pause ? (jobs.length ? "Pause anyway" : "Pause") : (jobs.length ? "Remove anyway" : "Remove");
      const b = el(`<div data-srsmember="confirm" data-action="${esc(action)}">${modalHead(title)}<p>${esc(what)}</p><p class="hint">${esc(phone)}</p>${list}
        <div class="mf"><button class="btn" data-no>Cancel</button><button class="btn ${pause ? "primary" : "danger solid"}" data-yes>${esc(ok)}</button></div></div>`);
      const ov = el(`<div class="overlay" role="dialog" aria-modal="true"></div>`), box = el(`<div class="modal dialog"></div>`);
      box.appendChild(b); ov.appendChild(box);
      let done = false; const finish = (v)=>{ if (done) return; done = true; ov.remove(); res(v); };
      ov._cancel = ()=> finish(false);
      ov.addEventListener("click", (e)=>{ if (e.target === ov) finish(false); });
      b.querySelectorAll("[data-close]").forEach((x)=> x.addEventListener("click", ()=> finish(false)));
      b.querySelector("[data-no]").addEventListener("click", ()=> finish(false));
      b.querySelector("[data-yes]").addEventListener("click", ()=> finish(true));
      document.getElementById("overlays").appendChild(ov);
      setTimeout(()=>{ const n = b.querySelector("[data-no]"); if (n) n.focus(); }, 20);
    });
  }
  function stateMsg(e){
    const c = code(e);
    if (c === "failed-precondition"){
      const r = e && e.details && e.details.reason;
      if (r === "paused") return "This person is already paused.";
      if (r === "left") return "This person was removed. To come back, they need a new invite code.";
      if (r === "active") return "This person is not paused.";
      return "This person's state changed. Reload the page.";
    }
    if (c === "permission-denied") return "Not allowed. Nobody can pause or remove himself or the company's main owner, and only the main owner can pause or remove another owner.";
    if (c === "not-found") return "This person is no longer in the company.";
    if (c === "invalid-argument") return "The server did not accept the request. Reload the page and try again.";
    if (c === "unavailable" || c === "network-request-failed") return NET;
    if (c === "deadline-exceeded") return "No answer from the server. Reload the page to see whether it worked.";
    return "The server had a problem. Try again later.";
  }
  const DONE = {pause:"Paused. They were signed out on every phone.", remove:"Removed. They were signed out on every phone.", resume:"Access is back on."};
  async function act(u, action){
    if (!can.manage()){ toast("Only an owner can do this.", "bad"); return; }
    const go = action === "resume"
      ? await confirmBox(`Resume ${u.name || "this person"}?`, "Access is turned back on. They sign in again with their email and password.", "Resume")
      : await confirmState(u, action);
    if (!go) return;
    let r;
    try{ r = await SRS.callable("setMemberState", {cid:SRS.session.cid, uid:u.id, action}, {company:true}); }
    catch(e){ console.error("member state", e); toast(stateMsg(e), "bad", 8000); return; }
    const x = S.users.find((p)=> p.id === u.id);
    if (x){
      if (action === "resume"){ x.active = true; delete x.memberState; delete x.memberStateAt; delete x.memberStateBy; }
      else { x.active = false; x.memberState = r && STATES.includes(r.state) ? r.state : (action === "pause" ? "paused" : "left"); x.memberStateAt = now(); x.memberStateBy = S.userId; }
    }
    toast(DONE[action]); render();
  }
  function statePill(card, u){
    if (!STATES.includes(u.memberState)) return;
    const when = u.memberStateAt ? fmtDateOnly(u.memberStateAt) : "";
    const txt = u.memberState === "paused" ? "Paused" + (when ? " since " + when : "") : "Left the company" + (when ? " " + when : "");
    const old = [...card.querySelectorAll(".pill.slate")].find((p)=> p.textContent.trim() === "Deactivated");
    if (old){ old.textContent = txt; old.dataset.memberstate = u.memberState; return; }
    card.appendChild(el(`<div class="mt"><span class="pill slate" data-memberstate="${esc(u.memberState)}">${esc(txt)}</span></div>`));
  }
  function actions(card, u){
    if (!mayAct(u)) return;
    const box = el(`<div class="row wrap mt" data-memberactions></div>`);
    const add = (action, label, cls)=>{ const b = el(`<button type="button" class="btn sm ${cls || ""}" data-memberaction="${action}" data-online>${esc(label)}</button>`);
      b.addEventListener("click", withBusy(b, ()=> act(u, action))); box.appendChild(b); };
    if (u.memberState === "left"){
      box.appendChild(el(`<span class="hint" data-leftnote>Coming back needs a new invite code (Invite person).</span>`));
    } else {
      if (u.memberState === "paused" || u.active === false) add("resume", "Resume");
      else add("pause", "Pause");
      add("remove", "Remove", "danger");
    }
    card.appendChild(box);
  }

  const appTeam = window.renderTeam;
  window.renderTeam = function renderTeam(){
    const w = appTeam();
    const owner = can.manage() && SRS.session && SRS.session.cid;
    w.querySelectorAll("[data-userid]").forEach((card)=>{
      const u = S.users.find((x)=> x.id === card.dataset.userid); if (!u) return;
      statePill(card, u);
      if (owner) actions(card, u);
    });
    if (owner) loadMain();
    return w;
  };

  /* The Team form's "Active" box is hidden in this build: Pause / Resume / Remove on the card do it (the rules refuse an
     `active` change from the app). The box stays in the form, unchanged, so the form never writes `active`. */
  const appUserForm = window.userForm;
  window.userForm = function userForm(u){
    const r = appUserForm(u);
    if (u){
      const boxes = [...document.querySelectorAll('#overlays form input[name="active"]')];
      const cb = boxes[boxes.length - 1], lab = cb && cb.closest("label");
      if (lab && !lab.dataset.srsactivehidden){
        lab.dataset.srsactivehidden = "1"; lab.hidden = true; lab.style.display = "none";
        lab.after(el(`<div class="hint mt" data-activehint>To stop or restore this person's access, use Pause, Resume or Remove on their team card.</div>`));
      }
    }
    return r;
  };

  SRS.memberState = {goneText, wipe, wipeOnce, wipeDone, watch, checkList, STATES, _endHere:endHere, _stopWatch:stopWatch, _activeFreshNow:activeFreshNow};
})();
