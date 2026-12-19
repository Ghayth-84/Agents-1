/* 06: the "users" view. The app keeps one record per person (users/{id}); the server keeps two (owner decision, ROADMAP
   "Server rules, step S2 (owner, Dec 2026)"; DATA-MODEL.md "members/{uid}"):
     companies/{cid}/members/{id}              public card (only PUBLIC field names; every active member reads it)
     companies/{cid}/members/{id}/private/main personal fields (only PRIVATE names; the owner(s) and the person himself)
   Read: the member doc joined with private/main when this person may read it (himself, or an active owner); otherwise
   the public card only (never an error for that).
   Write (in ONE transaction): the fields are split by name. set() only adds a NEW person (an existing one is refused,
   code "already-exists", so private/main is never replaced by a part record); update() changes one. tssaOnFile
   (public yes/no) follows tssaCertNumber whenever the number is written (DATA-MODEL: "a TSSA number is recorded"); a new person or a change of the main role
   also writes a NEW roleLog entry (at = server time, byId = the signed-in user, role, change "create" / "main" + from)
   and points roleLogId at it (server/rules/10-company.rules roleLogOk / createLogged / roleChangeLogged).
   A field with no place on the server (neither list) is refused (code "invalid-argument"), never dropped silently.
   Extra roles ("roles") are not written from the app yet (step A7): a change of them is refused ("unimplemented").
   The lists below are copies of publicMemberFields() / privateMemberFields() in server/rules/05-helpers.rules. */
