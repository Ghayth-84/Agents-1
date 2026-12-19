# SafeRoutine — Questions for the Lawyer

> **Status:** working document. Started 2026-12-05. Claude adds to it every time a legal question comes up.
> **How it is used:** before publishing, the owner exports this document (Word/PDF) and gives it to an Ontario lawyer.
> The lawyer writes an answer under each question. **The answers decide how the app works.** After that, Claude
> changes the app to match each answer and marks the question "Answered — built".
> **This document is not legal advice.** The "What we know" parts are research notes (sources are in
> `../PRIVACY-RESEARCH.md`, `../CODE-RULES-CHECK.md` and `../TRADE-RULES-RESEARCH.md`). The lawyer must check them.

## About the app (for the lawyer)

SafeRoutine is a phone and computer app for Ontario trade businesses: gas/HVAC, refrigeration and A/C, electrical,
plumbing, and trades with no licence. It schedules jobs, records the work (readings, leak tests, photos, statements),
records safety events (red tags, hazard reports), checks each worker's licence before licensed work, and keeps
customer records. It can be used by one person ("Solo") or by a company with an office, dispatchers, supervisors and
technicians. Many separate businesses may use the same app.

The owner's intent: **the app is only a tool (an electronic system).** Each business and its workers stay responsible
for their work and for following the codes (TSSA, CSA B149.1, the Electrical Safety Code, the Plumbing Code, etc.).

## How to answer

Each question has: **Q** (the question), **What we know**, **Our plan now** (the owner's decision or Claude's
recommendation), and **Lawyer's answer**. Please write in the answer box. "Change the plan to …" is a fine answer.

---

## A. Terms of Use and responsibility

**A1. "Only a tool" disclaimer**
- Q: Can the Terms of Use make each business and its users fully responsible for their work and decisions, so that the
  app, its owner and its creator are not responsible for injury, death, fire, gas leak, CO exposure, fines or lost data?
- What we know: the draft is in `../TERMS-DRAFT.md`, section 4. In Ontario, some limits may not be enforceable (for
  example gross negligence, or consumer protection law if a user is a consumer).
- Our plan now: every user must read and accept the Terms before using the app. The app records who accepted which
  version, and when.
- Lawyer's answer:

**A2. Liability cap**
- Q: Should there be a cap (for example "fees paid in the last 12 months")? What can and cannot be limited?
- Lawyer's answer:

**A3. Safety features that warn but do not block**
- Q: Some checks only warn and don't stop the user (for example high flue CO shows a warning). Others block (for example
  a red tag step). Does a warning that a user can ignore create responsibility for the app? How should the Terms
  describe the safety features?
- Our plan now: the safety rules themselves are approved by the owner against the codes (see `../CODE-RULES.md`).
  The lawyer is asked only about responsibility and wording, not about the technical codes.
- Lawyer's answer:

**A4. Licence checks**
- Q: The app checks a worker's licence (G1/G2/G3, 313A/313D, ODP card, electrician, plumber) before licensed work. It
  relies on what the business enters. If the information entered is wrong and an unlicensed person does licensed
  work, who is responsible? What must the Terms and the app say?
- Lawyer's answer:

**A5. Governing law and disputes**
- Q: Confirm "laws of Ontario and the federal laws of Canada", and add wording for disputes and the court location.
- Lawyer's answer:

**A6. Terms between the app provider and each business**
- Q: Do we need a separate agreement with each business (a data-processing agreement), saying the business controls
  its customers' information and the app provider only processes it?
- What we know: under PIPEDA, the business stays accountable for information it gives to a service provider, and needs
  a contract for "comparable" protection (PIPEDA Sch. 1, 4.1.3).
- Lawyer's answer:

**A7. App name and icon (trademark)**
- Q: Before publishing in the app stores, is the name "SafeRoutine" and the new app icon free to use in Canada (and the
  US, if the app is offered there)? Should the owner do a trademark search and register the name/icon?
- What we know: nothing checked yet. The icon is our own design (no TSSA/CSA or other company logos).
- Lawyer's answer:

---

## B. Customer privacy (PIPEDA)

**B1. How long the office keeps customer details**
- Q: How long may the office keep customer names, addresses and phone numbers after a job is done?
- What we know: PIPEDA has no fixed number of days. The business must set and write down a minimum and maximum period
  per type of record, and destroy what is no longer needed (Sch. 1, 4.5.2–4.5.3).
- Owner's wishes (they conflict — please help choose one period):
  - Earlier: "the main office should have the names, even forever, because it's records."
  - Later: done jobs move to a separate "Completed jobs" area, kept "for a year".
  - Also: we want to be able to answer a government or TSSA question about a job from several years ago (for
    example 4 years).
- Claude's recommendation: one period long enough for the legal and safety questions, set by you, written in the
  privacy notice. The details stay locked in "Completed jobs", office only, with a log of who opened them.
