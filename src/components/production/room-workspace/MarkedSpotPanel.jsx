import { Loader2, MoveHorizontal, PackagePlus, RotateCcw, Tag, Trash2, X } from "lucide-react";
import OnsitePhotoNotesTasksPanel from "./OnsitePhotoNotesTasksPanel";
import { linkKindLabel, linkStatusLabel } from "./OnsitePhotoHotspots";

/**
 * One tag's panel: the pin header with its controls, everything attached to that
 * one tag (pickup cards and linked production cards), the ways to attach more, and
 * the tag's own notes and tasks.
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
  // Every record attached to this one tag, resolved live by the server.
  links = [],
  currentUser,
  onOpenLink,
  onAdd,
  onRemoveLink,
  onChanged,
  notesClassName = "h-[320px] min-h-[240px] flex-shrink-0",
}) {
  if (!photoId) return null;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Tag"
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
          <Tag className="h-4 w-4 flex-shrink-0 text-amber-600" />
          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">Tag</p>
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

        <div className="flex-shrink-0 border-b border-slate-200 px-2 py-2">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">On this tag</p>
            <span className="text-[10px] font-semibold text-slate-400">{links.length}</span>
          </div>

          {links.length === 0 ? (
            <p className="mt-1 rounded-md border border-dashed border-slate-200 px-2 py-2 text-[11px] text-slate-500">
              Nothing attached yet. Add a pickup card or link a production card below.
            </p>
          ) : (
            <ul className="mt-1 divide-y divide-slate-100 overflow-hidden rounded-md border border-slate-200">
              {links.map((entry) => (
                <li key={`${entry.kind}-${entry.id}`} className="flex items-center gap-1 px-1.5 py-1">
                  <button
                    type="button"
                    onClick={() => entry.exists && onOpenLink?.(entry)}
                    disabled={!entry.exists}
                    className="min-w-0 flex-1 rounded px-1 py-0.5 text-left hover:bg-slate-50 disabled:opacity-60"
                    title={entry.exists ? "Open this record" : "This record is no longer available"}
                  >
                    <span className="block truncate text-xs font-semibold text-slate-900">
                      {entry.exists ? entry.title || "Untitled" : "No longer available"}
                    </span>
                    <span className="block truncate text-[10px] text-slate-500">
                      {linkKindLabel(entry.kind)}
                      {entry.exists ? ` · ${linkStatusLabel(entry.status)}` : ""}
                    </span>
                  </button>
                  {onRemoveLink && (
                    <button
                      type="button"
                      onClick={() => onRemoveLink(entry)}
                      className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                      title="Take this off the tag"
                      aria-label="Take this off the tag"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {onAdd && (
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onAdd("pickup")}
                className="flex min-h-[36px] items-center justify-center gap-1 rounded-md border border-slate-200 px-1.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-amber-300 hover:bg-amber-50"
              >
                <PackagePlus className="h-3.5 w-3.5 text-amber-600" /> Pickup card
              </button>
              <button
                type="button"
                onClick={() => onAdd("production")}
                className="flex min-h-[36px] items-center justify-center gap-1 rounded-md border border-slate-200 px-1.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-sky-300 hover:bg-sky-50"
              >
                <Tag className="h-3.5 w-3.5 text-sky-600" /> Production card
              </button>
            </div>
          )}
        </div>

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