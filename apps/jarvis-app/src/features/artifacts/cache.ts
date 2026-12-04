import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { Artifact, ArtifactContent } from "@superskill/protocol";
import { queryKeys } from "../../shared/api/queryKeys";
import type { EventHandler } from "../live/types";
import { isFresh } from "../../shared/lib/freshness";
import { closeArtifact, focusRequest, openArtifactId } from "./uiStore";

const LIST_PREFIX = ["artifacts", "list"] as const;

function belongsTo(listKey: QueryKey, a: Artifact): boolean {
  const taskId = listKey[2] as string | null;
  return taskId === null || taskId === a.taskId;
}

/** Newest first; replace in place when known. */
export function upsertArtifact(qc: QueryClient, a: Artifact): void {
  for (const [key, list] of qc.getQueriesData<Artifact[]>({ queryKey: LIST_PREFIX })) {
    if (!list || !belongsTo(key, a)) continue;
    const exists = list.some((x) => x.id === a.id);
    qc.setQueryData(key, exists ? list.map((x) => (x.id === a.id ? a : x)) : [a, ...list]);
  }
  const content = qc.getQueryData<ArtifactContent>(queryKeys.artifact(a.id));
  if (content && content.artifact.version !== a.version) void qc.invalidateQueries({ queryKey: queryKeys.artifact(a.id) });
  else if (content) qc.setQueryData(queryKeys.artifact(a.id), { ...content, artifact: a });
}

export function removeArtifactFromCache(qc: QueryClient, id: string): void {
  for (const [key, list] of qc.getQueriesData<Artifact[]>({ queryKey: LIST_PREFIX })) {
    if (list) qc.setQueryData(key, list.filter((x) => x.id !== id));
  }
  qc.removeQueries({ queryKey: queryKeys.artifact(id) });
}

export const artifactsEventHandler: EventHandler = (e, { qc }) => {
  if (e.type === "artifact.updated") {
    upsertArtifact(qc, e.artifact);
    if (e.artifact.placement === "focus" && isFresh(e.at)) focusRequest.set({ id: e.artifact.id, taskId: e.artifact.taskId });
    return;
  }
  if (e.type === "artifact.deleted") {
    removeArtifactFromCache(qc, e.artifactId);
    if (openArtifactId.get() === e.artifactId) closeArtifact();
  }
};
