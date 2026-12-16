"use strict";
// Launch gate 7 (b) (ROADMAP "Final launch gate"): remove the download token from every file.
// A download link (getDownloadURL, "...?alt=media&token=...") opens a file for anyone who has it, with no sign-in and no
// rule check, as long as the token (custom metadata key firebaseStorageDownloadTokens) exists. storage.rules cannot stop
// it (Storage takes the key out before the rules run), so this server step DELETES the key completely, whatever its value
// (one token, a comma list, an empty text or any other type). In Cloud Storage, setting a custom metadata key to null in
// a metadata patch deletes the key.
//
// LOOP GUARD (Claude, technical). Our own metadata patch fires one more "metadata updated" event. On storage that deletes
// the key, that run finds no token and stops. On storage that KEEPS the token (the Firebase Storage EMULATOR does: it
// keeps tokens apart from the custom metadata, always keeps at least one, and makes a new one on every Firebase-API
// metadata read), the same run would patch again forever. So the patch also writes srTokenStripped = a short hash of the
// token text we asked to delete. When a later run sees the SAME token again with that mark, the storage did not delete
// it: we log an error and stop. A NEW token (e.g. made later by a read) has another hash, so it is removed again.

const crypto = require("crypto");
const { makeDeadline, cycleFrom } = require("./sweepState");

const TOKEN_KEY = "firebaseStorageDownloadTokens";
const MARK_KEY = "srTokenStripped";

function hasDownloadToken(objectMetadata) {
  const md = objectMetadata && objectMetadata.metadata;
  return !!md && typeof md === "object" && Object.prototype.hasOwnProperty.call(md, TOKEN_KEY);
}

function tokenHash(objectMetadata) {
  const v = objectMetadata.metadata[TOKEN_KEY];
  return crypto.createHash("sha256").update(typeof v === "string" ? v : JSON.stringify(v)).digest("hex").slice(0, 32);
}

// file = a @google-cloud/storage File. The CURRENT metadata is read (not the event's copy), so an old or out-of-order
// event never skips a token that was added later.
// Returns "removed" (patch sent), "none" (no token), "gone" (no file) or "kept-by-storage" (loop guard hit).
async function stripDownloadTokens(file, log = console) {
  let current;
  try {
    [current] = await file.getMetadata();
  } catch (e) {
    if (e && (e.code === 404 || e.code === "404")) return "gone"; // deleted meanwhile: nothing to do
    throw e;
  }
  if (!hasDownloadToken(current)) return "none";
  const h = tokenHash(current);
  if (current.metadata[MARK_KEY] === h) {
    log.error(`download token NOT removed: the storage kept the token after the delete (${file.name}). `
      + "Expected on the Firebase emulator; on real Firebase this must never happen (launch gate 7).");
    return "kept-by-storage";
  }
  await file.setMetadata(
    { metadata: { [TOKEN_KEY]: null, [MARK_KEY]: h } },
    // Only if nobody changed the metadata since our read (an old read never overwrites a newer change; the newer
    // change fires its own event, which runs this again).
    { ifMetagenerationMatch: current.metageneration },
  ).catch((e) => {
    if (e && (e.code === 412 || e.code === "412")) return; // changed meanwhile: the newer event handles it
    throw e;
  });
  return "removed";
}

// Backstop sweep (daily): every file that still has a token (uploaded before the functions were deployed, or a strip
// run that failed for good) gets the same strip. Paged: one page of files in memory at a time. A file whose token is
// the one we already tried to delete (loop-guard mark) is only counted, not patched again.
// Time budget + resume (review round 3, W2; lib/sweepState.js): before each file the deadline is checked. When the time
// is up, the name of the next file is saved in `store` and the run stops cleanly; the next run starts at that file,
// goes to the end, then wraps around to the start. Without a store every run starts at the start.
// Returns counts { checked, withToken, removed, keptByStorage }.
async function sweepDownloadTokens({ bucket, prefix = "", pageSize = 1000, log = console, store = null, deadline = makeDeadline() }) {
  const n = { checked: 0, withToken: 0, removed: 0, keptByStorage: 0 };
  const from = store ? ((await store.load()) || {}).from : null;
  // startOffset: real Cloud Storage starts the list at that name (the Storage emulator ignores it; cycleFrom then skips
  // the earlier names itself).
  const list = async function* (start) {
    let pageToken;
    do {
      const opts = { prefix, maxResults: pageSize, pageToken, autoPaginate: false };
      if (start) opts.startOffset = start;
      const [files, next] = await bucket.getFiles(opts);
      yield* files;
      pageToken = next && next.pageToken;
    } while (pageToken);
  };
  let stoppedAt = null;
  for await (const f of cycleFrom(list, from, { key: (x) => x.name })) {
    if (deadline.timeUp()) { stoppedAt = f.name; break; }
    n.checked += 1;
    if (!hasDownloadToken(f.metadata)) continue;
    n.withToken += 1;
    if (f.metadata.metadata[MARK_KEY] === tokenHash(f.metadata)) { n.keptByStorage += 1; continue; }
    const res = await stripDownloadTokens(f, log);
    if (res === "removed") n.removed += 1;
    else if (res === "kept-by-storage") n.keptByStorage += 1;
  }
  if (store) await store.save(stoppedAt ? { from: stoppedAt } : null, Object.assign({}, n));
  const line = `token sweep summary: ${n.checked} file(s) checked, ${n.withToken} with a token, ${n.removed} delete(s) sent, `
    + `${n.keptByStorage} kept by the storage after a delete`
    + (stoppedAt ? ` (time budget used up: the next run starts at ${stoppedAt})` : "");
  if (n.keptByStorage) log.error(line + " (expected only on the emulator; on real Firebase this is a launch-gate-7 failure)");
  else log.info(line);
  return n;
}

module.exports = { TOKEN_KEY, MARK_KEY, hasDownloadToken, tokenHash, stripDownloadTokens, sweepDownloadTokens };
