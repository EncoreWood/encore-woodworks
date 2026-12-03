import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { isTaskComplete } from "@/lib/projectChecklists";

/** All active checklist stage templates (shared by every project). */
export function useChecklistStages() {
  return useQuery({
    queryKey: ["checklistStages"],
    queryFn: async () => {
      const stages = await base44.entities.ChecklistStage.list("sort_order", 200);
      return (stages || []).filter((s) => s.active !== false);
    },
  });
}

/** The saved rows for one project. */
export function useProjectChecklistItems(projectId) {
  return useQuery({
    queryKey: ["checklistItems", projectId],
    enabled: !!projectId,
    queryFn: async () => {
      const page = await base44.entities.ProjectChecklistItem.filter(
        { project_id: projectId },
        { limit: 500 }
      );
      return Array.isArray(page) ? page : page.items || [];
    },
  });
}

/** Every project's saved rows in one request — used by the project board cards. */
export function useBoardChecklistItems() {
  return useQuery({
    queryKey: ["checklistItems", "board"],
    queryFn: async () => {
      const page = await base44.entities.ProjectChecklistItem.filter({}, { limit: 2000 });
      return Array.isArray(page) ? page : page.items || [];
    },
  });
}

/**
 * Save an answer for one task on one project. Creates the row on first answer,
 * then stamps who/when once the task becomes complete.
 */
export function useSaveChecklistTask(projectId) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return async ({ stage, task, item, patch }) => {
    const who = user?.full_name || user?.email || "";
    const merged = { ...(item || {}), ...patch };
    const complete = isTaskComplete(task, merged);

    const payload = {
      project_id: projectId,
      stage_id: stage.id,
      task_key: task.id,
      text: task.text,
      done: complete,
      value: merged.value || "",
      files: merged.files || [],
      subtasks_done: merged.subtasks_done || [],
      due_date: merged.due_date || "",
      done_by: complete ? item?.done_by || who : "",
      done_at: complete ? item?.done_at || new Date().toISOString() : "",
    };

    if (item) {
      await base44.entities.ProjectChecklistItem.update(item.id, payload);
    } else {
      await base44.entities.ProjectChecklistItem.create(payload);
    }
    queryClient.invalidateQueries({ queryKey: ["checklistItems"] });
  };
}