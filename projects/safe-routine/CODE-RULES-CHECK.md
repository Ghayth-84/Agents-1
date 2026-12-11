# SafeRoutine — Code Rules Check (official text)

> **This is a research aid, not legal advice; the owner (a licensed person) must approve each rule.**
> This file does not change any rule status in `CODE-RULES.md`. Every rule there stays "Not checked" until the owner approves it.

Checked: 2026-12-04, by Claude. **Second check.** The first check (same day) used only web-search snippets. This time the official text was **read in full**.

## What was read this time

| Code | Where | Version read |
|---|---|---|
| [212] O. Reg. 212/01 Gaseous Fuels | https://www.ontario.ca/laws/regulation/010212 | Current consolidation (from 2015-05-15; e-Laws current to 2026-11-27). Last amendment O. Reg. 117/15. **Whole regulation read.** |
| [215] O. Reg. 215/01 Fuel Industry Certificates | https://www.ontario.ca/laws/regulation/010215 | Current consolidation (from 2022-01-01; current to 2026-11-27). Last amendment O. Reg. 887/21. Read: s. 1–7, 17–22, 31, 52.2–55. |
| [ACT] Technical Standards and Safety Act, 2000 | https://www.ontario.ca/laws/statute/00t16 | Current consolidation (from 2022-07-01; current to 2026-11-27). Read: s. 14, 17–22, 29–31, 41. |
| [CAD] TSSA Gaseous Fuels Code Adoption Document Amendment **FS-279-26** (published 2026-04-02, **in force 2026-06-01**) | https://www.tssa.org/sites/default/files/2026-04/Gaseous-Fuels-CAD-Amendment-Fuels-CAD-FS-279-26.pdf | Read: background, items 1.1–1.41 (B149.1 amendments), Annex Q, Annex R start. |
| [G3F] TSSA G3 Practical Skills Sign-Off form (June 2013) | https://www.tssa.org/sites/default/files/2023-10/FS-Practical-Skills-Sign-Off-Instrument-Form.pdf | Whole form. |
| [AUD] TSSA Advisory FS-248-20 (Heating Contractor Audit Program) | https://www.tssa.org/sites/default/files/2023-10/FS-Contractor-Audit-Program-Guildeline-April-8-2020.pdf | Whole advisory. |
| [VAL] TSSA Advisory FS-263-23-R1 (contractor validation programs) | https://www.tssa.org/sites/default/files/2026-09/Advisory---QA-Programs-Associated-with-Contractor-Audit-Program.pdf.pdf | Whole advisory. |
| [POL] TSSA Gas Technician / Oil Burner Technician Policies and Procedures (updated March 2025) | https://www.tssa.org/sites/default/files/2023-12/Gas--Oil-Policy---Sept%202023---Final-for-Publication.pdf | Sections 2, 3, 6, 15. |
| [REG] TSSA page "Contractor Registration and Certification" | https://www.tssa.org/contractor-registration-and-certification | Whole page. |
| [FIRE] Ontario Fire Code, O. Reg. 213/07 | https://www.ontario.ca/laws/regulation/070213 | Current to 2026-11-27 (last amendment O. Reg. 382/26). Read: Div. B Section 2.16 (CO alarms). |
| [OBC] Building Code status | https://www.ontario.ca/laws/regulation/120332 and https://www.ontario.ca/laws/regulation/240163 | Only the header: **O. Reg. 332/12 was revoked on 2025-01-01**; the Building Code is now **O. Reg. 163/24**. |

How it was read: the e-Laws pages need JavaScript, so a plain download returned an empty page. The pages were opened in a headless Chrome browser (normal page load, no login) and the page text was saved. TSSA PDFs were downloaded and turned into text.

## Still NOT readable / not read (be honest)

- **CSA B149.1-25 and B149.2** — paid standards. Every item that depends on them stays **"Needs CSA B149 / G2 book"**. Nothing was guessed.
- **Ontario Building Code O. Reg. 163/24** — the e-Laws page only says it adopts the National Building Code 2020 with Ontario changes. The Ontario CO-alarm clause in that code was **not read**.
- **www.canlii.org** — still blocked (DNS "not found") from the fetch tool. Not needed: e-Laws (the official source) was read instead.
- **TSSA public pages about "red tags" / unsafe conditions** — the TSSA site search and document search show results only with JavaScript and returned nothing, even in the headless browser. **No TSSA red-tag page was found.** All red-tag findings below come from the regulation itself (which is the stronger source).
- The old TSSA "Heating Contractor Audit Program booklet 2022" link from the first check now gives **404 (not found)**. It is no longer used.
- TSSA Advisory FS-122-08 (used in the first check) was **not re-read**. It is no longer needed (s. 14 of 212/01 was read directly).
- "Red tag" is **not a word in the law**. The law says "unacceptable condition", "immediate hazard" and "notice affixed to the appliance". This file uses "tag" to mean that notice.

---

## Summary table (what changed since the first check)

