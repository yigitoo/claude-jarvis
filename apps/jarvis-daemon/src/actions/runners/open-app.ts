import type { CommandExecutor } from "../exec.js";
import { openAppCommand, type Platform } from "../os-commands.js";
import type { ActionRunner } from "./types.js";

export function openAppRunner(exec: CommandExecutor, platform: Platform): ActionRunner {
  return {
    kind: "open-app",
    async run(action) {
      await exec(openAppCommand(action.target, platform));
      return {};
    },
  };
}
