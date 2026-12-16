import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, Loader2, MapPin, MoveHorizontal, RotateCcw, Trash2, X } from "lucide-react";
import OnsitePhotoNotesTasksPanel from "./OnsitePhotoNotesTasksPanel";
import SpotProductionCard from "@/components/production/spot/SpotProductionCard";
import useMarkedSpotPanel from "./useMarkedSpotPanel";
import { linkKindLabel, linkStatusLabel } from "./OnsitePhotoHotspots";

/**
 * One marked spot on an onsite photo.
 *
 * The panel is not a modal: it floats over part of the photo with no backdrop, so
 * the photo can still be read, scrolled and panned behind it. It can be dragged by
 * its header with a mouse, finger or pen, moved with the arrow keys from the header
 * handle, snapped to a side, or reset — always clamped inside the viewport, and its
 * body scrolls on its own. The photo's markup coordinates are never touched.
 *
 * A spot linked to a production card shows that live card here, using the Shop
 * Production card component and its own dialogs and shared action modules — not a
 * copy. Opening the spot writes nothing. A spot with no card, or one whose card is
 * gone, simply shows its notes and tasks.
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
  onDelete,
}) {
  const panelRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { position, dragging, onHeaderPointerDown, onHeaderKeyDown, snapTo } = useMarkedSpotPanel({
    open: !!spotKey && !!photoId,
    spotKey,
    panelRef,
  });

  // Escape closes this panel only. While one of the card's own dialogs is open on
  // top of it, Escape belongs to that dialog and the panel stays put.
  useEffect(() => {
    if (!spotKey) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      const nestedDialog = document.querySelector('[role="dialog"][data-state="open"]');
      // An open status menu closes on Escape too: it owns that press, and the
      // panel stays put.
      const openMenu = document.querySelector('[role="menu"][data-state="open"]');
      if (nestedDialog || openMenu) return;
      event.stopPropagation();
      onClose?.();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [spotKey, onClose]);

  if (!spotKey || !photoId) return null;

  // Deleting a tag removes the mark and the notes and tasks written on it. The
  // card it points at is never deleted.
  const removeSpot = async () => {
    if (busy || !onDelete) return;
    if (
      !window.confirm(
        "Delete this tag? Its notes and tasks go with it. The card it points at is not deleted."
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onDelete();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "The tag was not deleted.");
    } finally {
      setBusy(false);
    }
  };

  const isProductionLink = link?.kind === "production" && link?.exists;
  const side = position && position.x + 40 < window.innerWidth / 2 ? "left" : "right";

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[145]" data-spot-panel-root>
      <div
        ref={panelRef}
        role="dialog"
        aria-label="Marked spot"
        className={`pointer-events-auto absolute flex w-[calc(100vw-16px)] max-w-[400px] flex-col overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-slate-300 ${
          dragging ? "shadow-slate-900/30" : ""
        }`}
        style={{
          left: position ? position.x : 8,
          top: position ? position.y : 8,
          maxHeight: "min(78vh, 760px)",
          visibility: position ? "visible" : "hidden",
        }}
      >
        {/* Header — the drag handle. Title and close stay on screen and usable. */}
        <div
          className="flex flex-shrink-0 cursor-grab touch-none select-none items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-2 py-1.5 active:cursor-grabbing"
          onPointerDown={onHeaderPointerDown}
        >
          <div
            role="button"
            tabIndex={0}
            aria-label="Move the marked spot panel — arrow keys move it, Home resets it"
            onKeyDown={onHeaderKeyDown}
            className="flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-md px-1 outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            title="Drag to move · arrow keys move · Home resets"
          >
            <MapPin className="h-4 w-4 flex-shrink-0 text-amber-600" />
            <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">Marked spot</p>
          </div>

          <button
            type="button"
            onClick={() => snapTo(side === "left" ? "right" : "left")}
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200 hover:text-slate-800"
            title="Move the panel to the other side"
            aria-label="Move the panel to the other side"
          >
            <MoveHorizontal className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => snapTo()}
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200 hover:text-slate-800"
            title="Reset the panel position"
            aria-label="Reset the panel position"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          {onDelete && (
            <button
              type="button"
              onClick={removeSpot}
              disabled={busy}
              className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-red-100 hover:text-red-700 disabled:opacity-50"
              title="Delete this tag"
              aria-label="Delete this tag"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200 hover:text-slate-900"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <p className="flex-shrink-0 border-b border-red-200 bg-red-50 px-3 py-1.5 text-[11px] text-red-700">
            {error}
          </p>
        )}

        {/* Phones: snap the panel to a named edge instead of dragging it around. */}
        <div className="flex flex-shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-2 py-1 sm:hidden">
          <button type="button" onClick={() => snapTo("top")} className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600">Top</button>
          <button type="button" onClick={() => snapTo("bottom")} className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600">Bottom</button>
          <button type="button" onClick={() => snapTo("left")} className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600">Left</button>
          <button type="button" onClick={() => snapTo("right")} className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600">Right</button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {isProductionLink && (
            <div className="border-b border-slate-200 p-2">
              <SpotProductionCard key={link.id} cardId={link.id} exists currentUser={currentUser} />
            </div>
          )}

          {link && !isProductionLink && (
            <div className="border-b border-slate-200 px-3 py-2">
              {link.exists ? (
                <button
                  type="button"
                  onClick={() => onOpenLink?.(link)}
                  className="flex w-full items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-2 text-left hover:bg-sky-100"
                >
                  <ExternalLink className="h-3.5 w-3.5 flex-shrink-0 text-sky-600" />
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

          <div className="h-[320px] min-h-[240px]">
            <OnsitePhotoNotesTasksPanel
              image={{ id: photoId, file_name: photoName }}
              spotKey={spotKey}
              currentUser={currentUser}
              onChanged={onChanged}
            />
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}