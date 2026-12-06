import { Skeleton } from "../../../shared/ui/Skeleton";
import { useArtifactHtml, withCsp } from "../hooks/useArtifactHtml";
import { InvalidContent } from "./InvalidContent";
import type { ArtifactRendererProps } from "./types";

/**
 * Self-contained HTML report in an opaque-origin sandbox: scripts may run, but without
 * allow-same-origin it can't read the token, storage, or this page, and the CSP blocks network.
 */
export default function HtmlArtifact({ artifact }: ArtifactRendererProps) {
  const html = useArtifactHtml(artifact);
  if (html.isPending) return <Skeleton className="m-5 h-64 rounded-lg" />;
  if (html.isError) return <InvalidContent kind="HTML" detail={html.error.message} />;
  return (
    <iframe
      title={artifact.title}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      srcDoc={withCsp(html.data)}
      // Light inside, matching the white canvas: a dark parent (the HUD) would otherwise make the report pick light text for a white page.
      className="block h-full min-h-[60dvh] w-full border-0 bg-white [color-scheme:light]"
    />
  );
}
