import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { AgentId, AgentInfo } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";

const HEALTH_STALE_MS = 30_000;
const HEALTH_POLL_MS = 60_000;
const WORKSPACES_STALE_MS = 60_000;

export const useHealth = () =>
  useQuery({ queryKey: queryKeys.health, queryFn: ({ signal }) => api.health(signal), staleTime: HEALTH_STALE_MS, refetchInterval: HEALTH_POLL_MS });

export const useWorkspaces = () => useQuery({ queryKey: queryKeys.workspaces, queryFn: () => api.workspaces(), staleTime: WORKSPACES_STALE_MS });

export const useDevices = () => useQuery({ queryKey: queryKeys.devices, queryFn: () => api.devices() });

export interface AgentsView {
  agents: AgentInfo[];
  defaultAgent: AgentInfo | null;
  /** Show a picker only when there is a real choice. */
  hasChoice: boolean;
  nameOf: (id: AgentId | undefined) => string | null;
}

export function useAgents(): AgentsView {
  const { data } = useHealth();
  return useMemo(() => {
    const agents = data?.agents ?? [];
    const defaultAgent = agents.find((a) => a.isDefault) ?? agents.find((a) => a.available) ?? null;
    return {
      agents,
      defaultAgent,
      hasChoice: agents.filter((a) => a.available).length > 1,
      nameOf: (id) => (id ? (agents.find((a) => a.id === id)?.name ?? id) : null),
    };
  }, [data]);
}
