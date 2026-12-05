# SafeRoutine — Trade Rules Research (Electrical, Plumbing, No-licence trades)

> **Research aid, not legal advice; the owner must approve each rule.**
> Nothing in this file is an app rule yet. Every suggested rule below starts as **Not checked**
> (same status values as `CODE-RULES.md`). It supports rule **R34** (trade paths) in `CODE-RULES.md`.

- Research date: 2026-12-05. e-Laws pages showed "e-Laws currency date November 27, 2026".
- All official text was read in a headless browser from ontario.ca (e-Laws and the 2024 Building
  Code Compendium), esasafe.com and skilledtradesontario.ca. Nothing was taken from memory without a mark.
- Wording below is our own short summary. Only a few words are quoted.

## How to read the labels

| Label | Meaning (simple English) |
|---|---|
| **LAW** | I read it in the Act or regulation itself (e-Laws or the official Building Code Compendium). Section number is exact. |
| **GUIDANCE** | Written on an official authority website (ESA or Skilled Trades Ontario), but it is their explanation, not the law text. Strong, but not a section number. |
| **PRACTICE** | Common industry practice. Not found in law. A company may choose it. |
| **UNKNOWN** | I could not find or could not read the official source. Do **not** build an app rule on it until checked. |

Short words used: **LEC** = Licensed Electrical Contractor (a business licensed by ESA). **ME** = Master Electrician.
**CofQ** = Certificate of Qualification (from Skilled Trades Ontario). **BOSTA** = Building Opportunities in the
Skilled Trades Act, 2021. **ESA** = Electrical Safety Authority. **OESC** = Ontario Electrical Safety Code.
**OBC** = Ontario Building Code. **Compulsory trade** = a trade where the law says you must be certified (or a registered apprentice) to do the work (في العربية: مهنة إلزامية الترخيص).

## Sources read (with URLs)

| # | Source | URL | Read? |
|---|---|---|---|
| S1 | Electricity Act, 1998, Part VIII (Electrical Safety), s. 112.1–113.22 | https://www.ontario.ca/laws/statute/98e15 | Yes (Part VIII) |
| S2 | O. Reg. 570/05 Licensing of Electrical Contractors and Master Electricians (last amendment 184/24) | https://www.ontario.ca/laws/regulation/050570 | Yes, whole |
| S3 | O. Reg. 164/99 Electrical Safety Code (adopts CSA C22.1:24 + Ontario Amendments dated June 12, 2024) | https://www.ontario.ca/laws/regulation/990164 | Yes, whole (3 sections). **The Code itself (rules) was NOT readable** — it is a CSA/ESA document, not on e-Laws |
| S4 | O. Reg. 12/23 Administrative Penalties (Electricity Act) | https://www.ontario.ca/laws/regulation/230012 | Partly (s. 1–2) |
| S5 | BOSTA, S.O. 2021, c. 28 | https://www.ontario.ca/laws/statute/21b28 | s. 1–11 read |
| S6 | O. Reg. 876/21 Prescribed Trades and Related Matters | https://www.ontario.ca/laws/regulation/210876 | Yes, whole |
| S7 | O. Reg. 875/21 Scopes of Practice | https://www.ontario.ca/laws/regulation/210875 | s. 1–2, 24, 44, 45, 56, 99, 103 |
| S8 | O. Reg. 877/21 General (BOSTA) | https://www.ontario.ca/laws/regulation/210877 | s. 1–10 |
| S9 | O. Reg. 873/21 Definition of Journeyperson | https://www.ontario.ca/laws/regulation/210873 | Yes |
| S10 | Building Code Act, 1992 | https://www.ontario.ca/laws/statute/92b23 | s. 1, 6.1, 8, 10.2, 11–14, 15.9 |
| S11 | O. Reg. 163/24 Building Code (adopts NBC 2020 + Ontario amendments; in force 2025-01-01; revokes 332/12) | https://www.ontario.ca/laws/regulation/r24163 | Yes, whole (4 sections) |
| S12 | 2024 Building Code Compendium — Div. C Part 1 (permits, notices, inspections) | https://www.ontario.ca/document/2024-building-code-compendium/part-1-general-0 | 1.3.1.1–1.3.1.3, 1.3.5 |
| S13 | 2024 Building Code Compendium — Div. B Part 7 (Plumbing) | https://www.ontario.ca/document/2024-building-code-compendium/part-7-plumbing | Searched only (not read in full) |
| S14 | 2024 Building Code Compendium — Div. C Part 3 (Qualifications) | https://www.ontario.ca/document/2024-building-code-compendium/part-3-qualifications | 3.2.1–3.2.4.1 |
| S15 | O. Reg. 215/01 Fuel Industry Certificates (TSSA Act) | https://www.ontario.ca/laws/regulation/010215 | s. 3, 20–22 |
| S16 | ESA pages: Notifications and inspections; Hiring an LEC; Working with General Contractors; DIY; Certificate of Acceptance; Final inspection; Preparing for inspection; Property owner obligations; LEC; ME; Standards of conduct; Compliance and oversight; Identifying an unlicensed contractor | https://esasafe.com/compliance/what-you-need-to-know/ · https://esasafe.com/compliance/hiring-a-licensed-electrical-contractor/ · https://esasafe.com/compliance/general-contractors/ · https://esasafe.com/compliance/diy-electrical-work/ · https://esasafe.com/compliance/certificate-of-acceptance/ · https://esasafe.com/notifications-and-inspections/what-is-a-final-inspection/ · https://esasafe.com/compliance/preparing-for-your-inspection/ · https://esasafe.com/business-and-property-owners/property-owner-obligations/ · https://esasafe.com/contractors/licensed-electrical-contractor/ · https://esasafe.com/contractors/master-electrician/ · https://esasafe.com/contractors/standards-of-conduct-and-guidelines/ · https://esasafe.com/contractors/compliance-and-oversight/ · https://esasafe.com/consumer-protection/identifying-an-unlicensed-electrical-contractor/ | Yes |
| S17 | Skilled Trades Ontario: compulsory trades; non-compulsory trades; trades table (codes); trade pages (309A, 442A, 306A); public register; sponsor page | https://www.skilledtradesontario.ca/about-trades/work-in-the-compulsory-trades/ · https://www.skilledtradesontario.ca/about-trades/work-in-the-non-compulsory-trades/ · https://www.skilledtradesontario.ca/about-trades/trades-information/ · https://www.skilledtradesontario.ca/trade-information/electrician-construction-and-maintenance/ · https://www.skilledtradesontario.ca/trade-information/industrial-electrician/ · https://www.skilledtradesontario.ca/trade-information/plumber/ · https://www.skilledtradesontario.ca/public-register/ | Yes |

**Not readable / not allowed in this environment (marked UNKNOWN below):** the OESC rule text (Section 2 Ontario
amendments, e.g. notification, defect and disconnection rules), ESA's "Guideline to the Duties and Responsibilities of
LECs and DMEs" (PDF, not opened), City of Toronto and other municipal by-laws (toronto.ca not allowed), backflow-tester
certification rules (municipal / OWWA, not allowed). One e-Laws request got "403 Forbidden" once; it worked on retry.

---

## Part 1 — ELECTRICAL (Ontario)

### 1A. Who may do electrical work

| # | Rule (our words) | Label | Exact source |
|---|---|---|---|
| E-L1 | No person may **operate an electrical contracting business** without an electrical contractor licence (LEC licence). | LAW | O. Reg. 570/05 s. 3 (S2) |
| E-L2 | The LEC must make sure **all electrical work done for it** follows all laws (incl. the Electrical Safety Code, health and safety, consumer protection). | LAW | O. Reg. 570/05 s. 4(1) |
| E-L3 | The LEC must **designate one or more Master Electricians**. One ME may be the designated ME for **only one** LEC at a time. | LAW | O. Reg. 570/05 s. 4(2)–(3), s. 7(2) |
| E-L4 | The designated ME is responsible for the **"personal planning and direct supervision"** of the electrical work done for the LEC, and for code compliance. | LAW | O. Reg. 570/05 s. 6 |
| E-L5 | An ME may accept a designation only if **actively employed** by that LEC. | LAW | O. Reg. 570/05 s. 7(1) |
| E-L6 | An ME licence alone does **not** let the ME do the work with their own hands: to carry out electrical work the ME needs a CofQ (not suspended) that covers that work. | LAW | O. Reg. 570/05 s. 7(3) |
| E-L7 | To get an LEC licence: be (or employ and designate) an ME; age 18+ if an individual; Ontario address for service; **at least $2,000,000** liability and property-damage insurance; WSIB registration if required; no unpaid tax defaults; owe ESA nothing. | LAW | O. Reg. 570/05 s. 8 |
| E-L8 | "Electrician — construction and maintenance" (**309A**) and "Electrician — domestic and rural" (**309C**) are **compulsory trades**. | LAW (trade codes are GUIDANCE) | O. Reg. 876/21 s. 2 items 6–7 (S6); codes 309A/309C from STO trades table (S17) |
| E-L9 | Nobody may practise a compulsory trade unless they are (a) a registered apprentice in that trade with a training agreement that is not suspended, or (b) hold a CofQ or provisional CofQ (not suspended), or (c) a regulation exempts them. | LAW | BOSTA s. 6 (S5) |
| E-L10 | Nobody may **employ or engage** a person to do compulsory-trade work unless the same (a)/(b)/(c) is true. This is a duty on the **company**. | LAW | BOSTA s. 7 |
| E-L11 | **309C** scope = same as 309A but limited to houses and buildings with **six or fewer dwellings**, and farm buildings / farm maintenance. | LAW | O. Reg. 875/21 s. 45 (S7) |
| E-L12 | 309A scope covers installing, repairing, maintaining, connecting, testing wiring and equipment for alarm, communication, light, heat, power in buildings. | LAW | O. Reg. 875/21 s. 44(1) |
| E-L13 | **Industrial Electrician (442A)** is a **non-compulsory** trade. Its CofQ does not need renewal and holders are not on the public register. | LAW (non-compulsory: it is listed in s. 1 but not in s. 2) + GUIDANCE (register) | O. Reg. 876/21 s. 1 item 70 vs s. 2; STO 442A page (S17) |
| E-L14 | Our reading: because 442A is not a compulsory trade, a 442A certificate **by itself does not authorize** 309A-scope work. A 442A holder doing such work needs another basis (e.g. the industrial-plant exemption in E-L15, or a 309A apprenticeship/CofQ). | **UNKNOWN** (our reading, not stated in one sentence in law) | BOSTA s. 6; O. Reg. 876/21 s. 2; O. Reg. 877/21 s. 9(1) para 2 — **ask STO/ESA** |
| E-L15 | Exemption: a person **permanently employed in an industrial plant**, working only inside that plant (not on road vehicles), is exempt from BOSTA s. 6. | LAW | O. Reg. 877/21 s. 9(1) para 2 (S8) |
| E-L16 | A CofQ in a compulsory trade has a **one-year term** and must be renewed. | LAW | O. Reg. 877/21 s. 3; BOSTA s. 10(4)–(6) |
| E-L17 | A CofQ/provisional CofQ holder and an apprentice must **carry proof** and show it to an inspector when asked. | LAW | BOSTA s. 9(1)–(2); accepted proof in O. Reg. 877/21 s. 2 |
| E-L18 | ESA says homeowners may only hire an LEC; certified electricians and MEs **cannot be hired directly** by a homeowner — they must work for an LEC. | GUIDANCE | ESA "Working with General Contractors" and "Identifying an unlicensed electrical contractor" (S16). Law basis is E-L1, but this exact statement is ESA's |
| E-L19 | Licensing reg does **not** apply to (among others): an owner or occupant working on their own **residential dwelling**; owner/operator/employee working in their own industrial establishment or farm; repair of **plug-in equipment** (no wiring changes); trained manufacturer staff on original equipment; gas-certificate holders on **electrical parts of appliances** (under O. Reg. 210/01, 211/01, 215/01); RAC mechanics and sprinkler fitters within their scope. | LAW | O. Reg. 570/05 s. 2 paras 1–10 |
| E-L20 | **Homeowner DIY:** ESA says only the homeowner (or a tenant, after checking with the property manager) may do the work in their home; **friends, family or neighbours may not**. A notification must still be filed. | GUIDANCE | ESA "DIY Electrical Work" (S16); law basis O. Reg. 570/05 s. 2 para 3 |
| E-L21 | Gas technicians (G.1/G.2) may do appliance-related wiring only from an existing protected branch circuit to the appliance; they **may not run wiring back to the panel** or do other wiring unless they hold a 309A or 309C CofQ. | LAW | O. Reg. 215/01 s. 20(2) para 7; s. 21(2) para 1 (S15) |

