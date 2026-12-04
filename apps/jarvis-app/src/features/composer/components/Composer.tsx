import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cx } from "../../../shared/lib/cx";
import { hasNativeVoicePill } from "../../../shared/lib/desktopShell";
import { speechLang, useSettings } from "../../settings/store";
import { useVoiceCommandRouter } from "../../actions/hooks/useVoiceCommandRouter";
import { attachmentsStore, clearAttachments } from "../../vision/attachmentsStore";
import { useVoiceHost } from "../../voice/voiceHost";
import { stopVoice, voiceMode } from "../../voice/voiceMode";
import { VoiceStage } from "../../voice/pill/VoiceStage";
import { useComposer, type ComposerSubmit } from "../hooks/useComposer";
import { useInlineDictation } from "../hooks/useInlineDictation";
import { usePushToTalk } from "../hooks/usePushToTalk";
import { sendOnEnter, useAutoGrow, useComposerAutoFocus } from "../hooks/useTextareaBehavior";
import { AttachMenu } from "./AttachMenu";
import { AttachmentTray } from "./AttachmentTray";
import { ComposerStatus } from "./ComposerStatus";
import { ComposerTextarea } from "./ComposerTextarea";
import { MicButton } from "./MicButton";
import { VoiceSendButton } from "./VoiceSendButton";

const MAX_HEIGHT = 200;

export interface ComposerProps {
  label: string;
  placeholder: string;
  onSubmit: ComposerSubmit;
  disabled?: boolean;
  disabledReason?: string;
  draftKey?: string;
  autoFocus?: boolean;
  /** Include pending camera snapshots with the message (and offer the camera in "+"). */
  withAttachments?: boolean;
  /** Open the command palette: from "+", or "/" typed into an empty field. */
  onCommand?: () => void;
  /** Shown above the field (the context line); hidden while the pill is on stage. */
  header?: ReactNode;
}

/**
 * One rounded field: "+" | text | mic (dictation) | talk-or-send. "Talk to Jarvis" starts full
 * voice mode: the composer condenses into the dot-matrix pill with the transcript above it,
 * and finishing (tapping the pill) sends what was said. Enter sends on desktop.
 */
export function Composer({ label, placeholder, onSubmit, disabled, disabledReason, draftKey, autoFocus, withAttachments, onCommand, header }: ComposerProps) {
  const settings = useSettings();
  const routeVoice = useVoiceCommandRouter();
  const c = useComposer({ submit: onSubmit, draftKey, routeVoice });
  const ptt = usePushToTalk(speechLang(settings), c.addSpoken);
  const voice = voiceMode.use();
  const [talking, setTalking] = useState(false);
  const wasListening = useRef(false);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const inputId = useId();
  const hintId = useId();
  const hasText = c.text.trim().length > 0;
  const canSend = hasText && !c.pending && !disabled;
  useVoiceHost();
  useAutoGrow(taRef, c.text, MAX_HEIGHT);
  useComposerAutoFocus(taRef, autoFocus ?? false);

  async function send() {
    if (!canSend) return;
    if (ptt.listening) ptt.stop();
    const attachments = withAttachments ? attachmentsStore.get().map((a) => a.attachment) : [];
    const sent = await c.send(attachments.length ? attachments : undefined);
    if (sent && attachments.length) clearAttachments();
  }

  // Full voice mode: when dictation is over (the pill was tapped, and any transcription is
  // back), send what was said. A refused or failed mic ends it without sending.
  const micFailed = ptt.dictation.state === "denied" || ptt.dictation.state === "error";
  useEffect(() => {
    if (talking && (micFailed || (wasListening.current && !ptt.busy))) {
      setTalking(false);
      if (!micFailed) void send();
    }
    wasListening.current = ptt.busy;
  });

  // Inline dictation keeps the field; everything else spoken (talk, wake word, a voice task
  // running or a reply being read) puts the pill on stage here.
  const dictatingInline = useInlineDictation(ptt.busy, talking, voice.phase);
  if (voice.phase !== "off" && !dictatingInline && !hasNativeVoicePill()) {
    const transcript = (voice.phase === "listening" || voice.phase === "transcribing") && talking ? [c.text, ptt.dictation.interim].filter(Boolean).join(" ") : undefined;
    return <VoiceStage mode={voice.phase} transcript={transcript} message={voice.message} onStop={stopVoice} />;
  }

  return (
    <div className="flex flex-col gap-1.5">
      {header}
      <div className={cx("rounded-xl bg-surface p-1.5 shadow-float", disabled && "opacity-70")}>
        {withAttachments ? <AttachmentTray /> : null}
        <ComposerStatus id={hintId} listening={dictatingInline && ptt.listening} holding={ptt.holding} transcribing={dictatingInline && ptt.dictation.state === "transcribing"} message={ptt.message} error={c.error} />
        {dictatingInline && ptt.dictation.interim ? (
          <p className="px-3 pt-2 text-base text-muted" aria-hidden="true">
            {ptt.dictation.interim}
          </p>
        ) : null}
        <div className="flex items-end gap-1">
          <AttachMenu photo={withAttachments ?? false} onCommand={onCommand} />
          <ComposerTextarea
            ref={taRef}
            id={inputId}
            label={label}
            value={c.text}
            onChange={c.edit}
            onKeyDown={(e) => {
              if (e.key === "/" && !c.text && onCommand) {
                e.preventDefault();
                return onCommand();
              }
              sendOnEnter(e, () => void send());
            }}
            placeholder={disabled && disabledReason ? disabledReason : placeholder}
            disabled={disabled}
            describedBy={hintId}
          />
          <MicButton ptt={ptt} disabled={disabled} />
          <VoiceSendButton
            hasText={hasText}
            canSend={canSend}
            pending={c.pending}
            disabled={disabled}
            onSend={() => void send()}
            onTalk={() => {
              if (ptt.dictation.state !== "unsupported") setTalking(true);
              ptt.begin();
            }}
          />
        </div>
      </div>
    </div>
  );
}
