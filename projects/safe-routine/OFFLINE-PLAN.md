# SafeRoutine — Full offline work plan (Dec 2026)

Goal (ROADMAP gaps 1, 2, 6): a technician can finish a whole job with no signal; nothing typed is lost;
photos upload from a queue with retry. Safety rules are **never weakened**: anything made offline is
**not recorded until it is sent**, and on send it goes through the same fresh checks as an online save.

## Rules of the design
- Outbox (send queue) in IndexedDB (`sr_offline`: ops, files, drafts); localStorage fallback (no photos).
- Every queued item is tagged `{mode, workspace, user}` and is only sent in the same mode/workspace/user
  (privacy between businesses).
- No duplicates on retry: fixed ids made from the queue item id; patches carry the item id; every write has a timeout.
- Never silently overwrite someone else's change: field-by-field compare with the value shown when the form opened.
  Safety fields (left safe, leak test, statements, red tag steps, status) never auto-merge — conflict shown "Theirs / Yours".
- Records made offline get `madeOffline {at, sentAt, checkedOnSendAt}`; timeline shows "made offline — checked again on send".
- If a check fails on send, the item is **refused but kept** on the phone with the reason; the supervisor is told.

## Allowed offline (queued, checked again on send)
Notes, photos/files, materials, help requests, readings (incl. "left safe" by G2+), leak test record/skip, task ticks,
status steps up to "Working", submit for review, cancel/leave statements, G3 hazard report, G2+ red tag create/edit.

## Online only ("Needs signal — your entries are kept")
Approve/close (incl. Solo finish), red tag removal, gas restore and shut-off correction, send back, undo,
job create/edit/assign/calendar moves/supervision/trade change, team/licence/company rules/settings, QR consent signature.

## Rounds
1. DONE (Dec 2026, rounds 1–1r, last review: no Critical/Warning; all browser suites pass). Never lose typing: IndexedDB wrapper, auto-save + restore prompt on job forms, offline chip, write timeout,
   online-only buttons disabled offline, warning before leaving with unsaved items.
2. Outbox core + new records (notes, photos, materials, help), file upload queue with retry, "Waiting to send" screen.
3. Changes to existing records (readings, leak test, tasks, status steps, submit, cancel) with conflict handling and refusal.
4. Red tags / hazard reports into the outbox; old drafts imported; (owner decision D1) start-up with last synced data.

## Decisions
Decided by Claude (safest choice — owner can change):
- D2: red tag removal, gas restore and shut-off correction are **never** queued offline (online only).
- D3: work sent for a job that was reassigned/closed meanwhile is refused, kept on the phone, supervisor told.
- D4: a waiting safety record (red tag, hazard report, statement) can only be discarded after Export, with a typed confirm.
- D5: "Submit for review" may be made offline; all checks run again on send.
- D6: legal records show both the on-site device time and the time it was sent.

Owner decisions still open:
- D1: keep a copy of company data on the phone so the app can start with no signal? (privacy: customer names/addresses
  on a lost phone — how long to keep, lock/wipe) — may need the lawyer (PIPEDA).
