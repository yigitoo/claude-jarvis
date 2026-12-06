import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { isTerminalTaskStatus, type Task, type TaskDetail, type TaskPage } from "@superskill/protocol";
import { queryKeys } from "../../shared/api/queryKeys";
import type { EventHandler, ResyncHandler } from "../live/types";
import { eventTaskId, mergeEvents } from "./taskLog";

function upsertInPage(page: TaskPage | undefined, task: Task, listWorkspace: string | null): TaskPage | undefined {
  if (!page) return page;
  const i = page.items.findIndex((t) => t.id === task.id);
  // The history leaves archived tasks out (they have their own list).
  if (task.archivedAt) return i >= 0 ? { ...page, items: page.items.filter((t) => t.id !== task.id) } : page;
  // An older copy (a POST answer arriving after the live event) must not undo a newer one.
  if (i >= 0) return isNewer(task, page.items[i]!) ? { ...page, items: page.items.map((t, j) => (j === i ? task : t)) } : page;
  return listWorkspace === task.workspaceId ? { ...page, items: [task, ...page.items] } : page;
}

const isNewer = (a: Task, b: Task) => Date.parse(a.updatedAt) >= Date.parse(b.updatedAt);

/** Put a task into every list it belongs to and into its detail entry. */
export function upsertTask(qc: QueryClient, task: Task): void {
  for (const [key, page] of qc.getQueriesData<TaskPage>({ queryKey: queryKeys.tasksAll })) {
    const next = upsertInPage(page, task, (key as QueryKey)[1] as string | null);
    if (next !== page) qc.setQueryData(key, next);
  }
  qc.setQueryData<TaskDetail>(queryKeys.task(task.id), (prev) => (prev && isNewer(task, prev.task) ? { ...prev, task } : prev));
}

/** Whether any cached copy of the task (its detail or a list) already shows it finished. */
export function cachedFinished(qc: QueryClient, taskId: string): boolean {
  const detail = qc.getQueryData<TaskDetail>(queryKeys.task(taskId))?.task;
  if (detail && isTerminalTaskStatus(detail.status)) return true;
  return qc.getQueriesData<TaskPage>({ queryKey: queryKeys.tasksAll }).some(([, page]) => page?.items.some((t) => t.id === taskId && isTerminalTaskStatus(t.status)));
}

/** Drop a deleted task from every list and forget its detail. */
export function removeTask(qc: QueryClient, taskId: string): void {
  for (const [key, page] of qc.getQueriesData<TaskPage>({ queryKey: queryKeys.tasksAll })) {
    if (page?.items.some((t) => t.id === taskId)) qc.setQueryData(key, { ...page, items: page.items.filter((t) => t.id !== taskId) });
  }
  qc.removeQueries({ queryKey: queryKeys.task(taskId) });
}

export const tasksEventHandler: EventHandler = (e, { qc }) => {
  if (e.type === "task.updated") {
    upsertTask(qc, e.task);
    return;
  }
  // Deleted here or on another device: no list keeps showing it.
  if (e.type === "task.deleted") {
    removeTask(qc, e.taskId);
    void qc.invalidateQueries({ queryKey: queryKeys.tasksArchived });
    return;
  }
  const taskId = eventTaskId(e);
  if (!taskId) return;
  qc.setQueryData<TaskDetail>(queryKeys.task(taskId), (prev) => (prev ? { ...prev, events: mergeEvents(prev.events, [e]) } : prev));
};

export const tasksResync: ResyncHandler = (qc) => {
  void qc.invalidateQueries({ queryKey: queryKeys.tasksAll });
  void qc.invalidateQueries({ queryKey: queryKeys.taskAll });
};
