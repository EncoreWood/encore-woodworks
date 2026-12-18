import { useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ArrowLeftRight, Factory, MoreVertical, Pencil } from "lucide-react";
import MissingItemCardBody from "@/components/missing/MissingItemCardBody";
import MissingItemCardStage from "@/components/missing/MissingItemCardStage";
import MissingItemStatusSelect from "@/components/missing/MissingItemStatusSelect";
import TaggedPhotoButton from "@/components/missing/TaggedPhotoButton";
import SendToProductionDialog from "./SendToProductionDialog";
import TakeOutOfProductionDialog from "./TakeOutOfProductionDialog";
import { CARD_STAGE_LABELS } from "@/lib/pickupMissingModel";
import { cardPoints } from "@/lib/cardPoints";
import { formatStagePoints } from "@/lib/stagePoints";
import { totalQty } from "@/components/production/missingItemSizes";
import CompactRow from "@/components/ui/CompactRow";
import ResponsiveDetail from "@/components/ui/ResponsiveDetail";
import useIsPhone from "@/hooks/useIsPhone";

const ACTIVE_STAGES = ["cut", "face_frame", "spray", "build"];
// Stages the linked card can be moved to straight from this card
const MOVE_STAGES = ["cut", "face_frame", "spray", "build", "complete"];

// The one obvious next action per missing status (~90% of updates are a single tap).
// "Received" has no status step of its own: its action is the real send below.
const PRIMARY_ACTION = {
  Open:            { label: "Mark Ordered",            status: "Ordered",   cls: "bg-yellow-500 hover:bg-yellow-600 text-white border-yellow-500" },
  Ordered:         { label: "Mark Received",           status: "Received",  cls: "bg-cyan-600 hover:bg-cyan-700 text-white border-cyan-600" },
  "In Production": { label: "Mark Ready for Install",  status: "Ready",     cls: "bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-600" },
  Ready:           { label: "Mark Completed",          status: "Completed", cls: "bg-green-600 hover:bg-green-700 text-white border-green-600" },
};

/**
 * One item, readable without opening anything: headline, the current status with
 * a labelled status menu, the single next action, labelled material / finish /
 * quantity, each recorded size on its own line, the linked card's stage, notes
 * and the item's own reported/ordered/completed line.
 *
 * On a phone the same item is one two-line row that opens a bottom sheet with
 * every detail and its next action pinned at thumb level; tablet and desktop keep
 * the fully expanded card.
 */
