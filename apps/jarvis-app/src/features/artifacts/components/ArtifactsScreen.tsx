import { DESKTOP_QUERY, useMediaQuery } from "../../../shared/hooks/useMediaQuery";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useArtifactList } from "../hooks/useArtifacts";
import { closeArtifact, openArtifact, openArtifactId } from "../uiStore";
import { ArtifactList } from "./ArtifactList";
import { OpenArtifact } from "./OpenArtifact";
import { ResizableSplit } from "../../../shared/ui/ResizableSplit";

const SPLIT_KEY = "jarvis.split.artifacts";

/** Everything the agent has shown you. Desktop: list | viewer. Phone: list, viewer as a sheet. */
export function ArtifactsScreen() {
  const list = useArtifactList(null);
  const openId = openArtifactId.use();
  const desktop = useMediaQuery(DESKTOP_QUERY);

  const listPane = (
    <div className="flex h-full min-h-0 flex-col">
      <ScreenHeader title="Artifacts" subtitle="Reports, tables and charts from your tasks" />
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 lg:px-6">
        {list.isPending ? <Skeleton className="h-40 rounded-lg" /> : <ArtifactList artifacts={list.data ?? []} selectedId={openId} onOpen={openArtifact} />}
      </div>
    </div>
  );

  if (!desktop || !openId) return listPane;
  return <ResizableSplit label="Resize artifact list" storageKey={SPLIT_KEY} start={listPane} end={<OpenArtifact id={openId} onClose={closeArtifact} />} />;
}
