import { useState, type ReactNode } from "react";
import { useIsWide } from "../../../shared/hooks/useMediaQuery";
import { ChevronDown } from "lucide-react";
import { projectIcon } from "../../projects/icons";
import type { TaskMode, Workspace } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { useHealth } from "../../computer/hooks/useComputer";
import { ContextPopover, ContextSheet, type ContextPart, type ProjectAction } from "./ContextSheet";
import { NewProjectSheet } from "../../environments/NewProjectSheet";
import { whereIcon, whereLabel, whereOf, type Where } from "../../environments/environments";
import { GithubSheet } from "../../environments/GithubSheet";
import { ServerSheet } from "../../environments/ServerSheet";
import { updateSettings } from "../../settings/store";

function Chip({ icon, label, value, onClick, grow, open, valueClassName }: { icon: ReactNode; label: string; value: string; onClick: (el: HTMLButtonElement) => void; grow?: boolean; open?: boolean; valueClassName?: string }) {
  return (
    <button
      type="button"
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={(e) => onClick(e.currentTarget)}
      aria-label={`${label}: ${value}. Change`}
      className={cx("pressable inline-flex h-9 items-center", grow ? "min-w-0 shrink" : "shrink-0", " gap-1.5 rounded-full bg-surface-2 pr-2.5 pl-3 text-xs font-medium text-fg hover:bg-surface-3 pointer-fine:h-8", open && "bg-surface-3")}
    >
      <span className="shrink-0 text-muted">{icon}</span>
      <span className={cx("truncate", valueClassName)}>{value}</span>
      <ChevronDown className="size-3.5 shrink-0 text-muted" strokeWidth={2} aria-hidden="true" />
    </button>
  );
}

/**
 * Where the next message goes, as chips above the composer: environment and folder. Each
 * opens its own picker; the mode is in the composer's "+" menu. The agent is a setting (Settings > Agent), not a per-message choice.
 */
export function ContextLine({ workspace, workspaces, mode }: { workspace: Workspace; workspaces: Workspace[]; mode: TaskMode }) {
  const [open, setOpen] = useState<{ part: ContextPart; anchor: HTMLElement } | null>(null);
  const wide = useIsWide();
  const part = open?.part ?? null;
  const show = (p: ContextPart) => (el: HTMLElement) => setOpen((cur) => (cur?.part === p ? null : { part: p, anchor: el }));
  const close = () => setOpen(null);
  const computer = useHealth().data?.name ?? "this computer";
  const icon = "size-3.5";
  const ProjectIcon = projectIcon(workspace.icon);
  const WhereIcon = whereIcon[whereOf(workspace)];
  const [env, setEnv] = useState<Exclude<Where, "local"> | null>(null);
  const servers = workspaces.filter((w) => whereOf(w) === "vps");
  // New project / clone happen where the current project lives: its server, or this computer.
  const [action, setAction] = useState<ProjectAction | null>(null);
  const onWhere = (w: Where) => {
    if (w === "local") {
      const local = workspaces.find((x) => whereOf(x) === "local");
      if (local && whereOf(workspace) !== "local") updateSettings({ workspaceId: local.id });
      return;
    }
    setEnv(w);
  };
  return (
    <>
      <div role="group" aria-label="Next message" className="flex min-w-0 items-center gap-2 px-1 pb-1">
        <Chip icon={<WhereIcon className={icon} strokeWidth={2} aria-hidden="true" />} label="Environment" value={whereLabel(workspace)} open={part === "where"} onClick={show("where")} />
        <Chip icon={<ProjectIcon className={icon} strokeWidth={2} aria-hidden="true" />} label="Project" value={workspace.name} open={part === "folder"} onClick={show("folder")} grow />
      </div>
      {/* Desktop: a dropdown on the chip. Phone: a bottom sheet in the thumb zone. */}
      {wide ? (
        <ContextPopover part={part} anchor={open?.anchor ?? null} onClose={close} workspaces={workspaces} workspaceId={workspace.id} mode={mode} computer={computer} onWhere={onWhere} onAction={setAction} />
      ) : (
        <ContextSheet part={part} onClose={close} workspaces={workspaces} workspaceId={workspace.id} mode={mode} computer={computer} onWhere={onWhere} onAction={setAction} />
      )}
      <GithubSheet open={env === "github"} onClose={() => setEnv(null)} />
      <GithubSheet open={action === "clone"} onClose={() => setAction(null)} host={workspace.host} workspaces={workspaces} />
      <NewProjectSheet open={action === "new"} onClose={() => setAction(null)} host={workspace.host} />
      {env === "vps" ? <ServerSheet open onClose={() => setEnv(null)} servers={servers} /> : null}
    </>
  );
}
