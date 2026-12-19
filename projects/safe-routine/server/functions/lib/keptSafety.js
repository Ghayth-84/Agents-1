"use strict";
// Kept safety work for a job that is no longer his (owner decision (h), Dec 19 2026, ROADMAP "Removing a worker").
// A worker paused / removed keeps his UNSENT red tags and hazard reports on the phone (decision f). When he is active
// again and the job was given to someone else meanwhile, he cannot open that job (a technician reads only his own jobs,
// rules 20-jobs.rules), so the app cannot send the draft the normal way. Home then says "You have saved safety work for a
// job that is no longer yours" with "Send to the office". The draft goes to the office as a safety notice they must
// review and add to the job; then it is removed from his phone.
//
// Why callables and not a rule path (Claude, technical): the app's notices to the office (notifications, kinds pause /
// pause3d / forward only, 85-notices.rules) need a job the writer can read, one doc per recipient and at most 600
// characters of text; a draft holds photos (data URLs up to ~1 MB each, src/js/04-job-detail/04-redtag-drafts-hazard-
// reports.js RT_DRAFT_MAX) and a full red tag record. The tightest notice paths have no rule budget left. So the server
// (Admin SDK) writes it, and the rules keep everything here closed to the app (90-deny-all.rules: no match).
//
// Data (Admin only; the app has no rule access):
//   companies/{cid}/keptSafety/{id}            id = <sender uid>__<draft key> (one per draft: a retry finds it)
//     {at (server ISO), jobId, jobRef, byId, by, kind "redtag" | "hzreport", draftAt, description, immediate,
//      recordJson (the red tag form's record as JSON text, incl. what was found, level, times, tag outcome, who was
//      told), leaveJson, hazardId (an existing red tag the draft adds to), fromReportId, followUpOf, texts [{text,
//      label, note}], files [{n, kind, type, name, label, note, size}], links [{kind, name, label, note, url}],
//      itemsDropped, status "open" | "attached", resolvedAt, resolvedBy, resolvedById}
//   companies/{cid}/keptSafety/{id}/files/{n}  {url} (one data URL per doc: a doc holds at most 1 MiB)
//
// sendKeptSafety {cid, key, draft} -> {sent: true, id} ({sent: true, id, already: true} for a retry)
//   - caller: email verified; an ACTIVE member of cid (any role but accountant) whose token is not older than his
//     signOutAt (callers.js signedOutBefore); else permission-denied (reason "signedOut" for an old token).
//   - key: the draft's key on the phone (sr_rtdraft_<x> / sr_hzdraft_<x>); the job: draft.jobId, must exist in cid
//     (else not-found). by / byId are the caller (never from the draft).
//   - sizes (else invalid-argument {reason: "tooBig"} or plain invalid-argument): at most 20 files, each a base64 data URL
//     of an allowed type (image jpeg/png/webp/gif/heic/heif/bmp, application/pdf, video/*, audio/*) of at most
//     1,040,000 characters, all files together at most 8,000,000 characters (a Firestore write holds at most 10 MiB);
//     texts at most 30 x 4,000; description 4,000; recordJson / leaveJson 30,000 / 2,000.
//   - writes the item, its file docs and an audit line in one batch.
// keptSafetyOffice {cid, op: "list" | "files" | "resolve", id?}
//   - caller: email verified; an active member working as owner, dispatcher or Team Leader ("supervisor"), token not
//     older than signOutAt; and for each item, may read its job (access.js jobCanReadAs: owner any job; dispatcher /
//     Team Leader in team scope or named supervisor). Never a technician (owner decision h: "never shown to other
//     technicians"), never the accountant. An item he may not see: not-found (same answer as a missing one).
//   - list -> {items: [... newest first, at most 100, without the file data]}
//   - files {id} -> {files: [{n, kind, type, name, label, note, url}]}
//   - resolve {id}: "Reviewed - add to the job's timeline": a timeline line on the job (jobs/{jobId}/events/
//     keptsafety_<id>: type "hazard", by / byId = the worker, recordedBy / recordedById = the office person, note = what
//     the draft says, eventAt = the draft's time) + status "attached", resolvedAt / By / ById + an audit line, in one
//     transaction. Already attached: {resolved: true, already: true}.
const { HttpsError } = require("firebase-functions/v2/https");
const { FieldValue } = require("firebase-admin/firestore");
const { verifiedCaller, checkCid, signedOutBefore, addAudit, ID_RE } = require("./callers");
const { roleOf, jobCanReadAs, cachedReader, getF } = require("./access");

