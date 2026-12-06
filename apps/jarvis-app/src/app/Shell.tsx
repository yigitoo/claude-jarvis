import { lazy, Suspense } from "react";
import { useLocation, useRoute } from "wouter";
import { Toaster } from "../shared/toast/Toaster";
import { ConfirmDeleteHost } from "../shared/ui/confirmDelete";
import { ShortcutsSheet, useShortcutsHotkey } from "../features/shortcuts/ShortcutsSheet";
import { isTopLevel } from "../shared/lib/nav";
import { hasNativeVoicePill } from "../shared/lib/desktopShell";
import { HeaderAccessoryProvider, HeaderSearchProvider } from "../shared/ui/HeaderAccessory";
import { ApprovalsSheet } from "../features/approvals/components/ApprovalsSheet";
import { FileDialogHost } from "../features/code/components/FileDialog";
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
import { PanelLeftOpen } from "lucide-react";
import { cx } from "../shared/lib/cx";
import { sidebarCollapsed, toggleSidebar } from "../shared/lib/sidebar";
import { DeleteTaskDialog } from "../features/tasks/components/DeleteTaskDialog";
import { FULL_HUD_ROUTE } from "../features/hud/fullscreen";

const FullHud = lazy(() => import("../features/hud/components/FullHud").then((m) => ({ default: m.FullHud })));

/**
 * Phone: one screen at a time, a floating bar on the four top-level places, the rest in the
 * drawer. Desktop (or the desktop shell): sidebar (the drawer's panel) | main, artifacts split
 * inside the main pane.
 */
export function Shell() {
  const [atHome] = useRoute("/");
  const [fullHud] = useRoute(FULL_HUD_ROUTE);
  const [location] = useLocation();
  const mainRef = useFocusOnNavigate<HTMLElement>(location, atHome);
  const voiceOn = voiceMode.use().phase !== "off" && !hasNativeVoicePill();
  useApprovalExpiry();
  useDesktopBridge();
  usePaletteHotkey();
  useBackShortcuts();
  useShortcutsHotkey();
  const collapsed = sidebarCollapsed.use();

  return (
    <HeaderAccessoryProvider value={<ApprovalsButton />}>
      <HeaderSearchProvider value={<SearchButton />}>
        <div className={cx("flex h-dvh overflow-hidden", !fullHud && "safe-x")}>
          {fullHud ? (
            // The full-screen HUD takes the whole window; the sheets, dialogs, wake word and
            // toasts below stay mounted, so voice and approvals work as everywhere else.
            <Suspense fallback={null}>
              <FullHud />
            </Suspense>
          ) : (
            <>
              <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">
                Skip to content
              </a>
              {/* Folding animates the width (the main column follows) while the panel slides and fades. */}
              <aside
                aria-label="Navigation"
                data-collapsed={collapsed ? "" : undefined}
                inert={collapsed}
                className="jv-sidebar safe-top hidden w-[272px] shrink-0 overflow-hidden border-r border-line/60 wide:flex xl:w-[288px]"
              >
                <div className="jv-sidebar-inner flex w-[272px] shrink-0 flex-col xl:w-[288px]">
                  <NavPanel />
                </div>
              </aside>
              <div className={cx("jv-pane relative flex min-w-0 flex-1 flex-col", collapsed && "sidebar-collapsed")}>
                {collapsed ? (
                  <button
                    key="show-sidebar"
                    type="button"
                    onClick={toggleSidebar}
                    aria-label="Show sidebar"
                    title={`Show sidebar (${navigator.platform.startsWith("Mac") ? "⌘" : "Ctrl+"}\\)`}
                    className="jv-sidebar-show pressable absolute top-[calc(env(safe-area-inset-top)+0.75rem)] left-3 z-30 hidden size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg wide:inline-flex shell:top-[calc((var(--titlebar-h)-2rem)/2)] mac:left-(--traffic-lights-w)"
                  >
                    <PanelLeftOpen className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                ) : null}
                <main id="main" ref={mainRef} className="vt-main safe-top flex min-h-0 flex-1 flex-col">
                  <Routes />
                </main>
                {isTopLevel(location) && !voiceOn ? <BottomNav /> : null}
              </div>
            </>
          )}
          <NavDrawer />
          <ApprovalsSheet />
          <FileDialogHost />
          <DeleteTaskDialog />
          <ArtifactSheet />
          <ConfirmActionDialog />
          <CommandPalette />
          <FocusWatcher />
          <WakeWordController />
          <VoicePillOverlay />
          <ConfirmDeleteHost />
          <ShortcutsSheet />
          <Toaster />
        </div>
      </HeaderSearchProvider>
    </HeaderAccessoryProvider>
  );
}
