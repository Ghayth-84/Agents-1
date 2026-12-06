# Inventory / stock / restocking features of large and mid-market field-service apps (ServiceTitan, FieldEdge, BuildOps, Simpro, Salesforce Field Service, Dynamics 365 Field Service, IFS)

> **How this was researched (read first).** Research date: 2026-12-06. In this cloud session, direct page fetching was blocked for every vendor help site tried (help.servicetitan.com, helpguide.simprogroup.com, learn.microsoft.com, developer.salesforce.com all failed DNS resolution). All findings below come from **web-search results that quote or summarise the cited vendor pages**, not from reading each page in full. The URLs are the real vendor pages the search engine returned. Treat each claim as "seen in a search extract of that page". Anything a researcher must rely on for a design decision should be re-checked by opening the page. Where a claim comes from a competitor or aggregator (QuoteIQ, ServiceTrade, Ply, Capterra, etc.), it is labelled as such.
>
> Coverage is uneven: **ServiceTitan, Dynamics 365 and IFS (MWO) have real product docs**; **Simpro has good help-guide coverage**; **Salesforce has data-model docs**; **FieldEdge and BuildOps have almost no public product docs** (marketing pages only).

## 1. Truck/van stock vs warehouse stock: how locations are modelled; transfers

### Takeaway
Every app models a truck/van as just another stock location (a "warehouse", "storage device", "inventory location" or "remote warehouse") and moves stock by a transfer record. ServiceTitan and IFS add a link between the truck/location and the technician; IFS syncs only the technician's default van to the phone.

