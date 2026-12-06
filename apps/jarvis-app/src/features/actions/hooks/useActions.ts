import { bridgeCall } from "../../../shared/lib/desktopShell";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Action, CreateActionRequest } from "@superskill/protocol";
import { z } from "zod";
import { RunActionRequestSchema } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { toast, toastError } from "../../../shared/toast/toast";

const ACTIONS_STALE_MS = 60_000;
export type ActionVia = z.infer<typeof RunActionRequestSchema>["via"];

export const useActions = () => useQuery({ queryKey: queryKeys.actions, queryFn: () => api.listActions(), staleTime: ACTIONS_STALE_MS });

const viaText: Record<ActionVia, string> = { tap: "", voice: " by voice", gesture: " by gesture" };

/** Runs an action and reports the outcome in a toast. Returns the created task id, if any. */
export function useRunAction() {
  return useMutation({
    mutationFn: ({ action, via }: { action: Action; via: ActionVia }) => api.runAction(action.id, { via }),
    onSuccess: (_res, { action, via }) => {
      toast(`Ran "${action.name}"${viaText[via]}`, "success");
      // The app or page is in front now: Jarvis stays live in the screen's corner.
      if (action.kind === "open-app" || action.kind === "open-url") bridgeCall(async (b) => b.showOrb?.());
    },
    onError: (err, { action }) => toastError(`"${action.name}" didn't run`, err),
  });
}

/** Add and remove actions from the app; the list refreshes after each. */
export function useActionMutations() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: queryKeys.actions });
  const create = useMutation({
    mutationFn: (body: CreateActionRequest) => api.createAction(body),
    onSuccess: (a) => {
      qc.setQueryData<Action[]>(queryKeys.actions, (list) => [...(list ?? []), a]);
      toast(`Added "${a.name}"`, "success", { description: a.phrases[0] ? `Say “${a.phrases[0]}” to run it.` : "Tap it to run." });
      void refresh();
    },
    onError: (e) => toast("Couldn't add the action", "danger", { description: e.message }),
  });
  const remove = useMutation({
    mutationFn: (a: Action) => api.deleteAction(a.id),
    onSuccess: (_r, a) => {
      qc.setQueryData<Action[]>(queryKeys.actions, (list) => list?.filter((x) => x.id !== a.id));
      toast(`Removed "${a.name}"`);
      void refresh();
    },
    onError: (e) => toast("Couldn't remove the action", "danger", { description: e.message }),
  });
  return { create, remove };
}
