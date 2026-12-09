import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ChevronLeft, ChevronRight, Calendar as CalendarIcon, User, Plus, Briefcase,
  Users, CheckCircle2, Trash2, Sparkles, Hammer, AlertTriangle, ArrowRight, Clock
} from "lucide-react";
import {
  format, isSameDay, startOfMonth, endOfMonth, startOfWeek, endOfWeek,
  addMonths, addDays, isWithinInterval, startOfDay, endOfDay, differenceInCalendarDays
} from "date-fns";
import { parseDate } from "@/lib/parseDate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import ProjectForm from "../components/projects/ProjectForm";
import CalendarHeader from "@/components/calendar/CalendarHeader";
import MonthGridView, { WeekGridView } from "@/components/calendar/MonthGridView";
import AgendaList from "@/components/calendar/AgendaList";
import DayEventsList from "@/components/calendar/DayEventsList";
import CalendarLegend from "@/components/calendar/CalendarLegend";
import GoogleCalendarDialog from "@/components/calendar/GoogleCalendarDialog";
import GoogleEventDialog from "@/components/calendar/GoogleEventDialog";
import useGoogleCalendarOverlay from "@/hooks/useGoogleCalendarOverlay";
import { useAuth } from "@/lib/AuthContext";
import {
  shouldShowGoogleControl,
  sortDayEvents,
  toCalendarEvent,
} from "@/lib/googleCalendarOverlay";
import { matchesDayFilters } from "@/components/calendar/calendarFilters";
import ManagerSchedulesTab from "../components/calendar/ManagerSchedulesTab";
import { useManagerSchedules } from "../components/calendar/useManagerSchedules";
import ManagerTaskDialog from "../components/calendar/ManagerTaskDialog";
import AddCalendarItemDialog from "../components/calendar/AddCalendarItemDialog";
import { isAdminOnlyAddType } from "../components/calendar/calendarAddTypes";
import { personalFields, visibleToUser } from "../lib/personalCalendar";
import RequestTimeOffDialog from "../components/calendar/RequestTimeOffDialog";
import { findMyEmployee } from "@/lib/findMyEmployee";
import EditCalendarItemDialog from "../components/calendar/EditCalendarItemDialog";
import RelatedScheduleSection from "../components/calendar/RelatedScheduleSection";
import { canViewManagerSchedules, managerRoster, myManagerIdentity } from "@/lib/managerRoster";
import { holidayDates, holidayDailyHours, holidayTotalPaidHours } from "@/lib/holidayRange";
import CleaningScheduleEditor from "@/components/dashboard/CleaningScheduleEditor";
import { getWeekMonday, getRotationPool, computeRotatingPair } from "@/components/dashboard/cleaningRotation";
import useViewportTier from "@/hooks/useViewportTier";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import ModernCalendarView from "@/components/calendar/modern/ModernCalendarView";
import ModernEventDetailsDialog from "@/components/calendar/modern/ModernEventDetailsDialog";
import { parseDateKey, rangeTitle } from "@/components/calendar-tester/testerData";
import { jobNameForRecord } from "@/lib/calendarJobLink";
import {
  occurrenceFor,
  taskCompletedOn,
  toggledCompletionDates,
  validateRepeat,
  withSkippedOccurrence,
} from "@/lib/calendarRepeats";

const statusConfig = {
  inquiry:           { label: "Inquiry",        short: "INQ",  color: "bg-slate-700" },
  side_projects:     { label: "Side Project",   short: "SIDE", color: "bg-slate-700" },
  quoted:            { label: "Quoted",          short: "QTD",  color: "bg-blue-500" },
  approved:          { label: "Approved",        short: "APR",  color: "bg-emerald-500" },
  in_design:         { label: "In Design",       short: "DES",  color: "bg-violet-500" },
  in_production:     { label: "In Production",   short: "PRD",  color: "bg-amber-500" },
  ready_for_install: { label: "Ready",           short: "RDY",  color: "bg-cyan-500" },
  installing:        { label: "Installing",      short: "INST", color: "bg-orange-500" },
  completed:         { label: "Completed",       short: "DONE", color: "bg-emerald-600" },
  on_hold:           { label: "On Hold",         short: "HOLD", color: "bg-red-500" },
};

const parseLocalDate = (dateStr) => new Date(dateStr + "T00:00:00");
const TODAY = startOfDay(new Date());

