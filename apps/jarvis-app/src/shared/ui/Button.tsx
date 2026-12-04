import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cx } from "../lib/cx";
import { Loader } from "./Loader";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "md" | "sm";

/** Tone, not borders: primary is solid ink, secondary a tonal fill, danger a red tint. Text buttons use the 10px radius; only icon buttons are round. */
const variants: Record<Variant, string> = {
  primary: "bg-primary text-primary-fg hover:opacity-90 disabled:opacity-40",
  secondary: "bg-surface-2 text-fg hover:bg-surface-3 disabled:opacity-50",
  ghost: "text-fg hover:bg-surface-2 disabled:opacity-40",
  danger: "bg-danger-soft text-danger-text hover:bg-surface-3 disabled:opacity-50",
};
const sizes: Record<Size, string> = {
  // 44px on touch, 36px where a fine pointer exists (desktop density).
  md: "h-11 px-5 text-sm pointer-fine:h-9 pointer-fine:px-4 gap-2",
  sm: "h-9 px-3.5 text-xs gap-1.5 pointer-fine:h-8",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", loading, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        "pressable inline-flex select-none items-center justify-center rounded-md font-medium whitespace-nowrap disabled:cursor-not-allowed",
        variants[variant],
        sizes[size],
        className,
      )}
    >
      {loading ? <Loader className="size-3.5" /> : null}
      {children}
    </button>
  );
});
