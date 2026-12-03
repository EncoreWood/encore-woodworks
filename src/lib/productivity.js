import { format, startOfDay, startOfMonth, startOfWeek } from "date-fns";

export const RANGE_OPTIONS = [
  { key: "day", label: "Today" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "all", label: "All Time" },
];

export const rangeLabel = (key) =>
  RANGE_OPTIONS.find((r) => r.key === key)?.label || "This Week";

/** Midnight that starts the selected range, or null for all time. */
export function rangeStart(key) {
  const now = new Date();
  if (key === "day") return startOfDay(now);
  if (key === "week") return startOfWeek(now, { weekStartsOn: 1 });
  if (key === "month") return startOfMonth(now);
  return null;
}

export function withinRange(stamp, key) {
  const start = rangeStart(key);
  if (!start) return !!stamp;
  return stamp ? new Date(stamp) >= start : false;
}

/** When a task was checked off — older rows fall back to their last update. */
export function completedStamp(task) {
  if (task?.status !== "completed") return null;
  return task.completed_at || task.updated_date || null;
}

export const isOpen = (task) => task?.status !== "completed";

export const isOverdue = (task) =>
  isOpen(task) && !!task.due_date && task.due_date < format(new Date(), "yyyy-MM-dd");

export function completedInRange(task, key) {
  return task?.status === "completed" && withinRange(completedStamp(task), key);
}

/** Every task that belongs to one employee, by name or by email. */
export function tasksForEmployee(tasks, employee) {
  if (!employee) return [];
  const email = (employee.email || employee.user_email || "").toLowerCase();
  return tasks.filter(
    (t) =>
      t.assigned_to === employee.full_name ||
      (email && (t.assigned_to_email || "").toLowerCase() === email)
  );
}

export function productivityStats(tasks, key) {
  return {
    done: tasks.filter((t) => completedInRange(t, key)).length,
    open: tasks.filter(isOpen).length,
    overdue: tasks.filter(isOverdue).length,
  };
}

/** Lean projects owned by one employee (ShopAreaRecord, section "lean"). */
export function leanProjectsFor(records, employee) {
  if (!employee) return [];
  return records.filter((r) => r.owner === employee.full_name);
}

export function leanFinishedInRange(records, key) {
  return records.filter(
    (r) => r.status === "Complete" && withinRange(r.date || r.updated_date, key)
  ).length;
}