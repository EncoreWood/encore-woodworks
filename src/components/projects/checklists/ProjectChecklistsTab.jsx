import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  AlertTriangle,
  Check,
  ChevronRight,
  ClipboardCheck,
  Plus,
  Settings2,
} from "lucide-react";
import StageTasks from "./StageTasks";
import StageEditorDialog from "./StageEditorDialog";
import {
  useChecklistStages,
  useProjectChecklistItems,
  useSaveChecklistTask,
} from "@/hooks/useProjectChecklists";
import {
  checklistProgress,
  overdueCount,
  sortStages,
  stageProgress,
  statusLabel,
} from "@/lib/projectChecklists";
import { cn } from "@/lib/utils";

export default function ProjectChecklistsTab({ project, currentUser }) {
  const isAdmin = currentUser?.role === "admin";
  const { data: stages = [] } = useChecklistStages();
  const { data: items = [] } = useProjectChecklistItems(project.id);
  const saveTask = useSaveChecklistTask(project.id);
  const [showEditor, setShowEditor] = useState(false);
  const [pickedId, setPickedId] = useState(null);

  const ordered = sortStages(stages).map((stage) => {
    const progress = stageProgress(stage, items);
    return {
      stage,
      ...progress,
      complete: progress.total > 0 && progress.done === progress.total,
      overdue: overdueCount(stage, items, project),
    };
  });

  const overall = checklistProgress(sortStages(stages), items);

  // The stage the shop should be working on: the first one that isn't finished.
  const activeIndex = ordered.findIndex((s) => !s.complete);
  const active = activeIndex >= 0 ? ordered[activeIndex] : ordered[ordered.length - 1];

  // Moving to the next stage after one is finished re-focuses the flow automatically.
  useEffect(() => {
    setPickedId(null);
  }, [active?.stage.id]);

  const selected = ordered.find((s) => s.stage.id === pickedId) || active;

  return (
    <div className="space-y-6">
      <Card className="p-6 bg-white border-0 shadow-sm">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-amber-600" />
              Stage Checklists
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Work the highlighted stage, then the next one lights up for {project.project_name}.
            </p>
          </div>
          {isAdmin && (
            <Button
              variant="outline"
              size="sm"
              className="text-slate-600 flex-shrink-0"
              onClick={() => setShowEditor(true)}
            >
              <Settings2 className="w-4 h-4 mr-1.5" />
              Manage Stages
            </Button>
          )}
        </div>

        {ordered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-10 text-center">
            <ClipboardCheck className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-700">No checklist stages yet</p>
            <p className="text-sm text-slate-500 mt-1 mb-4">
              Add a stage and its tasks once, then every project can work through it.
            </p>
            {isAdmin && (
              <Button
                className="bg-amber-600 hover:bg-amber-700"
                onClick={() => setShowEditor(true)}
              >
                <Plus className="w-4 h-4 mr-1.5" />
                Add First Stage
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="flex items-center gap-1 overflow-x-auto pb-2 -mx-1 px-1">
              {ordered.map((entry, index) => {
                const isActive = entry.stage.id === active?.stage.id;
                const isPicked = entry.stage.id === selected?.stage.id;
                return (
                  <div key={entry.stage.id} className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setPickedId(entry.stage.id)}
                      className={cn(
                        "flex min-w-[132px] max-w-[190px] flex-col gap-1 rounded-lg border-2 px-3 py-2 text-left transition-all",
                        entry.complete
                          ? "border-emerald-300 bg-emerald-50 hover:border-emerald-400"
                          : isPicked
                          ? "border-amber-400 bg-amber-50 ring-2 ring-amber-200"
                          : "border-slate-200 bg-white hover:border-amber-300"
                      )}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        {entry.complete ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                        ) : (
                          <span className="text-[10px] font-bold text-slate-400 flex-shrink-0">
                            {index + 1}
                          </span>
                        )}
                        <span
                          className={cn(
                            "truncate text-xs font-semibold",
                            entry.complete
                              ? "text-emerald-800"
                              : isPicked
                              ? "text-amber-900"
                              : "text-slate-700"
                          )}
                        >
                          {entry.stage.name}
                        </span>
                      </span>
                      <span className="flex items-center gap-1.5 text-[10px] text-slate-500">
                        {entry.done}/{entry.total}
                        {entry.overdue > 0 && (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-red-600">
                            <AlertTriangle className="w-2.5 h-2.5" />
                            {entry.overdue}
                          </span>
                        )}
                        {isActive && !entry.complete && (
                          <span className="rounded-full bg-amber-200/70 px-1.5 py-0.5 font-semibold text-amber-900">
                            Now
                          </span>
                        )}
                      </span>
                    </button>
                    {index < ordered.length - 1 && (
                      <ChevronRight
                        className={cn(
                          "w-4 h-4 flex-shrink-0",
                          entry.complete ? "text-emerald-500" : "text-slate-300"
                        )}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 mt-2 mb-1.5">
              <span>All stages</span>
              <span className="font-medium text-slate-700">
                {overall.done} of {overall.total} done
              </span>
            </div>
            <Progress value={overall.pct} className="h-2 bg-slate-100" />
          </>
        )}
      </Card>

      {selected && (
        <Card className="p-5 bg-white border-0 shadow-sm">
          <div className="flex items-start justify-between gap-3 mb-2">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-semibold text-slate-900">{selected.stage.name}</h3>
              {selected.stage.status_key && (
                <Badge variant="outline" className="text-xs font-normal text-slate-500">
                  {statusLabel(selected.stage.status_key)}
                </Badge>
              )}
              {selected.overdue > 0 && (
                <Badge className="text-xs bg-red-50 text-red-700 border-0 gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  {selected.overdue} overdue
                </Badge>
              )}
              {selected.complete && (
                <Badge className="text-xs bg-emerald-50 text-emerald-700 border-0">
                  Complete
                </Badge>
              )}
            </div>
            <span
              className={cn(
                "text-xs font-semibold flex-shrink-0",
                selected.complete ? "text-emerald-600" : "text-slate-500"
              )}
            >
              {selected.done}/{selected.total}
            </span>
          </div>
          <Progress
            value={selected.pct}
            className={cn("h-1.5 mb-3", selected.complete ? "bg-emerald-100" : "bg-slate-100")}
          />
          <StageTasks
            stage={selected.stage}
            items={items}
            onSave={saveTask}
            project={project}
          />
        </Card>
      )}

      {isAdmin && ordered.length > 0 && (
        <Button
          variant="outline"
          className="w-full border-dashed text-slate-500 hover:text-amber-700 hover:border-amber-300"
          onClick={() => setShowEditor(true)}
        >
          <Plus className="w-4 h-4 mr-1.5" />
          Add or edit stages
        </Button>
      )}

      <StageEditorDialog
        open={showEditor}
        onOpenChange={setShowEditor}
        stages={sortStages(stages)}
      />
    </div>
  );
}