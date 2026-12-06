import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { PatchWorkspaceRequest, Workspace } from "@superskill/protocol";
import { api } from "../../shared/api";
import { queryKeys } from "../../shared/api/queryKeys";
import { toast, toastError } from "../../shared/toast/toast";

/** 2 MB, the daemon's limit for one context file. */
export const CONTEXT_FILE_MAX_BYTES = 2 * 1024 * 1024;

const toBase64 = async (file: File): Promise<string> => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

/** Rename a project, change its icon, and add or remove its context files. */
export function useManageProject() {
  const qc = useQueryClient();
  const put = (w: Workspace) => qc.setQueryData<Workspace[]>(queryKeys.workspaces, (list) => list?.map((x) => (x.id === w.id ? w : x)));
  const fail = (e: Error) => toastError("Couldn't update the project", e);

  const patch = useMutation({ mutationFn: ({ id, body }: { id: string; body: PatchWorkspaceRequest }) => api.patchWorkspace(id, body), onSuccess: put, onError: fail });
  const upload = useMutation({
    mutationFn: async ({ id, files }: { id: string; files: File[] }) => {
      let last: Workspace | null = null;
      for (const f of files) {
        if (f.size > CONTEXT_FILE_MAX_BYTES) throw new Error(`${f.name} is over 2 MB`);
        last = await api.addWorkspaceFile(id, f.name.replace(/[/\\]/g, "_"), await toBase64(f));
        put(last);
      }
      return files.length;
    },
    onSuccess: (n) => toast(n === 1 ? "File added" : `${n} files added`, "success"),
    onError: fail,
  });
  const removeFile = useMutation({ mutationFn: ({ id, name }: { id: string; name: string }) => api.deleteWorkspaceFile(id, name), onSuccess: put, onError: fail });

  return {
    rename: (w: Workspace, name: string) => patch.mutate({ id: w.id, body: { name } }),
    setIcon: (w: Workspace, icon: string | null) => patch.mutate({ id: w.id, body: { icon } }),
    addFiles: (w: Workspace, files: File[]) => files.length && upload.mutate({ id: w.id, files }),
    uploading: upload.isPending,
    removeFile: (w: Workspace, name: string) => removeFile.mutate({ id: w.id, name }),
  };
}
