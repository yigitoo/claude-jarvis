import { accessSync, constants } from "node:fs";
import { delimiter, join } from "node:path";

/** Resolve an executable on PATH (PATHEXT-aware on Windows). */
export function findOnPath(cmd: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const exts = process.platform === "win32" ? (env.PATHEXT ?? ".EXE;.CMD;.BAT").split(";") : [""];
  for (const dir of (env.PATH ?? "").split(delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      const p = join(dir, cmd + ext);
      try {
        accessSync(p, constants.X_OK);
        return p;
      } catch {
        // Not here; keep looking.
      }
    }
  }
  return null;
}
