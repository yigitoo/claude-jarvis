import { useState } from "react";
import type React from "react";
import { Github, Plus, Server, Trash2 } from "lucide-react";
import type { Workspace } from "@superskill/protocol";
import { Button } from "../../../shared/ui/Button";
import { useWorkspaces } from "../../computer/hooks/useComputer";
import { locationHint, whereOf } from "../../environments/environments";
import { GithubSheet } from "../../environments/GithubSheet";
import { useEnvironmentMutations, useGithubRepos } from "../../environments/hooks";
import { ServerSheet } from "../../environments/ServerSheet";
import { SettingsGroup } from "./SettingsGroup";
import { BrandMark } from "../../../shared/brand/BrandMark";
import { deleteAfterConfirm } from "../../../shared/ui/confirmDelete";

/** The same tile the Agents list uses, so the two sections line up. */
function Tile({ children }: { children: React.ReactNode }) {
  return (
    <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-fg ring-1 ring-line">
      {children}
    </span>
  );
}

function Row({ w, onRemove, busy }: { w: Workspace; onRemove: () => void; busy: boolean }) {
  const Icon = w.host ? Server : Github;
  return (
    <li className="flex min-h-12 items-center gap-3 py-1.5">
      <Icon className="size-4.5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm">{w.name}</span>
        <span className="truncate font-mono text-[11px] text-subtle">{locationHint(w)}</span>
      </span>
      <button
        type="button"
        onClick={onRemove}
        disabled={busy}
        aria-label={`Remove ${w.name}`}
        className="pressable inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-danger disabled:opacity-50 pointer-fine:size-8"
      >
        <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
    </li>
  );
}

/** GitHub sign-in state, cloned repositories and servers: everything beyond local folders. */
export function EnvironmentsSection() {
  const list = useWorkspaces().data ?? [];
  const ghQuery = useGithubRepos();
  const gh = ghQuery.data;
  const { remove } = useEnvironmentMutations();
  const [sheet, setSheet] = useState<"github" | "vps" | null>(null);
  const repos = list.filter((w) => whereOf(w) === "github");
  const servers = list.filter((w) => whereOf(w) === "vps");
  const ghText = ghQuery.isError ? "Couldn't check GitHub" : !gh ? "Checking…" : gh.status === "ready" ? `Signed in as ${gh.account}` : gh.status === "missing" ? "GitHub CLI not installed" : "Not signed in (gh auth login)";

  return (
    <SettingsGroup title="Environments">
      <div className="flex flex-col gap-1 py-3.5">
        <div className="flex min-h-12 items-center gap-3">
          <Tile>
            <BrandMark brand="github" className="size-[18px]" />
          </Tile>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-medium">GitHub</span>
            <span className="truncate text-xs text-muted">{ghText}</span>
          </span>
          <Button size="sm" onClick={() => setSheet("github")}>
            <Plus className="size-3.5" strokeWidth={2} aria-hidden="true" />
            Repository
          </Button>
        </div>
        {repos.length ? (
          <ul className="flex flex-col pl-12">
            {repos.map((w) => (
              <Row key={w.id} w={w} busy={remove.isPending && remove.variables?.id === w.id} onRemove={() => deleteAfterConfirm({ title: `Remove ${w.name}?`, description: "Jarvis forgets this repository. Its files on disk stay.", confirmLabel: "Remove" }, () => remove.mutate(w))} />
            ))}
          </ul>
        ) : null}
      </div>
      <div className="flex flex-col gap-1 py-3.5">
        <div className="flex min-h-12 items-center gap-3">
          <Tile>
            <Server className="size-[18px]" strokeWidth={1.75} />
          </Tile>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-medium">Servers</span>
            <span className="truncate text-xs text-muted">{servers.length ? `${servers.length} over SSH` : "Run tasks on your own server over SSH"}</span>
          </span>
          <Button size="sm" onClick={() => setSheet("vps")}>
            <Plus className="size-3.5" strokeWidth={2} aria-hidden="true" />
            Server
          </Button>
        </div>
        {servers.length ? (
          <ul className="flex flex-col pl-12">
            {servers.map((w) => (
              <Row key={w.id} w={w} busy={remove.isPending && remove.variables?.id === w.id} onRemove={() => deleteAfterConfirm({ title: `Remove ${w.name}?`, description: "Jarvis forgets this server and its saved login. The server itself is untouched.", confirmLabel: "Remove" }, () => remove.mutate(w))} />
            ))}
          </ul>
        ) : null}
      </div>
      <GithubSheet open={sheet === "github"} onClose={() => setSheet(null)} />
      {sheet === "vps" ? <ServerSheet open onClose={() => setSheet(null)} servers={[]} /> : null}
    </SettingsGroup>
  );
}
