# SafeRoutine — Code Rules Check (public sources)

> **This is a research aid, not legal advice; the owner (a licensed person) must approve each rule.**
> This file does not change any rule status in `CODE-RULES.md`. Every rule there stays "Not checked" until the owner approves it.

Checked: 2026-12-04, by Claude.

## Important limits of this check (read first)

- **The official websites could not be opened from this cloud session.** Direct fetch was blocked (DNS "not found") for:
  `www.ontario.ca` (e-Laws), `www.canlii.org`, `www.tssa.org`, and an e-Laws mirror on cloudfront.
  To allow a full check, these hosts must be allowed in the session's network settings.
- So **all evidence below is from web-search result snippets only** ("search-only"). A snippet is a short piece of text that the search engine shows from a page. Snippets can be cut off or mixed up.
- The search snippets were **inconsistent on sub-section numbers** in O. Reg. 212/01 ss. 13–14 (one snippet put the immediate-hazard steps under 13(3), another under 14(3)). **Treat every sub-section number below as "to confirm on e-Laws".** Section-level numbers (s. 6, s. 13, s. 14, s. 21) were seen in more than one snippet.
- CSA B149.1 / B149.2 are paid standards. Items that depend on them are marked **"Needs CSA B149 / G2 book — not publicly available"**. Nothing was guessed from them.
- Some snippets came from non-official pages (training sites, forums, contractor blogs). These are **not** used as proof. They are only mentioned where they point to an official section.

## Summary table

| Rule | Short rule | Verdict | Main reference (confirm on e-Laws) |
|---|---|---|---|
| R1 | Immediate hazard: shut off gas to the appliance | **Supported** | O. Reg. 212/01 s. 13 |
| R2 | Inform the customer | **Partly supported** — law needs **written** notice to the user | O. Reg. 212/01 s. 13 |
| R3 | Tell utility verbally, right away | **Supported** ("promptly", oral) | O. Reg. 212/01 s. 13 |
| R4 | Written notice to utility within 14 days | **Supported** (immediate hazard) | O. Reg. 212/01 s. 13 |
| R5 | Red tag put on by G3 or higher | **Partly supported** — duty is on any certificate holder (or ROT holder) | O. Reg. 212/01 s. 13; 215/01 s. 3 |
| R6 | Only G2/G1 or TSSA inspector may remove, after correction | **Partly supported** — law says holder of the *appropriate* certificate; "G2/G1 only" not found | O. Reg. 212/01 s. 13/14; s. 6 |
| R7 | Remover need not be same tech/company | **Not found** (no rule saying it must be the same; seems allowed) | — |
| R8 | G3 cannot remove a tag; G2/G1 verifies | **Not found / possibly too strict** — G3 may do some work under supervision | O. Reg. 215/01 s. 22 |
| R9 | G2 up to 400,000 Btu/h; above that G1 | **Supported** (G2 = "400,000 Btuh or less") | O. Reg. 215/01 (G.2 scope section) |
| R10 | On removal: record name, address, certificate no.; send to distributor | **Supported** (search-only) | O. Reg. 212/01 s. 13/14 (notice-removal clause) |
| R11 | Owner/landlord/GC/helper may not remove tag or turn gas on | **Partly supported** | O. Reg. 212/01 s. 6(1), s. 13, s. 14 |
| R12 | Job can't close until R1–R3 recorded | **Not found** (app design choice, not a code rule) | — |
| R13 | Tag can't be removed until R1–R3 recorded | **Not found** (app design choice) | — |
| R14 | Rating unknown → G2/G1 may remove; G3 not | **Partly supported** (logic follows R9; "unknown rating" rule not in law) | O. Reg. 215/01 |
| R15 | Not immediate hazard: utility told + written notice in 14 days | **Contradicted / incomplete** — law centres on written notice to the **user** with a correction period **up to 90 days** | O. Reg. 212/01 s. 14 |
| R16 | "Removed by TSSA inspector" option | **Not found** | TSSA Act (inspector powers) — not checked |
| R17 | Who may change BTU rating with open tag | **Not found** (app design) | — |
| R18 | Rating unreadable → treat as unknown | **Not found** (app design; safe choice) | — |
| R19 | Save tag even if job reassigned/closed | **Not found** (app design) | — |
| R20 | Physical tag / no tag (reason) / no tag needed | **Partly supported** — law expects a notice **affixed** to the appliance | O. Reg. 212/01 s. 13 |
| R21 | Record shut-off: appliance / meter / by utility | **Partly supported** | O. Reg. 212/01 s. 13, s. 14(2) |
| R22 | Restoring gas is a separate recorded step | **Partly supported**; checks before restore = **Needs CSA B149 / G2 book** | O. Reg. 212/01 s. 6(1), s. 13(5) |
| R23 | Customer told verbally; written copy optional | **Contradicted** — written notice to the user is required | O. Reg. 212/01 s. 13 and s. 14 |
| R24 | Incomplete tag never blocks saving/closing | **Not found** (app design) | — |
| R25 | Open tag: warn only, new jobs allowed | **Not found** (app design); note user must not use appliance | O. Reg. 212/01 s. 13(4), s. 14(4) |
| R26 | Records never deleted, with history | **Not found** — no general retention period found | — |
| R27 | Solo only for G2/G1 with contractor registration; G3 can't be Solo | **Partly supported** | O. Reg. 212/01 s. 21(1), s. 22; 215/01 s. 22 |
| R28 | G3 above scope only under G2/G1, direct or indirect (remote) | **Partly supported — wording wrong**: law uses **"direct"** and **"general"** supervision, and supervisor can also be a **DA** holder | O. Reg. 215/01 s. 1, s. 22(1), s. 22(4) |
| L1 | Pass / Fail / Inconclusive | **Needs CSA B149 / G2 book** | — |
| L2 | Fail/Inconclusive needs re-test or red tag | **Needs CSA B149 / G2 book** | — |
| L3 | Leak test may be skipped with reason | **Needs CSA B149 / G2 book** (TSSA CAD has leak-test tag rules) | TSSA Gaseous Fuels CAD |
| A1 | G2+ may approve own job; G3 may not | **Not found** (business rule, not a code rule) | — |
| A2 | Levels None / G3 / G2 / G1 | **Partly supported** — 215/01 also has other gas certificates (e.g. GP, DA, limited scope) | O. Reg. 215/01 s. 3(1) |
| G1 | List of readings | **Needs CSA B149 / G2 book** + manufacturer | — |
| G2 | Flue CO ≥ 400 ppm warns only | **Needs CSA B149 / G2 book**; TSSA CAD sets a CO action limit for some boilers (search snippet said **100 ppm**) | TSSA CAD FS-279-26 |
| G3 | No pressure limits checked | **Needs CSA B149 / G2 book** + rating plate | — |
| G4 | Required checks incl. CO alarm | **Partly supported** for CO alarm (Building Code / Fire Code); rest **Needs CSA B149** | O. Reg. 332/12; Fire Code O. Reg. 213/07 |
| G5 | "Left safe" required to close | **Not found** (app design; safe choice) | — |

