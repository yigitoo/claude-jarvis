import { toast } from "../../../shared/toast/toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Artifact } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { removeArtifactFromCache, upsertArtifact } from "../cache";
import { closeArtifact, openArtifactId } from "../uiStore";

export const useArtifactList = (taskId: string | null) =>
  useQuery({ queryKey: queryKeys.artifacts(taskId), queryFn: () => api.listArtifacts(taskId ? { taskId } : {}) });

/** Content is keyed by id; the event handler invalidates it when the version moves. */
export const useArtifactContent = (id: string) => useQuery({ queryKey: queryKeys.artifact(id), queryFn: () => api.getArtifact(id) });

export function usePinArtifact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: Artifact) => api.patchArtifact(a.id, { pinned: !a.pinned }),
    onSuccess: (a) => upsertArtifact(qc, a),
    onError: (e) => toast("Couldn't change the artifact", "danger", { description: e instanceof Error ? e.message : undefined }),
  });
}

export function useDeleteArtifact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteArtifact(id),
    onSuccess: (_r, id) => {
      removeArtifactFromCache(qc, id);
      if (openArtifactId.get() === id) closeArtifact();
    },
    onError: (e) => toast("Couldn't delete the artifact", "danger", { description: e instanceof Error ? e.message : undefined }),
  });
}
