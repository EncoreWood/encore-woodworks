import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { roomCards } from "@/lib/onsiteHotspots";

/**
 * The real production cards of one job and room, read live and never written to.
 * This is the list the photo's card picker searches; selecting a card only ever
 * shows it, it never moves, edits or completes anything.
 */
export default function useRoomProductionCards(projectId, roomName) {
  const { data: cards = [], isLoading } = useQuery({
    queryKey: ["onsiteRoomCards", projectId, roomName],
    queryFn: async () => {
      const page = await base44.entities.ProductionItem.filter(
        { project_id: projectId, room_name: roomName },
        { limit: 200 }
      );
      return page?.items || [];
    },
    enabled: !!projectId && !!roomName,
    staleTime: 30 * 1000,
  });

  return { cards: roomCards(cards, { projectId, roomName }), isLoading };
}