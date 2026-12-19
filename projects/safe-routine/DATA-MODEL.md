# SafeRoutine — server data model (Architecture part 2, step S0)

Status: **paper draft for the owner to approve** (ROADMAP "Architecture step": "data model on paper (owner approves)").
Nothing here is built. Plan: `ARCH2-PLAN.md`. Server rules SR1–SR26: `SERVER-RULES.md`.

How this file was made: every collection and field below was found in `src/js` (search for `db.doc(`, `db.collection(`,
`writeDoc`, `createOnce`, `createDocR`, `addDoc`, `notifyOnce`, and the example data in `src/js/13-preview-seed.js`).
A document or field the app does NOT have today is marked **NEW**. Anything not decided is marked **Open question**.

## 1. Rules for every stored record (ROADMAP "Architecture step", owner answers)
- Plain data only: strings, numbers, true/false, null, lists, maps. No Firebase-only types (no Timestamp, GeoPoint,
  DocumentReference) inside stored records. Times are ISO text (`now()` gives `2026-12-11T14:03:00.000Z`) as today.
- All app code talks to ONE storage layer (the adapter, step A2). The adapter adds `companies/{cid}/` in front of every
  path below, so the screens keep using `jobs/...`, `users/...` and so on.
- Every collection can be exported as plain JSON (step A1), so a move to another backend only rewrites the adapter.
- One exception, for server time (SR11, SR17, SR20): a Firestore Timestamp is allowed ONLY in server-time fields, written
  through the adapter. The app layer and the export see plain ISO text (the adapter converts). Decided (Claude,
  technical) — see section 4, D2.

## 2. Paths

Legend: "SR" = server rule in `SERVER-RULES.md`. "NEW" = not in the app today.
`{cid}` = company (workspace) id. `{uid}` = the sign-in user id (Firebase Auth uid, has no "_").

### Outside any company
| Path | Fields | SR |
|---|---|---|
| `userCompanies/{uid}` **NEW** | `companies: {<cid>: {role, active}}` — which workspaces this person may open (phone workspace switch). Paused / removed (setMemberState, Dec 19 2026): `{role, active: false, state: "paused" \| "left", at, name}` (name = the company name for the screen on his phone). | SR1 (only the person reads it; no company can read it) |

