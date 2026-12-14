import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toDisplayableBlob } from "@/lib/onsiteImage";

// The signed link lasts 15 minutes, so a resolved picture is reused for 10 and
// dropped after 14. Object URLs are revoked when replaced or when the page goes
// away, so a long browsing session cannot pile them up.
const URL_TTL = 15 * 60 * 1000;
const urlCache = new Map(); // photoId -> { url, at }

function sweep() {
  const now = Date.now();
  urlCache.forEach((entry, id) => {
    if (now - entry.at > URL_TTL) {
      URL.revokeObjectURL(entry.url);
      urlCache.delete(id);
    }
  });
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    urlCache.forEach((entry) => URL.revokeObjectURL(entry.url));
    urlCache.clear();
  });
}

/**
 * A privately stored onsite photo, ready to show.
 *
 * The browser names a photo id only: the roomOnsiteImages function re-checks
 * staff access and returns a short-lived signed link, the bytes are fetched from
 * that link, and HEIC is converted locally to a JPEG blob URL. No public URL is
 * ever created and nothing leaves the device.
 */
export default function useOnsitePhotoBlob(photoId, fileName = "") {
  return useQuery({
    queryKey: ["onsitePhotoBlob", photoId],
    queryFn: async () => {
      const { data } = await base44.functions.invoke("roomOnsiteImages", {
        action: "sign",
        photo_id: photoId,
      });
      const signedUrl = data?.signed_url;
      if (!signedUrl) {
        // Safe to log: the function's own reason, never the link.
        console.warn("[onsite-photo] photo_link_failed", data?.error || "no link returned");
        throw new Error("Photo link unavailable");
      }

      const response = await fetch(signedUrl);
      if (!response.ok) {
        console.warn(`[onsite-photo] photo_fetch_failed status=${response.status}`);
        const error = new Error(`Photo fetch failed (${response.status})`);
        error.code = "photo_fetch_failed";
        throw error;
      }
      const blob = await response.blob();

      const display = await toDisplayableBlob(blob, fileName);
      const url = URL.createObjectURL(display.blob);

      const previous = urlCache.get(photoId);
      // Release the replaced URL a moment later, so a refetch never blanks the
      // picture that is already on screen.
      if (previous?.url) setTimeout(() => URL.revokeObjectURL(previous.url), 2000);
      urlCache.set(photoId, { url, at: Date.now() });
      sweep();
      return url;
    },
    enabled: !!photoId,
    retry: false,
    staleTime: 10 * 60 * 1000,
    gcTime: 14 * 60 * 1000,
  });
}