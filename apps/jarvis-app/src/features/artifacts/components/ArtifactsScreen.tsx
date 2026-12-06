import { Button } from "../../../shared/ui/Button";
import { useState } from "react";
import { SearchX } from "lucide-react";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Notice } from "../../../shared/ui/Notice";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useArtifactList } from "../hooks/useArtifacts";
import { openArtifact, openArtifactId } from "../uiStore";
import { ArtifactList } from "./ArtifactList";

/** Everything the agent has shown you. The open one shows in ArtifactSheet (popup on desktop, full screen on phones). */
export function ArtifactsScreen() {
  const list = useArtifactList(null);
  const openId = openArtifactId.use();
  const [q, setQ] = useState("");
  const needle = q.trim().toLocaleLowerCase();
  const shown = (list.data ?? []).filter((a) => !needle || a.title.toLocaleLowerCase().includes(needle));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ScreenHeader title="Artifacts" backHref={null} find={{ label: "Search artifacts", placeholder: "Search artifacts", value: q, onChange: setQ }} />
      <div className="page-x min-h-0 flex-1 overflow-y-auto pt-4 pb-8">
        {list.isError ? (
          <Notice tone="danger" title="Couldn't load artifacts" action={<Button size="sm" onClick={() => void list.refetch()}>Try again</Button>}>{list.error.message}</Notice>
        ) : list.isPending ? (
          <Skeleton className="h-40 rounded-lg" />
        ) : needle && shown.length === 0 ? (
          <EmptyState icon={SearchX} title={`No artifact matches “${q.trim()}”`} compact>
            Try another title.
          </EmptyState>
        ) : (
          <ArtifactList artifacts={shown} selectedId={openId} onOpen={openArtifact} />
        )}
      </div>
    </div>
  );
}
