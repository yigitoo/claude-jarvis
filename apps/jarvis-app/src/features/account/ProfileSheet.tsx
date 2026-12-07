import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImageMinus, ImagePlus } from "lucide-react";
import { api } from "../../shared/api";
import { queryKeys } from "../../shared/api/queryKeys";
import { toast, toastError } from "../../shared/toast/toast";
import { Button } from "../../shared/ui/Button";
import { Field, field } from "../../shared/ui/fields";
import { Sheet } from "../../shared/ui/Sheet";
import { useMe } from "../hub/useHub";
import { Avatar, useSetAvatar } from "./avatar";

const NAME_MAX = 60;

/** Your profile: the picture and the name everyone on the hub sees. */
export function ProfileSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const me = useMe();
  const user = me.data?.user;
  const qc = useQueryClient();
  const avatar = useSetAvatar();
  const picker = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(user?.name ?? "");
  useEffect(() => {
    if (open) setName(user?.name ?? "");
  }, [open, user?.name]);

  const save = useMutation({
    mutationFn: () => api.updateMe(name.trim()),
    onSuccess: (next) => {
      qc.setQueryData(queryKeys.me, next);
      toast("Profile saved", "success");
      onClose();
    },
    onError: (e) => toastError("Couldn't save the profile", e),
  });
  const trimmed = name.trim();
  const invalid = trimmed.length === 0 ? "Your name can't be empty" : null;
  const changed = trimmed !== (user?.name ?? "");
  const busy = avatar.set.isPending || avatar.remove.isPending;

  return (
    <Sheet open={open} onClose={onClose} title="Profile" description="Your picture and name, as everyone on this Jarvis sees them.">
      <form
        className="flex flex-col gap-6 px-5 pt-2 pb-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!invalid && changed) save.mutate();
        }}
      >
        <input
          ref={picker}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/heic"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) avatar.set.mutate(f);
          }}
        />
        <div className="flex items-center gap-4">
          <button type="button" onClick={() => picker.current?.click()} aria-label="Change picture" className="pressable shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2">
            <Avatar user={user} className="size-20 text-2xl" />
          </button>
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="secondary" loading={avatar.set.isPending} disabled={busy} onClick={() => picker.current?.click()}>
                <ImagePlus className="size-4" strokeWidth={1.75} aria-hidden="true" />
                {user?.avatarAt ? "Change picture" : "Add a picture"}
              </Button>
              {user?.avatarAt ? (
                <Button type="button" size="sm" variant="ghost" loading={avatar.remove.isPending} disabled={busy} onClick={() => avatar.remove.mutate()}>
                  <ImageMinus className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  Remove
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-subtle">PNG, JPEG or WebP. Cropped to a square.</p>
          </div>
        </div>
        <Field label="Name" error={name && invalid ? invalid : null} hint={`Shown on your account row, the Hub and its feed. Up to ${NAME_MAX} characters.`}>
          <input value={name} onChange={(e) => setName(e.target.value.slice(0, NAME_MAX))} autoComplete="name" aria-invalid={!!invalid || undefined} className={field} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending} disabled={!!invalid || !changed}>
            Save
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
