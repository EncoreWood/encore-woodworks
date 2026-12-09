import { addDays, format, isToday } from "date-fns";
import { CalendarDays, Plus } from "lucide-react";
import { displayTime, displayTimeRange, eventTone, sortDayEvents, toDateKey } from "./testerData";
import { itemLabel, jobLabel } from "@/lib/testerJobLabel";

export default function ScheduleView({
  startDate,
  events,
  readOnly = false,
  rangeLabel,
  onCreateAt,
  onOpenEvent,
  onOpenDay,
  days = 14,
  emptyTitle,
  emptyHint,
}) {
  const range = Array.from({ length: days }, (_, index) => addDays(startDate, index));
  const groups = range
    .map((day) => ({
      day,
      items: events.filter((event) => event.date === toDateKey(day)).sort(sortDayEvents),
    }))
    .filter((group) => group.items.length > 0);

  if (!groups.length) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 bg-white px-6 text-center">
        <CalendarDays className="h-8 w-8 text-slate-300" />
        <div>
          <p className="text-sm font-semibold text-slate-800">
            {emptyTitle ||
              (readOnly ? "No Encore events in this range" : "No sample events in this range")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {emptyHint ||
              (readOnly
                ? `${rangeLabel || "These two weeks"} — nothing on your calendar for these days.`
                : "Use the arrows or Today, or create a sample event to keep testing.")}
          </p>
        </div>
        {!readOnly && (
          <button
            type="button"
            onClick={() => onCreateAt({ date: toDateKey(startDate), allDay: false })}
            className="rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Create sample event
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-white">
      <div className="mx-auto w-full max-w-3xl px-3 py-1 sm:px-6">
        {groups.map(({ day, items }) => {
          const today = isToday(day);
          return (
            <section key={toDateKey(day)} className="border-b border-slate-100 py-3">
              <div className="mb-1.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenDay(day)}
                  className="flex min-w-0 items-center gap-2 text-left"
                >
                  <span
                    className={`truncate text-sm font-semibold ${
                      today ? "text-blue-700" : "text-slate-800"
                    }`}
                  >
                    {format(day, "EEEE, MMM d")}
                  </span>
                  {today && (
                    <span className="shrink-0 rounded-full bg-blue-600 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white">
                      Today
                    </span>
                  )}
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    aria-label={`Add sample event on ${format(day, "EEEE, MMMM d")}`}
                    onClick={() => onCreateAt({ date: toDateKey(day), allDay: false })}
                    className="ml-auto flex h-10 w-10 shrink-0 touch-manipulation items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="space-y-1">
                {items.map((item) => {
                  const calendar = eventTone(item);
                  const job = jobLabel(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenEvent(item)}
                      title={itemLabel(item)}
                      aria-label={`${itemLabel(item)}, ${calendar.label}, ${
                        item.allDay ? "all day" : displayTimeRange(item)
                      }`}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-slate-50"
                    >
                      <span className="w-16 shrink-0 text-[11px] font-medium tabular-nums text-slate-500">
                        {item.allDay ? "All day" : displayTime(item)}
                      </span>
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: calendar.accent }}
                      />
                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-slate-800">
                        {item.title}
                        {job && <span className="font-normal text-slate-500"> · {job}</span>}
                      </span>
                      <span className="hidden shrink-0 text-[11px] text-slate-400 sm:inline">
                        {calendar.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}