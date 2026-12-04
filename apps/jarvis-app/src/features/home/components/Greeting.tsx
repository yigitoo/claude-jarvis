import { DotMark } from "../../../shared/ui/DotMark";
import { useNow } from "../../../shared/hooks/useNow";
import { greetingFor } from "../greeting";

const MINUTE_MS = 60_000;

/** The one display moment: the breathing dot-matrix mark and a time-of-day greeting. */
export function Greeting({ line }: { line: string }) {
  const now = useNow(MINUTE_MS);
  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <DotMark live className="size-11" />
      <div className="flex flex-col gap-2">
        <p className="font-display text-display font-semibold text-balance">{greetingFor(new Date(now))}</p>
        <p className="text-base text-muted text-balance">{line}</p>
      </div>
    </div>
  );
}
