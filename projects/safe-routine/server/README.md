# SafeRoutine server (Firestore and Storage rules)

Local only. Uses the Firebase Emulator Suite with demo project ids (`demo-saferoutine-*`)
(a "demo-" project needs no Firebase account and never reaches a real Firebase project; the CLI itself may still try a news/settings check at firebase-public.firebaseio.com, which the proxy blocks harmlessly).
Needs Java 21 and Node. The first `npm test` downloads the Firestore and Storage emulators
(from storage.googleapis.com) into `~/.cache/firebase/emulators/`.

## Commands (run inside `server/`)
- `npm install` - local dev tools, pinned versions.
- `npm run build-rules` - join `rules/*.rules` into `firestore.rules`.
- `npm run check-rules` - exit 1 if `firestore.rules` is not the built result.
- `npm test` - start the Firestore (port 8080) and Storage (port 9199) emulators, no UI, with
  `--project demo-saferoutine-storage`, and run `node --test 'tests/**/*.test.js'`. The Storage rules read Firestore with
  `firestore.get()`, which uses the EMULATOR's own project id, so `storage.test.js` must use that same id and refuses to run
  under any other. The Firestore test files keep their own project ids. If the Java emulators run out of memory, append
  `-Xmx2g` to `JAVA_TOOL_OPTIONS`.
- `npm run functions:install` - install the Cloud Functions packages (`functions/`, Node 22).
- `npm run test:functions` - start the functions, Firestore and Storage emulators (`--project demo-saferoutine-fns`,
  ports pinned in `firebase.json`) and run `functions/test/**/*.test.js` one file at a time.

## Rule parts (`rules/`)
`firestore.rules` is a built file: never edit it by hand. It is the parts joined in name order:

| Part | Holds |
|---|---|
| `00-head.rules` | `rules_version`, `service cloud.firestore {`, `match /databases/{database}/documents {` |
| `05-helpers.rules` | shared functions: `signedIn`, `isMember`, `hasActiveRole`, `hasActiveRoleIn`, `isOwner`, `isCompanyOwnerUid`, `holdsRole`, `onlyChanged`, ... |
| `10-company.rules` | SR1 company separation, `userCompanies`, company doc, `config/main` (SR22), members (public card) and `private/main` (personal details), roles and `roleLog` (SR15, SR16 owner never locked out, main-owner-only `owner` role) |
| `11-*.rules` ... `89-*.rules` | bodies: `match` blocks for one area each (e.g. `20-jobs.rules`) |
| `20-jobs.rules` | SR6, SR7, SR18, SR20, SR21, SR23, SR26, and the SR8 project checks (step S4): jobs, job contact data, the job counter (step S3) |
| `25-customers.rules` | SR1, SR25, SR27 (step S11): customers, equipment (equipment pass for the technician, rating log, QR consent), teams |
| `30-projects.rules` | SR2, SR3, SR8 (new / moved job only; close refused), SR9, SR10 who part (step S4): projects, project notes, `projectCards` |
| `40-notes.rules` | SR4, SR5, SR19 lost reason, SR12 timeline part (step S5): notes, `noteHistory`, `events`, `officeEvents` |
| `45-jobsubs.rules` | SR12 statements part, SR21, SR28 (step S13): job media, materials (decide / reply / replace), help, statements (add-only) |
| `60-safety.rules` | SR12, SR25 (step S7): red tags, hazard reports, `updates`, `contact/main`, TSSA number in `private/main` |
| `50-accesslog.rules` | SR11 access log (approved text), SR24 `byId` = the signed-in user (step S6) |
| `70-pledge.rules` | SR14 pledge acceptance, `pledge_configWriteOk()` (called by `10-company.rules` on `config/main` writes), helper `pledge_accepted(cid)` (step S8) |
| `80-roles.rules` | SR16 owner-only items (step S8b): audit log read by the owner in the owner role, no client writes |
| `85-notices.rules` | SR19 team scope (step S8b): pause / 3-day / Forward notices, one per person |
| `90-deny-all.rules` | `match /{document=**}` refuses everything (the default; a path no part allows stays refused) |
| `99-tail.rules` | the two closing `}` |

Name format: two digits, a dash, lower-case name, `.rules`. Each number is used once.
Each part ends with a newline. Indent body parts by 4 spaces (they sit inside two blocks).
Shared helper functions go in a low number (e.g. `05-helpers.rules`) so they come first.
Each area gets its own test file in `tests/` (e.g. `tests/jobs.test.js`).
`node --test` runs test files at the same time, so each file uses its own emulator project id
(`demo-saferoutine` for the smoke test, `demo-saferoutine-company` for `company.test.js`); one file's
`clearFirestore()` then never wipes another file's data.

## Helpers for later parts (`05-helpers.rules`)
- `isMember(cid)`: signed in, `companies/{cid}/members/{uid}` exists and `active == true`. Every company path starts here (SR1).
- `hasActiveRole(cid, r)` / `hasActiveRoleIn(cid, [..])`: active member whose ACTIVE role is `r` (SR15: `activeRole`, or
  `role` when not set; a stored `activeRole` the person does not hold counts as no role). Use these for every role check,
  never `role` directly, so an extra role gives no power until the person switches to it.
