import { GestureBindingSchema, isAppActionId, type GestureBinding } from "@superskill/protocol";
import { z } from "zod";
import { ProblemCode, ServiceError } from "../errors.js";
import { readJson, writeJson } from "../util/fs.js";

const FileSchema = z.array(GestureBindingSchema);

/** gestures.json: gesture -> action bindings. The phone may edit them, but only to existing action ids. */
export class GestureStore {
  private readonly actionExists: (id: string) => boolean;
  constructor(
    private readonly file: string,
    computerActionExists: (id: string) => boolean,
  ) {
    // Built-in app commands (stop, new chat, search, approvals) are always valid targets.
    this.actionExists = (id) => isAppActionId(id) || computerActionExists(id);
  }

  get(): GestureBinding[] {
    const parsed = FileSchema.safeParse(readJson<unknown>(this.file, []));
    return parsed.success ? parsed.data.filter((b) => this.actionExists(b.actionId)) : [];
  }

  put(bindings: GestureBinding[]): GestureBinding[] {
    const unknown = bindings.filter((b) => !this.actionExists(b.actionId)).map((b) => b.actionId);
    if (unknown.length) throw new ServiceError(422, ProblemCode.validation, "Unknown action", `No such action(s): ${[...new Set(unknown)].join(", ")}`);
    const gestures = bindings.map((b) => b.gesture);
    if (new Set(gestures).size !== gestures.length) throw new ServiceError(422, ProblemCode.validation, "Duplicate gesture", "Each gesture can be bound to one action only");
    writeJson(this.file, bindings);
    return bindings;
  }
}
