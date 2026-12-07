import { STATUS_CONFIG, STATUS_FLOW } from "./missingItemStatusConfig";

/**
 * The missing-item sequence (Open → Ordered → Received → In Production →
 * Ready for Install → Completed) with this item's own step picked out as its
 * status. Past steps stay green, future steps stay muted, and the whole thing
 * wraps instead of scrolling sideways. Used by By Project and Action Queue,
 * which both render MissingItemRow.
 */
export default function MissingItemStatusTrack({ status }) {
  const known = STATUS_FLOW.indexOf(status === "Resolved" ? "Completed" : status);
  const currentKey = known === -1 ? "Open" : (status === "Resolved" ? "Completed" : status);
  const currentIndex = known === -1 ? 0 : known;

  return (
    <ol className="flex flex-wrap items-center gap-x-1 gap-y-1" aria-label="Missing item progress">
      {STATUS_FLOW.map((s, i) => {
        const isCurrent = s === currentKey;
        const isPast = i < currentIndex;
        const cfg = STATUS_CONFIG[s] || STATUS_CONFIG.Open;
        return (
          <li key={s} className="flex items-center gap-1">
            {i > 0 && <span className="text-[10px] leading-none text-slate-300" aria-hidden="true">›</span>}
            {isCurrent ? (
              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${cfg.color}`}>
                <span className="text-[9px] font-bold uppercase tracking-wide opacity-70">Status</span>
                {cfg.label}
              </span>
            ) : (
              <span className={`text-[11px] leading-tight ${isPast ? "font-medium text-emerald-600" : "text-slate-400"}`}>
                {cfg.label}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}