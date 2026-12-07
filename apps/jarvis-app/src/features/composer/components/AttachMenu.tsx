import { useRef, useState } from "react";
import { Camera, Command, LibraryBig, Paperclip, Plus } from "lucide-react";
import { Menu, type MenuItem } from "../../../shared/ui/Menu";
import { LookSheet } from "../../vision/components/LookSheet";
import { attachFiles } from "../../vision/attachFiles";
import { LibraryPicker } from "../../library/components/LibraryPicker";

/** The "+" at the start of the composer: upload files, a camera snapshot, or the command palette. */
export function AttachMenu({ photo, onCommand, extra = [] }: { photo: boolean; onCommand?: () => void; /** Settings for the next message, after a rule (the mode). */ extra?: MenuItem[] }) {
  const [looking, setLooking] = useState(false);
  const [picking, setPicking] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const items: MenuItem[] = [];
  if (photo) {
    items.push({ label: "Upload files", icon: Paperclip, onSelect: () => input.current?.click() });
    items.push({ label: "Take a photo", icon: Camera, onSelect: () => setLooking(true) });
    items.push({ label: "From Library", icon: LibraryBig, onSelect: () => setPicking(true) });
  }
  if (onCommand) items.push({ label: "Commands and actions", icon: Command, onSelect: () => onCommand() });
  extra.forEach((item, i) => items.push(i === 0 && items.length ? { ...item, separated: true } : item));
  if (items.length === 0) return null;
  const plusClass = "pressable group inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-fg hover:bg-surface-3 pointer-fine:size-9";
  // Turns a quarter-and-a-half into an X while its menu is open (purpose: state).
  const plusIcon = <Plus className="size-5.5 transition-transform duration-200 ease-out group-aria-expanded:rotate-45 pointer-fine:size-5" strokeWidth={1.75} aria-hidden="true" />;
  return (
    <>
      <Menu label="Add" items={items} trigger={plusIcon} triggerClassName={plusClass} />
      {photo ? (
        <>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) void attachFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <LookSheet open={looking} onClose={() => setLooking(false)} />
          <LibraryPicker open={picking} onClose={() => setPicking(false)} />
        </>
      ) : null}
    </>
  );
}
