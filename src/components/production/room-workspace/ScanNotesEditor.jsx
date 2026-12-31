import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Loader2, Save } from "lucide-react";

/**
 * The scan's shop notes. Saves on blur, and offers a Save button while the text
 * is unsaved so it also works on phones where a blur can be missed.
 */
export default function ScanNotesEditor({ notes = "", editedBy = "", editedAt = "", onSave, disabled = false }) {
  const [text, setText] = useState(notes || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setText(notes || "");
  }, [notes]);

  const dirty = (text || "").trim() !== (notes || "").trim();

  const commit = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    try {
      await onSave((text || "").trim());
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="border-b border-slate-200 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Notes</p>
        <div className="flex items-center gap-1">
          {saving && <Loader2 className="w-3 h-3 animate-spin text-slate-400" />}
          {dirty && !disabled && (
            <button
              type="button"
              onClick={commit}
              disabled={saving}
              className="flex items-center gap-1 h-7 px-2 rounded-md border border-amber-300 bg-amber-50 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
            >
              <Save className="w-3 h-3" />
              Save
            </button>
          )}
        </div>
      </div>
      <textarea
        rows={3}
        value={text}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        placeholder="Notes for this scan…"
        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-amber-400 resize-y disabled:bg-slate-50"
      />
      <p className="mt-1 text-[10px] text-slate-400">
        {editedBy
          ? `Last edited by ${editedBy}${editedAt ? ` · ${format(new Date(editedAt), "MMM d, h:mm a")}` : ""}`
          : "Not saved yet"}
      </p>
    </div>
  );
}