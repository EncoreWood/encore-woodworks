import { useCallback, useEffect, useRef, useState } from "react";
import OnsitePhotoHotspots from "./OnsitePhotoHotspots";
import { clamp01, toNormalized } from "@/lib/onsiteAnnotation";
import { PIN_TOLERANCE } from "@/lib/onsitePhotoLinks";

/**
 * The tag layer over a production image.
 *
 * It does two things, both measured against the picture's own rendered box (never
 * the letterboxed space around it), so a tag lands on the same place at any size:
 *  - it draws every saved tag as a tappable hotspot, using the same layer the
 *    onsite photos use, so both read the same way;
 *  - while tagging is armed, it captures one tap or drag and hands the marked area
 *    back, and nothing is written until the tag panel confirms it.
 */
export default function ProductionImageTagLayer({
  imgRef,
  stageRef,
  overlay = [],
  links = [],
  tagging = false,
  onPlace,
  onOpen,
}) {
  const [box, setBox] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const [draft, setDraft] = useState(null);
  const pointerRef = useRef(null);
  const draftRef = useRef(null);

  const measure = useCallback(() => {
    const image = imgRef?.current;
    const stage = stageRef?.current;
    if (!image || !stage) return;
    const imageRect = image.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    setBox((current) => {
      const next = {
        left: Math.round(imageRect.left - stageRect.left),
        top: Math.round(imageRect.top - stageRect.top),
        width: Math.round(imageRect.width),
        height: Math.round(imageRect.height),
      };
      const same =
        current.left === next.left &&
        current.top === next.top &&
        current.width === next.width &&
        current.height === next.height;
      return same ? current : next;
    });
  }, [imgRef, stageRef]);

  useEffect(() => {
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => measure());
    if (stageRef?.current) observer.observe(stageRef.current);
    if (imgRef?.current) observer.observe(imgRef.current);
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
    };
  }, [measure, imgRef, stageRef]);

  // Leaving the tagging mode drops a half-drawn area, so it can never be saved by
  // a later tap.
  useEffect(() => {
    if (tagging) return;
    draftRef.current = null;
    setDraft(null);
  }, [tagging]);

  const pointFrom = (event) => {
    const image = imgRef?.current;
    if (!image) return null;
    return toNormalized(image.getBoundingClientRect(), event.clientX, event.clientY);
  };

  const setDraftMark = (mark) => {
    draftRef.current = mark;
    setDraft(mark);
  };

  const onPointerDown = (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const point = pointFrom(event);
    if (!point) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Capture is a nicety; the drag still works without it.
    }
    pointerRef.current = event.pointerId;
    setDraftMark({ points: [point, point] });
  };

  const onPointerMove = (event) => {
    if (pointerRef.current !== event.pointerId || !draftRef.current) return;
    const point = pointFrom(event);
    if (!point) return;
    event.preventDefault();
    setDraftMark({ points: [draftRef.current.points[0], point] });
  };

  const finish = (event) => {
    if (pointerRef.current !== event.pointerId) return;
    pointerRef.current = null;
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      // Already released.
    }
    const finished = draftRef.current;
    setDraftMark(null);
    if (!finished?.points?.length) return;
    onPlace?.(finished.points);
  };

  if (!box.width || !box.height) return null;

  const rect = draft
    ? {
        left: Math.min(draft.points[0].x, draft.points[1].x) * box.width,
        top: Math.min(draft.points[0].y, draft.points[1].y) * box.height,
        width: Math.abs(draft.points[1].x - draft.points[0].x) * box.width,
        height: Math.abs(draft.points[1].y - draft.points[0].y) * box.height,
      }
    : null;
  const isTapDraft =
    !!draft &&
    Math.abs(draft.points[1].x - draft.points[0].x) <= PIN_TOLERANCE &&
    Math.abs(draft.points[1].y - draft.points[0].y) <= PIN_TOLERANCE;

  return (
    <>
      <OnsitePhotoHotspots
        imgRef={imgRef}
        stageRef={stageRef}
        overlay={overlay}
        links={links}
        onOpen={onOpen}
      />

      {tagging && (
        <div
          className="absolute z-10 cursor-crosshair touch-none bg-sky-400/5"
          style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finish}
          onPointerCancel={finish}
        >
          {rect && !isTapDraft && (
            <span
              className="pointer-events-none absolute rounded border-2 border-dashed border-sky-400 bg-sky-400/10"
              style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
            />
          )}
          {isTapDraft && (
            <span
              className="pointer-events-none absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-sky-500 text-[10px] font-bold text-white shadow"
              style={{
                left: clamp01(draft.points[0].x) * box.width,
                top: clamp01(draft.points[0].y) * box.height,
              }}
            >
              +
            </span>
          )}
        </div>
      )}
    </>
  );
}