### `companies/{cid}` (the workspace)
| Path | Fields (today) | SR |
|---|---|---|
| `companies/{cid}` **NEW** | `name`, `ownerUid`, `createdAt`, `region` ("northamerica-northeast2"), `status`. | SR1, SR16 (owner-only items) |
| `config/main` (today `app/config`) | `companyName`, `activeTheme`, `trades[]`, `paths[]`, `theme`, `modules{leakTest,gps,skillPassport,techTasks}`, `gpsPolicy{enabled,scope,activeJobOnly,notes}`, `companyRules{...}`, `closeReminders[{id,text,paths[],mode,...}]`, `kbReviewed`, `seedVersion` (example data only). Written by `writeConfig` (`01-core-data/02-data-layer.js:438`). **NEW**: `managerPowers{<power>: true/false}` (SR16); `pledgeVersion` (whole number 1-1000000, only goes up) and `pledgeTextHash` (text, SHA-256 hex of the pledge text) (SR14). | SR1, SR14, SR16, SR22 |
| `members/{uid}` (today `users/{id}`) — public card, every active member reads it; ONLY these field names are allowed (whitelist) | `name`, `role` (owner, dispatcher, supervisor = "Team Leader", technician, accountant, solo), `trade`, `gasLicence` (the level), `skillsSignOffs[{taskType,at,byId,byName}]`, `supervisorId` (these four are work qualifications read by scheduling checks — public, owner decision (ROADMAP, Server rules step S2)), **NEW** `tssaOnFile` (true/false: a TSSA number is recorded; the number stays private — owner decision (ROADMAP, Server rules step S2)), `active`, `createdAt`, `setupOwner`, `setupDuplicateOf` (a user id). Doc id becomes the sign-in uid (A4). **NEW**: `roles[]` (extra roles the owner gave), `activeRole` (SR15), `roleLogId` (the roleLog entry of the last role change), `phone` (the app stores no person phone today), team id(s) if the team is ever stored on the person (today it is `teams.memberIds`), `signOutAt` (owner signs out a lost phone). **NEW (Dec 19 2026, Pause / Remove a worker)**: `memberState` ("paused" / "left"; missing = normal), `memberStateAt` (ISO), `memberStateBy` (owner uid) — server-only, written by setMemberState; the app can never change `active` (only setMemberState). `rejoinedAt` (ISO; a removed member came back with a new invite: "check licence, TSSA and teams" until the owner confirms the name) — server-only, written by redeemInvite, removed only by the owner's "Licence, TSSA and teams checked" (confirmMemberName with rejoinChecked, owner decision i, Dec 19 2026). Remove takes the person off `teams.memberIds` / `managerIds`; a rejoin clears `teamId`, `teamIds`, `supervisorId`, `skillsSignOffs`, `setupDuplicateOf` (owner decision g, Dec 19 2026). **NEW (owner decision, ROADMAP "Server rules, step S2 (owner, Dec 2026)")**: any other field is refused (personal fields go to `private/main`). | SR1, SR15, SR16 |
| `members/{uid}/private/main` **NEW (owner decision, ROADMAP "Server rules, step S2 (owner, Dec 2026)")** | Personal fields moved out of the member doc: `email` (the login email is in Firebase Auth anyway, step A3), `address`, `tssaCertNumber`, `credentials[{name,number,expires,type}]`, `electricalLicence{type,number,expires}`, `plumbingLicence{type,number,expires}`, `contractorProvince`, `contractorRegNumber`, `inviteCode` (NEW). Read: the owner(s), the person himself, the manager only when the owner allows it (General manager role, not built). Write: owner only. Other people's checks read the public `tssaOnFile` flag, not the number (server/README question 8, decided). | SR1, SR16 |
| `members/{uid}/roleLog/{id}` **NEW** | `at`, `byId`, `role`, `change` ("given" / "taken" for an extra role; "main" for a main-role change, then also `from` = the old main role — owner decision, ROADMAP "Server rules, step S2 (owner, Dec 2026)"; "create" when the member is added — Claude, from that decision; "rejoin" (+ `from` = his old role) when a removed member comes back with a new invite — written by the server only, Dec 19 2026), add-only. | SR15 |
| `teams/{teamId}` | `name`, `memberIds[]`, `managerIds[]`, `active`, `createdAt`, `createdBy` (a NAME, not an id). | SR1, SR3 (Team Leader / dispatcher scope) |
| `customers/{custId}` | `name`, `phone`, `email`, `address`, `accessNotes`, `createdAt`. | SR1, SR25 (technicians never read this path — they get the per-job copy in the job contact split) |
| `equipment/{eqId}` | `manufacturer`, `model`, `serial`, `type`, `fuel`, `inputBtuh`, `filterSize`, `refrigerant`, `installDate`, `warrantyUntil`, `siteCustomerId`, `notes`, `qrStatus`, `qrToken`, `ratingChanges[]`. | SR1 |
| `consent/{id}` | `type` ("qr_activation"), `equipmentId`, `policyVersion`, `at`, `by` (NAME only, no id), plus the signature fields from the QR form (`05-equipment.js:220`). | SR1 (Open question: add-only like SR12?) |
| `jobs/{jobId}` | see 2.1 | SR1, SR3, SR6, SR7, SR8, SR18, SR21, SR23, SR26 |
| `jobs/{jobId}/contact/main` **NEW** | see 2.1 | SR18, SR26 |
| `jobs/{jobId}/contact/phone` **NEW** | see 2.1 | SR18, SR26 |
| `jobs/{jobId}/unsent/{uid__device}` **NEW** | today the job field `unsentOn` (map); moved out so each person writes only his own entry (Claude, technical, S3 review) | SR6 |
| `jobs/{jobId}/statusLog/{id}` **NEW** | see 2.1 | SR6, owner decision (ROADMAP "Server rules, step S3 jobs") |
| `jobs/{jobId}/events/{id}` (timeline) | see 2.2 | SR5, SR12 |
| `jobs/{jobId}/officeEvents/{id}` **NEW** | see 2.2 | SR5, SR12 |
| `jobs/{jobId}/notes/{noteId}` | see 2.3 | SR4 |
| `jobs/{jobId}/noteHistory/{noteId}_{n}` **NEW** | see 2.3 | SR4 |
| `jobs/{jobId}/statements/{id}` **NEW** | see 2.4 | SR12 |
| `jobs/{jobId}/media/{id}` | `url`, `assetId`, `category`, `caption`, `contentType`, `at`, `by`, `byId`. | SR1, SR13 |
| `jobs/{jobId}/materials/{id}` (expenses) | `description`, `qty`, `unitCost`, `source`, `status` (pending / approved / clarify / ...), `clarifyMsg`, `reply`, `repliedAt`, `decidedBy` (NAME only), `decidedAt`, receipt fields, `by`, `byId`, `at`. | SR1, SR10 (lock once invoiced — Deferred, see 2.6) |
| `jobs/{jobId}/help/{id}` | `message`, `attachments[]`, `status` (open / resolved), `response`, `resolvedBy` (NAME only), `resolvedAt`, `by`, `byId`, `at`. | SR1 |
| `projects/{projectId}` | see 2.5 | SR1, SR3, SR8, SR9, SR10 |
| `projectCards/{projectId}` **NEW** | `name` (always the project's name after the batch), `techIds[]` (up to 300 user ids: technicians and named supervisors of the project's jobs; internal ids only; who may read this card), `lastJobId` (id of the last job whose write updated the card; when it changes it must name a job in this project after the write). Only `{id, name}` is shown. No delete. | SR2 |
| `counters/jobNumber` **NEW** | `next` (whole number), `updatedAt`. | SR6 |
| `hazards/{hzId}` (red tags) | see 2.4 | SR12, SR13, SR25 |
| `hazards/{hzId}/updates/{id}` **NEW** | see 2.4 | SR12 |
| `hazards/{hzId}/contact/main` **NEW** | see 2.4 | SR25 |
| `hzreports/{repId}` (hazard reports) | see 2.4 | SR12, SR25 |
| `hzreports/{repId}/updates/{id}` **NEW** | see 2.4 | SR12 |
| `hzreports/{repId}/contact/main` **NEW** | see 2.4 | SR25 |
| `auditlog/{id}` | `at`, `by`, `byId`, `type` ("project", "job_lock_override", ...), `projectId`, `jobId`, `what`. Written only with `addDoc` (`11-calendar-teams/01-scheduling-rules-save.js:292`). | SR12 |
| `accesslog/{axId}` | see 2.7 | SR11 |
| `keptSafety/{uid}__{draftKey}` **NEW (Dec 19 2026, owner decision h)** | A red tag / hazard report kept on a worker's phone for a job that is no longer his, sent to the office: `at`, `jobId`, `jobRef`, `byId`, `by`, `kind` ("redtag" / "hzreport"), `draftAt`, `description`, `immediate`, `recordJson`, `leaveJson`, `hazardId`, `fromReportId`, `followUpOf`, `texts[]`, `files[]` (meta), `links[]`, `itemsDropped`, `status` ("open" / "attached"), `resolvedAt`, `resolvedBy`, `resolvedById`; sub `files/{n}` {`url`} (one data URL). Server-only (callables sendKeptSafety / keptSafetyOffice); no client rules. | SR1 |
| `notifications/{id}` | `message`, `at`, `readBy[]` (user ids), `fromId`, `byId`, `toUser`, `toRole`, `notTo[]` (user ids), `teamIds[]`, `jobId`, `projectId`, `hzReportId`, `causeReportId`, `kind`, `level`, `pend`, `silencedBy[]` (user ids), `silencedAt{<userId>: time}`; on the "pendwarn" notice also `resolvedAt`, `resolvedBy`, `resolvedById`, `resolvedHow` (written by `noticeMergeWrite`, `04-job-detail/05-safety-notices-hazard-cards-removal.js:252-255`). | SR1 (no SR for "who may read / mark read" yet — gap) |
| `vanstock/{uid}` | doc id = the user id; `items[{id,name,status,note,at}]`, `updatedAt`, `updatedBy`, `updatedById`. | SR1 (no SR yet — gap) |
| `feedback/{id}` | `category`, `text`, `status`, `by`, `byId`, `at`. | SR1 |
| `pledges/{uid}_{version}` **NEW** | `uid`, `version` (text version id), `acceptedAt` (server time), `textHash`. Create-only. | SR14 |
| `punches/{id}` **NEW** | `uid`, `kind` ("in" / "out" / break), `phoneAt` (phone clock), `serverAt` (server time), `location` (only at the moment of punch — lawyer D4), `status`. Original never changes. | SR17 |
| `punches/{id}/changes/{id}` **NEW** | `at`, `byId`, `newTime`, `reason`, `approvedById`. Add-only; `approvedById` never equals the punch `uid`. | SR17 |
| `invoices/{id}` **NEW, later** (Payments step 1) | Not designed yet. Billing lock (SR10) needs the "invoiced" mark from here. | SR10 (lock part Deferred) |

