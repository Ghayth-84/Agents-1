// Step S5 tests: notes and timeline (companies/{cid}/jobs/{jobId}/notes, /noteHistory, /events, /officeEvents).
// SR4 (old note text office-side only), SR5 (office:true lines away from technicians and the accountant), SR19 (lost
// reason only in officeEvents), SR12 (timeline lines and note history are add-only). Every rule: "allowed" + "refused".
// Run with: npm test (local emulator, no Firebase account). Own emulator project id, so other files cannot wipe this data.
"use strict";
const { test, describe, before, after, beforeEach } = require("node:test");
const fs = require("fs");
const path = require("path");
const {
  initializeTestEnvironment,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where, writeBatch,
  serverTimestamp, Timestamp, deleteField,
} = require("firebase/firestore");

const PROJECT = "demo-saferoutine-notes";
const EMU = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
let env;

const H = 3600000;
const iso = (ms) => new Date(Date.now() + ms).toISOString();
const A = "companies/A";
const T0 = Timestamp.fromMillis(Date.now() - 2 * H);

const job = (extra) => Object.assign({
  refNumber: "JOB-1001", status: "assigned", customerId: "c1", siteShort: "Elm St, London", scheduledAt: iso(10 * H),
  createdAt: iso(-24 * H), createdBy: "Olga", createdById: "ownerA", technicianId: "techA", teamId: "t1",
  priority: "normal", requiredTrade: "hvac", jobType: "repair",
}, extra || {});

const SEED = {
  "companies/A": { name: "Company A", ownerUid: "ownerA" },
  "companies/B": { name: "Company B", ownerUid: "ownerB" },
  "companies/A/config/main": { companyName: "Company A", companyRules: { unassigned: "team" } },
  "companies/A/members/ownerA": { name: "Olga", role: "owner", active: true },
  "companies/A/members/dispA": { name: "Dina", role: "dispatcher", active: true },
  "companies/A/members/supA": { name: "Sami", role: "supervisor", active: true },
  "companies/A/members/dispOther": { name: "Dora", role: "dispatcher", active: true },
  "companies/A/members/techA": { name: "Tariq", role: "technician", active: true },
  "companies/A/members/tech2A": { name: "Tom", role: "technician", active: true },
  "companies/A/members/supTechA": { name: "Gus", role: "technician", active: true },
  "companies/A/members/acctA": { name: "Ann", role: "accountant", active: true },
  "companies/A/members/soloA": { name: "Sol", role: "solo", active: true },
  "companies/A/members/offTechA": { name: "Off", role: "technician", active: false },
  "companies/A/teams/t1": { name: "North", managerIds: ["dispA", "supA"], memberIds: ["techA", "tech2A", "supTechA"], active: true },
  "companies/A/teams/t2": { name: "South", managerIds: ["dispOther"], memberIds: ["techB"], active: true },
  "companies/A/jobs/jA": job(),
  "companies/A/jobs/jOther": job({ refNumber: "JOB-1003", technicianId: "techB", teamId: "t2" }),
  "companies/A/jobs/jClosed": job({ refNumber: "JOB-1009", status: "completed", closedAt: iso(-H) }),
  "companies/A/jobs/jSup": job({ refNumber: "JOB-1007", technicianId: "tech2A", supervisorId: "supTechA" }),
  "companies/A/jobs/jSolo": job({ refNumber: "JOB-1019", technicianId: "soloA", teamId: null, status: "working" }),
  // Notes: techA's note on jA (never edited), and one already edited once (histN 1) with its history doc.
  "companies/A/jobs/jA/notes/n_1": { text: "Flame sensor dirty", by: "Tariq", byId: "techA", at: T0 },
  "companies/A/jobs/jA/notes/n_2": { text: "New text", by: "Tariq", byId: "techA", at: T0, editedAt: T0, editedBy: "Tariq",
    editedById: "techA", histN: 1 },
  "companies/A/jobs/jA/noteHistory/n_2_1": { noteId: "n_2", n: 1, text: "Old text with gate code 1234", at: T0, by: "Tariq",
    byId: "techA", replacedAt: T0, replacedBy: "Tariq", replacedById: "techA", removed: false },
  "companies/A/jobs/jA/notes/n_d": { text: "Dina's note", by: "Dina", byId: "dispA", at: T0 },
  "companies/A/jobs/jSolo/notes/n_s": { text: "Solo note", by: "Sol", byId: "soloA", at: T0, editedAt: T0, editedBy: "Sol",
    editedById: "soloA", histN: 1 },
  "companies/A/jobs/jSolo/noteHistory/n_s_1": { noteId: "n_s", n: 1, text: "old", at: T0, by: "Sol", byId: "soloA",
    replacedAt: T0, replacedBy: "Sol", replacedById: "soloA", removed: false },
  // Timeline.
  "companies/A/jobs/jA/events/e1": { type: "status", at: T0, by: "Tariq", byId: "techA", status: "en_route" },
  "companies/A/jobs/jA/officeEvents/o1": { type: "edited", at: T0, by: "Dina", byId: "dispA", note: "Site address changed by Dina",
    addrFrom: "1 Old Rd", addrTo: "12 Elm St" },
  "companies/A/jobs/jSolo/officeEvents/o1": { type: "edited", at: T0, by: "Olga", byId: "ownerA", note: "Customer changed", office: true },
  "companies/A/jobs/jSolo/officeEvents/lost1": { type: "unsentlost", at: T0, by: "Olga", byId: "ownerA", reason: "Phone broken" },
  // S5 fix round (owner decisions): job moved from techA to tech2A (lastTechId techA); appliance eq1 on several jobs.
  "companies/A/jobs/jMoved": job({ refNumber: "JOB-1030", technicianId: "tech2A", lastTechId: "techA", equipmentId: "eq1" }),
  "companies/A/hazards/hz1": { jobId: "jMoved", byId: "techA", status: "tagged" },
  "companies/A/hazards/hz2": { jobId: "jMoved", byId: "tech2A", status: "tagged" },
  "companies/A/hazards/hzA": { jobId: "jA", byId: "techA", status: "tagged" },
  "companies/A/jobs/jEq1": job({ refNumber: "JOB-1031", equipmentId: "eq1" }),
  "companies/A/jobs/jEqT": job({ refNumber: "JOB-1032", technicianId: "tech2A", equipmentId: "eq1" }),
  "companies/A/jobs/jEqT2": job({ refNumber: "JOB-1033", technicianId: "tech2A", equipmentId: "eq1" }),
  "companies/A/jobs/jEq2": job({ refNumber: "JOB-1034", technicianId: "tech2A", equipmentId: "eq2" }),
  "companies/A/jobs/jNoEq": job({ refNumber: "JOB-1035", technicianId: "tech2A" }),
  // Review S5 P11: equipment records (DATA-MODEL section 2: equipment/{eqId}.siteCustomerId).
  "companies/A/equipment/eq1": { manufacturer: "Acme", siteCustomerId: "c1" },
  "companies/A/equipment/eq2": { manufacturer: "Acme", siteCustomerId: "c1" },
  "companies/A/jobs/jFake1": job({ refNumber: "JOB-1040", equipmentId: "eqFake" }),
  "companies/A/jobs/jFakeT": job({ refNumber: "JOB-1041", technicianId: "tech2A", equipmentId: "eqFake" }),
  "companies/A/jobs/jEqC2": job({ refNumber: "JOB-1042", customerId: "c2", equipmentId: "eq1" }),
  "companies/A/jobs/jEqC2b": job({ refNumber: "JOB-1043", customerId: "c2", equipmentId: "eq1" }),
  "companies/A/jobs/jEqTC2": job({ refNumber: "JOB-1044", technicianId: "tech2A", customerId: "c2", equipmentId: "eq1" }),
  // Solo as named supervisor on another technician's job (review S5 P6).
  "companies/A/jobs/jSoloSup": job({ refNumber: "JOB-1045", technicianId: "tech2A", supervisorId: "soloA" }),
  "companies/A/jobs/jSoloSup/noteHistory/n_x_1": { noteId: "n_x", n: 1, text: "old", at: T0, by: "Tom", byId: "tech2A",
    replacedAt: T0, replacedBy: "Tom", replacedById: "tech2A", removed: false },
  "companies/B/members/ownerB": { name: "Bob", role: "owner", active: true },
  "companies/B/jobs/j9": job({ technicianId: "techA" }),
};

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: {
      rules: fs.readFileSync(path.join(__dirname, "..", "firestore.rules"), "utf8"),
      host: EMU[0],
      port: Number(EMU[1]),
    },
  });
});
after(async () => { if (env) await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [p, data] of Object.entries(SEED)) await setDoc(doc(db, p), data);
  });
});

