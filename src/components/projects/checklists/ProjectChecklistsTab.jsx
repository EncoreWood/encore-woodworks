import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { AlertTriangle, ClipboardCheck, Plus, Settings2 } from "lucide-react";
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

export default function ProjectChecklistsTab({ project, currentUser }) {
  const isAdmin = currentUser?.role === "admin";
  const { data: stages = [] } = useChecklistStages();
  const { data: items = [] } = useProjectChecklistItems(project.id);
  const saveTask = useSaveChecklistTask(project.id);
  const [showEditor, setShowEditor] = useState(false);

  const ordered = sortStages(stages);
  const overall = checklistProgress(ordered, items);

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
              Check tasks off as each stage gets done for {project.project_name}.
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
          <div>
            <div className="flex items-center justify-between text-sm mb-1.5">
              <span className="text-slate-500">All stages</span>
              <span className="font-medium text-slate-700">
                {overall.done} of {overall.total} done
              </span>
            </div>
            <Progress value={overall.pct} className="h-2 bg-slate-100" />
          </div>
        )}
      </Card>

      {ordered.map((stage) => {
        const { done, total, pct } = stageProgress(stage, items);
        const complete = total > 0 && done === total;
        const overdue = overdueCount(stage, items, project);
        return (
          <Card key={stage.id} className="p-5 bg-white border-0 shadow-sm">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold text-slate-900">{stage.name}</h3>
                {stage.status_key && (
                  <Badge variant="outline" className="text-xs font-normal text-slate-500">
                    {statusLabel(stage.status_key)}
                  </Badge>
                )}
                {overdue > 0 && (
                  <Badge className="text-xs bg-red-50 text-red-700 border-0 gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    {overdue} overdue
                  </Badge>
                )}
                {complete && (
                  <Badge className="text-xs bg-emerald-50 text-emerald-700 border-0">
                    Complete
                  </Badge>
                )}
              </div>
              <span
                className={`text-xs font-semibold flex-shrink-0 ${
                  complete ? "text-emerald-600" : "text-slate-500"
                }`}
              >
                {done}/{total}
              </span>
            </div>
            <Progress
              value={pct}
              className={`h-1.5 mb-3 ${complete ? "bg-emerald-100" : "bg-slate-100"}`}
            />
            <StageTasks stage={stage} items={items} onSave={saveTask} project={project} />
          </Card>
        );
      })}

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
        stages={ordered}
      />
    </div>
  );
}