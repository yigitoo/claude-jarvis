import { useState } from "react";
import { Search } from "lucide-react";
import { useDebounced } from "../../../shared/hooks/useDebounced";
import { useNow } from "../../../shared/hooks/useNow";
import { Button } from "../../../shared/ui/Button";
import { Notice } from "../../../shared/ui/Notice";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useHealth } from "../../computer/hooks/useComputer";
import { BrainResultRow } from "../../brain/components/BrainResultRow";
import { BrainResults } from "../../brain/components/BrainResults";
import { MemoryEditBox } from "../../brain/components/MemoryEditBox";
import { MemoryTable } from "../../brain/components/MemoryTable";
import { useBrainPages, useBrainPinned, useBrainSearch } from "../../brain/hooks/useBrain";
import { MEMORY_GROUPS, memoryGroups } from "../../brain/memoryGroups";

const EMPTY: Record<string, string> = {
  you: "Nothing about you yet. Tell Jarvis below: “I'm a student at YTÜ”, “keep answers short”.",
  projects: "Projects show up here as Jarvis works in them.",
};

/**
 * What Jarvis remembers, kept in Settings as Claude keeps its own: a few living pages about
 * you, your projects, people and topics that the agents update by themselves. Each chat where
 * something was done adds one line to its project. The box at the bottom tells Jarvis what to
 * remember, change or forget.
 */
export function MemorySection() {
  const [q, setQ] = useState("");
  const query = useDebounced(q.trim(), 200);
  const brain = useHealth().data?.brain;
  const results = useBrainSearch(query);
  const pages = useBrainPages();
  const kept = (useBrainPinned().data ?? []).filter((p) => p.type === "task-digest");
  const now = useNow(60_000);
  const groups = memoryGroups(pages.data ?? []);

  if (brain && !brain.enabled) {
    return (
      <Notice title="Memory is off on this computer">
        Set <code className="font-mono">brain.enabled</code> to <code className="font-mono">true</code> in <code className="font-mono">~/.jarvis/config.json</code>. The daemon picks it up without a restart.
      </Notice>
    );
  }
  return (
    <div className="flex flex-col gap-8">
      <p className="text-sm text-muted">Jarvis keeps this up to date by itself as you talk to it. Every agent reads it before it starts.</p>
      <label className="flex h-10 items-center gap-2 rounded-md bg-surface-2 px-3 text-sm">
        <Search className="size-4 shrink-0 text-subtle" strokeWidth={2} aria-hidden="true" />
        <span className="sr-only">Search memory</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search memory" className="min-w-0 flex-1 bg-transparent text-fg placeholder:text-subtle focus:outline-none" />
      </label>
      {pages.isError ? (
        <Notice tone="danger" title="Couldn't load memory" action={<Button size="sm" onClick={() => void pages.refetch()}>Try again</Button>}>
          {pages.error.message}
        </Notice>
      ) : null}
      {query ? (
        <BrainResults query={query} results={results} title="Results" />
      ) : pages.isPending ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 rounded-lg" />
          ))}
        </div>
      ) : (
        <>
          {MEMORY_GROUPS.filter((g) => g.id === "you" || g.id === "projects" || groups[g.id].length > 0).map((g) => (
            <MemoryTable key={g.id} title={g.title} hint={g.hint} pages={groups[g.id]} now={now} empty={EMPTY[g.id]} />
          ))}
          {kept.length ? (
            <section aria-label="Chat notes kept for good" className="flex flex-col gap-1">
              <SectionHeader count={kept.length}>Chat notes kept for good</SectionHeader>
              <ul className="flex flex-col">
                {kept.map((p) => (
                  <li key={p.slug}>
                    <BrainResultRow page={p} now={now} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
      <MemoryEditBox inline />
    </div>
  );
}
