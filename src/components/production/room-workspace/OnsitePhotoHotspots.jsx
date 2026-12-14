import { useCallback, useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { isPinMark, markRegion, pinPoint } from "@/lib/onsitePhotoLinks";

// The app's own tap scale, so a hotspot is comfortable on a shop-floor iPad and
// on a phone without depending on hover or a wide viewport.
const TOUCH = 44;

const STATUS_LABELS = {
  open: "Missing",
  in_progress: "Ordered",
  ready_at_shop: "In Shop",
  installers: "Installers",
  resolved: "Resolved",
  cut: "Cut",
  face_frame: "Face Frame",
  spray: "Spray",
  build: "Build",
  complete: "Complete",
  on_hold: "On Hold",
};

export const linkStatusLabel = (status) => STATUS_LABELS[status] || status || "No status";
export const linkKindLabel = (kind) => (kind === "production" ? "Production card" : "Pickup");

/**
 * The saved card hotspots drawn over an onsite photo, positioned from the marks'
 * own image-relative geometry. The layer is measured against the picture's
 * rendered box (never the letterboxed stage around it), so a hotspot lands on the
 * same spot at any size, after rotation and after the pane is resized.
 *
 * Each hotspot is a real button: tappable, keyboard reachable and labelled with
 * the live title, type and status of the card it points at. A link whose card has
 * since been deleted or moved reads as a neutral, non-interactive marker — the
 * markup itself is never rewritten.
 */
export default function OnsitePhotoHotspots({ imgRef, stageRef, overlay = [], links = [], onOpen }) {
  const [box, setBox] = useState({ left: 0, top: 0, width: 0, height: 0 });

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

  if (!box.width || !box.height || !links.length) return null;

  return (
    <div
      className="pointer-events-none absolute"
      style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
    >
      {links.map((link, position) => {
        const mark = overlay[link.index];
        if (!mark) return null;
        const pin = isPinMark(mark);
        const area = markRegion(mark);
        const center = pin
          ? pinPoint(mark)
          : { x: area.x + area.w / 2, y: area.y + area.h / 2 };
        const hitWidth = Math.max(pin ? 0 : area.w * box.width, TOUCH);
        const hitHeight = Math.max(pin ? 0 : area.h * box.height, TOUCH);
        const label = link.exists
          ? `${linkKindLabel(link.kind)}: ${link.title || "Untitled"} · ${linkStatusLabel(link.status)}`
          : `${linkKindLabel(link.kind)}: card no longer available`;

        const style = {
          left: `${center.x * 100}%`,
          top: `${center.y * 100}%`,
          width: hitWidth,
          height: hitHeight,
          transform: "translate(-50%, -50%)",
        };

        if (!link.exists) {
          return (
            <div
              key={`${link.kind}-${link.id}-${link.index}`}
              className="pointer-events-none absolute flex items-center justify-center rounded-lg border-2 border-dashed border-slate-300/70 bg-slate-900/20"
              style={style}
              title={label}
              aria-label={label}
              role="img"
            >
              <span className="rounded bg-slate-900/70 px-1 text-[10px] font-semibold text-slate-200">
                unavailable
              </span>
            </div>
          );
        }

        return (
          <button
            key={`${link.kind}-${link.id}-${link.index}`}
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onOpen?.(link);
            }}
            className={cn(
              "pointer-events-auto absolute flex items-center justify-center rounded-lg outline-none",
              "border-2 border-sky-400/90 bg-sky-400/10 hover:bg-sky-400/25",
              "focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
            )}
            style={style}
            title={label}
            aria-label={label}
          >
            {pin ? (
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sky-500 text-white shadow-md">
                <MapPin className="h-4 w-4" />
              </span>
            ) : (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sky-500 text-[10px] font-bold text-white shadow">
                {links.length > 1 ? position + 1 : <MapPin className="h-3.5 w-3.5" />}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}