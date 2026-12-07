import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";

const STAGE_LABELS = { cut: "Cut", face_frame: "Face Frame", spray: "Spray", build: "Build", complete: "Complete", on_hold: "On Hold", missing: "Held — missing" };

/**
 * Names the actual production card and the effect before reopening an item.
 * Reopening is the one missing-item status action that also moves the linked
 * card, so it is confirmed by name instead of happening silently.
 */
export default function TakeOutOfProductionDialog({ open, item, card, hasCard, busy, onConfirm, onClose }) {
  const stage = card?.stage || null;
  const cardName = card?.name || item?.production_item_name || "the linked card";
  const movesCard = hasCard && stage !== "on_hold";

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Take this item out of production?
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-2 py-1 text-sm text-slate-600">
          <p>
            <span className="font-semibold text-slate-900">{item?.item_description || "Missing item"}</span>
            {item?.cabinet_name ? <span className="text-slate-500"> · Cabinet {item.cabinet_name}</span> : null}
          </p>
          <p>The missing item goes back to <span className="font-semibold">Open</span>.</p>
          {!hasCard ? (
            <p className="text-slate-500">No production card is linked, so nothing else changes.</p>
          ) : movesCard ? (
            <p>
              This also moves card <span className="font-semibold text-slate-900">“{cardName}”</span> from{" "}
              <span className="font-semibold">{STAGE_LABELS[stage] || stage || "its current stage"}</span> to{" "}
              <span className="font-semibold">On Hold</span>.
            </p>
          ) : (
            <p className="text-slate-500">The linked card “{cardName}” is already On Hold — only the item changes.</p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={onConfirm} disabled={busy} className="bg-amber-600 hover:bg-amber-700">
            {busy ? "Working…" : movesCard ? "Move card & reopen" : "Reopen item"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}