const as = (uid) => env.authenticatedContext(uid, { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore();
// Every "refused" test must be refused by a RULE, never by Firestore's 1000-expression limit (review S3 round 2).
async function deny(p) {
  try { await p; } catch (e) {
    const m = String((e && e.message) || e);
    if (/maximum of 1000/.test(m)) throw new Error("refused by the 1000-expression limit, not by a rule: " + m.slice(0, 300));
    if (/Service call error/.test(m)) throw new Error("refused by the document-read limit (10 per write, 20 per batch), not by a rule: " + m.slice(0, 300));
    if ((e && e.code) === "permission-denied" || /PERMISSION_DENIED|permission-denied/i.test(m)) return;
    throw e;
  }
  throw new Error("Expected request to fail, but it succeeded.");
}
const N = (db, j, id) => doc(db, `${A}/jobs/${j}/notes/${id}`);
const NH = (db, j, id) => doc(db, `${A}/jobs/${j}/noteHistory/${id}`);
const EV = (db, j, id) => doc(db, `${A}/jobs/${j}/events/${id}`);
const OE = (db, j, id) => doc(db, `${A}/jobs/${j}/officeEvents/${id}`);
const NOTE = (uid, extra) => Object.assign({ text: "Replaced filter", by: "X", byId: uid, at: serverTimestamp() }, extra || {});
const LINE = (uid, extra) => Object.assign({ type: "status", at: serverTimestamp(), by: "X", byId: uid, status: "en_route" }, extra || {});

// Edit (or remove) note `id` of job `j` as `uid`, with its history doc in the same batch.
// o: the note as stored before (for the history copy). opts: hist (fields replacing the history doc's), noHist, patch.
function editNote(uid, j, id, o, remove, opts) {
  const x = opts || {};
  const db = as(uid);
  const n = (o.histN || 0) + 1;
  const b = writeBatch(db);
  const patch = remove
    ? { removed: true, removedAt: serverTimestamp(), removedBy: "X", removedById: uid, histN: n, text: deleteField(),
        ...(o.attachments ? { attachments: deleteField() } : {}) }
    : { text: "Edited text", editedAt: serverTimestamp(), editedBy: "X", editedById: uid, histN: n };
  b.update(N(db, j, id), Object.assign(patch, x.patch || {}));
  if (!x.noHist) {
    const h = { noteId: id, n, text: o.text, at: o.editedAt || o.at, by: o.editedBy || o.by, byId: o.byId,
      replacedAt: serverTimestamp(), replacedBy: "X", replacedById: uid, removed: !!remove };
    if (remove && o.attachments) h.attachments = o.attachments;
    b.set(NH(db, j, `${id}_${n}`), Object.assign(h, x.hist || {}));
  }
  return b.commit();
}
const S = (p) => SEED[`${A}/jobs/${p}`];

// The "Mark as lost" pair (SR19): events line without the reason + officeEvents line with it, same id, one batch.
function lostPair(uid, j, id, opts) {
  const x = opts || {};
  const db = as(uid);
  const b = writeBatch(db);
  const base = { type: "unsentlost", at: serverTimestamp(), by: "Dina", byId: uid,
    note: "Work on Tariq's phone (not sent since ...) marked as lost by Dina", lostBy: "Tariq", lostById: "techA", lostAt: iso(-H) };
  if (!x.noEvent) b.set(EV(db, j, id), Object.assign({}, base, x.ev || {}));
  if (!x.noOffice) b.set(OE(db, j, id), Object.assign({}, base, { reason: "Phone broken on site" }, x.off || {}));
  return b.commit();
}

describe("SR1: company separation", () => {
  test("refused: the owner of company B reads or writes company A's notes and timeline", async () => {
    const db = as("ownerB");
    await deny(getDoc(N(db, "jA", "n_1")));
    await deny(getDocs(collection(db, `${A}/jobs/jA/events`)));
    await deny(setDoc(N(db, "jA", "n_x"), NOTE("ownerB")));
    await deny(setDoc(EV(db, "jA", "e_x"), LINE("ownerB")));
  });
  test("refused: a turned-off member reads notes", async () => {
    await deny(getDoc(N(as("offTechA"), "jA", "n_1")));
  });
});

describe("notes: read", () => {
  test("allowed: the technician on the job, the accountant and the office in scope read notes", async () => {
    await assertSucceeds(getDoc(N(as("techA"), "jA", "n_1")));
    await assertSucceeds(getDocs(collection(as("techA"), `${A}/jobs/jA/notes`)));
    await assertSucceeds(getDocs(collection(as("acctA"), `${A}/jobs/jA/notes`)));
    await assertSucceeds(getDoc(N(as("dispA"), "jA", "n_1")));
  });
  test("refused: another technician and an office person out of scope", async () => {
    await deny(getDoc(N(as("tech2A"), "jA", "n_1")));
    await deny(getDocs(collection(as("dispOther"), `${A}/jobs/jA/notes`)));
  });
});

describe("notes: create (can.note)", () => {
  test("allowed: technician on his job, office in scope, named supervisor, Solo on his own job", async () => {
    await assertSucceeds(setDoc(N(as("techA"), "jA", "n_a"), NOTE("techA")));
    await assertSucceeds(setDoc(N(as("dispA"), "jA", "n_b"), NOTE("dispA")));
    await assertSucceeds(setDoc(N(as("ownerA"), "jOther", "n_c"), NOTE("ownerA")));
    await assertSucceeds(setDoc(N(as("supTechA"), "jSup", "n_d2"), NOTE("supTechA",
      { supervision: { type: "Phone", supervisorId: "supTechA", supervisionType: "general" } })));
    await assertSucceeds(setDoc(N(as("soloA"), "jSolo", "n_e"), NOTE("soloA", { attachments: [{ url: "https://x/y.jpg" }] })));
    await assertSucceeds(setDoc(N(as("techA"), "jA", "n_f"), NOTE("techA", { text: "", attachments: [{ url: "https://x/z.jpg" }] })));
  });
  test("refused: accountant, another technician, office out of scope, closed job", async () => {
    await deny(setDoc(N(as("acctA"), "jA", "n_a"), NOTE("acctA")));
    await deny(setDoc(N(as("tech2A"), "jA", "n_a"), NOTE("tech2A")));
    await deny(setDoc(N(as("dispOther"), "jA", "n_a"), NOTE("dispOther")));
    await deny(setDoc(N(as("techA"), "jClosed", "n_a"), NOTE("techA")));
    await deny(setDoc(N(as("techA"), "jNone", "n_a"), NOTE("techA")));
  });
  test("refused: wrong writer, phone time, extra fields (versions), empty note", async () => {
    const db = as("techA");
    await deny(setDoc(N(db, "jA", "n_a"), NOTE("dispA")));
    await deny(setDoc(N(db, "jA", "n_a"), NOTE("techA", { at: iso(0) })));
    await deny(setDoc(N(db, "jA", "n_a"), NOTE("techA", { versions: [{ text: "x" }] })));
    await deny(setDoc(N(db, "jA", "n_a"), NOTE("techA", { removed: true })));
    await deny(setDoc(N(db, "jA", "n_a"), NOTE("techA", { text: "" })));
    await deny(setDoc(N(db, "jA", "n_a"), NOTE("techA", { supervision: { type: "x", other: 1 } })));
  });
});

describe("SR4: edit / remove a note moves the old text to noteHistory", () => {
  test("allowed: the author edits his note with the history doc in the same batch", async () => {
    await assertSucceeds(editNote("techA", "jA", "n_1", S("jA/notes/n_1"), false));
    await assertSucceeds(editNote("techA", "jA", "n_2", S("jA/notes/n_2"), false));
    await assertSucceeds(editNote("dispA", "jA", "n_d", S("jA/notes/n_d"), false));
  });
  test("allowed: the author removes his note: no text left on the note, the text is in the history", async () => {
    await assertSucceeds(editNote("techA", "jA", "n_1", S("jA/notes/n_1"), true));
    const d = (await getDoc(N(as("techA"), "jA", "n_1"))).data();
    if ("text" in d || d.removed !== true) throw new Error("removed note still holds text");
    const att = { text: "with photo", by: "Tariq", byId: "techA", at: T0, attachments: [{ url: "https://x/1.jpg" }] };
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), `${A}/jobs/jA/notes/n_p`), att));
    await assertSucceeds(editNote("techA", "jA", "n_p", att, true));
  });
  test("refused: edit with no history doc, a history doc alone, made-up history text, wrong number", async () => {
    const o = S("jA/notes/n_1");
    await deny(editNote("techA", "jA", "n_1", o, false, { noHist: true }));
    await deny(setDoc(NH(as("techA"), "jA", "n_1_1"), { noteId: "n_1", n: 1, text: o.text, at: o.at, by: o.by, byId: "techA",
      replacedAt: serverTimestamp(), replacedBy: "X", replacedById: "techA", removed: false }));
    await deny(editNote("techA", "jA", "n_1", o, false, { hist: { text: "something else" } }));
    await deny(editNote("techA", "jA", "n_1", o, false, { patch: { histN: 2 }, hist: { n: 2 } }));
    await deny(editNote("techA", "jA", "n_2", S("jA/notes/n_2"), false, { hist: { n: 1 }, patch: { histN: 1 } }));
  });
  test("refused: someone else edits or removes the note (office included)", async () => {
    await deny(editNote("dispA", "jA", "n_1", S("jA/notes/n_1"), false));
    await deny(editNote("ownerA", "jA", "n_1", S("jA/notes/n_1"), true));
  });
  test("refused: phone time, removed note keeping its text, versions[] kept, edit of a removed note, closed job", async () => {
    const o = S("jA/notes/n_1");
    await deny(editNote("techA", "jA", "n_1", o, false, { patch: { editedAt: iso(0) } }));
    await deny(editNote("techA", "jA", "n_1", o, true, { patch: { text: o.text } }));
    await deny(editNote("techA", "jA", "n_1", o, false, { patch: { versions: [{ text: o.text }] } }));
    await deny(editNote("techA", "jA", "n_1", o, false, { hist: { replacedAt: iso(0) } }));
    await deny(editNote("techA", "jA", "n_1", o, false, { hist: { removed: true } }));
    await assertSucceeds(editNote("techA", "jA", "n_1", o, true));
    let now; await env.withSecurityRulesDisabled(async (c) => { now = (await getDoc(doc(c.firestore(), `${A}/jobs/jA/notes/n_1`))).data(); });
    await deny(editNote("techA", "jA", "n_1", Object.assign({ text: "x" }, now), false));
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), `${A}/jobs/jClosed/notes/n_c`), o));
    await deny(editNote("techA", "jClosed", "n_c", o, false));
  });
  test("refused: removal whose history attachments differ from the note's; removal patch that keeps the attachments", async () => {
    const att = { text: "with photo", by: "Tariq", byId: "techA", at: T0, attachments: [{ url: "https://x/1.jpg" }] };
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), `${A}/jobs/jA/notes/n_p`), att));
    await deny(editNote("techA", "jA", "n_p", att, true, { hist: { attachments: [{ url: "https://x/other.jpg" }] } }));
    await deny(editNote("techA", "jA", "n_p", att, true, { hist: { attachments: null } }));
    await deny(editNote("techA", "jA", "n_p", att, true, { patch: { attachments: att.attachments } }));
  });
  test("refused: delete a note; change or delete a history doc (add-only)", async () => {
    await deny(deleteDoc(N(as("techA"), "jA", "n_1")));
    await deny(deleteDoc(N(as("ownerA"), "jA", "n_1")));
    await deny(updateDoc(NH(as("ownerA"), "jA", "n_2_1"), { text: "rewritten" }));
    await deny(deleteDoc(NH(as("ownerA"), "jA", "n_2_1")));
  });
});

