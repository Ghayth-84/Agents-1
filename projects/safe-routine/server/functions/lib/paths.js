"use strict";
// Storage paths of tag photos (storage.rules, step S9) and how records point to them.
//
// Job tag files (uploaded by the app):  companies/{cid}/jobs/{jobId}/tagfiles/{uid}/{fileId}
// Record copies (made by copyTagFiles):  companies/{cid}/{hazards|hzreports}/{recId}/tagfiles/{jobId}/{uid}/{fileId}
//
// Records keep the storage PATH of each file (server README, "Files (step S9)"). The field NAME that holds it inside an
// attachment item is not fixed yet (today the app keeps `url`; step A2 changes it to a path). So this code does not
// trust one field name: it looks at EVERY text value anywhere in the record (deep), and finds job tag-file paths in it,
// also inside a URL-encoded download URL (".../o/companies%2FA%2F...?alt=media"). Claude, technical.
// Being generous here is the SAFE side for the cleanup (a path found anywhere in a record keeps the file).

const ID = "[A-Za-z0-9_-]+";
// A whole job tag-file object name (what storage.rules allows for "tagfiles"; ids limited to the app's SAFE_ID set).
const TAG_FILE_NAME_RE = new RegExp(`^companies/(${ID})/jobs/(${ID})/tagfiles/(${ID})/(${ID})$`);
// The same path inside a longer text: it must start at the beginning or right after "/", and must not go on with
// another id character, a dot or a "/" (so "…/abc.jpg" or "…/abc/def" does not count as "…/abc").
const TAG_FILE_IN_TEXT_RE = new RegExp(
  `(?<![^/])companies/(${ID})/jobs/(${ID})/tagfiles/(${ID})/(${ID})(?![A-Za-z0-9_./-])`, "g");

const RECORD_KINDS = ["hazards", "hzreports"];

function parseTagFileName(name) {
  const m = typeof name === "string" ? TAG_FILE_NAME_RE.exec(name) : null;
  return m ? { cid: m[1], jobId: m[2], uid: m[3], fileId: m[4], path: name } : null;
}

function safeDecode(s) {
  try { return decodeURIComponent(s); } catch (e) { return s; }
}

// All job tag-file paths named anywhere inside value (objects, lists, text). Returns a Map path -> parsed parts.
function findTagFileRefs(value, out) {
  const found = out || new Map();
  const seen = new Set();
  const walk = (v, depth) => {
    if (depth > 50 || v == null) return;
    if (typeof v === "string") {
      for (const s of new Set([v, safeDecode(v)])) {
        TAG_FILE_IN_TEXT_RE.lastIndex = 0;
        let m;
        while ((m = TAG_FILE_IN_TEXT_RE.exec(s)) !== null) {
          const p = m[0];
          if (!found.has(p)) found.set(p, { cid: m[1], jobId: m[2], uid: m[3], fileId: m[4], path: p });
        }
      }
      return;
    }
    if (typeof v !== "object" || seen.has(v)) return;
    seen.add(v);
    if (Array.isArray(v)) { for (const x of v) walk(x, depth + 1); return; }
    // Firestore Timestamp, GeoPoint, DocumentReference, Buffer: no paths inside that we care about.
    if (typeof v.toDate === "function" || Buffer.isBuffer(v)) return;
    for (const k of Object.keys(v)) walk(v[k], depth + 1);
  };
  walk(value, 0);
  return found;
}

// Where the copy of a job tag file lives in the record's own folder.
function recordCopyPath(cid, kind, recId, ref) {
  if (!RECORD_KINDS.includes(kind)) throw new Error("unknown record kind " + kind);
  return `companies/${cid}/${kind}/${recId}/tagfiles/${ref.jobId}/${ref.uid}/${ref.fileId}`;
}

module.exports = { TAG_FILE_NAME_RE, RECORD_KINDS, parseTagFileName, findTagFileRefs, recordCopyPath };
