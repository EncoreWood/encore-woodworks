import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Loader2, MapPin, PenLine, Square, Undo2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { base44 } from "@/api/base44Client";
import useOnsitePhotoOverlay from "./useOnsitePhotoOverlay";
import OnsiteHotspotChooser from "./OnsiteHotspotChooser";
import { arrowHead, isMeaningfulMark, toNormalized, toPixels } from "@/lib/onsiteAnnotation";
import { HOTSPOT_TOOLS, hotspotFromPoints, isMeaningfulHotspot } from "@/lib/onsiteHotspots";

const TOOLS = [
  { key: "pen", label: "Pen", Icon: PenLine },
  { key: "arrow", label: "Arrow", Icon: ArrowUpRight },
  { key: "box", label: "Box", Icon: Square },
  // Marks a spot or an area to point at a real card. Its own tool: it is never
  // saved as photo markup, it opens the card chooser instead.
  { key: "hotspot", label: "Link Card", Icon: MapPin },
];

// High-contrast ink that reads on a bright kitchen and on a dark garage alike,
// with a soft dark halo so it stays visible over white cabinets.
const INK = "#f43f5e";
const INK_WIDTH = 4;
// Card marks get their own colour so they never read as pen/arrow/box markup.
const HOTSPOT_INK = "#22d3ee";

function paintHotspot(ctx, hotspot, width, height) {
  const points = (hotspot.points || []).map((point) => toPixels(point, width, height));
  if (!points.length) return;
  const ring = Math.max(10, Math.min(width, height) * 0.035);

  ctx.save();
  ctx.strokeStyle = HOTSPOT_INK;
  ctx.fillStyle = "rgba(34, 211, 238, 0.18)";
  ctx.lineWidth = 3;
  ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
  ctx.shadowBlur = 3;

  if (hotspot.tool === "region" && points.length >= 2) {
    const [a, b] = points;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    ctx.fill();
    ctx.stroke();
  } else {
    const point = points[0];
    ctx.beginPath();
    ctx.arc(point.x, point.y, ring, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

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
 * The marks are saved on the photo record through the roomOnsiteImages function,
 * which re-checks staff access and the photo's own project and room. The original
 * file is never altered: only the overlay is stored, with the revision it was
 * loaded at, so a stale save is refused instead of overwriting newer markup.
 */
export default function OnsitePhotoAnnotator({ photoId, url, label = "Onsite photo", project, roomName, onExit, onSaved }) {
  const imgRef = useRef(null);
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const [tool, setTool] = useState("pen");
  const [marks, setMarks] = useState([]);
  const [rev, setRev] = useState(0);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  // A marked spot or area waiting for its card. Kept apart from `marks`: it is a
  // card link, not photo markup, so it is never written to the overlay.
  const [hotspot, setHotspot] = useState(null);
  const hotspotStartRef = useRef(null);
  // Saved markup is loaded once, so drawing in progress is never reset under the
  // hand by a background refetch.
  const loadedRef = useRef(false);
  const { data: saved } = useOnsitePhotoOverlay(photoId);

  useEffect(() => {
    if (loadedRef.current || !saved) return;
    loadedRef.current = true;
    setMarks(Array.isArray(saved.overlay) ? saved.overlay : []);
    setRev(saved.rev || 0);
  }, [saved]);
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
    if (draft) {
      if (HOTSPOT_TOOLS.includes(draft.tool)) paintHotspot(ctx, draft, box.width, box.height);
      else paintMark(ctx, draft, box.width, box.height);
    }
    if (hotspot) paintHotspot(ctx, hotspot, box.width, box.height);
  }, [marks, draft, hotspot, box]);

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
    if (tool === "hotspot") {
      hotspotStartRef.current = point;
      setDraftMark({ tool: "pin", points: [point, point] });
      return;
    }
    setDraftMark({ tool, points: [point, point] });
  };

  const onPointerMove = (event) => {
    if (pointerRef.current !== event.pointerId || !draftRef.current) return;
    const point = pointFromEvent(event);
    if (!point) return;
    event.preventDefault();
    const current = draftRef.current;
    if (HOTSPOT_TOOLS.includes(current.tool)) {
      // A tap leaves a pin; dragging turns the same gesture into an area.
      const start = hotspotStartRef.current || current.points[0];
      const dragged = Math.abs(point.x - start.x) >= 0.02 || Math.abs(point.y - start.y) >= 0.02;
      setDraftMark({ tool: dragged ? "region" : "pin", points: [start, point] });
    } else if (current.tool === "pen") {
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
    hotspotStartRef.current = null;
    if (!finished) return;
    if (HOTSPOT_TOOLS.includes(finished.tool)) {
      const marked = hotspotFromPoints(finished.tool, finished.points);
      // A drag too small to be an area still counts as the spot it started on.
      if (isMeaningfulHotspot(marked)) setHotspot(marked);
      else {
        const pin = hotspotFromPoints("pin", [finished.points[0]]);
        if (pin) setHotspot(pin);
      }
      return;
    }
    if (isMeaningfulMark(finished)) {
      setMarks((list) => [...list, finished]);
    }
  };

  const undo = () => {
    setNotice("");
    setMarks((list) => list.slice(0, -1));
  };

  // Save the marks on this photo. The revision sent back is the one loaded, so a
  // second editor's newer markup is never silently overwritten.
  const save = async () => {
    if (saving || !photoId) return;
    setSaving(true);
    setNotice("");
    try {
      const { data } = await base44.functions.invoke("roomOnsiteImages", {
        action: "save_photo_overlay",
        photo_id: photoId,
        overlay: marks,
        rev,
      });
      if (data?.error) {
        setNotice(data.error);
        return;
      }
      setRev(Number(data?.rev) || rev + 1);
      onSaved?.();
      onExit?.();
    } catch (err) {
      setNotice(err?.response?.data?.error || "Could not save the markup. Try again.");
    } finally {
      setSaving(false);
    }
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
          disabled={saving}
          className="flex items-center gap-1 h-8 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-900 text-xs font-bold disabled:opacity-50"
          title="Save the markup"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          <span>{saving ? "Saving…" : "Save"}</span>
        </button>
      </div>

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

      {tool === "hotspot" && !hotspot && (
        <p className="px-3 pb-2 text-[11px] text-cyan-200 flex-shrink-0">
          Tap a spot or drag an area on the photo, then pick the card it belongs to.
        </p>
      )}

      {notice && (
        <p className="px-3 pb-2 text-[11px] font-semibold text-red-300 flex-shrink-0" role="status">
          {notice}
        </p>
      )}

      {hotspot && (
        <OnsiteHotspotChooser
          hotspot={hotspot}
          project={project}
          roomName={roomName}
          photoLabel={label}
          onClose={() => setHotspot(null)}
        />
      )}
    </div>
  );
}