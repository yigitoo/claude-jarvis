import { useState } from "react";
import { Github, Lock } from "lucide-react";
import { GithubRepoNameSchema, type GithubRepo, type Workspace } from "@superskill/protocol";
import { relative } from "../../shared/lib/format";
import { Button } from "../../shared/ui/Button";
import { Notice } from "../../shared/ui/Notice";
import { SearchField } from "../../shared/ui/SearchField";
import { Sheet } from "../../shared/ui/Sheet";
import { Skeleton } from "../../shared/ui/Skeleton";
import { updateSettings } from "../settings/store";
import { useEnvironmentMutations, useGithubRepos } from "./hooks";

/**
 * Pick one of your GitHub repositories: Jarvis clones it on this computer (with the gh CLI you
 * signed in with) and it becomes a project. Already cloned ones just open.
 */
export function GithubSheet({ open, onClose, host, workspaces = [] }: { open: boolean; onClose: () => void; host?: string; workspaces?: Workspace[] }) {
  const repos = useGithubRepos(open);
  const { clone } = useEnvironmentMutations();
  const [q, setQ] = useState("");
  const [owner, setOwner] = useState<string | null>(null);
  const needle = q.trim().toLowerCase();
  const data = repos.data;
  const ownerOf = (repo: string) => repo.split("/")[0]!.toLowerCase();
  const list = (data?.repos ?? []).filter((r) => (!owner || ownerOf(r.repo) === owner.toLowerCase()) && (!needle || `${r.repo} ${r.description ?? ""}`.toLowerCase().includes(needle)));
  const owners = data?.owners ?? [];
  const countOf = (o: string) => (data?.repos ?? []).filter((r) => ownerOf(r.repo) === o.toLowerCase()).length;
  const typed = GithubRepoNameSchema.safeParse(q.trim()).success && !data?.repos.some((r) => r.repo.toLowerCase() === needle) ? q.trim() : null;
  const now = Date.now();

  /** The project this repository already is where we're cloning: here, or on the server. */
  const openId = (r: Pick<GithubRepo, "repo" | "workspaceId">) => (host ? (workspaces.find((w) => w.host === host && w.repo?.toLowerCase() === r.repo.toLowerCase())?.id ?? null) : r.workspaceId);
  const pick = (r: Pick<GithubRepo, "repo" | "workspaceId">) => {
    // On a server, "already cloned" means a project there from this repository, not the clone here.
    const there = host ? workspaces.find((w) => w.host === host && w.repo?.toLowerCase() === r.repo.toLowerCase()) : null;
    if (host && there) {
      updateSettings({ workspaceId: there.id });
      onClose();
      return;
    }
    if (!host && r.workspaceId) {
      updateSettings({ workspaceId: r.workspaceId });
      onClose();
      return;
    }
    clone.mutate({ repo: r.repo, ...(host ? { host } : {}) }, { onSuccess: onClose });
  };
  const busy = (repo: string) => clone.isPending && clone.variables?.repo === repo;

  return (
    <Sheet open={open} onClose={onClose} title={host ? `Clone on ${host.replace(/^[^@]*@/, "")}` : "Work on a GitHub repository"}
      description={host ? `Jarvis clones it into ~/.jarvis/repos on ${host.replace(/^[^@]*@/, "")} with the server's own GitHub sign-in, and tasks run there.` : "Jarvis clones it on this computer and runs tasks there. Pushing still asks you first."}>
      <div className="flex flex-col gap-3 px-4 pt-1 pb-5">
        {repos.isError ? <Notice tone="danger" title="Couldn't load your repositories">{repos.error.message}</Notice> : null}
        {data?.status === "missing" ? (
          <Notice title="The GitHub CLI isn't installed">
            Run <code className="font-mono">brew install gh</code> and then <code className="font-mono">gh auth login</code> on this computer, then come back here.
          </Notice>
        ) : null}
        {data?.status === "signed-out" ? (
          <Notice title="Sign in to GitHub first">
            Run <code className="font-mono">gh auth login</code> on this computer. Jarvis uses that sign-in; it never sees your password.
          </Notice>
        ) : null}
        {data?.status === "ready" ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted">
                Signed in as <span className="font-medium text-fg">{data.account}</span> · {data.repos.length} repositories{owners.length > 1 ? ` in ${owners.length} accounts` : ""}
              </span>
            </div>
            <SearchField label="Search repositories" placeholder="Search, or type owner/name" value={q} onChange={setQ} />
            {owners.length > 1 ? (
              <div role="group" aria-label="Account or organization" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
                {[null, ...owners].map((o) => {
                  const on = owner === o;
                  return (
                    <button
                      key={o ?? "all"}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setOwner(o)}
                      className={`pressable inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs ring-1 pointer-fine:min-h-7 ${on ? "bg-fg text-bg ring-fg" : "text-muted ring-line hover:bg-surface-2 hover:text-fg"}`}
                    >
                      {o ?? "All"}
                      <span className="tabular-nums opacity-70">{o ? countOf(o) : data.repos.length}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </>
        ) : null}
        {repos.isPending ? (
          <div className="flex flex-col gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 rounded-md" />
            ))}
          </div>
        ) : null}
        {typed ? (
          <Button onClick={() => pick({ repo: typed, workspaceId: null })} loading={busy(typed)}>
            <Github className="size-4" strokeWidth={2} aria-hidden="true" />
            Clone {typed}
          </Button>
        ) : null}
        {data?.status === "ready" ? (
          <ul className="-mx-3 flex max-h-[min(55dvh,480px)] flex-col overflow-y-auto">
            {list.map((r) => (
              <li key={r.repo}>
                <button
                  type="button"
                  onClick={() => pick(r)}
                  disabled={clone.isPending}
                  className="pressable flex min-h-14 w-full items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-surface-2 disabled:opacity-60 pointer-fine:min-h-12"
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-center gap-1.5 truncate text-sm font-medium">
                      <span className="truncate">{r.repo}</span>
                      {r.private ? <Lock className="size-3 shrink-0 text-subtle" strokeWidth={2} aria-label="Private" /> : null}
                    </span>
                    <span className="truncate text-xs text-muted">{r.description ?? `Updated ${relative(r.updatedAt, now)}`}</span>
                  </span>
                  <span className={openId(r) ? "text-xs font-medium text-signal-text" : "text-xs text-muted"}>{busy(r.repo) ? "Cloning…" : openId(r) ? "Open" : "Clone"}</span>
                </button>
              </li>
            ))}
            {list.length === 0 && !typed ? <li className="px-3 py-6 text-center text-sm text-muted">No repository matches “{q}”.</li> : null}
          </ul>
        ) : null}
      </div>
    </Sheet>
  );
}
