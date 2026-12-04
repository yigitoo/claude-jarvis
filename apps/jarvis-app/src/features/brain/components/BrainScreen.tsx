import { useId, useState } from "react";
import { Search } from "lucide-react";
import { useDebounced } from "../../../shared/hooks/useDebounced";
import { useNow } from "../../../shared/hooks/useNow";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Notice } from "../../../shared/ui/Notice";
import { SectionLabel } from "../../../shared/ui/SectionLabel";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { Spinner } from "../../../shared/ui/Spinner";
import { useHealth } from "../../computer/hooks/useComputer";
import { useBrainSearch } from "../hooks/useBrain";
import { BrainResultRow } from "./BrainResultRow";

const SEARCH_DEBOUNCE_MS = 200;
const TICK_MS = 60_000;

/** Search the shared memory every agent reads and writes. */
export function BrainScreen() {
  const [q, setQ] = useState("");
  const query = useDebounced(q.trim(), SEARCH_DEBOUNCE_MS);
  const results = useBrainSearch(query);
  const health = useHealth();
  const now = useNow(TICK_MS);
  const inputId = useId();
  const pages = health.data?.brain?.pages;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader title="Brain" backHref={null} subtitle={pages !== undefined ? `${pages} pages of shared memory` : "Shared memory"} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 py-4 wide:px-6">
          <label htmlFor={inputId} className="sr-only">Search the brain</label>
          <div className="flex h-11 items-center gap-2 rounded-md border border-line-strong bg-surface px-3 focus-within:border-fg/40 pointer-fine:h-9">
            <Search className="size-4 shrink-0 text-subtle" aria-hidden="true" />
            <input
              id={inputId}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search decisions, projects, people…"
              enterKeyHint="search"
              className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-subtle pointer-fine:text-sm"
            />
            {results.isFetching ? <Spinner className="size-4 text-subtle" /> : null}
          </div>
          {health.data?.brain && !health.data.brain.enabled ? (
            <div className="mt-4">
              <Notice title="The brain is off on this computer">Turn it on with <code className="font-mono">jarvis brain enable</code>.</Notice>
            </div>
          ) : null}
          <div className="mt-4">
            <SectionLabel>{query ? "Results" : "Recently updated"}</SectionLabel>
            {results.isPending ? <Skeleton className="h-40 rounded-lg" /> : null}
            {results.isError ? <Notice tone="danger" title="Search failed">{results.error.message}</Notice> : null}
            {results.data?.length === 0 ? (
              <EmptyState title={query ? `Nothing matches "${query}"` : "The brain is empty"}>
                Finished tasks leave a short digest here: decisions, files touched, follow-ups.
              </EmptyState>
            ) : null}
            <ul className="-mx-2 flex flex-col divide-y divide-line">
              {results.data?.map((p) => (
                <li key={p.slug}>
                  <BrainResultRow page={p} now={now} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
