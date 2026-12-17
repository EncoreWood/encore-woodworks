import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CheckCircle2, Image as ImageIcon, Loader2 } from "lucide-react";
import OnsitePhoto from "@/components/production/room-workspace/OnsitePhoto";

/**
 * A task created on a picture, opened on that picture: the photo with the marked
 * spot highlighted, and the task's own details beside it.
 */
export default function ImageTaskDialog({ task, open, onOpenChange, onToggle, showAssignee }) {
  if (!task) return null;
  const rect = task.annotation?.rect;
  const context = [task.project_name, task.room_name].filter(Boolean).join(" · ");
  const done = task.status === "completed";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 pr-8">
            <ImageIcon className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <span className="truncate">{task.title}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="flex items-center justify-center rounded-xl bg-slate-900/5 p-2">
          <div className="relative inline-block max-w-full">
            {task.image_url ? (
              <img
                src={task.image_url}
                alt=""
                className="block max-h-[55vh] w-auto max-w-full rounded-lg"
              />
            ) : task.room_file_id ? (
              <OnsitePhoto
                photoId={task.room_file_id}
                alt=""
                className="block max-h-[55vh] w-auto max-w-full rounded-lg"
              />
            ) : (
              <div className="flex items-center justify-center h-40 w-64 text-slate-400">
                <ImageIcon className="w-8 h-8" />
              </div>
            )}
            {rect && (
              <span
                className="pointer-events-none absolute rounded-sm border-2 border-amber-500 bg-amber-400/25"
                style={{
                  left: `${rect.x * 100}%`,
                  top: `${rect.y * 100}%`,
                  width: `${rect.w * 100}%`,
                  height: `${rect.h * 100}%`,
                }}
              />
            )}
          </div>
        </div>

        {context && <p className="text-xs text-slate-500">{context}</p>}
        {task.description && (
          <p className="text-sm text-slate-700 whitespace-pre-wrap">{task.description}</p>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          {showAssignee && task.assigned_to && (
            <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
              {task.assigned_to}
            </span>
          )}
          {task.due_date && (
            <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
              Due {task.due_date}
            </span>
          )}
        </div>

        <Button
          onClick={() => onToggle(task)}
          className={
            done
              ? "bg-slate-200 hover:bg-slate-300 text-slate-800 gap-1.5"
              : "bg-green-600 hover:bg-green-700 gap-1.5"
          }
        >
          <CheckCircle2 className="w-4 h-4" />
          {done ? "Reopen task" : "Mark as done"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}