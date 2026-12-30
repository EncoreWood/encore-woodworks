import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { normalizeEmail, pushAudience, pushToPerson } from "../../shared/staffPush.ts";
import { formatClock12, parseClock, shopInstant, shopNow, shortDay } from "../../shared/pushReminders.ts";

// Scheduled reminders, in shop time (America/Denver):
//   • 7:00 AM on the day of an event, and again 30 minutes before it starts.
//   • 7:00 AM on a task's due date, plus a daily overdue nudge until it is done.
// Every push is keyed in PushReminderLog, so a reminder is never sent twice.

const clean = (value) => (typeof value === "string" ? value.trim() : "");
const text = (value, max) => clean(value).slice(0, max);
const rows = (result) => (Array.isArray(result) ? result : result?.items || []);

const MORNING_START = 7 * 60; // 7:00 AM
const MORNING_END = 7 * 60 + 15; // the next two 5-minute runs retry a missed morning
const SOON_MINUTES = 30;
const OVERDUE_PER_PERSON = 5;

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (user.role !== "admin") return Response.json({ error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const force = body?.force === true;
    const dryRun = body?.dry_run === true;

    const now = new Date();
    const shop = shopNow(now);
    const day = shop.date;
    const morning = force || (shop.minutesOfDay >= MORNING_START && shop.minutesOfDay < MORNING_END);

    const entities = base44.asServiceRole.entities;
    const core = base44.asServiceRole.integrations.Core;

    const [sentRes, audience] = await Promise.all([
      entities.PushReminderLog.filter({ sent_date: day }).catch(() => []),
      pushAudience(entities),
    ]);
    const sentKeys = new Set(rows(sentRes).map((row) => clean(row.key)).filter(Boolean));

    const emailForName = (name) => {
      const wanted = clean(name).toLowerCase();
      if (!wanted) return "";
      for (const [email, staffName] of audience.staff) {
        if (clean(staffName).toLowerCase() === wanted) return email;
      }
      return "";
    };
    const people = (names) =>
      (Array.isArray(names) ? names : [])
        .map((name) => emailForName(typeof name === "string" ? name : name?.name || name?.email))
        .filter(Boolean);

    const plan = [];
    const addReminder = ({ emails, kind, entity, recordId, title, content, actionUrl }) => {
      for (const email of [...new Set((emails || []).map(normalizeEmail).filter(Boolean))]) {
        plan.push({
          key: `${kind}:${entity}:${recordId}:${email}:${day}`,
          kind,
          entity,
          recordId,
          email,
          title: text(title, 120),
          content: text(content, 180),
          actionUrl,
        });
      }
    };

    // ---- Events on today's calendar --------------------------------------
    const [meetings, installs, deliveries, cleanings] = await Promise.all([
      entities.GeneralMeeting.filter({ date: day }).catch(() => []),
      entities.InstallAppointment.filter({ date: day }).catch(() => []),
      entities.DeliveryAppointment.filter({ date: day }).catch(() => []),
      entities.BathroomCleaning.filter({ date: day }).catch(() => []),
    ]);

    const events = [
      ...rows(meetings).map((record) => ({
        entity: "GeneralMeeting",
        recordId: record.id,
        name: text(record.title, 80) || "Event",
        time: parseClock(record.time),
        where: text(record.location, 80),
        emails: [
          ...(Array.isArray(record.invitee_emails) ? record.invitee_emails : []),
          clean(record.owner_email),
          ...people(record.attendees),
        ],
        cancelled: /cancel/i.test(clean(record.status)),
      })),
      ...rows(installs).map((record) => ({
        entity: "InstallAppointment",
        recordId: record.id,
        name: `${text(record.project_name, 60) || "Project"} install`,
        time: parseClock(record.time),
        where: text(record.address, 80),
        emails: people(record.crew),
        cancelled: /cancel/i.test(clean(record.status)),
      })),
      ...rows(deliveries).map((record) => ({
        entity: "DeliveryAppointment",
        recordId: record.id,
        name: `${text(record.project_name, 60) || "Project"} delivery`,
        time: parseClock(record.time),
        where: text(record.address, 80),
        emails: people([record.driver]),
        cancelled: /cancel/i.test(clean(record.status)),
      })),
      ...rows(cleanings).map((record) => ({
        entity: "BathroomCleaning",
        recordId: record.id,
        name: "Bathroom cleaning",
        time: null,
        where: "",
        emails: people(record.assigned_to),
        cancelled: false,
      })),
    ];

    for (const event of events) {
      if (event.cancelled) continue;

      if (morning) {
        addReminder({
          emails: event.emails,
          kind: "event_day",
          entity: event.entity,
          recordId: event.recordId,
          title: `Today: ${event.name}${event.time ? ` at ${formatClock12(event.time.minutesOfDay)}` : ""}`,
          content: event.where || "All day",
          actionUrl: "/Calendar",
        });
      }

      if (event.time) {
        const start = shopInstant(day, event.time.minutesOfDay);
        const minutesOut = start === null ? null : (start - now.getTime()) / 60000;
        if (minutesOut !== null && minutesOut > 0 && minutesOut <= SOON_MINUTES) {
          addReminder({
            emails: event.emails,
            kind: "event_soon",
            entity: event.entity,
            recordId: event.recordId,
            title: `Starts in 30 min: ${event.name}`,
            content: [formatClock12(event.time.minutesOfDay), event.where].filter(Boolean).join(" · "),
            actionUrl: "/Calendar",
          });
        }
      }
    }

    // ---- Tasks due today, and tasks past due ------------------------------
    if (morning) {
      const [dueTasks, overdueTasks, dueMeetingTasks, overdueMeetingTasks, dueChecklist, overdueChecklist] =
        await Promise.all([
          entities.Task.filter({ due_date: day, status: { $ne: "completed" } }, { limit: 300 }).catch(() => []),
          entities.Task.filter(
            { due_date: { $lt: day }, status: { $ne: "completed" } },
            { sort: "-due_date", limit: 300 }
          ).catch(() => []),
          entities.MeetingTask.filter({ date: day, completed: { $ne: true } }, { limit: 300 }).catch(() => []),
          entities.MeetingTask.filter(
            { date: { $lt: day }, completed: { $ne: true } },
            { sort: "-date", limit: 300 }
          ).catch(() => []),
          entities.ProjectChecklistItem.filter({ due_date: day, done: { $ne: true } }, { limit: 300 }).catch(
            () => []
          ),
          entities.ProjectChecklistItem.filter(
            { due_date: { $lt: day }, done: { $ne: true } },
            { sort: "-due_date", limit: 300 }
          ).catch(() => []),
        ]);

      const checklistRows = [...rows(dueChecklist), ...rows(overdueChecklist)];
      const projectIds = [...new Set(checklistRows.map((row) => clean(row.project_id)).filter(Boolean))];
      const projects = projectIds.length
        ? rows(await entities.Project.filter({ id: { $in: projectIds } }).catch(() => []))
        : [];
      const projectNames = new Map(projects.map((project) => [project.id, clean(project.project_name)]));

      const dueNow = [];
      const pastDue = [];

      const taskAssignee = (record) => normalizeEmail(record.assigned_to_email) || emailForName(record.assigned_to);

      for (const task of rows(dueTasks)) {
        const email = taskAssignee(task);
        if (!email) continue;
        dueNow.push({
          entity: "Task",
          recordId: task.id,
          email,
          title: text(task.title, 90),
          content: text(task.project_name, 80) || text(task.room_name, 80) || "Assigned to you",
          actionUrl: `/MyAssignments?task=${task.id}`,
        });
      }

      for (const task of rows(overdueTasks)) {
        const email = taskAssignee(task);
        if (!email || !clean(task.due_date)) continue;
        pastDue.push({
          entity: "Task",
          recordId: task.id,
          email,
          due: clean(task.due_date),
          title: text(task.title, 90),
          content: [`was due ${shortDay(task.due_date)}`, text(task.project_name, 60)].filter(Boolean).join(" · "),
          actionUrl: `/MyAssignments?task=${task.id}`,
        });
      }

      const meetingAssignee = (record) =>
        emailForName(record.assignee) || (record.is_personal ? normalizeEmail(record.owner_email) : "");

      for (const task of rows(dueMeetingTasks)) {
        const email = meetingAssignee(task);
        if (!email) continue;
        dueNow.push({
          entity: "MeetingTask",
          recordId: task.id,
          email,
          title: text(task.task, 90),
          content: "On today's calendar",
          actionUrl: "/Calendar",
        });
      }

      for (const task of rows(overdueMeetingTasks)) {
        const email = meetingAssignee(task);
        if (!email) continue;
        pastDue.push({
          entity: "MeetingTask",
          recordId: task.id,
          email,
          due: clean(task.date),
          title: text(task.task, 90),
          content: `was due ${shortDay(task.date)}`,
          actionUrl: "/Calendar",
        });
      }

      for (const item of rows(dueChecklist)) {
        const email = taskAssignee(item);
        if (!email) continue;
        dueNow.push({
          entity: "ProjectChecklistItem",
          recordId: item.id,
          email,
          title: text(item.text, 90),
          content: projectNames.get(clean(item.project_id)) || "Project task",
          actionUrl: clean(item.project_id) ? `/ProjectDetails?id=${clean(item.project_id)}` : "/MyAssignments",
        });
      }

      for (const item of rows(overdueChecklist)) {
        const email = taskAssignee(item);
        // A task with no due date of its own follows its stage's lead time.
        if (!email || !clean(item.due_date)) continue;
        pastDue.push({
          entity: "ProjectChecklistItem",
          recordId: item.id,
          email,
          due: clean(item.due_date),
          title: text(item.text, 90),
          content: [`was due ${shortDay(item.due_date)}`, projectNames.get(clean(item.project_id))]
            .filter(Boolean)
            .join(" · "),
          actionUrl: clean(item.project_id) ? `/ProjectDetails?id=${clean(item.project_id)}` : "/MyAssignments",
        });
      }

      for (const item of dueNow) {
        addReminder({ ...item, emails: [item.email], kind: "task_due", title: `Due today: ${item.title}` });
      }

      // Most recently due first, then a cap per person so a long backlog can't
      // turn into a burst of pushes. The rest are rolled into one line.
      const byPerson = new Map();
      for (const item of pastDue.sort((a, b) => (b.due || "").localeCompare(a.due || ""))) {
        const bucket = byPerson.get(item.email) || [];
        bucket.push(item);
        byPerson.set(item.email, bucket);
      }
      for (const [email, items] of byPerson) {
        for (const item of items.slice(0, OVERDUE_PER_PERSON)) {
          addReminder({ ...item, emails: [email], kind: "task_overdue", title: `Overdue: ${item.title}` });
        }
        const rest = items.slice(OVERDUE_PER_PERSON);
        if (rest.length > 0) {
          addReminder({
            emails: [email],
            kind: "task_overdue",
            entity: rest[0].entity,
            recordId: "summary",
            title: `Overdue: ${rest.length} more ${rest.length === 1 ? "task" : "tasks"}`,
            content: "Past due and still open",
            actionUrl: "/MyAssignments",
          });
        }
      }
    }

    // ---- Send, once per key ----------------------------------------------
    const result = { sent: 0, duplicates: 0, not_pushable: 0, failed: 0 };
    const logs = [];
    const preview = [];

    for (const reminder of plan) {
      if (sentKeys.has(reminder.key)) {
        result.duplicates += 1;
        continue;
      }
      if (dryRun) {
        preview.push(reminder);
        continue;
      }
      try {
        const delivered = await pushToPerson(audience, core, {
          email: reminder.email,
          title: reminder.title,
          content: reminder.content,
          actionUrl: reminder.actionUrl,
        });
        if (!delivered) {
          result.not_pushable += 1;
          continue;
        }
        logs.push({
          key: reminder.key,
          kind: reminder.kind,
          entity_name: reminder.entity,
          record_id: reminder.recordId,
          user_email: reminder.email,
          title: reminder.title,
          sent_date: day,
          sent_at: new Date().toISOString(),
        });
        result.sent += 1;
      } catch (error) {
        result.failed += 1;
      }
    }

    if (logs.length > 0) await entities.PushReminderLog.bulkCreate(logs).catch(() => null);

    return Response.json({
      shop_time: shop,
      morning_window: morning,
      dry_run: dryRun,
      planned: plan.length,
      ...result,
      reminders: dryRun ? preview.slice(0, 25) : undefined,
    });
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