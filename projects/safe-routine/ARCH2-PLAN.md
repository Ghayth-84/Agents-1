# Architecture part 2 — build plan (Dec 2026)

Owner decisions for this plan: ROADMAP.md, "Architecture step" section (12 decisions, all accepted).

## Facts
- Live data today is in the claude.ai artifact database (`window.claude.use("db")`, started in
  `src/js/01-core-data/02-data-layer.js`). Preview uses MemDB (memory only). IndexedDB/localStorage hold only
  drafts and queues.
- The app already uses a Firestore-like API (doc/collection/get/add/where/orderBy/set/update/runTransaction,
  `snap.metadata.fromCache`) in about 58 places in 21 files. One adapter under it (adding `companies/{cid}/` to
  every path) keeps the screens almost unchanged.
- User-id fields to move to real login ids: byId, technicianId, supervisorId, techId, createdBy, and the writer
  part inside access-log ids.
- Everything up to A10 is built and tested on the local Firebase Emulator Suite (project id `demo-saferoutine`,
  no account needed). Java 21 is in the container.

## Layout
- `server/`: package.json (pinned dev tools), firebase.json, .firebaserc, `rules/NN-area.rules` joined by
  `server/build-rules.js` into `firestore.rules` (built file with `--check`), storage.rules, `tests/<area>.test.js`.
- The default app build stays byte-identical (the 57 tests and CI do not change). Server mode is a separate build.

## Server rules (each: one "allows the right thing" test and one "refuses the wrong thing" test)
- SR1 company separation (no reads/writes across companies; an admin cannot see if a person works elsewhere).
- SR2 technician gets only {id, name} of projects holding his own jobs (separate projectCards document).
- SR3 no project records for technicians; project notes for office roles + accountant; TL/dispatcher own scope.
- SR4 removed note text and old note versions never reach technicians (office-only history).
- SR5 office:true timeline lines kept from technicians and the accountant.
- SR6 JOB numbers from one counter (transaction, checked in the rule).
- SR7 creating a job with a fixed id is create-only.
- SR8 no new/moved job into a closed or inactive project; no closing a project with open jobs.
- SR9 only the owner sets reopenSeenAt.
- SR10 billing: owner, accountant, or a Solo on own work; locked once invoiced.
- SR11 access log, exactly the approved text in ROADMAP.md.
- SR12 add-only safety records (red tags, hazard reports, statements, audit log, events).
- SR13 photos per company; unlinked tag photos deleted only after 90 days (scheduled function).
- SR14 pledge acceptance create-only (who, when, text version).
- SR15 only the owner gives an extra role (logged); one active role; each record keeps its role.
- SR16 manager powers follow the owner's switches; owner-only items never given away; owner never locked out.
- SR17 punch records: original never changes, server time, nobody approves own hours.
- SR18 a technician reads customer contact details only inside the visit window and only for his own job.

## Steps (each reviewed and committed alone)
- S0 paper: DATA-MODEL.md, SERVER-RULES.md (SR id → ROADMAP source → test), new lawyer questions.
- S1 server/ scaffold, deny-all rule, one test proving the emulator starts.
- S2 helpers + company/membership/roles (SR1).
- S3-S8 in parallel (own .rules part + own test file each): S3 jobs (SR6, SR7, SR18); S4 projects (SR2, SR3, SR8,
  SR9, SR10); S5 notes/timeline (SR4, SR5); S6 access log (SR11); S7 safety records (SR12); S8 pledge/roles
  (SR14-SR16).
- S9 storage.rules + orphan-photo cleanup (SR13). S10 CI job for server tests + build-rules --check.
- A1 export all data (owner only; also works today). Can run alongside S1-S8.
- A2 server adapter + `build.js --server`. A3 real login + invite codes. A4 user-id migration tool (+ workspace id).
  A5 loading by role (queries the rules allow). A2-A5 in order (they share files).
- A6 pledge screen and A9 punch in/out (SR17) after A5. Then A7 roles, A8 office copy (File System Access API into
  a folder the owner picks), A10 PWA, A11 staging deploy + security review + pilot.

## What the owner must do, and when
- Now: nothing.
- Before A11: business Google account; two Firebase projects (staging, prod); Firestore + Storage in
  northamerica-northeast2 (Toronto, cannot be changed later); Blaze plan; budget alerts (no true hard cap — alert +
  a small function that turns billing off); email/password sign-in on; choose who deploys; allow the Firebase
  deploy hosts in this cloud environment.
- Before the pilot: lawyer answers (D4, D6, B9b, C1 and the new questions) and a pilot company.
- Before publishing: every CODE-RULES approval (unchanged rule).
