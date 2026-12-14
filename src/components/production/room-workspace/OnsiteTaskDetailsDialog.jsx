import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const UNASSIGNED = "__unassigned__";
const LABEL = "text-[10px] font-bold uppercase tracking-wide text-slate-400";

/**
 * One onsite photo task's own notes and assignee. The assignee list is the active
 * internal staff directory the server returned for this photo — id and name only —
 * and the server re-checks the choice before saving it. Clearing the assignee
 * leaves the task unassigned; its title, author, date and checkbox are untouched.
 */
export default function OnsiteTaskDetailsDialog({ task, open, onClose, staff = [], onSave, saving }) {
  const [assignee, setAssignee] = useState(UNASSIGNED);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open || !task) return;
    setAssignee(task.assignee_id || UNASSIGNED);
    setNotes(task.notes || "");
  }, [open, task?.id]);

  if (!task) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="flex max-w-sm flex-col overflow-hidden">
        <DialogHeader className="flex-shrink-0">
          <DialogTitle className="text-base">Task details</DialogTitle>
          <p className="mt-1 text-xs text-slate-500 break-words">{task.text}</p>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto py-1 pr-1">
          <div>
            <label className={LABEL}>Assigned to</label>
            <Select value={assignee} onValueChange={setAssignee}>
              <SelectTrigger className="h-11 text-sm">
                <SelectValue placeholder="Unassigned" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
                {staff.map((person) => (
                  <SelectItem key={person.id} value={person.id}>{person.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className={LABEL}>Task notes</label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              placeholder="Anything this task needs to know…"
              className="text-sm"
            />
          </div>
        </div>

        <DialogFooter className="flex-shrink-0 pt-1">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button
            onClick={() => onSave(task, { assignee_id: assignee === UNASSIGNED ? "" : assignee, notes })}
            disabled={saving}
            className="bg-slate-800 hover:bg-slate-900"
          >
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}