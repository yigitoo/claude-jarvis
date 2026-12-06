import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { BrainPage } from "@superskill/protocol";
import { toast } from "../../../shared/toast/toast";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";

/** The daemon requires a non-empty query (there is no "list recent pages" endpoint). */
export const useBrainSearch = (q: string) =>
  useQuery({ queryKey: queryKeys.brainSearch(q), queryFn: () => api.brainSearch(q), placeholderData: keepPreviousData, enabled: q.length > 0 });

export const useBrainPage = (slug: string) => useQuery({ queryKey: queryKeys.brainPage(slug), queryFn: () => api.brainPage(slug) });

export const brainHref = (slug: string) => `/brain/${encodeURIComponent(slug)}`;

/** Everything Jarvis knows, without the per-chat notes (the Memory overview). */
export const useBrainPages = () => useQuery({ queryKey: queryKeys.brainPages, queryFn: () => api.brainPages() });

/** Pages kept for good: they survive deleting the chat that wrote them. */
export const useBrainPinned = () => useQuery({ queryKey: queryKeys.brainPinned, queryFn: () => api.brainPinned() });

/** Keep a page for good, or delete it. Every brain query refreshes after. */
export function useBrainPageMutations() {
  const qc = useQueryClient();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["brain"] });
    void qc.invalidateQueries({ queryKey: queryKeys.health });
  };
  const pin = useMutation({
    mutationFn: ({ slug, pinned }: { slug: string; pinned: boolean }) => api.pinBrainPage(slug, pinned),
    onSuccess: (p: BrainPage) => {
      toast(p.pinned ? "Kept for good" : "No longer kept", p.pinned ? "success" : "neutral", {
        description: p.pinned ? "It stays even if you delete the chat it came from." : "It goes when its chat is deleted.",
      });
      refresh();
    },
    onError: (e) => toast("Couldn't change the page", "danger", { description: e.message }),
  });
  const remove = useMutation({
    mutationFn: (slug: string) => api.deleteBrainPage(slug),
    onSuccess: () => {
      toast("Forgotten");
      refresh();
    },
    onError: (e) => toast("Couldn't delete the page", "danger", { description: e.message }),
  });
  return { pin, remove };
}
