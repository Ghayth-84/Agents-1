#!/usr/bin/env node
/* SafeRoutine build: joins src/ back into the single file index.html.
 *
 *   node build.js               write index.html (next to this file)
 *   node build.js --out <file>  write to another file instead
 *   node build.js --check       build in memory only; exit 1 if index.html is different
 *   node build.js --server [--target emu|staging|prod] [--out <file>]
 *                               the SERVER build (Firebase): default target emu, default output
 *                               dist/saferoutine-server.html (git-ignored). See "Server build" below.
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
 *
 * Server build (step A2, A2-A5-PLAN.md "Shared design"): src/template.html has two slot lines,
 *     <!-- @server-slot head -->   (before the first app <script>)
 *     <!-- @server-slot late -->   (before the <script> of 13-preview-seed.js, which ends with boot();)
 * The DEFAULT build deletes each slot line (its newline too), so index.html stays byte-identical.
 * --server fills them: head = the Firebase compat SDK files listed in src/server/vendor.json (version and
 * SHA-256 checked, the last "//# sourceMappingURL" line removed), then `const SR_FIREBASE = {...}` from
 * src/server/config/<target>.json, then src/server/js/head/*.js; late = src/server/js/late/*.js (name order), then
 * (emu target only) src/server/js/emu/*.js: test-only hooks that never exist in a staging / prod build.
 * More checks (the build stops): a slot line missing, twice or in the wrong format; a config with an
 * emulator host outside the emu target (or the emu target without one); a vendor file with another version
 * or hash; "</script", "<script" or "<!--" in a server or vendor file; a server file that names, in an
 * "// @overrides: a, b" line, an app function that no longer exists ("function a(" in the app scripts).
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
// Server build (step A2).
const SLOT_LINE = /^<!-- @server-slot ([a-z]+) -->\n/gm;
const SLOT_NAMES = ["head", "late"];
const SLOT_MARK = (name) => "\u0000SR-SLOT:" + name + "\u0000\n"; // never in a template or src file (NUL)
const SERVER_SRC = path.join(SRC, "server");
const SERVER_TARGETS = ["emu", "staging", "prod"];
const SERVER_OUT = path.join(ROOT, "dist", "saferoutine-server.html");
const VENDOR_DIR = path.join(ROOT, "server", "node_modules");

function fail(msg, code = 2) {
  console.error("build.js: " + msg);
  process.exit(code);
}

function parseArgs(argv) {
  const a = { check: false, out: null, server: false, target: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--check") a.check = true;
    else if (argv[i] === "--server") a.server = true;
    else if (argv[i] === "--target") {
      if (!argv[i + 1]) fail("--target needs a name (" + SERVER_TARGETS.join(", ") + ")");
      a.target = argv[++i];
    } else if (argv[i] === "--out") {
      if (!argv[i + 1]) fail("--out needs a file name");
      a.out = path.resolve(argv[++i]);
    } else if (argv[i] === "-h" || argv[i] === "--help") {
      console.log("Usage: node build.js [--check] [--out <file>]\n       node build.js --server [--target emu|staging|prod] [--out <file>]");
      process.exit(0);
    } else fail("unknown option: " + argv[i]);
  }
  if (a.target !== null && !a.server) fail("--target is only for --server");
  if (a.server && a.check) fail("--check is only for the default build (index.html)");
  if (a.server && a.target === null) a.target = "emu";
  if (a.server && !SERVER_TARGETS.includes(a.target)) fail("unknown --target " + a.target + " (use " + SERVER_TARGETS.join(", ") + ")");
  if (!a.out) a.out = a.server ? SERVER_OUT : TARGET;
  if (a.server) serverOutOk(a.out);
  return a;
}
/* The real path of p (symlinks followed), also when p or some of its folders do not exist yet. */
function realish(p) {
  const rest = [];
  let cur = path.resolve(p);
  for (;;) {
    try { return path.join(fs.realpathSync(cur), ...rest); } catch (e) { /* not there yet */ }
    const up = path.dirname(cur);
    if (up === cur) return path.resolve(p);
    rest.unshift(path.basename(cur));
    cur = up;
  }
}
/* The server build may never land on index.html (also through a symlink, a hard link or another letter case) nor
   anywhere inside src/. */
