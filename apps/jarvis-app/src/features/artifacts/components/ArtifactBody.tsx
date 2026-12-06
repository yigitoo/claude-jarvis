import { Suspense } from "react";
import type { Artifact } from "@superskill/protocol";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { Notice } from "../../../shared/ui/Notice";
import { useArtifactContent } from "../hooks/useArtifacts";
import { artifactRegistry } from "../registry";

const Loading = () => <Skeleton className="m-5 h-48 rounded-lg" />;

/** Loads the content and hands it to the kind's renderer from the registry. */
export function ArtifactBody({ artifact }: { artifact: Artifact }) {
  const content = useArtifactContent(artifact.id);
  const { Renderer } = artifactRegistry[artifact.kind];
  if (content.isError) {
    return (
      <div className="p-5">
        <Notice tone="danger" title="Couldn't load this artifact">{content.error.message}</Notice>
      </div>
    );
  }
  if (!content.data) return <Loading />;
  return (
    <Suspense fallback={<Loading />}>
      {/* Keyed by version: a renderer that failed on v1 starts fresh when a fixed v2 arrives. */}
      <Renderer key={content.data.artifact.version} artifact={content.data.artifact} content={content.data.content} />
    </Suspense>
  );
}
