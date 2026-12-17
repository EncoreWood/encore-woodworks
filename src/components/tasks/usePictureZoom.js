import { useCallback, useEffect, useRef, useState } from "react";

const MAX_SCALE = 5;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * Fit-first picture zoom. The picture always starts whole (scale 1, no offset)
 * and only grows when the person asks: pinch on a phone or iPad, the wheel on a
 * desktop, a double-tap, or the buttons. Double-tap while zoomed, or the Fit
 * control, brings the whole photo back.
 */
export default function usePictureZoom() {
  const frameRef = useRef(null);
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const lastTap = useRef({ at: 0, x: 0, y: 0 });
  const moved = useRef(false);

  const zoomed = view.scale > 1.01;

  const clampView = useCallback((next) => {
    const frame = frameRef.current;
    const scale = clamp(next.scale, 1, MAX_SCALE);
    if (scale <= 1.01 || !frame) return { scale: 1, x: 0, y: 0 };
    const maxX = (frame.clientWidth * (scale - 1)) / 2;
    const maxY = (frame.clientHeight * (scale - 1)) / 2;
    return { scale, x: clamp(next.x, -maxX, maxX), y: clamp(next.y, -maxY, maxY) };
  }, []);

  // Keeps the point under the fingers or the cursor still while the scale changes.
  const zoomAt = useCallback(
    (factor, clientX, clientY) => {
      const frame = frameRef.current;
      if (!frame) return;
      const rect = frame.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const px = clientX ?? cx;
      const py = clientY ?? cy;
      setView((current) => {
        const scale = clamp(current.scale * factor, 1, MAX_SCALE);
        const k = scale / current.scale;
        return clampView({
          scale,
          x: px - cx - (px - cx - current.x) * k,
          y: py - cy - (py - cy - current.y) * k,
        });
      });
    },
    [clampView]
  );

  const fit = useCallback(() => setView({ scale: 1, x: 0, y: 0 }), []);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;
    const onWheel = (event) => {
      event.preventDefault();
      zoomAt(event.deltaY < 0 ? 1.15 : 1 / 1.15, event.clientX, event.clientY);
    };
    frame.addEventListener("wheel", onWheel, { passive: false });
    return () => frame.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const onPointerDown = (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    moved.current = false;
    const list = [...pointers.current.values()];
    if (list.length === 1) {
      gesture.current = { mode: "pan", x: list[0].x, y: list[0].y, baseX: view.x, baseY: view.y };
    } else if (list.length === 2) {
      gesture.current = {
        mode: "pinch",
        dist: Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y),
        midX: (list[0].x + list[1].x) / 2,
        midY: (list[0].y + list[1].y) / 2,
        scale: view.scale,
        x: view.x,
        y: view.y,
      };
      moved.current = true;
    }
  };

  const onPointerMove = (event) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const active = gesture.current;
    if (!active) return;
    const list = [...pointers.current.values()];

    if (active.mode === "pan" && list.length === 1) {
      const dx = list[0].x - active.x;
      const dy = list[0].y - active.y;
      if (Math.hypot(dx, dy) > 4) moved.current = true;
      if (view.scale <= 1.01) return;
      setView(clampView({ scale: view.scale, x: active.baseX + dx, y: active.baseY + dy }));
      return;
    }

    if (active.mode === "pinch" && list.length >= 2) {
      const frame = frameRef.current;
      if (!frame) return;
      const rect = frame.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dist = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
      const midX = (list[0].x + list[1].x) / 2;
      const midY = (list[0].y + list[1].y) / 2;
      const scale = clamp(active.scale * (dist / (active.dist || 1)), 1, MAX_SCALE);
      const k = scale / active.scale;
      setView(
        clampView({
          scale,
          x: midX - cx - (active.midX - cx - active.x) * k,
          y: midY - cy - (active.midY - cy - active.y) * k,
        })
      );
    }
  };

  const endPointer = (event) => {
    pointers.current.delete(event.pointerId);
    const list = [...pointers.current.values()];
    if (list.length === 1) {
      gesture.current = { mode: "pan", x: list[0].x, y: list[0].y, baseX: view.x, baseY: view.y };
      return;
    }
    if (list.length) return;
    gesture.current = null;
    if (moved.current) {
      moved.current = false;
      return;
    }
    // A double-tap toggles between the whole photo and a closer look where it landed.
    const now = Date.now();
    const previous = lastTap.current;
    const near = Math.hypot(event.clientX - previous.x, event.clientY - previous.y) < 40;
    if (now - previous.at < 320 && near) {
      lastTap.current = { at: 0, x: 0, y: 0 };
      if (view.scale > 1.01) fit();
      else zoomAt(2.5, event.clientX, event.clientY);
      return;
    }
    lastTap.current = { at: now, x: event.clientX, y: event.clientY };
  };

  return {
    frameRef,
    view,
    zoomed,
    fit,
    zoomAt,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endPointer,
      onPointerCancel: endPointer,
    },
  };
}