- Lawyer's answer:

**B2. Keeping the app's own safety data long-term**
- Q: Can we keep the safety history (red tags, hazard reports, the job timeline, readings, leak tests, appliance serial
  numbers) for a very long time, or "forever"?
- What we know: if this data is linked to a home address or a person, it can still be personal information (the
  "serious possibility" test).
- Claude's recommendation: keep the safety data by job number and appliance serial number. Only the office can link it
  to the address or the customer. Is that enough?
- Lawyer's answer:

**B3. Minimum time for safety records**
- Q: Is there a legal minimum time to keep red tag records and gas job records?
- What we know: we found no period in O. Reg. 212/01 or 215/01. The TSSA Act does not allow destroying records that
  matter to an inspection. Refrigerant (ODP) records: 2 years (O. Reg. 463/10).
- Lawyer's answer:

**B4. Technicians see initials only**
- Q: Is our plan enough under PIPEDA ("only what they need, when they need it")?
- Our plan now (owner decisions P2, P3, P7): technicians see customer initials only. Before a job is assigned they see
  the street and city, with no house number. While a job is active they see the full address, the map, access notes and
  a "Call customer" button. When the job is done, the address, access notes and phone number disappear.
- Update (owner, Dec 2026): the full address and map show from 24 hours before the visit (to plan the route), and the
  technician sees all their appointments for that day. Is that still "only what they need, when they need it"?
- Note: a web app cannot hide the number from the phone's own call log.
- Also: the "Call customer" button holds the number in its link; a technician can see it by long-pressing the button.
- Window details (owner, Dec 2026): always open while the job is active (driving / on site / working); a cancelled job
  stays open 2 hours after the cancel; a missed visit stays open until the end of the next day; a technician also sees a
  red tag's photos while they have an open job on the same appliance or at the same site. Access notes (gate code, dog,
  parking) are a separate field the technician sees only in the window; "Internal notes" stay office-only.
- Lawyer's answer:

**B5. The red tag needs the customer's full name** (updated Dec 2026)
- Q: When a technician red-tags an appliance, the app asks the dispatcher for the customer's full name, or the
  technician types the name the customer gives on site (owner decision P4). Is that acceptable?
- Update (owner, Dec 2026): the technician now fills the paper red tag by hand and uploads photos of it plus a note.
  The customer's name is then in the photo, not typed. Who may see these photos, and for how long? Is a photo of the
  tag good enough as the app's record of the written notice?
- Lawyer's answer:

**B6. Solo users see everything**
- Q: A Solo is both the office and the technician, so a Solo sees full customer details, including the phone number, on
  all their own jobs (owner decisions P5, P8). Any problem?
- Lawyer's answer:

**B7. Privacy notice and consent at booking**
- Q: Please write (or approve) a plain-language notice for customers: what we collect, why, who sees it, where it is
  stored, how long, and how to ask for access or complain. Is consent at booking enough?
- Lawyer's answer:

**B8. Where the data is stored**
- Q: The app's database may be stored outside Canada (it depends on the hosting provider). Is that allowed? What must
  the hosting contract and the privacy notice say?
- Lawyer's answer:

**B9. Privacy between businesses**
- Q: Many businesses use the same app. Each business must see only its own data. Does the app provider (the owner)
  need written limits on its own access to the businesses' data?
- Lawyer's answer:

**B9b. Data stored in Canada (Firebase, Toronto)**
- Q: The owner chose Firebase (Google) with the database in Toronto. Some parts (login accounts, push service, maybe
  photo storage) may be processed outside Canada. Is that allowed for customer and worker data, and must customers or
  workers be told or asked? Must all customer data stay in Canada?
- Claude's recommendation: keep the database and photos in Canada where the service allows it; tell customers and
  workers in the privacy notice which parts may be processed outside Canada.
- Lawyer's answer:
- Note (2026-12-11, what this adds): the sign-in service (Firebase Authentication) holds each worker's email, password
  check, sign-in times and devices. We have not yet checked whether it can be kept in Canada. Please include this
  sign-in data in your answer: may it be outside Canada, and must workers be told or asked?

**B10. New federal privacy law**
- Q: Bill C-36 (tabled 2026-06-15) may replace PIPEDA Part 1. What is its status, and what would change for the app?
- Lawyer's answer:

**B11. Resident contact on condo / apartment jobs (Projects feature)**
- Q: In a project (e.g. a condo with 20 units) the paying customer is the condo corporation or property manager. They
  give us each unit's resident name and phone. Do we need the resident's own consent, or is it enough that the
  property manager gives it? Must the privacy notice name residents as a separate group? How long may we keep the
  resident contact after the unit's job is closed (same as B1, or shorter)?
- Claude's recommendation: resident contact is optional, office sees it in full, technicians see initials and a
  Call button only in the same 24 h window as customers (B4).
