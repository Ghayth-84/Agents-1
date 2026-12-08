#!/usr/bin/env node
/* SafeRoutine build: joins src/ back into the single file index.html.
 *
 *   node build.js               write index.html (next to this file)
 *   node build.js --out <file>  write to another file instead
 *   node build.js --check       build in memory only; exit 1 if index.html is different
 *
 * How it works: src/template.html is the page with every <style> / <script> body taken out.
 * Each body is replaced by one or more placeholder lines of the form
 *     <!-- @include js/04-job-detail/01-job-page-status.js -->
 * (path relative to src/). Several placeholder lines in a row make ONE block: the build puts
 * the files' bytes there one after the other, in the order listed, exactly as they are:
 * no minify, no wrapping, no separator, no change of line endings. Each src file ends with a
 * newline, so the next part starts on a new line and the closing </script> or </style> stays
 * on its own line.
 *
 * Safety checks (the build stops with a message):
 *  - an include path that leaves src/, a missing file, a file included twice, an empty file,
 *    a file that does not end with a newline;
 *  - a .js file outside a <script> block or a .css file outside a <style> block, or a block
 *    that mixes .js and .css;
 *  - "</script" inside a joined JS block, or "</style" inside a joined CSS block;
 *  - a .js / .css file anywhere under src/js or src/styles that is not included;
 *  - a part folder (e.g. js/04-job-detail/) whose files are not all listed together in ONE
 *    block, in name order (01-, 02-, ...);
 *  - a placeholder line with the wrong format.
 * No npm packages are needed.
 */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const SRC = path.join(ROOT, "src");
const TEMPLATE = path.join(SRC, "template.html");
const TARGET = path.join(ROOT, "index.html");
const ONE_LINE = /^<!-- @include ([^\s]+) -->\n/gm;
// One block = one or more placeholder lines in a row.
const BLOCK = /^(?:<!-- @include [^\s]+ -->\n)+/gm;
const SOURCE_DIRS = ["js", "styles"];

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

/* All .js / .css files under src/js and src/styles, as paths relative to src/ with "/". */
function sourceFiles() {
  const out = [];
  const walk = (rel) => {
    const abs = path.join(SRC, rel);
    for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
      const r = rel + "/" + ent.name;
      if (ent.isDirectory()) walk(r);
      else if (/\.(js|css)$/.test(ent.name)) out.push(r);
    }
  };
  for (const dir of SOURCE_DIRS) if (fs.existsSync(path.join(SRC, dir))) walk(dir);
  return out;
}

function lineOf(text, offset) {
  let n = 1;
  for (let i = 0; i < offset; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

function build() {
  if (!fs.existsSync(TEMPLATE)) fail("missing " + path.relative(ROOT, TEMPLATE));
  const template = fs.readFileSync(TEMPLATE, "utf8");
  const used = new Set();
  const blockOf = new Map(); // rel -> block number (for the part-folder check)
  const order = [];          // every included rel, in page order
  let blockNo = 0;

  const html = template.replace(BLOCK, (block, offset) => {
    blockNo++;
    const where = "src/template.html line " + lineOf(template, offset);
    const rels = [];
    block.replace(ONE_LINE, (_, rel) => { rels.push(rel); return ""; });

    // The block must sit directly inside <script>...</script> or <style>...</style>.
    const before = template.slice(0, offset);
    const after = template.slice(offset + block.length);
    let kind = null;
    if (/<script>\n$/.test(before) && /^<\/script>/.test(after)) kind = "js";
    else if (/<style>\n$/.test(before) && /^<\/style>/.test(after)) kind = "css";
    else fail(where + ": placeholder lines must be directly between a '<script>' line and '</script>', or a '<style>' line and '</style>'");

    let body = "";
    for (const rel of rels) {
      const file = path.resolve(SRC, rel);
      if (!file.startsWith(SRC + path.sep)) fail("include path leaves src/: " + rel);
      if (!rel.endsWith("." + kind)) fail(where + ": src/" + rel + " is in a <" + (kind === "js" ? "script" : "style") + "> block, but only ." + kind + " files may be there");
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) fail("include not found: src/" + rel);
      if (used.has(rel)) fail("file included twice: src/" + rel);
      used.add(rel);
      blockOf.set(rel, blockNo);
      order.push(rel);
      const part = fs.readFileSync(file, "utf8");
      if (!part.length) fail("src/" + rel + " is empty (delete it and its placeholder line instead)");
      if (!part.endsWith("\n")) fail("src/" + rel + " must end with a newline");
      body += part; // parts are joined directly: nothing added, nothing removed
    }
    // A closing tag inside a body would end the block early in the browser. The check runs on
    // the joined block. (A tag cannot be cut across two parts, because every part ends with a
    // newline, but the joined check costs nothing and names the part that has it.)
    const tag = kind === "js" ? /<\/script/i : /<\/style/i;
    if (tag.test(body)) {
      const bad = rels.find((r) => tag.test(fs.readFileSync(path.resolve(SRC, r), "utf8")));
      fail((bad ? "src/" + bad : "the block at " + where) +
        " contains " + (kind === "js" ? "</script" : "</style") + " — this would break the page");
    }
    return body;
  });

  // Any "@include" left after the replace is a placeholder with the wrong format.
  if (/@include/.test(template.replace(BLOCK, ""))) {
    fail("a placeholder line in src/template.html has the wrong format (must be exactly '<!-- @include <path> -->' on its own line)");
  }

  // Every .js / .css file in src/js and src/styles (sub-folders too) must be used,
  // so a new file is not silently left out.
  const all = sourceFiles();
  for (const rel of all) {
    if (!used.has(rel)) fail("src/" + rel + " is not included in src/template.html");
  }

  // Part folders: all the files of one folder are listed together, in ONE block, in name order.
  const folders = new Map();
  for (const rel of all) {
    const dir = rel.slice(0, rel.lastIndexOf("/"));
    if (SOURCE_DIRS.includes(dir)) continue; // top-level files are not parts
    if (!folders.has(dir)) folders.set(dir, []);
    folders.get(dir).push(rel);
  }
  for (const [dir, files] of folders) {
    const want = files.slice().sort();
    const first = order.indexOf(want[0]);
    const got = order.slice(first, first + want.length);
    const sameBlock = want.every((r) => blockOf.get(r) === blockOf.get(want[0]));
    if (!sameBlock || got.join("\n") !== want.join("\n")) {
      fail("the parts in src/" + dir + "/ must be listed together in one block, in name order:\n  " +
        want.map((r) => "<!-- @include " + r + " -->").join("\n  "));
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
