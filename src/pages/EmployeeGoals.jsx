import { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Target, Plus, Loader2 } from "lucide-react";
import { findMyEmployee } from "@/lib/findMyEmployee";
import { toast } from "sonner";
import GoalCard from "@/components/goals/GoalCard";
import GoalFormDialog from "@/components/goals/GoalFormDialog";

export default function EmployeeGoals() {
  const [currentUser, setCurrentUser] = useState(undefined);
  const [selectedId, setSelectedId] = useState(
    new URLSearchParams(window.location.search).get("employee_id") || null
  );
  const [showForm, setShowForm] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    base44.auth.me().then(setCurrentUser).catch(() => setCurrentUser(null));
  }, []);

  const isAdmin = currentUser?.role === "admin";

  const { data: employees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ["employees"],
    queryFn: () => base44.entities.Employee.list("-created_date"),
    enabled: !!currentUser,
  });

  const employee = useMemo(() => {
    if (!currentUser) return null;
    if (isAdmin) {
      return employees.find((e) => e.id === selectedId) || employees.find((e) => !e.archived) || null;
    }
    return findMyEmployee(employees, currentUser.email);
  }, [employees, currentUser, isAdmin, selectedId]);

  const { data: goals = [], isLoading } = useQuery({
    queryKey: ["employeeGoals", employee?.id],
    queryFn: () => base44.entities.EmployeeGoal.filter({ employee_id: employee.id }, "-created_date"),
    enabled: !!employee,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["employeeGoals", employee?.id] });

  const submitGoal = async (data) => {
    if (!employee) return;
    setSaving(true);
    try {
      if (editingGoal) {
        await base44.entities.EmployeeGoal.update(editingGoal.id, data);
      } else {
        await base44.entities.EmployeeGoal.create({
          ...data,
          employee_id: employee.id,
          employee_name: employee.full_name,
          employee_email: employee.user_email || employee.email || "",
          created_by_name: currentUser.full_name || currentUser.email,
        });
      }
      await refresh();
      setShowForm(false);
      setEditingGoal(null);
      toast.success(editingGoal ? "Goal updated" : "Goal added");
    } catch (error) {
      console.error("Failed to save goal:", error);
      toast.error("Failed to save goal");
    } finally {
      setSaving(false);
    }
  };

  const toggleStep = async (goal, index) => {
    const checklist = (goal.checklist || []).map((item, i) =>
      i === index ? { ...item, done: !item.done } : item
    );
    const allDone = checklist.length > 0 && checklist.every((item) => item.done);
    try {
      await base44.entities.EmployeeGoal.update(goal.id, {
        checklist,
        status: allDone ? "completed" : "active",
        completed_at: allDone ? new Date().toISOString() : null,
      });
      await refresh();
    } catch (error) {
      console.error("Failed to update goal:", error);
      toast.error("Failed to update goal");
    }
  };

  const deleteGoal = async (goal) => {
    if (!confirm(`Delete the goal "${goal.title}"?`)) return;
    try {
      await base44.entities.EmployeeGoal.delete(goal.id);
      await refresh();
      toast.success("Goal deleted");
    } catch (error) {
      console.error("Failed to delete goal:", error);
      toast.error("Failed to delete goal");
    }
  };

  if (currentUser === undefined || loadingEmployees) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-amber-600" />
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <Card className="p-8 bg-white border-0 shadow-sm text-center max-w-md">
          <Target className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-slate-900">No goals yet</h2>
          <p className="text-sm text-slate-500 mt-1">
            Your login isn't linked to an employee profile yet. Ask an admin to link your account on your team card.
          </p>
        </Card>
      </div>
    );
  }

  const completed = goals.filter((g) => g.status === "completed").length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-gray-50 to-slate-200">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <Target className="w-7 h-7 text-amber-600" />
              {isAdmin ? `${employee.full_name}'s Goals` : "My Goals"}
            </h1>
            <p className="text-slate-500 mt-1">
              {goals.length === 0
                ? "No goals set yet"
                : `${completed} of ${goals.length} goal${goals.length !== 1 ? "s" : ""} completed`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <Select
                value={employee.id}
                onValueChange={(id) => setSelectedId(id)}
              >
                <SelectTrigger className="w-52 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.full_name}
                      {e.archived ? " (archived)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button
              className="bg-amber-600 hover:bg-amber-700"
              onClick={() => {
                setEditingGoal(null);
                setShowForm(true);
              }}
            >
              <Plus className="w-4 h-4 mr-2" />
              New Goal
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-amber-600" />
          </div>
        ) : goals.length === 0 ? (
          <Card className="p-10 bg-white border-0 shadow-sm text-center">
            <Target className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="font-semibold text-slate-900 mb-1">No goals yet</h3>
            <p className="text-sm text-slate-500">
              Set a goal with a breakdown and the steps it takes to get there.
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {goals.map((goal) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                onToggleStep={toggleStep}
                onEdit={(g) => {
                  setEditingGoal(g);
                  setShowForm(true);
                }}
                onDelete={deleteGoal}
              />
            ))}
          </div>
        )}
      </div>

      <GoalFormDialog
        open={showForm}
        onOpenChange={(o) => {
          setShowForm(o);
          if (!o) setEditingGoal(null);
        }}
        goal={editingGoal}
        onSubmit={submitGoal}
        isLoading={saving}
      />
    </div>
  );
}