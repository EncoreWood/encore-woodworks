import { useState } from "react";
import { CheckSquare, Loader2, Pencil, Plus, Square, Trash2, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import OnsiteTaskDetailsDialog from "./OnsiteTaskDetailsDialog";
import { when } from "./photoNotesFormat";

/**
 * The tasks on one onsite photo, with their checkboxes, their optional assignee
 * and notes, and the add-task form. Checking a task off goes through the same
 * server call as before; the assignee and notes are saved on the task itself.
 */
export default function OnsitePhotoTasksSection({
  tasks = [],
  openCount = 0,
  busy = "",
  staff = [],
  canRemove,
  onAdd,
  onToggle,
  onRemove,
  onUpdate,
}) {
  const [text, setText] = useState("");
  const [detailsTask, setDetailsTask] = useState(null);
  const [savingDetails, setSavingDetails] = useState(false);

  const submit = async () => {
    const value = text.trim();
    if (!value || busy) return;
    if (await onAdd(value)) setText("");
  };

  const saveDetails = async (task, patch) => {
    if (!onUpdate) return;
    setSavingDetails(true);
    try {
      if (await onUpdate(task, patch)) setDetailsTask(null);
    } finally {
      setSavingDetails(false);
    }
  };

  return (
    <section>
      <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
        Tasks {tasks.length > 0 && <span className="text-slate-400">({openCount} open / {tasks.length})</span>}
      </h3>
      {tasks.length === 0 ? (
        <p className="text-xs text-slate-400 mt-1">No tasks on this photo yet.</p>
      ) : (
        <ul className="mt-1 space-y-1.5">
          {tasks.map((task) => (
            <li key={task.id} className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2">
              <button
                type="button"
                onClick={() => onToggle(task)}
                disabled={!!busy}
                className={cn("flex-shrink-0 mt-0.5 disabled:opacity-40", task.done ? "text-emerald-600" : "text-slate-400 hover:text-amber-600")}
                title={task.done ? "Mark as not done" : "Mark as done"}
                aria-label={task.done ? "Mark as not done" : "Mark as done"}
              >
                {task.done ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
              </button>
              <div className="min-w-0 flex-1">
                <p className={cn("text-xs break-words", task.done ? "line-through text-slate-400" : "text-slate-800")}>
                  {task.text}
                </p>
                {task.assignee_name && (
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    <UserRound className="w-3 h-3" /> {task.assignee_name}
                  </span>
                )}
                {task.notes && (
                  <p className="mt-1 text-[11px] text-slate-600 whitespace-pre-wrap break-words">{task.notes}</p>
                )}
                <p className="text-[10px] text-slate-400 truncate">
                  {task.author_name || "Staff"}
                  {task.created_date ? ` · ${when(task.created_date)}` : ""}
                  {task.done && task.completed_by_name ? ` · done by ${task.completed_by_name}` : ""}
                </p>
              </div>
              <div className="flex flex-shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDetailsTask(task)}
                  disabled={!!busy}
                  className="text-slate-300 hover:text-slate-700 disabled:opacity-40"
                  title="Assign or add notes"
                  aria-label="Assign or add notes"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                {canRemove?.(task) && (
                  <button
                    type="button"
                    onClick={() => onRemove(task)}
                    disabled={!!busy}
                    className="text-slate-300 hover:text-red-500 disabled:opacity-40"
                    title="Remove task"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex items-center gap-1.5">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } }}
          placeholder="Add a task for this photo…"
          aria-label="Add a task for this photo"
          className="flex-1 min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-300"
        />
        <button
          type="button"
          onClick={submit}
          disabled={!text.trim() || busy === "task"}
          className="flex-shrink-0 w-9 h-9 flex items-center justify-center rounded-lg bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-40"
          title="Add task"
        >
          {busy === "task" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
        </button>
      </div>

      <OnsiteTaskDetailsDialog
        task={detailsTask}
        open={!!detailsTask}
        onClose={() => setDetailsTask(null)}
        staff={staff}
        onSave={saveDetails}
        saving={savingDetails}
      />
    </section>
  );
}