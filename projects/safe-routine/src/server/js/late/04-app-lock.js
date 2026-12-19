/* ------------------------- APP LOCK (step A3, owner decision 14; server build only) -------------------------
   Required for everyone; nobody can turn it off. Locks when the app opens, after 5 minutes without real input (a tap, a
   key, the mouse wheel, a touch; a scroll alone or a mouse move does not count, fix round 1 C2) and when the person
   leaves the app (the page becomes hidden). Unlock:
   - with the 6-digit passcode. Only a salted hash is kept, made with a slow key function (PBKDF2-SHA-256, PBKDF2_ITER
     rounds, WebCrypto), in IndexedDB "sr_lock", one record per person and company on this device;
   - the passcode is REQUIRED for the first unlock of each local calendar day and when PIN_MAX_MS (8 hours) have passed
     since the last correct passcode (owner decision, Dec 16 2026: a platform authenticator accepts any face / finger
     enrolled on the phone, and the phone's own PIN, so it proves "can unlock this phone", not "this person"). lastPinAt is
     written in the same IndexedDB transaction that resets the wrong-passcode count. A Face ID unlock never changes it;
   - in between, Face ID / fingerprint when the device has a platform authenticator, the person turned it on and the
     company allows it (config/main.allowBiometric, default true when missing; false = no button, no new credential, and
     the stored credential id is deleted at the next lock). WebAuthn: user verification required, no attestation. The
     page checks the challenge, the type, the origin, the rp id hash and the UP + UV flags; the signature is NOT checked
     (no public key is kept; the check runs on this device only).
   - 5 wrong passcodes in a row = sign out (email + password needed again). The count goes up BEFORE the passcode is
     checked, in one readwrite transaction (several tabs can't lose a count), and the whole check runs under the Web Lock
     "sr_lock" where the browser has it. A record that already has 5 = sign out at once (also at the boot and at a lock).
     A Face ID unlock does not reset the count (only a correct passcode does). The record goes; unsent work on this phone
     is NOT deleted: it is kept under this person's key and sent only if the same person signs in again (owner answer 5).
   - Leaving the app (owner decision a, Dec 16 2026): the screen is covered AT ONCE (so the app switcher never shows data).
     Back within GRACE_MS (30 s): the cover goes with no passcode. Away longer: it stays locked. A reload or a new page load
     always locks. On a desktop a window blur does nothing (owner decision b).
   - Clock (fix round 2): time away and idle time are measured with performance.now AND the wall clock (the larger
     counts); if the wall clock went back or the two disagree, the app locks (fail closed). maxSeenAt (the latest time this
     device showed) is kept on the record: a clock set back below it, or any clock change this page saw, needs the
     passcode (never a sign-out). Coming back from the back-forward cache (pageshow) is handled like "visible".
   - "Turn on Face ID / fingerprint" again from the person's own "Signed in as" block (passcode first), when the company
     switch is on, the device has it and there is no key here.
   - First-time setup only right after a sign-in by THIS page's own form (password); a sign-in made in another tab is not
     fresh here (that tab sets the lock up; this one never signs out for it). A sign-in kept from an earlier visit with no
     lock record here (e.g. the record was cleared) must sign in again first. After a fresh password sign-in an old record
     (and its credential id) is deleted and a NEW passcode is set (the password is the stronger proof).
   Honest limits (ROADMAP): the lock protects the screen on this phone. It does not encrypt the data on the phone; the
   real protection is the server rules and the sign-out. A 6-digit code has only a million values: someone who copies
   the browser's files can try them all, the slow hash only makes that slower. The fingerprint check runs on this
   device only (there is no server check of it). */
