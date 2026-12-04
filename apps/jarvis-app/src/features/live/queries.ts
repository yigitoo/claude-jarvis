import { QueryClient, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import type { JarvisEvent, Task, TaskDetail, TaskPage } from "@superskill/protocol";
import { api, ApiError } from "./api";
import { approvalsReducer, initialApprovals, type ApprovalsAction, type ApprovalsState } from "./approvals";
import { mergeEvents, eventTaskId } from "./taskLog";

export const keys = {
  health: ["health"] as const,
  workspaces: ["workspaces"] as const,
  tasks: (workspaceId: string | null) => ["tasks", workspaceId] as const,
  task: (id: string) => ["task", id] as const,
  approvals: ["approvals"] as const,
  devices: ["devices"] as const,
  brainSearch: (q: string) => ["brain", "search", q] as const,
  brainPage: (slug: string) => ["brain", "page", slug] as const,
};

export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        retry: (count, err) => !(err instanceof ApiError && err.status !== null && err.status < 500) && count < 2,
        refetchOnWindowFocus: true,
      },
    },
  });
}

export const useHealth = () =>
  useQuery({ queryKey: keys.health, queryFn: ({ signal }) => api.health(signal), staleTime: 30_000, refetchInterval: 60_000 });
export const useWorkspaces = () => useQuery({ queryKey: keys.workspaces, queryFn: () => api.workspaces(), staleTime: 60_000 });
export const useTasks = (workspaceId: string | null) =>
  useQuery({
    queryKey: keys.tasks(workspaceId),
    queryFn: () => api.listTasks({ workspaceId: workspaceId ?? undefined, limit: 30 }),
    enabled: workspaceId !== null,
  });
export const useTask = (id: string) => useQuery({ queryKey: keys.task(id), queryFn: () => api.getTask(id), staleTime: 5_000 });

// ---------- approvals live in the cache as reducer state ----------
export function dispatchApprovals(qc: QueryClient, action: ApprovalsAction): void {
  qc.setQueryData<ApprovalsState>(keys.approvals, (prev) => approvalsReducer(prev ?? initialApprovals, action));
}
export function useApprovalsState() {
  const client = useQueryClient();
  return useQuery({
    queryKey: keys.approvals,
    queryFn: async () => {
      const list = await api.listApprovals("pending");
      const prev = client.getQueryData<ApprovalsState>(keys.approvals) ?? initialApprovals;
      return approvalsReducer(prev, { type: "snapshot", approvals: list });
    },
    staleTime: 30_000,
  });
}

// ---------- SSE -> cache ----------
function upsertTaskInPage(page: TaskPage | undefined, task: Task, workspaceKey: string | null): TaskPage | undefined {
  if (!page) return page;
  const i = page.items.findIndex((t) => t.id === task.id);
  if (i >= 0) {
    const items = page.items.slice();
    items[i] = task;
    return { ...page, items };
  }
  if (workspaceKey === task.workspaceId) return { ...page, items: [task, ...page.items] };
  return page;
}

export function applyEvent(qc: QueryClient, e: JarvisEvent): void {
  if (e.type === "heartbeat") return;
  if (e.type === "approval.requested" || e.type === "approval.resolved" || e.type === "task.updated") {
    dispatchApprovals(qc, { type: "event", event: e });
  }
  if (e.type === "task.updated") {
    const t = e.task;
    for (const [key, page] of qc.getQueriesData<TaskPage>({ queryKey: ["tasks"] })) {
      const next = upsertTaskInPage(page, t, (key as QueryKey)[1] as string | null);
      if (next !== page) qc.setQueryData(key, next);
    }
  }
  const taskId = eventTaskId(e);
  if (!taskId) return;
  qc.setQueryData<TaskDetail>(keys.task(taskId), (prev) => {
    if (!prev) return prev;
    const task = e.type === "task.updated" ? e.task : prev.task;
    if (e.type === "task.updated") {
      // Keep the snapshot task but don't let an older update overwrite a newer one.
      if (Date.parse(e.task.updatedAt) < Date.parse(prev.task.updatedAt)) return prev;
      return { ...prev, task };
    }
    return { task, events: mergeEvents(prev.events, [e]) };
  });
}
