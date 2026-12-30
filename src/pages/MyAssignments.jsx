import { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ListTodo, Loader2, Pencil, Plus } from "lucide-react";
import { addDays, format, parseISO } from "date-fns";
import { findMyEmployee } from "@/lib/findMyEmployee";
import { Button } from "@/components/ui/button";
import TaskCreateDialog from "@/components/productivity/TaskCreateDialog";
import AssignedElsewhereList from "@/components/tasks/AssignedElsewhereList";
import useAssignedElsewhere, { completeAssignedElsewhere } from "@/hooks/useAssignedElsewhere";
import TaskItemRow from "@/components/tasks/TaskItemRow";
import TaskGroupList from "@/components/tasks/TaskGroupList";
import useTaskThumbnails from "@/components/tasks/useTaskThumbnails";
import { syncImageTaskCompletion } from "@/lib/imageTaskSync";
import { resolveTaskPicture } from "@/components/tasks/useTaskPicture";
import CompletedTasksFolder from "@/components/tasks/CompletedTasksFolder";
import CleaningTaskCard from "@/components/tasks/CleaningTaskCard";
import { getTodayCleaning, cleaningWeekPayload } from "@/lib/cleaningToday";
import { toast } from "sonner";
import { RANGE_OPTIONS, completedInRange } from "@/lib/productivity";

