import { useEffect, useState } from "react";
import { Loader } from "../shared/ui/Loader";

/** Shown only when a screen's code takes longer than this, so fast loads do not flash. */
const SHOW_AFTER_MS = 150;

/** Suspense fallback while a code-split screen loads: a centred loader instead of a blank pane. */
export function RouteLoader() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), SHOW_AFTER_MS);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div role="status" aria-label="Loading" className="flex min-h-0 flex-1 items-center justify-center py-16 text-muted">
      <Loader className="size-6" />
    </div>
  );
}
