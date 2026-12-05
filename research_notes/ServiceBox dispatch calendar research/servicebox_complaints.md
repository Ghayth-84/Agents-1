# ServiceBox (Jobbox Software Inc.) — user complaints, praise and gaps for SafeRoutine

Research date: 2026-12-05. Written in simple English. Arabic notes in brackets where a word may be hard.

---

## 1. Where the data came from (and how much to trust it)

| Source | What I read | Reviews with text | Dates |
|---|---|---|---|
| Capterra (one shared pool that also feeds Software Advice and GetApp) | All 7 pages of https://www.capterra.com/p/136363/ServiceBox/reviews/ (`?page=1..7`), read from the page data | **168** (165 Capterra, 2 Software Advice, 1 GetApp) | 2016-04 → 2025-11 |
| Capterra CA https://www.capterra.ca/reviews/136363/servicebox, Software Advice https://www.softwareadvice.com/field-service/servicebox-profile/reviews/, GetApp https://www.getapp.com/operations-management-software/a/servicebox/reviews/ | Opened. They show the **same 168-review total** (Software Advice data uses the same review IDs as Capterra), so I did not count them again | (same) | (same) |
| G2 https://www.g2.com/products/servicebox/reviews | Normal page is blocked by bot protection (403, also in headless Chrome). I read G2's public RSS feed instead: https://www.g2.com/products/servicebox/reviews.rss | **14** | 2021-06 → 2021-09 (all 2021) |
| App Store "ServiceBox Mobile" (id1210563375) | Canada and US "see all reviews" pages: https://apps.apple.com/ca/app/servicebox-mobile/id1210563375?see-all=reviews , https://apps.apple.com/us/app/servicebox-mobile/id1210563375?see-all=reviews | **13** with text (CA 3.7★ / 38 ratings; US 3.9★ / 8 ratings) | 2023-05 → 2026-09 |
| Google Play "ServiceBox" (com.jobboxsoft.serviceboxmobile) | https://play.google.com/store/apps/details?id=com.jobboxsoft.serviceboxmobile (3.7★, 35 reviews, 5K+ downloads). Review text pulled from Play's own review data feed | **22** with text | 2019-07 → 2026-08 |
| Vendor site + help center | getservicebox.com feature pages, learn.getservicebox.com articles, App Store / Play release notes | — | to check what was fixed |

**Total: 217 reviews with text.** Of the 168 Capterra-pool reviews, 19 have an empty "cons" box and about 12 more say "no complaints".

**Honest warnings about this sample:**
- **Paid / invited reviews.** 145 of 168 Capterra reviews say the reviewer got a **gift card**; 61 were marked "seller invite". (Arabic: مراجعات مدفوعة بهدية — they lean positive.) Average Capterra rating is 4.3/5 but only 1 review is below 3 stars.
- **Review "campaigns".** Reviews come in bursts (e.g. 21 in Sep-2020, 18 in Oct-2025, 16 in Apr-2018, 15 in May-2025, 14 in May-2017). The vendor asked customers to review at those times. The Play Store also has a burst on 25–29 June 2024.
- **Old reviews.** 93 of 168 Capterra reviews are from 2020 or earlier. Some old problems are now fixed (see "Fixed?" notes). The G2 reviews are all from 2021.
- **Counts below are my manual tagging** of each review. One review can be in more than one theme. Small numbers (2–5) are weak evidence.
- Quotes are copied exactly (spelling kept), shortened to ≤ ~15 words.

---

## 2. Complaint themes (most frequent first)

Severity key: **Blocks work** = the tech or office cannot finish the job / loses data. **Annoying** = slows people down every day. **Minor** = small wish.

### T1. "The mobile app is not a real app" — it just opens the website (web wrapper)
(Arabic: التطبيق يفتح موقع الويب فقط، ليس تطبيقاً حقيقياً)
- **Count:** 14 reviews (9 Capterra, 4 App Store, 1 Google Play). **Dates:** 2017-05 → 2026-09.
- **Quotes:**
  - "not even a proper app since it just opens a browser for your work" — App Store CA, Sep 2026, https://apps.apple.com/ca/app/servicebox-mobile/id1210563375?see-all=reviews
  - "you can't do anything with it without opening the webpage" — Capterra, 2024-09-10, https://www.capterra.com/p/136363/ServiceBox/reviews/
