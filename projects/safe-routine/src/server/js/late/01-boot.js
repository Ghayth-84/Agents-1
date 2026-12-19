/* ------------------------- SERVER BOOT (steps A2, A3) -------------------------
   Only in the server build. This script runs after every app script except 13-preview-seed.js, whose last line calls
   boot(); so the boot() below replaces the app's boot (01-core-data/02-data-layer.js) for the server build only.
   The server boot NEVER shows example data: no MemDB, no seedPreview, no first-start setup screen. Order:
     signed out -> the sign-in screen (03-auth-ui.js: sign in, forgot password, redeem an invite)
     -> email not verified -> the "verify your email" screen; nothing loads until it is verified
     -> read userCompanies/{uid} -> exactly one active company (else a stop screen; the picker comes later; with no
        company the stop screen offers "I have an invite code" for this signed-in account, then reads it again)
     -> the app lock (04-app-lock.js): first-time passcode setup after a sign-in on this page, else unlock
     -> open the company, window.claude.use("db") = the adapter -> loadAll()
     -> a failed load (or the team list could not be read) -> "Can't reach the server" + Reload
     -> the signed-in person is the user (setUser(uid)); not found or turned off -> a message, never someone else
     -> the lock watches for 5 minutes idle; leaving the app is watched from the lock on (also during the load)
     -> a warning when this phone keeps unsent work of another person of this company.
   Pause / Remove (07-member-state.js, Dec 19 2026): a company whose userCompanies entry says the person was paused or
   removed (state "paused" / "left", written by setMemberState) gets the app's own data of this person deleted from this
   phone (SRS.memberState.wipe); with no active company left, the stop screen says why and still offers "I have an invite
   code" (a removed person comes back with a new code). The same when the company's load finds his member doc paused /
   removed. While the app is open, a listener on his member doc does the same (07-member-state.js watch).
   After the first signed-in user is known, a sign-out or another sign-in reloads the page (no data of one person stays
   for the next). SRS.ui.screen() is the one full-screen card all server screens use. */
