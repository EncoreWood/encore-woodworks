import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The one status control used by both missing views. It shows the item's current
 * status and opens a labelled list of the statuses that item is allowed to move
 * to, with the current one ticked. Choosing one writes to the underlying record
 * through the caller's handler — nothing is written until a choice is made.
 *
 * Options come from the record's own vocabulary (missing flow for a Missing item,
 * its own stages for a Pickup item). A legacy record whose status cannot be read
 * confidently shows "Status not mapped" and no tick, so nobody is told it is in
 * a state it isn't.
 *
 * The trigger is a 44px tap target and the list scrolls inside the viewport, so
 * the menu stays usable (and fully on screen) on a tablet in either orientation.
 * It renders in a portal above the room workspace and above dialogs, so no
 * scroll container or modal edge can clip it.
 */
export default function MissingItemStatusSelect({ item, canEdit, busy, onSelect, className, contentClassName }) {
  const label = item.statusMapped ? item.statusLabel : "Status not mapped";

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

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={busy}
          className={cn(
            "inline-flex min-h-[44px] min-w-0 max-w-full touch-manipulation items-center rounded-full border border-slate-200 bg-white/60 px-1 transition-colors hover:bg-white disabled:opacity-50",
            className
          )}
          aria-label={`Change status — currently ${label}`}
          title="Change status"
        >
          {chip}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={6}
        collisionPadding={8}
        className={cn("w-60", contentClassName)}
      >
        <DropdownMenuLabel className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
          Change status
        </DropdownMenuLabel>
        {!item.statusMapped && (
          <div className="px-2 pb-1 text-[11px] leading-snug text-amber-700">
            This record&apos;s saved status is not one this list recognises. Picking one sets it explicitly.
          </div>
        )}
        {/* Its own scroll box: a long flow stays inside the viewport instead of
            running off the bottom of a tablet in landscape. */}
        <div className="max-h-[min(60dvh,20rem)] overflow-y-auto">
          {item.statusOptions.map((option) => {
            const current = item.statusMapped && option.value === item.statusKey;
            return (
              <DropdownMenuItem
                key={option.value}
                disabled={current || busy}
                onSelect={() => { if (!current) onSelect?.(option.value); }}
                className="min-h-[44px] items-center text-xs"
              >
                {current ? `✓ ${option.label} (current)` : option.label}
              </DropdownMenuItem>
            );
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}