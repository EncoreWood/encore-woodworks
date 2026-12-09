import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/**
 * The manager schedule roll-up, served by the backend function so access is
 * checked server-side. Invalidated whenever a task or calendar entry changes,
 * so a manager adding to their own calendar shows up here without a reload.
 */
export function useManagerSchedules({ enabled = true } = {}) {
  return useQuery({
    queryKey: ["managerSchedules"],
    enabled,
    queryFn: async () => {
      const response = await base44.functions.invoke("getManagerSchedules", {});
      return response.data;
    },
    staleTime: 60 * 1000,
  });
}