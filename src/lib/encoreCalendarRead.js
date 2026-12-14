import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  computeWeekPairs,
  getRotationPool,
  getWeekMonday,
} from "@/components/dashboard/cleaningRotation";
import { matchesFilters } from "@/components/calendar/calendarFilters";
import {
  FEDERAL_HOLIDAY_TONE,
  federalHolidayLabel,
  federalHolidaysOn,
} from "@/lib/federalHolidays";
import { jobNameForRecord } from "@/lib/calendarJobLink";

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
 * The reads below are the same records and filters as Calendar, made as the
 * signed-in viewer under the existing entity permissions. They run as one
 * bounded, sequential pass kept in a viewer-scoped memory cache, so a remount or
 * a mode switch does not read again. Nothing in this file writes, subscribes,
 * seeds or syncs anything.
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

/* ---------------------------- federal holidays ---------------------------- */

// The U.S. federal holiday layer: its own category and colour, all day, and
// never marked as paid time off or a shop closure — a CompanyHoliday row stays
// the only thing that says the shop is closed or paid.
export function federalHolidayEntries(dateStr) {
  return federalHolidaysOn(dateStr).map((holiday) => ({
    key: `federal-${holiday.id}-${holiday.date}`,
    kind: "federalHoliday",
    filterKeys: ["holidays"],
    category: holiday.observed ? "U.S. federal holiday (observed)" : "U.S. federal holiday",
    title: federalHolidayLabel(holiday),
  }));
}

export function buildFederalHolidayTesterEvents(dayKeys = []) {
  return dayKeys.flatMap((key) =>
    federalHolidayEntries(key).map((entry) => toTesterEvent(entry, key))
  );
}

/* --------------------------------- sources -------------------------------- */

// One descriptor per entity read, in the order they are read. Same records and
// same filters as Calendar. The label is what a partial warning can name.
const SOURCE_SPECS = [
  { key: "projects", label: "Projects", fetch: () => base44.entities.Project.list("-created_date") },
  { key: "presenters", label: "Meeting presenters", fetch: () => base44.entities.MeetingPresenter.list() },
  { key: "designMeetings", label: "Design meetings", fetch: () => base44.entities.DesignMeeting.list() },
  { key: "tasks", label: "Meeting tasks", fetch: () => base44.entities.MeetingTask.list() },
  { key: "employees", label: "Employees", fetch: () => base44.entities.Employee.list() },
  { key: "bathroomCleanings", label: "Cleaning", fetch: () => base44.entities.BathroomCleaning.list() },
  { key: "vacations", label: "Time off", fetch: () => base44.entities.Vacation.list() },
  {
    key: "timeOffEntries",
    label: "Time sheet time off",
    fetch: () => base44.entities.TimeEntry.filter({ entry_type: { $in: ["vacation", "sick", "pto"] } }),
  },
  { key: "cleaningSchedules", label: "Cleaning rotation", fetch: () => base44.entities.CleaningSchedule.list() },
  { key: "installAppointments", label: "Install appointments", fetch: () => base44.entities.InstallAppointment.list("date", 500) },
  { key: "deliveryAppointments", label: "Deliveries", fetch: () => base44.entities.DeliveryAppointment.list("date", 500) },
  { key: "assignedTasks", label: "Assigned tasks", fetch: () => base44.entities.Task.list("-created_date", 200) },
  { key: "generalMeetings", label: "Meetings and events", fetch: () => base44.entities.GeneralMeeting.list("date", 500) },
  { key: "companyHolidays", label: "Holidays", fetch: () => base44.entities.CompanyHoliday.list("date", 500) },
  { key: "timelineEvents", label: "Timeline phases", fetch: () => base44.entities.TimelineEvent.list("sort_order", 500) },
];

// The tester's own memory cache: one entry per signed-in viewer, holding only
// records that actually loaded. A remount, a mode switch, a window focus or a
// reconnect reads from here instead of asking the API again.
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_RETRY_AFTER_MS = 120 * 1000;
const DEFAULT_COOLDOWN_MS = 30 * 1000;

const viewerCache = new Map();
let inFlightPass = null;

