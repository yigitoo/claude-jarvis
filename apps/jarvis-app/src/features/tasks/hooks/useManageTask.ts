import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PatchTaskRequest, Task } from "@superskill/protocol";
import { useLocation, useRoute } from "wouter";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { toast, toastError } from "../../../shared/toast/toast";
import { removeTask, upsertTask } from "../cache";

export const useArchivedTasks = (enabled: boolean) =>
  useQuery({ queryKey: queryKeys.tasksArchived, queryFn: () => api.listTasks({ archived: true, limit: 50 }), enabled });

/** Rename, pin, archive and delete a task in the history. */
export function useManageTask() {
  const qc = useQueryClient();
  const [, params] = useRoute("/t/:id");
  const [, navigate] = useLocation();
  /** Leave the chat if it is open on any of its turns (the daemon acts on all of them). */
  const leaveIfOpen = (ids: readonly string[]) => {
    if (params?.id && ids.includes(params.id)) navigate("/", { replace: true });
  };

  const patch = useMutation({
    mutationFn: ({ task, change }: { task: Task; change: PatchTaskRequest }) => api.patchTask(task.id, change),
    onSuccess: (task) => {
      upsertTask(qc, task);
      // Archiving and restoring move it between the two lists.
      void qc.invalidateQueries({ queryKey: queryKeys.tasksArchived });
      if (!task.archivedAt) void qc.invalidateQueries({ queryKey: queryKeys.tasksAll });
    },
    onError: (e) => toastError("Couldn't change the chat", e),
  });

  const del = useMutation({
    mutationFn: ({ task }: { task: Task; memberIds: readonly string[] }) => api.deleteTask(task.id),
    onSuccess: (_r, { task, memberIds }) => {
      leaveIfOpen([task.id, ...memberIds]);
      for (const id of new Set([task.id, ...memberIds])) removeTask(qc, id);
      void qc.invalidateQueries({ queryKey: queryKeys.tasksArchived });
      // Its follow-ups went with it: refetch so none of them comes back as a row of its own.
      void qc.invalidateQueries({ queryKey: queryKeys.tasksAll });
      toast("Chat deleted");
    },
    onError: (e) => toastError("Couldn't delete the chat", e),
  });

  return {
    rename: (task: Task, title: string) => patch.mutate({ task, change: { title } }),
    togglePin: (task: Task) => patch.mutate({ task, change: { pinned: !task.pinned } }),
    archive: (task: Task, memberIds: readonly string[] = []) => {
      patch.mutate(
        { task, change: { archived: true } },
        {
          // Only once it is archived: a failure leaves you on the chat, not sent home.
          onSuccess: () => {
            leaveIfOpen([task.id, ...memberIds]);
            void qc.invalidateQueries({ queryKey: queryKeys.tasksAll });
            toast("Archived", "neutral", { action: { label: "Undo", onClick: () => patch.mutate({ task, change: { archived: false } }) } });
          },
        },
      );
    },
    unarchive: (task: Task) => patch.mutate({ task, change: { archived: false } }),
    remove: (task: Task, memberIds: readonly string[] = []) => del.mutate({ task, memberIds }),
  };
}
