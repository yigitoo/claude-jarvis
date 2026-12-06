import type { Task, TaskDetail } from "@superskill/protocol";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "../../../shared/api/queryKeys";
import { useAllRecentTasks } from "./useTasks";

const MAX_DEPTH = 50;

/**
 * Walks a turn up to its chat's first turn with `lookup`; stops (returning the furthest found)
 * when a parent isn't known yet. The chat's name and pin live on that first turn.
 */
export function chatRoot(task: Task, lookup: (id: string) => Task | undefined): Task {
  let cur = task;
  for (let i = 0; i < MAX_DEPTH && cur.continueTaskId; i++) {
    const parent = lookup(cur.continueTaskId);
    if (!parent) break;
    cur = parent;
  }
  return cur;
}

/**
 * The open chat's first turn, from the history list or the turns already loaded above it. It
 * follows the cache, so the title and pin update when earlier turns load later (a deep link).
 */
export function useChatRoot(task: Task): Task {
  const qc = useQueryClient();
  const recent = useAllRecentTasks().data?.items;
  const subscribe = useCallback((onChange: () => void) => qc.getQueryCache().subscribe(onChange), [qc]);
  const byId = useMemo(() => new Map((recent ?? []).map((t) => [t.id, t])), [recent]);
  const read = (): Task => {
    if (!task.continueTaskId) return task;
    return chatRoot(task, (id) => byId.get(id) ?? qc.getQueryData<TaskDetail>(queryKeys.task(id))?.task);
  };
  return useSyncExternalStore(subscribe, read, read);
}