describe("SR4: noteHistory read (old versions, removed text)", () => {
  test("allowed: owner, dispatcher / Team Leader in scope, accountant, Solo on his own job", async () => {
    await assertSucceeds(getDoc(NH(as("ownerA"), "jA", "n_2_1")));
    await assertSucceeds(getDocs(collection(as("dispA"), `${A}/jobs/jA/noteHistory`)));
    await assertSucceeds(getDoc(NH(as("supA"), "jA", "n_2_1")));
    await assertSucceeds(getDocs(collection(as("acctA"), `${A}/jobs/jA/noteHistory`)));
    await assertSucceeds(getDoc(NH(as("soloA"), "jSolo", "n_s_1")));
  });
  test("refused: the technician (even the author), a named supervisor with the technician role, office out of scope", async () => {
    await deny(getDoc(NH(as("techA"), "jA", "n_2_1")));
    await deny(getDocs(collection(as("techA"), `${A}/jobs/jA/noteHistory`)));
    await deny(getDocs(collection(as("supTechA"), `${A}/jobs/jSup/noteHistory`)));
    await deny(getDoc(NH(as("dispOther"), "jA", "n_2_1")));
    await deny(getDoc(NH(as("soloA"), "jA", "n_2_1")));
    // Review S5 P6: a Solo named as supervisor on another technician's job (the app shows a Solo only his own jobs).
    await deny(getDoc(NH(as("soloA"), "jSoloSup", "n_x_1")));
    await deny(getDocs(collection(as("soloA"), `${A}/jobs/jSoloSup/noteHistory`)));
  });
});

