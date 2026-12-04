import type { Action } from "@superskill/protocol";
import type { ActionConfig } from "../../config/schema.js";

export type ActionKind = Action["kind"];

export interface ActionRunResult {
  taskId?: string;
}

/** One runner per action kind (registry in actions/runners/index.ts). */
export interface ActionRunner {
  readonly kind: ActionKind;
  run(action: ActionConfig): Promise<ActionRunResult>;
}
