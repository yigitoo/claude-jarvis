import { useQuery } from "@tanstack/react-query";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { usePageVisible } from "../../../shared/hooks/usePageVisible";

/** How often the HUD reads the computer's load while it is open and visible. */
const POLL_MS = 3000;

/** GET /v1/system/stats while the HUD is on screen; an older daemon without it (404) reads as unavailable. */
export function useSystemStats() {
  const visible = usePageVisible();
  return useQuery({
    queryKey: queryKeys.systemStats,
    queryFn: ({ signal }) => api.systemStats(signal),
    refetchInterval: visible ? POLL_MS : false,
    retry: false,
    staleTime: POLL_MS / 2,
  });
}
