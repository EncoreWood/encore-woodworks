import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Plus, X } from "lucide-react";

const emptyForm = { title: "", description: "", target_date: "", checklist: [] };

/** Create or edit one employee goal, including the steps of its plan. */
export default function GoalFormDialog({ open, onOpenChange, goal, onSubmit, isLoading }) {
  const [form, setForm] = useState(emptyForm);
  const [step, setStep] = useState("");

  useEffect(() => {
    if (!open) return;
    setForm(
      goal
        ? {
            title: goal.title || "",
            description: goal.description || "",
            target_date: goal.target_date || "",
            checklist: goal.checklist || [],
          }
        : emptyForm
    );
    setStep("");
  }, [open, goal]);

  const addStep = () => {
    if (!step.trim()) return;
    setForm((prev) => ({
      ...prev,
      checklist: [...prev.checklist, { id: crypto.randomUUID(), text: step.trim(), done: false }],
    }));
    setStep("");
  };

  const removeStep = (index) => {
    setForm((prev) => ({ ...prev, checklist: prev.checklist.filter((_, i) => i !== index) }));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{goal ? "Edit Goal" : "New Goal"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label>Goal</Label>
            <Input
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="e.g. Average 5 production points a day"
              autoFocus
            />
          </div>

          <div>
            <Label>Breakdown</Label>
            <Textarea
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="What this goal means, how it will be measured, and why it matters"
              rows={3}
            />
          </div>

          <div>
            <Label>Target date</Label>
            <Input
              type="date"
              value={form.target_date}
              onChange={(e) => setForm((prev) => ({ ...prev, target_date: e.target.value }))}
            />
          </div>

          <div>
            <Label>Plan steps</Label>
            <div className="flex gap-2 mt-1">
              <Input
                value={step}
                onChange={(e) => setStep(e.target.value)}
                placeholder="Add a step to reach this goal"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addStep();
                  }
                }}
              />
              <Button type="button" onClick={addStep} className="bg-amber-600 hover:bg-amber-700">
                <Plus className="w-4 h-4" />
              </Button>
            </div>
            <div className="space-y-1.5 mt-2">
              {form.checklist.map((item, index) => (
                <div key={item.id || index} className="flex items-center gap-2 text-sm bg-slate-50 rounded-lg px-2 py-1.5">
                  <span className="flex-1 text-slate-700">{item.text}</span>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6 text-slate-400 hover:text-red-600"
                    onClick={() => removeStep(index)}
                  >
                    <X className="w-3 h-3" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              className="bg-amber-600 hover:bg-amber-700"
              disabled={!form.title.trim() || isLoading}
              onClick={() =>
                onSubmit({
                  title: form.title.trim(),
                  description: form.description.trim(),
                  target_date: form.target_date || null,
                  checklist: form.checklist,
                })
              }
            >
              {isLoading ? "Saving..." : goal ? "Save Goal" : "Add Goal"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}