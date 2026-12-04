import { useId, type ReactNode } from "react";
import { cx } from "../lib/cx";
import { useModalDialog } from "../hooks/useModalDialog";
import { SheetHeader } from "./SheetHeader";

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}

/** Modal sheet on native <dialog>: bottom sheet on phones, right-side panel on desktop. */
export function Sheet({ open, onClose, title, description, children, wide }: SheetProps) {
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
            "jv-sheet-panel pointer-events-auto flex max-h-[88dvh] w-full flex-col rounded-t-xl border border-b-0 border-line bg-bg shadow-pop",
            "wide:max-h-none wide:rounded-none wide:border-y-0 wide:border-r-0",
            wide ? "wide:w-[560px]" : "wide:w-[440px]",
          )}
        >
          <div aria-hidden="true" className="mx-auto mt-2 h-1 w-9 rounded-full bg-line-strong wide:hidden" />
          <SheetHeader titleId={titleId} title={title} description={description} onClose={onClose} />
          <div className="safe-bottom min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        </section>
      </div>
    </dialog>
  );
}
