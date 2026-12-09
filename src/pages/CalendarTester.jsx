import { useEffect, useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import useViewportTier from "@/hooks/useViewportTier";
import { useAuth } from "@/lib/AuthContext";
import { canViewManagerSchedules } from "@/lib/managerRoster";
import {
  buildEncoreTesterEvents,
  buildFederalHolidayTesterEvents,
  filterTesterEvents,
  useEncoreCalendarSources,
} from "@/lib/encoreCalendarRead";
import {
  buildManagerTesterEvents,
  managerRowsFor,
  undatedManagerRows,
} from "@/lib/managerSchedulePreview";
import {
  canOverlayManagerTasks,
  eventsOnDay,
  overlayManagerEvents,
} from "@/lib/testerMonthAgenda";
import {
  canSaveQuickAdd,
  draftToSampleEvent,
  quickDraftFor,
  transferDraftToSample,
} from "@/lib/testerQuickAdd";
import { useManagerSchedules } from "@/components/calendar/useManagerSchedules";
import TesterToolbar from "@/components/calendar-tester/TesterToolbar";
import TesterSidebar from "@/components/calendar-tester/TesterSidebar";
import WeekTimeGrid from "@/components/calendar-tester/WeekTimeGrid";
import MonthView from "@/components/calendar-tester/MonthView";
import ScheduleView from "@/components/calendar-tester/ScheduleView";
import EventEditorDialog from "@/components/calendar-tester/EventEditorDialog";
import DayEventsDialog from "@/components/calendar-tester/DayEventsDialog";
import LiveEventDetailsDialog from "@/components/calendar-tester/LiveEventDetailsDialog";
import LiveCalendarState from "@/components/calendar-tester/LiveCalendarState";
import LivePartialNotice from "@/components/calendar-tester/LivePartialNotice";
import ManagerCalendarState from "@/components/calendar-tester/ManagerCalendarState";
import ManagerNoDateStrip from "@/components/calendar-tester/ManagerNoDateStrip";
import MonthDayAgenda from "@/components/calendar-tester/MonthDayAgenda";
import QuickAddDialog from "@/components/calendar-tester/QuickAddDialog";
import {
  DEFAULT_TESTER_VIEW,
  buildSampleEvents,
  clearStoredEvents,
  loadStoredEvents,
  minutesFromTime,
  parseDateKey,
  rangeTitle,
  saveStoredEvents,
  shiftDate,
  startOfWeekMonday,
  timeFromMinutes,
  timezoneLabel,
  toDateKey,
  weekDays,
} from "@/components/calendar-tester/testerData";

const SAMPLE_CALENDARS_ON = { shop: true, installs: true, design: true, tasks: true };

// The Encore build runs once per range without the type filters, so the month
// agenda can list every type while the grid keeps its own filter.
const NO_FILTERS = new Set();

export default function CalendarTester() {
  const tier = useViewportTier();
  const isNarrow = tier === "narrow";
  const { user } = useAuth();

  // "live" = Current Encore, read-only, the viewer's own calendar.
  // "managers" = the Calendar's Manager Schedules roll-up, read-only.
  // "sample" = the existing editable sandbox.
  const [mode, setMode] = useState("live");
  // Month on every viewport; a mode switch never resets it (handleModeChange
  // only closes dialogs), so the view and the selected day carry over.
  const [view, setView] = useState(DEFAULT_TESTER_VIEW);
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [events, setEvents] = useState(() => loadStoredEvents() || buildSampleEvents());
  const [visible, setVisible] = useState(SAMPLE_CALENDARS_ON);
  const [liveFilters, setLiveFilters] = useState(() => new Set());
  const [managerFilter, setManagerFilter] = useState("all");
  const [federalHolidays, setFederalHolidays] = useState(true);
  // Off by default: Current Encore draws its own events only until this is on.
  const [showManagerTasks, setShowManagerTasks] = useState(false);
  const [liveDetail, setLiveDetail] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editor, setEditor] = useState(null);
  const [dayDialog, setDayDialog] = useState(null);
  const [quickAdd, setQuickAdd] = useState(null);
  const [notice, setNotice] = useState(null);
  const [now, setNow] = useState(() => new Date());

  const timezone = useMemo(() => timezoneLabel(), []);
  const isLive = mode === "live";

  // The Calendar tab's own sources, read as the signed-in viewer and only while
  // this mode is showing. Nothing is fetched for Sample data.
  const { sources, status: liveLoad, missingLabels, errorKind, cooldownLeft, retry } =
    useEncoreCalendarSources({
      enabled: isLive && Boolean(user),
      viewerEmail: user?.email || null,
    });

  // The same managers-only access the Calendar tab uses for its Manager Schedules
  // tab, over the roster already in the app. Shared with the Calendar's own
  // employees query, and never polled from here.
  // An admin passes without a roster, so no read is made for one; anyone else is
  // checked against it, and only outside the Sample sandbox.
  const needsRoster = Boolean(user) && user.role !== "admin" && mode !== "sample";

  const { data: employees = [], isFetched: employeesFetched } = useQuery({
    queryKey: ["employees"],
    queryFn: () => base44.entities.Employee.list(),
    enabled: needsRoster,
    staleTime: 10 * 60 * 1000,
    refetchInterval: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 0,
  });

  const canSeeManagers = Boolean(user) && canViewManagerSchedules(user, employees);
  const inManagerMode = mode === "managers";
  const isManager = inManagerMode && canSeeManagers;
  // Current Encore draws the same roll-up beside its own events, but only while
  // the viewer is allowed it and has switched it on.
  const overlaysManagers = canOverlayManagerTasks({ isLive, canSeeManagers, showManagerTasks });

  // The Calendar's own manager roll-up, read through the same hook and endpoint
  // it uses. Nothing is read until the access check passes, and it never polls.
  // Both modes share one query key, so switching between them reuses the cache.
  const managerQuery = useManagerSchedules({
    enabled: isManager || overlaysManagers,
    staleTime: 5 * 60 * 1000,
    refetchInterval: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 0,
  });

  // Exactly the days the current view is showing.
  const liveDays = useMemo(() => {
    if (view === "day") return [selectedDate];
    if (view === "week") return weekDays(selectedDate);
    if (view === "month") {
      return eachDayOfInterval({
        start: startOfWeek(startOfMonth(selectedDate), { weekStartsOn: 1 }),
        end: endOfWeek(endOfMonth(selectedDate), { weekStartsOn: 1 }),
      });
    }
    return Array.from({ length: 14 }, (_, index) => addDays(startOfWeekMonday(selectedDate), index));
  }, [view, selectedDate]);

  const liveAllEvents = useMemo(
    () =>
      isLive
        ? buildEncoreTesterEvents(liveDays, sources, user, NO_FILTERS, { federalHolidays })
        : [],
    [isLive, liveDays, sources, user, federalHolidays]
  );

  const managerDayKeys = useMemo(() => liveDays.map(toDateKey), [liveDays]);

  const managerRows = useMemo(
    () => managerRowsFor(managerQuery.data?.rows || [], managerFilter),
    [managerQuery.data, managerFilter]
  );

  // Dated rows land on the same Day/Week/Month/Schedule grids; undated ones wait
  // in the "No date yet" list. The federal holiday layer is the only extra.
  const managerEvents = useMemo(() => {
    if (!isManager) return [];
    const tasks = buildManagerTesterEvents(
      managerQuery.data?.rows || [],
      managerDayKeys,
      managerFilter
    );
    const holidays = federalHolidays ? buildFederalHolidayTesterEvents(managerDayKeys) : [];
    return [...holidays, ...tasks];
  }, [isManager, managerQuery.data, managerDayKeys, managerFilter, federalHolidays]);

  const undatedManager = useMemo(() => undatedManagerRows(managerRows), [managerRows]);

  // Dated manager rows no Encore event already covers, matched on the source
  // record key the backend assigns rather than on a matching title or date.
  const overlayEvents = useMemo(() => {
    if (!overlaysManagers) return [];
    return overlayManagerEvents({
      rows: managerQuery.data?.rows || [],
      dayKeys: managerDayKeys,
      encoreEvents: liveAllEvents,
    });
  }, [overlaysManagers, managerQuery.data, managerDayKeys, liveAllEvents]);

  const encoreEvents = useMemo(
    () => (isLive ? filterTesterEvents(liveAllEvents, liveFilters) : []),
    [isLive, liveAllEvents, liveFilters]
  );

  const sampleEvents = events.filter((event) => visible[event.calendar]);

  // The grid keeps the overlay beside the filtered Encore events; the month
  // agenda reads the same day without the type filters.
  const activeEvents = isLive
    ? [...encoreEvents, ...overlayEvents]
    : isManager
      ? managerEvents
      : sampleEvents;

  const modeEvents = isLive
    ? [...liveAllEvents, ...overlayEvents]
    : isManager
      ? managerEvents
      : sampleEvents;

  const agendaEvents = eventsOnDay(modeEvents, toDateKey(selectedDate));

  const liveStatus = !isLive
    ? "ready"
    : !user
      ? "auth"
      : liveLoad === "failed"
        ? "error"
        : liveLoad === "loading" || liveLoad === "idle"
          ? "loading"
          : liveLoad === "partial"
            ? "partial"
            : encoreEvents.length === 0
              ? "empty"
              : "ready";

  // Manager Schedules: the access check comes first, so a viewer the Calendar tab
  // would not let in never causes a read and sees why.
  const managerErrorStatus = managerQuery.error?.response?.status;
  const managerStatus = !user
    ? "auth"
    : needsRoster && !employeesFetched
      ? "checking"
      : !canSeeManagers
        ? "denied"
        : managerQuery.isError
          ? managerErrorStatus === 403
            ? "denied"
            : managerErrorStatus === 401
              ? "auth"
              : managerErrorStatus === 429
                ? "throttled"
                : "error"
          : managerQuery.isLoading
            ? "loading"
            : "ready";

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Only the sample sandbox is stored, and only while it is the active mode.
  useEffect(() => {
    if (mode !== "sample") return;
    saveStoredEvents(events);
  }, [events, mode]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(null), notice.undo ? 6000 : 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Nothing live survives a different account.
  useEffect(() => {
    setLiveDetail(null);
    setEditor(null);
    setDayDialog(null);
  }, [user?.email]);

  const pickDate = (value) => {
    const next = typeof value === "string" ? parseDateKey(value) : value;
    if (next && !Number.isNaN(next.getTime())) setSelectedDate(next);
  };

  const shift = (direction) => setSelectedDate((prev) => shiftDate(view, prev, direction));
  const goToday = () => setSelectedDate(new Date());

  const handleModeChange = (next) => {
    if (next === mode) return;
    setEditor(null);
    setDayDialog(null);
    setLiveDetail(null);
    setQuickAdd(null);
    setNotice(null);
    setMode(next);
  };

  const toggleCalendar = (id) => setVisible((prev) => ({ ...prev, [id]: !prev[id] }));

  const toggleLiveFilter = (id) =>
    setLiveFilters((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleSidebar = () => {
    if (isNarrow) setDrawerOpen(true);
    else setSidebarOpen((prev) => !prev);
  };

  const openCreate = (payload = {}) => {
    const date = payload.date || toDateKey(selectedDate);
    const start = payload.start || "09:00";
    const end =
      payload.end ||
      timeFromMinutes(Math.min((minutesFromTime(start) ?? 9 * 60) + 60, 23 * 60 + 59));

    setEditor({
      mode: "create",
      draft: {
        id: null,
        title: "",
        calendar: "shop",
        date,
        allDay: Boolean(payload.allDay),
        start,
        end,
        location: "",
        notes: "",
      },
    });
    setDrawerOpen(false);
  };

  const openEdit = (item) => {
    setDayDialog(null);
    setEditor({ mode: "edit", draft: item });
  };

  const openLiveDetail = (item) => {
    setDayDialog(null);
    setLiveDetail(item);
  };

  const openEvent = mode === "sample" ? openEdit : openLiveDetail;

  // The read-only modes have no quick create: an empty slot just moves the focus.
  const handleEmptySlot = (payload) => {
    if (mode !== "sample") {
      pickDate(payload.date);
      return;
    }
    openCreate(payload);
  };

  const handleSave = (form) => {
    if (form.id) {
      setEvents((prev) =>
        prev.map((event) => (event.id === form.id ? { ...event, ...form } : event))
      );
    } else {
      const id = `tester-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      setEvents((prev) => [...prev, { ...form, id }]);
    }
    // Never leave a saved event hidden behind a toggled-off calendar.
    setVisible((prev) => ({ ...prev, [form.calendar]: true }));
    setEditor(null);
    setNotice({ text: form.id ? "Sample event updated" : "Sample event added" });
  };

  const handleDelete = (id) => {
    const removed = events.find((event) => event.id === id);
    setEvents((prev) => prev.filter((event) => event.id !== id));
    setEditor(null);
    setNotice({
      text: "Sample event deleted",
      undo: removed ? () => setEvents((prev) => [...prev, removed]) : null,
    });
  };

  const handleMove = (id, patch) => {
    setEvents((prev) => prev.map((event) => (event.id === id ? { ...event, ...patch } : event)));
    setNotice({ text: "Moved — sample data only" });
  };

  const handleReset = () => {
    clearStoredEvents();
    setEvents(buildSampleEvents());
    setVisible(SAMPLE_CALENDARS_ON);
    setSelectedDate(new Date());
    setEditor(null);
    setDayDialog(null);
    setNotice({ text: "Sample data reset" });
  };

  const openDayView = (date) => {
    setDayDialog(null);
    setSelectedDate(date);
    setView("day");
  };

  // Month quick add: a blank cell click selects the day first, then opens this.
  const openQuickAdd = (value) => {
    const next = typeof value === "string" ? parseDateKey(value) : value || selectedDate;
    if (!next || Number.isNaN(next.getTime())) return;
    pickDate(next);
    setQuickAdd({ draft: quickDraftFor(toDateKey(next)) });
  };

  const updateQuickDraft = (patch) =>
    setQuickAdd((prev) => (prev ? { draft: { ...prev.draft, ...patch } } : prev));

  // Only Sample data saves, through the same sample save path the editor uses.
  const saveQuickAdd = () => {
    // The gate is checked here too: a read-only preview has no write path.
    if (!quickAdd || !canSaveQuickAdd(mode)) return;
    handleSave(draftToSampleEvent(quickAdd.draft));
    setQuickAdd(null);
  };

  // Carries the draft into the sandbox. Nothing is stored until Add is pressed.
  const tryQuickAddInSample = () => {
    if (!quickAdd) return;
    setEditor(null);
    setDayDialog(null);
    setLiveDetail(null);
    setNotice(null);
    setMode("sample");
    setQuickAdd({ draft: transferDraftToSample(quickAdd.draft) });
  };

  const dataLabel = isLive ? "Encore" : isManager ? "manager" : "sample";
  const itemNoun = isManager ? "task" : "event";
  const readOnlyGrid = mode !== "sample";

  const agendaEmptyHint = isManager
    ? "Nothing on the selected managers' schedules for this day."
    : isLive
      ? "No Encore events on this day."
      : "No sample events on this day.";

  const sidebar = (
    <TesterSidebar
      mode={mode}
      selectedDate={selectedDate}
      onSelectDate={(value) => {
        pickDate(value);
        setDrawerOpen(false);
      }}
      onShiftMonth={(direction) => setSelectedDate((prev) => addMonths(prev, direction))}
      visible={visible}
      onToggleCalendar={toggleCalendar}
      onCreate={openCreate}
      filters={liveFilters}
      onToggleFilter={toggleLiveFilter}
      onClearFilters={() => setLiveFilters(new Set())}
      managers={managerQuery.data?.managers || []}
      manager={managerFilter}
      onManagerChange={setManagerFilter}
      federalHolidays={federalHolidays}
      onToggleFederalHolidays={() => setFederalHolidays((value) => !value)}
      canOverlayManagerTasks={canSeeManagers}
      showManagerTasks={showManagerTasks}
      onToggleManagerTasks={() => setShowManagerTasks((value) => !value)}
    />
  );

  const showsLiveState =
    isLive && (liveStatus === "loading" || liveStatus === "error" || liveStatus === "auth");
  const showsManagerState = inManagerMode && managerStatus !== "ready";
  const showsStatePanel = showsLiveState || showsManagerState;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-white text-slate-900">
      <TesterToolbar
        mode={mode}
        onModeChange={handleModeChange}
        view={view}
        onViewChange={setView}
        title={rangeTitle(view, selectedDate)}
        timezone={timezone}
        onToday={goToday}
        onPrev={() => shift(-1)}
        onNext={() => shift(1)}
        onToggleSidebar={toggleSidebar}
        onReset={handleReset}
        isNarrow={isNarrow}
        showManagerMode={canSeeManagers}
      />

      <div className="flex min-h-0 flex-1">
        {sidebarOpen && !isNarrow && (
          <aside className="flex w-56 shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white lg:w-60">
            {sidebar}
          </aside>
        )}

        <main className="flex min-w-0 flex-1 flex-col" aria-label="Calendar tester">
          {showsStatePanel ? (
            showsManagerState ? (
              <ManagerCalendarState
                status={managerStatus}
                onRetry={() => managerQuery.refetch()}
              />
            ) : (
              <LiveCalendarState
                status={liveStatus}
                errorKind={errorKind}
                cooldownLeft={cooldownLeft}
                onRetry={retry}
              />
            )
          ) : (
            <>
              {isLive && liveStatus === "partial" && (
                <LivePartialNotice
                  missingLabels={missingLabels}
                  errorKind={errorKind}
                  cooldownLeft={cooldownLeft}
                  onRetry={retry}
                />
              )}

              {isLive && liveStatus === "empty" && view !== "schedule" && (
                <p className="shrink-0 border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600">
                  {liveFilters.size > 0
                    ? `No Encore events match the selected event types for ${rangeTitle(view, selectedDate)}.`
                    : `No Encore events for ${rangeTitle(view, selectedDate)}.`}
                </p>
              )}

              {overlaysManagers && managerQuery.isError && (
                <p className="shrink-0 border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-800">
                  Manager tasks could not be loaded right now. Your Encore calendar is
                  unaffected.
                </p>
              )}

              {overlaysManagers &&
                managerQuery.isSuccess &&
                (managerQuery.data?.rows || []).length === 0 && (
                  <p className="shrink-0 border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600">
                    No manager tasks to show right now.
                  </p>
                )}

              {isManager && undatedManager.length > 0 && (
                <ManagerNoDateStrip rows={undatedManager} showOwner={managerFilter === "all"} />
              )}

              {isManager &&
                managerQuery.data &&
                (managerQuery.data.rows || []).length === 0 && (
                  <p className="shrink-0 border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600">
                    Nothing on the managers&apos; schedules right now.
                  </p>
                )}

              {view === "month" ? (
                <MonthView
                  selectedDate={selectedDate}
                  events={activeEvents}
                  isNarrow={isNarrow}
                  dataLabel={dataLabel}
                  itemNoun={itemNoun}
                  onSelectDate={pickDate}
                  onOpenDay={openDayView}
                  onOpenEvent={openEvent}
                  onShowDay={(day) => setDayDialog(day)}
                  onKeyNavigate={(delta) => setSelectedDate((prev) => addDays(prev, delta))}
                  onQuickAdd={openQuickAdd}
                  agenda={
                    <MonthDayAgenda
                      date={selectedDate}
                      events={agendaEvents}
                      itemNoun={itemNoun}
                      emptyHint={agendaEmptyHint}
                      readOnly={readOnlyGrid}
                      onOpenEvent={openEvent}
                      onAddForDay={() => openQuickAdd(selectedDate)}
                    />
                  }
                />
              ) : view === "schedule" ? (
                <ScheduleView
                  startDate={startOfWeekMonday(selectedDate)}
                  events={activeEvents}
                  readOnly={readOnlyGrid}
                  rangeLabel={rangeTitle("schedule", selectedDate)}
                  onCreateAt={openCreate}
                  onOpenEvent={openEvent}
                  onOpenDay={openDayView}
                  emptyTitle={isManager ? "No manager tasks in this range" : undefined}
                  emptyHint={
                    isManager
                      ? `${rangeTitle("schedule", selectedDate)} — nothing scheduled for the selected managers.`
                      : undefined
                  }
                />
              ) : (
                <WeekTimeGrid
                  days={view === "day" ? [selectedDate] : weekDays(selectedDate)}
                  events={activeEvents}
                  selectedDate={selectedDate}
                  now={now}
                  readOnly={readOnlyGrid}
                  onOpenEvent={openEvent}
                  onEmptySlot={handleEmptySlot}
                  onShowDay={(day) => setDayDialog(day)}
                  onMoveEvent={readOnlyGrid ? undefined : handleMove}
                />
              )}
            </>
          )}
        </main>
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-[60] flex">
          <button
            type="button"
            aria-label="Close calendar sidebar"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 bg-slate-900/30"
          />
          <div className="relative flex h-full w-[282px] max-w-[86vw] flex-col overflow-y-auto bg-white shadow-xl">
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200 px-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {isLive
                  ? "Calendar filters"
                  : isManager
                    ? "Manager schedules"
                    : "Tester calendars"}
              </span>
              <button
                type="button"
                aria-label="Close sidebar"
                onClick={() => setDrawerOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {sidebar}
          </div>
        </div>
      )}

      <QuickAddDialog
        open={Boolean(quickAdd)}
        draft={quickAdd?.draft}
        mode={mode}
        onChange={updateQuickDraft}
        onClose={() => setQuickAdd(null)}
        onSave={saveQuickAdd}
        onTryInSample={tryQuickAddInSample}
      />

      <EventEditorDialog
        open={Boolean(editor)}
        mode={editor?.mode || "create"}
        draft={editor?.draft}
        onClose={() => setEditor(null)}
        onSave={handleSave}
        onDelete={handleDelete}
      />

      <LiveEventDetailsDialog
        open={Boolean(liveDetail)}
        event={liveDetail}
        onClose={() => setLiveDetail(null)}
        note={
          isManager
            ? "Read-only preview of the manager schedules. To change this task, open Manager Schedules in the Calendar tab."
            : undefined
        }
      />

      <DayEventsDialog
        open={Boolean(dayDialog)}
        date={dayDialog}
        events={
          dayDialog ? activeEvents.filter((event) => event.date === toDateKey(dayDialog)) : []
        }
        dataLabel={dataLabel}
        itemNoun={itemNoun}
        onClose={() => setDayDialog(null)}
        onOpenEvent={openEvent}
        onOpenDay={openDayView}
      />

      {notice && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[55] flex justify-center px-4 sm:bottom-6">
          <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 shadow-lg">
            <span>{notice.text}</span>
            {notice.undo && (
              <button
                type="button"
                onClick={() => {
                  notice.undo();
                  setNotice(null);
                }}
                className="font-semibold text-blue-700 hover:underline"
              >
                Undo
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}