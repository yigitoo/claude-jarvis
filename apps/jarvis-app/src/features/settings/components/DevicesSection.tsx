import type { Device } from "@superskill/protocol";
import { relative } from "../../../shared/lib/format";
import { Button } from "../../../shared/ui/Button";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useDevices } from "../../computer/hooks/useComputer";
import { useRevokeDevice } from "../hooks/useDeviceActions";
import { SettingsGroup } from "./SettingsGroup";

function DeviceRow({ device }: { device: Device }) {
  const revoke = useRevokeDevice();
  const confirmText = device.current
    ? "Sign out this device? You'll need a new pairing code to come back."
    : `Revoke "${device.name}"? It will be signed out immediately.`;
  return (
    <li className="flex min-h-14 items-center gap-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {device.name}
          {device.current ? <span className="ml-2 text-xs font-normal text-muted">This device</span> : null}
        </p>
        <p className="text-xs text-muted">
          Paired {relative(device.createdAt)}
          {device.lastSeenAt && !device.current ? ` · seen ${relative(device.lastSeenAt)}` : ""}
        </p>
      </div>
      <Button size="sm" variant="danger" loading={revoke.isPending} onClick={() => window.confirm(confirmText) && revoke.mutate(device)}>
        {device.current ? "Sign out" : "Revoke"}
      </Button>
    </li>
  );
}

export function DevicesSection() {
  const devices = useDevices();
  const list = [...(devices.data ?? [])].sort((a, b) => Number(b.current) - Number(a.current));
  return (
    <SettingsGroup title="Devices">
      {devices.isPending ? <Skeleton className="my-3 h-12" /> : null}
      {devices.isError ? <p className="py-3 text-sm text-danger-text">{devices.error.message}</p> : null}
      <ul className="divide-y divide-line">
        {list.map((d) => (
          <DeviceRow key={d.id} device={d} />
        ))}
      </ul>
    </SettingsGroup>
  );
}
