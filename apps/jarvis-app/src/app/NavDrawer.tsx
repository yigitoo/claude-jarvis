import { closeNavDrawer, navDrawer } from "../shared/lib/navDrawer";
import { useIsWide } from "../shared/hooks/useMediaQuery";
import { Drawer } from "../shared/ui/Drawer";
import { NavPanel } from "./NavPanel";

/** Phones: the navigation panel in a drawer from the left (desktop shows it as the sidebar). */
export function NavDrawer() {
  const open = navDrawer.use();
  const wide = useIsWide();
  if (wide) return null;
  return (
    <Drawer open={open} onClose={closeNavDrawer} label="Navigation">
      <NavPanel onNavigate={closeNavDrawer} drawer />
    </Drawer>
  );
}