### 1B. Apprentices, supervision and ratio

| # | Rule (our words) | Label | Exact source |
|---|---|---|---|
| E-A1 | 309A and 309C are trades **subject to an apprentice-to-journeyperson ratio**. | LAW | O. Reg. 876/21 s. 4 items 8–9 |
| E-A2 | The ratio is **one apprentice per journeyperson** (1:1) employed in the trade, unless another ratio is prescribed. The sponsor may not let an apprentice work outside the ratio. I found **no other prescribed ratio** for these trades. | LAW | BOSTA s. 8(a)–(b) |
| E-A3 | If the employer is a journeyperson in the trade, the employer counts as the **first journeyperson**. | LAW | O. Reg. 877/21 s. 1(2) |
| E-A4 | A **provisional CofQ** holder counts as an **apprentice** for the ratio. OYAP / approved pre-apprenticeship participants are not counted. | LAW | O. Reg. 877/21 s. 1(3), s. 1(1) |
| E-A5 | "Journeyperson" = a person who holds a CofQ (for a compulsory trade). | LAW | O. Reg. 873/21 s. 1 (S9) |
| E-A6 | How close the supervision of an electrical apprentice must be (e.g. "direct supervision", same site, same room) — **not found** in BOSTA s. 1–11 or O. Reg. 877/21. Only the ME's "direct supervision" duty (E-L4) was found. | **UNKNOWN** | Search of S5, S7, S8 for "supervis" found nothing for these trades. Ask STO / check the Apprenticeship Training Standard |
| E-A7 | Apprenticeship for 309A is 9,000 hours (8,160 on the job + 840 in school). | GUIDANCE | STO 309A page (S17) |

### 1C. Notifications ("permits"), inspections and records

