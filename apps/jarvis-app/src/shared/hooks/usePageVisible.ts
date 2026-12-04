import { useSyncExternalStore } from "react";

const subscribe = (onChange: () => void) => {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
};
const isVisible = () => document.visibilityState === "visible";

/** True while the page is in the foreground (the tab is shown, the app isn't backgrounded). */
export const usePageVisible = (): boolean => useSyncExternalStore(subscribe, isVisible, () => true);