export default function MissingItemRow({ item, card, missingCard, canEdit, isAdmin, updating, onStatus, onSendToProduction, onBackToOpen, sending, onViewCard, onEdit, onMoveStage, showCabinet = true }) {
  const isPhone = useIsPhone();
  const [stageDialogOpen, setStageDialogOpen] = useState(false);
  const [takeOutOpen, setTakeOutOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);

  const isMissing = item._source === "missing";
  const linkedCard = missingCard || card || null;
  const cardStage = linkedCard?.stage || null;
  // A missing card waits in the held "missing" state until someone sends it to production
  const held = cardStage === "missing";
  const ptsLabel = !isMissing ? null : !missingCard ? "—" : held ? "—" : formatStagePoints(cardPoints(missingCard));

  const isDone = !!item.resolved;
  const busy = updating === item.id || sending === item.id;

  // Send is offered while the card is still held, or the item is Received — and only
  // when a linked card exists that the existing handler can actually move, and that
  // card is not already moving through the shop or finished.
  const cardInProduction = ACTIVE_STAGES.includes(cardStage);
  const cardComplete = cardStage === "complete";
  const wantsSend = isMissing && (held || item.statusKey === "Received");
  const showSend = wantsSend && !!item.linked_card_id && !cardInProduction && !cardComplete;
  const sendBlocked = wantsSend && !showSend
    ? (!item.linked_card_id
        ? "No linked production card, so this can't be sent. Use the status menu to change it."
        : cardComplete
          ? "The linked card is already complete. Use the status menu to change it."
          : `The linked card is already in ${CARD_STAGE_LABELS[cardStage] || "production"}.`)
    : null;

  const primary = isMissing && item.statusMapped ? PRIMARY_ACTION[item.statusKey] : null;
  // The server capability decides who may edit details and status. An admin who is
  // about to send the card to production still gets the send button instead of the
  // next-status shortcut, exactly as before.
  const canEditStatus = canEdit;
  const showPrimary = !!primary && !(isAdmin && showSend);

  // Every action for this item, written once and used by the expanded card and by
  // the phone sheet's pinned action bar.
  const statusActions = canEdit && !isDone ? (
    <div className="flex flex-wrap items-center gap-1.5">
      {/* The next status step is a status change, so staff get it too. */}
      {showPrimary && (
        <button
          disabled={updating === item.id}
          onClick={() => onStatus(item, primary.status)}
          className={`min-h-[32px] rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${primary.cls}`}
        >
          {primary.label}
        </button>
      )}

      <button
        type="button"
        disabled={!!busy}
        onClick={() => onEdit?.(item)}
        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50"
        title={
          isMissing
            ? "Edit what is missing — quantity, sizes, material, finish, notes"
            : "Edit this pickup item — what it is, its notes and priority"
        }
      >
        <Pencil className="h-3.5 w-3.5 flex-shrink-0" />
        Edit
      </button>

      {/* Card-moving powers stay with admins, exactly as before. */}
      {isAdmin && isMissing && (
        <>
          {showSend && (
            <>
              <button
                disabled={sending === item.id}
                onClick={() => setStageDialogOpen(true)}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-blue-600 bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                title="Choose the production stage this card starts in"
              >
                <Factory className="h-3.5 w-3.5 flex-shrink-0" />
                Send to Production
              </button>
              <SendToProductionDialog
                open={stageDialogOpen}
                items={[item.source_record]}
                showPoints={held}
                onConfirm={(stage, points) => { setStageDialogOpen(false); onSendToProduction(item, stage, points); }}
                onClose={() => setStageDialogOpen(false)}
              />
            </>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50"
                aria-label="More actions for this item"
              >
                <MoreVertical className="h-3.5 w-3.5" />
                More
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Production card
              </DropdownMenuLabel>
              {item.statusKey !== "Open" ? (
                <DropdownMenuItem onClick={() => setTakeOutOpen(true)} className="text-xs">
                  Open — take card out of production…
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem disabled className="text-xs">
                  Already Open
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {sendBlocked && (
            <p className="w-full text-[11px] font-medium leading-snug text-amber-700">{sendBlocked}</p>
          )}
        </>
      )}
    </div>
  ) : null;

  // Extras that sit beside the linked card's stage chip.
  const stageExtras = (
    <>
      {/* The picture this item was tagged on, when it came from one */}
      <TaggedPhotoButton item={item} />
      {item.linked_card_id && !isDone && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              disabled={sending === item.id}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50"
              aria-label="Move this card to another stage"
            >
              <ArrowLeftRight className="h-3 w-3 flex-shrink-0" />
              Move
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48">
            <DropdownMenuLabel className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
              Move card to stage
            </DropdownMenuLabel>
            {MOVE_STAGES.map((s) => {
              const current = s === cardStage;
              return (
                <DropdownMenuItem
                  key={s}
                  disabled={current}
                  onClick={() => onMoveStage?.(item, s)}
                  className="text-xs"
                >
                  {current ? `✓ ${CARD_STAGE_LABELS[s]} (current)` : CARD_STAGE_LABELS[s]}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {item.stale && (
        <span className="rounded-full border border-amber-200 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
          3+ days open
        </span>
      )}
      {ptsLabel !== null && <span className="text-[10px] font-medium text-slate-400">PTS {ptsLabel}</span>}
    </>
  );

  const takeOutDialog = isAdmin && isMissing ? (
    <TakeOutOfProductionDialog
      open={takeOutOpen}
      item={item.source_record}
      card={linkedCard}
      hasCard={!!item.linked_card_id}
      busy={updating === item.id}
      onConfirm={() => { setTakeOutOpen(false); onBackToOpen?.(item); }}
      onClose={() => setTakeOutOpen(false)}
    />
  ) : null;

  if (isPhone) {
    const qty = totalQty(item);
    const meta = [
      item.project_name || "No job",
      item.room_name,
      qty != null && qty !== "" ? `${qty} qty` : null,
    ].filter(Boolean).join(" · ");

    return (
      <>
        <CompactRow
          title={item.title}
          meta={meta}
          dotColor={item.statusDot}
          status={item.statusLabel}
          statusClassName={item.statusColor}
          onClick={() => setDetailOpen(true)}
          divider={false}
          className={isDone ? "opacity-60" : undefined}
        />

        <ResponsiveDetail
          open={detailOpen}
          onOpenChange={setDetailOpen}
          title={item.title}
          description={meta}
          actions={statusActions}
        >
          <MissingItemCardBody item={item} linkedCard={linkedCard} showCabinet={showCabinet} />

          <div className="mt-2.5">
            <MissingItemStatusSelect
              item={item}
              canEdit={canEditStatus}
              busy={busy}
              onSelect={(value) => onStatus(item, value)}
            />
          </div>

          <MissingItemCardStage item={item} linkedCard={linkedCard} onViewCard={onViewCard}>
            {stageExtras}
          </MissingItemCardStage>
        </ResponsiveDetail>

        {takeOutDialog}
      </>
    );
  }

  return (
    <article className={`px-3 py-3 sm:px-4 ${isDone ? "opacity-60" : ""}`}>
      <MissingItemCardBody item={item} linkedCard={linkedCard} showCabinet={showCabinet} />

      {/* Current status (a labelled menu for admins), the next action, and More */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <MissingItemStatusSelect
          item={item}
          canEdit={canEditStatus}
          busy={busy}
          onSelect={(value) => onStatus(item, value)}
        />

        {statusActions}
      </div>

      {/* The linked card's stage — deliberately separate from the item's own status */}
      <MissingItemCardStage item={item} linkedCard={linkedCard} onViewCard={onViewCard}>
        {stageExtras}
      </MissingItemCardStage>

      {takeOutDialog}
    </article>
  );
}