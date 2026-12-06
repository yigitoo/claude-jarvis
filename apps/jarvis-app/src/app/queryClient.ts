import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "../shared/api";

const DEFAULT_STALE_MS = 15_000;
const MAX_RETRIES = 2;
const HTTP_SERVER_ERROR = 500;

/** Retry network/5xx failures a little; never retry a client error. */
export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: DEFAULT_STALE_MS,
        refetchOnWindowFocus: true,
        // Offline the saved copy is shown as it is, instead of waiting for a network that isn't there.
        networkMode: "offlineFirst",
        retry: (count, err) => {
          const clientError = err instanceof ApiError && err.status !== null && err.status < HTTP_SERVER_ERROR;
          return !clientError && count < MAX_RETRIES;
        },
      },
    },
  });
}
