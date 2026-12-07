import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HUB_FILE_MAX_BYTES, type ShareToHubRequest } from "@superskill/protocol";
import { api } from "../../shared/api";
import { queryKeys } from "../../shared/api/queryKeys";
import { toast, toastError } from "../../shared/toast/toast";

/** Who this device is signed in as (the Hub shows "Take off" only on your own items). */
export const useMe = () => useQuery({ queryKey: queryKeys.me, queryFn: () => api.me(), staleTime: Infinity });

export const useHubItems = () => useQuery({ queryKey: queryKeys.hubItems, queryFn: () => api.hubItems() });
export const useHubActivity = () => useQuery({ queryKey: queryKeys.hubActivity, queryFn: () => api.hubActivity() });
export const useHubItem = (id: string) => useQuery({ queryKey: queryKeys.hubItem(id), queryFn: () => api.hubItem(id), retry: false });

export const toBase64 = async (file: Blob): Promise<string> => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

export function fileSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(1).replace(/\.0$/, "")} GB`;
}

const LABEL: Record<ShareToHubRequest["kind"], string> = { artifact: "Artifact", doc: "Memory page", file: "File", library: "File" };

/** Put one of your things on the Hub: everyone on this Jarvis can open it, only you can take it off. */
export function useShareToHub() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: ShareToHubRequest) => api.shareToHub(req),
    onSuccess: (item, req) => {
      void qc.invalidateQueries({ queryKey: queryKeys.hubAll });
      toast(`${LABEL[req.kind]} shared to the Hub: ${item.title}`, "success");
    },
    onError: (e) => toastError("Couldn't share to the Hub", e),
  });
}

/** Reads a picked file and shares it; refuses one over the Hub's limit before uploading. */
export function useShareFile() {
  const share = useShareToHub();
  return {
    pending: share.isPending,
    share: async (file: File) => {
      if (file.size > HUB_FILE_MAX_BYTES) {
        toast(`${file.name} is ${fileSize(file.size)}. Files on the Hub can be up to ${fileSize(HUB_FILE_MAX_BYTES)}.`, "danger");
        return;
      }
      share.mutate({ kind: "file", name: file.name, data: await toBase64(file) });
    },
  };
}

export function useUnshare() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.unshareHubItem(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.hubAll }),
    onError: (e) => toastError("Couldn't take it off the Hub", e),
  });
}
