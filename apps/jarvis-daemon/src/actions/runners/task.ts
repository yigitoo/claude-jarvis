import type { CreateTaskRequest, Task } from "@superskill/protocol";
import { ActionRejectedError } from "./errors.js";
import type { ActionRunner } from "./types.js";

/** Narrow dependency: something that can create tasks (ISP). */
export type TaskCreator = (req: CreateTaskRequest, createdBy: string) => Task;

export const ACTION_TASK_CREATOR = "local";

export function taskRunner(createTask: TaskCreator): ActionRunner {
  return {
    kind: "task",
    async run(action) {
      if (!action.task) throw new ActionRejectedError("Task action has no stored task");
      const { workspaceId, prompt, mode, agent } = action.task;
      const task = createTask({ workspaceId, prompt, mode, agent, source: "text" }, ACTION_TASK_CREATOR);
      return { taskId: task.id };
    },
  };
}
