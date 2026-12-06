# Canadian trade suppliers, supplier integrations, and refrigerant / regulated-item tracking (for SafeRoutine inventory)

Research date: 2026-12-06. Method: web search plus direct download of the Ontario regulation text.

**Limits of this research. Read these first:**
- The research environment could not open ontario.ca/laws pages, canlii.org, laws-lois.justice.gc.ca, or help.servicetitan.com directly. These returned HTTP 403, could not be resolved, or the connection was refused.
- The Ontario regulation text **was** read in full. The source was the official e-Laws Word download, https://www.ontario.ca/laws/docs/elaws_regs_100463_e.doc. Its header says "Consolidation Period: From January 1, 2011 to the e-Laws currency date. No amendments." The file's internal metadata was last saved in January 2011. **Currency is unverified.** Someone must open https://www.ontario.ca/laws/regulation/100463 in a browser and confirm that there are still no amendments.
- Many supplier and app findings come from search-engine summaries of the pages, not from full page reads. Where a claim rests only on a vendor's marketing or a third party, it is marked that way.
- Nothing here is legal advice. Every legal item is marked **"needs lawyer/owner check"** before SafeRoutine relies on it, as `projects/safe-routine/CODE-RULES.md` requires.

---

## A1. Which wholesalers serve Ontario trades, and what digital ordering do they offer?

### Takeaway
Most large Canadian wholesalers offer a **web store or account portal** with account-specific pricing. Some also offer a mobile app (Nedco), EDI (Nedco/Rexel, and reportedly Wolseley via a third party), or quote-to-order (Wolseley, Bartle & Gibson). I found **no public API and no public price-file (CSV) download** offered to small contractors by any Canadian supplier. Price files and EDI appear to be arranged account by account through the supplier's sales or EDI team.

### Cited Findings

