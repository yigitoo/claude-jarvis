import type { Artifact } from "@superskill/protocol";
import { useNow } from "../../../shared/hooks/useNow";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { SectionLabel } from "../../../shared/ui/SectionLabel";
import { ArtifactListItem } from "./ArtifactListItem";

const TICK_MS = 30_000;

/** Pinned first, then newest. */
export function ArtifactList({ artifacts, selectedId, onOpen }: { artifacts: Artifact[]; selectedId: string | null; onOpen: (id: string) => void }) {
  const now = useNow(TICK_MS);
  const pinned = artifacts.filter((a) => a.pinned);
  const rest = artifacts.filter((a) => !a.pinned);
  if (artifacts.length === 0) {
    return (
      <EmptyState title="No artifacts yet">
        Ask for a report, a table or a chart ("make me a report of this week's commits") and it shows up here, live.
      </EmptyState>
    );
  }
  const group = (title: string, list: Artifact[]) =>
    list.length ? (
      <section aria-label={title}>
        <SectionLabel>{title}</SectionLabel>
        <ul className="-mx-2">
          {list.map((a) => (
            <li key={a.id}>
              <ArtifactListItem artifact={a} now={now} selected={a.id === selectedId} onOpen={() => onOpen(a.id)} />
            </li>
          ))}
        </ul>
      </section>
    ) : null;
  return (
    <div className="flex flex-col gap-4">
      {group("Pinned", pinned)}
      {group(pinned.length ? "Recent" : "All", rest)}
    </div>
  );
}
