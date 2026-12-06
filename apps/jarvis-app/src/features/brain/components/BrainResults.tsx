import type { UseQueryResult } from "@tanstack/react-query";
import type { BrainPage } from "@superskill/protocol";
import { useNow } from "../../../shared/hooks/useNow";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Notice } from "../../../shared/ui/Notice";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { BrainResultRow } from "./BrainResultRow";

const TICK_MS = 60_000;

/** Results for a query, with loading, error and no-match states, under a counted header. */
export function BrainResults({ query, results, title = "Results", emptyTitle }: { query: string; results: UseQueryResult<BrainPage[]>; title?: string; emptyTitle?: string }) {
  const now = useNow(TICK_MS);
  return (
    <div aria-live="polite">
      <SectionHeader className="px-3" count={results.data?.length}>
        {title}
      </SectionHeader>
      {results.isPending ? <Skeleton className="h-40 rounded-lg" /> : null}
      {results.isError ? (
        <Notice tone="danger" title="Search failed">
          {results.error.message}
        </Notice>
      ) : null}
      {results.data?.length === 0 ? <EmptyState title={emptyTitle ?? `Nothing matches “${query}”`}>Try a project, a person, or a word from a decision.</EmptyState> : null}
      <ul className="flex flex-col">
        {results.data?.map((p) => (
          <li key={p.slug}>
            <BrainResultRow page={p} now={now} />
          </li>
        ))}
      </ul>
    </div>
  );
}
