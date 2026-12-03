// Helpers for project stage checklists (stage templates + per-project answers).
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
  { value: "date", label: "Date picker" },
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
    case "date":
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

export function isReminderDue(task, project, item) {
  const date = reminderDate(task, project);
  if (!date || isTaskComplete(task, item)) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return date <= today;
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