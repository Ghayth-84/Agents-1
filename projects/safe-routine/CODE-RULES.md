# SafeRoutine — Code Rules List

Every safety rule the app uses must be checked against the **TSSA / Ontario codes**
(see Sources below) and **approved by the owner**
before the app is published or used for real work.

## Sources (only these count)
All rules must come from **Ontario building codes and gas codes**, as adopted and enforced in Ontario by TSSA:

| Code | What it covers | Notes |
|---|---|---|
| **TSSA Act, 2000 + Ontario Regulation 212/01 (Gaseous Fuels)** | Ontario's gas law: unsafe conditions, red tags, notices to the distributor | TSSA enforces it |
| **Ontario Regulation 215/01 (Fuel Industry Certificates)** | Licence classes and scope (G3 / G2 / G1, BTU/hr limits) | |
| **CSA B149.1** (Natural Gas and Propane Installation Code) | Installation, venting, combustion air, clearances, leak/pressure testing | Use the edition Ontario has adopted |
| **CSA B149.2** (Propane Storage and Handling Code) | Propane tanks and cylinders | Only if propane jobs are in scope |
| **TSSA Code Adoption Document (gas)** | Ontario's changes ("amendments") to the CSA codes | Overrides the plain CSA text in Ontario. CODE-RULES-CHECK.md read FS-279-26 (in force 2026-06-01, adopts B149.1-25) — owner to confirm the edition |
| **Ontario Building Code (O. Reg. 163/24)** | Building rules (e.g. CO alarms, venting through walls, mechanical rooms) | O. Reg. 332/12 was revoked on 2025-01-01; the Building Code is now O. Reg. 163/24. Its CO-alarm clause was not read |
| **Ontario Fire Code (O. Reg. 213/07), Div. B s. 2.16** | CO alarms in existing homes and buildings (duty on the owner / landlord) | Read in CODE-RULES-CHECK.md |

Claude must check these code names and numbers too. The owner confirms the editions used.

**Copyright rule:** this list uses our own short wording and a reference only.
No book photos, scans or copied book or code text go in this file or in the app.

**Status values:** `Not checked` · `Approved` · `Wrong — fix needed`

The "Code reference (section)" column was filled from `CODE-RULES-CHECK.md` (official text read on 2026-12-04). A reference there is **not** an approval: every rule stays "Not checked" (or "Not decided") until the owner approves it.

Where the rule came from:
- **Owner** = the owner told Claude (in chat). Still needs a code reference.
- **App** = it was already in the app. Nobody has checked it yet.

## Red tag (unsafe condition)

