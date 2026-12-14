import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { scopeToRoom } from "@/lib/roomScope";

/**
 * Onsite (jobsite) photos for one room of one project. Records are filtered by
 * project on the server and narrowed to the room here, so no other room's or
 * project's pictures can surface in this room's gallery.
 */
export default function useRoomOnsiteImages(projectId, roomName) {
  return useQuery({
    queryKey: ["roomOnsiteImages", projectId, roomName],
    queryFn: () => base44.entities.RoomOnsiteImage.filter({ project_id: projectId }, "-created_date"),
    select: (all) => scopeToRoom(all, projectId, roomName),
    enabled: !!projectId && !!roomName,
  });
}