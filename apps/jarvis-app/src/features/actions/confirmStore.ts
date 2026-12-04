import type { Action } from "@superskill/protocol";
import { createStore } from "../../shared/lib/createStore";
import type { ActionVia } from "./hooks/useActions";

/** An action waiting for the extra tap that `confirm: true` requires. */
export const pendingConfirm = createStore<{ action: Action; via: ActionVia } | null>(null);
