# Inventory / stock / restocking in small-trade field-service apps (Jobber, Housecall Pro, ServiceM8, Fergus, Tradify, Workiz, Service Fusion, Kickserv, mHelpDesk, Zuper, FieldPulse, Commusoft, ServiceBox)

**How this was researched (read first):** In this cloud session, WebFetch could not open any vendor site (help.housecallpro.com, support.servicem8.com, help.workiz.com, workiz.com, servicefusion.zendesk.com, productupdates.getjobber.com all failed with "host not allowed"). **Every finding below comes from web-search result summaries of the cited page, not from a full read of the page.** Treat each item as "seen in search snippet of that URL". Items marked **(UNVERIFIED)** come only from third-party or competitor pages, or from conflicting sources. Research date: 2026-12-06. To verify, those hosts must be allowed in the session's network settings.

## Q1. Real inventory or only a price list? Native, add-on, or third-party?

### Takeaway
The market splits into three groups: (a) **no real stock count, only a price book**, with stock pushed to accounting or a partner app (Jobber, Housecall Pro, ServiceM8, Fergus, Tradify); (b) **native multi-location inventory** (Workiz as a paid add-on, Service Fusion on Plus/Pro, mHelpDesk, FieldPulse, Commusoft on Customer Journey plan or higher, Zuper); (c) **unclear / marketing only** (Kickserv, ServiceBox).

### Cited Findings
**Summary table (from the findings below)**

| App | Native stock count? | How stock is handled |
|---|---|---|
| Jobber | No (most sources) | Ply partner integration; Zapier to inFlow / SOS / Zoho |
| Housecall Pro | No (most sources) | Price book materials; suggests QuickBooks Online Plus |
| ServiceM8 | View only | Shows stock levels synced from Xero / MYOB / QBO |
| Fergus | No | "Stock on hand" per job for invoicing only; Field Stock Pro integration |
| Tradify | No (unverified) | POs native; Unleashed integration for stock |
| Workiz | Yes, add-on | Inventory add-on in Feature Center |
| Service Fusion | Yes | Warehouses, inventory orders, POs |
| mHelpDesk | Yes | On hand, reorder points, multi-location |
| FieldPulse | Yes | Trucks/warehouses, thresholds, auto POs (vendor marketing) |
| Zuper | Yes | Multi-warehouse (vendor marketing) |
| Commusoft | Yes | Stockroom + van locations, auto PO at minimum |
| Kickserv | Unknown | Marketing line only |
| ServiceBox | Unknown | Directory listings only |

