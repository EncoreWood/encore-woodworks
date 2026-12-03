import { CheckCircle2, Circle } from "lucide-react";
import { cn } from "@/lib/utils";
import { findChecklistItem } from "@/lib/projectChecklists";

/** Task list for one stage, checkable in place. */
export default function StageTasks({ stage, items, onToggle, dense = false }) {
  const tasks = stage?.tasks || [];

  if (tasks.length === 0) {
    return <p className="text-xs text-slate-400 italic">No tasks in this stage yet.</p>;
  }

  return (
    <div className={dense ? "space-y-1" : "space-y-1.5"}>
      {tasks.map((task) => {
        const item = findChecklistItem(items, stage.id, task.id);
        const done = !!item?.done;
        return (
          <button
            key={task.id}
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggle({ stage, task, item, nextDone: !done });
            }}
            className="flex w-full items-start gap-2 text-left group/task"
          >
            {done ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <Circle className="w-4 h-4 flex-shrink-0 mt-0.5 text-slate-300 group-hover/task:text-amber-500 transition-colors" />
            )}
            <span
              className={cn(
                "text-sm leading-snug flex-1",
                done ? "line-through text-slate-400" : "text-slate-700 group-hover/task:text-slate-900"
              )}
            >
              {task.text}
            </span>
            {done && item?.done_by && (
              <span className="text-[10px] text-slate-400 flex-shrink-0 mt-0.5 hidden sm:inline">
                {item.done_by.split(" ")[0]}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}