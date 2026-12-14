import { useEffect, useRef, useState } from "react";

/**
 * The nearest vertically scrollable ancestor of a touched node — the element
 * that actually scrolls on this page (each open tab is its own scroll panel).
 */
export function findScroller(node) {
  let el = node instanceof Element ? node : null;
  while (el && el !== document.body && el !== document.documentElement) {
    const style = window.getComputedStyle(el);
    const oy = style.overflowY;
    if ((oy === "auto" || oy === "scroll") && el.scrollHeight > el.clientHeight + 1) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

const scrollTopOf = (scroller) =>
  scroller ? scroller.scrollTop : window.scrollY;

/**
 * usePullToRefresh — attaches a native pull-to-refresh gesture to a scrollable element.
 * The gesture only ever starts at the very top of the page: once the content is
 * scrolled (or the finger moves up), touches are left alone so normal scrolling works.
 * @param {Function} onRefresh - async function to call when pull threshold is met
 * @param {Object}   options
 * @param {number}   options.threshold   - px to pull before triggering (default 80)
 * @param {boolean}  options.disabled    - disable the hook (e.g. on desktop)
 */
export default function usePullToRefresh(onRefresh, { threshold = 80, disabled = false } = {}) {
  const containerRef = useRef(null);
  const startYRef = useRef(null);
  const scrollerRef = useRef(null);
  const pullRef = useRef(0);
  const refreshingRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    if (disabled) return;
    const el = containerRef.current || document.documentElement;

    const resetPull = () => {
      pullRef.current = 0;
      setPullDistance(0);
    };

    const onTouchStart = (e) => {
      startYRef.current = null;
      scrollerRef.current = null;
      if (e.touches.length !== 1) return; // ignore pinch / multi-finger gestures
      // Ignore touches that start inside fixed overlays (dialogs, popovers,
      // fullscreen sketch/PDF/3D viewers): preventDefault on their touchmoves
      // swallows taps and stylus strokes on iPad.
      if (e.target.closest?.(".fixed, [data-radix-popper-content-wrapper]")) return;
      // Dragging a card is not a pull: leave the gesture to the board.
      if (e.target.closest?.("[data-rfd-draggable-id]")) return;
      // Only activate when the page is scrolled to the very top
      const scroller = findScroller(e.target);
      if (scrollTopOf(scroller) > 0) return;
      scrollerRef.current = scroller;
      startYRef.current = e.touches[0].clientY;
    };

    const onTouchMove = (e) => {
      if (startYRef.current === null || refreshingRef.current) return;

      // The page started scrolling under the finger: hand the gesture back to it.
      if (scrollTopOf(scrollerRef.current) > 0) {
        startYRef.current = null;
        resetPull();
        return;
      }

      const dy = e.touches[0].clientY - startYRef.current;
      if (dy <= 6) {
        // Upward drag or a tap — normal scrolling, nothing to show
        if (pullRef.current) resetPull();
        return;
      }

      const dist = Math.min(dy, threshold * 1.5);
      pullRef.current = dist;
      setPullDistance(dist);
      // Hold the content still while pulling, and keep the browser's own
      // reload-on-pull from taking over the gesture.
      if (e.cancelable) e.preventDefault();
    };

    const finish = async () => {
      const dist = pullRef.current;
      startYRef.current = null;
      scrollerRef.current = null;
      resetPull();
      if (dist >= threshold && !refreshingRef.current) {
        refreshingRef.current = true;
        setIsRefreshing(true);
        try {
          await onRefreshRef.current?.();
        } finally {
          refreshingRef.current = false;
          setIsRefreshing(false);
        }
      }
    };

    const onTouchCancel = () => {
      startYRef.current = null;
      scrollerRef.current = null;
      resetPull();
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", finish);
    el.addEventListener("touchcancel", onTouchCancel);

    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", finish);
      el.removeEventListener("touchcancel", onTouchCancel);
    };
  }, [threshold, disabled]);

  return { containerRef, pullDistance, isRefreshing };
}