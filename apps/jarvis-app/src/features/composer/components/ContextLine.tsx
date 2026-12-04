import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { AgentId, TaskMode, Workspace } from "@superskill/protocol";
import { useAgents } from "../../computer/hooks/useComputer";
import { modeLabel } from "../../tasks/labels";
import { ContextSheet } from "./ContextSheet";

/** Where the next message goes, in one quiet line: "jarvis · Claude Code · Build". Opens the sheet. */
export function ContextLine({ workspace, workspaces, agent, mode }: { workspace: Workspace; workspaces: Workspace[]; agent: AgentId | null; mode: TaskMode }) {
  const [open, setOpen] = useState(false);
  const { nameOf, defaultAgent } = useAgents();
  const agentName = nameOf(agent ?? defaultAgent?.id);
  const parts = [workspace.name, agentName, modeLabel[mode]].filter(Boolean);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Context: ${parts.join(", ")}. Change`}
        className="pressable mx-auto inline-flex h-9 max-w-full items-center gap-1.5 rounded-full px-3 text-xs text-muted hover:bg-surface-2 hover:text-fg"
      >
        <span className="truncate">{parts.join("  ·  ")}</span>
        <ChevronDown className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      </button>
      <ContextSheet open={open} onClose={() => setOpen(false)} workspaces={workspaces} workspaceId={workspace.id} agent={agent} mode={mode} />
    </>
  );
}
