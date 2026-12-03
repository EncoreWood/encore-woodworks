import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, TrendingUp } from "lucide-react";
import { Navigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import ProductivitySummary from "@/components/productivity/ProductivitySummary";
import EmployeeProductivityCard from "@/components/productivity/EmployeeProductivityCard";
import TaskCreateDialog from "@/components/productivity/TaskCreateDialog";
import {
  RANGE_OPTIONS,
  eodReviewsForEmployee,
  formStats,
  formsForEmployee,
  leanFinishedInRange,
  leanProjectsFor,
  mistakesForEmployee,
  productivityStats,
  rangeLabel,
  tasksForEmployee,
} from "@/lib/productivity";
import { cn } from "@/lib/utils";

export default function Productivity() {
  const [currentUser, setCurrentUser] = useState(null);
  const [range, setRange] = useState("week");
  const [showTaskDialog, setShowTaskDialog] = useState(false);
  const [assignTo, setAssignTo] = useState(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    base44.auth.me().then(setCurrentUser).catch(() => {});
  }, []);

  const { data: employees = [], isLoading } = useQuery({
    queryKey: ["employees"],
    queryFn: () => base44.entities.Employee.list("-created_date"),
  });

  const { data: tasks = [] } = useQuery({
    queryKey: ["productivityTasks"],
    queryFn: () => base44.entities.Task.list("-created_date", 500),
  });

  const { data: leanRecords = [] } = useQuery({
    queryKey: ["leanProjects"],
    queryFn: () => base44.entities.ShopAreaRecord.filter({ section: "lean" }),
  });

  const { data: eodReviews = [] } = useQuery({
    queryKey: ["productivityForms", "eod"],
    queryFn: () => base44.entities.EndOfDayReview.list("-created_date", 500),
  });

  const { data: mistakeReports = [] } = useQuery({
    queryKey: ["productivityForms", "mistakes"],
    queryFn: () => base44.entities.MistakeReport.list("-created_date", 500),
  });

  const { data: compliments = [] } = useQuery({
    queryKey: ["productivityForms", "wellDones"],
    queryFn: () => base44.entities.Compliment.list("-created_date", 500),
  });

  const { data: struggles = [] } = useQuery({
    queryKey: ["productivityForms", "struggles"],
    queryFn: () => base44.entities.Struggle.list("-created_date", 500),
  });

  const { data: adminNotes = [] } = useQuery({
    queryKey: ["employeeProductivityNotes"],
    queryFn: () => base44.entities.EmployeeProductivityNote.list("-updated_date", 300),
  });

  // One admin record per employee: update it when it exists, create it otherwise.
  const saveAdminNote = async (employee, patch) => {
    const existing = adminNotes.find((n) => n.employee_id === employee.id);
    const payload = {
      employee_id: employee.id,
      employee_name: employee.full_name,
      updated_by: currentUser?.full_name || currentUser?.email || "",
      updated_at: new Date().toISOString(),
      ...patch,
    };
    if (existing) {
      await base44.entities.EmployeeProductivityNote.update(existing.id, payload);
    } else {
      await base44.entities.EmployeeProductivityNote.create(payload);
    }
    await queryClient.invalidateQueries({ queryKey: ["employeeProductivityNotes"] });
  };

  const formRecords = {
    eod: eodReviews,
    mistake: mistakeReports,
    wellDone: compliments,
    struggle: struggles,
  };

  const activeEmployees = employees.filter((e) => !e.archived);

  const totals = activeEmployees.reduce(
    (acc, employee) => {
      const empTasks = tasksForEmployee(tasks, employee);
      const empLean = leanProjectsFor(leanRecords, employee);
      const stats = productivityStats(empTasks, range);
      acc.done += stats.done;
      acc.open += stats.open;
      acc.overdue += stats.overdue;
      acc.lean += leanFinishedInRange(empLean, range);
      acc.forms += formStats(formsForEmployee(formRecords, employee), range).total;
      return acc;
    },
    { done: 0, open: 0, overdue: 0, lean: 0, forms: 0 }
  );

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["productivityTasks"] });

  // Admins only — employees have their own task page.
  if (currentUser && currentUser.role !== "admin") {
    return <Navigate to="/MyAssignments" replace />;
  }

  const openAssign = (employee) => {
    setAssignTo(employee);
    setShowTaskDialog(true);
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50 p-4 md:p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-6 h-6 text-amber-600" />
              Productivity
            </h1>
            <p className="text-sm text-slate-500">
              Tasks checked off, forms filled out and lean projects finished, by employee.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
              {RANGE_OPTIONS.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setRange(option.key)}
                  className={cn(
                    "px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors",
                    range === option.key
                      ? "bg-amber-600 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <Button
              className="bg-amber-600 hover:bg-amber-700 gap-1.5"
              onClick={() => openAssign(null)}
            >
              <Plus className="w-4 h-4" />
              New Task
            </Button>
          </div>
        </div>

        <ProductivitySummary totals={totals} rangeLabel={rangeLabel(range)} />

        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
          </div>
        ) : activeEmployees.length === 0 ? (
          <p className="text-center py-16 text-slate-400">No employees yet.</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {activeEmployees.map((employee) => (
              <EmployeeProductivityCard
                key={employee.id}
                employee={employee}
                tasks={tasksForEmployee(tasks, employee)}
                leanProjects={leanProjectsFor(leanRecords, employee)}
                forms={formsForEmployee(formRecords, employee)}
                eodReviews={eodReviewsForEmployee(eodReviews, employee)}
                mistakes={mistakesForEmployee(mistakeReports, employee)}
                range={range}
                rangeName={rangeLabel(range)}
                onAssign={openAssign}
                adminNote={adminNotes.find((n) => n.employee_id === employee.id)}
                onSaveAdmin={saveAdminNote}
              />
            ))}
          </div>
        )}
      </div>

      <TaskCreateDialog
        open={showTaskDialog}
        onOpenChange={setShowTaskDialog}
        employees={activeEmployees}
        fixedEmployee={assignTo}
        currentUser={currentUser}
        onCreated={refresh}
      />
    </div>
  );
}