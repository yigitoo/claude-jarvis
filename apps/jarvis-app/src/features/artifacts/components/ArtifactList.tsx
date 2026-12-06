import { Shapes } from "lucide-react";
import type { Artifact } from "@superskill/protocol";
import { useNow } from "../../../shared/hooks/useNow";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { ArtifactListItem } from "./ArtifactListItem";

const TICK_MS = 30_000;

/** Pinned first, then newest. */
export function ArtifactList({ artifacts, selectedId, onOpen }: { artifacts: Artifact[]; selectedId: string | null; onOpen: (id: string) => void }) {
  const now = useNow(TICK_MS);
  const pinned = artifacts.filter((a) => a.pinned);
  const rest = artifacts.filter((a) => !a.pinned);
  if (artifacts.length === 0) {
    return (
      <EmptyState icon={Shapes} title="No artifacts yet">
        Ask for a report, a table or a chart, like “make me a report of this week's commits”, and it appears here, live.
      </EmptyState>
    );
  }
  const group = (title: string, list: Artifact[]) =>
    list.length ? (
      <section aria-label={title}>
        <SectionHeader count={list.length}>{title}</SectionHeader>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3">
          {list.map((a) => (
            <li key={a.id} className="h-full">
              <ArtifactListItem artifact={a} now={now} selected={a.id === selectedId} onOpen={() => onOpen(a.id)} />
            </li>
          ))}
        </ul>
      </section>
    ) : null;
  return (
    <div className="flex flex-col gap-6">
      {group("Pinned", pinned)}
      {group(pinned.length ? "Recent" : "All", rest)}
    </div>
  );
}
