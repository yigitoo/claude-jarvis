import { Skeleton } from "../../../shared/ui/Skeleton";
import { Notice } from "../../../shared/ui/Notice";
import { useArtifactContent } from "../hooks/useArtifacts";
import { ArtifactViewer } from "./ArtifactViewer";

/** Viewer for an artifact known only by id (the open one). */
export function OpenArtifact({ id, onClose }: { id: string; onClose?: () => void }) {
  const content = useArtifactContent(id);
  if (content.isError) {
    return (
      <div className="p-5">
        <Notice tone="danger" title="This artifact is gone">It may have been deleted on the computer.</Notice>
      </div>
    );
  }
  if (!content.data) return <Skeleton className="m-5 h-48 rounded-lg" />;
  return <ArtifactViewer artifact={content.data.artifact} onClose={onClose} />;
}
