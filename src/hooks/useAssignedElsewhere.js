import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

const clean = (value) => (typeof value === "string" ? value.trim() : "");

/**
 * The tasks assigned to this person that live outside the Task entity: morning
 * meeting / calendar tasks, project checklist tasks and onsite photo tasks. They
 * are read here so the Tasks page can show everything assigned to someone in one
 * list, whichever screen it was assigned from.
 */
async function loadAssignedElsewhere(user) {
  const email = clean(user?.email);
  const name = clean(user?.full_name);
  if (!email && !name) return [];

  const [meetingRows, emailRows, nameRows, photoResult] = await Promise.all([
    base44.entities.MeetingTask.filter({ completed: { $ne: true } }, "-date", 200).catch(() => []),
    email
      ? base44.entities.ProjectChecklistItem
          .filter({ done: { $ne: true }, assigned_to_email: email }, "-updated_date", 100)
          .catch(() => [])
      : [],
    name
      ? base44.entities.ProjectChecklistItem
          .filter({ done: { $ne: true }, assigned_to: name }, "-updated_date", 100)
          .catch(() => [])
      : [],
    base44.functions.invoke("roomOnsiteImages", { action: "my_photo_tasks" }).catch(() => null),
  ]);

  const items = [];

  // Meeting tasks carry a name (some older ones an email), never an id.
  const lowerName = name.toLowerCase();
  const lowerEmail = email.toLowerCase();
  (meetingRows || [])
    .filter((row) => {
      const who = clean(row.assignee).toLowerCase();
      return who && (who === lowerName || who === lowerEmail);
    })
    .forEach((row) => {
      items.push({
        key: `meeting:${row.id}`,
        source: "meeting",
        id: row.id,
        title: row.task || "Meeting task",
        subtitle: "Morning meeting task",
        date: row.date || "",
      });
    });

  const seen = new Set();
  const checklist = [...(emailRows || []), ...(nameRows || [])].filter((row) => {
    if (!row?.id || seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });

  if (checklist.length) {
    const projectIds = [...new Set(checklist.map((row) => row.project_id).filter(Boolean))].slice(0, 100);
    const projects = projectIds.length
      ? await base44.entities.Project
          .filter({ id: { $in: projectIds } }, "-updated_date", 100)
          .catch(() => [])
      : [];
    const nameById = new Map((projects || []).map((project) => [project.id, project.project_name]));
    checklist.forEach((row) => {
      items.push({
        key: `checklist:${row.id}`,
        source: "checklist",
        id: row.id,
        title: row.text || "Project task",
        subtitle: nameById.get(row.project_id) || "Project task",
        projectId: row.project_id || "",
        date: row.due_date || "",
      });
    });
  }

  (photoResult?.data?.tasks || []).forEach((row) => {
    items.push({
      key: `photo:${row.id}`,
      source: "photo",
      id: row.id,
      photoId: row.photo_id,
      title: row.text || "Jobsite photo task",
      subtitle: [row.project_name, row.room_name].filter(Boolean).join(" · ") || "Jobsite photo",
      projectId: row.project_id || "",
    });
  });

  return items;
}

/** Marks one of those tasks done on its own record, so every screen agrees. */
export async function completeAssignedElsewhere(item, user) {
  if (item.source === "meeting") {
    await base44.entities.MeetingTask.update(item.id, { completed: true });
    return;
  }
  if (item.source === "checklist") {
    await base44.entities.ProjectChecklistItem.update(item.id, {
      done: true,
      done_by: user?.full_name || user?.email || "",
      done_at: new Date().toISOString(),
    });
    return;
  }
  if (item.source === "photo") {
    const { data } = await base44.functions.invoke("roomOnsiteImages", {
      action: "toggle_photo_task",
      photo_id: item.photoId,
      annotation_id: item.id,
      done: true,
    });
    if (data?.error) throw new Error(data.error);
  }
}

export default function useAssignedElsewhere(user) {
  return useQuery({
    queryKey: ["assignedElsewhere", clean(user?.email), clean(user?.full_name)],
    enabled: !!clean(user?.email),
    queryFn: () => loadAssignedElsewhere(user),
    staleTime: 30 * 1000,
  });
}