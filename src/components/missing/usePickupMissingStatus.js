import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { pickupPatchForStatus } from "@/lib/pickupMissingModel";

// Every list that shows this work, so one change lands in both views at once.
const AFFECTED_QUERIES = [
  "pickupItems",
  "missingItems",
  "productionItems",
  "roomLinkedCards",
  "columnMoveLogs",
  "productionTodayPoints",
];

/**
 * The one write path for an item's status, shared by Shop Production → Missing
 * and the room's Pickup / Missing list. It updates the record the entry actually
 * came from — never a copy — and refetches every list that shows it, so both
 * views agree immediately. If the write fails nothing is changed, the lists are
 * refetched anyway (rolling any optimistic reading back) and the failure is shown.
 *
 * Missing items go through the existing status function (admin-only, and it
 * stamps ordered/completed dates). Pickup items get the same stage + status pair
 * the existing click-to-advance code wrote. Reopening only moves the item's own
 * status back to open — the linked production card's stage is a separate thing
 * and is never touched here.
 */
export default function usePickupMissingStatus() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [busyKey, setBusyKey] = useState(null);

  const isAdmin = user?.role === "admin";

  const invalidate = () => {
    for (const key of AFFECTED_QUERIES) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  const updateStatus = async (item, status) => {
    if (!item || !status || !item.statusMapped) return false;
    if (status === item.statusKey) return false;

    if (!isAdmin) {
      toast.error("Only an admin can change this status.");
      return false;
    }

    setBusyKey(item.key);
    try {
      if (item._source === "missing") {
        if (status === "Open") {
          await base44.entities.MissingItem.update(item.id, { status: "Open", resolved_date: "" });
        } else {
          const { data } = await base44.functions.invoke("updateMissingItemStatus", {
            missing_item_id: item.id,
            status,
          });
          if (data?.result !== "updated") throw new Error(data?.error || "Update failed");
        }
      } else {
        await base44.entities.PickupItem.update(item.id, pickupPatchForStatus(status));
      }
      toast.success(`Status set to ${item.statusOptions.find((o) => o.value === status)?.label || status} ✓`);
      invalidate();
      return true;
    } catch (err) {
      console.error("Failed to change status:", err);
      toast.error("Status not changed — nothing was saved. Try again.");
      invalidate();
      return false;
    } finally {
      setBusyKey(null);
    }
  };

  return { updateStatus, busyKey, isAdmin };
}