| # | Rule (our words) | Label | Exact source |
|---|---|---|---|
| E-N1 | Every act in the use/installation of electricity must comply with the Electrical Safety Code (CSA C22.1:24 + Ontario Amendments of June 12, 2024). | LAW | O. Reg. 164/99 s. 1–2 (S3) |
| E-N2 | Almost all electrical work must be reported to ESA by a **notification of work** ("permit"). The person doing the work (homeowner or LEC) files it. | GUIDANCE (rule is in the OESC, not read) | ESA "Notifications and Inspections" (S16) |
| E-N3 | **Timing:** ESA homeowner page says file **before** the work starts; ESA property-owner page says **before or within 48 hours** of the start. The exact OESC rule (we think Section 2) was **not read**. | GUIDANCE + **UNKNOWN** (exact rule) | ESA pages (S16). O. Reg. 12/23 s. 1(2) para 2 lists OESC Rules 2-003, 2-004, 2-007, 2-010, 2-012, 2-018, 2-022, 2-024, 2-032, 2-034, 2-036 as penalty-able, but **their content was not read** — do not guess which one is which |
| E-N4 | A building permit is **not** the same as an electrical notification; you may need both. | GUIDANCE | ESA "Notifications and Inspections"; "Working with General Contractors" |
| E-N5 | Wiring must be inspected **before it is covered or buried**. Typical stages: service, rough-in, final (and underground). ESA may decide an inspection is not needed. | GUIDANCE | ESA "Notifications and Inspections"; "Preparing for your inspection" |
| E-N6 | If work does not comply, the ESA inspector issues a **"defect notice"** listing the corrections. | GUIDANCE (term is ESA's; legal basis in OESC not read) | ESA "Notifications and Inspections" |
| E-N7 | When work passes, ESA issues a **Certificate of Acceptance** to whoever filed the notification. ESA tells homeowners to ask the LEC for a copy. | GUIDANCE | ESA "Certificate of Acceptance"; "Final inspection" |
| E-N8 | ESA can issue **orders** about work to be done, removal of things, connection or **disconnection**, for safety; refusing an order is an offence (up to $50,000 / 1 year; $1,000,000 for a corporation; plus up to $5,000 per day). | LAW | Electricity Act s. 113(11); s. 113.20(1)(b), (2) (S1) |
| E-N9 | Nobody may remove an ESA **label, tag, seal or warning** without the Director's consent. | LAW | Electricity Act s. 113.0.1(3) |
| E-N10 | ESA inspectors may enter (not a dwelling without consent) and demand **documents and records** relevant to the inspection; hiding or destroying records is prohibited. | LAW | Electricity Act s. 113.13(1)–(7) |
| E-N11 | How a contractor must handle an **unsafe condition found on an existing installation** (e.g. must it be disconnected, reported to ESA or the utility, tagged) — **not found** in the law text read. Likely in OESC Section 2 / ESA bulletins. | **UNKNOWN** | Do not copy the gas red-tag rules (R1–R4) to electrical. Must be researched in the OESC |
| E-N12 | ESA may treat a contractor that does not comply via education, monitoring of **notification history**, undertakings, warning letters, up to charges. | GUIDANCE | ESA "Compliance and Oversight" |

### 1D. Business records the law requires (LEC / ME)

| # | Rule (our words) | Label | Exact source |
|---|---|---|---|
| E-R1 | Show the **LEC licence number** on all correspondence, contracts, advertisements and **business vehicles**. | LAW | O. Reg. 570/05 s. 19 |
| E-R2 | Post the licence at the main place of business (copy at other places). Do business only in the name on the licence. | LAW | O. Reg. 570/05 s. 17, 18 |
| E-R3 | Keep a **record of every ME designation**: ME name, date made, period it is effective, and scope. | LAW | O. Reg. 570/05 s. 21 |
| E-R4 | Keep all licence-application documents until the licence (or renewal) expires. | LAW | O. Reg. 570/05 s. 20 (LEC), s. 27 (ME) |
| E-R5 | Tell the ESA Director of any change (incl. change of designated ME) within **5 business days**. | LAW | O. Reg. 570/05 s. 22 (LEC), s. 28 (ME) |
| E-R6 | If the **last designated ME leaves**: notify the Director within **5 days**; the LEC may then operate up to **60 days** (Director may extend up to 60 more); otherwise stop operating. | LAW | O. Reg. 570/05 s. 14(2)–(6) |
| E-R7 | ME must **carry the ME licence** while doing activities that need it. | LAW | O. Reg. 570/05 s. 26 |
| E-R8 | Licences are valid across Ontario, not transferable, and expire on the date shown. | LAW | O. Reg. 570/05 s. 13(3)–(4), s. 15 |

### 1E. Suggested app rules — Electrical path (all **Not checked**, need owner approval)

| ID | Suggested app rule | Based on |
|---|---|---|
| EL1 | A company can turn on the Electrical path only after saving its **LEC licence number** and expiry date. Show the number on quotes, invoices and job reports. | E-L1, E-R1, E-R8 |
| EL2 | Company stores at least one **designated ME** (name, ME licence no., expiry, designation date, period, scope). Keep a history (never delete). Warn if none. If the last ME is removed, show a 5-day "notify ESA" reminder and a 60-day counter. | E-L3, E-R3, E-R5, E-R6 |
| EL3 | Licence types to store per person: **309A CofQ**, **309C CofQ**, **Provisional CofQ** (trade), **Registered apprentice** (trade, training agreement no.), **442A CofQ** (info only), **ME licence**. Each with number and expiry. | E-L8, E-L9, E-L13, E-L16 |
| EL4 | Only a person with a valid (not expired) **309A or 309C** CofQ, provisional CofQ, or registered apprenticeship may be assigned electrical field work. A **309C**-only person may be assigned only to houses / buildings with ≤ 6 dwellings and farms (the job must record building type). | E-L9, E-L10, E-L11 |
| EL5 | A person whose only electrical credential is **442A** or an **ME licence** cannot be assigned hands-on electrical work. (Owner to confirm E-L14 with STO/ESA.) | E-L6, E-L13, E-L14 |
| EL6 | Apprentice / provisional-CofQ assignment: block if, on that company, the number of active electrical apprentices (incl. provisional CofQ) would exceed the number of electrical journeypersons (1:1). How close supervision must be on site is an **owner decision** until E-A6 is checked. | E-A1 – E-A6 |
| EL7 | Warn 30 days before any CofQ (1-year term), ME or LEC licence expires; block assignment after expiry. | E-L16, E-R8 |
| EL8 | Each electrical job records: **ESA notification number**, date filed, inspection requests/results, any **defect notice** and its fix, and the **Certificate of Acceptance** number/date. A job cannot be closed as "done" without either a notification number or a written reason. Exact filing deadline stays **Not checked** (E-N3). | E-N2 – E-N7 |
| EL9 | No homeowner-exemption logic for company workers: the app never lets a company job skip licence checks because "the customer is the owner". | E-L19, E-L20 |
| EL10 | Unsafe electrical condition handling (disconnect / tag / report): **not designed yet** — needs OESC research first. Do not reuse gas red-tag rules. | E-N11 |
| EL11 | Never let a user remove/clear an ESA tag in the app as "fixed" without recording who and the ESA reference. | E-N9 |

---

## Part 2 — PLUMBING (Ontario)

### 2A. Who may do plumbing work

| # | Rule (our words) | Label | Exact source |
|---|---|---|---|
| P-L1 | **Plumber (306A)** is a **compulsory trade**. | LAW (code is GUIDANCE) | O. Reg. 876/21 s. 2 item 14; code 306A from STO trades table (S17) |
| P-L2 | Same BOSTA rules as electrical: only a registered apprentice, a CofQ/provisional CofQ holder (not suspended), or an exempt person may practise it; companies may not employ/engage anyone else for it. | LAW | BOSTA s. 6, s. 7 |
| P-L3 | Plumber scope: laying out, installing, maintaining, repairing water supply and water-disposal piping, fixtures and parts in any building or site; connecting water-using appliances; process piping incl. gas conveyance; making pipe joints. | LAW | O. Reg. 875/21 s. 103(1) |
| P-L4 | Plumber scope does **not** include: factory assembly before delivery; laying sewer/storm/water-main pipe **in trenches**; repair/maintenance in an operating **industrial plant**. | LAW | O. Reg. 875/21 s. 103(2) |
| P-L5 | Exemptions found: OYAP/pre-apprenticeship participants; permanent industrial-plant employees in their plant; **Quebec** plumber CofQ or Quebec apprentices; people who finished a Ministry course on **water meters ≤ 25 mm**. | LAW | O. Reg. 877/21 s. 9(1) paras 1, 2, 3(iii), 6 |
| P-L6 | **Homeowner exemption for plumbing:** I found **no** homeowner exemption in BOSTA s. 6–7 or in the exemption list of O. Reg. 877/21 s. 9. Whether a homeowner fixing their own pipes is "practising the trade" is not answered in what I read. | **UNKNOWN** | Ask STO / Ministry. App must not assume an exemption |
| P-L7 | Gas technicians (G.1/G.2) may disconnect/reconnect water piping only as needed to install or service an appliance; **no other plumbing** unless they hold a plumber or steamfitter CofQ. | LAW | O. Reg. 215/01 s. 20(2) para 3; s. 21(2) para 1 |
| P-L8 | CofQ term 1 year, carry proof, public register — same as electrical. | LAW + GUIDANCE | O. Reg. 877/21 s. 3; BOSTA s. 9; STO plumber page |

### 2B. Apprentices and ratio

| # | Rule (our words) | Label | Exact source |
|---|---|---|---|
| P-A1 | Plumber is **subject to the ratio**: **1 apprentice per journeyperson**; employer-journeyperson counts first; provisional CofQ counts as apprentice. | LAW | O. Reg. 876/21 s. 4 item 20; BOSTA s. 8; O. Reg. 877/21 s. 1 |
| P-A2 | How close the supervision of a plumbing apprentice must be — not found. | **UNKNOWN** | Same as E-A6 |
| P-A3 | Plumber apprenticeship: 9,000 hours (8,280 on the job + 720 in school). | GUIDANCE | STO plumber page |

### 2C. Permits, inspections, records (municipal Building Code system)

| # | Rule (our words) | Label | Exact source |
|---|---|---|---|
| P-N1 | In the Building Code Act, "building" **includes plumbing** (even plumbing not in a structure). "Construct" includes installation, extension, material alteration **or repair**. | LAW | Building Code Act s. 1(1) definitions "building" (a)–(c) and "construct" (S10) |
| P-N2 | No one may construct a building (so: plumbing) without a **permit** from the municipality's chief building official. | LAW | Building Code Act s. 8(1) |
| P-N3 | The permit application is made by the **owner** or the owner's **authorized agent** (owner includes a lessee). | LAW | OBC Div. C 1.3.1.2.(1), (3) (S12) |
| P-N4 | Which small plumbing jobs (e.g. replacing a faucet or toilet) need **no permit** — the permit exemptions I read in Div. C 1.3.1.1 do not list plumbing repairs. The answer is **not found**. In practice municipalities publish their own lists. | **UNKNOWN** / PRACTICE | OBC Div. C 1.3.1.1 read; ask the municipality |
| P-N5 | The **permit holder** must notify the building official (or registered code agency) when the work is ready for inspection, incl. **readiness for inspection and testing** of building sewers/drains, water service pipes, drainage and venting systems, water distribution system, fixtures and appliances; and plumbing outside a structure **before backfilling**. | LAW | Building Code Act s. 10.2; OBC Div. C 1.3.5.1.(2) clauses (i) and (n) |
| P-N6 | The inspector must inspect within **2 days** (business days) after the notice; may inspect remotely or rely on reports. | LAW | OBC Div. C 1.3.5.3.(1), (4), (5), (6) |
| P-N7 | Municipalities may require **extra notices** by by-law. | LAW | OBC Div. C 1.3.5.2.(1) |
| P-N8 | Inspectors may order work **not be covered** until inspected, or **uncovered**; may stop work if orders are ignored. | LAW | Building Code Act s. 13, s. 14 |
| P-N9 | In some regions plumbing is enforced by an **upper-tier municipality or board of health**, not the local building department. | LAW | Building Code Act s. 6.1 |
| P-N10 | Inspectors may order repair of an **unsafe building** (incl. unsafe sewage system). I found **no duty on a plumber** to report an unsafe condition. | LAW (inspector power) / **UNKNOWN** (plumber duty) | Building Code Act s. 15.9(1)–(4) |
| P-N11 | Backflow prevention is required by OBC Part 7 (Subsection 7.6.2, incl. 7.6.2.6 premise isolation). Who may **test** backflow devices and the **tester certificate** — not found in Part 7 (search only). Usually set by **municipal by-law**. | LAW (device rules) / **UNKNOWN** (tester certification) | OBC Div. B 7.6.2 (S13); municipal by-laws not read |
| P-N12 | **Municipal plumbing contractor / drain contractor licences** (e.g. City of Toronto): could not be read (site not allowed). They **vary by municipality**. | **UNKNOWN** | Owner must check each city where the company works |
| P-N13 | Designers: a person designing only a **house plumbing system** is exempt from BCIN designer registration. | LAW | OBC Div. C 3.2.4.1 (exemption list) (S14) |

### 2D. Suggested app rules — Plumbing path (all **Not checked**)

| ID | Suggested app rule | Based on |
|---|---|---|
| PL1 | Licence types to store per person: **306A CofQ**, **Provisional CofQ (Plumber)**, **Registered apprentice (Plumber)** with training agreement no., each with number and expiry. Optional: Steamfitter CofQ (info only), backflow tester certificate (issuer + expiry, free text — rules UNKNOWN). | P-L1, P-L2, P-N11 |
| PL2 | Only a person with a valid 306A CofQ, provisional CofQ or registered plumber apprenticeship may be assigned plumbing field work. | P-L2 |
| PL3 | Apprentice + provisional assignment blocked if it would exceed **1:1** with plumber journeypersons in the company. Supervision closeness = owner decision until P-A2 is checked. | P-A1, P-A2 |
| PL4 | Each plumbing job records: municipality, **permit needed? (yes/no/unknown)**, permit number, who applied (owner/agent), inspection notices sent (stage + date), inspection results/orders. A job marked "permit needed" cannot be closed without a permit number or written reason. | P-N2 – P-N8 |
| PL5 | Company setting: list of municipalities served, each with "municipal plumbing/drain licence required? number/expiry" (owner fills in; app does not decide). | P-N12 |
| PL6 | Backflow test jobs: only users with a stored backflow tester certificate may be assigned; record device serial, test result and report sent to municipality. (Whole rule is **PRACTICE** until the owner checks the local by-law.) | P-N11 |
| PL7 | No homeowner exemption logic (same as EL9). | P-L6 |
| PL8 | Gas-path users (G1/G2) are not allowed to be assigned plumbing-path jobs unless they also hold a 306A credential. | P-L7 |

---

## Part 3 — "No-licence trades" (handyman, painter, cabinet maker, carpenter): what they must still watch

| # | Point (our words) | Label | Exact source |
|---|---|---|---|
| N1 | Cabinet maker (438A), painter and decorator (404C/404D) and general carpenter (403A) are **prescribed but non-compulsory** trades: no certificate is legally required to work in them. "Handyman" is not a prescribed trade at all. | LAW (codes are GUIDANCE) | O. Reg. 876/21 s. 1 (items 22, 54, 97, 98) and not in s. 2; STO non-compulsory page and trades table (S17) |
| N2 | They **may not do compulsory-trade work** — e.g. electrical (309A/309C), plumbing (306A), refrigeration/AC, sheet metal, sprinkler — and a company **may not send them** to do it. | LAW | BOSTA s. 6, s. 7; compulsory list O. Reg. 876/21 s. 2 |
| N3 | They may not do **electrical work for hire** without an LEC licence. ESA says general handymen cannot do electrical work unless they hold an ECRA/ESA licence number, and lists "does drywall, flooring, plumbing, snow removal…" as a red flag of unlicensed electrical work. | LAW + GUIDANCE | O. Reg. 570/05 s. 3; ESA "Certificate of Acceptance" and "Identifying an unlicensed electrical contractor" (S16) |
| N4 | They may not do **gas work** (appliances, gas piping) without a TSSA certificate (G.3 / G.2 / G.1 etc.). | LAW | O. Reg. 215/01 s. 3(1) |
| N5 | When doing non-electrical work (e.g. moving a cabinet, painting), a person **must not interfere** with an electrical installation; if it is **necessary** to disconnect or move electrical parts, that person must make sure the installation is **restored to a safe condition** as soon as possible. Breaking s. 113.0.1 is an offence (up to $50,000 / 1 year). **Unclear:** how this fits with "electrical work" including "disconnecting" in O. Reg. 570/05 s. 1 — ask ESA before letting a non-licensed worker disconnect anything. | LAW + **UNKNOWN** (how far it goes) | Electricity Act s. 113.0.1(2), s. 113.20(1)(c.1); O. Reg. 570/05 s. 1 "electrical work" |
| N6 | Renovation work (carpentry, structural, adding plumbing) may need a **building permit**, because "construct" includes material alteration and repair. The owner (or agent) applies. | LAW | Building Code Act s. 1(1) "construct", s. 8(1); OBC Div. C 1.3.1.2 |
| N7 | Apprentice ratio rules still apply to some non-compulsory trades: **general carpenter** and **painter and decorator** are on the ratio list (1:1) for sponsored/employed apprentices. | LAW | O. Reg. 876/21 s. 4 items 11, 18, 19; BOSTA s. 8 |
| N8 | Exception: water-meter (≤ 25 mm) work is allowed for people who completed the Ministry-approved course. | LAW | O. Reg. 877/21 s. 9(1) para 6 |

### Suggested app rules — No-licence path (all **Not checked**)

| ID | Suggested app rule | Based on |
|---|---|---|
| NL1 | A job on the No-licence path has a short checklist: "Does this job include electrical, plumbing, gas, HVAC/refrigeration or sheet-metal work?" If yes → the job must be moved to the right path (or refused); it cannot stay on the No-licence path. | N2 – N4 |
| NL2 | Optional field per job: "building permit needed? (yes/no/unknown) + number". | N6 |
| NL3 | If the company employs carpenter/painter apprentices, show the same 1:1 ratio warning (owner may turn off if not used). | N7 |
| NL4 | Free-text warning on No-licence jobs: "Do not disconnect or alter wiring, pipes or gas lines." (Wording to be approved.) | N3 – N5 |

---

## Open questions for the owner (decisions needed)

1. **E-L14 / EL5:** Should a 442A-only person ever get electrical jobs? (Needs STO/ESA answer.)
2. **E-A6 / P-A2:** What supervision does the company want for apprentices (same site? same room?) — the law text I read does not say.
3. **E-N3:** Electrical notification deadline — ESA pages say "before" and "before or within 48 hours". Need the OESC rule text.
4. **E-N11:** Electrical unsafe-condition procedure — needs OESC Section 2 / ESA bulletin research. Nothing built until then.
5. **P-L6 / P-N4 / P-N11 / P-N12:** Homeowner plumbing exemption, permit-free plumbing jobs, backflow tester certification and municipal licences — must be checked with STO and each municipality.
6. Is the app even allowed to show LEC/ME data for companies that are not the LEC (e.g. a general contractor that subcontracts electrical)? Product decision.

## What was not done / limits (honest list)

- I did **not** read the OESC (CSA C22.1:24 + Ontario Amendments). Every OESC rule here is **UNKNOWN** or ESA guidance only.
- I did **not** read OBC Part 7 in full — only searched it for permit, tester, certification and backflow words.
- I did **not** open ESA's PDF "Guideline to the Duties and Responsibilities of LECs and DMEs" or the "Licence Holder Standards of Conduct".
- City of Toronto (and other municipal) by-laws, OWWA backflow rules and TSSA pages were **not reachable** from this environment.
- I read BOSTA s. 1–11 only (not the enforcement/penalty sections in detail) and O. Reg. 12/23 s. 1–2 only.
- Trade codes (309A, 309C, 442A, 306A, 438A, 404C, 404D, 403A) come from the Skilled Trades Ontario website table, not from the regulations (the regulations use trade names only).

---

## Refrigeration and A/C (Ontario)

> **Research aid, not legal advice; the owner must approve each rule.** Added 2026-12-05. Same labels as above
> (LAW / GUIDANCE / PRACTICE / UNKNOWN). e-Laws pages showed "e-Laws currency date November 27, 2026".
> All official text below was read in headless Chrome (Playwright) from ontario.ca (e-Laws), skilledtradesontario.ca
> and tssa.org. Wording is our own; only a few words are quoted. IDs start with **RF-** so they do not clash with
> `CODE-RULES.md` (R1–R34).

Short words: **313A** = Refrigeration and Air Conditioning Systems Mechanic. **313D** = Residential Air Conditioning
Systems Mechanic. **ODP card** = Ozone Depletion Prevention certificate (Ontario environment certificate for handling
refrigerants; في العربية: شهادة التعامل مع غازات التبريد). **Halocarbon** = a family of chemicals used as refrigerant,
including HFCs such as R-32 and R-125 (so R-410A and R-454B, which contain them, are covered).

### Sources read for this part (with URLs)

| # | Source | URL | Read? |
|---|---|---|---|
| S18 | O. Reg. 876/21 Prescribed Trades (re-read for this part) | https://www.ontario.ca/laws/regulation/210876 | Yes, s. 1–4 |
| S19 | O. Reg. 875/21 Scopes of Practice | https://www.ontario.ca/laws/regulation/210875 | s. 116, 119 (and table of contents) |
| S20 | BOSTA, S.O. 2021, c. 28 | https://www.ontario.ca/laws/statute/21b28 | s. 6–9, 10(3)–(6) |
| S21 | O. Reg. 463/10 Ozone Depleting Substances and Other Halocarbons (Environmental Protection Act; last amendment 336/24) | https://www.ontario.ca/laws/regulation/100463 | s. 1 (definitions), Part V s. 17–36, s. 41 |
| S22 | Ontario.ca "Certificate to handle refrigerants" (Ministry of the Environment page) | https://www.ontario.ca/page/certificate-handle-refrigerants | Yes, whole page |
| S23 | O. Reg. 215/01 Fuel Industry Certificates (re-read for this part; last amendment 887/21) | https://www.ontario.ca/laws/regulation/010215 | s. 20, 21, 22, 30, 31, 39 |
| S24 | O. Reg. 219/01 Operating Engineers (TSSA Act; "No amendments") | https://www.ontario.ca/laws/regulation/010219 | s. 1 (definitions), 3, 4, 10; **Table 6** (read from the e-Laws table images) |
| S25 | O. Reg. 220/01 Boilers and Pressure Vessels (TSSA Act; last amendment 420/17) | https://www.ontario.ca/laws/regulation/010220 | s. 1, 2, 7, 13 |
| S26 | Skilled Trades Ontario: trade pages 313A and 313D; trades table search (codes) | https://www.skilledtradesontario.ca/trade-information/refrigeration-and-air-conditioning-systems-mechanic/ · https://www.skilledtradesontario.ca/trade-information/residential-air-conditioning-systems-mechanic/ · https://www.skilledtradesontario.ca/about-trades/trades-information/ | Yes |
| S27 | TSSA: Operating Engineer certification page; OE dashboard; grocery-store refrigeration webinar notice (Nov 12, 2026) | https://www.tssa.org/certification-operating-engineer · https://www.tssa.org/operating-engineers-oe-dashboard · https://www.tssa.org/join-tssas-webinar-grocery-store-refrigeration-requirements-registration-updates | Yes |
| S28 | Federal Halocarbon Regulations, 2022 (SOR/2022-110) | https://laws-lois.justice.gc.ca/eng/regulations/SOR-2022-110 · https://www.canada.ca/en/environment-climate-change/services/air-pollution/issues/ozone-layer/measures-protect/federal-halocarbon-regulations-information.html | **No** — only web-search summaries (Canada.ca / Justice Laws not opened) |

**Not readable here:** O. Reg. 877/21 (e-Laws gave "403 Forbidden", retried once after 30 s, still 403 — so the
877/21 points below come from the earlier research in this file, not a new read); the TSSA BPV **Code Adoption
Document** (brazer rules, CSA B52) and **CSA B52** itself (paid standard); the "Environmental Code of Practice"
named in 463/10 s. 17 (federal 1996 document); the 313A/313D Apprenticeship Training Standards (PDFs not opened);
TSSA website search (returned an error page).

### RF-A. Is it a licensed (compulsory) trade? Scope of practice

| # | Point (our words) | Label | Exact source |
|---|---|---|---|
| RF1 | **313A** (refrigeration and air conditioning systems mechanic) and **313D** (residential air conditioning systems mechanic) are both **compulsory trades**. | LAW | O. Reg. 876/21 s. 2 items 15 and 16 |
| RF2 | In a compulsory trade, a person may only do the work if they are a registered apprentice (training agreement not suspended), or hold a CofQ / provisional CofQ (not suspended), or a regulation exempts them. An employer **may not send** anyone else to do it. | LAW | BOSTA s. 6, s. 7 |
| RF3 | Trade codes **313A** and **313D**; both compulsory, both have a certifying exam. 313A is a Red Seal trade; the 313D page does not say Red Seal. | GUIDANCE | STO trades table and trade pages (S26) |
| RF4 | **313A scope:** for any **cooling system or heating-cooling combination system** in a residential, industrial, commercial or institutional setting: planning and layout; installing, start-up and checking; installing and connecting **refrigerant piping** (primary and secondary cooling); maintaining, servicing, repairing and replacing parts, **including the electrical and electronic parts of the system**; servicing, testing, adjusting, commissioning and decommissioning. Factory production of systems is not included. | LAW | O. Reg. 875/21 s. 116(1), (2) |
| RF5 | **313A does not give gas (TSSA) rights:** nothing in the 313A scope lets a CofQ holder do work that needs a certificate under the Technical Standards and Safety Act, 2000 (e.g. gas work under O. Reg. 215/01). | LAW | O. Reg. 875/21 s. 116(3) |
| RF6 | **313D scope** = same as 313A, but **only** for residential A/C systems that are: installed as an **independent unit in a residential family dwelling**; **≤ 240 V single phase**, branch circuit **≤ 60 A**, cooling **≤ 60,000 Btu/h**, and saturated suction temperature **above 2 °C (35 °F)** in cooling. | LAW | O. Reg. 875/21 s. 119(1) |
| RF7 | Not in the **313D** scope: repair/installation of single-phase, hermetically sealed, self-contained **portable plug-in** appliances (≤ 240 V, factory pre-charged) — e.g. window / portable units. **Unknown:** whether this exclusion also takes such units out of 313A (s. 116 has no such sentence). | LAW + **UNKNOWN** | O. Reg. 875/21 s. 119(2), s. 116 |
| RF8 | **Heat pumps:** the 313A scope covers "heating-cooling combination" systems, and STO says the trade includes **geo-exchange** systems. A normal air-source heat pump is therefore most likely 313A/313D work. The law text does not use the words "heat pump". | LAW (scope) + GUIDANCE (STO wording); exact heat-pump fit = **UNKNOWN** until STO confirms | O. Reg. 875/21 s. 116(1); STO 313A and 313D pages |
| RF9 | Words not defined in what I read: "residential family dwelling", "independent unit" (e.g. is each suite in a condo or a duplex one dwelling?). | **UNKNOWN** | O. Reg. 875/21 s. 119 — ask STO |

### RF-B. Apprentices, ratio, certificate term

| # | Point (our words) | Label | Exact source |
|---|---|---|---|
| RF10 | 313A and 313D are on the **ratio list**. Ratio = **1 apprentice per journeyperson** in the trade (no other ratio found). | LAW | O. Reg. 876/21 s. 4 items 24 and 26; BOSTA s. 8 |
| RF11 | Employer-journeyperson counts as the first journeyperson; provisional CofQ holder counts as an apprentice. | LAW (from earlier read; 877/21 not re-read today — 403) | O. Reg. 877/21 s. 1(2), (3) (see E-A3, E-A4 above) |
| RF12 | A worker in a compulsory trade must **carry proof** of CofQ / apprenticeship and show it to an inspector when asked. | LAW | BOSTA s. 9(1), (2) |
| RF13 | **CORRECTED (Dec 2026, see RFX section): the term is ONE year (O. Reg. 877/21 s. 3).** Old text: A CofQ in a compulsory trade has the prescribed term, or **3 years** if no term is prescribed; it **expires** at the end of the term; if renewal is applied for before expiry, it stays valid until the Registrar decides. I did not find a different prescribed term (877/21 could not be re-read). STO says the 313A/313D CofQ "must be renewed to be valid". | LAW + GUIDANCE (exact term for 313A/D = **UNKNOWN** until 877/21 is read) | BOSTA s. 10(3)–(6); STO 313A/313D pages |
| RF14 | Apprenticeship length: 313A = 9,000 h (8,280 on the job + 720 school); 313D = 4,500 h (4,020 + 480). | GUIDANCE | STO 313A / 313D pages |
| RF15 | How close an apprentice must be supervised (same site? direct?) — not found. | **UNKNOWN** | Same gap as E-A6 |

### RF-C. Refrigerant handling — Ontario O. Reg. 463/10 (environment law, separate from the trade licence)

| # | Point (our words) | Label | Exact source |
|---|---|---|---|
| RF16 | "Refrigeration equipment" includes **air-conditioning, heat pump, refrigeration or freezer** units (and car A/C) that are designed to hold, hold, or held an ODS or halocarbon. "Halocarbon" covers HFCs and PFCs and any mixture containing them. | LAW | O. Reg. 463/10 s. 1 ("refrigeration equipment", "refrigerant", "halocarbon") |
| RF17 | **No person may service or test** refrigeration equipment that contains refrigerant unless **certified under s. 34** (the ODP card) **and** the person or employer **owns recovery equipment** or has a **written contract** giving immediate access to it. | LAW | O. Reg. 463/10 s. 22(1) |
| RF18 | No discharge of HCFC / halocarbon refrigerant into the environment or inside a building. A discharge of **100 kg or more** must be reported to the Ministry as soon as reasonably possible. | LAW | O. Reg. 463/10 s. 19(1), (2) |
| RF19 | Using refrigerant just to fill equipment **for testing** is not allowed (car A/C has a special rule). Leak tests must follow the federal "Environmental Code of Practice"; the tester must tell the owner the result. | LAW | O. Reg. 463/10 s. 22(2)–(5), s. 17 |
| RF20 | **Service record** (made promptly) after servicing or testing: refrigerant bought/obtained (amount, type, supplier); any discharge (amount + why); date, technician name, employer; what was done, refrigerant used, type recovered and estimated amount recovered. Refrigerant type must be named with the regulation's terms (e.g. "HFC-32"). | LAW | O. Reg. 463/10 s. 23(1), (2) |
| RF21 | **Leak-test tag** on the equipment: date, name, **ODP certificate number and expiry date**, employer, result, and — if leaking — a statement that no refrigerant may be added until the leak is repaired. Nobody may remove the tag except to put on a new one. (Car / mobile units: tag may go on the door frame.) | LAW | O. Reg. 463/10 s. 23(3), (4), (6) |
| RF22 | Records and tags are kept **2 years** from the date of service/test — by the **employer** if the tech is an employee, otherwise by the tech. | LAW | O. Reg. 463/10 s. 23(7) |
| RF23 | **Recharging** ("refill") is allowed only if the person is certified, there is a **"no leak" tag not older than 6 months**, and no visible damage that could leak. Exception: immediate danger to life/health (or to farm/food), but then the **owner** must report to the Director, leak-test and repair within **7 days**, and send a report. | LAW | O. Reg. 463/10 s. 24, s. 25 |
| RF24 | Only a certified person may fill a refrigerant **container**, and it must be a refillable, labelled container (label content set in the law). Sellers may sell refrigerant in containers only to resellers, certified people, or employers of certified people, and must record the buyer's certificate number. | LAW | O. Reg. 463/10 s. 28, s. 29(2), s. 30(4) |
| RF25 | Only a certified person may decide equipment is **empty** of refrigerant; they must tag it (date, name, cert no. + expiry, employer, "no longer contains refrigerant") and keep a copy 2 years. Equipment that held refrigerant may not be scrapped / landfilled without that tag. | LAW | O. Reg. 463/10 s. 32, s. 41(1) |
| RF26 | ODP certificate: earned by passing a Director-approved course; holds name, number, expiry; valid **5 years**; renew before expiry. | LAW | O. Reg. 463/10 s. 34(1), (4)–(7) |
| RF27 | The ministry page says: course is **one day**, pass mark **75%**, offered by **HRAI** (and partners; Local 787 members via their JTAC); card valid 5 years; **if it expires you must retake the course**. It also says the ODP card **alone does not let you work on or fix** A/C or refrigeration equipment — you also need a **CofQ** in the right trade. It says the rule does **not cover** hydrocarbon refrigerants (e.g. propane R-290). | GUIDANCE | ontario.ca "Certificate to handle refrigerants" (S22) |
| RF28 | **Federal** Halocarbon Regulations, 2022 (SOR/2022-110): per search summaries, they apply to systems on **federal or Indigenous lands** or owned by federal bodies / federal works and undertakings, and require a certified person to install/service such systems. Most home jobs are under Ontario's 463/10 instead. | **UNKNOWN** (search results only; text not read) | S28 |

### RF-D. TSSA: does refrigeration fall under TSSA?

| # | Point (our words) | Label | Exact source |
|---|---|---|---|
| RF29 | **Operating Engineers (O. Reg. 219/01)** covers the **operation** of registered "plants", including **refrigeration plants**. A plant must be **registered** before use. It does **not** apply to a person (other than an operating engineer/operator) who is **installing, testing or repairing** a plant, and not to refrigeration compressors working at **≤ 15 psi**. So it is about the building owner and plant operators, **not** about the service tech's licence. | LAW | O. Reg. 219/01 s. 3(1), 3(2)(b), 3(2)(h), s. 4(1), s. 1 "refrigeration plant" |
| RF30 | Size where registration starts (Table 6, by compressor power): **self-contained** systems **< 75 kW (100 BHP)** = "unregistered" (code R5); **built-up** (site-assembled) plants **< 37 kW (50 BHP)** = "unregistered" (R10). Bigger plants need registration and, above set sizes, operator attendance (Class A / B refrigeration operator). Plants using refrigerants other than class 1 or 2 need the Chief Officer's approval. → **A normal home A/C or heat pump is far below these sizes** (60,000 Btu/h ≈ 5 tons of cooling). | LAW (read from the official table images on e-Laws) | O. Reg. 219/01 Table 6 |
| RF31 | TSSA confirms it certifies Class "A" and "B" **refrigeration operators** (exam + experience; certificates renewed yearly). TSSA is now holding webinars on **grocery-store refrigeration plant** registration (Nov–Dec 2026). | GUIDANCE | TSSA OE certification page; OE dashboard notice (S27) |
| RF32 | **Boilers and Pressure Vessels (O. Reg. 220/01)** does **not** apply to refrigeration piping of **≤ 3 tons (11 kW)** of refrigeration, or **≤ 5 tons (18 kW)** in an **air-conditioning** system. Above that, the BPV rules apply (design registration, repair only with inspector/insurer agreement unless a self-inspection program exists, and **brazers** must be certified per the Code Adoption Document). | LAW (exact brazer/B52 details = **UNKNOWN**, CAD not read) | O. Reg. 220/01 s. 2(1), 2(2)(i), s. 7(3)–(5), s. 13(3) |

### RF-E. Gas certificate (G2/G3) and A/C — who may do what

| # | Point (our words) | Label | Exact source |
|---|---|---|---|
| RF33 | **G1** (and **G2**, which may do the G1 list of s. 20(2) para 1–10 for appliances ≤ 400,000 Btuh) may install/service/replace parts of the **gas side** of a refrigerating or air-conditioning unit, but **must not go beyond the gas side** unless they also hold a **313A or 313D** CofQ / provisional CofQ (not suspended). | LAW | O. Reg. 215/01 s. 20(2) para 6; s. 21(1), 21(2) para 1 |
| RF34 | So a **G2 alone may not** do refrigerant-circuit work (brazing line sets, charging, recovering, replacing a compressor, condenser or evaporator coil) on an A/C or heat pump. A G2 also needs the **ODP card** to touch refrigerant (RF17), and the ODP card alone is not enough either (RF27). | LAW (inference from RF2, RF4, RF33, RF17) | BOSTA s. 6; 875/21 s. 116; 215/01 s. 20(2) para 6; 463/10 s. 22 |
| RF35 | A **313A/313D alone may not** do gas work (gas piping, gas valve, burner, venting, gas-fired furnace or the gas section of a rooftop unit) — that needs a TSSA gas certificate. | LAW | O. Reg. 875/21 s. 116(3); O. Reg. 215/01 s. 3(1) (see N4 above) |
| RF36 | A **G3** may only work under a G1/G2/DA's supervision and only within the supervisor's scope; the supervisor's scope already stops at the gas side (RF33). So a G3 has **no** A/C refrigerant-side rights from the gas certificate. | LAW (inference) | O. Reg. 215/01 s. 22(1), 22(4) |
| RF37 | Other gas-type certificates: **OBT-1** (oil) may do the **fire side** only of a refrigerating/A/C unit unless also 313A/313D; **IMT** may **not** work on refrigerating/A/C units at all; **DA** covers gas **vented refrigerators** ≤ 100,000 Btuh (gas absorption fridges) — that is gas-appliance work, not 313A refrigeration work. | LAW | O. Reg. 215/01 s. 39(2) para 4; s. 30(1) para 1; s. 31(1) |
| RF38 | Electrical side: 313A/313D scope includes the system's own electrical/electronic parts (RF4). The G1/G2 wiring permission (s. 20(2) para 7) is tied to **gas appliances**. Whether new wiring for an A/C (new circuit from the panel, disconnect) needs an electrician / LEC and ESA notification is **not checked** in this part — see Part 1 (Electrical). | LAW (scope) + **UNKNOWN** (ESA/OESC side) | O. Reg. 875/21 s. 116(1) para 4; O. Reg. 215/01 s. 20(2) para 7 |
| RF39 | Combo jobs (gas furnace + A/C coil on the same plenum; rooftop unit with gas heat and DX cooling; dual-fuel heat pump): the **gas part needs a gas certificate**, the **refrigerant part needs 313A/313D (or apprentice) + ODP card**. One person may do both only if they hold both. | LAW (inference from RF33–RF35) | as RF33–RF35 |
| RF40 | Many Ontario residential HVAC companies keep technicians who hold **both** a G2 and 313D (or 313A), plus the ODP card, so one tech can do furnace + A/C. | **PRACTICE** (common industry practice; not from an official source, not verified) | — |

### RF-F. Recommendation: own path, not under Gas

**Recommendation: give Refrigeration / A/C (incl. heat pumps) its own path with its own licence rules — do not put it
under the Gas path.** Reasons:

1. **Different licence, different regulator.** Refrigeration/A/C work is a **compulsory trade under BOSTA / Skilled
   Trades Ontario** (313A / 313D), not a TSSA fuel certificate (RF1, RF2). Gas is TSSA (O. Reg. 215/01).
2. **The law itself draws the line between them.** A G1/G2 stops at the **gas side** of an A/C unit unless they also
   hold 313A/313D (RF33); a 313A gets **no** TSSA gas rights (RF35). Putting refrigeration under Gas would let the app
   treat a G2 as qualified for A/C work, which the law does not allow (RF34).
3. **A second, separate certificate is needed for refrigerant.** The ODP card (O. Reg. 463/10, Ministry of the
   Environment) has its own expiry (5 years), its own service records, leak tags, "empty" tags and 2-year record
   keeping (RF17–RF26). None of the gas rules (R1–R33) fit these.
4. **Different size tiers.** 313D vs 313A depends on voltage/amps/Btu/suction temperature (RF6); gas depends on
   Btuh input (G2 ≤ 400,000). TSSA only enters refrigeration for **large** plants/piping (RF29–RF32), not home A/C.
5. **Ratio and proof rules** are the BOSTA ones (1:1, carry proof) — same family as the Electrical and Plumbing paths,
   not the Gas path (RF10–RF12).

**But combo jobs are normal** (furnace + A/C). So the app should allow **one job to need two paths** (or a
"Gas + Refrigeration" combo job) where each task is checked against its own licence: gas tasks → gas certificate;
refrigerant tasks → 313A/313D (or apprentice in ratio) **and** a valid ODP card. This is a **design decision for the
owner** (see questions below).

### RF-G. Suggested app rules — Refrigeration/A/C path (all **Not checked**, need owner approval)

| ID | Suggested app rule | Based on |
|---|---|---|
| RFL1 | Worker licence fields: 313A or 313D CofQ (number, expiry), or apprentice (training agreement) / provisional CofQ; **plus** ODP card (number, expiry). Block assigning refrigerant tasks if either is missing or expired. | RF2, RF13, RF17, RF26 |
| RFL2 | Job field "system size": if the job is outside 313D limits (> 240 V single phase, > 60 A, > 60,000 Btu/h, suction ≤ 2 °C, not a single residential dwelling) → require **313A**. If unknown → warn. | RF6, RF9 |
| RFL3 | A G1/G2/G3 with no 313A/313D can be assigned **only gas-side tasks** on an A/C/heat-pump job. | RF33, RF34, RF36 |
| RFL4 | A 313A/313D with no gas certificate can **not** be assigned gas tasks (furnace, gas piping, venting, gas section of RTU). | RF35 |
| RFL5 | Apprentice ratio warning (1:1 per trade, employer-journeyperson counts first). | RF10, RF11 |
| RFL6 | Refrigerant service record per job (fields from 463/10 s. 23(1)): refrigerant bought + supplier; discharge amount + reason; date, tech, employer; work done; refrigerant type used / recovered + estimated amount. Use regulation names (e.g. HFC-32). Keep **≥ 2 years**, owned by the employer. | RF20, RF22 |
| RFL7 | Leak-test tag helper: print/record the tag content (incl. ODP number + expiry; "do not add refrigerant until repaired" if leaking). | RF21 |
| RFL8 | Before a **recharge** task: ask "Is there a no-leak tag ≤ 6 months old and no visible damage?" If no → stop, unless emergency; then remind the **owner's** 7-day test/repair/report duty. | RF23 |
| RFL9 | Decommission / removal job: require an "empty" tag record by a certified person before disposal. | RF25 |
| RFL10 | Company setting: recovery equipment owned, or written access contract on file — required before refrigerant tasks. | RF17 |
| RFL11 | Warning for large systems: commercial plants that may be TSSA-registered (self-contained ≥ 75 kW, built-up ≥ 37 kW) or piping > 5 tons A/C / > 3 tons refrigeration (BPV rules, certified brazers). App only warns; it does not decide. | RF29–RF32 |
| RFL12 | Electrical work on an A/C job (new circuit, disconnect) → link to the Electrical path rules (not decided here). | RF38 |

### RF-H. Open questions for the owner

1. **Path design:** separate "Refrigeration/A/C" path + allow combo jobs with two paths? Or one "HVAC" path whose tasks
   carry separate gas and refrigeration licence checks? (Design decision — not for the agent.)
2. CODE-RULES.md R34 says refrigeration jobs currently "keep the handling they had before (including the gas rules)".
   This research says the gas rules alone are **not** the right licence check for refrigerant work. Owner to decide
   when to change that.
3. Ask **STO**: exact CofQ term for 313A/313D (877/21 not readable here); does "heating-cooling combination" cover all
   heat pumps; meaning of "independent unit in a residential family dwelling" for duplexes/condos; is a window/portable
   unit outside 313A too?
4. Ask **ESA**: who may run the A/C circuit / disconnect, and does it need an ESA notification?
5. Hydrocarbon refrigerants (R-290 etc.) are outside 463/10 per the ministry page — any other rule (TSSA, B52)? Not
   checked.

### RF-I. What was not done / limits (honest list)

- O. Reg. 877/21 could not be re-read (403 twice). RF11 and RF13 rely on the earlier read / BOSTA default.
- CSA B52 (Mechanical Refrigeration Code), the TSSA BPV Code Adoption Document and the federal "Environmental Code of
  Practice" (1996) were **not** read. Leak-test method, brazer certification details and machinery-room rules are
  **UNKNOWN**.
- Federal Halocarbon Regulations, 2022: only search summaries, text not opened (RF28 = UNKNOWN).
- 313A/313D Apprenticeship Training Standards (PDF) not opened; apprentice supervision rule not found.
- TSSA site search did not work; I found **no TSSA page** that speaks directly about gas technicians doing A/C work —
  RF33–RF36 come from the regulation text only.
- RF40 (companies hold both G2 and 313D) is general industry practice, not verified from an official source.

---

## Refrigeration and multi-licence — deeper check (Dec 2026)

> **Research aid, not legal advice; the owner must approve each rule.** Added 2026-12-05. Same labels as above
> (LAW / GUIDANCE / UNKNOWN). Read in headless Chrome (Playwright) or as PDF from the official sites listed.
> e-Laws pages showed "e-Laws currency date November 27, 2026". Wording is our own; only short quotes.
> IDs start with **RFX-** so they do not clash with RF1–RF40 or R1–R34.

**Sources read for this part**

| # | Source | URL |
|---|---|---|
| S29 | O. Reg. 877/21 General (BOSTA), consolidated Apr 11, 2025 (last amendment 35/25) — **read in full this time** (no 403) | https://www.ontario.ca/laws/regulation/210877 |
| S30 | BOSTA, S.O. 2021, c. 28 — whole Act searched ("supervis", s. 5, 10, 17) | https://www.ontario.ca/laws/statute/21b28 |
| S31 | O. Reg. 875/21 Scopes of Practice — s. 2, 44, 45, 103, 116, 119 | https://www.ontario.ca/laws/regulation/210875 |
| S32 | O. Reg. 876/21 s. 2 (compulsory trades list) | https://www.ontario.ca/laws/regulation/210876 |
| S33 | O. Reg. 215/01 (last amendment 887/21) — s. 4, 20, 21, 22, 30 | https://www.ontario.ca/laws/regulation/010215 |
| S34 | O. Reg. 463/10 — s. 22, 23, 34 (re-read) | https://www.ontario.ca/laws/regulation/100463 |
| S35 | ontario.ca "Certificate to handle refrigerants" (re-read) | https://www.ontario.ca/page/certificate-handle-refrigerants |
| S36 | STO pages: 313A, 313D, "Work in the compulsory trades", "Certificate of Qualification", "Sponsor an apprentice", "Current apprentices"; STO site search ("heat pump", "supervision") | https://www.skilledtradesontario.ca/trade-information/refrigeration-and-air-conditioning-systems-mechanic/ · https://www.skilledtradesontario.ca/trade-information/residential-air-conditioning-systems-mechanic/ · https://www.skilledtradesontario.ca/about-trades/work-in-the-compulsory-trades/ · https://www.skilledtradesontario.ca/certification/certificate-of-qualification/ · https://www.skilledtradesontario.ca/apprenticeship/sponsor-an-apprentice/ · https://www.skilledtradesontario.ca/apprenticeship/current-apprentices/ |
| S37 | STO PDFs (linked from the pages above): 313A Apprenticeship Training Standard (Dec 6, 2023); 313D Apprenticeship Training Standard (Dec 4, 2023); 313D Exam Counselling Sheet; Sponsor Agreement (2025-02); Sponsor Toolkit (June 2026); Apprentice Toolkit (2026) | https://www.skilledtradesontario.ca/wp-content/uploads/1970/01/Refrigeration-and-Air-Conditioning-Systems-Mechanic-313A-EN-TS-December-6-2023-English.pdf · https://www.skilledtradesontario.ca/wp-content/uploads/1970/01/Residential-Air-Conditioning-System-Mechanic-313D-ATS-December-4th-2023-English-1.pdf · https://www.skilledtradesontario.ca/wp-content/uploads/1970/01/Residential-Air-Conditioning-Systems-Mechanic-313D-Exam-Counselling-Sheet-Provincial-2023-EN.pdf · https://www.skilledtradesontario.ca/wp-content/uploads/2025/04/Sponsor-Agreement_EN_2025-02.pdf · https://www.skilledtradesontario.ca/wp-content/uploads/2026/06/Web-version-Sponsor-Toolkit-Edited-June-19th-2026.pdf · https://www.skilledtradesontario.ca/wp-content/uploads/2026/07/Apprentice-Toolkit-Web-Version-2-En.pdf |
| S38 | TSSA "Fuels industry professional" page → "Gas and Oil Burner Technician Policies and Procedures" PDF (cover says **March 2025**) and "Gas Technician 3 Sign-Off Document" (June 2013) | https://www.tssa.org/fuels-industry-professional · https://www.tssa.org/sites/default/files/2023-12/Gas--Oil-Policy---Sept%202023---Final-for-Publication.pdf · https://www.tssa.org/sites/default/files/2023-10/FS-Practical-Skills-Sign-Off-Instrument-Form.pdf |

**Failed to load:** laws-lois.justice.gc.ca and www.canada.ca — blocked by this session's network (proxy 403 /
"host not allowed"). So the **federal Halocarbon Regulations, 2022 (SOR/2022-110) are still not read**.
The TSSA policy PDF gave "403" to plain `curl` once, but loaded fine through the browser.

