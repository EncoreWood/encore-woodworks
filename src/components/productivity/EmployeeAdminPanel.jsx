import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Lock, Smartphone } from "lucide-react";
import PhoneUsageScale from "./PhoneUsageScale";

/** Admin-only: phone usage rating plus notes the employee never sees. */
export default function EmployeeAdminPanel({ note, onSave }) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState(note?.admin_notes || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNotes(note?.admin_notes || "");
  }, [note?.admin_notes]);

  const save = async () => {
    setSaving(true);
    try {
      await onSave({ admin_notes: notes.trim() });
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-2.5 border-t border-slate-100 pt-2 space-y-2">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">
          <Smartphone className="w-3 h-3" /> Phone usage
        </p>
        <PhoneUsageScale value={note?.phone_usage || ""} onChange={(v) => onSave({ phone_usage: v })} />
      </div>

      <div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="w-full flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400 hover:text-amber-700"
        >
          <Lock className="w-3 h-3" /> Admin notes (private)
          {note?.admin_notes && <span className="normal-case font-medium text-amber-700">· saved</span>}
        </button>

        {open ? (
          <div className="mt-1.5 space-y-1.5">
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Only admins see this — never shown to the employee."
              className="resize-none h-16 text-xs"
            />
            <div className="flex justify-end gap-2">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => { setNotes(note?.admin_notes || ""); setOpen(false); }}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                className="h-7 text-xs bg-amber-600 hover:bg-amber-700"
                onClick={save}
                disabled={saving}
              >
                {saving ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        ) : (
          note?.admin_notes && (
            <p className="text-xs text-slate-600 mt-1 whitespace-pre-wrap">{note.admin_notes}</p>
          )
        )}
      </div>
    </div>
  );
}