- D7: add a company workspace id to existing live data (one-time write).
- D9 (DECIDED by owner, Dec 2026): a safety timeline line that keeps failing to save gets two warnings on the phone:
  first after 3 days, second 4 days later (7 days from the start). The line is never deleted (kept until saved).
  After 7 days (owner chose A): a notice goes to the office/managers ("job X's safety timeline is missing a line"), a
  permanent banner stays on the phone until it is solved, the office can add the line by hand ("added by hand in place
  of the missing line"), which closes it. Technician work is NEVER blocked by this.
- D8 (DECIDED by owner): form drafts on a phone are deleted when the job is done (completed — a cancelled job's drafts are deleted when the cancelled job is closed), on save,
  on Discard, when the job is reassigned away, and on "Reset example data". No extra day limit.
  Ids (ids only — no typed or customer data) are kept after Discard until the record is confirmed, or deleted with the
  job's drafts when the job is done. No day limit for them either (a new-job form's ids stay until that job is confirmed).
  Exception (owner, Dec 2026): a pending safety timeline line (app text + ids only, no customer data) is NOT deleted when
  the job is done; it is kept and retried until it is saved or the server truly refuses it.

## Platform limits (state honestly)
- Inside a claude.ai artifact there is no service worker: offline works only while the page is already open.
  A cold start with no signal needs the installable app (PWA, roadmap item 3).
- iPhone Safari may delete site data after ~7 days unused. IndexedDB inside the artifact frame must be tested.
- No server transactions: a ~1 second race window remains between the fresh read and the write (same as today's red tag edit).

## Follow-ups from round 1
- Add browser test fixtures with UNREADABLE dates (red tag at, writtenNoticeDueAt, scheduledAt, hazard report at,
  rating change at, closedAt) — round 1p showed the suites would not catch a regression in those checks.
- To test on the real server before republishing: fixed-id notices/timeline entries need read + set permission on
  notifications/* and jobs/*/events/*; real error codes from window.claude.use("db") (the app falls back to message text).
- Build D9 (warnings at 3 and 7 days, office notice, banner, add by hand).
- D10 (DECIDED by owner, Dec 2026, option A): an IMMEDIATE report kept open again for a NEW reason gets its own
  managers' notice and its own timeline line each time (one per cause, never twice for the same cause).
- D11 (DECIDED by owner, Dec 2026): IMMEDIATE-hazard notices look unique and impossible to miss: their own colour,
  hazard stripe, pulsing, warning icon + words (not colour only), stay until opened. Pulsing stops for people whose
  phone asks for reduced motion (the colour and border stay).
  Extended (owner, Dec 2026): ALL safety notices are clear and unique, in two levels so the most urgent still stands out:
  level 1 IMMEDIATE (as above + repeating alert tone + vibration until opened, top banner); level 2 SAFETY (red tags,
  hazard reports, gas off/restore, failed/skipped leak tests, CO warnings, left unsafe, overdue notices, D9 warnings):
  own colour, icon + word, slower pulse, one softer tone + short vibration. "Safety alert sound" on/off per device
  (default on). NEVER block anyone's work. Limits: no sound/vibration with the screen off or the app closed until push
  notifications exist (needs the installable app/server); iPhone browsers do not vibrate.
- D12 (DECIDED by owner, Dec 2026): NEW level-2 SAFETY notices to the supervisor + managers (owner when no supervisor,
  same rule as hazard reports) for: high flue CO warning, job "left unsafe", leak test skipped, written notice overdue.
  "Add the missing line by hand" (D9): owner, supervisor, dispatcher (not accountant, not technicians).
- D13 (DECIDED by owner, Dec 2026): everyone addressed gets IMMEDIATE notices, including the person who caused it (no
  "the app told me nothing"). The alarm must NOT be noisy (people keep working; no embarrassment in front of the house
  owner): gentle chime, every 30 s until opened, vibration; "Silence 15 min" (recorded on the notice; see "Alarm details" below: stops sound and vibration).
  After a reload, an unopened IMMEDIATE notice rings again.
  Colours (owner, Dec 2026): hazard = RED (like a red tag). SAFETY = red family; IMMEDIATE = deeper red + hazard stripes
  + a light sheen moving around the border (no movement with reduced motion). Alarm stays reasonable (gas areas).
  Alarm details (Claude decided; owner said "do whatever you decide", Dec 2026):
  - Opening a notice stops its alarm on that phone at once, even with no signal; the "read" mark is sent later.
  - "Silence 15 min" stops the sound AND the vibration (quiet in gas areas / in front of the home owner). The red
    colour, the stripes, the moving border and the banner stay. The silence is recorded.
  - The person who caused a notice: IMMEDIATE notices show unread and ring (as decided). Their own level-2 SAFETY
    notices show in their list, marked as their own, but do not ring (they just did the action).
  - "Left unsafe" sends one SAFETY notice, not two.
  - "Written notice overdue" is checked only on office devices (owner, supervisor, dispatcher, manager); each red tag
    sends it once.
  - (After round 2e review; Claude decided under the owner's "follow your recommendation"; owner may change it.)
    If the server truly refuses a safety timeline line (it can never be saved from the phone), the office gets the
    "missing line" notice AT ONCE (same notice as the 7-day one) and can add the line by hand. The phone keeps the
    line's text until the office has added it.
    If a safety notice to the office (D12: high CO, left unsafe, leak test skipped) cannot be sent — the server says no,
    or it is still unsent after 30 minutes — the person is told once: "not sent yet — it is tried again; call them now".
    It keeps being retried.
  - (After round 2f review; Claude decided.) If the office notice about a refused line ALSO cannot be sent, the person is
    told once: "The office could NOT be told — call the office now and ask them to add this line by hand", and the
    banner says so (never "being sent" when it is not).
    A refused line is cleaned up from the phone when the line is found on the server OR the office notice shows it was
    solved. If this phone can read neither (no access), the banner changes to "Office told — nothing more this phone can
    do" (quiet, no pulse) and the phone checks only once an hour.

## Offline round 2 (safety notices, alarm, D9–D13) — DONE (Dec 2026, rounds 2a–2h, last commit 944ad29)
Last review: no Critical; its one Warning fixed in 2h; all 26 test suites pass on the final file.
Follow-ups (small, not blocking):
- Hard-refused office notice + both reads refused: reads stay every 5 min (could move to 1 hour; banner stays red).
- Office notice deleted on the server after "office told": quiet state ends and it says "was told"; should send it again.
- Old-format kept line saved before round 2a has no causeId → one possible false "call them" toast (use immCauseOf).
- Office notice failing with an expired sign-in ("auth"): the person is never told to sign in again.
- 7-day case with a refused office notice: "being told" and "could NOT be told" toasts appear back to back.
- Must test on the REAL database before publishing: error codes, transactions, where()/orderBy/limit, read-mark and
  notice permissions. Until then, "refused" from message text is treated as a temporary error.
