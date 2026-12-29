import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { Building2 } from "lucide-react";
import { getPickupCardStyle } from "@/lib/pickupCardStyle";
import CutlistRow from "@/components/production/CutlistRow";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FileText, Pencil, Trash2, Link2, FolderOpen, RotateCcw, Box, PenLine, FileCode2, ChevronDown, Flag, Star, Hammer, Clock, MoreVertical, Scissors, ClipboardList } from "lucide-react";
import CutPartsBadge from "@/components/production/CutPartsBadge";
import RoomInfoIcon from "@/components/production/RoomInfoIcon";
import StageChip from "@/components/production/StageChip";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import CardMoveHistoryDialog from "@/components/production/CardMoveHistoryDialog";
import MissingItemBadge from "@/components/production/MissingItemBadge";
import CardMissingItemsDialog from "@/components/production/CardMissingItemsDialog";
import GlbViewer from "@/components/cad/GlbViewer";
import DxfViewer from "@/components/cad/DxfViewer";
import { base44 } from "@/api/base44Client";
import { createPageUrl } from "@/utils";
import SketchPad from "@/components/production/SketchPad";
import { useFilePreview } from "@/components/files/FilePreviewProvider";
import RoomFilesModal from "@/components/production/RoomFilesModal";
import { useOpenPdfTab } from "@/hooks/useOpenPdfTab";
import { cardPoints } from "@/lib/cardPoints";
import MissingProductionCard from "@/components/production/missingCard/MissingProductionCard";

const PRODUCTION_STAGES = [
  { id: "cut", label: "1. Cut" },
  { id: "face_frame", label: "2. Face Frame" },
  { id: "spray", label: "3. Spray" },
  { id: "build", label: "4. Build" },
  { id: "complete", label: "5. Complete" },
  { id: "on_hold", label: "On Hold" },
];