describe("timeline: events read", () => {
  test("allowed: technician on the job, accountant, office in scope", async () => {
    await assertSucceeds(getDocs(collection(as("techA"), `${A}/jobs/jA/events`)));
    await assertSucceeds(getDoc(EV(as("acctA"), "jA", "e1")));
    await assertSucceeds(getDoc(EV(as("supA"), "jA", "e1")));
  });
  test("refused: another technician, office out of scope", async () => {
    await deny(getDoc(EV(as("tech2A"), "jA", "e1")));
    await deny(getDocs(collection(as("dispOther"), `${A}/jobs/jA/events`)));
  });
});

describe("timeline: events create (create-only, server time)", () => {
  test("allowed: technician status line, office line, a line for another actor recorded by this device", async () => {
    await assertSucceeds(setDoc(EV(as("techA"), "jA", "r1"), LINE("techA", { techId: "techA" })));
    await assertSucceeds(setDoc(EV(as("dispA"), "jA", "moved_1"), LINE("dispA", { type: "moved", note: "Calendar: time (by Dina)", status: null })));
    await assertSucceeds(setDoc(EV(as("techA"), "jA", "immkept_r1"), LINE("ownerA", { type: "hazard", recordedBy: "Tariq",
      recordedById: "techA", eventAt: iso(-H), hzReportId: "r1", causeReportId: "r0", note: "Immediate hazard" })));
    await assertSucceeds(setDoc(EV(as("techA"), "jA", "paused_op1"), LINE("techA", { type: "paused", reason: "parts", site: "safe",
      eventAt: iso(0), status: null })));
    await assertSucceeds(setDoc(EV(as("techA"), "jClosed", "hz1"), LINE("techA", { type: "hazard", hazardId: "h1", status: null })));
  });
  test("allowed: a missing line added by hand by the office (D9)", async () => {
    await assertSucceeds(setDoc(EV(as("ownerA"), "jA", "immkept_r2"), LINE("techA", { type: "hazard", recordedBy: "Olga",
      recordedById: "ownerA", addedByHand: true, addedBy: "Olga", addedById: "ownerA", note: "x", status: null })));
  });
  test("refused: accountant, another technician, office out of scope, missing job", async () => {
    await deny(setDoc(EV(as("acctA"), "jA", "r1"), LINE("acctA")));
    await deny(setDoc(EV(as("tech2A"), "jA", "r1"), LINE("tech2A")));
    await deny(setDoc(EV(as("dispOther"), "jA", "r1"), LINE("dispOther")));
    await deny(setDoc(EV(as("techA"), "jNone", "r1"), LINE("techA")));
  });
  test("refused: phone time, another writer, wrong recorder, by hand from a technician, unknown field", async () => {
    const db = as("techA");
    await deny(setDoc(EV(db, "jA", "r1"), LINE("techA", { at: iso(0) })));
    await deny(setDoc(EV(db, "jA", "r1"), LINE("ownerA")));
    await deny(setDoc(EV(db, "jA", "r1"), LINE("ownerA", { recordedById: "dispA", recordedBy: "Dina" })));
    await deny(setDoc(EV(db, "jA", "r1"), LINE("techA", { addedByHand: true, addedBy: "Tariq", addedById: "techA" })));
    await deny(setDoc(EV(as("ownerA"), "jA", "r1"), LINE("techA", { recordedById: "ownerA", addedByHand: true, addedById: "dispA" })));
    await deny(setDoc(EV(db, "jA", "r1"), LINE("techA", { secret: "x" })));
    await deny(setDoc(EV(db, "jA", "r1"), LINE("techA", { type: "" })));
  });
  test("refused (SR5): office:true and the address change never go to events", async () => {
    await deny(setDoc(EV(as("ownerA"), "jA", "pjmv_1"), LINE("ownerA", { type: "edited", office: true, status: null })));
    await deny(setDoc(EV(as("dispA"), "jA", "r2"), LINE("dispA", { type: "edited", addrFrom: "1 Old Rd", addrTo: "12 Elm St" })));
  });
  test("refused (SR12): nobody changes or deletes a timeline line, the owner included; a fixed id is written once", async () => {
    await deny(updateDoc(EV(as("ownerA"), "jA", "e1"), { note: "changed" }));
    await deny(deleteDoc(EV(as("ownerA"), "jA", "e1")));
    await deny(setDoc(EV(as("techA"), "jA", "e1"), LINE("techA")));
    await deny(updateDoc(OE(as("ownerA"), "jA", "o1"), { note: "changed" }));
    await deny(deleteDoc(OE(as("ownerA"), "jA", "o1")));
  });
});

