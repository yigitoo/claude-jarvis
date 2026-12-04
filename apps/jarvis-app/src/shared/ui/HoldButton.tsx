import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "../lib/cx";
import { Loader } from "./Loader";

const ARMED_MS = 4000;

/**
 * A deliberate confirm for dangerous actions. With a pointer: press and hold until the fill
 * completes. With a keyboard or assistive tech (a click without a pointer press): the first
 * activation arms it, a second one within a few seconds confirms.
 */
export function HoldButton({
  onConfirm,
  label,
  armedLabel,
  holdMs = 700,
  disabled,
  loading,
  className,
  icon,
}: {
  onConfirm: () => void;
  label: string;
  armedLabel: string;
  holdMs?: number;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  icon?: ReactNode;
}) {
  const [holding, setHolding] = useState(false);
  const [armed, setArmed] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const fired = useRef(false);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), ARMED_MS);
    return () => window.clearTimeout(t);
  }, [armed]);

  const stop = () => {
    window.clearTimeout(timer.current);
    setHolding(false);
  };
  const off = disabled || loading;

  return (
    <button
      type="button"
      disabled={off}
      aria-busy={loading || undefined}
      onPointerDown={(e) => {
        if (off || e.button !== 0) return;
        fired.current = false;
        setHolding(true);
        timer.current = window.setTimeout(() => {
          fired.current = true;
          setHolding(false);
          onConfirm();
        }, holdMs);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        // detail 0: keyboard or assistive tech. Pointer clicks only count through the hold.
        if (e.detail !== 0 || fired.current) return;
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
      className={cx(
        "pressable relative isolate inline-flex h-11 select-none items-center justify-center gap-2 overflow-hidden rounded-md px-5 text-sm font-medium whitespace-nowrap",
        "bg-danger-soft text-danger-text disabled:cursor-not-allowed disabled:opacity-50 pointer-fine:h-9 pointer-fine:px-4",
        className,
      )}
    >
      <span
        aria-hidden="true"
        style={{ transitionDuration: holding ? `${holdMs}ms` : "120ms" }}
        className={cx("absolute inset-0 -z-10 origin-left bg-danger/25 transition-transform ease-linear", holding || armed ? "scale-x-100" : "scale-x-0")}
      />
      {loading ? <Loader className="size-3.5" /> : icon}
      <span aria-live="polite">{armed ? armedLabel : label}</span>
    </button>
  );
}
