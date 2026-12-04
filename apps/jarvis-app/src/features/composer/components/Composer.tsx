import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "../../../shared/lib/cx";
import { prefersFinePointer } from "../../../shared/hooks/useMediaQuery";
import { speechLang, useSettings } from "../../settings/store";
import { useVoiceCommandRouter } from "../../actions/hooks/useVoiceCommandRouter";
import { attachmentsStore, clearAttachments } from "../../vision/attachmentsStore";
import { useComposer, type ComposerSubmit } from "../hooks/useComposer";
import { usePushToTalk } from "../hooks/usePushToTalk";
import { useComposerFocusRequests } from "../focusRequest";
import { AttachmentTray } from "./AttachmentTray";
import { ComposerStatus } from "./ComposerStatus";
import { MicButton } from "./MicButton";
import { SendButton } from "./SendButton";

const MAX_HEIGHT = { full: 280, compact: 160 } as const;

export interface ComposerProps {
  label: string;
  placeholder: string;
  onSubmit: ComposerSubmit;
  disabled?: boolean;
  disabledReason?: string;
  draftKey?: string;
  toolbar?: ReactNode;
  compact?: boolean;
  autoFocus?: boolean;
  /** Include pending camera snapshots with the message. */
  withAttachments?: boolean;
}

/** Text + push-to-talk composer. Enter sends on desktop; Cmd/Ctrl+Enter everywhere. */
export function Composer({ label, placeholder, onSubmit, disabled, disabledReason, draftKey, toolbar, compact, autoFocus, withAttachments }: ComposerProps) {
  const settings = useSettings();
  const routeVoice = useVoiceCommandRouter();
  const c = useComposer({ submit: onSubmit, draftKey, routeVoice });
  const ptt = usePushToTalk(speechLang(settings), c.addSpoken);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const inputId = useId();
  const hintId = useId();
  const canSend = c.text.trim().length > 0 && !c.pending && !disabled;

  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, compact ? MAX_HEIGHT.compact : MAX_HEIGHT.full)}px`;
  }, [c.text, compact]);

  const focusRequests = useComposerFocusRequests();
  useEffect(() => {
    if (autoFocus && prefersFinePointer()) taRef.current?.focus();
  }, [autoFocus]);
  // An explicit request (desktop shortcut, HUD shown) focuses even on touch.
  useEffect(() => {
    if (autoFocus && focusRequests > 0) taRef.current?.focus();
  }, [autoFocus, focusRequests]);

  async function send() {
    if (!canSend) return;
    if (ptt.listening) ptt.stop();
    const attachments = withAttachments ? attachmentsStore.get().map((a) => a.attachment) : [];
    const sent = await c.send(attachments.length ? attachments : undefined);
    if (sent && attachments.length) clearAttachments();
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    if (e.metaKey || e.ctrlKey || (prefersFinePointer() && !e.shiftKey)) {
      e.preventDefault();
      void send();
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className={cx("rounded-lg border bg-surface transition-colors", ptt.listening ? "border-accent" : "border-line-strong focus-within:border-fg/40", disabled && "opacity-70")}>
        {withAttachments ? <AttachmentTray /> : null}
        <label htmlFor={inputId} className="sr-only">
          {label}
        </label>
        <textarea
          ref={taRef}
          id={inputId}
          value={c.text}
          onChange={(e) => c.edit(e.target.value)}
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
        {ptt.listening && ptt.dictation.interim ? (
          <p className="px-3.5 pb-1 text-base text-muted italic" aria-hidden="true">
            {ptt.dictation.interim}
          </p>
        ) : null}
        <div className="flex items-center gap-1.5 px-1.5 pb-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">{toolbar}</div>
          <MicButton ptt={ptt} disabled={disabled} />
          <SendButton onSend={() => void send()} disabled={!canSend} pending={c.pending} />
        </div>
      </div>
      <ComposerStatus id={hintId} listening={ptt.listening} message={ptt.message} error={c.error} />
    </div>
  );
}
