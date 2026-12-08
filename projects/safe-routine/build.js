#!/usr/bin/env node
/* SafeRoutine build: joins src/ back into the single file index.html.
 *
 *   node build.js               write index.html (next to this file)
 *   node build.js --out <file>  write to another file instead
 *   node build.js --check       build in memory only; exit 1 if index.html is different
 *
 * How it works: src/template.html is the page with every <style> / <script> body taken out.
 * Each body is replaced by one line of the form
 *     <!-- @include js/01-core-data.js -->
 * (path relative to src/). The build puts the file's bytes there exactly as they are:
 * no minify, no wrapping, no change of line endings. Each src file ends with a newline,
 * so the closing </script> or </style> stays on its own line.
 * No npm packages are needed.
 */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const SRC = path.join(ROOT, "src");
const TEMPLATE = path.join(SRC, "template.html");
const TARGET = path.join(ROOT, "index.html");
const INCLUDE = /^<!-- @include ([^\s]+) -->\n/gm;

function fail(msg, code = 2) {
  console.error("build.js: " + msg);
  process.exit(code);
}

function parseArgs(argv) {
  const a = { check: false, out: TARGET };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--check") a.check = true;
    else if (argv[i] === "--out") {
      if (!argv[i + 1]) fail("--out needs a file name");
      a.out = path.resolve(argv[++i]);
    } else if (argv[i] === "-h" || argv[i] === "--help") {
      console.log("Usage: node build.js [--check] [--out <file>]");
      process.exit(0);
    } else fail("unknown option: " + argv[i]);
  }
  return a;
}

function build() {
  if (!fs.existsSync(TEMPLATE)) fail("missing " + path.relative(ROOT, TEMPLATE));
  const template = fs.readFileSync(TEMPLATE, "utf8");
  const used = new Set();
  const html = template.replace(INCLUDE, (_, rel) => {
    const file = path.resolve(SRC, rel);
    if (!file.startsWith(SRC + path.sep)) fail("include path leaves src/: " + rel);
    if (!fs.existsSync(file)) fail("include not found: src/" + rel);
    if (used.has(rel)) fail("file included twice: src/" + rel);
    used.add(rel);
    const body = fs.readFileSync(file, "utf8");
    // A closing tag inside a body would end the block early in the browser.
    if (rel.endsWith(".js") && /<\/script/i.test(body)) fail("src/" + rel + " contains </script — this would break the page");
    if (rel.endsWith(".css") && /<\/style/i.test(body)) fail("src/" + rel + " contains </style — this would break the page");
    if (body.length && !body.endsWith("\n")) fail("src/" + rel + " must end with a newline");
    return body;
  });
  // Any "@include" left after the replace is a placeholder with the wrong format.
  if (/@include/.test(template.replace(INCLUDE, ""))) {
    fail("a placeholder line in src/template.html has the wrong format (must be exactly '<!-- @include <path> -->' on its own line)");
  }
  // Every .js / .css file in src/ must be used, so a new file is not silently left out.
  for (const dir of ["js", "styles"]) {
    const d = path.join(SRC, dir);
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d)) {
      const rel = dir + "/" + f;
      if (/\.(js|css)$/.test(f) && !used.has(rel)) fail("src/" + rel + " is not included in src/template.html");
    }
  }
  return Buffer.from(html, "utf8");
}

function firstDiff(a, b) {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i++;
  let line = 1;
  for (let k = 0; k < i; k++) if (b[k] === 10) line++;
  return { offset: i, line };
}

const args = parseArgs(process.argv.slice(2));
const out = build();

if (args.check) {
  if (!fs.existsSync(TARGET)) fail("index.html not found", 1);
  const cur = fs.readFileSync(TARGET);
  if (Buffer.compare(cur, out) === 0) {
    console.log("build.js --check: OK, index.html matches src/ (" + out.length + " bytes)");
    process.exit(0);
  }
  const d = firstDiff(out, cur);
  console.error(
    "build.js --check: FAILED. index.html is not the same as a fresh build from src/.\n" +
    "  First difference at byte " + d.offset + " (index.html line " + d.line + "); sizes: built " + out.length + ", index.html " + cur.length + ".\n" +
    "  Fix: edit the files in src/, then run `node build.js` and commit index.html too.\n" +
    "  Never edit index.html by hand."
  );
  process.exit(1);
}

fs.writeFileSync(args.out, out);
console.log("build.js: wrote " + path.relative(process.cwd(), args.out) + " (" + out.length + " bytes)");
