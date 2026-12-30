import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Loader2, StickyNote, X } from "lucide-react";
import useOnsitePhotoNotesTasks from "./useOnsitePhotoNotesTasks";
import OnsitePhoto from "./OnsitePhoto";
import OnsitePhotoNotesSection from "./OnsitePhotoNotesSection";
import OnsitePhotoAttachmentsSection from "./OnsitePhotoAttachmentsSection";
import OnsitePhotoTasksSection from "./OnsitePhotoTasksSection";
import OnsiteSpotCardSection from "./OnsiteSpotCardSection";
import { NOTES_SCROLL } from "./onsiteViewerLayout";

/**
 * Notes and tasks for one onsite photo — the single mounted copy of this content.
 * The full-size viewer puts it in its own pane beside the photo; the modal wrapper
 * puts the same panel on its own. Everything is tied to that photo's id, project
 * and room, and is separate from the photo's caption and every other photo.
 *
 * All reads and writes go through the roomOnsiteImages function, which only serves
 * shop staff. Rendering the panel never writes: `focusRequest` only moves the
 * cursor into the note field.
 */
export default function OnsitePhotoNotesTasksPanel({
  image,
  currentUser,
  onChanged,
  onClose,
  focusRequest = 0,
  // When set, this panel is showing one marked spot's own notes and tasks. The
  // whole-photo list stays separate and never shows a spot's entries.
  spotKey = "",
  // The pickup item pinned at that spot, shown at the top of this pane instead of
  // in a popup of its own.
  spotLink = null,
  overlay = [],
  rev = 0,
  onOpenCard,
  onUnlinked,
}) {
  const queryClient = useQueryClient();
  const { data, isLoading, isError } = useOnsitePhotoNotesTasks(image?.id);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  if (!image) return null;

  const annotations = data?.annotations || [];
  // Two separate places: the whole photo (spot_id empty) and each marked spot.
  // Neither list ever shows the other's entries.
  const scoped = annotations.filter((a) => (a.spot_id || "") === spotKey);
  const notes = scoped.filter((a) => a.kind === "note");
  const tasks = scoped.filter((a) => a.kind === "task");
  const openTasks = tasks.filter((t) => !t.done).length;
  // The active staff a task may be assigned to, as returned by the server.
  const staff = data?.staff || [];
  // Files attached to the cards on this photo, resolved by the server.
  const attachments = data?.attachments || [];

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
      // The room's task list lists these same tasks, so it re-reads them too.
      queryClient.invalidateQueries({ queryKey: ["roomPhotoTasks"] });
      ["assignmentTasks", "imageTask", "assignedElsewhere", "openImageTasks"].forEach((query) => queryClient.invalidateQueries({ queryKey: [query] }));
      // A task's state decides whether its tag reads red or green, so the photo's
      // markup counts are re-read with every change here.
      queryClient.invalidateQueries({ queryKey: ["roomOnsitePhotoOverlay", image.id] });
      onChanged?.();
      return true;
    } catch (err) {
      setError(err?.response?.data?.error || "Could not save that. Try again.");
      return false;
    } finally {
      setBusy("");
    }
  };

  // Mirrors the server rule: the author or an admin may remove an entry.
  const canRemove = (entry) =>
    currentUser?.role === "admin" ||
    (!!entry?.author_email &&
      entry.author_email.trim().toLowerCase() === (currentUser?.email || "").trim().toLowerCase());

  const toggleTask = (task) => {
    if (busy) return;
    run(task.id, "toggle_photo_task", { annotation_id: task.id, done: !task.done });
  };

  const remove = (entry) => {
    if (busy) return;
    const label = entry.kind === "task" ? "task" : "note";
    if (!window.confirm(`Remove this ${label}?`)) return;
    run(entry.id, "delete_photo_annotation", { annotation_id: entry.id });
  };

  // Assign or clear a task's owner and edit its notes. The server re-checks the
  // assignee against the active staff roster before saving anything.
  const updateTask = (task, patch) =>
    run(task.id, "update_photo_task", { annotation_id: task.id, ...patch });

  return (
    <div className="flex flex-col h-full min-h-0 bg-white">
      {/* Header — the photo stays identifiable while the panel is open */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-200 flex-shrink-0">
        <OnsitePhoto
          photoId={image.id}
          fileName={image.file_name}
          alt={image.caption || image.file_name || "Onsite photo"}
          className="w-9 h-9 rounded-md object-cover border border-slate-200 bg-slate-100 flex-shrink-0"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900 flex items-center gap-1">
            <StickyNote className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
            {spotKey ? "Spot notes & tasks" : "Notes & Tasks"}
          </p>
          <p className="text-[11px] text-slate-500 truncate">
            {image.caption || image.file_name || "Onsite photo"}
            {image.uploaded_by_name ? ` · ${image.uploaded_by_name}` : ""}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 flex-shrink-0"
            title="Close"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className={NOTES_SCROLL}>
        {error && <p className="text-[11px] text-red-600">{error}</p>}

        {isLoading ? (
          <div className="py-6 flex items-center justify-center text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin" />
          </div>
        ) : isError ? (
          <p className="text-xs text-slate-500">Could not load this photo&apos;s notes and tasks.</p>
        ) : (
          <>
            {spotLink?.exists && (
              <OnsiteSpotCardSection
                link={spotLink}
                overlay={overlay}
                rev={rev}
                photoId={image.id}
                onChanged={() => {
                  queryClient.invalidateQueries({ queryKey: ["roomOnsitePhotoNotes", image.id] });
                  onChanged?.();
                }}
                onOpenCard={onOpenCard}
                onUnlinked={onUnlinked}
              />
            )}
            <OnsitePhotoAttachmentsSection attachments={attachments} />
            <OnsitePhotoNotesSection
              notes={notes}
              busy={busy}
              canRemove={canRemove}
              onAdd={(text, extra) =>
                run("note", "add_photo_note", { text, ...extra, ...(spotKey ? { spot_id: spotKey } : {}) })
              }
              onRemove={remove}
              focusRequest={focusRequest}
              canSetClientVisibility={currentUser?.role === "admin"}
            />
            <OnsitePhotoTasksSection
              tasks={tasks}
              openCount={openTasks}
              busy={busy}
              staff={staff}
              canRemove={canRemove}
              onAdd={(text, extra) =>
                run("task", "add_photo_task", { text, ...extra, ...(spotKey ? { spot_id: spotKey } : {}) })
              }
              onToggle={toggleTask}
              onRemove={remove}
              onUpdate={updateTask}
            />
          </>
        )}
      </div>
    </div>
  );
}