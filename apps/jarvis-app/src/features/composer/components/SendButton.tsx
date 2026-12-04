import { ArrowUp } from "lucide-react";
import { Spinner } from "../../../shared/ui/Spinner";

export function SendButton({ onSend, disabled, pending }: { onSend: () => void; disabled: boolean; pending: boolean }) {
  return (
    <button
      type="button"
      onClick={onSend}
      disabled={disabled}
      aria-label="Send"
      title="Send (Enter)"
      className="pressable inline-flex size-11 shrink-0 items-center justify-center rounded-md bg-primary text-primary-fg disabled:bg-surface-3 disabled:text-subtle pointer-fine:size-8"
    >
      {pending ? <Spinner className="size-4" /> : <ArrowUp className="size-5 pointer-fine:size-4" strokeWidth={2} aria-hidden="true" />}
    </button>
  );
}