var SRS = window.SRS = window.SRS || {};
(function(){
  "use strict";
  const PUBLIC = ["name", "role", "roles", "activeRole", "active", "roleLogId", "phone", "teamId", "teamIds",
    "trade", "gasLicence", "skillsSignOffs", "supervisorId", "tssaOnFile", "createdAt", "setupOwner", "setupDuplicateOf", "signOutAt",
    "inviteName", "nameConfirmed", "memberState", "memberStateAt", "memberStateBy", "rejoinedAt"]; // signOutAt, inviteName,
    // nameConfirmed, memberState*, rejoinedAt: server-only (rules memberServerFields)
  const PRIVATE = ["email", "address", "tssaCertNumber", "credentials", "electricalLicence", "plumbingLicence",
    "contractorProvince", "contractorRegNumber", "inviteCode"];
  const R = ()=> SRS.refs, V = ()=> SRS.values;
  const mk = (code, msg)=>{ const e = new Error(msg); e.code = code; e.name = "FirebaseError"; return e; };
  const codeOf = e=> typeof e?.code === "string" ? e.code.replace(/^[\w-]+\//, "") : "";
  const sameList = (a, b)=>{ const x = Array.isArray(a) ? a.slice().sort() : [], y = Array.isArray(b) ? b.slice().sort() : []; return JSON.stringify(x) === JSON.stringify(y); };

  /* Split the app's data: {pub, priv}. bad = field names with no place on the server. */
  function split(data){
    const pub = {}, priv = {}, bad = [];
    for (const k of Object.keys(data || {})){
      if (data[k] === undefined) continue;
      if (PUBLIC.includes(k)) pub[k] = data[k];
      else if (PRIVATE.includes(k)) priv[k] = data[k];
      else bad.push(k);
    }
    if ("tssaCertNumber" in priv) pub.tssaOnFile = typeof priv.tssaCertNumber === "string" && priv.tssaCertNumber.trim() !== "";
    return {pub, priv, bad};
  }
  /* m.active === true, active role = owner, and he holds it (rules: company_ownerData). */
  function ownerNow(m){
    if (!m || m.active !== true) return false;
    const a = m.activeRole === undefined ? m.role : m.activeRole;
    return a === "owner" && (a === m.role || (Array.isArray(m.roles) && m.roles.includes(a)));
  }

  /* The raw writes for one app write. prev = {exists, pub} (the member doc before; pub = its raw data).
     ctx: sess {uid, fs}; newId() and serverTime() can be given for tests (sess.newId / sess.serverTime). */
  function plan(sess, m, type, data, prev){
    if (type === "delete") throw mk("unimplemented", "a person is never deleted (turn them off under Team)");
    if (!prev) throw mk("unimplemented", "the member doc was not read before this write");
    const s = split(V().plain(data));
    if (s.bad.length) throw mk("invalid-argument", "no place on the server for the person field(s): " + s.bad.join(", "));
    const newId = sess.newId || (()=> sess.fs.collection("_").doc().id);
    const serverTime = sess.serverTime || (()=> window.firebase.firestore.FieldValue.serverTimestamp());
    const old = prev.exists ? (prev.pub || {}) : null;
    const pub = s.pub, priv = s.priv;
    /* View-kept fields: the app may send them back unchanged (a record it read), never change them. */
    if ("roleLogId" in pub){ if (!old || pub.roleLogId !== old.roleLogId) throw mk("invalid-argument", "roleLogId is kept by the server"); delete pub.roleLogId; }
    if ("roles" in pub && !sameList(pub.roles, old ? old.roles : [])) throw mk("unimplemented", "extra roles are not changed from the app yet (step A7)");
    const ops = [];
    const logEntry = (role, from)=>{
      const id = newId();
      const e = {at:serverTime(), byId:sess.uid, role, change: from === undefined ? "create" : "main"};
      if (from !== undefined) e.from = from;
      ops.push({type:"set", path:m.fsPath + "/roleLog/" + id, data:e});
      return id;
    };
    if (type === "set"){
      if (!old){
        if (typeof pub.role !== "string" || !pub.role) throw mk("invalid-argument", "a new person needs a role");
        if ("roles" in pub && pub.roles.length) throw mk("invalid-argument", "no extra roles when a person is added");
        delete pub.roles;
        const out = V().toServer(m.fsPath, pub, "set");
        out.roleLogId = logEntry(pub.role);
        ops.unshift({type:"set", path:m.fsPath, data:out});
        if (Object.keys(priv).length) ops.push({type:"set", path:m.privPath, data:V().toServer(m.privPath, priv, "set")});
        return ops;
      }
      /* A whole-record set on a person who is already there is refused: it would replace private/main with only the
         fields sent (address, TSSA number, credentials could be lost). The app adds a person with a new id and changes
         one with update(); a late duplicate of an add is refused here instead of overwriting. */
      throw mk("already-exists", "this person is already on the server; change them with update(): " + m.appPath);
    }
    if (type === "update"){
      if (!old) throw mk("not-found", "No document to update: " + m.appPath);
      if ("roles" in pub) delete pub.roles; /* unchanged (checked above) */
      const out = V().toServer(m.fsPath, pub, "update");
      if ("role" in out && out.role !== old.role) out.roleLogId = logEntry(out.role, old.role);
      const privKeys = Object.keys(priv);
      if (Object.keys(out).length || !privKeys.length) ops.unshift({type:"update", path:m.fsPath, data:out});
      if (privKeys.length) ops.push({type:"set", path:m.privPath, data:V().toServer(m.privPath, priv, "update"), opts:{mergeFields:privKeys}});
      return ops;
    }
    throw mk("unimplemented", "unknown write " + type);
  }

  /* Should this reader try private/main of person id? Himself, or an active owner (from his own member doc). */
  async function mayReadPrivate(sess, id){
    if (id === sess.uid) return true;
    if (sess.meData === undefined){
      try{ const s = await sess.fs.doc("companies/" + sess.cid + "/members/" + sess.uid).get(); sess.meData = s.exists ? s.data() : null; }
      catch(e){ return false; }
    }
    return ownerNow(sess.meData);
  }
  /* private/main, or null when this person may not read it (refused = public card only). */
  async function readPriv(sess, m, getter){
    try{ return await getter(sess.fs.doc(m.privPath)); }
    catch(e){ if (codeOf(e) === "permission-denied") return null; throw e; }
  }
  function joined(sess, m, ms, ps){
    const pubRaw = ms.exists ? ms.data() : null;
    if (m.id === sess.uid) sess.meData = pubRaw;
    if (!ms.exists){ V().readDoc(m.fsPath, null); return R().snap(m.id, false, undefined, ms.metadata); }
    const pub = V().readDoc(m.fsPath, pubRaw);
    const priv = ps && ps.exists ? V().readDoc(m.privPath, ps.data()) : {};
    const md = {fromCache: ms.metadata.fromCache || !!(ps && ps.metadata.fromCache), hasPendingWrites: ms.metadata.hasPendingWrites || !!(ps && ps.metadata.hasPendingWrites)};
    return R().snap(m.id, true, Object.assign({}, priv, pub), md);
  }

  async function get(sess, m){
    const ms = await sess.fs.doc(m.fsPath).get();
    const ps = ms.exists && await mayReadPrivate(sess, m.id) ? await readPriv(sess, m, (ref)=> ref.get()) : null;
    return joined(sess, m, ms, ps);
  }
  async function list(sess, m, q){
    const s = await sess.db._fsQuery(sess.fs.collection(m.fsPath), q).get();
    const mine = s.docs.find(d=> d.id === sess.uid);
    if (mine) sess.meData = mine.data();
    const owner = ownerNow(sess.meData);
    const P = SRS.paths;
    const rows = s.docs.map(d=> ({d, m:P.map("users/" + d.id, sess.cid)}));
    const want = rows.filter(r=> owner || r.d.id === sess.uid);
    const privs = new Map();
    for (let i = 0; i < want.length; i += 8){
      const part = want.slice(i, i + 8);
      const got = await Promise.all(part.map(r=> readPriv(sess, r.m, (ref)=> ref.get())));
      part.forEach((r, k)=> privs.set(r.d.id, got[k]));
    }
    const docs = rows.map(r=> joined(sess, r.m, r.d, privs.get(r.d.id) || null));
    return {docs, size:docs.length, empty:!docs.length, metadata:{fromCache:!!s.metadata.fromCache, hasPendingWrites:!!s.metadata.hasPendingWrites}};
  }
  /* In a transaction: the joined snapshot for the app + prev for plan(). */
  async function txRead(sess, m, t){
    const ms = await t.get(sess.fs.doc(m.fsPath));
    const ps = ms.exists && await mayReadPrivate(sess, m.id) ? await readPriv(sess, m, (ref)=> t.get(ref)) : null;
    return {snap:joined(sess, m, ms, ps), prev:{exists:!!ms.exists, pub:ms.exists ? ms.data() : null}};
  }
  /* A direct users/{id} set / update: one transaction (read the member doc, then every write together). */
  function write(sess, m, type, data){
    return sess.fs.runTransaction(async (t)=>{
      const ms = await t.get(sess.fs.doc(m.fsPath));
      const ops = plan(sess, m, type, data, {exists:!!ms.exists, pub:ms.exists ? ms.data() : null});
      for (const op of ops) R().applyRaw(t, sess.fs, op);
    });
  }

  SRS.views = SRS.views || {};
  SRS.views.member = {PUBLIC, PRIVATE, split, plan, ownerNow, get, list, txRead, write};
})();
