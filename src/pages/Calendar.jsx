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
  addMonths, addDays, isWithinInterval, startOfDay, differenceInCalendarDays
} from "date-fns";
import { parseDate } from "@/lib/parseDate";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Textarea } from "@/components/ui/textarea";
import ProjectForm from "../components/projects/ProjectForm";
import CalendarHeader from "@/components/calendar/CalendarHeader";
import MonthGridView, { WeekGridView } from "@/components/calendar/MonthGridView";
import AgendaList from "@/components/calendar/AgendaList";
import DayEventsList from "@/components/calendar/DayEventsList";
import CalendarLegend from "@/components/calendar/CalendarLegend";
import { matchesFilters } from "@/components/calendar/calendarFilters";
import AppointmentTab from "../components/calendar/AppointmentTab";
import InstallsTab from "../components/calendar/InstallsTab";
import DesignMeetingTab from "../components/calendar/DesignMeetingTab";
import CleaningScheduleEditor from "@/components/dashboard/CleaningScheduleEditor";
import { getWeekMonday, getRotationPool, computeRotatingPair } from "@/components/dashboard/cleaningRotation";
import useViewportTier from "@/hooks/useViewportTier";
import { Tabs, TabsContent } from "@/components/ui/tabs";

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

const isProjectOverdue = (project) => {
  if (!project.estimated_completion) return false;
  if (project.status === "completed") return false;
  return parseLocalDate(project.estimated_completion) < TODAY;
};

