import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";

/** Empty query = most recently updated pages (daemon behaviour; see README protocol notes). */
export const useBrainSearch = (q: string) =>
  useQuery({ queryKey: queryKeys.brainSearch(q), queryFn: () => api.brainSearch(q), placeholderData: keepPreviousData });

export const useBrainPage = (slug: string) => useQuery({ queryKey: queryKeys.brainPage(slug), queryFn: () => api.brainPage(slug) });

export const brainHref = (slug: string) => `/brain/${encodeURIComponent(slug)}`;
