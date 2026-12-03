import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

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

/** The checked-off rows for one project. */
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

/** Check or uncheck a task for a project, creating its row on first check. */
export function useToggleChecklistTask(projectId) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return async ({ stage, task, item, nextDone }) => {
    const who = user?.full_name || user?.email || "";
    if (item) {
      await base44.entities.ProjectChecklistItem.update(item.id, {
        done: nextDone,
        done_by: nextDone ? who : "",
        done_at: nextDone ? new Date().toISOString() : "",
      });
    } else if (nextDone) {
      await base44.entities.ProjectChecklistItem.create({
        project_id: projectId,
        stage_id: stage.id,
        task_key: task.id,
        text: task.text,
        done: true,
        done_by: who,
        done_at: new Date().toISOString(),
      });
    }
    queryClient.invalidateQueries({ queryKey: ["checklistItems", projectId] });
  };
}