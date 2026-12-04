import { useQuery } from "@tanstack/react-query";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";

const STATUS_STALE_MS = 30_000;

/** GET /v1/speech/tts/status; an older daemon without it (404) reads as "not available". */
export const useTtsStatus = () =>
  useQuery({ queryKey: queryKeys.ttsStatus, queryFn: ({ signal }) => api.ttsStatus(signal), staleTime: STATUS_STALE_MS, retry: false });
