import { useState, useMemo, useEffect, useRef } from "react";
import { parseDate } from "@/lib/parseDate";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { format, differenceInDays, addDays } from "date-fns";
import { Eye, Plus, ChevronDown, CheckCircle2, Trash2, X, Loader2, ExternalLink, CalendarDays } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import TimelineChecklist from "@/components/projects/TimelineChecklist";
import TimelineStatusSelector from "@/components/projects/TimelineStatusSelector";
import PhaseRoomsChecklist from "@/components/projects/PhaseRoomsChecklist";
import { getProgressStatus, statusUpdateFields, STATUS_BADGE_CLASSES, STATUS_BAR_COLOR } from "@/components/projects/timelineStatus";
import { calcOrdersCompletion, ordersStatusFromPct } from "@/components/projects/ordersCompletion";

const DEFAULT_MILESTONES = [
  { event_name: "Design", event_type: "phase", color: "#3b82f6", sort_order: 0 },
  { event_name: "Orders", event_type: "phase", color: "#f59e0b", sort_order: 1 },
  { event_name: "Prep", event_type: "phase", color: "#8b5cf6", sort_order: 2 },
  { event_name: "Production", event_type: "phase", color: "#f97316", sort_order: 3 },
  { event_name: "Install", event_type: "phase", color: "#14b8a6", sort_order: 4 },
  { event_name: "Complete", event_type: "milestone", color: "#22c55e", sort_order: 5 },
];

const TYPE_COLORS = { phase: "#3b82f6", milestone: "#f59e0b", event: "#64748b" };
const COMPLETED_COLOR = "#22c55e";
const LABEL_COL_WIDTH = 140;

const DEFAULT_DATE_RANGES = [[0, 14], [14, 28], [28, 42], [42, 84], [84, 98], [98, 98]];

const DEFAULT_CHECKLISTS = {
  Design: ["Initial measurements", "Draft drawings", "Client approval", "Finalize specs"],
  Orders: ["Confirm cabinet list", "Order materials", "Order hardware", "Confirm delivery date"],
  Prep: ["Cut list ready", "Materials staged", "Hardware pulled", "Job packet complete"],
  Production: ["Face frames built", "Boxes assembled", "Finish applied", "QC inspection"],
  Install: ["Schedule crew", "Site prep", "Cabinets installed", "Touch-ups complete"],
  Complete: ["Final walkthrough", "Client sign-off", "Invoice sent", "Project closed"],
};

function parseChecklist(str) {
  if (!str) return [];
  try { const p = JSON.parse(str); return Array.isArray(p) ? p : []; } catch { return []; }
}

