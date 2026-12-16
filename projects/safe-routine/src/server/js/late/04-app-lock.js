/* ------------------------- APP LOCK (step A3, owner decision 14; server build only) -------------------------
   Required for everyone; nobody can turn it off. Locks when the app opens, after 5 minutes without use, and when the
   person leaves the app (the page becomes hidden). Unlock:
   - always with a 6-digit passcode. Only a salted hash is kept, made with a slow key function (PBKDF2-SHA-256,
     PBKDF2_ITER rounds, WebCrypto), in IndexedDB "sr_lock", one record per person and company on this device;
   - with Face ID / fingerprint when the device has a platform authenticator and the person turned it on (WebAuthn,
     user verification required, no attestation). If it fails or is cancelled, the passcode is always there.
   - 5 wrong passcodes in a row = sign out (email + password needed again). The record goes; unsent work on this phone
     is NOT deleted: it is kept under this person's key and sent only if the same person signs in again (owner answer 5).
   - First-time setup only right after a sign-in on this page (password). A sign-in kept from an earlier visit with no
     lock record here (e.g. the record was cleared) must sign in again first.
   Honest limits (ROADMAP): the lock protects the screen on this phone. It does not encrypt the data on the phone; the
   real protection is the server rules and the sign-out. A 6-digit code has only a million values: someone who copies
   the browser's files can try them all, the slow hash only makes that slower. The fingerprint check runs on this
   device only (there is no server check of it). */
