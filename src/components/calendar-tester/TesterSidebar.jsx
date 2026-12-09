import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import MiniMonth from "./MiniMonth";
import { TESTER_CALENDARS, toDateKey } from "./testerData";

export default function TesterSidebar({
  selectedDate,
  onSelectDate,
  onShiftMonth,
  visible,
  onToggleCalendar,
  onCreate,
}) {
  return (
    <div className="flex flex-col gap-3 p-3">
      <Button
        onClick={() => onCreate({})}
        className="h-10 w-full gap-1.5 bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700"
      >
        <Plus className="h-4 w-4" />
        Create
      </Button>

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

      <div className="border-t border-slate-200 pt-3">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          Calendars
        </p>
        <div className="mt-1.5 space-y-0.5">
          {TESTER_CALENDARS.map((calendar) => {
            const on = Boolean(visible[calendar.id]);
            return (
              <button
                key={calendar.id}
                type="button"
                aria-pressed={on}
                aria-label={`${on ? "Hide" : "Show"} ${calendar.label} calendar`}
                onClick={() => onToggleCalendar(calendar.id)}
                className="flex w-full touch-manipulation items-center gap-2 rounded-md px-1.5 py-2.5 text-left text-[13px] hover:bg-slate-50"
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded-[3px] border ${
                    on ? "border-transparent" : "border-slate-300 bg-white"
                  }`}
                  style={on ? { backgroundColor: calendar.accent } : undefined}
                >
                  {on && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                </span>
                <span className={on ? "font-medium text-slate-800" : "text-slate-500"}>
                  {calendar.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <p className="mt-auto text-[11px] leading-relaxed text-slate-400">
        Fictional events for testing layout and workflow. Changes stay in this browser and never
        touch Encore records.
      </p>
    </div>
  );
}