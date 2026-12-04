import { useLocation, useRoute } from "wouter";
import { Toaster } from "../shared/toast/Toaster";
import { isTopLevel } from "../shared/lib/nav";
import { hasNativeVoicePill } from "../shared/lib/desktopShell";
import { HeaderAccessoryProvider, HeaderSearchProvider } from "../shared/ui/HeaderAccessory";
import { ApprovalsSheet } from "../features/approvals/components/ApprovalsSheet";
import { ApprovalsButton } from "../features/approvals/components/ApprovalsButton";
import { useApprovalExpiry } from "../features/approvals/cache";
import { ArtifactSheet } from "../features/artifacts/components/ArtifactSheet";
import { FocusWatcher } from "../features/artifacts/components/FocusWatcher";
import { ConfirmActionDialog } from "../features/actions/components/ConfirmActionDialog";
import { CommandPalette } from "../features/palette/CommandPalette";
import { SearchButton } from "../features/palette/SearchButton";
import { VoicePillOverlay } from "../features/voice/pill/VoicePillOverlay";
import { voiceMode } from "../features/voice/voiceMode";
import { useDesktopBridge } from "../features/desktop/hooks/useDesktopBridge";
import { BottomNav } from "./BottomNav";
import { NavDrawer } from "./NavDrawer";
import { NavPanel } from "./NavPanel";
import { Routes } from "./Routes";
import { WakeWordController } from "./WakeWordController";
import { useFocusOnNavigate } from "./useFocusOnNavigate";
import { usePaletteHotkey } from "./usePaletteHotkey";
import { useBackShortcuts } from "./useBackShortcuts";

/**
 * Phone: one screen at a time, a floating bar on the four top-level places, the rest in the
 * drawer. Desktop (or the desktop shell): sidebar (the drawer's panel) | main, artifacts split
 * inside the main pane.
 */
export function Shell() {
  const [atHome] = useRoute("/");
  const [location] = useLocation();
  const mainRef = useFocusOnNavigate<HTMLElement>(location, atHome);
  const voiceOn = voiceMode.use().phase !== "off" && !hasNativeVoicePill();
  useApprovalExpiry();
  useDesktopBridge();
  usePaletteHotkey();
  useBackShortcuts();

  return (
    <HeaderAccessoryProvider value={<ApprovalsButton />}>
      <HeaderSearchProvider value={<SearchButton />}>
        <div className="safe-x flex h-dvh overflow-hidden">
          <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">
            Skip to content
          </a>
          <aside aria-label="Navigation" className="safe-top hidden w-[288px] shrink-0 flex-col bg-surface/40 wide:flex xl:w-[304px]">
            <NavPanel />
          </aside>
          <div className="flex min-w-0 flex-1 flex-col">
            <main id="main" ref={mainRef} className="vt-main safe-top flex min-h-0 flex-1 flex-col">
              <Routes />
            </main>
            {isTopLevel(location) && !voiceOn ? <BottomNav /> : null}
          </div>
          <NavDrawer />
          <ApprovalsSheet />
          <ArtifactSheet />
          <ConfirmActionDialog />
          <CommandPalette />
          <FocusWatcher />
          <WakeWordController />
          <VoicePillOverlay />
          <Toaster />
        </div>
      </HeaderSearchProvider>
    </HeaderAccessoryProvider>
  );
}
