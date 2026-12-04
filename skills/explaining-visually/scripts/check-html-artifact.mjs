#!/usr/bin/env node
// Check a self-contained HTML explainer against the Jarvis html-artifact sandbox:
//   CSP "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'"
//   inside <iframe sandbox="allow-scripts"> (opaque origin: no storage, cookies, modals, popups, forms).
// Static lint always runs. With --render, it also loads the page in headless Chrome inside the same
// sandbox + CSP and fails on console errors, CSP violations and uncaught exceptions.
//
// Usage:
//   node check-html-artifact.mjs page.html            # static lint only (no dependencies)
//   node check-html-artifact.mjs page.html --render   # needs puppeteer or puppeteer-core in the CURRENT dir
//                                                      # (set CHROME_PATH for puppeteer-core)
import { createRequire } from "node:module";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const MAX_BYTES = 2 * 1024 * 1024; // daemon ARTIFACT_MAX_BYTES
const CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'";

const RULES = [
  { level: "error", re: /<script[^>]+\bsrc\s*=/i, msg: "external <script src>: inline the code" },
  { level: "error", re: /<link[^>]+rel\s*=\s*["']?stylesheet/i, msg: "external stylesheet: inline it in <style>" },
  { level: "error", re: /@import\s/i, msg: "CSS @import is blocked" },
  { level: "error", re: /@font-face/i, msg: "web fonts are blocked (no font-src): use a system font stack" },
  { level: "error", re: /url\(\s*["']?(?!data:|#)[a-z]+:/i, msg: "CSS url() to a non-data URL is blocked" },
  { level: "error", re: /<(img|source|video|audio|iframe|embed|object)[^>]+\bsrc\s*=\s*["']?(?!data:)/i, msg: "media src must be a data: URL (or inline SVG)" },
  { level: "error", re: /\b(fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(/, msg: "network APIs are blocked (connect-src 'none'): inline the data" },
  { level: "error", re: /\b(localStorage|sessionStorage|indexedDB)\b|document\.cookie/, msg: "storage/cookies throw in an opaque-origin sandbox: keep state in JS variables" },
  { level: "error", re: /\b(alert|confirm|prompt)\s*\(/, msg: "modal dialogs are blocked in the sandbox: render messages in the page" },
  { level: "error", re: /window\.open\s*\(/, msg: "popups are blocked in the sandbox" },
  { level: "warn", re: /<form\b/i, msg: "form submission is blocked in the sandbox: handle input with JS events" },
  { level: "warn", re: /<a[^>]+href\s*=\s*["']?https?:/i, msg: "external links cannot open from the sandbox (no allow-popups): show the URL as text" },
];

function lint(html) {
  const issues = RULES.filter((r) => r.re.test(html)).map((r) => ({ level: r.level, msg: r.msg }));
  if (!/<meta[^>]+name\s*=\s*["']?viewport/i.test(html)) issues.push({ level: "warn", msg: "no viewport meta: the page will render zoomed out on phones" });
  if (!/prefers-color-scheme/i.test(html)) issues.push({ level: "warn", msg: "no prefers-color-scheme styles: the iframe follows the OS theme; support dark mode" });
  if (!/<title>/i.test(html)) issues.push({ level: "warn", msg: "no <title>" });
  return issues;
}

async function render(html) {
  const require = createRequire(join(process.cwd(), "noop.js"));
  let puppeteer;
  for (const name of ["puppeteer", "puppeteer-core"]) {
    try {
      puppeteer = require(name);
      break;
    } catch {
      /* try the next one */
    }
  }
  if (!puppeteer) throw new Error(`--render needs puppeteer or puppeteer-core installed in ${process.cwd()}`);
  const browser = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox"] });
  const problems = [];
  try {
    const page = await browser.newPage();
    page.on("console", (m) => m.type() === "error" && problems.push(`console: ${m.text()}`));
    page.on("pageerror", (e) => problems.push(`exception: ${e.message}`));
    page.on("requestfailed", (r) => problems.push(`blocked request: ${r.url()}`));
    const srcdoc = `<meta http-equiv="Content-Security-Policy" content="${CSP}">${html}`;
    await page.setContent("<!doctype html><title>host</title><iframe sandbox=\"allow-scripts\" style=\"width:390px;height:844px;border:0\"></iframe>");
    await page.$eval("iframe", (el, doc) => { el.srcdoc = doc; }, srcdoc);
    await new Promise((r) => setTimeout(r, 1500));
    const frame = page.frames().find((f) => f !== page.mainFrame());
    const width = frame ? await frame.evaluate(() => document.documentElement.scrollWidth) : 0;
    if (width > 390) problems.push(`horizontal overflow at phone width: content is ${width}px wide in a 390px frame`);
  } finally {
    await browser.close();
  }
  return problems;
}

const [file, flag] = process.argv.slice(2);
if (!file) {
  console.error("usage: node check-html-artifact.mjs page.html [--render]");
  process.exit(2);
}
const html = readFileSync(file, "utf8");
const issues = lint(html);
const bytes = statSync(file).size;
if (bytes > MAX_BYTES) issues.push({ level: "error", msg: `file is ${bytes} bytes; artifacts are capped at ${MAX_BYTES}` });
if (flag === "--render") {
  try {
    for (const p of await render(html)) issues.push({ level: "error", msg: p });
  } catch (err) {
    issues.push({ level: "error", msg: err instanceof Error ? err.message : String(err) });
  }
}
for (const i of issues) console.log(`${i.level.toUpperCase().padEnd(5)} ${i.msg}`);
const errors = issues.filter((i) => i.level === "error").length;
console.log(errors ? `FAIL ${file}: ${errors} error(s)` : `OK   ${file} (${bytes} bytes${flag === "--render" ? ", rendered in sandbox" : ""})`);
process.exit(errors ? 1 : 0);
