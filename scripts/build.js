#!/usr/bin/env node
/**
 * Production sanity build for Wanderlust.
 *
 * The app is server-rendered with EJS and ships plain CSS/JS, so "building"
 * means proving that everything would load in production:
 *   1. Every server/client JavaScript file parses.
 *   2. Every EJS template (layouts, includes, pages) compiles.
 *   3. Required static assets and shared views exist.
 *   4. The stylesheet has balanced braces.
 */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const ejs = require("ejs");

const ROOT = path.resolve(__dirname, "..");
const SKIP_DIRS = new Set(["node_modules", ".git", "tmp", "uploads", "assets"]);
const JS_DIRS = ["controllers", "routes", "models", "utils", "services", "scripts", "public/js", "models/plugins"];

let failed = 0;
const fail = (msg) => { failed++; console.error("  ✗ " + msg); };
const ok = (msg) => console.log("  ✓ " + msg);

function walk(dir, filter, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, filter, out);
    else if (filter(full)) out.push(full);
  }
  return out;
}

console.log("\n[1/4] JavaScript syntax");
const jsFiles = new Set();
for (const f of fs.readdirSync(ROOT)) {
  if (f.endsWith(".js")) jsFiles.add(path.join(ROOT, f));
}
for (const d of JS_DIRS) {
  for (const f of walk(path.join(ROOT, d), (p) => p.endsWith(".js"))) jsFiles.add(f);
}
for (const file of Array.from(jsFiles).sort()) {
  try {
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } catch (err) {
    fail(`Syntax error in ${path.relative(ROOT, file)}: ${String(err.stderr || err.message).split("\n").slice(0, 4).join(" ")}`);
  }
}
if (!failed) ok(`${jsFiles.size} JavaScript files parse cleanly`);

console.log("\n[2/4] EJS template compile");
const viewFiles = walk(path.join(ROOT, "views"), (p) => p.endsWith(".ejs"));
let viewErrors = 0;
for (const file of viewFiles) {
  try {
    ejs.compile(fs.readFileSync(file, "utf8"), { filename: file, client: false, rmWhitespace: false });
  } catch (err) {
    viewErrors++;
    fail(`EJS compile error in ${path.relative(ROOT, file)}: ${err.message}`);
  }
}
if (!viewErrors) ok(`${viewFiles.length} EJS templates compile cleanly`);

console.log("\n[3/4] Required files");
const required = [
  "app.js",
  "views/layouts/boilerplate.ejs",
  "views/includes/navbar.ejs",
  "views/includes/footer.ejs",
  "views/includes/flash.ejs",
  "views/partials/listing-card.ejs",
  "views/partials/experience-card.ejs",
  "views/pages/home.ejs",
  "views/listings/index.ejs",
  "views/listings/show.ejs",
  "views/listings/new.ejs",
  "views/listings/edit.ejs",
  "views/users/login.ejs",
  "views/users/signup.ejs",
  "views/admin/dashboard.ejs",
  "views/error.ejs",
  "public/css/style.css",
  "public/css/rating.css",
  "public/js/script.js",
  "public/js/map.js"
];
for (const rel of required) {
  if (!fs.existsSync(path.join(ROOT, rel))) fail(`Missing required file: ${rel}`);
}
if (!failed) ok(`${required.length} required files present`);

console.log("\n[4/4] Stylesheet integrity");
const cssPath = path.join(ROOT, "public/css/style.css");
const css = fs.readFileSync(cssPath, "utf8");
const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(["'])(?:\\.|(?!\1)[^\\])*\1/g, "");
const open = (stripped.match(/{/g) || []).length;
const close = (stripped.match(/}/g) || []).length;
if (open !== close) fail(`Unbalanced CSS braces: ${open} "{" vs ${close} "}"`);
else ok(`style.css balanced (${open} rule blocks, ${(css.length / 1024).toFixed(1)} KB)`);

if (failed) {
  console.error(`\nBuild failed with ${failed} error(s).\n`);
  process.exit(1);
}
console.log("\n✓ Production build checks passed.\n");
