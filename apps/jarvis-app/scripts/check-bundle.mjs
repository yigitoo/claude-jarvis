#!/usr/bin/env node
// Size budget for the main chunk: every phone downloads it before Jarvis shows anything.
// Heavy screens (the code editor, charts, viewers) belong in lazy chunks.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const BUDGET = { mainKb: 1000, forbidden: ["EditorView", "codemirror-vim"] };

/** Problems with the built main chunk in `distDir`; empty when it is within budget. */
export function checkBundle(distDir, budget = BUDGET) {
  // The entry is whatever index.html loads; a lazy chunk built from an index.ts is named index-* too.
  const html = existsSync(join(distDir, "index.html")) ? readFileSync(join(distDir, "index.html"), "utf8") : "";
  const main = [...html.matchAll(/<script[^>]*type="module"[^>]*src="\/?assets\/([^"]+\.js)"/g)].map((m) => m[1]);
  if (main.length === 0) return ["no entry script in index.html"];
  const problems = [];
  for (const name of main) {
    const path = join(distDir, "assets", name);
    const kb = Math.round(statSync(path).size / 1024);
    if (kb > budget.mainKb) problems.push(`${name} is ${kb} kB, budget ${budget.mainKb} kB`);
    const code = readFileSync(path, "utf8");
    for (const word of budget.forbidden) if (code.includes(word)) problems.push(`${name} contains ${word} (it belongs in a lazy chunk)`);
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? join(fileURLToPath(new URL("..", import.meta.url)), "dist");
  const problems = checkBundle(dir);
  if (problems.length) {
    console.error(`Bundle budget failed:\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log("Bundle budget ok.");
}
