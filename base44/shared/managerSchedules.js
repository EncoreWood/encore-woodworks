// Manager Schedules: whose calendar counts as a manager's, and how an existing
// in-app record becomes a dated row. Pure functions with no SDK access so the
// backend function and its fixture tests share exactly one implementation.
//
// Sources are the records the app already writes from the Calendar's "+ Add":
//   Event  <- MeetingTask.date        (dated entry on a person's calendar, owner = assignee)
//   Task   <- Task.due_date           (assigned task with a due date, owner = assigned_to_email)
// Nothing is copied: every row points at the record it came from.

// Encore's manager mapping: an active Employee card in the Management department.
// src/lib/managerRoster.js holds the same rule for the tab's visibility check.
export const MANAGER_DEPARTMENT = "management";

const norm = (value) => (value || "").trim().toLowerCase();

export const isManagerEmployee = (employee) =>
  !!employee && !employee.archived && norm(employee.department) === MANAGER_DEPARTMENT;

// [{ id, name, email, emails }] for every current manager.
export function managerRoster(employees = []) {
  return (employees || [])
    .filter(isManagerEmployee)
    .map((employee) => {
      const emails = [employee.email, employee.user_email].filter(Boolean).map(norm);
      return {
        id: employee.id,
        name: (employee.full_name || "").trim(),
        email: emails[0] || "",
        emails,
      };
    })
    .filter((manager) => manager.name);
}

const isoDay = (value) => (typeof value === "string" ? value.trim().slice(0, 10) : "");
const isIsoDay = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value);

/**
 * Rows for the aggregate tab. Ownership comes from the source record's own
 * assignment fields (Task.assigned_to_email / Task.assigned_to, MeetingTask.assignee),
 * never from created_by, so a manager creating work for someone else does not
 * pull that person's item in.
 */
export function buildManagerSchedule({ managers = [], tasks = [], meetingTasks = [], today = "" }) {
  const byEmail = new Map();
  const byName = new Map();
  (managers || []).forEach((manager) => {
    (manager.emails || []).forEach((email) => byEmail.set(email, manager));
    byName.set(norm(manager.name), manager);
  });

  const rows = [];
  const seen = new Set();

  const add = (row) => {
    // The same piece of work can exist as a Task and as a calendar entry.
    const fingerprint = `${norm(row.owner_name)}|${row.date}|${norm(row.title)}`;
    if (seen.has(fingerprint)) return;
    seen.add(fingerprint);
    rows.push(row);
  };

  (tasks || []).forEach((task) => {
    const owner =
      byEmail.get(norm(task.assigned_to_email)) || byName.get(norm(task.assigned_to)) || null;
    if (!owner) return; // not on a manager's own calendar
    if (task.status === "completed") return; // nothing left to schedule
    const date = isoDay(task.due_date);
    if (!isIsoDay(date)) return; // undated tasks cannot sit on a day
    add({
      key: `task-${task.id}`,
      kind: "task",
      id: task.id,
      date,
      owner_name: owner.name,
      owner_email: owner.email,
      title: (task.title || "Task").trim(),
      detail: [task.project_name, task.priority ? `${task.priority} priority` : null]
        .filter(Boolean)
        .join(" · "),
      overdue: !!today && date < today,
    });
  });

  (meetingTasks || []).forEach((entry) => {
    const owner = byName.get(norm(entry.assignee)) || null;
    if (!owner) return;
    if (entry.completed) return;
    const date = isoDay(entry.date);
    if (!isIsoDay(date)) return;
    add({
      key: `event-${entry.id}`,
      kind: "event",
      id: entry.id,
      date,
      owner_name: owner.name,
      owner_email: owner.email,
      title: (entry.task || "Calendar entry").trim(),
      detail: entry.source === "meeting" ? "From the morning meeting" : "",
      overdue: !!today && date < today,
    });
  });

  return rows.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.owner_name.localeCompare(b.owner_name) ||
      a.title.localeCompare(b.title)
  );
}