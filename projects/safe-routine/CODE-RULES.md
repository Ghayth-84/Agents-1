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
| **TSSA Code Adoption Document (gas)** | Ontario's changes ("amendments") to the CSA codes | Overrides the plain CSA text in Ontario |
| **Ontario Building Code (O. Reg. 332/12)** | Building rules (e.g. CO alarms, venting through walls, mechanical rooms) | |

Claude must check these code names and numbers too. The owner confirms the editions used.

**Copyright rule:** this list uses our own short wording and a reference only.
No book photos, scans or copied book or code text go in this file or in the app.

**Status values:** `Not checked` · `Approved` · `Wrong — fix needed`

Where the rule came from:
- **Owner** = the owner told Claude (in chat). Still needs a code reference.
- **App** = it was already in the app. Nobody has checked it yet.

## Red tag (unsafe condition)

| # | Rule in the app | Came from | Code to check | Code reference (section) | Status | Owner notes |
|---|---|---|---|---|---|---|
| R1 | For an immediate hazard: shut off the gas to the appliance | Owner | O.Reg 212/01, B149.1 | | Not checked | |
| R2 | Inform the customer | Owner | O.Reg 212/01 | | Not checked | |
| R3 | Tell the gas utility verbally, right away | Owner | O.Reg 212/01 | | Not checked | |
| R4 | Written notice to the gas utility within 14 days | Owner | O.Reg 212/01 | | Not checked | |
| R5 | A red tag can be put on by a licensed gas tech, G3 or higher | Owner | O.Reg 215/01 | | Not checked | |
| R6 | A red tag can only be removed by G2 / G1 or a TSSA inspector, after the defect is corrected | Owner | O.Reg 212/01, 215/01 | | Not checked | |
| R7 | It does not have to be the same technician/company that put the tag on | Owner | O.Reg 212/01 | | Not checked | |
| R8 | A G3 cannot remove a red tag; a G2/G1 must verify the repair | Owner | O.Reg 215/01 | | Not checked | |
| R9 | G2 covers appliances up to 400,000 BTU/hr; above that a G1 is needed | Owner | O.Reg 215/01 | | Not checked | |
| R10 | On removal: record remover's name, address, TSSA certificate number; send the notice to the gas distributor | Owner | O.Reg 212/01 | | Not checked | |
| R11 | Homeowners, landlords, general contractors and helpers may not remove a tag or turn the gas back on | Owner | O.Reg 212/01 | | Not checked | |
| R12 | A job cannot be closed while an immediate-hazard red tag is open, until R1–R3 are recorded | Owner (from answer) | O.Reg 212/01 | | Not checked | |
| R13 | An immediate-hazard red tag cannot be removed until R1–R3 are recorded | Owner (from answer) | O.Reg 212/01 | | Not checked | **Owner asked: remind before publishing to check the code** |
| R14 | If the appliance input rating is not recorded, G2 or G1 may remove the tag; G3 cannot | Owner (from answer) | O.Reg 215/01 | | Not checked | |
| R15 | A red tag that is NOT an immediate hazard needs only: utility told + written notice within 14 days | Owner (from answer) | O.Reg 212/01 | | Not checked | |
| R16 | "Removed by a TSSA inspector" option — who may record it and what ID is needed | Open | O.Reg 212/01 | | **Not decided** | **Owner asked: re-ask before publishing.** For now: any user except accountant, name only (a known way around R8) |
| R17 | Who may change an appliance's input rating (BTU/hr) while it has an open red tag | Open | O.Reg 215/01 | | **Not decided** | **Owner asked: ask later.** For now anyone except accountant can change it — a known way around R9 (G1-only) |
| R18 | Who may remove a red tag when the rating is written but can't be read clearly (e.g. "450.5 MBH") | Open | O.Reg 215/01 | | **Not decided** | **Owner asked: ask later.** For now: treated as unknown → G2 or G1 with a warning |
| R19 | Red tag can be saved even if the job was reassigned or closed meanwhile (licensed G3+ only) | Owner | O.Reg 212/01 | | Not checked | |
| R20 | Red tag record: physical tag attached (photos of the tag), OR unsafe but no physical tag (reason required), OR no tag needed | Owner | O.Reg 212/01 | | Not checked | What does the code require when a physical tag can't be attached? |
| R21 | Gas shut-off recorded (one or more): appliance valve / main gas at the meter by the technician / shut off by the gas distributor (utility); if main is off, the whole address shows MAIN GAS OFF | Owner | O.Reg 212/01, B149.1 | | Not checked | |
| R22 | Restoring gas is a separate recorded step for each shut-off: at the meter by the technician, or by the distributor (who, when, reference, what was checked) | Owner | O.Reg 212/01, B149.1 | | Not checked | What checks does the code require before restoring gas? |
| R23 | Homeowner/customer told verbally, and whether a written copy was left | Owner | O.Reg 212/01 | | Not checked | Is a written copy for the customer required? |
| R24 | An incomplete red tag never blocks saving or closing; it stays flagged + notified until completed | Owner | O.Reg 212/01 | | Not checked | |
| R25 | Open red tag on a customer/address/appliance: warn only, new jobs still allowed (removing a tag is itself a job) | Owner | O.Reg 212/01 | | Not checked | |
| R26 | Records are never truly deleted: edits/removals keep a visible history (grey = old, bold = current) | Owner | O.Reg 212/01 | | Not checked | How long must gas work / red tag records be kept? |
| R27 | Solo (self-employed) role: only G2 or G1 with a contractor registration (province + registration number). A G3 can only work under an employer and cannot be Solo | Owner | O.Reg 215/01, TSSA contractor registration | | Not checked | Exact registration name/number format per province? |
| R28 | A G3 may work on jobs above G3 scope only under supervision of a G2/G1 — direct (supervisor on site) or indirect (remote: phone call, video, photos). The supervisor is named on the job and the supervision type recorded | Owner | O.Reg 215/01 | | Not checked | Which tasks need supervision, and exact meaning of direct/indirect in the code? |
| R29 | G3 is the minimum for any field work in the app (technician, Solo, supervisors doing field work). Office roles (owner, dispatcher, accountant) may use the app without a gas licence but can never do field work or safety records. No apprentice role | Owner | O.Reg 215/01 | | Not checked | |

