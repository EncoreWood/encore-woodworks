import { format, parseISO, isToday, isTomorrow, isBefore, startOfDay } from "date-fns";

// Groups open tasks for admins: by job, by assignee, or by the day they are due.
// Returns [{ key, label, hint, tasks }] in a sensible reading order.

const NO_VALUE = "zzz_no_value";

const byName = (a, b) => {
  // Entries with no value (no job / unassigned) sink to the bottom.
  if (a.key === NO_VALUE) return 1;
  if (b.key === NO_VALUE) return -1;
  return a.label.localeCompare(b.label);
};

function groupByField(tasks, getValue, emptyLabel) {
  const map = new Map();
  tasks.forEach((task) => {
    const value = (getValue(task) || "").trim();
    const key = value || NO_VALUE;
    if (!map.has(key)) map.set(key, { key, label: value || emptyLabel, tasks: [] });
    map.get(key).tasks.push(task);
  });
  return [...map.values()].sort(byName);
}

function groupByDate(tasks) {
  const map = new Map();
  tasks.forEach((task) => {
    const key = task.due_date || NO_VALUE;
    if (!map.has(key)) map.set(key, { key, tasks: [] });
    map.get(key).tasks.push(task);
  });

  const today = startOfDay(new Date());
  return [...map.values()]
    .map((group) => {
      if (group.key === NO_VALUE) return { ...group, label: "No date", hint: "" };
      const date = parseISO(group.key);
      const label = isToday(date)
        ? `Today · ${format(date, "MMM d")}`
        : isTomorrow(date)
          ? `Tomorrow · ${format(date, "MMM d")}`
          : format(date, "EEE, MMM d");
      const hint = isBefore(date, today) ? "overdue" : "";
      return { ...group, label, hint };
    })
    .sort((a, b) => {
      if (a.key === NO_VALUE) return 1;
      if (b.key === NO_VALUE) return -1;
      return a.key.localeCompare(b.key);
    });
}

export default function TaskGroupList({ tasks, groupBy, renderTask }) {
  const groups =
    groupBy === "job"
      ? groupByField(tasks, (task) => task.project_name, "No job")
      : groupBy === "employee"
        ? groupByField(tasks, (task) => task.assigned_to, "Unassigned")
        : groupByDate(tasks);

  return (
    <div>
      {groups.map((group) => (
        <div key={group.key} className="mt-4 first:mt-0">
          <div className="flex items-center gap-2 mb-1.5 px-1">
            <p className="text-xs font-semibold text-slate-700">{group.label}</p>
            <span className="text-[11px] font-medium text-slate-400">{group.tasks.length}</span>
            {group.hint && (
              <span className="text-[10px] font-semibold uppercase tracking-wide text-red-600">
                {group.hint}
              </span>
            )}
            <div className="h-px flex-1 bg-slate-200" />
          </div>
          <div className="space-y-2">{group.tasks.map(renderTask)}</div>
        </div>
      ))}
    </div>
  );
}