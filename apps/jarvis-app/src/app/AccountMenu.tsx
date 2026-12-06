import { useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { ChevronUp, Gauge, ImageMinus, ImagePlus, LogOut, ScrollText, Settings, Smartphone } from "lucide-react";
import { Avatar, useSetAvatar } from "../features/account/avatar";
import { useLocation } from "wouter";
import { api } from "../shared/api";
import { credentials } from "../shared/auth/credentials";
import { toastError } from "../shared/toast/toast";
import { confirmDelete } from "../shared/ui/confirmDelete";
import { Menu } from "../shared/ui/Menu";
import { useMe } from "../features/hub/useHub";
import { usePlanUsage } from "../features/hud/hooks/usePlanUsage";

/**
 * The bottom of the sidebar, as Claude has it: who this device is signed in as, and a menu with
 * Settings and signing out. Signing out revokes this device's token on the computer too.
 */
export function AccountMenu({ onNavigate }: { onNavigate?: () => void }) {
  const me = useMe();
  const picker = useRef<HTMLInputElement>(null);
  const avatar = useSetAvatar();
  const usage = usePlanUsage()?.plan;
  const pct = (n: number | undefined) => (n === undefined ? null : `${Math.round(n)}%`);
  const usageHint = usage ? [pct(usage.fiveHour?.percent) && `Session ${pct(usage.fiveHour?.percent)}`, pct(usage.sevenDay?.percent) && `Week ${pct(usage.sevenDay?.percent)}`].filter(Boolean).join(" · ") : "";
  const cred = credentials.use();
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const name = me.data?.user.name ?? "Jarvis";
  const go = (href: string) => () => {
    navigate(href);
    onNavigate?.();
  };
  const signOut = async () => {
    const ok = await confirmDelete({
      title: "Sign out of this device?",
      description: `This device forgets ${cred?.computerName || "this Jarvis"} and its token stops working there. Pair again with a code to come back.`,
      confirmLabel: "Sign out",
    });
    if (!ok || !cred) return;
    try {
      await api.revokeDevice(cred.deviceId);
    } catch (e) {
      // Offline or already revoked: still forget it here, as the person asked.
      toastError("Couldn't reach the computer; signed out on this device only", e);
    }
    credentials.clear();
    qc.clear();
  };

  return (
    <>
    <input
      ref={picker}
      type="file"
      accept="image/png,image/jpeg,image/webp,image/heic"
      hidden
      onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (f) avatar.set.mutate(f);
      }}
    />
    <Menu
      label="Account"
      fullWidth
      triggerClassName="pressable flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-surface-2/45"
      trigger={
        <>
          <Avatar user={me.data?.user} />
          <span className="min-w-0 flex-1 truncate text-sm">
            <span className="font-medium text-fg">{name}</span>
            {cred?.computerName ? <span className="text-muted"> · {cred.computerName}</span> : null}
          </span>
          <ChevronUp className="size-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
        </>
      }
      items={[
        { label: "Settings", icon: Settings, onSelect: go("/settings") },
        { label: "Usage", icon: Gauge, ...(usageHint ? { hint: usageHint } : {}), onSelect: go("/settings/usage") },
        { label: "Devices", icon: Smartphone, hint: "Pair a phone or computer", onSelect: go("/settings/devices") },
        { label: "Logs", icon: ScrollText, onSelect: go("/settings/logs") },
        { label: me.data?.user.avatarAt ? "Change picture" : "Add a picture", icon: ImagePlus, separated: true, onSelect: () => picker.current?.click() },
        ...(me.data?.user.avatarAt ? [{ label: "Remove picture", icon: ImageMinus, onSelect: () => avatar.remove.mutate() }] : []),
        { label: "Sign out", icon: LogOut, onSelect: () => void signOut(), separated: true, tone: "danger" },
      ]}
    />
    </>
  );
}
