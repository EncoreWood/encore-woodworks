// Helpers for project stage checklists (stage templates + per-project answers).
import { format } from "date-fns";
import { parseDate } from "@/lib/parseDate";

export const PROJECT_STATUS_OPTIONS = [
  { value: "inquiry", label: "Inquiry" },
  { value: "side_projects", label: "Side Projects" },
  { value: "quoted", label: "Quoted" },
  { value: "likely_approved", label: "Likely to Be Approved" },
  { value: "approved", label: "Approved" },
  { value: "in_design", label: "In Design" },
  { value: "in_production", label: "In Production" },
  { value: "ready_for_install", label: "Ready for Install" },
  { value: "installing", label: "Installing" },
  { value: "completed", label: "Completed" },
  { value: "on_hold", label: "On Hold" },
];

export const TASK_TYPES = [
  { value: "check", label: "Checkbox" },
  { value: "dropdown", label: "Dropdown" },
  { value: "text", label: "Custom text" },
  { value: "note", label: "Note" },
  { value: "file", label: "File attachment" },
];

export const taskTypeLabel = (type) =>
  TASK_TYPES.find((t) => t.value === type)?.label || "Checkbox";

export const statusLabel = (key) =>
  PROJECT_STATUS_OPTIONS.find((o) => o.value === key)?.label || key;

export const sortStages = (stages = []) =>
  [...stages].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

/** The stage tied to a project's current status, if any. */
export function stageForStatus(stages, status) {
  if (!status) return null;
  return (stages || []).find((s) => s.status_key === status) || null;
}

/** The saved row for one template task on one project, if it exists. */
export function findChecklistItem(items, stageId, taskKey) {
  return (items || []).find(
    (i) => i.stage_id === stageId && i.task_key === taskKey
  );
}

/** A task is complete when its own answer is filled in (or all its sub-tasks are checked). */
export function isTaskComplete(task, item) {
  if (!item) return false;
  const subtasks = task?.subtasks || [];
  if (subtasks.length > 0) {
    const done = item.subtasks_done || [];
    return subtasks.every((s) => done.includes(s.id));
  }
  switch (task?.type) {
    case "dropdown":
    case "text":
    case "note":
      return !!String(item.value || "").trim();
    case "file":
      return (item.files || []).length > 0;
    default:
      return !!item.done;
  }
}

export function isTaskDone(items, stage, task) {
  return isTaskComplete(task, findChecklistItem(items, stage.id, task.id));
}

/** Date the task's reminder comes up (project due date minus the task's lead days). */
export function reminderDate(task, project) {
  const days = Number(task?.reminder_days);
  if (!days || !project?.estimated_completion) return null;
  const due = parseDate(project.estimated_completion);
  if (!due) return null;
  due.setDate(due.getDate() - days);
  return due;
}

const startOfDay = (value) => {
  const d = new Date(value);
  d.setHours(0, 0, 0, 0);
  return d;
};

/** When this task is due on this project: its own date, else the template's lead time. */
export function dueDateFor(task, project, item) {
  if (item?.due_date) return parseDate(item.due_date);
  return reminderDate(task, project);
}

export const formatShortDate = (value) => {
  if (!value) return "";
  const d = value instanceof Date ? value : parseDate(value);
  return isNaN(d) ? "" : format(d, "MMM d");
};

/** "14:30" → "2:30 PM" — the time of day a task is scheduled for. */
export const formatTime = (value) => {
  if (!value) return "";
  const [h, m] = String(value).split(":").map(Number);
  if (isNaN(h)) return "";
  const d = new Date();
  d.setHours(h, m || 0, 0, 0);
  return format(d, "h:mm a");
};

/**
 * Where a task stands against its due date.
 * state: none | later | soon | today | overdue | done
 */
export function dueState(task, project, item) {
  if (isTaskComplete(task, item)) return { state: "done", due: null, days: null };
  const due = dueDateFor(task, project, item);
  if (!due || isNaN(due)) return { state: "none", due: null, days: null };
  const days = Math.round((startOfDay(due) - startOfDay(new Date())) / 86400000);
  if (days < 0) return { state: "overdue", due, days };
  if (days === 0) return { state: "today", due, days };
  if (days <= 2) return { state: "soon", due, days };
  return { state: "later", due, days };
}

export const isTaskUrgent = (state) =>
  state === "overdue" || state === "today" || state === "soon";

/** How many of a stage's tasks are past due on this project. */
export function overdueCount(stage, items, project) {
  return (stage?.tasks || []).filter((task) => {
    const item = findChecklistItem(items, stage.id, task.id);
    return dueState(task, project, item).state === "overdue";
  }).length;
}

export function stageProgress(stage, items) {
  const tasks = stage?.tasks || [];
  const done = tasks.filter((t) => isTaskDone(items, stage, t)).length;
  const total = tasks.length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

export function checklistProgress(stages, items) {
  let done = 0;
  let total = 0;
  (stages || []).forEach((stage) => {
    const p = stageProgress(stage, items);
    done += p.done;
    total += p.total;
  });
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}