/**
 * Pairing step. On the computer that runs Jarvis the app asks the daemon for a code itself
 * (one click); otherwise, or if that fails, the code from `jarvis pair` is typed in. Either way
 * the web app finishes pairing, so this page never handles a device token.
 */
import { busy, byId, setError, show } from "./dom";
import { errorMessage, ipc } from "./ipc";

/** `jarvis pair` issues 8 letters and digits; more cannot be typed. */
const CODE_CHARS = 8;
/** Grouping shown while typing, e.g. ABCD-2345 for the daemon's 8-character codes. */
const GROUP = 4;
const ALLOWED = /[^A-Z0-9]/g;

let localPairing = false;

function compact(raw: string): string {
  return raw.toUpperCase().replace(ALLOWED, "").slice(0, CODE_CHARS);
}

function grouped(code: string): string {
  return code.length > GROUP ? `${code.slice(0, GROUP)}-${code.slice(GROUP)}` : code;
}

function setCodePanel(open: boolean): void {
  byId("pair-code-toggle").setAttribute("aria-expanded", String(open));
  show(byId("pair-code-panel"), open);
  if (open) byId<HTMLInputElement>("pair-code").focus();
}

export function setupPairing(options: { local: boolean; placeName: string }): void {
  localPairing = options.local;
  const form = byId<HTMLFormElement>("pair-form");
  const input = byId<HTMLInputElement>("pair-code");
  const submit = byId<HTMLButtonElement>("pair-submit");
  const error = byId("pair-error");
  const localButton = byId<HTMLButtonElement>("pair-local-button");
  const localError = byId("pair-local-error");
  const toggle = byId<HTMLButtonElement>("pair-code-toggle");

  // Remote daemon: the code is the only way, so show it open and drop the one-click card.
  show(byId("pair-local"), options.local);
  byId("pair-local-title").textContent = `Pair ${options.placeName} with one click`;
  show(toggle, options.local);
  if (!options.local) setCodePanel(true);

  toggle.addEventListener("click", () => setCodePanel(toggle.getAttribute("aria-expanded") !== "true"));

  localButton.addEventListener("click", () => {
    setError(localError, null);
    void busy(localButton, ipc.pairThisComputer).catch((err: unknown) => {
      setError(localError, errorMessage(err));
      setCodePanel(true);
    });
  });

  input.addEventListener("input", () => {
    const code = compact(input.value);
    input.value = grouped(code);
    submit.disabled = code.length !== CODE_CHARS;
    setError(error, null);
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const code = compact(input.value);
    if (code.length !== CODE_CHARS) return;
    void busy(submit, () => ipc.pair(code)).catch((err: unknown) => {
      setError(error, errorMessage(err));
      input.focus();
    });
  });

  byId<HTMLButtonElement>("skip-pair").addEventListener("click", () => {
    void ipc.openDaemon().catch((err: unknown) => setError(localPairing ? localError : error, errorMessage(err)));
  });
}

export function focusPairing(): void {
  if (localPairing) byId<HTMLButtonElement>("pair-local-button").focus();
  else byId<HTMLInputElement>("pair-code").focus();
}