| # | Rule in the app | Came from | Code to check | Code reference (section) | Status | Owner notes |
|---|---|---|---|---|---|---|
| R1 | For an immediate hazard: shut off the gas to the appliance | Owner | O.Reg 212/01, B149.1 | 212/01 s.13(3)(a) | Not checked | |
| R2 | Inform the customer | Owner | O.Reg 212/01 | 212/01 s.13(3)(c), s.14(3)(b) | Not checked | |
| R3 | Tell the gas utility verbally, right away | Owner | O.Reg 212/01 | 212/01 s.13(3)(b), s.14(3)(a) | Not checked | |
| R4 | Written notice to the gas utility within 14 days | Owner | O.Reg 212/01 | 212/01 s.13(3)(d), s.14(3)(c) | Not checked | Owner decision (round 17): recording "written notice sent" is office paperwork — an owner or dispatcher may record it too (logged with who/when). Other red tag steps stay G2+ (R32) |
| R5 | A red tag can be put on by a licensed gas tech, G3 or higher. **Gas path only (R34)** — no red tags on electrical, plumbing or no-licence jobs | Owner | O.Reg 215/01 | 212/01 s.13(3), s.14(3); 215/01 s.3(1) | Not checked | **Changed by R32:** now G2 or higher. A G3 sends a hazard report to the supervisor instead. Note: CODE-RULES-CHECK.md says the law puts the duty on any certificate holder (G3 too) — R32 is a company rule |
| R6 | A red tag can only be removed by G2 / G1 or a TSSA inspector, after the defect is corrected | Owner | O.Reg 212/01, 215/01 | 212/01 s.13(6), s.14(5), s.6(1); 215/01 s.20–22, 31 | Not checked | |
| R7 | It does not have to be the same technician/company that put the tag on | Owner | O.Reg 212/01 | 212/01 s.13(6), s.14(5) (law is silent) | Not checked | |
| R8 | A G3 cannot remove a red tag; a G2/G1 must verify the repair | Owner | O.Reg 215/01 | 215/01 s.22(1) para 2, s.22(2), s.22(4) (not in law — company rule, stricter) | Not checked | |
| R9 | G2 covers appliances up to 400,000 BTU/hr; above that a G1 is needed | Owner | O.Reg 215/01 | 215/01 s.21(1), s.20(1); also s.21(2) para 2 | Not checked | |
| R10 | On removal: record remover's name, address, TSSA certificate number; send the notice to the gas distributor | Owner | O.Reg 212/01 | 212/01 s.13(6), s.14(5) | Not checked | |
| R11 | Homeowners, landlords, general contractors and helpers may not remove a tag or turn the gas back on | Owner | O.Reg 212/01 | 212/01 s.6(1), 6(3), 13(4), 13(6), 14(4), 14(5); 215/01 s.55(1) para 3 | Not checked | |
| R12 | A job cannot be closed while an immediate-hazard red tag is open, until R1–R3 are recorded | Owner (from answer) | O.Reg 212/01 | Not in law (app design) | Not checked | |
| R13 | An immediate-hazard red tag cannot be removed until R1–R3 are recorded | Owner (from answer) | O.Reg 212/01 | 212/01 s.13(6) — no such rule in the law (app design) | Not checked | **Owner asked: remind before publishing to check the code** |
| R14 | If the appliance input rating is not recorded, G2 or G1 may remove the tag; G3 cannot | Owner (from answer) | O.Reg 215/01 | 215/01 s.20(1), s.21(1) | Not checked | |
| R15 | A red tag that is NOT an immediate hazard: utility told orally right away + written notice to the user right away + written notice to the utility within 14 days of finding it + notice affixed to the appliance (missing → INCOMPLETE). The 90-day correction limit is the distributor's — shown as info only | Owner (from answer) | O.Reg 212/01 | 212/01 s.14(1)–(4) | Not checked | |
| R16 | "Removed by a TSSA inspector" option — who may record it and what ID is needed | Open | O.Reg 212/01 | Not in 212/01; TSSA Act s.18(4), 20(2)–(4), 21(1)–(3), 29 (inspector seals / orders) | **Not decided** | **Owner asked: re-ask before publishing.** For now: any user except accountant, name only (a known way around R8) |
| R17 | Who may change an appliance's input rating (BTU/hr) while it has an open red tag | Open | O.Reg 215/01 | Not in law (app design) | **Not decided** | **Owner asked: ask later.** For now anyone except accountant can change it — a known way around R9 (G1-only) |
| R18 | Who may remove a red tag when the rating is written but can't be read clearly (e.g. "450.5 MBH") | Open | O.Reg 215/01 | Not in law (app design; see R14) | **Not decided** | **Owner asked: ask later.** For now: treated as unknown → G2 or G1 with a warning |
| R19 | Red tag can be saved even if the job was reassigned or closed meanwhile (licensed G3+ only) | Owner | O.Reg 212/01 | Not in law (app design) | Not checked | **Changed by R32:** licensed G2+ only (a G2+ can always save a red tag) |
| R20 | Red tag record: physical tag attached (photos of the tag), OR unsafe but no physical tag (reason required), OR no tag needed | Owner | O.Reg 212/01 | 212/01 s.13(3)(e), s.14(3)(d) | Not checked | What does the code require when a physical tag can't be attached? Owner decision (round 17): "notice affixed to the appliance" is required for every unsafe condition, immediate or not — not attached = INCOMPLETE |
| R21 | Gas shut-off recorded (one or more): appliance valve / main gas at the meter by the technician / shut off by the gas distributor (utility); if main is off, the whole address shows MAIN GAS OFF | Owner | O.Reg 212/01, B149.1 | 212/01 s.13(3)(a), 13(2)(a), 14(2), 8(b); which valve: needs CSA B149 / G2 book | Not checked | |
| R22 | Restoring gas is a separate recorded step for each shut-off: at the meter by the technician, or by the distributor (who, when, reference, what was checked) | Owner | O.Reg 212/01, B149.1 | 212/01 s.6(1), s.13(5); checks before restoring: needs CSA B149 / G2 book | Not checked | What checks does the code require before restoring gas? |
| R23 | Homeowner/customer told verbally, and a written notice given to the user — required (missing → INCOMPLETE; not part of the R12 block) | Owner | O.Reg 212/01 | 212/01 s.13(3)(c), s.14(3)(b) | Not checked | Is a written copy for the customer required? |
| R24 | An incomplete red tag never blocks saving or closing; it stays flagged + notified until completed | Owner | O.Reg 212/01 | Not in law (app design) | Not checked | |
| R25 | Open red tag on a customer/address/appliance: warn only, new jobs still allowed (removing a tag is itself a job) | Owner | O.Reg 212/01 | 212/01 s.13(4), s.14(4) (warn-only is app design) | Not checked | |
| R26 | Records are never truly deleted: edits/removals keep a visible history (grey = old, bold = current) | Owner | O.Reg 212/01 | No retention period found: TSSA Act s.18, 19(3), 20(1.1), 30(1); 212/01 s.18(2) (distributors only) | Not checked | How long must gas work / red tag records be kept? |
| R27 | Solo (self-employed) role: only G2 or G1 with a contractor registration (province + registration number). A G3 can only work under an employer and cannot be Solo. **Applies to Solo gas work only (owner decision, round 18b):** a Solo user may work on no-licence-path jobs with no licence; on electrical / plumbing jobs Solo follows the same trade-licence company rule as everyone (warning by default); gas jobs still need R27 | Owner | O.Reg 215/01, TSSA contractor registration | 212/01 s.1(1) "contractor", s.21(1)–(10), s.22; 215/01 s.22, s.31 | Not checked | Exact registration name/number format per province? |
| R28 | A G3 may work on jobs above G3 scope only under supervision of a G2/G1 — direct (supervisor on site, close by) or general (readily available; only the listed task types and only with a recorded skills sign-off). A G3 never does the first activation of a new or converted appliance except under direct supervision. The supervisor is named on the job and the supervision type recorded; locked once work starts (owner may correct with a reason) | Owner | O.Reg 215/01 | 215/01 s.1(1), s.22(1), 22(2), 22(4), s.53 | Not checked | Which tasks need supervision, and exact meaning of direct/indirect in the code? **Changed by R32:** a G3 needs a named G2/G1 supervisor on **every** gas job. General supervision needs the job's "G3 task type" and the G3's sign-off for that task type (one sign-off per task type, as on the TSSA form). DA certificate: not added (note only) |
| R29 | G3 is the minimum for any **gas** field work in the app (technician, Solo, supervisors doing field work). **Gas path only (R34)** — no gas licence is needed for no-licence-path jobs; electrical / plumbing jobs check that trade's licence instead. Office roles (owner, dispatcher, accountant) may use the app without a gas licence but can never do field work or safety records. No apprentice role | Owner | O.Reg 215/01 | | Not checked | **Changed by R32:** G3 stays the minimum for field work, but a G3 is a helper; red tags, their steps and on-site safety statements need G2 or higher |
| R32 | G3 is a helper: a G3 always works under supervision of a G2 or higher (direct or general). Red tags, unsafe-condition records and safety statements are written by a G2 or higher, not by a G3. A G3 can only report a found hazard to the supervisor, who records it | Owner (overrides the G3 parts of R5, R19, R28, R29) | O.Reg 215/01 s.22; O.Reg 212/01 s.13–14 | | Not checked | In the app (round 17): G3 on any gas job without a valid named supervisor → company rule (default: block). G2+ only: red tag create/edit/steps/removal, shut-off corrections, gas restore, "did not touch", "left OFF", "left safe" (gas jobs). G3: "Report hazard to my supervisor" (description, immediate or not, attachments) → supervisor + managers told (no supervisor: G2/G1 in the job's team + owner); banner "Hazard reported — waiting for G2/G1"; the supervisor writes the red tag from the report (linked in history). The job's named G2/G1 supervisor may open the job, do field work and the safety records on it |
| R33 | Permissions for gas / safety work go by the person's licence (TSSA rules), not by job title. An owner, supervisor or technician with G2/G1 may do field work and safety records; office roles without a licence never can | Owner (round 17) | O.Reg 215/01, O.Reg 212/01 | | Not checked | |
| R34 | Trade paths: the company picks one or more paths (Gas, Electrical, Plumbing, No-licence trades). Each job belongs to one path. Gas rules (R1–R33) apply only to gas jobs. Electrical and Plumbing need their own Ontario licence rules (to be researched and approved). No-licence trades (e.g. cabinet maker, handyman, painter) use business management only, with no licence or safety-record rules | Owner | — | | Not checked | Electrical/Plumbing rules pending research. **Refrigeration is not in any path yet — owner decision.** Until then refrigeration jobs keep the handling they had before (including the gas rules) |
| R35 | Safety info from gas red tags / hazard reports / MAIN GAS OFF shows on all paths as info (never blocks non-gas work). An open red tag, a pending hazard report or MAIN GAS OFF at the same customer / address / appliance shows on electrical, plumbing and no-licence jobs, in the job form and in the calendar sheet: "Gas safety warning at this address: … (gas work only by licensed gas technicians)". No gas action is offered on non-gas jobs, except R37 (a G2/G1 may start a red tag) | Owner (round 18b) | O.Reg 212/01 | Not in law (app design) | Not checked | |
| R36 | A job with no gas rules (electrical, plumbing, no-licence) cannot be linked to an appliance that has an open red tag. The save is refused with a message. (A non-gas job already linked before the red tag was written is not blocked.) | Owner (round 20, option A) | O.Reg 212/01 | Not in law (app design) | Not checked | |
| R37 | A G2 or G1 on any job, including electrical, plumbing and no-licence jobs, can start a red tag from that job. The red tag uses the same steps, licence checks and drafts as on gas jobs. After that, the job follows all gas rules (R1–R33). A G3 on a non-gas job has no red tag or hazard report action. The company trade-licence rule (R34, 'Block') never blocks this, nor Solo eligibility (R27). A "Checked — no red tag needed" record does not switch a non-gas job to gas rules; a real red tag does, and the red tag page says so before saving | Owner (round 20, option A) | O.Reg 212/01 s.13/14 | Not in law (app design) | Not checked | |
| R38 | A recorded non-immediate red tag can be upgraded to immediate by a G2/G1; never downgraded. Upgrade clears 'left safe', applies the immediate steps and notifies managers. | Lead decision (safety-increasing), owner to approve | O.Reg 212/01 s.13/14 | Not in law (app design) | Not checked | |
| R39 | A gas technician (anyone with G3, G2 or G1, any role) must have a TSSA certificate number on their profile. It is required at first registration and when a gas licence is added. A person already in the app without it can log in but sees "Add your TSSA number" and cannot be assigned gas jobs or do gas safety records until it is added. No number format is checked (format not known) | Owner (Dec 2026) | O.Reg 215/01 (certificates) | Not checked | Not checked | Exact format of a TSSA certificate number? |
| R30 | Report gas incidents (CO poisoning, asphyxiation, explosion or fire that seems gas-related) to TSSA right away | Code check (CODE-RULES-CHECK.md) | O.Reg 212/01 | 212/01 s.12 | Not checked | Not built in the app yet (the red tag only has a "TSSA notified" tick) |
| R31 | Exceptions to R11: a helper working in the presence of a certificate holder; a homeowner relighting their own appliance in their own detached house by the maker's instructions | Code check (CODE-RULES-CHECK.md) | O.Reg 212/01, 215/01 | 212/01 s.6(3); 215/01 s.55(1) para 3 | Not checked | Not built in the app yet |

## Leak test

| # | Rule in the app | Came from | Code to check | Code reference (section) | Status | Owner notes |
|---|---|---|---|---|---|---|
| L1 | Result is one of: Pass / Fail (leak detected) / Inconclusive (re-check needed) | App | B149.1 | Needs CSA B149 / G2 book | Not checked | |
| L2 | Fail or Inconclusive needs a passing re-test or a red tag before the job can close | Owner (from answer) | B149.1, O.Reg 212/01 | Needs CSA B149 / G2 book | Not checked | |
| L3 | A leak test may be "skipped" with a written reason | App | B149.1 | Needs CSA B149 / G2 book; CAD FS-279-26 item 1.19 (B149.1 cl. 6.22.7, 6.22.8: test tag) | Not checked | Should skipping be allowed on gas installation/replacement jobs? |

## Approval and licences

| # | Rule in the app | Came from | Code to check | Code reference (section) | Status | Owner notes |
|---|---|---|---|---|---|---|
| A1 | A G2 or higher may approve their own job; a G3 may not | Owner | O.Reg 215/01 | Not in law (business rule); 215/01 s.53; TSSA advisories FS-263-23-R1, FS-248-20 item 4 | Not checked | Owner decision (round 18b): gas-path jobs only (and jobs with no path, e.g. refrigeration). On no-licence, electrical and plumbing jobs the normal approval rules apply (owner / supervisor / named supervisor in scope), with no gas licence needed |
| A2 | Licence levels in the app: None / G3 / G2 / G1 | Owner | O.Reg 215/01 | 215/01 s.3(1) | Not checked | |

## Readings and checks (HVAC / gas)

| # | Rule in the app | Came from | Code to check | Code reference (section) | Status | Owner notes |
|---|---|---|---|---|---|---|
| G1 | Readings recorded: inlet pressure (static + dynamic), manifold pressure, temperature rise, flue CO air-free, CO₂, O₂, flame signal, supply and return air | App | B149.1, manufacturer | Needs CSA B149 / G2 book + manufacturer (CAD cl. 7.1.13(b) for the boiler case) | Not checked | Are any missing or wrong? |
| G2 | Flue CO ≥ 400 ppm air-free shows a warning only (does not block). Info hint: boiler with flue CO over 100 ppm (CAD cl. 7.1.13 case) | App | B149.1, TSSA CAD, manufacturer | CAD FS-279-26 item 1.20 (B149.1 cl. 7.1.13), Annex Q — boiler case only; other appliances need CSA | Not checked | Correct limit? Should it block or require a red tag? |
| G3 | No pressure limits are checked (any positive number is accepted) | App | B149.1, rating plate | Needs CSA B149 / G2 book + rating plate | Not checked | Should the app warn outside the rating-plate range? |
| G4 | Required checks: safety limits tested; venting, combustion air and clearances checked; CO alarm present; appliance left safe | App | B149.1, Ontario Building Code (O. Reg. 163/24), Fire Code (O. Reg. 213/07) | Fire Code O. Reg. 213/07 Div. B s.2.16; CAD cl. 7.1.12, 7.1.13(d), Annex Q; rest needs CSA | Not checked | |
| G5 | "Left safe" must always be ticked to close a job, every trade, no override | Owner (from answer) | B149.1 | Not in law (app design) | Not checked | **Changed by R34, then CR1c (owner option c):** on the no-licence path the item is now "Work area left safe" — it blocks the technician's submit; an approver (or Solo) can close with a typed reason. Clean-up is a separate built-in reminder "Work area cleaned up" on every trade, which never blocks (skipping asks for a reason). Gas / electrical / plumbing / refrigeration unchanged |

## Before publishing — Claude must ask the owner again
- [ ] Terms of use / policy: every user must read and accept it before using the app. Owner's intent: the app is only a tool (an electronic system); responsibility for practice and code compliance is on the business and its users (owner, dispatcher, supervisor, technician), not the app or its creator. Must be reviewed by an Ontario lawyer before publishing.
- [ ] Lawyer has answered every question in `legal/LAWYER-QUESTIONS.md`, and the app was changed to match.
- [ ] R13: check the code requirement for removing a red tag only after steps R1–R3.
- [ ] R16: decide the "TSSA inspector" removal option.
- [ ] R17: decide who may change the BTU rating while a red tag is open.
- [ ] R18: decide removal when the BTU rating can't be read clearly.
- [ ] Every rule above is Approved.
- [ ] Known prototype limit: "Viewing as" lets anyone pick any user (even a G1), so licence rules are not real security until real login is added.

## How to approve a rule
1. Check it in your G2 book or the TSSA document.
2. Tell Claude in chat: the rule number, Approved or Wrong, and the reference (e.g. "R4 approved — G2 book Module X").
   You can send book photos privately in chat. They are only used for checking and are never saved in the repo or the app.
3. Claude updates this list and, if a rule is wrong, fixes the app, then re-reviews and re-tests it.