Legend: **Supported** = the law says this. **Partly** = right idea, but wording or details must change. **Contradicted** = the law says something different. **Not in law** = the law is silent; it is an app/company choice. **Needs CSA** = cannot check without CSA B149 / G2 book.

| Rule | Short rule | Verdict now | Exact reference | Change since first check |
|---|---|---|---|---|
| R1 | Immediate hazard: shut off gas | **Supported** | 212 s. 13(3)(a) | Sub-section confirmed (first check had it uncertain) |
| R2 | Inform the customer | **Partly** — must be a **written** notice to the **user** | 212 s. 13(3)(c); s. 14(3)(b) | Confirmed; now also covers non-immediate case |
| R3 | Tell utility verbally, right away | **Supported** ("promptly" for immediate hazard; "immediately" for non-immediate) | 212 s. 13(3)(b); s. 14(3)(a) | New: non-immediate case uses "immediately" |
| R4 | Written notice to utility within 14 days | **Supported** (both kinds of hazard) | 212 s. 13(3)(d); s. 14(3)(c) | New: also applies to non-immediate hazards |
| R5 | Tag put on by G3 or higher | **Partly** — duty is on **any** certificate or ROT holder who finds it | 212 s. 13(3), s. 14(3) | Confirmed |
| R6 | Only G2/G1 or TSSA inspector may remove, after correction | **Partly** — law: only a person holding "a certificate for that purpose"; "G2/G1 only" and "inspector" are not in 212/01 | 212 s. 13(6), s. 14(5); s. 6(1); 215 s. 20–22, 31 | Section confirmed; inspector part now checked (see R16) |
| R7 | Remover need not be same tech/company | **Not in law** (law is silent → allowed) | 212 s. 13(6), s. 14(5) | Same |
| R8 | G3 cannot remove a tag | **Not in law** — company policy, stricter than law (law is unclear for G3) | 215 s. 22(1) para 2, s. 22(4) | Confirmed with full text |
| R9 | G2 ≤ 400,000 Btuh; above → G1 | **Supported** (≤, "or less"); app already uses `> 400000 → G1` | 215 s. 21(1), s. 20(1); also s. 21(2) para 2 | Section number now confirmed; new note on G2 under direct G1 supervision |
| R10 | On removal: record name, address, certificate no.; send to distributor | **Supported** — plus **how**: prepaid registered mail or delivery | 212 s. 13(6), s. 14(5) | Confirmed |
| R11 | Homeowner/landlord/GC/helper may not remove tag or turn gas on | **Partly** — two exceptions exist in the law | 212 s. 6(1), 6(3), 13(4), 13(6), 14(4), 14(5); 215 s. 55(1) para 3 | New: exceptions found |
| R12 | Job can't close until R1–R3 recorded | **Not in law** (app design) | — | Same |
| R13 | Tag can't be removed until R1–R3 recorded | **Not in law** — removal conditions in law are only: right certificate + endorse + send | 212 s. 13(6) | Confirmed with full text |
| R14 | Rating unknown → G2 or G1 may remove | **Partly** — only G1 is surely in scope when rating is unknown | 215 s. 20(1), 21(1) | Same verdict, clearer reason |
| R15 | Non-immediate: utility told + written notice in 14 days | **Contradicted / incomplete** — missing written notice to user and affixed notice; the 90-day limit is the **distributor's** notice, not the tech's | 212 s. 14(3)(a)–(d); s. 14(1)–(2) | **Corrected.** First check wrongly said the tech gives a ≤ 90-day notice |
| R16 | "Removed by TSSA inspector" option | **Not in 212/01.** The Act has inspector **seals and orders**, which are a different thing | ACT s. 18(4), 20(2)–(4), 21(1)–(3), 29 | **New:** Act now read |
| R17 | Who may change BTU rating with open tag | **Not in law** (app design) | — | Same |
| R18 | Rating unreadable → treat as unknown | **Not in law** (app design; see R14) | — | Same |
| R19 | Save tag even if job reassigned/closed | **Not in law** (app design) | — | Same |
| R20 | Physical tag / no physical tag (reason) / no tag needed | **Partly** — law requires a notice **affixed** for every unacceptable condition; **no exception** in law | 212 s. 13(3)(e), s. 14(3)(d) | Confirmed: no exception exists |
| R21 | Record shut-off: appliance / meter / utility | **Partly**; where to shut off = Needs CSA | 212 s. 13(3)(a), 13(2)(a), 14(2), 8(b) | Confirmed |
| R22 | Restoring gas is a separate step | **Partly**; checks before restoring = Needs CSA | 212 s. 6(1), 13(5) | 13(5) confirmed: owner/user's duty, immediate hazard only |
| R23 | Customer told verbally; written copy optional | **Contradicted** — written notice to the user is **required** | 212 s. 13(3)(c), s. 14(3)(b) | Confirmed. Open point answered: **yes, required** |
| R24 | Incomplete tag never blocks saving/closing | **Not in law** (app design) | — | Same |
| R25 | Open tag: warn only, new jobs allowed | **Not in law** (app design); user must not use the appliance | 212 s. 13(4), s. 14(4) | Confirmed |
| R26 | Records never deleted, history kept | **No retention period found** in 212/01, 215/01 or the Act; the Act forbids destroying records relevant to an inspection | ACT s. 18, 19(3), 20(1.1), 30(1); 212 s. 18(2) (distributors only) | **New:** Act read; still no period |
| R27 | Solo only G2/G1 with contractor registration; G3 can't be Solo | **Partly** — self-employed doing paid gas work = "contractor" → must register with TSSA; G3 can't work alone; but **DA** can also be Solo in DA scope | 212 s. 1(1) "contractor", 21(1)–(10), 22; 215 s. 22, 31 | **New:** definition read; s. 22 exemption is only for retail BBQ-type assembly |
| R28 | G3 above scope only under supervision, direct or indirect (remote) | **Partly — wording wrong**: law uses **direct** and **general**; general = only 4 listed tasks + signed skills form; supervisor can be **G1, G2 or DA** | 215 s. 1(1), 22(1), 22(2), 22(4), 53 | Confirmed with full text; new: s. 22(2) and s. 53 |
| L1 | Pass / Fail / Inconclusive | **Needs CSA** | — | Same |
| L2 | Fail/Inconclusive needs re-test or tag | **Needs CSA** | — | Same |
| L3 | Leak test may be skipped with reason | **Needs CSA**; CAD adds a required test tag | CAD item 1.19 (B149.1 cl. 6.22.7, 6.22.8) | New: tag contents confirmed |
| A1 | G2+ may approve own job; G3 may not | **Not in law** (business rule); TSSA expects contractors to check each tech's work | 215 s. 53; VAL; AUD item 4 | New: TSSA validation advisory found |
| A2 | Levels None / G3 / G2 / G1 | **Partly** — 215/01 has 36 certificate types; at least **DA** matters | 215 s. 3(1) | Confirmed |
| G1 | List of readings | **Needs CSA** + manufacturer | — | Same |
| G2 | Flue CO ≥ 400 ppm warns only | **Partly contradicted** — for residential natural-draft boilers with a draft control device (< 300,000 Btu/h), CO **above 100 ppm** = immediate hazard if it can't be fixed. Other appliances: Needs CSA | CAD item 1.20, new B149.1 cl. 7.1.13 | **Confirmed** (first check was a snippet) |
| G3 | No pressure limits checked | **Needs CSA** + rating plate | — | Same |
| G4 | Required checks incl. CO alarm present | **Partly** — Fire Code CO-alarm rules read; tech's own duty to check exists only in the CAD boiler check; rest Needs CSA | FIRE Div. B s. 2.16; CAD cl. 7.1.12, 7.1.13 (d), Annex Q | **New:** Fire Code read; Building Code number is out of date |
| G5 | "Left safe" required to close | **Not in law** (app design; safe choice) | — | Same |

