import { useEffect, useRef } from "react";

/** After navigation, move focus to the new view's <h1> (screen readers and keyboard users). */
export function useFocusOnNavigate<T extends HTMLElement>(location: string, skip: boolean) {
  const ref = useRef<T>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const h = ref.current?.querySelector<HTMLElement>("h1");
    if (!h || skip) return;
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
  }, [location, skip]);
  return ref;
}
