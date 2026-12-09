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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/**
 * Adds one task to a manager's schedule. It writes the app's real Task record,
 * so the row lands in Manager Schedules and on that manager's calendar once it
 * has a date. A date is optional: leave it empty and the task waits in the task
 * list until someone drops it on a day. Admins can put the task on another
 * manager's schedule; a manager can only add to their own.
 */
export default function ManagerTaskDialog({
  open,
  onOpenChange,
  owner,
  defaultDate,
  managers = [],
  canAssign = false,
  currentUser,
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [ownerName, setOwnerName] = useState("");

  const options = managers.length > 0 ? managers : owner ? [owner] : [];
  const canPick = canAssign && options.length > 1;

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setDueDate(defaultDate ? format(defaultDate, "yyyy-MM-dd") : "");
    setOwnerName(owner?.name || options[0]?.name || "");
    // options is derived from the props below; the names are what matter here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultDate, owner, managers.length]);

  const assignee = options.find((manager) => manager.name === ownerName) || owner || options[0] || null;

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
    if (!cleanTitle || !assignee) return;
    const myEmail = (currentUser?.email || "").trim();
    const isSelf = !myEmail || (assignee.email || "").toLowerCase() === myEmail.toLowerCase();
    createTask.mutate({
      title: cleanTitle,
      // No date is a real answer: the task waits in the list until it gets one.
      ...(dueDate ? { due_date: dueDate } : {}),
      status: "todo",
      priority: "medium",
      assigned_to: assignee.name,
      assigned_to_email: assignee.email,
      created_by_email: myEmail || assignee.email,
      created_by_name: currentUser?.full_name || assignee.name,
      ...(isSelf ? {} : { assigned_by_name: currentUser?.full_name || myEmail }),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {canAssign && assignee && owner && assignee.name !== owner.name
              ? "Assign a Task to a Manager"
              : "Add Task to My Schedule"}
          </DialogTitle>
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

          {canPick && (
            <div>
              <Label className="text-xs font-semibold text-slate-600">Owner</Label>
              <Select value={ownerName} onValueChange={setOwnerName}>
                <SelectTrigger className="mt-1 h-11 text-sm">
                  <SelectValue placeholder="Who is this for?" />
                </SelectTrigger>
                <SelectContent>
                  {options.map((manager) => (
                    <SelectItem key={manager.name} value={manager.name} className="text-sm">
                      {manager.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="manager-task-date" className="text-xs font-semibold text-slate-600">
                Due date (optional)
              </Label>
              {dueDate && (
                <button
                  type="button"
                  onClick={() => setDueDate("")}
                  className="text-[11px] font-semibold text-amber-700 hover:underline"
                >
                  No date
                </button>
              )}
            </div>
            <Input
              id="manager-task-date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1 h-11"
            />
          </div>

          <p className="text-[11px] leading-snug text-slate-500">
            Owner: <span className="font-semibold text-slate-700">{assignee?.name || "you"}</span> ·{" "}
            {dueDate
              ? "shows on their schedule on that date."
              : "waits in their task list until you drag it onto a day."}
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
            disabled={!title.trim() || !assignee || createTask.isPending}
            className="bg-amber-600 hover:bg-amber-700"
          >
            {createTask.isPending ? "Saving…" : "Add Task"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}