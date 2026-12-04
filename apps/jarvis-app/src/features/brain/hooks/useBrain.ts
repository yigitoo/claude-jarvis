import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";

/** The daemon requires a non-empty query (there is no "list recent pages" endpoint). */
export const useBrainSearch = (q: string) =>
  useQuery({ queryKey: queryKeys.brainSearch(q), queryFn: () => api.brainSearch(q), placeholderData: keepPreviousData, enabled: q.length > 0 });

export const useBrainPage = (slug: string) => useQuery({ queryKey: queryKeys.brainPage(slug), queryFn: () => api.brainPage(slug) });

export const brainHref = (slug: string) => `/brain/${encodeURIComponent(slug)}`;
