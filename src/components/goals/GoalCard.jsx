import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { CheckCircle2, Circle, Pencil, Trash2 } from "lucide-react";

/** One employee goal with its plan checklist and completion state. */
export default function GoalCard({ goal, onToggleStep, onEdit, onDelete, readOnly = false }) {
  const items = goal.checklist || [];
  const done = items.filter((i) => i.done).length;
  const completed = goal.status === "completed";
  const pct = items.length
    ? Math.round((done / items.length) * 100)
    : completed
      ? 100
      : 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={`font-semibold text-slate-900 ${completed ? "line-through text-slate-500" : ""}`}>
            {goal.title}
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <Badge
              className={`border-0 ${completed ? "bg-emerald-100 text-emerald-700" : "bg-blue-100 text-blue-700"}`}
            >
              {completed ? "Completed" : "In progress"}
            </Badge>
            {goal.target_date && (
              <span className="text-xs text-slate-500">
                Target {format(new Date(goal.target_date + "T12:00:00"), "MMM d, yyyy")}
              </span>
            )}
          </div>
        </div>
        {!readOnly && (
          <div className="flex gap-1 flex-shrink-0">
            {onEdit && (
              <Button size="icon" variant="ghost" className="h-8 w-8 text-slate-400" title="Edit goal" onClick={() => onEdit(goal)}>
                <Pencil className="w-3.5 h-3.5" />
              </Button>
            )}
            {onDelete && (
              <Button size="icon" variant="ghost" className="h-8 w-8 text-slate-400 hover:text-red-600" title="Delete goal" onClick={() => onDelete(goal)}>
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        )}
      </div>

      {goal.description && (
        <p className="text-sm text-slate-600 mt-2 whitespace-pre-wrap">{goal.description}</p>
      )}

      {items.length > 0 && (
        <div className="mt-3">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Plan</span>
            <span className="font-medium text-slate-700">
              {done}/{items.length} steps
            </span>
          </div>
          <Progress value={pct} className="h-1.5" />
          <div className="mt-2 space-y-1">
            {items.map((item, index) => (
              <button
                key={item.id || index}
                type="button"
                disabled={readOnly || !onToggleStep}
                onClick={() => onToggleStep && onToggleStep(goal, index)}
                className="w-full flex items-start gap-2 text-left text-sm text-slate-700 hover:bg-slate-50 rounded px-1 py-0.5 disabled:hover:bg-transparent"
              >
                {item.done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-300 mt-0.5 flex-shrink-0" />
                )}
                <span className={item.done ? "line-through text-slate-400" : ""}>{item.text}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}