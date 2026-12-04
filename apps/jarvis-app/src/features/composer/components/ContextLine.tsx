import { useState, type ReactNode } from "react";
import { ChevronDown, FolderClosed, Laptop, SlidersHorizontal } from "lucide-react";
import type { TaskMode, Workspace } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { useHealth } from "../../computer/hooks/useComputer";
import { modeLabel } from "../../tasks/labels";
import { ContextSheet, type ContextPart } from "./ContextSheet";

function Chip({ icon, label, value, onClick, grow }: { icon: ReactNode; label: string; value: string; onClick: () => void; grow?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label}: ${value}. Change`}
      className={cx("pressable inline-flex h-9 items-center", grow ? "min-w-0 shrink" : "shrink-0", " gap-1.5 rounded-full bg-surface-2 pr-2.5 pl-3 text-xs font-medium text-fg hover:bg-surface-3 pointer-fine:h-8")}
    >
      <span className="shrink-0 text-muted">{icon}</span>
      <span className="truncate">{value}</span>
      <ChevronDown className="size-3.5 shrink-0 text-muted" strokeWidth={2} aria-hidden="true" />
    </button>
  );
}

/**
 * Where the next message goes, as chips above the composer: environment, folder, mode. Each
 * opens its own picker. The agent is a setting (Settings > Agent), not a per-message choice.
 */
export function ContextLine({ workspace, workspaces, mode }: { workspace: Workspace; workspaces: Workspace[]; mode: TaskMode }) {
  const [part, setPart] = useState<ContextPart | null>(null);
  const computer = useHealth().data?.name ?? "this computer";
  const icon = "size-3.5";
  return (
    <>
      <div role="group" aria-label="Next task" className="flex min-w-0 items-center gap-2 px-1 pb-1">
        <Chip icon={<Laptop className={icon} strokeWidth={2} aria-hidden="true" />} label="Environment" value="Local" onClick={() => setPart("where")} />
        <Chip icon={<FolderClosed className={icon} strokeWidth={2} aria-hidden="true" />} label="Folder" value={workspace.name} onClick={() => setPart("folder")} grow />
        <Chip icon={<SlidersHorizontal className={icon} strokeWidth={2} aria-hidden="true" />} label="Mode" value={modeLabel[mode]} onClick={() => setPart("mode")} />
      </div>
      <ContextSheet part={part} onClose={() => setPart(null)} workspaces={workspaces} workspaceId={workspace.id} mode={mode} computer={computer} />
    </>
  );
}
