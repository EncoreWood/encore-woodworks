import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { countOpenItems, mergeRoomPickupItems } from "./pickupStages";

/**
 * The current room's pickup + missing items, merged into one list.
 * Shared by the pickup dialog, the inline Room Workspace pane and the tab badge,
 * so every entry point reads the same records (react-query dedupes the fetch).
 */
export default function useRoomPickupItems(project, roomName) {
  const queryClient = useQueryClient();

  const { data: pickupItems = [] } = useQuery({
    queryKey: ["pickupItems"],
    queryFn: () => base44.entities.PickupItem.list("-created_date"),
  });
  const { data: missingItems = [] } = useQuery({
    queryKey: ["missingItems"],
    queryFn: () => base44.entities.MissingItem.list("-reported_at"),
  });

  const unified = mergeRoomPickupItems(pickupItems, missingItems, project?.id, roomName);
  const openCount = countOpenItems(unified);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["pickupItems"] });
    queryClient.invalidateQueries({ queryKey: ["missingItems"] });
    queryClient.invalidateQueries({ queryKey: ["productionItems"] });
  };

  return { unified, openCount, invalidate };
}