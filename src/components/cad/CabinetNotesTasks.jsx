import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Paperclip, Plus, Save, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { base44 } from "@/api/base44Client";
import { useFilePreview } from "@/components/files/FilePreviewProvider";
import { SignedImage } from "@/components/production/SignedFileViews";

const isImageFile = (file) =>
  /^image\//.test(file.type || "") || /\.(png|jpe?g|gif|webp|heic|bmp)$/i.test(file.name || "");

/**
 * Files, notes and a task checklist for one cabinet in the 3D room model.
 * Kept on the cabinet itself (not on a production card), so it works whether or
 * not the cabinet has a card attached, and never touches production data.
 */
export default function CabinetNotesTasks({
  projectId,
  projectName,
  roomName,
  cabinetKey,
  cabinetName,
}) {
  const { openFilePreview } = useFilePreview();
  const [record, setRecord] = useState(null);
  const [notes, setNotes] = useState("");
  const [taskText, setTaskText] = useState("");
  const [uploading, setUploading] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);

  useEffect(() => {
    let alive = true;
    setRecord(null);
    setNotes("");
    setTaskText("");
    setError("");
    base44.entities.CabinetNote
      .filter({ project_id: projectId, room_name: roomName, cabinet_key: cabinetKey })
      .then((rows) => {
        if (!alive) return;
        const found = (rows || [])[0] || null;
        setRecord(found);
        setNotes(found?.notes || "");
      })
      .catch((err) => console.error("Cabinet notes load failed:", err));
    return () => { alive = false; };
  }, [projectId, roomName, cabinetKey]);

  // One record per cabinet: created the first time anything is saved
  const save = async (patch) => {
    setError("");
    try {
      if (record) {
        await base44.entities.CabinetNote.update(record.id, patch);
        setRecord((prev) => ({ ...(prev || {}), ...patch }));
        return true;
      }
      const created = await base44.entities.CabinetNote.create({
        project_id: projectId,
        project_name: projectName || "",
        room_name: roomName,
        cabinet_key: cabinetKey,
        cabinet_name: cabinetName || "",
        files: [],
        notes: "",
        tasks: [],
        ...patch,
      });
      setRecord(created);
      return true;
    } catch (err) {
      console.error("Cabinet note save failed:", err);
      setError("Could not save that.");
      return false;
    }
  };

  const files = record?.files || [];
  const tasks = record?.tasks || [];

  const addFiles = async (event) => {
    const picked = Array.from(event.target.files || []);
    event.target.value = "";
    if (!picked.length) return;
    setUploading(true);
    setError("");
    try {
      const uploaded = [];
      for (const file of picked) {
        const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
        uploaded.push({ name: file.name, uri: file_uri, type: file.type || "" });
      }
      await save({ files: [...files, ...uploaded] });
    } catch (err) {
      console.error("Cabinet file upload failed:", err);
      setError("Could not attach those files.");
    } finally {
      setUploading(false);
    }
  };

  const removeFile = (uri) => save({ files: files.filter((file) => file.uri !== uri) });

  const saveNotes = async () => {
    setSavingNotes(true);
    await save({ notes });
    setSavingNotes(false);
  };

  const addTask = async () => {
    const text = taskText.trim();
    if (!text) return;
    setTaskText("");
    await save({ tasks: [...tasks, { id: `t${Date.now()}`, text, done: false }] });
  };

  const toggleTask = (id) =>
    save({
      tasks: tasks.map((task) =>
        task.id === id
          ? { ...task, done: !task.done, completed_at: task.done ? "" : new Date().toISOString() }
          : task
      ),
    });

  const removeTask = (id) => save({ tasks: tasks.filter((task) => task.id !== id) });

  const notesChanged = notes !== (record?.notes || "");

  return (
    <div className="space-y-3">
      {/* Files and images */}
      <div>
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Files &amp; images</p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Paperclip className="h-3 w-3" />}
            {uploading ? "Attaching" : "Attach"}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,application/pdf"
            onChange={addFiles}
            className="hidden"
          />
        </div>

        {files.length === 0 ? (
          <p className="mt-1 text-[11px] text-slate-400">No files attached to this cabinet.</p>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {files.map((file) => (
              <li key={file.uri} className="flex items-center gap-2 rounded-md border border-slate-200 p-1.5">
                {isImageFile(file) ? (
                  <SignedImage
                    fileUri={file.uri}
                    alt={file.name}
                    className="h-9 w-9 flex-shrink-0 rounded object-cover"
                    onClick={() => openFilePreview({ url: file.uri, name: file.name })}
                  />
                ) : (
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded bg-slate-100">
                    <Paperclip className="h-3.5 w-3.5 text-slate-500" />
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => openFilePreview({ url: file.uri, name: file.name })}
                  className="min-w-0 flex-1 truncate text-left text-[11px] text-slate-700 hover:underline"
                >
                  {file.name}
                </button>
                <button
                  type="button"
                  onClick={() => removeFile(file.uri)}
                  title="Remove file"
                  className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Notes */}
      <div>
        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Notes</p>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="Notes for this cabinet"
          className="mt-1 w-full resize-y rounded-md border border-slate-200 px-2 py-1.5 text-xs text-slate-800 outline-none focus:border-slate-400"
        />
        {notesChanged && (
          <button
            type="button"
            onClick={saveNotes}
            disabled={savingNotes}
            className="mt-1 flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-900 disabled:opacity-60"
          >
            {savingNotes ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
            Save notes
          </button>
        )}
      </div>

      {/* Tasks */}
      <div>
        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Tasks</p>
        <div className="mt-1 flex gap-1">
          <input
            value={taskText}
            onChange={(e) => setTaskText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTask(); } }}
            placeholder="Add a task"
            className="min-w-0 flex-1 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-800 outline-none focus:border-slate-400"
          />
          <button
            type="button"
            onClick={addTask}
            disabled={!taskText.trim()}
            title="Add task"
            className="flex items-center justify-center rounded-md border border-slate-200 px-2 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
        {tasks.length === 0 ? (
          <p className="mt-1 text-[11px] text-slate-400">No tasks for this cabinet.</p>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {tasks.map((task) => (
              <li key={task.id} className="flex items-start gap-1.5 rounded-md border border-slate-200 p-1.5">
                <button
                  type="button"
                  onClick={() => toggleTask(task.id)}
                  title={task.done ? "Mark not done" : "Mark done"}
                  className={cn(
                    "mt-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border",
                    task.done ? "border-green-600 bg-green-600 text-white" : "border-slate-300 text-transparent"
                  )}
                >
                  <Check className="h-3 w-3" />
                </button>
                <span
                  className={cn(
                    "min-w-0 flex-1 break-words text-[11px]",
                    task.done ? "text-slate-400 line-through" : "text-slate-800"
                  )}
                >
                  {task.text}
                </span>
                <button
                  type="button"
                  onClick={() => removeTask(task.id)}
                  title="Delete task"
                  className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {error && <p className="text-[11px] text-red-600">{error}</p>}
    </div>
  );
}