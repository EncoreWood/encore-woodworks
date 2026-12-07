import { useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ArrowLeftRight, Clock, ExternalLink, Factory, MoreVertical, Pencil } from "lucide-react";
import { format } from "date-fns";
import { STATUS_CONFIG, STATUS_FLOW, DONE_STATUSES } from "./missingItemStatusConfig";
import { totalQty } from "./missingItemSizes";
import { resolveItemSpec, sizeRows } from "./missingItemSpec";
import SendToProductionDialog from "./SendToProductionDialog";
import TakeOutOfProductionDialog from "./TakeOutOfProductionDialog";
import { cardPoints } from "@/lib/cardPoints";
import { formatStagePoints } from "@/lib/stagePoints";

const STAGE_LABELS = { cut: "Cut", face_frame: "Face Frame", spray: "Spray", build: "Build", complete: "Complete", on_hold: "On Hold" };
const ACTIVE_STAGES = ["cut", "face_frame", "spray", "build"];
// Stages the linked card can be moved to straight from this card
const MOVE_STAGES = ["cut", "face_frame", "spray", "build", "complete"];

// The one obvious next action per status (~90% of updates are a single tap).
// "Received" has no status step of its own: its action is the real send below.
const PRIMARY_ACTION = {
  Open:            { label: "Mark Ordered",            status: "Ordered",   cls: "bg-yellow-500 hover:bg-yellow-600 text-white border-yellow-500" },
  Ordered:         { label: "Mark Received",           status: "Received",  cls: "bg-cyan-600 hover:bg-cyan-700 text-white border-cyan-600" },
  "In Production": { label: "Mark Ready for Install",  status: "Ready",     cls: "bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-600" },
  Ready:           { label: "Mark Completed",          status: "Completed", cls: "bg-green-600 hover:bg-green-700 text-white border-green-600" },
};

/**
 * One missing item, readable without opening anything: headline, the status sequence
 * with its current step, the single next action right beside it, labelled material /
 * finish / quantity, each recorded size on its own line, the linked card's stage,
 * notes (including any "2 of 5 received …" receipt note) and the item's own status.
 */
