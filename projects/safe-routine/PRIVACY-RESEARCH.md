# SafeRoutine — Customer Privacy Research (PIPEDA, Ontario)

> **Research aid, not legal advice.** Nothing here is an app rule yet. Every suggestion in the
> design part starts as **Not checked**. The owner (and the owner's lawyer for the items listed at
> the end) must approve each one before it is built or published.

- Research date: 2026-12-05.
- Short quotes only (a few words). Everything else is our own short wording.
- Simple words used:
  - **Personal information** = any information about a person who can be identified (المعلومات الشخصية).
  - **Safeguards** = ways to protect information: locks, passwords, encryption, limits on who sees what (وسائل الحماية).
  - **Encryption** = the data is scrambled so only someone with the key/password can read it (التشفير).
  - **Masking** = showing only part of the information, e.g. "J. S." instead of "John Smith" (إخفاء جزئي).
  - **Retention** = how long we keep information (مدة الاحتفاظ).
  - **Breach** = information is lost, stolen, or seen by someone who should not see it (اختراق / تسرّب).
  - **RROSH** = "real risk of significant harm" — the test for when a breach must be reported (خطر حقيقي بضرر كبير).

## How to read the labels

| Label | Meaning (simple English) |
|---|---|
| **LAW** | I read it in the Act or regulation text itself. Section number is exact. |
| **GUIDANCE** | Official regulator advice (Privacy Commissioner, IPC). Not law, but shows how the regulator thinks. **Note:** I could only see these pages through web-search summaries (the sites were blocked — see "Blocked sites"). Treat the wording as "seen in a summary", and check the page before relying on it. |
| **PRACTICE** | What other field-service software does, or common security practice. Not law. |
| **UNKNOWN** | Could not find or could not read the official source. Do not build a rule on it until checked. |

## Sources read

