import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { GestureBinding } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { toast } from "../../../shared/toast/toast";

export const useGestureBindings = () => useQuery({ queryKey: queryKeys.gestures, queryFn: () => api.getGestures() });

export function useSaveGestureBindings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (bindings: GestureBinding[]) => api.putGestures(bindings),
    onSuccess: (saved) => qc.setQueryData(queryKeys.gestures, saved),
    onError: (e) => toast(`Couldn't save gestures: ${e.message}`, "danger"),
  });
}