function checklistCompletion(items) {
  if (!items || items.length === 0) return 0;
  return Math.round((items.filter(i => i.done).length / items.length) * 100);
}

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function addDaysStr(dateStr, days) {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

function formatRange(startStr, endStr) {
  if (!startStr) return "";
  const start = format(parseDate(startStr), "M/d");
  if (!endStr) return start;
  const end = format(parseDate(endStr), "M/d");
  if (start === end) return start;
  return `${start} - ${end}`;
}

export default function ProjectTimelineSection({ project }) {
  const queryClient = useQueryClient();
  const [clientView, setClientView] = useState(false);
  const [expandedRows, setExpandedRows] = useState({});
  const [showForm, setShowForm] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [newChecklistText, setNewChecklistText] = useState({});

  const { data: events = [], isLoading } = useQuery({
    queryKey: ["timelineEvents", project?.id],
    queryFn: () => base44.entities.TimelineEvent.filter({ project_id: project.id }, "sort_order"),
    enabled: !!project?.id,
  });

  // Auto-seed a default 6-phase timeline (Design → Complete) for projects with
  // no timeline yet — new projects and existing ones that never got one.
  // Projects with any existing events (including cleared-by-user ones) are left untouched.
  const seededRef = useRef(new Set());
  useEffect(() => {
    if (!project?.id || isLoading || events.length > 0) return;
    if (seededRef.current.has(project.id)) return;
    seededRef.current.add(project.id);
    base44.functions.invoke('seedTimelineEvents', { data: { id: project.id, project_name: project.project_name, start_date: project.start_date } })
      .then(() => queryClient.invalidateQueries({ queryKey: ["timelineEvents", project.id] }))
      .catch((err) => { console.error("Failed to seed timeline:", err); seededRef.current.delete(project.id); });
  }, [project?.id, isLoading, events.length, queryClient]);

  // ProjectOrder records drive the auto-calculated "Orders" milestone %.
  const { data: projectOrders = [] } = useQuery({
    queryKey: ["projectOrders", project?.id],
    queryFn: () => base44.entities.ProjectOrder.filter({ project_id: project.id }),
    enabled: !!project?.id,
  });

  // Live-recalculate whenever order records change (status updates on the
  // Orders board reflect here immediately, no stale cached value).
  useEffect(() => {
    if (!project?.id) return;
    const unsub = base44.entities.ProjectOrder.subscribe((event) => {
      if (event?.data?.project_id === project.id) {
        queryClient.invalidateQueries({ queryKey: ["projectOrders", project.id] });
      }
    });
    return unsub;
  }, [project?.id, queryClient]);

  const ordersPct = useMemo(() => calcOrdersCompletion(projectOrders), [projectOrders]);

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.TimelineEvent.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["timelineEvents", project.id] }),
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.TimelineEvent.create({ ...data, project_id: project.id, project_name: project.project_name }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["timelineEvents", project.id] }); setShowForm(false); setEditingEvent(null); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.TimelineEvent.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["timelineEvents", project.id] }); setShowForm(false); setEditingEvent(null); },
  });

  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const clearAllMutation = useMutation({
    mutationFn: () => base44.entities.TimelineEvent.bulkUpdate(
      events.map(e => ({ id: e.id, start_date: null, end_date: null }))
    ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["timelineEvents", project.id] });
      setShowClearConfirm(false);
    },
  });

  const showOnCalendar = project?.show_on_calendar !== false;
  const toggleCalendarVisibility = useMutation({
    mutationFn: (visible) => base44.entities.Project.update(project.id, { show_on_calendar: visible }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["projects"] }); queryClient.invalidateQueries({ queryKey: ["project", project.id] }); },
  });

  const sortedEvents = useMemo(() => [...events].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)), [events]);
  const visibleEvents = clientView ? sortedEvents.filter(e => e.is_client_visible !== false) : sortedEvents;

  const eventsWithCompletion = visibleEvents.map(e => {
    const checklist = parseChecklist(e.checklist);
    let completion = e.is_completed ? 100 : checklistCompletion(checklist);
    let status = getProgressStatus(e);
    // "Orders" milestone % is auto-calculated from real ProjectOrder records.
    if (e.event_name === "Orders" && ordersPct !== null) {
      completion = ordersPct;
      status = ordersStatusFromPct(ordersPct);
    }
    return { ...e, _checklist: checklist, _completion: completion, _status: status };
  });

  // Overall progress = average across the 6 default milestones
  const defaultMilestoneNames = DEFAULT_MILESTONES.map(dm => dm.event_name);
  const defaultMilestones = eventsWithCompletion.filter(e => defaultMilestoneNames.includes(e.event_name));
  const overallProgress = defaultMilestones.length > 0
    ? Math.round(defaultMilestones.reduce((sum, e) => sum + e._completion, 0) / defaultMilestones.length)
    : 0;

  // Gantt date range
  const { minDate, maxDate, totalDays } = useMemo(() => {
    if (eventsWithCompletion.length === 0) {
      const today = new Date();
      return { minDate: today, maxDate: addDays(today, 90), totalDays: 90 };
    }
    const dates = eventsWithCompletion
      .flatMap(e => [e.start_date, e.end_date].filter(Boolean).map(d => parseDate(d)))
      .filter(d => !isNaN(d));
    if (dates.length === 0) {
      const today = new Date();
      return { minDate: today, maxDate: addDays(today, 90), totalDays: 90 };
    }
    let min = new Date(Math.min(...dates));
    let max = new Date(Math.max(...dates));
    // Pad each end by a week so milestones aren't jammed against the chart edges
    min = addDays(min, -7);
    max = addDays(max, 7);
    if (min >= max) max = addDays(min, 30);
    return { minDate: min, maxDate: max, totalDays: Math.max(1, differenceInDays(max, min)) };
  }, [eventsWithCompletion]);

  const today = new Date();
  const todayPct = Math.max(0, Math.min(100, (differenceInDays(today, minDate) / totalDays) * 100));

  const monthLabels = useMemo(() => {
    const labels = [];
    const cur = new Date(minDate.getFullYear(), minDate.getMonth(), 1);
    while (cur <= maxDate) {
      const pct = (differenceInDays(cur, minDate) / totalDays) * 100;
      labels.push({ label: format(cur, "MMM"), pct });
      cur.setMonth(cur.getMonth() + 1);
    }
    return labels;
  }, [minDate, maxDate, totalDays]);

  const getBarStyle = (event) => {
    const start = parseDate(event.start_date);
    const end = parseDate(event.end_date || event.start_date);
    const isDiamond = event.event_type === "milestone" || (event.start_date === event.end_date);
    const daysFromStart = differenceInDays(start, minDate);
    const duration = Math.max(1, differenceInDays(end, start) + 1);
    const leftPct = (daysFromStart / totalDays) * 100;
    const widthPct = (duration / totalDays) * 100;
    const status = event._status || getProgressStatus(event);
    const statusColor = STATUS_BAR_COLOR[status];
    const color = statusColor || (event.color || TYPE_COLORS[event.event_type] || TYPE_COLORS.event);
    return { leftPct, widthPct: Math.max(widthPct, 1.5), color, isDiamond };
  };

  const toggleExpand = (id) => setExpandedRows(prev => ({ ...prev, [id]: !prev[id] }));

  const saveChecklist = (event, newChecklist) => {
    const allDone = newChecklist.length > 0 && newChecklist.every(i => i.done);
    const wasCompleted = getProgressStatus(event) === "completed";
    updateMutation.mutate({
      id: event.id,
      data: {
        checklist: JSON.stringify(newChecklist),
        is_completed: allDone,
        progress_status: allDone ? "completed" : (wasCompleted ? "in_progress" : getProgressStatus(event)),
        completed_date: allDone && !wasCompleted ? format(new Date(), "yyyy-MM-dd") : (!allDone ? null : event.completed_date),
      },
    });
  };

  const handleChecklistToggle = (event, itemId) => {
    saveChecklist(event, event._checklist.map(item =>
      item.id === itemId ? { ...item, done: !item.done, done_at: !item.done ? new Date().toISOString() : null } : item
    ));
  };

  const handleAddChecklistItem = (event) => {
    const text = (newChecklistText[event.id] || "").trim();
    if (!text) return;
    saveChecklist(event, [...event._checklist, { id: makeId(), label: text, done: false, done_at: null }]);
    setNewChecklistText(prev => ({ ...prev, [event.id]: "" }));
  };

  const handleDeleteChecklistItem = (event, itemId) => {
    saveChecklist(event, event._checklist.filter(item => item.id !== itemId));
  };

  const handleBarClick = (event) => {
    if (clientView) return;
    setEditingEvent(event);
    setShowForm(true);
  };

  const handleFormSubmit = (data) => {
    if (editingEvent) {
      updateMutation.mutate({ id: editingEvent.id, data });
    } else {
      const maxSort = Math.max(0, ...events.map(e => e.sort_order ?? 0));
      createMutation.mutate({ ...data, sort_order: maxSort + 1 });
    }
  };

  // Install phase room tick-off. Rooms live on the Project record and are shared with
  // the project's room cards, so there is one source of truth for room completion.
  const projectRooms = project?.rooms || [];
  const roomsDone = projectRooms.filter(r => r.completed).length;
  const roomsPct = projectRooms.length ? Math.round((roomsDone / projectRooms.length) * 100) : 0;
  const installPhase = events.find(e => e.event_name === "Install") || null;

  const setInstallPhaseComplete = async (complete) => {
    if (!project?.id) return;
    if (installPhase) {
      await base44.entities.TimelineEvent.update(installPhase.id, {
        is_completed: complete,
        progress_status: complete ? "completed" : "in_progress",
        completed_date: complete ? format(new Date(), "yyyy-MM-dd") : null,
      });
      queryClient.invalidateQueries({ queryKey: ["timelineEvents", project.id] });
    }
    await base44.entities.Project.update(project.id, { installation_complete: complete });
    queryClient.invalidateQueries({ queryKey: ["project", project.id] });
    queryClient.invalidateQueries({ queryKey: ["projects"] });
  };

  const showSpinner = isLoading;

  return (
    <Card className="p-4 sm:p-6 bg-white border-0 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h2 className="text-lg font-semibold text-slate-900">Project Timeline</h2>
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50">
            <CalendarDays className={showOnCalendar ? "w-4 h-4 text-indigo-600" : "w-4 h-4 text-slate-400"} />
            <span className="text-sm font-medium text-slate-700 hidden sm:inline">On Calendar</span>
            <Switch
              checked={showOnCalendar}
              disabled={toggleCalendarVisibility.isPending}
              onCheckedChange={(v) => toggleCalendarVisibility.mutate(v)}
            />
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50">
            <Eye className={clientView ? "w-4 h-4 text-amber-600" : "w-4 h-4 text-slate-400"} />
            <span className="text-sm font-medium text-slate-700 hidden sm:inline">Client View</span>
            <Switch checked={clientView} onCheckedChange={setClientView} />
          </div>
          {!clientView && (
            <>
              {events.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1 text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                  onClick={() => setShowClearConfirm(true)}
                  title="Clear all dates from this project's timeline (keeps the milestone rows)"
                >
                  <Trash2 className="w-4 h-4" /> Clear Timeline
                </Button>
              )}
              <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700 gap-1" onClick={() => { setEditingEvent(null); setShowForm(true); }}>
                <Plus className="w-4 h-4" /> Add Event
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Overall Progress */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm text-slate-500">Overall Progress</span>
          <span className="text-sm font-semibold text-slate-700">{overallProgress}%</span>
        </div>
        <Progress value={overallProgress} className="h-3 bg-slate-100" />
      </div>

      {/* Gantt Chart */}
      {showSpinner ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
        </div>
      ) : eventsWithCompletion.length === 0 ? (
        <div className="text-center py-8 text-slate-400 text-sm">No timeline events.</div>
      ) : (
        <div className="overflow-x-auto">
          <div className="min-w-[600px]">
            {/* Rows + Today line overlay */}
            <div className="relative">
              <div className="space-y-0 relative z-10">
                {eventsWithCompletion.map(event => {
                  const style = getBarStyle(event);
                  const status = event._status || getProgressStatus(event);
                  const isExpanded = expandedRows[event.id];
                  const navLink = event.event_name === "Orders"
                    ? `${createPageUrl("OrdersBoard")}?project_id=${project.id}`
                    : event.event_name === "Prep"
                      ? `${createPageUrl("ShopProduction")}?tab=job_packets&project_id=${project.id}`
                      : event.event_name === "Production"
                        ? createPageUrl("ShopProduction")
                        : null;
                  return (
                    <div key={event.id} className="border-b border-slate-100">
                      <div className="flex items-stretch h-11">
                        {/* Label column */}
                        <div className="flex items-center pr-2 flex-shrink-0" style={{ width: LABEL_COL_WIDTH }}>
                          {!clientView && (
                            <ChevronDown
                              className={cn("w-3.5 h-3.5 flex-shrink-0 text-slate-400 cursor-pointer hover:text-slate-600 transition-transform", !isExpanded && "-rotate-90")}
                              onClick={() => toggleExpand(event.id)}
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => handleBarClick(event)}
                            className="flex items-center gap-1 text-sm font-medium text-slate-700 hover:text-slate-900 truncate flex-1 text-left min-w-0"
                          >
                            <span className="truncate" title={event.event_name}>{event.event_name}</span>
                          </button>
                          {!clientView && navLink && (
                            <Link to={navLink} className="ml-0.5 flex-shrink-0 text-slate-400 hover:text-amber-600 transition-colors" title={`Open ${event.event_name}`}>
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          )}
                          <span className={cn(
                            "ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0",
                            STATUS_BADGE_CLASSES[status]
                          )}>{event._completion}%</span>
                          {status === "completed" && <CheckCircle2 className="w-3.5 h-3.5 text-green-500 flex-shrink-0" />}
                          {status === "in_progress" && <span className="w-2 h-2 rounded-full bg-orange-500 flex-shrink-0" title="In progress" />}
                        </div>
                        {/* Bar area */}
                        <div className="flex-1 relative bg-slate-50/50">
                          {!event.start_date ? (
                            <span className="absolute inset-0 flex items-center px-3 text-[11px] text-slate-300 select-none pointer-events-none">No dates set</span>
                          ) : style.isDiamond ? (
                            <button
                              type="button"
                              disabled={clientView}
                              onClick={() => handleBarClick(event)}
                              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-10 group"
                              style={{ left: `${style.leftPct}%` }}
                            >
                              <div className="w-4 h-4 rotate-45 rounded-sm shadow-md transition-transform group-hover:scale-125" style={{ backgroundColor: style.color }} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={clientView}
                              onClick={() => handleBarClick(event)}
                              className={cn(
                                "absolute top-1/2 -translate-y-1/2 rounded-md shadow-sm transition-all flex items-center px-2 z-10 overflow-hidden",
                                !clientView && "group hover:shadow-md hover:brightness-110 cursor-pointer"
                              )}
                              style={{ left: `${style.leftPct}%`, width: `${style.widthPct}%`, backgroundColor: style.color, height: "24px" }}
                            >
                              <div className="absolute inset-y-0 left-0 bg-white/30" style={{ width: `${event._completion}%` }} />
                              <span className="text-[10px] font-bold text-white truncate relative z-10 flex items-center gap-1">
                                {status === "completed" && <CheckCircle2 className="w-3 h-3 flex-shrink-0" />}
                                {formatRange(event.start_date, event.end_date)}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Install rooms summary — stays readable while the phase is collapsed */}
                      {event.event_name === "Install" && projectRooms.length > 0 && (
                        <div className="flex items-center gap-2 pb-1.5" style={{ paddingLeft: 20 }}>
                          <span className="text-[11px] font-medium text-slate-500">
                            {roomsDone} of {projectRooms.length} rooms installed
                          </span>
                          <div className="h-1.5 w-20 rounded-full bg-slate-200 overflow-hidden">
                            <div className="h-full rounded-full bg-teal-500 transition-all" style={{ width: `${roomsPct}%` }} />
                          </div>
                        </div>
                      )}

                      {/* Expandable checklist */}
                      {isExpanded && (
                        <div className="mb-2 pl-2" style={{ paddingLeft: LABEL_COL_WIDTH + 8 }}>
                          {event.event_name === "Install" && !clientView && (
                            <div className="mb-2">
                              <PhaseRoomsChecklist
                                project={project}
                                rooms={projectRooms}
                                phase={event}
                                onPhaseComplete={() => setInstallPhaseComplete(true)}
                                onPhaseReopen={() => setInstallPhaseComplete(false)}
                              />
                            </div>
                          )}
                          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                            {event._checklist.length === 0 && !clientView && (
                              <p className="text-xs text-slate-400">No checklist items yet.</p>
                            )}
                            {event._checklist.map(item => (
                              <div key={item.id} className="flex items-center gap-2 group text-sm">
                                {clientView ? (
                                  <span className="text-slate-500">{item.done ? "✅" : "○"}</span>
                                ) : (
                                  <Checkbox checked={item.done} onCheckedChange={() => handleChecklistToggle(event, item.id)} />
                                )}
                                <span className={cn("flex-1", item.done ? "text-slate-400 line-through" : "text-slate-700")}>{item.label}</span>
                                {item.done && item.done_at && (
                                  <span className="text-[10px] text-slate-400">{format(new Date(item.done_at), "M/d h:mm a")}</span>
                                )}
                                {!clientView && (
                                  <button onClick={() => handleDeleteChecklistItem(event, item.id)} className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-600">
                                    <X className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            ))}
                            {!clientView && (
                              <div className="flex items-center gap-2 pt-1">
                                <Input
                                  value={newChecklistText[event.id] || ""}
                                  onChange={e => setNewChecklistText(prev => ({ ...prev, [event.id]: e.target.value }))}
                                  onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); handleAddChecklistItem(event); } }}
                                  placeholder="+ Add item..."
                                  className="h-7 text-xs"
                                />
                                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => handleAddChecklistItem(event)} disabled={!(newChecklistText[event.id] || "").trim()}>
                                  <Plus className="w-3 h-3" />
                                </Button>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Today line — spans full height of chart area */}
              {todayPct > 0 && todayPct < 100 && (
                <div className="absolute top-0 bottom-0 left-0 right-0 flex pointer-events-none z-0">
                  <div style={{ width: LABEL_COL_WIDTH }} className="flex-shrink-0" />
                  <div className="flex-1 relative h-full">
                    <div className="absolute top-0 bottom-0 border-l-2 border-dashed border-red-500" style={{ left: `${todayPct}%` }}>
                      <span className="absolute top-0 left-0 -translate-x-1/2 -translate-y-full text-[10px] font-bold text-red-500 bg-white px-1 rounded whitespace-nowrap">Today</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Month axis */}
            <div className="flex items-stretch border-t border-slate-200 mt-1">
              <div style={{ width: LABEL_COL_WIDTH }} className="flex-shrink-0" />
              <div className="flex-1 relative h-7">
                {monthLabels.map((m, i) => (
                  <span key={i} className="absolute text-xs font-medium text-slate-500 -translate-x-1/2" style={{ left: `${m.pct}%` }}>{m.label}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Events Confirmation */}
      <Dialog open={showClearConfirm} onOpenChange={setShowClearConfirm}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Clear all timeline dates?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">
            This will clear the start and end dates from all <span className="font-semibold text-slate-900">{events.length}</span> timeline {events.length === 1 ? "event" : "events"} for this project. The milestone rows (Design, Orders, Prep, etc.) will stay — only their date ranges are removed so you can re-plan from scratch. Continue?
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setShowClearConfirm(false)} disabled={clearAllMutation.isPending}>Cancel</Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => clearAllMutation.mutate()}
              disabled={clearAllMutation.isPending}
            >
              {clearAllMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Clear All
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add/Edit Event Dialog */}
      {showForm && (
        <EventEditDialog
          open={showForm}
          onOpenChange={(o) => { setShowForm(o); if (!o) setEditingEvent(null); }}
          onSubmit={handleFormSubmit}
          onDelete={editingEvent ? () => deleteMutation.mutate(editingEvent.id) : null}
          editingEvent={editingEvent}
          checklistItems={editingEvent?._checklist || []}
          onSaveChecklist={editingEvent ? (newItems) => saveChecklist(editingEvent, newItems) : null}
          isLoading={updateMutation.isPending || createMutation.isPending || deleteMutation.isPending}
        />
      )}
    </Card>
  );
}

function EventEditDialog({ open, onOpenChange, onSubmit, onDelete, editingEvent, checklistItems, onSaveChecklist, isLoading }) {
  const emptyForm = { event_name: "", event_type: "phase", start_date: "", end_date: "", color: "", is_client_visible: true, progress_status: "not_started", notes: "", all_day: true, multi_day: false, start_time: "", end_time: "", show_on_calendar: true };
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    if (open) {
      setForm(editingEvent ? {
        event_name: editingEvent.event_name || "",
        event_type: editingEvent.event_type || "phase",
        start_date: editingEvent.start_date || "",
        end_date: editingEvent.end_date || "",
        color: editingEvent.color || "",
        is_client_visible: editingEvent.is_client_visible !== false,
        progress_status: getProgressStatus(editingEvent),
        notes: editingEvent.notes || "",
        all_day: !editingEvent.start_time,
        multi_day: !!(editingEvent.end_date && editingEvent.end_date !== editingEvent.start_date),
        start_time: editingEvent.start_time || "",
        end_time: editingEvent.end_time || "",
        show_on_calendar: editingEvent.show_on_calendar !== false,
      } : emptyForm);
    }
  }, [open, editingEvent]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.event_name.trim()) return;
    const data = {
      event_name: form.event_name.trim(),
      event_type: form.event_type,
      // Single-day events keep end_date = start_date (the form hides End Date unless "Multi-day" is checked)
      start_date: form.start_date || "",
      end_date: (form.multi_day ? (form.end_date || form.start_date) : form.start_date) || "",
      start_time: form.all_day ? "" : form.start_time,
      end_time: form.all_day ? "" : form.end_time,
      color: form.color || undefined,
      is_client_visible: form.is_client_visible,
      show_on_calendar: form.show_on_calendar,
      notes: form.notes || undefined,
      ...statusUpdateFields(form.progress_status, editingEvent),
    };
    onSubmit(data);
  };

  const previewColor = form.color || TYPE_COLORS[form.event_type] || "#64748b";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{editingEvent ? "Edit Event" : "Add Timeline Event"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Event Name <span className="text-red-500">*</span></Label>
            <Input value={form.event_name} onChange={e => setForm(f => ({ ...f, event_name: e.target.value }))} placeholder="e.g., Cabinet Installation" required autoFocus />
          </div>
          <div className="space-y-1.5">
            <Label>Event Type</Label>
            <Select value={form.event_type} onValueChange={v => setForm(f => ({ ...f, event_type: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="phase">Phase</SelectItem>
                <SelectItem value="milestone">Milestone</SelectItem>
                <SelectItem value="event">Event</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>{form.multi_day ? "Dates" : "Date"}</Label>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
                <Checkbox checked={form.multi_day} onCheckedChange={v => setForm(f => ({ ...f, multi_day: !!v }))} />
                Multi-day
              </label>
            </div>
            <div className={form.multi_day ? "grid grid-cols-2 gap-3" : ""}>
              <div className="space-y-1.5">
                <Label className="text-xs text-slate-400">{form.multi_day ? "Start" : "Event date"}</Label>
                <Input type="date" value={form.start_date} onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))} />
              </div>
              {form.multi_day && (
                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-400">End</Label>
                  <Input type="date" value={form.end_date} onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))} />
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5">
            <div>
              <Label className="cursor-pointer">All Day</Label>
              <p className="text-xs text-slate-400">Turn off to add a time</p>
            </div>
            <Switch checked={form.all_day} onCheckedChange={v => setForm(f => ({ ...f, all_day: v }))} />
          </div>

          {!form.all_day && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Start Time</Label>
                <Input type="time" value={form.start_time} onChange={e => setForm(f => ({ ...f, start_time: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>End Time</Label>
                <Input type="time" value={form.end_time} onChange={e => setForm(f => ({ ...f, end_time: e.target.value }))} />
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Color</Label>
            <div className="flex items-center gap-2">
              <Input type="color" value={previewColor} onChange={e => setForm(f => ({ ...f, color: e.target.value }))} className="w-12 h-9 p-1 cursor-pointer" />
              <Input value={form.color} onChange={e => setForm(f => ({ ...f, color: e.target.value }))} placeholder={`Default: ${TYPE_COLORS[form.event_type]}`} className="flex-1" />
              {form.color && <Button type="button" variant="outline" size="sm" onClick={() => setForm(f => ({ ...f, color: "" }))}>Reset</Button>}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Progress Status</Label>
            <TimelineStatusSelector value={form.progress_status} onChange={v => setForm(f => ({ ...f, progress_status: v }))} />
          </div>
          <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5">
            <div>
              <Label className="cursor-pointer">Client Visible</Label>
              <p className="text-xs text-slate-400">Show in client view</p>
            </div>
            <Switch checked={form.is_client_visible} onCheckedChange={v => setForm(f => ({ ...f, is_client_visible: v }))} />
          </div>
          <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5">
            <div>
              <Label className="cursor-pointer">Show on Calendar</Label>
              <p className="text-xs text-slate-400">Display as a bar on the main Calendar page</p>
            </div>
            <Switch checked={form.show_on_calendar} onCheckedChange={v => setForm(f => ({ ...f, show_on_calendar: v }))} />
          </div>
          {editingEvent && onSaveChecklist && (
            <div className="space-y-1.5">
              <Label>Checklist</Label>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <TimelineChecklist items={checklistItems} onSave={onSaveChecklist} />
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} placeholder="Optional notes..." />
          </div>
          <DialogFooter>
            {editingEvent && onDelete && (
              <Button type="button" variant="destructive" className="mr-auto" onClick={onDelete} disabled={isLoading}>
                <Trash2 className="w-4 h-4" /> Delete
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={isLoading || !form.event_name.trim()}>
              {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {editingEvent ? "Save Changes" : "Add Event"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}