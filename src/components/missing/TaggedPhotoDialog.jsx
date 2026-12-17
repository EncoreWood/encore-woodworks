import { createPortal } from "react-dom";
import { Loader2, Tag, X } from "lucide-react";
import { markRegion } from "@/lib/onsitePhotoLinks";
import useOnsitePhotoBlob from "@/components/production/room-workspace/useOnsitePhotoBlob";

/** The tags on the picture, with the one this item hangs on picked out. */
export function TagBoxes({ overlay = [], highlight = -1 }) {
  return (
    <div className="pointer-events-none absolute inset-0">
      {overlay.map((mark, index) => {
        const area = markRegion(mark);
        const isPin = area.w < 0.004 && area.h < 0.004;
        const mine = index === highlight;
        if (isPin) {
          return (
            <span
              key={index}
              className={`absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${
                mine ? "border-white bg-sky-500" : "border-white/70 bg-amber-400/80"
              }`}
              style={{ left: `${(area.x + area.w / 2) * 100}%`, top: `${(area.y + area.h / 2) * 100}%` }}
            />
          );
        }
        return (
          <span
            key={index}
            className={`absolute rounded border-2 ${
              mine ? "border-sky-400 bg-sky-400/20" : "border-amber-300/80 bg-amber-300/10"
            }`}
            style={{
              left: `${area.x * 100}%`,
              top: `${area.y * 100}%`,
              width: `${area.w * 100}%`,
              height: `${area.h * 100}%`,
            }}
          />
        );
      })}
    </div>
  );
}

/** A privately stored onsite photo, signed for this viewer before it is shown. */
function OnsitePhoto({ photo }) {
  const { data: url, isLoading, isError } = useOnsitePhotoBlob(photo.record.id, photo.record.file_name);
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16 text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }
  if (isError || !url) {
    return <p className="px-3 py-10 text-center text-xs text-slate-500">This photo could not be opened.</p>;
  }
  return (
    <div className="relative inline-block">
      <img src={url} alt={photo.record.file_name || "Onsite photo"} className="block max-h-[68vh] max-w-full" />
      <TagBoxes overlay={photo.overlay} highlight={photo.index} />
    </div>
  );
}

/**
 * The photo a pickup or missing item is tagged on, opened on its own so the shop
 * can see exactly where the item sits without hunting through the room. Every tag
 * on the picture is outlined and the one carrying this item is picked out.
 */
export default function TaggedPhotoDialog({ open, onClose, photo }) {
  if (!open || !photo) return null;
  const record = photo.record;
  const title = record.label || record.file_name || (photo.kind === "onsite" ? "Onsite photo" : "Production image");

  return createPortal(
    <div className="fixed inset-0 z-[170] flex items-center justify-center bg-slate-950/85 p-3" onClick={onClose}>
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-shrink-0 items-center gap-2 border-b border-slate-200 px-3 py-2">
          <Tag className="h-3.5 w-3.5 flex-shrink-0 text-amber-600" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
            <p className="truncate text-[11px] text-slate-400">
              {record.project_name || "This job"}
              {record.room_name ? ` · ${record.room_name}` : ""}
              {photo.kind === "onsite" ? " · Onsite image" : " · Production image"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto bg-slate-900 p-2">
          <div className="flex justify-center">
            {photo.kind === "onsite" ? (
              <OnsitePhoto photo={photo} />
            ) : (
              <div className="relative inline-block">
                <img src={record.file_url} alt={title} className="block max-h-[68vh] max-w-full" />
                <TagBoxes overlay={photo.overlay} highlight={photo.index} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}