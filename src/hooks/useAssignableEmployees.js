import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/** Active employees, shared across every task row that offers an assignee. */
export default function useAssignableEmployees() {
  return useQuery({
    queryKey: ["assignableEmployees"],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const employees = await base44.entities.Employee.list("full_name", 300);
      return (employees || []).filter((e) => !e.archived);
    },
  });
}