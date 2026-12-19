"use strict";
// SR8 close part (step S4 "NOT BUILT" in 30-projects.rules): close a project only when none of its jobs is open.
// The Firestore rule keeps refusing every close from the app (projects_noOpenJobsProven is false); this server step
// (Admin SDK) is the only way to close a project.
//
// Same checks as the rule projects_closeOk, plus the job check:
//   - who: projects_editAs with my role from projects_roleOf (owner any; dispatcher / Team Leader a project of a team they
//     manage or a no-team project they created; Solo own projects). Copies in access.js.
//   - the project is open (status missing = open, as the rules); an inactive project may be closed and becomes active
//     (W6, 12c-project-actions.js:113: {status:"closed", active:true, ...}).
//   - written fields = the app's close write: status, active, closedAt (ISO text, like the app), closedBy (my name from my
//     member doc, max 100), closedById (me), and lastOp when the app sends an op id (retry check, review item 7).
//   - open job = a job of the company whose projectId is this project and whose status is not "completed"
//     (isClosed, src/js/01-core-data/04-lookups-permissions-pause.js:145). A canceled job is "completed" once the cancel
//     is closed (02-office-cancel.js:231, :335, :421); a cancel waiting for the technician is still open (as the app).
//   - the error lists the open jobs' numbers (refNumber, else the id) that I may read (jobs_canReadAs copy) and only a
//     COUNT of the others, like the app (pjOpenSplit / pjOpenText, 12c-project-actions.js:75-79, Q11 a).
// Everything is read and written in ONE Firestore transaction (project, my member doc, the project's jobs, team docs).

const { HttpsError } = require("firebase-functions/v2/https");
const { roleOf, projectEditAs, jobCanReadAs, isClosed, getF, cachedReader } = require("./access");
const { signedOutBefore } = require("./callers");

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

function openJobsText(numbers, outside) {
  const n = numbers.length + outside;
  const shown = numbers.slice(0, 10).join(", ") + (numbers.length > 10 ? "…" : "");
  return `${n} job(s) of this project ${n === 1 ? "is" : "are"} not closed yet`
    + (numbers.length ? ": " + shown : "")
    + (outside ? `${numbers.length ? " and" : " —"} ${outside} outside your teams` : "")
    + ". A project can close only when every job in it is closed (a canceled job waiting for the technician's"
    + " confirmation is not closed yet). Nothing was saved.";
}

// db = Admin Firestore. uid = the signed-in caller (from the callable's auth, never from the data). token = the caller's
// ID token claims (request.auth.token): a member signed out on every device (members/{uid}.signOutAt, signOutMember /
// setMemberState) is refused with a token from before that sign-out, as the rules refuse it (callers.js
// signedOutBefore; review W3, Dec 19 2026): permission-denied with details {reason: "signedOut"}.
// Returns { closed: true } or { closed: true, already: true } (a retry of the same op). Throws HttpsError.
async function closeProject(db, { uid, token, companyId, projectId, op, nowIso }) {
  if (typeof uid !== "string" || uid === "") throw new HttpsError("unauthenticated", "Sign in first.");
  if (typeof companyId !== "string" || !ID_RE.test(companyId)) throw new HttpsError("invalid-argument", "Bad company id.");
  if (typeof projectId !== "string" || !ID_RE.test(projectId)) throw new HttpsError("invalid-argument", "Bad project id.");
  if (op != null && (typeof op !== "string" || op.length < 1 || op.length > 100)) {
    throw new HttpsError("invalid-argument", "Bad op id.");
  }
  const co = db.doc(`companies/${companyId}`);
  const projectRef = co.collection("projects").doc(projectId);
  const memberRef = co.collection("members").doc(uid);

  return db.runTransaction(async (tx) => {
    const getTeam = cachedReader(async (t) => {
      const s = await tx.get(co.collection("teams").doc(t));
      return s.exists ? s.data() : null;
    });
    const getConfig = cachedReader(async () => {
      const s = await tx.get(co.collection("config").doc("main"));
      return s.exists ? s.data() : null;
    });
    const [memberSnap, projectSnap] = await Promise.all([tx.get(memberRef), tx.get(projectRef)]);
    const r = memberSnap.exists ? roleOf(memberSnap.data()) : "";
    // Not an active member, a missing project, or a project I may not edit: ONE answer, so the call never tells which
    // project ids exist (review S7).
    const denied = () => new HttpsError("permission-denied", "You can't close this project.");
    if (r === "") throw denied();
    // Before the project check, so a signed-out token never learns whether a project id exists.
    if (signedOutBefore(memberSnap.data(), token)) {
      throw new HttpsError("permission-denied", "You were signed out on every device. Sign in again.", { reason: "signedOut" });
    }
    if (!projectSnap.exists) throw denied();
    const p = projectSnap.data();
    if (!(await projectEditAs(uid, r, p, getTeam))) throw denied();

    const status = getF(p, "status", "open");
    if (status === "closed") {
      if (op != null && getF(p, "lastOp", null) === op) return { closed: true, already: true };
      throw new HttpsError("failed-precondition", "This project is already closed.");
    }
    if (status !== "open") throw new HttpsError("failed-precondition", "This project can't be closed from its current state.");

    const jobs = await tx.get(co.collection("jobs").where("projectId", "==", projectId));
    const open = jobs.docs.filter((d) => !isClosed(d.data()));
    if (open.length) {
      const numbers = [];
      let outside = 0;
      for (const d of open) {
        const j = d.data();
        if (await jobCanReadAs(uid, r, j, getTeam, getConfig)) {
          const ref = getF(j, "refNumber", null);
          numbers.push(typeof ref === "string" && ref !== "" ? ref : d.id);
        } else {
          outside += 1;
        }
      }
      numbers.sort();
      throw new HttpsError("failed-precondition", openJobsText(numbers, outside),
        { reason: "open-jobs", openCount: open.length, jobNumbers: numbers, outsideCount: outside });
    }

    const m = memberSnap.data();
    const name = typeof m.name === "string" ? m.name.slice(0, 100) : "";
    const patch = {
      status: "closed",
      active: true,
      closedAt: nowIso || new Date().toISOString(),
      closedBy: name,
      closedById: uid,
    };
    if (op != null) patch.lastOp = op;
    tx.update(projectRef, patch);
    return { closed: true };
  });
}

module.exports = { closeProject, openJobsText };
