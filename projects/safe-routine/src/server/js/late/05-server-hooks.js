/* ------------------------- SERVER HOOKS (step A3, server build only) -------------------------
   The app has small hooks that do nothing in the default build (owner answer 1); the server build fills them here:
   - draftWs(): the drafts / pending safety entries key part = this company + the signed-in person, so unsent work on
     this phone stays with that person in that company and is sent only if the same person signs in again (owner
     answer 5). Nothing here ever deletes it.
   - axLineMine(x): the access log sends only the signed-in person's own queued lines (SR24); lines of an earlier
     person on this phone stay queued until that person signs in again.
   - addPersonButton(): Team → "Invite person" (an invite code, 03-auth-ui.js), never a person record without an
     account.
   - setUser(): only the signed-in person (no "viewing as"); the person pickers are taken off the page, and the side
     card / More sheet get "Signed in as … / Sign out" instead.
   - restoreUser() / pickPersonCard() / userOptions() (fix round 1): never a team list. A person whose account was turned
     off (or removed) sees "Your access was turned off" and Sign out; a person picker (the red tag page's) lists only the
     signed-in person; whoPickerExtra() adds Sign out to the red tag page's picker for a turned-off person.
   - the "Signed in as" block gets "Turn on Face ID / fingerprint" when allowed (04-app-lock.js bioOffer / bioTurnOn).
   - axDropEntry(): a "dropped" note for an access-log line with no writer (byId null) is written as the signed-in person
     (its id and byId), so the server can accept it; before, it waited on this phone for ever (fix round 1).
   - loginWarning(): the banner and Launch readiness describe the real sign-in.
   - renderSettings(): Settings → Company gets the owner's switch "Face ID / fingerprint for the app lock"
     (config/main.allowBiometric, default on; 04-app-lock.js).
   - SRS.otherWorkWarn(): after the boot, a plain warning when this phone keeps unsent work of another person of this
     company (owner decision d, Dec 16 2026). No names, no details.
   - rtKeepDraft(d) / rtDrafts(): a red tag or hazard report kept on this phone (localStorage sr_rtdraft_ / sr_hzdraft_)
     carries the company id (cid) of the session it was saved in, and the app lists ONLY the signed-in person's own
     drafts of THIS company (byId = him; cid = this company, or no cid: saved before the stamp AND its job is loaded in
     this company, review S2 Dec 19 2026: an unstamped draft could be from any company). So another person on a
     shared phone never sees or sends them (owner decision d, Dec 16 2026: they wait for that person; he gets only the
     plain warning above), a person paused / removed in company A does not see his A drafts while he works in company B,
     and his drafts wait (hidden) until he is active in their company again: resumed, or back with a new invite (owner
     decision f, Dec 19 2026; the wipe in 07-member-state.js never deletes them). A draft whose job is no longer his
     (08-kept-safety.js: the server refuses him the job) is left out too: it can't be sent the normal way, and Home
     offers "Send to the office" for it (owner decision h, Dec 19 2026).
   - SRS.otherWorkWarn(): shown at most once per app start (review S3, Dec 19 2026); "tell the office" is the main action
     (a removed person's kept work may wait on a shared phone for a long time). */