- `isOwner(cid)` = `hasActiveRole(cid, 'owner')` (the app's `can.manage()`).
- `isCompanyOwnerUid(cid, uid)`: `uid` is `companies/{cid}.ownerUid` (SR16). `isMainOwner(cid)`: the signed-in user is it.
- `managerMaySeePrivate(cid)`: always `false` today. Turn it on when the General manager role and its owner switches
  are built (SR16; ROADMAP "General manager role (owner idea, Dec 2026)").
- `publicMemberFields()`: the ONLY field names the member doc may hold (whitelist); every other field lives in
  `private/main`. `memberRuleFields()`: role fields that are refused in `private/main`.
- `onlyChanged([...])`, `changedKeys()`: for update rules.

## Write rules derived from the app (step S2)
Source = the app's current code (screen checks), file paths under `src/js/`.

| Path | Read | Write | Source |
|---|---|---|---|
| `userCompanies/{uid}` | only that person (`get`; no list) | nobody from the app (written by the invite flow, step A3) | ROADMAP line 99-100 (SR1); DATA-MODEL "Outside any company" |
| `companies/{cid}` | active members (`get` only) | nobody from the app (open questions 1, 3) | no app code writes it (it is NEW) |
| `companies/{cid}/config/main` | active members | create / update: owner; delete: nobody | read for every role: `01-core-data/02-data-layer.js:114`; the Settings-screen `writeConfig` calls are behind `can.manage()`: `05-equipment.js:749`, `:780`, `:793`, `06-knowledge.js:182`, `11-calendar-teams/03-move-form-supervision-settings.js:240`, `:283`, `:296` (SR22). Not behind it: the first-start setup, `01-core-data/02-data-layer.js:171` (no member exists yet, so the rule refuses it; see open question 1) |
| `companies/{cid}/members/{uid}` (public card) | every active member reads the list; a person always reads his own doc (also when turned off) | create / update: owner (`can.manage()`, `01-core-data/04-lookups-permissions-pause.js:449`); the person himself: only `activeRole`; delete: nobody; the doc may hold only `publicMemberFields()` names (whitelist); create needs a NEW `roleLog` entry (`change: "create"`, `role` = the new role, `byId` = the writer) in the same batch | list loaded for every role: `01-core-data/02-data-layer.js:117`, `10-modern-layer.js:316`; own doc re-read: `01-core-data/04-lookups-permissions-pause.js:24`, `:36`; Team save: `05-equipment.js:644`, `:697`, `:705`; no delete, "Active" off keeps history: `05-equipment.js:606`; private split: owner decision (ROADMAP "Server rules, step S2 (owner, Dec 2026)") |
| `members/{uid}/private/main` (personal details) | `get` only: the owner(s) (active role owner), the person himself (also when turned off), the manager when `managerMaySeePrivate` (false today); `list` never | create / update: owner only, and only while the member doc exists after the write (a new person: both docs in one batch); no role fields (`memberRuleFields()`); delete: nobody | owner decision (ROADMAP "Server rules, step S2 (owner, Dec 2026)"); owner-only write because the app never lets a person edit his own details: Team save behind `can.manage()` (`05-equipment.js:644`), "the owner edits Team" (`04-job-detail/05-safety-notices-hazard-cards-removal.js:739`) |
| member `role` | - | any role the app knows (the Team form lists all roles); a change needs a NEW `roleLog` entry (`change: "main"`, `role` = new, `from` = old) in the same batch, and the extra roles must stay the same in that write; only the MAIN owner (`companies/{cid}.ownerUid`) sets `owner`, removes `owner`, or creates a member with `owner` | `01-core-data/01-icons-constants-util.js:175`, `05-equipment.js:590`; log + main-owner-only: owner decision (ROADMAP "Server rules, step S2 (owner, Dec 2026)") |
| member `roles` (extra), `roleLogId` | - | owner only; one role given or taken per write; `owner` is never an extra role; none at create; a NEW `roleLog` entry (`roleLogId`) must be created in the same batch, with `byId` = the owner, `role` and `change` ("given"/"taken") matching | ROADMAP lines 608-611 (SR15) |
| member `activeRole` | - | must be a role the person holds; the person may switch his own (and change nothing else) | ROADMAP line 609 ("one active at a time") |
| `members/{uid}/roleLog/{id}` | owner | create only (extra role: `at`, `byId`, `role`, `change` "given"/"taken"; main role: also `from`, `change` "main"; new member: `change` "create", only while the member doc does not exist yet), bound to the member write; never changed or deleted | SR15; main-role entries: owner decision (ROADMAP "Server rules, step S2 (owner, Dec 2026)") |
| company owner's member doc (`companies/{cid}.ownerUid`) | - | stays `role: "owner"` and `active: true` for every writer, himself included; only he may change his own `activeRole` (another owner switching it would take his owner power away until he switches back); cannot be deleted; when it does not exist yet it may only be CREATED as an active owner (so in practice only server code creates it, open question 1) | ROADMAP lines 517-521 (SR16 "never locked out") |
| any member who holds `owner` (main or extra role) | - | only the main owner sets `active: false` on him or changes his `activeRole` to a non-owner role | owner decision (ROADMAP, Server rules step S2) |
| field types (member doc and `private/main`) | - | `private/main` may hold only `privateMemberFields()`; both docs: text fields have a max length, lists a max size, flags are true/false (see `memberShapeOk`, `privateShapeOk`). Not covered: the items of `teamIds` and `credentials` (rules have no loops) | app write code, cited in `rules/10-company.rules` |

Owner decisions (ROADMAP "Server rules, step S2 (owner, Dec 2026)"), both Claude's recommendation:
- Team data privacy - owner decision (ROADMAP "Server rules, step S2 (owner, Dec 2026)"): coworkers see only the
  public card. The member doc holds only `publicMemberFields()`: `name`, `role`, `roles`, `activeRole`, `active`,
  `roleLogId`, `phone`, `teamId`, `teamIds`, `trade`, `gasLicence`, `skillsSignOffs`, `supervisorId`, `tssaOnFile` (true/false), `createdAt`,
  `setupOwner`, `setupDuplicateOf`, `signOutAt`. Everything else is in `private/main`: `email`, `address`,
  `tssaCertNumber`, `credentials`, `electricalLicence`, `plumbingLicence`, `contractorProvince`,
  `contractorRegNumber`, `inviteCode`.
  - `trade`, `gasLicence` (the level, not a number), `skillsSignOffs`, `supervisorId` and `tssaOnFile` (yes/no, never
    the number) are public - owner decision (ROADMAP, Server rules step S2): they are work qualifications, and the
    scheduling / supervisor / sign-off checks read them for other people (`11-calendar-teams/01-scheduling-rules-save.js:29`,
    `:79`, `:82`, `:172`, `01-core-data/04-lookups-permissions-pause.js:416`, `05-equipment.js:618`).
  - `email` stays private. The login email lives in Firebase Auth anyway (step A3), not only here.
- Every role change logged; main owner only for `owner` - owner decision (ROADMAP "Server rules, step S2 (owner,
  Dec 2026)"): a change of `role` or `roles` always carries a new `roleLog` entry; other owners may still change
  non-owner roles. Creating a member is a role assignment and carries a `roleLog` entry too (`change: "create"`) -
  Claude, from the owner decision "every role change is logged".

- Only the main owner turns off or switches another owner - owner decision (ROADMAP, Server rules step S2): only the
  main owner (`ownerUid`) may set `active: false` on a member who holds the role `owner` (main or extra), or change such
  a member's `activeRole` to a non-owner role. Other owners still manage every non-owner member. A person switching his
  OWN active role is still allowed (self switch rule). This also means a second owner can not turn HIMSELF off.

Note: Firestore can not count documents in a rule, so "never leaves the company with no owner" is done by protecting the
ONE company owner (`ownerUid`); demoting, turning off or switching another owner needs the main owner (decisions above).

## Write rules, steps S6 (access log) and S8 (pledge)

| Path | Read | Write | Source |
|---|---|---|---|
| `accesslog/{axId}` | owner `get` + `list` (manager later, `ax_managerMayRead` false today); another member: `get` of one id only in his own writer place, and only when it is missing or his own (`byId`) | create: active member, `byId` = `writer` = `auth.uid` (SR24), `at == request.time`, field whitelist and types, the id built from the record; `role` any known role (a label, owner decision); never updated or deleted | SR11 approved text (ROADMAP 587-600); `14-watermark-access.js:87-90`, `:268-273`, `:278`, `:343-351`, `:220-234`, `:61-62` |
| `pledges/{uid}_{version}` | the person (`get`, and `list` filtered on his uid); owner all; manager later | create only by the person: `uid`, `version`, `textHash`, `acceptedAt == request.time`; version and hash = `config/main.pledgeVersion` / `pledgeTextHash`; the uid may not contain `_`; never updated or deleted | ROADMAP 601-604 (SR14); place of the version: Claude, technical (S8) |
| `config/main` pledge fields | - | `pledgeVersion` whole number 1-1000000, only goes up (a broken non-number old value may be repaired); `pledgeTextHash` text 1-128; the hash never changes without a new version; a new version may keep the same text (owner decision: everyone signs again) | SR14; owner decision (ROADMAP "Server rules, steps S6 and S8") |

Open points for these parts:
- Step A2 (app on the server): the access-log writes must send `serverTimestamp()` for `at`, send only the signed-in
  person's own queued lines, and never `byId: null` (SR24 design note). Until then real app writes are refused.
- Step A5: the access-log screen shows the real role from the person's record (`byId`); the stored `role` is a label.
- Solo companies keep the access log the same way as every company (owner decision, ROADMAP "Server rules, step S3 jobs").
- The pledge hash format is SHA-256 hex text of the pledge text (Claude, technical; the app does not hash yet).
- Owner decisions (ROADMAP "Server rules, step S3 jobs"): the owner signs the pledge too; server code sets
  `pledgeVersion` 1 (and its hash) when it creates a company (open question 1), so no company is ever without a
  version; the owner raises it later in Settings.

## Open questions (paths left refused until decided)
1. Who creates a company, its first owner member doc and the `userCompanies` docs (today: first start on an empty
   database, `01-core-data/02-data-layer.js:137-175`; on the server: invite codes, step A3, ROADMAP decisions 1-2). All
   left to server code (Admin SDK) for now; no app write is allowed.
2. May the owner give `owner` as an EXTRA role? Refused (not decided). (A second `owner` as MAIN role is decided:
   only the main owner may give it, with a log entry - see "Owner decisions" above.)
3. Change of company ownership (`ownerUid`) and deleting a company: "owner-only, never given away" (ROADMAP line 519),
   but no flow is designed. Refused.
4. (Decided, owner, Dec 2026: public card + `private/main` split - see "Owner decisions" above. Number kept so the
   other numbers do not move.)
5. May a person read his own `roleLog`? Today: owner only.
6. Decided (S-auth, Dec 2026): `signedIn()` requires `email_verified == true` (Firestore) and `st_role` does the same
   (Storage). Only e-mail sign-in is planned; a phone-number or anonymous sign-in would be locked out (owner to confirm).
7. Decided (Claude, technical, per DATA-MODEL D2 server-time fields): `roleLog.at` is server time. The rule requires
   `at == request.time` (the app sends `serverTimestamp()`); a phone-chosen or backdated time, ISO text or a map is refused.
8. Decided (owner decision, ROADMAP, Server rules step S2): public flag tssaOnFile; the app's tssaOk must read the flag instead of the number in step A5
   (`src/js/01-core-data/04-lookups-permissions-pause.js:377`, with `hasTssa` at `:376`). Only owners write it (like
   other member edits); it must be true/false. (Number kept so the other numbers do not move.)

## Notes for later steps (from the S2 reviews)
- Side effect of the owner decision "only the main owner turns off an owner": a second owner cannot turn HIMSELF off
  either; the main owner does it. Intended, not a bug.
- The TSSA number limit is 60 characters, the same as the Team form (`src/js/05-equipment.js:596`).
- Step A5 (app on the server): add `maxlength` to the Team form name (100) and address (300) fields
  (`05-equipment.js:588`, `:599`), so a too-long value is stopped on screen, not by an unclear "write failed".
- Step A4 (import): `memberShapeOk` checks the WHOLE member doc on every edit. The import must fill in `active`
  (missing = true in the app, `02-data-layer.js:216`) and clean old `gasLicence`, `skillsSignOffs` and role values,
  or every later edit of that person (including turning him off) is refused.
- `teamIds` entries are not type-checked (rules have no loops); the app must write only team ids there.
- Rule cost (Firestore allows at most 1000 expressions per write in a request; measured Dec 2026): in these rules
  `A && B` does NOT stop early when `A` reads a document (`get`/`exists`/`getAfter`); write `A ? B : false` instead.
  Each write in a batch has its own 1000 budget. Every test file's refusals go through `deny()`, which fails a test
  that was refused only by the limit.
- Step A5 (Team screen on the server): any change to `role`, `roles` or `activeRole` must be saved as its OWN write,
  apart from the other member details. (`active` can no longer be changed by the app at all since Dec 19 2026: Pause /
  Resume / Remove go through the callable setMemberState.) Measured: a role-group change
  plus any one detail field plus 3-4 skill sign-off rows goes over the limit (e.g. an active-role switch plus
  `setupDuplicateOf: null` plus name plus 4 rows). Claude, technical; the owner sees the same screen.
  `tests/company.test.js` has a boundary test for this. Measured Dec 19 2026 (pad units in memberUpdateShapeOk): the
  heaviest member update (all 4 sign-off rows + every detail field, and the boundary test) has 1 pad unit spare (same as
  before the Pause / Remove change); a main-role change 3 (was 4); giving an extra role 4 (unchanged).
- Note: the `config/main` write also needs `pledge_configWriteOk()` (step S8); that part IS a behaviour change of S2.
- Step A4 (import): owner edits re-check only the field groups they change, so the import must write clean, valid
  member docs (an old bad value in an untouched field would stay).
  In particular the import must check `roles`: the self-switch rule trusts the stored `roles`, so a bad stored
  `roles: ["owner"]` would let that person switch himself to owner.

## Measuring the cost margin (pad units)
The COST GUARD tests only show that a write still fits, not how close it is. Before and after any edit to a heavy path
(job create / reassign / move / Forward, notices, equipment update, expense replace), measure it in a scratch copy:
1. Add a function `padN()` that is ten `1 == 1` joined by `&&` (one "pad unit").
2. AND one, two, three... pad units into the rule function of that path (e.g. `notices_shapeOk`, the Forward branch of
   `jobs_openChainOk`), rebuild, and run the COST GUARD tests for it.
3. The spare margin is the largest number of pad units that still passes. For spare document reads, add `exists()` of
   missing docs the same way.
Paths at less than 1 pad unit spare (after S-auth, measured with the writer's member doc holding signOutAt): the 3-day
notice and the job Forward. At 1 unit: the technician form save with a whole-number inputBtuh. The same save on an old
record with no inputBtuh and the old text field `input` (legacy branch cust_rawOld) has 0 units spare. Do not add checks
on these paths without trimming first. The COST GUARD tests set signOutAt on every member of company A (worst case).

## Known gaps accepted (wave 2, Dec 2026)
- S7 P2b: a red tag first saved as no_tag (with no appliance, or later moved by the no_tag appliance edit) and then
  reopened onto an appliance cannot be read through
  that appliance's equipment pass (rules see only the first record's equipmentId); the office and the tag's own job can
  still read it.
- S7: the equipment pass does not compare an old tag's customer with the new job's customer; if an appliance moves to a
  new customer, the new customer's technician sees its old red tags (fits owner decision S7 (a), "same appliance").
- S5: the office may point its own in-scope job at any real appliance of any customer and then write an
  equipment/readings line on another team's job for that appliance (traceable: viaJobId + writer). See 40-notes.rules.
- S4: a person keeps reading a project card (project name, coworkers' internal ids, lastJobId) until an editor
  removes him; the rules cannot force the removal. Clients cannot close a project directly; the `closeProject` callable
  (functions) closes it only when every job is completed. The job reassign and move routes have only ~2 pad units of expressions spare.
- Jobs (S4 cost cut): a job update re-checks customerId / siteShort / tz only when one of them changes, and scheduledAt
  only when it changes. Values written through the rules are always valid, so this only matters for data written
  around the rules: the import (A4) must check these fields itself. The full job edit by a Team Leader / dispatcher has
  ~2 pad units of expressions and ~2 document reads spare.
- S7: the equipment pass trusts the job's `customerId` / `equipmentId`. The office can point any in-scope job (and a
  Solo his own new job) at another team's appliance; the job's technician then writes a pass and reads, and can add
  steps or a removal to, every red tag on that appliance in the company. Same kind of gap as S5 above; stays inside the
  company and is traceable (writer + job).
- S7 / S9 tag photos: files are stored under the uploader's CURRENT job, not under the tag record. A removal photo
  taken by a returning technician on a job of another team is not readable by the office of the tag's own job (it can
  read the removal record). A technician who reads an old tag through his equipment pass does not see its original
  photos (fits SR25: tag photos follow the address window). Changed: the `copyTagFiles` functions copy each tag photo
  (only the record writer's own report photos) to `companies/{cid}/{hazards|hzreports}/{recId}/tagfiles/...`, readable
  like the record address; a daily catch-up redoes missed copies.
- S4 (narrower than the app): a dispatcher who manages every team gets no extra project power; a project seen only
  through one of its jobs (Q11 a) cannot be read; "No team" projects under company rule "team" are not seen by other
  dispatchers. Changing a project's paying customer is refused in every case for now.
- SR12 statements: built in S13 (`jobs/{jobId}/statements`, add-only); the old job fields stay writable until the app moves (see S13 below).
- Storage rules read up to 4 Firestore docs per dispatcher file request (each with `exists()` then `get()`). Check the
  official Cloud Storage limit on Firestore calls before launch; cut `exists()` if needed.
- Storage tests: Storage returns only `storage/unauthorized`, so a Storage refusal test cannot tell a rule refusal from
  a cost-limit stop. Each Storage refusal needs a matching allowed case that differs in one field.
- The last technician may upload (never read) red-tag photos under the job he was moved off, with no time limit and also
  on a closed job (same as the Firestore side, owner decision S7 (b)).
- S9: download-token links are removed by `stripTokensOnUpload` / `stripTokensOnMetadata` and the daily
  `sweepDownloadTokens`. The emulator cannot prove the token is really gone: check it on a real Firebase test project
  (ROADMAP launch gate 7). The app must not call `getDownloadURL` / rely on tokens; use `getBlob` / `getBytes`.
- Functions (Dec 2026, fix rounds 3-4, reviewed Ready): the three daily jobs stop at a 480 s budget and resume from a
  cursor in `ops/sweeps/jobs/{job}` (clients refused); a company too big for one whole run is skipped for that cycle
  (logged as an error, nothing deleted). Left for real data volumes: a company whose copy list takes most of a run
  handles few docs per run; no stored list of never-copyable paths. Must be checked on real Firebase: the
  collection-group reads (index), `startOffset`, event age on retries, token removal (launch gate 7).
- S8b: audit log writes are refused for everyone (SR12 step later). Notice text is not checked for customer data (rules
  cannot). Any active member can get a notice id that does not exist yet (shows only that it does not exist).
  Narrower than the app: a technician in no live team gets pause / 3-day / Forward notices sent only to the owner and
  the named supervisor. A recipient counts if he holds the role as main or extra role. The 3-day check uses server
  time with 5 minutes for the phone clock. After fix round 1 the 3-day notice path has only ~1 pad unit and ~2 document reads spare, and the job Forward ~1 pad unit and ~3 reads (notice `at` and `forwarded.at` now checked against server time).
  SR15 "a record keeps the role it was made under" is not built here.
- S11: an equipment update re-checks only the fields that change, so the import (A4) must check old equipment data. It
  must also turn the old text field `input` into `inputBtuh` (a rating change without a log entry is refused). The
  technician adds equipment only for an open job of his (`viaJobId`) and sees only his job's appliance (owner, Dec 16
  2026). Consent records carry `siteCustomerId`; a technician reads only those of his job's customer (old records
  without it: office only).
