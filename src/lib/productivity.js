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

/* ---- Forms filled out ---- */

const FORM_SOURCES = [
  { key: "eod", label: "End of Day Review", emailField: "submitted_by_email", nameField: "submitted_by" },
  { key: "mistake", label: "Mistake Report", emailField: "submitted_by_email", nameField: "submitted_by" },
  { key: "wellDone", label: "Well Done", emailField: "from_email", nameField: "from" },
  { key: "struggle", label: "Struggle", emailField: "reported_by_email", nameField: "reported_by" },
];

/** A plain day ("2026-12-02") is read in shop time, not UTC. */
const parseStamp = (value) => {
  if (!value) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`)
    : new Date(value);
};

/** Every form one employee filled out, across the four report entities. */
export function formsForEmployee(records, employee) {
  if (!employee) return [];
  const email = (employee.email || employee.user_email || "").toLowerCase();
  const forms = [];

  FORM_SOURCES.forEach((source) => {
    (records[source.key] || []).forEach((record) => {
      const mine =
        (email && (record[source.emailField] || "").toLowerCase() === email) ||
        (!!employee.full_name && record[source.nameField] === employee.full_name);
      if (!mine) return;
      forms.push({
        id: `${source.key}-${record.id}`,
        key: source.key,
        label: source.label,
        project_name: record.project_name || "",
        stamp: parseStamp(record.date || record.submitted_at || record.created_date),
      });
    });
  });

  return forms;
}

export function formsInRange(forms, key) {
  return forms.filter((form) => withinRange(form.stamp, key));
}

export function formStats(forms, key) {
  const filled = formsInRange(forms, key);
  const count = (kind) => filled.filter((f) => f.key === kind).length;
  return {
    total: filled.length,
    eod: count("eod"),
    mistakes: count("mistake"),
    wellDones: count("wellDone"),
    struggles: count("struggle"),
  };
}

/* ---- Grade (A–F) ---- */

const GRADE_STEPS = [
  { grade: "A", min: 90 },
  { grade: "B", min: 80 },
  { grade: "C", min: 70 },
  { grade: "D", min: 60 },
  { grade: "F", min: 0 },
];

/** Weekdays from the start of the range through today — the daily-review expectation. */
function workdaysSince(start) {
  if (!start) return 0;
  const day = new Date(start);
  const today = startOfDay(new Date());
  let count = 0;
  while (day <= today) {
    const weekday = day.getDay();
    if (weekday !== 0 && weekday !== 6) count += 1;
    day.setDate(day.getDate() + 1);
  }
  return count;
}

/**
 * A–F grade from tasks checked off, End of Day reviews submitted and the daily
 * checklist ticked off. An area with nothing logged yet counts as neutral, so a
 * brand-new employee starts at an A until real activity moves the grade.
 */
export function gradeFor({
  tasksDone = 0,
  tasksOpen = 0,
  reviews = 0,
  checklistTicks = 0,
  key,
}) {
  // Tasks only count toward the grade when there is something to complete — an
  // employee with nothing assigned is graded on reviews and the checklist alone.
  const hasTasks = tasksDone + tasksOpen > 0;
  const taskRate = hasTasks ? tasksDone / (tasksDone + tasksOpen) : null;

  const expectedReviews = key === "all" ? 0 : Math.max(workdaysSince(rangeStart(key)), 1);
  // Nothing submitted yet is neutral, not a zero — grading just started, so an
  // employee with no End of Day reviews on record still starts at an A.
  const reviewRate = reviews > 0 ? (expectedReviews ? Math.min(reviews / expectedReviews, 1) : 1) : null;

  const checklistRate = reviews > 0 ? checklistTicks / (reviews * 3) : null;

  // Only the parts that actually apply are weighted, then renormalised, so a
  // missing task load can neither help nor hurt the grade.
  const parts = [];
  if (taskRate !== null) parts.push({ weight: 0.4, rate: taskRate });
  parts.push({ weight: 0.3, rate: reviewRate ?? 1 });
  parts.push({ weight: 0.3, rate: checklistRate ?? 1 });

  const totalWeight = parts.reduce((sum, part) => sum + part.weight, 0);
  const weighted = parts.reduce((sum, part) => sum + part.weight * part.rate, 0);
  const score = Math.round((100 * weighted) / totalWeight);
  const grade = GRADE_STEPS.find((step) => score >= step.min)?.grade || "F";
  return { grade, score };
}

/* ---- End of Day daily checklist ---- */

/** Every End of Day Review one employee submitted. */
export function eodReviewsForEmployee(reviews, employee) {
  if (!employee) return [];
  const email = (employee.email || employee.user_email || "").toLowerCase();
  return reviews.filter(
    (r) =>
      (email && (r.submitted_by_email || "").toLowerCase() === email) ||
      (!!employee.full_name && r.submitted_by === employee.full_name)
  );
}

/** How many reviews in the range ticked each daily habit. */
export function checklistStats(reviews, key) {
  const inRange = reviews.filter((r) =>
    withinRange(parseStamp(r.date || r.submitted_at || r.created_date), key)
  );
  const count = (field) => inRange.filter((r) => !!r[field]).length;
  return {
    reviews: inRange.length,
    lean: count("lean_improvement_time"),
    productive: count("stayed_productive"),
    clean: count("area_clean"),
  };
}

/* ---- Mistakes from the Mistake Report ---- */

/** Mistake reports an employee submitted, newest first. */
export function mistakesForEmployee(reports, employee) {
  if (!employee) return [];
  const email = (employee.email || employee.user_email || "").toLowerCase();
  return reports.filter(
    (r) =>
      (email && (r.submitted_by_email || "").toLowerCase() === email) ||
      (!!employee.full_name && r.submitted_by === employee.full_name)
  );
}

export function mistakesInRange(reports, key) {
  return reports
    .filter((r) => withinRange(parseStamp(r.date || r.created_date), key))
    .sort(
      (a, b) =>
        (parseStamp(b.date || b.created_date) || 0) -
        (parseStamp(a.date || a.created_date) || 0)
    );
}