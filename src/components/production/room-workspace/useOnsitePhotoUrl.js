import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

// Onsite photos are signed server-side from the stored record, so the browser
// only ever names a photo id — never a file uri. Links last 15 minutes and
// react-query refreshes them before they expire.
const SIGNED_URL_TTL = 900;

export default function useOnsitePhotoUrl(photoId) {
  return useQuery({
    queryKey: ["onsitePhotoUrl", photoId],
    queryFn: async () => {
      const { data } = await base44.functions.invoke("roomOnsiteImages", {
        action: "sign",
        photo_id: photoId,
      });
      return data?.signed_url || null;
    },
    enabled: !!photoId,
    retry: false,
    staleTime: (SIGNED_URL_TTL - 180) * 1000,
    gcTime: (SIGNED_URL_TTL - 120) * 1000,
  });
}