---

## Details per rule

Each rule: **verdict**, **exact reference**, **what the law says (our own words)**, **suggested app change**.

### Red tag (unsafe condition)

Background (212 s. 13(1)): an "unacceptable condition" means, in short: used for a purpose it was not approved for; altered or worn so safe operation is likely impaired; or piping, venting, combustion air or clearance likely to impair safe operation, or not meeting the regulation. Section 13 is for an **immediate hazard**; section 14 is for **no immediate hazard**. Who decides if it is "immediate": the certificate holder who finds it (the law gives no list; CAD cl. 8.17.3.4 confirms the holder decides for B-vents).

**R1 — Immediate hazard: shut off the gas.**
Verdict: **Supported.** Ref: 212 s. 13(3)(a). URL: [212].
Law: a certificate or ROT holder who finds an immediate hazard must shut off the gas supply to the appliance or work **immediately**.
App: no change. *How* and *where* to shut off → **Needs CSA B149 / G2 book**.

**R2 — Inform the customer.**
Verdict: **Partly supported.** Ref: 212 s. 13(3)(c) (immediate); s. 14(3)(b) (non-immediate). URL: [212].
Law: immediate hazard → **promptly** give a **written** notice to the **user** that (i) describes the hazard and (ii) says not to use the appliance until fixed. Non-immediate → **immediately** give written notice to the user that describes the condition and says the distributor has been told.
App change: rename to "Written notice given to the user" and make it required (see R23). Use the word "user" (the person using the gas), not only "customer".

**R3 — Tell the utility verbally, right away.**
Verdict: **Supported.** Ref: 212 s. 13(3)(b); s. 14(3)(a). URL: [212].
Law: immediate hazard → **promptly** tell the distributor orally that the gas was shut off. Non-immediate → **immediately** tell the distributor orally about the condition.
App change: none needed. Optional: show the law word ("promptly" / "immediately") in the help text.

**R4 — Written notice to the utility within 14 days.**
Verdict: **Supported.** Ref: 212 s. 13(3)(d); s. 14(3)(c). URL: [212].
Law: within **14 days of finding** the condition, written notice to the distributor. For immediate hazard it must also say the gas was shut off.
App change: count the 14 days from the **date found** (not the date the job closed).

