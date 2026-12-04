import type { Artifact } from "@superskill/protocol";
import { createStore } from "../../shared/lib/createStore";

/** Which artifact is on screen, and a pending "focus" request from the agent. */
export const openArtifactId = createStore<string | null>(null);
export const focusRequest = createStore<Pick<Artifact, "id" | "taskId"> | null>(null);

export const openArtifact = (id: string) => openArtifactId.set(id);
export const closeArtifact = () => openArtifactId.set(null);
