import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { guessDeviceName } from "../../../shared/lib/format";
import { Button } from "../../../shared/ui/Button";
import { Notice } from "../../../shared/ui/Notice";
import { pairErrorCopy } from "../pairErrors";

/** `jarvis pair` codes: 8 letters and digits (the daemon ignores case, spaces and dashes). */
export const CODE_LENGTH = 8;
const GROUP = 4;

/** Keeps letters and digits, uppercased, at most 8: pasting "abcd-2345 " gives ABCD2345. */
export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE_LENGTH);
}

/** Shown as ABCD-2345 for readability. */
const grouped = (code: string) => (code.length > GROUP ? `${code.slice(0, GROUP)}-${code.slice(GROUP)}` : code);
const inputClass = "h-13 rounded-lg bg-surface px-4 shadow-card focus:outline-2 focus:outline-signal";

export function PairForm({ initialCode, pending, error, onSubmit }: { initialCode: string; pending: boolean; error: unknown; onSubmit: (code: string, deviceName: string) => void }) {
  const [code, setCode] = useState(() => normalizeCode(initialCode));
  const [name, setName] = useState(() => guessDeviceName());
  const codeId = useId();
  const nameId = useId();
  const errId = useId();
  const codeRef = useRef<HTMLInputElement>(null);
  const canSubmit = code.length === CODE_LENGTH && name.trim().length > 0 && !pending;
  // A new code is a new try: the last attempt's error stops showing as soon as you change it.
  const [edited, setEdited] = useState(false);
  useEffect(() => setEdited(false), [error]);
  const err = error && !edited ? pairErrorCopy(error) : null;

  useEffect(() => {
    if (!initialCode) codeRef.current?.focus();
  }, [initialCode]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (canSubmit) onSubmit(code, name);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={codeId} className="text-sm font-medium">Pairing code</label>
        <input
          ref={codeRef}
          id={codeId}
          value={grouped(code)}
          onChange={(e) => {
            setCode(normalizeCode(e.target.value));
            setEdited(true);
          }}
          autoComplete="one-time-code"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          inputMode="text"
          placeholder="ABCD-2345"
          aria-invalid={err ? true : undefined}
          aria-describedby={err ? errId : undefined}
          className={`${inputClass} font-mono text-lg tracking-[0.2em] placeholder:font-sans placeholder:text-base placeholder:tracking-normal placeholder:text-subtle`}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={nameId} className="text-sm font-medium">Device name</label>
        <input id={nameId} value={name} onChange={(e) => setName(e.target.value)} maxLength={64} autoComplete="off" className={`${inputClass} text-base`} />
        <p className="text-sm text-muted">Shown in your device list so you can revoke it later.</p>
      </div>
      {err ? (
        <div id={errId}>
          <Notice tone="danger" title={err.title}>{err.body}</Notice>
        </div>
      ) : null}
      <Button type="submit" variant="primary" className="h-12 w-full text-base pointer-fine:h-10" disabled={!canSubmit} loading={pending}>
        {pending ? "Pairing…" : "Pair"}
      </Button>
    </form>
  );
}
