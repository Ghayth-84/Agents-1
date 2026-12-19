# SafeRoutine — Roadmap (owner decisions not built yet)

## Field money + accounting connection (owner decision, Dec 2026: option A)
SafeRoutine does **not** become full bookkeeping/accounting software. A licensed accountant keeps the
real books in the company's accounting software.

Build inside the app ("field money"):
- Quotes and invoices from jobs (labour, parts, HST, company HST number on the invoice).
- Payments received (cash, card, e-transfer) and unpaid invoices.
- Expenses and receipts (partly exists).
- Simple reports: money in, unpaid, job profit.

Connect out:
- Export (CSV) first; later a direct connection to QuickBooks Online, Sage 50 Canada or Xero.

Payments section (owner, Dec 2026):
- Company setting "who collects": technician on site / office only / both. Solo collects themselves.
- Each company edits its own list of payment methods: cash, cheque, Interac e-Transfer, card on the company's own
  terminal, financing, plus "add your own method".
- When a technician takes a payment on site, it is recorded in the app on the job/invoice and goes straight to the
  office (who, when, amount, method, reference/receipt photo). The office sees it at once and confirms it.
- Step 1 (no server needed): RECORD payments only. The card is charged on the company's own terminal or app
  (e.g. Square, Moneris, Stripe, Helcim, Clover — whatever they already use); the app never sees card numbers.
- Step 2 (needs the real server): connect ONE payment provider so the app can send a "pay now" link or take card
  payments. Which provider is decided later after research (fees, Canada support, Interac); a lawyer/accountant checks
  the contract and card-data rules first.
- Receipts (owner, Dec 2026): for any payment taken on site (cash included) the technician can EITHER send the
  customer a receipt from the app (opens the phone's email/SMS with the receipt filled in; automatic sending needs the
  server later) OR write a paper receipt and take a photo of it, which is saved on the payment. Each app receipt gets a
  receipt number. Receipt wording/required fields (HST number etc.) to be checked by an accountant.
- Payment note (owner, Dec 2026): every payment has an optional note box, e.g. "paid half, rest next visit",
  "cheque dated next Friday", "customer will e-Transfer tonight". The note goes to the office with the payment.
- Never store card numbers in the app.

"Accountant pack" (owner idea, Dec 2026; Claude agreed) — build with Payments step 1 (needs the money data first):
- Many small companies have NO accountant inside the company. The app collects the money records by itself and makes
  ONE summary file for a period (month / quarter / year). The owner or a manager sends it to the company's real
  licensed accountant (CPA), who does the real books and the tax.
- Three cases, one feature:
  1. No accountant in the company: the app makes the pack; the owner/manager downloads it and sends it.
  2. An accountant user in the app (bookkeeper): they review the pack, fix what is wrong, then send it to the CPA.
  3. The accountant user IS the licensed CPA: they use the pack themselves.
- The pack is a summary of records, never advice: no tax decisions, no "you owe X". It says clearly "made by
  SafeRoutine from the records entered; not reviewed by an accountant" until a person marks it reviewed.
- Contents (first ideas, to confirm with an accountant): invoices, payments received (by method), unpaid invoices,
  HST collected on invoices, expenses and receipt photos, refunds/credits, a warning list of gaps (job done but no
  invoice, payment with no invoice, receipt with no photo, records changed after the period was sent).
- Format: a readable PDF summary + CSV/Excel files (one per list) + receipt photos, in one ZIP. Later: direct
  QuickBooks / Sage / Xero connection (see "Connect out").
- Each pack is saved with who made it, when, period, and who sent it; a record changed after sending is flagged.
- Customer data in the pack: only what the accountant needs (lawyer question F3).

Open questions for later:
- Which accounting software the first customers use.
- HST wording/rules on invoices: confirm with an accountant (not guessed).
- Online card payments need a payment provider and a real server.

## Ideas taken from ServiceBox research (owner: yes, Dec 2026) — build after trade paths
1. Maintenance agreements: yearly service contracts that create visits automatically and remind before they end.
2. Recurring jobs: repeat visits (e.g. every 6 months) that land on the calendar or the Unassigned tray.
3. (Field money + accounting connection — see above.)
4. Timesheets: check in / check out per job; hours for payroll (export).
5. "On my way" message to the customer. Without a server: open the phone's SMS/email app with the message filled in. Automatic sending needs an SMS/email service + server later.
6. More than one technician per job (e.g. G2 + G3 helper; fits R32 supervision).
7. Custom checklists per appliance type, built by the owner (e.g. "boiler annual check").

Not now: customer portal with online payments (needs server + payment provider), live GPS tracking (privacy), full warehouse inventory (van stock covers the field), automatic assignment / route optimization.

## Inventory / van stock (research Dec 2026 — owner asked to beat the best apps)
Full report: `reports/Field service inventory features.md` (notes in `research_notes/`). Most sources were seen only as
search summaries (network blocked); the report labels each claim. Design below is Claude's proposal, not sourced fact.
Lesson: every extra tap is skipped by technicians, so stock must move as a side effect of closing a job, work offline,
and never block the tech. Small shops' real tool today is a spreadsheet + a fixed restock day + a monthly count.
- Step 1 (offline, no server, grows the existing Van stock):
  - optional quantity + min/max per van item (ok/low/out stays for shops that don't count);
  - append-only movement log (who, when, van, item, +/−, reason, job); totals computed from it — also fixes the risk
    that an office "Restocked" and a technician's offline edit overwrite each other (one record per person today);
  - job part with source "Van stock" comes off that van when the job closes, with one-tap undo;
  - negative stock allowed with a warning + a "fix count" list for the office (owner, Dec 2026);
  - restock list shows WHY ("on hand 2, min 3 → bring 4"); office "Restocked" writes log lines;
  - monthly van count on the phone with reason codes (used not recorded, damaged, lost, found, other);
  - counter purchase on a job: supplier, part, qty, cost, optional receipt photo (never card numbers; LAWYER G5).
- Step 2: van templates; shop ↔ van transfers; supplier price-list CSV import with undo; order list shared as PDF/CSV
  with partial receiving; supplier web-store link; barcode scanning (iOS Safari support must be tested).
- Step 3: Ontario refrigerant cylinder log + leak-test notice — only after the owner adds refrigeration (CODE-RULES R34)
  and the lawyer answers LAWYER-QUESTIONS G1–G7. Every field "Not checked" until approved.
- Before building: show 2–3 technicians a paper mock-up of "used on job → van" and "monthly count".

## Privacy between businesses (owner requirement, Dec 2026) — MUST for the real login/server
One person can belong to more than one business (e.g. employed G2 at Company A and also a registered
Solo contractor with his own business B). The businesses must NEVER learn about each other.
- Each business is a separate, sealed workspace (its own data: jobs, customers, calendar, red tags, files, audit log).
- No data, search, notification, calendar entry or report crosses from one workspace to another.
- The person's licence details are entered separately in each workspace (no shared profile visible to both).
  Optional later: a private "personal profile" only the person sees, copied into a workspace only when they choose.
- On the phone, the person switches between workspaces; each switch shows only that business.
  Any combined "my day" view (both calendars) exists only on the person's own device, never on a server view
  that either business can read.
- Owners/admins of a business see only their own workspace's users — not whether a user also works elsewhere.
- Server design must enforce this (server-side rules), not just hide it on screen.
- Today's prototype: each published copy has its own database, so two companies are already separate;
  the rule above is for the real login/server version.

## Gaps to beat ServiceBox (from 217 user reviews — see research_notes/.../servicebox_complaints.md)
Priority (repeated complaints; SafeRoutine status):
1. Full offline work — finish the whole job with no signal (ServiceBox 2026 offline is read-only). SafeRoutine: only red-tag/hazard drafts work offline today → build full offline queue.
2. Never lose data — auto-save every field. SafeRoutine: drafts kept on re-render, but no auto-save of all forms → build.
3. Real phone-first app, fast, stays logged in. SafeRoutine: phone-first frame done; real login + installable app (PWA) needed.
4. Clear dispatch board, one column per tech. SafeRoutine: done (calendar, round 15).
5. Fast materials entry. SafeRoutine: van suggestions exist → add quick-pick, barcode later.
6. Photos that always work (compression, retry, queue). SafeRoutine: compression done → add upload queue/retry.
7. Job + equipment history in the tech's hand. SafeRoutine: equipment passport exists → make it 1 tap from the job.
8. Audit trail + no deletes. SafeRoutine: done (history, audit log).
9. Simple owner dashboard / KPIs. SafeRoutine: reports exist → add a KPI home for owner.
10. Reliable search. SafeRoutine: palette search exists → test at scale.
Keep ServiceBox's strengths: easy to use, quote → job → invoice with no re-typing, timesheets from job time, accounting sync, Canadian taxes.

## Trade paths (R34)
- Gas: built.
- No-licence trades: building.
- Electrical / Plumbing: research done (TRADE-RULES-RESEARCH.md); rules need owner approval before building.

## Technician proof of own work (owner requirement P9/P10, Dec 2026)
- Photos of work done and of tags left (red tag, "last technician" service tag) with time stamps, kept in the office record.
- "My work" history: the technician opens their own finished jobs (photos, readings, leak tests, tags, statements).
- Automatic personal proof copy (weekly / 2 weeks / monthly; file or link) with initials only + job number + appliance
  serial; each record has a record number and fingerprint (hash). Needs the real server for scheduled sending; first
  version: a "Download my work record" button for a chosen period. Lawyer to confirm.

## Personal workspace (owner idea, Dec 2026) — build after the real login (Architecture part 2)
Case: a technician is an EMPLOYEE of a company that does not use the app, and wants to use it for himself only.
Different from Solo (own business, bills customers) and from "Technician proof of own work" (employer uses the app).
- A third workspace type, "Personal". Sealed like every workspace: the employer never sees it or knows it exists.
- Claude's recommendation for version 1:
  1. Work log: each visit with what was done, readings, photos and tags left (same job screen, no billing).
     Address: street + city only (no house number) until the lawyer answers D7.
  2. Hours: own punch in/out, totals per day and week.
  3. Income: who pays me, pay type (hourly / per job / piece rate), expected pay from hours or jobs, actual pay typed
     from the pay stub, and the difference shown. No labour-law numbers (overtime, minimum wage) until a checked
     source exists ("Not checked" rule).
  4. Export: PDF/CSV for a chosen period (taxes, a dispute with the employer, a CV).
- Later: expenses and mileage for his accountant (no tax advice); licences/certificates with expiry reminders.
- Growth: a Personal user can later become Solo (his workspace becomes his own business) or invite his company.
- Owner to decide when built: price/free tier, and the version-1 list above. Lawyer: D7.

## Learning folders + long-term records (owner idea, Dec 2026 — reminder, NOT now)
- "Experience" folders: how each type of person (technician, G2/G1, dispatcher, office, Solo, by trade) really uses the
  app — actions, steps, time taken, where they get stuck. Used later to improve the app step by step.
  Privacy: store it without names where possible (role + trade, not the person). Tracking workers' actions may need a
  written electronic-monitoring policy for employers (Ontario) — lawyer to confirm. Never mix customer data into it.
- "People records" folder (office only): full customer and job history kept long-term so the company can answer a
  government/TSSA/legal question about a job from years ago. Owner decision P1: the office may keep names long-term.
  Lawyer to confirm the retention period (PIPEDA says keep only as long as needed — a stated reason and period is
  required), plus a lock, access log, and export. Technicians still see only what they need (P3–P8).
- Owner idea (Dec 2026) for after a job is done — NOT decided, lawyer to confirm periods:
  - Technician: customer details become hidden/inactive when the job is done (matches P8).
  - Office: done jobs move to a separate "Completed jobs" area; customer details kept there (owner said 1 year here,
    "forever is no problem" earlier — conflict to settle with the lawyer; the legal-question use needs several years).
  - App's own safety data (red tags, hazard reports, timeline, readings, serials) kept long-term. If it is linked to an
    address or a person it is still personal information, so keep it by job number/serial and limit who can link it.
  - Decided now (Dec 2026): a pending safety timeline line on a phone is kept until it is saved, even after the job is done.

- Build after: privacy design, technician proof, real login/server (needs a server — cannot live only on phones).

## Privacy build (next) — owner decisions, Dec 2026
- **Address for technicians (changes P3/P7):** the full address and map show from **24 hours before** the visit, stay
  during the job, and disappear when the job is done. Before that: street and city only. In that same window the
  technician sees **all their appointments for that day** (times + addresses) so they can plan the route, when to
  leave, and when to buy parts between visits.
- **Red tag (changes P4):** the technician fills the **paper red tag by hand**, then shares it with the app as photos
  (front/back) + an optional note + a few quick taps (which appliance, IMMEDIATE or not, gas off yes/no). The customer's
  name is NOT typed into the app (it is on the paper tag in the photo). Normal taps, not "press and hold".
  Then a short checklist of ticks (owner: keep): customer told, gas utility called, gas off at (appliance valve / main
  at the meter / by the utility), written notice given. No typing. This keeps rules R1–R3, R12, R13, R21–R23 as they
  are (still "Not checked" until the owner approves them against the codes).
  Learning tip (owner, Dec 2026): above the 3 taps, a short tip explains WHY they are needed. It shows open the first
  times, then folds into an "ⓘ Why these 3 questions?" line the person can open again. Draft text:
  "Why these 3 questions? The app can't read handwriting. Your answers let it: (1) link the tag to the right appliance,
  (2) start the red IMMEDIATE alarm and tell the office if it is an immediate hazard, (3) show MAIN GAS OFF to everyone
  who goes to this address. Your photo stays the official record."
  (Wording to be checked by the owner; no code rule is claimed in it.) In the app they are called "3 quick questions":
  each is one question answered with one press of a big button (e.g. IMMEDIATE? [Yes] [No]) — not 3 fast clicks.
- Red tag build plan (Claude, Dec 2026, from the owner's answers above): a NEW red tag opens as a quick screen in 4
  parts: (1) photos of the paper tag — Tag front (required) and Tag back — plus an optional note; (2) the learning tip
  "ⓘ Why these 3 questions?" (open the first 3 times for each person, then folded); (3) the 3 quick questions as big
  buttons — which appliance, IMMEDIATE hazard Yes/No, gas shut off Yes/No (if Yes: appliance valve / main at the meter /
  gas utility confirmed); (4) the tick list — customer told, gas utility called, written notice given — each tick
  records the time "now" (changeable later). Everything else in today's form (times, "how", code clause, TSSA, no-tag
  reason, utility reference) moves under "More details" and is unchanged. Same stored fields, so R12/R13/R21–R23,
  INCOMPLETE and overdue rules work exactly as before. The customer's name is never typed. Editing a saved red tag and
  the G3 hazard report form are not changed in this step.
  IMMEDIATE question (owner, Dec 2026): starts EMPTY on a new red tag; the technician must tap Yes or No before saving.
  With no answer, EVERY save (incl. "I had to leave the site" and "Save as incomplete") is blocked until Yes/No is tapped
  (owner, Dec 2026).
  Tag attached (owner, Dec 2026): a quick question "Tag attached to the appliance?" [Yes] [No → why]; a photo never sets it.
  Description (owner, Dec 2026): a Tag front photo is enough; with no typed note the record and alerts say "(no
  description typed — see tag photo)". The text is added only when the record is built (never into drafts) and only if
  the Tag front photo is really in the record.
  Old records (owner, Dec 2026: "the photo decides" / الصورة هي الحكم): on any save, new or old, the fallback text is
  present exactly when a Tag front photo is in the record — added if a Tag front photo is there and nothing was typed,
  removed if the Tag front photo is removed or relabelled. "No red tag needed" still needs the IMMEDIATE Yes/No (owner).
  A red tag started from a G3 report keeps the report's level filled in (shown in the banner); old drafts keep their level.
  Tip text (owner approved Claude's draft, Dec 2026; wording still to be checked, no code rule claimed): "Why these 4
  questions? The app can't read handwriting. Your answers let it: (1) link the tag to the right appliance, (2) start the
  red IMMEDIATE alarm if it is an immediate hazard (the office is told about every red tag), (3) show MAIN GAS OFF to
  everyone who goes to this address when the main gas or the utility shut it off, (4) know if the tag is on the appliance
  or needs a follow-up. Your photo stays the official record."
  History wording (Claude, Dec 2026): when a person deletes a typed description, the history names that person as
  deleting it; if the app then adds "(see tag photo)", that is a second, separate "set automatically" note. The old test
  wording "See photo of the paper tag." never reached real records (the app was never published), so it is not treated
  as the fallback text.
  Claude's choices (Dec 2026): the job's appliance stays pre-selected (one tap to change); the tag-photo rule is unchanged
  (any Tag front / Tag back / Close-up photo); ticks and gas places fill the time "now" and SHOW it next to the item with
  "change"; "Gas utility called" defaults "how" to Phone; gas "Yes" with no place shows a warning that nothing is recorded.
- Red tag quick screen — DONE (Dec 2026, rounds RT1–RT4b, last review "ready to merge", all 30 suites pass). Follow-ups:
  phone storage full drops items that have both a phone copy and an upload link (should keep the link); a dead draft link
  shows a misleading message on the next try and is miscounted in "had to leave"; a file service that answers 404 to a
  HEAD without login would make every draft link look gone; drafts have no age limit (warn after ~80 days, grace 90);
  the duplicate toast compares against the stored label; the photo-link check must be tried inside the real artifact
  before publishing; one test (dead-link toast) failed once in 3 runs — timing in the test, the record was correctly
  not saved. Owner to confirm: the history wording rule, the 90-day grace period, and that no quick-screen test build
  was ever published.
- Access notes (owner, Dec 2026): two fields. "Internal notes" stays office-only. A new "Access notes — the technician
  sees these" field (gate code, dog, parking) shows to technicians only inside the 24 h window, like the address.
- Window end (owner, Dec 2026): a cancelled job keeps the address and Call button for the technician for 2 hours after
  the cancel, then hides. A job never started whose visit time passed keeps them until the end of the day after the
  visit, then hides until the office gives it a new time. An active job (en route / on site / working) is always open.
- Job notes (owner, Dec 2026): the office's job notes describe the WORK (what the customer reported, parts to bring), so
  a technician sees them as soon as the job is theirs, to plan and buy parts. Customer details stay in their own fields
  with the 24 h rule; the job-notes box tells office staff not to type customer details there.
- Removed job notes (owner, Dec 2026): when the office removes a job note (e.g. typed a phone number by mistake), a
  technician sees only "Note removed by the office" — never the removed text. The office keeps the full history (R26:
  nothing is truly deleted).
- Edited job notes (owner, Dec 2026): technicians see only the current text (marked "edited"); old versions in
  "Show history" are office-only, like removed notes.
- Address with no province/postal code (owner, Dec 2026): before the window, when 2 parts could be the city, show the
  street only (never risk a name). Inside the window the full address shows as usual.
- Appliance notes (owner, Dec 2026): the equipment "Internal notes" field becomes "Appliance notes (technicians see
  these)": location in the house, quirks, parts. Always visible to technicians, like job notes. A hint says: no customer
  names, phones or gate codes — those go in Access notes. Office staff must move any gate codes already typed there to
  Access notes by hand.
