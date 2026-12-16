import { CalendarPlus, Circle } from "lucide-react";
import { format, isPast, parseISO } from "date-fns";
import { cn } from "@/lib/utils";

const PRIORITY_STYLES = {
  low: "bg-slate-100 text-slate-600",
  medium: "bg-amber-100 text-amber-700",
  high: "bg-red-100 text-red-700",
};

/**
 * One open task. The circle checks it off, which moves it into the completed folder.
 */
export default function TaskItemRow({ task, onToggle, onAddToCalendar, showAssignee }) {
  const isOverdue = task.due_date && isPast(parseISO(task.due_date));

  return (
    <div
      className={cn(
        "flex items-start gap-3 p-4 rounded-xl border transition-all bg-white shadow-sm",
        isOverdue ? "border-red-200 bg-red-50/30" : "border-slate-200"
      )}
    >
      <button
        onClick={() => onToggle(task)}
        className="mt-0.5 flex-shrink-0 text-slate-400 hover:text-green-600 transition-colors"
        title="Mark as done"
      >
        <Circle className="w-5 h-5" />
      </button>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm text-slate-900">{task.title}</p>
        {task.description && (
          <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{task.description}</p>
        )}
        <div className="flex flex-wrap gap-1.5 mt-2">
          {showAssignee && (
            <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
              {task.assigned_to || "Unassigned"}
            </span>
          )}
          {task.due_date && (
            <span
              className={cn(
                "text-xs px-2 py-0.5 rounded-full",
                isOverdue ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"
              )}
            >
              {isOverdue && "⚠ "}Due {format(parseISO(task.due_date), "MMM d")}
            </span>
          )}
          {task.project_name && (
            <span className="text-xs bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full truncate max-w-[120px]">
              {task.project_name}
            </span>
          )}
          {task.priority && (
            <span className={cn("text-xs px-2 py-0.5 rounded-full", PRIORITY_STYLES[task.priority])}>
              {task.priority}
            </span>
          )}
          {onAddToCalendar && (
            <button
              type="button"
              onClick={() => onAddToCalendar(task)}
              className="text-xs inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800"
              title="Add to my calendar"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              Calendar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}