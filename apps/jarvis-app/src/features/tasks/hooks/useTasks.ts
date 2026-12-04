import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateTaskRequest } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { upsertTask } from "../cache";
import { dispatchVoice } from "../../voice/voiceMode";

const TASK_PAGE_SIZE = 30;
const TASK_STALE_MS = 5_000;

export const useTaskList = (workspaceId: string | null) =>
  useQuery({
    queryKey: queryKeys.tasks(workspaceId),
    queryFn: () => api.listTasks({ workspaceId: workspaceId ?? undefined, limit: TASK_PAGE_SIZE }),
    enabled: workspaceId !== null,
  });

/** Recent tasks across every workspace (the Projects list shows each one's last activity). */
export const useAllRecentTasks = () => useQuery({ queryKey: queryKeys.tasks(null), queryFn: () => api.listTasks({ limit: TASK_PAGE_SIZE }) });

export const useTask = (id: string) => useQuery({ queryKey: queryKeys.task(id), queryFn: () => api.getTask(id), staleTime: TASK_STALE_MS });

export type NewTask = Omit<CreateTaskRequest, "mode" | "source"> & Partial<Pick<CreateTaskRequest, "mode" | "source">>;

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ req, idempotencyKey }: { req: NewTask; idempotencyKey: string }) => api.createTask(req, idempotencyKey),
    onSuccess: (task, { req }) => {
      upsertTask(qc, task);
      // A spoken request: the voice pill shows "thinking" until this task finishes.
      if (req.source === "voice") dispatchVoice({ type: "submitted", taskId: task.id });
    },
  });
}

export function useCancelTask(id: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: () => api.cancelTask(id), onSuccess: (task) => upsertTask(qc, task) });
}