- S13: the red tag's leftSafe clear on other jobs is allowed only when the IMMEDIATE tag (or its update) was written in
  the last 10 minutes (same session as the danger); a later clear is refused and "left safe" stays (owner question).
  Expense attachments: at most 7 (create and replace), help requests 20 (owner, Dec 16 2026). The cancel statements by
  "someone with field work recorded" are refused; the old statement fields on the job doc are still writable through 20-jobs; the expense billing lock (SR10,
  D7) is not built.
- Doc-read and cost limits are tight on job create (about 4 spare document reads in a project, small expression spare). A
  lighter jobs create rule is needed before more checks are added there.

## App changes needed when the app moves to the server (from step S3, Dec 2026)
The rules are ahead of the app. Until these are done, the real app's writes on these paths are refused.
- Every status change (`04-job-detail/01-job-page-status-flow.js:257`, `:298` Undo, `:374`, `:419`;
  `07-tasks-work-done/01-tasks-work-done.js:508`; `02-office-cancel.js:231`, `:335`, `:421`) and every pause
  (`08-pause-resume.js:367-368`) and resume (`:414`) writes a `jobs/{jobId}/statusLog/{id}` entry in the same batch
  and sets `statusLogId` on the job (owner decision: early steps allowed but logged).
- No status step while the job is paused (the screen must not offer it).
- Hand-over (`08-pause-resume.js:221`) and Forward (`:466`) set `paused.handAt` to now and change nothing else in the
  pause; a Forward write carries only `technicianId`, `lastTechId`, `teamId`, `forwarded`, `paused`.
