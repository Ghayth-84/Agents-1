/* ------------------------------ PREVIEW SEED (only when shared storage is unreachable) ------------------------------ */
function fakePhoto(label, hue){
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},35%,30%)"/><stop offset="1" stop-color="hsl(${hue+30},30%,14%)"/></linearGradient></defs><rect width="640" height="480" fill="url(#g)"/><rect x="200" y="110" width="240" height="260" rx="18" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="6"/><circle cx="320" cy="210" r="46" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="6"/><text x="320" y="430" font-family="Arial" font-size="30" fill="rgba(255,255,255,.75)" text-anchor="middle">${label}</text></svg>`;
  return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
}
/* The fixed example job ids (seedPreview). Real jobs get "job…" ids (uid("job")), so these never name a real job. */
const PV_SEED_JOB_IDS = new Set(["j1","j2","j3","j4","j5","j6","j7","j8","j9","j10","j11","j12","j13","j14","j15","j17","j18","j19","j20","j21"]);
async function seedPreview(){
  const at = (days, hours)=> new Date(Date.now()+days*DAY+(hours||0)*3600000).toISOString();
  const todayAt = h=>{ const d = new Date(); d.setHours(h, h%1?30:0, 0, 0); return d.toISOString(); };
  const put = (col, id, d)=> db.doc(col+"/"+id).set(d);
  const keepName = S.config.companyName && S.config.companyName!=="Your Company";
  await put("app","config", {seedVersion:2, companyName:keepName?S.config.companyName:"Northline Heating & Cooling (example)", activeTheme:S.config.activeTheme||"hvac", trades:["hvac","electrical"], paths:["gas","electrical","plumbing","nolicence"], theme:S.config.theme||"system",
    /* CR1: example company closing reminders (company habits, not code rules). */
    closeReminders:[{id:"cr_explain", text:"Explain the work to the customer", paths:["gas","electrical","plumbing","nolicence"], mode:"reminder"},{id:"cr_thermo", text:"Thermostat set back to the customer's setting", paths:["gas"], mode:"reminder"}],
    modules:{leakTest:S.config.modules.leakTest!==false, gps:!!S.config.modules.gps, skillPassport:S.config.modules.skillPassport!==false, techTasks:S.config.modules.techTasks!==false}, gpsPolicy:S.config.gpsPolicy});
  const users = {
    u_owner:{name:"Dana Whitfield", role:"owner", trade:"hvac", gasLicence:"G1", tssaCertNumber:"TEST-000101", address:"10 Example Ave, London, ON", credentials:[{name:"G1 Gas Technician", number:"TEST-000101", expires:at(400)}]},
    u_dispatch:{name:"Marcus Ibe", role:"dispatcher", trade:"hvac", gasLicence:"none", tssaCertNumber:"", address:"22 Sample St, London, ON", credentials:[]},
    u_super:{name:"Priya Nandan", role:"supervisor", trade:"hvac", gasLicence:"G2", tssaCertNumber:"TEST-000123", address:"35 Demo Cres, London, ON", credentials:[{name:"G2 Gas Technician", number:"TEST-000123", expires:at(300)},{name:"ODP", number:"", expires:""}]},
    u_tech1:{name:"Jordan Cole", role:"technician", trade:"hvac", gasLicence:"G2", tssaCertNumber:"TEST-000145", address:"48 Placeholder Rd, London, ON", credentials:[{name:"G2 Gas Technician", number:"TEST-000145", expires:at(41)},{name:"ODP", number:"", expires:""}]},
    u_tech2:{name:"Sam Reyes", role:"technician", trade:"electrical", gasLicence:"G3", tssaCertNumber:"TEST-000167", address:"57 Example Ave, London, ON", electricalLicence:{type:"309A Electrician (example)", number:"TEST-309-0001", expires:dKey(new Date(Date.now()+500*DAY))}, credentials:[{name:"309A Electrician", number:"", expires:at(500)},{name:"G3 Gas Technician", number:"TEST-000167", expires:at(600)}]},
    /* R29: no apprentice role. Alex Kim is a G3 technician (example data). */
    u_appr:{name:"Alex Kim", role:"technician", trade:"hvac", gasLicence:"G3", tssaCertNumber:"TEST-000178", address:"63 Sample St, London, ON", credentials:[{name:"G3 Gas Technician", number:"TEST-000178", expires:at(700)}]},
    u_acct:{name:"Farah Haddad", role:"accountant", trade:"hvac", gasLicence:"none", tssaCertNumber:"", address:"71 Demo Cres, London, ON", credentials:[]},
    /* Solo example (preview only): G2 with a made-up contractor registration (R27). */
    u_solo:{name:"Ryan Tate", role:"solo", trade:"hvac", gasLicence:"G2", tssaCertNumber:"TEST-000189", contractorProvince:"Ontario", contractorRegNumber:"TEST-REG-0001", address:"84 Sample St, London, ON", credentials:[{name:"G2 Gas Technician", number:"TEST-000189", expires:at(380)}]},
  };
  /* R34 (round 18): a no-licence-path handyman / cabinet maker without any licence (example). */
  users.u_handy = {name:"Chris Doyle", role:"technician", trade:"carpentry", gasLicence:"none", tssaCertNumber:"", address:"92 Example Ave, London, ON", credentials:[]};
  for (const [id,u] of Object.entries(users)) await put("users", id, Object.assign({active:true}, u));
  const custs = {
    c1:{name:"Nadia Ferreira", phone:"519-555-0134", email:"nadia.f@example.com", address:"142 Wharncliffe Rd, London, ON", accessNotes:"Side door. Dog in backyard."},
    c2:{name:"Colton Briar", phone:"519-555-0198", email:"colton.briar@example.com", address:"88 Adelaide St N, London, ON"},
    c3:{name:"Whitmore Property Group", phone:"519-555-0221", email:"ops@whitmoreprop.example.com", address:"310 Richmond St, London, ON", accessNotes:"Mechanical room key at front desk."},
    c4:{name:"Leila Mansour", phone:"519-555-0177", email:"leila.m@example.com", address:"27 Hyde Park Rd, London, ON"},
  };
  for (const [id,c] of Object.entries(custs)) await put("customers", id, c);
  const eq = {
    e1:{manufacturer:"Lennox", model:"ML196E", serial:"5F2201134", type:"Furnace", fuel:"Natural gas", inputBtuh:66000, filterSize:"16x25x1", installDate:"2021-03-11", warrantyUntil:"2031-03-11", siteCustomerId:"c1", qrStatus:"not_active"},
    e2:{manufacturer:"Carrier", model:"58TP", serial:"C9931-2087", type:"Furnace", fuel:"Natural gas", inputBtuh:80000, filterSize:"20x25x4", installDate:"2012-11-02", siteCustomerId:"c3", qrStatus:"not_active", notes:"Basement mechanical room, unit B."},
    e3:{manufacturer:"Square D", model:"QO130M200PC", serial:"SD-778213", type:"Electrical panel", fuel:"Electric", installDate:"2022-06-20", siteCustomerId:"c2", qrStatus:"not_active"},
    e4:{manufacturer:"Goodman", model:"GSZB4", serial:"GZ-2304551", type:"Heat pump", fuel:"Electric", refrigerant:"R-454B", installDate:"2024-05-14", warrantyUntil:"2034-05-14", siteCustomerId:"c4", qrStatus:"not_active"},
  };
  for (const [id,e] of Object.entries(eq)) await put("equipment", id, e);
  const jobs = {
    j1:{refNumber:"JOB-1001", customerId:"c1", siteAddress:custs.c1.address, scheduledAt:at(-14,-3), createdAt:at(-16), closedAt:at(-14,2), technicianId:"u_tech1", priority:"normal", requiredTrade:"hvac", jobType:"maintenance", status:"completed", equipmentId:"e1",
        leakTest:{status:"skipped", reason:"No gas connections opened", at:at(-14), by:"Jordan Cole"}, readings:{inletStatic:"7.0", manifold:"3.5", tempRise:"48", coAirFree:"12", leftSafe:true, limitsTested:true, savedBy:"Jordan Cole", savedAt:at(-14)}, review:{decision:"approved", by:"Priya Nandan", at:at(-14,2)}},
    j2:{refNumber:"JOB-1002", customerId:"c4", siteAddress:custs.c4.address, scheduledAt:todayAt(9), createdAt:at(-2), technicianId:"u_tech1", priority:"high", requiredTrade:"hvac", jobType:"installation", status:"working", equipmentId:"e4", leakTest:{status:"not_set"}},
    j3:{refNumber:"JOB-1003", customerId:"c2", siteAddress:custs.c2.address, scheduledAt:at(1,-2), createdAt:at(-1), technicianId:"u_tech2", priority:"normal", requiredTrade:"electrical", jobType:"repair", status:"assigned", equipmentId:"e3", leakTest:{status:"not_set"}},
    j4:{refNumber:"JOB-1004", customerId:"c1", siteAddress:custs.c1.address, scheduledAt:todayAt(8), createdAt:at(-1), technicianId:"u_appr", supervisorId:"u_super", supervisionType:"direct", priority:"emergency", requiredTrade:"hvac", jobType:"emergency", status:"completion_review", submittedAt:at(0,-1), equipmentId:"e1",
        leakTest:{status:"completed", result:"Pass — no leak detected", method:"Soap / bubble solution", notes:"All fittings after valve replacement, held 10 min.", at:at(0,-2), by:"Alex Kim"}, readings:{inletStatic:"7.1", inletDynamic:"6.8", manifold:"3.5", tempRise:"52", coAirFree:"18", flameUa:"3.2", limitsTested:true, ventingOk:true, coAlarm:true, leftSafe:true, savedBy:"Alex Kim", savedAt:at(0,-2)}},
    j5:{tasks:[{id:"t1",text:"Inspect venting and combustion air",source:"office",done:false,addedBy:"Marcus Ibe",at:at(-1)},{id:"t2",text:"Combustion test (CO air-free, O₂)",source:"office",done:false,addedBy:"Marcus Ibe",at:at(-1)},{id:"t3",text:"Check the red-tagged vent connector — has it been fixed?",source:"office",done:false,addedBy:"Priya Nandan",at:at(-1)}], refNumber:"JOB-1005", customerId:"c3", siteAddress:custs.c3.address, scheduledAt:todayAt(13.5), createdAt:at(-1), technicianId:"u_tech1", priority:"normal", requiredTrade:"hvac", jobType:"inspection", status:"assigned", equipmentId:"e2", leakTest:{status:"not_set"}},
    j6:{refNumber:"JOB-1006", customerId:"c3", siteAddress:custs.c3.address, scheduledAt:todayAt(16), createdAt:at(0,-1), technicianId:null, priority:"emergency", requiredTrade:"hvac", jobType:"emergency", status:"assigned", leakTest:{status:"not_set"}},
    j7:{refNumber:"JOB-1007", customerId:"c2", siteAddress:custs.c2.address, scheduledAt:at(-6,-4), createdAt:at(-8), closedAt:at(-6), technicianId:"u_tech2", priority:"normal", requiredTrade:"electrical", jobType:"repair", status:"completed", equipmentId:"e3", leakTest:{status:"skipped", reason:"Electrical work", at:at(-6), by:"Sam Reyes"}, readings:{voltage:"240.2", amperage:"31", polarity:true, leftSafe:true}, review:{decision:"approved", by:"Priya Nandan", at:at(-6)}},
    /* R34 (round 18): a no-licence-path job and a plumbing job (example). Jordan Cole has no plumbing licence recorded → warning. */
    j9:{refNumber:"JOB-1009", customerId:"c4", siteAddress:custs.c4.address, scheduledAt:todayAt(10), createdAt:at(-1), technicianId:"u_handy", teamId:"t_maint", priority:"normal", requiredTrade:"carpentry", jobType:"installation", status:"assigned", leakTest:{status:"not_set"},
        tasks:[{id:"t1",text:"Kitchen cabinet install — 6 upper, 4 lower",source:"office",done:false,addedBy:"Marcus Ibe",at:at(-1)},{id:"t2",text:"Level and fasten to studs",source:"office",done:false,addedBy:"Marcus Ibe",at:at(-1)},{id:"t3",text:"Fit doors and handles",source:"office",done:false,addedBy:"Marcus Ibe",at:at(-1)}]},
    j10:{refNumber:"JOB-1010", customerId:"c2", siteAddress:custs.c2.address, scheduledAt:at(2,1), createdAt:at(-1), technicianId:"u_tech1", teamId:"t_north", priority:"normal", requiredTrade:"plumbing", jobType:"repair", status:"assigned", leakTest:{status:"not_set"}},
    j8:{refNumber:"JOB-1008", customerId:"c4", siteAddress:custs.c4.address, scheduledAt:at(-27,-5), createdAt:at(-29), closedAt:at(-26), technicianId:"u_appr", supervisorId:"u_super", supervisionType:"direct", priority:"low", requiredTrade:"hvac", jobType:"inspection", status:"completed", sendBacks:1, equipmentId:"e4", leakTest:{status:"skipped", reason:"Inspection only", at:at(-27), by:"Alex Kim"}, readings:{leftSafe:true}, review:{decision:"approved", by:"Priya Nandan", at:at(-26)}},
  };
  /* Projects round P2: three example jobs in the open example project pj1 (units with made-up resident data). Electrical
     inspections by Sam Reyes (309A licence on file, Electrical crew), 8–9 days ahead, no overlap with his other example jobs.
     pj1 belongs to the North crew, so its Team Leader sees them only as "outside your teams" (Q11 a). A technician who already
     has example jobs this week is not used, so their "Up next" stays as before. */
  const dayAt = (d, h)=>{ const x = new Date(); x.setDate(x.getDate()+d); x.setHours(h, 0, 0, 0); return x.toISOString(); };
  const pjJob = (ref, unit, extra)=> Object.assign({refNumber:ref, customerId:"c3", siteAddress:`310 Richmond St, ${unit}, London, ON`, createdAt:at(-3), technicianId:"u_tech2", teamId:"t_elec", priority:"normal", requiredTrade:"electrical", jobType:"inspection", status:"assigned", leakTest:{status:"not_set"},
    projectId:"pj1", unitLabel:unit, residentName:null, residentPhone:null}, extra);
  jobs.j11 = pjJob("JOB-1011", "Unit 101", {scheduledAt:dayAt(8, 10), residentName:"Hana Okafor (example)", residentPhone:"519-555-0301"});
  jobs.j12 = pjJob("JOB-1012", "Unit 102", {scheduledAt:dayAt(8, 13), residentName:"Victor Lindqvist (example)", residentPhone:"519-555-0302"});
  jobs.j13 = pjJob("JOB-1013", "Unit 201", {scheduledAt:dayAt(9, 10)});
  /* Projects round P6: example jobs in the example projects pj3–pj6 (pj7, the Solo project, has no jobs — owner decision).
     Made-up units and residents (519-555-0321…0325). j14 is Chris Doyle's job today at 8:00 (before his j9 at 10:00, so it
     becomes his "Up next", inside the window: "Call resident"); j15 is outside the window. j17 / j18 are Jordan Cole's, 18–19
     days ahead (his "Up next" stays j2). j18 is on the Whitmore furnace e2, which has the open red tag hz1. pj5's jobs are closed. */
  const p6Job = (ref, pid, addr, unit, extra)=> Object.assign({refNumber:ref, customerId:"c3", siteAddress:`${addr}, ${unit}, London, ON`, createdAt:at(-5), technicianId:"u_handy", teamId:"t_maint", priority:"normal", requiredTrade:"carpentry", jobType:"repair", status:"assigned", leakTest:{status:"not_set"},
    projectId:pid, unitLabel:unit, residentName:null, residentPhone:null}, extra);
  jobs.j14 = p6Job("JOB-1014", "pj3", "55 Lakeview Dr", "Unit 3B", {scheduledAt:todayAt(8), residentName:"Grace Liu (example)", residentPhone:"519-555-0321"});
  jobs.j15 = p6Job("JOB-1015", "pj3", "55 Lakeview Dr", "Unit 4A", {scheduledAt:dayAt(4, 9), residentName:"Omar Said (example)", residentPhone:"519-555-0322"});
  jobs.j17 = p6Job("JOB-1017", "pj3", "55 Lakeview Dr", "Unit 2C", {scheduledAt:dayAt(18, 7), technicianId:"u_tech1", teamId:"t_north", requiredTrade:"hvac", jobType:"maintenance", residentName:"Daniel Osei (example)", residentPhone:"519-555-0323"});
  jobs.j18 = p6Job("JOB-1018", "pj4", "310 Richmond St", "Mechanical room", {scheduledAt:dayAt(19, 7), createdAt:at(-1, 2), technicianId:"u_tech1", teamId:"t_north", requiredTrade:"hvac", jobType:"inspection", equipmentId:"e2"});
  jobs.j19 = p6Job("JOB-1019", "pj5", "18 Elm Ct", "Unit 1", {scheduledAt:at(-20), createdAt:at(-22), closedAt:at(-20, 3), status:"completed", residentName:"Mei Tanaka (example)", residentPhone:"519-555-0324",
    leakTest:{status:"skipped", reason:"No gas work", at:at(-20, 2), by:"Chris Doyle"}, review:{decision:"approved", by:"Dana Whitfield", at:at(-20, 3)}});
  jobs.j20 = p6Job("JOB-1020", "pj5", "18 Elm Ct", "Unit 2", {scheduledAt:at(-19), createdAt:at(-22), closedAt:at(-19, 3), status:"completed",
    leakTest:{status:"skipped", reason:"No gas work", at:at(-19, 2), by:"Chris Doyle"}, review:{decision:"approved", by:"Dana Whitfield", at:at(-19, 3)}});
  jobs.j21 = p6Job("JOB-1021", "pj6", "40 Birch St", "Unit 12", {scheduledAt:dayAt(27, 8), createdAt:at(-6), residentName:"Ali Haddad (example)", residentPhone:"519-555-0325"});
  for (const [id,j] of Object.entries(jobs)) await put("jobs", id, j);
  const add = (p, d)=> db.collection(p).add(d);
  const ev = async (id, list)=>{ for (const e of list) await add(`jobs/${id}/events`, e); };
  await ev("j1", [{type:"created", at:at(-16), by:"Marcus Ibe"},{type:"status", status:"en_route", at:at(-14,-3.5), by:"Jordan Cole"},{type:"status", status:"working", at:at(-14,-2.8), by:"Jordan Cole"},{type:"status", status:"completion_review", at:at(-14,-1), by:"Jordan Cole"},{type:"status", status:"completed", note:"Approved and closed", at:at(-14,2), by:"Priya Nandan"}]);
  await ev("j2", [{type:"created", note:"Assigned to Jordan Cole", at:at(-2), by:"Marcus Ibe"},{type:"status", status:"en_route", at:at(0,-3), by:"Jordan Cole"},{type:"status", status:"arrived", at:at(0,-2.6), by:"Jordan Cole"},{type:"status", status:"working", at:at(0,-2.5), by:"Jordan Cole"}]);
  await ev("j4", [{type:"created", at:at(-1), by:"Marcus Ibe"},{type:"status", status:"working", at:at(0,-3), by:"Alex Kim"},{type:"status", status:"completion_review", at:at(0,-1), by:"Alex Kim"}]);
  /* Example teams (round 15): who each dispatcher / supervisor sees on the calendar. */
  await put("teams", "t_north", {name:"North crew (example)", memberIds:["u_tech1","u_appr"], managerIds:["u_super","u_dispatch"], active:true, createdAt:at(-30), createdBy:"Dana Whitfield"});
  await put("teams", "t_elec", {name:"Electrical crew (example)", memberIds:["u_tech2"], managerIds:["u_dispatch"], active:true, createdAt:at(-30), createdBy:"Dana Whitfield"});
  await put("teams", "t_maint", {name:"Maintenance crew (example)", memberIds:["u_handy"], managerIds:["u_dispatch"], active:true, createdAt:at(-30), createdBy:"Dana Whitfield"});
  /* Projects round P1: two example projects (one open, one closed). Round P2: jobs j11–j13 are in pj1 (j.projectId). */
  await put("projects", "pj1", {name:"Richmond Towers (example)", customerId:"c3", siteAddress:"310 Richmond St, London, ON", status:"open", active:true, billing:"project", billingAt:null, billingBy:null, billingById:null,
    notes:"Book the boiler room visit with the front desk a week ahead.", teamId:"t_north", createdAt:at(-5), createdBy:"Dana Whitfield", createdById:"u_owner", closedAt:null, closedBy:null, closedById:null});
  await put("projects", "pj2", {name:"Oxford St townhomes (example)", customerId:"c3", siteAddress:"Oxford St E, London, ON", status:"closed", active:true, billing:"job", billingAt:at(-40), billingBy:"Dana Whitfield", billingById:"u_owner",
    notes:"", teamId:"t_elec", createdAt:at(-45), createdBy:"Dana Whitfield", createdById:"u_owner", closedAt:at(-10), closedBy:"Dana Whitfield", closedById:"u_owner"});
  /* Projects round P6: more example projects (flat records, the field names of 12-projects.js / 12c-project-actions.js).
     pj3 open (billing per job, changed by the accountant), pj4 no team, reopened by the dispatcher (the owner has not tapped
     "Seen" yet), pj5 closed, pj6 inactive, pj7 the Solo user's own project (no jobs). The Audit log lines and the owner notice
     use the same wording as the real actions. */
  const pjBase = {customerId:"c3", siteAddress:null, status:"open", active:true, billing:"project", billingAt:null, billingBy:null, billingById:null, notes:"", teamId:null,
    createdAt:at(-10), createdBy:"Dana Whitfield", createdById:"u_owner", closedAt:null, closedBy:null, closedById:null};
  const pjMore = {
    pj3:{name:"Lakeview Condos (example)", siteAddress:"55 Lakeview Dr, London, ON", teamId:"t_maint", billing:"job", billingAt:at(-2), billingBy:"Farah Haddad", billingById:"u_acct",
      notes:"Units are booked through the property office (example).", createdAt:at(-6)},
    pj4:{name:"Whitmore boiler rooms (example)", siteAddress:"310 Richmond St, London, ON", createdAt:at(-20),
      reopenedAt:at(-1), reopenedBy:"Marcus Ibe", reopenedById:"u_dispatch", reopenReason:"The board asked for one more boiler check (example).", reopenRole:"dispatcher", reopenSeenAt:null, reopenSeenById:null},
    pj5:{name:"Elm Court duplexes (example)", siteAddress:"18 Elm Ct, London, ON", teamId:"t_maint", status:"closed", createdAt:at(-25), closedAt:at(-12), closedBy:"Dana Whitfield", closedById:"u_owner"},
    pj6:{name:"Birch St rowhouses (example)", siteAddress:"40 Birch St, London, ON", teamId:"t_maint", active:false, createdAt:at(-8),
      inactiveAt:at(-4), inactiveBy:"Marcus Ibe", inactiveById:"u_dispatch", inactiveReason:"Waiting for the condo board's approval (example)."},
    pj7:{name:"Hyde Park basement suites (example)", customerId:"c4", siteAddress:"27 Hyde Park Rd, London, ON", billing:"job", billingAt:at(-3), billingBy:"Ryan Tate", billingById:"u_solo",
      createdAt:at(-5), createdBy:"Ryan Tate", createdById:"u_solo"},
  };
  for (const [id,p] of Object.entries(pjMore)) await put("projects", id, Object.assign({}, pjBase, p));
  const pjAudit = (projectId, at0, by, byId, what)=> add("auditlog", {at:at0, by, byId, type:"project", projectId, what});
  await pjAudit("pj3", at(-2), "Farah Haddad", "u_acct", "Billing changed — Lakeview Condos (example): One invoice for the whole project → One invoice per job.");
  await pjAudit("pj4", at(-8), "Dana Whitfield", "u_owner", "Project closed — Whitmore boiler rooms (example): open → closed.");
  await pjAudit("pj4", at(-1), "Marcus Ibe", "u_dispatch", "Project reopened — Whitmore boiler rooms (example): closed → open (by the Dispatcher). Reason: The board asked for one more boiler check (example).");
  await pjAudit("pj5", at(-12), "Dana Whitfield", "u_owner", "Project closed — Elm Court duplexes (example): open → closed.");
  await pjAudit("pj6", at(-4), "Marcus Ibe", "u_dispatch", "Project made inactive — Birch St rowhouses (example): active → inactive. Reason: Waiting for the condo board's approval (example).");
  await pjAudit("pj7", at(-3), "Ryan Tate", "u_solo", "Billing changed — Hyde Park basement suites (example): One invoice for the whole project → One invoice per job.");
  /* The owner's notice after the dispatcher's reopen (the same fields as notifyOnce "pjro_…" writes; no project name). */
  await put("notifications", "pjro_seed1", {message:"A project was reopened by a dispatcher. Open it to see which one and why.", at:at(-1), readBy:[], fromId:"u_dispatch", toRole:"owner", projectId:"pj4", kind:"pjro", level:"none"});
  await add("jobs/j9/notes", {text:"Kitchen cabinet install. Cabinets delivered to the garage. Customer home after 9.", by:"Marcus Ibe", byId:"u_dispatch", at:at(-1)});
  await add("jobs/j10/notes", {text:"Kitchen faucet leaking at the base — replace the faucet.", by:"Marcus Ibe", byId:"u_dispatch", at:at(-1)});
  for (const id of ["j3","j5","j6","j7","j8","j9","j10","j11","j12","j13","j14","j15","j17","j18","j21"]) await ev(id, [{type:"created", at:jobs[id].createdAt, by:"Marcus Ibe"}]);
  for (const id of ["j19","j20"]){ const d = id==="j19" ? -20 : -19;
    await ev(id, [{type:"created", at:jobs[id].createdAt, by:"Marcus Ibe"},{type:"status", status:"en_route", at:at(d,-0.5), by:"Chris Doyle"},{type:"status", status:"working", at:at(d,0.2), by:"Chris Doyle"},{type:"status", status:"completion_review", at:at(d,2), by:"Chris Doyle"},{type:"status", status:"completed", note:"Approved and closed", at:at(d,3), by:"Dana Whitfield"}]); }
  await add("jobs/j1/notes", {text:"Annual maintenance. Cleaned flame sensor, replaced filter, combustion within spec.", by:"Jordan Cole", byId:"u_tech1", at:at(-14,-1.5)});
  await add("jobs/j1/media", {url:fakePhoto("Furnace — after", 210), category:"After", by:"Jordan Cole", byId:"u_tech1", at:at(-14,-1.4)});
  await add("jobs/j2/notes", {text:"Customer wants the outdoor unit on the east side, away from the bedroom window.", by:"Marcus Ibe", byId:"u_dispatch", at:at(-2)});
  await add("jobs/j2/notes", {text:"Line set run through the joist bay. Pad levelled. Pulling vacuum now.", by:"Jordan Cole", byId:"u_tech1", at:at(0,-1)});
  await add("jobs/j2/media", {url:fakePhoto("Outdoor unit — set", 195), category:"Before", by:"Jordan Cole", byId:"u_tech1", at:at(0,-1.2)});
  await add("jobs/j2/materials", {description:"3/8 x 3/4 line set, 25 ft", qty:1, unitCost:189.5, source:"Supplier purchase", status:"pending", by:"Jordan Cole", byId:"u_tech1", at:at(0,-1.5)});
  await add("jobs/j2/materials", {description:"Condensate pump", qty:1, unitCost:84, source:"Van stock", status:"clarify", clarifyMsg:"Was this from van stock or bought today? No receipt attached.", decidedBy:"Farah Haddad", decidedAt:at(0,-0.5), by:"Jordan Cole", byId:"u_tech1", at:at(0,-1.4)});
  await add("jobs/j2/help", {message:"The existing breaker is 20A but the install manual asks for 25A. OK to swap the breaker or wait for Sam?", by:"Jordan Cole", byId:"u_tech1", at:at(0,-0.7), status:"open"});
  await add("jobs/j4/notes", {text:"No heat. Gas valve failed — replaced with OEM part. Ran 3 cycles, all safeties tested.", by:"Alex Kim", byId:"u_appr", at:at(0,-1.6)});
  await add("jobs/j4/media", {url:fakePhoto("Gas valve — replaced", 15), category:"Issue found", by:"Alex Kim", byId:"u_appr", at:at(0,-1.7)});
  await add("jobs/j4/media", {url:fakePhoto("Rating plate", 240), category:"Nameplate", by:"Alex Kim", byId:"u_appr", at:at(0,-1.8)});
  await add("jobs/j4/materials", {description:"Gas valve (OEM)", qty:1, unitCost:212.4, source:"Supplier purchase", status:"approved", decidedBy:"Farah Haddad", decidedAt:at(0,-0.3), by:"Alex Kim", byId:"u_appr", at:at(0,-2)});
  await add("jobs/j7/notes", {text:"Replaced tripped 30A breaker for dryer circuit, torqued terminals.", by:"Sam Reyes", byId:"u_tech2", at:at(-6,-1)});
  await add("jobs/j7/media", {url:fakePhoto("Panel — after", 45), category:"After", by:"Sam Reyes", byId:"u_tech2", at:at(-6,-1)});
  await add("jobs/j8/notes", {text:"First-year inspection. Heat pump operating normally.", by:"Alex Kim", byId:"u_appr", at:at(-27)});
  await add("jobs/j8/media", {url:fakePhoto("Heat pump", 160), category:"After", by:"Alex Kim", byId:"u_appr", at:at(-27)});
  await put("hazards", "hz1", {jobId:null, equipmentId:"e2", customerId:"c3", hazardLevel:"not_immediate", description:"Vent connector corroded with visible gaps at the draft hood joint.", codeRef:"", gasShutOff:false, tagAffixed:true, userNoticeGiven:true, tssaNotified:false, distributorNotifiedAt:at(-9), writtenNoticeDue:at(5), status:"open", by:"Priya Nandan", byId:"u_super", at:at(-9)});
  await put("vanstock", "u_tech1", {items:[{id:"v1",name:"Teflon tape",status:"ok",at:at(-2)},{id:"v2",name:"Gas-rated pipe dope",status:"low",note:"1 can left",at:at(-1)},{id:"v3",name:"Flame sensors",status:"out",note:"need 3",at:at(-1)},{id:"v4",name:"Furnace filters 16x25x1",status:"ok",at:at(-3)},{id:"v5",name:"Leak detector solution",status:"ok",at:at(-3)}], updatedAt:at(-1)});
  await add("feedback", {category:"Idea", text:"Let us pick parts from a price list instead of typing them.", status:"New", by:"Jordan Cole", byId:"u_tech1", at:at(-3)});
  await add("notifications", {message:"New job JOB-1005 for you · today 1:30 PM.", toUser:"u_tech1", jobId:"j5", at:at(-1), readBy:[]});
  await add("notifications", {message:"Accounting has a question about “Condensate pump” on JOB-1002.", toUser:"u_tech1", jobId:"j2", at:at(0,-0.5), readBy:[]});
  await add("notifications", {message:"Alex Kim submitted JOB-1004 for review.", toRole:"managers", jobId:"j4", at:at(0,-1), readBy:[]});
  await add("notifications", {message:"Jordan Cole needs help on JOB-1002.", toRole:"supervisor", jobId:"j2", at:at(0,-0.7), readBy:[]});
}
/* "Reset to example data" (owner decision A-2): preview / demo mode ONLY. It replaces the in-memory example data (nothing
   is stored anywhere in preview). In live mode the button is never drawn and this function refuses. */