- Lawyer's answer:

**B12. Sharing between the paying customer and the residents**
- Q: May the property manager later see a unit's job record (red tags, readings, photos that may show the resident's
  home or name)? May a resident ever see anything about other units?
- Claude's recommendation: today nobody outside the company sees anything (no customer portal). Ask again before any
  property-manager view is built.
- Lawyer's answer:

**B13. A unit list with many residents**
- Q: A project's unit list with many residents' names and phones is a bigger set of personal data than one job. Are
  extra safeguards expected (office-only access, logging of exports, deleting resident contacts when the project
  closes)?
- Built so far (owner decisions, Dec 2026): office roles see residents in full; the accountant sees no resident
  data; technicians and G3 helpers see the unit label, the resident's initials and a "Call resident" button only
  from 24 h before the visit until the job is done (job page and "Up next" card). Hiding is on screen only until the
  real server enforces it.
- Lawyer's answer:

**B14. Team managers seeing other teams' units on a shared project**
- Q: A project (e.g. a condo) can have units done by different teams. We plan an owner setting for what a team
  manager sees about OTHER teams' units: (a) nothing but a count (default), (b) unit number + status + team name,
  no resident data, or (c) everything, including resident names and phones. Is (c) allowed under PIPEDA (need to
  know / limiting use), and is the company owner responsible for choosing it?
- Claude's recommendation: offer (a) and (b); keep (c) hidden until you answer.
- Lawyer's answer:

**B15. Moving a unit's job between paying customers**
- Q: The office can move a job into a project, which switches the job's paying customer (for example from the
  resident to the condo corporation), or move it out of a project. After a move, the new paying customer's office
  side of the company handles that unit's job history (red tags, readings, notes). Is moving a resident's job record
  to another paying customer a new purpose or a disclosure under PIPEDA? Do we need to tell the resident?
  Note on B11/B13: when a job is moved OUT of a project, the app clears the unit and resident fields. When a project
  closes, the resident contacts on its jobs are kept today (same as B1). Should they be deleted or masked when the
  project closes?
  Built in P4 (owner decision, Dec 2026, until you answer): a move between two projects KEEPS the unit label and the
  resident name / phone, also when the paying customer changes (no deletion before your answer); the confirm screen
  says they move with the job. They are cleared only when a job is moved OUT of a project (to a single job).
- Claude's recommendation: today nobody outside the company sees anything; the move is logged. Keep resident contacts
  under the B1 rule until you answer.
- Lawyer's answer:

**B16. Unfinished "Add units" batch kept on the office device**
- Q: When the office adds many units to a project and the save is cut off (no signal), the app keeps the unfinished
  batch in that device's browser storage so it can finish later without making duplicate jobs. It holds unit labels,
  addresses, technician names and visit times (no resident names or phones). It is deleted when the batch finishes.
  Is this acceptable on a shared or lost office device (see C-section on lost phones)? Should it expire after a time?
- Claude's recommendation: keep it (it prevents duplicate jobs), never store resident data in it, and delete it once
  the batch is done; add an expiry if you advise one.
- Lawyer's answer:

**B17. Optional AI reading of instrument photos** (added Dec 2026)
- Q: The app can read numbers from a photo of a test instrument. By default this happens on the phone, with no
  internet, and the photo is not sent anywhere for it. As an OPTION the owner may turn on an AI mode that sends the
  photo to an outside AI company to read it better. The analyzer itself does not know the customer, so the readings usually carry no personal data. But a photo may
  still show some: a name or address the technician wrote or typed into the instrument's site memory (some analyzers
  print it), or the inside of the customer's home in the background. What must
  the business tell customers and workers before turning it on? Is consent needed? Does it matter where that company
  stores data (outside Canada, see B9b), and whether it may keep or learn from the photos? What must the app's terms
  say?
- Claude's recommendation: off by default; only the owner turns it on; a clear notice in Settings; choose a provider
  that does not keep or train on the photos; the technician always confirms every number.
- Lawyer's answer:

**B17. Google's data-processing terms: who is the controller and who is the processor?** (added Dec 2026)
- Q: The app will run on Google Firebase under Google's own data-processing terms. Each business enters its customers'
  and workers' data; the app provider (the owner) runs the app; Google stores it. Who is responsible for the personal
  information under PIPEDA ("organization in control" / controller), and who only processes it for someone else
  (processor / service provider)? Are Google's standard terms enough, or does the app provider need its own
  agreement with each business (see A6, B9)? What must the privacy notice say about Google?
- Lawyer's answer:

---

## C. Phones, offline work and lost phones

**C1. Company data on the phone**
- Q: To work with no signal, the app may keep a copy of the company's data on the phone (open decision D1 in
  `../OFFLINE-PLAN.md`). How much customer data may it keep, and for how long? Does it need a lock or a remote wipe?
