import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowLeft, ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import TaskEditorRow from "./TaskEditorRow";
import { PROJECT_STATUS_OPTIONS, statusLabel } from "@/lib/projectChecklists";

const newId = (prefix) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`;

const normalizeTask = (task) => ({
  ...task,
  type: task.type || "check",
  options: task.options || [],
  subtasks: task.subtasks || [],
  reminder_days: task.reminder_days ?? null,
});

const blankDraft = (sortOrder) => ({
  id: null,
  name: "",
  status_key: "",
  sort_order: sortOrder,
  tasks: [],
});

export default function StageEditorDialog({ open, onOpenChange, stages = [] }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(null);
  const [newTask, setNewTask] = useState("");
  const [saving, setSaving] = useState(false);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["checklistStages"] });
    queryClient.invalidateQueries({ queryKey: ["checklistItems"] });
  };

  const close = (nextOpen) => {
    if (!nextOpen) {
      setDraft(null);
      setNewTask("");
    }
    onOpenChange(nextOpen);
  };

  const startNew = () => {
    setDraft(blankDraft(stages.length));
    setNewTask("");
  };

  const startEdit = (stage) => {
    setDraft({
      id: stage.id,
      name: stage.name || "",
      status_key: stage.status_key || "",
      sort_order: stage.sort_order ?? 0,
      tasks: (stage.tasks || []).map(normalizeTask),
    });
    setNewTask("");
  };

  const addTask = () => {
    const text = newTask.trim();
    if (!text || !draft) return;
    setDraft({
      ...draft,
      tasks: [
        ...draft.tasks,
        { id: newId("t"), text, type: "check", options: [], subtasks: [], reminder_days: null },
      ],
    });
    setNewTask("");
  };

  const updateTask = (id, patch) => {
    setDraft({
      ...draft,
      tasks: draft.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    });
  };

  const removeTask = (id) => {
    setDraft({ ...draft, tasks: draft.tasks.filter((t) => t.id !== id) });
  };

  const moveTask = (index, direction) => {
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= draft.tasks.length) return;
    const tasks = [...draft.tasks];
    [tasks[index], tasks[target]] = [tasks[target], tasks[index]];
    setDraft({ ...draft, tasks });
  };

  const save = async () => {
    if (!draft || !draft.name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: draft.name.trim(),
        status_key: draft.status_key || "",
        tasks: draft.tasks
          .filter((t) => t.text.trim())
          .map((t) => ({
            id: t.id,
            text: t.text.trim(),
            type: t.type || "check",
            options: (t.options || []).filter((o) => o.trim()),
            subtasks: (t.subtasks || [])
              .filter((s) => s.text.trim())
              .map((s) => ({ id: s.id, text: s.text.trim() })),
            ...(t.reminder_days === "" || t.reminder_days == null
              ? {}
              : { reminder_days: Number(t.reminder_days) }),
          })),
        sort_order: draft.sort_order ?? stages.length,
        active: true,
      };
      if (draft.id) {
        await base44.entities.ChecklistStage.update(draft.id, payload);
      } else {
        await base44.entities.ChecklistStage.create(payload);
      }
      refresh();
      setDraft(null);
      setNewTask("");
    } finally {
      setSaving(false);
    }
  };

  const removeStage = async (stage) => {
    if (!confirm(`Delete the "${stage.name}" stage and its tasks?`)) return;
    await base44.entities.ChecklistStage.delete(stage.id);
    await base44.entities.ProjectChecklistItem.deleteMany({ stage_id: stage.id });
    refresh();
  };

  const move = async (index, direction) => {
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= stages.length) return;
    const a = stages[index];
    const b = stages[target];
    await base44.entities.ChecklistStage.update(a.id, { sort_order: target });
    await base44.entities.ChecklistStage.update(b.id, { sort_order: index });
    refresh();
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {draft ? (draft.id ? "Edit Stage" : "New Stage") : "Checklist Stages"}
          </DialogTitle>
        </DialogHeader>

        {!draft ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-500">
              Stages and their tasks are shared by every project. Tie a stage to a project status
              and its checklist shows on that project's card while it sits in that status.
            </p>

            <div className="space-y-2">
              {stages.length === 0 && (
                <p className="text-sm text-slate-400 italic py-2">No stages yet.</p>
              )}
              {stages.map((stage, index) => (
                <div
                  key={stage.id}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{stage.name}</p>
                    <p className="text-xs text-slate-500">
                      {stage.status_key ? statusLabel(stage.status_key) : "No status"} ·{" "}
                      {(stage.tasks || []).length} task
                      {(stage.tasks || []).length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => move(index, "up")}
                    disabled={index === 0}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => move(index, "down")}
                    disabled={index === stages.length - 1}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => startEdit(stage)}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-red-600 hover:text-red-700 hover:bg-red-50"
                    onClick={() => removeStage(stage)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            <Button className="w-full bg-amber-600 hover:bg-amber-700" onClick={startNew}>
              <Plus className="w-4 h-4 mr-1.5" />
              New Stage
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => { setDraft(null); setNewTask(""); }}
              className="inline-flex items-center text-sm text-slate-500 hover:text-slate-700"
            >
              <ArrowLeft className="w-4 h-4 mr-1" />
              All stages
            </button>

            <div>
              <Label>Stage name</Label>
              <Input
                value={draft.name}
                autoFocus
                placeholder="e.g. Order Materials"
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </div>

            <div>
              <Label>Project status</Label>
              <Select
                value={draft.status_key || "none"}
                onValueChange={(v) => setDraft({ ...draft, status_key: v === "none" ? "" : v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="No status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No status (tab only)</SelectItem>
                  {PROJECT_STATUS_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-slate-400 mt-1">
                The card shows this stage's checklist while the project is in that status.
              </p>
            </div>

            <div>
              <Label>Tasks</Label>
              <div className="space-y-2 mt-1">
                {draft.tasks.length === 0 && (
                  <p className="text-xs text-slate-400 italic">No tasks yet.</p>
                )}
                {draft.tasks.map((task, index) => (
                  <TaskEditorRow
                    key={task.id}
                    task={task}
                    index={index}
                    total={draft.tasks.length}
                    onChange={(patch) => updateTask(task.id, patch)}
                    onRemove={() => removeTask(task.id)}
                    onMove={moveTask}
                  />
                ))}
                <div className="flex items-center gap-2">
                  <Input
                    value={newTask}
                    placeholder="Add a task…"
                    className="h-9 text-sm"
                    onChange={(e) => setNewTask(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addTask();
                      }
                    }}
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-9 w-9 flex-shrink-0"
                    onClick={addTask}
                    disabled={!newTask.trim()}
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
                <p className="text-[10px] text-slate-400">
                  Use the chevron on a task for its type, options, sub-tasks and reminder.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => { setDraft(null); setNewTask(""); }}>
                Cancel
              </Button>
              <Button
                className="bg-amber-600 hover:bg-amber-700"
                onClick={save}
                disabled={saving || !draft.name.trim()}
              >
                {saving ? "Saving…" : "Save Stage"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}