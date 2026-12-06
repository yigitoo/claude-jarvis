import type { JarvisEvent } from "@superskill/protocol";

/** The task an event is about, if any (its owner is who may hear it). */
export function eventTaskId(e: JarvisEvent): string | null {
  switch (e.type) {
    case "task.updated":
      return e.task.id;
    case "task.text":
    case "task.tool":
    case "task.tool_result":
    case "task.deleted":
      return e.taskId;
    case "approval.requested":
    case "approval.resolved":
      return e.approval.taskId;
    case "artifact.updated":
      return e.artifact.taskId;
    case "timer.fired":
      return e.taskId;
    default:
      return null;
  }
}
