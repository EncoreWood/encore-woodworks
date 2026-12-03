import { useState } from "react";
import {
  CalendarClock,
  CalendarDays,
  Check,
  MoreHorizontal,
  Paperclip,
  UserCheck,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import useAssignableEmployees from "@/hooks/useAssignableEmployees";
import { formatShortDate, formatTime } from "@/lib/projectChecklists";
import TaskMeetingDialog from "./TaskMeetingDialog";

/** The action menu on one task row: due date, meeting, assignee and attachments. */
export default function TaskActionsMenu({
  item,
  onSave,
  onEditDueDate,
  showAttachments = true,
  filesCount = 0,
  onToggleFiles,
}) {
  const { data: employees = [] } = useAssignableEmployees();
  const [meetingOpen, setMeetingOpen] = useState(false);

  const dueText = item?.due_date
    ? `${formatShortDate(item.due_date)}${item.due_time ? ` ${formatTime(item.due_time)}` : ""}`
    : "";
  const meetingText = item?.meeting_date
    ? `${formatShortDate(item.meeting_date)}${item.meeting_time ? ` ${formatTime(item.meeting_time)}` : ""}`
    : "";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            title="Task actions"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className="mt-0.5 inline-flex h-6 w-6 flex-shrink-0 items-center justify-center rounded text-slate-400 hover:bg-amber-50 hover:text-amber-700 data-[state=open]:bg-amber-50 data-[state=open]:text-amber-700"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-56 text-xs">
          <DropdownMenuItem
            className="text-xs"
            onSelect={() => onEditDueDate()}
          >
            <CalendarDays className="text-slate-400" />
            Due date
            {dueText && (
              <span className="ml-auto pl-2 text-[10px] text-slate-400">{dueText}</span>
            )}
          </DropdownMenuItem>

          <DropdownMenuItem
            className="text-xs"
            onSelect={() => setMeetingOpen(true)}
          >
            <CalendarClock className="text-slate-400" />
            Scheduled meeting
            {meetingText && (
              <span className="ml-auto pl-2 text-[10px] text-slate-400">{meetingText}</span>
            )}
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="text-xs">
              <UserCheck className="text-slate-400" />
              Assign to
              {item?.assigned_to && (
                <span className="ml-auto pl-2 text-[10px] text-slate-400">
                  {item.assigned_to.split(" ")[0]}
                </span>
              )}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="max-h-64 w-48 overflow-y-auto">
              <DropdownMenuItem
                className="text-xs"
                onSelect={() => onSave({ assigned_to: "", assigned_to_email: "" })}
              >
                Unassigned
                {!item?.assigned_to && <Check className="ml-auto h-3 w-3 text-amber-600" />}
              </DropdownMenuItem>
              {employees.map((employee) => (
                <DropdownMenuItem
                  key={employee.id}
                  className="text-xs"
                  onSelect={() =>
                    onSave({
                      assigned_to: employee.full_name,
                      assigned_to_email: employee.email || employee.user_email || "",
                    })
                  }
                >
                  {employee.full_name}
                  {item?.assigned_to === employee.full_name && (
                    <Check className="ml-auto h-3 w-3 text-amber-600" />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          {showAttachments && (
            <DropdownMenuItem className="text-xs" onSelect={() => onToggleFiles()}>
              <Paperclip className="text-slate-400" />
              Attachments
              {filesCount > 0 && (
                <span className="ml-auto pl-2 text-[10px] text-amber-700">{filesCount}</span>
              )}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <TaskMeetingDialog
        open={meetingOpen}
        onOpenChange={setMeetingOpen}
        item={item}
        onSave={onSave}
      />
    </>
  );
}