- **Severity:** Annoying (slows every job; with weak signal it can block work).
- **Fixed?** Partly. Vendor replies (Capterra, Aug-2025) said "a revamp of the app is in the development queue". App Store / Play release notes (Aug–Oct 2026) say Work Orders, Schedule and Alerts now run inside the app. But the vendor's own reply (Oct 2026) says "some advanced ServiceBox features still require secure browser access". So: **still a hybrid app.**

### T2. Slow, laggy, servers down
- **Count:** 23 (22 Capterra, 1 App Store). **Dates:** 2016-09 → 2026-09 (still in 2025: 6 reviews).
- **Quotes:**
  - "it has become very slow at times. Like the program has to wake itself up" — Capterra, 2025-10-27, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "Their servers will slow down and go down occasionally." — Capterra, 2025-08-18, same URL
- **Severity:** Annoying; downtime **blocks work** (everything is online, so when the server is down nobody can work — one 2025 reviewer: "Down times are not fun").
- **Fixed?** 2026 release notes claim "Work orders now load faster". No proof yet from users.

### T3. Bugs, crashes and glitches
- **Count:** 20 (15 Capterra, 4 Google Play, 1 G2). **Dates:** 2017-05 → 2025-10.
- **Quotes:**
  - "Sometimes need to restart app to upload photos. Laggy and crashes from time to time." — Capterra, 2025-10-06, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "The scheduler glitches sometimes ... it will glitch and move to a different date" — Capterra, 2018-03-29, same URL
  - "if we delete that invoice or parts ... it is not updated back to work order" — Capterra, 2025-10-27, same URL
- **Severity:** Annoying → Blocks work (crash during photo upload; invoice/work-order mismatch).

### T4. Scheduler / dispatch board is weak, cluttered, hard on a phone
- **Count:** 17 (15 Capterra, 2 App Store). **Dates:** 2016-09 → 2025-10.
- **Quotes:**
  - "The scheduling tool on mobile devices is not good ... looks very cluttered" — Capterra, 2024-11-22, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "its all mashed together on the day ... we also have a paper schedule" — Capterra, 2025-02-17, same URL
  - "work orders ... assigned to multiple techs. It would be great to have [appointments]" — Capterra, 2025-10-27, same URL
