/* 02: app paths -> server paths (DATA-MODEL.md section 2). Pure functions (node unit tests: tests/server/unit).
   - every path gets "companies/{cid}/" in front;
   - "app/config" -> "config/main";
   - "users" / "users/{id}" -> "members" / "members/{id}" (+ "members/{id}/private/main", joined by 06-view-members);
   - "config", "members" are SERVER names: the app may not use them directly (one server path = one app path).
   map(appPath, cid) gives {kind, isDoc, appPath, fsPath, id, privPath}:
     kind "config" (app/config), "appcol" (the "app" collection = a list of the one doc app/config, read only, e.g. the
     export), "member" (users/{id}), "members" (users), "plain" (everything else).
   A bad path throws an error with code "invalid-argument" (the app counts it as "refused", never "network"). */
var SRS = window.SRS = window.SRS || {};
(function(){
  "use strict";
  const err = (msg)=>{ const e = new Error(msg); e.code = "invalid-argument"; e.name = "FirebaseError"; return e; };
  const CID = /^[A-Za-z0-9_-]{1,128}$/;
  /* Server collection names the app must not name itself (they are reached only through the mapping). */
  const RESERVED = new Set(["config", "members"]);

  function segments(p){
    if (typeof p !== "string" || !p) throw err("empty path");
    if (p.length > 1024) throw err("path too long");
    const s = p.split("/");
    for (const x of s){
      if (!x) throw err("bad path (empty part): " + p);
      if (x === "." || x === ".." || /^__.*__$/.test(x)) throw err("bad path part: " + p);
      if (x.length > 400) throw err("bad path part (too long): " + p);
    }
    return s;
  }

  function map(appPath, cid){
    if (typeof cid !== "string" || !CID.test(cid)) throw err("bad company id");
    const s = segments(appPath);
    const isDoc = s.length % 2 === 0;
    const pre = "companies/" + cid + "/";
    const top = s[0];
    if (RESERVED.has(top)) throw err("'" + top + "' is a server name; the app uses " + (top === "config" ? "app/config" : "users"));
    if (top === "app"){
      if (s.length === 1) return {kind:"appcol", isDoc:false, appPath, fsPath:pre+"config/main", id:"app", privPath:null};
      if (s.length === 2 && s[1] === "config") return {kind:"config", isDoc:true, appPath, fsPath:pre+"config/main", id:"config", privPath:null};
      throw err("only app/config is known under app/: " + appPath);
    }
    if (top === "users"){
      if (s.length === 1) return {kind:"members", isDoc:false, appPath, fsPath:pre+"members", id:"users", privPath:null};
      if (s.length === 2) return {kind:"member", isDoc:true, appPath, fsPath:pre+"members/"+s[1], id:s[1], privPath:pre+"members/"+s[1]+"/private/main"};
      throw err("no sub-collections under users/ on the server: " + appPath);
    }
    return {kind:"plain", isDoc, appPath, fsPath:pre+s.join("/"), id:s[s.length-1], privPath:null};
  }
  /* The app path of a child: doc(colPath, id) / collection(docPath, name). */
  const join = (a, b)=> String(a) + "/" + String(b);

  SRS.paths = {map, join, RESERVED};
})();
