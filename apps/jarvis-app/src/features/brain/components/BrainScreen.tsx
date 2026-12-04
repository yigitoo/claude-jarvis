import { useState } from "react";
import { useDebounced } from "../../../shared/hooks/useDebounced";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Notice } from "../../../shared/ui/Notice";
import { useHealth } from "../../computer/hooks/useComputer";
import { useBrainSearch } from "../hooks/useBrain";
import { BrainResults } from "./BrainResults";
import { BrainSearchField } from "./BrainSearchField";

const SEARCH_DEBOUNCE_MS = 200;

/** Search the shared memory every agent reads and writes. */
export function BrainScreen() {
  const [q, setQ] = useState("");
  const query = useDebounced(q.trim(), SEARCH_DEBOUNCE_MS);
  const results = useBrainSearch(query);
  const brain = useHealth().data?.brain;
  const subtitle = brain ? `${brain.pages} pages of shared memory` : "Shared memory";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader title="Brain" backHref={null} subtitle={subtitle} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-4 wide:px-6">
          <BrainSearchField value={q} onChange={setQ} busy={results.isFetching} />
          {brain && !brain.enabled ? (
            <Notice title="The brain is off on this computer">
              Turn it on with <code className="font-mono">jarvis brain enable</code>.
            </Notice>
          ) : null}
          {query ? (
            <BrainResults query={query} results={results} />
          ) : (
            <EmptyState title="Search shared memory">Finished tasks leave a short digest here: decisions, files touched, follow-ups. Every agent reads and writes it.</EmptyState>
          )}
        </div>
      </div>
    </div>
  );
}
