import { createPortal } from "react-dom";
import { Link2, Loader2, RotateCw, StickyNote, Trash2, X } from "lucide-react";
import useOnsitePhotoBlob from "./useOnsitePhotoBlob";
import { photoErrorMessage } from "@/lib/onsiteImage";

/**
 * Full-size viewer for a privately stored onsite photo. The picture is fetched
 * through a fresh signed URL minted by the roomOnsiteImages function for this
 * photo id, so staff access is re-checked on every open. HEIC photos are
 * converted locally when the browser cannot show them directly.
 */
export default function OnsiteImageViewer({ image, onClose, canDelete = false, onDelete, onLink, onNotes }) {
  const { data: url, isLoading, isError, error, refetch, isFetching } = useOnsitePhotoBlob(
    image?.id,
    image?.file_name
  );
  if (!image) return null;

  const noteTotal = (image.note_count || 0) + (image.task_count || 0);

  return createPortal(
    <div className="fixed inset-0 z-[120] bg-slate-950/90 flex flex-col" onClick={onClose}>
      <div
        className="flex items-center gap-1 px-2 py-2 text-white flex-shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-sm font-semibold truncate flex-1 px-1">
          {image.caption || image.file_name || "Onsite photo"}
        </p>
        {onNotes && (
          <button
            type="button"
            onClick={() => onNotes(image)}
            className="flex items-center gap-1 h-8 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
            title="Notes and tasks for this photo"
          >
            <StickyNote className="w-4 h-4" />
            <span className="hidden sm:inline">Notes &amp; Tasks</span>
            {noteTotal > 0 && <span className="text-[10px] font-bold">{noteTotal}</span>}
          </button>
        )}
        {onLink && (
          <button
            type="button"
            onClick={() => onLink(image)}
            className="flex items-center gap-1 h-8 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
            title="Link this photo to a pickup/missing item"
          >
            <Link2 className="w-4 h-4" /> <span className="hidden sm:inline">Link</span>
          </button>
        )}
        {canDelete && onDelete && (
          <button
            type="button"
            onClick={() => onDelete(image)}
            className="flex items-center gap-1 h-8 px-2 rounded-lg bg-red-500/20 hover:bg-red-500/40 text-xs font-semibold text-red-100"
            title="Delete photo"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="flex items-center justify-center w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20"
          title="Close"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center p-2">
        {isLoading ? (
          <Loader2 className="w-6 h-6 animate-spin text-white/70" />
        ) : isError || !url ? (
          <div className="max-w-sm px-4 text-center" onClick={(e) => e.stopPropagation()}>
            <p className="text-sm text-white/80">{photoErrorMessage(error)}</p>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="mt-3 inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white disabled:opacity-50"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} /> Retry
            </button>
          </div>
        ) : (
          <img
            src={url}
            alt={image.caption || image.file_name || "Onsite photo"}
            className="max-h-full max-w-full object-contain"
          />
        )}
      </div>

      <p className="text-[11px] text-white/60 text-center pb-3 px-3 truncate">
        {image.uploaded_by_name}
        {image.created_date ? ` · ${new Date(image.created_date).toLocaleString()}` : ""}
      </p>
    </div>,
    document.body
  );
}