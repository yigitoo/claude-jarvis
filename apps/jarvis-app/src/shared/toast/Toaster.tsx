import { Check, X } from "lucide-react";
import { cx } from "../lib/cx";
import { dismissToast, toastStore } from "./toast";

/** One polite live region; toasts enter from the bottom edge (purpose: feedback). */
export function Toaster() {
  const toasts = toastStore.use();
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] wide:items-end wide:px-6"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="jv-toast pointer-events-auto flex min-h-11 max-w-sm items-center gap-2.5 rounded-lg border border-line bg-surface py-2 pr-1.5 pl-3 text-sm shadow-pop"
        >
          {t.tone === "success" ? <Check className="size-4 shrink-0 text-muted" aria-hidden="true" /> : null}
          {t.tone === "danger" ? <X className="size-4 shrink-0 text-danger-text" aria-hidden="true" /> : null}
          <span className={cx("min-w-0 flex-1")}>{t.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label="Dismiss"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-2"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