- Job contact data is written to `contact/main` (name + address) and `contact/phone` (phones + access notes).
- Unsent-work marks move from the job field `unsentOn` to `jobs/{jobId}/unsent/{uid__device}` (`08-pause-resume.js:87-155`,
  `:523-530`; readers `03-dashboards.js:41`, `07-checklist-reminders-timeline-help.js:68-70`); `at` becomes a server
  Timestamp; no own mark on a closed job (own delete only); "Mark as lost" deletes the doc and writes `unsentLostLast`.
- Access log: `serverTimestamp()` for `at`, only the signed-in person's own queued lines, never `byId: null` (SR24).
- Team screen (A5): role / active changes saved as their own write (see the notes above).
- Files (step S9, `storage.rules`): records keep the storage PATH, not a URL (today `up.url`,
  `04-job-detail/03-addbar-notes-media-leak-materials.js:153`, `:370`); show files with `getBlob` / `getBytes`, never
  `getDownloadURL`; use `getMetadata` instead of a HEAD fetch; remove the `data:` fallback. The upload adapter
  (`01-core-data/03-offline-drafts.js:434-438`) takes the job the uploader works on NOW and the kind (`files` or
  `tagfiles` for red-tag photos); no upload without a job; never set `customMetadata`. `fileProblem`
  (`03-offline-drafts.js:390-396`) uses the same image list as the server (jpeg, png, webp, gif, heic, heif, bmp) and
  refuses types with `;`, `,` or spaces. Server step still to build: remove download tokens (ROADMAP launch gate 7).
