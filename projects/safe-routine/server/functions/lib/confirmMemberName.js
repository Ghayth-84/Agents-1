"use strict";
// confirmMemberName (owner decision 3, Dec 16 2026): a person who joined by invite typed his own name; the member doc
// keeps it as `name`, with `inviteName` (what the owner typed) and `nameConfirmed: false` (lib/invites.js). The owner
// confirms it here, optionally with a corrected name. Callable, data {cid, uid, name?} -> {confirmed: true, name}.
//   - caller: email verified, active member of cid working as owner (lib/callers.js);
//   - target: a member of cid (else not-found); name (when sent): 1-100 characters, trimmed;
//   - writes name (when sent) and nameConfirmed: true, and an audit line, in one transaction.
// NOTE: nameConfirmed / inviteName are not in the rules' publicMemberFields() yet (rules change needed, see the report).
const { HttpsError } = require("firebase-functions/v2/https");
const { verifiedCaller, checkCid, cleanName, ownerMember, addAudit, ID_RE } = require("./callers");

async function confirmMemberName(db, { caller, data, nowMs = Date.now() }) {
  const { uid } = verifiedCaller(caller);
  const d = data || {};
  const cid = checkCid(d.cid);
  if (typeof d.uid !== "string" || !ID_RE.test(d.uid)) throw new HttpsError("invalid-argument", "Bad member id.");
  const newName = d.name == null ? null : cleanName(d.name);
  const ref = db.doc(`companies/${cid}/members/${d.uid}`);
  let finalName;
  await db.runTransaction(async (tx) => {
    const me = await ownerMember(tx, db, cid, uid);
    const s = await tx.get(ref);
    if (!s.exists) throw new HttpsError("not-found", "No such member.");
    const m = s.data();
    finalName = newName != null ? newName : (typeof m.name === "string" ? m.name : "");
    const patch = { nameConfirmed: true };
    if (newName != null) patch.name = newName;
    tx.update(ref, patch);
    addAudit(tx, db, cid, { by: me.name, byId: uid, type: "member", nowMs,
      what: newName != null && newName !== m.name
        ? `Name confirmed with a correction: "${m.name}" -> "${newName}".`
        : `Name confirmed: "${finalName}".` });
  });
  return { confirmed: true, name: finalName };
}

module.exports = { confirmMemberName };
