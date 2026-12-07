import { format, isSameDay } from "date-fns";
import { AlertTriangle } from "lucide-react";
import DayEventsList from "./DayEventsList";

// Phone-first view: a full-width, vertical, day-grouped list of real events.
// It opens on the focused day (today unless another day was chosen) and the days
// coming up; everything before that stays one tap away.
export default function AgendaList({
  days,
  earlierDays = [],
  showEarlier = false,
  onToggleEarlier,
  actions,
  today,
  overdueCount = 0,
}) {
  if ((!days || days.length === 0) && earlierDays.length === 0) {
    return <p className="px-4 py-10 text-center text-sm italic text-slate-400">Nothing scheduled in this month.</p>;
  }

  const renderDay = ({ date, events }) => {
    const isToday = isSameDay(date, today);
    return (
      <section key={format(date, "yyyy-MM-dd")} className={isToday ? "bg-blue-50/40" : "bg-white"}>
        <header className="flex items-center gap-2 px-3 pb-1 pt-3">
          <h3 className={`text-sm font-bold ${isToday ? "text-blue-800" : "text-slate-800"}`}>
            {isToday ? "Today · " : ""}
            {format(date, "EEEE, MMMM d")}
          </h3>
          {isToday && overdueCount > 0 && (
            <span className="ml-auto flex flex-shrink-0 items-center gap-1 rounded-full border border-red-200 bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
              <AlertTriangle className="h-3 w-3" />
              {overdueCount} overdue
            </span>
          )}
        </header>
        <DayEventsList events={events} actions={actions} />
      </section>
    );
  };

  return (
    <div className="divide-y divide-slate-200">
      {earlierDays.length > 0 &&
        (showEarlier ? (
          <>
            <div className="flex items-center justify-between gap-2 bg-slate-50 px-3 py-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Earlier dates
              </span>
              <button
                type="button"
                onClick={onToggleEarlier}
                className="text-[11px] font-semibold text-slate-500 underline hover:text-slate-700"
              >
                Hide earlier dates
              </button>
            </div>
            {earlierDays.map(renderDay)}
          </>
        ) : (
          <button
            type="button"
            onClick={onToggleEarlier}
            className="flex w-full items-center justify-center gap-1 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            Show earlier dates ({earlierDays.length})
          </button>
        ))}

      {(days || []).map(renderDay)}
    </div>
  );
}