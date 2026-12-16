"use strict";
// Server-side COPIES of Firestore rule functions (server/rules/*.rules). Keep them the same as the rules:
//   roleOf      = projects_roleOf      (30-projects.rules)
//   projectEditAs = projects_editAs    (30-projects.rules)  "who may edit (and so close) a project"
//   jobCanReadAs  = jobs_canReadAs     (20-jobs.rules, also copied in storage.rules as st_canReadAs)
// They work on plain data that the caller has already read (inside a transaction for the project close).
// Every "x.get('f', d)" of the rules becomes getF(x, 'f', d): a field that EXISTS with the value null stays null.

function getF(obj, key, dflt) {
  return obj != null && Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : dflt;
}
function listHas(v, x) {
  return Array.isArray(v) && v.includes(x);
}

// projects_roleOf(m): my active role, '' = not an active member or an activeRole I do not hold (SR15).
function roleOf(m) {
  if (m == null) return "";
  const a = getF(m, "activeRole", getF(m, "role", ""));
  return getF(m, "active", false) === true && (a === getF(m, "role", "") || listHas(getF(m, "roles", []), a)) ? a : "";
}

// teams: async (teamId) => team data or null (missing).
// projects_managed(cid, t): team t exists and I manage it.
async function projectManaged(uid, t, getTeam) {
  if (typeof t !== "string" || t === "") return false;
  const td = await getTeam(t);
  return td != null && listHas(getF(td, "managerIds", []), uid);
}

// projects_editAs(cid, r, p): owner any; dispatcher / Team Leader ("supervisor"): a project of a team they manage, or a
// no-team project they created; Solo: own projects.
async function projectEditAs(uid, r, p, getTeam) {
  if (r === "owner") return true;
  if (r === "solo") return getF(p, "createdById", null) === uid;
  if (r === "dispatcher" || r === "supervisor") {
    return getF(p, "teamId", null) != null
      ? projectManaged(uid, p.teamId, getTeam)
      : getF(p, "createdById", null) === uid;
  }
  return false;
}

// ---- jobs_canReadAs and its helpers (20-jobs.rules) ----
const ACTIVE_STATUSES = ["en_route", "arrived", "working"];
const tech = (j) => getF(j, "technicianId", null);
const isClosed = (j) => getF(j, "status", null) === "completed";
const hasCancel = (j) => { const c = getF(j, "canceled", null); return c != null && typeof c === "object" && !Array.isArray(c); };
const isOfficeCanceled = (j) => hasCancel(j) && getF(j.canceled, "office", false) === true;
const ocxPending = (j) => isOfficeCanceled(j) && getF(j.canceled, "state", null) === "awaiting_tech" && !isClosed(j);
const ocxTechId = (j) => tech(j) != null ? tech(j)
  : (getF(j, "lastTechId", null) != null ? j.lastTechId : getF(j.canceled, "techId", null));

async function teamManagedHas(uid, teamId, t, getTeam) {
  if (typeof teamId !== "string" || teamId === "") return false;
  const td = await getTeam(teamId);
  return td != null && listHas(getF(td, "managerIds", []), uid) && (t == null || listHas(getF(td, "memberIds", []), t));
}
async function teamScope(uid, j, getTeam, getConfig) {
  if (tech(j) != null) return teamManagedHas(uid, getF(j, "teamId", null), tech(j), getTeam);
  const cfg = await getConfig();
  const rules = cfg != null ? getF(cfg, "companyRules", {}) : null;
  const unassignedOffice = cfg != null && rules != null && typeof rules === "object" && getF(rules, "unassigned", "team") === "office";
  return unassignedOffice || teamManagedHas(uid, getF(j, "teamId", null), null, getTeam);
}
async function jobCanReadAs(uid, r, j, getTeam, getConfig) {
  if (r === "owner" || r === "accountant") return true;
  if (getF(j, "technicianId", null) === uid && (r === "technician" || r === "solo")) return true;
  if (getF(j, "supervisorId", null) === uid && r !== "" && r !== "accountant") return true;
  if (r !== "" && r !== "accountant" && ocxPending(j) && ocxTechId(j) === uid) return true;
  return (r === "dispatcher" || r === "supervisor") && teamScope(uid, j, getTeam, getConfig);
}

// A small read cache, so one team or config doc is read once per call.
function cachedReader(read) {
  const m = new Map();
  return (key) => { if (!m.has(key)) m.set(key, read(key)); return m.get(key); };
}

module.exports = { getF, roleOf, projectEditAs, jobCanReadAs, isClosed, cachedReader };
