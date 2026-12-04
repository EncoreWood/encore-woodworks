import { Columns3, Inbox } from "lucide-react";

/**
 * Phone / tablet station queue: one stage at a time as a full-width vertical
 * list, with a labelled picker showing every stage and its live card count
 * (On Hold included) so nothing needs horizontal swiping. Tablet leads can flip
 * to the existing All Stages board.
 */
export default function StationQueue({
  stages,
  stage,
  onStageChange,
  allowAllStages,
  showAll,
  onShowAll,
  children,
}) {
  const current = stages.find(s => s.id === stage);

  return (
    <div className="space-y-3">
      <section aria-labelledby="station-picker-label">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <p id="station-picker-label" className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
            Station
          </p>
          {allowAllStages && (
            <button
              type="button"
              onClick={onShowAll}
              aria-pressed={!!showAll}
              className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                showAll
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              All Stages
            </button>
          )}
        </div>
        <div role="group" aria-labelledby="station-picker-label" className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
          {stages.map(s => {
            const active = !showAll && s.id === stage;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onStageChange(s.id)}
                aria-pressed={active}
                className={`min-h-[44px] rounded-lg border px-2 py-1.5 text-left transition-colors ${
                  active
                    ? "border-amber-500 bg-amber-50 text-amber-900 ring-1 ring-amber-300"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="block truncate text-[11px] font-semibold leading-tight">{s.label}</span>
                <span className={`block text-[11px] font-bold leading-tight ${active ? "text-amber-700" : "text-slate-500"}`}>
                  {s.count} {s.count === 1 ? "card" : "cards"}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {!showAll && current && (
        <div className="flex items-center justify-between gap-2">
          <h2 className="truncate text-base font-bold text-slate-900">{current.label}</h2>
          {current.ptsLabel && (
            <span className="flex flex-col items-center rounded-full border border-green-200 bg-green-100 px-2 py-0.5 leading-none text-green-700">
              <span className="text-[8px] font-semibold uppercase tracking-wide opacity-70">Today</span>
              <span className="mt-0.5 text-xs font-bold">{current.ptsLabel}</span>
            </span>
          )}
        </div>
      )}

      {!showAll && current && current.count === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center">
          <Inbox className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-700">Nothing at {current.label} right now</p>
          <p className="mt-1 text-xs text-slate-500">
            Cards land here as they move into this stage. Pick another station above to see its work.
          </p>
        </div>
      ) : (
        children
      )}
    </div>
  );
}