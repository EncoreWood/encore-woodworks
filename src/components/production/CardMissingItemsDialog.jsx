import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ClipboardList, Pencil } from "lucide-react";
import { toast } from "sonner";
import { adaptMissingItem } from "@/lib/pickupMissingModel";
import MissingItemCardBody from "@/components/missing/MissingItemCardBody";
import MissingItemStatusSelect from "@/components/missing/MissingItemStatusSelect";
import usePickupMissingStatus from "@/components/missing/usePickupMissingStatus";
import MissingItemEditDialog from "./MissingItemEditDialog";

/**
 * The missing items already reported for one production card, opened from the
 * card itself so the shop can read and correct what is still outstanding without
 * filing a second report.
 *
 * It reads the existing MissingItem records for this card only — nothing is
 * copied, split or migrated. Editing writes that record's own editable fields
 * (name, quantity/sizes, material, finish, notes) through the shared edit dialog;
 * the card's stage, its links and the item's status are never touched here.
 */
export default function CardMissingItemsDialog({ card, open, onClose, currentUser, contentClassName = "" }) {
  const queryClient = useQueryClient();
  const isAdmin = currentUser?.role === "admin";
  const { updateStatus, busyKey } = usePickupMissingStatus();
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const { data: missingItems = [], isLoading } = useQuery({
    queryKey: ["missingItems"],
    queryFn: () => base44.entities.MissingItem.list("-reported_at"),
    enabled: open,
  });

  // A record points at the card it was reported against (production_item_id) or at
  // the missing-items card created for it (missing_card_id) — both belong here.
  const items = useMemo(() => {
    const id = card?.id;
    if (!id) return [];
    return missingItems
      .filter((m) => !m.archived && (m.production_item_id === id || m.missing_card_id === id))
      .map(adaptMissingItem)
      .sort((a, b) => Number(a.resolved) - Number(b.resolved));
  }, [missingItems, card?.id]);

  const saveEdit = async (item, payload) => {
    setSaving(true);
    try {
      await base44.entities.MissingItem.update(item.id, payload);
      toast.success("Missing item updated ✓");
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ["missingItems"] });
    } catch (err) {
      console.error("Failed to update missing item:", err);
      toast.error("Save failed — nothing was changed. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
        <DialogContent className={`max-w-lg ${contentClassName}`}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 flex-shrink-0 text-orange-500" />
              Missing items
            </DialogTitle>
            <p className="mt-1 text-xs leading-snug text-slate-500">
              {card?.name ? `${card.name} — ` : ""}
              what is already reported as missing for this card. Editing changes only the missing item; the card&apos;s stage and links stay as they are.
            </p>
          </DialogHeader>

          <div className="max-h-[60vh] space-y-2 overflow-y-auto py-1 pr-1">
            {isLoading ? (
              <p className="py-8 text-center text-sm text-slate-400">Loading…</p>
            ) : items.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">
                No missing items recorded for this card.
              </p>
            ) : (
              items.map((item) => (
                <div key={item.key} className="rounded-lg border border-slate-200 bg-white px-3 py-3">
                  <MissingItemCardBody item={item} linkedCard={card} showCabinet />

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <MissingItemStatusSelect
                      item={item}
                      canEdit={isAdmin}
                      busy={busyKey === item.key}
                      onSelect={(value) => updateStatus(item, value)}
                    />
                    {isAdmin && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 text-xs"
                        onClick={() => setEditing(item.source_record)}
                        title="Edit what is missing — quantity, sizes, material, finish, notes"
                      >
                        <Pencil className="h-3 w-3" /> Edit
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      <MissingItemEditDialog
        item={editing}
        open={!!editing}
        onClose={() => setEditing(null)}
        onSave={saveEdit}
        saving={saving}
      />
    </>
  );
}