function serverOutOk(out) {
  const real = realish(out), low = real.toLowerCase();
  const target = realish(TARGET), src = realish(SRC);
  if (low === target.toLowerCase() || path.basename(low) === "index.html")
    fail("the server build must never overwrite index.html (or any file named index.html)");
  if (low === src.toLowerCase() || low.startsWith(src.toLowerCase() + path.sep)) fail("the server build must not be written inside src/");
  try {
    const a = fs.statSync(real), b = fs.statSync(TARGET);
    if (a.ino === b.ino && a.dev === b.dev) fail("the server build must never overwrite index.html (same file)");
  } catch (e) { /* the out file does not exist yet */ }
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
  const template = slotMarks(fs.readFileSync(TEMPLATE, "utf8"));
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
  return html;
}

/* The slot lines (server build). Each name exactly once, own line, outside every script/style block. They are
   swapped for a NUL mark (same line count, so the line numbers in error messages stay right) and filled at the end. */
function slotMarks(template) {
  const seen = new Map();
  const out = template.replace(SLOT_LINE, (line, name, offset) => {
    const where = "src/template.html line " + lineOf(template, offset);
    if (!SLOT_NAMES.includes(name)) fail(where + ": unknown server slot '" + name + "' (known: " + SLOT_NAMES.join(", ") + ")");
    if (seen.has(name)) fail(where + ": server slot '" + name + "' is there twice (first at line " + seen.get(name) + ")");
    seen.set(name, lineOf(template, offset));
    const before = template.slice(0, offset);
    if ((before.match(/<script\b[^>]*>/gi) || []).length !== (before.match(/<\/script>/gi) || []).length ||
        (before.match(/<style\b[^>]*>/gi) || []).length !== (before.match(/<\/style>/gi) || []).length) {
      fail(where + ": a server slot line must be outside every <script> / <style> block");
    }
    return SLOT_MARK(name);
  });
  if (/@server-slot/.test(out)) fail("a server slot line in src/template.html has the wrong format (must be exactly '<!-- @server-slot <name> -->' on its own line)");
  for (const n of SLOT_NAMES) if (!seen.has(n)) fail("src/template.html has no '<!-- @server-slot " + n + " -->' line");
  if (out.includes("\u0000") && out.split("\u0000").length !== 1 + 2 * SLOT_NAMES.length) fail("src/template.html contains a NUL character");
  return out;
}
/* Fill the slots: fill = {head: text, late: text}; the default build passes "" for each (the line is removed). */
function fillSlots(html, fill) {
  let out = html;
  for (const n of SLOT_NAMES) {
    const parts = out.split(SLOT_MARK(n));
    if (parts.length !== 2) fail("server slot '" + n + "': expected once in the built page, found " + (parts.length - 1) + " (a src file must not contain a NUL character)");
    out = parts[0] + fill[n] + parts[1];
  }
  if (out.includes("\u0000")) fail("the built page contains a NUL character");
  return out;
}

/* ---------------- server build (step A2) ---------------- */
const sha256 = (buf) => require("crypto").createHash("sha256").update(buf).digest("hex");
const SCRIPT_BAD = [[/<\/script/i, "</script"], [/<script/i, "<script"], [/<!--/, "<!--"]];
function scriptSafe(text, what) {
  for (const [rx, name] of SCRIPT_BAD) if (rx.test(text)) fail(what + " contains " + name + " — this would break the page");
}
function readJson(file, what) {
  if (!fs.existsSync(file)) fail(what + " not found: " + path.relative(ROOT, file));
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { fail(what + " is not valid JSON: " + path.relative(ROOT, file) + " (" + e.message + ")"); }
}

/* src/server/vendor.json: {"package":"firebase","version":"13.5.0","files":[{"file":"firebase-app-compat.js","sha256":"…"},…]}
   Each file must be in server/node_modules/<package>/, the package version must be the pinned one, and each file's
   SHA-256 (of the file as installed) must match. The last line "//# sourceMappingURL=…" is removed (no .map file). */
