import { useEffect, useRef, useState } from "react";
import { format, addDays, startOfWeek, startOfMonth, endOfMonth, endOfWeek } from "date-fns";
import { EVENT_LABEL, toneFor } from "./calendarTones";

const DAY_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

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

// "2 projects, 1 install" — used for the accessible label, never as visible shorthand.
const summarize = (events) => {
  const counts = {};
  events.forEach((ev) => {
    const k = ev.overdue ? "overdue" : ev.kind;
    counts[k] = (counts[k] || 0) + 1;
  });
  return Object.entries(counts)
    .map(([k, n]) => `${n} ${EVENT_LABEL[k] || "event"}${n > 1 ? "s" : ""}`)
    .join(", ");
};

// Width of one of the seven equal columns, measured on the grid itself — the month
// grid can sit in a narrow split pane even on a wide screen, so the in-cell "Today"
// badge is hidden by cell width rather than by viewport width.
const BADGE_MIN_CELL_WIDTH = 64;

function useColumnWidth(columns = 7) {
  const ref = useRef(null);
  const [cellWidth, setCellWidth] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setCellWidth(el.clientWidth / columns);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [columns]);

  return [ref, cellWidth];
}

function DayCell({ date, events, isOutside, isToday, isSelected, compact, maxTitles, cellClass, showTodayBadge = true, onSelect, onDrop }) {
  const [dragOver, setDragOver] = useState(false);
  const shown = compact ? [] : events.slice(0, maxTitles);
  const hidden = events.length - shown.length;
  const summary = events.length ? summarize(events) : "no events";
  const label = `${format(date, "EEEE, MMMM d")}: ${summary}`;

  const bg = isSelected
    ? "bg-amber-100 ring-2 ring-inset ring-amber-500"
    : isToday
      ? "bg-blue-50 ring-1 ring-inset ring-blue-300"
      : isOutside
        ? "bg-slate-50"
        : "bg-white";

  return (
    <td
      onClick={() => onSelect(date)}
      onDragOver={
        onDrop
          ? (e) => {
              e.preventDefault();
              if (!dragOver) setDragOver(true);
            }
          : undefined
      }
      onDragLeave={onDrop ? () => setDragOver(false) : undefined}
      onDrop={
        onDrop
          ? (e) => {
              e.preventDefault();
              setDragOver(false);
              onDrop(format(date, "yyyy-MM-dd"));
            }
          : undefined
      }
      className={`cursor-pointer border border-slate-200 align-top p-0 ${bg} ${
        isOutside ? "opacity-50" : ""
      } ${dragOver ? "ring-2 ring-inset ring-amber-600" : ""}`}
    >
      <div className={`flex min-w-0 flex-col overflow-hidden ${cellClass}`}>
        <div className="flex min-w-0 items-center justify-between gap-1 px-1 pt-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(date);
            }}
            aria-label={label}
            aria-pressed={isSelected}
            aria-current={isToday ? "date" : undefined}
            className={`min-w-[22px] flex-shrink-0 rounded px-1 text-left text-xs font-semibold hover:bg-white/70 ${
              isToday ? "text-blue-700" : isSelected ? "text-amber-800" : "text-slate-700"
            }`}
          >
            {format(date, "d")}
          </button>
          {isToday && showTodayBadge && (
            <span className="flex-shrink-0 whitespace-nowrap text-[8px] font-bold uppercase tracking-wide text-blue-600">
              Today
            </span>
          )}
        </div>

        {compact ? (
          <div className="flex min-w-0 flex-wrap items-center gap-0.5 overflow-hidden px-1 pb-1">
            {events.slice(0, 3).map((ev, i) => (
              <span key={i} className={`h-1.5 w-1.5 rounded-full ${toneFor(ev).dot}`} />
            ))}
            {events.length > 3 && (
              <span className="text-[9px] font-semibold text-slate-500">+{events.length - 3}</span>
            )}
          </div>
        ) : (
          <div className="min-w-0 space-y-0.5 px-1 pb-1">
            {shown.map((ev) => (
              <div key={ev.key} className="flex items-center gap-1 overflow-hidden">
                <span className={`h-1.5 w-1.5 flex-shrink-0 rounded-full ${toneFor(ev).dot}`} />
                <span
                  className={`truncate text-[10px] leading-tight ${
                    ev.completed ? "text-slate-400 line-through" : "text-slate-700"
                  }`}
                  title={ev.job ? `${ev.title} · ${ev.job}` : ev.title}
                >
                  {ev.title}
                  {ev.job && <span className="text-slate-400"> · {ev.job}</span>}
                </span>
              </div>
            ))}
            {hidden > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(date);
                }}
                aria-label={`Show all ${events.length} events on ${format(date, "MMMM d")}`}
                className="text-[10px] font-semibold text-amber-700 hover:underline"
              >
                +{hidden} more
              </button>
            )}
          </div>
        )}
      </div>
    </td>
  );
}

