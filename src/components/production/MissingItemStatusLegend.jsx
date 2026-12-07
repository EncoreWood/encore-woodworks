import { STATUS_CONFIG, STATUS_FLOW } from "./missingItemStatusConfig";

/**
 * The missing-item sequence, shown once at the top of the list instead of on
 * every card. Each row shows only its own current status.
 */
export default function MissingItemStatusLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] leading-tight text-slate-500">
      <span className="font-bold uppercase tracking-wide text-slate-400">Status flow</span>
      {STATUS_FLOW.map((s, i) => (
        <span key={s} className="flex items-center gap-1">
          {i > 0 && <span className="text-slate-300" aria-hidden="true">›</span>}
          <span>{STATUS_CONFIG[s]?.label || s}</span>
        </span>
      ))}
    </div>
  );
}