// @overrides: boot, seedPreview
(function(){
  "use strict";
  const MSG = {
    connecting: ["Connecting", "Opening SafeRoutine…", false, false],
    noCompany: ["No company for this account", "This account is not a member of any active company. Ask the company owner to add you.", false, true],
    manyCompanies: ["More than one company", "This account belongs to more than one company. Choosing a company is not built yet — ask for help.", false, true],
    offline: ["Can't reach the server", "SafeRoutine couldn't load your company's data. Check the connection, then reload.", true, true],
    notMember: ["Your account is not active", "Your account is turned off in this company, or was not found. Ask the company owner.", true, true],
    broken: ["Can't start", "SafeRoutine couldn't start. Reload the page to try again.", true, true],
  };
  /* One full-screen card (the app's #setup layout). key: the state name (SRS.bootState); title; body: HTML (already
     escaped) placed under the title. Returns the card element. */
  function card(key, title, body){
    const old = document.querySelector("#setup[data-srsboot]"); if (old) old.remove();
    const wrap = el(`<div id="setup" data-srsboot="${esc(key)}" role="dialog" aria-modal="true" aria-labelledby="srsH"><div class="card setupcard">
      <div class="row">${brandMark(40)}<div><h2 id="srsH">${esc(title)}</h2></div></div>${body}</div></div>`);
    document.body.appendChild(wrap);
    SRS.bootState = key;
    return wrap;
  }
  /* A stop / wait message (a MSG key), with Reload where it can help. Every server stop has a Sign out button too. */
  function screen(key){
    const [title, text, reload, bad] = MSG[key];
    const signedIn = !!(SRS.auth && SRS.auth().currentUser) && key !== "connecting";
    const wrap = card(key, title, `<div class="callout ${bad ? "bad" : "warn"} mt" role="${bad ? "alert" : "status"}">${icon("alert","sm")}<div>${esc(text)}</div></div>
      ${reload || signedIn ? `<div class="mf">${signedIn ? `<button type="button" class="btn" data-signout>Sign out</button>` : ""}${reload ? `<button type="button" class="btn primary" data-reload>Reload</button>` : ""}</div>` : ""}`);
    const rb = wrap.querySelector("[data-reload]"); if (rb) rb.addEventListener("click", ()=> location.reload());
    const so = wrap.querySelector("[data-signout]"); if (so) so.addEventListener("click", ()=> SRS.signOutNow());
    return wrap;
  }
  function clearScreen(){ const old = document.querySelector("#setup[data-srsboot]"); if (old) old.remove(); }
  SRS.ui = {card, screen, clearScreen};

  /* Sign-in state: one listener. Before the boot has a user, each change goes to whoever waits (nextAuth); after it
     (SRS.bootUid set), any change of user reloads the page. */
  const waiters = [];
  let listening = false;
  function listen(){
    if (listening) return; listening = true;
    SRS.auth().onAuthStateChanged((u)=>{
      if (SRS.bootUid){ if (!u || u.uid !== SRS.bootUid) location.reload(); return; }
      waiters.splice(0).forEach((w)=> w(u));
    }, (e)=>{ console.error("sign-in state", e); screen("broken"); });
  }
  SRS.nextAuth = ()=> new Promise((res)=>{ waiters.push(res); listen(); });
  /* Sign out (a button, or the lock after 5 wrong passcodes). The page reloads on the change of user. Unsent work on
     this phone is never deleted here (owner answer 5): it is kept under this person's key. */
  SRS.signOutNow = async function(note){
    try{ if (note) sessionStorage.setItem("sr_signin_note", String(note)); }catch(e){ /* private mode */ }
    /* The lock record of this person here goes too: the next sign-in (with the password) sets a new passcode. */
    try{ if (SRS.lock) await SRS.lock.forgetCurrent(); }catch(e){ console.error("lock forget", e); }
    await SRS.signOut();
    if (!SRS.bootUid) location.reload();
  };

  /* The load failed: true when the reason is this person's own membership (his member doc is missing or turned off;
     he may always read his own member doc, server/rules/10-company.rules), false for anything else (no answer ...). */
  async function whyNotLoaded(sess){
    try{
      const s = await sess.fs.doc("companies/" + sess.cid + "/members/" + sess.uid).get({source:"server"});
      const d = s.exists ? (s.data() || {}) : null;
      if (d && d.active !== true && SRS.memberState.STATES.includes(d.memberState)) return d.memberState;
      return !s.exists || (d || {}).active !== true;
    }catch(e){ console.error("member check", e); return false; }
  }

  async function serverBoot(){
    renderBanner();
    screen("connecting");
    /* 1. Who is signed in. fresh = signed in by this page's own form (not a sign-in kept from an earlier visit, nor one
       made in another tab while this one showed the sign-in screen: otherTab). */
    let user = await SRS.nextAuth(), fresh = false, otherTab = false;
    if (!user){ const r = await SRS.authUi.signIn(); user = r.user; fresh = r.fresh; otherTab = !r.fresh; }
    SRS.bootUid = user.uid;
    SRS.freshSignIn = fresh;
    /* 2. Nothing loads until the email is verified (owner answer 4; the rules will check it too). */
    if (!user.emailVerified){ await SRS.authUi.verifyEmail(user); }
    screen("connecting");
    /* 3. Which company: userCompanies/{uid} (only this person can read it, server/rules/10-company.rules). */
    let list;
    for (;;){
      let uc;
      try{ const s = await SRS.authDb().doc("userCompanies/" + user.uid).get(); uc = s.exists ? (s.data() || {}) : {}; }
      catch(e){ console.error("company list", e); screen("offline"); return; }
      const all = Object.entries((uc && typeof uc.companies === "object" && uc.companies) || {});
      list = all.filter(([, v])=> v && v.active === true).map(([k])=> k);
      /* Paused / removed in a company: delete the app's own data of this person there (only on the server's word), ONCE
         per pause / remove (07-member-state.js wipeOnce); his unsent safety work is kept. While he has another active
         company, his per-person keys stay. */
      const gone = all.filter(([, v])=> v && v.active !== true && SRS.memberState.STATES.includes(v.state));
      for (const [gcid, v] of gone){ const f = await SRS.memberState.wipeOnce(gcid, user.uid, v, list.length > 0); if (f.length) console.error("wipe incomplete", gcid, f); }
      if (list.length) break;
      /* No company: the stop screen offers "I have an invite code" (signed in, 03-auth-ui.js); after a join, read again.
         Paused / removed: the newest such entry's text on that screen. */
      const last = gone.map(([, v])=> v).sort((a, b)=> String(b.at || "").localeCompare(String(a.at || "")))[0];
      await SRS.authUi.joinSignedIn(last ? {title:last.state === "paused" ? "Access paused" : "Access ended", text:SRS.memberState.goneText(last.state, last.name)} : null);
      screen("connecting");
    }
    if (list.length > 1){ screen("manyCompanies"); return; }
    const cid = list[0];
    /* 4. The app lock (owner decision 14), before any company data is read. */
    if (!(await SRS.lock.gate({uid:user.uid, cid, fresh, otherTab, email:user.email || ""}))) return;
    screen("connecting");
    /* 5. Open the company and load. */
    let sess;
    try{ sess = await SRS.openCompany(cid); SRS.makeDb(sess); SRS.session = sess; }
    catch(e){ console.error("open company", e); screen("offline"); return; }
    try{ db = await window.claude.use("db"); }catch(e){ console.error(e); screen("broken"); return; }
    assets = null; /* use("assets") is refused until A5w-files (10-assets.js) */
    mode = "live";
    const ok = await loadAll();
    if (!ok || (S.loadErrors || []).includes("users")){
      const why = await whyNotLoaded(sess);
      if (why === "paused" || why === "left"){ await SRS.memberState._endHere(why, S.config && S.config.companyName); return; }
      screen(why ? "notMember" : "offline"); return;
    }
    axBootDone(); /* access log: the queue starts once the data has loaded and the mode is final (as in the app's boot) */
    const me = S.users.find((u)=> u.id === user.uid);
    if (me && me.active === false && SRS.memberState.STATES.includes(me.memberState)){ await SRS.memberState._endHere(me.memberState, S.config && S.config.companyName, me.memberStateAt); return; }
    if (!me || me.active === false || !setUser(user.uid, true)){ screen("notMember"); return; }
    clearScreen();
    SRS.bootState = "ready";
    SRS.lock.watch(); /* the page hidden at this moment is covered at once (fix round 1 W4) */
    SRS.memberState.watch(); /* paused / removed while the app is open: wipe and sign out (07-member-state.js) */
    /* Owner decision d: unsent work of another person of this company on this phone: a plain warning (no names). */
    SRS.otherWorkWarn().catch((e)=> console.error("other work", e));
  }

  /* Replaces the app's boot() (the call at the end of 13-preview-seed.js runs this one). */
  window.boot = async function boot(){
    /* Example data can never be used in this build. */
    window.seedPreview = async function(){ throw new Error("SafeRoutine server build: example data is never used"); };
    try{ await serverBoot(); }
    catch(e){ console.error("server boot", e); screen("broken"); }
  };
})();
