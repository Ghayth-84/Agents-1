# Competitor Dispatch Calendar / Dispatch Board UX (ServiceTitan, Jobber, Housecall Pro, simPRO, FieldEdge, Service Fusion, Workiz)

> **Method note (read first):** In this cloud session, direct page fetching was blocked for the vendor help sites (help.servicetitan.com, help.getjobber.com, help.housecallpro.com all failed with "host not allowed"). Every finding below comes from **web-search result summaries and excerpts** of the cited pages, not from a full reading of each page. Details may be incomplete or out of context. Before using any finding in a design decision, open the cited page and check it. Research date: 2026-12-04. Most sources are dated 2025–2026 where a date was visible; many help pages show no date. No Reddit threads came up in search, and no YouTube walkthroughs were reviewed.

## 1. Calendar views, how technicians are shown, time navigation, slot granularity

### Takeaway
All products give a day view and a week view, and most add month and map views. The common "dispatch board" pattern is **one row ("lane") per technician on a horizontal timeline** (ServiceTitan, Service Fusion, Jobber's optional horizontal day view, Housecall Pro's dispatch view) or **one column per technician** in a vertical day view (Jobber, Housecall Pro "view by employee"). Colour per technician is standard. I found **no source** on hour-slot granularity (15/30/60 min) or how far ahead you can navigate for any product.

