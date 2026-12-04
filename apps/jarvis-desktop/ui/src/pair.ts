/** Pairing step: the code from `jarvis pair` is handed to the web app, which finishes pairing. */
import { busy, byId, setError } from "./dom";
import { errorMessage, ipc } from "./ipc";

/** packages/protocol PairRequestSchema minimum; the Rust side validates fully. */
const MIN_CODE_CHARS = 6;
/** Grouping shown while typing, e.g. ABCD-2345 for the daemon's 8-character codes. */
const GROUP = 4;
const ALLOWED = /[^A-Z0-9]/g;

function compact(raw: string): string {
  return raw.toUpperCase().replace(ALLOWED, "");
}

function grouped(code: string): string {
  return code.length > GROUP ? `${code.slice(0, GROUP)}-${code.slice(GROUP)}` : code;
}

export function setupPairing(): void {
  const form = byId<HTMLFormElement>("pair-form");
  const input = byId<HTMLInputElement>("pair-code");
  const submit = byId<HTMLButtonElement>("pair-submit");
  const error = byId("pair-error");

  input.addEventListener("input", () => {
    const code = compact(input.value);
    input.value = grouped(code);
    submit.disabled = code.length < MIN_CODE_CHARS;
    setError(error, null);
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const code = compact(input.value);
    if (code.length < MIN_CODE_CHARS) return;
    void busy(submit, () => ipc.pair(code)).catch((err: unknown) => {
      setError(error, errorMessage(err));
      input.focus();
    });
  });

  byId<HTMLButtonElement>("skip-pair").addEventListener("click", () => {
    void ipc.openDaemon().catch((err: unknown) => setError(error, errorMessage(err)));
  });
}

export function focusPairing(): void {
  byId<HTMLInputElement>("pair-code").focus();
}