- Notes and timeline (step S5): `serverTimestamp()` for times; every note change writes the old version to
  `noteHistory` in the same batch; office-only lines go to `officeEvents`; "Mark as lost" writes the `unsentlost` line
  (no reason) and the reason in `officeEvents` in one batch; Solo's `officeEvents` list query filters on `type` and leaves
  out `unsentlost` (an unfiltered list is refused); never put a note or timeline line in the same batch as the job
  create (the note rules read the job as it was BEFORE the batch); a note from
  another job of the same appliance carries `viaJobId`; import moves old versions out of `versions[]` into `noteHistory`.
- Safety (step S7): the technician or Solo on the job writes his own pass
  (`safetyEqPass/{his uid}/equipment/{eqId}`) when he opens the job (a named supervisor or the office cannot); no `removerAddress` anywhere; the worker's TSSA
  number goes to `private/main`; a removal is its own full `updates` doc; a reopen is written once at `updates/reopen`;
  the restore patch carries no history.
- Projects (step S4): job create / move / reassign / Forward also write the project card (`projectCards`) in the same
  batch, with the new technician and supervisor in `techIds`; unit / resident clears go to `contact/main`; a project
  close stays refused until the server step exists; the app must not offer a change of a project's paying customer
  for now (the rules refuse it; later: only while the project has no jobs).
