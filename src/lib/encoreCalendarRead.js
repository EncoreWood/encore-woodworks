import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  differenceInCalendarDays,
  format,
  isWithinInterval,
  startOfDay,
} from "date-fns";
import { base44 } from "@/api/base44Client";
import { parseDate } from "@/lib/parseDate";
import { holidayDates } from "@/lib/holidayRange";
import {
  computeRotatingPair,
  getRotationPool,
  getWeekMonday,
} from "@/components/dashboard/cleaningRotation";
import { matchesFilters } from "@/components/calendar/calendarFilters";

/* ---------------------------------------------------------------------------
 * Read-only view model for the Calendar Tester's "Current Encore" mode.
 *
 * The ordinary Calendar page (src/pages/Calendar.jsx) builds its day events
 * inline, next to its mutation handlers, so the tester cannot import that
 * builder without also dragging in create/edit/delete. This module keeps a
 * read-only copy of the same normalization and shares everything that is
 * already a pure helper: parseDate, holidayRange, cleaningRotation,
 * calendarFilters and calendarTones.
 *
 * The queries below use the exact same query keys and fetchers as Calendar, so
 * both pages share one in-memory React Query cache and read only the signed-in
 * viewer's own records under the existing entity permissions. Nothing in this
 * file writes, subscribes, seeds or syncs anything.
 * ------------------------------------------------------------------------- */

const STATUS_LABEL = {
  inquiry: "Inquiry",
  side_projects: "Side Project",
  quoted: "Quoted",
  approved: "Approved",
  in_design: "In Design",
  in_production: "In Production",
  ready_for_install: "Ready",
  installing: "Installing",
  completed: "Completed",
  on_hold: "On Hold",
};

const DAY_NAME_TO_OFFSET = { Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5 };

const parseLocalDate = (dateStr) => new Date(`${dateStr}T00:00:00`);

