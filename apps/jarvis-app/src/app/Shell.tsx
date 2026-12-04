import { useRoute, useLocation } from "wouter";
import { cx } from "../shared/lib/cx";
import { Toaster } from "../shared/toast/Toaster";
import { ApprovalsSheet } from "../features/approvals/components/ApprovalsSheet";
import { useApprovalExpiry } from "../features/approvals/cache";
import { ArtifactSheet } from "../features/artifacts/components/ArtifactSheet";
import { FocusWatcher } from "../features/artifacts/components/FocusWatcher";
import { ConfirmActionDialog } from "../features/actions/components/ConfirmActionDialog";
import { HomeColumn } from "./HomeColumn";
import { Routes } from "./Routes";
import { TabBar } from "./TabBar";
import { TopBar } from "./TopBar";
import { WakeWordController } from "./WakeWordController";
import { VoicePillOverlay } from "../features/voice/pill/VoicePillOverlay";
import { useDesktopBridge } from "../features/desktop/hooks/useDesktopBridge";
import { isTopLevel } from "./nav";
import { useFocusOnNavigate } from "./useFocusOnNavigate";

/**
 * Phone: one screen at a time, tab bar on top-level screens.
 * Desktop (or the desktop shell): command sidebar | main pane, artifacts split inside.
 */
export function Shell() {
  const [atHome] = useRoute("/");
  const [location] = useLocation();
  const mainRef = useFocusOnNavigate<HTMLElement>(location, atHome);
  useApprovalExpiry();
  useDesktopBridge();

  return (
    <div className="safe-x flex h-dvh flex-col overflow-hidden">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <div className="flex min-h-0 flex-1 wide:flex-row">
        <aside
          aria-label="Command"
          className={cx(
            "safe-top min-h-0 min-w-0 flex-col wide:flex wide:w-[400px] wide:shrink-0 wide:border-r wide:border-line xl:w-[440px]",
            atHome ? "flex flex-1 wide:flex-none" : "hidden",
          )}
        >
          <TopBar />
          <HomeColumn />
        </aside>
        <main id="main" ref={mainRef} className={cx("safe-top min-h-0 min-w-0 flex-1 flex-col wide:flex", atHome ? "hidden" : "flex")}>
          <Routes />
        </main>
      </div>
      {isTopLevel(location) ? <TabBar /> : null}
      <ApprovalsSheet />
      <ArtifactSheet />
      <ConfirmActionDialog />
      <FocusWatcher />
      <WakeWordController />
      <VoicePillOverlay />
      <Toaster />
    </div>
  );
}