**R5 — A tag can be put on by a licensed gas tech, G3 or higher.**
Verdict: **Partly supported.** Ref: 212 s. 13(3), s. 14(3); 215 s. 3(1). URL: [212], [215].
Law: the duty is on **any holder of a certificate or ROT** (record of training) who finds the condition. No minimum level. A G3 is a certificate holder, so a G3 **must** do it.
App change: allow any gas certificate holder who is a user of the app (G3, G2, G1, and DA if added — see A2) to create the tag. Do not block a G3.

**R6 — Tag can only be removed by G2/G1 or a TSSA inspector, after the defect is corrected.**
Verdict: **Partly supported.** Ref: 212 s. 13(6), s. 14(5); s. 6(1); 215 s. 20(1), 21(1), 22, 31(1). URL: [212], [215].
Law: no one may remove the notice unless they hold "a certificate **for that purpose**". The law does **not** name G2/G1, and does **not** mention a TSSA inspector here. "For that purpose" is not defined; read with 212 s. 6(1) (you need a certificate for the work you do) and the scope sections of 215/01, it most likely means a certificate whose scope covers that appliance: G1 any input; G2 ≤ 400,000 Btuh; DA only unvented residential appliances and vented refrigerators ≤ 100,000 Btuh. Note: s. 13(6) itself does **not** say "after correction"; but s. 13(4) / 14(4) forbid use until it is corrected, so removing before correction makes no sense.
App change: word the rule as "Removed by a certificate holder whose scope covers this appliance (G1 any size, G2 ≤ 400,000 Btuh)". Keep "after correction" as an app rule. Inspector part → see R16. For G3 → see R8.

**R7 — Remover need not be the same tech/company.**
Verdict: **Not in law → allowed.** Ref: 212 s. 13(6), s. 14(5). URL: [212].
Law: the only conditions are the right certificate, plus endorse and send (R10). Nothing about the same person or company.
App change: none.

**R8 — A G3 cannot remove a tag; a G2/G1 must verify the repair.**
Verdict: **Not in law — company policy (stricter than law).** Ref: 215 s. 22(1) para 2, 22(2), 22(4). URL: [215], [G3F].
Law: a G3 always works under supervision. Under **general** supervision, after signed skills, a G3 may "reactivate a previously installed or converted appliance" (para 2). Under **direct** supervision, a G3 may do anything in the supervisor's scope. The law does **not** say whether a supervised G3 "holds a certificate for that purpose" of removing a s. 13/14 notice. This is **unclear** — ask TSSA in writing.
App change: keep "G3 cannot remove" if the owner wants, but label it in the app as **"company rule (stricter than the regulation)"**. If the owner wants to allow it: only under **direct** supervision, with the supervisor named.

**R9 — G2 covers up to 400,000 BTU/hr; above that a G1 is needed.**
Verdict: **Supported.** Ref: 215 s. 21(1) (G2: input of "400,000 Btuh or less"); s. 20(1) (G1: any input). URL: [215].
Also: 215 s. 21(2) para 2 — a G2 under **direct supervision of a G1** may do all G1-scope work. And 215 s. 6 para 2 — G1 applicants need G2 hours on > 400,000 Btuh systems under direct G1 supervision.
App check: `index.html` line ~4017 uses `btu > 400000 ? "G1" : "G2"`, so exactly 400,000 → G2. **This matches the law.**
App change: optional — allow a G2 on a > 400,000 job only when a G1 is recorded as **direct** supervisor.

**R10 — On removal: record remover's name, address, certificate number; send the notice to the distributor.**
Verdict: **Supported.** Ref: 212 s. 13(6), s. 14(5). URL: [212].
Law: the person removing the notice must write their **certificate number, name and address** on the notice, and send it to the distributor by **prepaid registered mail** or **deliver** it.
App change: add a field "How the removed notice was sent to the distributor: registered mail (tracking no.) / delivered (date, to whom)".

**R11 — Homeowners, landlords, general contractors and helpers may not remove a tag or turn the gas back on.**
Verdict: **Partly supported.** Ref: 212 s. 6(1), 6(3), 13(4), 13(6), 14(4), 14(5); 215 s. 55(1) para 3. URL: [212], [215].
Law: no one without the right certificate may remove the notice (13(6), 14(5)) or activate gas equipment (6(1)). The owner/user must not use a tagged appliance until it is fixed (13(4); 14(4) after the deadline). **Two exceptions:** (1) 212 s. 6(3) — a person **without** the certificate may do the work **in the presence of** a certificate holder (so a helper may assist). (2) 215 s. 55(1) para 3 — an owner living in their own **detached** house may relight their own appliance by the maker's lighting instructions. That exception does **not** cancel the ban on using a tagged appliance (13(4)) or on removing the notice (13(6)).
App change: keep the rule, but change "helpers" to "helpers, unless working in the presence of a certificate holder whose scope covers the work".