// "14:30" -> "2:30 PM"; the minutes feed chronological order and grid placement.
const clockLabel = (time) => {
  const [h, m] = String(time || "").split(":").map(Number);
  if (Number.isNaN(h)) return time || null;
  return `${h % 12 || 12}:${String(Number.isNaN(m) ? 0 : m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};

const clockMinutes = (time) => {
  const [h, m] = String(time || "").split(":").map(Number);
  if (Number.isNaN(h)) return null;
  return h * 60 + (Number.isNaN(m) ? 0 : m);
};

// Reversed or missing ranges would otherwise throw inside date-fns.
const within = (date, a, b) => {
  if (!a || !b) return false;
  const [start, end] = a <= b ? [a, b] : [b, a];
  return isWithinInterval(date, { start, end });
};

const spanDays = (a, b) => {
  if (!a || !b) return 1;
  const start = parseLocalDate(a);
  const end = parseLocalDate(b);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
  return Math.max(1, differenceInCalendarDays(end, start) + 1);
};

/* --------------------------------- sources -------------------------------- */

// Same keys and fetchers as Calendar, so a visit to either page warms the other.
export function useEncoreCalendarSources({ enabled = true } = {}) {
  const projects = useQuery({
    queryKey: ["projects"],
    queryFn: () => base44.entities.Project.list("-created_date"),
    enabled,
  });
  const presenters = useQuery({
    queryKey: ["presenters"],
    queryFn: () => base44.entities.MeetingPresenter.list(),
    enabled,
  });
  const designMeetings = useQuery({
    queryKey: ["designMeetings"],
    queryFn: () => base44.entities.DesignMeeting.list(),
    enabled,
  });
  const tasks = useQuery({
    queryKey: ["tasks"],
    queryFn: () => base44.entities.MeetingTask.list(),
    enabled,
  });
  const employees = useQuery({
    queryKey: ["employees"],
    queryFn: () => base44.entities.Employee.list(),
    enabled,
  });
  const bathroomCleanings = useQuery({
    queryKey: ["bathroomCleanings"],
    queryFn: () => base44.entities.BathroomCleaning.list(),
    enabled,
  });
  const vacations = useQuery({
    queryKey: ["vacations"],
    queryFn: () => base44.entities.Vacation.list(),
    enabled,
  });
  const timeOffEntries = useQuery({
    queryKey: ["timeOffEntries"],
    queryFn: () =>
      base44.entities.TimeEntry.filter({ entry_type: { $in: ["vacation", "sick", "pto"] } }),
    enabled,
  });
  const cleaningSchedules = useQuery({
    queryKey: ["cleaningSchedules"],
    queryFn: () => base44.entities.CleaningSchedule.list(),
    enabled,
  });
  const installAppointments = useQuery({
    queryKey: ["InstallAppointment"],
    queryFn: () => base44.entities.InstallAppointment.list("date", 500),
    enabled,
  });
  const deliveryAppointments = useQuery({
    queryKey: ["DeliveryAppointment"],
    queryFn: () => base44.entities.DeliveryAppointment.list("date", 500),
    enabled,
  });
  const assignedTasks = useQuery({
    queryKey: ["assignmentTasks"],
    queryFn: () => base44.entities.Task.list("-created_date", 200),
    enabled,
  });
  const generalMeetings = useQuery({
    queryKey: ["generalMeetings"],
    queryFn: () => base44.entities.GeneralMeeting.list("date", 500),
    enabled,
  });
  const companyHolidays = useQuery({
    queryKey: ["companyHolidays"],
    queryFn: () => base44.entities.CompanyHoliday.list("date", 500),
    enabled,
  });
  const timelineEvents = useQuery({
    queryKey: ["timelineEvents"],
    queryFn: () => base44.entities.TimelineEvent.list("sort_order", 500),
    enabled,
  });

  const all = [
    projects,
    presenters,
    designMeetings,
    tasks,
    employees,
    bathroomCleanings,
    vacations,
    timeOffEntries,
    cleaningSchedules,
    installAppointments,
    deliveryAppointments,
    assignedTasks,
    generalMeetings,
    companyHolidays,
    timelineEvents,
  ];

  // Stable identity so the tester's day builder only reruns when a source changes.
  const sources = useMemo(
    () => ({
      projects: projects.data ?? [],
      presenters: presenters.data ?? [],
      designMeetings: designMeetings.data ?? [],
      tasks: tasks.data ?? [],
      employees: employees.data ?? [],
      bathroomCleanings: bathroomCleanings.data ?? [],
      vacations: vacations.data ?? [],
      timeOffEntries: timeOffEntries.data ?? [],
      cleaningSchedules: cleaningSchedules.data ?? [],
      installAppointments: installAppointments.data ?? [],
      deliveryAppointments: deliveryAppointments.data ?? [],
      assignedTasks: assignedTasks.data ?? [],
      generalMeetings: generalMeetings.data ?? [],
      companyHolidays: companyHolidays.data ?? [],
      timelineEvents: timelineEvents.data ?? [],
    }),
    [
      projects.data,
      presenters.data,
      designMeetings.data,
      tasks.data,
      employees.data,
      bathroomCleanings.data,
      vacations.data,
      timeOffEntries.data,
      cleaningSchedules.data,
      installAppointments.data,
      deliveryAppointments.data,
      assignedTasks.data,
      generalMeetings.data,
      companyHolidays.data,
      timelineEvents.data,
    ]
  );

  return {
    sources,
    isLoading: enabled && all.some((query) => query.isPending),
    isError: all.some((query) => query.isError),
    error: all.find((query) => query.error)?.error ?? null,
    refetch: () => Promise.all(all.map((query) => query.refetch())),
  };
}

/* ------------------------------ day builder ------------------------------- */

// The same events the ordinary Calendar draws for one day, with the same
// visibility rules (archived/hidden projects, weekend opt-in, cancelled
// appointments, admin-vs-own assigned tasks) and the same dedupe.
export function buildEncoreDayEvents(date, sources, user) {
  const {
    projects = [],
    presenters = [],
    designMeetings = [],
    tasks = [],
    employees = [],
    bathroomCleanings = [],
    vacations = [],
    timeOffEntries = [],
    cleaningSchedules = [],
    installAppointments = [],
    deliveryAppointments = [],
    assignedTasks = [],
    generalMeetings = [],
    companyHolidays = [],
    timelineEvents = [],
  } = sources || {};

  const today = startOfDay(new Date());
  const dateStr = format(date, "yyyy-MM-dd");
  const isWeekend = date.getDay() === 0 || date.getDay() === 6;
  const archivedNames = new Set(employees.filter((e) => e.archived).map((e) => e.full_name));
  const calendarProjects = projects.filter((p) => p.show_on_calendar !== false);

  const isOverdue = (project) => {
    if (!project.estimated_completion) return false;
    if (project.status === "completed") return false;
    return parseLocalDate(project.estimated_completion) < today;
  };

  const spanningProjects = calendarProjects.filter((project) => {
    const start = project.start_date ? parseLocalDate(project.start_date) : null;
    const end = project.estimated_completion ? parseLocalDate(project.estimated_completion) : null;
    return within(date, start, end);
  });

  const installSpanning = calendarProjects.filter((project) => {
    const start = project.install_start_date ? parseLocalDate(project.install_start_date) : null;
    const end = project.install_end_date ? parseLocalDate(project.install_end_date) : null;
    return within(date, start, end);
  });

  const out = [];

  const presenter = presenters.find((p) => p.date === dateStr);
  if (presenter) {
    out.push({
      key: `presenter-${presenter.id}`,
      kind: "presenter",
      filterKeys: ["presenter"],
      category: "Meeting presenter",
      title: presenter.presenter_name || "Presenter",
      time: presenter.time ? clockLabel(presenter.time) : null,
      timeMinutes: presenter.time ? clockMinutes(presenter.time) : null,
    });
  }

  const seenProjects = new Set();
  [...spanningProjects, ...installSpanning].forEach((project) => {
    if (seenProjects.has(project.id)) return;
    seenProjects.add(project.id);
    if (isWeekend && !project.allow_weekend_display) return;
    const isInstall = installSpanning.some((p) => p.id === project.id);
    const overdue = isOverdue(project);
    out.push({
      key: `project-${project.id}`,
      kind: isInstall ? "installProject" : "project",
      filterKeys: isInstall ? ["projects", "installs"] : ["projects"],
      category: overdue
        ? "Overdue project"
        : isInstall
          ? "Install"
          : STATUS_LABEL[project.status] || "Project",
      title: project.project_name,
      subtitle: project.client_name || null,
      overdue,
      spanDays: spanDays(project.start_date, project.estimated_completion),
    });
  });

  timelineEvents
    .filter((event) => {
      if (!event.start_date) return false;
      if (event.show_on_calendar === false) return false;
      const start = parseLocalDate(event.start_date);
      const end = event.end_date ? parseLocalDate(event.end_date) : start;
      return within(date, start, end);
    })
    .filter((event) => {
      const project = projects.find((p) => p.id === event.project_id);
      return !project || (!project.archived && project.show_on_calendar !== false);
    })
    .forEach((event) => {
      const project = projects.find((p) => p.id === event.project_id);
      const isInstallPhase = (event.event_name || "").toLowerCase().includes("install");
      out.push({
        key: `timeline-${event.id}`,
        kind: "timeline",
        filterKeys: isInstallPhase ? ["projects", "installs"] : ["projects"],
        category: "Timeline phase",
        title: event.event_name || "Timeline phase",
        subtitle: project?.project_name || null,
        time: event.start_time ? clockLabel(event.start_time) : null,
        timeMinutes: event.start_time ? clockMinutes(event.start_time) : null,
        completed: !!event.is_completed,
        spanDays: spanDays(event.start_date, event.end_date || event.start_date),
      });
    });

  designMeetings
    .filter((meeting) => meeting.date === dateStr)
    .forEach((meeting) => {
      out.push({
        key: `meeting-${meeting.id}`,
        kind: "meeting",
        filterKeys: ["meetings"],
        category: "Design meeting",
        title: meeting.client_name || "Design meeting",
        subtitle: meeting.project_name || null,
        time: meeting.time ? clockLabel(meeting.time) : null,
        timeMinutes: meeting.time ? clockMinutes(meeting.time) : null,
      });
    });

  generalMeetings
    .filter((meeting) => meeting.date === dateStr)
    .forEach((meeting) => {
      out.push({
        key: `general-${meeting.id}`,
        kind: "generalMeeting",
        filterKeys: ["meetings"],
        category: meeting.kind === "event" ? "Event" : "General meeting",
        title: meeting.title || (meeting.kind === "event" ? "Event" : "General meeting"),
        time: meeting.time ? clockLabel(meeting.time) : null,
        timeMinutes: meeting.time ? clockMinutes(meeting.time) : null,
      });
    });

  installAppointments
    .filter(
      (appointment) =>
        appointment.date === dateStr &&
        appointment.status !== "cancelled" &&
        appointment.status !== "completed"
    )
    .forEach((appointment) => {
      out.push({
        key: `install-${appointment.id}`,
        kind: "install",
        filterKeys: ["projects", "installs"],
        category: "Install appointment",
        title: appointment.project_name || "Install",
        subtitle: appointment.client_name || null,
        time: appointment.time ? clockLabel(appointment.time) : null,
        timeMinutes: appointment.time ? clockMinutes(appointment.time) : null,
      });
    });

  deliveryAppointments
    .filter(
      (appointment) =>
        appointment.date === dateStr &&
        appointment.status !== "cancelled" &&
        appointment.status !== "delivered"
    )
    .forEach((appointment) => {
      out.push({
        key: `delivery-${appointment.id}`,
        kind: "delivery",
        filterKeys: ["projects", "deliveries"],
        category: "Delivery",
        title: appointment.project_name || "Delivery",
        subtitle: appointment.client_name || null,
        time: appointment.time ? clockLabel(appointment.time) : null,
        timeMinutes: appointment.time ? clockMinutes(appointment.time) : null,
      });
    });

  tasks
    .filter((task) => task.date === dateStr)
    .forEach((task) => {
      out.push({
        key: `task-${task.id}`,
        kind: "task",
        filterKeys: ["tasks"],
        category: "Task",
        title: task.task || "Task",
        completed: !!task.completed,
      });
    });

  const isAdmin = user?.role === "admin";
  assignedTasks
    .filter(
      (task) =>
        task.due_date === dateStr && (isAdmin || task.assigned_to_email === user?.email)
    )
    .forEach((task) => {
      out.push({
        key: `mytask-${task.id}`,
        kind: "myTask",
        filterKeys: ["tasks"],
        category: "My task",
        title: task.title || "Task",
        subtitle: isAdmin ? task.assigned_to || null : null,
        completed: task.status === "completed",
      });
    });

  bathroomCleanings
    .filter((cleaning) => cleaning.date === dateStr)
    .forEach((cleaning) => {
      out.push({
        key: `clean-${cleaning.id}`,
        kind: "cleaning",
        filterKeys: ["cleaning"],
        category: "Cleaning",
        title: (cleaning.assigned_to || []).join(", ") || "Cleaning",
      });
    });

  // Weekly cleaning rotation: the same shared rotation logic Calendar uses.
  const cleaningForDate = (() => {
    if (cleaningSchedules.length === 0) return [];
    const weekMonday = getWeekMonday(date);
    const pool = getRotationPool(cleaningSchedules, archivedNames);
    const sorted = [...cleaningSchedules]
      .filter((cs) => cs.week_start)
      .sort((a, b) => a.week_start.localeCompare(b.week_start));

    const exactMatch = sorted.find((cs) => cs.week_start === weekMonday);
    let base = exactMatch;
    if (!base) {
      for (let i = sorted.length - 1; i >= 0; i -= 1) {
        if (sorted[i].week_start <= weekMonday) {
          base = sorted[i];
          break;
        }
      }
    }
    if (!base) base = sorted[sorted.length - 1];
    if (!base) return [];

    const pair = computeRotatingPair(cleaningSchedules, weekMonday, pool, archivedNames);
    const virtual = {
      ...base,
      id: exactMatch?.id || `virtual-${weekMonday}`,
      week_start: weekMonday,
      rotating_person: pair.join(", "),
      completed_day1: exactMatch?.completed_day1 || false,
      completed_day2: exactMatch?.completed_day2 || false,
    };

    const results = [];
    const weekStart = new Date(`${weekMonday}T00:00:00`);
    const offsetFor = (dayName) => DAY_NAME_TO_OFFSET[dayName] || 0;
    if (virtual.day1_of_week) {
      const day1 = new Date(weekStart);
      day1.setDate(weekStart.getDate() + (offsetFor(virtual.day1_of_week) - 1));
      if (format(day1, "yyyy-MM-dd") === dateStr) results.push({ cs: virtual, slot: "day1" });
    }
    if (virtual.day2_of_week) {
      const day2 = new Date(weekStart);
      day2.setDate(weekStart.getDate() + (offsetFor(virtual.day2_of_week) - 1));
      if (format(day2, "yyyy-MM-dd") === dateStr) results.push({ cs: virtual, slot: "day2" });
    }
    return results;
  })();

  cleaningForDate.forEach(({ cs, slot }) => {
    const isDay1 = slot === "day1";
    const rotatingPair = cs.rotating_person
      ? cs.rotating_person.split(", ").map((s) => s.trim()).filter(Boolean)
      : [];
    const people = isDay1
      ? cs.day1_sub
        ? [...(cs.permanent_pair || []).filter((n) => n !== cs.day1_sub_for), cs.day1_sub]
        : cs.permanent_pair || []
      : cs.day2_sub
        ? [...rotatingPair.filter((n) => n !== cs.day2_sub_for), cs.day2_sub]
        : rotatingPair;
    out.push({
      key: `weekclean-${cs.id}-${slot}`,
      kind: "cleaningWeek",
      filterKeys: ["cleaning"],
      category: `Cleaning — ${isDay1 ? cs.day1_of_week : cs.day2_of_week}${
        isDay1 ? "" : " (rotating)"
      }`,
      title: people.join(", ") || "Cleaning",
      completed: isDay1 ? !!cs.completed_day1 : !!cs.completed_day2,
    });
  });

  const vacationsToday = vacations.filter((vacation) =>
    within(date, parseDate(vacation.start_date), parseDate(vacation.end_date))
  );

  vacationsToday.forEach((vacation) => {
    out.push({
      key: `vacation-${vacation.id}`,
      kind: "vacation",
      filterKeys: ["vacations"],
      category: vacation.request_type === "sick" ? "Sick day" : "Vacation",
      title: vacation.employee_name || "Time off",
      spanDays: (() => {
        const start = parseDate(vacation.start_date);
        const end = parseDate(vacation.end_date);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
        return Math.max(1, differenceInCalendarDays(end, start) + 1);
      })(),
    });
  });

  // Days off logged in the time sheet with no Vacation request behind them.
  const coveredNames = new Set(vacationsToday.map((vacation) => vacation.employee_name));
  timeOffEntries.forEach((entry) => {
    if (entry.date !== dateStr || coveredNames.has(entry.employee_name)) return;
    let label = null;
    if (entry.entry_type === "sick") label = "Sick day";
    else if (entry.entry_type === "vacation") label = "Vacation";
    else if (/sick/i.test(entry.notes || "")) label = "Sick day";
    else if (/vacation|day off/i.test(entry.notes || "")) label = "Vacation";
    if (!label) return;
    out.push({
      key: `timeoff-${entry.id}`,
      kind: "vacation",
      filterKeys: ["vacations"],
      category: label,
      title: entry.employee_name || label,
    });
  });

  companyHolidays.forEach((holiday) => {
    const days = holidayDates(holiday);
    if (!days.includes(dateStr)) return;
    const dayIndex = days.indexOf(dateStr) + 1;
    out.push({
      key: `holiday-${holiday.id}`,
      kind: "holiday",
      filterKeys: ["holidays"],
      category: holiday.is_paid === false ? "Holiday (unpaid)" : "Paid holiday",
      title: holiday.name || "Holiday",
      subtitle: days.length > 1 ? `Day ${dayIndex} of ${days.length}` : null,
      spanDays: days.length,
    });
  });

  const month = date.getMonth() + 1;
  const dayOfMonth = date.getDate();
  employees.forEach((employee) => {
    if (!employee.birthday) return;
    const [, birthMonth, birthDay] = employee.birthday.split("-").map(Number);
    if (birthMonth !== month || birthDay !== dayOfMonth) return;
    out.push({
      key: `birthday-${employee.id}`,
      kind: "birthday",
      filterKeys: ["birthdays"],
      category: "Birthday",
      title: employee.full_name,
      subtitle: employee.position || null,
    });
  });

  // All-day first, then timed entries in chronological order.
  return out.sort((a, b) => {
    const at = a.timeMinutes ?? null;
    const bt = b.timeMinutes ?? null;
    if (at === null && bt === null) return 0;
    if (at === null) return -1;
    if (bt === null) return 1;
    return at - bt;
  });
}

/* ------------------------------- tester shape ------------------------------ */

// Accents follow calendarTones' hues so a colour keeps meaning the same type.
const TONE_BY_KIND = {
  project: { accent: "#d97706", tint: "#fffbeb" },
  overdue: { accent: "#dc2626", tint: "#fef2f2" },
  installProject: { accent: "#ea580c", tint: "#fff7ed" },
  install: { accent: "#ea580c", tint: "#fff7ed" },
  delivery: { accent: "#0d9488", tint: "#f0fdfa" },
  timeline: { accent: "#3b82f6", tint: "#eff6ff" },
  meeting: { accent: "#8b5cf6", tint: "#f5f3ff" },
  generalMeeting: { accent: "#f43f5e", tint: "#fff1f2" },
  task: { accent: "#a855f7", tint: "#faf5ff" },
  myTask: { accent: "#6366f1", tint: "#eef2ff" },
  cleaning: { accent: "#06b6d4", tint: "#ecfeff" },
  cleaningWeek: { accent: "#14b8a6", tint: "#f0fdfa" },
  vacation: { accent: "#ec4899", tint: "#fdf2f8" },
  birthday: { accent: "#f472b6", tint: "#fdf2f8" },
  holiday: { accent: "#059669", tint: "#ecfdf5" },
  presenter: { accent: "#2563eb", tint: "#eff6ff" },
};

const minutesToTime = (minutes) => {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)));
  return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
};

// Encore records carry a start time only, so the grid gets a minimum block for
// layout while the card shows just the real start. No end time is invented.
const MIN_BLOCK = 30;

export function toTesterEvent(event, dateKey) {
  const tone = TONE_BY_KIND[event.overdue ? "overdue" : event.kind] || TONE_BY_KIND.project;
  const allDay = event.timeMinutes == null;
  const startMin = allDay ? null : Math.min(event.timeMinutes, 23 * 60 + 58);
  const endMin = allDay ? null : Math.min(startMin + MIN_BLOCK, 23 * 60 + 59);

  return {
    id: `${dateKey}-${event.key}`,
    sourceKey: event.key,
    kind: event.kind,
    category: event.category,
    title: event.title,
    subtitle: event.subtitle || null,
    date: dateKey,
    allDay,
    start: allDay ? null : minutesToTime(startMin),
    end: allDay ? null : minutesToTime(endMin),
    endKnown: false,
    timeLabel: event.time || null,
    multiDay: (event.spanDays || 1) > 1,
    completed: !!event.completed,
    overdue: !!event.overdue,
    accent: tone.accent,
    tint: tone.tint,
    calendarLabel: event.category || "Encore",
    readOnly: true,
  };
}

// Every event for the given days, filtered with the Calendar's own filter rules
// (an empty filter set means everything) and shaped for the tester's grids.
export function buildEncoreTesterEvents(days, sources, user, filters) {
  return days.flatMap((day) => {
    const dateKey = format(day, "yyyy-MM-dd");
    return buildEncoreDayEvents(day, sources, user)
      .filter((event) => matchesFilters(event, filters))
      .map((event) => toTesterEvent(event, dateKey));
  });
}