## Leak test

| # | Rule in the app | Came from | Code to check | Code reference (section) | Status | Owner notes |
|---|---|---|---|---|---|---|
| L1 | Result is one of: Pass / Fail (leak detected) / Inconclusive (re-check needed) | App | B149.1 | | Not checked | |
| L2 | Fail or Inconclusive needs a passing re-test or a red tag before the job can close | Owner (from answer) | B149.1, O.Reg 212/01 | | Not checked | |
| L3 | A leak test may be "skipped" with a written reason | App | B149.1 | | Not checked | Should skipping be allowed on gas installation/replacement jobs? |

## Approval and licences

| # | Rule in the app | Came from | Code to check | Code reference (section) | Status | Owner notes |
|---|---|---|---|---|---|---|
| A1 | A G2 or higher may approve their own job; a G3 may not | Owner | O.Reg 215/01 | | Not checked | |
| A2 | Licence levels in the app: None / G3 / G2 / G1 | Owner | O.Reg 215/01 | | Not checked | |

## Readings and checks (HVAC / gas)

| # | Rule in the app | Came from | Code to check | Code reference (section) | Status | Owner notes |
|---|---|---|---|---|---|---|
| G1 | Readings recorded: inlet pressure (static + dynamic), manifold pressure, temperature rise, flue CO air-free, CO₂, O₂, flame signal, supply and return air | App | B149.1, manufacturer | | Not checked | Are any missing or wrong? |
| G2 | Flue CO ≥ 400 ppm air-free shows a warning only (does not block) | App | B149.1, TSSA CAD, manufacturer | | Not checked | Correct limit? Should it block or require a red tag? |
| G3 | No pressure limits are checked (any positive number is accepted) | App | B149.1, rating plate | | Not checked | Should the app warn outside the rating-plate range? |
| G4 | Required checks: safety limits tested; venting, combustion air and clearances checked; CO alarm present; appliance left safe | App | B149.1, Ontario Building Code | | Not checked | |
| G5 | "Left safe" must always be ticked to close a job, every trade, no override | Owner (from answer) | B149.1 | | Not checked | |

## Before publishing — Claude must ask the owner again
- [ ] Terms of use / policy: every user must read and accept it before using the app. Owner's intent: the app is only a tool (an electronic system); responsibility for practice and code compliance is on the business and its users (owner, dispatcher, supervisor, technician), not the app or its creator. Must be reviewed by an Ontario lawyer before publishing.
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
