import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// Adds one dated task to the signed-in manager's own schedule. It writes the
// app's real Task record, owned by that manager's own Employee card, so the row
// lands in Manager Schedules and on their calendar on its due date.
export default function ManagerTaskDialog({ open, onOpenChange, owner, defaultDate }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setDueDate(format(defaultDate || new Date(), "yyyy-MM-dd"));
  }, [open, defaultDate]);

  const createTask = useMutation({
    mutationFn: (payload) => base44.entities.Task.create(payload),
    onSuccess: () => {
      // Show the new row right away, here and on the Calendar.
      queryClient.invalidateQueries({ queryKey: ["managerSchedules"] });
      queryClient.invalidateQueries({ queryKey: ["assignmentTasks"] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      onOpenChange(false);
    },
  });

  const save = () => {
    const cleanTitle = title.trim();
    if (!cleanTitle || !dueDate || !owner) return;
    createTask.mutate({
      title: cleanTitle,
      due_date: dueDate,
      status: "todo",
      priority: "medium",
      assigned_to: owner.name,
      assigned_to_email: owner.email,
      created_by_email: owner.email,
      created_by_name: owner.name,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add Task to My Schedule</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor="manager-task-title" className="text-xs font-semibold text-slate-600">
              Task
            </Label>
            <Input
              id="manager-task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What needs doing?"
              className="mt-1 h-11"
              autoFocus
            />
          </div>
          <div>
            <Label htmlFor="manager-task-date" className="text-xs font-semibold text-slate-600">
              Due date
            </Label>
            <Input
              id="manager-task-date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1 h-11"
            />
          </div>
          <p className="text-[11px] text-slate-500">
            Owner: <span className="font-semibold text-slate-700">{owner?.name || "you"}</span> · shows on
            your own schedule and on the calendar for that date.
          </p>
          {createTask.isError && (
            <p className="text-xs font-medium text-red-600">
              {createTask.error?.message || "The task could not be saved."}
            </p>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={save}
            disabled={!title.trim() || !dueDate || createTask.isPending}
            className="bg-amber-600 hover:bg-amber-700"
          >
            {createTask.isPending ? "Saving…" : "Add Task"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}