import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/**
 * One onsite photo's notes and tasks, read through the roomOnsiteImages function.
 * The function re-checks that the caller is shop staff and that the photo is still
 * in a real project room, and returns only the entries' own text and authors.
 */
export default function useOnsitePhotoNotesTasks(photoId) {
  return useQuery({
    queryKey: ["roomOnsitePhotoNotes", photoId],
    queryFn: async () => {
      const { data } = await base44.functions.invoke("roomOnsiteImages", {
        action: "photo_notes",
        photo_id: photoId,
      });
      // `staff` is the active roster a task may be assigned to (id and name only).
      // It has to be carried through: without it the assign control has no people.
      return {
        annotations: data?.annotations || [],
        staff: data?.staff || [],
        // Files attached to the cards on this photo, as the server resolved them.
        attachments: data?.attachments || [],
        allowed: data?.allowed !== false,
      };
    },
    enabled: !!photoId,
  });
}