import { useEffect, useMemo, useState } from "react";
import { addDays, addMonths } from "date-fns";
import { X } from "lucide-react";
import useViewportTier from "@/hooks/useViewportTier";
import TesterToolbar from "@/components/calendar-tester/TesterToolbar";
import TesterSidebar from "@/components/calendar-tester/TesterSidebar";
import WeekTimeGrid from "@/components/calendar-tester/WeekTimeGrid";
import MonthView from "@/components/calendar-tester/MonthView";
import ScheduleView from "@/components/calendar-tester/ScheduleView";
import EventEditorDialog from "@/components/calendar-tester/EventEditorDialog";
import DayEventsDialog from "@/components/calendar-tester/DayEventsDialog";
import {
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

export default function CalendarTester() {
  const tier = useViewportTier();
  const isNarrow = tier === "narrow";

  const [view, setView] = useState(() => (isNarrow ? "schedule" : "week"));
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [events, setEvents] = useState(() => loadStoredEvents() || buildSampleEvents());
  const [visible, setVisible] = useState({ shop: true, installs: true, design: true, tasks: true });
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editor, setEditor] = useState(null);
  const [dayDialog, setDayDialog] = useState(null);
  const [notice, setNotice] = useState(null);
  const [now, setNow] = useState(() => new Date());

  const timezone = useMemo(() => timezoneLabel(), []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    saveStoredEvents(events);
  }, [events]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(null), notice.undo ? 6000 : 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const visibleEvents = useMemo(
    () => events.filter((event) => visible[event.calendar]),
    [events, visible]
  );

  const pickDate = (value) => {
    const next = typeof value === "string" ? parseDateKey(value) : value;
    if (next && !Number.isNaN(next.getTime())) setSelectedDate(next);
  };

  const shift = (direction) => setSelectedDate((prev) => shiftDate(view, prev, direction));
  const goToday = () => setSelectedDate(new Date());

  const toggleCalendar = (id) => setVisible((prev) => ({ ...prev, [id]: !prev[id] }));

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
    setVisible({ shop: true, installs: true, design: true, tasks: true });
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

  const sidebar = (
    <TesterSidebar
      selectedDate={selectedDate}
      onSelectDate={(value) => {
        pickDate(value);
        setDrawerOpen(false);
      }}
      onShiftMonth={(direction) => setSelectedDate((prev) => addMonths(prev, direction))}
      visible={visible}
      onToggleCalendar={toggleCalendar}
      onCreate={openCreate}
    />
  );

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-white text-slate-900">
      <TesterToolbar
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
      />

      <div className="flex min-h-0 flex-1">
        {sidebarOpen && !isNarrow && (
          <aside className="flex w-56 shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white lg:w-60">
            {sidebar}
          </aside>
        )}

        <main className="flex min-w-0 flex-1 flex-col" aria-label="Calendar tester">
          {view === "month" ? (
            <MonthView
              selectedDate={selectedDate}
              events={visibleEvents}
              isNarrow={isNarrow}
              onSelectDate={pickDate}
              onOpenDay={openDayView}
              onOpenEvent={openEdit}
              onShowDay={(day) => setDayDialog(day)}
              onKeyNavigate={(delta) => setSelectedDate((prev) => addDays(prev, delta))}
            />
          ) : view === "schedule" ? (
            <ScheduleView
              startDate={startOfWeekMonday(selectedDate)}
              events={visibleEvents}
              onCreateAt={openCreate}
              onOpenEvent={openEdit}
              onOpenDay={openDayView}
            />
          ) : (
            <WeekTimeGrid
              days={view === "day" ? [selectedDate] : weekDays(selectedDate)}
              events={visibleEvents}
              selectedDate={selectedDate}
              now={now}
              onOpenEvent={openEdit}
              onCreateAt={openCreate}
              onShowDay={(day) => setDayDialog(day)}
              onMoveEvent={handleMove}
            />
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
                Tester calendars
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

      <EventEditorDialog
        open={Boolean(editor)}
        mode={editor?.mode || "create"}
        draft={editor?.draft}
        onClose={() => setEditor(null)}
        onSave={handleSave}
        onDelete={handleDelete}
      />

      <DayEventsDialog
        open={Boolean(dayDialog)}
        date={dayDialog}
        events={dayDialog ? visibleEvents.filter((event) => event.date === toDateKey(dayDialog)) : []}
        onClose={() => setDayDialog(null)}
        onOpenEvent={openEdit}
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