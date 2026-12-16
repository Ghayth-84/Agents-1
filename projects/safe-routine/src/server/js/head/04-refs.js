/* 04: the app's db API on top of Firestore (the same calls as MemDB / the claude.ai db, 01-core-data/02-data-layer.js):
     db.doc(path)        -> {id, path, get(), set(data), update(data), delete(), collection(name)}
     db.collection(path) -> {id, path, where(f, op, v), orderBy(f, dir), limit(n), get(), add(data), doc(id)}
     doc snapshot        -> {id, exists, data(), metadata:{fromCache, hasPendingWrites}}
     query snapshot      -> {docs, size, empty}
   db.runTransaction(fn) and db.batch(): 05-tx-batch.js. users/... goes through 06-view-members.js.
   - doc() / collection() never throw: a bad path rejects the first get / set / update (code "invalid-argument").
   - Database errors pass through with their code ("permission-denied", "unavailable", ...), so the app's
     writeFailKind (02-data-layer.js) sorts them into "refused" / "network" / "auth" as before.
   - update(data) changes the TOP-LEVEL fields named in data (as MemDB's Object.assign); a key with a "." is one field
     name, never a path (each key is sent as its own FieldPath).
   - data() returns a new copy each call (as MemDB). */
var SRS = window.SRS = window.SRS || {};
(function(){
  "use strict";
  const P = ()=> SRS.paths, V = ()=> SRS.values;
  const unimpl = (msg)=>{ const e = new Error(msg); e.code = "unimplemented"; e.name = "FirebaseError"; return e; };
  const badArg = (msg)=>{ const e = new Error(msg); e.code = "invalid-argument"; e.name = "FirebaseError"; return e; };
  const copy = v=> v === undefined ? undefined : JSON.parse(JSON.stringify(v));

  /* An app snapshot. appData: the data as the app sees it (Timestamps already ISO text). */
  function snap(id, exists, appData, md){
    const d = exists ? copy(appData || {}) : undefined;
    return {id, exists:!!exists, data:()=> copy(d), metadata:{fromCache:!!(md && md.fromCache), hasPendingWrites:!!(md && md.hasPendingWrites)}};
  }
  /* A Firestore doc snapshot -> app snapshot (Timestamps remembered for this doc path). */
  function fromFs(id, fsPath, s){
    const ex = !!s.exists;
    const data = V().readDoc(fsPath, ex ? s.data() : null);
    return snap(id, ex, data, s.metadata);
  }
  /* update() arguments: one FieldPath per top-level key (so "a.b" stays one field name). */
  function updArgs(obj){
    const keys = Object.keys(obj);
    if (!keys.length) return [{}];
    const FP = window.firebase.firestore.FieldPath, out = [];
    for (const k of keys) out.push(new FP(k), obj[k]);
    return out;
  }
  /* One raw write {type:"set"|"update"|"delete", path (server path), data, opts} on a batch or transaction. */
  function applyRaw(target, fs, op){
    const ref = fs.doc(op.path);
    if (op.type === "set") return op.opts ? target.set(ref, op.data, op.opts) : target.set(ref, op.data);
    if (op.type === "update") return target.update(ref, ...updArgs(op.data));
    if (op.type === "delete") return target.delete(ref);
    throw unimpl("unknown write " + op.type);
  }

  function makeDb(sess){
    const fs = sess.fs;
    const view = ()=> SRS.views.member;
    const lastPart = p=>{ const s = String(p).split("/"); return s[s.length-1]; };
    /* The mapping, made when first needed (so doc() itself never throws). */
    const mapOf = (r)=> r._m || (r._m = P().map(r.path, sess.cid));

    function docRef(appPath){
      const r = {
        id: lastPart(appPath), path: String(appPath), _srsDoc: true,
        async get(){
          const m = mapOf(r); if (!m.isDoc) throw badArg(appPath + " is a collection, not a record");
          if (m.kind === "member") return view().get(sess, m);
          return fromFs(m.id, m.fsPath, await fs.doc(m.fsPath).get());
        },
        async set(data){
          const m = mapOf(r); if (!m.isDoc) throw badArg(appPath + " is a collection, not a record");
          if (m.kind === "member") return view().write(sess, m, "set", data);
          await fs.doc(m.fsPath).set(V().toServer(m.fsPath, data, "set"));
        },
        async update(data){
          const m = mapOf(r); if (!m.isDoc) throw badArg(appPath + " is a collection, not a record");
          if (m.kind === "member") return view().write(sess, m, "update", data);
          await fs.doc(m.fsPath).update(...updArgs(V().toServer(m.fsPath, data, "update")));
        },
        async delete(){
          const m = mapOf(r);
          if (m.kind !== "plain" || !m.isDoc) throw unimpl("deleting " + m.appPath + " is not allowed from the app");
          await fs.doc(m.fsPath).delete();
        },
        collection(name){ return query(P().join(appPath, name)); },
      };
      return r;
    }

    /* q = {where:[[f, op, v]...], order:[[f, dir]...], lim:null} (each call returns a new query object). */
    function query(appPath, q){
      q = q || {where:[], order:[], lim:null};
      const r = {
        id: lastPart(appPath), path: String(appPath), _srsCol: true,
        where(f, op, v){ return query(appPath, {where:q.where.concat([[f, op, v]]), order:q.order, lim:q.lim}); },
        orderBy(f, dir){ return query(appPath, {where:q.where, order:q.order.concat([[f, dir || "asc"]]), lim:q.lim}); },
        limit(n){ return query(appPath, {where:q.where, order:q.order, lim:n}); },
        doc(id){ return docRef(P().join(appPath, id === undefined ? fs.collection("_").doc().id : id)); },
        async get(){
          const m = mapOf(r);
          if (m.isDoc) throw badArg(appPath + " is a record, not a collection");
          if (m.kind === "members") return view().list(sess, m, q);
          if (m.kind === "appcol"){ /* the "app" collection: only app/config (= config/main); no filters on it */
            if (q.where.length || q.order.length) throw badArg("the app collection has one record (app/config); no filters");
            const c = await fs.doc(m.fsPath).get();
            const docs = c.exists && q.lim !== 0 ? [fromFs("config", m.fsPath, c)] : [];
            return {docs, size:docs.length, empty:!docs.length, metadata:{fromCache:!!c.metadata.fromCache, hasPendingWrites:!!c.metadata.hasPendingWrites}};
          }
          const s = await fsQuery(fs.collection(m.fsPath), q).get();
          const docs = s.docs.map(d=> fromFs(d.id, d.ref.path, d));
          return {docs, size:docs.length, empty:!docs.length, metadata:{fromCache:!!s.metadata.fromCache, hasPendingWrites:!!s.metadata.hasPendingWrites}};
        },
        async add(data){
          const m = mapOf(r);
          if (m.isDoc) throw badArg(appPath + " is a record, not a collection");
          if (m.kind === "appcol") throw badArg("no new records in the app collection (only app/config)");
          const id = fs.collection(m.fsPath).doc().id;
          await docRef(P().join(appPath, id)).set(data);
          return {id};
        },
      };
      return r;
    }
    function fsQuery(c, q){
      let x = c;
      for (const [f, op, v] of q.where) x = x.where(f, op, v);
      for (const [f, dir] of q.order) x = x.orderBy(f, dir);
      if (q.lim !== null && q.lim !== undefined) x = x.limit(q.lim);
      return x;
    }

    const db = {
      doc: docRef,
      collection: (p)=> query(p),
      runTransaction: (fn)=> SRS.tx.run(sess, fn),
      batch: ()=> SRS.tx.batch(sess),
      _sess: sess, _fsQuery: fsQuery, _mapOf: mapOf,
    };
    sess.db = db;
    return db;
  }

  SRS.refs = {makeDb, snap, fromFs, updArgs, applyRaw, copy};
  SRS.makeDb = makeDb;
})();