**R12 / R13 — Job can't close / tag can't be removed until R1–R3 are recorded.**
Verdict: **Not in law (app design).** Ref: 212 s. 13(6). URL: [212].
Law: removal needs only the right certificate + endorse + send. Nothing ties removal to the app's records. Owner asked to re-check R13: **checked — no such rule in the law.** Keeping it is a safe record-keeping choice.
App change: none required; label as "app rule".

**R14 — If the input rating is not recorded, G2 or G1 may remove the tag; G3 cannot.**
Verdict: **Partly supported.** Ref: 215 s. 20(1), 21(1). URL: [215].
Law: scope depends on the input. If the input is unknown, only a **G1** is surely in scope. A G2 is only in scope if the input is ≤ 400,000 Btuh.
App change (owner decides): either (a) unknown → **G1 only**, or (b) G2 allowed only after the G2 records the confirmed rating (≤ 400,000). Current rule (G2 or G1 with a warning) is **less safe** than the law's reading.

**R15 — A tag that is NOT an immediate hazard needs only: utility told + written notice within 14 days.**
Verdict: **Contradicted / incomplete. First check corrected.** Ref: 212 s. 14(3)(a)–(d); s. 14(1), (2), (4). URL: [212]; also [AUD] item 6; [CAD] cl. 8.17.3.
Law (certificate holder, s. 14(3)): (a) **immediately** tell the distributor orally; (b) **immediately** give the **user** a written notice describing the condition and saying the distributor was told; (c) written notice to the distributor **within 14 days** of finding it; (d) **affix** a notice to the appliance.
The **90-day** limit is in s. 14(1)(a): it is the **distributor's** written notice to the user, which sets a correction deadline of **not more than 90 days**. If not fixed in time, the distributor shuts off the gas (14(2)), and the user may not use it after the deadline (14(4)). The first check wrongly said the technician sets the ≤ 90-day deadline. TSSA's audit advisory [AUD item 6] still expects contractors' records to show non-immediate hazards are fixed within 90 days.
Special case: CAD cl. 8.17.3 lets an outdoor B-vent (not certified for outdoor use) stay beyond 90 days if strict conditions are met (notices, annual inspections, tags).
App change: for "not immediate" require 4 steps: oral notice to distributor (immediately), written notice to user (immediately), written notice to distributor (≤ 14 days), notice affixed. Optional field: "Distributor's correction deadline (≤ 90 days) if known".

**R16 — "Removed by a TSSA inspector" option.**
Verdict: **Not in 212/01. Keep "Not decided".** Ref: ACT s. 18(4), 20(2)–(4), 21(1)–(3), 29. URL: [ACT].
Law: a TSSA inspector may **seal** a thing (mark, tag or label it) when there is a threat to public safety, and may issue a written **order**. No one may use a sealed thing, or remove the seal without the inspector's consent. The inspector may revoke the order or consent to removing the seal. A director decides use and removal of seals. This is a **different** thing from the s. 13/14 notice a technician affixes. 212/01 does not give the inspector a special role in removing the technician's notice.
App change (owner decides): replace "removed by TSSA inspector" with a separate record "TSSA seal / order on this appliance" (inspector name, order number, date, consent to remove). The technician's notice is still removed under R6/R10.

**R17, R18, R19, R24 — app design rules.** Verdict: **Not in law.** They are about how the app works. For R18, the safe reading in R14 applies.

**R20 — Physical tag attached / no physical tag (reason) / no tag needed.**
Verdict: **Partly supported.** Ref: 212 s. 13(3)(e), s. 14(3)(d). URL: [212].
Law: for **every** unacceptable condition (immediate or not), the holder must **affix** a notice with the same information as the user notice. The law has **no exception** for "could not attach".
App change: "No tag needed" only when no unacceptable condition was found. "Unsafe but no physical tag" should show a clear warning: "The regulation requires a notice affixed to the appliance — record why and when it will be affixed."

**R21 — Gas shut-off recorded (appliance valve / meter by tech / by distributor).**
Verdict: **Partly supported.** Ref: 212 s. 13(3)(a), 13(2)(a), 14(2), 8(b). URL: [212].
Law: the holder shuts off the supply "to the appliance or work". The distributor may shut off (13(2)(a), 14(2)) and has access to its meters (8(b)). **Which valve** to use → **Needs CSA B149 / G2 book**.
App change: none from the law.

**R22 — Restoring gas is a separate recorded step.**
Verdict: **Partly supported.** Ref: 212 s. 6(1), 13(5). URL: [212].
Law: activating gas equipment needs a certificate (6(1)). After an **immediate-hazard** condition is fixed, the **owner or user** must tell the distributor within **14 days** of the correction (13(5)). There is no such sentence in s. 14. Checks before restoring gas → **Needs CSA B149 / G2 book**.
App change: add "User told they must notify the distributor of the correction within 14 days" (immediate hazard only).

