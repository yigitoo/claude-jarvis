import type { Action, RunActionRequestSchema, RunActionResponseSchema } from "@superskill/protocol";
import type { z } from "zod";
import type { ConfigStore } from "../config/config.js";
import type { ActionConfig } from "../config/schema.js";
import { ProblemCode, ServiceError, errorMessage, notFound } from "../errors.js";
import type { EventPublisher } from "../events/bus.js";
import { ActionRejectedError } from "./runners/errors.js";
import type { ActionKind, ActionRunner } from "./runners/types.js";

type Via = z.infer<typeof RunActionRequestSchema>["via"];
type RunActionResponse = z.infer<typeof RunActionResponseSchema>;

/** Public view: strips the computer-only execution details (stored task prompt). */
export function toPublicAction(a: ActionConfig): Action {
  return { id: a.id, name: a.name, kind: a.kind, target: a.kind === "task" ? (a.task?.prompt ?? a.target) : a.target, phrases: a.phrases, confirm: a.confirm };
}

/** Actions from config.json (the CLI) or a paired device (POST /v1/actions); runners re-check every target when run. */
export class ActionService {
  constructor(
    private readonly config: ConfigStore,
    private readonly runners: ReadonlyMap<ActionKind, ActionRunner>,
    private readonly bus: EventPublisher,
  ) {}

  list(): Action[] {
    return this.config.get().actions.map(toPublicAction);
  }

  exists(id: string): boolean {
    return this.config.action(id) !== undefined;
  }

  async run(id: string, via: Via): Promise<RunActionResponse> {
    const action = this.config.action(id);
    if (!action) throw notFound(`Action ${id}`);
    const runner = this.runners.get(action.kind);
    if (!runner) throw new ServiceError(501, ProblemCode.actionFailed, "Action kind not supported", action.kind);
    try {
      const r = await runner.run(action);
      this.bus.publish({ type: "action.ran", actionId: id, via, ok: true });
      return r.taskId ? { ok: true, taskId: r.taskId } : { ok: true };
    } catch (err) {
      this.bus.publish({ type: "action.ran", actionId: id, via, ok: false });
      if (err instanceof ServiceError) throw err;
      const status = err instanceof ActionRejectedError ? 422 : 502;
      throw new ServiceError(status, ProblemCode.actionFailed, "Action failed", errorMessage(err));
    }
  }
}
