import { format, isToday } from "date-fns";
import { Plus } from "lucide-react";
import { displayTime, eventTone } from "./testerData";
import { itemLabel, jobLabel } from "@/lib/testerJobLabel";

// The selected day's agenda, sitting under the month grid in the same scroll.
// It lists every event type for that day, whatever the grid is filtering to,
// and it is a reading surface: rows open the same details as the grid.
export default function MonthDayAgenda({
  date,
  events = [],
  itemNoun = "event",
  emptyHint,
  readOnly = true,
  footnote,
  onOpenEvent,
  onAddForDay,
}) {
  const count = events.length;

  return (
    <section
      aria-label={`Agenda for ${format(date, "EEEE, MMMM d")}`}
      className="border-t border-slate-200 bg-white"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-3 pb-1.5 pt-3">
        <h3 className="text-[13px] font-semibold text-slate-800">
          {format(date, "EEEE, MMMM d")}
        </h3>
        {isToday(date) && (
          <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-white">
            Today
          </span>
        )}
        <span className="text-[11px] text-slate-500">
          {count === 0 ? "Nothing scheduled" : `${count} ${itemNoun}${count === 1 ? "" : "s"}`}
        </span>
        {onAddForDay && (
          <button
            type="button"
            onClick={onAddForDay}
            aria-label={`Add an item on ${format(date, "EEEE, MMMM d")}`}
            className="ml-auto flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            Add for this day
          </button>
        )}
      </div>

      {count === 0 ? (
        <p className="px-3 pb-2 text-[12px] text-slate-500">{emptyHint || "Nothing on this day."}</p>
      ) : (
        <ul className="border-t border-slate-100">
          {events.map((item) => {
            const tone = eventTone(item);
            const job = jobLabel(item);
            return (
              <li key={item.id} className="border-b border-slate-100 last:border-b-0">
                <button
                  type="button"
                  onClick={() => onOpenEvent?.(item)}
                  title={itemLabel(item)}
                  aria-label={`${itemLabel(item)}, ${tone.label}`}
                  className="flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-slate-50"
                >
                  <span className="w-11 shrink-0 pt-[3px] text-[10px] font-medium tabular-nums text-slate-500">
                    {item.allDay ? "All day" : displayTime(item)}
                  </span>
                  <span
                    aria-hidden="true"
                    className="mt-[6px] h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: tone.accent }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                      <span className="min-w-0 max-w-full truncate text-[12.5px] font-medium text-slate-800">
                        {item.title}
                        {job && <span className="font-normal text-slate-500"> · {job}</span>}
                      </span>
                      {item.overdue && (
                        <span className="rounded bg-red-50 px-1 py-[1px] text-[9px] font-semibold uppercase tracking-wide text-red-600">
                          Overdue
                        </span>
                      )}
                      {item.completed && (
                        <span className="rounded bg-emerald-50 px-1 py-[1px] text-[9px] font-semibold uppercase tracking-wide text-emerald-700">
                          Done
                        </span>
                      )}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[10.5px] text-slate-500">
                      <span
                        className="rounded px-1.5 py-[1px] text-[9.5px] font-semibold uppercase tracking-wide"
                        style={{ backgroundColor: tone.tint, color: tone.accent }}
                      >
                        {item.quickType || tone.label}
                      </span>
                      {item.owner && <span className="truncate">{item.owner}</span>}
                      {item.subtitle && <span className="truncate">· {item.subtitle}</span>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <p className="px-3 pb-2 pt-1.5 text-[10px] text-slate-400">
        {footnote ||
          (readOnly
            ? "Read-only preview. Open a row for its details."
            : "Sample data. Open a row to edit it.")}
      </p>
    </section>
  );
}