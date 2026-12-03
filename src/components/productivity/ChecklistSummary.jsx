import { AlertTriangle, ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { key: "lean", label: "Lean time" },
  { key: "productive", label: "Productive" },
  { key: "clean", label: "Clean area" },
];

/** Daily habits ticked off in the End of Day Review, plus the mistake count. */
export default function ChecklistSummary({ stats, mistakeCount, rangeName }) {
  const inRange = rangeName.toLowerCase();

  return (
    <div className="mt-2 rounded-lg bg-slate-50 px-2 py-1.5 space-y-1">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">
          <ListChecks className="w-3 h-3" /> Daily checklist
        </p>
        <p className="text-[10px] text-slate-400">
          {stats.reviews} review{stats.reviews === 1 ? "" : "s"} in {inRange}
        </p>
      </div>

      <div className="flex flex-wrap gap-1">
        {ITEMS.map(({ key, label }) => {
          const done = stats[key] || 0;
          const all = stats.reviews > 0 && done === stats.reviews;
          return (
            <span
              key={key}
              className={cn(
                "px-1.5 py-0.5 rounded border text-[10px] font-medium",
                all
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                  : done > 0
                    ? "bg-amber-50 border-amber-200 text-amber-700"
                    : "bg-white border-slate-200 text-slate-400"
              )}
            >
              {label} {done}/{stats.reviews}
            </span>
          );
        })}
      </div>

      <div className="flex items-center justify-between border-t border-slate-200/70 pt-1">
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
          <AlertTriangle className="w-3 h-3 text-red-500" /> Mistakes reported
        </span>
        <span
          className={cn(
            "text-[11px] font-semibold",
            mistakeCount > 0 ? "text-red-600" : "text-slate-400"
          )}
        >
          {mistakeCount} in {inRange}
        </span>
      </div>
    </div>
  );
}