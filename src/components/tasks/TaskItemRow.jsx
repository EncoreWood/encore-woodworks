import { CalendarPlus, Circle, Image as ImageIcon } from "lucide-react";
import { format, isPast, parseISO } from "date-fns";
import { cn } from "@/lib/utils";
import OnsitePhoto from "@/components/production/room-workspace/OnsitePhoto";

const PRIORITY_STYLES = {
  low: "bg-slate-100 text-slate-600",
  medium: "bg-amber-100 text-amber-700",
  high: "bg-red-100 text-red-700",
};

/**
 * One open task. The circle checks it off, which moves it into the completed folder.
 * A task created on a picture shows that picture as its thumbnail and opens it.
 */
export default function TaskItemRow({ task, onToggle, onAddToCalendar, showAssignee, onOpen }) {
  const isOverdue = task.due_date && isPast(parseISO(task.due_date));
  const isImage = task.source_type === "image";
  const hasPicture = isImage && (task.image_url || task.room_file_id);
  const canOpen = isImage && !!onOpen;
  const context = [task.project_name, task.room_name].filter(Boolean).join(" · ");

  return (
    <div
      className={cn(
        "flex items-start gap-3 p-4 rounded-xl border transition-all bg-white shadow-sm",
        isOverdue ? "border-red-200 bg-red-50/30" : "border-slate-200"
      )}
    >
      <button
        onClick={() => onToggle(task)}
        className="mt-0.5 flex-shrink-0 text-slate-400 hover:text-green-600 transition-colors"
        title="Mark as done"
      >
        <Circle className="w-5 h-5" />
      </button>

      {hasPicture && (
        <button
          type="button"
          onClick={() => onOpen?.(task)}
          className="mt-0.5 flex-shrink-0 w-12 h-12 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 touch-manipulation"
          title="Open the picture"
        >
          {task.image_url ? (
            <img src={task.image_url} alt="" className="w-full h-full object-cover" />
          ) : (
            <OnsitePhoto photoId={task.room_file_id} alt="" className="w-full h-full object-cover" />
          )}
        </button>
      )}

      <div className="flex-1 min-w-0">
        {canOpen ? (
          <button
            type="button"
            onClick={() => onOpen(task)}
            className="text-left font-semibold text-sm text-slate-900 hover:text-indigo-700 touch-manipulation"
          >
            {task.title}
          </button>
        ) : (
          <p className="font-semibold text-sm text-slate-900">{task.title}</p>
        )}
        {task.description && (
          <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{task.description}</p>
        )}
        {context && (
          <p className="text-xs text-slate-500 mt-0.5 truncate">{context}</p>
        )}
        <div className="flex flex-wrap gap-1.5 mt-2">
          {isImage && (
            <span className="text-xs bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
              <ImageIcon className="w-3 h-3" /> Image
            </span>
          )}
          {showAssignee && (
            <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
              {task.assigned_to || "Unassigned"}
            </span>
          )}
          {task.assigned_by_name && (
            <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full truncate max-w-[160px]">
              by {task.assigned_by_name}
            </span>
          )}
          {task.due_date && (
            <span
              className={cn(
                "text-xs px-2 py-0.5 rounded-full",
                isOverdue ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"
              )}
            >
              {isOverdue && "⚠ "}Due {format(parseISO(task.due_date), "MMM d")}
            </span>
          )}
          {task.project_name && !context && (
            <span className="text-xs bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full truncate max-w-[120px]">
              {task.project_name}
            </span>
          )}
          {task.priority && (
            <span className={cn("text-xs px-2 py-0.5 rounded-full", PRIORITY_STYLES[task.priority])}>
              {task.priority}
            </span>
          )}
          {onAddToCalendar && (
            <button
              type="button"
              onClick={() => onAddToCalendar(task)}
              className="text-xs inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800"
              title="Add to my calendar"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              Calendar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}