**R23 — Homeowner/customer told verbally, and whether a written copy was left.**
Verdict: **Contradicted.** Ref: 212 s. 13(3)(c), s. 14(3)(b). URL: [212].
Open point answered: **Yes, a written notice to the user is required** for both kinds of hazard. Verbal only is not enough.
App change: make "Written notice given to user" **required** (with date/time and how given). Keep "also told verbally" as optional.

**R25 — Open tag: warn only, new jobs still allowed.**
Verdict: **Not in law (app design).** Ref: 212 s. 13(4), s. 14(4).
Law: the owner/user must not use (or let others use) the appliance until fixed (immediate) or after the deadline (non-immediate).
App change: the warning should say "the user must not use this appliance" (immediate hazard).

**R26 — Records never deleted; history kept.**
Verdict: **No retention period found.** Ref: ACT s. 18(1), 19(3), 20(1.1), 30(1); 212 s. 18(2); [AUD], [VAL], [G3F]. URLs: [ACT], [212], TSSA PDFs above.
Law: 212/01, 215/01 and the Act have **no general period** for keeping gas-work or tag records. The Act lets an inspector examine and copy records (18, 19) and says **no one may conceal, alter or destroy** a record relevant to an inspection (20(1.1)). A director **may** set what records must be kept (30(1)) — no such order was found. 212 s. 18(2) is only for **distributors** (keep inspection report until the next one). TSSA advisories expect contractors to show **records** of non-compliances (unacceptable conditions), technician certificates, field checks of each technician's work, and training [AUD items 2, 4, 6, 7; VAL]. The G3 skills form must be kept by the G3 and the supervisor and shown to inspectors [G3F].
App change: none — "never truly delete, keep history" fits the law well. Owner: ask TSSA if a minimum period exists; other laws (tax, privacy) are outside this check.

**R27 — Solo role: only G2/G1 with contractor registration (province + number). G3 cannot be Solo.**
Verdict: **Partly supported.** Ref: 212 s. 1(1) ("contractor"), 21(1)–(10), 22; 215 s. 22, 31; ACT s. 41. URLs: [212], [215], [REG], [G3F].
Law: a "contractor" is a person who carries on, in whole or in part, the business of installing, removing, repairing, altering or servicing appliances. **No person may act as a contractor unless registered** (21(1)). So a **self-employed** tech doing paid work for customers is a contractor and **must register** with TSSA. The only exemption (s. 22) is for retailers who assemble portable outdoor appliances (215 s. 55(5)) — not relevant. Registration: 1 year (21(3)), not transferable (21(8)); show it at the business; field vehicles marked with contractor **name and registration number** (21(7)). TSSA: each fuel field needs its own registration; if you sub-contract, both contractors must be registered [REG].
G3: always under supervision (215 s. 22; [G3F]: "A G.3 can only conduct work under supervision") → cannot be Solo. **Supported.**
Not exact: the law does not limit Solo to G2/G1. A **DA** holder could work alone within DA scope (215 s. 31). The registration is **TSSA (Ontario)** only — "province" is not needed.
App changes: (1) Replace "province + registration number" with "TSSA contractor registration number" + expiry date (renews yearly). (2) Optional: allow DA as Solo, limited to DA scope. (3) Number format: **not found** in any source read — keep it free text.

**R28 — G3 above G3 scope only under supervision: direct (on site) or indirect (remote).**
Verdict: **Partly supported — wording and limits must change.** Ref: 215 s. 1(1), 22(1), 22(2), 22(4), 53. URLs: [215], [G3F], [POL].
Law (answers to the open points):
- **Two terms:** "direct supervision" = supervisor is **on site, close by**, available to help and supervise. "General supervision" = supervisor **may or may not be on site** but is **readily available** to help (s. 1(1)). The law uses **"general"**, not "indirect". Phone/video/photos can fit **general** only; it is **never** "direct".
- **What a G3 may do under general supervision (s. 22(1)) — only these 4:** (1) install, test, activate or purge gas piping/tubing **under 2½ inches**, from the meter / propane service valve up to the appliance control valve, including filling in the pressure-test tag; (2) **reactivate** a previously installed or converted appliance; (3) clean and lubricate an appliance; (4) clean, remove or replace a vent connector, venting or draft control device. And only on appliances inside the **supervisor's** scope.
- **Never under general supervision (s. 22(2)):** first activation of a **new** or **newly converted** appliance.
- **Under direct supervision (s. 22(4)):** anything inside the supervisor's scope.
- **Sign-off:** before general supervision, the G3 must show the skills and have them **documented and signed** by the supervising certificate holder **on the TSSA form** (s. 22(1)). The form [G3F] has one sign-off per task (supervisor name, certificate number, signature, date) and must be kept by the G3 and supervisor and shown to TSSA if asked.
- **Who may supervise:** **G1, G2 or DA** (s. 22(1), 22(4)). A DA's scope is small (215 s. 31: unvented residential appliances and vented refrigerators ≤ 100,000 Btuh), so a DA can only supervise work in that scope.
- **Responsibility:** a supervisor giving **direct** supervision is **responsible** for the supervised person's work (s. 53).
App changes: rename "indirect (remote)" → **"general"**; "direct" must mean **on site**. For "general": allow only the 4 task types, block "first activation of new/converted appliance", and require a recorded sign-off for that task type (who signed, cert no., date). Add **DA** as an allowed supervisor, limited to DA scope. Supervisor's scope must cover the appliance (e.g. a G2 cannot supervise > 400,000 Btuh work).

