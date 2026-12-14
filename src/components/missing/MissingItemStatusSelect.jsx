import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The one status control used by every missing / pickup view. It shows the item's
 * current status and, when tapped, opens a plain list of the statuses that item is
 * allowed to move to, with the current one ticked. Nothing is written until a
 * choice is made.
 *
 * The list is drawn as its own full-screen sheet in a portal rather than as a
 * popup menu: on a shop-floor iPad a popup menu opened by a touch press is
 * unreliable (it can open and close on the same tap, or land behind the panel it
 * came from), while a large, centred sheet with 48px rows always takes the tap.
 * It sits above the room workspace, the onsite viewer and their dialogs, so no
 * scroll container or modal edge can clip it.
 *
 * Options come from the record's own vocabulary (missing flow for a Missing item,
 * its own stages for a Pickup item). A legacy record whose status cannot be read
 * confidently shows "Status not mapped" and no tick, so nobody is told it is in
 * a state it isn't.
 */
export default function MissingItemStatusSelect({ item, canEdit, busy, onSelect, className, contentClassName }) {
  const [open, setOpen] = useState(false);
  const label = item.statusMapped ? item.statusLabel : "Status not mapped";

  // Escape closes the sheet only; the panel it was opened from stays put.
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open]);

  const chip = (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-transparent px-2 py-1 text-[11px] font-semibold",
        item.statusColor
      )}
    >
      <span className="text-[9px] font-bold uppercase tracking-wide opacity-70">Status</span>
      {label}
      {canEdit && <ChevronDown className="h-3.5 w-3.5 flex-shrink-0 opacity-70" />}
    </span>
  );

  if (!canEdit) {
    return <span className={cn("min-w-0", className)}>{chip}</span>;
  }

  const choose = (option) => {
    setOpen(false);
    if (option.value !== item.statusKey) onSelect?.(option.value);
  };

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex min-h-[44px] min-w-0 max-w-full touch-manipulation items-center rounded-full border border-slate-200 bg-white/60 px-1 transition-colors hover:bg-white disabled:opacity-50",
          className
        )}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Change status — currently ${label}`}
        title="Change status"
      >
        {chip}
      </button>

      {open &&
        createPortal(
          <div
            className={cn("fixed inset-0 z-[300] flex items-end justify-center bg-slate-900/40 p-3 sm:items-center", contentClassName)}
            role="dialog"
            aria-modal="true"
            aria-label="Change status"
            data-state="open"
            onPointerDown={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
          >
            <div className="w-full max-w-sm overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-slate-300">
              <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2">
                <p className="min-w-0 flex-1 truncate text-sm font-bold text-slate-900">Change status</p>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 active:bg-slate-200"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="px-3 pt-2">
                <p className="truncate text-[11px] font-semibold text-slate-700">{item.title}</p>
                {!item.statusMapped && (
                  <p className="mt-1 text-[11px] leading-snug text-amber-700">
                    This record&apos;s saved status is not one this list recognises. Picking one sets it explicitly.
                  </p>
                )}
              </div>

              <div className="max-h-[min(60dvh,22rem)] overflow-y-auto overscroll-contain p-2">
                {item.statusOptions.map((option) => {
                  const current = item.statusMapped && option.value === item.statusKey;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      disabled={busy}
                      onClick={() => choose(option)}
                      className={cn(
                        "flex min-h-[48px] w-full touch-manipulation items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold transition-colors",
                        current
                          ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                          : "text-slate-700 hover:bg-slate-100 active:bg-slate-200",
                        busy && "opacity-50"
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate">{option.label}</span>
                      {current && <Check className="h-4 w-4 flex-shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}