- Notices (step S8b): write one notice per recipient, id `<base>__<uid>` (`<base>` = `pause_` / `pause3d_` / `fwd_` +
  jobId + base-36 ms of `paused.at` / `forwarded.at`), fields {message, at, readBy: [], fromId, byId (the writer),
  toUser, jobId, kind, level: "none", teamId (dispatcher / Team Leader)}; no toRole, teamIds or notTo; the shared office
  notice and the `_sup` copy in `pzSendPair` (`08-pause-resume.js:283-287`) are refused. List with
  `where("toUser","==",me)` + `where("kind","in",["pause","pause3d","forward"])` (composite index with order by `at`).
  `paused.at` / `forwarded.at` must be the 24-character `toISOString()` text. A refused "is it there?" read on a 3-day
  notice retry means another office phone already sent it: treat as sent. Other notice kinds stay refused until the
  notifications step (S12).
- Customers / equipment / job sub-collections (steps S11 + S13): expenses `decidedAt`, `repliedAt`, `updatedAt` and
  help `resolvedAt` are server time, with new `decidedById`, `repliedById`, `updatedById`, `resolvedById`; teams get
  `createdById`; media and receipts keep the Storage path (`companies/{cid}/jobs/{jobId}/files/{uid}/{fileId}`), never
  a URL or a data: picture, and new records' `at` is server time; statements are new docs in `jobs/{jobId}/statements`
  (a clear is a new statement with value false), never job fields; the equipment form and the QR stay separate writes;
  the technician's equipment list shows only his job's appliance; consent records carry `siteCustomerId`; the red-tag
  leftSafe clear on other jobs is written in the same session as the danger (within 10 minutes); addBar /
  saveAttachments stop at 7 attachments for an expense and 20 for a help request.
- Audit log (step S8b): `loadAll` (`02-data-layer.js:117`) and the full sync (`10-modern-layer.js:316`) read the audit
  log only for an owner in the owner role.

## Server build (step A2)
`node build.js --server` (from projects/safe-routine) builds dist/saferoutine-server.html: the normal app plus the
Firebase compat SDK 13.5.0 (inlined from server/node_modules/firebase, version + SHA-256 checked against
src/server/vendor.json, so run `npm ci` in server/ first) and the adapter in src/server/js/. index.html is not changed.
Targets: --target emu (default; src/server/config/emu.json, demo project, emulator hosts) | staging | prod (need
src/server/config/<target>.json; emulator hosts, localhost and demo- ids are refused). No staging/prod config exists yet.
App tests against the emulators (ports: firestore 8180, auth 9299, storage 9399, hub 4410, logging 4510, ws 9250):

    cd server && JAVA_TOOL_OPTIONS="$JAVA_TOOL_OPTIONS -Xmx2g" npx firebase emulators:exec --config firebase.apptest.json \
      --only auth,firestore,storage --project demo-saferoutine-app "node ../tests/server/run.js"

