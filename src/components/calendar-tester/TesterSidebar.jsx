import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CALENDAR_FILTERS } from "@/components/calendar/calendarFilters";
import MiniMonth from "./MiniMonth";
import { TESTER_CALENDARS, toDateKey } from "./testerData";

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

export default function TesterSidebar({
  mode,
  selectedDate,
  onSelectDate,
  onShiftMonth,
  visible,
  onToggleCalendar,
  onCreate,
  filters,
  onToggleFilter,
  onClearFilters,
}) {
  const isLive = mode === "live";

  return (
    <div className="flex flex-col gap-3 p-3">
      {!isLive && (
        <Button
          onClick={() => onCreate({})}
          className="h-10 w-full gap-1.5 bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Create
        </Button>
      )}

      <MiniMonth
        selectedDate={selectedDate}
        onSelectDate={onSelectDate}
        onShiftMonth={onShiftMonth}
      />

      <div>
        <label
          htmlFor="tester-jump-date"
          className="text-[10px] font-semibold uppercase tracking-wide text-slate-500"
        >
          Jump to date
        </label>
        <input
          id="tester-jump-date"
          type="date"
          value={toDateKey(selectedDate)}
          onChange={(event) => {
            if (event.target.value) onSelectDate(event.target.value);
          }}
          className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700"
        />
      </div>

      {isLive ? (
        <div className="border-t border-slate-200 pt-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Event types
          </p>
          <div className="mt-1.5 space-y-0.5">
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
        </div>
      ) : (
        <div className="border-t border-slate-200 pt-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Calendars
          </p>
          <div className="mt-1.5 space-y-0.5">
            {TESTER_CALENDARS.map((calendar) => (
              <ToggleRow
                key={calendar.id}
                on={Boolean(visible[calendar.id])}
                accent={calendar.accent}
                label={calendar.label}
                pressedLabel={`${visible[calendar.id] ? "Hide" : "Show"} ${calendar.label} calendar`}
                onClick={() => onToggleCalendar(calendar.id)}
              />
            ))}
          </div>
        </div>
      )}

      <p className="mt-auto text-[11px] leading-relaxed text-slate-400">
        {isLive
          ? "Read-only preview of your Encore calendar. Nothing here is saved or changed, and personal Google events are not shown."
          : "Fictional events for testing layout and workflow. Changes stay in this browser and never touch Encore records."}
      </p>
    </div>
  );
}