// @overrides: draftWs, axLineMine, addPersonButton, setUser, drawSide, openMoreSheet, restoreUser, pickPersonCard, userOptions, axDropEntry, loginWarning, renderSettings, whoPickerExtra, rtKeepDraft, rtDrafts
(function(){
  "use strict";
  window.draftWs = function draftWs(){
    const s = SRS.session;
    return s && s.cid && s.uid ? "c:" + s.cid + ":" + s.uid : "c:-";
  };
  const appKeepDraft = window.rtKeepDraft, appRtDrafts = window.rtDrafts;
  window.rtKeepDraft = function rtKeepDraft(d){
    const s = SRS.session;
    if (d && typeof d === "object" && s && s.cid) d.cid = s.cid;
    return appKeepDraft(d);
  };
  /* Mine here: written by the signed-in person, in this company (or before the stamp). No session: nothing. */
  const draftHere = (d)=>{ const s = SRS.session; return !!s && !!s.uid && !!d && d.byId === s.uid
    && (d.cid == null ? (typeof d.jobId === "string" && !!jobById(d.jobId)) : d.cid === s.cid); };
  const goneJob = (d)=> !!(SRS.keptSafety && SRS.keptSafety.gone(d));
  window.rtDrafts = function rtDrafts(pred, any, prefix){
    return appRtDrafts((d)=> draftHere(d) && !goneJob(d) && pred(d), any, prefix);
  };
  /* 08-kept-safety.js: this person's drafts of this company, gone jobs included (prefix: RT_DRAFT or HZ_DRAFT). */
  SRS.myDraftsHere = (prefix)=> appRtDrafts((d)=> draftHere(d), false, prefix);
  window.axLineMine = function axLineMine(x){
    const s = SRS.session;
    return !!(s && x && x.rec && typeof x.rec.byId === "string" && x.rec.byId === s.uid);
  };
  window.addPersonButton = function addPersonButton(){
    return {label:"Invite person", open:()=> SRS.authUi.inviteForm()};
  };
  const appSetUser = window.setUser;
  window.setUser = function setUser(userId, silent){
    const uid = SRS.auth && SRS.auth().currentUser ? SRS.auth().currentUser.uid : null;
    if (!uid || userId !== uid || !SRS.session || SRS.session.uid !== uid) return false;
    return appSetUser(userId, silent);
  };
  /* "Signed in as … / Sign out" (in place of the person picker). */
  function signedInBlock(){
    const u = SRS.auth().currentUser;
    const b = el(`<div data-signedin class="stack tight"><div class="hint">Signed in as <b>${esc(u && u.email || "")}</b></div><button type="button" class="btn sm" data-signoutbtn>Sign out</button></div>`);
    b.querySelector("[data-signoutbtn]").addEventListener("click", async ()=>{
      if (typeof draftsUnsaved === "function" && draftsUnsaved() && !confirm("Some typing is not stored on this phone yet. Sign out anyway?")) return;
      SRS.signOutNow();
    });
    /* "Turn on Face ID" (lead decision, fix round 2): only when the company allows it, the device has it and this person
       has no Face ID key here yet. The passcode is asked first (04-app-lock.js). */
    SRS.lock.bioOffer().then((ok)=>{
      if (!ok || !b.isConnected || b.querySelector("[data-bioonbtn]")) return;
      const x = el(`<button type="button" class="btn sm" data-bioonbtn>Turn on Face ID / fingerprint</button>`);
      x.addEventListener("click", ()=> SRS.lock.bioTurnOn());
      b.appendChild(x);
    }).catch((e)=> console.error("bio offer", e));
    return b;
  }
  const appDrawSide = window.drawSide;
  window.drawSide = function drawSide(){
    appDrawSide();
    const side = document.getElementById("side"); if (!side) return;
    const sel = side.querySelector("#roleSel"), lab = side.querySelector('label[for="roleSel"]');
    if (sel){ if (lab) lab.remove(); sel.replaceWith(signedInBlock()); }
  };
  const myUid = ()=> (SRS.session && SRS.auth && SRS.auth().currentUser && SRS.auth().currentUser.uid === SRS.session.uid) ? SRS.session.uid : null;
  window.restoreUser = function restoreUser(pickMsg){
    const uid = myUid(), u = uid && !pickMsg ? pickableUsers().find((x)=> x.id === uid) : null;
    if (u && setUser(u.id, true)) return;
    S.ui.pickMsg = "";
    draftFlushAll(); S.userId = null; S.role = "technician"; render();
  };
  window.pickPersonCard = function pickPersonCard(){
    const c = el(`<div class="card" data-accessoff><div class="card-h"><h3>Your access was turned off</h3></div>
      <div class="callout bad" style="margin-bottom:12px" role="alert">${icon("alert","sm")}<div>Your account is turned off in this company, or was removed. Ask the company owner. Work not sent yet stays on this phone for you.</div></div>
      <div class="mf"><button type="button" class="btn primary" data-signoutbtn>Sign out</button></div></div>`);
    c.querySelector("[data-signoutbtn]").addEventListener("click", ()=> SRS.signOutNow());
    return c;
  };
  window.userOptions = function userOptions(compact){
    const uid = myUid(), u = uid ? pickableUsers().find((x)=> x.id === uid) : null;
    if (!u) return `<option value="">Your access was turned off — sign out</option>`;
    return `<option value="${esc(u.id)}" ${S.userId === u.id ? "selected" : ""}>${esc(userLabel(u, compact))}</option>`
      + (S.userId === u.id ? "" : `<option value="" selected disabled>Choose yourself…</option>`);
  };
  const appDropEntry = window.axDropEntry;
  window.axDropEntry = function axDropEntry(e, why){
    const uid = myUid();
    if (uid && e && e.rec && typeof e.rec === "object" && e.rec.kind !== "dropped" && typeof e.rec.byId !== "string")
      return appDropEntry(Object.assign({}, e, {rec:Object.assign({}, e.rec, {byId:uid})}), why);
    return appDropEntry(e, why);
  };
  window.loginWarning = function loginWarning(){
    return {long:"Each person signs in with their own email and password; the server rules decide what each role may read and write (still being tested).",
      short:"Real sign-in; server rules still being tested.",
      launch:"Built in the server version: sign-in with email and password (invite only, verified email), app lock on each phone, and server rules per company and role. The server rules are still being tested and must be checked before launch."};
  };
  const appSettings = window.renderSettings;
  window.renderSettings = function renderSettings(){
    const w = appSettings();
    if (S.ui.settingsTab !== "company" && S.ui.settingsTab) return w;
    const box = w.querySelector("#b"); if (!box) return w;
    const on = S.config.allowBiometric !== false, mine = can.manage();
    const c = el(`<div class="card mt row between" style="max-width:640px" data-biocard><div><b>Face ID / fingerprint for the app lock</b><div class="hint">When on, people may open the app lock with Face ID or a fingerprint between passcodes. The passcode is still needed once a day. Note: the phone accepts any face or finger saved on it, and its own PIN.</div>${mine ? "" : `<div class="hint">${esc(SETTINGS_ROLE_MSG)}</div>`}</div>${mine ? `<button type="button" class="btn ${on ? "go" : ""} sm" data-biotoggle>${on ? "On" : "Off"}</button>` : `<span class="pill nodot">${on ? "On" : "Off"}</span>`}</div>`);
    const tb = c.querySelector("[data-biotoggle]");
    if (tb) tb.addEventListener("click", withBusy(tb, async ()=>{
      if (!roleGate(can.manage(), SETTINGS_ROLE_MSG)) return;
      const next = !(S.config.allowBiometric !== false);
      if (!(await writeConfig({allowBiometric:next}))) return;
      S.config.allowBiometric = next;
      toast(`Face ID / fingerprint ${next ? "turned on" : "turned off"} for the app lock.`); render();
    }));
    const first = box.firstElementChild;
    if (first && first.nextSibling) box.insertBefore(c, first.nextSibling); else box.appendChild(c);
    return w;
  };
  /* Owner decision d: unsent SAFETY work of ANOTHER person of this company on this phone (lead decision, fix round 2:
     safety work only; ordinary typing drafts don't count): waiting safety timeline entries in the phone store under
     "c:<cid>:<their uid>" (key part PEND_USER), and red tags / hazard reports kept on the phone by a team member. */
  SRS.otherWork = async function otherWork(){
    const s = SRS.session; if (!s || !s.cid || !s.uid) return false;
    const company = "live|" + encodeURIComponent("c:" + s.cid + ":"), mine = "live|" + encodeURIComponent("c:" + s.cid + ":" + s.uid) + "|";
    const pend = (k)=> k.slice(company.length).split("|")[1] === encodeURIComponent(PEND_USER);
    try{ const api = await idb(); const ks = await api.keys("drafts", company); if (ks.some((k)=> !k.startsWith(mine) && pend(k))) return true; }
    catch(e){ console.error("other work check", e); }
    const team = new Set((S.users || []).map((u)=> u.id));
    /* The app's own list (every person's drafts, not only mine): another person's draft of THIS company (its cid, or a
       team member's draft saved before the stamp). */
    const other = (d)=> d && d.mode === "live" && typeof d.byId === "string" && d.byId !== s.uid && (d.cid != null ? d.cid === s.cid : team.has(d.byId));
    try{ if (appRtDrafts(other, true).length || appRtDrafts(other, false, HZ_DRAFT).length) return true; }catch(e){ console.error("other work check", e); }
    return false;
  };
  let otherWarned = false;
  SRS.otherWorkWarn = async function otherWorkWarn(){
    if (otherWarned) return false;
    if (!(await SRS.otherWork()) || otherWarned) return false;
    otherWarned = true;
    const b = el(`<div data-otherwork>${modalHead("Unsent work on this phone")}<div class="callout warn" role="alert">${icon("alert","sm")}<div><b>Tell the office:</b> this phone has unsent safety work of another person. Only that person can send it, by signing in on this phone.</div></div>
      <div class="mf"><button type="button" class="btn primary" data-close>OK</button></div></div>`);
    showModal(b);
    return true;
  };
  /* The red tag page's "Choose who you are" box: a turned-off person gets Sign out there too (fix round 2). */
  window.whoPickerExtra = function whoPickerExtra(box){
    const uid = myUid(), u = uid ? pickableUsers().find((x)=> x.id === uid) : null;
    const old = box.querySelector("[data-whosignout]");
    if (u){ if (old) old.remove(); return; }
    if (old) return;
    const x = el(`<div class="mf" data-whosignout><span class="hint">Your access was turned off.</span><button type="button" class="btn sm" data-signoutbtn>Sign out</button></div>`);
    x.querySelector("[data-signoutbtn]").addEventListener("click", ()=> SRS.signOutNow());
    (box.querySelector(".field") || box).appendChild(x);
  };
  const appMore = window.openMoreSheet;
  window.openMoreSheet = function openMoreSheet(rest){
    const r = appMore(rest);
    const sel = document.getElementById("roleSel2");
    if (sel){ const f = sel.closest(".field") || sel; f.replaceWith(signedInBlock()); }
    return r;
  };
})();
