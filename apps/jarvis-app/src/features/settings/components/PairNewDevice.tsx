import { useMutation } from "@tanstack/react-query";
import { Copy, Smartphone } from "lucide-react";
import type { DevicePairCode } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { useNow } from "../../../shared/hooks/useNow";
import { countdown } from "../../../shared/lib/format";
import { toast, toastError } from "../../../shared/toast/toast";
import { Button } from "../../../shared/ui/Button";
import { useMe } from "../../hub/useHub";

const copy = (text: string, what: string) => void navigator.clipboard.writeText(text).then(() => toast(`${what} copied`, "success"), (e) => toastError(`Couldn't copy the ${what.toLowerCase()}`, e));

/**
 * A one-time code that signs another phone or computer in as you (never as the other person):
 * open the link on it, or type the code in its pairing screen. It works once and runs out.
 */
export function PairNewDevice() {
  const me = useMe();
  const make = useMutation({ mutationFn: () => api.createDevicePairCode(), onError: (e) => toastError("Couldn't make a pairing code", e) });
  const now = useNow(1_000);
  const code: DevicePairCode | undefined = make.data;
  const left = code ? Date.parse(code.expiresAt) - now : 0;
  const live = !!code && left > 0;

  return (
    <div className="flex flex-col gap-3 py-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">Pair a new device</p>
          <p className="text-xs text-muted">Signs it in as {me.data?.user.name ?? "you"}. Your chats, memory and projects come with it.</p>
        </div>
        <Button size="sm" loading={make.isPending} onClick={() => make.mutate()}>
          <Smartphone className="size-4" aria-hidden="true" /> {live ? "New code" : "Get a code"}
        </Button>
      </div>
      {code ? (
        live ? (
          <div className="flex flex-col gap-2 rounded-lg bg-surface-2 p-3 ring-1 ring-line">
            <div className="flex items-center gap-3">
              <span className="font-mono text-2xl font-semibold tracking-[0.2em] tabular-nums select-all" aria-label={`Pairing code ${code.code.split("").join(" ")}`}>
                {code.code}
              </span>
              <button type="button" onClick={() => copy(code.code, "Code")} className="pressable inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-3 hover:text-fg" aria-label="Copy code">
                <Copy className="size-4" aria-hidden="true" />
              </button>
              <span className="ml-auto text-xs text-muted tabular-nums" aria-live="off">Runs out in {countdown(left)}</span>
            </div>
            <button type="button" onClick={() => copy(code.url, "Link")} className="truncate text-left font-mono text-xs text-muted underline-offset-2 hover:text-fg hover:underline" title="Copy the link">
              {code.url}
            </button>
            <p className="text-xs text-subtle">Open the link on the new device (over Tailscale), or type the code on its pairing screen. It works once.</p>
          </div>
        ) : (
          <p className="text-xs text-muted">That code ran out. Get a new one when the other device is ready.</p>
        )
      ) : null}
    </div>
  );
}
