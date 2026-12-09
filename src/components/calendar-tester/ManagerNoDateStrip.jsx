import { useState } from "react";
import { ChevronDown, ChevronUp, ListTodo } from "lucide-react";

// The undated tasks behind the selected managers' schedules, as the Calendar's
// Manager Schedules tab lists them under "No date yet". Compact, read-only and
// never dragged or edited: a task waits here until it is given a date elsewhere.
export default function ManagerNoDateStrip({ rows = [], showOwner = true }) {
  const [open, setOpen] = useState(true);

  if (rows.length === 0) return null;

  const preview = rows
    .slice(0, 4)
    .map((row) => row.title)
    .join(" · ");

  return (
    <div className="shrink-0 border-b border-slate-200 bg-slate-50">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-100"
      >
        <ListTodo className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
        <span className="shrink-0 text-[11px] font-semibold text-slate-700">
          No date yet ({rows.length})
        </span>
        <span className="min-w-0 flex-1 truncate text-[11px] text-slate-500">{preview}</span>
        {open ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        )}
      </button>

      {open && (
        <ul className="max-h-32 overflow-y-auto border-t border-slate-200 bg-white px-3 py-1">
          {rows.map((row) => (
            <li
              key={row.key}
              className="flex items-baseline gap-1 border-b border-slate-100 py-1 text-[11px] leading-snug last:border-b-0"
            >
              <span className="min-w-0 flex-1 truncate font-medium text-slate-800">
                {row.title}
              </span>
              <span className="shrink-0 truncate text-slate-500">
                {[showOwner ? row.owner_name : null, row.job].filter(Boolean).join(" · ")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}