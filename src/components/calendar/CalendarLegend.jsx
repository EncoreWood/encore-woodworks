import { EVENT_LEGEND } from "./calendarTones";

// The Google swatch only appears while the personal overlay is on.
export default function CalendarLegend({ showGoogle = false }) {
  const items = EVENT_LEGEND.filter((item) => !item.overlay || showGoogle);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-200 bg-slate-50 px-3 py-2">
      {items.map(({ label, dot }) => (
        <span key={label} className="flex items-center gap-1.5">
          <span className={`h-2 w-2 rounded-full ${dot}`} />
          <span className="text-[10px] text-slate-600">{label}</span>
        </span>
      ))}
    </div>
  );
}