export default function MissingItemRow({ item, card, missingCard, isAdmin, updating, onStatus, onSendToProduction, onBackToOpen, sending, onViewCard, onEdit, onMoveStage, showCabinet = true }) {
  const [stageDialogOpen, setStageDialogOpen] = useState(false);
  const [takeOutOpen, setTakeOutOpen] = useState(false);
  const confirmed = JSON.parse(item.confirmed_by || "[]");

  // Exact records, resolved by ID in the parent — never matched on a title
  const linkedCardId = item.missing_card_id || item.production_item_id;
  const linkedCard = missingCard || card || null;
  const spec = resolveItemSpec(item, linkedCard);
  const sizes = sizeRows(item);
  const qty = totalQty(item);

  const cfg = STATUS_CONFIG[item.status] || STATUS_CONFIG.Open;
  const isDone = DONE_STATUSES.includes(item.status);

  // Stale flag: sitting in "Open" (not yet ordered) for more than 3 days
  const ageMs = item.reported_at ? Date.now() - new Date(item.reported_at).getTime() : 0;
  const isStale = item.status === "Open" && ageMs > 3 * 24 * 60 * 60 * 1000;

  const primary = PRIMARY_ACTION[item.status];
  const cardStage = linkedCard?.stage || null;
  // A missing card waits in the held "missing" state until someone sends it to production
  const held = cardStage === "missing";
  const ptsLabel = !missingCard ? "—" : held ? "—" : formatStagePoints(cardPoints(missingCard));

  // Send is offered while the card is still held, or the item is Received — and only
  // when a linked card exists that the existing handler can actually move, and that
  // card is not already moving through the shop or finished. Nothing is bypassed:
  // the button opens the same stage dialog and the same handler as before.
  const cardInProduction = ACTIVE_STAGES.includes(cardStage);
  const cardComplete = cardStage === "complete";
  const wantsSend = held || item.status === "Received";
  const showSend = wantsSend && !!linkedCardId && !cardInProduction && !cardComplete;
  const sendBlocked = wantsSend && !showSend
    ? (!linkedCardId
        ? "No linked production card, so this can't be sent. Use More to change the status."
        : cardComplete
          ? "The linked card is already complete. Use More to change the status."
          : `The linked card is already in ${STAGE_LABELS[cardStage] || "production"}.`)
    : null;

  const stageText = !linkedCardId
    ? "No card linked"
    : cardStage === "missing" ? "Held — missing"
    : cardStage === "on_hold" ? "On Hold"
    : cardStage === "complete" ? "Complete"
    : cardStage ? (STAGE_LABELS[cardStage] || cardStage.replace(/_/g, " "))
    : "In job packet";
  const stageCls = cardStage === "complete"
    ? "bg-green-50 text-green-700 border-green-200"
    : cardStage === "on_hold"
      ? "bg-slate-100 text-slate-600 border-slate-200"
      : cardStage === "missing"
        ? "bg-orange-50 text-orange-700 border-orange-200"
        : cardStage
          ? "bg-blue-50 text-blue-700 border-blue-200"
          : "bg-slate-50 text-slate-500 border-slate-200";

  const specs = [
    { label: "Material", entry: spec.material, empty: "Not specified" },
    { label: "Finish", entry: spec.finish, empty: "Not specified" },
    { label: "Quantity", entry: qty != null && qty !== "" ? { value: String(qty) } : null, empty: "Not recorded" },
  ];

  const cardName = linkedCard?.name || item.production_item_name || "card";

  return (
    <article className={`px-3 py-3 sm:px-4 ${isDone ? "opacity-60" : ""}`}>
      {/* Headline */}
      <div className="flex items-start gap-2">
        <span className={`mt-1.5 h-2.5 w-2.5 flex-shrink-0 rounded-full ${cfg.dot}`} />
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-semibold leading-snug text-slate-900 break-words">
            {item.item_description || "Missing item"}
          </h4>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-500 break-words">
            {item.project_name || "No job"}
            {item.room_name ? ` · ${item.room_name}` : ""}
            {showCabinet && item.cabinet_name ? ` · Cabinet ${item.cabinet_name}` : ""}
          </p>
        </div>
      </div>

      {/* Current status, with the one next action and More beside it (they wrap
          under the status on a phone). The full sequence is shown once per list. */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${cfg.color}`}>
          <span className="text-[9px] font-bold uppercase tracking-wide opacity-70">Status</span>
          {cfg.label}
        </span>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-1.5">
            {!isDone && (<>
            {showSend ? (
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
                  items={[item]}
                  showPoints={held}
                  onConfirm={(stage, points) => { setStageDialogOpen(false); onSendToProduction(item, stage, points); }}
                  onClose={() => setStageDialogOpen(false)}
                />
              </>
            ) : primary ? (
              <button
                disabled={updating === item.id}
                onClick={() => onStatus(item.id, primary.status)}
                className={`min-h-[32px] rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${primary.cls}`}
              >
                {primary.label}
              </button>
            ) : null}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50"
                  aria-label="More actions for this missing item"
                >
                  <MoreVertical className="h-3.5 w-3.5" />
                  More
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  Change status
                </DropdownMenuLabel>
                {STATUS_FLOW.filter((s) => s !== "Open").map((s) => {
                  const current = s === item.status || (s === "Completed" && item.status === "Resolved");
                  return (
                    <DropdownMenuItem
                      key={s}
                      disabled={current}
                      onClick={() => onStatus(item.id, s)}
                      className="text-xs"
                    >
                      {current ? `✓ ${STATUS_CONFIG[s]?.label || s} (current)` : (STATUS_CONFIG[s]?.label || s)}
                    </DropdownMenuItem>
                  );
                })}
                {item.status !== "Open" && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => setTakeOutOpen(true)} className="text-xs">
                      Open — take card out of production…
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {sendBlocked && (
              <p className="w-full text-[11px] font-medium leading-snug text-amber-700">{sendBlocked}</p>
            )}
            </>)}

            <button
              type="button"
              onClick={() => onEdit?.(item)}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50"
              aria-label="Edit this missing item"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </button>
          </div>
        )}
      </div>

      {/* Labelled specs — the recorded value, or a clearly marked card default */}
      <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-3">
        {specs.map(({ label, entry, empty }) => (
          <div key={label} className="min-w-0">
            <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</dt>
            <dd className="text-sm leading-snug break-words">
              {entry ? (
                <>
                  <span className="font-semibold text-slate-900">{entry.value}</span>
                  {entry.fromCard && (
                    <span className="ml-1 text-[10px] font-semibold text-amber-700">card default</span>
                  )}
                </>
              ) : (
                <span className="text-sm italic text-slate-400">{empty}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>

      {/* Every size on its own line */}
      {sizes.length > 0 && (
        <div className="mt-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
            Sizes{sizes.length > 1 ? ` (${sizes.length})` : ""}
          </p>
          <ul className="mt-0.5 space-y-0.5">
            {sizes.map((s, i) => (
              <li key={i} className="text-xs leading-snug text-slate-700 break-words">
                {s.qty != null && <span className="font-semibold text-slate-900">{s.qty}@ </span>}
                {s.text || "Size not recorded"}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* The linked card's stage — deliberately separate from the item's own status */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${stageCls}`}>
          <span className="text-[9px] font-bold uppercase tracking-wide opacity-70">Card stage</span>
          {stageText}
        </span>

        {/* Move the linked card to another stage without leaving this list */}
        {linkedCardId && !isDone && (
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
                    {current ? `✓ ${STAGE_LABELS[s]} (current)` : STAGE_LABELS[s]}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {isStale && (
          <span className="rounded-full border border-amber-200 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
            3+ days open
          </span>
        )}
        <span className="text-[10px] font-medium text-slate-400">PTS {ptsLabel}</span>
        {linkedCardId && (
          <button
            type="button"
            onClick={() => onViewCard?.(linkedCardId)}
            className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 active:bg-blue-200 transition-colors"
          >
            View Card — {cardName}
            <ExternalLink className="h-3 w-3 flex-shrink-0" />
          </button>
        )}
      </div>

      {/* Notes, including any recorded partial-receipt line ("2 of 5 received Sep 28") */}
      {item.description && (
        <div className="mt-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Note</p>
          <p className="text-xs leading-snug text-slate-600 whitespace-pre-wrap break-words">{item.description}</p>
        </div>
      )}

      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
        <span className={`flex items-center gap-1 ${isStale ? "font-medium text-amber-600" : ""}`}>
          <Clock className="h-3 w-3 flex-shrink-0" />
          {item.reported_at ? format(new Date(item.reported_at), "MMM d, h:mm a") : "—"}
          {" "}by <span className="font-medium text-slate-600">{item.reported_by}</span>
        </span>
        {confirmed.length > 0 && <span className="text-blue-600">{confirmed.length} confirmed</span>}
        {item.ordered_by && (
          <span className="text-yellow-700">Ordered by {item.ordered_by} on {item.ordered_date}</span>
        )}
        {item.resolved_date && <span className="text-green-700">Completed {item.resolved_date}</span>}
      </div>

      {isAdmin && (
        <TakeOutOfProductionDialog
          open={takeOutOpen}
          item={item}
          card={linkedCard}
          hasCard={!!linkedCardId}
          busy={updating === item.id}
          onConfirm={() => { setTakeOutOpen(false); onBackToOpen?.(item); }}
          onClose={() => setTakeOutOpen(false)}
        />
      )}
    </article>
  );
}