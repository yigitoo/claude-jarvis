import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import type { Workspace } from "@superskill/protocol";
import { useNow } from "../../../shared/hooks/useNow";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { Notice } from "../../../shared/ui/Notice";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { SearchField } from "../../../shared/ui/SearchField";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useWorkspaces } from "../../computer/hooks/useComputer";
import { updateSettings, useSettings } from "../../settings/store";
import { useAllRecentTasks } from "../../tasks/hooks/useTasks";
import { lastActivityByWorkspace } from "../lastActivity";
import { ProjectRow } from "./ProjectRow";

const TICK_MS = 60_000;

/** The folders this computer lets Jarvis work in. Picking one makes it the chat's workspace. */
export function ProjectsScreen() {
  const workspaces = useWorkspaces();
  const tasks = useAllRecentTasks();
  const { workspaceId } = useSettings();
  const [q, setQ] = useState("");
  const [, navigate] = useLocation();
  const now = useNow(TICK_MS);
  const last = useMemo(() => lastActivityByWorkspace(tasks.data?.items ?? []), [tasks.data]);

  const needle = q.trim().toLowerCase();
  const list = (workspaces.data ?? []).filter((w) => !needle || `${w.name} ${w.path}`.toLowerCase().includes(needle));
  const current = list.filter((w) => w.id === workspaceId);
  const others = list.filter((w) => w.id !== workspaceId);
  const open = (w: Workspace) => {
    updateSettings({ workspaceId: w.id });
    navigate("/");
  };
  const group = (title: string, items: Workspace[]) =>
    items.length ? (
      <section aria-label={title}>
        <SectionHeader className="px-3" count={items.length}>{title}</SectionHeader>
        <ul>
          {items.map((w) => (
            <li key={w.id}>
              <ProjectRow workspace={w} current={w.id === workspaceId} lastAt={last.get(w.id)} now={now} onOpen={() => open(w)} />
            </li>
          ))}
        </ul>
      </section>
    ) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader title="Projects" backHref={null} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-3 pt-2 pb-6 wide:px-6">
          <SearchField label="Search projects" placeholder="Search projects" value={q} onChange={setQ} />
          {workspaces.isError ? <Notice tone="danger" title="Couldn't load projects">{workspaces.error.message}</Notice> : null}
          {workspaces.isPending ? <Skeleton className="h-32" /> : null}
          {group("Current", current)}
          {group("All", others)}
          {workspaces.isSuccess && list.length === 0 ? (
            <EmptyState title={needle ? `No project matches “${q}”` : "No projects yet"}>
              Projects are folders you allow on the computer: <code className="font-mono text-xs">jarvis workspace add ~/code/my-app</code>.
            </EmptyState>
          ) : null}
        </div>
      </div>
    </div>
  );
}
