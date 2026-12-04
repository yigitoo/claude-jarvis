import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../../../shared/api";
import { credentials } from "../../../shared/auth/credentials";
import { clearPendingPairCode } from "../pairHash";

/** Unauthenticated health probe + the pairing exchange (code -> device token). */
export function usePairing(onPaired: () => void) {
  const health = useQuery({ queryKey: ["health", "pairing"], queryFn: ({ signal }) => api.health(signal), retry: false });
  const pair = useMutation({
    mutationFn: ({ code, deviceName }: { code: string; deviceName: string }) => api.pair({ code: code.trim(), deviceName: deviceName.trim() }),
    onSuccess: (res) => {
      credentials.set({ token: res.token, deviceId: res.deviceId, computerName: res.computerName, pairedAt: new Date().toISOString() });
      clearPendingPairCode();
      onPaired();
    },
  });
  return { health, pair };
}
