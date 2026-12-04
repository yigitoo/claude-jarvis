import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cx } from "../lib/cx";
import { Spinner } from "./Spinner";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "accent";
type Size = "md" | "sm";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-primary-fg hover:opacity-90 disabled:opacity-40",
  accent: "bg-signal text-signal-fg hover:opacity-90 disabled:opacity-40",
  secondary: "bg-surface text-fg border border-line-strong hover:bg-surface-2 disabled:opacity-50",
  ghost: "text-fg hover:bg-surface-2 disabled:opacity-40",
  danger: "bg-surface text-danger-text border border-line-strong hover:bg-danger-soft disabled:opacity-50",
};
const sizes: Record<Size, string> = {
  // 44px on touch, 36px where a fine pointer exists (desktop density).
  md: "h-11 px-4 text-base pointer-fine:h-9 pointer-fine:text-sm gap-2",
  sm: "h-9 px-3 text-sm gap-1.5 pointer-fine:h-8",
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
      {loading ? <Spinner className="size-4" /> : null}
      {children}
    </button>
  );
});