- Lawyer's answer:

**C2. Lost phone**
- Q: Please give a written procedure for a lost or stolen phone. When is it a "real risk of significant harm" that must
  be reported to the Privacy Commissioner and to customers? Does it count if the data was encrypted, masked
  (initials) or the phone was locked?
- What we know: every breach must be recorded for 24 months, even if it is not reported (PIPEDA s. 10.3;
  SOR/2018-64 s. 6).
- Lawyer's answer:

**C3. Workers' own phones vs company phones**
- Q: What changes if technicians use their own phones?
- Lawyer's answer:

**C4. Unsent typing (drafts) and pending safety lines**
- Q: Are these rules acceptable?
  - Unsent typing on a phone is deleted when the job is done (owner decision D8).
  - Exception: a safety timeline line that is still waiting to be sent is kept until it is saved. It holds only app
    text and record numbers.
- Lawyer's answer:

**C5. Full copy of the company's data on the office computer** (added Dec 2026)
- Q: What security must the business have for the office computer's copy (disk encryption, screen lock, who may use
  that computer)? If the computer is stolen or lost, is it a breach that must be reported (see C2)? Does it count if the
  disk was encrypted? Who is responsible: the business or the app provider?
- Our plan now (owner decision, Dec 2026): the office computer keeps a full copy of the company's data, downloaded
  automatically about every 30 minutes while the app page is open (no photos in the first version). It is protected
  only by the computer's own disk encryption (e.g. BitLocker / FileVault), set up by the business.
- Lawyer's answer:

**C6. Backups in the company's own Google Drive or OneDrive** (added Dec 2026)
- Q: Google Drive and OneDrive may store files outside Canada. Is that allowed for this backup of customer and worker
  data? Who is responsible for that copy (the business, not the app provider?), and what must the app tell the business
  before it turns this on? Does a shared or personal Drive account change the answer?
- Our plan now (owner decision, Dec 2026): a business may save the office copy (C5) into its own Google Drive or
  OneDrive sync folder, paid by the business. No extra code in the first version.
- Lawyer's answer:

---

## D. Workers (employees)

**D1. Recording how workers use the app (the "experience" folders idea)**
- Q: The owner wants to record how each type of worker uses the app (the steps, times, where they get stuck) in order
  to improve it. Does this need Ontario's written electronic-monitoring policy for employers? What else is needed?
- Claude's recommendation: store it by role and trade, not by person's name, and never mix customer data into it.
- Lawyer's answer:

**D2. Technician's personal proof of their own work**
- Q: A technician can download, or automatically receive, a record of their own work (owner decisions P9, P10). It
  holds: job number, customer initials, street and city (no house number), appliance model and serial number, the
  readings and photos, the tags left, and the times, with a record number and a digital fingerprint (hash).
  - Is this allowed?
  - May the technician keep it after leaving the company?
  - Who owns these records?
- Lawyer's answer:

**D3. Team messages (job chat and direct messages)**
- Q: The app will have messages inside each job and direct messages between workers and the office (owner decision,
  Dec 2026). Messages are never deleted; an edit shows "edited" and the old text is kept for the owner.
  - May the owner read all messages, including direct messages between two workers? Does this need Ontario's written
    electronic-monitoring policy, and what must workers be told?
  - How long should messages be kept, and what happens to a worker's messages when they leave the company?
  - Customer details typed into a message (name, address, phone): is that a privacy risk, and should the app warn?
  - Can a job message be used as evidence (e.g. "I told the office the furnace was unsafe")?
  - Owner decision: private chats are read only by their members; the owner can open one through a logged "records
    request" with a written reason, and the members are told. Is this enough, and does it count as "electronic
    monitoring" that an employer with 25+ Ontario employees must describe in its written policy (ESA Part XI.1)?
  - Quiet hours with an "Urgent" override: does this fit the "disconnecting from work" policy (ESA Part VII.0.1)?
    The app should help each company follow its own policy, not write it.
  - Legal hold: if a dispute is expected, must the app stop any edit/delete and keep the original messages?
  - Status dots (available / away / busy / off shift) show co-workers when a person is active in the app. Is this
    electronic monitoring that the written policy must describe?
  - Translation / voice-to-text: may message text or voice notes that contain customer details be sent to an
    outside translation or transcription service?
  - Encryption: the app will encrypt messages in transit and at rest but NOT end-to-end (so the logged records request
    is possible). Is that acceptable if workers are told clearly?
  - Can a worker ask for his messages to be deleted (e.g. after leaving), given messages are never deleted?
- Claude's recommendation: tell every worker in the app who can see which chats and when; keep messages as long as
  the job's safety records; remind people that a message is not a red tag or safety record.
- Lawyer's answer:

