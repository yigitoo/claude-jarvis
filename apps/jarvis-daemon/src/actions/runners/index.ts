import type { WorkspaceConfig } from "../../config/schema.js";
import type { CommandExecutor } from "../exec.js";
import type { Platform } from "../os-commands.js";
import { mediaRunner } from "./media.js";
import { openAppRunner } from "./open-app.js";
import { openPathRunner } from "./open-path.js";
import { openUrlRunner } from "./open-url.js";
import { taskRunner, type TaskCreator } from "./task.js";
import type { ActionKind, ActionRunner } from "./types.js";

export interface RunnerDeps {
  exec: CommandExecutor;
  platform: Platform;
  workspaces: () => readonly WorkspaceConfig[];
  createTask: TaskCreator;
}

/** Built-in runners keyed by kind. New kind = new runner file + one entry here. */
export function builtinRunners(d: RunnerDeps): Map<ActionKind, ActionRunner> {
  const runners = [
    openAppRunner(d.exec, d.platform),
    openUrlRunner(d.exec, d.platform),
    openPathRunner(d.exec, d.platform, d.workspaces),
    mediaRunner(d.exec, d.platform),
    taskRunner(d.createTask),
  ];
  return new Map(runners.map((r) => [r.kind, r]));
}
