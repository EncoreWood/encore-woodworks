import { useState } from "react";
import { AlertTriangle, ClipboardCheck, ChevronDown, ChevronUp } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import StageTasks from "./StageTasks";
import { overdueCount, stageProgress } from "@/lib/projectChecklists";

/** Compact checklist for the stage a project is currently in, shown on its card. */
export default function CardChecklist({ stage, items, onSave, project }) {
  const [open, setOpen] = useState(true);
  const { done, total, pct } = stageProgress(stage, items);
  const overdue = overdueCount(stage, items, project);

  return (
    <div className="mb-4 rounded-lg border border-amber-100 bg-amber-50/60 p-3">
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="flex w-full items-center gap-2 text-sm font-medium text-slate-700"
      >
        <ClipboardCheck className="w-4 h-4 text-amber-600 flex-shrink-0" />
        <span className="truncate flex-1 text-left">{stage.name}</span>
        {overdue > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700 flex-shrink-0">
            <AlertTriangle className="w-2.5 h-2.5" />
            {overdue} overdue
          </span>
        )}
        <span className="text-xs font-semibold text-amber-700 flex-shrink-0">
          {done}/{total}
        </span>
        {open ? (
          <ChevronUp className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
        )}
      </button>

      <Progress value={pct} className="h-1.5 bg-amber-100 mt-2" />

      {open && (
        <div className="mt-2.5">
          <StageTasks stage={stage} items={items} onSave={onSave} project={project} dense />
        </div>
      )}
    </div>
  );
}