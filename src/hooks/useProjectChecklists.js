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

  return async ({ stage, task, item, patch, project }) => {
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
      extra_subtasks: merged.extra_subtasks || [],
      notes: merged.notes || "",
      assigned_to: merged.assigned_to || "",
      assigned_to_email: merged.assigned_to_email || "",
      // Whoever assigned it is never pushed a notification about their own action.
      assigned_by_email: merged.assigned_to_email ? user?.email || "" : "",
      due_date: merged.due_date || "",
      due_time: merged.due_time || "",
      meeting_date: merged.meeting_date || "",
      meeting_time: merged.meeting_time || "",
      meeting_note: merged.meeting_note || "",
      done_by: complete ? item?.done_by || who : "",
      done_at: complete ? item?.done_at || new Date().toISOString() : "",
    };

    if (item) {
      await base44.entities.ProjectChecklistItem.update(item.id, payload);
    } else {
      await base44.entities.ProjectChecklistItem.create(payload);
    }
    // A file attached to a task also belongs in the project's files, so it can be
    // found from the project card without hunting through the checklist.
    if (patch.files && project?.id) {
      const fresh = await base44.entities.Project.get(project.id);
      const existing = fresh?.files || [];
      const known = new Set(existing.map((f) => f.url || f.uri));
      const added = (patch.files || [])
        .filter((f) => f.uri && !known.has(f.uri))
        .map((f) => ({
          name: f.name,
          url: f.uri,
          tag: "checklist",
          uploaded_date: new Date().toISOString(),
        }));
      if (added.length > 0) {
        await base44.entities.Project.update(project.id, {
          files: [...existing, ...added],
        });
        queryClient.invalidateQueries({ queryKey: ["project", project.id] });
        queryClient.invalidateQueries({ queryKey: ["projects"] });
      }
    }

    queryClient.invalidateQueries({ queryKey: ["checklistItems"] });
  };
}