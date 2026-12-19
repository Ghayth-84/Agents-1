# Next steps (paused Dec 16 2026, owner's request to save usage)

Draft — finished at the end of the session.

## README texts: DONE Dec 19 (server/README.md "Sign-in server functions (step A3)", tight paths, S-auth, gaps)

## Client changes still needed (src/server/js/late/03-auth-ui.js)
1. redeem "already-exists" text: "An account with this email already exists. Sign in first, then use the code."
2. Signed-in "I have an invite code" form (code + optional name) → SRS.callable("redeemInvite", {code, name}) on the
   sign-in app, no email/password; reload userCompanies after. permission-denied → "This invite is for another email, or
   verify your email first."
3. Invite form role list: drop "solo" (server refuses it).
4. Team card: "Name not confirmed (owner typed: X)" when nameConfirmed === false + Confirm button → confirmMemberName
   {cid, uid, name?} with {company:true}.
5. Invite list: status "joining" with joiningSince ("Joining… since 14:02"); Cancel button on it (greyed until +10 min or
   handle the refusal); failed-precondition text "Someone is joining with this invite right now. Try again in a few
   minutes."; cancel answer {canceled:false, used:true} → "This person has already joined", reload.

## Rules change for inviteName / nameConfirmed: DONE in 5363019 (memberServerFields, server-only)

## Invite functions: review of round 2 (17b5f72) = Ready, open items for next week
DONE Dec 19: items 1 and 2 below (createUser race keeps the lock; cancel with a failing delete says "try again in
10 minutes"), with 4 tests. App: map the new error code `unavailable` (redeem: "The invite is busy. Try again in a few
minutes."; cancel: "Could not finish the cancel. Try again in 10 minutes.").
  Review of 6cbf7c1 = Ready. App warning (03-auth-ui.js:26, :32): redeemMsg shows `unavailable` as "Can't reach the
  server" and failed-precondition on a live lock as "already used or expired" — give "busy, wait about 2 minutes and try
  again" its own text (owner to approve the wording).
Tests by the reviewer: test:functions 168/168 twice, s3d 45/45 (scratch copy, ports +3000).
1. Warning (low risk), `server/functions/lib/invites.js:215` and `:222`: a request paused > 2 min between
   userByEmail and createUser can leave an unverified account that no invite names (the other try gets
   uid/email-already-exists and clears redeemUid). Fix: on either error, look the email up again; if it now belongs to
   this uid, keep the lock with redeemUid (like W-b). The comment at :214 is wrong for this race. Add a test.
2. Suggestion: cancelInvite when deleteUser fails (:484) gives INTERNAL and the owner waits another 10 min; give a clear
   message. Tests to add: that case, and the "deletedLost" result. Make the cleanup tests check exact counts, not `>= 1`.
3. **Owner decision needed:** an account made by a request frozen > 10 min (after a cancel / cleanup) is unverified and
   in no company, and no code ever removes it. The person can recover (sign in, verify, join signed in; or password
   reset). Do we want a sweep that removes old unverified accounts that are in no company? (Not chosen yet.)
4. Flaky tests: copyTagFiles / strip trigger fail 1–3 times per full run when two emulator sets run at once ("A file
   name must be specified" = Storage emulator event with an empty name, then a timeout kill). Not reproduced on a quiet
   machine. Possible cheap guard: `if (!event.data.name) return` in the strip trigger (`functions/index.js:55`); not
   proven. s3e lock-screen Tab / Shift+Tab checks failed once each in two full runs and passed alone: look at them.

## Rules (commit 5363019): S11/S13 round 2 + S-auth + server-only member fields
Tests: rules 781/781, app-on-emulator browser 296/296, unit 29/29.
- DONE Dec 19 (rules + tests): expense attachments max 7 (create AND replace), help requests stay 20. App part still to do:
  Change 45-jobsubs.rules (the shared attachment pattern), tests, re-measure the expense replace cost; app addBar /
  saveAttachments must stop at 7 (expense) / 20 (help).
- App changes the rules now need: write `siteCustomerId` on consent records; the red-tag clear of other jobs must happen
  in the same session as recording the danger (tag/update must be < 10 min old).
- Not checked against signOutAt (no read budget): a person's own private/main and userCompanies reads. (storage.rules: done
  Dec 19, 44790e5.)
- DONE Dec 19: the tight-paths text is in server/README.md.

## Review of the rules commit 5363019 = Ready (rules 781/781; worst-case cost probe with signOutAt on every member 604/604; 13 of 13 mutation probes caught)
DONE Dec 19: items 1 and 2 below, and the stale comments / test title of item 3 (rules 783/783).
Fix next week (after the 7-attachment change):
1. Warning: `server/storage.rules:113-120` (st_role / st_roleOf) checks neither email_verified nor signOutAt, though it
   already reads the member doc — add both there (no extra read). An unverified account made by redeemInvite gets file
   access today. Fix the comment at `rules/05-helpers.rules:23-25` too.
2. Warning: the CI cost guards for the tightest paths do not seed signOutAt on the writer (notifications.test.js:359-366,
   jobs.test.js:1099, technician form save in customers.test.js). Seed it so CI tests the worst case.
3. Suggestions: own private/main read → add authFresh (one read, fits); jobs_unsentDeleteOk own branch → add
   jobs_role(cid) != ''; stale comments (signOutMember.js:11-14, invites.js:243-244, confirmMemberName.js:8, test title
   "not 1-12 digits" in company.test.js); small tests (no auth_time with signOutAt set; signOutAt "-1").
Owner questions next week:
- Red-tag clear of other jobs is refused if it reaches the server > 10 min after the tag (phone offline / app killed):
  "left safe" then stays on the other jobs. What should the app show or do?
- Old consent records without siteCustomerId: technicians can't read them any more (office can). OK if there is no live
  data — confirm.
- email_verified is required: phone-number or anonymous sign-in would be locked out. Confirm only email sign-in.
- Invite review item: a sweep that removes old unverified accounts in no company? (see above)

## NEW (owner, Dec 19 2026): Pause / Remove a worker, come back with a new code (ROADMAP "Removing a worker")
Research done (other apps keep history and simply reactivate; none asks for a new code; our choice is stricter, by the
owner). To build: member state "paused" / "left" + who/when (rules + add-only log); createInvite / redeemInvite accept
a "left" member and re-activate the SAME uid; Pause/Remove buttons in Team call signOutMember too; open-jobs warning
list; app wipes its own local data when it sees it is paused/removed; tests. Lawyer: D18.

## Invite screens: DONE Dec 19 (741d496 + fix round 58e74ca), re-review = Ready
Small test suggestions left (not blocking): s3d S1 test could pass without the fix if the cancel answer arrives after
the 3 s stubbed load (make the delay 8 s or check the order of requests); s3d 3c joined case should assert the stub
answered INTERNAL; joinedAnyway's extra read may keep the Join button busy ~10 s offline (cap with a 5 s race).
Not done on purpose: in-app join of a SECOND company (waits for a company picker, owner Dec 19).

## Order for next week
1. Expense attachments max 7 (rules + tests + app). 2. Storage rules + cost-guard seeding + rule suggestions.
3. Invite functions small fixes (lines 215/222 race, cancel message, tests). 4. Paste README texts.
   (1-4 DONE Dec 19.)
5. App screens (03-auth-ui.js: client list above). 6. Owner questions above. 7. Final combined check: review of all
changes since 0fc1ae2 + full test suites (rules, functions, app on emulators, 58 browser tests).
