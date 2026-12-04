import { cx } from "../lib/cx";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx("rounded-md bg-surface-2", className)} />;
}