| # | Source | How read | URL |
|---|---|---|---|
| S1 | PIPEDA, S.C. 2000, c. 5 — full text incl. Schedule 1 (official Justice Canada XML, "current to" 2026-03-31, last amended 2025-03-04) | Full text, via Justice Canada's official GitHub copy (laws-lois.justice.gc.ca itself was blocked) | https://laws-lois.justice.gc.ca/eng/acts/P-8.6/ (copy: https://github.com/justicecanada/laws-lois-xml, file `eng/acts/P-8.6.xml`) |
| S2 | Breach of Security Safeguards Regulations, SOR/2018-64 | Full text, same GitHub copy | https://laws-lois.justice.gc.ca/eng/regulations/SOR-2018-64/ |
| S3 | Health Information Custodians in the Province of Ontario Exemption Order, SOR/2005-399 | Full text, same GitHub copy | https://laws-lois.justice.gc.ca/eng/regulations/SOR-2005-399/ |
| S4 | O. Reg. 212/01 Gaseous Fuels (current; last amendment 117/15; e-Laws currency 2026-11-27) | Full text, headless browser | https://www.ontario.ca/laws/regulation/010212 |
| S5 | O. Reg. 463/10 Ozone Depleting Substances and Other Halocarbons | Full text, headless browser | https://www.ontario.ca/laws/regulation/100463 |
| S6 | O. Reg. 215/01 Fuel Industry Certificates | Full text searched for record rules | https://www.ontario.ca/laws/regulation/010215 |
| S7 | OPC: Personal Information Retention and Disposal: Principles and Best Practices | Search summary only (blocked) | https://www.priv.gc.ca/en/privacy-topics/business-privacy/breaches-and-safeguards/safeguarding-personal-information/gd_rd_201406/ |
| S8 | OPC: What you need to know about mandatory reporting of breaches of security safeguards | Search summary only (blocked) | https://www.priv.gc.ca/en/privacy-topics/business-privacy/breaches-and-safeguards/privacy-breaches/respond-to-a-privacy-breach-at-your-business/gd_pb_201810/ |
| S9 | OPC: Guidelines for obtaining meaningful consent (2018) | Search summary only (blocked) | https://www.priv.gc.ca/en/privacy-topics/collecting-personal-information/consent/gl_omc_201805/ |
| S10 | OPC: Ten tips for reducing the likelihood of a privacy breach (employee snooping, role-based access) | Search summary only (blocked) | https://www.priv.gc.ca/en/privacy-topics/business-privacy/safeguards-and-breaches/privacy-breaches/02_05_d_65_tips/ |
| S11 | OPC: mobile devices at work / BYOD tips (2011, 2015 — archived pages) | Search summary only (blocked) | https://www.priv.gc.ca/en/privacy-topics/employers-and-employees/mobile-devices-and-online-services-at-work/02_05_d_46_dpd/ and .../gd_byod_201508/ |
| S12 | OPC: Guidelines for processing personal data across borders (2009) | Search summary only (blocked) | https://www.priv.gc.ca/en/privacy-topics/personal-information-transferred-across-borders/gl_dab_090127/ |
| S13 | OPC: Interpretation bulletin — personal information (identifiable = "serious possibility") and OPC 2024 de-identification note | Search summary only (blocked) | https://www.priv.gc.ca/en/privacy-topics/privacy-laws-in-canada/the-personal-information-protection-and-electronic-documents-act-pipeda/pipeda-compliance-help/pipeda-interpretation-bulletins/interpretations_02/ |
| S14 | IPC Ontario blog: Access and privacy in private sector businesses | Search summary only (blocked) | https://www.ipc.on.ca/en/media-centre/blog/access-and-privacy-private-sector-businesses |
| S15 | OPC: Summary of privacy laws in Canada | Search summary only (blocked) | https://www.priv.gc.ca/en/privacy-topics/privacy-laws-in-canada/02_05_d_15/ |
| S16 | Canadian Centre for Cyber Security: Securing enterprise mobility (ITSM.80.001) | Search summary only (blocked) | https://cyber.gc.ca/en/guidance/securing-enterprise-mobility-itsm80001-2026 |
| S17 | ServiceTitan help: technician permissions for customer contact details | Search summary only (blocked) | https://help.servicetitan.com/docs/technician-cannot-access-contact-details-on-a-job |
| S18 | Law-firm notes on Bill C-36 (tabled 2026-06-15) | Search summary only | e.g. https://www.mccarthy.ca/en/insights/blogs/techlex/bill-c-36-what-organizations-need-to-know-about-canada-s-new-privacy-reform |

## Findings

### A. Which law applies (question 6)

| ID | Finding | Label | Source + section | URL |
|---|---|---|---|---|
| P1 | PIPEDA Part 1 applies to every organization for personal information it collects, uses or discloses "in the course of commercial activities". A gas/HVAC, electrical or plumbing company serving customers is doing commercial activity. | LAW | PIPEDA s. 4(1)(a) | S1 |
| P2 | Ontario has no general private-sector privacy law. The IPC says its laws do not apply to private companies; business privacy goes to the federal Privacy Commissioner (OPC) under PIPEDA. The OPC list of "substantially similar" provincial laws names Alberta, B.C. and Quebec for general private-sector coverage — not Ontario. | GUIDANCE | IPC blog; OPC summary of privacy laws | S14, S15 |
| P3 | The only Ontario exemption from PIPEDA is for **health information custodians** under PHIPA. A trade contractor is not a health information custodian, so this does not apply to SafeRoutine customers. | LAW | SOR/2005-399 s. 1 | S3 |
| P4 | Reform is pending: Bill C-36 (Protecting Privacy and Consumer Data Act), tabled 2026-06-15, would replace PIPEDA Part 1 and the OPC with a new regulator, with order powers and penalties. I could not confirm its stage. Today PIPEDA still applies. | UNKNOWN (status) | Law-firm notes only | S18 |
| P5 | Knowingly breaking the breach-report or breach-record rules is an offence: fine up to $10,000 (summary) or $100,000 (indictable). | LAW | PIPEDA s. 28 | S1 |

