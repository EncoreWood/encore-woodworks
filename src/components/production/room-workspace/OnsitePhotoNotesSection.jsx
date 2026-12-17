import { useEffect, useRef, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { when } from "./photoNotesFormat";

/**
 * The notes on one onsite photo, with the add-note form. Removing an entry
 * mirrors the server rule: the author or an admin may.
 *
 * `focusRequest` moves the cursor into the note field when the panel is opened
 * from the gallery's Notes & Tasks button. Focusing writes nothing.
 */
export default function OnsitePhotoNotesSection({
  notes = [],
  busy = "",
  canRemove,
  onAdd,
  onRemove,
  focusRequest = 0,
  // Sharing with the client is an admin decision, so only admins see the choice.
  canSetClientVisibility = false,
}) {
  const [text, setText] = useState("");
  const [visibleToClient, setVisibleToClient] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!focusRequest) return;
    inputRef.current?.focus();
  }, [focusRequest]);

  const submit = async () => {
    const value = text.trim();
    if (!value || busy) return;
    if (await onAdd(value, { is_visible_to_client: visibleToClient })) {
      setText("");
      setVisibleToClient(false);
    }
  };

  return (
    <section>
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
          Notes {notes.length > 0 && <span className="text-slate-400">({notes.length})</span>}
        </h3>
      </div>
      {notes.length === 0 ? (
        <p className="text-xs text-slate-400 mt-1">No notes on this photo yet.</p>
      ) : (
        <ul className="mt-1 space-y-1.5">
          {notes.map((note) => (
            <li key={note.id} className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
              <p className="text-xs text-slate-800 whitespace-pre-wrap break-words">{note.text}</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="text-[10px] text-slate-400 truncate">
                  {note.author_name || "Staff"}
                  {note.created_date ? ` · ${when(note.created_date)}` : ""}
                </p>
                {canRemove?.(note) && (
                  <button
                    type="button"
                    onClick={() => onRemove(note)}
                    disabled={!!busy}
                    className="flex-shrink-0 text-slate-300 hover:text-red-500 disabled:opacity-40"
                    title="Remove note"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2">
        <textarea
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          placeholder="Add a note about this photo…"
          aria-label="Add a note about this photo"
          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-300 resize-none"
        />
        {canSetClientVisibility && (
          <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-600">
            <input
              type="checkbox"
              checked={visibleToClient}
              onChange={(e) => setVisibleToClient(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 accent-amber-600"
            />
            Visible to client
          </label>
        )}
        <button
          type="button"
          onClick={submit}
          disabled={!text.trim() || busy === "note"}
          className="mt-1 w-full min-h-[36px] flex items-center justify-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-40"
        >
          {busy === "note" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          Add note
        </button>
      </div>
    </section>
  );
}