function vendorScripts() {
  const v = readJson(path.join(SERVER_SRC, "vendor.json"), "src/server/vendor.json");
  if (typeof v.package !== "string" || !/^[a-z@][\w@/.-]*$/.test(v.package)) fail("src/server/vendor.json: bad 'package'");
  if (typeof v.version !== "string" || !/^\d+\.\d+\.\d+$/.test(v.version)) fail("src/server/vendor.json: bad 'version'");
  if (!Array.isArray(v.files) || !v.files.length) fail("src/server/vendor.json: 'files' must be a non-empty list");
  const dir = path.join(VENDOR_DIR, v.package);
  const pkg = readJson(path.join(dir, "package.json"), "the " + v.package + " package (run npm install in server/)");
  if (pkg.version !== v.version) fail("server/node_modules/" + v.package + " is version " + pkg.version + ", but src/server/vendor.json pins " + v.version + " (run npm install in server/, or update vendor.json and its hashes on purpose)");
  const seen = new Set();
  return v.files.map((f) => {
    if (!f || typeof f.file !== "string" || !/^[\w.-]+\.js$/.test(f.file)) fail("src/server/vendor.json: bad file name " + JSON.stringify(f && f.file));
    if (seen.has(f.file)) fail("src/server/vendor.json: " + f.file + " is listed twice");
    seen.add(f.file);
    if (typeof f.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(f.sha256)) fail("src/server/vendor.json: bad sha256 for " + f.file);
    const abs = path.join(dir, f.file);
    if (!fs.existsSync(abs)) fail("vendor file not found: " + path.relative(ROOT, abs));
    const buf = fs.readFileSync(abs);
    const got = sha256(buf);
    if (got !== f.sha256) fail("vendor file " + f.file + " has SHA-256 " + got + ", but src/server/vendor.json expects " + f.sha256);
    let text = buf.toString("utf8").replace(/\r\n/g, "\n");
    text = text.replace(/\n\/\/# sourceMappingURL=[^\n]*\n?$/, "\n");
    if (/sourceMappingURL/.test(text)) fail("vendor file " + f.file + ": a sourceMappingURL is left after removing the last line");
    if (!text.endsWith("\n")) text += "\n";
    scriptSafe(text, "vendor file " + f.file);
    return { name: f.file, text };
  });
}

/* src/server/config/<target>.json. Only the emu target may hold emulator hosts, and it must hold them (a demo- project).
   staging / prod: a real project, no "emu" key, and no emulator-looking host anywhere (target guard). */
const CONFIG_KEYS = ["apiKey", "authDomain", "projectId", "storageBucket", "appId", "messagingSenderId", "emu"];
const EMU_KEYS = ["firestore", "auth", "storage"];
const EMU_KEYS_OPT = ["functions"]; // optional (callable functions, step A3)
const EMU_HOST = /^(127\.0\.0\.1|localhost):\d{2,5}$/;
const EMU_LOOK = /localhost|127\.0\.0\.1|0\.0\.0\.0|\[?::1\]?|emulator/i;
function serverConfig(target) {
  const file = path.join(SERVER_SRC, "config", target + ".json");
  if (!fs.existsSync(file)) fail("no config for target '" + target + "': create src/server/config/" + target + ".json (" +
    (target === "emu" ? "the emulator settings" : "the Firebase web config of the " + target + " project; never emulator hosts") + ")");
  const c = readJson(file, "src/server/config/" + target + ".json");
  const where = "src/server/config/" + target + ".json";
  if (!c || typeof c !== "object" || Array.isArray(c)) fail(where + " must be an object");
  for (const k of Object.keys(c)) if (!CONFIG_KEYS.includes(k)) fail(where + ": unknown key '" + k + "' (allowed: " + CONFIG_KEYS.join(", ") + ")");
  for (const k of ["apiKey", "authDomain", "projectId", "storageBucket"]) if (typeof c[k] !== "string" || !c[k] || c[k].length > 200) fail(where + ": '" + k + "' must be a non-empty text");
  for (const k of ["appId", "messagingSenderId"]) if (k in c && (typeof c[k] !== "string" || c[k].length > 200)) fail(where + ": '" + k + "' must be text");
  if (!/^[a-z0-9-]{4,40}$/.test(c.projectId)) fail(where + ": bad projectId");
  if (target === "emu") {
    if (!c.projectId.startsWith("demo-")) fail(where + ": the emu target must use a demo- project id (a demo- project never reaches real Firebase)");
    if (!c.emu || typeof c.emu !== "object") fail(where + ": the emu target needs \"emu\": {firestore, auth, storage} (host:port)");
    for (const k of Object.keys(c.emu)) if (!EMU_KEYS.includes(k) && !EMU_KEYS_OPT.includes(k)) fail(where + ": unknown emu key '" + k + "'");
    for (const k of EMU_KEYS.concat(EMU_KEYS_OPT.filter((x) => x in c.emu))) if (typeof c.emu[k] !== "string" || !EMU_HOST.test(c.emu[k])) fail(where + ": emu." + k + " must be 127.0.0.1:<port> or localhost:<port>");
  } else {
    if ("emu" in c) fail(where + ": only the emu target may name emulator hosts (remove \"emu\")");
    if (c.projectId.startsWith("demo-")) fail(where + ": a " + target + " build must not use a demo- project id");
    for (const [k, val] of Object.entries(c)) if (EMU_LOOK.test(String(val))) fail(where + ": '" + k + "' looks like an emulator / local host; only the emu target may use one");
  }
  return Object.assign({ target }, c);
}

/* The .js files of src/server/js/<part>/ in name order (each non-empty, ending with a newline, script-safe). */
function serverParts(part, appHtml, optional) {
  const dir = path.join(SERVER_SRC, "js", part);
  if (!fs.existsSync(dir)) { if (optional) return ""; fail("missing folder src/server/js/" + part + "/"); }
  const names = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name);
  for (const n of names) if (!/^\d\d-[a-z0-9-]+\.js$/.test(n)) fail("src/server/js/" + part + "/" + n + ": server files are named NN-name.js");
  names.sort();
  if (!names.length && !optional) fail("src/server/js/" + part + "/ has no .js file");
  let body = "";
  for (const n of names) {
    const rel = "src/server/js/" + part + "/" + n;
    const text = fs.readFileSync(path.join(dir, n), "utf8");
    if (!text.length) fail(rel + " is empty");
    if (!text.endsWith("\n")) fail(rel + " must end with a newline");
    if (/\r/.test(text)) fail(rel + " must use LF line endings");
    scriptSafe(text, rel);
    // "// @overrides: boot, seedPreview": each named app function must still exist in the app scripts.
    for (const m of text.matchAll(/^\/\/ @overrides: (.+)$/gm)) {
      for (const fn of m[1].split(",").map((x) => x.trim()).filter(Boolean)) {
        if (!/^[A-Za-z_$][\w$]*$/.test(fn)) fail(rel + ": bad @overrides name '" + fn + "'");
        if (!new RegExp("\\bfunction\\s+" + fn.replace(/\$/g, "\\$") + "\\s*\\(").test(appHtml)) fail(rel + " overrides " + fn + "(), but the app no longer has 'function " + fn + "(' — check the override");
      }
    }
    body += text;
  }
  return body;
}

