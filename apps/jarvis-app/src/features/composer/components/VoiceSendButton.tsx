import { ArrowUp, AudioLines } from "lucide-react";
import { Loader } from "../../../shared/ui/Loader";

/**
 * The composer's one primary button: a filled circle that is "talk to Jarvis" (waveform) while
 * the field is empty and morphs into the send arrow once there is text.
 */
export function VoiceSendButton({ hasText, canSend, pending, disabled, onSend, onTalk }: {
  hasText: boolean;
  canSend: boolean;
  pending: boolean;
  disabled?: boolean;
  onSend: () => void;
  onTalk: () => void;
}) {
  const sending = hasText || pending;
  return (
    <button
      type="button"
      onClick={sending ? onSend : onTalk}
      disabled={sending ? !canSend : disabled}
      aria-label={sending ? "Send" : "Talk to Jarvis"}
      title={sending ? "Send (Enter)" : "Talk to Jarvis: speak, then tap the pill"}
      className="jv-morph pressable relative inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-fg disabled:bg-surface-3 disabled:text-subtle pointer-fine:size-9"
    >
      <AudioLines data-on={!sending} className="absolute size-5 pointer-fine:size-4.5" strokeWidth={2} aria-hidden="true" />
      <span data-on={sending} className="absolute inline-flex">
        {pending ? <Loader className="size-4" /> : <ArrowUp className="size-5 pointer-fine:size-4.5" strokeWidth={2.25} aria-hidden="true" />}
      </span>
    </button>
  );
}
