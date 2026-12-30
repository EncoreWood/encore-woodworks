import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { assigneeEmail, normalizeEmail, sendStaffPush } from "../../shared/staffPush.ts";

// One push to the person a task landed on: a Task, a task on an onsite picture,
// a project checklist task or a meeting task. The record is re-read here so the
// push always describes what was actually saved.

const clean = (value) => (typeof value === "string" ? value.trim() : "");
const text = (value, max) => clean(value).slice(0, max);

const emailOf = (value) => {
  if (typeof value === "string") return normalizeEmail(value);
  if (value && typeof value === "object") return normalizeEmail(value.email);
  return "";
};

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (user.role !== "admin") return Response.json({ error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const entityName = clean(body.entity);
    const recordId = clean(body.record_id);
    if (!entityName || !recordId) {
      return Response.json({ error: "entity and record_id are required" }, { status: 400 });
    }

    const entities = base44.asServiceRole.entities;
    const loaders = {
      Task: () => entities.Task.get(recordId),
      RoomPhotoNoteTask: () => entities.RoomPhotoNoteTask.get(recordId),
      ProjectChecklistItem: () => entities.ProjectChecklistItem.get(recordId),
      MeetingTask: () => entities.MeetingTask.get(recordId),
    };
    const load = loaders[entityName];
    if (!load) return Response.json({ error: "Unsupported entity" }, { status: 400 });

    const record = await load().catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!record) return Response.json({ sent: 0, reason: "record_not_found" });

    // A task on a picture is also written as a real Task. Its own record sends
    // that push, so the copy never sends a second one.
    if (entityName === "Task" && record.source_type === "image") {
      return Response.json({ sent: 0, reason: "picture_task" });
    }
    if (entityName === "RoomPhotoNoteTask" && record.kind !== "task") {
      return Response.json({ sent: 0, reason: "not_a_task" });
    }

    let email = "";
    let title = "";
    let where = "";
    let actionUrl = "";

    if (entityName === "Task") {
      email = await assigneeEmail(entities, { email: record.assigned_to_email, name: record.assigned_to });
      title = text(record.title, 200);
      where = text(record.project_name, 120) || text(record.room_name, 120);
      actionUrl = `/MyAssignments?task=${recordId}`;
    }

    if (entityName === "RoomPhotoNoteTask") {
      const assigneeId = clean(record.assignee_id);
      const staffRecord = assigneeId
        ? await entities.Employee.get(assigneeId).catch((e) => (e.status === 404 ? null : Promise.reject(e)))
        : null;
      email =
        normalizeEmail(staffRecord?.user_email || staffRecord?.email) ||
        (await assigneeEmail(entities, { email: "", name: record.assignee_name }));
      title = text(record.text, 200);
      where = [text(record.project_name, 80), text(record.room_name, 60)].filter(Boolean).join(" · ");
      actionUrl = clean(record.task_id) ? `/ImageTask?id=${clean(record.task_id)}` : "/MyAssignments";
    }

    if (entityName === "ProjectChecklistItem") {
      email = await assigneeEmail(entities, { email: record.assigned_to_email, name: record.assigned_to });
      title = text(record.text, 200);
      const projectId = clean(record.project_id);
      const project = projectId
        ? await entities.Project.get(projectId).catch((e) => (e.status === 404 ? null : Promise.reject(e)))
        : null;
      where = text(project?.project_name, 120);
      actionUrl = projectId ? `/ProjectDetails?id=${projectId}` : "/MyAssignments";
    }

    if (entityName === "MeetingTask") {
      email = await assigneeEmail(entities, { email: "", name: record.assignee });
      title = text(record.task, 200);
      actionUrl = "/Calendar";
    }

    if (!email || !title) return Response.json({ sent: 0, reason: "no_assignee" });

    // Nobody is told about their own change: whoever assigned it is skipped.
    const actor =
      emailOf(record.assigned_by_email) || emailOf(record.created_by_email) || emailOf(record.created_by);

    const result = await sendStaffPush(entities, base44.asServiceRole.integrations.Core, {
      emails: [email],
      excludeEmail: actor,
      title: `New task: ${title}`,
      content: where || "Assigned to you",
      actionUrl,
    });

    return Response.json({ ...result, assignee: email, action_url: actionUrl });
  } catch (error) {
    if (error.status === 429) {
      const { headers } = error.originalError?.response ?? error.response ?? error;
      return Response.json(
        { error: error.message },
        { status: 429, headers: { "Retry-After": headers?.get?.("retry-after") ?? "60" } }
      );
    }
    return Response.json({ error: error.message }, { status: 500 });
  }
}