import type { Task } from "@superskill/protocol";
import { createStore } from "../../shared/lib/createStore";

/** The task waiting for "Delete for good?" (one dialog for the whole app). */
export const pendingDelete = createStore<{ task: Task; memberIds: readonly string[] } | null>(null);
/** `memberIds`: every turn of the chat, so the open one is left when the chat goes. */
export const askDeleteTask = (task: Task, memberIds: readonly string[] = []): void => pendingDelete.set({ task, memberIds });
