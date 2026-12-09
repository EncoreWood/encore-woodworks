import { format, isSameDay } from "date-fns";
import ManagerScheduleRow from "./ManagerScheduleRow";

// The selected day in the month / week views, plus the "past due" bucket that
// only shows when the day is in the past or today.
export default function ManagerScheduleDayList({ date, rows = [], today, showOwner = true }) {
  const isToday = date ? isSameDay(date, today) : false;
  return (
    <div>
      <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
            {isToday ? "Today" : "Selected day"}
          </p>
          <h3 className="truncate text-sm font-bold text-slate-900">
            {date ? format(date, "EEEE, MMMM d") : ""}
          </h3>
        </div>
        {rows.length > 0 && (
          <span className="flex-shrink-0 text-[11px] font-semibold text-slate-500">
            {rows.length} item{rows.length === 1 ? "" : "s"}
          </span>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="px-3 py-6 text-center text-xs italic text-slate-400">Nothing scheduled.</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {rows.map((row) => (
            <ManagerScheduleRow key={row.key} row={row} showOwner={showOwner} />
          ))}
        </div>
      )}
    </div>
  );
}