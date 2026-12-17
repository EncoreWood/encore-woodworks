import { Fragment } from "react";
import { cn } from "@/lib/utils";

// Every marker is a full-size touch target even when the drawn dot is small.
const HIT = 40;

/**
 * All annotations on one picture, positioned in the picture's own 0-1 space so
 * they stay anchored through zoom, pan and any screen size. The task's own spot
 * is the accent one; every other note, task and text mark renders normally.
 */
export default function TaskAnnotationLayer({ markers, selectedKey, onSelect }) {
  if (!markers.length) return null;
  return (
    <div className="pointer-events-none absolute inset-0">
      {markers.map((marker, index) => {
        const cx = marker.x + marker.w / 2;
        const cy = marker.y + marker.h / 2;
        const isTask = marker.is_task_spot;
        const isOpen = marker.key === selectedKey;
        const label = [...marker.notes, ...marker.tasks.map((task) => task.title)].filter(Boolean).join(" · ");
        const count = marker.notes.length + marker.tasks.length;
        const boxed = marker.w > 0 && marker.h > 0;
        return (
          <Fragment key={`${marker.key}-${index}`}>
            {boxed && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute rounded border-2",
                  isTask ? "border-amber-300 bg-amber-300/20" : "border-sky-300/80 bg-sky-300/10"
                )}
                style={{
                  left: `${marker.x * 100}%`,
                  top: `${marker.y * 100}%`,
                  width: `${marker.w * 100}%`,
                  height: `${marker.h * 100}%`,
                  minWidth: 10,
                  minHeight: 10,
                }}
              />
            )}
            <button
              type="button"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                onSelect(isOpen ? "" : marker.key);
              }}
              aria-pressed={isOpen}
              aria-label={label ? `${label}${isTask ? " (this task)" : ""}` : `Marked spot ${index + 1}`}
              title={label || `Marked spot ${index + 1}`}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 touch-manipulation"
              style={{ left: `${cx * 100}%`, top: `${cy * 100}%`, width: HIT, height: HIT }}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[10px] font-bold text-white shadow-md ring-2",
                  isTask ? "h-7 w-7 animate-pulse bg-amber-500 ring-amber-200" : "h-5 w-5",
                  !isTask && (count ? "bg-sky-500 ring-white/70" : "bg-slate-500 ring-white/70"),
                  isOpen && "ring-4"
                )}
              >
                {count > 1 ? count : ""}
              </span>
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}