import { Button } from "../../../shared/ui/Button";
import { FolderOpen, SearchX } from "lucide-react";
import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import type { Workspace } from "@superskill/protocol";
import { useNow } from "../../../shared/hooks/useNow";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { Notice } from "../../../shared/ui/Notice";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useWorkspaces } from "../../computer/hooks/useComputer";
import { updateSettings, useSettings } from "../../settings/store";
import { useAllRecentTasks } from "../../tasks/hooks/useTasks";
import { lastActivityByWorkspace } from "../lastActivity";
import { ProjectRow } from "./ProjectRow";
import { ProjectSheet } from "./ProjectSheet";

const TICK_MS = 60_000;

/** The folders this computer lets Jarvis work in. Picking one makes it the chat's workspace. */
export function ProjectsScreen() {
  const workspaces = useWorkspaces();
  const tasks = useAllRecentTasks();
  const { workspaceId } = useSettings();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<{ id: string; section: "icon" | "files" } | null>(null);
  const editingWs = (workspaces.data ?? []).find((w) => w.id === editing?.id) ?? null;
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
  const group = (title: string, items: Workspace[], counted = true) =>
    items.length ? (
      <section aria-label={title}>
        <SectionHeader className="px-3" count={counted ? items.length : undefined}>{title}</SectionHeader>
        <ul>
          {items.map((w) => (
            <li key={w.id}>
              <ProjectRow workspace={w} current={w.id === workspaceId} lastAt={last.get(w.id)} now={now} onOpen={() => open(w)} onCustomize={(section) => setEditing({ id: w.id, section })} />
            </li>
          ))}
        </ul>
      </section>
    ) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader title="Projects" backHref={null} find={{ label: "Search projects", placeholder: "Search projects", value: q, onChange: setQ }} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="page-x flex w-full flex-col gap-6 pt-4 pb-8">
          {workspaces.isError ? <Notice tone="danger" title="Couldn't load projects" action={<Button size="sm" onClick={() => void workspaces.refetch()}>Try again</Button>}>{workspaces.error.message}</Notice> : null}
          {workspaces.isPending ? <Skeleton className="h-32" /> : null}
          {/* There is only ever one current project: no count. The rest are "Other" when it shows. */}
          {group("Current", current, false)}
          {group(current.length ? "Other projects" : "All projects", others)}
          {workspaces.isSuccess && list.length === 0 ? (
            <EmptyState icon={needle ? SearchX : FolderOpen} title={needle ? `No project matches “${q}”` : "No projects yet"} compact={!!needle}>
              {needle ? "Try another name." : "Projects are the folders Jarvis may work in. Allow one when you set Jarvis up on the computer and it shows up here."}
            </EmptyState>
          ) : null}
        </div>
      </div>
      <ProjectSheet workspace={editingWs} section={editing?.section ?? "icon"} onClose={() => setEditing(null)} />
    </div>
  );
}
