import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * Edits one task from a manager's task list: its wording, its notes and its
 * date. A Task keeps its notes in `description`, which is the field the rest of
 * the app already reads; a calendar entry has no notes field, so only its text
 * and date are offered there.
 */
export default function ManagerTaskEditDialog({ open, onOpenChange, row }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState("");

  const isCalendarTask = row?.kind === "meeting_task";

  useEffect(() => {
    if (!open || !row) return;
    setTitle(row.title || "");
    setNotes(row.notes || "");
    setDate(row.date || "");
  }, [open, row]);

  const save = useMutation({
    mutationFn: () => {
      const cleanTitle = title.trim();
      if (isCalendarTask) {
        // MeetingTask.date is required, so an empty date keeps the current one.
        return base44.entities.MeetingTask.update(row.id, {
          task: cleanTitle,
          ...(date ? { date } : {}),
        });
      }
      // A project checklist row writes back to its own project card.
      if (row.kind === "checklist") {
        return base44.entities.ProjectChecklistItem.update(row.id, {
          text: cleanTitle,
          notes: notes.trim(),
          due_date: date || "",
        });
      }
      return base44.entities.Task.update(row.id, {
        title: cleanTitle,
        description: notes.trim(),
        // null is the app's own "no date" value for a task.
        due_date: date || null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["managerSchedules"] });
      queryClient.invalidateQueries({ queryKey: ["assignmentTasks"] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["checklistItems"] });
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isCalendarTask ? "Edit Calendar Task" : "Edit Task"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor="edit-task-title" className="text-xs font-semibold text-slate-600">
              Task
            </Label>
            <Input
              id="edit-task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 h-11"
              autoFocus
            />
          </div>

          {!isCalendarTask && (
            <div>
              <Label htmlFor="edit-task-notes" className="text-xs font-semibold text-slate-600">
                Notes
              </Label>
              <Textarea
                id="edit-task-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Anything worth remembering about this task"
                className="mt-1 min-h-[90px] text-sm"
              />
            </div>
          )}

          <div>
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="edit-task-date" className="text-xs font-semibold text-slate-600">
                Due date
              </Label>
              {date && !isCalendarTask && (
                <button
                  type="button"
                  onClick={() => setDate("")}
                  className="text-[11px] font-semibold text-amber-700 hover:underline"
                >
                  No date
                </button>
              )}
            </div>
            <Input
              id="edit-task-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 h-11"
            />
          </div>

          {save.isError && (
            <p className="text-xs font-medium text-red-600">
              {save.error?.message || "The task could not be saved."}
            </p>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => save.mutate()}
            disabled={!title.trim() || save.isPending}
            className="bg-amber-600 hover:bg-amber-700"
          >
            {save.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}