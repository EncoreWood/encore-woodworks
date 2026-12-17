import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import useTaskCompletion from "./useTaskCompletion";

export default function ImageTaskDetails({ task, user, showAction = true }) {
  const { done, saving, error, toggle } = useTaskCompletion(task, user);
  return (
    <section className="space-y-2 rounded-xl border bg-card p-4 shadow-sm">
      <h1 className={`text-base font-semibold ${done ? "text-muted-foreground line-through" : "text-foreground"}`}>{task.title}</h1>
      {task.description && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{task.description}</p>}
      {task.notes && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{task.notes}</p>}
      <p className="text-xs text-muted-foreground">{[task.project_name, task.room_name].filter(Boolean).join(" · ")}</p>
      {task.assigned_to && <p className="text-xs text-muted-foreground">Assigned to {task.assigned_to}</p>}
      {task.assigned_by_name && <p className="text-xs text-muted-foreground">Assigned by {task.assigned_by_name}</p>}
      {task.due_date && <p className="text-xs text-muted-foreground">Due {task.due_date}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {showAction && (
        <Button disabled={saving} onClick={toggle} className="w-full gap-2"><CheckCircle2 className="h-4 w-4" />{saving ? "Saving..." : done ? "Reopen task" : "Mark as done"}</Button>
      )}
    </section>
  );
}