# A2–A5 build plan: connecting the app to Firebase (Dec 2026)

A plan agent wrote this from the code (read-only; nothing in it was run). It refines ARCH2-PLAN.md steps A2–A5.
Owner questions are at the end. Nothing in them is decided until the owner answers.

## Facts that change the plan
1. 12 collections the app uses have no Firestore rules yet. The deny-all rule refuses them all:
   customers, equipment, teams, notifications, vanstock, feedback, consent, auditlog, and the job
   sub-collections media, materials, help, statements. New rule steps are needed before A5 (S11–S13 below).
2. The Firebase SDK works without a bundler. `server/node_modules/firebase` (13.5.0) has classic-script "compat"
   files (app, auth, firestore, storage, functions) that set a global `firebase`. They can be inlined (drop the
   last `//# sourceMappingURL=` line). The non-compat files import from gstatic URLs and cannot be used.
3. There are 58 browser tests (ex1, the A1 export test, was added).
4. The app writes no batches today, but the rules need multi-document writes (job + statusLog, member + roleLog,
   note + noteHistory, job + projectCards, job + counter). The adapter must add `batch()` and must add the extra
   documents inside the app's own transactions.
5. firebase-admin / firebase-functions are not installed yet. The auth emulator is not in server/firebase.json.

## Shared design
### Server build without breaking the default build
- Server-only code lives in a new folder `src/server/` (build.js does not walk it, so the "every file included"
  check still holds).
- Two slot lines in `src/template.html`: `<!-- @server-slot head -->` before the first app `<script>`, and
  `<!-- @server-slot late -->` before the 13-preview-seed `<script>` (the one that ends with `boot();`).
- Default build: build.js deletes each slot line (newline included), so index.html stays byte-identical
  (`node build.js --check` and `git diff --exit-code -- index.html`).
- `node build.js --server [--target emu|staging|prod] [--out <file>]`: fills the slots with
  `src/server/vendor.json` (the compat SDK files, version 13.5.0, SHA-256 checked), `src/server/js/head/*.js` and
  `src/server/js/late/*.js` in name order; injects `const SR_FIREBASE = {...}` from `src/server/config/<target>.json`.
  Only the `emu` target may have emulator hosts. Default output `dist/saferoutine-server.html` (git-ignored).
- The head adapter defines `window.claude = {use(name)}` ("db" → Firestore adapter, "assets" → Storage,
  "downloads" → Blob links), so `boot()` runs in "live" mode without changing shared code. The late slot replaces
  `boot()`; the server boot never falls back to example data.

### Adapter files (`src/server/js/head/`)
| File | Job | Step |
|---|---|---|
| 01-fb-init.js | one named Firebase app per company; `ignoreUndefinedProperties`; emulators only when `SR_FIREBASE.emu` | A2 |
| 02-paths.js | add `companies/{cid}/` to every path; `app/config` → `config/main`; `users/{id}` → `members/{id}` + `private/main` | A2 |
| 03-values.js | Timestamp → ISO text on read; per-path server-time field table (`serverTimestamp()`); side table to write unchanged timestamps back as Timestamps | A2 (grows in A5w) |
| 04-refs.js | doc / query / snapshot wrappers; `exists`, `id`, `data()`, `metadata.fromCache/hasPendingWrites`; error codes pass through | A2 |
| 05-tx-batch.js | wrapped transactions (remember reads so views can add docs), `batch()` | A2 |
| 06-view-members.js | member public/private split and join; role change + roleLog in one batch | A2 |
| 07-view-jobs.js | contact split, unsent docs, statusLog, counter create | A5w-jobs |
| 08-view-notes.js | noteHistory, officeEvents, lost reason | A5w-notes |
| 09-view-safety.js | updates docs folded on read, contact/main, equipment pass | A5w-safety |
| 10-assets.js | Storage upload returns a path, not a URL | A2 upload; display in A5w-files |
| 30-role-reads.js | a full collection read becomes the union of the queries the role may run | A5 |

