import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ChevronLeft, ChevronRight, Layers, Link2, Loader2, PenLine, RotateCw, StickyNote, Trash2, X } from "lucide-react";
import useOnsitePhotoBlob from "./useOnsitePhotoBlob";
import useOnsitePhotoOverlay from "./useOnsitePhotoOverlay";
import { photoErrorMessage } from "@/lib/onsiteImage";
import OnsitePhotoNotesTasksPanel from "./OnsitePhotoNotesTasksPanel";
import OnsitePhotoAnnotator from "./OnsitePhotoAnnotator";
import OnsitePhotoHotspots from "./OnsitePhotoHotspots";
import OnsiteSpotDialog from "./OnsiteSpotDialog";
import OnsitePhotoLinkCardDialog from "./OnsitePhotoLinkCardDialog";
import { linkErrorMessage, linksForSpot, removeSpotTarget, spotIndexForKey, spotKeyForMark } from "@/lib/onsitePhotoLinks";
import OnsitePhotoLinksPanel from "./OnsitePhotoLinksPanel";
import MissingItemCardViewerDialog from "@/components/production/MissingItemCardViewerDialog";
import ZoomableImage from "@/components/media/ZoomableImage";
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
  project,
  roomName = "",
  onClose,
  canDelete = false,
  onDelete,
  onLink,
  showNotes = false,
  focusNotes = false,
  // Stepping through the room's other photos. Null means there is none that way.
  onPrev = null,
  onNext = null,
  currentUser,
  onChanged,
}) {
  const queryClient = useQueryClient();
  const imgRef = useRef(null);
  const stageRef = useRef(null);
  const { data: url, isLoading, isError, error, refetch, isFetching } = useOnsitePhotoBlob(
    image?.id,
    image?.file_name
  );
  // Saved markup for this photo, so the header can show that it has been marked up
  // and a save can refresh the count. Never rendered here: the drawing tools live
  // in markup mode, over the picture.
  const { data: overlayData, refetch: refetchOverlay } = useOnsitePhotoOverlay(image?.id);
  const markCount = overlayData?.overlay?.length || 0;
  const overlay = overlayData?.overlay || [];
  const overlayRev = overlayData?.rev || 0;
  // The card hotspots on this photo, resolved live by the function. A link whose
  // card has since gone reads as unavailable instead of breaking the markup.
  const links = overlayData?.links || [];
  // The side pane beside the photo. A pin opens it; the header button reopens it.
  const [notesOpen, setNotesOpen] = useState(showNotes);
  const [showCards, setShowCards] = useState(false);
  const [openCardId, setOpenCardId] = useState(null);

  // Zoomed in on the picture: the saved spots step aside so the detail is clear,
  // and a tap no longer closes the viewer.
  const [zoomed, setZoomed] = useState(false);
  // The spot shown in the side pane (a pin with a card), and the spot shown in its
  // own floating panel (a plain mark with no card).
  const [spotView, setSpotView] = useState(null);
  const [spotPanel, setSpotPanel] = useState(null);
  // Adding to an open tag: { spotKey, action } while that panel is up.
  const [tagAdd, setTagAdd] = useState(null);
  // The hotspot that opened the spot panel, so focus goes back to it on close.
  const hotspotOpenerRef = useRef(null);

  // Every tap on a tag opens that one tag's panel: everything attached to it —
  // pickup cards, linked production cards, its notes and its tasks — in one place,
  // with the ways to attach more.
  const openSpot = (index) => {
    const key = spotKeyForMark(overlay[index]);
    if (!key) return;
    hotspotOpenerRef.current = document.activeElement;
    setSpotPanel({ key });
  };

  const openHotspot = ({ index } = {}) => openSpot(index);

  // The tag that is open, and everything currently attached to it. Read from the
  // live links each render, so adding or removing a record shows up immediately.
  const openSpotLinks = spotPanel
    ? linksForSpot(links, spotIndexForKey(overlay, spotPanel.key))
    : [];

  // Taking a record off a tag removes only that link: the record itself stays in
  // the Pickup list or on the production board exactly as it was.
  const removeTagLink = async (entry) => {
    if (!spotPanel?.key) return;
    if (
      !window.confirm(
        `Take "${entry.title || "this record"}" off this tag? The record itself is not deleted.`
      )
    ) {
      return;
    }
    try {
      await removeSpotTarget({
        invoke: base44.functions.invoke,
        photoId: image.id,
        overlay,
        rev: overlayRev,
        spotKey: spotPanel.key,
        target: entry,
      });
      afterLinksChanged();
    } catch (err) {
      window.alert(linkErrorMessage(err, "It was not taken off the tag. Try again."));
    }
  };

  // Leaving the spot view returns to the photo's own notes, or hides the pane when
  // the viewer was opened without it.
  const closeSidebar = () => {
    setSpotView(null);
    setNotesOpen(showNotes);
  };

  const closeSpotPanel = () => {
    setSpotPanel(null);
    hotspotOpenerRef.current?.focus?.();
    hotspotOpenerRef.current = null;
  };

  // A tap on the photo backs out one layer at a time — an open spot, then the
  // photo's own notes, then the viewer itself — so a touch screen always has a way
  // to close what is open without hunting for a small button.
  const handlePaneTap = () => {
    if (spotPanel) {
      closeSpotPanel();
      return;
    }
    if (spotView) {
      closeSidebar();
      return;
    }
    onClose?.();
  };

  const openLinkedRecord = (link) => {
    if (!link?.exists) return;
    // A production hotspot uses the app's existing jump-to-card viewer; a pickup
    // hotspot opens the side pane, with its spot's notes.
    if (link.kind === "production") {
      setOpenCardId(link.id);
      return;
    }
    const key = spotKeyForMark(overlay[link.index]);
    if (key) {
      setNotesOpen(true);
      setSpotView({ link, key });
    }
  };

  // After a link, an unlink or an edit: re-read this photo's links and every list
  // that shows the same records, so the Pickup list and its counts match.
  const afterLinksChanged = () => {
    refetchOverlay();
    queryClient.invalidateQueries({ queryKey: ["pickupItems"] });
    queryClient.invalidateQueries({ queryKey: ["productionItems"] });
    queryClient.invalidateQueries({ queryKey: ["roomLinkedCards"] });
    onChanged?.();
  };

  // Deleting a tag takes the mark and the spot's own notes and tasks with it. The
  // card it pointed at is never touched.
  const deleteSpot = async (key) => {
    const { data } = await base44.functions.invoke("roomOnsiteImages", {
      action: "delete_spot",
      photo_id: image.id,
      spot_id: key,
      rev: overlayRev,
    });
    if (data?.error) throw new Error(data.error);
    closeSpotPanel();
    queryClient.invalidateQueries({ queryKey: ["roomOnsitePhotoNotes", image.id] });
    afterLinksChanged();
  };
  // Bumped by the header button so the note field is focused again on demand.
  const [focusRequest, setFocusRequest] = useState(focusNotes ? 1 : 0);
  // Markup is drawn over the picture in place of the plain image; the notes pane
  // beside it stays exactly where it was.
  const [annotating, setAnnotating] = useState(false);

  useEffect(() => {
    setAnnotating(false);
    setNotesOpen(showNotes);
    setShowCards(false);
    setOpenCardId(null);
    setSpotView(null);
    setSpotPanel(null);
  }, [image?.id, showNotes]);

  useEffect(() => {
    const onKeyDown = (event) => {
      // Arrow keys step through the room's photos, unless a panel or a drawing
      // session on top of the photo is using the keyboard.
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        if (annotating || spotView || spotPanel || showCards || openCardId) return;
        const step = event.key === "ArrowLeft" ? onPrev : onNext;
        if (!step) return;
        event.preventDefault();
        step();
        return;
      }
      if (event.key !== "Escape") return;
      // Escape closes the top interaction only: an open marked spot, link, card
      // list or record viewer handles its own Escape and the photo stays open.
      if (spotView || spotPanel || showCards || openCardId) return;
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
  }, [onClose, annotating, spotView, spotPanel, showCards, openCardId, onPrev, onNext]);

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
            className="flex items-center gap-1 h-9 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold touch-manipulation"
            title="Mark up this photo"
          >
            <PenLine className="w-4 h-4" />
            <span className="hidden sm:inline">Annotate</span>
            {markCount > 0 && <span className="text-[10px] font-bold">{markCount}</span>}
          </button>
        )}
        {links.length > 0 && !annotating && (
          <button
            type="button"
            onClick={() => setShowCards(true)}
            className="flex items-center gap-1 h-9 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold touch-manipulation"
            title="Cards linked to marked areas on this photo"
          >
            <Layers className="w-4 h-4" />
            <span className="hidden sm:inline">Cards</span>
            <span className="text-[10px] font-bold">{links.length}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            // The photo's own notes: leaves a spot's view and focuses the note field.
            setSpotView(null);
            setNotesOpen(true);
            setFocusRequest((n) => n + 1);
          }}
          className="flex items-center gap-1 h-9 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold touch-manipulation"
          title="Notes and tasks for this photo"
          aria-label="Notes and tasks for this photo"
        >
          <StickyNote className="w-4 h-4" />
          <span className="hidden sm:inline">Notes &amp; Tasks</span>
          {noteTotal > 0 && <span className="text-[10px] font-bold">{noteTotal}</span>}
        </button>
        {onLink && (
          <button
            type="button"
            onClick={() => onLink(image)}
            className="flex items-center gap-1 h-9 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold touch-manipulation"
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
          className="flex items-center justify-center w-10 h-10 rounded-lg bg-white/10 hover:bg-white/20 touch-manipulation"
          title="Close"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className={VIEWER_BODY}>
        {/* Tapping the photo itself still closes, as it always has — except in
            markup mode, where every touch is a stroke, and while a marked spot is
            open, so the photo behind it can be read and panned untouched. */}
        <div className={PHOTO_PANE} onClick={annotating ? undefined : handlePaneTap}>
          {annotating && url && !isError ? (
            <OnsitePhotoAnnotator
              photoId={image.id}
              url={url}
              label={label}
              projectId={project?.id || image.project_id || ""}
              projectName={project?.project_name || ""}
              roomName={roomName}
              links={links}
              onExit={() => setAnnotating(false)}
              onSaved={() => afterLinksChanged()}
            />
          ) : (
          <div className={`${PHOTO_STAGE} relative`} ref={stageRef}>
            {!spotView && !spotPanel && (onPrev || onNext) && (
              <>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onPrev?.(); }}
                  disabled={!onPrev}
                  className="absolute left-2 top-1/2 -translate-y-1/2 z-10 flex items-center justify-center w-12 h-12 rounded-full bg-black/50 hover:bg-black/70 text-white disabled:opacity-25 disabled:cursor-default touch-manipulation"
                  title="Previous photo"
                  aria-label="Previous photo"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onNext?.(); }}
                  disabled={!onNext}
                  className="absolute right-2 top-1/2 -translate-y-1/2 z-10 flex items-center justify-center w-12 h-12 rounded-full bg-black/50 hover:bg-black/70 text-white disabled:opacity-25 disabled:cursor-default touch-manipulation"
                  title="Next photo"
                  aria-label="Next photo"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}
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
              <>
                <ZoomableImage
                  src={url}
                  alt={label}
                  imgRef={imgRef}
                  imgClassName={PHOTO_IMG}
                  onZoomChange={setZoomed}
                />
                {!zoomed && (
                  <OnsitePhotoHotspots
                    imgRef={imgRef}
                    stageRef={stageRef}
                    overlay={overlay}
                    links={links}
                    spotStates={overlayData?.spots || []}
                    onOpen={openHotspot}
                  />
                )}
              </>
            )}
          </div>
          )}
          <p className={PHOTO_META}>
            {image.uploaded_by_name}
            {image.created_date ? ` · ${new Date(image.created_date).toLocaleString()}` : ""}
          </p>
        </div>

        {(notesOpen || spotView) && (
          <aside className={NOTES_PANE}>
            <OnsitePhotoNotesTasksPanel
              image={image}
              currentUser={currentUser}
              onChanged={onChanged}
              focusRequest={focusRequest}
              spotKey={spotView?.key || ""}
              spotLink={spotView?.link || null}
              overlay={overlay}
              rev={overlayRev}
              onOpenCard={(cardId) => setOpenCardId(cardId)}
              onUnlinked={() => setSpotView(null)}
              onClose={closeSidebar}
            />
          </aside>
        )}
      </div>

      {/* A mark with no card opens its own notes and tasks in a floating panel, never
          a blocking modal. A pin with a card opens the side pane instead. */}
      {spotPanel && (
        <OnsiteSpotDialog
          spotKey={spotPanel.key}
          links={openSpotLinks}
          photoId={image.id}
          photoName={image.file_name}
          currentUser={currentUser}
          onOpenLink={(link) => {
            setSpotPanel(null);
            openLinkedRecord(link);
          }}
          onAdd={(action) => setTagAdd({ spotKey: spotPanel.key, action })}
          onRemoveLink={removeTagLink}
          onClose={closeSpotPanel}
          onChanged={afterLinksChanged}
          onDelete={() => deleteSpot(spotPanel.key)}
        />
      )}

      {/* Adding to a tag that is already on the photo: the same panel the tag
          opens with when it is first placed. */}
      {tagAdd && (
        <OnsitePhotoLinkCardDialog
          open
          onClose={() => {
            setTagAdd(null);
            afterLinksChanged();
          }}
          photoId={image.id}
          spotKey={tagAdd.spotKey}
          initialAction={tagAdd.action}
          overlay={overlay}
          rev={overlayRev}
          links={links}
          projectId={project?.id || image.project_id || ""}
          projectName={project?.project_name || ""}
          roomName={roomName}
          photoName={image.file_name}
          onOverlaySaved={() => afterLinksChanged()}
        />
      )}

      <OnsitePhotoLinksPanel
        open={showCards}
        links={links}
        onOpen={(link) => {
          setShowCards(false);
          openHotspot({ link, index: link.index });
        }}
        onClose={() => setShowCards(false)}
      />

      <MissingItemCardViewerDialog
        cardId={openCardId}
        onClose={() => setOpenCardId(null)}
        // The viewer itself sits at z-120, so the card opens above it.
        contentClassName="z-[150]"
      />
    </div>,
    document.body
  );
}