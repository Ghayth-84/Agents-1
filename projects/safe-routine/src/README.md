# SafeRoutine source files

`index.html` (one level up) is **built** from the files in this folder.

**Edit files in `src/`, then run `node build.js`. Never edit `index.html` by hand.
CI fails if `index.html` is not rebuilt.**

```
cd projects/safe-routine
node build.js            # writes index.html from src/
node build.js --check    # changes nothing; exit 1 if index.html is not the same as a fresh build
node build.js --out x.html   # write somewhere else (for a test)
```

Commit the changed `src/` files **and** the rebuilt `index.html` together.

## What is in here

| File / folder | What it is |
|---|---|
| `template.html` | The page without the CSS and JS bodies (head, fonts, the qrcode CDN script, the app's HTML frame). |
| `styles/app/` | The one `<style>` block, in 3 parts: `01-base.css`, `02-screens.css`, `03-calendar-overlays-responsive.css`. |
| `js/01-…` to `js/13-…` | The 13 inline `<script>` blocks, in page order. A small block is one file (`js/02-navigation.js`). A big block is a **folder of parts** (`js/04-job-detail/`). |

The 13 script blocks:

```
js/01-core-data/                         one <script> block, 5 parts
  01-icons-constants-util.js               icons, constants, small helpers
  02-data-layer.js                         reading / writing the database
  03-offline-drafts.js                     offline work round 1: online-only buttons, phone store, form drafts
  04-lookups-permissions-pause.js          lookups, who may do what, customer privacy, pause / resume helpers
  05-redtag-hazard-records-notifications.js  red tag + hazard report records, "new" badges, notifications
js/02-navigation.js
js/03-dashboards.js
js/04-job-detail/                        one <script> block, 7 parts
  01-job-page-status-flow.js               the job page, overview tiles, status steps, approve
  02-job-form-readings.js                  create / edit job form, readings
  03-addbar-notes-media-leak-materials.js  Add bar (photo/video/audio/file), notes, media, leak test, materials
  04-redtag-drafts-hazard-reports.js       red tag drafts on the phone, hazard reports, pending timeline lines
  05-safety-notices-hazard-cards-removal.js  failing safety lines (D9), safety notices (D12), hazard cards, who may remove a red tag
  06-redtag-page.js                        the step-by-step red tag page
  07-checklist-reminders-timeline-help.js  completion checklist, closing reminders (CR1), timeline, help request
js/05-equipment.js
js/06-knowledge.js
js/07-tasks-work-done/                   one <script> block, 2 parts
  01-tasks-work-done.js                    to-do tasks, work done log
  02-office-cancel.js                      office cancel with two-side confirmation
js/08-pause-resume.js
js/09-van-stock.js
js/10-modern-layer.js
js/11-calendar-teams/                    one <script> block, 3 parts
  01-scheduling-rules-save.js              dates, jobs, teams, the one scheduling check, saving a move
  02-calendar-screen-drag.js               the calendar screen, drag with mouse / finger
  03-move-form-supervision-settings.js     Move / Reassign form, supervision log, Settings → Teams and Company rules
js/12-projects.js                        Projects: list, New project form, project page (round P1)
js/12b-project-units.js                  Projects: "Add units" — many project jobs at once (round P3)
js/12c-project-actions.js                Projects: close, billing, reopen, inactive, move a job in / out (round P4)
js/13-preview-seed.js                    example data for preview mode; ends with boot(), so it must stay the LAST block
```

In `template.html`, each body is one or more placeholder lines, exactly:

```
<script>
<!-- @include js/04-job-detail/01-job-page-status-flow.js -->
<!-- @include js/04-job-detail/02-job-form-readings.js -->
...
</script>
```

The build puts the files' bytes there one after the other, in the order listed, with **nothing added
and nothing removed** (no minify, no wrapping, no separator). The parts of one folder are glued back
into one `<script>` block, so the page is the same as one big file.

**Important:** the parts are NOT separate programs. They are pieces of one script, cut only between
whole top-level functions or sections. Do not try to run or check one part alone, and do not move
code between parts in a way that changes the order of the code.

## How to add a new part file

1. Pick the folder of the block (for example `js/04-job-detail/`).
2. Make the new file with a number that puts it in the right place, for example
   `08-my-topic.js` (after `07-…`). The number order is the run order.
   To put code between two parts, cut it out of a part at a clean place (between two whole
   top-level functions) and give the new file a number between them (renumber the later files if needed).
3. Add one placeholder line for it in `template.html`, in the same block, in number order:
   `<!-- @include js/04-job-detail/08-my-topic.js -->`
4. Run `node build.js`, then `node build.js --check`. Commit `src/` and `index.html` together.

To split a one-file block (like `js/05-equipment.js`) into parts: make the folder `js/05-equipment/`,
move the code into `01-….js`, `02-….js`, … (cut only between whole top-level functions), delete
`js/05-equipment.js`, and replace its one placeholder line with one line per part.
Check that `index.html` did not change (`git diff --stat -- index.html` shows nothing) when you only moved code.

## Rules

- The scripts are **classic scripts** that share global names; the HTML uses inline `onclick`.
  Do not turn them into ES modules, do not wrap them, and keep the number order (it is the run order).
- Every file must end with a newline, and must not be empty (the build stops if not).
- A JS file must never contain `</script`, and a CSS file never `</style` (the build stops if so).
- A `.js` file goes only in a `<script>` block, a `.css` file only in the `<style>` block.
- Every `.js` / `.css` file under `js/` and `styles/` (folders too) must have a placeholder line in `template.html`, or the build stops.
- All parts of one folder must be listed together, in ONE block, in name order (`01-`, `02-`, …), or the build stops.
- Line endings are LF (Unix). Do not let an editor change them to CRLF — `--check` would fail.

## Server build (`server/`, step A2)

`template.html` has two **server slot** lines: `<!-- @server-slot head -->` (before the first app script) and
`<!-- @server-slot late -->` (before `13-preview-seed.js`). The default build (`node build.js`) replaces both with
nothing, so `index.html` stays byte-for-byte the same. Keep each slot line on its own line, outside any `<script>` /
`<style>` block, and only once.

`node build.js --server [--target emu|staging|prod] [--out file]` (default target `emu`, default out
`dist/saferoutine-server.html`, git-ignored) fills the slots from `src/server/` (the paths below are inside `src/`):

- `server/vendor.json` — the Firebase compat SDK files (version + SHA-256 each). They are read from
  `../server/node_modules/firebase/` (run `npm ci` in `server/`); a different version or hash stops the build.
- `server/config/<target>.json` — the Firebase web config. Only `emu` may hold emulator hosts and a `demo-` project;
  `staging` / `prod` refuse both (and any localhost address). There is no staging / prod file yet (no Firebase account).
- `server/js/head/NN-name.js` — the adapter (`window.SRS`), loaded before the app.
- `server/js/late/NN-name.js` — loaded after the app; it replaces app functions. Each such file starts with
  `// @overrides: name1, name2` and every name must be a `function name(` in the app, or the build stops.

The same file rules as above apply to these files (not empty, newline at the end, LF, no `</script`).
Server tests: `tests/server/` (`node run.js --unit` without emulators; the full run inside the app-test emulators,
see `server/README.md`).
