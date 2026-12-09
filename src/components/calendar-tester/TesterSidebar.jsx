import { useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CALENDAR_FILTERS } from "@/components/calendar/calendarFilters";
import { FEDERAL_HOLIDAY_TONE } from "@/lib/federalHolidays";
import { eventTypeSummary } from "@/lib/testerSidebar";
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
  managers = [],
  manager = "all",
  onManagerChange,
  federalHolidays = true,
  onToggleFederalHolidays,
  canOverlayManagerTasks = false,
  showManagerTasks = false,
  onToggleManagerTasks,
}) {
  const isLive = mode === "live";
  const isManager = mode === "managers";
  const isSample = mode === "sample";
  // The disclosure's own state only. The chosen filters live in the page, so
  // collapsing the list never changes them.
  const [typesOpen, setTypesOpen] = useState(false);

  const note = isLive
    ? "Read-only preview of your Encore calendar. Nothing here is saved or changed, and personal Google events are not shown."
    : isManager
      ? "Read-only preview of the manager schedules. Nothing here is dragged, edited or completed."
      : "Fictional events for testing layout and workflow. Changes stay in this browser and never touch Encore records.";

  return (
    <div className="flex flex-col gap-3 p-3">
      {isSample && (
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

      {isManager && (
        <div className="border-t border-slate-200 pt-3">
          <label
            htmlFor="tester-manager"
            className="text-[10px] font-semibold uppercase tracking-wide text-slate-500"
          >
            Managers
          </label>
          <select
            id="tester-manager"
            aria-label="Filter by manager"
            value={manager}
            onChange={(event) => onManagerChange?.(event.target.value)}
            className="mt-1.5 h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700"
          >
            <option value="all">All managers</option>
            {managers.map((option) => (
              <option key={option.name} value={option.name}>
                {option.name}
                {typeof option.count === "number" ? ` (${option.count})` : ""}
              </option>
            ))}
          </select>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
            Only tasks are on a manager&apos;s own schedule. Encore&apos;s meetings and installs
            carry no owner, so they are not shown here.
          </p>
        </div>
      )}

      {(isLive || isManager) && (
        <div className="border-t border-slate-200 pt-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Layers
          </p>
          <div className="mt-1.5 space-y-0.5">
            <ToggleRow
              on={Boolean(federalHolidays)}
              accent={FEDERAL_HOLIDAY_TONE.accent}
              label="U.S. federal holidays"
              pressedLabel={`${federalHolidays ? "Hide" : "Show"} U.S. federal holidays`}
              onClick={onToggleFederalHolidays}
            />
          </div>
        </div>
      )}

      {isLive && (
        <div className="border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={() => setTypesOpen((value) => !value)}
            aria-expanded={typesOpen}
            aria-controls="tester-event-types"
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
            <div id="tester-event-types" className="mt-1 space-y-0.5">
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
      )}

      {isLive && canOverlayManagerTasks && (
        <div className="border-t border-slate-200 pt-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Manager tasks
          </p>
          <div className="mt-1.5 space-y-0.5">
            <ToggleRow
              on={Boolean(showManagerTasks)}
              accent="#334155"
              label="Show manager tasks"
              pressedLabel={`${showManagerTasks ? "Hide" : "Show"} manager tasks`}
              onClick={onToggleManagerTasks}
            />
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            Dated tasks from the manager schedules, all day. Undated ones stay in Manager
            Schedules.
          </p>
        </div>
      )}

      {isSample && (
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

      <p className="mt-auto text-[11px] leading-relaxed text-slate-400">{note}</p>
    </div>
  );
}