import { useEffect, useMemo, useState } from "react";
import {
  addDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { X } from "lucide-react";
import MonthView from "@/components/calendar-tester/MonthView";
import WeekTimeGrid from "@/components/calendar-tester/WeekTimeGrid";
import ScheduleView from "@/components/calendar-tester/ScheduleView";
import MonthDayAgenda from "@/components/calendar-tester/MonthDayAgenda";
import DayEventsDialog from "@/components/calendar-tester/DayEventsDialog";
import ModernCalendarSidebar from "./ModernCalendarSidebar";
import { federalModernEvents, toModernEvent } from "@/lib/modernCalendarEvents";
import {
  rangeTitle,
  sortDayEvents,
  startOfWeekMonday,
  toDateKey,
  weekDays,
} from "@/components/calendar-tester/testerData";

// The approved month-first layout, drawn from the ordinary Calendar's own day
// events. This component is presentation only: it reads through the
// `eventsForDay` the page already builds (same queries, same permissions, same
// merge of Encore records, manager rows and the Google overlay) and hands every
// click back to the page's existing dialogs and actions.
export default function ModernCalendarView({
  view,
  selectedDate,
  eventsForDay,
  filters,
  federalHolidays,
  sidebarOpen,
  drawerOpen,
  isNarrow,
  managerTasks,
  onSelectDate,
  onShiftMonth,
  onToggleFilter,
  onClearFilters,
  onToggleFederalHolidays,
  onOpenEvent,
  onAddForDate,
  onOpenDay,
  onCloseDrawer,
}) {
  const [now, setNow] = useState(() => new Date());
  const [dayDialog, setDayDialog] = useState(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Exactly the days this view shows.
  const days = useMemo(() => {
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

  // One pass over the visible days: the Calendar's events, plus the separate
  // federal holiday layer. Nothing is fetched twice and nothing is written.
  const events = useMemo(
    () =>
      days.flatMap((day) => {
        const key = toDateKey(day);
        const encore = eventsForDay(day).map((event) => toModernEvent(event, key));
        const federal = federalHolidays ? federalModernEvents(key, filters) : [];
        return [...federal, ...encore].sort(sortDayEvents);
      }),
    [days, eventsForDay, filters, federalHolidays]
  );

  const selectedKey = toDateKey(selectedDate);
  const agendaEvents = events.filter((event) => event.date === selectedKey);

  const sidebar = (
    <ModernCalendarSidebar
      selectedDate={selectedDate}
      onSelectDate={onSelectDate}
      onShiftMonth={onShiftMonth}
      filters={filters}
      onToggleFilter={onToggleFilter}
      onClearFilters={onClearFilters}
      federalHolidays={federalHolidays}
      onToggleFederalHolidays={onToggleFederalHolidays}
      managerTasks={managerTasks}
    />
  );

  const openDay = (day) => {
    setDayDialog(null);
    onOpenDay(day);
  };

  // Clicking a day, a day header or an empty time slot only selects that day.
  // Nothing opens over the calendar: the selected day's schedule is shown in
  // place, and adding is a deliberate click on an Add button.
  const selectSlot = (payload) => {
    const day = days.find((entry) => toDateKey(entry) === payload?.date);
    if (day) onSelectDate(day);
  };

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-white">
      {sidebarOpen && !isNarrow && (
        <aside className="flex w-56 shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white lg:w-60">
          {sidebar}
        </aside>
      )}

      <main className="flex min-w-0 flex-1 flex-col" aria-label="Encore calendar">
        {view === "month" ? (
          <MonthView
            selectedDate={selectedDate}
            events={events}
            isNarrow={isNarrow}
            dataLabel="Encore"
            itemNoun="event"
            onSelectDate={onSelectDate}
            onOpenDay={onOpenDay}
            onOpenEvent={onOpenEvent}
            onShowDay={(day) => setDayDialog(day)}
            onKeyNavigate={(delta) => onSelectDate(addDays(selectedDate, delta))}
            agenda={
              <MonthDayAgenda
                date={selectedDate}
                events={agendaEvents}
                emptyHint="Nothing on this day."
                footnote="Open a row for its details."
                onOpenEvent={onOpenEvent}
                onAddForDay={() => onAddForDate(selectedDate)}
              />
            }
          />
        ) : view === "schedule" ? (
          <ScheduleView
            startDate={startOfWeekMonday(selectedDate)}
            events={events}
            readOnly
            rangeLabel={rangeTitle("schedule", selectedDate)}
            onOpenEvent={onOpenEvent}
            onOpenDay={openDay}
            emptyTitle="Nothing scheduled"
            emptyHint={`${rangeTitle("schedule", selectedDate)} — nothing on your calendar for these days.`}
          />
        ) : (
          <WeekTimeGrid
            days={view === "day" ? [selectedDate] : weekDays(selectedDate)}
            events={events}
            selectedDate={selectedDate}
            now={now}
            readOnly
            onOpenEvent={onOpenEvent}
            onEmptySlot={selectSlot}
            onShowDay={(day) => setDayDialog(day)}
          />
        )}
      </main>

      {drawerOpen && (
        <div className="fixed inset-0 z-[60] flex">
          <button
            type="button"
            aria-label="Close calendar sidebar"
            onClick={onCloseDrawer}
            className="absolute inset-0 bg-slate-900/30"
          />
          <div className="relative flex h-full w-[282px] max-w-[86vw] flex-col overflow-y-auto bg-white shadow-xl">
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200 px-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Calendar filters
              </span>
              <button
                type="button"
                aria-label="Close sidebar"
                onClick={onCloseDrawer}
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {sidebar}
          </div>
        </div>
      )}

      <DayEventsDialog
        open={Boolean(dayDialog)}
        date={dayDialog}
        events={
          dayDialog
            ? events.filter((event) => event.date === toDateKey(dayDialog))
            : []
        }
        dataLabel="Encore"
        itemNoun="event"
        onClose={() => setDayDialog(null)}
        onOpenEvent={onOpenEvent}
        onOpenDay={openDay}
      />
    </div>
  );
}