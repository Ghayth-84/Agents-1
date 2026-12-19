/* ------------------------- SERVER ADAPTER (step A2) -------------------------
   Only in the server build (node build.js --server). Not part of index.html.
   01: Firebase start-up. SR_FIREBASE comes from src/server/config/<target>.json (build.js).
   - One app ("sr-auth") holds the sign-in. Each company gets its own named app ("sr-c-<cid>") for Firestore and
     Storage (A2-A5-PLAN "Adapter files"); the signed-in user is copied into it (updateCurrentUser) and is not
     kept on the phone a second time (persistence NONE on the company app).
   - Firestore: ignoreUndefinedProperties; memory cache only (no enablePersistence, A2-A4: a refused queued write is
     not lost silently, and one person's data is not kept for the next).
   - Emulators only when SR_FIREBASE.emu is set, and only for the emu target (target guard; build.js checks it too).
   - Callable functions (A3: redeemInvite, createInvite ...): region FN_REGION (Toronto, as server/functions); the sign-in
     app calls the ones that need no signed-in user (redeemInvite), the company app the others (SRS.callable).
   Everything the adapter adds lives under window.SRS, so no app global name is taken. */
var SRS = window.SRS = window.SRS || {};
(function(){
  "use strict";
  const C = (typeof SR_FIREBASE === "object" && SR_FIREBASE) || null;
  if (!C) throw new Error("SafeRoutine server build: SR_FIREBASE is missing");
  /* Target guard (runtime copy of the build check). */
  if (C.emu && C.target !== "emu") throw new Error("SafeRoutine: emulator hosts are only allowed in the emu build");
  if (C.target === "emu" && !(C.emu && /^demo-/.test(C.projectId))) throw new Error("SafeRoutine: the emu build needs a demo- project and emulator hosts");
  if (C.target !== "emu" && /^demo-/.test(C.projectId)) throw new Error("SafeRoutine: a demo- project is only for the emu build");
  if (typeof firebase === "undefined" || !firebase.initializeApp) throw new Error("SafeRoutine: the Firebase SDK did not load");

  const base = {apiKey:C.apiKey, authDomain:C.authDomain, projectId:C.projectId, storageBucket:C.storageBucket};
  if (C.appId) base.appId = C.appId;
  if (C.messagingSenderId) base.messagingSenderId = C.messagingSenderId;
  const hp = s=>{ const i = s.lastIndexOf(":"); return [s.slice(0, i), Number(s.slice(i+1))]; };

  SRS.cfg = Object.freeze({target:C.target, projectId:C.projectId, emu:!!C.emu});

  function useEmu(app){
    if (!C.emu) return;
    app.auth().useEmulator("http://"+C.emu.auth, {disableWarnings:true});
  }
  function firestoreOf(app){
    const fs = app.firestore();
    fs.settings({ignoreUndefinedProperties:true, merge:true});
    if (C.emu){ const [h, p] = hp(C.emu.firestore); fs.useEmulator(h, p); }
    return fs;
  }

  let authApp = null, authDb = null;
  /* The sign-in app (one per page). */
  SRS.authApp = function(){
    if (!authApp){ authApp = firebase.initializeApp(base, "sr-auth"); useEmu(authApp); }
    return authApp;
  };
  SRS.auth = ()=>SRS.authApp().auth();
  /* Firestore of the sign-in app: only for paths outside any company (userCompanies/{uid}). */
  SRS.authDb = function(){ if (!authDb) authDb = firestoreOf(SRS.authApp()); return authDb; };

  const companies = {};
  /* Open company cid for the signed-in user: {cid, uid, app, fs, storage}. The same object for the same cid and user. */
  SRS.openCompany = async function(cid){
    if (typeof cid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(cid)) throw srsErr("invalid-argument", "bad company id");
    const user = SRS.auth().currentUser;
    if (!user) throw srsErr("unauthenticated", "not signed in");
    let c = companies[cid];
    if (!c){
      const app = firebase.initializeApp(base, "sr-c-"+cid);
      useEmu(app);
      await app.auth().setPersistence(firebase.auth.Auth.Persistence.NONE);
      const fs = firestoreOf(app);
      const st = app.storage();
      if (C.emu){ const [h, p] = hp(C.emu.storage); st.useEmulator(h, p); }
      c = companies[cid] = {cid, app, fs, storage:st, uid:null};
    }
    if (!c.app.auth().currentUser || c.app.auth().currentUser.uid !== user.uid) await c.app.auth().updateCurrentUser(user);
    c.uid = user.uid;
    return c;
  };

  /* Callable functions. opts.company: call from the open company's app (sends the signed-in user's token); else from
     the sign-in app (no user needed: redeemInvite). Returns the function's result data; an error keeps its code
     ("functions/not-found" ...). */
  const FN_REGION = "northamerica-northeast2";
  const fnsOf = new Map();
  function functionsOf(app){
    let f = fnsOf.get(app.name);
    if (!f){ f = app.functions(FN_REGION); if (C.emu && C.emu.functions){ const [h, p] = hp(C.emu.functions); f.useEmulator(h, p); } fnsOf.set(app.name, f); }
    return f;
  }
  SRS.callable = async function(name, data, opts){
    if (typeof name !== "string" || !/^[A-Za-z][A-Za-z0-9]{0,62}$/.test(name)) throw srsErr("invalid-argument", "bad function name");
    let app;
    if (opts && opts.company){ if (!SRS.session || !SRS.session.app) throw srsErr("unauthenticated", "no company is open"); app = SRS.session.app; }
    else app = SRS.authApp();
    const r = await functionsOf(app).httpsCallable(name, {timeout:20000})(data === undefined ? null : data);
    return r ? r.data : null;
  };
  SRS.FN_REGION = FN_REGION;

  /* Pause / Remove (late/07-member-state.js): stop company cid's Firestore on this page and delete its saved copy. The
     server build keeps a memory cache only (no enablePersistence, above), so today there is nothing on disk; this is the
     safe way if a disk cache is ever turned on (clearPersistence works only after terminate). A company never opened on
     this page: nothing to do. */
  SRS.closeCompany = async function(cid){
    const c = companies[cid]; if (!c) return false;
    await c.fs.terminate();
    await c.fs.clearPersistence();
    return true;
  };

  /* Sign out everywhere on this page: the sign-in app and every company app (no token stays in memory). */
  SRS.signOut = async function(){
    const all = [SRS.authApp()].concat(Object.values(companies).map((c)=> c.app));
    await Promise.all(all.map((a)=> a.auth().signOut().catch((e)=> console.error("sign out", a.name, e))));
  };

  /* An error with a database-style code (the app sorts failures by code: 01-core-data/02-data-layer.js fsCode). */
  function srsErr(code, msg){ const e = new Error(msg); e.code = code; e.name = "FirebaseError"; return e; }
  SRS.err = srsErr;
})();