function serverFill(target, appHtml) {
  const cfg = serverConfig(target);
  const vendor = vendorScripts();
  const v = readJson(path.join(SERVER_SRC, "vendor.json"), "src/server/vendor.json");
  const cfgJs = "const SR_FIREBASE = " + JSON.stringify(cfg, null, 2) + ";\n";
  scriptSafe(cfgJs, "src/server/config/" + target + ".json");
  const head =
    "<!-- SafeRoutine SERVER build, target " + target + ". Firebase JS SDK " + v.version + " (compat), Apache License 2.0. -->\n" +
    vendor.map((f) => "<script>\n" + f.text + "</script>\n").join("") +
    "<script>\n" + cfgJs + serverParts("head", appHtml) + "</script>\n";
  // src/server/js/emu/: test-only hooks, in the emu build ONLY (never in a staging / prod build).
  const emuOnly = target === "emu" ? serverParts("emu", appHtml, true) : "";
  const late = "<script>\n" + serverParts("late", appHtml) + emuOnly + "</script>\n";
  return { head, late };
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
const built = build();
const out = Buffer.from(fillSlots(built, args.server ? serverFill(args.target, built) : { head: "", late: "" }), "utf8");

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

if (args.server) fs.mkdirSync(path.dirname(args.out), { recursive: true });
fs.writeFileSync(args.out, out);
console.log("build.js: wrote " + path.relative(process.cwd(), args.out) + " (" + out.length + " bytes" + (args.server ? ", server build, target " + args.target : "") + ")");
