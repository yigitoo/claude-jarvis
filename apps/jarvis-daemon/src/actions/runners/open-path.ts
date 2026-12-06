import { existsSync, realpathSync, statSync } from "node:fs";
import { resolve } from "node:path";
import type { WorkspaceConfig } from "../../config/schema.js";
import { isInside } from "../../security/risk/index.js";
import type { CommandExecutor } from "../exec.js";
import { openTargetCommand, type Platform } from "../os-commands.js";
import { ActionRejectedError } from "./errors.js";
import type { ActionRunner } from "./types.js";

/** Files the OS would run rather than show when "opened" (an action can be made from the phone). */
const RUNNABLE_EXT =
  /\.(app|command|tool|terminal|workflow|scpt|applescript|action|pkg|mpkg|prefpane|mobileconfig|fileloc|webloc|inetloc|dmg|sh|bash|zsh|py|rb|pl|jar|exe|bat|cmd|com|ps1|msi|msc|cpl|scr|reg|vbs|vbe|js|jse|wsf|wsh|hta|lnk|url)$/i;

/** True for a target that opening would execute: a known runnable type, or a file with an execute bit. */
export function isRunnableTarget(path: string): boolean {
  if (RUNNABLE_EXT.test(path.replace(/\/+$/, ""))) return true;
  try {
    const st = statSync(path);
    return st.isFile() && (st.mode & 0o111) !== 0;
  } catch {
    return false;
  }
}

/** Opens a file/folder, but only inside a configured workspace (symlinks resolved). */
export function openPathRunner(exec: CommandExecutor, platform: Platform, workspaces: () => readonly WorkspaceConfig[]): ActionRunner {
  return {
    kind: "open-path",
    async run(action) {
      const abs = resolve(action.target);
      if (!existsSync(abs)) throw new ActionRejectedError(`Path does not exist: ${abs}`);
      const real = realpathSync(abs);
      // Server projects live on another machine: their path (say /tmp) means nothing here.
      const allowed = workspaces().some((w) => !w.host && existsSync(w.path) && isInside(realpathSync(w.path), real));
      if (!allowed) throw new ActionRejectedError("open-path targets must be inside a configured workspace");
      if (isRunnableTarget(real)) throw new ActionRejectedError("open-path opens files and folders to look at, not apps or scripts; use an open-app or task action instead");
      await exec(openTargetCommand(real, platform, false));
      return {};
    },
  };
}
