import type { UseQueryResult } from "@tanstack/react-query";
import type { BrainPage } from "@superskill/protocol";
import { useNow } from "../../../shared/hooks/useNow";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Notice } from "../../../shared/ui/Notice";
import { SectionLabel } from "../../../shared/ui/SectionLabel";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { BrainResultRow } from "./BrainResultRow";

const TICK_MS = 60_000;

/** Results for a non-empty query, with loading, error and no-match states. */
export function BrainResults({ query, results }: { query: string; results: UseQueryResult<BrainPage[]> }) {
  const now = useNow(TICK_MS);
  return (
    <div aria-live="polite">
      <SectionLabel>Results</SectionLabel>
      {results.isPending ? <Skeleton className="h-40 rounded-lg" /> : null}
      {results.isError ? (
        <Notice tone="danger" title="Search failed">
          {results.error.message}
        </Notice>
      ) : null}
      {results.data?.length === 0 ? <EmptyState title={`Nothing matches "${query}"`}>Try a project, a person, or a word from a decision.</EmptyState> : null}
      <ul className="-mx-2 flex flex-col divide-y divide-line">
        {results.data?.map((p) => (
          <li key={p.slug}>
            <BrainResultRow page={p} now={now} />
          </li>
        ))}
      </ul>
    </div>
  );
}
