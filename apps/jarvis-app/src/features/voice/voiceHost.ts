import { useEffect } from "react";
import { createStore } from "../../shared/lib/createStore";

/**
 * Where the voice pill lives. A mounted composer hosts it in place of its field (the pill
 * condenses out of the composer); with no composer on screen, the floating overlay shows it.
 */
const hosts = createStore(0);

export function useVoiceHost(): void {
  useEffect(() => {
    hosts.set((n) => n + 1);
    return () => hosts.set((n) => n - 1);
  }, []);
}

export const useVoiceHostCount = hosts.use;
