import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  buildManagerSchedule,
  isManagerEmployee,
  managerRoster,
} from '../../shared/managerSchedules.js';

// Aggregate of the current managers' own in-app calendars (dated calendar
// entries + assigned tasks with a due date).
// Access: signed-in managers and admins only. Records are read with the
// caller's own token, so existing record visibility (RLS) is never bypassed.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const employees = await base44.entities.Employee.list('-created_date', 500);

    const email = (user.email || '').trim().toLowerCase();
    const myCard = (employees || []).find(
      (employee) =>
        (employee?.user_email || '').trim().toLowerCase() === email ||
        (employee?.email || '').trim().toLowerCase() === email
    );
    const isAdmin = user.role === 'admin';
    if (!isAdmin && !isManagerEmployee(myCard)) {
      return Response.json({ error: 'Manager or admin access required' }, { status: 403 });
    }

    const managers = managerRoster(employees);
    if (managers.length === 0) {
      return Response.json({ managers: [], rows: [], today: shopDay(), generated_at: new Date().toISOString() });
    }

    // Bounded reads with the caller's token — same visibility the Calendar page has.
    const [taskPage, meetingTaskPage, checklistPage] = await Promise.all([
      base44.entities.Task.filter({}, { sort: '-created_date', limit: 500 }),
      base44.entities.MeetingTask.filter({}, { sort: '-date', limit: 500 }),
      base44.entities.ProjectChecklistItem.filter({}, { sort: '-created_date', limit: 1000 }),
    ]);

    // Only rows someone is assigned to can reach a manager's schedule.
    const checklistItems = (checklistPage?.items || []).filter(
      (item) => item?.assigned_to || item?.assigned_to_email
    );

    // Just the projects those rows belong to, for the name under each task.
    const projectIds = [...new Set(checklistItems.map((item) => item.project_id).filter(Boolean))];
    const projectPage = projectIds.length
      ? await base44.entities.Project.filter({ id: { $in: projectIds } }, { limit: 500 })
      : null;

    const today = shopDay();
    const rows = buildManagerSchedule({
      managers,
      tasks: taskPage?.items || [],
      meetingTasks: meetingTaskPage?.items || [],
      checklistItems,
      projects: projectPage?.items || [],
      today,
    });

    const counts = new Map();
    rows.forEach((row) => counts.set(row.owner_name, (counts.get(row.owner_name) || 0) + 1));

    return Response.json({
      managers: managers.map((manager) => ({
        name: manager.name,
        email: manager.email,
        count: counts.get(manager.name) || 0,
      })),
      rows,
      today,
      generated_at: new Date().toISOString(),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

// Shop-local date (America/Denver) so an evening look at the tab does not roll
// the schedule over to tomorrow.
function shopDay() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Denver',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}