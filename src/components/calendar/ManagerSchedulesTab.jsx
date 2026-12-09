import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, ListChecks, Loader2, RefreshCw, ShieldAlert } from "lucide-react";
import { addDays, addMonths, addWeeks, endOfWeek, format, startOfMonth, startOfWeek } from "date-fns";
import { parseDate } from "@/lib/parseDate";
import useViewportTier from "@/hooks/useViewportTier";
import { base44 } from "@/api/base44Client";
import MonthGridView, { WeekGridView } from "./MonthGridView";
import ManagerScheduleAgenda from "./ManagerScheduleAgenda";
import ManagerScheduleDayList from "./ManagerScheduleDayList";
import ManagerScheduleFilter from "./ManagerScheduleFilter";
import ManagerTaskSidebar from "./ManagerTaskSidebar";
import { useManagerSchedules } from "./useManagerSchedules";

const VIEWS = [
  { id: "agenda", label: "Agenda" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
];
const AGENDA_SPAN_DAYS = 30;

const dayKey = (date) => format(date, "yyyy-MM-dd");
const firstName = (name) => (name || "").split(" ")[0];

/**
 * Manager Schedules — the roll-up of what is on each current manager's own
 * schedule, plus the task list behind it. Tasks do not need a date: they wait in
 * the list until one is dropped onto a day (or typed in), and an admin can put a
 * task on another manager's schedule. Nothing here is copied or entered twice:
 * every row points at the real Task or calendar entry.
 */
export default function ManagerSchedulesTab({
  onSelectDay,
  onAddTask,
  managerName,
  canManageAll = false,
  currentUser,
}) {
  const tier = useViewportTier();
  const isPhone = tier === "narrow";
  const [view, setView] = useState(isPhone ? "agenda" : "month");
  const [anchor, setAnchor] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [manager, setManager] = useState("all");
  const [dragRow, setDragRow] = useState(null);
  const [showTasksPanel, setShowTasksPanel] = useState(false);
  const [moveError, setMoveError] = useState("");
  const queryClient = useQueryClient();

  const { data, isLoading, isFetching, isError, error, refetch } = useManagerSchedules();

  // The day being looked at here is the day "Add Task to My Schedule" starts on.
  useEffect(() => {
    onSelectDay?.(selectedDate);
  }, [selectedDate, onSelectDay]);

  // Giving a task a date, whether by dragging it onto a day or typing one in.
  const moveTask = useMutation({
    mutationFn: ({ row, date }) =>
      row.kind === "meeting_task"
        ? base44.entities.MeetingTask.update(row.id, { date })
        : row.kind === "checklist"
          ? base44.entities.ProjectChecklistItem.update(row.id, { due_date: date })
          : base44.entities.Task.update(row.id, { due_date: date }),
    onSuccess: (_result, { date }) => {
      setMoveError("");
      queryClient.invalidateQueries({ queryKey: ["managerSchedules"] });
      queryClient.invalidateQueries({ queryKey: ["assignmentTasks"] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["checklistItems"] });
      setSelectedDate(parseDate(date));
    },
    onError: (err) => {
      setMoveError(err?.message || "That task could not be moved. Try again.");
    },
  });

  // A manager reschedules their own tasks; an admin can reschedule anyone's.
  const canEditRow = (row) =>
    canManageAll || !managerName || row.owner_name === managerName;

  const moveToDay = (row, date) => {
    if (!row || !date || !canEditRow(row)) return;
    moveTask.mutate({ row, date });
  };

  const today = data?.today ? parseDate(data.today) : new Date();
  const allRows = data?.rows || [];
  const rows = manager === "all" ? allRows : allRows.filter((row) => row.owner_name === manager);
  // The list holds every open task for one owner: dated ones can be rescheduled,
  // undated ones are waiting for their first date.
  const sidebarRows =
    manager !== "all"
      ? rows
      : managerName
        ? allRows.filter((row) => row.owner_name === managerName)
        : allRows;
  const sidebarLabel = manager !== "all" ? manager : managerName || "All managers";
  const showSidebarOwner = manager === "all" && !managerName;

  const rowsForDay = (date) => rows.filter((row) => row.date === dayKey(date));

  const eventsForDay = (date) =>
    rowsForDay(date).map((row) => ({
      key: row.key,
      kind: "managerTask",
      // With every manager shown, the owner rides along so two people's items
      // never read the same in a month cell.
      title: manager === "all" ? `${firstName(row.owner_name)} · ${row.title}` : row.title,
      // The job the task belongs to, shown muted right after the task title.
      job: row.job || null,
      completed: false,
      overdue: row.overdue,
    }));

  const agendaDays = Array.from({ length: AGENDA_SPAN_DAYS }, (_, i) => addDays(anchor, i))
    .map((date) => ({ date, rows: rowsForDay(date) }))
    .filter((day) => day.rows.length > 0);
  // Compare day keys, not Date objects: the anchor carries a time of day.
  const overdueRows =
    dayKey(anchor) <= dayKey(today)
      ? rows.filter((row) => row.date && row.date < dayKey(today))
      : [];

  const moveRange = (direction) => {
    const next =
      view === "week"
        ? addWeeks(anchor, direction)
        : view === "agenda"
          ? addDays(anchor, AGENDA_SPAN_DAYS * direction)
          : addMonths(anchor, direction);
    setAnchor(next);
    setSelectedDate(view === "month" ? startOfMonth(next) : next);
  };

  const goToday = () => {
    const now = new Date();
    setAnchor(now);
    setSelectedDate(now);
  };

  const heading =
    view === "month"
      ? format(anchor, "MMMM yyyy")
      : view === "week"
        ? `${format(startOfWeek(anchor), "MMM d")} – ${format(endOfWeek(anchor), "MMM d, yyyy")}`
        : `${format(anchor, "MMM d")} – ${format(addDays(anchor, AGENDA_SPAN_DAYS - 1), "MMM d, yyyy")}`;

  const status = error?.response?.status;

  const handleDropOnDay = (date) => {
    moveToDay(dragRow, date);
    setDragRow(null);
  };

  const taskSidebar = (
    <ManagerTaskSidebar
      rows={sidebarRows}
      ownerLabel={sidebarLabel}
      showOwner={showSidebarOwner}
      onMove={moveToDay}
      onDragStartRow={setDragRow}
      onDragEndRow={() => setDragRow(null)}
      onAddTask={onAddTask}
      canEditRow={canEditRow}
      currentUser={currentUser}
    />
  );

  const renderBody = () => {
    if (isLoading) {
      return (
        <div className="flex items-center justify-center gap-2 px-4 py-16 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading manager schedules…
        </div>
      );
    }
    if (isError) {
      return (
        <div className="px-4 py-16 text-center">
          <ShieldAlert className="mx-auto mb-3 h-8 w-8 text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">
            {status === 403
              ? "Manager Schedules is available to managers and admins."
              : status === 401
                ? "Sign in to see the manager schedules."
                : "The manager schedules could not be loaded."}
          </p>
          {status !== 403 && status !== 401 && (
            <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
              {error?.message || "Try again in a moment."}
            </p>
          )}
          {status !== 403 && status !== 401 && (
            <Button variant="outline" size="sm" className="mt-3 h-9 text-xs" onClick={() => refetch()}>
              Try again
            </Button>
          )}
        </div>
      );
    }
    if (allRows.length === 0) {
      return (
        <p className="px-4 py-16 text-center text-sm italic text-slate-400">
          Nothing on the managers' schedules right now.
        </p>
      );
    }

    if (view === "agenda") {
      return <ManagerScheduleAgenda days={agendaDays} overdueRows={overdueRows} today={today} />;
    }

    return (
      <div className="p-2 sm:p-3">
        {view === "week" ? (
          <WeekGridView
            weekStart={startOfWeek(anchor)}
            selectedDate={selectedDate}
            today={today}
            eventsForDay={eventsForDay}
            onSelectDate={setSelectedDate}
            compact={isPhone}
            maxTitles={isPhone ? 1 : 5}
            cellClass={isPhone ? "min-h-[110px]" : "min-h-[150px]"}
            onDropOnDay={handleDropOnDay}
          />
        ) : (
          <MonthGridView
            months={[anchor]}
            selectedDate={selectedDate}
            today={today}
            eventsForDay={eventsForDay}
            onSelectDate={setSelectedDate}
            compact={isPhone}
            maxTitles={isPhone ? 1 : 4}
            cellClass={isPhone ? "min-h-[110px]" : "min-h-[150px]"}
            onDropOnDay={handleDropOnDay}
          />
        )}
        <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 bg-white">
          <ManagerScheduleDayList
            date={selectedDate}
            rows={rowsForDay(selectedDate)}
            today={today}
            showOwner={manager === "all"}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex-shrink-0 border-b border-slate-200 bg-white/70 px-3 py-2 backdrop-blur-sm sm:px-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="h-10 w-10 sm:h-9 sm:w-9"
              onClick={() => moveRange(-1)}
              aria-label="Previous"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" className="h-10 px-2.5 text-xs sm:h-9" onClick={goToday}>
              Today
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-10 w-10 sm:h-9 sm:w-9"
              onClick={() => moveRange(1)}
              aria-label="Next"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <h2 className="min-w-0 text-sm font-semibold text-slate-900 sm:text-base">{heading}</h2>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {tier !== "desktop" && (
              <Button
                variant="outline"
                size="sm"
                className="h-10 text-xs sm:h-9"
                aria-pressed={showTasksPanel}
                onClick={() => setShowTasksPanel((open) => !open)}
              >
                <ListChecks className="mr-1 h-3.5 w-3.5" />
                Tasks ({sidebarRows.length})
              </Button>
            )}

            <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
              {VIEWS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setView(option.id)}
                  aria-pressed={view === option.id}
                  className={`h-9 rounded-md px-2.5 text-xs font-semibold transition-colors ${
                    view === option.id
                      ? "bg-amber-600 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <ManagerScheduleFilter
              value={manager}
              onChange={setManager}
              managers={data?.managers || []}
            />

            <Button
              variant="outline"
              size="icon"
              className="h-10 w-10 sm:h-9 sm:w-9"
              onClick={() => refetch()}
              aria-label="Refresh manager schedules"
            >
              <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>

        <p className="mt-1.5 text-[11px] text-slate-500">
          Each manager's own tasks, dated or not. Drag a task onto a day to schedule it, or add one
          from the Add menu.
        </p>
        {moveError && <p className="mt-1 text-[11px] font-semibold text-red-600">{moveError}</p>}
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {tier === "desktop" && (
          <aside className="flex w-72 flex-shrink-0 flex-col overflow-hidden border-r border-slate-200 bg-white">
            {taskSidebar}
          </aside>
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {tier !== "desktop" && showTasksPanel && (
            <div className="max-h-64 flex-shrink-0 overflow-hidden border-b border-slate-200 bg-white">
              {taskSidebar}
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto">{renderBody()}</div>
        </div>
      </div>
    </div>
  );
}