import type { CommandExecutor } from "../exec.js";
import { openTargetCommand, type Platform } from "../os-commands.js";
import { ActionRejectedError } from "./errors.js";
import type { ActionRunner } from "./types.js";

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

export function openUrlRunner(exec: CommandExecutor, platform: Platform): ActionRunner {
  return {
    kind: "open-url",
    async run(action) {
      let url: URL;
      try {
        url = new URL(action.target);
      } catch {
        throw new ActionRejectedError(`Not a valid URL: ${action.target}`);
      }
      if (!ALLOWED_PROTOCOLS.has(url.protocol)) throw new ActionRejectedError("Only http(s) URLs can be opened");
      await exec(openTargetCommand(url.href, platform, true));
      return {};
    },
  };
}
