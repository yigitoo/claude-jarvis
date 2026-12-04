import type { MouseEvent, ReactNode } from "react";
import { useOpenInMain } from "../hooks/useOpenInMain";

/** A link that, in the desktop HUD, opens its route in the main window instead. */
export function MainLink({ route, className, children }: { route: string; className: string; children: ReactNode }) {
  const open = useOpenInMain();
  const onClick = (e: MouseEvent) => {
    e.preventDefault();
    open(route);
  };
  return (
    <a href={`#${route}`} onClick={onClick} className={className}>
      {children}
    </a>
  );
}
