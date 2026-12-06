# User complaints and praise: inventory / truck stock / purchase orders in field-service apps for trades

Research date: 2026-12-06. Researcher notes for the report writer.

## IMPORTANT limits of this research (read first)

- **Direct user sources were mostly blocked in this cloud session.** Reddit ("unable to fetch"), HVAC-Talk, Mike Holt forums and hvacsoftwarehub.com did not resolve (not on the allowed network list), and Capterra returned HTTP 403. So I could **not open** any Reddit thread, forum thread or review page to read it in full.
- Everything below comes from **web-search result summaries**. When a "quote" is shown, it is the text the search tool returned from that page. I could not open the page to confirm the exact words, date or reviewer. Treat all quotes as **"seen in search snippet, not verified on page"**.
- Web search found **no Reddit threads at all** (3 attempts with different wording). So the voice of technicians on Reddit is **missing**.
- Many sources are **vendor blogs or comparison sites that sell a competing product** (inFlow, FieldPulse, FleetStock, Commusoft, US Tech Automations, RFP.wiki AI scores). I mark these as [VENDOR] or [AGGREGATOR]. Real user reviews are marked [USER].
- Dates: most pages are 2025–2026. Forum threads (Mike Holt, HVAC-Talk) have unknown dates and are probably older (likely pre-2023) — flagged.
- To make this research solid, the owner would need to allow these hosts in network settings: reddit.com, hvac-talk.com, forums.mikeholt.com, hvacsoftwarehub.com (Capterra blocks bots with 403 anyway).

---

## Q1. What are the top 8–12 recurring complaints about inventory in these apps?

### Takeaway
The most common theme is not "the inventory feature is bad" but "there is no real inventory feature" in the small-shop apps (Jobber, Housecall Pro, ServiceM8, Tradify), while the big app (ServiceTitan) is called too complicated, and many shops give up on it. Techs not recording parts used is the root problem behind count drift. Evidence is mostly from blogs and aggregators; true user reviews are few (about 6 [USER] items found).

### Cited Findings (themes ranked by number of sources; [USER] count shown separately)