### Cited Findings
**ServiceTitan**
- The Inventory Locations page shows "location stock items for your trucks and warehouses that you have created in Settings"; you must have technicians assigned to trucks and business units assigned to those technicians before transferring — [ServiceTitan: Inventory locations overview](https://help.servicetitan.com/docs/inventory-locations-overview)
- Transfers "can occur between two trucks, two warehouses, or between warehouse and truck" — [ServiceTitan: Inventory transfers overview](https://help.servicetitan.com/docs/inventory-transfers-overview)
- Transfer statuses: Pending (created, nothing moved), Picked (left origin, not yet at destination), Received (at destination, complete), Canceled. Transfer Type is Standard or Replenishment. Bulk transfers can be imported from an XLSX template — [ServiceTitan: Inventory transfers overview](https://help.servicetitan.com/docs/inventory-transfers-overview)
- The overview of truck replenishment states ServiceTitan "does *not* allow you to track on-hand inventory in real-time (total inventory you currently have on the truck)" but tracks restock needs as materials are used (this is in the truck-replenishment overview; it may describe an older workflow) — [ServiceTitan: Truck inventory replenishment overview](https://help.servicetitan.com/docs/truck-inventory-replenishment-overview.md)
- A separate "Inventory Mobile App" exists (separate from ServiceTitan Mobile and the Field Mobile App); it is enabled at Settings > Inventory > Configuration and needs the "Access Inventory Mobile App" permission — [ServiceTitan: Receive purchase orders in the Inventory Mobile App](https://help.servicetitan.com/commercial/docs/receive-purchase-orders-in-the-inventory-mobile-app.md)

**FieldEdge**
- FieldEdge marketing: "Track your inventory all the way from the warehouse to the work order"; corrections "update inside of FieldEdge and QuickBooks" (not batch) — [FieldEdge site](https://fieldedge.com/?p=32)
- Warehouse inventory depends on QuickBooks: pricing table shows "Warehouse Inventory Management" only in the top tier, with footnote "only available to those who use QB Desktop Enterprise with Advanced Inventory" — [FieldEdge: Pricing plans](https://fieldedge.com/pricing-plans)
- A third-party (Ply) integration doc: materials added to a FieldEdge invoice are sent to Ply, which deducts them from the chosen location; each truck must exist as a Ply location; purchasing is not part of that integration — [Ply help: Using Ply inventory in your FieldEdge workflow](https://help.getply.com/en/articles/16204663-using-ply-inventory-in-your-fieldedge-workflow)

**BuildOps**
- "BuildOps tracks stock across warehouses, trucks, and job sites"; set min/max thresholds; see on hand, reserved and low across every location (marketing page) — [BuildOps: Purchasing and Inventory](https://buildops.com/features/purchasing-inventory)
- BuildOps resource article: "maintain accurate counts per vehicle, trigger restock off min/max, and log truck-to-truck transfers when crews swap routes"; "Stock counts reflect what's been entered; physical counts require a manual reconciliation step" (BuildOps-authored blog, not product docs) — [BuildOps: Field inventory management software](https://buildops.com/resources/field-inventory-management-software)

**Simpro**
- Stock lives in "storage devices" (vehicles and warehouses). Transfer via Materials > Stock > Options > Transfer Stock, or select items inside a device and choose "Transfer to Storage Device" — [Simpro help: Transfer Stock Between Storage Devices (updated Dec 18 2025)](https://helpguide.simprogroup.com/Content/Service-and-Enterprise/Transfer-Stock-Between-Storage-Devices.htm)
- A Stock Transfer Report exists — [Simpro help: Stock Transfer Report](https://helpguide.simprogroup.com/Content/Service-and-Enterprise/Stock-Transfer-Report.htm)
- US terminology: "inventory" and "inventory count" replace "stock" and "stock take" — [Simpro help: Stock Management Overview](https://helpguide.simprogroup.com/Content/Service-and-Enterprise/Stock-Management-Overview.htm)

**Salesforce Field Service**
- Stock sits on Location records with "Inventory Location" selected; a Product Item = stock of one product at one location; Product Transfers track movement between inventory locations; Shipments represent shipping between locations — [Salesforce: Field Service Inventory Management Data Model](https://developer.salesforce.com/docs/service/field-service-dev/guide/fsl-dev-soap-inventory.html)
- Product item quantity "is updated automatically when inventory is transferred or consumed" — [Salesforce: Field Service Inventory Management Data Model](https://developer.salesforce.com/docs/service/field-service-dev/guide/fsl-dev-soap-inventory.html)
- Mobile app store listing: "Seamlessly manage your Van Stock inventory or record product transactions using a Price Book" — [Apple App Store: Salesforce Field Service](https://apps.apple.com/us/app/id1163307568)

**Dynamics 365 Field Service**
- A warehouse is any company location holding inventory, "static and mobile locations, such as technician trucks" — [Microsoft Learn: Create a warehouse](https://learn.microsoft.com/en-us/dynamics365/field-service/create-warehouse)
- Inventory transfers move stock between warehouses, e.g. "if technicians meet in the field and transfer inventory from one truck to another"; transfers can also be done without transfer records via manual inventory journals — [Microsoft Learn: Manual inventory journals](https://learn.microsoft.com/en-my/dynamics365/field-service/manual-inventory-journals)
- Inventory Journal is "a ledger for all inventory changes" related to warehouses and products; products only track inventory if Field Service Type = Inventory — [Microsoft Learn: Inventory, purchasing and returns overview](https://learn.microsoft.com/tr-tr/dynamics365/field-service/inventory-purchasing-returns-overview)

**IFS (Cloud / MWO Service mobile app)**
- "MWO van stock is maintained in the Remote Warehouse"; back office connects it to the mobile user under Service/Maintenance/Basic Data/Users Connected to Warehouses — [IFS docs 24R2: My Stock in MWO](https://docs.ifs.com/ifsclouddocs/24r2/MobileWorkOrder/AboutMyStockinMWO.htm)
- A user "can be connected to one or more warehouses; however only the stock from user's default warehouse is synchronized to the mobile device"; only Picking-type locations with available stock are shown — [IFS docs 25R1: My Stock in MWO](https://docs.ifs.com/ifsclouddocs/25r1/MobileWorkOrder/AboutMyStockinMWO.htm)
- Stock movements on mobile include moving "unwanted or unusable stock from his/her warehouse to the central warehouse" — [IFS docs 24R2: Stock Movement in MWO](https://docs.ifs.com/ifsclouddocs/24r2/MobileWorkOrder/AboutStockMovementinMWO.htm)
- IFS can "manage central, remote and van stock, ship to site or parts pick-up" (marketing) — [IFS: Service logistics and repair](https://ifs.com/solutions/capabilities/service-logistics-and-repair)

### Inferences
- The universal pattern is "truck = location + transfer document with statuses". A small app can copy this cheaply: one Locations list (Shop, Van 1, Van 2...) and a Transfer record.
- ServiceTitan's two-step transfer (Picked → Received) protects against "in transit" stock disappearing; for a 2–10 van Ontario shop this is probably more process than needed — a one-step transfer with an undo/audit line is likely enough (design decision for the owner).

### Gaps
- FieldEdge: no public help article describing truck locations natively; appears to rely on QuickBooks Enterprise Advanced Inventory sites (unverified how FieldEdge maps trucks to QB sites).
- BuildOps: no public product documentation found; all claims are from BuildOps marketing/blog pages.

## 2. Min/max, reorder points, automatic replenishment; who approves

### Takeaway
ServiceTitan (templates with min/max per truck), Simpro (minimum + restock levels per storage device), BuildOps (min/max thresholds), Dynamics 365 (reorder point field) and IFS (algorithmic min/max) all support reorder levels. Only ServiceTitan clearly documents a generated "Replenishment" list that turns into transfers or POs. No app was found to document a formal approval step for replenishment itself.

### Cited Findings
- **ServiceTitan:** replenishment records are created "when the quantity available in the inventory location falls below the minimum reorder points given for each item at each inventory location in the template" — [ServiceTitan: Truck inventory replenishment overview](https://help.servicetitan.com/docs/truck-inventory-replenishment-overview.md)
- **ServiceTitan:** templates at Settings > Inventory > Templates hold min and max quantity per item; saving "will trigger future replenishment"; template changes "aren't applied instantly" — [ServiceTitan: Create and edit inventory templates](https://help.servicetitan.com/docs/create-and-edit-inventory-templates)
- **ServiceTitan:** fulfil replenishment from Inventory > Replenishment (Truck or Warehouse tab) by transfer from warehouse, or by PO; POs can be grouped one per vendor or per vendor + truck — [ServiceTitan: Replenish items using transfers](https://help.servicetitan.com/docs/replenish-items-using-transfers); [ServiceTitan: Replenish items with purchase orders](https://help.servicetitan.com/docs/replenish-items-with-purchase-orders); [ServiceTitan: Truck inventory replenishment workflows](https://help.servicetitan.com/docs/truck-inventory-replenishment-workflows.md)
- **ServiceTitan:** a troubleshooting article covers "replenishment is triggered when not necessary" — fix is to lower the template minimum — [ServiceTitan: Replenishment is triggered when not necessary](https://help.servicetitan.com/docs/replenishment-is-triggered-when-not-necessary.md)
- **ServiceTitan:** a transfer can use a vendor as replenishment source, which creates a PO — [ServiceTitan: Replenish items using transfers](https://help.servicetitan.com/docs/replenish-items-using-transfers.md)
- **Simpro:** per storage device, Options > Stock Levels: enter a Minimum Level and Restock Level per item; an alert fires when stock falls below the minimum — [Simpro help: Minimum and Restock Levels (updated Dec 15 2025)](https://helpguide.simprogroup.com/Content/Service-and-Enterprise/Minimum-and-Restock-Levels.htm)
- **Simpro:** "Restock a Storage Device" workflow exists (page last updated Dec 2023) — [Simpro help: Restock a Storage Device](https://helpguide.simprogroup.com/Content/Service-and-Enterprise/Restock-a-Storage-Device.htm); min/restock levels can be bulk-loaded by CSV import — [Simpro help: Import Storage Stock](https://helpguide.simprogroup.com/Content/Service-and-Enterprise/Import-Storage-Stock.htm)
- **BuildOps:** "Set min/max thresholds. See what's on hand, reserved, and low across every location" — [BuildOps: Purchasing and Inventory](https://buildops.com/features/purchasing-inventory). No automatic PO generation from min/max was found in BuildOps pages.
- **Salesforce:** Product Requests are "orders for products, which you might create when stock is running low", with Product Request Line Items — [Salesforce: Inventory Management Data Model](https://developer.salesforce.com/docs/platform/data-models/guide/field-service-inventory-management.html). No native min/max field was found.
- **Dynamics 365:** product inventory fields include on-hand, on-order, allocated and reorder point (the quantity at which a new PO should be placed) — [Microsoft Learn: Work with inventory and warehouses](https://docs.microsoft.com/en-gb/learn/modules/implement-work-order-management-agreements-inventory-and-purchasing/6-working-with-inventory-and-warehouses)
- **IFS:** "Special algorithms maintain min/max and reorder points and quantities that ensure the optimized level of stock in the field" (marketing fact sheet) — [IFS: Service parts management fact sheet](https://www.ifs.com/en/insights/assets/service-parts-management)

### Inferences
- A "restock list" (items under minimum per van, with suggested qty = max − on hand) is the core feature everyone has. It is simple to build offline in a single-file app.
- ServiceTitan's own troubleshooting article shows min/max templates cause false triggers; a small app should show *why* an item is on the list (on hand 2, min 3).

### Gaps
- Approval workflow for replenishment lists: not documented for any app (ServiceTitan approval exists only for technician requisitions — see section 3).
- Whether D365 auto-creates POs from the reorder point: not found (unverified; likely manual).

## 3. Purchase orders: from a job, from low stock; receiving; partial receipts; returns to supplier

### Takeaway
ServiceTitan has the fullest documented PO cycle (job POs from mobile, requisitions with approval, partial receipts, returns with vendor credit). Dynamics 365 has POs, receipts and a formal RMA/RTV return process. Salesforce has Product Requests and Return Orders. BuildOps emphasises AI receipt scanning and 3-way matching.

### Cited Findings
- **ServiceTitan:** technicians can create POs from the job in mobile "if they don't have the required items in the truck or the warehouse isn't close"; needs the Create purchase order permission — [ServiceTitan: Create purchase orders in ServiceTitan Mobile](https://help.servicetitan.com/docs/create-purchase-orders-in-servicetitan-mobile)
- **ServiceTitan:** technician requisition via Invoice > Request Items; stays Pending until an authorised approver approves/rejects; office converts to PO or fulfils by transfer — [ServiceTitan: Manage Parts & Purchase Orders](https://help.servicetitan.com/docs/manage-parts-purchase-orders-1)
- **ServiceTitan:** a PO type must have "Allow permitted technicians to send and receive POs of this type" enabled — [ServiceTitan: Manage Parts & Purchase Orders](https://help.servicetitan.com/residential-s-r/docs/manage-parts-purchase-orders-2)
- **ServiceTitan:** partial shipments — receive only items that arrived; PO goes to "Partially Received" until fulfilled — [ServiceTitan: Receive purchase orders](https://help.servicetitan.com/construction/docs/receive-purchase-orders)
- **ServiceTitan:** mobile receiving in Field Mobile App: Job > More > Purchase Orders > Start Receiving > add receipt photo > Receive PO — [ServiceTitan: Receive purchase orders in the Field Mobile App](https://help.servicetitan.com/mobile/docs/receive-purchase-orders-in-the-servicetitan-field-mobile-app.md)
- **ServiceTitan returns:** Inventory > Returns > Create New, choose vendor/items, optionally link to original PO; status Returned → Credit Received; vendor credit then batched/posted under Accounting; cannot revert once credit posted. Warehouse return type auto-creates an inventory adjustment; returns from jobs create a "Return to Vendor" adjustment. You cannot return items until a bill confirms PO receipt. QuickBooks Online: cannot export bills/credits/vendor payments — [ServiceTitan: Create and complete a return](https://help.servicetitan.com/docs/create-and-complete-a-return); [ServiceTitan: Return types](https://help.servicetitan.com/docs/return-types.md)
- **FieldEdge:** no PO documentation found. Ply's FieldEdge integration explicitly excludes purchasing — [Ply help](https://help.getply.com/en/articles/16204663-using-ply-inventory-in-your-fieldedge-workflow)
- **BuildOps:** field teams create POs from mobile; "AI PO Scanning": snap a receipt, OpsAI fills vendor, line items, dates; 3-way matching of PO, receipt and vendor bill; subcontracts are a separate PO type — [BuildOps: Purchasing and Inventory](https://buildops.com/features/purchasing-inventory); [BuildOps: OpsAI](https://buildops.com/platform/opsai); [BuildOps: AI 3-way PO matching](https://buildops.com/resources/ai-powered-3-way-po-matching-automation)
- **Simpro:** the mobile Stock module lets users create PO numbers assigned to stock rather than a job — [Simpro blog: Manage purchase orders with Simpro Mobile's stock module](https://www.simprogroup.com/blog/manage-purchase-orders-with-simpro-mobiles-stock-module)
- **Salesforce:** Product Requests (orders when stock is low) fulfilled by Product Transfers; Return Orders track "the return of a product item due to damage, order errors, or other reasons" — [Salesforce: Inventory Management Data Model](https://developer.salesforce.com/docs/platform/data-models/guide/field-service-inventory-management.html)
- **Dynamics 365:** create PO to add inventory to a warehouse or buy for a work order (Inventory > Purchase Orders > New); open POs show as Quantity on Order; receipt creates an inventory journal — [Microsoft Learn: Create a purchase order](https://learn.microsoft.com/en-us/dynamics365/field-service/create-purchase-order)
- **Dynamics 365:** returns start with an RMA and RMA receipt; returns to vendor add an RTV, with RTV substatuses — [Microsoft Learn: Process a return (RMA and RTV)](https://learn.microsoft.com/en-us/dynamics365/field-service/process-return)
- **Dynamics 365 + Supply Chain Management:** PO created in SCM; technician can document receipt onsite in Field Service — [Microsoft Learn: Integrate procurement between SCM and Field Service](https://learn.microsoft.com/dynamics365/fin-ops-core/fin-ops/data-entities/scm-field-service-procurement)
- **IFS:** mobile user can complete a parts pick-up and receive parts into the van at the same time; "Material Returns" returns uninstalled parts into inventory — [IFS docs 25R1: Material Handling in MWO Service](https://docs.ifs.com/ifsclouddocs/25r1/MobileWorkOrder/AboutMaterialHandlinginServiceOverview.htm)

### Inferences
- The common small-shop reality (tech buys a part at the counter for today's job) is served by ServiceTitan's "job PO from mobile + receipt photo" and BuildOps' "snap the receipt". For SafeRoutine, "log a counter purchase with a photo against the job" is likely more useful than a full PO system.
- ServiceTitan's rule "can't return until billed" is a real friction point; a small app can allow a return line without a bill.

### Gaps
- Partial-receipt handling for Simpro, Salesforce, BuildOps, IFS: not found.
- D365 partial receipts on PO: not confirmed in the extracts.

## 4. Supplier catalogs, price lists, punch-out, integrations (incl. Canadian suppliers)

### Takeaway
ServiceTitan and Simpro have supplier catalog integrations, but none of the Canadian HVAC/plumbing distributors named in the brief (Wolseley Canada, Emco, Noble, Sinclair Supply, Master Group, Deschênes, Nedco) appeared in any result. Wesco (Canada/US) is the only Canada-listed one, in Simpro.

### Cited Findings
- **ServiceTitan:** two supplier integration types: Catalog Integration (adds supplier items to pricebook) and Full Procurement Integration (POs and pricing checks) — [ServiceTitan: Available supplier integrations](https://help.servicetitan.com/docs/available-supplier-integrations)
- **ServiceTitan:** Full Procurement partners listed include Consolidated Supply Co., Ferguson, Gensco, Johnstone Supply, Hajoca brands, Trane, Winsupply, R.E. Michel, American Standard, Moore Supply; new supplier requests go through the Marketplace; "Tier 1 integrations typically take 4–6 weeks" — [ServiceTitan: Available supply chain integrations](https://help.servicetitan.com/docs/available-supply-chain-integrations)
- **ServiceTitan:** Pricebook > Pricebook Connect > Catalogs to browse vendor catalogs or upload purchase history; vendor cost updates may take 30–60 minutes to appear — [ServiceTitan: Map provider catalogs with Pricebook Connect](https://help.servicetitan.com/roofing/docs/map-provider-catalogs-to-your-pricebook-with-pricebook-connect)
- **Simpro:** Rexel integration imports catalogues and price lists, ordering, and syncs Rexel invoices to the right job (marketplace listing appears to be Australian; Canadian availability unverified) — [Simpro Marketplace: Rexel](https://marketplace.simprogroup.com/apps/rexel)
- **Simpro:** Wesco Anixter integration for pricing and product data, listed for Canada and the United States — [Simpro Marketplace: Wesco Anixter](https://marketplace.simprogroup.com/apps/wesco-anixter)
- **Simpro:** Simplementary "Oprema" listed as available in Canada, brings live pricing and stock — [Simpro Marketplace: Oprema](https://marketplace.simprogroup.com/apps/oprema-for-simpro-89d4acf5-374d-4537-a1f9-88f142657e22.md)
- **Simpro:** supplier/wholesaler integration category — [Simpro Marketplace: Supplier / Wholesaler](https://marketplace.simprogroup.com/t/integration-type/supplier-slash-wholesaler-integrations.md)
- **FieldEdge:** "FieldEdge Flat Rate" price book synced across office, fleet and QuickBooks; mobile version formerly "Coolfront Mobile" — [FieldEdge: Flat rate pricing software](https://fieldedge.com/flat-rate-pricing-software/)
- **BuildOps:** accounting/ERP integrations QuickBooks, Sage Intacct, NetSuite, Viewpoint Spectrum, Vista (no supplier catalogs named) — [BuildOps: Purchasing and Inventory](https://buildops.com/features/purchasing-inventory)
- **Dynamics 365:** each product/service must be associated with one or more price lists — [Microsoft Learn: Create product or service](https://learn.microsoft.com/nl-nl/dynamics365/field-service/create-product-or-service)

### Inferences
- Canadian distributor integration is a real gap in the big US apps. A small app can do "import supplier price list from CSV/Excel" (most Canadian distributors give customers spreadsheets) — this would be at par or better for Ontario users. (Whether Wolseley/Emco etc. provide such files is unverified.)

### Gaps
- No search result confirmed any integration with Wolseley Canada, Emco, Noble, Sinclair Supply, Master Group, Deschênes or Rexel Canada/Nedco for any of the 7 apps. This is "not found", not proven absent.
- Salesforce / IFS supplier catalogs or punch-out: not researched in depth (no results).

## 5. Barcode / QR scanning on mobile

### Takeaway
ServiceTitan (Inventory Mobile App and Field Mobile App), Simpro Mobile and Dynamics 365 have documented scanning. D365's scanning needs an internet connection; ServiceTitan's newer Field Mobile App matches barcodes on-device so it works offline.

### Cited Findings
- **ServiceTitan Inventory Mobile App:** scanning used to receive POs, complete picklists and run inventory counts; barcode must be assigned to the item in Pricebook first; once a barcode is used in a transaction it can't be reassigned — [ServiceTitan: Itemized barcode scanning in the Inventory Mobile App](https://help.servicetitan.com/docs/itemized-barcode-scanning-in-the-inventory-mobile-app.md)
- **ServiceTitan Field Mobile App (26.0 release, labelled "Coming Soon"):** barcode matching runs on the device, so scanning works offline; new barcodes arrive with next sync; only active pricebook items in Equipment and Materials; requires the Purchasing module — [ServiceTitan: Scan pricebook barcodes in the Field Mobile App](https://help.servicetitan.com/docs/scan-pricebook-barcodes-in-the-servicetitan-field-mobile-app)
- **ServiceTitan:** inventory barcode scanning page — [ServiceTitan: Inventory barcode scanning](https://help.servicetitan.com/residential-s-r/docs/inventory-barcode-scanning)
- **Simpro Mobile 11.5** added a stock and catalogue barcode scanner to add parts to jobs; barcodes must first be applied to catalogue items in Simpro Premium — [Simpro: Simpro Mobile 11.5 release](https://helpguide.simprogroup.com/Content/Releases/simpro-mobile-11.5.htm); [Simpro help: Barcoding (updated Jan 2026)](https://helpguide.simprogroup.com/Content/Service-and-Enterprise/Barcoding.htm)
- **Dynamics 365:** barcode-enabled fields show an icon that opens the camera; default search covers assets, work orders etc. — products must be added by customising search; scanning uses Dataverse search, which "requires an active internet connection" — [Microsoft Learn: Scan barcode](https://learn.microsoft.com/en-us/dynamics365/field-service/mobile/scan-barcode); not set up by default — [Microsoft Learn training: Barcode scanning](https://learn.microsoft.com/en-us/training/modules/configure-field-service-mobile/4-barcode)
- **BuildOps:** no barcode scanning found; its mobile "AI PO Scanning" reads receipts, not barcodes — [BuildOps: Purchasing and Inventory](https://buildops.com/features/purchasing-inventory)

### Inferences
- On-device (offline) barcode matching is a selling point ServiceTitan is only now adding (26.0). A single-file offline web app can do this with the browser BarcodeDetector API or a JS library — feasible, but browser support varies (unverified for iOS Safari; needs testing).

### Gaps
- Salesforce, FieldEdge, IFS barcode scanning for inventory: not found / unverified.

## 6. Parts used on a job: auto-deduct from the van? What happens when the van count goes negative?

### Takeaway
ServiceTitan, Simpro, Salesforce, D365 and IFS all deduct from the technician's location when parts are recorded as used. ServiceTitan explicitly allows negative balances (caused by using parts before a PO receipt is posted) and fixes them with adjustments. D365 separates "allocated" from "used".

### Cited Findings
- **ServiceTitan:** "inventory quantity does not increase until the Receipt is posted. If techs are selling parts before the Receipt is recorded, you will get negative inventory balances" — [ServiceTitan: Manage Parts & Purchase Orders](https://help.servicetitan.com/v1/docs/manage-parts-and-purchase-orders.md)
- **ServiceTitan:** items can only be serialised if available quantity is not negative; correct negatives with inventory adjustments first — [ServiceTitan: Manage Parts & Purchase Orders](https://help.servicetitan.com/docs/manage-parts-purchase-orders-2)
- **ServiceTitan:** a technician permission "Allow technician to consume items not on their truck" exists in the Purchasing module — [ServiceTitan: Purchasing module home](https://help.servicetitan.com/residential-s-r/docs/purchasing-module-home)
- **Simpro:** techs add stock from a storage device to a job in Simpro Mobile; settings decide if techs may use only their assigned device or any device — [Simpro help: Stock Allocation (Mobile)](https://helpguide.simprogroup.com/Content/simPRO-App/Service-Module/Stock-Allocation.htm)
- **Simpro:** when a tech uses a part not in their device, Simpro checks the system default storage device for availability; when marking material used it first checks stock pre-assigned to the cost centre — [Simpro help: Stock Allocation (Mobile)](https://helpguide.simprogroup.com/Content/simPRO-App/Service-Module/Stock-Allocation.htm)
- **Simpro:** once stock is assigned to a job from a device, it "cannot be removed from the job unless it is assigned back to the storage device" (keeps stock value correct) — [Simpro help: Adjust Stock Allocated to Jobs](https://helpguide.simprogroup.com/Content/Service-and-Enterprise/Adjust-Stock-Allocated-to-Jobs.htm)
- **Salesforce:** consumption recorded as Product Consumed records which decrement the product item; to track consumption only (no inventory), set a Price Book Entry and leave Product Item blank — [Salesforce: Field Service Inventory Management Data Model](https://developer.salesforce.com/docs/service/field-service-dev/guide/fsl-dev-soap-inventory.html)
- **Dynamics 365:** allocating a product to a work order creates a journal that raises allocated qty; when Line Status = Used "the inventory at the related warehouse is deducted by the quantity of the work order product" — [Microsoft Learn: Inventory, purchasing and returns overview](https://learn.microsoft.com/tr-tr/dynamics365/field-service/inventory-purchasing-returns-overview)
- **IFS:** "Material Returns" lets users return uninstalled parts to inventory — [IFS docs 25R1: Material Handling in MWO Service](https://docs.ifs.com/ifsclouddocs/25r1/MobileWorkOrder/AboutMaterialHandlinginServiceOverview.htm)
- **FieldEdge (via Ply):** materials added to a FieldEdge invoice are deducted from the chosen Ply location — [Ply help](https://help.getply.com/en/articles/16204663-using-ply-inventory-in-your-fieldedge-workflow)
- **BuildOps:** techs log parts used from mobile (marketing) — [BuildOps: Purchasing and Inventory](https://buildops.com/features/purchasing-inventory)

### Inferences
- Allowing negative stock (with a clear warning and a "fix later" list) matches field reality — techs install a part before the office records the receipt. Blocking the job would be worse. This is a design decision for the owner.
- Salesforce's "consumption-only" mode (record parts on a job without tracking stock) is a good pattern for a small app: let a company start with just "parts used on job" and turn on van stock later.

### Gaps
- Whether Simpro, Salesforce, D365 or IFS block or allow negative van stock: not found.

## 7. Serialized parts/equipment, warranty registration, refrigerant tracking

### Takeaway
ServiceTitan and Salesforce document serialised inventory; Simpro announced it recently; standard D365 appears to need add-ons. Refrigerant tracking found only in ServiceTitan, and only as a per-job form (amounts added/recovered/recycled/disposed), not cylinder inventory. No app was found with documented warranty registration tied to inventory.

### Cited Findings
- **ServiceTitan serialised:** to increase qty on an adjustment you add new serial numbers; to decrease you select existing serials — [ServiceTitan: Create, edit and copy inventory adjustments](https://help.servicetitan.com/docs/create-edit-and-copy-inventory-adjustments)
- **ServiceTitan serialised cost:** weighted average costing does not apply to serialised items; they use the exact unit cost of the serial number — [ServiceTitan: Set an inventory costing method](https://help.servicetitan.com/docs/set-an-inventory-costing-method)
- **ServiceTitan refrigerant:** Refrigerant Tracking form logs refrigerant type, quantity added/recovered/recycled/disposed, equipment, technician certification, leak/verification details, per equipment per job; form must be configured; can be required before job completion — [ServiceTitan: Set up and use Refrigerant Tracking for EPA recordkeeping](https://help.servicetitan.com/docs/set-up-and-use-refrigerant-tracking-for-epa-recordkeeping); [ServiceTitan: Fill out a Refrigerant Tracking form in the Field Mobile App](https://help.servicetitan.com/residential-s-r/docs/fill-out-a-refrigerant-tracking-form-during-a-job-in-the-servicetitan-field-mobi)
- **ServiceTitan refrigerant thresholds** are US EPA (15 lb, 125% leak report, 3-year records) and the page itself says to verify against current rules — [ServiceTitan (construction): Refrigerant Tracking](https://help.servicetitan.com/construction/docs/set-up-and-use-refrigerant-tracking-for-epa-recordkeeping-1). These are US rules, **not Ontario/Canada** (Ontario rules not researched here).
- **Salesforce serialised:** Product has a Serialized checkbox; for serialised products, product item qty starts at 0 and updates with each serial number created; unit of measure must be Each; cannot deserialise while any inventory has non-zero qty — [Salesforce: Field Service Inventory Management Data Model](https://developer.salesforce.com/docs/service/field-service-dev/guide/fsl-dev-soap-inventory.html)
- **Simpro:** a Simpro webinar presents a "new serialised inventory feature" — [Simpro webinar: Tech Tuesday – Supplier POs, Inventory and Bookkeeper](https://www.simprogroup.com/resources/webinars/tech-tuesday-mastering-supplier-pos-inventory-and-bookkeeper). No help-guide article found.
- **Dynamics 365:** a partner (JourneyTEAM) states standard Field Service lacked serialised inventory controls and built a custom solution (partner claim) — [JourneyTEAM: Serialized inventory solution for D365 Field Service](https://www.journeyteam.com/blog/serialized-inventory-solution-for-microsoft-dynamics-365-for-field-services)
- **IFS:** supports alternates, replacements, revisions and condition codes (marketing) — [IFS: Service parts management fact sheet](https://www.ifs.com/en/insights/assets/service-parts-management)

### Inferences
- Refrigerant *cylinder* tracking (cylinder ID, starting weight, amount used per job, recovery cylinders) was not found in any of these apps. For Ontario HVAC/refrigeration techs this is a potential place to do better — but the Ontario/federal legal requirements must be checked from real sources first (CLAUDE.md rule: never invent a code rule).
- Serialised tracking is relevant mainly for equipment (furnaces, water heaters, ACs) — link serial to customer site + install date rather than full serialised stock.

### Gaps
- Warranty registration (sending serials to manufacturers) — not found for any app.
- Refrigerant tracking in FieldEdge, BuildOps, Simpro, Salesforce, D365, IFS — not found.
- Canadian/Ontario refrigerant record rules — out of scope here, not researched.

## 8. Cycle counts / stock audits, adjustment reasons, audit trail

### Takeaway
ServiceTitan (four count types, permissions, adjustments), Simpro (stocktakes with pending/approve), D365 (inventory journal ledger), Salesforce (immutable product item transactions) and IFS (mobile van stock count reports) all support counts and an audit trail.

### Cited Findings
- **ServiceTitan:** count types: Cycle (selected items or from a template), Item (one item across locations), Full (all items at a location), Beginning — [ServiceTitan: Inventory counts](https://help.servicetitan.com/docs/inventory-counts.md)
- **ServiceTitan:** for variances, post an inventory adjustment to match, or recount high-variance items; Create/Edit/Complete/Cancel Inventory Count permissions are off by default except Admin — [ServiceTitan: Inventory counts home](https://help.servicetitan.com/commercial/docs/inventory-counts-home)
- **ServiceTitan:** adjustment use cases: human recording errors, damaged items, wastage/shrinkage, write-offs — [ServiceTitan: Create, edit and copy inventory adjustments](https://help.servicetitan.com/docs/create-edit-and-copy-inventory-adjustments)
- **Simpro:** stocktake from Materials > Stock > Options > Stock Take or Materials > Stock Takes; can be saved Pending and finished later; stock updates as of the approved date, not the count date — [Simpro help: Stock Adjustments and Stocktakes (updated Dec 15 2025)](https://helpguide.simprogroup.com/Content/Service-and-Enterprise/Stock-Adjustments-and-Stocktakes.htm)
- **Simpro:** Inventory Tracking page covers stock transactions and accounting posting — [Simpro help: Inventory Tracking](https://helpguide.simprogroup.com/Content/Service-and-Enterprise/Inventory-Tracking.htm)
- **Salesforce:** Product Item Transactions are created automatically and are immutable (source is a Trailblazer community post, secondary) — [Trailblazer Community](https://trailhead.salesforce.com/trailblazer-community/feed/0D5KX00000pPFvx0AG)
- **Dynamics 365:** Inventory Journal = ledger of all inventory changes; manual journals can adjust (negative qty decrements); adjustments/transfers synced to SCM become read-only once Posted — [Microsoft Learn: Manual inventory journals](https://learn.microsoft.com/en-my/dynamics365/field-service/manual-inventory-journals); [Microsoft Learn: Synchronize inventory transfers and adjustments](https://learn.microsoft.com/en-us/dynamics365/supply-chain/sales-marketing/synchronize-inventory-adjustments)
- **IFS:** "The Stock Count Reports feature allows mobile users to do a physical inventory count of the van stock and record the result in a Count Report generated in back office" — [IFS docs 25R1: Material Handling in MWO Service](https://docs.ifs.com/ifsclouddocs/25r1/MobileWorkOrder/AboutMaterialHandlinginServiceOverview.htm)
- **BuildOps:** physical counts need manual reconciliation (BuildOps blog) — [BuildOps: Field inventory management software](https://buildops.com/resources/field-inventory-management-software)

### Inferences
- An append-only movement log (every change = one line: who, when, location, item, +/−, reason, job) is the shared foundation (Salesforce transactions, D365 journals). In an offline-first app this log also makes sync conflicts easier (merge logs, recompute totals).
- Van-count-on-phone (IFS) is valuable for small shops: tech counts his own van monthly.

### Gaps
- A fixed reason-code dropdown for adjustments: not found documented in any app (ServiceTitan lists use cases, not codes).

## 9. Costing method (FIFO, average, last cost), markup / price book links

### Takeaway
ServiceTitan is the only app with a documented costing choice: standard cost (primary vendor cost from pricebook, default) or weighted average. Others not found.

### Cited Findings
- **ServiceTitan:** default standard costing uses the item's primary vendor cost in Pricebook; weighted average optional (Settings > Inventory > Configuration), calculated from bill costs; editing a bill within 30 days recalculates the average, older edits don't; serialised items excluded — [ServiceTitan: Set an inventory costing method](https://help.servicetitan.com/docs/set-an-inventory-costing-method)
- **ServiceTitan:** Pricebook Pro is a separate add-on (no official price) — [ServiceTitan: Pricebook Pro overview](https://help.servicetitan.com/docs/pricebook-pro-overview)
- **Salesforce:** van stock and product transactions tied to a Price Book (app listing) — [Apple App Store: Salesforce Field Service](https://apps.apple.com/us/app/id1163307568)
- **Dynamics 365:** products must be on one or more price lists — [Microsoft Learn: Create product or service](https://learn.microsoft.com/nl-nl/dynamics365/field-service/create-product-or-service)
- **IFS 26R1:** automated pricing adjustments and contract-based discounts during service execution (IFS blog) — [IFS blog](https://blog.ifs.com/?p=33276)

### Inferences
- For a small app, "last cost" (or a single cost field the owner updates) plus a markup rule is enough; weighted average adds complexity and, per ServiceTitan's own docs, one wrong bill price corrupts it.

### Gaps
- Costing method for Simpro, FieldEdge (likely inherits QuickBooks), BuildOps, Salesforce, D365, IFS: not found.

## 10. Offline behaviour of the mobile app for inventory

### Takeaway
Salesforce and IFS state offline-first mobile apps; D365 offers offline profiles; ServiceTitan's new on-device barcode matching works offline. None documents exactly how van stock quantities behave and reconcile when several offline devices sync.

### Cited Findings
- **Salesforce:** "Offline-first design with intelligent data priming and offline actions" — [Apple App Store: Salesforce Field Service](https://apps.apple.com/us/app/id1163307568); offline mode configuration guide — [Salesforce: Configure Offline Mode in the Field Service Mobile App](https://developer.salesforce.com/docs/service/field-service-dev/guide/sfs-gs-lwc-fs-offline.html)
- **IFS:** MWO Service app has "robust offline capabilities for use in locations and situations where network connectivity is bad, sporadic or simply not allowed" — [Apple App Store: IFS MWO Service](https://apps.apple.com/app/id6744721354); only the default warehouse's stock syncs to the device — [IFS docs 25R1: My Stock in MWO](https://docs.ifs.com/ifsclouddocs/25r1/MobileWorkOrder/AboutMyStockinMWO.htm)
- **Dynamics 365:** mobile works offline via an offline profile — [Microsoft Learn training: Offline configuration](https://learn.microsoft.com/en-us/training/modules/configure-field-service-mobile/3-offline); but barcode scanning uses Dataverse search which needs internet — [Microsoft Learn: Scan barcode](https://learn.microsoft.com/en-us/dynamics365/field-service/mobile/scan-barcode)
- **ServiceTitan:** Field Mobile App 26.0 (Coming Soon) — offline barcode scanning; example "technician working in a basement with no signal scans materials offline and finishes the invoice" — [ServiceTitan: Scan pricebook barcodes in the Field Mobile App](https://help.servicetitan.com/docs/scan-pricebook-barcodes-in-the-servicetitan-field-mobile-app)

### Inferences
- True offline inventory (counts, transfers, usage while offline, merged later) is weakly documented even in enterprise apps — a clear chance for SafeRoutine to do better, if sync conflicts are designed carefully (append-only movement log; never overwrite a quantity).

### Gaps
- FieldEdge, BuildOps, Simpro offline inventory behaviour: not found.
- ServiceTitan Inventory Mobile App offline: not found.

## 11. Pricing tier / add-on that includes inventory; published prices

### Takeaway
Only Microsoft and Salesforce publish per-user prices. ServiceTitan, FieldEdge, BuildOps, Simpro and IFS are quote-only. FieldEdge puts warehouse inventory in its top tier and requires QuickBooks Desktop Enterprise with Advanced Inventory.

### Cited Findings
- **Dynamics 365 Field Service:** US$105 user/month (annual); Contractor plan US$50 user/month — [Microsoft: Dynamics 365 Field Service pricing](https://www.microsoft.com/en-us/dynamics-365/products/field-service/pricing)
- **Salesforce Field Service:** one regional page lists Dispatcher and Technician $175, Field Service Plus $230, Agentforce 1 Field Service $650 user/month; a newer page lists Contractor+ $80, Field Service+ Core $250, Field Service+ Advanced $450, Field Service Max $650. Pages differ by region/version; which tier includes inventory objects was not found — [Salesforce: Field Service pricing (Canada)](https://www.salesforce.com/ca/service/field-service-management/pricing/); [Salesforce: Field Service and Operations pricing](https://www.salesforce.com/products/field-service/pricing)
- **ServiceTitan:** no public pricing; inventory is a module (Inventory / Purchasing modules referenced in help) — [ServiceTitan: Pricing](https://www.servicetitan.com/pricing); [ServiceTitan: Inventory module home](https://help.servicetitan.com/residential-s-r/docs/inventory-module-home). Competitor estimate (QuoteIQ, biased): ~$245–$398 per tech/month base — [QuoteIQ](https://myquoteiq.com/servicetitan-pricing-per-month/)
- **FieldEdge:** tiers Select / Premier / Elite, quote-based; "Warehouse Inventory Management" shown only in Elite, footnoted as needing QB Desktop Enterprise with Advanced Inventory — [FieldEdge: Pricing plans](https://fieldedge.com/pricing-plans)
- **BuildOps:** pricing not disclosed; listed add-ons Payments+, Fleet+, CRM+ (none inventory) per PricingSaaS (third party) — [PricingSaaS: BuildOps](https://pricingsaas.com/companies/buildops); [BuildOps: Pricing](https://buildops.com/pricing)
- **Simpro:** quote-based; Premium plan lists "Real-Time Inventory Management and Purchasing" (Capterra) — [Capterra: Simpro pricing](https://www.capterra.com/p/10529/Simpro-Enterprise/pricing/)
- **IFS:** no public list price ("contact IFS") — [Capterra UK: IFS](https://www.capterra.co.uk/software/116489/ifs)

### Inferences
- For a small Ontario shop, inventory in these apps is either top-tier (FieldEdge), part of a quote-only package (ServiceTitan, Simpro, BuildOps), or a CA$100+/user enterprise licence. A simple inventory section included in a low-cost offline app would be a real difference.

### Gaps
- Exact prices in CAD for most apps; ServiceTitan inventory module/add-on price; Simpro tier split; IFS FSM pricing — all unverified/unpublished.
