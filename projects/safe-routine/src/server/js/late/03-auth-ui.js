/* ------------------------- SIGN-IN SCREENS (step A3, server build only) -------------------------
   Email + password sign-in, "Forgot password", "Verify your email" (nothing loads until it is verified) and
   "I have an invite code" (redeemInvite, a callable function: it makes the account and the membership; the person
   then signs in here). Accounts come only from an owner's invite (A2-A5-PLAN "A3"), so there is no "create account".
   - A new password (invite) needs at least 10 characters (owner answer 13). Existing passwords are not checked here:
     the server's password policy decides those (see the report: the reset page is Firebase's own).
   - "Forgot password" always shows the same answer, so the screen never tells whether an account exists.
   - Error messages never show the server's own text; they say what to do. */
(function(){
  "use strict";
  const MIN_PW = 10, MAX_PW = 128;
  const authCode = (e)=> String((e && e.code) || "").replace(/^(auth|functions)\//, "");
  const NET = "Can't reach the server. Check the connection and try again.";
  function signInMsg(e){
    const c = authCode(e);
    if (["invalid-credential", "invalid-login-credentials", "wrong-password", "user-not-found", "invalid-email"].includes(c)) return "Email or password is wrong.";
    if (c === "too-many-requests") return "Too many tries. Wait a few minutes, or reset your password.";
    if (c === "user-disabled") return "This account is turned off. Ask the company owner.";
    if (c === "network-request-failed") return NET;
    return "Couldn't sign in. Try again.";
  }
  /* Owner decision Dec 19 2026 (exact text): a join with the same code is still running, or the server is busy with it. */
  const BUSY = "This invite is busy right now. Wait about 2 minutes, then try again with the same code.";
  /* The answer of redeemInvite (codes as the callable function sends them). failed-precondition is also the answer for a
     live lock: the server marks that one with details.reason "busy" (server/functions/lib/invites.js). unavailable: a
     race kept the lock (or an HTTP 503 from the server): the invite may be half used, so never "was not used". */
  function redeemMsg(e){
    const c = authCode(e);
    if (c === "not-found") return "This invite code is not valid. Check it, or ask the owner for a new one.";
    if (c === "failed-precondition"){
      const r = e && e.details && e.details.reason;
      /* Paused in that company (setMemberState, Dec 19 2026): the owner resumes him; an invite code does not. */
      if (r === "paused") return "Your access to this company is paused. Ask the owner to resume it; an invite code is not needed.";
      return r === "busy" ? BUSY : "This invite was already used or has expired. Ask the owner for a new one.";
    }
    if (c === "permission-denied") return "This invite is for another email address. Use the email the owner invited.";
    if (c === "already-exists") return "An account with this email already exists. Sign in first, then use the code.";
    if (c === "invalid-argument") return "The server did not accept the form. Check each field.";
    if (c === "resource-exhausted") return "Too many tries. Wait a while, then try again.";
    if (c === "deadline-exceeded") return "No answer from the server. The invite may have been used: try signing in with this email and password first.";
    if (c === "unavailable") return BUSY;
    if (c === "network-request-failed") return NET + " Your invite was not used.";
    /* "internal" is also what the functions SDK gives for a lost connection, so the invite may or may not be used. */
    return "Something went wrong (the server or the connection). Try signing in with this email and password first; if that does not work, try the code again later.";
  }
  const say = (root, text, bad)=>{ const m = root.querySelector("[data-msg]"); m.textContent = text || ""; m.className = text ? "callout mt " + (bad ? "bad" : "ok") : ""; m.hidden = !text; };
  const busy = (form, on)=> form.querySelectorAll("button, input").forEach((x)=>{ x.disabled = on; });
  const MSGBOX = `<div data-msg role="alert" hidden></div>`;

  /* A sign-in made by THIS page (its sign-in form, or its redeem-then-sign-in): the promise of that call, and the uid it
     signed in. Only such a sign-in is "fresh" (sets a new lock passcode); a sign-in made in another tab of this browser
     reaches this page too (fix round 2 W3), but it is not fresh here. */
  let ownCall = null, ownUid = null;
  function ownSignIn(email, password){
    const p = SRS.auth().signInWithEmailAndPassword(email, password).then((c)=>{ ownUid = c && c.user ? c.user.uid : null; return c; });
    ownCall = p.catch(()=> null);
    return p;
  }
  /* The sign-in screen. Resolves {user, fresh} once someone is signed in: fresh = by this page; otherwise the sign-in
     came from another tab (or a script). */
  function signIn(){
    return new Promise((resolve)=>{
      let done = false;
      const finish = async (u)=>{
        if (done || !u) return; done = true;
        if (ownCall) await ownCall; /* this page's own call may end just after the change of user */
        resolve({user:u, fresh:!!ownUid && ownUid === u.uid});
      };
      const wait = ()=> SRS.nextAuth().then((u)=>{ if (u) finish(u); else if (!done) wait(); });
      wait();
      let note = ""; try{ note = sessionStorage.getItem("sr_signin_note") || ""; sessionStorage.removeItem("sr_signin_note"); }catch(e){ /* private mode */ }
      showSignIn(note);
    });
  }
  function showSignIn(note, email){
    const w = SRS.ui.card("signedOut", "Sign in", `<div class="hint mt">Not signed in. Sign in with the email and password of your SafeRoutine account.</div>
      ${note ? `<div class="callout warn mt" role="status" data-note>${icon("alert","sm")}<div>${esc(note)}</div></div>` : ""}
      <form data-srsauth="signin" class="stack mt" novalidate>
        <div class="field"><label for="srEmail">Email</label><input id="srEmail" name="email" type="email" autocomplete="username" required value="${esc(email || "")}"></div>
        <div class="field"><label for="srPw">Password</label><input id="srPw" name="password" type="password" autocomplete="current-password" required></div>
        ${MSGBOX}
        <div class="mf"><button type="button" class="btn ghost" data-forgot>Forgot password?</button><button class="btn primary">Sign in</button></div>
        <button type="button" class="btn block" data-invite>I have an invite code</button>
      </form>`);
    const f = w.querySelector("form");
    f.addEventListener("submit", async (ev)=>{
      ev.preventDefault();
      const em = f.email.value.trim(), pw = f.password.value;
      if (!em || !pw){ say(f, "Enter your email and password.", true); return; }
      busy(f, true); say(f, "");
      try{ await ownSignIn(em, pw); }
      catch(e){ console.error("sign in", e); busy(f, false); say(f, signInMsg(e), true); }
    });
    w.querySelector("[data-forgot]").addEventListener("click", ()=> showForgot(f.email.value.trim()));
    w.querySelector("[data-invite]").addEventListener("click", ()=> showRedeem(f.email.value.trim()));
  }

  function showForgot(email){
    const w = SRS.ui.card("forgotPassword", "Reset your password", `<div class="hint mt">We send a link to reset your password to your email.</div>
      <form data-srsauth="forgot" class="stack mt" novalidate>
        <div class="field"><label for="srFEmail">Email</label><input id="srFEmail" name="email" type="email" autocomplete="username" value="${esc(email || "")}"></div>
        ${MSGBOX}
        <div class="mf"><button type="button" class="btn" data-back>Back</button><button class="btn primary">Send reset link</button></div>
      </form>`);
    const f = w.querySelector("form");
    f.addEventListener("submit", async (ev)=>{
      ev.preventDefault();
      const em = f.email.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)){ say(f, "Enter a valid email address.", true); return; }
      busy(f, true); say(f, "");
      try{ await SRS.auth().sendPasswordResetEmail(em); say(f, "If an account exists for this email, a reset link is on its way. Check your email.", false); }
      catch(e){
        const c = authCode(e);
        if (c === "user-not-found") say(f, "If an account exists for this email, a reset link is on its way. Check your email.", false);
        else if (c === "network-request-failed") say(f, NET, true);
        else if (c === "too-many-requests") say(f, "Too many tries. Wait a few minutes.", true);
        else { console.error("reset", e); say(f, "Couldn't send the link. Try again.", true); }
      }
      busy(f, false);
    });
    w.querySelector("[data-back]").addEventListener("click", ()=> showSignIn("", f.email.value.trim()));
  }

  function showRedeem(email){
    const w = SRS.ui.card("redeemInvite", "Join with an invite code", `<div class="hint mt">Your company owner gives you the code. It works once, for 7 days, with the email it was made for.</div>
      <form data-srsauth="redeem" class="stack mt" novalidate>
        <div class="field"><label for="srCode">Invite code</label><input id="srCode" name="code" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="64"></div>
        <div class="field"><label for="srREmail">Email</label><input id="srREmail" name="email" type="email" autocomplete="username" value="${esc(email || "")}"></div>
        <div class="field"><label for="srName">Full name</label><input id="srName" name="name" autocomplete="name" maxlength="100"></div>
        <div class="field"><label for="srRPw">New password</label><input id="srRPw" name="password" type="password" autocomplete="new-password" maxlength="${MAX_PW}"><div class="hint">At least ${MIN_PW} characters.</div></div>
        <div class="field"><label for="srRPw2">New password again</label><input id="srRPw2" name="password2" type="password" autocomplete="new-password" maxlength="${MAX_PW}"></div>
        ${MSGBOX}
        <div class="mf"><button type="button" class="btn" data-back>Back</button><button class="btn primary">Join</button></div>
      </form>`);
    const f = w.querySelector("form");
    f.addEventListener("submit", async (ev)=>{
      ev.preventDefault();
      const code = f.code.value.replace(/\s+/g, ""), em = f.email.value.trim(), name = f.name.value.trim(), pw = f.password.value;
      if (!/^[A-Za-z0-9-]{4,64}$/.test(code)){ say(f, "Enter the invite code as the owner sent it.", true); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)){ say(f, "Enter a valid email address.", true); return; }
      if (!name){ say(f, "Enter your full name.", true); return; }
      if (pw.length < MIN_PW){ say(f, `The password needs at least ${MIN_PW} characters.`, true); return; }
      if (pw.length > MAX_PW){ say(f, `The password can have at most ${MAX_PW} characters.`, true); return; }
      if (pw !== f.password2.value){ say(f, "The two passwords are not the same.", true); return; }
      busy(f, true); say(f, "");
      try{ await SRS.callable("redeemInvite", {code, email:em, name, password:pw}); }
      catch(e){ console.error("redeem invite", e); busy(f, false); say(f, redeemMsg(e), true); return; }
      SRS.justRedeemed = true; /* the verify screen sends the first email by itself */
      try{ await ownSignIn(em, pw); }
      catch(e){ console.error("sign in after invite", e); showSignIn("Your account is ready. Sign in with your email and new password.", em); }
    });
    w.querySelector("[data-back]").addEventListener("click", ()=> showSignIn("", f.email.value.trim()));
  }

  /* "I have an invite code" for a person who is SIGNED IN (verified email) and in no active company (owner decision
     Dec 16 2026: an existing account joins with the same account). Shown on the "No company for this account" stop
     screen. redeemInvite {code, name?} on the sign-in app (its token is sent; no email, no password): the server checks
     that the account's email is the invite's email. Resolves once the person has joined (the boot then reads
     userCompanies again). Joining a SECOND company from inside the app needs a company picker (not built).
     stop (optional, Pause / Remove): {title, text} shown on the stop screen in place of "No company for this account"
     (e.g. "Your access to X was ended by the owner."); the invite code button stays (a removed person comes back with a
     new code). */
  function joinSignedInMsg(e){
    const c = authCode(e);
    if (c === "permission-denied") return "This invite is for another email, or verify your email first.";
    if (c === "already-exists") return "This account is already in that company. Ask the company owner.";
    if (c === "deadline-exceeded" || !["not-found", "failed-precondition", "invalid-argument", "resource-exhausted", "unavailable", "network-request-failed"].includes(c))
      return "Something went wrong (the server or the connection). Try the code again in a few minutes.";
    return redeemMsg(e);
  }
  async function joinedAnyway(){
    try{
      const u = SRS.auth().currentUser; if (!u) return false;
      const s = await SRS.authDb().doc("userCompanies/" + u.uid).get();
      const uc = s.exists ? (s.data() || {}) : {};
      return Object.values((uc && typeof uc.companies === "object" && uc.companies) || {}).some((v)=> v && v.active === true);
    }catch(e){ console.error("company list after a failed join", e); return false; }
  }
  function joinSignedIn(stop){
    return new Promise((resolve)=>{
      const showStop = ()=>{
        const w = SRS.ui.screen("noCompany");
        if (stop && stop.text){
          const h = w.querySelector("#srsH"); if (h && stop.title) h.textContent = stop.title;
          const t = w.querySelector(".callout > div"); if (t) t.textContent = stop.text;
          w.dataset.memberstate = "1";
        }
        const mf = w.querySelector(".mf") || w.querySelector(".card");
        const b = el(`<button type="button" class="btn primary" data-invite>I have an invite code</button>`);
        b.addEventListener("click", showForm);
        mf.appendChild(b);
      };
      const showForm = ()=>{
        const u = SRS.auth().currentUser;
        const w = SRS.ui.card("redeemSignedIn", "Join with an invite code", `<div class="hint mt">Signed in as <b>${esc(u && u.email || "")}</b>. The code must be for this email.</div>
          <form data-srsauth="redeemSignedIn" class="stack mt" novalidate>
            <div class="field"><label for="srSCode">Invite code</label><input id="srSCode" name="code" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="64"></div>
            <div class="field"><label for="srSName">Full name (optional)</label><input id="srSName" name="name" autocomplete="name" maxlength="100"><div class="hint">Leave it empty to use the name on your account.</div></div>
            ${MSGBOX}
            <div class="mf"><button type="button" class="btn" data-back>Back</button><button class="btn primary">Join</button></div>
          </form>`);
        const f = w.querySelector("form");
        f.addEventListener("submit", async (ev)=>{
          ev.preventDefault();
          const code = f.code.value.replace(/\s+/g, ""), name = f.name.value.trim();
          if (!/^[A-Za-z0-9-]{4,64}$/.test(code)){ say(f, "Enter the invite code as the owner sent it.", true); return; }
          busy(f, true); say(f, "");
          try{ await SRS.callable("redeemInvite", name ? {code, name} : {code}); }
          catch(e){
            console.error("redeem invite (signed in)", e);
            /* The join may have worked on the server while the answer was lost (the page waits 20 s, the server up to
               60 s): a retry would then say "already used". So read userCompanies once (as 01-boot.js does); an active
               company there = joined. A failing read just shows the message. */
            if (await joinedAnyway()){ resolve(); return; }
            busy(f, false); say(f, joinSignedInMsg(e), true); return;
          }
          resolve();
        });
        w.querySelector("[data-back]").addEventListener("click", showStop);
      };
      showStop();
    });
  }

  /* "Verify your email": resolves once the email is verified (the token is refreshed, so the rules see it). */
  function verifyEmail(user){
    return new Promise((resolve)=>{
      const w = SRS.ui.card("verifyEmail", "Verify your email", `<div class="hint mt">We send a link to <b>${esc(user.email || "your email")}</b>. Open it, then press Continue. SafeRoutine opens only after the email is verified.</div>
        <div class="stack mt">${MSGBOX}
        <div class="mf"><button type="button" class="btn" data-signout>Sign out</button><button type="button" class="btn" data-resend>Send the email again</button><button type="button" class="btn primary" data-continue>Continue</button></div></div>`);
      const box = w.querySelector(".stack");
      const send = async ()=>{
        const b = w.querySelector("[data-resend]"); b.disabled = true;
        try{ await user.sendEmailVerification(); say(box, "Email sent. Check your inbox (and the spam folder).", false); setTimeout(()=>{ b.disabled = false; }, 30000); }
        catch(e){ console.error("verify email", e); b.disabled = false;
          const c = authCode(e); say(box, c === "too-many-requests" ? "Too many emails. Wait a few minutes." : c === "network-request-failed" ? NET : "Couldn't send the email. Try again.", true); }
      };
      w.querySelector("[data-resend]").addEventListener("click", send);
      w.querySelector("[data-signout]").addEventListener("click", ()=> SRS.signOutNow());
      w.querySelector("[data-continue]").addEventListener("click", async ()=>{
        const b = w.querySelector("[data-continue]"); b.disabled = true;
        try{
          await user.reload();
          if (SRS.auth().currentUser && SRS.auth().currentUser.emailVerified){ await SRS.auth().currentUser.getIdToken(true); resolve(SRS.auth().currentUser); return; }
          say(box, "Not verified yet. Open the link in the email first.", true);
        }catch(e){ console.error("verify check", e); say(box, authCode(e) === "network-request-failed" ? NET : "Couldn't check. Try again.", true); }
        b.disabled = false;
      });
      if (SRS.justRedeemed){ SRS.justRedeemed = false; send(); }
    });
  }

  /* "Invite person" (Team, owner): createInvite makes a one-use code (7 days, bound to the email, role set here; never
     "owner" (owner decision c, Dec 16 2026) and never "solo" (Solo companies are made by the operator tool, ROADMAP
     Dec 16 2026); the callable refuses both). */
  const NO_INVITE_ROLES = ["owner", "solo"];
  function createMsg(e){
    const c = authCode(e);
    if (c === "permission-denied") return "Only an owner can invite people.";
    if (c === "already-exists") return "This person is already in the company, or has an open invite.";
    /* Paused (setMemberState, Dec 19 2026): no new code; the owner resumes the person on the Team screen. */
    if (c === "failed-precondition" && e && e.details && e.details.reason === "paused") return "This person is paused. Use Resume on their team card instead of a new invite.";
    if (c === "invalid-argument") return "The server did not accept the form. Check each field.";
    if (c === "not-found" || c === "unimplemented") return "Inviting is not available yet on this server.";
    if (c === "resource-exhausted") return "Too many invites. Wait a while, then try again.";
    if (c === "unavailable" || c === "network-request-failed") return NET;
    if (c === "deadline-exceeded") return "No answer from the server. An invite may have been made: check the team list before trying again.";
    return "The server had a problem. Try again later.";
  }
  function inviteForm(){
    const b = el(`<form data-srsauth="invite" novalidate>${modalHead("Invite person", "The person joins with the code. It works once, for 7 days, with this email only.")}
      <div class="stack">
        <div class="field"><label for="srIName">Full name</label><input id="srIName" name="name" maxlength="100"></div>
        <div class="field"><label for="srIEmail">Email</label><input id="srIEmail" name="email" type="email"></div>
        <div class="field"><label for="srIRole">Role</label><select id="srIRole" name="role">${Object.entries(ROLE_LABELS).filter(([k])=> !NO_INVITE_ROLES.includes(k)).map(([k, v])=> `<option value="${esc(k)}" ${k === "technician" ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></div>
        ${MSGBOX}<div data-code hidden></div>
      </div>
      <div class="mf"><button type="button" class="btn" data-close>Close</button><button class="btn primary" data-make>Make invite code</button></div></form>`);
    b.addEventListener("submit", async (ev)=>{
      ev.preventDefault();
      if (!can.manage()){ say(b, "Only an owner can invite people.", true); return; }
      const name = b.name.value.trim(), email = b.email.value.trim(), role = b.role.value;
      if (!name){ say(b, "Enter the person's full name.", true); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){ say(b, "Enter a valid email address.", true); return; }
      /* An invite never gives the owner or solo role (the callable refuses them too). */
      if (!ROLE_LABELS[role] || NO_INVITE_ROLES.includes(role)){ say(b, "Choose a role.", true); return; }
      const mk = b.querySelector("[data-make]"); mk.disabled = true; say(b, "");
      let r;
      try{ r = await SRS.callable("createInvite", {cid:SRS.session.cid, email, name, role}, {company:true}); }
      catch(e){ console.error("create invite", e); mk.disabled = false; say(b, createMsg(e), true); return; }
      const code = r && typeof r.code === "string" ? r.code : "";
      if (!code){ mk.disabled = false; say(b, "The server did not send a code. Try again.", true); return; }
      const exp = r.expiresAt ? fmtDateOnly(r.expiresAt) : "";
      const box = b.querySelector("[data-code]");
      box.innerHTML = `<div class="callout ok">${icon("check","sm")}<div>Invite code for ${esc(email)}: <b data-invitecode style="font-family:monospace;font-size:1.2em">${esc(code)}</b>${exp ? `<div class="hint">Works once, until ${esc(exp)}.</div>` : ""}<div class="hint">Send it to the person yourself. It is not shown again.</div></div></div>`;
      box.hidden = false; mk.hidden = true;
    });
    showModal(b);
    return b;
  }

  SRS.authUi = {signIn, verifyEmail, joinSignedIn, inviteForm, redeemMsg, signInMsg, MIN_PW};
})();
