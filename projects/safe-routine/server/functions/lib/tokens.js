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

module.exports = { TOKEN_KEY, MARK_KEY, hasDownloadToken, tokenHash, stripDownloadTokens };
