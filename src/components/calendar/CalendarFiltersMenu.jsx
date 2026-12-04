import { Check, ListFilter, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CALENDAR_FILTERS } from "./calendarFilters";

export default function CalendarFiltersMenu({ active, onToggle, onReset }) {
  const count = active.size;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-10 gap-1.5 text-xs sm:h-9"
          aria-label={count > 0 ? `Filters, ${count} event types showing` : "Filters, showing all events"}
        >
          <ListFilter className="w-3.5 h-3.5" />
          <span>Filters</span>
          {count > 0 && (
            <span className="rounded-full bg-amber-600 px-1.5 text-[10px] font-bold leading-4 text-white">{count}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-2">
        <div className="flex items-center justify-between px-1 pb-1.5">
          <p className="text-xs font-semibold text-slate-700">Show events</p>
          <button
            type="button"
            onClick={onReset}
            disabled={count === 0}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 disabled:text-slate-300"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
        </div>
        <div>
          {CALENDAR_FILTERS.map((f) => {
            const on = active.has(f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onToggle(f.id)}
                aria-pressed={on}
                className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-slate-100"
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded border ${
                    on ? "border-amber-600 bg-amber-600" : "border-slate-300 bg-white"
                  }`}
                >
                  {on && <Check className="h-3 w-3 text-white" />}
                </span>
                <span className="text-xs text-slate-700">{f.label}</span>
              </button>
            );
          })}
        </div>
        <p className="px-1 pt-1.5 text-[10px] text-slate-400">
          {count === 0 ? "Showing all event types" : `Showing ${count} of ${CALENDAR_FILTERS.length} event types`}
        </p>
      </PopoverContent>
    </Popover>
  );
}