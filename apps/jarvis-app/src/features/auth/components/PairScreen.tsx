import { DotMark } from "../../../shared/ui/DotMark";
import { Notice } from "../../../shared/ui/Notice";
import { Button } from "../../../shared/ui/Button";
import { usePairing } from "../hooks/usePairing";
import { ComputerProbe } from "./ComputerProbe";
import { PairForm } from "./PairForm";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const isInsecureRemote = () => !window.isSecureContext && !LOCAL_HOSTS.has(location.hostname);

export function PairScreen({ initialCode, alreadyPairedWith, onPaired, onCancel }: { initialCode: string; alreadyPairedWith: string | null; onPaired: () => void; onCancel?: () => void }) {
  const { health, pair } = usePairing(onPaired);
  return (
    <div className="safe-top safe-bottom safe-x min-h-dvh">
      <main className="mx-auto flex min-h-dvh w-full max-w-[400px] flex-col gap-6 px-5 pt-12 pb-8 sm:justify-center sm:pt-8">
        <div>
          <DotMark className="size-10" />
          <h1 className="mt-6 text-2xl font-semibold tracking-tight">Pair this device</h1>
          <p className="mt-2 text-base text-pretty text-muted">
            On your computer, run <code className="rounded-sm border border-line bg-surface-2 px-1 font-mono text-sm text-fg">jarvis pair</code> and scan the QR code, or type the code it shows.
          </p>
        </div>
        <ComputerProbe health={health} />
        {alreadyPairedWith ? <Notice title={`Already paired with ${alreadyPairedWith}`}>Pairing again replaces this device's current sign-in.</Notice> : null}
        {isInsecureRemote() ? (
          <Notice tone="warn" title="This page isn't on HTTPS">
            Voice, camera and installing to the home screen need HTTPS. Open the https://…ts.net address from <code className="font-mono">jarvis pair</code> (tailscale serve).
          </Notice>
        ) : null}
        <PairForm initialCode={initialCode} pending={pair.isPending} error={pair.error} onSubmit={(code, deviceName) => pair.mutate({ code, deviceName })} />
        {onCancel ? (
          <Button variant="ghost" onClick={onCancel} className="w-full">
            Keep current pairing
          </Button>
        ) : null}
        <p className="mt-auto pt-6 text-sm text-muted">Requests go straight to your computer over your tailnet. There is no cloud relay.</p>
      </main>
    </div>
  );
}
