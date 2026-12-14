import { createPortal } from "react-dom";
import { ExternalLink, MapPin, X } from "lucide-react";
import OnsitePhotoNotesTasksPanel from "./OnsitePhotoNotesTasksPanel";
import { linkKindLabel, linkStatusLabel } from "./OnsitePhotoHotspots";

/**
 * One marked spot on an onsite photo.
 *
 * A spot opens here whether or not it points at a card: its own notes and tasks
 * are what the shop works from. When the spot does point at a card, the card is
 * one tap away and opens the app's existing record viewer — this dialog never
 * edits the card itself.
 */
export default function OnsiteSpotDialog({
  spotKey,
  link,
  photoId,
  photoName,
  currentUser,
  onOpenLink,
  onClose,
  onChanged,
}) {
  if (!spotKey || !photoId) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[145] flex items-center justify-center bg-slate-950/80 p-3"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-xl bg-white shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex flex-shrink-0 items-center gap-2 border-b border-slate-200 px-3 py-2">
          <MapPin className="w-4 h-4 flex-shrink-0 text-amber-600" />
          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">Marked spot</p>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {link && (
          <div className="flex-shrink-0 border-b border-slate-200 px-3 py-2">
            {link.exists ? (
              <button
                type="button"
                onClick={() => onOpenLink?.(link)}
                className="flex w-full items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-2 text-left hover:bg-sky-100"
              >
                <ExternalLink className="w-3.5 h-3.5 flex-shrink-0 text-sky-600" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-slate-900">
                    {link.title || "Untitled"}
                  </span>
                  <span className="block truncate text-[10px] text-slate-500">
                    {linkKindLabel(link.kind)} · {linkStatusLabel(link.status)}
                  </span>
                </span>
              </button>
            ) : (
              <p className="text-[11px] text-slate-500">
                {linkKindLabel(link.kind)} no longer available. The markup is unchanged.
              </p>
            )}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-hidden">
          <OnsitePhotoNotesTasksPanel
            image={{ id: photoId, file_name: photoName }}
            spotKey={spotKey}
            currentUser={currentUser}
            onChanged={onChanged}
          />
        </div>
      </div>
    </div>,
    document.body
  );
}