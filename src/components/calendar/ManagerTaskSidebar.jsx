import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  CalendarDays,
  CheckCircle2,
  GripVertical,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import ManagerTaskEditDialog from "./ManagerTaskEditDialog";

const dayLabel = (day) => format(new Date(`${day}T00:00:00`), "MMM d");

/**
 * The open tasks behind a manager's schedule, dated and undated. A task does not
 * need a date: drag one onto a day in the grid, or use the calendar button to
 * type a date in. Each row can also be completed, edited (with notes) or deleted.
 * Nothing here is a copy — every row points at the real Task or calendar entry.
 */
export default function ManagerTaskSidebar({
  rows = [],
  ownerLabel = "",
  showOwner = false,
  onMove,
  onDragStartRow,
  onDragEndRow,
  onAddTask,
  canEditRow = () => true,
  currentUser,
}) {
  const queryClient = useQueryClient();
  const [editingKey, setEditingKey] = useState(null);
  const [editRow, setEditRow] = useState(null);
  const [deleteRow, setDeleteRow] = useState(null);
  const [actionError, setActionError] = useState("");

  const undated = rows.filter((row) => !row.date);
  const dated = rows.filter((row) => !!row.date);

  const refresh = () => {
    setActionError("");
    queryClient.invalidateQueries({ queryKey: ["managerSchedules"] });
    queryClient.invalidateQueries({ queryKey: ["assignmentTasks"] });
    queryClient.invalidateQueries({ queryKey: ["tasks"] });
    queryClient.invalidateQueries({ queryKey: ["checklistItems"] });
  };

  // A completed task leaves the list: the aggregate only carries open work.
  const completeTask = useMutation({
    mutationFn: (row) => {
      const by = currentUser?.full_name || currentUser?.email || "";
      if (row.kind === "meeting_task") {
        return base44.entities.MeetingTask.update(row.id, { completed: true });
      }
      // Checking it off here checks it off on the project card too.
      if (row.kind === "checklist") {
        return base44.entities.ProjectChecklistItem.update(row.id, {
          done: true,
          done_at: new Date().toISOString(),
          done_by: by,
        });
      }
      return base44.entities.Task.update(row.id, {
        status: "completed",
        completed_at: new Date().toISOString(),
        completed_by: by,
      });
    },
    onSuccess: refresh,
    onError: (err) => setActionError(err?.message || "That task could not be completed."),
  });

  const deleteTask = useMutation({
    mutationFn: (row) =>
      row.kind === "meeting_task"
        ? base44.entities.MeetingTask.delete(row.id)
        : base44.entities.Task.delete(row.id),
    onSuccess: () => {
      refresh();
      setDeleteRow(null);
    },
    onError: (err) => {
      setActionError(err?.message || "That task could not be deleted.");
      setDeleteRow(null);
    },
  });

  const renderRow = (row) => {
    // Someone else's task can be read here, but only its own manager (or an
    // admin) changes it.
    const editable = canEditRow(row);
    return (
      <div
        key={row.key}
        draggable={editable}
        onDragStart={
          editable
            ? (e) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", row.key);
                onDragStartRow?.(row);
              }
            : undefined
        }
        onDragEnd={editable ? () => onDragEndRow?.() : undefined}
        className={`group flex items-start gap-1.5 border-b border-slate-100 px-2 py-1.5 last:border-b-0 ${
          editable ? "hover:bg-amber-50/60" : ""
        }`}
      >
        {editable ? (
          <GripVertical
            className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 cursor-grab text-slate-300 group-hover:text-slate-400"
            aria-hidden="true"
          />
        ) : (
          <span className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
        )}

        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold leading-snug text-slate-800">{row.title}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-slate-500">
            {row.date ? dayLabel(row.date) : <span className="italic">No date yet</span>}
            {showOwner && <span className="font-semibold text-slate-600">· {row.owner_name}</span>}
            {row.detail && <span className="truncate">· {row.detail}</span>}
          </p>
          {row.notes && (
            <p className="mt-0.5 truncate text-[10px] italic text-slate-500" title={row.notes}>
              {row.notes}
            </p>
          )}
          {editingKey === row.key && (
            <Input
              type="date"
              autoFocus
              defaultValue={row.date || ""}
              aria-label={`Set a date for ${row.title}`}
              onChange={(e) => {
                const value = e.target.value;
                setEditingKey(null);
                if (value) onMove?.(row, value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") setEditingKey(null);
              }}
              className="mt-1 h-8 text-xs"
            />
          )}
        </div>

        {editable && (
          <div className="flex flex-shrink-0 items-center">
            <button
              type="button"
              aria-label={`Set a date for ${row.title}`}
              onClick={() => setEditingKey(editingKey === row.key ? null : row.key)}
              className="rounded p-1 text-slate-400 hover:bg-white hover:text-amber-700"
            >
              <CalendarDays className="h-3.5 w-3.5" />
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={`Actions for ${row.title}`}
                  className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                >
                  <MoreVertical className="h-3.5 w-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem
                  onClick={() => completeTask.mutate(row)}
                  className="text-xs"
                  disabled={completeTask.isPending}
                >
                  <CheckCircle2 className="mr-2 h-3.5 w-3.5 text-green-600" />
                  Mark complete
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setEditRow(row)} className="text-xs">
                  <Pencil className="mr-2 h-3.5 w-3.5 text-slate-500" />
                  Edit or add notes
                </DropdownMenuItem>
                {/* A project checklist row belongs to its project card, so it is
                    never deleted from here — only checked off or rescheduled. */}
                {row.kind !== "checklist" && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => setDeleteRow(row)}
                      className="text-xs text-red-600 focus:text-red-700"
                    >
                      <Trash2 className="mr-2 h-3.5 w-3.5" />
                      Delete
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-shrink-0 items-center gap-2 border-b border-slate-200 px-2.5 py-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Tasks</h3>
          {ownerLabel && <p className="truncate text-xs font-semibold text-slate-800">{ownerLabel}</p>}
        </div>
        <span className="flex-shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
          {rows.length}
        </span>
        {onAddTask && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 flex-shrink-0 gap-1 px-1.5 text-[11px]"
            onClick={onAddTask}
          >
            <Plus className="h-3 w-3" /> Add
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {rows.length === 0 ? (
          <p className="px-2.5 py-6 text-center text-[11px] italic text-slate-400">
            No open tasks.
          </p>
        ) : (
          <>
            {undated.length > 0 && (
              <section>
                <p className="bg-amber-50/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                  No date yet ({undated.length})
                </p>
                {undated.map(renderRow)}
              </section>
            )}
            {dated.length > 0 && (
              <section>
                <p className="bg-slate-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Scheduled ({dated.length})
                </p>
                {dated.map(renderRow)}
              </section>
            )}
          </>
        )}
      </div>

      {actionError && (
        <p className="flex-shrink-0 border-t border-red-100 bg-red-50 px-2.5 py-1.5 text-[10px] font-semibold text-red-700">
          {actionError}
        </p>
      )}

      <p className="flex-shrink-0 border-t border-slate-200 px-2.5 py-1.5 text-[10px] leading-snug text-slate-500">
        Drag your task onto a day, or use the calendar button to set its date.
      </p>

      <ManagerTaskEditDialog
        open={!!editRow}
        onOpenChange={(open) => {
          if (!open) setEditRow(null);
        }}
        row={editRow}
      />

      <AlertDialog
        open={!!deleteRow}
        onOpenChange={(open) => {
          if (!open) setDeleteRow(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this task?</AlertDialogTitle>
            <AlertDialogDescription>
              “{deleteRow?.title}” will be removed for good
              {deleteRow?.owner_name ? ` from ${deleteRow.owner_name}'s schedule` : ""}. This cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteRow && deleteTask.mutate(deleteRow)}
              className="bg-red-600 hover:bg-red-700"
            >
              {deleteTask.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}