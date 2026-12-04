import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { guessDeviceName } from "../../../shared/lib/format";
import { Button } from "../../../shared/ui/Button";
import { Notice } from "../../../shared/ui/Notice";
import { pairErrorCopy } from "../pairErrors";

const MIN_CODE_LENGTH = 6;
const inputClass = "h-12 rounded-md border border-line-strong bg-surface px-3 focus:border-accent focus:outline-none";

export function PairForm({ initialCode, pending, error, onSubmit }: { initialCode: string; pending: boolean; error: unknown; onSubmit: (code: string, deviceName: string) => void }) {
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState(() => guessDeviceName());
  const codeId = useId();
  const nameId = useId();
  const errId = useId();
  const codeRef = useRef<HTMLInputElement>(null);
  const canSubmit = code.trim().length >= MIN_CODE_LENGTH && name.trim().length > 0 && !pending;
  const err = error ? pairErrorCopy(error) : null;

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