---

## Details per rule

Sources used (all search-only, see limits above):
- [E-212] O. Reg. 212/01 Gaseous Fuels — https://www.ontario.ca/laws/regulation/010212 (also CanLII: https://www.canlii.org/en/on/laws/regu/o-reg-212-01/latest/o-reg-212-01.html)
- [E-215] O. Reg. 215/01 Fuel Industry Certificates — https://www.ontario.ca/laws/regulation/010215
- [TSSA-BK] TSSA Heating Contractor Audit Program booklet (quotes 212/01 and 215/01) — https://www.tssa.org/sites/default/files/2023-11/Fuels-HeatingContractorAuditProgram-Booklet-2022.pdf
- [TSSA-ADV] TSSA advisory FS-122-08 (unapproved equipment; repeats the 90-day rule) — https://www.tssa.org/sites/default/files/2024-02/Fuel-Use-of-Existing-Unapproved-Equipment-Advisory-FS122-08-2024.pdf
- [TSSA-CAD] TSSA Gaseous Fuels Code Adoption Document amendment FS-279-26 (effective 2026-06-01) — https://www.tssa.org/sites/default/files/2026-04/Gaseous-Fuels-CAD-Amendment-Fuels-CAD-FS-279-26.pdf
- [TSSA-REG] TSSA contractor registration page — https://www.tssa.org/contractor-registration-and-certification
- [TSSA-G3] TSSA G3 Practical Skills Sign-Off form (cites 215/01 s. 22(1)) — https://www.tssa.org/sites/default/files/2023-10/FS-Practical-Skills-Sign-Off-Instrument-Form.pdf
- [ON-CO] Ontario CO safety page — https://www.ontario.ca/cosafety ; Fire Code O. Reg. 213/07 — https://www.ontario.ca/laws/regulation/070213

