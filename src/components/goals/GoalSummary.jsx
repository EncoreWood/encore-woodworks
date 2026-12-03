import { format } from "date-fns";
import { CheckCircle2, Circle } from "lucide-react";

/** Compact read-only list of one employee's goals and whether they're completed. */
export default function GoalSummary({ goals = [] }) {
  if (goals.length === 0) {
    return <p className="text-sm text-slate-400">No goals set yet.</p>;
  }

  return (
    <div className="space-y-2">
      {goals.map((goal) => {
        const items = goal.checklist || [];
        const done = items.filter((i) => i.done).length;
        const completed = goal.status === "completed";

        return (
          <div key={goal.id} className="flex items-start gap-2">
            {completed ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
            ) : (
              <Circle className="w-4 h-4 text-slate-300 mt-0.5 flex-shrink-0" />
            )}
            <div className="min-w-0">
              <p className={`text-sm ${completed ? "text-slate-500 line-through" : "text-slate-800"}`}>
                {goal.title}
              </p>
              <p className="text-xs text-slate-500">
                {completed ? "Completed" : items.length ? `${done}/${items.length} steps` : "In progress"}
                {goal.target_date
                  ? ` · target ${format(new Date(goal.target_date + "T12:00:00"), "MMM d")}`
                  : ""}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}