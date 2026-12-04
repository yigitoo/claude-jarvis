import { Search } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { openPalette } from "./paletteStore";

/** Header search: opens the command palette (the same as Cmd/Ctrl+K). */
export function SearchButton() {
  return (
    <IconButton label="Search and commands" onClick={openPalette}>
      <Search className="size-5.5 pointer-fine:size-4.5" strokeWidth={1.75} aria-hidden="true" />
    </IconButton>
  );
}
