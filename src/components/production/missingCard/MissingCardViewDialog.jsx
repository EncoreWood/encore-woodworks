import { useState } from "react";
import { Link } from "react-router-dom";
import { Building2, ChevronDown, ClipboardList, Flag } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import RoomInfoIcon from "@/components/production/RoomInfoIcon";
import CardMissingItemsDialog from "@/components/production/CardMissingItemsDialog";
import TaggedPhotoInline from "@/components/missing/TaggedPhotoInline";
import { createPageUrl } from "@/utils";

const STAGES = [
  { id: "cut", label: "1. Cut" },
  { id: "face_frame", label: "2. Face Frame" },
  { id: "spray", label: "3. Spray" },
  { id: "build", label: "4. Build" },
  { id: "complete", label: "5. Complete" },
  { id: "on_hold", label: "On Hold" },
];

/**
 * Everything about a missing-items card in one place: the parts still missing,
 * its note, the photo it was tagged on, and the actions that used to sit on the
 * card face. The face itself stays a short summary.
 */
export default function MissingCardViewDialog({
  open,
  onClose,
  item,
  currentUser,
  onQuickReportMissing,
  onOpenRoomInfo,
  onMoveStage,
  contentClassName = "",
}) {
  const [showMissingItems, setShowMissingItems] = useState(false);
  const details = item.missing_details || [];
  const typeLabel = item.type === "cabinet" ? "Cabinet" : item.type === "misc" ? "Misc" : item.type === "cut" ? "Cut" : item.type === "end_panel" ? "End Panel" : "Pick up";

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
        <DialogContent className={`max-w-xl max-h-[88vh] overflow-y-auto ${contentClassName}`} onClick={(e) => e.stopPropagation()}>
          <DialogHeader>
            <DialogTitle className="text-base">{item.name}</DialogTitle>
          </DialogHeader>

          {item.project_id ? (
            <Link
              to={`${createPageUrl("ProjectDetails")}?id=${item.project_id}`}
              className="-mt-2 flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline"
            >
              <Building2 className="h-3.5 w-3.5 flex-shrink-0 text-slate-400" />
              <span className="truncate">
                {item.project_name || "Project"}{item.room_name ? ` · ${item.room_name}` : ""}
              </span>
            </Link>
          ) : (
            <p className="-mt-2 text-xs text-slate-500">
              {item.project_name}{item.room_name ? ` · ${item.room_name}` : ""}
            </p>
          )}

          <p className="-mt-2 text-xs font-semibold text-blue-700">{typeLabel}</p>

          <TaggedPhotoInline item={item} />

          {details.length > 0 && (
            <div className="rounded-md border border-orange-200 bg-orange-50 px-3 py-2">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-orange-700">Missing items</p>
              <div className="space-y-1">
                {details.map((d, i) => (
                  <p key={i} className="text-sm leading-snug text-slate-700">
                    {d.qty ? <span className="mr-1 font-bold text-orange-700">{d.qty}@</span> : null}
                    <span>{d.description || "Missing item"}</span>
                    {d.width && d.length ? <span className="text-slate-500"> — {d.width} x {d.length}</span> : null}
                    {d.material ? <span className="text-slate-500"> · {d.material}</span> : null}
                    {d.finish ? <span className="text-slate-500"> · {d.finish}</span> : null}
                  </p>
                ))}
              </div>
            </div>
          )}

          {item.notes && (
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">Note</p>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{item.notes}</p>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {(item.room_name || onOpenRoomInfo) && (
              <button
                type="button"
                onClick={() => onOpenRoomInfo ? onOpenRoomInfo(item) : null}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100"
                title="Room Info — open the room workspace"
              >
                <RoomInfoIcon className="h-3.5 w-3.5" />
                <span>Room Info</span>
              </button>
            )}
            {onQuickReportMissing && (
              <button
                type="button"
                onClick={() => onQuickReportMissing(item)}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                title="Report a missing item for this card"
              >
                <Flag className="h-3.5 w-3.5 flex-shrink-0 text-orange-500" />
                <span>Report Missing</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowMissingItems(true)}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
              title="View and edit the missing items already reported for this card"
            >
              <ClipboardList className="h-3.5 w-3.5 flex-shrink-0 text-slate-500" />
              <span>Missing Items</span>
            </button>
          </div>

          {item.stage && onMoveStage && (
            <div className="flex items-center gap-2">
              <span className="flex-shrink-0 text-[9px] font-bold uppercase tracking-wide text-slate-400">Move Stage</span>
              <Select value={item.stage} onValueChange={(value) => onMoveStage(item, value)}>
                <SelectTrigger
                  aria-label={`Move ${item.name} to another stage`}
                  className="h-8 flex-1 border-slate-200 bg-slate-50 text-xs font-medium text-slate-600 focus:ring-0"
                >
                  <ChevronDown className="mr-1 h-3 w-3 flex-shrink-0 text-slate-400" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STAGES.map((stage) => (
                    <SelectItem key={stage.id} value={stage.id} className="text-xs">{stage.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <CardMissingItemsDialog
        card={item}
        open={showMissingItems}
        onClose={() => setShowMissingItems(false)}
        currentUser={currentUser}
        contentClassName={contentClassName}
      />
    </>
  );
}