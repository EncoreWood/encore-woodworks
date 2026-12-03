// Helpers for project stage checklists (stage templates + per-project check marks).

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

export function isTaskDone(items, stageId, taskKey) {
  return !!findChecklistItem(items, stageId, taskKey)?.done;
}

export function stageProgress(stage, items) {
  const tasks = stage?.tasks || [];
  const done = tasks.filter((t) => isTaskDone(items, stage.id, t.id)).length;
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