const EMPTY_STATE = {
  status: "idle", // idle | loading | ready | partial | failed
  data: null,
  missing: [],
  errorKind: null,
  cooldownUntil: 0,
};

const isRateLimited = (error) =>
  error?.status === 429 ||
  error?.response?.status === 429 ||
  /429|rate limit|too many requests/i.test(String(error?.message || ""));

const readRetryAfter = (error) => {
  const header =
    error?.retryAfter ??
    error?.response?.headers?.["retry-after"] ??
    error?.headers?.["retry-after"];
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds > 0) return Math.min(seconds * 1000, MAX_RETRY_AFTER_MS);
  return DEFAULT_COOLDOWN_MS;
};

// One bounded, sequential pass: at most one request per source, no retries and no
// polling. A rate-limited read stops the pass so nothing is hammered.
async function readSpecs(specs) {
  const data = {};
  const missing = [];
  let cooldownMs = 0;

  for (let index = 0; index < specs.length; index += 1) {
    const spec = specs[index];
    try {
      const rows = await spec.fetch();
      data[spec.key] = Array.isArray(rows) ? rows : [];
    } catch (error) {
      missing.push(spec.key);
      if (isRateLimited(error)) {
        cooldownMs = readRetryAfter(error);
        specs.slice(index + 1).forEach((rest) => missing.push(rest.key));
        break;
      }
    }
  }

  return { data, missing, cooldownMs };
}

// A pass already running for this viewer is shared, never duplicated.
function startPass(viewerEmail, keys) {
  if (inFlightPass?.email === viewerEmail) return inFlightPass.promise;

  const specs = keys ? SOURCE_SPECS.filter((spec) => keys.includes(spec.key)) : SOURCE_SPECS;

  const promise = (async () => {
    const previous = viewerCache.get(viewerEmail);
    const { data, missing, cooldownMs } = await readSpecs(specs);
    const entry = {
      at: Date.now(),
      data: { ...(previous?.data || {}), ...data },
      // A retry only re-reads what was missing, so previously loaded records stay.
      missing: [
        ...new Set([...(previous?.missing || []).filter((key) => !(key in data)), ...missing]),
      ],
      cooldownUntil: cooldownMs ? Date.now() + cooldownMs : 0,
    };
    viewerCache.set(viewerEmail, entry);
    return entry;
  })().finally(() => {
    if (inFlightPass?.email === viewerEmail) inFlightPass = null;
  });

  inFlightPass = { email: viewerEmail, promise };
  return promise;
}

const toState = (entry) => {
  if (!entry) return EMPTY_STATE;
  const missing = entry.missing || [];
  return {
    status:
      missing.length === 0 ? "ready" : missing.length >= SOURCE_SPECS.length ? "failed" : "partial",
    data: entry.data || {},
    missing,
    errorKind: missing.length === 0 ? null : entry.cooldownUntil ? "throttled" : "failed",
    cooldownUntil: entry.cooldownUntil || 0,
  };
};

