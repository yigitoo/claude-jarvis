import { useCallback } from "react";
import type { Task } from "@superskill/protocol";
import { useAgents, useWorkspaces } from "../../computer/hooks/useComputer";

/** "Claude Code · jarvis": who did it and where, for the second line of a task row. */
export function useTaskMeta(): (task: Task) => string {
  const { nameOf } = useAgents();
  const workspaces = useWorkspaces().data;
  return useCallback(
    (task: Task) => {
      const ws = workspaces?.find((w) => w.id === task.workspaceId)?.name;
      return [nameOf(task.agent), ws].filter(Boolean).join(" · ");
    },
    [nameOf, workspaces],
  );
}