Storage (files) — `companies/{cid}/files/...` **NEW** (today: claude.ai `assets.upload`, `01-core-data/03-offline-drafts.js:438`).
SR13. Gap: when the file service fails, the app stores the photo INSIDE the record as a `data:` text up to ~700 KB
(`01-core-data/03-offline-drafts.js:445`). On the server this must move to Storage (a Firestore record max is 1 MiB).

### 2.1 Jobs and the contact split (SR18)
`jobs/{jobId}` today (`04-job-detail/02-job-form-readings.js:475`, seed `13-preview-seed.js:47`): `refNumber`, `status`,
`customerId`, `siteAddress`, `scheduledAt`, `durationMin`, `tz`, `createdAt`, `createdBy` (NAME), `technicianId`,
`lastTechId`, `teamId`, `supervisorId`, `supervisionType`, `requiredTrade`, `requiredLicence`, `firstActivation`, `g3Task`,
`priority`, `jobType`, `equipmentId`, `projectId`, `unitLabel`, `residentName`, `residentPhone`, `tasks[]` (each:
`id,text,source,done,addedBy,addedById,doneBy,doneById,doneAt,skipped,skippedBy,skippedById,history[]`), `leakTest{}`,
`leakHistory[]`, `readings{... leftSafe, leftSafeBy, leftSafeById, leftSafeRemovedIds, savedBy, savedAt}`, `gasRecords`,
`arrivedAt`, `onSiteAt`, `submittedAt`, `submittedBy`, `submittedById`, `closedAt`, `review{decision,by,byId,at,
selfApproved,solo,overrideReason,overrideItems}`, `sendBacks`, `paused{... byId, handAt}`, `lastPause{... resumedById}`,
`forwarded{by,byId,toId,to,at,op,note,fromId}`, `canceled{... byId, techId, ack{byId}, asReported{techId,byId},
history[{replacedById}], editedById}`, `cancelReq{op,by,byId,at,reason,techId,status,answer{byId}}`, `cancelReqHist[]`,
`ocxHist[]`, `unsentOn{"<userId>__<device>": {byId,by,dev,at,what}}` (moves to the **NEW** sub-collection
`jobs/{jobId}/unsent/{<userId>__<device>}`: `byId` = the writer, `by` (name, max 100), `dev` (device id), `at` (server
time), `what` (max 6 texts of max 200); each person writes and updates only his own doc while on the job, deletes it
himself, or the office in scope deletes it ("Mark as lost"); step S3), `closeRem{}`, `closeRemSnap[]`.

