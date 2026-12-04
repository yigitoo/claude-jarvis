import type { Task } from "@superskill/protocol";

/** The newest updatedAt per workspace, from a list of tasks. */
export function lastActivityByWorkspace(tasks: readonly Task[]): Map<string, string> {
  const last = new Map<string, string>();
  for (const t of tasks) {
    const prev = last.get(t.workspaceId);
    if (!prev || Date.parse(t.updatedAt) > Date.parse(prev)) last.set(t.workspaceId, t.updatedAt);
  }
  return last;
}
