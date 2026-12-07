/**
 * One visual card per confidently identified cabinet. Its header states the
 * cabinet label and a plain count; the missing-item rows inside it are untouched
 * and independent of each other.
 */
export default function CabinetGroupCard({ label, active, total, isUnassigned, children }) {
  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 border-b border-slate-100 bg-slate-50/80 px-3 py-1.5 sm:px-4">
        {isUnassigned ? (
          <span className="text-[11px] font-semibold italic text-slate-500">{label}</span>
        ) : (
          <>
            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Cabinet</span>
            <span className="break-words text-xs font-bold text-slate-800">{label}</span>
          </>
        )}
        <span className="ml-auto flex-shrink-0 text-[11px] font-medium text-slate-500">
          {active} active<span className="text-slate-400"> / {total}</span>
        </span>
      </div>
      <div className="divide-y divide-slate-100">{children}</div>
    </section>
  );
}