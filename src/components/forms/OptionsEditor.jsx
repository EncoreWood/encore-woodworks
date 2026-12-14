import React from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, X } from "lucide-react";

/** Compact list editor for a question's options (Google Forms "Add option"). */
export default function OptionsEditor({
  options = [],
  onChange,
  placeholder = "Option",
  addLabel = "Add option",
  ariaPrefix = "Option",
  max = 12,
}) {
  const safeOptions = Array.isArray(options) ? options : [];
  const set = (index, value) =>
    onChange(safeOptions.map((option, i) => (i === index ? value : option)));

  return (
    <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
      {safeOptions.map((option, index) => (
        <div key={index} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="w-4 text-center text-[11px] text-slate-400">
            {index + 1}.
          </span>
          <Input
            value={option || ""}
            maxLength={120}
            aria-label={`${ariaPrefix} ${index + 1}`}
            placeholder={placeholder}
            onChange={(event) => set(index, event.target.value)}
            className="h-9 bg-white"
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-9 w-9 flex-shrink-0 text-slate-500"
            aria-label={`Remove ${ariaPrefix.toLowerCase()} ${index + 1}`}
            onClick={() => onChange(safeOptions.filter((_, i) => i !== index))}
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-8 text-xs text-amber-700"
        onClick={() => onChange([...safeOptions, ""])}
        disabled={safeOptions.length >= max}
      >
        <Plus className="w-3 h-3 mr-1" /> {addLabel}
      </Button>
    </div>
  );
}