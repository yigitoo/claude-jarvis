import { createStore } from "../../shared/lib/createStore";

const store = createStore(false);

export const openApprovalsSheet = (): void => store.set(true);
const closeApprovalsSheet = (): void => store.set(false);

/** Global open state for the approvals sheet (opened from the top bar, banners, the desktop tray). */
export function useApprovalsSheet() {
  const isOpen = store.use();
  return { isOpen, open: openApprovalsSheet, close: closeApprovalsSheet };
}
