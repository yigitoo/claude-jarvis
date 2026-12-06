import { useId, useRef, type ReactNode } from "react";
import { cx } from "../lib/cx";
import { useModalDialog } from "../hooks/useModalDialog";
import { useSheetDrag } from "../hooks/useSheetDrag";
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

/** Modal sheet on native <dialog>: bottom sheet on phones, a centred panel on desktop. */
export function Sheet({ open, onClose, title, bare, description, children, wide }: SheetProps) {
  const { ref, onCancel } = useModalDialog(open, onClose);
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const grabRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  useSheetDrag(open, panelRef, grabRef, bodyRef, onClose);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={onCancel}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="jv-sheet"
    >
      <div className="pointer-events-none flex h-full items-end justify-center wide:items-center wide:p-6">
        <section
          ref={panelRef}
          className={cx(
            "jv-sheet-panel pointer-events-auto flex outline-none max-h-[88dvh] w-full flex-col rounded-t-xl bg-surface shadow-float",
            "wide:max-h-[min(88dvh,820px)] wide:rounded-xl wide:ring-1 wide:ring-line-strong/60",
            wide ? "wide:w-[560px]" : "wide:w-[440px]",
          )}
        >
          {/* Drag zone: the handle and the header pull the sheet down (phone). */}
          <div ref={grabRef} className="shrink-0 touch-none select-none wide:touch-auto">
            <div aria-hidden="true" className="flex h-6 items-center justify-center wide:hidden">
              <div className="h-1 w-9 rounded-full bg-line-strong" />
            </div>
            {bare ? (
              <h2 id={titleId} className="sr-only">
                {title}
              </h2>
            ) : (
              <SheetHeader titleId={titleId} title={title} description={description} onClose={onClose} />
            )}
          </div>
          <div ref={bodyRef} className="safe-bottom min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none">
            {children}
          </div>
        </section>
      </div>
    </dialog>
  );
}
