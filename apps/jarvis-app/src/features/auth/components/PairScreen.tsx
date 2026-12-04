import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, ApiError } from "../lib/api";
import { credentials } from "../lib/auth";
import { guessDeviceName } from "../lib/format";
import { clearPendingPairCode } from "../lib/pairHash";
import { Mark } from "../components/Mark";
import { Button, Notice } from "../components/ui";
import { cx } from "../lib/cx";

function isLocalHost(h: string) {
  return h === "localhost" || h === "127.0.0.1" || h === "[::1]";
}

function ReachabilityHelp() {
  return (
    <ul className="mt-2 flex list-disc flex-col gap-1 pl-4">
      <li>Tailscale is on, on this device and on your computer.</li>
      <li>
        Jarvis is running on the computer (<code className="font-mono text-[0.9em]">jarvis start</code>).
      </li>
      <li>You opened the https://…ts.net address that <code className="font-mono text-[0.9em]">jarvis pair</code> shows, not a raw IP.</li>
    </ul>
  );
}

function pairErrorCopy(err: unknown): { title: string; body: React.ReactNode } {
  if (err instanceof ApiError) {
    if (err.kind === "network")
      return { title: "Can't reach your computer", body: <>Jarvis talks to your computer only over your private Tailscale network. Check that:<ReachabilityHelp /></> };
    if (err.status === 429) return { title: "Too many attempts", body: "Wait a minute, then try again." };
    if (err.status === 400 || err.status === 401 || err.status === 404 || err.status === 410)
      return {
        title: "That code didn't work",
        body: "Codes are single-use and expire after 5 minutes. Run jarvis pair on your computer for a fresh one.",
      };
    return { title: "Pairing failed", body: err.message };
  }
  return { title: "Pairing failed", body: "Something unexpected happened. Try again." };
}

export function PairScreen({
  initialCode,
  alreadyPairedWith,
  onPaired,
  onCancel,
}: {
  initialCode: string;
  alreadyPairedWith: string | null;
  onPaired: () => void;
  onCancel?: () => void;
}) {
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState(() => guessDeviceName());
  const codeId = useId();
  const nameId = useId();
  const errId = useId();
  const codeRef = useRef<HTMLInputElement>(null);

  const health = useQuery({ queryKey: ["health", "pair"], queryFn: ({ signal }) => api.health(signal), retry: false });

  const pair = useMutation({
    mutationFn: () => api.pair({ code: code.trim(), deviceName: name.trim() }),
    onSuccess: (res) => {
      credentials.set({ token: res.token, deviceId: res.deviceId, computerName: res.computerName, pairedAt: new Date().toISOString() });
      clearPendingPairCode();
      onPaired();
    },
  });

  useEffect(() => {
    if (!initialCode) codeRef.current?.focus();
  }, [initialCode]);

  const insecure = typeof window !== "undefined" && !window.isSecureContext && !isLocalHost(location.hostname);
  const canSubmit = code.trim().length >= 6 && name.trim().length > 0 && !pair.isPending;
  const err = pair.isError ? pairErrorCopy(pair.error) : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (canSubmit) pair.mutate();
  };

  return (
    <div className="safe-top safe-bottom safe-x min-h-dvh">
      <main className="mx-auto flex min-h-dvh w-full max-w-[400px] flex-col px-5 pt-12 pb-8 sm:justify-center sm:pt-8">
        <Mark className="size-10" />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">Pair this device</h1>
        <p className="mt-2 text-base text-muted text-pretty">
          On your computer, run <code className="rounded-sm border border-line bg-surface-2 px-1 font-mono text-sm text-fg">jarvis pair</code> and scan the QR code, or type the code it shows.
        </p>

        <div className="mt-6 flex h-10 items-center gap-2 border-y border-line text-sm" aria-live="polite">
          <span
            aria-hidden="true"
            className={cx("size-2 rounded-full", health.isSuccess ? "bg-ok" : health.isError ? "bg-danger" : "bg-subtle")}
          />
          {health.isSuccess ? (
            <span>
              <span className="text-muted">Computer</span> <span className="font-medium">{health.data.name}</span>
            </span>
          ) : health.isError ? (
            <span className="text-muted">Computer not reachable from here</span>
          ) : (
            <span className="text-muted">Looking for your computer…</span>
          )}
          {health.isError ? (
            <button type="button" onClick={() => void health.refetch()} className="ml-auto h-10 px-1 text-sm font-medium text-accent">
              Retry
            </button>
          ) : null}
        </div>

        {alreadyPairedWith ? (
          <div className="mt-4">
            <Notice title={`Already paired with ${alreadyPairedWith}`}>Pairing again replaces this device's current sign-in.</Notice>
          </div>
        ) : null}

        {insecure ? (
          <div className="mt-4">
            <Notice tone="warn" title="This page isn't on HTTPS">
              Voice input and installing to the home screen need HTTPS. Open the https://…ts.net address from <code className="font-mono">jarvis pair</code> (it uses tailscale serve).
            </Notice>
          </div>
        ) : null}

        <form onSubmit={submit} className="mt-6 flex flex-col gap-5" noValidate>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={codeId} className="text-sm font-medium">
              Pairing code
            </label>
            <input
              ref={codeRef}
              id={codeId}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\s+/g, ""))}
              autoComplete="one-time-code"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              maxLength={32}
              placeholder="8 characters"
              aria-invalid={err ? true : undefined}
              aria-describedby={err ? errId : undefined}
              className="h-12 rounded-md border border-line-strong bg-surface px-3 font-mono text-lg tracking-[0.2em] placeholder:font-sans placeholder:text-base placeholder:tracking-normal placeholder:text-subtle focus:border-accent focus:outline-none"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={nameId} className="text-sm font-medium">
              Device name
            </label>
            <input
              id={nameId}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={64}
              autoComplete="off"
              className="h-12 rounded-md border border-line-strong bg-surface px-3 text-base focus:border-accent focus:outline-none"
            />
            <p className="text-sm text-muted">Shown in your device list so you can revoke it later.</p>
          </div>

          {err ? (
            <div id={errId}>
              <Notice tone="danger" title={err.title}>
                {err.body}
              </Notice>
            </div>
          ) : null}

          <Button type="submit" variant="primary" className="h-12 w-full text-base pointer-fine:h-10" disabled={!canSubmit} loading={pair.isPending}>
            {pair.isPending ? "Pairing…" : "Pair"}
          </Button>
          {onCancel ? (
            <Button variant="ghost" onClick={onCancel} className="w-full">
              Keep current pairing
            </Button>
          ) : null}
        </form>

        <p className="mt-auto pt-10 text-sm text-muted">
          Your phone never talks to the internet for this: requests go straight to your computer over Tailscale.
        </p>
      </main>
    </div>
  );
}