describe("owner decisions (S5 fix rounds): lines from the last technician and from a job of the same appliance", () => {
  const HZ = (hz, extra) => LINE("techA", Object.assign({ type: "hazard", status: null, note: "Red tag recorded after the job was reassigned/closed.", hazardId: hz }, extra || {}));
  // Appliance lines: only the keys the app writes (05-equipment.js:134, 06-redtag-page.js:939) plus viaJobId.
  const VIA = (uid, extra) => Object.assign({ type: "readings", at: serverTimestamp(), by: "X", byId: uid, viaJobId: "jEq1",
    note: "“Left in safe operating condition” cleared — red tag (same appliance, red tag on JOB-1031)" }, extra || {});
  test("allowed: the last technician writes the red-tag lines of HIS red tag on the moved job (06-redtag-page.js:721-723)", async () => {
    await assertSucceeds(setDoc(EV(as("techA"), "jMoved", "h1"), HZ("hz1")));
    await assertSucceeds(setDoc(EV(as("techA"), "jMoved", "h2"), HZ("hz1", { note: "Had to leave the site" })));
  });
  test("refused: last technician with another person's red tag, a red tag of another job, no / missing red tag, other line types", async () => {
    const db = as("techA");
    await deny(setDoc(EV(db, "jMoved", "h1"), HZ("hz2")));
    await deny(setDoc(EV(db, "jMoved", "h1"), HZ("hzA")));
    await deny(setDoc(EV(db, "jMoved", "h1"), HZ("hzNone")));
    await deny(setDoc(EV(db, "jMoved", "h1"), LINE("techA", { type: "hazard", status: null })));
    await deny(setDoc(EV(db, "jMoved", "h1"), LINE("techA", { type: "note", hazardId: "hz1" })));
    await deny(setDoc(OE(db, "jMoved", "h1"), HZ("hz1")));
  });
  test("refused: hazardId with a \"/\" pointing at another doc that has jobId + byId (hazards/hz1/updates/u1)", async () => {
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), `${A}/hazards/hzX/updates/u1`), { jobId: "jMoved", byId: "techA" }));
    await deny(setDoc(EV(as("techA"), "jMoved", "h1"), HZ("hzX/updates/u1")));
  });
  test("refused: a technician who is not the last technician; an office role who is the last technician (P4)", async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), `${A}/hazards/hzS`), { jobId: "jMoved", byId: "supTechA" });
      await setDoc(doc(c.firestore(), `${A}/jobs/jMovedD`), job({ refNumber: "JOB-1037", technicianId: "tech2A", lastTechId: "dispOther" }));
      await setDoc(doc(c.firestore(), `${A}/hazards/hzD`), { jobId: "jMovedD", byId: "dispOther" });
    });
    await deny(setDoc(EV(as("supTechA"), "jMoved", "h1"), LINE("supTechA", { type: "hazard", hazardId: "hzS", status: null })));
    await deny(setDoc(EV(as("dispOther"), "jMovedD", "h1"), LINE("dispOther", { type: "hazard", hazardId: "hzD", status: null })));
  });
  test("allowed: equipment / left-safe lines on another job of the same appliance and customer, through a job the writer may read", async () => {
    await assertSucceeds(setDoc(EV(as("techA"), "jEqT", "q1"), VIA("techA")));
    await assertSucceeds(setDoc(EV(as("techA"), "jEqT", "q2"), VIA("techA", { type: "equipment", equipmentId: "eq1", note: "Input rating changed" })));
  });
  test("refused: via a job he cannot read, via another appliance, target with no appliance, wrong equipmentId, no via, other types, accountant", async () => {
    const db = as("techA");
    const L = (extra) => VIA("techA", extra);
    await deny(setDoc(EV(db, "jEqT", "q1"), L({ viaJobId: "jEqT2" })));
    await deny(setDoc(EV(db, "jEqT", "q1"), L({ viaJobId: "jA" })));
    await deny(setDoc(EV(db, "jEq2", "q1"), L({ type: "equipment" })));
    await deny(setDoc(EV(db, "jNoEq", "q1"), L()));
    await deny(setDoc(EV(db, "jEqT", "q1"), L({ type: "equipment", equipmentId: "eq2" })));
    await deny(setDoc(EV(db, "jEqT", "q1"), L({ viaJobId: null })));
    await deny(setDoc(EV(db, "jEqT", "q1"), L({ viaJobId: "jNone" })));
    await deny(setDoc(EV(db, "jEqT", "q1"), L({ type: "status" })));
    await deny(setDoc(EV(db, "jEqT", "q1"), L({ type: "note" })));
    await deny(setDoc(OE(db, "jEqT", "q1"), L()));
    await deny(setDoc(EV(as("acctA"), "jEqT", "q1"), VIA("acctA")));
  });
  test("refused (P11): the appliance must be a real equipment record of the SAME customer on both jobs", async () => {
    const db = as("techA");
    // eqFake: no equipment record; both jobs carry it (a dispatcher can type any equipmentId on his own job).
    await deny(setDoc(EV(db, "jFakeT", "q1"), VIA("techA", { viaJobId: "jFake1" })));
    // via job of another customer, same appliance id
    await deny(setDoc(EV(db, "jEqT", "q1"), VIA("techA", { viaJobId: "jEqC2" })));
    // target of another customer than the equipment record
    await deny(setDoc(EV(db, "jEqTC2", "q1"), VIA("techA", { viaJobId: "jEqC2b" })));
  });
  test("refused: via job = the target itself; viaJobId with a \"/\" (a timeline line posing as a job); extra keys on a via line", async () => {
    const db = as("techA");
    await deny(setDoc(EV(db, "jEqT", "q1"), VIA("techA", { viaJobId: "jEqT" })));
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), `${A}/jobs/jEq1/events/fake`),
      { equipmentId: "eq1", customerId: "c1", technicianId: "techA" }));
    await deny(setDoc(EV(db, "jEqT", "q1"), VIA("techA", { viaJobId: "jEq1/events/fake" })));
    await deny(setDoc(EV(db, "jEqT", "q1"), VIA("techA", { status: null })));
    await deny(setDoc(EV(db, "jEqT", "q1"), VIA("techA", { recordedBy: "T", recordedById: "techA" })));
    await deny(setDoc(EV(db, "jEqT", "q1"), VIA("techA", { hazardId: "hz1" })));
  });
});

