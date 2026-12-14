import { ArrowRight, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import OnsitePhoto from "@/components/production/room-workspace/OnsitePhoto";
import MissingItemCardBody from "@/components/missing/MissingItemCardBody";
import MissingItemCardStage from "@/components/missing/MissingItemCardStage";
import MissingItemStatusSelect from "@/components/missing/MissingItemStatusSelect";

/**
 * One entry of a room's Pickup / Missing list. It renders the same card body,
 * status control and card-stage chip as Shop Production → Missing, so an item
 * reads identically in both places; only the room's own extras (its onsite
 * photos, sending a pickup item to production, deleting) are added here.
 */
export default function RoomPickupMissingCard({
  item,
  linkedCard,
  photos = [],
  canEditStatus,
  busy,
  onStatus,
  onSendToProduction,
  onDelete,
  onOpenPhoto,
  onViewCard,
  onEdit,
}) {
  const isPickup = item._source === "pickup";
  const showSend = isPickup && !item.linked_card_id && !item.resolved;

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
        "rounded-lg border border-slate-200 bg-white px-3 py-3",
        item.resolved && "opacity-60"
      )}
    >
      <MissingItemCardBody item={item} linkedCard={linkedCard} photos={photoStrip} />

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <MissingItemStatusSelect
          item={item}
          canEdit={canEditStatus}
          busy={busy}
          onSelect={(value) => onStatus(item, value)}
        />

        <div className="flex flex-wrap items-center gap-1.5">
          {showSend && (
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs text-green-700 border-green-200 hover:bg-green-50 gap-1"
              onClick={() => onSendToProduction(item)}
              title="Send to shop production queue so it can be built/cut"
            >
              <ArrowRight className="w-3 h-3" /> Send to Production
            </Button>
          )}
          {canEditStatus && !isPickup && !item.resolved && (
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1 text-xs text-slate-700"
              onClick={() => onEdit?.(item.source_record)}
              title="Edit what is missing — quantity, sizes, material, finish, notes"
            >
              <Pencil className="w-3 h-3" /> Edit
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-red-500 hover:text-red-700"
            onClick={() => onDelete(item)}
            title="Delete"
          >
            <Trash2 className="w-3 h-3" />
          </Button>
        </div>
      </div>

      <MissingItemCardStage item={item} linkedCard={linkedCard} onViewCard={onViewCard} />
    </article>
  );
}