import { useCallback } from "react";
import { useLocation } from "wouter";
import { bridgeCall, isHudWindow } from "../../../shared/lib/desktopShell";

/**
 * Navigate to an app route. From the desktop HUD the route opens in the main window
 * (the HUD hides itself); everywhere else it is a normal in-app navigation.
 */
export function useOpenInMain(): (route: string) => void {
  const [, navigate] = useLocation();
  return useCallback(
    (route: string) => {
      if (isHudWindow()) bridgeCall((b) => b.showMain(`/#${route}`));
      else navigate(route);
    },
    [navigate],
  );
}
