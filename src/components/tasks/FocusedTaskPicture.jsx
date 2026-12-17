import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import TaskAnnotationLayer from "./TaskAnnotationLayer";

const ratio = (value) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

/**
 * The task's picture with every annotation on it. Ratio markers arrive in 0-1
 * image space; RoomFile text marks arrive in absolute pixels against the natural
 * image size and are converted once the picture has loaded.
 */
export default function FocusedTaskPicture({ url, taskSpotKey, annotations = [], title }) {
  const [natural, setNatural] = useState(null);
  const [failed, setFailed] = useState(false);
  const [fit, setFit] = useState(false);
  const [selectedKey, setSelectedKey] = useState("");

  const markers = useMemo(
    () =>
      annotations
        .map((marker) => {
          if (marker.unit === "px") {
            if (!natural?.w || !natural?.h) return null;
            return { ...marker, x: ratio(marker.x / natural.w), y: ratio(marker.y / natural.h), w: 0, h: 0 };
          }
          return marker;
        })
        .filter(Boolean),
    [annotations, natural]
  );

  const taskMarker = markers.find((marker) => marker.key === taskSpotKey && (marker.w > 0 || marker.h > 0));
  const focus = !fit && taskMarker ? taskMarker : null;
  const cx = focus ? focus.x + focus.w / 2 : 0.5;
  const cy = focus ? focus.y + focus.h / 2 : 0.5;
  const z = focus ? Math.min(4, Math.max(1, 0.5 / Math.max(focus.w, focus.h, 0.08))) : 1;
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
    <section className="relative h-[54vh] overflow-hidden rounded-xl border bg-muted" aria-label="Task picture">
      <div
        className="absolute left-0 right-0 top-1/2 -translate-y-1/2"
        style={{ aspectRatio: natural ? `${natural.w} / ${natural.h}` : "4 / 3" }}
      >
        <div
          className="relative h-full w-full transition-transform duration-300"
          style={{ transform: `translate(${focus ? (0.5 - cx) * 100 * z : 0}%, ${focus ? (0.5 - cy) * 100 * z : 0}%) scale(${z})` }}
        >
          <img
            src={url}
            alt={title || "Task picture"}
            className="absolute inset-0 h-full w-full object-contain"
            onError={() => setFailed(true)}
            onLoad={(event) =>
              setNatural({
                w: event.currentTarget.naturalWidth || 4,
                h: event.currentTarget.naturalHeight || 3,
              })
            }
          />
          <TaskAnnotationLayer markers={markers} selectedKey={selectedKey} onSelect={setSelectedKey} />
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

      {focus && (
        <Button variant="secondary" size="sm" className="absolute right-2 top-2" onClick={() => setFit(true)}>
          Show whole picture
        </Button>
      )}
      {fit && taskMarker && (
        <Button variant="secondary" size="sm" className="absolute right-2 top-2" onClick={() => setFit(false)}>
          Focus annotation
        </Button>
      )}
    </section>
  );
}