import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ChevronDown, ChevronRight, ClipboardList } from "lucide-react";
import {
  buildCardItems,
  dedupeByExplicitLink,
  partitionUnified,
} from "@/lib/pickupMissingModel";
import { legacySizeSummary, sizeSummary, totalQty } from "@/components/production/missingItemSizes";
import MissingItemEditDialog from "@/components/production/MissingItemEditDialog";
import PickupItemEditDialog from "@/components/pickup/PickupItemEditDialog";
import MissingItemStatusSelect from "@/components/missing/MissingItemStatusSelect";
import usePickupMissingStatus from "@/components/missing/usePickupMissingStatus";
import { cardActions } from "@/lib/pickupItemActions";

const DIALOG_LAYER = "z-[300]";

// Qty + size for a missing item, the pickup type for a pickup item. Read only from
// the record's own fields.
const detailLine = (item) => {
  if (item._source !== "missing") {
    return [
      item.pickup_type ? `Type: ${item.pickup_type}` : "",
      item.wood_type || "",
      item.finish || "",
    ].filter(Boolean).join(" · ");
  }
  const qty = totalQty(item);
  const sizes = sizeSummary(item) || legacySizeSummary(item);
  return [qty != null && qty !== "" ? `Qty ${qty}` : "", sizes || ""].filter(Boolean).join(" · ");
};

/**
 * The Pickup / Missing rows actually associated with one production card, shown
 * under the card inside a Marked Spot.
 *
 * It reads the same two records the room and shop-wide lists read, narrowed by the
 * app's own link fields only (see buildCardItems) and deduped only where an
 * explicit card link already ties a legacy pickup item to a missing record. Nothing
 * is matched by title, room or cabinet, so another card in the same room or another
 * job can never appear. Open rows show at once; resolved ones stay collapsed.
 *
 * Tapping a row's body opens the existing item editor. Beside it — never nested in
 * it — sits the same status control the room and shop-wide lists use, writing
 * through the one server capability (editPickupMissingItem) and the one write hook,
 * so the vocabulary, permission, transitions and cache refresh are exactly theirs.
 * Without that capability the control is the plain read-only badge.
 */
