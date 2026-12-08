# Projects feature — build plan (Dec 2026)

Status: PLAN ONLY. Open questions Q1–Q18 wait for the owner. Spec: ROADMAP.md "Jobs and Projects".
Legal questions: legal/LAWYER-QUESTIONS.md B11–B13.

## Facts in the code that shape the plan
- Storage: `loadAll()` (01-core-data/02-data-layer.js) reads a fixed list of collections into `S.<name>`.
- Writes: `verifyWrite` compares top-level keys only; MemDB `update` is a shallow assign → no dotted keys; new fields
  must be top-level (flat). `createOnce`/`formCid` give one stable id per form slot (retry-safe).
- `pzTx` is the job read-modify-write (hard-wired to `jobs/`). Do NOT refactor it (pz1–pz5, cr1d/e depend on it).
  Projects get their own copy: `projTx` for `projects/{id}`.
- `isClosed(j)` = status completed only. Canceled jobs keep `j.canceled` until the cancel is closed.
- Permissions: `can.createJob` = owner, dispatcher, supervisor, solo. Team scope: `visibleJobs()` / `jobInScope` (A-3).
- Privacy: `custView` + `custWindowOpen` (24 h window); `streetCity()` strips house AND unit numbers before the window.
- "Left unsafe": `j.paused.site==="unsafe"` or `j.canceled.leave.state==="unsafe"`. Red tags: `jobHazards(j)`.
- Script order: 12-preview-seed.js ends with `boot()`. New code must be in a block BEFORE it, so:
  new `src/js/12-projects.js`, rename seed to `13-preview-seed.js`, update template.html + src/README.md.
- Tests that guard this area: pz1 (first 4 phone tabs), home2 (home tiles), t1/t3/t5 (job form, drafts, `#nj`),
  tp1–tp3 (privacy), trade, cal1*, r39, r39e. Do not touch seed job j10 (cr1* clone it).

## Data
- New collection `projects/{id}`: name, customerId (one paying customer), siteAddress|null, status open|closed,
  billing "project"|"job" (default project) + billingAt/By/ById, notes, teamId|null, created*/closed* stamps.
  No job-id arrays (membership lives on the job). Counts are computed, never stored. Audit lines via `auditAdd`.
- Job record, flat optional fields: projectId, unitLabel, residentName, residentPhone. siteAddress stays the unit's
  own full address.

## Screens
- Office Projects tab (position 5 or later; no home tile at first). List with search, Open/Closed/All chips, count
  pills: done / open / canceled / red tags / paused / left unsafe (red pills for the last two).
- Project page: header, actions (edit, add one job, add units, close/reopen, billing), unit list via `jobRow`.
- Job form: first choice "A single job (default) / Part of a project"; project select, unit label, resident fields;
  customer locked to the project's paying customer; fresh project-status read on save; all job rules unchanged.
- Add units (bulk): Unit 1..N or typed list; schedCheck for EVERY unit before writing anything; one stable id per
  unit (retry creates only missing units); consecutive JOB numbers; notices carry the job ref only; no resident data
  in bulk.
- Close: only when every job `isClosed`; fresh read of jobs before writing; never changes jobs.
- Billing: stored + logged; always editable now; Payments step 1 must add `invoicedAt` lock.
- Technicians: no Projects tab/page/list; job page chip "Project: name" (unit only inside the window); resident via
  new `resView(j)` with the same window rule; `custView` unchanged for non-project jobs.

## Rounds
P1 data + Projects list/create (test pj1) · P2 job in a project (pj2) · P3 add units (pj3) ·
P4 close / billing / reopen / move (pj4) · P5 technician view + resident privacy (pj5) · P6 example data + polish.
Each round: build, --check, targeted tests, full suite (4 shards), commit src/ + index.html together.

## Open product questions (owner decides) — agent's recommendation in brackets
Q1 who creates/edits/closes projects [owner, dispatcher, supervisor; Solo own] ·
Q2 move a job in/out later [yes, office, while job not closed, logged] ·
Q3 delete a project [never; only close] ·
Q4 reopen a closed project [owner, with reason, logged] ·
Q5 add units: date/technician [unassigned by default + option "start time + spacing, same technician"; jobs need a
date today, so "unassigned" needs a placeholder or a bigger change] ·
Q6 unit label before the window [hidden, like house/unit numbers today] ·
Q7 resident contact [office full; technician initials + resident Call button in the window; manager phone hidden] ·
Q8 billing [owner + accountant change; office sees] ·
Q9 project notes [office only] ·
Q10 project name in notices [no; job ref only; form hint: no names/unit numbers in project name] ·
Q11 cross-team projects [visible if any job in scope; counts only for own teams + "N more outside your teams"] ·
Q12 bulk limit [200] ·
Q13 unconfirmed cancel counts for close [no; only fully closed] ·
Q14 customer/resident view [nothing now; later item] ·
Q15 search [Projects page + global palette for office; Archive/Calendar filter later] ·
Q16 one trade per project [no, per job] ·
Q17 left-unsafe count [open jobs only] ·
Q18 home tile [no, menu only for now].
