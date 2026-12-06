import { useQuery } from "@tanstack/react-query";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";

/** The daemon caches the forecast for 10 minutes; ask about as often. */
const POLL_MS = 10 * 60_000;

/** GET /v1/system/weather (Istanbul, Open-Meteo); an older daemon or no network reads as unavailable. */
export function useWeather() {
  return useQuery({
    queryKey: queryKeys.weather,
    queryFn: ({ signal }) => api.weather(signal),
    refetchInterval: POLL_MS,
    staleTime: POLL_MS / 2,
    retry: false,
  });
}
