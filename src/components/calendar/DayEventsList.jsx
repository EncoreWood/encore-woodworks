import { Link } from "react-router-dom";
import { CalendarX, CheckCircle2, Pencil, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { toneFor } from "./calendarTones";

function TimeLabel({ ev }) {
  return (
    <div className="w-14 flex-shrink-0 pt-0.5 text-[11px] font-semibold text-slate-500">
      {ev.timeMinutes == null ? "All day" : ev.time}
    </div>
  );
}

function RowBody({ ev }) {
  const tone = toneFor(ev);
  return (
    <>
      <div className="flex min-w-0 items-center gap-1.5">
        <span className={`h-2 w-2 flex-shrink-0 rounded-full ${tone.dot}`} />
        <span className="truncate text-[10px] font-bold uppercase tracking-wide text-slate-500">{ev.category}</span>
        {ev.completed && <CheckCircle2 className="h-3 w-3 flex-shrink-0 text-emerald-500" />}
        {ev.isOccurrence && (
          <span className="flex-shrink-0 rounded bg-slate-100 px-1 text-[9px] font-bold uppercase tracking-wide text-slate-500">
            Repeats
          </span>
        )}
      </div>
      <p
        className={`text-sm font-semibold leading-snug break-words ${
          ev.completed ? "text-slate-400 line-through" : "text-slate-900"
        }`}
      >
        {ev.title}
      </p>
      {ev.subtitle && <p className="truncate text-[11px] text-slate-500">{ev.subtitle}</p>}
      {(ev.details || []).filter(Boolean).map((d, i) => (
        <p key={i} className="truncate text-[11px] text-slate-500">
          {d}
        </p>
      ))}
    </>
  );
}

function RowActions({ ev, actions }) {
  if (ev.kind === "task") {
    // A repeated date is checked off on its own; the series is never completed.
    const onToggle = ev.isOccurrence
      ? () => actions.toggleOccurrenceTask?.(ev.raw, ev.occurrenceDate)
      : () => actions.toggleMeetingTask(ev.raw);
    return (
      <Checkbox
        checked={!!ev.completed}
        onCheckedChange={onToggle}
        disabled={ev.isOccurrence && !actions.toggleOccurrenceTask}
        aria-label={`Mark "${ev.title}" ${ev.completed ? "not complete" : "complete"}`}
        className="mt-1 data-[state=checked]:bg-purple-600"
      />
    );
  }
  if (ev.kind === "myTask") {
    return (
      <Checkbox
        checked={!!ev.completed}
        onCheckedChange={() => actions.toggleAssignedTask(ev.raw)}
        aria-label={`Mark "${ev.title}" ${ev.completed ? "not complete" : "complete"}`}
        className="mt-1 data-[state=checked]:bg-indigo-600"
      />
    );
  }
  if (ev.kind === "cleaningWeek") {
    return (
      <div className="flex flex-shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => actions.toggleCleaning(ev.raw, ev.extra?.slot, ev.completed)}
          aria-label={ev.completed ? "Mark cleaning not complete" : "Mark cleaning complete"}
          title={ev.completed ? "Mark not complete" : "Mark complete"}
          className={`rounded border px-1.5 py-0.5 text-[11px] transition-all ${
            ev.completed
              ? "border-green-300 bg-green-100 text-green-700"
              : "border-slate-200 bg-white text-slate-400 hover:border-green-400 hover:text-green-600"
          }`}
        >
          {ev.completed ? "✓" : "○"}
        </button>
        <button
          type="button"
          onClick={() => actions.subCleaning(ev.raw, ev.extra?.slot)}
          aria-label="Sub someone out of this cleaning"
          title="Sub someone out"
          className="px-1 text-[11px] text-slate-300 hover:text-amber-500"
        >
          ⇄
        </button>
      </div>
    );
  }
  if (ev.kind === "generalMeeting" || ev.kind === "holiday") {
    // A repeated date edits the series or drops just itself — it can never delete
    // the record behind the series.
    if (ev.isOccurrence) {
      return (
        <div className="flex flex-shrink-0 items-center">
          <button
            type="button"
            onClick={() => actions.editItem(ev)}
            aria-label={`Edit the series for ${ev.title}`}
            title="Edit series"
            className="mt-0.5 rounded p-1 text-slate-300 hover:text-slate-700"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => actions.skipOccurrence?.(ev)}
            aria-label={`Skip ${ev.title} on this date`}
            title="Skip this occurrence"
            className="mt-0.5 rounded p-1 text-amber-400 hover:text-amber-600"
          >
            <CalendarX className="h-3.5 w-3.5" />
          </button>
        </div>
      );
    }
    return (
      <div className="flex flex-shrink-0 items-center">
        <button
          type="button"
          onClick={() => actions.editItem(ev)}
          aria-label={`Edit ${ev.title}`}
          title="Edit"
          className="mt-0.5 rounded p-1 text-slate-300 hover:text-slate-700"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => actions.deleteItem(ev)}
          aria-label={`Delete ${ev.title}`}
          title="Delete"
          className="mt-0.5 rounded p-1 text-rose-300 hover:text-red-500"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }
  return null;
}

// One chronological list for a single day. Used by the agenda, the selected-day
// pane and the month drill-in so every view shows the same events and actions.
export default function DayEventsList({ events, actions }) {
  if (!events || events.length === 0) {
    return <p className="px-4 py-6 text-center text-xs italic text-slate-400">Nothing scheduled for this day.</p>;
  }

  return (
    <ul className="divide-y divide-slate-100">
      {events.map((ev) => {
        const inner = (
          <>
            <TimeLabel ev={ev} />
            <div className="min-w-0 flex-1">
              <RowBody ev={ev} />
            </div>
            <RowActions ev={ev} actions={actions} />
          </>
        );

        // Google overlay rows are read-only: no checkbox, no edit, no navigation.
        if (ev.kind === "google") {
          return (
            <li key={ev.key}>
              <button
                type="button"
                onClick={() => actions?.openGoogleEvent?.(ev)}
                className="flex w-full gap-2 px-3 py-2.5 text-left hover:bg-slate-50"
              >
                {inner}
              </button>
            </li>
          );
        }

        return ev.to ? (
          <li key={ev.key}>
            <Link to={ev.to} className="flex gap-2 px-3 py-2.5 hover:bg-slate-50">
              {inner}
            </Link>
          </li>
        ) : (
          <li key={ev.key} className="flex gap-2 px-3 py-2.5">
            {inner}
          </li>
        );
      })}
    </ul>
  );
}