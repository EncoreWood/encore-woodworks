import { useEffect, useRef, useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/** Free-text notes for one task on this project, saved when you leave the field. */
export default function TaskNoteField({ value, onCommit, className }) {
  const [val, setVal] = useState(value || "");
  const ref = useRef(null);

  useEffect(() => setVal(value || ""), [value]);

  // Grow to fit the whole note, so nothing is hidden behind the field edge.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [val]);

  return (
    <Textarea
      ref={ref}
      rows={1}
      value={val}
      placeholder="Notes…"
      className={cn(
        "min-h-[28px] resize-none overflow-hidden px-1.5 py-1 text-[11px] leading-snug bg-slate-50/70 border-slate-200",
        className
      )}
      onChange={(e) => setVal(e.target.value)}
      onBlur={() => {
        if ((val || "") !== (value || "")) onCommit(val);
      }}
    />
  );
}