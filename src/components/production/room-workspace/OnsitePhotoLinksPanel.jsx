import { createPortal } from "react-dom";
import { AlertTriangle, ChevronRight, X } from "lucide-react";
import { linkKindLabel, linkStatusLabel } from "./OnsitePhotoHotspots";

/**
 * Every card hotspot on this photo as a plain list, so two overlapping areas are
 * still both reachable. It reads the same resolved links the hotspots draw from —
 * nothing extra is fetched and nothing is written by opening it.
 */
export default function OnsitePhotoLinksPanel({ open, links = [], onOpen, onClose }) {
  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/80 p-3" onClick={onClose}>
      <div
        className="flex max-h-[80vh] w-full max-w-sm flex-col overflow-hidden rounded-xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-shrink-0 items-center gap-1 border-b border-slate-200 px-2 py-2">
          <p className="min-w-0 flex-1 truncate px-1 text-sm font-semibold text-slate-900">
            Cards on this photo ({links.length})
          </p>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <ul className="divide-y divide-slate-100">
            {links.map((link, position) => (
              <li key={`${link.kind}-${link.id}-${link.index}`}>
                <button
                  type="button"
                  onClick={() => onOpen?.(link)}
                  disabled={!link.exists}
                  className="flex min-h-[56px] w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50 disabled:opacity-60"
                >
                  <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-sky-100 text-[10px] font-bold text-sky-700">
                    {position + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-800">
                      {link.exists ? link.title || "Untitled" : "Card no longer available"}
                    </span>
                    <span className="block truncate text-[11px] text-slate-500">
                      {linkKindLabel(link.kind)}
                      {link.exists ? ` · ${linkStatusLabel(link.status)}` : ""}
                    </span>
                  </span>
                  {link.exists ? (
                    <ChevronRight className="w-4 h-4 flex-shrink-0 text-slate-400" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 flex-shrink-0 text-slate-300" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>,
    document.body
  );
}