import { useState } from "react";
import { CheckCircle2, Circle, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const newId = () => `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

function SubtaskRow({ checked, text, onToggle }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }}
      className="flex w-full items-start gap-2 text-left"
    >
      {checked ? (
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
      ) : (
        <Circle className="w-3.5 h-3.5 text-slate-300 flex-shrink-0 mt-0.5" />
      )}
      <span
        className={cn(
          "text-xs leading-snug",
          checked ? "line-through text-slate-400" : "text-slate-600"
        )}
      >
        {text}
      </span>
    </button>
  );
}

/**
 * A task's sub-tasks: the stage template's own plus any added right here on the
 * project, with an inline adder so no template edit is needed.
 */
export default function TaskSubtasks({ task, item, onSave }) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");

  const template = task?.subtasks || [];
  const extra = item?.extra_subtasks || [];
  const doneIds = item?.subtasks_done || [];

  const toggleTemplate = (id) =>
    onSave({
      subtasks_done: doneIds.includes(id)
        ? doneIds.filter((x) => x !== id)
        : [...doneIds, id],
    });

  const toggleExtra = (id) =>
    onSave({
      extra_subtasks: extra.map((s) => (s.id === id ? { ...s, done: !s.done } : s)),
    });

  const add = () => {
    const clean = text.trim();
    if (!clean) return;
    onSave({
      extra_subtasks: [...extra, { id: newId(), text: clean, done: false }],
    });
    setText("");
  };

  return (
    <div className="space-y-1">
      {template.map((sub) => (
        <SubtaskRow
          key={sub.id}
          checked={doneIds.includes(sub.id)}
          text={sub.text}
          onToggle={() => toggleTemplate(sub.id)}
        />
      ))}

      {extra.map((sub) => (
        <SubtaskRow
          key={sub.id}
          checked={!!sub.done}
          text={sub.text}
          onToggle={() => toggleExtra(sub.id)}
        />
      ))}

      {adding ? (
        <div
          className="flex items-center gap-1.5"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <Input
            autoFocus
            value={text}
            placeholder="New sub-task…"
            className="h-7 text-[11px] w-full max-w-[240px]"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
              if (e.key === "Escape") {
                setText("");
                setAdding(false);
              }
            }}
          />
          <button
            type="button"
            onClick={add}
            className="text-[10px] font-semibold text-amber-700 hover:text-amber-800"
          >
            Add
          </button>
          <button
            type="button"
            onClick={() => {
              setText("");
              setAdding(false);
            }}
            className="text-[10px] text-slate-400 hover:text-slate-600"
          >
            Cancel
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setAdding(true);
          }}
          className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-amber-600"
        >
          <Plus className="w-3 h-3" />
          Sub-task
        </button>
      )}
    </div>
  );
}