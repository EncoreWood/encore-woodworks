import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

// Private photos are never rendered from a stored URL: each view mints a short
// lived signed link (15 min) and react-query refreshes it before it expires.
const SIGNED_URL_TTL = 900;

export default function useSignedFileUrl(fileUri) {
  return useQuery({
    queryKey: ["signedFileUrl", fileUri],
    queryFn: async () => {
      const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({
        file_uri: fileUri,
        expires_in: SIGNED_URL_TTL,
      });
      return signed_url;
    },
    enabled: !!fileUri,
    staleTime: (SIGNED_URL_TTL - 180) * 1000,
    gcTime: (SIGNED_URL_TTL - 120) * 1000,
  });
}