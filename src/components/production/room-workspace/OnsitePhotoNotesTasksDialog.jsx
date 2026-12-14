import { useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { CheckSquare, Loader2, Plus, Square, StickyNote, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import useOnsitePhotoNotesTasks from "./useOnsitePhotoNotesTasks";
import OnsitePhoto from "./OnsitePhoto";

const when = (iso) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
};

/**
 * Notes and tasks for one onsite photo. Everything here is tied to that photo's
 * id, project and room, and is separate from the photo's caption and from every
 * other photo. All reads and writes go through the roomOnsiteImages function,
 * which only serves shop staff.
 *
 * The photo stays identifiable at the top (thumbnail, file name, caption) while
 * the panel is open on a phone.
 */
export default function OnsitePhotoNotesTasksDialog({ image, onClose, onChanged, currentUser }) {
  const queryClient = useQueryClient();
  const { data, isLoading, isError } = useOnsitePhotoNotesTasks(image?.id);
  const [noteText, setNoteText] = useState("");
  const [taskText, setTaskText] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  if (!image) return null;

  const annotations = data?.annotations || [];
  const notes = annotations.filter((a) => a.kind === "note");
  const tasks = annotations.filter((a) => a.kind === "task");
  const openTasks = tasks.filter((t) => !t.done).length;

  const run = async (key, action, payload) => {
    setBusy(key);
    setError("");
    try {
      const { data: result } = await base44.functions.invoke("roomOnsiteImages", {
        action,
        photo_id: image.id,
        ...payload,
      });
      if (result?.error) {
        setError(result.error);
        return false;
      }
      queryClient.invalidateQueries({ queryKey: ["roomOnsitePhotoNotes", image.id] });
      onChanged?.();
      return true;
    } catch (err) {
      setError(err?.response?.data?.error || "Could not save that. Try again.");
      return false;
    } finally {
      setBusy("");
    }
  };

  const addNote = async () => {
    const value = noteText.trim();
    if (!value || busy) return;
    if (await run("note", "add_photo_note", { text: value })) setNoteText("");
  };

  const addTask = async () => {
    const value = taskText.trim();
    if (!value || busy) return;
    if (await run("task", "add_photo_task", { text: value })) setTaskText("");
  };

  const toggleTask = (task) => {
    if (busy) return;
    run(task.id, "toggle_photo_task", { annotation_id: task.id, done: !task.done });
  };

  // Mirrors the server rule: the author or an admin may remove an entry.
  const canRemove = (entry) =>
    currentUser?.role === "admin" ||
    (!!entry?.author_email &&
      entry.author_email.trim().toLowerCase() === (currentUser?.email || "").trim().toLowerCase());

  const remove = (entry) => {
    if (busy) return;
    const label = entry.kind === "task" ? "task" : "note";
    if (!window.confirm(`Remove this ${label}?`)) return;
    run(entry.id, "delete_photo_annotation", { annotation_id: entry.id });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[130] bg-slate-950/80 flex items-end sm:items-center justify-center sm:p-3"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[92vh] sm:max-h-[85vh] flex flex-col rounded-t-2xl sm:rounded-xl bg-white overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header — the photo stays identifiable while the panel is open */}
        <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-200 flex-shrink-0">
          <OnsitePhoto
            photoId={image.id}
            fileName={image.file_name}
            alt={image.caption || image.file_name || "Onsite photo"}
            className="w-10 h-10 rounded-md object-cover border border-slate-200 bg-slate-100 flex-shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900 flex items-center gap-1">
              <StickyNote className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
              Notes &amp; Tasks
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {image.caption || image.file_name || "Onsite photo"}
              {image.uploaded_by_name ? ` · ${image.uploaded_by_name}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 flex-shrink-0"
            title="Close"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4">
          {error && <p className="text-[11px] text-red-600">{error}</p>}

          {isLoading ? (
            <div className="py-6 flex items-center justify-center text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
          ) : isError ? (
            <p className="text-xs text-slate-500">Could not load this photo&apos;s notes and tasks.</p>
          ) : (
            <>
              {/* Notes */}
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
                          {canRemove(note) && (
                            <button
                              type="button"
                              onClick={() => remove(note)}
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
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    rows={2}
                    placeholder="Add a note about this photo…"
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-300 resize-none"
                  />
                  <button
                    type="button"
                    onClick={addNote}
                    disabled={!noteText.trim() || busy === "note"}
                    className="mt-1 w-full min-h-[36px] flex items-center justify-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-40"
                  >
                    {busy === "note" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    Add note
                  </button>
                </div>
              </section>

              {/* Tasks */}
              <section>
                <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Tasks {tasks.length > 0 && <span className="text-slate-400">({openTasks} open / {tasks.length})</span>}
                </h3>
                {tasks.length === 0 ? (
                  <p className="text-xs text-slate-400 mt-1">No tasks on this photo yet.</p>
                ) : (
                  <ul className="mt-1 space-y-1.5">
                    {tasks.map((task) => (
                      <li key={task.id} className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2">
                        <button
                          type="button"
                          onClick={() => toggleTask(task)}
                          disabled={!!busy}
                          className={cn("flex-shrink-0 mt-0.5 disabled:opacity-40", task.done ? "text-emerald-600" : "text-slate-400 hover:text-amber-600")}
                          title={task.done ? "Mark as not done" : "Mark as done"}
                          aria-label={task.done ? "Mark as not done" : "Mark as done"}
                        >
                          {task.done ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className={cn("text-xs break-words", task.done ? "line-through text-slate-400" : "text-slate-800")}>
                            {task.text}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {task.author_name || "Staff"}
                            {task.created_date ? ` · ${when(task.created_date)}` : ""}
                            {task.done && task.completed_by_name ? ` · done by ${task.completed_by_name}` : ""}
                          </p>
                        </div>
                        {canRemove(task) && (
                          <button
                            type="button"
                            onClick={() => remove(task)}
                            disabled={!!busy}
                            className="flex-shrink-0 text-slate-300 hover:text-red-500 disabled:opacity-40"
                            title="Remove task"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    value={taskText}
                    onChange={(e) => setTaskText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTask(); } }}
                    placeholder="Add a task for this photo…"
                    className="flex-1 min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-300"
                  />
                  <button
                    type="button"
                    onClick={addTask}
                    disabled={!taskText.trim() || busy === "task"}
                    className="flex-shrink-0 w-9 h-9 flex items-center justify-center rounded-lg bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-40"
                    title="Add task"
                  >
                    {busy === "task" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  </button>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}