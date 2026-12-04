import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { isSecretPath } from "./risk/paths.js";

/** Folders that never hold a project's own secrets but can be huge. */
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", "target", "vendor", ".venv", "venv", "__pycache__", ".next", ".turbo"]);
const MAX_DEPTH = 4;
const MAX_ENTRIES = 20_000;

/**
 * Workspace-relative secret files (`.env`, keys, credentials, ...), found by a bounded scan.
 * Used before an agent that Jarvis cannot gate per tool call is allowed into the workspace.
 */
export function findSecretFiles(root: string, limit = 5): string[] {
  const found: string[] = [];
  let seen = 0;
  const walk = (dir: string, depth: number): void => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // unreadable folder: nothing an agent could read there either
    }
    for (const e of entries) {
      if (found.length >= limit || ++seen > MAX_ENTRIES) return;
      const p = join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name) && depth < MAX_DEPTH) walk(p, depth + 1);
      } else if (isSecretPath(p)) {
        found.push(relative(root, p));
      }
    }
  };
  walk(root, 0);
  return found;
}
