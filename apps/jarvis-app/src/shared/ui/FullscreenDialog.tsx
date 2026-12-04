import { useEffect, useRef, type ReactNode } from "react";

/** Full-screen modal on native <dialog> (focus trap + Escape for free). Slides up from the bottom edge. */
export function FullscreenDialog({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="jv-sheet"
    >
      <div className="jv-sheet-panel safe-top safe-bottom safe-x flex h-full flex-col bg-bg">{children}</div>
    </dialog>
  );
}