**D4. Punch in / punch out (timesheets for payroll)**
- Q: The app may record when a worker starts and ends the work day (punch in / punch out), breaks, and time per job,
  for payroll. What must the employer keep and for how long (ESA record keeping)? May the app record the phone's
  location at punch in/out, and must workers agree or be told (electronic-monitoring policy, ESA Part XI.1)? If a
  worker forgets to punch out, who may fix the time, and must the original stay visible?
  - The approver (Team Leader / Manager / Owner) may change paid time, e.g. start at the punch time or add 30 min
    for travel to the site. Is travel time to the first site work time under the ESA? May an approver ever REDUCE
    the punched time, and what must the worker be told?
- Claude's recommendation: location only at the moment of punch (never live tracking), every correction logged with
  the original time kept, and the worker sees their own record.
- Lawyer's answer:

**D5. Recording screenshots**
- Q: In the phone app (App Store / Google Play) we plan: when a worker takes a screenshot of a screen with customer or
  resident data, the app records it (who, when, which screen) for the owner and manager, and tells the worker
  "Screenshot recorded". On Android we may block screenshots on those screens. Is this "electronic monitoring" that
  must be in the employer's written policy (ESA Part XI.1)? Must workers be told in advance? How long to keep the log?
- Note (2026-12-10): the records go to a private "Screenshots" folder (who, when, which screen, which job / customer /
  project). The image itself is never copied. The owner always sees it; the manager sees it unless the owner hides it.
  Is it allowed for the manager to read these records about other workers? Does the image-free record still need the policy?
- Lawyer's answer:

**D6. Confidentiality pledge at sign-up**
- Q: Each worker must accept, at first sign-up, a pledge not to take or share job, customer, resident or company
  information, and not to take screenshots of it. The app stores who accepted which version and when. Is a click
  acceptance in the app enough, or is a signed paper/agreement needed? What should the text say, and what can the
  company do if it is broken? Please write or correct the text (Claude will draft a first version).
- Lawyer's answer:

---

**D7. A technician using the app privately while employed by a company that does not use it**
- Q: An employee technician wants a private "Personal" workspace to log his own visits (what he did, readings,
  photos, tags he left), his hours and the pay he received, for his own protection and records. His employer does
  not use the app and will not see it.
  - May he store his employer's customers' names and addresses (or photos of their homes and appliances) there?
    Is it enough to keep only street + city, no names?
  - Could this break his employment contract, confidentiality duties or PIPEDA? Who is responsible: him or us?
  - May he use these records in a dispute with the employer (unpaid hours, a safety incident)?
  - May the app calculate "expected pay" from his hours? What must it say so it is not taken as legal or tax advice?
- Claude's recommendation: street + city only, no customer names, photos optional with a warning; a clear notice
  that he must follow his employment contract; no labour-law numbers in the app until checked.
- Lawyer's answer:

**D8. Access log of workers**
- Q: The app records which customer or job details each worker opened (who, when; once per day per customer/job) and
  every export. The owner (and a manager, unless the owner hides it) can read it. Workers are told once in the app and
  in Help. Is this "electronic monitoring" under ESA Part XI.1, and what must the written policy say? Is the in-app
  notice enough, or must workers be told before it starts (in writing)? May the log be used for discipline?
- Lawyer's answer:

**D9. Watermark with the worker's name**
- Q: Every screen with customer data shows a faint watermark with the viewer's full name and the date, so a shared
  photo of the screen shows who took it. If such a photo leaks outside the company, the worker's own name leaks with
  it. Is the full name acceptable, or should it be a staff number?
- Lawyer's answer:

**D10. Customer asks who opened their record**
- Q: Under PIPEDA (Principle 4.9), if a customer asks, must the company tell them which staff opened their record?
  Is the access log personal information of both the customer and the worker?
- Lawyer's answer:

**D11. How long to keep access logs**
- Q: How long should access-log and screenshot records be kept (also after a worker leaves), and how does that fit
  with B1 and B3 (customer data retention)? See also D5, D6.
- Lawyer's answer:

**D12. Deleting a departed worker's account when safety records are add-only** (added Dec 2026)
- Q: Safety records (red tags, hazard reports, statements, timeline, audit log) are add-only: they keep the worker's
  name and user id forever, and they can never be changed or deleted. When a worker leaves and asks to delete his
  account or his personal information, what may be deleted (sign-in account, email, phone, address, licence numbers)
  and what must stay in the records? Can the business refuse because of the safety records? Should the name in old
  records stay, or be replaced by an id only? See also B2, B3, D11.
- Lawyer's answer:

**D13. How long to keep workers' email addresses** (added Dec 2026)
- Q: Each worker signs in with an email address and password (owner decision). How long may the business and the app
  provider keep a worker's email after he leaves the company, or after his account is turned off? Is it different for
  the sign-in service (Google, see B9b) and for the company's own member list?