async function resetExampleData(){
  if (mode!=="preview" || PREVIEW_FALLBACK){ toast(PREVIEW_FALLBACK ? "The server couldn't be reached, so example data is shown. Reset isn't available — reload to try again." : "Reset is only available in preview mode. Real data is never reset here.", "bad"); return false; }
  if (!(await confirmBox("Reset to example data?", "This replaces everything in this preview (jobs, red tags, notes, photos, team) with the example data. Nothing is stored outside this preview.", "Reset", true))) return false;
  if (mode!=="preview" || PREVIEW_FALLBACK) return false;
  /* Round 1l S3: pending timeline entries of the old example data go first (before any wait), and work already running
     (PEND_GEN) can't put them back. */
  PEND_GEN++; HZ_IMMLOG.clear(); HZ_LATELOG.clear(); PEND_MOVED = ""; IMM_NID.clear(); IMM_LEGACY.clear();
  /* Round 2c: the notice state of the old example data goes too — the D12 queue, the "sent once" lists (memory and the
     overdue list on the phone), the pinned and opened notice ids (preview keys only; ids only). */
  [NOTE_OK, NOTE_MINE, NOTE_AT, NOTE_TRIED, NOTE_RETRY, NOTE_LOGGED, D12_REFUSED, ALERT_SIL, OPENED_RETRY, D12_TOLD, D12_OD_FIRST, LINE_REFUSED, PEND_CHK, PEND_OFFICE_FAIL, PEND_QUIET].forEach(m=>m.clear());
  NOTE_PIN_Q = 0; /* round 2f: the pinned-notice query runs again at once for the new example data */
  lsRemove(D12_KEY()); lsRemove(D12_OD_KEY()); lsRemove("sr_d12q_preview"); lsRemove("sr_d12od_preview"); lsRemove("sr_pinned_pendwarn_preview");
  try{ const ks = []; for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (k && /^sr_(pinned|opened)_preview_/.test(k)) ks.push(k); } ks.forEach(lsRemove); }catch(e){}
  NOTE_PIN.clear(); NOTE_PIN_FOR = ""; OPENED = new Set(); OPENED_FOR = "";
  axReset(); /* access log: the preview queue and the "done today" list belong to the old example data */
  const keepUser = S.userId;
  /* Only drafts made in preview for this example data are removed (never a real or older draft). */
  const pvJobs = new Set(S.jobs.map(x=>x.id)), pvHz = new Set(S.hazards.map(x=>x.id));
  db = new MemDB();
  S.config = JSON.parse(JSON.stringify(CONFIG0));
  Object.assign(S, {users:[], customers:[], equipment:[], jobs:[], feedback:[], notifications:[], consent:[], hazards:[], hzreports:[], teams:[], auditlog:[], projects:[], jobSub:{}, van:{}, loadErrors:[]});
  await seedPreview(); await loadAll();
  clearOverlays();
  /* Red tags kept on this phone for the old example data (preview drafts only): remove them too. Start again on the home screen. */
  /* Round 14d: also drafts with no mode (made before round 14c) whose job is one of the fixed example job ids. */
  rtDrafts(d=> (d.mode==="preview" && ((d.jobId && pvJobs.has(d.jobId)) || (d.hazardId && pvHz.has(d.hazardId))))
    || (!d.mode && !!d.jobId && PV_SEED_JOB_IDS.has(d.jobId)), true).forEach(d=>lsRemove(d.key));
  rtDrafts(d=> d.mode==="preview" && !!d.jobId && pvJobs.has(d.jobId), true, HZ_DRAFT).forEach(d=>lsRemove(d.key));
  /* Offline round 1: typing kept on this phone in preview mode (job form drafts, IndexedDB or its fallback) belongs to the old
     example data: removed too. Live-mode drafts are never touched. */
  await draftsClearMode("preview");
  /* Round 1k W2: pending timeline entries of the old example data (their phone copies went with the preview drafts above). */
  HZ_IMMLOG.clear(); HZ_LATELOG.clear(); pendLogNoteUpd();
  S.view = {tab:"dashboard", jobId:null, jobTab:"overview", equipmentId:null, customerId:null};
  if (keepUser && pickableUsers().some(u=>u.id===keepUser)) setUser(keepUser, true); else restoreUser();
  render(); scrollMainTop();
  toast("Example data restored.");
  return true;
}

boot();
