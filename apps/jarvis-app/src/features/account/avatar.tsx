import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { User } from "@superskill/protocol";
import { api } from "../../shared/api";
import { queryKeys } from "../../shared/api/queryKeys";
import { cx } from "../../shared/lib/cx";
import { toast, toastError } from "../../shared/toast/toast";
import { toBase64 } from "../hub/useHub";

const SIZE = 256;

/** A picked photo as a 256 px square JPEG (centre crop): small enough for the hub, sharp at 2x. */
export async function squareJpeg(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't resize pictures");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();
  return await new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("Couldn't encode the picture"))), "image/jpeg", 0.86));
}

/** The picture's bytes come with the device token, so it is shown from a blob: URL. */
function useAvatarUrl(user: Pick<User, "id" | "avatarAt"> | undefined): string | null {
  const bytes = useQuery({
    queryKey: ["avatar", user?.id, user?.avatarAt],
    queryFn: ({ signal }) => api.userAvatar(user!.id, signal),
    enabled: !!user?.avatarAt,
    staleTime: Infinity,
    gcTime: 10 * 60_000,
  });
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!bytes.data) return setUrl(null);
    const u = URL.createObjectURL(new Blob([bytes.data]));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [bytes.data]);
  return url;
}

/** Someone's face, or their initial on a tile when they have no picture. */
export function Avatar({ user, className }: { user: Pick<User, "id" | "name" | "avatarAt"> | undefined; className?: string }) {
  const url = useAvatarUrl(user);
  const base = cx("flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-3 text-[13px] font-semibold text-fg ring-1 ring-line", className);
  return url ? (
    <img src={url} alt="" className={cx(base, "object-cover")} />
  ) : (
    <span aria-hidden="true" className={base}>
      {(user?.name ?? "?").slice(0, 1).toLocaleUpperCase()}
    </span>
  );
}

export function useSetAvatar() {
  const qc = useQueryClient();
  const done = (msg: string) => (me: Awaited<ReturnType<typeof api.me>>) => {
    qc.setQueryData(queryKeys.me, me);
    toast(msg, "success");
  };
  const set = useMutation({
    mutationFn: async (file: File) => api.putAvatar(await toBase64(await squareJpeg(file))),
    onSuccess: done("Profile picture updated"),
    onError: (e) => toastError("Couldn't set the picture", e),
  });
  const remove = useMutation({ mutationFn: () => api.deleteAvatar(), onSuccess: done("Profile picture removed"), onError: (e) => toastError("Couldn't remove the picture", e) });
  return { set, remove };
}