export default function ProductionCard({
  item,
  compact,               // tighter card used in the single-stage grid view
  onEdit,
  onDelete,
  onPickup,
  onAnnotate,
  getProjectColor,
  isDragging,
  currentUser,           // for admin-only PTS editing
  roomCadFiles,          // CAD files tagged to this card's room
  onMoveStage,           // called with (item, newStage) to move card to a different column
  // Job Info / Packets mode
  linkedProductionItem,
  onLinkClick,
  showLinkButton,
  onReturnToFolder,      // called to move production card back to Job Packets folder
  roomFolderLabel,       // label for the room folder link on a production card
  onOpenRoomFolder,      // called to open the matching room folder in Job Packets tab
  roomGlbUrl,            // GLB url from the matched room on the project
  roomGlbName,           // GLB file name
  onUpdate,              // called with updated item data after GLB upload/remove
  onReportStruggle,      // called with item to open the struggle report dialog
  onReportMissing,       // called with item to open the missing item report dialog
  onQuickReportMissing,  // called with item to open quick report dialog
  onToggleUrgent,        // called with item to toggle the urgent flag (floats card to top of column)
  onToggleWorking,       // called with item to toggle the "currently working on" flag
  itemsById,             // map of all production items (for parent-name lookups)
  missingChildrenByParent, // map of parent card id -> its missing-items cards
  cutChildrenByParent,   // map of parent card id -> its cut cards (open and merged)
  onSendToCut,           // called with item to open the Send to Cut dialog
  onViewMissingCard,     // called with a card id to open the card viewer dialog
  onOpenRoomInfo,        // called with item to open the combined room workspace for its room
  hideStageChip,         // the board column / station queue already names the card's stage
  dialogLayerClass,      // extra stacking class for this card's dialogs (e.g. above a full-screen viewer)
  openPdfInPlace,        // open a cutlist PDF in the in-place preview (used inside the 3D viewer)
}) {
  const [showGlb, setShowGlb] = useState(false);
  const [glbFocusKey, setGlbFocusKey] = useState(null); // cabinet this card sits on
  const { openFilePreview } = useFilePreview();
  const [showCardGlb, setShowCardGlb] = useState(false);
  const [showSketch, setShowSketch] = useState(false);
  // { title, subtitle, body } for the note reader dialog (card note or misc sub-item note)
  const [noteDialog, setNoteDialog] = useState(null);
  const [viewingCad, setViewingCad] = useState(null);
  const [showRoomFiles, setShowRoomFiles] = useState(false);
  const [showMoveHistory, setShowMoveHistory] = useState(false);
  const [showMissingItems, setShowMissingItems] = useState(false);
  const openPdfTab = useOpenPdfTab();

  // Wood + finish live on the card itself (read from its own PDF) — never inherited from room selections
  const cardSpec = [item.wood_type, item.finish].filter(Boolean).join(" · ");

  const cardGlbUrl = item.glb_url;
  const cardGlbName = item.glb_name || item.name;

  const color = getProjectColor ? getProjectColor(item.project_id) : null;
  const isPickup = item.type === "pickup" || !!item.pickup_item_id;
  // This card already has missing items recorded against it (its own missing-items
  // child card, is a missing card itself, or a legacy sent-back flag) — offer the
  // existing list to read and correct instead of another report.
  const hasMissingItems =
    (missingChildrenByParent?.[item.id]?.length || 0) > 0 ||
    (item.missing_details || []).length > 0 ||
    !!item.sent_back_for_missing ||
    item.stage === "missing";
  const cardStyle = isPickup
    ? getPickupCardStyle(item.priority)
    : color
      ? { borderLeft: `4px solid ${color}`, backgroundColor: color + "18" }
      : {};

  // Sent back for a missing item — override the card's look so it stands out from normal cards on the board
  const sentBackStyle = item.sent_back_for_missing
    ? { borderLeft: "4px solid #dc2626", backgroundColor: "#fef2f2" }
    : {};


  // Type keeps its existing colour coding, as quiet supporting text rather than a chip
  const typeTextClass =
    item.type === "cabinet" ? "text-blue-700"
    : item.type === "misc" ? "text-purple-700"
    : item.type === "cut" ? "text-orange-700"
    : item.type === "end_panel" ? "text-teal-700"
    : "text-emerald-700";

  // Actual points on the face. Unset points are omitted instead of reading "PTS —",
  // while a real zero (explicit or from the card's files) still shows.
  const rawPts = cardPoints(item);
  const showPts = rawPts > 0 || item.pts === 0 || (item.files || []).length > 0;

  const stageSelectId = useId();

  const typeLabel = item.type === "cabinet" ? "Cabinet" : item.type === "misc" ? "Misc" : item.type === "cut" ? "Cut" : item.type === "end_panel" ? "End Panel" : "Pick up";

  // Notes longer than a couple of lines are clamped on the card and open in a dialog
  const isLongNote = (item.notes || "").length > 80 || (item.notes || "").includes("\n");

  // A missing-items card stays a short summary on the board — every detail and
  // action moves into its own View Card popup.
  if (item.stage === "missing" || (item.missing_details || []).length > 0) {
    return (
      <MissingProductionCard
        item={item}
        itemsById={itemsById}
        isDragging={isDragging}
        getProjectColor={getProjectColor}
        currentUser={currentUser}
        onToggleWorking={onToggleWorking}
        onQuickReportMissing={onQuickReportMissing}
        onEdit={onEdit}
        onDelete={onDelete}
        onMoveStage={onMoveStage}
        onOpenRoomInfo={onOpenRoomInfo}
        onViewMissingCard={onViewMissingCard}
        onReturnToFolder={onReturnToFolder}
        onOpenRoomFolder={onOpenRoomFolder}
        roomFolderLabel={roomFolderLabel}
        dialogLayerClass={dialogLayerClass}
      />
    );
  }

  return (
    <>
      {showGlb && roomGlbUrl && (
        <GlbViewer
          file={{ url: roomGlbUrl, name: roomGlbName || "3D Model" }}
          projectId={item.project_id}
          projectName={item.project_name}
          roomName={item.room_name}
          focusCabinetKey={glbFocusKey}
          cardProps={{
            currentUser,
            getProjectColor,
            onMoveStage,
            onToggleUrgent,
            onToggleWorking,
            itemsById,
            missingChildrenByParent,
          }}
          onClose={() => { setShowGlb(false); setGlbFocusKey(null); }}
        />
      )}
      {showCardGlb && cardGlbUrl && (
        <GlbViewer file={{ url: cardGlbUrl, name: cardGlbName }} onClose={() => setShowCardGlb(false)} />
      )}
      {showSketch && (
        <SketchPad
          existingImageUrl={item.sketch_url}
          onClose={() => setShowSketch(false)}
          onSave={async (url) => {
            await base44.entities.ProductionItem.update(item.id, { sketch_url: url });
            if (onUpdate) onUpdate(item.id, { sketch_url: url });
            setShowSketch(false);
          }}
        />
      )}
      <Card
        className={`relative border-0 shadow-sm transition-shadow overflow-hidden p-2 ${isDragging ? "shadow-lg" : ""}`}
        style={{ backgroundColor: "#ffffff", ...cardStyle, ...sentBackStyle }}
      >
        {/* Title row — the card's own name leads. The hammer is the existing
            start/stop "currently working on" control, kept on the face beside it. */}
        <div className="flex items-start gap-1 mb-1">
          {onToggleWorking && (
            item.is_being_worked ? (
              <button
                onClick={(e) => { e.stopPropagation(); onToggleWorking(item); }}
                className="flex items-center gap-1 flex-shrink-0 h-6 px-1.5 rounded-full bg-blue-600 hover:bg-blue-700 border border-blue-700 text-white text-[9px] font-bold shadow-sm transition-colors"
                title="Stop working on this"
                aria-label={`Stop working on ${item.name}`}
                aria-pressed={true}
              >
                <Hammer className="w-3 h-3" />
                <span className="whitespace-nowrap">Being worked on</span>
              </button>
            ) : (
              <button
                onClick={(e) => { e.stopPropagation(); onToggleWorking(item); }}
                className="flex items-center justify-center w-6 h-6 rounded-full flex-shrink-0 bg-blue-100 hover:bg-blue-200 border border-blue-200 text-blue-600 transition-colors"
                title="Mark as currently working on — shows in the 'Currently Working On' section"
                aria-label={`Start working on ${item.name}`}
                aria-pressed={false}
              >
                <Hammer className="w-3.5 h-3.5" />
              </button>
            )
          )}
          <div className="flex-1 min-w-0">
            <button
              className="font-semibold text-slate-900 hover:text-amber-700 hover:underline text-left w-full text-[13px] leading-tight line-clamp-2 break-words"
              onClick={(e) => { e.stopPropagation(); if (onAnnotate && item.files?.length > 0) { const pdfIdx = item.files.findIndex(f => f.url?.match(/\.pdf$/i)); if (pdfIdx >= 0) onAnnotate(item, pdfIdx); } }}
              title={item.name}
            >
              {item.name}
            </button>
          </div>
          <div className="flex items-center gap-0.5 flex-shrink-0">
            {/* 3D model view in the title row */}
            {cardGlbUrl && (
              <Button variant="ghost" size="icon" className="h-6 w-6 text-violet-600 hover:text-violet-800"
                title="View card 3D model"
                aria-label="View card 3D model"
                onClick={(e) => { e.stopPropagation(); setShowCardGlb(true); }}>
                <Box className="w-3 h-3" />
              </Button>
            )}
            {/* Actions menu — gathers the rest of the card actions in one place */}
            {item.id && (onReturnToFolder || onOpenRoomFolder || onToggleUrgent || onQuickReportMissing || onEdit || onDelete || onSendToCut) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-center w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-600 hover:text-slate-800 flex-shrink-0 transition-colors"
                    title="More actions"
                    aria-label="More actions"
                  >
                    <MoreVertical className="w-3.5 h-3.5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52" onClick={(e) => e.stopPropagation()}>
                  {onSendToCut && !item.is_cut_child && !item.is_merged && (
                    <DropdownMenuItem onClick={() => onSendToCut(item)}>
                      <Scissors className="w-3.5 h-3.5 text-orange-600" /> Send to Cut
                    </DropdownMenuItem>
                  )}
                  {onReturnToFolder && (
                    <DropdownMenuItem onClick={() => onReturnToFolder(item)}>
                      <RotateCcw className="w-3.5 h-3.5" /> Return to Packet
                    </DropdownMenuItem>
                  )}
                  {onOpenRoomFolder && roomFolderLabel && (
                    <DropdownMenuItem onClick={() => onOpenRoomFolder()}>
                      <FolderOpen className="w-3.5 h-3.5" /> Open Room Folder
                    </DropdownMenuItem>
                  )}
                  {onToggleUrgent && (
                    <DropdownMenuItem onClick={() => onToggleUrgent(item)}>
                      <Star className="w-3.5 h-3.5" fill={item.is_urgent ? "currentColor" : "none"} />
                      {item.is_urgent ? "Remove urgent flag" : "Mark as urgent"}
                    </DropdownMenuItem>
                  )}
                  {onQuickReportMissing && (
                    <DropdownMenuItem onClick={() => onQuickReportMissing(item)}>
                      <Flag className="w-3.5 h-3.5" /> Report missing item
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => setShowMoveHistory(true)}>
                    <Clock className="w-3.5 h-3.5" /> Move History
                  </DropdownMenuItem>
                  {onEdit && (
                    <DropdownMenuItem onClick={() => onEdit(item)}>
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </DropdownMenuItem>
                  )}
                  {onDelete && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-red-600 focus:text-red-700 focus:bg-red-50"
                        onClick={() => { if (confirm(`Delete "${item.name}"?`)) onDelete(item.id); }}
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        {/* Job · room — the View Project shortcut, labelled on the face */}
        {item.project_id ? (
          <Link
            to={`${createPageUrl("ProjectDetails")}?id=${item.project_id}`}
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1 min-w-0 mb-1 text-[10px] font-medium text-slate-500 hover:text-slate-800 hover:underline transition-colors"
            title={`View project${item.project_name ? ` — ${item.project_name}` : ""}`}
            aria-label={`View project${item.project_name ? ` ${item.project_name}` : ""}`}
          >
            <Building2 className="w-3 h-3 flex-shrink-0 text-slate-400" />
            <span className="truncate">
              {item.project_name || "Project"}{item.room_name ? ` · ${item.room_name}` : ""}
            </span>
          </Link>
        ) : item.project_name ? (
          <p className="text-slate-500 font-medium truncate mb-1 text-[10px] leading-tight">
            {item.project_name}{item.room_name ? ` · ${item.room_name}` : ""}
          </p>
        ) : null}

        {/* Material / finish, then type and actual points as quiet supporting text */}
        {cardSpec && (
          <p className="font-normal text-slate-400 leading-tight text-[10px] truncate" title={cardSpec}>
            {cardSpec}
          </p>
        )}
        <div className="mb-1 flex flex-wrap items-center gap-1 text-[10px] leading-tight text-slate-400">
          {!hideStageChip && <StageChip item={item} />}
          <span className={`font-semibold ${typeTextClass}`}>{typeLabel}</span>
          {showPts && (
            <span title="Points — change them in the Edit card modal">· {rawPts} PTS</span>
          )}
        </div>

        {/* Sent back for a missing item (legacy cards reported before linked missing-items cards) */}
        {item.sent_back_for_missing && (
          <span
            className="inline-flex items-center gap-1 mb-1 px-1.5 py-0 rounded-full bg-red-100 border border-red-300 text-red-700 text-[9px] font-bold leading-tight"
            title="This card was sent back into production because of a missing-item report"
          >
            ↩ Sent back — missing item
          </span>
        )}

        {/* Missing-items card badges — a report splits a linked card off this parent */}
        {(missingChildrenByParent?.[item.id] || []).map(child => {
          const ready = child.stage === "complete";
          return ready ? (
            <button
              key={child.id}
              onClick={(e) => { e.stopPropagation(); onViewMissingCard?.(child.id); }}
              className="inline-flex items-center gap-1 mr-1 mb-1 px-1.5 py-0 rounded-full bg-green-100 border border-green-300 text-green-700 text-[9px] font-bold leading-tight hover:bg-green-200 transition-colors"
              title="Missing items are done — view the card"
            >
              ✓ Missing items ready → {child.name}
            </button>
          ) : (
            <button
              key={child.id}
              onClick={(e) => { e.stopPropagation(); onViewMissingCard?.(child.id); }}
              className="inline-flex items-center gap-1 mr-1 mb-1 px-1.5 py-0 rounded-full bg-orange-100 border border-orange-300 text-orange-700 text-[9px] font-bold leading-tight hover:bg-orange-200 transition-colors"
              title="Open this card's linked missing-items card"
            >
              Missing items → {child.name}
            </button>
          );
        })}

        {/* Cut cards split off this card — open while cutting, "complete" once merged */}
        <CutPartsBadge
          cutChildren={cutChildrenByParent?.[item.id]}
          onOpenCard={onViewMissingCard}
        />

        {/* This card IS a child card (missing items or cut) — link back to its parent */}
        {item.parent_card_id && itemsById?.get(item.parent_card_id) && (
          <button
            onClick={(e) => { e.stopPropagation(); onViewMissingCard?.(item.parent_card_id); }}
            className="inline-flex items-center gap-1 mb-1 px-1.5 py-0 rounded-full bg-blue-100 border border-blue-300 text-blue-700 text-[9px] font-bold leading-tight hover:bg-blue-200 transition-colors"
            title="Open the parent card"
          >
            From {itemsById.get(item.parent_card_id).name}
          </button>
        )}

        {/* What this cut card is cutting */}
        {item.cut_details && (
          <div className="mb-1 rounded-md bg-orange-50 border border-orange-200 px-1.5 py-1">
            <p className="text-[9px] font-bold uppercase tracking-wide text-orange-700 mb-0.5">Cut parts</p>
            <p className="text-[10px] text-slate-700 leading-tight">
              {item.cut_details.qty ? <span className="font-bold text-orange-700 mr-1">{item.cut_details.qty}×</span> : null}
              <span>{item.cut_details.description || "Cut parts"}</span>
            </p>
          </div>
        )}

        {/* Missing item details carried on a missing-items card face */}
        {(item.missing_details || []).length > 0 && (
          <div className="mb-1 rounded-md bg-orange-50 border border-orange-200 px-1.5 py-1">
            <p className="text-[9px] font-bold uppercase tracking-wide text-orange-700 mb-0.5">Missing items</p>
            <div className="space-y-0.5">
              {item.missing_details.map((d, i) => (
                <p key={i} className="text-[10px] text-slate-700 leading-tight">
                  {d.qty ? <span className="font-bold text-orange-700 mr-1">{d.qty}@</span> : null}
                  <span>{d.description || "Missing item"}</span>
                  {d.width && d.length ? <span className="text-slate-500"> — {d.width} x {d.length}</span> : null}
                  {d.material ? <span className="text-slate-500"> · {d.material}</span> : null}
                </p>
              ))}
            </div>
          </div>
        )}

        {/* Contextual chips and secondary actions (missing items, linked card, 3D, struggle) */}
        {(onOpenRoomFolder || onReturnToFolder || showLinkButton || roomGlbUrl || onReportStruggle || onQuickReportMissing || item.id) && (
          <div className="flex items-center gap-1 mb-1 flex-wrap">
            {/* Missing item badge */}
            {item.id && (
              <MissingItemBadge
                itemId={item.id}
                currentUser={currentUser}
              />
            )}

            {/* Linked card */}
            {showLinkButton && linkedProductionItem && onLinkClick && (
              <button
                onClick={(e) => { e.stopPropagation(); onLinkClick(linkedProductionItem); }}
                className="flex items-center justify-center w-6 h-6 rounded bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-500 hover:text-blue-700 flex-shrink-0 transition-colors"
                title="View linked production card"
              >
                <Link2 className="w-3 h-3" />
              </button>
            )}

            {/* Room 3D model */}
            {roomGlbUrl && (
              <button
                onClick={async (e) => {
                  e.stopPropagation();
                  setShowGlb(true);
                  // Land on this card's own cabinet when it is linked to one
                  const rows = await base44.entities.ModelCabinetLink
                    .filter({
                      project_id: item.project_id,
                      room_name: item.room_name,
                      production_item_id: item.id,
                    })
                    .catch(() => []);
                  setGlbFocusKey(rows?.[0]?.cabinet_key || null);
                }}
                className="flex items-center justify-center w-6 h-6 rounded bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-600 hover:text-indigo-800 flex-shrink-0 transition-colors"
                title="View room 3D model"
              >
                <Box className="w-3 h-3" />
              </button>
            )}

            {/* Report struggle */}
            {onReportStruggle && (
              <button
                onClick={(e) => { e.stopPropagation(); onReportStruggle(item); }}
                className="flex items-center justify-center w-6 h-6 rounded-full bg-red-100 hover:bg-red-200 border border-red-200 text-red-600 font-black text-xs flex-shrink-0 transition-colors"
                title="Report a struggle"
              >
                !
              </button>
            )}

          </div>
        )}

        {/* Misc sub-items list */}
        {item.type === "misc" && item.misc_items?.length > 0 && (
          <div className="mb-1 rounded-md bg-purple-50 border border-purple-100 px-1.5 py-1 space-y-0.5">
            {item.misc_items.map((mi, idx) => {
              const specs = [mi.qty ? `× ${mi.qty}` : "", mi.wood_type, mi.finish].filter(Boolean).join(" · ");
              const rowContent = (
                <>
                  <span className="font-semibold">{mi.name}</span>
                  {mi.qty ? <span className="font-medium"> × {mi.qty}</span> : ""}
                  {mi.wood_type ? <span> · {mi.wood_type}</span> : ""}
                  {mi.finish ? <span> · {mi.finish}</span> : ""}
                  {mi.notes ? <span className="text-purple-600 italic underline decoration-dotted"> · {mi.notes}</span> : ""}
                </>
              );
              return mi.notes ? (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setNoteDialog({ title: mi.name, subtitle: specs, body: mi.notes });
                  }}
                  className="w-full text-left text-[10px] text-purple-900 leading-tight truncate rounded px-0.5 hover:bg-purple-100 active:bg-purple-200 transition-colors"
                  title="Tap to read the full note"
                >
                  {rowContent}
                </button>
              ) : (
                <div key={idx} className="text-[10px] text-purple-900 leading-tight truncate">
                  {rowContent}
                </div>
              );
            })}
          </div>
        )}

        {/* Urgent badge — a completed card drops it */}
        {item.is_urgent && item.stage !== "complete" && (
          <span className="inline-block mb-1 px-1.5 py-0 rounded-full bg-red-200 text-red-800 border border-red-400 text-[10px] font-semibold leading-tight">
            🔴 Urgent
          </span>
        )}

        {/* Priority badge — only show on pickup cards */}
        {isPickup && item.priority && (
          <div className="mb-1">
            <span className={`text-[10px] font-semibold px-1.5 py-0 rounded-full ${
              item.priority === "high" ? "bg-red-200 text-red-800 border border-red-400" :
              item.priority === "medium" ? "bg-amber-100 text-amber-800 border border-amber-300" :
              "bg-blue-100 text-blue-700 border border-blue-300"
            }`}>
              {item.priority === "high" ? "🔴 High Priority" : item.priority === "medium" ? "🟡 Medium Priority" : "🔵 Low Priority"}
            </span>
          </div>
        )}

        {item.notes && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setNoteDialog({
                title: item.name,
                subtitle: [item.project_name, item.room_name].filter(Boolean).join(" · "),
                body: item.notes,
              });
            }}
            className="w-full text-left mb-1 -mx-0.5 px-0.5 py-0.5 rounded hover:bg-slate-50 active:bg-slate-100 transition-colors"
            title="Tap to read the full note"
          >
            <p className="text-slate-600 whitespace-pre-wrap text-[11px] leading-snug line-clamp-2">{item.notes}</p>
            {isLongNote && (
              <span className="inline-flex items-center gap-1 text-[9px] font-semibold text-amber-700 leading-none">
                <FileText className="w-2.5 h-2.5" /> Tap to read full note
              </span>
            )}
          </button>
        )}

        {/* Sketch thumbnail */}
        {item.sketch_url && (
          <div className="mb-1">
            <button onClick={(e) => { e.stopPropagation(); setShowSketch(true); }} className="w-full">
              <img src={item.sketch_url} alt="Sketch" className="w-full rounded border border-slate-200 max-h-24 object-contain bg-white hover:opacity-90 transition-opacity" />
            </button>
            <p className="text-[9px] text-slate-400 flex items-center gap-1 leading-none mt-0.5"><PenLine className="w-2.5 h-2.5" /> Sketch</p>
          </div>
        )}

        {/* CAD files for this room */}
        {roomCadFiles && roomCadFiles.length > 0 && (
          <div className="mb-1 flex flex-wrap gap-1">
            {roomCadFiles.map((f, i) => {
              const ext = (f.name || "").toLowerCase().split('.').pop();
              const isViewable = ["dxf", "glb", "gltf"].includes(ext);
              return (
                <button
                  key={i}
                  onClick={(e) => { e.stopPropagation(); if (isViewable) setViewingCad(f); else openFilePreview(f); }}
                  className="flex items-center gap-1 text-[10px] bg-cyan-50 border border-cyan-200 text-cyan-700 rounded px-1.5 py-0 hover:bg-cyan-100 transition-colors"
                  title={f.name}
                >
                  <FileCode2 className="w-2.5 h-2.5 flex-shrink-0" />
                  <span className="truncate max-w-[70px]">{f.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Cutlist (the existing attachment action) and the labelled Room Info
            button sit together and wrap together on narrow cards */}
        <CutlistRow
          item={item}
          onAnnotate={onAnnotate}
          onOpenPdf={openPdfInPlace ? (file) => openFilePreview(file) : (file) => openPdfTab(file, item)}
          dialogLayerClass={dialogLayerClass}
          trailing={(item.room_name || onOpenRoomInfo) ? (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onOpenRoomInfo ? onOpenRoomInfo(item) : setShowRoomFiles(true); }}
              className="flex-shrink-0 flex items-center justify-center gap-1 h-7 px-2 rounded-md border border-indigo-200 bg-indigo-50 text-indigo-700 text-[11px] font-bold hover:bg-indigo-100 active:bg-indigo-200 transition-colors"
              title="Room Info — open the room workspace (plans, 3D models, files)"
              aria-label={`Room Info for ${item.room_name || "this room"}`}
            >
              <RoomInfoIcon className="w-3.5 h-3.5" />
              <span>Room Info</span>
            </button>
          ) : null}
        />

        {/* Report Missing — the quieter quick action on the card face, sitting right
            under Cutlist and Room Info. Same dialog and handler as the More entry. */}
        {onQuickReportMissing && (
          <div className="mt-1.5 flex" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => onQuickReportMissing(item)}
              className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-slate-200 bg-white text-slate-600 text-[11px] font-semibold hover:bg-slate-50 hover:text-slate-800 active:bg-slate-100 transition-colors"
              title="Report a missing item for this card"
            >
              <Flag className="w-3.5 h-3.5 flex-shrink-0 text-orange-500" />
              <span>Report Missing</span>
            </button>
          </div>
        )}

        {/* Existing missing items for this card — opens the list so the shop can
            read and correct what is still outstanding. Never files a new report. */}
        {hasMissingItems && (
          <div className="mt-1.5 flex" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setShowMissingItems(true)}
              className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-slate-200 bg-white text-slate-600 text-[11px] font-semibold hover:bg-slate-50 hover:text-slate-800 active:bg-slate-100 transition-colors"
              title="View and edit the missing items already reported for this card"
            >
              <ClipboardList className="w-3.5 h-3.5 flex-shrink-0 text-slate-500" />
              <span>Missing Items</span>
            </button>
          </div>
        )}

        {/* Direct Move Stage control — labelled, with the existing stage options */}
        {item.stage && onMoveStage && (
          <div className="mt-1.5 flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
            <label htmlFor={stageSelectId} className="flex-shrink-0 text-[9px] font-bold uppercase tracking-wide text-slate-400">
              Move Stage
            </label>
            <Select value={item.stage} onValueChange={(v) => onMoveStage(item, v)}>
              <SelectTrigger
                id={stageSelectId}
                aria-label={`Move ${item.name} to another stage`}
                className="h-7 flex-1 min-w-0 px-2 text-[11px] font-medium text-slate-600 border-slate-200 bg-slate-50 focus:ring-0"
              >
                <ChevronDown className="w-3 h-3 mr-1 text-slate-400 flex-shrink-0" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRODUCTION_STAGES.map(s => (
                  <SelectItem key={s.id} value={s.id} className="text-xs">{s.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </Card>
      {showRoomFiles && (
        <RoomFilesModal
          projectId={item.project_id}
          projectName={item.project_name}
          roomName={item.room_name}
          onClose={() => setShowRoomFiles(false)}
        />
      )}
      <Dialog open={!!noteDialog} onOpenChange={(open) => { if (!open) setNoteDialog(null); }}>
        <DialogContent className={`max-w-lg max-h-[85vh] overflow-y-auto ${dialogLayerClass || ""}`} onClick={(e) => e.stopPropagation()}>
          <DialogHeader>
            <DialogTitle className="text-base">Note — {noteDialog?.title}</DialogTitle>
          </DialogHeader>
          {noteDialog?.subtitle && (
            <p className="text-xs text-slate-500 -mt-2">{noteDialog.subtitle}</p>
          )}
          <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{noteDialog?.body}</p>
        </DialogContent>
      </Dialog>
      <CardMoveHistoryDialog
        item={item}
        open={showMoveHistory}
        onClose={() => setShowMoveHistory(false)}
        contentClassName={dialogLayerClass || ""}
      />
      <CardMissingItemsDialog
        card={item}
        open={showMissingItems}
        onClose={() => setShowMissingItems(false)}
        currentUser={currentUser}
        contentClassName={dialogLayerClass || ""}
      />
      {viewingCad && (() => {
        const ext = (viewingCad.name || "").toLowerCase().split('.').pop();
        if (ext === "glb" || ext === "gltf") return <GlbViewer file={viewingCad} onClose={() => setViewingCad(null)} />;
        return <DxfViewer file={viewingCad} onClose={() => setViewingCad(null)} />;
      })()}
    </>
  );
}