The TSSA Act, 2000 (https://www.ontario.ca/laws/statute/00t16) could not be opened, and no useful snippet was found for it. Inspector powers (R16) are therefore not checked.

### Red tag (unsafe condition)

**R1 — Immediate hazard: shut off gas to the appliance.**
Verdict: **Supported.**
212/01 s. 13 (immediate hazard): a certificate holder (or ROT holder) who finds an unacceptable condition that is an immediate hazard must shut off the gas to the appliance or work **immediately**. [E-212], [TSSA-BK]
Suggestion: none. The *method* of shut-off is a B149.1 matter → **Needs CSA B149 / G2 book**.

**R2 — Inform the customer.**
Verdict: **Partly supported.**
212/01 s. 13: the holder must **promptly give written notice to the user**, describing the hazard. One snippet also mentions **affixing a notice to the appliance**. [E-212], [TSSA-BK]
Correction: the app should record a **written** notice to the **user** (the law says "user", not "customer" or "owner"). Verbal only is not enough.

**R3 — Tell the utility verbally, right away.**
Verdict: **Supported.** 212/01 s. 13: **promptly** give **oral** notice to the distributor that gas was shut off. [E-212]
Note: the law word is "promptly", not "right away". Close enough, but use the law word in the app text.

**R4 — Written notice to the utility within 14 days.**
Verdict: **Supported** for an immediate hazard. 212/01 s. 13: written notice to the distributor **within 14 days** of finding the condition, including that gas was shut off. [E-212]

**R5 — Red tag put on by a licensed gas tech, G3 or higher.**
Verdict: **Partly supported.** The duty in s. 13 is on any "holder of a certificate" (or ROT holder) who finds the condition. 215/01 s. 3(1) lists the certificates (G.1, G.2, G.3, GP and others). [E-212], [E-215]
Note: no section was found that sets a minimum level for *putting on* a tag. "G3 or higher" is not contradicted. Other certificate types (for example propane-only certificates) may also have this duty — owner to confirm with the G2 book.

**R6 — Only G2/G1 or a TSSA inspector may remove a tag, after correction.**
Verdict: **Partly supported.**
Search snippets say only a person with the **appropriate certificate** may remove the notice, after the condition is corrected (212/01, notice-removal clause in s. 13/14 — sub-section not confirmed). Also 212/01 s. 6(1): no person may activate, repair, service etc. gas equipment without a certificate for that purpose. [E-212], [TSSA-BK]
Not found: a rule naming **G2/G1 only**. Not found: TSSA-inspector removal.
Suggestion: word the rule as "a certificate holder whose scope covers the appliance". G2/G1 limit may come from scope (R9) — owner to confirm.

**R7 — Remover need not be the same tech/company.** Verdict: **Not found.** No section found that requires the same person or company. Owner to confirm.

**R8 — G3 cannot remove a tag; G2/G1 must verify the repair.**
Verdict: **Not found — may be too strict.**
215/01 s. 22(1): a G.3 holder may do listed functions under **general supervision** of a G.1, G.2 or **DA** holder, after the skills are signed off. A non-official snippet said this includes reactivating a previously installed appliance. 215/01 s. 22(4): under **direct supervision**, a G.3 may do any function within the supervisor's scope. [E-215], [TSSA-G3]
Suggestion: owner must decide. The law seems to allow a supervised G3 to do some of this work. If the app keeps "G3 cannot remove", mark it as a **company policy**, stricter than the law.

**R9 — G2 up to 400,000 Btu/h; above that G1.**
Verdict: **Supported.** 215/01 (G.2 scope section): a G.2 holder may install, inspect, alter, purge, activate, repair, service or remove a natural gas or propane appliance with input of **"400,000 Btuh or less"**, plus the equipment needed for it to work. G.1 covers any input. [E-215], [TSSA-BK]
Correction: the limit **includes** 400,000 exactly ("or less"). Check that the app uses `<= 400,000`, not `< 400,000`. Section number of the G.2 scope not confirmed in snippets.

**R10 — On removal: record remover's name, address, certificate number; send notice to distributor.**
Verdict: **Supported (search-only).** Snippet: the person removing the notice must **endorse** (write) their **certificate number, name and address** on the notice and **send it** to the distributor (snippet mentions prepaid mail). [E-212], [TSSA-BK]
Suggestion: confirm on e-Laws the exact sub-section and how it must be sent.

**R11 — Homeowners, landlords, GCs and helpers may not remove a tag or turn gas back on.**
Verdict: **Partly supported.** 212/01 s. 6(1): no one without a certificate may activate gas equipment. s. 13(4): a user/owner given notice of an immediate hazard must not use the appliance (or let it be used) until corrected. s. 14(4): same after the deadline for a non-immediate condition. [E-212]
Note: a helper who holds a certificate (e.g. G3 under supervision) is a different case — see R8.

**R12 / R13 — Job can't close / tag can't be removed until R1–R3 recorded.**
Verdict: **Not found.** These are app rules (good record practice), not code rules. The law requires the steps; it says nothing about the app's job status. Owner asked to re-check R13: **no code section found that ties removal to R1–R3 being recorded.**

**R14 — Rating not recorded → G2/G1 may remove; G3 cannot.**
Verdict: **Partly supported.** Follows from R9 scope. No code rule about an "unknown" rating. Safer reading: if the rating is unknown and could be above 400,000 Btu/h, only a G1 is clearly in scope. Owner to decide.

**R15 — Not an immediate hazard: utility told + written notice within 14 days.**
Verdict: **Contradicted / incomplete.**
212/01 s. 14 (no immediate hazard): the main step is **written notice to the user** describing the condition and saying the distributor will shut off gas if it is not corrected within a stated time, **not more than 90 days**. s. 14(2): distributor shuts off gas if not corrected in time. A garbled snippet also showed a 14-day notice to the distributor for certificate holders in this case — **not confirmed**. [E-212], [TSSA-ADV]
Correction: add "written notice to user, with correction deadline ≤ 90 days". Confirm on e-Laws whether the 14-day distributor notice also applies here.

**R16 — "Removed by a TSSA inspector".** Verdict: **Not found.** TSSA Act inspector powers not checked (site blocked). Keep "Not decided".

**R17, R18, R19, R24, R25 — app design rules.** Verdict: **Not found** in public sources (they are about how the app works, not the law).
For R25: the app may allow new jobs, but should show that the **user must not use** a tagged appliance (212/01 s. 13(4), s. 14(4)).

**R20 — Physical tag / no physical tag (reason) / no tag needed.**
Verdict: **Partly supported.** Snippets say the immediate-hazard steps include **affixing a notice** to the appliance (212/01 s. 13); the TSSA CAD also mentions posting a notice on a boiler. [E-212], [TSSA-CAD]
Not found: what to do when a tag can't be attached. Owner to check the G2 book. The "no physical tag" option should stay an exception with a reason.

**R21 — Record shut-off: appliance valve / meter by tech / by utility.**
Verdict: **Partly supported.** Law: holder shuts off gas "to the appliance or work" (s. 13); distributor may shut off supply (s. 13 for distributor, s. 14(2)). Where to shut off (appliance valve vs meter) → **Needs CSA B149 / G2 book**.

**R22 — Restoring gas is a separate recorded step.**
Verdict: **Partly supported.** Activating gas equipment needs a certificate (s. 6(1)). Snippet: once corrected, the owner/user must **notify the distributor** (212/01 s. 13(5), sub-section not confirmed). No public text found on when the distributor turns gas back on.
Checks before restoring gas → **Needs CSA B149 / G2 book.**
Suggestion: add a field "distributor notified of correction".

**R23 — Customer told verbally; written copy optional.**
Verdict: **Contradicted.** Both s. 13 (immediate hazard) and s. 14 (no immediate hazard) require **written** notice to the **user**. [E-212]
Correction: make "written notice given to user" **required**, not optional.

**R26 — Records never deleted; history kept.**
Verdict: **Not found.** No general record-keeping period was found in 212/01 snippets. A TSSA booklet says one specific report type (CSA B138.1 compliance report) is kept for the life of the equipment, and the TSSA contractor audit expects record keeping. [TSSA-BK]
Suggestion: keeping all history is safe. Owner to ask TSSA for any retention period.

**R27 — Solo only G2/G1 with contractor registration; G3 cannot be Solo.**
Verdict: **Partly supported.**
212/01 s. 21(1): no person may act as a contractor unless registered. s. 22: some persons are exempt (list not seen). Registration lasts 1 year and is not transferable; vehicles must show registration name and number (s. 21(7) per booklet). TSSA: each field (e.g. gaseous fuels) needs its own registration. [E-212], [TSSA-BK], [TSSA-REG]
G3: 215/01 s. 22 — a G3 works under supervision, so a G3 working alone without a supervisor is not supported. [E-215]
Corrections: (1) the registration is with **TSSA (Ontario)** — "province + number" in the app can be fixed to Ontario/TSSA. (2) No public text found that says a self-employed person *must* register (it depends on the "contractor" definition and s. 22 exemptions) — owner to confirm with TSSA. (3) Registration number format: not found.

**R28 — G3 above scope only under G2/G1; direct (on site) or indirect (remote).**
Verdict: **Partly supported — wording must change.**
215/01 s. 1 defines two kinds: **direct supervision** (supervisor on site, close by, available to help) and **general supervision** (supervisor may or may not be on site but readily available — wording from a TSSA booklet snippet, not the regulation). s. 22(1): under **general** supervision, a G3 may do only the **listed** functions, after skills sign-off. s. 22(4): under **direct** supervision, a G3 may do any function in the supervisor's scope. Supervisor may be **G.1, G.2 or DA**. [E-215], [TSSA-G3], [TSSA-BK]
Corrections: rename "indirect" → **"general"**; add **DA** as an allowed supervisor; for "general", limit to the s. 22(1) list; for "direct", supervisor must be **on site** (phone/video/photos is not direct). Also record the G3's skills sign-off.

### Leak test

**L1, L2, L3** — Verdict: **Needs CSA B149 / G2 book — not publicly available.** The TSSA CAD has rules on leak-test / pressure-test **tags** (one snippet: contractor name and registration number on the tag, "N/A" allowed when the employer did not need to register). [TSSA-CAD] For L3 (skipping), owner should check B149.1 and the CAD.

### Approval and licences

**A1 — G2+ may approve own job; G3 may not.** Verdict: **Not found.** "Approving a job" is a business process, not a code term. Under supervision rules (R28) a G3's work is the supervisor's responsibility — owner to decide.

**A2 — Levels None / G3 / G2 / G1.** Verdict: **Partly supported.** 215/01 s. 3(1) lists G.1, G.2, G.3, **GP** and other certificates; snippets also mention **DA** and limited-scope certificates. [E-215]
Suggestion: consider adding **DA** (needed as a supervisor in R28) and propane-only certificates if propane jobs are in scope.

### Readings and checks

**G1, G3** — **Needs CSA B149 / G2 book** + manufacturer instructions / rating plate.

**G2 — Flue CO ≥ 400 ppm air-free: warning only.**
Verdict: **Needs CSA B149 / G2 book.** Note: a search snippet says the TSSA CAD applies the s. 13 immediate-hazard steps when CO is **above 100 ppm** in some residential boilers and it can't be brought down. Another snippet shows CO **monitoring systems** must alarm at **≤ 25 ppm** (this is for alarms, not flue gas). [TSSA-CAD]
Suggestion: owner must read the CAD FS-279-26 boiler section. The 400 ppm limit may be too high for that case.

**G4 — Required checks incl. CO alarm present.**
CO alarm: **Partly supported.** Building Code (O. Reg. 332/12) has CO alarm rules for homes with fuel-burning appliances (older number 9.33.4; a 2024 Code info sheet shows 9.32.3.9 — **edition matters**). Since **2026-01-01** the Ontario **Fire Code** requires CO alarms on **every storey** of homes with fuel-burning appliances, fireplaces or attached garages. [ON-CO] Other checks → **Needs CSA B149 / G2 book.**

**G5 — "Left safe" always required.** Verdict: **Not found** (app design; a safe choice).

---

## Top corrections to discuss with the owner

1. **R23 / R2:** written notice to the **user** is required (not optional).
2. **R15:** non-immediate hazard = written notice to user with deadline **≤ 90 days**; confirm whether a 14-day distributor notice also applies.
3. **R28:** use the law words **direct / general** supervision; "remote" is not direct; add **DA** supervisor.
4. **R8 / R6:** "G3 can never remove a tag" is not found in the law — decide if this is company policy.
5. **R9:** limit is **400,000 Btu/h or less** (≤).
6. **G2:** check the TSSA CAD CO limits (100 ppm for some boilers) against the app's 400 ppm.
7. Re-run this check with `www.ontario.ca`, `www.canlii.org` and `www.tssa.org` allowed, to confirm every sub-section number.
