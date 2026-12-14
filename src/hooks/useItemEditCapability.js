import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

/**
 * Whether this signed-in person may edit Pickup / Missing items.
 *
 * The answer comes from the server (editPickupMissingItem → capability), which
 * checks the session against the app's own Employee roster and refuses portal
 * clients and archived staff. The browser never decides this from a role, and the
 * server re-checks every write, so the flag only controls which buttons appear.
 */
export default function useItemEditCapability() {
  const { user } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ["itemEditCapability", user?.email || "anonymous"],
    queryFn: async () => {
      try {
        const { data } = await base44.functions.invoke("editPickupMissingItem", {
          action: "capability",
        });
        return {
          canEdit: !!data?.canEdit,
          isAdmin: !!data?.isAdmin,
          reason: data?.reason || "",
        };
      } catch (error) {
        const status = error?.response?.status;
        if (status === 401 || status === 403) {
          return { canEdit: false, isAdmin: false, reason: error?.response?.data?.error || "" };
        }
        throw error;
      }
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });

  return {
    canEdit: !!data?.canEdit,
    isAdmin: !!data?.isAdmin,
    reason: data?.reason || "",
    isLoading,
  };
}