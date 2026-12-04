import type { AgentId } from "@superskill/protocol";
import { ChoiceList, type Choice } from "../../../shared/ui/ChoiceList";
import { useAgents } from "../../computer/hooks/useComputer";
import { AgentApprovalNote } from "../../composer/components/AgentApprovalNote";
import { updateSettings, useSettings } from "../store";
import { SettingsGroup } from "./SettingsGroup";

/** Which coding agent runs new tasks. Set once here, not per message. */
export function AgentSection() {
  const settings = useSettings();
  const { agents, defaultAgent } = useAgents();
  if (agents.length === 0) return null;
  const choices: Choice<AgentId>[] = agents.map((a) => ({
    value: a.id,
    label: a.name,
    hint: a.available ? (a.isDefault ? "Default on this computer" : undefined) : (a.detail ?? "Not installed on this computer"),
    disabled: !a.available,
  }));
  return (
    <SettingsGroup title="Agent">
      <div className="-mx-3">
        <ChoiceList label="Agent for new tasks" value={settings.agent ?? defaultAgent?.id ?? null} choices={choices} onChange={(a) => updateSettings({ agent: a })} />
      </div>
      <div className="pt-2 pb-1">
        <AgentApprovalNote agent={settings.agent} />
      </div>
    </SettingsGroup>
  );
}
