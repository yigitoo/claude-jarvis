import { useEffect, useRef, type SyntheticEvent } from "react";

/**
 * Drives a native <dialog> as a modal from React state (focus trap, Escape and an inert
 * background come from the platform). Escape asks the owner to close instead of closing
 * by itself, so React state stays the single source of truth.
 */
export function useModalDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  /** Where focus was before it opened: it goes back there however the dialog ends. */
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      d.showModal();
      // React's autoFocus does not survive showModal(); move focus to the marked field.
      d.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  // Unmounting while open (a sheet rendered only while open): React has cleared the ref by the
  // time cleanup runs, so keep the element, close it, and give focus back by hand.
  useEffect(() => {
    const d = ref.current;
    return () => {
      if (d?.open) d.close();
      const back = opener.current;
      if (back?.isConnected && document.activeElement === document.body) back.focus();
    };
  }, []);
  const onCancel = (e: SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    onClose();
  };
  return { ref, onCancel };
}