- Lawyer's answer:

**D14. The worker's TSSA number on safety records** (added Dec 2026)
- Q: When a technician removes a red tag, the app records who did it. The owner decided coworkers must not see each
  other's personal details: the worker's home address is never stored in the record, and his TSSA certificate number is
  kept in a private record only the owner (and a general manager) can read. Is that enough? Must the TSSA number appear
  on the red-tag record or on a paper/PDF copy given to the customer, TSSA or an inspector? Is a TSSA certificate
  number personal information under PIPEDA that needs the worker's consent to store or show?
- Lawyer's answer:

**D15. The text of the company pledge** (added Dec 2026)
- Q: Every company must accept a pledge (the safety and confidentiality promise, see D6) when it is created. There is
  no text yet. Owner decision (Dec 16 2026): the lawyer writes or fixes the text, then the owner approves it; Claude may
  prepare a first draft for the lawyer. What must the pledge say (worker confidentiality, customer data, safety records
  are add-only, screenshots)? Who must accept it (the company owner only, or every worker on first sign-in)? Must a new
  version be accepted again?
- Our plan now: test companies use a clearly marked TEST text; no real company is created before the approved text.
- Lawyer's answer:

**D16. Invite records and sign-in limits: how long to keep them** (added Dec 2026)
- Q: An owner invites a worker by email. The server keeps the invite (the worker's name and email, who invited him,
  role, when it was used) and, to stop guessing of invite codes, short-lived counters keyed by a one-way hash of the
  email or internet address. How long may the invite records be kept after use or expiry? Is the hashed email / IP in
  the counters personal information? (Our plan: counters deleted after 2 days; invites kept until the lawyer answers.)
- Lawyer's answer:

**D17. The app lock is not encryption** (added Dec 2026)
- Q: The app requires a lock on every phone (6-digit passcode, Face ID / fingerprint only in between, passcode once a
  day). The lock protects the screen; it does not encrypt the copy of jobs kept on the phone for offline work. Someone
  who copies the browser's files from an unlocked or rooted phone could read that copy, and could try all 6-digit
  codes offline. Real protection is the server rules and the remote sign-out. Is this enough for customer and worker
  data under PIPEDA, and what must the app tell the business and the workers about it?
- Lawyer's answer:

**D18. Removing a worker and letting him come back** (added Dec 2026)
- Background: the owner can remove a worker (his access ends at once; his past work stays in the company's records
  with his name). A worker who comes back later joins again with a new one-time invite code. Research notes (not
  legal advice): no retention period was found in O. Reg. 212/01; O. Reg. 215/01 makes employers keep training
  records; the ESA guide says some employee records are kept 3 years after the employee stops working (vacation
  records may be longer).
- Q1: How long must the company keep a former technician's gas work records (red tags, readings, signatures), and
  must they stay with the company?
- Q2: Which records in the app (hours / punch in-out, expenses, pay-related data) fall under the ESA record rules,
  and for how long?
- Q3: For a provincially regulated Ontario contractor, which privacy law (if any) controls a FORMER worker's personal
  data (PIPEDA covers employee data only at federally regulated employers; it still covers customer data)?
- Q4: May (or must) a former worker get a copy of his own work records (e.g. to defend himself in a TSSA matter),
  when those records hold customer data?
- Q5: Must the worker be told before or when his access is cut? Is cutting access on the last day lawful during a
  notice period or a dispute? Does the ESA electronic-monitoring written policy (25+ employees) need to mention the
  removal log (who removed whom, when)?
- Q6: When a worker is removed, may the app delete the company's data kept on his personal phone? Must he agree to
  this in advance (e.g. in the pledge, D15)? See also C (lost phones), D12, D13.
- Q7 (added Dec 19): The owner chose to KEEP a paused/removed worker's unsent safety work (red tags, hazard reports)
  on his phone, hidden, so it can still reach the company if he comes back (a lost red tag is a safety risk). That
  work can hold customer data. Is keeping it on his personal phone allowed, and what must the agreement / pledge say?
- Lawyer's answer:

**D19. The technician's proof copy and the employment agreement** (added Dec 2026)
- Background (research notes, not legal advice; check each source): TSSA prosecutes individual gas technicians (e.g.
  a G2 fined $20,000 in Oct 2025 after a CO poisoning months after his job); the Limitations Act, 2002 has a 2-year
  basic and 15-year ultimate period; no Ontario private-sector privacy law giving a worker access to his records was
  found; Copyright Act s.13(3) gives the employer the work "in the absence of an agreement to the contrary"; a full
  copy with addresses and visit times works as a customer list and a location history (confidentiality /
  non-solicitation). Option the owner is weighing: a REDUCED proof copy given during employment, plus the company's
  written promise (in the employment agreement) to keep and produce the full original. See also D2, D18-Q4.
