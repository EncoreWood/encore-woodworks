// Manager Schedules: whose calendar counts as a manager's, and how an existing
// in-app record becomes a dated row. Pure functions with no SDK access so the
// backend function and its fixture tests share exactly one implementation.
//
// Every source is a task record the app already writes:
//   Task                <- Task.due_date                 (assigned task; owner = assigned_to_email / assigned_to)
//   MeetingTask         <- MeetingTask.date              (the Calendar's dated task entry; owner = assignee)
//   ProjectChecklistItem<- ProjectChecklistItem.due_date (a task on a project card's checklist;
//                                                         owner = assigned_to_email / assigned_to)
// Encore has no owner-scoped event record: GeneralMeeting, DesignMeeting, InstallAppointment
// and DeliveryAppointment carry no owner field, so they never reach a manager's own schedule.
// Nothing is copied: every row points at the record it came from.

// Encore's manager mapping: an active Employee card in the Management department,
// plus the managers listed below whose card sits in the department they actually
// work in (Jordan runs Production, Mitch runs Sales). Keeping the card in its real
// department means Team, Skills and Productivity still group them correctly.
// src/lib/managerRoster.js holds the same rule for the tab's visibility check.
export const MANAGER_DEPARTMENT = "management";

export const EXTRA_MANAGERS = [
  { name: "Mitch Ivie", emails: ["mitch@encorewood.com"] },
  { name: "Jordan Svedin", emails: ["jordan.svedin@encorewood.com"] },
  { name: "Dillon Croft", emails: ["dillon@encorewood.com"] },
];

const norm = (value) => (value || "").trim().toLowerCase();

const cardEmails = (employee) =>
  [employee?.email, employee?.user_email].filter(Boolean).map(norm);

const extraManagerFor = (employee) => {
  const emails = cardEmails(employee);
  if (emails.length === 0) return null;
  return EXTRA_MANAGERS.find((manager) => manager.emails.some((e) => emails.includes(norm(e)))) || null;
};

export const isManagerEmployee = (employee) =>
  !!employee &&
  !employee.archived &&
  (norm(employee.department) === MANAGER_DEPARTMENT || !!extraManagerFor(employee));

// [{ id, name, names, email, emails }] for every current manager. `names` carries
// both the roster name and the Employee card's own name, because a task or a
// calendar entry may name the person either way.
export function managerRoster(employees = []) {
  return (employees || [])
    .filter(isManagerEmployee)
    .map((employee) => {
      const emails = cardEmails(employee);
      const extra = extraManagerFor(employee);
      const cardName = (employee.full_name || "").trim();
      const name = (extra?.name || cardName).trim();
      const names = [name, cardName].filter(Boolean);
      return {
        id: employee.id,
        name,
        names,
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
export function buildManagerSchedule({
  managers = [],
  tasks = [],
  meetingTasks = [],
  checklistItems = [],
  projects = [],
  today = "",
}) {
  const byEmail = new Map();
  const byName = new Map();
  (managers || []).forEach((manager) => {
    (manager.emails || []).forEach((email) => byEmail.set(email, manager));
    (manager.names?.length ? manager.names : [manager.name]).forEach((name) => {
      if (norm(name)) byName.set(norm(name), manager);
    });
  });

  const rows = [];
  const seen = new Set();

  // The project a row points at, by exact id, from the projects this caller
  // already reads. A record with no id keeps its own stored project name.
  const projectNames = new Map(
    (projects || []).map((project) => [project.id, (project.project_name || "").trim()])
  );

  const add = (row) => {
    // The same piece of work can exist as a Task and as a calendar entry.
    if (row.date) {
      const fingerprint = `${norm(row.owner_name)}|${row.date}|${norm(row.title)}`;
      if (seen.has(fingerprint)) return;
      seen.add(fingerprint);
    }
    rows.push(row);
  };

  (tasks || []).forEach((task) => {
    const owner =
      byEmail.get(norm(task.assigned_to_email)) || byName.get(norm(task.assigned_to)) || null;
    if (!owner) return; // not on a manager's own calendar
    if (task.status === "completed") return; // nothing left to schedule
    // A task does not need a date: undated ones come through with an empty date
    // so the task list can show them until someone drops them on a day.
    const date = isoDay(task.due_date);
    const undated = !isIsoDay(date);
    add({
      key: `task-${task.id}`,
      kind: "task",
      id: task.id,
      date: undated ? "" : date,
      undated,
      owner_name: owner.name,
      owner_email: owner.email,
      title: (task.title || "Task").trim(),
      notes: (task.description || task.notes || "").trim(),
      job: projectNames.get(task.project_id) || (task.project_name || "").trim(),
      detail: [task.project_name, task.priority ? `${task.priority} priority` : null]
        .filter(Boolean)
        .join(" · "),
      overdue: !undated && !!today && date < today,
    });
  });

  (meetingTasks || []).forEach((entry) => {
    const owner = byName.get(norm(entry.assignee)) || null;
    if (!owner) return;
    if (entry.completed) return;
    const date = isoDay(entry.date);
    if (!isIsoDay(date)) return;
    add({
      key: `meeting-task-${entry.id}`,
      kind: "meeting_task",
      id: entry.id,
      date,
      undated: false,
      owner_name: owner.name,
      owner_email: owner.email,
      title: (entry.task || "Calendar entry").trim(),
      notes: "",
      detail: entry.source === "meeting" ? "Morning meeting" : "",
      overdue: !!today && date < today,
    });
  });

  // A project card's checklist task, owned by whoever it is assigned to on that
  // project. Its date is the task's own due date on that project; with none, it
  // waits in the list like any other undated task.
  (checklistItems || []).forEach((item) => {
    const owner =
      byEmail.get(norm(item.assigned_to_email)) || byName.get(norm(item.assigned_to)) || null;
    if (!owner) return;
    if (item.done) return; // checked off on the project, nothing left to schedule
    const date = isoDay(item.due_date);
    const undated = !isIsoDay(date);
    add({
      key: `checklist-${item.id}`,
      kind: "checklist",
      id: item.id,
      date: undated ? "" : date,
      undated,
      owner_name: owner.name,
      owner_email: owner.email,
      title: (item.text || "Checklist task").trim(),
      notes: (item.notes || "").trim(),
      job: projectNames.get(item.project_id) || "",
      detail: projectNames.get(item.project_id) || "",
      overdue: !undated && !!today && date < today,
    });
  });

  // Dated rows first (oldest to newest), then the undated ones waiting for a day.
  return rows.sort((a, b) => {
    if (!a.date && b.date) return 1;
    if (a.date && !b.date) return -1;
    return (
      a.date.localeCompare(b.date) ||
      a.owner_name.localeCompare(b.owner_name) ||
      a.title.localeCompare(b.title)
    );
  });
}