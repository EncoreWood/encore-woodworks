import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { sameRoomName } from "./useRoomPanelData";

/**
 * The room's internal staff notes, kept on the room itself (project.rooms[].staff_notes)
 * rather than the RoomNote entity, which is the client-facing conversation.
 */
export default function RoomStaffNotes({ project, room, roomName }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const saved = room?.staff_notes || "";
  const value = draft ?? saved;
  const changed = draft !== null && draft !== saved;

  const save = async () => {
    if (!project?.id) return;
    const rooms = [...(project.rooms || [])];
    const index = rooms.findIndex((r) => sameRoomName(r.room_name, roomName));
    if (index < 0) {
      setError("This room isn't on the project yet.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      rooms[index] = { ...rooms[index], staff_notes: value };
      await base44.entities.Project.update(project.id, { rooms });
      await qc.invalidateQueries({ queryKey: ["project", project.id] });
      setDraft(null);
    } catch (err) {
      console.error("Room staff notes save failed:", err);
      setError("Could not save these notes.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <textarea
        value={value}
        onChange={(e) => setDraft(e.target.value)}
        rows={4}
        placeholder="Internal notes for this room"
        className="w-full resize-y rounded-md border border-slate-200 px-2 py-1.5 text-xs text-slate-800 outline-none focus:border-slate-400"
      />
      {changed && (
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="mt-1 flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-900 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
          Save notes
        </button>
      )}
      {error && <p className="mt-1 text-[11px] text-red-600">{error}</p>}
    </div>
  );
}