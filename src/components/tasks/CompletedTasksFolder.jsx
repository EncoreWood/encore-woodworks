import { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, Folder } from "lucide-react";
import { format, isToday, isYesterday, parseISO } from "date-fns";
import { cn } from "@/lib/utils";

const dayKey = (task) => (task.completed_at || task.updated_date || "").slice(0, 10);

function dayLabel(key) {
  if (!key) return "Undated";
  const date = parseISO(key);
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  return format(date, "EEEE, MMM d, yyyy");
}

/**
 * Completed tasks kept in a folder, newest day first, each day its own group.
 */
export default function CompletedTasksFolder({ tasks, onToggle, showAssignee }) {
  const [open, setOpen] = useState(false);
  const [openDays, setOpenDays] = useState({});

  const groups = useMemo(() => {
    const map = new Map();
    tasks.forEach((task) => {
      const key = dayKey(task);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(task);
    });
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [tasks]);

  if (tasks.length === 0) return null;

  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm transition-colors hover:bg-slate-50"
      >
        {open ? (
          <ChevronDown className="w-4 h-4 text-slate-400" />
        ) : (
          <ChevronRight className="w-4 h-4 text-slate-400" />
        )}
        <Folder className="w-4 h-4 text-slate-500" />
        <span className="text-sm font-semibold text-slate-700">Completed tasks</span>
        <span className="ml-auto text-xs font-medium text-slate-400">
          {tasks.length} · {groups.length} day{groups.length !== 1 ? "s" : ""}
        </span>
      </button>

      {open && (
        <div className="mt-2 space-y-3">
          {groups.map(([key, dayTasks]) => {
            const isOpen = openDays[key] ?? groups.length === 1;
            return (
              <div key={key || "undated"} className="rounded-xl border border-slate-200 bg-white shadow-sm">
                <button
                  type="button"
                  onClick={() => setOpenDays((prev) => ({ ...prev, [key]: !isOpen }))}
                  className="flex w-full items-center gap-2 px-4 py-2.5 text-left"
                >
                  {isOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {dayLabel(key)}
                  </span>
                  <span className="ml-auto text-[11px] text-slate-400">{dayTasks.length}</span>
                </button>

                {isOpen && (
                  <div className="space-y-1 px-3 pb-3">
                    {dayTasks.map((task) => (
                      <div
                        key={task.id}
                        className="flex items-start gap-2.5 rounded-lg px-1.5 py-1.5 hover:bg-slate-50"
                      >
                        <button
                          onClick={() => onToggle(task)}
                          className="mt-0.5 flex-shrink-0 text-green-500 hover:text-green-600"
                          title="Mark as not done"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-slate-500 line-through break-words">{task.title}</p>
                          {(showAssignee || task.project_name) && (
                            <div className="mt-0.5 flex flex-wrap gap-1.5">
                              {showAssignee && (
                                <span className="text-[11px] text-indigo-600">
                                  {task.assigned_to || "Unassigned"}
                                </span>
                              )}
                              {task.project_name && (
                                <span className="text-[11px] text-slate-400 truncate max-w-[160px]">
                                  {task.project_name}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                        {task.completed_by && (
                          <span className={cn("hidden sm:block text-[11px] text-slate-400")}>
                            {task.completed_by}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}