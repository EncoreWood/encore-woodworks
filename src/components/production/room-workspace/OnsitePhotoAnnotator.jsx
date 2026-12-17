import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Loader2, PenLine, Square, Tag, Undo2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { base44 } from "@/api/base44Client";
import useOnsitePhotoOverlay from "./useOnsitePhotoOverlay";
import OnsitePhotoLinkCardDialog from "./OnsitePhotoLinkCardDialog";
import { arrowHead, isMeaningfulMark, toNormalized, toPixels } from "@/lib/onsiteAnnotation";

const TOOLS = [
  { key: "pen", label: "Pen", Icon: PenLine },
  { key: "arrow", label: "Arrow", Icon: ArrowUpRight },
  { key: "box", label: "Box", Icon: Square },
  { key: "link", label: "Tag", Icon: Tag },
];

// High-contrast ink that reads on a bright kitchen and on a dark garage alike,
// with a soft dark halo so it stays visible over white cabinets.
const INK = "#f43f5e";
// A marked area that points at a card is drawn in blue, so it never reads as a
// plain markup box.
const LINK_INK = "#38bdf8";
const INK_WIDTH = 4;

function paintMark(ctx, mark, width, height) {
  const points = (mark.points || []).map((point) => toPixels(point, width, height));
  if (points.length < 2) return;
  const start = points[0];
  const end = points[points.length - 1];

  const ink = mark.target ? LINK_INK : INK;
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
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
  } else if (mark.tool === "box" || mark.tool === "link") {
    const width_ = Math.abs(end.x - start.x);
    const height_ = Math.abs(end.y - start.y);
    // A tap is stored as two identical corners: draw it as a pin, not a box.
    if (width_ < 1.5 && height_ < 1.5) {
      ctx.beginPath();
      ctx.arc(start.x, start.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.strokeRect(Math.min(start.x, end.x), Math.min(start.y, end.y), width_, height_);
    }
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
export default function OnsitePhotoAnnotator({
  photoId,
  url,
  label = "Onsite photo",
  projectId = "",
  projectName = "",
  roomName = "",
  // The photo's already-resolved tag contents, so a tag opened while drawing can
  // show what is on it without a second read.
  links = [],
  onExit,
  onSaved,
}) {
  const imgRef = useRef(null);
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const [tool, setTool] = useState("pen");
  const [marks, setMarks] = useState([]);
  const [rev, setRev] = useState(0);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  // A marked area waiting for its card: nothing is written until it is confirmed.
  const [pendingLink, setPendingLink] = useState(null);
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
    if (!finished) return;
    // The tag tool only marks the area: the tag panel opens next, and the marks are
    // written only once something is put on the tag.
    if (finished.tool === "link") {
      setDraftMark(finished);
      setNotice("");
      setPendingLink(finished);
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

      {tool === "link" && !pendingLink && (
        <p className="px-3 pb-1 text-[11px] font-semibold text-sky-300 flex-shrink-0">
          Tap a spot or drag an area, then add cards, notes and tasks to that one tag.
        </p>
      )}

      {notice && (
        <p className="px-3 pb-2 text-[11px] font-semibold text-red-300 flex-shrink-0" role="status">
          {notice}
        </p>
      )}

      <OnsitePhotoLinkCardDialog
        open={!!pendingLink}
        onClose={() => {
          setPendingLink(null);
          setDraftMark(null);
          // Anything the tag panel wrote is already saved; the viewer re-reads it.
          onSaved?.();
        }}
        photoId={photoId}
        points={pendingLink?.points || null}
        links={links}
        onOverlaySaved={(saved) => {
          // A tag saved from the panel is now part of this photo's markup, so the
          // editor's own copy follows it and a later save cannot drop it. The draft
          // is cleared because the saved mark is already in that copy.
          if (Array.isArray(saved?.overlay)) setMarks(saved.overlay);
          if (Number.isFinite(saved?.rev)) setRev(saved.rev);
          setDraftMark(null);
        }}
        overlay={marks}
        rev={rev}
        projectId={projectId}
        projectName={projectName}
        roomName={roomName}
        photoName={label}
      />
    </div>
  );
}