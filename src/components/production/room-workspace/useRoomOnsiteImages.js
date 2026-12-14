import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

const DENIED = "Jobsite photos are available to shop staff only.";

/**
 * Onsite (jobsite) photos for one room of one project.
 *
 * Everything goes through the roomOnsiteImages function: it checks the signed-in
 * user against the shop staff roster and re-verifies the project and room. The
 * private file reference is never returned, so a browser can only ask for a
 * short-lived signed link by photo id. A refusal comes back as a readable state
 * instead of an error, so the tab can stay visible and disable its actions.
 */
export default function useRoomOnsiteImages(projectId, roomName) {
  return useQuery({
    queryKey: ["roomOnsiteImages", projectId, roomName],
    queryFn: async () => {
      try {
        const { data } = await base44.functions.invoke("roomOnsiteImages", {
          action: "list",
          project_id: projectId,
          room_name: roomName,
        });
        return { photos: data?.photos || [], allowed: data?.allowed !== false, reason: "" };
      } catch (error) {
        const status = error?.response?.status;
        if (status === 401 || status === 403) {
          return { photos: [], allowed: false, reason: error?.response?.data?.reason || DENIED };
        }
        throw error;
      }
    },
    enabled: !!projectId && !!roomName,
  });
}