### Leak test

**L1, L2 — Pass/Fail/Inconclusive; re-test or tag.** Verdict: **Needs CSA B149 / G2 book.** Not in 212/01 or the CAD.

**L3 — Leak test may be skipped with a written reason.**
Verdict: **Needs CSA B149 / G2 book** (whether the test is required is in B149.1 cl. 6.22, which is paid).
What was read: CAD FS-279-26 item 1.19 adds B149.1 cl. 6.22.7: whoever does the **pressure test (6.22.2)** or **leak test (6.22.4)** must right away attach a **tag** with: address; contractor name and registration number (may be "N/A" if no registration was needed, e.g. a hospital's own staff); date; test pressure; duration; total pipe length; pipe size; technician name; certificate number and class; and "DO NOT REMOVE". Cl. 6.22.8: a sticker may replace the tag. [CAD]. Also 215 s. 22(1) para 1: a G3 under general supervision may complete the pressure-test tag.
App change: add the test-tag fields above to the leak/pressure test record. Do not allow "skip" on installation jobs until the owner checks B149.1 cl. 6.22.

### Approval and licences

**A1 — A G2 or higher may approve their own job; a G3 may not.**
Verdict: **Not in law (business rule).** Ref: 215 s. 53; [VAL]; [AUD] item 4.
Related law/guidance: a direct supervisor is responsible for the G3's work (s. 53). TSSA expects each contractor to run a **validation program**: each technician's work checked at **at least one site per year** by a person with a certificate suitable for that installation, with a written record (date, address, checker and tech names, certificate types and numbers, work done, equipment, results) [VAL].
App change: none required. Idea for the owner: a "field verification" record type would help with TSSA audits.

**A2 — Licence levels: None / G3 / G2 / G1.**
Verdict: **Partly supported.** Ref: 215 s. 3(1). URL: [215].
Law: 215/01 lists **36** certificate types. Gas ones that may matter to this app: G.1, G.2, G.3, **DA**, GP (gas piping fitter), LP, IMT, GUT-1/GUT-2 (utility staff only). ROT holders also have the s. 13/14 duties (212).
App change: add **DA** (needed for R27/R28). Add others only if those trades use the app.

### Readings and checks (HVAC / gas)

**G1 — Readings list.** Verdict: **Needs CSA B149 / G2 book** + manufacturer. (CAD cl. 7.1.13(b) does require a flue CO reading for the boiler case in G2.)

**G2 — Flue CO ≥ 400 ppm air-free: warning only.**
Verdict: **Partly contradicted** (for one appliance type). Ref: CAD FS-279-26 item 1.20 (adds B149.1 cl. 7.1.13; its sub-clause is printed as "7.1.12.1" in the PDF) and Annex Q. URL: [CAD]. In force **2026-06-01**.
What it says: from **Oct 15 to Apr 30**, when a G1, G2, G3 or GUT technician enters a **1- or 2-family home** for service, maintenance or emergency work and finds a **natural-draft boiler with a draft control device, under 300,000 Btu/h**, without a valid boiler inspection tag, they must: give the owner/user the Annex Q information sheet; take a **flue CO reading upstream of the draft control device** at steady state; if CO is **above 100 ppm**, it is an **immediate hazard** — try to fix it (clean flue passages, burner, etc.); if it can't be brought **below 100 ppm**, **shut off** the fuel and do the s. 13 notices and tag; look for spillage and do a depressurization test if signs are seen; make sure a **CO alarm** (CSA 6.19-17) is in or next to each sleeping area; if all OK, put a **boiler inspection tag** on the boiler (expires next May 1). This check is required even if the customer did not ask for boiler work (Annex Q).
Other appliances: **no CO action level found** in the CAD. → **Needs CSA B149 / G2 book** + manufacturer.
Note: the "25 ppm" in the CAD is for CO **monitoring around flame effects** (stage effects) — not flue gas.
App change: for that boiler type, CO > 100 ppm should **start the immediate-hazard red-tag flow** (not just warn). Consider a "residential natural-draft boiler" appliance type with the seasonal check and boiler-tag fields. The general 400 ppm warning needs the owner's check in B149.1 / G2 book.

**G3 — No pressure limits checked.** Verdict: **Needs CSA B149 / G2 book** + rating plate.

**G4 — Required checks: limits, venting, combustion air, clearances, CO alarm present, left safe.**
Verdict: **Partly supported** (CO alarm). Ref: FIRE Div. B s. 2.16; CAD cl. 7.1.12, 7.1.13(d), Annex Q. URLs: [FIRE], [CAD].
CO alarm law found:
- **Fire Code s. 2.16** applies to buildings with a residential or care occupancy that have a fuel-burning appliance, fireplace or storage garage (or are served by a forced-air fuel-burning appliance outside the building). If the appliance/flue/fireplace is in the suite: CO alarm **next to each sleeping area** and **on each storey without a sleeping area** (2.16.2.1(1)). If the appliance is outside the suite: also in the **service room**, and in suites sharing a wall/floor with it (2.16.2.1(2)). Alarm must meet CSA 6.19 or UL 2034 (2.16.2.1(6)). Battery, plug-in or hard-wired are all allowed (2.16.2.1(5)). The duty is on the **owner** (for rentals, the **landlord**) (2.16.1.2) — **not** on the gas technician. Exception: buildings whose CO alarms were installed under the Building Code as it read on or after 2025-01-01 (2.16.1.1(2)).
- **CAD**: new/replacement residential boilers < 300,000 Btu/h of certain types need a CSA 6.19-17 CO alarm in/next to each sleeping area (cl. 7.1.12); the seasonal boiler check (cl. 7.1.13(d)) requires it; Annex Q says the tech must issue a **written notice** if alarms are missing, and fuel will be shut off if not installed in time.
- **Building Code**: `CODE-RULES.md` lists **O. Reg. 332/12** — that regulation was **revoked on 2025-01-01**. The current Building Code is **O. Reg. 163/24**. Its CO-alarm clause was **not read**.
Other checks (limits, venting, combustion air, clearances) → **Needs CSA B149 / G2 book**.
App change: keep "CO alarm present" as a check; add "written notice given if missing" (required for the CAD boiler case). Owner should update the Sources table in `CODE-RULES.md` from O. Reg. 332/12 to O. Reg. 163/24 (not edited here, as instructed).

**G5 — "Left safe" must be ticked to close a job.** Verdict: **Not in law (app design; safe choice).**

---

## Other useful findings (not in the current rule list)

These were found while reading. They are **not** app rules yet — the owner decides.

1. **Incident reporting — 212 s. 12(1):** if CO poisoning, asphyxiation, explosion or fire seems to have happened because of gas, a certificate holder, ROT holder, contractor or distributor must notify a TSSA inspector **forthwith** (phone, fax or electronic). Contractors must have a procedure for this. Do not disturb the scene except for safety (s. 12(2)–(3)). [AUD item 5] gives the TSSA phone number 1-877-682-8772.
2. **First gas supply — 212 s. 7(1):** when premises get gas for the first time, no appliance may be used until the distributor has examined it. ([VAL] expects the user to be told this.)
3. **Employer duty — 212 s. 11; ACT s. 41:** employers/contractors must instruct employees to follow the law and take every reasonable precaution that they do.
4. **Certificate expiry — 215 s. 4(1):** no work under an expired certificate. The app could store certificate expiry dates. ([POL] s. 3: gas certificates expire on the 2nd birthday after issue.)
5. **Code edition:** CAD FS-279-26 adopts **CSA B149.1-25** (2025 edition) with Ontario changes, in force **2026-06-01**, replacing FS-225-21. This answers the "which edition" question in the Sources table of `CODE-RULES.md` (owner to confirm).
6. **Chimney liner — CAD cl. 8.12.2:** when replacing/removing an appliance and a liner is needed, it must be done within **5 days** (residential) / **30 days** (commercial), or treated as a s. 14 unacceptable condition.

---

## Top corrections to discuss with the owner

1. **R23 / R2:** written notice to the **user** is **required** for every unacceptable condition (s. 13(3)(c), 14(3)(b)).
2. **R15 (corrected from first check):** non-immediate hazard = oral notice to distributor (immediately) + written notice to user (immediately) + written notice to distributor (≤ 14 days) + notice affixed (s. 14(3)). The ≤ 90-day deadline is the **distributor's**.
3. **R20:** the law has **no exception** to affixing the notice.
4. **R28:** use **direct / general**; general = only 4 task types + signed TSSA form; no first activation of new appliances; add **DA** as supervisor.
5. **G2:** residential natural-draft boiler (< 300,000 Btu/h) with CO > 100 ppm that can't be fixed = **immediate hazard** (CAD 7.1.13). 400 ppm warning is too high for that case.
6. **R27:** self-employed paid gas work needs **TSSA contractor registration** (212 s. 21(1)); use "TSSA registration number", not "province".
7. **R14:** unknown rating → only G1 is surely in scope.
8. **R16:** "TSSA inspector removal" is not in 212/01; inspector **seals/orders** are a separate thing (Act s. 20–21).
9. **R6 / R8:** "G2/G1 only" and "G3 never" are **company rules**; the law says "a certificate for that purpose" — ask TSSA in writing about supervised G3s.
10. **Sources table:** Building Code is now **O. Reg. 163/24**; gas code edition is **B149.1-25** (CAD FS-279-26).
11. Everything marked **Needs CSA B149 / G2 book** (L1–L3, G1, G3, parts of R21, R22, G2, G4) still needs the owner's check in the book.
