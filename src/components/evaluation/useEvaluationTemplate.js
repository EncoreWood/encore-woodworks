import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

export const EVALUATION_TEMPLATE_QUERY_KEY = ["evaluationTemplate"];

/**
 * The current evaluation template: the newest saved revision, or the built-in
 * version 1 when nothing has been saved yet. Read-only — loading it never
 * creates, updates or sends anything.
 */
export default function useEvaluationTemplate(enabled = true) {
  const query = useQuery({
    queryKey: EVALUATION_TEMPLATE_QUERY_KEY,
    queryFn: async () => {
      const res = await base44.functions.invoke("employeeEvaluationAdmin", { action: "template" });
      return res.data?.template || null;
    },
    enabled,
  });

  return {
    template: query.data || null,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
}