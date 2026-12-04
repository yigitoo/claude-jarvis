import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cx } from "../lib/cx";
import { IconButton } from "./IconButton";

/**
 * Modal sheet on native <dialog>: focus trap, Escape and inert background come from the
 * platform. Bottom sheet on phones, right-side panel on desktop.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="jv-sheet"
    >
      <div className="pointer-events-none flex h-full items-end justify-center wide:items-stretch wide:justify-end">
        <section
          className={cx(
            "jv-sheet-panel pointer-events-auto flex max-h-[88dvh] w-full flex-col rounded-t-xl border border-b-0 border-line bg-bg shadow-pop",
            "wide:max-h-none wide:rounded-none wide:border-y-0 wide:border-r-0",
            wide ? "wide:w-[560px]" : "wide:w-[440px]",
          )}
        >
          <div aria-hidden="true" className="mx-auto mt-2 h-1 w-9 rounded-full bg-line-strong wide:hidden" />
          <header className="flex min-h-14 items-center gap-2 border-b border-line pr-2 pl-5">
            <div className="min-w-0 flex-1 py-2">
              <h2 id={titleId} className="text-lg font-semibold tracking-tight">
                {title}
              </h2>
              {description ? <div className="text-sm text-muted">{description}</div> : null}
            </div>
            <IconButton label="Close" onClick={onClose}>
              <X className="size-5 pointer-fine:size-4" aria-hidden="true" />
            </IconButton>
          </header>
          <div className="safe-bottom min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        </section>
      </div>
    </dialog>
  );
}
