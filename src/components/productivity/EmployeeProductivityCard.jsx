import { useState } from "react";
import { format } from "date-fns";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  FileText,
  Leaf,
  Plus,
  User,
} from "lucide-react";
import { cn } from "@/lib/utils";
import EmployeeAdminPanel from "./EmployeeAdminPanel";
import ChecklistSummary from "./ChecklistSummary";
import GradeBadge from "./GradeBadge";
import MistakesList from "./MistakesList";
import {
  checklistStats,
  gradeFor,
  completedInRange,
  completedStamp,
  formStats,
  formsInRange,
  isOpen,
  leanFinishedInRange,
  mistakesInRange,
  productivityStats,
} from "@/lib/productivity";

const dueText = (task) =>
  task.due_date ? `Due ${format(new Date(task.due_date + "T00:00:00"), "MMM d")}` : "";

/** One employee's productivity: tallies plus the tasks they checked off. */
export default function EmployeeProductivityCard({
  employee,
  tasks,
  leanProjects,
  forms = [],
  eodReviews = [],
  mistakes = [],
  range,
  rangeName,
  onAssign,
  adminNote,
  onSaveAdmin,
}) {
  const [open, setOpen] = useState(false);
  const stats = productivityStats(tasks, range);
  const formInfo = formStats(forms, range);
  const checklist = checklistStats(eodReviews, range);
  const rangeMistakes = mistakesInRange(mistakes, range);
  const grade = gradeFor({
    tasksDone: stats.done,
    tasksOpen: stats.open,
    tasksOverdue: stats.overdue,
    reviews: checklist.reviews,
    checklistTicks: checklist.lean + checklist.productive + checklist.clean,
    key: range,
  });
  const filledForms = formsInRange(forms, range).sort(
    (a, b) => new Date(b.stamp) - new Date(a.stamp)
  );
  const doneTasks = tasks
    .filter((t) => completedInRange(t, range))
    .sort((a, b) => new Date(completedStamp(b)) - new Date(completedStamp(a)));
  const openTasks = tasks.filter(isOpen);
  const leanDone = leanFinishedInRange(leanProjects, range);
  const finishedLean = leanProjects.filter((p) => p.status === "Complete");

  return (
    <Card className="p-4 bg-white border-0 shadow-sm">
      <div className="flex items-start gap-3">
        {employee.profile_image ? (
          <img
            src={employee.profile_image}
            alt={employee.full_name}
            className="w-10 h-10 rounded-full object-cover flex-shrink-0"
          />
        ) : (
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center flex-shrink-0">
            <User className="w-5 h-5 text-white" />
          </div>
        )}

        <div className="flex-1 min-w-0">
          <p className="font-semibold text-slate-900 truncate">{employee.full_name}</p>
          <p className="text-xs text-slate-500 truncate">
            {employee.position || employee.department || "Team"}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <GradeBadge grade={grade.grade} score={grade.score} />

          {onAssign && (
            <Button
              size="icon"
              variant="ghost"
              className="text-slate-400 hover:text-amber-700"
              title="Assign a task"
              onClick={() => onAssign(employee)}
            >
              <Plus className="w-4 h-4" />
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 mt-3">
        <div className="rounded-lg bg-emerald-50 px-2 py-1.5">
          <p className="text-lg font-bold text-emerald-700 leading-none">{stats.done}</p>
          <p className="text-[10px] text-emerald-700/80 mt-1">done</p>
        </div>
        <div className="rounded-lg bg-slate-50 px-2 py-1.5">
          <p className="text-lg font-bold text-slate-700 leading-none">{stats.open}</p>
          <p className="text-[10px] text-slate-500 mt-1">open</p>
        </div>
        <div
          className={cn(
            "rounded-lg px-2 py-1.5",
            stats.overdue > 0 ? "bg-red-50" : "bg-slate-50"
          )}
        >
          <p
            className={cn(
              "text-lg font-bold leading-none",
              stats.overdue > 0 ? "text-red-600" : "text-slate-700"
            )}
          >
            {stats.overdue}
          </p>
          <p className="text-[10px] text-slate-500 mt-1">overdue</p>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500 mt-2">
        <span className="inline-flex items-center gap-1">
          <Leaf className="w-3 h-3 text-teal-600" />
          {finishedLean.length} lean project{finishedLean.length === 1 ? "" : "s"} finished
        </span>
        <span className="font-medium text-teal-700">{leanDone} in {rangeName.toLowerCase()}</span>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500 mt-1.5">
        <span className="inline-flex items-center gap-1">
          <FileText className="w-3 h-3 text-indigo-600" />
          {formInfo.total} form{formInfo.total === 1 ? "" : "s"} filled
        </span>
        <span className="font-medium text-indigo-700">
          {formInfo.eod} end of day in {rangeName.toLowerCase()}
        </span>
      </div>

      <ChecklistSummary
        stats={checklist}
        mistakeCount={rangeMistakes.length}
        rangeName={rangeName}
      />

      {onSaveAdmin && (
        <EmployeeAdminPanel
          note={adminNote}
          onSave={(patch) => onSaveAdmin(employee, patch)}
        />
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="mt-3 w-full inline-flex items-center justify-center gap-1 text-xs font-medium text-slate-500 hover:text-amber-700 border-t border-slate-100 pt-2"
      >
        {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        {open ? "Hide" : "Show"} tasks ({doneTasks.length} checked off)
      </button>

      {open && (
        <div className="mt-2 space-y-2 max-h-72 overflow-y-auto pr-1">
          {doneTasks.length === 0 &&
            openTasks.length === 0 &&
            filledForms.length === 0 &&
            finishedLean.length === 0 &&
            rangeMistakes.length === 0 && (
              <p className="text-xs text-slate-400 italic">Nothing logged yet.</p>
            )}

          {doneTasks.map((task) => (
            <div key={task.id} className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-xs text-slate-600 line-through truncate">{task.title}</p>
                <p className="text-[10px] text-slate-400">
                  {task.completed_at
                    ? format(new Date(task.completed_at), "MMM d, h:mm a")
                    : "Checked off"}
                  {task.assigned_by_name ? ` · assigned by ${task.assigned_by_name}` : " · own task"}
                </p>
              </div>
            </div>
          ))}

          {openTasks.length > 0 && (
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 pt-1">
              Still open
            </p>
          )}
          {openTasks.map((task) => (
            <div key={task.id} className="flex items-start gap-2">
              <Circle className="w-3.5 h-3.5 text-slate-300 mt-0.5 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-xs text-slate-700 truncate">{task.title}</p>
                <p className="text-[10px] text-slate-400 flex items-center gap-1">
                  {task.due_date && task.due_date < format(new Date(), "yyyy-MM-dd") && (
                    <AlertTriangle className="w-2.5 h-2.5 text-red-500" />
                  )}
                  {dueText(task) || "No due date"}
                  {task.assigned_by_name ? ` · ${task.assigned_by_name}` : " · own task"}
                </p>
              </div>
            </div>
          ))}

          {finishedLean.length > 0 && (
            <>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 pt-1">
                Lean projects
              </p>
              {finishedLean.map((project) => (
                <div key={project.id} className="flex items-start gap-2">
                  <Leaf className="w-3.5 h-3.5 text-teal-600 mt-0.5 flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs text-slate-700 truncate">{project.title}</p>
                    <p className="text-[10px] text-slate-400">
                      {project.date
                        ? `Finished ${format(new Date(project.date + "T00:00:00"), "MMM d, yyyy")}`
                        : "Finished"}
                    </p>
                  </div>
                </div>
              ))}
            </>
          )}

          {filledForms.length > 0 && (
            <>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 pt-1">
                Forms filled
              </p>
              {filledForms.map((form) => (
                <div key={form.id} className="flex items-start gap-2">
                  <FileText className="w-3.5 h-3.5 text-indigo-600 mt-0.5 flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs text-slate-700 truncate">
                      {form.label}
                      {form.project_name ? ` · ${form.project_name}` : ""}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {form.stamp ? format(form.stamp, "MMM d, h:mm a") : ""}
                    </p>
                  </div>
                </div>
              ))}
            </>
          )}

          <MistakesList mistakes={rangeMistakes} />
        </div>
      )}
    </Card>
  );
}