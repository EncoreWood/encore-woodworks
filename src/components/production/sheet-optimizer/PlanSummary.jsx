import { cn } from "@/lib/utils";
import { formatInches } from "@/lib/sheetOptimizer/dimensions";

function Chip({ label, value }) {
  return (
    <span className="inline-flex items-baseline gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-500">
      <span className="font-semibold uppercase tracking-wide text-slate-400">{label}</span>
      <span className="font-semibold text-slate-700">{value}</span>
    </span>
  );
}

/** Sheet count, quantity checks and anything that does not fit. */
export default function PlanSummary({ plan }) {
  const s = plan.settings;
  const t = plan.totals;
  const unplacedCount = plan.unplaced.reduce((sum, entry) => sum + entry.unplacedQty, 0);

  return (
    <div className="space-y-2">
      <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2">
        <p className="text-sm font-bold text-amber-900">
          {t.sheets} sheet{t.sheets === 1 ? "" : "s"} · {t.placed} of {t.requested} parts placed
        </p>
        <p className="text-[11px] font-medium text-amber-800">Review dimensions and settings before cutting.</p>
      </div>

      {unplacedCount > 0 && (
        <div className="space-y-1.5 rounded-xl border border-red-300 bg-red-50 px-3 py-2">
          <p className="text-xs font-bold text-red-800">
            Partial layout — {unplacedCount} part{unplacedCount === 1 ? "" : "s"} do not fit
          </p>
          {plan.unplaced.map((entry) => (
            <div key={`${entry.key}-${entry.reason}`} className="text-[11px] leading-snug text-red-800">
              <p className="font-semibold">
                {entry.ref ? `${entry.ref} · ` : ""}
                {entry.name} — {entry.widthLabel} × {entry.lengthLabel} in × {entry.unplacedQty}
              </p>
              <p>{entry.message}</p>
            </div>
          ))}
          <p className="text-[11px] font-bold text-red-900">
            Adding a shop-ready cutlist is blocked until every part fits.
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        <Chip label="Material" value={`${s.material}${s.thickness ? ` · ${s.thickness}` : ""}`} />
        <Chip label="Stock" value={`${formatInches(s.sheetWidth)} × ${formatInches(s.sheetLength)}`} />
        <Chip label="Kerf" value={`${formatInches(s.kerf)}${s.kerfConfirmed ? " ✓" : ""}`} />
        <Chip label="Trim" value={s.trim > 0 ? `${formatInches(s.trim)}/edge` : "none"} />
        <Chip label="Grain" value={s.grain === "none" ? "rotation allowed" : "locked"} />
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-[11px]">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="px-2 py-1 text-left font-semibold">Part</th>
              <th className="px-2 py-1 text-left font-semibold">Size (in)</th>
              <th className="px-2 py-1 text-right font-semibold">Placed</th>
            </tr>
          </thead>
          <tbody>
            {plan.qty.map((entry) => (
              <tr key={entry.key} className="border-t border-slate-100">
                <td className="px-2 py-1 text-slate-700">
                  {entry.ref && <span className="font-semibold text-slate-900">{entry.ref} · </span>}
                  {entry.name}
                </td>
                <td className="whitespace-nowrap px-2 py-1 text-slate-600">
                  {entry.widthLabel} × {entry.lengthLabel}
                </td>
                <td className={cn("px-2 py-1 text-right font-bold", entry.ok ? "text-emerald-700" : "text-red-600")}>
                  {entry.placed}/{entry.requested} {entry.ok ? "✓" : "✗"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-[10px] leading-snug text-slate-500">
        {t.cutCount} straight cuts · waste {Math.round(t.wastePercent)}% of usable stock (leftovers{" "}
        {Math.round(t.offcutArea)} sq in · kerf and slivers {Math.round(t.kerfWasteArea)} sq in · trim{" "}
        {Math.round(t.trimWasteArea)} sq in). Layout: {plan.strategy}.
      </p>
    </div>
  );
}