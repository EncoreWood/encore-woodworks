import { ExternalLink } from "lucide-react";
import { cardStageClasses, cardStageText } from "@/lib/pickupMissingModel";

/**
 * The linked production card's stage, shown beside — never instead of — the
 * item's own status. Both views render this same chip, so a card that is being
 * built never makes the item read as "Received".
 *
 * `children` carries view-specific extras (a stage mover, points, flags).
 */
export default function MissingItemCardStage({ item, linkedCard, onViewCard, children }) {
  const text = cardStageText(item, linkedCard);
  const cardName = linkedCard?.name || item.production_item_name || "card";

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${cardStageClasses(linkedCard)}`}>
        <span className="text-[9px] font-bold uppercase tracking-wide opacity-70">Card stage</span>
        {text}
      </span>

      {children}

      {item.linked_card_id && (
        <button
          type="button"
          onClick={() => onViewCard?.(item.linked_card_id)}
          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 active:bg-blue-200 transition-colors"
        >
          View Card — {cardName}
          <ExternalLink className="h-3 w-3 flex-shrink-0" />
        </button>
      )}
    </div>
  );
}