### Cited Findings
**ServiceTitan**
- Has a "new Daily and Weekly Dispatch Board"; technicians appear with a timeline you drop jobs onto ("Click the spot on a technician's timeline where you want that job to land") — [ServiceTitan: Use the new Daily and Weekly Dispatch Board](https://help.servicetitan.com/docs/use-the-new-daily-and-weekly-dispatch-board); [ServiceTitan release note: move the jobs tray onto the dispatch board](https://help.servicetitan.com/release-hub/docs/move-the-jobs-tray-onto-the-dispatch-board-to-speed-up-scheduling.md)
- Non-job events (e.g. breaks, training) are managed on the Daily board — [ServiceTitan: new Daily and Weekly Dispatch Board](https://help.servicetitan.com/docs/use-the-new-daily-and-weekly-dispatch-board)
- The Daily board can show each job's arrival window — [ServiceTitan: Dispatch Settings Reference Guide](https://help.servicetitan.com/v1/docs/dispatch-pro-settings-reference-guide-in-servicetitan-max)
- Technician zones can be shown on the board (needs account configuration) — [ServiceTitan: Dispatching docs](https://help.servicetitan.com/docs/dispatching.md)

**Jobber**
- New schedule has Month, Week and Day views, plus a map panel that sits beside whichever view is chosen — [Jobber: Schedule Overview (New Schedule)](https://help.getjobber.com/en/articles/schedule-overview-new-schedule/); [Jobber: New Schedule](https://help.getjobber.com/en/articles/new-schedule/)
- Day view: each team member has a dedicated column (vertical layout); a "Shift day horizontal" option arranges the day horizontally with team-member names and "Unassigned" in a column on the left — [Jobber: Day View (New Schedule)](https://help.getjobber.com/en/articles/day-view-of-the-schedule-new-schedule/)
- Colour: each team member's appointments use the calendar colour set in schedule settings; with no colour set, visits are green, tasks blue, events yellow; map pins use the same colours — [Jobber: Schedule Overview (New Schedule)](https://help.getjobber.com/hc/en-us/articles/36628696269975-Schedule-Overview-New-Schedule)
- Overlapping appointments can be displayed "Nested" or "Stacked" (setting) — [Jobber: Schedule Overview (New Schedule)](https://help.getjobber.com/hc/en-us/articles/36628696269975-Schedule-Overview-New-Schedule)
- Jobber has both "legacy" and "new" schedule help articles; behaviour differs between them — [Jobber: Month & Week View (Legacy)](https://help.getjobber.com/hc/en-us/articles/115009164267-Month-Week-View-Legacy-Schedule); [Jobber product update: New Schedule](https://productupdates.getjobber.com/122937-new-schedule-more-customization-plus-tools-you-already-rely-on)

**Housecall Pro**
- "Dispatch" calendar mode shows a more granular per-team-member view; each technician has a colour, to spot overlaps and empty slots — [Workyard: Housecall Pro review](https://www.workyard.com/compare/housecall-pro-review) (third-party)
- "View by employee" on Day, Week and Mon–Fri views puts each employee in their own column; limited to 15 employees (source ~14 months old at search time) — [Housecall Pro: Employee schedule view](https://www.housecallpro.com/resources/employee-schedule-view/); [Housecall Pro help: employee schedule view](https://help.housecallpro.com/en/articles/5909623-employee-schedule-view)
- "Unassigned" always appears first as a column in Dispatch / View-by-employee views; employee order can be changed by dragging handles, then "Save order" — [Housecall Pro help: Reordering employees in the calendar](https://help.housecallpro.com/en/articles/1020303-reordering-employees-in-the-calendar)
- Calendar can be colour-coded by employee or by zip code — [Housecall Pro: Scheduling software](https://www.housecallpro.com/features/scheduling-software/)
- Newer route-based views exist (2026 article) — [Housecall Pro help: Getting started with routes](https://help.housecallpro.com/en/articles/13871869-getting-started-with-routes-in-housecall-pro)

**simPRO**
- Views: day, week, month and "projects" (also "manual" view per one summary) — [simPRO: Scheduling software (AU)](https://www.simprogroup.com/au/features/scheduling-software); [simPRO: Scheduling software](https://www.simprogroup.com/features/scheduling-software)
- Job status colour-coding on the calendar — [simPRO: Fleet tracking page](https://www.simprogroup.com/features/fleet-tracking)
- A simPRO video covers scheduling resources in Week View — [Vimeo: Simpro Premium – How to Schedule in Week View](https://vimeo.com/317177425) (older video, date unclear)

**FieldEdge**
- Dispatch board shows technician schedules, current location and work order info (third-party description) — [Connecteam: FieldEdge review](https://connecteam.com/reviews/fieldedge/); [FieldEdge: Scheduling and Dispatching](https://fieldedge.com/field-service-software/scheduling-and-dispatching/)

**Service Fusion / Workiz**
- Service Fusion: horizontal timeline with technicians listed vertically; calendar and dispatch board are on separate tabs — [FieldCamp: Service Fusion review](https://fieldcamp.ai/reviews/service-fusion/) (competitor site)
- Workiz: Day, Week, Month, Timeline and Timeline Week views — [TradeGarden: Workiz review 2026](https://tradegarden.com/software/workiz/) (third-party)

### Inferences
- Two layouts dominate: technician **rows on a horizontal timeline** (dispatch-board style, good for many techs) and technician **columns in a vertical day grid** (calendar style, gets cramped — HCP caps it at 15 employees).
- A pinned "Unassigned" lane/column at the top/left is a common pattern (Jobber, HCP).
- Offering both layouts (Jobber's horizontal toggle) suggests no single layout suits all team sizes.

### Gaps
- Hour-slot granularity (15/30/60 min) and zoom: no source found for any product.
- How far forward/back users can navigate: no source found.
- FieldEdge view list (day/week/month/map): not confirmed by any source found.

## 2. Drag-and-drop behaviour

### Takeaway
Moving jobs between times and technicians by dragging is universal. An unassigned/unscheduled side panel that you drag onto the calendar is common (ServiceTitan Job Tray, Jobber drawer/panel, Service Fusion unscheduled pool). Resize-to-change-duration is documented for Jobber and Workiz. ServiceTitan adds a non-drag "click-to-drop" alternative and prompts to adjust the arrival window after a move. "Drag on empty time to create a job" was **not** confirmed for any product.

### Cited Findings
- **ServiceTitan:** drag any appointment in the Job Tray "Unassigned" tab onto a technician to schedule and assign; a "Holding Area" tab also holds unassigned jobs to drag; dragging a job bubble to another technician reassigns it — [ServiceTitan: Job Tray on the new Daily and Weekly Dispatch Board](https://help.servicetitan.com/docs/use-the-job-tray-on-the-new-daily-and-weekly-dispatch-board); [ServiceTitan: Use the Daily Dispatch Board](https://help.servicetitan.com/docs/use-the-daily-dispatch-board)
- **ServiceTitan:** "Click-to-drop" — select a job in the tray, then click the spot on a technician's timeline (no dragging needed) — [ServiceTitan release note: jobs tray on the dispatch board](https://help.servicetitan.com/release-hub/docs/move-the-jobs-tray-onto-the-dispatch-board-to-speed-up-scheduling.md)
- **ServiceTitan:** moving a job to a new time (drag or click-to-drop) on Weekly/new Daily boards prompts the dispatcher to adjust the arrival window; dispatchers can set what happens when a job moves outside its window (default: ask every time) — [ServiceTitan: dispatch board experience enhancements](https://help.servicetitan.com/release-hub/docs/improve-dispatching-workflows-with-dispatch-board-experience-enhancements.md); [ServiceTitan: Dispatch Settings Reference](https://help.servicetitan.com/v1/docs/dispatch-pro-settings-reference-guide-in-servicetitan-max)
- **ServiceTitan:** right-click context menus on jobs and technicians (e.g. "Optimize Technician Route" with Dispatch Pro) — [ServiceTitan: job context menu items](https://help.servicetitan.com/release-hub/docs/use-dispatch-board-job-context-menu-items-dispatch-pro-schedule-assistant)
- **Jobber (legacy):** unscheduled items in a side drawer on month/week views, drag to a date; in day view, expand the unassigned drawer and drag a visit onto a user's row — [Jobber: Month & Week View (Legacy)](https://help.getjobber.com/es/articles/month-week-view-legacy-schedule/); [Jobber: Day View (Legacy)](https://help.getjobber.com/es/articles/day-view-legacy-schedule/)
- **Jobber (new):** drag from the unscheduled panel onto a day to schedule, drag back to the panel to unschedule; drag an appointment's edge to lengthen/shorten — [Jobber: Schedule Overview (New Schedule)](https://help.getjobber.com/en/articles/schedule-overview-new-schedule/) (via search summary; a second search could not re-confirm the resize detail — **verify**)
- **Jobber marketing page** on the drag-and-drop calendar — [Jobber: Drag & drop calendar](https://www.getjobber.com/features/drag-drop-calendar/)
- **Housecall Pro:** dragging a job slot to another employee swaps the assignee; dragging the job slots changes time for all assigned employees — [Housecall Pro help: Schedule page overview](https://help.housecallpro.com/en/articles/6367496-schedule-page-overview)
- **Housecall Pro (conflict between sources):** a 2026 routes article says drag-and-drop is **disabled** in "View by Employee" (Day/Week/Mon–Fri) and that drag between routes works in route-based views — [Housecall Pro help: Getting started with routes](https://help.housecallpro.com/en/articles/13871869-getting-started-with-routes-in-housecall-pro); older articles describe dragging between employees — [Housecall Pro help: employee schedule view](https://help.housecallpro.com/en/articles/5909623-employee-schedule-view)
- **Housecall Pro:** bulk actions — select up to 15 jobs/estimates/events and reschedule or change assignees at once; for a recurring job only that occurrence moves — [Housecall Pro help: Bulk actions on the calendar](https://help.housecallpro.com/en/articles/13907740-bulk-actions-on-the-calendar)
- **simPRO:** drag and drop to change time, date or field staff on a job — [simPRO: Scheduling software (AU)](https://www.simprogroup.com/au/features/scheduling-software)
- **simPRO:** "AI Scheduler" next to the live schedule suggests ranked jobs and best-match technicians with a confidence score; Accept/Dismiss; suggestions are proposals, not changes — [simPRO: AI Scheduler](https://www.simprogroup.com/features/ai-scheduler)
- **FieldEdge:** drag-and-drop interface for scheduling and reassigning (marketing) — [FieldEdge: Dispatch Board benefits](https://fieldedge.com/?p=15150)
- **Service Fusion:** drag-and-drop scheduling plus an unscheduled job pool — [Service Fusion: Field Service Scheduling Software](https://www.servicefusion.com/field-service-scheduling-software)
- **Workiz:** drag-and-drop rescheduling with visual duration handles — [TradeGarden: Workiz review](https://tradegarden.com/software/workiz/)

**Multi-tech jobs**
- Housecall Pro: more than one technician can be assigned to one job; each tech gets their own job slot on the calendar — [Housecall Pro: Scheduling software](https://www.housecallpro.com/features/scheduling-software/); [HCP help: Schedule page overview](https://help.housecallpro.com/en/articles/6367496-schedule-page-overview)
- ServiceTitan: technicians can be managed on appointments; a technician can only be dispatched to/working one appointment at a time — [ServiceTitan: Manage technicians on appointments](https://help.servicetitan.com/docs/manage-technicians-on-appointments-2); [ServiceTitan: Dispatch Board FAQ](https://help.servicetitan.com/v1/docs/dispatch-board-faq-1)
- simPRO: bulk-schedule several field staff and their equipment at once — [simPRO: Scheduling software](https://www.simprogroup.com/features/scheduling-software)
- Jobber: one review says it lacks advanced multi-crew scheduling — [Capterra: Jobber vs Housecall Pro](https://capterra.com/compare/127994-140363/Jobber-vs-HouseCall-Pro)

**Recurring maintenance visits**
- Jobber: recurring jobs repeat weekly, biweekly, monthly or custom; "Edit All Visits → Update Incomplete Visits" changes future visits only; bulk "New Visits" tool for active recurring jobs — [Jobber: Create a Recurring Job](https://help.getjobber.com/hc/en-us/articles/115009542848-Create-a-Recurring-Job)
- Housecall Pro: recurring daily/weekly/monthly/yearly/custom, from web or mobile — [Housecall Pro: employee schedule view / calendar updates](https://www.housecallpro.com/resources/news-press/release-notes/calendar-updates/)

### Inferences
- A tray/drawer of unassigned work plus drag-to-lane is the core shared pattern.
- ServiceTitan's click-to-drop shows a need for a non-drag path (also useful for touch and accessibility).
- When a moved item belongs to a recurring series, the safe default seen (HCP) is "move this occurrence only"; Jobber separates "edit all incomplete visits".

### Gaps
- Creating a new job by dragging across empty time: no source confirms this for any product.
- Resize for ServiceTitan, HCP, simPRO, FieldEdge: not confirmed.
- How multi-tech jobs are drawn (linked bars? duplicates?) beyond HCP's "one slot per employee": not found.

## 3. Conflict handling: double-booking, skills/licences, travel time, working hours, time off

### Takeaway
ServiceTitan is the only product with clearly documented skills matching (hard gate in Dispatch Pro, warning on manual assign, techs sorted by skill fit) and arrival-window/late alerts. Jobber documents drive-time calculation between appointments. Double-booking is often **not** blocked: an independent review says Housecall Pro does not warn, and Workiz shows conflicts side by side. Time-off display was not confirmed for any product.

### Cited Findings
- **ServiceTitan skills:** when you Assign/Reassign on the board, technicians are listed by skills, with those having the full set at the top; assigning a tech without the skills gives a skills-gap alert — [ServiceTitan: Manage skills for technicians and job types](https://help.servicetitan.com/v1/docs/manage-skills-for-technicians-and-job-types)
- **ServiceTitan Dispatch Pro:** skill match is a hard gate; if a tech has no skills set, Dispatch Pro assumes they can do all job types; troubleshooter message "The technician doesn't have the required skill…" — [ServiceTitan: Resolve issues found by the Dispatch Pro troubleshooter](https://help.servicetitan.com/v1/docs/resolve-issues-found-by-the-dispatch-pro-troubleshooter-tool)
- **ServiceTitan alerts:** "No Availability" (all skilled techs in the zone/business unit busy in that arrival window), "Late Arrival" (job projected to start after window end), date-mismatch alert; Dispatch Pro will not place jobs outside arrival window or business hours — [ServiceTitan: Dispatch alert management and settings guide](https://help.servicetitan.com/v1/docs/dispatch-pro-alert-management-and-settings-guide-in-servicetitan-max)
- **ServiceTitan capacity planning** page exists — [ServiceTitan: Plan your team's capacity](https://help.servicetitan.com/docs/plan-your-team-s-capacity.md)
- **Jobber drive time:** calculated only between a team member's previous and next appointments; not to/from home or HQ for first/last job; adding a client removes slots that can't fit travel — [Jobber: Schedule Overview (New Schedule)](https://help.getjobber.com/hc/en-us/articles/36628696269975-Schedule-Overview-New-Schedule); [Jobber: Day View](https://help.getjobber.com/en/articles/day-view-of-the-schedule-new-schedule/)
- **Jobber:** map shows unassigned appointments as a red pin with a crossed-out person icon — [Jobber: Day View (New Schedule)](https://help.getjobber.com/es/articles/day-view-of-the-schedule-new-schedule/)
- **Jobber:** reviewers say dispatch is manual drag-and-drop with no auto-assignment by skills, location or workload; map does not optimise routes — [OneCrew: Jobber reviews](https://www.getonecrew.com/post/jobber-reviews); [Cartoply: Jobber scheduling gaps](https://www.cartoply.com/blog/jobber-scheduling-what-its-missing) (competitor/affiliate blogs)
- **Housecall Pro double-booking — conflicting sources:** vendor says online bookings block filled slots — [HCP: How to avoid double booking](https://www.housecallpro.com/resources/how-to-avoid-double-booking/); independent review says HCP does not notify you when an employee is booked on conflicting jobs — [Connecteam: Housecall Pro review](https://connecteam.com/reviews/housecall-pro/)
- **Housecall Pro drive time:** "Optimize by drive time" reorders a tech's day; jobs that cannot fit trigger a warning and stay at original times — [HCP help: Optimize by Drive Time](https://help.housecallpro.com/en/articles/14093813-optimize-by-drive-time); estimated travel time between jobs shown — [HCP: Scheduling software](https://www.housecallpro.com/features/scheduling-software/)
- **Housecall Pro:** employee tags can be shown on the calendar — [HCP help: See employee tags on the calendar](https://help.housecallpro.com/en/articles/16543774-see-employee-tags-right-on-the-calendar) (content not read; may help with skill hints — unverified)
- **simPRO:** marketing says bulk scheduling avoids conflicts — [simPRO: Scheduling software](https://www.simprogroup.com/features/scheduling-software); Capterra summary says schedules can use employee availability and qualifications — [Capterra: Simpro](https://www.capterra.com/p/10529/Simpro-Enterprise/); licence status is in workforce reports (reporting, not a scheduling filter) — [simPRO: Job management software](https://www.simprogroup.com/solutions/job-management-software)
- **FieldEdge:** GPS shows tech locations in real time; route optimisation by location (aggregator) — [ServiceTitan blog: FieldEdge review](https://www.servicetitan.com/blog/fieldedge-review) (competitor source); [Connecteam: FieldEdge review](https://connecteam.com/reviews/fieldedge/)
- **Workiz:** conflicts appear side by side rather than blocked or flagged; smart-filter sidebar for technician availability and specialties — [TradeGarden: Workiz review](https://tradegarden.com/software/workiz/); [ContractorToolStack: Workiz review](https://contractortoolstack.com/software/workiz/)
- **Service Fusion:** board described as entirely manual — [FieldCamp: Service Fusion review](https://fieldcamp.ai/reviews/service-fusion/)

### Inferences
- For a gas/HVAC context (e.g. only licensed gas techs on gas jobs), ServiceTitan's pattern — **warn, don't silently block, on manual assign; rank techs by skill fit** — is the clearest documented model. Note its risky default: a tech with no skills set is treated as able to do everything.
- Many tools leave double-booking unflagged; a visible overlap warning would be a differentiator.

### Gaps
- Licence/certification (as distinct from "skills") matching with expiry dates: no source for any product.
- Time off / working hours shown on the board: not confirmed for any of the products (ServiceTitan mentions business hours and non-job events only).
- FieldEdge skills/conflict handling: no source found.

## 4. Mobile behaviour (dispatch board on mobile; technician's own schedule)

### Takeaway
Technician mobile apps show the tech's own schedule; the full dispatch board is mainly a desktop/office tool (stated by a third-party guide for ServiceTitan). Jobber's mobile app has its own Day, List, 3-Day, Week and Map views. Mobile reliability complaints exist for FieldEdge and (weak signal) ServiceTitan.

### Cited Findings
- **Jobber app:** five views — Day, List, 3 Day, Week, Map; map toggle shows/hides unscheduled appointments — [Jobber: Schedule in the Jobber app](https://help.getjobber.com/es/articles/schedule-in-the-jobber-app/)
- **Jobber app:** 4.8/5 from 20,462 App Store ratings (Aug 2026); January 2026 offline mode cannot edit records or capture signatures offline — [OneCrew / review blogs on Jobber](https://www.getonecrew.com/post/jobber-reviews) (exact source among the search results is uncertain; verify)
- **Housecall Pro app:** techs view schedule and job details, 1-tap time clock, assigned jobs; mobile "List view" can show all employees — [HCP: Scheduling software](https://www.housecallpro.com/features/scheduling-software/); [HCP release note: view all employees from mobile List view](https://www.housecallpro.com/resources/news-press/release-notes/view-all-employees-from-the-mobile-list-view/)
- **ServiceTitan Mobile:** techs cannot create non-job events themselves; clocking into an event code (e.g. Meal Break) auto-creates a non-job event on the board; scheduled non-job events visible to techs for the next 7 days only — [ServiceTitan Mobile FAQ](https://help.servicetitan.com/v1/docs/servicetitan-mobile-faq); [ServiceTitan: Dispatch Board FAQ](https://help.servicetitan.com/v1/docs/dispatch-board-faq-1)
- **ServiceTitan:** techs see their own calls in the mobile app; full dispatch board is a back-office role (third-party, unverified) — [reviewbook: ServiceTitan dispatch board explained](https://reviewbook.app/guides/servicetitan-dispatch-board-explained)
- **ServiceTitan:** mobile app can be slow to load jobs on weak signal (review blog) — [ServiceTitan review roundup results, e.g. ToolEdUpPro](https://tooleduppro.com/reviews/servicetitan/)
- **simPRO Mobile (archived v7 guide):** techs view schedules; can add another technician to a schedule item — [simPRO Mobile v7.0 PDF](https://helpguide.simprogroup.com/resources/Storage/help-guide/Content/Resources/Downloadable/simPROMobile-Archive/simPRO-Mobile-v7.pdf) (old version); staff told of changes by in-app notifications, email, SMS add-on — [simPRO: Fleet tracking](https://www.simprogroup.com/features/fleet-tracking)
- **FieldEdge app:** logs travelling/working/idle time; users complain of glitches and that techs cannot adjust timesheets in-app — [Connecteam: FieldEdge review](https://connecteam.com/reviews/fieldedge/); App Store review calls it frustrating — [Apple App Store: FieldEdge](https://apps.apple.com/app/id1033624070)

### Inferences
- The common split: office gets the multi-lane board on desktop; technicians get a single-person list/day view on phone. A phone-width dispatch board seems rare or limited.

### Gaps
- No source describes how any dispatch board itself behaves on a phone/tablet browser (touch drag, responsive layout).
- No YouTube walkthroughs reviewed.

## 5. Review complaints and praise about the dispatch calendar UX

### Takeaway
ServiceTitan's board is praised as powerful (drag-and-drop, colour coding) but called dense, with a steep learning curve. Jobber is praised as simple but criticised for thin dispatch features above ~5–10 techs (manual assignment, no route optimisation). Housecall Pro is seen as user-friendly but reportedly lacks conflict alerts. Most review sources are competitor or affiliate blogs — weight them lightly.

### Cited Findings
- ServiceTitan: users find it hard to learn; several clicks to move between scheduling, customer records and job details — [G2: ServiceTitan reviews](https://www.g2.com/products/servicetitan/reviews); [G2: ServiceTitan pros and cons](https://www.g2.com/products/servicetitan/reviews?qs=pros-and-cons)
- ServiceTitan: a reviewer calls the dispatch board "the best in the business", praising drag-and-drop and colour coding; another comparison calls it denser and more complex than Housecall Pro — [OneCrew: ServiceTitan reviews](https://www.getonecrew.com/post/servicetitan-reviews); [BuiltByTheTrades: ServiceTitan vs Housecall Pro peak season dispatching](https://builtbythetrades.com/blog/servicetitan-vs-housecall-pro-peak-season-dispatching)
- ServiceTitan Dispatch Pro one-year experience write-up exists — [Tradesly: ServiceTitan Dispatch Pro review](https://www.tradesly.ai/blog/servicetitan-dispatch-pro-review) (content not read in detail)
- Jobber: dispatch is manual; once 5+ techs, dynamic re-routing, skill capacity planning and GPS status become daily needs; friction appears around 10–15 users — [OneCrew: Jobber reviews](https://www.getonecrew.com/post/jobber-reviews); [Cartoply: Jobber scheduling gaps](https://www.cartoply.com/blog/jobber-scheduling-what-its-missing); [OwnrOps: Jobber review](https://www.ownrops.com/reviews/jobber)
- Housecall Pro: G2 says user-friendly, easier onboarding; ServiceTitan scores higher overall satisfaction in HVAC — [G2: Housecall Pro vs ServiceTitan](https://www.g2.com/compare/housecall-pro-vs-servicetitan)
- Housecall Pro: no alert for conflicting employee bookings (with screenshot) — [Connecteam: Housecall Pro review](https://connecteam.com/reviews/housecall-pro/)
- Capterra ratings: Housecall Pro 4.7 (2,736 reviews), Jobber 4.6 (1,420) — [Capterra: Jobber vs Housecall Pro](https://capterra.com/compare/127994-140363/Jobber-vs-HouseCall-Pro) (counts change over time)
- FieldEdge: mobile app glitches reported — [Connecteam: FieldEdge review](https://connecteam.com/reviews/fieldedge/)
- Service Fusion: board fully manual; calendar and dispatch board on separate tabs (competitor review) — [FieldCamp: Service Fusion review](https://fieldcamp.ai/reviews/service-fusion/)

### Inferences
- Recurring themes users care about: speed of moving jobs (few clicks), clear colour per tech, seeing conflicts, and not being overwhelmed by density. The power-vs-simplicity trade-off is the main split between ServiceTitan and Jobber/HCP.

### Gaps
- No Reddit (r/HVAC, r/Plumbing) threads surfaced in search; no first-hand dispatcher quotes from Reddit.
- No Canada-specific reviews or Canadian-market differences found.
- simPRO dispatch-board UX reviews: none found.
