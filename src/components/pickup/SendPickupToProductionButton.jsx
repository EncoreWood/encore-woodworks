import { ArrowRight, ChevronDown, Factory, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { CARD_STAGE_LABELS } from "@/lib/pickupMissingModel";

// The stages a new card can start in — the same five the Send to Production
// dialog offers, in the same order.
export const SEND_STAGES = [
  { id: "cut", label: "1. Cut" },
  { id: "face_frame", label: "2. Face Frame" },
  { id: "spray", label: "3. Spray" },
  { id: "build", label: "4. Build" },
  { id: "complete", label: "5. Complete" },
];

/**
 * "Send to Production" with the stage chosen from its own dropdown, so a pickup
 * item drops straight into the column it actually needs instead of always
 * starting in Cut.
 *
 * Once the item has a card the same control becomes "In production" and offers
 * the way back out: the card it created is removed and the item is left staged,
 * waiting to be sent again. One button for every screen that sends a pickup item,
 * so the same tap offers the same choices everywhere.
 */
export default function SendPickupToProductionButton({
  onSend,
  onTakeOut,
  hasCard = false,
  linkedStage = "",
  busy = false,
  className,
  label = "Send to Production",
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          disabled={busy}
          className={cn("gap-1", className)}
          title={
            hasCard
              ? "In production — take it back out or open its card"
              : "Send to shop production, choosing the stage it starts in"
          }
        >
          {hasCard ? (
            <Factory className="w-3.5 h-3.5 flex-shrink-0" />
          ) : (
            <ArrowRight className="w-3.5 h-3.5 flex-shrink-0" />
          )}
          {hasCard ? "In production" : label}
          <ChevronDown className="w-3.5 h-3.5 flex-shrink-0 opacity-70" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" className="w-48">
        {hasCard ? (
          <>
            <DropdownMenuLabel className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
              Card stage
            </DropdownMenuLabel>
            <DropdownMenuItem disabled className="text-xs font-semibold">
              {CARD_STAGE_LABELS[linkedStage] || "In production"} (current)
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => onTakeOut?.()}
              className="gap-1.5 text-xs font-semibold text-red-600"
            >
              <Undo2 className="w-3.5 h-3.5 flex-shrink-0" />
              Take out of production
            </DropdownMenuItem>
          </>
        ) : (
          <>
            <DropdownMenuLabel className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
              Send to stage
            </DropdownMenuLabel>
            {SEND_STAGES.map((stage) => (
              <DropdownMenuItem
                key={stage.id}
                onSelect={() => onSend?.(stage.id)}
                className="text-xs font-semibold"
              >
                {stage.label}
              </DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}