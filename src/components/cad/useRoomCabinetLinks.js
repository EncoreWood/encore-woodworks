import { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";

/**
 * Every cabinet→card link for one room's model, plus the cards they point at.
 * Read with the caller's own permissions (never the service role).
 */
export default function useRoomCabinetLinks({ projectId, roomName, enabled = true }) {
  const [links, setLinks] = useState([]);
  const [cardsById, setCardsById] = useState({});

  const reload = useCallback(async () => {
    if (!enabled || !projectId || !roomName) {
      setLinks([]);
      setCardsById({});
      return;
    }
    const rows = await base44.entities.ModelCabinetLink.filter({
      project_id: projectId,
      room_name: roomName,
    });
    setLinks(rows || []);

    const ids = [...new Set((rows || []).map((row) => row.production_item_id).filter(Boolean))];
    if (!ids.length) {
      setCardsById({});
      return;
    }
    const cards = await base44.entities.ProductionItem.filter({ id: { $in: ids } });
    const map = {};
    (cards || []).forEach((card) => { map[card.id] = card; });
    setCardsById(map);
  }, [enabled, projectId, roomName]);

  useEffect(() => { reload(); }, [reload]);

  return { links, cardsById, reload };
}