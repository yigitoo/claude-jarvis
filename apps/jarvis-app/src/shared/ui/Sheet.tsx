import { useId, type ReactNode } from "react";
import { cx } from "../lib/cx";
import { useModalDialog } from "../hooks/useModalDialog";
import { SheetHeader } from "./SheetHeader";

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Visually hide the title row (the content carries its own heading or search field). */
  bare?: boolean;
  description?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}

/** Modal sheet on native <dialog>: bottom sheet on phones, right-side panel on desktop. */
export function Sheet({ open, onClose, title, bare, description, children, wide }: SheetProps) {
  const { ref, onCancel } = useModalDialog(open, onClose);
  const titleId = useId();
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={onCancel}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="jv-sheet"
    >
      <div className="pointer-events-none flex h-full items-end justify-center wide:items-stretch wide:justify-end">
        <section
          className={cx(
            "jv-sheet-panel pointer-events-auto flex outline-none max-h-[88dvh] w-full flex-col rounded-t-xl bg-surface shadow-float",
            "wide:max-h-none wide:rounded-none wide:rounded-l-xl",
            wide ? "wide:w-[560px]" : "wide:w-[440px]",
          )}
        >
          <div aria-hidden="true" className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-line-strong wide:hidden" />
          {bare ? (
            <h2 id={titleId} className="sr-only">
              {title}
            </h2>
          ) : (
            <SheetHeader titleId={titleId} title={title} description={description} onClose={onClose} />
          )}
          <div className="safe-bottom min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none">{children}</div>
        </section>
      </div>
    </dialog>
  );
}
