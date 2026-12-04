import { useEffect, useRef, useState } from "react";

const TICK_MS = 1200;

/** True for a moment after `version` increases (a quiet "this just changed"). */
export function useVersionTick(version: number): boolean {
  const prev = useRef(version);
  const [ticking, setTicking] = useState(false);
  useEffect(() => {
    if (version <= prev.current) return;
    prev.current = version;
    setTicking(true);
    const t = setTimeout(() => setTicking(false), TICK_MS);
    return () => clearTimeout(t);
  }, [version]);
  return ticking;
}
