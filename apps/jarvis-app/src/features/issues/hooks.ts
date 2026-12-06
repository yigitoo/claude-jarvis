import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { IssueState, PatchTodoRequest, Todo, Workspace } from "@superskill/protocol";
import { api } from "../../shared/api";
import { queryKeys } from "../../shared/api/queryKeys";
import { toast } from "../../shared/toast/toast";
import { HOME_DRAFT_KEY } from "../home/components/HomeComposer";
import { updateSettings } from "../settings/store";

export const useTodos = (workspaceId: string) => useQuery({ queryKey: queryKeys.todos(workspaceId), queryFn: () => api.listTodos(workspaceId), enabled: !!workspaceId });

export const useIssues = (workspaceId: string, state: IssueState, enabled: boolean) =>
  useQuery({ queryKey: queryKeys.issues(workspaceId, state), queryFn: ({ signal }) => api.listIssues(workspaceId, state, signal), enabled: enabled && !!workspaceId, staleTime: 60_000 });

/** To-do changes, applied to the list at once and rolled back if the computer refuses. */
export function useTodoMutations(workspaceId: string) {
  const qc = useQueryClient();
  const key = queryKeys.todos(workspaceId);
  const optimistic = async (change: (todos: Todo[]) => Todo[]) => {
    await qc.cancelQueries({ queryKey: key });
    const before = qc.getQueryData<{ todos: Todo[] }>(key);
    if (before) qc.setQueryData(key, { todos: change(before.todos) });
    return { before };
  };
  const settle = () => void qc.invalidateQueries({ queryKey: key });
  const failed = (title: string) => (e: Error, _v: unknown, ctx: { before?: { todos: Todo[] } } | undefined) => {
    if (ctx?.before) qc.setQueryData(key, ctx.before);
    toast(title, "danger", { description: e.message });
  };
  const add = useMutation({ mutationFn: (title: string) => api.createTodo(workspaceId, title), onSettled: settle, onError: (e) => toast("Couldn't add it", "danger", { description: e.message }) });
  const patch = useMutation({
    mutationFn: ({ id, ...p }: PatchTodoRequest & { id: string }) => api.patchTodo(workspaceId, id, p),
    onMutate: ({ id, ...p }) => optimistic((ts) => ts.map((t) => (t.id === id ? { ...t, ...p, doneAt: p.done === undefined ? t.doneAt : p.done ? new Date().toISOString() : null } : t))),
    onError: failed("Couldn't change it"),
    onSettled: settle,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.deleteTodo(workspaceId, id),
    onMutate: (id) => optimistic((ts) => ts.filter((t) => t.id !== id)),
    onError: failed("Couldn't remove it"),
    onSettled: settle,
  });
  return { add, patch, remove };
}

export function useIssueMutations(workspaceId: string) {
  const qc = useQueryClient();
  const settle = () => void qc.invalidateQueries({ queryKey: ["issues", workspaceId, "github"] });
  const create = useMutation({
    mutationFn: ({ title, body }: { title: string; body: string }) => api.createIssue(workspaceId, title, body),
    onSuccess: (r) => toast(`Opened issue #${r.number}`, "success"),
    onError: (e) => toast("Couldn't open the issue", "danger", { description: e.message }),
    onSettled: settle,
  });
  const setState = useMutation({
    mutationFn: ({ number, state }: { number: number; state: IssueState }) => api.patchIssue(workspaceId, number, state),
    onSuccess: (_r, v) => toast(v.state === "closed" ? `Closed #${v.number}` : `Reopened #${v.number}`, "neutral"),
    onError: (e) => toast("GitHub refused it", "danger", { description: e.message }),
    onSettled: settle,
  });
  return { create, setState };
}

/** Starts a chat in the project with the work written out, ready to send from Home. */
export function askJarvis(w: Workspace, prompt: string, navigate: (to: string) => void): void {
  sessionStorage.setItem(HOME_DRAFT_KEY, prompt);
  updateSettings({ workspaceId: w.id });
  navigate("/");
}
