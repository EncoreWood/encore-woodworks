import { useEffect, useRef, useState } from "react";
import { Eye, RotateCcw, Trash2 } from "lucide-react";

/**
 * A single small eye button in the corner of the 3D viewer. Tapping it opens the
 * compact list of objects hidden for this visit and objects deleted from the model
 * for good, with the action to bring each one back.
 */
export default function HiddenObjectsMenu({ hiddenObjects = [], deletedNames = [], onShow, onDelete, onRestore, top = 12, right = 12 }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const count = hiddenObjects.length + deletedNames.length;

  // Tap anywhere else to close the list
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [open]);

  // Nothing hidden or deleted — no button at all
  if (!count) return null;

  return (
    <div ref={wrapRef} className="flex flex-col items-end" style={{ position: "absolute", top, right, zIndex: 20 }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Hidden and deleted objects"
        className="relative flex h-9 w-9 touch-manipulation items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-md hover:bg-slate-50"
      >
        <Eye className="h-4 w-4" />
        <span className="absolute -right-1 -top-1 min-w-[16px] rounded-full bg-slate-700 px-1 text-[10px] font-bold leading-4 text-white">
          {count}
        </span>
      </button>

      {open && (
        <div className="mt-1.5 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
          {hiddenObjects.length > 0 && (
            <>
              <p className="mb-1 px-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">Hidden</p>
              {hiddenObjects.map((obj, i) => (
                <div key={`h-${i}`} className="flex items-center gap-1 rounded-md px-1 py-0.5 hover:bg-slate-50">
                  <span className="min-w-0 flex-1 truncate text-xs text-slate-700">{obj.name}</span>
                  <button
                    type="button"
                    onClick={() => onShow(i)}
                    title="Show it again"
                    className="flex h-7 w-7 touch-manipulation items-center justify-center rounded-md text-emerald-600 hover:bg-emerald-50"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(i)}
                    title="Remove from this model for good"
                    className="flex h-7 w-7 touch-manipulation items-center justify-center rounded-md text-red-500 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </>
          )}

          {deletedNames.length > 0 && (
            <div className={hiddenObjects.length > 0 ? "mt-1 border-t border-slate-100 pt-1" : ""}>
              <p className="mb-1 px-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">Deleted</p>
              {deletedNames.map((name) => (
                <div key={`d-${name}`} className="flex items-center gap-1 rounded-md px-1 py-0.5 hover:bg-slate-50">
                  <span className="min-w-0 flex-1 truncate text-xs text-slate-500">{name}</span>
                  <button
                    type="button"
                    onClick={() => onRestore(name)}
                    title="Restore it"
                    className="flex h-7 w-7 touch-manipulation items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}