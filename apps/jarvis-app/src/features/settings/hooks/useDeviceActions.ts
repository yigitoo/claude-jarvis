import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../../../shared/api";
import { credentials } from "../../../shared/auth/credentials";
import { queryKeys } from "../../../shared/api/queryKeys";
import type { Device } from "@superskill/protocol";

/** Revoke another device, or this one (= sign out: the token dies on the computer too). */
export function useRevokeDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (device: Device) => api.revokeDevice(device.id),
    onSuccess: (_r, device) => {
      if (device.current) {
        credentials.clear();
        qc.clear();
        return;
      }
      qc.setQueryData<Device[]>(queryKeys.devices, (list) => list?.filter((d) => d.id !== device.id));
    },
  });
}
