"use strict";
// confirmMemberName (owner decision 3, Dec 16 2026): a person who joined by invite typed his own name; the member doc
// keeps it as `name`, with `inviteName` (what the owner typed) and `nameConfirmed: false` (lib/invites.js). The owner
// confirms it here, optionally with a corrected name. Callable, data {cid, uid, name?} -> {confirmed: true, name}.
//   - caller: email verified, active member of cid working as owner (lib/callers.js);
//   - target: a member of cid (else not-found); name (when sent): 1-100 characters, trimmed;
//   - writes name (when sent) and nameConfirmed: true, and an audit line, in one transaction. rejoinedAt is NOT touched.
// Rejoin check (owner decision (i), Dec 19 2026): data {cid, uid, rejoinChecked: true} (no name) is the owner's separate
// button "Licence, TSSA and teams checked" for a removed person who came back (rejoinedAt, set by lib/invites.js): it
// removes rejoinedAt only (name / nameConfirmed untouched) and writes an audit line -> {checked: true} ({checked: true,
// already: true} when there was no rejoinedAt: nothing written). rejoinChecked together with a name: invalid-argument.
// nameConfirmed / inviteName / rejoinedAt are server-only in the rules (10-company.rules memberServerFields).
const { HttpsError } = require("firebase-functions/v2/https");
const { FieldValue } = require("firebase-admin/firestore");
const { verifiedCaller, checkCid, cleanName, ownerMember, addAudit, ID_RE } = require("./callers");

async function confirmMemberName(db, { caller, data, nowMs = Date.now() }) {
  const { uid, token } = verifiedCaller(caller);
  const d = data || {};
  const cid = checkCid(d.cid);
  if (typeof d.uid !== "string" || !ID_RE.test(d.uid)) throw new HttpsError("invalid-argument", "Bad member id.");
  if (d.rejoinChecked != null && d.rejoinChecked !== true) throw new HttpsError("invalid-argument", "Bad rejoinChecked.");
  if (d.rejoinChecked === true && d.name != null) throw new HttpsError("invalid-argument", "A name is not sent with the rejoin check.");
  const newName = d.name == null ? null : cleanName(d.name);
  const ref = db.doc(`companies/${cid}/members/${d.uid}`);
  if (d.rejoinChecked === true) {
    let already = false;
    await db.runTransaction(async (tx) => {
      const me = await ownerMember(tx, db, cid, uid, token);
      const s = await tx.get(ref);
      if (!s.exists) throw new HttpsError("not-found", "No such member.");
      const m = s.data();
      already = m.rejoinedAt == null;
      if (already) return;
      tx.update(ref, { rejoinedAt: FieldValue.delete() });
      addAudit(tx, db, cid, { by: me.name, byId: uid, type: "member", nowMs,
        what: `Rejoin checked (licence, TSSA and teams): "${typeof m.name === "string" ? m.name : d.uid}".` });
    });
    return already ? { checked: true, already: true } : { checked: true };
  }
  let finalName;
  await db.runTransaction(async (tx) => {
    const me = await ownerMember(tx, db, cid, uid, token);
    const s = await tx.get(ref);
    if (!s.exists) throw new HttpsError("not-found", "No such member.");
    const m = s.data();
    finalName = newName != null ? newName : (typeof m.name === "string" ? m.name : "");
    // rejoinedAt stays: only the separate rejoin check (above) ends that note (owner decision (i)).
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
