import { useCallback, useEffect, useState } from "react";
import {
  PANEL_MARGIN,
  clampPanelPosition,
  initialPanelPosition,
  panelSideForSpot,
  snapPanelPosition,
} from "@/lib/markedSpotPanel";

/**
 * Floating placement for the Marked Spot panel. The panel is not a modal: it sits
 * over part of the photo, can be dragged by its header with a mouse, finger or
 * pen, is clamped inside the viewport on every move and on resize, and can be
 * moved by keyboard or by the side / top / bottom buttons.
 */
export default function useMarkedSpotPanel({ open, spotKey, panelRef }) {
  const [position, setPosition] = useState(null);
  const [dragging, setDragging] = useState(false);

  const viewport = () => ({
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
  });

  const size = () => {
    const rect = panelRef.current?.getBoundingClientRect();
    return { width: rect?.width || 360, height: rect?.height || 420 };
  };

  const place = useCallback((edge) => {
    const { width, height } = size();
    const viewportSize = viewport();
    setPosition(
      edge
        ? snapPanelPosition({ edge, width, height, ...viewportSize })
        : initialPanelPosition({ side: panelSideForSpot(spotKey), width, height, ...viewportSize })
    );
  }, [spotKey, panelRef]);

  // Open near the edge opposite the spot, and keep the panel inside the viewport
  // when the window or orientation changes.
  useEffect(() => {
    if (!open) {
      setPosition(null);
      return undefined;
    }
    const frame = requestAnimationFrame(() => place());
    const onResize = () => {
      const { width, height } = size();
      setPosition((current) =>
        clampPanelPosition({
          x: current?.x ?? PANEL_MARGIN,
          y: current?.y ?? PANEL_MARGIN,
          width,
          height,
          ...viewport(),
        })
      );
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, [open, place]);

  const clampTo = (next) => {
    const { width, height } = size();
    return clampPanelPosition({ ...next, width, height, ...viewport() });
  };

  const onHeaderPointerDown = (event) => {
    // The title and close controls stay usable: a drag never starts on them.
    if (event.button !== 0 && event.pointerType === "mouse") return;
    if (event.target.closest?.("button, a, input, textarea, select, [data-no-drag]")) return;
    const start = position || { x: 0, y: 0 };
    const origin = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDragging(true);

    const move = (moveEvent) => {
      setPosition(clampTo({
        x: start.x + (moveEvent.clientX - origin.x),
        y: start.y + (moveEvent.clientY - origin.y),
      }));
    };
    const end = (endEvent) => {
      setDragging(false);
      try { event.currentTarget.releasePointerCapture?.(endEvent.pointerId); } catch { /* already released */ }
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  const moveBy = (dx, dy) => {
    setPosition((current) => clampTo({ x: (current?.x || 0) + dx, y: (current?.y || 0) + dy }));
  };

  const onHeaderKeyDown = (event) => {
    const step = event.shiftKey ? 64 : 24;
    if (event.key === "ArrowLeft") { event.preventDefault(); moveBy(-step, 0); }
    else if (event.key === "ArrowRight") { event.preventDefault(); moveBy(step, 0); }
    else if (event.key === "ArrowUp") { event.preventDefault(); moveBy(0, -step); }
    else if (event.key === "ArrowDown") { event.preventDefault(); moveBy(0, step); }
    else if (event.key === "Home") { event.preventDefault(); place(); }
  };

  return {
    position,
    dragging,
    onHeaderPointerDown,
    onHeaderKeyDown,
    snapTo: place,
    moveBy,
    reset: () => place(),
  };
}