import type { Device } from "@superskill/protocol";
import { relative } from "../../../shared/lib/format";
import { Button } from "../../../shared/ui/Button";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useDevices } from "../../computer/hooks/useComputer";
import { useRevokeDevice } from "../hooks/useDeviceActions";
import { SettingsGroup } from "./SettingsGroup";
import { deleteAfterConfirm } from "../../../shared/ui/confirmDelete";
import { PairNewDevice } from "./PairNewDevice";

const seen = (d: Device) => d.lastSeenAt ?? d.createdAt;

/**
 * Pairings of a device that has since paired again: same name, and another one with that name is
 * this device or was seen more recently. They are usually safe to revoke; the list says so.
 */
export function olderPairings(devices: readonly Device[]): Set<string> {
  const newest = new Map<string, Device>();
  for (const d of devices) {
    const best = newest.get(d.name);
    if (!best || (!best.current && (d.current || seen(d) > seen(best)))) newest.set(d.name, d);
  }
  return new Set(devices.filter((d) => newest.get(d.name) !== d).map((d) => d.id));
}

function DeviceRow({ device, older }: { device: Device; older: boolean }) {
  const revoke = useRevokeDevice();
  const ask = device.current
    ? { title: "Sign out this device?", description: "You'll need a new pairing code to come back.", confirmLabel: "Sign out" }
    : { title: `Revoke "${device.name}"?`, description: "It is signed out at once and needs a new pairing code.", confirmLabel: "Revoke" };
  return (
    <li className="flex min-h-14 items-center gap-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {device.name}
          {device.current ? <span className="ml-2 text-xs font-normal text-muted">This device</span> : null}
          {older ? <span className="ml-2 text-xs font-normal text-subtle" title="This device paired again later; this older sign-in is probably unused.">Older pairing</span> : null}
        </p>
        <p className="text-xs text-muted">
          Paired {relative(device.createdAt)}
          {device.lastSeenAt && !device.current ? ` · seen ${relative(device.lastSeenAt)}` : ""}
        </p>
      </div>
      <Button size="sm" variant="danger" loading={revoke.isPending} onClick={() => deleteAfterConfirm(ask, () => revoke.mutate(device))}>
        {device.current ? "Sign out" : "Revoke"}
      </Button>
    </li>
  );
}

export function DevicesSection() {
  const devices = useDevices();
  // This device first, then the most recently seen.
  const list = [...(devices.data ?? [])].sort((a, b) => Number(b.current) - Number(a.current) || seen(b).localeCompare(seen(a)));
  const older = olderPairings(list);
  return (
    <SettingsGroup title="Devices">
      {devices.isPending ? <Skeleton className="my-3 h-12" /> : null}
      {devices.isError ? (
        <p className="flex items-center gap-3 py-3 text-sm text-danger-text">
          Couldn't load devices: {devices.error.message}
          <Button size="sm" onClick={() => void devices.refetch()}>
            Try again
          </Button>
        </p>
      ) : null}
      <PairNewDevice />
      <ul className="divide-y divide-line border-t border-line">
        {list.map((d) => (
          <DeviceRow key={d.id} device={d} older={older.has(d.id)} />
        ))}
      </ul>
    </SettingsGroup>
  );
}
