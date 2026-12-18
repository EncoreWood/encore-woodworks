import { useState } from "react";
import { ChevronDown, Pencil, Trash2 } from "lucide-react";
import SendPickupToProductionButton from "./SendPickupToProductionButton";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import OnsitePhoto from "@/components/production/room-workspace/OnsitePhoto";
import MissingItemCardBody from "@/components/missing/MissingItemCardBody";
import MissingItemCardStage from "@/components/missing/MissingItemCardStage";
import MissingItemStatusSelect from "@/components/missing/MissingItemStatusSelect";
import { cardActions } from "@/lib/pickupItemActions";
import { totalQty } from "@/components/production/missingItemSizes";

// The app's own button scale is 44px (h-11); these controls are held to it
// explicitly so a shop-floor iPad gets a real tap target, and so nothing here
// depends on a hover state or on a wide viewport to be reachable.
const ACTION_BUTTON = "h-11 px-3 text-xs gap-1";
const ICON_BUTTON = "h-11 w-11";

/**
 * One entry of a room's Pickup / Missing list.
 *
 * The list itself stays short: each item is a single row with its title, where it
 * belongs, its quantity and its status, and tapping the row expands the full item
 * in place — specs, every size, note, onsite photos and its actions. Nothing is
 * hidden away permanently and nothing opens over the list: which controls appear
 * still comes from cardActions(), fed by the server's edit capability rather than
 * by device.
 */
export default function RoomPickupMissingCard({
  item,
  linkedCard,
  photos = [],
  canEdit,
  busy,
  onStatus,
  onSendToProduction,
  onTakeOutOfProduction,
  onDelete,
  onOpenPhoto,
  onViewCard,
  onEdit,
}) {
  const [open, setOpen] = useState(false);
  const actions = cardActions({
    source: item._source,
    resolved: item.resolved,
    linkedCardId: item.linked_card_id,
    canEdit,
  });

  const qty = totalQty(item);

  const meta = [
    item.room_name,
    item.cabinet_name ? `Cabinet ${item.cabinet_name}` : "",
    qty != null && qty !== "" ? `${qty} qty` : "",
  ].filter(Boolean).join(" · ");

  const photoStrip = photos.length > 0 ? (
    <div className="mt-1.5 flex items-center gap-1">
      {photos.slice(0, 4).map((photo) => (
        <button
          key={photo.id}
          type="button"
          onClick={() => onOpenPhoto(photo)}
          className="flex-shrink-0"
          title="Open onsite photo"
        >
          <OnsitePhoto
            photoId={photo.id}
            fileName={photo.file_name}
            alt={photo.caption || "Onsite photo"}
            className="w-10 h-10 rounded-md object-cover border border-slate-200 bg-slate-100"
          />
        </button>
      ))}
      {photos.length > 4 && <span className="text-[10px] text-slate-400">+{photos.length - 4}</span>}
    </div>
  ) : null;

  return (
    <article
      className={cn(
        "rounded-lg border bg-white",
        open ? "border-slate-300" : "border-slate-200",
        item.resolved && "opacity-60"
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-2.5 py-2 text-left active:bg-slate-50"
        title={open ? "Hide this item's details" : "Show this item's details"}
      >
        <span className={`h-2 w-2 flex-shrink-0 rounded-full ${item.statusDot}`} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold leading-tight text-slate-900">
            {item.title}
          </p>
          <p className="truncate text-[11px] leading-tight text-slate-500">
            {meta || item.project_name || "No job"}
          </p>
        </div>
        <span
          className={cn(
            "flex-shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-tight",
            item.statusColor
          )}
        >
          {item.statusLabel}
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 flex-shrink-0 text-slate-400 transition-transform",
            open && "rotate-180"
          )}
        />
      </button>

      {/* The item's own details, opened in the row itself so the list stays put */}
      {open && (
        <div className="border-t border-slate-100 px-2.5 pb-2.5 pt-2">
          <MissingItemCardBody item={item} linkedCard={linkedCard} photos={photoStrip} />

          <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-slate-100 pt-3">
            <MissingItemStatusSelect
              item={item}
              canEdit={actions.showStatusMenu}
              busy={busy}
              onSelect={(value) => onStatus(item, value)}
            />

            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              {actions.showProductionMenu && (
                <SendPickupToProductionButton
                  busy={busy}
                  hasCard={!!item.linked_card_id}
                  linkedStage={linkedCard?.stage || ""}
                  className={cn(ACTION_BUTTON, "text-green-700 border-green-200 hover:bg-green-50")}
                  onSend={(stage) => onSendToProduction(item, stage)}
                  onTakeOut={() => onTakeOutOfProduction?.(item)}
                />
              )}
              {actions.showEditDetails && (
                <Button
                  variant="outline"
                  className={cn(ACTION_BUTTON, "text-slate-700")}
                  onClick={() => onEdit?.(item)}
                  title="Edit this item's own details — never its card or status"
                >
                  <Pencil className="w-3.5 h-3.5" /> Edit
                </Button>
              )}
              {actions.showDelete && (
                <Button
                  size="icon"
                  variant="ghost"
                  className={cn(ICON_BUTTON, "text-red-500 hover:text-red-700")}
                  onClick={() => onDelete(item)}
                  title="Delete"
                  aria-label="Delete item"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              )}
            </div>
          </div>

          <MissingItemCardStage item={item} linkedCard={linkedCard} onViewCard={onViewCard} />
        </div>
      )}
    </article>
  );
}