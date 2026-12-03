import { AlertTriangle } from "lucide-react";

/** Mistakes one employee reported, shown inside the expanded card. */
export default function MistakesList({ mistakes }) {
  if (!mistakes.length) return null;

  return (
    <>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 pt-1">
        Mistakes
      </p>
      {mistakes.map((mistake) => {
        const title =
          [mistake.mistake_of, mistake.mistake_type].filter(Boolean).join(" · ") || "Mistake";
        const meta = [
          mistake.stem_of_mistake ? `at ${mistake.stem_of_mistake}` : "",
          mistake.date,
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <div key={mistake.id} className="flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 text-red-500 mt-0.5 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-slate-700 truncate">
                {title}
                {mistake.project_name ? ` · ${mistake.project_name}` : ""}
              </p>
              {meta && <p className="text-[10px] text-slate-400">{meta}</p>}
              {mistake.description && (
                <p className="text-[11px] text-slate-600 line-clamp-2">{mistake.description}</p>
              )}
            </div>
          </div>
        );
      })}
    </>
  );
}