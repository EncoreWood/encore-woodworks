import CardChecklist from "./CardChecklist";
import {
  useBoardChecklistItems,
  useChecklistStages,
  useSaveChecklistTask,
} from "@/hooks/useProjectChecklists";
import { stageForStatus } from "@/lib/projectChecklists";

function StageChecklistBody({ project, stage }) {
  const { data: allItems = [] } = useBoardChecklistItems();
  const items = allItems.filter((i) => i.project_id === project.id);
  const saveTask = useSaveChecklistTask(project.id);
  return <CardChecklist stage={stage} items={items} onSave={saveTask} project={project} />;
}

/** The checklist for the stage a project is in, ready to drop on any project card. */
export default function ProjectStageChecklist({ project }) {
  const { data: stages = [] } = useChecklistStages();
  const stage = stageForStatus(stages, project.status);
  if (!stage || (stage.tasks || []).length === 0) return null;
  return <StageChecklistBody project={project} stage={stage} />;
}