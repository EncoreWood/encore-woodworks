import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { statusWriteFor } from "@/lib/pickupMissingModel";
import { canEditMissingDetails } from "@/lib/pickupItemActions";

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

  // One role rule for every surface: admins may change a status (the status
  // function is admin-only on the server too). Never decided by device.
  const isAdmin = canEditMissingDetails(user?.role);

  const invalidate = () => {
    for (const key of AFFECTED_QUERIES) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  const updateStatus = async (item, status) => {
    const write = statusWriteFor(item, status);
    if (!write) return false;

    if (!isAdmin) {
      toast.error("Only an admin can change this status.");
      return false;
    }

    setBusyKey(item.key);
    try {
      if (write.viaFunction) {
        const { data } = await base44.functions.invoke("updateMissingItemStatus", {
          missing_item_id: write.id,
          status: write.patch.status,
        });
        if (data?.result !== "updated") throw new Error(data?.error || "Update failed");
      } else {
        const entity = write.source === "missing" ? base44.entities.MissingItem : base44.entities.PickupItem;
        await entity.update(write.id, write.patch);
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

  return { updateStatus, busyKey, isAdmin, role: user?.role };
}