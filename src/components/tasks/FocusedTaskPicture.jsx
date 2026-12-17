import { useEffect, useMemo, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import TaskAnnotationLayer from "./TaskAnnotationLayer";
import usePictureZoom from "./usePictureZoom";

const ratio = (value) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

/**
 * The task's picture, shown whole. The photo is laid out at its own aspect ratio
 * inside the frame, so nothing is cropped, and the marked spots sit on that exact
 * box. It opens fitted; zooming in is always the person's own choice.
 */
export default function FocusedTaskPicture({ url, taskSpotKey, annotations = [], title }) {
  const [natural, setNatural] = useState(null);
  const [box, setBox] = useState(null);
  const [failed, setFailed] = useState(false);
  const [selectedKey, setSelectedKey] = useState("");
  const { frameRef, view, zoomed, fit, zoomAt, handlers } = usePictureZoom();

  // The frame is a fixed height, so the picture's box is the largest whole fit
  // inside it. Markers use that box, which keeps every spot on its own part of
  // the photo at any screen size.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || !natural) return undefined;
    const measure = () => {
      const rect = frame.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const scale = Math.min(rect.width / natural.w, rect.height / natural.h);
      setBox({ w: Math.max(1, Math.round(natural.w * scale)), h: Math.max(1, Math.round(natural.h * scale)) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [natural, frameRef]);

  const markers = useMemo(
    () =>
      annotations
        .map((marker) => {
          if (marker.unit === "px") {
            if (!natural?.w || !natural?.h) return null;
            return { ...marker, x: ratio(marker.x / natural.w), y: ratio(marker.y / natural.h), w: 0, h: 0 };
          }
          return { ...marker, is_task_spot: marker.is_task_spot || (!!taskSpotKey && marker.key === taskSpotKey) };
        })
        .filter(Boolean),
    [annotations, natural, taskSpotKey]
  );

  const selected = markers.find((marker) => marker.key === selectedKey);
  const selectedText = selected ? [...selected.notes, ...selected.tasks.map((task) => task.title)].filter(Boolean) : [];

  if (failed) {
    return (
      <p role="status" className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
        This picture is no longer available.
      </p>
    );
  }

  return (
    <section
      className="relative h-[60vh] min-h-[220px] overflow-hidden rounded-xl border bg-slate-950"
      aria-label="Task picture"
    >
      <div
        ref={frameRef}
        className="absolute inset-0 flex items-center justify-center overflow-hidden"
        style={{ touchAction: "none" }}
        {...handlers}
      >
        <div
          className="relative"
          style={{
            width: box?.w ?? "100%",
            height: box?.h ?? "100%",
            transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
            transition: "transform 140ms ease-out",
          }}
        >
          <img
            src={url}
            alt={title || "Task picture"}
            draggable={false}
            className="h-full w-full select-none object-contain"
            onError={() => setFailed(true)}
            onLoad={(event) =>
              setNatural({
                w: event.currentTarget.naturalWidth || 4,
                h: event.currentTarget.naturalHeight || 3,
              })
            }
          />
          {box && <TaskAnnotationLayer markers={markers} selectedKey={selectedKey} onSelect={setSelectedKey} />}
        </div>
      </div>

      {selected && (
        <div className="absolute inset-x-2 bottom-2 max-h-[45%] overflow-y-auto rounded-lg bg-slate-900/90 p-2.5 text-xs text-white shadow-lg">
          {selectedText.length ? (
            selectedText.map((line, index) => (
              <p key={index} className="break-words">
                {line}
              </p>
            ))
          ) : (
            <p className="text-white/70">No note on this marked spot.</p>
          )}
          <button type="button" className="mt-1 text-[11px] underline text-white/70" onClick={() => setSelectedKey("")}>
            Close
          </button>
        </div>
      )}

      <div
        className="absolute right-2 top-2 z-10 flex items-center gap-1 rounded-full bg-black/55 px-1 py-1 text-white shadow-lg"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => zoomAt(1 / 1.5)}
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/20"
          title="Zoom out"
          aria-label="Zoom out"
        >
          <Minus className="h-4 w-4" />
        </button>
        <span className="min-w-[38px] text-center text-[11px] font-semibold tabular-nums">
          {Math.round(view.scale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => zoomAt(1.5)}
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/20"
          title="Zoom in"
          aria-label="Zoom in"
        >
          <Plus className="h-4 w-4" />
        </button>
        {zoomed && (
          <button
            type="button"
            onClick={fit}
            className="flex h-9 items-center gap-1 rounded-full px-2 hover:bg-white/20"
            title="Fit to screen"
            aria-label="Fit to screen"
          >
            <RotateCcw className="h-4 w-4" />
            <span className="text-[11px] font-semibold">Fit</span>
          </button>
        )}
      </div>
    </section>
  );
}