import { DotMark } from "../../../shared/ui/DotMark";
import { useNow } from "../../../shared/hooks/useNow";
import { greetingFor } from "../greeting";

const MINUTE_MS = 60_000;

/**
 * The one display moment: the breathing dot-matrix mark and a time-of-day greeting.
 * `compact` when something needs you: it steps aside to a single line above the card.
 */
export function Greeting({ line, compact }: { line: string; compact?: boolean }) {
  const now = useNow(MINUTE_MS);
  if (compact) {
    return (
      <div className="flex items-center gap-3.5 px-3">
        <DotMark live className="size-8 shrink-0" />
        <div className="flex min-w-0 flex-col">
          <p className="font-display text-lg font-semibold">{greetingFor(new Date(now))}</p>
          <p className="text-sm text-muted">{line}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <DotMark live className="size-10" />
      <div className="flex flex-col gap-2">
        <p className="font-display text-display font-semibold text-balance">{greetingFor(new Date(now))}</p>
        <p className="text-base text-muted text-balance">{line}</p>
      </div>
    </div>
  );
}
