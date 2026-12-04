import { useState } from "react";
import { Camera, Command, Plus } from "lucide-react";
import { Menu, type MenuItem } from "../../../shared/ui/Menu";
import { LookSheet } from "../../vision/components/LookSheet";

/** The "+" at the start of the composer: a camera snapshot, or the command palette. */
export function AttachMenu({ photo, onCommand }: { photo: boolean; onCommand?: () => void }) {
  const [looking, setLooking] = useState(false);
  const items: MenuItem[] = [];
  if (photo) items.push({ label: "Take a photo", icon: Camera, onSelect: () => setLooking(true) });
  if (onCommand) items.push({ label: "Commands and actions", icon: Command, onSelect: onCommand });
  if (items.length === 0) return null;
  return (
    <>
      <Menu
        label="Add"
        items={items}
        trigger={<Plus className="size-5.5 pointer-fine:size-5" strokeWidth={1.75} aria-hidden="true" />}
        triggerClassName="pressable inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-fg hover:bg-surface-3 pointer-fine:size-9"
      />
      {photo ? <LookSheet open={looking} onClose={() => setLooking(false)} /> : null}
    </>
  );
}
