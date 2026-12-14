import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { statusWriteFor } from "@/lib/pickupMissingModel";
import useItemEditCapability from "@/hooks/useItemEditCapability";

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
 * views agree immediately.
 *
 * The write goes through the editPickupMissingItem function, which decides from
 * the session (active Employee roster, or an admin) whether this person may change
 * a status at all, applies that record's own vocabulary and stamps the same
 * ordered/completed dates as before. Nothing about the permission is decided here;
 * this hook only hides the control and shows the server's refusal.
 */
export default function usePickupMissingStatus() {
  const queryClient = useQueryClient();
  const { canEdit, isAdmin } = useItemEditCapability();
  const [busyKey, setBusyKey] = useState(null);

  const invalidate = () => {
    for (const key of AFFECTED_QUERIES) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  const updateStatus = async (item, status) => {
    const write = statusWriteFor(item, status);
    if (!write) return false;

    if (!canEdit) {
      toast.error("You don't have access to change this status.");
      return false;
    }

    setBusyKey(item.key);
    try {
      const { data } = await base44.functions.invoke("editPickupMissingItem", {
        action: "set_status",
        source: write.source,
        item_id: write.id,
        status: write.status,
      });
      if (data?.result !== "updated") throw new Error(data?.error || "Update failed");
      toast.success(`Status set to ${item.statusOptions.find((o) => o.value === status)?.label || status} ✓`);
      invalidate();
      return true;
    } catch (err) {
      console.error("Failed to change status:", err);
      toast.error(err?.response?.data?.error || "Status not changed — nothing was saved. Try again.");
      invalidate();
      return false;
    } finally {
      setBusyKey(null);
    }
  };

  return { updateStatus, busyKey, canEdit, isAdmin };
}