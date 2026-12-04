import { useEffect } from "react";

/** Transparent page so the desktop shell's native vibrancy shows through. */
export function useTransparentPage() {
  useEffect(() => {
    document.documentElement.dataset.hud = "true";
    return () => {
      delete document.documentElement.dataset.hud;
    };
  }, []);
}