- Other points inside this theme: cannot zoom scheduler on iPhone (2020); map shows colours but not tech names (2020); office had to copy work orders into Outlook so staff could see the schedule (2018); "Scheduling takes way more time than it should" (2024); phone schedule always jumps back to "today" (App Store, 2024).
- **Severity:** Annoying (office time lost every day; some firms keep a paper backup).
- **Fixed?** Partly. (a) A per-technician column view already exists ("Dispatcher" mode — vendor reply 2025-02 and help article https://learn.getservicebox.com/mastering-the-scheduler-a-comprehensive-guide-to-efficient-work-order-and-event-management-user-guide). Users did not find it, so this is also a **discoverability** problem. (b) "Group" scheduling must be requested from support (same help article). (c) Vendor said in Oct-2025 "We are about to complete an update specifically for the scheduler". (d) 2026 app notes: "New Schedule experience with swiping, weekly navigation, and date selection". The mobile schedule shows only the **current week** offline.

### T5. Phone screens: small text, small buttons, too many taps, bad navigation
- **Count:** 13 (10 Capterra, 1 Google Play, 1 G2, 1 App Store). **Dates:** 2017-05 → 2025-10.
- **Quotes:**
  - "buttons are so small I accidentally hit the wrong buttons, more time wasted" — Capterra, 2024-09-11, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "Font is small and makes it difficult to read." — Capterra, 2025-05-27, same URL
  - "it makes everything small on the app ... too much clicking" — Google Play, 2024-06-26, https://play.google.com/store/apps/details?id=com.jobboxsoft.serviceboxmobile
- Related (desktop navigation, 6 more: 2016–2021): hard to find where to change client info, clumsy tabs, browser Back button does not work (G2, 2021-08-27, https://www.g2.com/products/servicebox/reviews/servicebox-review-4971232).
- **Severity:** Annoying.
- **Fixed?** Partly: 2026 app notes say "Choose your preferred page when the app starts" and a refreshed layout. Vendor in 2024 said: "I can't guarantee the buttons will get bigger".

### T6. Photos and attachments
- **Count:** 15 (13 Capterra, 2 G2). **Dates:** 2016-09 → 2025-10.
- **Quotes:**
  - "doesn't allow you to look at the pictures of equipment that you've saved to a jobsite" — Capterra, 2025-10-24, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "add many, (8+) photo attachments ... the software will stay stuck" — G2, 2021-09-07, https://www.g2.com/products/servicebox/reviews/servicebox-review-4992081
- Other: photo quality low (2025); attachment saved to job site no matter which tab (2025); some uploaded images lost (2025); upload one photo at a time (2020); file size limit (2022).
- **Severity:** Annoying; lost photos **block** proof of work.

### T7. Inventory and entering materials is slow / weak
- **Count:** 11 (10 Capterra, 1 App Store) + 2 about purchase orders (Capterra 2024, G2 2021). **Dates:** 2018-04 → 2025-10.
- **Quotes:**
  - "A piece of paper and a pen is 100 times quicker" (adding material) — App Store CA, 2024-11-25, https://apps.apple.com/ca/app/servicebox-mobile/id1210563375?see-all=reviews
  - "Entering material from inventory isn't very efficient for big jobs." — Capterra, 2018-04-03, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "No inventory control to manage products sold" — Capterra, 2025-10-27, same URL
- **Severity:** Annoying.
- **Fixed?** Partly. Inventory module released Feb-2020 as "Beta" (https://www.getservicebox.com/post/servicebox-features-release-inventory-version-8); complaints continue in 2024–2025.

### T8. Reports weak, no KPI dashboard
- **Count:** 10 (9 Capterra, 1 Software Advice). **Dates:** 2017-05 → 2025-11.
- **Quotes:**
  - "I'd like to see a dashboard with some KPI's or custom metrics." — Capterra, 2025-08-13, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "run a simple hours report for a whole customer is not possible" — Software Advice (in Capterra pool), 2023-02-28, same URL
- **Severity:** Annoying (owner cannot see the business).
- **Fixed?** No. Vendor reply Aug-2025: KPI dashboard is "not in the coming generation of new features".

### T9. Support: slow, no live / phone / after-hours help
- **Count:** 10 (8 Capterra pool, 2 Google Play). **Dates:** 2018-04 → 2025-11.
- **Quotes:**
  - "There is no 24/7 Support ... your bussiness stops and you have to wait" — Google Play, 2025-05-29, https://play.google.com/store/apps/details?id=com.jobboxsoft.serviceboxmobile
  - "once a ticket is submitted, there is no real time help" — Capterra, 2022-12-22, https://www.capterra.com/p/136363/ServiceBox/reviews/
- **Severity:** Blocks work when the system is down.
- **Note:** This conflicts with the **#1 praise** (support is friendly). Both are true: support is kind but ticket/email based and business-hours only.

### T10. No offline mode (needs cell signal)
(Arabic: لا يعمل بدون إنترنت)
- **Count:** 9 (8 Capterra, 1 Google Play). **Dates:** 2016-11 → 2025-08.
- **Quotes:**
  - "if you have no internet or cell coverage you won't be able to do anything" — Capterra, 2025-08-14, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "It's not easy to use. Doesn't work offline. Constantly crashes." — Google Play, 2024-09-13, https://play.google.com/store/apps/details?id=com.jobboxsoft.serviceboxmobile
- **Severity:** **Blocks work** (basements, mechanical rooms, rural sites — normal places for gas/HVAC techs).
- **Fixed?** **Only read-only.** Offline mode shipped in the 2026 app (release notes Aug–Oct 2026; help article https://learn.getservicebox.com/servicebox-mobile-app-release). The vendor's own page says: "It is not a full offline work-order completion workflow; online-only actions are unavailable" (https://www.getservicebox.com/features/offline-mode-field-service-app). Offline you can **view** saved work orders, the current week's schedule and saved signatures — you **cannot** check in/out, add time, materials, photos or finish the job. One App Store user (Aug 2026) praised it: "Offline mode is smooth".

### T11. Search is unreliable
- **Count:** 9 Capterra. **Dates:** 2016-09 → 2025-10.
- **Quotes:**
  - "The search feature is unreliable because of how the keywords are sorted." — Capterra, 2021-08-09, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "more filter options when searching, such as dates, relevance, Quotes and Work Orders" — Capterra, 2025-05-27, same URL
- **Severity:** Annoying.
- **Fixed?** Partly: vendor said in 2020 that search now finds customers by phone, email, name, company, account number.

### T12. Accounting sync and payments (QuickBooks / Sage)
- **Count:** 9 (7 Capterra, 2 G2). **Dates:** 2018-04 → 2025-11.
- **Quotes:**
  - "Struggled with the online payment portal." — Capterra, 2025-11-12, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "unable to do up invoices to clients for a week" (after a Sage update) — Capterra, 2020-10-08, same URL
- **Severity:** Blocks work (billing stops) in the worst cases; usually annoying.
- **Note:** Accounting sync (especially **Sage 50 Canada**) is also a top **praise**.

### T13. Data loss: no auto-save / no "save?" warning
- **Count:** 8 (6 Capterra pool, 1 Software Advice, 1 Google Play). **Dates:** 2018-04 → 2024-06 (mostly 2018–2019).
- **Quotes:**
  - "if you leave a work order without hitting the save button it deletes it" — Software Advice, 2019-06-20, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "an employee receiving a phone call during checkout wiping out their data" — Software Advice, 2023-02-28, same URL
  - "sometimes info gets duplicated or deleted ... if you have a weak signal" — Google Play, 2024-06-26, https://play.google.com/store/apps/details?id=com.jobboxsoft.serviceboxmobile
- **Severity:** **Blocks work** (lost job records).
- **Fixed?** Unclear. The help center has an article about notes that **disappear** when two people edit the same work order at once; the fix offered is a workaround ("use the Work Notes tab"), not a code fix: https://learn.getservicebox.com/understanding-and-resolving-disappearing-notes-issue-in-work-orders

### T14. Hard to learn / too big for small shops / typing on a phone is slow
- **Count:** 12 (10 Capterra, 2 G2). **Dates:** 2020-09 → 2025-10.
- **Quotes:**
  - "It is really larger and more complicated than we need!" — Capterra, 2020-10-05, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "getting used to typing out on a phone can be difficult ... I can write faster" — Capterra, 2025-05-23, same URL
  - "took the better part of the first year to integrate" — G2, 2021-09-23, https://www.g2.com/products/servicebox/reviews/servicebox-review-5018340
- **Severity:** Minor → annoying.

### T15. Logged out / login problems
- **Count:** 8 (4 Capterra, 2 Google Play, 2 App Store). **Dates:** 2016-12 → 2026-09.
- **Quotes:**
  - "Signs me out at least 2 times a day. Poorly optimized for Android" — Google Play, 2022-01-21, https://play.google.com/store/apps/details?id=com.jobboxsoft.serviceboxmobile
  - "Logs me out 1 or 2 times per week" — Capterra, 2025-08-13, https://www.capterra.com/p/136363/ServiceBox/reviews/
- **Severity:** Annoying.
- **Fixed?** Vendor made a 2-week login the default (https://learn.getservicebox.com/understanding-the-new-remember-me-feature, undated) and 2026 notes claim "session stability". A Sep-2026 App Store review still says "kicks you out for no reason".

### T16. Invoice / quote / work-order layout cannot be customized
- **Count:** 8 (7 Capterra, 1 G2). **Dates:** 2020-09 → 2025-10.
- **Quotes:**
  - "Lack of templates to customize the layout for invoices." — Capterra, 2020-10-01, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "zipcode not printed on work orders" — Capterra, 2025-10-27, same URL
- Also: cannot send a "receipt" (only "invoice") after payment (G2, 2021); quote email shows all material breakdown (2025); cannot remove the work-order PDF from an email (2024).
- **Severity:** Annoying (looks unprofessional to the customer).

### T17. Timesheets / time entry
- **Count:** 7 Capterra (+1 Play clock-out glitch, 2024-06-14). **Dates:** 2017-05 → 2025-10.
- **Quotes:**
  - "the single scroll box can be cumbersome on longer jobs" — Capterra, 2025-05-23, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "once it's on there time sheet they can change it" — Capterra, 2018-04-04, same URL
- **Severity:** Annoying (payroll mistakes).

### T18. Job history, equipment notes and job-site data are hard to reach
- **Count:** 7 (6 Capterra, 1 G2). **Dates:** 2018-03 → 2025-10.
- **Quotes:**
  - "You can't look back at workorders that have been invoiced as a tech" — Capterra, 2024-11-19, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "Sometime hard to find notes on specific equipment" — Capterra, 2024-11-22, same URL
- Also: job site is tied to one customer, so the same address is typed again for each contractor (2020); map link opened the bill-to address instead of the job site (2020; G2 2021 says it was **fixed**).
- **Severity:** Annoying (tech arrives "blind").

### T19. Price increases / user tiers
- **Count:** 6 Capterra. **Dates:** 2017-02 → 2025-08.
- **Quotes:**
  - "the latest price increase has us shopping" — Capterra, 2025-08-28, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "would be nice if we could pay by exact number of users and not 'up to'" — Capterra, 2024-11-22, same URL
- **Severity:** Annoying (churn risk — a chance for SafeRoutine).
- Vendor (2025): "The recent price adjustment was made to better align our legacy plans".

### T20. User permissions, no audit trail, accidental deletes
- **Count:** 5 Capterra. **Dates:** 2018-04 → 2025-05.
- **Quotes:**
  - "There is no audit trail captured." — Capterra, 2024-09-16, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "default settings ... allow for basic user tiers to delete clients, job sites, and work orders" — Capterra, 2020-09-25, same URL
- **Severity:** Annoying → blocks (deleted records). **Very important for a gas-safety app** where records may be needed as proof.

### T21. Customer communication (emails, reminders, statements)
- **Count:** 5 Capterra. **Dates:** 2018-03 → 2025-11.
- **Quotes:**
  - "emails sent out end up in spam for a lot of our existing clients" — Capterra, 2025-08-28, https://www.capterra.com/p/136363/ServiceBox/reviews/
  - "more automations, like follow ups on invoices" — Capterra, 2025-11-12, same URL
- **Severity:** Annoying (late payments).
- **Fixed?** Appointment reminders: a 2021 G2 review praises "service reminders", and the help center has day-before notifications with a quiet-hours window (https://learn.getservicebox.com/day-before-notification-enhancement-feature). So the 2018 reminder wish is fixed.

### T22. Too many / sticky notifications and alerts
- **Count:** 4 Capterra. **Dates:** 2018-03 → 2025-10.
- **Quote:** "the amount of notifications tends to lead me to ignoring them all together" — Capterra, 2025-10-24, https://www.capterra.com/p/136363/ServiceBox/reviews/
- **Severity:** Annoying (a real safety alert could be missed).
- **Fixed?** Partly: 2026 notes "Redesigned Alerts with categories, filters".

### Smaller repeated themes (2–3 reviews each)
| Theme | Count | Dates | Short quote (source, date) | Severity |
|---|---|---|---|---|
| Android much worse than iPhone | 3 (1 Capterra, 2 Play) | 2020-10 → 2023-07 | "Doesn't work so great for android." (Capterra, 2020-10-05) | Annoying |
| Customer signature problems | 3 Capterra | 2025-05 → 2025-10 | "on PC you lose the ability to sign forms without ... pad" (2025-10-24) | Annoying |
| Recurring work orders / PM not robust | 3 Capterra | 2020-10 → 2025-08 | "It has PM feature but is not very robust." (2025-08-14) | Annoying |
| Can't make a quick invoice without a work order (counter sale) | 2 (Capterra 2024-11-21, G2 2021-09-07) | 2021 → 2024 | "having to create a work order for an over the counter sale" | Annoying |
| Purchase orders weak | 2 (Capterra 2024-11-21, G2 2021-06-15) | 2021 → 2024 | "Integration with PO. Does not work well." | Minor |

### Single mentions (only 1 review each — weak evidence)
- **Daily safety paperwork** should be part of the work order or timesheet (Capterra, 2020-09-28). ← very relevant for gas/HVAC.
- Commission tracking (2025-10-24). Show **profit %** while pricing an invoice (2025-08-28). Sales tracking / CRM weak (2025-08-14).
- Customer finger-signature on phone (2025-10-31). Open work-order attachments while in the invoice stage (2025-08-28).
- Copy a quote to several contractors and keep the same job site (2020-09-25). Folders per job site (2020-10-05).
- Map: see **which tech is near me** by name, not only colour (2020-10-05).
- Send customer **statements** with a chosen date (2025-10-27). Know when a customer **opened** an invoice (2020-10-16).
- Collapse work orders on mobile (2024-09-10). Search bar should clear itself (2025-10-27). Sort units alphabetically (2025-05-29).
- "Are you sure?" before delete (2025-05-23). Excel export of reports, not only PDF (2017-05-17).
- Updates done during working hours (2018-04-04). No in-person / on-site onboarding in other provinces (2024).
- Hours shown as decimals not hh:mm (2020-09-28). Sales tax rates pulled from QuickBooks (2022-10-07).

---

## 3. What users PRAISE (keep these strengths)

Approximate counts = keyword search over the 168 Capterra "pros" + "overall" texts (rough, not exact).

| Strength | Approx. reviews | Dates | Example quote |
|---|---|---|---|
| **Easy to use / quick to learn** | ~69 | 2016 → 2025 | "Very easy to use and when writing work orders very simple." (Capterra, 2025-05-23) |
| **Friendly, responsive support & onboarding** | ~30 (+ several Play/G2) | 2016 → 2025 | "Customer support is A++" (Capterra, 2025-10-06) |
| **One flow: quote → work order → invoice** (no re-typing) | ~21 | 2017 → 2025 | "Quotes can be converted to workorders then to an invoice" (Capterra, 2025-08-18) |
| **Accounting sync** (QuickBooks Online/Desktop, **Sage 50 Canada**) | ~24 | 2016 → 2025 | "they fully integrate with Sage 50 Canada. No other software ... does it" (Capterra, 2025-08-12/18) |
| **Timesheet fills itself from work-order time / check-in-out** | ~22 | 2016 → 2025 | "As you add time to work orders automatically creates your timesheet." (Capterra, 2024-11-19) |
| **Job / equipment history and shared notes** | ~16 | 2016 → 2025 | "I can see what has been done so I don't have to go into a job blind" (Capterra, 2018-04-04) |
| **Photos attached to job, site, unit** | ~23 | 2016 → 2025 | "link notes or photos to customers, sites, a work order, or ... equipment" (Google Play, 2024-06-26) |
| **Paperless** | ~19 | 2017 → 2025 | "No more paper to file and mail out" (Capterra, 2025-08-28) |
| **Scheduling basics / drag-and-drop** | ~33 mention scheduling (mixed) | 2016 → 2025 | "The scheduling option to drag and drop are nice." (Capterra, 2025-10-27) |
| **Customizable checklists / forms** | ~14 | 2017 → 2025 | "adjust the look of each work order ... refrigerant recovery amounts" (Capterra, 2025-05-23) |
| **Price / value; Canadian company, Canadian taxes** | ~12 price, 5 Canada | 2017 → 2025 | "Canadian based and Canadian pricing, Value for money." (Capterra, 2025-08-14) |

Important: one 2024 reviewer switched **from Jobber** and liked Jobber better; another (G2 2021) said ServiceBox was "cheaper by tens of thousands of dollars". ServiceBox wins on **price, Canadian accounting and kind support**, and loses on **the field-tech mobile experience**.

---

## 4. Gaps SafeRoutine should fill (ranked)

Ranking = how often + how bad + how much it matters to Ontario gas/HVAC/plumbing/electrical techs + whether ServiceBox still has the problem in 2026.

### (a) Repeated complaints (≥ 2 reviews)

1. **True offline work completion** (T10, T13; 9 + 8 reviews; still only read-only offline in 2026) — Let the tech check in/out, enter time, materials, photos, checklist and customer signature with **no signal**, then sync safely later, with clear "not synced yet" markers and no duplicates.
2. **Never lose data** (T13, T3; data loss 8, bugs 20) — Auto-save every field as you type (draft), survive a phone call / app switch, and warn before leaving unsaved work.
3. **A real phone-first app for techs** (T1, T5; 14 + 13 reviews) — Big buttons and text (gloves, dark basements), few taps, opens on "My next job", no browser hand-off.
4. **Fast and reliable** (T2, T15; 23 + 8 reviews) — Quick load on weak signal; no surprise logouts during a job; never update during working hours.
5. **Clear dispatch board** (T4; 17 reviews) — Per-tech columns by default (not hidden in a toggle), multi-tech jobs with separate appointments per tech, a phone-friendly week view, and the map showing tech names.
6. **Fast materials entry** (T7; 11 reviews) — Trade "pick lists" (e.g. fittings by type) with +/- quantity, recent/favourite parts, no scrolling back to the top after each item.
7. **Photos that work** (T6; 15 reviews) — Multi-photo upload, good quality, queue uploads offline, photos visible on the equipment/unit and on the report.
8. **Job and equipment history in the tech's hand** (T18; 7 reviews) — Show past work orders (even invoiced ones), unit notes and photos at the job site; keep job site separate from the billing customer.
9. **Audit trail and safe permissions** (T20; 5 reviews) — Log every change (who, what, when), lock signed records, stop basic users from deleting; this also supports safety-record proof. (Which records must be kept and for how long is a code question — mark "Not checked" until verified against TSSA / CSA B149.1 sources.)
10. **Simple owner dashboard** (T8; 10 reviews; ServiceBox says not coming soon) — Basic KPIs: jobs done, hours per customer/site, sales per tech, unpaid invoices.
11. **Support you can reach when stopped** (T9; 10 reviews) — In-app help, status page, and a fast path when the system is down. Keep ServiceBox's strength of friendly, human support.
12. **Professional customer documents** (T16; 8 reviews) — Editable invoice/quote/work-order templates, full address, "receipt" after payment.
13. **Good search** (T11; 9 reviews) — Search all fields (phone, address, unit serial, WO number) with filters by date and type.
14. **Easy onboarding for small shops** (T14; 12 reviews) — Simple mode for 1–5 person companies; hide advanced features; voice-to-text for notes.
15. **Timesheets that are fair and easy** (T17; 7 reviews) — Sort newest first, hh:mm, only the assigned tech or admin can edit time, with a change log.
16. **Fewer, smarter notifications** (T22; 4 reviews) — Let each user choose; keep safety-critical alerts separate so they are not ignored.
17. **Customer messages that arrive** (T21; 5 reviews) — Good email deliverability (proper sending domain), invoice reminders, statements.
18. **Equal Android quality** (3 reviews) — Test on Android phones and tablets, not only iPhone.
19. **Easy customer signature** (3 reviews) — Finger-signature on phone/tablet; desktop signing without a pad.
20. **Strong recurring / preventive-maintenance jobs** (3 reviews) — Easy to edit one visit or the whole series; seasonal furnace/AC maintenance reminders.
21. **Quick invoice without a full work order** (2 reviews) — For counter sales or small one-person jobs.
22. **Simple, fair pricing** (T19; 6 reviews) — Per-user pricing, no big tier jumps, no surprise increases for loyal customers.
23. **Canadian accounting sync** (T12; 9 complaints but also big praise) — If SafeRoutine adds accounting, Sage 50 Canada + QuickBooks with Canadian tax is what this market values; a bad sync blocks billing, so test it hard.

### (b) Single mentions (1 review — weak evidence, but some fit SafeRoutine well)

1. **Daily safety paperwork inside the work order / timesheet** — Strong fit for gas trades (safety checklists, hazard notes). Only 1 review, but it matches SafeRoutine's purpose.
2. **Profit % while pricing an invoice** — Show margin, not only dollars.
3. **Commission tracking** for techs/sales.
4. **"Who is near me" map with names** — Helps send the closest tech.
5. **Copy a quote to several contractors, same job site.**
6. **Open work-order attachments from the invoice screen.**
7. **"Are you sure?" before deleting.**
8. **Customer statements with a chosen date; "invoice opened" tracking.**
9. **Excel export of all reports.**
10. **Search bar clears itself; sort units A→Z; collapse lists on mobile.**

---

## 5. What I could not do / limits

- **G2 web page was blocked** (403 bot protection, also in headless Chrome). I used G2's RSS feed, which gave only the 14 newest reviews visible there, all from 2021. G2 says 14 reviews total in older notes, so this is likely complete, but I could not confirm the G2 rating on the live page.
- **Google Play:** I read 22 reviews with text from Play's review data feed (35 ratings exist; the rest have no text or were not returned).
- **App Store:** Apple shows only a sample of reviews per country. I read Canada and US only.
- Capterra CA / Software Advice / GetApp were opened but show the same 168-review pool, so they were not counted twice. Other country sites (Capterra AU/UK etc.) were not read.
- Dates with no year on the App Store ("Sep 24", "Aug 26", "Aug 24") are treated as **2026** because Google Play shows the same app update on "Oct 19, 2026".
- Counts are my manual tagging; another person might tag a few reviews differently (±1–2 per theme).
- "Fixed?" notes rely on vendor claims (release notes, help center, vendor replies). I did not test ServiceBox myself.