const KEY_RE = /^sr_(rt|hz)draft_[A-Za-z0-9_-]{1,80}$/;
const ISO_RE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/;
const DATA_RE = /^data:(image\/(?:jpeg|png|webp|gif|heic|heif|bmp)|application\/pdf|video\/[a-z0-9.+-]{1,40}|audio\/[a-z0-9.+-]{1,40});base64,[A-Za-z0-9+/]+={0,2}$/;
const LIMITS = { files: 20, fileChars: 1040000, allChars: 8000000, texts: 30, text: 4000, record: 30000, leave: 2000, links: 20 };
const OFFICE = ["owner", "dispatcher", "supervisor"];
const KINDS = ["photo", "video", "audio", "file", "doc"];

const bad = (msg, reason) => new HttpsError("invalid-argument", msg, reason ? { reason } : undefined);
const str = (v, max, name) => {
  if (v == null) return "";
  if (typeof v !== "string") throw bad(`Bad ${name}.`);
  if (v.length > max) throw bad(`${name} is too long.`, "tooBig");
  return v;
};
const short = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
const kindOf = (k) => (typeof k === "string" && KINDS.includes(k) ? k : "file");

// The draft as the phone keeps it -> what is stored. Throws invalid-argument for anything that does not fit.
function cleanDraft(dr) {
  if (!dr || typeof dr !== "object" || Array.isArray(dr)) throw bad("Bad draft.");
  if (typeof dr.jobId !== "string" || !ID_RE.test(dr.jobId)) throw bad("Bad job id.");
  const kind = dr.kind === "hzreport" ? "hzreport" : "redtag";
  const out = {
    jobId: dr.jobId, kind,
    draftAt: typeof dr.at === "string" && ISO_RE.test(dr.at) ? dr.at : "",
    description: str(dr.description, LIMITS.text, "description"),
    immediate: typeof dr.immediate === "boolean" ? dr.immediate : null,
    recordJson: "", leaveJson: "",
    hazardId: typeof dr.hazardId === "string" && ID_RE.test(dr.hazardId) ? dr.hazardId : "",
    fromReportId: typeof dr.fromReportId === "string" && ID_RE.test(dr.fromReportId) ? dr.fromReportId : "",
    followUpOf: typeof dr.followUpOf === "string" && ID_RE.test(dr.followUpOf) ? dr.followUpOf : "",
    itemsDropped: Number.isInteger(dr.itemsDropped) && dr.itemsDropped >= 0 && dr.itemsDropped < 1000 ? dr.itemsDropped : 0,
  };
  if (dr.r != null) {
    if (typeof dr.r !== "object" || Array.isArray(dr.r)) throw bad("Bad record.");
    out.recordJson = str(JSON.stringify(dr.r), LIMITS.record, "record");
  }
  if (dr.leave != null) {
    if (typeof dr.leave !== "object" || Array.isArray(dr.leave)) throw bad("Bad leave note.");
    out.leaveJson = str(JSON.stringify(dr.leave), LIMITS.leave, "leave note");
  }
  // Items: the Add-bar items kept on the phone, and (hazard report) the ones already uploaded before it was kept.
  const all = [].concat(Array.isArray(dr.items) ? dr.items : [], Array.isArray(dr.uploaded) ? dr.uploaded : []);
  if (all.length > LIMITS.files + LIMITS.texts + LIMITS.links) throw bad("Too many items.", "tooBig");
  const texts = [], files = [], links = [];
  let chars = 0;
  for (const it of all) {
    if (!it || typeof it !== "object") continue;
    const meta = { label: short(it.label, 200), note: short(it.note, 1000) };
    if (it.kind === "text") {
      const t = str(it.text, LIMITS.text, "text");
      if (t.trim()) texts.push(Object.assign({ text: t }, meta));
      continue;
    }
    const url = typeof it.url === "string" ? it.url : "";
    if (url.startsWith("data:")) {
      if (url.length > LIMITS.fileChars) throw bad("A file is too big.", "tooBig");
      if (!DATA_RE.test(url)) throw bad("A file type is not allowed.");
      chars += url.length;
      files.push(Object.assign({ kind: kindOf(it.kind), type: url.slice(5, url.indexOf(";")), name: short(it.name, 200) || "file", url }, meta));
      continue;
    }
    // A file the phone had already uploaded (only its link is kept): the link, if it is a plain https URL or a storage path.
    const link = url || (it.up && typeof it.up === "object" && typeof it.up.url === "string" ? it.up.url : "");
    if (link && link.length <= 2000 && (/^https:\/\//.test(link) || /^companies\/[A-Za-z0-9_\/-]+$/.test(link))) {
      links.push(Object.assign({ kind: kindOf(it.kind), name: short(it.name, 200) || "file", url: link }, meta));
    }
  }
  if (texts.length > LIMITS.texts || files.length > LIMITS.files || links.length > LIMITS.links) throw bad("Too many items.", "tooBig");
  if (chars > LIMITS.allChars) throw bad("The files are too big together.", "tooBig");
  out.texts = texts; out.links = links;
  return { out, files };
}

// The caller as an active member (any role in `roles`, or any role but accountant when roles is null), not signed out.
async function memberOf(tx, db, cid, uid, token, roles) {
  const snap = await tx.get(db.doc(`companies/${cid}/members/${uid}`));
  const m = snap.exists ? snap.data() : null;
  const r = m ? roleOf(m) : "";
  if (r === "" || r === "accountant" || (roles && !roles.includes(r))) {
    throw new HttpsError("permission-denied", roles ? "Only the office can do this." : "Not an active member of this company.");
  }
  if (signedOutBefore(m, token)) throw new HttpsError("permission-denied", "You were signed out on every device. Sign in again.", { reason: "signedOut" });
  return { m, r };
}

async function sendKeptSafety(db, { caller, data, nowMs = Date.now() }) {
  const { uid, token } = verifiedCaller(caller);
  const d = data || {};
  const cid = checkCid(d.cid);
  if (typeof d.key !== "string" || !KEY_RE.test(d.key)) throw bad("Bad draft key.");
  const { out, files } = cleanDraft(d.draft);
  if ((d.key.startsWith("sr_hzdraft_")) !== (out.kind === "hzreport")) throw bad("The draft key does not match its kind.");
  const id = `${uid}__${d.key}`;
  const ref = db.doc(`companies/${cid}/keptSafety/${id}`);
  let already = false;
  await db.runTransaction(async (tx) => {
    const { m } = await memberOf(tx, db, cid, uid, token, null);
    const [old, job] = await Promise.all([tx.get(ref), tx.get(db.doc(`companies/${cid}/jobs/${out.jobId}`))]);
    if (old.exists) { already = true; return; }
    if (!job.exists) throw new HttpsError("not-found", "No such job.");
    const j = job.data();
    const by = typeof m.name === "string" ? m.name.slice(0, 100) : "";
    const jobRef = typeof j.refNumber === "string" ? j.refNumber.slice(0, 60) : "";
    tx.create(ref, Object.assign({}, out, {
      at: new Date(nowMs).toISOString(), byId: uid, by, jobRef,
      files: files.map((f, n) => ({ n, kind: f.kind, type: f.type, name: f.name, label: f.label, note: f.note, size: f.url.length })),
      status: "open",
    }));
    files.forEach((f, n) => tx.create(ref.collection("files").doc(String(n)), { url: f.url }));
    addAudit(tx, db, cid, { by, byId: uid, type: "safety", nowMs,
      what: `Safety work kept on ${by || "a worker"}'s phone (${out.kind === "hzreport" ? "hazard report" : "red tag"}, job ${jobRef || out.jobId}) was sent to the office to review.` });
  });
  return already ? { sent: true, id, already: true } : { sent: true, id };
}

// One item as the office sees it in the list (no file data).
function itemView(id, k) {
  const pick = (x, keys) => Object.fromEntries(keys.map((key) => [key, x[key] === undefined ? null : x[key]]));
  return Object.assign({ id }, pick(k, ["at", "jobId", "jobRef", "byId", "by", "kind", "draftAt", "description", "immediate",
    "recordJson", "leaveJson", "hazardId", "fromReportId", "followUpOf", "texts", "files", "links", "itemsDropped", "status",
    "resolvedAt", "resolvedBy", "resolvedById"]));
}

// The timeline line's text (what the draft says). Times from the red tag record are kept as they are (ISO text).
function lineText(k, officeName) {
  const parts = [`Safety work kept on ${k.by || "a worker"}'s phone (${k.kind === "hzreport" ? "hazard report" : "red tag"}${k.draftAt ? `, saved ${k.draftAt}` : ""}), sent to the office after the job was no longer his; reviewed and added by ${officeName || "the office"}.`];
  let r = null;
  try { r = k.recordJson ? JSON.parse(k.recordJson) : null; } catch (e) { r = null; }
  const desc = (r && typeof r.description === "string" && r.description) || k.description || "";
  if (desc) parts.push(`What was found: ${desc}`);
  if (k.immediate === true) parts.push("Marked as an IMMEDIATE hazard.");
  else if (k.immediate === false) parts.push("Marked as not immediate.");
  if (r && typeof r.hazardLevel === "string" && r.hazardLevel) parts.push(`Hazard level: ${r.hazardLevel}.`);
  if (r) parts.push(`Full record (as saved on the phone): ${k.recordJson}`);
  if (k.leaveJson) parts.push(`Had to leave the site: ${k.leaveJson}`);
  for (const t of k.texts || []) parts.push(`${t.label ? t.label + ": " : ""}${t.text}`);
  const nf = (k.files || []).length;
  if (nf) parts.push(`${nf} photo(s) / file(s): kept with the office notice.`);
  if (k.itemsDropped) parts.push(`${k.itemsDropped} file(s) were too big to keep on the phone.`);
  return parts.join(" ").slice(0, 19000);
}

async function keptSafetyOffice(db, { caller, data, nowMs = Date.now() }) {
  const { uid, token } = verifiedCaller(caller);
  const d = data || {};
  const cid = checkCid(d.cid);
  const op = d.op;
  if (!["list", "files", "resolve"].includes(op)) throw bad("Bad op.");
  if (op !== "list" && (typeof d.id !== "string" || d.id.length > 260 || !/^[A-Za-z0-9_-]+$/.test(d.id))) throw bad("Bad id.");
  const co = db.doc(`companies/${cid}`);
  const reader = (tx) => {
    const g = (ref) => (tx ? tx.get(ref) : ref.get());
    return {
      g,
      getTeam: cachedReader(async (t) => { const s = await g(co.collection("teams").doc(t)); return s.exists ? s.data() : null; }),
      getConfig: cachedReader(async () => { const s = await g(co.collection("config").doc("main")); return s.exists ? s.data() : null; }),
      getJob: cachedReader(async (j) => { const s = await g(co.collection("jobs").doc(j)); return s.exists ? s.data() : null; }),
    };
  };
  const maySee = async (rd, r, k) => {
    const j = await rd.getJob(k.jobId);
    return !!j && jobCanReadAs(uid, r, j, rd.getTeam, rd.getConfig);
  };
  const notFound = () => new HttpsError("not-found", "No such item.");

  if (op === "list" || op === "files") {
    const rd = reader(null);
    const { r } = await db.runTransaction((tx) => memberOf(tx, db, cid, uid, token, OFFICE), { readOnly: true });
    if (op === "list") {
      const snap = await co.collection("keptSafety").orderBy("at", "desc").limit(100).get();
      const items = [];
      for (const s of snap.docs) if (await maySee(rd, r, s.data())) items.push(itemView(s.id, s.data()));
      return { items };
    }
    const ref = co.collection("keptSafety").doc(d.id);
    const s = await ref.get();
    if (!s.exists || !(await maySee(rd, r, s.data()))) throw notFound();
    const fs = await ref.collection("files").get();
    const meta = new Map((s.data().files || []).map((f) => [String(f.n), f]));
    const files = fs.docs.map((x) => Object.assign({}, meta.get(x.id) || { n: Number(x.id) }, { url: getF(x.data(), "url", "") }))
      .sort((a, b) => a.n - b.n);
    return { files };
  }

  // resolve
  const ref = co.collection("keptSafety").doc(d.id);
  let already = false;
  await db.runTransaction(async (tx) => {
    const rd = reader(tx);
    const { m, r } = await memberOf(tx, db, cid, uid, token, OFFICE);
    const s = await tx.get(ref);
    if (!s.exists || !(await maySee(rd, r, s.data()))) throw notFound();
    const k = s.data();
    if (k.status === "attached") { already = true; return; }
    const name = typeof m.name === "string" ? m.name.slice(0, 100) : "";
    const ev = co.collection("jobs").doc(k.jobId).collection("events").doc(`keptsafety_${d.id}`.slice(0, 400));
    const evSnap = await tx.get(ev);
    if (!evSnap.exists) {
      tx.create(ev, Object.assign({ type: "hazard", at: FieldValue.serverTimestamp(), by: k.by || "", byId: k.byId || null,
        recordedBy: name, recordedById: uid, note: lineText(k, name) }, k.draftAt ? { eventAt: k.draftAt } : {},
        k.hazardId ? { hazardId: k.hazardId } : {}));
    }
    const at = new Date(nowMs).toISOString();
    tx.update(ref, { status: "attached", resolvedAt: at, resolvedBy: name, resolvedById: uid });
    addAudit(tx, db, cid, { by: name, byId: uid, type: "safety", nowMs,
      what: `Reviewed safety work kept on ${k.by || "a worker"}'s phone and added it to job ${k.jobRef || k.jobId}'s timeline.` });
  });
  return already ? { resolved: true, already: true } : { resolved: true };
}

module.exports = { sendKeptSafety, keptSafetyOffice, cleanDraft, LIMITS };
