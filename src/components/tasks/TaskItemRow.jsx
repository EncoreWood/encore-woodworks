import { useState } from "react";
import { CalendarPlus, ChevronRight, Circle, Image as ImageIcon, Loader2, Pencil } from "lucide-react";
import { format, isPast, parseISO } from "date-fns";
import { cn } from "@/lib/utils";
import TaskThumb from "./TaskThumb";


const PRIORITY_STYLES = {
  low: "bg-slate-100 text-slate-600",
  medium: "bg-amber-100 text-amber-700",
  high: "bg-red-100 text-red-700",
};

/**
 * One open task. The circle checks it off, which moves it into the completed folder.
 *
 * A task written on a jobsite picture opens that picture when the row is tapped.
 * Every other task is a plain row: no thumbnail, no arrow, and tapping it goes
 * nowhere, so nobody is led to a dead end.
 */
export default function TaskItemRow({ task, onToggle, onAddToCalendar, onEdit, showAssignee, onOpen, thumbnailUrl }) {
  const isOverdue = task.due_date && isPast(parseISO(task.due_date));
  const opensPicture = task.source_type === "image" && !!onOpen;
  const [opening, setOpening] = useState(false);
  const [pictureMessage, setPictureMessage] = useState("");
  const context = [task.project_name, task.room_name].filter(Boolean).join(" · ");
  const open = async () => {
    if (!opensPicture || opening) return;
    setOpening(true); setPictureMessage("");
    try {
      const result = await onOpen(task);
      if (result?.state !== "linked") setPictureMessage("This picture is no longer available.");
    } catch (error) {
      setPictureMessage(error?.response?.data?.error || "Could not open this picture. Try again.");
    } finally { setOpening(false); }
  };

  return (
    <div
      onClick={open}
      onKeyDown={
        opensPicture
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                open();
              }
            }
          : undefined
      }
      role={opensPicture ? "button" : undefined}
      tabIndex={opensPicture ? 0 : undefined}
      className={cn(
        "flex items-start gap-3 p-2.5 rounded-xl border transition-all bg-white shadow-sm sm:p-4",
        isOverdue ? "border-red-200 bg-red-50/30" : "border-slate-200",
        opensPicture && "cursor-pointer hover:border-amber-300 hover:shadow-md"
      )}
    >
      <button
        onClick={(event) => {
          event.stopPropagation();
          onToggle(task);
        }}
        className="mt-0.5 flex-shrink-0 text-slate-400 hover:text-green-600 transition-colors"
        title="Mark as done"
      >
        <Circle className="w-5 h-5" />
      </button>

      {opensPicture && (
        <span className="mt-0.5 flex-shrink-0">
          <TaskThumb url={thumbnailUrl} />
        </span>
      )}

      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm text-slate-900">{task.title}</p>
        {task.description && (
          <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{task.description}</p>
        )}
        {context && <p className="text-xs text-slate-500 mt-0.5 truncate">{context}</p>}
        {pictureMessage && <p role="status" className="text-xs text-muted-foreground mt-1">{pictureMessage}{task.project_id && task.room_name ? " Tap to open this room's pictures." : ""}</p>}
        <div className="flex flex-wrap gap-1.5 mt-2">
          {opensPicture && (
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
          {task.priority && (
            <span className={cn("text-xs px-2 py-0.5 rounded-full", PRIORITY_STYLES[task.priority])}>
              {task.priority}
            </span>
          )}
          {onEdit && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onEdit(task);
              }}
              className="text-xs inline-flex items-center gap-1 text-slate-500 hover:text-slate-800"
              title="Edit this task"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </button>
          )}
          {onAddToCalendar && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onAddToCalendar(task);
              }}
              className="text-xs inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800"
              title="Add to my calendar"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              Calendar
            </button>
          )}
        </div>
      </div>

      {opensPicture && (opening ? <Loader2 className="w-4 h-4 text-slate-400 mt-1 flex-shrink-0 animate-spin" /> : <ChevronRight className="w-4 h-4 text-slate-400 mt-1 flex-shrink-0" />)}
    </div>
  );
}