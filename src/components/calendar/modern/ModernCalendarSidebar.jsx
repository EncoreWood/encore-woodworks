import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { CALENDAR_FILTERS } from "@/components/calendar/calendarFilters";
import { FEDERAL_HOLIDAY_TONE } from "@/lib/federalHolidays";
import { eventTypeSummary } from "@/lib/testerSidebar";
import MiniMonth from "@/components/calendar-tester/MiniMonth";
import { toDateKey } from "@/components/calendar-tester/testerData";

function ToggleRow({ on, accent, label, onClick, pressedLabel }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={pressedLabel || label}
      onClick={onClick}
      className="flex w-full touch-manipulation items-center gap-2 rounded-md px-1.5 py-2.5 text-left text-[13px] hover:bg-slate-50"
    >
      <span
        className={`flex h-4 w-4 items-center justify-center rounded-[3px] border ${
          on ? "border-transparent" : "border-slate-300 bg-white"
        }`}
        style={on ? { backgroundColor: accent } : undefined}
      >
        {on && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
      </span>
      <span className={on ? "font-medium text-slate-800" : "text-slate-500"}>{label}</span>
    </button>
  );
}

// The Calendar's own filters and layers, in the compact sidebar the approved
// layout uses. The chosen event types live in the page, so collapsing the list
// never changes them.
export default function ModernCalendarSidebar({
  selectedDate,
  onSelectDate,
  onShiftMonth,
  filters,
  onToggleFilter,
  onClearFilters,
  federalHolidays = true,
  onToggleFederalHolidays,
  managerTasks = false,
}) {
  const [typesOpen, setTypesOpen] = useState(false);

  return (
    <div className="flex flex-col gap-3 p-3">
      <MiniMonth
        selectedDate={selectedDate}
        onSelectDate={onSelectDate}
        onShiftMonth={onShiftMonth}
      />

      <div>
        <label
          htmlFor="modern-calendar-jump-date"
          className="text-[10px] font-semibold uppercase tracking-wide text-slate-500"
        >
          Jump to date
        </label>
        <input
          id="modern-calendar-jump-date"
          type="date"
          value={toDateKey(selectedDate)}
          onChange={(event) => {
            if (event.target.value) onSelectDate(event.target.value);
          }}
          className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700"
        />
      </div>

      <div className="border-t border-slate-200 pt-3">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Layers</p>
        <div className="mt-1.5 space-y-0.5">
          <ToggleRow
            on={Boolean(federalHolidays)}
            accent={FEDERAL_HOLIDAY_TONE.accent}
            label="U.S. federal holidays"
            pressedLabel={`${federalHolidays ? "Hide" : "Show"} U.S. federal holidays`}
            onClick={onToggleFederalHolidays}
          />
        </div>
        {managerTasks && (
          <p className="mt-1 px-1.5 text-[11px] leading-relaxed text-slate-500">
            Dated manager tasks are included for your role. Undated ones stay in Manager
            Schedules.
          </p>
        )}
      </div>

      <div className="border-t border-slate-200 pt-3">
        <button
          type="button"
          onClick={() => setTypesOpen((value) => !value)}
          aria-expanded={typesOpen}
          aria-controls="modern-calendar-event-types"
          className="flex w-full touch-manipulation items-center gap-1.5 rounded-md px-1.5 py-2 text-left hover:bg-slate-50"
        >
          <ChevronDown
            aria-hidden="true"
            className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform ${
              typesOpen ? "rotate-180" : ""
            }`}
          />
          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Event types
          </span>
          <span className="ml-auto rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
            {eventTypeSummary(filters)}
          </span>
        </button>

        {typesOpen && (
          <div id="modern-calendar-event-types" className="mt-1 space-y-0.5">
            <ToggleRow
              on={filters.size === 0}
              accent="#475569"
              label="All event types"
              pressedLabel="Show all event types"
              onClick={onClearFilters}
            />
            {CALENDAR_FILTERS.map((filter) => (
              <ToggleRow
                key={filter.id}
                on={filters.has(filter.id)}
                accent="#475569"
                label={filter.label}
                pressedLabel={`${filters.has(filter.id) ? "Hide" : "Show"} ${filter.label}`}
                onClick={() => onToggleFilter(filter.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}