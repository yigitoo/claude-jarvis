import { existsSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import type { WorkspaceConfig } from "../../config/schema.js";
import { isInside } from "../../security/risk/index.js";
import type { CommandExecutor } from "../exec.js";
import { openTargetCommand, type Platform } from "../os-commands.js";
import { ActionRejectedError } from "./errors.js";
import type { ActionRunner } from "./types.js";

/** Opens a file/folder, but only inside a configured workspace (symlinks resolved). */
export function openPathRunner(exec: CommandExecutor, platform: Platform, workspaces: () => readonly WorkspaceConfig[]): ActionRunner {
  return {
    kind: "open-path",
    async run(action) {
      const abs = resolve(action.target);
      if (!existsSync(abs)) throw new ActionRejectedError(`Path does not exist: ${abs}`);
      const real = realpathSync(abs);
      const allowed = workspaces().some((w) => existsSync(w.path) && isInside(realpathSync(w.path), real));
      if (!allowed) throw new ActionRejectedError("open-path targets must be inside a configured workspace");
      await exec(openTargetCommand(real, platform, false));
      return {};
    },
  };
}