### B. Collection, use, retention (question 1)

| ID | Finding | Label | Source + section | URL |
|---|---|---|---|---|
| P6 | The company is responsible for personal information it controls, including information given to a third party for processing (e.g. the hosting/database provider). It must use a contract or other means for "comparable" protection. | LAW | PIPEDA Sch. 1, 4.1, 4.1.3 | S1 |
| P7 | The company must name a person accountable for privacy, and have policies: procedures to protect information, complaints handling, **staff training**. | LAW | Sch. 1, 4.1, 4.1.4 | S1 |
| P8 | Collect only what is needed for the stated purposes — both amount and type. | LAW | Sch. 1, 4.4, 4.4.1 | S1 |
| P9 | Use only for the purposes it was collected for (unless consent or law). Keep it "only as long as necessary". | LAW | Sch. 1, 4.5 | S1 |
| P10 | Organizations "should" have retention guidelines with **minimum and maximum** retention periods. They may also be subject to legal retention periods. ("Should" = recommendation, s. 5(2).) | LAW (a "should") | Sch. 1, 4.5.2; s. 5(2) | S1 |
| P11 | Information no longer needed "should be destroyed, erased, or made anonymous"; the organization **shall** have guidelines and procedures for destruction. | LAW | Sch. 1, 4.5.3 | S1 |
| P12 | **No fixed number of days** exists in PIPEDA or its regulations for keeping customer data. The OPC retention guide says each organization must set its own periods (min/max per type of information), remove copies and backups too, and that there is no "one size fits all" period (that phrase seen only in a secondary summary). The OPC PIA guide suggests configuring systems to delete or flag data when the period ends. | LAW (no number) + GUIDANCE | Sch. 1, 4.5.2; OPC retention guide | S1, S7 |
| P13 | Legal minimum for some trade records: refrigerant service/test records and copies of leak-test notices must be kept **2 years** from the service date, by the employer. | LAW | O. Reg. 463/10 s. 23(7) | S5 |
| P14 | O. Reg. 212/01 and 215/01: I found **no** general rule on how long a contractor keeps job records or red tag copies. (212/01 s. 18(2) is about the distributor's inspection report; 215/01 s. 10(2) is employer training records.) The TSSA contractor audit program may expect records — not checked. | UNKNOWN | 212/01, 215/01 searched | S4, S6 |

### C. Safeguards, phones, need-to-know (questions 1 and 2)

| ID | Finding | Label | Source + section | URL |
|---|---|---|---|---|
| P15 | Safeguards must fit the sensitivity of the information and protect against loss, theft, unauthorized access, copying, use or change — in any format. | LAW | Sch. 1, 4.7, 4.7.1 | S1 |
| P16 | Safeguards depend on sensitivity **and on the amount, distribution and format** of the information and the storage method. (Many copies on many phones = more distribution = more protection needed.) | LAW | Sch. 1, 4.7.2 | S1 |
| P17 | Methods "should" include organizational measures such as limiting access on a **"need-to-know" basis**, and technological measures such as **passwords and encryption**. | LAW (a "should") | Sch. 1, 4.7.3(b), (c) | S1 |
| P18 | Employees must be made aware of confidentiality. Disposal must be done with care. | LAW | Sch. 1, 4.7.4, 4.7.5 | S1 |
| P19 | OPC: an employee's access should match the employee's **role**; have documented steps to give and remove access (e.g. when a role changes); monitor/audit for snooping, especially where staff have broad access to customer data. The company is accountable even when an employee snoops for personal reasons. | GUIDANCE | OPC ten tips; OPC findings (e.g. PIPEDA-2016-001) | S10 |
| P20 | OPC mobile-device tips: minimize personal data on devices, use up-to-date encryption, keep an inventory of devices to limit damage if one is lost or stolen. (Pages are old/archived, 2011 and 2015.) I could not confirm a "remote wipe" item in the OPC text. | GUIDANCE | OPC workplace mobile tips; BYOD tips | S11 |
| P21 | Canadian Centre for Cyber Security: store sensitive data on mobiles encrypted, separate work and personal data, consider a mobile-management tool, use strong (phishing-resistant) multi-factor login. | GUIDANCE (security agency, not privacy law) | ITSM.80.001 | S16 |
| P22 | Masking/initials: PIPEDA has **no rule** that names initials or pseudonyms. "Personal information" = about an *identifiable* person; the OPC uses the "serious possibility" test. Initials + street address + job date can easily point to one person, so **masked data is still personal information** (the OPC 2024 note says pseudonymized data is still personal information). Masking is therefore a good **need-to-know safeguard** (P17), not a way out of PIPEDA. | LAW (definition s. 2) + GUIDANCE | PIPEDA s. 2(1) "personal information"; OPC bulletin; OPC 2024 note | S1, S13 |
| P23 | Field-service software practice: ServiceTitan lets the admin turn off "View Customer Record" / "View Location Record" for technicians, so a technician's job screen hides contact details. | PRACTICE | ServiceTitan help pages | S17 |

### D. Legal records that need customer identity (question 3)

| ID | Finding | Label | Source + section | URL |
|---|---|---|---|---|
| P24 | Immediate hazard (certificate holder): shut off gas; tell distributor orally; give **written notice to the user** describing the condition and directing not to use; written notice to distributor within 14 days; affix a notice with the same information to the appliance. | LAW | O. Reg. 212/01 s. 13(3)(a)–(e) | S4 |
| P25 | No immediate hazard: oral notice to distributor right away; **written notice to the user** describing the condition and that the distributor was told; written notice to distributor within 14 days; affix notice. | LAW | O. Reg. 212/01 s. 14(3) | S4 |
| P26 | The regulation lists the **content** of the user notice (condition + direction / distributor told). It does **not** list the user's name or address as required fields. But the notice is given "to the user", and the distributor must be able to find the site, so in practice the record must identify the site (address) and the person notified. Exact TSSA/utility form fields: not found. | LAW (content) + UNKNOWN (form fields) | 212/01 s. 13(3)(c), 14(3)(b) | S4 |
| P27 | Whoever removes a tag must write **their own** certificate number, name and address on it and send it to the distributor. (Technician's info, not the customer's.) | LAW | 212/01 s. 13(6), 14(5) | S4 |
| P28 | Owner/user duties: must not use the appliance; must tell the distributor within 14 days after correction. This shows the law expects the owner/user to be clearly notified. | LAW | 212/01 s. 13(4), (5); 14(4) | S4 |
| P29 | Refrigerant service records must contain: refrigerant bought + seller, any discharge, date, technician name, employer, description, amounts used/recovered. **No owner/customer name is required.** The leak-test notice on the equipment lists date, tester name, certificate no. and expiry, employer, result, leak statement — **no owner name.** Keep 2 years. | LAW | O. Reg. 463/10 s. 23(1), (3), (7) | S5 |
| P30 | So masking on the phone screen is fine, but the **office copy** of red tag / hazard / refrigerant records must stay complete and linked to the real site (and person notified) for the legal period. Masking must never remove data from the legal record itself. | Our reading of P24–P29 | — | — |

### E. Consent and customer choice (question 4)

| ID | Finding | Label | Source + section | URL |
|---|---|---|---|---|
| P31 | Knowledge and consent are needed to collect, use or disclose, except where inappropriate. Consent can be implied for less sensitive information and when it fits the person's reasonable expectations (a customer booking a furnace repair expects the company to use name, address and phone to do the job). | LAW | Sch. 1, 4.3, 4.3.5, 4.3.6 | S1 |
| P32 | Consent is valid only if the person would understand the nature, purpose and consequences. | LAW | PIPEDA s. 6.1 | S1 |
| P33 | The company may not force consent beyond what is needed for the service. | LAW | Sch. 1, 4.3.3 | S1 |
| P34 | A person may withdraw consent (subject to legal/contract limits); the company must explain the effects. → A customer cannot "withdraw" the legally required red tag notice or refrigerant record. | LAW | Sch. 1, 4.3.8 | S1 |
| P35 | Employees vs third parties: PIPEDA does not define "use" and "disclosure". The OPC treats a transfer to a service provider **for processing** as a "use", not a disclosure (2009 guideline, kept in 2019 — though the OPC's Equifax reasoning called that view doubtful). Staff of the same company working on the customer's job is ordinary internal **use** for the stated purpose. **Not a direct quote from a law — confirm with lawyer.** Internal use is still limited by purpose (4.5) and need-to-know (4.7.3). | GUIDANCE + our reading | OPC 2009 cross-border guideline; Sch. 1, 4.5, 4.7.3 | S12, S1 |
| P36 | Meaningful consent guidelines (2018): explain privacy practices in a clear, understandable way; emphasise key elements (what is collected, with whom shared, purposes, risks); form of consent depends on sensitivity. The guideline has "must do" / "should do" lists — exact wording **not read** (blocked). | GUIDANCE (partly UNKNOWN) | OPC meaningful consent guidelines | S9 |
| P37 | Nothing found that **requires** a "show my name to the technician" opt-in. It is allowed as an extra, as long as legal records stay complete (P30). | Our reading | — | — |

### F. Lost phone = breach? (question 5)

| ID | Finding | Label | Source + section | URL |
|---|---|---|---|---|
| P38 | "Breach of security safeguards" = **loss** of, unauthorized access to, or unauthorized disclosure of personal information caused by a failure of safeguards (or no safeguards). A lost phone holding customer data fits "loss". | LAW | PIPEDA s. 2(1) | S1 |
| P39 | Report to the OPC **and** notify each affected person, "as soon as feasible", **only if** it is reasonable to believe there is a real risk of significant harm (RROSH). | LAW | PIPEDA s. 10.1(1), (2), (3), (6) | S1 |
| P40 | "Significant harm" includes humiliation, damage to reputation, financial loss, identity theft, damage to or loss of property, bodily harm, etc. RROSH factors: **sensitivity** of the information and **probability of misuse**. | LAW | s. 10.1(7), (8) | S1 |
| P41 | OPC: when judging probability of misuse, consider things like who could get access, how long it was exposed, malicious intent, whether data was **encrypted** / anonymized / not easily accessible, and whether it was **recovered**. (Seen in summaries; exact OPC wording not read.) | GUIDANCE | OPC mandatory reporting guide | S8 |
| P42 | **Record every breach for 24 months** — even ones that do not need reporting. Record must allow the OPC to check compliance. | LAW | PIPEDA s. 10.3; SOR/2018-64 s. 6 | S1, S2 |
| P43 | Report content: circumstances, date, info involved, number of people, steps taken, notification steps, contact person. Notice to people: similar + what they can do. Direct notice (phone, mail, email, in person) unless an exception. | LAW | SOR/2018-64 s. 2, 3, 4, 5 | S2 |
| P44 | Also notify other organizations that can reduce the harm (e.g. the phone carrier? the hosting provider?) when notifying people. | LAW | PIPEDA s. 10.2 | S1 |
| P45 | Why customer addresses can matter for harm: an address + "furnace shut off / red tag" + "access notes" (lockbox code, "key under mat", "home alone", alarm code) could help a burglar → "damage to or loss of property" is a listed harm. **Access notes are the most sensitive field in a field-service app.** | Our reading of s. 10.1(7) | — | — |

## Suggested design for SafeRoutine

**Every item below is "Not checked".** The owner decides; the lawyer checks the items in the last section.

### 1. Main idea

- The **server** keeps the full, legal record (needed for red tags, refrigerant records, billing). (Not checked)
- The **phone** shows and keeps only what the person needs for the jobs they are assigned to, and only for a short time. (Not checked)
- **Masking is a display and phone-storage safeguard. It never removes data from the legal record.** (Not checked)

### 2. What each role sees (need-to-know, P17, P19)

Legend: **Full** = full name, phone, email, full address. **Masked** = initials + street name only, e.g. "J. S. — Maple Ave". **Job-only** = shown only on a job the person is assigned to, while that job is active.

| Data | Technician (G2/G1) | G3 / helper / apprentice | Dispatcher | Supervisor | Accountant | Owner / Admin |
|---|---|---|---|---|---|---|
| Calendar / job list | Masked | Masked | Full | Full for own team, masked for others (option) | Masked | Full |
| Name, phone | Job-only (Full) | Job-only, name only; phone hidden (option: call through dispatcher) | Full | Full for team jobs | Name only on invoices | Full |
| Full street address + unit | Job-only | Job-only | Full | Full for team jobs | Billing address only | Full |
| Access notes (lockbox, alarm, pets, "key under mat") | Job-only, only from "On the way" until job "Done"; never in lists, exports or notifications | Same, only if on the job | Full (write) | Full for team jobs | **Never** | Full |
| Equipment + safety history at the address (red tags, hazards — R35) | Yes, on the job (safety needs it) | Yes, on the job | Yes | Yes | No | Yes |
| Past jobs at this customer | Last N visits for the same address/appliance, on the job only (option: technical notes only, no prices) | Same | Full | Full | Invoices only | Full |
| Prices, invoices, payment info | No (option: show job price only if tech collects payment) | No | Read | Read for team | Full | Full |
| Customer list / search all customers | **No** | **No** | Yes | Team only | Billing search only | Yes |
| Export / print customer data | No | No | Yes (logged) | Yes (logged) | Billing only (logged) | Yes (logged) |
| Red tag / hazard notice to the user | Full user name + site address on the notice (legal record, P26, P30) | Hazard report: full site address | Full | Full | No | Full |

Notes:
- **Solo** role (self-employed): is owner + technician; sees everything of his own business. Phone storage rules still apply. (Not checked)
- "Job-only" ends when the job is closed **or** reassigned away (same trigger already used for drafts, D8 in OFFLINE-PLAN.md). (Not checked)
- Every opening of full customer details by any role is written to the audit log (who, when, which job) — helps the "monitor for snooping" advice (P19). (Not checked)
- All of this must be enforced by **server rules** (what data the server sends to each phone), not only hidden on screen — hiding on screen alone does not protect a lost phone. Same principle as the "Privacy between businesses" section in ROADMAP.md. (Not checked)

### 3. Masking rules

| Option | What | Good | Bad |
|---|---|---|---|
| M1 (suggested) | Lists/calendar: initials + street name + city ("J. S. — Maple Ave, Barrie"). Full details on the job screen of an assigned, active job. | Simple; tech can still plan the route | Initials + street can still identify someone (P22) — reduces risk, does not remove it |
| M2 | Lists/calendar: job number + city + appliance only. No name at all. | Least data | Harder for techs to recognise jobs; more calls to dispatch |
| M3 | Full name in lists for the tech's own day only | Easiest to use | More data on phone; weaker need-to-know |

Must **stay unmasked** (in the legal record and on the printed/sent notice):
- Red tag / unsafe-condition written notice: the condition, the "do not use" direction (or that the distributor was told), the site address, the appliance, and the person notified (P24–P26). (Not checked)
- Notice to the distributor within 14 days: site address and appliance (P24–P25). (Not checked)
- Refrigerant records / leak test notice: technician name, certificate, employer, date, results; customer name **not** required by s. 23, but the record must be linked to the site/equipment in the office copy (P29). (Not checked)
- Invoices: billing name and address. (Not checked)

### 4. Phone storage rules (P12, P16, P20, P21)

**There is no fixed number of days in PIPEDA or the regulations (P12). The company must choose and write down its own periods.**

What may be kept offline on the phone (suggested): only the person's **assigned jobs** for a short window — e.g. today + next day + jobs not yet synced. Masked list data + full details of those jobs only. Never the whole customer list. Never billing/payment data. (Not checked)

| Option | Delete from phone when… | Good | Bad |
|---|---|---|---|
| T1 | Job is closed, reassigned, or synced + done | Smallest risk | No offline look-back at yesterday's job |
| T2 (suggested) | Job done **and** synced, plus a short grace time (e.g. 24–72 h, owner picks), or at once on reassign | Tech can still check notes the next morning; small risk | A lost phone in the grace time still exposes those jobs |
| T3 | Fixed N days (e.g. 7 or 14) | Easy to explain | More data at risk; harder to justify as "needed" |

Always (suggested, Not checked):
- Unsent safety records (red tag, hazard report, statements) stay on the phone **until sent** (OFFLINE-PLAN.md D4) — then removed by the same rule.
- Access notes: removed from the phone as soon as the job is "Done", even in T2/T3.
- Encrypt the offline copy (e.g. key from the login / device lock). Require a phone screen lock. **Platform limit:** a single-file web page cannot force device encryption or a screen lock — the company policy must require it, and the installed app (PWA) can only encrypt its own storage.
- Log out after a period of no use; wipe the offline copy on logout.
- Office server retention (separate from phone): set min/max per record type. Minimum for refrigerant records = 2 years (P13). Red tag / job records: **minimum not found in 212/01 or 215/01 (P14)** — owner + lawyer to choose (business, insurance and limitation reasons). Delete or anonymize when the maximum is reached (P11).

### 5. Lost or stolen phone plan (P38–P45)

1. Technician reports the loss to the office **right away** (company policy + training, P7). (Not checked)
2. Admin presses **"Block this device / user"** in SafeRoutine: the server stops sending data to that login, and the app wipes its offline copy the next time it connects. (A web app cannot wipe a phone that never goes online — say this honestly; a mobile-management tool or the phone maker's "find my device" wipe is the real remote wipe.) (Not checked)
3. Change the user's password; end all sessions. (Not checked)
4. App shows the admin **what was on that phone**: list of jobs/customers in the offline copy at last sync (needs the app to record this on each sync). This answers "which customers are affected" for the breach record. (Not checked)
5. Write a **breach record** (keep 24 months) — always, even if not reportable (P42). SafeRoutine could have a simple "Breach log" form with the SOR/2018-64 fields. (Not checked)
6. Decide RROSH with the lawyer / OPC tool: was the data encrypted? phone locked? recovered? were access notes on it? (P40, P41). If RROSH: report to OPC and notify customers "as soon as feasible" (P39, P43). (Not checked)

### 6. Customer choice options (P31–P37)

| Option | What | Notes |
|---|---|---|
| C1 (suggested) | Default: technician sees full name only on the assigned active job. Customer may ask "use my first name only" or "no name, just the address" — dispatcher ticks it. | Legal notices still carry the needed details (P30, P34) |
| C2 | Customer opts **in** to "show my name in the technician's calendar" | Most private default; little benefit |
| C3 | Customer chooses a contact method (call via office only / tech may call me) | Useful for people who don't want staff to have their cell number |
| C4 | Privacy notice at booking (plain language): what we collect, why, who sees it (our staff by role, our hosting provider), how long we keep it, how to ask questions / access / complain | This is needed for consent and openness (P31, P32, P36; Sch. 1, 4.8). Not an "option" — needs lawyer wording |

### 7. Needs the owner's lawyer

1. Retention periods: office maximums per record type; minimum for red tag / job records (none found in 212/01, 215/01); TSSA contractor audit expectations (P12–P14).
2. Whether a lost phone with **encrypted, masked** data is RROSH — set a written procedure (P39–P41).
3. Privacy notice / consent wording for customers (P31–P36), and the meaningful-consent "must do" list (P36 — not read).
4. Hosting provider contract and where the data is stored (outside Canada?) — accountability 4.1.3 and the OPC "use vs disclosure" question (P6, P35).
5. Bill C-36 status and what changes if it passes (P4).
6. Employees' own phones (BYOD) vs company phones; and if any device tracking/GPS is ever added, Ontario's employer electronic-monitoring policy rules (not researched here).
7. Whether the "show only initials" approach and access-note rules are enough for the company's insurance.

## Unknowns (not found or not read)

- Exact wording of OPC guidance pages (retention guide, breach guide, meaningful consent "must do" list, mobile tips) — only search summaries seen.
- TSSA / utility red tag form fields (user name? account number?) — not found.
- Any legal minimum time to keep red tag notices or gas job records — not found in 212/01 or 215/01.
- Bill C-36 stage today.
- Whether any OPC guidance names a remote wipe as expected.

## Blocked sites (this cloud session)

- Blocked (could not connect): laws-lois.justice.gc.ca, laws.justice.gc.ca, priv.gc.ca, canada.ca, ipc.on.ca, cyber.gc.ca, publications.gc.ca, servicetitan.com, jobber.com, and law-firm sites.
- canlii.org: 403.
- Worked: ontario.ca (e-Laws, headless browser), tssa.org (reachable but no red-tag form found), raw.githubusercontent.com (Justice Canada's official XML copy of federal laws), web search summaries.

## Owner decisions (Dec 2026)
- P1. Main office (server / office roles) keeps full customer records (names etc.) as business records, long term.
  Owner wish: keep forever. **Lawyer to confirm**: PIPEDA Sch. 1, 4.5.2–4.5.3 expects the company to set a maximum
  retention period and destroy data no longer needed; safety history (red tags, gas records) is a strong reason for a long period.
- P2. Technicians and any other non-office people see only the information they need, when they need it, where they need it.
- P3. Technicians see customer **initials** only (lists, calendar, and on jobs), and only while the job is available or in progress.
- P4. Red tag: when the tech chooses "Red tag", the app asks the dispatcher for the full name. The red tag safety steps are
  never blocked waiting for the name. Owner chose A: the dispatcher adds the full name, OR the tech types the name the customer gives on site.
- P5. Solo users are exempt from P3/P4: a Solo is both the main office and the technician, so a Solo sees full customer
  details on all their own jobs (the Solo business's own records). Other privacy safeguards (phone storage, lost-phone plan,
  breach log) still apply.
- P6. Drafts (unsent typing) on a phone are deleted when the job is done (owner decision D8).
- P7. How a technician gets the info they need (owner approved the plan, Dec 2026):
  before assigned: initials, street + city (no house number), job type, time, appliance type;
  assigned and active (On the way / Arrived / Working): full address + map, access notes (active only), appliance history
  (no customer names), customer still as initials, "Call customer" button (option A: only while the job is active;
  the number shows in the phone's call screen/log — a web app cannot hide it), "Ask office" button (requests recorded);
  job done: address, access notes and phone disappear; tech keeps own job record with initials; drafts deleted.
- P8. Solo: sees full customer details AND the customer phone number on all their own jobs at all times (no dispatcher —
  the Solo calls customers himself, e.g. "I can come earlier, are you available?").
- P9. Technician's proof of own work (owner requirement, Dec 2026): a technician must be able to prove what they did
  (leak tests, readings, photos of work done, tags left on the appliance incl. "last technician" service tags, red tags,
  statements, times). Records are kept by the office with time stamps and visible history (no silent edits/deletes).
  The technician can always open their own finished jobs (incl. photos) in the app. A personal copy outside the app
  (weekly / every 2 weeks / monthly file or link) — content to be decided (customer data limits, P2/P3); lawyer to confirm
  employee copies and what happens when the technician leaves the company.
- P10. Content of the technician's personal proof copy (owner accepted option A): job number, customer initials,
  street + city (no house number), appliance model + serial number, and everything the technician did (readings, leak test,
  photos of work and of tags left, red tag steps, statements, times). Each record carries a record number and a digital
  fingerprint (hash) so it can be checked against the company record. Sent automatically weekly / every 2 weeks / monthly
  (technician or company picks) as a file or link. Lawyer to confirm.