- Q1: Is a reduced copy (job number, record number, fingerprint/hash, customer initials, city, date, readings, photos of
  the equipment and tags only) enough proof for the technician, without the full original?
- Q2: Can the agreement bind the company to keep the full original for a set time (15 years?) and to give it, on his
  request, to him, his lawyer, TSSA, an insurer or a court? What if the company closes or stops using the app
  (keeping by the app provider / escrow)?
- Q3: Should the agreement give the technician a licence to keep and use his proof copy for his defence only? Does
  this conflict with confidentiality or non-solicitation clauses (non-competes are banned for most employees)?
- Q4: Must customers be told (privacy notice) that a reduced copy goes to the technician? Must photos that show house
  numbers, faces or licence plates be blurred or left out?
- Q5: Do O. Reg. 212/01 (reporting duties) or the written-notice duty for hazards mean the technician must keep his
  own copy of the reports / notices he gave?
- Q6: Is a time-stamped fingerprint receipt (RFC 3161) useful as evidence (Evidence Act s.34.1)?
- Q7: What must the employment agreement say so it is fair to both sides (what he gets and when, how long the
  originals are kept, how he asks for them later, how the company may use his records)?
- Owner's choice (Dec 19 2026), for the lawyer to check: option D above is the base the app supports; anything not
  covered by it is left to each company to decide (it may give more, or refuse). Q8: Is it lawful and fair that the
  company may refuse requests outside this base for any reason, and what must the agreement say about that?
- Lawyer's answer:

## E. Records as evidence

**E1. Can the app's records prove what happened?**
- Q: Records are never secretly deleted; edits keep a visible history (rule R26). Records made offline show both the
  time on the phone and the time they were sent (decision D6). Is this good enough as evidence for TSSA, insurance or a
  court? What should be added (for example signatures or fingerprints)?
- Lawyer's answer:

**E2. Answering a government or TSSA request**
- Q: When the government or TSSA asks about a job from years ago, who in the business may export the records? What may
  be given, and must the customer be told?
- Lawyer's answer:

**E3. Insurance**
- Q: Is the "initials only" approach, together with the access-note rules, enough for the business's insurance?
- Lawyer's answer:

**E4. Should the customer's paper say which safety checks were done? (owner question, Dec 2026)**
- Background: on each visit the technician does routine checks (for example a gas leak test, a CO check, venting
  check). The app records each check, its result and the time. Claude's plan: the invoice stays a money paper, and
  a separate "Work report" (sent with the invoice or on its own) lists the checks done and their results.
- Q1: Must the customer get a written list of the checks done (by law, TSSA or insurance)? Or is it only good practice?
- Q2: If a check is on the customer's paper and later something goes wrong, does that help or hurt the business?
  (It helps if the check was done; it hurts a lot if it was ticked but not really done.)
- Q3: Should the report say only "done / result", or also the numbers (pressures, CO ppm)? Should the customer sign it?
- Q4: How long must the business keep these reports?
- Lawyer's answer:

---

## F. Money records

**F1. Expenses and accounting**
- Q: How long must expense and accounting records in the app be kept for tax purposes? May the app delete them after
  that time?
- Lawyer's answer:

**F3. "Accountant pack" sent to an outside accountant (owner idea, Dec 2026)**
- Background: the app makes a summary file of the money records (invoices, payments, HST, expenses, receipt photos).
  The owner or a manager sends it to the company's outside licensed accountant.
- Q1: May customer names and addresses be in the file, or should they be cut down (e.g. invoice number + city only)?
  Does the company need a written agreement with the outside accountant (PIPEDA, service provider)?
- Q2: The file is made by software and not checked by a person. What warning must it carry, so SafeRoutine is not
  seen as giving accounting or tax advice?
- Q3: If the summary has a mistake because of the app, who is responsible: SafeRoutine, the company, or the accountant?
  What must the Terms say?
- Lawyer's answer:

---

