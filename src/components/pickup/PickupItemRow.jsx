import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowRight, Factory, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { cn } from "@/lib/utils";
import OnsitePhoto from "@/components/production/room-workspace/OnsitePhoto";
import { STAGE_COLORS, STAGE_LABELS } from "./pickupStages";

/**
 * One row of the room's combined Pickup / Missing list. Shared by the open group
 * and the resolved group so both keep exactly the same badges and actions.
 */
export default function PickupItemRow({ item, photos = [], onAdvance, onSendToProduction, onDelete, onOpenPhoto }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 p-3 rounded-lg border border-slate-200 bg-white",
        item.stage === "resolved" && "opacity-50"
      )}
    >
      <div className="flex-1 min-w-0">
        <p className={cn("text-sm font-medium text-slate-900 truncate", item.stage === "resolved" && "line-through")}>
          {item.title}
        </p>
        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
          <Badge variant="outline" className="text-xs capitalize">{item.type}</Badge>
          {item.reported_by && <span className="text-xs text-slate-400">by {item.reported_by}</span>}
          {item.production_item_id && (
            <Link to={createPageUrl("ShopProduction")}>
              <Badge variant="outline" className="text-xs text-blue-700 bg-blue-50 border-blue-200 gap-1 cursor-pointer hover:opacity-80">
                <Factory className="w-2.5 h-2.5" /> In Production
              </Badge>
            </Link>
          )}
        </div>
        {item.notes && <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{item.notes}</p>}
        {photos.length > 0 && (
          <div className="flex items-center gap-1 mt-1.5">
            {photos.slice(0, 3).map(photo => (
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
                  className="w-9 h-9 rounded-md object-cover border border-slate-200 bg-slate-100"
                />
              </button>
            ))}
            {photos.length > 3 && (
              <span className="text-[10px] text-slate-400">+{photos.length - 3}</span>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onAdvance(item)}
        title="Click to advance stage"
        className={cn(
          "text-xs font-semibold border rounded-full px-2 py-0.5 transition-all hover:opacity-80",
          STAGE_COLORS[item.stage] || STAGE_COLORS.open
        )}
      >
        {STAGE_LABELS[item.stage] || item.stage}
      </button>

      {!item.production_item_id && item.stage !== "resolved" && (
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
  );
}