import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isTerminalTaskStatus, type CreateTaskRequest } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { toast } from "../../../shared/toast/toast";
import { getSettings } from "../../settings/store";
import { cachedFinished, upsertTask } from "../cache";
import { dispatchVoice } from "../../voice/voiceMode";
import { noteCreatedTurn, rememberVoiceTurn, voiceTurnRequest } from "../../voice/conversation/thread";

const TASK_PAGE_SIZE = 30;
const TASK_STALE_MS = 5_000;

export const useTaskList = (workspaceId: string | null) =>
  useQuery({
    queryKey: queryKeys.tasks(workspaceId),
    queryFn: () => api.listTasks({ workspaceId: workspaceId ?? undefined, limit: TASK_PAGE_SIZE }),
    enabled: workspaceId !== null,
  });

/** The sidebar's history: every project's chats, newest first; `limit` grows as you scroll. */
export const useSidebarTasks = (limit: number) =>
  useQuery({
    queryKey: ["tasks", "sidebar", limit],
    queryFn: () => api.listTasks({ limit }),
    // Growing the list keeps the rows on screen while the longer page loads.
    placeholderData: (prev) => prev,
  });

/** Recent tasks across every workspace (the Projects list shows each one's last activity). */
export const useAllRecentTasks = () => useQuery({ queryKey: queryKeys.tasks(null), queryFn: () => api.listTasks({ limit: TASK_PAGE_SIZE }) });

export const useTask = (id: string) => useQuery({ queryKey: queryKeys.task(id), queryFn: () => api.getTask(id), staleTime: TASK_STALE_MS });

export type NewTask = Omit<CreateTaskRequest, "mode" | "source"> & Partial<Pick<CreateTaskRequest, "mode" | "source">>;

/** Settings > Model: the Claude model and thinking level go with every new task and follow-up. */
export function withClaudeChoice<T extends NewTask>(req: T): T {
  const { claudeModel, claudeEffort } = getSettings();
  return { ...req, model: req.model ?? claudeModel, effort: req.effort ?? claudeEffort };
}

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    // A spoken request is a conversation turn: "ask" unless it asks for work, continuing the thread.
    mutationFn: ({ req, idempotencyKey }: { req: NewTask; idempotencyKey: string }) => api.createTask(withClaudeChoice(voiceTurnRequest(req)), idempotencyKey),
    onSuccess: (task, { req }) => {
      const finishedFirst = cachedFinished(qc, task.id);
      upsertTask(qc, task);
      noteCreatedTurn(task);
      // A spoken request: the voice pill shows "thinking" until this task finishes.
      if (req.source === "voice") {
        rememberVoiceTurn(task);
        dispatchVoice({ type: "submitted", taskId: task.id });
        // It may have finished before this answer came back (an instant failure): its terminal
        // event was then ignored, and the pill would think forever.
        if (isTerminalTaskStatus(task.status) || finishedFirst) dispatchVoice({ type: "task-done", taskId: task.id });
      }
    },
  });
}

export function useCancelTask(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.cancelTask(id),
    onSuccess: (task) => upsertTask(qc, task),
    onError: (e) => toast("Couldn't stop the task", "danger", { description: e instanceof Error ? e.message : undefined }),
  });
}
