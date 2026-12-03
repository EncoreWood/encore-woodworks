import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import TaskFiles from "./TaskFiles";

function LocalInput({ initial, placeholder, onCommit }) {
  const [val, setVal] = useState(initial || "");
  useEffect(() => setVal(initial || ""), [initial]);
  return (
    <Input
      value={val}
      placeholder={placeholder}
      className="h-8 text-sm w-full max-w-[240px]"
      onChange={(e) => setVal(e.target.value)}
      onBlur={() => {
        if ((val || "") !== (initial || "")) onCommit(val);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    />
  );
}

function LocalNote({ initial, onCommit }) {
  const [val, setVal] = useState(initial || "");
  useEffect(() => setVal(initial || ""), [initial]);
  return (
    <Textarea
      value={val}
      rows={2}
      placeholder="Write a note…"
      className="text-sm resize-none"
      onChange={(e) => setVal(e.target.value)}
      onBlur={() => {
        if ((val || "") !== (initial || "")) onCommit(val);
      }}
    />
  );
}

/** The input a task type needs, bound to this project's saved answer. */
export default function TaskField({ task, item, onSave }) {
  if (task.type === "dropdown") {
    const options = (task.options || []).filter(Boolean);
    if (options.length === 0) {
      return <p className="text-xs text-slate-400 italic">No options set up.</p>;
    }
    return (
      <Select value={item?.value || undefined} onValueChange={(v) => onSave({ value: v })}>
        <SelectTrigger className="h-8 text-sm w-full max-w-[200px]">
          <SelectValue placeholder="Choose…" />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (task.type === "date") {
    return (
      <Input
        type="date"
        value={item?.value || ""}
        className="h-8 text-sm w-full max-w-[160px]"
        onChange={(e) => onSave({ value: e.target.value })}
      />
    );
  }

  if (task.type === "text") {
    return (
      <LocalInput
        initial={item?.value}
        placeholder="Type an answer…"
        onCommit={(value) => onSave({ value })}
      />
    );
  }

  if (task.type === "note") {
    return <LocalNote initial={item?.value} onCommit={(value) => onSave({ value })} />;
  }

  if (task.type === "file") {
    return (
      <TaskFiles files={item?.files || []} onChange={(files) => onSave({ files })} />
    );
  }

  return null;
}