import { Bot } from "lucide-react";
import type { AgentId } from "@superskill/protocol";
import { AgentIdSchema } from "@superskill/protocol";
import { SelectPill } from "../../../shared/ui/SelectPill";
import { useAgents } from "../../computer/hooks/useComputer";

/** Hidden when there's no real choice. Unavailable agents stay visible, disabled, with the reason. */
export function AgentPicker({ value, onChange }: { value: AgentId | null; onChange: (a: AgentId) => void }) {
  const { agents, defaultAgent, hasChoice } = useAgents();
  if (!hasChoice) return null;
  const selected = value ?? defaultAgent?.id ?? "";
  const options = agents.map((a) => ({
    value: a.id,
    label: a.available ? `${a.name}${a.isDefault ? " (default)" : ""}` : `${a.name} - ${a.detail ?? "not available"}`,
    disabled: !a.available,
  }));
  return (
    <SelectPill
      label="Agent"
      value={selected}
      options={options}
      visibleLabel={agents.find((a) => a.id === selected)?.name}
      onChange={(v) => onChange(AgentIdSchema.parse(v))}
      icon={<Bot className="size-4 shrink-0 text-muted" strokeWidth={1.75} />}
    />
  );
}
