import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import {
  buildRoomItems,
  countOpenUnified,
  dedupeByExplicitLink,
} from "@/lib/pickupMissingModel";

/**
 * One room's Pickup + Missing work as a single list of view-model entries.
 *
 * Both underlying records are read live (never copied), narrowed to this project
 * and room, and deduped only where an explicit card link already ties a pickup
 * item to a missing record. The linked production cards for just these entries are
 * fetched by id so the card's stage can be shown without loading the whole board.
 *
 * Shared by the pickup dialog, the inline Room Workspace pane and the button badge,
 * so every entry point reads the same records (react-query dedupes the fetches).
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

  const roomItems = useMemo(
    () => buildRoomItems({ pickupItems, missingItems, project, roomName }),
    [pickupItems, missingItems, project, roomName]
  );

  const cardIds = useMemo(
    () => [...new Set(roomItems.map((i) => i.linked_card_id).filter(Boolean))].sort(),
    [roomItems]
  );
  const cardKey = cardIds.join(",");

  const { data: cards = [] } = useQuery({
    queryKey: ["roomLinkedCards", cardKey],
    queryFn: () => base44.entities.ProductionItem.filter({ id: { $in: cardIds } }),
    enabled: cardIds.length > 0,
  });

  const cardsById = useMemo(() => new Map((cards || []).map((c) => [c.id, c])), [cards]);

  const unified = useMemo(
    () => dedupeByExplicitLink(roomItems, cardsById),
    [roomItems, cardsById]
  );

  const openCount = countOpenUnified(unified);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["pickupItems"] });
    queryClient.invalidateQueries({ queryKey: ["missingItems"] });
    queryClient.invalidateQueries({ queryKey: ["productionItems"] });
    queryClient.invalidateQueries({ queryKey: ["roomLinkedCards"] });
  };

  return { unified, openCount, cardsById, invalidate };
}