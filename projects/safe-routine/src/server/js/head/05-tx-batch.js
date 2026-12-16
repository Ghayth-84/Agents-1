/* 05: transactions and batches.
   db.runTransaction(fn): fn gets t = {get(ref), set(ref, data), update(ref, data), delete(ref)} with the app's refs,
   like the claude.ai db. Reads are remembered per transaction try, so a view (06) can add its own documents to the same
   transaction from what was read (e.g. a role change + its roleLog entry). As in Firestore, all reads come before the
   writes; a users/{id} write in a transaction needs a t.get of that ref first.
   db.batch(): {set, update, delete, commit()}. A batch with a users/{id} write is sent as ONE transaction (the member
   docs are read in it, then every write), so it is atomic but needs the server; any other batch stays a Firestore
   batch (queued offline as before). Firestore runs a transaction again on a clash: fn must
   be safe to run more than once (the app's transactions are). */
var SRS = window.SRS = window.SRS || {};
(function(){
  "use strict";
  const R = ()=> SRS.refs, V = ()=> SRS.values;
  const badArg = (msg)=>{ const e = new Error(msg); e.code = "invalid-argument"; e.name = "FirebaseError"; return e; };
  const unimpl = (msg)=>{ const e = new Error(msg); e.code = "unimplemented"; e.name = "FirebaseError"; return e; };

  /* The mapping of an app ref (made by this db). */
  function refMap(sess, ref){
    if (!ref || !ref._srsDoc) throw badArg("not a record made by db.doc()");
    const m = sess.db._mapOf(ref);
    if (!m.isDoc) throw badArg(ref.path + " is a collection, not a record");
    return m;
  }
  /* The raw writes for one app write. prevOf(m) gives the member doc as it was (views only). */
  function rawWrites(sess, m, type, data, prevOf){
    if (m.kind === "member") return SRS.views.member.plan(sess, m, type, data, prevOf(m));
    if (type === "delete"){ if (m.kind !== "plain") throw unimpl("deleting " + m.appPath + " is not allowed from the app"); return [{type, path:m.fsPath}]; }
    return [{type, path:m.fsPath, data:V().toServer(m.fsPath, data, type)}];
  }

  function run(sess, fn){
    if (typeof fn !== "function") return Promise.reject(badArg("runTransaction needs a function"));
    return sess.fs.runTransaction(async (t)=>{
      const prev = new Map(); /* fsPath of a member doc -> {exists, pub} read in this try */
      let wrote = false;
      const prevOf = (m)=>{
        if (!prev.has(m.fsPath)) throw unimpl("read " + m.appPath + " with t.get() before writing it in a transaction");
        return prev.get(m.fsPath);
      };
      const write = (ref, type, data)=>{
        const m = refMap(sess, ref);
        for (const op of rawWrites(sess, m, type, data, prevOf)) R().applyRaw(t, sess.fs, op);
        wrote = true;
        return tw;
      };
      const tw = {
        async get(ref){
          const m = refMap(sess, ref);
          if (wrote) throw badArg("transaction reads must come before its writes");
          if (m.kind === "member"){ const r = await SRS.views.member.txRead(sess, m, t); prev.set(m.fsPath, r.prev); return r.snap; }
          const s = await t.get(sess.fs.doc(m.fsPath));
          return R().fromFs(m.id, m.fsPath, s);
        },
        set: (ref, data)=> write(ref, "set", data),
        update: (ref, data)=> write(ref, "update", data),
        delete: (ref)=> write(ref, "delete"),
      };
      return fn(tw);
    });
  }

  function batch(sess){
    const ops = [];
    let done = false;
    const b = {
      set(ref, data){ ops.push([refMap(sess, ref), "set", R().copy(data)]); return b; },
      update(ref, data){ ops.push([refMap(sess, ref), "update", R().copy(data)]); return b; },
      delete(ref){ ops.push([refMap(sess, ref), "delete"]); return b; },
      async commit(){
        if (done) throw badArg("this batch was already committed");
        done = true;
        if (!ops.some(([m])=> m.kind === "member")){
          const wb = sess.fs.batch();
          for (const [m, type, data] of ops) for (const op of rawWrites(sess, m, type, data, null)) R().applyRaw(wb, sess.fs, op);
          await wb.commit();
          return;
        }
        /* A person in the batch: one transaction, so the member docs read and every write are atomic (a change made
           between the read and the write makes Firestore run it again). Like every transaction it needs the server. */
        await sess.fs.runTransaction(async (t)=>{
          const prev = new Map();
          for (const [m] of ops) if (m.kind === "member" && !prev.has(m.fsPath)){
            const ms = await t.get(sess.fs.doc(m.fsPath));
            prev.set(m.fsPath, {exists:!!ms.exists, pub:ms.exists ? ms.data() : null});
          }
          for (const [m, type, data] of ops) for (const op of rawWrites(sess, m, type, data, (x)=> prev.get(x.fsPath))) R().applyRaw(t, sess.fs, op);
        });
      },
    };
    return b;
  }

  SRS.tx = {run, batch, rawWrites};
})();