### Findings

| ID | Finding (simple English) | Label | Exact source + section | URL |
|---|---|---|---|---|
| RFX1 | **Correction to RF13.** A CofQ in **any compulsory trade** has a term of **one year** (not 3 years). BOSTA says 3 years only "if no term is prescribed"; 877/21 s. 3 prescribes one year: "is one year". This covers **313A, 313D, 309A, 309C and 306A** (all are compulsory, 876/21 s. 2 items 6, 7, 14, 15, 16). | LAW | O. Reg. 877/21 s. 3; BOSTA s. 10(5); O. Reg. 876/21 s. 2 | https://www.ontario.ca/laws/regulation/210877 |
| RFX2 | If the holder applies to renew **before expiry**, the certificate stays valid until the Registrar decides. Proof of payment for renewal and STO "temporary proof" count as **proof of certification** to show an inspector. | LAW | BOSTA s. 10(3); O. Reg. 877/21 s. 2 para 1 | https://www.ontario.ca/laws/statute/21b28 |
| RFX3 | STO says journeypersons in compulsory trades "must renew their Certificate of Qualification each year"; annual fee **$60 + HST**; an expiry sticker is issued for the wallet card and the Public Register shows the new expiry date. | GUIDANCE | STO "Work in the compulsory trades"; STO "Certificate of Qualification" | see S36 |
| RFX4 | Provisional CofQ: prescribed term, or **1 year** if none; the Registrar may extend it for reasons outside the person's control (e.g. exam not available). | LAW | BOSTA s. 17(2), (4); O. Reg. 877/21 s. 4 | https://www.ontario.ca/laws/regulation/210877 |
| RFX5 | **Exemptions from BOSTA s. 6:** OYAP / approved pre-apprenticeship trainees; a person **permanently employed in an industrial plant** working only inside that plant; and holders of a Quebec certificate (or Quebec apprentices) in some trades, including **313A, Electrician C&M and Plumber** (313D, 309C not listed). | LAW | O. Reg. 877/21 s. 9(1) paras 1–3 | https://www.ontario.ca/laws/regulation/210877 |
| RFX6 | **Apprentice supervision (RF15 / E-A6):** BOSTA, 877/21, 876/21 and 875/21 have **no rule** on how close an apprentice must be supervised (same site / direct). The Act only sets the **ratio** (s. 8). The word "supervis" appears in BOSTA and 877/21 only for unrelated things (CEO of STO; OYAP school boards). STO site search for "supervision" found nothing. | **UNKNOWN** (no law found) | BOSTA s. 8; 877/21 s. 1 | S29, S30, S36 |
| RFX7 | What STO documents **do** say: the sponsor must follow BOSTA "including journeyperson-to-apprentice ratios"; for a compulsory trade a **trainer** must hold a **valid CofQ**; the trainer signs each skill in the logbook; the sponsor must tell STO if trainers change. The 313D training standard says ratios exist "to provide consistent supervision, training and continuity of work". None of them says "on site" or "direct". | GUIDANCE | STO Sponsor Agreement (2025-02) Section B (a), (b), (c), (g) and "Trainer Qualifications" (i); 313D ATS "Definitions — Ratios" | see S37 |
| RFX8 | **Portable plug-in units:** the exclusion of single-phase, hermetically sealed, self-contained, factory-precharged **portable plug-in appliances (≤ 240 V)** is written **only** in s. 119(2) (313D). Section 116 (313A) has no such sentence, and the 313A training standard repeats s. 116 with no exclusion. So the law does **not** say these units are outside 313A. Note: 463/10 still applies to refrigerant work on them (they are "refrigeration equipment"). | LAW (text) + **UNKNOWN** (STO's official reading) | O. Reg. 875/21 s. 116, s. 119(2); 313A ATS "Scope of Practice" | https://www.ontario.ca/laws/regulation/210875 |
| RFX9 | **Heat pumps:** the law still does not use the words "heat pump". But STO's official documents treat them as part of the trades: every 313D exam skill set is named "Residential Air Conditioning **and Heat Pump**" (e.g. "Service Residential Air Conditioning and Heat Pump" = 21% of the exam); the 313A and 313D training standards list "heat pump system" and "testing defrost controls on heat pumps"; STO trade pages say the trades include **geo-exchange** systems. So an air-source heat pump is **313A/313D work** (and 313D only inside the s. 119(1) size limits). | GUIDANCE (strong) on top of LAW scope "heating-cooling combination system" | 875/21 s. 116(1); 313D Exam Counselling Sheet; 313A ATS (skill on identifying systems); 313D ATS | see S37 |
| RFX10 | **"Residential family dwelling" / "independent unit":** not defined in 875/21, BOSTA or the 313D training standard (it only repeats s. 119). The electrician-domestic scope (309C) uses a **different** test: "houses or multiple dwelling buildings containing six or fewer dwellings" — do not copy it to 313D. | **UNKNOWN** | 875/21 s. 119(1) para 1; compare s. 45 | https://www.ontario.ca/laws/regulation/210875 |
| RFX11 | **ODP card — who issues:** the **Director** (Ministry of the Environment, Conservation and Parks) issues and renews it after a Director-approved course; **HRAI** (or Local 787 JTAC) runs the course and handles renewals. Card shows name, number, expiry. **Valid 5 years**; renew **before** expiry or you must take the course again. | LAW + GUIDANCE | O. Reg. 463/10 s. 34(1), (4)–(7); ontario.ca page | S34, S35 |
| RFX12 | **Recovery equipment:** before servicing/testing, the certified person **or employer owns** recovery equipment, **or** has a **written contract** with "immediate access" to it. | LAW | O. Reg. 463/10 s. 22(1)(a), (b) | https://www.ontario.ca/laws/regulation/100463 |
| RFX13 | **Leak test:** must follow the federal "Environmental Code of Practice"; the tester must **tell the owner** the result; and must **fix a notice (tag)** on the equipment: date, name, ODP number + expiry, employer, result, and if leaking "no person shall add a refrigerant … until the leak is repaired". Nobody removes it except to put a new one. | LAW | O. Reg. 463/10 s. 22(4), (5); s. 23(3), (6) | same |
| RFX14 | **Service record** (made "promptly") for every service or test, with the 4 items in s. 23(1) (refrigerant bought + supplier; any discharge + reason; date, tech, employer; work done, refrigerant used / recovered type + estimated amount). Refrigerant named by the regulation's terms. Records and leak tags kept **2 years** — by the **employer** (if employee), else by the tech. The ministry page adds: give them to the government if asked, and put the employer's name on service records, leak-test notices and empty notices. | LAW + GUIDANCE | O. Reg. 463/10 s. 23(1), (2), (7); ontario.ca page "Records of use" | same |
| RFX15 | **Federal Halocarbon Regulations, 2022 (SOR/2022-110):** text could not be opened (site blocked). Whether a home A/C job has any federal duty (logbook, federal certification) is **not checked**. RF28 stays as it was. | **UNKNOWN** | — | https://laws-lois.justice.gc.ca/eng/regulations/SOR-2022-110/ (blocked) |
| RFX16 | **TSSA Policies and Procedures (March 2025), Section 6:** to get a gas certificate you need an accredited training program (≥ 75% in each module), ≥ 75% on the TSSA exam and the practical, done within **one year** of finishing the program, ≥ 80% attendance. | GUIDANCE | TSSA P&P s. 6(1)(a)–(e) | S38 |
| RFX17 | **G2 prerequisite (P&P s. 6(5)):** a valid **G3**, plus **either** an accredited G3 program **or** ≥ **450 hours** documented G3 work "under the appropriate level of supervision" of a **G1, G2 or DA**, on a declaration on **company letterhead** with start date, supervisor name(s) + certificate number(s), the 450 hours, and **at least 10 addresses** with the work done at each. | GUIDANCE | TSSA P&P s. 6(5)(a)–(c) | S38 |
| RFX18 | **G1 prerequisite (P&P s. 6(2)):** G1 modules + G1 exam, a valid **G2**, and **4,000 hours (2 years)** as a G2, of which **≥ 500 hours** on systems **> 400,000 Btuh** under **direct supervision of a G1** (or an approved program instead of the 500 h; or, if the person already holds a TSSA certificate allowing unsupervised work > 400,000 Btuh, the 500 h without the direct-supervision condition). | GUIDANCE (matches 215/01 s. 21(2) para 2) | TSSA P&P s. 6(2)(a)–(e) | S38 |
| RFX19 | **G3 supervision in the P&P:** the P&P itself does **not** define direct vs general; it only says "appropriate level of supervision" and points to 215/01 for scopes (P&P s. 15: work only within the certificate's scope). The definitions are in the **law** and are quoted in the TSSA **G3 Sign-Off Document**: **direct** = supervisor "on site in close proximity" and available; **general** = supervisor "may or may not be on site but … readily available". Under general supervision only the 4 tasks of s. 22(1), never the first activation of a new/converted appliance (s. 22(2)); under direct supervision, anything in the supervisor's scope (s. 22(4)). Supervisor must be **G1, G2 or DA**. (Same as CODE-RULES-CHECK.md R28 — confirmed again.) | LAW + GUIDANCE | O. Reg. 215/01 s. 1(1), 22(1), (2), (4); TSSA G3 Sign-Off Document pp. 2–4 | S33, S38 |
| RFX20 | **G3 Sign-Off Document:** one sign-off **per task** (the 4 tasks), each with supervisor name, certificate number, signature and date; the form "must be kept by the G3 and the Supervising Certificate Holder(s)" and be "readily available to TSSA Inspectors". It is the proof that the G3 may work under **general** supervision. | GUIDANCE (required by LAW s. 22(1) "in a form … published by the director") | TSSA G3 Sign-Off Document (June 2013) p. 4–5; 215/01 s. 22(1) | S38 |
| RFX21 | **Gas certificate term:** TSSA certificates expire on the holder's **second birthday after issue** (2-year renewal); not renewed → **suspended 12 months**, then terminated; no work with a suspended/terminated certificate. Law: no work after expiry; renewal within 1 year after expiry possible with an upgrading course; after 1 year = new application. | LAW + GUIDANCE | 215/01 s. 4(1)–(5); TSSA P&P s. 3(1)(a), s. 8 | S33, S38 |
| RFX22 | **Several licences at once — allowed.** BOSTA: "A particular practice may be included in more than one trade's scope of practice." 215/01 itself expects a gas tech to **also hold** BOSTA CofQs: a G1/G2 may go beyond the gas side of an A/C unit only if also **313A/313D** (s. 20(2) para 6); run wiring back to the panel only if also **309A/309C** (para 7); do more than reconnect water piping only if also **306A** (plumber) **or steamfitter** (para 3); do sheet metal beyond the plenum only if also **sheet metal worker / residential (low rise) sheet metal installer** (para 8). G2 gets the same list (s. 21(2) para 1). So each licence covers **only its own scope**. | LAW | BOSTA s. 5(2); O. Reg. 215/01 s. 20(2) paras 3, 6, 7, 8; s. 21(2) para 1 | https://www.ontario.ca/laws/regulation/010215 |
| RFX23 | The reverse is also law: a 313A/313D CofQ gives **no** TSSA rights (875/21 s. 116(3); applies to 313D through s. 119(1) "same as" 313A). An **IMT** may not work on refrigerating/A-C units at all (215/01 s. 30(1) para 1). | LAW | O. Reg. 875/21 s. 116(3), 119(1); 215/01 s. 30(1) | S31, S33 |
| RFX24 | **Combo job (furnace + A/C) by one person with G2 + 313D (or 313A) + ODP card:** no extra rule found that forbids it or adds a step. Each task is checked against its own licence: gas side → G2 (≤ 400,000 Btuh); refrigerant circuit → 313A/313D (313D only inside s. 119 limits) **and** valid ODP card + recovery equipment; new circuit to the panel → 309A/309C (plus ESA rules, Part 1). | LAW (inference from RFX22, RFX23, RFX12) | as RFX22, RFX23; 463/10 s. 22 | — |
| RFX25 | The plumber scope (306A) includes "installing piping for any process, including the conveyance of gas". This does **not** remove the TSSA rule that gas work needs a gas certificate (215/01 s. 3 — see N4 above); how the two fit was **not** checked. | LAW (text) + **UNKNOWN** (interaction) | O. Reg. 875/21 s. 103(1) para 3 | https://www.ontario.ca/laws/regulation/210875 |

### Suggested app rules (all **Not checked**, need owner approval)

| ID | Suggested app rule | Based on |
|---|---|---|
| RFL13 | CofQ expiry for **313A/313D/309A/309C/306A**: store an expiry date and expect a **yearly** renewal (not 3 years). Warn 30 days before. If expired: allow "renewal applied before expiry" with proof (receipt / STO temporary proof) as valid, else block the trade's tasks. | RFX1–RFX3 |
| RFL14 | Provisional CofQ: expiry date required; counts as an apprentice for the ratio (already RFL5). | RFX4, RF11 |
| RFL15 | Apprentices (313A/313D/309A/306A): app checks **ratio** and that a named **trainer with a valid CofQ in the same trade** is linked to the apprentice. App must **not** claim a legal "on-site" rule; if the owner wants "journeyperson on site", label it **company rule**. | RFX6, RFX7 |
| RFL16 | Heat-pump jobs use the **Refrigeration/A-C path** (313A/313D + ODP), with the 313D size limits. | RFX9 |
| RFL17 | Portable / window plug-in units: do **not** block a 313A; for 313D-only techs show "outside 313D scope (s. 119(2))"; ODP card still needed for refrigerant work. | RFX8 |
| RFL18 | ODP card: number + expiry required; block refrigerant tasks if expired; reminder "renew **before** expiry or retake the course". | RFX11 |
| RFL19 | Leak-test task: record the owner was told the result; produce the tag text (RFL7); keep 2 years with the employer. | RFX13, RFX14 |
| RFL20 | Worker profile can hold **many licences** (G1/G2/G3/DA, 313A/313D, 309A/309C, 306A, ODP). Each **task** names the licence it needs; a combo job is allowed for one worker only if they hold every licence its tasks need. | RFX22–RFX24 |
| RFL21 | G2 upgrade helper (optional): log G3 hours with supervisor name + certificate number and job addresses, so the company can fill the TSSA 450-hour declaration (≥ 10 addresses). | RFX17 |
| RFL22 | G3 general-supervision tasks require a stored **sign-off per task** (supervisor name, cert no., signature date); rename "indirect" → **general** (same as R28 in CODE-RULES-CHECK.md). | RFX19, RFX20 |
| RFL23 | Gas certificate expiry: 2-year term; expired → block gas tasks (215/01 s. 4(1)); show "suspended" status if not renewed. | RFX21 |

### Still UNKNOWN after this check (ask the authority)

1. Apprentice supervision distance for BOSTA trades (ask **STO** / Ministry of Labour) — RFX6.
2. Meaning of "independent unit in a residential family dwelling" (duplex, condo suite) — ask **STO** — RFX10.
3. Whether portable plug-in units are outside 313A too — ask **STO** — RFX8.
4. Federal Halocarbon Regulations, 2022 — site blocked here; needs laws-lois.justice.gc.ca / canada.ca allowed — RFX15.
5. Plumber "conveyance of gas" vs TSSA gas certificate — ask **TSSA** — RFX25.
