import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link2, Loader2, PenLine, RotateCw, StickyNote, Trash2, X } from "lucide-react";
import useOnsitePhotoBlob from "./useOnsitePhotoBlob";
import useOnsitePhotoOverlay from "./useOnsitePhotoOverlay";
import { photoErrorMessage } from "@/lib/onsiteImage";
import OnsitePhotoNotesTasksPanel from "./OnsitePhotoNotesTasksPanel";
import OnsitePhotoAnnotator from "./OnsitePhotoAnnotator";
import {
  VIEWER_ROOT,
  VIEWER_HEADER,
  VIEWER_BODY,
  PHOTO_PANE,
  PHOTO_STAGE,
  PHOTO_IMG,
  PHOTO_META,
  NOTES_PANE,
} from "./onsiteViewerLayout";

/**
 * Full-size viewer for a privately stored onsite photo. The picture is fetched
 * through a fresh signed URL minted by the roomOnsiteImages function for this
 * photo id, so staff access is re-checked on every open. HEIC photos are
 * converted locally when the browser cannot show them directly.
 *
 * With `showNotes`, the photo's existing notes and tasks are shown beside it from
 * the moment it opens: the same panel the gallery button opens, in its own column
 * that scrolls separately, and below the photo on a phone. Nothing is fetched
 * twice and nothing is written just by opening it.
 */
export default function OnsiteImageViewer({
  image,
  onClose,
  canDelete = false,
  onDelete,
  onLink,
  showNotes = false,
  focusNotes = false,
  currentUser,
  onChanged,
  project,
  roomName,
}) {
  const { data: url, isLoading, isError, error, refetch, isFetching } = useOnsitePhotoBlob(
    image?.id,
    image?.file_name
  );
  // Saved markup for this photo, so the header can show that it has been marked up
  // and a save can refresh the count. Never rendered here: the drawing tools live
  // in markup mode, over the picture.
  const { data: overlayData, refetch: refetchOverlay } = useOnsitePhotoOverlay(image?.id);
  const markCount = overlayData?.overlay?.length || 0;
  // Bumped by the header button so the note field is focused again on demand.
  const [focusRequest, setFocusRequest] = useState(focusNotes ? 1 : 0);
  // Markup is drawn over the picture in place of the plain image; the notes pane
  // beside it stays exactly where it was.
  const [annotating, setAnnotating] = useState(false);

  useEffect(() => { setAnnotating(false); }, [image?.id]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      // Escape leaves markup mode first, so a drawing in progress is not lost
      // by closing the whole viewer.
      if (annotating) {
        setAnnotating(false);
        return;
      }
      onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, annotating]);

  if (!image) return null;

  const noteTotal = (image.note_count || 0) + (image.task_count || 0);
  const label = image.caption || image.file_name || "Onsite photo";

  return createPortal(
    <div className={VIEWER_ROOT} role="dialog" aria-modal="true" aria-label={label}>
      <div className={VIEWER_HEADER}>
        <p className="text-sm font-semibold truncate flex-1 px-1">{label}</p>
        {url && !isLoading && !isError && !annotating && (
          <button
            type="button"
            onClick={() => setAnnotating(true)}
            className="flex items-center gap-1 h-8 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
            title="Mark up this photo"
          >
            <PenLine className="w-4 h-4" />
            <span className="hidden sm:inline">Annotate</span>
            {markCount > 0 && <span className="text-[10px] font-bold">{markCount}</span>}
          </button>
        )}
        {showNotes && (
          <button
            type="button"
            onClick={() => setFocusRequest((n) => n + 1)}
            className="flex items-center gap-1 h-8 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
            title="Notes and tasks for this photo"
            aria-label="Notes and tasks for this photo"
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

      <div className={VIEWER_BODY}>
        {/* Tapping the photo itself still closes, as it always has — except in
            markup mode, where every touch is a stroke. */}
        <div className={PHOTO_PANE} onClick={annotating ? undefined : onClose}>
          {annotating && url && !isError ? (
            <OnsitePhotoAnnotator
              photoId={image.id}
              url={url}
              label={label}
              project={project}
              roomName={roomName}
              onExit={() => setAnnotating(false)}
              onSaved={() => refetchOverlay()}
            />
          ) : (
          <div className={PHOTO_STAGE}>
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
              <img src={url} alt={label} className={PHOTO_IMG} />
            )}
          </div>
          )}
          <p className={PHOTO_META}>
            {image.uploaded_by_name}
            {image.created_date ? ` · ${new Date(image.created_date).toLocaleString()}` : ""}
          </p>
        </div>

        {showNotes && (
          <aside className={NOTES_PANE}>
            <OnsitePhotoNotesTasksPanel
              image={image}
              currentUser={currentUser}
              onChanged={onChanged}
              focusRequest={focusRequest}
            />
          </aside>
        )}
      </div>
    </div>,
    document.body
  );
}