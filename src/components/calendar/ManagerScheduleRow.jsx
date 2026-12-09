// One row of the aggregate: what it is (Event or Task), whose calendar it is on,
// and the item itself. Owner and kind stay legible at iPad size.
export default function ManagerScheduleRow({ row, showOwner = true }) {
  const isEvent = row.kind === "event";
  return (
    <div className="flex items-start gap-2 px-3 py-2">
      <span
        className={`mt-1.5 h-2 w-2 flex-shrink-0 rounded-full ${isEvent ? "bg-violet-500" : "bg-indigo-500"}`}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-snug text-slate-900">{row.title}</p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {showOwner && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
              {row.owner_name}
            </span>
          )}
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
              isEvent ? "bg-violet-100 text-violet-800" : "bg-indigo-100 text-indigo-800"
            }`}
          >
            {isEvent ? "Event" : "Task"}
          </span>
          {row.overdue && (
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
              Past due
            </span>
          )}
          {row.detail && (
            <span className="truncate text-[11px] text-slate-500">{row.detail}</span>
          )}
        </div>
      </div>
    </div>
  );
}