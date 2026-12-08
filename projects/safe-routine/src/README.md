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

| File | What it is |
|---|---|
| `template.html` | The page without the CSS and JS bodies (head, fonts, the qrcode CDN script, the app's HTML frame). |
| `styles/app.css` | The one `<style>` block. |
| `js/01-…js` to `js/12-…js` | The 12 inline `<script>` blocks, in page order. |

In `template.html`, each body is one placeholder line, exactly:

```
<!-- @include js/04-job-detail.js -->
```

The build puts that file's bytes there with no change (no minify, no wrapping).

## Rules

- The scripts are **classic scripts** that share global names; the HTML uses inline `onclick`.
  Do not turn them into ES modules, do not wrap them, and keep the number order (it is the run order).
- Every file must end with a newline (the build stops if not).
- A JS file must never contain `</script`, and the CSS file never `</style` (the build stops if so).
- A new `.js` / `.css` file must get its own placeholder line in `template.html`, or the build stops.
- Line endings are LF (Unix). Do not let an editor change them to CRLF — `--check` would fail.
