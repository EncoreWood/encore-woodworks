import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { syncImageTaskCompletion } from "@/lib/imageTaskSync";

/**
 * Marking a picture task done, or reopening it. The photo's own annotation is kept
 * in step, so the tag on the picture reads the same as the task.
 */
export default function useTaskCompletion(task, user) {
  const client = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const done = task?.status === "completed";

  const toggle = async () => {
    if (!task?.id || saving) return;
    setSaving(true);
    setError("");
    try {
      await syncImageTaskCompletion(task, !done);
      await base44.entities.Task.update(task.id, {
        status: done ? "todo" : "completed",
        completed_at: done ? "" : new Date().toISOString(),
        completed_by: done ? "" : user?.full_name || user?.email || "",
      });
      ["imageTask", "assignmentTasks", "assignedElsewhere", "openImageTasks", "roomOnsitePhotoNotes", "roomOnsitePhotoOverlay"].forEach((key) =>
        client.invalidateQueries({ queryKey: [key] })
      );
    } catch (err) {
      console.error("Picture task completion failed", err);
      setError(err?.response?.data?.error || err.message || "Could not update this task.");
    } finally {
      setSaving(false);
    }
  };

  return { done, saving, error, toggle };
}