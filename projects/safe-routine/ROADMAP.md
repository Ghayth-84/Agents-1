# SafeRoutine — Roadmap (owner decisions not built yet)

## Field money + accounting connection (owner decision, Dec 2026: option A)
SafeRoutine does **not** become full bookkeeping/accounting software. A licensed accountant keeps the
real books in the company's accounting software.

Build inside the app ("field money"):
- Quotes and invoices from jobs (labour, parts, HST, company HST number on the invoice).
- Payments received (cash, card, e-transfer) and unpaid invoices.
- Expenses and receipts (partly exists).
- Simple reports: money in, unpaid, job profit.

Connect out:
- Export (CSV) first; later a direct connection to QuickBooks Online, Sage 50 Canada or Xero.

Open questions for later:
- Which accounting software the first customers use.
- HST wording/rules on invoices: confirm with an accountant (not guessed).
- Online card payments need a payment provider and a real server.

## Ideas taken from ServiceBox research (owner: yes, Dec 2026) — build after trade paths
1. Maintenance agreements: yearly service contracts that create visits automatically and remind before they end.
2. Recurring jobs: repeat visits (e.g. every 6 months) that land on the calendar or the Unassigned tray.
3. (Field money + accounting connection — see above.)
4. Timesheets: check in / check out per job; hours for payroll (export).
5. "On my way" message to the customer. Without a server: open the phone's SMS/email app with the message filled in. Automatic sending needs an SMS/email service + server later.
6. More than one technician per job (e.g. G2 + G3 helper; fits R32 supervision).
7. Custom checklists per appliance type, built by the owner (e.g. "boiler annual check").

Not now: customer portal with online payments (needs server + payment provider), live GPS tracking (privacy), full warehouse inventory (van stock covers the field), automatic assignment / route optimization.

## Gaps to beat ServiceBox (from 217 user reviews — see research_notes/.../servicebox_complaints.md)
Priority (repeated complaints; SafeRoutine status):
1. Full offline work — finish the whole job with no signal (ServiceBox 2026 offline is read-only). SafeRoutine: only red-tag/hazard drafts work offline today → build full offline queue.
2. Never lose data — auto-save every field. SafeRoutine: drafts kept on re-render, but no auto-save of all forms → build.
3. Real phone-first app, fast, stays logged in. SafeRoutine: phone-first frame done; real login + installable app (PWA) needed.
4. Clear dispatch board, one column per tech. SafeRoutine: done (calendar, round 15).
5. Fast materials entry. SafeRoutine: van suggestions exist → add quick-pick, barcode later.
6. Photos that always work (compression, retry, queue). SafeRoutine: compression done → add upload queue/retry.
7. Job + equipment history in the tech's hand. SafeRoutine: equipment passport exists → make it 1 tap from the job.
8. Audit trail + no deletes. SafeRoutine: done (history, audit log).
9. Simple owner dashboard / KPIs. SafeRoutine: reports exist → add a KPI home for owner.
10. Reliable search. SafeRoutine: palette search exists → test at scale.
Keep ServiceBox's strengths: easy to use, quote → job → invoice with no re-typing, timesheets from job time, accounting sync, Canadian taxes.

## Trade paths (R34)
- Gas: built.
- No-licence trades: building.
- Electrical / Plumbing: research done (TRADE-RULES-RESEARCH.md); rules need owner approval before building.

## Before publishing
See the checklist in CODE-RULES.md (code rules approval, open decisions, Terms of Use + lawyer, real login/server).
