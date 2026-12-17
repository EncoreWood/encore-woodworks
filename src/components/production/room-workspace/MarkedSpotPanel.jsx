import { Loader2, MapPin, MoveHorizontal, RotateCcw, Trash2, X, ExternalLink } from "lucide-react";
import OnsitePhotoNotesTasksPanel from "./OnsitePhotoNotesTasksPanel";
import SpotProductionCard from "@/components/production/spot/SpotProductionCard";
import { linkKindLabel, linkStatusLabel } from "./OnsitePhotoHotspots";

/**
 * One marked spot's panel: the pin header with its spot controls, then the spot's
 * own notes and tasks (and the card it points at, when it has one).
 *
 * This is the single copy of that panel. The room view puts it in a floating,
 * draggable shell; a task opens it docked beside the photo or as a bottom sheet.
 * The shell owns placement and passes the controls it wants in the header; this
 * component only renders what it is given.
 */
export default function MarkedSpotPanel({
  panelRef,
  className = "",
  style,
  busy = false,
  error = "",
  dragging = false,
  onHeaderPointerDown,
  onHeaderKeyDown,
  onMoveSide,
  onReset,
  onDelete,
  onClose,
  snapControls = null,
  toolbar = null,
  photoId,
  photoName,
  spotKey = "",
  link = null,
  currentUser,
  onOpenLink,
  onChanged,
  notesClassName = "h-[320px] min-h-[240px] flex-shrink-0",
}) {
  if (!photoId) return null;

  const isProductionLink = link?.kind === "production" && link?.exists;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Marked spot"
      className={`flex flex-col overflow-hidden rounded-xl bg-white ring-1 ring-slate-300 ${
        dragging ? "shadow-2xl shadow-slate-900/30" : "shadow-2xl"
      } ${className}`}
      style={style}
    >
      {/* Header — the drag handle in the floating shell, a plain title elsewhere. */}
      <div
        className={`flex flex-shrink-0 items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-2 py-1.5 ${
          onHeaderPointerDown ? "cursor-grab touch-none select-none active:cursor-grabbing" : ""
        }`}
        onPointerDown={onHeaderPointerDown}
      >
        <div
          role={onHeaderKeyDown ? "button" : undefined}
          tabIndex={onHeaderKeyDown ? 0 : undefined}
          aria-label={
            onHeaderKeyDown ? "Move the marked spot panel — arrow keys move it, Home resets it" : undefined
          }
          onKeyDown={onHeaderKeyDown}
          className={`flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-md px-1 ${
            onHeaderKeyDown ? "outline-none focus-visible:ring-2 focus-visible:ring-amber-500" : ""
          }`}
          title={onHeaderKeyDown ? "Drag to move · arrow keys move · Home resets" : undefined}
        >
          <MapPin className="h-4 w-4 flex-shrink-0 text-amber-600" />
          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">Marked spot</p>
        </div>

        {onMoveSide && (
          <button
            type="button"
            onClick={onMoveSide}
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200 hover:text-slate-800"
            title="Move the panel to the other side"
            aria-label="Move the panel to the other side"
          >
            <MoveHorizontal className="h-4 w-4" />
          </button>
        )}
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200 hover:text-slate-800"
            title="Reset the panel position"
            aria-label="Reset the panel position"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        )}
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            disabled={busy}
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-red-100 hover:text-red-700 disabled:opacity-50"
            title="Delete this tag"
            aria-label="Delete this tag"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          </button>
        )}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200 hover:text-slate-900"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {error && (
        <p className="flex-shrink-0 border-b border-red-200 bg-red-50 px-3 py-1.5 text-[11px] text-red-700">
          {error}
        </p>
      )}

      {snapControls}

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
        {toolbar}

        {isProductionLink && (
          <div className="flex-shrink-0 border-b border-slate-200 p-2">
            <SpotProductionCard key={link.id} cardId={link.id} exists currentUser={currentUser} />
          </div>
        )}

        {link && !isProductionLink && (
          <div className="flex-shrink-0 border-b border-slate-200 px-3 py-2">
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

        <div className={notesClassName}>
          <OnsitePhotoNotesTasksPanel
            image={{ id: photoId, file_name: photoName }}
            spotKey={spotKey}
            currentUser={currentUser}
            onChanged={onChanged}
          />
        </div>
      </div>
    </div>
  );
}