function GridHead({ compact }) {
  return (
    <thead>
      <tr>
        {DAY_HEADERS.map((d) => (
          <th
            key={d}
            className="w-[14.285%] border border-slate-200 bg-slate-100 py-1.5 text-center text-[10px] font-semibold text-slate-600 sm:text-xs"
          >
            {compact ? d.slice(0, 2) : d}
          </th>
        ))}
      </tr>
    </thead>
  );
}

// onDropOnDay is optional: only the Manager Schedules tab passes it, so a task
// can be dragged onto a day there. The plain Calendar keeps its cells as they were.
export default function MonthGridView({
  months,
  selectedDate,
  today,
  eventsForDay,
  onSelectDate,
  compact = false,
  maxTitles = 3,
  cellClass = "h-[104px]",
  onDropOnDay,
}) {
  const [gridRef, cellWidth] = useColumnWidth(7);
  const showTodayBadge = cellWidth >= BADGE_MIN_CELL_WIDTH;

  return (
    <div className="min-w-0 space-y-5">
      {months.map((monthDate, mi) => (
        <div key={mi} className="min-w-0">
          {months.length > 1 && (
            <h3 className="mb-2 text-sm font-bold text-slate-700">{format(monthDate, "MMMM yyyy")}</h3>
          )}
          <div ref={mi === 0 ? gridRef : undefined} className="w-full min-w-0 overflow-hidden">
            <table className="w-full table-fixed border-collapse">
              <GridHead compact={compact} />
              <tbody>
                {buildWeeks(monthDate).map((week, wi) => (
                  <tr key={wi}>
                    {week.map((date) => (
                      <DayCell
                        key={format(date, "yyyy-MM-dd")}
                        date={date}
                        events={eventsForDay(date)}
                        isOutside={date.getMonth() !== monthDate.getMonth()}
                        isToday={isSameDayDate(date, today)}
                        isSelected={!!selectedDate && isSameDayDate(date, selectedDate)}
                        compact={compact}
                        maxTitles={maxTitles}
                        cellClass={cellClass}
                        showTodayBadge={showTodayBadge}
                        onSelect={onSelectDate}
                        onDrop={onDropOnDay}
                      />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

// One week, larger cells — the same day cell with more room for real titles.
export function WeekGridView({
  weekStart,
  selectedDate,
  today,
  eventsForDay,
  onSelectDate,
  compact = false,
  maxTitles = 5,
  cellClass = "min-h-[150px]",
  onDropOnDay,
}) {
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const [gridRef, cellWidth] = useColumnWidth(7);
  const showTodayBadge = cellWidth >= BADGE_MIN_CELL_WIDTH;

  return (
    <div ref={gridRef} className="w-full min-w-0 overflow-hidden">
      <table className="w-full table-fixed border-collapse">
        <GridHead compact={compact} />
        <tbody>
          <tr>
            {week.map((date) => (
              <DayCell
                key={format(date, "yyyy-MM-dd")}
                date={date}
                events={eventsForDay(date)}
                isOutside={false}
                isToday={isSameDayDate(date, today)}
                isSelected={!!selectedDate && isSameDayDate(date, selectedDate)}
                compact={compact}
                maxTitles={maxTitles}
                cellClass={cellClass}
                showTodayBadge={showTodayBadge}
                onSelect={onSelectDate}
                onDrop={onDropOnDay}
              />
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const isSameDayDate = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();