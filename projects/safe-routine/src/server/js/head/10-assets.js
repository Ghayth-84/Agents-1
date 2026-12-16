/* 10: files (Cloud Storage) and the services the app asks for with window.claude.use(name).
   - SRS.files.upload(file, {jobId, kind}) stores a file at
       companies/{cid}/jobs/{jobId}/{kind}/{uid}/{fileId}      (server/storage.rules; kind "files" or "tagfiles")
     and returns {path, id: path}: the storage PATH, never a URL (no getDownloadURL: its token link skips the rules,
     storage.rules header). No custom metadata. The content type is the file's type in lower case.
   - window.claude.use("db")        -> the Firestore adapter of the open company (04-refs.js), after the server boot
                                       (late/01-boot.js) has opened it; before that it is refused.
     window.claude.use("assets")    -> refused in A2: the app's uploadFile (01-core-data/03-offline-drafts.js) keeps a
                                       URL, and the server keeps a path that is shown with getBlob (A5w-files). Until
                                       then the app does what it does today without a file service (small photos inline).
     window.claude.use("downloads") -> {save({filename, data})}: a Blob link the browser downloads (no claude.ai frame).
   Nothing else is offered. */
var SRS = window.SRS = window.SRS || {};
(function(){
  "use strict";
  const mk = (code, msg)=>{ const e = new Error(msg); e.code = code; e.name = "FirebaseError"; return e; };
  const ID = /^[A-Za-z0-9_-]{1,200}$/;
  function fileId(){
    const a = new Uint8Array(20); crypto.getRandomValues(a);
    const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    return Array.from(a, (x)=> abc[x % abc.length]).join("");
  }
  async function upload(file, opts){
    const sess = SRS.session;
    if (!sess) throw mk("unauthenticated", "not signed in");
    const o = opts || {};
    const kind = o.kind || "files";
    if (kind !== "files" && kind !== "tagfiles") throw mk("invalid-argument", "bad file kind");
    if (typeof o.jobId !== "string" || !ID.test(o.jobId)) throw mk("invalid-argument", "a file is stored under the job it was taken on");
    if (!file || typeof file.size !== "number") throw mk("invalid-argument", "not a file");
    const path = "companies/" + sess.cid + "/jobs/" + o.jobId + "/" + kind + "/" + sess.uid + "/" + fileId();
    await sess.storage.ref(path).put(file, {contentType:String(file.type || "application/octet-stream").toLowerCase()});
    return {path, id:path};
  }
  /* Size and type of a stored file (its rules apply). Only a path of THIS company's job files (the shape upload()
     gives): anything else is refused before it is sent. */
  async function info(path){
    const sess = SRS.session;
    if (!sess) throw mk("unauthenticated", "not signed in");
    const s = typeof path === "string" ? path.split("/") : [];
    if (s.length !== 7 || s[0] !== "companies" || s[1] !== sess.cid || s[2] !== "jobs" || (s[4] !== "files" && s[4] !== "tagfiles") ||
        ![s[3], s[5], s[6]].every((x)=> ID.test(x)))
      throw mk("invalid-argument", "not a file path of this company: " + String(path));
    const md = await sess.storage.ref(path).getMetadata();
    return {size:md.size, contentType:md.contentType, customMetadata:md.customMetadata || null};
  }
  SRS.files = {upload, info};

  /* Downloads without the claude.ai frame: a Blob link. */
  const downloads = {
    async save(o){
      const name = String((o && o.filename) || "download.txt").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 120) || "download.txt";
      const data = o && o.data;
      const blob = data instanceof Blob ? data : new Blob([typeof data === "string" ? data : JSON.stringify(data)], {type:"text/plain;charset=utf-8"});
      const url = URL.createObjectURL(blob);
      try{
        const a = document.createElement("a");
        a.href = url; a.download = name; a.rel = "noopener"; a.style.display = "none";
        document.body.appendChild(a); a.click(); a.remove();
      } finally { setTimeout(()=> URL.revokeObjectURL(url), 30000); }
      return true;
    },
  };

  window.claude = {
    async use(name){
      if (name === "db"){
        if (!SRS.session || !SRS.session.db) throw mk("unauthenticated", "the server is not open yet");
        return SRS.session.db;
      }
      if (name === "downloads") return downloads;
      if (name === "assets") throw mk("unimplemented", "files are stored by path from step A5w-files");
      throw mk("unimplemented", "no service " + String(name));
    },
  };
})();
