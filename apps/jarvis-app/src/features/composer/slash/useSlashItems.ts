import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { AgentId } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { useAgents } from "../../computer/hooks/useComputer";
import { jarvisCommands, type SlashItem } from "./slashItems";

/** Skills change when you add one on disk; a short stale time keeps "/" in step without polling. */
const SKILLS_STALE_MS = 15_000;

/**
 * Everything "/" offers: Jarvis's own commands, then the active agent's skills and commands as
 * the daemon reads them from that agent's folders. Fetched only once the menu is opened.
 */
export function useSlashItems(open: boolean, agent: AgentId | null | undefined, workspaceId: string | undefined) {
  const view = useAgents();
  const active = agent ?? view.defaultAgent?.id ?? null;
  const skills = useQuery({
    queryKey: queryKeys.skills(active, workspaceId ?? null),
    queryFn: ({ signal }) => api.listSkills({ ...(active ? { agent: active } : {}), ...(workspaceId ? { workspaceId } : {}) }, signal),
    enabled: open && active !== null,
    staleTime: SKILLS_STALE_MS,
  });
  const items = useMemo<SlashItem[]>(
    () => [
      ...jarvisCommands(view.agents),
      ...(skills.data?.skills ?? []).map((s): SlashItem => ({ type: "agent", name: s.name, description: s.description, kind: s.kind, source: s.source })),
    ],
    [view.agents, skills.data],
  );
  return { items, agent: active, agentName: view.nameOf(active ?? undefined), loading: skills.isPending && open && active !== null };
}
