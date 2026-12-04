#!/usr/bin/env node
// Renders the monogram SVG to the PNG sizes the manifest and iOS need, with headless Chromium.
// Usage: node scripts/gen-icons.mjs   (needs the `playwright` package; no browser download)
import { mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");
const svg = await readFile(join(dir, "icon.svg"), "utf8");
const BG = "#17181b";

// maskable: full-bleed background, glyph inside the 80% safe zone; apple: full-bleed square (iOS rounds it).
const targets = [
  { file: "icon-192.png", size: 192, mode: "rounded" },
  { file: "icon-512.png", size: 512, mode: "rounded" },
  { file: "favicon-32.png", size: 32, mode: "rounded" },
  { file: "apple-touch-icon.png", size: 180, mode: "square" },
  { file: "maskable-512.png", size: 512, mode: "maskable" },
];

function page(size, mode) {
  const inner = mode === "rounded" ? svg : svg.replace(/<rect[^>]*\/>/, "");
  const scale = mode === "maskable" ? 0.72 : 1;
  return `<html><body style="margin:0;width:${size}px;height:${size}px;display:grid;place-items:center;background:${mode === "rounded" ? "transparent" : BG}">
    <div style="width:${size * scale}px;height:${size * scale}px">${inner.replace("<svg ", '<svg width="100%" height="100%" ')}</div></body></html>`;
}

await mkdir(dir, { recursive: true });
const browser = await chromium.launch();
for (const t of targets) {
  const p = await browser.newPage({ viewport: { width: t.size, height: t.size } });
  await p.setContent(page(t.size, t.mode));
  await p.screenshot({ path: join(dir, t.file), omitBackground: t.mode === "rounded" });
  await p.close();
}
await browser.close();
console.log(`icons: wrote ${targets.map((t) => t.file).join(", ")}`);
