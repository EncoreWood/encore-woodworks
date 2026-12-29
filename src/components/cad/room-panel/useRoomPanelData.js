import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

export const sameRoomName = (a, b) =>
  (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();

/**
 * Everything the 3D viewer's room panel shows, read with the caller's own
 * permissions: the live project (room selections + staff notes), the room's
 * files, and the tasks / missing / pickup items that hang off the cards
 * attached to the room's cabinets.
 */
export default function useRoomPanelData({ projectId, roomName, links }) {
  const { data: project } = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => base44.entities.Project.get(projectId),
    enabled: !!projectId,
  });

  const room = useMemo(
    () => (project?.rooms || []).find((r) => sameRoomName(r.room_name, roomName)) || null,
    [project, roomName]
  );

  const { data: roomFiles = [] } = useQuery({
    queryKey: ["roomFiles", projectId, roomName],
    queryFn: () =>
      base44.entities.RoomFile.filter({ project_id: projectId, is_onsite_reference: { $ne: true } }),
    select: (all) => (all || []).filter((f) => sameRoomName(f.room_name, roomName)),
    enabled: !!projectId && !!roomName,
  });

  const cardIds = useMemo(
    () => [...new Set((links || []).map((link) => link.production_item_id).filter(Boolean))],
    [links]
  );
  const idsKey = cardIds.join(",");

  const [missingItems, setMissingItems] = useState([]);
  const [pickupItems, setPickupItems] = useState([]);
  const [cabinetNotes, setCabinetNotes] = useState([]);

  useEffect(() => {
    if (!projectId || !roomName) return;
    let alive = true;
    const ids = idsKey ? idsKey.split(",") : [];
    const load = async () => {
      const [missing, pickup, notes] = await Promise.all([
        ids.length ? base44.entities.MissingItem.filter({ production_item_id: { $in: ids } }) : [],
        ids.length ? base44.entities.PickupItem.filter({ production_item_id: { $in: ids } }) : [],
        base44.entities.CabinetNote.filter({ project_id: projectId, room_name: roomName }),
      ]);
      if (!alive) return;
      setMissingItems(missing || []);
      setPickupItems(pickup || []);
      setCabinetNotes(notes || []);
    };
    load().catch((err) => console.error("Room panel load failed:", err));
    return () => { alive = false; };
  }, [projectId, roomName, idsKey]);

  return { project, room, roomFiles, missingItems, pickupItems, cabinetNotes };
}