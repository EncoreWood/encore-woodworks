import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowDown, ArrowUp, ChevronDown, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { TASK_TYPES, taskTypeLabel } from "@/lib/projectChecklists";

const newId = (prefix) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`;

/** One task inside the stage editor: text, order, type, options, sub-tasks, reminder. */
export default function TaskEditorRow({ task, index, total, onChange, onRemove, onMove }) {
  const [expanded, setExpanded] = useState(false);
  const type = task.type || "check";
  const options = task.options || [];
  const subtasks = task.subtasks || [];

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center gap-1.5 px-2 py-1.5">
        <Input
          value={task.text}
          placeholder="Task…"
          className="h-8 text-sm flex-1"
          onChange={(e) => onChange({ text: e.target.value })}
        />
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 flex-shrink-0"
          onClick={() => onMove(index, "up")}
          disabled={index === 0}
        >
          <ArrowUp className="w-3.5 h-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 flex-shrink-0"
          onClick={() => onMove(index, "down")}
          disabled={index === total - 1}
        >
          <ArrowDown className="w-3.5 h-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className={cn("h-7 w-7 flex-shrink-0", expanded && "text-amber-600")}
          onClick={() => setExpanded((v) => !v)}
          title="Task options"
        >
          <ChevronDown
            className={cn("w-3.5 h-3.5 transition-transform", expanded && "rotate-180")}
          />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 flex-shrink-0 text-slate-400 hover:text-red-600"
          onClick={onRemove}
        >
          <X className="w-3.5 h-3.5" />
        </Button>
      </div>

      {!expanded && (type !== "check" || subtasks.length > 0 || task.reminder_days) && (
        <div className="flex flex-wrap items-center gap-2 px-2 pb-1.5 text-[10px] text-slate-500">
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium">
            {taskTypeLabel(type)}
          </span>
          {subtasks.length > 0 && <span>{subtasks.length} sub-tasks</span>}
          {task.reminder_days ? <span>due {task.reminder_days}d before project due</span> : null}
        </div>
      )}

      {expanded && (
        <div className="space-y-3 border-t border-slate-100 px-2 py-2">
          <div>
            <Label className="text-xs">Task type</Label>
            <Select value={type} onValueChange={(v) => onChange({ type: v })}>
              <SelectTrigger className="h-8 text-sm mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TASK_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {type === "dropdown" && (
            <div>
              <Label className="text-xs">Dropdown options</Label>
              <div className="space-y-1.5 mt-1">
                {options.map((option, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <Input
                      value={option}
                      placeholder="Option…"
                      className="h-7 text-xs"
                      onChange={(e) => {
                        const next = [...options];
                        next[i] = e.target.value;
                        onChange({ options: next });
                      }}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-slate-400 hover:text-red-600"
                      onClick={() => onChange({ options: options.filter((_, idx) => idx !== i) })}
                    >
                      <X className="w-3 h-3" />
                    </Button>
                  </div>
                ))}
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => onChange({ options: [...options, ""] })}
                >
                  <Plus className="w-3 h-3 mr-1" />
                  Add option
                </Button>
              </div>
            </div>
          )}

          <div>
            <Label className="text-xs">Sub-tasks</Label>
            <div className="space-y-1.5 mt-1">
              {subtasks.map((sub) => (
                <div key={sub.id} className="flex items-center gap-1.5">
                  <Input
                    value={sub.text}
                    placeholder="Sub-task…"
                    className="h-7 text-xs"
                    onChange={(e) =>
                      onChange({
                        subtasks: subtasks.map((s) =>
                          s.id === sub.id ? { ...s, text: e.target.value } : s
                        ),
                      })
                    }
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-slate-400 hover:text-red-600"
                    onClick={() =>
                      onChange({ subtasks: subtasks.filter((s) => s.id !== sub.id) })
                    }
                  >
                    <X className="w-3 h-3" />
                  </Button>
                </div>
              ))}
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() =>
                  onChange({ subtasks: [...subtasks, { id: newId("s"), text: "" }] })
                }
              >
                <Plus className="w-3 h-3 mr-1" />
                Add sub-task
              </Button>
            </div>
            <p className="text-[10px] text-slate-400 mt-1">
              The task completes when every sub-task is checked.
            </p>
          </div>

          <div>
            <Label className="text-xs">Due date</Label>
            <div className="flex items-center gap-2 mt-1">
              <Input
                type="number"
                min="0"
                placeholder="—"
                className="h-7 text-xs w-20"
                value={task.reminder_days ?? ""}
                onChange={(e) =>
                  onChange({
                    reminder_days: e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              />
              <span className="text-xs text-slate-500">days before the project's due date</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-1">
              Shows as due on every project that far ahead of its completion date. Each project
              can also set its own due date on the task.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}