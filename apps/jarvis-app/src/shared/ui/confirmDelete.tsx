import { Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { createStore } from "../lib/createStore";
import { Button } from "./Button";
import { ConfirmDialog } from "./ConfirmDialog";

interface Ask {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  resolve: (ok: boolean) => void;
}

const asking = createStore<Ask | null>(null);

/**
 * Ask once before something is deleted for good: resolves true on the confirming button,
 * false on Cancel, Escape or a tap outside. One dialog for the whole app (<ConfirmDeleteHost/>).
 */
export function confirmDelete(opts: { title: string; description?: ReactNode; confirmLabel?: string }): Promise<boolean> {
  asking.get()?.resolve(false);
  return new Promise((resolve) => asking.set({ ...opts, resolve }));
}

/** Runs `run` only after the user confirms. */
export function deleteAfterConfirm(opts: { title: string; description?: ReactNode; confirmLabel?: string }, run: () => void): void {
  void confirmDelete(opts).then((ok) => ok && run());
}

export function ConfirmDeleteHost() {
  const ask = asking.use();
  const answer = (ok: boolean) => {
    ask?.resolve(ok);
    asking.set(null);
  };
  return (
    <ConfirmDialog
      open={ask !== null}
      onClose={() => answer(false)}
      title={ask?.title ?? ""}
      description={ask?.description ?? "This can't be undone."}
      icon={Trash2}
      tone="danger"
      actions={
        <>
          <Button variant="secondary" className="w-full ring-1 ring-line-strong ring-inset sm:w-auto" onClick={() => answer(false)}>
            Cancel
          </Button>
          <Button variant="danger" className="w-full ring-1 ring-danger/45 ring-inset sm:w-auto" onClick={() => answer(true)}>
            {ask?.confirmLabel ?? "Delete"}
          </Button>
        </>
      }
    />
  );
}