- Order of the window rules (Claude, from the owner's "active is always open"): closed job → hidden; active job (driving /
  on site / working, also a cancelled job sent back to working) → open; cancelled → 2 h; in review → hidden.
- Privacy P1–P5 follow-ups (reviews Dec 2026, none leak more than before): an ordinal after a route number hides the
  number ("Line 4 2nd floor"); with a province part, a name typed just before it can show ("Elm St, Jane Doe, ON"); a
  province word inside a name stops the city search ("Mohamed Ab"); "Highway7" written as one word; French streets with
  no English suffix keep a trailing name ("Rue Principale Jean Tremblay"); a single part before "Canada" is shown as the
  city even if it is a name; attachment label/note history is shown to everyone (owner to decide like edited notes);
  maxlength 300 on address fields may block saving an old longer address. SERVER RULES (before the real server): removed
  note text and old note versions are still downloaded to the technician's phone — hiding is screen-only today.
  Also server cleanup: tag-photo uploads left with no record (a record write failed and the phone storage was full, so the
  draft dropped the photos) hold the customer's name — the server must find and delete such orphan files. Grace period
  (Claude, Dec 2026): never delete a file younger than 90 days (a draft can wait offline); on resend the app checks the
  saved link still works and uploads the phone copy if it does not.
- Remove customer addresses from notice texts (found in round 2c): 4498, rtIncompleteNotify, 7339–7362 (old lines).
- Photos of a filled tag show the customer's name: they follow the same "who may see" rules as the address.

## Pause / Resume a job (owner idea, Dec 2026) — build after offline round 2 is closed
Owner's answer: "If the current technician pushed Pause, that means he will continue next day. If not, the company can
forward the job to another technician, or he can forward it to another technician if he knows his name, and that will
show in the office so the management will know."
- **Pause** (technician): the job stays assigned to the SAME technician. Asks: why (end of day / parts needed / customer
  asked / other), a short handover note, and the state the site is left in (safe and running / appliance off / red tag /
  left unsafe — uses the existing safety forms, so "left unsafe" still sends its SAFETY notice). Everything already
  saved (readings, leak test, photos, checklist steps) stays on the job, not on the person.
- **Resume** (the assigned technician, next visit): opens the job at the step where it stopped and shows the handover
  note and the "left in this state" line first. The timeline records Pause and Resume with both times (D6).
- **Forward to another technician:** the office (dispatcher/supervisor/owner) can reassign it as today. The technician
  can also forward it to a named colleague in the same company. No approval needed, but it is recorded on the timeline
  and the office gets a notice ("JOB-1002 forwarded by A to B"). The app checks the new technician's licence for the
  job's work first (R32 etc.); if it is not valid, forwarding is refused with the reason.
- **Privacy:** the new technician sees the customer details only once the job is theirs; the old one loses access as
  with a reassign today (initials only etc., P2–P8).
- **Where the progress comes from (owner, Dec 2026):** the job's progress is kept in the company's database (the same
  records the office computer sees), not only on the old technician's phone. The new technician's app loads it from
  there when the job becomes theirs. Nothing is copied phone-to-phone.
- **Unsent work on the old phone:** before Pause or Forward finishes, the app checks this phone for work not sent yet
  (no signal, unsent typing). If there is any, it says so and sends it first; if it can't (no signal), Pause still works
  (never block) but the job shows "some work is still on <name>'s phone, not sent yet" to the office and to the next
  technician, until it arrives.
- **Solo:** just Pause / Resume (no forwarding).
- **Office view:** a "Paused" list with the reason, the days paused and who has it.
- Build choices (Claude, Dec 2026):
  - A paused job's customer details (address, Call) stay open for the assigned technician until the end of the day after
    the pause (same as a missed visit). If the office gives it a new visit time, the normal 24 h window applies.
    After a Forward, the old technician loses access at once; the new one gets the normal window (active job = open).
  - The office is warned when a job has been paused for more than 3 days (one notice, shown in the Paused list).
  - Forward list: only colleagues in the same company whose licence fits the job (others shown greyed with the reason).
  - A forwarded job keeps its visit time; the new technician must accept nothing — it simply becomes theirs, and both
    the new technician and the office get a notice.
  - Time on site per visit (billing): NOT in this step; the Pause/Resume times are recorded so it can be added later.
