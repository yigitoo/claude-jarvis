import { useEffect } from "react";
import { navigate } from "wouter/use-hash-location";
import { canGoBack, trackHistory } from "../shared/lib/history";

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/**
 * Back and forward from anywhere, as in a browser: Cmd+[ / Cmd+], Alt+Left / Alt+Right (not
 * while typing), and the mouse's back/forward buttons. Back stays inside the app.
 */
export function useBackShortcuts(): void {
  useEffect(() => {
    const untrack = trackHistory();
    const back = () => (canGoBack() ? window.history.back() : location.hash.replace(/^#\/?/, "") ? navigate("/") : undefined);
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return; // Escape closes those; back is for screens
      const mod = e.metaKey || e.ctrlKey;
      if ((mod && e.key === "[") || (e.altKey && e.key === "ArrowLeft" && !typing(e.target))) {
        e.preventDefault();
        back();
      } else if ((mod && e.key === "]") || (e.altKey && e.key === "ArrowRight" && !typing(e.target))) {
        e.preventDefault();
        window.history.forward();
      }
    };
    const onMouse = (e: MouseEvent) => {
      if (e.button === 3) {
        e.preventDefault();
        back();
      } else if (e.button === 4) {
        e.preventDefault();
        window.history.forward();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mouseup", onMouse);
    return () => {
      untrack();
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mouseup", onMouse);
    };
  }, []);
}
