import { Inbox } from "lucide-react";
import MissingItemRow from "./MissingItemRow";
import { isActionable } from "@/lib/pickupMissingModel";

/**
 * Flat cross-project queue of missing items needing action, oldest first.
 * Reuses MissingItemRow, which always surfaces the job and room since multiple
 * projects are mixed in one list.
 */
export default function ActionQueueList({ items, cardById, canEdit, isAdmin, updating, onStatus, onSendToProduction, onBackToOpen, sending, onViewCard, onEdit, onMoveStage }) {
  const queue = items
    .filter(isActionable)
    .sort((a, b) => {
      const ta = a.reported_at ? new Date(a.reported_at).getTime() : Infinity;
      const tb = b.reported_at ? new Date(b.reported_at).getTime() : Infinity;
      return ta - tb;
    });

  if (queue.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 text-center py-16 text-slate-400">
        <Inbox className="w-12 h-12 mx-auto mb-3 opacity-30" />
        <p className="text-lg font-medium">Action Queue is clear</p>
        <p className="text-sm">Nothing is waiting on a part across any job.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <div className="px-3 py-2 sm:px-5 sm:py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wide">
        {queue.length} item{queue.length !== 1 ? "s" : ""} needing action · oldest first
      </div>
      <div className="divide-y divide-slate-50">
        {queue.map(item => (
          <MissingItemRow
            key={item.key || item.id}
            item={item}
            card={cardById?.get(item.production_item_id)}
            missingCard={cardById?.get(item.missing_card_id)}
            canEdit={canEdit}
            isAdmin={isAdmin}
            updating={updating}
            onStatus={onStatus}
            onSendToProduction={onSendToProduction}
            onBackToOpen={onBackToOpen}
            sending={sending}
            onViewCard={onViewCard}
            onEdit={onEdit}
            onMoveStage={onMoveStage}
          />
        ))}
      </div>
    </div>
  );
}