export default function CalendarPage() {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [addType, setAddType] = useState(null);
  const [formData, setFormData] = useState({});
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [newTask, setNewTask] = useState("");
  // Multi-select event-type filters. An empty set shows everything, which is the
  // same default the old single "All Events" filter had.
  const [filters, setFilters] = useState(() => new Set());
  // null = device default (Agenda on phones, Month on iPad/desktop). An explicit
  // choice is kept for the rest of the session.
  const [viewChoice, setViewChoice] = useState(null);
  const [section, setSection] = useState("calendar");
  // Agenda: earlier dates in the period stay one tap away instead of sitting above today.
  const [showEarlier, setShowEarlier] = useState(false);
  const tier = useViewportTier();
  const isPhone = tier === "narrow";
  const view = viewChoice ?? (isPhone ? "agenda" : "month");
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
  const { data: tasks = [] } = useQuery({ queryKey: ["tasks"], queryFn: () => base44.entities.MeetingTask.list() });
  const { data: employees = [] } = useQuery({ queryKey: ["employees"], queryFn: () => base44.entities.Employee.list() });
  const archivedNames = new Set(employees.filter(e => e.archived).map(e => e.full_name));
  const { data: contacts = [] } = useQuery({ queryKey: ["contacts"], queryFn: () => base44.entities.Contact.list() });
  const { data: bathroomCleanings = [] } = useQuery({ queryKey: ["bathroomCleanings"], queryFn: () => base44.entities.BathroomCleaning.list() });
  const { data: vacations = [] } = useQuery({ queryKey: ["vacations"], queryFn: () => base44.entities.Vacation.list() });
  const { data: cleaningSchedules = [] } = useQuery({ queryKey: ["cleaningSchedules"], queryFn: () => base44.entities.CleaningSchedule.list() });
  const { data: installAppointments = [] } = useQuery({ queryKey: ["InstallAppointment"], queryFn: () => base44.entities.InstallAppointment.list("date", 500) });
  const { data: deliveryAppointments = [] } = useQuery({ queryKey: ["DeliveryAppointment"], queryFn: () => base44.entities.DeliveryAppointment.list("date", 500) });
  const { data: assignedTasks = [] } = useQuery({ queryKey: ["assignmentTasks"], queryFn: () => base44.entities.Task.list("-created_date", 200) });
  const { data: generalMeetings = [] } = useQuery({ queryKey: ["generalMeetings"], queryFn: () => base44.entities.GeneralMeeting.list("date", 500) });
  const { data: timelineEvents = [] } = useQuery({ queryKey: ["timelineEvents"], queryFn: () => base44.entities.TimelineEvent.list("sort_order", 500) });

  const [currentUser, setCurrentUser] = useState(null);
  useEffect(() => { base44.auth.me().then(setCurrentUser); }, []);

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
    mutationFn: (data) => base44.entities.GeneralMeeting.create(data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["generalMeetings"] }); setShowAddDialog(false); setFormData({}); }
  });

  const deleteGeneralMeetingMutation = useMutation({
    mutationFn: (id) => base44.entities.GeneralMeeting.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["generalMeetings"] })
  });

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
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["tasks"] }); setNewTask(""); }
  });

  const updateTaskMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.MeetingTask.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks"] })
  });

  const deleteTaskMutation = useMutation({
    mutationFn: (id) => base44.entities.MeetingTask.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks"] })
  });

  const createInstallMutation = useMutation({
    mutationFn: (data) => base44.entities.InstallAppointment.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["InstallAppointment"] });
      setShowAddDialog(false);
      setFormData({});
    }
  });

  const handleOpenAdd = (type) => {
    const defaultDate = selectedDate ? format(selectedDate, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd");
    setAddType(type);
    setFormData({ date: defaultDate });
    if (type === "project") { setEditingProject({ start_date: defaultDate }); setShowProjectForm(true); }
    else setShowAddDialog(true);
  };

  const handleSubmitAdd = () => {
    if (addType === "presenter" && formData.presenter_name) createPresenterMutation.mutate(formData);
    else if (addType === "designMeeting" && formData.client_name) createDesignMeetingMutation.mutate(formData);
    else if (addType === "bathroomCleaning" && formData.assigned_to?.length > 0) createBathroomCleaningMutation.mutate(formData);
    else if (addType === "vacation" && formData.employee_id && formData.start_date && formData.end_date) {
      const employee = employees.find(e => e.id === formData.employee_id);
      createVacationMutation.mutate({ employee_id: formData.employee_id, employee_name: employee?.full_name || "", start_date: formData.start_date, end_date: formData.end_date, status: "approved", notes: formData.notes || undefined });
    } else if (addType === "generalMeeting" && formData.title && formData.date) {
      createGeneralMeetingMutation.mutate({ title: formData.title, date: formData.date, time: formData.time || undefined, description: formData.description || undefined, location: formData.location || undefined, attendees: formData.attendees || [] });
    } else if (addType === "task" && formData.task) {
      createTaskMutation.mutate({ task: formData.task, date: formData.date, assignee: formData.assignee || undefined, completed: false });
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
      createTaskMutation.mutate({ task: newTask.trim(), date: dateToUse, completed: false });
    }
  };

  const handleSubmitProject = (data) => {
    if (editingProject?.id) updateProjectMutation.mutate({ id: editingProject.id, data });
    else createProjectMutation.mutate(data);
  };

  // --- Data helpers ---
  const getPresenterForDate = (date) => presenters.find(p => p.date === format(date, "yyyy-MM-dd"));
  const getDesignMeetingsForDate = (date) => designMeetings.filter(m => m.date === format(date, "yyyy-MM-dd"));
  const getTasksForDate = (date) => tasks.filter(t => t.date === format(date, "yyyy-MM-dd"));
  const getInstallsForDate = (date) => installAppointments.filter(a => a.date === format(date, "yyyy-MM-dd") && a.status !== "cancelled" && a.status !== "completed");
  const getDeliveriesForDate = (date) => deliveryAppointments.filter(a => a.date === format(date, "yyyy-MM-dd") && a.status !== "cancelled" && a.status !== "delivered");
  const getGeneralMeetingsForDate = (date) => generalMeetings.filter(m => m.date === format(date, "yyyy-MM-dd"));
  const getAssignedTasksForDate = (date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    const isAdmin = currentUser?.role === "admin";
    return assignedTasks.filter(t => t.due_date === dateStr && (isAdmin || t.assigned_to_email === currentUser?.email));
  };
  const getBathroomCleaningsForDate = (date) => bathroomCleanings.filter(c => c.date === format(date, "yyyy-MM-dd"));
  const getVacationsForDate = (date) => vacations.filter(v => isWithinInterval(date, { start: parseDate(v.start_date), end: parseDate(v.end_date) }));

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

  const rangeFor = (viewName, month) => {
    switch (viewName) {
      case "week": return { start: startOfWeek(month), end: endOfWeek(month) };
      case "3months": return { start: startOfMonth(month), end: endOfMonth(addMonths(month, 2)) };
      case "6months": return { start: startOfMonth(month), end: endOfMonth(addMonths(month, 5)) };
      case "year": return { start: startOfMonth(month), end: endOfMonth(addMonths(month, 11)) };
      default: return { start: startOfMonth(month), end: endOfMonth(month) };
    }
  };
  const { start: monthStart, end: monthEnd } = rangeFor(view, currentMonth);

  // Where focus lands when the visible period moves: the same day of the month
  // (clamped to that month's end) inside the new range, so the selected-day heading
  // always describes a day that is actually on screen.
  const focusForRange = (viewName, month, from) => {
    const base = startOfDay(from || TODAY);
    if (viewName === "week") {
      const offset = Math.min(Math.max(differenceInCalendarDays(base, startOfWeek(currentMonth)), 0), 6);
      return addDays(startOfWeek(month), offset);
    }
    const first = startOfMonth(month);
    return new Date(first.getFullYear(), first.getMonth(), Math.min(base.getDate(), endOfMonth(first).getDate()));
  };

  // Previous/next moves the range and the focus together.
  const moveRange = (delta) => {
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
        subtitle: m.project_name || null,
        time: m.time ? clockLabel(m.time) : null,
        timeMinutes: m.time ? clockMinutes(m.time) : null,
        raw: m,
      })
    );

    getGeneralMeetingsForDate(date).forEach((m) =>
      out.push({
        key: `general-${m.id}`,
        kind: "generalMeeting",
        filterKeys: ["meetings"],
        category: "General meeting",
        title: m.title || "General meeting",
        details: [m.location, m.description, m.attendees?.length ? `Attendees: ${m.attendees.join(", ")}` : null],
        time: m.time ? clockLabel(m.time) : null,
        timeMinutes: m.time ? clockMinutes(m.time) : null,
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
        subtitle: a.client_name || null,
        details: [a.driver ? `Driver: ${a.driver}` : null],
        time: a.time ? clockLabel(a.time) : null,
        timeMinutes: a.time ? clockMinutes(a.time) : null,
        raw: a,
      })
    );

    getTasksForDate(date).forEach((t) =>
      out.push({
        key: `task-${t.id}`,
        kind: "task",
        filterKeys: ["tasks"],
        category: "Task",
        title: t.task || "Task",
        completed: !!t.completed,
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

    getVacationsForDate(date).forEach((v) =>
      out.push({
        key: `vacation-${v.id}`,
        kind: "vacation",
        filterKeys: ["vacations"],
        category: "Time off",
        title: v.employee_name || "Time off",
        details: [v.notes || null],
        raw: v,
      })
    );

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

  const eventsForDay = (date) => buildDayEvents(date).filter((ev) => matchesFilters(ev, filters));

  // --- View data ---
  const overdueCount = overdueProjects.length;

  const heading = (() => {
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
      base44.entities.Task.update(task.id, { status: next }).then(() =>
        queryClient.invalidateQueries({ queryKey: ["assignmentTasks"] })
      );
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
    deleteMeeting: (id) => deleteGeneralMeetingMutation.mutate(id),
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
            heading={heading}
            view={view}
            onView={changeView}
            onPrev={() => moveRange(-1)}
            onNext={() => moveRange(1)}
            onToday={goToday}
            onAdd={handleOpenAdd}
            onAddCleaningSchedule={() => {
              setShowGenerateDialog(true);
              setGenWeekStart(selectedDate ? format(selectedDate, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"));
            }}
            onCleaningSchedule={() => setShowCleaningManager(true)}
            filters={filters}
            onToggleFilter={toggleFilter}
            onResetFilters={resetFilters}
          />

          {section === "calendar" ? (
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

                    <CalendarLegend />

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
          ) : (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="flex flex-shrink-0 items-center gap-2 border-b border-slate-200 bg-white/60 px-3 py-1.5">
                <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={() => setSection("calendar")}>
                  <ChevronLeft className="h-3.5 w-3.5" /> Calendar
                </Button>
                <span className="text-xs font-semibold text-slate-600">
                  {section === "design" ? "Design Meetings" : section === "install" ? "Installs" : "Deliveries"}
                </span>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">
                {section === "design" && <DesignMeetingTab />}
                {section === "install" && <InstallsTab />}
                {section === "delivery" && <AppointmentTab type="delivery" />}
              </div>
            </div>
          )}
      {/* Add Dialog */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {addType === "presenter" && "Add Meeting Presenter"}
                {addType === "designMeeting" && "Add Design Meeting"}
                {addType === "task" && "Add Task"}
                {addType === "bathroomCleaning" && "Add Bathroom Cleaning"}
                {addType === "vacation" && "Add Vacation"}
                {addType === "generalMeeting" && "Add General Meeting"}
                {addType === "install" && "Schedule Install"}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="date">Date</Label>
                <Input id="date" type="date" value={formData.date || ""} onChange={(e) => setFormData({ ...formData, date: e.target.value })} />
              </div>

              {addType === "presenter" && (
                <>
                  <div>
                    <Label>Presenter Name</Label>
                    <Select value={formData.presenter_name || ""} onValueChange={(v) => setFormData({ ...formData, presenter_name: v })}>
                      <SelectTrigger><SelectValue placeholder="Select team member" /></SelectTrigger>
                      <SelectContent>{employees.filter(e => !e.archived).map(e => <SelectItem key={e.id} value={e.full_name}>{e.full_name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label>Time</Label><Input type="time" value={formData.time || ""} onChange={(e) => setFormData({ ...formData, time: e.target.value })} /></div>
                </>
              )}

              {addType === "designMeeting" && (
                <>
                  <div>
                    <Label>Client Name *</Label>
                    <div className="flex gap-2">
                      <Input value={formData.client_name || ""} onChange={(e) => setFormData({ ...formData, client_name: e.target.value })} placeholder="Enter client name" className="flex-1" />
                      {contacts.length > 0 && (
                        <Select value="" onValueChange={(id) => { const c = contacts.find(x => x.id === id); if (c) setFormData(p => ({ ...p, client_name: c.name })); }}>
                          <SelectTrigger className="w-36"><SelectValue placeholder="From contacts" /></SelectTrigger>
                          <SelectContent>{contacts.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                        </Select>
                      )}
                    </div>
                  </div>
                  <div><Label>Project Name</Label><Input value={formData.project_name || ""} onChange={(e) => setFormData({ ...formData, project_name: e.target.value })} placeholder="Enter project name" /></div>
                  <div><Label>Time</Label><Input type="time" value={formData.time || ""} onChange={(e) => setFormData({ ...formData, time: e.target.value })} /></div>
                  <div><Label>Notes</Label><Textarea value={formData.notes || ""} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} placeholder="Meeting notes..." /></div>
                </>
              )}

              {addType === "task" && (
                <>
                  <div><Label>Task *</Label><Input value={formData.task || ""} onChange={(e) => setFormData({ ...formData, task: e.target.value })} placeholder="Enter task description" /></div>
                  <div><Label>Assign To</Label><Input value={formData.assignee || ""} onChange={(e) => setFormData({ ...formData, assignee: e.target.value })} placeholder="Person's name (optional)" /></div>
                </>
              )}

              {addType === "generalMeeting" && (
                <>
                  <div><Label>Title *</Label><Input value={formData.title || ""} onChange={(e) => setFormData({ ...formData, title: e.target.value })} placeholder="Meeting title" /></div>
                  <div><Label>Time</Label><Input type="time" value={formData.time || ""} onChange={(e) => setFormData({ ...formData, time: e.target.value })} /></div>
                  <div><Label>Location</Label><Input value={formData.location || ""} onChange={(e) => setFormData({ ...formData, location: e.target.value })} placeholder="e.g. Conference Room, Zoom" /></div>
                  <div>
                    <Label>Attendees</Label>
                    <div className="flex flex-wrap gap-1.5 mt-2 border rounded-lg p-2 bg-slate-50 max-h-40 overflow-y-auto">
                      {employees.map(emp => {
                        const selected = (formData.attendees || []).includes(emp.full_name);
                        return (
                          <button key={emp.id} type="button"
                            onClick={() => {
                              const cur = formData.attendees || [];
                              setFormData({ ...formData, attendees: selected ? cur.filter(n => n !== emp.full_name) : [...cur, emp.full_name] });
                            }}
                            className={`px-2.5 py-1 rounded-full text-xs border transition-all ${selected ? "bg-rose-500 text-white border-rose-500" : "bg-white text-slate-600 border-slate-300 hover:border-rose-400"}`}
                          >{emp.full_name}</button>
                        );
                      })}
                    </div>
                  </div>
                  <div><Label>Notes / Agenda</Label><Textarea value={formData.description || ""} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Agenda or meeting notes..." /></div>
                </>
              )}

              {addType === "bathroomCleaning" && (
                <>
                  <div>
                    <Label>Assign To *</Label>
                    <div className="space-y-2 mt-2 max-h-48 overflow-y-auto">
                      {employees.map((emp) => (
                        <div key={emp.id} className="flex items-center gap-2">
                          <Checkbox id={`c-${emp.id}`} checked={formData.assigned_to?.includes(emp.full_name) || false}
                            onCheckedChange={(checked) => {
                              const cur = formData.assigned_to || [];
                              setFormData({ ...formData, assigned_to: checked ? [...cur, emp.full_name] : cur.filter(n => n !== emp.full_name) });
                            }} />
                          <Label htmlFor={`c-${emp.id}`} className="cursor-pointer font-normal">{emp.full_name}</Label>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div><Label>Notes</Label><Textarea value={formData.notes || ""} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} placeholder="Additional notes..." /></div>
                </>
              )}

              {addType === "vacation" && (
                <>
                  <div>
                    <Label>Employee *</Label>
                    <Select value={formData.employee_id || ""} onValueChange={(v) => setFormData({ ...formData, employee_id: v })}>
                      <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
                      <SelectContent>{employees.map(e => <SelectItem key={e.id} value={e.id}>{e.full_name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label>Start Date *</Label><Input type="date" value={formData.start_date || ""} onChange={(e) => setFormData({ ...formData, start_date: e.target.value })} /></div>
                  <div><Label>End Date *</Label><Input type="date" value={formData.end_date || ""} onChange={(e) => setFormData({ ...formData, end_date: e.target.value })} /></div>
                  <div><Label>Notes</Label><Textarea value={formData.notes || ""} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} placeholder="Vacation notes..." /></div>
                </>
              )}

              {addType === "install" && (
                <>
                  <div>
                    <Label>Project *</Label>
                    <Select value={formData.project_id || ""} onValueChange={(v) => setFormData({ ...formData, project_id: v })}>
                      <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                      <SelectContent>{projects.filter(p => !p.archived).map(p => <SelectItem key={p.id} value={p.id}>{p.project_name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label>Time</Label><Input type="time" value={formData.time || ""} onChange={(e) => setFormData({ ...formData, time: e.target.value })} /></div>
                  <div>
                    <Label>Crew</Label>
                    <div className="flex flex-wrap gap-1.5 mt-2 border rounded-lg p-2 bg-slate-50 max-h-40 overflow-y-auto">
                      {employees.filter(emp => !emp.archived).map(emp => {
                        const selected = (formData.crew || []).includes(emp.full_name);
                        return (
                          <button key={emp.id} type="button"
                            onClick={() => {
                              const cur = formData.crew || [];
                              setFormData({ ...formData, crew: selected ? cur.filter(n => n !== emp.full_name) : [...cur, emp.full_name] });
                            }}
                            className={`px-2.5 py-1 rounded-full text-xs border transition-all ${selected ? "bg-orange-500 text-white border-orange-500" : "bg-white text-slate-600 border-slate-300 hover:border-orange-400"}`}
                          >{emp.full_name}</button>
                        );
                      })}
                    </div>
                  </div>
                  <div><Label>Notes</Label><Textarea value={formData.notes || ""} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} placeholder="Install notes..." /></div>
                </>
              )}

              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => setShowAddDialog(false)}>Cancel</Button>
                <Button onClick={handleSubmitAdd} disabled={
                  (addType === "presenter" && !formData.presenter_name) ||
                  (addType === "designMeeting" && !formData.client_name) ||
                  (addType === "task" && !formData.task) ||
                  (addType === "bathroomCleaning" && (!formData.assigned_to || formData.assigned_to.length === 0)) ||
                  (addType === "vacation" && (!formData.employee_id || !formData.start_date || !formData.end_date)) ||
                  (addType === "generalMeeting" && !formData.title) ||
                  (addType === "install" && !formData.project_id)
                  }>Add</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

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
    </div>
  );
}