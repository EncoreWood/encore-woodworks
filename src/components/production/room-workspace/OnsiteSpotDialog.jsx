import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import MarkedSpotPanel from "./MarkedSpotPanel";
import useMarkedSpotPanel from "./useMarkedSpotPanel";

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
 *
 * This file is only the floating shell; the panel itself is MarkedSpotPanel, which
 * the task pages reuse docked.
 */
export default function OnsiteSpotDialog({
  spotKey,
  links = [],
  photoId,
  photoName,
  currentUser,
  onOpenLink,
  onAdd,
  onRemoveLink,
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

  const side = position && position.x + 40 < window.innerWidth / 2 ? "left" : "right";

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[145]" data-spot-panel-root>
      <MarkedSpotPanel
        panelRef={panelRef}
        className="pointer-events-auto absolute w-[calc(100vw-16px)] max-w-[400px]"
        style={{
          left: position ? position.x : 8,
          top: position ? position.y : 8,
          maxHeight: "min(78vh, 760px)",
          visibility: position ? "visible" : "hidden",
        }}
        dragging={dragging}
        busy={busy}
        error={error}
        onHeaderPointerDown={onHeaderPointerDown}
        onHeaderKeyDown={onHeaderKeyDown}
        onMoveSide={() => snapTo(side === "left" ? "right" : "left")}
        onReset={() => snapTo()}
        onDelete={onDelete ? removeSpot : undefined}
        onClose={onClose}
        // Phones: snap the panel to a named edge instead of dragging it around.
        snapControls={
          <div className="flex flex-shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-2 py-1 sm:hidden">
            <button type="button" onClick={() => snapTo("top")} className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600">Top</button>
            <button type="button" onClick={() => snapTo("bottom")} className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600">Bottom</button>
            <button type="button" onClick={() => snapTo("left")} className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600">Left</button>
            <button type="button" onClick={() => snapTo("right")} className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600">Right</button>
          </div>
        }
        photoId={photoId}
        photoName={photoName}
        spotKey={spotKey}
        links={links}
        currentUser={currentUser}
        onOpenLink={onOpenLink}
        onAdd={onAdd}
        onRemoveLink={onRemoveLink}
        onChanged={onChanged}
      />
    </div>,
    document.body
  );
}