export default function SpotPickupMissingSection({ card }) {
  const queryClient = useQueryClient();
  const { updateStatus, busyKey, canEdit } = usePickupMissingStatus();
  const [showResolved, setShowResolved] = useState(false);
  const [detail, setDetail] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Same keys and queries as the room's Pickup / Missing list, so a report, an
  // edit or a status change refreshes this block too.
  const pickupQuery = useQuery({
    queryKey: ["pickupItems"],
    queryFn: () => base44.entities.PickupItem.list("-created_date"),
  });
  const missingQuery = useQuery({
    queryKey: ["missingItems"],
    queryFn: () => base44.entities.MissingItem.list("-reported_at"),
  });

  const items = useMemo(() => {
    const rows = buildCardItems({
      pickupItems: pickupQuery.data || [],
      missingItems: missingQuery.data || [],
      card,
    });
    return dedupeByExplicitLink(rows, new Map([[card.id, card]]));
  }, [pickupQuery.data, missingQuery.data, card]);

  const { open, resolved } = partitionUnified(items);
  const loading = pickupQuery.isLoading || missingQuery.isLoading;
  const failed = pickupQuery.isError || missingQuery.isError;

  const saveMissing = async (record, payload) => {
    setSaving(true);
    setError("");
    try {
      await base44.entities.MissingItem.update(record.id, payload);
      setDetail(null);
      queryClient.invalidateQueries({ queryKey: ["missingItems"] });
    } catch (err) {
      console.error("Failed to update the missing item:", err);
      setError("Could not save this item. Nothing was changed.");
    } finally {
      setSaving(false);
    }
  };

  const savePickup = async (record, payload) => {
    setSaving(true);
    setError("");
    try {
      await base44.entities.PickupItem.update(record.id, payload);
      setDetail(null);
      queryClient.invalidateQueries({ queryKey: ["pickupItems"] });
    } catch (err) {
      console.error("Failed to update the pickup item:", err);
      setError("Could not save this item. Nothing was changed.");
    } finally {
      setSaving(false);
    }
  };

  const row = (item) => {
    const line = detailLine(item);
    const actions = cardActions({
      source: item._source,
      resolved: item.resolved,
      linkedCardId: item.linked_card_id,
      canEdit,
    });
    return (
      // The row body and its status control are siblings, never nested: tapping
      // the body edits, tapping the control only opens the status list.
      <div
        key={item.key}
        className="flex items-stretch gap-1 rounded-md border border-slate-200 bg-slate-50"
      >
        <button
          type="button"
          onClick={() => { setError(""); setDetail(item); }}
          className="min-w-0 flex-1 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-slate-100 active:bg-slate-200"
          title="Open this item"
        >
          <span className="block truncate text-[11px] font-semibold text-slate-800">{item.title}</span>
          {line && <span className="mt-0.5 block truncate text-[10px] text-slate-500">{line}</span>}
          {item.notes && (
            <span className="mt-0.5 block text-[10px] leading-snug text-slate-500 line-clamp-2">{item.notes}</span>
          )}
          <span className="mt-0.5 block text-[9px] font-semibold uppercase tracking-wide text-slate-400">
            {item._source === "missing" ? "Missing item" : "Pickup item"}
          </span>
        </button>
        <div className="flex flex-shrink-0 items-center pr-1">
          <MissingItemStatusSelect
            item={item}
            canEdit={actions.showStatusMenu}
            busy={busyKey === item.key}
            onSelect={(value) => updateStatus(item, value)}
            contentClassName={DIALOG_LAYER}
          />
        </div>
      </div>
    );
  };

  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center gap-1.5 border-b border-slate-100 px-2 py-1.5">
        <ClipboardList className="h-3.5 w-3.5 flex-shrink-0 text-slate-500" />
        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Pickup / Missing</p>
        <span className="ml-auto text-[10px] font-semibold text-slate-600">{open.length} open</span>
        {resolved.length > 0 && (
          <span className="text-[10px] text-slate-400">· {resolved.length} resolved</span>
        )}
      </div>

      <div className="px-1.5 py-1.5">
        {loading ? (
          <p className="px-1 py-2 text-[11px] text-slate-400">Loading items…</p>
        ) : failed ? (
          <p className="px-1 py-2 text-[11px] text-red-600" role="alert">
            Could not load this card&apos;s pickup and missing items.
          </p>
        ) : items.length === 0 ? (
          <p className="px-1 py-2 text-[11px] text-slate-400">
            No pickup or missing items are linked to this card.
          </p>
        ) : (
          <>
            <div className="space-y-1">
              {open.length > 0 ? (
                open.map(row)
              ) : (
                <p className="px-1 py-1 text-[11px] text-slate-400">Nothing open on this card.</p>
              )}
            </div>

            {resolved.length > 0 && (
              <div className="mt-1.5 border-t border-slate-100 pt-1.5">
                <button
                  type="button"
                  onClick={() => setShowResolved((value) => !value)}
                  aria-expanded={showResolved}
                  className="flex w-full items-center gap-1 rounded px-1 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 hover:bg-slate-50"
                >
                  {showResolved ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                  Resolved ({resolved.length})
                </button>
                {showResolved && <div className="mt-1 space-y-1">{resolved.map(row)}</div>}
              </div>
            )}
          </>
        )}

        {error && <p className="mt-1 px-1 text-[10px] font-semibold text-red-600" role="alert">{error}</p>}
      </div>

      <MissingItemEditDialog
        item={detail?._source === "missing" ? detail.source_record : null}
        open={detail?._source === "missing"}
        onClose={() => setDetail(null)}
        onSave={saveMissing}
        saving={saving}
        contentClassName={DIALOG_LAYER}
      />
      <PickupItemEditDialog
        item={detail?._source === "pickup" ? detail.source_record : null}
        open={detail?._source === "pickup"}
        onClose={() => setDetail(null)}
        onSave={savePickup}
        saving={saving}
        contentClassName={DIALOG_LAYER}
      />
    </section>
  );
}