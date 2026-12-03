import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Free-text notes for one task on this project, saved when you leave the field. */
export default function TaskNoteField({ value, onCommit, className }) {
  const [val, setVal] = useState(value || "");

  useEffect(() => setVal(value || ""), [value]);

  return (
    <Input
      value={val}
      placeholder="Notes…"
      className={cn(
        "h-7 text-[11px] bg-slate-50/70 border-slate-200",
        className
      )}
      onChange={(e) => setVal(e.target.value)}
      onBlur={() => {
        if ((val || "") !== (value || "")) onCommit(val);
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