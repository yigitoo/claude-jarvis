#!/usr/bin/env node
// Regenerates every platform icon from assets/icon-1024.png (itself rendered from assets/icon.svg).
// Usage: npm run icons
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "src-tauri", "icons");
execFileSync("npx", ["tauri", "icon", join(root, "assets", "icon-1024.png"), "-o", outDir], { stdio: "inherit", cwd: root });
// Desktop-only app: drop the mobile sets tauri icon also emits.
for (const mobile of ["android", "ios"]) rmSync(join(outDir, mobile), { recursive: true, force: true });
