import { useState } from "react";
import { Link } from "react-router-dom";
import { Building2, Clock, FolderOpen, Hammer, MoreVertical, Pencil, RotateCcw, Trash2, Flag } from "lucide-react";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import CardMoveHistoryDialog from "@/components/production/CardMoveHistoryDialog";
import MissingCardViewDialog from "@/components/production/missingCard/MissingCardViewDialog";
import { createPageUrl } from "@/utils";

/**
 * A missing-items card on the production board, kept short: who is working on it,
 * its name, the job and room, its type, the card it came from, and one button.
 * Everything else — the parts still missing, the note, the photo it is tagged on,
 * Room Info, Report Missing, Missing Items and Move Stage — lives in View Card.
 */
export default function MissingProductionCard({
  item,
  itemsById,
  isDragging,
  getProjectColor,
  currentUser,
  onToggleWorking,
  onQuickReportMissing,
  onEdit,
  onDelete,
  onMoveStage,
  onOpenRoomInfo,
  onViewMissingCard,
  onReturnToFolder,
  onOpenRoomFolder,
  roomFolderLabel,
  dialogLayerClass = "",
}) {
  const [viewOpen, setViewOpen] = useState(false);
  const [showMoveHistory, setShowMoveHistory] = useState(false);

  const parent = item.parent_card_id ? itemsById?.get(item.parent_card_id) : null;
  const color = getProjectColor ? getProjectColor(item.project_id) : null;
  const cardStyle = color ? { borderLeft: `4px solid ${color}`, backgroundColor: color + "18" } : {};
  const typeLabel = item.type === "cabinet" ? "Cabinet" : item.type === "misc" ? "Misc" : item.type === "cut" ? "Cut" : item.type === "end_panel" ? "End Panel" : "Pick up";
  const typeTextClass =
    item.type === "cabinet" ? "text-blue-700"
    : item.type === "misc" ? "text-purple-700"
    : item.type === "cut" ? "text-orange-700"
    : item.type === "end_panel" ? "text-teal-700"
    : "text-emerald-700";
  const hasMenu = !!(onQuickReportMissing || onEdit || onDelete || onReturnToFolder || onOpenRoomFolder || item.id);

  return (
    <>
      <Card
        className={`relative overflow-hidden border-0 p-2 shadow-sm transition-shadow ${isDragging ? "shadow-lg" : ""}`}
        style={{ backgroundColor: "#ffffff", ...cardStyle }}
      >
        <div className="mb-1 flex items-start gap-1">
          {onToggleWorking && (
            item.is_being_worked ? (
              <button
                onClick={(e) => { e.stopPropagation(); onToggleWorking(item); }}
                className="flex h-6 flex-shrink-0 items-center gap-1 rounded-full border border-blue-700 bg-blue-600 px-1.5 text-[9px] font-bold text-white shadow-sm transition-colors hover:bg-blue-700"
                title="Stop working on this"
                aria-label={`Stop working on ${item.name}`}
                aria-pressed={true}
              >
                <Hammer className="h-3 w-3" />
                <span className="whitespace-nowrap">Being worked on</span>
              </button>
            ) : (
              <button
                onClick={(e) => { e.stopPropagation(); onToggleWorking(item); }}
                className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border border-blue-200 bg-blue-100 text-blue-600 transition-colors hover:bg-blue-200"
                title="Mark as currently working on — shows in the 'Currently Working On' section"
                aria-label={`Start working on ${item.name}`}
                aria-pressed={false}
              >
                <Hammer className="h-3.5 w-3.5" />
              </button>
            )
          )}
          <div className="min-w-0 flex-1">
            <button
              className="w-full break-words text-left text-[13px] font-semibold leading-tight text-slate-900 hover:text-amber-700 hover:underline"
              onClick={(e) => { e.stopPropagation(); setViewOpen(true); }}
              title={item.name}
            >
              {item.name}
            </button>
          </div>
          {hasMenu && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  onClick={(e) => e.stopPropagation()}
                  className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-800"
                  title="More actions"
                  aria-label="More actions"
                >
                  <MoreVertical className="h-3.5 w-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52" onClick={(e) => e.stopPropagation()}>
                {onQuickReportMissing && (
                  <DropdownMenuItem onClick={() => onQuickReportMissing(item)}>
                    <Flag className="h-3.5 w-3.5 text-orange-500" /> Report missing item
                  </DropdownMenuItem>
                )}
                {onReturnToFolder && (
                  <DropdownMenuItem onClick={() => onReturnToFolder(item)}>
                    <RotateCcw className="h-3.5 w-3.5" /> Return to Packet
                  </DropdownMenuItem>
                )}
                {onOpenRoomFolder && roomFolderLabel && (
                  <DropdownMenuItem onClick={() => onOpenRoomFolder()}>
                    <FolderOpen className="h-3.5 w-3.5" /> Open Room Folder
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => setShowMoveHistory(true)}>
                  <Clock className="h-3.5 w-3.5" /> Move History
                </DropdownMenuItem>
                {onEdit && (
                  <DropdownMenuItem onClick={() => onEdit(item)}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </DropdownMenuItem>
                )}
                {onDelete && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-red-600 focus:bg-red-50 focus:text-red-700"
                      onClick={() => { if (confirm(`Delete "${item.name}"?`)) onDelete(item.id); }}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {item.project_id ? (
          <Link
            to={`${createPageUrl("ProjectDetails")}?id=${item.project_id}`}
            onClick={(e) => e.stopPropagation()}
            className="mb-1 flex min-w-0 items-center gap-1 text-[10px] font-medium text-slate-500 transition-colors hover:text-slate-800 hover:underline"
            title={`View project${item.project_name ? ` — ${item.project_name}` : ""}`}
          >
            <Building2 className="h-3 w-3 flex-shrink-0 text-slate-400" />
            <span className="truncate">
              {item.project_name || "Project"}{item.room_name ? ` · ${item.room_name}` : ""}
            </span>
          </Link>
        ) : item.project_name ? (
          <p className="mb-1 truncate text-[10px] font-medium leading-tight text-slate-500">
            {item.project_name}{item.room_name ? ` · ${item.room_name}` : ""}
          </p>
        ) : null}

        <div className="mb-1 flex flex-wrap items-center gap-1 text-[10px] leading-tight">
          <span className={`font-semibold ${typeTextClass}`}>{typeLabel}</span>
          {item.is_urgent && <span className="font-bold text-red-600">· Urgent</span>}
        </div>

        {parent && (
          <button
            onClick={(e) => { e.stopPropagation(); onViewMissingCard?.(item.parent_card_id); }}
            className="mb-1 inline-flex items-center gap-1 rounded-full border border-blue-300 bg-blue-100 px-1.5 py-0 text-[9px] font-bold leading-tight text-blue-700 transition-colors hover:bg-blue-200"
            title="Open the parent card"
          >
            From {parent.name}
          </button>
        )}

        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setViewOpen(true); }}
          className="mt-0.5 inline-flex h-7 w-full items-center justify-center gap-1 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 active:bg-slate-100"
          title="View all of this card's details"
        >
          View Card
        </button>
      </Card>

      <MissingCardViewDialog
        open={viewOpen}
        onClose={() => setViewOpen(false)}
        item={item}
        currentUser={currentUser}
        onQuickReportMissing={onQuickReportMissing}
        onOpenRoomInfo={onOpenRoomInfo}
        onMoveStage={onMoveStage}
        contentClassName={dialogLayerClass}
      />

      <CardMoveHistoryDialog
        item={item}
        open={showMoveHistory}
        onClose={() => setShowMoveHistory(false)}
        contentClassName={dialogLayerClass}
      />
    </>
  );
}