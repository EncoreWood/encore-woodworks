import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/**
 * The saved markup for one onsite photo, read through the roomOnsiteImages
 * function. The function re-checks that the caller is shop staff and that the
 * photo still belongs to a real project room, and returns the marks, the revision
 * they were saved at and the resolved card links — never the private file
 * reference.
 */
export default function useOnsitePhotoOverlay(photoId) {
  return useQuery({
    queryKey: ["roomOnsitePhotoOverlay", photoId],
    queryFn: async () => {
      const { data } = await base44.functions.invoke("roomOnsiteImages", {
        action: "photo_overlay",
        photo_id: photoId,
      });
      return {
        overlay: Array.isArray(data?.overlay) ? data.overlay : [],
        rev: Number(data?.rev) || 0,
        // Live title/type/status for the card each hotspot points at, resolved by
        // the function from the records themselves. Only these three values come
        // back — never a person, a contact or a file link.
        links: Array.isArray(data?.links) ? data.links : [],
        // Per tag: how many things hang on it and how many are still open, so a
        // tag reads red while work is left and green once it is all done.
        spots: Array.isArray(data?.spots) ? data.spots : [],
      };
    },
    enabled: !!photoId,
    staleTime: 30 * 1000,
  });
}