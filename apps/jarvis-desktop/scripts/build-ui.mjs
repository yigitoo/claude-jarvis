#!/usr/bin/env node
// Builds the bundled onboarding page into ui/dist (Tauri's frontendDist).
// One ES module (no inline scripts, so the strict CSP in tauri.conf.json holds), the
// stylesheet, the HTML, and the app icon from src-tauri/icons (single source of the mark).
import { build } from "esbuild";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ui = join(root, "ui");
const dist = join(ui, "dist");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

await build({
  entryPoints: [join(ui, "src", "main.ts")],
  outfile: join(dist, "main.js"),
  bundle: true,
  format: "esm",
  target: ["safari15", "chrome110"],
  minify: true,
  sourcemap: false,
  logLevel: "warning",
});

copyFileSync(join(ui, "index.html"), join(dist, "index.html"));
copyFileSync(join(ui, "styles.css"), join(dist, "styles.css"));
copyFileSync(join(root, "src-tauri", "icons", "128x128@2x.png"), join(dist, "icon.png"));
console.log("ui/dist ready");
