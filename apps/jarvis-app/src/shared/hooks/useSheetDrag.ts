import { useEffect, type RefObject } from "react";
import { DESKTOP_QUERY } from "./useMediaQuery";
import { isDesktopShell } from "../lib/desktopShell";

/** Release past this share of the panel's height, or flick faster than this, and it closes. */
const CLOSE_SHARE = 0.25;
const FLICK_PX_PER_MS = 0.45;
/** Movement before a touch counts as a drag rather than a tap. */
const SLOP_PX = 6;
const SETTLE = "transform 320ms cubic-bezier(0.32, 0.72, 0, 1)";
const DISMISS = "transform 220ms cubic-bezier(0.32, 0.72, 0, 1)";

/**
 * Swipe-down-to-close for the phone bottom sheet. The handle and header drag at any time; the
 * scrolling body drags only once it is scrolled to the top and the finger moves down (so lists
 * still scroll). The panel follows the finger 1:1 (resisting upward), the backdrop fades with
 * it, and on release it either slides away or springs back. Off on desktop, where the sheet is
 * a side panel.
 */
export function useSheetDrag(
  open: boolean,
  panelRef: RefObject<HTMLElement | null>,
  grabRef: RefObject<HTMLElement | null>,
  bodyRef: RefObject<HTMLElement | null>,
  onClose: () => void,
): void {
  useEffect(() => {
    const panel = panelRef.current;
    const grab = grabRef.current;
    const body = bodyRef.current;
    if (!open || !panel || !grab || !body) return;
    const dialog = panel.closest("dialog");
    const enabled = () => !window.matchMedia(DESKTOP_QUERY).matches && !isDesktopShell();
    const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let startY = 0;
    let lastY = 0;
    let lastT = 0;
    let velocity = 0;
    let dragging = false;
    let armed = false;

    const setOffset = (dy: number) => {
      // Upward pulls give a little and stop: the sheet is already fully open.
      const y = dy < 0 ? -Math.min(12, Math.sqrt(-dy) * 1.5) : dy;
      panel.style.transform = `translateY(${y}px)`;
      dialog?.style.setProperty("--sheet-drag", String(Math.max(0, Math.min(1, y / panel.offsetHeight))));
    };
    const begin = (y: number) => {
      startY = lastY = y;
      lastT = performance.now();
      velocity = 0;
      armed = true;
      dragging = false;
    };
    const move = (y: number): boolean => {
      if (!armed) return false;
      const dy = y - startY;
      if (!dragging) {
        if (Math.abs(dy) < SLOP_PX) return false;
        dragging = true;
        panel.style.transition = "none";
      }
      const now = performance.now();
      velocity = (y - lastY) / Math.max(1, now - lastT);
      lastY = y;
      lastT = now;
      setOffset(dy);
      return true;
    };
    const end = () => {
      if (!armed) return;
      armed = false;
      if (!dragging) return;
      dragging = false;
      const dy = lastY - startY;
      const close = dy > panel.offsetHeight * CLOSE_SHARE || (velocity > FLICK_PX_PER_MS && dy > 0);
      if (close) {
        panel.style.transition = reduced() ? "none" : DISMISS;
        panel.style.transform = "translateY(100%)";
        dialog?.style.setProperty("--sheet-drag", "1");
        const done = () => {
          onClose();
          // Reset after the dialog has gone, ready for the next open.
          requestAnimationFrame(() => {
            panel.style.transition = "";
            panel.style.transform = "";
            dialog?.style.removeProperty("--sheet-drag");
          });
        };
        if (reduced()) done();
        else window.setTimeout(done, 200);
      } else {
        panel.style.transition = SETTLE;
        panel.style.transform = "";
        dialog?.style.removeProperty("--sheet-drag");
        window.setTimeout(() => (panel.style.transition = ""), 340);
      }
    };

    // Handle and header: pointer events, any input, always draggable.
    const onGrabDown = (e: PointerEvent) => {
      if (!enabled() || e.button !== 0 || (e.target as HTMLElement).closest("button, a, input, textarea, select")) return;
      try {
        grab.setPointerCapture(e.pointerId);
      } catch {
        // No capturable pointer (synthetic events); moves still arrive on the zone.
      }
      begin(e.clientY);
    };
    const onGrabMove = (e: PointerEvent) => void move(e.clientY);
    const onGrabUp = () => end();

    // Body: touch only, and only from the top of the scroll going down.
    const onTouchStart = (e: TouchEvent) => {
      if (!enabled() || e.touches.length !== 1) return;
      if (body.scrollTop > 0) {
        armed = false;
        return;
      }
      begin(e.touches[0]!.clientY);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!armed) return;
      const y = e.touches[0]!.clientY;
      if (!dragging && (y < startY || body.scrollTop > 0)) {
        armed = false; // scrolling up through the list: leave it to the browser
        return;
      }
      if (move(y) && e.cancelable) e.preventDefault();
    };
    const onTouchEnd = () => end();

    grab.addEventListener("pointerdown", onGrabDown);
    grab.addEventListener("pointermove", onGrabMove);
    grab.addEventListener("pointerup", onGrabUp);
    grab.addEventListener("pointercancel", onGrabUp);
    body.addEventListener("touchstart", onTouchStart, { passive: true });
    body.addEventListener("touchmove", onTouchMove, { passive: false });
    body.addEventListener("touchend", onTouchEnd);
    body.addEventListener("touchcancel", onTouchEnd);
    return () => {
      grab.removeEventListener("pointerdown", onGrabDown);
      grab.removeEventListener("pointermove", onGrabMove);
      grab.removeEventListener("pointerup", onGrabUp);
      grab.removeEventListener("pointercancel", onGrabUp);
      body.removeEventListener("touchstart", onTouchStart);
      body.removeEventListener("touchmove", onTouchMove);
      body.removeEventListener("touchend", onTouchEnd);
      body.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [open, panelRef, grabRef, bodyRef, onClose]);
}