**Theme 1 — Inventory missing or very thin in small-shop apps** (about 10 sources; 2 [USER]). Apps: Jobber, Housecall Pro, ServiceM8, Tradify, Fergus (unclear).
- [USER] Capterra Jobber reviewer: "My wish is that Jobber would have its own in-built inventory management capability"; Jobber replied it appreciated "suggestions on inventory and accounting integrations." Date not seen. — [Capterra Jobber reviews](https://www.capterra.com/p/127994/Jobber/reviews/?page=54)
- [USER] Capterra Housecall Pro reviewer wanted "an inventory tracker to help us track our parts inventory." Date not seen. — [Capterra Housecall Pro](https://www.capterra.com/p/140363/HouseCall-Pro/reviews/?page=27)
- [AGGREGATOR] Housecall Pro: parts used on jobs can be tracked but "no purchase orders, no reorder alerts, and no warehouse management." — [revofield.com](https://revofield.com/blog/housecall-pro-vs-jobber/); [ranksvs.com](https://ranksvs.com/compare/housecall-pro-vs-jobber/); [selecthub](https://www.selecthub.com/field-service-software/jobber-vs-housecall-pro/)
- [AGGREGATOR] Conflict: Fieldservicetools says Housecall Pro **does** have an inventory module (parts, truck stock, low-stock alerts) but calls it "light" next to ServiceTitan. — [fieldservicetools.com](https://fieldservicetools.com/reviews/housecall-pro/). Forbes lists inventory as an add-on. — [Forbes Advisor](https://www.forbes.com/advisor/business/software/housecall-pro-review/). **Note:** older reviews say "none", newer ones say "add-on module". The feature may have been added recently.
- [AGGREGATOR] Jobber stock tracking is done through third-party apps in its App Marketplace. — [selecthub](https://www.selecthub.com/field-service-software/jobber-vs-housecall-pro/)
- [AGGREGATOR, AI score] RFP.wiki: Jobber 3.0/5 on truck stock; "Native truck-stock ... visibility is frequently called thin." AI-generated, low confidence. — [RFP.wiki Jobber](https://www.rfp.wiki/crm-marketing/field-service-management/jobber)
- [AGGREGATOR] ServiceM8: "no inventory system of its own: no purchase orders, no van stock, no supplier ordering." — [tradiescaler.com](https://tradiescaler.com/inventory-materials/); [readym8.co.uk](https://readym8.co.uk/blog/servicem8-vs-simpro); [solve8.com.au](https://solve8.com.au/blog/servicem8-vs-tradify-vs-simpro-comparison/)
- [AGGREGATOR] Tradify "doesn't do proper inventory." — [makerstack.co](https://makerstack.co/reviews/tradify-review/)
- Fergus: comparison tables show no van stock feature, supplier integration "partial"; unclear. — [kynection.com.au](https://www.kynection.com.au/top-5-fergus-alternatives-for-trades-and-field-services/) (Not verified.)

**Theme 2 — Inventory module too complex; needs a dedicated person; shops abandon it** (about 4 sources; 1 [USER] paraphrased). App: ServiceTitan.
- [USER via roundup] A G2 reviewer's point: a dedicated inventory staff person is needed for the module to make sense. Exact wording not seen. — [fieldcamp.ai](https://fieldcamp.ai/reviews/servicetitan/); [checkthat.ai](https://checkthat.ai/brands/servicetitan/reviews)
- [AGGREGATOR] "multiple reviewers describe abandoning ServiceTitan's inventory module entirely"; most contractors keep parts tracking outside the platform. — [contractortoolstack.com](https://contractortoolstack.com/software/servicetitan/)
- [AGGREGATOR] Inventory is "frequently mentioned as an operational area users find less polished"; inventory-app review volume is limited. — [airframe.ai](https://www.airframe.ai/product/servicetitan-com-features-early-access-inventory-app/analysis)
- G2 "Supply Management" score for ServiceTitan reported as 6.8/10 (via search summary, not verified on G2). — [checkthat.ai](https://checkthat.ai/brands/servicetitan/reviews)

**Theme 3 — Techs don't record parts used → counts drift and parts are not billed** (about 7 sources; 1 forum owner via snippet; rest vendor). All apps.
- [USER, forum, date unknown, likely older] Mike Holt forum shop owner: techs are "notoriously bad" at keeping track of items taken from and added to the truck. Not opened. — [Mike Holt forum](https://forums.mikeholt.com/threads/truck-inventory-best-practices.147793/post-2317549)
- [VENDOR] Techs take parts with no scan, forget to log them; month-end counts don't match; used parts never reach the invoice ("margin lost"). — [Enterprise DNA](https://enterprisedna.co/resources/blog/trades-real-time-truck-inventory/)
- [VENDOR] Parts not entered on site "often never reach the invoice." — [timelinedigi.com](https://timelinedigi.com/blog/field-service-job-sheet-what-technicians-should-record)
- [VENDOR] Claim: teams lose ~5% of revenue forgetting to bill small parts. Marketing claim, no data shown. — [repair-crm.com](https://www.repair-crm.com/2026/04/24/roi-of-field-service-software-a-practical-guide-for-small-teams-2026/)
- [VENDOR DOCS] ServiceTitan's own help says falling ticket sizes may mean techs aren't adding all materials. — [ServiceTitan help](https://help.servicetitan.com/docs/complete-the-work-in-the-field-3)
- [VENDOR] Counter purchases: the part often goes into a job before the office sees the supplier invoice. — [business-software.com](https://www.business-software.com/blog/hvac-inventory-management/)

**Theme 4 — No real-time on-hand count per truck** (3 sources; 0 [USER]). App: ServiceTitan.
- [VENDOR, competitor] inFlow says ServiceTitan's help docs state it doesn't track real-time on-hand inventory; it shows restock needs from invoiced materials. — [inFlow blog](https://www.inflowinventory.com/blog/best-inventory-management-software-for-field-service/)
- [VENDOR] Same point; advises asking ServiceTitan whether a per-truck count is kept. — [ustechautomations.com](https://ustechautomations.com/resources/blog/best-van-stock-replenishment-software-for-plumbers-2027)
- Official replenishment workflow (create replenishment PO from truck/warehouse tab) — [ServiceTitan help](https://help.servicetitan.com/docs/manage-parts-purchase-orders-1). **Not verified** whether the "not real-time" sentence is still in current docs.

**Theme 5 — Moving stock between trucks/locations is manual or impossible** (2 sources; 1 [USER]). Apps: Workiz, ServiceTitan.
- [USER] Workiz App Store review: "Inventory works nothing like described... you cannot transfer from one site to another"; also no inventory reporting. Single review, date not seen. — [Apple App Store, Workiz](https://apps.apple.com/us/app/workiz-field-service-software/id1469769810?see-all=reviews)
- [VENDOR, competitor] ServiceTitan: moving stock when a tech changes trucks is manual, "easy to get wrong." — [inFlow blog](https://www.inflowinventory.com/blog/best-inventory-management-software-for-field-service/)

**Theme 6 — Price book / part prices wrong, out of date, hard to update** (3 sources; 2 [USER]). Apps: FieldEdge, BuildOps, ServiceTitan.
- [USER] FieldEdge Capterra: "Last update zeroed out all of the prices/cost for our inventory, had to do a restore." — [Capterra FieldEdge](https://www.capterra.com/p/111740/FieldEdge/reviews/?page=4)
- [USER] BuildOps Capterra (CFO-level): pricebook "does not have a search feature and reporting feature" for updating pricing. — [Capterra BuildOps](https://capterra.com/p/194155/BuildOps/reviews/?page=6)
- [AGGREGATOR] ServiceTitan standard pricebook needs manual supplier price checks before each PO. — [contractortoolstack.com](https://contractortoolstack.com/software/servicetitan/)

**Theme 7 — Inventory is an add-on or only in higher (more costly) plans** (4 sources; 0 [USER]). Apps: Housecall Pro, Service Fusion, ServiceTitan, Simpro.
- Housecall Pro: inventory "add-on" on each tier; limited to higher-tier plans. — [Forbes Advisor](https://www.forbes.com/advisor/business/software/housecall-pro-review/)
- Service Fusion: inventory and job costing gated above Starter (AI score 3.5/5). — [RFP.wiki Service Fusion](https://www.rfp.wiki/crm-marketing/field-service-management/service-fusion)
- ServiceTitan: existing customers must ask their success/implementation manager to turn the feature on. — [ustechautomations.com](https://ustechautomations.com/resources/blog/best-parts-inventory-software-for-plumbing-trucks-2027)
- Simpro: price on request, est. $200–500+/month plus implementation fees. — [tradiescaler.com](https://tradiescaler.com/job-management/simpro-alternatives/)

**Theme 8 — Setup takes long / costs a lot** (3 sources; 0 [USER] seen directly). Apps: ServiceTitan, Simpro.
- ServiceTitan "$10K+ setup fee" (page title); setup and learning curve common complaints. — [contractortoolstack.com](https://contractortoolstack.com/software/servicetitan/); [RFP.wiki ServiceTitan](https://www.rfp.wiki/crm-marketing/field-service-management/servicetitan)
- Simpro "may not stack up for businesses under five staff"; setup fees. — [tradiescaler.com](https://tradiescaler.com/job-management/simpro-alternatives/); [solve8.com.au](https://solve8.com.au/blog/servicem8-vs-tradify-vs-simpro-comparison/)

**Theme 9 — Inventory module needs "major overhaul" / basic edits missing** (1–2 sources). App: Service Fusion, Zuper.
- SelectHub: "nearly 82% of reviewers" said Service Fusion inventory needs a major overhaul (missing manual entries, can't delete inventory from a warehouse). SelectHub's own analysis; sample size unknown; **not verified**. — [selecthub](https://www.selecthub.com/field-service-software/service-fusion-vs-kickserv/)
- Zuper: inventory tracking "falls short of user expectations" (general summary). — [selecthub](https://www.selecthub.com/field-service-software/zuper-vs-workiz/)

**Theme 10 — Accounting (QuickBooks) sync problems with inventory/costs** (3–4 sources; 2–3 [USER]). Apps: FieldEdge, BuildOps, ServiceTitan.
- [USER] FieldEdge: "QuickBooks integrations wont allow for coding in FE to push into QB's"; another: "very over sold". — [Capterra FieldEdge](https://www.capterra.com/p/111740/FieldEdge/reviews/)
- [USER] BuildOps: "The quick book integration was not the most fun." — [Capterra BuildOps](https://capterra.com/p/194155/BuildOps/reviews/?page=6)
- ServiceTitan replenishment reportedly meant for shops NOT keeping inventory in QuickBooks — single source, unverified. — [ustechautomations.com](https://ustechautomations.com/resources/blog/best-parts-inventory-software-for-plumbing-trucks-2027)

**Theme 11 — No barcode scanning; manual counts** (1 source). App: Housecall Pro.
- HVAC Software Hub: Housecall Pro can't track parts by truck/tech, no auto reorder or PO, manual counts, no barcode; inventory = "24% of complaints" (small survey, method unclear; page could not be opened). — via search summary of [hvacsoftwarehub.com](https://hvacsoftwarehub.com/hvac/crm/housecall-pro-review/)

**Theme 12 — Needs internet / no offline** (1 source only).
- RFP.wiki lists for ServiceTitan: "real-time parts availability checks require connectivity." AI-generated page. — [RFP.wiki ServiceTitan](https://www.rfp.wiki/crm-marketing/field-service-management/servicetitan)

**Praised features (fewer sources)**
- Simpro: stock levels, POs that update stock on receipt, supplier catalogues sync, price comparison across merchants, min stock alerts, stock takes. [AGGREGATOR] — [tradiescaler.com](https://tradiescaler.com/inventory-materials/)
- [USER] BuildOps: "price book built in that we maintain in the back office so that the tech has access to accurate pricing." — [Capterra BuildOps](https://capterra.com/p/194155/BuildOps/reviews/?page=6)
- FieldEdge: integration with national parts suppliers — competitor (Commusoft) claim. — [Commusoft blog](https://www.commusoft.com/en-us/blog/best-field-service-management-software-us/)
- Some FieldEdge reviews praise QuickBooks sync (conflicts with Theme 10). — [Capterra FieldEdge](https://www.capterra.com/p/111740/FieldEdge/reviews/)
- ServiceTitan: replenishment POs can be created and sent to vendor from truck tab (official docs, not user praise). — [ServiceTitan help](https://help.servicetitan.com/docs/manage-parts-purchase-orders-1)

### Inferences
- The market splits in two: small-shop apps (Jobber, Housecall Pro, ServiceM8, Tradify, Workiz) have little or no truck stock; big apps (ServiceTitan, Simpro, BuildOps) have it but are costly and complex. Small shops fall into the gap and use spreadsheets.
- Count drift (Theme 3) is a behaviour problem, not only a software problem. Any feature that adds clicks for the tech will likely be skipped.
- Price-data problems (Theme 6) appear in the few real user reviews more than in blogs — a sign they are real day-to-day pain.

### Gaps
- No Reddit evidence at all (search found none; site blocked). Frequencies here are counts of web sources, not counts of users.
- I could not confirm review dates, so I can't split 2023–2026 from older reviews for most [USER] items.
- No user evidence found for: "too many clicks on mobile" for parts specifically, "negative stock", "cycle counts painful", "no supplier integration" (except Simpro/FieldEdge marketing). These themes from the brief remain **unverified**.
- Nothing found on Kickserv, FieldPulse or Commusoft inventory complaints.

---

## Q2. Which complaints are specific to small shops (1–10 techs)?

### Takeaway
Small shops mostly complain that their affordable app has no truck stock at all, or that inventory costs extra / needs a higher plan; the "full" systems are said to be too costly or too much work for under ~5 staff.

### Cited Findings
- Jobber / Housecall Pro: track parts per job but no full inventory; advice is to add a monthly truck-audit spreadsheet. — [servicebizhub.com](https://servicebizhub.com/blog/best-inventory-management-hvac/)
- Housecall Pro: separate spreadsheet or tool needed for truck parts (reviewer, via search summary). — [Software Advice HCP reviews](https://www.softwareadvice.com/construction/housecall-profile/reviews/)
- Simpro "may not stack up for businesses under five staff". — [tradiescaler.com](https://tradiescaler.com/job-management/simpro-alternatives/)
- ServiceTitan needs a dedicated inventory staff person (G2 reviewer via roundup) — a small shop doesn't have one. — [fieldcamp.ai](https://fieldcamp.ai/reviews/servicetitan/)
- "Two or three trucks can often manage with a standard list and a monthly count in a spreadsheet." [VENDOR] — [business-software.com](https://www.business-software.com/blog/hvac-inventory-management/)
- Inventory on add-on / higher tier (HCP, Service Fusion). — [Forbes](https://www.forbes.com/advisor/business/software/housecall-pro-review/); [RFP.wiki](https://www.rfp.wiki/crm-marketing/field-service-management/service-fusion)

### Inferences
- For 1–10 techs, the pain is cost + effort vs. benefit. A tool that is cheap and "good enough" (standard list, restock from jobs) likely fits better than a warehouse system.

### Gaps
- No source gave shop size next to a specific complaint, except the "under five staff" and "two or three trucks" lines (both blog/vendor).

---

## Q3. What do technicians themselves (not office) say about recording parts used?

### Takeaway
I found almost no direct technician voices. The only evidence is owners/managers and vendors describing techs as not logging parts, and blaming friction (closing the job, switching apps, menus).

### Cited Findings
- Owner on forum: techs "notoriously bad" at tracking items on/off truck (date unknown, not opened). — [Mike Holt forum](https://forums.mikeholt.com/threads/truck-inventory-best-practices.147793/post-2317549)
- [VENDOR] Techs skip billing parts because closing the job, switching apps and navigating menus to add line items is tedious; suggests quick favourites and photo-based invoice audits. — [findmeidea.com](https://www.findmeidea.com/blog/hvac-techs-forgetting-bill-parts)
- HVAC-Talk thread (date unknown): uniform restocking so techs know where items are; tablet spreadsheet where techs tally on/off truck (via search summary only). — [HVAC-Talk](https://hvac-talk.com/vbb/threads/2001071-Truck-Stock-R22-amp-R410)
- Older Mike Holt thread: debate laptops vs lighter tools for logging truck material on site. — [Mike Holt forum](https://forums.mikeholt.com/threads/service-material-estimating-software-database.3373/post-284822)

### Inferences
- The lesson repeated by every source: recording must happen in the same step as closing the job/invoice, with few taps, or it won't happen.

### Gaps
- **No first-hand technician quotes found.** Reddit r/HVAC, r/Plumbing, r/electricians were not reachable. This is the biggest gap.

---

## Q4. What workarounds and manual processes do small HVAC/plumbing/electrical shops use for van stock?

### Takeaway
Standard per-truck stock list with min/max, a weekly restock day, a monthly count in a spreadsheet, and supply-house runs planned by one person. Sources are mostly trade blogs, plus two forum threads seen only in summary.

### Cited Findings
- Standard par/min-max list per truck; laminated par sheet per truck type (summer HVAC, winter HVAC, plumbing). — [pipelineon.com](https://pipelineon.com/blog/truck-stocking-list/)
- Parts manager builds the supply-house run sheet Monday morning so techs avoid mid-job runs. — [pipelineon.com](https://pipelineon.com/blog/truck-stocking-list/)
- Weekly or biweekly restock with fuller monthly count. — [homyscan.com](https://homyscan.com/resources/hvac-truck-stock-list/)
- Restock from per-truck usage report. — [ACHR News](https://www.achrnews.com/articles/140977-top-four-strategies-to-manage-hvac-fleet-inventory)
- Log every supply-house run: part, job, reason. — [irepairphones.ai](https://irepairphones.ai/blog/hvac-owners-parts-on-the-truck-inventory-notes-that-save/)
- Tablet spreadsheet tally; uniform truck layout (forum, via summary). — [HVAC-Talk](https://hvac-talk.com/vbb/threads/2001071-Truck-Stock-R22-amp-R410)
- Monthly truck audit spreadsheet on top of Jobber/HCP. — [servicebizhub.com](https://servicebizhub.com/blog/best-inventory-management-hvac/)
- Keep parts tracking outside ServiceTitan entirely. — [contractortoolstack.com](https://contractortoolstack.com/software/servicetitan/)
- Separate van-stock apps exist (e.g. Van Stock Pro: stocktake per vehicle, book parts to repairs). — [App Store](https://apps.apple.com/bb/app/van-stock-pro/id6479400236)
- Jobber users use third-party marketplace apps. — [selecthub](https://www.selecthub.com/field-service-software/jobber-vs-housecall-pro/)

### Inferences
- "Same list on every truck + restock on a fixed day + monthly count" is the common pattern. Software that supports this simple loop may serve small shops better than real-time warehouse tracking.

### Gaps
- No source found about supplier counter-pickup habits from users, or supplier apps (e.g. Ferguson/Wolseley apps) used as workarounds — unverified.

---

## Q5. What features do users explicitly wish existed?

### Takeaway
Explicit wishes found: built-in inventory (Jobber, HCP), working transfers between locations and inventory reports (Workiz), price-book search and reporting (BuildOps). Few explicit wishes found overall.

### Cited Findings
- Built-in inventory management in Jobber. — [Capterra Jobber](https://www.capterra.com/p/127994/Jobber/reviews/?page=54)
- An inventory tracker for parts in Housecall Pro. — [Capterra HCP](https://www.capterra.com/p/140363/HouseCall-Pro/reviews/?page=27)
- Transfer stock between containers + inventory reporting in Workiz. — [App Store Workiz](https://apps.apple.com/us/app/workiz-field-service-software/id1469769810?see-all=reviews)
- Price-book search and reporting in BuildOps. — [Capterra BuildOps](https://capterra.com/p/194155/BuildOps/reviews/?page=6)
- Ability to delete inventory from a warehouse / manual entries in Service Fusion (via SelectHub). — [selecthub](https://www.selecthub.com/field-service-software/service-fusion-vs-kickserv/)

### Inferences
- Wishes are basic (have inventory, move it, see a report, find a price), not advanced (AI forecasting). Small shops want the basics to work.

### Gaps
- No user wish lists found for offline mode, barcode scanning, supplier price-list import or min/max alerts — those appear only in vendor marketing, not as quoted user wishes.
