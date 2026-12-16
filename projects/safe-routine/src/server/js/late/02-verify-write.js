/* ------------------------- VERIFY A TIMED-OUT WRITE (server build, step A2 fix round) -------------------------
   Firestore's get() lays this phone's own writes that are still waiting over the server copy. So after a timed-out
   write, the read-back can "see" the change although the server does not have it yet. The app's verifyWrite
   (01-core-data/02-data-layer.js) checks only fromCache; in the server build that would report a waiting write as
   saved. This copy is the same, plus: a read that still has this phone's own writes waiting (hasPendingWrites) proves
   nothing, so the result is "unknown" (the same as a read from the cache only). createCheck already does this (S4). */
// @overrides: verifyWrite
window.verifyWrite = async function verifyWrite(path, data){
  try{
    const snap = await withTimeout(Promise.resolve(db.doc(path).get()), Math.min(VERIFY_TIMEOUT, WRITE_TIMEOUT));
    if (!snap || (snap.metadata && (snap.metadata.fromCache || snap.metadata.hasPendingWrites === true))) return "unknown";
    if (!snap.exists) return "no";
    const cur = (typeof snap.data==="function" ? snap.data() : null) || {};
    return Object.keys(data).every(k=> data[k]===undefined || canonW(cur[k])===canonW(data[k])) ? "yes" : "no";
  }catch(e){ console.error("verify failed", path, e); return "unknown"; }
};