describe("SR5: officeEvents read", () => {
  test("allowed: owner, dispatcher and Team Leader in scope; Solo on his own job (not the lost reason)", async () => {
    await assertSucceeds(getDoc(OE(as("ownerA"), "jA", "o1")));
    await assertSucceeds(getDocs(collection(as("dispA"), `${A}/jobs/jA/officeEvents`)));
    await assertSucceeds(getDoc(OE(as("supA"), "jA", "o1")));
    await assertSucceeds(getDoc(OE(as("soloA"), "jSolo", "o1")));
    await assertSucceeds(getDocs(query(collection(as("soloA"), `${A}/jobs/jSolo/officeEvents`), where("type", "in", ["edited", "status"]))));
    await assertSucceeds(getDoc(OE(as("ownerA"), "jSolo", "lost1")));
  });
  test("refused: technician on the job, accountant, office out of scope, named supervisor with the technician role", async () => {
    await deny(getDoc(OE(as("techA"), "jA", "o1")));
    await deny(getDocs(collection(as("techA"), `${A}/jobs/jA/officeEvents`)));
    await deny(getDoc(OE(as("acctA"), "jA", "o1")));
    await deny(getDocs(collection(as("acctA"), `${A}/jobs/jA/officeEvents`)));
    await deny(getDoc(OE(as("dispOther"), "jA", "o1")));
    await deny(getDocs(collection(as("supTechA"), `${A}/jobs/jSup/officeEvents`)));
  });
  test("refused (SR19): Solo reads the lost-reason line, or lists without leaving it out", async () => {
    await deny(getDoc(OE(as("soloA"), "jSolo", "lost1")));
    await deny(getDocs(collection(as("soloA"), `${A}/jobs/jSolo/officeEvents`)));
  });
});

