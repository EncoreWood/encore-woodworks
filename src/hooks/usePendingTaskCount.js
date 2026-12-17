import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";

// Count of tasks still to do for this user. Older tasks were assigned by name
// only, so match either the email or the full name.
const openTaskQuery = (user) => {
  if (!user) return null;
  if (!user.full_name) {
    return { status: { $ne: "completed" }, assigned_to_email: user.email };
  }
  return {
    status: { $ne: "completed" },
    $or: [
      { assigned_to_email: user.email },
      { assigned_to: user.full_name },
    ],
  };
};

/**
 * Live "tasks left" count for the signed-in user: recounted whenever a task is
 * created, checked off, reassigned or deleted, so a newly assigned task shows up
 * in the nav bubble without a reload.
 */
export default function usePendingTaskCount(user) {
  const [count, setCount] = useState(0);
  const email = user?.email;
  const fullName = user?.full_name;

  useEffect(() => {
    const query = openTaskQuery({ email, full_name: fullName });
    if (!query) {
      setCount(0);
      return;
    }

    let cancelled = false;
    const load = () =>
      base44.entities.Task.count(query)
        .then((n) => { if (!cancelled) setCount(n || 0); })
        .catch(() => {});

    load();

    let timer = null;
    const unsubscribe = base44.entities.Task.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(load, 700);
    });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, [email, fullName]);

  return count;
}