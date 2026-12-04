import { ApprovalsButton } from "../features/approvals/components/ApprovalsButton";
import { WakeIndicator } from "../features/voice/components/WakeIndicator";
import { ConnectionLabel } from "./ConnectionLabel";
import { SidebarNav } from "./SidebarNav";

export function TopBar() {
  return (
    <header data-tauri-drag-region className="flex h-14 shrink-0 items-center gap-1 px-3 wide:px-4 shell:h-(--titlebar-h) mac:pl-(--traffic-lights-w)">
      <ConnectionLabel />
      <div className="ml-auto flex items-center gap-0.5">
        <WakeIndicator />
        <SidebarNav />
        <ApprovalsButton />
      </div>
    </header>
  );
}
