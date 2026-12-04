import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { Task, TaskDetail, TaskPage } from "@superskill/protocol";
import { queryKeys } from "../../shared/api/queryKeys";
import type { EventHandler, ResyncHandler } from "../live/types";
import { eventTaskId, mergeEvents } from "./taskLog";

function upsertInPage(page: TaskPage | undefined, task: Task, listWorkspace: string | null): TaskPage | undefined {
  if (!page) return page;
  const i = page.items.findIndex((t) => t.id === task.id);
  if (i >= 0) return { ...page, items: page.items.map((t, j) => (j === i ? task : t)) };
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

export const tasksEventHandler: EventHandler = (e, { qc }) => {
  if (e.type === "task.updated") {
    upsertTask(qc, e.task);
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
