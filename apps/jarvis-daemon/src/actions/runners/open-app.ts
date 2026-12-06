import type { CommandExecutor } from "../exec.js";
import { openAppCommand, type Platform } from "../os-commands.js";
import { ActionRejectedError } from "./errors.js";
import type { ActionRunner } from "./types.js";

/**
 * An installed app by name ("Spotify", "Visual Studio Code"), never a path or a file: an action
 * can be made from the phone, and `open -a /path/Evil.app` or `start C:\x\evil.exe` would run
 * whatever a cloned repo put there, with no approval.
 */
export function isAppName(target: string): boolean {
  return !/[\\/]/.test(target) && !/\.(exe|bat|cmd|com|ps1|vbs|js|jse|wsf|hta|scr|msi|sh|command)$/i.test(target.trim());
}

export function openAppRunner(exec: CommandExecutor, platform: Platform): ActionRunner {
  return {
    kind: "open-app",
    async run(action) {
      if (!isAppName(action.target)) throw new ActionRejectedError("open-app takes an installed app's name (for example Spotify), not a path or a program file");
      await exec(openAppCommand(action.target, platform));
      return {};
    },
  };
}
