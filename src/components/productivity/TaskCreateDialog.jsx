import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2 } from "lucide-react";

const EMPTY = { title: "", description: "", due_date: "", priority: "medium", employee: "" };

/**
 * Create a task. With `employees` the admin picks who it goes to; with
 * `fixedEmployee` (the employee's own page) it is created for that person.
 * Pass `task` to edit an existing one instead of creating a new one.
 */
export default function TaskCreateDialog({
  open,
  onOpenChange,
  employees = [],
  fixedEmployee = null,
  currentUser,
  onCreated,
  onSaved,
  task = null,
}) {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const editing = !!task;

  useEffect(() => {
    if (!open) return;
    if (!task) {
      setForm({ ...EMPTY, employee: fixedEmployee?.id || "" });
      return;
    }
    // Pre-select whoever the task is already on, so saving does not move it.
    const owner = employees.find(
      (emp) =>
        (task.assigned_to_email &&
          (emp.email || emp.user_email || "").toLowerCase() ===
            task.assigned_to_email.toLowerCase()) ||
        (task.assigned_to && emp.full_name === task.assigned_to)
    );
    setForm({
      title: task.title || "",
      description: task.description || task.notes || "",
      due_date: task.due_date || "",
      priority: task.priority || "medium",
      employee: owner?.id || "",
    });
  }, [open, task?.id, fixedEmployee?.id]);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const target = fixedEmployee || employees.find((emp) => emp.id === form.employee);
    setSaving(true);
    try {
      const fields = {
        title: form.title.trim(),
        description: form.description.trim(),
        due_date: form.due_date || null,
        priority: form.priority,
      };
      // Only hand the task to someone when there is someone to hand it to. With
      // nobody picked it stays unassigned, so it still shows in the shared list.
      if (target) {
        fields.assigned_to = target.full_name || "";
        fields.assigned_to_email = target.email || target.user_email || "";
        // Whoever assigned it is never pushed a notification about their own action.
        fields.assigned_by_email = currentUser?.email || "";
      }
      if (editing) {
        await base44.entities.Task.update(task.id, fields);
        onSaved?.(task.id);
      } else {
        await base44.entities.Task.create({
          ...fields,
          status: "todo",
          assigned_by_name: currentUser?.full_name || currentUser?.email || "",
          created_by_email: currentUser?.email || "",
          created_by_name: currentUser?.full_name || "",
        });
      }
      onCreated?.();
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit Task" : "New Task"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label htmlFor="task-title">Task *</Label>
            <Input
              id="task-title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="What needs doing?"
              autoFocus
              required
            />
          </div>

          {!fixedEmployee && employees.length > 0 && (
            <div>
              <Label>Assign to</Label>
              <Select
                value={form.employee}
                onValueChange={(v) => setForm({ ...form, employee: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Unassigned — anyone can take it" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((emp) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {emp.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="task-due">Due date</Label>
              <Input
                id="task-due"
                type="date"
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
              />
            </div>
            <div>
              <Label>Priority</Label>
              <Select
                value={form.priority}
                onValueChange={(v) => setForm({ ...form, priority: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="task-notes">Notes</Label>
            <Textarea
              id="task-notes"
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Anything else to know?"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving || !form.title.trim()}
              className="bg-amber-600 hover:bg-amber-700"
            >
              {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              {editing ? "Save Changes" : "Create Task"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}