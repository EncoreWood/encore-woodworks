import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, CheckCircle2, Circle, ListTodo, Loader2, Pencil, Plus } from "lucide-react";
import { addDays, format, isPast, parseISO } from "date-fns";
import { cn } from "@/lib/utils";
import { findMyEmployee } from "@/lib/findMyEmployee";
import { Button } from "@/components/ui/button";
import TaskCreateDialog from "@/components/productivity/TaskCreateDialog";
import { RANGE_OPTIONS, completedInRange } from "@/lib/productivity";

const PRIORITY_STYLES = {
  low: "bg-slate-100 text-slate-600",
  medium: "bg-amber-100 text-amber-700",
  high: "bg-red-100 text-red-700",
};

export default function MyAssignments() {
  const [currentUser, setCurrentUser] = useState(null);
  const [showTaskDialog, setShowTaskDialog] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    base44.auth.me().then(setCurrentUser).catch(() => {});
  }, []);

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ["assignmentTasks"],
    queryFn: () => base44.entities.Task.list("-created_date", 200),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ["employees"],
    queryFn: () => base44.entities.Employee.list(),
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: () => base44.entities.Project.filter({ archived: false }, "-updated_date", 200),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Task.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["assignmentTasks"] }),
  });

  const myEmployee = findMyEmployee(employees, currentUser?.email);
  // Projects where this user is assigned to drawings (active, not completed)
  const myDrawingsProjects = projects.filter(
    p => myEmployee && p.drawings === myEmployee.id && p.status !== "completed"
  );

  const myTasks = tasks.filter(
    t => t.assigned_to_email === currentUser?.email || t.assigned_to === currentUser?.full_name
  );
  const pendingTasks = myTasks.filter(t => t.status !== "completed");
  const completedTasks = myTasks.filter(t => t.status === "completed");
  const pendingCount = pendingTasks.length + myDrawingsProjects.length;

  const handleToggle = (task) => {
    const completing = task.status !== "completed";
    updateMutation.mutate({
      id: task.id,
      data: {
        status: completing ? "completed" : "todo",
        completed_at: completing ? new Date().toISOString() : "",
        completed_by: completing ? currentUser?.full_name || currentUser?.email || "" : "",
      },
    });
  };

  // Drops the task on the employee's own Google Calendar as an all-day event.
  const addToCalendar = (task) => {
    const day = task.due_date || format(new Date(), "yyyy-MM-dd");
    const params = new URLSearchParams({
      action: "TEMPLATE",
      text: task.title,
      dates: `${day.replace(/-/g, "")}/${format(addDays(parseISO(day), 1), "yyyyMMdd")}`,
      details: task.description || "",
    });
    window.open(
      `https://calendar.google.com/calendar/render?${params.toString()}`,
      "_blank",
      "noopener"
    );
  };

  if (!currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-indigo-50 p-4">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <div className="relative">
            <ListTodo className="w-7 h-7 text-indigo-600" />
            {pendingCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-[20px] px-1 flex items-center justify-center rounded-full bg-red-500 text-white text-xs font-bold border-2 border-white">
                {pendingCount}
              </span>
            )}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">My Assignments</h1>
            <p className="text-sm text-slate-500">{pendingCount} pending task{pendingCount !== 1 ? 's' : ''}</p>
          </div>
          <Button
            onClick={() => setShowTaskDialog(true)}
            className="ml-auto bg-indigo-600 hover:bg-indigo-700 gap-1.5"
          >
            <Plus className="w-4 h-4" />
            New Task
          </Button>
        </div>

        {/* Day / week / month productivity */}
        <div className="grid grid-cols-3 gap-2 mb-5">
          {RANGE_OPTIONS.filter((option) => option.key !== "all").map((option) => (
            <div
              key={option.key}
              className="rounded-xl bg-white border border-slate-200 px-3 py-2 shadow-sm"
            >
              <p className="text-xl font-bold text-slate-900 leading-none">
                {myTasks.filter((t) => completedInRange(t, option.key)).length}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">{option.label} done</p>
            </div>
          ))}
        </div>

        {isLoading ? (
          <div className="text-center py-12 text-slate-400">
            <Loader2 className="w-6 h-6 mx-auto animate-spin" />
          </div>
        ) : (pendingCount === 0 && myTasks.length === 0) ? (
          <div className="text-center py-16 text-slate-400">
            <CheckCircle2 className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="font-medium">No assignments yet</p>
          </div>
        ) : (
          <div className="space-y-2">
            {myDrawingsProjects.map(project => (
              <Link
                key={`dw-${project.id}`}
                to={createPageUrl(`ProjectDetails?id=${project.id}`)}
                className="flex items-start gap-3 p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 transition-all shadow-sm hover:shadow-md hover:border-indigo-300"
              >
                <div className="mt-0.5 flex-shrink-0 text-indigo-500">
                  <Pencil className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm text-slate-900">{project.project_name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">Assigned to drawings</p>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">Drawings</span>
                    {project.client_name && (
                      <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full truncate max-w-[120px]">
                        {project.client_name}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            ))}
            {pendingTasks.map(task => {
              const isOverdue = task.due_date && isPast(parseISO(task.due_date));
              return (
                <div
                  key={task.id}
                  className={cn(
                    "flex items-start gap-3 p-4 rounded-xl border transition-all bg-white shadow-sm",
                    isOverdue ? "border-red-200 bg-red-50/30" : "border-slate-200"
                  )}
                >
                  <button
                    onClick={() => handleToggle(task)}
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
                      {task.due_date && (
                        <span className={cn(
                          "text-xs px-2 py-0.5 rounded-full",
                          isOverdue ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"
                        )}>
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
                      <button
                        type="button"
                        onClick={() => addToCalendar(task)}
                        className="text-xs inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800"
                        title="Add to my calendar"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        Calendar
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {completedTasks.length > 0 && (
              <>
                <div className="pt-4 pb-1">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Completed</p>
                </div>
                {completedTasks.map(task => (
                  <div
                    key={task.id}
                    className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 bg-white opacity-60 shadow-sm"
                  >
                    <button
                      onClick={() => handleToggle(task)}
                      className="mt-0.5 flex-shrink-0 text-green-500 hover:text-green-600"
                      title="Mark as not done"
                    >
                      <CheckCircle2 className="w-5 h-5" />
                    </button>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-slate-500 line-through">{task.title}</p>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </div>

      <TaskCreateDialog
        open={showTaskDialog}
        onOpenChange={setShowTaskDialog}
        fixedEmployee={myEmployee}
        currentUser={currentUser}
        onCreated={() => queryClient.invalidateQueries({ queryKey: ["assignmentTasks"] })}
      />
    </div>
  );
}