// Read-only sources for Current Encore: only the signed-in viewer's own records,
// under the existing entity permissions. Nothing here writes or syncs anything.
export function useEncoreCalendarSources({ enabled = true, viewerEmail = null } = {}) {
  const [state, setState] = useState(() =>
    toState(viewerEmail ? viewerCache.get(viewerEmail) : null)
  );
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  // Another account never sees this one's records.
  useEffect(() => {
    setState(toState(viewerEmail ? viewerCache.get(viewerEmail) : null));
  }, [viewerEmail]);

  // Exactly one pass: on first open, or when the cached copy is older than the
  // TTL. Mode switches, remounts, focus and reconnect never add a pass.
  useEffect(() => {
    if (!enabled || !viewerEmail) return undefined;

    const cached = viewerCache.get(viewerEmail);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return undefined;

    if (!cached) setState({ ...EMPTY_STATE, status: "loading" });

    startPass(viewerEmail)
      .then((entry) => {
        if (aliveRef.current) setState(toState(entry));
      })
      .catch(() => {
        if (aliveRef.current) setState({ ...EMPTY_STATE, status: "failed", errorKind: "failed" });
      });

    return undefined;
  }, [enabled, viewerEmail]);

  const cooldownUntil = state.cooldownUntil;
  useEffect(() => {
    if (!cooldownUntil) {
      setCooldownLeft(0);
      return undefined;
    }
    const remaining = () => Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
    setCooldownLeft(remaining());
    if (remaining() <= 0) return undefined;
    const timer = window.setInterval(() => {
      const left = remaining();
      setCooldownLeft(left);
      if (left <= 0) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  // Only the sources that failed are read again, and only when the user asks.
  const retry = useCallback(() => {
    if (!viewerEmail) return;
    const cached = viewerCache.get(viewerEmail);
    if (cached && cached.missing.length === 0) return;
    if (cached?.cooldownUntil && cached.cooldownUntil > Date.now()) return;

    if (!cached) setState({ ...EMPTY_STATE, status: "loading" });
    startPass(viewerEmail, cached?.missing || null)
      .then((entry) => {
        if (aliveRef.current) setState(toState(entry));
      })
      .catch(() => {
        if (aliveRef.current) setState({ ...EMPTY_STATE, status: "failed", errorKind: "failed" });
      });
  }, [viewerEmail]);

  const sources = useMemo(() => {
    const next = {};
    SOURCE_SPECS.forEach((spec) => {
      next[spec.key] = state.data?.[spec.key] || [];
    });
    return next;
  }, [state.data]);

  const missingLabels = useMemo(
    () =>
      state.missing
        .map((key) => SOURCE_SPECS.find((spec) => spec.key === key)?.label)
        .filter(Boolean),
    [state.missing]
  );

  return {
    sources,
    status: state.status,
    missingLabels,
    errorKind: state.errorKind,
    cooldownLeft,
    retry,
  };
}

/* ------------------------------ day builder ------------------------------- */

// The same events the ordinary Calendar draws for one day, with the same
// visibility rules (archived/hidden projects, weekend opt-in, cancelled
// appointments, admin-vs-own assigned tasks) and the same dedupe.
export function buildEncoreDayEvents(date, sources, user, options = {}) {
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
        job: jobNameForRecord(event, projects),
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
        job: jobNameForRecord(meeting, projects),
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
        job: jobNameForRecord(appointment, projects),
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
        job: jobNameForRecord(appointment, projects),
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
        job: jobNameForRecord(task, projects),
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

    const pairs = computeWeekPairs(cleaningSchedules, weekMonday, pool, archivedNames);
    const virtual = {
      ...base,
      id: exactMatch?.id || `virtual-${weekMonday}`,
      week_start: weekMonday,
      permanent_pair: pairs.day1,
      rotating_person: pairs.day2.join(", "),
      // A projected week carries no swaps of its own.
      day1_sub: exactMatch?.day1_sub || null,
      day1_sub_for: exactMatch?.day1_sub_for || null,
      day2_sub: exactMatch?.day2_sub || null,
      day2_sub_for: exactMatch?.day2_sub_for || null,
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

  if (options.federalHolidays !== false) {
    federalHolidayEntries(dateStr).forEach((entry) => out.push(entry));
  }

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
  federalHoliday: FEDERAL_HOLIDAY_TONE,
  managerTask: { accent: "#334155", tint: "#eef1f5" },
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
    // Kept so a built event can still be filtered later, e.g. the month agenda
    // reads the unfiltered list while the grid applies the type filters.
    filterKeys: event.filterKeys || null,
    category: event.category,
    title: event.title,
    subtitle: event.subtitle || null,
    owner: event.owner || null,
    job: event.job || null,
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

// The Calendar's own filter rules, applied to already-built tester events.
export function filterTesterEvents(events = [], filters) {
  if (!filters || filters.size === 0) return events;
  return events.filter((event) => matchesFilters(event, filters));
}

// Every event for the given days, filtered with the Calendar's own filter rules
// (an empty filter set means everything) and shaped for the tester's grids.
export function buildEncoreTesterEvents(days, sources, user, filters, options = {}) {
  return days.flatMap((day) => {
    const dateKey = format(day, "yyyy-MM-dd");
    return buildEncoreDayEvents(day, sources, user, options)
      .filter((event) => matchesFilters(event, filters))
      .map((event) => toTesterEvent(event, dateKey));
  });
}