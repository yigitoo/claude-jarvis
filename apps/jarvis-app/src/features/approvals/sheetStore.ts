import { createStore } from "../../shared/lib/createStore";

const store = createStore(false);

/** Global open state for the approvals sheet (opened from the top bar, banners, the HUD). */
export function useApprovalsSheet() {
  const isOpen = store.use();
  return { isOpen, open: () => store.set(true), close: () => store.set(false) };
}
