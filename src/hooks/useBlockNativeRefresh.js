import { useEffect } from "react";
import { findScroller } from "@/components/usePullToRefresh";

/**
 * Cancels the browser's own pull-to-refresh reload.
 *
 * Scrolling back up from the bottom of a page ends at the top, and the finger
 * keeps dragging — which mobile browsers read as "pull down to reload". CSS
 * overscroll-behavior is not honoured for that gesture everywhere, so the
 * gesture itself is cancelled here: a downward drag that starts with the page
 * already at the very top never reaches the browser.
 */
export default function useBlockNativeRefresh() {
  useEffect(() => {
    let startY = null;
    let scroller = null;
    let active = false;

    const onTouchStart = (e) => {
      startY = null;
      scroller = null;
      active = false;
      if (e.touches.length !== 1) return; // pinch / multi-finger
      // Leave fixed overlays (dialogs, viewers) alone — they handle their own touches.
      if (e.target.closest?.(".fixed, [data-radix-popper-content-wrapper]")) return;
      // Never interfere with dragging a card (board drag-and-drop owns the gesture).
      if (e.target.closest?.("[data-rfd-draggable-id]")) return;
      const el = findScroller(e.target);
      if (el && el.scrollTop > 0) return; // mid-page: normal scrolling
      scroller = el;
      startY = e.touches[0].clientY;
      active = true;
    };

    const onTouchMove = (e) => {
      if (!active || startY === null) return;
      // The page started scrolling under the finger — hand it back to the page.
      if (scroller && scroller.scrollTop > 0) {
        active = false;
        return;
      }
      if (e.touches[0].clientY - startY <= 0) return; // upward drag = scroll down
      if (e.cancelable) e.preventDefault();
    };

    const end = () => {
      startY = null;
      scroller = null;
      active = false;
    };

    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("touchend", end);
    document.addEventListener("touchcancel", end);

    return () => {
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", end);
    };
  }, []);
}