**Jobber**
- No official Jobber help article on native inventory was found; results were third-party connectors and community forum threads asking which inventory app to use — [Jobber community](https://community.getjobber.com/discussions/operations-forum/inventory-management/4964); [Jobber community thread](https://community.getjobber.com/discussions/operations-forum/inventory-management-apps-w-integration/647)
- Jobber product-updates post (Jan 2025) on the **Ply** integration: contractors can see pricing, stock and inventory details inside Jobber and reserve materials automatically when a job is booked — [Jobber product updates](https://productupdates.getjobber.com/79867-simplify-inventory-tracking-with-instant-access-to-materials-in-jobber-with-ply)
- **inFlow Inventory** has a Jobber connector: one-way (imports jobs from Jobber, sends nothing back), admin-only setup — [inFlow support](https://www.inflowinventory.com/support/cloud/connecting-inflow-to-jobber/)
- Zapier/automation connectors exist for SOS Inventory, Zoho Inventory, DEAR, Inventory Shield (e.g. "create SOS sales order when a Jobber job is created") — [Zapier SOS](https://zapier.com/apps/jobber/integrations/sos-inventory/255659254/create-new-sos-inventory-sales-orders-each-time-new-jobs-are-created-in-jobber); [Zapier Zoho](https://zapier.com/apps/jobber/integrations/zoho-inventory)
- (UNVERIFIED, competitor) No inventory module in Jobber's plan comparison as of 3 Sep 2026 — [QuoteIQ](https://myquoteiq.com/features-jobber-doesnt-have/). Ply's comparison page calls Jobber inventory "Basic" and truck stock absent — [Ply vs Jobber](https://www.getply.com/lp/ply-vs-jobber/). RFP.wiki rates Jobber 3.0/5 on parts/truck-stock visibility — [RFP.wiki](https://www.rfp.wiki/crm-marketing/field-service-management/jobber)
- Conflict: Bigger Wrench review says an inventory feature "exists" but is not a product focus — [Bigger Wrench](https://biggerwrench.com/jobber-review/)

**Housecall Pro**
- Materials live in the Price Book (Materials tab) with part numbers, price, cost, units; CSV/Excel import/export — [HCP materials guide](https://help.housecallpro.com/en/articles/5456326-price-book-materials-guide); [HCP import/export](https://help.housecallpro.com/en/articles/7173129-price-book-import-or-export-services-and-materials)
- HCP's own article on inventory says many pros use **QuickBooks Online Plus** for inventory tracking; materials on invoices flow to QBO — [HCP inventory strategies](https://help.housecallpro.com/en/articles/2154660-effective-strategies-for-inventory-tracking-and-reporting)
- (UNVERIFIED, conflicting) Some reviews claim an inventory module with truck stock and low-stock alerts; others say truck/warehouse quantities are not native — [fieldservicetools.com](https://fieldservicetools.com/reviews/housecall-pro/); [toolsinthewild](https://toolsinthewild.com/hvac/inventory-management-software/); one source claims a basic PO workflow on MAX plan only — [QuoteIQ HCP FAQ](https://myquoteiq.com/compare/housecall-pro/faq/)

**ServiceM8**
- App and dispatch board show **stock levels synced from Xero, MYOB or QuickBooks Online**, visible when adding a material to a job; levels change only after invoices with tracked items are approved and synced — [ServiceM8 help: stock levels](https://support.servicem8.com/help-center/app/more-on-the-app/how-to-view-stock-levels-in-the-app-online.md); [ServiceM8 FAQ](https://support.servicem8.com/questions/general/servicem8-track-stock-levels-offer-inventory-management.md)
- No inventory add-on found in ServiceM8 add-ons list (there is an Asset Management add-on, for customer assets, not stock) — [ServiceM8 add-ons](https://www.servicem8.com/features-add-ons); [Asset Management blog, 2018](https://blog.servicem8.com/2018/11/asset-management-add-on-a-better-way-to-track-and-manage-assets/)

**Fergus**
- Fergus help says it **does not currently offer inventory or stock control**; "Stock on Hand" is a job-card tab used to add materials not on a supplier PO so they can be invoiced — [Fergus: managing stock on hand](https://help.fergus.com/en/articles/1247286-managing-stock-on-hand); [essentials](https://help.fergus.com/en/articles/7850621-managing-stock-on-hand-essentials)
- **Field Stock Pro** integration: warehouse + van stock, technicians scan parts to allocate to a Fergus job; Fergus stays system of record for jobs — [Fergus help: Field Stock Pro](https://help.fergus.com/en/articles/15723956-field-stock-pro-integration); [marketplace](https://fergus.com/marketplace/fieldstockpro/)

**Tradify**
- Native purchase orders (create/send from mobile, convert quote/job items to PO, drafts for approval) — [Tradify CA PO page](https://www.tradifyhq.com/ca/features/purchase-order-software)
- Stock via **Unleashed** integration: stock-on-hand and available quantities shown inside a job, POs and supplier invoices pushed to Unleashed; stock view is **web only, not mobile** — [Unleashed marketplace](https://www.unleashedsoftware.com/app-marketplace/tradify/)
- (UNVERIFIED, competitor) Tradify lacks truck-level counts and consumption alerts — [RestoTracker](https://www.restotracker.com/software/tradify/inventory-tracking)

**Workiz**
- Native **Inventory add-on**, must be enabled in Feature Center before creating locations — [Workiz help: locations](https://help.workiz.com/hc/en-us/articles/18055925809553-How-to-create-and-manage-inventory-locations); [Workiz help: add-on](https://help.workiz.com/hc/en-us/articles/18055926157585)
- Items have name, price, cost, SKU — [Workiz help: items](https://help.workiz.com/en/articles/6085473-how-to-create-and-manage-inventory-items)

**Service Fusion**
- Native: Inventory Management Dashboard, purchase orders, "Inventory Orders" that update stock on hand, multiple warehouses — [Service Fusion help](https://servicefusion.zendesk.com/hc/en-us/articles/360032125951)
- Conflict: competitor RepairDesk blog says Service Fusion has no inventory feature; contradicted by SF's own help — [RepairDesk](https://blog.repairdesk.co/?p=16423)

**mHelpDesk** — Native inventory tracking: on-hand amounts, reorder points, low-inventory notifications, parts on jobs/invoices deducted — [mHelpDesk inventory](https://mhelpdesk.com/features/inventory-tracking); multi-location — [mHelpDesk multi-location](https://mhelpdesk.com/features/multi-location-inventory-tracking)

**Zuper** — Vendor page: track stock availability across multiple warehouses; techs see inventory/spares in mobile app — [Zuper inventory](https://www.zuper.co/inventory-management-software). No help-docs found.

**FieldPulse** — Vendor pages: real-time stock across trucks, warehouses, job sites — [FieldPulse inventory](https://www.fieldpulse.com/features/inventory-management); [HVAC inventory](https://www.fieldpulse.com/solutions/hvac-inventory-software). No help-center pages found.

**Commusoft** — Native stock module: central stockroom + each van as a location — [Commusoft inventory](https://www.commusoft.com/features/inventory-management/); [help: getting started](https://help.commusoft.com/en/articles/216813-getting-started-with-stock-control); [help: overview](https://help.commusoft.com/en/articles/216815-stock-control-overview). Stock control launched 2019 — [Enterprise Times 2019](https://www.enterprisetimes.co.uk/2019/06/07/commusoft-brings-stock-control-to-field-service/)

**Kickserv** — Only a marketing line ("manage ... your inventory from any location") — [Kickserv technology services](https://www.kickserv.com/industries/technology-services). No help doc found.

**ServiceBox (Jobbox Software, Regina SK, founded 2011)** — Directories list "inventory management / inventory control"; integrates with Sage 50 Canada, Sage 300, QuickBooks desktop/online — [Capterra.ca](https://www.capterra.ca/software/136363/servicebox); [Slashdot](https://slashdot.org/software/p/ServiceBox/); [TrustRadius brochure PDF](https://media.trustradius.com/product-downloadables/UI/U9/B364OS6GKUR8.pdf)

### Inferences
- The five most popular small-business apps (Jobber, HCP, ServiceM8, Fergus, Tradify) all avoid real stock counts. This is a clear gap SafeRoutine can fill for small Ontario shops.
- "Stock lives in accounting" (ServiceM8, HCP→QBO) means stock updates only after invoicing/sync — slow and not per van.

### Gaps
- No vendor page opened in full (network block). Jobber/HCP status rests on official help pages that point elsewhere plus conflicting third-party claims.
- Kickserv and ServiceBox inventory depth: no documentation found.

## Q2. Van/truck stock locations, warehouse, transfers

### Takeaway
Only Workiz (add-on), Commusoft, mHelpDesk, FieldPulse, and (via partners) Jobber+Ply / Fergus+Field Stock Pro clearly support van-as-location. Service Fusion documents warehouses; truck locations were not confirmed.

### Cited Findings
- Workiz: custom locations; add stock to a location, move between locations, remove; see quantity, cost and sale value per location — [Workiz help](https://help.workiz.com/hc/en-us/articles/18055926157585)
- Commusoft: digital locations match physical ones (stockroom, engineers' vans), stock assigned to users and transferred between locations — [Commusoft](https://www.commusoft.com/en-gb/features/inventory-management/); [Multi-Location Stock](https://www.commusoft.co.uk/?p=3627)
- mHelpDesk: stock tracked per location; reorder points per site — [mHelpDesk](https://mhelpdesk.com/features/multi-location-inventory-tracking); [announcement](https://news.mhelpdesk.com/?p=2136)
- FieldPulse: trucks, warehouses, job sites as "hubs" — [FieldPulse](https://www.fieldpulse.com/features/inventory-management)
- Service Fusion: multiple warehouses in one Inventory Order — [SF help](https://servicefusion.zendesk.com/hc/en-us/articles/360032125951)
- Zuper: multiple warehouses (trucks not mentioned) — [Zuper](https://www.zuper.co/inventory-management-software)
- Fergus via Field Stock Pro: central warehouse + every van — [Fergus help](https://help.fergus.com/en/articles/15723956-field-stock-pro-integration)
- ServiceM8: no per-vehicle stock (per 2018 blog comment; dated, UNVERIFIED) — [ServiceM8 blog](https://blog.servicem8.com/?p=778)

### Inferences
- Modelling each van as a location (with transfers warehouse↔van↔van) is the standard pattern. SafeRoutine should do the same.

### Gaps
- Whether Service Fusion, Zuper and Kickserv support truck locations — not confirmed.

## Q3. Low-stock alerts, min/max, restock lists

### Takeaway
Commusoft (minimum level → auto PO), FieldPulse (per-truck thresholds → auto PO), mHelpDesk (reorder points + notifications), and Workiz (low-stock alerts) offer it. No one documented a simple "van restock list" (what to load back onto the van tonight) except partner apps.

### Cited Findings
- Commusoft: set desired stock and minimum; at minimum a PO is raised for the chosen supplier; reorder qty must be ≥ minimum or the PO will not generate — [Commusoft help](https://help.commusoft.com/en/articles/216813-getting-started-with-stock-control)
- FieldPulse: minimum thresholds per hub (truck/warehouse), alerts, auto-generated POs to preferred suppliers (vendor marketing) — [FieldPulse](https://www.fieldpulse.com/features/inventory-management)
- mHelpDesk: on-hand + reorder points, low-inventory notifications — [mHelpDesk](https://mhelpdesk.com/features/inventory-tracking)
- Workiz: "alerts when you're running low", automated restocking alerts — [Workiz feature page](https://workiz.com/features/inventory-management)
- Ply (Jobber partner): auto-replenishment, picklists — [Ply help](https://help.getply.com/video-tutorials/nU3C2sSry6JGCDDzMxKCAB/ply--jobber-integration/j9a17DoU1ZzXcBco1y7vJn)

### Inferences
- A per-van min/max with a one-tap "restock list" for the morning is a good, simple feature that the price-book apps lack.

### Gaps
- Max levels (as opposed to minimum) were not documented for any app.

## Q4. Purchase orders, suppliers, price-list import, Canadian supplier integrations

### Takeaway
POs are common (Fergus, Tradify, Workiz, Service Fusion, Commusoft). Fergus is strongest on supplier price books (drag-and-drop import, auto-sync with partner suppliers) but its partners are AU/NZ/UK. **No integration with Wolseley, Emco, Noble, Sinclair Supply, Master Group or Rexel/Nedco was found for any of these apps.**

### Cited Findings
- Fergus: drag-and-drop supplier price book import; re-upload only updates changed prices; some premium suppliers auto-sync — [Fergus price books](https://help.fergus.com/en/articles/3481143-price-books-in-fergus); [uploading](https://intercom.help/fergus/en/articles/387135-uploading-price-books)
- Fergus supplier integrations (Reece, J.A. Russell/Ideal Electrical, Mico) — price books, POs, invoice reconciliation, free on paid plans — [Fergus suppliers](https://fergus.com/features/integrations/suppliers); [J.A. Russell](https://fergus.com/tradehub/blog/ja-russell-integration/); [Mico](https://fergus.com/mico/)
- Fergus POs in mobile app (Fergus Go); supplier email autofill; mark invoices received — [Fergus Go POs](https://help.fergus.com/en/articles/10196782-adding-purchase-orders-to-jobs-in-fergus-go)
- Tradify POs incl. converting job/quote items — [Tradify](https://www.tradifyhq.com/ca/features/purchase-order-software)
- Workiz POs: vendor, items, quantities, costs, send from Workiz — [Workiz POs](https://workiz.com/features/purchase-orders)
- Service Fusion: POs from My Office/Jobs; receive and **partially receive** POs — [SF help](https://servicefusion.zendesk.com/hc/en-us/articles/360032125951)
- Commusoft: POs from a job or stock list; supplier database; PO tracking to delivery; engineers see POs in app — [Commusoft](https://www.commusoft.com/features/inventory-management/); [Supplier Database](https://www.commusoft.co.uk/?p=3616)
- HCP price book CSV import (no supplier feed found) — [HCP import](https://help.housecallpro.com/en/articles/7173129-price-book-import-or-export-services-and-materials)
- Search for Wolseley/Emco/Sinclair + field-service integration returned nothing relevant — [search landing, SourceForge Canada FSM list](https://sourceforge.net/software/field-service-management/canada/)

### Inferences
- A simple CSV price-list import (supplier SKU, cost, description) is enough for SafeRoutine; no competitor offers a live Canadian wholesaler feed, so this is not a disadvantage.

### Gaps
- No evidence either way for Canadian wholesaler EDI/punch-out in these apps.

## Q5. Barcode / QR scanning

### Takeaway
Barcode scanning is documented mainly in partner apps (Ply, Field Stock Pro) and vendor marketing (FieldPulse, mHelpDesk per third-party listing). Not found for Workiz, Jobber, HCP, ServiceM8, Tradify.

### Cited Findings
- FieldPulse blog mentions barcode scanning — [FieldPulse blog](https://www.fieldpulse.com/resources/blog/field-service-inventory-management)
- mHelpDesk: barcodes and kitting per third-party listing (UNVERIFIED) — [G2](https://www.g2.com/products/mhelpdesk/features)
- Ply: barcode scanning — [Ply help](https://help.getply.com/video-tutorials/nU3C2sSry6JGCDDzMxKCAB/ply--jobber-integration/j9a17DoU1ZzXcBco1y7vJn)
- Field Stock Pro (Fergus): scan parts to allocate to a job — [Fergus help](https://help.fergus.com/en/articles/15723956-field-stock-pro-integration)
- Workiz pages found make no mention of barcode — [Workiz](https://workiz.com/features/inventory-management)

### Gaps
- Commusoft, Service Fusion, Zuper barcode support not confirmed.

## Q6. Parts used on a job → auto deduct from van? Negative stock

### Takeaway
mHelpDesk and Workiz log usage against stock; ServiceM8 deducts only via accounting after invoice approval. **No source documented negative-stock handling for any app.**

### Cited Findings
- mHelpDesk: parts on job/invoice update inventory; used parts deducted — [mHelpDesk](https://mhelpdesk.com/features/inventory-tracking)
- Workiz: every usage, stock change, return is logged; items added to jobs/invoices — [Workiz help](https://help.workiz.com/hc/en-us/articles/18055926157585); [adding items to jobs](https://help.workiz.com/en/articles/6085835-adding-inventory-items-to-jobs-and-invoices)
- ServiceM8: stock in Xero/MYOB/QBO changes only after invoices are approved and synced — [ServiceM8 help](https://support.servicem8.com/help-center/app/more-on-the-app/how-to-view-stock-levels-in-the-app-online.md)
- Jobber+Ply: reserve materials when a job is booked — [Jobber product updates](https://productupdates.getjobber.com/79867-simplify-inventory-tracking-with-instant-access-to-materials-in-jobber-with-ply)
- Fergus Stock on Hand: added to job for costing/invoicing only, no count — [Fergus help](https://help.fergus.com/en/articles/1247286-managing-stock-on-hand)
- Reference (not in scope, larger tool): ServiceTitan separates quantity on hand from available (after holds) — [ServiceTitan](https://help.servicetitan.com/docs/inventory-items-overview)

### Inferences
- SafeRoutine should deduct from the tech's van at job completion, allow going below zero offline with a clear warning and a "fix count" task, rather than blocking the tech.

### Gaps
- Negative stock rules: not documented anywhere found.

## Q7. Stock counts, adjustments, audit trail

### Cited Findings
- Workiz: usage, stock changes and returns are logged — [Workiz help](https://help.workiz.com/hc/en-us/articles/18055926157585)
- Service Fusion: Inventory Orders add/remove stock per warehouse — [SF help](https://servicefusion.zendesk.com/hc/en-us/articles/360032125951)

### Takeaway
Little documented. Workiz has a usage log; others not confirmed.

### Gaps
- Cycle count / stocktake workflows were not found for any app in this set.

## Q8. Serialized items, refrigerant

### Takeaway
Only FieldPulse (vendor marketing) claims serialized tracking. **No app in this set documents refrigerant cylinder/usage tracking**; that exists in ServiceTitan (larger) and standalone apps.

### Cited Findings
- FieldPulse: unique IDs for serialized inventory, tracked by job and technician — [FieldPulse](https://www.fieldpulse.com/features/inventory-management)
- ServiceTitan refrigerant tracking form (added/recovered/recycled/disposed) — out-of-scope reference — [ServiceTitan](https://help.servicetitan.com/commercial/docs/set-up-and-use-refrigerant-tracking-for-epa-recordkeeping)
- Standalone apps: Trakref Pro (cylinder inventory, barcode cylinder tags) — [App Store](https://apps.apple.com/bt/app/trakref-pro/id1470153760); Freon Tracker — [App Store](https://apps.apple.com/us/app/freon-tracker/id6761001685)

### Inferences
- A cylinder log (cylinder ID, refrigerant type, weight in/out per job) inside SafeRoutine would beat every app in this list. Note: these sources are US EPA-focused; Ontario/Canadian refrigerant record rules must be checked separately (not researched here; do not assume).

### Gaps
- Serialized support for Workiz, Commusoft, Service Fusion, mHelpDesk not confirmed.

## Q9. Offline support on mobile

### Takeaway
Weak across the board for the popular apps; sources conflict on ServiceM8. FieldPulse and Service Fusion advertise offline mode. No source said inventory changes work offline.

### Cited Findings
- Jobber: view-only cached visits offline (per competitor table) — [Service Fusion blog](https://www.servicefusion.com/blog/introducing-offline-mode)
- Housecall Pro: view up to 10 jobs/day for today + next 2 days offline; edits/payments wait for signal — [Geekflare](https://geekflare.com/guides/best-field-service-management-software/)
- ServiceM8: "robust offline mode" per RealGreen; "no true offline mode" per Listicler — conflict — [RealGreen](https://www.realgreen.com/blog/lawn-care-software-offline); [Listicler](https://listicler.com/best/best-field-service-apps-solo-tradespeople)
- Service Fusion: has an offline mode — [SF blog](https://www.servicefusion.com/blog/introducing-offline-mode)
- FieldPulse: offline mode feature page — [FieldPulse offline](https://www.fieldpulse.com/features/offline-mode)
- Tradify+Unleashed stock view: web only, not mobile — [Unleashed](https://www.unleashedsoftware.com/app-marketplace/tradify/)

### Inferences
- Offline-first stock deduction (queue changes, sync later) is a real differentiator for SafeRoutine (basements, rural Ontario).

### Gaps
- Whether Workiz/Commusoft/FieldPulse inventory actions work offline — not found.

## Q10. Which plan includes inventory, and price

### Cited Findings
- Jobber: Canadian pricing page shows **USD** ("All prices in USD"); third-party figures conflict (G2 Apr 2026: Core $29, Connect $89, Grow $149, Plus $499; PricingSaaS: different numbers) — [Jobber CA pricing](https://www.getjobber.com/en-ca/pricing/); [G2](https://www.g2.com/products/jobber/pricing); [PricingSaaS](https://pricingsaas.com/companies/jobber). No plan includes inventory (UNVERIFIED).
- Housecall Pro: no plan clearly includes inventory; MAX-only PO claim UNVERIFIED — [QuoteIQ](https://myquoteiq.com/compare/housecall-pro/faq/)
- Tradify Canada (Xero app store): Lite CAD 62/mo, Pro CAD 68/mo (monthly, excl. tax); Software Advice says from CAD 65 — conflict — [Xero CA](https://apps.xero.com/ca/app/tradify); [Software Advice](https://www.softwareadvice.com/cpq/tradify-profile/)
- Workiz: inventory is an add-on; add-on price not found — [Workiz help](https://help.workiz.com/hc/en-us/articles/18055925809553)
- Service Fusion: inventory on Plus tier and up; vendor says $208–$533/mo annual or $245–$627 monthly (USD); third parties differ — [SF pricing](https://servicefusion.com/pricing); [G2](https://www.g2.com/products/service-fusion/pricing)
- Commusoft: stock control on Customer Journey Plan or higher; price not found — [Commusoft](https://www.commusoft.com/en-gb/features/inventory-management/)
- Kickserv (Capterra): START $60/mo (5 users), RUN $119 (10), SCALE $199 (20); which tier has inventory unknown — [Capterra](https://capterra.com/p/122541/Kickserv/)
- ServiceBox: from $35/user/month (Software Advice; currency not stated) — [Software Advice](https://www.softwareadvice.com/field-service/servicebox-profile/)
- Fergus supplier integrations free on paid plans — [Fergus](https://fergus.com/features/integrations/suppliers)

### Takeaway
Where inventory exists, it sits on a mid/upper tier or paid add-on (Workiz add-on, Service Fusion Plus+, Commusoft Customer Journey+). Most prices found are USD; CAD found only for Tradify.

### Gaps
- Prices for FieldPulse, Zuper, mHelpDesk, Commusoft, Workiz add-on: not found. CAD prices missing for most.

### Inferences (design notes for SafeRoutine, from all questions)
- Gaps competitors leave: (1) real per-van counts in the simple apps; (2) offline stock changes; (3) refrigerant cylinder log; (4) negative-stock handling; (5) stocktake/audit trail; (6) Canadian wholesaler price lists (none integrate — a CSV import is enough).
- Patterns worth copying: van = location (Workiz/Commusoft), minimum level → restock list/PO (Commusoft; note its "reorder qty ≥ minimum" rule), partial PO receiving (Service Fusion), incremental price-list re-import that only changes changed prices (Fergus).
