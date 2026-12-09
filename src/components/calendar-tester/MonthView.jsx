import {
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { displayTime, displayTimeRange, eventTone, sortDayEvents, toDateKey } from "./testerData";
import { itemLabel, jobLabel } from "@/lib/testerJobLabel";

function MonthPill({ item, onOpen }) {
  const calendar = eventTone(item);
  const job = jobLabel(item);
  // `displayTitle` is set only by the ordinary Calendar's grid adapter
  // (Bathroom Cleaning rows). The tooltip and accessible name below still use
  // the full `item.title`.
  const title = item.displayTitle || item.title;
  const label = item.allDay ? title : `${displayTime(item)} ${title}`;
  return (
    <button
      type="button"
      title={itemLabel(item)}
      aria-label={`${itemLabel(item)}, ${calendar.label}, ${
        item.allDay ? "all day" : displayTimeRange(item)
      }`}
      onClick={(event) => {
        event.stopPropagation();
        onOpen(item);
      }}
      className="flex w-full items-center gap-1 truncate rounded px-1 py-[1px] text-left text-[10px] leading-tight"
      style={{ backgroundColor: calendar.tint }}
    >
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: calendar.accent }}
      />
      <span className="truncate text-slate-700">
        {label}
        {job && <span className="text-slate-500"> · {job}</span>}
      </span>
    </button>
  );
}

export default function MonthView({
  selectedDate,
  events,
  isNarrow,
  dataLabel = "sample",
  itemNoun = "event",
  onSelectDate,
  onOpenDay,
  onOpenEvent,
  onShowDay,
  onKeyNavigate,
  onQuickAdd,
  agenda,
}) {
  const monthStart = startOfMonth(selectedDate);
  const days = eachDayOfInterval({
    start: startOfWeek(monthStart, { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(monthStart), { weekStartsOn: 1 }),
  });
  const maxPills = isNarrow ? 2 : 3;

  const handleKeyDown = (event) => {
    const delta =
      event.key === "ArrowLeft"
        ? -1
        : event.key === "ArrowRight"
          ? 1
          : event.key === "ArrowUp"
            ? -7
            : event.key === "ArrowDown"
              ? 7
              : 0;

    if (delta) {
      event.preventDefault();
      onKeyNavigate(delta);
    } else if (event.key === "Enter") {
      event.preventDefault();
      onOpenDay(selectedDate);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="grid shrink-0 grid-cols-7 border-b border-slate-200 bg-white">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label) => (
          <div
            key={label}
            className="py-1.5 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500"
          >
            {label}
          </div>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div
          role="grid"
          aria-label={`${format(monthStart, "MMMM yyyy")} ${dataLabel} calendar`}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          className="grid grid-cols-7 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400"
        >
          {days.map((day) => {
            const key = toDateKey(day);
            const list = events.filter((event) => event.date === key).sort(sortDayEvents);
            const selected = isSameDay(day, selectedDate);
            const today = isToday(day);
            const outside = !isSameMonth(day, monthStart);

            return (
              <div
                key={key}
                role="gridcell"
                aria-selected={selected}
                aria-label={`${format(day, "EEEE, MMMM d")}, ${list.length} ${dataLabel} ${
                  list.length === 1 ? itemNoun : `${itemNoun}s`
                }`}
                onClick={() => {
                  // Blank cell space selects the day and offers the quick add.
                  onSelectDate(day);
                  onQuickAdd?.(day);
                }}
                className={`min-h-[86px] min-w-0 cursor-pointer border-b border-r border-slate-200 p-1 ${
                  selected
                    ? "bg-blue-50/60 ring-1 ring-inset ring-blue-300"
                    : outside
                      ? "bg-slate-50/60"
                      : "bg-white hover:bg-slate-50"
                }`}
              >
                <button
                  type="button"
                  onClick={(event) => {
                    // The date number only selects: it updates the agenda and
                    // never opens the quick add or leaves the month.
                    event.stopPropagation();
                    onSelectDate(day);
                  }}
                  aria-label={`Select ${format(day, "EEEE, MMMM d")}`}
                  className={`mb-0.5 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold hover:bg-blue-100 ${
                    today
                      ? "bg-blue-600 text-white"
                      : selected
                        ? "text-blue-700"
                        : outside
                          ? "text-slate-400"
                          : "text-slate-700"
                  }`}
                >
                  {format(day, "d")}
                </button>

                <div className="space-y-0.5">
                  {list.slice(0, maxPills).map((item) => (
                    <MonthPill key={item.id} item={item} onOpen={onOpenEvent} />
                  ))}
                  {list.length > maxPills && (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onShowDay(day);
                      }}
                      className="w-full truncate rounded px-1 text-left text-[10px] font-medium text-slate-500 hover:bg-slate-100"
                    >
                      +{list.length - maxPills} more
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* The selected day's agenda rides in the same scroll, right under the grid. */}
        {agenda}
      </div>
    </div>
  );
}