Unit tests only (no emulators): `node tests/server/run.js --unit`.
Interim limits until later steps (Claude's choices, Dec 2026): photos stay inline until A5w-files; an account in more
than one company stops on a screen (picker later); the person picker stays until A3 (login); collections with no rules
yet (customers, equipment, teams, notifications, ...) show the "Some data couldn't be loaded" banner until S11-S13.

### Server-build tests (A2 / A3)
From `server/`: `npx firebase emulators:exec --config firebase.apptest.json --only auth,firestore,storage --project demo-saferoutine-app "node ../tests/server/run.js"` (use a private `TMPDIR`; the Storage emulator shares `/tmp/firebase`). Suites s2a-s2f cover the A2 adapter; s3a-s3f cover sign-in, verify email, forgot password, the app lock (passcode, idle / hidden lock, 30 s grace, clock changes, passcode once a day / 8 h, 5 wrong = sign out, several tabs, WebAuthn with Chromium's virtual authenticator, the company Face ID switch), invite codes, and Pause / Resume / Remove a worker (s3f: the open phone wipes and signs out, the rejoin keeps the same uid). s3d and s3f run against the real callables on the Functions emulator (`npm run test:app` starts auth, firestore, storage and functions). The emu build alone holds `src/server/js/emu/` (test hooks such as a short idle time); staging and prod builds never do (unit test).
- Still to do on the server side for A3: Firebase Auth password policy minimum 10 characters (real project setting).
  Still to do in the app: see projects/safe-routine/NEXT-STEPS.md ("Client changes still needed").

### Sign-in server functions (step A3)
- createInvite / redeemInvite / cancelInvite / listInvites (callables), cleanupStaleRedeems (daily 03:47 Toronto),
  confirmMemberName, signOutMember. Code: functions/lib/invites.js, rateLimit.js, callers.js.
- Invite codes have 140 bits. Only a SHA-256 hash is stored (invites/{id}, closed to the app). Guessing a code is not
  realistic. Never the owner or solo role.
- Redeem without sign-in makes a NEW account; signed in (verified email = invite email) it adds the EXISTING account.
  The member gets name (typed by the person), inviteName (typed by the owner) and nameConfirmed:false until the owner
  confirms with confirmMemberName. signOutAt, inviteName and nameConfirmed are server-only (rules memberServerFields).
- setMemberState {cid, uid, action: pause | resume | remove} (functions/lib/memberState.js; owner decisions, ROADMAP
  "Removing a worker", Dec 19 2026). Same caller rules as signOutMember. pause / remove: active false, memberState
  "paused" / "left" (+ memberStateAt, memberStateBy), the sign-out of signOutMember (revoke + signOutAt), the
  userCompanies entry {role, active: false, state, at, name}, an audit line. resume: only from "paused" (or an old
  turned-off member with no memberState). A removed member comes back only with a new invite: createInvite accepts his
  email, a signed-in redeem re-activates the SAME member doc (roleLog change "rejoin", written by the server); a paused
  member gets failed-precondition {reason: "paused"} from createInvite and redeemInvite (the owner resumes him).
  The rules: memberState* are server-only, and NO client update may change `active` (memberUpdateLockedFields): turning a
  person off or on is only possible through setMemberState (so never without the sign-out and the audit line).
  Remove also takes him off every team of the company (teams/{id} memberIds / managerIds; array-contains queries in the
  write transaction, only the teams that list him). A rejoin starts clean (owner decision g, Dec 19 2026): teamId,
  teamIds, supervisorId, skillsSignOffs and setupDuplicateOf are cleared, every team that still lists him is cleaned
  again, licence / TSSA details are kept, and rejoinedAt (server-only) makes the Team card say "Rejoined — check licence,
  TSSA and teams" until the owner presses its own button "Licence, TSSA and teams checked" (owner decision i, Dec 19
  2026: confirmMemberName {cid, uid, rejoinChecked: true} removes it and writes an audit line; "Confirm name" no longer
  touches it).
- sendKeptSafety / keptSafetyOffice (functions/lib/keptSafety.js; owner decision h, Dec 19 2026): a red tag or hazard
  report kept on a worker's phone for a job that is no longer his (he can't read the job, so the normal send fails).
  sendKeptSafety {cid, key, draft}: an active member (not the accountant, token not older than signOutAt) sends it; the
  server writes companies/{cid}/keptSafety/{<uid>__<draft key>} (+ files/{n}, one data URL each) and an audit line; a
  retry finds it. Limits: 20 files of at most 1,040,000 characters, 8,000,000 in all; allowed file types as Storage
  (image jpeg/png/webp/gif/heic/heif/bmp, pdf, video/*, audio/*). keptSafetyOffice {cid, op: list | files | resolve,
  id}: owner, dispatcher or Team Leader who may read the item's job (jobCanReadAs); never a technician or the accountant.
  resolve writes the job's timeline line jobs/{jobId}/events/keptsafety_<id> (type hazard, by / byId = the worker,
  recordedBy / recordedById = the office person, note = the draft's content, eventAt = the draft's time) and closes the
  item. keptSafety has no client rules (90-deny-all): only the callables read or write it. Known limits: the photos
  stay in keptSafety (Firestore), not in Storage, and the timeline line says how many there are; the office sees them
  only in the item ("Review"). A safety timeline entry (~pend) for such a job is not covered: the rules refuse
  the line (not his job; the last-technician route needs a hazardId, which these lines do not carry), it stays on the
  phone marked refused, and the office "missing line" notice (kind pendwarn) is refused in the server build until the
  notifications step (S12).
- closeProject also refuses a token older than the caller's signOutAt (review W3, Dec 19 2026; same check as below).
- Every owner callable (createInvite, cancelInvite, listInvites, signOutMember, confirmMemberName, setMemberState)
  refuses an owner whose member doc has signOutAt when the caller's token was signed in before it (auth_time <
  int(signOutAt); no auth_time counts as old): permission-denied, details {reason: "signedOut"} ("Sign in again").
  Callables do not check token revocation, so before this an owner signed out with "lost phone" could still use them
  for up to 1 hour (lib/callers.js ownerMember).
- Known limits (Pause / Remove, Dec 19 2026):
  - pause / remove signs the person out FIRST (revoke + signOutAt), then writes the state in a transaction (safer: access
    stops even if the rest fails). If that transaction fails, he is signed out but still active, with no audit line. It
    is logged with log.error ("setMemberState: signed out on every device, but the state was NOT saved", with cid, uid,
    action) for the operator; the owner gets the error and presses the button again.
  - Remove takes him off the teams in ONE transaction: a person on several hundred teams would go over the transaction
    write limit (500) and Remove would fail (logged as above). Not expected in practice.
  - The plain app's first-setup duplicate clean-up (src/js/01-core-data/02-data-layer.js:196, writes active:false on the
    duplicate person) is refused by the rules now (no client update may change `active`). It is not reached in the
    server build (companies are made by the operator tool and people join by invite), so nothing is lost today; if a
    server first-setup is ever built, that clean-up must go through setMemberState.
  - The phone's wipe (src/server/js/late/07-member-state.js) keeps the person's unsent safety work (owner decision f).
    A red tag / hazard report draft saved before the company stamp (no cid; only in test builds so far) is shown to him
    only in a company where its job is loaded (review S2), and never offered for "Send to the office".
  - A waiting safety timeline entry whose write is refused is marked "refused for good" only after a server read shows
    the person is still active with a sign-in newer than signOutAt (review W2); a refusal caused by the pause itself
    leaves it waiting (sent after Resume / rejoin).
- signOutMember revokes the WHOLE Auth account (every device, every company). Only the company's main owner can sign out
  another owner. The rules then refuse any token signed in before members/{uid}.signOutAt (authFresh; Storage:
  st_authFresh). Not checked against signOutAt (no read budget): a person's own private/main and userCompanies reads.
- Failure counters (ops/rateLimits/redeem, keys are hashes): a wrong code counts for the IP; a real invite's code with the
  wrong email (or a used / canceled / expired invite) counts for the IP and the typed email. Limits per hour: 30 per IP,
  10 per email. The counters only change WHICH error message a failing try gets ("too many tries"); a correct code
  with its own email ALWAYS works. A call with no IP counts under one shared "no IP" key.
- Redeem lock: a redeem marks the invite "redeeming" (a fresh token, the uid the new account will get). A lock older than
  2 min may be taken over by a new try (it reuses the same account). When a failed redeem removes its half-made
  account, it first marks the lock "deleting" in a transaction (only if the lock is still its own, no member doc, the
  account in no company); no redeem try takes a "deleting" lock over. If createUser finds the account already made by a
  paused earlier try of the same redeem, the lock is kept and the person gets `unavailable` (try again in a few minutes).
  A live lock is refused with `failed-precondition` and details {reason:"busy"} (redeemInvite and cancelInvite), so the
  app can tell "busy, wait about 2 minutes" from "already used / canceled / changed" (the app never shows server text).
- Stuck invites (owner decision, Dec 16 2026): listInvites shows a "redeeming" invite as "joining" (joiningSince). The
  owner may cancel it once the lock is older than 10 minutes. The cancel removes a half-made new account (only when it
  is in no company and has no member doc); an account that joined signed in, or is in a company, is kept. If the
  person's member doc exists, the invite is marked used instead ({canceled:false, used:true}). If the account delete
  fails, the cancel answers `unavailable` (try again in 10 minutes). cleanupStaleRedeems does the same after 24 h and
  reopens the invite.
- Operator tool: node tools/create-company.js ... prints the company id first; if the links fail, run the printed
  --links-only command (do not run the full command again). --json prints JSON Lines: {"step":"company",...} then
  {"step":"links",...}; on a links failure {"step":"links","error","retry"}, exit code 3.

Check on the real project before going live (launch blockers):
- Which X-Forwarded-For entry Cloud Functions (2nd gen) / Cloud Run really puts at the RIGHT-MOST place
  (lib/callers.js clientIp uses the right-most entry; the left-most can be written by the client). If it is not the
  client's IP, the IP counters are wrong.
- That a revoke really ends refresh tokens (the Auth emulator does not).
- Firestore TTL policy: collection group "redeem", field "expireAt" (old counters are deleted).
- Composite index: invites (cid ASC, createdAt DESC); add any index the console asks for (cid + status).
- The daily cleanup only ran as a direct call in tests, never through the scheduler.
