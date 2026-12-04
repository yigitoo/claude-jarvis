import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowUp, Mic, MicOff } from "lucide-react";
import type { Task } from "@superskill/protocol";
import { ApiError, newIdempotencyKey } from "../lib/api";
import { useDictation } from "../lib/speech";
import { speechLang, useSettings } from "../lib/settings";
import { cx } from "../lib/cx";
import { Spinner } from "./ui";

export interface ComposerSubmit {
  prompt: string;
  source: "text" | "voice";
  idempotencyKey: string;
}

function submitErrorText(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.kind === "network") return "Couldn't reach your computer. Your text is kept; send again when you're back online.";
    if (err.code === "workspace_not_allowed") return "That workspace isn't allowed on the computer anymore.";
    if (err.status === 429) return "Too many requests right now. Try again in a moment.";
    return err.message;
  }
  return "Couldn't send. Try again.";
}

/**
 * Text + push-to-talk composer. Tap the mic to toggle, or hold it and release to stop.
 * The Idempotency-Key is kept for the same draft, so retrying after a network error
 * can never start the same task twice.
 */
export function Composer({
  label,
  placeholder,
  onSubmit,
  disabled,
  disabledReason,
  draftKey,
  toolbar,
  compact,
  autoFocus,
}: {
  label: string;
  placeholder: string;
  onSubmit: (s: ComposerSubmit) => Promise<Task>;
  disabled?: boolean;
  disabledReason?: string;
  draftKey?: string;
  toolbar?: ReactNode;
  compact?: boolean;
  autoFocus?: boolean;
}) {
  const settings = useSettings();
  const [text, setText] = useState(() => (draftKey ? (sessionStorage.getItem(draftKey) ?? "") : ""));
  const [usedVoice, setUsedVoice] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [micNote, setMicNote] = useState<string | null>(null);
  const keyRef = useRef<string>(newIdempotencyKey());
  const taRef = useRef<HTMLTextAreaElement>(null);
  const pressStart = useRef(0);
  const inputId = useId();
  const hintId = useId();

  const dictation = useDictation(speechLang(settings), (finalText) => {
    if (!finalText) return;
    setUsedVoice(true);
    setText((t) => (t && !/\s$/.test(t) ? `${t} ${finalText}` : `${t}${finalText}`));
  });

  useEffect(() => {
    if (draftKey) sessionStorage.setItem(draftKey, text);
  }, [text, draftKey]);

  // Auto-grow the textarea (no per-frame work: only on change).
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, compact ? 160 : 280)}px`;
  }, [text, dictation.interim, compact]);

  useEffect(() => {
    if (autoFocus && window.matchMedia("(pointer: fine)").matches) taRef.current?.focus();
  }, [autoFocus]);

  const listening = dictation.state === "listening";
  const canSend = text.trim().length > 0 && !pending && !disabled;

  async function send() {
    if (!canSend) return;
    if (listening) dictation.stop();
    setPending(true);
    setError(null);
    try {
      await onSubmit({ prompt: text.trim(), source: usedVoice ? "voice" : "text", idempotencyKey: keyRef.current });
      setText("");
      setUsedVoice(false);
      keyRef.current = newIdempotencyKey();
    } catch (e) {
      setError(submitErrorText(e));
    } finally {
      setPending(false);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    const fine = window.matchMedia("(pointer: fine)").matches;
    if (e.metaKey || e.ctrlKey || (fine && !e.shiftKey)) {
      e.preventDefault();
      void send();
    }
  }

  function micDown() {
    if (dictation.state === "unsupported") {
      setMicNote("Voice input isn't available in this browser. Typing works everywhere; on iPhone you can also use the keyboard's dictation key.");
      return;
    }
    setMicNote(null);
    pressStart.current = performance.now();
    if (listening) dictation.stop();
    else dictation.start();
  }
  function micUp() {
    // Held for a while = push-to-talk: releasing stops. A quick tap leaves it listening.
    if (listening && performance.now() - pressStart.current > 400) dictation.stop();
  }

  const micMessage = micNote ?? dictation.error;

  return (
    <div className="flex flex-col gap-2">
      <div
        className={cx(
          "rounded-lg border bg-surface transition-colors",
          listening ? "border-accent" : "border-line-strong focus-within:border-fg/40",
          disabled && "opacity-70",
        )}
      >
        <label htmlFor={inputId} className="sr-only">
          {label}
        </label>
        <textarea
          ref={taRef}
          id={inputId}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError(null);
          }}
          onKeyDown={onKeyDown}
          placeholder={disabled && disabledReason ? disabledReason : placeholder}
          disabled={disabled}
          rows={compact ? 1 : 3}
          enterKeyHint="send"
          aria-describedby={hintId}
          className={cx(
            "block w-full resize-none bg-transparent px-3.5 text-base outline-none placeholder:text-subtle disabled:cursor-not-allowed",
            compact ? "min-h-11 py-2.5" : "min-h-24 pt-3 pb-1",
          )}
        />
        {listening && dictation.interim ? (
          <p className="px-3.5 pb-1 text-base text-muted italic" aria-hidden="true">
            {dictation.interim}
          </p>
        ) : null}
        <div className={cx("flex items-center gap-2 px-1.5 pb-1.5", compact ? "pt-0" : "pt-1")}>
          <div className="min-w-0 flex-1">{toolbar}</div>
          <button
            type="button"
            onPointerDown={(e) => {
              if (e.button === 0 && e.pointerType !== "mouse") micDown();
            }}
            onPointerUp={micUp}
            onPointerCancel={micUp}
            onClick={(e) => {
              // Mouse + keyboard use click; touch already handled on pointerdown for instant response.
              if ((e.nativeEvent as PointerEvent).pointerType === "touch" || (e.nativeEvent as PointerEvent).pointerType === "pen") return;
              micDown();
            }}
            onContextMenu={(e) => e.preventDefault()}
            disabled={disabled}
            aria-pressed={listening}
            aria-label={listening ? "Stop dictation" : "Dictate"}
            title={listening ? "Stop dictation" : "Dictate (tap, or hold to talk)"}
            className={cx(
              "pressable relative inline-flex size-11 shrink-0 items-center justify-center rounded-md pointer-fine:size-8",
              listening ? "bg-accent text-accent-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
              dictation.state === "unsupported" && "opacity-50",
            )}
          >
            {listening ? (
              <span aria-hidden="true" className="absolute inset-0 rounded-md ring-2 ring-accent/40 motion-safe:animate-pulse" />
            ) : null}
            {dictation.state === "denied" ? (
              <MicOff className="size-5 pointer-fine:size-4" strokeWidth={1.75} />
            ) : (
              <Mic className="size-5 pointer-fine:size-4" strokeWidth={1.75} />
            )}
          </button>
          <button
            type="button"
            onClick={() => void send()}
            disabled={!canSend}
            aria-label="Send"
            title="Send (Enter)"
            className="pressable inline-flex size-11 shrink-0 items-center justify-center rounded-md bg-primary text-primary-fg disabled:bg-surface-3 disabled:text-subtle pointer-fine:size-8"
          >
            {pending ? <Spinner className="size-4" /> : <ArrowUp className="size-5 pointer-fine:size-4" strokeWidth={2} />}
          </button>
        </div>
      </div>
      <div id={hintId} aria-live="polite" className="min-h-0 px-0.5">
        {listening ? <p className="text-sm text-accent">Listening… speak, then tap the mic or send.</p> : null}
        {micMessage && !listening ? <p className="text-sm text-muted">{micMessage}</p> : null}
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
