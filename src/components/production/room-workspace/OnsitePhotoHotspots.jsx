import { Fragment, useCallback, useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { isPinMark, markRegion, pinPoint, spotKeyForMark } from "@/lib/onsitePhotoLinks";
import SpotCardLabel from "./SpotCardLabel";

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
 * The saved spots drawn over an onsite photo, positioned from the marks' own
 * image-relative geometry. The layer is measured against the picture's rendered
 * box (never the letterboxed stage around it), so a spot lands on the same place
 * at any size, after rotation and after the pane is resized.
 *
 * Every saved spot is a real button: a linked one is labelled with the live
 * title, type and status of the card it points at, and an unlinked one is still
 * openable because its own notes and tasks hang on it. A link whose card has
 * since been deleted or moved reads as a neutral, non-interactive marker — the
 * markup itself is never rewritten.
 *
 * A pin pointing at a real card also shows that card's live name above it before
 * anyone taps — read from the same resolved links, never stored on the photo and
 * never shown for an unavailable one. The name is painted by the pin, never by a
 * second control, so the pin stays the one tap target.
 */
export default function OnsitePhotoHotspots({ imgRef, stageRef, overlay = [], links = [], spotStates = [], onOpen }) {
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

  const spots = overlay
    .map((mark, index) => ({ mark, index, key: spotKeyForMark(mark) }))
    .filter((spot) => spot.key);
  // One tag holds any number of records, so every link is grouped by the mark it
  // sits on. The first one names the tag; the rest are counted beside it.
  const linksByIndex = new Map();
  for (const link of links) {
    const list = linksByIndex.get(link.index) || [];
    list.push(link);
    linksByIndex.set(link.index, list);
  }
  // Each tag's own workload, counted by the server with the markup: a tag with
  // anything still open reads red, and green once everything on it is done.
  const stateByKey = new Map(spotStates.map((spot) => [spot.key, spot]));

  if (!box.width || !box.height || !spots.length) return null;

  return (
    <div
      className="pointer-events-none absolute"
      style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
    >
      {spots.map(({ mark, index, key }, position) => {
        const attached = linksByIndex.get(index) || [];
        const link = attached[0] || null;
        const extra = attached.length - 1;
        const pin = isPinMark(mark);
        const area = markRegion(mark);
        const center = pin
          ? pinPoint(mark)
          : { x: area.x + area.w / 2, y: area.y + area.h / 2 };
        const hitWidth = Math.max(pin ? 0 : area.w * box.width, TOUCH);
        const hitHeight = Math.max(pin ? 0 : area.h * box.height, TOUCH);
        const base = link
          ? link.exists
            ? `${linkKindLabel(link.kind)}: ${link.title || "Untitled"} · ${linkStatusLabel(link.status)}`
            : `${linkKindLabel(link.kind)}: card no longer available`
          : `Tag ${position + 1}`;
        const label = extra > 0 ? `${base} +${extra} more` : base;
        // Only a pin that resolves to a real, scoped card shows its live name.
        // Nothing is stored for it, and an unavailable card keeps a plain pin.
        const pinLabel = pin && link?.exists && link.title ? link.title : "";

        // Red while anything on the tag is unfinished, green once it all is.
        // A tag with nothing hanging on it keeps its neutral colour.
        const state = stateByKey.get(key);
        const needsWork = !!state && state.open > 0;
        const finished = !!state && state.total > 0 && state.open === 0;
        const stateLabel = needsWork ? " · Needs attention" : finished ? " · Done" : "";
        const tagged = attached.length > 0;
        const frameClass = needsWork
          ? "border-red-400/90 bg-red-400/10 hover:bg-red-400/25"
          : finished
            ? "border-emerald-400/90 bg-emerald-400/10 hover:bg-emerald-400/25"
            : tagged
              ? "border-sky-400/90 bg-sky-400/10 hover:bg-sky-400/25"
              : "border-amber-300/90 bg-amber-300/10 hover:bg-amber-300/25";
        const dotClass = needsWork
          ? "bg-red-500"
          : finished
            ? "bg-emerald-500"
            : tagged
              ? "bg-sky-500"
              : "bg-amber-500";

        return (
          <Fragment key={`${key}-${index}`}>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onOpen?.({ link, links: attached, mark, index, key });
              }}
              className={cn(
                "pointer-events-auto absolute flex items-center justify-center rounded-lg outline-none",
                "border-2 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900",
                frameClass
              )}
              style={{
                left: `${center.x * 100}%`,
                top: `${center.y * 100}%`,
                width: hitWidth,
                height: hitHeight,
                transform: "translate(-50%, -50%)",
              }}
              title={`${label}${stateLabel}`}
              aria-label={`${label}${stateLabel}`}
            >
              {pin ? (
                <span
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full text-white shadow-md",
                    dotClass
                  )}
                >
                  <MapPin className="h-4 w-4" />
                </span>
              ) : (
                <span
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white shadow",
                    dotClass
                  )}
                >
                  {spots.length > 1 ? position + 1 : <MapPin className="h-3.5 w-3.5" />}
                </span>
              )}
            </button>
            {pinLabel && (
              <SpotCardLabel
                text={pinLabel}
                cx={center.x * box.width}
                cy={center.y * box.height}
                width={box.width}
                height={box.height}
              />
            )}
          </Fragment>
        );
      })}
    </div>
  );
}