(function(){
  "use strict";
  const IDLE_MS = 5 * 60 * 1000, MAX_FAILS = 5, PBKDF2_ITER = 600000, PIN = /^\d{6}$/, GRACE_MS = 30000, PIN_MAX_MS = 8 * 3600 * 1000;
  const DBN = "sr_lock", ST = "locks";
  const te = new TextEncoder();
  const b64 = (u8)=> btoa(String.fromCharCode(...new Uint8Array(u8)));
  const b64url = (u8)=> b64(u8).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const unb64 = (s)=> Uint8Array.from(atob(String(s || "")), (c)=> c.charCodeAt(0));
  const rand = (n)=> crypto.getRandomValues(new Uint8Array(n));
  const sameBytes = (a, b)=>{ if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };
  /* Test-only hooks exist only in the emu build (src/server/js/emu/); a staging / prod page never reads them. */
  const hooks = ()=> (SRS.cfg && SRS.cfg.target === "emu" && SRS.testHooks) || null;
  const idleMs = ()=>{ const h = hooks(); return h && h.idleMs > 0 ? h.idleMs : IDLE_MS; };
  const graceMs = ()=>{ const h = hooks(); return h && Number.isFinite(h.graceMs) && h.graceMs >= 0 ? h.graceMs : GRACE_MS; };
  const pinMaxMs = ()=>{ const h = hooks(); return h && h.pinMaxMs > 0 ? h.pinMaxMs : PIN_MAX_MS; };
  /* The clock for the passcode-per-day / 8-hour rule (a test can move it forward; idle and grace use the real clock). */
  const nowMs = ()=>{ const h = hooks(); return Date.now() + (h && Number.isFinite(h.clockOffsetMs) ? h.clockOffsetMs : 0); };
  /* Time passed on this page, measured two ways (fix round 2 C1): the wall clock (Date.now, which the person can set back)
     and performance.now (can't be set, but some phones pause it during sleep). The larger one counts. Fail closed: when
     the wall clock went back, or the two disagree by more than CLOCK_SLACK_MS, the time is "unknown" (Infinity) and the
     clock is marked as changed (then the passcode is needed, not Face ID). */
  const CLOCK_SLACK_MS = 5000;
  const stamp = ()=> ({w:Date.now(), p:performance.now()});
  let clockMoved = false;
  function since(st){
    const dw = Date.now() - st.w, dp = performance.now() - st.p;
    if (dw < -CLOCK_SLACK_MS || Math.abs(dw - dp) > CLOCK_SLACK_MS){
      /* A phone that slept with performance.now paused shows dw > dp: that only makes the time longer (no clock change). */
      if (!(dw > dp && dw >= 0)) clockMoved = true;
      return Infinity;
    }
    return Math.max(dw, dp);
  }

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
  /* Read and write one record in ONE readwrite transaction (no other tab can write between the two).
     fn(rec or null) -> the new record, null (delete) or undefined (no change). Resolves {before, after}. */
  async function idbUpdate(k, fn){
    const d = await idbOpen();
    return new Promise((res, rej)=>{
      const t = d.transaction(ST, "readwrite"), st = t.objectStore(ST);
      let out = {before:null, after:undefined}, err = null;
      const g = st.get(k);
      g.onsuccess = ()=>{
        const before = g.result === undefined ? null : g.result;
        let after;
        try{ after = fn(before); }catch(e){ err = e; try{ t.abort(); }catch(x){ /* ignore */ } return; }
        out = {before, after};
        if (after === null){ if (before !== null) st.delete(k); }
        else if (after !== undefined) st.put(after, k);
      };
      t.oncomplete = ()=> res(out); t.onerror = ()=> rej(err || t.error); t.onabort = ()=> rej(err || t.error || new Error("lock store aborted"));
    });
  }
  const keyOf = (uid, cid)=> uid + "|" + cid;
  const getRec = (k)=> idb("readonly", (st)=> st.get(k));
  const putRec = (k, v)=> idb("readwrite", (st)=>{ st.put(v, k); });
  const delRec = (k)=> idb("readwrite", (st)=>{ st.delete(k); });
  /* One passcode check at a time across the tabs of this browser (Web Locks), where the browser has it. */
  const withLock = (fn)=> (navigator.locks && navigator.locks.request) ? navigator.locks.request("sr_lock", fn) : fn();
  const failsOf = (r)=> (r && Number.isFinite(r.fails) && r.fails > 0 ? Math.floor(r.fails) : 0);
  /* A record the passcode can be checked against (a damaged one is never used: fix round 1 W6). */
  const recOk = (r)=> !!r && typeof r === "object" && typeof r.salt === "string" && typeof r.hash === "string"
    && Number.isInteger(r.iter) && r.iter >= 1000 && r.iter <= 10000000;

  /* ---- passcode hash ---- */
  async function hashPin(pin, salt, iter){
    const key = await crypto.subtle.importKey("raw", te.encode(pin), "PBKDF2", false, ["deriveBits"]);
    return new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2", hash:"SHA-256", salt, iterations:iter}, key, 256));
  }
  /* Codes too easy to guess: all the same digit, straight up / down, a repeated pair (121212) or triple (123123). */
  const weakPin = (p)=> /^(\d)\1{5}$/.test(p) || "0123456789".includes(p) || "9876543210".includes(p) || /^(\d\d)\1\1$/.test(p) || /^(\d{3})\1$/.test(p);
  /* Why the passcode is needed (not Face ID), or "" when Face ID may open: "day" = no correct passcode yet today (local
     day) or PIN_MAX_MS since the last one; "clock" = the phone's clock went back (a last passcode or a time already seen
     on this device lies in the future, or this page saw the clock change). Owner's lead: a clock change never signs out. */
  const CLOCK_MARGIN_MS = 60000;
  function pinWhy(rec){
    const last = rec && Number(rec.lastPinAt), seen = rec && Number(rec.maxSeenAt), t = nowMs();
    if (clockMoved) return "clock";
    if (!Number.isFinite(last) || last <= 0) return "day";
    if (last > t + CLOCK_MARGIN_MS || (Number.isFinite(seen) && seen > t + CLOCK_MARGIN_MS)) return "clock";
    if (new Date(last).toDateString() !== new Date(t).toDateString()) return "day";
    return t - last >= pinMaxMs() ? "day" : "";
  }
  const needPin = (rec)=> !!pinWhy(rec);
  const WHY_TEXT = {day:"Enter your passcode (needed once a day).", clock:"The time on this phone changed. Enter your passcode."};
  /* The latest time this device has shown (raised at each lock and unlock; set to now by a correct passcode). */
  const raiseSeen = (r)=> Object.assign({}, r, {maxSeenAt:Math.max(Number(r.maxSeenAt) || 0, nowMs())});
  async function markSeen(k){
    try{ await idbUpdate(k, (r)=> r && typeof r === "object" ? raiseSeen(r) : undefined); }catch(e){ console.error("lock seen", e); }
  }

  /* ---- WebAuthn (platform authenticator, user verification required) ---- */
  async function bioAvailable(){
    try{ return !!(window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); }
    catch(e){ return false; }
  }
  /* The company switch config/main.allowBiometric (default true). After the boot: the loaded settings. Before it: a
     quick read of config/main (any active member may read it), else the last value this device saw (rec.allowBio). */
  let bioFlag = null;
  async function bioAllowed(rec){
    if (SRS.bootState === "ready" && typeof S === "object" && S.config) return S.config.allowBiometric !== false;
    if (bioFlag === null && cur){
      try{
        const s = await Promise.race([SRS.authDb().doc("companies/" + cur.cid + "/config/main").get(),
          new Promise((res, rej)=> setTimeout(()=> rej(new Error("timeout")), 3000))]);
        bioFlag = !(s && s.exists && (s.data() || {}).allowBiometric === false);
      }catch(e){ console.warn("bio setting", e && (e.code || e.message)); }
    }
    if (bioFlag !== null) return bioFlag;
    return !(rec && rec.allowBio === false);
  }
  /* Keep the switch on the record; when it is off, the stored credential id goes (owner decision 2). */
  async function syncBioFlag(k, rec){
    if (!rec || typeof rec !== "object" || !rec.cred) return rec; /* nothing to show or delete: no read needed */
    const on = await bioAllowed(rec);
    if (rec.allowBio === on && (on || !rec.cred)) return rec;
    try{
      const u = await idbUpdate(k, (r)=> r && typeof r === "object" ? Object.assign({}, r, {allowBio:on}, on ? {} : {cred:null}) : undefined);
      return u.after || rec;
    }catch(e){ console.error("lock bio flag", e); return Object.assign({}, rec, {allowBio:on}, on ? {} : {cred:null}); }
  }
  function clientData(resp, type, challenge){
    try{
      const cd = JSON.parse(new TextDecoder().decode(resp.clientDataJSON));
      return cd.type === type && cd.challenge === b64url(challenge) && cd.origin === location.origin;
    }catch(e){ return false; }
  }
  /* No excludeCredentials: the only place a credential is made is the setup, and there the record never has one (a
     fresh sign-in deletes the old record first). Listing an old key would make the phone refuse the new one. */
  async function bioCreate(cur){
    const uidHash = new Uint8Array(await crypto.subtle.digest("SHA-256", te.encode(cur.uid + "|" + cur.cid)));
    const challenge = rand(32);
    const c = await navigator.credentials.create({publicKey:{
      challenge, rp:{name:"SafeRoutine"},
      user:{id:uidHash, name:cur.email || "SafeRoutine user", displayName:cur.email || "SafeRoutine user"},
      pubKeyCredParams:[{type:"public-key", alg:-7}, {type:"public-key", alg:-257}],
      authenticatorSelection:{authenticatorAttachment:"platform", userVerification:"required", residentKey:"discouraged", requireResidentKey:false},
      attestation:"none", timeout:60000}});
    if (!c || !c.rawId) throw new Error("no credential");
    if (!clientData(c.response, "webauthn.create", challenge)) throw new Error("credential: wrong client data");
    return {id:b64(c.rawId)};
  }
  /* true only for the stored credential, this challenge / origin / rp id, with user presence + user verification
     (flags UP 0x01 and UV 0x04). */
  async function bioCheck(rec){
    const id = unb64(rec.cred.id), challenge = rand(32);
    const a = await navigator.credentials.get({publicKey:{challenge, allowCredentials:[{type:"public-key", id, transports:["internal"]}],
      userVerification:"required", timeout:60000}});
    if (!a || !sameBytes(new Uint8Array(a.rawId), id)) return false;
    if (!clientData(a.response, "webauthn.get", challenge)) return false;
    const ad = new Uint8Array(a.response.authenticatorData);
    if (ad.length < 37) return false;
    const rpHash = new Uint8Array(await crypto.subtle.digest("SHA-256", te.encode(location.hostname)));
    if (!sameBytes(ad.slice(0, 32), rpHash)) return false;
    return (ad[32] & 0x05) === 0x05;
  }

  /* ---- the lock screen (one overlay over everything; the rest of the page is inert while it shows) ---- */
  let cur = null;           /* {uid, cid, email}: the person and company of this page */
  let locked = false, veiled = false, gated = false, inerted = [], mo = null, lastUse = stamp(), timer = null, watching = false;
  let hiddenAt = stamp(), stash = null, keysOn = false;
  const FOC = 'button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])';
  /* While the cover shows, the keyboard stays in it (fix round 1 W3): Tab moves inside the cover only; Escape and Ctrl+K
     never reach the app behind (they would close or ask to discard a form under the lock). */
  function onKey(e){
    const o = document.getElementById("srlock"); if (!o) return;
    if (e.key === "Tab"){
      e.preventDefault(); e.stopImmediatePropagation();
      const f = [...o.querySelectorAll(FOC)].filter((x)=> x.getClientRects().length);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      f[i < 0 ? (e.shiftKey ? f.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      return;
    }
    if (e.key === "Escape" || ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === "k")){
      e.stopImmediatePropagation();
      if (e.key !== "Escape") e.preventDefault();
    }
  }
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
    /* The boot's full-screen card (#setup) is taken off while the cover shows (the app's focus trap would treat it as the
       top layer); it comes back when the cover goes, if the boot has not moved on. */
    const bootCard = document.querySelector("#setup[data-srsboot]");
    if (bootCard){ stash = bootCard; bootCard.remove(); }
    if (!keysOn){ keysOn = true; window.addEventListener("keydown", onKey, true); }
    /* Everything else on the page can't be used or read by a screen reader; new nodes (toasts, dialogs) too. */
    for (const n of document.body.children) if (n !== o && !n.inert){ n.inert = true; inerted.push(n); }
    if (!mo){ mo = new MutationObserver((ms)=>{ for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n !== o && n.parentNode === document.body && !n.inert){ n.inert = true; inerted.push(n); } }); mo.observe(document.body, {childList:true}); }
    if (document.activeElement && document.activeElement !== document.body && !o.contains(document.activeElement)) try{ document.activeElement.blur(); }catch(e){ /* ignore */ }
    return o;
  }
  /* used: the person proved who they are (passcode / Face ID): the idle time starts again. A cover removed within the
     grace time is not "use" (the idle limit still counts from the last real input). */
  function uncover(used){
    const o = document.getElementById("srlock"); if (o) o.remove();
    if (mo){ mo.disconnect(); mo = null; }
    if (keysOn){ keysOn = false; window.removeEventListener("keydown", onKey, true); }
    inerted.forEach((n)=>{ n.inert = false; }); inerted = [];
    locked = false; veiled = false; SRS.lockState = "open";
    if (used) lastUse = stamp();
    const s = stash; stash = null;
    if (s && SRS.bootState !== "ready" && !document.querySelector("#setup[data-srsboot]")){
      document.body.appendChild(s); SRS.bootState = s.dataset.srsboot || "connecting";
    }
  }
  /* The cover for "left the app": no data, no form. */
  const veil = ()=>{ veiled = true; cover("veil", "SafeRoutine is locked", `<div class="hint mt">SafeRoutine is covered while you are away.</div>`); };
  const say = (root, text, bad)=>{ const m = root.querySelector("[data-msg]"); m.textContent = text || ""; m.className = text ? "callout mt " + (bad ? "bad" : "ok") : ""; m.hidden = !text; };
  const pinField = (id, label, auto)=> `<div class="field"><label for="${id}">${esc(label)}</label><input id="${id}" name="${id}" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="${auto}" spellcheck="false"></div>`;
  const OUT_MSG = "Signed out after 5 wrong passcodes. Sign in with your email and password. Work not sent yet is kept on this device for you.";
  const NOREC_MSG = "Sign in again to set up the app lock on this device.";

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
        let allow = true;
        try{
          const salt = rand(16), hash = await hashPin(a, salt, PBKDF2_ITER);
          allow = (await bioAvailable()) ? await bioAllowed(null) : true;
          await putRec(keyOf(cur.uid, cur.cid), {v:1, uid:cur.uid, cid:cur.cid, salt:b64(salt), iter:PBKDF2_ITER, hash:b64(hash), cred:null, fails:0,
            lastPinAt:nowMs(), maxSeenAt:nowMs(), allowBio:allow, setAt:new Date().toISOString()});
        }catch(e){ console.error("lock save", e); f.querySelector("button").disabled = false; say(f, "Couldn't save the passcode on this device. Try again.", true); return; }
        if (!allow || !(await bioAvailable())){ resolve(); return; }
        const o2 = cover("lockBio", "Face ID / fingerprint", `<div class="hint mt">This device can open SafeRoutine with Face ID or a fingerprint. Your passcode is still needed once a day.</div>
          <div class="stack mt"><div data-msg role="alert" hidden></div><div class="mf"><button type="button" class="btn" data-skip>Not now</button><button type="button" class="btn primary" data-bio>Turn on</button></div></div>`);
        const box = o2.querySelector(".stack");
        o2.querySelector("[data-skip]").addEventListener("click", ()=> resolve());
        o2.querySelector("[data-bio]").addEventListener("click", async ()=>{
          try{
            const cred = await bioCreate(cur);
            await idbUpdate(keyOf(cur.uid, cur.cid), (r)=> r && typeof r === "object" ? Object.assign({}, r, {cred}) : undefined);
            resolve();
          }catch(e){ console.error("bio setup", e); say(box, "Couldn't turn it on. You can still use your passcode — press Not now, or try again.", true); }
        });
      });
      setTimeout(()=>{ try{ f.srPin1.focus(); }catch(e){ /* ignore */ } }, 30);
    });
  }

  /* One passcode try (under the Web Lock): count first, then check. {ok} | {wrong, left} | {out} | {gone} | {damaged} */
  async function tryPin(k, pin){
    const u = await idbUpdate(k, (r)=>{
      if (!r) return undefined;
      if (typeof r !== "object") throw new Error("lock record damaged");
      if (failsOf(r) >= MAX_FAILS) return undefined;
      return Object.assign({}, r, {fails:failsOf(r) + 1});
    });
    if (!u.before) return {gone:true};
    if (!u.after) return {out:true};
    const r = u.after;
    if (!recOk(r)) return {damaged:true};
    let good;
    try{ good = sameBytes(await hashPin(pin, unb64(r.salt), r.iter), unb64(r.hash)); }
    catch(e){ console.error("lock check", e); return {damaged:true}; }
    if (good){
      const t = nowMs();
      const z = await idbUpdate(k, (x)=> x && typeof x === "object" ? Object.assign({}, x, {fails:0, lastPinAt:t, maxSeenAt:t}) : undefined);
      if (z.before) clockMoved = false; /* the passcode proves the person; the clock as it is now becomes the reference */
      return z.before ? {ok:true} : {gone:true};
    }
    return r.fails >= MAX_FAILS ? {out:true} : {wrong:true, left:MAX_FAILS - r.fails};
  }

  /* The unlock screen. Resolves true when unlocked. 5 wrong passcodes: sign out (never resolves; the page reloads). */
  async function unlock(rec){
    locked = true;
    const k = keyOf(cur.uid, cur.cid);
    rec = await syncBioFlag(k, rec);
    const why0 = pinWhy(rec), pinNeeded = !!why0;
    const bioOn = !!(rec && rec.cred && rec.allowBio !== false && !pinNeeded);
    return new Promise((resolve)=>{
      const o = cover("locked", "SafeRoutine is locked", `<div class="hint mt">Signed in as <b>${esc(cur.email || "")}</b>. Enter your passcode to open the app.</div>
        ${pinNeeded && rec && rec.cred ? `<div class="hint mt" data-pinwhy>${esc(WHY_TEXT[why0])}</div>` : ""}
        <form class="stack mt" data-lockform novalidate>${pinField("srPin", "Passcode", "off")}
        <div data-msg role="alert" hidden></div>
        <div class="mf">${bioOn ? `<button type="button" class="btn" data-bio>Use Face ID / fingerprint</button>` : ""}<button class="btn primary">Unlock</button></div>
        <button type="button" class="btn ghost block" data-signout>Forgot the passcode? Sign out</button></form>`);
      const f = o.querySelector("form");
      const btns = ()=> o.querySelectorAll("button");
      const busy = (on)=> btns().forEach((b)=>{ b.disabled = on; });
      const ok = ()=>{ uncover(true); resolve(true); };
      let running = false;
      f.addEventListener("submit", async (ev)=>{
        ev.preventDefault();
        if (running) return;
        const pin = f.srPin.value;
        if (!PIN.test(pin)){ say(f, "Enter your 6-digit passcode.", true); return; }
        running = true; busy(true);
        let res;
        try{ res = await withLock(()=> tryPin(k, pin)); }
        catch(e){ console.error("lock check", e); res = {damaged:true}; }
        if (res.ok){ running = false; ok(); return; }
        if (res.gone && otherTabLogin){ running = false; busy(false); say(f, "Set up the app lock in the other tab first, then reload this tab.", true); return; }
        if (res.gone){ SRS.signOutNow(NOREC_MSG); return; }
        if (res.out){ say(f, "5 wrong passcodes. Signing out…", true); SRS.signOutNow(OUT_MSG); return; }
        running = false; busy(false);
        if (res.damaged){
          say(f, "The app lock on this device is damaged. Sign out, then sign in with your email and password to set a new passcode.", true);
          try{ o.querySelector("[data-signout]").focus(); }catch(e){ /* ignore */ }
          return;
        }
        f.srPin.value = "";
        say(f, `Wrong passcode. ${res.left} ${res.left === 1 ? "try" : "tries"} left before you are signed out.`, true);
        try{ f.srPin.focus(); }catch(e){ /* ignore */ }
      });
      const bb = o.querySelector("[data-bio]");
      if (bb) bb.addEventListener("click", async ()=>{
        if (running) return;
        running = true; busy(true);
        let good = false, why = "Face ID / fingerprint didn't work. Use your passcode.";
        try{
          const r = await getRec(k);
          if (!recOk(r)) throw new Error("lock record damaged");
          if (failsOf(r) >= MAX_FAILS){ SRS.signOutNow(OUT_MSG); return; }
          /* Checked again now: the day may have changed or the company may have turned it off while the screen was up. */
          if (needPin(r)){ bb.remove(); why = WHY_TEXT[pinWhy(r)]; }
          else if (!r.cred || !(await bioAllowed(r))){ bb.remove(); why = "Use your passcode."; }
          else good = await bioCheck(r);
          if (good) await markSeen(k); /* before the buttons come back, so the screen never looks ready while it still waits */
        }catch(e){ console.warn("bio unlock", e && e.name); }
        if (good){ running = false; ok(); return; }  /* lastPinAt and the wrong-passcode count are not changed by Face ID */
        running = false; busy(false);
        say(f, why, true);
        try{ f.srPin.focus(); }catch(e){ /* ignore */ }
      });
      o.querySelector("[data-signout]").addEventListener("click", ()=> SRS.signOutNow());
      setTimeout(()=>{ try{ f.srPin.focus(); }catch(e){ /* ignore */ } }, 30);
    });
  }

  /* Leaving the app: cover at once (synchronous, fix round 1 W5). Back within the grace time: the cover goes. */
  function onHide(){
    if (!gated || !cur) return;
    hiddenAt = stamp();
    if (!locked && !veiled) veil();
  }
  function onShow(){
    if (!veiled || locked) return;
    const away = since(hiddenAt), idle = since(lastUse);
    if (away < graceMs() && idle < idleMs()) uncover(false);
    else lockNow("hidden");
  }
  function visChange(){ if (document.visibilityState === "hidden") onHide(); else onShow(); }
  let visOn = false;
  function watchHidden(){
    if (visOn) return; visOn = true;
    document.addEventListener("visibilitychange", visChange);
    window.addEventListener("pagehide", onHide);
    /* Back from the back-forward cache: there may be no "visible" event (fix round 2 W4). */
    window.addEventListener("pageshow", ()=>{ if (document.visibilityState !== "hidden") onShow(); });
  }

  /* Boot gate: setup (after a sign-in on this page) or unlock. true = go on; false = stopped (signing out). */
  let otherTabLogin = false;
  async function gate(o){
    cur = {uid:o.uid, cid:o.cid, email:o.email || ""};
    otherTabLogin = !!o.otherTab;
    const k = keyOf(cur.uid, cur.cid);
    let rec = null;
    try{
      rec = await getRec(k);
      /* A fresh password sign-in: a new passcode (the password is the stronger proof); the old record and its key id go. */
      if (rec !== undefined && rec !== null && o.fresh){ await delRec(k); rec = null; }
    }
    catch(e){ console.error("lock store", e); SRS.ui.card("lockBroken", "Can't open the app lock", `<div class="callout bad mt" role="alert">${icon("alert","sm")}<div>This browser does not let SafeRoutine keep its lock on this device (private mode or storage turned off). Use a normal browser window.</div></div>`); return false; }
    if (!rec){
      /* Signed in in another tab, which sets the lock up: never sign out here (that would sign out the other tab too). */
      if (o.otherTab){
        const w = SRS.ui.card("otherTab", "Signed in in another tab", `<div class="callout warn mt" role="status">${icon("alert","sm")}<div>You signed in in another tab. Set up the app lock there, then reload this tab.</div></div><div class="mf"><button type="button" class="btn primary" data-reload>Reload</button></div>`);
        w.querySelector("[data-reload]").addEventListener("click", ()=> location.reload());
        return false;
      }
      if (!o.fresh){ await SRS.signOutNow(NOREC_MSG); return false; }
      await setup();
    } else {
      if (typeof rec === "object" && failsOf(rec) >= MAX_FAILS){ await SRS.signOutNow(OUT_MSG); return false; }
      SRS.lastLockWhy = "open";
      await unlock(rec);
    }
    uncover(true);
    gated = true;
    watchHidden(); /* from here on, leaving the app covers it (also while the company loads: fix round 1 W4) */
    if (document.visibilityState === "hidden") onHide();
    return true;
  }
  /* Lock now (idle, leaving the app). Nothing to do while already locked or before the gate. The cover goes up first. */
  async function lockNow(why){
    if (locked || !cur || !gated) return;
    locked = true;
    if (!veiled) veil();
    veiled = false;
    let rec = null;
    try{ rec = await getRec(keyOf(cur.uid, cur.cid)); }catch(e){ console.error("lock store", e); }
    if (!rec){ await SRS.signOutNow(NOREC_MSG); return; }
    if (typeof rec === "object" && failsOf(rec) >= MAX_FAILS){ await SRS.signOutNow(OUT_MSG); return; }
    SRS.lastLockWhy = why;
    if (typeof rec === "object") await markSeen(keyOf(cur.uid, cur.cid)); /* max(): a clock set back never lowers it */
    await unlock(rec);
  }
  /* After the boot: 5 minutes without real input locks. If the page is already hidden when the boot ends, it is covered. */
  function watch(){
    if (watching) return; watching = true;
    lastUse = stamp();
    const used = (e)=>{ if (!locked && !veiled && e.isTrusted) lastUse = stamp(); };
    ["pointerdown", "keydown", "wheel", "touchstart"].forEach((t)=> document.addEventListener(t, used, {capture:true, passive:true}));
    const tick = ()=>{ if (!locked && since(lastUse) >= idleMs()) lockNow("idle"); };
    timer = setInterval(tick, Math.max(250, Math.min(10000, Math.floor(idleMs() / 4))));
    if (document.visibilityState === "hidden") onHide();
  }
  /* "Turn on Face ID / fingerprint" from the person's own "Signed in as" block (lead decision, fix round 2: after the owner
     turns the company switch back on). Offered only when the company allows it, the device has it and there is no key
     here yet. The passcode is checked first (it counts as a passcode try, like on the lock screen). */
  async function bioOffer(){
    if (!cur || !gated || locked || typeof S !== "object" || !S.config || S.config.allowBiometric === false) return false;
    if (!(await bioAvailable())) return false;
    try{ const r = await getRec(keyOf(cur.uid, cur.cid)); return recOk(r) && !r.cred; }catch(e){ return false; }
  }
  function bioTurnOn(){
    const k = keyOf(cur.uid, cur.cid);
    const b = el(`<form data-bioon novalidate>${modalHead("Turn on Face ID / fingerprint", "Enter your passcode first.")}
      <div class="stack">${pinField("srBioPin", "Passcode", "off")}<div data-msg role="alert" hidden></div></div>
      <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Continue</button></div></form>`);
    let running = false;
    const busy = (on)=> b.querySelectorAll("button").forEach((x)=>{ x.disabled = on; });
    b.addEventListener("submit", async (ev)=>{
      ev.preventDefault();
      if (running || locked) return;
      const pin = b.srBioPin.value;
      if (!PIN.test(pin)){ say(b, "Enter your 6-digit passcode.", true); return; }
      running = true; busy(true);
      let res;
      try{ res = await withLock(()=> tryPin(k, pin)); }catch(e){ console.error("lock check", e); res = {damaged:true}; }
      if (res.gone){ SRS.signOutNow(NOREC_MSG); return; }
      if (res.out){ say(b, "5 wrong passcodes. Signing out…", true); SRS.signOutNow(OUT_MSG); return; }
      if (!res.ok){
        running = false; busy(false); b.srBioPin.value = "";
        say(b, res.damaged ? "The app lock on this device is damaged. Sign out, then sign in again." : `Wrong passcode. ${res.left} ${res.left === 1 ? "try" : "tries"} left before you are signed out.`, true);
        return;
      }
      try{
        if (S.config.allowBiometric === false) throw new Error("turned off by the company");
        const cred = await bioCreate(cur);
        await idbUpdate(k, (r)=> r && typeof r === "object" ? Object.assign({}, r, {cred, allowBio:true}) : undefined);
      }catch(e){ console.error("bio on", e); running = false; busy(false); say(b, "Couldn't turn it on. Your passcode still works.", true); return; }
      closeOverlay(); toast("Face ID / fingerprint is on for the app lock."); render();
    });
    showModal(b);
    return b;
  }
  /* Sign-out: this person's lock record here goes (the next sign-in sets a new passcode). Drafts are not touched. */
  async function forgetCurrent(){ if (cur) await delRec(keyOf(cur.uid, cur.cid)); }
  /* Pause / Remove (07-member-state.js): the lock record of this person in that company goes (also before any gate). */
  async function forget(uid, cid){ await delRec(keyOf(uid, cid)); }

  SRS.lock = {gate, watch, lockNow, forgetCurrent, forget, bioOffer, bioTurnOn, isLocked:()=> locked, IDLE_MS, MAX_FAILS, PBKDF2_ITER, GRACE_MS, PIN_MAX_MS,
    _hashPin:hashPin, _weakPin:weakPin, _needPin:needPin};
})();
