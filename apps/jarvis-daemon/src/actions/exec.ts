import { execFile } from "node:child_process";
import type { CommandSpec } from "./os-commands.js";

/** Injectable process launcher (tests replace it). */
export type CommandExecutor = (cmd: CommandSpec) => Promise<void>;

const EXEC_TIMEOUT_MS = 15_000;

export const execFileExecutor: CommandExecutor = (cmd) =>
  new Promise((resolve, reject) => {
    execFile(cmd.file, cmd.args, { timeout: EXEC_TIMEOUT_MS, windowsHide: true, shell: false }, (err, _stdout, stderr) => {
      if (err) reject(new Error(`${cmd.file} failed: ${String(stderr).trim() || err.message}`));
      else resolve();
    });
  });
