import { useQuery } from "@tanstack/react-query";
import { ARTIFACT_HTML_CSP, type Artifact } from "@superskill/protocol";
import { api } from "../../../shared/api";

/** Same policy the daemon sends on /view; srcdoc inherits the app's CSP otherwise, so restate it. */
export function withCsp(html: string): string {
  return `<meta http-equiv="Content-Security-Policy" content="${ARTIFACT_HTML_CSP}">${html}`;
}

/** The report HTML, fetched with the bearer token (an iframe src can't send it). */
export const useArtifactHtml = (artifact: Artifact) =>
  useQuery({
    queryKey: ["artifacts", "html", artifact.id, artifact.version],
    queryFn: ({ signal }) => api.viewArtifactHtml(artifact.id, signal),
    staleTime: Infinity,
  });
