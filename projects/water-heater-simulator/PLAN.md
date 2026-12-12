# Water Heater Simulator — redesign plan

Owner approved (2026-12-11): build in parts, all content from the G2 Module 18 book
(`book/` fact sheets, with page numbers). Each part goes through
code-reviewer → code-fixer → tester → g2-fact-checker, and the owner tries it
before the live page is updated.

## Rules for every part
- Every fact shown to the learner has a book page. Nothing from general knowledge.
- Simulation numbers that are not in the book are labelled as simulation values.
- Phone first: tested on iPhone 13 / iPhone SE / landscape at real pixel ratio, then desktop.
- English in simple words + Iraqi Arabic.

## Part A — phone-first layout
Problem today: text panel takes most of the phone screen; the heater is small, free
orbit is confusing.
- 3-D view is the main thing; panel becomes a bottom sheet (peek / half / full).
- Preset camera views (whole heater, burner & pilot, gas valve, draft hood, inside tank)
  as buttons; orbit stays but is limited.
- Short text first, "more" to expand. Bigger touch targets.
- Landscape: side panel instead of bottom panel.

## Part B — mission mode (guided practice with score)
- Missions: light the heater (p.18-17), set the temperature (p.18-20),
  diagnose a fault (pp.18-85 to 18-88), check the T&P (p.18-14).
- Each step checked; wrong steps explained with the book page; score at the end.

## Part C — power-vented water heater (book: "critical to understand for a G.2", 18.1.1.2)
- 12-step sequence of operation (pp.18-29 to 18-31): prepurge, air-proving switch,
  hot-surface igniter, trial for ignition, post-purge, hard lockout.
- Its troubleshooting table (p.18-31).

## Part D — review quiz
- The Module 18 review questions (pp.18-95 to 18-106), copied exactly.
- The book prints no answers: answers must be confirmed by the owner/instructor
  before they are marked right or wrong in the quiz.

## Later (not yet planned)
Scald table + mixing valve (p.18-23), venting details, tankless (18.2),
combo heating (18.3), direct-vent and condensing heaters.

## Status (paused 2026-12-12)
- Live page = v7 (commit 19080dc). All review/fact-check/test rounds clean; desktop dial buttons 34 px (accepted).
- Owner to test v7 on a real iPhone (only Chromium was tested; Safari imitated).
- Next, in order:
  1. Make the FVIR fault reachable in Operate (today it exists only in Diagnose, so the FVIR release message is never shown).
  2. FVIR message: add p.18-25 point that after a flammable-vapour event most manufacturers recommend replacing the heater.
  3. Landscape phone layout (side-by-side) — design decision for the owner.
  4. Then PLAN Parts A–D as above.
