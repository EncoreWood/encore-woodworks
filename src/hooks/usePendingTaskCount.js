import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import useAssignedElsewhere from "@/hooks/useAssignedElsewhere";

// Count of tasks still to do for this user. Older tasks were assigned by name
// only, so match either the email or the full name.
const openTaskQuery = (email, fullName) => {
  if (!email) return null;
  if (!fullName) return { status: { $ne: "completed" }, assigned_to_email: email };
  return {
    status: { $ne: "completed" },
    $or: [{ assigned_to_email: email }, { assigned_to: fullName }],
  };
};

/**
 * Live "tasks left" count for the signed-in user: their own Task records plus the
 * tasks assigned to them on other screens, recounted whenever a task is created,
 * checked off, reassigned or deleted.
 */
export default function usePendingTaskCount(user) {
  const email = user?.email || "";
  const fullName = user?.full_name || "";

  const { data: ownCount = 0, refetch } = useQuery({
    queryKey: ["pendingTaskCount", email, fullName],
    enabled: !!email,
    queryFn: () => base44.entities.Task.count(openTaskQuery(email, fullName)),
    staleTime: 30 * 1000,
  });

  const { data: elsewhere = [] } = useAssignedElsewhere(user);

  useEffect(() => {
    if (!email) return;
    let timer = null;
    const unsubscribe = base44.entities.Task.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(() => refetch(), 700);
    });
    return () => {
      clearTimeout(timer);
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, [email, fullName, refetch]);

  return (ownCount || 0) + elsewhere.length;
}