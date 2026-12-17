import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

const clean = (value) => (typeof value === "string" ? value.trim() : "");

/**
 * The tasks assigned to this person that live outside the Task entity: morning
 * meeting / calendar tasks and project checklist tasks. They are read here so the
 * Tasks page can show everything assigned to someone in one list, whichever
 * screen it was assigned from. Picture tasks are not read here — an assigned one
 * is written as a real Task record, so it shows up on its own.
 */
async function loadAssignedElsewhere(user, everyone = false) {
  const email = clean(user?.email);
  const name = clean(user?.full_name);
  // "Everyone" is only ever the admin overview on the Tasks page. The personal
  // read (the tab badge) stays this person's own work.
  const isAdmin = everyone && user?.role === "admin";
  if (!email && !name) return [];

  const [meetingRows, emailRows, nameRows, allChecklist] = await Promise.all([
    base44.entities.MeetingTask.filter({ completed: { $ne: true } }, "-date", 200).catch(() => []),
    !isAdmin && email
      ? base44.entities.ProjectChecklistItem
          .filter({ done: { $ne: true }, assigned_to_email: email }, "-updated_date", 100)
          .catch(() => [])
      : [],
    !isAdmin && name
      ? base44.entities.ProjectChecklistItem
          .filter({ done: { $ne: true }, assigned_to: name }, "-updated_date", 100)
          .catch(() => [])
      : [],
    isAdmin
      ? base44.entities.ProjectChecklistItem
          .filter({ done: { $ne: true } }, "-updated_date", 300)
          .catch(() => [])
      : [],
  ]);

  const items = [];

  // Meeting tasks carry a name (some older ones an email), never an id. An admin
  // sees every assigned one; everyone else only the ones carrying their name.
  const lowerName = name.toLowerCase();
  const lowerEmail = email.toLowerCase();
  (meetingRows || [])
    .filter((row) => {
      const who = clean(row.assignee).toLowerCase();
      if (!who) return false;
      return isAdmin || who === lowerName || who === lowerEmail;
    })
    .forEach((row) => {
      items.push({
        key: `meeting:${row.id}`,
        source: "meeting",
        id: row.id,
        title: row.task || "Meeting task",
        subtitle: "Morning meeting task",
        date: row.date || "",
        assignee: clean(row.assignee),
      });
    });

  const seen = new Set();
  const checklist = [
    ...(emailRows || []),
    ...(nameRows || []),
    ...(allChecklist || []).filter((row) => clean(row.assigned_to) || clean(row.assigned_to_email)),
  ].filter((row) => {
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
        assignee: clean(row.assigned_to) || clean(row.assigned_to_email),
      });
    });
  }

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
}

export default function useAssignedElsewhere(user, everyone = false) {
  const all = everyone && user?.role === "admin";
  return useQuery({
    queryKey: [
      "assignedElsewhere",
      clean(user?.email),
      clean(user?.full_name),
      all ? "all" : "mine",
    ],
    enabled: !!clean(user?.email),
    queryFn: () => loadAssignedElsewhere(user, everyone),
    staleTime: 30 * 1000,
  });
}