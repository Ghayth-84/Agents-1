/* ------------------------- SERVER BOOT (step A2) -------------------------
   Only in the server build. This script runs after every app script except 13-preview-seed.js, whose last line calls
   boot(); so the boot() below replaces the app's boot (01-core-data/02-data-layer.js) for the server build only.
   The server boot NEVER shows example data: no MemDB, no seedPreview, no first-start setup screen. Every stop is a
   full-screen message (with Reload where it can help):
     wait for sign-in -> "Not signed in" (the login screen comes in step A3; tests sign in by script, then boot goes on)
     -> read userCompanies/{uid} -> exactly one active company (else a message)
     -> open it, window.claude.use("db") = the adapter -> loadAll()
     -> a failed load (or the team list could not be read) -> "Can't reach the server" + Reload
     -> the signed-in person is the user (setUser(uid)); not found or turned off -> a message, never someone else.
   After the boot, a sign-out or another sign-in reloads the page (no data of one person stays for the next). */
// @overrides: boot, seedPreview
(function(){
  "use strict";
  const MSG = {
    connecting: ["Connecting", "Opening SafeRoutine…", false, false],
    signedOut: ["Not signed in", "Sign in to open SafeRoutine.", false, false],
    noCompany: ["No company for this account", "This account is not a member of any active company. Ask the company owner to add you.", false, true],
    manyCompanies: ["More than one company", "This account belongs to more than one company. Choosing a company is not built yet — ask for help.", false, true],
    offline: ["Can't reach the server", "SafeRoutine couldn't load your company's data. Check the connection, then reload.", true, true],
    notMember: ["Your account is not active", "Your account is turned off in this company, or was not found. Ask the company owner.", true, true],
    broken: ["Can't start", "SafeRoutine couldn't start. Reload the page to try again.", true, true],
  };
  /* One full-screen card (the app's #setup layout). key = a MSG key. */
  function screen(key){
    const [title, text, reload, bad] = MSG[key];
    const old = document.querySelector("#setup[data-srsboot]"); if (old) old.remove();
    const wrap = el(`<div id="setup" data-srsboot="${esc(key)}" role="dialog" aria-modal="true" aria-labelledby="srsH"><div class="card setupcard">
      <div class="row">${brandMark(40)}<div><h2 id="srsH">${esc(title)}</h2></div></div>
      <div class="callout ${bad ? "bad" : "warn"} mt" role="${bad ? "alert" : "status"}">${icon("alert","sm")}<div>${esc(text)}</div></div>
      ${reload ? `<div class="mf"><button type="button" class="btn primary" data-reload>Reload</button></div>` : ""}</div></div>`);
    document.body.appendChild(wrap);
    const rb = wrap.querySelector("[data-reload]"); if (rb) rb.addEventListener("click", ()=> location.reload());
    SRS.bootState = key;
    return wrap;
  }
  function clearScreen(){ const old = document.querySelector("#setup[data-srsboot]"); if (old) old.remove(); }

  /* The first signed-in user (waits while signed out). After the boot: any change of user reloads the page. */
  function signedInUser(){
    return new Promise((resolve)=>{
      let booted = null;
      SRS.auth().onAuthStateChanged((u)=>{
        if (booted){ if (!u || u.uid !== booted) location.reload(); return; }
        if (!u){ screen("signedOut"); return; }
        booted = u.uid; resolve(u);
      }, (e)=>{ console.error("sign-in state", e); screen("broken"); });
    });
  }

  /* The load failed: true when the reason is this person's own membership (his member doc is missing or turned off;
     he may always read his own member doc, server/rules/10-company.rules), false for anything else (no answer ...). */
  async function whyNotLoaded(sess){
    try{
      const s = await sess.fs.doc("companies/" + sess.cid + "/members/" + sess.uid).get({source:"server"});
      return !s.exists || (s.data() || {}).active !== true;
    }catch(e){ console.error("member check", e); return false; }
  }

  async function serverBoot(){
    renderBanner();
    screen("connecting");
    const user = await signedInUser();
    screen("connecting");
    /* Which company: userCompanies/{uid} (only this person can read it, server/rules/10-company.rules). */
    let uc;
    try{ const s = await SRS.authDb().doc("userCompanies/" + user.uid).get(); uc = s.exists ? (s.data() || {}) : {}; }
    catch(e){ console.error("company list", e); screen("offline"); return; }
    const list = Object.entries((uc && typeof uc.companies === "object" && uc.companies) || {}).filter(([, v])=> v && v.active === true).map(([k])=> k);
    if (!list.length){ screen("noCompany"); return; }
    if (list.length > 1){ screen("manyCompanies"); return; }
    let sess;
    try{ sess = await SRS.openCompany(list[0]); SRS.makeDb(sess); SRS.session = sess; }
    catch(e){ console.error("open company", e); screen("offline"); return; }
    try{ db = await window.claude.use("db"); }catch(e){ console.error(e); screen("broken"); return; }
    assets = null; /* use("assets") is refused until A5w-files (10-assets.js) */
    mode = "live";
    const ok = await loadAll();
    if (!ok || (S.loadErrors || []).includes("users")){ screen(await whyNotLoaded(sess) ? "notMember" : "offline"); return; }
    axBootDone(); /* access log: the queue starts once the data has loaded and the mode is final (as in the app's boot) */
    const me = S.users.find((u)=> u.id === user.uid);
    if (!me || me.active === false || !setUser(user.uid, true)){ screen("notMember"); return; }
    clearScreen();
    SRS.bootState = "ready";
  }

  /* Replaces the app's boot() (the call at the end of 13-preview-seed.js runs this one). */
  window.boot = async function boot(){
    /* Example data can never be used in this build. */
    window.seedPreview = async function(){ throw new Error("SafeRoutine server build: example data is never used"); };
    try{ await serverBoot(); }
    catch(e){ console.error("server boot", e); screen("broken"); }
  };
})();