export default function MyAssignments() {
  const [currentUser, setCurrentUser] = useState(null);
  const [showTaskDialog, setShowTaskDialog] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  // "Assigned to me" and a source filter, so someone can pull up just their
  // picture tasks.
  const [onlyMine, setOnlyMine] = useState(false);
  const [sourceFilter, setSourceFilter] = useState("all");
  // Admins can roll the open list up by job, assignee or due date.
  const [groupBy, setGroupBy] = useState("none");
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // A push notification opens straight onto its own task.
  const [searchParams] = useSearchParams();
  const taskParam = searchParams.get("task");
  useEffect(() => {
    if (!taskParam) return;
    base44.entities.Task.get(taskParam)
      .then((task) => { if (task) setEditingTask(task); })
      .catch(() => {});
  }, [taskParam]);

  // A task written on a picture opens on that picture, not on a generic page.
  const openPictureTask = async (task) => {
    const result = await resolveTaskPicture(task.id);
    if (result?.state === "linked" || (task.project_id && task.room_name && ["unlinked", "unavailable"].includes(result?.state))) {
      navigate(`/ImageTask?id=${encodeURIComponent(task.id)}`);
    }
    return result;
  };

  useEffect(() => {
    base44.auth.me().then(setCurrentUser).catch(() => {});
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    return base44.entities.Task.subscribe(() => {
      queryClient.invalidateQueries({ queryKey: ["assignmentTasks"] });
    });
  }, [currentUser?.id, queryClient]);

  const isAdmin = currentUser?.role === "admin";

  // Employees only ever load their own tasks. Admins load everyone's, which is
  // also the history they review.
  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ["assignmentTasks", currentUser?.email, isAdmin],
    enabled: !!currentUser,
    queryFn: () => {
      if (isAdmin) return base44.entities.Task.list("-created_date", 500);
      // Older tasks were assigned by name only, so match either.
      const mine = currentUser.full_name
        ? {
            $or: [
              { assigned_to_email: currentUser.email },
              { assigned_to: currentUser.full_name },
            ],
          }
        : { assigned_to_email: currentUser.email };
      return base44.entities.Task.filter(mine, "-created_date", 500);
    },
  });

  const { data: employees = [] } = useQuery({
    queryKey: ["employees"],
    queryFn: () => base44.entities.Employee.list(),
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: () => base44.entities.Project.filter({ archived: false }, "-updated_date", 200),
  });

  // Today's cleaning duty comes from the same rotation the Calendar shows.
  const { data: cleaningSchedules = [] } = useQuery({
    queryKey: ["cleaningSchedules"],
    queryFn: () => base44.entities.CleaningSchedule.list(),
  });

  const todayCleaning = useMemo(() => {
    if (!currentUser) return null;
    const cleaning = getTodayCleaning(cleaningSchedules, employees);
    if (!cleaning) return null;
    if (isAdmin) return cleaning;
    const name = (currentUser.full_name || "").trim().toLowerCase();
    const mine = cleaning.people.some((p) => p.trim().toLowerCase() === name);
    return mine ? cleaning : null;
  }, [cleaningSchedules, employees, currentUser, isAdmin]);

  // Tasks assigned on other screens — a project checklist, a morning meeting, an
  // onsite photo — so the person's own list is the one place their work shows up.
  const { data: elsewhere = [] } = useAssignedElsewhere(currentUser, isAdmin);
  const [busyElsewhere, setBusyElsewhere] = useState("");

  const completeElsewhere = async (item) => {
    setBusyElsewhere(item.key);
    try {
      await completeAssignedElsewhere(item, currentUser);
      queryClient.invalidateQueries({ queryKey: ["assignedElsewhere"] });
    } catch (err) {
      toast.error(err?.message || "Could not complete that task");
    } finally {
      setBusyElsewhere("");
    }
  };

  const [savingCleaning, setSavingCleaning] = useState(false);

  const toggleCleaning = async (completed) => {
    if (!todayCleaning) return;
    setSavingCleaning(true);
    try {
      const data = cleaningWeekPayload(todayCleaning, completed);
      if (todayCleaning.isSaved) {
        await base44.entities.CleaningSchedule.update(todayCleaning.week.id, data);
      } else {
        await base44.entities.CleaningSchedule.create(data);
      }
      queryClient.invalidateQueries({ queryKey: ["cleaningSchedules"] });
    } finally {
      setSavingCleaning(false);
    }
  };

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Task.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["assignmentTasks"] }),
  });

  const myEmployee = findMyEmployee(employees, currentUser?.email);
  const myDrawingsProjects = projects.filter(
    (p) => myEmployee && p.drawings === myEmployee.id && p.status !== "completed"
  );

  const pendingTasks = tasks.filter((t) => t.status !== "completed");
  const completedTasks = tasks.filter((t) => t.status === "completed");

  // Filters only change what is listed — the counts above stay the whole picture.
  const matchesFilters = (task) => {
    if (onlyMine && isAdmin) {
      const myEmail = (currentUser?.email || "").toLowerCase();
      const myName = (currentUser?.full_name || "").trim();
      const byEmail = myEmail && (task.assigned_to_email || "").toLowerCase() === myEmail;
      const byName = myName && (task.assigned_to || "").trim() === myName;
      if (!byEmail && !byName) return false;
    }
    if (sourceFilter === "image") return task.source_type === "image";
    if (sourceFilter === "manual") return task.source_type !== "image";
    return true;
  };
  const visiblePending = pendingTasks.filter(matchesFilters);
  const thumbnails = useTaskThumbnails(visiblePending);
  const visibleCompleted = completedTasks.filter(matchesFilters);
  const cleaningPending = todayCleaning && !todayCleaning.completed ? 1 : 0;
  const pendingCount =
    pendingTasks.length +
    elsewhere.length +
    (isAdmin ? 0 : myDrawingsProjects.length) +
    cleaningPending;

  const handleToggle = (task) => {
    const completing = task.status !== "completed";
    updateMutation
      .mutateAsync({
        id: task.id,
        data: {
          status: completing ? "completed" : "todo",
          completed_at: completing ? new Date().toISOString() : "",
          completed_by: completing ? currentUser?.full_name || currentUser?.email || "" : "",
        },
      })
      // A picture task is checked off on its picture too, so both sides agree.
      .then(() => syncImageTaskCompletion(task, completing))
      .catch((error) => { console.error("Picture task update failed", error); toast.error(error?.response?.data?.error || "Could not update this task on its picture."); });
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

  const renderTaskRow = (task) => (
    <TaskItemRow
      key={task.id}
      task={task}
      onToggle={handleToggle}
      onAddToCalendar={!isAdmin || task.assigned_to_email === currentUser.email ? addToCalendar : undefined}
      onEdit={setEditingTask}
      showAssignee={isAdmin}
      onOpen={openPictureTask}
      thumbnailUrl={thumbnails[task.id]}
    />
  );

  if (!currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-indigo-50 p-2.5 sm:p-4">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center gap-3 mb-3 sm:mb-6">
          <div className="relative">
            <ListTodo className="w-7 h-7 text-indigo-600" />
            {pendingCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-[20px] px-1 flex items-center justify-center rounded-full bg-red-500 text-white text-xs font-bold border-2 border-white">
                {pendingCount}
              </span>
            )}
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Tasks</h1>
            <p className="text-sm text-slate-500">
              {isAdmin
                ? `${pendingTasks.length + elsewhere.length} open · ${completedTasks.length} completed`
                : `${pendingCount} pending task${pendingCount !== 1 ? "s" : ""}`}
            </p>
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
                {tasks.filter((t) => completedInRange(t, option.key)).length}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">{option.label} done</p>
            </div>
          ))}
        </div>

        {/* Filters: my own work, or only the tasks that came from a picture */}
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setOnlyMine((prev) => !prev)}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                onlyMine
                  ? "bg-indigo-600 border-indigo-600 text-white"
                  : "bg-white border-slate-200 text-slate-600 hover:border-indigo-300"
              }`}
            >
              Assigned to me
            </button>
          )}
          {[
            { key: "all", label: "All tasks" },
            { key: "image", label: "From pictures" },
            { key: "manual", label: "Typed tasks" },
          ].map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setSourceFilter(option.key)}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                sourceFilter === option.key
                  ? "bg-slate-900 border-slate-900 text-white"
                  : "bg-white border-slate-200 text-slate-600 hover:border-slate-400"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {/* Admin only: roll the open list up by job, employee or due date */}
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-1.5 mb-3">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mr-1">
              Group by
            </span>
            {[
              { key: "none", label: "None" },
              { key: "job", label: "Job" },
              { key: "employee", label: "Employee" },
              { key: "date", label: "Scheduled date" },
            ].map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setGroupBy(option.key)}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                  groupBy === option.key
                    ? "bg-indigo-600 border-indigo-600 text-white"
                    : "bg-white border-slate-200 text-slate-600 hover:border-indigo-300"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}

        {isLoading ? (
          <div className="text-center py-12 text-slate-400">
            <Loader2 className="w-6 h-6 mx-auto animate-spin" />
          </div>
        ) : pendingCount === 0 && tasks.length === 0 && elsewhere.length === 0 && !todayCleaning ? (
          <div className="text-center py-16 text-slate-400">
            <CheckCircle2 className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="font-medium">{isAdmin ? "No tasks yet" : "No tasks assigned to you"}</p>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              {todayCleaning && (
                <CleaningTaskCard
                  cleaning={todayCleaning}
                  onToggle={toggleCleaning}
                  saving={savingCleaning}
                  showNames={isAdmin}
                />
              )}
              {!isAdmin &&
                myDrawingsProjects.map((project) => (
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
                        <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
                          Drawings
                        </span>
                        {project.client_name && (
                          <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full truncate max-w-[120px]">
                            {project.client_name}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                ))}

              {isAdmin && groupBy !== "none" ? (
                <TaskGroupList tasks={visiblePending} groupBy={groupBy} renderTask={renderTaskRow} />
              ) : (
                visiblePending.map(renderTaskRow)
              )}
            </div>

            <AssignedElsewhereList
              items={elsewhere}
              onComplete={completeElsewhere}
              busyKey={busyElsewhere}
              showAssignee={isAdmin}
            />

            <CompletedTasksFolder
              tasks={visibleCompleted}
              onToggle={handleToggle}
              showAssignee={isAdmin}
            />
          </>
        )}
      </div>

      <TaskCreateDialog
        open={showTaskDialog}
        onOpenChange={setShowTaskDialog}
        fixedEmployee={myEmployee}
        employees={isAdmin ? employees.filter((e) => !e.archived) : []}
        currentUser={currentUser}
        onCreated={() => queryClient.invalidateQueries({ queryKey: ["assignmentTasks"] })}
      />

      <TaskCreateDialog
        open={!!editingTask}
        onOpenChange={(open) => { if (!open) setEditingTask(null); }}
        task={editingTask}
        fixedEmployee={myEmployee}
        employees={isAdmin ? employees.filter((e) => !e.archived) : []}
        currentUser={currentUser}
        onSaved={() => {
          setEditingTask(null);
          queryClient.invalidateQueries({ queryKey: ["assignmentTasks"] });
        }}
      />
    </div>
  );
}