/* 03: values between the app and Firestore (DATA-MODEL.md section 1 and D2).
   - Read: a Firestore Timestamp becomes ISO text (the app only knows ISO text, like now()). Each Timestamp read is
     remembered (side table: doc path + field path -> {iso, ts}), so a later write of the SAME ISO text in the same place
     (list positions count as "any", so a list that moved keeps its Timestamps) writes the original Timestamp back (a "no-op" save must not turn a server time into text).
   - Write: the app's data is copied as plain JSON (the same as the in-memory MemDB: undefined left out, Date -> ISO text,
     NaN -> null), then remembered Timestamps are put back, then the server-time fields of that path (SERVER_TIME) are
     set to serverTimestamp(). A server-time field is only replaced when the app sends it (the app's data keeps its shape).
   Pure functions apart from firebase.firestore (looked up when used), so node unit tests can give a stand-in. */
var SRS = window.SRS = window.SRS || {};
(function(){
  "use strict";
  const FS = ()=> window.firebase.firestore;
  const err = (msg)=>{ const e = new Error(msg); e.code = "invalid-argument"; e.name = "FirebaseError"; return e; };

  /* Server-time fields per server path ("*" = any one part). The rules require these to be request.time.
     A2: the access log (README "Write rules, steps S6 and S8": "Step A2: serverTimestamp() for at").
     Grows in A5w (statusLog, unsent, punches, pledges ...). roleLog is written by 06-view-members itself. */
  const SERVER_TIME = [
    {path:["companies","*","accesslog","*"], fields:["at"]},
  ];
  function serverTimeFields(fsPath){
    const s = String(fsPath).split("/"), out = [];
    for (const r of SERVER_TIME){
      if (r.path.length !== s.length) continue;
      if (r.path.every((p, i)=> p === "*" || p === s[i])) out.push(...r.fields);
    }
    return out;
  }

  /* A plain map (also one made in another realm, e.g. a node test). */
  const isPlainObj = v=>{ if (!v || typeof v !== "object" || Array.isArray(v)) return false; const p = Object.getPrototypeOf(v); return p === null || (p.constructor && p.constructor.name === "Object" && Object.getPrototypeOf(p) === null); };
  const isTs = v=> !!v && typeof v === "object" && typeof v.toDate === "function"
    && typeof v.seconds === "number" && typeof v.nanoseconds === "number";

  /* Timestamps -> ISO text, deep. rec(keys, iso, ts) is told about each one. */
  function toApp(v, rec, keys){
    keys = keys || [];
    if (isTs(v)){
      const d = v.toDate(), iso = Number.isFinite(d.getTime()) ? d.toISOString() : null;
      if (rec && iso) rec(keys.slice(), iso, v);
      return iso;
    }
    if (Array.isArray(v)) return v.map((x, i)=> toApp(x, rec, keys.concat(i)));
    if (isPlainObj(v)){
      const o = {};
      for (const k of Object.keys(v)) o[k] = toApp(v[k], rec, keys.concat(k));
      return o;
    }
    return v;
  }

  /* Side table: fsDocPath -> [{keys, iso, ts}] from the last read of that doc. */
  const side = new Map();
  const SIDE_MAX = 20000;
  /* A doc's data as the app sees it; its Timestamps are remembered for later writes. */
  function readDoc(fsDocPath, data){
    if (data === undefined || data === null) { side.delete(fsDocPath); return data; }
    const list = [];
    const out = toApp(data, (keys, iso, ts)=> list.push({keys, iso, ts}));
    if (list.length){ if (side.size >= SIDE_MAX && !side.has(fsDocPath)) side.delete(side.keys().next().value); side.set(fsDocPath, list); }
    else side.delete(fsDocPath);
    return out;
  }

  /* Plain JSON copy of what the app writes (a top-level object). */
  function plain(data){
    if (!data || typeof data !== "object" || Array.isArray(data)) throw err("a record must be an object");
    let s;
    try{ s = JSON.stringify(data); }catch(e){ throw err("a record must be plain data: " + (e && e.message)); }
    return JSON.parse(s);
  }

  /* What is sent to Firestore for a write of `data` to fsDocPath. op: "set" (whole record) or "update" (these top-level
     fields). Keys of an update are top-level names (the app never uses "a.b" paths; 04-refs sends them as FieldPaths). */
  /* The place of a value with every list position made "any": a remembered Timestamp is put back where the SAME ISO
     text is in the same field shape, also when the list moved (an item added or removed before it). */
  const shapeKey = keys=> keys.map(k=> typeof k === "number" ? "[]" : JSON.stringify(k)).join("/");
  function toServer(fsDocPath, data, op){
    const out = plain(data);
    const list = side.get(fsDocPath) || [];
    const byShape = new Map(); /* shape -> Map(iso -> Timestamp) */
    for (const e of list){
      if (op === "update" && !(e.keys[0] in out)) continue;
      const k = shapeKey(e.keys);
      if (!byShape.has(k)) byShape.set(k, new Map());
      byShape.get(k).set(e.iso, e.ts);
    }
    if (byShape.size){
      const back = (v, keys)=>{
        if (typeof v === "string"){ const m = byShape.get(shapeKey(keys)); return m && m.has(v) ? m.get(v) : v; }
        if (Array.isArray(v)){ v.forEach((x, i)=>{ v[i] = back(x, keys.concat(i)); }); return v; }
        if (v && typeof v === "object"){ for (const k of Object.keys(v)) v[k] = back(v[k], keys.concat(k)); return v; }
        return v;
      };
      back(out, []);
    }
    for (const f of serverTimeFields(fsDocPath)) if (f in out) out[f] = FS().FieldValue.serverTimestamp();
    return out;
  }

  SRS.values = {toApp, readDoc, toServer, isTs, serverTimeFields, plain, _side:side, SERVER_TIME};
})();
