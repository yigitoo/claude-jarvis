import type { AgentId } from "@superskill/protocol";
import { useAgents } from "../../computer/hooks/useComputer";

/** Agents that can't relay approvals run in their own sandbox mode: say so before sending. */
export function AgentApprovalNote({ agent }: { agent: AgentId | null }) {
  const { agents, defaultAgent } = useAgents();
  const info = agents.find((a) => a.id === (agent ?? defaultAgent?.id));
  if (!info || info.supportsApprovals) return null;
  return <p className="text-sm text-muted">{info.name} uses its own sandbox rules; Jarvis can't ask you before risky steps.</p>;
}