(function(){
  "use strict";
  const IDLE_MS = 5 * 60 * 1000, MAX_FAILS = 5, PBKDF2_ITER = 600000, PIN = /^\d{6}$/;
  const DBN = "sr_lock", ST = "locks";
  const te = new TextEncoder();
  const b64 = (u8)=> btoa(String.fromCharCode(...new Uint8Array(u8)));
  const unb64 = (s)=> Uint8Array.from(atob(String(s || "")), (c)=> c.charCodeAt(0));
  const rand = (n)=> crypto.getRandomValues(new Uint8Array(n));
  const sameBytes = (a, b)=>{ if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };
  /* Test-only hooks exist only in the emu build (src/server/js/emu/); a staging / prod page never reads them. */
  const hooks = ()=> (SRS.cfg && SRS.cfg.target === "emu" && SRS.testHooks) || null;
  const idleMs = ()=>{ const h = hooks(); return h && h.idleMs > 0 ? h.idleMs : IDLE_MS; };

  /* ---- IndexedDB ---- */
  let dbP = null;
  function idbOpen(){
    if (!dbP) dbP = new Promise((res, rej)=>{
      const r = indexedDB.open(DBN, 1);
      r.onupgradeneeded = ()=>{ if (!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST); };
      r.onsuccess = ()=> res(r.result);
      r.onerror = ()=>{ dbP = null; rej(r.error); };
      r.onblocked = ()=>{ dbP = null; rej(new Error("lock store blocked")); };
    });
    return dbP;
  }
  async function idb(mode, fn){
    const d = await idbOpen();
    return new Promise((res, rej)=>{
      const t = d.transaction(ST, mode), st = t.objectStore(ST);
      let out; const q = fn(st); if (q) q.onsuccess = ()=>{ out = q.result; };
      t.oncomplete = ()=> res(out); t.onerror = ()=> rej(t.error); t.onabort = ()=> rej(t.error);
    });
  }
  const keyOf = (uid, cid)=> uid + "|" + cid;
  const getRec = (k)=> idb("readonly", (st)=> st.get(k));
  const putRec = (k, v)=> idb("readwrite", (st)=>{ st.put(v, k); });
  const delRec = (k)=> idb("readwrite", (st)=>{ st.delete(k); });

  /* ---- passcode hash ---- */
  async function hashPin(pin, salt, iter){
    const key = await crypto.subtle.importKey("raw", te.encode(pin), "PBKDF2", false, ["deriveBits"]);
    return new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2", hash:"SHA-256", salt, iterations:iter}, key, 256));
  }
  /* Codes too easy to guess (all the same digit, or straight up / down). */
  const weakPin = (p)=> /^(\d)\1{5}$/.test(p) || "0123456789".includes(p) || "9876543210".includes(p);

  /* ---- WebAuthn (platform authenticator, user verification required) ---- */
  async function bioAvailable(){
    try{ return !!(window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); }
    catch(e){ return false; }
  }
  async function bioCreate(cur){
    const uidHash = new Uint8Array(await crypto.subtle.digest("SHA-256", te.encode(cur.uid + "|" + cur.cid)));
    const c = await navigator.credentials.create({publicKey:{
      challenge:rand(32), rp:{name:"SafeRoutine"},
      user:{id:uidHash, name:cur.email || "SafeRoutine user", displayName:cur.email || "SafeRoutine user"},
      pubKeyCredParams:[{type:"public-key", alg:-7}, {type:"public-key", alg:-257}],
      authenticatorSelection:{authenticatorAttachment:"platform", userVerification:"required", residentKey:"discouraged", requireResidentKey:false},
      attestation:"none", timeout:60000}});
    if (!c || !c.rawId) throw new Error("no credential");
    return {id:b64(c.rawId)};
  }
  /* true only for the stored credential with user presence + user verification (flags UP 0x01 and UV 0x04). */
  async function bioCheck(rec){
    const id = unb64(rec.cred.id);
    const a = await navigator.credentials.get({publicKey:{challenge:rand(32), allowCredentials:[{type:"public-key", id, transports:["internal"]}],
      userVerification:"required", timeout:60000}});
    if (!a || !sameBytes(new Uint8Array(a.rawId), id)) return false;
    const ad = new Uint8Array(a.response.authenticatorData);
    return ad.length > 32 && (ad[32] & 0x05) === 0x05;
  }

  /* ---- the lock screen (one overlay over everything; the rest of the page is inert while it shows) ---- */
  let cur = null;           /* {uid, cid, email}: the person and company of this page */
  let locked = false, inerted = [], mo = null, lastUse = Date.now(), timer = null, watching = false;
  function cover(key, title, body){
    let o = document.getElementById("srlock");
    if (!o){
      o = el(`<div id="srlock" role="dialog" aria-modal="true" aria-labelledby="srLockH" style="position:fixed;inset:0;z-index:2147483000;background:var(--bg,#fff);overflow:auto;display:flex;align-items:center;justify-content:center;padding:16px"></div>`);
      document.body.appendChild(o);
    }
    o.innerHTML = `<div class="card setupcard" style="max-width:420px;width:100%"><div class="row">${brandMark(40)}<div><h2 id="srLockH">${esc(title)}</h2></div></div>${body}</div>`;
    o.dataset.lock = key;
    SRS.lockState = key;
    if (SRS.bootState !== "ready") SRS.bootState = key; /* during the boot the lock is the boot's state */
    /* Everything else on the page can't be used or read by a screen reader; new nodes (toasts, dialogs) too. */
    for (const n of document.body.children) if (n !== o && !n.inert){ n.inert = true; inerted.push(n); }
    if (!mo){ mo = new MutationObserver((ms)=>{ for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n !== o && n.parentNode === document.body && !n.inert){ n.inert = true; inerted.push(n); } }); mo.observe(document.body, {childList:true}); }
    if (document.activeElement && document.activeElement !== document.body && !o.contains(document.activeElement)) try{ document.activeElement.blur(); }catch(e){ /* ignore */ }
    return o;
  }
  function uncover(){
    const o = document.getElementById("srlock"); if (o) o.remove();
    if (mo){ mo.disconnect(); mo = null; }
    inerted.forEach((n)=>{ n.inert = false; }); inerted = [];
    locked = false; SRS.lockState = "open"; lastUse = Date.now();
  }
  const say = (root, text, bad)=>{ const m = root.querySelector("[data-msg]"); m.textContent = text || ""; m.className = text ? "callout mt " + (bad ? "bad" : "ok") : ""; m.hidden = !text; };
  const pinField = (id, label, auto)=> `<div class="field"><label for="${id}">${esc(label)}</label><input id="${id}" name="${id}" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="${auto}" spellcheck="false"></div>`;

  /* First time: choose a passcode (twice), then Face ID / fingerprint if the device has it. Resolves when done. */
  function setup(){
    return new Promise((resolve)=>{
      const o = cover("lockSetup", "Set up the app lock", `<div class="hint mt">Choose a 6-digit passcode. You need it to open SafeRoutine on this device, after 5 minutes without use and each time you come back to the app.</div>
        <form class="stack mt" data-locksetup novalidate>${pinField("srPin1", "Passcode (6 digits)", "new-password")}${pinField("srPin2", "Passcode again", "new-password")}
        <div data-msg role="alert" hidden></div><div class="mf"><button class="btn primary">Save passcode</button></div></form>`);
      const f = o.querySelector("form");
      f.addEventListener("submit", async (ev)=>{
        ev.preventDefault();
        const a = f.srPin1.value, b = f.srPin2.value;
        if (!PIN.test(a)){ say(f, "The passcode is exactly 6 digits.", true); return; }
        if (weakPin(a)){ say(f, "This passcode is too easy to guess. Choose another one.", true); return; }
        if (a !== b){ say(f, "The two passcodes are not the same.", true); return; }
        f.querySelector("button").disabled = true; say(f, "Saving…", false);
        try{
          const salt = rand(16), hash = await hashPin(a, salt, PBKDF2_ITER);
          await putRec(keyOf(cur.uid, cur.cid), {v:1, uid:cur.uid, cid:cur.cid, salt:b64(salt), iter:PBKDF2_ITER, hash:b64(hash), cred:null, fails:0, setAt:new Date().toISOString()});
        }catch(e){ console.error("lock save", e); f.querySelector("button").disabled = false; say(f, "Couldn't save the passcode on this device. Try again.", true); return; }
        if (!(await bioAvailable())){ resolve(); return; }
        const o2 = cover("lockBio", "Face ID / fingerprint", `<div class="hint mt">This device can open SafeRoutine with Face ID or a fingerprint. Your passcode always works too.</div>
          <div class="stack mt"><div data-msg role="alert" hidden></div><div class="mf"><button type="button" class="btn" data-skip>Not now</button><button type="button" class="btn primary" data-bio>Turn on</button></div></div>`);
        const box = o2.querySelector(".stack");
        o2.querySelector("[data-skip]").addEventListener("click", ()=> resolve());
        o2.querySelector("[data-bio]").addEventListener("click", async ()=>{
          try{
            const cred = await bioCreate(cur);
            const k = keyOf(cur.uid, cur.cid), rec = await getRec(k);
            if (rec){ rec.cred = cred; await putRec(k, rec); }
            resolve();
          }catch(e){ console.error("bio setup", e); say(box, "Couldn't turn it on. You can still use your passcode — press Not now, or try again.", true); }
        });
      });
      setTimeout(()=>{ try{ f.srPin1.focus(); }catch(e){ /* ignore */ } }, 30);
    });
  }

  /* The unlock screen. Resolves true when unlocked. 5 wrong passcodes: sign out (never resolves; the page reloads). */
  function unlock(rec){
    return new Promise((resolve)=>{
      locked = true;
      const o = cover("locked", "SafeRoutine is locked", `<div class="hint mt">Signed in as <b>${esc(cur.email || "")}</b>. Enter your passcode to open the app.</div>
        <form class="stack mt" data-lockform novalidate>${pinField("srPin", "Passcode", "off")}
        <div data-msg role="alert" hidden></div>
        <div class="mf">${rec.cred ? `<button type="button" class="btn" data-bio>Use Face ID / fingerprint</button>` : ""}<button class="btn primary">Unlock</button></div>
        <button type="button" class="btn ghost block" data-signout>Forgot the passcode? Sign out</button></form>`);
      const f = o.querySelector("form");
      const k = keyOf(cur.uid, cur.cid);
      const ok = async ()=>{ try{ const r = await getRec(k); if (r && r.fails){ r.fails = 0; await putRec(k, r); } }catch(e){ console.error("lock reset", e); } uncover(); resolve(true); };
      f.addEventListener("submit", async (ev)=>{
        ev.preventDefault();
        const pin = f.srPin.value;
        if (!PIN.test(pin)){ say(f, "Enter your 6-digit passcode.", true); return; }
        const btns = f.querySelectorAll("button"); btns.forEach((b)=>{ b.disabled = true; });
        let r;
        try{ r = await getRec(k); }catch(e){ console.error("lock read", e); }
        if (!r){ SRS.signOutNow("Sign in again to set up the app lock on this device."); return; }
        const good = sameBytes(await hashPin(pin, unb64(r.salt), r.iter), unb64(r.hash));
        if (good){ await ok(); return; }
        r.fails = (r.fails || 0) + 1;
        try{ await putRec(k, r); }catch(e){ console.error("lock count", e); }
        if (r.fails >= MAX_FAILS){
          say(f, "5 wrong passcodes. Signing out…", true);
          SRS.signOutNow("Signed out after 5 wrong passcodes. Sign in with your email and password. Work not sent yet is kept on this device for you.");
          return;
        }
        const left = MAX_FAILS - r.fails;
        f.srPin.value = ""; btns.forEach((b)=>{ b.disabled = false; });
        say(f, `Wrong passcode. ${left} ${left === 1 ? "try" : "tries"} left before you are signed out.`, true);
        try{ f.srPin.focus(); }catch(e){ /* ignore */ }
      });
      const bb = o.querySelector("[data-bio]");
      if (bb) bb.addEventListener("click", async ()=>{
        bb.disabled = true;
        let good = false;
        try{ good = await bioCheck(rec); }catch(e){ console.warn("bio unlock", e && e.name); }
        bb.disabled = false;
        if (good){ await ok(); return; }
        say(f, "Face ID / fingerprint didn't work. Use your passcode.", true);
        try{ f.srPin.focus(); }catch(e){ /* ignore */ }
      });
      o.querySelector("[data-signout]").addEventListener("click", ()=> SRS.signOutNow());
      setTimeout(()=>{ try{ f.srPin.focus(); }catch(e){ /* ignore */ } }, 30);
    });
  }

  /* Boot gate: setup (after a sign-in on this page) or unlock. true = go on; false = stopped (signing out). */
  async function gate(o){
    cur = {uid:o.uid, cid:o.cid, email:o.email || ""};
    let rec = null;
    try{ rec = await getRec(keyOf(cur.uid, cur.cid)); }
    catch(e){ console.error("lock store", e); SRS.ui.card("lockBroken", "Can't open the app lock", `<div class="callout bad mt" role="alert">${icon("alert","sm")}<div>This browser does not let SafeRoutine keep its lock on this device (private mode or storage turned off). Use a normal browser window.</div></div>`); return false; }
    if (!rec){
      if (!o.fresh){ await SRS.signOutNow("Sign in again to set up the app lock on this device."); return false; }
      await setup();
    } else {
      await unlock(rec);
    }
    uncover();
    return true;
  }
  /* Lock now (idle, leaving the app). Nothing to do while already locked or before the boot. */
  async function lockNow(why){
    if (locked || !cur || SRS.bootState !== "ready") return;
    locked = true;
    let rec = null;
    try{ rec = await getRec(keyOf(cur.uid, cur.cid)); }catch(e){ console.error("lock store", e); }
    if (!rec){ await SRS.signOutNow("Sign in again to set up the app lock on this device."); return; }
    SRS.lastLockWhy = why;
    await unlock(rec);
  }
  /* After the boot: 5 minutes without use, or leaving the app (page hidden), locks. */
  function watch(){
    if (watching) return; watching = true;
    lastUse = Date.now();
    const used = ()=>{ if (!locked) lastUse = Date.now(); };
    ["pointerdown", "keydown", "wheel", "touchstart", "scroll", "mousemove"].forEach((t)=> document.addEventListener(t, used, {capture:true, passive:true}));
    document.addEventListener("visibilitychange", ()=>{ if (document.visibilityState === "hidden") lockNow("hidden"); });
    const tick = ()=>{ if (!locked && Date.now() - lastUse >= idleMs()) lockNow("idle"); };
    timer = setInterval(tick, Math.max(250, Math.min(10000, Math.floor(idleMs() / 4))));
  }
  /* Sign-out: this person's lock record here goes (the next sign-in sets a new passcode). Drafts are not touched. */
  async function forgetCurrent(){ if (cur) await delRec(keyOf(cur.uid, cur.cid)); }

  SRS.lock = {gate, watch, lockNow, forgetCurrent, isLocked:()=> locked, IDLE_MS, MAX_FAILS, PBKDF2_ITER, _hashPin:hashPin, _weakPin:weakPin};
})();
