import { MediaCommandSchema } from "../../config/schema.js";
import type { CommandExecutor } from "../exec.js";
import { mediaCommand, type Platform } from "../os-commands.js";
import { ActionRejectedError } from "./errors.js";
import type { ActionRunner } from "./types.js";

export function mediaRunner(exec: CommandExecutor, platform: Platform): ActionRunner {
  return {
    kind: "media",
    async run(action) {
      const cmd = MediaCommandSchema.safeParse(action.target);
      if (!cmd.success) throw new ActionRejectedError(`Unknown media command: ${action.target}`);
      await exec(mediaCommand(cmd.data, platform));
      return {};
    },
  };
}
