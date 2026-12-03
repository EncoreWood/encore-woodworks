import { useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Paperclip,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  dueState,
  findChecklistItem,
  formatShortDate,
  formatTime,
  isTaskComplete,
} from "@/lib/projectChecklists";
import TaskField from "./TaskField";
import TaskFiles from "./TaskFiles";
import TaskAssignee from "./TaskAssignee";
import TaskNoteField from "./TaskNoteField";
import TaskSubtasks from "./TaskSubtasks";

const BADGE = {
  overdue: "bg-red-100 text-red-700",
  today: "bg-amber-100 text-amber-800",
  soon: "bg-amber-100 text-amber-700",
  later: "bg-slate-100 text-slate-500",
};

const dueLabel = (due, item) => {
  const at = item?.due_time ? ` ${formatTime(item.due_time)}` : "";
  if (due.state === "overdue") return `Overdue ${Math.abs(due.days)}d${at}`;
  if (due.state === "today") return `Due today${at}`;
  if (due.state === "soon") return `Due in ${due.days}d${at}`;
  return `Due ${formatShortDate(due.due)}${at}`;
};

/** Task list for one stage, answerable in place (checkbox, dropdown, note, file, sub-tasks). */
export default function StageTasks({ stage, items, onSave, project, dense = false }) {
  const [picking, setPicking] = useState({});
  const [filePanels, setFilePanels] = useState({});
  const tasks = stage?.tasks || [];

  if (tasks.length === 0) {
    return <p className="text-xs text-slate-400 italic">No tasks in this stage yet.</p>;
  }

  const save = (task, item, patch) => onSave({ stage, task, item, patch, project });
  const setPicker = (taskId, open) =>
    setPicking((prev) => ({ ...prev, [taskId]: open }));
  const setFilePanel = (taskId, open) =>
    setFilePanels((prev) => ({ ...prev, [taskId]: open }));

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
        const hasInput = ["dropdown", "text", "note", "file"].includes(task.type);
        const canToggle = subtasks.length > 0 || !hasInput;
        const due = dueState(task, project, item);
        const showPicker = !!picking[task.id];
        const passedOff = item?.done_at
          ? `Passed off ${formatShortDate(item.done_at)}`
          : "Passed off";
        const taskFiles = item?.files || [];
        const fileOpen = !!filePanels[task.id];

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
                {due.state !== "none" && due.state !== "done" && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPicker(task.id, !showPicker);
                    }}
                    className={cn(
                      "ml-2 inline-flex items-center gap-1 align-middle rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                      BADGE[due.state]
                    )}
                  >
                    {due.state === "overdue" ? (
                      <AlertTriangle className="w-2.5 h-2.5" />
                    ) : (
                      <Clock className="w-2.5 h-2.5" />
                    )}
                    {dueLabel(due, item)}
                  </button>
                )}

                {/* Phones: assignment and notes sit under the task text */}
                {!dense && (
                  <div
                    className="lg:hidden mt-1 flex items-center gap-1.5"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                  >
                    <TaskAssignee
                      value={item?.assigned_to}
                      onCommit={(patch) => save(task, item, patch)}
                    />
                    <div className="flex-1 min-w-0">
                      <TaskNoteField
                        value={item?.notes}
                        onCommit={(notes) => save(task, item, { notes })}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Wide screens: use the empty space for the assignee and notes */}
              {!dense && (
                <div
                  className="hidden lg:flex items-center gap-1.5 flex-shrink-0"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                >
                  <TaskAssignee
                    value={item?.assigned_to}
                    onCommit={(patch) => save(task, item, patch)}
                  />
                  <div className="w-44 xl:w-60">
                    <TaskNoteField
                      value={item?.notes}
                      onCommit={(notes) => save(task, item, { notes })}
                    />
                  </div>
                </div>
              )}

              {task.type !== "file" && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setFilePanel(task.id, !fileOpen);
                  }}
                  title={taskFiles.length > 0 ? "Files attached" : "Attach a file"}
                  className="flex-shrink-0 mt-0.5 inline-flex items-center gap-0.5 text-slate-300 hover:text-amber-600 transition-colors"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  {taskFiles.length > 0 && (
                    <span className="text-[10px] font-semibold text-amber-700">
                      {taskFiles.length}
                    </span>
                  )}
                </button>
              )}
            </div>

            {!complete && showPicker && (
              <div
                className="pl-6 flex items-center gap-1.5"
                onClick={(e) => e.stopPropagation()}
              >
                <Input
                  type="date"
                  value={item?.due_date || ""}
                  className="h-7 w-[132px] px-1.5 text-[11px]"
                  onChange={(e) => save(task, item, { due_date: e.target.value })}
                />
                <Input
                  type="time"
                  value={item?.due_time || ""}
                  title="Scheduled time"
                  className="h-7 w-[104px] px-1.5 text-[11px]"
                  onChange={(e) => save(task, item, { due_time: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setPicker(task.id, false)}
                  className="text-[10px] text-slate-400 hover:text-slate-600"
                >
                  Done
                </button>
              </div>
            )}

            {!complete && !showPicker && due.state === "none" && (
              <div className="pl-6" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setPicker(task.id, true)}
                  className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-amber-600"
                >
                  <CalendarDays className="w-3 h-3" />
                  Set due date
                </button>
              </div>
            )}

            {complete && (
              <div className="pl-6 flex items-center gap-1 text-[10px] text-emerald-600">
                <CheckCircle2 className="w-3 h-3" />
                {passedOff}
                {item?.done_by ? ` · ${item.done_by.split(" ")[0]}` : ""}
              </div>
            )}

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

            {task.type !== "file" && (fileOpen || taskFiles.length > 0) && (
              <div
                className="pl-6"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
              >
                <TaskFiles
                  files={taskFiles}
                  onChange={(next) => save(task, item, { files: next })}
                />
              </div>
            )}

            <div
              className="pl-6 pt-0.5"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
            >
              <TaskSubtasks
                task={task}
                item={item}
                onSave={(patch) => save(task, item, patch)}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}