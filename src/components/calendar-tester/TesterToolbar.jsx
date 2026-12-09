import { ChevronLeft, ChevronRight, Lock, PanelLeft, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

const VIEWS = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "schedule", label: "Schedule" },
];

// Manager Schedules is only offered to the people the Calendar tab already lets
// in, so it carries the flag the page resolves before showing it.
const MODES = [
  { id: "live", label: "Current Encore" },
  { id: "managers", label: "Manager Schedules", managerAccess: true },
  { id: "sample", label: "Sample data" },
];

export default function TesterToolbar({
  mode,
  onModeChange,
  view,
  onViewChange,
  title,
  timezone,
  onToday,
  onPrev,
  onNext,
  onToggleSidebar,
  onReset,
  isNarrow,
  showManagerMode = false,
}) {
  const modes = MODES.filter((option) => !option.managerAccess || showManagerMode);

  return (
    <header className="shrink-0 border-b border-slate-200 bg-white">
      {/* Data source: Current Encore is the default and is read-only. */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-2 py-1.5 sm:px-4">
        <div
          role="group"
          aria-label="Data source"
          className="flex shrink-0 items-center rounded-md border border-slate-200 bg-slate-50 p-0.5"
        >
          {modes.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={mode === option.id}
              onClick={() => onModeChange(option.id)}
              className={`touch-manipulation rounded px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                mode === option.id
                  ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {mode === "live" ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-300">
            <Lock className="h-3 w-3" aria-hidden="true" />
            Read-only preview
          </span>
        ) : mode === "managers" ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-300">
            <Lock className="h-3 w-3" aria-hidden="true" />
            Managers only · read-only
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
            Tester <span aria-hidden="true">•</span> Sample data only
          </span>
        )}

        {mode === "sample" ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={onReset}
            className="ml-auto h-7 gap-1 px-2 text-[11px] font-medium text-slate-600 hover:text-slate-900"
          >
            <RotateCcw className="h-3 w-3" />
            Reset sample data
          </Button>
        ) : (
          <span className="ml-auto hidden text-[11px] text-slate-400 sm:inline">
            {mode === "managers"
              ? "Manager tasks · nothing is edited here"
              : "Your Encore data · Google not included"}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 px-2 py-2 sm:gap-2 sm:px-4">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Toggle calendar sidebar"
          onClick={onToggleSidebar}
          className="h-10 w-10 shrink-0 text-slate-600"
        >
          <PanelLeft className="h-4 w-4" />
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={onToday}
          className="h-10 shrink-0 border-slate-300 px-3 text-xs font-semibold text-slate-700 sm:h-9"
        >
          Today
        </Button>

        <div className="flex shrink-0 items-center">
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Previous ${view}`}
            onClick={onPrev}
            className="h-10 w-10 text-slate-600 sm:h-9 sm:w-9"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Next ${view}`}
            onClick={onNext}
            className="h-10 w-10 text-slate-600 sm:h-9 sm:w-9"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-lg">{title}</h1>
          <p className="truncate text-[10px] leading-tight text-slate-400">{timezone}</p>
        </div>

        {isNarrow ? (
          <select
            aria-label="Calendar view"
            value={view}
            onChange={(event) => onViewChange(event.target.value)}
            className="h-10 shrink-0 rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700"
          >
            {VIEWS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        ) : (
          <div
            role="group"
            aria-label="Calendar view"
            className="flex shrink-0 items-center rounded-md border border-slate-200 bg-slate-50 p-0.5"
          >
            {VIEWS.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={view === option.id}
                onClick={() => onViewChange(option.id)}
                className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                  view === option.id
                    ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </header>
  );
}