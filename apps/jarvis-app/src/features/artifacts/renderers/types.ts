import type { Artifact } from "@superskill/protocol";

/** Every artifact renderer gets the artifact and its raw content (validated per kind inside). */
export interface ArtifactRendererProps {
  artifact: Artifact;
  content: unknown;
}
