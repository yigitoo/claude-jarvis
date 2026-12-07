import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LIBRARY_FILE_MAX_BYTES, LIBRARY_THUMB_MAX_BYTES, type LibraryFile, type LibraryListing, type PatchLibraryFileRequest } from "@superskill/protocol";
import { api } from "../../shared/api";
import { queryKeys } from "../../shared/api/queryKeys";
import { toast, toastError } from "../../shared/toast/toast";
import { fileSize, toBase64 } from "../hub/useHub";
import { addLibraryFile } from "../vision/attachmentsStore";

export const useLibrary = () => useQuery({ queryKey: queryKeys.library, queryFn: () => api.library() });

export const isImage = (f: Pick<LibraryFile, "mediaType">): boolean => f.mediaType.startsWith("image/") && f.mediaType !== "image/svg+xml";

/** Images shown as pictures in the grid (bigger ones only when the app made a thumbnail). */
const RAW_PREVIEW_MAX = 3 * 1024 * 1024;
const THUMB_EDGE = 360;

/**
 * A small picture of an image, made here before the upload (no image library on the hub):
 * WebP where the browser can, JPEG otherwise, and none when it can't be decoded (HEIC on Chrome).
 */
export async function makeThumbnail(file: Blob): Promise<string | undefined> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, THUMB_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    for (const type of ["image/webp", "image/jpeg"]) {
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.8));
      if (blob && blob.type === type && blob.size <= LIBRARY_THUMB_MAX_BYTES) return await toBase64(blob);
    }
  } catch {
    // No thumbnail: the grid shows the file's icon.
  }
  return undefined;
}

/** The list changes in place right away, then the hub's answer settles it. */
function useOptimistic() {
  const qc = useQueryClient();
  return (change: (l: LibraryListing) => LibraryListing) => {
    void qc.cancelQueries({ queryKey: queryKeys.library });
    const before = qc.getQueryData<LibraryListing>(queryKeys.library);
    if (before) qc.setQueryData(queryKeys.library, change(before));
    return before;
  };
}

export function useUploadLibraryFiles() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(0);
  const upload = async (files: FileList | readonly File[], folderId: string | null): Promise<LibraryFile[]> => {
    const done: LibraryFile[] = [];
    const list = Array.from(files);
    setBusy((n) => n + list.length);
    for (const file of list) {
      try {
        if (file.size > LIBRARY_FILE_MAX_BYTES) {
          toast(`${file.name} is ${fileSize(file.size)}`, "danger", { description: `Files in the Library can be up to ${fileSize(LIBRARY_FILE_MAX_BYTES)}.` });
          continue;
        }
        const thumbnail = file.type.startsWith("image/") ? await makeThumbnail(file) : undefined;
        done.push(await api.uploadLibraryFile({ name: file.name || "Pasted file", data: await toBase64(file), ...(file.type ? { mediaType: file.type } : {}), ...(folderId ? { folderId } : {}), ...(thumbnail ? { thumbnail } : {}) }));
      } catch (e) {
        toastError(`Couldn't upload ${file.name}`, e);
      } finally {
        setBusy((n) => n - 1);
      }
    }
    void qc.invalidateQueries({ queryKey: queryKeys.library });
    if (done.length) toast(done.length === 1 ? `Added ${done[0]!.name}` : `Added ${done.length} files`, "success");
    return done;
  };
  return { upload, busy: busy > 0 };
}

export function usePatchLibraryFile() {
  const qc = useQueryClient();
  const optimistic = useOptimistic();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: PatchLibraryFileRequest }) => api.patchLibraryFile(id, patch),
    onMutate: ({ id, patch }) =>
      optimistic((l) => ({
        ...l,
        files: l.files.map((f) => (f.id === id ? { ...f, ...(patch.name !== undefined ? { name: patch.name } : {}), ...(patch.folderId !== undefined ? { folderId: patch.folderId } : {}), ...(patch.favorite !== undefined ? { favorite: patch.favorite } : {}) } : f)),
      })),
    onError: (e, _v, before) => {
      if (before) qc.setQueryData(queryKeys.library, before);
      toastError("Couldn't change the file", e);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.library }),
  });
}

export function useDeleteLibraryFile() {
  const qc = useQueryClient();
  const optimistic = useOptimistic();
  return useMutation({
    mutationFn: (id: string) => api.deleteLibraryFile(id),
    onMutate: (id) => optimistic((l) => ({ ...l, files: l.files.filter((f) => f.id !== id) })),
    onError: (e, _v, before) => {
      if (before) qc.setQueryData(queryKeys.library, before);
      toastError("Couldn't delete the file", e);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.library }),
  });
}

export function useLibraryFolders() {
  const qc = useQueryClient();
  const refresh = () => void qc.invalidateQueries({ queryKey: queryKeys.library });
  const create = useMutation({ mutationFn: (name: string) => api.createLibraryFolder(name), onSuccess: refresh, onError: (e) => toastError("Couldn't make the folder", e) });
  const rename = useMutation({ mutationFn: ({ id, name }: { id: string; name: string }) => api.renameLibraryFolder(id, name), onSuccess: refresh, onError: (e) => toastError("Couldn't rename the folder", e) });
  const remove = useMutation({ mutationFn: (id: string) => api.deleteLibraryFolder(id), onSuccess: refresh, onError: (e) => toastError("Couldn't delete the folder", e) });
  return { create, rename, remove };
}

/** The file's bytes, for the viewers (kept a minute after the viewer closes). */
export const useLibraryRaw = (file: LibraryFile, enabled = true) =>
  useQuery({ queryKey: queryKeys.libraryRaw(file.id), queryFn: ({ signal }) => api.libraryFileRaw(file.id, signal), staleTime: Infinity, gcTime: 60_000, enabled });

/** An object URL for an image's picture in the grid: its thumbnail, or the image itself when small. */
export function useLibraryPreview(file: LibraryFile): string | null {
  const wanted = isImage(file) && (file.hasThumb || file.size <= RAW_PREVIEW_MAX);
  const q = useQuery({
    queryKey: queryKeys.libraryThumb(file.id),
    queryFn: ({ signal }) => (file.hasThumb ? api.libraryFileThumb(file.id, signal) : api.libraryFileRaw(file.id, signal)),
    staleTime: Infinity,
    gcTime: 5 * 60_000,
    enabled: wanted,
    retry: false,
  });
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!q.data) return;
    const u = URL.createObjectURL(new Blob([q.data]));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [q.data]);
  return wanted ? url : null;
}

/** Put a Library file on the next message; the caller goes to the composer. */
export function attachToNextMessage(file: Pick<LibraryFile, "id" | "name" | "mediaType" | "size">): boolean {
  const added = addLibraryFile({ id: file.id, name: file.name, mediaType: file.mediaType, size: file.size });
  if (!added) toast(`${file.name} is already on your next message, or it has 8 files`, "neutral");
  return added;
}

/** Remember it was opened (Recent). Quiet: a failure here changes nothing the user sees. */
export function useMarkUsed() {
  return (id: string) => void api.patchLibraryFile(id, { used: true }).catch(() => undefined);
}
