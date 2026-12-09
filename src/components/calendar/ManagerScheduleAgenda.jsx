import { format, isSameDay } from "date-fns";
import { AlertTriangle } from "lucide-react";
import ManagerScheduleRow from "./ManagerScheduleRow";

// Phone-first view: day-grouped list of the upcoming window, with anything
// already past its date lifted into one bucket at the top.
export default function ManagerScheduleAgenda({ days = [], overdueRows = [], today }) {
  const renderDay = ({ date, rows }) => {
    const isToday = isSameDay(date, today);
    return (
      <section key={format(date, "yyyy-MM-dd")} className={isToday ? "bg-blue-50/40" : "bg-white"}>
        <header className="px-3 pb-1 pt-3">
          <h3 className={`text-sm font-bold ${isToday ? "text-blue-800" : "text-slate-800"}`}>
            {isToday ? "Today · " : ""}
            {format(date, "EEEE, MMMM d")}
          </h3>
        </header>
        <div className="divide-y divide-slate-100">
          {rows.map((row) => (
            <ManagerScheduleRow key={row.key} row={row} />
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="divide-y divide-slate-200">
      {overdueRows.length > 0 && (
        <section className="bg-red-50/60">
          <header className="flex items-center gap-1.5 px-3 pb-1 pt-3">
            <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
            <h3 className="text-sm font-bold text-red-800">Past due ({overdueRows.length})</h3>
          </header>
          <div className="divide-y divide-red-100">
            {overdueRows.map((row) => (
              <div key={row.key}>
                <p className="px-3 pt-1 text-[10px] font-bold uppercase tracking-wide text-red-500">
                  {format(new Date(`${row.date}T00:00:00`), "MMM d")}
                </p>
                <ManagerScheduleRow row={row} />
              </div>
            ))}
          </div>
        </section>
      )}

      {days.length === 0 ? (
        <p className="px-4 py-12 text-center text-sm italic text-slate-400">
          Nothing scheduled in this window.
        </p>
      ) : (
        days.map(renderDay)
      )}
    </div>
  );
}