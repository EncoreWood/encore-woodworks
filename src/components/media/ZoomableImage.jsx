import { useCallback, useEffect, useRef, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";

const MAX_SCALE = 5;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * A picture you can zoom into: pinch on a touch screen, the wheel or the buttons
 * on a desktop, drag to pan once it is bigger than the frame.
 *
 * A plain tap is never swallowed — it falls through to the parent, so a viewer
 * that closes on tap keeps working at 1x. While zoomed in, a tap does nothing
 * (and a drag is never mistaken for a tap), so the picture can be inspected.
 */
export default function ZoomableImage({
  src,
  alt = "",
  imgRef,
  imgClassName,
  className,
  onZoomChange,
}) {
  const frameRef = useRef(null);
  const ownImgRef = useRef(null);
  const pictureRef = imgRef || ownImgRef;
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const moved = useRef(false);

  const zoomed = view.scale > 1.01;

  useEffect(() => {
    onZoomChange?.(zoomed);
  }, [zoomed, onZoomChange]);

  const clampView = useCallback((next) => {
    const frame = frameRef.current;
    const scale = clamp(next.scale, 1, MAX_SCALE);
    if (scale <= 1.01 || !frame) return { scale: 1, x: 0, y: 0 };
    const maxX = (frame.clientWidth * (scale - 1)) / 2;
    const maxY = (frame.clientHeight * (scale - 1)) / 2;
    return { scale, x: clamp(next.x, -maxX, maxX), y: clamp(next.y, -maxY, maxY) };
  }, []);

  // Keeps the point under the fingers or the cursor still while the scale changes.
  const zoomAround = useCallback(
    (factor, px, py) => {
      const frame = frameRef.current;
      if (!frame) return;
      const rect = frame.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const pointX = px ?? cx;
      const pointY = py ?? cy;
      setView((current) => {
        const scale = clamp(current.scale * factor, 1, MAX_SCALE);
        const k = scale / current.scale;
        return clampView({
          scale,
          x: pointX - cx - (pointX - cx - current.x) * k,
          y: pointY - cy - (pointY - cy - current.y) * k,
        });
      });
    },
    [clampView]
  );

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;
    const onWheel = (event) => {
      event.preventDefault();
      zoomAround(event.deltaY < 0 ? 1.15 : 1 / 1.15, event.clientX, event.clientY);
    };
    frame.addEventListener("wheel", onWheel, { passive: false });
    return () => frame.removeEventListener("wheel", onWheel);
  }, [zoomAround]);

  const onPointerDown = (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    moved.current = false;
    const list = [...pointers.current.values()];
    if (list.length === 1) {
      gesture.current = {
        mode: "pan",
        x: list[0].x,
        y: list[0].y,
        baseX: view.x,
        baseY: view.y,
      };
      setDragging(true);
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
      const dist = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
      const midX = (list[0].x + list[1].x) / 2;
      const midY = (list[0].y + list[1].y) / 2;
      const rect = frame.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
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
      gesture.current = {
        mode: "pan",
        x: list[0].x,
        y: list[0].y,
        baseX: view.x,
        baseY: view.y,
      };
    } else if (list.length === 0) {
      gesture.current = null;
      setDragging(false);
      setView((current) => (current.scale <= 1.05 ? { scale: 1, x: 0, y: 0 } : current));
    }
  };

  const handleClick = (event) => {
    if (moved.current) {
      moved.current = false;
      event.stopPropagation();
      return;
    }
    if (zoomed) event.stopPropagation();
  };

  return (
    <div
      ref={frameRef}
      className={cn(
        "relative flex-1 self-stretch min-h-0 min-w-0 flex items-center justify-center overflow-hidden",
        className
      )}
      style={{ touchAction: "none" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endPointer}
      onPointerCancel={endPointer}
      onClick={handleClick}
    >
      <img
        ref={pictureRef}
        src={src}
        alt={alt}
        draggable={false}
        className={cn("select-none", imgClassName)}
        style={{
          transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
          transition: dragging ? "none" : "transform 140ms ease-out",
          cursor: zoomed ? "grab" : "zoom-in",
        }}
      />

      <div
        className="absolute bottom-2 right-2 z-10 flex items-center gap-1 rounded-full bg-black/55 px-1 py-1 text-white shadow-lg"
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => zoomAround(1 / 1.5)}
          className="flex items-center justify-center w-8 h-8 rounded-full hover:bg-white/20"
          title="Zoom out"
          aria-label="Zoom out"
        >
          <Minus className="w-4 h-4" />
        </button>
        <span className="text-[11px] font-semibold tabular-nums min-w-[34px] text-center">
          {Math.round(view.scale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => zoomAround(1.5)}
          className="flex items-center justify-center w-8 h-8 rounded-full hover:bg-white/20"
          title="Zoom in"
          aria-label="Zoom in"
        >
          <Plus className="w-4 h-4" />
        </button>
        {zoomed && (
          <button
            type="button"
            onClick={() => setView({ scale: 1, x: 0, y: 0 })}
            className="flex items-center justify-center w-8 h-8 rounded-full hover:bg-white/20"
            title="Fit to screen"
            aria-label="Fit to screen"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}