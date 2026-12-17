import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { getRoomSpecOptions } from "@/lib/roomSpec";

/**
 * The wood species and finishes recorded on one room's selections, so a pickup
 * card created for that room can start from them. Returns the primary value of
 * each plus every recorded option, so the user can pick another or type freely.
 */
export default function useRoomSpecOptions(projectId, roomName) {
  const { data: project } = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => base44.entities.Project.get(projectId),
    enabled: !!projectId,
    staleTime: 60_000,
  });

  return getRoomSpecOptions(project, roomName);
}