import { useState } from "react";
import { useDebounced } from "../../../shared/hooks/useDebounced";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Notice } from "../../../shared/ui/Notice";
import { useHealth, useWorkspaces } from "../../computer/hooks/useComputer";
import { useSettings } from "../../settings/store";
import { useBrainSearch } from "../hooks/useBrain";
import { BrainResults } from "./BrainResults";
import { BrainSearchField } from "./BrainSearchField";

const SEARCH_DEBOUNCE_MS = 200;

/**
 * Search the shared memory every agent reads and writes. With no query it is not empty when
 * there are pages: it lists what the brain knows about the current workspace.
 */
export function BrainScreen() {
  const [q, setQ] = useState("");
  const query = useDebounced(q.trim(), SEARCH_DEBOUNCE_MS);
  const brain = useHealth().data?.brain;
  const { workspaceId } = useSettings();
  const workspace = useWorkspaces().data?.find((w) => w.id === workspaceId);
  const landing = brain?.enabled && brain.pages > 0 ? (workspace?.name ?? "") : "";
  const shown = query || landing;
  const results = useBrainSearch(shown);
  const subtitle = brain ? `${brain.pages} pages of shared memory` : "Shared memory";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader title="Memory" backHref={null} subtitle={subtitle} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-4 wide:px-6">
          <BrainSearchField value={q} onChange={setQ} busy={results.isFetching} />
          {brain && !brain.enabled ? (
            <Notice title="The brain is off on this computer">
              Set <code className="font-mono">brain.enabled</code> to <code className="font-mono">true</code> in <code className="font-mono">~/.jarvis/config.json</code> (or in
              the folder <code className="font-mono">JARVIS_HOME</code> points to). The daemon picks it up without a restart.
            </Notice>
          ) : null}
          {shown ? (
            <BrainResults query={shown} results={results} title={query ? "Results" : `About ${landing}`} emptyTitle={query ? undefined : `${brain?.pages ?? 0} pages, none about ${landing} yet. Search above.`} />
          ) : (
            <EmptyState title="Nothing in the brain yet">
              Finished tasks leave a short digest here: decisions, files touched, follow-ups. Agents add pages with <code className="font-mono">jarvis brain add</code> or the{" "}
              <code className="font-mono">jarvis mcp</code> server.
            </EmptyState>
          )}
        </div>
      </div>
    </div>
  );
}
