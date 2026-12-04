import { useState } from "react";
import { Camera } from "lucide-react";
import { IconButton } from "../../../shared/ui/IconButton";
import { LookSheet } from "./LookSheet";

export function LookButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton label="Look: attach a camera snapshot" onClick={() => setOpen(true)}>
        <Camera className="size-5 pointer-fine:size-4" strokeWidth={1.75} aria-hidden="true" />
      </IconButton>
      <LookSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