### Offline cache
- A2–A4: memory cache only (no `enablePersistence`), so a refused queued write is not lost silently and one
  user's data is not cached for the next. Offline `get()` still returns cached copies with `fromCache:true`.
- A5: `enablePersistence({synchronizeTabs:true})` for the roles the owner chooses (question 6); on sign-out
  `waitForPendingWrites` check, then `terminate()` + `clearPersistence()`.

## Steps
### A2: server adapter + `build.js --server`
Files: build.js, src/template.html, src/README.md, .gitignore, src/server/**, tests/server/**,
server/firebase.apptest.json.
Boot: wait for auth → if not signed in show "Not signed in" (login comes in A3; tests sign in by script) → read
`userCompanies/{uid}` → set `window.claude` → load → if the load fails show "Can't reach the server" + Reload.
Work list: slots + `--server` + proof index.html is unchanged; vendor inlining with version/hash check; 02-paths
and 03-values with node unit tests; 04-refs and 05-tx-batch; 06-view-members; late/01-boot.js + window.claude shim;
test config + harness; browser tests s2a (owner boots on seeded data), s2b (Settings save lands at config/main),
s2c (Team edit split public/private), s2d (offline write → "may still arrive", createCheck "unknown"), s2e
(refused write → `kind:"refused"`); "Server build" section in server/README.md.
Done when: the 58 default tests pass, `build.js --check` passes, index.html unchanged, s2 tests pass.

### A3: real login + invite codes
Email + password login; accounts only through an owner's invite. Redemption runs as a callable Cloud Function
(`createInvite`, `redeemInvite`, `cancelInvite`, `listInvites`, `signOutMember`). `invites` has no client rules.
Company creation is an operator tool `server/tools/create-company.js`. Auth UI in `src/server/js/late/02-auth-ui.js`.
Small no-op hooks in shared code (draft scope = company id; "Add person" → "Invite person"; person picker hidden;
access log sends only the signed-in person's own lines). Rules work: email-verified check and `signOutAt` check
(changes `isMember`; every rule test file is affected). Tests s3a–s3g.

### A4: user-id migration tool + workspace id
A pure transform `transform(exportJson, {cid, uidMap, now})` from the A1 export file to server documents:
rewrite every user-id field (DATA-MODEL §3, incl. ids that contain a uid); member public/private split + one
roleLog entry; config/main + pledge fields; counter = highest JOB-n + 1; contact split + siteShort; note versions
→ noteHistory; office lines → officeEvents; unsentlost reason split; hazard address → contact/main; projectCards
from jobs; ISO server-time fields → Timestamps; check customerId / siteShort / tz / scheduledAt (the rules re-check
them only on change). Emulator writer uses `withSecurityRulesDisabled`. Tests: unit per field rule; after import a
no-op edit of every member, a technician lists his jobs, an office edit; round trip export → import → export.
Files: server/tools/migrate/**, server/tests/migrate.test.js.

### A5: loading by role
`30-role-reads.js`: owner/accountant read whole collections; technician/Solo `technicianId==uid` +
`supervisorId==uid`; dispatcher/TL `teamId==t` per managed team + `supervisorId==uid`; unassigned jobs under the
"office" company rule. Sub-collections only for open jobs / the job on screen. A refused contact doc means the
window is closed (leave the field out). Technicians never read customers (use `contact/main.customerName`).
Replace the 30-second re-read and 15-second notification poll with `onSnapshot` listeners (question 10).
Shared changes: `tssaOk` reads `tssaOnFile`; access-log screen shows the real role; Team role/active saved as its
own write; Team form maxlength 100 / 300. Needs S11–S13 first.

### A5w: write shapes (parallel sub-steps after A5)
A5w-jobs (statusLog, counter create, contact split, unsent, hand-over/Forward shape), A5w-notes, A5w-safety,
A5w-projects (card in batch, no close, no customer change), A5w-files (keep the path, getBlob, no `data:`).

## New rule steps needed before A5
- S11: customers, equipment, teams.
- S12: notifications (after question 11), vanstock, feedback, consent, auditlog.
- S13: job sub-collections media, materials, help, statements.
- S-auth: email-verified and signOutAt checks (after questions 4 and 5).

## Test harness
`server/firebase.apptest.json`: same rules, own ports (firestore 8180, auth 9299, storage 9399, functions 5101,
hub 4410, logging 4510), project `demo-saferoutine-app`. The page is served at `http://localhost:8765/` through
Playwright `page.route` (localhost is a secure context); emulator hosts pass through, everything else is aborted.
Seeding through `@firebase/rules-unit-testing` + the auth emulator REST API. One company id per test.

## Risks
Missing rules (S11–S13); emulator easier than production (indexes, cost limits: keep a query catalogue +
firestore.indexes.json, test on staging in A11); rule cost limits on job writes; refused offline writes lost
(memory cache until A5); mixed ISO/Timestamp values break `orderBy` (A4 conversion); `undefined` values
(`ignoreUndefinedProperties`); compat SDK adds ~860 KB (pinned hashes); overriding globals (build check that each
overridden function still exists); polling cost (listeners); emulator target in production (target guard).

## Owner answers (Dec 16 2026)
1. Claude's technical choice: byte-identical default build in A2; from A3 small hooks that do nothing in the
   default build (all default tests must pass).
2. We create each company and its first owner with the operator tool (pilot).
3. Invite: one use, 7 days, bound to the email, role set by the owner, code shown in the app for the owner to send.
4. Blocked until the email is verified, enforced by the rules.
5. Lost-phone sign-out works at once; unsent safety work on that phone is kept and sent only if the same person
   signs in again.
6. Offline copy for field roles only (technician, Solo); office roles keep data in memory only.
7. The live claude.ai copy holds no real data (test only). The migration tool is built and tested, not run on
   real data.
8. siteShort for old jobs: the tool guesses + a review list.
9. Refused actions are shown disabled with a short reason.
10. Claude's technical choice: instant listeners instead of 30-second polling.
11. Notifications: one notice per recipient.
12. A customer edit also updates that customer's open jobs (closed jobs keep what was recorded).
13. Minimum password length: 10.
14. App lock (added by the owner): required for all; locks on open, after 5 minutes idle and when the app is left;
    Face ID / fingerprint (WebAuthn platform authenticator) when available, always a 6-digit passcode backup
    (stored only as a salted hash on the device); 5 wrong passcodes = sign out, unsent safety work kept for the
    same person. Part of A3 (src/server/js/late/02-auth-ui.js area); server build only.

## Owner questions (as asked)
1. Byte-identical default build only in A2, then small no-op hooks (recommended), or always?
2. Who creates a company and its first owner? (a) us with the operator tool (recommended for the pilot),
   (b) a self-serve page with a creation code, (c) open sign-up.
3. Invite codes: one use, 7 days, bound to the email, role set by the owner, code shown in the app for the owner
   to send (recommended)? Or emailed by the system (needs a mail service)?
4. Block all use until the email is verified, enforced by the rules (recommended), or only a reminder?
5. Lost-phone sign-out: at once (recommended) or within ~1 hour? Unsent safety work on that phone is kept only if
   the same person signs in again (recommended)?
6. Offline copy: every role, field roles only (recommended), or nobody until the PWA step? (lawyer C1)
7. Migration: does the live copy hold real data? Who supplies emails? Pre-chosen uid + invite (recommended)?
   Copy old photos into Storage? (data-residency lawyer question)
8. `siteShort` for old jobs: tool guesses + review list (recommended), or the owner types them?
9. Refused actions on screen (project close, paying-customer change): hide, or show disabled with a reason
   (recommended)?
10. Live updates: instant listeners (recommended) instead of 30-second polling?
11. Notifications on the server: one notice per recipient (recommended) or by role/team (less private)?
12. Per-job customer copy: a customer edit also updates open jobs (recommended), or snapshot only?
13. Minimum password length: 10 (recommended)?
