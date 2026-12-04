import { TaskModeSchema, type AgentId, type TaskMode, type Workspace } from "@superskill/protocol";
import { ChoiceList, type Choice } from "../../../shared/ui/ChoiceList";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { Sheet } from "../../../shared/ui/Sheet";
import { useAgents } from "../../computer/hooks/useComputer";
import { updateSettings } from "../../settings/store";
import { modeHint, modeLabel } from "../../tasks/labels";
import { AgentApprovalNote } from "./AgentApprovalNote";

const modeChoices: Choice<TaskMode>[] = TaskModeSchema.options.map((m) => ({ value: m, label: modeLabel[m], hint: modeHint[m] }));

/** Workspace, agent and mode for the next message. Agents show only when there is a choice. */
export function ContextSheet({ open, onClose, workspaces, workspaceId, agent, mode }: {
  open: boolean;
  onClose: () => void;
  workspaces: Workspace[];
  workspaceId: string;
  agent: AgentId | null;
  mode: TaskMode;
}) {
  const { agents, defaultAgent, hasChoice } = useAgents();
  const agentChoices: Choice<AgentId>[] = agents.map((a) => ({
    value: a.id,
    label: a.name,
    hint: a.available ? (a.isDefault ? "Default" : undefined) : (a.detail ?? "Not available"),
    disabled: !a.available,
  }));
  return (
    <Sheet open={open} onClose={onClose} title="Next message" description="Where Jarvis works, with which agent, and how far it may go.">
      <div className="flex flex-col gap-5 px-3 pt-1 pb-5">
        <section>
          <SectionHeader className="px-3">Workspace</SectionHeader>
          <ChoiceList label="Workspace" value={workspaceId} choices={workspaces.map((w) => ({ value: w.id, label: w.name, hint: w.path }))} onChange={(id) => updateSettings({ workspaceId: id })} />
        </section>
        {hasChoice ? (
          <section>
            <SectionHeader className="px-3">Agent</SectionHeader>
            <ChoiceList label="Agent" value={agent ?? defaultAgent?.id ?? null} choices={agentChoices} onChange={(a) => updateSettings({ agent: a })} />
          </section>
        ) : null}
        <section>
          <SectionHeader className="px-3">Mode</SectionHeader>
          <ChoiceList label="Mode" value={mode} choices={modeChoices} onChange={(m) => updateSettings({ mode: m })} />
        </section>
        <div className="px-3">
          <AgentApprovalNote agent={agent} />
        </div>
      </div>
    </Sheet>
  );
}
