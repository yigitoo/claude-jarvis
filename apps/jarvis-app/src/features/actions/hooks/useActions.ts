import { useMutation, useQuery } from "@tanstack/react-query";
import type { Action } from "@superskill/protocol";
import { z } from "zod";
import { RunActionRequestSchema } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { toast } from "../../../shared/toast/toast";

const ACTIONS_STALE_MS = 60_000;
export type ActionVia = z.infer<typeof RunActionRequestSchema>["via"];

export const useActions = () => useQuery({ queryKey: queryKeys.actions, queryFn: () => api.listActions(), staleTime: ACTIONS_STALE_MS });

const viaText: Record<ActionVia, string> = { tap: "", voice: " by voice", gesture: " by gesture" };

/** Runs an action and reports the outcome in a toast. Returns the created task id, if any. */
export function useRunAction() {
  return useMutation({
    mutationFn: ({ action, via }: { action: Action; via: ActionVia }) => api.runAction(action.id, { via }),
    onSuccess: (_res, { action, via }) => toast(`Ran "${action.name}"${viaText[via]}`, "success"),
    onError: (err, { action }) => toast(`"${action.name}" didn't run: ${err.message}`, "danger"),
  });
}
