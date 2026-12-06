import type { ReactNode } from "react";
import { useModalDialog } from "../hooks/useModalDialog";

/** Modal navigation drawer on native <dialog>, sliding in from the left edge. */
export function Drawer({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  const { ref, onCancel } = useModalDialog(open, onClose);
  return (
    <dialog ref={ref} aria-label={label} onClose={onClose} onCancel={onCancel} onClick={(e) => e.target === e.currentTarget && onClose()} className="jv-sheet">
      <div className="pointer-events-none flex h-full">
        <div data-edge="left" className="jv-sheet-panel safe-top safe-bottom pointer-events-auto flex h-full w-[86vw] max-w-[340px] flex-col rounded-r-lg bg-surface shadow-float">
          {children}
        </div>
      </div>
    </dialog>
  );
}