// "14:30" -> "2:30 PM" for the day lists; minutes are used for chronological order.
const clockLabel = (t) => {
  const [h, m] = (t || "").split(":").map(Number);
  if (isNaN(h)) return t || null;
  return `${h % 12 || 12}:${String(isNaN(m) ? 0 : m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};
const clockMinutes = (t) => {
  const [h, m] = (t || "").split(":").map(Number);
  if (isNaN(h)) return null;
  return h * 60 + (isNaN(m) ? 0 : m);
};

// The date window each calendar view covers. Pure, so the Google overlay asks
// for exactly the same visible range the Encore calendar is showing.
const rangeFor = (viewName, month) => {
  switch (viewName) {
    case "day": return { start: startOfDay(month), end: endOfDay(month) };
    case "schedule": {
      const start = startOfDay(startOfWeek(month, { weekStartsOn: 1 }));
      return { start, end: endOfDay(addDays(start, 13)) };
    }
    case "week": return { start: startOfWeek(month), end: endOfWeek(month) };
    case "3months": return { start: startOfMonth(month), end: endOfMonth(addMonths(month, 2)) };
    case "6months": return { start: startOfMonth(month), end: endOfMonth(addMonths(month, 5)) };
    case "year": return { start: startOfMonth(month), end: endOfMonth(addMonths(month, 11)) };
    default: return { start: startOfMonth(month), end: endOfMonth(month) };
  }
};

const isProjectOverdue = (project) => {
  if (!project.estimated_completion) return false;
  if (project.status === "completed") return false;
  return parseLocalDate(project.estimated_completion) < TODAY;
};

// The two presentations of the same Calendar page. "modern" is the approved
// month-first layout; "classic" is the complete previous calendar, kept one
// click away. Both read the same records and call the same handlers.
const MODERN_VIEWS = ["month", "week", "day", "schedule"];
const CLASSIC_VIEWS = ["agenda", "week", "month", "3months", "6months", "year"];
const MODERN_VIEW_OPTIONS = [
  { id: "month", label: "Month" },
  { id: "week", label: "Week" },
  { id: "day", label: "Day" },
  { id: "schedule", label: "Schedule" },
];

export default function CalendarPage() {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [showManagerTaskDialog, setShowManagerTaskDialog] = useState(false);
  const [managerDay, setManagerDay] = useState(null);
  const [addType, setAddType] = useState(null);
  const [formData, setFormData] = useState({});
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [newTask, setNewTask] = useState("");
  const [showRequestTimeOff, setShowRequestTimeOff] = useState(false);
  // The day a time-off request starts on: the day picked in the grid, or the selected day.
  const [timeOffDate, setTimeOffDate] = useState(null);
  const [showGoogleDialog, setShowGoogleDialog] = useState(false);
  const [googleDetail, setGoogleDetail] = useState(null);
  // Multi-select event-type filters. An empty set shows everything, which is the
  // same default the old single "All Events" filter had.
  const [filters, setFilters] = useState(() => new Set());
  // null = the layout's own default. The approved layout opens on Month at every
  // size; an explicit choice is kept for the rest of the session.
  const [viewChoice, setViewChoice] = useState(null);
  // The modern layout replaces the old one by default; the classic calendar is
  // still one click away and keeps the selected date.
  const [layout, setLayout] = useState("modern");
  const [federalHolidays, setFederalHolidays] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modernDetail, setModernDetail] = useState(null);
  const [section, setSection] = useState("calendar");
  // Agenda: earlier dates in the period stay one tap away instead of sitting above today.
  const [showEarlier, setShowEarlier] = useState(false);
  const tier = useViewportTier();
  const isPhone = tier === "narrow";
  const view = viewChoice ?? (layout === "modern" ? "month" : isPhone ? "agenda" : "month");
  const queryClient = useQueryClient();

  const toggleFilter = (id) =>
    setFilters((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const resetFilters = () => setFilters(new Set());

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: () => base44.entities.Project.list("-created_date")
  });
  const { data: presenters = [] } = useQuery({ queryKey: ["presenters"], queryFn: () => base44.entities.MeetingPresenter.list() });
  const { data: designMeetings = [] } = useQuery({ queryKey: ["designMeetings"], queryFn: () => base44.entities.DesignMeeting.list() });
  const [currentUser, setCurrentUser] = useState(null);
  useEffect(() => { base44.auth.me().then(setCurrentUser); }, []);

  // Personal tasks/events are filtered out for everyone but their owner and admins.
  const { data: tasks = [] } = useQuery({
    queryKey: ["tasks", currentUser?.id],
    queryFn: async () => (await base44.entities.MeetingTask.list()).filter((t) => visibleToUser(t, currentUser)),
  });

  const { data: employees = [] } = useQuery({ queryKey: ["employees"], queryFn: () => base44.entities.Employee.list() });
  const archivedNames = new Set(employees.filter(e => e.archived).map(e => e.full_name));
  const { data: contacts = [] } = useQuery({ queryKey: ["contacts"], queryFn: () => base44.entities.Contact.list() });
  const { data: bathroomCleanings = [] } = useQuery({ queryKey: ["bathroomCleanings"], queryFn: () => base44.entities.BathroomCleaning.list() });
  const { data: vacations = [] } = useQuery({ queryKey: ["vacations"], queryFn: () => base44.entities.Vacation.list() });
  // Days off logged straight in the time sheet (no Vacation request behind them)
  const { data: timeOffEntries = [] } = useQuery({
    queryKey: ["timeOffEntries"],
    queryFn: () => base44.entities.TimeEntry.filter({ entry_type: { $in: ["vacation", "sick", "pto"] } })
  });
  const { data: cleaningSchedules = [] } = useQuery({ queryKey: ["cleaningSchedules"], queryFn: () => base44.entities.CleaningSchedule.list() });
  const { data: installAppointments = [] } = useQuery({ queryKey: ["InstallAppointment"], queryFn: () => base44.entities.InstallAppointment.list("date", 500) });
  const { data: deliveryAppointments = [] } = useQuery({ queryKey: ["DeliveryAppointment"], queryFn: () => base44.entities.DeliveryAppointment.list("date", 500) });
  const { data: assignedTasks = [] } = useQuery({ queryKey: ["assignmentTasks"], queryFn: () => base44.entities.Task.list("-created_date", 200) });
  const { data: generalMeetings = [] } = useQuery({
    queryKey: ["generalMeetings", currentUser?.id],
    queryFn: async () =>
      (await base44.entities.GeneralMeeting.list("date", 500)).filter((m) => visibleToUser(m, currentUser)),
  });
  const { data: companyHolidays = [] } = useQuery({ queryKey: ["companyHolidays"], queryFn: () => base44.entities.CompanyHoliday.list("date", 500) });
  const { data: timelineEvents = [] } = useQuery({ queryKey: ["timelineEvents"], queryFn: () => base44.entities.TimelineEvent.list("sort_order", 500) });

  // The signed-in identity from the app's auth context, used only to decide
  // whether a Google control is drawn. The server re-checks its own allowlist.
  const { user: authUser } = useAuth();

  // The aggregate tab is offered to managers and admins; the backend function
  // re-checks the same rule before it returns any rows.
  const canSeeManagerSchedules = canViewManagerSchedules(currentUser, employees);
  // The signed-in manager's own card, so "Add Task to My Schedule" always has a real owner.
  const managerSelf = myManagerIdentity(currentUser, employees);
  // The signed-in person's own employee card, so a time-off request is always for themselves.
  const myEmployee = findMyEmployee(employees, currentUser?.email);
  const isAdmin = currentUser?.role === "admin";
  // Anyone without an employee card (and without admin rights) gets the everyday
  // items only: their own time off, events, tasks and meetings.
  const openTimeOff = (dateKey) => {
    setTimeOffDate(dateKey || null);
    setShowRequestTimeOff(true);
  };
  // Admins can put a task on another manager's schedule, so the roster decides
  // both the owner picker and whether the add action is offered at all.
  const managerList = managerRoster(employees);
  const canAddManagerTask = !!managerSelf || (currentUser?.role === "admin" && managerList.length > 0);
  // The same manager-schedule rows the Manager Schedules tab shows are drawn on
  // the main calendar too, so a task is never only visible on one of the two.
  const { data: managerSchedule } = useManagerSchedules({ enabled: canSeeManagerSchedules });

  const [showCleaningManager, setShowCleaningManager] = useState(false);
  const [showGenerateDialog, setShowGenerateDialog] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  // Generate dialog state
  const [genWeekStart, setGenWeekStart] = useState("");
  const [genWeekCount, setGenWeekCount] = useState(4);
  const [genPair, setGenPair] = useState([]);           // permanent pair (2 people)
  const [genRotators, setGenRotators] = useState([]);   // rotation pool for day 2
  const [genDay1, setGenDay1] = useState("Monday");
  const [genDay2, setGenDay2] = useState("Friday");
  const [genNotes, setGenNotes] = useState("");

  const createPresenterMutation = useMutation({
    mutationFn: async (data) => {
      const r = await base44.entities.MeetingPresenter.create(data);
      try { await base44.functions.invoke('syncToGoogleCalendar', { type: 'presenter', data }); } catch(e) {}
      return r;
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["presenters"] }); setShowAddDialog(false); setFormData({}); }
  });

  const createDesignMeetingMutation = useMutation({
    mutationFn: async (data) => {
      const r = await base44.entities.DesignMeeting.create(data);
      try { await base44.functions.invoke('syncToGoogleCalendar', { type: 'designMeeting', data }); } catch(e) {}
      return r;
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["designMeetings"] }); setShowAddDialog(false); setFormData({}); }
  });

  const createBathroomCleaningMutation = useMutation({
    mutationFn: (data) => base44.entities.BathroomCleaning.create(data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["bathroomCleanings"] }); setShowAddDialog(false); setFormData({}); }
  });

  const createVacationMutation = useMutation({
    mutationFn: (data) => base44.entities.Vacation.create(data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["vacations"] }); setShowAddDialog(false); setFormData({}); }
  });

  const createGeneralMeetingMutation = useMutation({
    mutationFn: async (data) => {
      const { invitees = [], ...payload } = data;
      const record = await base44.entities.GeneralMeeting.create({
        ...payload,
        invitee_emails: invitees.map((i) => i.email),
      });
      // Everyone invited to an event gets a notice in their bell.
      await Promise.all(invitees.map((i) =>
        base44.entities.Notification.create({
          user_email: i.email,
          title: `Invited: ${payload.title}`,
          message: [payload.date, payload.time, payload.location].filter(Boolean).join(" · "),
          kind: "event_invite",
          page: "Calendar",
          date: payload.date,
        }).catch(() => null)
      ));
      return record;
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["generalMeetings"] }); setShowAddDialog(false); setFormData({}); }
  });

  const createHolidayMutation = useMutation({
    mutationFn: (data) => base44.entities.CompanyHoliday.create(data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["companyHolidays"] }); setShowAddDialog(false); setFormData({}); }
  });

  const deleteGeneralMeetingMutation = useMutation({
    mutationFn: (id) => base44.entities.GeneralMeeting.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["generalMeetings"] })
  });

  // Events, meetings and holidays are edited in place from the day list.
  const handleSaveCalendarItem = async (item, form) => {
    if (item.kind === "holiday") {
      const isPaid = form.is_paid !== false;
      await base44.entities.CompanyHoliday.update(item.raw.id, {
        name: form.name.trim(),
        date: form.date,
        end_date: form.end_date || "",
        is_paid: isPaid,
        paid_hours: isPaid ? parseFloat(form.paid_hours) || 0 : 0,
        notes: form.notes || "",
      });
      queryClient.invalidateQueries({ queryKey: ["companyHolidays"] });
    } else {
      const invitees = form.invitees || [];
      const alreadyInvited = item.raw.invitee_emails || [];
      const { rule, error } = validateRepeat(form.recurrence, form.date);
      if (error) return;
      // Turning repeats off clears the rule; a record that never had one is left
      // without the field at all.
      const recurrencePatch = rule
        ? { recurrence: rule }
        : item.raw.recurrence
          ? { recurrence: null }
          : {};
      await base44.entities.GeneralMeeting.update(item.raw.id, {
        title: form.title.trim(),
        date: form.date,
        time: form.time || "",
        description: form.description || "",
        attendees: invitees.map((i) => i.name),
        invitee_emails: invitees.map((i) => i.email),
        ...recurrencePatch,
        ...(item.raw.kind === "event" ? {} : { location: form.location || "" }),
      });
      // Only people added on this edit get a new bell notice.
      await Promise.all(
        invitees
          .filter((i) => !alreadyInvited.includes(i.email))
          .map((i) =>
            base44.entities.Notification.create({
              user_email: i.email,
              title: `Invited: ${form.title.trim()}`,
              message: [form.date, form.time, form.location].filter(Boolean).join(" · "),
              kind: "event_invite",
              page: "Calendar",
              date: form.date,
            }).catch(() => null)
          )
      );
      queryClient.invalidateQueries({ queryKey: ["generalMeetings"] });
    }
    setEditingItem(null);
  };

  // Checking one repeated date of a task writes only that date — the record's own
  // completed flag, and every other date in the series, stay untouched.
  const toggleOccurrenceTask = async (task, dateKey) => {
    if (!task?.id || !dateKey) return;
    await base44.entities.MeetingTask.update(task.id, {
      repeat_completed_dates: toggledCompletionDates(task, dateKey),
    });
    queryClient.invalidateQueries({ queryKey: ["tasks"] });
  };

  // "Skip this occurrence" removes one date from a series. The record, its own
  // date and its invites are untouched, and no notice is sent.
  const handleSkipOccurrence = async (item) => {
    const record = item?.raw;
    const dateKey = item?.occurrenceDate;
    if (item?.kind !== "generalMeeting" || !record?.id || !dateKey) return;
    await base44.entities.GeneralMeeting.update(record.id, {
      repeat_exceptions: withSkippedOccurrence(record, dateKey),
    });
    queryClient.invalidateQueries({ queryKey: ["generalMeetings"] });
    setEditingItem(null);
    setModernDetail(null);
  };

  const handleDeleteCalendarItem = (item) => {
    if (item.kind === "holiday") {
      base44.entities.CompanyHoliday.delete(item.raw.id).then(() =>
        queryClient.invalidateQueries({ queryKey: ["companyHolidays"] })
      );
    } else {
      deleteGeneralMeetingMutation.mutate(item.raw.id);
    }
    setEditingItem(null);
  };

  const createCleaningScheduleMutation = useMutation({
    mutationFn: (data) => base44.entities.CleaningSchedule.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cleaningSchedules"] })
  });

  const deleteCleaningScheduleMutation = useMutation({
    mutationFn: (id) => base44.entities.CleaningSchedule.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cleaningSchedules"] })
  });

  const updateCleaningScheduleMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.CleaningSchedule.update(id, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["cleaningSchedules"] }); setEditingSchedule(null); }
  });

  const handleGenerateSchedule = () => {
    if (!genWeekStart || genPair.length < 2 || genRotators.length < 2) return;
    const startDate = new Date(genWeekStart + "T00:00:00");
    const promises = [];
    for (let i = 0; i < genWeekCount; i++) {
      const weekDate = new Date(startDate);
      weekDate.setDate(startDate.getDate() + i * 7);
      const weekStr = format(weekDate, "yyyy-MM-dd");
      // Pick a rotating pair from the pool (2 people per week, cycling)
      const pairStart = (i * 2) % genRotators.length;
      const p1 = genRotators[pairStart % genRotators.length];
      const p2 = genRotators[(pairStart + 1) % genRotators.length];
      const rotatingPair = p1 === p2 ? [p1] : [p1, p2];
      promises.push(createCleaningScheduleMutation.mutateAsync({
        week_start: weekStr,
        permanent_pair: genPair,
        rotating_person: rotatingPair.join(", "),
        rotation_pool: genRotators,
        day1_of_week: genDay1,
        day2_of_week: genDay2,
        notes: genNotes || undefined
      }));
    }
    Promise.all(promises).then(() => {
      setShowGenerateDialog(false);
      setGenWeekStart(""); setGenPair([]); setGenRotators([]); setGenNotes("");
    });
  };

  const DAY_NAME_TO_OFFSET = { Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5 };

  // Returns cleaning entries for a specific date, with which "slot" (day1/day2) it is.
  // Uses the shared rotation logic that respects rotation_pool and filters archived members.
  const getCleaningScheduleForDate = (date) => {
    if (cleaningSchedules.length === 0) return [];

    const weekMonday = getWeekMonday(date);
    const pool = getRotationPool(cleaningSchedules, archivedNames);

    const sorted = [...cleaningSchedules]
      .filter(cs => cs.week_start)
      .sort((a, b) => a.week_start.localeCompare(b.week_start));

    // Find the reference schedule (exact match, or last one at/before this week)
    const exactMatch = sorted.find(cs => cs.week_start === weekMonday);
    let baseCs = exactMatch;
    if (!baseCs) {
      for (let i = sorted.length - 1; i >= 0; i--) {
        if (sorted[i].week_start <= weekMonday) { baseCs = sorted[i]; break; }
      }
    }
    if (!baseCs) baseCs = sorted[sorted.length - 1];
    if (!baseCs) return [];

    const pair = computeRotatingPair(cleaningSchedules, weekMonday, pool, archivedNames);
    const virtualCs = {
      ...baseCs,
      id: exactMatch?.id || `virtual-${weekMonday}`,
      week_start: weekMonday,
      rotating_person: pair.join(", "),
      completed_day1: exactMatch?.completed_day1 || false,
      completed_day2: exactMatch?.completed_day2 || false,
    };

    const results = [];
    const weekMonDate = new Date(weekMonday + "T00:00:00");
    if (virtualCs.day1_of_week) {
      const d1 = new Date(weekMonDate);
      d1.setDate(weekMonDate.getDate() + (DAY_NAME_TO_OFFSET[virtualCs.day1_of_week] - 1));
      if (isSameDay(date, d1)) results.push({ cs: virtualCs, slot: "day1" });
    }
    if (virtualCs.day2_of_week) {
      const d2 = new Date(weekMonDate);
      d2.setDate(weekMonDate.getDate() + (DAY_NAME_TO_OFFSET[virtualCs.day2_of_week] - 1));
      if (isSameDay(date, d2)) results.push({ cs: virtualCs, slot: "day2" });
    }
    return results;
  };

  const createProjectMutation = useMutation({
    mutationFn: async (data) => {
      const r = await base44.entities.Project.create(data);
      try { await base44.functions.invoke('syncToGoogleCalendar', { type: 'project', data }); } catch(e) {}
      return r;
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["projects"] }); setShowProjectForm(false); setEditingProject(null); }
  });

  const updateProjectMutation = useMutation({
    mutationFn: async ({ id, data }) => {
      const r = await base44.entities.Project.update(id, data);
      try { await base44.functions.invoke('syncToGoogleCalendar', { type: 'project', data }); } catch(e) {}
      return r;
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["projects"] }); setShowProjectForm(false); setEditingProject(null); }
  });

  const createTaskMutation = useMutation({
    mutationFn: async (data) => {
      const r = await base44.entities.MeetingTask.create(data);
      try { await base44.functions.invoke('syncToGoogleCalendar', { type: 'task', data }); } catch(e) {}
      return r;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      // A manager's new calendar entry belongs on Manager Schedules right away.
      queryClient.invalidateQueries({ queryKey: ["managerSchedules"] });
      setNewTask("");
    }
  });

  const updateTaskMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.MeetingTask.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["managerSchedules"] });
    }
  });

  const deleteTaskMutation = useMutation({
    mutationFn: (id) => base44.entities.MeetingTask.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["managerSchedules"] });
    }
  });

  const createInstallMutation = useMutation({
    mutationFn: (data) => base44.entities.InstallAppointment.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["InstallAppointment"] });
      setShowAddDialog(false);
      setFormData({});
    }
  });

  // `preset` lets a clicked day or time slot prefill the existing Add flow with
  // that date (and start time). Same dialog, same submit handler, same checks.
  const handleOpenAdd = (type, preset) => {
    // Shop-wide items (presenters, holidays, installs, projects…) are managers only.
    if (!isAdmin && isAdminOnlyAddType(type)) return;
    const defaultDate =
      preset?.date ||
      (selectedDate ? format(selectedDate, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"));
    setAddType(type);
    const next = { date: defaultDate, ...(preset?.time ? { time: preset.time } : {}) };
    // Time off is only ever for the signed-in person.
    if (type === "vacation" && !isAdmin) {
      if (!myEmployee) return;
      next.employee_id = myEmployee.id;
      next.start_date = defaultDate;
      next.end_date = defaultDate;
    }
    setFormData(next);
    if (type === "project") { setEditingProject({ start_date: defaultDate }); setShowProjectForm(true); }
    else setShowAddDialog(true);
  };

  // A blank day or time slot in the approved layout: select it, then offer the
  // existing Add dialog prefilled to that date. A month cell hands back the day
  // itself, a week slot hands back { date, start }, so the clicked day is read
  // directly — selectedDate in this render is still the previous selection,
  // because choosing the day has only just been queued.
  const openAddForDate = (payload) => {
    const clicked =
      payload instanceof Date || typeof payload === "string"
        ? payload
        : payload?.date ?? selectedDate;
    const picked = typeof clicked === "string" ? parseDateKey(clicked) : clicked;
    if (!(picked instanceof Date) || Number.isNaN(picked.getTime())) return;
    // Local calendar day, never a UTC-shifted one.
    const date = typeof clicked === "string" ? clicked : format(picked, "yyyy-MM-dd");
    selectDay(picked);
    handleOpenAdd("event", { date, time: payload?.start || undefined });
  };

  const handleSubmitAdd = () => {
    if (addType === "presenter" && formData.presenter_name) createPresenterMutation.mutate(formData);
    else if (addType === "designMeeting" && formData.client_name) createDesignMeetingMutation.mutate(formData);
    else if (addType === "bathroomCleaning" && formData.assigned_to?.length > 0) createBathroomCleaningMutation.mutate(formData);
    else if (addType === "vacation" && formData.start_date && formData.end_date) {
      // A non-admin can only ever write their own time off, whatever the form holds.
      const employeeId = isAdmin ? formData.employee_id : myEmployee?.id;
      const employee = employees.find(e => e.id === employeeId);
      if (!employeeId) return;
      createVacationMutation.mutate({ employee_id: employeeId, employee_name: employee?.full_name || "", start_date: formData.start_date, end_date: formData.end_date, status: "approved", notes: formData.notes || undefined });
    } else if (addType === "event" && formData.title && formData.date) {
      const { rule, error } = validateRepeat(formData.recurrence, formData.date);
      if (error) return;
      createGeneralMeetingMutation.mutate({ title: formData.title, date: formData.date, time: formData.time || undefined, description: formData.description || undefined, attendees: (formData.invitees || []).map(i => i.name), invitees: formData.invitees || [], kind: "event", ...personalFields(currentUser, isAdmin), ...(rule ? { recurrence: rule } : {}) });
    } else if (addType === "holiday" && formData.name && formData.date) {
      const isPaid = formData.is_paid !== false;
      createHolidayMutation.mutate({
        name: formData.name.trim(),
        date: formData.date,
        end_date: formData.end_date || undefined,
        is_paid: isPaid,
        paid_hours: isPaid ? (parseFloat(formData.paid_hours) || 10) : 0,
        notes: formData.notes || undefined,
      });
    } else if (addType === "generalMeeting" && formData.title && formData.date) {
      const { rule, error } = validateRepeat(formData.recurrence, formData.date);
      if (error) return;
      createGeneralMeetingMutation.mutate({ title: formData.title, date: formData.date, time: formData.time || undefined, description: formData.description || undefined, location: formData.location || undefined, attendees: formData.attendees || [], ...(rule ? { recurrence: rule } : {}) });
    } else if (addType === "task" && formData.task) {
      const { rule, error } = validateRepeat(formData.recurrence, formData.date);
      if (error) return;
      const personal = personalFields(currentUser, isAdmin);
      createTaskMutation.mutate({ task: formData.task, date: formData.date, assignee: formData.assignee || undefined, completed: false, ...personal, ...(personal.is_personal ? { show_in_meeting: false } : {}), ...(rule ? { recurrence: rule } : {}) });
      setShowAddDialog(false); setFormData({});
    } else if (addType === "install" && formData.project_id) {
      const p = projects.find(x => x.id === formData.project_id);
      createInstallMutation.mutate({
        date: formData.date,
        time: formData.time || undefined,
        project_id: p.id,
        project_name: p.project_name,
        client_name: p.client_name || undefined,
        address: p.address || undefined,
        crew: formData.crew || [],
        notes: formData.notes || undefined,
        status: "scheduled"
      });
    }
  };

  const handleAddTask = () => {
    if (newTask.trim()) {
      const dateToUse = selectedDate ? format(selectedDate, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd");
      const personal = personalFields(currentUser, isAdmin);
      createTaskMutation.mutate({ task: newTask.trim(), date: dateToUse, completed: false, ...personal, ...(personal.is_personal ? { show_in_meeting: false } : {}) });
    }
  };

  const handleSubmitProject = (data) => {
    if (editingProject?.id) updateProjectMutation.mutate({ id: editingProject.id, data });
    else createProjectMutation.mutate(data);
  };

  // --- Data helpers ---
  const getPresenterForDate = (date) => presenters.find(p => p.date === format(date, "yyyy-MM-dd"));
  const getDesignMeetingsForDate = (date) => designMeetings.filter(m => m.date === format(date, "yyyy-MM-dd"));
  // Dated tasks: the record's own date, plus the dates its optional repeat rule
  // lands on. A repeated date is a projection of this one record — never a copy.
  const getTasksForDate = (date) => {
    const dateKey = format(date, "yyyy-MM-dd");
    return tasks
      .map((t) => {
        const occurrence = occurrenceFor(t, dateKey);
        return occurrence ? { record: t, occurrence } : null;
      })
      .filter(Boolean);
  };
  const getInstallsForDate = (date) => installAppointments.filter(a => a.date === format(date, "yyyy-MM-dd") && a.status !== "cancelled" && a.status !== "completed");
  const getDeliveriesForDate = (date) => deliveryAppointments.filter(a => a.date === format(date, "yyyy-MM-dd") && a.status !== "cancelled" && a.status !== "delivered");
  // Meetings and events: the record's own date, plus the dates its optional
  // repeat rule lands on (minus any date the owner skipped).
  const getGeneralMeetingsForDate = (date) => {
    const dateKey = format(date, "yyyy-MM-dd");
    return generalMeetings
      .map((m) => {
        const occurrence = occurrenceFor(m, dateKey);
        return occurrence ? { record: m, occurrence } : null;
      })
      .filter(Boolean);
  };
  const getAssignedTasksForDate = (date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    const isAdmin = currentUser?.role === "admin";
    return assignedTasks.filter(t => t.due_date === dateStr && (isAdmin || t.assigned_to_email === currentUser?.email));
  };
  const getBathroomCleaningsForDate = (date) => bathroomCleanings.filter(c => c.date === format(date, "yyyy-MM-dd"));
  const getVacationsForDate = (date) => vacations.filter(v => isWithinInterval(date, { start: parseDate(v.start_date), end: parseDate(v.end_date) }));

  // A day off is shown as "Vacation" or "Sick day". Entries that are plain PTO
  // (no vacation or sick day behind them) never reach the calendar.
  const timeOffLabel = (entry) => {
    if (entry.entry_type === "sick") return "Sick day";
    if (entry.entry_type === "vacation") return "Vacation";
    const notes = entry.notes || "";
    if (/sick/i.test(notes)) return "Sick day";
    if (/vacation|day off/i.test(notes)) return "Vacation";
    return null;
  };
  const vacationLabel = (v) => (v.request_type === "sick" ? "Sick day" : "Vacation");
  // Short tag shown right after the name in the day cells, so a name reads as
  // "Christian Hamilton (SICK)" without opening the day.
  const vacationTag = (v) => (v.request_type === "sick" ? "SICK" : "VAC");
  const getHolidaysForDate = (date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return companyHolidays.filter(h => holidayDates(h).includes(dateStr));
  };

  // Projects hidden from the calendar via the timeline "On Calendar" toggle
  const calendarVisibleProjects = projects.filter(p => p.show_on_calendar !== false);

  const getProjectsSpanningDate = (date) => calendarVisibleProjects.filter((p) => {
    const s = p.start_date ? parseLocalDate(p.start_date) : null;
    const e = p.estimated_completion ? parseLocalDate(p.estimated_completion) : null;
    if (!s || !e) return false;
    return isWithinInterval(date, { start: s, end: e });
  });

  const getInstallProjectsSpanningDate = (date) => calendarVisibleProjects.filter((p) => {
    const s = p.install_start_date ? parseLocalDate(p.install_start_date) : null;
    const e = p.install_end_date ? parseLocalDate(p.install_end_date) : null;
    if (!s || !e) return false;
    return isWithinInterval(date, { start: s, end: e });
  });

  const getBirthdaysForDate = (date) => {
    const month = date.getMonth() + 1;
    const day = date.getDate();
    return employees.filter(e => {
      if (!e.birthday) return false;
      const [, bMonth, bDay] = e.birthday.split("-").map(Number);
      return bMonth === month && bDay === day;
    });
  };

  const getActiveProjectsForDay = (date) => {
    const spanning = getProjectsSpanningDate(date);
    const installSpanning = getInstallProjectsSpanningDate(date);
    const all = [...spanning];
    installSpanning.forEach(p => { if (!all.find(x => x.id === p.id)) all.push(p); });
    return all;
  };

  // Only Production & Install timeline phases are shown on the calendar
  // Timeline events that span this date (project timelines)
  const getTimelineEventsForDate = (date) => timelineEvents.filter(e => {
    if (!e.start_date) return false;
    if (e.show_on_calendar === false) return false;
    const s = parseLocalDate(e.start_date);
    const en = e.end_date ? parseLocalDate(e.end_date) : s;
    return isWithinInterval(date, { start: s, end: en });
  }).filter(e => {
    // Only show for active (non-archived) projects not hidden from the calendar
    const p = projects.find(pr => pr.id === e.project_id);
    return !p || (!p.archived && p.show_on_calendar !== false);
  });

  // --- Computed ---
  const todayActiveProjects = getActiveProjectsForDay(TODAY);
  const todayInstalls = getInstallProjectsSpanningDate(TODAY);
  const overdueProjects = calendarVisibleProjects.filter(p => isProjectOverdue(p));
  const todayNextActions = projects.filter(p => p.next_action_due && isSameDay(parseLocalDate(p.next_action_due), TODAY) && !todayActiveProjects.find(a => a.id === p.id));
  const next7Days = Array.from({ length: 7 }, (_, i) => addDays(TODAY, i + 1));

  const { start: monthStart, end: monthEnd } = rangeFor(view, currentMonth);

  // The dates on screen, in words, so the Google overlay can say how many of its
  // events landed in exactly this range ("0 Google events for December 2026").
  const googleRangeLabel = (() => {
    switch (view) {
      case "day": return format(selectedDate, "MMMM d, yyyy");
      case "schedule": return rangeTitle("schedule", selectedDate);
      case "week":
        return `${format(startOfWeek(currentMonth), "MMM d")} – ${format(endOfWeek(currentMonth), "MMM d, yyyy")}`;
      case "3months":
        return `${format(currentMonth, "MMM yyyy")} – ${format(addMonths(currentMonth, 2), "MMM yyyy")}`;
      case "6months":
        return `${format(currentMonth, "MMM yyyy")} – ${format(addMonths(currentMonth, 5), "MMM yyyy")}`;
      case "year":
        return `${format(currentMonth, "MMM yyyy")} – ${format(addMonths(currentMonth, 11), "MMM yyyy")}`;
      default:
        return format(currentMonth, "MMMM yyyy");
    }
  })();

  // Read-only Google overlay for the signed-in person only: it never touches
  // Manager Schedules, shared views or the portal.
  // The window follows the visible grid (whole weeks) so leading and trailing
  // cells carry their Google dots too, and stays bounded for every view.
  // Exactly the days on screen, so one bounded request per visible range. The
  // approved layout draws Monday-first weeks, so its padding starts on Monday;
  // the classic calendar keeps its own window unchanged.
  const googleWindow = (() => {
    if (view === "day") return { start: startOfDay(selectedDate), end: endOfDay(selectedDate) };
    if (view === "schedule") {
      const start = startOfDay(startOfWeek(selectedDate, { weekStartsOn: 1 }));
      return { start, end: endOfDay(addDays(start, 13)) };
    }
    if (layout === "modern" && view === "week") {
      const start = startOfDay(startOfWeek(selectedDate, { weekStartsOn: 1 }));
      return { start, end: endOfDay(addDays(start, 6)) };
    }
    if (layout === "modern" && view === "month") {
      return {
        start: startOfDay(startOfWeek(monthStart, { weekStartsOn: 1 })),
        end: endOfDay(endOfWeek(monthEnd, { weekStartsOn: 1 })),
      };
    }
    return { start: startOfDay(startOfWeek(monthStart)), end: endOfDay(endOfWeek(monthEnd)) };
  })();

  const google = useGoogleCalendarOverlay({
    user: authUser,
    startIso: googleWindow.start.toISOString(),
    endIso: googleWindow.end.toISOString(),
  });

  // Where focus lands when the visible period moves: the same day of the month
  // (clamped to that month's end) inside the new range, so the selected-day heading
  // always describes a day that is actually on screen.
  const focusForRange = (viewName, month, from) => {
    const base = startOfDay(from || TODAY);
    // Day and Schedule follow the chosen day itself; only the range moves.
    if (viewName === "day" || viewName === "schedule") return base;
    if (viewName === "week") {
      const offset = Math.min(Math.max(differenceInCalendarDays(base, startOfWeek(currentMonth)), 0), 6);
      return addDays(startOfWeek(month), offset);
    }
    const first = startOfMonth(month);
    return new Date(first.getFullYear(), first.getMonth(), Math.min(base.getDate(), endOfMonth(first).getDate()));
  };

  // Previous/next moves the range and the focus together.
  const moveRange = (delta) => {
    // A day steps one day; the 14-day schedule steps two weeks.
    if (view === "day" || view === "schedule") {
      const next = addDays(selectedDate, view === "day" ? delta : 7 * delta);
      setCurrentMonth(next);
      setSelectedDate(next);
      setShowEarlier(false);
      return;
    }
    const next = view === "week" ? addDays(currentMonth, 7 * delta) : addMonths(currentMonth, delta);
    setCurrentMonth(next);
    setSelectedDate(focusForRange(view, next, selectedDate));
    setShowEarlier(false);
  };

  const goToday = () => {
    setCurrentMonth(TODAY);
    setSelectedDate(TODAY);
    setShowEarlier(false);
  };

  // Switching views changes the visible range, so the focus moves into it as well.
  const changeView = (nextView) => {
    setViewChoice(nextView);
    setSelectedDate(focusForRange(nextView, currentMonth, selectedDate));
    setShowEarlier(false);
  };

  // Tapping a day in the grid already moves both; the agenda reopens at that day.
  const selectDay = (date) => {
    setSelectedDate(date);
    setCurrentMonth(date);
    setShowEarlier(false);
  };



  const projectsInMonth = projects.filter((p) => {
    const s = p.start_date ? parseLocalDate(p.start_date) : null;
    const e = p.estimated_completion ? parseLocalDate(p.estimated_completion) : null;
    return (s && s >= monthStart && s <= monthEnd) || (e && e >= monthStart && e <= monthEnd);
  });

  // Build weeks for month grid
  const buildWeeks = (monthDate) => {
    const start = startOfWeek(startOfMonth(monthDate));
    const end = endOfWeek(endOfMonth(monthDate));
    const weeks = [];
    let day = start;
    while (day <= end) {
      const week = [];
      for (let i = 0; i < 7; i++) {
        week.push(day);
        day = addDays(day, 1);
      }
      weeks.push(week);
    }
    return weeks;
  };

  // One normalized event list per day. Every view (agenda, week, month, the
  // selected-day list) reads these same objects, so the existing relationships,
  // filter semantics and weekend rules stay exactly as they were.
  const buildDayEvents = (date) => {
    const out = [];
    const dateKey = format(date, "yyyy-MM-dd");
    const isWeekend = date.getDay() === 0 || date.getDay() === 6;

    const presenter = getPresenterForDate(date);
    if (presenter) {
      out.push({
        key: `presenter-${presenter.id}`,
        kind: "presenter",
        filterKeys: ["presenter"],
        category: "Meeting presenter",
        title: presenter.presenter_name || "Presenter",
        time: presenter.time ? clockLabel(presenter.time) : null,
        timeMinutes: presenter.time ? clockMinutes(presenter.time) : null,
        raw: presenter,
      });
    }

    // Projects spanning the day — production range and install range, deduped, so a
    // project on both ranges appears once (as it did before).
    const spanning = getProjectsSpanningDate(date);
    const installSpanning = getInstallProjectsSpanningDate(date);
    const seenProjects = new Set();
    [...spanning, ...installSpanning].forEach((project) => {
      if (seenProjects.has(project.id)) return;
      seenProjects.add(project.id);
      if (isWeekend && !project.allow_weekend_display) return;
      const isInstall = installSpanning.some((p) => p.id === project.id);
      const overdue = isProjectOverdue(project);
      out.push({
        key: `project-${project.id}`,
        kind: isInstall ? "installProject" : "project",
        filterKeys: isInstall ? ["projects", "installs"] : ["projects"],
        category: overdue ? "Overdue project" : isInstall ? "Install" : statusConfig[project.status]?.label || "Project",
        title: project.project_name,
        subtitle: project.client_name || null,
        details: [
          project.estimated_completion ? `Due ${format(parseLocalDate(project.estimated_completion), "MMM d")}` : null,
          project.next_action || null,
        ],
        overdue,
        to: createPageUrl("ProjectDetails") + "?id=" + project.id,
        raw: project,
      });
    });

    getTimelineEventsForDate(date).forEach((ev) => {
      const project = projects.find((p) => p.id === ev.project_id);
      const isInstallPhase = (ev.event_name || "").toLowerCase().includes("install");
      out.push({
        key: `timeline-${ev.id}`,
        kind: "timeline",
        filterKeys: isInstallPhase ? ["projects", "installs"] : ["projects"],
        category: "Timeline phase",
        title: ev.event_name || "Timeline phase",
        job: jobNameForRecord(ev, projects),
        subtitle: project?.project_name || null,
        time: ev.start_time ? clockLabel(ev.start_time) : null,
        timeMinutes: ev.start_time ? clockMinutes(ev.start_time) : null,
        completed: !!ev.is_completed,
        to: project ? createPageUrl("ProjectDetails") + "?id=" + project.id : null,
        raw: ev,
      });
    });

    getDesignMeetingsForDate(date).forEach((m) =>
      out.push({
        key: `meeting-${m.id}`,
        kind: "meeting",
        filterKeys: ["meetings"],
        category: "Design meeting",
        title: m.client_name || "Design meeting",
        job: jobNameForRecord(m, projects),
        subtitle: m.project_name || null,
        time: m.time ? clockLabel(m.time) : null,
        timeMinutes: m.time ? clockMinutes(m.time) : null,
        raw: m,
      })
    );

    getGeneralMeetingsForDate(date).forEach(({ record: m, occurrence }) =>
      out.push({
        // A repeated date gets its own stable id (series + date) so it can never
        // be mistaken for the record itself by an old one-off handler.
        key: occurrence.isAnchor ? `general-${m.id}` : `general-${m.id}-${dateKey}`,
        kind: "generalMeeting",
        filterKeys: ["meetings"],
        category: m.kind === "event" ? "Event" : "General meeting",
        title: m.title || (m.kind === "event" ? "Event" : "General meeting"),
        details: [m.location, m.description, m.attendees?.length ? `Attendees: ${m.attendees.join(", ")}` : null],
        time: m.time ? clockLabel(m.time) : null,
        timeMinutes: m.time ? clockMinutes(m.time) : null,
        occurrenceDate: occurrence.isAnchor ? null : dateKey,
        isOccurrence: !occurrence.isAnchor,
        raw: m,
      })
    );

    getInstallsForDate(date).forEach((a) =>
      out.push({
        key: `install-${a.id}`,
        kind: "install",
        filterKeys: ["projects", "installs"],
        category: "Install appointment",
        title: a.project_name || "Install",
        job: jobNameForRecord(a, projects),
        subtitle: a.client_name || null,
        details: [a.crew?.length ? `Crew: ${a.crew.join(", ")}` : null],
        time: a.time ? clockLabel(a.time) : null,
        timeMinutes: a.time ? clockMinutes(a.time) : null,
        raw: a,
      })
    );

    getDeliveriesForDate(date).forEach((a) =>
      out.push({
        key: `delivery-${a.id}`,
        kind: "delivery",
        filterKeys: ["projects", "deliveries"],
        category: "Delivery",
        title: a.project_name || "Delivery",
        job: jobNameForRecord(a, projects),
        subtitle: a.client_name || null,
        details: [a.driver ? `Driver: ${a.driver}` : null],
        time: a.time ? clockLabel(a.time) : null,
        timeMinutes: a.time ? clockMinutes(a.time) : null,
        raw: a,
      })
    );

    getTasksForDate(date).forEach(({ record: t, occurrence }) =>
      out.push({
        key: occurrence.isAnchor ? `task-${t.id}` : `task-${t.id}-${dateKey}`,
        kind: "task",
        filterKeys: ["tasks"],
        category: "Task",
        title: t.task || "Task",
        // Checking a repeated date belongs to that date only.
        completed: occurrence.isAnchor ? !!t.completed : taskCompletedOn(t, dateKey),
        occurrenceDate: occurrence.isAnchor ? null : dateKey,
        isOccurrence: !occurrence.isAnchor,
        raw: t,
      })
    );

    getAssignedTasksForDate(date).forEach((t) =>
      out.push({
        key: `mytask-${t.id}`,
        kind: "myTask",
        filterKeys: ["tasks"],
        category: "My task",
        title: t.title || "Task",
        job: jobNameForRecord(t, projects),
        subtitle: currentUser?.role === "admin" ? t.assigned_to || null : null,
        completed: t.status === "completed",
        raw: t,
      })
    );

    getBathroomCleaningsForDate(date).forEach((c) =>
      out.push({
        key: `clean-${c.id}`,
        kind: "cleaning",
        filterKeys: ["cleaning"],
        category: "Cleaning",
        title: (c.assigned_to || []).join(", ") || "Cleaning",
        details: [c.notes || null],
        raw: c,
      })
    );

    getCleaningScheduleForDate(date).forEach(({ cs, slot }) => {
      const isDay1 = slot === "day1";
      const rotatingPair = cs.rotating_person ? cs.rotating_person.split(", ").map((s) => s.trim()).filter(Boolean) : [];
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
        category: `Cleaning — ${isDay1 ? cs.day1_of_week : cs.day2_of_week}${isDay1 ? "" : " (rotating)"}`,
        title: people.join(", ") || "Cleaning",
        details: [cs.notes || null],
        completed: isDay1 ? !!cs.completed_day1 : !!cs.completed_day2,
        extra: { slot },
        raw: cs,
      });
    });

    const vacationsToday = getVacationsForDate(date);
    vacationsToday.forEach((v) =>
      out.push({
        key: `vacation-${v.id}`,
        kind: "vacation",
        filterKeys: ["vacations"],
        category: vacationLabel(v),
        title: `${v.employee_name || "Time off"} (${vacationTag(v)})`,
        details: [v.notes || null],
        raw: v,
      })
    );

    // Days off logged in the time sheet that have no vacation request behind them
    const coveredNames = new Set(vacationsToday.map((v) => v.employee_name));
    const dateStr = format(date, "yyyy-MM-dd");
    timeOffEntries.forEach((e) => {
      if (e.date !== dateStr || coveredNames.has(e.employee_name)) return;
      const label = timeOffLabel(e);
      if (!label) return;
      out.push({
        key: `timeoff-${e.id}`,
        kind: "vacation",
        filterKeys: ["vacations"],
        category: label,
        title: `${e.employee_name || label} (${label === "Sick day" ? "SICK" : "VAC"})`,
        details: [e.hours_worked ? `${e.hours_worked} hrs` : null],
        raw: e,
      });
    });

    getHolidaysForDate(date).forEach((h) => {
      const days = holidayDates(h);
      const dayIndex = days.indexOf(format(date, "yyyy-MM-dd")) + 1;
      out.push({
        key: `holiday-${h.id}`,
        kind: "holiday",
        filterKeys: ["holidays"],
        category: h.is_paid === false ? "Holiday (unpaid)" : "Paid holiday",
        title: h.name || "Holiday",
        subtitle: days.length > 1 ? `Day ${dayIndex} of ${days.length}` : null,
        details: [
          h.is_paid === false
            ? null
            : `${holidayTotalPaidHours(h)} paid hrs${days.length > 1 ? ` (${holidayDailyHours(h)}/day)` : ""}`,
          h.notes || null,
        ],
        raw: h,
      });
    });

    getBirthdaysForDate(date).forEach((e) =>
      out.push({
        key: `birthday-${e.id}`,
        kind: "birthday",
        filterKeys: ["birthdays"],
        category: "Birthday",
        title: e.full_name,
        subtitle: e.position || null,
        raw: e,
      })
    );

    // All-day entries first, then timed entries in chronological order.
    return out.sort((a, b) => {
      const at = a.timeMinutes ?? null;
      const bt = b.timeMinutes ?? null;
      if (at === null && bt === null) return 0;
      if (at === null) return -1;
      if (bt === null) return 1;
      return at - bt;
    });
  };

  const eventsForDay = (date) => {
    const encore = buildDayEvents(date);
    const overlay = google.enabled ? google.dayMap[format(date, "yyyy-MM-dd")] || [] : [];

    // Manager schedule tasks (dated tasks, calendar entries and project checklist
    // tasks). Anything already drawn from the same record is skipped so a task
    // never appears twice on one day.
    const dateStr = format(date, "yyyy-MM-dd");
    const drawnIds = new Set(encore.map((ev) => ev.raw?.id).filter(Boolean));
    const scheduled = canSeeManagerSchedules
      ? (managerSchedule?.rows || [])
          .filter((row) => row.date === dateStr && !drawnIds.has(row.id))
          .map((row) => ({
            key: `scheduled-${row.key}`,
            kind: "managerTask",
            filterKeys: ["tasks"],
            category: row.kind === "checklist" ? "Project task" : "Task",
            title: `${(row.owner_name || "").split(" ")[0]} · ${row.title}`,
            job: row.job || null,
            subtitle: row.job || null,
            completed: false,
            raw: row,
          }))
      : [];

    const merged = [...encore, ...scheduled, ...(overlay.length ? overlay.map(toCalendarEvent) : [])];
    // Google entries are governed by their own switch, so an Encore type filter
    // never hides them (and they never leak into the Encore types).
    return merged.filter((ev) => matchesDayFilters(ev, filters)).sort(sortDayEvents);
  };

  // --- View data ---
  const overdueCount = overdueProjects.length;

  const heading = (() => {
    // The approved layout names the range the same way its toolbar does.
    if (layout === "modern") return rangeTitle(view, selectedDate);
    switch (view) {
      case "week":
        return `${format(startOfWeek(currentMonth), "MMM d")} – ${format(endOfWeek(currentMonth), "MMM d, yyyy")}`;
      case "3months":
        return `${format(currentMonth, "MMM yyyy")} – ${format(addMonths(currentMonth, 2), "MMM yyyy")}`;
      case "6months":
        return `${format(currentMonth, "MMM yyyy")} – ${format(addMonths(currentMonth, 5), "MMM yyyy")}`;
      case "year":
        return format(currentMonth, "yyyy");
      default:
        return format(currentMonth, "MMMM yyyy");
    }
  })();

  const monthsToRender = view === "3months" ? 3 : view === "6months" ? 6 : view === "year" ? 12 : 1;
  const monthDates = Array.from({ length: monthsToRender }, (_, i) => addMonths(currentMonth, i));

  // Agenda: the focused day (today unless another day was chosen) plus the rest of
  // this month's days that have events, always including the focus so its (possibly
  // empty) schedule is visible.
  const agendaAnchor = (() => {
    const inRange = (d) => d >= startOfMonth(currentMonth) && d <= endOfMonth(currentMonth);
    const chosen = startOfDay(selectedDate || TODAY);
    if (inRange(chosen)) return chosen;
    if (inRange(TODAY)) return TODAY;
    return startOfDay(startOfMonth(currentMonth));
  })();

  const agendaAll = (() => {
    const start = startOfDay(startOfMonth(currentMonth));
    const end = startOfDay(endOfMonth(currentMonth));
    const days = [];
    for (let d = start; d <= end; d = addDays(d, 1)) {
      const events = eventsForDay(d);
      if (events.length > 0 || isSameDay(d, TODAY) || isSameDay(d, agendaAnchor)) days.push({ date: d, events });
    }
    return days;
  })();

  // Nothing before the focus is dropped — it collapses behind one control.
  const agendaEarlier = agendaAll.filter(({ date }) => date < agendaAnchor);
  const agendaDays = agendaAll.filter(({ date }) => date >= agendaAnchor);

  const cellClass = isPhone ? "h-[54px]" : tier === "tablet" ? "h-[88px]" : "h-[104px]";
  const maxTitles = isPhone ? 0 : tier === "tablet" ? 2 : 3;

  // Existing handlers, grouped for the shared day list.
  const dayActions = {
    toggleMeetingTask: (task) => updateTaskMutation.mutate({ id: task.id, data: { completed: !task.completed } }),
    toggleAssignedTask: (task) => {
      const next = task.status === "completed" ? "todo" : "completed";
      base44.entities.Task.update(task.id, { status: next }).then(() => {
        queryClient.invalidateQueries({ queryKey: ["assignmentTasks"] });
        queryClient.invalidateQueries({ queryKey: ["managerSchedules"] });
      });
    },
    toggleCleaning: (cs, slot, completed) =>
      updateCleaningScheduleMutation.mutate({
        id: cs.id,
        data: slot === "day1" ? { completed_day1: !completed } : { completed_day2: !completed },
      }),
    subCleaning: (cs, slot) => {
      setEditingSchedule({ ...cs, _subSlot: slot });
      setShowCleaningManager(true);
    },
    // A repeated date is a projection: it can never reach a record's own delete.
    toggleOccurrenceTask,
    skipOccurrence: handleSkipOccurrence,
    editItem: (ev) => setEditingItem(ev),
    deleteItem: (ev) => { if (ev?.isOccurrence) return; handleDeleteCalendarItem(ev); },
    // Read-only Google rows: a small detail card, never an edit.
    openGoogleEvent: (ev) => setGoogleDetail(ev),
  };

  // The approved layout shows one clicked event in the existing day-list row.
  // Each action is the same handler as before; the card closes first so the
  // dialog it opens (or the record it changes) is never left behind it.
  const modernActions = {
    ...dayActions,
    editItem: (ev) => { setModernDetail(null); dayActions.editItem(ev); },
    deleteItem: (ev) => { setModernDetail(null); dayActions.deleteItem(ev); },
    openGoogleEvent: (ev) => { setModernDetail(null); dayActions.openGoogleEvent(ev); },
    toggleMeetingTask: (task) => { setModernDetail(null); dayActions.toggleMeetingTask(task); },
    toggleAssignedTask: (task) => { setModernDetail(null); dayActions.toggleAssignedTask(task); },
    toggleCleaning: (cs, slot, completed) => {
      setModernDetail(null);
      dayActions.toggleCleaning(cs, slot, completed);
    },
    subCleaning: (cs, slot) => { setModernDetail(null); dayActions.subCleaning(cs, slot); },
  };

  const toggleModernSidebar = () => {
    if (isPhone) setDrawerOpen(true);
    else setSidebarOpen((open) => !open);
  };

  // The sidebar's mini month and jump-to-date hand back a Date or a "yyyy-MM-dd".
  const selectModernDay = (value) => {
    const next = typeof value === "string" ? parseDateKey(value) : value;
    if (next && !Number.isNaN(next.getTime())) selectDay(next);
  };

  const shiftModernMonth = (direction) => {
    const next = addMonths(selectedDate, direction);
    setSelectedDate(next);
    setCurrentMonth(next);
  };

  const openModernDay = (day) => {
    setSelectedDate(day);
    setCurrentMonth(day);
    setViewChoice("day");
  };

  // Classic <-> new keeps the selected day and only maps the view to one the
  // chosen layout offers.
  const switchLayout = () => {
    const next = layout === "modern" ? "classic" : "modern";
    setLayout(next);
    const allowed = next === "modern" ? MODERN_VIEWS : CLASSIC_VIEWS;
    setViewChoice(allowed.includes(view) ? view : "month");
    setShowEarlier(false);
  };

  const renderSelectedDay = () => {
    const date = selectedDate || TODAY;
    const isToday = isSameDay(date, TODAY);
    return (
      <div className="bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
              {isToday ? "Today" : "Selected day"}
            </p>
            <h2 className="truncate text-sm font-bold text-slate-900">{format(date, "EEEE, MMMM d")}</h2>
          </div>
          {isToday && overdueCount > 0 && (
            <span className="flex flex-shrink-0 items-center gap-1 rounded-full border border-red-200 bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
              <AlertTriangle className="h-3 w-3" />
              {overdueCount} overdue
            </span>
          )}
        </div>
        <DayEventsList events={eventsForDay(date)} actions={dayActions} />
      </div>
    );
  };

  if (isLoading) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center"><div className="text-slate-500">Loading calendar...</div></div>;
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-gradient-to-br from-slate-100 via-gray-50 to-slate-200">
      {/* Tabs stays as a plain shell so the existing dialogs below keep their place */}
      <Tabs defaultValue="calendar" className="flex h-full flex-col overflow-hidden">
        <TabsContent value="calendar" className="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden">
          <CalendarHeader
            section={section}
            onSection={setSection}
            canSeeManagers={canSeeManagerSchedules}
            canAddManagerTask={canAddManagerTask}
            canAssignManagerTask={currentUser?.role === "admin" && managerList.length > 0}
            onAddManagerTask={() => setShowManagerTaskDialog(true)}
            heading={heading}
            view={view}
            views={layout === "modern" ? MODERN_VIEW_OPTIONS : undefined}
            layout={layout}
            onToggleLayout={switchLayout}
            onToggleSidebar={toggleModernSidebar}
            hideFilters={layout === "modern"}
            onView={changeView}
            onPrev={() => moveRange(-1)}
            onNext={() => moveRange(1)}
            onToday={goToday}
            onAdd={handleOpenAdd}
            canManage={isAdmin}
            onRequestTimeOff={myEmployee ? () => openTimeOff(null) : undefined}
            onAddCleaningSchedule={() => {
              setShowGenerateDialog(true);
              setGenWeekStart(selectedDate ? format(selectedDate, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"));
            }}
            onCleaningSchedule={() => setShowCleaningManager(true)}
            filters={filters}
            onToggleFilter={toggleFilter}
            onResetFilters={resetFilters}
            showGoogle={shouldShowGoogleControl(google.eligible, google.status)}
            googleStatus={google.status}
            onOpenGoogle={() => setShowGoogleDialog(true)}
          />

          {section === "calendar" && layout === "modern" ? (
            <ModernCalendarView
              view={view}
              selectedDate={selectedDate}
              eventsForDay={eventsForDay}
              filters={filters}
              federalHolidays={federalHolidays}
              sidebarOpen={sidebarOpen}
              drawerOpen={drawerOpen}
              isNarrow={isPhone}
              managerTasks={canSeeManagerSchedules}
              onSelectDate={selectModernDay}
              onShiftMonth={shiftModernMonth}
              onToggleFilter={toggleFilter}
              onClearFilters={resetFilters}
              onToggleFederalHolidays={() => setFederalHolidays((value) => !value)}
              onOpenEvent={setModernDetail}
              onAddForDate={openAddForDate}
              onOpenDay={openModernDay}
              onCloseDrawer={() => setDrawerOpen(false)}
            />
          ) : section === "calendar" ? (
            <div className="flex min-h-0 flex-1 overflow-hidden">
              {/* One scroll region: the grid and the selected-day list share it on phone/tablet */}
              <div className="min-w-0 flex-1 overflow-y-auto">
                {view === "agenda" ? (
                  <AgendaList
                    days={agendaDays}
                    earlierDays={agendaEarlier}
                    showEarlier={showEarlier}
                    onToggleEarlier={() => setShowEarlier((v) => !v)}
                    actions={dayActions}
                    today={TODAY}
                    overdueCount={overdueCount}
                  />
                ) : (
                  <>
                    <div className="p-2 sm:p-3">
                      {view === "week" ? (
                        <WeekGridView
                          weekStart={startOfWeek(currentMonth)}
                          selectedDate={selectedDate}
                          today={TODAY}
                          eventsForDay={eventsForDay}
                          onSelectDate={selectDay}
                          compact={isPhone}
                          maxTitles={isPhone ? 1 : 4}
                          cellClass={isPhone ? "min-h-[110px]" : "min-h-[150px]"}
                        />
                      ) : (
                        <MonthGridView
                          months={monthDates}
                          selectedDate={selectedDate}
                          today={TODAY}
                          eventsForDay={eventsForDay}
                          onSelectDate={selectDay}
                          compact={isPhone}
                          maxTitles={maxTitles}
                          cellClass={cellClass}
                        />
                      )}
                    </div>

                    <CalendarLegend showGoogle={google.enabled} />

                    {tier !== "desktop" && (
                      <div className="border-t border-slate-200">{renderSelectedDay()}</div>
                    )}
                  </>
                )}
              </div>

              {/* Desktop shows the selected day alongside the grid when there is room */}
              {tier === "desktop" && view !== "agenda" && (
                <aside className="flex w-80 flex-shrink-0 flex-col overflow-hidden border-l border-slate-200 bg-white">
                  <div className="min-h-0 flex-1 overflow-y-auto">{renderSelectedDay()}</div>
                </aside>
              )}
            </div>
          ) : section === "managers" ? (
            <ManagerSchedulesTab
              onSelectDay={setManagerDay}
              onAddTask={canAddManagerTask ? () => setShowManagerTaskDialog(true) : undefined}
              managerName={managerSelf?.name || null}
              canManageAll={currentUser?.role === "admin"}
              currentUser={currentUser}
            />
          ) : (
            <RelatedScheduleSection section={section} onBack={() => setSection("calendar")} />
          )}
      {/* Add Dialog */}
      <AddCalendarItemDialog
        open={showAddDialog}
        onOpenChange={setShowAddDialog}
        addType={addType}
        onTypeChange={setAddType}
        formData={formData}
        setFormData={setFormData}
        onSubmit={handleSubmitAdd}
        employees={employees}
        projects={projects}
        contacts={contacts}
        canManage={isAdmin}
        lockedEmployee={isAdmin ? null : myEmployee}
      />

      <RequestTimeOffDialog
        open={showRequestTimeOff}
        onOpenChange={setShowRequestTimeOff}
        employee={myEmployee}
        defaultDate={
          timeOffDate || (selectedDate ? format(selectedDate, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"))
        }
      />

      <EditCalendarItemDialog
        item={editingItem}
        employees={employees}
        onOpenChange={(open) => { if (!open) setEditingItem(null); }}
        onSave={handleSaveCalendarItem}
        onDelete={handleDeleteCalendarItem}
        onSkipOccurrence={handleSkipOccurrence}
      />

      <ModernEventDetailsDialog
        detail={modernDetail}
        actions={modernActions}
        onClose={() => setModernDetail(null)}
      />

      <ManagerTaskDialog
        open={showManagerTaskDialog}
        onOpenChange={setShowManagerTaskDialog}
        owner={managerSelf}
        defaultDate={managerDay || selectedDate}
        managers={managerList}
        canAssign={currentUser?.role === "admin"}
        currentUser={currentUser}
      />

      <ProjectForm
        open={showProjectForm}
        onOpenChange={setShowProjectForm}
        onSubmit={handleSubmitProject}
        initialData={editingProject}
        isLoading={createProjectMutation.isPending || updateProjectMutation.isPending}
      />

      {/* Cleaning Schedule Manager */}
      <Dialog open={showCleaningManager} onOpenChange={(o) => { if (!o) { setEditingSchedule(null); setConfirmClearAll(false); } setShowCleaningManager(o); }}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <div className="flex items-center justify-between gap-2">
              <DialogTitle className="flex items-center gap-2"><Sparkles className="w-4 h-4 text-teal-600" />Cleaning Schedule</DialogTitle>
              <div className="flex items-center gap-2">
                {confirmClearAll ? (
                  <>
                    <span className="text-xs text-red-600 font-medium">Delete all {cleaningSchedules.length} schedules?</span>
                    <Button size="sm" variant="outline" className="h-7 text-xs border-red-300 text-red-600 hover:bg-red-50"
                      onClick={async () => {
                        await Promise.all(cleaningSchedules.map(cs => base44.entities.CleaningSchedule.delete(cs.id)));
                        queryClient.invalidateQueries({ queryKey: ["cleaningSchedules"] });
                        setConfirmClearAll(false);
                      }}
                    >Yes, delete all</Button>
                    <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setConfirmClearAll(false)}>Cancel</Button>
                  </>
                ) : (
                  <>
                    {cleaningSchedules.length > 0 && (
                      <Button size="sm" variant="outline" className="h-7 text-xs border-red-200 text-red-500 hover:bg-red-50 hover:border-red-400" onClick={() => setConfirmClearAll(true)}>
                        Clear All
                      </Button>
                    )}
                    <Button size="sm" className="bg-teal-600 hover:bg-teal-700 text-xs" onClick={() => { setShowCleaningManager(false); setShowGenerateDialog(true); setGenWeekStart(format(new Date(), "yyyy-MM-dd")); }}>
                      + Generate Schedule
                    </Button>
                  </>
                )}
              </div>
            </div>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {/* Current week editor — manage people & rotation pool */}
            <div className="mb-3 p-3 rounded-lg border border-amber-200 bg-amber-50/50">
              <h4 className="text-xs font-bold text-amber-800 uppercase tracking-wide mb-2">This Week — Manage & Swap</h4>
              <CleaningScheduleEditor />
            </div>

            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-1">Next 3 Rotations</h4>
            {cleaningSchedules.length === 0 && (
              <p className="text-sm text-slate-400 text-center py-8 italic">No cleaning schedules yet. Click "Generate Schedule" to create one.</p>
            )}
            {(() => {
              const pool = getRotationPool(cleaningSchedules, archivedNames);
              if (pool.length < 2) {
                return <p className="text-sm text-slate-400 text-center py-4 italic">Rotation pool needs at least 2 members.</p>;
              }
              const thisWeekMon = getWeekMonday(new Date());
              return [0, 1, 2].map(weekOffset => {
                const weekDate = new Date(thisWeekMon + "T00:00:00");
                weekDate.setDate(weekDate.getDate() + weekOffset * 7);
                const weekStr = format(weekDate, "yyyy-MM-dd");
                const pair = computeRotatingPair(cleaningSchedules, weekStr, pool, archivedNames);
                const exactMatch = cleaningSchedules.find(cs => cs.week_start === weekStr);
                const refCs = exactMatch || [...cleaningSchedules].filter(cs => cs.week_start).sort((a, b) => a.week_start.localeCompare(b.week_start)).pop();
                if (!refCs) return null;
                const day1People = (exactMatch?.day1_sub
                  ? [...(refCs.permanent_pair || []).filter(n => n !== exactMatch.day1_sub_for), exactMatch.day1_sub]
                  : (refCs.permanent_pair || [])
                ).filter(n => !archivedNames.has(n));
                const day2People = (exactMatch?.day2_sub
                  ? [...pair.filter(n => n !== exactMatch.day2_sub_for), exactMatch.day2_sub]
                  : pair
                ).filter(n => !archivedNames.has(n));
                const isCurrent = weekOffset === 0;

                return (
                  <div key={weekStr} className={`p-3 rounded-lg border ${isCurrent ? "bg-teal-50 border-teal-300" : "bg-white border-slate-200"}`}>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="font-semibold text-sm text-teal-900">
                        Week of {format(weekDate, "MMM d")}
                      </span>
                      {isCurrent && <span className="text-[10px] text-teal-700 bg-teal-200 px-1.5 rounded font-semibold">This Week</span>}
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-medium text-slate-600 w-20 flex-shrink-0">{refCs.day1_of_week || "Day 1"}:</span>
                        <div className="flex flex-wrap gap-1 flex-1">
                          {day1People.map(p => (
                            <span key={p} className="text-[10px] px-1.5 py-0.5 rounded-full bg-teal-100 text-teal-800">{p}</span>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-medium text-slate-600 w-20 flex-shrink-0">{refCs.day2_of_week || "Day 2"}:</span>
                        <div className="flex flex-wrap gap-1 flex-1">
                          {day2People.map(p => (
                            <span key={p} className="text-[10px] px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-800">{p}</span>
                          ))}
                        </div>
                      </div>
                    </div>
                    {refCs.notes && <p className="text-[11px] text-slate-500 mt-1">{refCs.notes}</p>}
                  </div>
                );
              });
            })()}
          </div>
        </DialogContent>
      </Dialog>

        </TabsContent>
      </Tabs>

      {/* Add / project / cleaning dialogs — unchanged, shared by every view */}
      {/* Generate Schedule Dialog */}
      <Dialog open={showGenerateDialog} onOpenChange={setShowGenerateDialog}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Generate Cleaning Schedule</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Starting Week (Monday)</Label>
                <Input type="date" value={genWeekStart} onChange={e => setGenWeekStart(e.target.value)} />
              </div>
              <div>
                <Label>Number of Weeks</Label>
                <Select value={String(genWeekCount)} onValueChange={v => setGenWeekCount(parseInt(v))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{[2,3,4,6,8,12,26,52].map(n => <SelectItem key={n} value={String(n)}>{n} weeks</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label>Day 1 (permanent pair)</Label>
                <Select value={genDay1} onValueChange={setGenDay1}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{["Monday","Tuesday","Wednesday","Thursday","Friday"].map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label>Day 2 (rotating)</Label>
                <Select value={genDay2} onValueChange={setGenDay2}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{["Monday","Tuesday","Wednesday","Thursday","Friday"].map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label>Permanent Pair <span className="text-slate-400 font-normal">(always clean together on Day 1 only)</span></Label>
              <div className="flex flex-wrap gap-1.5 mt-2 border rounded-lg p-2 bg-slate-50">
                {employees.map(emp => {
                  const sel = genPair.includes(emp.full_name);
                  return (
                    <button key={emp.id}
                      onClick={() => setGenPair(prev => sel ? prev.filter(n => n !== emp.full_name) : prev.length < 2 ? [...prev, emp.full_name] : prev)}
                      className={`px-2.5 py-1 rounded-full text-xs border transition-all ${sel ? "bg-teal-600 text-white border-teal-600" : "bg-white text-slate-600 border-slate-300 hover:border-teal-400"}`}
                    >{emp.full_name}</button>
                  );
                })}
              </div>
              {genPair.length > 0 && <p className="text-xs text-teal-700 mt-1">Pair: {genPair.join(" + ")}</p>}
              {genPair.length === 2 && <p className="text-[11px] text-slate-400">Max 2 selected</p>}
            </div>

            <div>
              <Label>Rotation Pool <span className="text-slate-400 font-normal">(pairs rotate on Day 2, two per week)</span></Label>
              <div className="flex flex-wrap gap-1.5 mt-2 border rounded-lg p-2 bg-slate-50">
                {employees.filter(e => !genPair.includes(e.full_name)).map(emp => {
                  const sel = genRotators.includes(emp.full_name);
                  return (
                    <button key={emp.id}
                      onClick={() => setGenRotators(prev => sel ? prev.filter(n => n !== emp.full_name) : [...prev, emp.full_name])}
                      className={`px-2.5 py-1 rounded-full text-xs border transition-all ${sel ? "bg-purple-600 text-white border-purple-600" : "bg-white text-slate-600 border-slate-300 hover:border-purple-400"}`}
                    >{emp.full_name}</button>
                  );
                })}
              </div>
              {genRotators.length > 0 && <p className="text-xs text-purple-700 mt-1">Rotation: {genRotators.join(" → ")} (repeating)</p>}
            </div>

            <div>
              <Label>Notes (optional)</Label>
              <Input value={genNotes} onChange={e => setGenNotes(e.target.value)} placeholder="e.g. Shop floor + bathroom" />
            </div>

            {genPair.length === 2 && genRotators.length >= 2 && genWeekStart && (
              <div className="bg-teal-50 border border-teal-200 rounded-lg p-3 text-xs text-teal-800 space-y-1">
                <p className="font-semibold">Preview:</p>
                {Array.from({ length: Math.min(genWeekCount, 4) }, (_, i) => {
                  const d = new Date(genWeekStart + "T00:00:00");
                  d.setDate(d.getDate() + i * 7);
                  const pairStart = (i * 2) % genRotators.length;
                  const p1 = genRotators[pairStart % genRotators.length];
                  const p2 = genRotators[(pairStart + 1) % genRotators.length];
                  const rotPair = p1 === p2 ? p1 : `${p1} + ${p2}`;
                  return (
                    <p key={i}>Week of {format(d, "MMM d")}: {genDay1} — <span className="text-teal-700">{genPair.join(" + ")}</span> · {genDay2} — <span className="text-purple-700">{rotPair}</span></p>
                  );
                })}
                {genWeekCount > 4 && <p className="text-slate-500">...and {genWeekCount - 4} more weeks</p>}
              </div>
            )}

            <div className="flex gap-2 justify-end pt-1">
              <Button variant="outline" onClick={() => setShowGenerateDialog(false)}>Cancel</Button>
              <Button
                onClick={handleGenerateSchedule}
                disabled={!genWeekStart || genPair.length < 2 || genRotators.length < 2}
                className="bg-teal-600 hover:bg-teal-700"
              >
                Generate {genWeekCount} Weeks
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <GoogleCalendarDialog
        open={showGoogleDialog}
        onOpenChange={setShowGoogleDialog}
        overlay={google}
        rangeLabel={googleRangeLabel}
      />

      <GoogleEventDialog event={googleDetail} onOpenChange={(open) => { if (!open) setGoogleDetail(null); }} />
    </div>
  );
}