**NEW split** (owner decision, ROADMAP "Server rules, step S3 jobs": the accountant sees name and address only):
- `jobs/{jobId}/contact/main`: `siteAddress` (full), `unitLabel`, `residentName`, `customerName` (per-job copy of the
  paying customer's name). The accountant may read it on every job (for invoices).
- `jobs/{jobId}/contact/phone`: `residentPhone`, `customerPhone`, `accessNotes` (per-job copies). The accountant never
  reads it.
A technician reads both only for his own job and only inside the visit window (ROADMAP lines 239-243, OQ1/OQ4/OQ7). The main job doc keeps no full address: only street + city (new field `siteShort`;
street only when the city is unsure) — Decided, section 4 D5 (owner decision, ROADMAP lines 166-167 and 236-237).
- Who reads the job doc at all (SR26, owner decision 4 "own jobs only", ROADMAP line 978): see `SERVER-RULES.md`.
- Note: the window depends on `scheduledAt` and `status`, which live in the job doc. The rule reads the job doc to decide
  (one extra read per contact read).
- Open question: how the per-job customer copy stays up to date when the office edits the customer.
- **NEW** `jobs/{jobId}/statusLog/{id}` (owner decision, ROADMAP "Server rules, step S3 jobs": early status steps stay
  allowed but are logged): `at` (server time), `byId` (= the signed-in writer), `from`, `to`. Create-only, never changed
  or deleted; office roles in scope read it. Every status change on the job must create a new entry in the same
  batch/transaction and set the **NEW** job field `statusLogId` to it (step S3 rules). App change needed later: every
  status write (`01-job-page-status-flow.js:257`, `:298` Undo, `:374`, `:419`; `01-tasks-work-done.js:508`;
  `02-office-cancel.js:231`, `:335`, `:421`) must write the log entry in the same batch.

### 2.2 Timeline split (SR5)
`jobs/{jobId}/events/{id}` today (`01-core-data/03-offline-drafts.js:454`): `type`, `at`, `eventAt`, `by`, `byId`,
`recordedBy`, `recordedById`, `note`, `status`, `techId`, `addedByHand`, `addedBy`, `addedById`, `hzReportId`, `lostBy`,
`lostById`, `reason`, and office-only parts: `office:true` (`12c-project-actions.js:372`), `addrFrom` / `addrTo`
(`04-job-detail/02-job-form-readings.js:386`), and the "lost" reason (`unsentlost` line, `08-pause-resume.js:157`).
Ids: random (`addDoc`) or fixed (`resumed_<op>`, `pjmv_<op>`, ...), create-only.
**NEW** `jobs/{jobId}/officeEvents/{id}`: every line with `office:true`, every line with `addrFrom`/`addrTo`. The `unsentlost`
line (and any other line that holds the lost reason) stays in `events` WITHOUT its `reason` field (the technician still
sees that his work was marked lost, as today); the reason is written as a matching line in `officeEvents` (ROADMAP line
329 hides only the reason). Technicians and the accountant never read `officeEvents` (SR5, SR19).

### 2.3 Notes and note history (SR4)
`jobs/{jobId}/notes/{noteId}` today: `text`, `by`, `byId`, `at`, `editedAt`, `editedBy`, `removed`, `removedAt`,
`removedBy`, `removedById`, `versions[{text,at,by,replacedAt,replacedBy}]` (`04-job-detail/03-addbar-notes-media-leak-materials.js:257`).
Problem: old versions and removed text sit in the same doc a technician downloads. A rule cannot hide one field.
**NEW** `jobs/{jobId}/noteHistory/{noteId}_{n}`: `text`, `at`, `by`, `byId`, `replacedAt`, `replacedBy`, `replacedById`,
`removed`. Read by the roles the app shows it to today (owner, dispatcher/Team Leader in scope, accountant, Solo on
his own jobs; never a technician), add-only (S5, Claude: follows the app). The note doc keeps only the current text; a removed note keeps no `text`.
Note: `versions[]` and `editedBy` have no user ids today (names only).

### 2.4 Safety records (SR12)
- `hazards/{hzId}` (red tags, `04-job-detail/06-redtag-page.js:682`): `jobId`, `equipmentId`, `customerId`, `siteAddress`,
  `hazardLevel`, `description`, `codeRef`, `gasShutOff`, `tagAffixed`, `userNoticeGiven`, `tssaNotified`,
  `distributorNotifiedAt`, `writtenNoticeDueAt`, `writtenNoticeSentAt`, `writtenNoticeLate`, `writtenNoticeOffice`,
  `writtenNoticeById`, `status`, `attachments[{... removed, removedById}]`, `by`, `byId`, `at`, `createdAt`,
  `history[{at,by,byId,startedBy,startedById,note}]`, `ratingMark`, `leftSite`, `fromReportId`, `fromReportBy`,
  `incomplete`, `missingAtSave[]`, `uploadFailedCount`, `shutoff{}`, `shutoffErrors[{byId}]`, `restored{}`,
  `correctiveAction`, `clearedAt`, `clearRecordedBy`, `clearRecordedById`, plus the red tag form fields (`rtMapped`).
- `hzreports/{repId}` (`04-job-detail/04-redtag-drafts-hazard-reports.js:256`): `jobId`, `equipmentId`, `customerId`,
  `siteAddress`, `description`, `immediate`, `attachments[]`, `status`, `by`, `byId`, `byLic`, `at`, `supervisorId`,
  `notifiedIds[]` (user ids), `notifiedRoles[]`, `reporterNoTssa`, `savedOnPhoneAt`, `fromRedTagDraft`, `followUpOf`,
  `chainNote`, `chainOf`, linked-red-tag fields (`hazardId`, `taggedBy`, `taggedById`, `taggedAt`), "told" flags.
- "Statements" today are fields INSIDE the job: `readings.leftSafe*`, `canceled.noWork`, `canceled.leftOff`.
  **NEW** `jobs/{jobId}/statements/{id}`: `kind`, `value`, `at`, `by`, `byId`, `lic`; add-only; a later
  "cleared" or "removed" is a new statement, never a change.
- Today the app CHANGES red tags and hazard reports after they are made (status, clear, restore, shut-off fixes,
  attachment "removed", chain close, told flags), and clears statements on a trade change
  (`04-job-detail/02-job-form-readings.js:349`) or a red tag (`04-job-detail/06-redtag-page.js:939`).
  Decided (Claude, technical — section 4 D1): the first record is create-only; every later change is a new doc in
  **NEW** `hazards/{hzId}/updates/{id}` or `hzreports/{repId}/updates/{id}` (`at`, `by`, `byId`, `change{field: new value}`,
  `reason`). Current state = first record + updates, built by the adapter.
- Address split (SR25): `siteAddress` moves to (today the records hold no customer name field, only `customerId`; the name appears only in tag photos, which follow SR13/SR25) the **NEW** `hazards/{hzId}/contact/main` and
  `hzreports/{repId}/contact/main`, so a technician can see a red tag on his own job's appliance without seeing the full
  address outside the visit window. Tag photos follow the same rule (SR13, SR25).

### 2.5 Projects (SR2, SR3, SR8, SR9, SR10)
`projects/{projectId}` (`12-projects.js:301`, `12c-project-actions.js`): `name`, `customerId`, `siteAddress`, `teamId`,
`notes`, `status` (open / closed), `active`, `billing` ("project" / "job"), `billingAt`, `billingBy`, `billingById`,
`createdAt`, `createdBy`, `createdById`, `closedAt`, `closedBy`, `closedById`, `reopenedAt`, `reopenedBy`, `reopenedById`,
`reopenReason`, `reopenRole`, `reopenSeenAt`, `reopenSeenById`, `inactiveAt`, `inactiveBy`, `inactiveById`,
`inactiveReason`, `reactivatedAt`, `reactivatedBy`, `reactivatedById`, `reactivateReason`.
- Open question: project `notes` sit in the project doc. SR3 allows notes for office roles + accountant, and the
  accountant may not need the rest; fine as one doc unless the owner wants notes hidden from someone who sees the project.

### 2.6 Billing (SR10)
Today billing is only `projects.billing*` and the expense `status` on `materials`. There is no "invoiced" mark yet
(Payments step 1 is not built). SR10's lock part is **Deferred** until Payments step 1 adds that mark (section 4 D7).
`projects.siteAddress`: technicians never read projects (SR3), so they never see it (SR25).

### 2.7 Access log (SR11)
`accesslog/{axId}` (`14-watermark-access.js:89`, `:348`): `at`, `day`, `byId`, `by`, `role`, `kind` (customer / job /
export / dropped), `view`, `customerId`, `jobId`, `projectId`, `teamId`, `what`, `n`, `v`; "dropped" adds `lineId`,
`lineAt`, `lineDay`, `why`, `lostNotes` (whole number ≥ 1).
Id formats (`14-watermark-access.js:278`, `:346`): `ax_<yyyymmdd>_<writer uid>_<kind>_<target>`,
`ax_exp_<writer uid>_<8 letters/digits>`, `ax_drop_<writer uid>_<old line id without "ax_">`.

## 3. User-id fields to migrate (step A4)
Today user ids look like `user_xxxxxxxx` (`uid()` in `01-core-data/01-icons-constants-util.js:208`) or `u_owner` (example
data). They contain "_", so they break the access-log id format. Every field below must be rewritten to the sign-in uid.

Fields holding one user id: `byId` (events `01-core-data/03-offline-drafts.js:454`, notes `13-preview-seed.js:129`,
auditlog `11-calendar-teams/01-scheduling-rules-save.js:291`, hazards, hzreports, media, materials, help, feedback,
accesslog), `technicianId` (`13-preview-seed.js:47`, `08-pause-resume.js:466`), `lastTechId`
(`04-job-detail/02-job-form-readings.js:371`), `supervisorId` (jobs `13-preview-seed.js:51`, users
`01-core-data/02-data-layer.js:173`, hzreports `04-job-detail/04-redtag-drafts-hazard-reports.js:257`), `techId`
(status events `04-job-detail/01-job-page-status-flow.js:280`, `canceled.techId` `07-tasks-work-done/02-office-cancel.js:226`,
`cancelReq.techId`, `canceled.asReported.techId` `07-tasks-work-done/01-tasks-work-done.js:458`), `fromId`
(`01-core-data/03-offline-drafts.js:524`, `forwarded.fromId`), `toUser` (`08-pause-resume.js:485`), `toId`
(`forwarded.toId`, `08-pause-resume.js:466`), `createdById`, `closedById`, `billingById`, `reopenedById`,
`reopenSeenById`, `inactiveById`, `reactivatedById` (`12c-project-actions.js:117`, `:156`, `:184`, `:211`, `:239`),
`addedById` and `doneById` and `skippedById` (tasks, `07-tasks-work-done/01-tasks-work-done.js:19`, `:60`, `:75`),
`submittedById` (`07-tasks-work-done/01-tasks-work-done.js:508`), `recordedById`
(`04-job-detail/05-safety-notices-hazard-cards-removal.js:243`), `taggedById` (`...-removal.js:430`),
`writtenNoticeById` (`...-removal.js:552`), `clearRecordedById` (`...-removal.js:751`), `removedById`
(`04-job-detail/03-addbar-notes-media-leak-materials.js:257`, `04-job-detail/06-redtag-page.js:799`), `startedById`
(`04-job-detail/06-redtag-page.js:685`), `resumedById` (`08-pause-resume.js:414`), `lostById` (`08-pause-resume.js:157`),
`replacedById`, `editedById` (`07-tasks-work-done/01-tasks-work-done.js:476`, `:454`), `resolvedById` on the pendwarn
notification (`04-job-detail/05-safety-notices-hazard-cards-removal.js:252-253`), `updatedById`
(`09-van-stock.js:17`), `leftSafeById` (`04-job-detail/02-job-form-readings.js:349`), `setupDuplicateOf`
(`01-core-data/02-data-layer.js:196`), `review.byId`, `cancelReq.answer.byId`, `canceled.ack.byId`, `paused.byId`.

Lists of user ids: `memberIds`, `managerIds` (`11-calendar-teams/03-move-form-supervision-settings.js:199`), `readBy`
(`02-navigation.js:620`), `silencedBy` (`02-navigation.js:539`), `notTo`, `notifiedIds`
(`04-job-detail/04-redtag-drafts-hazard-reports.js:257`).

User ids used as KEYS or inside ids:
- `accesslog` doc ids (writer place, section 2.7). The id itself must change, so each record gets a new id.
- `vanstock/{userId}` doc id (`09-van-stock.js:14`).
- `unsentOn` map keys `"<userId>__<device>"` (`08-pause-resume.js:90`, `:111`); on the server they become the doc ids of
  `jobs/{jobId}/unsent/{<userId>__<device>}`.
- `silencedAt` map keys (`02-navigation.js:541`).
- notification ids: `<event>__<userId>` (OFFLINE-PLAN D12, `01-core-data/05-redtag-hazard-records-notifications.js:272`),
  `creq_<job>_<op>_<userId>`, `creq_<job>_<op>_sup_<userId>`, `creq_<job>_<op>_a_<userId>`
  (`07-tasks-work-done/02-office-cancel.js:149`, `:156`), `ocx_<job>_<op>_<userId>` (`02-office-cancel.js:143`).
- Phone storage: `sr_user` (`02-navigation.js:49`) and the access-log queue `sr_accq` hold old ids; real login replaces them.

Gap: some actor fields hold a NAME only and no id, so they cannot be migrated to a uid: `jobs.createdBy`
(`04-job-detail/02-job-form-readings.js:475`), `teams.createdBy`, `materials.decidedBy` (`05-equipment.js:439`),
`help.resolvedBy` (`03-dashboards.js:351`), `consent.by`, note `versions[].by/replacedBy`, `editedBy`. Decided
(section 4 D3): old records keep the name only; from the server step on each gets a matching `*Id` field.

Also: the workspace id (`cid`) is added to all live data during the import (ROADMAP decision 5, OFFLINE-PLAN D7).

Member split (owner decision, ROADMAP "Server rules, step S2 (owner, Dec 2026)"): during the import each `users/{id}`
record is split in two. Every field not on the public list (section 2, `members/{uid}`) goes to `private/main`; the
public ones stay in `members/{uid}`. The import must remove them from the member doc: the server rule (whitelist) refuses
ANY write to a member doc that holds another field, so an unsplit record could not be edited afterwards. The import also
writes one `roleLog` entry (`change: "create"`) per member and sets `roleLogId` (server code, not checked by the rules).
The import (A4) must also set `tssaOnFile` on each member doc from `tssaCertNumber` (true when a number is recorded). The adapter (A2) joins
both docs back into one user object for the owner and the person himself; other people get the public card only.

## 4. Decisions and open questions

### Decided (Claude, technical)
- D1 Add-only safety records: the first record is create-only; every later change is a new doc in an updates
  sub-collection (`hazards/{id}/updates`, `hzreports/{id}/updates`). Statements: a later "cleared" / "removed" is a new
  statement. Current state = first record + updates, built by the adapter. — Decided (Claude, technical)
- D2 Server time: a Firestore Timestamp is allowed ONLY in server-time fields (e.g. `serverAt`, `acceptedAt`, `at` on the
  access log), written through the adapter. The app layer and the export see plain ISO text (the adapter converts). This
  keeps the "move later" goal. — Decided (Claude, technical)
- D3 Name-only actor fields: from the server step on, each gets a matching `*Id` field written with it; old records keep
  the name only (history, not migrated). — Decided (Claude, technical)
- D4 `projectCards`: every new job in a project writes the card in the same batch, even an unassigned one, with
  `lastJobId` = the new job's id and its technician / named supervisor added to `techIds`. The same for a move into a
  project and for a reassign or Forward that brings in a person not yet on the card (the rules check all of these).
  On a rename the editor copies the new name to the card. The app removes a person whose last job left the project;
  the rules cannot force this (S4, README known gaps).
  — Decided (Claude, technical)
- D5 (owner decision, recorded here — not Claude's) Outside the visit window the job doc keeps street + city only (street only when the city is unsure). This is the
  owner's own decision (ROADMAP lines 166-167, 236-237).
- D6 SR21-SR24 adopted: they copy today's app behaviour or tighten security. One visible effect (SR24): on a shared
  phone, access-log lines of an earlier user wait on the phone until that same user signs in again (nobody may send
  log lines in another person's name). Claude accepts this limit; told to the owner.
  — Decided (Claude, technical)
- D7 Billing lock (SR10): waits for the "invoiced" mark from Payments step 1; the lock part is Deferred.
  — Decided (Claude, technical)

### Still open
1. Write rules for notifications, van stock, customers, equipment, teams, members, feedback, consent (only SR1 today) —
   to be decided from the app's current permission code in step S2.
2. How the per-job customer copy (job contact split) stays up to date when the office edits the customer (2.1).
3. Consent records: add-only like SR12?
4. Project `notes` inside the project doc (2.5).
