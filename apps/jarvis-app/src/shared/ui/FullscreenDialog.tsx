import type { ReactNode } from "react";
import { useModalDialog } from "../hooks/useModalDialog";

/** Full-screen modal on native <dialog>. Slides up from the bottom edge. */
export function FullscreenDialog({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const { ref, onCancel } = useModalDialog(true, onClose);
  return (
    <dialog ref={ref} aria-label={label} onCancel={onCancel} className="jv-sheet">
      <div className="jv-sheet-panel safe-top safe-bottom safe-x flex h-full flex-col bg-bg">{children}</div>
    </dialog>
  );
}
