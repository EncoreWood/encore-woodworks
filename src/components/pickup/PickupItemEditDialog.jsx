import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import useRoomSpecOptions from "./useRoomSpecOptions";

const FIELD = "h-9 text-sm";
const LABEL = "text-[10px] font-bold uppercase tracking-wide text-slate-400";

const PRIORITIES = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

/** The room's other recorded values for a field, one tap away. */
function QuickPicks({ options, value, onPick }) {
  const others = options.filter((option) => option !== value).slice(0, 4);
  if (others.length === 0) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {others.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onPick(option)}
          className="rounded-full border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:border-amber-300 hover:bg-amber-50"
        >
          {option}
        </button>
      ))}
    </div>
  );
}

/**
 * Edit one pickup item's own details: what it is, its wood type and finish, its
 * notes and its priority. Nothing else is written — its attachments, point value,
 * stage, status, card link and archive state stay exactly as they are, and the
 * linked production card's stage is never touched.
 */
export default function PickupItemEditDialog({ item, open, onClose, onSave, saving, contentClassName = "" }) {
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const spec = useRoomSpecOptions(item?.project_id, item?.room_name);

  useEffect(() => {
    if (!open || !item) { setForm(null); setError(""); return; }
    setError("");
    setForm({
      title: item.title || "",
      notes: item.notes || "",
      priority: item.priority || "medium",
      wood_type: item.wood_type || item.material || "",
      finish: item.finish || "",
    });
  }, [open, item?.id]);

  if (!form) return null;

  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const submit = () => {
    const title = form.title.trim();
    if (!title) { setError("Enter a title for this item."); return; }
    setError("");
    onSave(item, {
      title,
      notes: form.notes.trim(),
      priority: form.priority,
      wood_type: form.wood_type.trim(),
      finish: form.finish.trim(),
    });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className={`flex max-w-md flex-col overflow-hidden ${contentClassName}`}>
        <DialogHeader className="flex-shrink-0">
          <DialogTitle>Edit pickup item</DialogTitle>
          <p className="mt-1 text-xs text-slate-500">
            Changes save to this pickup item only. Its photos, point value and production card stay as they are.
          </p>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto py-1 pr-1">
          <div>
            <label className={LABEL}>What is needed</label>
            <Input value={form.title} onChange={(e) => set("title", e.target.value)} className={FIELD} />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={LABEL}>Wood Type</label>
              <Input
                value={form.wood_type}
                onChange={(e) => set("wood_type", e.target.value)}
                placeholder={spec.wood || "Wood type"}
                className={FIELD}
              />
              <QuickPicks options={spec.woods} value={form.wood_type} onPick={(value) => set("wood_type", value)} />
            </div>
            <div>
              <label className={LABEL}>Finish</label>
              <Input
                value={form.finish}
                onChange={(e) => set("finish", e.target.value)}
                placeholder={spec.finish || "Finish"}
                className={FIELD}
              />
              <QuickPicks options={spec.finishes} value={form.finish} onPick={(value) => set("finish", value)} />
            </div>
          </div>

          <div>
            <label className={LABEL}>Priority</label>
            <Select value={form.priority} onValueChange={(value) => set("priority", value)}>
              <SelectTrigger className={FIELD}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRIORITIES.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className={LABEL}>Notes</label>
            <Textarea
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              rows={3}
              className="text-sm"
            />
          </div>

          {error && <p className="text-[11px] font-medium text-red-600">{error}</p>}
        </div>

        <DialogFooter className="flex-shrink-0 pt-1">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={submit} disabled={saving} className="bg-slate-800 hover:bg-slate-900">
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}