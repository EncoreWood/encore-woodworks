import { cn } from "@/lib/utils";
import { describeCut } from "@/lib/sheetOptimizer/nest";
import SheetDiagram from "./SheetDiagram";

function Swatch({ className, label }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={cn("inline-block h-2 w-2 rounded-sm", className)} />
      {label}
    </span>
  );
}

/** One sheet at a time: scaled diagram beside the exact list, with the cut order. */
export default function SheetPreview({ plan, active, onSelect }) {
  const sheet = plan.sheets[active] || plan.sheets[0];
  if (!sheet) return null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {plan.sheets.map((entry, index) => (
          <button
            key={entry.index}
            type="button"
            onClick={() => onSelect(index)}
            className={cn(
              "rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors",
              index === active
                ? "border-amber-500 bg-amber-100 text-amber-900"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
            )}
          >
            Sheet {entry.index} · {entry.placements.length} part{entry.placements.length === 1 ? "" : "s"}
          </button>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,250px)]">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
          <SheetDiagram plan={plan} sheet={sheet} />
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-500">
            <Swatch className="border border-amber-700 bg-amber-50" label="part" />
            <Swatch className="bg-amber-500" label="kerf" />
            <Swatch className="bg-slate-200" label="leftover offcut" />
            {plan.settings.trim > 0 && <Swatch className="bg-slate-300" label="trim" />}
          </div>
        </div>

        <div className="space-y-1.5">
          <h4 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Parts on sheet {sheet.index}
          </h4>
          <ul className="space-y-1">
            {sheet.placements.map((part) => (
              <li key={part.number} className="flex gap-1.5 rounded-md border border-slate-100 bg-white px-1.5 py-1">
                <span className="mt-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded bg-amber-100 text-[10px] font-bold text-amber-900">
                  {part.number}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-semibold text-slate-800">
                    {part.ref ? `${part.ref} · ` : ""}
                    {part.name}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {part.widthLabel} × {part.lengthLabel} in
                    {part.rotated ? " · rotated 90°" : ""}
                  </p>
                  {part.note && <p className="truncate text-[10px] italic text-slate-500">{part.note}</p>}
                </div>
              </li>
            ))}
          </ul>

          <details className="rounded-md border border-slate-200 bg-white px-2 py-1">
            <summary className="cursor-pointer text-[11px] font-semibold text-slate-600">
              Cut order ({sheet.cuts.length} straight cuts)
            </summary>
            <ol className="mt-1 space-y-1">
              {sheet.cuts.map((cut) => (
                <li key={cut.step} className="text-[10px] leading-snug text-slate-600">
                  <span className="font-bold text-slate-700">{cut.step}.</span> {describeCut(cut)}
                </li>
              ))}
            </ol>
          </details>
        </div>
      </div>
    </div>
  );
}