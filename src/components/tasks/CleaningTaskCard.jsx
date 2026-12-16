import { CheckCircle2, Circle, Loader2, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The cleaning duty of the day, shown on the employee's Tasks page. Checking it
 * off writes the same completed flag the Calendar's cleaning widget uses.
 */
export default function CleaningTaskCard({ cleaning, onToggle, saving, showNames }) {
  const done = !!cleaning.completed;

  return (
    <div
      className={cn(
        "flex items-start gap-3 p-4 rounded-xl border shadow-sm transition-all",
        done ? "border-green-200 bg-green-50/50" : "border-teal-200 bg-teal-50/40"
      )}
    >
      <button
        onClick={() => onToggle(!done)}
        disabled={saving}
        className={cn(
          "mt-0.5 flex-shrink-0 transition-colors",
          done ? "text-green-500 hover:text-green-600" : "text-teal-500 hover:text-teal-700"
        )}
        title={done ? "Mark cleaning as not done" : "Mark cleaning as done"}
      >
        {saving ? (
          <Loader2 className="w-5 h-5 animate-spin" />
        ) : done ? (
          <CheckCircle2 className="w-5 h-5" />
        ) : (
          <Circle className="w-5 h-5" />
        )}
      </button>

      <div className="flex-1 min-w-0">
        <p className={cn("font-semibold text-sm", done ? "text-slate-500 line-through" : "text-slate-900")}>
          Shop cleaning
        </p>
        <div className="flex flex-wrap gap-1.5 mt-2">
          <span className="text-xs bg-teal-100 text-teal-800 px-2 py-0.5 rounded-full">
            {cleaning.label}
          </span>
          {showNames && cleaning.people.length > 0 && (
            <span className="text-xs bg-white text-slate-600 border border-slate-200 px-2 py-0.5 rounded-full truncate max-w-[220px]">
              {cleaning.people.join(", ")}
            </span>
          )}
          {done && (
            <span className="text-xs inline-flex items-center gap-1 text-green-700">
              <Sparkles className="w-3.5 h-3.5" /> Done
            </span>
          )}
        </div>
      </div>
    </div>
  );
}