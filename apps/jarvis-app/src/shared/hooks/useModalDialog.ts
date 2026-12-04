import { useEffect, useRef, type SyntheticEvent } from "react";

/**
 * Drives a native <dialog> as a modal from React state (focus trap, Escape and an inert
 * background come from the platform). Escape asks the owner to close instead of closing
 * by itself, so React state stays the single source of truth.
 */
export function useModalDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // React's autoFocus does not survive showModal(); move focus to the marked field.
      d.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => () => ref.current?.close(), []);
  const onCancel = (e: SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    onClose();
  };
  return { ref, onCancel };
}