- Owner decisions after build review (Dec 2026):
  - Forwarded while paused: the new technician's address window is counted from the hand-over (end of the next day),
    like any paused job. (Replaces "active job = open" above.)
  - Lost/broken phone with unsent work: owner, supervisor or dispatcher can "Mark as lost" with a typed reason; the
    timeline records who and when.
  - G3 is a helper only and decides nothing (owner's company rule): no site-state choice, red tag, left unsafe,
    Pause, Resume or Forward by a G3. A G2 or higher (the job's supervisor or the office) does these. A G3 can still
    report a hazard. Whether this matches TSSA scope is NOT checked — it is a company rule, stricter is allowed.
  - Every Pause sends a short notice to the office (job ref, who, reason — no customer details, no typed note);
    tapping it opens the job so the office can set the next visit at the same address.
- Claude's choices after review (owner said "you decide"):
  - Pause/Resume/Forward need signal (no outbox yet); buttons are disabled offline and typing is kept as a draft.
  - Forward is refused for any licence mismatch, including company "warning only" settings.
  - Only a paused job can be forwarded (Pause first = hand-over note is always written).
  - Owner and supervisor can Resume or clear a pause (e.g. technician left the company).
  - Notes and photos are allowed while paused; status steps wait for Resume.
  - A technician whose licence no longer fits can still Pause (reason + note only); the site-state choice needs G2+.
- Claude's choices after fix round PZ2 (following the owner's "G3 decides nothing"):
  - The G3 rule applies to gas-rule jobs only (G3 is a gas licence; other trades use their own licence rules).
  - A technician with no valid gas licence for the job is treated like a G3: cannot Pause/Resume/Forward or pick a
    site state; the supervisor or office does it. (Replaces "can still Pause with reason + note" above.)
  - The cancel form's "Left unsafe" choice also needs G2 or higher.
  - Forward is also refused when: the colleague's trade licence does not fit, a credential has expired, or the named
    supervisor's licence is below the job's need. R9 (over 400,000 BTU/h needs G1) stays a warning while "Not checked".
- Claude's choices after review PZ2:
  - Forward to a G3 is refused unless the G3 has a valid named supervisor, whatever the company G3 setting.
  - The "Mark as lost" reason is visible to office roles only (like removed/edited notes).
  - G3 hint wording: "a G2 or higher (your supervisor, or a licensed office person) must decide this".
  - The pause notice goes to the owner plus the dispatchers/supervisors of the job's team, not every office person.
- Claude's choices after fix round PZ3:
  - A G2 on a "needs G1" job is not "no valid licence": they may Pause (Forward still refuses a too-low licence).
  - Non-gas jobs: a technician whose trade licence does not fit can still Pause with reason + note (no one acts for them).
  - Solo without R27 cannot Pause a gas job (they should not be on gas jobs at all).
  - Resume of a gas-rule job needs G2 or higher (an unlicensed owner/supervisor cannot Resume a G3's job). TO BUILD.
  - The 3-day notice and the Forward office notice are team-scoped like the pause notice; the job's named supervisor
    always sees all three. TO BUILD.
  - Cancel form: an older "Left unsafe" record is fully read-only for someone below G2.
  - Lost reason and team scope are hidden on screen only until the real server; add to the server-rules list.
- Claude's choices after review PZ3:
  - "Team" for the pause, 3-day and Forward notices = every team the technician belongs to (same as the Paused
    list). After a Forward, both the old and the new team's office get the notice.
  - A named supervisor acting for their G3 may Forward to colleagues in any team of that G3 (Off-team skipped there).
  - Forward is blocked only by expired credentials that matter for the job (gas certificate on gas jobs, the trade
    licence on trade jobs). Other expired cards (e.g. first aid) stay warnings. A person with several trades counts
    as fitting if any of their trades fits (if the data has more than one trade).
  - The accountant does not see the "Mark as lost" reason (office = owner, supervisor, dispatcher).
  - Cancel lock on an old "Left unsafe" record applies to every job; "Change cancel details" is not offered then.
- Claude's choices after review PZ4:
  - Until credentials have a type (R39 round): on a gas job, an expired credential of unknown type BLOCKS a Forward
    (safe side). Names that clearly are not gas (e.g. "driver") are ignored.
  - After "result unknown", the record shows the time of the try that actually worked (an operation id links the
    retries; the time is always fresh).
  - Canceling a paused gas job may clear the pause without G2 (Cancel has its own rules; "Left unsafe" needs G2+).
  - Question for the owner later (CODE-RULES): does a TSSA gas certificate have an expiry date the app must check?
- **DONE (Dec 2026)** — built PZ1, fixed PZ2–PZ5, final review "ready to close" (commit e3d673a; tests pz1–pz5 +
  full suite pass). Follow-ups (do in the R39 round, small):
  - S1: Resume must refuse if the job was paused again since the screen loaded (Claude's choice: refuse, safe side).
  - S2: Forward timeline line gets eventAt. S3: "paused" line after a refusal shows the status at pause + own toast.
  - S4: reset per-attempt values in the transaction; a "resumed" line can be lost if lastPause is overwritten (rare).
  - S5: supervisor copy of the 3-day notice for older (nv 3) pauses.
  - Known, accepted: Forward re-tap after an onward forward; Pause refusal repeats until the form is reopened;
    no pzTick retry for a missing "paused"/"forwarded" line once the form was closed.
  - Temporary credKind guess (unknown expired credential blocks Forward on gas jobs) is replaced by the credential
    type field in the R39 round.
- Open points for later: Time on site per visit (for billing)?

## Jobs and Projects (owner idea, Dec 2026) — build after R39, BEFORE Payments step 1
- Owner: a **Job** = one address. A **Project** = a group of jobs at many addresses/units, e.g. a condo with 20
  townhouses or a building with 15 apartments. Goal: better order and grouping.
- Owner decisions:
  - Customer: the project has ONE paying customer (condo corporation / property manager). Each job in it is one unit
    with its own address and an optional resident contact for that unit.
  - Billing: the office chooses per project: one invoice for the whole project (default) or one invoice per job.
    It must stay editable later (can be changed while nothing is invoiced yet; a later change is a Payments question).
  - Order: Pause fix rounds → R39 TSSA number → Projects → Team messages → Payments step 1.
- Claude's build choices:
  - A project has: name, paying customer, site address (optional), status (open / closed), billing choice, notes.
  - "New job" asks "Job or part of a project?". Jobs inside a project keep every job rule (licences, red tags,
    pause, privacy windows); the project never weakens a safety rule.
  - Adding many units at once: a quick "add units" list (Unit 1..20 or typed list) creates one job per unit.
  - Office sees a Projects list with progress (done / open / red tags / paused per project).
  - Technicians see only the project name and their own unit's job details, under the same privacy windows as
    today; never the full unit list with residents.
  - A red tag or "left unsafe" on any unit shows on the project card for the office.
  - A project can close only when every job in it is closed or canceled.
  - Not in this step: project budgets/quotes, Gantt/time planning.
- Owner decisions on the plan (Dec 2026, see reports/PROJECTS-PLAN.md):
  - Q3: no delete. A project can be made "inactive" (hidden under an "Inactive" filter, no new jobs/units). Its open
    jobs keep working with every safety rule. Making inactive and reactivating need a reason and are logged.
  - Q4: reopen a closed project: owner or dispatcher, with a reason; when the dispatcher reopens, a clear mark shows
    for the owner (on the project and in the owner's notices).
  - Q5: add units = start time + spacing. Several technicians allowed: units split in consecutive blocks (A gets
    1-10, B gets 11-20, all from the same start time); a preview table lets the office edit any row before saving;
    every unit passes its technician's checks (licence, TSSA, supervision, overlap) or nothing is saved.
    Owner OK, with "maximum freedom, but logical and easy": distribution = consecutive blocks (default),
    alternating, or manual per unit; each technician can have own start time and length; extra options shown only
    when needed. Safety checks per unit never change.
  - Q8: billing choice changed by owner or accountant; other office roles only see it.
  - Q11 APPROVED by the owner (Dec 2026: "I follow your preferences") (after research of other apps — all let the admin choose): owner setting "Team Leaders on shared projects
    see": (a) own teams only + "N units outside your teams" (DEFAULT); (b) own teams in full + other units' number,
    status and team name, no resident data; (c) everything incl. residents — HIDDEN until lawyer answers B14.
    Technicians always see their own unit only (not a setting).
  - Q1, Q2, Q6, Q7, Q9, Q10, Q12–Q18: owner approved Claude's recommendations (Dec 2026), as written in
    reports/PROJECTS-PLAN.md. Q1 now: owner, manager (when built), dispatcher, Team Leader; Solo for own projects.
- Project with NO team (owner decision, Dec 2026: "I follow your idea"): it follows the existing company rule
  "Who sees unassigned jobs" (same as jobs with no technician). Owner, accountant and the creator always see it.
- Seeing is not editing (owner decision, Dec 2026: "follow your recommendation"): a project with NO team is READ ONLY
  for the dispatchers / Team Leaders who see it through the "Who sees unassigned jobs" rule. Edit (name, paying
  customer, site, team, notes, add job) only: the owner, the person who created it, and a dispatcher / Team Leader who
  manages EVERY team of the company. A Team Leader who wants the project asks the owner or the creator.
  Manager (owner reminder, Dec 2026): when the Manager role is built (real login), the Manager has the same project
  powers as the owner here (edit any project, set "No team"), unless the owner switches that power off.
- Taking a project out of its team (owner decision, Dec 2026: "do what you see is right"): only the owner, the Manager
  (when built) and a dispatcher / Team Leader who manages EVERY team in use may set a team project to "No team".
  A Team Leader may move a project only between teams they manage themselves; "No team" is not offered to them.
- Accountant and project notes (owner decision, Dec 2026: "go with your recommendation"): the accountant SEES the
  project notes (read only). Notes are about the deal, price and payment. Technicians still never see them.
- P4 decisions (owner, Dec 2026, all "recommended" options chosen one by one):
  - D1 Moving a single job INTO a project whose paying customer is different: the job's customer switches to the
    paying customer, after a confirm screen showing old and new customer; logged.
  - D2 Moving a job OUT of a project: the unit label and resident name/phone are cleared, logged without the values.
    The customer stays as it is.
  - D3 Inactive / reactivate: the people who may edit the project (projEditScope); a reason is required and logged.
    Only an OPEN project can be made inactive.
  - D4 Solo may reopen their own projects (reason required). D5 Solo may change billing on their own projects.
  - D6 A project with no jobs may be closed.
  - D7 Dispatcher reopen: the owner's mark stays until the owner taps "Seen" (logged); a permanent audit line stays.
    The notice says "a project was reopened" with a link, no project name. The Manager sees it too when built.
  - D8 A job whose office cancel waits for the technician's confirmation cannot be moved.
  - D9 Open jobs may be moved OUT of an inactive project. Moving INTO a closed or inactive project is blocked.
  - D10 Closing a project while an appliance in it still has an open red tag: allowed, with a clear warning
    ("N open red tags"). The red tag stays open on the appliance. (No new safety rule is invented.)
  - W5 When a move switches the job's customer, the appliance and its red tags are NOT changed (they are safety
    records; the appliance may belong to the resident). The confirm screen says so, and an office-only line is added
    to the job's history: "Customer changed from A to B because of a move".
  - W6 An inactive project whose jobs are all closed may be closed directly (it becomes "closed").
  - Moving a job: office roles who may edit the source project and the target project and the job, only while the
    job is not closed. No notice to the technician. Note: moving a job into another team's project makes that project
    visible to the job's team office (existing rule Q11).
  - No reason is asked for a close or a billing change; both are logged (old → new). Notes on a closed project stay
    read-only; reopen first.
  - After the P4 review (owner, Dec 2026, recommended options):
    - A move that would switch the job's customer is refused while the job or its appliance has an open red tag, or
      while the job waits for review, with the same message as the job edit form. Moves that keep the customer stay
      allowed.
    - A move between two projects with different paying customers KEEPS the unit label and resident name/phone (no
      deletion until the lawyer answers B15); the confirm screen says they move with the job.
    - Solo may move their own jobs between their own projects. Solo-made projects are never offered as a move target
      for company jobs, not even to the owner ("a Solo project stays that Solo's own").
- Solo projects (owner, Dec 2026): a Solo is a separate business (see "Privacy between businesses"), so in the real
  app a company owner never sees a Solo's projects. In the preview (one demo company) only the Solo may add jobs, add
  units or move jobs into a Solo-made project.
- After the joint P3+P4 review (owner, Dec 2026, both recommended):
  - An unfinished units batch on a closed/inactive project: the project page shows "Unfinished units save" (only on
    the phone that holds the batch). It adds no new units; it only checks units already sent and saves the missing
    audit line and notices ("Finish").
  - During a batch the app reads the project again every 10 units. If that read fails, the batch stops ("no more
    units were created, press Try again"); units already saved stay.
  - The "only the Solo adds to / moves into a Solo-made project" rule applies only to projects with NO team (the real
    Solo projects). Team projects stay open to the owner and office even if the creator record is missing.
    Owner note: a Solo may add people to their work when needed (see "Solo grows into a small company").
  - If a batch stops because the user lost rights on the project mid-save, the user only sees a message and
    "Forget it". No new units are written; units already saved stay and the office sees them. The follow-ups of
    the units already saved (timeline line, technician notice, audit line) ARE still saved (owner, Dec 2026).
- P5 decisions (owner, Dec 2026, recommended): technician view of project jobs.
  - OQ1: the resident's initials show to the technician only inside the window (24 h before the visit until the job
    is done), like the unit label. Never before.
  - OQ2: the job page title for a technician stays the paying customer's initials; a "Project: name" chip explains.
  - OQ3 (owner chose this, not Claude's recommendation): the project NAME also shows in the technician's lists
    (Today, My jobs, calendar, search). Lists never show the unit label or any resident data.
  - OQ4 (owner chose this): the "Up next" card shows "Call resident" for project jobs, inside the window only.
    The paying customer's (manager's) phone stays hidden from technicians on project jobs everywhere.
  - OQ5: the accountant sees NO resident data (name or phone); billing goes to the paying customer.
  - OQ6: SERVER RULE — the server sends a technician only {id, name} of projects that hold his own jobs, never the
    full project record. If the name is not loaded the app shows "Part of a project".
  - OQ7: the paying customer's access notes stay visible to technicians on project jobs (same window as today).
  - OQ8: a G3 helper / named supervisor on the job gets the same resident view as the technician (same window).
  - OQ9: the office job page shows the resident block in full (unit, full name, phone) and a chip that opens the
    project page when the user may see that project.
  - After the P5 review (owner): when the office types the unit inside the site address, the technician's lists show
    that full address inside the window (same person, same time as the job page). Accepted; never before the window.
  - The accountant sees the unit label (needed for the bill), never the resident's name or phone.
- P6 decisions (owner, Dec 2026, all recommended): the project name also shows on the technician's "Up next" card
  and in the OFFICE lists (Jobs, unassigned list, Archive, calendar boxes) as "· project name", never unit or resident
  data in lists. Example data: a Solo example project with no jobs; no paused / left-unsafe example job.
  After the P6 review (owner, Dec 2026, recommended): in the search palette, when the search box is not empty, the
  "Projects" group shows BEFORE job rows, so typing a project name and pressing Enter opens the project page.
- Solo grows into a small company (owner request, Dec 2026) — build with the real login + roles (Architecture part 2):
  sometimes a Solo hires another technician. The Solo must be able to add that technician to the app. Plan: the Solo's
  workspace becomes a small company and the Solo becomes its Owner; all projects, jobs, customers and records stay.
  Details (subscription, which Solo-only limits change, e.g. Pause/forwarding) to ask the owner when it is built.
- P3 decisions (owner, Dec 2026): overlap between two units of the same batch always blocks the save, even when the
  company rule is "warning". After a failed save, only the units that were sent (tried) stay locked; units never sent
  stay editable and are re-checked on "Try again".
- Job numbers (owner decision, Dec 2026, recommended): the JOB number is automatic. The "Reference #" field is
  read-only ("Given automatically when saved"). On save, the proposed number is kept only if it is still above every
  number on the server; otherwise the app takes the next free number and tells the user. This stops two jobs sharing a number when a unit batch is being saved on another device.
  SERVER RULE (before the real server): the app can only narrow the race; two devices saving at the same moment can
  still pick the same JOB number. The server must give out JOB numbers from one counter (transaction) or refuse a
  duplicate number.
  SERVER RULE (from the joint P3+P4 review): creating a job with a fixed id must be create-only (refuse if the
  document already exists), so a late retry can never overwrite a job that was changed (moved, started) meanwhile.
- SERVER RULES (before the real server, from the P1 review): today every device downloads every project, notes
  included; hiding from technicians is on screen only (same as customers today). The server must send technicians
  no project records, send project notes to office roles and the accountant only, and limit Team Leaders/dispatchers to their scope.
  P4 (built Dec 2026) adds: the server must refuse a new job / a moved job in a closed or inactive project and a close while
  a job of the project is not closed (the app checks both on fresh data, but two devices at the same moment can still
  cross); keep job timeline lines marked office:true away from technicians and the accountant; only the owner may set
  reopenSeenAt; only the owner, the accountant and Solo (own) may change billing. Billing must lock once Payments step 1
  marks something invoiced.

## General manager role (owner idea, Dec 2026) — build with the real login + roles (Architecture part 2)
- Owner: add a "Manager" role under the owner, for an owner who does not want to be busy with the app or the daily
  work. Almost the same powers as the owner; the owner gives or hides the powers he wants. If the manager runs the
  work, the owner is a watcher. The owner can give instructions to the manager, who carries them out, so the two
  never give conflicting orders.
- Role ladder (owner, Dec 2026): Owner (sees all) → Manager (general manager, under the owner) → Supervisors (they
  run the teams/projects; called "supervisor", not "manager", to keep the two apart) → Technicians. Dispatcher and
  accountant stay as office roles beside them. The app's existing "supervisor" role is already team-scoped (A-3),
  which matches this ladder; the new piece is only the Manager role.
- Name (owner, Dec 2026): the team role is shown as "Team Leader" (screen label only; internal key stays
  "supervisor", powers unchanged). "Supervisor" is kept ONLY for the G2/G1 person supervising a G3 on a job, so the
  two are never confused. DONE (round TL1, Dec 2026): screen labels renamed, tests updated.
- Claude's suggestions — owner APPROVED (Dec 2026: "yes, agree to the three improvements": owner never locked out +
  owner-only items, watcher mode, instructions as tasks with who-did-what):
  - Owner settings page: a list of manager powers with on/off switches (e.g. billing, team settings, reopen
    projects, approve red tags...). Default: everything on except owner-only items.
  - Owner-only, never given away: removing/adding the manager, company ownership/billing of the app subscription,
    deleting the company, reading the full audit log. The owner can ALWAYS take control back (safety: an owner must
    never be locked out of his own company).
  - "Watcher" mode for the owner: sees everything, gets a short daily/weekly summary, does not get daily work
    notices; can switch back to active at any time.
  - Owner instructions to the manager: use the planned Team messages / tasks (an instruction = a task with a due
    date and "done" status), not a separate system.
  - Every action shows who did it (owner or manager), so there is no confusion.
- Owner answers (Dec 16 2026, server step S8b): (a) build the Manager role and its switch list in the app first, then
  the server rules; until then the server refuses a "manager" role. (b) With a second owner: ownership, billing,
  deleting the company and adding/removing the manager are for the MAIN owner only; any active owner may read the audit
  log. (c) "Reading the full audit log" = the Audit log screen; the access log is a manager power the owner can switch
  off.

## Punch in / punch out + timesheets (owner, Dec 2026) — build right AFTER the real server (Firebase) and BEFORE the pilot (owner approved)
- Today: only per-job times (en route, arrived, done). No work-day start/end, breaks or payroll hours.
- Owner: stop cheating/theft of hours. The person ABOVE approves and adjusts: Team Leader checks technicians,
  Manager checks Team Leaders, Owner checks the Manager. The approver decides whether paid time starts at the
  punched time or at the punched time + an adjustment (e.g. +30 min travel to the site).
- Claude's design suggestions (not approved yet):
  - Company rules set by the owner (e.g. "travel allowance +30 min"), applied automatically; the approver can change
    one day with a reason. The original punch time always stays visible; every change is logged (who, when, why).
  - Nobody approves their own hours. The worker sees the approved hours and every change to them.
  - Anti-cheating: phone location only at the moment of punch (lawyer D4), punch times compared with job times
    (arrived / done) and big gaps flagged to the approver, punch needs the phone's own clock + server time.
  - Hours are payroll records: stored on the server (needs Architecture part 2).
- Lawyer: D4 (records, location, corrections, travel time pay).

## Screenshots and confidentiality (owner, Dec 2026)
- Facts: a web page cannot detect or block screenshots. Nobody can stop a photo taken with a second phone.
  Native app (Capacitor, step "App Store / Google Play"): Android can block screenshots (FLAG_SECURE) and detect
  them on Android 14+; iPhone cannot block, but can detect after the screenshot is taken.
- Owner decided (Claude's recommendation (a)): when the native app detects a screenshot of customer/resident data,
  it is LOGGED (owner + manager see the log) and the worker sees "Screenshot recorded". No instant alert to others.
  Build with the native app step. Lawyer: D5.
- Screenshot folder (owner, Dec 2026, Claude's recommendation): each detected screenshot adds an entry to a private
  "Screenshots" folder: who, when, which screen, which job / customer / project. The screenshot IMAGE itself is NEVER
  copied (the app cannot get it without reading the worker's photo library, and a copy would spread the data).
  The owner sees the folder always. The manager sees it by default; the owner has a setting to show or hide it from
  the manager (default: shown; the change is logged). Build with the native app step (web pages cannot detect screenshots).
- Build soon (small round after Projects, Claude's recommendation, owner "follow your recommendation"):
  - Watermark: the viewer's name + date, faint, on screens that show customer/resident data.
  - Access log: who opened which customer's full details, and when (office can read it).
  - Decisions (owner, Dec 2026, all Claude's recommendations):
    - Watermark: everyone except Solo (Solo is the business itself). Text: the viewer's full name + date. On every
      screen except a short list with no customer data (Settings, Users, Knowledge, Feedback, Launch, Van, Expenses),
      and always on when a form or the search box is open. Printed too. Never blocks taps or screen readers.
    - Access log events: opening a customer page; opening a job page with full details (office always; technician only
      inside the visit window); every CSV export. Lists, calendar, Dispatch, search and Up next are NOT logged (the
      watermark covers them). Once per person per customer/job per day (exports: every time). Offline opens are queued
      and sent later. The owner's own opens are logged too. Solo: no log.
    - Records hold ids only (no customer name, address or phone). Separate "Access log" screen in the owner menu.
    - Who reads it: the owner always; the manager by default, and the owner can hide it from the manager (same as the
      Screenshots folder). There is no Manager role yet, so for now only the owner reads it; the manager part is built
      with the real login and roles.
    - Workers are told once ("Opening customer details is recorded: who and when") plus a line in Help.
      Workers seeing their own log lines: later, with the real login.
    - After the review (owner, Dec 2026): the one-time notice shows for 9 seconds, with a close button to close it
      sooner. A log line the server refuses for good is dropped after 5 tries, and a small "line refused and dropped"
      record (ids only) is written so the owner knows something was lost; the other lines keep being sent.
      The Expenses CSV export is logged too (every CSV export).
      A line refused with no known reason is treated the same (tried every 30 s, dropped after 5 tries with the record).
      The small 'line dropped' record itself is never dropped; it keeps being sent every 30 s until it arrives (owner).
      When more than 50 'line dropped' notes wait, the oldest is replaced by a count that is sent with the next note, and
      everyone sees a warning on the device where it happened (owner).
      Several windows/tabs on one device (Claude, after review rounds 7-10): a tab removes a waiting line only when
      another tab wrote it in the explicit "removed" list (sr_accq_gone), saved together with that tab's queue. After
      any race the worst result is a line sent twice (the server check handles it); a stored line is never lost, also
      when the phone's storage is full.
      Later (small, from the round-10 review): (1) when storage is full, the list of removed ids rides in every save and
      can delay saving again — try once without it; (2) add a test where one save removes 2-3 records (count must
      stay right in both tabs); (3) the "lost notes" count can be 1 too high if a save fails (over-count only);
      (4) "Server responded with 503" counts as a refusal (known); (5) the count across two tabs is best effort.
    - SERVER RULE (before the real server; text approved by the owner, Dec 2026): access-log records are create-only, written with the server time, never
      changed or deleted by anyone in the app; reads by owner (and manager if shown). One exception, needed so a phone
      can check whether an earlier try already arrived: a non-owner may read ONE record by its id only if their own user
      id is exactly the WRITER place of the id (every log line id has the writer's id in a fixed place, e.g.
      ax_<day>_<writer id>_<kind>_<target>; "the id contains it" is not enough) and the record does not exist yet or is
      their own (resource == null || resource.data.byId == request.auth.uid). The server reads the id by this fixed
      format. The writer place must be the sign-in user id (auth.uid, which has no "_"); today's user ids (u_owner in the
      example data, user_xxxxxxxx made by the live app (first-start setup and every person added on the Team screen))
      contain "_" and must be replaced at real login, and live records that hold them (byId, technicianId, ...) must be moved too. For export ids (ax_exp_<writer id>_<random>) the
      server also checks that <random> is exactly 8 letters or digits ([a-z0-9]{8}). 'Line dropped' records may carry
      lostNotes, a whole number of 1 or more (the server rule must allow this field). Everything else
      (lists, other people's lines) is for the owner (and the manager, when that role exists and the owner shows it), so
      nobody can test whether someone else opened a page. Logging from the phone is a
      deterrent, not proof: real logging needs the server to hand out customer details and write the log line itself.
- Confidentiality pledge (owner): at first sign-up each worker must accept a pledge: never take or share job
  information, customer/resident information, company information, and no screenshots of them. The acceptance is
  stored (who, when, which version of the text); a new version must be accepted again. Build with the real login
  (Architecture part 2). The pledge TEXT must be written/approved by the lawyer (D6) — Claude drafts, lawyer fixes.

## One person, several roles (owner idea, Dec 2026) — build with the real login (Architecture part 2)
- Owner: in small companies one person may do two jobs (e.g. dispatcher + accountant) to save salary costs.
- Decided (owner: "I'll follow your preference"): one account per person. Only the owner gives an extra role
  (logged). The person SWITCHES between roles, one active at a time, never all powers together (stops one person
  creating a job and approving its invoice unseen). Each role has its own colour at the top of the screen.
  Every action is recorded with the role it was done in.
- Until then (no real login yet) nothing changes; a person who needs two roles could use a separate account per role.

## Team messages (owner request, Dec 2026) — build after Projects, BEFORE Payments step 1
- Owner: "I am not able to see messages ability between the team, like owner or dispatcher or technician, office."
  Today the app has only automatic notices, job notes and help requests.
- FIRST STEP when this feature's turn comes (owner, Dec 2026): a careful, deep research (deep-research, many sources)
  on the best and newest messaging features in field-service apps (ServiceTitan, Jobber, Housecall Pro, ServiceM8,
  etc.) AND top team-chat apps (Slack, Teams, WhatsApp Business), plus user complaints/reviews. Goal: be among the
  best and most modern apps in the world. Output: a ranked feature list (must / should / later) with cost and
  privacy notes; legal/privacy questions go to LAWYER-QUESTIONS.md. Owner picks before any build.
- Owner chose (Claude's recommendations):
  - Job chat: a chat inside each job (and later each project) for the people on the job + the office in scope.
    It stays with the job record.
  - Direct messages person to person, for things not about one job.
  - Never delete. A sender can fix a message; the app shows "edited" and keeps the old text for the owner.
  - Order: TSSA rounds → Projects → Team messages → Payments step 1 → Inventory step 1.
- Rules to keep (Claude, from earlier owner rules):
  - A message is never a safety record: it cannot replace a red tag, hazard report, cancel or sign-off. The chat
    reminds people when it sees words like "unsafe" / "red tag" / "gas leak" and offers the right button.
  - Owner: "messaging should be always possible. Between any persons." Any active person in the same company can
    send a direct message to any other active person, any role, any direction (technician ↔ technician too).
    Messaging is never blocked by licence, TSSA number, job status, pause, cancel or anything else.
    Not across companies (privacy between businesses). Not with customers (owner to say if he wants that later).
  - Job chat: open to the people on that job and the office in scope (a technician does not see other jobs' chats).
  - Customer details: the office keeps customer names; the app warns (never blocks) when a customer phone or address
    is typed into a direct message.
  - Works offline: messages wait on the phone and send when the signal is back (same rules as other unsent work).
- Open for the lawyer: D3 in legal/LAWYER-QUESTIONS.md (owner reading messages, how long to keep them).
- Visibility (owner, after research Dec 2026 — research notes in the session scratchpad, sources mostly search
  summaries, not verified page by page):
  - Private chats (2 people or a group): only the members read them day to day. The owner can open one only through a
    "records request": a written reason, logged, and the members are told. Everyone is told this rule in the app.
  - Job chats: the people on the job + the office in scope (as above).
  - Starting and adding people (owner idea, Dec 2026, replaces the earlier "request to join, all accept" rule):
    - Anyone starts a chat with one person (e.g. owner → dispatcher). Nobody else can enter it.
    - Only the creator of the chat adds more people. (Claude: if the creator leaves, the member who has been in the
      chat longest takes over this right.) No join requests, no list of groups to find.
    - When someone is added, he sees "2 people are in this conversation, you are the third" with the member list, and
      presses X to start. Every existing member sees "Steve joined the chat" and must press X before sending again.
      Same blocking notice when someone leaves or is removed ("Steve left the chat").
  - Contacts panel (owner idea): a contacts list on the side (on phones, a Contacts tab), and a member list in each
    chat, with a colored status dot: green = available, yellow = away (no activity for a while), red = busy / do not
    disturb (set by the person), grey = off shift or offline. Claude: keep 4 colors only, each with a word next to it
    (not color alone, for color-blind users); "off shift" follows the company's working hours (quiet hours above).
  - NOT adopted (Claude disagreed, owner said "do it only if you agree"): the receiver must ACCEPT a new conversation
    before it starts. Reason: inside one company it can hide or delay an urgent message ("gas smell at the Smith job")
    and it breaks the owner's rule "messaging should be always possible". Instead the first message arrives at once;
    a person can mute a chat (no sound) but cannot block a co-worker. Owner can overrule.
  - Owner chose (Claude's recommendations):
    - A new member sees only messages from the moment he joined (job chats: people on the job see the whole chat).
    - After hours: messages always arrive, but with no sound for someone off shift; the sender sees "X is off shift"
      and can tap "Urgent" to alert anyway (logged). Each company sets its working hours.
    - Danger words in a private chat: the app asks the sender ("This sounds like a safety problem") with buttons
      "Send hazard report" / "Share this message with the office". Nothing is shared without the sender's tap.
  - Still to decide when building: photos in messages, "seen" marks, announcement channel, how long messages are kept
    (lawyer D3). Status dots show when a worker is active: listed for the lawyer (D3).
  - Best-chat research (Dec 2026, search summaries only, many claims vendor marketing; report in session scratchpad
    chat_best_features.md). Claude's proposal — OWNER TO APPROVE:
    - First version: send-status ticks with a "waiting" clock (offline queue visible); voice notes with a big
      hold-to-talk button; photo/video with simple drawing (arrow, circle); Urgent message that repeats the alert until
      read (only owner/supervisor/dispatcher may send it, every use logged); "Acknowledge required" messages ("I read
      and understood" + who has not); reply/quote and @mention; pin in job chats (address notes, gate code, shut-off);
      search.
    - Next version: voice-note transcription + translation (always show the original, "machine translated" mark;
      Arabic support to check; lawyer first); push-to-talk channel; scheduled and silent send; SOS / lone-worker alert
      with location (lawyer and owner rules first).
    - Avoid: disappearing messages and unsend; end-to-end encryption (would block the records request; use normal
      encryption in transit and at rest instead); forwarding/sharing to outside apps (forward inside the app only,
      labelled "Forwarded"); a thumbs-up reaction counting as an acknowledgement.

## TSSA number required for gas technicians (owner, Dec 2026) — build after the Pause fix rounds
- Owner: "Gas technicians cannot work without TSSA number." See CODE-RULES R39.
- Today: the number is "optional" at first setup (owner) and in the team member form; Solo and others the same.
- Build: required when the gas licence is G3/G2/G1 (first setup, add/edit member, Solo). No gas licence = optional.
- Existing gas technicians without a number (owner choice): can log in, see a banner "Add your TSSA number", cannot be
  assigned gas jobs (office assign, calendar, Forward) and cannot do gas safety records (red tag, hazard, removal,
  approval) until it is added. No format check (format not known — do not invent one).
- Also in this round (Claude, after Pause review PZ4): give each credential a type (Gas certificate / Trade licence /
  Other). The Forward check uses the type instead of guessing from the name ("credIsGas"). Old credentials: guess
  once, then the owner can correct it in the team member form.
- Built R39 round (Dec 2026). Claude's choices after the build (owner said "cannot work without TSSA number"):
  - A gas technician without a number cannot do ANY field work on a gas-rule job (readings, status steps, leak test,
    Pause/Resume), not only assignment and safety records.
  - Exception (safety first): a hazard report is never blocked — anyone may warn about danger. The report shows
    "no TSSA number on file" for the office.
  - Supervisor validity (supCandidates, supValid, G3 sign-off "signed by") also needs a number.
  - Untyped credential with no safe guess stays untyped and keeps blocking Forward on gas jobs; an expired
    "trade" credential blocks Forward on electrical/plumbing jobs.
- Claude's choices after review R39:
  - Member form: the number is required for a new gas person, when the gas licence or the number is changed, or when
    a person is re-activated. Other edits of an existing person without a number save (banner + red pill stay).
  - A guessed credential type is stored only after the owner has seen it (step 3) and saved. New credentials need a type.
  - Approving a gas-rule job needs G2 or higher AND a TSSA number for everyone, also office roles (follows the owner's
    "anything is G2 and above"; an unlicensed office person can no longer approve gas work). Confirmed by the owner.
  - Solo eligibility for gas work includes the TSSA number.
  - The office "missing number" banner: the owner sees everyone; supervisors/dispatchers only their teams. On phones
    a short line ("TSSA number missing: N people").
- Fix round R39b done (commit 4d9b903). Claude's choices after review R39b:
  - A G2/G1 without a number may send a hazard report on ANY job in their scope (same as a red tag), not only
    gas-rule jobs. (Owner later: a G3 too, see below.)
  - Credential list on save: a credential changed or removed on another device is never written back; the owner is
    told to re-check it. Identical name+number credentials are matched one by one.
  - Old sign-offs whose signer has no number still count (flagged for the office), but only while the row is
    unchanged. A changed row is a new sign-off and needs a signer with a number.
  - The office sees a warning on open gas jobs assigned to a technician without a number ("reassign").
- Owner answers after review R39b (Dec 2026):
  - "The office is management, it needs no licence. A technician needs G3 minimum. Approving the work needs G2
    minimum." Then: only a G2/G1 (with a TSSA number) approves a gas-rule job; office without a licence cannot.
  - Send back of a gas-rule job: "Minimum of G3, office people can write notes, but cannot take safety decisions
    because they are not licensed." So Send back needs G3+ and a TSSA number; unlicensed office people add notes only.
  - A G3 may send a hazard report on any job in their scope (not only gas-rule jobs). Still no red tag, no decision.
  - "Last safety decision will be minimum of G2. Nobody can close a job without a minimum requirement of G2."
    Applies to gas-rule jobs ("G2 is a gas technician"). Every path that closes a gas-rule job needs G2/G1 + number.
  - Cancel: "If nobody touched anything, Office can close it. Once the job started, nobody can close it without a
    minimum of G2." Started = on-site status or later, or any field record (en route alone is not started).
- Office cancel with two-side confirmation (owner, Dec 2026): "The office should be able to cancel when he chooses
  to cancel. The technician will have a message to accept the cancellation or reject it... there should be a 2 sides
  confirmation." Owner chose (Claude's recommendations):
  - Not started (assigned, nothing recorded): the office cancels, the job is canceled at once, and the technician
    gets a message and taps "OK, received". The office sees whether and when he confirmed (so he does not drive there).
  - Started: the office sends a cancel REQUEST. The technician answers Accept or Reject.
    - Accept: a G2/G1 with a number first records the site state (left safe / unsafe; red tag if unsafe), then the job
      is canceled.
    - Reject: a written reason is required (e.g. "gas leak, I cannot leave"); the job stays open, the office sees the
      reason and may ask again later.
    - A G3 cannot answer alone: the G2/G1 on the job or the supervisor answers.
  - No answer: never auto-cancel. The office sees "Cancel requested — waiting for technician" and a reminder after
    30 minutes to phone him.
  - Unassigned job: the office cancels directly (no technician to confirm).
  - Build: next fix round, after review R39c.
- Fix round R39c done (commit 4a5bdaf). Claude's choices after review R39c (follow the owner's answers above):
  - Who cancels a started gas job assigned to a G3: through the office cancel request; the G2/G1 on the job or the
    supervisor answers (owner answer above). A G3 cannot pick "worked on it partly" on a gas job (new or edit).
  - "Started" (Claude's definition, safety first): the job ever reached On site (an undone On site still counts), or
    any field record, note, help request or photo; a note with unknown author counts. A pause set by the office on
    a job nobody touched does not count.
  - A hazard report alone does NOT switch gas rules on for a job without gas rules (it is a warning; it must not
    block a plumber or electrician on his own job). A G2/G1 red tag still does.
  - An office person without a gas licence cannot change the "state left in" of a gas cancel record.
  - "Any role" in the approve / send back rules means the licence rule applies to office roles too; who may see the
    review queue is unchanged.
  - A dispatcher counts as "in scope" for hazard reports (owner: any job in their scope).
- Fix round R39d done (commit 159cf8f, office cancel built). Owner answers after review R39d (Claude's recommendations):
  - Nobody can answer a cancel request (the requester is the only G2/G1, e.g. the named supervisor asked on a G3's
    job): any OTHER G2/G1 with a number in scope may answer. If there is nobody, the app says so before sending.
    The office may WITHDRAW its own request (withdrawing cancels nothing).
  - Office cancel of an assigned, not-started job: the job is NOT closed at once. It shows "Canceled — waiting for
    the technician's confirmation"; the technician stops at once. It closes only when the technician taps
    "OK, I did not work on it". If he answers "I already worked on it", it becomes a normal cancel request
    (G2/G1 answers, site state). Protects against work recorded offline that has not arrived yet.
  - Accepting a cancel on a STARTED gas job always records the site state (left safe / OFF / unsafe), even if the
    technician says he did not touch the appliance.
- Claude's choices after review R39d:
  - A canceled job never counts as a service visit (last service, maintenance due date, "jobs closed" reports).
  - A started request is not answerable once the job is in review; the office sees "submitted for review instead".
  - Status changes by the technician (On site, readings) are refused on a job that is canceled or closed.
  - Unassigned job that has started (rare): the office must assign it first (gas and non-gas), as built.
- Fix round R39e done (commit c1f4f10). Owner answers after review R39e (Claude's recommendations, Dec 2026):
  - An answerer who was NOT on site (e.g. an office G2/G1) does not sign the first-person statements ("I did not work
    on the appliance", "I left it OFF") in his own name. He records the site state "as reported by the technician
    (by phone)", with the technician's name. Only the person who was on site, or the named supervisor, signs them.
  - After the technician answered "I already worked on it", nobody may choose "did not touch the appliance".
    "Worked on it partly" + site state is required, and the technician's own text shows in the cancel record.
  - The technician never answers a waiting office cancel (left the company, lost phone): a G2/G1 with a number
    may confirm it (after calling the technician or the customer), must write how it was confirmed, and closes it
    under his own name.
- Claude's choices after review R39e:
  - Who may answer a cancel request follows the R39d answer exactly: the technician on the job, or the named
    supervisor. Another office G2/G1 may answer only when nobody else can (the requester is the only G2/G1).
  - When someone else accepts a cancel, the technician gets a notice (fixed id, once).
  - A job waiting for the technician's cancel confirmation is treated as stopped: no customer address window, not
    "active", never "late".
  - (see also "after review R39f" below)
  - Offline (for OFFLINE-PLAN round 3, not built now): a status tap made offline is queued; on send it is checked
    again on the server. A late "On site" turns a waiting office cancel into a cancel request; a late "On site" on a
    canceled, closed job sends a SAFETY notice to the G2/G1s. Before "OK, I did not work on it", the phone's own
    unsent drafts and hazard reports are checked.
- Fix round R39f done (commit d093f74). Owner answers after review R39f (Dec 2026):
  - "Confirm for the technician" (office cancel, technician never answers) appears only after the 30-minute
    no-answer point (Claude's choice, from the owner's words "never answers"). Checked again when saving.
  - The person who sent the cancel may confirm it himself (a small company may have one G2/G1), but another
    G2/G1 in scope is preferred. Owner's extra rule: when the SAME person sent and confirmed, the app makes it
    visible — the written reason shows, quietly (no sound, no push, no alarm), to the owner and the team on the
    job record and in a calm list. Purpose: discourage deliberate abuse between people who do not get along.
  - Non-gas jobs: anyone in the office in scope may "Confirm for the technician" (after 30 minutes, written
    "how" required). No gas licence needed because the job is not gas.
  - Gap closed: if a job was ever assigned to a technician (or had a waiting/withdrawn office cancel), a new
    office cancel still waits for the LAST technician's confirmation (or "Confirm for the technician" after
    30 minutes), even if the job was unassigned in between. A job never assigned to anyone cancels at once.
- Fix round R39g done (commit 896a610). Claude's choices after review R39g (owner can change any of them):
  - The calm "Sent and confirmed by the same person" list is for the office team (owner, dispatcher, supervisor).
    Technicians see the line on their own job record only; a list for technicians would show other people's jobs.
  - The sender waits the same 30 minutes as everyone else; visibility is the guard (owner's choice).
  - "I already worked on it" on an UNASSIGNED job: follows the R39d rule "the office must assign it first".
    Nobody off site may Accept until the job is assigned; the hint names the last technician. The record always
    names the technician who reported (never "the technician" without a name).
  - Last technician's account turned off (left the company): the office box says so, and "Confirm for the
    technician" is available at once (waiting for a turned-off account makes no sense).
  - Known gap (accepted): jobs unassigned before R39g have no record of their last technician and cancel at once.
    The app has no real data yet.
  - For the real server build: the 30-minute wait must use server time, not phone clocks.
- Fix round R39h done (commit 30bb463). Claude's choices after review R39h (owner can change any of them):
  - "Assign it first" now applies to EVERY open cancel request on an unassigned job, with or without
    "I already worked on it" (an open request always means a started job, so the R39d rule already covers it).
    The named G2/G1 supervisor can still answer.
  - Name on the record when nobody said "I already worked on it": the technician assigned now (unchanged).
  - Notices, hints and the office box say "assign it first" when the job has no technician, and say who can
    confirm when the account is turned off (people without the right are not shown a button that does not exist).
  - An early confirm because the account was turned off is marked "(account turned off)" on the record, so a
    reader can see why the 30 minutes did not apply.
  - Open point for the owner (later, not blocking): if the job is reassigned to another G2 after the first
    technician said "I already worked on it", the new G2 answers and signs "I left it OFF" in his own name, though
    he was not the one on site. This may conflict with "only the person who was on site signs".
- Fix rounds R39i (commit 53926ec) and R39j (commit 0b48eb8, wording polish) done. Review of R39j: no critical,
  no warning. **R39 round DONE (Dec 2026).** Left as small wording notes (not bugs, not blocking):
  - The "assign it first" hint says "can't be accepted by someone who was not on site" and then offers the job's
    supervisor, who usually was not on site either (the rule allows the supervisor; only the words are odd).
  - On an unassigned gas job where nobody can answer, the text still says "Reassign the job to a G2/G1".
  - Still open for the owner: the "reassigned G2 signs in own name" point above.

## The app is also a reminder (owner principle, Dec 2026) — DONE (CR1 → CR1e, last review clean, Dec 2026)
- Owner: "this app should work as a reminder also — when closing a job we need to check the leak test or clean the
  place, etc."
- Today (checked in the code): each trade has a closing checklist (gas: safety limits, venting/combustion air,
  CO alarm, "left in safe operating condition"; plumbing: no leaks; electrical: polarity, GFCI/AFCI). The leak test
  is its own step on gas jobs. "Work area left clean" exists ONLY for no-licence trades — gas, plumbing and electrical
  jobs have no clean-up reminder.
- Plan (small, after the calendar fix):
  1. Add "Work area cleaned up" to every trade's closing checklist (a reminder: it can be skipped with a reason; it
     is not a code rule).
  2. Company reminders: the owner can add his own closing items per trade (e.g. "Photos after the work",
     "Explain the work to the customer", "Thermostat set back"), and choose for each one: reminder only, or must be
     ticked to submit. These are company habits, never presented as TSSA/CSA rules.
  3. The closing screen shows what is still open in one list before "Submit for review", so nothing is forgotten.
- Built in CR1 (0e7f49d); review fixes in CR1b. Decisions:
  - Owner (Dec 2026), option (c): on no-licence trades the one item "Work area left clean and safe" is split in two:
    "Work area cleaned up" (the same reminder as every other trade) and "Work area left safe" (keeps today's R34
    behaviour: blocks the technician's submit; an approver can close with a typed reason). CODE-RULES G5 note
    updated; its status stays "Not checked".
  - Claude's choices: canceled jobs get no closing reminders; an owner/supervisor (and Solo at "Finish & close")
    can still close with a "Required" company item open by typing a reason (company habit, not a safety rule);
    anyone allowed to do the field work may tick reminders (G3 on gas jobs too — not safety statements);
    company items are set per trade path (Gas, Electrical, Plumbing, No-licence; refrigeration uses Gas);
    "Reminder only" items can be skipped with no reason, the clean-up item needs a reason; only the owner edits
    company items; editing an item's text or mode makes it a new item (old ticks do not count for it);
    after a send-back, every skipped item (skipped in the submit box or with the row's Skip button) is asked
    again (old reason prefilled; one tap can skip it again, so it is a reminder, not a stop); ticking a skipped
    item keeps the skip in its history; submitted jobs keep a copy of their items so history never changes.
- CR1c–CR1e (Dec 2026): split built (above); a send-back saves a separate `sentBack` mark (the record never says
  "skipped at submit" for a row skip); send-back runs in one safe step and is refused if the job already left review;
  a re-tap after "result unknown" finishes normally (one timeline line, one notice); the same person tapping again
  for the same state sees "Already saved."; a new skip reason saves as a new skip (old one kept in history).
- Safety items that come from the codes stay as they are and keep their "Not checked" status in CODE-RULES until the
  owner approves them. No new code rule is invented here.

## Calendar colours are not clear (owner, Dec 2026) — small fix right after R39d
- Owner: when he opens the calendar for a technician he sees colours (orange, grey, blue...) and does not know what
  they mean. His idea: every 5 seconds the box changes to show the status ("in progress" etc.).
- Claude checked the code: the box colour is the job status, but the status word is never shown and there is no key.
  Worse, two pairs share a colour: "En route" and "In review" are both blue; "Assigned" and "Closed" are both grey.
- Claude's decision (owner idea not adopted as is): no text that changes every 5 seconds. A dispatcher reading 20
  boxes would see them flip while reading, it hides half the information at any moment, and moving content is an
  accessibility problem (WCAG 2.2.2). Instead:
  1. Every status gets its own colour (no two statuses the same).
  2. The status word is shown inside the box with a coloured dot (e.g. "● On site"), next to the job number/time.
  3. A colour key above the calendar: each colour with its word, plus "!" = needs attention, dashed = you supervise,
     faded = closed. Tap the key to hide it.
  4. Tapping a box still opens the full details.
  Owner can still ask for the 5-second change; Claude advises against it.
- Built in CAL1 (11c455b) and CAL1b (review fixes). Decisions:
  - Owner (Dec 2026): a job the office canceled (not closed yet) shows "● Canceled" in red in the calendar.
  - Owner idea (Dec 2026), Claude agreed: on such a job the next-step button (Start driving / Arrived / Start work)
    stays visible but greyed out with red text "Canceled — don't start" and cannot be pressed, so the technician
    at the address understands why he cannot start. Shown only to people who would normally have that button.
    The save-side refusal stays the real guard.
  - Claude's choices: unassigned month lines get their own grey dotted look (were orange like Working); "In review"
    is teal everywhere (badges too); closed boxes faded less (0.70) for readable text; dashed = "supervised job"
    (neutral words); unknown status shows "Unknown status"; month view shows colour only (no room for the word).
  - Claude's choice: "Canceled" in the calendar follows the app's existing red pill rule (any j.canceled not closed),
    so a Solo on-site cancel waiting in review also shows red "Canceled", the same as its pill elsewhere.
- CAL1c (c0df4cd) and CAL1d (82dccff), review fixes. Claude's choices:
  - Greyed button label: "Canceled — don't start" before arrival (assigned / en route), "Canceled — no next step"
    after.
  - The hint under it always matches the office-cancel box on the same screen: technician who must answer →
    "Answer the cancel"; person allowed to confirm for them → "You can confirm for the technician"; technician's
    account off → "The technician can't answer"; everyone else → "Waiting for the technician to confirm".
  - Up next card (dark hero): all hint lines light-coloured, "Canceled" pill solid red with white text (readable in
    light and dark mode).
  - can.advance and the greyed button share one check (advBase) so they cannot drift apart.
- **DONE (Dec 2026):** four review rounds; last review clean (no bugs, no warnings).

## Read readings from a photo (owner idea, Dec 2026) — build after the real server (Architecture part 2)
Owner: "add it; the app reads without internet; the AI choice is optional; list the features when subscribing, numbered".
What it does (numbered, as the owner asked):
1. The technician takes a photo of an instrument (combustion analyzer printout or screen, manometer, multimeter,
   thermometer) from the readings form.
2. Default mode, NO internet: the phone itself reads the text in the photo (on-device text reading, OCR). The photo
   never leaves the phone for this step.
3. The app puts each number it found into the matching field as a SUGGESTION, marked (for example a coloured border and
   "from photo"). Nothing is saved automatically.
4. The technician checks every suggested number and confirms or corrects it. Only confirmed numbers are saved. The
   record keeps "entered from photo, confirmed by <name>" and the photo is attached to the job.
5. Numbers the app is not sure of stay empty, with a note "could not read". It never guesses a value.
6. Optional AI mode (off by default): better reading of screens, odd angles and different instrument brands. It needs
   internet, sends the photo to an outside AI service, and may cost money per photo. Only the OWNER can turn it on for
   the company in Settings; each use still shows the same suggestion-and-confirm step (items 3-5).
7. Safety limits (CO, gas pressure etc.) are NOT checked by this feature. The normal readings checks run on the
   confirmed numbers, and those limits come only from CODE-RULES.md rules the owner approved. No limit is guessed.
When subscribing (owner): the plan / sign-up page and the Settings switch list these features with numbers, and say
clearly which ones work without internet (1-5) and which one sends photos outside (6, optional, owner turns it on).
Claude's notes (honest):
- Offline reading works well on printed analyzer tickets; it is weaker on 7-segment digital screens, glare and tilted
  photos. Expect the technician to correct some numbers; that is why item 4 is required.
- The offline reader adds size to the app (a few MB, downloaded once and kept for offline use).
- Mapping text to the right field differs per instrument brand; start with the printouts the owner's technicians use
  most (owner to give sample photos, with customer details covered).
- Privacy of the AI mode: the analyzer does not know the customer (owner's point), so the numbers carry no personal
  data. Small remaining risk: a name/address typed into some analyzers' site memory and printed, handwriting on the
  ticket, or the home in the background. The app can crop the photo to the readings before sending. Lawyer question B17.

## Later list (small UI items found during reviews)
- Light mode: the small coloured pills across the whole app are below 4.5:1 contrast (older, app-wide). The hero
  "Canceled" pill was fixed alone, so it now looks different from the others until this is done.
- Phone 375 px: the Home tile label "Notifications" breaks into "Notification / s".
- Online-only buttons (e.g. "Confirm for the technician") still say "you can" when there is no signal; the button
  then does nothing. Same for every online-only button — needs one app-wide pattern.
- Checklist labels are read from the trade definition, not saved on the job. After CR1c an old closed no-licence
  job shows "Work area left safe" for a tick given under "Work area left clean and safe". Decision: at the data-model
  step (Architecture part 2) save each checklist label on the job at submit, so a record always shows the words the
  technician confirmed. Until then this is display only (the saved review and timeline keep the old words).
- Send-back form left open through a whole technician round (rare): a second send-back from that old form reuses the
  first try's time, so the card can say "Sent back · 2 hours ago". Display only. Fix: clear the kept time when the
  server copy is back in review. Also: freshJob does not refuse a copy with unconfirmed writes — harmless on Firestore
  (it uses transactions); check again when the storage layer is built (Architecture part 1/2).

## Outside review by Gemini (Dec 2026) — Claude's assessment, owner to approve
- Gemini did not read the app file (it said so); its answer is general advice. Already in the app: offline storage
  in IndexedDB with a localStorage fallback, photos shrunk before saving (1600 px, JPEG 0.8), unsent-work marks,
  QR codes, equipment records.
- Useful points Claude agrees with:
  - The single HTML file (about 12,400 lines) is right for the prototype but not for the real product. Before the real
    login/server: split into modules, add a service worker (so the app opens with no signal) and a real backend.
    Team messages need this too: push alerts when the app is closed, the repeating "Urgent" alert and quiet hours
    cannot work well in a single page without a server. Proposal: an "Architecture step" before the messaging build.
  - New idea: show the last reading next to the new one for the same equipment (e.g. last gas pressure vs today).
  - Watch the scope: the app's strength is fast safety records for gas trades (TSSA rules). Payments, inventory and
    projects must not make the technician's main screen slower.

## Architecture step (Claude's decision after research, Dec 2026; owner: "do what you see fit after research")
- Research (search summaries only, see session scratchpad architecture_research.md): on iPhone a web app (PWA) gets
  push alerts only after "Add to Home Screen" (iOS 16.4+), has no background sync, no custom/repeating alarm sound,
  and its stored data can be deleted by iOS. The main field-service apps (ServiceM8, Jobber, Housecall Pro) have
  native App Store apps. Building chat and payments on the prototype would mean building them twice.
- Plan: keep our web code (no rewrite in React Native/Flutter). Move step by step, never a big rewrite.
- New order:
  1. Finish R39 (TSSA rounds + office cancel with two-side confirmation).
  2. Architecture part 1 (no change in behaviour): build tool (Vite, still one HTML file out), automatic tests on
     GitHub (CI), move pure logic, then storage, then screens into modules. All existing tests must keep passing.
  3. Projects (built in the new module structure).
  4. Architecture part 2: data model on paper (owner approves) → real backend in a test copy ("staging") with
     company separation and add-only safety records, tested → punch in/out + timesheets (owner, Dec 2026) →
     installable web app (PWA) → pilot with one company.
  5. App Store / Google Play wrapper (Capacitor, same code) + push alerts. Needed for the repeating "Urgent" alert.
  6. Team messages. 7. Payments step 1 (Stripe Checkout/Elements: card numbers never touch our server).
  8. Inventory step 1.
- Backend: Claude recommends Firebase (Firestore region in Montréal or Toronto, offline saving and push built in,
  security rules for company separation and add-only records). Second choice Supabase (Canada region, Postgres) but
  it needs extra services for offline sync and push. Rejected: AWS Amplify DataStore (end of life 2027), PocketBase
  (not production-ready before v1.0).
- Owner answers (Dec 2026):
  - Budget: "what is needed for the best result at the lowest possible price, even for one company". Claude: start on
    the free tier / pay-as-you-go, set billing alerts and a hard monthly cap before the pilot; report real costs.
  - Backend: "follow the recommendation, Firebase with a Canada server, Toronto, and arrange the data in a way that
    makes moving later easy". So: Firestore region Toronto (northamerica-northeast2; cannot be changed later). Keep all
    app code talking to ONE storage layer of our own (no Firebase calls spread through the screens), plain data
    shapes (no Firebase-only types in stored records), and a tested export of every collection, so a move to another
    backend (e.g. Supabase/Postgres) means rewriting only that layer.
  - App stores: web first (installable PWA pilot with one company), then App Store / Google Play (Capacitor, same
    code) before team messages.
  - Still open: which data must stay in Canada (login data, photos) — lawyer question.
- Storage (owner, Dec 2026). Owner asked: office computer as the main store, phones store their own data, and an
  option for companies that want more or safer cloud storage on their own budget. Claude advised against the office
  computer as the main store: it must run 24/7 and be reachable from outside (network setup), data is lost if it
  breaks, our own sync would take months, and it reverses the Firebase Toronto decision. Owner chose:
  - Firebase (Toronto) stays the main store.
  - Phones keep working offline (already built in).
  - The office computer keeps a full copy, downloaded automatically.
  - Optional automatic backup to the company's own Google Drive or OneDrive, paid by the company.
  - Later option: photos stored in the company's own Drive instead of our server.
  Build with Architecture part 2 (the copy and the backup use the tested export of every collection).
- Architecture part 2 plan: see ARCH2-PLAN.md (steps S0-S10 server rules on the local emulator, A1-A11 app).
  Owner (Dec 2026) accepted all 12 recommendations:
  1. Login: email + password, with email check (no SMS: it costs per message).
  2. Accounts only by an invite code from the owner; no open sign-up.
  3. Phones stay signed in; the owner can sign out a lost phone from anywhere.
  4. Offline copy on the phone: own jobs only (Firestore offline storage). Lawyer question C1 still applies.
  5. Workspace id added to all live data during the import (OFFLINE-PLAN D7).
  6. Existing live data is moved to the server if it holds real data.
  7. Office copy: every 30 min while its page is open, no photos in version 1, protected by the PC's disk encryption.
  8. Drive/OneDrive backup: by saving the office copy into the sync folder (no extra code in version 1).
  9. The owner does not punch in/out.
  10. The app is blocked until the pledge is accepted; the pilot starts only with the lawyer's pledge text.
  11. Pilot: one company, 3-5 technicians, 4 weeks.
  12. Pilot web address: the free Firebase address until trademark question A7 is answered.
  Server rules, step S2 (owner, Dec 2026, both Claude's recommendation):
  - Team data: coworkers see only name, role, team and phone. Home address and licence numbers are seen only by the
    owner (and the manager if the owner allows it) and by the person himself (member record split public/private).
  - Every role change (main role too) is written to the role log; only the company's main owner may make someone an
    owner or remove the owner role.
  - Only the main owner may turn off another owner or switch an owner's active role to a non-owner role (owner).
  - Work fields are public to coworkers too: trade, licence level (e.g. G2), skill sign-offs, supervisor, and a yes/no
    "TSSA number on file" flag (never the number). Licence numbers and home address stay private (owner).
  Server rules, steps S6 and S8 (owner, Dec 2026, both Claude's recommendation):
  - Access log: the "role" stored on a log line is only a label (any known role). A line is never refused, and so
    never lost, because the person's role changed before an offline line was sent. The screen shows the real
    role from the person's record (byId), app step A5.
  - Pledge: the owner may raise the pledge version and keep the same text, so everyone must sign again. The text
    still never changes without a new version.
  Server rules, step S3 jobs (owner, Dec 2026, all Claude's recommendation):
  - Address window: a technician may still press a status step (e.g. "en route") early, which opens the customer
    address/phone. But every status step is stored with server time and is never deleted, so the owner can see who
    opened an address early and when.
  - Accountant: sees the customer's name and address only (for invoices). Not the phone and not the access notes
    (door codes etc.). The phone and notes move to a separate record.
  - Licence checks (e.g. G2 limits) go into the server rules only AFTER the owner approves those code rules in
    CODE-RULES.md. Until then the app alone checks them; no limit is guessed on the server.
  - Closed or canceled job: the office may still (1) withdraw its own cancel and (2) confirm for the technician,
    as the app does today. Everything else stays refused on a closed job (SR21).
  - Pledge: the owner signs the pledge too, like everyone. The server sets pledge version 1 when a company is
    created, so a company is never without a version (no one locked out); the owner raises it later in Settings.
  - Access log: Solo companies keep the access log the same way as every other company.
  - Pause and resume are logged with server time too (resume reopens the address window), like status steps.
  - A technician moves to another team: his OPEN jobs move with him. For his CLOSED jobs (history) the owner wanted a
    choice. Claude's design: a company setting the OWNER chooses in Settings (not the dispatcher, who could otherwise
    keep his own access): "closed jobs stay with the old team" (default) or "closed jobs move with the technician".
    The owner always sees everything. Built with the team-move step (needs server code or a batch write; not yet built).
  Server rules, step S7 safety records (owner, Dec 2026):
  - A technician on a job still sees red tags recorded on the SAME appliance from earlier jobs (other technicians).
    He sees the tag itself only, not extra address or customer details (safety: he must know the appliance was tagged).
  - A red tag saved offline is still accepted after the office moved the job to another technician, if he was the
    job's technician before the move (last technician). A safety record must never be lost. The office sees it.
  - Remover's details: coworkers must not see each other's personal information. The remover's home address is never
    put in the tag record. His TSSA number is kept in a private record that only the owner (and the general manager,
    when that role exists) can read; it appears in official output only if needed (lawyer question D14).
  - The accountant does NOT read safety records (red tags, hazard reports, safety updates). The same applies
    to red-tag photos (owner OK, Dec 16 2026): the accountant reads job files but not tag photos.
  - Server step to build (Claude, Dec 2026): copy red-tag photos into the tag record's own folder, so everyone who may
    read the tag's photos finds them (today they sit under the uploader's current job; README known gaps).
  App to server, steps A2-A5 (owner, Dec 16 2026; details in A2-A5-PLAN.md "Owner answers"):
  - Companies and their first owner are created by us with an operator tool during the pilot.
  - Invite codes: one use, 7 days, bound to the email, role set by the owner, shown in the app for the owner to send.
  - Nothing works until the person's email is verified (server rule). Password at least 10 characters.
  - Lost-phone sign-out works at once; unsent safety work on that phone is sent only if the same person signs in again.
  - Offline copy on the device for field roles only; office roles need the internet.
  - Notifications: one notice per person. A customer edit also updates that customer's open jobs.
  - Actions the server refuses for now are shown disabled with a short reason.
  - The live claude.ai copy holds only test data: nothing to migrate.
  - Invites, server side (owner, Dec 16 2026, after A3 part 2): a person who already has an account (e.g. works for
    another company) joins a second company with the SAME account, signed in; only the MAIN owner may sign out another
    owner (a second owner signs out non-owners only; a sign-out ends the person's whole account); the person types
    their own name when joining and the owner confirms it (the invite name is shown next to it); the pledge text is
    written by the lawyer, then approved by the owner (LAWYER-QUESTIONS D15). Claude's choice: "solo" is not given by
    invite (Solo companies are made by the operator tool).
  - Attachments (owner, Dec 16 2026, replaces "20 per expense"): an expense has at most 7 attachments (new and edit,
    so a Team Leader's edit never fails); a help request keeps at most 20.
  - Stuck invite (owner, Dec 16 2026): if a join stops half-way, the invite list shows "Joining…"; after 10 minutes
    the owner may cancel it (the half-made account is cleaned up safely, as the daily job does) and send a new invite.
  - Busy invite text (owner, Dec 19 2026): when a join with the same code is still running (or the server is busy with
    it), the join screen says "This invite is busy right now. Wait about 2 minutes, then try again with the same code."
  - Signed-in join (owner, Dec 19 2026): only a signed-in person with NO company gets "I have an invite code" (on the
    "No company" screen). No in-app button for a second company until a company picker exists (later, A4/A5). Texts
    approved: "This account is already in that company. Ask the company owner." and "Something went wrong (the server
    or the connection). Try the code again in a few minutes."
  - Removing a worker (owner, Dec 19 2026, after the offboarding research):
    (a) Two actions. "Pause" (leave, vacation, suspension): access stops; the owner turns it back on, no code.
        "Remove" (he left the company): access stops; coming back needs a NEW one-time invite code (the server must
        accept an invite for a removed member and re-link the same account, so his old records stay connected).
    (b) Pause and Remove both sign him out on every phone at once (signOutMember; the rules check signOutAt).
    (c) Open jobs: the owner sees the worker's open jobs and is asked to reassign them, but may remove anyway.
    (d) The phone: when the app learns he was paused/removed (next time online), it deletes SafeRoutine's own saved
        copy and drafts (only the app's storage). A phone that stays offline keeps its copy. Pledge text after the
        lawyer answers D18-Q6.
    (e) History is never deleted: his name stays on old records; an add-only log keeps who paused/removed/re-invited
        whom, and when. Legal questions: LAWYER-QUESTIONS D18.
    (f) (owner, Dec 19 2026, after the review) The wipe KEEPS his unsent safety work (red tags, hazard reports,
        safety timeline entries saved offline): hidden on the phone, sent if he is resumed or rejoins. Everything else
        of the app's own data is deleted. Lawyer: D18-Q7.
    (g) (owner, Dec 19 2026) A rejoin starts clean: his old jobs and records stay linked to him, but teams,
        team-manager power, supervisor and skills sign-offs start empty (the owner sets them again); licence / TSSA
        details are kept but shown as "check again".
    (h) (owner, Dec 19 2026, after the re-review) Kept safety work for a job that is no longer his (reassigned while he
        was away): on Home he sees "You have saved safety work for a job that is no longer yours" with "Send to the
        office". It reaches the office (owner / dispatcher) as a safety notice they must review and attach to the
        job. Nothing stays hidden.
        Built Dec 19 (callables sendKeptSafety / keptSafetyOffice). Not yet covered: a pending safety TIMELINE entry
        for a reassigned job (waits for S12 office notices); a draft with no company stamp (test builds only).
        (owner, Dec 19 2026, after review 3) Who handles it: owner, dispatcher, and a Team Leader for jobs in his own
        team. An IMMEDIATE item raises the same urgent safety alert as a new red tag. The office may close an item
        WITHOUT adding it to the job only with a written reason, kept in the audit log.
    (i) (owner, Dec 19 2026) The "Rejoined - check licence, TSSA and teams" note has its own button "Licence, TSSA
        and teams checked"; Confirm name only confirms the name.
  - Technician's proof after he leaves (owner, Dec 19 2026, option D of the research): while employed he gets a
    REDUCED proof copy automatically (job no., record no., date, city, customer initials, readings, photos of the
    equipment and tags, fingerprint/hash; no house numbers, no customer names). The employment agreement binds the
    company to keep the full original (time set by the lawyer, e.g. 15 years) and to give it on his request to him,
    his lawyer, TSSA, an insurer or a court. He may use the copy only for his defence, never to take customers. This
    is the base the app supports. Any other request or reason not covered here is the company's own decision (it may
    give more, or refuse). Build only after the lawyer answers D2, D18-Q4 and D19.
  - App lock (owner, Dec 16 2026): required for everyone, nobody can turn it off. Locks when the app opens, after 5
    minutes without use, and when the person leaves the app. Unlock with Face ID / fingerprint when the phone has it
    and the person turned it on (WebAuthn, platform authenticator, user verification required), and always a
    6-digit passcode as the backup. After 5 wrong passcodes: sign out (email + password needed again); unsent
    safety work stays and is sent only if the same person signs in again. Built with the login step (A3).
    Honest limit: the lock protects the screen on the phone. It does not encrypt the offline copy; the real
    protection of the data is the server rules and the sign-out.
    Owner answers (Dec 16 2026, after the A3 review): (a) leaving the app covers the screen at once; coming back
    within 30 seconds (e.g. from the camera) needs no passcode, longer than that stays locked; a reload always locks.
    (b) On a computer, switching to another window does not lock; only 5 minutes idle or the page being hidden.
    (c) An invite code can never give the owner role; a second owner is made only by the main owner changing an
    existing member's role. (d) Shared phone: person A's unsent safety work waits for A; person B sees a plain warning
    (no names, no details) that unsent work of another person is on this phone.
    Owner (Dec 16 2026, after "all the locks can easily open with a pass key"): Face ID / fingerprint / passkey proves
    only "someone who can unlock this phone" (any enrolled face or finger, or the phone's own PIN). So the 6-digit app
    passcode is needed for the first unlock of each day and after 8 hours; in between Face ID may unlock. The owner can
    switch Face ID off for the whole company (config/main.allowBiometric).
    Status (Dec 16 2026): built in A3 part 1, three review rounds, reviewer "Ready" (browser 279/279). Honest limits
    left: tested only with the test browser's simulated Face ID (check on real iPhone / Android before launch); if a
    phone sleeps and someone who knows the phone PIN sets the clock back to within seconds of when the app was hidden,
    the 30 s grace can open once (to close later: raise maxSeenAt when hidden, and check server time when online).
    Claude's technical choices: after a fresh password sign-in the person sets a new passcode; repeating pairs and
    triples (121212, 123123) are refused as too easy.
  Server rules, steps S11 + S13 customers / equipment / statements (owner, Dec 16 2026):
  - A technician may add an appliance only for the customer of an open job he is on now (the record carries the
    job id; the server checks it).
  - A technician sees only the appliance linked to his own job, not all equipment of the customer; the app changes to
    match. The office links another appliance to the job if needed.
  - Clearing a red tag may also clear the "left safe" mark on other jobs of the same appliance; each such clear carries
    the tag's id and the server checks the tag was really cleared.
  - (after the S11/S13 review) A technician may change an appliance's input rating, or its QR / consent, only on an
    open job of his for that appliance, inside the visit time; the log keeps who and the real old value.
  - A statement ("left safe", "did not work on it", "left it off") is cleared only in the app's cases: trade changed to
    gas with a writer below G2, the writer unticking it on an open job, or the red-tag clear above. The office cannot
    clear it at will.
  - The accountant sees only that QR consent exists (result and date), never the homeowner's signed name or signature.
  - Claude's technical choices: customers and equipment are not limited by team for dispatcher / Team Leader, and Solo
    reads all of the company's (as the app does); the "someone with field work recorded" cancel statement stays
    refused; old statement fields on the job doc are refused once the app writes statements.
  Server rules, step S4 projects (Claude's technical decisions, Dec 2026; the owner can change any of them):
  - Closing a project is refused by the rules until a server step checks that all its jobs are closed (the rules
    alone cannot count the jobs safely).
  - The project card (name, technician list, last job) holds internal ids only, no names or contact details.
    A person removed from a project can still read the card until an editor removes him (accepted, written in the
    server README known gaps).
  - The paying customer of a project can change only while the project has no jobs (follows the app). Not built in
    the rules yet: today every such change is refused.
  - A job inside a project cannot change its customer unless it is moved out of the project.
- Architecture part 1 — DONE (Dec 2026): A1 tests in repo + GitHub CI (50 tests, 4 shards); B1 index.html built
  from src/ by a dependency-free build.js (byte-identical, CI checks it); B2 big files split into topic parts.
  Claude's decision: the move to real ES modules / Vite and the single storage layer is moved into Architecture
  part 2 (done together with the Firebase storage layer). Reason: today the scripts share global names and HTML
  onclick handlers, so modules mean changing code with no user benefit yet, and the storage layer must be designed
  for Firebase anyway. Doing both once avoids a second rewrite.

## Before publishing
See the checklist in CODE-RULES.md (code rules approval, open decisions, Terms of Use + lawyer, real login/server).

### Final launch gate (owner, Dec 2026: "store these points to apply at the end, before finishing")
ALL must be done before launch. One item alone is never enough.
1. Code rules: every rule in CODE-RULES.md marked Approved by the owner against TSSA / CSA B149.1. No model can do this.
2. Lawyer: answers to legal/LAWYER-QUESTIONS.md received and applied (incl. A7 name/icon trademark).
3. Tests: the full suite passes on GitHub CI on the exact commit that will be launched.
4. Full security review after the real backend (Firebase) is added: company separation, add-only records, login.
5. Independent final review by a different model (owner idea: Fable). Give it the code only, not Claude's opinions,
   so it is not anchored. Its findings go through the normal fix → re-review loop.
6. Pilot with real technicians in one company for a short period before opening to everyone.
7. Photo links (Claude, technical, Dec 2026): a Firebase download link ("token" URL) opens a file for anyone who has
   it, without sign-in and without the rules. So before launch: (a) the app shows files only with getBlob/getBytes and
   never makes download links; (b) a server step (Cloud Function on upload, together with the orphan-file cleanup)
   removes the download token from every uploaded file. Until (b) exists, the photo read limits (job access, the
   red-tag photo window) can be bypassed by anyone who once could read a file.
   Status (Dec 2026): (b) is built and emulator-tested (`stripTokensOnUpload`, `stripTokensOnMetadata`, daily
   `sweepDownloadTokens` in server/functions). Before launch it must be checked on a real Firebase test project that
   the token is really gone, with the copy precondition, the daily schedules and the orphan collection-group read.
Note: model choice matters less than the process (tests + independent reviews + owner approvals).

## App icon (owner, Dec 2026)
- Owner: the icon must show, in this order: 1) the technician's personal safety (most important), 2) safety of the
  equipment, the company and the management, 3) the app is also a reminder (checklists, closing reminders).
- Owner: keep in mind the app also has inventory (and payments, projects, messages are planned).
  Claude: the icon shows the core identity (safety + routine), not every feature; features belong in the store text.
- Claude: one small icon can carry 2 ideas at most. Shield = protection (technician, equipment, company);
  checklist / tick = routine and reminders. Concepts in `icon/` (SVG). Not final until the owner picks one.
- Before publishing: name and icon trademark check (LAWYER-QUESTIONS A7). No TSSA/CSA or other logos.
- Chosen (Dec 2026, owner: "take your decision"): green routine ring with arrow (routine / reminders) around a white
  shield (protection of equipment, company, management) with a hard hat (technician's personal safety, the main
  point) and a check (job done safely). Merged from Claude's concept 3 and the hard-hat idea in the owner's ChatGPT
  tests. Files: icon/icon.svg (rounded), icon-fullbleed.svg (app stores; iOS/Android round the corners themselves),
  icon-maskable.svg (Android round shapes), icon/png/ (all sizes). Earlier ideas in icon/concepts/.
  Not yet added to the app (next to the PWA step).