**F2. Taking payments**
- Q: Technicians may take payments on site (cash, cheque, e-Transfer, card on the company's own terminal) and record
  them in the app; the office confirms them. Later the app may connect to one payment provider for "pay now" links.
  What must the Terms say (the app only records; the business is responsible for money taken)? Any rules for
  technicians holding cash, receipts, refunds, and card data (the app never stores card numbers)?
- Lawyer's answer:

---

## G. Inventory and refrigerant records (from the inventory research, Dec 2026)

Source: `../reports/Field service inventory features.md`. Our reading of O. Reg. 463/10 is NOT checked; the refrigerant
log will not be built until these are answered and the owner decides to add refrigeration (CODE-RULES R34).

**G1. Is our reading of O. Reg. 463/10 current and correct?**
- Q: We read the e-Laws text (file says "no amendments", saved 2011). Is it current? Does our reading hold: s. 23(1)
  records (refrigerant bought + seller, discharges + reason, date/worker/employer, work done, amounts used and
  recaptured), s. 23(3) leak-test notice with certificate number and expiry, s. 23(7) employer keeps 2 years, s. 25 refill
  only with a no-leak notice under 6 months old, s. 30 container deposit?
- Lawyer's answer:

---

**G2. How long to keep refrigerant records, and who keeps them?**
- Q: Ontario says 2 years (employer). The federal Halocarbon Regulations (federal systems, federal or First Nations land)
  appear to say 5 years (owner). Should the app keep 5 years for everyone? Who is legally responsible: employer,
  technician, or the equipment owner?
- Lawyer's answer:

---

**G3. Are app records and app-printed notices acceptable?**
- Q: Does a record kept in the app meet the duty to "promptly create records"? Is a leak-test notice printed from the app
  acceptable on the equipment?
- Lawyer's answer:

---

**G4. Technician certificate numbers**
- Q: Storing each technician's ODP certificate number and expiry (to print on notices and warn before expiry): is this
  personal information needing consent or special handling?
- Lawyer's answer:

---

**G5. Receipt photos**
- Q: Technicians may photograph supplier receipts for parts bought on a job. A receipt can show part of a card number or
  personal details. May we store these photos? Must we tell users to cover card digits, or blur them?
- Lawyer's answer:

---

**G6. HFOs**
- Q: Do pure HFO refrigerants (e.g. R-1234yf) count as "halocarbons" under O. Reg. 463/10?
- Lawyer's answer:

---

**G7. Other rules not researched**
- Q: Do other rules apply that we did not research, e.g. O. Reg. 347 (waste) for recovered refrigerant, or TSSA record
  duties for gas parts (CSA-certified components, gas valve serial numbers, CO alarms)?
- Lawyer's answer:

---

## Not for the lawyer (owner and TSSA / code questions — listed so nothing is lost)
- (Projects) Who must be told about an unsafe condition found in a condo unit: the resident (user), the property
  manager (owner), or both? Owner + TSSA question (O. Reg. 212/01 "user"), not for the lawyer.

These are decided by the owner against the codes, not by the lawyer:
- R13: check the code requirement that a red tag can only be removed after steps R1–R3.
- R16: the "removed by a TSSA inspector" option.
- R17: who may change the BTU rating while a red tag is open.
- R18: removing a red tag when the BTU rating can't be read clearly.
- Every rule in `../CODE-RULES.md` must be marked Approved by the owner.

## Change log
- 2026-12-19: D19 added (technician proof copy and the employment agreement; from the research).
- 2026-12-19: D18 added (removing a worker and letting him come back; from the offboarding research).
- 2026-12-16: D15 (pledge text), D16 (invite records and sign-in limits), D17 (app lock is not encryption) added.
- 2026-12-15: B17 added (optional AI reading of instrument photos).
- 2026-12-12: D14 added (worker's TSSA number on safety records).
- 2026-12-11: B9b note added (sign-in data location); B17, C5, C6, D12, D13 added (Architecture part 2: Google terms,
  office computer copy, Drive/OneDrive backup, departed worker accounts, worker email retention). The pledge click
  question is already D6.
- 2026-12-10: D8–D11 added (access log, watermark name, customer requests, log retention).
- 2026-12-10: D5 note added (Screenshots folder, owner can hide it from the manager).
- 2026-12-09: B13 note on what technicians, G3s and the accountant see of residents (P5).
- 2026-12-09: D7 added (employee technician using a private Personal workspace).
- 2026-12-09: B15 note changed (owner decision: a move between projects keeps the resident fields, also when the paying
  customer changes; cleared only on a move out of a project).
- 2026-12-09: B15 note added (P4 clears the resident fields when a move changes the paying customer).
- 2026-12-09: B16 added (unfinished "Add units" batch in browser storage).
- 2026-12-09: B15 added (moving a unit's job between paying customers; resident contacts when a project closes).
- 2026-12-09: F3 added (accountant pack).
- 2026-12-08: D5 (screenshots) and D6 (confidentiality pledge) added.
- 2026-12-08: D4 added (punch in / punch out, timesheets).
- 2026-12-08: B14 added (team managers on shared projects).
- 2026-12-08: B11–B13 added (Projects: resident contacts); TSSA "who to tell" question added to the owner list.
- 2026-12-07: A7 added (app name and icon, trademark).
- 2026-12-07: B9b added (data in Canada, Firebase).
- 2026-12-07: D3 added (team messages).
- 2026-12-06: G1–G7 added (inventory and refrigerant records, from the inventory research).
- 2026-12-06: F2 added (taking payments).
- 2026-12-05: B4 and B5 updated (address 24 h before the visit; red tag by photo).
- 2026-12-05: document created from the privacy research, Terms draft, offline plan, roadmap and owner decisions so far.
