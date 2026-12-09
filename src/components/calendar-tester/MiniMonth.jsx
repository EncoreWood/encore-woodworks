import { eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, isToday, startOfMonth, startOfWeek } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";

export default function MiniMonth({ selectedDate, onSelectDate, onShiftMonth }) {
  const monthStart = startOfMonth(selectedDate);
  const days = eachDayOfInterval({
    start: startOfWeek(monthStart, { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(monthStart), { weekStartsOn: 1 }),
  });

  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-800">{format(monthStart, "MMMM yyyy")}</p>
        <div className="flex items-center">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => onShiftMonth(-1)}
            className="flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-slate-100"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => onShiftMonth(1)}
            className="flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-slate-100"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-1 grid grid-cols-7 gap-y-0.5 text-center">
        {["M", "T", "W", "T", "F", "S", "S"].map((label, index) => (
          <span key={`${label}-${index}`} className="text-[10px] font-medium text-slate-400">
            {label}
          </span>
        ))}
        {days.map((day) => {
          const selected = isSameDay(day, selectedDate);
          const today = isToday(day);
          const outside = !isSameMonth(day, monthStart);
          return (
            <button
              key={format(day, "yyyy-MM-dd")}
              type="button"
              aria-label={format(day, "EEEE, MMMM d, yyyy")}
              aria-current={selected ? "date" : undefined}
              onClick={() => onSelectDate(day)}
              className={`mx-auto flex h-7 w-7 touch-manipulation items-center justify-center rounded-full text-[11px] ${
                selected
                  ? "bg-blue-600 font-semibold text-white"
                  : today
                    ? "font-semibold text-blue-700 ring-1 ring-blue-300"
                    : outside
                      ? "text-slate-300 hover:bg-slate-100"
                      : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {format(day, "d")}
            </button>
          );
        })}
      </div>
    </div>
  );
}