**Wolseley Canada (plumbing, HVAC/R, waterworks)**
- Its own e-commerce platform is "Wolseley Express". It offers 24/7 account access on desktop or mobile, saved item lists for reordering, and conversion of online quotes into orders. — [Wolseley Express](https://wolseleyinc.ca/wolseley-express.html)
- Sells to contractors, construction companies, municipalities and homeowners through about 220 branches. — [Wolseley Canada](https://wolseleyinc.ca/); [About](https://wolseleyinc.ca/about.html)
- EDI: a third-party integrator (Zenbridge) says it has a pre-built connector for the EDI documents Wolseley Inc. Canada supports. This is **vendor marketing, unverified**, and it does not list the transaction sets. — [Zenbridge](https://zenbridge.io/trading-partners/wolseleyinccanada-edi-integration)
- I found no Wolseley Canada punch-out page. Ferguson (US) offers PunchOut catalogs, but I could **not confirm** whether this applies to Wolseley Canada. The corporate relationship between Ferguson and Wolseley Canada is also **unverified**. — [Ferguson PunchOut](https://www.ferguson.com/content/pro-services/online-services/eprocurement-services/punch-out-catalogs/)
- UK only, not Canada: Commusoft (a UK field-service app) advertises a Wolseley integration with "seamless purchase orders and live part prices within Commusoft". Wolseley UK is a separate business from Wolseley Canada. — [Commusoft – Wolseley](https://www.commusoft.co.uk/software-integrations/wolseley/)

**Master Group (HVAC-R; HQ in the Montreal area, many Ontario branches)**
- Ontario branches are listed in Mississauga, Etobicoke, Ottawa, Hamilton and other cities. — [ACHR News directory – Mississauga](https://www.achrnews.com/directories/2937-hvacr-directory/listing/10615-the-master-group-mississauga-on); [Ottawa](https://www.achrnews.com/directories/2937-hvacr-directory/listing/11201-the-master-group-ottawa-on)
- A job listing describes Master as "Canada's largest HVAC-R distributor" with 85 branches. — [Workopolis job listing](https://www.workopolis.com/jobsearch/viewjob/PxzYUVcnfeXZ0I7UDoKo2YR1sEM9oXEHUisOhaSFBKg_rekkEVQABdfXL7sYiz7P)
- A web agency's case study says Master's online store ("Virtual Branch") runs on Adobe Commerce. It is said to give 24/7 access to catalogues, real-time inventory, technical documents and personalized pricing, with ordering from a phone on the job site. **This is vendor marketing.** It is not clear whether there is a native app. — [Kinex Media case study](https://www.kinexmedia.com/master/)

**EMCO Corporation (plumbing, HVAC, waterworks, industrial)**
- A national wholesale distributor, founded in London, Ontario in 1906. Sources give between 200 and 250+ locations. — [York U careers profile](https://careers.yorku.ca/career-fair-profiles/emco-corporation-3); [SmartRecruiters](https://careers.smartrecruiters.com/emcocorporation)
- **Not found:** no source described EMCO's online ordering, app, EDI or price files. The company site is https://emco.ca/ and needs a direct check.

**Nedco (Rexel Canada banner, electrical)**
- Orders can be placed through the nedco.ca website or the mobile app, by email or phone, or in person at its branches. — [Nedco About](https://www.nedco.ca/cnd/aboutUs)
- A Nedco brochure lists EDI and says account-specific pricing, product information and order status are available online 24/7. — [Nedco West brochure (PDF)](https://www.nedco.ca/medias/sys_Nedco/root/h79/h29/8828879831070/Nedco-West-Welcome-Brochure-Web.pdf)
- A Rexel Canada membership profile lists EDI, EFT and bar coding among its procurement options. — [CCIB – Rexel Canada](https://www.ccib.ca/main/member/rexel-canada-electrical-inc/)

**Westburne (Rexel Canada banner, electrical)**
- Serves electrical contractors and commercial/industrial customers, with Ontario hubs in Mississauga and Kitchener. Offers online ordering through web shops. (Search summary of OECM/Rexel pages; I did not read the full page.) — [OECM – Nedco/Rexel](https://oecm.ca/supplier-partners/nedco-division-rexel-canada-electrical-inc/); [Rexel Canada](https://rexel.ca/)

**Gescan (electrical)**
- One source describes Gescan as Western Canada's largest privately owned electrical distributor, with 28 branches in BC, AB, SK and MB. A Nedco brand page says the Gescan brand "is not available for purchase in this region". **Its Ontario presence is unverified.** — [Nedco – Gescan brand page](https://www.nedco.ca/cnd/Brand/GESCAN-LTD-/c/BRGES01)

**Bartle & Gibson (plumbing/HVAC/electrical; mostly Western Canada)**
- Its e-commerce portal offers: past orders, invoices with online payment, quotes you can accept or decline, saved payments, user administration with access levels, and project lists. New accounts go to the credit department. — [B&G create account](https://www.bartlegibson.com/create-an-account); [B&G customer user manual 2024 (PDF)](https://res.cloudinary.com/wholesale-plumbing/image/upload/v1721399706/bg/WEB/account_activation/user_manuals/User_Manual_Customers_2024.pdf)
- Its 2025–2026 catalogue uses QR codes for live pricing, stock and ordering. — [BG Connect catalogue](https://issuu.com/bartlegibson/docs/2025-2026_bg_connect_catalogue)
- **Ontario presence not verified.**

**Sinclair Supply, Deschênes, Noble, Ainsworth, Ferguson Canada**
- **Not found.** No source in this round described their digital ordering. (Ainsworth is a service contractor, not a wholesaler, so it may not belong on this list. This is unverified.)

### Inferences
- For an offline-first app with no server, the realistic supplier "integrations" are: (1) **manual CSV/Excel import** of a price list that the contractor gets from their account rep or exports from the supplier portal; (2) **deep links** to the supplier's web store, for example opening a search for a part number; (3) **emailing or sharing a PO** as PDF or CSV to the branch. Live price sync, EDI and punch-out all need a server and a contract with the supplier.
- Every supplier controls account-specific pricing behind a login. No public price feed was found.

### Gaps
- No primary source for EMCO, Sinclair Supply, Deschênes, Noble or Ferguson Canada digital ordering. Their websites need a direct check.
- No public documentation from any Canadian supplier on a CSV price-file format, an API, punch-out (cXML/OCI) for contractors, or e-invoice formats.
- Counter-pickup or "order online, pick up at branch" was not confirmed for any supplier in the sources found.

---

## A2. Which field-service apps advertise integration with these suppliers, and what does the integration do?

### Takeaway
ServiceTitan has the clearest supplier program. **Johnstone Supply** is a "Full Procurement" partner with PO integration plus real-time pricing and availability. **Ferguson** product and pricing sync is in place, and Ferguson PO sending is newer. ServiceTitan's own pages disagree about Ferguson's status. I found **no** field-service app that advertises an integration with a **Canadian** wholesaler (Wolseley Canada, EMCO, Master, Nedco and others).

### Cited Findings
- ServiceTitan keeps a list of available supplier integrations. Johnstone Supply is listed as a Full Procurement partner with purchase-order integration and real-time pricing and availability. — [ServiceTitan – available supplier integrations](https://help.servicetitan.com/docs/available-supplier-integrations) (seen only as a search summary; the page could not be opened)
- Johnstone Supply items and contractor-specific costs load directly into the ServiceTitan Pricebook. A PO is rejected if business units, trucks and warehouses are not set up to match the vendor integration settings. — [ServiceTitan – Johnstone Supply P2P integration FAQ](https://help.servicetitan.com/construction/docs/johnstone-supply-p2p-integration-faq)
- Ferguson integration: users map the Ferguson catalog, watch for updates, create POs and send them to Ferguson. Ferguson catalog items can be added to a PO even if they are not in the pricebook. — [ServiceTitan – Ferguson Product and Pricing Integration](https://help.servicetitan.com/docs/ferguson-product-and-pricing-integration); [ServiceTitan partner page – Ferguson](https://www.servicetitan.com/partners/ferguson)
- **Conflict:** the main ServiceTitan availability table reportedly marks Ferguson PO integration as "Coming Soon", while the Ferguson guide describes sending POs. — [ServiceTitan – available supplier integrations](https://help.servicetitan.com/docs/available-supplier-integrations) vs [Ferguson integration doc](https://help.servicetitan.com/docs/ferguson-product-and-pricing-integration)
- Commusoft (UK): Wolseley UK purchase orders and live part prices. — [Commusoft – Wolseley](https://www.commusoft.co.uk/software-integrations/wolseley/)
- Generic FSM tools (FieldEquip, Field Ascend) advertise purchase orders tied to work orders and job costing, and POs triggered by inventory thresholds. They name no specific supplier. — [FieldEquip](https://www.fieldequip.com/field-service-work-order-management/); [Field Ascend](https://field-ascend.com/en-us/field-service-purchase-order-software)

### Inferences
- The integrations that exist fall into three types: **(a) catalog/price sync** into the app's pricebook, **(b) electronic PO send**, and **(c) real-time availability**. All of them are server-to-server, account-specific and contract-based. SafeRoutine cannot copy this without a backend and supplier agreements.
- For SafeRoutine's first version, the useful parts to copy are the **data model**: supplier, supplier part number, cost, date the price was last updated, and the PO linked to a job. Live sync can come later.

### Gaps
- Winsupply, Housecall Pro, Jobber, FieldEdge and Simpro supplier integrations were not researched within the search budget.
- No evidence of any Canadian wholesaler integration with an FSM app. This is "not found", not "does not exist".
- The details of how invoices are matched to POs in ServiceTitan were not confirmed.

---

## A3. Common data formats a small app could import without a server

### Takeaway
I found no published Canadian standard for a trade price file that SafeRoutine could target. The Canadian electrical channel (Electro-Federation Canada) is moving toward **ETIM** product classification. Other than that, the practical format is whatever CSV or Excel export a supplier or account rep provides.

### Cited Findings
- Electro-Federation Canada (EFC) and ETIM North America have a strategic alliance on the "digitization, standardization and overall exchange of technical product data in the electrical channel". — [ETIM International news](https://www.etim-international.com/?p=1275); [EFC](https://www.electrofed.com/?p=1764)
- EFC statistical programs deliver product data summaries "in excel format". These are industry statistics, not price files. — [EFC 2025 Stats Brochure (PDF)](https://www.electrofed.com/wp-content/uploads/2025/08/EFC-2025_Stats-Brochure_EN_v3.pdf)
- Some consumer field apps scan barcodes for equipment serial numbers (example: the 608Log app). — [608Log – App Store](https://apps.apple.com/us/app/608log/id6762030337)

### Inferences
- A server-free import should accept **CSV/XLSX with user-mapped columns**: supplier part #, manufacturer part #, UPC/GTIN (optional), description, unit, cost, list price, and date. Phone-camera barcode scanning of UPC/GTIN could match parts, but this depends on the data the supplier provides. (This is a design suggestion, not a sourced fact.)

### Gaps
- I found no source for a Canadian plumbing/HVAC price-file standard, for any IDEA/IDW use in Canada, or for how GTIN/UPC appears in Canadian supplier files.

---

## B1. What records must Ontario technicians/companies keep for refrigerant?

### Takeaway
**Ontario Regulation 463/10** (Environmental Protection Act) requires the following. Anyone who services or tests refrigeration equipment must **promptly create records** of refrigerant bought, discharged, used and recaptured. A **leak-test notice** must be attached to the equipment. Records and notices must be **kept for 2 years**, by the **employer** if the work was done in the course of employment. Refilling generally needs a no-leak notice that is no more than 6 months old. Servicing requires an Ontario refrigerant-handling certificate (the "ODP card"), valid for 5 years. The **federal** Halocarbon Regulations (2003) apply only to systems owned by the federal government, federal works or undertakings, or systems on federal or Aboriginal land. **All of this needs lawyer/owner check, and currency on e-Laws is unverified.**

### Cited Findings: O. Reg. 463/10 (all from the official e-Laws text: [e-Laws page](https://www.ontario.ca/laws/regulation/100463), [e-Laws .doc download read for this research](https://www.ontario.ca/laws/docs/elaws_regs_100463_e.doc))

Scope (s. 1 definitions):
- "refrigeration equipment" means an air-conditioning, heat pump, refrigeration or freezer unit, including a motor-vehicle A/C, designed to contain, containing, or having contained a class 1 or class 2 ozone depleting substance or a halocarbon. — s. 1
- "halocarbon" includes listed HFCs and PFCs (for example HFC-32/R-32 and HFC-125), plus "(u) any hydrofluorocarbon or perfluorocarbon not specifically listed", "(v) any isomer", and "(w) any mixture that contains any of the substances listed". — s. 1

Discharge:
- No person shall discharge, or permit the discharge of, refrigerant containing a class 2 ODS or a halocarbon into the natural environment or within a building. — s. 19(1)
- A discharge of **100 kg or more** must be reported to the Ministry of the Environment "as soon as reasonably possible". — s. 19(2)

Who may service:
- No person shall service or test refrigeration equipment that contains refrigerant unless the person is **certified under s. 34**, and the person or their employer owns recovery equipment, or has a written contract giving immediate access to it. — s. 22(1)
- Leak tests must follow Environment Canada's *Environmental Code of Practice for Elimination of Fluorocarbon Emissions from Refrigeration and Air Conditioning Systems* (March 1996, as amended). The tester must tell the owner the results. — s. 17, s. 22(4)–(5)
- Refrigerant must not be used to fill or refill equipment for the purpose of testing it. Motor-vehicle A/C is an exception. — s. 22(2)–(3)

**Service records (the main rule for SafeRoutine):** s. 23(1) says a person who services or tests refrigeration equipment "shall promptly create records containing":
1. All amounts and types of refrigerant purchased or obtained for the servicing or testing, and the **name of the seller or supplier**.
2. The **amount of any discharge** and the **explanation** for it, whether or not it happened during the servicing or testing.
3. The **date**, the **name of the person** doing the work and, if done as part of their job, the **employer**.
4. A **description** of the servicing or testing, the **amount and type(s) of refrigerant used**, the **type(s) recaptured**, and an **estimate of the amount recaptured**.
- The refrigerant type must be described using the regulation's own substance names, as defined in s. 1 (for example "HFC-32"). — s. 23(2)

**Leak-test notice attached to the equipment:** s. 23(3) says it must show: (a) the date of the test; (b) the person's name; (c) **the number and expiry date of the person's s. 34 certificate**; (d) the employer's name, if applicable; (e) the results; (f) if there is a leak, a statement that **no person shall add refrigerant until the leak is repaired**.
- For mobile equipment or vehicle A/C, the notice may go on the driver's door frame. — s. 23(4)
- No person may remove the notice except to replace it with a new one. — s. 23(6)

**Retention:** a copy of each s. 23(1) record and each s. 23(3)/(4) notice must be kept for **two years from the date of the servicing or testing**, by (a) the **employer**, if the work was done as part of employment, or (b) otherwise by the person who did it. — s. 23(7)

Refilling:
- Refilling is allowed only if the person is certified, (b) there is a notice under s. 23(3)/(4) **no more than six months old showing no leaks**, and (c) there is no apparent damage that could cause discharge. — s. 25(1)
- (b) and (c) may be skipped only when there is no reasonable alternative and failing to refill poses an immediate danger to human life or health, or to crops, animals or food at farm or food facilities. — s. 25(2)
- If any s. 25(1) requirement is not met, the **owner** must promptly report to the Director, leak-test and repair within 7 days, and send a report that includes a copy of the latest notice. — s. 25(3)
- No refilling with **class 1 ODS** of equipment whose compressors total more than **22 kW**. — s. 26(1)

Containers, sales and "no refrigerant" notices:
- Refrigerant in containers may be sold or transferred only to a buyer who is buying for resale, is certified under s. 34, or employs a certified person. — s. 29(2)
- Sellers charge a deposit of at least $25 per container and must record each sale: date, amount and type, purchaser name, and the certificate number and expiry date of the purchaser (or of the purchaser's certified employee). Sellers keep these records for 2 years. — s. 30(2)–(5)
- A certified person who decides that equipment or a container no longer holds refrigerant must attach a notice. The notice shows the date, name, certificate number and expiry date, employer, and a statement that it holds no refrigerant. A copy is kept for 2 years by the employer, or else by the person. — s. 32(1)–(3)
- Equipment or containers that held refrigerant may not be dismantled, destroyed or disposed of unless that s. 32 notice is attached. — s. 41(1)

Certificate (the "ODP card"):
- A certificate requires a Director-approved course with training and testing. Out-of-province certificate holders have a separate route. — s. 34(1), (3)
- The certificate shows the holder's name, a certificate number and an expiry date. It is **valid for five years**. — s. 34(6)–(7)

### Cited Findings: Ontario/HRAI guidance (secondary to the regulation)
- An Ozone Depletion Prevention (ODP) certificate card is needed to buy and handle refrigerants in Ontario. It does **not** by itself qualify a person to repair refrigeration equipment. — [Ontario – Certificate to handle refrigerants](https://www.ontario.ca/page/certificate-handle-refrigerants)
- HRAI runs the ODP course and renewals. Ontario ODP certifications are valid for 5 years. The HRAI renewal page lists a fee (reported as $67.80 incl. HST; **may have changed**) and a 90-day online renewal window after expiry. — [HRAI – ODP card renewal](https://www.hrai.ca/odp-card-renewal); [HRAI – ODP/ODS online program](https://www.hrai.ca/odp-ods-online-program)

### Cited Findings: federal rules
- The Federal Halocarbon Regulations, 2003 (SOR/2003-289) apply to systems owned by the federal Crown, a federal board or agency, a Crown corporation, or a federal work or undertaking. They also apply to systems on Aboriginal or federal lands. — [Justice Laws – SOR/2003-289](https://laws-lois.justice.gc.ca/eng/regulations/SOR-2003-289/page-1.html)
- ECCC guidance says the land-based test applies "regardless of who owns the system, including private sector companies and contractors". — [ECCC guide (PDF)](https://www.canada.ca/content/dam/eccc/migration/main/ozone/c735c008-600e-412c-9bf2-bf85407f103e/com932_ec-20halocarbon_e_web.pdf) (search summary only)
- A federal fact sheet says that when a system is installed, serviced, leak tested, repaired or charged, a written record with the information in form CSC/SCC 1265-01e must be kept on site in a service log, and the owner must keep logs, notices and records for at least **five years**. — [Fact Sheet – Federal Halocarbon Regulations, 2003 (PDF)](https://publications.gc.ca/collections/collection_2014/ec/En14-108-1-2013-eng.pdf) (search summary only; the regulation text itself was not read)
- A replacement was proposed: "Federal Halocarbon Regulations, 2020" (Canada Gazette Part I, 14 Nov 2020). **Whether it has been finalized is unverified.** — [Canada Gazette I, 2020-11-14](https://gazette.gc.ca/rp-pr/p1/2020/2020-11-14/html/reg2-eng.html)

### Inferences (not legal conclusions; need lawyer/owner check)
- Because the "halocarbon" definition covers any HFC/PFC and any mixture containing one (s. 1 (u), (w)), common blends such as R-410A, R-454B and R-134a seem to fall under s. 19–25. Whether pure HFOs (for example R-1234yf) count as "hydrofluorocarbons" here is **unverified**.
- A SafeRoutine "refrigerant log" per job and per equipment should hold at least the s. 23(1) fields. The leak-test notice should be printable with the s. 23(3) fields, including the tech's ODP certificate number and expiry. The tech profile therefore needs those two fields, plus an expiry warning (5-year validity).
- Retention: the company (employer) keeps the records for 2 years under the Ontario rule. If any customer is federal or on federal/First Nations land, the federal 5-year owner rule and log form may apply. The app should not delete records before at least 5 years, and the retention setting should be an owner/lawyer decision.
- The "no refill unless there is a no-leak notice ≤ 6 months old" rule (s. 25) could drive an in-app warning before logging a charge. This is a product decision, so ask the owner.

### Gaps
- The e-Laws **currency** of O. Reg. 463/10 could not be confirmed online (403). Check https://www.ontario.ca/laws/regulation/100463 for amendments after 2011.
- The current text of the federal regulation and form CSC/SCC 1265-01e was not read. The status of the 2020 replacement was not confirmed.
- I did not check whether the 1996 Environment Canada Code of Practice (which s. 22(4) refers to) adds more record duties.
- There may be other Ontario rules (TSSA, Ontario Regulation 347 waste rules for recovered refrigerant) that were not researched.

---

## B2. What do apps do for refrigerant tracking?

### Takeaway
Apps track refrigerant **per job, per piece of equipment, and per cylinder**: amounts added, recovered, recycled and disposed of, leak-rate calculation, repair-deadline reminders, and technician certification. All the apps found are built around the **US EPA Section 608** rules, not Ontario's O. Reg. 463/10.

### Cited Findings
- **ServiceTitan "Refrigerant Tracking"** is a custom form that captures amounts added, recovered, recycled or disposed of "on a per-equipment, per-job basis". Technicians fill it in the Field Mobile App after adding refrigerant as a material on the invoice. The office gets an email alert and matches the invoice quantity to the total pounds. It needs account configuration by support. One page suggests keeping records for at least 3 years (US context). ServiceTitan pages disagree on the leak-rate threshold (5–50 lb vs 15+ lb). — [ServiceTitan – Set up and use Refrigerant Tracking for EPA recordkeeping](https://help.servicetitan.com/commercial/docs/set-up-and-use-refrigerant-tracking-for-epa-recordkeeping); [ServiceTitan – Fill out a Refrigerant Tracking form (FMA)](https://help.servicetitan.com/residential-s-r/docs/fill-out-a-refrigerant-tracking-form-during-a-job-in-the-servicetitan-field-mobi) (search summaries; pages not opened)
- **608Log (iOS)**: logs refrigerant and leak rates on site, produces signed service records, scans equipment serial-number barcodes, and gives reminders tied to repair deadlines. Requires iOS 17 or later. — [608Log – App Store](https://apps.apple.com/us/app/608log/id6762030337)
- **Freon Tracker (iOS/Android)**: a digital logbook for charge and recovery events. Tracks cylinders, unit details and refrigerant types. Captures tech and customer signatures and **works offline**. — [Freon Tracker – Google Play](https://play.google.com/store/apps/details?id=com.freon_tracker.app&hl=en_US); [Freon Tracker – App Store](https://apps.apple.com/us/app/freon-tracker/id6761001685)
- **Kaieco**: cylinder custody (in, out, net change, transfers, on hand). Priced from $35 per tech per month (billed annually), with a $75 tier that has a 5-tech minimum. (Vendor page; prices may change.) — [Kaieco](https://kaieco.com/)
- **iFactory**: links purchase, charge, recovery, transfer and disposal events to a specific **cylinder ID**. — [iFactory](https://ifactoryapp.com/industries/hvac/digital-refrigerant-log-for-hvac-epa-compliance)
- **OXmaint**: automatic leak-rate calculation, 30-day repair countdowns, technician certification management, and cylinder inventory. — [OXmaint – EPA 608](https://oxmaint.com/industries/hvac/epa-608-refrigerant-tracking-compliance-software); [OXmaint – cylinder tracking](https://oxmaint.com/industries/hvac/hvac-refrigerant-inventory-cylinder-tracking-software)
- Paper option: printed "EPA 608 Refrigerant Tracking Logbook" (one job per page; cylinder IDs and transfers). — [Amazon listing](https://us.amazon.com/Refrigerant-Tracking-Logbook-Small-Contractors/dp/B0GQLPRZYC)
- US context only (not Ontario law): under the 2024 HFC rule (40 CFR Part 84), owners of appliances with a full charge of 15 lb or more keep records of appliance identity, location and service dates. — [eCFR 40 CFR Part 84](https://www.ecfr.gov/current/title-40/chapter-I/subchapter-C/part-84) (search summary)

### Inferences
- Common feature set to consider for SafeRoutine: a **cylinder register** (ID, refrigerant type, supplier, purchase date, tare and gross weight, current estimated contents, status in-use/recovery/returned, $25 deposit status per s. 30); **per-job events** (charge, recover, recycle, transfer, dispose) linked to the equipment and cylinder; **leak test** records with a printable notice; and tech **certificate number and expiry**.
- No app was found that is built around Ontario's s. 23 fields. This could set SafeRoutine apart, but only once the owner and a lawyer have checked the rule mapping.

### Gaps
- **MeasureQuick, Bluon, Chemours and Arkema apps, and "RefTrak": not found** in this round. Their features are unverified.
- No Canadian (Ontario-specific) refrigerant tracking app was found.

---

## B3. Regulated-item tracking for gas-trade parts (CSA-certified parts, gas valve serial numbers, CO alarms)

### Takeaway
**Not found.** This round produced no official source and no app page about tracking CSA-certified components, gas valve serial numbers or CO alarms in field-service apps.

### Cited Findings
- Only related item: some apps scan barcodes for equipment serial numbers (608Log). — [608Log – App Store](https://apps.apple.com/us/app/608log/id6762030337)
- ServiceTitan has an "installed equipment" tracking feature (page title only; contents not read). — [ServiceTitan – Track & manage installed equipment](https://help.servicetitan.com/residential-s-r/docs/track-manage-installed-equipment-2)

### Inferences
- An "installed equipment / parts installed" record (manufacturer, model, serial, certification mark, install date, job) would be the natural place for gas-valve and CO-alarm details. Whether Ontario law **requires** any of this was **not researched**, so do not add it as a rule.

### Gaps
- TSSA (O. Reg. 212/01 Gaseous Fuels, CSA B149.1) record duties for parts and appliances were not covered here. They belong in `CODE-RULES.md` research with official sources.
- The Ontario Fire Code and Building Code CO-alarm rules were not researched in this round.
- No app or source was found for recall or serial tracking of gas components.
