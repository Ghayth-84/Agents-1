# Calendar UX and implementation patterns for a multi-technician dispatch calendar (single-file HTML/JS, phone + desktop)

Research notes, 2026-12-04. Important limit: in this cloud session the hosts www.w3.org, fullcalendar.io and support.google.com could NOT be fetched (blocked by the network). Facts about those pages come from search-engine summaries of them, not from reading the full page. github.com could be fetched. Search snippets are marked where they may be secondary or old.

## 1. Google Calendar interaction patterns (views, create/move/resize, now line, shortcuts, navigation, overlap)

### Takeaway
Google Calendar's official help confirms keyboard shortcuts (turned on in Settings, list shown with "?") and keyboard navigation (j/n next range, c create, e edit, r refresh). I could not get current official Google sources for drag-resize, now line or overlap layout; the sources found are third-party and partly old (2017).

### Cited Findings
- Keyboard shortcuts must first be turned on in Settings; after that, typing "?" (Shift + /) shows the full list — [Google Calendar Help: Use keyboard shortcuts](https://support.google.com/calendar/answer/37034?hl=en) (via search summary; page could not be fetched).
- Google's screen-reader help gives another route: Ctrl + / (Windows/ChromeOS) or Cmd + / (Mac), or tab to the "Keyboard shortcuts" button — [Use Google Calendar with a screen reader](https://support.google.com/accessibility/answer/6101541?hl=en).
- Shortcuts include: c = create event, e = edit event, j or n = next date range, r = refresh — [Google Calendar Help](https://support.google.com/calendar/answer/37034?hl=en); [Google accessibility help](https://support.google.com/accessibility/answer/6101541?hl=en).
- View shortcuts "1 or d = Day view" (and other number/letter keys for views) are reported by a third-party IT helpdesk, not confirmed from Google's page here — [Teton Science Schools IT helpdesk](https://it-helpdesk.tetonscience.org/support/solutions/articles/5000713747-keyboard-shortcuts-for-google-calendar). Third-party lists don't always agree; the in-app "?" overlay is the reliable reference.
- Shortcuts only work on a computer (not on phones) — [Google Calendar Help](https://support.google.com/calendar/answer/37034?hl=en) (via search summary).
- Android (2017 report): hold an event and drag up/down to change its start time; works in Day, 3-Day and Week views but not in Month or Schedule view; snaps in 15-minute steps — [9to5Google, 2017](https://9to5google.com/2017/07/19/google-calendar-android-quick-time-edit-gesture/). Old; may have changed.
- Overlapping events: Google Calendar draws side-by-side events narrower than the full day column and leaves a gap so the empty part of the column stays clickable to create a new event — [Zoho community post](https://help.zoho.com/portal/es/community/topic/can%27t-create-concurrent-events-visually); [Chrome extension "Google Calendar Event Width Fix"](https://chromewebstore.google.com/detail/google-calendar-event-wid/nmmiohlcbgnilgbadplcajpnafeodnlg) (third-party descriptions).
- Library equivalents of the overlap rule: FullCalendar has an `eventOverlap` option to allow/forbid events overlapping while dragging/resizing — [FullCalendar docs: eventOverlap](https://fullcalendar.io/docs/eventOverlap).

### Inferences
- The well-known Google Calendar desktop patterns (click-and-drag on empty grid to create, drag event body to move, drag bottom edge to resize, red "now" line in Day/Week, mini-month navigator in the side panel, all-day row above the time grid, Day/Week/Month/Year/Schedule/4-days views, "Today" button plus prev/next arrows) are widely known, but I did NOT get an official source for each in this session. Treat them as common knowledge to be checked in the real product, not as cited facts.
- For a dispatch app, copying Google's keyboard model (c / e / j-k or n-p / t for today / ? for help) gives office staff a familiar feel on desktop at low cost.
- Leaving a strip of empty column next to overlapping jobs (Google's narrower-box trick) keeps "tap empty space to create" usable even in busy columns.

### Gaps
- No official, current Google source fetched for: drag-to-create, bottom-edge resize, now line, mini-month, all-day row, Schedule (agenda) view behaviour, infinite navigation. support.google.com was blocked.
- Exact overlap-layout algorithm Google uses is not public in any source found.

## 2. Resource / timeline views (one row or column per technician)

### Takeaway
Two standard layouts exist: "resource time grid" (one column per person, time runs down — like Google Day view split by person) and "resource timeline" (one row per person, time runs across, scroll sideways). Open-source EventCalendar (vkurko, MIT) has both; in FullCalendar both are premium (paid).

### Cited Findings
- EventCalendar (vkurko) views: ResourceTimeGrid (`resourceTimeGridDay`, `resourceTimeGridWeek`) = time columns grouped by resource; option `datesAboveResources` flips grouping so days sit above resources. ResourceTimeline (`resourceTimelineDay/Week/Month/Year`) = rows per resource; `eventOrderStrict`, `columnWidth` options. Also dayGrid, list, timeGrid views — [GitHub vkurko/calendar README](https://github.com/vkurko/calendar).
- FullCalendar marks `/resource-timegrid`, `/timeline` and `/resource-timeline` plugins as premium; `daygrid` and `timegrid` are standard (free) — [FullCalendar Plugin Index](https://fullcalendar.io/docs/plugin-index) (via search summary); [FullCalendar Timeline View docs](https://fullcalendar.io/docs/timeline-view.md).
- Schedule-X's "resource scheduler" is a premium feature that "requires an active license" — [Schedule-X docs: resource scheduler](https://schedule-x.dev/docs/calendar/resource-scheduler).
- Toast UI Calendar offers daily, weekly, monthly and 2-week views; no timeline/resource view is mentioned — [GitHub nhn/tui.calendar](https://github.com/nhn/tui.calendar).

### Inferences
- Phone: a resource column per technician does not fit more than ~2–3 columns at phone width. Practical options: (a) resource timeline (rows per tech, horizontal scroll, sticky tech-name column and sticky hour header), or (b) one technician at a time with a tech picker / swipe, plus a compact "all techs" day list. This is a design decision for the owner.
- Desktop: resource time grid (columns) feels most like Google Calendar; a week-by-tech view needs `datesAboveResources`-style grouping or a timeline.
- Sticky headers can be done in plain CSS with `position: sticky` on the time header row and the resource name column inside one scroll container (common practice; not separately sourced here).

### Gaps
- No source fetched about how many resources these libraries handle well, or about zoom-level UX research for timelines.

## 3. Mobile / touch drag: long-press, scroll conflict, auto-scroll, snapping, haptics, accessible alternative (WCAG 2.5.7)

### Takeaway
On touch, the browser must decide at touch start whether a gesture is a scroll, so drag must be started by a long-press or a drag handle, with `touch-action` set on the handle / during drag only. WCAG 2.2 SC 2.5.7 (Level AA) requires every drag action to also be possible with simple taps/clicks (e.g. a "Move to…" form or tap-start-then-tap-end), unless dragging is essential.

### Cited Findings
- WCAG 2.2 SC 2.5.7 Dragging Movements, Level AA: all functionality that uses a dragging movement can be achieved by a single pointer without dragging, unless dragging is essential or the function is determined by the user agent — [W3C Understanding 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements); [DAISY KB](https://kb.daisy.org/publishing/docs/conformance/wcag/dragging-movements.html).
- Acceptable alternatives: two separate taps/clicks to set start and end points; a text input can also be an acceptable alternative to dragging — [W3C Understanding 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements) (via search summary); [W3C Technique G219](https://www.w3.org/WAI/WCAG22/Techniques/general/G219).
- Failure F108: e.g. list re-ordering with no single-pointer way to do the same thing — [W3C Failure F108](https://www.w3.org/WAI/WCAG22/Techniques/failures/F108.html).
- Rationale: some people cannot drag precisely; keyboard and assistive-tech users are also affected — [W3C Understanding 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements).
- `touch-action` tells the browser before listeners run which gestures it should handle; changing `touch-action` after a gesture has started has no effect on that gesture — [MDN: touch-action](https://developer.mozilla.org/Web/CSS/touch-action).
- `touch-action: none` on a whole area is the simplest fix but stops scrolling there — [Red Blob Games](https://redblobgames.com/making-of/draggable).
- A small explicit drag handle with `touch-action: none` lets the rest of the item keep native scrolling; long-press-to-drag is common but users may not expect it — [DragDoll tips and tricks](https://niklasramo.github.io/dragdoll/tips-and-tricks).
- You cannot delay `preventDefault()` because the browser must decide immediately whether to scroll; one developer added an explicit drag button per item — [GSAP forum](https://gsap.com/community/forums/topic/17799-long-pressed-and-then-drag-does-not-work-for-touch/).
- Pointer Events work for mouse and touch and give `setPointerCapture`; one developer had to set `touch-action: none` on the list during the drag so the pointer was not cancelled by a detected touch gesture — [DEV: From-scratch drag and drop pitfalls](https://dev.to/randomengy/from-scratch-drag-and-drop-pitfalls-with-scroll-anchoring-and-touch-gestures-3299); [MDN Pointer events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events).
- Long press can trigger text selection/callout; `user-select` can suppress it — [web.dev: Add touch to your site](https://web.dev/articles/add-touch-to-your-site?hl=en).
- EventCalendar implements these ideas as options: `eventLongPressDelay` / `longPressDelay` (hold time before drag/resize on touch), `selectLongPressDelay`, `eventDragMinDistance` (default 5 px before drag starts), `dragScroll` (auto-scroll near edges, default true), `dragConstraint` — [GitHub vkurko/calendar](https://github.com/vkurko/calendar).
- NN/g: drag-and-drop interactions split into moving and resizing, each needs its own micro-interaction design; obvious signifiers are hard; on mobile, using menus to move an item can be less error-prone than drag-and-drop — [NN/g: Drag–and–Drop](https://www.nngroup.com/articles/drag-drop/) (via partial search excerpt).
- Apple HIG: provide other ways to do the same things because drag-and-drop can be hard for some people — [Apple HIG: Drag and drop](https://developer.apple.com/design/human-interface-guidelines/drag-and-drop.md).
- SAP Fiori: hover-only drag handles do not work on touch screens — [SAP Fiori Drag and Drop](https://www.sap.com/design-system/fiori-design-web/v1-148/foundations/interaction/drag-and-drop-overview).
- 15-minute snapping on Google Calendar Android drag (2017) — [9to5Google](https://9to5google.com/2017/07/19/google-calendar-android-quick-time-edit-gesture/).

### Inferences
- Recommended pattern: tap a job = open details sheet with "Move / Reassign" (tech + date + time fields) = the WCAG 2.5.7 alternative and the main phone path; long-press (~300–500 ms, a value to tune) starts drag; while dragging set `touch-action: none` on the grid, capture the pointer, auto-scroll when within ~40 px of the scroll-container edge, snap to 15 min (configurable 15/30).
- Haptics: `navigator.vibrate()` exists on Android Chrome but is NOT supported on iOS Safari (my knowledge, not sourced in this session) — use it only as a bonus.
- Keyboard: arrow keys to move a focused job ±15 min / to next technician would also satisfy keyboard users (SC 2.1.1), but the form path alone satisfies 2.5.7.

### Gaps
- Could not fetch the full W3C page (blocked), so exact normative wording is from summaries.
- No research found giving an ideal long-press delay value or auto-scroll speed.
- No sourced data on haptic feedback support in browsers in this session.

## 4. Conflict feedback while dragging, undo, optimistic save with rollback

### Takeaway
Libraries support live constraint checks while dragging (FullCalendar `eventOverlap`, EventCalendar `dragConstraint`). I found no strong primary UX research specific to calendar conflict ghosts or undo toasts in this session; recommendations below are inferences.

### Cited Findings
- FullCalendar `eventOverlap` controls whether an event may be dragged/resized over other events — [FullCalendar docs: eventOverlap](https://fullcalendar.io/docs/eventOverlap).
- EventCalendar provides `dragConstraint` to limit where an event may be dropped — [GitHub vkurko/calendar](https://github.com/vkurko/calendar).
- MUI X Scheduler (React, not usable without a build step) documents drag interactions for its event calendar and timeline — [MUI X Scheduler drag interactions](https://mui.com/x/react-scheduler/drag-interactions) (reference only).

### Inferences
- While dragging: show a ghost at the snapped slot; colour it red with a short label ("Overlaps Ali 10:00–11:00") when it conflicts; decide with the owner whether a conflict blocks the drop or only warns (dispatchers sometimes double-book on purpose) — design decision.
- After drop: apply the change at once (optimistic), show a toast "Moved to Sam, 2:00 PM — Undo" for ~5–8 s; if the save fails, move the job back and show an error. Keep the previous state in memory to make undo and rollback the same code path.
- Avoid confirmation dialogs on every drop; undo is faster and less annoying (common UX practice; not sourced here).

### Gaps
- No NN/g or similar primary research fetched on undo vs confirm for calendars, or on conflict colour conventions.

## 5. Implementation options without a build step (native vs CDN libraries, licences, size, touch, resources)

### Takeaway
For a free, no-build, single-file app that needs per-technician views and touch drag, EventCalendar (vkurko, MIT, ~39 kB brotli, one CDN script + CSS, resource time grid + resource timeline included) is the strongest fit. FullCalendar's resource views need a paid commercial licence (from $480) for a for-profit company. Schedule-X puts drag-and-drop, drag-to-create and resource scheduler behind a paid licence. Toast UI Calendar is MIT but archived (Sep 2026) and has no resource view. Hand-written Pointer Events + CSS grid is possible but means building overlap layout, drag, resize, auto-scroll and accessibility yourself.

### Cited Findings
- **EventCalendar (vkurko):** MIT licence; standalone bundle includes all plugins, exposes `EventCalendar.create()` / `destroy()`; CDN `https://cdn.jsdelivr.net/npm/@event-calendar/build@5.22.0/dist/event-calendar.min.js` and `.../event-calendar.min.css` (docs recommend pinning the version); about 39 kB brotli, zero dependencies; "Inspired by FullCalendar, it implements similar options"; drag/resize need the Interaction plugin (in the bundle); touch options listed in section 3 — [GitHub vkurko/calendar](https://github.com/vkurko/calendar).
- **FullCalendar:** non-premium plugins and the main bundle are MIT; premium plugins (resource-timegrid, timeline, resource-timeline) are tri-licensed: commercial (paid), free non-commercial for registered non-profits, or GPLv3 for fully GPLv3-compliant open-source projects (key like `'GPL-My-Project-Is-Open-Source'`) — [FullCalendar License](https://fullcalendar.io/license); [schedulerLicenseKey](https://fullcalendar.io/docs/schedulerLicenseKey) (via search summary).
- For-profit companies using Premium commercially must buy a commercial licence; unlimited free evaluation but evaluation licence forbids commercial production use — [FullCalendar License](https://fullcalendar.io/license) (via search summary).
- FullCalendar Premium price: from $480, covers timeline and resource views, 1–10 developers, renewal discount 50% before expiry / 25% after — [FullCalendar Pricing](https://fullcalendar.io/premium) (via search summary). Whether this is one-time (perpetual) or yearly is unclear: [Fitgap](https://us.fitgap.com/products/018001/fullcalendar) says one-time; [Bubble plugin page](https://bubble.io/plugin/1788169839014x195626234316062720) says per developer per year. Conflict not resolved — check the official page.
- FullCalendar latest docs are now v7 (v6 marked "old release") — [legacy.fullcalendar.io v6 premium](https://legacy.fullcalendar.io/v6/premium); v6.1.21 resource-timegrid licence file on jsDelivr — [jsDelivr LICENSE.md](https://cdn.jsdelivr.net/npm/@fullcalendar/resource-timegrid@6.1.21/LICENSE.md).
- **Schedule-X:** core library MIT — [GitHub schedule-x](https://github.com/schedule-x/schedule-x). Drag-to-create is premium ("requires an active license"), installed from a private `@sx-premium` npm scope via `.npmrc` — [Schedule-X drag-to-create](https://schedule-x.dev/docs/calendar/plugins/drag-to-create). In v4, drag-and-drop and resize packages are no longer supported in the free version — [Schedule-X v4 blog](https://schedule-x.dev/blog/schedule-x-v4). Licence is one per project — [Schedule-X premium](https://schedule-x.dev/premium). Price not found.
- **Toast UI Calendar:** MIT; repository archived (read-only) on Sep 2, 2026; daily/weekly/monthly/2-week views; mouse drag and resize; no resource/timeline view mentioned; touch not mentioned — [GitHub nhn/tui.calendar](https://github.com/nhn/tui.calendar).
- **Native:** Pointer Events + `setPointerCapture` handle mouse and touch with one code path — [MDN Pointer events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events); scroll/drag conflicts must be handled with `touch-action` — [MDN touch-action](https://developer.mozilla.org/Web/CSS/touch-action).

### Inferences
- Schedule-X premium packages come from a private npm registry, so they are a poor fit for a "no build step, CDN only" app even before cost.
- Project note: CLAUDE.md says CDNs are blocked in the cloud test environment; any CDN library would have to be served locally in Playwright tests (same `page.route` approach used for three.js), or inlined into the single HTML file (EventCalendar ~39 kB brotli makes inlining realistic; check the MIT notice is kept).
- Native build is reasonable only if views are limited (e.g. day-by-technician + list). Main hidden costs: overlap column algorithm, DST-safe time maths, auto-scroll, keyboard support, and testing.

### Gaps
- Could not verify EventCalendar's latest version (README examples pin 5.22.0), its accessibility quality, or real touch behaviour on iOS — should be tested in the browser.
- Schedule-X premium price unknown.
- FullCalendar one-time vs annual licence conflict unresolved (fullcalendar.io blocked).

## 6. Performance with many events; time zones and DST pitfalls

### Takeaway
Store each job as local wall-clock time + IANA zone (e.g. America/Toronto), derive UTC for sorting/queries, and test DST change days (spring-forward 2:00–3:00 does not exist; fall-back 1:00–2:00 happens twice). I found no sourced benchmarks for calendar rendering performance in this session.

### Cited Findings
- Storing only UTC breaks recurring events at DST changes (a weekly 11 am meeting drifts by an hour); rule should be "each Monday at 11am" in a named zone — [IANA tz list](https://lists.iana.org/hyperkitty/list/tz@iana.org/message/RHFLBV6L5WUKX4RMMC7TYN4E4SVNI7TM/); [Mozilla bug 324804](https://bugzilla.mozilla.org/show_bug.cgi?id=324804).
- Store intended local time + location's timezone, derive UTC for sorting; recompute UTC when government DST rules change; Exchange/Outlook bug example where only UTC was kept — [Simon Willison, Nov 2024](https://simonwillison.net/2024/Nov/27/storing-times-for-human-events/).
- If tz rules change, events stored as absolute times appear to move — [IANA tz list](https://lists.iana.org/hyperkitty/list/tz@iana.org/message/VB3IQEYI5VICETQ27RTH5VDAGMHNSNMB/).
- Thunderbird day/week views placed events wrongly on DST transition days (both directions) — [Mozilla bug 1797693](https://bugzilla.mozilla.org/show_bug.cgi?id=1797693); a 2:00 AM event on spring-forward day does not exist — [Mozilla bug 1192546](https://bugzilla.mozilla.org/show_bug.cgi?id=1192546).

### Inferences
- In grid maths, never compute slot position as "ms since midnight / 3.6e6"; on DST days that is off by one hour. Use local hour/minute fields of the date, and build dates with `new Date(y, m, d, h, min)`.
- A small field-service company (one time zone, a few techs, maybe hundreds of jobs per week) is far from where performance becomes a problem; render only the visible date range and re-render one column on change. (Inference; no benchmark found.)
- `Temporal` API would make this easier, but browser support should be checked before relying on it (not verified in this session).

### Gaps
- No sourced numbers on DOM limits / virtualization thresholds for calendars.
- Did not verify current Temporal API browser support.
