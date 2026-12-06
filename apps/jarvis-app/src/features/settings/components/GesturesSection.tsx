import { Link } from "wouter";
import { ChevronRight, Hand } from "lucide-react";
import { useGestureBindings } from "../../vision/hooks/useGestureBindings";
import { SettingsGroup } from "./SettingsGroup";

/** Gestures live in Settings: one row that opens the camera and the bindings. */
export function GesturesSection() {
  const bound = useGestureBindings().data?.length ?? 0;
  return (
    <SettingsGroup title="Gestures">
      <Link href="/gestures" className="pressable -mx-4 flex min-h-14 items-center gap-3 px-4 text-sm hover:bg-surface-2 pointer-fine:min-h-12">
        <Hand className="size-4.5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span>Hand gestures</span>
          <span className="text-xs text-muted">{bound ? `${bound} bound` : "Run a command by holding a pose to the camera"}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-subtle" strokeWidth={2} aria-hidden="true" />
      </Link>
    </SettingsGroup>
  );
}
