import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, PenLine, Square, Undo2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { arrowHead, isMeaningfulMark, toNormalized, toPixels } from "@/lib/onsiteAnnotation";

const TOOLS = [
  { key: "pen", label: "Pen", Icon: PenLine },
  { key: "arrow", label: "Arrow", Icon: ArrowUpRight },
  { key: "box", label: "Box", Icon: Square },
];

// High-contrast ink that reads on a bright kitchen and on a dark garage alike,
// with a soft dark halo so it stays visible over white cabinets.
const INK = "#f43f5e";
const INK_WIDTH = 4;

function paintMark(ctx, mark, width, height) {
  const points = (mark.points || []).map((point) => toPixels(point, width, height));
  if (points.length < 2) return;
  const start = points[0];
  const end = points[points.length - 1];

  ctx.save();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = INK_WIDTH;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(0, 0, 0, 0.6)";
  ctx.shadowBlur = 3;

  if (mark.tool === "pen") {
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.stroke();
  } else if (mark.tool === "box") {
    ctx.strokeRect(
      Math.min(start.x, end.x),
      Math.min(start.y, end.y),
      Math.abs(end.x - start.x),
      Math.abs(end.y - start.y)
    );
  } else {
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    const head = arrowHead(start, end, Math.max(12, Math.min(width, height) * 0.04));
    if (head.length === 2) {
      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(head[0].x, head[0].y);
      ctx.lineTo(head[1].x, head[1].y);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Annotate mode for one onsite photo: freehand pen, arrows and boxes over the
 * whole, uncropped picture. The canvas is measured against the picture's own
 * rendered box (never the letterboxed stage around it), and every mark is kept
 * in image-relative coordinates, so it lines up on a phone, on an iPad and after
 * the viewer is reopened at another size.
 *
 * Saving needs a field on the photo record to keep the marks, and this app's
 * photo storage has none yet. The toolbar says so, and Save never reports a
 * success it did not get.
 */
export default function OnsitePhotoAnnotator({ url, label = "Onsite photo", onExit }) {
  const imgRef = useRef(null);
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const [tool, setTool] = useState("pen");
  const [marks, setMarks] = useState([]);
  const [draft, setDraft] = useState(null);
  const [notice, setNotice] = useState("");
  // The picture's own box inside the stage — the canvas sits exactly on it.
  const [box, setBox] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const draftRef = useRef(null);
  const pointerRef = useRef(null);

  const measure = useCallback(() => {
    const image = imgRef.current;
    const stage = stageRef.current;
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
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !box.width || !box.height) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const ratio = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(box.width * ratio);
    const pixelHeight = Math.round(box.height * ratio);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, box.width, box.height);
    for (const mark of marks) paintMark(ctx, mark, box.width, box.height);
    if (draft) paintMark(ctx, draft, box.width, box.height);
  }, [marks, draft, box]);

  useLayoutEffect(() => {
    draw();
  }, [draw]);

  // Re-measure whenever the photo or its stage changes size: rotation, the split
  // pane, a window resize, or the picture finishing its decode.
  useEffect(() => {
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => measure());
    if (stageRef.current) observer.observe(stageRef.current);
    if (imgRef.current) observer.observe(imgRef.current);
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
    };
  }, [measure]);

  const pointFromEvent = (event) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    return toNormalized(canvas.getBoundingClientRect(), event.clientX, event.clientY);
  };

  const setDraftMark = (mark) => {
    draftRef.current = mark;
    setDraft(mark);
  };

  const onPointerDown = (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const point = pointFromEvent(event);
    if (!point) return;
    event.preventDefault();
    setNotice("");
    try {
      canvasRef.current?.setPointerCapture?.(event.pointerId);
    } catch {
      // Capture is a nicety; drawing still works without it.
    }
    pointerRef.current = event.pointerId;
    setDraftMark({ tool, points: [point, point] });
  };

  const onPointerMove = (event) => {
    if (pointerRef.current !== event.pointerId || !draftRef.current) return;
    const point = pointFromEvent(event);
    if (!point) return;
    event.preventDefault();
    const current = draftRef.current;
    if (current.tool === "pen") {
      setDraftMark({ ...current, points: [...current.points, point] });
    } else {
      setDraftMark({ ...current, points: [current.points[0], point] });
    }
  };

  const finishStroke = (event) => {
    if (pointerRef.current !== event.pointerId) return;
    pointerRef.current = null;
    try {
      canvasRef.current?.releasePointerCapture?.(event.pointerId);
    } catch {
      // Already released.
    }
    const finished = draftRef.current;
    setDraftMark(null);
    if (finished && isMeaningfulMark(finished)) {
      setMarks((list) => [...list, finished]);
    }
  };

  const undo = () => {
    setNotice("");
    setMarks((list) => list.slice(0, -1));
  };

  // No field exists on the photo record for overlays, so Save says so plainly
  // instead of closing as if the markup had been kept.
  const save = () => {
    setNotice(
      "Not saved. Onsite photo records have no field for overlays yet, so these marks stay on screen only until you close this photo."
    );
  };

  const hasMarks = marks.length > 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex flex-wrap items-center gap-1 px-2 pt-1 flex-shrink-0">
        {TOOLS.map(({ key, label: toolLabel, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTool(key)}
            aria-pressed={tool === key}
            title={toolLabel}
            className={cn(
              "flex items-center gap-1 h-8 px-2 rounded-lg text-xs font-semibold",
              tool === key ? "bg-white text-slate-900" : "bg-white/10 hover:bg-white/20 text-white"
            )}
          >
            <Icon className="w-4 h-4" />
            <span className="hidden sm:inline">{toolLabel}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={undo}
          disabled={!hasMarks}
          className="flex items-center gap-1 h-8 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white disabled:opacity-40"
          title="Undo the last mark"
        >
          <Undo2 className="w-4 h-4" />
          <span className="hidden sm:inline">Undo</span>
        </button>
        <div className="flex-1" />
        <button
          type="button"
          onClick={onExit}
          className="flex items-center gap-1 h-8 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white"
          title="Cancel and discard the markup"
        >
          <X className="w-4 h-4" />
          <span className="hidden sm:inline">Cancel</span>
        </button>
        <button
          type="button"
          onClick={save}
          className="flex items-center gap-1 h-8 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-900 text-xs font-bold"
          title="Save the markup"
        >
          <Check className="w-4 h-4" />
          <span>Save</span>
        </button>
      </div>

      <p className="px-2 pt-1 text-[11px] text-amber-200 flex-shrink-0">
        Preview only — this build has nowhere to store photo markup yet, so marks are not saved.
      </p>

      <div ref={stageRef} className="relative flex-1 min-h-0 flex items-center justify-center p-2">
        <img
          ref={imgRef}
          src={url}
          alt={label}
          draggable={false}
          onLoad={measure}
          className="max-h-full max-w-full object-contain block select-none"
        />
        <canvas
          ref={canvasRef}
          className="absolute touch-none cursor-crosshair"
          style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />
      </div>

      {notice && (
        <p className="px-3 pb-2 text-[11px] text-amber-200 flex-shrink-0" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}