describe("SR5: officeEvents create", () => {
  test("allowed: address change by the office in scope, office:true line, Solo's own address change", async () => {
    await assertSucceeds(setDoc(OE(as("dispA"), "jA", "a1"), LINE("dispA", { type: "edited", note: "Site address changed by Dina",
      addrFrom: "1 Old Rd", addrTo: "12 Elm St", status: null })));
    await assertSucceeds(setDoc(OE(as("ownerA"), "jA", "pjmv_op1"), LINE("ownerA", { type: "edited", office: true, status: null })));
    await assertSucceeds(setDoc(OE(as("soloA"), "jSolo", "a2"), LINE("soloA", { type: "edited", addrFrom: "(empty)", addrTo: "1 Main", status: null })));
  });
  test("refused: technician, accountant, named supervisor with the technician role, office out of scope, phone time", async () => {
    await deny(setDoc(OE(as("techA"), "jA", "a1"), LINE("techA", { type: "edited" })));
    await deny(setDoc(OE(as("acctA"), "jA", "a1"), LINE("acctA", { type: "edited" })));
    await deny(setDoc(OE(as("supTechA"), "jSup", "a1"), LINE("supTechA", { type: "edited" })));
    await deny(setDoc(OE(as("dispOther"), "jA", "a1"), LINE("dispOther", { type: "edited" })));
    await deny(setDoc(OE(as("dispA"), "jA", "a1"), LINE("dispA", { type: "edited", at: iso(0) })));
  });
});

