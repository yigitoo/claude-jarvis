#!/usr/bin/env node
// Thin launcher so `npm link` / `npm i -g` expose `jarvis` before and after a build.
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const dist = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
if (!existsSync(dist)) {
  console.error("jarvis: build output missing. Run `npm run build -w @superskill/jarvis-daemon` first.");
  process.exit(1);
}
const { main } = await import(pathToFileURL(dist).href);
process.exitCode = await main(process.argv.slice(2));
