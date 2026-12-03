import { CheckCircle2, Circle, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { findChecklistItem, isReminderDue, isTaskComplete } from "@/lib/projectChecklists";
import TaskField from "./TaskField";

/** Task list for one stage, answerable in place (checkbox, dropdown, date, note, file, sub-tasks). */
export default function StageTasks({ stage, items, onSave, project, dense = false }) {
  const tasks = stage?.tasks || [];

  if (tasks.length === 0) {
    return <p className="text-xs text-slate-400 italic">No tasks in this stage yet.</p>;
  }

  const save = (task, item, patch) => onSave({ stage, task, item, patch });

  const toggleParent = (task, item, subtasks) => {
    if (subtasks.length > 0) {
      const done = item?.subtasks_done || [];
      const all = subtasks.every((s) => done.includes(s.id));
      save(task, item, { subtasks_done: all ? [] : subtasks.map((s) => s.id) });
    } else {
      save(task, item, { done: !item?.done });
    }
  };

  return (
    <div className={dense ? "space-y-2" : "space-y-2.5"}>
      {tasks.map((task) => {
        const item = findChecklistItem(items, stage.id, task.id);
        const complete = isTaskComplete(task, item);
        const subtasks = task.subtasks || [];
        const hasInput = task.type && task.type !== "check";
        const reminderDue = isReminderDue(task, project, item);
        const canToggle = subtasks.length > 0 || !hasInput;

        return (
          <div key={task.id} className="space-y-1">
            <div className="flex items-start gap-2">
              {canToggle ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    toggleParent(task, item, subtasks);
                  }}
                  className="flex-shrink-0 mt-0.5"
                >
                  {complete ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-300 hover:text-amber-500 transition-colors" />
                  )}
                </button>
              ) : (
                <span className="flex-shrink-0 mt-0.5">
                  {complete ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-200" />
                  )}
                </span>
              )}

              <div className="flex-1 min-w-0">
                <span
                  className={cn(
                    "text-sm leading-snug",
                    complete ? "line-through text-slate-400" : "text-slate-700"
                  )}
                >
                  {task.text}
                </span>
                {task.reminder_days ? (
                  <span
                    className={cn(
                      "ml-2 inline-flex items-center gap-1 align-middle rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                      reminderDue ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-500"
                    )}
                  >
                    <Clock className="w-2.5 h-2.5" />
                    {reminderDue ? "Remind now" : `${task.reminder_days}d before due`}
                  </span>
                ) : null}
              </div>

              {complete && item?.done_by && (
                <span className="text-[10px] text-slate-400 flex-shrink-0 mt-0.5 hidden sm:inline">
                  {item.done_by.split(" ")[0]}
                </span>
              )}
            </div>

            {hasInput && (
              <div
                className="pl-6"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
              >
                <TaskField
                  task={task}
                  item={item}
                  onSave={(patch) => save(task, item, patch)}
                />
              </div>
            )}

            {subtasks.length > 0 && (
              <div className="pl-6 space-y-1 pt-0.5">
                {subtasks.map((sub) => {
                  const checked = (item?.subtasks_done || []).includes(sub.id);
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const done = item?.subtasks_done || [];
                        save(task, item, {
                          subtasks_done: checked
                            ? done.filter((id) => id !== sub.id)
                            : [...done, sub.id],
                        });
                      }}
                      className="flex w-full items-start gap-2 text-left"
                    >
                      {checked ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-3.5 h-3.5 text-slate-300 flex-shrink-0 mt-0.5" />
                      )}
                      <span
                        className={cn(
                          "text-xs leading-snug",
                          checked ? "line-through text-slate-400" : "text-slate-600"
                        )}
                      >
                        {sub.text}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}