describe("SR19: the lost reason only in officeEvents", () => {
  test("allowed: the office in scope writes the pair (events line without reason + officeEvents line with it)", async () => {
    await assertSucceeds(lostPair("dispA", "jA", "lost_a"));
    await assertSucceeds(lostPair("ownerA", "jSolo", "lost_b"));
    // the technician sees the line, not the reason
    const d = (await getDoc(EV(as("techA"), "jA", "lost_a"))).data();
    if ("reason" in d) throw new Error("reason reached the technician");
  });
  test("refused: reason in the events line, office line without reason, one half alone, a different id", async () => {
    await deny(lostPair("dispA", "jA", "lost_a", { ev: { reason: "Phone broken" } }));
    await deny(lostPair("dispA", "jA", "lost_a", { off: { reason: "" } }));
    await deny(lostPair("dispA", "jA", "lost_a", { noOffice: true }));
    await deny(lostPair("dispA", "jA", "lost_a", { noEvent: true }));
    const db = as("dispA"); const b = writeBatch(db);
    b.set(EV(db, "jA", "lost_x"), { type: "unsentlost", at: serverTimestamp(), by: "Dina", byId: "dispA" });
    b.set(OE(db, "jA", "lost_y"), { type: "unsentlost", at: serverTimestamp(), by: "Dina", byId: "dispA", reason: "x" });
    await deny(b.commit());
  });
  test("refused (P3): a lone half whose other half was written EARLIER (not in this batch)", async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), `${A}/jobs/jA/officeEvents/lost_o`), { type: "unsentlost", at: T0, by: "Dina", byId: "dispA", reason: "old" });
      await setDoc(doc(c.firestore(), `${A}/jobs/jA/events/lost_e`), { type: "unsentlost", at: T0, by: "Dina", byId: "dispA" });
    });
    await deny(lostPair("dispA", "jA", "lost_o", { noOffice: true }));
    await deny(lostPair("dispA", "jA", "lost_e", { noEvent: true }));
  });
  test("refused: a technician or Solo marks work lost (LOST_ROLES = office roles)", async () => {
    await deny(lostPair("techA", "jA", "lost_a"));
    await deny(lostPair("soloA", "jSolo", "lost_a"));
  });
});

// COST GUARD: the HEAVIEST real app write of each route, one test each. Firestore stops a request after 1000 expressions;
// a later change that makes one of these too costly fails HERE. Margin (extra list elements added to the rule before the
// write fails), measured Dec 2026 (S5 fix round 2): appliance (via) route ~220, lost pair ~390, full events line ~460,
// last-technician red-tag line ~505, note removal ~590, its history doc ~770. The via route also makes the most document
// reads (member, target job, its team, via job, its team, equipment record); Firestore limits reads per write.
describe("COST GUARD: heaviest real app writes of notes / timeline stay under the 1000-expression limit", () => {
  // Worst case (S-auth): every member of company A was signed out once before (signOutAt older than the sign-in), so
  // authFresh takes its dearer branch on every member read.
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore(); const s = await getDocs(collection(db, `${A}/members`));
      for (const d of s.docs) await updateDoc(d.ref, { signOutAt: String(Math.floor(Date.now() / 1000) - 3600) });
    });
  });
  test("COST GUARD office line: Team Leader writes the 'Mark as lost' pair with every lost field (08-pause-resume.js:157)", async () => {
    await assertSucceeds(lostPair("supA", "jA", "lost_g", { ev: { eventAt: iso(0), recordedBy: "Sami", recordedById: "supA" },
      off: { eventAt: iso(0), recordedBy: "Sami", recordedById: "supA" } }));
  });
  test("COST GUARD events: dispatcher in scope, line added by hand with every optional field", async () => {
    await assertSucceeds(setDoc(EV(as("dispA"), "jA", "immkept_g"), LINE("techA", { type: "hazard", recordedBy: "Dina",
      recordedById: "dispA", addedByHand: true, addedBy: "Dina", addedById: "dispA", eventAt: iso(-H), note: "x", techId: "techA",
      hzReportId: "r1", causeReportId: "r0", hazardId: "h1", equipmentId: "e1", supervisorId: "supTechA", supervisionType: "direct",
      lostBy: "T", lostById: "techA", lostAt: iso(-H), reason: "parts", site: "safe", pausedAt: iso(-H), fromTechId: "techA", toTechId: "tech2A" })));
  });
  test("COST GUARD appliance route: Team Leader-scoped via job, the writer is an office person out of the target's scope", async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), `${A}/jobs/jEqO`), job({ refNumber: "JOB-1036", technicianId: "techB", teamId: "t2", equipmentId: "eq1" }));
    });
    await assertSucceeds(setDoc(EV(as("dispA"), "jEqO", "q9"), { type: "equipment", at: serverTimestamp(), by: "Dina", byId: "dispA",
      viaJobId: "jEq1", equipmentId: "eq1", note: "Input rating of Acme changed: 100000 → 80000 (while a red tag is open)" }));
  });
  test("COST GUARD notes: dispatcher in scope removes a note with attachments (history in the same batch)", async () => {
    const att = { text: "with photo", by: "Dina", byId: "dispA", at: T0, attachments: [{ url: "https://x/1.jpg" }], editedAt: T0,
      editedBy: "Dina", editedById: "dispA", histN: 3 };
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), `${A}/jobs/jA/notes/n_g`), att));
    await assertSucceeds(editNote("dispA", "jA", "n_g", att, true));
  });
});
