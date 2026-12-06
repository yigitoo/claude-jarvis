import { useId, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cx } from "../lib/cx";
import { useModalDialog } from "../hooks/useModalDialog";

/**
 * A small centred question (alert dialog): title, one line of consequence, and the choices in a
 * row at the bottom right. For "are you sure?" moments, not for forms (those use Sheet).
 * Focus starts on the panel (no button is pre-picked); Escape and a tap outside cancel.
 */
export function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  actions,
  secondary,
  icon: Icon,
  tone,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  /** The buttons on the right: the safe one first, the confirming one last. */
  actions: ReactNode;
  /** An optional quieter way out on the left, e.g. "Archive instead". */
  secondary?: ReactNode;
  /** A glyph beside the title; "danger" tints it red. */
  icon?: LucideIcon;
  tone?: "danger";
}) {
  const { ref, onCancel } = useModalDialog(open, onClose);
  const titleId = useId();
  const descId = useId();
  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={onCancel}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="jv-confirm"
    >
      {open ? (
        // The panel takes focus on open (no ring on a button); Tab reaches the choices.
        <div data-autofocus tabIndex={-1} className="jv-confirm-panel flex flex-col gap-5 rounded-xl bg-surface p-5 shadow-float ring-1 ring-line-strong outline-none sm:p-6">
          <div className="flex items-start gap-3.5">
            {Icon ? (
              <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-full", tone === "danger" ? "bg-danger-soft text-danger-text" : "bg-surface-2 text-muted")}>
                <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
            ) : null}
            <div className="flex min-w-0 flex-col gap-1 pt-0.5">
              <h2 id={titleId} className="text-base font-semibold tracking-tight text-balance">{title}</h2>
              {description ? <p id={descId} className="text-sm text-muted text-pretty">{description}</p> : null}
            </div>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
            {secondary ? <div className="flex sm:mr-auto">{secondary}</div> : <span className="hidden sm:block sm:mr-auto" />}
            <div className="flex flex-col-reverse gap-2 sm:flex-row [&>button]:w-full sm:[&>button]:w-auto">{actions}</div>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
