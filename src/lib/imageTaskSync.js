import { base44 } from "@/api/base44Client";

/**
 * A picture task is stored twice: the annotation on the photo, and the Task on the
 * person's list. Checking the Task off here also checks the picture's own task off,
 * so the photo panel and the task list never disagree.
 */
export async function syncImageTaskCompletion(task, completed) {
  const photoTaskId = task?.annotation?.photo_task_id;
  if (!photoTaskId || task?.source_type !== "image" || !task?.room_file_id) return;
  await base44.functions.invoke("roomOnsiteImages", {
    action: "toggle_photo_task",
    photo_id: task.room_file_id,
    annotation_id: photoTaskId,
    done: !!completed,
  });
}